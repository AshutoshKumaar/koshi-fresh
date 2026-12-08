import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import ProductDetailClient from "./product-detail-client";
import { PRODUCTS } from "@/data/products";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.koshifresh.com";

type RouteProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { slug } = await params;
  const product = PRODUCTS.find((entry) => entry.slug === slug);
  if (!product) return { title: "Product not found | Koshi Fresh", robots: { index: false, follow: false } };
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
  const product = PRODUCTS.find((entry) => entry.slug === slug);
  if (!product) notFound();
  if (product.legacyRedirectSlug) redirect(`/product/${product.legacyRedirectSlug}`);

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    ...(product.seoKeywords?.length ? { keywords: product.seoKeywords.join(", ") } : {}),
    ...(product.variants.length ? { sku: product.variants.map((variant) => variant.id).join(", ") } : {}),
    brand: { "@type": "Brand", name: product.brand },
    image: product.images.map((image) => new URL(image, siteUrl).toString()),
    ...(product.specifications?.length ? { additionalProperty: product.specifications.map(({ label, value }) => ({ "@type": "PropertyValue", name: label, value })) } : {}),
    offers: product.variants.filter((variant) => variant.price !== undefined).map((variant) => ({
      "@type": "Offer",
      url: new URL(`/product/${product.slug}`, siteUrl).toString(),
      priceCurrency: "INR",
      price: variant.price,
      ...(variant.stockStatus === "unknown" ? {} : { availability: variant.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" }),
      itemCondition: "https://schema.org/NewCondition",
      sku: variant.id,
      description: `${variant.weight} pack`,
    })),
  };

  return <>
    {product.catalogStatus !== "review" && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />}
    <ProductDetailClient />
  </>;
}
