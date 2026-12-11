import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { getCatalogSnapshot, requireManagedCatalog, revalidateCatalogCache } from "@/lib/catalog";
import { AdminAccessError, requireAdmin } from "@/lib/admin-access";
import type { Product, ProductNutritionFacts, ProductVariant } from "@/types/shop";
import { validateProductVariantSet } from "@/lib/product-admin-rules.mjs";
import { assertCatalogImagesAvailable } from "@/lib/catalog-image-locks";

export const runtime = "nodejs";
const CATEGORIES = new Set(["makhana", "flour", "chocolate", "dry-fruits", "nuts", "seeds", "snacks", "superfoods", "spices", "gifts"]);
const IMAGE_HOST = "firebasestorage.googleapis.com";
type ProductPayload = Record<string, unknown>;

function cleanText(value: unknown, max: number, field: string, required = false) {
  if (typeof value !== "string") throw new Error(`${field} must be text.`);
  const result = value.trim();
  if (result.length > max || (required && !result)) throw new Error(`${field} is required and must be at most ${max} characters.`);
  return result;
}

function cleanStringList(value: unknown, field: string, maxItems: number, maxLength: number) {
  if (value === undefined) return [] as string[];
  if (!Array.isArray(value) || value.length > maxItems) throw new Error(`${field} has too many entries.`);
  return value.map((item) => cleanText(item, maxLength, field, true));
}

function cleanImage(value: unknown) {
  const path = cleanText(value, 800, "Product image", true);
  if (path.startsWith("/") && !path.startsWith("//")) return path;
  try {
    const url = new URL(path);
    if (url.protocol === "https:" && url.hostname === IMAGE_HOST && url.pathname.includes("/o/catalog%2F")) return url.toString();
  } catch { /* Invalid image URL is rejected below. */ }
  throw new Error("Images must be an existing site image or an uploaded Firebase catalog image.");
}

function productPayload(value: unknown): Product {
  if (!value || typeof value !== "object") throw new Error("Product data is required.");
  const input = value as ProductPayload;
  const slug = cleanText(input.slug, 100, "Slug", true);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("Slug must use lowercase letters, numbers and hyphens.");
  const name = cleanText(input.name, 180, "Name", true);
  const brand = cleanText(input.brand, 100, "Brand", true);
  const category = cleanText(input.category, 40, "Category", true);
  if (!CATEGORIES.has(category)) throw new Error("Choose a supported product category.");
  const published = input.published === true;
  if (input.published !== undefined && typeof input.published !== "boolean") throw new Error("Publication status must be true or false.");
  const images = Array.isArray(input.images) ? input.images.map(cleanImage) : [];
  if (images.length > 12) throw new Error("A product can have at most 12 images.");
  const imageAlts = Array.isArray(input.imageAlts) ? input.imageAlts.slice(0, images.length).map((alt, index) => cleanText(alt, 240, `Image ${index + 1} alt text`)) : [];
  const rawVariants = input.variants === undefined ? [] : input.variants;
  if (!Array.isArray(rawVariants) || rawVariants.length > 20) throw new Error("A product can have up to 20 variants.");
  const variants: ProductVariant[] = rawVariants.map((raw) => {
    if (!raw || typeof raw !== "object") throw new Error("Each variant must be an object.");
    const variant = raw as Record<string, unknown>;
    const id = cleanText(variant.id, 64, "SKU", true);
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/.test(id)) throw new Error(`SKU ${id} contains unsupported characters.`);
    const weight = cleanText(variant.weight, 40, `Weight for ${id}`, true);
    const weightGrams = Number(variant.weightGrams);
    if (!Number.isSafeInteger(weightGrams) || weightGrams <= 0) throw new Error(`Weight in grams for ${id} must be a positive whole number.`);
    const active = variant.active !== false;
    const price = variant.price === undefined || variant.price === null || variant.price === "" ? undefined : Number(variant.price);
    const originalPrice = variant.originalPrice === undefined || variant.originalPrice === null || variant.originalPrice === "" ? undefined : Number(variant.originalPrice);
    if (price !== undefined && (!Number.isSafeInteger(price) || price <= 0)) throw new Error(`Selling price for ${id} must be a positive whole INR amount.`);
    if (originalPrice !== undefined && (!Number.isSafeInteger(originalPrice) || originalPrice <= 0 || (price !== undefined && originalPrice < price))) throw new Error(`MRP for ${id} must be a positive whole INR amount at least equal to its selling price.`);
    if (active && published && (price === undefined || originalPrice === undefined)) throw new Error(`Published active variant ${id} requires a selling price and MRP.`);
    return { id, weight, weightGrams, ...(price !== undefined ? { price } : {}), ...(originalPrice !== undefined ? { originalPrice } : {}), active, inStock: active };
  });
  validateProductVariantSet({ images, variants, published });
  const description = cleanText(input.description, 12000, "Description", published);
  const subtitle = cleanText(input.subtitle, 500, "Subtitle", published);
  const imageAlt = cleanText(input.imageAlt ?? "", 240, "Image alt text", published);
  const highlights = cleanStringList(input.highlights, "Highlights", 30, 300);
  const seoKeywords = cleanStringList(input.seoKeywords, "SEO keywords", 30, 80);
  const specifications = Array.isArray(input.specifications) ? input.specifications.slice(0, 40).map((raw) => {
    if (!raw || typeof raw !== "object") throw new Error("Specifications must contain name and value pairs.");
    const item = raw as Record<string, unknown>;
    return { label: cleanText(item.label, 100, "Specification name", true), value: cleanText(item.value, 500, "Specification value", true) };
  }) : [];
  const nutritionalInfoInput = (input.nutritionalInfo && typeof input.nutritionalInfo === "object" ? input.nutritionalInfo : {}) as Record<string, unknown>;
  const nutritionalInfo = { calories: cleanText(nutritionalInfoInput.calories ?? "", 80, "Calories"), protein: cleanText(nutritionalInfoInput.protein ?? "", 80, "Protein"), fat: cleanText(nutritionalInfoInput.fat ?? "", 80, "Fat"), fiber: cleanText(nutritionalInfoInput.fiber ?? "", 80, "Fiber") };
  const rawNutrition = input.nutritionFacts && typeof input.nutritionFacts === "object" ? input.nutritionFacts as Record<string, unknown> : null;
  const nutritionFields: (keyof ProductNutritionFacts)[] = ["energy", "protein", "carbohydrate", "totalSugar", "addedSugar", "dietaryFibre", "totalFat", "saturatedFat", "transFat", "cholesterol", "sodium"];
  const cleanNutrition = (raw: unknown, label: string): ProductNutritionFacts | undefined => {
    if (raw === undefined || raw === null) return undefined;
    if (typeof raw !== "object") throw new Error(`${label} nutrition facts must be an object.`);
    const values = raw as Record<string, unknown>;
    return Object.fromEntries(nutritionFields.map((field) => [field, cleanText(values[field] ?? "", 80, `${label} ${field}`)])) as unknown as ProductNutritionFacts;
  };
  const nutritionFacts = rawNutrition ? { ...(cleanNutrition(rawNutrition.per100g, "Per 100 g") ? { per100g: cleanNutrition(rawNutrition.per100g, "Per 100 g")! } : {}), ...(cleanNutrition(rawNutrition.per20g, "Per 20 g") ? { per20g: cleanNutrition(rawNutrition.per20g, "Per 20 g")! } : {}) } : undefined;
  const product: Product = {
    slug, published, storefrontVisible: published, name, subtitle, brand, seller: "Renuka Enterprises", category: category as Product["category"], grade: cleanText(input.grade ?? "", 80, "Grade"), description,
    ...(cleanText(input.seoTitle ?? "", 180, "SEO title") ? { seoTitle: cleanText(input.seoTitle ?? "", 180, "SEO title") } : {}),
    ...(cleanText(input.seoDescription ?? "", 500, "SEO description") ? { seoDescription: cleanText(input.seoDescription ?? "", 500, "SEO description") } : {}),
    ...(seoKeywords.length ? { seoKeywords } : {}), imageAlt, ...(imageAlts.length ? { imageAlts } : {}), highlights, specifications,
    ingredients: cleanText(input.ingredients ?? "", 3000, "Ingredients"), allergens: cleanStringList(input.allergens, "Allergens", 30, 120),
    storageInstructions: cleanText(input.storageInstructions ?? "", 1000, "Storage instructions"), shelfLife: cleanText(input.shelfLife ?? "", 180, "Shelf life"), sourcing: cleanText(input.sourcing ?? "", 1500, "Sourcing"), images, rating: 0, reviewsCount: 0,
    nutritionalInfo, ...(nutritionFacts ? { nutritionFacts } : {}), badges: cleanStringList(input.badges, "Badges", 20, 80), variants,
  };
  return product;
}

function auditSummary(product: Product) {
  return { slug: product.slug, name: product.name, brand: product.brand, published: product.published, imageCount: product.images.length, variants: product.variants.map(({ id, weight, weightGrams, price, originalPrice, active }) => ({ sku: id, weight, weightGrams, price: price ?? null, mrp: originalPrice ?? null, active })) };
}

async function saveProduct(request: Request, method: "create" | "update") {
  const admin = await requireAdmin(request);
  const input = await request.json().catch(() => null) as { previousSlug?: unknown; product?: unknown } | null;
  const product = productPayload(input?.product);
  const previousSlug = method === "update" ? cleanText(input?.previousSlug, 100, "Previous slug", true) : product.slug;
  const db = await requireManagedCatalog();
  const previousRef = db.collection("catalogProducts").doc(previousSlug);
  const nextRef = db.collection("catalogProducts").doc(product.slug);
  const previousSnapshot = await previousRef.get();
  if (method === "update" && !previousSnapshot.exists) throw new Error("The product no longer exists. Refresh the product list.");
  if (method === "create" && product.slug !== previousSlug) throw new Error("New product slug is invalid.");
  if (method === "create" && (await nextRef.get()).exists) throw new Error("That product slug already exists.");
  const previous = previousSnapshot.exists ? previousSnapshot.data() as Product : null;
  if (method === "update" && previousSnapshot.get("archivedAt")) throw new Error("Restore this archived product before editing it.");
  const previousVariants = previous?.variants ?? [];
  const nextSkuSet = new Set(product.variants.map((variant) => variant.id));
  if (previousVariants.some((variant) => !nextSkuSet.has(variant.id))) throw new Error("Existing SKUs cannot be removed. Deactivate the variant to preserve cart and inventory references.");
  const skuRefs = [...new Set([...previousVariants.map((variant) => variant.id), ...product.variants.map((variant) => variant.id)])].map((sku) => db.collection("variantSkuRegistry").doc(sku));
  const skuById = new Map(skuRefs.map((ref) => [ref.id, ref]));
  const auditRef = db.collection("adminAuditLogs").doc();
  await db.runTransaction(async (transaction) => {
    await assertCatalogImagesAvailable(transaction, db, product.images);
    const [previousInTransaction, nextInTransaction, ...skuSnapshots] = await Promise.all([transaction.get(previousRef), transaction.get(nextRef), ...skuRefs.map((ref) => transaction.get(ref))]);
    if (method === "update" && !previousInTransaction.exists) throw new Error("The product no longer exists. Refresh the product list.");
    if (product.slug !== previousSlug && nextInTransaction.exists) throw new Error("That product slug already exists.");
    if (method === "create" && nextInTransaction.exists) throw new Error("That product slug already exists.");
    const previousSkuIds = new Set((previousInTransaction.data()?.variants ?? []).map((variant: ProductVariant) => variant.id));
    skuSnapshots.forEach((snapshot, index) => {
      const sku = skuRefs[index].id;
      const owner = snapshot.get("productSlug");
      if (snapshot.exists && owner !== previousSlug && owner !== product.slug) throw new Error(`SKU ${sku} is already assigned to another product.`);
      if (!snapshot.exists && previousSkuIds.has(sku)) throw new Error(`SKU registry is missing for ${sku}; run catalog reconciliation before editing this product.`);
    });
    const timestamp = FieldValue.serverTimestamp();
    const newSkuIds = new Set(product.variants.map((variant) => variant.id));
    skuSnapshots.forEach((snapshot, index) => {
      const sku = skuRefs[index].id;
      if (newSkuIds.has(sku)) {
        if (snapshot.exists) transaction.update(skuById.get(sku)!, { productSlug: product.slug, updatedAt: timestamp });
        else transaction.create(skuById.get(sku)!, { productSlug: product.slug, createdAt: timestamp });
      }
    });
    transaction.set(nextRef, { ...product, createdAt: previousInTransaction.get("createdAt") ?? timestamp, updatedAt: timestamp, updatedBy: admin.uid });
    if (product.slug !== previousSlug && previousInTransaction.exists) {
      const old = previousInTransaction.data() as Product;
      transaction.set(previousRef, { ...old, published: false, storefrontVisible: false, legacyRedirectSlug: product.slug, variants: [], updatedAt: timestamp, updatedBy: admin.uid });
    }
    transaction.create(auditRef, { entity: "product", action: method, actorUid: admin.uid, before: previousInTransaction.exists ? auditSummary(previousInTransaction.data() as Product) : null, after: auditSummary(product), occurredAt: timestamp });
  });
  revalidateCatalogCache();
  return NextResponse.json({ success: true, product, message: method === "create" ? "Product created." : "Product saved." }, { status: method === "create" ? 201 : 200 });
}

async function updateProductArchive(request: Request) {
  const admin = await requireAdmin(request);
  const input = await request.json().catch(() => null) as { slug?: unknown; restore?: unknown } | null;
  const slug = cleanText(input?.slug, 100, "Product slug", true);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("Product slug is invalid.");
  if (input?.restore !== undefined && typeof input.restore !== "boolean") throw new Error("Restore must be true or false.");
  const restore = input?.restore === true;
  const db = await requireManagedCatalog();
  const productRef = db.collection("catalogProducts").doc(slug);
  const auditRef = db.collection("adminAuditLogs").doc();
  let message = "";

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(productRef);
    if (!snapshot.exists) throw new Error("The product no longer exists. Refresh the product list.");
    const current = snapshot.data() as Product & { archivedAt?: unknown; archivedPreviousPublished?: boolean; archivedPreviousStorefrontVisible?: boolean };
    const isArchived = Boolean(current.archivedAt);
    if (restore && !isArchived) throw new Error("This product is not archived.");
    if (!restore && isArchived) throw new Error("This product is already archived.");

    const timestamp = FieldValue.serverTimestamp();
    if (restore) {
      const wasPublished = current.archivedPreviousPublished === true;
      const wasStorefrontVisible = current.archivedPreviousStorefrontVisible === true;
      transaction.update(productRef, {
        published: wasPublished,
        storefrontVisible: wasStorefrontVisible,
        archivedAt: FieldValue.delete(),
        archivedBy: FieldValue.delete(),
        archivedPreviousPublished: FieldValue.delete(),
        archivedPreviousStorefrontVisible: FieldValue.delete(),
        updatedAt: timestamp,
        updatedBy: admin.uid,
      });
      message = "Product restored. Its previous publication status has been restored.";
    } else {
      const wasPublished = current.published === true;
      const wasStorefrontVisible = current.storefrontVisible !== false;
      transaction.update(productRef, {
        published: false,
        storefrontVisible: false,
        archivedAt: timestamp,
        archivedBy: admin.uid,
        archivedPreviousPublished: wasPublished,
        archivedPreviousStorefrontVisible: wasStorefrontVisible,
        updatedAt: timestamp,
        updatedBy: admin.uid,
      });
      message = "Product deleted from the active catalog and storefront. It is archived and can be restored.";
    }

    transaction.create(auditRef, {
      entity: "product",
      action: restore ? "restore" : "archive",
      actorUid: admin.uid,
      before: { slug, name: current.name, published: current.published === true, archived: isArchived },
      after: { slug, name: current.name, published: restore ? current.archivedPreviousPublished === true : false, archived: !restore },
      occurredAt: timestamp,
    });
  });

  revalidateCatalogCache();
  return NextResponse.json({ success: true, message, slug, archived: !restore });
}
export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const snapshot = await getCatalogSnapshot();
    const includeArchived = new URL(request.url).searchParams.get("includeArchived") === "true";
    const visibleProducts = snapshot.products.filter((product) => includeArchived || !(product as Product & { archivedAt?: unknown }).archivedAt);
    const products = visibleProducts.sort((a, b) => a.name.localeCompare(b.name));
    const variants = products.flatMap((product) => product.variants.map((variant) => variant.id));
    const uniqueSkus = new Set(variants);
    return NextResponse.json({ success: true, managed: snapshot.managed, products, productCount: products.filter((product) => !product.legacyRedirectSlug).length, variantCount: variants.length, duplicateSkus: variants.length - uniqueSkus.size }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof AdminAccessError ? error.message : "Could not load products." }, { status });
  }
}

export async function POST(request: Request) {
  try { return await saveProduct(request, "create"); }
  catch (error) { const status = error instanceof AdminAccessError ? error.status : error instanceof Error && error.message === "CATALOG_MIGRATION_REQUIRED" ? 409 : 400; return NextResponse.json({ success: false, message: error instanceof Error && error.message === "CATALOG_MIGRATION_REQUIRED" ? "Complete and approve the catalog backfill before editing products." : error instanceof Error ? error.message : "Could not create product." }, { status }); }
}

export async function PUT(request: Request) {
  try { return await saveProduct(request, "update"); }
  catch (error) { const status = error instanceof AdminAccessError ? error.status : error instanceof Error && error.message === "CATALOG_MIGRATION_REQUIRED" ? 409 : 400; return NextResponse.json({ success: false, message: error instanceof Error && error.message === "CATALOG_MIGRATION_REQUIRED" ? "Complete and approve the catalog backfill before editing products." : error instanceof Error ? error.message : "Could not save product." }, { status }); }
}

export async function DELETE(request: Request) {
  try { return await updateProductArchive(request); }
  catch (error) {
    const status = error instanceof AdminAccessError ? error.status : error instanceof Error && error.message === "CATALOG_MIGRATION_REQUIRED" ? 409 : error instanceof Error && /no longer exists|already archived|not archived/i.test(error.message) ? 409 : 400;
    return NextResponse.json({ success: false, message: error instanceof Error && error.message === "CATALOG_MIGRATION_REQUIRED" ? "Complete and approve the catalog backfill before managing products." : error instanceof Error ? error.message : "Could not update product archive status." }, { status });
  }
}
