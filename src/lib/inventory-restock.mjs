import { restockInventoryInTransaction } from "./firestore-inventory.mjs";
import { shouldRestock } from "./refund-lifecycle.mjs";

export async function restockInventoryOnceInTransaction(transaction, { orderRef, inventoryCollection, auditRef, order, adminUid, updatedAt, physicallyConfirmed }) {
  const audit = await transaction.get(auditRef);
  if (audit.exists) return { ok: false, reason: "already_restocked" };
  const payment = order.payment && typeof order.payment === "object" ? order.payment : {};
  const reservation = order.inventoryReservation && typeof order.inventoryReservation === "object" ? order.inventoryReservation : {};
  const shipping = order.shipping && typeof order.shipping === "object" ? order.shipping : {};
  const shiprocket = order.shiprocket && typeof order.shiprocket === "object" ? order.shiprocket : {};
  const cancellation = order.cancellationRequest && typeof order.cancellationRequest === "object" ? order.cancellationRequest : {};
  if (cancellation.status !== "approved" || cancellation.physicalRestockApproved !== true) return { ok: false, reason: "approval_required" };
  if (!shouldRestock({
    orderStatus: order.orderStatus, paymentStatus: order.paymentStatus ?? payment.status,
    reservationStatus: reservation.status ?? order.reservationStatus, physicallyConfirmed,
    shipmentId: shipping.shipmentId ?? shipping.awb ?? shiprocket.shipment_id,
    shipmentCreated: shipping.provider ?? shipping.trackingId ?? shiprocket.awb_code,
    dispatchedAt: order.dispatch && typeof order.dispatch === "object" ? order.dispatch.dispatchedAt : undefined,
  })) return { ok: false, reason: "not_eligible" };
  const entries = Array.isArray(reservation.items) ? reservation.items.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item;
    return typeof row.sku === "string" && Number.isSafeInteger(row.quantity) && row.quantity > 0 ? [{ sku: row.sku, quantity: row.quantity }] : [];
  }) : [];
  if (!entries.length) return { ok: false, reason: "no_inventory_lines" };
  const stockResult = await restockInventoryInTransaction(transaction, inventoryCollection, entries, updatedAt);
  if (!stockResult.ok) return { ok: false, reason: "stock_not_verified" };
  transaction.create(auditRef, { orderId: orderRef.id, items: stockResult.items, restoredBy: adminUid, restoredAt: updatedAt, source: "paid_prepaid_cancellation", physicalConfirmation: true });
  transaction.update(orderRef, {
    "cancellationRequest.physicalRestockStatus": "completed",
    "cancellationRequest.physicalRestockBy": adminUid,
    "cancellationRequest.physicalRestockAt": updatedAt,
    "inventoryRestock.status": "completed", "inventoryRestock.auditId": orderRef.id,
    "inventoryRestock.completedBy": adminUid, "inventoryRestock.completedAt": updatedAt,
    updatedAt,
  });
  return { ok: true, items: stockResult.items };
}
