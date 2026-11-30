// Permission identifiers granted through roles. The migration
// prisma/migrations/20261129120000_admin_identity_permission_catalog inserts
// exactly these rows; a test keeps both lists in sync. Add a permission with a
// new migration and a new entry here, never by editing an applied migration.
export const shopPermissions = [
  // Admin & Identity
  "users:read",
  "roles:read",
  "roles:assign",
  // Marketplace moderation (offers:approve is published and used by Search)
  "offers:approve",
  "offers:block",
  "sellers:verify",
  "sellers:suspend",
  "products:write",
  // CRM support
  "customers:read",
  "customer_notes:write",
] as const;

export type ShopPermission = (typeof shopPermissions)[number];

export type ShopActor = {
  userId: string;
  emailVerified: boolean;
};

export type ShopActorResult =
  | { kind: "authenticated"; actor: ShopActor }
  | { kind: "anonymous" }
  | { kind: "unavailable" };

export type ShopPermissionResult =
  | { kind: "allowed"; actor: ShopActor }
  | { kind: "unauthenticated" }
  | { kind: "forbidden" }
  | { kind: "unavailable" };
