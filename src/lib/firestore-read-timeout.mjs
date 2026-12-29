/**
 * Bound a Firestore read without leaving a rejecting promise behind. Firestore
 * reads are not cancellable through the Admin SDK, so callers must also cache
 * the fallback and apply a short circuit-breaker cooldown after a timeout.
 */
export async function readWithDeadline(read, timeoutMs) {
  let timer;
  const readOutcome = Promise.resolve()
    .then(read)
    .then((value) => ({ kind: "value", value }), (error) => ({ kind: "error", error }));
  const timeoutOutcome = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ kind: "timeout" }), timeoutMs);
  });
  try {
    return await Promise.race([readOutcome, timeoutOutcome]);
  } finally {
    clearTimeout(timer);
  }
}
