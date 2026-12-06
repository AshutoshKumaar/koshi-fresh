import nextEnv from "@next/env";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import fs from "node:fs/promises";
import path from "node:path";
import ts from "typescript";

// Read-only utility. It never writes to Firestore.
nextEnv.loadEnvConfig(process.cwd());

const brands = ["Koshi Fresh", "Madhur Phool Makhana", "Krishna Phool Makhana", "Madhuban Phool Makhana"];
const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
const clientProjectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
if (!projectId || !clientEmail || !privateKey) throw new Error("Firebase Admin environment is incomplete.");
if (clientProjectId && clientProjectId !== projectId) throw new Error("Firebase client and Admin project IDs do not match; refusing to audit an ambiguous project.");

const source = await fs.readFile(path.join(process.cwd(), "src/data/products.ts"), "utf8");
const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
const productModule = { exports: {} };
new Function("require", "module", "exports", compiled)(() => { throw new Error("Unexpected product-data runtime import."); }, productModule, productModule.exports);
const products = productModule.exports.PRODUCTS;

const active = [];
for (const brand of brands) {
  for (const product of products.filter((entry) => entry.brand === brand && entry.storefrontVisible !== false && !entry.legacyRedirectSlug && entry.catalogStatus !== "review")) {
    for (const variant of product.variants.filter((entry) => entry.inStock && Number.isFinite(entry.price))) {
      active.push({ brand, product: product.name, slug: product.slug, variantId: variant.id, inventorySku: variant.id });
    }
  }
}
const skuUse = new Map();
for (const row of active) skuUse.set(row.inventorySku, [...(skuUse.get(row.inventorySku) ?? []), row]);

const app = initializeApp({ credential: cert({ projectId, clientEmail, privateKey }), projectId }, "koshi-inventory-reconciliation-readonly");
const db = getFirestore(app);
const refs = active.map((row) => db.collection("inventory").doc(row.inventorySku));
const snapshots = refs.length ? await db.getAll(...refs) : [];
const detailRows = active.map((row, index) => {
  const snapshot = snapshots[index];
  const exists = snapshot.exists;
  const rawQuantity = exists ? snapshot.get("quantity") : "";
  const validQuantity = Number.isSafeInteger(rawQuantity) && rawQuantity >= 0;
  const storedSku = exists ? snapshot.get("sku") : "";
  const duplicate = (skuUse.get(row.inventorySku)?.length ?? 0) > 1;
  const mappingStatus = duplicate ? "duplicate_variant_id"
    : !exists ? "missing_inventory_document"
      : storedSku === undefined || storedSku === null || storedSku === "" ? "stored_sku_field_missing"
        : storedSku !== row.inventorySku ? "stored_sku_mismatch"
          : "ok";
  return {
    ...row,
    inventoryDocumentExists: exists ? "yes" : "no",
    existingQuantity: validQuantity ? String(rawQuantity) : exists ? `INVALID:${String(rawQuantity)}` : "",
    availability: !exists ? "unknown_missing_record" : !validQuantity ? "invalid_quantity" : rawQuantity === 0 ? "out_of_stock" : "in_stock",
    missingRecordStatus: exists ? "present" : "missing",
    storedSku: exists ? String(storedSku ?? "") : "",
    mappingStatus,
  };
});

const escapeCsv = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
const csv = (rows, columns) => [columns.map(escapeCsv).join(","), ...rows.map((row) => columns.map((column) => escapeCsv(row[column])).join(","))].join("\r\n") + "\r\n";
const outputDir = path.join(process.cwd(), "reports");
await fs.mkdir(outputDir, { recursive: true });
const reportColumns = ["brand", "product", "slug", "variantId", "inventorySku", "inventoryDocumentExists", "existingQuantity", "availability", "missingRecordStatus", "storedSku", "mappingStatus"];
await fs.writeFile(path.join(outputDir, "inventory-reconciliation-configured-project.csv"), `\uFEFF${csv(detailRows, reportColumns)}`, "utf8");

const productionTemplate = active.map((row) => ({
  ...row,
  productionInventoryDocumentExists: "",
  productionExistingQuantity: "",
  physicalCountQuantity: "",
  confirmedBy: "",
  confirmedAt: "",
  notes: "",
}));
await fs.writeFile(path.join(outputDir, "production-inventory-physical-count-template.csv"), `\uFEFF${csv(productionTemplate, [
  "brand", "product", "slug", "variantId", "inventorySku", "productionInventoryDocumentExists", "productionExistingQuantity", "physicalCountQuantity", "confirmedBy", "confirmedAt", "notes",
])}`, "utf8");

const summary = brands.map((brand) => {
  const rows = detailRows.filter((row) => row.brand === brand);
  const existing = rows.filter((row) => row.inventoryDocumentExists === "yes");
  const missing = rows.filter((row) => row.inventoryDocumentExists === "no");
  const invalid = rows.filter((row) => row.availability === "invalid_quantity");
  const mappingErrors = rows.filter((row) => !["ok", "stored_sku_field_missing", "missing_inventory_document"].includes(row.mappingStatus));
  return { brand, active: rows.length, existing: existing.length, missing: missing.length, invalid: invalid.length, mappingErrors: mappingErrors.length };
});
const duplicateRows = detailRows.filter((row) => row.mappingStatus === "duplicate_variant_id");
const allErrors = detailRows.filter((row) => row.mappingStatus === "stored_sku_mismatch" || row.mappingStatus === "duplicate_variant_id");
const report = [
  "# Inventory reconciliation — configured Firebase project",
  "",
  `- Firebase project ID from local \.env.local: **${projectId}**` + (clientProjectId ? " (client and Admin IDs match)" : " (client project ID not set)"),
  "- **This is not confirmed as the production deployment project.** No staging/production env file, linked Vercel project, or Vercel CLI was available in the workspace.",
  "- Read-only inventory query; no Firestore writes performed.",
  `- Active catalog SKUs checked: **${active.length}**; unique inventory SKU values: **${skuUse.size}**; duplicate variant-ID rows: **${duplicateRows.length}**.`,
  "- Inventory mapping rule in checkout: `inventorySku = variant.id`; there is no separate inventory SKU property on `ProductVariant`.",
  "",
  "| Brand | Active SKU rows | Existing docs | Missing docs | Invalid quantities | Mapping errors |",
  "|---|---:|---:|---:|---:|---:|",
  ...summary.map((row) => `| ${row.brand} | ${row.active} | ${row.existing} | ${row.missing} | ${row.invalid} | ${row.mappingErrors} |`),
  "",
  `- Existing stock quantities that are valid and present: **${detailRows.filter((row) => row.existingQuantity && !row.existingQuantity.startsWith("INVALID:")).length}** records; quantities are preserved in the configured-project CSV.`,
  `- Production inventory status and physical stock are **unverified for all ${active.length} active SKU rows**; the production template is blank by design. Do not copy test-project quantities into production.`,
  `- Stored SKU mismatches: **${detailRows.filter((row) => row.mappingStatus === "stored_sku_mismatch").length}**. Missing stored SKU fields: **${detailRows.filter((row) => row.mappingStatus === "stored_sku_field_missing").length}**.`,
  "",
  "## Files",
  "",
  "- `inventory-reconciliation-configured-project.csv`: row-level view of the locally configured Firebase project's current documents and quantities.",
  "- `production-inventory-physical-count-template.csv`: blank production verification fields for every currently active catalog SKU. Fill from production Firestore and a physical stock count; existing production quantities must be recorded and preserved.",
  "- `scripts/initialize-inventory.mjs`: create-only initializer; it is not run by this report generator and must not be run until the owner approves the production operation.",
  "",
].join("\n");
await fs.writeFile(path.join(outputDir, "inventory-reconciliation-configured-project.md"), report, "utf8");
await app.delete();
console.log(`Read-only report created for configured project ${projectId}: ${active.length} active rows, ${skuUse.size} unique inventory keys, ${detailRows.filter((row) => row.inventoryDocumentExists === "no").length} missing documents, ${allErrors.length} SKU mapping errors. No writes performed.`);
