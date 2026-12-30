import assert from "node:assert/strict";
import test from "node:test";
import { readApprovedReviewSummary } from "../src/lib/product-review-summary.mjs";

test("product review timeout returns an empty summary promptly", async () => {
  const startedAt = Date.now();
  const summary = await readApprovedReviewSummary(() => new Promise(() => {}), 20);
  assert.deepEqual(summary, { reviews: [], averageRating: 0, reviewCount: 0 });
  assert.ok(Date.now() - startedAt < 150);
});

test("product review read failure returns an empty summary", async () => {
  const summary = await readApprovedReviewSummary(() => Promise.reject(new Error("Firestore unavailable")), 100);
  assert.deepEqual(summary, { reviews: [], averageRating: 0, reviewCount: 0 });
});

test("successful product review reads preserve approved review validation and summary", async () => {
  const snapshot = { docs: [
    { id: "approved-5", data: () => ({ status: "approved", rating: 5, title: "Great", body: "Good", reviewerName: "A", verifiedPurchase: true, createdAt: new Date("2026-01-02T00:00:00Z") }) },
    { id: "approved-3", data: () => ({ status: "approved", rating: 3, title: "Fine", body: "Okay", createdAt: new Date("2026-01-01T00:00:00Z") }) },
    { id: "pending", data: () => ({ status: "pending", rating: 5 }) },
    { id: "invalid", data: () => ({ status: "approved", rating: 6 }) },
  ] };
  const summary = await readApprovedReviewSummary(async () => snapshot);
  assert.equal(summary.reviewCount, 2);
  assert.equal(summary.averageRating, 4);
  assert.deepEqual(summary.reviews.map((review) => review.id), ["approved-5", "approved-3"]);
  assert.equal(summary.reviews[1].reviewerName, "Verified customer");
});
