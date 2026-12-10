import { NextResponse } from "next/server";
import { authenticatedUid, OrderAccessError } from "@/lib/order-access";
import { getCouponDiscount, getDiscount, validateCart } from "@/lib/checkout";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const uid = await authenticatedUid(request);
    const input = await request.json().catch(() => null) as { code?: unknown; cartItems?: unknown } | null;
    if (typeof input?.code !== "string" || input.code.length > 24) return NextResponse.json({ success: false, message: "Enter a valid coupon code." }, { status: 400 });
    const items = await validateCart(input.cartItems);
    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const normalized = input.code.trim().toUpperCase();
    const result = ["KOSHI15", "FIRST15"].includes(normalized)
      ? await getDiscount(normalized, subtotal)
      : await getCouponDiscount(normalized, subtotal, items, uid);
    if (!result.code) {
      const messages: Record<string, string> = {
        invalid_code: "Enter a valid coupon code.",
        not_found: "This coupon code does not exist.",
        inactive: "This coupon is currently inactive.",
        not_started: "This coupon is not active yet.",
        expired: "This coupon has expired.",
        minimum_cart_value: "Your cart has not reached this coupon's minimum order value.",
        total_limit: "This coupon has reached its total redemption limit.",
        first_order_only: "This coupon is valid only on a customer's first order.",
        customer_limit: "You have already used this coupon the allowed number of times.",
        no_eligible_items: "This coupon does not apply to the products in your cart.",
        no_discount: "This coupon does not produce a discount for the current cart.",
      };
      const reason = "reason" in result && typeof result.reason === "string" ? result.reason : "ineligible";
      return NextResponse.json({
        success: false,
        message: messages[reason] ?? "This coupon is not eligible for this cart.",
        reason,
      }, { status: 400 });
    }
    return NextResponse.json({ success: true, code: result.code, discount: result.amount }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = error instanceof OrderAccessError ? error.status : 400;
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : "Could not validate coupon." }, { status });
  }
}
