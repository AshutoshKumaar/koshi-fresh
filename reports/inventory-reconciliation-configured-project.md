# Inventory reconciliation — configured Firebase project

- Firebase project ID from local .env.local: **test-book-clone** (client and Admin IDs match)
- **This is not confirmed as the production deployment project.** No staging/production env file, linked Vercel project, or Vercel CLI was available in the workspace.
- Read-only inventory query; no Firestore writes performed.
- Active catalog SKUs checked: **142**; unique inventory SKU values: **142**; duplicate variant-ID rows: **0**.
- Inventory mapping rule in checkout: `inventorySku = variant.id`; there is no separate inventory SKU property on `ProductVariant`.

| Brand | Active SKU rows | Existing docs | Missing docs | Invalid quantities | Mapping errors |
|---|---:|---:|---:|---:|---:|
| Koshi Fresh | 52 | 30 | 22 | 0 | 0 |
| Madhur Phool Makhana | 30 | 6 | 24 | 0 | 0 |
| Krishna Phool Makhana | 30 | 6 | 24 | 0 | 0 |
| Madhuban Phool Makhana | 30 | 6 | 24 | 0 | 0 |

- Existing stock quantities that are valid and present: **48** records; quantities are preserved in the configured-project CSV.
- Production inventory status and physical stock are **unverified for all 142 active SKU rows**; the production template is blank by design. Do not copy test-project quantities into production.
- Stored SKU mismatches: **0**. Missing stored SKU fields: **0**.

## Files

- `inventory-reconciliation-configured-project.csv`: row-level view of the locally configured Firebase project's current documents and quantities.
- `production-inventory-physical-count-template.csv`: blank production verification fields for every currently active catalog SKU. Fill from production Firestore and a physical stock count; existing production quantities must be recorded and preserved.
- `scripts/initialize-inventory.mjs`: create-only initializer; it is not run by this report generator and must not be run until the owner approves the production operation.
