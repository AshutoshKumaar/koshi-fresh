import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { AdminAccessError, requireAdmin } from "@/lib/admin-access";
import { getAdminDb } from "@/lib/firebase-admin";
import { codCollectionDecision } from "@/lib/order-lifecycle.mjs";

export const runtime = "nodejs";

function validOrderId(value: string) {
  return Boolean(value) && value.length <= 160 && !/[/\.\[\]#?]/.test(value);
}

export async function POST(request: Request, context: { params: Promise<{ orderId: string }> }) {
  try {
    const admin = await requireAdmin(request);
    const { orderId } = await context.params;
    if (!validOrderId(orderId)) return NextResponse.json({ success: false, message: "Order not found." }, { status: 404 });
    const body = await request.json().catch(() => null) as { amount?: unknown; reference?: unknown } | null;
    const reference = typeof body?.reference === "string" ? body.reference.trim() : "";
    if (typeof body?.amount !== "number" || !Number.isFinite(body.amount) || body.amount <= 0 || !Number.isSafeInteger(Math.round(body.amount * 100)) || (reference && (reference.length > 120 || !/^[\w .\-/]+$/.test(reference)))) {
      return NextResponse.json({ success: false, message: "Enter the exact collected amount and a valid optional reference." }, { status: 400 });
    }
    const db = getAdminDb();
    const orderRef = db.collection("orders").doc(orderId);
    const auditRef = db.collection("codCollections").doc(orderId);
    await db.runTransaction(async (transaction) => {
      const [snapshot, priorCollection] = await Promise.all([transaction.get(orderRef), transaction.get(auditRef)]);
      if (!snapshot.exists) throw new Error("Order not found.");
      if (priorCollection.exists) throw new Error("COD collection has already been recorded for this order.");
      const data = snapshot.data() ?? {};
      const payment = data.payment && typeof data.payment === "object" ? data.payment as Record<string, unknown> : {};
      const pricing = data.pricing && typeof data.pricing === "object" ? data.pricing as Record<string, unknown> : {};
      const method = data.paymentMethod ?? payment.method;
      const status = data.paymentStatus ?? payment.status;
      const orderStatus = data.orderStatus;
      const total = Number(pricing.total);
      const decision = codCollectionDecision({ method, paymentStatus: status, orderStatus, amount: body?.amount, total });
      if (!decision.ok) throw new Error(decision.reason === "not_delivered" ? "Record COD collection only after the order is delivered." : decision.reason === "amount_mismatch" ? "Collected amount must exactly match the saved order total." : "This order is not awaiting COD collection.");
      const collectedAt = FieldValue.serverTimestamp();
      transaction.update(orderRef, {
        paymentMethod: "COD", paymentStatus: "COLLECTED",
        "payment.method": "cod", "payment.status": "collected", "payment.collectedAmount": body?.amount,
        "payment.collectedAt": collectedAt, "payment.collectedBy": admin.uid, "payment.collectionReference": reference || null,
        codCollectedAt: collectedAt, codCollectedBy: admin.uid,
        statusHistory: FieldValue.arrayUnion({ status: "cod_collected", timestamp: new Date(), note: "Cash on delivery collected by admin" }),
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.create(auditRef, { orderId, amount: body?.amount, collectedBy: admin.uid, collectedAt, reference: reference || null, source: "admin_cod_collection" });
    });
    return NextResponse.json({ success: true, message: "COD collection recorded." });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 409;
    return NextResponse.json({ success: false, message: error instanceof AdminAccessError ? error.message : error instanceof Error ? error.message : "Could not record COD collection." }, { status });
  }
}
