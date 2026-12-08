"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { Container } from "@/components/ui/container";
import { KOSHI_FRESH_COLLECTION_SLUGS, STOREFRONT_PRODUCTS } from "@/data/products";
import { MAKHANA_BRANDS } from "@/types/shop";
import { ProductCardGrid } from "@/features/shop/components/product-card-grid";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function CategoryPage() {
  const params = useParams();
  const categorySlug = params?.category as string;

  const categoryTitles: Record<string, string> = {
    "raw-makhana": "Makhana",
    "roasted-makhana": "Makhana",
    makhana: "Makhana",
    flour: "Flour & Powder",
    chocolate: "Chocolate",
    "dry-fruits": "Nuts and Dry Fruits",
    "madhur-phool-makhana": "Madhur Phool Makhana",
    "krishna-phool-makhana": "Krishna Phool Makhana",
    "koshi-fresh": "Koshi Fresh Makhana",
    "madhuban-phool-makhana": "Madhuban Phool Makhana",
    "all-brands-makhana": "All Brands Makhana",
  };
  const brandSlugs: Record<string, string> = {
    "madhur-phool-makhana": "Madhur Phool Makhana",
    "krishna-phool-makhana": "Krishna Phool Makhana",
    "koshi-fresh": "Koshi Fresh",
    "madhuban-phool-makhana": "Madhuban Phool Makhana",
  };
  const categoryTitle = categoryTitles[categorySlug] || "Products";
  const selectedBrand = brandSlugs[categorySlug];
  const isAllBrandsMakhana = categorySlug === "all-brands-makhana";

  const categoryProducts = STOREFRONT_PRODUCTS.filter((p) => {
    if (categorySlug === "koshi-fresh") return p.brand === "Koshi Fresh" && KOSHI_FRESH_COLLECTION_SLUGS.includes(p.slug as typeof KOSHI_FRESH_COLLECTION_SLUGS[number]);
    if (isAllBrandsMakhana) return p.category === "makhana" && p.slug !== "premium-roasted-makhana" && MAKHANA_BRANDS.includes(p.brand as typeof MAKHANA_BRANDS[number]);
    if (selectedBrand) return p.brand === selectedBrand;
    if (categorySlug === "raw-makhana" || categorySlug === "roasted-makhana" || categorySlug === "makhana") {
      return p.category === "makhana";
    }
    return p.category === categorySlug;
  });
  const isKoshiCollection = categorySlug === "koshi-fresh";
  const isFlourCollection = categorySlug === "flour";
  const isMadhubanCollection = categorySlug === "madhuban-phool-makhana";
  const isUngradedMakhana = (product: (typeof categoryProducts)[number]) => product.gradeReview === true;
  const confirmedGradeProducts = categoryProducts.filter((product) => !isUngradedMakhana(product));
  const ungradedProducts = categoryProducts.filter(isUngradedMakhana);
  const koshiRawProducts = categoryProducts.filter((product) => product.category === "makhana");
  const koshiPowderProducts = categoryProducts.filter((product) => product.category === "flour");
  const koshiInStock = categoryProducts.filter((product) => product.variants.some((variant) => variant.inStock)).length;
  const flourBrandGroups = MAKHANA_BRANDS.map((brand) => ({
    brand,
    products: categoryProducts.filter((product) => product.brand === brand),
  }));
  const renderProductGrid = (products: typeof categoryProducts) => <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8 lg:grid-cols-3 xl:grid-cols-4">{products.map((product) => <ProductCardGrid key={product.slug} product={product} />)}</div>;

  return (
    <div className="pt-16 pb-12 bg-sand/10 min-h-screen md:pt-24 md:pb-16">
      <div className="bg-gradient-to-r from-forest-dark via-forest to-emerald-900 text-ivory py-12 md:py-16 mb-10">
        <Container>
          <div className="max-w-3xl">
            <Link href="/shop" className="inline-flex items-center gap-2 text-xs font-sans text-gold-light hover:underline mb-4">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to All Products
            </Link>
            <h1 className="font-serif text-3xl sm:text-5xl font-bold text-white tracking-tight mb-4">
              {categoryTitle}
            </h1>
            <p className="text-ivory/80 text-sm sm:text-base font-light leading-relaxed">{isKoshiCollection ? "Explore six Koshi Fresh makhana grades, Makhana Flour and Makhana Powder." : isMadhubanCollection ? "Explore six Madhuban Phool Makhana grades, with four pack sizes planned for each." : isAllBrandsMakhana ? "Explore raw and graded Phool Makhana from Koshi Fresh, Madhur, Krishna and Madhuban. Grades appear only where the catalog confirms them." : isFlourCollection ? "Explore makhana flour and powder listings from Koshi Fresh, Madhur, Krishna and Madhuban. Listings awaiting confirmed product or commercial details are clearly marked for review." : "Products from Renuka Enterprises and its customer-facing brands."}</p>
            {isMadhubanCollection && <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold"><span className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5">{categoryProducts.length} grades</span><span className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5">Four pack sizes per grade</span></div>}
            {isKoshiCollection && <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold"><span className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5">{categoryProducts.length} products</span><span className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5">{koshiInStock} in stock</span><span className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5">6 raw grades · flour · powder</span></div>}
            {categorySlug === "makhana" && <div className="mt-5 flex flex-wrap gap-2">{[{ label: "Koshi Fresh Makhana", slug: "koshi-fresh" }, { label: "Madhur Phool Makhana", slug: "madhur-phool-makhana" }, { label: "Krishna Phool Makhana", slug: "krishna-phool-makhana" }, { label: "Madhuban Phool Makhana", slug: "madhuban-phool-makhana" }].map((brand) => <Link key={brand.slug} href={`/shop/${brand.slug}`} className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20">{brand.label}</Link>)}</div>}
            {categorySlug === "chocolate" && <div className="mt-5 flex flex-wrap gap-2">{["Mithila Cocoa", "Koshi Choco Bites", "Makhana Crunch", "Renuka Homemade"].map((brand) => <span key={brand} className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white">{brand} · coming soon</span>)}</div>}
          </div>
        </Container>
      </div>

      <Container>
        {categoryProducts.length ? isAllBrandsMakhana ? <div className="space-y-12">
          {confirmedGradeProducts.length > 0 && <section aria-labelledby="confirmed-makhana"><div className="mb-5"><h2 id="confirmed-makhana" className="font-serif text-2xl font-bold text-obsidian md:text-3xl">Confirmed grades and raw makhana</h2><p className="mt-1 text-sm text-stone">Browse confirmed Suta grades and other raw makhana listings from all four brands.</p></div>{renderProductGrid(confirmedGradeProducts)}</section>}
          {ungradedProducts.length > 0 && <section aria-labelledby="ungraded-makhana"><div className="mb-5"><h2 id="ungraded-makhana" className="font-serif text-xl font-bold text-obsidian md:text-2xl">Raw makhana · grade not specified</h2><p className="mt-1 text-sm text-stone">These source listings do not confirm a Suta grade.</p></div>{renderProductGrid(ungradedProducts)}</section>}
        </div> : isFlourCollection ? <div className="space-y-10">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-stone">Makhana flour, powder and wheat-mix products from all four brands.</p></div><span className="rounded-full border border-sand bg-white px-3 py-1.5 text-xs font-semibold text-forest">{categoryProducts.length} listings</span></div>
          {flourBrandGroups.map(({ brand, products }) => <section key={brand} aria-label={`${brand} flour and powder`} className="space-y-4"><div className="flex items-center justify-between gap-3 border-b border-sand/70 pb-3"><h2 className="font-serif text-xl font-bold text-obsidian md:text-2xl">{brand}</h2><span className="text-xs font-medium text-stone">{products.length} {products.length === 1 ? "product" : "products"}</span></div>{products.length ? renderProductGrid(products) : <p className="rounded-xl border border-dashed border-sand bg-white/70 p-4 text-sm text-stone">No flour or powder products are currently listed for this brand.</p>}</section>)}
        </div> : isKoshiCollection ? <div className="space-y-12">
          {koshiRawProducts.length > 0 && <section aria-labelledby="koshi-raw-grades"><div className="mb-5"><h2 id="koshi-raw-grades" className="font-serif text-2xl font-bold text-obsidian md:text-3xl">Raw Makhana · Shop by Suta Grade</h2><p className="mt-1 text-sm text-stone">Choose from six Koshi Fresh grades and four pack sizes.</p></div>{renderProductGrid(koshiRawProducts)}</section>}
          {koshiPowderProducts.length > 0 && <section aria-labelledby="koshi-powder"><div className="mb-5"><h2 id="koshi-powder" className="font-serif text-xl font-bold text-obsidian md:text-2xl">Makhana Powder</h2><p className="mt-1 text-sm text-stone">Select a powder pack size.</p></div>{renderProductGrid(koshiPowderProducts)}</section>}
        </div> : renderProductGrid(categoryProducts) : <div className="rounded-2xl border border-sand/70 bg-white p-10 text-center"><p className="font-serif text-xl font-bold text-obsidian">Products coming soon</p><p className="mt-2 text-sm text-stone">We’re preparing this Renuka Enterprises collection.</p><Link className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-forest px-5 text-sm font-semibold text-white" href="/shop">Browse all products</Link></div>}
      </Container>
    </div>
  );
}
