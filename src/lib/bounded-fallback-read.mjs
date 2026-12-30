import { readWithDeadline } from "./firestore-read-timeout.mjs";

export const DEGRADED_SETTINGS_READ = "PUBLIC_SETTINGS_FALLBACK";

export function createBoundedFallbackRead(read, { fallback, timeoutMs, cooldownMs, now = Date.now }) {
  let retryAfter = 0;
  let inFlight = null;

  return async function readBounded() {
    if (now() < retryAfter) return { kind: "fallback", value: fallback };
    if (inFlight) return inFlight;

    const load = (async () => {
      const result = await readWithDeadline(read, timeoutMs);
      if (result.kind === "value") return { kind: "value", value: result.value };
      retryAfter = now() + cooldownMs;
      return { kind: "fallback", value: fallback };
    })();
    inFlight = load;
    try {
      return await load;
    } finally {
      if (inFlight === load) inFlight = null;
    }
  };
}

/** Throw inside a persistent cache callback so degraded fallback values are not cached. */
export function requireSuccessfulRead(result) {
  if (result.kind !== "value") throw new Error(DEGRADED_SETTINGS_READ);
  return result.value;
}

export async function cachedReadOrFallback(readCached, fallback) {
  try {
    return await readCached();
  } catch (error) {
    if (error instanceof Error && error.message === DEGRADED_SETTINGS_READ) return fallback;
    throw error;
  }
}
