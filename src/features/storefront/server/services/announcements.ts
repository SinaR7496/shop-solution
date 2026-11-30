/**
 * Announcement bar: single entry point for its content.
 *
 * Flow: Marketing / Logistics API (future) → adapter → announcement types
 * (src/types/announcement.ts) → AnnouncementBar. The component only receives
 * those types, so changing a source does not touch it.
 *
 * Promotion (Marketing):
 *   - development: the approved design preview ("Seasonal sale — up to 40% off"),
 *     loaded from src/data/announcements/previewAnnouncement.ts
 *   - production: the neutral defaultPromo, never the unconfirmed offer
 *   Integration: add the Marketing client in src/services/ (or extend
 *   src/lib/marketing-api.ts), map its active campaign to AnnouncementPromo,
 *   return it here and fall back to defaultPromo on failure. No discount logic
 *   lives in Storefront.
 *
 * Shipping (Logistics): no confirmed shipping rules and no shipping page exist
 * yet, so loadShippingNotice() returns the neutral defaultShippingNotice
 * ("Shipping Information", not a link). Later, map Logistics' shipping
 * information to ShippingNotice here; return null to hide the area.
 */

import {
  defaultPromo,
  defaultShippingNotice,
  infoLinks,
} from "@/features/storefront/data/announcements";
import type {
  AnnouncementLink,
  AnnouncementPromo,
  ShippingNotice,
} from "@/features/storefront/types/announcement";

export async function loadAnnouncementPromo(): Promise<AnnouncementPromo | null> {
  if (process.env.NODE_ENV !== "production") {
    const { previewPromo } =
      await import("@/features/storefront/data/announcements/previewAnnouncement");
    return previewPromo;
  }
  return defaultPromo;
}

export async function loadShippingNotice(): Promise<ShippingNotice | null> {
  return defaultShippingNotice;
}

/** Only links with an existing destination are shown. */
export async function loadInfoLinks(): Promise<AnnouncementLink[]> {
  return infoLinks.filter((link) => link.href !== null);
}
