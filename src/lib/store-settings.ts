export type HomepageBanner = { id: string; badge: string; titlePrefix: string; titleHighlight: string; subtitle: string; image: string; ctaText: string; ctaHref: string };
export type PublicStoreSettings = { freeShippingThreshold: number; supportEmail: string; announcementText: string; promotionalAnnouncement: string; homepageBanners: HomepageBanner[]; featuredProductSkus: string[] };

export const DEFAULT_STORE_SETTINGS: PublicStoreSettings = {
  freeShippingThreshold: 499,
  supportEmail: "support@koshifresh.com",
  announcementText: "Free Shipping above ₹499 · 100% Natural Products · COD Available",
  promotionalAnnouncement: "",
  homepageBanners: [],
  featuredProductSkus: [],
};
