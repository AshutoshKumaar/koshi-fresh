import { FieldValue } from "firebase-admin/firestore";
import { reserveInventoryInTransaction } from "./firestore-inventory.mjs";

/** Transactional idempotency claim shared by checkout and Firestore Emulator tests. */
export async function createOrderOnceInTransaction(transaction, {
  requestRef, orderRef, orderId, userId, orderData, inventoryCollection, trackedQuantities, couponClaim, inventoryTrackingEnabled = true,
}) {
  const existingRequest = await transaction.get(requestRef);
  if (existingRequest.exists) return String(existingRequest.get("orderId") || "");

  let couponSnapshot = null;
  let customerCouponSnapshot = null;
  let priorOrdersSnapshot = null;
  if (couponClaim) {
    couponSnapshot = await transaction.get(couponClaim.couponRef);
    if (couponClaim.kind === "legacy") {
      const stored = couponSnapshot.exists ? couponSnapshot.data() ?? {} : couponClaim.defaults;
      const evaluation = couponClaim.evaluate(stored);
      if (!evaluation.ok || evaluation.amount !== couponClaim.amount) return "coupon-invalid";
    } else {
      customerCouponSnapshot = await transaction.get(couponClaim.customerRef);
      priorOrdersSnapshot = await transaction.get(couponClaim.ordersQuery);
      if (!couponSnapshot.exists) return "coupon-invalid";
      const stored = couponSnapshot.data() ?? {};
      const customerHasPriorOrders = !priorOrdersSnapshot.empty;
      const evaluation = couponClaim.evaluate(stored, customerCouponSnapshot.get("count") ?? 0, customerHasPriorOrders);
      if (!evaluation.ok || evaluation.amount !== couponClaim.amount) return "coupon-invalid";
    }
  }

  if (inventoryTrackingEnabled) {
    const reservation = await reserveInventoryInTransaction(transaction, inventoryCollection, trackedQuantities, FieldValue.serverTimestamp());
    if (!reservation.ok) return reservation.reason === "insufficient" ? "insufficient-stock" : "inventory-not-verified";
  }

  if (couponClaim && couponClaim.kind !== "legacy" && couponSnapshot && customerCouponSnapshot) {
    const currentCount = couponSnapshot.get("redemptionCount") ?? 0;
    const customerCount = customerCouponSnapshot.get("count") ?? 0;
    transaction.update(couponClaim.couponRef, { redemptionCount: currentCount + 1, updatedAt: FieldValue.serverTimestamp() });
    transaction.set(couponClaim.customerRef, { code: couponClaim.code, uid: userId, count: customerCount + 1, updatedAt: FieldValue.serverTimestamp() });
    transaction.create(couponClaim.usageRef, { code: couponClaim.code, uid: userId, orderId, amount: couponClaim.amount, createdAt: FieldValue.serverTimestamp() });
  }
  transaction.create(orderRef, orderData);
  transaction.create(requestRef, {
    orderId, userId, state: "order_created",
    createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
  });
  return orderId;
}
