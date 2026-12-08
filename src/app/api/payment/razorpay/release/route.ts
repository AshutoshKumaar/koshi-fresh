import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { authenticatedUid, OrderAccessError } from "@/lib/order-access";
import { getAdminDb } from "@/lib/firebase-admin";
import { applyCapturedPayment, failPaymentAndReleaseReservation, razorpayRequest } from "@/lib/razorpay";
import { canCreateRazorpayOrder, expiredPaymentResolution, razorpayOrderMatchesInternalId, razorpayPaymentMatchesExpected } from "@/lib/order-lifecycle.mjs";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const uid = await authenticatedUid(request);
    const body = await request.json().catch(() => null) as { orderId?: unknown; leaseId?: unknown } | null;
    if (typeof body?.orderId !== "string" || typeof body.leaseId !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(body.leaseId)) return NextResponse.json({ success: false }, { status: 400 });
    const db = getAdminDb();
    const ref = db.collection("orders").doc(body.orderId);
    const snapshot = await ref.get();
    if (!snapshot.exists || snapshot.get("userId") !== uid) return NextResponse.json({ success: false, message: "Order not found." }, { status: 404 });
    const order = snapshot.data() ?? {};
    const payment = order.payment && typeof order.payment === "object" ? order.payment as Record<string, unknown> : {};
    const lease = payment.checkoutLease as { token?: string } | undefined;
    if (!canCreateRazorpayOrder(order.paymentMethod ?? payment.method) || payment.method !== "razorpay") return NextResponse.json({ success: false, message: "This is not a prepaid checkout." }, { status: 409 });
    if (payment.status === "paid") return NextResponse.json({ success: true, paid: true });
    if (lease?.token !== body.leaseId) return NextResponse.json({ success: true, released: false });
    const providerOrderId = typeof payment.razorpayOrderId === "string" ? payment.razorpayOrderId : "";
    if (!providerOrderId) {
      await db.runTransaction(async (transaction) => {
        const current = await transaction.get(ref);
        if (current.exists && current.get("userId") === uid && (current.get("payment") as Record<string, unknown>)?.checkoutLease && ((current.get("payment") as Record<string, unknown>).checkoutLease as { token?: string }).token === body.leaseId) {
          await failPaymentAndReleaseReservation(transaction, ref, current.data() ?? {}, "Checkout closed before a Razorpay order was created");
        }
      });
      return NextResponse.json({ success: true, released: true });
    }
    try {
      const providerOrder = await razorpayRequest<{ id: string; notes?: Record<string, string> }>(`/orders/${encodeURIComponent(providerOrderId)}`);
      if (!razorpayOrderMatchesInternalId(providerOrder, providerOrderId, body.orderId)) return NextResponse.json({ success: false, message: "Razorpay order does not match this internal order." }, { status: 409 });
      const providerPayments = await razorpayRequest<{ items?: Array<{ id: string; order_id: string; amount: number; currency: string; status: string; notes?: Record<string, string> }> }>(`/orders/${encodeURIComponent(providerOrderId)}/payments`);
      const expectedAmount = Math.round(Number((order.pricing as Record<string, unknown> | undefined)?.total) * 100);
      const captured = providerPayments.items?.find((item) => item.status === "captured" && item.order_id === providerOrderId);
      if (captured) {
        if (!razorpayPaymentMatchesExpected(captured, { paymentId: captured.id, providerOrderId, amountPaise: expectedAmount, internalOrderId: body.orderId })) return NextResponse.json({ success: false, message: "A captured payment needs manual review; its reservation remains held." }, { status: 409 });
        await db.runTransaction(async (transaction) => {
          const current = await transaction.get(ref);
          if (!current.exists || current.get("userId") !== uid) return;
          await applyCapturedPayment(transaction, ref, current.data() ?? {}, captured.id, providerOrderId);
        });
        return NextResponse.json({ success: true, paid: true });
      }
      const relatedPayments = (providerPayments.items ?? []).filter((item) => item.order_id === providerOrderId);
      const resolution = expiredPaymentResolution(relatedPayments);
      if (resolution !== "safe_to_release") {
        await db.runTransaction(async (transaction) => {
          const current = await transaction.get(ref);
          if (!current.exists || current.get("userId") !== uid || (current.get("payment") as Record<string, unknown>)?.status === "paid") return;
          const currentPayment = current.get("payment") as Record<string, unknown>;
          if (((currentPayment.checkoutLease as { token?: string } | undefined)?.token) === body.leaseId) transaction.update(ref, { "payment.checkoutLease": FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() });
        });
        return NextResponse.json({ success: true, released: false, pending: true, resumable: resolution === "resumable" });
      }
      await db.runTransaction(async (transaction) => {
        const current = await transaction.get(ref);
        if (!current.exists || current.get("userId") !== uid || (current.get("payment") as Record<string, unknown>)?.status === "paid") return;
        const currentPayment = current.get("payment") as Record<string, unknown>;
        if (((currentPayment.checkoutLease as { token?: string } | undefined)?.token) === body.leaseId) {
          await failPaymentAndReleaseReservation(transaction, ref, current.data() ?? {}, "Razorpay checkout was closed without a captured payment");
        }
      });
      return NextResponse.json({ success: true, released: true });
    } catch {
      return NextResponse.json({ success: true, released: false, pending: true });
    }
  } catch (error) {
    const status = error instanceof OrderAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof OrderAccessError ? error.message : "Could not release checkout." }, { status });
  }
}
