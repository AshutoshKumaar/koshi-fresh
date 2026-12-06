import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { PRODUCTS } from "@/data/products";
import { AdminAccessError, requireAdmin } from "@/lib/admin-access";
import { getAdminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";
const TRACKED_BRANDS = new Set(["Koshi Fresh", "Madhur Phool Makhana", "Krishna Phool Makhana", "Madhuban Phool Makhana"]);

function catalogRows() {
  return PRODUCTS.filter((product) => product.storefrontVisible !== false && TRACKED_BRANDS.has(product.brand))
    .flatMap((product) => product.variants.map((variant) => ({ sku: variant.id, brand: product.brand, product: product.name, slug: product.slug, variant: variant.displayLabel ?? variant.weight })));
}

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const db = getAdminDb();
    const inventory = await db.collection("inventory").get();
    const bySku = new Map(inventory.docs.map((doc) => [doc.id, doc.data()]));
    const rows = catalogRows().map((row) => {
      const record = bySku.get(row.sku);
      const verified = record?.physicalStockVerified === true && Boolean(record?.physicalStockVerifiedAt);
      return { ...row, exists: Boolean(record), databaseQuantity: record?.quantity ?? null, reservedQuantity: record?.reservedQuantity ?? 0, verified, verifiedAt: record?.physicalStockVerifiedAt?.toDate?.()?.toISOString?.() ?? null };
    });
    const expected = new Set(rows.map((row) => row.sku));
    const unexpected = inventory.docs.filter((doc) => !expected.has(doc.id)).map((doc) => ({ sku: doc.id, databaseQuantity: doc.get("quantity") ?? null }));
    return NextResponse.json({ success: true, rows, unexpected });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof AdminAccessError ? error.message : "Could not load inventory records." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const body = await request.json().catch(() => null) as { sku?: unknown; physicalQuantity?: unknown; confirmPhysicalCount?: unknown } | null;
    if (typeof body?.sku !== "string" || body.confirmPhysicalCount !== true || !Number.isSafeInteger(body.physicalQuantity) || Number(body.physicalQuantity) < 0) {
      return NextResponse.json({ success: false, message: "Enter a non-negative whole physical count and confirm it was counted." }, { status: 400 });
    }
    const catalog = catalogRows().find((row) => row.sku === body.sku);
    if (!catalog) return NextResponse.json({ success: false, message: "This SKU is not in the active four-brand catalog." }, { status: 404 });
    const db = getAdminDb();
    const ref = db.collection("inventory").doc(catalog.sku);
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      const reserved = snapshot.exists ? snapshot.get("reservedQuantity") ?? 0 : 0;
      if (!Number.isSafeInteger(reserved) || reserved < 0 || reserved > 0) throw new Error("This SKU has an active reservation. Resolve its pending orders before verifying a new physical count.");
      const fields = {
        sku: catalog.sku,
        quantity: Number(body.physicalQuantity),
        reservedQuantity: 0,
        physicalStockVerified: true,
        physicalStockVerifiedAt: FieldValue.serverTimestamp(),
        physicalStockVerifiedBy: admin.uid,
        updatedAt: FieldValue.serverTimestamp(),
      };
      if (snapshot.exists) transaction.update(ref, fields);
      else transaction.create(ref, { ...fields, createdAt: FieldValue.serverTimestamp() });
      const auditRef = db.collection("inventoryVerificationAudits").doc();
      transaction.create(auditRef, { sku: catalog.sku, quantity: Number(body.physicalQuantity), verifiedBy: admin.uid, verifiedAt: FieldValue.serverTimestamp(), source: "admin_physical_count" });
    });
    return NextResponse.json({ success: true, sku: catalog.sku, message: "Physical count saved and marked verified." });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 409;
    return NextResponse.json({ success: false, message: error instanceof AdminAccessError ? error.message : error instanceof Error ? error.message : "Could not save the verified physical count." }, { status });
  }
}
