/**
 * AnnouncementBar: slim strip above the main header (all storefront pages).
 *
 * Three areas: information links (left), promotion + call to action (centre,
 * centred on the page), shipping note (right). Content comes from
 * src/services/announcements.ts; nothing is hardcoded here.
 *
 * In the page source the bar follows the header (layout.tsx) and is moved
 * above it visually with CSS order, so keyboard users reach the header first.
 * Styles: .announce in globals.css.
 */

import Link from "next/link";
import { showcaseSans } from "@/features/storefront/utils/fonts";
import type {
  AnnouncementLink,
  AnnouncementPromo,
  ShippingNotice,
} from "@/features/storefront/types/announcement";

function TruckIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3.2v2.8h-7"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle
        cx="6.5"
        cy="17"
        r="1.8"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="17" cy="17" r="1.8" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export default function AnnouncementBar({
  links,
  promo,
  shipping,
}: {
  links: AnnouncementLink[];
  promo: AnnouncementPromo | null;
  shipping: ShippingNotice | null;
}) {
  if (!promo && links.length === 0 && !shipping) return null;

  return (
    <aside
      aria-label="Announcements"
      className={`announce ${showcaseSans.className}`}
    >
      <div className="announce__inner max-w-screen-xl mx-auto">
        <ul className="announce__links">
          {links.map((link) =>
            link.href ? (
              <li key={link.label}>
                <Link href={link.href} className="announce__link">
                  {link.label}
                </Link>
              </li>
            ) : null,
          )}
        </ul>

        {promo && (
          <p className="announce__promo">
            <span className="announce__message">{promo.message}</span>
            {promo.href && (
              <Link href={promo.href} className="announce__cta">
                {promo.ctaLabel}
              </Link>
            )}
          </p>
        )}

        <div className="announce__shipping">
          {shipping &&
            (shipping.href ? (
              <Link
                href={shipping.href}
                className="announce__link announce__ship"
              >
                <TruckIcon />
                {shipping.label}
              </Link>
            ) : (
              <span className="announce__ship">
                <TruckIcon />
                {shipping.label}
              </span>
            ))}
        </div>
      </div>
    </aside>
  );
}
