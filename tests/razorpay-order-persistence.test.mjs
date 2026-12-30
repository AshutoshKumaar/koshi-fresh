import assert from "node:assert/strict";
import test from "node:test";
import { canSafelyCancelPrepaidOrder, prepareAdminOrderStatusUpdate } from "../src/lib/admin-order-status.mjs";
import {
  createOrRecoverRazorpayOrder,
  persistRazorpayOrderInTransaction,
  RazorpayOrderCreationConflictError,
} from "../src/lib/razorpay-order-creation.mjs";

const NOW = 1_800_000_000_000;
const ORDER_REF = { id: "KF-1700000000000-a1b2c3" };
const LEASE_ID = "lease-provider-attempt-1234";
const RECEIPT = "kf-provider-attempt-receipt";

function pendingOrder() {
  return {
    userId: "guest-user",
    orderStatus: "pending_payment",
    paymentMethod: "PREPAID",
    paymentStatus: "PENDING",
    paymentPending: true,
    paymentExpiresAt: new Date(NOW + 60_000),
    inventoryReservation: { status: "not_required", tracking: "not_tracked", items: [] },
    reservationStatus: "NOT_REQUIRED",
    payment: {
      method: "razorpay",
      status: "pending",
      orderCreateLease: { token: LEASE_ID, receipt: RECEIPT, expiresAt: new Date(NOW + 30_000) },
    },
  };
}

function transactionFor(order) {
  const updates = [];
  const transaction = {
    async get(ref) {
      assert.equal(ref, ORDER_REF);
      return {
        exists: true,
        data: () => order,
        get: (field) => order[field],
      };
    },
    update(ref, patch) {
      assert.equal(ref, ORDER_REF);
      updates.push(patch);
      order.payment.razorpayOrderId = patch["payment.razorpayOrderId"];
      delete order.payment.orderCreateLease;
      order.payment.checkoutLease = patch["payment.checkoutLease"];
    },
  };
  return { transaction, updates };
}

test("admin cancellation commits first and provider persistence rejects without returning a payment session", async () => {
  const order = pendingOrder();
  const { transaction, updates } = transactionFor(order);
  let apiSession;
  const providerOrder = {
    id: "order_created_during_cancel",
    receipt: RECEIPT,
    amount: 39900,
    currency: "INR",
    notes: { koshi_order_id: ORDER_REF.id },
  };

  await assert.rejects(
    (async () => {
      const created = await createOrRecoverRazorpayOrder({
        orderId: ORDER_REF.id,
        receipt: RECEIPT,
        amount: 39900,
        findByReceipt: async () => [],
        createOrder: async () => {
          assert.equal(canSafelyCancelPrepaidOrder(order, NOW), true);
          order.orderStatus = "cancelled";
          order.cancellationReason = "Order cancelled before dispatch";
          order.paymentStatus = "FAILED";
          order.payment.status = "failed";
          order.paymentPending = false;
          return providerOrder;
        },
        persistOrder: (providerOrderId) => persistRazorpayOrderInTransaction(transaction, ORDER_REF, {
          userId: "guest-user",
          providerOrderId,
          leaseId: LEASE_ID,
          receipt: RECEIPT,
          now: NOW,
        }),
      });
      apiSession = { success: true, razorpayOrderId: created.id };
    })(),
    (error) => error instanceof RazorpayOrderCreationConflictError,
  );

  assert.equal(apiSession, undefined);
  assert.equal(order.orderStatus, "cancelled");
  assert.equal(order.cancellationReason, "Order cancelled before dispatch");
  assert.equal(order.payment.razorpayOrderId, undefined);
  assert.equal(updates.length, 0);
});

test("provider persistence commits first and latest admin snapshot rejects unsafe cancellation", async () => {
  const order = pendingOrder();
  const { transaction } = transactionFor(order);
  let apiSession;
  const providerOrder = {
    id: "order_created_for_pending",
    receipt: RECEIPT,
    amount: 39900,
    currency: "INR",
    notes: { koshi_order_id: ORDER_REF.id },
  };

  const created = await createOrRecoverRazorpayOrder({
    orderId: ORDER_REF.id,
    receipt: RECEIPT,
    amount: 39900,
    findByReceipt: async () => [],
    createOrder: async () => providerOrder,
    persistOrder: (providerOrderId) => persistRazorpayOrderInTransaction(transaction, ORDER_REF, {
      userId: "guest-user",
      providerOrderId,
      leaseId: LEASE_ID,
      receipt: RECEIPT,
      now: NOW,
    }),
  });
  apiSession = { success: true, razorpayOrderId: created.id };

  assert.equal(canSafelyCancelPrepaidOrder(order, NOW), false);
  assert.equal(order.orderStatus, "pending_payment");
  assert.equal(order.payment.razorpayOrderId, providerOrder.id);
  assert.equal(apiSession.razorpayOrderId, providerOrder.id);
});

test("ordinary prepaid cancellation remains possible without a provider order or active checkout lease", () => {
  const order = pendingOrder();
  delete order.payment.orderCreateLease;
  assert.equal(canSafelyCancelPrepaidOrder(order, NOW), true);
});

test("a verified failed prepaid order can be cancelled after payment reconciliation", () => {
  const order = pendingOrder();
  order.payment.razorpayOrderId = "order_failed_verified";
  order.payment.status = "failed";
  order.paymentStatus = "FAILED";
  order.paymentPending = false;
  delete order.payment.checkoutLease;
  assert.equal(canSafelyCancelPrepaidOrder(order, NOW), true);
});

test("expired or malformed payment and creation leases cannot persist a provider order", async (t) => {
  const cases = [
    ["expired payment window", (order) => { order.paymentExpiresAt = new Date(NOW - 1); }],
    ["malformed payment Date", (order) => { order.paymentExpiresAt = new Date(Number.NaN); }],
    ["NaN payment window", (order) => { order.paymentExpiresAt = Number.NaN; }],
    ["infinite payment window", (order) => { order.paymentExpiresAt = Number.POSITIVE_INFINITY; }],
    ["missing payment window", (order) => { delete order.paymentExpiresAt; }],
    ["payment boundary is expired", (order) => { order.paymentExpiresAt = new Date(NOW); }],
    ["expired creation lease", (order) => { order.payment.orderCreateLease.expiresAt = new Date(NOW - 1); }],
    ["malformed creation lease Date", (order) => { order.payment.orderCreateLease.expiresAt = new Date(Number.NaN); }],
    ["NaN creation lease", (order) => { order.payment.orderCreateLease.expiresAt = Number.NaN; }],
    ["infinite creation lease", (order) => { order.payment.orderCreateLease.expiresAt = Number.POSITIVE_INFINITY; }],
    ["missing creation lease expiry", (order) => { delete order.payment.orderCreateLease.expiresAt; }],
    ["creation lease boundary is expired", (order) => { order.payment.orderCreateLease.expiresAt = new Date(NOW); }],
  ];
  for (const [name, mutate] of cases) {
    await t.test(name, async () => {
      const order = pendingOrder();
      mutate(order);
      const { transaction, updates } = transactionFor(order);
      await assert.rejects(
        persistRazorpayOrderInTransaction(transaction, ORDER_REF, {
          userId: "guest-user",
          providerOrderId: "order_expired_attempt",
          leaseId: LEASE_ID,
          receipt: RECEIPT,
          now: NOW,
        }),
        (error) => error instanceof RazorpayOrderCreationConflictError,
      );
      assert.equal(order.payment.razorpayOrderId, undefined);
      assert.equal(updates.length, 0);
    });
  }
});

test("valid Date and Firestore Timestamp-like future expiries are accepted", async (t) => {
  for (const [name, timestamp] of [
    ["Date", (future) => new Date(future)],
    ["Firestore Timestamp-like", (future) => ({ toDate: () => new Date(future) })],
  ]) {
    await t.test(name, async () => {
      const order = pendingOrder();
      order.paymentExpiresAt = timestamp(NOW + 60_000);
      order.payment.orderCreateLease.expiresAt = timestamp(NOW + 30_000);
      const { transaction, updates } = transactionFor(order);
      const result = await persistRazorpayOrderInTransaction(transaction, ORDER_REF, {
        userId: "guest-user",
        providerOrderId: "order_valid_expiry",
        leaseId: LEASE_ID,
        receipt: RECEIPT,
        now: NOW,
      });
      assert.equal(result, "saved");
      assert.equal(order.payment.razorpayOrderId, "order_valid_expiry");
      assert.equal(updates.length, 1);
    });
  }
});

test("the committed admin cancellation patch alone blocks provider persistence", async () => {
  const order = pendingOrder();
  const update = prepareAdminOrderStatusUpdate({ data: order, currentStatus: "pending_payment", targetStatus: "cancelled" });
  assert.equal(update.ok, true);
  for (const [key, value] of Object.entries(update.patch)) {
    const parts = key.split(".");
    let target = order;
    for (const part of parts.slice(0, -1)) target = target[part] ??= {};
    target[parts.at(-1)] = value;
  }
  const { transaction, updates } = transactionFor(order);
  await assert.rejects(
    persistRazorpayOrderInTransaction(transaction, ORDER_REF, {
      userId: "guest-user", providerOrderId: "order_after_cancel", leaseId: LEASE_ID, receipt: RECEIPT, now: NOW,
    }),
    RazorpayOrderCreationConflictError,
  );
  assert.equal(updates.length, 0);
});
