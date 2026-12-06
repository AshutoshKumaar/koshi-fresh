import type { Metadata } from "next";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export default function UIPreviewLayout({ children }: Readonly<{ children: React.ReactNode }>) { return children; }
