# Koshi Fresh production catalog reconciliation

- Comparison date: 2026-12-06 (Asia/Kolkata).
- Production source: Vercel project koshi-fresh; Ready/Current Production deployment serving www.koshifresh.com; commit ff3f787db6d4934db6982d2dbe24bc69a43f100f.
- Firebase Project ID: test-book-clone (Firebase Console verified; Admin/client local project IDs matched target; owner confirms Production env IDs match).
- No production catalog, inventory, order, payment, or deployment writes were performed.

## Summary

- Workspace active catalog: 142 unique active variants. Production deployment active catalog: 55 variants.
- Workspace-only active variant IDs: 90; all are absent from the deployed source catalog (not merely inactive there).
- Deployment-only active variant IDs: 3; all remain in the workspace source as hidden legacy listings with redirects, rather than being deleted from the source.
- Shared active variant IDs with any price/MRP difference: 30; product metadata differences across shared IDs: 48. These prices require owner approval before deployment.
- Product slugs active in production: 33; missing from workspace source: 0.
- Inventory documents: 48 in Firestore. Missing for current workspace active target: 94/142; missing for current live deployment active catalog: 49/55.
- Historical order references to three deployment-only IDs: 0 matched order line(s) across 0 order(s).

## Product identifier and mapping model

The Product schema has no separate productId field; product slug is the route/cart identity and is treated here as the product ID. Variant ID is the variant key. Checkout maps inventory SKU directly to variant.id and stores it under inventory/{variant.id}. Variant name is displayLabel when present, otherwise weight. MRP is originalPrice.

## Brand-wise inventory requirements

| Brand | Workspace active | Workspace missing inventory | Production active | Production missing inventory |
|---|---:|---:|---:|---:|
| Koshi Fresh | 52 | 22 | 31 | 25 |
| Madhur Phool Makhana | 30 | 24 | 24 | 24 |
| Krishna Phool Makhana | 30 | 24 | 0 | 0 |
| Madhuban Phool Makhana | 30 | 24 | 0 | 0 |

## Full 90 workspace-only variant ID list

- KF-3SUTA-RAW-250G — koshi-fresh-small-makhana-3-suta — Koshi Fresh Small Makhana – 3 Suta — 250g — inventory qty 99
- KF-3SUTA-RAW-750G — koshi-fresh-small-makhana-3-suta — Koshi Fresh Small Makhana – 3 Suta — 750g — inventory qty 100
- KF-3SUTA-RAW-1KG — koshi-fresh-small-makhana-3-suta — Koshi Fresh Small Makhana – 3 Suta — 1kg — inventory qty 100
- KF-4SUTA-RAW-750G — koshi-fresh-medium-makhana-4-suta — Koshi Fresh Premium Handpicked Medium Makhana – 4 Suta (Raw Fox Nuts) — 750g — inventory qty 100
- KF-4PLUS-SUTA-RAW-250G — koshi-fresh-medium-large-makhana-4-plus-suta — Koshi Fresh Premium Handpicked Mixed Medium-Large Makhana – 4+ Suta (Raw Fox Nuts) — 250g — inventory qty 100
- KF-4PLUS-SUTA-RAW-500G — koshi-fresh-medium-large-makhana-4-plus-suta — Koshi Fresh Premium Handpicked Mixed Medium-Large Makhana – 4+ Suta (Raw Fox Nuts) — 500g — inventory qty 100
- KF-4PLUS-SUTA-RAW-750G — koshi-fresh-medium-large-makhana-4-plus-suta — Koshi Fresh Premium Handpicked Mixed Medium-Large Makhana – 4+ Suta (Raw Fox Nuts) — 750g — inventory qty 100
- KF-4PLUS-SUTA-RAW-1KG — koshi-fresh-medium-large-makhana-4-plus-suta — Koshi Fresh Premium Handpicked Mixed Medium-Large Makhana – 4+ Suta (Raw Fox Nuts) — 1kg — inventory qty 100
- KF-5SUTA-RAW-250G — koshi-fresh-5-suta — Koshi Fresh Premium Handpicked Large Makhana – 5 Suta — 250g — inventory qty 100
- KF-5SUTA-RAW-500G — koshi-fresh-5-suta — Koshi Fresh Premium Handpicked Large Makhana – 5 Suta — 500g — inventory qty 100
- KF-5SUTA-RAW-750G — koshi-fresh-5-suta — Koshi Fresh Premium Handpicked Large Makhana – 5 Suta — 750g — inventory qty 100
- KF-5SUTA-RAW-1KG — koshi-fresh-5-suta — Koshi Fresh Premium Handpicked Large Makhana – 5 Suta — 1kg — inventory qty 100
- KF-5PLUS-SUTA-RAW-250G — koshi-fresh-5-plus-suta — Koshi Fresh Premium Handpicked Extra Large Makhana – 5+ Suta — 250g — inventory qty 100
- KF-5PLUS-SUTA-RAW-500G — koshi-fresh-5-plus-suta — Koshi Fresh Premium Handpicked Extra Large Makhana – 5+ Suta — 500g — inventory qty 100
- KF-5PLUS-SUTA-RAW-750G — koshi-fresh-5-plus-suta — Koshi Fresh Premium Handpicked Extra Large Makhana – 5+ Suta — 750g — inventory qty 100
- KF-5PLUS-SUTA-RAW-1KG — koshi-fresh-5-plus-suta — Koshi Fresh Premium Handpicked Extra Large Makhana – 5+ Suta — 1kg — inventory qty 100
- KF-6SUTA-RAW-250G — koshi-fresh-premium-handpicked-makhana-6-suta — Koshi Fresh Premium Handpicked Makhana – 6 Suta — 250g — inventory qty 100
- KF-6SUTA-RAW-500G — koshi-fresh-premium-handpicked-makhana-6-suta — Koshi Fresh Premium Handpicked Makhana – 6 Suta — 500g — inventory qty 100
- KF-6SUTA-RAW-750G — koshi-fresh-premium-handpicked-makhana-6-suta — Koshi Fresh Premium Handpicked Makhana – 6 Suta — 750g — inventory qty 100
- KFM-POWDER-800G — flipkart-kfm-powder-400g — Koshi Fresh Pure Makhana Powder — 800g — inventory qty 100
- KFM-POWDER-1KG — flipkart-kfm-powder-400g — Koshi Fresh Pure Makhana Powder — 1kg — inventory qty 100
- KPM-3S-RAW-250G — krishna-phool-makhana-3-suta — Krishna Phool Makhana – 3 Suta (Small Size) — 250g — inventory doc missing
- KPM-3S-RAW-500G — krishna-phool-makhana-3-suta — Krishna Phool Makhana – 3 Suta (Small Size) — 500g — inventory doc missing
- KPM-3S-RAW-750G — krishna-phool-makhana-3-suta — Krishna Phool Makhana – 3 Suta (Small Size) — 750g — inventory doc missing
- KPM-3S-RAW-1KG — krishna-phool-makhana-3-suta — Krishna Phool Makhana – 3 Suta (Small Size) — 1kg — inventory doc missing
- KPM-4S-RAW-250G — krishna-phool-makhana-4-suta — Krishna Phool Makhana – 4 Suta (Medium Size) — 250g — inventory doc missing
- KPM-4S-RAW-500G — krishna-phool-makhana-4-suta — Krishna Phool Makhana – 4 Suta (Medium Size) — 500g — inventory doc missing
- KPM-4S-RAW-750G — krishna-phool-makhana-4-suta — Krishna Phool Makhana – 4 Suta (Medium Size) — 750g — inventory doc missing
- KPM-4S-RAW-1KG — krishna-phool-makhana-4-suta — Krishna Phool Makhana – 4 Suta (Medium Size) — 1kg — inventory doc missing
- KPM-4PLUS-RAW-250G — krishna-phool-makhana-4-plus-suta — Krishna Phool Makhana – 4+ Suta (Medium-Large Size) — 250g — inventory doc missing
- KPM-4PLUS-RAW-500G — krishna-phool-makhana-4-plus-suta — Krishna Phool Makhana – 4+ Suta (Medium-Large Size) — 500g — inventory doc missing
- KPM-4PLUS-RAW-750G — krishna-phool-makhana-4-plus-suta — Krishna Phool Makhana – 4+ Suta (Medium-Large Size) — 750g — inventory doc missing
- KPM-4PLUS-RAW-1KG — krishna-phool-makhana-4-plus-suta — Krishna Phool Makhana – 4+ Suta (Medium-Large Size) — 1kg — inventory doc missing
- KPM-5S-RAW-250G — krishna-phool-makhana-5-suta — Krishna Phool Makhana – 5 Suta (Large Size) — 250g — inventory doc missing
- KPM-5S-RAW-500G — krishna-phool-makhana-5-suta — Krishna Phool Makhana – 5 Suta (Large Size) — 500g — inventory doc missing
- KPM-5S-RAW-750G — krishna-phool-makhana-5-suta — Krishna Phool Makhana – 5 Suta (Large Size) — 750g — inventory doc missing
- KPM-5S-RAW-1KG — krishna-phool-makhana-5-suta — Krishna Phool Makhana – 5 Suta (Large Size) — 1kg — inventory doc missing
- KPM-5PLUS-RAW-250G — krishna-phool-makhana-5-plus-suta — Krishna Phool Makhana – 5+ Suta — 250g — inventory doc missing
- KPM-5PLUS-RAW-500G — krishna-phool-makhana-5-plus-suta — Krishna Phool Makhana – 5+ Suta — 500g — inventory doc missing
- KPM-5PLUS-RAW-750G — krishna-phool-makhana-5-plus-suta — Krishna Phool Makhana – 5+ Suta — 750g — inventory doc missing
- KPM-5PLUS-RAW-1KG — krishna-phool-makhana-5-plus-suta — Krishna Phool Makhana – 5+ Suta — 1kg — inventory doc missing
- KPM-6S-RAW-250G — krishna-phool-makhana-6-suta — Krishna Phool Makhana – 6 Suta (Premium Handpicked) — 250g — inventory doc missing
- KPM-6S-RAW-500G — krishna-phool-makhana-6-suta — Krishna Phool Makhana – 6 Suta (Premium Handpicked) — 500g — inventory doc missing
- KPM-6S-RAW-750G — krishna-phool-makhana-6-suta — Krishna Phool Makhana – 6 Suta (Premium Handpicked) — 750g — inventory doc missing
- KPM-6S-RAW-1KG — krishna-phool-makhana-6-suta — Krishna Phool Makhana – 6 Suta (Premium Handpicked) — 1kg — inventory doc missing
- MBPM-3S-RAW-250G — madhuban-phool-makhana-3-suta — Madhuban Phool Makhana – 3 Suta (Small Size) — 250g — inventory doc missing
- MBPM-3S-RAW-500G — madhuban-phool-makhana-3-suta — Madhuban Phool Makhana – 3 Suta (Small Size) — 500g — inventory doc missing
- MBPM-3S-RAW-750G — madhuban-phool-makhana-3-suta — Madhuban Phool Makhana – 3 Suta (Small Size) — 750g — inventory doc missing
- MBPM-3S-RAW-1KG — madhuban-phool-makhana-3-suta — Madhuban Phool Makhana – 3 Suta (Small Size) — 1kg — inventory doc missing
- MBPM-4S-RAW-250G — madhuban-phool-makhana-4-suta — Madhuban Phool Makhana – 4 Suta (Medium Size) — 250g — inventory doc missing
- MBPM-4S-RAW-500G — madhuban-phool-makhana-4-suta — Madhuban Phool Makhana – 4 Suta (Medium Size) — 500g — inventory doc missing
- MBPM-4S-RAW-750G — madhuban-phool-makhana-4-suta — Madhuban Phool Makhana – 4 Suta (Medium Size) — 750g — inventory doc missing
- MBPM-4S-RAW-1KG — madhuban-phool-makhana-4-suta — Madhuban Phool Makhana – 4 Suta (Medium Size) — 1kg — inventory doc missing
- MBPM-4PLUS-RAW-250G — madhuban-phool-makhana-4-plus-suta — Madhuban Phool Makhana – 4+ Suta (Medium-Large Size) — 250g — inventory doc missing
- MBPM-4PLUS-RAW-500G — madhuban-phool-makhana-4-plus-suta — Madhuban Phool Makhana – 4+ Suta (Medium-Large Size) — 500g — inventory doc missing
- MBPM-4PLUS-RAW-750G — madhuban-phool-makhana-4-plus-suta — Madhuban Phool Makhana – 4+ Suta (Medium-Large Size) — 750g — inventory doc missing
- MBPM-4PLUS-RAW-1KG — madhuban-phool-makhana-4-plus-suta — Madhuban Phool Makhana – 4+ Suta (Medium-Large Size) — 1kg — inventory doc missing
- MBPM-5S-RAW-250G — madhuban-phool-makhana-5-suta — Madhuban Phool Makhana – 5 Suta (Large Size) — 250g — inventory doc missing
- MBPM-5S-RAW-500G — madhuban-phool-makhana-5-suta — Madhuban Phool Makhana – 5 Suta (Large Size) — 500g — inventory doc missing
- MBPM-5S-RAW-750G — madhuban-phool-makhana-5-suta — Madhuban Phool Makhana – 5 Suta (Large Size) — 750g — inventory doc missing
- MBPM-5S-RAW-1KG — madhuban-phool-makhana-5-suta — Madhuban Phool Makhana – 5 Suta (Large Size) — 1kg — inventory doc missing
- MBPM-5PLUS-RAW-250G — madhuban-phool-makhana-5-plus-suta — Madhuban Phool Makhana – 5+ Suta — 250g — inventory doc missing
- MBPM-5PLUS-RAW-500G — madhuban-phool-makhana-5-plus-suta — Madhuban Phool Makhana – 5+ Suta — 500g — inventory doc missing
- MBPM-5PLUS-RAW-750G — madhuban-phool-makhana-5-plus-suta — Madhuban Phool Makhana – 5+ Suta — 750g — inventory doc missing
- MBPM-5PLUS-RAW-1KG — madhuban-phool-makhana-5-plus-suta — Madhuban Phool Makhana – 5+ Suta — 1kg — inventory doc missing
- MBPM-6S-RAW-250G — madhuban-phool-makhana-6-suta — Madhuban Phool Makhana – 6 Suta (Premium Handpicked) — 250g — inventory doc missing
- MBPM-6S-RAW-500G — madhuban-phool-makhana-6-suta — Madhuban Phool Makhana – 6 Suta (Premium Handpicked) — 500g — inventory doc missing
- MBPM-6S-RAW-750G — madhuban-phool-makhana-6-suta — Madhuban Phool Makhana – 6 Suta (Premium Handpicked) — 750g — inventory doc missing
- MBPM-6S-RAW-1KG — madhuban-phool-makhana-6-suta — Madhuban Phool Makhana – 6 Suta (Premium Handpicked) — 1kg — inventory doc missing
- KF-MAKHANA-ATTA-250G — koshi-fresh-makhana-flour — Koshi Fresh Makhana Atta Blend – 70% Makhana — 250g — inventory qty 100
- KF-MAKHANA-ATTA-500G — koshi-fresh-makhana-flour — Koshi Fresh Makhana Atta Blend – 70% Makhana — 500g — inventory qty 100
- KF-MAKHANA-ATTA-1KG — koshi-fresh-makhana-flour — Koshi Fresh Makhana Atta Blend – 70% Makhana — 1kg — inventory qty 100
- MAD-FLOUR-250G — madhur-phool-makhana-flour — Madhur Makhana Flour Blend – 70% Makhana — 250g — inventory qty 100
- MAD-FLOUR-500G — madhur-phool-makhana-flour — Madhur Makhana Flour Blend – 70% Makhana — 500g — inventory qty 100
- MAD-FLOUR-1KG — madhur-phool-makhana-flour — Madhur Makhana Flour Blend – 70% Makhana — 1kg — inventory qty 100
- MAD-POWDER-400G — madhur-phool-makhana-powder — Madhur Pure Makhana Powder — 400g — inventory qty 100
- MAD-POWDER-800G — madhur-phool-makhana-powder — Madhur Pure Makhana Powder — 800g — inventory qty 100
- MAD-POWDER-1KG — madhur-phool-makhana-powder — Madhur Pure Makhana Powder — 1kg — inventory qty 100
- KPM-FLOUR-250G — krishna-phool-makhana-flour — Krishna Makhana Flour Blend – 70% Makhana — 250g — inventory qty 100
- KPM-FLOUR-500G — krishna-phool-makhana-flour — Krishna Makhana Flour Blend – 70% Makhana — 500g — inventory qty 100
- KPM-FLOUR-1KG — krishna-phool-makhana-flour — Krishna Makhana Flour Blend – 70% Makhana — 1kg — inventory qty 100
- KPM-POWDER-400G — krishna-phool-makhana-powder — Krishna Pure Makhana Powder — 400g — inventory qty 100
- KPM-POWDER-800G — krishna-phool-makhana-powder — Krishna Pure Makhana Powder — 800g — inventory qty 100
- KPM-POWDER-1KG — krishna-phool-makhana-powder — Krishna Pure Makhana Powder — 1kg — inventory qty 100
- MBPM-FLOUR-250G — madhuban-phool-makhana-flour — Madhuban Makhana Flour Blend – 70% Makhana — 250g — inventory qty 100
- MBPM-FLOUR-500G — madhuban-phool-makhana-flour — Madhuban Makhana Flour Blend – 70% Makhana — 500g — inventory qty 100
- MBPM-FLOUR-1KG — madhuban-phool-makhana-flour — Madhuban Makhana Flour Blend – 70% Makhana — 1kg — inventory qty 100
- MBPM-POWDER-400G — madhuban-phool-makhana-powder — Madhuban Pure Makhana Powder — 400g — inventory qty 100
- MBPM-POWDER-800G — madhuban-phool-makhana-powder — Madhuban Pure Makhana Powder — 800g — inventory qty 100
- MBPM-POWDER-1KG — madhuban-phool-makhana-powder — Madhuban Pure Makhana Powder — 1kg — inventory qty 100

All 90 IDs are absent from the Production deployment’s full product source snapshot at the deployed commit. They are candidate catalog additions, not deploy-approved items. Full slug/variant/pack/price/MRP/image details are in the catalog comparison CSV.

## Three deployment-only variants

- **KF-3SUTA-RAW-200G** — Koshi Fresh 3 Suta Small Handpicked Makhana | Ideal for Roasting & Snacking Fox Nut (1 x 200 g); flipkart-kf-3suta-raw-200g; 200g (200 g); live selling price ₹219, MRP ₹299; workspace retains the same ID under hidden legacy slug flipkart-kf-3suta-raw-200g with redirect to koshi-fresh-small-makhana-3-suta; canonical product contains same variant ID: no; historical order references found: 0.
- **MAKHANA_MEDIUM_1KG_V1** — Koshi Fresh Medium Size Raw Makhana | Fresh Bihar Fox Nuts (1 x 1 kg); flipkart-makhana-medium-1kg-v1; 1000g (1000 g); live selling price ₹795, MRP ₹1999; workspace retains the same ID under hidden legacy slug flipkart-makhana-medium-1kg-v1 with redirect to koshi-fresh-medium-makhana-4-suta; canonical product contains same variant ID: no; historical order references found: 0.
- **MEDIUM-MAKHANA-RAW-2KG** — Koshi Fresh Medium Makhana Raw 2kg Combo Fox Nut (1 x 2 kg); flipkart-medium-makhana-raw-2kg; 2000g (2000 g); live selling price ₹1681, MRP ₹3999; workspace retains the same ID under hidden legacy slug flipkart-medium-makhana-raw-2kg with redirect to koshi-fresh-medium-makhana-4-suta; canonical product contains same variant ID: no; historical order references found: 0.

Code evidence classifies these as retained hidden legacy variants that redirect to a canonical grade page. The code alone cannot confirm the owner’s business intent to retire them. Do not remove or rename them. Historical order lookup read only order item identifiers and excluded customer data.

## Shared variant price/MRP differences

- KF-3SUTA-RAW-500G: live ₹400 / MRP ₹599; workspace ₹200 / MRP ₹499 (flipkart-kf-3suta-raw-500g → koshi-fresh-small-makhana-3-suta)
- KFM-MEDIUM-250G: live ₹238 / MRP ₹699; workspace ₹238 / MRP ₹499 (flipkart-kfm-medium-250g → koshi-fresh-medium-makhana-4-suta)
- MEDIUM_MAKHANA_500G: live ₹420 / MRP ₹999; workspace ₹420 / MRP ₹699 (flipkart-medium-makhana-500g → koshi-fresh-medium-makhana-4-suta)
- KF-PURE-4-SUTA: live ₹751 / MRP ₹1184; workspace ₹751 / MRP ₹1199 (flipkart-kf-pure-4-suta → koshi-fresh-medium-makhana-4-suta)
- KF-6SUTA-RAW-1KG: live ₹1424 / MRP ₹1999; workspace ₹1749 / MRP ₹2399 (flipkart-kf-6suta-raw-1kg → koshi-fresh-premium-handpicked-makhana-6-suta)
- KFM-POWDER-400G: live ₹170 / MRP ₹549; workspace ₹699 / MRP ₹999 (flipkart-kfm-powder-400g → flipkart-kfm-powder-400g)
- MAD-5S-250G: live ₹275 / MRP (none); workspace ₹273 / MRP ₹360 (madhur-premium-makhana-5-suta → madhur-premium-makhana-5-suta)
- MAD-5S-500G: live ₹550 / MRP (none); workspace ₹545 / MRP ₹710 (madhur-premium-makhana-5-suta → madhur-premium-makhana-5-suta)
- MAD-5S-750G: live ₹825 / MRP (none); workspace ₹818 / MRP ₹1070 (madhur-premium-makhana-5-suta → madhur-premium-makhana-5-suta)
- MAD-5S-1KG: live ₹1100 / MRP (none); workspace ₹1090 / MRP ₹1420 (madhur-premium-makhana-5-suta → madhur-premium-makhana-5-suta)
- MAD-4S-250G: live ₹200 / MRP (none); workspace ₹200 / MRP ₹260 (madhur-medium-makhana-4-suta → madhur-medium-makhana-4-suta)
- MAD-4S-500G: live ₹400 / MRP (none); workspace ₹400 / MRP ₹520 (madhur-medium-makhana-4-suta → madhur-medium-makhana-4-suta)
- MAD-4S-750G: live ₹600 / MRP (none); workspace ₹600 / MRP ₹780 (madhur-medium-makhana-4-suta → madhur-medium-makhana-4-suta)
- MAD-4S-1KG: live ₹800 / MRP (none); workspace ₹800 / MRP ₹1040 (madhur-medium-makhana-4-suta → madhur-medium-makhana-4-suta)
- MAD-6S-250G: live ₹350 / MRP (none); workspace ₹310 / MRP ₹410 (madhur-premium-handpicked-makhana-6-suta → madhur-premium-handpicked-makhana-6-suta)
- MAD-6S-500G: live ₹700 / MRP (none); workspace ₹620 / MRP ₹810 (madhur-premium-handpicked-makhana-6-suta → madhur-premium-handpicked-makhana-6-suta)
- MAD-6S-750G: live ₹1050 / MRP (none); workspace ₹930 / MRP ₹1210 (madhur-premium-handpicked-makhana-6-suta → madhur-premium-handpicked-makhana-6-suta)
- MAD-6S-1KG: live ₹1400 / MRP (none); workspace ₹1240 / MRP ₹1620 (madhur-premium-handpicked-makhana-6-suta → madhur-premium-handpicked-makhana-6-suta)
- MAD-3S-250G: live ₹150 / MRP (none); workspace ₹110 / MRP ₹150 (madhur-small-handpicked-makhana-3-suta → madhur-small-handpicked-makhana-3-suta)
- MAD-3S-500G: live ₹300 / MRP (none); workspace ₹221 / MRP ₹290 (madhur-small-handpicked-makhana-3-suta → madhur-small-handpicked-makhana-3-suta)
- MAD-3S-750G: live ₹450 / MRP (none); workspace ₹331 / MRP ₹440 (madhur-small-handpicked-makhana-3-suta → madhur-small-handpicked-makhana-3-suta)
- MAD-3S-1KG: live ₹600 / MRP (none); workspace ₹441 / MRP ₹580 (madhur-small-handpicked-makhana-3-suta → madhur-small-handpicked-makhana-3-suta)
- MAD-5PLUS-250G: live ₹300 / MRP (none); workspace ₹298 / MRP ₹390 (madhur-premium-mixed-makhana-5-plus-suta → madhur-premium-mixed-makhana-5-plus-suta)
- MAD-5PLUS-500G: live ₹600 / MRP (none); workspace ₹595 / MRP ₹780 (madhur-premium-mixed-makhana-5-plus-suta → madhur-premium-mixed-makhana-5-plus-suta)
- MAD-5PLUS-750G: live ₹900 / MRP (none); workspace ₹893 / MRP ₹1170 (madhur-premium-mixed-makhana-5-plus-suta → madhur-premium-mixed-makhana-5-plus-suta)
- MAD-5PLUS-1KG: live ₹1200 / MRP (none); workspace ₹1190 / MRP ₹1550 (madhur-premium-mixed-makhana-5-plus-suta → madhur-premium-mixed-makhana-5-plus-suta)
- MAD-4PLUS-250G: live ₹250 / MRP (none); workspace ₹250 / MRP ₹330 (madhur-mix-size-makhana-4-plus-suta → madhur-mix-size-makhana-4-plus-suta)
- MAD-4PLUS-500G: live ₹500 / MRP (none); workspace ₹500 / MRP ₹650 (madhur-mix-size-makhana-4-plus-suta → madhur-mix-size-makhana-4-plus-suta)
- MAD-4PLUS-750G: live ₹750 / MRP (none); workspace ₹750 / MRP ₹980 (madhur-mix-size-makhana-4-plus-suta → madhur-mix-size-makhana-4-plus-suta)
- MAD-4PLUS-1KG: live ₹1000 / MRP (none); workspace ₹1000 / MRP ₹1300 (madhur-mix-size-makhana-4-plus-suta → madhur-mix-size-makhana-4-plus-suta)

Selling price or MRP differences above are only source-code differences; they are not assumed approved. Hold deployment of each changed price until the owner verifies the approved value. Full metadata changes, including slug/name/pack/image/availability, are in the CSV.

## Product slug and URL impact

The current workspace retains 33 of 33 active Production product slugs in its full product source. 8 are legacy slugs configured to redirect to canonical grade pages; 0 have no workspace product route. The workspace product route calls Next.js redirect for a retained legacyRedirectSlug; unknown slugs call notFound.
Existing live product URLs by slug and routing behavior are in the slug-impact CSV. Three deployment-only variants redirect to new canonical pages, but the canonical variant list may not contain the old ID; check the `canonicalHasVariant` field above. Those legacy pack sizes may no longer be selectable and old carts referencing them can fail checkout even though order history remains readable.

## Inventory records required after proposed deployment

To make every active workspace variant purchasable through the existing transactional checkout, a valid inventory document keyed by its unchanged variant ID is required. Current workspace candidate is missing 94 records; current live catalog is missing 49. Existing quantities are preserved. Inventory values do not establish physical on-hand stock; warehouse counts remain unverified.
Workspace target variants missing inventory:
- Koshi Fresh — Koshi Fresh Raw Makhana · 9mm+ (Suta grade to confirm) — raw-250
- Koshi Fresh — Koshi Fresh Raw Makhana · 9mm+ (Suta grade to confirm) — raw-500
- Koshi Fresh — Roasted Whole Cashews — cashew-250
- Koshi Fresh — Roasted Whole Cashews — cashew-500
- Koshi Fresh — Premium California Almonds — almond-250
- Koshi Fresh — Premium California Almonds — almond-500
- Koshi Fresh — Premium Roasted Makhana — roasted-150
- Koshi Fresh — Premium Roasted Makhana — roasted-300
- Koshi Fresh — Koshi Fresh Premium Raw Makhana Combo · 1 kg · Grade to confirm — KOSHI-MAKHANA-500X2-1KG
- Koshi Fresh — Koshi Fresh Elite Makhana · 500 g · Grade to confirm — KOSHI-F-MAKHANA-500
- Koshi Fresh — Koshi Fresh Raw Makhana · 200 g · Grade to confirm — KOSHI-MAKHANA-RAW-200G
- Koshi Fresh — Koshi Fresh Premium Raw Makhana · 500 g · Grade to confirm — KOSHIMAKHANARAW500
- Koshi Fresh — Koshi Fresh Raw Makhana Combo · 100 g · Grade to confirm — KF-RAW-100X2
- Koshi Fresh — Koshi Fresh Raw Makhana Combo · 400 g · Grade to confirm — KF-RAW-200X2
- Koshi Fresh — Koshi Fresh Premium Raw Makhana · 100 g · Grade to confirm — KOSHI-MAKHANA-100G
- Koshi Fresh — Koshi Fresh Puffed Makhana · 250 g · Grade to confirm — MAKHANA001
- Koshi Fresh — Koshi Fresh Premium Big Size Makhana · 1 kg · Grade to confirm — KOSHI_PREMIUM_MAKHANA_1KG_BIG
- Koshi Fresh — Koshi Fresh Premium Raw Makhana Combo · 500 g · Grade to confirm — MAKHANA-250G-COMBO
- Koshi Fresh — Koshi Fresh Premium Raw Makhana Combo · 2 kg · Grade to confirm — PREMIUM-MAKHANA-RAW-2KG
- Koshi Fresh — Koshi Fresh Raw Makhana · 50 g · Grade to confirm — KOSHI-MAKHANA-RAW-50G
- Koshi Fresh — Koshi Fresh Puffed Makhana · 250 g · Grade to confirm — MAKHANA001SH
- Koshi Fresh — Koshi Fresh Elite Makhana · 1 kg · Grade to confirm — KOSHI-F-MAKHANA-1000G
- Krishna Phool Makhana — Krishna Phool Makhana – 3 Suta (Small Size) — KPM-3S-RAW-250G
- Krishna Phool Makhana — Krishna Phool Makhana – 3 Suta (Small Size) — KPM-3S-RAW-500G
- Krishna Phool Makhana — Krishna Phool Makhana – 3 Suta (Small Size) — KPM-3S-RAW-750G
- Krishna Phool Makhana — Krishna Phool Makhana – 3 Suta (Small Size) — KPM-3S-RAW-1KG
- Krishna Phool Makhana — Krishna Phool Makhana – 4 Suta (Medium Size) — KPM-4S-RAW-250G
- Krishna Phool Makhana — Krishna Phool Makhana – 4 Suta (Medium Size) — KPM-4S-RAW-500G
- Krishna Phool Makhana — Krishna Phool Makhana – 4 Suta (Medium Size) — KPM-4S-RAW-750G
- Krishna Phool Makhana — Krishna Phool Makhana – 4 Suta (Medium Size) — KPM-4S-RAW-1KG
- Krishna Phool Makhana — Krishna Phool Makhana – 4+ Suta (Medium-Large Size) — KPM-4PLUS-RAW-250G
- Krishna Phool Makhana — Krishna Phool Makhana – 4+ Suta (Medium-Large Size) — KPM-4PLUS-RAW-500G
- Krishna Phool Makhana — Krishna Phool Makhana – 4+ Suta (Medium-Large Size) — KPM-4PLUS-RAW-750G
- Krishna Phool Makhana — Krishna Phool Makhana – 4+ Suta (Medium-Large Size) — KPM-4PLUS-RAW-1KG
- Krishna Phool Makhana — Krishna Phool Makhana – 5 Suta (Large Size) — KPM-5S-RAW-250G
- Krishna Phool Makhana — Krishna Phool Makhana – 5 Suta (Large Size) — KPM-5S-RAW-500G
- Krishna Phool Makhana — Krishna Phool Makhana – 5 Suta (Large Size) — KPM-5S-RAW-750G
- Krishna Phool Makhana — Krishna Phool Makhana – 5 Suta (Large Size) — KPM-5S-RAW-1KG
- Krishna Phool Makhana — Krishna Phool Makhana – 5+ Suta — KPM-5PLUS-RAW-250G
- Krishna Phool Makhana — Krishna Phool Makhana – 5+ Suta — KPM-5PLUS-RAW-500G
- Krishna Phool Makhana — Krishna Phool Makhana – 5+ Suta — KPM-5PLUS-RAW-750G
- Krishna Phool Makhana — Krishna Phool Makhana – 5+ Suta — KPM-5PLUS-RAW-1KG
- Krishna Phool Makhana — Krishna Phool Makhana – 6 Suta (Premium Handpicked) — KPM-6S-RAW-250G
- Krishna Phool Makhana — Krishna Phool Makhana – 6 Suta (Premium Handpicked) — KPM-6S-RAW-500G
- Krishna Phool Makhana — Krishna Phool Makhana – 6 Suta (Premium Handpicked) — KPM-6S-RAW-750G
- Krishna Phool Makhana — Krishna Phool Makhana – 6 Suta (Premium Handpicked) — KPM-6S-RAW-1KG
- Madhur Phool Makhana — Madhur Premium Makhana – 5 Suta — MAD-5S-250G
- Madhur Phool Makhana — Madhur Premium Makhana – 5 Suta — MAD-5S-500G
- Madhur Phool Makhana — Madhur Premium Makhana – 5 Suta — MAD-5S-750G
- Madhur Phool Makhana — Madhur Premium Makhana – 5 Suta — MAD-5S-1KG
- Madhur Phool Makhana — Madhur Medium Makhana – 4 Suta — MAD-4S-250G
- Madhur Phool Makhana — Madhur Medium Makhana – 4 Suta — MAD-4S-500G
- Madhur Phool Makhana — Madhur Medium Makhana – 4 Suta — MAD-4S-750G
- Madhur Phool Makhana — Madhur Medium Makhana – 4 Suta — MAD-4S-1KG
- Madhur Phool Makhana — Madhur Premium Handpicked Makhana – 6 Suta — MAD-6S-250G
- Madhur Phool Makhana — Madhur Premium Handpicked Makhana – 6 Suta — MAD-6S-500G
- Madhur Phool Makhana — Madhur Premium Handpicked Makhana – 6 Suta — MAD-6S-750G
- Madhur Phool Makhana — Madhur Premium Handpicked Makhana – 6 Suta — MAD-6S-1KG
- Madhur Phool Makhana — Madhur Small Handpicked Makhana – 3 Suta — MAD-3S-250G
- Madhur Phool Makhana — Madhur Small Handpicked Makhana – 3 Suta — MAD-3S-500G
- Madhur Phool Makhana — Madhur Small Handpicked Makhana – 3 Suta — MAD-3S-750G
- Madhur Phool Makhana — Madhur Small Handpicked Makhana – 3 Suta — MAD-3S-1KG
- Madhur Phool Makhana — Madhur Premium Makhana – 5+ Suta — MAD-5PLUS-250G
- Madhur Phool Makhana — Madhur Premium Makhana – 5+ Suta — MAD-5PLUS-500G
- Madhur Phool Makhana — Madhur Premium Makhana – 5+ Suta — MAD-5PLUS-750G
- Madhur Phool Makhana — Madhur Premium Makhana – 5+ Suta — MAD-5PLUS-1KG
- Madhur Phool Makhana — Madhur Phool Makhana – 4+ Suta — MAD-4PLUS-250G
- Madhur Phool Makhana — Madhur Phool Makhana – 4+ Suta — MAD-4PLUS-500G
- Madhur Phool Makhana — Madhur Phool Makhana – 4+ Suta — MAD-4PLUS-750G
- Madhur Phool Makhana — Madhur Phool Makhana – 4+ Suta — MAD-4PLUS-1KG
- Madhuban Phool Makhana — Madhuban Phool Makhana – 3 Suta (Small Size) — MBPM-3S-RAW-250G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 3 Suta (Small Size) — MBPM-3S-RAW-500G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 3 Suta (Small Size) — MBPM-3S-RAW-750G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 3 Suta (Small Size) — MBPM-3S-RAW-1KG
- Madhuban Phool Makhana — Madhuban Phool Makhana – 4 Suta (Medium Size) — MBPM-4S-RAW-250G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 4 Suta (Medium Size) — MBPM-4S-RAW-500G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 4 Suta (Medium Size) — MBPM-4S-RAW-750G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 4 Suta (Medium Size) — MBPM-4S-RAW-1KG
- Madhuban Phool Makhana — Madhuban Phool Makhana – 4+ Suta (Medium-Large Size) — MBPM-4PLUS-RAW-250G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 4+ Suta (Medium-Large Size) — MBPM-4PLUS-RAW-500G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 4+ Suta (Medium-Large Size) — MBPM-4PLUS-RAW-750G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 4+ Suta (Medium-Large Size) — MBPM-4PLUS-RAW-1KG
- Madhuban Phool Makhana — Madhuban Phool Makhana – 5 Suta (Large Size) — MBPM-5S-RAW-250G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 5 Suta (Large Size) — MBPM-5S-RAW-500G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 5 Suta (Large Size) — MBPM-5S-RAW-750G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 5 Suta (Large Size) — MBPM-5S-RAW-1KG
- Madhuban Phool Makhana — Madhuban Phool Makhana – 5+ Suta — MBPM-5PLUS-RAW-250G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 5+ Suta — MBPM-5PLUS-RAW-500G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 5+ Suta — MBPM-5PLUS-RAW-750G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 5+ Suta — MBPM-5PLUS-RAW-1KG
- Madhuban Phool Makhana — Madhuban Phool Makhana – 6 Suta (Premium Handpicked) — MBPM-6S-RAW-250G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 6 Suta (Premium Handpicked) — MBPM-6S-RAW-500G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 6 Suta (Premium Handpicked) — MBPM-6S-RAW-750G
- Madhuban Phool Makhana — Madhuban Phool Makhana – 6 Suta (Premium Handpicked) — MBPM-6S-RAW-1KG

## Recommended target and safe deployment plan

Use the 142-row workspace catalog only as a proposed target pending owner review. Do not automatically deploy all differences: the 90 new variant IDs, shared price/MRP changes, slug consolidations, stock flags, and images need explicit catalog review. Retain historical variant IDs and hidden legacy products; keep existing slugs routable and preserve configured redirects. Do not change historical orders or inventory quantities.
1. Owner approves the 142-SKU target, all shared price/MRP changes, product names, pack sizes, images, and whether the three legacy 200 g / 1 kg / 2 kg variants should remain purchasable or only redirect.
2. Resolve redirect/cart compatibility for legacy variants whose IDs are absent from the canonical target variant list; retain old IDs for saved carts and order references.
3. Obtain physical counts and owner confirmation for every missing target inventory document. Prepare a separate create-only, atomic initialization input for missing IDs only; do not seed defaults.
4. Validate catalog and redirect behavior in a Production-like preview: every existing live URL, canonical target, image, approved price, variant selector, stock state, and checkout rejection for unconfigured stock.
5. Re-run catalog/inventory preflight; deploy only after owner approval. Then verify Production domain, sitemap/product routes, and admin visibility. No deploy or inventory writes are authorized by this reconciliation task.

## Output files

- production-catalog-reconciliation-2026-12-06.csv — complete active variant comparison with current/deployment product, variant, pack size, price, MRP, SKU mapping, availability, images, and changed fields.
- production-catalog-slug-impact-2026-12-06.csv — product-level active slug comparison and live URL impact.
- production-catalog-order-references-2026-12-06.csv — matching historical order item references for the three deployment-only variants; contains no customer profile fields.