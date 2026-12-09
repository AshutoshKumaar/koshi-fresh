"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Sparkles, ArrowRight } from "lucide-react";
import { Container } from "@/components/ui/container";
import { useCatalog } from "@/context/catalog-context";
import { MAKHANA_BRANDS } from "@/types/shop";

const CATEGORIES = [
  {
    title: "Koshi Fresh Makhana",
    subtitle: "Bihar-grown foxnuts, carefully graded by size.",
    slug: "koshi-fresh",
    group: "makhana",
    brand: "Koshi Fresh",
    image: "/images/categories/koshi-fresh-category-v2.webp",
    tag: "Koshi Fresh",
    badgeBg: "bg-amber-950/20 text-amber-50 border-amber-100/40",
  },
  {
    title: "Madhur Phool Makhana",
    subtitle: "A trusted Phool Makhana collection in Madhur’s signature red.",
    slug: "madhur-phool-makhana",
    group: "makhana",
    brand: "Madhur Phool Makhana",
    image: "/images/categories/madhur-phool-category.webp",
    tag: "Madhur Phool",
    badgeBg: "bg-rose-900/20 text-rose-50 border-rose-100/40",
  },
  {
    title: "Krishna Phool Makhana",
    subtitle: "Explore Krishna Phool Makhana across six Suta grades.",
    slug: "krishna-phool-makhana",
    group: "makhana",
    brand: "Krishna Phool Makhana",
    image: "/images/categories/krishna-phool-category.webp",
    tag: "Krishna Phool",
    badgeBg: "bg-indigo-950/20 text-indigo-50 border-indigo-100/40",
  },
  {
    title: "Flour & Powder",
    subtitle: "Makhana flour and powder from all four customer-facing brands.",
    slug: "flour",
    group: "flour",
    image: "/images/categories/flour-powder-category.webp",
    tag: "All Four Brands",
    badgeBg: "bg-amber-500/20 text-amber-100 border-amber-300/40",
  },
  {
    title: "Madhuban Phool Makhana",
    subtitle: "Madhuban’s distinctive brown-and-gold Phool Makhana.",
    slug: "madhuban-phool-makhana",
    group: "makhana",
    brand: "Madhuban Phool Makhana",
    image: "/images/categories/madhuban-category.webp",
    tag: "Madhuban",
    badgeBg: "bg-amber-100/20 text-amber-50 border-amber-100/40",
  },
  {
    title: "All Brands Makhana",
    subtitle: "Compare raw, handpicked and graded makhana from all four brands.",
    slug: "all-brands-makhana",
    group: "makhana",
    collection: "all-brands-makhana",
    image: "/images/categories/all-brands-makhana-category.webp",
    tag: "All Brands · Raw & Graded",
    badgeBg: "bg-orange-500/20 text-orange-100 border-orange-300/40",
  },
];

const FILTERS = [
  { id: "all", label: "All Categories" },
  { id: "makhana", label: "Makhana" },
  { id: "flour", label: "Flour & Powder" },
];

export function CategoriesGrid() {
  const { storefrontProducts } = useCatalog();
  const [activeFilter, setActiveFilter] = React.useState("all");
  const visibleCategories = CATEGORIES.filter((category) => activeFilter === "all" || category.group === activeFilter);

  return (
    <section id="categories" className="w-full border-t border-sand/50 bg-ivory py-8 md:bg-white md:py-24">
      <Container>
        <div className="mb-5 flex flex-col items-start justify-between gap-4 md:mb-12 md:gap-6 lg:flex-row lg:items-end">
          <div className="max-w-xl">
            <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/15 px-3 py-1 text-xs font-bold uppercase tracking-widest text-gold">
              <Sparkles className="h-3.5 w-3.5" /> Renuka Enterprises
            </span>
            <h2 className="font-section-title text-2xl font-bold leading-tight text-forest sm:text-4xl lg:text-5xl">
              Featured Categories
            </h2>
            <p className="mt-3 hidden font-body-premium text-base font-light leading-relaxed text-charcoal/80 md:block">
              Explore our makhana brands and available flour and powder collections.
            </p>
          </div>

          <div className="flex w-full flex-wrap gap-2 pb-1 pt-1 md:w-auto md:pb-0">
            {FILTERS.map((filter) => (
              <button
                key={filter.id}
                type="button"
                onClick={() => setActiveFilter(filter.id)}
                aria-pressed={activeFilter === filter.id}
                className={`min-h-10 shrink-0 cursor-pointer rounded-full px-4 py-2 text-xs font-semibold transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest ${activeFilter === filter.id ? "bg-forest text-ivory shadow-premium-sm" : "border border-sand bg-sand/30 text-charcoal hover:bg-sand/60"}`}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 pb-1 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
          {visibleCategories.map((category) => {
            const itemCount = category.collection === "all-brands-makhana"
              ? storefrontProducts.filter((product) => product.category === "makhana" && product.slug !== "premium-roasted-makhana" && MAKHANA_BRANDS.includes(product.brand as typeof MAKHANA_BRANDS[number])).length
              : category.brand
              ? storefrontProducts.filter((product) => product.brand === category.brand).length
              : storefrontProducts.filter((product) => product.category === category.group).length;

            return (
              <Link
                key={category.slug}
                href={`/shop/${category.slug}`}
                className="group relative block h-[270px] overflow-hidden rounded-2xl border border-sand/60 shadow-premium-md transition-all duration-300 hover:-translate-y-1 hover:border-forest/40 hover:shadow-2xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-gold/70 sm:h-[300px] sm:rounded-3xl lg:h-[320px]"
              >
                <Image src={category.image} alt={`${category.title} collection`} fill sizes="(max-width: 639px) 92vw, (max-width: 1023px) 46vw, 30vw" quality={82} className="object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.06]" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#10271d]/95 via-[#10271d]/45 to-black/10 transition-colors duration-500 group-hover:from-[#10271d]/95" />

                <div className="absolute left-3 right-3 top-3 z-10 flex flex-col items-start gap-1 md:left-5 md:right-5 md:top-5 md:flex-row md:items-center md:justify-between md:gap-2">
                  <span className={`inline-flex max-w-full items-center rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide backdrop-blur-md sm:px-3.5 sm:text-xs sm:tracking-wider ${category.badgeBg}`}>
                    {category.tag}
                  </span>
                  <span className="inline-flex shrink-0 whitespace-nowrap items-center rounded-full border border-white/25 bg-black/45 px-3 py-1.5 text-[10px] font-semibold text-white shadow-sm backdrop-blur-md sm:text-[11px] md:ml-auto">
                    {itemCount} {itemCount === 1 ? "Product" : "Products"}
                  </span>
                </div>

                <div className="absolute bottom-3 left-3 right-3 z-10 sm:bottom-4 sm:left-4 sm:right-4 md:bottom-6 md:left-6 md:right-6">
                  <div className="flex items-end justify-between gap-2 sm:gap-4">
                    <div className="min-w-0 flex-1">
                      <h3 className="font-serif text-xl font-bold leading-tight text-white transition-colors group-hover:text-gold-light sm:text-3xl">{category.title}</h3>
                      <p className="mt-1.5 line-clamp-2 text-sm font-medium leading-snug text-white/90 sm:font-light sm:leading-relaxed">{category.subtitle}</p>
                    </div>
                    <div aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/35 bg-white/15 text-white shadow-premium-sm backdrop-blur-md transition-all duration-300 group-hover:border-gold group-hover:bg-gold group-hover:text-obsidian sm:h-12 sm:w-12">
                      <ArrowUpRight className="h-5 w-5 stroke-[2] sm:h-6 sm:w-6" />
                    </div>
                  </div>
                  <div className="mt-4 hidden items-center justify-between border-t border-white/15 pt-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100 md:flex">
                    <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gold-light">Explore Collection <ArrowRight className="h-3.5 w-3.5" /></span>
                    <span className="text-[10px] uppercase tracking-widest text-white/60">Renuka Enterprises</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
