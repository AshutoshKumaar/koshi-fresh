"use client";

import * as React from "react";
import Link from "next/link";
import { Container } from "@/components/ui/container";
import { useAuth } from "@/context/auth-context";

type InventoryRow = { sku: string; brand: string; product: string; slug: string; variant: string; exists: boolean; databaseQuantity: number | null; reservedQuantity: number; verified: boolean; verifiedAt: string | null };

export default function AdminInventoryPage() {
  const { user } = useAuth();
  const [rows, setRows] = React.useState<InventoryRow[]>([]);
  const [counts, setCounts] = React.useState<Record<string, string>>({});
  const [search, setSearch] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [working, setWorking] = React.useState("");
  const load = React.useCallback(async () => {
    if (!user) return;
    setLoading(true); setError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/inventory", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.message || "Could not load inventory.");
      setRows(body.rows as InventoryRow[]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load inventory."); }
    finally { setLoading(false); }
  }, [user]);
  React.useEffect(() => { void load(); }, [load]);

  async function verify(row: InventoryRow) {
    const value = counts[row.sku];
    if (!user || value === undefined || !/^\d+$/.test(value)) { setError("Enter the actual physical whole-unit count before saving."); return; }
    if (!window.confirm(`Confirm physical count ${value} for ${row.product} (${row.sku})? This replaces the database quantity with the count you just entered.`)) return;
    setWorking(row.sku); setMessage(""); setError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/inventory", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ sku: row.sku, physicalQuantity: Number(value), confirmPhysicalCount: true }) });
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.message || "Could not save physical count.");
      setMessage(`${row.sku} count saved as verified.`);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save physical count."); }
    finally { setWorking(""); }
  }

  const filtered = rows.filter((row) => `${row.brand} ${row.product} ${row.variant} ${row.sku}`.toLowerCase().includes(search.toLowerCase()));
  return <main className="min-h-screen bg-sand/10 pb-20 pt-10"><Container><div className="mx-auto max-w-7xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-forest">Koshi Fresh · Operations</p><h1 className="mt-2 font-serif text-3xl font-bold text-obsidian">Inventory verification</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-stone">Database quantities are not treated as physical stock until an authorized owner enters and confirms a warehouse count. Saving a count sets an absolute quantity, never adds stock to the existing number.</p></div><Link href="/admin/orders" className="rounded-xl border border-sand bg-white px-4 py-2.5 text-sm font-semibold text-forest">Back to orders</Link></header>
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}{message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}
    <label className="block"><span className="sr-only">Filter SKUs</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search brand, product, variant or SKU" className="w-full rounded-xl border border-sand bg-white px-4 py-3 text-sm outline-none focus:border-forest" /></label>
    {loading ? <p className="p-10 text-center text-sm text-stone">Loading inventory records…</p> : <section className="overflow-hidden rounded-2xl border border-sand/70 bg-white"><div className="overflow-x-auto"><table className="w-full min-w-[880px] text-left text-sm"><thead className="bg-ivory text-xs uppercase text-stone"><tr><th className="p-3">SKU</th><th className="p-3">Brand / product</th><th className="p-3">Database quantity</th><th className="p-3">Physical count</th><th className="p-3">Verification</th><th className="p-3">Action</th></tr></thead><tbody className="divide-y divide-sand/60">{filtered.map((row) => <tr key={row.sku}><td className="p-3 font-mono text-xs">{row.sku}<span className="mt-1 block font-sans text-stone">{row.variant}</span></td><td className="p-3"><span className="font-semibold">{row.brand}</span><span className="mt-1 block text-xs text-stone">{row.product}</span></td><td className="p-3">{row.exists ? row.databaseQuantity : <span className="text-amber-700">Missing record</span>}<span className="mt-1 block text-xs text-stone">Reserved: {row.reservedQuantity}</span></td><td className="p-3"><input inputMode="numeric" pattern="[0-9]*" aria-label={`Physical count for ${row.sku}`} value={counts[row.sku] ?? ""} onChange={(event) => setCounts((current) => ({ ...current, [row.sku]: event.target.value }))} className="w-28 rounded-lg border border-sand px-3 py-2" /></td><td className="p-3">{row.verified ? <span className="text-emerald-700">Verified</span> : <span className="text-amber-700">Unverified</span>}{row.verifiedAt && <span className="mt-1 block text-xs text-stone">{new Date(row.verifiedAt).toLocaleString("en-IN")}</span>}</td><td className="p-3"><button type="button" onClick={() => void verify(row)} disabled={working === row.sku} className="rounded-lg bg-forest px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{working === row.sku ? "Saving…" : "Confirm count"}</button></td></tr>)}</tbody></table></div></section>}
  </div></Container></main>;
}
