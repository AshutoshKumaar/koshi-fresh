import { createHash } from "node:crypto";

export function canonicalJson(value) {
  if (value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value.toDate === "function") return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(canonicalJson);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalJson(value[key])]));
  return value;
}

export function sha256(value) {
  const bytes = typeof value === "string" || Buffer.isBuffer(value) ? value : JSON.stringify(canonicalJson(value));
  return createHash("sha256").update(bytes).digest("hex");
}

export function verifyApproval({ plan, projectId, catalogSha256, report, reportSha256, manifestSha256 }) {
  if (plan?.approved !== true) throw new Error("Approval plan must set approved=true.");
  if (typeof plan.approvedBy !== "string" || plan.approvedBy.trim().length < 3) throw new Error("Approval plan must identify the reviewing admin in approvedBy.");
  if (plan.projectId !== projectId) throw new Error("Approval project ID does not match the explicitly selected Firebase project.");
  if (plan.catalogSha256 !== catalogSha256 || report.catalogSha256 !== catalogSha256) throw new Error("Catalog SHA-256 does not match the approved report.");
  if (plan.reportSha256 !== reportSha256) throw new Error("Dry-run report SHA-256 does not match the approved report.");
  if (plan.manifestSha256 !== manifestSha256 || report.manifestSha256 !== manifestSha256) throw new Error("Product/SKU manifest SHA-256 does not match the approved report.");
  for (const key of ["priceAndMrpReviewed", "inventoryMappingsReviewed", "imagesAndRedirectsReviewed", "orderCompatibilityReviewed"]) {
    if (plan.reviews?.[key] !== true) throw new Error(`Approval plan must explicitly approve ${key}.`);
  }
  if (!Array.isArray(plan.conflictResolutions)) throw new Error("Approval plan must include conflictResolutions (use an empty array when there are no conflicts).");
  const expected = new Set((report.conflicts ?? []).map((conflict) => conflict.id));
  const byId = new Map((report.conflicts ?? []).map((conflict) => [conflict.id, conflict]));
  for (const resolution of plan.conflictResolutions) {
    const conflict = byId.get(resolution.conflictId);
    const allowed = conflict?.type === "existing_product_overwrite" ? ["overwrite_product", "keep_existing"]
      : conflict?.type === "registry_conflict" ? ["replace_registry", "keep_registry"]
        : conflict?.type === "orphan_registry" ? ["keep_orphan"]
          : conflict?.type === "orphan_catalog_document" ? ["preserve_orphan"]
            : conflict?.type === "historical_order_mapping_risk" ? ["accept_historical_risk"] : [];
    if (!expected.has(resolution.conflictId) || typeof resolution.reason !== "string" || resolution.reason.trim().length < 8 || !allowed.includes(resolution.action)) {
      throw new Error("Every conflict resolution must name a current conflict, a supported action, and a reviewable reason.");
    }
  }
  for (const id of expected) if (!plan.conflictResolutions.some((resolution) => resolution.conflictId === id)) throw new Error(`Conflict ${id} has no explicit resolution.`);
}

export function compareLiveToApproved({ liveReport, approvedReport, migrationId }) {
  const approvedProducts = new Map(approvedReport.products.map((row) => [row.slug, row]));
  const approvedRegistry = new Map(approvedReport.registry.map((row) => [row.sku, row]));
  const drift = [];
  for (const row of liveReport.products) {
    const approved = approvedProducts.get(row.slug);
    const isOwnPartialWrite = row.existing?.migrationRunId === migrationId;
    if (!approved || (isOwnPartialWrite
      ? (() => {
          const actual = { ...(row.existing ?? {}) };
          delete actual.createdAt; delete actual.updatedAt; delete actual.migrationRunId; delete actual.migrationVersion;
          const expected = { ...(row.proposed ?? {}) };
          delete expected.createdAt; delete expected.updatedAt; delete expected.migrationRunId; delete expected.migrationVersion;
          return sha256(actual) !== sha256(expected);
        })()
      : row.existingSha256 !== approved.existingSha256)) drift.push(`product:${row.slug}`);
  }
  if (liveReport.products.length !== approvedReport.products.length) drift.push("product-set");
  for (const row of liveReport.registry) {
    const approved = approvedRegistry.get(row.sku);
    const isOwnPartialWrite = row.existing?.migrationRunId === migrationId;
    if (!approved || (isOwnPartialWrite
      ? row.existing.productSlug !== row.productSlug || row.existing.migrationRunId !== migrationId
      : row.existingSha256 !== approved.existingSha256)) drift.push(`registry:${row.sku}`);
  }
  if (liveReport.registry.length !== approvedReport.registry.length) drift.push("registry-set");
  const normalizedLiveManifest = structuredClone(liveReport.manifest);
  const approvedVariantMap = new Map(approvedReport.manifest.products.flatMap((product) => product.variants.map((variant) => [product.slug + ":" + variant.sku, variant])));
  const liveProductBySlug = new Map(liveReport.products.map((product) => [product.slug, product]));
  for (const product of normalizedLiveManifest.products) for (const variant of product.variants) {
    const key = product.slug + ":" + variant.sku;
    const approvedVariant = approvedVariantMap.get(key);
    const liveProduct = liveProductBySlug.get(product.slug);
    const productWasPartiallyMigrated = liveProduct?.existing?.migrationRunId === migrationId;
    const registryRow = liveReport.registry.find((entry) => entry.sku === variant.sku);
    if (productWasPartiallyMigrated && approvedVariant) {
      // A partial product write makes its current catalog price/MRP appear as
      // existingVariant values. Normalize them back to the approved pre-run state.
      variant.existingPriceINR = approvedVariant.existingPriceINR ?? null;
      variant.existingMrpINR = approvedVariant.existingMrpINR ?? null;
    }
    if (registryRow?.existing?.migrationRunId === migrationId) variant.registry = approvedVariant?.registry ?? variant.registry;
  }
  if (sha256(normalizedLiveManifest) !== sha256(approvedReport.manifest)) drift.push("manifest");
  const imageState = (value) => value.products.map((product) => ({ slug: product.slug, images: product.images, published: product.published, legacyRedirect: product.legacyRedirect })).sort((a, b) => a.slug.localeCompare(b.slug));
  if (sha256(imageState(liveReport)) !== sha256(imageState(approvedReport))) drift.push("image-or-redirect-state");
  const orphanCatalogState = (value) => (value.catalogDocuments ?? []).filter((doc) => !value.products.some((product) => product.slug === doc.slug)).sort((a, b) => a.slug.localeCompare(b.slug));
  if (sha256(orphanCatalogState(liveReport)) !== sha256(orphanCatalogState(approvedReport))) drift.push("orphan-catalog-documents");
  if (sha256(liveReport.coupons) !== sha256(approvedReport.coupons)) drift.push("coupons");
  if (sha256(liveReport.orderCompatibility) !== sha256(approvedReport.orderCompatibility)) drift.push("historical-orders");
  const ownManagedCatalog = liveReport.catalogSettings?.migrationReportSha256 === migrationId && liveReport.catalogSettings?.mode === "firestore";
  if (liveReport.catalogSettingsCoreSha256 !== approvedReport.catalogSettingsCoreSha256) drift.push("catalog-settings-core");
  if (!ownManagedCatalog && liveReport.catalogSettingsSha256 !== approvedReport.catalogSettingsSha256) drift.push("catalog-settings-hash");
  const liveSettings = { ...(liveReport.catalogSettings ?? {}) };
  const approvedSettings = { ...(approvedReport.catalogSettings ?? {}) };
  if (liveSettings.migrationReportSha256 === migrationId && liveSettings.mode === "firestore") {
    for (const key of ["mode", "migrationVersion", "catalogSha256", "migrationReportSha256", "enabledAt", "enabledBy"]) delete liveSettings[key];
    for (const key of ["mode", "migrationVersion", "catalogSha256", "migrationReportSha256", "enabledAt", "enabledBy"]) delete approvedSettings[key];
  }
  if (sha256(liveSettings) !== sha256(approvedSettings)) drift.push("catalog-settings");
  return [...new Set(drift)];
}

export function restoreApprovedReportForHash({ liveReport, approvedReport, migrationId }) {
  const normalized = structuredClone(liveReport);
  const ownManagedCatalog = liveReport.catalogSettings?.migrationReportSha256 === migrationId && liveReport.catalogSettings?.mode === "firestore";
  const approvedProducts = new Map(approvedReport.products.map((row) => [row.slug, row]));
  const approvedRegistry = new Map(approvedReport.registry.map((row) => [row.sku, row]));
  for (const row of normalized.products) if (row.existing?.migrationRunId === migrationId) {
    const approved = approvedProducts.get(row.slug);
    row.existing = approved?.existing ?? null;
    row.existingSha256 = approved?.existingSha256 ?? null;
    const approvedVariants = new Map((approved?.variants ?? []).map((variant) => [variant.sku, variant]));
    for (const variant of row.variants) {
      const approvedVariant = approvedVariants.get(variant.sku);
      variant.existingVariant = approvedVariant?.existingVariant ?? null;
      variant.registry = structuredClone(approvedVariant?.registry ?? variant.registry);
      variant.inventory = structuredClone(approvedVariant?.inventory ?? variant.inventory);
    }
  }
  for (const row of normalized.registry) if (row.existing?.migrationRunId === migrationId) {
    const approved = approvedRegistry.get(row.sku);
    row.existing = approved?.existing ?? null;
    row.existingSha256 = approved?.existingSha256 ?? null;
  }
  normalized.catalogDocuments = structuredClone(approvedReport.catalogDocuments);
  normalized.manifest = structuredClone(approvedReport.manifest);
  normalized.manifestSha256 = approvedReport.manifestSha256;
  normalized.conflicts = structuredClone(approvedReport.conflicts);
  normalized.counts.existingCatalogProducts = approvedReport.counts.existingCatalogProducts;
  normalized.counts.existingSkuRegistry = approvedReport.counts.existingSkuRegistry;
  if (ownManagedCatalog) {
    normalized.catalogSettings = structuredClone(approvedReport.catalogSettings);
    normalized.catalogSettingsSha256 = approvedReport.catalogSettingsSha256;
    normalized.catalogSettingsCoreSha256 = approvedReport.catalogSettingsCoreSha256;
    normalized.managedCatalogMode = approvedReport.managedCatalogMode;
  }
  return normalized;
}
