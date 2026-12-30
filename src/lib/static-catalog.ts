import { APPROVED_STOREFRONT_SLUGS, PRODUCTS } from "@/data/products";
import type { Product } from "@/types/shop";

export function getStaticCatalogProducts(): Product[] {
  return PRODUCTS.map((product) => ({ ...product, published: APPROVED_STOREFRONT_SLUGS.has(product.slug) }));
}

export function isStaticProductPublished(product: Product): boolean {
  return typeof product.published === "boolean"
    ? product.published
    : APPROVED_STOREFRONT_SLUGS.has(product.slug) && product.storefrontVisible !== false
      && !product.legacyRedirectSlug && product.catalogStatus !== "review";
}

export function getStaticStorefrontProducts(): Product[] {
  return getStaticCatalogProducts().filter((product) => isStaticProductPublished(product)
    && product.storefrontVisible !== false && !product.legacyRedirectSlug && product.catalogStatus !== "review");
}
