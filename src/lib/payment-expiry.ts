import type { DocumentReference } from "firebase-admin/firestore";
import { applyCapturedPayment, razorpayRequest, releaseExpiredReservation } from "@/lib/razorpay";
import { getAdminDb } from "@/lib/firebase-admin";
import {
  canReleaseExpiredPrepaid, classifyRazorpayOrderSchema, paymentExpiryTime,
  razorpayOrderMatchesInternalId, razorpayPaymentMatchesExpected, resolveInternalOrderIdFromRazorpayOrder,
} from "@/lib/order-lifecycle.mjs";
import { applyLegacyCapturedPaymentInTransaction } from "@/lib/payment-compatibility.mjs";

type ProviderPayment = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
  created_at?: number;
  notes?: Record<string, string>;
};

type ProviderOrder = {
  id: string;
  receipt?: string;
  notes?: Record<string, string>;
  amount: number;
  currency: string;
};

export type ExpiryReconciliation = "not_expired" | "paid" | "captured" | "expired" | "pending" | "unresolved" | "manual_review";

function paymentData(order: Record<string, unknown>) {
  return order.payment && typeof order.payment === "object" ? order.payment as Record<string, unknown> : {};
}

function isExpiredPendingPrepaid(order: Record<string, unknown>, now = Date.now()) {
  const payment = paymentData(order);
  return canReleaseExpiredPrepaid({
    method: order.paymentMethod ?? payment.method,
    paymentRecordMethod: payment.method,
    paymentStatus: order.paymentStatus ?? payment.status,
    paymentRecordStatus: payment.status,
    paymentPending: order.paymentPending,
    orderStatus: order.orderStatus,
    expiresAt: paymentExpiryTime(order.paymentExpiresAt),
    now,
  });
}

/** Reconcile an expired prepaid order with Razorpay before releasing its reserved stock. */
export async function reconcileExpiredPrepaidOrder(orderRef: DocumentReference): Promise<ExpiryReconciliation> {
  const snapshot = await orderRef.get();
  if (!snapshot.exists) return "unresolved";
  const order = snapshot.data() ?? {};
  const payment = paymentData(order);
  if (["paid", "refunded"].includes(String(order.paymentStatus ?? payment.status ?? "").toLowerCase())) return "paid";
  if (!isExpiredPendingPrepaid(order)) return "not_expired";

  const razorpayOrderId = typeof payment.razorpayOrderId === "string" ? payment.razorpayOrderId : "";
  let providerPayments: ProviderPayment[] = [];
  if (razorpayOrderId) {
    try {
      const providerOrder = await razorpayRequest<ProviderOrder>("/orders/" + encodeURIComponent(razorpayOrderId));
      const correlation = resolveInternalOrderIdFromRazorpayOrder(providerOrder);
      if (providerOrder.id !== razorpayOrderId || !correlation.ok || correlation.orderId !== orderRef.id) return "manual_review";
      const expectedAmount = Math.round(Number((order.pricing as Record<string, unknown> | undefined)?.total) * 100);
      if (!Number.isSafeInteger(expectedAmount) || providerOrder.amount !== expectedAmount || providerOrder.currency !== "INR") return "manual_review";
      const schema = classifyRazorpayOrderSchema(order);
      if (schema === "current" && !razorpayOrderMatchesInternalId(providerOrder, razorpayOrderId, orderRef.id)) return "manual_review";
      const result = await razorpayRequest<{ items?: ProviderPayment[] }>("/orders/" + encodeURIComponent(razorpayOrderId) + "/payments");
      providerPayments = result.items ?? [];
    } catch {
      return "unresolved";
    }

    const capturedPayments = providerPayments.filter((item) => item.status === "captured" && item.order_id === razorpayOrderId);
    if (capturedPayments.length > 1) return "manual_review";
    const captured = capturedPayments[0];
    if (captured) {
      const expectedAmount = Math.round(Number((order.pricing as Record<string, unknown> | undefined)?.total) * 100);
      if (!razorpayPaymentMatchesExpected(captured, { paymentId: captured.id, providerOrderId: razorpayOrderId, amountPaise: expectedAmount, internalOrderId: orderRef.id })) return "manual_review";
      const db = getAdminDb();
      const result = await db.runTransaction(async (transaction) => {
        const currentSnapshot = await transaction.get(orderRef);
        if (!currentSnapshot.exists) return { state: "manual_review" as const };
        const current = currentSnapshot.data() ?? {};
        const currentPayment = paymentData(current);
        if (currentPayment.razorpayOrderId && currentPayment.razorpayOrderId !== razorpayOrderId) return { state: "manual_review" as const };
        if (["paid", "refunded"].includes(String(current.paymentStatus ?? currentPayment.status ?? "").toLowerCase())) {
          return currentPayment.transactionId === captured.id ? { state: "paid" as const } : { state: "manual_review" as const };
        }
        if (!isExpiredPendingPrepaid(current)) return { state: "manual_review" as const };
        const schema = classifyRazorpayOrderSchema(current);
        const applied = schema === "legacy"
          ? await applyLegacyCapturedPaymentInTransaction(transaction, orderRef, current, captured.id, razorpayOrderId)
          : schema === "current" && currentPayment.method === "razorpay"
            ? await applyCapturedPayment(transaction, orderRef, current, captured.id, razorpayOrderId)
            : { applied: false, duplicate: false, reason: "order_schema_changed" };
        if (applied.samePayment) return { state: "paid" as const };
        if (applied.applied) return { state: "manualReview" in applied && applied.manualReview ? "manual_review" as const : "captured" as const };
        return { state: "manual_review" as const };
      });
      return result.state;
    }

    const staleBefore = Math.floor((Date.now() - 24 * 60 * 60_000) / 1000);
    if (providerPayments.some((item) => (item.status === "created" || item.status === "authorized") && (item.created_at ?? Math.floor(Date.now() / 1000)) > staleBefore)) return "pending";
  }

  return await releaseExpiredReservation(orderRef, razorpayOrderId) ? "expired" : "not_expired";
}
