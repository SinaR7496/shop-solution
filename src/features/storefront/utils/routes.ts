/**
 * Central list of Storefront routes — ui-spec §3.1
 *
 * Every link in the app should use these constants.
 * Destinations owned by other ERP modules (account, auth) currently point at
 * local placeholder pages; replace those entries with the real module URLs
 * once the modules are connected.
 */

export const ROUTES = {
  home: "/",
  catalogue: "/products", // product listing with category filter
  cart: "/cart",
  wishlist: "/wishlist",
  checkout: "/checkout",
  login: "/login",
  register: "/register",

  // Owned by other modules — placeholder pages in src/app/account/[section]
  account: "/account/profile", // CRM
  profile: "/account/profile", // CRM
  orders: "/account/orders", // Logistics
  messages: "/account/support", // CRM support is implemented
  invoices: "/account/invoices", // Accounting
  resetPassword: "/account/reset-password", // Admin & Identity

  // Static information pages — placeholder pages in src/app/info/[slug]
  about: "/info/about",
  terms: "/info/terms",
  privacy: "/info/privacy",
  contact: "/info/contact",
} as const;

export function productUrl(productId: string): string {
  return `${ROUTES.catalogue}/${encodeURIComponent(productId)}`;
}

/** Product listing filtered to one category. */
export function categoryUrl(category: string): string {
  return `${ROUTES.catalogue}?category=${encodeURIComponent(category)}`;
}

/** Login URL that returns the customer to `next` after signing in. */
export function loginWithReturn(next: string): string {
  return `${ROUTES.login}?next=${encodeURIComponent(next)}`;
}

/** Routes that require an authenticated session. */
export function isProtectedAccountRoute(
  pathname: string | null,
): pathname is string {
  return Boolean(
    pathname &&
    pathname.startsWith("/account/") &&
    pathname !== ROUTES.resetPassword,
  );
}

/**
 * Accept only paths inside this app (e.g. "/checkout").
 * Anything else — absolute URLs, "//host", "javascript:" — falls back.
 */
export function safeInternalPath(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\"))
    return fallback;
  return value;
}
