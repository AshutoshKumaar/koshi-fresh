import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import ts from "typescript";
import { readWithDeadline } from "../src/lib/firestore-read-timeout.mjs";

test("catalog read deadline returns immediately when Firestore is unavailable", async () => {
  const startedAt = Date.now();
  const result = await readWithDeadline(() => Promise.reject(new Error("unavailable")), 100);
  assert.equal(result.kind, "error");
  assert.ok(Date.now() - startedAt < 100);
});

test("catalog read deadline bounds a slow Firestore response and safely consumes its later rejection", async () => {
  const startedAt = Date.now();
  const result = await readWithDeadline(() => new Promise((_resolve, reject) => setTimeout(() => reject(new Error("late failure")), 100)), 20);
  assert.equal(result.kind, "timeout");
  assert.ok(Date.now() - startedAt < 80);
  await new Promise((resolve) => setTimeout(resolve, 110));
});

test("catalog read deadline returns when a Firestore request never settles", async () => {
  const startedAt = Date.now();
  const result = await readWithDeadline(() => new Promise(() => {}), 20);
  assert.equal(result.kind, "timeout");
  assert.ok(Date.now() - startedAt < 80);
});

test("catalog read deadline preserves a successful Firestore response", async () => {
  const result = await readWithDeadline(async () => ({ mode: "firestore" }), 100);
  assert.deepEqual(result, { kind: "value", value: { mode: "firestore" } });
});

test("reviewed bootstrap catalog retains published product variants and server prices", async () => {
  const source = await fs.readFile(path.join(process.cwd(), "src/data/products.ts"), "utf8");
  const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
  const productModule = { exports: {} };
  new Function("require", "module", "exports", compiled)(() => { throw new Error("Unexpected product-data runtime import."); }, productModule, productModule.exports);
  const { PRODUCTS, APPROVED_STOREFRONT_SLUGS } = productModule.exports;
  const published = PRODUCTS.filter((product) => APPROVED_STOREFRONT_SLUGS.has(product.slug));
  assert.ok(published.length > 0);
  for (const product of published) {
    assert.ok(product.images.length > 0, `${product.slug} has an image`);
    assert.ok(product.variants.length > 0, `${product.slug} has variants`);
    assert.ok(product.variants.some((variant) => variant.active !== false && Number.isFinite(variant.price) && variant.price > 0), `${product.slug} has an active server-priced variant`);
    assert.equal(new Set(product.variants.map((variant) => variant.id)).size, product.variants.length, `${product.slug} has unique variant IDs`);
  }
});
