import test from "node:test";
import assert from "node:assert/strict";
import { createOrderOnceInTransaction } from "../src/lib/order-create-once.mjs";
import { applyCurrentCapturedPaymentInTransaction } from "../src/lib/payment-compatibility.mjs";
import { canConfirmCod } from "../src/lib/order-lifecycle.mjs";

test("customer order creation does not read inventory or require an inventory document", async () => {
  const created = [];
  const transaction = {
    async get() { return { exists: false }; },
    create(ref, data) { created.push({ ref, data }); },
  };
  const result = await createOrderOnceInTransaction(transaction, {
    requestRef: "request", orderRef: "order", orderId: "KF-test-order", userId: "guest-user",
    orderData: { orderId: "KF-test-order" }, inventoryTrackingEnabled: false,
    inventoryCollection: { doc() { throw new Error("Checkout must not touch inventory."); } },
    trackedQuantities: new Map(),
  });
  assert.equal(result, "KF-test-order");
  assert.deepEqual(created.map((entry) => entry.ref), ["order", "request"]);
});

test("inventory-independent order creation remains idempotent", async () => {
  const docs = new Map();
  const transaction = {
    async get(ref) {
      const value = docs.get(ref);
      return { exists: Boolean(value), get(field) { return value?.[field]; } };
    },
    create(ref, data) { docs.set(ref, data); },
  };
  const input = {
    requestRef: "request", orderRef: "order", orderId: "KF-idempotent", userId: "guest-user",
    orderData: { orderId: "KF-idempotent", inventoryReservation: { status: "not_required", tracking: "not_tracked", items: [] } },
    inventoryTrackingEnabled: false,
  };
  assert.equal(await createOrderOnceInTransaction(transaction, input), "KF-idempotent");
  assert.equal(await createOrderOnceInTransaction(transaction, input), "KF-idempotent");
  assert.equal(docs.size, 2);
});

test("prepaid and COD orders can be created with no inventory collection", async () => {
  const created = [];
  const transaction = { async get() { return { exists: false }; }, create(_ref, data) { created.push(data); } };
  for (const paymentMethod of ["PREPAID", "COD"]) {
    const result = await createOrderOnceInTransaction(transaction, {
      requestRef: `${paymentMethod}-request`, orderRef: `${paymentMethod}-order`, orderId: `KF-${paymentMethod}`, userId: "guest-user",
      orderData: { orderId: `KF-${paymentMethod}`, paymentMethod, inventoryReservation: { status: "not_required", tracking: "not_tracked", items: [] } },
      inventoryTrackingEnabled: false,
    });
    assert.equal(result, `KF-${paymentMethod}`);
  }
  assert.equal(created.filter((data) => data.paymentMethod).length, 2);
});

test("captured payment for a no-inventory order succeeds without claiming a stock deduction", async () => {
  const updates = [];
  const transaction = { update(ref, patch) { updates.push({ ref, patch }); } };
  const data = {
    orderId: "KF-test-order", orderStatus: "pending_payment", paymentPending: true,
    payment: { method: "razorpay", status: "pending" }, paymentExpiresAt: new Date(Date.now() + 60_000),
    items: [{ sku: "SKU-1", quantity: 2 }],
    inventoryReservation: { status: "not_required", tracking: "not_tracked", items: [] },
  };
  const inventoryCollection = { doc() { throw new Error("Inventory must not be read."); } };
  const applied = await applyCurrentCapturedPaymentInTransaction(transaction, "order", data, "pay-test", "rzp-test", inventoryCollection);
  assert.deepEqual(applied, { applied: true, duplicate: false, manualReview: false });
  assert.equal(updates[0].patch["payment.status"], "paid");
  assert.equal(updates[0].patch["inventoryReservation.status"], "not_required");
  assert.equal(updates[0].patch.orderStatus, "confirmed");
  assert.equal(updates[0].patch.reservationStatus, "NOT_REQUIRED");
});

test("duplicate payment delivery remains idempotent for an untracked order", async () => {
  let updated;
  const transaction = { update(_ref, patch) { updated = patch; } };
  const data = { payment: { status: "paid", transactionId: "pay-test" }, inventoryReservation: { status: "not_required", tracking: "not_tracked", items: [] } };
  const result = await applyCurrentCapturedPaymentInTransaction(transaction, "order", data, "pay-test", "rzp-test", { doc() { throw new Error("Inventory must not be read."); } });
  assert.equal(result.duplicate, true);
  assert.equal(updated, undefined);
});

test("COD order workflow accepts an explicit no-inventory marker", () => {
  assert.equal(canConfirmCod({ method: "COD", paymentStatus: "COLLECT_ON_DELIVERY", reservationStatus: "NOT_REQUIRED" }), true);
});
