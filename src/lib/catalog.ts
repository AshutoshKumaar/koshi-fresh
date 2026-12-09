import "server-only";
import { APPROVED_STOREFRONT_SLUGS, PRODUCTS } from "@/data/products";
import { getAdminDb } from "@/lib/firebase-admin";
import type { Product } from "@/types/shop";
import { DEFAULT_STORE_SETTINGS, type PublicStoreSettings } from "@/lib/store-settings";
import { cache } from "react";

export type CatalogSnapshot = { products: Product[]; managed: boolean };

function bootstrapProducts(): Product[] {
  return PRODUCTS.map((product) => ({ ...product, published: APPROVED_STOREFRONT_SLUGS.has(product.slug) }));
}

export function isProductPublished(product: Product) {
  return typeof product.published === "boolean"
    ? product.published
    : APPROVED_STOREFRONT_SLUGS.has(product.slug) && product.storefrontVisible !== false && !product.legacyRedirectSlug && product.catalogStatus !== "review";
}

const readCatalogSnapshot = cache(async (): Promise<CatalogSnapshot> => {
  let db;
  try {
    db = getAdminDb();
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Firebase Admin is not configured")) return { products: bootstrapProducts(), managed: false };
    throw error;
  }
  const state = await db.collection("storeSettings").doc("catalog").get();
  if (state.get("mode") !== "firestore") return { products: bootstrapProducts(), managed: false };
  const snapshot = await db.collection("catalogProducts").get();
  const products = snapshot.docs
    .map((doc) => ({ ...doc.data(), slug: doc.id } as Product))
    .filter((product) => Array.isArray(product.variants) && Array.isArray(product.images));
  return { products, managed: true };
});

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

const readPublicStoreSettings = cache(async (): Promise<PublicStoreSettings> => {
  try {
    const snapshot = await getAdminDb().collection("storeSettings").doc("public").get();
    return { ...DEFAULT_STORE_SETTINGS, ...(snapshot.data() ?? {}) } as PublicStoreSettings;
  } catch {
    return DEFAULT_STORE_SETTINGS;
  }
});

export async function getPublicStoreSettings() { return readPublicStoreSettings(); }
