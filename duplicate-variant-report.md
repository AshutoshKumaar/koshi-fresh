# Duplicate Variant ID Report

Catalog source: src/data/products.ts. IDs are preserved. Use the compound key (productSlug, variantId) because the same variant ID occurs on different product slugs.

Duplicate IDs: 5

## KF-3SUTA-RAW-500G

| Product slug | Product title | Brand | Weight | Selling price | MRP |
|---|---|---|---:|---:|---:|
| koshi-fresh-small-makhana-3-suta | Koshi Fresh Small Makhana – 3 Suta | Koshi Fresh | 500g | 400 | 599 |
| flipkart-kf-3suta-raw-500g | Koshi Fresh 3 Suta Small Handpicked Makhana | Ideal for Roasting & Snacking Fox Nut (1 x 500 g) | Koshi Fresh | 500g | 400 | 599 |

## KFM-MEDIUM-250G

| Product slug | Product title | Brand | Weight | Selling price | MRP |
|---|---|---|---:|---:|---:|
| koshi-fresh-medium-makhana-4-suta | Koshi Fresh Medium Makhana – 4 Suta | Koshi Fresh | 250g | 238 | 699 |
| flipkart-kfm-medium-250g | Koshi Fresh Medium Raw Makhana 250g Fox Nut (1 x 250 g) | Koshi Fresh | 250g | 238 | 699 |

## MEDIUM_MAKHANA_500G

| Product slug | Product title | Brand | Weight | Selling price | MRP |
|---|---|---|---:|---:|---:|
| koshi-fresh-medium-makhana-4-suta | Koshi Fresh Medium Makhana – 4 Suta | Koshi Fresh | 500g | 420 | 999 |
| flipkart-medium-makhana-500g | Koshi Fresh Medium Handpicked Raw Makhana 500g Fox Nut (1 x 500 g) | Koshi Fresh | 500g | 420 | 999 |

## KF-PURE-4-SUTA

| Product slug | Product title | Brand | Weight | Selling price | MRP |
|---|---|---|---:|---:|---:|
| koshi-fresh-medium-makhana-4-suta | Koshi Fresh Medium Makhana – 4 Suta | Koshi Fresh | 1000g | 751 | 1184 |
| flipkart-kf-pure-4-suta | Koshi Fresh Medium Size Raw Makhana | Plain Phool Makhana | Vrat Snack (1 kg) | Koshi Fresh | 1000g | 751 | 1184 |

## KF-6SUTA-RAW-1KG

| Product slug | Product title | Brand | Weight | Selling price | MRP |
|---|---|---|---:|---:|---:|
| koshi-fresh-premium-handpicked-makhana-6-suta | Koshi Fresh Premium Handpicked Makhana – 6 Suta | Koshi Fresh | 1000g | 1424 | 1999 |
| flipkart-kf-6suta-raw-1kg | Koshi Fresh Premium Pure 6 Suta Jumbo Raw Makhana (1 x 1 kg) | Koshi Fresh | 1000g | 1424 | 1999 |

## Order references

Read-only audit found 16 Firestore orders / 18 order lines. None of these duplicated IDs appeared in the inspected order item references. Existing item references are listed in pricing-update-template.json. Do not rename IDs or rewrite historical order snapshots.
