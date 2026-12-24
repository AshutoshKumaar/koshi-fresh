"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/ui/container";
import { MADHUBAN_LEGAL_DETAILS } from "@/data/products";
import { useCatalog } from "@/context/catalog-context";
import type { Product } from "@/types/shop";
import type { ProductReview } from "@/types/product-review";
import { ProductReviewSection } from "./product-review-section";
import { Price } from "@/features/shop/components/price";
import { Rating } from "@/features/shop/components/rating";
import { VariantSelector } from "@/features/shop/components/variant-selector";
import { QuantitySelector } from "@/features/shop/components/quantity-selector";
import { TrustBadge, DeliveryBadge } from "@/features/shop/components/commerce-badges";
import { ProductCardRecommendation } from "@/features/shop/components/product-card-recommendation";
import { useShop } from "@/context/shop-context";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useInventoryAvailability } from "@/hooks/use-inventory-availability";
import type { InventoryAvailability } from "@/hooks/use-inventory-availability";
import { trackMetaEvent } from "@/lib/meta-pixel";
import { trackOpenAIAdsEvent } from "@/lib/openai-ads-pixel";
import { ShieldCheck, Heart, ArrowLeft } from "lucide-react";

export default function ProductDetailPage({ product: initialProduct, initialAvailability, initialReviews, initialAverageRating, initialReviewCount }: { product: Product; initialAvailability: Record<string, InventoryAvailability>; initialReviews: ProductReview[]; initialAverageRating: number; initialReviewCount: number }) {
  const params = useParams();
  const router = useRouter();
  const slug = params?.slug as string;

  const { products, storefrontProducts } = useCatalog();
  const product = products.find((entry) => entry.slug === slug) ?? initialProduct;
  const isMadhur = product.brand === "Madhur Phool Makhana";
  const isMadhuban = product.brand === "Madhuban Phool Makhana";
  const isKoshiMakhana = product.brand === "Koshi Fresh" && (product.category === "makhana" || product.category === "flour");
  const isKrishnaMakhana = product.brand === "Krishna Phool Makhana" && (product.category === "makhana" || product.category === "flour");
  const isFlourProduct = product.category === "flour";
  const { addToCart, wishlistCount, setWishlistCount } = useShop();

  const [selectedOptionId, setSelectedOptionId] = React.useState(product.variants.find((variant) => variant.active !== false)?.id ?? "");
  const selectedVariant = product.variants.find((variant) => variant.id === selectedOptionId);
  const availability = useInventoryAvailability(selectedVariant?.id, product.brand, initialAvailability);
  const stockConfirmed = availability === "available";
  const [selectedImage, setSelectedImage] = React.useState(product.images[0]);
  const [quantity, setQuantity] = React.useState(1);
  const [isWishlisted, setIsWishlisted] = React.useState(false);
  const purchaseControlsRef = React.useRef<HTMLDivElement>(null);
  const hasSeenPurchaseControls = React.useRef(false);
  const [showMobilePurchaseBar, setShowMobilePurchaseBar] = React.useState(false);

  const trackedViewContentSlug = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (trackedViewContentSlug.current === product.slug) return;
    trackedViewContentSlug.current = product.slug;
    trackMetaEvent("ViewContent", {
      content_ids: [product.slug],
      content_name: product.name,
      content_type: "product",
      ...(selectedVariant?.price !== undefined ? { value: selectedVariant.price, currency: "INR" } : {}),
    });
    trackOpenAIAdsEvent("contents_viewed", { type: "contents", contents: [{ id: product.slug, name: product.name, content_type: "product", quantity: 1 }] });
  }, [product.slug, product.name, selectedVariant?.price]);

  React.useEffect(() => {
    if (product) {
      setSelectedOptionId(product.variants.find((variant) => variant.active !== false)?.id ?? "");
      setSelectedImage(product.images[0]);
      setQuantity(1);
    }
  }, [product]);

  React.useEffect(() => {
    const target = purchaseControlsRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        hasSeenPurchaseControls.current = true;
        setShowMobilePurchaseBar(false);
      } else if (hasSeenPurchaseControls.current) {
        setShowMobilePurchaseBar(true);
      }
    }, { threshold: 0.15 });
    observer.observe(target);
    return () => observer.disconnect();
  }, [product.slug]);

  const handleAddToCart = () => {
    if (!selectedVariant?.inStock || selectedVariant.active === false || !stockConfirmed || (product.category === "flour" && selectedVariant.price === undefined)) return;
    addToCart(product.slug, selectedVariant.id, quantity);
    toast({
      title: "Added to Bag",
      description: `${quantity}x ${product.name} (${selectedVariant.weight}) added to your shopping bag.`,
    });
  };

  const handleBuyNow = () => {
    if (!selectedVariant?.inStock || selectedVariant.active === false || !stockConfirmed || (product.category === "flour" && selectedVariant.price === undefined)) return;
    addToCart(product.slug, selectedVariant.id, quantity);
    router.push("/checkout");
  };

  const toggleWishlist = () => {
    if (isWishlisted) {
      setIsWishlisted(false);
      setWishlistCount(Math.max(0, wishlistCount - 1));
      toast({ title: "Removed from Favorites" });
    } else {
      setIsWishlisted(true);
      setWishlistCount(wishlistCount + 1);
      toast({ title: "Added to Favorites", description: `${product.name} saved.` });
    }
  };

  const relatedPool = isMadhur || isMadhuban
    ? storefrontProducts.filter((p) => p.brand === product.brand && p.slug !== product.slug && (!isFlourProduct || p.category === "flour"))
    : isKoshiMakhana
      ? isFlourProduct
        ? storefrontProducts.filter((p) => p.brand === product.brand && p.category === "flour" && p.slug !== product.slug)
        : storefrontProducts.filter((p) => p.brand === product.brand && p.category === product.category && p.slug !== product.slug)
      : isKrishnaMakhana
        ? storefrontProducts.filter((p) => p.brand === product.brand && p.category === (isFlourProduct ? "flour" : "makhana") && p.slug !== product.slug)
        : storefrontProducts.filter((p) => p.slug !== product.slug);
  const relatedProducts = relatedPool.filter((candidate) => candidate.variants.length > 0).slice(0, 3);
  const brandCollectionSlug: Record<string, string> = {
    "Koshi Fresh": "koshi-fresh",
    "Madhur Phool Makhana": "madhur-phool-makhana",
    "Krishna Phool Makhana": "krishna-phool-makhana",
    "Madhuban Phool Makhana": "madhuban-phool-makhana",
  };
  const brandCollectionHref = brandCollectionSlug[product.brand] ? `/shop/${brandCollectionSlug[product.brand]}` : "/shop";
  const isKoshiPowder = product.slug === "flipkart-kfm-powder-400g";
  const productFaqs = isKoshiPowder
    ? [
        { question: "What is Koshi Fresh Makhana Powder made from?", answer: "The listed ingredients are 100% Makhana (Fox Nuts). No wheat flour or atta is added." },
        { question: "How can I use makhana powder in cooking?", answer: "The product is suitable for mixing into batters, porridges, soups and other homemade food preparations." },
        { question: "Which pack sizes are available?", answer: `Choose from ${product.variants.filter((variant) => variant.active !== false).map((variant) => variant.weight).join(", ") || "the available pack options shown on this page"}. Current price and availability are shown beside each selectable pack size.` },
        { question: "Does this powder contain wheat flour?", answer: "Wheat flour or atta is not added to the listed ingredients. If you have a food allergy, always check the current pack label before use." },
        { question: "How is makhana powder different from the Koshi Fresh atta blend?", answer: "This powder is listed as 100% makhana. The separate Koshi Fresh Makhana Atta Blend contains 70% makhana flour and 30% whole wheat flour." },
      ]
    : isFlourProduct
      ? [
          { question: "What ingredients are listed for this product?", answer: product.ingredients || product.description },
          { question: "Which pack sizes can I choose?", answer: product.variants.filter((variant) => variant.active !== false).map((variant) => variant.weight).join(", ") || "Check the available options shown on this page." },
          { question: "How can I use this product?", answer: product.description },
        ]
      : [
          { question: `What is special about ${product.name}?`, answer: product.description },
          { question: "Which pack sizes are available?", answer: product.variants.map((variant) => variant.weight).join(", ") || "Check the available options shown on this page." },
          { question: "What are the listed ingredients?", answer: product.ingredients || "Please refer to the ingredients printed on the current product pack." },
        ];

  return (
    <div className="pt-16 pb-28 bg-sand/10 min-h-screen md:pt-24 md:pb-20">
      <Container>
        {/* Breadcrumb Navigation */}
        <div className="mb-3 md:mb-6">
          <Link href="/shop" className="inline-flex min-h-11 items-center gap-1.5 text-xs font-sans text-stone hover:text-forest transition-colors">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Shop Catalog
          </Link>
        </div>

        {/* Main Product Layout */}
        <div className="bg-white rounded-2xl md:rounded-3xl border border-sand/60 shadow-premium-md p-3 sm:p-6 lg:p-10 mb-8 md:mb-16">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-14">
            
            {/* Left Column: Product Image & Badges */}
            <div className="lg:col-span-6 space-y-4">
              <div className={`relative ${isMadhur || isMadhuban || isKoshiMakhana || isKrishnaMakhana || isFlourProduct ? "aspect-[3/4]" : "aspect-square"} w-full rounded-2xl bg-sand/20 overflow-hidden border border-sand/50 shadow-premium-sm`}>
                <Image
                  src={selectedImage}
                  alt={product.imageAlts?.[product.images.indexOf(selectedImage)] || (product.images.indexOf(selectedImage) === 0 ? product.imageAlt : undefined) || `${product.name} ${product.images.indexOf(selectedImage) === 0 ? "main product image" : `gallery image ${product.images.indexOf(selectedImage) + 1}`}`}
                  fill
                  sizes="(max-width: 1023px) 100vw, 50vw"
                  className={isMadhur || isMadhuban || isKoshiMakhana || isKrishnaMakhana || isFlourProduct ? "object-contain p-3" : "object-contain p-3 md:object-cover md:p-0"}
                  priority
                />
                {product.badges && product.badges.length > 0 && (
                  <div className="absolute top-4 left-4 flex flex-col gap-1.5 z-10">
                    {product.badges.map((badge) => (
                      <span key={badge} className="px-3 py-1 rounded-full bg-forest/90 text-ivory text-[10px] font-sans font-bold uppercase tracking-wider backdrop-blur-xs shadow-premium-sm">
                        {badge}
                      </span>
                    ))}
                  </div>
                )}
                {isMadhuban && selectedImage === product.images[0] && selectedVariant && <span aria-label={`Net weight ${selectedVariant.weight}`} className="absolute bottom-[12.5%] right-[14.5%] z-10 grid h-[7.5%] w-[16%] place-items-center rounded-[48%] border-2 border-[#70401a] bg-[#f4d78d] px-1 text-center font-serif text-[clamp(9px,1.7vw,18px)] font-bold leading-none text-[#4a2712] shadow-sm">{selectedVariant.weight}</span>}
              </div>

              {product.images.length > 1 && <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Product images">
                {product.images.map((image, index) => <button key={image} type="button" onClick={() => setSelectedImage(image)} aria-label={`Show product image ${index + 1}`} aria-pressed={selectedImage === image} className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border bg-white ${selectedImage === image ? "border-forest ring-2 ring-forest/20" : "border-sand"}`}>
                  <Image src={image} alt={product.imageAlts?.[index] || `${product.name} image ${index + 1}`} fill sizes="64px" className="object-contain p-1" />
                </button>)}
              </div>}

              {/* Sourcing Guarantee Card */}
              {!isKrishnaMakhana && !isMadhuban && product.catalogStatus !== "review" && product.sourcing && <div className="p-4 rounded-xl bg-forest/5 border border-forest/15 flex items-start gap-3">
                <ShieldCheck className="h-5 w-5 text-forest shrink-0 mt-0.5" />
                <div className="text-xs font-sans">
                  <span className="font-bold text-forest block mb-0.5">100% Sourcing Authenticity</span>
                  <p className="text-stone/80 font-light leading-relaxed">{product.sourcing}</p>
                </div>
              </div>}
            </div>

            {/* Right Column: Compact purchase panel */}
            <div className="lg:col-span-6 space-y-3 lg:sticky lg:top-24 lg:self-start">
              <div>
                <span className="mb-1 block text-xs uppercase tracking-widest font-sans font-bold text-forest">
                  {product.category === "flour" ? "Flour" : product.category === "chocolate" ? "Chocolate" : product.category === "dry-fruits" ? "Dry Fruits" : "Makhana"}
                </span>
                <h1 className="font-serif text-2xl sm:text-4xl font-bold text-obsidian tracking-tight mb-1">{product.name}</h1>
                {initialReviewCount > 0 && <div className="mb-2"><Rating rating={initialAverageRating} reviewsCount={initialReviewCount} /></div>}
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-forest">Brand: {product.brand} <span className="font-normal normal-case tracking-normal text-stone">· Sold by {product.seller}</span></p>
              </div>

              <div className="py-2 border-y border-sand/50 flex items-center justify-between">
                {selectedVariant?.price !== undefined ? <Price price={selectedVariant.price} originalPrice={selectedVariant.originalPrice} size="lg" /> : <span className="text-sm font-semibold text-stone">Price unavailable</span>}
                {selectedVariant?.price !== undefined && selectedVariant.originalPrice && selectedVariant.originalPrice > selectedVariant.price && <span className="text-xs font-sans font-bold text-feedback-success bg-feedback-success/10 px-2.5 py-1 rounded-full">Save ₹{selectedVariant.originalPrice - selectedVariant.price}</span>}
              </div>
              <p className="text-stone text-sm font-light leading-relaxed">{product.subtitle}</p>
              <p className={`inline-flex rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${selectedVariant?.inStock ? "bg-emerald-50 text-emerald-700" : "bg-stone-100 text-stone-600"}`}>
                {product.catalogStatus === "review" ? "Listing Under Review" : availability === "loading" ? "Checking availability" : availability === "available" ? (isKoshiMakhana ? "IN STOCK" : "In Stock") : availability === "out_of_stock" ? "Out of Stock" : "Stock Unconfirmed"}
              </p>

              <div ref={purchaseControlsRef} className="space-y-3">
                <VariantSelector variants={product.variants.filter((variant) => variant.active !== false)} selectedVariantId={selectedOptionId} onChange={setSelectedOptionId} showPrices />
                {product.catalogStatus === "review" && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">Pack sizes, SKU, pricing and inventory are awaiting confirmation. This listing cannot be purchased yet.</p>}
                <div className="flex items-center gap-3">
                  <div className="w-32 min-h-11 shrink-0"><QuantitySelector quantity={quantity} onChange={setQuantity} /></div>
                  <button onClick={toggleWishlist} type="button" className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest ${isWishlisted ? "border-feedback-error bg-feedback-error/10 text-feedback-error" : "border-sand bg-white hover:bg-sand/30 text-stone"}`} aria-label="Wishlist product">
                    <Heart className={`h-5 w-5 ${isWishlisted ? "fill-feedback-error" : ""}`} />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button onClick={handleAddToCart} disabled={!stockConfirmed || !selectedVariant?.inStock || selectedVariant?.active === false || (isFlourProduct && selectedVariant.price === undefined)} variant="outline" size="lg" className="w-full min-w-0 whitespace-normal font-sans font-bold h-12 text-xs sm:text-sm rounded-xl border-forest text-forest hover:bg-forest/5 cursor-pointer">
                    {product.catalogStatus === "review" ? "Details Under Review" : isFlourProduct && selectedVariant?.price === undefined ? "Price Details Needed" : availability === "available" ? "Add to Shopping Bag" : availability === "out_of_stock" ? "Out of Stock" : "Stock Unconfirmed"}
                  </Button>
                  <Button onClick={handleBuyNow} disabled={!stockConfirmed || !selectedVariant?.inStock || selectedVariant?.active === false || (isFlourProduct && selectedVariant.price === undefined)} variant="primary" size="lg" className="w-full min-w-0 whitespace-normal font-sans font-bold h-12 text-xs sm:text-sm rounded-xl bg-forest hover:bg-forest-light text-white shadow-premium-md cursor-pointer">
                    {product.catalogStatus === "review" ? "Review Pending" : isFlourProduct && selectedVariant?.price === undefined ? "Price Unavailable" : selectedVariant?.stockStatus === "unknown" ? "Unavailable" : "Buy Now"}
                  </Button>
                </div>
                {!isMadhur && !isMadhuban && !isKrishnaMakhana && <div className="pt-2 border-t border-sand/50 flex flex-wrap gap-2">
                  <TrustBadge>Check product details</TrustBadge>
                  <DeliveryBadge>Shipping options at checkout</DeliveryBadge>
                </div>}
              </div>
              {isMadhuban && selectedVariant && <div className="grid grid-cols-2 gap-3 rounded-xl border border-sand/60 bg-ivory/50 p-3 text-xs">
                <div><span className="block text-stone">Net weight</span><span className="mt-1 block font-semibold text-obsidian">{selectedVariant.weight}</span></div>
                <div><span className="block text-stone">SKU</span><span className="mt-1 block font-semibold text-obsidian">{selectedVariant.id}</span></div>
              </div>}
            </div>
          </div>

          {(product.description || (product.highlights?.length ?? 0) > 0 || (product.specifications?.length ?? 0) > 0) && <section className="mt-8 grid gap-5 border-t border-sand/60 pt-6 lg:grid-cols-2" aria-label="Product details">
            {product.description && <div className="whitespace-pre-line text-sm text-charcoal/90 font-light leading-relaxed">{product.description}</div>}
            {product.highlights && product.highlights.length > 0 && <section aria-label="Product highlights" className="rounded-xl border border-sand/60 bg-ivory/40 p-4">
              <h2 className="font-serif text-lg font-bold text-obsidian">Product highlights</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-stone">{product.highlights.map((highlight) => <li key={highlight}>{highlight}</li>)}</ul>
            </section>}
            {product.specifications && product.specifications.length > 0 && <section aria-label="Product specifications" className="rounded-xl border border-sand/60 p-4">
              <h2 className="font-serif text-lg font-bold text-obsidian">Product specifications</h2>
              <dl className="mt-3 divide-y divide-sand/60 text-sm">{product.specifications.map(({ label, value }) => <div key={label} className="flex justify-between gap-4 py-2"><dt className="text-stone">{label}</dt><dd className="text-right font-medium text-obsidian">{value}</dd></div>)}</dl>
            </section>}
          </section>}
          {/* Nutritional Breakdown Table */}
          {product.nutritionFacts && (
            <section className="mt-12 border-t border-sand/60 pt-8" aria-labelledby="nutrition-heading">
              <h3 id="nutrition-heading" className="font-serif text-xl font-bold text-obsidian">Nutritional information</h3>
              <p className="mt-1 text-xs text-stone">Confirmed values per 100g and per 20g serving.</p>
              <div className="mt-4 overflow-x-auto rounded-xl border border-sand/60">
                <table className="w-full min-w-[420px] text-left text-sm">
                  <thead className="bg-sand/30 text-stone"><tr><th className="px-4 py-3 font-semibold">Nutrient</th><th className="px-4 py-3 font-semibold">Per 100g</th><th className="px-4 py-3 font-semibold">Per 20g</th></tr></thead>
                  <tbody className="divide-y divide-sand/50">{([
                    ["Energy", "energy"], ["Protein", "protein"], ["Carbohydrate", "carbohydrate"], ["Total Sugar", "totalSugar"],
                    ["Added Sugar", "addedSugar"], ["Dietary Fibre", "dietaryFibre"], ["Total Fat", "totalFat"], ["Saturated Fat", "saturatedFat"],
                    ["Trans Fat", "transFat"], ["Cholesterol", "cholesterol"], ["Sodium", "sodium"],
                  ] as const).map(([label, field]) => <tr key={field}><th scope="row" className="px-4 py-2 font-medium text-obsidian">{label}</th><td className="px-4 py-2 text-stone">{product.nutritionFacts?.per100g?.[field]}</td><td className="px-4 py-2 text-stone">{product.nutritionFacts?.per20g?.[field]}</td></tr>)}</tbody>
                </table>
              </div>
            </section>
          )}
          {product.category === "flour" && product.nutritionalInfo && Object.values(product.nutritionalInfo).every((value) => value === "Not provided") && (
            <p className="mt-8 border-t border-sand/60 pt-6 text-sm text-stone">Product-specific nutritional information is not provided.</p>
          )}
          {product.nutritionalInfo && !product.nutritionFacts && !isKrishnaMakhana && !isMadhuban && product.catalogStatus !== "review" && Object.values(product.nutritionalInfo).some((value) => value !== "Not provided") && (
            <div className="mt-12 pt-8 border-t border-sand/60">
              <h3 className="font-serif text-xl font-bold text-obsidian mb-4">
                Nutritional Profile (per 100g)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-4 rounded-2xl bg-sand/20 border border-sand/50 text-center">
                  <span className="text-xs text-stone font-sans block mb-1">Calories</span>
                  <span className="text-base font-sans font-bold text-forest">{product.nutritionalInfo.calories}</span>
                </div>
                <div className="p-4 rounded-2xl bg-sand/20 border border-sand/50 text-center">
                  <span className="text-xs text-stone font-sans block mb-1">Protein</span>
                  <span className="text-base font-sans font-bold text-forest">{product.nutritionalInfo.protein}</span>
                </div>
                <div className="p-4 rounded-2xl bg-sand/20 border border-sand/50 text-center">
                  <span className="text-xs text-stone font-sans block mb-1">Healthy Fat</span>
                  <span className="text-base font-sans font-bold text-forest">{product.nutritionalInfo.fat}</span>
                </div>
                <div className="p-4 rounded-2xl bg-sand/20 border border-sand/50 text-center">
                  <span className="text-xs text-stone font-sans block mb-1">Dietary Fiber</span>
                  <span className="text-base font-sans font-bold text-forest">{product.nutritionalInfo.fiber}</span>
                </div>
              </div>
            </div>
          )}
          {isMadhur && !product.ingredients && (
            <div className="mt-8 border-t border-sand/60 pt-6">
              <section>
                <h3 className="font-serif text-lg font-bold text-obsidian">Ingredients</h3>
                <p className="mt-2 text-sm text-stone">Foxnut (Makhana)</p>
              </section>
            </div>
          )}
          {isMadhuban && (
            <section aria-labelledby="madhuban-legal-details" className="mt-8 border-t border-sand/60 pt-6">
              <h3 id="madhuban-legal-details" className="font-serif text-lg font-bold text-obsidian">Business &amp; food safety information</h3>
              <div className="mt-4 flex flex-col gap-4 rounded-2xl border border-sand/60 bg-ivory/50 p-4 sm:flex-row sm:items-center">
                <Image src="/images/madhuban-phool-makhana/fssai-logo-color.png" alt="Food Safety and Standards Authority of India (FSSAI)" width={180} height={66} className="h-auto w-36 object-contain" />
                <dl className="grid gap-2 text-sm text-stone">
                  <div><dt className="inline font-semibold text-obsidian">Legal business name: </dt><dd className="inline">{MADHUBAN_LEGAL_DETAILS.businessName}</dd></div>
                  <div><dt className="inline font-semibold text-obsidian">FSSAI License No.: </dt><dd className="inline">{MADHUBAN_LEGAL_DETAILS.fssaiLicenseNumber}</dd></div>
                  <div><dt className="inline font-semibold text-obsidian">GSTIN: </dt><dd className="inline">{MADHUBAN_LEGAL_DETAILS.gstin}</dd></div>
                </dl>
              </div>
            </section>
          )}
          {(product.ingredients || product.storageInstructions || product.allergens?.length) && (
            <div className="mt-8 grid gap-5 border-t border-sand/60 pt-6 sm:grid-cols-2">
              {product.ingredients && <section><h3 className="font-serif text-lg font-bold text-obsidian">Ingredients</h3><p className="mt-2 text-sm text-stone">{product.ingredients}</p></section>}
              {product.allergens && product.allergens.length > 0 && <section><h3 className="font-serif text-lg font-bold text-obsidian">Allergen information</h3><p className="mt-2 text-sm font-semibold text-obsidian">Contains: {product.allergens.join(", ")}</p></section>}
              {product.storageInstructions && <section><h3 className="font-serif text-lg font-bold text-obsidian">Storage</h3><p className="mt-2 text-sm text-stone">{product.storageInstructions}</p></section>}
            </div>
          )}
        </div>

        <section className="mt-10 border-t border-sand/60 pt-8" aria-labelledby="product-faq-heading">
          <h2 id="product-faq-heading" className="font-serif text-xl font-bold text-obsidian md:text-2xl">
            Frequently asked questions about {isKoshiPowder ? "Makhana Powder" : product.name}
          </h2>
          <dl className="mt-4 divide-y divide-sand/60 rounded-xl border border-sand/60 bg-white px-4">
            {productFaqs.map((faq) => (
              <div key={faq.question} className="py-4">
                <dt className="font-semibold text-sm text-obsidian">{faq.question}</dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-stone">{faq.answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <nav aria-label="Explore related Koshi Fresh categories" className="mt-8 rounded-xl border border-sand/60 bg-ivory/50 p-4">
          <h2 className="font-serif text-lg font-bold text-obsidian">Explore more products and recipes</h2>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-forest">
            <Link href="/shop/flour" className="underline-offset-4 hover:underline">Makhana Powder & Flour</Link>
            <Link href={brandCollectionHref} className="underline-offset-4 hover:underline">{product.brand} collection</Link>
            <Link href="/shop/makhana" className="underline-offset-4 hover:underline">Shop All Makhana</Link>
            <Link href="/recipes" className="underline-offset-4 hover:underline">Makhana Recipes</Link>
          </div>
        </nav>

        <ProductReviewSection productSlug={product.slug} initialReviews={initialReviews} initialAverageRating={initialAverageRating} initialReviewCount={initialReviewCount} />

        {/* Recommended Products */}
        <div>
          <h2 className="font-serif text-xl md:text-2xl font-bold text-obsidian mb-4 md:mb-6">
            You Might Also Enjoy
          </h2>
          <div className="space-y-4">
            {relatedProducts.map((relProduct) => (
              <ProductCardRecommendation key={relProduct.slug} product={relProduct} />
            ))}
          </div>
        </div>
      </Container>
      {showMobilePurchaseBar && <div className="fixed inset-x-0 z-30 border-t border-sand/70 bg-white/95 px-3 py-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur-xl md:hidden bottom-[calc(4.4rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-lg">
          <div className="flex items-center gap-3">
            <div className="min-w-0 shrink-0">
              <p className="text-[10px] text-stone">{selectedVariant?.weight ?? ""}</p>
              <p className="font-serif text-sm font-bold text-forest">{selectedVariant?.price !== undefined ? `₹${selectedVariant.price}` : "Price unavailable"}</p>
            </div>
              <Button onClick={handleBuyNow} disabled={!stockConfirmed || !selectedVariant?.inStock || selectedVariant?.active === false || (isFlourProduct && selectedVariant.price === undefined)} className="h-12 min-w-0 flex-1 rounded-xl bg-forest text-sm font-bold text-white">{product.catalogStatus === "review" ? "Review Pending" : isFlourProduct && selectedVariant?.price === undefined ? "Price Unavailable" : availability === "available" ? "Buy Now" : "Stock Unconfirmed"}</Button>
          </div>
</div>
      </div>}
    </div>
  );
}
