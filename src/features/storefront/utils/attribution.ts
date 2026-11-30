/**
 * Marketing Campaign Attribution Token Management
 * Contract: contracts/marketing-order-events.schema.json & contracts/marketing.yaml
 *
 * Attribution Rules (Confirmed by Marketing):
 * 1. Last-Touch Attribution: A new campaign link (A, then B) replaces A, storing only
 *    one token at a time. The 7-day TTL countdown starts fresh from click on B.
 * 2. Re-clicking Same Campaign: Restarts the 7 days from the latest click, overwriting
 *    the token and resetting the cookie expiry (Max-Age=604800s).
 * 3. Post-Order Consumption: Cleared once order.placed has been dispatched.
 *    One click earns credit for one order. Subsequent orders require a new campaign touchpoint.
 * 4. Lifespan: Retained for strictly 7 days (604,800,000 ms).
 * 5. Transparent forwarding: Token is sent unchanged on discount validate calls and order.placed.
 */

const STORAGE_KEY = "storefront.attributionToken";
export const COOKIE_NAME = "mkt";
export const ATTRIBUTION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days in milliseconds
export const ATTRIBUTION_TTL_SECONDS = 7 * 24 * 60 * 60; // 604,800 seconds

export interface AttributionRecord {
  token: string;
  createdAt: number;
}

/**
 * Saves or updates a marketing campaign attribution token.
 * Overwrites any previous token, resets the 7-day TTL timestamp, and refreshes the cookie expiry.
 */
export function saveAttributionToken(rawToken: string): void {
  const token = rawToken.trim();
  if (!token) return;

  if (typeof window === "undefined") return;
  try {
    const record: AttributionRecord = {
      token,
      createdAt: Date.now(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));

    // Reset cookie expiry to a fresh 7 days per Marketing specification
    document.cookie = `${COOKIE_NAME}=${encodeURIComponent(token)}; max-age=${ATTRIBUTION_TTL_SECONDS}; path=/; SameSite=Lax`;
  } catch {
    // Storage restricted or unavailable
  }
}

/**
 * Retrieves the attribution token if it exists and is within its 7-day validity period.
 * Automatically purges the record and cookie if expired (> 7 days).
 */
export function getAttributionToken(): string | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const record: AttributionRecord = JSON.parse(raw);
      if (
        !record ||
        typeof record.token !== "string" ||
        typeof record.createdAt !== "number"
      ) {
        clearAttributionToken();
        return null;
      }

      const age = Date.now() - record.createdAt;
      if (age > ATTRIBUTION_TTL_MS || age < 0) {
        // Token is older than 7 days — expired
        clearAttributionToken();
        return null;
      }

      return record.token;
    }

    // Fallback: check cookie if localStorage was cleared
    const cookieMatch = document.cookie.match(
      new RegExp(`(?:^|; )${COOKIE_NAME}=([^;]*)`),
    );
    if (cookieMatch && cookieMatch[1]) {
      const decoded = decodeURIComponent(cookieMatch[1]);
      return decoded || null;
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Clears the stored attribution token and expires the cookie.
 * Called immediately after order.placed has been dispatched.
 */
export function clearAttributionToken(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    document.cookie = `${COOKIE_NAME}=; max-age=0; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  } catch {
    // ignore
  }
}
