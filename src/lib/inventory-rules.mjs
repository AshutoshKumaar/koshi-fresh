export function verifiedAvailable(record) {
  const timestamp = record?.physicalStockVerifiedAt;
  const hasTimestamp = timestamp instanceof Date
    ? !Number.isNaN(timestamp.getTime())
    : Boolean(timestamp && typeof timestamp === "object" && typeof timestamp.toDate === "function" && !Number.isNaN(timestamp.toDate().getTime()));
  const quantity = record?.quantity;
  const reserved = record?.reservedQuantity === undefined ? 0 : record.reservedQuantity;
  if (record?.physicalStockVerified !== true || !hasTimestamp) return { ok: false, reason: "unverified" };
  if (!Number.isSafeInteger(quantity) || quantity < 0 || !Number.isSafeInteger(reserved) || reserved < 0) return { ok: false, reason: "invalid" };
  return { ok: true, quantity, reserved, available: Math.max(0, quantity - reserved) };
}

export function reserveAvailable(record, requested) {
  const current = verifiedAvailable(record);
  if (!Number.isSafeInteger(requested) || requested <= 0) return { ok: false, reason: "invalid_request" };
  if (!current.ok) return current;
  if (current.available < requested) return { ok: false, reason: "insufficient" };
  return { ok: true, quantity: current.quantity, reserved: current.reserved + requested };
}

export function releaseReserved(record, requested) {
  const current = verifiedAvailable(record);
  if (!current.ok || !Number.isSafeInteger(requested) || requested <= 0 || current.reserved < requested) return { ok: false };
  return { ok: true, quantity: current.quantity, reserved: current.reserved - requested };
}

export function commitReserved(record, requested) {
  const current = verifiedAvailable(record);
  if (!current.ok || !Number.isSafeInteger(requested) || requested <= 0 || current.reserved < requested || current.quantity < requested) return { ok: false };
  return { ok: true, quantity: current.quantity - requested, reserved: current.reserved - requested };
}

export function capturedPaymentDisposition(status, recordedPaymentId, incomingPaymentId) {
  if (status !== "paid") return { alreadyPaid: false, samePayment: false };
  return { alreadyPaid: true, samePayment: recordedPaymentId === incomingPaymentId };
}
