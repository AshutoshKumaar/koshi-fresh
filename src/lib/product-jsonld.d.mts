import type { Product } from "@/types/shop";

type ReviewInput = {
  id: string;
  rating: number;
  title: string;
  body: string;
  reviewerName: string;
  verifiedPurchase: boolean;
  createdAt: string | null;
};

export function productStructuredData(
  product: Product,
  availabilityBySku: Record<string, "available" | "out_of_stock" | "unverified">,
  siteUrl: string,
  reviews?: ReviewInput[],
): Record<string, unknown> | null;
