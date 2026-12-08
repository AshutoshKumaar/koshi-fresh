import { canonicalPaymentMethod } from "./order-lifecycle.mjs";

export function matchesAdminOrderFilters(order, { query = "", status = "all", method = "all" } = {}) {
  if (status === "pending_shipment" && order.shipping.trackingId) return false;
  if (status !== "all" && status !== "pending_shipment" && order.lifecycleStatus !== status && order.orderStatus !== status) return false;
  if (method !== "all" && canonicalPaymentMethod(order.payment.method) !== method.toUpperCase()) return false;
  if (!query) return true;
  return [order.orderId, order.customer.name, order.customer.email, order.customer.phone]
    .some((value) => value.toLowerCase().includes(query));
}
