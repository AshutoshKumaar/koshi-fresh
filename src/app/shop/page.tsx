"use client";

import * as React from "react";
import { Container } from "@/components/ui/container";
import { useCatalog } from "@/context/catalog-context";
import { ProductCardGrid } from "@/features/shop/components/product-card-grid";
import { Sparkles, Filter, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { MAKHANA_BRANDS } from "@/types/shop";
// import Link from "next/link"; // removed unused import

export default function ShopPage() {
  const { storefrontProducts } = useCatalog();
  const [selectedCategory, setSelectedCategory] = React.useState<string>("all");
  const [selectedBrand, setSelectedBrand] = React.useState<string>("all");
  const [searchQuery, setSearchQuery] = React.useState<string>("");
  const [sortBy, setSortBy] = React.useState<string>("featured");

  const categories = [
    { id: "all", label: "All Categories" },
    { id: "makhana", label: "Makhana" },
    { id: "flour", label: "Flour & Powder" },
  ];
  const brands = ["all", ...MAKHANA_BRANDS];

  const filteredProducts = storefrontProducts.filter((product) => {
    const matchesCategory =
      selectedCategory === "all" || product.category === selectedCategory;
    const matchesBrand = selectedBrand === "all" || product.brand === selectedBrand;
    const matchesSearch =
      product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      product.brand.toLowerCase().includes(searchQuery.toLowerCase()) ||
      product.subtitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
      product.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesBrand && matchesSearch;
  });

  const sortedProducts = [...filteredProducts].sort((a, b) => {
    const priceFor = (product: (typeof filteredProducts)[number]) => product.variants
      .map((variant) => variant.price)
      .filter((price): price is number => price !== undefined)
      .sort((first, second) => first - second)[0];
    if (sortBy === "price-low") return (priceFor(a) ?? Number.POSITIVE_INFINITY) - (priceFor(b) ?? Number.POSITIVE_INFINITY);
    if (sortBy === "price-high") return (priceFor(b) ?? Number.NEGATIVE_INFINITY) - (priceFor(a) ?? Number.NEGATIVE_INFINITY);
    if (sortBy === "rating") return b.rating - a.rating;
    return 0;
  });

  return (
    <div className="min-h-screen bg-sand/10 pb-28 md:pb-16">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-forest-dark via-forest to-emerald-900 text-ivory pt-20 md:pt-32 pb-7 md:pb-16 mb-5 md:mb-10">
        <Container>
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold/20 border border-gold/40 text-gold-light text-xs font-sans font-bold uppercase tracking-wider mb-3">
              <Sparkles className="h-3.5 w-3.5" /> Renuka Enterprises Catalogue
            </span>
            <h1 className="font-serif text-2xl sm:text-5xl font-bold text-white tracking-tight mb-2 md:mb-4">
              Explore Our Brands & Products
            </h1>
            <p className="text-ivory/80 text-xs sm:text-base font-light leading-relaxed">
              Browse 24 graded makhana products and eight Flour & Powder listings from Koshi Fresh, Madhur, Krishna and Madhuban.
            </p>
          </div>
        </Container>
      </div>

      <Container>
        {/* Filter and Search Bar */}
        <div className="bg-white p-3 sm:p-6 rounded-2xl border border-sand/60 shadow-premium-sm mb-5 md:mb-10 space-y-3 md:space-y-4">
          <div className="flex min-w-0 flex-row items-center gap-2 sm:gap-3 md:gap-4">
            {/* Search Input */}
            <div className="relative min-w-0 flex-1 sm:max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone/60" />
              <Input
                type="text"
              placeholder="Search products or brands..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-11 rounded-xl border-sand/60 bg-sand/20 pl-9 text-xs text-obsidian sm:h-12 sm:pl-10 sm:text-sm"
              />
            </div>

            {/* Sort Dropdown */}
            <div className="flex shrink-0 items-center gap-1.5">
              <Filter className="h-4 w-4 shrink-0 text-stone" />
              <span className="hidden text-xs font-medium uppercase tracking-wider text-stone sm:inline">Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort products"
                className="h-11 max-w-[118px] cursor-pointer rounded-xl border border-sand/60 bg-sand/20 px-2 text-[11px] font-medium text-obsidian focus:outline-none sm:h-auto sm:max-w-none sm:px-3 sm:py-2 sm:text-xs"
              >
                <option value="featured">Featured</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
                <option value="rating">Customer Rating</option>
              </select>
            </div>
          </div>

          {/* Category Tabs */}
          <div className="grid grid-cols-2 gap-2 border-t border-sand/40 pt-3 sm:flex sm:flex-wrap">
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`min-h-10 px-2 py-2 rounded-xl text-[11px] sm:px-4 sm:text-xs font-sans font-medium transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest ${
                  selectedCategory === cat.id
                    ? "bg-forest text-white shadow-premium-sm"
                    : "bg-sand/30 text-charcoal hover:bg-sand/60"
                }`}
              >
              {cat.label} ({cat.id === "all" ? storefrontProducts.length : storefrontProducts.filter((product) => product.category === cat.id).length})
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 items-center gap-2 border-t border-sand/40 pt-3 sm:flex sm:flex-wrap">
            <span className="col-span-2 text-[11px] font-semibold uppercase tracking-wider text-stone sm:mr-1 sm:text-xs">Brand</span>
            {brands.map((brand) => (
              <button key={brand} type="button" onClick={() => setSelectedBrand(brand)} aria-pressed={selectedBrand === brand} className={`min-h-10 min-w-0 rounded-xl px-2 py-2 text-[11px] leading-tight font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest sm:px-3 sm:text-xs ${selectedBrand === brand ? "bg-forest text-white" : "bg-sand/30 text-charcoal hover:bg-sand/60"}`}>
              {brand === "all" ? `All brands (${storefrontProducts.length})` : `${brand} (${storefrontProducts.filter((product) => product.brand === brand).length})`}
              </button>
            ))}
          </div>
        </div>

        {/* Product Grid */}
        <p className="mb-4 text-sm text-stone" aria-live="polite">Showing {sortedProducts.length} of {storefrontProducts.length} approved products</p>
        {sortedProducts.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4 lg:gap-8">
            {sortedProducts.map((product) => (
              <ProductCardGrid key={product.slug} product={product} />
            ))}
          </div>
        ) : (
          <div className="text-center py-16 bg-white rounded-2xl border border-sand/60 p-8">
            <span className="text-4xl mb-3 block">🔍</span>
            <h3 className="text-lg font-serif font-bold text-obsidian mb-2">No Products Found</h3>
            <p className="text-stone text-xs sm:text-sm max-w-sm mx-auto mb-6">
              We couldn&apos;t find any products matching &quot;{searchQuery}&quot;. Try searching for a brand, Suta grade, makhana flour or powder.
            </p>
            <button
              onClick={() => {
                setSearchQuery("");
                setSelectedCategory("all");
                setSelectedBrand("all");
              }}
              className="px-5 py-2.5 bg-forest text-white rounded-xl text-xs font-sans font-bold hover:bg-forest-light transition-colors"
            >
              Clear Filters
            </button>
          </div>
        )}
      </Container>
    </div>
  );
}
