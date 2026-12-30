import test from "node:test";
import assert from "node:assert/strict";
import { createOrderOnceInTransaction } from "../src/lib/order-create-once.mjs";
import { applyCurrentCapturedPaymentInTransaction } from "../src/lib/payment-compatibility.mjs";
import { leaseExistingRazorpayPaymentInTransaction, prepareRetryableRazorpayPaymentInTransaction } from "../src/lib/payment-retry.mjs";
import { canConfirmCod } from "../src/lib/order-lifecycle.mjs";

function retryTransaction(order, inventory = new Map()) {
  const updates = [];
  const orderRef = { id: "order" };
  const transaction = {
    async get(ref) {
      if (ref === orderRef) return { exists: true, data: () => order, get: (field) => order[field] };
      const value = inventory.get(ref.id);
      return { exists: Boolean(value), get: (field) => value?.[field] };
    },
    update(ref, patch) { updates.push({ ref, patch }); },
  };
  return { transaction, orderRef, updates, inventoryCollection: { doc: (id) => ({ id }) } };
}

function productionPrepaidOrder(overrides = {}) {
  const order = {
    orderId: "KF-1700000000000-a1b2c3",
    userId: "guest-user",
    customer: { name: "Guest Customer", email: "guest@example.test", phone: "9999999999" },
    items: [{ slug: "roasted-makhana", variantId: "variant-250g", sku: "variant-250g", name: "Roasted Makhana", weight: "250 g", price: 399, quantity: 1, image: "/products/roasted-makhana.webp" }],
    pricing: { subtotal: 399, shipping: 0, discount: 0, total: 399 },
    paymentMethod: "PREPAID",
    paymentStatus: "FAILED",
    payment: { method: "razorpay", status: "failed", razorpayOrderId: "order_provider_123" },
    paymentPending: false,
    orderStatus: "pending_payment",
    inventoryReservation: { status: "not_required", tracking: "not_tracked", items: [] },
    reservationStatus: "NOT_REQUIRED",
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
    updatedAt: new Date("2026-12-01T10:00:00.000Z"),
  };
  return {
    ...order,
    ...overrides,
    payment: { ...order.payment, ...overrides.payment },
    ...(Object.hasOwn(overrides, "inventoryReservation") ? { inventoryReservation: overrides.inventoryReservation } : {}),
  };
}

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
    reservationStatus: "NOT_REQUIRED",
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

test("retry for a static-first order skips inventory reservation", async () => {
  const order = productionPrepaidOrder();
  const harness = retryTransaction(order);
  const state = await prepareRetryableRazorpayPaymentInTransaction(harness.transaction, harness.orderRef, {
    userId: "guest-user", leaseId: "lease-static-first", paymentExpiresAt: new Date(Date.now() + 60_000),
    inventoryCollection: { doc() { throw new Error("Static-first retry must not touch inventory."); } },
  });
  assert.equal(state, "ready");
  assert.equal(harness.updates.length, 1);
  assert.equal(harness.updates[0].patch["payment.status"], "pending");
});

test("existing Razorpay payment resumes for an explicitly static-first production order without inventory access", async () => {
  const order = productionPrepaidOrder({
    paymentStatus: "PENDING",
    paymentPending: true,
    payment: { status: "pending" },
    paymentExpiresAt: new Date(Date.now() + 60_000),
  });
  const harness = retryTransaction(order);
  const result = await leaseExistingRazorpayPaymentInTransaction(harness.transaction, harness.orderRef, {
    userId: "guest-user", providerOrderId: "order_provider_123", leaseId: "lease-static-existing", paymentExpiresAt: new Date(Date.now() + 60_000),
  });
  assert.equal(result, "resumed");
  assert.equal(harness.updates.length, 1);
});

test("both retry paths reject missing or malformed production reservation metadata", async () => {
  const cases = [
    ["missing reservation", () => ({ inventoryReservation: undefined })],
    ["missing trackingStatus marker", () => ({ inventoryReservation: { status: "not_required", items: [] } })],
    ["missing reservation status", () => ({ inventoryReservation: { tracking: "not_tracked", items: [] } })],
    ["missing reservation items", () => ({ inventoryReservation: { status: "not_required", tracking: "not_tracked" } })],
    ["null reservation", () => ({ inventoryReservation: null })],
    ["contradictory static marker", () => ({ inventoryReservation: { status: "not_required", tracking: "not_tracked", items: [] }, reservationStatus: "RELEASED" })],
    ["unknown reservation state", () => ({ inventoryReservation: { status: "unknown", tracking: "tracked", items: [{ sku: "variant-250g", quantity: 1 }] }, reservationStatus: "UNKNOWN" })],
    ["contradictory tracking marker", () => ({ inventoryReservation: { status: "reserved", tracking: "not_tracked", items: [{ sku: "variant-250g", quantity: 1 }] }, reservationStatus: "RESERVED" })],
    ["empty SKU in active reservation", () => ({ inventoryReservation: { status: "reserved", tracking: "tracked", items: [{ sku: "", quantity: 1 }] }, reservationStatus: "RESERVED" })],
    ["whitespace SKU in active reservation", () => ({ inventoryReservation: { status: "reserved", tracking: "tracked", items: [{ sku: "   ", quantity: 1 }] }, reservationStatus: "RESERVED" })],
    ["empty SKU in released reservation", () => ({ inventoryReservation: { status: "released", tracking: "tracked", items: [{ sku: "", quantity: 1 }] }, reservationStatus: "RELEASED" })],
    ["whitespace SKU in released reservation", () => ({ inventoryReservation: { status: "released", tracking: "tracked", items: [{ sku: " \t ", quantity: 1 }] }, reservationStatus: "RELEASED" })],
    ["missing SKU", () => ({ inventoryReservation: { status: "reserved", tracking: "tracked", items: [{ quantity: 1 }] }, reservationStatus: "RESERVED" })],
    ["zero quantity", () => ({ inventoryReservation: { status: "reserved", tracking: "tracked", items: [{ sku: "variant-250g", quantity: 0 }] }, reservationStatus: "RESERVED" })],
    ["negative quantity", () => ({ inventoryReservation: { status: "reserved", tracking: "tracked", items: [{ sku: "variant-250g", quantity: -1 }] }, reservationStatus: "RESERVED" })],
    ["fractional quantity", () => ({ inventoryReservation: { status: "reserved", tracking: "tracked", items: [{ sku: "variant-250g", quantity: 1.5 }] }, reservationStatus: "RESERVED" })],
    ["unsafe quantity", () => ({ inventoryReservation: { status: "reserved", tracking: "tracked", items: [{ sku: "variant-250g", quantity: Number.MAX_SAFE_INTEGER + 1 }] }, reservationStatus: "RESERVED" })],
    ["duplicate SKU aggregation overflow", () => ({ inventoryReservation: { status: "reserved", tracking: "tracked", items: [{ sku: "variant-250g", quantity: Number.MAX_SAFE_INTEGER }, { sku: "variant-250g", quantity: 1 }] }, reservationStatus: "RESERVED" })],
  ];

  for (const [name, makeOverride] of cases) {
    const failedOrder = productionPrepaidOrder(makeOverride());
    const failedHarness = retryTransaction(failedOrder);
    assert.equal(await prepareRetryableRazorpayPaymentInTransaction(failedHarness.transaction, failedHarness.orderRef, {
      userId: "guest-user", leaseId: "lease-invalid-failed", paymentExpiresAt: new Date(Date.now() + 60_000),
    }), "reservation-invalid", `${name} must block a failed-payment retry`);
    assert.equal(failedHarness.updates.length, 0);

    const pendingOrder = productionPrepaidOrder({
      ...makeOverride(),
      paymentStatus: "PENDING",
      paymentPending: true,
      payment: { status: "pending" },
    });
    const pendingHarness = retryTransaction(pendingOrder);
    assert.equal(await leaseExistingRazorpayPaymentInTransaction(pendingHarness.transaction, pendingHarness.orderRef, {
      userId: "guest-user", providerOrderId: "order_provider_123", leaseId: "lease-invalid-resume", paymentExpiresAt: new Date(Date.now() + 60_000),
    }), "reservation-invalid", `${name} must block an existing payment resume`);
    assert.equal(pendingHarness.updates.length, 0);
  }
});

test("safe duplicate SKU aggregation is preserved after trimming SKU values", async () => {
  const order = productionPrepaidOrder({
    inventoryReservation: { status: "released", tracking: "tracked", items: [{ sku: " variant-250g ", quantity: 2 }, { sku: "variant-250g", quantity: 3 }] },
    reservationStatus: "RELEASED",
  });
  const stock = new Map([["variant-250g", { sku: "variant-250g", quantity: 5, reservedQuantity: 0, physicalStockVerified: true, physicalStockVerifiedAt: new Date() }]]);
  const harness = retryTransaction(order, stock);
  assert.equal(await prepareRetryableRazorpayPaymentInTransaction(harness.transaction, harness.orderRef, {
    userId: "guest-user", leaseId: "lease-duplicate-sku", paymentExpiresAt: new Date(Date.now() + 60_000), inventoryCollection: harness.inventoryCollection,
  }), "ready");
  assert.ok(harness.updates.some(({ ref, patch }) => ref.id === "variant-250g" && patch.reservedQuantity === 5));

  const pendingOrder = productionPrepaidOrder({
    paymentStatus: "PENDING",
    paymentPending: true,
    payment: { status: "pending" },
    inventoryReservation: { status: "reserved", tracking: "tracked", items: [{ sku: " variant-250g ", quantity: 2 }, { sku: "variant-250g", quantity: 3 }] },
    reservationStatus: "RESERVED",
  });
  const pendingHarness = retryTransaction(pendingOrder);
  assert.equal(await leaseExistingRazorpayPaymentInTransaction(pendingHarness.transaction, pendingHarness.orderRef, {
    userId: "guest-user", providerOrderId: "order_provider_123", leaseId: "lease-duplicate-resume", paymentExpiresAt: new Date(Date.now() + 60_000),
  }), "resumed");
});

test("an already pending payment with its active checkout flag retains existing retry behavior", async () => {
  const order = productionPrepaidOrder({ paymentStatus: "PENDING", paymentPending: true, payment: { status: "pending" } });
  const harness = retryTransaction(order);
  assert.equal(await prepareRetryableRazorpayPaymentInTransaction(harness.transaction, harness.orderRef, {
    userId: "guest-user", leaseId: "lease-pending-order", paymentExpiresAt: new Date(Date.now() + 60_000),
  }), "ready");
});

test("legacy tracked retry with an active reservation reuses it without another inventory read", async () => {
  const order = productionPrepaidOrder({
    userId: "customer",
    inventoryReservation: { status: "reserved", tracking: "tracked", items: [{ sku: "variant-250g", quantity: 1 }] },
    reservationStatus: "RESERVED",
  });
  const harness = retryTransaction(order);
  const state = await prepareRetryableRazorpayPaymentInTransaction(harness.transaction, harness.orderRef, {
    userId: "customer", leaseId: "lease-active-legacy", paymentExpiresAt: new Date(Date.now() + 60_000),
    inventoryCollection: { doc() { throw new Error("An active reservation must be reused."); } },
  });
  assert.equal(state, "ready");
  assert.equal(harness.updates.length, 1);
});

test("legacy tracked retry recovers a released reservation or blocks when verified stock is insufficient or unverified", async () => {
  const order = productionPrepaidOrder({
    userId: "customer",
    inventoryReservation: { status: "released", tracking: "tracked", items: [{ sku: "variant-250g", quantity: 1 }] },
    reservationStatus: "RELEASED",
  });
  const stock = new Map([[
    "variant-250g", { sku: "variant-250g", quantity: 5, reservedQuantity: 0, physicalStockVerified: true, physicalStockVerifiedAt: new Date() },
  ]]);
  const recovered = retryTransaction(order, stock);
  assert.equal(await prepareRetryableRazorpayPaymentInTransaction(recovered.transaction, recovered.orderRef, {
    userId: "customer", leaseId: "lease-recovered", paymentExpiresAt: new Date(Date.now() + 60_000), inventoryCollection: recovered.inventoryCollection,
  }), "ready");
  assert.ok(recovered.updates.some(({ ref, patch }) => ref.id === "variant-250g" && patch.reservedQuantity === 1));
  assert.ok(recovered.updates.some(({ ref, patch }) => ref === recovered.orderRef && patch["inventoryReservation.status"] === "reserved"));

  stock.set("variant-250g", { sku: "variant-250g", quantity: 0, reservedQuantity: 0, physicalStockVerified: true, physicalStockVerifiedAt: new Date() });
  const blocked = retryTransaction(order, stock);
  assert.equal(await prepareRetryableRazorpayPaymentInTransaction(blocked.transaction, blocked.orderRef, {
    userId: "customer", leaseId: "lease-blocked", paymentExpiresAt: new Date(Date.now() + 60_000), inventoryCollection: blocked.inventoryCollection,
  }), "stock-unavailable");
  assert.equal(blocked.updates.length, 0);

  stock.set("variant-250g", { sku: "variant-250g", quantity: 5, reservedQuantity: 0, physicalStockVerified: false, physicalStockVerifiedAt: null });
  const unverified = retryTransaction(order, stock);
  assert.equal(await prepareRetryableRazorpayPaymentInTransaction(unverified.transaction, unverified.orderRef, {
    userId: "customer", leaseId: "lease-unverified", paymentExpiresAt: new Date(Date.now() + 60_000), inventoryCollection: unverified.inventoryCollection,
  }), "stock-unavailable");
  assert.equal(unverified.updates.length, 0);
});

test("captured legacy payment with a released reservation is marked for manual review, not normal fulfillment", async () => {
  const updates = [];
  const data = {
    orderStatus: "pending_payment", paymentPending: true, paymentExpiresAt: new Date(Date.now() + 60_000),
    payment: { method: "razorpay", status: "pending" }, items: [{ sku: "SKU-OLD", quantity: 1 }],
    inventoryReservation: { status: "released", items: [{ sku: "SKU-OLD", quantity: 1 }] },
  };
  const applied = await applyCurrentCapturedPaymentInTransaction({ update: (_ref, patch) => updates.push(patch) }, "order", data, "pay-late", "rzp-old", {
    doc() { throw new Error("A released reservation must not be silently committed."); },
  });
  assert.deepEqual(applied, { applied: true, duplicate: false, manualReview: true });
  assert.equal(updates[0].paymentStatus, "PAID");
  assert.equal(updates[0].reservationStatus, "MANUAL_REVIEW");
  assert.equal(updates[0].orderStatus, "verification_pending");
  assert.equal(updates[0]["fulfillment.status"], undefined);
});

test("expired failed-payment orders cannot enter retry", async () => {
  const order = productionPrepaidOrder({ paymentExpiresAt: new Date(Date.now() - 1) });
  const harness = retryTransaction(order);
  assert.equal(await prepareRetryableRazorpayPaymentInTransaction(harness.transaction, harness.orderRef, {
    userId: "guest-user", leaseId: "lease-expired", paymentExpiresAt: new Date(Date.now() + 60_000),
  }), "expired");
  assert.equal(harness.updates.length, 0);
});

test("payment retry rejects a different owner before any inventory access", async () => {
  const order = productionPrepaidOrder({
    userId: "actual-owner",
    inventoryReservation: { status: "released", tracking: "tracked", items: [{ sku: "variant-250g", quantity: 1 }] },
    reservationStatus: "RELEASED",
  });
  const harness = retryTransaction(order);
  assert.equal(await prepareRetryableRazorpayPaymentInTransaction(harness.transaction, harness.orderRef, {
    userId: "different-owner", leaseId: "lease-wrong-owner", paymentExpiresAt: new Date(Date.now() + 60_000),
    inventoryCollection: { doc() { throw new Error("Wrong owner must not read inventory."); } },
  }), "missing");
  assert.equal(harness.updates.length, 0);
});

test("different concurrent retry leases cannot both acquire the same checkout", async () => {
  const order = productionPrepaidOrder();
  const orderRef = { id: "order" };
  const transaction = {
    async get() { return { exists: true, get: (field) => order[field], data: () => order }; },
    update(_ref, patch) {
      if (patch["payment.status"]) order.payment.status = patch["payment.status"];
      if (Object.hasOwn(patch, "paymentPending")) order.paymentPending = patch.paymentPending;
      if (patch["payment.checkoutLease"]) order.payment.checkoutLease = { ...patch["payment.checkoutLease"], expiresAt: { toDate: () => patch["payment.checkoutLease"].expiresAt } };
    },
  };
  const first = await prepareRetryableRazorpayPaymentInTransaction(transaction, orderRef, {
    userId: "guest-user", leaseId: "lease-first-retry", paymentExpiresAt: new Date(Date.now() + 60_000),
  });
  const second = await prepareRetryableRazorpayPaymentInTransaction(transaction, orderRef, {
    userId: "guest-user", leaseId: "lease-second-retry", paymentExpiresAt: new Date(Date.now() + 60_000),
  });
  assert.equal(first, "ready");
  assert.equal(second, "busy");
});

test("paid and manual-review orders cannot enter the ordinary retry path", async () => {
  const paid = retryTransaction(productionPrepaidOrder({ paymentStatus: "PAID", payment: { status: "paid" } }));
  assert.equal(await prepareRetryableRazorpayPaymentInTransaction(paid.transaction, paid.orderRef, {
    userId: "guest-user", leaseId: "lease-paid-order", paymentExpiresAt: new Date(Date.now() + 60_000),
  }), "paid");
  assert.equal(paid.updates.length, 0);

  const manualReview = retryTransaction(productionPrepaidOrder({
    orderStatus: "verification_pending",
    inventoryReservation: { status: "needs_manual_review", tracking: "tracked", items: [{ sku: "variant-250g", quantity: 1 }] },
    reservationStatus: "MANUAL_REVIEW",
  }));
  assert.equal(await prepareRetryableRazorpayPaymentInTransaction(manualReview.transaction, manualReview.orderRef, {
    userId: "guest-user", leaseId: "lease-manual-review", paymentExpiresAt: new Date(Date.now() + 60_000),
    inventoryCollection: { doc() { throw new Error("Manual-review orders must not retry inventory."); } },
  }), "blocked");
  assert.equal(manualReview.updates.length, 0);
});
