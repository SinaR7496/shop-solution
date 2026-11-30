// /account rules with real Better Auth sessions against a disposable
// PostgreSQL. See identity-test-db.ts for setup.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  apiRequest,
  cookieFrom,
  pointAtTestDatabase,
  testDatabaseUrl,
} from "./identity-test-db";

pointAtTestDatabase();

describe.skipIf(!testDatabaseUrl)(
  "own account against PostgreSQL",
  async () => {
    const { auth } = await import("@/server/auth");
    const { db } = await import("@/server/db");
    const { changeOwnPassword, readOwnAccount, revokeOwnSession } =
      await import("../server/services/own-account");
    const { readShopActor } = await import("../server/services/shop-actor");

    const email = "it-own-account@example.test";
    const otherEmail = "it-own-account-other@example.test";
    const original = "original-password";
    let password = original;

    const signIn = async (who = email, pw = password) => {
      const response = await auth.handler(
        apiRequest("/api/auth/sign-in/email", {
          method: "POST",
          body: JSON.stringify({ email: who, password: pw }),
        }),
      );
      return {
        status: response.status,
        headers: new Headers({ cookie: cookieFrom(response) }),
      };
    };
    const signedIn = async (who = email, pw = password) => {
      const { status, headers } = await signIn(who, pw);
      expect(status).toBe(200);
      return headers;
    };
    const isSignedIn = async (headers: Headers) =>
      (await readShopActor(headers)).kind === "authenticated";

    beforeAll(async () => {
      await db.user.deleteMany({
        where: { email: { in: [email, otherEmail] } },
      });
      for (const who of [email, otherEmail])
        await auth.api.signUpEmail({
          body: { name: "Own account", email: who, password: original },
        });
    });
    afterAll(async () => {
      await db.user.deleteMany({
        where: { email: { in: [email, otherEmail] } },
      });
    });

    it("shows the account and its sessions without tokens", async () => {
      const first = await signedIn();
      await signedIn();
      const result = await readOwnAccount(first);
      expect(result.kind).toBe("ok");
      if (result.kind !== "ok") return;
      expect(result.account).toMatchObject({ email, emailVerified: false });
      expect(result.account.sessions.length).toBeGreaterThanOrEqual(2);
      expect(result.account.sessions.filter((s) => s.current)).toHaveLength(1);
      const tokens = (
        await db.session.findMany({ select: { token: true } })
      ).map((s) => s.token);
      const json = JSON.stringify(result);
      for (const token of tokens) expect(json).not.toContain(token);
    });

    it("is unauthenticated without a session", async () => {
      expect((await readOwnAccount(new Headers())).kind).toBe(
        "unauthenticated",
      );
      expect(
        (
          await changeOwnPassword(new Headers(), {
            currentPassword: original,
            newPassword: "another-password",
            revokeOtherSessions: false,
          })
        ).kind,
      ).toBe("unauthenticated");
    });

    it("refuses a wrong current password and keeps the old one", async () => {
      const headers = await signedIn();
      const result = await changeOwnPassword(headers, {
        currentPassword: "not-the-password",
        newPassword: "another-password",
        revokeOtherSessions: false,
      });
      expect(result.kind).toBe("wrong_password");
      expect((await signIn(email, original)).status).toBe(200);
    });

    it("rejects a too short new password before changing anything", async () => {
      const headers = await signedIn();
      const result = await changeOwnPassword(headers, {
        currentPassword: original,
        newPassword: "short",
        revokeOtherSessions: false,
      });
      expect(result).toEqual({
        kind: "invalid",
        fieldErrors: { newPassword: "Use at least 8 characters." },
      });
    });

    it("changes the password and signs out the other devices, not this one", async () => {
      const other = await signedIn();
      const current = await signedIn();
      const result = await changeOwnPassword(current, {
        currentPassword: password,
        newPassword: "changed-password",
        revokeOtherSessions: true,
      });
      expect(result.kind).toBe("changed");
      password = "changed-password";
      expect(await isSignedIn(current)).toBe(true);
      expect(await isSignedIn(other)).toBe(false);
      expect((await signIn(email, original)).status).toBe(401);
      expect((await signIn(email, password)).status).toBe(200);
    });

    it("signs out one other session, but not the current one", async () => {
      const other = await signedIn();
      const current = await signedIn();
      const account = await readOwnAccount(current);
      if (account.kind !== "ok") throw new Error("account missing");
      const currentId = account.account.sessions.find((s) => s.current)!.id;
      const otherActor = await auth.api.getSession({ headers: other });
      const otherId = otherActor!.session.id;

      expect(await revokeOwnSession(current, { sessionId: currentId })).toEqual(
        {
          kind: "current_session",
        },
      );
      expect(await revokeOwnSession(current, { sessionId: otherId })).toEqual({
        kind: "revoked",
      });
      expect(await isSignedIn(other)).toBe(false);
      expect(await isSignedIn(current)).toBe(true);
    });

    it("cannot sign out another account's session", async () => {
      const theirs = await signedIn(otherEmail, original);
      const theirId = (await auth.api.getSession({ headers: theirs }))!.session
        .id;
      const mine = await signedIn();
      expect(await revokeOwnSession(mine, { sessionId: theirId })).toEqual({
        kind: "not_found",
      });
      expect(await isSignedIn(theirs)).toBe(true);
    });
  },
);
