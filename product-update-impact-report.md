# Product Update Impact Report

## Scope and live data

Preparation only. No product, price, inventory, database, or order changes were made. The catalog has 65 products and 137 actual variants. Seven products have no variants; templates include one null-variant row for each, giving 144 rows. Firestore access succeeded and project IDs matched. The products and inventory collections each had zero documents. Product prices and stock in code are not live database values.

## Canonical mapping

Use (productSlug, variantId) as the row key. Slugs and variant IDs are preserved. Catalog whitelist: 32 published-whitelisted products; 33 not whitelisted. No active/inactive/draft status is stored.

- Koshi Fresh: 34 products, 58 variants.
- Madhur Phool Makhana: 15 products, 31 variants.
- Krishna Phool Makhana: 8 products, 24 variants.
- Madhuban Phool Makhana: 8 products, 24 variants.

## Gaps and duplicate IDs

- 69 variants lack selling price, across 19 products.
- 93 variants lack MRP, across 25 products.
- 5 duplicated variant IDs are detailed in duplicate-variant-report.md.
- Seven records have no variants. Cost and GST are absent from the schema.
- stockQuantity is null because no live inventory docs were found. codeDefinedStockQuantity preserves code values separately; treat them as static and unverified.

## Existing order references

Read-only query found 16 orders / 18 order lines:

| Product slug | Variant ID / SKU | Order lines |
|---|---|---:|
| roasted-salted-cashews | cashew-250 | 9 |
| roasted-salted-cashews | cashew-500 | 1 |
| premium-california-almonds | almond-250 | 3 |
| premium-raw-makhana | raw-250 | 4 |
| madhur-premium-makhana-5-suta | MAD-5S-250G | 1 |

Order rows retain historical product slug, variant/SKU, name, weight, price and quantity. Keep these records untouched. None of the five duplicate variant IDs occurred in the inspected order line references.

## Price logic and code locations

- src/data/products.ts: hardcoded source-listing price/MRP values and generated brand-grade values. Some listing values overlap canonical grade-group values; duplicate IDs are reported separately. Madhur grade price is generated as pricePerKg ? weightGrams ? 1000. This existing formula is not an instruction to calculate future prices.
- src/types/shop.ts: variant price, originalPrice, weight, inStock and optional inventoryCount fields; no cost/GST fields.
- src/features/shop/components/price.tsx: displays sale price and MRP if MRP > price; percent off is rounded from (MRP - price) ? MRP ? 100.
- src/features/shop/components/product-card-grid.tsx: also derives a rounded discount badge.
- src/lib/checkout.ts: server validates submitted cart against PRODUCTS and totals using variant price. KOSHI15 and FIRST15 apply 15% off subtotal.
- src/app/api/orders/route.ts: snapshots order item prices and decrements Koshi inventory transactionally by variant SKU. A missing inventory record initializes from code inventoryCount or 0.
- src/lib/razorpay.ts and src/app/api/admin/orders/[orderId]/status/route.ts: release/restore inventory reservations in applicable payment/cancellation paths.
- No product management admin/API or product database collection was found. Admin UI/API is order-focused.

Generated Madhur grade prices are calculated in source from pricePerKg ? weightGrams ? 1000. This describes existing code; do not use it to populate new prices unless you explicitly choose and approve such a rule.

## Safe future workflow

1. Fill newSellingPrice, newMRP, costPrice and GST only from approved source values. Values are INR; retain null/blank when unknown. Do not calculate MRP from sale price.
2. Confirm productSlug + variantId for each row. Review duplicate IDs using duplicate-variant-report.md. Preserve every slug, ID and historical order.
3. Export/reconcile live stock before entering it. No live inventory docs were present; code quantities are not current stock.
4. Have a reviewer check coverage, price/MRP order, missing required values and order-linked rows. Do not import the seven null-variant placeholder rows as variant updates.
5. Before implementation, choose one authoritative price source and deliberate update mechanism. The project currently uses code values and has no product management API/database collection. A database-backed system needs separate design and approval.
6. Apply nothing until a separate explicit implementation request specifies destination, fields, validation and rollback.

## Preparation files

- pricing-update-template.json ? row per actual variant plus seven null-variant product placeholders.
- pricing-update-template.csv ? spreadsheet-friendly equivalent.
- duplicate-variant-report.md ? duplicate identifiers and conflicting parent slugs.
- missing-price-report.md ? exact missing selling price and MRP variants.
- product-update-impact-report.md ? this impact and safe-workflow report.
