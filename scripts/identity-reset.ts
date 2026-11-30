// Brings the Admin & Identity test accounts to their known state.
//   pnpm identity:reset
// Needs ENABLE_TEST_RESET=true, IDENTITY_TEST_PASSWORD and DATABASE_URL (from
// the environment or .env). Refuses to run in production. Part of the shared
// class reset; see the Admin & Identity README.
import {
  seedIdentity,
  testResetEnabled,
} from "../src/features/admin-identity/server/services/identity-seed";
import { db } from "../src/server/db";

if (!testResetEnabled()) {
  console.error(
    "Refused: set ENABLE_TEST_RESET=true (never in production) to reset the test accounts.",
  );
  process.exit(2);
}

let exitCode = 0;
try {
  const { accounts, customerId } = await seedIdentity();
  for (const account of accounts)
    console.log(
      `${account.email}  user ${account.userId}  role ${account.roleId ?? "-"}`,
    );
  console.log(`Test customer record: ${customerId}`);
} catch (error) {
  console.error("Identity reset failed:", (error as Error).message);
  exitCode = 1;
} finally {
  await db.$disconnect();
}
process.exit(exitCode);
