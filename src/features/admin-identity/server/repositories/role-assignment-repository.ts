import "server-only";
import { db } from "@/server/db";
import type { RoleSummary, UserListItem } from "../../types/role-admin";

// Every role change takes this transaction-level advisory lock, so two
// concurrent revokes cannot both pass the "last roles:assign holder" check.
export const roleChangeLockKey = 0x41_49_44_52; // "AIDR"
const roleAdminPermission = "roles:assign";

export type RoleWriteOutcome =
  | { kind: "done"; changed: boolean }
  | { kind: "not_found"; resource: "user" | "role" }
  | { kind: "last_role_admin" };

class LastRoleAdminError extends Error {}

export async function findUsers(input: {
  query: string;
  skip: number;
  take: number;
  withRoles: boolean;
}): Promise<{ users: UserListItem[]; total: number }> {
  const where = input.query
    ? { email: { contains: input.query, mode: "insensitive" as const } }
    : {};
  const [rows, total] = await db.$transaction([
    db.user.findMany({
      where,
      orderBy: [{ email: "asc" }, { id: "asc" }],
      skip: input.skip,
      take: input.take,
      select: {
        id: true,
        email: true,
        name: true,
        roleAssignments: input.withRoles
          ? { select: { roleId: true }, orderBy: { roleId: "asc" } }
          : false,
      },
    }),
    db.user.count({ where }),
  ]);
  return {
    total,
    users: rows.map((row) => ({
      id: row.id,
      email: row.email,
      name: row.name,
      ...(input.withRoles
        ? { roleIds: row.roleAssignments.map((r) => r.roleId) }
        : {}),
    })),
  };
}

export async function listRoles(): Promise<RoleSummary[]> {
  return db.role.findMany({
    orderBy: { id: "asc" },
    select: { id: true, description: true },
  });
}

export async function findUserIdByEmail(email: string) {
  const user = await db.user.findUnique({
    where: { email },
    select: { id: true },
  });
  return user?.id ?? null;
}

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

async function lockAndCheck(
  tx: Tx,
  userId: string,
  roleId: string,
): Promise<"user" | "role" | null> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${roleChangeLockKey}::bigint)`;
  const [user, role] = await Promise.all([
    tx.user.findUnique({ where: { id: userId }, select: { id: true } }),
    tx.role.findUnique({ where: { id: roleId }, select: { id: true } }),
  ]);
  if (!user) return "user";
  if (!role) return "role";
  return null;
}

// Idempotent: granting an existing role changes nothing.
export async function grantUserRole(
  userId: string,
  roleId: string,
): Promise<RoleWriteOutcome> {
  return db.$transaction(async (tx) => {
    const missing = await lockAndCheck(tx, userId, roleId);
    if (missing) return { kind: "not_found", resource: missing };
    const { count } = await tx.userRole.createMany({
      data: [{ userId, roleId }],
      skipDuplicates: true,
    });
    return { kind: "done", changed: count > 0 };
  });
}

// Refuses (and rolls back) a revoke that would leave no account holding
// roles:assign. Revoking a role the user does not hold changes nothing.
export async function revokeUserRole(
  userId: string,
  roleId: string,
): Promise<RoleWriteOutcome> {
  try {
    return await db.$transaction(async (tx) => {
      const missing = await lockAndCheck(tx, userId, roleId);
      if (missing) return { kind: "not_found", resource: missing };
      const { count } = await tx.userRole.deleteMany({
        where: { userId, roleId },
      });
      if (count === 0) return { kind: "done", changed: false };
      const holders = await tx.user.count({
        where: {
          roleAssignments: {
            some: {
              role: {
                permissions: { some: { permissionId: roleAdminPermission } },
              },
            },
          },
        },
      });
      if (holders === 0) throw new LastRoleAdminError();
      return { kind: "done", changed: true };
    });
  } catch (error) {
    if (error instanceof LastRoleAdminError) return { kind: "last_role_admin" };
    throw error;
  }
}
