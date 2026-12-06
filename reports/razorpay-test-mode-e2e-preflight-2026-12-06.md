# Koshi Fresh Razorpay Test Mode E2E Verification — Preflight Report

Date: 2026-12-06

## Outcome: BLOCKED before provider-side tests

The local environment does not prove that Razorpay credentials are Test Mode credentials. The configured `RAZORPAY_KEY_ID` failed the required `rzp_test_` prefix check, `RAZORPAY_MODE` is not set to `test`, and `RAZORPAY_WEBHOOK_SECRET` is missing. I did not print any credential values. I stopped before making any Razorpay or shipping API request, creating any order/payment/refund, or calling Firebase.

No code or catalog changes were made for this verification attempt. No production data was read or written and nothing was deployed.

## Safe configuration currently observed

| Check | Result |
|---|---|
| `RAZORPAY_MODE=test` | Not configured |
| `RAZORPAY_KEY_ID` | Present, but did not pass `rzp_test_` format check; value redacted |
| `RAZORPAY_KEY_SECRET` | Present, but cannot be confirmed as matching Test Mode key; value redacted |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Not configured separately; optional in the current code if it matches the server key when set |
| `RAZORPAY_WEBHOOK_SECRET` | Missing |
| `CRON_SECRET` | Missing; required to exercise the protected expiry endpoint locally |
| Firebase client/Admin project IDs | Match each other, but local configuration is not safe to call for this test because the previous owner-confirmed project is production; no Firebase calls were made |
| Firestore Emulator | Configured at `127.0.0.1:8085`; config currently enables Firestore only, not Auth |

The local `.env.local` also contains Shiprocket credential variable names. Their environment scope is not established, so the checkout flow must not be run against those values until safe test credentials or an isolated local mock are configured.

## Required local environment variables

Provide these values from the Razorpay **Test Mode** dashboard only:

- `RAZORPAY_MODE=test`
- `RAZORPAY_KEY_ID=rzp_test_...` (test key ID; value must match the associated secret)
- `RAZORPAY_KEY_SECRET=...` (matching Test Mode secret)
- `RAZORPAY_WEBHOOK_SECRET=...` (secret configured on the Test Mode webhook)
- `NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_...` (set to the same key ID if the storefront needs to render Razorpay Checkout directly; server configuration currently permits this variable to be absent)
- `CRON_SECRET=...` (a local-only value for testing the expiry route; do not reuse production secret)

For Firebase isolation, run API tests only with emulator routing and demo project IDs:

- `FIRESTORE_EMULATOR_HOST=127.0.0.1:8085`
- `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`
- `FIREBASE_ADMIN_PROJECT_ID=demo-koshi-fresh`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-koshi-fresh`

The emulator configuration must also enable Auth at port `9099`; the checked-in local emulator config currently enables only Firestore. All local runs must force these overrides and verify the emulator host before any order route is exercised. Do not substitute `test-book-clone` or a production credential for emulator configuration.

Shipping rates must be isolated too: use a local test stub or documented Shiprocket sandbox credentials. Do not send checkout rate requests with credentials whose environment is unknown.

## Required Razorpay Test Mode dashboard settings

1. Switch the Razorpay dashboard to **Test Mode** and create a matching test Key ID/Secret pair.
2. Configure a temporary HTTPS webhook tunnel to the local app’s `/api/payment/razorpay/webhook` endpoint. Do not point the Test Mode webhook at the production domain. Store the matching webhook secret only in local environment configuration.
3. Subscribe to the implemented events:
   - `payment.captured`
   - `payment.failed`
   - `order.paid`
   - `refund.created`
   - `refund.processed`
   - `refund.failed`
4. Keep the Test Mode/live mode distinction visible during test execution and confirm the checkout key ID begins with `rzp_test_` before initiating any simulated checkout.

## Scenario results

All 15 requested scenarios are **NOT RUN** because Test Mode credentials and webhook configuration cannot be verified safely:

1. Successful prepaid checkout and payment capture — Not run.
2. Failed payment — Not run.
3. Payment retry — Not run.
4. Close checkout without paying — Not run.
5. Duplicate payment webhook — Not run.
6. Invalid webhook signature — Not run.
7. Payment expiry and reservation release — Not run.
8. Successful full refund — Not run.
9. Pending refund and reconciliation — Not run.
10. Failed refund and safe retry — Not run.
11. Duplicate refund webhook — Not run.
12. COD checkout without Razorpay — Not run.
13. COD delivery and collection — Not run.
14. Dispatch restrictions for unpaid prepaid — Not run.
15. Dispatch eligibility for confirmed COD — Not run.

Previously passing unit and Firestore Emulator tests are documented in `reports/prepaid-cancellation-refund-readiness-2026-12-06.md`; they are not Razorpay end-to-end evidence and do not establish that these scenarios passed against Razorpay Test Mode.

## Resume gate

Resume only after the owner supplies or configures a matching Test Mode key pair, a Test Mode webhook secret and HTTPS tunnel/event subscription, local Auth + Firestore emulator routing, a local cron secret, and isolated shipping-rate behavior. Re-run the test-key prefix/mode checks before any provider request. No live payment, production Firebase connection, real refund, deployment, or catalog modification is part of this task.
