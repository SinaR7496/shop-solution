/**
 * Announcement bar UI model (strip above the main header). Independent of any
 * backend response: data sources map their own shape into these types.
 */

/** A text link; `href: null` means the destination does not exist yet (not rendered). */
export interface AnnouncementLink {
  label: string;
  href: string | null;
}

/** Centre promotion (owned by Marketing): message plus an inline call to action. */
export interface AnnouncementPromo {
  message: string;
  ctaLabel: string;
  /** Destination of the call to action; null renders the message without a link */
  href: string | null;
}

/** Right-hand shipping note (owned by Logistics). */
export interface ShippingNotice {
  label: string;
  href: string | null;
}
