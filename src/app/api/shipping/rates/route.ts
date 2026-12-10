import { NextResponse } from "next/server";
import { getCouponDiscount, getDiscount, getShipmentWeightKg, isPaymentMethod, validateCart } from "@/lib/checkout";
import { authenticatedUid, OrderAccessError } from "@/lib/order-access";
import { getPublicStoreSettings } from "@/lib/catalog";
import { getCourierRates, ShiprocketError } from "@/lib/shiprocket";
import { validateCheckoutField } from "@/lib/checkout-validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return NextResponse.json({ success: false, message: "Invalid request." }, { status: 400 });
    const input = body as Record<string, unknown>;
    if (typeof input.pincode !== "string" || validateCheckoutField("pincode", input.pincode)) {
      return NextResponse.json({ success: false, message: "Enter a valid six-digit pincode." }, { status: 400 });
    }
    if (!isPaymentMethod(input.paymentMethod)) return NextResponse.json({ success: false, message: "Select a valid payment method." }, { status: 400 });
    if (input.couponCode !== undefined && (typeof input.couponCode !== "string" || input.couponCode.length > 24)) return NextResponse.json({ success: false, message: "This coupon code is invalid." }, { status: 400 });
    const items = await validateCart(input.cartItems);
    const weightKg = getShipmentWeightKg(items);
    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    let uid = "";
    if (typeof input.couponCode === "string" && input.couponCode.trim()) uid = await authenticatedUid(request);
    const normalizedCode = typeof input.couponCode === "string" ? input.couponCode.trim().toUpperCase() : "";
    const discount = ["KOSHI15", "FIRST15"].includes(normalizedCode)
      ? await getDiscount(normalizedCode, subtotal)
      : await getCouponDiscount(input.couponCode, subtotal, items, uid);
    if (typeof input.couponCode === "string" && input.couponCode.trim() && !discount.code) {
      return NextResponse.json({ success: false, message: "This coupon is not valid." }, { status: 400 });
    }
    const declaredValue = subtotal - discount.amount;
    const options = await getCourierRates({ deliveryPincode: input.pincode, weightKg, paymentMethod: input.paymentMethod, declaredValue });
    const settings = await getPublicStoreSettings();
    const freeShipping = subtotal - discount.amount >= settings.freeShippingThreshold;
    const pricedOptions = options.map((option) => ({ ...option, shippingCharge: freeShipping ? 0 : option.shippingCharge }));
    let message = "";
    if (!pricedOptions.length && input.paymentMethod === "cod") {
      const prepaidOptions = await getCourierRates({ deliveryPincode: input.pincode, weightKg, paymentMethod: "upi", declaredValue });
      if (prepaidOptions.length) message = "COD is not available for this pincode. Please select a prepaid payment option.";
    }
    return NextResponse.json({ success: true, options: pricedOptions, message }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && !(error instanceof ShiprocketError)) {
      const status = error instanceof OrderAccessError ? error.status : 400;
      return NextResponse.json({ success: false, message: error.message }, { status });
    }
    const shiprocketError = error as ShiprocketError;
    const status = shiprocketError.code === "configuration" ? 503 : shiprocketError.code === "timeout" ? 504 : 502;
    return NextResponse.json({ success: false, message: shiprocketError.message || "Delivery rates are temporarily unavailable." }, { status });
  }
}
