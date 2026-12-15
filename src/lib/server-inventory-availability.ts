import "server-only";

import type { Product } from "@/types/shop";
import { getAdminDb } from "@/lib/firebase-admin";
import { inventoryStatus } from "@/lib/inventory-status.mjs";

const TRACKED_BRANDS = new Set(["Koshi Fresh", "Madhur Phool Makhana", "Krishna Phool Makhana", "Madhuban Phool Makhana"]);
export type InventoryAvailability = "available" | "out_of_stock" | "unverified";

export async function getInitialInventoryAvailability(products: Product[]): Promise<Record<string, InventoryAvailability>> {
  const skus = [...new Set(products
    .filter((product) => TRACKED_BRANDS.has(product.brand) && product.storefrontVisible !== false && product.catalogStatus !== "review" && !product.legacyRedirectSlug)
    .flatMap((product) => product.variants.filter((variant) => variant.active !== false && variant.inStock && Number.isFinite(variant.price)).map((variant) => variant.id)))];
  if (!skus.length) return {};
  try {
    const db = getAdminDb();
    const availability: Record<string, InventoryAvailability> = {};
    for (let index = 0; index < skus.length; index += 60) {
      const batch = skus.slice(index, index + 60);
      const snapshots = await Promise.all(batch.map((sku) => db.collection("inventory").doc(sku).get()));
      for (const snapshot of snapshots) {
        availability[snapshot.id] = inventoryStatus(snapshot.exists ? snapshot.data() : null, snapshot.id).availability;
      }
    }
    return availability;
  } catch (error) {
    console.error("[inventory] Could not load server-rendered availability.", error);
    return {};
  }
}
