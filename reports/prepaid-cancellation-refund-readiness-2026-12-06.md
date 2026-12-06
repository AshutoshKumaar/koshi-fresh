# Koshi Fresh Prepaid Cancellation, Refund, and Restock Readiness

Date: 2026-12-06

## Scope and production safety

Local code and test changes only. No Vercel deployment, production Firebase connection or write, production order/stock/payment change, real Razorpay refund, or live payment was performed. Historical order item and pricing snapshots are not rewritten. COD cancellation behavior remains on its existing unpaid reservation-release path.

## Implemented lifecycle

1. **Eligibility and cancellation lock:** An authenticated admin can request cancellation only for a captured prepaid order in `confirmed` or `preparing`, with a committed reservation and no known shipment creation, AWB, tracking record, dispatch, or fulfillment-after-dispatch state. An explicit physical availability confirmation is required. The transaction creates one order-level refund request, records admin UID/time, and changes fulfillment to `cancellation_pending`, which blocks further dispatch and conflicting status actions.
2. **Captured payment and amount check:** The server fetches the original Razorpay payment and confirms payment ID, `captured` status, INR currency, and amount match to the saved order total. It fetches prior refunds and blocks a new refund if any non-failed refund exists. Only an exact full-order refund is supported.
3. **Provider idempotency:** Each attempt uses a stable attempt-specific idempotency key in the Razorpay `X-Refund-Idempotency` header and receipt. Concurrent duplicate requests are rejected by a Firestore transaction. A confirmed provider failure can be retried as a new audited attempt; pending or unknown attempts cannot be resubmitted. Razorpay documents the required header and same-key/same-body behavior for idempotent refunds [in its refund API guide](https://hdfcbank-collectnow-docs.razorpay.com/api/refunds/normal-refunds-idempotent/).
4. **Refund state:** `pending`/unknown remains `PAID` and `cancellation_pending`. Only a server response explicitly reporting `processed`, or a matching signed `refund.processed` webhook, sets `REFUNDED` and `cancelled`. A failed refund preserves `PAID` and returns fulfillment to its prior pre-dispatch status. Refund ID, amount, status, request/update/terminal timestamps, admin identity, failure details, and prior failed attempts are recorded.
5. **Webhook validation:** Existing raw-body HMAC verification remains in front of the webhook handler. Refund events are correlated to the current saved refund ID, original captured payment ID, exact paise amount, INR currency, and internal order. Webhook event IDs are transactionally deduplicated; distinct duplicate events cannot alter a final refund state.
6. **Restocking:** Refund completion does not itself add stock. A separate authenticated admin action requires a second explicit physical confirmation. A Firestore transaction checks refund completion, approved cancellation, committed reservation, absence of shipment/dispatch, verified inventory SKU documents, and absence of the create-once restock audit. It restores only the saved reservation quantities and records previous/new quantities, restored quantity, admin UID, and timestamp. Existing verification flags and historical order snapshots remain intact.
7. **Admin UI:** The order page displays cancellation eligibility, cancellation/refund/restock state, Razorpay refund ID, amount, request/update times, admin identity, and failure reason. Buttons are disabled during requests. Unknown/pending states offer a status refresh; cancellation/refund and physical restock require separate confirmations.

## Tests and validation

- `npm test`: passed — 34 passed, 7 emulator-only tests skipped in this non-emulator run.
- `npm run test:emulator`: passed — 7/7 using only local Firestore Emulator project `demo-koshi-fresh`. Covered transactional duplicate cancellation request prevention and failed-attempt retry, pending/success/failed refund webhook state, duplicate webhook handling, restock confirmation and idempotency, and historical item/pricing preservation.
- `npm run lint`: passed.
- `npm run build`: passed — Next.js 15 compiled, type/lint checks completed, 36 static pages generated, and new refund/restock API routes included.
- No Razorpay test-mode HTTP integration run was performed. The API requires configured test credentials and webhook secret; no provider requests were made during this task.

## Remaining operational steps and limitations

1. In Razorpay Test Mode, configure the existing webhook URL and add `refund.created`, `refund.processed`, and `refund.failed` alongside the payment lifecycle events already used by the app. Verify webhook secret consistency without exposing it.
2. Run test-mode full refund, pending refund, provider failure, webhook replay, and admin reconciliation scenarios using a test payment. Confirm the Razorpay account supports refunds.
3. If an API response is ambiguous, the order remains locked in cancellation pending. The admin refresh action reconciles by provider refund ID or idempotency receipt; do not dispatch while the outcome is unknown.
4. Cancellation and refund are full-order only. Partial refunds and shipped/returned goods require a separate policy/workflow.
5. Physical quantity should be confirmed by warehouse staff before the separate restock action. Existing database verification remains required and does not substitute for returned-item inspection.
6. Deployment and production webhook/environment configuration remain separate owner-approved steps.

## Files changed for this work

- `src/app/api/admin/orders/[orderId]/refund/route.ts`
- `src/app/api/admin/orders/[orderId]/restock/route.ts`
- `src/app/api/payment/razorpay/webhook/route.ts`
- `src/app/admin/orders/[orderId]/page.tsx`
- `src/lib/admin-order-data.ts`
- `src/lib/refund-lifecycle.mjs`
- `src/lib/inventory-restock.mjs`
- `src/lib/firestore-inventory.mjs`
- `src/lib/firestore-inventory.d.mts`
- `tests/refund-lifecycle.test.mjs`
- `tests/firestore-inventory.emulator.test.mjs`

No deployment approval is implied by these results.
