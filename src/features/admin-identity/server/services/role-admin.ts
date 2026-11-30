import "server-only";
import { z } from "zod";
import {
  listUsersSchema,
  roleAssignmentSchema,
  userListPageSize,
} from "../../schemas/role-assignment.schema";
import type {
  ListUsersResult,
  RoleChangeAction,
  RoleChangeResult,
} from "../../types/role-admin";
import { userHasPermission } from "../repositories/grant-repository";
import {
  findUsers,
  grantUserRole,
  listRoles,
  revokeUserRole,
  type RoleWriteOutcome,
} from "../repositories/role-assignment-repository";
import { auditRoleChange, type RoleChangeOutcome } from "./role-change-audit";
import { checkShopPermission } from "./shop-actor";

const fieldErrors = (error: z.ZodError) =>
  z.flattenError(error).fieldErrors as Record<string, string[]>;

// Lists accounts for /admin/users. Needs users:read; role columns need
// roles:read as well, and canAssignRoles reflects roles:assign.
export async function listUsers(
  headers: Headers,
  input: unknown,
): Promise<ListUsersResult> {
  const access = await checkShopPermission(headers, "users:read");
  if (access.kind !== "allowed") return access;
  const parsed = listUsersSchema.safeParse(input);
  if (!parsed.success) {
    return { kind: "invalid", fieldErrors: fieldErrors(parsed.error) };
  }
  const { query, page } = parsed.data;
  try {
    const userId = access.actor.userId;
    const [canReadRoles, canAssignRoles] = await Promise.all([
      userHasPermission(userId, "roles:read"),
      userHasPermission(userId, "roles:assign"),
    ]);
    const [{ users, total }, roles] = await Promise.all([
      findUsers({
        query,
        skip: (page - 1) * userListPageSize,
        take: userListPageSize,
        withRoles: canReadRoles,
      }),
      canReadRoles ? listRoles() : Promise.resolve([]),
    ]);
    return {
      kind: "ok",
      users,
      total,
      page,
      pageSize: userListPageSize,
      query,
      roles,
      canReadRoles,
      // Without roles:read the page cannot show what to revoke.
      canAssignRoles: canReadRoles && canAssignRoles,
    };
  } catch {
    return { kind: "unavailable" };
  }
}

export function grantRole(headers: Headers, input: unknown) {
  return changeRole(headers, input, "grant");
}

export function revokeRole(headers: Headers, input: unknown) {
  return changeRole(headers, input, "revoke");
}

// The actor always comes from the session in `headers`, never from `input`.
async function changeRole(
  headers: Headers,
  input: unknown,
  action: RoleChangeAction,
): Promise<RoleChangeResult> {
  const parsed = roleAssignmentSchema.safeParse(input);
  const target = parsed.success ? parsed.data : null;
  const audit = (outcome: RoleChangeOutcome, actorUserId: string | null) =>
    auditRoleChange({
      actor: { type: "user", userId: actorUserId },
      subjectUserId: target?.userId ?? null,
      roleId: target?.roleId ?? null,
      action,
      outcome,
    });

  const access = await checkShopPermission(headers, "roles:assign");
  if (access.kind !== "allowed") {
    audit(access.kind, null);
    return access;
  }
  const actorUserId = access.actor.userId;
  if (!target) {
    audit("invalid", actorUserId);
    return { kind: "invalid", fieldErrors: fieldErrors(parsed.error!) };
  }

  let outcome: RoleWriteOutcome;
  try {
    outcome =
      action === "grant"
        ? await grantUserRole(target.userId, target.roleId)
        : await revokeUserRole(target.userId, target.roleId);
  } catch {
    audit("unavailable", actorUserId);
    return { kind: "unavailable" };
  }

  if (outcome.kind !== "done") {
    audit(outcome.kind, actorUserId);
    return outcome;
  }
  audit(
    !outcome.changed ? "unchanged" : action === "grant" ? "granted" : "revoked",
    actorUserId,
  );
  return { kind: "done", action, changed: outcome.changed };
}
