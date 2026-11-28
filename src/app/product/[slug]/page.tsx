import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ProductDetailClient from "./product-detail-client";
import { PRODUCTS } from "@/data/products";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.koshifresh.com";

type RouteProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { slug } = await params;
  const product = PRODUCTS.find((entry) => entry.slug === slug);
  if (!product) return { title: "Product not found | Koshi Fresh", robots: { index: false, follow: false } };
  if (product.brand !== "Madhur Phool Makhana") return {};
  const description = `${product.description} Choose from ${product.variants.map((variant) => variant.weight).join(", ")} packs.`;
  const canonical = new URL(`/product/${product.slug}`, siteUrl);
  return {
    title: `${product.name} | Koshi Fresh`,
    description,
    alternates: { canonical },
    openGraph: { title: `${product.name} | Koshi Fresh`, description, url: canonical, images: [{ url: product.images[0], alt: `${product.name} product image` }] },
  };
}

export default async function ProductPage({ params }: RouteProps) {
  const { slug } = await params;
  const product = PRODUCTS.find((entry) => entry.slug === slug);
  if (!product) notFound();

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    sku: product.variants.map((variant) => variant.id).join(", "),
    brand: { "@type": "Brand", name: product.brand },
    image: product.images.map((image) => new URL(image, siteUrl).toString()),
    offers: product.variants.map((variant) => ({
      "@type": "Offer",
      url: new URL(`/product/${product.slug}`, siteUrl).toString(),
      priceCurrency: "INR",
      price: variant.price,
      availability: variant.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      sku: variant.id,
      description: `${variant.weight} pack`,
    })),
  };

  return <>
    {product.brand === "Madhur Phool Makhana" && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />}
    <ProductDetailClient />
  </>;
}
