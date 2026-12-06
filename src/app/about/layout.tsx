import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About Koshi Fresh",
  description: "Learn about the Koshi Fresh catalog of makhana grades, raw and roasted products, flour, and powder.",
  alternates: { canonical: "/about" },
};

export default function AboutLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
