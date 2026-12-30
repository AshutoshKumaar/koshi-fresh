import type { FieldValue } from "firebase-admin/firestore";

type StatusPatchValue = string | FieldValue | null;
export type PreparedAdminOrderStatusUpdate =
  | { ok: true; patch: Record<string, StatusPatchValue> }
  | { ok: false; reason: string };

export function prepareAdminOrderStatusUpdate(input: {
  data: Record<string, unknown>;
  currentStatus: string;
  targetStatus: string;
}): PreparedAdminOrderStatusUpdate;

export function canSafelyCancelPrepaidOrder(data: Record<string, unknown>): boolean;
