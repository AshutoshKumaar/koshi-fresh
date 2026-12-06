import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Makhana, Flour and Powder Categories",
  description: "Explore makhana grades, raw and roasted products, flour, powder, and other categories in the Koshi Fresh catalog.",
  alternates: { canonical: "/categories" },
};

export default function CategoriesLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
