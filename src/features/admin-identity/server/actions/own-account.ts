"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import type { AccountActionState } from "../../types/own-account";
import {
  changePasswordMessage,
  revokeSessionMessage,
} from "../../utils/account-message";
import { changeOwnPassword, revokeOwnSession } from "../services/own-account";

// Thin entry points for the /account forms. The services read the session
// from the request and validate the input.

export async function changePasswordAction(
  _previous: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const result = await changeOwnPassword(await headers(), {
    currentPassword: formData.get("currentPassword") ?? "",
    newPassword: formData.get("newPassword") ?? "",
    revokeOtherSessions: formData.get("revokeOtherSessions") === "on",
  });
  if (result.kind === "changed") revalidatePath("/account");
  return changePasswordMessage(result);
}

export async function revokeSessionAction(
  _previous: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const result = await revokeOwnSession(await headers(), {
    sessionId: formData.get("sessionId") ?? "",
  });
  if (result.kind === "revoked" || result.kind === "not_found")
    revalidatePath("/account");
  return revokeSessionMessage(result);
}
