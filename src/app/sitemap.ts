import type { MetadataRoute } from "next";
import { unstable_cache } from "next/cache";
import { getStaticStorefrontProducts } from "@/lib/static-catalog";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.koshifresh.com";
const staticPaths = [
  "", "/shop", "/categories", "/about", "/contact", "/faq", "/privacy", "/health-benefits", "/recipes", "/wholesale-makhana",
  "/shop/flour", "/shop/makhana", "/shop/all-brands-makhana", "/shop/koshi-fresh",
  "/shop/madhur-phool-makhana", "/shop/krishna-phool-makhana", "/shop/madhuban-phool-makhana", "/return-refund-policy",
];

// Never query live Firestore while Vercel is statically prerendering the sitemap.
// The product catalog can be managed in Firestore after a separately approved migration,
// so resolve the product slugs at request time and share the result between crawls.
export const dynamic = "force-dynamic";

const getCachedStorefrontProductSlugs = unstable_cache(
  async () => {
    const products = getStaticStorefrontProducts();
    return products.map((product) => product.slug);
  },
  ["koshi-fresh-sitemap-product-slugs-v1"],
  { revalidate: 3600 },
);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const productSlugs = await getCachedStorefrontProductSlugs();
  const paths = [
    ...staticPaths,
    ...productSlugs.map((slug) => `/product/${slug}`),
  ];

  return paths.map((path) => ({
    url: new URL(path, siteUrl).toString(),
    changeFrequency: path.startsWith("/product/") ? "weekly" : "monthly",
    priority: path === "" ? 1 : path.startsWith("/product/") ? 0.8 : 0.7,
  }));
}
