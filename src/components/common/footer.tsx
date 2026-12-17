import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { Camera, MapPin, Phone } from "lucide-react";
import { Separator } from "@/components/ui/separator";

export function Footer() {
  return (
    <footer className="bg-gradient-to-b from-emerald-950 via-forest-dark to-black text-ivory border-t border-gold/30 pt-10 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pt-16 md:pb-12 font-sans relative overflow-hidden select-none">
      {/* Ambient Glow Effects */}
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-gold/5 rounded-full filter blur-[100px] pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-emerald-500/5 rounded-full filter blur-[100px] pointer-events-none" />

      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Main Footer Multi-Column Grid */}
        <div className="grid gap-12 lg:grid-cols-12 mb-16">
          {/* Column 1: Brand Info & Mission */}
          <div className="lg:col-span-6 space-y-5">
            <Link href="/" aria-label="Koshi Fresh home" className="block w-full max-w-[340px] overflow-hidden rounded-xl">
              <Image
                src="/koshi-fresh-footer-logo.webp"
              alt="Koshi Fresh"
                width={680}
                height={453}
                sizes="(max-width: 1023px) 100vw, 560px"
                className="h-auto w-full object-contain"
              />
            </Link>
            <div className="max-w-md space-y-3">
              <p className="text-sm font-light text-ivory/80 leading-relaxed">
                Koshi Fresh is an online food and pantry-products brand operated by RENUKA Enterprises in Katihar, Bihar. Check individual product pages for current product information, pack options, prices, and availability.
              </p>
              <p className="text-sm font-semibold text-ivory">Business: RENUKA Enterprises</p>
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-ivory/80">
                <a href="tel:+917079666741" className="inline-flex items-center gap-2 hover:text-gold-light transition-colors">
                  <Phone className="h-4 w-4" /> +91 70796 66741
                </a>
                <a href="https://www.instagram.com/koshi3550/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 hover:text-gold-light transition-colors">
                  <Camera className="h-4 w-4" /> @koshi3550
                </a>
              </div>
              <p className="flex items-start gap-2 text-xs leading-relaxed text-ivory/70">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                Prem Nagar, Anathalay Road, Katihar Sadar, Katihar, Bihar – 854105, India
              </p>
            </div>
          </div>

          {/* Column 2: Navigation Links */}
          <div className="lg:col-span-6 grid grid-cols-2 gap-8">
            <div className="space-y-4">
              <h4 className="text-xs uppercase tracking-widest text-gold-light font-bold font-sans">
                Explore Catalog
              </h4>
              <ul className="space-y-2.5 text-sm font-light text-ivory/80">
                <li><Link href="/shop" className="hover:text-gold-light transition-colors">Shop All Products</Link></li>
                <li><Link href="/#categories" className="hover:text-gold-light transition-colors">Featured Categories</Link></li>
                <li><Link href="/#comparison" className="hover:text-gold-light transition-colors">Product Comparisons</Link></li>
                <li><Link href="/#benefits" className="hover:text-gold-light transition-colors">Health Benefits</Link></li>
                <li><Link href="/#story" className="hover:text-gold-light transition-colors">About Koshi Fresh</Link></li>
              </ul>
            </div>

            <div className="space-y-4">
              <h4 className="text-xs uppercase tracking-widest text-gold-light font-bold font-sans">
                Customer Care
              </h4>
              <ul className="space-y-2.5 text-sm font-light text-ivory/80">
                <li><Link href="/about" className="hover:text-gold-light transition-colors">About Koshi Fresh</Link></li>
                <li><Link href="/contact" className="hover:text-gold-light transition-colors">Contact Support</Link></li>
                <li><Link href="/faq" className="hover:text-gold-light transition-colors">Shipping & Delivery FAQ</Link></li>
                <li><Link href="/privacy" className="hover:text-gold-light transition-colors">Privacy & Terms</Link></li>
                <li><Link href="/return-refund-policy" className="hover:text-gold-light transition-colors">Return & Refund Policy</Link></li>
                <li><a href="mailto:support@koshifresh.com" className="hover:text-gold-light transition-colors">support@koshifresh.com</a></li>
              </ul>
            </div>
          </div>
        </div>

        <Separator className="bg-white/15 mb-8" />

        {/* Footer Bottom Rights */}
        <div className="flex flex-col items-center justify-between gap-4 text-center text-xs font-light text-ivory/60 sm:flex-row sm:text-left">
          <span>&copy; {new Date().getFullYear()} Koshi Fresh. All rights reserved.</span>
          <div className="flex w-full flex-col items-center gap-2 sm:w-auto sm:flex-row sm:gap-6">
            <span className="text-center">Based in Katihar, Bihar, India</span>
            <span className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-center font-medium text-gold-light">
              Made with care
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
