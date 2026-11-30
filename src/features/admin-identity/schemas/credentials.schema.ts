import { z } from "zod";

// Browser-side checks that give field feedback before calling Better Auth.
// Better Auth validates again on the server (email format, password length
// 8 to 128, the library defaults in src/server/auth.ts).
export const passwordMinLength = 8;
export const passwordMaxLength = 128;

export const signInSchema = z.object({
  email: z.string().trim().pipe(z.email("Enter a valid email address.")),
  password: z.string().min(1, "Enter your password."),
});
export type SignInInput = z.infer<typeof signInSchema>;

export const signUpSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter your name.")
    .max(100, "Use at most 100 characters."),
  email: z.string().trim().pipe(z.email("Enter a valid email address.")),
  password: z
    .string()
    .min(passwordMinLength, `Use at least ${passwordMinLength} characters.`)
    .max(passwordMaxLength, `Use at most ${passwordMaxLength} characters.`),
});
export type SignUpInput = z.infer<typeof signUpSchema>;
