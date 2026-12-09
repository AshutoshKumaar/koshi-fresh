export function evaluateCoupon(coupon, { subtotal, items, now = new Date(), priorUses = 0 }) {
  if (!coupon || coupon.active !== true) return { ok: false, reason: "inactive" };
  const startsAtValue = coupon.startsAt && typeof coupon.startsAt.toDate === "function" ? coupon.startsAt.toDate() : coupon.startsAt;
  const expiresAtValue = coupon.expiresAt && typeof coupon.expiresAt.toDate === "function" ? coupon.expiresAt.toDate() : coupon.expiresAt;
  const startsAt = startsAtValue instanceof Date ? startsAtValue : new Date(startsAtValue);
  const expiresAt = expiresAtValue instanceof Date ? expiresAtValue : new Date(expiresAtValue);
  if (!Number.isFinite(startsAt.getTime()) || startsAt > now) return { ok: false, reason: "not_started" };
  if (!Number.isFinite(expiresAt.getTime()) || expiresAt <= now) return { ok: false, reason: "expired" };
  if (subtotal < coupon.minimumCartValue) return { ok: false, reason: "minimum_cart_value" };
  if (Number.isSafeInteger(coupon.totalRedemptionLimit) && coupon.totalRedemptionLimit >= 0 && coupon.redemptionCount >= coupon.totalRedemptionLimit) return { ok: false, reason: "total_limit" };
  if (coupon.firstOrderOnly && coupon.customerHasPriorOrders) return { ok: false, reason: "first_order_only" };
  if (Number.isSafeInteger(coupon.perCustomerLimit) && coupon.perCustomerLimit >= 0 && priorUses >= coupon.perCustomerLimit) return { ok: false, reason: "customer_limit" };
  const restricted = (coupon.productSlugs?.length ?? 0) > 0 || (coupon.brands?.length ?? 0) > 0 || (coupon.skus?.length ?? 0) > 0;
  const eligibleSubtotal = items.filter((item) => !restricted ||
    coupon.productSlugs?.includes(item.slug) || coupon.brands?.includes(item.brand) || coupon.skus?.includes(item.sku))
    .reduce((sum, item) => sum + item.price * item.quantity, 0);
  if (eligibleSubtotal <= 0) return { ok: false, reason: "no_eligible_items" };
  const raw = coupon.discountType === "fixed" ? coupon.discountValue : Math.round(eligibleSubtotal * coupon.discountValue / 100);
  const discount = Math.min(eligibleSubtotal, Number.isSafeInteger(coupon.maximumDiscount) && coupon.maximumDiscount > 0 ? Math.min(raw, coupon.maximumDiscount) : raw);
  if (!Number.isSafeInteger(discount) || discount <= 0) return { ok: false, reason: "no_discount" };
  return { ok: true, code: coupon.code, amount: discount, eligibleSubtotal };
}
