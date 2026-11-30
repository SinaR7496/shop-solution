/**
 * Announcement bar content: local defaults until Marketing / Logistics
 * provide theirs (see src/services/announcements.ts).
 */

import { ROUTES } from "@/features/storefront/utils/routes";
import type {
  AnnouncementLink,
  AnnouncementPromo,
  ShippingNotice,
} from "@/features/storefront/types/announcement";

/**
 * Storefront-owned information links. Only existing routes are linked; there
 * is no Help & Support page yet, so that entry stays hidden (href: null)
 * until one exists.
 */
export const infoLinks: AnnouncementLink[] = [
  { label: "About", href: "#" },
  { label: "Help & Support", href: null },
  { label: "Contact Us", href: "#" },
];

/**
 * Shipping note until Logistics provides confirmed shipping rules: neutral
 * text, no threshold or delivery promise. No shipping page exists yet, so it
 * is informational (href: null) rather than a link.
 */
export const defaultShippingNotice: ShippingNotice = {
  label: "Shipping Information",
  href: null,
};

/**
 * Production default: a neutral message, no offer. Used until Marketing
 * provides a confirmed campaign.
 */
export const defaultPromo: AnnouncementPromo = {
  message: "Discover our latest arrivals",
  ctaLabel: "Shop now",
  href: ROUTES.catalogue,
};
