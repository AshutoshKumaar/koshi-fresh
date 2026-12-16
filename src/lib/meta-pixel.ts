"use client";

export type MetaPixelEvent = "ViewContent" | "AddToCart" | "InitiateCheckout" | "AddPaymentInfo" | "Purchase";
type MetaPixelParams = Record<string, string | number | boolean | string[] | Array<Record<string, string | number>>>;
type MetaPixel = (action: "track", event: MetaPixelEvent, params?: MetaPixelParams, options?: { eventID?: string }) => void;
declare global { interface Window { fbq?: MetaPixel } }

/** Sends a standard Meta event when the base pixel is available. eventId prevents repeat sends for order-level events. */
export function trackMetaEvent(event: MetaPixelEvent, params: MetaPixelParams, eventId?: string) {
  if (typeof window === "undefined" || typeof window.fbq !== "function") return;
  if (eventId) {
    const key = `koshi-meta-event:${event}:${eventId}`;
    try {
      if (window.localStorage.getItem(key) === "sent") return;
      window.localStorage.setItem(key, "sent");
    } catch { /* Event delivery still works when storage is unavailable. */ }
    window.fbq("track", event, params, { eventID: eventId });
    return;
  }
  window.fbq("track", event, params);
}
