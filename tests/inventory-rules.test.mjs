import test from "node:test";
import assert from "node:assert/strict";
import { capturedPaymentDisposition, commitReserved, releaseReserved, reserveAvailable, verifiedAvailable } from "../src/lib/inventory-rules.mjs";

const verifiedStock = (quantity, reservedQuantity = 0) => ({ quantity, reservedQuantity, physicalStockVerified: true, physicalStockVerifiedAt: new Date("2026-12-06T00:00:00Z") });

test("missing stock record is rejected", () => {
  assert.equal(reserveAvailable(undefined, 1).reason, "unverified");
});

test("unverified database quantity is rejected", () => {
  assert.equal(reserveAvailable({ ...verifiedStock(5), physicalStockVerified: false }, 1).reason, "unverified");
});

test("insufficient stock is rejected", () => {
  assert.equal(reserveAvailable(verifiedStock(2, 1), 2).reason, "insufficient");
});

test("sellable quantity never goes below zero", () => {
  assert.deepEqual(verifiedAvailable(verifiedStock(3, 5)), { ok: true, quantity: 3, reserved: 5, available: 0 });
});

test("concurrent reservations cannot oversell when transactions serialize", () => {
  let stock = verifiedStock(1);
  const first = reserveAvailable(stock, 1);
  assert.equal(first.ok, true);
  stock = { ...stock, reservedQuantity: first.reserved };
  assert.equal(reserveAvailable(stock, 1).reason, "insufficient");
});

test("successful payment commits on-hand and reserved quantities once", () => {
  const committed = commitReserved(verifiedStock(3, 2), 2);
  assert.deepEqual(committed, { ok: true, quantity: 1, reserved: 0 });
  assert.equal(commitReserved({ ...verifiedStock(1, 0), ...committed }, 2).ok, false);
});

test("payment failure and expiry release a reservation without changing on-hand stock", () => {
  for (const lifecycle of ["payment failure", "expiry"]) {
    const released = releaseReserved(verifiedStock(5, 2), 2);
    assert.deepEqual(released, { ok: true, quantity: 5, reserved: 0 }, lifecycle);
  }
});

test("duplicate webhook success cannot commit twice", () => {
  const first = capturedPaymentDisposition("pending", null, "pay_123");
  assert.equal(first.alreadyPaid, false);
  const repeated = capturedPaymentDisposition("paid", "pay_123", "pay_123");
  assert.deepEqual(repeated, { alreadyPaid: true, samePayment: true });
  const different = capturedPaymentDisposition("paid", "pay_123", "pay_other");
  assert.deepEqual(different, { alreadyPaid: true, samePayment: false });
});

test("late capture after reservation release is detected for manual review", () => {
  const released = releaseReserved(verifiedStock(1, 1), 1);
  assert.equal(released.ok, true);
  const commit = commitReserved({ ...verifiedStock(1), ...released }, 1);
  assert.equal(commit.ok, false);
});
