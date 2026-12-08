import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase-admin";
import { releaseInventoryReservation } from "@/lib/razorpay";
import { shouldExpireCod } from "@/lib/order-lifecycle.mjs";
import { reconcileExpiredPrepaidOrder } from "@/lib/payment-expiry";
import { FieldValue } from "firebase-admin/firestore";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || request.headers.get("authorization") !== `Bearer ${cronSecret}`) return NextResponse.json({ success: false }, { status: 401 });
  try {
    const db = getAdminDb();
    const snapshots = await db.collection("orders").where("paymentPending", "==", true).limit(250).get();
    let expired = 0;
    let paid = 0;
    let deferred = 0;
    let expiredCod = 0;
    for (const snapshot of snapshots.docs) {
      const state = await reconcileExpiredPrepaidOrder(snapshot.ref);
      if (state === "expired") expired += 1;
      else if (state === "paid" || state === "captured") paid += 1;
      else if (state === "pending" || state === "resumable" || state === "unresolved" || state === "manual_review") deferred += 1;
    }
    const codOrders = await db.collection("orders").where("orderStatus", "==", "cod_pending_confirmation").limit(250).get();
    for (const orderSnapshot of codOrders.docs) {
      const orderData = orderSnapshot.data();
      const codExpiry = orderData.codConfirmationExpiresAt?.toDate?.()?.getTime?.() ?? 0;
      const method = orderData.paymentMethod ?? orderData.payment?.method;
      if (!shouldExpireCod({ orderStatus: orderData.orderStatus, method, expiresAt: codExpiry })) continue;
      const didExpire = await db.runTransaction(async (transaction) => {
        const current = await transaction.get(orderSnapshot.ref);
        if (!current.exists) return false;
        const data = current.data() ?? {};
        const payment = data.payment && typeof data.payment === "object" ? data.payment as Record<string, unknown> : {};
        if (!shouldExpireCod({ orderStatus: data.orderStatus, method: data.paymentMethod ?? payment.method, expiresAt: data.codConfirmationExpiresAt?.toDate?.()?.getTime?.() ?? 0 })) return false;
        await releaseInventoryReservation(transaction, orderSnapshot.ref, data);
        transaction.update(orderSnapshot.ref, {
          orderStatus: "cancelled", cancellationReason: "COD confirmation window expired",
          codConfirmationExpiresAt: FieldValue.delete(), "fulfillment.status": "cancelled", "shipping.status": "cancelled",
          statusHistory: FieldValue.arrayUnion({ status: "cancelled", timestamp: new Date(), note: "COD confirmation window expired; reservation released" }),
          updatedAt: FieldValue.serverTimestamp(),
        });
        return true;
      });
      if (didExpire) expiredCod += 1;
    }
    return NextResponse.json({ success: true, expiredPrepaid: expired, expiredCod, reconciledPaid: paid, deferredPrepaid: deferred });
  } catch (error) {
    console.error("Razorpay expiry reconciliation failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ success: false, message: "Payment expiry reconciliation failed." }, { status: 500 });
  }
}
