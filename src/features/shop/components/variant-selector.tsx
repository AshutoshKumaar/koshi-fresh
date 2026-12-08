import * as React from "react";
import { ProductVariant } from "@/types/shop";
import { cn } from "@/utils/cn";

export interface VariantSelectorProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "onChange"> {
  variants: ProductVariant[];
  selectedVariantId: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  showPrices?: boolean;
}

export function VariantSelector({
  className,
  variants,
  selectedVariantId,
  onChange,
  disabled = false,
  showPrices = false,
  ...props
}: VariantSelectorProps) {
  return (
    <div className={cn("space-y-2 font-sans", className)} {...props}>
      <span className="font-label-premium text-stone text-[10px] block">
        Select Weight Size
      </span>
      <div className="flex flex-wrap gap-2">
        {(() => {
          return variants.map((v) => {
          const isSelected = v.id === selectedVariantId;
          return (
            <button
              key={v.id}
              type="button"
              disabled={disabled}
              aria-pressed={isSelected}
              aria-label={`${v.displayLabel ? `${v.displayLabel}, SKU ${v.id}` : v.weight}${showPrices && v.price !== undefined ? `, ₹${v.price}` : ""}${v.stockStatus === "unknown" ? ", stock status unavailable" : v.inStock ? "" : ", out of stock"}`}
              title={v.displayLabel ? `SKU: ${v.id}` : undefined}
              onClick={() => onChange(v.id)}
              className={cn(
                "min-h-11 px-4 text-xs font-medium rounded-lg border transition-all duration-200 select-none cursor-pointer flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest",
                isSelected
                  ? "bg-forest border-forest text-ivory shadow-premium-sm"
                  : "bg-white border-stone/50 text-obsidian hover:border-forest/60",
                !v.inStock && "opacity-60 border-stone/30 bg-sand/20 text-stone",
              )}
            >
              <span>{v.displayLabel ?? v.weight}</span>
              {showPrices && v.price !== undefined && <span className="text-[10px] font-semibold">₹{v.price}</span>}
              {v.stockStatus === "unknown" ? <span className="text-[9px] font-light text-stone/80">(Unconfirmed)</span> : !v.inStock && <span className="text-[9px] font-light text-stone/80">(Out)</span>}
            </button>
          );
          });
        })()}
      </div>
    </div>
  );
}
