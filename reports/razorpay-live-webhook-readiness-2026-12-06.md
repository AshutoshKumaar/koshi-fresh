# Koshi Fresh Razorpay LIVE Webhook Readiness

Date: 2026-12-06

## Audit result

The existing endpoint is `POST /api/payment/razorpay/webhook`; no duplicate endpoint was created. The implementation reads the raw request body, validates `x-razorpay-signature` with HMAC-SHA256 and a constant-time hex comparison using server-only `RAZORPAY_WEBHOOK_SECRET`, then handles payment and refund events. Payment capture checks provider order ID and internal order notes, payment ID, INR currency, amount, and captured state before transactionally applying payment. Webhook event IDs (or a raw-body hash fallback) are transactionally deduplicated; captured-payment handling is separately idempotent so duplicate events cannot commit reserved stock twice. Refund events correlate the saved Razorpay refund ID, original payment ID, amount, INR currency, and internal order before state changes. A processed refund is required before an order becomes refunded.

The code accepts exactly these events:

- `payment.captured`
- `payment.failed`
- `order.paid`
- `refund.created`
- `refund.processed`
- `refund.failed`

Payment failures check provider payment state and do not release stock if a captured payment is found. Unsupported events are acknowledged as ignored. The raw webhook secret and Razorpay private key are server-only; the handler logs only an error message, not credential values.

## Production configuration could not be inspected

There is no local Vercel project link and the Vercel CLI is unavailable. I cannot see the Vercel Production environment values or Razorpay Dashboard webhook configuration, so I cannot confirm the production webhook secret, event subscriptions, or current deployment environment. No secrets were printed and no dashboard or production changes were made.

The local `.env.local` preflight (not production) found: LIVE key ID prefix present; `RAZORPAY_MODE` is not `live`; `RAZORPAY_KEY_SECRET` is present; `RAZORPAY_WEBHOOK_SECRET` is missing; `RAZORPAY_LIVE_ENABLED` is not `true`. These local settings were not changed and no API request was made. Local state is not evidence of Vercel Production state.

In addition to the four variables named in the request, this code requires `RAZORPAY_LIVE_ENABLED=true` for Razorpay server requests in production. Vercel must also provide `NODE_ENV=production` (normally platform-provided). Verify the existing Production values without replacing working LIVE credentials.

## Manual LIVE Dashboard configuration

1. In the Razorpay Dashboard, select **Live Mode** and open **Account & Settings → Webhooks**.
2. Add the endpoint: `https://www.koshifresh.com/api/payment/razorpay/webhook`.
3. Select only the six events listed above.
4. Set a webhook secret in the dashboard. In Vercel, add the exact same value as `RAZORPAY_WEBHOOK_SECRET` with **Production** scope. Do not reuse or expose the Razorpay API key secret as the webhook secret.
5. In Vercel Production, verify `RAZORPAY_MODE=live`, an `RAZORPAY_KEY_ID` beginning `rzp_live_`, its matching `RAZORPAY_KEY_SECRET`, and `RAZORPAY_LIVE_ENABLED=true`. Do not replace existing API credentials if they are already correct.
6. Save the webhook in Razorpay and the environment variable in Vercel. A new Vercel production deployment is required for a changed environment variable to be available to the application. No deployment was performed; deploy only after separate approval.
7. Use Razorpay's dashboard webhook delivery logs to verify delivery and response status after configuration. Do not create another real payment or refund for this check.

## Scope and validation

- Code audit only; no source files were changed.
- No Razorpay API calls, real payments, refunds, production Firebase access, order or inventory writes, or deployment occurred.
- Lint/build were not rerun because this task made no code changes.
- Production webhook delivery and Vercel Production variable values remain manually unverified.
