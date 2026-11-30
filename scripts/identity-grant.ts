// First-admin bootstrap: grants a role to an existing account.
//   pnpm identity:grant <email> <role>
// Run only by whoever has access to the target database (DATABASE_URL from
// the environment or .env). Idempotent: a second run changes nothing.
import { bootstrapGrant } from "../src/features/admin-identity/server/services/bootstrap-grant";
import { db } from "../src/server/db";

const [email, roleId] = process.argv.slice(2);
if (!email || !roleId) {
  console.error("Usage: pnpm identity:grant <email> <role>");
  process.exit(2);
}

let exitCode = 0;
try {
  const result = await bootstrapGrant(email, roleId);
  switch (result.kind) {
    case "granted":
      console.log(
        `Granted role "${result.roleId}" to ${email} (user ${result.userId}).`,
      );
      break;
    case "unchanged":
      console.log(
        `Unchanged: ${email} (user ${result.userId}) already has role "${result.roleId}".`,
      );
      break;
    case "invalid":
      console.error(result.message);
      exitCode = 2;
      break;
    case "not_found":
      console.error(
        result.resource === "user"
          ? `No account with email ${email}. Sign up first, then run this again.`
          : `Unknown role "${roleId}". Existing roles are listed in the Admin & Identity README.`,
      );
      exitCode = 1;
      break;
  }
} catch (error) {
  console.error("Database error:", (error as Error).message);
  exitCode = 1;
} finally {
  await db.$disconnect();
}
process.exit(exitCode);
