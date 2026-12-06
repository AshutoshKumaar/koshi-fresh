import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact Koshi Fresh Support",
  description: "Contact Koshi Fresh support for questions about products, delivery, or order tracking.",
  alternates: { canonical: "/contact" },
};

export default function ContactLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
