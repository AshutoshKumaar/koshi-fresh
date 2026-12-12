"use client";

import Link from "next/link";
import { ArrowRight, MessageSquareText, ShieldCheck } from "lucide-react";
import { Container } from "@/components/ui/container";

export function ReviewsSection() {
  return (
    <section id="reviews" className="w-full bg-ivory/50 py-16 md:py-24 border-t border-sand/50">
      <Container>
        <div className="mx-auto max-w-3xl rounded-3xl border border-sand/60 bg-white p-8 text-center shadow-premium-sm sm:p-12">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-forest/10 text-forest">
            <MessageSquareText className="h-7 w-7" />
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-forest">
            <ShieldCheck className="h-3.5 w-3.5" /> Customer feedback
          </span>
          <h2 className="mt-3 font-section-title text-forest text-2xl font-bold sm:text-4xl">
            Read Reviews on Each Product
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-stone sm:text-base">
            Customer reviews are shown on the relevant product pages after moderation. Signed-in customers can share their experience even if they have not purchased the product. Reviews are not presented as verified purchases unless an eligible purchase has been confirmed.
          </p>
          <Link href="/shop" className="mt-7 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-forest px-6 text-sm font-bold text-white transition-colors hover:bg-forest-light">
            Browse products <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </Container>
    </section>
  );
}
