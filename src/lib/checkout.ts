import "server-only";
import { getStaticCatalogProducts, isStaticProductPublished } from "@/lib/static-catalog";
import { findManagedCouponDocument } from "@/lib/coupon-document-lookup.mjs";
import { validateStaticCart } from "@/lib/static-cart-validation.mjs";

export type PaymentMethod = "upi" | "cod" | "card";
export interface TrustedCartItem {
  slug: string;
  brand: string;
  variantId: string;
  name: string;
  weight: string;
  weightGrams: number;
  price: number;
  quantity: number;
  sku: string;
  image: string;
}

export async function validateCart(value: unknown): Promise<TrustedCartItem[]> {
  const products = getStaticCatalogProducts();
  return validateStaticCart(value, products, isStaticProductPublished) as TrustedCartItem[];
}

export async function getDiscount(couponValue: unknown, subtotal: number) {
  if (typeof couponValue !== "string") return { code: "", amount: 0 };
  const code = couponValue.trim().toUpperCase();
  if (code !== "KOSHI15" && code !== "FIRST15") return { code: "", amount: 0 };
  const { LEGACY_COUPON_DEFAULTS, evaluateLegacyPromotion } = await import("@/lib/legacy-coupon-rules.mjs");
  const { getAdminDb } = await import("@/lib/firebase-admin");
  let promotion = LEGACY_COUPON_DEFAULTS[code as keyof typeof LEGACY_COUPON_DEFAULTS];
  try {
    const snapshot = await getAdminDb().collection("legacyPromotions").doc(code).get();
    if (snapshot.exists) promotion = { ...promotion, ...snapshot.data(), code };
  } catch { /* Keep the verified legacy behavior if the optional overrides are unavailable. */ }
  return evaluateLegacyPromotion(promotion, subtotal);
}

export async function getCouponDiscount(
  couponValue: unknown,
  subtotal: number,
  items: TrustedCartItem[],
  customerUid: string,
): Promise<{ code: string; amount: number; reason?: string }> {
  if (typeof couponValue !== "string" || !couponValue.trim()) return { code: "", amount: 0, reason: "invalid_code" };
  const code = couponValue.trim().toUpperCase();
  const { getAdminDb } = await import("@/lib/firebase-admin");
  const { evaluateCoupon } = await import("@/lib/coupon-rules.mjs");
  const snapshot = await findManagedCouponDocument(getAdminDb().collection("coupons"), code);
  if (!snapshot) return { code: "", amount: 0, reason: "not_found" };
  const data = snapshot.data() ?? {};
  const coupon = { ...data, code, startsAt: data.startsAt?.toDate?.() ?? data.startsAt, expiresAt: data.expiresAt?.toDate?.() ?? data.expiresAt };
  const [usage, orderCount] = await Promise.all([
    getAdminDb().collection("couponRedemptions").doc(`${code}_${customerUid}`).get(),
    getAdminDb().collection("orders").where("userId", "==", customerUid).limit(1).get(),
  ]);
  const evaluation = evaluateCoupon(
    { ...coupon, customerHasPriorOrders: !orderCount.empty },
    { subtotal, items, priorUses: usage.get("count") ?? 0 },
  );
  return evaluation.ok && typeof evaluation.amount === "number"
    ? { code, amount: evaluation.amount }
    : { code: "", amount: 0, reason: evaluation.reason ?? "ineligible" };
}

export function getShipmentWeightKg(items: TrustedCartItem[]) {
  const grams = items.reduce((sum, item) => sum + item.weightGrams * item.quantity, 0);
  const packageAllowance = Number(process.env.SHIPROCKET_PACKAGING_WEIGHT_GRAMS || "0");
  if (!Number.isFinite(packageAllowance) || packageAllowance < 0) throw new Error("Invalid packaging weight configuration.");
  return Number(((grams + packageAllowance) / 1000).toFixed(3));
}

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return value === "upi" || value === "cod" || value === "card";
}
