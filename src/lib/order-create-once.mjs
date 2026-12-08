import { FieldValue } from "firebase-admin/firestore";
import { reserveInventoryInTransaction } from "./firestore-inventory.mjs";

/** Transactional idempotency claim shared by checkout and Firestore Emulator tests. */
export async function createOrderOnceInTransaction(transaction, {
  requestRef, orderRef, orderId, userId, orderData, inventoryCollection, trackedQuantities,
}) {
  const existingRequest = await transaction.get(requestRef);
  if (existingRequest.exists) return String(existingRequest.get("orderId") || "");

  const reservation = await reserveInventoryInTransaction(transaction, inventoryCollection, trackedQuantities, FieldValue.serverTimestamp());
  if (!reservation.ok) return reservation.reason === "insufficient" ? "insufficient-stock" : "inventory-not-verified";

  transaction.create(orderRef, orderData);
  transaction.create(requestRef, {
    orderId, userId, state: "order_created",
    createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
  });
  return orderId;
}
