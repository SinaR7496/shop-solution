import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import {
  expect,
  test,
  request as playwrightRequest,
  type APIRequestContext,
  type APIResponse,
  type Browser,
  type BrowserContext,
} from "@playwright/test";
import { PrismaClient } from "../../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { crmTestDatabase, resetCrm } from "../../scripts/reset-crm.mjs";

// This is native-session/PostgreSQL CRM evidence. The order owner below is
// explicitly a proposal-shaped fixture, not the real Storefront implementation.
const baseURL = "http://127.0.0.1:3110";
const testDatabase = crmTestDatabase(
  process.env.CRM_TEST_DATABASE_URL,
  process.env.DATABASE_URL ?? "postgresql://shop:shop@localhost:5432/shop",
);
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: testDatabase }),
});

type FixtureOrder = {
  orderId: string;
  customerId: string;
  placedAt: string;
  items: Record<string, unknown>[];
  total: number;
};
const orders = new Map<string, FixtureOrder[]>();
const owner = createServer((req, res) => {
  const match = /^\/api\/v1\/customers\/([^/]+)\/orders$/.exec(req.url ?? "");
  const data = match ? orders.get(decodeURIComponent(match[1])) : undefined;
  res.writeHead(data ? 200 : 404, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data ? { data } : { error: { code: "NOT_FOUND" } }));
});

type Account = {
  userId: string;
  customerId?: string;
  state: Awaited<ReturnType<APIRequestContext["storageState"]>>;
  email: string;
  password: string;
};
let customer: Account;
let staff: Account;
let unbound: Account;
const createdUsers: string[] = [];
const contexts: BrowserContext[] = [];
const origin = { Origin: baseURL };
const customerPath = (id: string) => `/api/v1/crm/customers/${id}`;

async function signUp(name: string, bindCustomer: boolean): Promise<Account> {
  const api = await playwrightRequest.newContext({ baseURL });
  const email = `crm-${randomUUID()}@test.local`;
  const password = randomBytes(24).toString("base64url");
  try {
    const response = await api.post("/api/auth/sign-up/email", {
      headers: origin,
      data: { name, email, password },
    });
    expect(response.status(), "Native Better Auth sign-up must succeed").toBe(
      200,
    );
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    createdUsers.push(user.id);
    const profile = bindCustomer
      ? await db.customer.create({
          data: { userId: user.id, displayName: name },
        })
      : undefined;
    if (profile)
      orders.set(profile.id, [
        {
          orderId: `owner-order-${profile.id}`,
          customerId: profile.id,
          placedAt: "2026-01-01T09:00:00.000Z",
          items: [{ productId: "M1", quantity: 1 }],
          total: 2500,
        },
      ]);
    return {
      userId: user.id,
      ...(profile ? { customerId: profile.id } : {}),
      state: await api.storageState(),
      email,
      password,
    };
  } finally {
    await api.dispose();
  }
}

async function accountContext(browser: Browser, account: Account) {
  const context = await browser.newContext({
    baseURL,
    storageState: account.state,
    recordVideo: { dir: "test-results/crm/videos" },
    viewport: { width: 1280, height: 900 },
  });
  contexts.push(context);
  return context;
}

async function createQuestion(api: APIRequestContext, body: string) {
  const response = await api.post(
    `${customerPath(customer.customerId!)}/tickets`,
    {
      headers: origin,
      data: {
        kind: "order_question",
        orderId: orders.get(customer.customerId!)![0].orderId,
        body,
      },
    },
  );
  expect(response.status()).toBe(201);
  return (await response.json()).data as { id: string; customerId: string };
}

async function seedHistory() {
  const source = `/crm-native-e2e/${randomUUID()}`;
  const orderId = orders.get(customer.customerId!)![0].orderId;
  const sale = {
    specversion: "1.0",
    source,
    id: "sale",
    type: "order.placed",
    time: "2026-01-01T09:00:00.000Z",
    data: { orderId, customerId: customer.customerId!, items: [], total: 2500 },
  };
  const shipment = {
    specversion: "1.0",
    source,
    id: "shipment",
    type: "shipment.dispatched",
    time: "2026-01-01T09:05:00.000Z",
    data: {
      orderId,
      shipmentId: "fixture-shipment",
      carrier: "Fixture",
      trackingNumber: "fixture-tracking",
    },
  };
  await db.crmReceivedEvent.create({
    data: { source, eventId: sale.id, event: sale },
  });
  await db.crmReceivedEvent.create({
    data: { source, eventId: shipment.id, event: shipment },
  });
  await expect(
    db.crmReceivedEvent.create({
      data: { source, eventId: sale.id, event: sale },
    }),
  ).rejects.toMatchObject({ code: "P2002" });
  expect(await db.crmReceivedEvent.count({ where: { source } })).toBe(2);
}

test.beforeAll(async () => {
  await new Promise<void>((resolve, reject) => {
    owner.once("error", reject);
    owner.listen(3111, "127.0.0.1", resolve);
  });
  await db.$connect();
  customer = await signUp("CRM native Ada", true);
  staff = await signUp("CRM native staff", true);
  unbound = await signUp("CRM unbound account", false);
  await db.userRole.create({
    data: { userId: staff.userId, roleId: "crm_staff" },
  });
});

test.beforeEach(async () => {
  await resetCrm(testDatabase);
  // Restore this test fixture's role if another test removed it. No production
  // operation or reset provisions a user, customer or grant.
  await db.userRole.upsert({
    where: { userId_roleId: { userId: staff.userId, roleId: "crm_staff" } },
    create: { userId: staff.userId, roleId: "crm_staff" },
    update: {},
  });
});

test.afterEach(async () => {
  await Promise.all(contexts.splice(0).map((context) => context.close()));
});

test.afterAll(async () => {
  try {
    await resetCrm(testDatabase);
    await db.customer.deleteMany({ where: { userId: { in: createdUsers } } });
    await db.user.deleteMany({ where: { id: { in: createdUsers } } });
  } finally {
    await db.$disconnect();
    await new Promise<void>((resolve) => owner.close(() => resolve()));
  }
});

test("native customer question, staff reply and private notes survive owning-API reads", async ({
  browser,
}, testInfo) => {
  await seedHistory();
  const customerContext = await accountContext(browser, customer);
  const customerPage = await customerContext.newPage();
  const question = `Native CRM question ${randomUUID()}`;
  const reply = `Native staff reply ${randomUUID()}`;
  const note = `Internal CRM note ${randomUUID()}`;
  await customerPage.goto("/account/support");
  await expect(
    customerPage.getByRole("heading", { name: "Your support", exact: true }),
  ).toBeVisible();
  await customerPage
    .getByLabel("Order reference")
    .fill(orders.get(customer.customerId!)![0].orderId);
  await customerPage.getByLabel("Question or report").fill(question);
  await customerPage
    .getByRole("button", { name: "Save question or report" })
    .click();
  await expect(
    customerPage.getByRole("status").filter({ hasText: "Question saved." }),
  ).toBeVisible();
  const readTickets = await customerContext.request.get(
    `${customerPath(customer.customerId!)}/tickets`,
  );
  expect(readTickets.status()).toBe(200);
  expect(readTickets.headers()["cache-control"]).toContain("no-store");
  const tickets = (await readTickets.json()).data;
  expect(tickets).toHaveLength(1);
  expect(tickets[0]).toMatchObject({
    customerId: customer.customerId,
    body: question,
  });
  const ticketId = tickets[0].id as string;

  const staffContext = await accountContext(browser, staff);
  const staffPage = await staffContext.newPage();
  await staffPage.goto("/crm");
  await staffPage.getByLabel("Customer name or ID").fill(customer.customerId!);
  await staffPage.getByRole("button", { name: "Find customer" }).click();
  await staffPage
    .getByRole("region", { name: "Customer results" })
    .getByRole("link")
    .click();
  await staffPage.getByLabel("Internal note").fill(note);
  await staffPage.getByRole("button", { name: "Save internal note" }).click();
  await expect(
    staffPage.getByRole("status").filter({ hasText: "Internal note saved." }),
  ).toBeVisible();
  await staffPage.getByRole("link", { name: question, exact: true }).click();
  await staffPage.getByLabel("Reply", { exact: true }).fill(reply);
  await staffPage
    .getByRole("button", { name: "Save reply", exact: true })
    .click();
  await expect(
    staffPage.getByRole("status").filter({ hasText: "Reply saved." }),
  ).toBeVisible();
  await staffPage.reload();
  await expect(staffPage.getByText(reply, { exact: true })).toBeVisible();

  const readReplies = await customerContext.request.get(
    `/api/v1/crm/tickets/${ticketId}/replies`,
  );
  expect(readReplies.status()).toBe(200);
  expect((await readReplies.json()).data).toMatchObject([
    { ticketId, authorId: staff.userId, body: reply },
  ]);
  const readHistory = await customerContext.request.get(
    `${customerPath(customer.customerId!)}/timeline`,
  );
  expect(readHistory.status()).toBe(200);
  const history = (await readHistory.json()).data;
  expect(history.map((entry: { type: string }) => entry.type)).toEqual([
    "order.placed",
    "shipment.dispatched",
    "ticket.created",
    "ticket.replied",
  ]);
  expect(
    history.every(
      (entry: { customerId: string }) =>
        entry.customerId === customer.customerId,
    ),
  ).toBe(true);
  expect(JSON.stringify(history)).not.toContain(note);
  expect(
    (
      await customerContext.request.get(
        `${customerPath(customer.customerId!)}/notes`,
      )
    ).status(),
  ).toBe(403);
  await customerPage.goto(`/crm/tickets/${ticketId}`);
  await expect(customerPage.getByText(reply, { exact: true })).toBeVisible();
  await expect(customerPage.getByLabel("Reply", { exact: true })).toHaveCount(
    0,
  );
  await customerPage.goto("/account/support");
  await expect(
    customerPage
      .getByRole("region", { name: "Customer history" })
      .getByText(reply, { exact: true }),
  ).toBeVisible();
  await expect(customerPage.getByText(note, { exact: true })).toHaveCount(0);
  await customerPage.screenshot({
    path: testInfo.outputPath("native-support-desktop.png"),
    fullPage: true,
  });
  await customerPage.setViewportSize({ width: 390, height: 844 });
  await expect(
    customerPage.getByRole("heading", { name: "Your support", exact: true }),
  ).toBeVisible();
  expect(
    await customerPage.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await customerPage.screenshot({
    path: testInfo.outputPath("native-support-mobile.png"),
    fullPage: true,
  });
});

test("native sessions enforce customer isolation, staff-only operations and same origin", async ({
  browser,
  request,
}) => {
  const ownContext = await accountContext(browser, customer);
  const foreignContext = await accountContext(browser, staff);
  const ticket = await createQuestion(
    foreignContext.request,
    "Customer isolation check",
  );
  expect(
    (
      await foreignContext.request.get(
        `${customerPath(customer.customerId!)}/tickets`,
      )
    ).status(),
  ).toBe(200);
  await db.userRole.delete({
    where: { userId_roleId: { userId: staff.userId, roleId: "crm_staff" } },
  });
  for (const path of [
    `${customerPath(customer.customerId!)}/tickets`,
    `${customerPath(customer.customerId!)}/timeline`,
    `/api/v1/crm/tickets/${ticket.id}`,
    `/api/v1/crm/tickets/${ticket.id}/replies`,
  ])
    expect((await foreignContext.request.get(path)).status()).toBe(403);
  expect(
    (
      await ownContext.request.post(
        `/api/v1/crm/tickets/${ticket.id}/replies`,
        { headers: origin, data: { body: "Forged staff reply" } },
      )
    ).status(),
  ).toBe(403);
  expect(
    (
      await ownContext.request.post(
        `${customerPath(customer.customerId!)}/notes`,
        { headers: origin, data: { body: "Forged internal note" } },
      )
    ).status(),
  ).toBe(403);
  expect(
    (await ownContext.request.get("/api/v1/crm/customers?q=CRM")).status(),
  ).toBe(403);
  expect(
    (
      await ownContext.request.post(
        `${customerPath(customer.customerId!)}/tickets`,
        {
          headers: { Origin: "https://attacker.test" },
          data: {
            kind: "order_question",
            orderId: orders.get(customer.customerId!)![0].orderId,
            body: "Cross-origin write",
          },
        },
      )
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.get(`${customerPath(customer.customerId!)}/tickets`)
    ).status(),
  ).toBe(401);
  expect(await db.crmSupportTicket.count()).toBe(1);
  expect(await db.crmSupportReply.count()).toBe(0);
  expect(await db.crmCustomerNote.count()).toBe(0);
});

test("unknown orders and unverified purchase attempts fail visibly without partial records", async ({
  browser,
}) => {
  const context = await accountContext(browser, customer);
  const page = await context.newPage();
  await page.goto("/account/support");
  await page.getByLabel("Order reference").fill("unknown-order");
  await page.getByLabel("Question or report").fill("Please find my order.");
  await page.getByRole("button", { name: "Save question or report" }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "The requested record was not found." }),
  ).toBeVisible();
  await expect(page.getByLabel("Order reference")).toHaveValue("unknown-order");
  await expect(page.getByLabel("Question or report")).toHaveValue(
    "Please find my order.",
  );
  const unknown = await context.request.post(
    `${customerPath(customer.customerId!)}/tickets`,
    {
      headers: origin,
      data: {
        kind: "order_question",
        orderId: "unknown-order",
        body: "Unknown order",
      },
    },
  );
  expect(unknown.status()).toBe(404);
  const foreignOrder = await context.request.post(
    `${customerPath(customer.customerId!)}/tickets`,
    {
      headers: origin,
      data: {
        kind: "order_question",
        orderId: orders.get(staff.customerId!)![0].orderId,
        body: "Another customer's order",
      },
    },
  );
  expect(foreignOrder.status()).toBe(404);
  const failedAttempt = await context.request.post(
    `${customerPath(customer.customerId!)}/tickets`,
    {
      headers: origin,
      data: {
        kind: "failed_purchase",
        attemptId: "unverified-attempt",
        body: "Insufficient M1 stock",
      },
    },
  );
  expect(failedAttempt.status()).toBe(503);
  await page.getByLabel("Report type").selectOption("failed_purchase");
  await page.getByLabel("Failed attempt reference").fill("unverified-attempt");
  await page.getByRole("button", { name: "Save question or report" }).click();
  await expect(
    page.getByRole("alert").filter({
      hasText: "Failed-purchase verification is not available yet.",
    }),
  ).toBeVisible();
  expect(await db.crmSupportTicket.count()).toBe(0);
});

test("missing native customer binding is explicit and never provisions a profile", async ({
  browser,
}) => {
  const context = await accountContext(browser, unbound);
  const page = await context.newPage();
  await page.goto("/account/support");
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "does not have a customer profile yet" }),
  ).toBeVisible();
  await expect(page.getByLabel("Question or report")).toHaveCount(0);
  expect(await db.customer.count({ where: { userId: unbound.userId } })).toBe(
    0,
  );
  expect(
    (
      await context.request.get(`${customerPath(customer.customerId!)}/tickets`)
    ).status(),
  ).toBe(403);
});

test("native session revocation denies the very next CRM request", async ({
  browser,
}) => {
  const context = await accountContext(browser, customer);
  // Obtain a separate native session so revocation does not invalidate another
  // test's in-memory setup session. Credentials never enter test artifacts.
  const signIn = await context.request.post("/api/auth/sign-in/email", {
    headers: origin,
    data: { email: customer.email, password: customer.password },
  });
  expect(signIn.status()).toBe(200);
  expect(
    (
      await context.request.get(`${customerPath(customer.customerId!)}/tickets`)
    ).status(),
  ).toBe(200);
  const nativeSessions = await db.session.findMany({
    where: { userId: customer.userId },
    orderBy: { createdAt: "desc" },
  });
  expect(nativeSessions.length).toBeGreaterThan(1);
  // Sign-in used the newly created session, whose token is never printed.
  await db.session.delete({ where: { id: nativeSessions[0].id } });
  expect(
    (
      await context.request.get(`${customerPath(customer.customerId!)}/tickets`)
    ).status(),
  ).toBe(401);
  const page = await context.newPage();
  await page.goto("/account/support");
  await expect(page).toHaveURL(/\/login\?next=/);
});

test("CRM reset twice preserves shared users, customers, roles and migration history", async ({
  browser,
}) => {
  const context = await accountContext(browser, staff);
  const ticket = await createQuestion(
    context.request,
    "Reset persistence check",
  );
  expect(
    (
      await context.request.post(`/api/v1/crm/tickets/${ticket.id}/replies`, {
        headers: origin,
        data: { body: "Reset reply" },
      })
    ).status(),
  ).toBe(201);
  expect(
    (
      await context.request.post(
        `${customerPath(customer.customerId!)}/notes`,
        { headers: origin, data: { body: "Reset internal note" } },
      )
    ).status(),
  ).toBe(201);
  await seedHistory();
  const before = {
    users: await db.user.count(),
    customers: await db.customer.count(),
    roles: await db.role.count(),
    grants: await db.rolePermission.count(),
    migrations: await db.$queryRaw<
      { count: bigint }[]
    >`SELECT count(*) AS count FROM "_prisma_migrations"`,
  };
  for (let iteration = 0; iteration < 2; iteration++) {
    await resetCrm(testDatabase);
    expect(await db.crmSupportTicket.count()).toBe(0);
    expect(await db.crmSupportReply.count()).toBe(0);
    expect(await db.crmCustomerNote.count()).toBe(0);
    expect(await db.crmReceivedEvent.count()).toBe(0);
    expect(await db.user.count()).toBe(before.users);
    expect(await db.customer.count()).toBe(before.customers);
    expect(await db.role.count()).toBe(before.roles);
    expect(await db.rolePermission.count()).toBe(before.grants);
    expect(
      await db.$queryRaw<
        { count: bigint }[]
      >`SELECT count(*) AS count FROM "_prisma_migrations"`,
    ).toEqual(before.migrations);
  }
});

async function mcpCall(
  api: APIRequestContext,
  method: string,
  params?: unknown,
  withOrigin = true,
) {
  return api.post("/api/mcp/crm", {
    headers: {
      Accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
      ...(withOrigin ? origin : {}),
    },
    data: {
      jsonrpc: "2.0",
      id: 1,
      method,
      ...(params === undefined ? {} : { params }),
    },
  });
}

async function mcpBody(response: APIResponse) {
  const body = await response.text();
  if (response.headers()["content-type"]?.includes("text/event-stream")) {
    const line = body
      .split(/\r?\n/)
      .find((value) => value.startsWith("data: "));
    if (!line) throw new Error("MCP did not return a data event.");
    return JSON.parse(line.slice(6));
  }
  return JSON.parse(body);
}

test("native MCP discovery and tool calls preserve customer scope and reject unauthenticated or originless requests", async ({
  browser,
  request,
}) => {
  const context = await accountContext(browser, customer);
  const ticket = await createQuestion(
    context.request,
    "Native MCP owning-record check",
  );
  // The context carries the actual native cookie from sign-up. No model
  // argument, test output or persisted trace contains its credential value.
  const discovery = await mcpCall(context.request, "tools/list");
  expect(discovery.status()).toBe(200);
  expect(discovery.headers()["cache-control"]).toBe("private, no-store");
  const names = (await mcpBody(discovery)).result.tools.map(
    (tool: { name: string }) => tool.name,
  );
  expect(names).toContain("get_customer");
  expect(names).toContain("list_tickets");

  const profile = await mcpCall(context.request, "tools/call", {
    name: "get_customer",
    arguments: { customerId: customer.customerId },
  });
  expect(profile.status()).toBe(200);
  const profileBody = await mcpBody(profile);
  expect(profileBody.result.isError).not.toBe(true);
  expect(JSON.parse(profileBody.result.content[0].text)).toEqual({
    data: { customerId: customer.customerId, displayName: "CRM native Ada" },
  });
  const tickets = await mcpCall(context.request, "tools/call", {
    name: "list_tickets",
    arguments: { customerId: customer.customerId },
  });
  expect(tickets.status()).toBe(200);
  const ticketBody = await mcpBody(tickets);
  expect(ticketBody.result.isError).not.toBe(true);
  const records = JSON.parse(ticketBody.result.content[0].text).data;
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({
    id: ticket.id,
    customerId: customer.customerId,
  });

  for (const name of ["get_customer", "list_tickets"]) {
    const denied = await mcpCall(context.request, "tools/call", {
      name,
      arguments: { customerId: staff.customerId },
    });
    expect(denied.status()).toBe(200);
    const result = (await mcpBody(denied)).result;
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0].text)).toMatchObject({
      error: { status: 403, code: "FORBIDDEN" },
    });
  }
  expect((await mcpCall(request, "tools/list")).status()).toBe(401);
  expect(
    (await mcpCall(context.request, "tools/list", undefined, false)).status(),
  ).toBe(403);
  expect(await db.crmSupportTicket.count()).toBe(1);
});
