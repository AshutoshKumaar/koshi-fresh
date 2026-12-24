import type { Metadata } from "next";
import Script from "next/script";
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
import { getCatalogProducts, isProductPublished } from "@/lib/catalog";
import { getInitialInventoryAvailability } from "@/lib/server-inventory-availability";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://www.koshifresh.com"),
  title: "Buy Makhana Online | Raw, Roasted & Makhana Powder | Koshi Fresh",
  description: "Buy makhana online from Koshi Fresh. Explore raw and roasted makhana, graded phool makhana, makhana flour and powder. Compare pack sizes, prices and availability.",
  openGraph: {
    type: "website",
    siteName: "Koshi Fresh",
    locale: "en_IN",
    title: "Buy Makhana Online | Koshi Fresh",
    description: "Shop raw and roasted makhana, graded phool makhana, flour and powder. Check product details, pack sizes and availability at Koshi Fresh.",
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
  // Keep the global shell independent from Firestore. Public data is hydrated
  // through the cached catalog endpoint after render; Admin login must still load
  // when Firestore is throttling or unavailable.
  const products = PRODUCTS.map((product) => ({
    ...product,
    published: APPROVED_STOREFRONT_SLUGS.has(product.slug),
  }));
  const settings = DEFAULT_STORE_SETTINGS;
  const catalogProducts = await getCatalogProducts().catch(() => products);
  const initialStorefrontProducts = catalogProducts.filter((product) => isProductPublished(product) && product.storefrontVisible !== false && !product.legacyRedirectSlug && product.catalogStatus !== "review");
  const initialAvailability = await getInitialInventoryAvailability(initialStorefrontProducts);
  const publicProducts = products.filter((product) => product.published || Boolean(product.legacyRedirectSlug));
  const storefrontProducts = products.filter((product) => product.published
    && product.storefrontVisible !== false && !product.legacyRedirectSlug && product.catalogStatus !== "review");
  const organizationData = {
    "@context": "https://schema.org",
    "@type": "OnlineStore",
    "@id": `${siteUrl}/#organization`,
    name: "Koshi Fresh",
    alternateName: "Koshi Fresh",
    legalName: "RENUKA Enterprises",
    description: "Koshi Fresh is an online store for makhana and related pantry products, operated by RENUKA Enterprises in Katihar, Bihar, India.",
    url: siteUrl,
    logo: `${siteUrl}/koshi-fresh-footer-logo.webp`,
    telephone: "+917079666741",
    email: settings.supportEmail,
    taxID: "10KIXPK8621L1ZK",
    sameAs: ["https://www.instagram.com/koshi3550/"],
    address: {
      "@type": "PostalAddress",
      streetAddress: "Prem Nagar, Anathalay Road",
      addressLocality: "Katihar Sadar, Katihar",
      addressRegion: "Bihar",
      postalCode: "854105",
      addressCountry: "IN",
    },
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      telephone: "+917079666741",
      email: settings.supportEmail,
      areaServed: "IN",
    },
    identifier: [
      { "@type": "PropertyValue", propertyID: "FSSAI License Number", value: "20425351000667" },
      { "@type": "PropertyValue", propertyID: "Udyam Registration Number", value: "UDYAM-BR-16-0017639" },
    ],
    hasShippingService: {
      "@type": "ShippingService",
      "@id": `${siteUrl}/#shipping-policy`,
      name: "Koshi Fresh shipping",
      fulfillmentType: "https://schema.org/FulfillmentTypeDelivery",
      shippingConditions: {
        "@type": "ShippingConditions",
        shippingDestination: { "@type": "DefinedRegion", addressCountry: "IN" },
        orderValue: { "@type": "MonetaryAmount", minValue: settings.freeShippingThreshold, currency: "INR" },
        shippingRate: { "@type": "MonetaryAmount", value: 0, currency: "INR" },
      },
    },
  };
  return (
    <html lang="en">
      <body className={`${mooli.variable} antialiased font-sans`}>
<Script id="openai-ads-pixel" strategy="afterInteractive">
          {`!function(w,d,s,u){if(w.oaiq)return;var q=function(){q.q.push(arguments)};q.q=[];w.oaiq=q;var j=d.createElement(s);j.async=true;j.src=u;var f=d.getElementsByTagName(s)[0];f.parentNode.insertBefore(j,f);}(window,document,"script","https://bzrcdn.openai.com/sdk/oaiq.min.js");oaiq("init",{pixelId:"7Hm1zbmsNdzcQHeru8fq5B",debug:false});`}
        </Script>
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window, document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init', '1488212032724105');fbq('track', 'PageView');`}
        </Script>
        <noscript>
          <img height="1" width="1" style={{ display: "none" }} src="https://www.facebook.com/tr?id=1488212032724105&ev=PageView&noscript=1" alt="" />
        </noscript>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationData).replace(/</g, "\\u003c") }} />
        <AuthProvider>
          <ShopProvider>
            <CatalogProvider initialProducts={publicProducts} initialStorefrontProducts={initialStorefrontProducts} initialSettings={settings} initialAvailability={initialAvailability}>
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
