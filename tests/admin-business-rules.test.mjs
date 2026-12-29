import test from "node:test";
import assert from "node:assert/strict";
import { evaluateCoupon } from "../src/lib/coupon-rules.mjs";
import { inventoryStatus } from "../src/lib/inventory-status.mjs";
import { inventoryAdjustmentResult, physicalCountResult } from "../src/lib/inventory-admin-rules.mjs";
import { validateProductVariantSet } from "../src/lib/product-admin-rules.mjs";
import { productStructuredData } from "../src/lib/product-jsonld.mjs";
import { compareLiveToApproved, restoreApprovedReportForHash, sha256, verifyApproval } from "../scripts/catalog-migration-rules.mjs";
import { LEGACY_COUPON_DEFAULTS, evaluateLegacyPromotion, legacyDiscountAmount, validateLegacyPromotion } from "../src/lib/legacy-coupon-rules.mjs";
import { findManagedCouponDocument } from "../src/lib/coupon-document-lookup.mjs";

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

test("four brand templates render exact-size ProductGroup offers with matching stock states", () => {
  for (const brand of ["Koshi Fresh", "Madhur Phool Makhana", "Krishna Phool Makhana", "Madhuban Phool Makhana"]) {
    const variants = ["250 g", "500 g", "750 g", "1 kg"].map((weight, index) => ({
      id: `${brand.split(" ")[0].toUpperCase()}-TEST-${index + 1}`, weight, weightGrams: [250, 500, 750, 1000][index],
      price: [120, 220, 310, 400][index], originalPrice: [140, 250, 350, 450][index], inStock: true,
    }));
    const availability = { [variants[0].id]: "available", [variants[1].id]: "out_of_stock", [variants[2].id]: "unverified", [variants[3].id]: "unverified" };
    const data = productStructuredData({ slug: "test-product", name: `${brand} Test`, brand, description: "Test copy", images: ["/test.webp"], variants }, availability, "https://www.koshifresh.com");
    assert.equal(data["@type"], "ProductGroup");
    assert.equal(data.variesBy, "https://schema.org/size");
    assert.deepEqual(data.hasVariant.map((variant) => variant.sku), variants.slice(0, 2).map((variant) => variant.id));
    data.hasVariant.forEach((variant, index) => {
      const expectedVariant = variants[index];
      assert.equal(variant.size, expectedVariant.weight);
      assert.equal(variant.url, "https://www.koshifresh.com/product/test-product");
      assert.equal(variant.offers.sku, expectedVariant.id);
      assert.equal(variant.offers.priceCurrency, "INR");
      assert.equal(variant.offers.price, expectedVariant.price);
      assert.equal(variant.offers.availability, index === 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock");
      assert.deepEqual(variant.offers.shippingDetails.hasShippingService, { "@id": "https://www.koshifresh.com/#shipping-policy" });
      assert.equal("aggregateRating" in variant, false);
      assert.equal("review" in variant, false);
    });
  }
});

test("migration approval binds project, catalog, exact report and product/SKU manifest hashes", () => {
  const report = { catalogSha256: "catalog-a", manifestSha256: "manifest-a", conflicts: [] };
  const reportSha256 = "report-a";
  const plan = { approved: true, approvedBy: "reviewer@example.test", projectId: "prod-a", catalogSha256: "catalog-a", reportSha256, manifestSha256: "manifest-a", reviews: { priceAndMrpReviewed: true, inventoryMappingsReviewed: true, imagesAndRedirectsReviewed: true, orderCompatibilityReviewed: true }, conflictResolutions: [] };
  assert.doesNotThrow(() => verifyApproval({ plan, projectId: "prod-a", catalogSha256: "catalog-a", report, reportSha256, manifestSha256: "manifest-a" }));
  assert.throws(() => verifyApproval({ plan, projectId: "test-a", catalogSha256: "catalog-a", report, reportSha256, manifestSha256: "manifest-a" }), /project ID/);
  assert.throws(() => verifyApproval({ plan, projectId: "prod-a", catalogSha256: "catalog-b", report, reportSha256, manifestSha256: "manifest-a" }), /Catalog SHA/);
  assert.throws(() => verifyApproval({ plan, projectId: "prod-a", catalogSha256: "catalog-a", report, reportSha256: "report-b", manifestSha256: "manifest-a" }), /report SHA/);
  assert.throws(() => verifyApproval({ plan, projectId: "prod-a", catalogSha256: "catalog-a", report, reportSha256, manifestSha256: "manifest-b" }), /manifest SHA/);
});

test("migration requires explicit resolution for each existing document conflict", () => {
  const conflict = { id: "product:p1", type: "existing_product_overwrite" };
  const report = { catalogSha256: "c", manifestSha256: "m", conflicts: [conflict] };
  const plan = { approved: true, approvedBy: "reviewer@example.test", projectId: "p", catalogSha256: "c", manifestSha256: "m", reportSha256: "r", reviews: { priceAndMrpReviewed: true, inventoryMappingsReviewed: true, imagesAndRedirectsReviewed: true, orderCompatibilityReviewed: true }, conflictResolutions: [] };
  assert.throws(() => verifyApproval({ plan, projectId: "p", catalogSha256: "c", report, reportSha256: "r", manifestSha256: "m" }), /no explicit resolution/);
  plan.conflictResolutions = [{ conflictId: conflict.id, action: "overwrite_product", reason: "Owner reviewed the complete changed field list." }];
  assert.doesNotThrow(() => verifyApproval({ plan, projectId: "p", catalogSha256: "c", report, reportSha256: "r", manifestSha256: "m" }));
});

test("migration detects data drift but accepts only matching partial writes from the same run", () => {
  const approved = { products: [{ slug: "p1", existing: null, existingSha256: null, proposed: { name: "P1", published: true } }], registry: [{ sku: "s1", productSlug: "p1", existing: null, existingSha256: null }], manifest: { products: [{ slug: "p1", variants: [{ sku: "s1", existingPriceINR: null, existingMrpINR: null, registry: { exists: false, owner: null } }] }] }, catalogDocuments: [], coupons: [], orderCompatibility: {}, catalogSettings: null };
  const live = structuredClone(approved);
  assert.deepEqual(compareLiveToApproved({ liveReport: live, approvedReport: approved, migrationId: "run" }), []);
  live.products[0].existing = { name: "unexpected" };
  live.products[0].existingSha256 = "changed";
  assert.ok(compareLiveToApproved({ liveReport: live, approvedReport: approved, migrationId: "run" }).includes("product:p1"));
  live.products[0].existing = { name: "P1", published: true, migrationVersion: 2, migrationRunId: "run", createdAt: "stamp", updatedAt: "stamp" };
  live.registry[0].existing = { productSlug: "p1", migrationRunId: "run" };
  live.manifest.products[0].variants[0].registry = { exists: true, owner: "p1" };
  assert.deepEqual(compareLiveToApproved({ liveReport: live, approvedReport: approved, migrationId: "run" }), []);
});

test("migration report hash can be reconstructed safely after partial writes", () => {
  const approved = { products: [{ slug: "p1", existing: null, existingSha256: null, proposed: { name: "P1", published: true }, variants: [{ sku: "s1", existingVariant: null }] }], registry: [{ sku: "s1", productSlug: "p1", existing: null, existingSha256: null }], manifest: { products: [{ slug: "p1", variants: [{ sku: "s1", registry: { exists: false, owner: null } }] }] }, catalogDocuments: [], conflicts: [], counts: { existingCatalogProducts: 0, existingSkuRegistry: 0 }, catalogSettings: null, managedCatalogMode: "bootstrap", mode: "dry-run", format: "v2", catalogSha256: "c", projectId: "p", coupons: [], orderCompatibility: {}, safety: {} };
  const live = structuredClone(approved);
  live.products[0].existing = { name: "P1", published: true, migrationRunId: "run", migrationVersion: 2, createdAt: "t", updatedAt: "t" };
  live.products[0].variants[0].existingVariant = { id: "s1", price: 10 };
  live.registry[0].existing = { productSlug: "p1", migrationRunId: "run" };
  const restored = restoreApprovedReportForHash({ liveReport: live, approvedReport: approved, migrationId: "run" });
  assert.equal(sha256(`${JSON.stringify(restored, null, 2)}\n`), sha256(`${JSON.stringify(approved, null, 2)}\n`));
});

test("legacy KOSHI15 and FIRST15 defaults retain Math.round, no minimum/cap, and unlimited usage", () => {
  for (const code of ["KOSHI15", "FIRST15"]) {
    const promotion = LEGACY_COUPON_DEFAULTS[code];
    assert.equal(legacyDiscountAmount(promotion, 101), 15);
    assert.equal(promotion.minimumCartValue, 0);
    assert.equal(promotion.maximumDiscount, null);
    assert.equal(promotion.unlimitedUsage, true);
    assert.equal(validateLegacyPromotion(code, promotion).discountValue, 15);
  }
});

test("legacy promotion admin override can deactivate without creating a managed coupon", () => {
  const promotion = validateLegacyPromotion("KOSHI15", { active: false, discountType: "percentage", discountValue: 15, minimumCartValue: 0, maximumDiscount: null });
  assert.equal(promotion.kind, "legacy_promotion");
  assert.equal(promotion.active, false);
  assert.equal(legacyDiscountAmount(promotion, 500), 0);
  assert.deepEqual(evaluateLegacyPromotion(promotion, 500), { code: "", amount: 0 });
  assert.throws(() => validateLegacyPromotion("NEW15", { active: true, discountType: "percentage", discountValue: 15, minimumCartValue: 0, maximumDiscount: null }), /Unknown legacy/);
});


function mockCouponCollection(records) {
  const snapshots = records.map(({ id, ...data }) => ({
    id,
    exists: true,
    ref: { id },
    data: () => data,
  }));
  return {
    doc(id) {
      return { get: async () => snapshots.find((snapshot) => snapshot.id === id) ?? { exists: false } };
    },
    where(field, operator, value) {
      assert.equal(field, "code");
      assert.equal(operator, "==");
      return {
        limit(count) {
          return {
            get: async () => {
              const docs = snapshots.filter((snapshot) => snapshot.data()[field] === value).slice(0, count);
              return { docs, size: docs.length };
            },
          };
        },
      };
    },
  };
}

test("managed coupon lookup falls back to its code field when the Firestore document ID differs", async () => {
  const collection = mockCouponCollection([{ id: "auto-generated-id", code: "APOORVA", active: true }]);
  const result = await findManagedCouponDocument(collection, "APOORVA");
  assert.equal(result.id, "auto-generated-id");
  assert.equal(result.data().code, "APOORVA");
});

test("managed coupon lookup prefers the canonical code document ID", async () => {
  const collection = mockCouponCollection([
    { id: "APOORVA", code: "APOORVA", active: true },
    { id: "old-duplicate", code: "APOORVA", active: false },
  ]);
  const result = await findManagedCouponDocument(collection, "APOORVA");
  assert.equal(result.id, "APOORVA");
});

test("managed coupon lookup refuses ambiguous duplicate code-field records", async () => {
  const collection = mockCouponCollection([
    { id: "old-1", code: "APOORVA" },
    { id: "old-2", code: "APOORVA" },
  ]);
  await assert.rejects(
    () => findManagedCouponDocument(collection, "APOORVA"),
    /Multiple managed coupons use code APOORVA/
  );
});
