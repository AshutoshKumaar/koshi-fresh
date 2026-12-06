# Koshi Fresh production inventory audit

- Audit date: 2026-12-06 (Asia/Kolkata).
- Firebase project verified in Firebase Console: **test-book-clone**.
- Vercel project: **koshi-fresh**; deployment environment: **Production**; status: **Ready / Current**; deployment includes **www.koshifresh.com**.
- Vercel deployment source commit: ff3f787db6d4934db6982d2dbe24bc69a43f100f.
- Vercel Production client/Admin Firebase project ID match is based on owner confirmation; no secret values were read or printed.
- Firestore operation: read only. No writes, orders, reservations, or payments.

## Catalog scope and deployment drift

Current workspace catalog: 142 active SKU rows (142 unique IDs). Current Vercel Production deployment source: 55 active SKU rows using the same storefront/variant filters. 90 workspace IDs are absent from deployed catalog; 3 deployed IDs are absent from workspace catalog. Both views are included as separate CSVs.

### Workspace catalog summary

| Brand | Active SKUs | Existing docs | Missing | Zero stock | Invalid quantity |
|---|---:|---:|---:|---:|---:|
| Koshi Fresh | 52 | 30 | 22 | 0 | 0 |
| Madhur | 30 | 6 | 24 | 0 | 0 |
| Krishna | 30 | 6 | 24 | 0 | 0 |
| Madhuban | 30 | 6 | 24 | 0 | 0 |

### Active catalog in current Production deployment

| Brand | Active SKUs | Existing docs | Missing | Zero stock | Invalid quantity |
|---|---:|---:|---:|---:|---:|
| Koshi Fresh | 31 | 6 | 25 | 0 | 0 |
| Madhur | 24 | 0 | 24 | 0 | 0 |
| Krishna | 0 | 0 | 0 | 0 | 0 |
| Madhuban | 0 | 0 | 0 | 0 | 0 |

## Requested 142-row workspace catalog detail

Existing: 48; missing: 94; zero-stock: 0; invalid quantity: 0.

### Existing inventory quantities (database values)

- Koshi Fresh — Koshi Fresh Small Makhana – 3 Suta — KF-3SUTA-RAW-250G: 99 (valid)
- Koshi Fresh — Koshi Fresh Small Makhana – 3 Suta — KF-3SUTA-RAW-500G: 100 (valid)
- Koshi Fresh — Koshi Fresh Small Makhana – 3 Suta — KF-3SUTA-RAW-750G: 100 (valid)
- Koshi Fresh — Koshi Fresh Small Makhana – 3 Suta — KF-3SUTA-RAW-1KG: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Medium Makhana – 4 Suta (Raw Fox Nuts) — KFM-MEDIUM-250G: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Medium Makhana – 4 Suta (Raw Fox Nuts) — MEDIUM_MAKHANA_500G: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Medium Makhana – 4 Suta (Raw Fox Nuts) — KF-4SUTA-RAW-750G: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Medium Makhana – 4 Suta (Raw Fox Nuts) — KF-PURE-4-SUTA: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Mixed Medium-Large Makhana – 4+ Suta (Raw Fox Nuts) — KF-4PLUS-SUTA-RAW-250G: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Mixed Medium-Large Makhana – 4+ Suta (Raw Fox Nuts) — KF-4PLUS-SUTA-RAW-500G: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Mixed Medium-Large Makhana – 4+ Suta (Raw Fox Nuts) — KF-4PLUS-SUTA-RAW-750G: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Mixed Medium-Large Makhana – 4+ Suta (Raw Fox Nuts) — KF-4PLUS-SUTA-RAW-1KG: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Large Makhana – 5 Suta — KF-5SUTA-RAW-250G: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Large Makhana – 5 Suta — KF-5SUTA-RAW-500G: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Large Makhana – 5 Suta — KF-5SUTA-RAW-750G: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Large Makhana – 5 Suta — KF-5SUTA-RAW-1KG: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Extra Large Makhana – 5+ Suta — KF-5PLUS-SUTA-RAW-250G: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Extra Large Makhana – 5+ Suta — KF-5PLUS-SUTA-RAW-500G: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Extra Large Makhana – 5+ Suta — KF-5PLUS-SUTA-RAW-750G: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Extra Large Makhana – 5+ Suta — KF-5PLUS-SUTA-RAW-1KG: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Makhana – 6 Suta — KF-6SUTA-RAW-250G: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Makhana – 6 Suta — KF-6SUTA-RAW-500G: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Makhana – 6 Suta — KF-6SUTA-RAW-750G: 100 (valid)
- Koshi Fresh — Koshi Fresh Premium Handpicked Makhana – 6 Suta — KF-6SUTA-RAW-1KG: 100 (valid)
- Koshi Fresh — Koshi Fresh Pure Makhana Powder — KFM-POWDER-400G: 100 (valid)
- Koshi Fresh — Koshi Fresh Pure Makhana Powder — KFM-POWDER-800G: 100 (valid)
- Koshi Fresh — Koshi Fresh Pure Makhana Powder — KFM-POWDER-1KG: 100 (valid)
- Koshi Fresh — Koshi Fresh Makhana Atta Blend – 70% Makhana — KF-MAKHANA-ATTA-250G: 100 (valid)
- Koshi Fresh — Koshi Fresh Makhana Atta Blend – 70% Makhana — KF-MAKHANA-ATTA-500G: 100 (valid)
- Koshi Fresh — Koshi Fresh Makhana Atta Blend – 70% Makhana — KF-MAKHANA-ATTA-1KG: 100 (valid)
- Madhur — Madhur Makhana Flour Blend – 70% Makhana — MAD-FLOUR-250G: 100 (valid)
- Madhur — Madhur Makhana Flour Blend – 70% Makhana — MAD-FLOUR-500G: 100 (valid)
- Madhur — Madhur Makhana Flour Blend – 70% Makhana — MAD-FLOUR-1KG: 100 (valid)
- Madhur — Madhur Pure Makhana Powder — MAD-POWDER-400G: 100 (valid)
- Madhur — Madhur Pure Makhana Powder — MAD-POWDER-800G: 100 (valid)
- Madhur — Madhur Pure Makhana Powder — MAD-POWDER-1KG: 100 (valid)
- Krishna — Krishna Makhana Flour Blend – 70% Makhana — KPM-FLOUR-250G: 100 (valid)
- Krishna — Krishna Makhana Flour Blend – 70% Makhana — KPM-FLOUR-500G: 100 (valid)
- Krishna — Krishna Makhana Flour Blend – 70% Makhana — KPM-FLOUR-1KG: 100 (valid)
- Krishna — Krishna Pure Makhana Powder — KPM-POWDER-400G: 100 (valid)
- Krishna — Krishna Pure Makhana Powder — KPM-POWDER-800G: 100 (valid)
- Krishna — Krishna Pure Makhana Powder — KPM-POWDER-1KG: 100 (valid)
- Madhuban — Madhuban Makhana Flour Blend – 70% Makhana — MBPM-FLOUR-250G: 100 (valid)
- Madhuban — Madhuban Makhana Flour Blend – 70% Makhana — MBPM-FLOUR-500G: 100 (valid)
- Madhuban — Madhuban Makhana Flour Blend – 70% Makhana — MBPM-FLOUR-1KG: 100 (valid)
- Madhuban — Madhuban Pure Makhana Powder — MBPM-POWDER-400G: 100 (valid)
- Madhuban — Madhuban Pure Makhana Powder — MBPM-POWDER-800G: 100 (valid)
- Madhuban — Madhuban Pure Makhana Powder — MBPM-POWDER-1KG: 100 (valid)

### Missing inventory documents

- Koshi Fresh — Koshi Fresh Raw Makhana · 9mm+ (Suta grade to confirm) — variant/document raw-250 — missing_inventory_document
- Koshi Fresh — Koshi Fresh Raw Makhana · 9mm+ (Suta grade to confirm) — variant/document raw-500 — missing_inventory_document
- Koshi Fresh — Roasted Whole Cashews — variant/document cashew-250 — missing_inventory_document
- Koshi Fresh — Roasted Whole Cashews — variant/document cashew-500 — missing_inventory_document
- Koshi Fresh — Premium California Almonds — variant/document almond-250 — missing_inventory_document
- Koshi Fresh — Premium California Almonds — variant/document almond-500 — missing_inventory_document
- Koshi Fresh — Premium Roasted Makhana — variant/document roasted-150 — missing_inventory_document
- Koshi Fresh — Premium Roasted Makhana — variant/document roasted-300 — missing_inventory_document
- Koshi Fresh — Koshi Fresh Premium Raw Makhana Combo · 1 kg · Grade to confirm — variant/document KOSHI-MAKHANA-500X2-1KG — missing_inventory_document
- Koshi Fresh — Koshi Fresh Elite Makhana · 500 g · Grade to confirm — variant/document KOSHI-F-MAKHANA-500 — missing_inventory_document
- Koshi Fresh — Koshi Fresh Raw Makhana · 200 g · Grade to confirm — variant/document KOSHI-MAKHANA-RAW-200G — missing_inventory_document
- Koshi Fresh — Koshi Fresh Premium Raw Makhana · 500 g · Grade to confirm — variant/document KOSHIMAKHANARAW500 — missing_inventory_document
- Koshi Fresh — Koshi Fresh Raw Makhana Combo · 100 g · Grade to confirm — variant/document KF-RAW-100X2 — missing_inventory_document
- Koshi Fresh — Koshi Fresh Raw Makhana Combo · 400 g · Grade to confirm — variant/document KF-RAW-200X2 — missing_inventory_document
- Koshi Fresh — Koshi Fresh Premium Raw Makhana · 100 g · Grade to confirm — variant/document KOSHI-MAKHANA-100G — missing_inventory_document
- Koshi Fresh — Koshi Fresh Puffed Makhana · 250 g · Grade to confirm — variant/document MAKHANA001 — missing_inventory_document
- Koshi Fresh — Koshi Fresh Premium Big Size Makhana · 1 kg · Grade to confirm — variant/document KOSHI_PREMIUM_MAKHANA_1KG_BIG — missing_inventory_document
- Koshi Fresh — Koshi Fresh Premium Raw Makhana Combo · 500 g · Grade to confirm — variant/document MAKHANA-250G-COMBO — missing_inventory_document
- Koshi Fresh — Koshi Fresh Premium Raw Makhana Combo · 2 kg · Grade to confirm — variant/document PREMIUM-MAKHANA-RAW-2KG — missing_inventory_document
- Koshi Fresh — Koshi Fresh Raw Makhana · 50 g · Grade to confirm — variant/document KOSHI-MAKHANA-RAW-50G — missing_inventory_document
- Koshi Fresh — Koshi Fresh Puffed Makhana · 250 g · Grade to confirm — variant/document MAKHANA001SH — missing_inventory_document
- Koshi Fresh — Koshi Fresh Elite Makhana · 1 kg · Grade to confirm — variant/document KOSHI-F-MAKHANA-1000G — missing_inventory_document
- Madhur — Madhur Premium Makhana – 5 Suta — variant/document MAD-5S-250G — missing_inventory_document
- Madhur — Madhur Premium Makhana – 5 Suta — variant/document MAD-5S-500G — missing_inventory_document
- Madhur — Madhur Premium Makhana – 5 Suta — variant/document MAD-5S-750G — missing_inventory_document
- Madhur — Madhur Premium Makhana – 5 Suta — variant/document MAD-5S-1KG — missing_inventory_document
- Madhur — Madhur Medium Makhana – 4 Suta — variant/document MAD-4S-250G — missing_inventory_document
- Madhur — Madhur Medium Makhana – 4 Suta — variant/document MAD-4S-500G — missing_inventory_document
- Madhur — Madhur Medium Makhana – 4 Suta — variant/document MAD-4S-750G — missing_inventory_document
- Madhur — Madhur Medium Makhana – 4 Suta — variant/document MAD-4S-1KG — missing_inventory_document
- Madhur — Madhur Premium Handpicked Makhana – 6 Suta — variant/document MAD-6S-250G — missing_inventory_document
- Madhur — Madhur Premium Handpicked Makhana – 6 Suta — variant/document MAD-6S-500G — missing_inventory_document
- Madhur — Madhur Premium Handpicked Makhana – 6 Suta — variant/document MAD-6S-750G — missing_inventory_document
- Madhur — Madhur Premium Handpicked Makhana – 6 Suta — variant/document MAD-6S-1KG — missing_inventory_document
- Madhur — Madhur Small Handpicked Makhana – 3 Suta — variant/document MAD-3S-250G — missing_inventory_document
- Madhur — Madhur Small Handpicked Makhana – 3 Suta — variant/document MAD-3S-500G — missing_inventory_document
- Madhur — Madhur Small Handpicked Makhana – 3 Suta — variant/document MAD-3S-750G — missing_inventory_document
- Madhur — Madhur Small Handpicked Makhana – 3 Suta — variant/document MAD-3S-1KG — missing_inventory_document
- Madhur — Madhur Premium Makhana – 5+ Suta — variant/document MAD-5PLUS-250G — missing_inventory_document
- Madhur — Madhur Premium Makhana – 5+ Suta — variant/document MAD-5PLUS-500G — missing_inventory_document
- Madhur — Madhur Premium Makhana – 5+ Suta — variant/document MAD-5PLUS-750G — missing_inventory_document
- Madhur — Madhur Premium Makhana – 5+ Suta — variant/document MAD-5PLUS-1KG — missing_inventory_document
- Madhur — Madhur Phool Makhana – 4+ Suta — variant/document MAD-4PLUS-250G — missing_inventory_document
- Madhur — Madhur Phool Makhana – 4+ Suta — variant/document MAD-4PLUS-500G — missing_inventory_document
- Madhur — Madhur Phool Makhana – 4+ Suta — variant/document MAD-4PLUS-750G — missing_inventory_document
- Madhur — Madhur Phool Makhana – 4+ Suta — variant/document MAD-4PLUS-1KG — missing_inventory_document
- Krishna — Krishna Phool Makhana – 3 Suta (Small Size) — variant/document KPM-3S-RAW-250G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 3 Suta (Small Size) — variant/document KPM-3S-RAW-500G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 3 Suta (Small Size) — variant/document KPM-3S-RAW-750G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 3 Suta (Small Size) — variant/document KPM-3S-RAW-1KG — missing_inventory_document
- Krishna — Krishna Phool Makhana – 4 Suta (Medium Size) — variant/document KPM-4S-RAW-250G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 4 Suta (Medium Size) — variant/document KPM-4S-RAW-500G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 4 Suta (Medium Size) — variant/document KPM-4S-RAW-750G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 4 Suta (Medium Size) — variant/document KPM-4S-RAW-1KG — missing_inventory_document
- Krishna — Krishna Phool Makhana – 4+ Suta (Medium-Large Size) — variant/document KPM-4PLUS-RAW-250G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 4+ Suta (Medium-Large Size) — variant/document KPM-4PLUS-RAW-500G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 4+ Suta (Medium-Large Size) — variant/document KPM-4PLUS-RAW-750G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 4+ Suta (Medium-Large Size) — variant/document KPM-4PLUS-RAW-1KG — missing_inventory_document
- Krishna — Krishna Phool Makhana – 5 Suta (Large Size) — variant/document KPM-5S-RAW-250G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 5 Suta (Large Size) — variant/document KPM-5S-RAW-500G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 5 Suta (Large Size) — variant/document KPM-5S-RAW-750G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 5 Suta (Large Size) — variant/document KPM-5S-RAW-1KG — missing_inventory_document
- Krishna — Krishna Phool Makhana – 5+ Suta — variant/document KPM-5PLUS-RAW-250G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 5+ Suta — variant/document KPM-5PLUS-RAW-500G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 5+ Suta — variant/document KPM-5PLUS-RAW-750G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 5+ Suta — variant/document KPM-5PLUS-RAW-1KG — missing_inventory_document
- Krishna — Krishna Phool Makhana – 6 Suta (Premium Handpicked) — variant/document KPM-6S-RAW-250G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 6 Suta (Premium Handpicked) — variant/document KPM-6S-RAW-500G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 6 Suta (Premium Handpicked) — variant/document KPM-6S-RAW-750G — missing_inventory_document
- Krishna — Krishna Phool Makhana – 6 Suta (Premium Handpicked) — variant/document KPM-6S-RAW-1KG — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 3 Suta (Small Size) — variant/document MBPM-3S-RAW-250G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 3 Suta (Small Size) — variant/document MBPM-3S-RAW-500G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 3 Suta (Small Size) — variant/document MBPM-3S-RAW-750G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 3 Suta (Small Size) — variant/document MBPM-3S-RAW-1KG — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 4 Suta (Medium Size) — variant/document MBPM-4S-RAW-250G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 4 Suta (Medium Size) — variant/document MBPM-4S-RAW-500G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 4 Suta (Medium Size) — variant/document MBPM-4S-RAW-750G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 4 Suta (Medium Size) — variant/document MBPM-4S-RAW-1KG — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 4+ Suta (Medium-Large Size) — variant/document MBPM-4PLUS-RAW-250G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 4+ Suta (Medium-Large Size) — variant/document MBPM-4PLUS-RAW-500G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 4+ Suta (Medium-Large Size) — variant/document MBPM-4PLUS-RAW-750G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 4+ Suta (Medium-Large Size) — variant/document MBPM-4PLUS-RAW-1KG — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 5 Suta (Large Size) — variant/document MBPM-5S-RAW-250G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 5 Suta (Large Size) — variant/document MBPM-5S-RAW-500G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 5 Suta (Large Size) — variant/document MBPM-5S-RAW-750G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 5 Suta (Large Size) — variant/document MBPM-5S-RAW-1KG — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 5+ Suta — variant/document MBPM-5PLUS-RAW-250G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 5+ Suta — variant/document MBPM-5PLUS-RAW-500G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 5+ Suta — variant/document MBPM-5PLUS-RAW-750G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 5+ Suta — variant/document MBPM-5PLUS-RAW-1KG — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 6 Suta (Premium Handpicked) — variant/document MBPM-6S-RAW-250G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 6 Suta (Premium Handpicked) — variant/document MBPM-6S-RAW-500G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 6 Suta (Premium Handpicked) — variant/document MBPM-6S-RAW-750G — missing_inventory_document
- Madhuban — Madhuban Phool Makhana – 6 Suta (Premium Handpicked) — variant/document MBPM-6S-RAW-1KG — missing_inventory_document

### Zero-stock records

- None.

### Invalid quantities

- None.

### Duplicate mappings

- None.

### SKU mapping discrepancies

- None.

### Unexpected inventory documents (not in either active catalog set)

- None.

## Physical stock status

Firestore quantities are database stock only. Physical warehouse quantities were not independently checked; physical stock verification remains not verified for every SKU. Do not assume database quantity equals stock on hand.

## Safe initialization recommendation

For missing records only, obtain a dated physical count and owner approval for each SKU. Use a create-only Firestore transaction keyed by the unchanged variant ID, require a valid non-negative integer count, and abort if the document already exists. Re-run a read-only preflight immediately before applying. Preserve every existing document and quantity. Do not seed defaults or initialize from catalog stock hints.

## Files

- production-inventory-audit-2026-12-06.csv: all 142 current workspace catalog SKUs plus deployment membership.
- production-inventory-live-deployment-2026-12-06.csv: active SKUs from the current Vercel Production source commit.