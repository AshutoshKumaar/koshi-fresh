"use client";

import * as React from "react";
import Link from "next/link";
import { Check, RefreshCw, ShieldCheck, Star, X } from "lucide-react";
import { Container } from "@/components/ui/container";
import { useAuth } from "@/context/auth-context";

type PendingReview = {
  id: string;
  productSlug: string;
  productName: string;
  reviewerName: string;
  rating: number;
  title: string;
  body: string;
  verifiedPurchase: boolean;
  createdAt: string | null;
};

const dateLabel = (value: string | null) => value
  ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
  : "Date unavailable";

export default function AdminReviewsPage() {
  const { user } = useAuth();
  const [reviews, setReviews] = React.useState<PendingReview[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState("");
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");

  const loadReviews = React.useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/reviews", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.message || "Could not load reviews.");
      setReviews(payload.reviews as PendingReview[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load reviews.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  React.useEffect(() => { void loadReviews(); }, [loadReviews]);

  const moderate = async (reviewId: string, status: "approved" | "rejected") => {
    if (!user) return;
    setBusyId(reviewId);
    setError("");
    setNotice("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/reviews", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId, status }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.message || "Could not update review.");
      setReviews((current) => current.filter((review) => review.id !== reviewId));
      setNotice(status === "approved" ? "Review approved and published." : "Review rejected.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update review.");
    } finally {
      setBusyId("");
    }
  };

  return (
    <main className="min-h-screen bg-sand/10 pb-20 pt-28">
      <Container>
        <div className="mx-auto max-w-5xl space-y-6">
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-forest">Koshi Fresh · Storefront quality</p>
              <h1 className="mt-2 font-serif text-3xl font-bold text-obsidian sm:text-4xl">Product reviews</h1>
              <p className="mt-2 text-sm text-stone">All signed-in customers can submit reviews, whether or not they placed an order.</p>
            </div>
            <button type="button" onClick={() => void loadReviews()} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sand bg-white px-4 text-sm font-semibold text-forest disabled:opacity-50">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
          </header>

          <div className="flex items-center gap-3 rounded-2xl border border-forest/15 bg-white p-4 text-sm text-stone">
            <ShieldCheck className="h-5 w-5 shrink-0 text-forest" />
            Reviews appear publicly and in product structured data only after approval.
          </div>

          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-sand/70 bg-white p-12 text-sm text-forest">
              <RefreshCw className="h-4 w-4 animate-spin" /> Loading pending reviews…
            </div>
          ) : reviews.length === 0 ? (
            <div className="rounded-2xl border border-sand/70 bg-white p-12 text-center">
              <ShieldCheck className="mx-auto h-8 w-8 text-forest" />
              <p className="mt-3 font-semibold text-obsidian">No pending reviews</p>
              <p className="mt-1 text-sm text-stone">New customer reviews will appear here for approval.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {reviews.map((review) => (
                <article key={review.id} className="rounded-2xl border border-sand/70 bg-white p-5 shadow-premium-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <Link href={`/product/${review.productSlug}`} target="_blank" className="font-serif text-lg font-bold text-forest hover:underline">{review.productName}</Link>
                      <p className="mt-1 text-xs text-stone">{review.reviewerName} · {dateLabel(review.createdAt)} · {review.verifiedPurchase ? "Verified purchase" : "Customer review"}</p>
                    </div>
                    <div className="inline-flex items-center gap-1 text-sm font-bold text-amber-600" aria-label={`${review.rating} out of 5 stars`}>
                      {Array.from({ length: 5 }, (_, index) => <Star key={index} className={`h-4 w-4 ${index < review.rating ? "fill-current" : "text-stone/25"}`} />)}
                      <span className="ml-1">{review.rating}/5</span>
                    </div>
                  </div>
                  {review.title && <h2 className="mt-4 font-semibold text-obsidian">{review.title}</h2>}
                  <p className="mt-2 whitespace-pre-line text-sm leading-6 text-charcoal">{review.body}</p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button type="button" onClick={() => void moderate(review.id, "approved")} disabled={Boolean(busyId)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-forest px-4 text-sm font-bold text-white disabled:opacity-50">
                      <Check className="h-4 w-4" /> {busyId === review.id ? "Saving…" : "Approve & publish"}
                    </button>
                    <button type="button" onClick={() => void moderate(review.id, "rejected")} disabled={Boolean(busyId)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-red-200 px-4 text-sm font-semibold text-red-700 disabled:opacity-50">
                      <X className="h-4 w-4" /> Reject
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </Container>
    </main>
  );
}
