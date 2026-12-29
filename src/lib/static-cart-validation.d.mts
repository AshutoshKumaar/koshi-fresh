export function validateStaticCart<T>(value: unknown, products: T[], isPublished?: (product: T) => boolean): Array<{
  slug: string; brand: string; variantId: string; name: string; weight: string; weightGrams: number;
  price: number; quantity: number; sku: string; image: string;
}>;
