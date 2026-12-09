export interface ProductVariant {
  id: string;
  weight: string; // e.g. "100g", "250g", "500g"
  /** Optional selector label when two catalog SKUs share the same net weight. */
  displayLabel?: string;
  /** Net product weight from the packaged variant, in grams. Packaging allowance is added server-side later. */
  weightGrams: number;
  price?: number;
  originalPrice?: number;
  inStock: boolean;
  active?: boolean;
  /** Catalog stock has not been supplied; do not present this as confirmed out of stock. */
  stockStatus?: "unknown";
}

export interface ProductNutritionFacts {
  energy: string;
  protein: string;
  carbohydrate: string;
  totalSugar: string;
  addedSugar: string;
  dietaryFibre: string;
  totalFat: string;
  saturatedFat: string;
  transFat: string;
  cholesterol: string;
  sodium: string;
}

export interface ProductSpecification {
  label: string;
  value: string;
}

export const MAKHANA_BRANDS = ["Koshi Fresh", "Madhur Phool Makhana", "Krishna Phool Makhana", "Madhuban Phool Makhana"] as const;

export interface Product {
  slug: string;
  /** Admin publication state in the managed Firestore catalog. */
  published?: boolean;
  /** Hide a legacy listing from product discovery while keeping its IDs valid for existing carts and orders. */
  storefrontVisible?: boolean;
  /** Legacy product routes forward to a consolidated, grade-specific listing. */
  legacyRedirectSlug?: string;
  /** This raw makhana listing does not identify a Suta grade in its source data. */
  gradeReview?: boolean;
  /** Listing identity exists, but commercial/product facts still require owner confirmation. */
  catalogStatus?: "review";
  name: string;
  grade?: string;
  subtitle: string;
  /** Customer-facing product brand; the seller/manufacturer can own several brands. */
  brand: string;
  seller: 'Renuka Enterprises';
  category: 'makhana' | 'flour' | 'chocolate' | 'dry-fruits' | 'nuts' | 'seeds' | 'snacks' | 'superfoods' | 'spices' | 'gifts';
  description: string;
  /** Search and category-card summary. */
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[];
  /** Accessible description for the primary product image. */
  imageAlt?: string;
  imageAlts?: string[];
  highlights?: string[];
  specifications?: ProductSpecification[];
  allergens?: string[];
  ingredients?: string;
  storageInstructions?: string;
  shelfLife?: string;
  nutritionFacts?: {
    per100g?: ProductNutritionFacts;
    per20g?: ProductNutritionFacts;
  };
  nutritionalInfo: {
    calories: string;
    protein: string;
    fat: string;
    fiber: string;
  };
  sourcing: string;
  images: string[];
  rating: number;
  reviewsCount: number;
  variants: ProductVariant[];
  badges: string[];
}
