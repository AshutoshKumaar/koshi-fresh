export function inventoryStatus(record, expectedSku) {
  if (!record) return { verified: false, availability: "unverified", availableQuantity: null, reason: "Inventory record is missing." };
  if (record.sku !== expectedSku) return { verified: false, availability: "unverified", availableQuantity: null, reason: "Stored SKU does not match its document ID." };
  const timestamp = record.physicalStockVerifiedAt;
  const hasTimestamp = timestamp instanceof Date
    ? Number.isFinite(timestamp.getTime())
    : Boolean(timestamp && typeof timestamp.toDate === "function" && Number.isFinite(timestamp.toDate().getTime()));
  if (record.physicalStockVerified !== true) return { verified: false, availability: "unverified", availableQuantity: null, reason: record.physicalStockVerifiedReason || "Physical stock has not been verified." };
  if (!hasTimestamp) return { verified: false, availability: "unverified", availableQuantity: null, reason: "Verification timestamp is missing or invalid." };
  const quantity = record.quantity;
  const reservedQuantity = record.reservedQuantity === undefined ? 0 : record.reservedQuantity;
  if (!Number.isSafeInteger(quantity) || quantity < 0) return { verified: false, availability: "unverified", availableQuantity: null, reason: "On-hand quantity is invalid." };
  if (!Number.isSafeInteger(reservedQuantity) || reservedQuantity < 0) return { verified: false, availability: "unverified", availableQuantity: null, reason: "Reserved quantity is invalid." };
  if (reservedQuantity > quantity) return { verified: false, availability: "unverified", availableQuantity: null, reason: "Reserved stock exceeds on-hand stock; reconciliation is required." };
  const availableQuantity = Math.max(0, quantity - reservedQuantity);
  return { verified: true, availability: availableQuantity > 0 ? "available" : "out_of_stock", availableQuantity, reason: availableQuantity > 0 ? "Verified physical count." : "Verified; no available stock." };
}

/** Resolve each variant independently so one failed read does not hide other verified stock. */
export async function resolveInventoryAvailability(variants, readInventoryRecord) {
  const entries = await Promise.all(variants.map(async ({ id }) => {
    try {
      const record = await readInventoryRecord(id);
      return [id, inventoryStatus(record, id).availability];
    } catch {
      return [id, "unverified"];
    }
  }));
  return Object.fromEntries(entries);
}
