# Koshi Fresh Final Pre-Deployment LIVE Webhook Audit

Date: 2026-12-06

## Recommendation: DO NOT DEPLOY YET

The current public production deployment does not expose the Razorpay webhook route. A read-only GET to `https://www.koshifresh.com/api/payment/razorpay/webhook` returned Vercel `404 Not Found` with `X-Matched-Path: /404`. The public `/sitemap.xml` also returned `404`. The live storefront still presents the older catalog. These are production release blockers. No production changes were made.

## 1. Webhook and lifecycle audit

### Current local source

The workspace contains a single POST endpoint at `src/app/api/payment/razorpay/webhook/route.ts`. It reads the raw request body, verifies `x-razorpay-signature` with HMAC-SHA256 and a constant-time hex comparison, and uses server-only `RAZORPAY_WEBHOOK_SECRET`.

The route explicitly handles `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed`, and `refund.failed`. Payment processing verifies provider order ID/internal order notes, payment ID, expected amount, INR currency, and payment status. Event IDs (with a raw-body hash fallback), captured payment application, and refund state transitions are transactionally idempotent. Refund events are correlated to the stored refund ID, original payment ID, amount, currency, and internal order. Only a processed refund marks an order refunded. COD is not routed through Razorpay.

The current local source also contains the COD/prepaid dispatch gates, verified-stock reservation/commit/release lifecycle, and paid-prepaid cancellation/refund/restock workflow. The local code cannot be treated as the deployed implementation while the live route returns 404.

### Production endpoint observation

The public endpoint request was GET-only and made no state change. The returned `X-Matched-Path: /404` indicates the active production route manifest does not expose this path; if the Razorpay LIVE webhook is registered to this URL, delivery will fail until a suitable deployment serves the route. The endpoint response was not tested with a POST to avoid sending any webhook-like request to production.

The public home page currently shows Koshi Fresh with 27 products, Madhur with 6 products, and Krishna as “Coming Soon” [live storefront](https://www.koshifresh.com/). This does not match the intended 142-SKU workspace catalog.

## 2. Production environment configuration

Vercel Production environment values could not be independently inspected: this workspace has no `.vercel/project.json` link and the Vercel CLI is unavailable. The owner reports that LIVE mode, LIVE enablement, and the webhook secret have been configured; this report treats that as owner-provided, not independently verified. No secret values were requested or printed.

Before release, verify these names and scopes in the Vercel project serving `www.koshifresh.com`:

- `RAZORPAY_MODE=live`
- `RAZORPAY_LIVE_ENABLED=true` (required by local Razorpay server configuration)
- `RAZORPAY_KEY_ID` with `rzp_live_` prefix
- `RAZORPAY_KEY_SECRET` matching that LIVE key ID
- `RAZORPAY_WEBHOOK_SECRET` matching the secret saved in the Razorpay LIVE webhook configuration

`NODE_ENV=production` is also required by the local code's LIVE guard and is normally platform-provided. The local `.env.local` variable names are not evidence of Vercel Production values.

## 3. Commit comparison and change scope

- Local `HEAD`: `ff3f787db6d4934db6982d2dbe24bc69a43f100f` on `main`.
- A previous workspace audit recorded the then-current Vercel Production deployment commit as `ff3f787db6d4934db6982d2dbe24bc69a43f100f` in [catalog reconciliation](production-catalog-reconciliation-2026-12-06.md).
- The current workspace has 90 modified/untracked status entries. These include the new webhook/payment routes, inventory/COD safeguards, refund/restock flow, and numerous storefront/catalog changes. They are not included in `HEAD` until committed.
- Vercel has no local project link/CLI here, and the public response headers expose only a Vercel request/deployment identifier, not a Git SHA. Therefore the currently active deployment SHA cannot be independently confirmed. The historical deployment record plus the public 404 indicate the latest local webhook route has not reached the active site.

Do not deploy the whole dirty workspace as a single change without reviewing the release scope and preserving unrelated work.

## 4. Remaining blockers

### P0 — LIVE webhook route unavailable in production

The configured endpoint currently returns 404. The deployment serving the production domain must include the route before Razorpay LIVE webhooks can be delivered. After an approved deployment, verify the URL responds as an implemented API route (for example, GET should no longer resolve to the site-wide 404; no production POST probe was made here) and inspect Razorpay webhook delivery logs.

### P0 — Catalog migration not live

The latest prior catalog reconciliation recorded 142 active workspace SKUs versus 55 production SKUs: 90 workspace-only IDs, 3 deployment-only IDs, and 30 shared SKU price/MRP differences. Public home content still advertises the older brand/product counts. The 142-SKU migration remains unshipped and needs the existing price/legacy/URL approvals and release review.

### P0 — Inventory is not launch-ready for the 142-SKU target

The latest prior production inventory readiness audit reported 48 inventory documents for 142 target SKUs, 94 missing records, and zero physically verified counts. It also recorded 49 missing documents among the then-live 55 variants. Existing database quantities are not warehouse verification. Confirm physical counts and owner authorization before initializing missing records or making variants purchasable. No production inventory query or write was performed for this audit.

### P1 — Production configuration and dispatch workflow need independent verification

Production variable scopes and webhook secret consistency remain unverified here. Verify the five Razorpay variable names above and the Razorpay Dashboard event list. The latest local code has server-side dispatch gates: prepaid dispatch requires verified paid status and committed stock; COD requires confirmation and a valid reservation and remains unpaid until collection. Because the live route is absent and the deployment SHA cannot be verified, do not assume those local safeguards are active in production.

## 5. Required release actions

1. In the Razorpay LIVE Dashboard, verify the webhook URL is `https://www.koshifresh.com/api/payment/razorpay/webhook` and its selected events are exactly `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed`, and `refund.failed`.
2. In Vercel, independently verify Production scope for `RAZORPAY_MODE`, `RAZORPAY_LIVE_ENABLED`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`; do not replace working LIVE credentials.
3. Prepare and review a commit containing only the approved release files. Resolve the 142-SKU migration decisions and physical inventory counts before deployment.
4. Obtain separate deployment approval. No deploy occurred during this audit.
5. After approved deployment, verify production webhook route availability, Vercel deployment SHA, sitemap status, expected SKU counts, and Razorpay delivery logs. Do not make a real payment/refund for the verification.

## Scope

Read-only public HTTP checks, local source/config-name inspection, and existing audit reports only. No production Firebase access, payment/refund request, order or inventory modification, credential value exposure, catalog edit, or deployment occurred. No code files changed; lint/build were not rerun.
