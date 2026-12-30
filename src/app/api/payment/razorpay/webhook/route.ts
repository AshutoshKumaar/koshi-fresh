import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase-admin";
import {
  applyCapturedPayment,
  constantTimeHexEqual, failPaymentAndReleaseReservation, razorpayRequest, webhookSignature,
} from "@/lib/razorpay";
import {
  classifyRazorpayOrderSchema, razorpayOrderMatchesInternalId, razorpayPaymentMatchesExpected,
  resolveInternalOrderIdFromRazorpayOrder,
} from "@/lib/order-lifecycle.mjs";
import { applyRefundWebhookInTransaction } from "@/lib/refund-lifecycle.mjs";
import { applyLegacyCapturedPaymentInTransaction, applyLegacyPaymentFailureInTransaction } from "@/lib/payment-compatibility.mjs";
import { reconcileExpiredPrepaidOrder } from "@/lib/payment-expiry";

export const runtime = "nodejs";

type RazorpayEntity = {
  id?: string; order_id?: string; payment_id?: string; amount?: number; currency?: string;
  status?: string; notes?: Record<string, string>; error_reason?: string;
};
type ProviderOrder = RazorpayEntity & { receipt?: string; notes?: Record<string, string> };

function webhookEventRef(db: ReturnType<typeof getAdminDb>, eventId: string) {
  return db.collection("razorpayWebhookEvents").doc(createHash("sha256").update(eventId).digest("hex"));
}

async function recordManualReview(db: ReturnType<typeof getAdminDb>, eventRef: ReturnType<typeof webhookEventRef>, event: string, providerOrderId: string, reason: string) {
  await db.runTransaction(async (transaction) => {
    const existing = await transaction.get(eventRef);
    if (existing.exists) return;
    transaction.create(eventRef, { event, state: "manual_review", providerOrderId, reason, receivedAt: FieldValue.serverTimestamp() });
  });
  return NextResponse.json({ success: true, manualReview: true });
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-razorpay-signature") || "";
    if (!constantTimeHexEqual(webhookSignature(rawBody), signature)) return NextResponse.json({ success: false, message: "Invalid webhook signature." }, { status: 401 });
    const eventId = request.headers.get("x-razorpay-event-id") || createHash("sha256").update(rawBody).digest("hex");
    const payload = JSON.parse(rawBody) as { event?: string; payload?: { payment?: { entity?: RazorpayEntity }; order?: { entity?: RazorpayEntity }; refund?: { entity?: RazorpayEntity } } };
    const event = payload.event;
    if (!event) return NextResponse.json({ success: true, ignored: true });

    const db = getAdminDb();
    const eventRef = webhookEventRef(db, eventId);

    if (["refund.created", "refund.processed", "refund.failed"].includes(event)) {
      const refund = payload.payload?.refund?.entity;
      if (!refund?.id || !refund.payment_id || !Number.isSafeInteger(refund.amount) || !refund.currency || !refund.status) return NextResponse.json({ success: false, message: "Refund event is incomplete." }, { status: 400 });
      const matches = await db.collection("paymentRefunds").where("refundId", "==", refund.id).limit(2).get();
      if (matches.size !== 1) return NextResponse.json({ success: true, manualReview: matches.size > 1, ignored: matches.empty });
      const refundRef = matches.docs[0].ref;
      const orderId = matches.docs[0].id;
      const orderRef = db.collection("orders").doc(orderId);
      const result = await db.runTransaction((transaction) => applyRefundWebhookInTransaction(transaction, { eventRef, refundRef, orderRef, event, refund }));
      return result.accepted ? NextResponse.json({ success: true, duplicate: result.duplicate }) : NextResponse.json({ success: false, message: "Refund event does not match the recorded order, payment, or amount." }, { status: 409 });
    }

    if (!["payment.captured", "payment.failed", "order.paid"].includes(event)) return NextResponse.json({ success: true, ignored: true });
    const paymentEntity = payload.payload?.payment?.entity;
    const orderEntity = payload.payload?.order?.entity;
    const providerOrderId = paymentEntity?.order_id || orderEntity?.id;
    if (!providerOrderId) return NextResponse.json({ success: false, message: "Payment event has no Razorpay order ID." }, { status: 400 });

    const providerOrder = await razorpayRequest<ProviderOrder>(`/orders/${encodeURIComponent(providerOrderId)}`);
    const correlation = resolveInternalOrderIdFromRazorpayOrder(providerOrder);
    if (!correlation.ok || providerOrder.id !== providerOrderId) return recordManualReview(db, eventRef, event, providerOrderId, correlation.reason === "ambiguous" ? "Provider order metadata conflicts." : "No unique internal order ID in provider order metadata.");
    const orderRef = db.collection("orders").doc(correlation.orderId);
    const orderSnapshot = await orderRef.get();
    if (!orderSnapshot.exists) return recordManualReview(db, eventRef, event, providerOrderId, "Provider metadata references no existing internal order.");
    const orderData = orderSnapshot.data() ?? {};
    const schema = classifyRazorpayOrderSchema(orderData);
    const payment = orderData.payment && typeof orderData.payment === "object" ? orderData.payment as Record<string, unknown> : {};
    const storedProviderOrderId = typeof payment.razorpayOrderId === "string" ? payment.razorpayOrderId : "";
    if (storedProviderOrderId && storedProviderOrderId !== providerOrderId) return recordManualReview(db, eventRef, event, providerOrderId, "Internal order is already linked to a different Razorpay order.");
    if (schema === "cod") return recordManualReview(db, eventRef, event, providerOrderId, "Razorpay event referenced a COD order.");
    if (schema === "current" && (payment.method !== "razorpay" || !razorpayOrderMatchesInternalId(providerOrder, providerOrderId, correlation.orderId))) {
      return recordManualReview(db, eventRef, event, providerOrderId, "Current order requires matching Razorpay notes and payment method.");
    }
    if (schema !== "current" && schema !== "legacy") return recordManualReview(db, eventRef, event, providerOrderId, "Internal order schema or payment method is not safely recognized.");
    if (schema === "legacy" && !["notes", "receipt"].includes(correlation.reason)) return recordManualReview(db, eventRef, event, providerOrderId, "Legacy correlation is not supported.");

    const expectedAmount = Math.round(Number((orderData.pricing as Record<string, unknown> | undefined)?.total) * 100);
    if (!Number.isSafeInteger(expectedAmount) || expectedAmount <= 0 || providerOrder.amount !== expectedAmount || providerOrder.currency !== "INR") {
      return recordManualReview(db, eventRef, event, providerOrderId, "Razorpay order amount or currency does not match the saved order.");
    }

    const capturedEvent = event === "payment.captured" && paymentEntity?.status === "captured";
    if (!capturedEvent) {
      const expiryState = await reconcileExpiredPrepaidOrder(orderRef);
      if (expiryState === "pending" || expiryState === "unresolved" || expiryState === "manual_review") {
        return recordManualReview(db, eventRef, event, providerOrderId, "Expired payment could not be reconciled safely.");
      }
    }

    let confirmedPayment = paymentEntity;
    if (event === "order.paid" || event === "payment.failed") {
      const payments = await razorpayRequest<{ items?: RazorpayEntity[] }>(`/orders/${encodeURIComponent(providerOrderId)}/payments`);
      const captured = payments.items?.find((item) => item.status === "captured" && item.order_id === providerOrderId);
      if (captured) confirmedPayment = captured;
      else if (event === "order.paid") return recordManualReview(db, eventRef, event, providerOrderId, "order.paid did not resolve to a captured payment.");
    }

    if (confirmedPayment?.id && confirmedPayment.status === "captured") {
      if (!razorpayPaymentMatchesExpected(confirmedPayment, { paymentId: confirmedPayment.id, providerOrderId, amountPaise: expectedAmount, internalOrderId: correlation.orderId })) {
        return recordManualReview(db, eventRef, event, providerOrderId, "Captured payment ID, amount, currency, status, or order correlation mismatched.");
      }
      const result = await db.runTransaction(async (transaction) => {
        const [eventSnapshot, currentSnapshot] = await Promise.all([transaction.get(eventRef), transaction.get(orderRef)]);
        if (eventSnapshot.exists) return { state: "duplicate_event" };
        if (!currentSnapshot.exists) {
          transaction.create(eventRef, { event, state: "manual_review", providerOrderId, reason: "Order disappeared before update.", receivedAt: FieldValue.serverTimestamp() });
          return { state: "manual_review" };
        }
        const current = currentSnapshot.data() ?? {};
        const currentPayment = current.payment && typeof current.payment === "object" ? current.payment as Record<string, unknown> : {};
        if (currentPayment.razorpayOrderId && currentPayment.razorpayOrderId !== providerOrderId) {
          transaction.create(eventRef, { event, state: "manual_review", providerOrderId, orderId: orderRef.id, reason: "Order link changed before update.", receivedAt: FieldValue.serverTimestamp() });
          return { state: "manual_review" };
        }
        const currentSchema = classifyRazorpayOrderSchema(current);
        const applied: { applied: boolean; duplicate: boolean; samePayment?: boolean; manualReview?: boolean; reason?: string } = currentSchema === "legacy"
          ? await applyLegacyCapturedPaymentInTransaction(transaction, orderRef, current, confirmedPayment!.id!, providerOrderId)
          : currentSchema === "current" && currentPayment.method === "razorpay"
            ? await applyCapturedPayment(transaction, orderRef, current, confirmedPayment!.id!, providerOrderId)
            : { applied: false, duplicate: false, reason: "schema_changed" };
        const state = applied.samePayment ? (applied.manualReview ? "duplicate_payment_review" : "duplicate_payment") : applied.duplicate ? "duplicate_payment_review" : applied.applied && !applied.manualReview ? "processed" : "manual_review";
        transaction.create(eventRef, { event, state, orderId: orderRef.id, paymentId: confirmedPayment!.id, providerOrderId, ...(state === "manual_review" ? { reason: applied.reason || "Payment could not be safely applied." } : {}), receivedAt: FieldValue.serverTimestamp() });
        return { state };
      });
      return NextResponse.json({ success: true, duplicate: result.state === "duplicate_event" || result.state === "duplicate_payment", manualReview: result.state === "manual_review" || result.state === "duplicate_payment_review" });
    }

    if (event === "payment.failed" && paymentEntity?.id && paymentEntity.status === "failed" && razorpayPaymentMatchesExpected(paymentEntity, { paymentId: paymentEntity.id, providerOrderId, amountPaise: expectedAmount, internalOrderId: correlation.orderId })) {
      const result = await db.runTransaction(async (transaction) => {
        const [eventSnapshot, currentSnapshot] = await Promise.all([transaction.get(eventRef), transaction.get(orderRef)]);
        if (eventSnapshot.exists) return "duplicate_event";
        if (!currentSnapshot.exists) return "missing";
        const current = currentSnapshot.data() ?? {};
        const currentSchema = classifyRazorpayOrderSchema(current);
        const currentPayment = current.payment && typeof current.payment === "object" ? current.payment as Record<string, unknown> : {};
        if (currentPayment.razorpayOrderId && currentPayment.razorpayOrderId !== providerOrderId) {
          transaction.create(eventRef, { event, state: "manual_review", providerOrderId, orderId: orderRef.id, reason: "Order link changed before failure update.", receivedAt: FieldValue.serverTimestamp() });
          return "manual_review";
        }
        const applied = currentSchema === "legacy"
          ? await applyLegacyPaymentFailureInTransaction(transaction, orderRef, current, paymentEntity.error_reason || "Razorpay reported payment failure")
          : currentSchema === "current"
            ? await failPaymentAndReleaseReservation(transaction, orderRef, current, paymentEntity.error_reason || "Razorpay reported payment failure")
            : false;
        transaction.create(eventRef, { event, state: applied ? "processed_failure" : "manual_review", orderId: orderRef.id, paymentId: paymentEntity.id, providerOrderId, ...(!applied ? { reason: "Order state did not allow a safe failure transition." } : {}), receivedAt: FieldValue.serverTimestamp() });
        return applied ? "processed_failure" : "manual_review";
      });
      return NextResponse.json({ success: true, duplicate: result === "duplicate_event", manualReview: result === "manual_review" });
    }

    return recordManualReview(db, eventRef, event, providerOrderId, "Payment event was not a verified capture or supported failure.");
  } catch (error) {
    console.error("Razorpay webhook processing failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ success: false, message: "Webhook processing failed." }, { status: 500 });
  }
}
