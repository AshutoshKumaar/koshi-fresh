# Isolated LIVE Webhook Release Preparation

Date: 2026-12-06

## Decision

**A webhook-only production release is not safe or independently deployable from the current workspace. No release was staged, no code was changed, and nothing was deployed.** The existing local webhook implementation belongs to the uncommitted payment, inventory-reservation, and refund system. It is not compatible with the known production baseline's legacy order schema without additional compatibility work.

The known production commit recorded in the prior deployment audit is `ff3f787db6d4934db6982d2dbe24bc69a43f100f`, which matches local `HEAD`. The current workspace has 90 modified/untracked entries; those changes are not part of that commit. There is no local Vercel project metadata or authenticated Vercel deployment inspection in this workspace, so the active deployment SHA was not independently re-read during this audit. No dirty work was staged, reset, or overwritten.

The public webhook URL currently returns Vercel HTTP 404 (`/404` matched path) on GET. This confirms the route is not exposed by the observed deployment; it does not test POST signature or event handling. The live storefront remains the older public catalog ([www.koshifresh.com](https://www.koshifresh.com/)).

## Production baseline vs local implementation

The tracked `HEAD` contains no Razorpay payment/webhook implementation (`git grep -i razorpay HEAD` returned no tracked matches). Its committed `src/app/api/orders/route.ts` creates orders with a legacy structure:

- `payment: { method: input.paymentMethod, status: "pending" }`
- `paymentPending` boolean
- initial `orderStatus` and fulfillment status `verification_pending`
- no `payment.razorpayOrderId`, `payment.transactionId`, or `inventoryReservation`
- its accepted payment method values are `upi`, `card`, and `cod`

The local webhook looks up orders by `payment.razorpayOrderId` and then requires `payment.method === "razorpay"`. Baseline orders created by the committed route do not have those fields. Consequently, legacy orders are ignored as uncorrelated; a payment capture may be acknowledged by the webhook without updating the order. Their baseline payment method is not the webhook's expected `razorpay` value. The local payment flow also expects order notes to contain the internal order ID and uses a different reservation-aware state model.

The webhook cannot safely infer a legacy order from amount, customer, or timing. A backwards-compatible correlation strategy must be designed against the actual live order/payment records and payment creation flow before release.

## Current local webhook behavior

The untracked `src/app/api/payment/razorpay/webhook/route.ts`:

- Handles POST and reads the raw body using `request.text()`.
- Verifies `x-razorpay-signature` with HMAC-SHA256 and constant-time hex comparison, using `RAZORPAY_WEBHOOK_SECRET`.
- Handles `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed`, and `refund.failed`; unknown event names are acknowledged as ignored.
- Deduplicates using `x-razorpay-event-id`, falling back to a raw-body hash, with Firestore event documents and transactions.
- Checks INR, paise amount, provider order/payment identifiers and payment status through helper functions; checks provider order notes against the internal order ID.
- Uses transactional captured-payment handling and refund-state handling, when the order and reservation/refund documents match the newer schema.

Important limitation: signature validity alone does not make an unmatched legacy order safe. Payment/refund events whose expected new-schema correlation is absent are ignored or rejected. The handler's refund path only updates a matching pre-existing `paymentRefunds` document and related order state; it does not safely retrofit or locate refunds for historical orders.

## Exact current local dependency scope

The webhook route imports these local files directly or transitively:

1. `src/app/api/payment/razorpay/webhook/route.ts` — route, event parsing, raw signature gate, correlation and event dedupe.
2. `src/lib/razorpay.ts` — secret access, HMAC, Razorpay API client, captured-payment and failure/release logic.
3. `src/lib/order-lifecycle.mjs` and `src/lib/order-lifecycle.d.mts` — payment correlation, reservation outcomes, lifecycle rules and signature comparison.
4. `src/lib/inventory-rules.mjs` and `src/lib/inventory-rules.d.mts` — verified stock and reservation calculations.
5. `src/lib/firestore-inventory.mjs` and `src/lib/firestore-inventory.d.mts` — transactional inventory reserve/commit/release.
6. `src/lib/refund-lifecycle.mjs` — refund event validation, idempotent state transitions and order updates.
7. `src/lib/firebase-admin.ts` — Admin Firestore client (present in tracked baseline, though the new inventory/admin configuration still needs compatibility validation).

The route also requires the existing Next.js and `firebase-admin` dependencies. These files are an import/build minimum, not a safe release list: they implement the new reservation/refund semantics and do not make the committed order creator create the fields/events the webhook expects.

To make the current payment lifecycle operational, the rest of the local flow additionally depends on the untracked routes:

- `src/app/api/payment/razorpay/order/route.ts`
- `src/app/api/payment/razorpay/verify/route.ts`
- `src/app/api/payment/razorpay/release/route.ts`
- `src/app/api/payment/razorpay/expire/route.ts`
- local order checkout changes in `src/app/api/orders/route.ts` and related checkout code
- refund request/admin behavior under `src/app/api/admin/orders/[orderId]/refund/route.ts` and the refund lifecycle

Shipping/admin lifecycle changes also interact with whether an order can be processed or dispatched. Including these dependencies as a bundle would exceed the requested webhook-only, catalog-preserving release and would need dedicated compatibility review. In particular, changing only the webhook route is not sufficient to provide all six events safely.

## Event support assessment

| Event | Local handler | Conditions and compatibility issue |
|---|---|---|
| `payment.captured` | Yes | Requires matching `payment.razorpayOrderId`, `payment.method === "razorpay"`, expected total and internal order notes; commits only a valid reserved order. Legacy baseline shape does not meet these conditions. |
| `payment.failed` | Yes | Requires the same correlation and amount checks; releases a reservation only through the new lifecycle. No legacy reservation exists in baseline orders. |
| `order.paid` | Yes | Fetches provider payments/order and validates captured payment. Still requires the new order correlation/schema. |
| `refund.created` | Yes | Requires a matching `paymentRefunds` document and matching order/payment/amount. No such refund document is created by baseline code. |
| `refund.processed` | Yes | Same pre-existing refund correlation requirement; updates new refund/order fields transactionally. |
| `refund.failed` | Yes | Same pre-existing refund correlation requirement; updates failure state only for the recorded refund. |

Although all six event names are handled locally, they should not be considered production-compatible until correlation and state transitions are verified against orders created by the actual current live payment flow. The six-event checklist alone does not establish compatibility.

## Payment and inventory safety findings

- Invalid signatures are rejected before event processing; the raw-body verification pattern is present.
- Event documents are created transactionally to make retries idempotent for the same event ID/body.
- Captured payment amount is checked against `pricing.total` in paise and currency is required to be INR; provider order notes are checked against internal order ID.
- The local capture path commits only an existing new-schema reservation. A capture with missing/uncommittable reservation is intended for manual review by the newer lifecycle, not a safe legacy conversion.
- Failed payment calls the new reservation release routine; its safety depends on the newer reservation state. It is not suitable as a release operation for old orders with no reservation field.
- The local inventory model requires `physicalStockVerified === true` and a verification timestamp. This safeguard must remain in place. The audited workspace/production inventory report found 94 missing inventory documents among the 142-SKU target and no physically verified warehouse counts; do not migrate the catalog or initialize stock as part of this webhook work.
- No production Firebase was accessed during this task, and no production order, payment, refund, or inventory records were changed.

## Minimum additional work before a safe release

1. Obtain/inspect the exact live payment creation protocol and an appropriately redacted representative production order/payment shape through an authorized read-only process; do not guess or match by amount alone.
2. Choose one of two release designs:
   - Implement a narrowly scoped backward-compatible webhook that correlates only provider orders demonstrably created for an internal order, validates authoritative Razorpay order/payment details and expected amount/currency, and safely maps legacy payment/order statuses without touching unrelated catalog or inventory data; or
   - Release the coherent order creation, reservation, verification, webhook, failure/expiry, admin dispatch and refund stack together after proving migration/backward compatibility for old orders.
3. Define safe behavior for legacy captures without a reservation and historical refunds. Manual review is safer than marking paid or changing stock without validated correlation.
4. Exercise valid/invalid signatures, mismatched IDs and amounts, duplicate/reordered events, failures, captured payment and refund events against an isolated Firestore Emulator or isolated test project using the production-compatible schema.
5. Confirm each enabled dashboard event maps to the final tested handler. Do not enable events whose flow is not safely supported by the selected release.

## Environment variable names

The current local implementation reads these server-side names (values were not read or printed):

- `RAZORPAY_MODE`
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`
- `RAZORPAY_LIVE_ENABLED`
- `NEXT_PUBLIC_RAZORPAY_KEY_ID` (optional consistency check; public key ID only)

For the current production-mode guard, live operation requires `RAZORPAY_MODE=live`, a matching live key ID, production runtime, and `RAZORPAY_LIVE_ENABLED=true`; webhook verification requires `RAZORPAY_WEBHOOK_SECRET`. Production values/scopes were not independently inspected in this task. No environment setting was changed.

## Verification performed

- Read-only inspection of tracked baseline order creation and local webhook/import dependencies.
- Confirmed local Git `HEAD` equals the deployment SHA recorded in the prior audit; current Vercel active SHA was not independently queried.
- Public GET to the webhook URL returned Vercel 404. This does not validate POST handling.
- Workspace reported 90 modified/untracked entries; no staging/reset/checkout was performed.
- `npm test`: passed, 34 passed / 0 failed / 7 skipped. The seven skipped tests require Firestore Emulator execution.
- `npm run test:emulator`: passed, 7 passed / 0 failed / 0 skipped using Firestore Emulator project `demo-koshi-fresh`. The emulator emitted a metadata lookup timeout warning (`ENOTFOUND`); all tests passed and the emulator shut down normally.
- `npm run lint`: passed.
- `npm run build`: passed; Next.js compiled the dirty workspace and included `/api/payment/razorpay/webhook` in the route manifest.
- These validations cover the full dirty workspace, not a selectively isolated release. They confirm the current local code can build; they do not prove compatibility with baseline production orders. No isolated candidate exists to claim as build-verified.

## Recommendation

Do not deploy the current dirty webhook implementation by itself. Prepare a narrowly scoped compatibility handler only after the live order/payment correlation model is established, or review a complete backward-compatible payment-stack release as a separate change. Preserve the existing 55-SKU production catalog and keep the 142-SKU migration/inventory uncertainty out of any webhook-only deployment. This report is preparation only; it does not authorize deployment.
