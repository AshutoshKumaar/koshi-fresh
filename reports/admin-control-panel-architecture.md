# Koshi Fresh Admin Control Panel: Architecture and Safety Notes

Audited against `origin/main` at `7bd1418510ef74654407a25967c9b9c7d166f27a` before implementation.

## Existing architecture findings

- `src/data/products.ts` defines the full `PRODUCTS` catalog and an approved storefront whitelist. Product names, descriptions, brands, categories, pack weights, prices/MRPs, images, and SEO fields were code constants used by homepage, shop/category, detail, sitemap, availability, and server checkout paths.
- Firestore `inventory/{SKU}` uses the exact variant SKU as its document ID. Records include on-hand `quantity`, `reservedQuantity`, physical verification fields, and update metadata. Reservation changes already run through Firestore transactions. Historical orders contain frozen product, SKU, weight, unit price, image, and pricing snapshots.
- Checkout has two legacy 15% codes (`KOSHI15` and `FIRST15`) in code; there was no managed coupon collection or usage ledger. Homepage promotion copy and banners were also static.
- Product images were local `public/` assets. There was no upload endpoint or Firebase Storage rule file. Firebase Admin credentials are isolated in server-only code.
- Admin authentication verifies Firebase ID tokens server-side and permits the `admin` custom claim or configured `FIREBASE_ADMIN_UIDS`. Firestore client writes are denied; server Admin SDK mutations bypass those rules.
- The existing inventory-count UI was transactional but did not show available units, adjustments, verification explanation, CSV bulk counts, or filters. Existing order pages already support payment checks and manual fulfillment transitions.

## Implemented single-source catalog flow

- `storeSettings/catalog` selects `bootstrap` (existing TypeScript catalog) or `firestore` (managed catalog). No partial Firestore/static merge is performed.
- `catalogProducts/{slug}` becomes the sole editable product source after a separate reviewed backfill. `variant.id` remains the inventory SKU/document ID. `variantSkuRegistry/{SKU}` prevents duplicate assignments.
- Root SSR reads one catalog/settings snapshot and passes only published products and old-slug redirects to the client context. The public catalog API returns the same snapshot; storefront cards, homepage, categories, product detail, sitemap, availability, and checkout use catalog services.
- Product slug changes preserve the old route as a permanent redirect; removed SKUs cannot be deleted, only deactivated. Historical order snapshots are never rewritten.
- Product detail JSON-LD creates ProductGroup/individual Product variants when there are multiple active priced variants. Each variant has its exact SKU, pack size, INR Offer, canonical URL, and server-verified availability. Unknown inventory omits availability rather than declaring stock.

## Admin modules and safeguards

- **Inventory:** lists the tracked, published active SKUs with quantities, reservation/available totals, last update and verification, and a per-SKU reason. Supports search, pagination, unconfirmed/out-of-stock filters, physical counts, reasoned adjustments, and CSV bulk counts. Transactions preserve `reservedQuantity`, reject counts/adjustments below reservations, and audit old/new values, actor, time, and reason. An adjustment invalidates verification until a new physical count.
- **Products:** CRUD UI/API covers core copy, SEO, grade, product specifications/nutrition, image alt/order/primary state, variants, exact SKUs, prices/MRPs, publication, and active variants. Server validation rejects duplicate/invalid SKUs, invalid prices, and incomplete published products. Writes remain disabled until the catalog migration has been reviewed and enabled.
- **Images:** admin-only server upload to Firebase Storage (JPG/PNG/WebP, max 5 MB); no image bytes in Firestore. Deletion checks catalog, banners, coupons, and paginated historical order items. Firebase Admin credentials and token creation stay server-side.
- **Coupons:** Firestore coupon definitions and usage history; fixed/percentage discount, cap, minimum, dates, limits, first-order condition, and product/brand/SKU restrictions. Server recalculates prices and discount. Final validation/redemption counting, order idempotency, and inventory reservation share a transaction, preventing limit races and duplicate retry claims. Existing legacy codes retain their current behavior and are not editable in the new coupon screen.
- **Settings:** managed free-shipping threshold, support email, announcements, homepage hero banners, and featured variant SKUs are wired to active UI/schema behavior. Other settings fields were not added.
- **Orders:** existing secured order verification and manual fulfillment tools remain in place; historical items and pricing are left unchanged.
- **Security:** all new writes use `requireAdmin` server-side. Client Firestore/Storage writes remain denied. Product, stock, settings, coupon, and image mutations never accept client authorization state as proof of admin access.

## SEO, shipping, and inventory crawl observations

- Production `robots.txt` was fetched on 2026-12-09: wildcard rules allow `/` and disallow `/api/`. The availability route is a public read-only API limited to published active SKU IDs and returns only availability states; Googlebot now has an explicit allow for `/api/inventory/availability` while other `/api/` paths remain disallowed.
- Production `/shipping-policy` and `/return-policy` both returned 404. The existing storefront advertises free shipping for cart totals above the configured threshold (default INR 499), and checkout enforces that threshold. Organization markup exposes this free-shipping condition and offers reference it. No return conditions, windows, fees, or shipping lead times were invented or marked up.
- The product page obtains inventory from Firestore on the server. Missing, unverified, malformed, or inconsistent inventory resolves to `unverified`; visible availability and JSON-LD share this result. Client availability failures retain the SSR status or fail closed to unverified.

## Backfill and operational boundary

- `scripts/catalog-migration.mjs` defaults to a read-only dry run and requires the project ID to be explicitly selected. Apply requires a separately reviewed plan bound to the current catalog SHA-256, project, price/MRP mapping, inventory SKU mapping, and order compatibility. It preserves existing product documents' `createdAt` when present and never writes inventory or orders.
- Product/coupon admin is intentionally not fully mutable until the one-time catalog backfill is separately reviewed and applied. This branch has not run that backfill and has not written production catalog, inventory, orders, coupons, users, or public settings.
- Preview validation must use an isolated Firebase project before enabling Admin mutations or image uploads. Production deployment, merge, catalog migration, price changes, inventory changes, and coupon creation remain outside this change.

## Validation scope and limitations

- Unit coverage exercises coupon eligibility/discount math and inventory status reasoning; Firestore Emulator regression coverage includes concurrent coupon redemption at a total limit and existing reservation/payment/idempotency flows.
- No real customer reviews were found or added. Aggregate ratings and review markup remain absent unless genuine visible customer reviews exist.
- Google Rich Results Test must be run against the isolated protected preview after deployment; the production endpoint cannot validate unmerged branch changes.
