import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const moduleShim = { exports: {} };
const sourcePath = resolve("src/data/products.ts");
const source = await readFile(sourcePath, "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
new Function("module", "exports", "require", compiled)(moduleShim, moduleShim.exports, require);
const { PRODUCTS, APPROVED_STOREFRONT_SLUGS } = moduleShim.exports;
const variants = PRODUCTS.flatMap((product) => product.variants.map((variant) => ({ sku: variant.id, productSlug: product.slug, productName: product.name, brand: product.brand, weight: variant.weight, grams: variant.weightGrams, price: variant.price ?? null, mrp: variant.originalPrice ?? null, published: APPROVED_STOREFRONT_SLUGS.has(product.slug) && product.storefrontVisible !== false && !product.legacyRedirectSlug && product.catalogStatus !== "review" })));
const skuOwners = new Map();
for (const variant of variants) skuOwners.set(variant.sku, [...(skuOwners.get(variant.sku) ?? []), variant.productSlug]);
const duplicateSkus = [...skuOwners].filter(([, owners]) => owners.length > 1);
const sourceHash = createHash("sha256").update(source).digest("hex");
const targetProject = process.env.CATALOG_MIGRATION_PROJECT_ID;
const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
if (!projectId || !targetProject || projectId !== targetProject) throw new Error("Set FIREBASE_ADMIN_PROJECT_ID and CATALOG_MIGRATION_PROJECT_ID to the same explicitly selected Firebase project.");
const mode = process.argv.includes("--apply") ? "apply" : "dry-run";
const confirmIndex = process.argv.indexOf("--confirm-project");
const confirmedProject = confirmIndex >= 0 ? process.argv[confirmIndex + 1] : "";
const planIndex = process.argv.indexOf("--approved-plan");
const planPath = planIndex >= 0 ? process.argv[planIndex + 1] : "";
if (mode === "apply") {
  if (!confirmedProject || confirmedProject !== projectId || !planPath) throw new Error("Apply requires --confirm-project <project-id> and --approved-plan <reviewed-plan.json>.");
  const plan = JSON.parse(await readFile(resolve(planPath), "utf8"));
  if (plan.approved !== true || plan.projectId !== projectId || plan.catalogSha256 !== sourceHash) throw new Error("Approved plan must confirm this exact project and catalog source hash.");
  if (plan.inventoryMappingsReviewed !== true || plan.priceAndMrpReviewed !== true || plan.orderCompatibilityReviewed !== true) throw new Error("The reviewed migration plan must explicitly approve inventory mappings, prices/MRPs, and historical order compatibility.");
}

const apps = getApps();
if (!apps.length) {
  const project = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!clientEmail || !privateKey) throw new Error("Firebase Admin credentials are not configured.");
  initializeApp({ credential: cert({ projectId: project, clientEmail, privateKey }), projectId: project });
}
const db = getFirestore();
const [existingProducts, existingRegistry, existingInventory, settings, existingCoupons] = await Promise.all([
  db.collection("catalogProducts").get(), db.collection("variantSkuRegistry").get(), db.collection("inventory").get(),
  db.collection("storeSettings").doc("catalog").get(), db.collection("coupons").get(),
]);
const conflicts = [];
for (const duplicate of duplicateSkus) conflicts.push({ type: "duplicate_static_sku", sku: duplicate[0], slugs: duplicate[1] });
for (const doc of existingRegistry.docs) {
  const expected = skuOwners.get(doc.id);
  if (!expected) conflicts.push({ type: "orphan_registry", sku: doc.id, productSlug: doc.get("productSlug") });
  else if (doc.get("productSlug") !== expected[0]) conflicts.push({ type: "registry_owner_mismatch", sku: doc.id, expected: expected[0], actual: doc.get("productSlug") });
}
const invalidProducts = PRODUCTS.filter((product) => !product.slug || !product.name || !product.images?.length || !Array.isArray(product.variants)).map((product) => product.slug);
for (const slug of invalidProducts) conflicts.push({ type: "invalid_product", slug });

const report = {
  mode, projectId, generatedAt: new Date().toISOString(), catalogSha256: sourceHash,
  productCount: PRODUCTS.length, publishedProducts: PRODUCTS.filter((product) => APPROVED_STOREFRONT_SLUGS.has(product.slug)).length,
  variantCount: variants.length, uniqueSkuCount: skuOwners.size, duplicateSkus,
  existingCatalogProductCount: existingProducts.size, existingRegistryCount: existingRegistry.size,
  existingInventoryCount: existingInventory.size, existingCouponCount: existingCoupons.size,
  managedCatalogMode: settings.get("mode") ?? "bootstrap", missingInventorySkus: variants.filter((variant) => !existingInventory.docs.some((doc) => doc.id === variant.sku)).map((variant) => variant.sku),
  conflicts,
  inventoryWritePolicy: "This migration never creates, updates, or deletes inventory documents.",
  orderWritePolicy: "This migration never reads or writes historical order documents.",
};
if (mode === "apply" && settings.get("mode") === "firestore") {
  throw new Error("Managed catalog mode is already active. This bootstrap migration will not overwrite catalog edits; use the product admin instead.");
}
if (mode === "dry-run") {
  const reportFile = resolve("reports/catalog-migration-dry-run.json");
  await writeFile(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ ...report, reportFile }, null, 2));
  process.exitCode = conflicts.length ? 2 : 0;
} else {
  if (conflicts.length) throw new Error(`Migration blocked by ${conflicts.length} conflict(s). Run dry-run and reconcile first.`);
  const now = FieldValue.serverTimestamp();
  let batch = db.batch();
  let operations = 0;
  const flush = async () => { if (operations) await batch.commit(); batch = db.batch(); operations = 0; };
  for (const product of PRODUCTS) {
      if (operations >= 400) await flush();
      const productExists = existingProducts.docs.some((doc) => doc.id === product.slug);
      const published = APPROVED_STOREFRONT_SLUGS.has(product.slug) && product.storefrontVisible !== false && !product.legacyRedirectSlug && product.catalogStatus !== "review";
      batch.set(db.collection("catalogProducts").doc(product.slug), { ...product, published, ...(productExists ? {} : { createdAt: now }), updatedAt: now, migrationVersion: 1 }, { merge: true });
      operations += 1;
      for (const variant of product.variants) {
        if (operations >= 400) await flush();
        const ref = db.collection("variantSkuRegistry").doc(variant.id);
        const registryExists = existingRegistry.docs.some((doc) => doc.id === variant.id);
        batch.set(ref, { productSlug: product.slug, ...(registryExists ? {} : { createdAt: now }) }, { merge: true });
        operations += 1;
      }
  }
  await flush();
  await db.collection("storeSettings").doc("catalog").set({ mode: "firestore", migrationVersion: 1, catalogSha256: sourceHash, enabledAt: FieldValue.serverTimestamp(), enabledBy: plan.approvedBy }, { merge: true });
  console.log(`Catalog backfill complete for ${projectId}. Inventory and orders were not modified.`);
}
