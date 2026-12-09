import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { getCatalogProducts } from "@/lib/catalog";
import { AdminAccessError, requireAdmin } from "@/lib/admin-access";
import { getAdminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";
const CODE = /^[A-Z0-9][A-Z0-9_-]{2,23}$/;
function parseCoupon(value: unknown) {
  if (!value || typeof value !== "object") throw new Error("Coupon details are required.");
  const input = value as Record<string, unknown>;
  const code = typeof input.code === "string" ? input.code.trim().toUpperCase() : "";
  if (!CODE.test(code) || ["KOSHI15", "FIRST15"].includes(code)) throw new Error("Use a unique coupon code of 3–24 letters, numbers, underscore or hyphen.");
  if (typeof input.active !== "boolean") throw new Error("Choose whether this coupon is active.");
  if (!["fixed", "percentage"].includes(String(input.discountType))) throw new Error("Choose fixed or percentage discount.");
  const discountValue = Number(input.discountValue);
  const maximumDiscount = input.maximumDiscount === "" || input.maximumDiscount === null || input.maximumDiscount === undefined ? null : Number(input.maximumDiscount);
  const minimumCartValue = Number(input.minimumCartValue ?? 0);
  const totalRedemptionLimit = input.totalRedemptionLimit === "" || input.totalRedemptionLimit === null || input.totalRedemptionLimit === undefined ? null : Number(input.totalRedemptionLimit);
  const perCustomerLimit = input.perCustomerLimit === "" || input.perCustomerLimit === null || input.perCustomerLimit === undefined ? null : Number(input.perCustomerLimit);
  if (!Number.isSafeInteger(discountValue) || discountValue <= 0 || (input.discountType === "percentage" && discountValue > 100)) throw new Error("Discount must be a positive whole number; percentage cannot exceed 100.");
  if (maximumDiscount !== null && (!Number.isSafeInteger(maximumDiscount) || maximumDiscount <= 0)) throw new Error("Maximum discount must be a positive whole INR amount or left blank.");
  for (const [name, number] of [["Maximum discount", maximumDiscount], ["Minimum cart value", minimumCartValue], ["Total limit", totalRedemptionLimit], ["Per-customer limit", perCustomerLimit]] as const) {
    if (number !== null && (!Number.isSafeInteger(number) || number < 0)) throw new Error(`${name} must be a non-negative whole number.`);
  }
  const startsAt = new Date(String(input.startsAt ?? ""));
  const expiresAt = new Date(String(input.expiresAt ?? ""));
  if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(expiresAt.getTime()) || startsAt >= expiresAt) throw new Error("Enter a valid start date before the expiry date.");
  const productSlugs = Array.isArray(input.productSlugs) ? input.productSlugs.map(String) : [];
  const brands = Array.isArray(input.brands) ? input.brands.map(String) : [];
  const skus = Array.isArray(input.skus) ? input.skus.map(String) : [];
  if ([...productSlugs, ...brands, ...skus].some((part) => part.length > 100 || /[.#$\[\]/]/.test(part))) throw new Error("A coupon restriction contains an invalid value.");
  return { code, active: input.active, discountType: input.discountType, discountValue, maximumDiscount, minimumCartValue, startsAt: Timestamp.fromDate(startsAt), expiresAt: Timestamp.fromDate(expiresAt), totalRedemptionLimit, perCustomerLimit, firstOrderOnly: input.firstOrderOnly === true, productSlugs: [...new Set(productSlugs)], brands: [...new Set(brands)], skus: [...new Set(skus)] };
}

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const params = new URL(request.url).searchParams;
    const code = (params.get("code") ?? "").trim().toUpperCase();
    const db = getAdminDb();
    if (code) {
      if (!CODE.test(code)) return NextResponse.json({ success: false, message: "Invalid coupon code." }, { status: 400 });
      const [coupon, history] = await Promise.all([db.collection("coupons").doc(code).get(), db.collection("couponUsage").where("code", "==", code).orderBy("createdAt", "desc").limit(50).get()]);
      return NextResponse.json({ success: true, coupon: coupon.exists ? { ...coupon.data(), startsAt: coupon.get("startsAt")?.toDate?.()?.toISOString?.() ?? null, expiresAt: coupon.get("expiresAt")?.toDate?.()?.toISOString?.() ?? null } : null, usage: history.docs.map((doc) => ({ id: doc.id, ...doc.data(), createdAt: doc.get("createdAt")?.toDate?.()?.toISOString?.() ?? null })) });
    }
    const snapshot = await db.collection("coupons").orderBy("code").limit(100).get();
    return NextResponse.json({ success: true, coupons: snapshot.docs.map((doc) => ({ ...doc.data(), startsAt: doc.get("startsAt")?.toDate?.()?.toISOString?.() ?? null, expiresAt: doc.get("expiresAt")?.toDate?.()?.toISOString?.() ?? null })) });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof AdminAccessError ? error.message : "Could not load coupons." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const coupon = parseCoupon(await request.json().catch(() => null));
    const db = getAdminDb();
    const catalog = await getCatalogProducts();
    const slugSet = new Set(catalog.map((product) => product.slug));
    const brandSet = new Set(catalog.map((product) => product.brand));
    const skuSet = new Set(catalog.flatMap((product) => product.variants.map((variant) => variant.id)));
    if (coupon.productSlugs.some((slug) => !slugSet.has(slug)) || coupon.brands.some((brand) => !brandSet.has(brand)) || coupon.skus.some((sku) => !skuSet.has(sku))) throw new Error("Coupon restrictions must reference existing catalog products, brands, or SKUs.");
    const ref = db.collection("coupons").doc(coupon.code);
    const auditRef = db.collection("adminAuditLogs").doc();
    await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (existing.exists) throw new Error("That coupon code already exists. Use Update for an existing coupon.");
      transaction.create(ref, { ...coupon, redemptionCount: 0, createdAt: FieldValue.serverTimestamp(), createdBy: admin.uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: admin.uid });
      transaction.create(auditRef, { entity: "coupon", action: "create", code: coupon.code, actorUid: admin.uid, after: { ...coupon, startsAt: coupon.startsAt.toDate(), expiresAt: coupon.expiresAt.toDate() }, occurredAt: FieldValue.serverTimestamp() });
    });
    return NextResponse.json({ success: true, message: `Coupon ${coupon.code} created.` }, { status: 201 });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 400;
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : "Could not create coupon." }, { status });
  }
}

export async function PUT(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const coupon = parseCoupon(await request.json().catch(() => null));
    const db = getAdminDb();
    const catalog = await getCatalogProducts();
    const slugSet = new Set(catalog.map((product) => product.slug));
    const brandSet = new Set(catalog.map((product) => product.brand));
    const skuSet = new Set(catalog.flatMap((product) => product.variants.map((variant) => variant.id)));
    if (coupon.productSlugs.some((slug) => !slugSet.has(slug)) || coupon.brands.some((brand) => !brandSet.has(brand)) || coupon.skus.some((sku) => !skuSet.has(sku))) throw new Error("Coupon restrictions must reference existing catalog products, brands, or SKUs.");
    const ref = db.collection("coupons").doc(coupon.code);
    const auditRef = db.collection("adminAuditLogs").doc();
    await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (!existing.exists) throw new Error("Coupon not found.");
      const before = existing.data();
      transaction.set(ref, { ...coupon, redemptionCount: before?.redemptionCount ?? 0, createdAt: before?.createdAt ?? FieldValue.serverTimestamp(), createdBy: before?.createdBy ?? admin.uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: admin.uid });
      transaction.create(auditRef, { entity: "coupon", action: "update", code: coupon.code, actorUid: admin.uid, before, after: { ...coupon, startsAt: coupon.startsAt.toDate(), expiresAt: coupon.expiresAt.toDate() }, occurredAt: FieldValue.serverTimestamp() });
    });
    return NextResponse.json({ success: true, message: `Coupon ${coupon.code} updated.` });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 400;
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : "Could not update coupon." }, { status });
  }
}
