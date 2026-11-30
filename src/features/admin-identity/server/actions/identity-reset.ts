import "server-only";
import {
  IdentitySeedConfigError,
  seedIdentity,
  testResetEnabled,
} from "../services/identity-seed";
import { identityError } from "./identity-api";

// POST /api/v1/identity/reset: brings the identity test data to its known
// state for test runs, agent runs and the live demo. It exists only when
// ENABLE_TEST_RESET=true outside production; otherwise it answers 404 as if
// the route did not exist. It touches test accounts only.
export async function handleResetRequest(): Promise<Response> {
  if (!testResetEnabled()) {
    return identityError(404, "NOT_FOUND", "Not found.");
  }
  try {
    const result = await seedIdentity();
    return Response.json(
      { data: result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof IdentitySeedConfigError) {
      return identityError(503, "IDENTITY_UNAVAILABLE", error.message);
    }
    console.error("identity reset failed", (error as Error).message);
    return identityError(
      503,
      "IDENTITY_UNAVAILABLE",
      "The identity reset failed. See the server log.",
    );
  }
}
