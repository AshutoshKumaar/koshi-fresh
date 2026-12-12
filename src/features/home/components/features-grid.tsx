import * as React from "react";
import { ShieldCheck, FileText, Award, PackageCheck, Ruler, PhoneCall } from "lucide-react";
import { cn } from "@/utils/cn";

export interface FeatureItem {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  description: string;
  highlightTag: string;
  tagBg: string;
  metric: string;
}

export interface FeaturesGridProps extends React.HTMLAttributes<HTMLDivElement> {
  type?: "differentiators" | "benefits";
}

export function FeaturesGrid({ className, ...props }: FeaturesGridProps) {
  const BUSINESS_DETAILS = [
    { label: "FSSAI License No.", value: "20425351000667", icon: <ShieldCheck className="h-4 w-4 text-emerald-600" /> },
    { label: "GSTIN", value: "10KIXPK8621L1ZK", icon: <FileText className="h-4 w-4 text-gold" /> },
    { label: "Udyam Registration", value: "UDYAM-BR-16-0017639", icon: <Award className="h-4 w-4 text-emerald-600" /> },
    { label: "Customer Support", value: "+91 70796 66741", icon: <PhoneCall className="h-4 w-4 text-gold" /> },
  ];

  const customerInformation: FeatureItem[] = [
    {
      icon: <Ruler className="h-6 w-6 text-emerald-600" />,
      title: "Makhana Grades",
      subtitle: "Compare listed grades",
      description: "Review the grade and size information shown on each makhana product page before choosing a pack.",
      highlightTag: "Per listing",
      tagBg: "bg-emerald-50 text-emerald-700 border-emerald-200",
      metric: "Product details",
    },
    {
      icon: <PackageCheck className="h-6 w-6 text-gold" />,
      title: "Pack Options",
      subtitle: "Check available quantities",
      description: "Pack sizes, prices, and availability can vary by product. Confirm the current option on the product page.",
      highlightTag: "Current options",
      tagBg: "bg-amber-50 text-amber-700 border-amber-200",
      metric: "Before checkout",
    },
    {
      icon: <ShieldCheck className="h-6 w-6 text-emerald-600" />,
      title: "Product Information",
      subtitle: "Read before ordering",
      description: "Check the ingredients, allergen information, net quantity, and other product details shown for the item.",
      highlightTag: "Product-specific",
      tagBg: "bg-sky-50 text-sky-700 border-sky-200",
      metric: "Product listing",
    },
    {
      icon: <PhoneCall className="h-6 w-6 text-gold" />,
      title: "Customer Support",
      subtitle: "Contact the business",
      description: "For product, order, or bulk enquiries, contact RENUKA Enterprises using the phone and email details on our Contact page.",
      highlightTag: "We are reachable",
      tagBg: "bg-purple-50 text-purple-700 border-purple-200",
      metric: "Contact page",
    },
  ];

  return (
    <div className="space-y-8">
      <div className="rounded-3xl p-5 bg-white border border-sand/80 shadow-premium-sm grid grid-cols-2 md:grid-cols-4 gap-4 divide-y md:divide-y-0 md:divide-x divide-sand/50">
        {BUSINESS_DETAILS.map((detail) => (
          <div key={detail.label} className="flex min-w-0 items-center gap-2 px-2 py-1 md:gap-3 md:px-3">
            <div className="h-10 w-10 rounded-xl bg-sand/20 flex items-center justify-center shrink-0 border border-sand/50">
              {detail.icon}
            </div>
            <div className="min-w-0">
              <span className="break-words text-[9px] md:text-[10px] font-sans font-bold uppercase tracking-wide md:tracking-wider text-stone block">
                {detail.label}
              </span>
              <span className="break-words text-[10px] md:text-xs font-sans font-bold text-obsidian block mt-0.5">
                {detail.value}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className={cn("grid gap-6 sm:grid-cols-2 lg:grid-cols-4", className)} {...props}>
        {customerInformation.map((item) => (
          <div key={item.title} className="group relative min-w-0 rounded-2xl p-4 md:rounded-3xl md:p-7 bg-white border border-sand/70 shadow-premium-sm md:hover:shadow-2xl md:hover:border-forest/30 transition-all duration-300 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-4 md:mb-6">
                <div className="h-13 w-13 rounded-2xl bg-sand/30 border border-sand/60 flex items-center justify-center group-hover:scale-110 transition-transform duration-300 shadow-premium-sm">
                  {item.icon}
                </div>
                <span className={`text-[10px] font-sans font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${item.tagBg}`}>
                  {item.highlightTag}
                </span>
              </div>
              <h3 className="break-words font-serif text-base md:text-xl font-bold text-obsidian group-hover:text-forest transition-colors">
                {item.title}
              </h3>
              <span className="text-[11px] font-sans font-semibold text-gold block mt-0.5 mb-3">
                {item.subtitle}
              </span>
              <p className="font-sans text-stone text-xs leading-relaxed font-light">
                {item.description}
              </p>
            </div>
            <div className="pt-4 mt-6 border-t border-sand/40 text-[11px] font-sans text-stone">
              {item.metric}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
