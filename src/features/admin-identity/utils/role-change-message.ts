import type { RoleChangeResult } from "../types/role-admin";

export type RoleActionState =
  { status: "idle" } | { status: "success" | "error"; message: string };

// Plain-language result of a grant or revoke for the /admin/users page.
export function roleChangeMessage(
  result: RoleChangeResult,
  roleId: string,
): RoleActionState {
  switch (result.kind) {
    case "done":
      if (!result.changed) {
        return {
          status: "success",
          message:
            result.action === "grant"
              ? `The account already has the role ${roleId}. Nothing changed.`
              : `The account no longer has the role ${roleId}. Nothing changed.`,
        };
      }
      return {
        status: "success",
        message:
          result.action === "grant"
            ? `Role ${roleId} granted. It applies from the account's next request.`
            : `Role ${roleId} revoked. It stops applying from the account's next request.`,
      };
    case "unauthenticated":
      return {
        status: "error",
        message: "Your session has ended. Sign in again to change roles.",
      };
    case "forbidden":
      return {
        status: "error",
        message: "You do not have permission to change roles.",
      };
    case "invalid":
      return { status: "error", message: "Choose an account and a role." };
    case "not_found":
      return {
        status: "error",
        message:
          result.resource === "user"
            ? "This account no longer exists. Reload the list."
            : "This role does not exist. Reload the list.",
      };
    case "last_role_admin":
      return {
        status: "error",
        message:
          "This is the last account that can assign roles. Grant admin to another account first.",
      };
    case "unavailable":
      return {
        status: "error",
        message: "Roles cannot be changed right now. Try again in a moment.",
      };
  }
}
