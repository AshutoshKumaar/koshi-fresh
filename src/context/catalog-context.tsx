"use client";

import * as React from "react";
import type { Product } from "@/types/shop";
import { DEFAULT_STORE_SETTINGS, type PublicStoreSettings } from "@/lib/store-settings";

type CatalogContextValue = { products: Product[]; storefrontProducts: Product[]; settings: PublicStoreSettings; initialAvailability: Record<string, "available" | "out_of_stock" | "unverified">; loading: boolean; refresh: () => Promise<void> };
const CatalogContext = React.createContext<CatalogContextValue | null>(null);

export function CatalogProvider({ children, initialProducts, initialStorefrontProducts, initialSettings, initialAvailability }: {
  children: React.ReactNode;
  initialProducts: Product[];
  initialStorefrontProducts: Product[];
  initialSettings: PublicStoreSettings;
  initialAvailability: Record<string, "available" | "out_of_stock" | "unverified">;
}) {
  const [products, setProducts] = React.useState<Product[]>(initialProducts);
  const [storefrontProducts, setStorefrontProducts] = React.useState<Product[]>(initialStorefrontProducts);
  const [settings, setSettings] = React.useState<PublicStoreSettings>(initialSettings);
  const [loading, setLoading] = React.useState(false);
  const refresh = React.useCallback(async () => {
    try {
      const response = await fetch("/api/catalog", { cache: "no-store" });
      const body = await response.json();
      if (response.ok && body.success && Array.isArray(body.products) && Array.isArray(body.storefrontProducts)) {
        setProducts(body.products);
        setStorefrontProducts(body.storefrontProducts);
        if (body.settings && typeof body.settings === "object") setSettings({ ...DEFAULT_STORE_SETTINGS, ...body.settings });
      }
    } catch {
      // Retain the server-rendered snapshot when the refresh endpoint is unavailable.
    } finally {
      setLoading(false);
    }
  }, []);
  React.useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  const value = React.useMemo(() => ({ products, storefrontProducts, settings, initialAvailability, loading, refresh }), [products, storefrontProducts, settings, loading, refresh]);
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const value = React.useContext(CatalogContext);
  if (!value) throw new Error("useCatalog must be used inside CatalogProvider");
  return value;
}
