import "server-only";
import type { RoleChangeAction } from "../../types/role-admin";

export type RoleChangeOutcome =
  | "granted"
  | "revoked"
  | "unchanged"
  | "unauthenticated"
  | "forbidden"
  | "invalid"
  | "not_found"
  | "last_role_admin"
  | "unavailable";

export type RoleChangeAuditEntry = {
  // `operator` is the bootstrap CLI, run by whoever has database access.
  actor: { type: "user"; userId: string | null } | { type: "operator" };
  subjectUserId: string | null;
  roleId: string | null;
  action: RoleChangeAction;
  outcome: RoleChangeOutcome;
};

// One structured log line per role change attempt. Holds IDs only, no email,
// name or session data. There is no audit table yet.
export function auditRoleChange(entry: RoleChangeAuditEntry) {
  console.info(
    JSON.stringify({
      event: "admin_identity.role_change",
      at: new Date().toISOString(),
      ...entry,
    }),
  );
}
