"use client";

import * as React from "react";

export type InventoryAvailability = "loading" | "available" | "out_of_stock" | "unverified" | "error";
const TRACKED_BRANDS = new Set(["Koshi Fresh", "Madhur Phool Makhana", "Krishna Phool Makhana", "Madhuban Phool Makhana"]);
const EMPTY_INITIAL_AVAILABILITY: Record<string, InventoryAvailability> = {};

export function useInventoryAvailability(sku: string | undefined, brand: string | undefined, initialAvailability: Record<string, InventoryAvailability> = EMPTY_INITIAL_AVAILABILITY) {
  const [current, setCurrent] = React.useState<{ sku: string | undefined; status: InventoryAvailability }>({ sku, status: initialAvailability[sku ?? ""] ?? "loading" });
  const tracked = Boolean(brand && TRACKED_BRANDS.has(brand));
  React.useEffect(() => {
    if (!tracked || !sku) { setCurrent({ sku, status: "available" }); return; }
    let active = true;
    void fetch(`/api/inventory/availability?skus=${encodeURIComponent(sku)}`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok || !body.success || !body.availability?.[sku]) throw new Error("Availability unavailable");
        if (active) setCurrent({ sku, status: body.availability[sku] as InventoryAvailability });
      })
      .catch(() => { if (active) setCurrent({ sku, status: initialAvailability[sku] ?? "unverified" }); });
    return () => { active = false; };
  }, [sku, tracked, initialAvailability]);
  const status = current.sku === sku ? current.status : initialAvailability[sku ?? ""] ?? "loading";
  return tracked ? status : "available";
}
