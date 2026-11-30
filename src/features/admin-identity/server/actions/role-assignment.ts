"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import {
  roleChangeMessage,
  type RoleActionState,
} from "../../utils/role-change-message";
import { grantRole, revokeRole } from "../services/role-admin";

// Thin entry point for the /admin/users row forms: `intent` is "grant" or
// "revoke". The service checks roles:assign against the session and
// validates userId and roleId.
export async function changeRoleAction(
  _previous: RoleActionState,
  formData: FormData,
): Promise<RoleActionState> {
  const intent = formData.get("intent");
  if (intent !== "grant" && intent !== "revoke") {
    return { status: "error", message: "Choose an account and a role." };
  }
  const input = {
    userId: formData.get("userId"),
    roleId: formData.get("roleId"),
  };
  const change = intent === "grant" ? grantRole : revokeRole;
  const result = await change(await headers(), input);
  if (result.kind === "done" && result.changed) revalidatePath("/admin/users");
  return roleChangeMessage(
    result,
    typeof input.roleId === "string" ? input.roleId : "",
  );
}
