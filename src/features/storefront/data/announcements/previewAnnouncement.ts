/**
 * PREVIEW-ONLY promotion, development only.
 *
 * Reproduces the approved design text (Storefront_HP_Design1). The 40% offer
 * is NOT confirmed by Marketing, so this file is loaded only in development
 * (loadAnnouncementPromo() in src/services/announcements.ts) and is never part
 * of a production build. Delete it once Marketing provides real campaigns.
 */

import { ROUTES } from "@/features/storefront/utils/routes";
import type { AnnouncementPromo } from "@/features/storefront/types/announcement";

export const previewPromo: AnnouncementPromo = {
  message: "Seasonal sale — up to 40% off",
  ctaLabel: "Shop now",
  href: ROUTES.catalogue,
};
