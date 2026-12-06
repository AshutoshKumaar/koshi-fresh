import { FieldValue } from "firebase-admin/firestore";
import { capturedPaymentDisposition } from "./inventory-rules.mjs";
import { commitInventoryInTransaction } from "./firestore-inventory.mjs";
import { capturedReservationOutcome, classifyRazorpayOrderSchema } from "./order-lifecycle.mjs";

function reservationEntries(data) {
  const reservation = data.inventoryReservation && typeof data.inventoryReservation === "object" ? data.inventoryReservation : {};
  if (!Array.isArray(reservation.items)) return [];
  const grouped = new Map();
  for (const row of reservation.items) {
    if (!row || typeof row !== "object" || typeof row.sku !== "string" || !Number.isSafeInteger(row.quantity) || row.quantity <= 0) return null;
    grouped.set(row.sku, (grouped.get(row.sku) ?? 0) + row.quantity);
  }
  return [...grouped].map(([sku, quantity]) => ({ sku, quantity }));
}

/** Shared paid transition used by webhook and browser verification transactions. */
export async function applyCurrentCapturedPaymentInTransaction(transaction, orderRef, data, paymentId, razorpayOrderId, inventoryCollection) {
  const payment = data.payment && typeof data.payment === "object" ? data.payment : {};
  const knownPaymentId = typeof payment.transactionId === "string" ? payment.transactionId : "";
  const disposition = capturedPaymentDisposition(payment.status, knownPaymentId, paymentId);
  if (disposition.alreadyPaid) return { applied: false, duplicate: true, samePayment: disposition.samePayment, reason: disposition.samePayment ? "same_payment" : "different_payment_already_paid" };
  const reservation = data.inventoryReservation && typeof data.inventoryReservation === "object" ? data.inventoryReservation : {};
  const entries = reservationEntries(data);
  let commitSucceeded = false;
  if (entries?.length && reservation.status === "reserved") {
    const result = await commitInventoryInTransaction(transaction, inventoryCollection, entries, FieldValue.serverTimestamp());
    commitSucceeded = result.ok;
  }
  const hasOrderItems = Array.isArray(data.items) && data.items.length > 0;
  const outcome = entries === null || (hasOrderItems && entries.length === 0)
    ? { status: "needs_manual_review", manualReview: true }
    : capturedReservationOutcome(reservation.status, entries.length, commitSucceeded);
  transaction.update(orderRef, {
    "payment.method": "razorpay", "payment.status": "paid", "payment.transactionId": paymentId,
    "payment.razorpayOrderId": razorpayOrderId, "payment.paidAt": FieldValue.serverTimestamp(),
    paymentMethod: "PREPAID", paymentStatus: "PAID", paymentPending: false,
    paymentExpiresAt: FieldValue.delete(), "payment.checkoutLease": FieldValue.delete(),
    ...(outcome.status ? { "inventoryReservation.status": outcome.status, "inventoryReservation.updatedAt": FieldValue.serverTimestamp(), reservationStatus: outcome.status === "committed" ? "COMMITTED" : outcome.status === "needs_manual_review" ? "MANUAL_REVIEW" : "RESERVED" } : {}),
    ...(outcome.manualReview ? { fulfillment: { status: "manual_review", reason: "Payment captured after stock reservation was released or became inconsistent." }, ...(data.orderStatus === "cancelled" ? {} : { orderStatus: "verification_pending" }) } : {}),
    ...(!outcome.manualReview && data.orderStatus === "pending_payment" ? { orderStatus: "confirmed", "fulfillment.status": "confirmed", statusHistory: FieldValue.arrayUnion({ status: "confirmed", timestamp: new Date(), note: "Razorpay payment verified" }) } : {}),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { applied: true, duplicate: false, manualReview: outcome.manualReview };
}

/** Update only payment metadata for old orders; never mutate fulfillment, stock, items, or pricing. */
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
