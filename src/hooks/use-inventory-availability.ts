"use client";

import * as React from "react";

export type InventoryAvailability = "loading" | "available" | "out_of_stock" | "unverified" | "error";
const TRACKED_BRANDS = new Set(["Koshi Fresh", "Madhur Phool Makhana", "Krishna Phool Makhana", "Madhuban Phool Makhana"]);

export function useInventoryAvailability(sku: string | undefined, brand: string | undefined) {
  const [status, setStatus] = React.useState<InventoryAvailability>("loading");
  const tracked = Boolean(brand && TRACKED_BRANDS.has(brand));
  React.useEffect(() => {
    if (!tracked || !sku) { setStatus("available"); return; }
    let active = true;
    setStatus("loading");
    void fetch(`/api/inventory/availability?skus=${encodeURIComponent(sku)}`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok || !body.success || !body.availability?.[sku]) throw new Error("Availability unavailable");
        if (active) setStatus(body.availability[sku] as InventoryAvailability);
      })
      .catch(() => { if (active) setStatus("error"); });
    return () => { active = false; };
  }, [sku, tracked]);
  return tracked ? status : "available";
}
