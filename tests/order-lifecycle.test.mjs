import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { reserveAvailable, releaseReserved, commitReserved, capturedPaymentDisposition } from "../src/lib/inventory-rules.mjs";
import {
  canCancelBeforeDispatch, canConfirmCod, canCreateRazorpayOrder, canDispatchOrder, canProcessOrder,
  canReleaseExpiredPrepaid, capturedReservationOutcome, codCollectionDecision, codPaymentStatusAfterDelivery, expiredPaymentResolution,
  codReturnRequiresReturnWorkflow, classifyRazorpayOrderSchema, legacyCapturedPaymentDecision,
  hasOpenRazorpayPayment, razorpayOrderMatchesInternalId, razorpayPaymentMatchesExpected, resolveInternalOrderIdFromRazorpayOrder,
  razorpayRetryDisposition, safeHexSignatureMatch, shouldExpireCod,
} from "../src/lib/order-lifecycle.mjs";
import { prepareAdminOrderStatusUpdate } from "../src/lib/admin-order-status.mjs";

const verified = { quantity: 2, reservedQuantity: 0, physicalStockVerified: true, physicalStockVerifiedAt: new Date() };

test("PREPAID: retries keep reservations while any provider payment remains open", () => {
  assert.equal(hasOpenRazorpayPayment([{ status: "authorized", created_at: 1 }]), true);
  assert.equal(hasOpenRazorpayPayment([{ status: "created" }]), true);
  assert.equal(hasOpenRazorpayPayment([{ status: "failed" }]), false);
  assert.equal(hasOpenRazorpayPayment([]), false);
});

test("PREPAID: created payment attempts resume, while authorized payments remain blocked", () => {
  assert.equal(razorpayRetryDisposition([{ status: "created" }]), "resumable");
  assert.equal(razorpayRetryDisposition([{ status: "authorized" }]), "authorized");
  assert.equal(razorpayRetryDisposition([{ status: "failed" }]), "retryable");
  assert.equal(razorpayRetryDisposition([]), "retryable");
  assert.equal(razorpayRetryDisposition([{ status: "created" }, { status: "captured" }]), "captured");
  assert.equal(expiredPaymentResolution([{ status: "created", created_at: 1 }]), "resumable");
  assert.equal(expiredPaymentResolution([{ status: "authorized", created_at: 1 }]), "pending");
  assert.equal(expiredPaymentResolution([{ status: "failed" }]), "safe_to_release");
  assert.equal(expiredPaymentResolution([]), "unresolved");
  assert.equal(expiredPaymentResolution(undefined), "unresolved");
  assert.equal(expiredPaymentResolution([{ status: "failed" }, { status: "captured" }]), "unresolved");
});

test("admin can prepare a paid confirmed order with normalized reservation states", () => {
  const result = prepareAdminOrderStatusUpdate({
    currentStatus: "confirmed", targetStatus: "preparing",
    data: {
      paymentMethod: "PREPAID", paymentStatus: "PAID",
      inventoryReservation: { status: "COMMITTED", items: [{ sku: "sku-a", quantity: 1 }] },
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.patch.orderStatus, "preparing");
  assert.equal(Object.hasOwn(result.patch, "codConfirmationExpiresAt"), false);
});

test("COD manual confirmation remains unpaid and requires its active reservation", () => {
  const order = { paymentMethod: "COD", paymentStatus: "COLLECT_ON_DELIVERY", inventoryReservation: { status: "RESERVED", items: [{ sku: "sku-a", quantity: 1 }] } };
  assert.equal(prepareAdminOrderStatusUpdate({ currentStatus: "cod_pending_confirmation", targetStatus: "cod_confirmed", data: order }).ok, true);
  assert.equal(prepareAdminOrderStatusUpdate({ currentStatus: "cod_pending_confirmation", targetStatus: "confirmed", data: order }).ok, false);
  assert.equal(prepareAdminOrderStatusUpdate({ currentStatus: "cod_pending_confirmation", targetStatus: "cod_confirmed", data: { ...order, inventoryReservation: { status: "released", items: [{ sku: "sku-a", quantity: 1 }] } } }).ok, false);
});

test("admin can confirm and prepare prepaid or COD orders with inventory explicitly not required", () => {
  const prepaid = {
    paymentMethod: "PREPAID", paymentStatus: "PAID", orderStatus: "confirmed",
    inventoryReservation: { status: "NOT_REQUIRED", tracking: "not_tracked", items: [] },
  };
  const cod = {
    paymentMethod: "COD", paymentStatus: "COLLECT_ON_DELIVERY", orderStatus: "cod_pending_confirmation",
    inventoryReservation: { status: "NOT_REQUIRED", tracking: "not_tracked", items: [] },
  };
  assert.equal(prepareAdminOrderStatusUpdate({ currentStatus: "confirmed", targetStatus: "preparing", data: prepaid }).ok, true);
  assert.equal(prepareAdminOrderStatusUpdate({ currentStatus: "cod_pending_confirmation", targetStatus: "cod_confirmed", data: cod }).ok, true);
  assert.equal(canDispatchOrder({ method: "PREPAID", paymentStatus: "PAID", orderStatus: "preparing", reservationStatus: "NOT_REQUIRED" }), true);
  assert.equal(canDispatchOrder({ method: "COD", paymentStatus: "COLLECT_ON_DELIVERY", orderStatus: "preparing", reservationStatus: "NOT_REQUIRED" }), true);
});

test("an unpaid prepaid order can never enter preparing", () => {
  const result = prepareAdminOrderStatusUpdate({
    currentStatus: "confirmed", targetStatus: "preparing",
    data: { paymentMethod: "PREPAID", paymentStatus: "PENDING", inventoryReservation: { status: "RESERVED", items: [{ sku: "sku-a", quantity: 1 }] } },
  });
  assert.equal(result.ok, false);
});

test("PREPAID: verified capture commits a reservation", () => {
  const reserved = reserveAvailable(verified, 1);
  assert.equal(reserved.ok, true);
  assert.deepEqual(commitReserved({ ...verified, reservedQuantity: reserved.reserved }, 1), { ok: true, quantity: 1, reserved: 0 });
  assert.deepEqual(capturedReservationOutcome("reserved", 1, true), { status: "committed", manualReview: false });
});

test("PREPAID: failure and expiry release without reducing on-hand quantity", () => {
  for (const reason of ["failure", "expiry"]) {
    const result = releaseReserved({ ...verified, reservedQuantity: 1 }, 1);
    assert.deepEqual(result, { ok: true, quantity: 2, reserved: 0 }, reason);
  }
});

test("expired prepaid release requires an expired pending prepaid order and never releases paid or COD reservations", () => {
  const expiredPending = { method: "PREPAID", paymentRecordMethod: "razorpay", paymentStatus: "PENDING", paymentRecordStatus: "pending", paymentPending: true, orderStatus: "pending_payment", expiresAt: 10, now: 10 };
  assert.equal(canReleaseExpiredPrepaid(expiredPending), true);
  assert.equal(canReleaseExpiredPrepaid({ ...expiredPending, paymentRecordStatus: "paid" }), false);
  assert.equal(canReleaseExpiredPrepaid({ ...expiredPending, paymentRecordMethod: "cod" }), false);
  assert.equal(canReleaseExpiredPrepaid({ ...expiredPending, expiresAt: 11 }), false);
  assert.equal(canReleaseExpiredPrepaid({ ...expiredPending, paymentPending: false }), false);
});

test("PREPAID: duplicate webhook is idempotent for the same captured payment", () => {
  assert.deepEqual(capturedPaymentDisposition("paid", "pay_123", "pay_123"), { alreadyPaid: true, samePayment: true });
});

test("PREPAID: invalid webhook signature is rejected", () => {
  const expected = createHmac("sha256", "test-secret").update("payload").digest("hex");
  assert.equal(safeHexSignatureMatch(expected, "0".repeat(64)), false);
  assert.equal(safeHexSignatureMatch(expected, expected), true);
});

test("PREPAID: amount, currency, provider order and internal order must match", () => {
  const payment = { id: "pay_1", order_id: "order_1", amount: 5000, currency: "INR", status: "captured", notes: { koshi_order_id: "KF-1" } };
  const expected = { paymentId: "pay_1", providerOrderId: "order_1", amountPaise: 5000, internalOrderId: "KF-1" };
  assert.equal(razorpayPaymentMatchesExpected(payment, expected), true);
  assert.equal(razorpayPaymentMatchesExpected(payment, { ...expected, amountPaise: 6000 }), false);
  assert.equal(razorpayPaymentMatchesExpected({ ...payment, currency: "USD" }, expected), false);
  assert.equal(razorpayOrderMatchesInternalId({ id: "order_1", notes: { koshi_order_id: "KF-1" } }, "order_1", "KF-1"), true);
  assert.equal(razorpayOrderMatchesInternalId({ id: "order_1", notes: { koshi_order_id: "KF-2" } }, "order_1", "KF-1"), false);
});

test("legacy payment correlation accepts exact provider receipt or notes, and rejects conflicting metadata", () => {
  assert.deepEqual(resolveInternalOrderIdFromRazorpayOrder({ id: "order_1", receipt: "KF-legacy-1" }), { ok: true, reason: "receipt", orderId: "KF-legacy-1" });
  assert.deepEqual(resolveInternalOrderIdFromRazorpayOrder({ id: "order_1", notes: { koshi_order_id: "KF-legacy-1" } }), { ok: true, reason: "notes", orderId: "KF-legacy-1" });
  assert.equal(resolveInternalOrderIdFromRazorpayOrder({ id: "order_1", receipt: "KF-legacy-1", notes: { koshi_order_id: "KF-other" } }).reason, "ambiguous");
  assert.equal(resolveInternalOrderIdFromRazorpayOrder({ id: "order_1" }).ok, false);
});

test("legacy classification never treats COD or reservation-era orders as legacy prepaid", () => {
  assert.equal(classifyRazorpayOrderSchema({ payment: { method: "upi", status: "pending" } }), "legacy");
  assert.equal(classifyRazorpayOrderSchema({ payment: { method: "cod", status: "pending" } }), "cod");
  assert.equal(classifyRazorpayOrderSchema({ payment: { method: "razorpay", status: "pending" }, inventoryReservation: { status: "reserved" } }), "current");
  assert.deepEqual(legacyCapturedPaymentDecision({ payment: { method: "upi", status: "pending" } }, "pay_1"), { ok: true, duplicate: false });
  assert.deepEqual(legacyCapturedPaymentDecision({ payment: { method: "upi", status: "paid", transactionId: "pay_1" } }, "pay_1"), { ok: true, duplicate: true });
  assert.equal(legacyCapturedPaymentDecision({ payment: { method: "upi", status: "paid", transactionId: "pay_1" } }, "pay_2").reason, "different_payment_already_paid");
});

test("PREPAID: late capture without an active reservation goes to manual review", () => {
  assert.deepEqual(capturedReservationOutcome("released", 1, false), { status: "needs_manual_review", manualReview: true });
});

test("PREPAID: dispatch is blocked until payment and stock commit", () => {
  assert.equal(canDispatchOrder({ method: "PREPAID", paymentStatus: "PENDING", orderStatus: "preparing", reservationStatus: "RESERVED" }), false);
  assert.equal(canDispatchOrder({ method: "PREPAID", paymentStatus: "PAID", orderStatus: "preparing", reservationStatus: "COMMITTED" }), true);
});

test("COD: order reserves verified sufficient stock", () => {
  assert.equal(reserveAvailable(verified, 2).ok, true);
  assert.equal(canConfirmCod({ method: "COD", paymentStatus: "COLLECT_ON_DELIVERY", reservationStatus: "RESERVED" }), true);
});

test("COD: missing inventory is rejected", () => {
  assert.equal(reserveAvailable(undefined, 1).reason, "unverified");
});

test("COD: unverified inventory is rejected", () => {
  assert.equal(reserveAvailable({ ...verified, physicalStockVerified: false }, 1).reason, "unverified");
});

test("COD: insufficient inventory is rejected", () => {
  assert.equal(reserveAvailable({ ...verified, quantity: 1 }, 2).reason, "insufficient");
});

test("COD: confirmation requires the reservation and collect-on-delivery status", () => {
  assert.equal(canConfirmCod({ method: "COD", paymentStatus: "COLLECT_ON_DELIVERY", reservationStatus: "RESERVED" }), true);
  assert.equal(canConfirmCod({ method: "COD", paymentStatus: "PAID", reservationStatus: "RESERVED" }), false);
  assert.equal(canConfirmCod({ method: "COD", paymentStatus: "COLLECT_ON_DELIVERY", reservationStatus: "RELEASED" }), false);
});

test("COD: dispatch is allowed while payment remains unpaid", () => {
  const order = { method: "COD", paymentStatus: "COLLECT_ON_DELIVERY", orderStatus: "preparing", reservationStatus: "RESERVED" };
  assert.equal(canProcessOrder({ ...order, orderStatus: "cod_confirmed" }), true);
  assert.equal(canDispatchOrder(order), true);
});

test("COD: Razorpay order creation is explicitly disallowed", () => {
  assert.equal(canCreateRazorpayOrder("COD"), false);
  assert.equal(canCreateRazorpayOrder("cod"), false);
  assert.equal(canCreateRazorpayOrder("PREPAID"), true);
});

test("COD: cancellation releases the reservation once", () => {
  const released = releaseReserved({ ...verified, reservedQuantity: 1 }, 1);
  assert.equal(released.ok, true);
  assert.equal(releaseReserved({ ...verified, ...released }, 1).ok, false);
  assert.equal(canCancelBeforeDispatch("cod_confirmed"), true);
});

test("COD: delivery without cash collection remains unpaid", () => {
  assert.equal(codPaymentStatusAfterDelivery("COD"), "COLLECT_ON_DELIVERY");
});

test("COD: collection is accepted only after delivery for the exact total", () => {
  assert.deepEqual(codCollectionDecision({ method: "COD", paymentStatus: "COLLECT_ON_DELIVERY", orderStatus: "delivered", amount: 500, total: 500 }), { ok: true });
  assert.equal(codCollectionDecision({ method: "COD", paymentStatus: "COLLECT_ON_DELIVERY", orderStatus: "shipped", amount: 500, total: 500 }).reason, "not_delivered");
  assert.equal(codCollectionDecision({ method: "COD", paymentStatus: "COLLECT_ON_DELIVERY", orderStatus: "delivered", amount: 499, total: 500 }).reason, "amount_mismatch");
});

test("COD: duplicate collection is rejected after status becomes collected", () => {
  assert.equal(codCollectionDecision({ method: "COD", paymentStatus: "COLLECTED", orderStatus: "delivered", amount: 500, total: 500 }).reason, "already_collected_or_not_due");
});

test("COD: returns after dispatch use return workflow and do not release stock", () => {
  assert.equal(codReturnRequiresReturnWorkflow("shipped"), true);
  assert.equal(canCancelBeforeDispatch("shipped"), false);
});

test("COD: pending confirmation expires and eligible confirmed orders do not", () => {
  assert.equal(shouldExpireCod({ orderStatus: "cod_pending_confirmation", method: "COD", expiresAt: 5, now: 5 }), true);
  assert.equal(shouldExpireCod({ orderStatus: "cod_confirmed", method: "COD", expiresAt: 5, now: 6 }), false);
});
