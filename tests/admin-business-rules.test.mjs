import test from "node:test";
import assert from "node:assert/strict";
import { evaluateCoupon } from "../src/lib/coupon-rules.mjs";
import { inventoryStatus } from "../src/lib/inventory-status.mjs";
import { inventoryAdjustmentResult, physicalCountResult } from "../src/lib/inventory-admin-rules.mjs";
import { validateProductVariantSet } from "../src/lib/product-admin-rules.mjs";

const now = new Date("2026-12-09T00:00:00.000Z");
const coupon = (overrides = {}) => ({
  code: "TEST15", active: true, discountType: "percentage", discountValue: 15,
  startsAt: new Date("2026-12-01T00:00:00.000Z"), expiresAt: new Date("2027-01-01T00:00:00.000Z"),
  minimumCartValue: 0, redemptionCount: 0, totalRedemptionLimit: null,
  perCustomerLimit: null, maximumDiscount: null, firstOrderOnly: false,
  productSlugs: [], brands: [], skus: [], ...overrides,
});
const items = [
  { slug: "koshi-makhana", brand: "Koshi Fresh", sku: "KF-1", price: 500, quantity: 1 },
  { slug: "madhur-makhana", brand: "Madhur", sku: "MAD-1", price: 300, quantity: 1 },
];

test("coupon computes percentage discount and applies maximum cap", () => {
  assert.equal(evaluateCoupon(coupon({ maximumDiscount: 100 }), { subtotal: 800, items, now }).amount, 100);
});

test("fixed coupon discount and minimum cart requirement", () => {
  assert.equal(evaluateCoupon(coupon({ discountType: "fixed", discountValue: 75 }), { subtotal: 800, items, now }).amount, 75);
  assert.equal(evaluateCoupon(coupon({ minimumCartValue: 801 }), { subtotal: 800, items, now }).reason, "minimum_cart_value");
});

test("coupon rejects expiry, total limit, per-customer limit and first-order violations", () => {
  assert.equal(evaluateCoupon(coupon({ expiresAt: new Date("2026-12-08T00:00:00Z") }), { subtotal: 800, items, now }).reason, "expired");
  assert.equal(evaluateCoupon(coupon({ redemptionCount: 10, totalRedemptionLimit: 10 }), { subtotal: 800, items, now }).reason, "total_limit");
  assert.equal(evaluateCoupon(coupon({ perCustomerLimit: 1 }), { subtotal: 800, items, now, priorUses: 1 }).reason, "customer_limit");
  assert.equal(evaluateCoupon(coupon({ firstOrderOnly: true, customerHasPriorOrders: true }), { subtotal: 800, items, now }).reason, "first_order_only");
});

test("coupon applies only to selected products, brands or variants", () => {
  const result = evaluateCoupon(coupon({ brands: ["Koshi Fresh"] }), { subtotal: 800, items, now });
  assert.equal(result.eligibleSubtotal, 500);
  assert.equal(result.amount, 75);
  assert.equal(evaluateCoupon(coupon({ skus: ["UNKNOWN"] }), { subtotal: 800, items, now }).reason, "no_eligible_items");
});

test("verified inventory computes available quantity without changing reservations", () => {
  const status = inventoryStatus({ sku: "KF-1", quantity: 7, reservedQuantity: 3, physicalStockVerified: true, physicalStockVerifiedAt: now }, "KF-1");
  assert.deepEqual(status, { verified: true, availability: "available", availableQuantity: 4, reason: "Verified physical count." });
});

test("inventory stays unconfirmed for missing docs, invalid verification and reserved reconciliation", () => {
  assert.equal(inventoryStatus(null, "KF-1").reason, "Inventory record is missing.");
  assert.equal(inventoryStatus({ sku: "KF-1", physicalStockVerified: true }, "KF-1").reason, "Verification timestamp is missing or invalid.");
  assert.equal(inventoryStatus({ sku: "KF-1", quantity: 2, reservedQuantity: 3, physicalStockVerified: true, physicalStockVerifiedAt: now }, "KF-1").availability, "unverified");
});

test("physical count preserves reserved units and rejects counts below reservations", () => {
  assert.deepEqual(physicalCountResult({ physicalQuantity: 8, reservedQuantity: 3, previousQuantity: 6 }), {
    previousQuantity: 6, quantity: 8, reservedQuantity: 3, availableQuantity: 5, physicalStockVerified: true,
  });
  assert.throws(() => physicalCountResult({ physicalQuantity: 2, reservedQuantity: 3 }), /lower than already reserved/);
});

test("stock adjustments preserve reservations and force physical reverification", () => {
  assert.deepEqual(inventoryAdjustmentResult({ quantity: 8, reservedQuantity: 3, delta: 2 }), {
    previousQuantity: 8, quantity: 10, reservedQuantity: 3, physicalStockVerified: false,
  });
  assert.throws(() => inventoryAdjustmentResult({ quantity: 8, reservedQuantity: 3, delta: -6 }), /below reserved/);
});

test("products require an image and a priced active variant before publishing", () => {
  assert.equal(validateProductVariantSet({ images: ["/p.webp"], variants: [{ id: "SKU-1", price: 100, originalPrice: 120 }], published: true }), true);
  assert.throws(() => validateProductVariantSet({ images: [], variants: [{ id: "SKU-1", price: 100, originalPrice: 120 }], published: true }), /at least one image/);
  assert.throws(() => validateProductVariantSet({ images: ["/p.webp"], variants: [{ id: "SKU-1", price: 100, originalPrice: 120 }, { id: "SKU-1", price: 100, originalPrice: 120 }], published: false }), /unique/);
  assert.throws(() => validateProductVariantSet({ images: ["/p.webp"], variants: [{ id: "SKU-1", active: false, price: 100, originalPrice: 120 }], published: true }), /active, priced variant/);
});
