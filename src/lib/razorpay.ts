import "server-only";
import { createHmac } from "node:crypto";
import { FieldValue, type DocumentReference, type Transaction } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase-admin";
import { safeHexSignatureMatch } from "@/lib/order-lifecycle.mjs";
import { commitInventoryInTransaction, releaseInventoryInTransaction } from "@/lib/firestore-inventory.mjs";
import { applyCurrentCapturedPaymentInTransaction } from "@/lib/payment-compatibility.mjs";

const API_ROOT = "https://api.razorpay.com/v1";
const PREPAID_EXPIRY_MS = 30 * 60 * 1000;

export function razorpayCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  const mode = process.env.RAZORPAY_MODE?.trim().toLowerCase();
  if (!keyId || !keySecret) throw new Error("Razorpay server credentials are not configured.");
  if (mode !== "test" && mode !== "live") throw new Error("Set RAZORPAY_MODE to test or live before enabling checkout.");
  if ((mode === "test" && !keyId.startsWith("rzp_test_")) || (mode === "live" && !keyId.startsWith("rzp_live_"))) {
    throw new Error("Razorpay key ID does not match the configured payment mode.");
  }
  if (mode === "live" && (process.env.NODE_ENV !== "production" || process.env.RAZORPAY_LIVE_ENABLED !== "true")) {
    throw new Error("Razorpay live payments are disabled outside an explicitly approved production environment.");
  }
  const browserKeyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim();
  if (browserKeyId && browserKeyId !== keyId) throw new Error("Public and server Razorpay key IDs do not match.");
  return { keyId, keySecret };
}

export function razorpayWebhookSecret() {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) throw new Error("Razorpay webhook secret is not configured.");
  return secret;
}

export function razorpayKeyId() {
  return razorpayCredentials().keyId;
}

export async function razorpayRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const { keyId, keySecret } = razorpayCredentials();
  const response = await fetch(`${API_ROOT}${path}`, {
    ...init,
    headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`, "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  });
  const body = await response.json().catch(() => null) as (T & { error?: { description?: string } }) | null;
  if (!response.ok || !body) throw new Error(body?.error?.description || "Razorpay could not process the payment request.");
  return body;
}

export function constantTimeHexEqual(expected: string, actual: string) {
  return safeHexSignatureMatch(expected, actual);
}

export function checkoutSignature(orderId: string, paymentId: string) {
  return createHmac("sha256", razorpayCredentials().keySecret).update(`${orderId}|${paymentId}`).digest("hex");
}

export function webhookSignature(rawBody: string) {
  return createHmac("sha256", razorpayWebhookSecret()).update(rawBody).digest("hex");
}

export function expiryDate() {
  return new Date(Date.now() + PREPAID_EXPIRY_MS);
}

type InventoryEntry = { sku: string; quantity: number };

function inventoryEntries(data: Record<string, unknown>): InventoryEntry[] {
  const reservation = data.inventoryReservation && typeof data.inventoryReservation === "object"
    ? data.inventoryReservation as { status?: unknown; items?: unknown } : {};
  if (!Array.isArray(reservation.items)) return [];
  const grouped = new Map<string, number>();
  for (const value of reservation.items) {
    if (!value || typeof value !== "object") continue;
    const row = value as { sku?: unknown; quantity?: unknown };
    if (typeof row.sku === "string" && Number.isInteger(row.quantity) && Number(row.quantity) > 0) grouped.set(row.sku, (grouped.get(row.sku) ?? 0) + Number(row.quantity));
  }
  return [...grouped].map(([sku, quantity]) => ({ sku, quantity }));
}

async function mutateInventoryReservation(transaction: Transaction, orderRef: DocumentReference, data: Record<string, unknown>, action: "release") {
  const entries = inventoryEntries(data);
  const result = await releaseInventoryInTransaction(transaction, getAdminDb().collection("inventory"), entries, FieldValue.serverTimestamp());
  if (!result.ok) throw new Error("Inventory reservation is inconsistent; manual review is required.");
  if (entries.length) transaction.update(orderRef, { "inventoryReservation.status": action === "release" ? "released" : "reserved", "inventoryReservation.updatedAt": FieldValue.serverTimestamp(), reservationStatus: action === "release" ? "RELEASED" : "RESERVED" });
}

export async function releaseInventoryReservation(transaction: Transaction, orderRef: DocumentReference, data: Record<string, unknown>) {
  const reservation = data.inventoryReservation && typeof data.inventoryReservation === "object" ? data.inventoryReservation as Record<string, unknown> : {};
  if (reservation.status !== "reserved") return false;
  await mutateInventoryReservation(transaction, orderRef, data, "release");
  if (!inventoryEntries(data).length) transaction.update(orderRef, { "inventoryReservation.status": "released", reservationStatus: "RELEASED" });
  return true;
}

export async function commitInventoryReservationStock(transaction: Transaction, data: Record<string, unknown>) {
  const reservation = data.inventoryReservation && typeof data.inventoryReservation === "object" ? data.inventoryReservation as Record<string, unknown> : {};
  if (reservation.status === "committed") return { ok: true, alreadyCommitted: true };
  if (reservation.status !== "reserved") return { ok: false, alreadyCommitted: false };
  const entries = inventoryEntries(data);
  if (!entries.length) return { ok: false, alreadyCommitted: false };
  const result = await commitInventoryInTransaction(transaction, getAdminDb().collection("inventory"), entries, FieldValue.serverTimestamp());
  if (!result.ok) return { ok: false, alreadyCommitted: false };
  return { ok: true, alreadyCommitted: false };
}

export async function failPaymentAndReleaseReservation(transaction: Transaction, orderRef: DocumentReference, data: Record<string, unknown>, reason: string) {
  const payment = data.payment && typeof data.payment === "object" ? data.payment as Record<string, unknown> : {};
  if (payment.status === "paid") return false;
  const reservation = data.inventoryReservation && typeof data.inventoryReservation === "object" ? data.inventoryReservation as Record<string, unknown> : {};
  if (reservation.status === "reserved") await mutateInventoryReservation(transaction, orderRef, data, "release");
  transaction.update(orderRef, {
    "payment.status": "failed", "payment.failureReason": reason, paymentPending: false,
    paymentExpiresAt: FieldValue.delete(), "payment.checkoutLease": FieldValue.delete(),
    paymentStatus: "FAILED",
    updatedAt: FieldValue.serverTimestamp(),
  });
  return true;
}

/** Call only inside a Firestore transaction after checking payment and reservation states. */
export async function applyCapturedPayment(transaction: Transaction, orderRef: DocumentReference, data: Record<string, unknown>, paymentId: string, razorpayOrderId: string) {
  return applyCurrentCapturedPaymentInTransaction(transaction, orderRef, data, paymentId, razorpayOrderId, getAdminDb().collection("inventory"));
}

export async function releaseExpiredReservation(orderRef: DocumentReference, razorpayOrderId: string) {
  const db = getAdminDb();
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(orderRef);
    if (!snapshot.exists) return false;
    const data = snapshot.data() ?? {};
    const payment = data.payment && typeof data.payment === "object" ? data.payment as Record<string, unknown> : {};
    const expiry = data.paymentExpiresAt && typeof data.paymentExpiresAt === "object" && "toDate" in data.paymentExpiresAt
      ? (data.paymentExpiresAt as { toDate: () => Date }).toDate().getTime() : 0;
    if (payment.status === "paid" || payment.status === "refunded" || expiry > Date.now()) return false;
    const storedOrderId = payment.razorpayOrderId;
    if (storedOrderId && storedOrderId !== razorpayOrderId) return false;
    const reservation = data.inventoryReservation && typeof data.inventoryReservation === "object" ? data.inventoryReservation as Record<string, unknown> : {};
    if (reservation.status === "reserved") await mutateInventoryReservation(transaction, orderRef, data, "release");
    transaction.update(orderRef, {
      "payment.status": "failed", "payment.failureReason": "Payment window expired", paymentPending: false,
      paymentStatus: "FAILED",
      paymentExpiresAt: FieldValue.delete(), "payment.checkoutLease": FieldValue.delete(),
      paymentExpiredAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
    });
    return true;
  });
}
