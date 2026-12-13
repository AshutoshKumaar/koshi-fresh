"use client";

import * as React from "react";
import { ArrowRight, ShieldCheck, Sparkles } from "lucide-react";
import Image from "next/image";
import { useCatalog } from "@/context/catalog-context";

const SLIDES = [
  {
    id: 1,
    bgImage: "/hero-lotus-farm-bg.jpg",
    badge: "Koshi Fresh · Makhana Store",
    titlePrefix: "Buy Makhana",
    titleHighlight: "Online",
    subtitle: "Explore raw and roasted makhana, graded phool makhana, makhana flour and powder. Compare product details, pack sizes, prices and availability before you order.",
    ctaText: "Shop Makhana",
    ctaHref: "#shop",
    secondaryCtaText: "Learn More",
    secondaryCtaHref: "#story",
    studioCardTitle: "Browse Makhana",
    studioCardDesc: "Compare grades and available pack sizes on product pages.",
  },
  {
    id: 2,
    bgImage: "/hero-golden-harvest-bg.jpg",
    badge: "Raw, Roasted, Flour & Powder",
    titlePrefix: "Explore Makhana",
    titleHighlight: "Find Your Pack",
    subtitle: "Review listed grades, pack sizes, prices, and availability before adding a product to your cart.",
    ctaText: "Shop Now",
    ctaHref: "#shop",
    secondaryCtaText: "Browse Categories",
    secondaryCtaHref: "/categories",
    studioCardTitle: "Compare Product Listings",
    studioCardDesc: "Current product information and available options appear on each listing.",
  },
  {
    id: 3,
    bgImage: "/hero-gourmet-spices-bg.jpg",
    badge: "Product Details & Pack Options",
    titlePrefix: "Explore Different",
    titleHighlight: "Product Forms",
    subtitle: "Browse the products currently available in the Koshi Fresh catalog.",
    ctaText: "Shop Now",
    ctaHref: "#shop",
    secondaryCtaText: "View Categories",
    secondaryCtaHref: "/categories",
    studioCardTitle: "Product Details",
    studioCardDesc: "Check ingredients, pack size, price, and availability on each product page.",
  },
];

export function Hero() {
  const { settings } = useCatalog();
  const [currentSlide, setCurrentSlide] = React.useState(0);
  const slides = settings.homepageBanners.length ? settings.homepageBanners.map((banner, index) => ({ ...banner, id: banner.id || `managed-${index}`, bgImage: banner.image, secondaryCtaText: "Browse Products", secondaryCtaHref: "/shop", studioCardTitle: "Featured Products", studioCardDesc: "See product pack sizes, prices, and availability." })) : SLIDES;

  // Smooth auto-slide effect
  React.useEffect(() => {
    if (window.matchMedia("(max-width: 767px), (prefers-reduced-motion: reduce)").matches) return;
    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slides.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [slides.length]);

  const activeSlide = slides[currentSlide % slides.length];

  return (
    <section className="relative w-full overflow-hidden bg-forest-dark text-ivory pt-20 md:pt-24 lg:pt-32 pb-8 md:pb-12 lg:pb-16 transition-colors duration-700 select-none flex items-center min-h-[min(62svh,560px)] md:min-h-[min(70svh,700px)] lg:min-h-[85vh]">
      {/* Animated Full-Bleed Background Slider */}
      <div className="absolute inset-0 z-0">
        {/* Keep the first-slide LCP image visible and discoverable in the initial HTML. */}
        <Image
          src="/hero-lotus-farm-bg.jpg"
          alt=""
          fill
          priority
          fetchPriority="high"
          sizes="100vw"
          quality={75}
          className={`object-cover object-center ${currentSlide === 0 ? "opacity-75" : "opacity-0"}`}
        />
        {activeSlide.id !== 1 && (
          <div
            key={activeSlide.id}
            className="hero-background-enter absolute inset-0"
          >
            <Image
              src={activeSlide.bgImage}
              alt=""
              fill
              sizes="100vw"
              quality={75}
              className="object-cover object-center"
            />
          </div>
        )}

        {/* Crisp Gradient Overlays */}
        <div className="absolute inset-0 bg-gradient-to-r from-forest-dark/85 via-forest-dark/50 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-dark/90 via-transparent to-forest-dark/40" />
      </div>

      <div className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 grid gap-5 md:grid-cols-2 md:gap-6 lg:grid-cols-12 lg:gap-8 items-center w-full">
        {/* ================= LEFT COLUMN: CLEAN EDITORIAL CONTENT ================= */}
        <div className="min-w-0 md:col-span-1 lg:col-span-6 space-y-4 md:space-y-5 text-left">
          {/* Animated Gold Badge */}
          <div
            key={activeSlide.badge}
            className="hero-badge-enter inline-flex max-w-full items-center gap-2 rounded-full border border-gold/40 bg-gold/15 px-3.5 py-1 backdrop-blur-md shadow-premium-sm"
          >
              <span className="h-2 w-2 rounded-full bg-gold animate-ping" />
              <span className="min-w-0 text-[10px] sm:text-xs font-sans font-bold uppercase tracking-wide sm:tracking-wider text-gold-light">
                {activeSlide.badge}
              </span>
          </div>

          {/* Animated Headline & Subtitle */}
          <div key={activeSlide.id} className="hero-copy-enter space-y-3">
              <h1 className="font-hero text-ivory tracking-tight text-[2rem] sm:text-5xl lg:text-6xl font-extrabold leading-[1.08]">
                {activeSlide.titlePrefix} <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-gold-light via-gold to-amber-200">
                  {activeSlide.titleHighlight}
                </span>
              </h1>
              <p className="w-full min-w-0 max-w-lg break-words font-body-premium text-ivory/90 text-sm sm:text-base leading-relaxed font-normal drop-shadow-sm [overflow-wrap:anywhere]">
                {activeSlide.subtitle}
              </p>
          </div>

          {/* Action CTAs */}
          <div className="flex flex-wrap gap-2.5 pt-1 md:gap-3 md:pt-2">
            <a
              href={activeSlide.ctaHref}
              className="inline-flex min-h-12 items-center justify-center font-sans font-bold rounded-xl transition-all duration-300 bg-gradient-to-r from-forest-light to-emerald-600 text-ivory hover:from-emerald-500 hover:to-emerald-700 hover:shadow-[0_0_25px_rgba(5,150,105,0.6)] shadow-premium-md h-12 px-6 md:px-7 text-sm sm:text-base cursor-pointer select-none text-center group"
            >
              {activeSlide.ctaText}
              <ArrowRight className="ml-2 h-4 w-4 stroke-[2.5] group-hover:translate-x-1 transition-transform" />
            </a>
            <a
              href={activeSlide.secondaryCtaHref}
              className="inline-flex min-h-12 items-center justify-center font-sans font-semibold rounded-xl transition-all duration-300 border border-ivory/30 bg-black/20 backdrop-blur-md text-ivory hover:bg-black/30 hover:border-ivory/50 h-12 px-5 md:px-7 text-sm sm:text-base cursor-pointer select-none text-center"
            >
              {activeSlide.secondaryCtaText}
            </a>
          </div>

          {/* Clean Trust Badges */}
          <div className="pt-4 border-t border-ivory/20">
            <span className="text-[10px] font-sans font-semibold text-ivory/70 uppercase tracking-widest block mb-2.5">
              Helpful shopping information
            </span>
            <div className="flex flex-wrap gap-2">
              {["Grades shown per listing", "Pack sizes vary by product", "Delivery rates at checkout", "Stock status shown"].map((badge) => (
                <div
                  key={badge}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-ivory/20 bg-black/20 backdrop-blur-sm text-[10px] md:text-[11px] font-sans font-medium text-ivory/90 px-2.5 py-1 shadow-premium-sm"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-gold-light" />
                  <span>{badge}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ================= RIGHT COLUMN: ELEGANT STUDIO CARD SHOWCASE ================= */}
        <div className="hidden md:col-span-1 relative md:flex items-center justify-center min-h-[260px] lg:col-span-6 lg:min-h-[380px]">
          {/* Ambient Glow */}
          <div className="absolute inset-0 z-0 bg-emerald-500/20 rounded-full filter blur-[80px] pointer-events-none animate-pulse" />

          {/* Clean Glassmorphic Food Studio Card */}
          <div
            key={activeSlide.id}
            className="hero-card-enter w-full max-w-[400px] h-[300px] sm:h-[360px] z-10 relative rounded-2xl overflow-hidden shadow-[0_25px_60px_rgba(0,0,0,0.6)] border border-ivory/25 group"
          >
            <Image
              src="/hero-makhana-bowl.jpg"
              alt="Fresh Crispy Organic Makhana Bowl"
              fill
              sizes="(max-width: 767px) 1px, (max-width: 832px) 48vw, 400px"
              className="object-cover object-center group-hover:scale-105 transition-transform duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />

            <div className="absolute bottom-4 left-4 right-4 p-3.5 rounded-xl bg-black/60 backdrop-blur-md border border-white/15 text-left">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[9px] font-sans font-bold uppercase tracking-widest text-gold-light">
                  Direct Harvest
                </span>
                <span className="inline-flex items-center gap-1 text-[9px] font-sans font-semibold text-emerald-400">
                  <Sparkles className="h-3 w-3" /> Live Batch
                </span>
              </div>
              <h3 className="font-serif text-lg font-bold text-white">
                {activeSlide.studioCardTitle}
              </h3>
              <p className="text-[11px] font-sans text-white/80 mt-0.5">
                {activeSlide.studioCardDesc}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
