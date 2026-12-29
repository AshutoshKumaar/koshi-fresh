import "server-only";
import { unstable_cache, revalidateTag } from "next/cache";
import { getStaticCatalogProducts as getBootstrapCatalogProducts, isStaticProductPublished } from "@/lib/static-catalog";
import { getAdminDb } from "@/lib/firebase-admin";
import { readWithDeadline } from "@/lib/firestore-read-timeout.mjs";
import type { Product } from "@/types/shop";
import { DEFAULT_STORE_SETTINGS, normalizePublicStoreSettings, type PublicStoreSettings } from "@/lib/store-settings";

export type CatalogSnapshot = { products: Product[]; managed: boolean };

const CATALOG_CACHE_TAG = "koshi-fresh-catalog";
const STORE_SETTINGS_CACHE_TAG = "koshi-fresh-public-store-settings";
const CATALOG_READ_TIMEOUT_MS = 900;
const CATALOG_FAILURE_COOLDOWN_MS = 15_000;

let catalogReadInFlight: Promise<CatalogSnapshot> | null = null;
let catalogFallbackUntil = 0;
let publicSettingsReadInFlight: Promise<PublicStoreSettings> | null = null;
let publicSettingsFallbackUntil = 0;

function bootstrapProducts(): Product[] { return getBootstrapCatalogProducts(); }

export function isProductPublished(product: Product) {
  return isStaticProductPublished(product);
}

// Unlike React request memoization, unstable_cache persists this database snapshot
// across separate Vercel requests and function instances.
async function readCatalogSnapshotBounded(): Promise<CatalogSnapshot> {
  if (catalogFallbackUntil > Date.now()) return { products: bootstrapProducts(), managed: false };
  if (catalogReadInFlight) return catalogReadInFlight;

  const load = (async (): Promise<CatalogSnapshot> => {
  let db;
  try {
    db = getAdminDb();
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Firebase Admin is not configured")) return { products: bootstrapProducts(), managed: false };
    throw error;
  }

  const stateResult = await readWithDeadline(() => db.collection("storeSettings").doc("catalog").get(), CATALOG_READ_TIMEOUT_MS);
  if (stateResult.kind === "timeout") throw new Error("Firestore catalog mode read timed out.");
  if (stateResult.kind === "error") throw stateResult.error;
  if (stateResult.value.get("mode") !== "firestore") {
    catalogFallbackUntil = Date.now() + CATALOG_FAILURE_COOLDOWN_MS;
    return { products: bootstrapProducts(), managed: false };
  }

  const snapshotResult = await readWithDeadline(() => db.collection("catalogProducts").get(), CATALOG_READ_TIMEOUT_MS);
  if (snapshotResult.kind === "timeout") throw new Error("Firestore product catalog read timed out.");
  if (snapshotResult.kind === "error") throw snapshotResult.error;
  const snapshot = snapshotResult.value;
  const products = snapshot.docs
    .map((doc) => ({ ...doc.data(), slug: doc.id } as Product))
    .filter((product) => Array.isArray(product.variants) && Array.isArray(product.images));
  return { products, managed: true };
  })();

  catalogReadInFlight = load;
  try {
    return await load;
  } catch (error) {
    catalogFallbackUntil = Date.now() + CATALOG_FAILURE_COOLDOWN_MS;
    console.error("[catalog] Bounded Firestore read failed; serving the reviewed bootstrap catalog.", error instanceof Error ? error.message : "unknown error");
    return { products: bootstrapProducts(), managed: false };
  } finally {
    if (catalogReadInFlight === load) catalogReadInFlight = null;
  }
}

// Cache only verified managed snapshots. A fallback must never occupy the
// 300-second persistent cache or delay detection of Firestore recovery.
const readManagedCatalogSnapshot = unstable_cache(async () => {
  const snapshot = await readCatalogSnapshotBounded();
  if (!snapshot.managed) throw new Error("CATALOG_BOOTSTRAP_FALLBACK");
  return snapshot;
}, ["koshi-fresh-catalog-snapshot-v3"], { revalidate: 300, tags: [CATALOG_CACHE_TAG] });

export async function getCatalogSnapshot() {
  try {
    return await readManagedCatalogSnapshot();
  } catch (error) {
    if (!(error instanceof Error) || error.message !== "CATALOG_BOOTSTRAP_FALLBACK") throw error;
    return { products: bootstrapProducts(), managed: false };
  }
}

export async function getCatalogProducts() {
  return (await getCatalogSnapshot()).products;
}

export async function getStorefrontProducts() {
  const products = await getCatalogProducts();
  return products.filter((product) => isProductPublished(product) && product.storefrontVisible !== false && !product.legacyRedirectSlug && product.catalogStatus !== "review");
}

export async function requireManagedCatalog() {
  const db = getAdminDb();
  const result = await readWithDeadline(() => db.collection("storeSettings").doc("catalog").get(), CATALOG_READ_TIMEOUT_MS);
  if (result.kind === "timeout") throw new Error("Catalog mode check timed out.");
  if (result.kind === "error") throw result.error;
  if (result.value.get("mode") !== "firestore") throw new Error("CATALOG_MIGRATION_REQUIRED");
  return db;
}

async function readPublicStoreSettingsBounded(): Promise<PublicStoreSettings> {
  if (publicSettingsFallbackUntil > Date.now()) return DEFAULT_STORE_SETTINGS;
  if (publicSettingsReadInFlight) return publicSettingsReadInFlight;

  const load = (async (): Promise<PublicStoreSettings> => {
    const db = getAdminDb();
    const result = await readWithDeadline(() => db.collection("storeSettings").doc("public").get(), CATALOG_READ_TIMEOUT_MS);
    if (result.kind === "timeout") throw new Error("Firestore public settings read timed out.");
    if (result.kind === "error") throw result.error;
    return normalizePublicStoreSettings((result.value.data() ?? {}) as Partial<PublicStoreSettings>);
  })();

  publicSettingsReadInFlight = load;
  try {
    return await load;
  } catch (error) {
    publicSettingsFallbackUntil = Date.now() + CATALOG_FAILURE_COOLDOWN_MS;
    console.error("[catalog] Bounded public settings read failed; serving defaults.", error instanceof Error ? error.message : "unknown error");
    return DEFAULT_STORE_SETTINGS;
  } finally {
    if (publicSettingsReadInFlight === load) publicSettingsReadInFlight = null;
  }
}

const readPublicStoreSettings = unstable_cache(readPublicStoreSettingsBounded, ["koshi-fresh-public-store-settings-v2"], { revalidate: 300, tags: [STORE_SETTINGS_CACHE_TAG] });

export async function getPublicStoreSettings() { return readPublicStoreSettings(); }

export function revalidateCatalogCache() {
  revalidateTag(CATALOG_CACHE_TAG);
}

export function revalidateStoreSettingsCache() {
  revalidateTag(STORE_SETTINGS_CACHE_TAG);
}
