/**
 * PromoCards — the three promotional cards directly under the homepage hero.
 *
 * Presentational only: renders Banners from loadPromoCards()
 * (src/services/banners.ts); titles, subtitles, artwork and destinations all
 * come from the data layer. Each card is one link target: the "Shop now"
 * button's link covers the whole card, and its accessible name includes the
 * card title ("Shop now Fashion").
 *
 * Styles: .promo-cards / .promo-card in globals.css.
 */

import Image from "next/image";
import Link from "next/link";
import { ChevronIcon } from "@/features/storefront/components/HeroBanner";
import type { Banner } from "@/features/storefront/data/banners";
import { showcaseSans } from "@/features/storefront/utils/fonts";

const isRemote = (src: string) => /^https?:\/\//i.test(src);

export default function PromoCards({ cards }: { cards: Banner[] }) {
  if (cards.length === 0) return null;
  return (
    <section
      aria-label="Shop by department"
      className={`promo-cards ${showcaseSans.className}`}
    >
      <ul className="promo-cards__list">
        {cards.map((card) => (
          <li
            key={card.bannerId}
            className="promo-card"
            style={
              {
                "--promo-bg": card.backgroundColor,
                "--promo-focus": card.imagePosition,
                "--promo-focus-sm": card.imagePositionCompact,
              } as React.CSSProperties
            }
          >
            <div className="promo-card__media">
              <Image
                src={card.imageUrl}
                alt="" // decorative artwork: the title carries the message
                fill
                sizes="(min-width: 1024px) 33vw, calc(100vw - 32px)"
                className="promo-card__image"
                unoptimized={isRemote(card.imageUrl)}
              />
            </div>
            <div className="promo-card__content">
              <h2 className="promo-card__title">{card.headline}</h2>
              <p className="promo-card__subtitle">{card.subheadline}</p>
              <Link href={card.targetUrl} className="promo-card__cta">
                {card.targetLabel}
                <span className="sr-only"> {card.headline}</span>
                <ChevronIcon className="promo-card__cta-icon" />
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
