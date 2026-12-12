import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About Koshi Fresh",
  description: "Learn about Koshi Fresh, the online food and pantry-products brand operated by RENUKA Enterprises in Katihar, Bihar, and how to find product and business information.",
  alternates: { canonical: "/about" },
};

export default function AboutLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
