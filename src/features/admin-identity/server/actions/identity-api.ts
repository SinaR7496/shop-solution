import "server-only";
import { z } from "zod";
import type { ShopPermission } from "../../types/shop-permission";
import { getOrCreateCustomer } from "../services/customer-provisioning";
import { checkShopPermission, readShopActor } from "../services/shop-actor";

// HTTP entry points for modules and agents outside the Next.js app. They
// forward the caller's Better Auth session cookie; Admin & Identity checks it.
// There is no shared secret. The contract is api/openapi.yaml.

export type IdentityErrorCode =
  | "INVALID_INPUT"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "IDENTITY_UNAVAILABLE";

const noStore = { "Cache-Control": "no-store" };

export function identityError(
  status: number,
  code: IdentityErrorCode,
  message: string,
): Response {
  return Response.json(
    { error: { code, message } },
    { status, headers: noStore },
  );
}

const unauthenticated = () =>
  identityError(401, "UNAUTHENTICATED", "Sign in to continue.");
const unavailable = () =>
  identityError(
    503,
    "IDENTITY_UNAVAILABLE",
    "The identity service is unavailable. Try again later.",
  );

// GET /api/v1/identity/session
export async function handleSessionRequest(request: Request) {
  const result = await readShopActor(request.headers);
  if (result.kind === "anonymous") return unauthenticated();
  if (result.kind === "unavailable") return unavailable();
  return Response.json({ data: result.actor }, { headers: noStore });
}

// GET /api/v1/identity/customer
// The signed-in user's own Customer row, created empty on first use. The user
// ID comes only from the session; query parameters, a body and any other
// header are ignored.
export async function handleCustomerRequest(request: Request) {
  const result = await readShopActor(request.headers);
  if (result.kind === "anonymous") return unauthenticated();
  if (result.kind === "unavailable") return unavailable();
  try {
    const { userId, customerId } = await getOrCreateCustomer(
      result.actor.userId,
    );
    return Response.json(
      { data: { userId, customerId } },
      { headers: noStore },
    );
  } catch (error) {
    console.error("customer lookup failed", (error as Error).message);
    return unavailable();
  }
}

const checkQuerySchema = z.object({
  permission: z.string().trim().min(1).max(100),
});

// GET /api/v1/identity/check?permission=<name>
export async function handleCheckRequest(request: Request) {
  const parsed = checkQuerySchema.safeParse({
    permission: new URL(request.url).searchParams.get("permission") ?? "",
  });
  if (!parsed.success) {
    return identityError(
      400,
      "INVALID_INPUT",
      "Query parameter permission is required.",
    );
  }
  const { permission } = parsed.data;
  // checkShopPermission validates the name at runtime: an unknown permission
  // is forbidden, never allowed.
  const result = await checkShopPermission(
    request.headers,
    permission as ShopPermission,
  );
  switch (result.kind) {
    case "allowed":
      return Response.json(
        { data: { permission, actor: result.actor } },
        { headers: noStore },
      );
    case "unauthenticated":
      return unauthenticated();
    case "forbidden":
      return identityError(
        403,
        "FORBIDDEN",
        "This account does not have the permission.",
      );
    case "unavailable":
      return unavailable();
  }
}
