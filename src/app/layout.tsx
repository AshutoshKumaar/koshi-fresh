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
  return (
    <html lang="en">
      <body
        className={`${mooli.variable} antialiased font-sans`}
      >
        <AuthProvider>
          <ShopProvider>
            <LayoutWrapper footer={<Footer />}>
              {children}
            </LayoutWrapper>
            <Toaster />
          </ShopProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
