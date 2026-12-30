import assert from "node:assert/strict";
import test from "node:test";
import { cachedReadOrFallback, createBoundedFallbackRead, requireSuccessfulRead } from "../src/lib/bounded-fallback-read.mjs";

function cacheSuccessfulReads(load) {
  let cached;
  return async () => {
    if (cached !== undefined) return cached;
    const value = await load();
    cached = value;
    return value;
  };
}

test("degraded store settings are returned without caching and Firestore recovery is detected", async () => {
  const fallback = { freeShippingThreshold: 999 };
  let now = 1_000;
  let available = false;
  let reads = 0;
  let settings = { freeShippingThreshold: 500 };
  const readBounded = createBoundedFallbackRead(async () => {
    reads += 1;
    if (!available) throw new Error("Firestore unavailable");
    return settings;
  }, { fallback, timeoutMs: 25, cooldownMs: 15_000, now: () => now });
  const readCached = cacheSuccessfulReads(async () => requireSuccessfulRead(await readBounded()));
  const read = () => cachedReadOrFallback(readCached, fallback);

  assert.deepEqual(await read(), fallback);
  assert.equal(reads, 1);
  available = true;
  assert.deepEqual(await read(), fallback);
  assert.equal(reads, 1, "cooldown avoids repeated failing reads");

  now += 15_001;
  assert.deepEqual(await read(), settings);
  assert.equal(reads, 2, "recovery is queried after the short cooldown, not after the persistent cache TTL");
  settings = { freeShippingThreshold: 750 };
  assert.deepEqual(await read(), { freeShippingThreshold: 500 });
  assert.equal(reads, 2, "verified settings retain normal successful-result caching");
});

test("a timed out settings read returns fallback and does not poison the successful cache", async () => {
  const fallback = { featuredProductSkus: [] };
  let now = 100;
  let shouldHang = true;
  let reads = 0;
  const readBounded = createBoundedFallbackRead(() => {
    reads += 1;
    return shouldHang ? new Promise(() => {}) : Promise.resolve({ featuredProductSkus: ["SKU-1"] });
  }, { fallback, timeoutMs: 15, cooldownMs: 500, now: () => now });
  const readCached = cacheSuccessfulReads(async () => requireSuccessfulRead(await readBounded()));
  const read = () => cachedReadOrFallback(readCached, fallback);

  assert.deepEqual(await read(), fallback);
  shouldHang = false;
  now += 501;
  assert.deepEqual(await read(), { featuredProductSkus: ["SKU-1"] });
  assert.equal(reads, 2);
});
