"use client";

import * as React from "react";
import { Container } from "@/components/ui/container";
import { useAuth } from "@/context/auth-context";
import { useCatalog } from "@/context/catalog-context";
import type { Product, ProductVariant } from "@/types/shop";

type ApiProduct = Product & { published?: boolean; archivedAt?: unknown };
const CATEGORIES = ["makhana", "flour", "chocolate", "dry-fruits", "nuts", "seeds", "snacks", "superfoods", "spices", "gifts"];
function blankProduct(): ApiProduct {
  return { slug: "", published: false, name: "", subtitle: "", brand: "Koshi Fresh", seller: "Renuka Enterprises", category: "makhana", grade: "", description: "", nutritionalInfo: { calories: "", protein: "", fat: "", fiber: "" }, sourcing: "", images: [], imageAlts: [], imageAlt: "", highlights: [], specifications: [], ingredients: "", allergens: [], storageInstructions: "", shelfLife: "", seoTitle: "", seoDescription: "", seoKeywords: [], rating: 0, reviewsCount: 0, badges: [], variants: [] };
}
function lineList(value: string | undefined) { return (value ?? "").split(/\r?\n/).map((item) => item.trim()).filter(Boolean); }

export default function AdminProductsPage() {
  const { user } = useAuth();
  const { refresh } = useCatalog();
  const [products, setProducts] = React.useState<ApiProduct[]>([]);
  const [selected, setSelected] = React.useState<ApiProduct>(blankProduct());
  const [previousSlug, setPreviousSlug] = React.useState("");
  const [managed, setManaged] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [showArchived, setShowArchived] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [pendingImageDeletes, setPendingImageDeletes] = React.useState<string[]>([]);

  const load = React.useCallback(async () => {
    if (!user) return;
    setBusy(true);
    try {
      const token = await user.getIdToken();
      const response = await fetch(`/api/admin/products${showArchived ? "?includeArchived=true" : ""}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.message || "Could not load products.");
      setProducts(body.products); setManaged(body.managed);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load products."); }
    finally { setBusy(false); }
  }, [user, showArchived]);
  React.useEffect(() => { void load(); }, [load]);

  function choose(product: ApiProduct) { setSelected(structuredClone(product)); setPreviousSlug(product.slug); setPendingImageDeletes([]); setError(""); setMessage(""); }
  function update<K extends keyof ApiProduct>(key: K, value: ApiProduct[K]) { setSelected((current) => ({ ...current, [key]: value })); }
  function updateVariant(index: number, key: keyof ProductVariant, value: string | number | boolean | undefined) { setSelected((current) => ({ ...current, variants: current.variants.map((variant, i) => i === index ? { ...variant, [key]: value } : variant) })); }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!user || !managed) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const token = await user.getIdToken();
      const method = previousSlug ? "PUT" : "POST";
      const response = await fetch("/api/admin/products", { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ previousSlug, product: selected }) });
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.message || "Could not save product.");
      setMessage(body.message); setSelected(body.product); setPreviousSlug(body.product.slug);
      if (pendingImageDeletes.length) {
        const cleanup = await Promise.all(pendingImageDeletes.map(async (path) => {
          try {
            const cleanupResponse = await fetch("/api/admin/products/images", { method: "DELETE", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ path }) });
            const cleanupBody = await cleanupResponse.json();
            return cleanupResponse.ok && cleanupBody.success ? null : cleanupBody.message || "An image is still referenced and was kept.";
          } catch { return "An uploaded image could not be checked; it was kept safely."; }
        }));
        const remaining = cleanup.filter((item): item is string => Boolean(item));
        setPendingImageDeletes([]);
        if (remaining.length) setMessage(`${body.message} Product saved; an uploaded image was kept because a reference exists or could not be checked.`);
      }
      await Promise.all([load(), refresh()]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save product."); }
    finally { setBusy(false); }
  }

  async function changeArchiveState(restore: boolean) {
    if (!user || !managed || !previousSlug) return;
    const prompt = restore
      ? `Restore "${selected.name}" to the active product catalog? Its previous publication status will be restored.`
      : `Delete "${selected.name}" from the active catalog and storefront?\n\nThis is a reversible archive, not permanent erasure. The product record, SKU registry, inventory and historical order references will be retained. You can restore it later from "Show archived products". Unsaved edits will be discarded.`;
    if (!window.confirm(prompt)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/products", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ slug: previousSlug, restore }),
      });
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.message || "Could not update product archive status.");
      setMessage(body.message);
      setSelected(blankProduct()); setPreviousSlug(""); setPendingImageDeletes([]);
      await Promise.all([load(), refresh()]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update product archive status."); }
    finally { setBusy(false); }
  }

  async function upload(file?: File) {
    if (!file || !user) return;
    setUploading(true); setError("");
    try {
      const token = await user.getIdToken();
      const form = new FormData(); form.set("file", file);
      const response = await fetch("/api/admin/products/images", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.message || "Could not upload image.");
      update("images", [...selected.images, body.url]); update("imageAlts", [...(selected.imageAlts ?? []), ""]); setMessage("Image uploaded. Save the product to publish this image.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not upload image."); }
    finally { setUploading(false); }
  }

  async function removeImage(url: string) {
    const index = selected.images.indexOf(url);
    if (url.includes("/o/catalog%2F")) {
      if (!window.confirm("Remove this image from the product? The stored file will only be deleted after the product change is saved and the server confirms no other references remain.")) return;
      const path = decodeURIComponent(url.split("/o/")[1]?.split("?")[0] ?? "");
      setPendingImageDeletes((current) => [...new Set([...current, path])]);
    }
    update("images", selected.images.filter((image) => image !== url));
    update("imageAlts", (selected.imageAlts ?? []).filter((_, i) => i !== index));
    setMessage(url.includes("/o/catalog%2F") ? "Image removed from the draft. Save the product to check and clean up the uploaded file." : "Image removed from the product draft.");
  }

  const filtered = products.filter((product) => `${product.name} ${product.brand} ${product.slug}`.toLowerCase().includes(search.toLowerCase()));
  const textField = (label: string, value: string | undefined, onChange: (next: string) => void, options: { multiline?: boolean; required?: boolean } = {}) => <label className="block text-xs font-semibold text-stone">{label}{options.multiline ? <textarea value={value ?? ""} required={options.required} onChange={(event) => onChange(event.target.value)} rows={4} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 text-sm font-normal text-obsidian" /> : <input value={value ?? ""} required={options.required} onChange={(event) => onChange(event.target.value)} className="mt-1 block w-full rounded-lg border border-sand px-3 py-2 text-sm font-normal text-obsidian" />}</label>;

  return <main className="min-h-screen bg-sand/10 py-8"><Container><div className="mx-auto max-w-[1500px] space-y-5">
    <header><p className="text-xs font-bold uppercase tracking-widest text-forest">Admin · Catalog</p><h1 className="mt-2 font-serif text-3xl font-bold">Product management</h1><p className="mt-2 text-sm text-stone">Products, pack variants, prices, SEO copy and images. Delete moves a product out of the active catalog; restore it later without breaking SKU, inventory or order history.</p></header>
    {!managed && <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950"><h2 className="font-bold">Catalog backfill required before editing</h2><p className="mt-1 leading-6">The live storefront is still using the reviewed TypeScript bootstrap catalog. Product writes are disabled until the separate migration is previewed and approved. This prevents the admin from saving edits that storefront or checkout would ignore.</p><p className="mt-2">Current read-only catalog: {products.filter((product) => !product.legacyRedirectSlug).length} products · {products.reduce((sum, product) => sum + product.variants.length, 0)} variants.</p></section>}
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}{message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    <div className="grid items-start gap-5 xl:grid-cols-[340px_1fr]">
      <aside className="rounded-2xl border border-sand/70 bg-white p-4"><button type="button" onClick={() => { setPreviousSlug(""); setSelected(blankProduct()); setError(""); setMessage(""); }} className="w-full rounded-xl bg-forest px-4 py-3 text-sm font-bold text-white">Create product</button><input className="mt-3 w-full rounded-lg border border-sand px-3 py-2 text-sm" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search product, brand, slug" /><label className="mt-3 flex items-center gap-2 text-xs font-semibold text-stone"><input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} /> Show archived products</label><p className="my-3 text-xs text-stone">{filtered.length} products · alphabetized</p><div className="max-h-[70vh] space-y-1 overflow-y-auto">{filtered.map((product) => <button type="button" key={product.slug} onClick={() => choose(product)} className={`w-full rounded-lg p-3 text-left ${selected.slug === product.slug && previousSlug ? "bg-forest/10" : "hover:bg-sand/30"}`}><span className="block text-sm font-semibold">{product.name}</span><span className="mt-1 block text-xs text-stone">{product.brand} · {product.archivedAt ? "Archived" : product.published ? "Published" : "Draft"} · {product.variants.length} variants</span></button>)}</div></aside>
      <form onSubmit={save} className="space-y-5 rounded-2xl border border-sand/70 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-serif text-xl font-bold">{previousSlug ? selected.archivedAt ? "Archived product" : "Edit product" : "New product"}</h2>{Boolean(selected.archivedAt) && <p className="mt-1 text-xs text-amber-700">This product is archived and hidden from the storefront. Restore it before editing.</p>}</div>
          <div className="flex flex-wrap items-center gap-3">
            {previousSlug && (selected.archivedAt
              ? <button type="button" disabled={busy || !managed} onClick={() => void changeArchiveState(true)} className="rounded-lg border border-forest px-3 py-2 text-xs font-bold text-forest disabled:opacity-50">Restore product</button>
              : <button type="button" disabled={busy || !managed} onClick={() => void changeArchiveState(false)} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-50">Delete product</button>)}
            <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" disabled={Boolean(selected.archivedAt) || busy || !managed} checked={selected.published === true} onChange={(event) => update("published", event.target.checked)} /> Published</label>
          </div>
        </div>
        <fieldset disabled={!managed || busy || Boolean(selected.archivedAt)} className="space-y-5 disabled:opacity-60">
          <section className="grid gap-3 md:grid-cols-3">{textField("Slug (lowercase hyphens)", selected.slug, (value) => update("slug", value), { required: true })}{textField("Product name", selected.name, (value) => update("name", value), { required: true })}{textField("Brand", selected.brand, (value) => update("brand", value), { required: true })}<label className="block text-xs font-semibold text-stone">Category<select value={selected.category} onChange={(event) => update("category", event.target.value as Product["category"])} className="mt-1 block w-full rounded-lg border border-sand bg-white px-3 py-2 text-sm text-obsidian">{CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></label>{textField("Grade / Suta", selected.grade, (value) => update("grade", value))}{textField("Short subtitle", selected.subtitle, (value) => update("subtitle", value), { required: true })}</section>
          {textField("Description", selected.description, (value) => update("description", value), { multiline: true, required: true })}
          <section className="grid gap-3 md:grid-cols-2">{textField("Ingredients", selected.ingredients, (value) => update("ingredients", value), { multiline: true })}{textField("Allergens (one per line)", selected.allergens?.join("\n"), (value) => update("allergens", lineList(value)), { multiline: true })}{textField("Storage instructions", selected.storageInstructions, (value) => update("storageInstructions", value), { multiline: true })}{textField("Shelf life", selected.shelfLife, (value) => update("shelfLife", value))}{textField("Sourcing details", selected.sourcing, (value) => update("sourcing", value), { multiline: true })}{textField("Highlights (one per line)", selected.highlights?.join("\n"), (value) => update("highlights", lineList(value)), { multiline: true })}{textField("Badges (one per line)", selected.badges?.join("\n"), (value) => update("badges", lineList(value)))}{textField("Specifications (JSON [{label,value}])", JSON.stringify(selected.specifications ?? [], null, 2), (value) => { try { update("specifications", JSON.parse(value)); } catch { /* Keep the previous structured value until valid JSON is entered. */ } }, { multiline: true })}</section>
          <section className="grid gap-3 md:grid-cols-2">{textField("Nutritional summary · calories", selected.nutritionalInfo?.calories, (value) => update("nutritionalInfo", { ...selected.nutritionalInfo, calories: value }))}{textField("Nutritional summary · protein", selected.nutritionalInfo?.protein, (value) => update("nutritionalInfo", { ...selected.nutritionalInfo, protein: value }))}{textField("Nutritional summary · fat", selected.nutritionalInfo?.fat, (value) => update("nutritionalInfo", { ...selected.nutritionalInfo, fat: value }))}{textField("Nutritional summary · fiber", selected.nutritionalInfo?.fiber, (value) => update("nutritionalInfo", { ...selected.nutritionalInfo, fiber: value }))}{textField("Nutrition facts per 100g (JSON)", JSON.stringify(selected.nutritionFacts?.per100g ?? {}, null, 2), (value) => { try { update("nutritionFacts", { ...selected.nutritionFacts, per100g: JSON.parse(value) }); } catch { /* Keep the previous structured value until valid JSON is entered. */ } }, { multiline: true })}{textField("Nutrition facts per 20g (JSON)", JSON.stringify(selected.nutritionFacts?.per20g ?? {}, null, 2), (value) => { try { update("nutritionFacts", { ...selected.nutritionFacts, per20g: JSON.parse(value) }); } catch { /* Keep the previous structured value until valid JSON is entered. */ } }, { multiline: true })}</section>
          <section className="grid gap-3 md:grid-cols-2">{textField("SEO title", selected.seoTitle, (value) => update("seoTitle", value))}{textField("SEO description", selected.seoDescription, (value) => update("seoDescription", value))}{textField("SEO keywords (one per line)", selected.seoKeywords?.join("\n"), (value) => update("seoKeywords", lineList(value)), { multiline: true })}{textField("Image alt text", selected.imageAlt, (value) => update("imageAlt", value), { required: selected.published === true })}</section>
          <section className="rounded-xl border border-sand/70 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-bold">Product images</h3><p className="mt-1 text-xs text-stone">First image is primary. Use arrows to reorder.</p></div><label className="cursor-pointer rounded-lg border border-forest px-3 py-2 text-xs font-bold text-forest">{uploading ? "Uploading…" : "Upload image"}<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading || !managed} onChange={(event) => void upload(event.target.files?.[0])} /></label></div><div className="mt-3 space-y-2">{selected.images.map((image, index) => <div key={`${image}-${index}`} className="grid items-center gap-2 rounded-lg bg-sand/15 p-2 md:grid-cols-[24px_1fr_1fr_auto_auto_auto]"><span className="text-xs font-bold">{index + 1}</span><input aria-label={`Image URL ${index + 1}`} className="min-w-0 rounded border border-sand px-2 py-1 text-xs" value={image} onChange={(event) => update("images", selected.images.map((current, i) => i === index ? event.target.value : current))} /><input aria-label={`Image alt text ${index + 1}`} className="min-w-0 rounded border border-sand px-2 py-1 text-xs" placeholder="Image alt text" value={selected.imageAlts?.[index] ?? (index === 0 ? selected.imageAlt ?? "" : "")} onChange={(event) => update("imageAlts", selected.images.map((_, i) => i === index ? event.target.value : selected.imageAlts?.[i] ?? ""))} /><button type="button" disabled={index === 0} onClick={() => { const images = [...selected.images]; [images[index - 1], images[index]] = [images[index], images[index - 1]]; const alts = [...(selected.imageAlts ?? selected.images.map((_, i) => i === 0 ? selected.imageAlt ?? "" : ""))]; [alts[index - 1], alts[index]] = [alts[index], alts[index - 1]]; update("images", images); update("imageAlts", alts); }} className="rounded border px-2 py-1 text-xs disabled:opacity-40">↑</button><button type="button" disabled={index === selected.images.length - 1} onClick={() => { const images = [...selected.images]; [images[index + 1], images[index]] = [images[index], images[index + 1]]; const alts = [...(selected.imageAlts ?? selected.images.map((_, i) => i === 0 ? selected.imageAlt ?? "" : ""))]; [alts[index + 1], alts[index]] = [alts[index], alts[index + 1]]; update("images", images); update("imageAlts", alts); }} className="rounded border px-2 py-1 text-xs disabled:opacity-40">↓</button><button type="button" onClick={() => void removeImage(image)} className="rounded border border-red-200 px-2 py-1 text-xs text-red-700">Remove</button></div>)}</div></section>
          <section className="rounded-xl border border-sand/70 p-4"><div className="flex items-center justify-between"><div><h3 className="font-bold">Variants and pricing</h3><p className="mt-1 text-xs text-stone">SKU cannot change after creation. Existing variants can be deactivated, never deleted.</p></div><button type="button" onClick={() => update("variants", [...selected.variants, { id: "", weight: "", weightGrams: 0, price: undefined, originalPrice: undefined, inStock: false, active: true }])} className="rounded-lg border border-forest px-3 py-2 text-xs font-bold text-forest">Add variant</button></div><div className="mt-3 space-y-3">{selected.variants.map((variant, index) => <div key={`${previousSlug || "new"}-${index}`} className="grid gap-2 rounded-lg bg-sand/15 p-3 md:grid-cols-[1.2fr_0.7fr_0.6fr_0.6fr_0.6fr_auto]"><label className="text-[10px] font-bold text-stone">SKU<input required value={variant.id} readOnly={Boolean(previousSlug && products.find((item) => item.slug === previousSlug)?.variants.some((existing) => existing.id === variant.id))} onChange={(event) => updateVariant(index, "id", event.target.value)} className="mt-1 block w-full rounded border border-sand px-2 py-2 text-xs font-normal text-obsidian" /></label><label className="text-[10px] font-bold text-stone">Pack size<input required value={variant.weight} onChange={(event) => updateVariant(index, "weight", event.target.value)} className="mt-1 block w-full rounded border border-sand px-2 py-2 text-xs font-normal text-obsidian" /></label><label className="text-[10px] font-bold text-stone">Grams<input required type="number" min="1" value={variant.weightGrams || ""} onChange={(event) => updateVariant(index, "weightGrams", Number(event.target.value))} className="mt-1 block w-full rounded border border-sand px-2 py-2 text-xs font-normal text-obsidian" /></label><label className="text-[10px] font-bold text-stone">Price ₹<input type="number" min="1" value={variant.price ?? ""} onChange={(event) => updateVariant(index, "price", event.target.value === "" ? undefined : Number(event.target.value))} className="mt-1 block w-full rounded border border-sand px-2 py-2 text-xs font-normal text-obsidian" /></label><label className="text-[10px] font-bold text-stone">MRP ₹<input type="number" min="1" value={variant.originalPrice ?? ""} onChange={(event) => updateVariant(index, "originalPrice", event.target.value === "" ? undefined : Number(event.target.value))} className="mt-1 block w-full rounded border border-sand px-2 py-2 text-xs font-normal text-obsidian" /></label><label className="flex items-center gap-2 pt-4 text-xs font-semibold">{variant.active === false ? "Inactive" : "Active"}<input type="checkbox" checked={variant.active !== false} onChange={(event) => updateVariant(index, "active", event.target.checked)} /></label></div>)}</div></section>
          <button type="submit" disabled={busy || !managed} className="rounded-xl bg-forest px-6 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? "Saving…" : previousSlug ? "Save product" : "Create product"}</button>
        </fieldset>
      </form>
    </div>
  </div></Container></main>;
}
