import { readWithDeadline } from "./firestore-read-timeout.mjs";

const EMPTY_REVIEW_SUMMARY = Object.freeze({ reviews: [], averageRating: 0, reviewCount: 0 });

function dateToIso(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString();
  if (value && typeof value === "object" && typeof value.toDate === "function") {
    const date = value.toDate();
    return date instanceof Date && Number.isFinite(date.getTime()) ? date.toISOString() : null;
  }
  return typeof value === "string" && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
}

export async function readApprovedReviewSummary(readSnapshot, timeoutMs = 900) {
  const result = await readWithDeadline(readSnapshot, timeoutMs);
  if (result.kind !== "value") return EMPTY_REVIEW_SUMMARY;

  const approvedReviews = result.value.docs.flatMap((doc) => {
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

  const reviewCount = approvedReviews.length;
  return {
    reviews: approvedReviews.slice(0, 50),
    averageRating: reviewCount ? Number((approvedReviews.reduce((total, review) => total + review.rating, 0) / reviewCount).toFixed(2)) : 0,
    reviewCount,
  };
}
