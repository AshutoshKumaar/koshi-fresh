# Production inventory readiness — 2026-12-06

Read-only Firestore audit of the current workspace catalog (142 active SKUs) in Firebase project `test-book-clone`. Existing values are database quantities only; none were confirmed as physical stock. No writes were performed.

| Brand | Active SKUs | Existing records | Missing records | Verified physical counts |
|---|---:|---:|---:|---:|
| Koshi Fresh | 52 | 30 | 22 | 0 |
| Madhur | 30 | 6 | 24 | 0 |
| Krishna | 30 | 6 | 24 | 0 |
| Madhuban | 30 | 6 | 24 | 0 |

Total: **142 SKUs, 48 existing inventory documents, 94 missing documents, 0 physically verified counts.** Existing quantities are preserved and remain unverified. Missing records must be created only after the owner enters an actual count in the admin inventory workflow.

Complete SKU details are in [production-inventory-readiness-2026-12-06.csv](production-inventory-readiness-2026-12-06.csv).

Report source: fresh read-only production inventory audit [production-inventory-audit-2026-12-06.csv](production-inventory-audit-2026-12-06.csv).
