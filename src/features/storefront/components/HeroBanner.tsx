/**
 * HeroBanner — homepage campaign hero (approved "New arrivals" design).
 *
 * Presentational only: renders a Banner (src/data/banners) handed in by the
 * page, which gets it from loadHeroBanner() (src/services/banners.ts). Label,
 * headline, subtitle and button are real text; the image is artwork only and
 * decorative.
 *
 * The banner headline is the page's <h1>. Styles: .hero in globals.css.
 *
 * Layout: from 1024px the artwork fills the banner and the text sits on its
 * plain left side; stacked below that, with the artwork underneath.
 */

import Image from "next/image";
import Link from "next/link";
import type { Banner } from "@/features/storefront/data/banners";
import { showcaseSans } from "@/features/storefront/utils/fonts";

const isRemote = (src: string) => /^https?:\/\//i.test(src);

export function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="m6 3.5 4.5 4.5L6 12.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function HeroBanner({ banner }: { banner: Banner }) {
  return (
    <section
      aria-labelledby="hero-heading"
      className={`hero ${showcaseSans.className}`}
      style={
        {
          "--hero-bg": banner.backgroundColor,
          "--hero-focus": banner.imagePosition,
        } as React.CSSProperties
      }
    >
      <div className="hero__content">
        {banner.label && <span className="hero__label">{banner.label}</span>}
        <h1 id="hero-heading" className="hero__headline">
          {banner.headline}
        </h1>
        <p className="hero__subtitle">{banner.subheadline}</p>
        <Link href={banner.targetUrl} className="hero__cta">
          {banner.targetLabel}
          <ChevronIcon className="hero__cta-icon" />
        </Link>
      </div>

      <div className="hero__media">
        <Image
          src={banner.imageUrl}
          alt="" // decorative artwork: the text carries the message
          fill
          priority
          sizes="(min-width: 1536px) 1488px, calc(100vw - 32px)"
          className="hero__image"
          unoptimized={isRemote(banner.imageUrl)}
        />
      </div>
    </section>
  );
}
