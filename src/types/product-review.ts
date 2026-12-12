export type ProductReview = {
  id: string;
  rating: number;
  title: string;
  body: string;
  reviewerName: string;
  verifiedPurchase: boolean;
  createdAt: string | null;
};

export type ProductReviewSummary = {
  reviews: ProductReview[];
  averageRating: number;
  reviewCount: number;
};
