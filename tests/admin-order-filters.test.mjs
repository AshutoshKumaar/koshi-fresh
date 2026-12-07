import test from "node:test";
import assert from "node:assert/strict";
import { matchesAdminOrderFilters } from "../src/lib/admin-order-filters.mjs";

const order = (method, status) => ({
  orderId: "KF-123",
  orderStatus: status,
  lifecycleStatus: status,
  customer: { name: "Buyer", email: "buyer@example.test", phone: "9000000000" },
  payment: { method, status: method === "cod" ? "collect_on_delivery" : "paid" },
  shipping: { trackingId: null },
});

test("admin payment filters separate COD from prepaid orders", () => {
  const cod = order("cod", "cod_pending_confirmation");
  const prepaid = order("razorpay", "verification_pending");
  assert.equal(matchesAdminOrderFilters(cod, { method: "cod" }), true);
  assert.equal(matchesAdminOrderFilters(cod, { method: "prepaid" }), false);
  assert.equal(matchesAdminOrderFilters(prepaid, { method: "prepaid" }), true);
  assert.equal(matchesAdminOrderFilters(prepaid, { method: "cod" }), false);
});

test("admin status filter includes the COD manual-confirmation state", () => {
  const cod = order("cod", "cod_pending_confirmation");
  assert.equal(matchesAdminOrderFilters(cod, { status: "cod_pending_confirmation" }), true);
  assert.equal(matchesAdminOrderFilters(cod, { status: "verification_pending" }), false);
});

test("admin search remains available with payment and status filters", () => {
  const cod = order("cod", "cod_confirmed");
  assert.equal(matchesAdminOrderFilters(cod, { query: "buyer", method: "cod", status: "cod_confirmed" }), true);
  assert.equal(matchesAdminOrderFilters(cod, { query: "missing", method: "cod" }), false);
});
