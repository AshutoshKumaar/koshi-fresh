# Koshi Fresh COD and Prepaid Lifecycle Readiness

Date: 2026-12-06

## Scope and safety

Local application code and automated tests only. No deployment, production Firebase reads or writes, real orders, or payment requests were performed. The 142-SKU workspace catalog and production data were not modified by this task. Existing physical-stock verification remains mandatory for both payment methods.

## Implemented lifecycle

- Prepaid checkout creates a `PENDING` payment order and reserves physically verified available stock transactionally. Razorpay order creation is limited to prepaid orders and reuses the internal order on retry.
- Payment verification checks the checkout signature, retrieves provider order/payment state server-side, and validates internal order link, provider order ID, amount, INR currency, and captured status. Webhooks validate their HMAC and provider state. A transaction commits the reservation once; duplicate captures do not deduct stock twice. Late captures without a valid reservation enter manual review.
- Prepaid failure, checkout cancellation, and expiry release reserved quantity once without changing on-hand quantity. Gateway uncertainty does not release stock.
- COD creates no Razorpay order/payment record. It reserves verified stock and remains `COLLECT_ON_DELIVERY`; admin confirmation is separate. COD dispatch is allowed unpaid after confirmation and stock reservation, and stock is committed when dispatch is recorded. Delivery alone does not mark collection. An authenticated, idempotent admin action records exact-amount collection after delivery with amount, time, admin UID, optional reference, and an audit document.
- Unconfirmed COD requests expire after 24 hours; expiry and pre-dispatch cancellation release their reserved quantity transactionally. Returns after dispatch remain in the return workflow and do not blindly release inventory.
- Admin order views present payment method/status and reservation status separately, with legacy order fields normalized for display.

## Important unresolved lifecycle blocker

Cancellation is supported before dispatch for COD and unpaid prepaid orders. An already-paid prepaid order cannot currently be cancelled through the admin status action: its reservation is already committed and on-hand stock deducted. Treating that as an unpaid release would corrupt inventory. A safe paid-order cancellation needs an explicit owner-confirmed physical return-to-shelf/restock workflow and a separately audited refund workflow; neither should be simulated by releasing a committed reservation. This path remains blocked pending that implementation and policy decision.

## Inventory and catalog

All reservation, release, and commit operations use Firestore transactions, require matching inventory SKU documents and verified physical-stock flags/timestamps, and reject missing or insufficient inventory. Reservation commit reduces on-hand stock once; release only reduces reserved quantity. No stock was initialized or changed. Production physical stock was not queried; quantities in the database must not be represented as warehouse-verified. The previously reported inventory gaps still require owner physical counts before the catalog can safely accept all SKUs.

No product IDs, variant IDs, slugs, prices, MRPs, catalog records, order snapshots, or historical records were changed in this task.

## Tests and validation

- `npm test`: passed, 28 passing and 3 emulator-only tests skipped without an emulator.
- `npm run test:emulator`: passed all 3 Firestore Emulator tests against the local `demo-koshi-fresh` project. Emulator output included a metadata lookup warning (`ETIMEDOUT`, `ENOTFOUND`); the transaction tests still passed. No production connection was used.
- `npm run lint`: passed.
- `npm run build`: passed. Next.js compiled, type/lint validation completed, all 36 static pages generated, and build traces finalized.
- Automated unit coverage includes verified/missing/unverified/insufficient stock, reservation commit/release, capture idempotency, webhook signature and amount/currency/provider-order validation, late capture manual review, prepaid dispatch gating, COD eligibility and unpaid dispatch, no Razorpay order eligibility for COD, COD expiry, cancellation release, and idempotent post-delivery collection decisions.
- Emulator coverage exercises concurrent reservation of the last unit, commit-once, and release-once using Firestore transactions.
- Razorpay test-mode end-to-end tests were not run; they require configured test credentials and dashboard webhook configuration. No real payment was made.

## Remaining release gates

1. Resolve and physically verify inventory for every active SKU intended to be purchasable; do not infer physical quantities from database values.
2. Complete a paid-prepaid pre-dispatch cancellation workflow, including explicit restock confirmation and refund audit, before accepting the associated operational use case.
3. Verify test-mode Razorpay checkout, cancellation, retry, failure, capture, webhook replay, and expiry against a controlled test environment.
4. Confirm production Vercel/Firebase/Razorpay credentials and webhook configuration separately before any deployment approval. This task did not inspect or modify production configuration.
5. Exercise admin confirmation, dispatch, COD collection, and shipping operations manually in a safe environment.

There is no production launch approval in this report. Deployment remains out of scope.
