/**
 * Footer — shared site footer (approved design).
 *
 * Brand, Shop / Customer Service / About Us link columns and a wide
 * newsletter panel, then copyright, legal links and accepted payment cards.
 * All content comes from loadFooterContent()
 * (src/services/footer.ts) via the root layout; links without a page render
 * as muted, non-interactive text. Styles: .site-footer in globals.css.
 */

import Image from "next/image";
import Link from "next/link";
import { showcaseSans } from "@/features/storefront/utils/fonts";
import { ROUTES } from "@/features/storefront/utils/routes";
import type {
  FooterContent,
  FooterLink,
} from "@/features/storefront/types/footer";

function FooterLinkItem({ link }: { link: FooterLink }) {
  if (!link.href) {
    return (
      <span
        className="site-footer__link site-footer__link--soon"
        aria-disabled="true"
        title={`${link.label}: coming soon`}
      >
        {link.label}
        <span className="sr-only"> (coming soon)</span>
      </span>
    );
  }
  return (
    <Link href={link.href} className="site-footer__link">
      {link.label}
    </Link>
  );
}

function BagLogo() {
  return (
    <svg
      className="site-footer__logo-icon"
      width="40"
      height="40"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M6.5 11h19l-1.4 15.2a2 2 0 0 1-2 1.8H9.9a2 2 0 0 1-2-1.8L6.5 11z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M11.5 11V9a4.5 4.5 0 0 1 9 0v2"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function Footer({ content }: { content: FooterContent }) {
  const year = new Date().getFullYear();
  const newsletterId = "footer-newsletter-email";
  const newsletterNoteId = "footer-newsletter-note";

  return (
    <footer className={`site-footer ${showcaseSans.className}`}>
      <div className="site-footer__main">
        {/* ── Brand ── */}
        <div className="site-footer__brand">
          <Link
            href={ROUTES.home}
            className="site-footer__logo"
            aria-label="Storefront home"
          >
            <BagLogo />
            <span className="site-footer__logo-text">Storefront</span>
          </Link>
          <p className="site-footer__description">{content.description}</p>
        </div>

        {/* ── Link columns ── */}
        {content.groups.map((group) => (
          <nav
            key={group.title}
            aria-label={group.title}
            className="site-footer__group"
          >
            <h2 className="site-footer__heading">{group.title}</h2>
            <ul className="site-footer__links">
              {group.links.map((link) => (
                <li key={link.label}>
                  <FooterLinkItem link={link} />
                </li>
              ))}
            </ul>
          </nav>
        ))}

        {/* ── Newsletter (Marketing; disabled until its API exists) ── */}
        <section
          className="site-footer__newsletter"
          aria-labelledby="footer-newsletter-heading"
        >
          <h2
            id="footer-newsletter-heading"
            className="site-footer__newsletter-heading"
          >
            Subscribe to our Newsletter
          </h2>
          <form
            className="site-footer__form"
            action="#"
            aria-describedby={newsletterNoteId}
          >
            <fieldset
              disabled={!content.newsletter.available}
              className="site-footer__fieldset"
            >
              <label htmlFor={newsletterId} className="sr-only">
                Email address
              </label>
              <input
                id={newsletterId}
                type="email"
                name="email"
                placeholder="Enter your email"
                autoComplete="email"
                className="site-footer__input"
              />
              <button type="submit" className="site-footer__subscribe">
                Subscribe
              </button>
            </fieldset>
          </form>
          <p id={newsletterNoteId} className="site-footer__note">
            Get the latest updates, new arrivals, and exclusive offers.
            {!content.newsletter.available && (
              <span className="site-footer__soon">
                {" "}
                Newsletter sign-up is coming soon.
              </span>
            )}
          </p>
        </section>
      </div>

      {/* ── Bottom bar ── */}
      <div className="site-footer__bottom">
        <div className="site-footer__legal">
          <p className="site-footer__copyright">
            © {year} Storefront. All rights reserved.
          </p>
          <ul className="site-footer__legal-links">
            {content.legal.map((link) => (
              <li key={link.label}>
                <FooterLinkItem link={link} />
              </li>
            ))}
          </ul>
        </div>
        {content.paymentMethods.length > 0 && (
          <ul
            className="site-footer__payments"
            aria-label="Accepted payment cards"
          >
            {content.paymentMethods.map((method) => (
              <li key={method.name} className="site-footer__payment">
                <Image
                  src={method.iconUrl}
                  alt={method.name}
                  width={46}
                  height={30}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </footer>
  );
}
