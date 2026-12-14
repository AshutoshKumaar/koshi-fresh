import type { CollectionReference, DocumentData, DocumentSnapshot } from "firebase-admin/firestore";

export function findManagedCouponDocument(
  collection: CollectionReference<DocumentData>,
  code: string,
): Promise<DocumentSnapshot<DocumentData> | null>;
