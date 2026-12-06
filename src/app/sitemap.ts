import type { MetadataRoute } from "next";
import { PRODUCTS } from "@/data/products";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.koshifresh.com";
const staticPaths = [
  "", "/shop", "/categories", "/about", "/contact", "/faq", "/privacy", "/health-benefits", "/recipes",
  "/shop/flour", "/shop/makhana", "/shop/all-brands-makhana", "/shop/koshi-fresh",
  "/shop/madhur-phool-makhana", "/shop/krishna-phool-makhana", "/shop/madhuban-phool-makhana",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    ...staticPaths,
    ...PRODUCTS.filter((product) => product.storefrontVisible !== false && !product.legacyRedirectSlug && product.catalogStatus !== "review")
      .map((product) => `/product/${product.slug}`),
  ];

  return paths.map((path) => ({
    url: new URL(path, siteUrl).toString(),
    changeFrequency: path.startsWith("/product/") ? "weekly" : "monthly",
    priority: path === "" ? 1 : path.startsWith("/product/") ? 0.8 : 0.7,
  }));
}
