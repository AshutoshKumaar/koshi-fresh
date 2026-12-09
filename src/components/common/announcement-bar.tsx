"use client";

import { useCatalog } from "@/context/catalog-context";

export function AnnouncementBar() {
  const { settings } = useCatalog();
  const message = settings.promotionalAnnouncement || settings.announcementText;
  return <div className="hidden min-h-9 items-center justify-center bg-forest px-3 py-1 text-center text-xs font-medium uppercase tracking-wider text-ivory md:flex">{message}</div>;
}
