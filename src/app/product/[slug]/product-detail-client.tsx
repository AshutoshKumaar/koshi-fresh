"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/ui/container";
import { PRODUCTS, STOREFRONT_PRODUCTS } from "@/data/products";
import { Price } from "@/features/shop/components/price";
import { Rating } from "@/features/shop/components/rating";
import { VariantSelector } from "@/features/shop/components/variant-selector";
import { QuantitySelector } from "@/features/shop/components/quantity-selector";
import { TrustBadge, DeliveryBadge } from "@/features/shop/components/commerce-badges";
import { ProductCardRecommendation } from "@/features/shop/components/product-card-recommendation";
import { useShop } from "@/context/shop-context";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { ShieldCheck, Heart, ArrowLeft } from "lucide-react";

export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const slug = params?.slug as string;

  const product = PRODUCTS.find((p) => p.slug === slug) || PRODUCTS[0];
  const isMadhur = product.brand === "Madhur Phool Makhana";
  const { addToCart, wishlistCount, setWishlistCount } = useShop();

  const [selectedVariant, setSelectedVariant] = React.useState(product.variants[0]);
  const [selectedImage, setSelectedImage] = React.useState(product.images[0]);
  const [quantity, setQuantity] = React.useState(1);
  const [isWishlisted, setIsWishlisted] = React.useState(false);

  React.useEffect(() => {
    if (product) {
      setSelectedVariant(product.variants[0]);
      setSelectedImage(product.images[0]);
      setQuantity(1);
    }
  }, [product]);

  const handleAddToCart = () => {
    if (!selectedVariant.inStock) return;
    addToCart(product.slug, selectedVariant.id, quantity);
    toast({
      title: "Added to Bag",
      description: `${quantity}x ${product.name} (${selectedVariant.weight}) added to your shopping bag.`,
    });
  };

  const handleBuyNow = () => {
    if (!selectedVariant.inStock) return;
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

  const relatedPool = isMadhur
    ? STOREFRONT_PRODUCTS.filter((p) => p.brand === product.brand && p.slug !== product.slug)
    : STOREFRONT_PRODUCTS.filter((p) => p.slug !== product.slug);
  const relatedProducts = relatedPool.slice(0, 3);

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
              <div className={`relative ${isMadhur ? "aspect-[3/4]" : "aspect-square"} w-full rounded-2xl bg-sand/20 overflow-hidden border border-sand/50 shadow-premium-sm`}>
                <Image
                  src={selectedImage}
                  alt={`${product.name} ${product.images.indexOf(selectedImage) === 0 ? "main product image" : `gallery image ${product.images.indexOf(selectedImage) + 1}`}`}
                  fill
                  sizes="(max-width: 1023px) 100vw, 50vw"
                  className={isMadhur ? "object-contain p-3" : "object-contain p-3 md:object-cover md:p-0"}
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
              </div>

              {product.images.length > 1 && <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Product images">
                {product.images.map((image, index) => <button key={image} type="button" onClick={() => setSelectedImage(image)} aria-label={`Show product image ${index + 1}`} aria-pressed={selectedImage === image} className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border bg-white ${selectedImage === image ? "border-forest ring-2 ring-forest/20" : "border-sand"}`}>
                  <Image src={image} alt={`${product.name} image ${index + 1}`} fill sizes="64px" className="object-contain p-1" />
                </button>)}
              </div>}

              {/* Sourcing Guarantee Card */}
              <div className="p-4 rounded-xl bg-forest/5 border border-forest/15 flex items-start gap-3">
                <ShieldCheck className="h-5 w-5 text-forest shrink-0 mt-0.5" />
                <div className="text-xs font-sans">
                  <span className="font-bold text-forest block mb-0.5">100% Sourcing Authenticity</span>
                  <p className="text-stone/80 font-light leading-relaxed">{product.sourcing}</p>
                </div>
              </div>
            </div>

            {/* Right Column: Details, Price, Actions */}
            <div className="lg:col-span-6 space-y-4 md:space-y-6">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs uppercase tracking-widest font-sans font-bold text-forest">
                    {product.category === "flour" ? "Flour" : product.category === "chocolate" ? "Chocolate" : product.category === "dry-fruits" ? "Dry Fruits" : "Makhana"}
                  </span>
                  {(!isMadhur || product.reviewsCount > 0) && <Rating rating={product.rating} reviewsCount={product.reviewsCount} />}
                </div>
                <h1 className="font-serif text-2xl sm:text-4xl font-bold text-obsidian tracking-tight mb-2">
                  {product.name}
                </h1>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-forest">Brand: {product.brand} <span className="font-normal normal-case tracking-normal text-stone">· Sold by {product.seller}</span></p>
                <p className="text-stone text-sm sm:text-base font-light leading-relaxed">
                  {product.subtitle}
                </p>
              <p className={`inline-flex rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${selectedVariant.inStock ? "bg-emerald-50 text-emerald-700" : "bg-stone-100 text-stone-600"}`}>
                {selectedVariant.inStock ? "In Stock" : "Out of Stock"}
              </p>
              </div>

              {/* Price & Savings */}
              <div className="py-2 border-y border-sand/50 flex items-center justify-between">
                <Price price={selectedVariant.price} originalPrice={selectedVariant.originalPrice} size="lg" />
                {selectedVariant.originalPrice && selectedVariant.originalPrice > selectedVariant.price && (
                  <span className="text-xs font-sans font-bold text-feedback-success bg-feedback-success/10 px-2.5 py-1 rounded-full">
                    Save ₹{selectedVariant.originalPrice - selectedVariant.price}
                  </span>
                )}
              </div>

              {/* Description */}
              <p className="text-xs sm:text-sm text-charcoal/90 font-light leading-relaxed">
                {product.description}
              </p>

              {/* Weight Variant Selector */}
              <div className="space-y-2">
                <VariantSelector
                  variants={product.variants}
                  selectedVariantId={selectedVariant.id}
                  onChange={(id) => setSelectedVariant(product.variants.find((v) => v.id === id) || product.variants[0])}
                />
              </div>

              {/* Quantity Picker & Primary Action Buttons */}
              <div className="space-y-4 pt-2">
                <div className="flex items-center gap-3">
                  <div className="w-32 min-h-11 shrink-0">
                    <QuantitySelector quantity={quantity} onChange={setQuantity} />
                  </div>
                  <button
                    onClick={toggleWishlist}
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest ${
                      isWishlisted
                        ? "border-feedback-error bg-feedback-error/10 text-feedback-error"
                        : "border-sand bg-white hover:bg-sand/30 text-stone"
                    }`}
                    aria-label="Wishlist product"
                  >
                    <Heart className={`h-5 w-5 ${isWishlisted ? "fill-feedback-error" : ""}`} />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2">
                  <Button
                    onClick={handleAddToCart}
                    disabled={!selectedVariant.inStock}
                    variant="outline"
                    size="lg"
                    className="w-full min-w-0 whitespace-normal font-sans font-bold h-12 text-xs sm:text-sm rounded-xl border-forest text-forest hover:bg-forest/5 cursor-pointer"
                  >
                    Add to Shopping Bag
                  </Button>
                  <Button
                    onClick={handleBuyNow}
                    disabled={!selectedVariant.inStock}
                    variant="primary"
                    size="lg"
                    className="w-full min-w-0 whitespace-normal font-sans font-bold h-12 text-xs sm:text-sm rounded-xl bg-forest hover:bg-forest-light text-white shadow-premium-md cursor-pointer"
                  >
                    Buy Now
                  </Button>
                </div>
              </div>

              {/* Commerce Features & Delivery Guarantee */}
              {!isMadhur && <div className="pt-4 border-t border-sand/50 flex flex-wrap gap-2">
                <TrustBadge>NABL Lab Tested</TrustBadge>
                <DeliveryBadge>Free Delivery Across India</DeliveryBadge>
              </div>}
            </div>
          </div>

          {/* Nutritional Breakdown Table */}
          {product.nutritionalInfo && (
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
          {isMadhur && (
            <div className="mt-8 border-t border-sand/60 pt-6">
              <section>
                <h3 className="font-serif text-lg font-bold text-obsidian">Ingredients</h3>
                <p className="mt-2 text-sm text-stone">Foxnut (Makhana)</p>
              </section>
            </div>
          )}
        </div>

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
      <div className="fixed inset-x-0 z-30 border-t border-sand/70 bg-white/95 px-3 py-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur-xl md:hidden bottom-[calc(4.4rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-lg">
          <div className="flex items-center gap-3">
            <div className="min-w-0 shrink-0">
              <p className="text-[10px] text-stone">{selectedVariant.weight}</p>
              <p className="font-serif text-lg font-bold text-forest">₹{selectedVariant.price}</p>
            </div>
            <Button onClick={handleBuyNow} disabled={!selectedVariant.inStock} className="h-12 min-w-0 flex-1 rounded-xl bg-forest text-sm font-bold text-white">Buy Now</Button>
          </div>
</div>
      </div>
    </div>
  );
}
