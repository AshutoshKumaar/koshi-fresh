import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { reserveInventoryInTransaction, releaseInventoryInTransaction, commitInventoryInTransaction } from "../src/lib/firestore-inventory.mjs";
import { restockInventoryOnceInTransaction } from "../src/lib/inventory-restock.mjs";
import { applyRefundWebhookInTransaction, reserveRefundRequestInTransaction } from "../src/lib/refund-lifecycle.mjs";
import { applyCurrentCapturedPaymentInTransaction, applyLegacyCapturedPaymentInTransaction, applyLegacyPaymentFailureInTransaction, releaseExpiredPrepaidInTransaction } from "../src/lib/payment-compatibility.mjs";

const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;
const suite = emulatorHost ? test : test.skip;
const app = emulatorHost ? initializeApp({ projectId: "demo-koshi-fresh" }, `inventory-test-${randomUUID()}`) : null;
const db = app ? getFirestore(app) : null;
const inventory = db?.collection("inventory");

suite("Firestore Emulator serializes concurrent last-unit reservations", async () => {
  const sku = `test-${randomUUID()}`;
  const ref = inventory.doc(sku);
  await ref.create({ sku, quantity: 1, reservedQuantity: 0, physicalStockVerified: true, physicalStockVerifiedAt: Timestamp.now() });
  const reserve = () => db.runTransaction(async (transaction) => reserveInventoryInTransaction(transaction, inventory, new Map([[sku, 1]]), Timestamp.now()));
  const results = await Promise.all([reserve(), reserve()]);
  assert.equal(results.filter((result) => result.ok).length, 1);
  assert.equal((await ref.get()).get("reservedQuantity"), 1);
  await ref.delete();
});

suite("Firestore Emulator commits a verified reservation exactly once", async () => {
  const sku = `test-${randomUUID()}`;
  const ref = inventory.doc(sku);
  await ref.create({ sku, quantity: 4, reservedQuantity: 2, physicalStockVerified: true, physicalStockVerifiedAt: Timestamp.now() });
  const commit = () => db.runTransaction((transaction) => commitInventoryInTransaction(transaction, inventory, [{ sku, quantity: 2 }], Timestamp.now()));
  const first = await commit();
  const second = await commit();
  assert.equal(first.ok, true);
  assert.equal(second.ok, false);
  const saved = await ref.get();
  assert.equal(saved.get("quantity"), 2);
  assert.equal(saved.get("reservedQuantity"), 0);
  await ref.delete();
});

suite("Firestore Emulator releases an unpaid reservation once", async () => {
  const sku = `test-${randomUUID()}`;
  const ref = inventory.doc(sku);
  await ref.create({ sku, quantity: 4, reservedQuantity: 2, physicalStockVerified: true, physicalStockVerifiedAt: Timestamp.now() });
  const release = () => db.runTransaction((transaction) => releaseInventoryInTransaction(transaction, inventory, [{ sku, quantity: 2 }], Timestamp.now()));
  const first = await release();
  const second = await release();
  assert.equal(first.ok, true);
  assert.equal(second.ok, false);
  const saved = await ref.get();
  assert.equal(saved.get("quantity"), 4);
  assert.equal(saved.get("reservedQuantity"), 0);
  await ref.delete();
});

suite("Firestore Emulator expires an unpaid prepaid reservation exactly once", async () => {
  const id = "expired-" + randomUUID();
  const sku = "expired-stock-" + randomUUID();
  const orderRef = db.collection("orders").doc(id);
  const stockRef = inventory.doc(sku);
  await stockRef.create({ sku, quantity: 5, reservedQuantity: 2, physicalStockVerified: true, physicalStockVerifiedAt: Timestamp.now() });
  await orderRef.create({
    paymentMethod: "PREPAID", paymentStatus: "PENDING", payment: { method: "razorpay", status: "pending", razorpayOrderId: "provider-expired" },
    paymentPending: true, paymentExpiresAt: Timestamp.fromMillis(Date.now() - 1000), orderStatus: "pending_payment",
    inventoryReservation: { status: "reserved", items: [{ sku, quantity: 2 }] }, reservationStatus: "RESERVED",
  });
  const release = () => db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(orderRef);
    return releaseExpiredPrepaidInTransaction(transaction, orderRef, snapshot.data(), inventory);
  });
  assert.equal(await release(), true);
  assert.equal(await release(), false);
  const savedOrder = await orderRef.get();
  const savedStock = await stockRef.get();
  assert.equal(savedOrder.get("payment.status"), "failed");
  assert.equal(savedOrder.get("inventoryReservation.status"), "released");
  assert.equal(savedStock.get("quantity"), 5);
  assert.equal(savedStock.get("reservedQuantity"), 0);
  await Promise.all([orderRef.delete(), stockRef.delete()]);
});

suite("Firestore Emulator preserves paid and COD reservations during expiry checks", async () => {
  for (const [method, paymentStatus, nestedStatus] of [["PREPAID", "PENDING", "paid"], ["COD", "COLLECT_ON_DELIVERY", "collect_on_delivery"]]) {
    const id = "protected-" + randomUUID();
    const sku = "protected-stock-" + randomUUID();
    const orderRef = db.collection("orders").doc(id);
    const stockRef = inventory.doc(sku);
    await stockRef.create({ sku, quantity: 5, reservedQuantity: 1, physicalStockVerified: true, physicalStockVerifiedAt: Timestamp.now() });
    await orderRef.create({
      paymentMethod: method, paymentStatus, payment: { method: method === "COD" ? "cod" : "razorpay", status: nestedStatus },
      paymentPending: true, paymentExpiresAt: Timestamp.fromMillis(Date.now() - 1000), orderStatus: method === "COD" ? "cod_confirmed" : "pending_payment",
      inventoryReservation: { status: "reserved", items: [{ sku, quantity: 1 }] }, reservationStatus: "RESERVED",
    });
    const result = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(orderRef);
      return releaseExpiredPrepaidInTransaction(transaction, orderRef, snapshot.data(), inventory);
    });
    assert.equal(result, false);
    assert.equal((await stockRef.get()).get("reservedQuantity"), 1);
    assert.equal((await orderRef.get()).get("paymentPending"), true);
    await Promise.all([orderRef.delete(), stockRef.delete()]);
  }
});

suite("Firestore Emulator applies a legacy capture once without changing historical snapshots", async () => {
  const id = `legacy-${randomUUID()}`;
  const orderRef = db.collection("orders").doc(id);
  const historicalItems = [{ variantId: "old-variant", name: "Historical name", price: 12.5, quantity: 2 }];
  const historicalPricing = { subtotal: 25, shipping: 4, discount: 0, total: 29 };
  await orderRef.create({ orderId: id, userId: "legacy-user", payment: { method: "upi", status: "pending" }, paymentPending: true, orderStatus: "verification_pending", fulfillment: { status: "verification_pending" }, items: historicalItems, pricing: historicalPricing });
  const apply = () => db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(orderRef);
    return applyLegacyCapturedPaymentInTransaction(transaction, orderRef, snapshot.data(), "pay_legacy", "order_legacy");
  });
  const results = await Promise.all([apply(), apply()]);
  assert.equal(results.filter((result) => result.applied).length, 1);
  assert.equal((await orderRef.get()).get("payment.status"), "paid");
  assert.equal((await orderRef.get()).get("payment.transactionId"), "pay_legacy");
  assert.equal((await orderRef.get()).get("payment.razorpayOrderId"), "order_legacy");
  const saved = await orderRef.get();
  assert.deepEqual(saved.get("items"), historicalItems);
  assert.deepEqual(saved.get("pricing"), historicalPricing);
  assert.equal(saved.get("orderStatus"), "verification_pending");
  assert.equal(saved.get("inventoryReservation"), undefined);
  await orderRef.delete();
});

suite("Firestore Emulator legacy failure never invokes reservation release", async () => {
  const id = `legacy-failed-${randomUUID()}`;
  const sku = `legacy-stock-${randomUUID()}`;
  const orderRef = db.collection("orders").doc(id);
  const stockRef = inventory.doc(sku);
  await stockRef.create({ sku, quantity: 3, reservedQuantity: 0, physicalStockVerified: true, physicalStockVerifiedAt: Timestamp.now() });
  await orderRef.create({ payment: { method: "card", status: "pending" }, paymentPending: true, orderStatus: "verification_pending", items: [{ sku, quantity: 1 }] });
  const failed = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(orderRef);
    return applyLegacyPaymentFailureInTransaction(transaction, orderRef, snapshot.data(), "payment failed");
  });
  assert.equal(failed, true);
  assert.equal((await orderRef.get()).get("payment.status"), "failed");
  assert.equal((await stockRef.get()).get("quantity"), 3);
  assert.equal((await stockRef.get()).get("reservedQuantity"), 0);
  await orderRef.delete(); await stockRef.delete();
});

suite("Firestore Emulator coordinates webhook and verification captures without double committing new stock", async () => {
  const id = `current-${randomUUID()}`;
  const sku = `current-stock-${randomUUID()}`;
  const orderRef = db.collection("orders").doc(id);
  const stockRef = inventory.doc(sku);
  const items = [{ variantId: "variant-current", name: "Current product", price: 10, quantity: 1 }];
  await stockRef.create({ sku, quantity: 2, reservedQuantity: 1, physicalStockVerified: true, physicalStockVerifiedAt: Timestamp.now() });
  await orderRef.create({ paymentMethod: "PREPAID", paymentStatus: "PENDING", payment: { method: "razorpay", status: "pending", razorpayOrderId: "order_current" }, paymentPending: true, orderStatus: "pending_payment", fulfillment: { status: "pending_payment" }, pricing: { total: 10 }, items, inventoryReservation: { status: "reserved", items: [{ sku, quantity: 1 }] }, reservationStatus: "RESERVED" });
  const confirm = () => db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(orderRef);
    return applyCurrentCapturedPaymentInTransaction(transaction, orderRef, snapshot.data(), "pay_current", "order_current", inventory);
  });
  const results = await Promise.all([confirm(), confirm()]);
  assert.equal(results.filter((result) => result.applied).length, 1, JSON.stringify({ results, order: (await orderRef.get()).data(), stock: (await stockRef.get()).data() }));
  assert.equal(results.filter((result) => result.duplicate).length, 1);
  assert.equal((await stockRef.get()).get("quantity"), 1);
  assert.equal((await stockRef.get()).get("reservedQuantity"), 0);
  const saved = await orderRef.get();
  assert.equal(saved.get("payment.status"), "paid");
  assert.equal(saved.get("inventoryReservation.status"), "committed");
  assert.deepEqual(saved.get("items"), items);
  await orderRef.delete(); await stockRef.delete();
});

suite("Firestore Emulator makes webhook-first and verification-first retries idempotent", async () => {
  for (const firstCaller of ["webhook", "verification"]) {
    const id = `${firstCaller}-${randomUUID()}`;
    const sku = `order-${firstCaller}-${randomUUID()}`;
    const orderRef = db.collection("orders").doc(id);
    const stockRef = inventory.doc(sku);
    await stockRef.create({ sku, quantity: 2, reservedQuantity: 1, physicalStockVerified: true, physicalStockVerifiedAt: Timestamp.now() });
    await orderRef.create({ paymentMethod: "PREPAID", paymentStatus: "PENDING", payment: { method: "razorpay", status: "pending", razorpayOrderId: `provider-${firstCaller}` }, paymentPending: true, orderStatus: "pending_payment", pricing: { total: 10 }, items: [{ sku, quantity: 1 }], inventoryReservation: { status: "reserved", items: [{ sku, quantity: 1 }] } });
    const webhook = () => db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(orderRef);
      return applyCurrentCapturedPaymentInTransaction(transaction, orderRef, snapshot.data(), `payment-${firstCaller}`, `provider-${firstCaller}`, inventory);
    });
    const verification = () => db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(orderRef);
      return applyCurrentCapturedPaymentInTransaction(transaction, orderRef, snapshot.data(), `payment-${firstCaller}`, `provider-${firstCaller}`, inventory);
    });
    const [first, second] = firstCaller === "webhook"
      ? [await webhook(), await verification()]
      : [await verification(), await webhook()];
    assert.equal(first.applied, true);
    assert.equal(second.samePayment, true);
    assert.equal((await stockRef.get()).get("quantity"), 1);
    assert.equal((await stockRef.get()).get("reservedQuantity"), 0);
    await orderRef.delete(); await stockRef.delete();
  }
});

suite("Firestore Emulator sends a current-schema capture without a reservation to manual review", async () => {
  const id = `late-capture-${randomUUID()}`;
  const orderRef = db.collection("orders").doc(id);
  await orderRef.create({ paymentMethod: "PREPAID", paymentStatus: "PENDING", payment: { method: "razorpay", status: "pending", razorpayOrderId: "provider-late" }, paymentPending: true, orderStatus: "pending_payment", items: [{ variantId: "v1", quantity: 1 }] });
  const result = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(orderRef);
    return applyCurrentCapturedPaymentInTransaction(transaction, orderRef, snapshot.data(), "payment-late", "provider-late", inventory);
  });
  assert.equal(result.manualReview, true);
  const saved = await orderRef.get();
  assert.equal(saved.get("payment.status"), "paid");
  assert.equal(saved.get("reservationStatus"), "MANUAL_REVIEW");
  assert.equal(saved.get("orderStatus"), "verification_pending");
  assert.equal(saved.get("inventoryReservation.status"), "needs_manual_review");
  assert.equal(saved.get("inventoryReservation.items"), undefined);
  await orderRef.delete();
});

suite("Firestore Emulator admits a paid cancellation refund reservation only once", async () => {
  const id = `test-${randomUUID()}`;
  const orderRef = db.collection("orders").doc(id);
  const refundRef = db.collection("paymentRefunds").doc(id);
  await orderRef.create({ paymentMethod: "PREPAID", paymentStatus: "PAID", payment: { status: "paid", transactionId: "pay_test" }, pricing: { total: 50 }, orderStatus: "preparing", inventoryReservation: { status: "committed", items: [{ sku: id, quantity: 1 }] } });
  const reserve = () => db.runTransaction((transaction) => reserveRefundRequestInTransaction(transaction, { orderRef, refundRef, orderId: id, adminUid: "admin-test", now: Timestamp.now() }));
  const results = await Promise.all([reserve(), reserve()]);
  assert.equal(results.filter((result) => result.ok).length, 1);
  assert.equal((await refundRef.get()).get("status"), "requesting");
  assert.equal((await orderRef.get()).get("orderStatus"), "cancellation_pending");
  const firstKey = (await refundRef.get()).get("idempotencyKey");
  await refundRef.update({ status: "failed", refundId: "rfnd_failed", failureReason: "test failure" });
  await orderRef.update({ orderStatus: "preparing", "cancellationRequest.status": "refund_failed" });
  const retry = await reserve();
  assert.equal(retry.ok, true);
  assert.equal(retry.attempt, 2);
  assert.notEqual(retry.idempotencyKey, firstKey);
  assert.equal((await refundRef.get()).get("attempts").length, 1);
  await refundRef.delete(); await orderRef.delete();
});

suite("Firestore Emulator handles refund pending/success webhook idempotently", async () => {
  const id = `test-${randomUUID()}`;
  const orderRef = db.collection("orders").doc(id);
  const refundRef = db.collection("paymentRefunds").doc(id);
  const eventRef = db.collection("razorpayWebhookEvents").doc(`test-${randomUUID()}`);
  await orderRef.create({ paymentMethod: "PREPAID", paymentStatus: "PAID", payment: { status: "paid", transactionId: "pay_test", refundStatus: "requesting" }, orderStatus: "cancellation_pending", cancellationRequest: { status: "pending_refund", previousOrderStatus: "preparing" } });
  await refundRef.create({ orderId: id, paymentId: "pay_test", amountPaise: 5000, amount: 50, refundId: "rfnd_test", status: "pending" });
  const entity = { id: "rfnd_test", payment_id: "pay_test", amount: 5000, currency: "INR", status: "pending" };
  const pending = await db.runTransaction((transaction) => applyRefundWebhookInTransaction(transaction, { eventRef, refundRef, orderRef, event: "refund.created", refund: entity }));
  assert.equal(pending.accepted, true);
  const duplicate = await db.runTransaction((transaction) => applyRefundWebhookInTransaction(transaction, { eventRef, refundRef, orderRef, event: "refund.created", refund: entity }));
  assert.equal(duplicate.duplicate, true);
  const processedEvent = db.collection("razorpayWebhookEvents").doc(`test-${randomUUID()}`);
  const processed = await db.runTransaction((transaction) => applyRefundWebhookInTransaction(transaction, { eventRef: processedEvent, refundRef, orderRef, event: "refund.processed", refund: { ...entity, status: "processed" } }));
  assert.equal(processed.accepted, true);
  assert.equal((await refundRef.get()).get("status"), "processed");
  const savedOrder = await orderRef.get();
  assert.equal(savedOrder.get("paymentStatus"), "REFUNDED");
  assert.equal(savedOrder.get("orderStatus"), "cancelled");
  await Promise.all([refundRef.delete(), orderRef.delete(), eventRef.delete(), processedEvent.delete()]);
});

suite("Firestore Emulator keeps failed refund unpaid and restores prior fulfillment state", async () => {
  const id = `test-${randomUUID()}`;
  const orderRef = db.collection("orders").doc(id);
  const refundRef = db.collection("paymentRefunds").doc(id);
  const eventRef = db.collection("razorpayWebhookEvents").doc(`test-${randomUUID()}`);
  await orderRef.create({ paymentStatus: "PAID", payment: { status: "paid", transactionId: "pay_fail" }, orderStatus: "cancellation_pending", cancellationRequest: { status: "pending_refund", previousOrderStatus: "preparing" } });
  await refundRef.create({ orderId: id, paymentId: "pay_fail", amountPaise: 5000, amount: 50, refundId: "rfnd_fail", status: "pending" });
  const result = await db.runTransaction((transaction) => applyRefundWebhookInTransaction(transaction, {
    eventRef, refundRef, orderRef, event: "refund.failed",
    refund: { id: "rfnd_fail", payment_id: "pay_fail", amount: 5000, currency: "INR", status: "failed", error_reason: "provider failure" },
  }));
  assert.equal(result.accepted, true);
  const savedOrder = await orderRef.get();
  assert.equal(savedOrder.get("paymentStatus"), "PAID");
  assert.equal(savedOrder.get("orderStatus"), "preparing");
  assert.equal((await refundRef.get()).get("status"), "failed");
  await Promise.all([refundRef.delete(), orderRef.delete(), eventRef.delete()]);
});

suite("Firestore Emulator restocks only after confirmation and exactly once without rewriting history", async () => {
  const id = `test-${randomUUID()}`;
  const orderRef = db.collection("orders").doc(id);
  const auditRef = db.collection("inventoryRestockAudits").doc(id);
  const stockRef = inventory.doc(id);
  const historicalItems = [{ productName: "Legacy product name", sku: id, price: 12.5, quantity: 2 }];
  await stockRef.create({ sku: id, quantity: 3, reservedQuantity: 0, physicalStockVerified: true, physicalStockVerifiedAt: Timestamp.now() });
  const order = { orderStatus: "cancelled", paymentStatus: "REFUNDED", payment: { status: "refunded" }, reservationStatus: "COMMITTED", inventoryReservation: { status: "committed", items: [{ sku: id, quantity: 2 }] }, cancellationRequest: { status: "approved", physicalRestockApproved: true }, items: historicalItems, pricing: { total: 25 } };
  await orderRef.create(order);
  const runRestock = (physicallyConfirmed) => db.runTransaction(async (transaction) => {
    const [snapshot] = await Promise.all([transaction.get(orderRef), transaction.get(auditRef)]);
    return restockInventoryOnceInTransaction(transaction, { orderRef, inventoryCollection: inventory, auditRef, order: snapshot.data(), adminUid: "admin-test", updatedAt: Timestamp.now(), physicallyConfirmed });
  });
  const unconfirmed = await runRestock(false);
  assert.equal(unconfirmed.ok, false);
  assert.equal((await stockRef.get()).get("quantity"), 3);
  const first = await runRestock(true);
  assert.equal(first.ok, true);
  assert.equal(first.items[0].previousQuantity, 3);
  assert.equal(first.items[0].newQuantity, 5);
  const second = await runRestock(true);
  assert.deepEqual(second, { ok: false, reason: "already_restocked" });
  assert.equal((await stockRef.get()).get("quantity"), 5);
  assert.deepEqual((await orderRef.get()).get("items"), historicalItems);
  assert.deepEqual((await orderRef.get()).get("pricing"), { total: 25 });
  assert.equal((await stockRef.get()).get("physicalStockVerified"), true);
  await Promise.all([stockRef.delete(), orderRef.delete(), auditRef.delete()]);
});

test.after(async () => { if (app) await deleteApp(app); });
