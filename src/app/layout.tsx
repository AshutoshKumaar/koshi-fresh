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
import { getCatalogProducts, getPublicStoreSettings, isProductPublished } from "@/lib/catalog";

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

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.koshifresh.com";
  const [products, settings] = await Promise.all([getCatalogProducts(), getPublicStoreSettings()]);
  const publicProducts = products.filter((product) => isProductPublished(product) || Boolean(product.legacyRedirectSlug));
  const storefrontProducts = products.filter((product) => isProductPublished(product)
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
      <body
        className={`${mooli.variable} antialiased font-sans`}
      >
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
