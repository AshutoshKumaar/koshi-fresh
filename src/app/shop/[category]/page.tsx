import type { Metadata } from "next";
import CategoryClient from "./category-client";

type RouteProps = { params: Promise<{ category: string }> };
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.koshifresh.com";

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { category } = await params;
  if (category === "flour") {
    const title = "Makhana Flour & Powder | Shop by Brand";
    const description = "Browse verified Makhana flour and powder products from Koshi Fresh, Madhur Phool Makhana, Krishna Phool Makhana and Madhuban Phool Makhana.";
    const canonical = new URL(`/shop/${category}`, siteUrl);
    return { title, description, alternates: { canonical }, openGraph: { title, description, url: canonical, images: [{ url: "/category-flour-powder.webp", alt: "Makhana flour and powder collection" }] } };
  }
  if (["makhana", "raw-makhana", "roasted-makhana"].includes(category)) {
    const title = category === "roasted-makhana" ? "Roasted Makhana | Koshi Fresh" : "Makhana | Shop by Brand and Grade | Koshi Fresh";
    const description = category === "roasted-makhana"
      ? "Browse roasted makhana products currently listed by Koshi Fresh. Check product pages for pack sizes, prices, and availability."
      : "Browse raw and graded makhana from the brands listed by Koshi Fresh. Compare product details, pack sizes, and availability.";
    const canonical = new URL(`/shop/${category}`, siteUrl);
    return { title, description, alternates: { canonical }, openGraph: { title, description, url: canonical } };
  }
  if (["chocolate", "dry-fruits"].includes(category)) {
    return {
      title: category === "chocolate" ? "Chocolate Products Coming Soon | Koshi Fresh" : "Dry Fruits Coming Soon | Koshi Fresh",
      robots: { index: false, follow: true },
    };
  }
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
  if (category === "madhuban-phool-makhana") {
    const title = "Madhuban Phool Makhana | Shop by Suta Grade";
    const description = "Explore six Madhuban Phool Makhana grades: 3, 4, 4+, 5, 5+ and 6 Suta.";
    const canonical = new URL(`/shop/${category}`, siteUrl);
    return {
      title,
      description,
      alternates: { canonical },
      openGraph: { title, description, url: canonical, images: [{ url: "/images/madhuban-phool-makhana/3-suta/main.webp", alt: "Madhuban 3 Suta Phool Makhana pouch" }] },
    };
  }
  if (category === "koshi-fresh") {
    const title = "Koshi Fresh Makhana | Suta Grade Packs and Powder";
    const description = "Shop six Koshi Fresh raw makhana Suta grades and Koshi Fresh makhana powder in selectable pack sizes.";
    const canonical = new URL(`/shop/${category}`, siteUrl);
    return {
      title,
      description,
      alternates: { canonical },
      openGraph: { title, description, url: canonical, images: [{ url: "/images/koshi-fresh/4-suta/main.webp", alt: "Koshi Fresh medium 4 Suta makhana pouch" }] },
    };
  }
  if (category === "all-brands-makhana") {
    const title = "All Brands Makhana | Raw and Graded Phool Makhana";
    const description = "Explore raw makhana and confirmed Suta grades from Koshi Fresh, Madhur, Krishna and Madhuban.";
    const canonical = new URL(`/shop/${category}`, siteUrl);
    return { title, description, alternates: { canonical }, openGraph: { title, description, url: canonical, images: [{ url: "/brand-koshi-fresh-makhana.webp", alt: "Raw and graded makhana collection" }] } };
  }
  return { title: "Category Not Found | Koshi Fresh", robots: { index: false, follow: true } };
}

export default function CategoryPage() { return <CategoryClient />; }
