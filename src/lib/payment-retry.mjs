import { FieldValue } from "firebase-admin/firestore";
import { reserveInventoryInTransaction } from "./firestore-inventory.mjs";
import { paymentExpiryTime } from "./order-lifecycle.mjs";
import { reservationMetadataPolicy } from "./reservation-policy.mjs";
import { razorpayOrderCreationReceipt } from "./razorpay-order-creation.mjs";

/** Reopen a retryable payment only after preserving the order's inventory policy. */
export async function prepareRetryableRazorpayPaymentInTransaction(transaction, orderRef, {
  userId, leaseId, paymentExpiresAt, inventoryCollection, now = Date.now(),
}) {
  const snapshot = await transaction.get(orderRef);
  if (!snapshot.exists || snapshot.get("userId") !== userId) return "missing";
  const order = snapshot.data() ?? {};
  const payment = order.payment && typeof order.payment === "object" ? order.payment : {};
  if (payment.status === "paid") return "paid";
  if (["paid", "refunded"].includes(String(order.paymentStatus ?? "").toLowerCase())) return "paid";
  if (order.paymentMethod === "COD" || payment.method !== "razorpay") return "blocked";
  if (order.orderStatus !== "pending_payment") return "blocked";
  const retryableFailedPayment = payment.status === "failed" && order.paymentPending === false;
  const activePendingPayment = payment.status === "pending" && order.paymentPending === true;
  if (!retryableFailedPayment && !activePendingPayment) return "blocked";
  const currentExpiry = paymentExpiryTime(order.paymentExpiresAt);
  if (currentExpiry > 0 && currentExpiry <= now) return "expired";

  const lease = payment.checkoutLease;
  const leaseExpiresAt = lease?.expiresAt?.toDate?.()?.getTime?.() ?? 0;
  if (lease?.token && lease.token !== leaseId && leaseExpiresAt > now) return "busy";

  const reservation = reservationMetadataPolicy(order);
  if (reservation.kind === "invalid") return "reservation-invalid";
  if (reservation.kind === "released") {
    if (!inventoryCollection) return "stock-unavailable";
    const result = await reserveInventoryInTransaction(transaction, inventoryCollection, reservation.grouped, FieldValue.serverTimestamp());
    if (!result.ok) return "stock-unavailable";
    transaction.update(orderRef, {
      "inventoryReservation.status": "reserved",
      "inventoryReservation.updatedAt": FieldValue.serverTimestamp(),
      reservationStatus: "RESERVED",
    });
  }

  transaction.update(orderRef, {
    "payment.status": "pending", paymentStatus: "PENDING", "payment.failureReason": FieldValue.delete(), paymentPending: true,
    paymentExpiresAt, "payment.checkoutLease": { token: leaseId, expiresAt: new Date(now + 15 * 60_000) },
    updatedAt: FieldValue.serverTimestamp(),
  });
  return "ready";
}

function leaseExpiryMillis(value) {
  if (value instanceof Date) return value.getTime();
  if (value && typeof value.toDate === "function") {
    const date = value.toDate();
    return date instanceof Date ? date.getTime() : 0;
  }
  return Number.isFinite(value) ? Number(value) : 0;
}

/** Claim one provider-order creation attempt, blocking every active lease. */
export async function claimRazorpayOrderCreationInTransaction(transaction, orderRef, {
  userId, leaseId, paymentExpiresAt, inventoryCollection, now = Date.now(),
}) {
  const snapshot = await transaction.get(orderRef);
  if (!snapshot.exists || snapshot.get("userId") !== userId) return { state: "missing" };
  const order = snapshot.data() ?? {};
  const payment = order.payment && typeof order.payment === "object" ? order.payment : {};
  if (payment.status === "paid" || ["paid", "refunded"].includes(String(order.paymentStatus ?? "").toLowerCase())) return { state: "paid" };

  if (typeof payment.razorpayOrderId === "string" && payment.razorpayOrderId.length > 0) {
    return { state: "ready", orderId: payment.razorpayOrderId };
  }

  const creationLease = payment.orderCreateLease;
  let receipt;
  if (creationLease !== undefined && creationLease !== null) {
    if (typeof creationLease !== "object" || Array.isArray(creationLease) || typeof creationLease.token !== "string" || !creationLease.token) {
      return { state: "busy" };
    }
    const expiresAt = leaseExpiryMillis(creationLease.expiresAt);
    // An incomplete lease cannot safely be assumed stale.
    if (!Number.isFinite(expiresAt) || expiresAt <= 0 || expiresAt > now) return { state: "busy" };
    // Older in-flight attempts used the internal order ID as their receipt.
    receipt = typeof creationLease.receipt === "string" && creationLease.receipt
      ? creationLease.receipt
      : orderRef.id.slice(0, 40);
  } else {
    receipt = razorpayOrderCreationReceipt(orderRef.id, leaseId);
  }

  const retryState = await prepareRetryableRazorpayPaymentInTransaction(transaction, orderRef, {
    userId, leaseId, paymentExpiresAt, inventoryCollection, now,
  });
  if (retryState !== "ready") return { state: "retry-blocked", reason: retryState };

  transaction.update(orderRef, {
    "payment.orderCreateLease": {
      token: leaseId,
      receipt,
      expiresAt: new Date(now + 15 * 60_000),
    },
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { state: "create", receipt };
}
/**
 * Acquire a fresh checkout lease for a known, still-active Razorpay order.
 * This does not create an order or change inventory reservation quantities.
 */
export async function leaseExistingRazorpayPaymentInTransaction(transaction, orderRef, {
  userId, providerOrderId, leaseId, now = Date.now(), leaseDurationMs = 15 * 60_000, paymentExpiresAt,
}) {
  const snapshot = await transaction.get(orderRef);
  if (!snapshot.exists || snapshot.get("userId") !== userId) return "missing";
  const payment = snapshot.get("payment") && typeof snapshot.get("payment") === "object" ? snapshot.get("payment") : {};
  if (payment.status === "paid") return "paid";
  if (payment.razorpayOrderId !== providerOrderId || snapshot.get("orderStatus") !== "pending_payment" || snapshot.get("paymentPending") !== true) return "blocked";

  const lease = payment.checkoutLease;
  const expiresAt = lease?.expiresAt?.toDate?.()?.getTime?.() ?? 0;
  if (lease?.token && lease.token !== leaseId && expiresAt > now) return "busy";

  const order = snapshot.data() ?? {};
  const reservation = reservationMetadataPolicy(order);
  if (reservation.kind === "invalid") return "reservation-invalid";
  if (reservation.kind === "released") return "stock-unavailable";

  transaction.update(orderRef, {
    "payment.checkoutLease": { token: leaseId, expiresAt: new Date(now + leaseDurationMs) },
    paymentExpiresAt,
    paymentPending: true,
    updatedAt: FieldValue.serverTimestamp(),
  });
  return "resumed";
}
