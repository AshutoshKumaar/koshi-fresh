import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { getPublicStoreSettings, getStorefrontProducts } from "@/lib/catalog";
import { getInitialInventoryAvailability } from "@/lib/server-inventory-availability";

// Feature Components
import { Hero } from "@/features/home/components/hero";
import { TrustSection } from "@/features/home/components/trust-section";
import { CategoriesGrid } from "@/features/home/components/categories-grid";
import { ProductCardGrid } from "@/features/shop/components/product-card-grid";
import { NutritionComparison } from "@/features/home/components/nutrition-comparison";
import { HealthBenefits } from "@/features/home/components/health-benefits";
import { InstagramGallery } from "@/features/home/components/instagram-gallery";

// UI Components
import { Container } from "@/components/ui/container";
import { Section } from "@/components/ui/section";


export default async function HomePage() {
  const [storefrontProducts, settings] = await Promise.all([getStorefrontProducts(), getPublicStoreSettings()]);
  const initialAvailability = await getInitialInventoryAvailability(storefrontProducts);
  const configuredFeatured = storefrontProducts.filter((product) => product.variants.some((variant) => settings.featuredProductSkus.includes(variant.id)));
  const featuredProducts = settings.featuredProductSkus.length ? configuredFeatured : storefrontProducts;
  return (
    <div className="w-full">
      {/* 1. HERO SECTION */}
      <Hero />

      {/* 2. TRUST BADGES SECTION */}
      <TrustSection />

      {/* 3. FEATURED CATEGORIES GRID */}
      <CategoriesGrid />

      {/* 4. BEST SELLERS GRID */}
      <Section id="shop" size="sm" className="bg-white py-8 md:py-16">
        <Container>
          <div className="flex flex-row items-end justify-between gap-3 mb-5 md:mb-10 md:items-end">
            <div>
              <span className="font-label-premium text-gold block mb-2">
                Proven Favorites
              </span>
              <h2 className="font-section-title text-forest text-xl sm:text-3xl">
                Best Seller Superfoods
              </h2>
            </div>
            <Link
              href="/shop"
              className="inline-flex min-h-11 shrink-0 items-center text-xs font-sans font-semibold text-forest hover:text-forest-light tracking-wide cursor-pointer group md:text-sm"
            >
              View All Products
              <ArrowRight className="ml-1 h-4 w-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 pb-1 sm:gap-4 md:grid-cols-2 md:gap-5 md:pb-0 lg:grid-cols-4 lg:gap-6">
            {featuredProducts.map((product) => (
              <ProductCardGrid key={product.slug} product={product} compact initialAvailability={initialAvailability} />
            ))}
          </div>
        </Container>
      </Section>

      {/* 5. Product information */}
      <Section size="sm" className="bg-ivory/40 border-t border-sand/50 py-8 md:py-16">
        <Container>
          <div className="text-center max-w-4xl mx-auto mb-7 md:mb-12">

            <h2 className="font-section-title text-forest text-xl sm:text-3xl lg:text-4xl font-bold leading-tight sm:whitespace-nowrap tracking-wider">
              Compare Products with Confidence
            </h2>
            <p className="font-body-premium text-charcoal/80 mt-3 text-base font-light leading-relaxed">
              Review the grade, ingredients, pack size, price, and availability on each product listing before you order.
            </p>
          </div>
        </Container>
      </Section>

      {/* 6. NUTRITION COMPARISON TABLE */}
      <NutritionComparison />

      {/* 7. HEALTH BENEFITS INFOGRAPHIC */}
      <HealthBenefits />

      {/* 8. OUR STORY & HERITAGE */}
      <Section id="story" size="md" className="bg-ivory/50 border-y border-sand/50 py-16 md:py-24">
        <Container>
          <div className="grid gap-12 lg:grid-cols-12 items-center">
            {/* Left Column: Studio Photo Showcase */}
            <div className="lg:col-span-5 h-[380px] md:h-[480px] rounded-3xl overflow-hidden relative shadow-2xl border border-sand/80 group">
              <Image
                src="/mithila-sourcing-harvest.jpg"
                alt="Makhana sourcing image"
                fill
                sizes="(max-width: 1023px) 100vw, 42vw"
                className="object-cover object-center group-hover:scale-108 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

              {/* Floating Badge */}
              <div className="absolute top-4 left-4 z-10">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/60 backdrop-blur-md text-gold-light text-xs font-sans font-bold uppercase tracking-wider border border-white/20">
                  ÃƒÂ°Ã…Â¸Ã¢â‚¬Å“Ã‚Â Madhubani & Darbhanga, Bihar
                </span>
              </div>

              {/* Photo Description Card */}
              <div className="absolute bottom-5 left-5 right-5 p-4 rounded-2xl bg-black/60 backdrop-blur-md border border-white/20 text-white text-xs font-sans">
                <span className="font-bold text-gold-light block text-sm mb-0.5">Makhana Product Range</span>
                Browse product grades, forms, pack sizes, and current availability.
              </div>
            </div>

            {/* Right Column: Editorial Copy & 3 Sourcing Pillars */}
            <div className="lg:col-span-7 space-y-6 text-left">
              <div>
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-gold/15 border border-gold/40 text-gold text-xs font-sans font-bold uppercase tracking-widest mb-3 shadow-premium-sm">Product range</span>
                <h2 className="font-section-title text-forest text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight tracking-wide">
                  Choose a grade. <br />
                  Find your pack size.
                </h2>
                <p className="font-body-premium text-charcoal/90 mt-4 text-base font-light leading-relaxed">
                  Explore raw and roasted makhana, graded listings, flour, and powder. Each product page shows its available variants, product information, price, and stock status.
                </p>
              </div>

              {/* 3 Sourcing Pillar Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div className="p-4 rounded-2xl bg-white border border-sand/70 shadow-premium-sm hover:shadow-md transition-all">
                  <span className="text-xl block mb-1" aria-hidden="true">01</span>
                  <h4 className="font-serif text-sm font-bold text-obsidian">Makhana Grades</h4>
                  <p className="text-[11px] font-sans text-stone mt-1">Compare the grades listed in the catalog.</p>
                </div>
                <div className="p-4 rounded-2xl bg-white border border-sand/70 shadow-premium-sm hover:shadow-md transition-all">
                  <span className="text-xl block mb-1" aria-hidden="true">02</span>
                  <h4 className="font-serif text-sm font-bold text-obsidian">Pack Sizes</h4>
                  <p className="text-[11px] font-sans text-stone mt-1">Available sizes vary by product listing.</p>
                </div>
                <div className="p-4 rounded-2xl bg-white border border-sand/70 shadow-premium-sm hover:shadow-md transition-all">
                  <span className="text-xl block mb-1" aria-hidden="true">03</span>
                  <h4 className="font-serif text-sm font-bold text-obsidian">Product Forms</h4>
                  <p className="text-[11px] font-sans text-stone mt-1">Raw, roasted, flour, and powder options.</p>
                </div>
              </div>

              <div className="pt-2">
                <Link
                  href="/shop"
                  className="inline-flex items-center justify-center font-sans font-bold rounded-xl transition-all duration-300 bg-forest text-ivory hover:bg-forest-light shadow-premium-md h-12 px-7 text-sm cursor-pointer select-none text-center"
                >
                  Explore the Catalog
                </Link>
              </div>
            </div>
          </div>
        </Container>
      </Section>

      {/* 9. CUSTOMER REVIEWS */}

      {/* 10. INSTAGRAM GALLERY */}
      <InstagramGallery />

      {/* 11. NEWSLETTER SUBSCRIPTION (Full-Width Edge-To-Edge) */}
      <section id="contact" className="border-t border-gold/30 bg-gradient-to-br from-forest-dark via-forest to-emerald-950 py-16 text-center text-ivory md:py-20">
  <Container>
    <h2 className="font-section-title text-2xl font-bold text-white sm:text-4xl">Questions about a product or order?</h2>
    <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-ivory/90 sm:text-base">Contact Koshi Fresh support for help with product details, delivery, or order tracking.</p>
    <div className="mt-6 flex flex-wrap justify-center gap-3"><Link href="/contact" className="inline-flex h-12 items-center justify-center rounded-xl bg-gold px-7 text-sm font-bold text-obsidian shadow-premium-md transition-colors hover:bg-gold-light">Contact Us</Link><Link href="/wholesale-makhana" className="inline-flex h-12 items-center justify-center rounded-xl border border-white/40 px-7 text-sm font-bold text-white transition-colors hover:bg-white/10">Wholesale & Bulk Orders</Link></div>
  </Container>
</section>
    </div>
  );
}
