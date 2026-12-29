/** Validate shopper supplied SKU and quantity against trusted static catalog data. */
export function validateStaticCart(value, products, isPublished = (product) => product?.published === true) {
  if (!Array.isArray(value) || value.length === 0 || value.length > 50) throw new Error("Your cart is empty or invalid.");
  const result = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") throw new Error("Invalid cart item.");
    const item = raw;
    if (typeof item.slug !== "string" || typeof item.variantId !== "string") throw new Error("Invalid cart item.");
    if (!Number.isInteger(item.quantity) || !item.quantity || item.quantity < 1 || item.quantity > 50) throw new Error("Quantity must be between 1 and 50.");
    let product = products.find((entry) => entry.slug === item.slug);
    let variant = product?.variants.find((entry) => entry.id === item.variantId);
    if (!variant && product?.brand === "Koshi Fresh" && product.legacyRedirectSlug) {
      const canonicalProduct = products.find((entry) => entry.slug === product?.legacyRedirectSlug);
      const canonicalVariant = canonicalProduct?.variants.find((entry) => entry.id === item.variantId);
      if (canonicalProduct && canonicalVariant) {
        product = canonicalProduct;
        variant = canonicalVariant;
      }
    }
    if (!product || !variant) {
      const replacement = product?.legacyRedirectSlug;
      throw new Error(replacement
        ? `This saved cart option is no longer available. Review the current sizes here: /product/${replacement}`
        : "A product option in your cart is no longer available. Remove it and choose a current variant.");
    }
    if (!isPublished(product) || product.storefrontVisible === false || product.catalogStatus === "review" || product.legacyRedirectSlug || variant.active === false) throw new Error("A product in your cart is unavailable.");
    if (!Number.isFinite(variant.price) || variant.price <= 0) throw new Error(`Price is not available for ${product.name} (${variant.weight}).`);
    if (!Number.isFinite(variant.weightGrams) || variant.weightGrams <= 0) throw new Error(`Weight is missing for ${product.name} (${variant.weight}).`);
    result.push({ slug: product.slug, brand: product.brand, variantId: variant.id, name: product.name, weight: variant.weight, weightGrams: variant.weightGrams, price: variant.price, quantity: item.quantity, sku: variant.id, image: product.images[0] });
  }
  return result;
}
