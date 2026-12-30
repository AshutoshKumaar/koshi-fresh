import assert from "node:assert/strict";
import test from "node:test";
import { productStructuredData } from "../src/lib/product-jsonld.mjs";

const siteUrl = "https://www.koshifresh.com";
const product = (variants) => ({
  slug: "test-product",
  name: "Test Product",
  description: "Test description",
  brand: "Koshi Fresh",
  images: ["/test.webp"],
  variants,
});
const variant = (id, weight, extra = {}) => ({ id, weight, price: 100, inStock: true, ...extra });
const offersOf = (data) => data?.["@type"] === "ProductGroup" ? data.hasVariant : data ? [data] : [];
const assertAllOffersHaveAvailability = (data) => {
  for (const entry of offersOf(JSON.parse(JSON.stringify(data)))) {
    assert.ok(["https://schema.org/InStock", "https://schema.org/OutOfStock"].includes(entry.offers.availability));
  }
};
test("all verified variants produce ProductGroup offers with availability", () => {
  const data = productStructuredData(product([variant("SKU-250", "250g"), variant("SKU-500", "500g")]), {
    "SKU-250": "available",
    "SKU-500": "available",
  }, siteUrl);
  assert.equal(data["@type"], "ProductGroup");
  assert.deepEqual(offersOf(data).map((entry) => entry.offers.availability), [
    "https://schema.org/InStock",
    "https://schema.org/InStock",
  ]);
  assertAllOffersHaveAvailability(data);
});

test("one verified and one unverified variant retains the verified Product offer", () => {
  const data = productStructuredData(product([variant("SKU-250", "250g"), variant("SKU-500", "500g")]), {
    "SKU-250": "available",
    "SKU-500": "unverified",
  }, siteUrl);
  assert.equal(data["@type"], "Product");
  assert.equal(data.sku, "SKU-250");
  assert.equal(data.offers.availability, "https://schema.org/InStock");
  assertAllOffersHaveAvailability(data);
});

test("verified in-stock and out-of-stock variants both appear in ProductGroup", () => {
  const data = productStructuredData(product([variant("SKU-250", "250g"), variant("SKU-500", "500g", { inStock: false })]), {
    "SKU-250": "available",
    "SKU-500": "out_of_stock",
  }, siteUrl);
  assert.equal(data["@type"], "ProductGroup");
  assert.deepEqual(offersOf(data).map((entry) => entry.offers.availability), [
    "https://schema.org/InStock",
    "https://schema.org/OutOfStock",
  ]);
  assertAllOffersHaveAvailability(data);
});

test("all unverified variants produce no Product or Offer schema", () => {
  const data = productStructuredData(product([variant("SKU-250", "250g"), variant("SKU-500", "500g")]), {
    "SKU-250": "unverified",
    "SKU-500": "unverified",
  }, siteUrl);
  assert.equal(data, null);
  assert.deepEqual(offersOf(data), []);
});

test("owner-confirmed static variants produce offers without inventory reads", () => {
  const variants = [variant("SKU-250", "250g", { inStock: false }), variant("SKU-500", "500g")];
  const data = productStructuredData(product(variants), { "SKU-250": "available", "SKU-500": "available" }, siteUrl);
  assert.equal(data["@type"], "ProductGroup");
  assert.deepEqual(offersOf(data).map((entry) => entry.sku), ["SKU-250", "SKU-500"]);
  assert.ok(offersOf(data).every((entry) => entry.offers.availability === "https://schema.org/InStock"));
  assertAllOffersHaveAvailability(data);
});

test("one eligible variant uses standalone Product schema", () => {
  const data = productStructuredData(product([variant("SKU-250", "250g")]), { "SKU-250": "available" }, siteUrl);
  assert.equal(data["@type"], "Product");
  assert.equal(data.offers["@type"], "Offer");
  assert.equal(data.offers.availability, "https://schema.org/InStock");
  assertAllOffersHaveAvailability(data);
});

test("multiple eligible variants use ProductGroup and every Offer is valid", () => {
  const data = productStructuredData(product([variant("SKU-250", "250g"), variant("SKU-500", "500g")]), {
    "SKU-250": "available",
    "SKU-500": "out_of_stock",
  }, siteUrl);
  assert.equal(data["@type"], "ProductGroup");
  assert.equal(data.hasVariant.length, 2);
  assert.ok(data.hasVariant.every((entry) => entry.offers["@type"] === "Offer"));
  assertAllOffersHaveAvailability(data);
});
