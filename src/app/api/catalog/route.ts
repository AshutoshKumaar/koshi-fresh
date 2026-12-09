import { NextResponse } from "next/server";
import { getCatalogProducts, getPublicStoreSettings, getStorefrontProducts, isProductPublished } from "@/lib/catalog";

export const runtime = "nodejs";

export async function GET() {
  try {
    const [all, storefrontProducts, settings] = await Promise.all([getCatalogProducts(), getStorefrontProducts(), getPublicStoreSettings()]);
    const products = all.filter((product) => isProductPublished(product) || product.legacyRedirectSlug);
    return NextResponse.json({ success: true, products, storefrontProducts, settings }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch {
    return NextResponse.json({ success: false, message: "The catalog is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
