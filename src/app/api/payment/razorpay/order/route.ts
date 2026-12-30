import { NextResponse } from "next/server";
import { authenticatedUid, OrderAccessError } from "@/lib/order-access";
import { getAdminDb } from "@/lib/firebase-admin";
import { applyCapturedPayment, expiryDate, razorpayKeyId, razorpayRequest } from "@/lib/razorpay";
import { canCreateRazorpayOrder, razorpayRetryDisposition } from "@/lib/order-lifecycle.mjs";
import { reconcileExpiredPrepaidOrder } from "@/lib/payment-expiry";
import { claimRazorpayOrderCreationInTransaction, leaseExistingRazorpayPaymentInTransaction, prepareRetryableRazorpayPaymentInTransaction } from "@/lib/payment-retry.mjs";
import { createOrRecoverRazorpayOrder, persistRazorpayOrderInTransaction, RazorpayOrderCreationConflictError } from "@/lib/razorpay-order-creation.mjs";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const uid = await authenticatedUid(request);
    const body = await request.json().catch(() => null) as { orderId?: unknown; leaseId?: unknown } | null;
    if (typeof body?.orderId !== "string" || typeof body.leaseId !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(body.leaseId)) {
      return NextResponse.json({ success: false, message: "Payment request is invalid." }, { status: 400 });
    }
    const db = getAdminDb();
    const ref = db.collection("orders").doc(body.orderId);
    const snapshot = await ref.get();
    if (!snapshot.exists || snapshot.get("userId") !== uid) return NextResponse.json({ success: false, message: "Order not found." }, { status: 404 });
    const order = snapshot.data() ?? {};
    const payment = order.payment && typeof order.payment === "object" ? order.payment as Record<string, unknown> : {};
    if (!canCreateRazorpayOrder(order.paymentMethod ?? payment.method) || payment.method !== "razorpay") return NextResponse.json({ success: false, message: "This order is not a prepaid Razorpay order." }, { status: 409 });
    if (order.orderStatus === "cancelled" || typeof order.cancellationReason === "string") return NextResponse.json({ success: false, message: "This order was cancelled and cannot be paid. Start a new checkout." }, { status: 409 });
    if (payment.status === "paid") return NextResponse.json({ success: false, paid: true, message: "This order is already paid." }, { status: 409 });
    const expiryState = await reconcileExpiredPrepaidOrder(ref);
    if (expiryState !== "not_expired" && expiryState !== "resumable") {
      if (expiryState === "paid" || expiryState === "captured") return NextResponse.json({ success: false, paid: true, message: "This order has already been paid." }, { status: 409 });
      if (expiryState === "expired") return NextResponse.json({ success: false, expired: true, message: "This payment session expired. Start a new checkout to create a fresh payment session." }, { status: 410 });
      return NextResponse.json({ success: false, pending: true, message: expiryState === "manual_review" ? "Payment details need review before this order can be retried." : "Payment status is still being confirmed. Check My Orders before retrying." }, { status: 409 });
    }

    const amount = Math.round(Number((order.pricing as Record<string, unknown> | undefined)?.total) * 100);
    if (!Number.isSafeInteger(amount) || amount < 100) return NextResponse.json({ success: false, message: "Order amount is invalid." }, { status: 400 });
    let existingOrderId = typeof payment.razorpayOrderId === "string" ? payment.razorpayOrderId : "";
    let providerOrderId = existingOrderId;
    let newProviderOrderCreated = false;
    if (!existingOrderId) {
      const claim = await db.runTransaction((transaction) => claimRazorpayOrderCreationInTransaction(transaction, ref, {
        userId: uid,
        leaseId: body.leaseId as string,
        paymentExpiresAt: expiryDate(),
        inventoryCollection: db.collection("inventory"),
      }));
      if (claim.state === "missing") return NextResponse.json({ success: false, message: "Order not found." }, { status: 404 });
      if (claim.state === "paid") return NextResponse.json({ success: false, paid: true, message: "This order is already paid." }, { status: 409 });
      if (claim.state === "busy") return NextResponse.json({ success: false, pending: true, message: "Payment is already being prepared in another checkout window. Check My Orders before retrying." }, { status: 409 });
      if (claim.state === "retry-blocked") return NextResponse.json({ success: false, message: "This payment cannot be started. Contact support before trying again." }, { status: 409 });
      if (claim.state === "ready") {
        existingOrderId = claim.orderId;
        providerOrderId = claim.orderId;
      } else if (claim.state === "create") {
        const receipt = claim.receipt;
        const created = await createOrRecoverRazorpayOrder({
          orderId: body.orderId,
          receipt,
          amount,
          currency: "INR",
          findByReceipt: async (value: string) => {
            const response = await razorpayRequest<{ items?: Array<{ id: string; receipt?: string; amount: number; currency: string; notes?: Record<string, string> }> }>(
              "/orders?receipt=" + encodeURIComponent(value) + "&count=100",
            );
            return response.items ?? [];
          },
          createOrder: async ({ receipt: attemptReceipt, amount: orderAmount, currency, orderId }: { receipt: string; amount: number; currency: string; orderId: string }) =>
            razorpayRequest<{ id: string; receipt: string; amount: number; currency: string; notes: Record<string, string> }>("/orders", {
              method: "POST",
              body: JSON.stringify({ amount: orderAmount, currency, receipt: attemptReceipt, notes: { koshi_order_id: orderId } }),
            }),
          persistOrder: async (providerId: string) => {
            let saved = false;
            let saveError: unknown;
            for (let attempt = 0; attempt < 3 && !saved; attempt += 1) {
              try {
                await db.runTransaction((transaction) => persistRazorpayOrderInTransaction(transaction, ref, {
                  userId: uid,
                  providerOrderId: providerId,
                  leaseId: body.leaseId as string,
                  receipt,
                  now: Date.now(),
                }));
                saved = true;
              } catch (error) {
                if (error instanceof RazorpayOrderCreationConflictError) throw error;
                saveError = error;
                if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
              }
            }
            if (!saved) throw saveError instanceof Error ? saveError : new Error("Razorpay order could not be linked to the saved order.");
          },
        });
        providerOrderId = created.id;
        newProviderOrderCreated = true;
      } else {
        return NextResponse.json({ success: false, message: "This order is no longer available for payment." }, { status: 409 });
      }
    }
    if (!newProviderOrderCreated) {
      const payments = await razorpayRequest<{ items?: Array<{ id: string; order_id: string; amount: number; currency: string; status: string; created_at?: number }> }>(`/orders/${encodeURIComponent(existingOrderId)}/payments`);
      const providerPayments = payments.items ?? [];
      const captured = providerPayments.find((item) => item.status === "captured" && item.order_id === existingOrderId);
      if (captured) {
        const expectedAmount = Math.round(Number((order.pricing as Record<string, unknown> | undefined)?.total) * 100);
        if (captured.amount !== expectedAmount || captured.currency !== "INR") return NextResponse.json({ success: false, message: "A payment was found but its amount needs review. Contact support before retrying." }, { status: 409 });
        const capturedResult = await db.runTransaction(async (transaction) => {
          const current = await transaction.get(ref);
          if (!current.exists || current.get("userId") !== uid) return { applied: false, duplicate: false, reason: "order_missing" };
          return applyCapturedPayment(transaction, ref, current.data() ?? {}, captured.id, existingOrderId);
        });
        if (capturedResult.samePayment && capturedResult.manualReview) return NextResponse.json({ success: false, paid: true, duplicate: true, manualReview: true, message: "Payment is saved, but this order needs support review before fulfillment." }, { status: 409 });
        if (capturedResult.samePayment) return NextResponse.json({ success: true, paid: true, duplicate: true, orderId: body.orderId });
        if (capturedResult.duplicate) return NextResponse.json({ success: false, paid: true, manualReview: true, message: "A payment was captured but the order requires support review. Do not retry payment." }, { status: 409 });
        if (!capturedResult.applied || capturedResult.manualReview) return NextResponse.json({ success: false, paid: true, manualReview: true, message: "Payment was captured and saved, but the order requires support review before fulfillment." }, { status: 409 });
        return NextResponse.json({ success: true, paid: true, orderId: body.orderId });
      }
      // Resume a created attempt through the same Razorpay order. Keep the
      // existing reservation policy and use a fresh lease so a stale dismiss callback
      // cannot release the lease for the customer's newer checkout window.
      const retryDisposition = razorpayRetryDisposition(providerPayments);
      if (retryDisposition === "authorized") {
        return NextResponse.json({ success: false, pending: true, message: "Razorpay has authorized this payment and is waiting for confirmation. Do not start another payment. Check My Orders for the latest status." }, { status: 409 });
      }
      if (retryDisposition === "resumable") {
        const resumed = await db.runTransaction((transaction) => leaseExistingRazorpayPaymentInTransaction(transaction, ref, {
          userId: uid, providerOrderId: existingOrderId, leaseId: body.leaseId, paymentExpiresAt: expiryDate(),
        }));
        if (resumed === "paid") return NextResponse.json({ success: true, paid: true, orderId: body.orderId });
        if (resumed !== "resumed") {
          const message = resumed === "busy" ? "This payment is already open in another checkout window. Finish or close that window before resuming." : resumed === "stock-unavailable" || resumed === "reservation-invalid" ? "This payment cannot be resumed. Contact support before trying again." : "This payment attempt changed while it was being resumed. Refresh My Orders and check its status.";
          return NextResponse.json({ success: false, pending: resumed === "busy" || resumed === "blocked", message }, { status: 409 });
        }
        return NextResponse.json({ success: true, resumed: true, keyId: razorpayKeyId(), razorpayOrderId: existingOrderId, amount, currency: "INR", orderId: body.orderId });
      }
      const leaseState = await db.runTransaction((transaction) => prepareRetryableRazorpayPaymentInTransaction(transaction, ref, {
        userId: uid,
        leaseId: body.leaseId,
        paymentExpiresAt: expiryDate(),
        inventoryCollection: db.collection("inventory"),
      }));
      if (leaseState === "expired") {
        const reconciled = await reconcileExpiredPrepaidOrder(ref);
        if (reconciled === "captured" || reconciled === "paid") return NextResponse.json({ success: false, paid: true, message: "This order has already been paid." }, { status: 409 });
        if (reconciled === "expired") return NextResponse.json({ success: false, expired: true, message: "This payment session expired. Start a new checkout to create a fresh payment session." }, { status: 410 });
        return NextResponse.json({ success: false, pending: true, message: "Payment status is still being confirmed. Check My Orders before retrying." }, { status: 409 });
      }
      if (leaseState === "stock-unavailable" || leaseState === "reservation-invalid") return NextResponse.json({ success: false, message: "This payment cannot be retried. Contact support before trying again." }, { status: 409 });
      if (leaseState !== "ready") return NextResponse.json({ success: false, paid: leaseState === "paid", message: leaseState === "busy" ? "Payment is already open in another checkout window." : "Order not found or is no longer retryable." }, { status: leaseState === "busy" || leaseState === "blocked" ? 409 : leaseState === "paid" ? 409 : 404 });
    }
    return NextResponse.json({ success: true, keyId: razorpayKeyId(), razorpayOrderId: providerOrderId, amount, currency: "INR", orderId: body.orderId });
  } catch (error) {
    if (error instanceof RazorpayOrderCreationConflictError) return NextResponse.json({ success: false, message: "This order changed while payment was being prepared. Refresh My Orders and check its status before retrying." }, { status: 409 });
    const status = error instanceof OrderAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof OrderAccessError ? error.message : error instanceof Error && error.message.startsWith("Razorpay") ? "Payments are temporarily unavailable. Please try again." : "Could not prepare Razorpay checkout." }, { status });
  }
}
