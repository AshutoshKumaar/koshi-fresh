import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Shop Makhana, Flour and Pantry Products",
  description: "Browse Koshi Fresh products, compare listed makhana grades and pack sizes, and check current prices and availability.",
  alternates: { canonical: "/shop" },
};

export default function ShopLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
