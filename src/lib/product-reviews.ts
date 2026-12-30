import "server-only";

import { getAdminDb } from "@/lib/firebase-admin";
import type { ProductReviewSummary } from "@/types/product-review";
import { readApprovedReviewSummary } from "@/lib/product-review-summary.mjs";

export async function getApprovedProductReviews(productSlug: string): Promise<ProductReviewSummary> {
  return readApprovedReviewSummary(() => getAdminDb()
    .collection("productReviews")
    .where("productSlug", "==", productSlug)
    .limit(200)
    .get());
}
