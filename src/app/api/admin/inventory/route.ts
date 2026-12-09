import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { getCatalogProducts, isProductPublished } from "@/lib/catalog";
import { AdminAccessError, requireAdmin } from "@/lib/admin-access";
import { getAdminDb } from "@/lib/firebase-admin";
import { inventoryStatus } from "@/lib/inventory-status.mjs";
import { inventoryAdjustmentResult, physicalCountResult } from "@/lib/inventory-admin-rules.mjs";

export const runtime = "nodejs";
const TRACKED_BRANDS = new Set(["Koshi Fresh", "Madhur Phool Makhana", "Krishna Phool Makhana", "Madhuban Phool Makhana"]);
type InventoryCatalogRow = { sku: string; brand: string; product: string; slug: string; grade: string; weight: string };
type PhysicalCount = { sku: string; physicalQuantity: number; reason: string };

async function catalogRows(): Promise<InventoryCatalogRow[]> {
  const products = await getCatalogProducts();
  return products.filter((product) => isProductPublished(product) && product.storefrontVisible !== false && !product.legacyRedirectSlug && product.catalogStatus !== "review" && TRACKED_BRANDS.has(product.brand))
    .flatMap((product) => product.variants.filter((variant) => variant.active !== false && variant.inStock && Number.isFinite(variant.price)).map((variant) => ({ sku: variant.id, brand: product.brand, product: product.name, slug: product.slug, grade: product.grade ?? product.badges[0] ?? "", weight: variant.weight })));
}

function iso(value: { toDate?: () => Date } | undefined) {
  return value?.toDate?.()?.toISOString?.() ?? null;
}

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const params = new URL(request.url).searchParams;
    const query = (params.get("q") ?? "").trim().toLowerCase();
    const filter = params.get("filter") ?? "all";
    const offset = Math.max(0, Number.parseInt(params.get("offset") ?? "0", 10) || 0);
    const pageSize = Math.min(100, Math.max(10, Number.parseInt(params.get("limit") ?? "50", 10) || 50));
    if (!["all", "out_of_stock", "unconfirmed"].includes(filter)) return NextResponse.json({ success: false, message: "Choose a valid inventory filter." }, { status: 400 });
    const db = getAdminDb();
    const [catalog, inventory] = await Promise.all([catalogRows(), db.collection("inventory").get()]);
    const bySku = new Map(inventory.docs.map((doc) => [doc.id, doc.data()]));
    const rows = catalog.map((row) => {
      const record = bySku.get(row.sku);
      const stock = inventoryStatus(record ?? null, row.sku);
      return { ...row, exists: Boolean(record), databaseQuantity: Number.isSafeInteger(record?.quantity) ? record?.quantity ?? null : null, reservedQuantity: Number.isSafeInteger(record?.reservedQuantity ?? 0) ? record?.reservedQuantity ?? 0 : null, availableQuantity: stock.availableQuantity, verified: stock.verified, verifiedAt: iso(record?.physicalStockVerifiedAt), updatedAt: iso(record?.updatedAt), updatedBy: record?.updatedBy ?? null, verificationReason: record?.physicalStockVerifiedReason ?? null, statusReason: stock.reason };
    }).filter((row) => {
      const matchesQuery = !query || `${row.sku} ${row.brand} ${row.product} ${row.grade} ${row.weight}`.toLowerCase().includes(query);
      return matchesQuery && (filter === "all" || (filter === "unconfirmed" ? !row.verified : row.verified && row.availableQuantity === 0));
    }).sort((a, b) => a.sku.localeCompare(b.sku));
    const page = rows.slice(offset, offset + pageSize);
    return NextResponse.json({ success: true, rows: page, total: rows.length, offset, nextOffset: offset + pageSize < rows.length ? offset + pageSize : null, previousOffset: offset > 0 ? Math.max(0, offset - pageSize) : null }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof AdminAccessError ? error.message : "Could not load inventory records." }, { status });
  }
}

function parseCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const body = await request.json().catch(() => null) as { action?: unknown; sku?: unknown; physicalQuantity?: unknown; delta?: unknown; reason?: unknown; rows?: unknown } | null;
    if (!body || typeof body !== "object") return NextResponse.json({ success: false, message: "Invalid inventory request." }, { status: 400 });
    const catalog = await catalogRows();
    const catalogBySku = new Map(catalog.map((row) => [row.sku, row]));
    const db = getAdminDb();
    const counts: PhysicalCount[] = body.action === "bulkCount"
      ? Array.isArray(body.rows) ? body.rows.map((row) => ({ sku: (row as Record<string, unknown>)?.sku as string, physicalQuantity: (row as Record<string, unknown>)?.physicalQuantity as number, reason: (row as Record<string, unknown>)?.reason as string })) : []
      : [{ sku: body.sku as string, physicalQuantity: body.physicalQuantity as number, reason: body.reason as string }];
    if (body.action === "adjust") {
      if (typeof body.sku !== "string" || !Number.isSafeInteger(body.delta) || Number(body.delta) === 0 || typeof body.reason !== "string" || body.reason.trim().length < 4 || body.reason.trim().length > 500) {
        return NextResponse.json({ success: false, message: "Choose a non-zero whole-unit adjustment and enter a reason (4–500 characters)." }, { status: 400 });
      }
      const row = catalogBySku.get(body.sku);
      if (!row) return NextResponse.json({ success: false, message: "This SKU is not an active inventory item." }, { status: 404 });
      const reason = body.reason.trim();
      const ref = db.collection("inventory").doc(row.sku);
      const auditRef = db.collection("inventoryAudits").doc();
      await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists || snapshot.get("sku") !== row.sku) throw new Error("Inventory record is missing or its SKU mapping is invalid. Record a physical count to reconcile it.");
        const oldQuantity = snapshot.get("quantity");
        const reserved = snapshot.get("reservedQuantity") ?? 0;
        if (!parseCount(oldQuantity) || !parseCount(reserved) || reserved > oldQuantity) throw new Error("Inventory quantity or reservations are invalid. Reconcile them before adjusting stock.");
        let result;
        try { result = inventoryAdjustmentResult({ quantity: oldQuantity, reservedQuantity: reserved, delta: Number(body.delta) }); }
        catch { throw new Error("The adjustment would put on-hand stock below reserved stock. Reconcile affected orders first."); }
        transaction.update(ref, { quantity: result.quantity, physicalStockVerified: false, physicalStockVerifiedAt: null, physicalStockVerifiedReason: "Stock changed by adjustment; a new physical count is required.", updatedAt: FieldValue.serverTimestamp(), updatedBy: admin.uid });
        transaction.create(auditRef, { action: "adjust", sku: row.sku, adminUid: admin.uid, reason, oldQuantity, newQuantity: result.quantity, reservedQuantity: reserved, occurredAt: FieldValue.serverTimestamp() });
      });
      return NextResponse.json({ success: true, message: "Stock adjusted. Record a new physical count before this SKU is marked verified." });
    }

    if (!["count", "bulkCount"].includes(String(body.action)) || !counts.length || counts.length > 142) return NextResponse.json({ success: false, message: "Choose a physical count action with between 1 and 142 rows." }, { status: 400 });
    const seen = new Set<string>();
    for (const count of counts) {
      if (typeof count.sku !== "string" || seen.has(count.sku) || !catalogBySku.has(count.sku) || !parseCount(count.physicalQuantity) || typeof count.reason !== "string" || count.reason.trim().length < 4 || count.reason.trim().length > 500) {
        return NextResponse.json({ success: false, message: "Each row needs a unique active SKU, non-negative whole physical count, and reason (4–500 characters)." }, { status: 400 });
      }
      seen.add(count.sku);
    }
    await db.runTransaction(async (transaction) => {
      const entries = counts.map((count) => ({ count, catalog: catalogBySku.get(count.sku)!, ref: db.collection("inventory").doc(count.sku), auditRef: db.collection("inventoryAudits").doc(), verificationRef: db.collection("inventoryVerificationAudits").doc() }));
      const snapshots = await Promise.all(entries.map(({ ref }) => transaction.get(ref)));
      entries.forEach(({ count, catalog: row, ref, auditRef, verificationRef }, index) => {
        const snapshot = snapshots[index];
        const oldQuantity = snapshot.exists ? snapshot.get("quantity") : null;
        const reserved = snapshot.exists ? snapshot.get("reservedQuantity") ?? 0 : 0;
        if (snapshot.exists && (!parseCount(oldQuantity) || !parseCount(reserved) || reserved > Number(oldQuantity))) throw new Error("An inventory row has invalid quantity or reservation data. Reconcile it before saving this batch.");
        if (snapshot.exists && snapshot.get("sku") !== undefined && snapshot.get("sku") !== row.sku) throw new Error("A stored SKU does not match its document ID. Reconcile the mapping before saving this batch.");
        let countResult;
        try { countResult = physicalCountResult({ physicalQuantity: count.physicalQuantity, reservedQuantity: Number(reserved), previousQuantity: oldQuantity }); }
        catch { throw new Error(`Reserved stock for ${count.sku} exceeds the physical count. Reconcile affected orders first.`); }
        const fields = { sku: row.sku, quantity: countResult.quantity, reservedQuantity: countResult.reservedQuantity, physicalStockVerified: true, physicalStockVerifiedAt: FieldValue.serverTimestamp(), physicalStockVerifiedBy: admin.uid, physicalStockVerifiedReason: count.reason.trim(), updatedAt: FieldValue.serverTimestamp(), updatedBy: admin.uid };
        if (snapshot.exists) transaction.update(ref, fields);
        else transaction.create(ref, { ...fields, createdAt: FieldValue.serverTimestamp() });
        transaction.create(auditRef, { action: "physical_count", sku: row.sku, adminUid: admin.uid, reason: count.reason.trim(), oldQuantity, newQuantity: countResult.quantity, reservedQuantity: countResult.reservedQuantity, occurredAt: FieldValue.serverTimestamp() });
        transaction.create(verificationRef, { sku: row.sku, previousQuantity: oldQuantity, quantity: countResult.quantity, reservedQuantity: countResult.reservedQuantity, availableQuantity: countResult.availableQuantity, verifiedBy: admin.uid, verifiedAt: FieldValue.serverTimestamp(), reason: count.reason.trim(), source: "admin_physical_count" });
      });
    });
    return NextResponse.json({ success: true, count: counts.length, message: `${counts.length} physical count${counts.length === 1 ? "" : "s"} saved and verified.` });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 409;
    return NextResponse.json({ success: false, message: error instanceof AdminAccessError ? error.message : error instanceof Error ? error.message : "Could not save the inventory change." }, { status });
  }
}
