import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { AdminAccessError, requireAdmin } from "@/lib/admin-access";
import { getAdminDb } from "@/lib/firebase-admin";
import { normalizeOrderStatus, type OrderStatus } from "@/lib/order-status";
import { releaseInventoryReservation } from "@/lib/razorpay";
import { canCancelBeforeDispatch, canConfirmCod, canProcessOrder, canonicalPaymentMethod, codPaymentStatusAfterDelivery, codReturnRequiresReturnWorkflow } from "@/lib/order-lifecycle.mjs";
import { reconcileExpiredPrepaidOrder } from "@/lib/payment-expiry";

export const runtime = "nodejs";

const transitions: Partial<Record<OrderStatus, OrderStatus[]>> = {
  verification_pending: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["cancelled"],
  shipped: ["in_transit", "rto"],
  in_transit: ["out_for_delivery", "rto"],
  out_for_delivery: ["delivered", "rto"],
};
const lifecycleTransitions: Record<string, string[]> = {
  pending_payment: ["cancelled"],
  cod_pending_confirmation: ["cod_confirmed", "cancelled"],
  cod_confirmed: ["preparing", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["cancelled"],
  shipped: ["in_transit", "rto"],
  in_transit: ["out_for_delivery", "rto"],
  out_for_delivery: ["delivered", "rto"],
};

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
      if (["pending", "unresolved", "manual_review"].includes(expiryState)) {
        return NextResponse.json({ success: false, message: "Payment has expired and is still being reconciled. Do not process or cancel this order yet." }, { status: 409 });
      }
    }
    let nextStatus: OrderStatus | null = null;
    await getAdminDb().runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) return;
      const data = snapshot.data() ?? {};
      const payment = data.payment && typeof data.payment === "object" ? data.payment as Record<string, unknown> : {};
      const method = canonicalPaymentMethod(data.paymentMethod ?? payment.method);
      const paymentStatus = data.paymentStatus ?? payment.status;
      const shipping = data.shipping && typeof data.shipping === "object" ? data.shipping as Record<string, unknown> : {};
      const rawCurrent = typeof data.orderStatus === "string" ? data.orderStatus : "";
      const current = ["pending_payment", "cod_pending_confirmation", "cod_confirmed"].includes(rawCurrent) ? rawCurrent : normalizeOrderStatus(rawCurrent || shipping.status);
      if (!(lifecycleTransitions[current] ?? transitions[current as OrderStatus] ?? []).includes(targetStatus)) return;
      const reservation = data.inventoryReservation && typeof data.inventoryReservation === "object" ? data.inventoryReservation as { status?: unknown; items?: unknown } : {};
      const hasTrackedReservation = Array.isArray(reservation.items) && reservation.items.length > 0;
      if (targetStatus === "cod_confirmed") {
        if (!canConfirmCod({ method, paymentStatus, reservationStatus: reservation.status }) || !hasTrackedReservation) return;
      }
      if (targetStatus === "confirmed" && (method === "COD" || paymentStatus !== "PAID" && payment.status !== "paid" || hasTrackedReservation && reservation.status !== "committed")) return;
      if (targetStatus === "preparing") {
        const ready = canProcessOrder({ method, paymentStatus, orderStatus: current, reservationStatus: reservation.status ?? data.reservationStatus });
        if (!ready || hasTrackedReservation && method === "PREPAID" && reservation.status !== "committed" || hasTrackedReservation && method === "COD" && reservation.status !== "reserved" && reservation.status !== "committed") return;
      }
      if (targetStatus === "cancelled") {
        if (!canCancelBeforeDispatch(current) || codReturnRequiresReturnWorkflow(current)) return;
        if (method === "PREPAID" && (paymentStatus === "PAID" || payment.status === "paid")) return;
        await releaseInventoryReservation(transaction, ref, data);
      }
      nextStatus = targetStatus as OrderStatus;
      transaction.update(ref, {
        orderStatus: targetStatus,
        "fulfillment.status": targetStatus,
        "shipping.status": targetStatus,
        ...(targetStatus === "cancelled" && method === "PREPAID" ? { paymentStatus: "FAILED", "payment.status": "failed", "payment.failureReason": "Order cancelled before payment" } : {}),
        ...(targetStatus === "cancelled" ? { cancellationReason: method === "COD" ? "COD order rejected or cancelled before dispatch" : "Order cancelled before dispatch" } : {}),
        ...(targetStatus === "delivered" && method === "COD" ? { paymentStatus: codPaymentStatusAfterDelivery(method), "payment.status": "collect_on_delivery" } : {}),
        codConfirmationExpiresAt: targetStatus === "cod_confirmed" ? FieldValue.delete() : data.codConfirmationExpiresAt,
        statusHistory: FieldValue.arrayUnion({ status: targetStatus, timestamp: Timestamp.now(), note: targetStatus === "cod_confirmed" ? "COD order confirmed" : targetStatus === "confirmed" ? "Prepaid order confirmed" : targetStatus === "preparing" ? "Preparation started" : `Order ${targetStatus.replaceAll("_", " ")}` }),
        updatedAt: FieldValue.serverTimestamp(),
      });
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
