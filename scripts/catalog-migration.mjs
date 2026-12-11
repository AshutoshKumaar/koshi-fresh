import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve, relative, sep } from "node:path";
import { createRequire } from "node:module";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { canonicalJson, compareLiveToApproved, restoreApprovedReportForHash, sha256, verifyApproval } from "./catalog-migration-rules.mjs";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const moduleShim = { exports: {} };
const sourcePath = resolve("src/data/products.ts");
const source = await readFile(sourcePath, "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
new Function("module", "exports", "require", compiled)(moduleShim, moduleShim.exports, require);
const { PRODUCTS, APPROVED_STOREFRONT_SLUGS } = moduleShim.exports;
const sourceHash = createHash("sha256").update(source).digest("hex");
const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
const targetProject = process.env.CATALOG_MIGRATION_PROJECT_ID;
if (!projectId || !targetProject || projectId !== targetProject) throw new Error("Set FIREBASE_ADMIN_PROJECT_ID and CATALOG_MIGRATION_PROJECT_ID to the same explicitly selected Firebase project.");
const mode = process.argv.includes("--apply") ? "apply" : "dry-run";
const valueAfter = (flag) => { const index = process.argv.indexOf(flag); return index < 0 ? "" : process.argv[index + 1] ?? ""; };

if (!getApps().length) {
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!clientEmail || !privateKey) throw new Error("Firebase Admin credentials are not configured.");
  initializeApp({ credential: cert({ projectId, clientEmail, privateKey }), projectId });
}
const db = getFirestore();

function plain(value) { return canonicalJson(value); }
// Firestore rejects undefined anywhere in a document. Product source objects may
// contain optional fields with undefined values, so remove those before writes.
function stripUndefined(value) {
  if (Array.isArray(value)) return value.map(stripUndefined);
  if (value && typeof value === "object" && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) {
    return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined).map(([key, item]) => [key, stripUndefined(item)]));
  }
  return value;
}
function safeReportValue(value) {
  if (Array.isArray(value)) return value.map(safeReportValue);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, /customer|email|phone|address|payment|credential|secret|password|authorization|token|personal/i.test(key) ? "[REDACTED]" : safeReportValue(item)]));
  if (typeof value === "string") {
    try { const url = new URL(value); if (url.hostname === "firebasestorage.googleapis.com") { url.search = ""; return url.toString(); } } catch { /* Not a URL. */ }
  }
  return value;
}
function publication(product) { return APPROVED_STOREFRONT_SLUGS.has(product.slug) && product.storefrontVisible !== false && !product.legacyRedirectSlug && product.catalogStatus !== "review"; }
async function imageCheck(image, storageBucket) {
  if (typeof image !== "string" || !image.trim()) return { path: image ?? null, valid: false, exists: false, reason: "missing_path" };
  if (image.startsWith("/")) {
    if (image.startsWith("//")) return { path: image, valid: false, exists: false, reason: "protocol_relative_path" };
    let decodedImagePath;
    try { decodedImagePath = decodeURIComponent(image); }
    catch { return { path: image, valid: false, exists: false, reason: "invalid_url" }; }
    const local = resolve("public", decodedImagePath.replace(/^\/+/, ""));
    const rel = relative(resolve("public"), local);
    const safe = rel !== ".." && !rel.startsWith(`..${sep}`) && !resolve("public", rel).startsWith(`${resolve("public")}${sep}..${sep}`);
    return { path: image, valid: safe, exists: safe && existsSync(local), reason: !safe ? "path_escapes_public" : existsSync(local) ? null : "missing_public_file" };
  }
  try {
    const url = new URL(image);
    const decoded = decodeURIComponent(url.pathname);
    const match = decoded.match(/\/o\/(catalog\/[a-f0-9-]+\.(?:jpg|png|webp))$/i);
    const safe = url.protocol === "https:" && url.hostname === "firebasestorage.googleapis.com" && Boolean(match);
    const reportPath = safeReportValue(image);
    if (!safe) return { path: reportPath, valid: false, exists: false, reason: "unsupported_remote_image" };
    if (!storageBucket) return { path: reportPath, storagePath: match[1], valid: true, exists: null, reason: "storage_bucket_not_configured" };
    try {
      const [exists] = await storageBucket.file(match[1]).exists();
      return { path: reportPath, storagePath: match[1], valid: true, exists, reason: exists ? null : "missing_storage_object" };
    } catch { return { path: reportPath, storagePath: match[1], valid: true, exists: null, reason: "storage_object_check_failed" }; }
  } catch { return { path: safeReportValue(image), valid: false, exists: false, reason: "invalid_url" }; }
}
function changedFields(existing, proposed) {
  if (!existing) return [];
  const preserved = new Set(["createdAt", "updatedAt", "updatedBy", "migrationVersion", "migrationRunId"]);
  return [...new Set([...Object.keys(proposed), ...Object.keys(existing).filter((key) => !preserved.has(key))])]
    .filter((key) => key !== "updatedAt" && key !== "migrationVersion" && sha256(existing[key]) !== sha256(proposed[key]));
}

async function buildReport() {
  const [existingProducts, existingRegistry, inventory, settings, coupons] = await Promise.all([
    db.collection("catalogProducts").get(), db.collection("variantSkuRegistry").get(), db.collection("inventory").get(),
    db.collection("storeSettings").doc("catalog").get(), db.collection("coupons").get(),
  ]);
  const rawExistingProductBySlug = new Map(existingProducts.docs.map((doc) => [doc.id, plain(doc.data())]));
  const existingProductBySlug = new Map([...rawExistingProductBySlug].map(([slug, value]) => [slug, safeReportValue(value)]));
  const rawExistingRegistryBySku = new Map(existingRegistry.docs.map((doc) => [doc.id, plain(doc.data())]));
  const existingRegistryBySku = new Map([...rawExistingRegistryBySku].map(([sku, value]) => [sku, safeReportValue(value)]));
  const inventoryBySku = new Map(inventory.docs.map((doc) => [doc.id, plain(doc.data())]));
  const skuOwners = new Map();
  const conflicts = [];
  const storageBucketName = process.env.FIREBASE_STORAGE_BUCKET || process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  const storageBucket = storageBucketName ? getStorage().bucket(storageBucketName) : null;
  const products = await Promise.all(PRODUCTS.map(async (product) => {
    // A legacy route is a redirect record, not a second owner of its old variant IDs.
    // Match the admin rename behavior: keep the redirect document but migrate no variants.
    const migrationVariants = product.legacyRedirectSlug ? [] : product.variants;
    const proposed = { ...product, variants: migrationVariants, published: publication(product), migrationVersion: 1 };
    const rawExisting = rawExistingProductBySlug.get(product.slug) ?? null;
    const existing = existingProductBySlug.get(product.slug) ?? null;
    const differences = changedFields(rawExisting, proposed);
    if (existing && differences.length) conflicts.push({ id: `product:${product.slug}`, type: "existing_product_overwrite", slug: product.slug, changedFields: differences });
    const variants = migrationVariants.map((variant) => {
      skuOwners.set(variant.id, [...(skuOwners.get(variant.id) ?? []), product.slug]);
      const registry = existingRegistryBySku.get(variant.id) ?? null;
      const registrySha256 = rawExistingRegistryBySku.has(variant.id) ? sha256(rawExistingRegistryBySku.get(variant.id)) : null;
      const inventoryRecord = inventoryBySku.get(variant.id) ?? null;
      const registryExtraFields = registry ? Object.keys(registry).filter((key) => !["productSlug", "createdAt", "updatedAt", "migrationVersion", "migrationRunId"].includes(key)) : [];
      const registryChangedFields = [...(registry && registry.productSlug !== product.slug ? ["productSlug"] : []), ...registryExtraFields];
      if (registryChangedFields.length) conflicts.push({ id: `registry:${variant.id}`, type: "registry_conflict", sku: variant.id, expectedOwner: product.slug, actualOwner: registry.productSlug ?? null, changedFields: registryChangedFields });
      return {
        sku: variant.id, owningProductSlug: product.slug, weight: variant.weight, grams: variant.weightGrams,
        proposedPriceINR: variant.price ?? null, proposedMrpINR: variant.originalPrice ?? null,
        existingVariant: existing?.variants?.find((entry) => entry.id === variant.id) ? plain(existing.variants.find((entry) => entry.id === variant.id)) : null,
        inventory: { documentId: variant.id, skuField: inventoryRecord?.sku ?? null, exists: Boolean(inventoryRecord), skuMatchesDocumentId: !inventoryRecord || inventoryRecord.sku === undefined || inventoryRecord.sku === variant.id },
        registry: { documentId: variant.id, exists: Boolean(registry), owner: registry?.productSlug ?? null, existingSha256: registrySha256 },
      };
    });
    const images = await Promise.all((product.images ?? []).map((image) => imageCheck(image, storageBucket)));
    const legacyRedirect = product.legacyRedirectSlug ? { from: product.slug, to: product.legacyRedirectSlug } : null;
    return { slug: product.slug, name: product.name, brand: product.brand, published: publication(product), legacyRedirect, images, existing, existingSha256: rawExisting ? sha256(rawExisting) : null, proposed: safeReportValue(proposed), variants };
  }));
  for (const [sku, owners] of skuOwners) if (owners.length > 1) conflicts.push({ id: `duplicate:${sku}`, type: "duplicate_static_sku", sku, owners });
  for (const [sku, record] of existingRegistryBySku) if (!skuOwners.has(sku)) conflicts.push({ id: `orphan:${sku}`, type: "orphan_registry", sku, existingOwner: record.productSlug ?? null });
  for (const [slug] of existingProductBySlug) if (!PRODUCTS.some((product) => product.slug === slug)) conflicts.push({ id: `orphan_product:${slug}`, type: "orphan_catalog_document", slug });
  for (const product of products) for (const image of product.images) if (!image.valid || image.exists !== true) conflicts.push({ id: `image:${product.slug}:${sha256(image.path).slice(0, 12)}`, type: "invalid_or_missing_image", slug: product.slug, image: image.path, reason: image.reason });

  const orderCounts = new Map();
  let orderCount = 0;
  let orderItemCount = 0;
  let unmatchedSkuReferences = 0;
  let unmatchedSlugReferences = 0;
  let page = await db.collection("orders").orderBy("__name__").limit(500).get();
  while (!page.empty) {
    orderCount += page.size;
    for (const doc of page.docs) {
      const data = doc.data();
      const items = Array.isArray(data.items) ? data.items : Array.isArray(data.orderItems) ? data.orderItems : [];
      for (const item of items) {
        orderItemCount += 1;
        const sku = typeof item?.sku === "string" ? item.sku : typeof item?.variantId === "string" ? item.variantId : "";
        const slug = typeof item?.slug === "string" ? item.slug : typeof item?.productSlug === "string" ? item.productSlug : "";
        const risk = sku && !skuOwners.has(sku) ? "sku_not_in_static_catalog" : slug && !products.some((product) => product.slug === slug || product.legacyRedirect?.from === slug) ? "slug_not_in_static_catalog" : "compatible_snapshot_fields_preserved";
        if (risk === "sku_not_in_static_catalog") unmatchedSkuReferences += 1;
        if (risk === "slug_not_in_static_catalog") unmatchedSlugReferences += 1;
        if (risk !== "compatible_snapshot_fields_preserved") orderCounts.set(`${risk}:${sku || slug}`, (orderCounts.get(`${risk}:${sku || slug}`) ?? 0) + 1);
      }
    }
    if (page.size < 500) break;
    page = await db.collection("orders").orderBy("__name__").startAfter(page.docs[page.docs.length - 1]).limit(500).get();
  }
  const orderCompatibility = { ordersScanned: orderCount, itemSnapshotsScanned: orderItemCount, unmatchedSkuReferences, unmatchedSlugReferences, risks: [...orderCounts].map(([key, count]) => ({ key, itemCount: count })).sort((a, b) => a.key.localeCompare(b.key)), historicalDocumentsWritePolicy: "Never read for writes; migration does not update or delete orders." };
  for (const risk of orderCompatibility.risks) conflicts.push({ id: `order:${sha256(risk.key).slice(0, 16)}`, type: "historical_order_mapping_risk", ...risk });
  const couponSummaries = coupons.docs.map((doc) => {
    const data = doc.data();
    return { documentId: doc.id, code: typeof data.code === "string" ? data.code : doc.id, active: data.active === true, discountType: data.discountType ?? null, discountValue: Number.isFinite(data.discountValue) ? data.discountValue : null, maximumDiscount: Number.isFinite(data.maximumDiscount) ? data.maximumDiscount : null, minimumCartValue: Number.isFinite(data.minimumCartValue) ? data.minimumCartValue : null, startsAt: plain(data.startsAt), expiresAt: plain(data.expiresAt), redemptionCount: Number.isSafeInteger(data.redemptionCount) ? data.redemptionCount : null, totalRedemptionLimit: data.totalRedemptionLimit ?? null, perCustomerLimit: data.perCustomerLimit ?? null, hasCustomerData: false };
  }).sort((a, b) => a.documentId.localeCompare(b.documentId));
  const registry = [...new Set([...existingRegistryBySku.keys(), ...skuOwners.keys()])].sort().map((sku) => ({ sku, productSlug: skuOwners.get(sku)?.[0] ?? null, existing: existingRegistryBySku.get(sku) ?? null, existingSha256: rawExistingRegistryBySku.has(sku) ? sha256(rawExistingRegistryBySku.get(sku)) : null }));
  conflicts.sort((a, b) => a.id.localeCompare(b.id));
  const manifest = { products: products.map(({ slug, published, legacyRedirect, variants }) => ({ slug, published, legacyRedirect, variants: variants.map(({ sku, owningProductSlug, weight, grams, proposedPriceINR, proposedMrpINR, existingVariant, inventory, registry }) => ({ sku, owningProductSlug, weight, grams, proposedPriceINR, proposedMrpINR, existingPriceINR: existingVariant?.price ?? null, existingMrpINR: existingVariant?.originalPrice ?? null, inventory, registry })) })) };
  const rawCatalogSettings = plain(settings.data() ?? null);
  const catalogSettings = safeReportValue(rawCatalogSettings);
  const catalogSettingsCore = rawCatalogSettings ? { ...rawCatalogSettings } : null;
  for (const key of ["mode", "migrationVersion", "catalogSha256", "migrationReportSha256", "enabledAt", "enabledBy"]) delete catalogSettingsCore?.[key];
  const report = {
    format: "koshi-catalog-migration-audit/v2", mode: "dry-run", projectId, catalogSha256: sourceHash,
    counts: { staticProducts: PRODUCTS.length, publishedProducts: products.filter((p) => p.published).length, variants: products.reduce((sum, p) => sum + p.variants.length, 0), existingCatalogProducts: existingProducts.size, existingSkuRegistry: existingRegistry.size, inventoryDocuments: inventory.size, existingCoupons: coupons.size },
    managedCatalogMode: settings.get("mode") ?? "bootstrap", catalogSettings, catalogSettingsSha256: rawCatalogSettings ? sha256(rawCatalogSettings) : null, catalogSettingsCoreSha256: catalogSettingsCore ? sha256(catalogSettingsCore) : null, catalogDocuments: [...existingProductBySlug].map(([slug, existing]) => ({ slug, existing, existingSha256: sha256(rawExistingProductBySlug.get(slug)) })), products, registry, coupons: couponSummaries, orderCompatibility, conflicts,
    manifest, manifestSha256: sha256(manifest),
    safety: { inventoryReadOnly: true, ordersReadOnly: true, customerPersonalDataIncluded: false, paymentCredentialsIncluded: false },
  };
  return report;
}

const report = await buildReport();
const reportBytes = `${JSON.stringify(report, null, 2)}\n`;
const reportSha256 = sha256(reportBytes);
if (mode === "dry-run") {
  const reportFile = resolve(valueAfter("--report") || "reports/catalog-migration-dry-run.json");
  await writeFile(reportFile, reportBytes);
  console.log(JSON.stringify({ projectId, catalogSha256: sourceHash, reportSha256, manifestSha256: report.manifestSha256, reportFile, counts: report.counts, conflictCount: report.conflicts.length }, null, 2));
  process.exitCode = report.conflicts.length ? 2 : 0;
} else {
  const planFile = valueAfter("--approved-plan");
  const approvedReportFile = valueAfter("--approved-report");
  if (!planFile || !approvedReportFile) throw new Error("Apply requires --approved-plan and the independently reviewed --approved-report.");
  const approvedReportBytes = await readFile(resolve(approvedReportFile));
  const approvedReportSha256 = sha256(approvedReportBytes);
  const approvedReport = JSON.parse(approvedReportBytes.toString("utf8"));
  const plan = JSON.parse(await readFile(resolve(planFile), "utf8"));
  if (approvedReport.mode !== "dry-run" || approvedReport.format !== "koshi-catalog-migration-audit/v2") throw new Error("Approved report has an unsupported format or mode.");
  verifyApproval({ plan, projectId, catalogSha256: sourceHash, report: approvedReport, reportSha256: approvedReportSha256, manifestSha256: approvedReport.manifestSha256 });
  const migrationId = approvedReportSha256;
  const drift = compareLiveToApproved({ liveReport: report, approvedReport, migrationId });
  if (drift.length) throw new Error(`Production data drift detected since report approval: ${drift.slice(0, 30).join(", ")}`);
  const reconstructedReport = restoreApprovedReportForHash({ liveReport: report, approvedReport, migrationId });
  const reconstructedReportSha256 = sha256(`${JSON.stringify(reconstructedReport, null, 2)}\n`);
  if (reconstructedReportSha256 !== approvedReportSha256) throw new Error("Recomputed dry-run report SHA-256 does not match the approved report.");
  const resolutionById = new Map(plan.conflictResolutions.map((resolution) => [resolution.conflictId, resolution]));
  for (const conflict of report.conflicts) {
    const resolution = resolutionById.get(conflict.id);
    const allowed = conflict.type === "existing_product_overwrite" ? ["overwrite_product", "keep_existing"]
      : conflict.type === "registry_conflict" ? ["replace_registry", "keep_registry"]
      : conflict.type === "orphan_registry" ? ["keep_orphan"]
        : conflict.type === "orphan_catalog_document" ? ["preserve_orphan"]
          : conflict.type === "historical_order_mapping_risk" ? ["accept_historical_risk"] : [];
    if (!resolution || !allowed.includes(resolution.action)) throw new Error(`Conflict ${conflict.id} has no explicit supported resolution.`);
  }
  const productsBySlug = new Map(approvedReport.products.map((product) => [product.slug, product]));
  const resolved = async (kind, id, defaultAction) => resolutionById.get(`${kind}:${id}`)?.action ?? defaultAction;
  for (const product of approvedReport.products) {
    const keepExistingProduct = await resolved("product", product.slug, "overwrite_product") === "keep_existing";
    if (keepExistingProduct) continue;
    const ref = db.collection("catalogProducts").doc(product.slug);
    const current = await ref.get();
    const row = productsBySlug.get(product.slug);
    const sourceProduct = PRODUCTS.find((candidate) => candidate.slug === product.slug);
    if (!sourceProduct) throw new Error(`Static source product ${product.slug} disappeared during apply.`);
    const migrationData = { ...stripUndefined({ ...sourceProduct, ...(sourceProduct.legacyRedirectSlug ? { variants: [] } : {}), published: publication(sourceProduct) }), migrationVersion: 2, migrationRunId: migrationId, ...(current.exists && current.get("createdAt") ? { createdAt: current.get("createdAt") } : { createdAt: FieldValue.serverTimestamp() }), ...(current.exists && current.get("updatedBy") ? { updatedBy: current.get("updatedBy") } : {}), updatedAt: FieldValue.serverTimestamp() };
    await db.runTransaction(async (transaction) => {
      const latest = await transaction.get(ref);
      const allowedPartial = latest.get("migrationRunId") === migrationId;
      if (latest.exists && !allowedPartial && sha256(plain(latest.data())) !== row.existingSha256) throw new Error(`Catalog document ${product.slug} changed during apply.`);
      transaction.set(ref, migrationData, { merge: false });
    });
    for (const variant of row.variants) {
      const registryAction = resolutionById.get(`registry:${variant.sku}`)?.action;
      if (keepExistingProduct) continue;
      if (registryAction === "keep_registry") continue;
      const regRef = db.collection("variantSkuRegistry").doc(variant.sku);
      await db.runTransaction(async (transaction) => {
        const latest = await transaction.get(regRef);
        const registryRow = approvedReport.registry.find((entry) => entry.sku === variant.sku);
        if (latest.exists && latest.get("migrationRunId") !== migrationId && sha256(plain(latest.data())) !== registryRow?.existingSha256) throw new Error(`SKU registry ${variant.sku} changed during apply.`);
        transaction.set(regRef, { productSlug: product.slug, migrationVersion: 2, migrationRunId: migrationId, ...(latest.exists ? { createdAt: latest.get("createdAt"), ...(latest.get("updatedAt") ? { updatedAt: latest.get("updatedAt") } : {}) } : { createdAt: FieldValue.serverTimestamp() }), ...(!latest.exists || !latest.get("updatedAt") ? { updatedAt: FieldValue.serverTimestamp() } : {}) }, { merge: false });
      });
    }
  }
  const settingsRef = db.collection("storeSettings").doc("catalog");
  await db.runTransaction(async (transaction) => {
    const current = await transaction.get(settingsRef);
    const currentRun = current.get("migrationReportSha256");
    if (currentRun !== migrationId && ![undefined, null, "bootstrap"].includes(current.get("mode"))) throw new Error("Catalog mode changed during migration; refusing to enable the managed catalog.");
    transaction.set(settingsRef, { mode: "firestore", migrationVersion: 2, catalogSha256: sourceHash, migrationReportSha256: migrationId, enabledAt: currentRun === migrationId ? current.get("enabledAt") : FieldValue.serverTimestamp(), enabledBy: plan.approvedBy }, { merge: true });
  });
  console.log(`Catalog migration completed for ${projectId}; inventory and historical orders were not modified.`);
}
