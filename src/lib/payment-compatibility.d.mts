import type { CollectionReference, DocumentReference, Transaction } from "firebase-admin/firestore";

export function applyLegacyCapturedPaymentInTransaction(transaction: Transaction, orderRef: DocumentReference, data: Record<string, unknown>, paymentId: string, razorpayOrderId: string): Promise<{ applied: boolean; duplicate: boolean; samePayment?: boolean; reason?: string }>;
export function applyLegacyPaymentFailureInTransaction(transaction: Transaction, orderRef: DocumentReference, data: Record<string, unknown>, reason: string): Promise<boolean>;
export function applyCurrentCapturedPaymentInTransaction(transaction: Transaction, orderRef: DocumentReference, data: Record<string, unknown>, paymentId: string, razorpayOrderId: string, inventoryCollection: CollectionReference): Promise<{ applied: boolean; duplicate: boolean; samePayment?: boolean; manualReview?: boolean; reason?: string }>;
export function releaseExpiredPrepaidInTransaction(transaction: Transaction, orderRef: DocumentReference, data: Record<string, unknown>, inventoryCollection: CollectionReference, now?: number): Promise<boolean>;
