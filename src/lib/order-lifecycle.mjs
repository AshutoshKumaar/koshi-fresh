import { timingSafeEqual } from "node:crypto";

export const COD_CONFIRMATION_TTL_MS = 24 * 60 * 60 * 1000;

export function canonicalPaymentMethod(value) {
  return value === "cod" || value === "COD" ? "COD" : value === "upi" || value === "card" || value === "PREPAID" || value === "razorpay" ? "PREPAID" : null;
}

export function canCreateRazorpayOrder(value) {
  return canonicalPaymentMethod(value) === "PREPAID";
}

export function razorpayOrderMatchesInternalId(providerOrder, expectedProviderOrderId, internalOrderId) {
  return providerOrder?.id === expectedProviderOrderId && providerOrder?.notes?.koshi_order_id === internalOrderId;
}

/** Opaque per-attempt receipts made by razorpayOrderCreationReceipt; they never contain an order ID. */
const ATTEMPT_RECEIPT_PATTERN = /^kf_[0-9a-f]{32}$/;

/** Resolve only provider-supplied merchant metadata. Conflicting identifiers are never guessed. */
export function resolveInternalOrderIdFromRazorpayOrder(providerOrder) {
  const noteId = typeof providerOrder?.notes?.koshi_order_id === "string" ? providerOrder.notes.koshi_order_id.trim() : "";
  const receipt = typeof providerOrder?.receipt === "string" ? providerOrder.receipt.trim() : "";
  const receiptId = ATTEMPT_RECEIPT_PATTERN.test(receipt) ? "" : receipt;
  if (noteId && receiptId && noteId !== receiptId) return { ok: false, reason: "ambiguous", orderId: null };
  const orderId = noteId || receiptId;
  if (!orderId || orderId.length > 40 || !/^[A-Za-z0-9_-]+$/.test(orderId)) return { ok: false, reason: "missing_or_invalid", orderId: null };
  return { ok: true, reason: noteId ? "notes" : "receipt", orderId };
}

/** Legacy means the committed checkout shape: a prepaid method, with no reservation-era schema markers. */
export function classifyRazorpayOrderSchema(order) {
  const payment = order?.payment && typeof order.payment === "object" ? order.payment : {};
  const method = payment.method;
  if (method === "cod" || method === "COD" || order?.paymentMethod === "COD" || order?.paymentMethod === "cod") return "cod";
  if (method === "razorpay" || order?.inventoryReservation || order?.reservationStatus || order?.paymentStatus) return "current";
  if (method === "upi" || method === "card") return "legacy";
  return "unknown";
}

export function legacyCapturedPaymentDecision(order, paymentId) {
  const schema = classifyRazorpayOrderSchema(order);
  const payment = order?.payment && typeof order.payment === "object" ? order.payment : {};
  if (schema !== "legacy") return { ok: false, reason: schema === "cod" ? "cod_order" : "not_legacy" };
  if (typeof paymentId !== "string" || !paymentId) return { ok: false, reason: "missing_payment_id" };
  if (payment.status === "paid") return payment.transactionId === paymentId ? { ok: true, duplicate: true } : { ok: false, reason: "different_payment_already_paid" };
  return { ok: true, duplicate: false };
}

export function razorpayPaymentMatchesExpected(payment, { paymentId, providerOrderId, amountPaise, internalOrderId }) {
  return payment?.id === paymentId && payment?.order_id === providerOrderId && payment?.amount === amountPaise && payment?.currency === "INR" && ["captured", "failed", "authorized", "created"].includes(payment?.status) && (payment?.notes?.koshi_order_id === undefined || payment.notes.koshi_order_id === internalOrderId);
}

export function capturedReservationOutcome(reservationStatus, itemCount, commitSucceeded) {
  if (itemCount === 0) return { status: reservationStatus ?? null, manualReview: false };
  if (reservationStatus === "reserved" && commitSucceeded) return { status: "committed", manualReview: false };
  return { status: "needs_manual_review", manualReview: true };
}

export function safeHexSignatureMatch(expected, actual) {
  if (typeof actual !== "string" || typeof expected !== "string" || !/^[a-f\d]{64}$/i.test(actual) || !/^[a-f\d]{64}$/i.test(expected)) return false;
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(actual, "hex"));
}

export function canConfirmCod({ method, paymentStatus, reservationStatus }) {
  return canonicalPaymentMethod(method) === "COD" && ["collect_on_delivery", "COLLECT_ON_DELIVERY"].includes(paymentStatus) && ["reserved", "RESERVED", "not_required", "NOT_REQUIRED"].includes(reservationStatus);
}

export function canProcessOrder({ method, paymentStatus, orderStatus, reservationStatus }) {
  if (canonicalPaymentMethod(method) === "COD") return orderStatus === "cod_confirmed" && ["collect_on_delivery", "COLLECT_ON_DELIVERY"].includes(paymentStatus) && ["reserved", "RESERVED", "committed", "COMMITTED", "not_required", "NOT_REQUIRED"].includes(reservationStatus);
  return ["paid", "PAID"].includes(paymentStatus) && ["confirmed", "preparing"].includes(orderStatus) && ["committed", "COMMITTED", "not_required", "NOT_REQUIRED"].includes(reservationStatus);
}

export function canDispatchOrder({ method, paymentStatus, orderStatus, reservationStatus }) {
  if (canonicalPaymentMethod(method) === "COD") return ["preparing", "shipped"].includes(orderStatus) && ["collect_on_delivery", "COLLECT_ON_DELIVERY"].includes(paymentStatus) && ["reserved", "RESERVED", "committed", "COMMITTED", "not_required", "NOT_REQUIRED"].includes(reservationStatus);
  return ["paid", "PAID"].includes(paymentStatus) && ["preparing", "shipped"].includes(orderStatus) && ["committed", "COMMITTED", "not_required", "NOT_REQUIRED"].includes(reservationStatus);
}

export function codCollectionDecision({ method, paymentStatus, orderStatus, amount, total }) {
  if (canonicalPaymentMethod(method) !== "COD") return { ok: false, reason: "not_cod" };
  if (orderStatus !== "delivered") return { ok: false, reason: "not_delivered" };
  if (!["collect_on_delivery", "COLLECT_ON_DELIVERY"].includes(paymentStatus)) return { ok: false, reason: "already_collected_or_not_due" };
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(total) || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6 || Math.round(amount * 100) !== Math.round(total * 100)) return { ok: false, reason: "amount_mismatch" };
  return { ok: true };
}

export function shouldExpireCod({ orderStatus, method, expiresAt, now = Date.now() }) {
  return orderStatus === "cod_pending_confirmation" && canonicalPaymentMethod(method) === "COD" && Number.isFinite(expiresAt) && expiresAt <= now;
}

export function paymentExpiryTime(value) {
  if (Number.isFinite(value)) return Number(value);
  if (value instanceof Date) return value.getTime();
  if (value && typeof value.toDate === "function") {
    const date = value.toDate();
    return date instanceof Date ? date.getTime() : 0;
  }
  return 0;
}

export function canReleaseExpiredPrepaid({ method, paymentRecordMethod, paymentStatus, paymentRecordStatus, paymentPending, orderStatus, expiresAt, now = Date.now() }) {
  const paymentStatuses = [paymentStatus, paymentRecordStatus].filter((value) => typeof value === "string").map((value) => value.toLowerCase());
  const methods = [method, paymentRecordMethod].filter((value) => value !== undefined && value !== null);
  return canonicalPaymentMethod(method) === "PREPAID"
    && methods.every((value) => canonicalPaymentMethod(value) === "PREPAID")
    && paymentPending === true
    && !paymentStatuses.some((status) => status === "paid" || status === "refunded")
    && ["pending_payment", "verification_pending"].includes(orderStatus)
    && Number.isFinite(expiresAt)
    && expiresAt > 0
    && expiresAt <= now;
}

/** A provider payment still open for authorization must never be released by a retry path. */
export function hasOpenRazorpayPayment(payments) {
  return Array.isArray(payments) && payments.some((payment) => payment && (payment.status === "created" || payment.status === "authorized"));
}

/** Existing order attempts with a created payment can be resumed against the same Razorpay order. */
export function razorpayRetryDisposition(payments) {
  if (!Array.isArray(payments)) return "unknown";
  if (payments.some((payment) => payment?.status === "captured")) return "captured";
  if (payments.some((payment) => payment?.status === "authorized")) return "authorized";
  if (payments.some((payment) => payment?.status === "created")) return "resumable";
  if (payments.some((payment) => payment?.status === "failed")) return "retryable";
  return "retryable";
}

export function expiredPaymentResolution(payments) {
  if (!Array.isArray(payments) || payments.length === 0) return "unresolved";
  if (payments.some((payment) => payment?.status === "authorized")) return "pending";
  if (payments.some((payment) => payment?.status === "created")) return "resumable";
  return payments.every((payment) => payment?.status === "failed") ? "safe_to_release" : "unresolved";
}

export function codPaymentStatusAfterDelivery(method) {
  return canonicalPaymentMethod(method) === "COD" ? "COLLECT_ON_DELIVERY" : null;
}

export function codReturnRequiresReturnWorkflow(orderStatus) {
  return ["shipped", "in_transit", "out_for_delivery", "delivered", "rto"].includes(orderStatus);
}

export function canCancelBeforeDispatch(orderStatus) {
  return ["pending_payment", "verification_pending", "cod_pending_confirmation", "cod_confirmed", "confirmed", "preparing"].includes(orderStatus);
}
