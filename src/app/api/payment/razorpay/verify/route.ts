import { NextResponse } from "next/server";
import { authenticatedUid, OrderAccessError } from "@/lib/order-access";
import { getAdminDb } from "@/lib/firebase-admin";
import {
  applyCapturedPayment,
  checkoutSignature, constantTimeHexEqual, failPaymentAndReleaseReservation, razorpayRequest,
} from "@/lib/razorpay";
import {
  classifyRazorpayOrderSchema, razorpayOrderMatchesInternalId, razorpayPaymentMatchesExpected,
  resolveInternalOrderIdFromRazorpayOrder,
} from "@/lib/order-lifecycle.mjs";
import { applyLegacyCapturedPaymentInTransaction, applyLegacyPaymentFailureInTransaction } from "@/lib/payment-compatibility.mjs";
import { reconcileExpiredPrepaidOrder } from "@/lib/payment-expiry";
import { paymentExpiryTime } from "@/lib/order-lifecycle.mjs";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const uid = await authenticatedUid(request);
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const { orderId, razorpay_order_id: providerOrderId, razorpay_payment_id: paymentId, razorpay_signature: signature, leaseId } = body ?? {};
    if (typeof orderId !== "string" || typeof providerOrderId !== "string" || typeof paymentId !== "string" || typeof signature !== "string") {
      return NextResponse.json({ success: false, message: "Payment verification details are incomplete." }, { status: 400 });
    }
    const db = getAdminDb();
    const ref = db.collection("orders").doc(orderId);
    const snapshot = await ref.get();
    if (!snapshot.exists || snapshot.get("userId") !== uid) return NextResponse.json({ success: false, message: "Order not found." }, { status: 404 });
    const data = snapshot.data() ?? {};
    const payment = data.payment && typeof data.payment === "object" ? data.payment as Record<string, unknown> : {};
    const schema = classifyRazorpayOrderSchema(data);
    if (schema === "cod") return NextResponse.json({ success: false, message: "COD orders do not use Razorpay." }, { status: 409 });
    if (schema !== "legacy" && schema !== "current") return NextResponse.json({ success: false, message: "This order cannot be verified as a prepaid Razorpay order." }, { status: 409 });
    if (schema === "current" && payment.method !== "razorpay") return NextResponse.json({ success: false, message: "Payment does not match this order." }, { status: 409 });
    if (schema === "legacy" && payment.method !== "upi" && payment.method !== "card") return NextResponse.json({ success: false, message: "Legacy order is not a prepaid order." }, { status: 409 });
    if (!constantTimeHexEqual(checkoutSignature(providerOrderId, paymentId), signature)) return NextResponse.json({ success: false, message: "Payment signature could not be verified." }, { status: 400 });

    if (payment.status === "paid") {
      if (payment.transactionId === paymentId) {
        const fulfillment = data.fulfillment && typeof data.fulfillment === "object" ? data.fulfillment as Record<string, unknown> : {};
        const manualReview = data.reservationStatus === "MANUAL_REVIEW" || data.orderStatus === "verification_pending" || fulfillment.status === "manual_review";
        if (manualReview) return NextResponse.json({ success: false, paymentStatus: "paid", paid: true, manualReview: true, message: "Payment is saved, but this order needs support review before fulfillment." }, { status: 409 });
        return NextResponse.json({ success: true, paymentStatus: "paid", orderId, duplicate: true });
      }
      return NextResponse.json({ success: false, message: "A different payment has already completed for this order. Contact support to resolve the additional charge." }, { status: 409 });
    }
    const storedProviderOrderId = typeof payment.razorpayOrderId === "string" ? payment.razorpayOrderId : "";
    if (storedProviderOrderId && storedProviderOrderId !== providerOrderId) return NextResponse.json({ success: false, message: "Payment does not match the Razorpay order saved for this order." }, { status: 409 });
    if (schema === "current") {
      const lease = payment.checkoutLease as { token?: string } | undefined;
      if (typeof leaseId !== "string" || lease?.token !== leaseId) return NextResponse.json({ success: false, message: "This checkout session is no longer active." }, { status: 409 });
    }

    const providerOrder = await razorpayRequest<{ id: string; receipt?: string; amount: number; currency: string; notes?: Record<string, string> }>(`/orders/${encodeURIComponent(providerOrderId)}`);
    const correlation = resolveInternalOrderIdFromRazorpayOrder(providerOrder);
    if (providerOrder.id !== providerOrderId || !correlation.ok || correlation.orderId !== orderId) {
      return NextResponse.json({ success: false, message: "Razorpay order metadata does not uniquely match this order." }, { status: 409 });
    }
    if (schema === "current" && !razorpayOrderMatchesInternalId(providerOrder, providerOrderId, orderId)) return NextResponse.json({ success: false, message: "Razorpay order notes do not match this order." }, { status: 409 });
    const expectedAmount = Math.round(Number((data.pricing as Record<string, unknown> | undefined)?.total) * 100);
    if (!Number.isSafeInteger(expectedAmount) || expectedAmount <= 0 || providerOrder.amount !== expectedAmount || providerOrder.currency !== "INR") {
      return NextResponse.json({ success: false, message: "Razorpay order amount or currency does not match the saved order." }, { status: 400 });
    }
    const providerPayment = await razorpayRequest<{ id: string; order_id: string; amount: number; currency: string; status: string; notes?: Record<string, string>; error_reason?: string }>(`/payments/${encodeURIComponent(paymentId)}`);
    if (!razorpayPaymentMatchesExpected(providerPayment, { paymentId, providerOrderId, amountPaise: expectedAmount, internalOrderId: orderId })) return NextResponse.json({ success: false, message: "Payment details do not match the saved order." }, { status: 400 });

    const paymentWindowExpired = paymentExpiryTime(data.paymentExpiresAt) > 0 && paymentExpiryTime(data.paymentExpiresAt) <= Date.now();
    if (paymentWindowExpired && providerPayment.status !== "captured") {
      const expiryState = await reconcileExpiredPrepaidOrder(ref);
      if (expiryState === "expired") return NextResponse.json({ success: false, expired: true, message: "This payment session expired before payment was confirmed. Contact support if your bank shows a debit." }, { status: 410 });
      if (expiryState === "pending" || expiryState === "unresolved" || expiryState === "manual_review") {
        return NextResponse.json({ success: false, pending: true, message: "This payment session has expired and is being safely reconciled. Check My Orders before retrying." }, { status: 409 });
      }
    }

    if (providerPayment.status !== "captured") {
      if (providerPayment.status === "failed") {
        await db.runTransaction(async (transaction) => {
          const current = await transaction.get(ref);
          if (!current.exists) return;
          const currentData = current.data() ?? {};
          const currentPayment = currentData.payment && typeof currentData.payment === "object" ? currentData.payment as Record<string, unknown> : {};
          const currentSchema = classifyRazorpayOrderSchema(currentData);
          if (currentPayment.razorpayOrderId && currentPayment.razorpayOrderId !== providerOrderId) return;
          if (currentSchema === "current" && currentPayment.razorpayOrderId !== providerOrderId) return;
          if (currentSchema === "legacy") await applyLegacyPaymentFailureInTransaction(transaction, ref, currentData, providerPayment.error_reason || "Razorpay reported payment failure");
          else if (currentSchema === "current" && currentPayment.method === "razorpay") await failPaymentAndReleaseReservation(transaction, ref, currentData, providerPayment.error_reason || "Razorpay reported payment failure");
        });
      }
      return NextResponse.json({ success: false, pending: providerPayment.status !== "failed", message: providerPayment.status === "failed" ? "Payment failed. You can retry securely." : "Payment is awaiting bank confirmation." }, { status: 409 });
    }

    const result: { applied: boolean; duplicate: boolean; samePayment?: boolean; manualReview?: boolean; reason?: string } = await db.runTransaction(async (transaction) => {
      const current = await transaction.get(ref);
      if (!current.exists || current.get("userId") !== uid) throw new Error("Order not found.");
      const currentData = current.data() ?? {};
      const currentPayment = currentData.payment && typeof currentData.payment === "object" ? currentData.payment as Record<string, unknown> : {};
      if (currentPayment.razorpayOrderId && currentPayment.razorpayOrderId !== providerOrderId) throw new Error("Payment order reference changed.");
      const currentSchema = classifyRazorpayOrderSchema(currentData);
      if (currentSchema === "legacy") return applyLegacyCapturedPaymentInTransaction(transaction, ref, currentData, paymentId, providerOrderId);
      if (currentSchema === "current" && currentPayment.method === "razorpay") return applyCapturedPayment(transaction, ref, currentData, paymentId, providerOrderId);
      return { applied: false, duplicate: false, reason: "order_schema_changed" };
    });
    if (result.samePayment && result.manualReview) return NextResponse.json({ success: false, paymentStatus: "paid", paid: true, duplicate: true, manualReview: true, message: "Payment is saved, but this order needs support review before fulfillment." }, { status: 409 });
    if (result.samePayment) return NextResponse.json({ success: true, paymentStatus: "paid", orderId, duplicate: true });
    if (result.duplicate) return NextResponse.json({ success: false, message: "A different payment has already completed for this order. Contact support to resolve the additional charge." }, { status: 409 });
    if (!result.applied || result.manualReview) return NextResponse.json({ success: false, paid: true, manualReview: true, message: "Payment is saved, but this order needs support review before fulfillment." }, { status: 409 });
    return NextResponse.json({ success: true, paymentStatus: "paid", orderId });
  } catch (error) {
    const status = error instanceof OrderAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof OrderAccessError ? error.message : "Payment verification is temporarily unavailable. Check your order status before retrying." }, { status });
  }
}
