"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/ui/container";
import { ShieldCheck, Award, Users, ArrowRight, Building2 } from "lucide-react";

export default function AboutPage() {
  return (
    <div className="bg-sand/10 min-h-screen pb-20">
      {/* Hero Header */}
      <div className="bg-gradient-to-r from-forest-dark via-forest to-emerald-950 text-ivory pt-28 md:pt-32 pb-16 md:pb-24 mb-12">
        <Container>
          <div className="max-w-3xl text-center mx-auto space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold/20 border border-gold/40 text-gold-light text-xs font-sans font-bold uppercase tracking-wider">
              Business Information & Product Transparency
            </span>
            <h1 className="font-serif text-3xl sm:text-5xl font-bold text-white tracking-tight leading-tight">
              About Koshi Fresh
            </h1>
            <p className="text-ivory/80 text-base sm:text-lg font-light leading-relaxed max-w-2xl mx-auto">
              Koshi Fresh is an online food and pantry-products brand operated by RENUKA Enterprises in Katihar, Bihar. We aim to make product information, business details, and customer support easy to find.
            </p>
          </div>
        </Container>
      </div>

      <Container>
        {/* Story Grid */}
        <div className="bg-white rounded-3xl border border-sand/60 p-6 sm:p-12 shadow-premium-md mb-16 space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            <div className="space-y-4">
              <span className="text-xs uppercase tracking-widest text-forest font-bold font-sans">
                Our Catalog
              </span>
              <h2 className="font-serif text-2xl sm:text-4xl font-bold text-obsidian">
                A Clear, Product-Led Catalog
              </h2>
              <p className="text-stone text-sm sm:text-base font-light leading-relaxed">
                Our catalog includes makhana grades and available product forms such as raw and roasted makhana, flour, powder, and other listed pantry products.
              </p>
              <p className="text-stone text-sm font-light leading-relaxed">
                Ingredients, allergen information, net quantity, pack options, pricing, and availability can vary by product. Please review the relevant product page and the information printed on the pack before ordering or use.
              </p>
            </div>
            <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-sand/30 border border-sand/50 shadow-premium-sm">
              <Image
                src="/mithila-sourcing-harvest.jpg"
                alt="Makhana harvest"
                fill
                className="object-cover"
              />
            </div>
          </div>

          {/* 3 Core Pillars */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-6 border-t border-sand/60">
            <div className="p-6 rounded-2xl bg-sand/20 border border-sand/50 space-y-3">
              <div className="p-3 bg-forest/10 rounded-xl w-fit text-forest">
                <Users className="h-6 w-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-obsidian">Makhana Grades</h3>
              <p className="text-xs text-stone font-light leading-relaxed">
                Compare the grades currently shown in the product catalog.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-sand/20 border border-sand/50 space-y-3">
              <div className="p-3 bg-forest/10 rounded-xl w-fit text-forest">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-obsidian">Product Information</h3>
              <p className="text-xs text-stone font-light leading-relaxed">
                Review the available description and ingredients on each product page.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-sand/20 border border-sand/50 space-y-3">
              <div className="p-3 bg-forest/10 rounded-xl w-fit text-forest">
                <Award className="h-6 w-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-obsidian">Pack Options</h3>
              <p className="text-xs text-stone font-light leading-relaxed">
                Pack sizes and prices are listed for each product where available.
              </p>
            </div>
          </div>
        </div>

        <section className="mb-16 rounded-3xl border border-sand/60 bg-white p-6 sm:p-10 shadow-premium-sm">
          <div className="flex items-start gap-4">
            <div className="rounded-xl bg-forest/10 p-3 text-forest shrink-0">
              <Building2 className="h-6 w-6" />
            </div>
            <div className="space-y-3">
              <h2 className="font-serif text-2xl font-bold text-obsidian">The Business Behind Koshi Fresh</h2>
              <p className="text-sm leading-relaxed text-stone">
                Koshi Fresh is operated by RENUKA Enterprises. The business is based at Prem Nagar, Anathalay Road, Katihar Sadar, Katihar, Bihar – 854105, India.
              </p>
              <p className="text-sm leading-relaxed text-stone">
                Our customer care phone number, email, Instagram profile, FSSAI license number, GSTIN, and Udyam registration details are available on the Contact page.
              </p>
              <Link href="/contact" className="inline-flex items-center gap-2 text-sm font-bold text-forest hover:text-forest-light">
                View business and contact details <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* Call to Action */}
        <div className="bg-gradient-to-br from-forest to-emerald-900 text-white rounded-3xl p-8 sm:p-12 text-center space-y-5">
          <h2 className="font-serif text-2xl sm:text-4xl font-bold">Browse the Catalog</h2>
          <p className="text-ivory/80 text-sm sm:text-base max-w-xl mx-auto font-light">
            Explore current products and review their details before ordering.
          </p>
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 bg-gold hover:bg-gold-light text-obsidian font-sans font-bold px-6 py-3 rounded-xl shadow-premium-md transition-all text-sm"
          >
            Explore Catalog <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </Container>
    </div>
  );
}
