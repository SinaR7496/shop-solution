/**
 * Footer UI model. Independent of any backend response: data sources map
 * their own shape into these types (see src/services/footer.ts).
 */

/** A footer link; `href: null` = not available yet (rendered as muted text). */
export interface FooterLink {
  label: string;
  href: string | null;
}

export interface FooterLinkGroup {
  title: string;
  links: FooterLink[];
}

export interface PaymentMethod {
  name: string;
  iconUrl: string;
}

/** Newsletter sign-up (Marketing). `available: false` renders the form disabled. */
export interface NewsletterSignup {
  available: boolean;
}

export interface FooterContent {
  description: string;
  groups: FooterLinkGroup[];
  newsletter: NewsletterSignup;
  legal: FooterLink[];
  paymentMethods: PaymentMethod[];
}
