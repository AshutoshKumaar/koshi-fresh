export const LEGACY_COUPON_DEFAULTS = Object.freeze({
  KOSHI15: Object.freeze({ code: "KOSHI15", active: true, discountType: "percentage", discountValue: 15, minimumCartValue: 0, maximumDiscount: null, unlimitedUsage: true }),
  FIRST15: Object.freeze({ code: "FIRST15", active: true, discountType: "percentage", discountValue: 15, minimumCartValue: 0, maximumDiscount: null, unlimitedUsage: true }),
});

export function legacyDiscountAmount(promotion, subtotal) {
  if (!promotion || promotion.active !== true || !Number.isFinite(subtotal) || subtotal < (promotion.minimumCartValue ?? 0)) return 0;
  const raw = promotion.discountType === "fixed" ? promotion.discountValue : Math.round(subtotal * promotion.discountValue / 100);
  const capped = promotion.maximumDiscount === null || promotion.maximumDiscount === undefined ? raw : Math.min(raw, promotion.maximumDiscount);
  return Math.max(0, Math.min(subtotal, capped));
}

export function evaluateLegacyPromotion(promotion, subtotal) {
  const amount = legacyDiscountAmount(promotion, subtotal);
  return amount > 0 ? { code: promotion.code, amount } : { code: "", amount: 0 };
}

export function validateLegacyPromotion(code, input) {
  if (!Object.hasOwn(LEGACY_COUPON_DEFAULTS, code) || !input || typeof input !== "object") throw new Error("Unknown legacy promotion.");
  const value = input;
  if (typeof value.active !== "boolean" || !["fixed", "percentage"].includes(value.discountType)) throw new Error("Choose an active state and discount type.");
  if (!Number.isSafeInteger(value.discountValue) || value.discountValue <= 0 || (value.discountType === "percentage" && value.discountValue > 100)) throw new Error("Discount must be a positive whole number; percentage cannot exceed 100.");
  const minimumCartValue = value.minimumCartValue ?? 0;
  const maximumDiscount = value.maximumDiscount ?? null;
  if (!Number.isSafeInteger(minimumCartValue) || minimumCartValue < 0 || (maximumDiscount !== null && (!Number.isSafeInteger(maximumDiscount) || maximumDiscount < 1))) throw new Error("Enter valid minimum and maximum discount amounts.");
  return { code, kind: "legacy_promotion", active: value.active, discountType: value.discountType, discountValue: value.discountValue, minimumCartValue, maximumDiscount, unlimitedUsage: true, firstOrderOnly: false };
}
