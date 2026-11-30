import { authClient } from "../auth-client";
import {
  passwordMaxLength,
  passwordMinLength,
  signInSchema,
  signUpSchema,
  type SignInInput,
  type SignUpInput,
} from "../schemas/credentials.schema";

// Submission logic for the /login and /signup forms (pages owned by
// Storefront). Call `signInWithEmail` / `signUpWithEmail` from the form's
// submit handler and act on the outcome: navigate on "redirect", show
// `fieldErrors` next to the fields, or show `message` on the form.
// `submitSignIn` / `submitSignUp` take the Better Auth call as a parameter
// so the rules can be tested without a browser.

export type AuthCallResult = {
  error: { status: number; code?: string } | null;
};

export type FieldErrors = Partial<
  Record<"name" | "email" | "password", string>
>;

export type SubmitOutcome =
  | { kind: "redirect"; to: string }
  | { kind: "invalid"; fieldErrors: FieldErrors }
  | { kind: "error"; message: string };

export const authMessages = {
  invalidCredentials:
    "The email or password is not correct. Check both and try again.",
  // Same text whether or not the email is already registered.
  signUpFailed:
    "We could not create an account with these details. If you already have an account, sign in instead.",
  rateLimited: "Too many attempts. Wait a minute, then try again.",
  unavailable:
    "Sign-in is not available right now. Check your connection and try again.",
} as const;

function fieldErrorsOf(error: {
  issues: { path: PropertyKey[]; message: string }[];
}): FieldErrors {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (
      (field === "name" || field === "email" || field === "password") &&
      !fieldErrors[field]
    ) {
      fieldErrors[field] = issue.message;
    }
  }
  return fieldErrors;
}

function sharedFailure(status: number): SubmitOutcome | undefined {
  if (status === 429)
    return { kind: "error", message: authMessages.rateLimited };
  if (status === 0 || status >= 500) {
    return { kind: "error", message: authMessages.unavailable };
  }
  return undefined;
}

async function call(
  run: () => Promise<AuthCallResult>,
): Promise<AuthCallResult> {
  try {
    return await run();
  } catch {
    return { error: { status: 0 } };
  }
}

export async function submitSignIn(
  signIn: (input: SignInInput) => Promise<AuthCallResult>,
  values: Record<string, unknown>,
  returnPath: string,
): Promise<SubmitOutcome> {
  const parsed = signInSchema.safeParse(values);
  if (!parsed.success) {
    return { kind: "invalid", fieldErrors: fieldErrorsOf(parsed.error) };
  }
  const { error } = await call(() => signIn(parsed.data));
  if (!error) return { kind: "redirect", to: returnPath };
  return (
    sharedFailure(error.status) ?? {
      kind: "error",
      message: authMessages.invalidCredentials,
    }
  );
}

export async function submitSignUp(
  signUp: (input: SignUpInput) => Promise<AuthCallResult>,
  values: Record<string, unknown>,
  returnPath: string,
): Promise<SubmitOutcome> {
  const parsed = signUpSchema.safeParse(values);
  if (!parsed.success) {
    return { kind: "invalid", fieldErrors: fieldErrorsOf(parsed.error) };
  }
  const { error } = await call(() => signUp(parsed.data));
  if (!error) return { kind: "redirect", to: returnPath };
  if (
    error.code === "PASSWORD_TOO_SHORT" ||
    error.code === "PASSWORD_TOO_LONG"
  ) {
    return {
      kind: "invalid",
      fieldErrors: {
        password: `Use ${passwordMinLength} to ${passwordMaxLength} characters.`,
      },
    };
  }
  if (error.code === "INVALID_EMAIL") {
    return {
      kind: "invalid",
      fieldErrors: { email: "Enter a valid email address." },
    };
  }
  // Includes "user already exists": the form must not reveal that.
  return (
    sharedFailure(error.status) ?? {
      kind: "error",
      message: authMessages.signUpFailed,
    }
  );
}

// `returnPath` must come from safeReturnPath.
export function signInWithEmail(
  values: Record<string, unknown>,
  returnPath: string,
): Promise<SubmitOutcome> {
  return submitSignIn(
    (input) => authClient.signIn.email(input),
    values,
    returnPath,
  );
}

// `returnPath` must come from safeReturnPath.
export function signUpWithEmail(
  values: Record<string, unknown>,
  returnPath: string,
): Promise<SubmitOutcome> {
  return submitSignUp(
    (input) => authClient.signUp.email(input),
    values,
    returnPath,
  );
}
