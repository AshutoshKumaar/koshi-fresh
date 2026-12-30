const availabilityUrl = {
  available: "https://schema.org/InStock",
  out_of_stock: "https://schema.org/OutOfStock",
};

function reviewMarkup(reviews) {
  const approved = Array.isArray(reviews)
    ? reviews.filter((review) => Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5 && typeof review.body === "string" && review.body.trim())
    : [];
  if (!approved.length) return {};

  const averageRating = Number((approved.reduce((sum, review) => sum + review.rating, 0) / approved.length).toFixed(2));
  return {
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: averageRating,
      reviewCount: approved.length,
      bestRating: 5,
      worstRating: 1,
    },
    review: approved.slice(0, 10).map((review) => ({
      "@type": "Review",
      reviewRating: {
        "@type": "Rating",
        ratingValue: review.rating,
        bestRating: 5,
        worstRating: 1,
      },
      author: { "@type": "Person", name: review.reviewerName || "Verified customer" },
      ...(review.createdAt ? { datePublished: review.createdAt.slice(0, 10) } : {}),
      ...(review.title ? { name: review.title } : {}),
      reviewBody: review.body,
    })),
  };
}

export function productStructuredData(product, availabilityBySku, siteUrl, reviews = []) {
  const variants = product.variants.filter((variant) => variant.active !== false && Number.isFinite(variant.price) && variant.price > 0 && (availabilityBySku[variant.id] === "available" || availabilityBySku[variant.id] === "out_of_stock"));
  const canonicalUrl = new URL(`/product/${product.slug}`, siteUrl).toString();
  const customerReviewMarkup = reviewMarkup(reviews);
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
      availability: availabilityUrl[availabilityBySku[variant.id]],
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
    ...customerReviewMarkup,
    hasVariant: products,
  };
  if (products.length === 1) return { "@context": "https://schema.org", ...products[0], ...customerReviewMarkup };
  const singleCatalogVariant = product.variants.filter((variant) => variant.active !== false && variant.price !== undefined);
  if (singleCatalogVariant.length === 1) {
    const variant = singleCatalogVariant[0];
    return {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name + " - " + variant.weight,
      description: product.description + " Pack size: " + variant.weight + ".",
      sku: variant.id,
      brand: { "@type": "Brand", name: product.brand },
      image: product.images.map((image) => new URL(image, siteUrl).toString()),
      url: canonicalUrl,
      size: variant.weight,
      ...customerReviewMarkup,
    };
  }  return null;
}
