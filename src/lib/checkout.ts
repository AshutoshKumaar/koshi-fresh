import "server-only";
import { getCatalogProducts, isProductPublished } from "@/lib/catalog";
import { findManagedCouponDocument } from "@/lib/coupon-document-lookup.mjs";

export type PaymentMethod = "upi" | "cod" | "card";
export interface RequestedCartItem { slug: string; variantId: string; quantity: number }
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
  if (!Array.isArray(value) || value.length === 0 || value.length > 50) throw new Error("Your cart is empty or invalid.");
  const products = await getCatalogProducts();
  const result: TrustedCartItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") throw new Error("Invalid cart item.");
    const item = raw as Partial<RequestedCartItem>;
    if (typeof item.slug !== "string" || typeof item.variantId !== "string") throw new Error("Invalid cart item.");
    if (!Number.isInteger(item.quantity) || !item.quantity || item.quantity < 1 || item.quantity > 50) throw new Error("Quantity must be between 1 and 50.");
    let product = products.find((entry) => entry.slug === item.slug);
    let variant = product?.variants.find((entry) => entry.id === item.variantId);
    // Resolve pre-consolidation Koshi cart lines that used a source listing slug with a
    // sibling grade SKU. The original source product and variant IDs remain intact.
    if (!variant && product?.brand === "Koshi Fresh" && product.legacyRedirectSlug) {
      const canonicalProduct = products.find((entry) => entry.slug === product?.legacyRedirectSlug);
      const canonicalVariant = canonicalProduct?.variants.find((entry) => entry.id === item.variantId);
      if (canonicalProduct && canonicalVariant) {
        product = canonicalProduct;
        variant = canonicalVariant;
      }
    }
    if (!product || !variant) {
      const replacement = product?.legacyRedirectSlug;
      throw new Error(replacement
        ? `This saved cart option is no longer available. Review the current sizes here: /product/${replacement}`
        : "A product option in your cart is no longer available. Remove it and choose a current variant.");
    }
    if (!isProductPublished(product) || !variant.inStock || variant.active === false) throw new Error("A product in your cart is unavailable.");
    if (variant.price === undefined || !Number.isFinite(variant.price) || variant.price <= 0) throw new Error(`Price is not available for ${product.name} (${variant.weight}).`);
    if (!Number.isFinite(variant.weightGrams) || variant.weightGrams <= 0) throw new Error(`Weight is missing for ${product.name} (${variant.weight}).`);
    result.push({ slug: product.slug, brand: product.brand, variantId: variant.id, name: product.name, weight: variant.weight, weightGrams: variant.weightGrams, price: variant.price, quantity: item.quantity, sku: variant.id, image: product.images[0] });
  }
  return result;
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
