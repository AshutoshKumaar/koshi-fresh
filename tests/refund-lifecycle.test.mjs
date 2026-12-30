import test from "node:test";
import assert from "node:assert/strict";
import {
  cancellationEligibility, exactFullRefundAmount, normalizeRefundStatus, refundFinalState,
  refundIdempotencyKey, refundWebhookMatches, shouldRestock,
} from "../src/lib/refund-lifecycle.mjs";

const paidOrder = {
  paymentMethod: "PREPAID", paymentStatus: "PAID", payment: { status: "paid", transactionId: "pay_test_1" },
  orderStatus: "preparing", inventoryReservation: { status: "committed", items: [{ sku: "sku-a", quantity: 2 }] },
};

test("eligible captured prepaid order may request cancellation before dispatch", () => {
  assert.deepEqual(cancellationEligibility(paidOrder), { ok: true });
});

test("static-first prepaid order with no inventory reservation can still request a refund", () => {
  const order = {
    ...paidOrder,
    inventoryReservation: { status: "not_required", tracking: "not_tracked", items: [] },
  };
  assert.equal(cancellationEligibility(order).ok, true);
  assert.equal(shouldRestock({ orderStatus: "cancelled", paymentStatus: "REFUNDED", reservationStatus: "not_required", physicallyConfirmed: true }), false);
});

test("paid cancellation is blocked after shipment creation, dispatch, or delivery", () => {
  for (const update of [
    { orderStatus: "shipped" }, { orderStatus: "in_transit" }, { orderStatus: "delivered" },
    { shipping: { shipmentId: "ship_1" } }, { shipping: { trackingId: "AWB1234" } },
    { dispatch: { dispatchedAt: new Date() } },
  ]) assert.equal(cancellationEligibility({ ...paidOrder, ...update }).ok, false);
});

test("refund amounts must equal the captured order total and cannot exceed remaining refundable amount", () => {
  assert.deepEqual(exactFullRefundAmount({ amount: 5000, capturedAmount: 5000, orderTotal: 5000 }), { ok: true });
  assert.equal(exactFullRefundAmount({ amount: 4999, capturedAmount: 5000, orderTotal: 5000 }).reason, "amount_mismatch");
  assert.equal(exactFullRefundAmount({ amount: 5000, capturedAmount: 5000, orderTotal: 5000, priorRefunds: [{ amount: 100, status: "pending" }] }).reason, "prior_refund_exists");
  assert.equal(exactFullRefundAmount({ amount: 5000, capturedAmount: 5000, orderTotal: 5000, priorRefunds: [{ status: "pending" }] }).reason, "prior_refund_exists");
});

test("pending, processed, and failed refund outcomes have distinct order/payment effects", () => {
  assert.equal(normalizeRefundStatus("pending"), "pending");
  assert.deepEqual(refundFinalState("pending"), { paymentStatus: "PAID", orderStatus: "cancellation_pending", cancellationStatus: "pending_refund" });
  assert.deepEqual(refundFinalState("processed"), { paymentStatus: "REFUNDED", orderStatus: "cancelled", cancellationStatus: "approved" });
  assert.deepEqual(refundFinalState("failed"), { paymentStatus: "PAID", orderStatus: "confirmed", cancellationStatus: "refund_failed" });
});

test("refund request has a stable idempotency key and webhook must match refund/payment/amount", () => {
  const key = refundIdempotencyKey("order-1", "pay_test_1");
  assert.equal(key, refundIdempotencyKey("order-1", "pay_test_1"));
  assert.match(key, /^[a-zA-Z0-9_-]{10,}$/);
  const entity = { id: "rfnd_1", payment_id: "pay_test_1", amount: 5000, currency: "INR", status: "processed" };
  assert.equal(refundWebhookMatches(entity, { refundId: "rfnd_1", paymentId: "pay_test_1", amountPaise: 5000 }), true);
  assert.equal(refundWebhookMatches({ ...entity, amount: 1 }, { refundId: "rfnd_1", paymentId: "pay_test_1", amountPaise: 5000 }), false);
});

test("sellable restock requires approved cancellation, completed refund, committed stock, and physical confirmation", () => {
  const input = { orderStatus: "cancelled", paymentStatus: "REFUNDED", reservationStatus: "committed", physicallyConfirmed: true };
  assert.equal(shouldRestock(input), true);
  assert.equal(shouldRestock({ ...input, physicallyConfirmed: false }), false);
  assert.equal(shouldRestock({ ...input, orderStatus: "shipped" }), false);
  assert.equal(shouldRestock({ ...input, shipmentId: "ship_1" }), false);
  assert.equal(shouldRestock({ ...input, reservationStatus: "released" }), false);
});
