import { createHash, randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";
import { authenticatedUid, isoDate, OrderAccessError } from "@/lib/order-access";
import { getCouponDiscount, getDiscount, getShipmentWeightKg, isPaymentMethod, validateCart } from "@/lib/checkout";
import { getCourierRates, ShiprocketError } from "@/lib/shiprocket";
import { normalizeOrderStatus } from "@/lib/order-status";
import { validateCheckoutField } from "@/lib/checkout-validation";
import { expiryDate } from "@/lib/razorpay";
import { createOrderOnceInTransaction } from "@/lib/order-create-once.mjs";
import { COD_CONFIRMATION_TTL_MS } from "@/lib/order-lifecycle.mjs";
import { getPublicStoreSettings } from "@/lib/catalog";
import { findManagedCouponDocument } from "@/lib/coupon-document-lookup.mjs";

export const runtime = "nodejs";

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ success: false, message }, { status });
}

function idempotencyDocId(uid: string, key: string) {
  return createHash("sha256").update(`${uid}:${key}`).digest("hex");
}

type CouponClaim = {
  kind?: "managed" | "legacy";
  code: string;
  amount: number;
  couponRef: FirebaseFirestore.DocumentReference;
  customerRef?: FirebaseFirestore.DocumentReference;
  usageRef?: FirebaseFirestore.DocumentReference;
  ordersQuery?: FirebaseFirestore.Query;
  defaults?: Record<string, unknown>;
  coupon: { firstOrderOnly: boolean };
  evaluate: (stored: Record<string, unknown>, priorUses?: number, customerHasPriorOrders?: boolean) => { ok: boolean; amount?: number };
};

function fulfillmentState(value: unknown) {
  if (!value || typeof value !== "object") return "pending";
  const status = (value as Record<string, unknown>).status;
  return typeof status === "string" ? status : "pending";
}

const INVENTORY_TRACKED_BRANDS = new Set([
  "Koshi Fresh", "Madhur Phool Makhana", "Krishna Phool Makhana", "Madhuban Phool Makhana",
]);
const usesInventory = (item: { brand: string }) => INVENTORY_TRACKED_BRANDS.has(item.brand);

export async function POST(request: Request) {
  const requestStartedAt = Date.now();
  const debug = (stage: string, startedAt?: number) => {
    console.info("[ORDER DEBUG]", stage, { elapsedMs: Date.now() - requestStartedAt, ...(startedAt === undefined ? {} : { operationMs: Date.now() - startedAt }) });
  };
  debug("request received");
  try {
    const authorization = request.headers.get("authorization") || "";
    const idToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!idToken) return errorResponse("Please sign in to place your order.", 401);

    let decoded;
    const authStartedAt = Date.now();
    debug("auth verification started");
    try {
      decoded = await getAdminAuth().verifyIdToken(idToken);
      debug("auth verification completed", authStartedAt);
    } catch (error) {
      debug("auth verification failed", authStartedAt);
      if (error instanceof Error && error.message.startsWith("Firebase Admin is not configured")) {
        return errorResponse(error.message, 503);
      }
      return errorResponse("Your session could not be verified. Please sign in again.", 401);
    }

    const body = await request.json().catch(() => null);
    debug("request body parsed");
    if (!body || typeof body !== "object") return errorResponse("Invalid order request.");
    const input = body as Record<string, unknown>;
    const idempotencyKey = request.headers.get("idempotency-key")?.trim() || "";
    if (!/^[a-zA-Z0-9-]{16,80}$/.test(idempotencyKey)) return errorResponse("This checkout request is missing a valid idempotency key. Refresh checkout and try again.", 400);
    const requestRef = getAdminDb().collection("orderRequests").doc(idempotencyDocId(decoded.uid, idempotencyKey));
    const previousRequest = await requestRef.get();
    if (previousRequest.exists) {
      const previous = previousRequest.data() ?? {};
      const previousOrderId = typeof previous.orderId === "string" ? previous.orderId : "";
      if (!previousOrderId) return errorResponse("This order request is already being processed. Check My Orders before retrying.", 409);
      const previousOrder = await getAdminDb().collection("orders").doc(previousOrderId).get();
      const previousData = previousOrder.data() ?? {};
      const pricing = previousData.pricing && typeof previousData.pricing === "object" ? previousData.pricing as Record<string, unknown> : {};
      return NextResponse.json({ success: true, orderSaved: true, replayed: true, orderId: previousOrderId, createdAt: isoDate(previousData.createdAt), total: Number(pricing.total) || 0, paymentStatus: (previousData.payment as { status?: string } | undefined)?.status || "pending", paymentMethod: (previousData.payment as { method?: string } | undefined)?.method || "", fulfillment: { status: fulfillmentState(previousData.fulfillment) } }, { status: 200 });
    }
    const customer = input.customer as Record<string, unknown> | null;
    const address = input.address as Record<string, unknown> | null;
    if (!customer || !address) return errorResponse("Enter your delivery details to continue.");
    if ((customer.businessName !== undefined && typeof customer.businessName !== "string") || (customer.gstin !== undefined && typeof customer.gstin !== "string")) return errorResponse("Business invoice details are invalid.");
    if ((address.addressLine2 !== undefined && typeof address.addressLine2 !== "string") || (address.landmark !== undefined && typeof address.landmark !== "string")) return errorResponse("Your delivery address details are invalid.");
    const name = typeof customer.name === "string" ? customer.name.trim() : "";
    const phone = typeof customer.phone === "string" ? customer.phone.replace(/[\s()-]/g, "") : "";
    const addressLine1 = typeof address.addressLine1 === "string" ? address.addressLine1.trim() : "";
    const addressLine2 = typeof address.addressLine2 === "string" ? address.addressLine2.trim() : "";
    const landmark = typeof address.landmark === "string" ? address.landmark.trim() : "";
    const city = typeof address.city === "string" ? address.city.trim() : "";
    const state = typeof address.state === "string" ? address.state.trim() : "";
    const pincode = typeof address.pincode === "string" ? address.pincode.trim() : "";
    const businessName = typeof customer.businessName === "string" ? customer.businessName.trim() : "";
    const gstin = typeof customer.gstin === "string" ? customer.gstin.trim().replace(/\s/g, "").toUpperCase() : "";
    const businessOrder = Boolean(businessName || gstin);
    if (
      validateCheckoutField("name", name) || validateCheckoutField("phone", phone) ||
      validateCheckoutField("streetAddress", addressLine1) || validateCheckoutField("locality", addressLine2) ||
      validateCheckoutField("landmark", landmark) || validateCheckoutField("city", city) ||
      validateCheckoutField("state", state) || validateCheckoutField("pincode", pincode) ||
      validateCheckoutField("businessName", businessName, businessOrder) || validateCheckoutField("gstin", gstin, businessOrder)
    ) {
      return errorResponse("Check your contact, delivery address, and business invoice details.");
    }
    if (!isPaymentMethod(input.paymentMethod)) return errorResponse("Select a valid payment method.");
    if (input.couponCode !== undefined && (typeof input.couponCode !== "string" || input.couponCode.length > 24)) return errorResponse("This coupon code is invalid.");
    let items;
    try {
      items = await validateCart(input.cartItems);
    } catch (error) {
      return errorResponse(error instanceof Error ? error.message : "Your cart is invalid.");
    }
    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const discount = typeof input.couponCode === "string" && ["KOSHI15", "FIRST15"].includes(input.couponCode.trim().toUpperCase())
      ? await getDiscount(input.couponCode, subtotal)
      : await getCouponDiscount(input.couponCode, subtotal, items, decoded.uid);
    if (typeof input.couponCode === "string" && input.couponCode.trim() && !discount.code) return errorResponse("This coupon is not valid.");
    if (!Number.isInteger(input.courierId) || (input.courierId as number) < 1) return errorResponse("Select an available delivery option.");

    let weightKg;
    try {
      weightKg = getShipmentWeightKg(items);
    } catch (error) {
      return errorResponse(error instanceof Error ? error.message : "Shipment weight is unavailable.", 503);
    }
    debug("request validation complete");
    let currentRates;
    const ratesStartedAt = Date.now();
    debug("rate lookup started");
    try {
      currentRates = await getCourierRates({ deliveryPincode: pincode, weightKg, paymentMethod: input.paymentMethod, declaredValue: subtotal - discount.amount });
      debug("rate lookup completed", ratesStartedAt);
    } catch (error) {
      debug("rate lookup failed", ratesStartedAt);
      if (error instanceof ShiprocketError) return errorResponse(error.message, error.code === "configuration" ? 503 : 502);
      throw error;
    }
    const selectedRate = currentRates.find((rate) => rate.courierId === input.courierId);
    if (!selectedRate) {
      if (input.paymentMethod === "cod" && currentRates.length === 0) {
        const prepaidRatesStartedAt = Date.now();
        debug("prepaid fallback rate lookup started");
        const prepaidRates = await getCourierRates({ deliveryPincode: pincode, weightKg, paymentMethod: "upi", declaredValue: subtotal - discount.amount });
        debug("prepaid fallback rate lookup completed", prepaidRatesStartedAt);
        if (prepaidRates.length) return errorResponse("COD is not available for this pincode. Select prepaid and check rates again.", 409);
      }
      return errorResponse("That delivery option is no longer available. Check rates again.", 409);
    }

    const settings = await getPublicStoreSettings();
    const shippingCharge = subtotal - discount.amount >= settings.freeShippingThreshold ? 0 : selectedRate.shippingCharge;
    const total = Math.max(0, subtotal - discount.amount + shippingCharge);
    const orderId = `KF-${Date.now()}-${randomUUID().slice(0, 6)}`;
    const adminDb = getAdminDb();
    const orderRef = adminDb.collection("orders").doc(orderId);
    const finalRequestRef = adminDb.collection("orderRequests").doc(idempotencyDocId(decoded.uid, idempotencyKey));
    const eventTimestamp = new Date();
    const orderData = {
      orderId,
      userId: decoded.uid,
      customer: { name, email: decoded.email || "", phone, businessName: businessName || null, gstin: gstin || null },
      items: items.map(({ slug, variantId, name: itemName, weight, price, quantity, image }) => ({ slug, variantId, sku: variantId, name: itemName, weight, price, quantity, image })),
      address: { addressLine1, addressLine2, landmark, city, state, pincode, country: "India" },
      pricing: { subtotal, shipping: shippingCharge, discount: discount.amount, total },
      couponCode: discount.code || null,
      paymentMethod: input.paymentMethod === "cod" ? "COD" : "PREPAID",
      paymentStatus: input.paymentMethod === "cod" ? "COLLECT_ON_DELIVERY" : "PENDING",
      payment: { method: input.paymentMethod === "cod" ? "cod" : "razorpay", status: input.paymentMethod === "cod" ? "collect_on_delivery" : "pending" },
      paymentPending: input.paymentMethod !== "cod",
      ...(input.paymentMethod !== "cod" ? { paymentExpiresAt: expiryDate() } : {}),
      ...(input.paymentMethod === "cod" ? { codConfirmationExpiresAt: new Date(Date.now() + COD_CONFIRMATION_TTL_MS) } : {}),
      orderStatus: input.paymentMethod === "cod" ? "cod_pending_confirmation" : "pending_payment",
      fulfillment: { status: input.paymentMethod === "cod" ? "cod_pending_confirmation" : "pending_payment" },
      statusHistory: [
        { status: "created", timestamp: eventTimestamp, note: "Order received" },
        { status: input.paymentMethod === "cod" ? "cod_pending_confirmation" : "pending_payment", timestamp: eventTimestamp, note: input.paymentMethod === "cod" ? "COD order awaiting confirmation" : "Awaiting Razorpay payment" },
      ],
      shipping: {
        provider: null,
        courier: null,
        courierId: null,
        shippingCharge,
        serviceabilityCheckedAt: FieldValue.serverTimestamp(),
        awb: null,
        trackingUrl: null,
        status: "pending",
      },
      shiprocket: null,
      ...(items.some(usesInventory) ? { inventoryReservation: {
        status: "reserved",
        items: items.filter(usesInventory).map(({ sku, quantity }) => ({ sku, quantity })),
      }, reservationStatus: "RESERVED" } : {}),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };
    const orderSetStartedAt = Date.now();
    debug("firestore order.set started");
    const trackedQuantities = items.filter(usesInventory).reduce((bySku, item) => {
      bySku.set(item.sku, (bySku.get(item.sku) ?? 0) + item.quantity);
      return bySku;
    }, new Map<string, number>());
    let couponClaim: CouponClaim | undefined;
    if (discount.code && ["KOSHI15", "FIRST15"].includes(discount.code)) {
      const { LEGACY_COUPON_DEFAULTS, legacyDiscountAmount } = await import("@/lib/legacy-coupon-rules.mjs");
      const defaults = LEGACY_COUPON_DEFAULTS[discount.code as keyof typeof LEGACY_COUPON_DEFAULTS];
      couponClaim = {
        kind: "legacy", code: discount.code, amount: discount.amount,
        couponRef: adminDb.collection("legacyPromotions").doc(discount.code), defaults,
        coupon: { firstOrderOnly: false },
        evaluate: (stored: Record<string, unknown>) => {
          const promotion = { ...defaults, ...stored, code: discount.code };
          const amount = legacyDiscountAmount(promotion, subtotal);
          return amount > 0 ? { ok: true, amount } : { ok: false, amount: 0 };
        },
      };
    }
    if (discount.code && !["KOSHI15", "FIRST15"].includes(discount.code)) {
      // Use the same code-field fallback as checkout validation. Older managed
      // coupons can have auto-generated Firestore IDs instead of their code as ID.
      const couponSnapshot = await findManagedCouponDocument(adminDb.collection("coupons"), discount.code);
      if (!couponSnapshot) return errorResponse("This coupon is no longer available. Please refresh checkout and try again.", 409);
      const couponRef = couponSnapshot.ref;
      const customerRef = adminDb.collection("couponRedemptions").doc(`${discount.code}_${decoded.uid}`);
      const usageRef = adminDb.collection("couponUsage").doc(orderId);
      const ordersQuery = adminDb.collection("orders").where("userId", "==", decoded.uid).limit(1);
      const { evaluateCoupon } = await import("@/lib/coupon-rules.mjs");
      const claim: CouponClaim = {
        kind: "managed",
        code: discount.code, amount: discount.amount, couponRef, customerRef, usageRef, ordersQuery,
        coupon: { firstOrderOnly: couponSnapshot.get("firstOrderOnly") === true },
        evaluate: (stored: Record<string, unknown>, priorUses = 0, customerHasPriorOrders = false) => evaluateCoupon({ ...stored, code: discount.code, startsAt: (stored.startsAt as { toDate?: () => Date })?.toDate?.() ?? stored.startsAt, expiresAt: (stored.expiresAt as { toDate?: () => Date })?.toDate?.() ?? stored.expiresAt, customerHasPriorOrders }, { subtotal, items, priorUses }),
      };
      couponClaim = claim;
    }
    const claimedOrderId = await adminDb.runTransaction((transaction) => createOrderOnceInTransaction(transaction, {
      requestRef: finalRequestRef, orderRef, orderId, userId: decoded.uid, orderData,
      inventoryCollection: adminDb.collection("inventory"), trackedQuantities, couponClaim,
    }));
    if (claimedOrderId === "coupon-invalid") return errorResponse("This coupon is no longer eligible. Refresh checkout and try again.", 409);
    if (claimedOrderId === "inventory-not-verified") return errorResponse("Stock for one or more products has not been physically verified. Please contact support before ordering.", 409);
    if (claimedOrderId === "insufficient-stock") return errorResponse("One or more product variants no longer have enough inventory. Please review your cart.", 409);
    if (claimedOrderId !== orderId) {
      if (!claimedOrderId) return errorResponse("This order request is already being processed. Check My Orders before retrying.", 409);
      const prior = await adminDb.collection("orders").doc(claimedOrderId).get();
      const priorData = prior.data() ?? {};
      const priorPricing = priorData.pricing && typeof priorData.pricing === "object" ? priorData.pricing as Record<string, unknown> : {};
      return NextResponse.json({ success: true, orderSaved: true, replayed: true, orderId: claimedOrderId, createdAt: isoDate(priorData.createdAt), total: Number(priorPricing.total) || 0, paymentStatus: (priorData.payment as { status?: string } | undefined)?.status || "pending", paymentMethod: (priorData.payment as { method?: string } | undefined)?.method || "", fulfillment: { status: fulfillmentState(priorData.fulfillment) }, message: "This checkout request was already saved." }, { status: 200 });
    }
    debug("firestore order.set completed", orderSetStartedAt);

    const fulfillment = input.paymentMethod === "cod"
      ? { status: "cod_pending_confirmation", message: "Your COD request is received and awaits confirmation. Payment is due on delivery if the order is accepted." }
      : { status: "pending_payment", message: "Your order is saved and awaits verified Razorpay payment." };
    debug("final response returned: 201; order saved");
    return NextResponse.json({ success: true, orderSaved: true, orderId, createdAt: eventTimestamp.toISOString(), total, shippingCharge, paymentStatus: input.paymentMethod === "cod" ? "collect_on_delivery" : "pending", paymentMethod: orderData.payment.method, fulfillment, message: fulfillment.message }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not place your order. Please try again.";
    const status = message.startsWith("Firebase Admin is not configured") ? 503 : 500;
    debug(`outer handler error; response status ${status}`);
    const errorDetails = error instanceof Error
      ? {
          name: error.name,
          code: "code" in error && (typeof error.code === "string" || typeof error.code === "number") ? error.code : undefined,
          message: error.message.replace(/-----BEGIN [^-]+-----[\s\S]*?-----END [^-]+-----/g, "[REDACTED KEY]").slice(0, 400),
        }
      : { name: "UnknownError" };
    console.error("[ORDER DEBUG] outer handler error", errorDetails);
    return errorResponse(status === 503 ? message : "Could not place your order. Please try again.", status);
  }
}

export async function GET(request: Request) {
  try {
    const uid = await authenticatedUid(request);
    const snapshot = await getAdminDb().collection("orders").where("userId", "==", uid).get();
    const orders = snapshot.docs.map((doc) => {
      const data = doc.data();
      const shipping = data.shipping && typeof data.shipping === "object" ? data.shipping as Record<string, unknown> : {};
      const shiprocket = data.shiprocket && typeof data.shiprocket === "object" ? data.shiprocket as Record<string, unknown> : {};
      const payment = data.payment && typeof data.payment === "object" ? data.payment as Record<string, unknown> : {};
      const pricing = data.pricing && typeof data.pricing === "object" ? data.pricing as Record<string, unknown> : {};
      const items = Array.isArray(data.items) ? data.items.map((item) => {
        const row = item && typeof item === "object" ? item as Record<string, unknown> : {};
        return { name: typeof row.name === "string" ? row.name : "Product", quantity: Number(row.quantity) || 0, price: Number(row.price) || 0, image: typeof row.image === "string" ? row.image : null };
      }) : [];
      return {
        orderId: typeof data.orderId === "string" ? data.orderId : doc.id,
        customer: (() => {
          const customer = data.customer && typeof data.customer === "object" ? data.customer as Record<string, unknown> : {};
          return {
            businessName: typeof customer.businessName === "string" ? customer.businessName : null,
            gstin: typeof customer.gstin === "string" ? customer.gstin : null,
          };
        })(),
        createdAt: isoDate(data.createdAt), orderStatus: normalizeOrderStatus(data.orderStatus ?? shipping.status),
        statusHistory: Array.isArray(data.statusHistory) ? data.statusHistory.flatMap((entry) => {
          if (!entry || typeof entry !== "object") return [];
          const event = entry as Record<string, unknown>;
          return [{ status: normalizeOrderStatus(event.status), timestamp: isoDate(event.timestamp), note: typeof event.note === "string" ? event.note : null }];
        }) : [],
        items, pricing: { subtotal: Number(pricing.subtotal) || 0, shipping: Number(pricing.shipping) || 0, discount: Number(pricing.discount) || 0, total: Number(pricing.total) || 0 },
        payment: {
          method: typeof data.paymentMethod === "string" ? data.paymentMethod.toLowerCase() : typeof payment.method === "string" ? payment.method : "",
          status: typeof data.paymentStatus === "string" ? data.paymentStatus.toLowerCase() : typeof payment.status === "string" ? payment.status : "pending",
        },
        shipping: {
          provider: typeof shipping.provider === "string" ? shipping.provider : null,
          courier: typeof shipping.courier === "string" ? shipping.courier : null,
          courierId: Number.isInteger(shipping.courierId) ? shipping.courierId : null,
          awb: typeof shipping.awb === "string" ? shipping.awb : null,
          trackingUrl: typeof shipping.trackingUrl === "string" ? shipping.trackingUrl : null,
          status: typeof shipping.status === "string" ? shipping.status : null,
          estimatedDeliveryDate: isoDate(shipping.estimatedDeliveryDate),
          shipmentId: typeof shipping.shipmentId === "string" || typeof shipping.shipmentId === "number" ? String(shipping.shipmentId) : typeof shiprocket.shipment_id === "string" || typeof shiprocket.shipment_id === "number" ? String(shiprocket.shipment_id) : null,
        },
      };
    }).sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
    return NextResponse.json({ success: true, orders });
  } catch (error) {
    const status = error instanceof OrderAccessError ? error.status : 500;
    return errorResponse(error instanceof OrderAccessError ? error.message : "Could not load your orders.", status);
  }
}
