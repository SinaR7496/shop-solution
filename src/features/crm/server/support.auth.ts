import "server-only";
import {
  checkShopPermission,
  resolveShopCustomer,
} from "@/features/admin-identity/server";
import { SupportError } from "./support.error";

export type CrmActor = {
  readonly userId: string;
  readonly customerId?: string;
  readonly permissions: ReadonlySet<string>;
};

const crmPermissions = [
  "customers:read",
  "customer_notes:write",
  "tickets:read",
  "tickets:write",
  "tickets:reply",
] as const;

function denyIdentity(status: 401 | 503): never {
  throw new SupportError(
    status,
    status === 401 ? "UNAUTHENTICATED" : "DEPENDENCY_UNAVAILABLE",
    status === 401
      ? "Your session has ended. Please sign in again."
      : "The login service is unavailable. Please try again later.",
  );
}

export async function resolveCrmActor(headers: Headers): Promise<CrmActor> {
  try {
    const binding = await resolveShopCustomer(headers);
    if (binding.kind === "anonymous") denyIdentity(401);
    if (binding.kind === "unavailable") denyIdentity(503);
    const permissions = new Set<string>();
    await Promise.all(
      crmPermissions.map(async (permission) => {
        const result = await checkShopPermission(headers, permission);
        if (result.kind === "unauthenticated") denyIdentity(401);
        if (result.kind === "unavailable") denyIdentity(503);
        if (result.kind === "allowed") {
          if (
            result.actor.userId !== binding.actor.userId ||
            result.actor.emailVerified !== binding.actor.emailVerified
          )
            denyIdentity(503);
          permissions.add(permission);
        }
      }),
    );
    return {
      userId: binding.actor.userId,
      ...(binding.customerId ? { customerId: binding.customerId } : {}),
      permissions,
    };
  } catch (error) {
    if (error instanceof SupportError) throw error;
    denyIdentity(503);
  }
}

export function requireCrmPermission(actor: CrmActor, permission: string) {
  if (!actor.permissions.has(permission))
    throw new SupportError(
      403,
      "FORBIDDEN",
      "You do not have permission for this support operation.",
    );
}

export function requireCrmCustomerAccess(
  actor: CrmActor,
  customerId: string,
  permission = "tickets:read",
) {
  if (actor.customerId === customerId) return;
  requireCrmPermission(actor, permission);
}
