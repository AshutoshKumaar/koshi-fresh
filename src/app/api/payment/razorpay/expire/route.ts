import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase-admin";
import { applyCapturedPayment, razorpayRequest, releaseExpiredReservation, releaseInventoryReservation } from "@/lib/razorpay";
import { shouldExpireCod } from "@/lib/order-lifecycle.mjs";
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
    let expiredCod = 0;
    for (const snapshot of snapshots.docs) {
      const data = snapshot.data();
      const expiresAt = data.paymentExpiresAt?.toDate?.()?.getTime?.() ?? 0;
      if (!expiresAt || expiresAt > Date.now()) continue;
      const payment = data.payment && typeof data.payment === "object" ? data.payment as Record<string, unknown> : {};
      if (payment.status === "paid") continue;
      const providerOrderId = typeof payment.razorpayOrderId === "string" ? payment.razorpayOrderId : "";
      let providerPayments: Array<{ id: string; order_id: string; amount: number; currency: string; status: string; created_at?: number }> = [];
      if (providerOrderId) {
        try {
          const result = await razorpayRequest<{ items?: typeof providerPayments }>(`/orders/${encodeURIComponent(providerOrderId)}/payments`);
          providerPayments = result.items ?? [];
        } catch {
          continue; // Never release stock when gateway state cannot be reconciled.
        }
      }
      const captured = providerPayments.find((item) => item.status === "captured" && item.order_id === providerOrderId);
      if (captured) {
        const expectedAmount = Math.round(Number(data.pricing?.total) * 100);
        if (captured.amount !== expectedAmount || captured.currency !== "INR") continue;
        await db.runTransaction(async (transaction) => {
          const current = await transaction.get(snapshot.ref);
          if (!current.exists) return;
          const currentData = current.data() ?? {};
          await applyCapturedPayment(transaction, snapshot.ref, currentData, captured.id, providerOrderId);
        });
        paid += 1;
        continue;
      }
      const stillPending = providerPayments.some((item) => (item.status === "created" || item.status === "authorized") && (item.created_at ?? Math.floor(Date.now() / 1000)) > Math.floor((Date.now() - 24 * 60 * 60_000) / 1000));
      if (stillPending) continue;
      if (await releaseExpiredReservation(snapshot.ref, providerOrderId)) expired += 1;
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
    return NextResponse.json({ success: true, expiredPrepaid: expired, expiredCod, reconciledPaid: paid });
  } catch (error) {
    console.error("Razorpay expiry reconciliation failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ success: false, message: "Payment expiry reconciliation failed." }, { status: 500 });
  }
}
