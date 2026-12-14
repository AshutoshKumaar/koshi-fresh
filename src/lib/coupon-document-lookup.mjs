/**
 * Finds a managed coupon by its canonical document ID first, then by its code field.
 * The fallback supports older/manual Firestore documents whose IDs were auto-generated.
 * Ambiguous matches are rejected instead of silently updating an arbitrary record.
 */
export async function findManagedCouponDocument(collection, code) {
  const direct = await collection.doc(code).get();
  if (direct.exists) return direct;

  const matches = await collection.where("code", "==", code).limit(2).get();
  if (matches.size > 1) {
    throw new Error(`Multiple managed coupons use code ${code}; resolve duplicate records before updating.`);
  }
  return matches.docs[0] ?? null;
}
