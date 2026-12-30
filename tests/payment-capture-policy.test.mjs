import assert from "node:assert/strict";
import test from "node:test";
import { applyCurrentCapturedPaymentInTransaction } from "../src/lib/payment-compatibility.mjs";

const ORDER_REF = { id: "order-capture-test" };

function orderWith(reservation, reservationStatus = "NOT_REQUIRED") {
  return {
    orderId: "KF-capture-test",
    userId: "guest-user",
    paymentMethod: "PREPAID",
    paymentStatus: "PENDING",
    paymentPending: true,
    orderStatus: "pending_payment",
    paymentExpiresAt: new Date(Date.now() + 60_000),
    payment: { method: "razorpay", status: "pending", razorpayOrderId: "rzp-order-test" },
    items: [{ sku: "variant-250g", quantity: 1, price: 399 }],
    inventoryReservation: reservation,
    reservationStatus,
  };
}

function captureHarness(order, stock = new Map()) {
  const updates = [];
  let inventoryReads = 0;
  const transaction = {
    async get(ref) {
      if (ref === ORDER_REF) return { exists: true, data: () => order, get: (field) => order[field] };
      inventoryReads += 1;
      const value = stock.get(ref.id);
      return { exists: Boolean(value), get: (field) => value?.[field] };
    },
    update(ref, patch) { updates.push({ ref, patch }); },
  };
  return {
    order,
    transaction,
    updates,
    get inventoryReads() { return inventoryReads; },
    inventoryCollection: { doc: (id) => ({ id }) },
  };
}

async function capture(harness) {
  return applyCurrentCapturedPaymentInTransaction(
    harness.transaction,
    ORDER_REF,
    harness.order,
    "pay-capture-test",
    "rzp-order-test",
    harness.inventoryCollection,
  );
}

test("exact static-first marker captures without any inventory access", async () => {
  const harness = captureHarness(orderWith(
    { status: "not_required", tracking: "not_tracked", items: [] },
    "NOT_REQUIRED",
  ));
  const result = await capture(harness);
  assert.deepEqual(result, { applied: true, duplicate: false, manualReview: false });
  assert.equal(harness.inventoryReads, 0);
  assert.equal(harness.updates[0].patch.orderStatus, "confirmed");
  assert.equal(harness.updates[0].patch.reservationStatus, "NOT_REQUIRED");
});

test("incomplete or contradictory static-first markers capture only into manual review", async (t) => {
  const cases = [
    ["missing reservation items", { status: "not_required", tracking: "not_tracked" }, "NOT_REQUIRED"],
    ["non-empty items with static-first marker", { status: "not_required", tracking: "not_tracked", items: [{ sku: "variant-250g", quantity: 1 }] }, "NOT_REQUIRED"],
    ["missing top-level reservation status", { status: "not_required", tracking: "not_tracked", items: [] }, undefined],
    ["contradictory top-level reservation status", { status: "not_required", tracking: "not_tracked", items: [] }, "RELEASED"],
    ["missing static-first tracking metadata", { status: "not_required", items: [] }, "NOT_REQUIRED"],
  ];
  for (const [name, reservation, status] of cases) {
    await t.test(name, async () => {
      const order = orderWith(reservation, status);
      if (status === undefined) delete order.reservationStatus;
      const harness = captureHarness(order);
      const result = await capture(harness);
      assert.equal(result.applied, true);
      assert.equal(result.manualReview, true);
      assert.equal(harness.inventoryReads, 0);
      assert.equal(harness.updates[0].patch.orderStatus, "verification_pending");
      assert.equal(harness.updates[0].patch.reservationStatus, "MANUAL_REVIEW");
    });
  }
});

test("valid legacy active reservation commits verified stock", async () => {
  const order = orderWith({ status: "reserved", items: [{ sku: "variant-250g", quantity: 1 }] }, "RESERVED");
  const stock = new Map([["variant-250g", {
    sku: "variant-250g", quantity: 5, reservedQuantity: 1,
    physicalStockVerified: true, physicalStockVerifiedAt: new Date(),
  }]]);
  const harness = captureHarness(order, stock);
  const result = await capture(harness);
  assert.deepEqual(result, { applied: true, duplicate: false, manualReview: false });
  assert.equal(harness.inventoryReads, 1);
  assert.ok(harness.updates.some(({ ref, patch }) => ref.id === "variant-250g" && patch.quantity === 4 && patch.reservedQuantity === 0));
  assert.equal(harness.updates.find(({ ref }) => ref === ORDER_REF).patch.reservationStatus, "COMMITTED");
});

test("valid legacy released reservation and malformed legacy items require manual review", async (t) => {
  const cases = [
    ["released reservation", { status: "released", items: [{ sku: "variant-250g", quantity: 1 }] }, "RELEASED"],
    ["malformed SKU", { status: "reserved", items: [{ sku: "   ", quantity: 1 }] }, "RESERVED"],
    ["unsafe quantity", { status: "reserved", items: [{ sku: "variant-250g", quantity: Number.MAX_SAFE_INTEGER + 1 }] }, "RESERVED"],
  ];
  for (const [name, reservation, status] of cases) {
    await t.test(name, async () => {
      const order = orderWith(reservation, status);
      if (status === undefined) delete order.reservationStatus;
      const harness = captureHarness(order);
      const result = await capture(harness);
      assert.equal(result.applied, true);
      assert.equal(result.manualReview, true);
      assert.equal(harness.inventoryReads, 0);
      assert.equal(harness.updates[0].patch.orderStatus, "verification_pending");
      assert.equal(harness.updates[0].patch.reservationStatus, "MANUAL_REVIEW");
    });
  }
});

test("duplicate webhook capture stays idempotent after strict policy validation", async () => {
  const order = orderWith({ status: "not_required", tracking: "not_tracked", items: [] }, "NOT_REQUIRED");
  order.payment.status = "paid";
  order.payment.transactionId = "pay-capture-test";
  const harness = captureHarness(order);
  const result = await capture(harness);
  assert.equal(result.duplicate, true);
  assert.equal(result.samePayment, true);
  assert.equal(harness.updates.length, 0);
  assert.equal(harness.inventoryReads, 0);
});