"use client";

import * as React from "react";
import { Container } from "@/components/ui/container";
import { useAuth } from "@/context/auth-context";
import { useCatalog } from "@/context/catalog-context";

type Coupon = { code: string; kind?: "legacy_promotion" | "managed_coupon"; active: boolean; discountType: "fixed" | "percentage"; discountValue: number; maximumDiscount: number | null; minimumCartValue: number; startsAt: string; expiresAt: string; totalRedemptionLimit: number | null; perCustomerLimit: number | null; firstOrderOnly: boolean; productSlugs: string[]; brands: string[]; skus: string[]; redemptionCount: number | null; unlimitedUsage?: boolean };
const blankCoupon = (): Coupon => ({ code: "", kind: "managed_coupon", active: false, discountType: "fixed", discountValue: 1, maximumDiscount: null, minimumCartValue: 0, startsAt: new Date().toISOString().slice(0, 16), expiresAt: "", totalRedemptionLimit: null, perCustomerLimit: null, firstOrderOnly: false, productSlugs: [], brands: [], skus: [], redemptionCount: 0 });
function localDate(iso: string | null) { return iso ? new Date(iso).toISOString().slice(0, 16) : ""; }
function list(value: string) { return value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean); }

export default function AdminCouponsPage() {
  const { user } = useAuth();
  const { products } = useCatalog();
  const [coupons, setCoupons] = React.useState<Coupon[]>([]);
  const [coupon, setCoupon] = React.useState<Coupon>(blankCoupon());
  const [editing, setEditing] = React.useState(false);
  const [usage, setUsage] = React.useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/coupons", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.message || "Could not load coupons.");
      setCoupons(body.coupons);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load coupons."); }
  }, [user]);
  React.useEffect(() => { void load(); }, [load]);

  async function choose(code: string) {
    if (!user) return;
    setError(""); setMessage("");
    try {
      const token = await user.getIdToken();
      const response = await fetch(`/api/admin/coupons?code=${encodeURIComponent(code)}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const body = await response.json();
      if (!response.ok || !body.success || !body.coupon) throw new Error(body.message || "Could not load coupon.");
      setCoupon({ ...body.coupon, startsAt: localDate(body.coupon.startsAt), expiresAt: localDate(body.coupon.expiresAt) }); setUsage(body.usage); setEditing(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load coupon."); }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!user) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const token = await user.getIdToken();
      const body = coupon.kind === "legacy_promotion" ? coupon : { ...coupon, startsAt: new Date(coupon.startsAt).toISOString(), expiresAt: new Date(coupon.expiresAt).toISOString() };
      const response = await fetch("/api/admin/coupons", { method: editing ? "PUT" : "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Could not save coupon.");
      setMessage(result.message); setEditing(true); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save coupon."); }
    finally { setBusy(false); }
  }

  const set = <K extends keyof Coupon>(key: K, value: Coupon[K]) => setCoupon((current) => ({ ...current, [key]: value }));
  const textareaList = (label: string, key: "productSlugs" | "brands" | "skus", placeholder: string) => <label className="block text-xs font-semibold text-stone">{label}<textarea value={coupon[key].join("\n")} onChange={(event) => set(key, list(event.target.value))} rows={3} placeholder={placeholder} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 font-mono text-xs text-obsidian" /></label>;

  return <main className="min-h-screen bg-sand/10 py-8"><Container><div className="mx-auto grid max-w-[1400px] gap-5 xl:grid-cols-[320px_1fr]"><aside className="rounded-2xl border border-sand/70 bg-white p-4"><h1 className="font-serif text-2xl font-bold">Coupons</h1><button type="button" onClick={() => { setCoupon(blankCoupon()); setEditing(false); setUsage([]); setError(""); setMessage(""); }} className="mt-4 w-full rounded-xl bg-forest px-4 py-3 text-sm font-bold text-white">Create coupon</button><div className="mt-4 space-y-2">{coupons.map((item) => <button type="button" key={item.code} onClick={() => void choose(item.code)} className="w-full rounded-lg border border-sand p-3 text-left"><span className="block font-mono font-bold">{item.code}</span><span className="mt-1 block text-xs text-stone">{item.kind === "legacy_promotion" ? "Legacy promotion · " : "Managed coupon · "}{item.active ? "Active" : "Inactive"} · {item.redemptionCount ?? (item.unlimitedUsage ? "Unlimited" : "—")} redemptions</span></button>)}</div></aside>
    <form onSubmit={save} className="space-y-5 rounded-2xl border border-sand/70 bg-white p-5"><header><p className="text-xs font-bold uppercase tracking-widest text-forest">{editing ? "Update" : "New"} offer</p><h2 className="mt-1 font-serif text-2xl font-bold">Coupon rules</h2><p className="mt-1 text-xs leading-5 text-stone">Checkout recalculates eligibility and discount on the server. Redemption caps are checked and incremented transactionally with order creation.</p></header>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}{message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      <fieldset disabled={busy} className="space-y-4 disabled:opacity-60"><section className="grid gap-3 md:grid-cols-3"><label className="text-xs font-semibold text-stone">Code<input required readOnly={editing} maxLength={24} pattern="[A-Za-z0-9][A-Za-z0-9_-]{2,23}" value={coupon.code} onChange={(event) => set("code", event.target.value.toUpperCase())} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 font-mono text-sm text-obsidian" /></label><label className="text-xs font-semibold text-stone">Discount type<select value={coupon.discountType} onChange={(event) => set("discountType", event.target.value as Coupon["discountType"])} className="mt-1 block w-full rounded-lg border border-sand bg-white px-3 py-2 text-sm text-obsidian"><option value="fixed">Fixed INR</option><option value="percentage">Percentage</option></select></label><label className="text-xs font-semibold text-stone">Discount value<input required type="number" min="1" max={coupon.discountType === "percentage" ? "100" : undefined} step="1" value={coupon.discountValue} onChange={(event) => set("discountValue", Number(event.target.value))} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 text-sm text-obsidian" /></label><label className="text-xs font-semibold text-stone">Maximum discount (₹, optional)<input type="number" min="1" value={coupon.maximumDiscount ?? ""} onChange={(event) => set("maximumDiscount", event.target.value ? Number(event.target.value) : null)} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 text-sm text-obsidian" /></label><label className="text-xs font-semibold text-stone">Minimum cart value (₹)<input required type="number" min="0" value={coupon.minimumCartValue} onChange={(event) => set("minimumCartValue", Number(event.target.value))} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 text-sm text-obsidian" /></label><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={coupon.active} onChange={(event) => set("active", event.target.checked)} /> Active</label>{coupon.kind !== "legacy_promotion" && <><label className="text-xs font-semibold text-stone">Starts at<input required type="datetime-local" value={coupon.startsAt} onChange={(event) => set("startsAt", event.target.value)} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 text-sm text-obsidian" /></label><label className="text-xs font-semibold text-stone">Expires at<input required type="datetime-local" value={coupon.expiresAt} onChange={(event) => set("expiresAt", event.target.value)} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 text-sm text-obsidian" /></label><label className="text-xs font-semibold text-stone">Total redemption limit<input type="number" min="1" value={coupon.totalRedemptionLimit ?? ""} onChange={(event) => set("totalRedemptionLimit", event.target.value ? Number(event.target.value) : null)} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 text-sm text-obsidian" /></label><label className="text-xs font-semibold text-stone">Per customer limit<input type="number" min="1" value={coupon.perCustomerLimit ?? ""} onChange={(event) => set("perCustomerLimit", event.target.value ? Number(event.target.value) : null)} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 text-sm text-obsidian" /></label><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={coupon.firstOrderOnly} onChange={(event) => set("firstOrderOnly", event.target.checked)} /> First order only</label></>}</section>
      <section className="grid gap-3 md:grid-cols-3">{textareaList("Product slugs (empty = all)", "productSlugs", products.slice(0, 3).map((product) => product.slug).join("\n"))}{textareaList("Brands (empty = all)", "brands", "Koshi Fresh")}{textareaList("Variant SKUs (empty = all)", "skus", "KF-3SUTA-RAW-250G")}</section>
      <p className="text-xs text-stone">{coupon.kind === "legacy_promotion" ? "Legacy promotion: usage remains unlimited; past redemption counts are not tracked. Defaults are 15% rounded with Math.round, with no minimum or maximum discount." : <>Historical redemptions: <strong>{coupon.redemptionCount}</strong>. Restricted product/brand/SKU sets are OR-matched against eligible cart lines.</>}</p>
      <button type="submit" className="rounded-xl bg-forest px-6 py-3 text-sm font-bold text-white">{busy ? "Saving…" : editing ? "Update coupon" : "Create coupon"}</button></fieldset>
      {usage.length > 0 && <section><h3 className="font-serif text-lg font-bold">Recent redemption history</h3><div className="mt-2 max-h-72 overflow-auto rounded-lg border border-sand"><table className="w-full text-left text-xs"><thead className="bg-ivory"><tr><th className="p-2">Order</th><th className="p-2">Customer</th><th className="p-2">Discount ₹</th><th className="p-2">Date</th></tr></thead><tbody>{usage.map((entry) => <tr key={String(entry.id)} className="border-t"><td className="p-2 font-mono">{String(entry.orderId)}</td><td className="p-2">{String(entry.uid)}</td><td className="p-2">{String(entry.amount)}</td><td className="p-2">{String(entry.createdAt)}</td></tr>)}</tbody></table></div></section>}
    </form></div></Container></main>;
}
