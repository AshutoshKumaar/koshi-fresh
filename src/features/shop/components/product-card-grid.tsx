"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { Heart, ShoppingBag } from "lucide-react";
import { Product } from "@/types/shop";
import { cn } from "@/utils/cn";
import { Price } from "./price";
import { Rating } from "./rating";
import { toast } from "@/components/ui/toast";
import { useShop } from "@/context/shop-context";
import { useCatalog } from "@/context/catalog-context";
import { useInventoryAvailability } from "@/hooks/use-inventory-availability";

export interface ProductCardGridProps extends React.HTMLAttributes<HTMLDivElement> { product: Product; disabled?: boolean; compact?: boolean; initialAvailability?: Record<string, "available" | "out_of_stock" | "unverified"> }

export function ProductCardGrid({ className, product, disabled = false, compact = false, initialAvailability, ...props }: ProductCardGridProps) {
  const { addToCart, wishlistCount, setWishlistCount } = useShop();
  const { initialAvailability: catalogAvailability } = useCatalog();
  const [selectedOptionId, setSelectedOptionId] = React.useState(product.variants[0]?.id ?? "");
  const [isFavorite, setIsFavorite] = React.useState(false);
  const selectedVariant = product.variants.find((variant) => variant.id === selectedOptionId);
  const isMadhur = product.brand === "Madhur Phool Makhana" && product.storefrontVisible !== false;
  const isKoshiMakhana = product.brand === "Koshi Fresh" && (product.category === "makhana" || product.category === "flour");
  const isKrishnaMakhana = product.brand === "Krishna Phool Makhana" && product.category === "makhana";
  const isMadhubanMakhana = product.brand === "Madhuban Phool Makhana" && product.category === "makhana";
  const isFlourProduct = product.category === "flour";
  const availability = useInventoryAvailability(selectedVariant?.id, product.brand, initialAvailability ?? catalogAvailability);
  const stockConfirmed = availability === "available";
  const discountPercent = selectedVariant?.price !== undefined && selectedVariant.originalPrice ? Math.round(((selectedVariant.originalPrice - selectedVariant.price) / selectedVariant.originalPrice) * 100) : null;

  const handleToggleFavorite = (event: React.MouseEvent) => {
    event.preventDefault(); event.stopPropagation();
    setIsFavorite(!isFavorite);
    setWishlistCount(isFavorite ? Math.max(0, wishlistCount - 1) : wishlistCount + 1);
    toast({ variant: "success", title: isFavorite ? "Removed from Favorites" : "Added to Favorites", description: `${product.name} has been updated in your wishlist.` });
  };
  const handleAddToCart = () => {
    if (!selectedVariant?.inStock || !stockConfirmed || (product.category === "flour" && selectedVariant.price === undefined)) return;
    addToCart(product.slug, selectedVariant.id);
    toast({ variant: "success", title: "Added to Cart", description: `Added 1x ${product.name} (${selectedVariant.weight}).` });
  };

  const packOptions = isKoshiMakhana
    ? [...product.variants].sort((a, b) => a.weightGrams - b.weightGrams)
    : product.variants;

  return <article className={cn("group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-sand/70 bg-white shadow-premium-sm transition-all duration-300 md:rounded-3xl md:hover:-translate-y-1 md:hover:border-forest/30 md:hover:shadow-premium-md", disabled && "pointer-events-none opacity-50", className)} {...props}>
      <div className={cn("relative w-full overflow-hidden bg-ivory/50", isMadhur || isKoshiMakhana || isKrishnaMakhana || isMadhubanMakhana || isFlourProduct ? "aspect-[3/4]" : "aspect-square")}>
      <Link href={`/product/${product.slug}`} className="absolute inset-0" aria-label={`View ${product.name}`}>
        <Image src={product.images[0]} alt={product.imageAlt ?? `${product.name} product image`} fill sizes="(max-width: 767px) 45vw, (max-width: 1279px) 30vw, 280px" className={cn("transition-transform duration-500 group-hover:scale-[1.02]", isMadhur || isKoshiMakhana || isKrishnaMakhana || isMadhubanMakhana || isFlourProduct ? "object-contain p-2" : "object-contain p-2 lg:object-cover lg:p-0 lg:group-hover:scale-105")} />
      </Link>
      <button type="button" onClick={handleAddToCart} disabled={!stockConfirmed || !selectedVariant?.inStock || (isFlourProduct && selectedVariant.price === undefined)} className="absolute bottom-2 left-2 right-2 z-10 flex h-9 items-center justify-center gap-1.5 rounded-xl border border-white/80 bg-white/95 px-2 text-[11px] font-bold text-forest shadow-premium-md backdrop-blur-sm transition-all duration-200 hover:border-forest hover:bg-forest-dark hover:text-white active:scale-95 active:border-gold active:bg-gold active:text-obsidian focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold disabled:cursor-not-allowed disabled:opacity-40 sm:h-10 sm:text-xs md:bottom-3 md:left-3 md:right-3 lg:translate-y-3 lg:opacity-0 lg:group-hover:translate-y-0 lg:group-hover:opacity-100 lg:group-focus-within:translate-y-0 lg:group-focus-within:opacity-100"><ShoppingBag className="h-4 w-4" />{product.catalogStatus === "review" ? "Details Under Review" : isFlourProduct && selectedVariant?.price === undefined ? "Price Details Needed" : availability === "available" ? "Add to Cart" : availability === "out_of_stock" ? "Out of Stock" : "Stock Unconfirmed"}</button>
      <button type="button" onClick={handleToggleFavorite} aria-label={isFavorite ? `Remove ${product.name} from favorites` : `Add ${product.name} to favorites`} aria-pressed={isFavorite} className={cn("absolute right-2 top-2 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/70 bg-white/90 text-obsidian shadow-premium-sm transition-colors hover:text-feedback-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest md:right-3 md:top-3", isFavorite && "fill-red-500 text-red-500")}><Heart className="h-4 w-4" /></button>
      {discountPercent !== null && discountPercent > 0 && <span className="absolute left-2 top-2 rounded-full bg-gold px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-obsidian shadow-premium-sm md:left-3 md:top-3 md:px-2.5 md:text-[10px]">{discountPercent}% OFF</span>}
    </div>
    <div className="flex flex-1 flex-col justify-between gap-2 p-3 md:gap-3 md:p-5">
      <div className="min-w-0"><div className="mb-1 flex items-center justify-between gap-1"><span className="truncate text-[9px] font-bold uppercase tracking-wider text-gold md:text-[10px] md:tracking-widest">{product.category === "flour" ? "Flour" : product.category === "chocolate" ? "Chocolate" : product.category === "dry-fruits" ? "Dry Fruits" : "Makhana"}</span>{product.badges[0] && <span className={cn("shrink-0 rounded-full border border-emerald-200/50 bg-emerald-50 px-2 py-0.5 text-[9px] font-semibold uppercase text-emerald-700", isKoshiMakhana || isKrishnaMakhana || isMadhubanMakhana ? "inline-flex" : "hidden sm:inline-flex")}>{product.badges[0]}</span>}</div>
        <Link href={`/product/${product.slug}`} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"><span className="mb-0.5 block truncate text-[10px] font-semibold text-forest md:text-xs">{product.brand}</span><h3 className={cn("text-sm font-bold leading-5 text-obsidian transition-colors group-hover:text-forest md:text-base", isMadhur ? "min-h-0" : "line-clamp-3 min-h-10")}>{product.name}</h3>{!compact && <p className="mt-0.5 hidden line-clamp-2 text-xs leading-relaxed text-stone sm:block">{product.subtitle}</p>}</Link>
      </div>
      <div>{!compact && product.reviewsCount > 0 && <div className="mb-2 flex items-center gap-1.5 md:mb-3 md:gap-2"><Rating rating={product.rating} reviewsCount={product.reviewsCount} showText={false} /><span className="text-[10px] text-stone">{product.rating.toFixed(1)} ({product.reviewsCount})</span></div>}
        {!compact && <div className="-mx-1 mb-2 flex items-center gap-1 overflow-x-auto px-1 pb-1 md:mx-0 md:mb-3 md:gap-1.5 md:overflow-visible md:px-0">{packOptions.length ? packOptions.map((option) => <button key={option.id} type="button" onClick={() => setSelectedOptionId(option.id)} aria-pressed={selectedOptionId === option.id} aria-label={`${option.weight} · SKU ${option.id}`} title={`SKU: ${option.id}`} className={cn("min-h-9 shrink-0 rounded-lg border px-2 text-[10px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest md:min-h-8 md:px-2.5", selectedOptionId === option.id ? "border-forest bg-forest text-white shadow-premium-sm" : "border-sand bg-sand/20 text-charcoal hover:bg-sand/50")}>{option.weight}</button>) : isFlourProduct ? <span className="text-[11px] font-medium text-stone">Pack sizes awaiting confirmation</span> : null}</div>}
        <div className="flex min-w-0 flex-col items-start gap-1 border-t border-sand/40 pt-2 sm:flex-row sm:items-center sm:justify-between"><div className="w-full min-w-0 overflow-hidden"><Price price={selectedVariant?.price} originalPrice={selectedVariant?.originalPrice} size="sm" className="min-w-0 flex-wrap gap-x-2" /></div><span className={cn(isMadhur || isKoshiMakhana || isKrishnaMakhana || isFlourProduct ? "inline-flex max-w-full shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold uppercase" : "hidden shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold sm:inline-flex", stockConfirmed ? "border-emerald-100 bg-emerald-50 text-emerald-700" : "border-sand bg-sand/40 text-stone")}>{product.catalogStatus === "review" ? "Details Needed" : availability === "available" ? (isKoshiMakhana ? "IN STOCK" : "In Stock") : availability === "out_of_stock" ? "Out of Stock" : "Stock Unconfirmed"}</span></div>
      </div>
    </div>
  </article>;
}
