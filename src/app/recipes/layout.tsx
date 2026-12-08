import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Makhana Recipes",
  description: "Browse recipe ideas featuring makhana and products from the Koshi Fresh catalog.",
  alternates: { canonical: "/recipes" },
};

export default function RecipesLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
