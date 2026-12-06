import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { AdminAccessError, requireAdmin } from "@/lib/admin-access";
import { getAdminDb } from "@/lib/firebase-admin";
import { exactFullRefundAmount, normalizeRefundStatus, reserveRefundRequestInTransaction } from "@/lib/refund-lifecycle.mjs";
import { razorpayRequest } from "@/lib/razorpay";

export const runtime = "nodejs";

type ProviderPayment = { id?: string; status?: string; amount?: number; currency?: string };
type ProviderRefund = { id?: string; payment_id?: string; amount?: number; currency?: string; status?: string; receipt?: string; notes?: Record<string, string>; error_reason?: string };

function validOrderId(value: string) { return Boolean(value) && value.length <= 160 && !/[/\.\[\]#?]/.test(value); }

export async function GET(request: Request, context: { params: Promise<{ orderId: string }> }) {
  try {
    await requireAdmin(request);
    const { orderId } = await context.params;
    if (!validOrderId(orderId)) return NextResponse.json({ success: false, message: "Order not found." }, { status: 404 });
    const db = getAdminDb();
    const [orderSnapshot, refundSnapshot] = await Promise.all([
      db.collection("orders").doc(orderId).get(), db.collection("paymentRefunds").doc(orderId).get(),
    ]);
    if (!orderSnapshot.exists) return NextResponse.json({ success: false, message: "Order not found." }, { status: 404 });
    if (!refundSnapshot.exists) return NextResponse.json({ success: true, refund: null });
    const saved = refundSnapshot.data() ?? {};
    const paymentId = typeof saved.paymentId === "string" ? saved.paymentId : "";
    let providerRefund: ProviderRefund | undefined;
    if (saved.refundId && typeof saved.refundId === "string") {
      providerRefund = await razorpayRequest<ProviderRefund>(`/refunds/${encodeURIComponent(saved.refundId)}`);
    } else if (["unknown", "requesting"].includes(saved.status) && paymentId) {
      const refunds = await razorpayRequest<{ items?: ProviderRefund[] }>(`/payments/${encodeURIComponent(paymentId)}/refunds`);
      providerRefund = refunds.items?.find((refund) => refund.receipt === saved.idempotencyKey && refund.amount === saved.amountPaise && refund.currency === "INR");
    }
    if (providerRefund?.id) await saveRefundState(orderId, providerRefund.id, paymentId, providerRefund);
    const latest = (await refundSnapshot.ref.get()).data() ?? {};
    return NextResponse.json({ success: true, refund: { id: latest.refundId ?? null, status: latest.status ?? "unknown", amount: latest.amount ?? null, requestedAt: latest.requestedAt?.toDate?.()?.toISOString?.() ?? null, updatedAt: latest.updatedAt?.toDate?.()?.toISOString?.() ?? null, failureReason: latest.failureReason ?? null }, cancellation: orderSnapshot.get("cancellationRequest") ?? null, inventoryRestock: orderSnapshot.get("inventoryRestock") ?? { status: "pending" } });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 502;
    return NextResponse.json({ success: false, message: error instanceof AdminAccessError ? error.message : "Could not reconcile Razorpay refund status." }, { status });
  }
}

async function saveRefundState(orderId: string, refundId: string, paymentId: string, providerRefund: ProviderRefund) {
  const db = getAdminDb();
  const orderRef = db.collection("orders").doc(orderId);
  const refundRef = db.collection("paymentRefunds").doc(orderId);
  const status = normalizeRefundStatus(providerRefund.status);
  await db.runTransaction(async (transaction) => {
    const [orderSnapshot, refundSnapshot] = await Promise.all([transaction.get(orderRef), transaction.get(refundRef)]);
    if (!orderSnapshot.exists || !refundSnapshot.exists) throw new Error("Refund request could not be reconciled.");
    const order = orderSnapshot.data() ?? {};
    const prior = refundSnapshot.data() ?? {};
    if (prior.paymentId !== paymentId || (prior.refundId && prior.refundId !== refundId) || providerRefund.payment_id !== paymentId || providerRefund.id !== refundId || providerRefund.amount !== prior.amountPaise || providerRefund.currency !== "INR") throw new Error("Razorpay refund does not match this order.");
    if (["processed", "failed"].includes(prior.status as string)) return;
    const nextOrderStatus = status === "processed" ? "cancelled" : status === "failed" ? (order.cancellationRequest as Record<string, unknown> | undefined)?.previousOrderStatus ?? "confirmed" : "cancellation_pending";
    const cancellationStatus = status === "processed" ? "approved" : status === "failed" ? "refund_failed" : "pending_refund";
    const changedAt = FieldValue.serverTimestamp();
    transaction.update(refundRef, {
      refundId, status, failureReason: status === "failed" ? providerRefund.error_reason ?? "Razorpay marked the refund failed" : null,
      updatedAt: changedAt, ...(status === "processed" ? { processedAt: changedAt } : {}),
      ...(status === "failed" ? { failedAt: changedAt } : {}),
    });
    transaction.update(orderRef, {
      "payment.refundId": refundId, "payment.refundAmount": prior.amount, "payment.refundStatus": status,
      "payment.refundUpdatedAt": changedAt,
      ...(status === "processed" ? { "payment.status": "refunded", paymentStatus: "REFUNDED", "payment.refundedAt": changedAt } : {}),
      ...(status === "failed" ? { "payment.refundFailureReason": providerRefund.error_reason ?? "Razorpay marked the refund failed" } : {}),
      orderStatus: nextOrderStatus, "fulfillment.status": nextOrderStatus,
      "cancellationRequest.status": cancellationStatus,
      "cancellationRequest.updatedAt": changedAt,
      statusHistory: FieldValue.arrayUnion({ status: status === "processed" ? "cancelled" : status === "failed" ? "refund_failed" : "refund_pending", timestamp: new Date(), note: `Razorpay refund ${status}` }),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
}

export async function POST(request: Request, context: { params: Promise<{ orderId: string }> }) {
  try {
    const admin = await requireAdmin(request);
    const { orderId } = await context.params;
    if (!validOrderId(orderId)) return NextResponse.json({ success: false, message: "Order not found." }, { status: 404 });
    const body = await request.json().catch(() => null) as { physicallyConfirmed?: unknown } | null;
    if (body?.physicallyConfirmed !== true) return NextResponse.json({ success: false, message: "Confirm the undelivered items are physically present and can be returned to verified sellable stock." }, { status: 400 });
    const db = getAdminDb();
    const orderRef = db.collection("orders").doc(orderId);
    const refundRef = db.collection("paymentRefunds").doc(orderId);
    let amountPaise = 0;
    let paymentId = "";
    let idempotencyKey = "";
    let createdRequest = false;
    let refundSubmissionStarted = false;
    await db.runTransaction(async (transaction) => {
      const result = await reserveRefundRequestInTransaction(transaction, { orderRef, refundRef, orderId, adminUid: admin.uid, now: FieldValue.serverTimestamp() });
      if (result.ok !== true || typeof result.amountPaise !== "number" || typeof result.paymentId !== "string" || typeof result.idempotencyKey !== "string") throw new Error(result.reason === "not_found" ? "Order not found." : result.reason === "already_exists" ? "A refund request already exists for this order. Refresh the order or reconcile its current Razorpay refund; do not submit another request." : result.reason === "already_dispatched" ? "Cancellation is unavailable after shipment creation or dispatch." : result.reason === "cancellation_in_progress" ? "A cancellation request is already in progress." : "This prepaid order is not eligible for cancellation and refund.");
      amountPaise = result.amountPaise;
      paymentId = result.paymentId;
      idempotencyKey = result.idempotencyKey;
      createdRequest = true;
    });
    if (!createdRequest) return NextResponse.json({ success: false, message: "A refund request already exists." }, { status: 409 });

    try {
      const payment = await razorpayRequest<ProviderPayment>(`/payments/${encodeURIComponent(paymentId)}`);
      if (payment.id !== paymentId || payment.status !== "captured" || payment.currency !== "INR" || payment.amount !== amountPaise) throw new Error("Captured Razorpay payment does not match the exact order amount and currency.");
      const existing = await razorpayRequest<{ items?: ProviderRefund[] }>(`/payments/${encodeURIComponent(paymentId)}/refunds`);
      const amountCheck = exactFullRefundAmount({ amount: amountPaise, capturedAmount: payment.amount, orderTotal: amountPaise, priorRefunds: existing.items ?? [] });
      if (!amountCheck.ok) throw new Error("The payment has an existing refund or the exact refundable amount does not match the order total.");
      refundSubmissionStarted = true;
      const providerRefund = await razorpayRequest<ProviderRefund>(`/payments/${encodeURIComponent(paymentId)}/refund`, {
        method: "POST",
        headers: { "X-Refund-Idempotency": idempotencyKey },
        body: JSON.stringify({ amount: amountPaise, receipt: idempotencyKey, notes: { koshi_order_id: orderId } }),
      });
      if (providerRefund.payment_id !== paymentId || providerRefund.amount !== amountPaise || providerRefund.currency !== "INR" || typeof providerRefund.id !== "string") throw new Error("Razorpay returned a refund that does not match the requested payment and amount.");
      await saveRefundState(orderId, providerRefund.id, paymentId, providerRefund);
      return NextResponse.json({ success: true, refundId: providerRefund.id, refundStatus: normalizeRefundStatus(providerRefund.status), message: normalizeRefundStatus(providerRefund.status) === "processed" ? "Refund processed and cancellation confirmed." : "Refund request submitted; cancellation remains pending until Razorpay confirms the outcome." });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Refund request could not be completed.";
      await db.runTransaction(async (transaction) => {
        const [orderSnapshot, refundSnapshot] = await Promise.all([transaction.get(orderRef), transaction.get(refundRef)]);
        if (!orderSnapshot.exists || !refundSnapshot.exists) return;
        const state = refundSnapshot.data() ?? {};
        if (state.status !== "requesting") return;
        const isAmbiguous = refundSubmissionStarted || /fetch|network|timeout|temporar|could not process/i.test(message);
        const order = orderSnapshot.data() ?? {};
        transaction.update(refundRef, { status: isAmbiguous ? "unknown" : "failed", failureReason: message, updatedAt: FieldValue.serverTimestamp() });
        transaction.update(orderRef, {
          "payment.refundStatus": isAmbiguous ? "unknown" : "failed",
          ...(isAmbiguous ? {} : { orderStatus: (order.cancellationRequest as Record<string, unknown> | undefined)?.previousOrderStatus ?? "confirmed", "fulfillment.status": (order.cancellationRequest as Record<string, unknown> | undefined)?.previousOrderStatus ?? "confirmed", "cancellationRequest.status": "refund_failed" }),
          "payment.refundFailureReason": message, updatedAt: FieldValue.serverTimestamp(),
          "payment.refundUpdatedAt": FieldValue.serverTimestamp(),
        });
      });
      return NextResponse.json({ success: false, refundStatus: /fetch|network|timeout|temporar|could not process/i.test(message) ? "unknown" : "failed", message: "Refund outcome could not be confirmed. Check Razorpay and refresh the order before retrying." }, { status: 502 });
    }
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : error instanceof Error && error.message === "Order not found." ? 404 : 409;
    return NextResponse.json({ success: false, message: error instanceof AdminAccessError ? error.message : error instanceof Error ? error.message : "Could not request cancellation and refund." }, { status });
  }
}
