import { Product } from "@/types/shop";

const FLIPKART_MAKHANA_LISTINGS = [
  { name: "Koshi Fresh 3 Suta Small Handpicked Makhana | Ideal for Roasting & Snacking Fox Nut (1 x 500 g)", sku: "KF-3SUTA-RAW-500G", mrp: 499, price: 200, grams: 500, stock: 5000 },
  { name: "Koshi Fresh Premium Raw Makhana Combo 1kg (500g × 2) Fox Nut (2 x 0.5 kg)", sku: "KOSHI-MAKHANA-500X2-1KG", mrp: 1699, price: 1000, grams: 1000, stock: 1538 },
  { name: "Koshi Fresh Makhana Powder | Fox Nut Powder | Healthy Diet Fox Nut (1 x 400 g)", sku: "KFM-POWDER-400G", mrp: 999, price: 699, grams: 400, stock: 5000 },
  { name: "Koshi Fresh Elite Makhana | Shahi Dana | Organic Fox Nuts | Made for Premium Tastes (1 x 500 g)", sku: "KOSHI-F-MAKHANA-500", mrp: 1099, price: 767, grams: 500, stock: 4997 },
  { name: "Koshi Fresh 3 Suta Small Handpicked Makhana | Ideal for Roasting & Snacking Fox Nut (1 x 200 g)", sku: "KF-3SUTA-RAW-200G", mrp: 299, price: 219, grams: 200, stock: 981 },
  { name: "Koshi Fresh Medium Size Raw Makhana | Fresh Bihar Fox Nuts (1 x 1 kg)", sku: "MAKHANA_MEDIUM_1KG_V1", mrp: 1999, price: 795, grams: 1000, stock: 4759 },
  { name: "Koshi Fresh Raw Makhana Fox Nut (1 x 200 g)", sku: "KOSHI-MAKHANA-RAW-200G", mrp: 699, price: 280, grams: 200, stock: 203 },
  { name: "Koshi Fresh Medium Makhana Raw 2kg Combo Fox Nut (1 x 2 kg)", sku: "MEDIUM-MAKHANA-RAW-2KG", mrp: 3999, price: 1681, grams: 2000, stock: 1097 },
  { name: "Koshi Fresh Medium Size Raw Makhana | Plain Phool Makhana | Vrat Snack (1 kg)", sku: "KF-PURE-4-SUTA", mrp: 1199, price: 751, grams: 1000, stock: 5000 },
  { name: "Koshi Fresh Premium Raw Makhana Fox Nut (1 x 500 g)", sku: "KOSHIMAKHANARAW500", mrp: 1299, price: 500, grams: 500, stock: 481 },
  { name: "Koshi Fresh Raw Makhana 100g Combo Fox Nut (2 x 50 g)", sku: "KF-RAW-100X2", mrp: 599, price: 250, grams: 100, stock: 500 },
  { name: "Koshi Fresh Medium Raw Makhana 250g Fox Nut (1 x 250 g)", sku: "KFM-MEDIUM-250G", mrp: 499, price: 238, grams: 250, stock: 5000 },
  { name: "Koshi Fresh Medium Handpicked Raw Makhana 500g Fox Nut (1 x 500 g)", sku: "MEDIUM_MAKHANA_500G", mrp: 699, price: 420, grams: 500, stock: 5000 },
  { name: "Koshi Fresh Raw Makhana Fox Nuts (2 x 200 g) Pack of 2", sku: "KF-RAW-200X2", mrp: 899, price: 534, grams: 400, stock: 100 },
  { name: "Koshi Fresh Premium Raw Makhana 100g Fox Nut (1 x 100 g)", sku: "KOSHI-MAKHANA-100G", mrp: 399, price: 145, grams: 100, stock: 492 },
  { name: "Koshi Fresh Puffed Fox Nut (1 x 250 g)", sku: "MAKHANA001", mrp: 899, price: 295, grams: 250, stock: 4900 },
  { name: "Koshi Fresh Premium Big Size Makhana | Jumbo Fox Nuts | Bihar Special (1 x 1 kg)", sku: "KOSHI_PREMIUM_MAKHANA_1KG_BIG", mrp: 2999, price: 1000, grams: 1000, stock: 4886 },
  { name: "Koshi Fresh Premium Raw Makhana Combo 500g (250g × 2) Fox Nut", sku: "MAKHANA-250G-COMBO", mrp: 899, price: 587, grams: 500, stock: 389 },
  { name: "Koshi Fresh Premium Pure 6 Suta Jumbo Raw Makhana (1 x 1 kg)", sku: "KF-6SUTA-RAW-1KG", mrp: 2399, price: 1749, grams: 1000, stock: 5000 },
  { name: "Koshi Fresh Premium Makhana Raw 2kg Combo Fox Nut (1 x 2 kg)", sku: "PREMIUM-MAKHANA-RAW-2KG", mrp: 5999, price: 2083, grams: 2000, stock: 197 },
  { name: "Koshi Fresh Raw Makhana 50g Fox Nut (1 x 50 g)", sku: "KOSHI-MAKHANA-RAW-50G", mrp: 299, price: 142, grams: 50, stock: 288 },
  { name: "Koshi Fresh Puffed Fox Nut (250 g)", sku: "MAKHANA001SH", mrp: 899, price: 286, grams: 250, stock: 660 },
  { name: "Koshi Fresh Elite Makhana | Shahi Dana | Organic Fox Nuts | Made for Premium Tastes (1 x 1 kg)", sku: "KOSHI-F-MAKHANA-1000G", mrp: 2100, price: 1463, grams: 1000, stock: 1000 },
] as const;

const KOSHI_GRADE_GROUPS = [
  {
    slug: "koshi-fresh-small-makhana-3-suta",
    label: "3 Suta",
    name: "Koshi Fresh Small Makhana – 3 Suta",
    description: "Small-grade raw Koshi Fresh makhana, sold as a single ingredient. The source listings identify this as 3 Suta.",
    imageGrade: "3-suta",
    skus: ["KF-3SUTA-RAW-200G", "KF-3SUTA-RAW-500G"],
    packVariants: [
      { weightGrams: 250, sku: "KF-3SUTA-RAW-250G" },
      { weightGrams: 500, sku: "KF-3SUTA-RAW-500G" },
      { weightGrams: 750, sku: "KF-3SUTA-RAW-750G" },
      { weightGrams: 1000, sku: "KF-3SUTA-RAW-1KG" },
    ],
  },
  {
    slug: "koshi-fresh-medium-makhana-4-suta",
    label: "4 Suta",
    name: "Koshi Fresh Medium Makhana – 4 Suta",
    description: "Medium-grade raw Koshi Fresh makhana. The catalog includes medium-size listings and a source SKU explicitly marked 4 Suta.",
    imageGrade: "4-suta",
    skus: ["KFM-MEDIUM-250G", "MEDIUM_MAKHANA_500G", "MAKHANA_MEDIUM_1KG_V1", "KF-PURE-4-SUTA", "MEDIUM-MAKHANA-RAW-2KG"],
    packVariants: [
      { weightGrams: 250, sku: "KFM-MEDIUM-250G" },
      { weightGrams: 500, sku: "MEDIUM_MAKHANA_500G" },
      { weightGrams: 750, sku: "KF-4SUTA-RAW-750G" },
      { weightGrams: 1000, sku: "KF-PURE-4-SUTA" },
    ],
  },
  {
    slug: "koshi-fresh-medium-large-makhana-4-plus-suta",
    label: "4+ Suta",
    name: "Koshi Fresh Medium-Large Makhana – 4+ Suta",
    description: "Medium-large raw Koshi Fresh makhana, with a size presentation between the 4 Suta medium and 5 Suta large grades. Pricing has not yet been supplied for these pack sizes.",
    imageGrade: "4-plus-suta",
    skus: [],
    packVariants: [
      { weightGrams: 250, sku: "KF-4PLUS-SUTA-RAW-250G" },
      { weightGrams: 500, sku: "KF-4PLUS-SUTA-RAW-500G" },
      { weightGrams: 750, sku: "KF-4PLUS-SUTA-RAW-750G" },
      { weightGrams: 1000, sku: "KF-4PLUS-SUTA-RAW-1KG" },
    ],
  },
  {
    slug: "koshi-fresh-5-suta",
    label: "5 Suta",
    name: "Koshi Fresh Large Makhana – 5 Suta",
    description: "Large-grade raw Koshi Fresh makhana. The owner confirms 5,000 units for each pack size. Pack prices have not been supplied.",
    imageGrade: "5-suta",
    skus: [],
    packVariants: [
      { weightGrams: 250, sku: "KF-5SUTA-RAW-250G" },
      { weightGrams: 500, sku: "KF-5SUTA-RAW-500G" },
      { weightGrams: 750, sku: "KF-5SUTA-RAW-750G" },
      { weightGrams: 1000, sku: "KF-5SUTA-RAW-1KG" },
    ],
  },
  {
    slug: "koshi-fresh-5-plus-suta",
    label: "5+ Suta",
    name: "Koshi Fresh Extra Large Makhana – 5+ Suta",
    description: "Extra-large-grade raw Koshi Fresh makhana. The owner confirms 5,000 units for each pack size. Pack prices have not been supplied.",
    imageGrade: "5-plus-suta",
    skus: [],
    packVariants: [
      { weightGrams: 250, sku: "KF-5PLUS-SUTA-RAW-250G" },
      { weightGrams: 500, sku: "KF-5PLUS-SUTA-RAW-500G" },
      { weightGrams: 750, sku: "KF-5PLUS-SUTA-RAW-750G" },
      { weightGrams: 1000, sku: "KF-5PLUS-SUTA-RAW-1KG" },
    ],
  },
  {
    slug: "koshi-fresh-premium-handpicked-makhana-6-suta",
    label: "6 Suta",
    name: "Koshi Fresh Premium Handpicked Makhana – 6 Suta",
    description: "Premium handpicked raw Koshi Fresh makhana. The 6 Suta grade is explicitly stated in the source product listing.",
    imageGrade: "6-suta",
    skus: ["KF-6SUTA-RAW-1KG"],
    packVariants: [
      { weightGrams: 250, sku: "KF-6SUTA-RAW-250G" },
      { weightGrams: 500, sku: "KF-6SUTA-RAW-500G" },
      { weightGrams: 750, sku: "KF-6SUTA-RAW-750G" },
      { weightGrams: 1000, sku: "KF-6SUTA-RAW-1KG" },
    ],
  },
] as const;

const RAW_MAKHANA_NUTRITION = {
  per100g: {
    energy: "350 kcal", protein: "9.7 g", carbohydrate: "77.5 g", totalSugar: "0 g", addedSugar: "0 g",
    dietaryFibre: "7.6 g", totalFat: "0.1 g", saturatedFat: "0 g", transFat: "0 g", cholesterol: "0 mg", sodium: "0 mg",
  },
  per20g: {
    energy: "70 kcal", protein: "1.9 g", carbohydrate: "15.5 g", totalSugar: "0 g", addedSugar: "0 g",
    dietaryFibre: "1.5 g", totalFat: "0 g", saturatedFat: "0 g", transFat: "0 g", cholesterol: "0 mg", sodium: "0 mg",
  },
} as const;

const BRAND_RAW_MAKHANA_PRICES: Record<string, Record<string, Record<number, number>>> = {
  "Madhur Phool Makhana": {
    "3S": { 250: 110, 500: 221, 750: 331, 1000: 441 },
    "4S": { 250: 200, 500: 400, 750: 600, 1000: 800 },
    "4PLUS": { 250: 250, 500: 500, 750: 750, 1000: 1000 },
    "5S": { 250: 273, 500: 545, 750: 818, 1000: 1090 },
    "5PLUS": { 250: 298, 500: 595, 750: 893, 1000: 1190 },
    "6S": { 250: 310, 500: 620, 750: 930, 1000: 1240 },
  },
  "Krishna Phool Makhana": {
    "3S": { 250: 135, 500: 271, 750: 406, 1000: 541 },
    "4S": { 250: 225, 500: 450, 750: 675, 1000: 900 },
    "4PLUS": { 250: 275, 500: 550, 750: 825, 1000: 1100 },
    "5S": { 250: 273, 500: 545, 750: 818, 1000: 1090 },
    "5PLUS": { 250: 323, 500: 645, 750: 968, 1000: 1290 },
    "6S": { 250: 335, 500: 670, 750: 1005, 1000: 1340 },
  },
  "Madhuban Phool Makhana": {
    "3S": { 250: 130, 500: 261, 750: 391, 1000: 521 },
    "4S": { 250: 220, 500: 440, 750: 660, 1000: 880 },
    "4PLUS": { 250: 270, 500: 540, 750: 810, 1000: 1080 },
    "5S": { 250: 298, 500: 595, 750: 893, 1000: 1190 },
    "5PLUS": { 250: 328, 500: 655, 750: 983, 1000: 1310 },
    "6S": { 250: 340, 500: 680, 750: 1020, 1000: 1360 },
  },
};

const MAKHANA_GRADE_SIZE_RANGES: Record<string, string> = {
  "3S": "9\u201311 mm",
  "4S": "12\u201315 mm",
  "4PLUS": "12.7\u201316 mm",
  "5S": "15.8\u201319 mm",
  "5PLUS": "15.8\u201319 mm",
  "6S": "19\u201322 mm",
};
const MAKHANA_GRADE_NAMES: Record<string, string> = {
  "3S": "3 Suta", "4S": "4 Suta", "4PLUS": "4+ Suta", "5S": "5 Suta", "5PLUS": "5+ Suta", "6S": "6 Suta",
};

const recommendedMakhanaMrp = (sellingPrice: number) => Math.ceil((sellingPrice * 1.3) / 10) * 10;

const rawMakhanaGradeContent = (brand: string, grade: string, gradeCode: string): Pick<Product, "subtitle" | "description" | "seoTitle" | "seoDescription" | "seoKeywords" | "imageAlt" | "highlights" | "specifications" | "ingredients" | "nutritionFacts" | "nutritionalInfo"> => {
  const sizeRange = MAKHANA_GRADE_SIZE_RANGES[gradeCode];
  const lowerBrand = brand.replace(" Phool Makhana", "");
  return {
    subtitle: `${brand} in the ${grade} grade, with an approximate size range of ${sizeRange}. Available in 250g, 500g, 750g and 1kg packs.`,
    description: `${brand} in the ${grade} grade is raw Phool Makhana (Fox Nuts) for roasting, snacking, vegetable preparations and traditional Indian recipes. The supplied approximate size range is ${sizeRange}. Choose from 250g, 500g, 750g and 1kg packs.`,
    seoTitle: `${grade} Raw Phool Makhana | ${lowerBrand}`,
    seoDescription: `Shop ${lowerBrand} ${grade} raw Phool Makhana (Fox Nuts), approximately ${sizeRange}. Suitable for roasting, snacking and Indian recipes.`,
    seoKeywords: [`${grade.toLowerCase()} makhana`, `${lowerBrand.toLowerCase()} makhana`, "raw Phool Makhana", "fox nuts", "raw makhana for roasting"],
    imageAlt: `${brand} ${grade} raw Phool Makhana product`,
    highlights: [`${grade} grade`, `Approximate size range: ${sizeRange}`, "Raw Phool Makhana (Fox Nuts)", "Suitable for roasting, snacking, vegetable preparations and Indian recipes", "Available in 250g, 500g, 750g and 1kg packs"],
    specifications: [
      { label: "Grade", value: grade },
      { label: "Approximate size", value: sizeRange },
      { label: "Product type", value: "Raw Phool Makhana (Fox Nuts)" },
      { label: "Available weights", value: "250g, 500g, 750g and 1kg" },
    ],
    ingredients: "100% Makhana (Fox Nuts)",
    nutritionFacts: RAW_MAKHANA_NUTRITION,
    nutritionalInfo: { calories: "350 kcal", protein: "9.7 g", fat: "0.1 g", fiber: "7.6 g" },
  };
};

const KOSHI_ACTIVE_VARIANT_PRICES: Record<string, { price: number; mrp: number }> = {
  "KF-3SUTA-RAW-250G": { price: 100, mrp: 399 },
  "KF-3SUTA-RAW-500G": { price: 200, mrp: 499 },
  "KF-3SUTA-RAW-750G": { price: 300, mrp: 599 },
  "KF-3SUTA-RAW-1KG": { price: 400, mrp: 699 },
  "KFM-MEDIUM-250G": { price: 238, mrp: 499 },
  "MEDIUM_MAKHANA_500G": { price: 420, mrp: 699 },
  "KF-4SUTA-RAW-750G": { price: 525, mrp: 899 },
  "KF-PURE-4-SUTA": { price: 751, mrp: 1199 },
  "KF-4PLUS-SUTA-RAW-250G": { price: 300, mrp: 599 },
  "KF-4PLUS-SUTA-RAW-500G": { price: 600, mrp: 899 },
  "KF-4PLUS-SUTA-RAW-750G": { price: 725, mrp: 1099 },
  "KF-4PLUS-SUTA-RAW-1KG": { price: 1099, mrp: 1299 },
  "KF-5SUTA-RAW-250G": { price: 399, mrp: 599 },
  "KF-5SUTA-RAW-500G": { price: 749, mrp: 1099 },
  "KF-5SUTA-RAW-750G": { price: 1099, mrp: 1599 },
  "KF-5SUTA-RAW-1KG": { price: 1499, mrp: 1999 },
  "KF-5PLUS-SUTA-RAW-250G": { price: 449, mrp: 699 },
  "KF-5PLUS-SUTA-RAW-500G": { price: 849, mrp: 1299 },
  "KF-5PLUS-SUTA-RAW-750G": { price: 1249, mrp: 1799 },
  "KF-5PLUS-SUTA-RAW-1KG": { price: 1599, mrp: 2199 },
  "KF-6SUTA-RAW-250G": { price: 499, mrp: 799 },
  "KF-6SUTA-RAW-500G": { price: 899, mrp: 1499 },
  "KF-6SUTA-RAW-750G": { price: 1349, mrp: 1999 },
  "KF-6SUTA-RAW-1KG": { price: 1749, mrp: 2399 },
};

const KOSHI_RAW_SPECS = (grade: string, size: string) => [
  { label: "Grade", value: grade },
  { label: "Approximate size", value: size },
  { label: "Product type", value: "Raw Makhana (Fox Nuts)" },
  { label: "Quality", value: "Premium Handpicked" },
];

const KOSHI_ACTIVE_PRODUCT_CONTENT: Record<string, Partial<Product>> = {
  "koshi-fresh-small-makhana-3-suta": {
    name: "Koshi Fresh Small Makhana – 3 Suta",
    subtitle: "Premium handpicked raw makhana in the 3 Suta Small grade, approximately 9–11 mm. Available in 250g, 500g, 750g and 1kg packs.",
    description: "Experience the quality of Koshi Fresh Premium Handpicked Raw Makhana (Fox Nuts), carefully selected in the 3 Suta Small Size grade.\n\nOur 3 Suta makhana features a supplied approximate size range of 9–11 mm. Each batch is selected with attention to quality and appearance, making it a versatile choice for everyday cooking, roasting and snacking. Made from 100% raw makhana and packed in premium pouches.\n\nHow to enjoy: roast in a pan with your preferred seasoning; add to vegetable dishes and curries; use in traditional Indian recipes; or enjoy as a roasted everyday snack.\n\nKoshi Fresh – Freshness You Can Trust.",
    seoTitle: "3 Suta Small Makhana (Fox Nuts) | Koshi Fresh",
    seoDescription: "Shop Koshi Fresh 3 Suta Small raw makhana, approximately 9–11 mm. Handpicked fox nuts for roasting, snacking and everyday Indian recipes.",
    seoKeywords: ["3 suta makhana", "small makhana", "raw fox nuts", "handpicked makhana", "Koshi Fresh makhana"],
    imageAlt: "Koshi Fresh 3 Suta Small raw makhana product",
    highlights: ["Premium handpicked quality", "3 Suta Small grade; approximate size 9–11 mm", "100% Raw Makhana (Fox Nuts)", "Suitable for roasting, snacking, vegetable preparations and Indian recipes", "Packed in premium pouches", "Available in 250g, 500g, 750g and 1kg packs"],
    specifications: [...KOSHI_RAW_SPECS("3 Suta Small", "9–11 mm"), { label: "Packaging", value: "Premium pouch" }, { label: "Shelf life", value: "12 months from MFD" }, { label: "Available weights", value: "250g, 500g, 750g and 1kg" }],
    ingredients: "100% Raw Makhana (Fox Nuts)",
    storageInstructions: "Store in a cool and dry place. Keep away from moisture and keep the pouch sealed after opening. Refrigeration is recommended for longer shelf life.",
    nutritionFacts: RAW_MAKHANA_NUTRITION,
    nutritionalInfo: { calories: "350 kcal", protein: "9.7 g", fat: "0.1 g", fiber: "7.6 g" },
  },
  "koshi-fresh-medium-makhana-4-suta": {
    name: "Koshi Fresh Premium Handpicked Medium Makhana – 4 Suta (Raw Fox Nuts)",
    subtitle: "Premium handpicked raw makhana in the 4 Suta Medium grade, approximately 12–15 mm. Available in 250g, 500g, 750g and 1kg packs.",
    description: "Choose Koshi Fresh Premium Handpicked Medium Makhana in the 4 Suta grade, with a supplied approximate size range of 12–15 mm. These raw fox nuts are suitable for roasting, snacking, adding to vegetable preparations and using in traditional Indian recipes. Available in four pack sizes for everyday cooking and serving.",
    seoTitle: "4 Suta Medium Makhana (Raw Fox Nuts) | Koshi Fresh",
    seoDescription: "Koshi Fresh 4 Suta Medium raw makhana, approximately 12–15 mm. Premium handpicked fox nuts for roasting, snacking and Indian recipes.",
    seoKeywords: ["4 suta makhana", "medium makhana", "raw fox nuts", "handpicked makhana", "Koshi Fresh"],
    imageAlt: "Koshi Fresh 4 Suta Medium raw makhana product",
    highlights: ["Premium handpicked quality", "4 Suta Medium grade; approximate size 12–15 mm", "Raw Makhana (Fox Nuts)", "Suitable for roasting, snacking and cooking", "Available in 250g, 500g, 750g and 1kg packs"],
    specifications: [...KOSHI_RAW_SPECS("4 Suta Medium", "12–15 mm"), { label: "Available weights", value: "250g, 500g, 750g and 1kg" }],
    nutritionFacts: RAW_MAKHANA_NUTRITION,
    nutritionalInfo: { calories: "350 kcal", protein: "9.7 g", fat: "0.1 g", fiber: "7.6 g" },
  },
  "koshi-fresh-medium-large-makhana-4-plus-suta": {
    name: "Koshi Fresh Premium Handpicked Mixed Medium-Large Makhana – 4+ Suta (Raw Fox Nuts)",
    subtitle: "Premium handpicked raw makhana in the mixed medium-large 4+ Suta grade, approximately 12.7–16 mm.",
    description: "Explore Koshi Fresh Premium Handpicked Mixed Medium-Large Makhana in the 4+ Suta grade. The supplied approximate size range is 12.7–16 mm. This raw makhana is suitable for roasting, snacking, vegetable preparations and traditional Indian recipes. Available in 250g, 500g, 750g and 1kg packs.",
    seoTitle: "4+ Suta Makhana, Mixed Medium-Large | Koshi Fresh",
    seoDescription: "Koshi Fresh 4+ Suta Mixed Medium-Large raw makhana, approximately 12.7–16 mm. Handpicked fox nuts for roasting, snacking and recipes.",
    seoKeywords: ["4+ suta makhana", "mixed medium large makhana", "raw fox nuts", "handpicked makhana", "Koshi Fresh"],
    imageAlt: "Koshi Fresh 4+ Suta Mixed Medium-Large raw makhana product",
    highlights: ["Premium handpicked quality", "Mixed Medium-Large 4+ Suta grade", "Supplied approximate size range: 12.7–16 mm", "Raw Makhana (Fox Nuts)", "Suitable for roasting, snacking and cooking"],
    specifications: [...KOSHI_RAW_SPECS("4+ Suta, Mixed Medium-Large", "12.7–16 mm"), { label: "Available weights", value: "250g, 500g, 750g and 1kg" }],
    nutritionFacts: RAW_MAKHANA_NUTRITION,
    nutritionalInfo: { calories: "350 kcal", protein: "9.7 g", fat: "0.1 g", fiber: "7.6 g" },
  },
  "koshi-fresh-5-suta": {
    name: "Koshi Fresh Premium Handpicked Large Makhana – 5 Suta",
    subtitle: "Premium handpicked raw makhana in the 5 Suta Large grade, approximately 16–19 mm.",
    description: "Koshi Fresh Premium Handpicked Large Makhana is identified as the 5 Suta grade, with a supplied approximate size range of 16–19 mm. Use these raw fox nuts for roasting and snacking, or add them to vegetable preparations and traditional Indian recipes. Available in 250g, 500g, 750g and 1kg packs.",
    seoTitle: "5 Suta Large Makhana (Raw Fox Nuts) | Koshi Fresh",
    seoDescription: "Shop Koshi Fresh 5 Suta Large raw makhana, approximately 16–19 mm. Handpicked fox nuts for roasting, snacking and Indian cooking.",
    seoKeywords: ["5 suta makhana", "large makhana", "raw fox nuts", "handpicked makhana", "Koshi Fresh"],
    imageAlt: "Koshi Fresh 5 Suta Large raw makhana product",
    highlights: ["Premium handpicked quality", "5 Suta Large grade; approximate size 16–19 mm", "Raw Makhana (Fox Nuts)", "Suitable for roasting, snacking and cooking", "Available in 250g, 500g, 750g and 1kg packs"],
    specifications: [...KOSHI_RAW_SPECS("5 Suta Large", "16–19 mm"), { label: "Available weights", value: "250g, 500g, 750g and 1kg" }],
    nutritionFacts: RAW_MAKHANA_NUTRITION,
    nutritionalInfo: { calories: "350 kcal", protein: "9.7 g", fat: "0.1 g", fiber: "7.6 g" },
  },
  "koshi-fresh-5-plus-suta": {
    name: "Koshi Fresh Premium Handpicked Extra Large Makhana – 5+ Suta",
    subtitle: "Premium handpicked raw makhana in the 5+ Suta grade; supplied approximate size range 15.8–19 mm.",
    description: "Koshi Fresh Premium Handpicked Extra Large Makhana is identified as the 5+ Suta grade. The supplied approximate size range is 15.8–19 mm. The range overlaps with the supplied 5 Suta range, so this description makes no comparative size claim. Use this raw makhana for roasting, snacking, vegetable preparations and traditional Indian recipes. Available in 250g, 500g, 750g and 1kg packs.",
    seoTitle: "5+ Suta Makhana (Raw Fox Nuts) | Koshi Fresh",
    seoDescription: "Koshi Fresh 5+ Suta raw makhana, supplied at approximately 15.8–19 mm. Handpicked fox nuts for roasting, snacking and cooking.",
    seoKeywords: ["5+ suta makhana", "raw makhana", "raw fox nuts", "handpicked makhana", "Koshi Fresh"],
    imageAlt: "Koshi Fresh 5+ Suta raw makhana product",
    highlights: ["Premium handpicked quality", "5+ Suta grade", "Supplied approximate size range: 15.8–19 mm", "Raw Makhana (Fox Nuts)", "Suitable for roasting, snacking and cooking"],
    specifications: [...KOSHI_RAW_SPECS("5+ Suta Extra Large", "15.8–19 mm"), { label: "Available weights", value: "250g, 500g, 750g and 1kg" }],
    nutritionFacts: RAW_MAKHANA_NUTRITION,
    nutritionalInfo: { calories: "350 kcal", protein: "9.7 g", fat: "0.1 g", fiber: "7.6 g" },
  },
  "koshi-fresh-premium-handpicked-makhana-6-suta": {
    name: "Koshi Fresh Premium Handpicked Makhana – 6 Suta",
    subtitle: "Premium handpicked raw makhana in the 6 Suta grade, approximately 19–22 mm.",
    description: "Koshi Fresh Premium Handpicked Makhana is identified as the 6 Suta grade, with a supplied approximate size range of 19–22 mm. These raw fox nuts are suitable for roasting, snacking, vegetable preparations and traditional Indian recipes. Available in 250g, 500g, 750g and 1kg packs.",
    seoTitle: "6 Suta Premium Handpicked Makhana | Koshi Fresh",
    seoDescription: "Shop Koshi Fresh 6 Suta Premium Handpicked raw makhana, approximately 19–22 mm. Fox nuts for roasting, snacking and Indian recipes.",
    seoKeywords: ["6 suta makhana", "premium handpicked makhana", "raw fox nuts", "Koshi Fresh makhana", "makhana for roasting"],
    imageAlt: "Koshi Fresh 6 Suta Premium Handpicked raw makhana product",
    highlights: ["Premium handpicked quality", "6 Suta grade; approximate size 19–22 mm", "Raw Makhana (Fox Nuts)", "Suitable for roasting, snacking and cooking", "Available in 250g, 500g, 750g and 1kg packs"],
    specifications: [...KOSHI_RAW_SPECS("6 Suta", "19–22 mm"), { label: "Available weights", value: "250g, 500g, 750g and 1kg" }],
    nutritionFacts: RAW_MAKHANA_NUTRITION,
    nutritionalInfo: { calories: "350 kcal", protein: "9.7 g", fat: "0.1 g", fiber: "7.6 g" },
  },
  "flipkart-kfm-powder-400g": {
    name: "Koshi Fresh Pure Makhana Powder",
    subtitle: "Pure makhana powder made from 100% makhana, with no wheat flour or atta added. Available in 400g, 800g and 1kg packs.",
    description: "Koshi Fresh Pure Makhana Powder is made from 100% Makhana (Fox Nuts); no wheat flour or atta is added. Its fine powder format is convenient to measure and mix into batters, porridges, soups and other homemade food preparations. Choose a 400g, 800g or 1kg pack according to your kitchen needs. Product-specific nutrition values are not published because verified powder-label data is unavailable.",
    seoTitle: "Makhana Powder (Fox Nut Powder), 100% Pure | Koshi Fresh",
    seoDescription: "Buy Koshi Fresh Makhana Powder made from 100% makhana, with no wheat flour or atta added. Choose 400g, 800g or 1kg packs for home recipes.",
    seoKeywords: ["makhana powder", "fox nut powder", "100% makhana powder", "pure phool makhana powder", "makhana powder for cooking", "Koshi Fresh Makhana Powder"],
    imageAlt: "Koshi Fresh Pure Makhana Powder product",
    highlights: ["100% Pure Makhana", "No wheat flour or atta added", "Suitable for batters, porridges, soups and homemade recipes", "Available in 400g, 800g and 1kg packs"],
    specifications: [{ label: "Product type", value: "Makhana Powder" }, { label: "Composition", value: "100% Makhana" }, { label: "Wheat flour or atta", value: "Not added" }, { label: "Available weights", value: "400g, 800g and 1kg" }],
    ingredients: "100% Makhana (Fox Nuts)",
    nutritionalInfo: { calories: "Not provided", protein: "Not provided", fat: "Not provided", fiber: "Not provided" },
    variants: [
      { id: "KFM-POWDER-400G", weight: "400g", weightGrams: 400, price: 699, originalPrice: 999, inStock: true },
      { id: "KFM-POWDER-800G", weight: "800g", weightGrams: 800, price: 1299, originalPrice: 1799, inStock: true },
      { id: "KFM-POWDER-1KG", weight: "1kg", weightGrams: 1000, price: 1599, originalPrice: 2199, inStock: true },
    ],
  },
  "koshi-fresh-makhana-flour": {
    catalogStatus: undefined,
    name: "Koshi Fresh Makhana Atta Blend – 70% Makhana",
    subtitle: "A flour blend of 70% Makhana Flour and 30% Whole Wheat Flour (Atta), for everyday cooking and homemade recipes.",
    description: "Koshi Fresh Makhana Atta Blend combines 70% Makhana Flour with 30% Whole Wheat Flour (Atta). Use this blended flour for rotis, parathas and other homemade recipes. This product contains wheat and is not gluten-free.",
    seoTitle: "Makhana Atta Blend, 70% Makhana | Koshi Fresh",
    seoDescription: "Koshi Fresh Makhana Atta Blend combines 70% Makhana Flour and 30% Whole Wheat Flour (Atta), for rotis, parathas and homemade recipes.",
    seoKeywords: ["makhana atta blend", "70% makhana flour", "makhana wheat flour blend", "makhana atta for roti", "Koshi Fresh atta blend"],
    imageAlt: "Koshi Fresh Makhana Atta Blend product",
    badges: ["70% Makhana Flour"],
    highlights: ["70% Makhana Flour and 30% Whole Wheat Flour (Atta)", "Suitable for rotis, parathas and other homemade recipes", "Contains wheat"],
    specifications: [{ label: "Product type", value: "Blended flour" }, { label: "Makhana Flour", value: "70%" }, { label: "Whole Wheat Flour (Atta)", value: "30%" }, { label: "Allergen", value: "Wheat" }, { label: "Available weights", value: "250g, 500g and 1kg" }],
    ingredients: "Makhana Flour (70%), Whole Wheat Flour (Atta) (30%)",
    allergens: ["Wheat"],
    nutritionalInfo: { calories: "Not provided", protein: "Not provided", fat: "Not provided", fiber: "Not provided" },
    variants: [
      { id: "KF-MAKHANA-ATTA-250G", weight: "250g", weightGrams: 250, price: 349, originalPrice: 499, inStock: true },
      { id: "KF-MAKHANA-ATTA-500G", weight: "500g", weightGrams: 500, price: 649, originalPrice: 899, inStock: true },
      { id: "KF-MAKHANA-ATTA-1KG", weight: "1kg", weightGrams: 1000, price: 1099, originalPrice: 1499, inStock: true },
    ],
  },
};

export const KOSHI_FRESH_COLLECTION_SLUGS = [
  ...KOSHI_GRADE_GROUPS.map((group) => group.slug),
  "koshi-fresh-makhana-flour",
  "flipkart-kfm-powder-400g",
] as const;

const GRADE_GROUP_BY_SKU = new Map<string, (typeof KOSHI_GRADE_GROUPS)[number]>(
  KOSHI_GRADE_GROUPS.flatMap((group) => group.skus.map((sku) => [sku, group] as const)),
);

const LISTING_IMAGES: Record<string, string> = {
  "KF-3SUTA-RAW-500G": "/product-makhana-small.webp",
  "KF-3SUTA-RAW-200G": "/product-makhana-small.webp",
  "KOSHI-MAKHANA-500X2-1KG": "/product-makhana-combo.webp",
  "KFM-POWDER-400G": "/product-makhana-powder.webp",
  "KOSHI-F-MAKHANA-500": "/product-makhana-jumbo.webp",
  "MAKHANA_MEDIUM_1KG_V1": "/product-makhana-medium.webp",
  "KOSHI-MAKHANA-RAW-200G": "/product-makhana-raw.webp",
  "MEDIUM-MAKHANA-RAW-2KG": "/product-makhana-medium.webp",
  "KF-PURE-4-SUTA": "/product-makhana-medium.webp",
  KOSHIMAKHANARAW500: "/product-makhana-raw.webp",
  "KF-RAW-100X2": "/product-makhana-combo.webp",
  "KFM-MEDIUM-250G": "/product-makhana-medium.webp",
  MEDIUM_MAKHANA_500G: "/product-makhana-medium.webp",
  "KF-RAW-200X2": "/product-makhana-combo.webp",
  "KOSHI-MAKHANA-100G": "/product-makhana-raw.webp",
  MAKHANA001: "/product-makhana-raw.webp",
  KOSHI_PREMIUM_MAKHANA_1KG_BIG: "/product-makhana-jumbo.webp",
  "MAKHANA-250G-COMBO": "/product-makhana-combo.webp",
  "KF-6SUTA-RAW-1KG": "/product-makhana-jumbo.webp",
  "PREMIUM-MAKHANA-RAW-2KG": "/product-makhana-combo.webp",
  "KOSHI-MAKHANA-RAW-50G": "/product-makhana-raw.webp",
  MAKHANA001SH: "/product-makhana-raw.webp",
  "KOSHI-F-MAKHANA-1000G": "/product-makhana-jumbo.webp",
};

const importedListings: Product[] = FLIPKART_MAKHANA_LISTINGS.map((listing) => {
  const gradeGroup = GRADE_GROUP_BY_SKU.get(listing.sku);
  const isUngradedMakhana = listing.sku !== "KFM-POWDER-400G" && !gradeGroup;
  const packLabel = listing.grams >= 1000 ? `${listing.grams / 1000} kg` : `${listing.grams} g`;
  const sourceName = listing.name.toLowerCase();
  const makhanaDescriptor = sourceName.includes("puffed")
    ? "Puffed Makhana"
    : sourceName.includes("elite")
      ? "Elite Makhana"
      : sourceName.includes("big size")
        ? "Premium Big Size Makhana"
        : sourceName.includes("premium")
          ? "Premium Raw Makhana"
          : "Raw Makhana";
  const isCombo = sourceName.includes("combo") || sourceName.includes("pack of 2");
  const displayName = isUngradedMakhana
    ? `Koshi Fresh ${makhanaDescriptor}${isCombo ? " Combo" : ""} · ${packLabel} · Grade to confirm`
    : listing.name;
  return {
  slug: `flipkart-${listing.sku.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`,
  storefrontVisible: !gradeGroup,
  legacyRedirectSlug: gradeGroup?.slug,
  gradeReview: isUngradedMakhana,
  name: listing.sku === "KFM-POWDER-400G" ? "Koshi Fresh Makhana Powder" : displayName,
  subtitle: `${isUngradedMakhana ? "Suta grade not specified in source listing · " : ""}Seller SKU: ${listing.sku}`,
  brand: "Koshi Fresh",
  seller: "Renuka Enterprises",
  category: listing.sku === "KFM-POWDER-400G" ? "flour" : "makhana",
  description: listing.name,
  ...(listing.sku === "KFM-MEDIUM-250G" ? {
    ingredients: "Makhana (Fox Nut)",
    storageInstructions: "Store in a cool, dry and hygienic place. Keep the pouch zipped after use.",
  } : {}),
  nutritionalInfo: listing.sku === "KFM-MEDIUM-250G"
    ? { calories: "347 kcal", protein: "9.7 g", fat: "0.7 g", fiber: "7.6 g" }
    : { calories: "Not provided", protein: "Not provided", fat: "Not provided", fiber: "Not provided" },
  sourcing: "Manufacturer: RENUKA Enterprises, Katihar, Bihar, India.",
  images: listing.sku === "KFM-POWDER-400G"
    ? ["main", "texture", "bowl", "benefits", "lifestyle", "usage"].map((image) => `/images/flour-powder/koshi-fresh/powder/${image}.webp`)
    : listing.sku === "KFM-MEDIUM-250G"
    ? ["/images/koshi-fresh/raw-makhana/medium-250g/main.webp", "/images/koshi-fresh/raw-makhana/medium-250g/packaging-back.webp"]
    : [LISTING_IMAGES[listing.sku] ?? "/product-makhana-raw.webp"],
  rating: 0,
  reviewsCount: 0,
  badges: isUngradedMakhana ? ["Grade to confirm"] : [],
  variants: listing.sku === "KFM-POWDER-400G"
    ? [
      { id: listing.sku, weight: "400g", weightGrams: 400, price: listing.price, originalPrice: listing.mrp, inStock: true },
      { id: "KFM-POWDER-800G", weight: "800g", weightGrams: 800, price: 1299, originalPrice: 1799, inStock: false, stockStatus: "unknown" },
      { id: "KFM-POWDER-1KG", weight: "1kg", weightGrams: 1000, price: 1599, originalPrice: 2199, inStock: false, stockStatus: "unknown" },
    ]
    : [{ id: listing.sku, weight: `${listing.grams}g`, weightGrams: listing.grams, price: listing.price, originalPrice: listing.mrp, inStock: listing.stock > 0 }],
  ...(listing.sku === "KFM-POWDER-400G" ? KOSHI_ACTIVE_PRODUCT_CONTENT["flipkart-kfm-powder-400g"] : {}),
  };
});

const koshiGradeGallery = (grade: string) =>
  ["main", "texture", "bowl", "benefits", "lifestyle", "comparison"].map(
    (image) => `/images/koshi-fresh/${grade}/${image}.webp`,
  );

const koshiGradeProducts: Product[] = KOSHI_GRADE_GROUPS.map((group) => {
  const sourceVariantBySku = new Map(
    importedListings.flatMap((product) => product.variants.map((variant) => [variant.id, variant] as const)),
  );
  const variants = group.packVariants.map(({ weightGrams, sku }) => {
    const source = sourceVariantBySku.get(sku);
    const activePrice = KOSHI_ACTIVE_VARIANT_PRICES[sku];
    return {
      id: sku,
      weight: weightGrams === 1000 ? "1kg" : `${weightGrams}g`,
      weightGrams,
      ...(activePrice ? { price: activePrice.price, originalPrice: activePrice.mrp } : source?.price !== undefined ? { price: source.price, originalPrice: source.originalPrice } : {}),
      inStock: true,
    };
  });
  const referenceVariant = variants.find((variant) => variant.id === "KFM-MEDIUM-250G");
  const isFourSuta = group.imageGrade === "4-suta";
  return {
    slug: group.slug,
    name: group.name,
    subtitle: `Available pack sizes: ${variants.map((variant) => variant.weight).join(", ")}`,
    brand: "Koshi Fresh",
    seller: "Renuka Enterprises",
    category: "makhana",
    description: group.description,
    ...(referenceVariant && isFourSuta ? {
      ingredients: "Makhana (Fox Nut)",
      storageInstructions: "Store in a cool, dry and hygienic place. Keep the pouch zipped after use.",
    } : {}),
    nutritionalInfo: referenceVariant && isFourSuta
      ? { calories: "347 kcal", protein: "9.7 g", fat: "0.7 g", fiber: "7.6 g" }
      : { calories: "Not provided", protein: "Not provided", fat: "Not provided", fiber: "Not provided" },
    sourcing: "Manufacturer: RENUKA Enterprises, Katihar, Bihar, India.",
    images: koshiGradeGallery(group.imageGrade),
    rating: 0,
    reviewsCount: 0,
    badges: [group.label],
    variants,
    ...KOSHI_ACTIVE_PRODUCT_CONTENT[group.slug],
  };
});

const KRISHNA_GRADE_GROUPS = [
  { grade: "3 Suta", code: "3S", size: "Small Size", slug: "krishna-phool-makhana-3-suta", description: "Raw Krishna Phool Makhana in the 3 Suta small-size grade." },
  { grade: "4 Suta", code: "4S", size: "Medium Size", slug: "krishna-phool-makhana-4-suta", description: "Raw Krishna Phool Makhana in the 4 Suta medium-size grade." },
  { grade: "4+ Suta", code: "4PLUS", size: "Medium-Large Size", slug: "krishna-phool-makhana-4-plus-suta", description: "Raw Krishna Phool Makhana in the 4+ Suta medium-large-size grade." },
  { grade: "5 Suta", code: "5S", size: "Large Size", slug: "krishna-phool-makhana-5-suta", description: "Raw Krishna Phool Makhana in the 5 Suta large-size grade." },
  { grade: "5+ Suta", code: "5PLUS", size: "Extra Large Size", slug: "krishna-phool-makhana-5-plus-suta", description: "Raw Krishna Phool Makhana in the 5+ Suta extra-large-size grade." },
  { grade: "6 Suta", code: "6S", size: "Premium Handpicked", slug: "krishna-phool-makhana-6-suta", description: "Raw Krishna Phool Makhana in the 6 Suta premium handpicked grade." },
] as const;

const krishnaGradeProducts: Product[] = KRISHNA_GRADE_GROUPS.map((group) => ({
  slug: group.slug,
  name: group.code === "5PLUS" ? "Krishna Phool Makhana – 5+ Suta" : `Krishna Phool Makhana – ${group.grade} (${group.size})`,
  brand: "Krishna Phool Makhana",
  seller: "Renuka Enterprises",
  category: "makhana",
  sourcing: "Product origin and sourcing details were not present in the existing catalog.",
  images: ["main", "texture", "bowl", "benefits", "lifestyle", "comparison"].map((image) => `/images/krishna-phool-makhana/${group.code === "4PLUS" ? "4-plus-suta" : group.code === "5PLUS" ? "5-plus-suta" : `${group.code.slice(0, 1)}-suta`}/${image}.webp`),
  rating: 0,
  reviewsCount: 0,
  badges: group.code === "5PLUS" ? [group.grade] : [group.grade, group.size],
  variants: [250, 500, 750, 1000].map((weightGrams) => {
    const pack = weightGrams === 1000 ? "1KG" : `${weightGrams}G`;
    const sku = `KPM-${group.code}-RAW-${pack}`;
    const price = BRAND_RAW_MAKHANA_PRICES["Krishna Phool Makhana"][group.code][weightGrams];
    return {
      id: sku,
      weight: weightGrams === 1000 ? "1kg" : `${weightGrams}g`,
      weightGrams,
      price,
      originalPrice: recommendedMakhanaMrp(price),
      inStock: true,
    };
  }),
  ...rawMakhanaGradeContent("Krishna Phool Makhana", MAKHANA_GRADE_NAMES[group.code], group.code),
}));

const flourPowderPendingConfigs = [
  { slug: "madhur-phool-makhana-flour", brand: "Madhur Phool Makhana", brandCode: "madhur-phool-makhana", brandLabel: "Madhur", kind: "flour", prices: [290, 570, 1130], mrps: [380, 750, 1470], prefix: "MAD-FLOUR" },
  { slug: "madhur-phool-makhana-powder", brand: "Madhur Phool Makhana", brandCode: "madhur-phool-makhana", brandLabel: "Madhur", kind: "powder", prices: [650, 1300, 1630], mrps: [850, 1690, 2120], prefix: "MAD-POWDER" },
  { slug: "krishna-phool-makhana-flour", brand: "Krishna Phool Makhana", brandCode: "krishna-phool-makhana", brandLabel: "Krishna", kind: "flour", prices: [300, 590, 1170], mrps: [390, 770, 1530], prefix: "KPM-FLOUR" },
  { slug: "krishna-phool-makhana-powder", brand: "Krishna Phool Makhana", brandCode: "krishna-phool-makhana", brandLabel: "Krishna", kind: "powder", prices: [670, 1330, 1670], mrps: [880, 1730, 2180], prefix: "KPM-POWDER" },
  { slug: "madhuban-phool-makhana-flour", brand: "Madhuban Phool Makhana", brandCode: "madhuban-phool-makhana", brandLabel: "Madhuban", kind: "flour", prices: [300, 590, 1180], mrps: [390, 770, 1540], prefix: "MBPM-FLOUR" },
  { slug: "madhuban-phool-makhana-powder", brand: "Madhuban Phool Makhana", brandCode: "madhuban-phool-makhana", brandLabel: "Madhuban", kind: "powder", prices: [670, 1340, 1680], mrps: [880, 1750, 2190], prefix: "MBPM-POWDER" },
] as const;

const additionalFlourPowderProducts: Product[] = [
  { slug: "koshi-fresh-makhana-flour", brand: "Koshi Fresh", brandCode: "koshi-fresh", brandLabel: "Koshi Fresh", kind: "flour", prices: [] as number[], mrps: [] as number[], prefix: "" },
  ...flourPowderPendingConfigs,
].map(({ slug, brand, brandCode, brandLabel, kind, prices, mrps, prefix }) => {
  const type = kind;
  const isPendingBrand = brand !== "Koshi Fresh";
  const isFlour = type === "flour";
  const weights = isFlour ? [250, 500, 1000] : [400, 800, 1000];
  const availableWeights = weights.map((grams) => grams === 1000 ? "1kg" : `${grams}g`).join(", ");
  const composition = isFlour ? "70% Makhana Flour and 30% Whole Wheat Flour (Atta)" : "100% Makhana (Fox Nuts), with no wheat added";
  const productName = isFlour ? `${brandLabel} Makhana Flour Blend – 70% Makhana` : `${brandLabel} Pure Makhana Powder`;
  const ingredients = isFlour ? "Makhana Flour (70%), Whole Wheat Flour (Atta) (30%)" : "100% Makhana (Fox Nuts)";
  const variants = isPendingBrand ? weights.map((weightGrams, index) => {
    const weight = weightGrams === 1000 ? "1kg" : `${weightGrams}g`;
    const pack = weightGrams === 1000 ? "1KG" : `${weightGrams}G`;
    return { id: `${prefix}-${pack}`, weight, weightGrams, price: prices[index], originalPrice: mrps[index], inStock: true };
  }) : [];
  const images = ["main", "texture", "bowl", "benefits", "lifestyle", "usage"].map(
    (image) => `/images/flour-powder/${brandCode}/${type}/${image}.webp`,
  );
  return {
    slug,
    name: productName,
    subtitle: `${brandLabel} ${isFlour ? "Makhana Flour Blend" : "Pure Makhana Powder"}: ${composition}. Available in ${availableWeights} packs.`,
    brand,
    seller: "Renuka Enterprises",
    category: "flour",
    description: isFlour
      ? `${brandLabel} Makhana Flour Blend combines 70% Makhana Flour with 30% Whole Wheat Flour (Atta). The ingredients are listed in proportion order. Contains wheat and is not gluten-free. Use for rotis, parathas and other homemade recipes, following your usual preparation method. Available in ${availableWeights} packs.`
      : `${brandLabel} Pure Makhana Powder is made from 100% Makhana (Fox Nuts); no wheat is added. Use it in batters, porridges, soups, makhana-based dishes and other food preparations. Available in ${availableWeights} packs. Product-specific nutrition information is not provided.`,
    seoTitle: `${isFlour ? "Makhana Flour Blend – 70% Makhana" : "Pure Makhana Powder"} | ${brandLabel}`,
    seoDescription: isFlour ? `${brandLabel} Makhana Flour Blend with 70% Makhana Flour and 30% Whole Wheat Flour. Contains wheat. Shop ${availableWeights} packs.` : `${brandLabel} Pure Makhana Powder made from 100% Makhana, with no wheat added. Explore ${availableWeights} packs for recipes and cooking.`,
    seoKeywords: [brandLabel.toLowerCase(), isFlour ? "makhana flour blend" : "pure makhana powder", "Phool Makhana", "Fox Nuts", ...(isFlour ? ["contains wheat"] : [])],
    imageAlt: `${brandLabel} ${isFlour ? "Makhana Flour Blend with wheat" : "Pure Makhana Powder"}`,
    highlights: isFlour ? ["70% Makhana Flour and 30% Whole Wheat Flour (Atta)", "Contains wheat", "Suitable for rotis, parathas and homemade recipes", `Available in ${availableWeights} packs`] : ["100% Makhana (Fox Nuts)", "No wheat added", "Suitable for cooking and food preparations", `Available in ${availableWeights} packs`],
    specifications: [{ label: "Product type", value: isFlour ? "Makhana Flour Blend" : "Makhana Powder" }, { label: "Composition", value: composition }, ...(isFlour ? [{ label: "Allergen", value: "Contains Wheat" }] : [{ label: "Wheat", value: "Not added" }]), { label: "Available weights", value: availableWeights }],
    ingredients,
    ...(isFlour ? { allergens: ["Wheat"] } : { allergens: [] }),
    nutritionalInfo: { calories: "Not provided", protein: "Not provided", fat: "Not provided", fiber: "Not provided" },
    sourcing: "",
    images,
    rating: 0,
    reviewsCount: 0,
    badges: isFlour ? ["70% Makhana Flour"] : ["100% Makhana"],
    variants,
    ...(KOSHI_ACTIVE_PRODUCT_CONTENT[slug] ?? {}),
  };
});

const madhurAsset = (filename: string) => `/madhur/${filename.replace(/.png$/i, ".webp").split("/").map(encodeURIComponent).join("/")}`;
const madhurCommon250g = [
  "Sugar-Free Phool Makhana Packaging.png",
  "Madhur Phool Makhana Snack Display.png",
  "Madhur Phool Makhana Packaging Back.png",
  "Madhur Phool Makhana Ingredient Showcase (1).png",
  "Madhur Phool Makhana Healthy Snack Poster (1).png",
  "FSSAI View Guidelines for Makhana Pack.png",
  "Healthy Makhana Family Snack Ad.png"

];
const madhurTwoPack = [
  "Madhur Phool Makhana Combo Pack.png",
  "Madhur Phool Makhana Healthy Snack Pack.png",
  "Madhur Phool Makhana Packaging Back.png",
  "Madhur Phool Makhana Combo Label.png",
  "Madhur Phool Makhana Healthy Snack Pack.png",
  "Madhur Phool Makhana Twin Pack.png",
  "Healthy Makhana Family Snack Ad (1).png"
];
const madhurThreePack = [
  "Madhur Phool Makhana 3-Pack Display.png",
  "Madhur Phool Makhana Snack Trio.png",
];
const madhurFourPack = [
  "Healthy Makhana Family Snacking.png",
  "Madhur Phool Makhana Four-Pack Display.png",
  "Madhur Phool Makhana Healthy Snack Poster (1).png",
  "Madhur Phool Makhana Healthy Snack Poster(1).png",
  "Madhur Phool Makhana Healthy Snack Poster.png",
  "Madhur Phool Makhana Healthy Snack Promo.png",
  "Madhur Phool Makhana Premium Pack.png",
  "Phool Makhana Healthy Snack Pack.png",
];
const madhurProduct = (args: {
  slug: string; name: string; subtitle: string; sku: string; grams: number;
  price: number; mrp: number; images: string[];
}): Product => ({
  slug: args.slug,
  storefrontVisible: false,
  name: args.name,
  subtitle: args.subtitle,
  brand: "Madhur Phool Makhana",
  seller: "Renuka Enterprises",
  category: "makhana",
  description: `${args.subtitle}. Flipkart seller SKU: ${args.sku}.`,
  nutritionalInfo: { calories: "Not provided", protein: "Not provided", fat: "Not provided", fiber: "Not provided" },
  sourcing: "RENUKA Enterprises, Prem Nagar, Anathalay Road, Katihar Sadar, Katihar, Bihar - 854105, India.",
  images: args.images.map(madhurAsset),
  rating: 0,
  reviewsCount: 0,
  badges: [],
  variants: [{ id: args.sku, weight: args.grams >= 1000 ? `${args.grams / 1000}kg` : `${args.grams}g`, weightGrams: args.grams, price: args.price, originalPrice: args.mrp, inStock: true }],
});

const madhurListings: Product[] = [
  madhurProduct({ slug: "madhur-premium-fox-nut-2x250g", name: "Madhur Premium Phool Makhana · 2 × 250 g", subtitle: "Madhur Phool Makhana, twin pack · 500 g total", sku: "KF-BL-MAK-500G-RAW", grams: 500, price: 423, mrp: 999, images: [...madhurTwoPack.slice(0, 2), ...madhurCommon250g.slice(0, 7)] }),
  madhurProduct({ slug: "madhur-raw-phool-makhana-2x250g", name: "Madhur Raw Phool Makhana · 2 × 250 g", subtitle: "Madhur Phool Makhana, twin pack · 500 g total", sku: "KF-MAD-MAK-250GX2", grams: 500, price: 425, mrp: 899, images: [...madhurTwoPack.slice(2), ...madhurCommon250g.slice(7, 14)] }),
  madhurProduct({ slug: "madhur-premium-phool-makhana-250g", name: "Madhur Premium Phool Makhana · 250 g", subtitle: "Madhur Phool Makhana · 250 g pack", sku: "KF-MAK-250G-RAW", grams: 250, price: 220, mrp: 549, images: madhurCommon250g.slice(0, 8) }),
  madhurProduct({ slug: "madhur-phool-makhana-250g", name: "Madhur Phool Makhana · 250 g", subtitle: "Madhur Phool Makhana · 250 g pack", sku: "KF-BL-MAK-250G-RAW", grams: 250, price: 239, mrp: 499, images: madhurCommon250g.slice(7) }),
  madhurProduct({ slug: "madhur-raw-phool-makhana-3x250g", name: "Madhur Raw Phool Makhana · 3 × 250 g", subtitle: "Madhur Phool Makhana, three pack · 750 g total", sku: "KF-MAD-MAK-250G-X3", grams: 750, price: 593, mrp: 1199, images: madhurThreePack }),
  madhurProduct({ slug: "madhur-raw-makhana-1kg", name: "Madhur Raw Makhana · 1 kg", subtitle: "Madhur Phool Makhana · 1 kg pack", sku: "KF-MD-RD-1KG", grams: 1000, price: 799, mrp: 1999, images: madhurCommon250g.slice(14) }),
  madhurProduct({ slug: "madhur-phool-makhana-4x250g", name: "Madhur Phool Makhana · 4 × 250 g", subtitle: "Madhur Phool Makhana, four pack · 1 kg total", sku: "KF-BL-MAK-1KG-RAW", grams: 1000, price: 805, mrp: 1699, images: madhurFourPack }),
];

const madhurGradeGallery = (grade: string) =>
  ["main", "texture", "bowl", "benefits", "lifestyle", "comparison"].map(
    (image) => `/images/madhur-makhana/${grade}/${image}.webp`,
  );

const madhurGradeProduct = (args: {
  slug: string;
  name: string;
  gradeLabel: string;
  gradeCode: string;
  imageGrade: string;
}): Product => ({
  slug: args.slug,
  name: args.name,
  brand: "Madhur Phool Makhana",
  seller: "Renuka Enterprises",
  category: "makhana",
  sourcing: "RENUKA Enterprises, Prem Nagar, Anathalay Road, Katihar Sadar, Katihar, Bihar - 854105, India.",
  images: madhurGradeGallery(args.imageGrade),
  rating: 0,
  reviewsCount: 0,
  badges: [args.gradeLabel],
  variants: [250, 500, 750, 1000].map((weightGrams) => {
    const weightCode = weightGrams === 1000 ? "1KG" : `${weightGrams}G`;
    const weight = weightGrams === 1000 ? "1kg" : `${weightGrams}g`;
    return {
      id: `MAD-${args.gradeCode}-${weightCode}`,
      weight,
      weightGrams,
      price: BRAND_RAW_MAKHANA_PRICES["Madhur Phool Makhana"][args.gradeCode][weightGrams],
      originalPrice: recommendedMakhanaMrp(BRAND_RAW_MAKHANA_PRICES["Madhur Phool Makhana"][args.gradeCode][weightGrams]),
      inStock: true,
    };
  }),
  ...rawMakhanaGradeContent("Madhur Phool Makhana", MAKHANA_GRADE_NAMES[args.gradeCode], args.gradeCode),
});

const madhurGradeListings: Product[] = [
  madhurGradeProduct({
    slug: "madhur-premium-makhana-5-suta",
    name: "Madhur Premium Makhana – 5 Suta",
    gradeLabel: "5 Suta",
    gradeCode: "5S",
    imageGrade: "5-suta",
  }),
  madhurGradeProduct({
    slug: "madhur-medium-makhana-4-suta",
    name: "Madhur Medium Makhana – 4 Suta",
    gradeLabel: "4 Suta",
    gradeCode: "4S",
    imageGrade: "4-suta",
  }),
  madhurGradeProduct({
    slug: "madhur-premium-handpicked-makhana-6-suta",
    name: "Madhur Premium Handpicked Makhana – 6 Suta",
    gradeLabel: "6 Suta · Handpicked",
    gradeCode: "6S",
    imageGrade: "6-suta",
  }),
  madhurGradeProduct({
    slug: "madhur-small-handpicked-makhana-3-suta",
    name: "Madhur Small Handpicked Makhana – 3 Suta",
    gradeLabel: "3 Suta · Handpicked",
    gradeCode: "3S",
    imageGrade: "3-suta",
  }),
  madhurGradeProduct({
    slug: "madhur-premium-mixed-makhana-5-plus-suta",
    name: "Madhur Premium Makhana – 5+ Suta",
    gradeLabel: "5+ Suta",
    gradeCode: "5PLUS",
    imageGrade: "5-plus-suta",
  }),
  madhurGradeProduct({
    slug: "madhur-mix-size-makhana-4-plus-suta",
    name: "Madhur Phool Makhana – 4+ Suta",
    gradeLabel: "4+ Suta · Medium-Large",
    gradeCode: "4PLUS",
    imageGrade: "4-plus-suta",
  }),
];

export const MADHUBAN_LEGAL_DETAILS = {
  businessName: "RENUKA ENTERPRISES",
  fssaiLicenseNumber: "20425351000667",
  gstin: "10KIXPK8621L1ZK",
} as const;

const MADHUBAN_GRADE_GROUPS = [
  { grade: "3 Suta", code: "3S", size: "Small Size", slug: "madhuban-phool-makhana-3-suta", description: "Madhuban Phool Makhana in the 3 Suta grade, identified as Small Size. Choose a pack size for your serving and cooking needs." , imageGrade: "3-suta" },
  { grade: "4 Suta", code: "4S", size: "Medium Size", slug: "madhuban-phool-makhana-4-suta", description: "Madhuban Phool Makhana in the 4 Suta grade, identified as Medium Size. Choose a pack size for your serving and cooking needs.", imageGrade: "4-suta" },
  { grade: "4+ Suta", code: "4PLUS", size: "Medium-Large Size", slug: "madhuban-phool-makhana-4-plus-suta", description: "Madhuban Phool Makhana in the 4+ Suta grade, identified as Medium-Large Size. Choose a pack size for your serving and cooking needs.", imageGrade: "4-plus-suta" },
  { grade: "5 Suta", code: "5S", size: "Large Size", slug: "madhuban-phool-makhana-5-suta", description: "Madhuban Phool Makhana in the 5 Suta grade, identified as Large Size. Choose a pack size for your serving and cooking needs.", imageGrade: "5-suta" },
  { grade: "5+ Suta", code: "5PLUS", size: "Extra Large Size", slug: "madhuban-phool-makhana-5-plus-suta", description: "Madhuban Phool Makhana in the 5+ Suta grade, identified as Extra Large Size. Choose a pack size for your serving and cooking needs.", imageGrade: "5-plus-suta" },
  { grade: "6 Suta", code: "6S", size: "Premium Handpicked", slug: "madhuban-phool-makhana-6-suta", description: "Madhuban Phool Makhana in the 6 Suta grade, identified as Premium Handpicked. Choose a pack size for your serving and cooking needs.", imageGrade: "6-suta" },
] as const;

const madhubanGradeListings: Product[] = MADHUBAN_GRADE_GROUPS.map((group) => ({
  slug: group.slug,
  name: group.code === "5PLUS" ? "Madhuban Phool Makhana – 5+ Suta" : `Madhuban Phool Makhana – ${group.grade} (${group.size})`,
  brand: "Madhuban Phool Makhana",
  seller: "Renuka Enterprises",
  category: "makhana",
  sourcing: "A Madhuban Phool Makhana collection from RENUKA ENTERPRISES.",
  images: ["main", "texture", "bowl", "benefits", "lifestyle", "comparison"].map((image) => `/images/madhuban-phool-makhana/${group.imageGrade}/${image}.webp`),
  rating: 0,
  reviewsCount: 0,
  badges: group.code === "5PLUS" ? [group.grade] : [group.grade, group.size],
  variants: [250, 500, 750, 1000].map((weightGrams) => {
    const pack = weightGrams === 1000 ? "1KG" : `${weightGrams}G`;
    const sku = `MBPM-${group.code}-RAW-${pack}`;
    const price = BRAND_RAW_MAKHANA_PRICES["Madhuban Phool Makhana"][group.code][weightGrams];
    return {
      id: sku,
      weight: weightGrams === 1000 ? "1kg" : `${weightGrams}g`,
      weightGrams,
      price,
      originalPrice: recommendedMakhanaMrp(price),
      inStock: true,
    };
  }),
  ...rawMakhanaGradeContent("Madhuban Phool Makhana", MAKHANA_GRADE_NAMES[group.code], group.code),
}));

export const PRODUCTS: Product[] = [
  {
    slug: "premium-raw-makhana",
    gradeReview: true,
    name: "Koshi Fresh Raw Makhana · 9mm+ (Suta grade to confirm)",
    subtitle: "Suta grade needs confirmation · Organic sun-dried Foxnuts sourced straight from Mithila",
    brand: "Koshi Fresh",
    seller: "Renuka Enterprises",
    category: "makhana",
    description: "Handpicked, naturally harvested, and sun-dried raw foxnuts of the highest size grade (9mm+). High in antioxidants, calcium, and protein, these raw makhanas are perfect for home roasting.",
    nutritionalInfo: {
      calories: "347 kcal",
      protein: "9.7 g",
      fat: "0.1 g",
      fiber: "14.5 g"
    },
    sourcing: "Harvested sustainably by local farming cooperatives in Madhubani, Bihar.",
    images: ["/product-makhana-raw.webp"],
    rating: 0,
    reviewsCount: 0,
    badges: ["Grade to confirm", "9mm+"],
    variants: [
      { id: "raw-250", weight: "250g", weightGrams: 250, price: 299, originalPrice: 349, inStock: true },
      { id: "raw-500", weight: "500g", weightGrams: 500, price: 549, originalPrice: 649, inStock: true },
      { id: "raw-1000", weight: "1kg Pack", weightGrams: 1000, price: 999, originalPrice: 1199, inStock: false }
    ]
  },
  {
    slug: "roasted-salted-cashews",
    name: "Roasted Whole Cashews",
    subtitle: "Slow-roasted jumbo cashews with pink Himalayan sea salt",
    brand: "Koshi Fresh",
    seller: "Renuka Enterprises",
    category: "dry-fruits",
    description: "Hand-sorted jumbo W240 grade whole cashew nuts slow roasted to golden perfection with a light pinch of Himalayan pink sea salt.",
    nutritionalInfo: {
      calories: "553 kcal",
      protein: "18.2 g",
      fat: "43.8 g",
      fiber: "3.3 g"
    },
    sourcing: "Handpicked from organic cashew groves in Mangalore, India.",
    images: ["/product-cashews.webp"],
    rating: 0,
    reviewsCount: 0,
    badges: ["AI Studio Quality", "W240 Jumbo"],
    variants: [
      { id: "cashew-250", weight: "250g", weightGrams: 250, price: 449, originalPrice: 549, inStock: true },
      { id: "cashew-500", weight: "500g", weightGrams: 500, price: 849, originalPrice: 999, inStock: true }
    ]
  },
  {
    slug: "premium-california-almonds",
    name: "Premium California Almonds",
    subtitle: "Jumbo sized crunch almonds, rich in Vitamin E & antioxidants",
    brand: "Koshi Fresh",
    seller: "Renuka Enterprises",
    category: "dry-fruits",
    description: "Hand-sorted jumbo sized California almonds, packed raw to preserve nutritional density. Rich in heart-healthy monounsaturated fats, protein, and dietary fiber.",
    nutritionalInfo: {
      calories: "579 kcal",
      protein: "21.2 g",
      fat: "49.9 g",
      fiber: "12.5 g"
    },
    sourcing: "Imported directly from certified growers in California, USA.",
    images: ["/product-almonds.webp"],
    rating: 0,
    reviewsCount: 0,
    badges: ["High Fiber", "100% Natural"],
    variants: [
      { id: "almond-250", weight: "250g", weightGrams: 250, price: 399, originalPrice: 499, inStock: true },
      { id: "almond-500", weight: "500g", weightGrams: 500, price: 749, originalPrice: 949, inStock: true }
    ]
  },
  {
    slug: "premium-roasted-makhana",
    name: "Premium Roasted Makhana",
    subtitle: "Slow-roasted crispy foxnuts in organic cold-pressed A2 ghee",
    brand: "Koshi Fresh",
    seller: "Renuka Enterprises",
    category: "makhana",
    description: "Slow-roasted to crispy perfection in pure A2 cow ghee, flavored lightly with sea salt and black pepper. A healthy, crunchy snack that satisfies cravings.",
    nutritionalInfo: {
      calories: "389 kcal",
      protein: "8.9 g",
      fat: "4.5 g",
      fiber: "12.8 g"
    },
    sourcing: "Roasted and packed under hygienic standards in Patna, Bihar.",
    images: ["main", "texture", "bowl", "benefits", "lifestyle", "comparison"].map((image) => `/images/koshi-fresh/roasted-makhana/${image}.webp`),
    rating: 0,
    reviewsCount: 0,
    badges: ["Ghee Roasted", "Clean Label"],
    variants: [
      { id: "roasted-150", weight: "150g", weightGrams: 150, price: 349, originalPrice: 399, inStock: true },
      { id: "roasted-300", weight: "300g", weightGrams: 300, price: 629, originalPrice: 749, inStock: true }
    ]
  },
  ...koshiGradeProducts,
  ...importedListings.filter((product) => !KOSHI_GRADE_GROUPS.some((group) => group.slug === product.slug)),
  ...krishnaGradeProducts,
  ...madhurListings,
  ...madhurGradeListings,
  ...madhubanGradeListings,
  ...additionalFlourPowderProducts,
];

/** Canonical discovery list. PRODUCTS retains historical and hidden records for valid routes, carts and order compatibility. */
export const APPROVED_STOREFRONT_SLUGS = new Set([
  ...KOSHI_GRADE_GROUPS.map((group) => group.slug),
  ...madhurGradeListings.map((product) => product.slug),
  ...krishnaGradeProducts.map((product) => product.slug),
  ...madhubanGradeListings.map((product) => product.slug),
  "koshi-fresh-makhana-flour",
  "flipkart-kfm-powder-400g",
  "madhur-phool-makhana-flour",
  "madhur-phool-makhana-powder",
  "krishna-phool-makhana-flour",
  "krishna-phool-makhana-powder",
  "madhuban-phool-makhana-flour",
  "madhuban-phool-makhana-powder",
]);

/** Customer-facing catalog whitelist; PRODUCTS remains intact for legacy routes, carts and order compatibility. */
export const STOREFRONT_PRODUCTS = PRODUCTS.filter((product) => APPROVED_STOREFRONT_SLUGS.has(product.slug));

export type Products = typeof PRODUCTS;
