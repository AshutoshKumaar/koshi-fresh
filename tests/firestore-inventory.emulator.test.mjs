import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { reserveInventoryInTransaction, releaseInventoryInTransaction, commitInventoryInTransaction } from "../src/lib/firestore-inventory.mjs";
import { restockInventoryOnceInTransaction } from "../src/lib/inventory-restock.mjs";
import { applyRefundWebhookInTransaction, reserveRefundRequestInTransaction } from "../src/lib/refund-lifecycle.mjs";
import { applyCurrentCapturedPaymentInTransaction, applyLegacyCapturedPaymentInTransaction, applyLegacyPaymentFailureInTransaction, releaseExpiredPrepaidInTransaction } from "../src/lib/payment-compatibility.mjs";
import { prepareAdminOrderStatusUpdate } from "../src/lib/admin-order-status.mjs";
import { leaseExistingRazorpayPaymentInTransaction } from "../src/lib/payment-retry.mjs";
import { createOrderOnceInTransaction } from "../src/lib/order-create-once.mjs";
import { evaluateCoupon } from "../src/lib/coupon-rules.mjs";
import { LEGACY_COUPON_DEFAULTS, legacyDiscountAmount } from "../src/lib/legacy-coupon-rules.mjs";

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

suite("Firestore Emulator serializes Admin image references against delete locks", async () => {
  const id = randomUUID();
  const lockRef = db.collection("catalogImageLocks").doc(`catalog__${id}.webp`);
  const imageRef = db.collection("catalogProducts").doc(`image-lock-${id}`);
  const referenceWrite = db.runTransaction(async (transaction) => {
    const lock = await transaction.get(lockRef);
    if (["deleting", "deleted"].includes(lock.get("state"))) throw new Error("Image is locked.");
    transaction.set(imageRef, { images: [`https://firebasestorage.googleapis.com/v0/b/test/o/catalog%2F${id}.webp`] });
  });
  const reserveDeletion = db.runTransaction(async (transaction) => {
    await transaction.get(lockRef);
    transaction.set(lockRef, { state: "deleting" });
  });
  const results = await Promise.allSettled([referenceWrite, reserveDeletion]);
  assert.ok(results.some((result) => result.status === "fulfilled"));
  const [image, lock] = await Promise.all([imageRef.get(), lockRef.get()]);
  if (image.exists) {
    // Mirrors the required second reference scan after taking the deletion lock.
    assert.equal((await db.collection("catalogProducts").where("images", "array-contains", `https://firebasestorage.googleapis.com/v0/b/test/o/catalog%2F${id}.webp`).get()).empty, false);
    await lockRef.set({ state: "ready" });
  } else {
    assert.equal(lock.get("state"), "deleting");
  }
  await lockRef.delete();
  await imageRef.delete().catch(() => undefined);
});

suite("Firestore Emulator revalidates legacy coupon state at order creation without counting usage", async () => {
  const code = "KOSHI15";
  const defaults = LEGACY_COUPON_DEFAULTS[code];
  const couponRef = db.collection("legacyPromotions").doc(code);
  const orderId = `legacy-promo-${randomUUID()}`;
  const claim = (amount) => ({ kind: "legacy", code, amount, couponRef, defaults, evaluate: (stored) => {
    const calculated = legacyDiscountAmount({ ...defaults, ...stored, code }, 500);
    return calculated > 0 ? { ok: true, amount: calculated } : { ok: false, amount: 0 };
  } });
  const requestRef = db.collection("orderRequests").doc(`legacy-${randomUUID()}`);
  const orderRef = db.collection("orders").doc(orderId);
  const result = await db.runTransaction((transaction) => createOrderOnceInTransaction(transaction, {
    requestRef, orderRef, orderId, userId: "fixture-user", orderData: { pricing: { subtotal: 500, discount: 75 } },
    inventoryCollection: inventory, trackedQuantities: new Map(), couponClaim: claim(75),
  }));
  assert.equal(result, orderId);
  assert.equal((await orderRef.get()).get("pricing.discount"), 75);
  assert.equal((await couponRef.get()).exists, false);
  await couponRef.set({ ...defaults, active: false });
  const rejectedOrderId = `legacy-promo-rejected-${randomUUID()}`;
  const rejectedOrderRef = db.collection("orders").doc(rejectedOrderId);
  const rejectedRequestRef = db.collection("orderRequests").doc(`legacy-${randomUUID()}`);
  const rejected = await db.runTransaction((transaction) => createOrderOnceInTransaction(transaction, {
    requestRef: rejectedRequestRef, orderRef: rejectedOrderRef, orderId: rejectedOrderId,
    userId: "fixture-user", orderData: { pricing: { subtotal: 500, discount: 75 } }, inventoryCollection: inventory,
    trackedQuantities: new Map(), couponClaim: claim(75),
  }));
  assert.equal(rejected, "coupon-invalid");
  assert.equal((await rejectedOrderRef.get()).exists, false);
  assert.equal((await couponRef.get()).get("redemptionCount"), undefined);
  await Promise.all([orderRef.delete(), requestRef.delete(), rejectedRequestRef.delete(), couponRef.delete()]);
});

suite("Firestore Emulator atomically applies prepaid and COD admin approvals", async () => {
  const paidId = "admin-paid-" + randomUUID();
  const codId = "admin-cod-" + randomUUID();
  const paidRef = db.collection("orders").doc(paidId);
  const codRef = db.collection("orders").doc(codId);
  await paidRef.create({
    paymentMethod: "PREPAID", paymentStatus: "PAID", payment: { method: "razorpay", status: "paid", transactionId: "pay_fixture" },
    orderStatus: "confirmed", fulfillment: { status: "confirmed" }, shipping: { status: "confirmed" },
    inventoryReservation: { status: "COMMITTED", items: [{ sku: "fixture-paid", quantity: 1 }] }, reservationStatus: "COMMITTED",
    customer: { name: "Fixture customer" }, statusHistory: [{ status: "confirmed", note: "verified" }],
  });
  await codRef.create({
    paymentMethod: "COD", paymentStatus: "COLLECT_ON_DELIVERY", payment: { method: "cod", status: "collect_on_delivery" },
    orderStatus: "cod_pending_confirmation", fulfillment: { status: "cod_pending_confirmation" }, shipping: { status: "pending" },
    inventoryReservation: { status: "RESERVED", items: [{ sku: "fixture-cod", quantity: 1 }] }, reservationStatus: "RESERVED",
    codConfirmationExpiresAt: Timestamp.fromMillis(Date.now() + 60_000), statusHistory: [],
  });

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(paidRef);
    const update = prepareAdminOrderStatusUpdate({ data: snapshot.data(), currentStatus: "confirmed", targetStatus: "preparing" });
    assert.equal(update.ok, true);
    transaction.update(paidRef, update.patch);
  });
  const prepared = await paidRef.get();
  assert.equal(prepared.get("orderStatus"), "preparing");
  assert.equal(prepared.get("payment.transactionId"), "pay_fixture");
  assert.equal(prepared.get("inventoryReservation.status"), "COMMITTED");
  assert.equal(prepared.get("customer.name"), "Fixture customer");
  assert.equal(prepared.get("statusHistory").length, 2);

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(codRef);
    const update = prepareAdminOrderStatusUpdate({ data: snapshot.data(), currentStatus: "cod_pending_confirmation", targetStatus: "cod_confirmed" });
    assert.equal(update.ok, true);
    transaction.update(codRef, update.patch);
  });
  const confirmedCod = await codRef.get();
  assert.equal(confirmedCod.get("orderStatus"), "cod_confirmed");
  assert.equal(confirmedCod.get("paymentStatus"), "COLLECT_ON_DELIVERY");
  assert.equal(confirmedCod.get("payment.status"), "collect_on_delivery");
  assert.equal(confirmedCod.get("inventoryReservation.status"), "RESERVED");
  assert.equal(confirmedCod.get("codConfirmationExpiresAt"), undefined);

  const unpaid = prepareAdminOrderStatusUpdate({
    currentStatus: "confirmed", targetStatus: "preparing",
    data: { paymentMethod: "PREPAID", paymentStatus: "PENDING", inventoryReservation: { status: "RESERVED", items: [{ sku: "fixture", quantity: 1 }] } },
  });
  assert.equal(unpaid.ok, false);
  await paidRef.delete();
  await codRef.delete();
});

suite("Firestore Emulator resumes a pending Razorpay attempt without a second reservation", async () => {
  const id = "resume-" + randomUUID();
  const sku = "resume-stock-" + randomUUID();
  const orderRef = db.collection("orders").doc(id);
  const stockRef = inventory.doc(sku);
  await stockRef.create({ sku, quantity: 3, reservedQuantity: 1, physicalStockVerified: true, physicalStockVerifiedAt: Timestamp.now() });
  await orderRef.create({
    userId: "fixture-user", paymentMethod: "PREPAID", paymentStatus: "PENDING", paymentPending: true,
    payment: { method: "razorpay", status: "pending", razorpayOrderId: "provider-resume" },
    orderStatus: "pending_payment", paymentExpiresAt: Timestamp.fromMillis(Date.now() - 1),
    inventoryReservation: { status: "reserved", items: [{ sku, quantity: 1 }] }, reservationStatus: "RESERVED",
  });
  const resume = (leaseId) => db.runTransaction((transaction) => leaseExistingRazorpayPaymentInTransaction(transaction, orderRef, {
    userId: "fixture-user", providerOrderId: "provider-resume", leaseId, paymentExpiresAt: new Date(Date.now() + 30 * 60_000),
  }));
  assert.equal(await resume("lease-fixture-123456"), "resumed");
  assert.equal(await resume("lease-fixture-123456"), "resumed");
  assert.equal(await resume("lease-other-123456"), "busy");
  assert.equal((await stockRef.get()).get("reservedQuantity"), 1);
  assert.equal((await db.collection("orders").where("userId", "==", "fixture-user").where("payment.razorpayOrderId", "==", "provider-resume").get()).size, 1);
  await orderRef.delete();
  await stockRef.delete();
});

suite("Firestore Emulator deduplicates order creation and reserves stock once", async () => {
  const id = "idempotent-" + randomUUID();
  const sku = "idempotent-stock-" + randomUUID();
  const orderRef = db.collection("orders").doc(id);
  const requestRef = db.collection("orderRequests").doc("request-" + randomUUID());
  const stockRef = inventory.doc(sku);
  await stockRef.create({ sku, quantity: 4, reservedQuantity: 0, physicalStockVerified: true, physicalStockVerifiedAt: Timestamp.now() });
  const orderData = { orderId: id, userId: "fixture-user", orderStatus: "pending_payment", payment: { method: "razorpay", status: "pending" }, inventoryReservation: { status: "reserved", items: [{ sku, quantity: 1 }] } };
  const create = () => db.runTransaction((transaction) => createOrderOnceInTransaction(transaction, {
    requestRef, orderRef, orderId: id, userId: "fixture-user", orderData, inventoryCollection: inventory, trackedQuantities: new Map([[sku, 1]]),
  }));
  const results = await Promise.all([create(), create()]);
  assert.deepEqual(results, [id, id]);
  assert.equal((await db.collection("orders").where("userId", "==", "fixture-user").where("orderId", "==", id).get()).size, 1);
  assert.equal((await requestRef.get()).get("orderId"), id);
  assert.equal((await stockRef.get()).get("reservedQuantity"), 1);
  await orderRef.delete();
  await requestRef.delete();
  await stockRef.delete();
});

suite("Firestore Emulator serializes coupon redemptions at the total limit", async () => {
  const code = `LIMIT-${randomUUID().slice(0, 8).toUpperCase()}`;
  const couponRef = db.collection("coupons").doc(code);
  await couponRef.create({
    code, active: true, discountType: "fixed", discountValue: 10,
    minimumCartValue: 0, maximumDiscount: null, totalRedemptionLimit: 1,
    perCustomerLimit: 1, redemptionCount: 0, firstOrderOnly: false,
    productSlugs: [], brands: [], skus: [],
    startsAt: Timestamp.fromMillis(Date.now() - 60_000), expiresAt: Timestamp.fromMillis(Date.now() + 60_000),
  });
  const requests = ["customer-a", "customer-b"].map((uid) => {
    const orderId = `coupon-${randomUUID()}`;
    const orderRef = db.collection("orders").doc(orderId);
    const requestRef = db.collection("orderRequests").doc(`coupon-${randomUUID()}`);
    const customerRef = db.collection("couponRedemptions").doc(`${code}_${uid}`);
    const usageRef = db.collection("couponUsage").doc(orderId);
    const ordersQuery = db.collection("orders").where("userId", "==", uid).limit(1);
    const couponClaim = {
      code, amount: 10, couponRef, customerRef, usageRef, ordersQuery,
      evaluate: (stored, priorUses, customerHasPriorOrders) => evaluateCoupon({ ...stored, customerHasPriorOrders }, {
        subtotal: 100, items: [{ slug: "fixture", brand: "Fixture", sku: "FIXTURE-1", price: 100, quantity: 1 }], priorUses,
      }),
    };
    return { uid, orderId, orderRef, requestRef, customerRef, usageRef, couponClaim };
  });
  const create = ({ uid, orderId, orderRef, requestRef, couponClaim }) => db.runTransaction((transaction) => createOrderOnceInTransaction(transaction, {
    requestRef, orderRef, orderId, userId: uid,
    orderData: { orderId, userId: uid, items: [{ name: "Fixture", price: 100, quantity: 1 }], pricing: { subtotal: 100, discount: 10, total: 90 } },
    inventoryCollection: inventory, trackedQuantities: new Map(), couponClaim,
  }));
  try {
    const results = await Promise.all(requests.map(create));
    assert.equal(results.filter((result) => result !== "coupon-invalid").length, 1);
    assert.equal(results.filter((result) => result === "coupon-invalid").length, 1);
    assert.equal((await couponRef.get()).get("redemptionCount"), 1);
    assert.equal((await db.collection("couponUsage").where("code", "==", code).get()).size, 1);
  } finally {
    await Promise.all(requests.flatMap(({ orderRef, requestRef, customerRef, usageRef }) => [orderRef.delete(), requestRef.delete(), customerRef.delete(), usageRef.delete()]));
    await couponRef.delete();
  }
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

suite("Firestore Emulator confirms static-first captured orders without reading or changing inventory", async () => {
  const id = `static-first-paid-${randomUUID()}`;
  const sku = `untracked-${randomUUID()}`;
  const orderRef = db.collection("orders").doc(id);
  await orderRef.create({
    paymentMethod: "PREPAID", paymentStatus: "PENDING", payment: { method: "razorpay", status: "pending", razorpayOrderId: "order_static_first" },
    paymentPending: true, orderStatus: "pending_payment", pricing: { total: 10 }, items: [{ sku, quantity: 2 }],
    inventoryReservation: { status: "not_required", tracking: "not_tracked", items: [] }, reservationStatus: "NOT_REQUIRED",
  });
  const result = await db.runTransaction((transaction) => applyCurrentCapturedPaymentInTransaction(transaction, orderRef, {
    paymentMethod: "PREPAID", paymentStatus: "PENDING", payment: { method: "razorpay", status: "pending", razorpayOrderId: "order_static_first" },
    paymentPending: true, orderStatus: "pending_payment", pricing: { total: 10 }, items: [{ sku, quantity: 2 }],
    inventoryReservation: { status: "not_required", tracking: "not_tracked", items: [] }, reservationStatus: "NOT_REQUIRED",
  }, "pay_static_first", "order_static_first", { doc() { throw new Error("Static-first payment must not access inventory."); } }));
  assert.deepEqual(result, { applied: true, duplicate: false, manualReview: false });
  const saved = await orderRef.get();
  assert.equal(saved.get("paymentStatus"), "PAID");
  assert.equal(saved.get("orderStatus"), "confirmed");
  assert.equal(saved.get("inventoryReservation.status"), "not_required");
  assert.equal(saved.get("reservationStatus"), "NOT_REQUIRED");
  await orderRef.delete();
});

suite("Firestore Emulator keeps delayed captures in manual review after an expired reservation", async () => {
  const id = "delayed-capture-" + randomUUID();
  const sku = "delayed-stock-" + randomUUID();
  const orderRef = db.collection("orders").doc(id);
  const stockRef = inventory.doc(sku);
  await stockRef.create({ sku, quantity: 4, reservedQuantity: 1, physicalStockVerified: true, physicalStockVerifiedAt: Timestamp.now() });
  await orderRef.create({
    paymentMethod: "PREPAID", paymentStatus: "PENDING", paymentPending: true,
    payment: { method: "razorpay", status: "pending", razorpayOrderId: "provider-delayed" },
    orderStatus: "pending_payment", paymentExpiresAt: Timestamp.fromMillis(Date.now() - 1000),
    items: [{ sku, quantity: 1 }], inventoryReservation: { status: "reserved", items: [{ sku, quantity: 1 }] }, reservationStatus: "RESERVED",
  });
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(orderRef);
    const released = await releaseExpiredPrepaidInTransaction(transaction, orderRef, snapshot.data(), inventory);
    assert.equal(released, true);
  });
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(orderRef);
    const result = await applyCurrentCapturedPaymentInTransaction(transaction, orderRef, snapshot.data(), "pay-delayed", "provider-delayed", inventory);
    assert.equal(result.manualReview, true);
  });
  const saved = await orderRef.get();
  assert.equal(saved.get("payment.status"), "paid");
  assert.equal(saved.get("orderStatus"), "verification_pending");
  assert.equal(saved.get("fulfillment.status"), "manual_review");
  assert.equal(saved.get("reservationStatus"), "MANUAL_REVIEW");
  assert.equal((await stockRef.get()).get("quantity"), 4);
  assert.equal((await stockRef.get()).get("reservedQuantity"), 0);
  await orderRef.delete();
  await stockRef.delete();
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
