import assert from "node:assert/strict";
import test from "node:test";
import { productStructuredData } from "../src/lib/product-jsonld.mjs";

const product = {
  slug: "raw-makhana",
  name: "Raw Makhana",
  brand: "Koshi Fresh",
  description: "Premium raw fox nuts.",
  images: ["/images/raw-makhana.webp"],
  variants: [
    { id: "KF-RAW-250", weight: "250g", price: 399, active: true, inStock: true },
  ],
};

const reviews = [
  { id: "a", rating: 5, title: "Fresh and crisp", body: "The makhana was fresh, crisp and neatly packed.", reviewerName: "A. S.", createdAt: "2026-12-01T10:00:00.000Z" },
  { id: "b", rating: 4, title: "", body: "Good quality and fast delivery from the store.", reviewerName: "R. K.", createdAt: "2026-12-02T10:00:00.000Z" },
];

test("product JSON-LD omits review properties when there are no approved reviews", () => {
  const data = productStructuredData(product, {}, "https://www.koshifresh.com");
  assert.equal(data["@type"], "Product");
  assert.equal("aggregateRating" in data, false);
  assert.equal("review" in data, false);
});

test("product JSON-LD includes aggregate rating and approved review details", () => {
  const data = productStructuredData(product, {}, "https://www.koshifresh.com", reviews);
  assert.equal(data.aggregateRating["@type"], "AggregateRating");
  assert.equal(data.aggregateRating.ratingValue, 4.5);
  assert.equal(data.aggregateRating.reviewCount, 2);
  assert.equal(data.review.length, 2);
  assert.equal(data.review[0]["@type"], "Review");
  assert.equal(data.review[0].reviewRating.ratingValue, 5);
  assert.equal(data.review[0].author.name, "A. S.");
  assert.equal(data.review[0].datePublished, "2026-12-01");
});

test("product JSON-LD ignores invalid ratings and empty review bodies", () => {
  const data = productStructuredData(product, {}, "https://www.koshifresh.com", [
    ...reviews,
    { rating: 0, body: "Invalid rating", reviewerName: "Test" },
    { rating: 5, body: "   ", reviewerName: "Test" },
  ]);
  assert.equal(data.aggregateRating.reviewCount, 2);
});
