import test from "node:test";
import assert from "node:assert/strict";
import { compareLiveToApproved, restoreApprovedReportForHash } from "../scripts/catalog-migration-rules.mjs";

test("resume drift check accepts this migration's partial product and registry writes", () => {
  const migrationId = "approved-report-sha";
  const baseInventory = { documentId: "SKU-250", skuField: "SKU-250", exists: true, skuMatchesDocumentId: true };
  const approvedRegistry = { documentId: "SKU-250", exists: false, owner: null, existingSha256: null };
  const approvedVariant = {
    sku: "SKU-250",
    owningProductSlug: "sample-product",
    weight: "250g",
    grams: 250,
    proposedPriceINR: 100,
    proposedMrpINR: 120,
    existingPriceINR: null,
    existingMrpINR: null,
    inventory: baseInventory,
    registry: approvedRegistry,
  };
  const approvedProduct = {
    slug: "sample-product",
    published: true,
    legacyRedirect: null,
    images: [{ path: "/sample.webp", valid: true, exists: true, reason: null }],
    existing: null,
    existingSha256: null,
    proposed: {
      slug: "sample-product",
      name: "Sample",
      published: true,
      storefrontVisible: true,
      variants: [{ id: "SKU-250", weight: "250g", weightGrams: 250, price: 100, originalPrice: 120, active: true, inStock: true }],
      migrationVersion: 1,
    },
  };
  const approvedReport = {
    products: [approvedProduct],
    registry: [{ sku: "SKU-250", productSlug: "sample-product", existing: null, existingSha256: null }],
    manifest: { products: [{ slug: "sample-product", published: true, legacyRedirect: null, variants: [approvedVariant] }] },
    catalogDocuments: [],
    counts: { existingCatalogProducts: 0, existingSkuRegistry: 0 },
    coupons: [],
    orderCompatibility: { ordersScanned: 0, itemSnapshotsScanned: 0, unmatchedSkuReferences: 0, unmatchedSlugReferences: 0, risks: [], historicalDocumentsWritePolicy: "Never read for writes; migration does not update or delete orders." },
    catalogSettings: null,
    catalogSettingsSha256: null,
    catalogSettingsCoreSha256: null,
  };

  const partialProduct = {
    ...approvedProduct.proposed,
    migrationVersion: 2,
    migrationRunId: migrationId,
    createdAt: "2026-12-11T00:00:00.000Z",
    updatedAt: "2026-12-11T00:01:00.000Z",
  };
  const partialRegistry = {
    productSlug: "sample-product",
    migrationVersion: 2,
    migrationRunId: migrationId,
    createdAt: "2026-12-11T00:00:00.000Z",
  };
  const liveReport = {
    products: [{
      ...approvedProduct,
      existing: partialProduct,
      existingSha256: "hash-of-partial-product",
      variants: [{
        sku: "SKU-250",
        owningProductSlug: "sample-product",
        weight: "250g",
        grams: 250,
        proposedPriceINR: 100,
        proposedMrpINR: 120,
        existingVariant: { id: "SKU-250", price: 100, originalPrice: 120 },
        inventory: baseInventory,
        registry: { documentId: "SKU-250", exists: true, owner: "sample-product", existingSha256: "hash-of-partial-registry" },
      }],
    }],
    registry: [{
      sku: "SKU-250",
      productSlug: "sample-product",
      existing: partialRegistry,
      existingSha256: "hash-of-partial-registry",
    }],
    manifest: {
      products: [{
        slug: "sample-product",
        published: true,
        legacyRedirect: null,
        variants: [{
          ...approvedVariant,
          existingPriceINR: 100,
          existingMrpINR: 120,
          registry: { documentId: "SKU-250", exists: true, owner: "sample-product", existingSha256: "hash-of-partial-registry" },
        }],
      }],
    },
    catalogDocuments: [],
    counts: { existingCatalogProducts: 1, existingSkuRegistry: 1 },
    coupons: [],
    orderCompatibility: approvedReport.orderCompatibility,
    catalogSettings: null,
    catalogSettingsSha256: null,
    catalogSettingsCoreSha256: null,
  };

  assert.deepEqual(compareLiveToApproved({ liveReport, approvedReport, migrationId }), []);

  approvedReport.manifestSha256 = "approved-manifest-sha";
  liveReport.manifestSha256 = "live-partial-manifest-sha";
  const restored = restoreApprovedReportForHash({ liveReport, approvedReport, migrationId });
  assert.equal(restored.manifestSha256, approvedReport.manifestSha256);
});
