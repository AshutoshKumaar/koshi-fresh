import type { Metadata } from "next";
import CategoryClient from "./category-client";

type RouteProps = { params: Promise<{ category: string }> };
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.koshifresh.com";

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { category } = await params;
  if (category === "madhur-phool-makhana") {
    const title = "Madhur Phool Makhana | Suta Grade Packs | Koshi Fresh";
    const description = "Shop Madhur Phool Makhana by Suta grade, from handpicked 3 and 6 Suta to 4+, 5 and 5+ Suta grades. Choose 250g, 500g, 750g or 1kg packs.";
    return {
      title,
      description,
      alternates: { canonical: new URL(`/shop/${category}`, siteUrl) },
      openGraph: { title, description, url: new URL(`/shop/${category}`, siteUrl), images: [{ url: "/images/madhur-makhana/5-suta/main.webp", alt: "Madhur 5 Suta Phool Makhana pack" }] },
    };
  }
  return {};
}

export default function CategoryPage() { return <CategoryClient />; }
