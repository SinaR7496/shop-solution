// Story step a: "The user logs in once, centrally." Every module accepts the
// session; no second login anywhere. Module tests of Admin & Identity.
//
// Run against an app started with ENABLE_TEST_RESET=true,
// IDENTITY_TEST_PASSWORD and LOGISTICS_STAFF_EMAILS=staff-logistics@test.local
// (see the Admin & Identity README, "Verification"), and set IDENTITY_E2E=1.
import type { Page } from "@playwright/test";
import { expect, resetIdentity, signIn, test } from "./fixtures/identity";
import {
  staffEmail,
  testCustomer,
} from "../../src/features/admin-identity/utils/test-accounts";

// Opt-in: needs a database and the test variables, which CI does not provide.
test.skip(
  process.env.IDENTITY_E2E !== "1",
  "Set IDENTITY_E2E=1 against an app with ENABLE_TEST_RESET=true (Admin & Identity README).",
);

test.beforeAll(async ({ request, baseURL }) => {
  await resetIdentity(request, baseURL!);
});

test("one sign-in is accepted by Admin & Identity and Logistics", async ({
  asStaff,
}) => {
  const page = await asStaff("logistics");

  // Admin & Identity: the session is accepted; the account just lacks the
  // permission, so there is no redirect to a login page.
  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/admin\/users$/);
  await expect(page.getByRole("heading", { name: "No access" })).toBeVisible();

  const session = await page.request.get("/api/v1/identity/session");
  expect(session.status()).toBe(200);
  const actor = (await session.json()).data;
  expect(actor.emailVerified).toBe(true);

  // Logistics accepts the same session without a second login.
  const logistics = await page.request.get("/api/v1/logistics/session");
  expect((await logistics.json()).user).toEqual({
    email: staffEmail("logistics"),
    demo: false,
  });
});

test("staff with the permission see the back office with the same session", async ({
  asStaff,
}) => {
  const page = await asStaff("admin-identity");
  await page.goto("/admin/users");
  await expect(
    page.getByRole("heading", { name: "Accounts and roles" }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: testCustomer.email, exact: true }),
  ).toBeVisible();

  const check = await page.request.get(
    "/api/v1/identity/check?permission=roles:assign",
  );
  expect(check.status()).toBe(200);
});

test("the customer's session is accepted but grants no staff permission", async ({
  asCustomer,
}) => {
  const page = await asCustomer();
  expect((await page.request.get("/api/v1/identity/session")).status()).toBe(
    200,
  );
  const check = await page.request.get(
    "/api/v1/identity/check?permission=users:read",
  );
  expect(check.status()).toBe(403);
  expect((await check.json()).error.code).toBe("FORBIDDEN");
});

test("without a session, protected areas ask for the login", async ({
  page,
}) => {
  const session = await page.request.get("/api/v1/identity/session");
  expect(session.status()).toBe(401);
  expect((await session.json()).error.code).toBe("UNAUTHENTICATED");

  const response = await page.request.get("/admin/users", {
    maxRedirects: 0,
  });
  expect(response.status()).toBeGreaterThanOrEqual(300);
  expect(response.status()).toBeLessThan(400);
  expect(response.headers().location).toBe("/login?next=%2Fadmin%2Fusers");
});

test("a wrong password is refused and creates no session", async ({
  page,
  baseURL,
}) => {
  const response = await signIn(
    page.request,
    baseURL!,
    testCustomer.email,
    "not-the-password",
  );
  expect(response.status()).toBe(401);
  expect((await page.request.get("/api/v1/identity/session")).status()).toBe(
    401,
  );
});

// The shared /login page belongs to Storefront and is built with Admin &
// Identity's helpers. These tests run as soon as the page exists.
test.describe("shared login page", () => {
  test.beforeEach(async ({ request }) => {
    const login = await request.get("/login");
    test.skip(
      login.status() === 404,
      "Storefront's /login page is not merged yet",
    );
  });

  // The page layout has more email fields (e.g. the footer newsletter), so
  // every lookup is scoped to the form that holds the sign-in button.
  const signInForm = (page: Page) =>
    page
      .locator("form")
      .filter({ has: page.getByRole("button", { name: /sign in|log ?in/i }) });

  test("signs in once and returns to the requested page", async ({ page }) => {
    await page.goto("/login?next=%2Fadmin%2Fusers");
    const form = signInForm(page);
    await form.getByLabel(/email/i).fill(staffEmail("admin-identity"));
    await form
      .getByLabel(/^password/i)
      .fill(process.env.IDENTITY_TEST_PASSWORD ?? "");
    await form.getByRole("button", { name: /sign in|log ?in/i }).click();
    await expect(page).toHaveURL(/\/admin\/users$/);
    await expect(
      page.getByRole("heading", { name: "Accounts and roles" }),
    ).toBeVisible();
  });

  test("shows an error for a wrong password", async ({ page }) => {
    await page.goto("/login");
    const form = signInForm(page);
    await form.getByLabel(/email/i).fill(testCustomer.email);
    await form.getByLabel(/^password/i).fill("not-the-password");
    await form.getByRole("button", { name: /sign in|log ?in/i }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });
});
