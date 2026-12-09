import type { Metadata } from "next";
import { Mooli } from "next/font/google";
import "./globals.css";

const mooli = Mooli({
  variable: "--font-mooli",
  subsets: ["latin"],
  weight: ["400"],
  display: "swap",
});

import { AuthProvider } from "@/context/auth-context";
import { ShopProvider } from "@/context/shop-context";
import { LayoutWrapper } from "@/components/common/layout-wrapper";
import { Footer } from "@/components/common/footer";
import { Toaster } from "@/components/ui/toast";
import { CatalogProvider } from "@/context/catalog-context";
import { APPROVED_STOREFRONT_SLUGS, PRODUCTS } from "@/data/products";
import { DEFAULT_STORE_SETTINGS } from "@/lib/store-settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://www.koshifresh.com"),
  title: "Koshi Fresh | Premium Healthy Foods & Organic Makhana",
  description: "Browse makhana grades, raw and roasted products, flour, powder, and other products listed by Koshi Fresh.",
  openGraph: {
    type: "website",
    siteName: "Koshi Fresh",
    locale: "en_IN",
    title: "Koshi Fresh | Premium Makhana and Pantry Products",
    description: "Browse makhana grades, raw and roasted products, flour, powder, and other products listed by Koshi Fresh.",
    images: [{ url: "/hero-makhana-bowl.jpg", alt: "Makhana from the Koshi Fresh catalog" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Koshi Fresh | Premium Makhana and Pantry Products",
    description: "Browse makhana grades, raw and roasted products, flour, powder, and other products listed by Koshi Fresh.",
    images: ["/hero-makhana-bowl.jpg"],
  },
  icons: {
    icon: "/favicon-icon-optimized.png",
    shortcut: "/favicon-icon-optimized.png",
    apple: "/favicon-icon-optimized.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.koshifresh.com";
  // Keep the global shell independent from Firestore. Public data is hydrated
  // through the cached catalog endpoint after render; Admin login must still load
  // when Firestore is throttling or unavailable.
  const products = PRODUCTS.map((product) => ({
    ...product,
    published: APPROVED_STOREFRONT_SLUGS.has(product.slug),
  }));
  const settings = DEFAULT_STORE_SETTINGS;
  const publicProducts = products.filter((product) => product.published || Boolean(product.legacyRedirectSlug));
  const storefrontProducts = products.filter((product) => product.published
    && product.storefrontVisible !== false && !product.legacyRedirectSlug && product.catalogStatus !== "review");
  const organizationData = {
    "@context": "https://schema.org",
    "@type": "OnlineStore",
    "@id": `${siteUrl}/#organization`,
    name: "Koshi Fresh",
    url: siteUrl,
    hasShippingService: {
      "@type": "ShippingService",
      "@id": `${siteUrl}/#shipping-policy`,
      name: "Koshi Fresh shipping",
      fulfillmentType: "https://schema.org/FulfillmentTypeDelivery",
      shippingConditions: {
        "@type": "ShippingConditions",
        shippingDestination: { "@type": "DefinedRegion", addressCountry: "IN" },
        orderValue: { "@type": "MonetaryAmount", minValue: settings.freeShippingThreshold + 1, currency: "INR" },
        shippingRate: { "@type": "MonetaryAmount", value: 0, currency: "INR" },
      },
    },
  };
  return (
    <html lang="en">
      <body className={`${mooli.variable} antialiased font-sans`}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationData).replace(/</g, "\\u003c") }} />
        <AuthProvider>
          <ShopProvider>
            <CatalogProvider initialProducts={publicProducts} initialStorefrontProducts={storefrontProducts} initialSettings={settings}>
              <LayoutWrapper footer={<Footer />}>
                {children}
              </LayoutWrapper>
              <Toaster />
            </CatalogProvider>
          </ShopProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
