import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact Koshi Fresh Support",
  description: "Contact Koshi Fresh, operated by RENUKA Enterprises in Katihar, Bihar. Find customer support, business address and registration details.",
  alternates: { canonical: "/contact" },
};

export default function ContactLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
