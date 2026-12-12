"use client";

import * as React from "react";
import Link from "next/link";
import { Star, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import type { ProductReview } from "@/types/product-review";

type Props = {
  productSlug: string;
  initialReviews: ProductReview[];
  initialAverageRating: number;
  initialReviewCount: number;
};

function formatDate(value: string | null) {
  if (!value) return "Recently";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(value));
}

export function ProductReviewSection({ productSlug, initialReviews, initialAverageRating, initialReviewCount }: Props) {
  const { user, loading: authLoading } = useAuth();
  const [reviews, setReviews] = React.useState(initialReviews);
  const [averageRating, setAverageRating] = React.useState(initialAverageRating);
  const [reviewCount, setReviewCount] = React.useState(initialReviewCount);
  const [canReview, setCanReview] = React.useState(false);
  const [hasReviewed, setHasReviewed] = React.useState(false);
  const [reviewStatus, setReviewStatus] = React.useState<string | null>(null);
  const [eligibilityLoading, setEligibilityLoading] = React.useState(true);
  const [eligibilityError, setEligibilityError] = React.useState("");
  const [rating, setRating] = React.useState(5);
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [message, setMessage] = React.useState("");

  const loadReviews = React.useCallback(async () => {
    if (authLoading) return;
    setEligibilityLoading(true);
    setEligibilityError("");
    try {
      const headers: Record<string, string> = {};
      if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
      const response = await fetch(`/api/products/${encodeURIComponent(productSlug)}/reviews`, {
        headers,
        cache: "no-store",
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.message || "Could not load reviews.");
      setReviews(payload.reviews as ProductReview[]);
      setAverageRating(Number(payload.averageRating) || 0);
      setReviewCount(Number(payload.reviewCount) || 0);
      setCanReview(payload.canReview === true);
      setHasReviewed(payload.hasReviewed === true);
      setReviewStatus(typeof payload.reviewStatus === "string" ? payload.reviewStatus : null);
    } catch (cause) {
      setEligibilityError(cause instanceof Error ? cause.message : "Could not check review eligibility.");
    } finally {
      setEligibilityLoading(false);
    }
  }, [authLoading, productSlug, user]);

  React.useEffect(() => { void loadReviews(); }, [loadReviews]);

  const submitReview = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !canReview || submitting) return;
    setSubmitting(true);
    setMessage("");
    setEligibilityError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch(`/api/products/${encodeURIComponent(productSlug)}/reviews`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ rating, title, body }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.message || "Could not submit your review.");
      setHasReviewed(true);
      setCanReview(false);
      setReviewStatus("pending");
      setMessage(payload.message || "Your review has been submitted for approval.");
      setTitle("");
      setBody("");
    } catch (cause) {
      setEligibilityError(cause instanceof Error ? cause.message : "Could not submit your review.");
      await loadReviews();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="reviews" aria-labelledby="product-reviews-heading" className="mb-10 rounded-2xl border border-sand/60 bg-white p-5 shadow-premium-sm sm:p-7">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-sand/60 pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-forest">Customer feedback</p>
          <h2 id="product-reviews-heading" className="mt-1 font-serif text-2xl font-bold text-obsidian">Customer Reviews</h2>
          <p className="mt-1 text-sm text-stone">Reviews from customers whose orders were delivered.</p>
        </div>
        <div className="min-w-28 text-right">
          {reviewCount > 0 ? (
            <>
              <div className="flex items-center justify-end gap-1 text-amber-500" aria-label={`Average rating ${averageRating} out of 5`}>
                <Star className="h-5 w-5 fill-current" />
                <span className="text-2xl font-bold text-obsidian">{averageRating.toFixed(1)}</span>
                <span className="text-xs text-stone">/ 5</span>
              </div>
              <p className="text-xs text-stone">{reviewCount} {reviewCount === 1 ? "review" : "reviews"}</p>
            </>
          ) : <p className="text-sm font-medium text-stone">No reviews yet</p>}
        </div>
      </div>

      <div className="grid gap-7 pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.85fr)]">
        <div>
          <h3 className="font-serif text-lg font-bold text-obsidian">What customers say</h3>
          {reviews.length === 0 ? (
            <p className="mt-3 rounded-xl bg-ivory/60 p-4 text-sm text-stone">No approved reviews yet. Delivered customers can be the first to share their experience.</p>
          ) : (
            <div className="mt-3 divide-y divide-sand/60">
              {reviews.map((review) => (
                <article key={review.id} className="py-4 first:pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 text-amber-500" aria-label={`${review.rating} out of 5 stars`}>
                      {Array.from({ length: 5 }, (_, index) => <Star key={index} className={`h-4 w-4 ${index < review.rating ? "fill-current" : "text-stone/25"}`} />)}
                    </div>
                    <time className="text-xs text-stone" dateTime={review.createdAt ?? undefined}>{formatDate(review.createdAt)}</time>
                  </div>
                  {review.title && <h4 className="mt-2 text-sm font-bold text-obsidian">{review.title}</h4>}
                  <p className="mt-1 whitespace-pre-line text-sm leading-6 text-charcoal">{review.body}</p>
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-stone">
                    <span className="font-semibold text-obsidian">{review.reviewerName}</span>
                    {review.verifiedPurchase && <><span>·</span><ShieldCheck className="h-3.5 w-3.5 text-forest" /><span className="font-semibold text-forest">Verified purchase</span></>}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-sand/60 bg-ivory/40 p-4 sm:p-5">
          <h3 className="font-serif text-lg font-bold text-obsidian">Write a Review</h3>
          <p className="mt-1 text-xs leading-5 text-stone">Only customers with a delivered order for this product can submit a review.</p>

          {message && <p role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
          {eligibilityError && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{eligibilityError}</p>}

          {authLoading || eligibilityLoading ? (
            <p className="mt-4 text-sm text-stone">Checking your review eligibility…</p>
          ) : !user ? (
            <div className="mt-4">
              <p className="text-sm text-stone">Sign in with the account used to place your order to write a review.</p>
              <Link href={`/login?redirect=${encodeURIComponent(`/product/${productSlug}#reviews`)}`} className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-forest px-5 text-sm font-bold text-white hover:bg-forest-light">Sign in to review</Link>
            </div>
          ) : hasReviewed ? (
            <p className="mt-4 rounded-xl border border-forest/15 bg-white p-3 text-sm leading-6 text-forest">
              {reviewStatus === "approved" ? "Thank you. Your review is published on this product." : "Thank you. Your review has been received and is awaiting approval."}
            </p>
          ) : canReview ? (
            <form onSubmit={submitReview} className="mt-4 space-y-4">
              <fieldset>
                <legend className="text-xs font-semibold text-obsidian">Your rating</legend>
                <div className="mt-2 flex items-center gap-1" role="group" aria-label="Choose a rating from 1 to 5 stars">
                  {Array.from({ length: 5 }, (_, index) => {
                    const value = index + 1;
                    return <button key={value} type="button" onClick={() => setRating(value)} aria-label={`${value} star${value === 1 ? "" : "s"}`} aria-pressed={rating === value} className="rounded p-1 text-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest">
                      <Star className={`h-7 w-7 ${value <= rating ? "fill-current" : "text-stone/25"}`} />
                    </button>;
                  })}
                  <span className="ml-2 text-xs font-semibold text-stone">{rating}/5</span>
                </div>
              </fieldset>
              <div>
                <label htmlFor={`review-title-${productSlug}`} className="mb-1 block text-xs font-semibold text-obsidian">Review title <span className="font-normal text-stone">(optional)</span></label>
                <input id={`review-title-${productSlug}`} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={80} placeholder="Sum up your experience" className="min-h-11 w-full rounded-xl border border-sand bg-white px-3 text-sm outline-none focus:border-forest" />
              </div>
              <div>
                <label htmlFor={`review-body-${productSlug}`} className="mb-1 block text-xs font-semibold text-obsidian">Your review</label>
                <textarea id={`review-body-${productSlug}`} value={body} onChange={(event) => setBody(event.target.value)} minLength={20} maxLength={1200} rows={5} required placeholder="Tell others about product quality, taste, packaging or your experience…" className="w-full resize-y rounded-xl border border-sand bg-white p-3 text-sm leading-6 outline-none focus:border-forest" />
                <p className="mt-1 text-right text-[11px] text-stone">{body.length}/1,200 · Minimum 20 characters</p>
              </div>
              <button type="submit" disabled={submitting || body.trim().length < 20} className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-forest px-5 text-sm font-bold text-white transition-colors hover:bg-forest-light disabled:cursor-not-allowed disabled:opacity-50">
                {submitting ? "Submitting review…" : "Submit review"}
              </button>
            </form>
          ) : (
            <p className="mt-4 rounded-xl border border-sand/70 bg-white p-3 text-sm leading-6 text-stone">
              {eligibilityError ? "We could not verify your purchase right now. Please refresh and try again." : "A review option becomes available after this product has been delivered to your account."}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
