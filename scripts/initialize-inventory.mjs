import nextEnv from "@next/env";
import { cert, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import fs from "node:fs/promises";
import path from "node:path";
import ts from "typescript";

// Safety: this utility never writes unless every explicit approval guard is satisfied.
nextEnv.loadEnvConfig(process.cwd());

function arg(name) {
  const prefix = `--${name}=`;
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length) ?? "";
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { field += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += char;
  }
  if (quoted) throw new Error("Input CSV contains an unterminated quoted field.");
  if (field.length || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
  if (rows.length < 2) throw new Error("Input CSV has no stock rows.");
  const headers = rows.shift().map((value) => value.trim());
  if (new Set(headers).size !== headers.length) throw new Error("Input CSV contains duplicate headers.");
  return rows.filter((values) => values.some((value) => value.trim() !== "")).map((values) => Object.fromEntries(headers.map((header, index) => [header, (values[index] ?? "").trim()])));
}

const inputPath = arg("input");
const cliProjectId = arg("production-project");
const approved = process.env.INVENTORY_INITIALIZATION_APPROVED === "true";
const productionTarget = process.env.INVENTORY_TARGET_ENV === "production";
const expectedProjectId = process.env.INVENTORY_EXPECTED_PROJECT_ID;
const apply = process.argv.includes("--apply");
const confirmProduction = process.argv.includes("--confirm-production-inventory-write");
if (!inputPath || !apply || !confirmProduction || !approved || !productionTarget || !expectedProjectId || !cliProjectId || cliProjectId !== expectedProjectId) {
  console.error("Refusing to write. Required: --input=<completed production CSV> --apply --confirm-production-inventory-write, INVENTORY_TARGET_ENV=production, INVENTORY_INITIALIZATION_APPROVED=true, and a matching INVENTORY_EXPECTED_PROJECT_ID / --production-project=<id>.");
  process.exit(2);
}

const firebaseProjectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
const clientProjectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
if (!firebaseProjectId || firebaseProjectId !== expectedProjectId || (clientProjectId && clientProjectId !== firebaseProjectId)) {
  throw new Error("Firebase project ID does not match the explicitly approved production project.");
}
if (/(^|[-_])(test|staging|dev|development)([-_]|$)/i.test(firebaseProjectId)) {
  throw new Error("The configured Firebase project ID appears to be non-production; refusing the production inventory initializer.");
}
if (!clientEmail || !privateKey) throw new Error("Firebase Admin environment is incomplete.");

const source = await fs.readFile(path.join(process.cwd(), "src/data/products.ts"), "utf8");
const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
const productModule = { exports: {} };
new Function("require", "module", "exports", compiled)(() => { throw new Error("Unexpected product-data runtime import."); }, productModule, productModule.exports);
const brands = new Set(["Koshi Fresh", "Madhur Phool Makhana", "Krishna Phool Makhana", "Madhuban Phool Makhana"]);
const catalogRows = [];
for (const product of productModule.exports.PRODUCTS.filter((entry) => brands.has(entry.brand) && entry.storefrontVisible !== false && !entry.legacyRedirectSlug && entry.catalogStatus !== "review")) {
  for (const variant of product.variants.filter((entry) => entry.inStock && Number.isFinite(entry.price))) {
    catalogRows.push({ brand: product.brand, product: product.name, slug: product.slug, variantId: variant.id, inventorySku: variant.id });
  }
}
const expected = new Map(catalogRows.map((row) => [row.inventorySku, row]));
if (expected.size !== catalogRows.length) throw new Error("Active catalog contains duplicate inventory SKU/variant IDs; resolve the mapping before initialization.");

const rows = parseCsv(await fs.readFile(inputPath, "utf8"));
const inputBySku = new Map();
for (const row of rows) {
  const sku = row.inventorySku;
  const catalogRow = expected.get(sku);
  if (!catalogRow) throw new Error(`Input contains an SKU that is not an active catalog SKU: ${sku || "(blank)"}.`);
  if (inputBySku.has(sku)) throw new Error(`Input contains a duplicate inventory SKU: ${sku}.`);
  for (const key of ["brand", "product", "slug", "variantId"]) {
    if (row[key] !== catalogRow[key]) throw new Error(`Catalog mapping changed for ${sku}; field ${key} does not match. Regenerate and review the report.`);
  }
  if (row.inventorySku !== row.variantId) throw new Error(`Variant/inventory SKU mismatch for ${sku}.`);
  const existsFlag = row.productionInventoryDocumentExists.toLowerCase();
  if (existsFlag !== "yes" && existsFlag !== "no") throw new Error(`Set productionInventoryDocumentExists to yes or no for ${sku}.`);
  if (existsFlag === "yes") {
    if (!/^\d+$/.test(row.productionExistingQuantity) || !/^\d+$/.test(row.physicalCountQuantity)) throw new Error(`Existing SKU ${sku} needs both the recorded production quantity and a physical count.`);
    if (Number(row.productionExistingQuantity) !== Number(row.physicalCountQuantity)) throw new Error(`Existing SKU ${sku} physical count differs from recorded stock. Resolve this manually; this create-only script never adjusts existing stock.`);
  } else {
    if (row.productionExistingQuantity !== "") throw new Error(`Missing SKU ${sku} must have a blank productionExistingQuantity.`);
    if (!/^\d+$/.test(row.physicalCountQuantity) || !Number.isSafeInteger(Number(row.physicalCountQuantity))) throw new Error(`Missing SKU ${sku} needs an owner-confirmed nonnegative integer physicalCountQuantity.`);
    if (!row.confirmedBy || !row.confirmedAt || Number.isNaN(Date.parse(row.confirmedAt))) throw new Error(`Missing SKU ${sku} needs confirmedBy and an ISO-compatible confirmedAt value.`);
  }
  inputBySku.set(sku, row);
}
if (inputBySku.size !== expected.size) {
  const missing = [...expected.keys()].filter((sku) => !inputBySku.has(sku));
  throw new Error(`Input must contain every active SKU exactly once. Missing rows: ${missing.join(", ")}`);
}

const app = initializeApp({ credential: cert({ projectId: firebaseProjectId, clientEmail, privateKey }), projectId: firebaseProjectId }, "koshi-approved-inventory-initialization");
const db = getFirestore(app);
const refs = [...expected.keys()].map((sku) => db.collection("inventory").doc(sku));
const snapshots = refs.length ? await db.getAll(...refs) : [];
const creates = [];
const mismatches = [];
for (let index = 0; index < refs.length; index += 1) {
  const sku = refs[index].id;
  const inputRow = inputBySku.get(sku);
  const snapshot = snapshots[index];
  if (inputRow.productionInventoryDocumentExists === "yes") {
    if (!snapshot.exists || snapshot.get("quantity") !== Number(inputRow.productionExistingQuantity)) mismatches.push(sku);
    else if (snapshot.get("sku") && snapshot.get("sku") !== sku) mismatches.push(`${sku} (stored SKU mismatch)`);
  } else if (!snapshot.exists) creates.push({ ref: refs[index], sku, quantity: Number(inputRow.physicalCountQuantity), inputRow });
  // If a document exists despite the CSV saying "no", preserve it unchanged.
}
if (mismatches.length) {
  await app.delete();
  throw new Error(`Production inventory changed or mapping mismatched since the CSV was prepared; no writes performed. Review: ${mismatches.join(", ")}`);
}

let created = 0;
let alreadyPresent = 0;
for (const item of creates) {
  try {
    const didCreate = await db.runTransaction(async (transaction) => {
      const current = await transaction.get(item.ref);
      if (current.exists) return false;
      transaction.create(item.ref, {
        sku: item.sku,
        quantity: item.quantity,
        initialQuantity: item.quantity,
        source: "owner_confirmed_physical_count",
        confirmedBy: item.inputRow.confirmedBy,
        confirmedAt: new Date(item.inputRow.confirmedAt),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return true;
    });
    if (didCreate) created += 1;
    else alreadyPresent += 1;
  } catch (error) {
    if (error.code === 6 || error.code === "already-exists") alreadyPresent += 1;
    else {
      await app.delete();
      throw error;
    }
  }
}
await app.delete();
console.log(`Approved create-only inventory initialization complete for project ${firebaseProjectId}: ${created} created, ${alreadyPresent} already present, existing quantities never updated.`);
