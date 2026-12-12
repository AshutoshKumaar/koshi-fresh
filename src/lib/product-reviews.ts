import "server-only";

import { getAdminDb } from "@/lib/firebase-admin";
import type { ProductReview, ProductReviewSummary } from "@/types/product-review";

function dateToIso(value: unknown): string | null {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString();
  if (value && typeof value === "object" && "toDate" in value && typeof (value as { toDate?: unknown }).toDate === "function") {
    const date = (value as { toDate: () => Date }).toDate();
    return Number.isFinite(date.getTime()) ? date.toISOString() : null;
  }
  if (typeof value === "string" && Number.isFinite(Date.parse(value))) return new Date(value).toISOString();
  return null;
}

export async function getApprovedProductReviews(productSlug: string): Promise<ProductReviewSummary> {
  const snapshot = await getAdminDb()
    .collection("productReviews")
    .where("productSlug", "==", productSlug)
    .limit(200)
    .get();

  const approvedReviews: ProductReview[] = snapshot.docs.flatMap((doc) => {
    const data = doc.data();
    const rating = Number(data.rating);
    if (data.status !== "approved" || !Number.isInteger(rating) || rating < 1 || rating > 5) return [];
    return [{
      id: doc.id,
      rating,
      title: typeof data.title === "string" ? data.title : "",
      body: typeof data.body === "string" ? data.body : "",
      reviewerName: typeof data.reviewerName === "string" ? data.reviewerName : "Verified customer",
      verifiedPurchase: data.verifiedPurchase === true,
      createdAt: dateToIso(data.createdAt),
    }];
  }).sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

  const averageRating = approvedReviews.length
    ? Number((approvedReviews.reduce((total, review) => total + review.rating, 0) / approvedReviews.length).toFixed(2))
    : 0;
  const reviewCount = approvedReviews.length;
  const reviews = approvedReviews.slice(0, 50);

  return { reviews, averageRating, reviewCount: reviews.length };
}
