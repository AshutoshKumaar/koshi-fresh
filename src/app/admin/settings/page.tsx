"use client";

import * as React from "react";
import { Container } from "@/components/ui/container";
import { useAuth } from "@/context/auth-context";
import { useCatalog } from "@/context/catalog-context";
import { DEFAULT_STORE_SETTINGS, type PublicStoreSettings } from "@/lib/store-settings";

export default function StoreSettingsPage() {
  const { user } = useAuth();
  const { products, settings: publicSettings, refresh } = useCatalog();
  const [settings, setSettings] = React.useState<PublicStoreSettings>(publicSettings);
  const [bannerJson, setBannerJson] = React.useState("[]");
  const [featuredText, setFeaturedText] = React.useState("");
  const [error, setError] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    setSettings({ ...DEFAULT_STORE_SETTINGS, ...publicSettings });
    setBannerJson(JSON.stringify(publicSettings.homepageBanners, null, 2));
    setFeaturedText(publicSettings.featuredProductSkus.join("\n"));
  }, [publicSettings]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!user) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const homepageBanners = JSON.parse(bannerJson);
      const featuredProductSkus = featuredText.split(/\r?\n/).map((sku) => sku.trim()).filter(Boolean);
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/settings", { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ ...settings, homepageBanners, featuredProductSkus }) });
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.message || "Could not save settings.");
      setMessage(body.message); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Check settings and banner JSON."); }
    finally { setBusy(false); }
  }

  return <main className="min-h-screen bg-sand/10 py-8"><Container><form onSubmit={save} className="mx-auto max-w-4xl space-y-6 rounded-2xl border border-sand/70 bg-white p-6"><header><p className="text-xs font-bold uppercase tracking-widest text-forest">Admin · Storefront</p><h1 className="mt-2 font-serif text-3xl font-bold">Store settings</h1><p className="mt-2 text-sm leading-6 text-stone">These fields are connected to the public announcement bar, homepage hero, organization shipping policy, support email and homepage featured section.</p></header>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}{message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    <section className="grid gap-4 md:grid-cols-2"><label className="text-xs font-semibold text-stone">Free shipping threshold (INR)<input type="number" min="0" max="1000000" step="1" required value={settings.freeShippingThreshold} onChange={(event) => setSettings((value) => ({ ...value, freeShippingThreshold: Number(event.target.value) }))} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 text-sm text-obsidian" /><span className="mt-1 block font-normal">Connected to organization shipping schema markup and the banner text below.</span></label><label className="text-xs font-semibold text-stone">Customer support email<input type="email" required maxLength={180} value={settings.supportEmail} onChange={(event) => setSettings((value) => ({ ...value, supportEmail: event.target.value }))} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 text-sm text-obsidian" /><span className="mt-1 block font-normal">Connected to the contact page.</span></label><label className="text-xs font-semibold text-stone md:col-span-2">Announcement bar text<input maxLength={180} required value={settings.announcementText} onChange={(event) => setSettings((value) => ({ ...value, announcementText: event.target.value }))} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 text-sm text-obsidian" /></label><label className="text-xs font-semibold text-stone md:col-span-2">Promotional announcement (optional; overrides normal announcement)<input maxLength={180} value={settings.promotionalAnnouncement} onChange={(event) => setSettings((value) => ({ ...value, promotionalAnnouncement: event.target.value }))} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 text-sm text-obsidian" /></label></section>
    <label className="block text-xs font-semibold text-stone">Homepage banners (JSON array, up to 5)<textarea rows={12} value={bannerJson} onChange={(event) => setBannerJson(event.target.value)} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 font-mono text-xs text-obsidian" placeholder={'[{"badge":"New","titlePrefix":"Shop","titleHighlight":"Makhana","subtitle":"...","image":"/hero-lotus-farm-bg.jpg","ctaText":"Shop now","ctaHref":"/shop"}]'} /><span className="mt-1 block font-normal">Each banner needs badge, titlePrefix, titleHighlight, subtitle, image, ctaText and ctaHref. Image paths must be existing site assets or uploaded Firebase catalog images.</span></label>
    <label className="block text-xs font-semibold text-stone">Featured product SKUs (one per line)<textarea rows={5} value={featuredText} onChange={(event) => setFeaturedText(event.target.value)} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 font-mono text-xs text-obsidian" placeholder="Select variant SKUs below" /><span className="mt-1 block font-normal">These are SKU variant IDs. Available catalog SKUs: {products.filter((product) => product.published).flatMap((product) => product.variants.map((variant) => variant.id)).slice(0, 8).join(", ")}{products.length ? "…" : ""}. Unknown SKUs are ignored by the homepage.</span></label>
    <button type="submit" disabled={busy} className="rounded-xl bg-forest px-6 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? "Saving…" : "Save store settings"}</button>
  </form></Container></main>;
}
