import { NextResponse } from "next/server";
import { PRODUCTS } from "@/data/products";
import { getAdminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";
const BRANDS = new Set(["Koshi Fresh", "Madhur Phool Makhana", "Krishna Phool Makhana", "Madhuban Phool Makhana"]);
const ACTIVE_SKUS = new Set(PRODUCTS.filter((product) => product.storefrontVisible !== false && !product.legacyRedirectSlug && product.catalogStatus !== "review" && BRANDS.has(product.brand)).flatMap((product) => product.variants.filter((variant) => variant.inStock && Number.isFinite(variant.price)).map((variant) => variant.id)));

export async function GET(request: Request) {
  const requested = new URL(request.url).searchParams.get("skus")?.split(",").filter(Boolean) ?? [];
  if (!requested.length || requested.length > 60 || requested.some((sku) => !ACTIVE_SKUS.has(sku))) {
    return NextResponse.json({ success: false, message: "Invalid availability request." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const db = getAdminDb();
    const refs = requested.map((sku) => db.collection("inventory").doc(sku));
    const snapshots = await Promise.all(refs.map((ref) => ref.get()));
    const availability: Record<string, "available" | "out_of_stock" | "unverified"> = {};
    snapshots.forEach((snapshot) => {
      const quantity = snapshot.get("quantity");
      const reserved = snapshot.get("reservedQuantity") ?? 0;
      const verificationTime = snapshot.get("physicalStockVerifiedAt");
      const verified = snapshot.exists && snapshot.get("sku") === snapshot.id && snapshot.get("physicalStockVerified") === true && Boolean(verificationTime && typeof verificationTime.toDate === "function") && Number.isSafeInteger(quantity) && quantity >= 0 && Number.isSafeInteger(reserved) && reserved >= 0;
      availability[snapshot.id] = !verified ? "unverified" : Math.max(0, quantity - reserved) > 0 ? "available" : "out_of_stock";
    });
    return NextResponse.json({ success: true, availability }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch {
    return NextResponse.json({ success: false, message: "Availability could not be checked." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
