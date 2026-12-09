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
    if (!result.code) return NextResponse.json({ success: false, message: "This coupon is not eligible for this cart." }, { status: 400 });
    return NextResponse.json({ success: true, code: result.code, discount: result.amount }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = error instanceof OrderAccessError ? error.status : 400;
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : "Could not validate coupon." }, { status });
  }
}
