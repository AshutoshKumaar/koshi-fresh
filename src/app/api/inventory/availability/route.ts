import { NextResponse } from "next/server";
import { getCatalogProducts, isProductPublished } from "@/lib/catalog";
import { getAdminDb } from "@/lib/firebase-admin";
import { inventoryStatus } from "@/lib/inventory-status.mjs";

export const runtime = "nodejs";
const BRANDS = new Set(["Koshi Fresh", "Madhur Phool Makhana", "Krishna Phool Makhana", "Madhuban Phool Makhana"]);
export async function GET(request: Request) {
  const requested = new URL(request.url).searchParams.get("skus")?.split(",").filter(Boolean) ?? [];
  let products;
  try { products = await getCatalogProducts(); }
  catch { return NextResponse.json({ success: false, message: "Availability could not be checked." }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
  const activeSkus = new Set(products.filter((product) => isProductPublished(product) && product.storefrontVisible !== false && !product.legacyRedirectSlug && product.catalogStatus !== "review" && BRANDS.has(product.brand)).flatMap((product) => product.variants.filter((variant) => variant.active !== false && variant.inStock && Number.isFinite(variant.price)).map((variant) => variant.id)));
  if (!requested.length || requested.length > 60 || requested.some((sku) => !activeSkus.has(sku))) {
    return NextResponse.json({ success: false, message: "Invalid availability request." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const db = getAdminDb();
    const refs = requested.map((sku) => db.collection("inventory").doc(sku));
    const snapshots = await Promise.all(refs.map((ref) => ref.get()));
    const availability: Record<string, "available" | "out_of_stock" | "unverified"> = {};
    snapshots.forEach((snapshot) => {
      availability[snapshot.id] = inventoryStatus(snapshot.exists ? snapshot.data() : null, snapshot.id).availability;
    });
    return NextResponse.json({ success: true, availability }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch {
    return NextResponse.json({ success: false, message: "Availability could not be checked." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
