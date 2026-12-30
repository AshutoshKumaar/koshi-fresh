export function groupedReservationItems(items) {
  if (!Array.isArray(items)) return null;
  const grouped = new Map();
  for (const item of items) {
    if (!item || typeof item !== "object" || Array.isArray(item) || typeof item.sku !== "string" || !Number.isSafeInteger(item.quantity) || item.quantity <= 0) return null;
    const sku = item.sku.trim();
    if (!sku) return null;
    const total = (grouped.get(sku) ?? 0) + item.quantity;
    if (!Number.isSafeInteger(total)) return null;
    grouped.set(sku, total);
  }
  return grouped;
}

/** Classify the persisted reservation policy shared by payment retry and capture paths. */
export function reservationMetadataPolicy(order) {
  const reservation = order?.inventoryReservation;
  if (!reservation || typeof reservation !== "object" || Array.isArray(reservation)) return { kind: "invalid" };
  if (!Object.hasOwn(reservation, "status") || !Object.hasOwn(reservation, "items") || !Array.isArray(reservation.items)) return { kind: "invalid" };

  const explicitStaticFirst = reservation.status === "not_required"
    && reservation.tracking === "not_tracked"
    && reservation.items.length === 0
    && order.reservationStatus === "NOT_REQUIRED";
  if (explicitStaticFirst) return { kind: "untracked" };

  if (reservation.items.length === 0) return { kind: "invalid" };
  const grouped = groupedReservationItems(reservation.items);
  if (!grouped || !["reserved", "released"].includes(reservation.status)) return { kind: "invalid" };
  if (reservation.tracking !== undefined && reservation.tracking !== "tracked") return { kind: "invalid" };
  if (order.reservationStatus !== undefined && order.reservationStatus !== reservation.status.toUpperCase()) return { kind: "invalid" };
  return { kind: reservation.status, grouped };
}
