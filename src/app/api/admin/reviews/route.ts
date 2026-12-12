import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { AdminAccessError, requireAdmin } from "@/lib/admin-access";
import { getAdminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function dateToIso(value: unknown): string | null {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString();
  if (value && typeof value === "object" && "toDate" in value && typeof (value as { toDate?: unknown }).toDate === "function") {
    const date = (value as { toDate: () => Date }).toDate();
    return Number.isFinite(date.getTime()) ? date.toISOString() : null;
  }
  return null;
}

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const snapshot = await getAdminDb().collection("productReviews").where("status", "==", "pending").limit(200).get();
    const reviews = snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        productSlug: data.productSlug,
        productName: data.productName,
        reviewerName: data.reviewerName,
        rating: data.rating,
        title: data.title,
        body: data.body,
        verifiedPurchase: data.verifiedPurchase === true,
        createdAt: dateToIso(data.createdAt),
      };
    }).sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
    return NextResponse.json({ success: true, reviews }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof AdminAccessError ? error.message : "Could not load reviews." }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const input = await request.json().catch(() => null) as { reviewId?: unknown; status?: unknown } | null;
    const reviewId = typeof input?.reviewId === "string" ? input.reviewId : "";
    const status = input?.status === "approved" || input?.status === "rejected" ? input.status : null;
    if (!/^[a-f0-9]{64}$/.test(reviewId) || !status) {
      return NextResponse.json({ success: false, message: "Choose a valid review and moderation action." }, { status: 400 });
    }

    const db = getAdminDb();
    const reviewRef = db.collection("productReviews").doc(reviewId);
    const auditRef = db.collection("adminAuditLogs").doc();
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(reviewRef);
      if (!snapshot.exists) throw new Error("REVIEW_NOT_FOUND");
      if (snapshot.get("status") !== "pending") throw new Error("REVIEW_NOT_PENDING");
      const timestamp = FieldValue.serverTimestamp();
      transaction.update(reviewRef, { status, reviewedAt: timestamp, reviewedBy: admin.uid, updatedAt: timestamp });
      transaction.create(auditRef, {
        entity: "productReview",
        action: status,
        actorUid: admin.uid,
        reviewId,
        productSlug: snapshot.get("productSlug") ?? null,
        occurredAt: timestamp,
      });
    });

    return NextResponse.json({ success: true, status, message: status === "approved" ? "Review approved and published." : "Review rejected." });
  } catch (error) {
    if (error instanceof Error && error.message === "REVIEW_NOT_FOUND") return NextResponse.json({ success: false, message: "Review not found." }, { status: 404 });
    if (error instanceof Error && error.message === "REVIEW_NOT_PENDING") return NextResponse.json({ success: false, message: "This review has already been moderated. Refresh the queue." }, { status: 409 });
    const status = error instanceof AdminAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof AdminAccessError ? error.message : "Could not update review status." }, { status });
  }
}
