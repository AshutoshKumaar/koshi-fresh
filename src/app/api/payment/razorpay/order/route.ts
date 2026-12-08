import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { authenticatedUid, OrderAccessError } from "@/lib/order-access";
import { getAdminDb } from "@/lib/firebase-admin";
import { applyCapturedPayment, expiryDate, razorpayKeyId, razorpayRequest } from "@/lib/razorpay";
import { reserveInventoryInTransaction } from "@/lib/firestore-inventory.mjs";
import { canCreateRazorpayOrder, paymentExpiryTime, razorpayRetryDisposition } from "@/lib/order-lifecycle.mjs";
import { reconcileExpiredPrepaidOrder } from "@/lib/payment-expiry";
import { leaseExistingRazorpayPaymentInTransaction } from "@/lib/payment-retry.mjs";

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
      if (expiryState === "expired") return NextResponse.json({ success: false, expired: true, message: "This payment session expired. Start checkout again to reserve stock." }, { status: 410 });
      return NextResponse.json({ success: false, pending: true, message: expiryState === "manual_review" ? "Payment details need review before this order can be retried." : "Payment status is still being confirmed. Check My Orders before retrying." }, { status: 409 });
    }

    const amount = Math.round(Number((order.pricing as Record<string, unknown> | undefined)?.total) * 100);
    if (!Number.isSafeInteger(amount) || amount < 100) return NextResponse.json({ success: false, message: "Order amount is invalid." }, { status: 400 });
    let existingOrderId = typeof payment.razorpayOrderId === "string" ? payment.razorpayOrderId : "";
    let shouldCreate = !existingOrderId;
    if (shouldCreate) {
      const claim = await db.runTransaction(async (transaction) => {
        const current = await transaction.get(ref);
        if (!current.exists || current.get("userId") !== uid) return { state: "missing" as const };
        const currentPayment = current.get("payment") as Record<string, unknown>;
        if (currentPayment?.status === "paid") return { state: "paid" as const };
        if (typeof currentPayment?.razorpayOrderId === "string") return { state: "ready" as const, orderId: currentPayment.razorpayOrderId };
        const lease = currentPayment?.orderCreateLease as { expiresAt?: { toDate?: () => Date }; token?: string } | undefined;
        if (lease?.token && lease.token !== body.leaseId && lease.expiresAt?.toDate && lease.expiresAt.toDate().getTime() > Date.now()) return { state: "busy" as const };
        transaction.update(ref, { "payment.orderCreateLease": { token: body.leaseId, expiresAt: new Date(Date.now() + 2 * 60_000) }, updatedAt: FieldValue.serverTimestamp() });
        return { state: "create" as const };
      });
      if (claim.state === "missing") return NextResponse.json({ success: false, message: "Order not found." }, { status: 404 });
      if (claim.state === "paid") return NextResponse.json({ success: false, paid: true, message: "This order is already paid." }, { status: 409 });
      if (claim.state === "busy") return NextResponse.json({ success: false, message: "Payment is already being prepared in another checkout window." }, { status: 409 });
      if (claim.state === "ready") { existingOrderId = claim.orderId; shouldCreate = false; }
    }

    let providerOrderId = existingOrderId;
    if (shouldCreate) {
      try {
        const created = await razorpayRequest<{ id: string; amount: number; currency: string }>("/orders", {
          method: "POST",
          body: JSON.stringify({ amount, currency: "INR", receipt: body.orderId.slice(0, 40), notes: { koshi_order_id: body.orderId } }),
        });
        if (created.amount !== amount || created.currency !== "INR") throw new Error("Razorpay order amount did not match the saved order.");
        providerOrderId = created.id;
        await db.runTransaction(async (transaction) => {
          const current = await transaction.get(ref);
          if (!current.exists || current.get("userId") !== uid) throw new Error("Order not found.");
          const currentPayment = current.get("payment") as Record<string, unknown>;
          if (currentPayment?.status === "paid") return;
          if (currentPayment?.orderCreateLease && (currentPayment.orderCreateLease as { token?: string }).token !== body.leaseId) throw new Error("Payment preparation was superseded. Please retry.");
          transaction.update(ref, { "payment.razorpayOrderId": providerOrderId, "payment.orderCreateLease": FieldValue.delete(), "payment.checkoutLease": { token: body.leaseId, expiresAt: new Date(Date.now() + 15 * 60_000) }, updatedAt: FieldValue.serverTimestamp() });
        });
      } catch (error) {
        await ref.update({ "payment.orderCreateLease": FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() }).catch(() => undefined);
        throw error;
      }
    }
    if (!shouldCreate) {
      const payments = await razorpayRequest<{ items?: Array<{ id: string; order_id: string; amount: number; currency: string; status: string; created_at?: number }> }>(`/orders/${encodeURIComponent(existingOrderId)}/payments`);
      const providerPayments = payments.items ?? [];
      const captured = providerPayments.find((item) => item.status === "captured" && item.order_id === existingOrderId);
      if (captured) {
        const expectedAmount = Math.round(Number((order.pricing as Record<string, unknown> | undefined)?.total) * 100);
        if (captured.amount !== expectedAmount || captured.currency !== "INR") return NextResponse.json({ success: false, message: "A payment was found but its amount needs review. Contact support before retrying." }, { status: 409 });
        await db.runTransaction(async (transaction) => {
          const current = await transaction.get(ref);
          if (!current.exists) return;
          await applyCapturedPayment(transaction, ref, current.data() ?? {}, captured.id, existingOrderId);
        });
        return NextResponse.json({ success: true, paid: true, orderId: body.orderId });
      }
      // Resume a created attempt through the same Razorpay order. Keep the
      // existing reservation and use a fresh lease so a stale dismiss callback
      // cannot release the lease for the customer's newer checkout window.
      const retryDisposition = razorpayRetryDisposition(providerPayments);
      if (retryDisposition === "authorized") {
        return NextResponse.json({ success: false, pending: true, message: "Razorpay has authorized this payment and is waiting for confirmation. Your order and stock remain on hold; do not start another payment." }, { status: 409 });
      }
      if (retryDisposition === "resumable") {
        const resumed = await db.runTransaction((transaction) => leaseExistingRazorpayPaymentInTransaction(transaction, ref, {
          userId: uid, providerOrderId: existingOrderId, leaseId: body.leaseId, paymentExpiresAt: expiryDate(),
        }));
        if (resumed === "paid") return NextResponse.json({ success: true, paid: true, orderId: body.orderId });
        if (resumed !== "resumed") {
          const message = resumed === "busy" ? "This payment is already open in another checkout window. Finish or close that window before resuming." : resumed === "stock-unavailable" ? "The existing reservation is not safe to resume. Contact support before trying again." : "This payment attempt changed while it was being resumed. Refresh My Orders and check its status.";
          return NextResponse.json({ success: false, pending: resumed === "busy" || resumed === "blocked", message }, { status: 409 });
        }
        return NextResponse.json({ success: true, resumed: true, keyId: razorpayKeyId(), razorpayOrderId: existingOrderId, amount, currency: "INR", orderId: body.orderId });
      }
      const leaseState = await db.runTransaction(async (transaction) => {
        const current = await transaction.get(ref);
        if (!current.exists || current.get("userId") !== uid) return "missing";
        const currentPayment = current.get("payment") as Record<string, unknown>;
        if (currentPayment?.status === "paid") return "paid";
        if (paymentExpiryTime(current.get("paymentExpiresAt")) > 0 && paymentExpiryTime(current.get("paymentExpiresAt")) <= Date.now()) return "expired";
        const lease = currentPayment?.checkoutLease as { expiresAt?: { toDate?: () => Date }; token?: string } | undefined;
        if (lease?.token && lease.token !== body.leaseId && lease.expiresAt?.toDate && lease.expiresAt.toDate().getTime() > Date.now()) return "busy";
        const currentData = current.data() ?? {};
        const reservation = currentData.inventoryReservation && typeof currentData.inventoryReservation === "object" ? currentData.inventoryReservation as { status?: unknown; items?: unknown } : {};
        if (Array.isArray(reservation.items) && reservation.items.length && reservation.status !== "reserved" && reservation.status !== "released") return "stock-unavailable";
        if (reservation.status === "released" && Array.isArray(reservation.items) && reservation.items.length) {
          const grouped = new Map<string, number>();
          for (const value of reservation.items) {
            if (!value || typeof value !== "object") return "stock-unavailable";
            const item = value as { sku?: unknown; quantity?: unknown };
            if (typeof item.sku !== "string" || !Number.isSafeInteger(item.quantity) || Number(item.quantity) <= 0) return "stock-unavailable";
            grouped.set(item.sku, (grouped.get(item.sku) ?? 0) + Number(item.quantity));
          }
          const stockResult = await reserveInventoryInTransaction(transaction, db.collection("inventory"), grouped, FieldValue.serverTimestamp());
          if (!stockResult.ok) return "stock-unavailable";
          transaction.update(ref, { "inventoryReservation.status": "reserved", "inventoryReservation.updatedAt": FieldValue.serverTimestamp(), reservationStatus: "RESERVED" });
        }
        transaction.update(ref, {
          "payment.status": "pending", paymentStatus: "PENDING", "payment.failureReason": FieldValue.delete(), paymentPending: true,
          paymentExpiresAt: expiryDate(),
          "payment.checkoutLease": { token: body.leaseId, expiresAt: new Date(Date.now() + 15 * 60_000) },
          updatedAt: FieldValue.serverTimestamp(),
        });
        return "ready";
      });
      if (leaseState === "stock-unavailable") return NextResponse.json({ success: false, message: "Stock could not be safely reserved for this retry. Please contact support; no payment window was opened." }, { status: 409 });
      if (leaseState === "expired") {
        const reconciled = await reconcileExpiredPrepaidOrder(ref);
        if (reconciled === "captured" || reconciled === "paid") return NextResponse.json({ success: false, paid: true, message: "This order has already been paid." }, { status: 409 });
        if (reconciled === "expired") return NextResponse.json({ success: false, expired: true, message: "This payment session expired. Start checkout again to reserve stock." }, { status: 410 });
        return NextResponse.json({ success: false, pending: true, message: "Payment status is still being confirmed. Check My Orders before retrying." }, { status: 409 });
      }
      if (leaseState !== "ready") return NextResponse.json({ success: false, paid: leaseState === "paid", message: leaseState === "busy" ? "Payment is already open in another checkout window." : "Order not found." }, { status: leaseState === "busy" ? 409 : leaseState === "paid" ? 409 : 404 });
    }
    return NextResponse.json({ success: true, keyId: razorpayKeyId(), razorpayOrderId: providerOrderId, amount, currency: "INR", orderId: body.orderId });
  } catch (error) {
    const status = error instanceof OrderAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof OrderAccessError ? error.message : error instanceof Error && error.message.startsWith("Razorpay") ? "Payments are temporarily unavailable. Please try again." : "Could not prepare Razorpay checkout." }, { status });
  }
}
