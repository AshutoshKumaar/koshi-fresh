export function physicalCountResult({ physicalQuantity, reservedQuantity = 0, previousQuantity = null }) {
  if (!Number.isSafeInteger(physicalQuantity) || physicalQuantity < 0) throw new Error("Physical count must be a non-negative whole number.");
  if (!Number.isSafeInteger(reservedQuantity) || reservedQuantity < 0) throw new Error("Reserved quantity is invalid.");
  if (reservedQuantity > physicalQuantity) throw new Error("Physical count cannot be lower than already reserved stock.");
  return {
    previousQuantity,
    quantity: physicalQuantity,
    reservedQuantity,
    availableQuantity: Math.max(0, physicalQuantity - reservedQuantity),
    physicalStockVerified: true,
  };
}

export function inventoryAdjustmentResult({ quantity, reservedQuantity = 0, delta }) {
  if (!Number.isSafeInteger(quantity) || quantity < 0 || !Number.isSafeInteger(reservedQuantity) || reservedQuantity < 0 || reservedQuantity > quantity) throw new Error("Inventory quantity or reservations are invalid.");
  if (!Number.isSafeInteger(delta) || delta === 0) throw new Error("Adjustment must be a non-zero whole number.");
  const nextQuantity = quantity + delta;
  if (!Number.isSafeInteger(nextQuantity) || nextQuantity < reservedQuantity) throw new Error("Adjustment would put on-hand stock below reserved stock.");
  return { previousQuantity: quantity, quantity: nextQuantity, reservedQuantity, physicalStockVerified: false };
}
