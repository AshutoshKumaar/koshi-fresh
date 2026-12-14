"use client";

import * as React from "react";
import Link from "next/link";
import { Container } from "@/components/ui/container";
import { useAuth } from "@/context/auth-context";

type InventoryRow = { sku: string; brand: string; product: string; slug: string; grade: string; weight: string; exists: boolean; databaseQuantity: number | null; reservedQuantity: number | null; availableQuantity: number | null; verified: boolean; verifiedAt: string | null; updatedAt: string | null; updatedBy: string | null; verificationReason: string | null; statusReason: string };
type CountRow = { sku: string; physicalQuantity: number; reason: string };

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"' && quoted && text[index + 1] === '"') { cell += '"'; index += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { row.push(cell.trim()); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = []; cell = "";
    } else cell += char;
  }
  if (quoted) throw new Error("The CSV contains an unmatched quote.");
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

export default function AdminInventoryPage() {
  const { user } = useAuth();
  const [rows, setRows] = React.useState<InventoryRow[]>([]);
  const [counts, setCounts] = React.useState<Record<string, string>>({});
  const [reasons, setReasons] = React.useState<Record<string, string>>({});
  const [adjustments, setAdjustments] = React.useState<Record<string, string>>({});
  const [adjustmentReasons, setAdjustmentReasons] = React.useState<Record<string, string>>({});
  const [csvPreview, setCsvPreview] = React.useState<CountRow[]>([]);
  const [bulkQuantity, setBulkQuantity] = React.useState("100");
  const [bulkReason, setBulkReason] = React.useState("");
  const [bulkScope, setBulkScope] = React.useState<"all" | "filtered">("all");
  const [search, setSearch] = React.useState("");
  const [filter, setFilter] = React.useState("all");
  const [offset, setOffset] = React.useState(0);
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [working, setWorking] = React.useState("");

  const load = React.useCallback(async () => {
    if (!user) return;
    setLoading(true); setError("");
    try {
      const token = await user.getIdToken();
      // Fetch the inventory snapshot once. Search, status filters, and pagination
      // are applied in the browser so each keystroke does not rescan all 142 docs.
      const response = await fetch("/api/admin/inventory?offset=0&limit=200", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.message || "Could not load inventory.");
      setRows(body.rows as InventoryRow[]);
      setOffset(0);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load inventory."); }
    finally { setLoading(false); }
  }, [user]);
  React.useEffect(() => { void load(); }, [load]);

  const filteredRows = React.useMemo(() => {
    const normalizedQuery = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesQuery = !normalizedQuery || `${row.sku} ${row.brand} ${row.product} ${row.grade} ${row.weight}`.toLowerCase().includes(normalizedQuery);
      const matchesFilter = filter === "all"
        || (filter === "unconfirmed" ? !row.verified : row.verified && row.availableQuantity === 0);
      return matchesQuery && matchesFilter;
    }).sort((a, b) => a.sku.localeCompare(b.sku));
  }, [rows, search, filter]);

  const pageSize = 50;
  const pageRows = filteredRows.slice(offset, offset + pageSize);

  async function mutate(body: Record<string, unknown>, label: string) {
    if (!user) return;
    setWorking(label); setMessage(""); setError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/inventory", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Could not save inventory change.");
      setMessage(result.message || "Inventory updated."); setCsvPreview([]);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save inventory change."); }
    finally { setWorking(""); }
  }

  function verify(row: InventoryRow) {
    const value = counts[row.sku];
    const reason = reasons[row.sku]?.trim();
    if (value === undefined || !/^\d+$/.test(value) || !reason || reason.length < 4) { setError("Enter the actual physical count and a verification reason (at least 4 characters)."); return; }
    if (!window.confirm(`Record physical count ${value} for ${row.product} (${row.sku})? Reserved quantity ${row.reservedQuantity ?? 0} will be preserved.`)) return;
    void mutate({ action: "count", sku: row.sku, physicalQuantity: Number(value), reason }, row.sku);
  }

  function adjust(row: InventoryRow) {
    const delta = adjustments[row.sku];
    const reason = adjustmentReasons[row.sku]?.trim();
    if (!/^-?\d+$/.test(delta ?? "") || Number(delta) === 0 || !reason || reason.length < 4) { setError("Enter a non-zero whole-unit adjustment and a reason (at least 4 characters)."); return; }
    if (!window.confirm(`Adjust ${row.sku} on-hand stock by ${Number(delta) > 0 ? "+" : ""}${delta}? Reservations are preserved and the SKU will require a new physical count before it is sellable.`)) return;
    void mutate({ action: "adjust", sku: row.sku, delta: Number(delta), reason }, row.sku);
  }

  function bulkPhysicalCount() {
    const quantity = Number(bulkQuantity);
    const reason = bulkReason.trim();
    const targetRows = bulkScope === "filtered" ? filteredRows : rows;
    if (!/^\\d+$/.test(bulkQuantity) || !Number.isSafeInteger(quantity) || quantity < 0) {
      setError("Enter a valid non-negative whole-unit physical count.");
      return;
    }
    if (reason.length < 4 || reason.length > 500) {
      setError("Enter a verification reason between 4 and 500 characters.");
      return;
    }
    if (!targetRows.length) {
      setError("No active SKUs match this bulk update.");
      return;
    }
    const payload: CountRow[] = targetRows.map((row) => ({ sku: row.sku, physicalQuantity: quantity, reason }));
    const reservedConflicts = targetRows.filter((row) => (row.reservedQuantity ?? 0) > quantity);
    if (reservedConflicts.length) {
      setError(`Cannot apply this count: reserved stock is higher than ${quantity} for ${reservedConflicts.length} SKU(s). Reconcile those orders first: ${reservedConflicts.slice(0, 5).map((row) => row.sku).join(", ")}.`);
      return;
    }
    const scopeLabel = bulkScope === "all" ? "ALL active inventory SKUs" : "the currently filtered SKU list";
    if (!window.confirm(`Record physical count ${quantity} for ${payload.length} SKU(s) in ${scopeLabel}? Existing reservations will be preserved. This will mark the submitted counts as physically verified.`)) return;
    void mutate({ action: "bulkCount", rows: payload }, "bulk");
  }

  async function readCsv(file?: File) {
    setError(""); setMessage(""); setCsvPreview([]);
    if (!file) return;
    try {
      const rows = parseCsv(await file.text());
      const header = rows.shift()?.map((value) => value.toLowerCase());
      if (!header || header.join(",") !== "sku,physicalquantity,reason") throw new Error("Use the template columns: sku, physicalQuantity, reason.");
      if (!rows.length || rows.length > 142) throw new Error("CSV must contain 1–142 physical count rows.");
      const parsed = rows.map(([sku, count, reason]) => ({ sku, physicalQuantity: Number(count), reason }));
      if (parsed.some((row) => !row.sku || !/^\d+$/.test(String(row.physicalQuantity)) || row.reason.length < 4)) throw new Error("Every CSV row needs a SKU, non-negative whole count, and reason of at least 4 characters.");
      if (new Set(parsed.map((row) => row.sku)).size !== parsed.length) throw new Error("The CSV contains duplicate SKUs.");
      setCsvPreview(parsed);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not read this CSV."); }
  }

  return <main className="min-h-screen bg-sand/10 pb-20 pt-8"><Container><div className="mx-auto max-w-[1500px] space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-forest">Koshi Fresh · Operations</p><h1 className="mt-2 font-serif text-3xl font-bold text-obsidian">Inventory management</h1><p className="mt-2 max-w-4xl text-sm leading-6 text-stone">Available = max(0, on-hand − reserved). Adjustments preserve reservations and require a new physical count before the SKU can sell. A physical count below reserved stock is rejected for reconciliation.</p></div><Link href="/admin/orders" className="rounded-xl border border-sand bg-white px-4 py-2.5 text-sm font-semibold text-forest">Back to orders</Link></header>
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}{message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}
    <section className="grid gap-4 rounded-2xl border border-sand/70 bg-white p-4 md:grid-cols-[1fr_auto] md:items-end">
      <div><h2 className="font-serif text-lg font-bold">Bulk physical count import</h2><p className="mt-1 text-xs text-stone">CSV headers must be <code>sku,physicalQuantity,reason</code>. Import is atomic: one invalid SKU or count rejects the entire batch.</p><a className="mt-2 inline-block text-xs font-semibold text-forest underline" href="data:text/csv;charset=utf-8,sku%2CphysicalQuantity%2Creason%0AMAD-5S-250G%2C0%2CPhysical%20count%20at%20warehouse" download="inventory-count-template.csv">Download CSV template</a></div>
      <label className="block text-xs font-semibold text-stone">Select CSV<input className="mt-2 block max-w-full text-xs" type="file" accept=".csv,text/csv" onChange={(event) => void readCsv(event.target.files?.[0])} /></label>
      {csvPreview.length > 0 && <div className="md:col-span-2 rounded-xl border border-forest/20 bg-forest/5 p-3"><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm font-bold">Preview: {csvPreview.length} physical counts. This will preserve all reserved quantities.</p><button type="button" onClick={() => { if (window.confirm(`Save ${csvPreview.length} verified physical counts?`)) void mutate({ action: "bulkCount", rows: csvPreview }, "bulk"); }} disabled={working === "bulk"} className="rounded-lg bg-forest px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{working === "bulk" ? "Saving…" : "Confirm and save batch"}</button></div><div className="mt-2 max-h-36 overflow-auto text-xs">{csvPreview.slice(0, 10).map((row) => <p key={row.sku} className="font-mono">{row.sku}: {row.physicalQuantity} — {row.reason}</p>)}{csvPreview.length > 10 && <p className="mt-1 text-stone">and {csvPreview.length - 10} more…</p>}</div></div>}
    </section>
    <section className="rounded-2xl border border-forest/20 bg-forest/5 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="font-serif text-lg font-bold text-obsidian">Quick bulk physical count</h2><p className="mt-1 max-w-3xl text-xs leading-5 text-stone">Set one physical on-hand count for multiple active SKUs in one atomic save. Reserved quantities are preserved; any SKU with reservations above the entered count blocks the entire batch.</p></div>
        <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-forest">{rows.length} loaded active SKUs</span>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-[140px_1fr_220px_auto] md:items-end">
        <label className="text-xs font-semibold text-stone">Physical count per SKU<input inputMode="numeric" pattern="[0-9]*" value={bulkQuantity} onChange={(event) => setBulkQuantity(event.target.value)} className="mt-1 w-full rounded-lg border border-sand bg-white px-3 py-2.5 text-sm text-obsidian" /></label>
        <label className="text-xs font-semibold text-stone">Verification reason / reference<input value={bulkReason} onChange={(event) => setBulkReason(event.target.value)} maxLength={500} className="mt-1 w-full rounded-lg border border-sand bg-white px-3 py-2.5 text-sm font-normal text-obsidian" placeholder="e.g. Physical warehouse count confirmed on 14 Dec" /></label>
        <label className="text-xs font-semibold text-stone">Apply to<select value={bulkScope} onChange={(event) => setBulkScope(event.target.value as "all" | "filtered")} className="mt-1 block w-full rounded-lg border border-sand bg-white px-3 py-2.5 text-sm text-obsidian"><option value="all">All active SKUs ({rows.length})</option><option value="filtered">Currently filtered ({filteredRows.length})</option></select></label>
        <button type="button" onClick={bulkPhysicalCount} disabled={loading || Boolean(working) || rows.length === 0} className="rounded-lg bg-forest px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{working === "bulk" ? "Saving…" : "Review & save counts"}</button>
      </div>
      <p className="mt-2 text-[11px] text-stone">This updates inventory records only after you confirm. It does not change product prices or order records.</p>
    </section>
    <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-sand/70 bg-white p-4"><label className="min-w-[240px] flex-1 text-xs font-semibold text-stone">Search SKU, product, brand, grade, weight<input value={search} onChange={(event) => { setSearch(event.target.value); setOffset(0); }} className="mt-1 w-full rounded-lg border border-sand px-3 py-2.5 text-sm font-normal text-obsidian" placeholder="Search inventory" /></label><label className="text-xs font-semibold text-stone">Filter<select value={filter} onChange={(event) => { setFilter(event.target.value); setOffset(0); }} className="mt-1 block rounded-lg border border-sand bg-white px-3 py-2.5 text-sm text-obsidian"><option value="all">All statuses</option><option value="unconfirmed">Unconfirmed / invalid</option><option value="out_of_stock">Verified out of stock</option></select></label><p className="text-xs text-stone">{filteredRows.length} SKU{filteredRows.length === 1 ? "" : "s"}</p></section>
    {loading ? <p className="rounded-2xl bg-white p-10 text-center text-sm text-stone">Loading inventory records…</p> : <section className="overflow-hidden rounded-2xl border border-sand/70 bg-white"><div className="overflow-x-auto"><table className="w-full min-w-[1450px] text-left text-xs"><thead className="bg-ivory uppercase text-stone"><tr><th className="p-3">SKU / weight</th><th className="p-3">Product / brand / grade</th><th className="p-3">On-hand</th><th className="p-3">Reserved</th><th className="p-3">Available</th><th className="p-3">Verification / reason</th><th className="p-3">Last updated</th><th className="p-3">Physical count / reason</th><th className="p-3">Adjustment / reason</th></tr></thead><tbody className="divide-y divide-sand/60">{pageRows.map((row) => <tr key={row.sku} className="align-top"><td className="p-3 font-mono">{row.sku}<span className="mt-1 block font-sans text-stone">{row.weight}</span></td><td className="p-3"><Link className="font-semibold text-forest underline" href={`/product/${row.slug}`} target="_blank">{row.product}</Link><span className="mt-1 block">{row.brand} · {row.grade}</span></td><td className="p-3">{row.exists ? row.databaseQuantity : <span className="text-amber-700">Missing record</span>}</td><td className="p-3">{row.reservedQuantity ?? "Invalid"}</td><td className="p-3 font-bold">{row.availableQuantity ?? "—"}</td><td className="p-3"><span className={row.verified ? row.availableQuantity === 0 ? "text-amber-700" : "text-emerald-700" : "text-amber-700"}>{row.verified ? row.availableQuantity === 0 ? "Verified · Out of stock" : "Verified" : "Unconfirmed"}</span><span className="mt-1 block max-w-[230px] text-stone">{row.statusReason}</span>{row.verifiedAt && <span className="mt-1 block text-stone">Last verified: {new Date(row.verifiedAt).toLocaleString("en-IN")}</span>}{row.verificationReason && <span className="mt-1 block text-stone">Reason: {row.verificationReason}</span>}</td><td className="p-3">{row.updatedAt ? new Date(row.updatedAt).toLocaleString("en-IN") : "—"}{row.updatedBy && <span className="mt-1 block text-stone">Admin: {row.updatedBy}</span>}</td><td className="p-3"><input inputMode="numeric" pattern="[0-9]*" aria-label={`Physical count for ${row.sku}`} value={counts[row.sku] ?? ""} onChange={(event) => setCounts((current) => ({ ...current, [row.sku]: event.target.value }))} className="w-24 rounded-md border border-sand px-2 py-1.5" placeholder="units" /><input aria-label={`Physical count reason for ${row.sku}`} value={reasons[row.sku] ?? ""} onChange={(event) => setReasons((current) => ({ ...current, [row.sku]: event.target.value }))} className="mt-1 w-48 rounded-md border border-sand px-2 py-1.5" placeholder="Reason / count reference" /><button type="button" onClick={() => verify(row)} disabled={working === row.sku} className="mt-1 block rounded-md bg-forest px-2 py-1.5 font-bold text-white disabled:opacity-50">Confirm count</button></td><td className="p-3"><input aria-label={`Stock adjustment for ${row.sku}`} value={adjustments[row.sku] ?? ""} onChange={(event) => setAdjustments((current) => ({ ...current, [row.sku]: event.target.value }))} className="w-24 rounded-md border border-sand px-2 py-1.5" placeholder="+ / − units" /><input aria-label={`Adjustment reason for ${row.sku}`} value={adjustmentReasons[row.sku] ?? ""} onChange={(event) => setAdjustmentReasons((current) => ({ ...current, [row.sku]: event.target.value }))} className="mt-1 w-48 rounded-md border border-sand px-2 py-1.5" placeholder="Reason / reference" /><button type="button" onClick={() => adjust(row)} disabled={working === row.sku} className="mt-1 block rounded-md border border-forest px-2 py-1.5 font-bold text-forest disabled:opacity-50">Adjust stock</button></td></tr>)}</tbody></table></div></section>}
    <div className="flex items-center justify-between"><button type="button" disabled={loading || offset === 0} onClick={() => setOffset((current) => Math.max(0, current - pageSize))} className="rounded-lg border border-sand bg-white px-4 py-2 text-sm font-semibold disabled:opacity-40">Previous</button><p className="text-xs text-stone">{filteredRows.length === 0 ? 0 : offset + 1}–{Math.min(filteredRows.length, offset + pageRows.length)} of {filteredRows.length}</p><button type="button" disabled={loading || offset + pageSize >= filteredRows.length} onClick={() => setOffset((current) => current + pageSize)} className="rounded-lg border border-sand bg-white px-4 py-2 text-sm font-semibold disabled:opacity-40">Next</button></div>
  </div></Container></main>;
}
