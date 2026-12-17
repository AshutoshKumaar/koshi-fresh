import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/ui/container";
import { Mail, Phone, PackageCheck, RefreshCw, ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Return, Refund & Replacement Policy | Koshi Fresh",
  description: "Read the Koshi Fresh return, refund, replacement and cancellation policy for online orders.",
  alternates: { canonical: "https://www.koshifresh.com/return-refund-policy" },
};

const sections = [
  {
    title: "1. Return eligibility",
    body: "Because our products are food and consumable items, we generally cannot accept change-of-mind returns or returns of products that have been opened or used. This does not affect your rights where a product is damaged, defective, incorrect, expired, unsafe, or otherwise not as described.",
  },
  {
    title: "2. When to contact us",
    body: "If your order arrives damaged, tampered with, incomplete, incorrect, expired, or with a genuine quality concern, contact us as soon as possible and preferably within 48 hours of delivery. Please keep the product and its packaging until our team has reviewed the complaint. We may consider a genuine issue reported later where appropriate.",
  },
  {
    title: "3. Information needed for a complaint",
    body: "Please share your order ID, the phone number or email used for the order, a short description of the issue, and clear photos or an unedited video showing the product, outer packaging, shipping label, batch details (where available), and the issue. We may request further information to verify the complaint.",
  },
  {
    title: "4. Refunds",
    body: "If a refund is approved after review, it will generally be initiated to the original payment method. The time taken for the amount to appear depends on the payment provider and bank; as a general estimate, allow 5–7 business days after the refund is initiated. For Cash on Delivery orders, our team will contact you to arrange an appropriate refund method and securely collect only the details needed to process it. Any applicable shipping refund will be assessed based on the circumstances and applicable law.",
  },
  {
    title: "5. Replacements",
    body: "Where a complaint is approved, Koshi Fresh may offer a replacement for the affected product, subject to availability, or another appropriate resolution. If the issue is confirmed to be our responsibility, we will not charge you additional shipping for the replacement.",
  },
  {
    title: "6. Situations that may not qualify",
    body: "A request may not qualify where the concern results from improper storage or handling after delivery, misuse, accidental damage after delivery, or a change of mind. Opened or consumed food products are not ordinarily returnable, except where a genuine product-quality, safety, defect, or wrong-item issue is established. Each complaint is reviewed on its own facts.",
  },
  {
    title: "7. Order cancellation",
    body: "You may request cancellation before an order is packed or dispatched by contacting our support team immediately. Once an order has been handed to the delivery partner, cancellation may no longer be possible. If an eligible prepaid cancellation is approved, the refund will be processed using the applicable refund process.",
  },
  {
    title: "8. Damaged or tampered packages",
    body: "If the parcel appears visibly damaged or tampered with at delivery, take photographs before opening it where possible. You may also record an unboxing video and notify the delivery partner. Please contact Koshi Fresh promptly so we can investigate and assist.",
  },
];

export default function ReturnRefundPolicyPage() {
  return (
    <main className="min-h-screen bg-sand/10 pb-16 pt-16 md:pt-24">
      <section className="mb-10 bg-gradient-to-r from-forest-dark via-forest to-emerald-950 py-14 text-ivory">
        <Container>
          <div className="mx-auto max-w-3xl space-y-4 text-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-gold/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-gold-light">
              <ShieldCheck className="h-4 w-4" /> Customer Care
            </span>
            <h1 className="font-serif text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Return, Refund & Replacement Policy
            </h1>
            <p className="text-sm font-light text-ivory/80">
              Clear support when something is not right with your order.
            </p>
            <p className="text-xs text-ivory/65">Last updated: 17 December 2026</p>
          </div>
        </Container>
      </section>

      <Container>
        <div className="mx-auto max-w-4xl space-y-8">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-sand/70 bg-white p-5 shadow-premium-sm">
              <PackageCheck className="mb-3 h-6 w-6 text-forest" />
              <h2 className="font-semibold text-obsidian">Report an issue</h2>
              <p className="mt-1 text-sm text-stone">Contact us promptly, preferably within 48 hours of delivery.</p>
            </div>
            <div className="rounded-2xl border border-sand/70 bg-white p-5 shadow-premium-sm">
              <RefreshCw className="mb-3 h-6 w-6 text-forest" />
              <h2 className="font-semibold text-obsidian">Fair resolution</h2>
              <p className="mt-1 text-sm text-stone">Eligible cases may receive a refund or replacement after review.</p>
            </div>
            <div className="rounded-2xl border border-sand/70 bg-white p-5 shadow-premium-sm">
              <ShieldCheck className="mb-3 h-6 w-6 text-forest" />
              <h2 className="font-semibold text-obsidian">Food safety</h2>
              <p className="mt-1 text-sm text-stone">Food returns are handled carefully, without limiting your legal rights.</p>
            </div>
          </div>

          <article className="space-y-7 rounded-3xl border border-sand/60 bg-white p-6 font-sans text-sm leading-7 text-stone shadow-premium-sm sm:p-10">
            <p>
              At <strong className="text-forest">Koshi Fresh</strong>, operated by RENUKA Enterprises, we want every order to reach you in good condition. This policy explains how to report an order issue and how refund, replacement, and cancellation requests are reviewed.
            </p>
            {sections.map((section) => (
              <section key={section.title} className="space-y-2">
                <h2 className="border-b border-sand/60 pb-2 font-serif text-xl font-bold text-obsidian">{section.title}</h2>
                <p>{section.body}</p>
              </section>
            ))}
            <section className="space-y-3 border-t border-sand/60 pt-6">
              <h2 className="font-serif text-xl font-bold text-obsidian">9. Contact Koshi Fresh</h2>
              <p>For help with a return, refund, replacement, cancellation, or order concern, contact our customer support team:</p>
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <a href="mailto:support@koshifresh.com" className="inline-flex items-center gap-2 font-semibold text-forest hover:underline">
                  <Mail className="h-4 w-4" /> support@koshifresh.com
                </a>
                <a href="tel:+917079666741" className="inline-flex items-center gap-2 font-semibold text-forest hover:underline">
                  <Phone className="h-4 w-4" /> +91 70796 66741
                </a>
              </div>
              <p className="text-xs text-stone">Website: <Link href="/" className="font-semibold text-forest hover:underline">www.koshifresh.com</Link></p>
            </section>
            <p className="border-t border-sand/60 pt-5 text-xs text-stone">
              This policy is intended to explain our customer-support process and does not exclude, restrict, or replace any rights or remedies available to consumers under applicable Indian law.
            </p>
          </article>
        </div>
      </Container>
    </main>
  );
}
