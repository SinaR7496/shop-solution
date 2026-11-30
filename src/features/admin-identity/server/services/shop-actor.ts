import "server-only";
import { z } from "zod";
import {
  shopPermissions,
  type ShopActorResult,
  type ShopPermission,
  type ShopPermissionResult,
} from "../../types/shop-permission";
import { userHasPermission } from "../repositories/grant-repository";

const permissionSchema = z.enum(shopPermissions);

// Reads the Better Auth session from the request headers. The cookie cache is
// skipped so a revoked or expired session is seen at once. The session token
// is never returned to the caller.
export async function readShopActor(
  headers: Headers,
): Promise<ShopActorResult> {
  let session;
  try {
    // Loaded on first use: importing this entry point (e.g. from a static
    // page) must not start Better Auth, which needs BETTER_AUTH_SECRET.
    const { auth } = await import("@/server/auth");
    session = await auth.api.getSession({
      headers,
      query: { disableCookieCache: true },
    });
  } catch {
    return { kind: "unavailable" };
  }
  if (!session) return { kind: "anonymous" };
  return {
    kind: "authenticated",
    actor: {
      userId: session.user.id,
      emailVerified: session.user.emailVerified,
    },
  };
}

// Server-side permission check for protected pages, actions and APIs. Fails
// closed: an unknown permission name is forbidden, a database error is
// unavailable. Resource ownership (own seller, own order) stays the
// caller's check.
export async function checkShopPermission(
  headers: Headers,
  permission: ShopPermission,
): Promise<ShopPermissionResult> {
  const actorResult = await readShopActor(headers);
  if (actorResult.kind === "anonymous") return { kind: "unauthenticated" };
  if (actorResult.kind === "unavailable") return { kind: "unavailable" };
  const parsed = permissionSchema.safeParse(permission);
  if (!parsed.success) return { kind: "forbidden" };
  try {
    const allowed = await userHasPermission(
      actorResult.actor.userId,
      parsed.data,
    );
    return allowed
      ? { kind: "allowed", actor: actorResult.actor }
      : { kind: "forbidden" };
  } catch {
    return { kind: "unavailable" };
  }
}
