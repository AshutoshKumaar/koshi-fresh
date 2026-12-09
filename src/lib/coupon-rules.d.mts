export type CouponItem = { slug: string; brand: string; sku: string; price: number; quantity: number };
export type CouponRecord = Record<string, unknown> & { code: string };
export function evaluateCoupon(coupon: CouponRecord, context: { subtotal: number; items: CouponItem[]; now?: Date; priorUses?: number }): { ok: boolean; reason?: string; code?: string; amount?: number; eligibleSubtotal?: number };
