import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import ProductDetailClient from "./product-detail-client";
import { getAdminDb } from "@/lib/firebase-admin";
import { getCatalogProducts, isProductPublished } from "@/lib/catalog";
import { inventoryStatus } from "@/lib/inventory-status.mjs";

export const dynamic = "force-dynamic";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.koshifresh.com";

type RouteProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { slug } = await params;
  const products = await getCatalogProducts();
  const product = products.find((entry) => entry.slug === slug);
  if (!product || (!isProductPublished(product) && !product.legacyRedirectSlug)) return { title: "Product not found | Koshi Fresh", robots: { index: false, follow: false } };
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
  const products = await getCatalogProducts();
  const product = products.find((entry) => entry.slug === slug);
  if (!product) notFound();
  if (product.legacyRedirectSlug) permanentRedirect(`/product/${product.legacyRedirectSlug}`);
  if (!isProductPublished(product)) notFound();

  const pricedVariants = product.variants.filter((variant) => variant.active !== false && variant.inStock && variant.price !== undefined);
  const serverAvailability: Record<string, "available" | "out_of_stock" | "unverified"> = {};
  if (product.catalogStatus !== "review" && product.variants.length) {
    try {
      const db = getAdminDb();
      const snapshots = await Promise.all(product.variants.map((variant) => db.collection("inventory").doc(variant.id).get()));
      snapshots.forEach((snapshot) => {
        serverAvailability[snapshot.id] = inventoryStatus(snapshot.exists ? snapshot.data() : null, snapshot.id).availability;
      });
    } catch {
      product.variants.forEach((variant) => { serverAvailability[variant.id] = "unverified"; });
    }
  }
  const canonicalUrl = new URL(`/product/${product.slug}`, siteUrl).toString();
  const variantProducts = pricedVariants.map((variant) => ({
    "@type": "Product",
    name: `${product.name} - ${variant.weight}`,
    description: `${product.description} Pack size: ${variant.weight}.`,
    sku: variant.id,
    brand: { "@type": "Brand", name: product.brand },
    image: product.images.map((image) => new URL(image, siteUrl).toString()),
    url: canonicalUrl,
    size: variant.weight,
    offers: {
      "@type": "Offer",
      url: canonicalUrl,
      priceCurrency: "INR",
      price: variant.price,
      ...(serverAvailability[variant.id] === "unverified" ? {} : { availability: serverAvailability[variant.id] === "available" ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" }),
      itemCondition: "https://schema.org/NewCondition",
      sku: variant.id,
      shippingDetails: {
        "@type": "OfferShippingDetails",
        hasShippingService: { "@id": `${siteUrl}/#shipping-policy` },
      },
    },
  }));
  const structuredData = pricedVariants.length > 1 ? {
    "@context": "https://schema.org",
    "@type": "ProductGroup",
    name: product.name,
    description: product.description,
    ...(product.seoKeywords?.length ? { keywords: product.seoKeywords.join(", ") } : {}),
    brand: { "@type": "Brand", name: product.brand },
    image: product.images.map((image) => new URL(image, siteUrl).toString()),
    ...(product.specifications?.length ? { additionalProperty: product.specifications.map(({ label, value }) => ({ "@type": "PropertyValue", name: label, value })) } : {}),
    productGroupID: product.slug,
    variesBy: "https://schema.org/size",
    hasVariant: variantProducts,
  } : pricedVariants.length === 1 ? {
    "@context": "https://schema.org",
    ...variantProducts[0],
  } : null;

  return <>
    {structuredData && product.catalogStatus !== "review" && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />}
    <ProductDetailClient product={product} initialAvailability={serverAvailability} />
  </>;
}
