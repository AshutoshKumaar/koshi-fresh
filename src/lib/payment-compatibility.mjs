import { FieldValue } from "firebase-admin/firestore";
import { capturedPaymentDisposition } from "./inventory-rules.mjs";
import { reservationMetadataPolicy } from "./reservation-policy.mjs";
import { commitInventoryInTransaction, releaseInventoryInTransaction } from "./firestore-inventory.mjs";
import { canReleaseExpiredPrepaid, classifyRazorpayOrderSchema, paymentExpiryTime } from "./order-lifecycle.mjs";

export async function releaseExpiredPrepaidInTransaction(transaction, orderRef, data, inventoryCollection, now = Date.now()) {
  const payment = data.payment && typeof data.payment === "object" ? data.payment : {};
  if (!canReleaseExpiredPrepaid({
    method: data.paymentMethod ?? payment.method,
    paymentRecordMethod: payment.method,
    paymentStatus: data.paymentStatus ?? payment.status,
    paymentRecordStatus: payment.status,
    paymentPending: data.paymentPending,
    orderStatus: data.orderStatus,
    expiresAt: paymentExpiryTime(data.paymentExpiresAt),
    now,
  })) return false;

  const reservationPolicy = reservationMetadataPolicy(data);
  if (reservationPolicy.kind === "invalid") return false;
  if (reservationPolicy.kind === "reserved") {
    const entries = [...reservationPolicy.grouped].map(([sku, quantity]) => ({ sku, quantity }));
    const result = await releaseInventoryInTransaction(transaction, inventoryCollection, entries, FieldValue.serverTimestamp());
    if (!result.ok) return false;
    transaction.update(orderRef, { "inventoryReservation.status": "released", "inventoryReservation.updatedAt": FieldValue.serverTimestamp(), reservationStatus: "RELEASED" });
  }
  transaction.update(orderRef, {
    "payment.status": "failed",
    "payment.failureReason": "Payment window expired",
    paymentPending: false,
    paymentStatus: "FAILED",
    paymentExpiresAt: FieldValue.delete(),
    "payment.checkoutLease": FieldValue.delete(),
    paymentExpiredAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return true;
}

/** Shared paid transition used by webhook and browser verification transactions. */
/**
 * @returns {Promise<{ applied: boolean, duplicate: boolean, samePayment?: boolean, manualReview?: boolean, reason?: string }>}
 */
export async function applyCurrentCapturedPaymentInTransaction(transaction, orderRef, data, paymentId, razorpayOrderId, inventoryCollection) {
  const payment = data.payment && typeof data.payment === "object" ? data.payment : {};
  const knownPaymentId = typeof payment.transactionId === "string" ? payment.transactionId : "";
  const disposition = capturedPaymentDisposition(payment.status, knownPaymentId, paymentId);
  if (disposition.alreadyPaid) {
    const fulfillment = data.fulfillment && typeof data.fulfillment === "object" ? data.fulfillment : {};
    const manualReview = data.reservationStatus === "MANUAL_REVIEW"
      || data.orderStatus === "verification_pending"
      || fulfillment.status === "manual_review";
    return {
      applied: false,
      duplicate: true,
      samePayment: disposition.samePayment,
      manualReview,
      reason: disposition.samePayment ? "same_payment" : "different_payment_already_paid",
    };
  }

  const reservationPolicy = reservationMetadataPolicy(data);
  const expiryAt = paymentExpiryTime(data.paymentExpiresAt);
  const expiredWithoutActiveReservation = reservationPolicy.kind !== "untracked"
    && expiryAt > 0
    && expiryAt <= Date.now()
    && reservationPolicy.kind !== "reserved";

  let commitSucceeded = false;
  if (reservationPolicy.kind === "reserved") {
    const entries = [...reservationPolicy.grouped].map(([sku, quantity]) => ({ sku, quantity }));
    const result = await commitInventoryInTransaction(transaction, inventoryCollection, entries, FieldValue.serverTimestamp());
    commitSucceeded = result.ok;
  }

  const reservationOutcome = reservationPolicy.kind === "untracked"
    ? { status: "not_required", manualReview: false }
    : reservationPolicy.kind === "reserved" && commitSucceeded
      ? { status: "committed", manualReview: false }
      : { status: "needs_manual_review", manualReview: true };
  const outcome = expiredWithoutActiveReservation
    ? { status: "needs_manual_review", manualReview: true }
    : reservationOutcome;

  transaction.update(orderRef, {
    "payment.method": "razorpay", "payment.status": "paid", "payment.transactionId": paymentId,
    "payment.razorpayOrderId": razorpayOrderId, "payment.paidAt": FieldValue.serverTimestamp(),
    paymentMethod: "PREPAID", paymentStatus: "PAID", paymentPending: false,
    paymentExpiresAt: FieldValue.delete(), "payment.checkoutLease": FieldValue.delete(),
    ...(outcome.status ? { "inventoryReservation.status": outcome.status, "inventoryReservation.updatedAt": FieldValue.serverTimestamp(), reservationStatus: outcome.status === "committed" ? "COMMITTED" : outcome.status === "needs_manual_review" ? "MANUAL_REVIEW" : "NOT_REQUIRED" } : {}),
    ...(outcome.manualReview ? { fulfillment: { status: "manual_review", reason: "Payment was captured with missing, inconsistent, expired, or unavailable reservation state." }, ...(data.orderStatus === "cancelled" ? {} : { orderStatus: "verification_pending" }) } : {}),
    ...(!outcome.manualReview && data.orderStatus === "pending_payment" ? { orderStatus: "confirmed", "fulfillment.status": "confirmed", statusHistory: FieldValue.arrayUnion({ status: "confirmed", timestamp: new Date(), note: "Razorpay payment verified" }) } : {}),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { applied: true, duplicate: false, manualReview: outcome.manualReview };
}
/** Update only payment metadata for old orders; never mutate fulfillment, stock, items, or pricing. */
/**
 * @returns {Promise<{ applied: boolean, duplicate: boolean, samePayment?: boolean, manualReview?: boolean, reason?: string }>}
 */
export async function applyLegacyCapturedPaymentInTransaction(transaction, orderRef, data, paymentId, razorpayOrderId) {
  const payment = data.payment && typeof data.payment === "object" ? data.payment : {};
  if (classifyRazorpayOrderSchema(data) !== "legacy") return { applied: false, duplicate: false, reason: "not_legacy_prepaid" };
  if (typeof paymentId !== "string" || !paymentId || typeof razorpayOrderId !== "string" || !razorpayOrderId) return { applied: false, duplicate: false, reason: "missing_payment_reference" };
  if (payment.status === "paid") {
    return { applied: false, duplicate: true, samePayment: payment.transactionId === paymentId, reason: payment.transactionId === paymentId ? "same_payment" : "different_payment_already_paid" };
  }
  if (payment.status !== "pending" && payment.status !== "failed") return { applied: false, duplicate: false, reason: "legacy_payment_not_payable" };
  transaction.update(orderRef, {
    "payment.status": "paid",
    "payment.transactionId": paymentId,
    "payment.razorpayOrderId": razorpayOrderId,
    "payment.paidAt": FieldValue.serverTimestamp(),
    "payment.compatibilityPath": "legacy_provider_metadata",
    paymentPending: false,
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { applied: true, duplicate: false };
}

/** Record a legacy provider failure without using the newer reservation-release path. */
export async function applyLegacyPaymentFailureInTransaction(transaction, orderRef, data, reason) {
  const payment = data.payment && typeof data.payment === "object" ? data.payment : {};
  if (classifyRazorpayOrderSchema(data) !== "legacy") return false;
  if (payment.status === "paid" || (payment.status !== "pending" && payment.status !== "failed")) return false;
  transaction.update(orderRef, {
    "payment.status": "failed",
    "payment.failureReason": reason,
    "payment.failedAt": FieldValue.serverTimestamp(),
    "payment.compatibilityPath": "legacy_provider_metadata",
    paymentPending: false,
    updatedAt: FieldValue.serverTimestamp(),
  });
  return true;
}
