import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/server/db";
import {
  passwordMaxLength,
  passwordMinLength,
} from "../../schemas/credentials.schema";
import { testAccounts, testCustomer } from "../../utils/test-accounts";
import { getOrCreateCustomer } from "./customer-provisioning";

export type SeededAccount = {
  email: string;
  userId: string;
  roleId: string | null;
};

export type IdentitySeedResult = {
  accounts: SeededAccount[];
  customerId: string;
};

export class IdentitySeedConfigError extends Error {}

// Test-only switch for the HTTP reset and the reset CLI. Never on in
// production, whatever the flag says.
export function testResetEnabled(env: NodeJS.ProcessEnv = process.env) {
  return env.ENABLE_TEST_RESET === "true" && env.NODE_ENV !== "production";
}

function testPassword(env: NodeJS.ProcessEnv) {
  const password = env.IDENTITY_TEST_PASSWORD ?? "";
  if (
    password.length < passwordMinLength ||
    password.length > passwordMaxLength
  ) {
    throw new IdentitySeedConfigError(
      `Set IDENTITY_TEST_PASSWORD (${passwordMinLength} to ${passwordMaxLength} characters) to seed the test accounts.`,
    );
  }
  return password;
}

// Brings the test accounts back to their known state: each exists, is
// verified, signs in with IDENTITY_TEST_PASSWORD and holds exactly its role
// (staff) or no role (customer); the test customer has its Customer row.
// Idempotent. User IDs stay stable across resets, so other modules' seeds can
// keep referring to them. Accounts that are not test accounts are untouched;
// existing sessions are kept.
export async function seedIdentity(
  env: NodeJS.ProcessEnv = process.env,
): Promise<IdentitySeedResult> {
  const password = testPassword(env);
  const { auth } = await import("@/server/auth");
  const context = await auth.$context;
  const passwordHash = await context.password.hash(password);

  const accounts: SeededAccount[] = [];
  for (const account of testAccounts) {
    let user = await db.user.findUnique({ where: { email: account.email } });
    if (!user) {
      await auth.api.signUpEmail({
        body: { name: account.name, email: account.email, password },
      });
      user = await db.user.findUniqueOrThrow({
        where: { email: account.email },
      });
    }
    const userId = user.id;
    await db.$transaction([
      db.user.update({
        where: { id: userId },
        data: { name: account.name, emailVerified: true },
      }),
      db.account.deleteMany({ where: { userId, providerId: "credential" } }),
      db.account.create({
        data: {
          id: randomUUID(),
          accountId: userId,
          providerId: "credential",
          userId,
          password: passwordHash,
        },
      }),
      db.userRole.deleteMany({ where: { userId } }),
      ...(account.roleId
        ? [db.userRole.create({ data: { userId, roleId: account.roleId } })]
        : []),
    ]);
    accounts.push({ email: account.email, userId, roleId: account.roleId });
  }

  const customerUser = accounts.find((a) => a.email === testCustomer.email);
  if (!customerUser) throw new Error("test customer missing after seed");
  const { customerId } = await getOrCreateCustomer(customerUser.userId);
  return { accounts, customerId };
}
