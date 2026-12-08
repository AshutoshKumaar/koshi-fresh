import * as React from "react";
import { PackageCheck, Ruler, Wheat, Truck } from "lucide-react";
import { Container } from "@/components/ui/container";

const TRUST_BADGES = [
  {
    icon: Ruler,
    title: "Suta Grades",
    subtitle: "Compare listed makhana grades",
  },
  {
    icon: PackageCheck,
    title: "Pack Sizes",
    subtitle: "See available sizes per listing",
  },
  {
    icon: Wheat,
    title: "Product Forms",
    subtitle: "Raw, roasted, flour and powder",
  },
  {
    icon: Truck,
    title: "Delivery Options",
    subtitle: "Check service and rates at checkout",
  },
];

export function TrustSection() {
  return (
    <section className="w-full overflow-hidden bg-white border-y border-sand/50 py-5 md:py-10">
      <Container>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 items-center">
          {TRUST_BADGES.map((badge, idx) => {
            const IconComponent = badge.icon;
            return (
              <div
                key={idx}
                className="flex min-w-0 flex-col items-center text-center p-2.5 md:p-4 rounded-2xl bg-sand/10 hover:bg-sand/30 transition-colors duration-300 group border border-transparent hover:border-sand/60"
              >
                <div className="h-12 w-12 rounded-full bg-forest/10 flex items-center justify-center text-forest group-hover:scale-110 transition-transform mb-3">
                  <IconComponent className="h-6 w-6 stroke-[1.75]" />
                </div>
                <h4 className="max-w-full break-words font-serif font-semibold text-obsidian text-xs md:text-sm">
                  {badge.title}
                </h4>
                <span className="max-w-full break-words text-[10px] md:text-[11px] font-sans text-stone font-light block mt-0.5">
                  {badge.subtitle}
                </span>
              </div>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
