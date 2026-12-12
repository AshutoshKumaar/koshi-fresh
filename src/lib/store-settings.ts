export type HomepageBanner = { id: string; badge: string; titlePrefix: string; titleHighlight: string; subtitle: string; image: string; ctaText: string; ctaHref: string };
export type PublicStoreSettings = { freeShippingThreshold: number; supportEmail: string; announcementText: string; promotionalAnnouncement: string; homepageBanners: HomepageBanner[]; featuredProductSkus: string[] };

export const DEFAULT_STORE_SETTINGS: PublicStoreSettings = {
  freeShippingThreshold: 4999,
  supportEmail: "support@koshifresh.com",
  announcementText: "Makhana & Pantry Products · Product Details on Listings · Customer Support Available",
  promotionalAnnouncement: "",
  homepageBanners: [],
  featuredProductSkus: [],
};

/**
 * Move stores using the original ₹499 default to the new ₹4,999 threshold.
 * This is a compatibility migration for the old default only; any custom
 * threshold already configured in Firestore is preserved.
 */
export function normalizePublicStoreSettings(
  value?: Partial<PublicStoreSettings> | null,
): PublicStoreSettings {
  const settings = { ...DEFAULT_STORE_SETTINGS, ...(value ?? {}) };
  if (Number(value?.freeShippingThreshold) === 499) {
    settings.freeShippingThreshold = 4999;
  }
  if (
    value?.announcementText === "Free Shipping above ₹499 · 100% Natural Products · COD Available"
    || value?.announcementText === "Free Shipping on orders ₹4,999+ · 100% Natural Products · COD Available"
  ) {
    settings.announcementText = DEFAULT_STORE_SETTINGS.announcementText;
  }
  return settings;
}
