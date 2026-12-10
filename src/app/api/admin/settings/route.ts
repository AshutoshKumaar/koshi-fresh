import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { AdminAccessError, requireAdmin } from "@/lib/admin-access";
import { getAdminDb } from "@/lib/firebase-admin";
import { DEFAULT_STORE_SETTINGS, normalizePublicStoreSettings, type HomepageBanner, type PublicStoreSettings } from "@/lib/store-settings";
import { getCatalogProducts, isProductPublished, revalidateStoreSettingsCache } from "@/lib/catalog";
import { assertCatalogImagesAvailable } from "@/lib/catalog-image-locks";

export const runtime = "nodejs";
function clean(value: unknown, max: number, label: string) {
  if (typeof value !== "string") throw new Error(`${label} must be text.`);
  const text = value.trim();
  if (text.length > max) throw new Error(`${label} must be at most ${max} characters.`);
  return text;
}

function validateSettings(input: unknown): PublicStoreSettings {
  if (!input || typeof input !== "object") throw new Error("Store settings are required.");
  const raw = input as Record<string, unknown>;
  const freeShippingThreshold = Number(raw.freeShippingThreshold);
  if (!Number.isSafeInteger(freeShippingThreshold) || freeShippingThreshold < 0 || freeShippingThreshold > 1000000) throw new Error("Free shipping threshold must be a whole INR amount between 0 and 1,000,000.");
  const supportEmail = clean(raw.supportEmail, 180, "Support email");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) throw new Error("Enter a valid support email address.");
  const announcementText = clean(raw.announcementText, 180, "Announcement");
  const promotionalAnnouncement = clean(raw.promotionalAnnouncement ?? "", 180, "Promotional announcement");
  if (!Array.isArray(raw.homepageBanners) || raw.homepageBanners.length > 5) throw new Error("Add up to five homepage banners.");
  const homepageBanners: HomepageBanner[] = raw.homepageBanners.map((rawBanner, index) => {
    if (!rawBanner || typeof rawBanner !== "object") throw new Error(`Banner ${index + 1} is invalid.`);
    const banner = rawBanner as Record<string, unknown>;
    const image = clean(banner.image, 800, `Banner ${index + 1} image`);
    if (!(image.startsWith("/") && !image.startsWith("//")) && !image.startsWith("https://firebasestorage.googleapis.com/")) throw new Error(`Banner ${index + 1} image must be a site image or Firebase catalog image.`);
    const ctaHref = clean(banner.ctaHref, 200, `Banner ${index + 1} link`);
    if (!(ctaHref.startsWith("/") && !ctaHref.startsWith("//")) && !/^https:\/\//.test(ctaHref)) throw new Error(`Banner ${index + 1} link must be a site path or HTTPS URL.`);
    return { id: `banner-${index + 1}`, badge: clean(banner.badge, 80, "Badge"), titlePrefix: clean(banner.titlePrefix, 80, "Banner title"), titleHighlight: clean(banner.titleHighlight, 80, "Highlighted title"), subtitle: clean(banner.subtitle, 300, "Banner subtitle"), image, ctaText: clean(banner.ctaText, 40, "Button label"), ctaHref };
  });
  if (!Array.isArray(raw.featuredProductSkus) || raw.featuredProductSkus.length > 50) throw new Error("Select up to 50 featured product SKUs.");
  const featuredProductSkus = [...new Set(raw.featuredProductSkus.map((sku) => clean(sku, 64, "Featured SKU")))];
  return { freeShippingThreshold, supportEmail, announcementText, promotionalAnnouncement, homepageBanners, featuredProductSkus };
}

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const snapshot = await getAdminDb().collection("storeSettings").doc("public").get();
    return NextResponse.json({ success: true, settings: normalizePublicStoreSettings((snapshot.data() ?? {}) as Partial<PublicStoreSettings>) });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof AdminAccessError ? error.message : "Could not load store settings." }, { status });
  }
}

export async function PUT(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const settings = validateSettings(await request.json().catch(() => null));
    const catalogSkus = new Set((await getCatalogProducts())
      .filter((product) => isProductPublished(product) && product.storefrontVisible !== false && !product.legacyRedirectSlug)
      .flatMap((product) => product.variants.filter((variant) => variant.active !== false && variant.inStock && Number.isFinite(variant.price)).map((variant) => variant.id)));
    const invalidFeaturedSku = settings.featuredProductSkus.find((sku) => !catalogSkus.has(sku));
    if (invalidFeaturedSku) throw new Error(`Featured SKU ${invalidFeaturedSku} is not in the catalog.`);
    const db = getAdminDb();
    const ref = db.collection("storeSettings").doc("public");
    const auditRef = db.collection("adminAuditLogs").doc();
    await db.runTransaction(async (transaction) => {
      await assertCatalogImagesAvailable(transaction, db, settings.homepageBanners.map((banner) => banner.image));
      const current = await transaction.get(ref);
      const before = current.exists ? current.data() : DEFAULT_STORE_SETTINGS;
      transaction.set(ref, { ...settings, updatedAt: FieldValue.serverTimestamp(), updatedBy: admin.uid });
      transaction.create(auditRef, { entity: "store_settings", action: "update", actorUid: admin.uid, before, after: settings, occurredAt: FieldValue.serverTimestamp() });
    });
    revalidateStoreSettingsCache();
    return NextResponse.json({ success: true, settings, message: "Store settings saved." });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 400;
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : "Could not save store settings." }, { status });
  }
}
