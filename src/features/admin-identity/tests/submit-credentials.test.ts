import { describe, expect, it, vi } from "vitest";

const signInEmail = vi.fn();
const signUpEmail = vi.fn();
vi.mock("../auth-client", () => ({
  authClient: {
    signIn: { email: signInEmail },
    signUp: { email: signUpEmail },
  },
}));

const {
  authMessages,
  signInWithEmail,
  signUpWithEmail,
  submitSignIn,
  submitSignUp,
} = await import("../utils/submit-credentials");
type AuthCallResult = import("../utils/submit-credentials").AuthCallResult;

const ok = async (): Promise<AuthCallResult> => ({ error: null });
const fails =
  (status: number, code?: string) => async (): Promise<AuthCallResult> => ({
    error: { status, code },
  });

const signInValues = { email: " ada@example.test ", password: "pw" };
const signUpValues = {
  name: " Ada ",
  email: "ada@example.test",
  password: "correct horse",
};

describe("submitSignIn", () => {
  it("signs in with trimmed input and redirects to the return path", async () => {
    const signIn = vi.fn(ok);
    const outcome = await submitSignIn(signIn, signInValues, "/cart");
    expect(signIn).toHaveBeenCalledWith({
      email: "ada@example.test",
      password: "pw",
    });
    expect(outcome).toEqual({ kind: "redirect", to: "/cart" });
  });

  it("stays on the form with a generic message for a wrong password", async () => {
    const outcome = await submitSignIn(
      fails(401, "INVALID_EMAIL_OR_PASSWORD"),
      signInValues,
      "/cart",
    );
    expect(outcome).toEqual({
      kind: "error",
      message: authMessages.invalidCredentials,
    });
  });

  it("does not call Better Auth when fields are missing", async () => {
    const signIn = vi.fn(ok);
    const outcome = await submitSignIn(
      signIn,
      { email: "not-an-email", password: "" },
      "/",
    );
    expect(signIn).not.toHaveBeenCalled();
    expect(outcome).toEqual({
      kind: "invalid",
      fieldErrors: {
        email: "Enter a valid email address.",
        password: "Enter your password.",
      },
    });
  });

  it("reports rate limiting and outages separately from wrong credentials", async () => {
    expect(await submitSignIn(fails(429), signInValues, "/")).toEqual({
      kind: "error",
      message: authMessages.rateLimited,
    });
    expect(await submitSignIn(fails(503), signInValues, "/")).toEqual({
      kind: "error",
      message: authMessages.unavailable,
    });
    const offline = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    expect(await submitSignIn(offline, signInValues, "/")).toEqual({
      kind: "error",
      message: authMessages.unavailable,
    });
  });
});

describe("submitSignUp", () => {
  it("creates the account and redirects to the return path", async () => {
    const signUp = vi.fn(ok);
    const outcome = await submitSignUp(signUp, signUpValues, "/products/1");
    expect(signUp).toHaveBeenCalledWith({
      name: "Ada",
      email: "ada@example.test",
      password: "correct horse",
    });
    expect(outcome).toEqual({ kind: "redirect", to: "/products/1" });
  });

  it("does not reveal that the email is already registered", async () => {
    const existing = await submitSignUp(
      fails(422, "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"),
      signUpValues,
      "/",
    );
    const otherFailure = await submitSignUp(
      fails(400, "FAILED_TO_CREATE_USER"),
      signUpValues,
      "/",
    );
    expect(existing).toEqual({
      kind: "error",
      message: authMessages.signUpFailed,
    });
    expect(otherFailure).toEqual(existing);
  });

  it("rejects a short password before calling Better Auth", async () => {
    const signUp = vi.fn(ok);
    const outcome = await submitSignUp(
      signUp,
      { ...signUpValues, password: "short" },
      "/",
    );
    expect(signUp).not.toHaveBeenCalled();
    expect(outcome).toEqual({
      kind: "invalid",
      fieldErrors: { password: "Use at least 8 characters." },
    });
  });

  it("maps a server-side password rule to the password field", async () => {
    const outcome = await submitSignUp(
      fails(400, "PASSWORD_TOO_SHORT"),
      signUpValues,
      "/",
    );
    expect(outcome).toEqual({
      kind: "invalid",
      fieldErrors: { password: "Use 8 to 128 characters." },
    });
  });
});

describe("authClient wrappers", () => {
  it("signInWithEmail calls authClient.signIn.email", async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null });
    const outcome = await signInWithEmail(signInValues, "/cart");
    expect(signInEmail).toHaveBeenCalledWith({
      email: "ada@example.test",
      password: "pw",
    });
    expect(outcome).toEqual({ kind: "redirect", to: "/cart" });
  });

  it("signUpWithEmail calls authClient.signUp.email and stays generic", async () => {
    signUpEmail.mockResolvedValue({
      data: null,
      error: { status: 422, code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" },
    });
    const outcome = await signUpWithEmail(signUpValues, "/");
    expect(signUpEmail).toHaveBeenCalledWith({
      name: "Ada",
      email: "ada@example.test",
      password: "correct horse",
    });
    expect(outcome).toEqual({
      kind: "error",
      message: authMessages.signUpFailed,
    });
  });
});
