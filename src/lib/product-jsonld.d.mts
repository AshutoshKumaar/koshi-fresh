import type { Product } from "@/types/shop";
export function productStructuredData(product: Product, availabilityBySku: Record<string, "available" | "out_of_stock" | "unverified">, siteUrl: string): Record<string, unknown> | null;
