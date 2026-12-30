export type FirestoreReadOutcome<T> =
  | { kind: "value"; value: T }
  | { kind: "error"; error: unknown }
  | { kind: "timeout" };

export function readWithDeadline<T>(read: () => Promise<T>, timeoutMs: number): Promise<FirestoreReadOutcome<T>>;
