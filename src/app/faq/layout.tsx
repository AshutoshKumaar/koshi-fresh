import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Frequently Asked Questions",
  description: "Find answers about Koshi Fresh products, delivery, payment options, orders, and tracking.",
  alternates: { canonical: "/faq" },
};

export default function FAQLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
