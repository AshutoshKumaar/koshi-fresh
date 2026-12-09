export function validateProductVariantSet({ images, variants, published }) {
  const ids = variants.map((variant) => variant.id);
  if (new Set(ids).size !== ids.length) throw new Error("Variant SKUs must be unique within a product.");
  if (published && (!images.length || !variants.some((variant) => variant.active !== false && variant.price !== undefined && variant.originalPrice !== undefined))) {
    throw new Error("A product needs at least one image and one active, priced variant with an MRP before publishing.");
  }
  return true;
}
