import "server-only";
import {
  changePasswordSchema,
  revokeSessionSchema,
} from "../../schemas/own-account.schema";
import type {
  ChangePasswordResult,
  FieldErrors,
  OwnAccountResult,
  RevokeSessionResult,
} from "../../types/own-account";
import {
  deleteOtherSessions,
  deleteOwnSession,
  listActiveSessions,
} from "../repositories/session-repository";

// The signed-in user's own account at /account. Every operation reads the
// session from the request headers (never a user ID from input) and works
// only on that user's own data. Profile data and addresses belong to CRM.

async function readSession(headers: Headers) {
  const { auth } = await import("@/server/auth");
  return auth.api.getSession({ headers, query: { disableCookieCache: true } });
}

export async function readOwnAccount(
  headers: Headers,
): Promise<OwnAccountResult> {
  try {
    const session = await readSession(headers);
    if (!session) return { kind: "unauthenticated" };
    const sessions = await listActiveSessions(session.user.id);
    return {
      kind: "ok",
      account: {
        name: session.user.name,
        email: session.user.email,
        emailVerified: session.user.emailVerified,
        sessions: sessions.map((s) => ({
          id: s.id,
          createdAt: s.createdAt.toISOString(),
          expiresAt: s.expiresAt.toISOString(),
          userAgent: s.userAgent,
          current: s.id === session.session.id,
        })),
      },
    };
  } catch {
    return { kind: "unavailable" };
  }
}

function isInvalidPassword(error: unknown) {
  const body = (error as { body?: { code?: string } } | null)?.body;
  return body?.code === "INVALID_PASSWORD";
}

export async function changeOwnPassword(
  headers: Headers,
  input: unknown,
): Promise<ChangePasswordResult> {
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: FieldErrors = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (
        (field === "currentPassword" || field === "newPassword") &&
        !fieldErrors[field]
      )
        fieldErrors[field] = issue.message;
    }
    return { kind: "invalid", fieldErrors };
  }
  const { currentPassword, newPassword, revokeOtherSessions } = parsed.data;

  let session;
  try {
    session = await readSession(headers);
  } catch {
    return { kind: "unavailable" };
  }
  if (!session) return { kind: "unauthenticated" };

  try {
    const { auth } = await import("@/server/auth");
    // Better Auth's own revokeOtherSessions also ends the current session and
    // sets a new cookie, which a server action cannot pass on. Keep the
    // current session and end the others ourselves.
    await auth.api.changePassword({
      headers,
      body: { currentPassword, newPassword, revokeOtherSessions: false },
    });
  } catch (error) {
    if (isInvalidPassword(error)) return { kind: "wrong_password" };
    return { kind: "unavailable" };
  }

  try {
    const otherSessionsEnded = revokeOtherSessions
      ? await deleteOtherSessions(session.user.id, session.session.id)
      : 0;
    return { kind: "changed", otherSessionsEnded };
  } catch {
    // The password is changed; ending the other sessions failed.
    return { kind: "unavailable" };
  }
}

export async function revokeOwnSession(
  headers: Headers,
  input: unknown,
): Promise<RevokeSessionResult> {
  const parsed = revokeSessionSchema.safeParse(input);
  if (!parsed.success) return { kind: "not_found" };
  try {
    const session = await readSession(headers);
    if (!session) return { kind: "unauthenticated" };
    if (parsed.data.sessionId === session.session.id)
      return { kind: "current_session" };
    const revoked = await deleteOwnSession(
      session.user.id,
      parsed.data.sessionId,
    );
    return revoked ? { kind: "revoked" } : { kind: "not_found" };
  } catch {
    return { kind: "unavailable" };
  }
}
