const availabilityUrl = {
  available: "https://schema.org/InStock",
  out_of_stock: "https://schema.org/OutOfStock",
};

export function productStructuredData(product, availabilityBySku, siteUrl) {
  const variants = product.variants.filter((variant) => variant.active !== false && variant.inStock && variant.price !== undefined);
  const canonicalUrl = new URL(`/product/${product.slug}`, siteUrl).toString();
  const products = variants.map((variant) => ({
    "@type": "Product",
    name: `${product.name} - ${variant.weight}`,
    description: `${product.description} Pack size: ${variant.weight}.`,
    sku: variant.id,
    brand: { "@type": "Brand", name: product.brand },
    image: product.images.map((image) => new URL(image, siteUrl).toString()),
    url: canonicalUrl,
    size: variant.weight,
    offers: {
      "@type": "Offer",
      url: canonicalUrl,
      priceCurrency: "INR",
      price: variant.price,
      ...(availabilityUrl[availabilityBySku[variant.id]] ? { availability: availabilityUrl[availabilityBySku[variant.id]] } : {}),
      itemCondition: "https://schema.org/NewCondition",
      sku: variant.id,
      shippingDetails: {
        "@type": "OfferShippingDetails",
        hasShippingService: { "@id": `${siteUrl}/#shipping-policy` },
      },
    },
  }));
  if (products.length > 1) return {
    "@context": "https://schema.org",
    "@type": "ProductGroup",
    name: product.name,
    description: product.description,
    ...(product.seoKeywords?.length ? { keywords: product.seoKeywords.join(", ") } : {}),
    brand: { "@type": "Brand", name: product.brand },
    image: product.images.map((image) => new URL(image, siteUrl).toString()),
    ...(product.specifications?.length ? { additionalProperty: product.specifications.map(({ label, value }) => ({ "@type": "PropertyValue", name: label, value })) } : {}),
    productGroupID: product.slug,
    variesBy: "https://schema.org/size",
    hasVariant: products,
  };
  if (products.length === 1) return { "@context": "https://schema.org", ...products[0] };
  return null;
}
