"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/ui/container";
import { ShieldCheck, Award, Users, ArrowRight } from "lucide-react";

export default function AboutPage() {
  return (
    <div className="bg-sand/10 min-h-screen pb-20">
      {/* Hero Header */}
      <div className="bg-gradient-to-r from-forest-dark via-forest to-emerald-950 text-ivory pt-28 md:pt-32 pb-16 md:pb-24 mb-12">
        <Container>
          <div className="max-w-3xl text-center mx-auto space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold/20 border border-gold/40 text-gold-light text-xs font-sans font-bold uppercase tracking-wider">
              🌿 Sourcing Heritage & Farm Cooperatives
            </span>
            <h1 className="font-serif text-3xl sm:text-5xl font-bold text-white tracking-tight leading-tight">
              About Koshi Fresh
            </h1>
            <p className="text-ivory/80 text-base sm:text-lg font-light leading-relaxed max-w-2xl mx-auto">
              Explore makhana and related pantry products. Check each product page for current product information, pack sizes, prices, and availability.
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
                Makhana and Related Products
              </h2>
              <p className="text-stone text-sm sm:text-base font-light leading-relaxed">
                The Koshi Fresh catalog includes makhana grades, raw and roasted products, flour, powder, and other listed items.
              </p>
              <p className="text-stone text-sm font-light leading-relaxed">
                Product descriptions show the information available for each item. Pack sizes and stock status can vary by listing.
              </p>
            </div>
            <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-sand/30 border border-sand/50 shadow-premium-sm">
              <Image
                src="/mithila-sourcing-harvest.jpg"
                alt="Mithila Sourcing Harvest"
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
