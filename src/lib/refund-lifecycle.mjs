import { createHash } from "node:crypto";
import { canonicalPaymentMethod } from "./order-lifecycle.mjs";
import { FieldValue } from "firebase-admin/firestore";

const DISPATCHED = new Set(["shipped", "in_transit", "out_for_delivery", "delivered", "rto"]);
const REFUND_STATUSES = new Set(["pending", "processed", "failed"]);

export function cancellationEligibility(order) {
  const payment = order?.payment ?? {};
  const shipping = order?.shipping ?? {};
  const status = order?.orderStatus;
  if (canonicalPaymentMethod(order?.paymentMethod ?? payment.method) !== "PREPAID") return { ok: false, reason: "not_prepaid" };
  if (!(["PAID", "paid"].includes(order?.paymentStatus ?? payment.status)) || typeof payment.transactionId !== "string" || !payment.transactionId) return { ok: false, reason: "payment_not_captured" };
  if (!new Set(["confirmed", "preparing"]).has(status)) return { ok: false, reason: "order_not_cancellable" };
  if (DISPATCHED.has(status) || shipping.provider || shipping.shipmentId || shipping.awb || shipping.trackingId || order?.shiprocket?.shipment_id || order?.shiprocket?.awb_code || order?.dispatch?.dispatchedAt) return { ok: false, reason: "already_dispatched" };
  if (order?.cancellationRequest?.status === "pending_refund" || order?.cancellationRequest?.status === "approved") return { ok: false, reason: "cancellation_in_progress" };
  const reservation = order?.inventoryReservation ?? {};
  const inventoryNotRequired = reservation.tracking === "not_tracked" && reservation.status === "not_required";
  if (reservation.status !== "committed" && !inventoryNotRequired) return { ok: false, reason: "reservation_not_committed" };
  return { ok: true };
}

/** @param {{ amount: number, capturedAmount: number, orderTotal: number, priorRefunds?: Array<{ amount?: number, status?: string }> }} options */
export function exactFullRefundAmount({ amount, capturedAmount, orderTotal, priorRefunds = [] }) {
  if (![amount, capturedAmount, orderTotal].every(Number.isSafeInteger) || amount <= 0 || capturedAmount !== orderTotal || amount !== orderTotal) return { ok: false, reason: "amount_mismatch" };
  if (priorRefunds.some((refund) => refund?.status !== "failed")) return { ok: false, reason: "prior_refund_exists" };
  return { ok: true };
}

export function normalizeRefundStatus(status) {
  return REFUND_STATUSES.has(status) ? status : "pending";
}

export function refundIdempotencyKey(orderId, paymentId, attempt = 1) {
  return `koshi_refund_${createHash("sha256").update(`${orderId}:${paymentId}:${attempt}`).digest("hex").slice(0, 40)}`;
}

export function refundWebhookMatches(refund, expected) {
  return refund?.id === expected.refundId && refund?.payment_id === expected.paymentId && refund?.amount === expected.amountPaise && refund?.currency === "INR" && REFUND_STATUSES.has(refund?.status);
}

export function refundFinalState(status) {
  if (status === "processed") return { paymentStatus: "REFUNDED", orderStatus: "cancelled", cancellationStatus: "approved" };
  if (status === "failed") return { paymentStatus: "PAID", orderStatus: "confirmed", cancellationStatus: "refund_failed" };
  return { paymentStatus: "PAID", orderStatus: "cancellation_pending", cancellationStatus: "pending_refund" };
}

export function shouldRestock({ orderStatus, paymentStatus, reservationStatus, physicallyConfirmed, shipmentId, shipmentCreated, dispatchedAt }) {
  return orderStatus === "cancelled" && paymentStatus === "REFUNDED" && reservationStatus === "committed" && physicallyConfirmed === true && !shipmentId && !shipmentCreated && !dispatchedAt;
}

export async function reserveRefundRequestInTransaction(transaction, { orderRef, refundRef, orderId, adminUid, now }) {
  const [orderSnapshot, refundSnapshot] = await Promise.all([transaction.get(orderRef), transaction.get(refundRef)]);
  if (!orderSnapshot.exists) return { ok: false, reason: "not_found" };
  const order = orderSnapshot.data() ?? {};
  const priorRefund = refundSnapshot.exists ? refundSnapshot.data() ?? {} : null;
  const retryableFailure = priorRefund?.status === "failed" && order?.cancellationRequest?.status === "refund_failed";
  if (priorRefund && !retryableFailure) return { ok: false, reason: "already_exists" };
  const eligibility = cancellationEligibility(order);
  if (!eligibility.ok) return { ok: false, reason: eligibility.reason };
  const payment = order.payment ?? {};
  const pricing = order.pricing ?? {};
  const paymentId = typeof payment.transactionId === "string" ? payment.transactionId : "";
  const amount = Number(pricing.total);
  if (!paymentId || !Number.isSafeInteger(Math.round(amount * 100)) || amount <= 0) return { ok: false, reason: "invalid_payment_or_total" };
  const amountPaise = Math.round(amount * 100);
  const attempt = retryableFailure ? (Number(priorRefund.attempt) || 1) + 1 : 1;
  const idempotencyKey = refundIdempotencyKey(orderId, paymentId, attempt);
  const previousOrderStatus = order.orderStatus;
  if (retryableFailure) {
    transaction.update(refundRef, {
      attempts: FieldValue.arrayUnion({ attempt: priorRefund.attempt ?? 1, refundId: priorRefund.refundId ?? null, status: priorRefund.status, failureReason: priorRefund.failureReason ?? null, updatedAt: priorRefund.updatedAt ?? null }),
      attempt, orderId, paymentId, amount, amountPaise, status: "requesting", idempotencyKey,
      refundId: FieldValue.delete(), failureReason: FieldValue.delete(), requestedBy: adminUid, requestedAt: now, updatedAt: now,
    });
  } else {
    transaction.create(refundRef, { orderId, paymentId, amount, amountPaise, attempt, attempts: [], status: "requesting", idempotencyKey, requestedBy: adminUid, requestedAt: now, updatedAt: now });
  }
  transaction.update(orderRef, {
    orderStatus: "cancellation_pending", "fulfillment.status": "cancellation_pending",
    "cancellationRequest.status": "pending_refund", "cancellationRequest.previousOrderStatus": previousOrderStatus,
    "cancellationRequest.requestedBy": adminUid, "cancellationRequest.requestedAt": now,
    "cancellationRequest.physicalRestockApproved": true, "cancellationRequest.physicalRestockStatus": "pending",
    "cancellationRequest.physicalRestockBy": adminUid, "cancellationRequest.physicalRestockConfirmedAt": now,
    "payment.refundStatus": "requesting", "payment.refundAmount": amount,
    "payment.refundFailureReason": FieldValue.delete(),
    "payment.refundRequestedAt": now, "payment.refundRequestedBy": adminUid,
    statusHistory: FieldValue.arrayUnion({ status: "cancellation_pending", timestamp: new Date(), note: "Admin approved cancellation; awaiting verified Razorpay refund" }),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { ok: true, amount, amountPaise, paymentId, idempotencyKey, attempt };
}

export async function applyRefundWebhookInTransaction(transaction, { eventRef, refundRef, orderRef, event, refund }) {
  const [eventSnapshot, refundSnapshot, orderSnapshot] = await Promise.all([transaction.get(eventRef), transaction.get(refundRef), transaction.get(orderRef)]);
  if (eventSnapshot.exists) return { accepted: true, duplicate: true };
  if (!refundSnapshot.exists || !orderSnapshot.exists) return { accepted: false, duplicate: false };
  const saved = refundSnapshot.data() ?? {};
  const order = orderSnapshot.data() ?? {};
  const payment = order.payment ?? {};
  const orderId = orderRef.id;
  if (!refundWebhookMatches(refund, { refundId: saved.refundId, paymentId: saved.paymentId, amountPaise: saved.amountPaise }) || payment.transactionId !== refund.payment_id || saved.orderId !== orderId) return { accepted: false, duplicate: false };
  const status = normalizeRefundStatus(refund.status);
  if (["processed", "failed"].includes(saved.status)) {
    transaction.create(eventRef, { event, state: "refund_already_final", orderId, refundId: refund.id, receivedAt: FieldValue.serverTimestamp() });
    return { accepted: true, duplicate: false };
  }
  const cancellation = order.cancellationRequest ?? {};
  const priorStatus = typeof cancellation.previousOrderStatus === "string" ? cancellation.previousOrderStatus : "confirmed";
  const orderStatus = status === "processed" ? "cancelled" : status === "failed" ? priorStatus : "cancellation_pending";
  const cancellationStatus = status === "processed" ? "approved" : status === "failed" ? "refund_failed" : "pending_refund";
  const now = FieldValue.serverTimestamp();
  transaction.update(refundRef, { status, refundId: refund.id, updatedAt: now, failureReason: status === "failed" ? refund.error_reason ?? "Razorpay marked refund failed" : null, ...(status === "processed" ? { processedAt: now } : {}), ...(status === "failed" ? { failedAt: now } : {}) });
  transaction.update(orderRef, {
    "payment.refundStatus": status, "payment.refundUpdatedAt": now,
    ...(status === "processed" ? { paymentStatus: "REFUNDED", "payment.status": "refunded", "payment.refundedAt": now } : {}),
    ...(status === "failed" ? { "payment.refundFailureReason": refund.error_reason ?? "Razorpay marked refund failed" } : {}),
    orderStatus, "fulfillment.status": orderStatus, "cancellationRequest.status": cancellationStatus,
    "cancellationRequest.updatedAt": now,
    statusHistory: FieldValue.arrayUnion({ status: status === "processed" ? "cancelled" : status === "failed" ? "refund_failed" : "refund_pending", timestamp: new Date(), note: `Razorpay refund ${status}` }),
    updatedAt: FieldValue.serverTimestamp(),
  });
  transaction.create(eventRef, { event, state: "refund_processed", orderId, refundId: refund.id, receivedAt: FieldValue.serverTimestamp() });
  return { accepted: true, duplicate: false };
}
