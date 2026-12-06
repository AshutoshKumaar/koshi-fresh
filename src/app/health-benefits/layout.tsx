import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Makhana Nutrition Information",
  description: "Read general makhana nutrition information and review product details on individual Koshi Fresh listings.",
  alternates: { canonical: "/health-benefits" },
};

export default function HealthBenefitsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
