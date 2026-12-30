import { FieldValue, Timestamp } from "firebase-admin/firestore";
import {
  canCancelBeforeDispatch, canConfirmCod, canProcessOrder, canonicalPaymentMethod, codPaymentStatusAfterDelivery, codReturnRequiresReturnWorkflow,
} from "./order-lifecycle.mjs";

const transitions = {
  verification_pending: ["confirmed", "cancelled"],
  pending_payment: ["cancelled"],
  cod_pending_confirmation: ["cod_confirmed", "cancelled"],
  cod_confirmed: ["preparing", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["cancelled"],
  shipped: ["in_transit", "rto"],
  in_transit: ["out_for_delivery", "rto"],
  out_for_delivery: ["delivered", "rto"],
};

const normalized = (value) => typeof value === "string" ? value.toLowerCase().trim() : "";

export function prepareAdminOrderStatusUpdate({ data, currentStatus, targetStatus }) {
  if (!(transitions[currentStatus] ?? []).includes(targetStatus)) return { ok: false, reason: "transition" };

  const payment = data.payment && typeof data.payment === "object" ? data.payment : {};
  const method = canonicalPaymentMethod(data.paymentMethod ?? payment.method);
  const paymentStatus = normalized(data.paymentStatus ?? payment.status);
  const reservation = data.inventoryReservation && typeof data.inventoryReservation === "object" ? data.inventoryReservation : {};
  const reservationStatus = normalized(reservation.status ?? data.reservationStatus);
  const hasTrackedReservation = Array.isArray(reservation.items) && reservation.items.length > 0;
  const inventoryNotRequired = reservation.tracking === "not_tracked" && reservationStatus === "not_required";

  if (targetStatus === "cod_confirmed" && (!canConfirmCod({ method, paymentStatus, reservationStatus }) || (!hasTrackedReservation && !inventoryNotRequired))) {
    return { ok: false, reason: "cod_not_confirmable" };
  }
  if (targetStatus === "confirmed" && (method !== "PREPAID" || paymentStatus !== "paid" || hasTrackedReservation && reservationStatus !== "committed")) {
    return { ok: false, reason: "prepaid_not_paid" };
  }
  if (targetStatus === "preparing") {
    const ready = canProcessOrder({ method, paymentStatus, orderStatus: currentStatus, reservationStatus });
    const reservationReady = inventoryNotRequired || !hasTrackedReservation || method === "PREPAID" && reservationStatus === "committed" || method === "COD" && ["reserved", "committed"].includes(reservationStatus);
    if (!ready || !reservationReady) return { ok: false, reason: method === "PREPAID" ? "prepaid_not_ready" : "cod_not_confirmable" };
  }
  if (targetStatus === "cancelled" && (!canCancelBeforeDispatch(currentStatus) || codReturnRequiresReturnWorkflow(currentStatus))) {
    return { ok: false, reason: "cannot_cancel" };
  }
  if (targetStatus === "cancelled" && method === "PREPAID" && paymentStatus === "paid") {
    return { ok: false, reason: "paid_order_cannot_cancel" };
  }

  return {
    ok: true,
    patch: {
      orderStatus: targetStatus,
      "fulfillment.status": targetStatus,
      "shipping.status": targetStatus,
      ...(targetStatus === "cancelled" && method === "PREPAID" ? { paymentStatus: "FAILED", "payment.status": "failed", "payment.failureReason": "Order cancelled before payment" } : {}),
      ...(targetStatus === "cancelled" ? { cancellationReason: method === "COD" ? "COD order rejected or cancelled before dispatch" : "Order cancelled before dispatch" } : {}),
      ...(targetStatus === "delivered" && method === "COD" ? { paymentStatus: codPaymentStatusAfterDelivery(method), "payment.status": "collect_on_delivery" } : {}),
      ...(targetStatus === "cod_confirmed" ? { codConfirmationExpiresAt: FieldValue.delete() } : {}),
      statusHistory: FieldValue.arrayUnion({
        status: targetStatus,
        timestamp: Timestamp.now(),
        note: targetStatus === "cod_confirmed" ? "COD order confirmed" : targetStatus === "confirmed" ? "Prepaid order confirmed" : targetStatus === "preparing" ? "Preparation started" : `Order ${targetStatus.replaceAll("_", " ")}`,
      }),
      updatedAt: FieldValue.serverTimestamp(),
    },
  };
}
/** Recheck prepaid payment safety on the latest snapshot inside cancellation transactions. */
export function canSafelyCancelPrepaidOrder(data) {
  const payment = data.payment && typeof data.payment === "object" ? data.payment : {};
  const method = canonicalPaymentMethod(data.paymentMethod ?? payment.method);
  if (method !== "PREPAID") return true;

  const paymentStatus = normalized(data.paymentStatus ?? payment.status);
  const paymentRecordStatus = normalized(payment.status);
  const verifiedFailure = paymentRecordStatus === "failed"
    && data.paymentPending !== true
    && paymentStatus === "failed";
  if (verifiedFailure) return true;
  if (["paid", "captured", "authorized", "refunded"].includes(paymentStatus)
    || ["paid", "captured", "authorized", "refunded"].includes(paymentRecordStatus)) return false;

  const hasProviderOrder = typeof payment.razorpayOrderId === "string" && payment.razorpayOrderId.length > 0;
  return !hasProviderOrder;
}
