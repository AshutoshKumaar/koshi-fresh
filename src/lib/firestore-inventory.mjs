import { reserveAvailable, releaseReserved, commitReserved, verifiedAvailable } from "./inventory-rules.mjs";

function stockFromSnapshot(snapshot) {
  return {
    quantity: snapshot.get("quantity"),
    reservedQuantity: snapshot.get("reservedQuantity"),
    physicalStockVerified: snapshot.get("physicalStockVerified"),
    physicalStockVerifiedAt: snapshot.get("physicalStockVerifiedAt"),
  };
}

export async function reserveInventoryInTransaction(transaction, inventoryCollection, requestedBySku, updatedAt) {
  const entries = [...requestedBySku.entries()];
  const refs = entries.map(([sku]) => inventoryCollection.doc(sku));
  const snapshots = await Promise.all(refs.map((ref) => transaction.get(ref)));
  const results = entries.map(([sku, quantity], index) => {
    const snapshot = snapshots[index];
    if (!snapshot.exists || snapshot.get("sku") !== sku) return { ok: false, reason: "unverified" };
    return reserveAvailable(stockFromSnapshot(snapshot), quantity);
  });
  const failed = results.find((result) => !result.ok);
  if (failed) return failed;
  results.forEach((result, index) => transaction.update(refs[index], { reservedQuantity: result.reserved, updatedAt }));
  return { ok: true };
}

export async function releaseInventoryInTransaction(transaction, inventoryCollection, entries, updatedAt) {
  const refs = entries.map(({ sku }) => inventoryCollection.doc(sku));
  const snapshots = await Promise.all(refs.map((ref) => transaction.get(ref)));
  const results = entries.map((entry, index) => snapshots[index].exists && snapshots[index].get("sku") === entry.sku
    ? releaseReserved(stockFromSnapshot(snapshots[index]), entry.quantity)
    : { ok: false });
  if (results.some((result) => !result.ok)) return { ok: false };
  results.forEach((result, index) => transaction.update(refs[index], { reservedQuantity: result.reserved, updatedAt }));
  return { ok: true };
}

export async function commitInventoryInTransaction(transaction, inventoryCollection, entries, updatedAt) {
  const refs = entries.map(({ sku }) => inventoryCollection.doc(sku));
  const snapshots = await Promise.all(refs.map((ref) => transaction.get(ref)));
  const results = entries.map((entry, index) => snapshots[index].exists && snapshots[index].get("sku") === entry.sku
    ? commitReserved(stockFromSnapshot(snapshots[index]), entry.quantity)
    : { ok: false });
  if (results.some((result) => !result.ok)) return { ok: false };
  results.forEach((result, index) => transaction.update(refs[index], { quantity: result.quantity, reservedQuantity: result.reserved, updatedAt }));
  return { ok: true };
}

export async function restockInventoryInTransaction(transaction, inventoryCollection, entries, updatedAt) {
  const refs = entries.map(({ sku }) => inventoryCollection.doc(sku));
  const snapshots = await Promise.all(refs.map((ref) => transaction.get(ref)));
  const results = entries.map((entry, index) => {
    const snapshot = snapshots[index];
    if (!snapshot.exists || snapshot.get("sku") !== entry.sku) return { ok: false };
    const stock = verifiedAvailable(stockFromSnapshot(snapshot));
    const quantity = stock.ok ? stock.quantity + entry.quantity : Number.NaN;
    if (!stock.ok || !Number.isSafeInteger(entry.quantity) || entry.quantity <= 0 || !Number.isSafeInteger(quantity)) return { ok: false };
    return { ok: true, previousQuantity: stock.quantity, quantity };
  });
  if (results.some((result) => !result.ok)) return { ok: false };
  results.forEach((result, index) => transaction.update(refs[index], { quantity: result.quantity, updatedAt }));
  return { ok: true, items: entries.map((entry, index) => ({ sku: entry.sku, quantity: entry.quantity, previousQuantity: results[index].previousQuantity, newQuantity: results[index].quantity })) };
}
