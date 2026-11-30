// Shared login fixture of Admin & Identity for the class test suite.
//
//   import { test, expect } from "./fixtures/identity";
//   test("my step", async ({ asCustomer, asStaff }) => {
//     const page = await asCustomer();          // signed in as the test customer
//     const staff = await asStaff("logistics"); // signed in as Logistics staff
//   });
//
// Each test account signs in once per worker; every later page reuses that
// session (Playwright storageState), so a test never signs in twice. API tests
// use sessionCookie(email) and send it as the Cookie header.
//
// Needs a running app with ENABLE_TEST_RESET=true and IDENTITY_TEST_PASSWORD
// (same value here and in the app). Call resetIdentity() in your setup.
import {
  test as base,
  expect,
  request as playwrightRequest,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import {
  staffEmail,
  testCustomer,
  type TestStaffModule,
} from "../../../src/features/admin-identity/utils/test-accounts";

export { expect };

export function testPassword() {
  const password = process.env.IDENTITY_TEST_PASSWORD;
  if (!password)
    throw new Error("Set IDENTITY_TEST_PASSWORD to the app's test password.");
  return password;
}

// Better Auth checks the Origin of a cookie-setting POST.
const originOf = (baseURL: string) => new URL(baseURL).origin;

export async function resetIdentity(
  request: APIRequestContext,
  baseURL: string,
) {
  const response = await request.post("/api/v1/identity/reset", {
    headers: { origin: originOf(baseURL) },
  });
  if (!response.ok())
    throw new Error(
      `Identity reset failed (${response.status()}): is ENABLE_TEST_RESET=true set on the app?`,
    );
  return (await response.json()).data as {
    accounts: { email: string; userId: string; roleId: string | null }[];
    customerId: string;
  };
}

export async function signIn(
  request: APIRequestContext,
  baseURL: string,
  email: string,
  password = testPassword(),
) {
  return request.post("/api/auth/sign-in/email", {
    headers: { origin: originOf(baseURL) },
    data: { email, password },
  });
}

// Cookie header value of a fresh session, for API-level system tests.
export async function sessionCookie(baseURL: string, email: string) {
  const request = await playwrightRequest.newContext({ baseURL });
  try {
    const response = await signIn(request, baseURL, email);
    expect(response.status(), `sign-in of ${email}`).toBe(200);
    const { cookies } = await request.storageState();
    return cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  } finally {
    await request.dispose();
  }
}

type StorageState = Awaited<ReturnType<APIRequestContext["storageState"]>>;

type IdentityFixtures = {
  asCustomer: () => Promise<Page>;
  asStaff: (module: TestStaffModule) => Promise<Page>;
};
type IdentityWorkerFixtures = {
  sessionFor: (email: string) => Promise<StorageState>;
};

export const test = base.extend<IdentityFixtures, IdentityWorkerFixtures>({
  sessionFor: [
    async ({ playwright }, provide, workerInfo) => {
      const baseURL = workerInfo.project.use.baseURL;
      if (!baseURL) throw new Error("Set use.baseURL in playwright.config.ts");
      const sessions = new Map<string, Promise<StorageState>>();
      await provide((email) => {
        let session = sessions.get(email);
        if (!session) {
          session = (async () => {
            const request = await playwright.request.newContext({ baseURL });
            try {
              const response = await signIn(request, baseURL, email);
              expect(response.status(), `sign-in of ${email}`).toBe(200);
              return await request.storageState();
            } finally {
              await request.dispose();
            }
          })();
          sessions.set(email, session);
        }
        return session;
      });
    },
    { scope: "worker" },
  ],
  asCustomer: async ({ browser, sessionFor }, provide) => {
    const contexts: BrowserContext[] = [];
    await provide(async () => {
      const context = await browser.newContext({
        storageState: await sessionFor(testCustomer.email),
      });
      contexts.push(context);
      return context.newPage();
    });
    await Promise.all(contexts.map((c) => c.close()));
  },
  asStaff: async ({ browser, sessionFor }, provide) => {
    const contexts: BrowserContext[] = [];
    await provide(async (module) => {
      const context = await browser.newContext({
        storageState: await sessionFor(staffEmail(module)),
      });
      contexts.push(context);
      return context.newPage();
    });
    await Promise.all(contexts.map((c) => c.close()));
  },
});
