import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { paymentExpiryTime } from "./order-lifecycle.mjs";

/** Stable per attempt and short enough for Razorpay's receipt field. */
export function razorpayOrderCreationReceipt(orderId, leaseId) {
  const digest = createHash("sha256").update(String(orderId) + ":" + String(leaseId)).digest("hex").slice(0, 32);
  return "kf_" + digest;
}

export class RazorpayOrderCreationConflictError extends Error {
  constructor() {
    super("The order changed while payment was being prepared.");
    this.name = "RazorpayOrderCreationConflictError";
  }
}

function leaseExpiryMillis(value) {
  if (value instanceof Date) return value.getTime();
  if (value && typeof value.toDate === "function") {
    const date = value.toDate();
    return date instanceof Date ? date.getTime() : 0;
  }
  return Number.isFinite(value) ? Number(value) : 0;
}

function rejectOrderCreation() {
  throw new RazorpayOrderCreationConflictError();
}

/** Validate the latest Firestore state before linking a provider order. */
export async function persistRazorpayOrderInTransaction(transaction, orderRef, {
  userId, providerOrderId, leaseId, receipt, now = Date.now(),
}) {
  const snapshot = await transaction.get(orderRef);
  if (!snapshot.exists || snapshot.get("userId") !== userId) rejectOrderCreation();

  const order = snapshot.data() ?? {};
  const payment = order.payment && typeof order.payment === "object" ? order.payment : {};
  const cancellation = order.cancellationRequest && typeof order.cancellationRequest === "object"
    ? order.cancellationRequest : {};
  if (
    order.orderStatus !== "pending_payment"
    || typeof order.cancellationReason === "string"
    || ["pending_refund", "approved"].includes(cancellation.status)
    || ["pending_refund", "approved"].includes(order.cancellationStatus)
  ) rejectOrderCreation();

  if (
    payment.method !== "razorpay"
    || payment.status !== "pending"
    || order.paymentPending !== true
  ) rejectOrderCreation();

  const paymentExpiresAt = paymentExpiryTime(order.paymentExpiresAt);
  if (!Number.isFinite(paymentExpiresAt) || paymentExpiresAt <= now) rejectOrderCreation();

  const savedProviderId = payment.razorpayOrderId;
  if (typeof savedProviderId === "string" && savedProviderId) {
    if (savedProviderId !== providerOrderId) rejectOrderCreation();
    return "already_linked";
  }
  if (savedProviderId !== undefined && savedProviderId !== null) rejectOrderCreation();

  const lease = payment.orderCreateLease;
  if (
    !lease
    || typeof lease !== "object"
    || Array.isArray(lease)
    || lease.token !== leaseId
    || lease.receipt !== receipt
    || !Number.isFinite(leaseExpiryMillis(lease.expiresAt))
    || leaseExpiryMillis(lease.expiresAt) <= now
  ) rejectOrderCreation();

  transaction.update(orderRef, {
    "payment.razorpayOrderId": providerOrderId,
    "payment.orderCreateLease": FieldValue.delete(),
    "payment.checkoutLease": { token: leaseId, expiresAt: new Date(now + 15 * 60_000) },
    updatedAt: FieldValue.serverTimestamp(),
  });
  return "saved";
}

function validProviderOrder(order, { receipt, orderId, amount, currency }) {
  return Boolean(order
    && typeof order.id === "string"
    && order.id.length > 0
    && order.receipt === receipt
    && order.amount === amount
    && order.currency === currency
    && order.notes
    && order.notes.koshi_order_id === orderId);
}

/**
 * Recover an order created before a persistence failure, or create one using
 * Razorpay's unique receipt. Reusing the same receipt makes ambiguous retries
 * safe: the provider rejects another order for that receipt.
 */
/**
 * @typedef {{ id: string, receipt?: string, amount: number, currency: string, notes?: Record<string, string> }} RazorpayOrder
 * @param {{
 *   orderId: string,
 *   receipt: string,
 *   amount: number,
 *   currency?: string,
 *   findByReceipt: (receipt: string) => Promise<RazorpayOrder[]>,
 *   createOrder: (input: { receipt: string, amount: number, currency: string, orderId: string }) => Promise<RazorpayOrder>,
 *   persistOrder: (providerOrderId: string) => Promise<void>
 * }} options
 * @returns {Promise<RazorpayOrder>}
 */export async function createOrRecoverRazorpayOrder({ orderId, receipt, amount, currency = "INR", findByReceipt, createOrder, persistOrder }) {
  const findExisting = async () => {
    const result = await findByReceipt(receipt);
    if (!Array.isArray(result)) throw new Error("Razorpay order lookup returned an invalid response.");
    const exact = result.filter((order) => order?.receipt === receipt);
    if (exact.length > 1) throw new Error("Multiple Razorpay orders matched one payment attempt.");
    if (!exact.length) return null;
    if (!validProviderOrder(exact[0], { receipt, orderId, amount, currency })) {
      throw new Error("The existing Razorpay order does not match this payment attempt.");
    }
    return exact[0];
  };

  let providerOrder = await findExisting();
  if (!providerOrder) {
    try {
      providerOrder = await createOrder({ receipt, amount, currency, orderId });
      if (!validProviderOrder(providerOrder, { receipt, orderId, amount, currency })) {
        throw new Error("Razorpay order details did not match the saved order.");
      }
    } catch (createError) {
      // A timeout or duplicate-receipt response may mean the provider created
      // the order but the response was lost. Recover it before returning failure.
      providerOrder = await findExisting();
      if (!providerOrder) throw createError;
    }
  }

  await persistOrder(providerOrder.id);
  return providerOrder;
}
