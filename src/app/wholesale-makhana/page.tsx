import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Building2, MessageCircle, PackageCheck, Phone } from "lucide-react";
import { Container } from "@/components/ui/container";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.koshifresh.com";

export const metadata: Metadata = {
  title: "Makhana Wholesale Supplier in Bihar | Bulk Enquiries | Koshi Fresh",
  description: "Contact Koshi Fresh for makhana wholesale, bulk buying and business enquiries. Ask about available grades, product forms, pack options, current pricing and order quantities.",
  alternates: { canonical: new URL("/wholesale-makhana", siteUrl) },
  openGraph: {
    title: "Makhana Wholesale & Bulk Enquiries | Koshi Fresh",
    description: "Discuss makhana grades, bulk quantities, packaging options and current wholesale pricing with Koshi Fresh.",
    url: new URL("/wholesale-makhana", siteUrl),
  },
};

const whatsappUrl = "https://wa.me/917079666741?text=Hello%20Koshi%20Fresh%2C%20I%20am%20interested%20in%20makhana%20wholesale%20or%20bulk%20orders.%20Please%20share%20current%20product%20options%20and%20pricing.";

export default function WholesaleMakhanaPage() {
  return (
    <main className="min-h-screen bg-sand/10 pb-16">
      <section className="bg-gradient-to-br from-forest-dark via-forest to-emerald-950 px-4 pb-16 pt-28 text-white md:pb-20 md:pt-36">
        <Container>
          <div className="mx-auto max-w-4xl text-center">
            <span className="inline-flex items-center rounded-full border border-gold/40 bg-gold/15 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-gold-light">
              Business & Bulk Enquiries
            </span>
            <h1 className="mt-5 font-serif text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
              Makhana Wholesale & Bulk Orders
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-ivory/85 sm:text-base">
              Looking to source makhana for your business, store, distribution network or corporate requirement?
              Contact Koshi Fresh to discuss currently available products, grades, pack options, quantities and pricing.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-gold px-6 py-3 text-sm font-bold text-obsidian hover:bg-gold-light">
                <MessageCircle className="h-4 w-4" /> Enquire on WhatsApp
              </a>
              <a href="tel:+917079666741" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/30 px-6 py-3 text-sm font-bold text-white hover:bg-white/10">
                <Phone className="h-4 w-4" /> Call Business
              </a>
            </div>
          </div>
        </Container>
      </section>

      <Container>
        <section className="mx-auto -mt-6 grid max-w-5xl gap-4 md:grid-cols-3">
          {[
            { title: "Product options", text: "Ask about raw and roasted makhana, graded listings, flour and powder options currently in the catalog.", icon: PackageCheck },
            { title: "Quantity discussion", text: "Share your required quantity and destination so the team can confirm feasibility and a current quotation.", icon: Building2 },
            { title: "Direct enquiry", text: "Speak with the business team about product details, packaging requirements and order coordination.", icon: MessageCircle },
          ].map(({ title, text, icon: Icon }) => (
            <article key={title} className="rounded-2xl border border-sand/70 bg-white p-6 shadow-premium-sm">
              <Icon className="h-6 w-6 text-forest" />
              <h2 className="mt-4 font-serif text-lg font-bold text-obsidian">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-stone">{text}</p>
            </article>
          ))}
        </section>

        <section className="mx-auto mt-12 max-w-4xl rounded-3xl border border-sand/70 bg-white p-6 shadow-premium-sm sm:p-10">
          <h2 className="font-serif text-2xl font-bold text-obsidian sm:text-3xl">Request a wholesale quotation</h2>
          <p className="mt-3 text-sm leading-7 text-stone">
            To help us respond accurately, include the product or grade you are interested in, approximate quantity,
            preferred pack format (if any), and delivery city or PIN code. Wholesale enquiries start from 10 kg. Product availability, packaging options and final rates are confirmed individually and may vary by product and destination.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-forest px-5 py-3 text-sm font-bold text-white hover:bg-forest-light">
              Start WhatsApp Enquiry <ArrowRight className="h-4 w-4" />
            </a>
            <Link href="/contact" className="inline-flex min-h-11 items-center rounded-xl border border-forest/20 px-5 py-3 text-sm font-bold text-forest hover:bg-forest/5">
              Other Contact Options
            </Link>
          </div>
        </section>

        <p className="mx-auto mt-8 max-w-4xl text-center text-xs leading-6 text-stone">
          Koshi Fresh is operated by RENUKA Enterprises in Katihar, Bihar, India. Product availability and commercial terms are subject to confirmation by the business team.
        </p>
      </Container>
    </main>
  );
}
