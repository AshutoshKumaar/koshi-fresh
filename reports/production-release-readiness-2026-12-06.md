# Koshi Fresh production release readiness — 2026-12-06

## Decision

**Not ready for deployment or public ordering yet.** Checkout now fails closed unless every requested SKU has a valid, explicitly physically verified inventory record. The fresh production audit found 0 physically verified records, 48 existing database quantity records, and 94 missing records across the 142-SKU workspace catalog. Database quantities have not been assumed to equal warehouse stock.

No production database writes, orders, reservations, payments, or deployments were performed during this task.

## Code changes

- Checkout reserves `reservedQuantity` in a Firestore transaction only after confirming a matching inventory SKU, safe quantity, physical verification flag and timestamp, and sufficient unreserved quantity. Reservation no longer deducts `quantity` or uses an `initialQuantity` baseline.
- Product detail and tracked-brand product-card add buttons request a public availability status and remain disabled for missing, unverified, empty, or unavailable inventory. The availability API returns status only, not stock counts.
- Successful captured payments commit the reserved amount once. Duplicate captures for the same payment are idempotent. A late capture without a safely-held reservation is marked for manual review and cannot progress through admin confirmation or dispatch.
- Payment failure, expiry, and owner cancellation release only a validated reservation. Prepaid retries reuse the internal order and transactionally reserve stock again before opening checkout; unavailable stock prevents another payment attempt.
- Admin inventory now has a verified-count workflow. An authorized admin must enter a non-negative physical count and confirm it. The saved value replaces the old database value as an absolute physical count, with verifier and timestamp, and an audit event. Existing reservations block count replacement.
- Admin confirmation/preparation/shipping gates require paid status and, for tracked items, a committed reservation. Historical order item and price snapshots are not rewritten.
- Old cart variants that are no longer active receive a clearer unavailable/replacement message.

## Inventory reconciliation

| Brand | Active SKUs | Existing database records | Missing | Physical counts verified |
|---|---:|---:|---:|---:|
| Koshi Fresh | 52 | 30 | 22 | 0 |
| Madhur | 30 | 6 | 24 | 0 |
| Krishna | 30 | 6 | 24 | 0 |
| Madhuban | 30 | 6 | 24 | 0 |
| **Total** | **142** | **48** | **94** | **0** |

No SKU had zero or invalid existing database quantity in the read-only audit. This does not establish physical availability. SKU/document ID mappings matched for all 48 existing records; no duplicate mappings were reported. Existing database quantities and missing rows are listed in the linked CSVs below.

## Pricing and legacy catalog

The current workspace remains the intended catalog source. The comparison contains 30 shared variant IDs with selling price and/or MRP differences against the prior 55-SKU production deployment. No prices were changed by this task. Review the exact old/new pairs before authorizing a production catalog deployment. Historical order snapshots remain untouched. The three deployment-only legacy variant IDs had no matching historical order lines in the earlier read-only audit; legacy pages remain redirects in workspace source.

## Payment and fulfillment safety

- Server-side checkout signature verification and webhook signature verification remain enabled; webhook handling is idempotent by event ID and payment ID.
- Payment capture verifies Razorpay order, amount, currency, and captured status before marking paid.
- Payment failures/cancellations remain unpaid and release reservation. Expired payments are reconciled through `/api/payment/razorpay/expire`; `vercel.json` declares a five-minute schedule. The live Vercel cron configuration and `CRON_SECRET` were not independently checked in this task.
- COD is currently blocked from confirmation and dispatch while unpaid because the requested rule says unpaid orders cannot be dispatched. This means COD cannot be fulfilled under the present rule; decide and approve a COD-specific fulfillment exception before launch if COD must ship before collection.
- No live Razorpay calls or webhook delivery tests were made. Tests cover pure stock/payment lifecycle rules only; a Firebase Emulator integration test and Razorpay test-mode end-to-end test remain necessary.

## Validation completed

- `npm test`: 8/8 tests passed for missing/unverified/insufficient stock, serialized concurrent reservations, exactly-once commit behavior, failure and expiry release, duplicate payment handling, and late capture review.
- `npm run lint`: passed with no warnings.
- `npm run build`: passed; Next.js compiled, type checked, and generated 35 static pages. Product and API route compilation succeeded. This is a build check, not a browser journey test.
- No browser test across all 142 SKUs, product/category pages, cart, or checkout was performed. No production or test orders/payments were created.

## Remaining release blockers

1. Owner must physically count target stock. The 94 missing inventory docs must be created with the admin verified-count workflow; the 48 existing quantities require physical recount/verification too. Until then, checkout correctly rejects all 142 target SKUs.
2. Confirm the COD dispatch policy. Current strict unpaid-dispatch gate prevents COD fulfillment.
3. Review the 30 workspace vs previous-production price/MRP differences.
4. In a safe Firebase Emulator or staging environment, exercise actual Firestore transaction contention, admin count verification, checkout retry, webhook duplicate, cancellation and expiry flows.
5. Verify live Vercel production environment and cron configuration, Razorpay webhook configuration, and production domain association before requesting deployment approval.
6. After owner counts are recorded and deployment is separately approved, verify the 142-SKU catalog and customer journey in the deployed production site. No deployment was performed here.

## Attached reports

- [142-SKU inventory readiness CSV](production-inventory-readiness-2026-12-06.csv)
- [Inventory readiness summary](production-inventory-readiness-2026-12-06.md)
- [48 existing database quantities](production-inventory-existing-quantities-2026-12-06.csv)
- [94 missing inventory records](production-inventory-missing-2026-12-06.csv)
- [Zero-stock and invalid-quantity rows](production-inventory-zero-invalid-2026-12-06.csv) (empty; header only)
- [30 shared-SKU price/MRP differences](production-price-mrp-differences-2026-12-06.csv)
- [Price/MRP comparison summary](production-price-mrp-differences-2026-12-06.md)
