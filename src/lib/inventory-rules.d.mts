export type InventoryRecord = {
  quantity?: unknown;
  reservedQuantity?: unknown;
  physicalStockVerified?: unknown;
  physicalStockVerifiedAt?: unknown;
};

export type StockResult =
  | { ok: true; quantity: number; reserved: number; available?: number }
  | { ok: false; reason?: "unverified" | "invalid" | "insufficient" | "invalid_request" };

export function verifiedAvailable(record: InventoryRecord | undefined): StockResult;
export function reserveAvailable(record: InventoryRecord | undefined, requested: number): StockResult;
export function releaseReserved(record: InventoryRecord, requested: number): StockResult;
export function commitReserved(record: InventoryRecord, requested: number): StockResult;
export function capturedPaymentDisposition(status: unknown, recordedPaymentId: unknown, incomingPaymentId: string): { alreadyPaid: boolean; samePayment: boolean };
