import "server-only";
import { unstable_cache, revalidateTag } from "next/cache";
import { APPROVED_STOREFRONT_SLUGS, PRODUCTS } from "@/data/products";
import { getAdminDb } from "@/lib/firebase-admin";
import type { Product } from "@/types/shop";
import { DEFAULT_STORE_SETTINGS, normalizePublicStoreSettings, type PublicStoreSettings } from "@/lib/store-settings";

export type CatalogSnapshot = { products: Product[]; managed: boolean };

const CATALOG_CACHE_TAG = "koshi-fresh-catalog";
const STORE_SETTINGS_CACHE_TAG = "koshi-fresh-public-store-settings";

function bootstrapProducts(): Product[] {
  return PRODUCTS.map((product) => ({ ...product, published: APPROVED_STOREFRONT_SLUGS.has(product.slug) }));
}

function isFirestoreQuotaExceeded(error: unknown): boolean {
  if (error && typeof error === "object" && "code" in error && error.code === 8) return true;
  return error instanceof Error && /RESOURCE_EXHAUSTED|Quota exceeded/i.test(error.message);
}

export function isProductPublished(product: Product) {
  return typeof product.published === "boolean"
    ? product.published
    : APPROVED_STOREFRONT_SLUGS.has(product.slug) && product.storefrontVisible !== false && !product.legacyRedirectSlug && product.catalogStatus !== "review";
}

// Unlike React request memoization, unstable_cache persists this database snapshot
// across separate Vercel requests and function instances.
const readCatalogSnapshot = unstable_cache(async (): Promise<CatalogSnapshot> => {
  let db;
  try {
    db = getAdminDb();
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Firebase Admin is not configured")) return { products: bootstrapProducts(), managed: false };
    throw error;
  }

  let state;
  try {
    state = await db.collection("storeSettings").doc("catalog").get();
  } catch (error) {
    // The reviewed bootstrap catalog is the active source until the separately
    // approved migration changes storeSettings/catalog.mode to "firestore".
    // If Firestore refuses this mode check due quota, keep that bootstrap catalog
    // available rather than taking the whole storefront/admin shell down.
    if (isFirestoreQuotaExceeded(error)) {
      console.error("[catalog] Firestore quota exceeded while checking catalog mode; serving the reviewed bootstrap catalog.");
      return { products: bootstrapProducts(), managed: false };
    }
    throw error;
  }

  if (state.get("mode") !== "firestore") return { products: bootstrapProducts(), managed: false };

  // Do not fall back to bootstrap if managed mode is confirmed but its catalog
  // cannot be read: that could expose stale product prices.
  const snapshot = await db.collection("catalogProducts").get();
  const products = snapshot.docs
    .map((doc) => ({ ...doc.data(), slug: doc.id } as Product))
    .filter((product) => Array.isArray(product.variants) && Array.isArray(product.images));
  return { products, managed: true };
}, ["koshi-fresh-catalog-snapshot-v1"], { revalidate: 300, tags: [CATALOG_CACHE_TAG] });

export async function getCatalogSnapshot() { return readCatalogSnapshot(); }

export async function getCatalogProducts() {
  return (await getCatalogSnapshot()).products;
}

export async function getStorefrontProducts() {
  const products = await getCatalogProducts();
  return products.filter((product) => isProductPublished(product) && product.storefrontVisible !== false && !product.legacyRedirectSlug && product.catalogStatus !== "review");
}

export async function requireManagedCatalog() {
  const db = getAdminDb();
  const state = await db.collection("storeSettings").doc("catalog").get();
  if (state.get("mode") !== "firestore") throw new Error("CATALOG_MIGRATION_REQUIRED");
  return db;
}

const readPublicStoreSettings = unstable_cache(async (): Promise<PublicStoreSettings> => {
  try {
    const snapshot = await getAdminDb().collection("storeSettings").doc("public").get();
    return normalizePublicStoreSettings((snapshot.data() ?? {}) as Partial<PublicStoreSettings>);
  } catch {
    return DEFAULT_STORE_SETTINGS;
  }
}, ["koshi-fresh-public-store-settings-v1"], { revalidate: 300, tags: [STORE_SETTINGS_CACHE_TAG] });

export async function getPublicStoreSettings() { return readPublicStoreSettings(); }

export function revalidateCatalogCache() {
  revalidateTag(CATALOG_CACHE_TAG);
}

export function revalidateStoreSettingsCache() {
  revalidateTag(STORE_SETTINGS_CACHE_TAG);
}
