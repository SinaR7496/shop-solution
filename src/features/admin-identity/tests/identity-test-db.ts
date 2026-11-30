// Shared setup for the HTTP-seam tests that run real Better Auth against a
// DISPOSABLE local PostgreSQL. Tests using it are skipped unless
// ADMIN_IDENTITY_TEST_DATABASE_URL is set. They delete identity rows there.
//   docker run -d --rm --name shop-identity-pg -e POSTGRES_USER=shop \
//     -e POSTGRES_PASSWORD=shop -e POSTGRES_DB=shop_identity_api \
//     -p 127.0.0.1:55434:5432 postgres:17-alpine
//   DATABASE_URL=postgresql://shop:shop@localhost:55434/shop_identity_api pnpm db:deploy
//   ADMIN_IDENTITY_TEST_DATABASE_URL=<same URL> pnpm test identity

export const testDatabaseUrl = process.env.ADMIN_IDENTITY_TEST_DATABASE_URL;
export const appOrigin = "http://localhost:3000";

if (
  testDatabaseUrl &&
  !/^postgres(ql)?:\/\/[^@]+@(localhost|127\.0\.0\.1)[:/]/.test(testDatabaseUrl)
) {
  throw new Error("ADMIN_IDENTITY_TEST_DATABASE_URL must be a local database");
}

// db.ts and auth.ts read these on import, so set them before importing.
export function pointAtTestDatabase() {
  if (!testDatabaseUrl) return;
  process.env.DATABASE_URL = testDatabaseUrl;
  process.env.BETTER_AUTH_URL = appOrigin;
  process.env.BETTER_AUTH_SECRET ??=
    "test-only-secret-not-used-anywhere-else-0123";
}

// Turns the Set-Cookie headers of a Better Auth response into a Cookie header.
export function cookieFrom(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((line) => line.split(";")[0])
    .join("; ");
}

export function apiRequest(path: string, init: RequestInit = {}): Request {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  headers.set("origin", appOrigin);
  return new Request(`${appOrigin}${path}`, { ...init, headers });
}
