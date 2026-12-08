import "server-only";
import { isoDate, record } from "@/lib/order-access";
import { normalizeOrderStatus } from "@/lib/order-status";

export function adminOrderView(orderId: string, data: Record<string, unknown>) {
  const customer = record(data.customer);
  const address = record(data.address);
  const pricing = record(data.pricing);
  const payment = record(data.payment);
  const reservation = record(data.inventoryReservation);
  const shipping = record(data.shipping);
  const shiprocket = record(data.shiprocket);
  const cancellation = record(data.cancellationRequest);
  const refund = record(data.paymentRefund);
  const inventoryRestock = record(data.inventoryRestock);
  const items = Array.isArray(data.items) ? data.items.map((value) => {
    const item = record(value);
    return {
      name: typeof item.name === "string" ? item.name : "Product",
      sku: typeof item.sku === "string" ? item.sku : typeof item.variantId === "string" ? item.variantId : "",
      quantity: Number(item.quantity) || 0,
      price: Number(item.price) || 0,
      weight: typeof item.weight === "string" ? item.weight : "",
    };
  }) : [];
  const statusHistory = Array.isArray(data.statusHistory) ? data.statusHistory.flatMap((value) => {
    const event = record(value);
    if (typeof event.status !== "string") return [];
    return [{ status: normalizeOrderStatus(event.status), timestamp: isoDate(event.timestamp), note: typeof event.note === "string" ? event.note : null }];
  }) : [];

  return {
    orderId,
    createdAt: isoDate(data.createdAt),
    updatedAt: isoDate(data.updatedAt),
    userId: typeof data.userId === "string" ? data.userId : "",
    orderStatus: normalizeOrderStatus(data.orderStatus ?? shipping.status),
    lifecycleStatus: typeof data.orderStatus === "string" ? data.orderStatus : normalizeOrderStatus(data.orderStatus ?? shipping.status),
    reservationStatus: typeof data.reservationStatus === "string" ? data.reservationStatus : typeof reservation.status === "string" ? reservation.status : "none",
    cancellation: {
      status: typeof cancellation.status === "string" ? cancellation.status : null,
      requestedBy: typeof cancellation.requestedBy === "string" ? cancellation.requestedBy : null,
      requestedAt: isoDate(cancellation.requestedAt),
      physicalRestockStatus: typeof cancellation.physicalRestockStatus === "string" ? cancellation.physicalRestockStatus : "not_required",
      physicalRestockBy: typeof cancellation.physicalRestockBy === "string" ? cancellation.physicalRestockBy : null,
      physicalRestockAt: isoDate(cancellation.physicalRestockAt),
    },
    inventoryRestock: {
      status: typeof inventoryRestock.status === "string" ? inventoryRestock.status : typeof cancellation.physicalRestockStatus === "string" ? cancellation.physicalRestockStatus : "pending",
      completedAt: isoDate(inventoryRestock.completedAt),
      completedBy: typeof inventoryRestock.completedBy === "string" ? inventoryRestock.completedBy : null,
    },
    statusHistory,
    customer: {
      name: typeof customer.name === "string" ? customer.name : "",
      email: typeof customer.email === "string" ? customer.email : "",
      phone: typeof customer.phone === "string" ? customer.phone : "",
      businessName: typeof customer.businessName === "string" ? customer.businessName : null,
      gstin: typeof customer.gstin === "string" ? customer.gstin : null,
    },
    items,
    pricing: { subtotal: Number(pricing.subtotal) || 0, shipping: Number(pricing.shipping) || 0, discount: Number(pricing.discount) || 0, total: Number(pricing.total) || 0 },
    payment: {
      method: typeof data.paymentMethod === "string" ? data.paymentMethod.toLowerCase() : typeof payment.method === "string" ? payment.method : "",
      status: typeof data.paymentStatus === "string" ? data.paymentStatus.toLowerCase() : typeof payment.status === "string" ? payment.status : "pending",
      collectedAmount: Number(payment.collectedAmount) || null,
      collectedAt: isoDate(payment.collectedAt),
      collectedBy: typeof payment.collectedBy === "string" ? payment.collectedBy : null,
      collectionReference: typeof payment.collectionReference === "string" ? payment.collectionReference : null,
      paidAt: isoDate(payment.paidAt),
    },
    refund: {
      id: typeof payment.refundId === "string" ? payment.refundId : typeof refund.refundId === "string" ? refund.refundId : null,
      status: typeof payment.refundStatus === "string" ? payment.refundStatus : typeof refund.status === "string" ? refund.status : null,
      amount: Number(payment.refundAmount ?? refund.amount) || null,
      requestedAt: isoDate(payment.refundRequestedAt ?? refund.requestedAt),
      requestedBy: typeof payment.refundRequestedBy === "string" ? payment.refundRequestedBy : typeof refund.requestedBy === "string" ? refund.requestedBy : null,
      updatedAt: isoDate(payment.refundUpdatedAt ?? refund.updatedAt),
      failureReason: typeof payment.refundFailureReason === "string" ? payment.refundFailureReason : typeof refund.failureReason === "string" ? refund.failureReason : null,
    },
    address: {
      addressLine1: typeof address.addressLine1 === "string" ? address.addressLine1 : "",
      addressLine2: typeof address.addressLine2 === "string" ? address.addressLine2 : "",
      landmark: typeof address.landmark === "string" ? address.landmark : "",
      city: typeof address.city === "string" ? address.city : "",
      state: typeof address.state === "string" ? address.state : "",
      pincode: typeof address.pincode === "string" ? address.pincode : "",
      country: typeof address.country === "string" ? address.country : "India",
    },
    shipping: {
      provider: typeof shipping.provider === "string" ? shipping.provider : null,
      status: typeof shipping.status === "string" ? shipping.status : null,
      courier: typeof shipping.courier === "string" ? shipping.courier : null,
      trackingId: typeof shipping.awb === "string" ? shipping.awb : typeof shiprocket.awb_code === "string" ? shiprocket.awb_code : null,
      trackingUrl: typeof shipping.trackingUrl === "string" ? shipping.trackingUrl : null,
      shipmentId: typeof shipping.shipmentId === "string" || typeof shipping.shipmentId === "number"
        ? String(shipping.shipmentId)
        : typeof shiprocket.shipment_id === "string" || typeof shiprocket.shipment_id === "number" ? String(shiprocket.shipment_id) : null,
      estimatedDeliveryDate: isoDate(shipping.estimatedDeliveryDate),
    },
  };
}
