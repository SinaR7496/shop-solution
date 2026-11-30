"use client";

/**
 * Shared SSO Session — Stand-in for Admin & Identity.
 *
 * Every module accepts the same session across the ERP.
 * One unified login for customers and staff:
 *   - Customer: standard account (orders, profile, cart, etc.)
 *   - Staff (marketing, admin, logistics): standard account + direct navbar option
 *     leading to their dedicated module dashboard on a separated domain.
 */

import { useSyncExternalStore } from "react";

export type UserRole = "customer" | "marketing" | "admin" | "logistics";

export interface SessionUser {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  dashboardUrl?: string;
}

export const DASHBOARD_URLS: Record<
  "marketing" | "admin" | "logistics",
  { title: string; url: string; department: string }
> = {
  marketing: {
    title: "Marketing Dashboard",
    department: "Marketing",
    url:
      process.env.NEXT_PUBLIC_MARKETING_DASHBOARD_URL ||
      "https://marketing.deggsshop.com",
  },
  admin: {
    title: "Admin Dashboard",
    department: "Admin & Identity",
    url:
      process.env.NEXT_PUBLIC_ADMIN_DASHBOARD_URL ||
      "https://admin.deggsshop.com",
  },
  logistics: {
    title: "Logistics Dashboard",
    department: "Logistics",
    url:
      process.env.NEXT_PUBLIC_LOGISTICS_DASHBOARD_URL ||
      "https://logistics.deggsshop.com",
  },
};

export const DEMO_USERS: Record<UserRole, SessionUser> = {
  customer: {
    userId: "C-1",
    email: "customer@deggsshop.com",
    name: "Customer",
    role: "customer",
  },
  marketing: {
    userId: "STAFF-MKT-1",
    email: "marketing@deggsshop.com",
    name: "Sarah",
    role: "marketing",
    dashboardUrl: DASHBOARD_URLS.marketing.url,
  },
  admin: {
    userId: "STAFF-ADM-1",
    email: "admin@deggsshop.com",
    name: "Alex",
    role: "admin",
    dashboardUrl: DASHBOARD_URLS.admin.url,
  },
  logistics: {
    userId: "STAFF-LOG-1",
    email: "logistics@deggsshop.com",
    name: "Marcus",
    role: "logistics",
    dashboardUrl: DASHBOARD_URLS.logistics.url,
  },
};

const STORAGE_KEY = "storefront.mockSession";
const CHANGE_EVENT = "storefront:mock-session-change";

let cachedRaw: string | null = null;
let cachedUser: SessionUser | null = null;

function parseUser(raw: string | null): SessionUser | null {
  if (!raw) return null;
  if (raw === "1") return DEMO_USERS.customer;
  try {
    const data = JSON.parse(raw);
    if (data && typeof data === "object" && typeof data.role === "string") {
      return data as SessionUser;
    }
    return DEMO_USERS.customer;
  } catch {
    return DEMO_USERS.customer;
  }
}

function readUser(): SessionUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      window.sessionStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(STORAGE_KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedUser = parseUser(raw);
    }
    return cachedUser;
  } catch {
    return null;
  }
}

function readIsLoggedIn(): boolean {
  return readUser() !== null;
}

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/**
 * `true` / `false` once the browser session has been read,
 * `null` during server rendering and hydration (state not known yet).
 */
export function useMockSession(): boolean | null {
  return useSyncExternalStore<boolean | null>(
    subscribe,
    readIsLoggedIn,
    () => null,
  );
}

/**
 * The full session user, or `null` when logged out / during SSR.
 */
export function useSessionUser(): SessionUser | null {
  return useSyncExternalStore<SessionUser | null>(
    subscribe,
    readUser,
    () => null,
  );
}

export function mockLogin(
  userOrRole?: UserRole | Partial<SessionUser>,
  options?: { remember?: boolean },
): void {
  let user: SessionUser;
  if (!userOrRole || userOrRole === "customer") {
    user = DEMO_USERS.customer;
  } else if (typeof userOrRole === "string" && userOrRole in DEMO_USERS) {
    user = DEMO_USERS[userOrRole as UserRole];
  } else if (typeof userOrRole === "object") {
    const role = (
      userOrRole.role && userOrRole.role in DEMO_USERS
        ? userOrRole.role
        : "customer"
    ) as UserRole;
    user = {
      ...DEMO_USERS[role],
      ...userOrRole,
      role,
      dashboardUrl:
        role !== "customer"
          ? DASHBOARD_URLS[role as keyof typeof DASHBOARD_URLS].url
          : undefined,
    };
  } else {
    user = DEMO_USERS.customer;
  }

  try {
    const raw = JSON.stringify(user);
    if (options?.remember) {
      window.localStorage.setItem(STORAGE_KEY, raw);
      window.sessionStorage.removeItem(STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(STORAGE_KEY, raw);
      window.localStorage.removeItem(STORAGE_KEY);
    }
    cachedRaw = raw;
    cachedUser = user;
  } catch {
    // storage blocked — nothing to persist
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function mockLogout(): void {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(STORAGE_KEY);
    cachedRaw = null;
    cachedUser = null;
  } catch {
    // storage blocked — nothing to clear
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
