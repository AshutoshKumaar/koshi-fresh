import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { validateStaticCart } from "../src/lib/static-cart-validation.mjs";

async function read(relativePath) {
  return fs.readFile(path.join(process.cwd(), relativePath), "utf8");
}

async function staticCatalog() {
  const source = await read("src/data/products.ts");
  const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
  const productModule = { exports: {} };
  new Function("require", "module", "exports", compiled)(() => { throw new Error("Unexpected product-data runtime import."); }, productModule, productModule.exports);
  const { PRODUCTS, APPROVED_STOREFRONT_SLUGS } = productModule.exports;
  return PRODUCTS.map((product) => ({ ...product, published: APPROVED_STOREFRONT_SLUGS.has(product.slug) }));
}

test("homepage, product pages, product cards and public catalog context do not call inventory services", async () => {
  const files = [
    "src/app/layout.tsx",
    "src/app/page.tsx",
    "src/app/product/[slug]/page.tsx",
    "src/app/product/[slug]/product-detail-client.tsx",
    "src/features/shop/components/product-card-grid.tsx",
    "src/context/catalog-context.tsx",
  ];
  for (const file of files) {
    const source = await read(file);
    assert.doesNotMatch(source, /getInitialInventoryAvailability|useInventoryAvailability|api\/inventory\/availability/);
  }
  const context = await read("src/context/catalog-context.tsx");
  assert.doesNotMatch(context, /setInterval|setTimeout/);
  assert.match(context, /pathname\.startsWith\("\/admin"\)/);
  await assert.rejects(fs.access(path.join(process.cwd(), "src/app/api/inventory/availability/route.ts")));
});

test("customer order route validates against static catalog and does not query inventory", async () => {
  const checkout = await read("src/lib/checkout.ts");
  const orderRoute = await read("src/app/api/orders/route.ts");
  assert.match(checkout, /getStaticCatalogProducts/);
  assert.match(checkout, /validateStaticCart/);
  assert.doesNotMatch(checkout, /getCatalogProducts\(/);
  assert.match(orderRoute, /inventoryTrackingEnabled:\s*false/);
  assert.match(orderRoute, /status:\s*"not_required",\s*tracking:\s*"not_tracked"/);
  assert.doesNotMatch(orderRoute, /collection\(["']inventory["']\)/);
});

test("cart validation takes published active variant price from static catalog, ignoring client price", async () => {
  const products = await staticCatalog();
  const product = products.find((entry) => entry.published && entry.storefrontVisible !== false && entry.variants.some((variant) => variant.active !== false && Number.isFinite(variant.price) && variant.price > 0));
  const variant = product.variants.find((entry) => entry.active !== false && Number.isFinite(entry.price) && entry.price > 0);
  const validated = validateStaticCart([{ slug: product.slug, variantId: variant.id, quantity: 2, price: 1, total: 2 }], products);
  assert.equal(validated[0].price, variant.price);
  assert.equal(validated[0].sku, variant.id);
  assert.equal(validated[0].quantity, 2);
  assert.equal(validated[0].price === 1, false);
});

test("static cart validation rejects hidden, inactive, unpriced and unpublished variants", () => {
  const products = [
    { slug: "hidden", brand: "Brand", name: "Hidden", images: ["/a.webp"], published: true, storefrontVisible: false, variants: [{ id: "H", weight: "1", weightGrams: 1, price: 10 }] },
    { slug: "inactive", brand: "Brand", name: "Inactive", images: ["/a.webp"], published: true, variants: [{ id: "I", weight: "1", weightGrams: 1, price: 10, active: false }] },
    { slug: "unpriced", brand: "Brand", name: "Unpriced", images: ["/a.webp"], published: true, variants: [{ id: "U", weight: "1", weightGrams: 1 }] },
    { slug: "draft", brand: "Brand", name: "Draft", images: ["/a.webp"], published: false, variants: [{ id: "D", weight: "1", weightGrams: 1, price: 10 }] },
  ];
  for (const [slug, variantId] of [["hidden", "H"], ["inactive", "I"], ["unpriced", "U"], ["draft", "D"]]) {
    assert.throws(() => validateStaticCart([{ slug, variantId, quantity: 1 }], products));
  }
});
