import "server-only";

import { checkShopPermission } from "@/features/admin-identity/server";

// Who may see and create invoices in the shared app.
// - Staff: Admin & Identity's permission check. Reading needs invoices:read, creating needs
//   invoices:write; the accountant role has both (permission catalogue, #49). Customers never
//   hold them. Admins grant the role on /admin/users.
// - Demo: ACCOUNTING_DEMO_MODE="true" opens the invoice page without a login for the local
//   demo. Ignored when NODE_ENV is "production", so a deployment can never be left open.
// Never trust a browser-supplied role: the decision is made here, on the server.

type Env = Record<string, string | undefined>;

export type AccountingPermission = "invoices:read" | "invoices:write";

export type StaffCheck =
  { ok: true; mode: "staff" | "demo" } | { ok: false; status: 401 | 403 | 503 };

export function isDemoMode(env: Env = process.env): boolean {
  return env.ACCOUNTING_DEMO_MODE === "true" && env.NODE_ENV !== "production";
}

export async function checkAccountingStaff(
  headers: Headers,
  permission: AccountingPermission,
  env: Env = process.env,
): Promise<StaffCheck> {
  if (isDemoMode(env)) return { ok: true, mode: "demo" };
  const result = await checkShopPermission(headers, permission);
  switch (result.kind) {
    case "allowed":
      return { ok: true, mode: "staff" };
    case "unauthenticated":
      return { ok: false, status: 401 };
    case "forbidden":
      return { ok: false, status: 403 };
    default:
      return { ok: false, status: 503 };
  }
}
