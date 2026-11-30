import "dotenv/config";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import {
  chmodSync,
  closeSync,
  existsSync,
  mkdtempSync,
  openSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import pg from "pg";
import { crmTestDatabase, resetCrm } from "./reset-crm.mjs";

class DemoError extends Error {}

const appOrigin = "http://127.0.0.1:3112";
const ownerPort = 3113;
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function demoOptions(args) {
  if (args.some((arg) => !["--smoke", "--help"].includes(arg))) {
    throw new DemoError("Usage: pnpm demo:crm [--smoke]");
  }
  return { smoke: args.includes("--smoke"), help: args.includes("--help") };
}

export function assertDemoBuild(root = projectRoot) {
  if (!existsSync(join(root, ".next", "BUILD_ID"))) {
    throw new DemoError(
      "Build the shared app first with pnpm build --webpack, then run pnpm demo:crm.",
    );
  }
}

export function nativeSessionCookie(setCookies) {
  for (const cookie of setCookies) {
    const pair = cookie.split(";", 1)[0];
    if (/^(?:__Secure-)?better-auth\.session_token=.+$/.test(pair)) return pair;
  }
  throw new DemoError("Native sign-in did not issue its session cookie.");
}

function fixtureOwner(customerId, order) {
  return createServer((request, response) => {
    const expected = `/api/v1/customers/${encodeURIComponent(customerId)}/orders`;
    const ok = request.method === "GET" && request.url === expected;
    response.writeHead(ok ? 200 : 404, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify(
        ok
          ? { data: [order] }
          : {
              error: {
                code: "NOT_FOUND",
                message: "No fixture for this reference.",
              },
            },
      ),
    );
  });
}

async function listen(server, port) {
  await new Promise((resolveListening, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolveListening);
  });
}

async function assertPortAvailable(port) {
  const probe = createServer();
  try {
    await listen(probe, port);
  } catch {
    throw new DemoError(
      `Port ${port} is already in use; stop that service before starting the demo.`,
    );
  } finally {
    if (probe.listening)
      await new Promise((resolveClosed) => probe.close(resolveClosed));
  }
}

async function waitForApp(child, shouldStop) {
  for (let attempt = 0; attempt < 150; attempt++) {
    if (shouldStop()) throw new DemoError("Demo startup cancelled.");
    if (child.exitCode !== null)
      throw new DemoError(
        "The demo app stopped during startup. Check the build and whether port 3112 is free.",
      );
    try {
      const response = await fetch(`${appOrigin}/api/health`, {
        signal: AbortSignal.timeout(500),
      });
      if (response.ok) return;
    } catch {
      /* Startup polling does not change application data. */
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 200));
  }
  throw new DemoError("The demo app did not become ready on port 3112.");
}

async function nativeAccount(name) {
  const email = `crm-demo-${randomUUID()}@test.local`;
  const password = randomBytes(24).toString("base64url");
  const response = await fetch(`${appOrigin}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { Origin: appOrigin, "Content-Type": "application/json" },
    body: JSON.stringify({ name, email, password }),
  });
  if (response.status !== 200)
    throw new DemoError(
      "Native demo-account signup failed; no authentication bypass was used.",
    );
  const body = await response.json();
  if (typeof body.user?.id !== "string")
    throw new DemoError("Native signup returned no user identity.");
  return { name, userId: body.user.id, email, password };
}

async function signIn(account) {
  const response = await fetch(`${appOrigin}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { Origin: appOrigin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: account.email, password: account.password }),
  });
  if (response.status !== 200)
    throw new DemoError("Native demo sign-in failed.");
  return nativeSessionCookie(response.headers.getSetCookie());
}

async function seedProfile(pool, account, customerId) {
  // Disposable fixture setup only: runtime CRM never provisions identities.
  await pool.query(
    'INSERT INTO "customer" (id, "userId", "displayName", "createdAt", "updatedAt") VALUES ($1, $2, $3, NOW(), NOW())',
    [customerId, account.userId, account.name],
  );
}

async function seedHistory(pool, source, customerId, orderId) {
  const common = { specversion: "1.0", source };
  const events = [
    {
      ...common,
      id: "sale",
      type: "order.placed",
      time: new Date(Date.now() - 600_000).toISOString(),
      data: {
        orderId,
        customerId,
        items: [{ productId: "M1", quantity: 1 }],
        total: 2500,
      },
    },
    {
      ...common,
      id: "shipment",
      type: "shipment.dispatched",
      time: new Date(Date.now() - 300_000).toISOString(),
      data: {
        orderId,
        shipmentId: `fixture-shipment-${randomUUID()}`,
        carrier: "Fixture carrier",
        trackingNumber: "FIXTURE-TRACKING",
      },
    },
  ];
  for (const event of events) {
    await pool.query(
      'INSERT INTO "crm_received_event" (source, "eventId", event) VALUES ($1, $2, $3::jsonb)',
      [source, event.id, JSON.stringify(event)],
    );
  }
}

async function verifyDemo(customer, customerId) {
  const cookie = await signIn(customer);
  const response = await fetch(
    `${appOrigin}/api/v1/crm/customers/${encodeURIComponent(customerId)}/timeline`,
    { headers: { Cookie: cookie } },
  );
  if (response.status !== 200)
    throw new DemoError(
      "The native customer session could not read its CRM history.",
    );
  const { data } = await response.json();
  if (
    !Array.isArray(data) ||
    data.length !== 2 ||
    data.some((entry) => entry.customerId !== customerId)
  )
    throw new DemoError("The demo history verification failed.");
}

async function stopChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((resolveStopped) => {
    const timeout = setTimeout(() => child.kill("SIGKILL"), 3000);
    child.once("close", () => {
      clearTimeout(timeout);
      resolveStopped();
    });
    child.kill("SIGTERM");
  });
}

async function deleteFixtureRows(pool, userIds, customerIds, source) {
  // Restrict cleanup to this launcher's exact fixture identities and event source.
  await pool.query(
    'DELETE FROM "crm_support_reply" WHERE "ticketId" IN (SELECT id FROM "crm_support_ticket" WHERE "customerId" = ANY($1::text[])) OR "authorId" = ANY($2::text[])',
    [customerIds, userIds],
  );
  await pool.query(
    'DELETE FROM "crm_customer_note" WHERE "customerId" = ANY($1::text[]) OR "authorId" = ANY($2::text[])',
    [customerIds, userIds],
  );
  await pool.query(
    'DELETE FROM "crm_support_ticket" WHERE "customerId" = ANY($1::text[])',
    [customerIds],
  );
  await pool.query('DELETE FROM "crm_received_event" WHERE source = $1', [
    source,
  ]);
  await pool.query(
    'DELETE FROM "customer" WHERE id = ANY($1::text[]) AND "userId" = ANY($2::text[])',
    [customerIds, userIds],
  );
  await pool.query('DELETE FROM "user" WHERE id = ANY($1::text[])', [userIds]);
}

export async function runDemo({ smoke = false } = {}) {
  assertDemoBuild();
  const database = crmTestDatabase(
    process.env.CRM_TEST_DATABASE_URL,
    process.env.DATABASE_URL ?? "postgresql://shop:shop@localhost:5432/shop",
  );
  const pool = new pg.Pool({
    connectionString: database,
    connectionTimeoutMillis: 5000,
  });
  let lockClient;
  let owner;
  let child;
  let privateFile;
  let stopping;
  let shutdownRequested = false;
  let resolveSignal;
  const signal = new Promise((resolveStopped) => {
    resolveSignal = resolveStopped;
  });
  const onSignal = () => {
    shutdownRequested = true;
    resolveSignal();
  };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);
  const userIds = [];
  const customerIds = [];
  const source = `/crm-manual-demo/${randomUUID()}`;
  const cleanup = () =>
    (stopping ??= (async () => {
      try {
        await stopChild(child);
        if (owner?.listening)
          await new Promise((resolveClosed) => owner.close(resolveClosed));
        if (lockClient) {
          try {
            if (userIds.length || customerIds.length)
              await deleteFixtureRows(pool, userIds, customerIds, source);
          } finally {
            lockClient.release();
          }
        }
      } finally {
        await pool.end();
        if (privateFile && existsSync(privateFile)) unlinkSync(privateFile);
      }
    })());
  try {
    lockClient = await pool.connect();
    const lock = await lockClient.query(
      "SELECT pg_try_advisory_lock(hashtext('crm-manual-demo')) AS acquired",
    );
    if (!lock.rows[0].acquired)
      throw new DemoError(
        "Another CRM manual demo already uses this database.",
      );
    const tables = await pool.query(
      "SELECT to_regclass('crm_support_ticket') AS tickets, to_regclass('crm_received_event') AS events",
    );
    const role = await pool.query("SELECT 1 FROM role WHERE id = 'crm_staff'");
    if (!tables.rows[0].tickets || !tables.rows[0].events || !role.rowCount)
      throw new DemoError(
        "Apply the shared migrations to CRM_TEST_DATABASE_URL before starting the demo.",
      );
    await assertPortAvailable(3112);
    await assertPortAvailable(ownerPort);
    await resetCrm(database);
    const customerId = randomUUID();
    const orderId = `fixture-order-${randomUUID()}`;
    const order = {
      orderId,
      customerId,
      placedAt: new Date(Date.now() - 600_000).toISOString(),
      items: [{ productId: "M1", quantity: 1 }],
      total: 2500,
    };
    owner = fixtureOwner(customerId, order);
    await listen(owner, ownerPort);
    const privateDirectory = mkdtempSync(join(tmpdir(), "shop-crm-demo-"));
    chmodSync(privateDirectory, 0o700);
    const logFile = join(privateDirectory, "app.log");
    const logDescriptor = openSync(logFile, "wx", 0o600);
    child = spawn(
      process.execPath,
      [
        join(projectRoot, "node_modules/next/dist/bin/next"),
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        "3112",
      ],
      {
        cwd: projectRoot,
        env: {
          ...process.env,
          DATABASE_URL: database,
          BETTER_AUTH_URL: appOrigin,
          BETTER_AUTH_SECRET: randomBytes(32).toString("base64url"),
          CRM_STOREFRONT_API_URL: `http://127.0.0.1:${ownerPort}`,
        },
        stdio: ["ignore", logDescriptor, logDescriptor],
      },
    );
    closeSync(logDescriptor);
    await waitForApp(child, () => shutdownRequested);
    const customer = await nativeAccount("CRM demo Ada");
    userIds.push(customer.userId);
    const staff = await nativeAccount("CRM demo staff");
    userIds.push(staff.userId);
    customerIds.push(customerId);
    await seedProfile(pool, customer, customerId);
    await pool.query(
      'INSERT INTO "user_role" ("userId", "roleId") VALUES ($1, $2)',
      [staff.userId, "crm_staff"],
    );
    await seedHistory(pool, source, customerId, orderId);
    await verifyDemo(customer, customerId);
    const staffCookie = await signIn(staff);
    const staffRead = await fetch(
      `${appOrigin}/api/v1/crm/customers?q=${encodeURIComponent(customerId)}`,
      { headers: { Cookie: staffCookie } },
    );
    if (staffRead.status !== 200)
      throw new DemoError("The native staff session could not access CRM.");
    if (shutdownRequested) return;
    privateFile = join(privateDirectory, "credentials.json");
    writeFileSync(
      privateFile,
      JSON.stringify(
        {
          scope: "ISOLATED FIXTURE DEMO - NOT A REAL STOREFRONT PURCHASE",
          appOrigin,
          loginUrl: `${appOrigin}/login`,
          customer: {
            email: customer.email,
            password: customer.password,
            customerId,
          },
          staff: { email: staff.email, password: staff.password },
          orderId,
          customerSupportUrl: `${appOrigin}/account/support`,
          staffWorkspaceUrl: `${appOrigin}/crm`,
          logFile,
        },
        null,
        2,
      ) + "\n",
      { flag: "wx", mode: 0o600 },
    );
    console.log(
      "CRM isolated fixture demo is ready. Native Better Auth and PostgreSQL are real; order/shipment inputs are fixtures.",
    );
    console.log(`Customer support: ${appOrigin}/account/support`);
    console.log(`Staff workspace: ${appOrigin}/crm`);
    console.log(`Customer ID: ${customerId}`);
    console.log(`Fixture order reference: ${orderId}`);
    console.log(`Private login details (not for submission): ${privateFile}`);
    console.log(
      "Use separate browser profiles/private windows for customer and staff. Do not run tests/reset against this database while the demo is running.",
    );
    if (smoke) {
      console.log(
        "Smoke verification passed: native customer/staff sign-in and owning CRM API reads.",
      );
      return;
    }
    console.log(
      "Press Ctrl+C to stop and remove this demo's users, support records and private credentials.",
    );
    await Promise.race([
      signal,
      new Promise((resolveExited) => child.once("exit", resolveExited)),
    ]);
  } finally {
    process.removeListener("SIGINT", onSignal);
    process.removeListener("SIGTERM", onSignal);
    await cleanup();
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    const options = demoOptions(process.argv.slice(2));
    if (options.help)
      console.log(
        "Usage: CRM_TEST_DATABASE_URL=<separate_demo_test> pnpm demo:crm [--smoke]\nRequires an existing production build and migrated isolated database. Starts app on 3112 plus explicit order fixture on 3113. Never run other suites against that database concurrently.",
      );
    else await runDemo(options);
  } catch (error) {
    // Authentication responses/SQL details may contain private fixture information.
    if (error instanceof DemoError) console.error(error.message);
    console.error(
      "CRM demo failed. Check the isolated test URL, applied migrations, existing build and free ports 3112/3113. No production authentication bypass is enabled.",
    );
    process.exitCode = 1;
  }
}
