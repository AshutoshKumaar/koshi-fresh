import { FieldValue } from "firebase-admin/firestore";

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
  const reservation = order.inventoryReservation && typeof order.inventoryReservation === "object" ? order.inventoryReservation : {};
  if (Array.isArray(reservation.items) && reservation.items.length > 0 && reservation.status !== "reserved") return "stock-unavailable";

  transaction.update(orderRef, {
    "payment.checkoutLease": { token: leaseId, expiresAt: new Date(now + leaseDurationMs) },
    paymentExpiresAt,
    paymentPending: true,
    updatedAt: FieldValue.serverTimestamp(),
  });
  return "resumed";
}
