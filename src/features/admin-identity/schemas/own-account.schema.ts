import { z } from "zod";
import { passwordMaxLength, passwordMinLength } from "./credentials.schema";

// Server-side rules for the /account forms. Better Auth checks the current
// password and the length again.
export const changePasswordSchema = z.object({
  currentPassword: z
    .string()
    .min(1, "Enter your current password.")
    .max(passwordMaxLength, "Enter your current password."),
  newPassword: z
    .string()
    .min(passwordMinLength, `Use at least ${passwordMinLength} characters.`)
    .max(passwordMaxLength, `Use at most ${passwordMaxLength} characters.`),
  // A checkbox sends "on" when ticked and nothing otherwise.
  revokeOtherSessions: z.boolean(),
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const revokeSessionSchema = z.object({
  sessionId: z.string().trim().min(1).max(200),
});
