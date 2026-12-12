"use client";

import * as React from "react";
import { Container } from "@/components/ui/container";
import { HelpCircle, ChevronDown, PhoneCall } from "lucide-react";
import Link from "next/link";

export default function FAQPage() {
  const [openIndex, setOpenIndex] = React.useState<number | null>(0);

  const faqs = [
    {
      question: "Who operates Koshi Fresh?",
      answer: "Koshi Fresh is an online food and pantry-products brand operated by RENUKA Enterprises. The business address is Prem Nagar, Anathalay Road, Katihar Sadar, Katihar, Bihar – 854105, India. You can find the phone number and business registration details on our Contact page."
    },
    {
      question: "How do I choose a makhana grade or pack size?",
      answer: "Please check the individual product listing for the grade, available pack sizes, price, and current availability. Options can vary by product and may change as listings are updated."
    },
    {
      question: "Are all products lab-tested?",
      answer: "We do not make a blanket lab-testing claim for every product or batch. Where a test report is available for a specific product or batch, contact customer support to ask about the relevant documentation before ordering."
    },
    {
      question: "How long will my order take to arrive?",
      answer: "Delivery timelines can vary by destination, courier serviceability, and order status. Please use the delivery estimate shown for your order where available and check your order-tracking updates for the latest information."
    },
    {
      question: "How should I store raw and roasted makhana?",
      answer: "Store makhana in a cool, dry place away from direct sunlight. After opening, keep it in an airtight container and follow any storage instructions printed on the pack."
    },
    {
      question: "How can I ask about bulk or corporate orders?",
      answer: "For bulk, wholesale, or corporate enquiries, contact our team using the phone number or email address shown on the Contact page."
    }
  ];

  return (
    <div className="pt-16 pb-12 bg-sand/10 min-h-screen md:pt-24 md:pb-20">
      <div className="bg-gradient-to-r from-forest-dark via-forest to-emerald-950 text-ivory py-14 mb-10">
        <Container>
          <div className="max-w-2xl text-center mx-auto space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold/20 text-gold-light text-xs font-sans font-bold uppercase tracking-wider">
              <HelpCircle className="h-3.5 w-3.5" /> Customer Care FAQ
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-white tracking-tight">
              Frequently Asked Questions
            </h1>
            <p className="text-ivory/80 text-sm font-light">
              Find answers about our business, product listings, orders, and delivery. Contact our team if you need more information.
            </p>
          </div>
        </Container>
      </div>

      <Container>
        <div className="max-w-3xl mx-auto space-y-4 mb-14">
          {faqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-sand/60 overflow-hidden shadow-premium-sm transition-all"
              >
                <button
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="w-full p-5 sm:p-6 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-sand/10 transition-colors"
                >
                  <span className="font-serif font-bold text-obsidian text-base sm:text-lg">
                    {faq.question}
                  </span>
                  <ChevronDown className={`h-5 w-5 text-forest shrink-0 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} />
                </button>

                {isOpen && (
                  <div className="px-5 pb-6 pt-1 text-stone text-xs sm:text-sm font-light leading-relaxed border-t border-sand/40">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="max-w-xl mx-auto bg-white p-6 rounded-2xl border border-sand/60 text-center space-y-3 shadow-premium-sm">
          <PhoneCall className="h-6 w-6 text-forest mx-auto" />
          <h3 className="font-serif text-lg font-bold text-obsidian">Still have questions?</h3>
          <p className="text-stone text-xs font-light">
            Call our customer care team at <a href="tel:+917079666741" className="font-semibold text-forest">+91 70796 66741</a> or use the Contact page.
          </p>
          <Link
            href="/contact"
            className="inline-block px-5 py-2 bg-forest text-white text-xs font-sans font-bold rounded-xl hover:bg-forest-light transition-colors"
          >
            Contact Customer Care
          </Link>
        </div>
      </Container>
    </div>
  );
}
