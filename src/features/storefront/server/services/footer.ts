/**
 * Footer: single entry point for its content.
 *
 * - Shop links: category destinations come from loadCategories()
 *   (src/services/categories.ts); a category without catalogue data (Beauty)
 *   or without a page (Brands) stays non-interactive.
 * - Payment methods: the card brands the checkout accepts
 *   (ACCEPTED_CREDIT_CARDS in src/components/CreditCardIcons.tsx). No other
 *   methods (PayPal, Apple Pay, …) are shown because checkout does not offer them.
 * - Newsletter (Marketing): no newsletter API exists yet, so the sign-up is
 *   unavailable and the form is disabled. Integration: add the Marketing
 *   client in src/services/, return `{ available: true }` here and submit the
 *   form through that client. No e-mail address is stored or sent today.
 * - Shipping information (Logistics) and other service pages: linked once
 *   their pages exist (src/data/footer/footerContent.ts).
 */

import { ACCEPTED_CREDIT_CARDS } from "@/features/storefront/components/CreditCardIcons";
import {
  aboutGroup,
  customerServiceGroup,
  footerDescription,
  legalLinks,
  shopEntries,
} from "@/features/storefront/data/footer/footerContent";
import { ROUTES } from "@/features/storefront/utils/routes";
import { loadCategories } from "@/features/storefront/server/services/categories";
import type {
  FooterContent,
  FooterLinkGroup,
  NewsletterSignup,
} from "@/features/storefront/types/footer";

export async function loadNewsletterSignup(): Promise<NewsletterSignup> {
  return { available: false };
}

export async function loadFooterContent(): Promise<FooterContent> {
  const [categories, newsletter] = await Promise.all([
    loadCategories(),
    loadNewsletterSignup(),
  ]);
  const categoryHref = new Map(
    categories.status === "ok"
      ? categories.categories.map((c) => [c.name, c.href] as const)
      : [],
  );

  const shopGroup: FooterLinkGroup = {
    title: "Shop",
    links: shopEntries.map((entry) => ({
      label: entry.label,
      href: entry.catalogue
        ? ROUTES.catalogue
        : entry.category
          ? (categoryHref.get(entry.category) ?? null)
          : null,
    })),
  };

  return {
    description: footerDescription,
    groups: [shopGroup, customerServiceGroup, aboutGroup],
    newsletter,
    legal: legalLinks,
    paymentMethods: ACCEPTED_CREDIT_CARDS.map((card) => ({
      name: card.name,
      iconUrl: card.src,
    })),
  };
}
