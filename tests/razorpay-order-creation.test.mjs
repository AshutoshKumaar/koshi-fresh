import assert from "node:assert/strict";
import test from "node:test";
import { resolveInternalOrderIdFromRazorpayOrder } from "../src/lib/order-lifecycle.mjs";
import { claimRazorpayOrderCreationInTransaction } from "../src/lib/payment-retry.mjs";
import { createOrRecoverRazorpayOrder, razorpayOrderCreationReceipt } from "../src/lib/razorpay-order-creation.mjs";

function persistedPendingOrder(overrides = {}) {
  return {
    orderId: "KF-1700000000000-a1b2c3",
    userId: "guest-user",
    paymentMethod: "PREPAID",
    paymentStatus: "PENDING",
    paymentPending: true,
    orderStatus: "pending_payment",
    paymentExpiresAt: new Date(Date.now() + 60_000),
    payment: { method: "razorpay", status: "pending" },
    inventoryReservation: { status: "not_required", tracking: "not_tracked", items: [] },
    reservationStatus: "NOT_REQUIRED",
    ...overrides,
    payment: { method: "razorpay", status: "pending", ...(overrides.payment ?? {}) },
  };
}

function memoryOrderDb(order) {
  const orderRef = { id: order.orderId };
  const inventory = new Map();
  const transaction = {
    async get(ref) {
      if (ref === orderRef) {
        return { exists: true, data: () => order, get: (field) => order[field] };
      }
      const item = inventory.get(ref.id);
      return { exists: Boolean(item), get: (field) => item?.[field] };
    },
    update(ref, patch) {
      if (ref !== orderRef) {
        const item = inventory.get(ref.id) ?? {};
        for (const [key, value] of Object.entries(patch)) item[key] = value;
        inventory.set(ref.id, item);
        return;
      }
      for (const [key, value] of Object.entries(patch)) {
        const parts = key.split(".");
        let target = order;
        for (const part of parts.slice(0, -1)) target = target[part] ??= {};
        target[parts.at(-1)] = value;
      }
    },
  };
  let serial = Promise.resolve();
  const runTransaction = (callback) => {
    const result = serial.then(() => callback(transaction));
    serial = result.then(() => undefined, () => undefined);
    return result;
  };
  return { orderRef, transaction, runTransaction, inventoryCollection: { doc: (id) => ({ id }) } };
}

function claim(db, leaseId, now = Date.now()) {
  return db.runTransaction((transaction) => claimRazorpayOrderCreationInTransaction(transaction, db.orderRef, {
    userId: "guest-user",
    leaseId,
    paymentExpiresAt: new Date(now + 30 * 60_000),
    inventoryCollection: db.inventoryCollection,
    now,
  }));
}

test("same-token concurrent provider creation claims admit only one request", async () => {
  const db = memoryOrderDb(persistedPendingOrder());
  const states = await Promise.all([claim(db, "same-lease-token"), claim(db, "same-lease-token")]);
  assert.deepEqual(states.map((result) => result.state).sort(), ["busy", "create"]);
  assert.equal(states.filter((result) => result.state === "create").length, 1);
});

test("different-token concurrent provider creation claims admit only one request", async () => {
  const db = memoryOrderDb(persistedPendingOrder());
  const states = await Promise.all([claim(db, "first-lease-token"), claim(db, "second-lease-token")]);
  assert.deepEqual(states.map((result) => result.state).sort(), ["busy", "create"]);
});

test("a saved provider order is returned for exact idempotent resume", async () => {
  const db = memoryOrderDb(persistedPendingOrder({ payment: { razorpayOrderId: "order_saved_exact" } }));
  const result = await claim(db, "resume-lease-token");
  assert.deepEqual(result, { state: "ready", orderId: "order_saved_exact" });
});

test("expired creation lease is recovered with its original receipt", async () => {
  const now = Date.now();
  const receipt = "legacy-receipt-123";
  const order = persistedPendingOrder({
    payment: {
      method: "razorpay",
      status: "pending",
      checkoutLease: { token: "old-lease-token", expiresAt: new Date(now - 1000) },
      orderCreateLease: { token: "old-lease-token", receipt, expiresAt: new Date(now - 1000) },
    },
  });
  const db = memoryOrderDb(order);
  const result = await claim(db, "new-lease-token", now);
  assert.deepEqual(result, { state: "create", receipt });
  assert.equal(order.payment.orderCreateLease.receipt, receipt);
  assert.equal(order.payment.orderCreateLease.token, "new-lease-token");
});

test("provider success followed by persistence failure is recovered without another provider order", async () => {
  const orderId = "KF-persist-failure";
  const receipt = razorpayOrderCreationReceipt(orderId, "attempt-1");
  const providerOrders = new Map();
  let providerCreateCalls = 0;
  let persistenceCalls = 0;
  const providerOrder = { id: "order_created_once", receipt, amount: 39900, currency: "INR", notes: { koshi_order_id: orderId } };
  const deps = {
    orderId, receipt, amount: 39900,
    findByReceipt: async (value) => [...providerOrders.values()].filter((order) => order.receipt === value),
    createOrder: async ({ receipt: attemptReceipt, amount, currency, orderId: internalId }) => {
      providerCreateCalls += 1;
      const created = { id: providerOrder.id, receipt: attemptReceipt, amount, currency, notes: { koshi_order_id: internalId } };
      providerOrders.set(created.id, created);
      return created;
    },
    persistOrder: async () => {
      persistenceCalls += 1;
      if (persistenceCalls === 1) throw new Error("simulated Firestore persistence failure");
    },
  };

  await assert.rejects(createOrRecoverRazorpayOrder(deps), /simulated Firestore persistence failure/);
  const recovered = await createOrRecoverRazorpayOrder(deps);
  assert.equal(recovered.id, "order_created_once");
  assert.equal(providerCreateCalls, 1);
  assert.equal(persistenceCalls, 2);
});

test("repeated order requests reuse the provider order already found by receipt", async () => {
  const orderId = "KF-repeat";
  const receipt = razorpayOrderCreationReceipt(orderId, "attempt-repeat");
  let providerCreateCalls = 0;
  const providerOrder = { id: "order_once", receipt, amount: 39900, currency: "INR", notes: { koshi_order_id: orderId } };
  let persistedId;
  const deps = {
    orderId, receipt, amount: 39900,
    findByReceipt: async (value) => value === receipt && persistedId ? [providerOrder] : [],
    createOrder: async () => { providerCreateCalls += 1; return providerOrder; },
    persistOrder: async (id) => { persistedId = id; },
  };
  await createOrRecoverRazorpayOrder(deps);
  await createOrRecoverRazorpayOrder(deps);
  assert.equal(providerCreateCalls, 1);
  assert.equal(persistedId, "order_once");
});

test("provider duplicate-receipt response recovers the existing order instead of reporting success without persistence", async () => {
  const orderId = "KF-duplicate-receipt";
  const receipt = razorpayOrderCreationReceipt(orderId, "attempt-duplicate");
  let lookups = 0;
  let persisted = "";
  const providerOrder = { id: "order_existing", receipt, amount: 39900, currency: "INR", notes: { koshi_order_id: orderId } };
  const result = await createOrRecoverRazorpayOrder({
    orderId, receipt, amount: 39900,
    findByReceipt: async () => (++lookups >= 2 ? [providerOrder] : []),
    createOrder: async () => { throw new Error("duplicate receipt"); },
    persistOrder: async (id) => { persisted = id; },
  });
  assert.equal(result.id, "order_existing");
  assert.equal(persisted, "order_existing");
});

test("an order created with an attempt receipt still resolves to its internal order", () => {
  const orderId = "KF-1700000000000-a1b2c3";
  const receipt = razorpayOrderCreationReceipt(orderId, "lease-provider-attempt-1234");
  assert.deepEqual(resolveInternalOrderIdFromRazorpayOrder({ id: "order_1", receipt, notes: { koshi_order_id: orderId } }), { ok: true, reason: "notes", orderId });
  // An attempt receipt carries no order ID, so it must never be used as one.
  assert.equal(resolveInternalOrderIdFromRazorpayOrder({ id: "order_1", receipt }).ok, false);
  assert.equal(resolveInternalOrderIdFromRazorpayOrder({ id: "order_1", receipt: "KF-other-order", notes: { koshi_order_id: orderId } }).reason, "ambiguous");
});

test("malformed creation lease expiries are never treated as stale", async (t) => {
  for (const [name, expiresAt] of [
    ["Invalid Date", new Date(Number.NaN)],
    ["Timestamp-like Invalid Date", { toDate: () => new Date(Number.NaN) }],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["missing", undefined],
  ]) {
    await t.test(name, async () => {
      const db = memoryOrderDb(persistedPendingOrder({
        payment: { orderCreateLease: { token: "old-lease-token", receipt: "receipt", expiresAt } },
      }));
      assert.deepEqual(await claim(db, "new-lease-token"), { state: "busy" });
    });
  }
});
