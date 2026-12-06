import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { AdminAccessError, requireAdmin } from "@/lib/admin-access";
import { getAdminDb } from "@/lib/firebase-admin";
import { restockInventoryOnceInTransaction } from "@/lib/inventory-restock.mjs";

export const runtime = "nodejs";
function validOrderId(value: string) { return Boolean(value) && value.length <= 160 && !/[/\.\[\]#?]/.test(value); }

export async function POST(request: Request, context: { params: Promise<{ orderId: string }> }) {
  try {
    const admin = await requireAdmin(request);
    const { orderId } = await context.params;
    if (!validOrderId(orderId)) return NextResponse.json({ success: false, message: "Order not found." }, { status: 404 });
    const body = await request.json().catch(() => null) as { physicallyConfirmed?: unknown } | null;
    if (body?.physicallyConfirmed !== true) return NextResponse.json({ success: false, message: "Confirm that the returned goods are physically present, inspected, and back in sellable stock." }, { status: 400 });
    const db = getAdminDb();
    const orderRef = db.collection("orders").doc(orderId);
    const auditRef = db.collection("inventoryRestockAudits").doc(orderId);
    let auditItems: Array<{ sku: string; quantity: number; previousQuantity: number; newQuantity: number }> = [];
    await db.runTransaction(async (transaction) => {
      const [snapshot, auditSnapshot] = await Promise.all([transaction.get(orderRef), transaction.get(auditRef)]);
      if (!snapshot.exists) throw new Error("Order not found.");
      if (auditSnapshot.exists) throw new Error("Inventory restock has already been recorded for this order.");
      const order = snapshot.data() ?? {};
      const result = await restockInventoryOnceInTransaction(transaction, {
        orderRef, inventoryCollection: db.collection("inventory"), auditRef, order, adminUid: admin.uid,
        updatedAt: FieldValue.serverTimestamp(), physicallyConfirmed: true,
      });
      if (!result.ok || !result.items) throw new Error(result.reason === "stock_not_verified" ? "One or more inventory records are missing or not physically verified; no stock was restocked." : result.reason === "already_restocked" ? "Inventory restock has already been recorded for this order." : "This order is not eligible for physical restock or lacks cancellation approval.");
      auditItems = result.items;
    });
    return NextResponse.json({ success: true, items: auditItems, message: "Verified inventory was restored and audited." });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : error instanceof Error && error.message === "Order not found." ? 404 : 409;
    return NextResponse.json({ success: false, message: error instanceof AdminAccessError ? error.message : error instanceof Error ? error.message : "Could not restock inventory." }, { status });
  }
}
