# Catalog migration hardening

This describes the review artifact and apply gates added for the managed catalog backfill. The script is **not** run as part of development or deployment. Production use requires an explicitly confirmed Firebase project and an independently approved report.

## Data flow and write boundary

`src/data/products.ts` remains the source catalog until a reviewed migration is approved. `scripts/catalog-migration.mjs` reads static products plus Firestore catalog, SKU registry, inventory mappings, catalog settings, coupon summaries, historical order snapshot identifiers, and image existence. It writes a local JSON report only in dry-run mode. The report contains product data and conflict details, redacts sensitive-looking catalog fields, and contains no customer records or payment credentials. Each existing product/registry document also has a raw SHA-256 so its full contents can be checked for drift without exposing sensitive fields in the artifact.

Apply is a distinct code path and requires both an approval plan and the exact report file. Before the first write it rebuilds the report against current Firestore and local images, compares the live state and reconstructed report hash to the approved artifact, and checks project/catalog/manifest hashes and each conflict resolution. Any newly changed product, registry, coupon, order compatibility summary, inventory mapping, image state, redirect, or catalog-mode setting blocks the run. Product writes replace only the document after an explicit resolution; they do not silently merge conflicting content. The final catalog mode switch runs after product and registry writes.

Each product and SKU registry write has a `migrationRunId` equal to the approved report SHA-256. If execution stops partway through, rerun with the same report and plan: the script accepts only documents whose contents match that run's expected writes, reconstructs the original approved report, and resumes. Unrelated changes remain a hard stop. The migration never writes inventory or historical orders.

## Report shape sample

Values below are illustrative placeholders, not Production findings.

```json
{
  "format": "koshi-catalog-migration-audit/v2",
  "mode": "dry-run",
  "projectId": "<explicitly-selected-firebase-project>",
  "catalogSha256": "<sha256-of-src/data/products.ts>",
  "counts": {
    "staticProducts": 1,
    "publishedProducts": 1,
    "variants": 2,
    "existingCatalogProducts": 1,
    "existingSkuRegistry": 2,
    "inventoryDocuments": 142,
    "existingCoupons": 0
  },
  "products": [{
    "slug": "sample-product",
    "published": true,
    "legacyRedirect": null,
    "existingSha256": "<raw-existing-document-hash-or-null>",
    "variants": [{
      "sku": "SAMPLE-250G",
      "owningProductSlug": "sample-product",
      "weight": "250 g",
      "grams": 250,
      "existingPriceINR": 100,
      "proposedPriceINR": 100,
      "existingMrpINR": 120,
      "proposedMrpINR": 120,
      "inventory": { "documentId": "SAMPLE-250G", "exists": true, "skuMatchesDocumentId": true },
      "registry": { "documentId": "SAMPLE-250G", "exists": true, "owner": "sample-product" }
    }]
  }],
  "coupons": [{ "documentId": "EXAMPLE", "code": "EXAMPLE", "active": false, "redemptionCount": 0 }],
  "orderCompatibility": {
    "ordersScanned": 0,
    "itemSnapshotsScanned": 0,
    "unmatchedSkuReferences": 0,
    "unmatchedSlugReferences": 0,
    "risks": []
  },
  "conflicts": [],
  "manifestSha256": "<sha256-of-exact-product-sku-price-inventory-manifest>",
  "safety": { "inventoryReadOnly": true, "ordersReadOnly": true, "customerPersonalDataIncluded": false, "paymentCredentialsIncluded": false }
}
```

The script prints the SHA-256 of the exact report file after writing it. That value is the `reportSha256` to bind in a later approval; it is deliberately not self-embedded in the file.

## Approval plan shape

An approval must be prepared only after a Production owner has reviewed the report. Each conflict ID must have an action and an explanatory reason. No plan is generated or approved by this change.

```json
{
  "approved": true,
  "approvedBy": "<reviewing-admin-identity>",
  "projectId": "<same-explicit-project-id>",
  "catalogSha256": "<exact-report-catalogSha256>",
  "reportSha256": "<exact-report-file-sha256>",
  "manifestSha256": "<exact-report-manifestSha256>",
  "reviews": {
    "priceAndMrpReviewed": true,
    "inventoryMappingsReviewed": true,
    "imagesAndRedirectsReviewed": true,
    "orderCompatibilityReviewed": true
  },
  "conflictResolutions": [
    { "conflictId": "product:sample-product", "action": "overwrite_product", "reason": "Reviewed changed fields against the approved catalog source." }
  ]
}
```

Supported conflict actions are narrowly tied to report conflict types: overwrite or keep an existing product; replace or retain a conflicting SKU registry document; preserve orphan registry/catalog documents; or explicitly accept a historical snapshot mapping risk. Invalid/missing images and duplicate source SKUs must be corrected and re-audited rather than waved through.

## Image deletion protocol

Admin product and store-settings transactions read `catalogImageLocks/{encoded-path}` before storing any Firebase catalog image reference. Deletion first scans existing references, then atomically marks the lock as `deleting`, scans references again, and only then deletes the Storage object. A concurrent reference mutation either commits first and is caught by the second scan, or retries and rejects after observing the deletion lock. Successful upload and delete operations write actor, server timestamp, path, and action to `adminAuditLogs`. Client Firestore and Storage rules deny direct writes.

## Legacy promotions

`KOSHI15` and `FIRST15` remain separate from `coupons/{code}`. Without a `legacyPromotions/{code}` override, each stays active at 15% with JavaScript `Math.round`, no minimum, no cap, and unlimited usage. Admin changes write only the legacy-promotions collection and an audit event; managed coupon creation rejects these reserved codes. Historical order discounts are not recomputed. Legacy redemptions have no managed usage history.

## Manual requirements before any Production migration

1. Confirm the Production Firebase project ID from the owner’s Firebase/Vercel configuration and arrange a least-privilege read-only account for the audit. Do not reuse the current `test-book-clone` credentials.
2. Run a dry-run with explicit matching project variables and preserve the generated report and printed report SHA-256 as review artifacts.
3. Review every product/variant, exact prices/MRPs, all 142 SKU mappings and registry owners, every image path, redirects, coupon summaries, and aggregate order compatibility risks. Resolve conflicts at source and rerun where appropriate.
4. Only after separate owner approval, create an approval plan that binds the exact project, source hash, report hash, manifest hash, review flags, and conflict resolutions.
5. Re-run apply only when Production is in a maintenance/review window and the data has not drifted. This change performs no Production dry-run, plan creation, migration, coupon change, or deployment.
