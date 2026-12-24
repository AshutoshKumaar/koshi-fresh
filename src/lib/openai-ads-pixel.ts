"use client";

type OpenAIEventName = "contents_viewed" | "items_added" | "checkout_started" | "order_created";
type OpenAIEventData = {
  type: "contents";
  amount?: number;
  currency?: string;
  contents?: Array<{ id?: string; name?: string; content_type?: string; quantity?: number; amount?: number }>;
};
type OpenAIQueue = ((...args: unknown[]) => void) & { q?: unknown[] };
declare global { interface Window { oaiq?: OpenAIQueue } }

/** Sends documented OpenAI Ads Measurement Pixel events. Order-level events are idempotent per browser. */
export function trackOpenAIAdsEvent(event: OpenAIEventName, data: OpenAIEventData, eventId?: string) {
  if (typeof window === "undefined" || typeof window.oaiq !== "function") return;
  if (eventId) {
    const key = `koshi-openai-ads-event:${event}:${eventId}`;
    try {
      if (window.localStorage.getItem(key) === "sent") return;
      window.localStorage.setItem(key, "sent");
    } catch { /* The queued SDK call still works when storage is unavailable. */ }
    window.oaiq("measure", event, data, { event_id: eventId });
    return;
  }
  window.oaiq("measure", event, data);
}
