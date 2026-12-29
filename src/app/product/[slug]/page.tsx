import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import ProductDetailClient from "./product-detail-client";
import { getStaticCatalogProducts, isStaticProductPublished } from "@/lib/static-catalog";
import { productStructuredData } from "@/lib/product-jsonld.mjs";
import { getApprovedProductReviews } from "@/lib/product-reviews";

export const dynamic = "force-dynamic";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.koshifresh.com";

type RouteProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { slug } = await params;
  const products = getStaticCatalogProducts();
  const product = products.find((entry) => entry.slug === slug);
  if (!product || (!isStaticProductPublished(product) && !product.legacyRedirectSlug)) return { title: "Product not found | Koshi Fresh", robots: { index: false, follow: false } };
  if (product.legacyRedirectSlug) {
    return { alternates: { canonical: new URL(`/product/${product.legacyRedirectSlug}`, siteUrl) } };
  }
  if (product.catalogStatus === "review") {
    return { title: `${product.name} | Koshi Fresh`, description: product.description, robots: { index: false, follow: true } };
  }
  const description = product.seoDescription ?? (product.variants.length
    ? `${product.description} Choose from ${product.variants.map((variant) => variant.weight).join(", ")} packs.`
    : product.description);
  const canonical = new URL(`/product/${product.slug}`, siteUrl);
  const title = product.seoTitle ?? `${product.name} | ${product.brand} | Koshi Fresh`;
  const imageAlt = product.imageAlt ?? `${product.name} product image`;
  return {
    title,
    description,
    keywords: product.seoKeywords,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, images: [{ url: product.images[0], alt: imageAlt }] },
    twitter: { card: "summary_large_image", title, description, images: [{ url: product.images[0], alt: imageAlt }] },
  };
}

export default async function ProductPage({ params }: RouteProps) {
  const { slug } = await params;
  const products = getStaticCatalogProducts();
  const product = products.find((entry) => entry.slug === slug);
  if (!product) notFound();
  if (product.legacyRedirectSlug) permanentRedirect(`/product/${product.legacyRedirectSlug}`);
  if (!isStaticProductPublished(product)) notFound();

  const reviewSummary = await getApprovedProductReviews(product.slug).catch(() => ({ reviews: [], averageRating: 0, reviewCount: 0 }));
  const staticAvailability: Record<string, "available"> = {};
  for (const variant of product.variants) {
    if (variant.active !== false && typeof variant.price === "number" && Number.isFinite(variant.price) && variant.price > 0) staticAvailability[variant.id] = "available";
  }
  const structuredData = productStructuredData(product, staticAvailability, siteUrl, reviewSummary.reviews);

  return <>
    {structuredData && product.catalogStatus !== "review" && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />}
    <ProductDetailClient product={product} initialReviews={reviewSummary.reviews} initialAverageRating={reviewSummary.averageRating} initialReviewCount={reviewSummary.reviewCount} />
  </>;
}
