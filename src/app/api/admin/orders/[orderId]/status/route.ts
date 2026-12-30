import { NextResponse } from "next/server";
import { AdminAccessError, requireAdmin } from "@/lib/admin-access";
import { getAdminDb } from "@/lib/firebase-admin";
import { normalizeOrderStatus, type OrderStatus } from "@/lib/order-status";
import { releaseInventoryReservation } from "@/lib/razorpay";
import { canonicalPaymentMethod } from "@/lib/order-lifecycle.mjs";
import { reconcileExpiredPrepaidOrder } from "@/lib/payment-expiry";
import { canSafelyCancelPrepaidOrder, prepareAdminOrderStatusUpdate } from "@/lib/admin-order-status.mjs";

export const runtime = "nodejs";

function validOrderId(value: string) {
  return Boolean(value) && value.length <= 160 && !/[/.\[\]#?]/.test(value);
}

export async function PATCH(request: Request, context: { params: Promise<{ orderId: string }> }) {
  try {
    await requireAdmin(request);
    const { orderId } = await context.params;
    if (!validOrderId(orderId)) return NextResponse.json({ success: false, message: "Order not found." }, { status: 404 });
    const body = await request.json().catch(() => null) as { status?: unknown } | null;
    if (typeof body?.status !== "string") return NextResponse.json({ success: false, message: "Choose a valid next order status." }, { status: 400 });
    const targetRaw = body.status.toLowerCase().trim().replaceAll(" ", "_");
    const targetStatus = targetRaw === "cod_confirmed" ? "cod_confirmed" : normalizeOrderStatus(targetRaw);
    if (!["confirmed", "cod_confirmed", "preparing", "in_transit", "out_for_delivery", "delivered", "cancelled", "rto"].includes(targetStatus)) {
      return NextResponse.json({ success: false, message: "That status cannot be set directly." }, { status: 400 });
    }
    const ref = getAdminDb().collection("orders").doc(orderId);
    const beforeTransition = await ref.get();
    if (beforeTransition.exists) {
      const expiryState = await reconcileExpiredPrepaidOrder(ref);
      if (["pending", "resumable", "unresolved", "manual_review"].includes(expiryState)) {
        return NextResponse.json({ success: false, message: "Payment has expired and is still being reconciled. Do not process or cancel this order yet." }, { status: 409 });
      }
      if (targetStatus === "cancelled") {
        const beforeData = beforeTransition.data() ?? {};
        const beforePayment = beforeData.payment && typeof beforeData.payment === "object" ? beforeData.payment as Record<string, unknown> : {};
        const method = canonicalPaymentMethod(beforeData.paymentMethod ?? beforePayment.method);
        const paymentStatus = String(beforeData.paymentStatus ?? beforePayment.status ?? "").toLowerCase();
        const hasProviderOrder = typeof beforePayment.razorpayOrderId === "string" && beforePayment.razorpayOrderId.length > 0;
        if (method === "PREPAID" && paymentStatus !== "paid" && paymentStatus !== "failed" && hasProviderOrder) {
          if (expiryState === "paid" || expiryState === "captured") return NextResponse.json({ success: false, message: "This payment is confirmed. Refresh the order before taking another action." }, { status: 409 });
          if (expiryState !== "expired") return NextResponse.json({ success: false, message: "Razorpay has not confirmed this payment as failed. The order and stock remain safely on hold." }, { status: 409 });
        }
      }
    }
    let nextStatus: OrderStatus | null = null;
    await getAdminDb().runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) return;
      const data = snapshot.data() ?? {};
      const shipping = data.shipping && typeof data.shipping === "object" ? data.shipping as Record<string, unknown> : {};
      const rawCurrent = typeof data.orderStatus === "string" ? data.orderStatus : "";
      const current = ["pending_payment", "cod_pending_confirmation", "cod_confirmed"].includes(rawCurrent) ? rawCurrent : normalizeOrderStatus(rawCurrent || shipping.status);
      if (targetStatus === "cancelled" && !canSafelyCancelPrepaidOrder(data)) return;
      const update = prepareAdminOrderStatusUpdate({ data, currentStatus: current, targetStatus });
      if (!update.ok) return;
      if (targetStatus === "cancelled") await releaseInventoryReservation(transaction, ref, data);
      nextStatus = targetStatus as OrderStatus;
      transaction.update(ref, update.patch);
    });
    if (nextStatus === null) {
      const exists = await ref.get();
      if (!exists.exists) return NextResponse.json({ success: false, message: "Order not found." }, { status: 404 });
      return NextResponse.json({ success: false, message: "That order status transition is not allowed." }, { status: 409 });
    }
    return NextResponse.json({ success: true, status: nextStatus });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof AdminAccessError ? error.message : "Could not update order status." }, { status });
  }
}
