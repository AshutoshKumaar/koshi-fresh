import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";
import { getCatalogProducts, isProductPublished } from "@/lib/catalog";
import { normalizeOrderStatus } from "@/lib/order-status";
import { getApprovedProductReviews } from "@/lib/product-reviews";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ slug: string }> };

function validSlug(value: string) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function reviewDocumentId(slug: string, uid: string) {
  return createHash("sha256").update(`${slug}:${uid}`).digest("hex");
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

async function getUid(request: Request, required: boolean) {
  const authorization = request.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) {
    if (required) throw new Error("AUTH_REQUIRED");
    return null;
  }
  try {
    return (await getAdminAuth().verifyIdToken(token)).uid;
  } catch {
    if (required) throw new Error("AUTH_INVALID");
    return null;
  }
}

async function findDeliveredPurchase(slug: string, uid: string) {
  const orders = await getAdminDb().collection("orders").where("userId", "==", uid).get();
  for (const orderDoc of orders.docs) {
    const order = orderDoc.data();
    const shipping = record(order.shipping);
    if (normalizeOrderStatus(order.orderStatus ?? shipping.status) !== "delivered") continue;
    const items = Array.isArray(order.items) ? order.items : [];
    const purchased = items.some((value) => record(value).slug === slug);
    if (purchased) return order;
  }
  return null;
}

function displayName(value: unknown) {
  const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!name) return "Verified customer";
  const parts = name.split(" ");
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
}

function responseError(message: string, status: number) {
  return NextResponse.json({ success: false, message }, { status });
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { slug } = await context.params;
    if (!validSlug(slug)) return responseError("Product not found.", 404);

    const summary = await getApprovedProductReviews(slug);
    const uid = await getUid(request, false);
    let canReview = false;
    let hasReviewed = false;
    let reviewStatus: string | null = null;

    if (uid) {
      const db = getAdminDb();
      const reviewRef = db.collection("productReviews").doc(reviewDocumentId(slug, uid));
      const reviewSnapshot = await reviewRef.get();
      reviewStatus = reviewSnapshot.exists && typeof reviewSnapshot.get("status") === "string" ? reviewSnapshot.get("status") as string : null;
      hasReviewed = Boolean(reviewStatus && reviewStatus !== "rejected");
      if (!hasReviewed) canReview = Boolean(await findDeliveredPurchase(slug, uid));
    }

    return NextResponse.json({ success: true, ...summary, canReview, hasReviewed, reviewStatus }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return responseError("Could not load product reviews.", 500);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const uid = await getUid(request, true);
    if (!uid) return responseError("Please sign in to submit a review.", 401);

    const { slug } = await context.params;
    if (!validSlug(slug)) return responseError("Product not found.", 404);

    const products = await getCatalogProducts();
    const product = products.find((entry) => entry.slug === slug);
    if (!product || !isProductPublished(product) || product.storefrontVisible === false) {
      return responseError("This product is not available for reviews.", 404);
    }

    const input = await request.json().catch(() => null) as Record<string, unknown> | null;
    const rating = Number(input?.rating);
    const title = typeof input?.title === "string" ? input.title.trim().replace(/\s+/g, " ") : "";
    const body = typeof input?.body === "string" ? input.body.trim().replace(/\r\n?/g, "\n") : "";
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return responseError("Choose a rating from 1 to 5 stars.", 400);
    if (title.length > 80) return responseError("Review title must be 80 characters or fewer.", 400);
    if (body.length < 20 || body.length > 1200) return responseError("Please write 20 to 1,200 characters about your experience.", 400);

    const order = await findDeliveredPurchase(slug, uid);
    if (!order) return responseError("Only customers with a delivered order for this product can review it.", 403);

    const db = getAdminDb();
    const reviewRef = db.collection("productReviews").doc(reviewDocumentId(slug, uid));
    const customer = record(order.customer);
    const auditRef = db.collection("adminAuditLogs").doc();
    let created = false;

    await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(reviewRef);
      const previousStatus = existing.exists ? existing.get("status") : null;
      if (existing.exists && previousStatus !== "rejected") throw new Error("REVIEW_ALREADY_EXISTS");

      const timestamp = FieldValue.serverTimestamp();
      const reviewData = {
        productSlug: slug,
        productName: product.name,
        productBrand: product.brand,
        userId: uid,
        reviewerName: displayName(customer.name),
        rating,
        title,
        body,
        verifiedPurchase: true,
        status: "pending",
        updatedAt: timestamp,
        ...(existing.exists ? {} : { createdAt: timestamp }),
      };

      if (existing.exists) transaction.set(reviewRef, reviewData, { merge: true });
      else transaction.create(reviewRef, reviewData);
      transaction.create(auditRef, {
        entity: "productReview",
        action: existing.exists ? "resubmit" : "submit",
        actorUid: uid,
        reviewId: reviewRef.id,
        productSlug: slug,
        occurredAt: timestamp,
      });
      created = !existing.exists;
    });

    return NextResponse.json({
      success: true,
      status: "pending",
      message: "Thanks for sharing your experience. Your review is awaiting approval before it appears on the product page.",
    }, { status: created ? 201 : 200 });
  } catch (error) {
    if (error instanceof Error && error.message === "AUTH_REQUIRED") return responseError("Please sign in to submit a review.", 401);
    if (error instanceof Error && error.message === "AUTH_INVALID") return responseError("Your session expired. Please sign in again.", 401);
    if (error instanceof Error && error.message === "REVIEW_ALREADY_EXISTS") return responseError("You have already submitted a review for this product.", 409);
    return responseError(error instanceof Error && error.message.startsWith("Firebase Admin is not configured")
      ? "Review services are temporarily unavailable."
      : error instanceof Error && error.message.includes("20 to 1,200")
        ? error.message
        : "Could not submit your review. Please try again.", 500);
  }
}
