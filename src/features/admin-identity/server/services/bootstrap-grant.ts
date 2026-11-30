import "server-only";
import { z } from "zod";
import { bootstrapGrantSchema } from "../../schemas/role-assignment.schema";
import {
  findUserIdByEmail,
  grantUserRole,
} from "../repositories/role-assignment-repository";
import { auditRoleChange } from "./role-change-audit";

export type BootstrapGrantResult =
  | { kind: "granted"; userId: string; roleId: string }
  | { kind: "unchanged"; userId: string; roleId: string }
  | { kind: "invalid"; message: string }
  | { kind: "not_found"; resource: "user" | "role" };

// First-admin bootstrap behind `pnpm identity:grant <email> <role>`. There is
// no session: database access is the authority, so this is NOT exported from
// server/index.ts and must never be called from a page, action or API.
// Idempotent: a second run with the same input changes nothing.
export async function bootstrapGrant(
  email: unknown,
  roleId: unknown,
): Promise<BootstrapGrantResult> {
  const parsed = bootstrapGrantSchema.safeParse({ email, roleId });
  if (!parsed.success) {
    return { kind: "invalid", message: z.prettifyError(parsed.error) };
  }
  const userId = await findUserIdByEmail(parsed.data.email);
  const audit = (outcome: "granted" | "unchanged" | "not_found") =>
    auditRoleChange({
      actor: { type: "operator" },
      subjectUserId: userId,
      roleId: parsed.data.roleId,
      action: "grant",
      outcome,
    });
  if (!userId) {
    audit("not_found");
    return { kind: "not_found", resource: "user" };
  }
  const outcome = await grantUserRole(userId, parsed.data.roleId);
  if (outcome.kind === "not_found") {
    audit("not_found");
    return outcome;
  }
  if (outcome.kind !== "done") throw new Error("unexpected grant outcome");
  const kind = outcome.changed ? "granted" : "unchanged";
  audit(kind);
  return { kind, userId, roleId: parsed.data.roleId };
}
