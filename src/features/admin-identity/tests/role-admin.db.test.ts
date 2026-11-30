// Runs the role rules against real PostgreSQL. Skipped unless
// ADMIN_IDENTITY_TEST_DATABASE_URL points at a DISPOSABLE local database with
// the committed migrations applied: the test deletes every role grant there.
//   docker run -d --rm --name shop-user-admin-pg -e POSTGRES_USER=shop \
//     -e POSTGRES_PASSWORD=shop -e POSTGRES_DB=shop_user_admin_test \
//     -p 127.0.0.1:55433:5432 postgres:17-alpine
//   DATABASE_URL=postgresql://shop:shop@localhost:55433/shop_user_admin_test pnpm db:deploy
//   ADMIN_IDENTITY_TEST_DATABASE_URL=<same URL> pnpm test role-admin.db
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const url = process.env.ADMIN_IDENTITY_TEST_DATABASE_URL;
if (url && !/^postgres(ql)?:\/\/[^@]+@(localhost|127\.0\.0\.1)[:/]/.test(url)) {
  throw new Error("ADMIN_IDENTITY_TEST_DATABASE_URL must be a local database");
}

const getSession = vi.fn();
vi.mock("@/server/auth", () => ({ auth: { api: { getSession } } }));
vi.spyOn(console, "info").mockImplementation(() => {});

// db.ts reads DATABASE_URL on import, so point it at the test database first.
if (url) process.env.DATABASE_URL = url;
const { db } = await import("@/server/db");
const { checkShopPermission } = await import("../server/services/shop-actor");
const { grantRole, revokeRole } = await import("../server/services/role-admin");
const { bootstrapGrant } = await import("../server/services/bootstrap-grant");
const { revokeUserRole, roleChangeLockKey } =
  await import("../server/repositories/role-assignment-repository");

describe.skipIf(!url)("role administration against PostgreSQL", () => {
  const headers = new Headers({ cookie: "better-auth.session_token=abc" });
  const as = (userId: string) =>
    getSession.mockResolvedValue({
      session: { id: `s-${userId}`, token: "t", userId },
      user: { id: userId, emailVerified: true },
    });
  const rows = () =>
    db.userRole.findMany({
      orderBy: [{ userId: "asc" }, { roleId: "asc" }],
      select: { userId: true, roleId: true },
    });
  const users = ["it-admin", "it-admin2", "it-member"];

  beforeAll(async () => {
    await db.userRole.deleteMany({});
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.user.createMany({
      data: users.map((id) => ({
        id,
        name: id,
        email: `${id}@example.test`,
        emailVerified: true,
      })),
    });
  });

  beforeEach(async () => {
    await db.userRole.deleteMany({});
    await db.userRole.create({ data: { userId: "it-admin", roleId: "admin" } });
  });

  afterAll(async () => {
    await db.userRole.deleteMany({});
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });

  it("refuses grant and revoke without roles:assign; no row changes", async () => {
    as("it-member");
    const before = await rows();
    expect(
      await grantRole(headers, { userId: "it-member", roleId: "admin" }),
    ).toEqual({ kind: "forbidden" });
    expect(
      await revokeRole(headers, { userId: "it-admin", roleId: "admin" }),
    ).toEqual({ kind: "forbidden" });
    expect(await rows()).toEqual(before);
  });

  it("grant moderator allows offers:approve on the next request; revoke forbids it", async () => {
    as("it-member");
    expect((await checkShopPermission(headers, "offers:approve")).kind).toBe(
      "forbidden",
    );
    as("it-admin");
    expect(
      await grantRole(headers, { userId: "it-member", roleId: "moderator" }),
    ).toEqual({ kind: "done", action: "grant", changed: true });
    as("it-member");
    expect((await checkShopPermission(headers, "offers:approve")).kind).toBe(
      "allowed",
    );
    as("it-admin");
    expect(
      await revokeRole(headers, { userId: "it-member", roleId: "moderator" }),
    ).toEqual({ kind: "done", action: "revoke", changed: true });
    as("it-member");
    expect((await checkShopPermission(headers, "offers:approve")).kind).toBe(
      "forbidden",
    );
  });

  it("refuses to remove the last roles:assign holder", async () => {
    as("it-admin");
    expect(
      await revokeRole(headers, { userId: "it-admin", roleId: "admin" }),
    ).toEqual({ kind: "last_role_admin" });
    expect(await rows()).toEqual([{ userId: "it-admin", roleId: "admin" }]);

    await grantRole(headers, { userId: "it-admin2", roleId: "admin" });
    expect(
      await revokeRole(headers, { userId: "it-admin", roleId: "admin" }),
    ).toEqual({ kind: "done", action: "revoke", changed: true });
  });

  it("serialises role changes so two admins cannot revoke each other at once", async () => {
    await db.userRole.create({
      data: { userId: "it-admin2", roleId: "admin" },
    });
    // Another role change holds the lock: the revoke must wait for it.
    let release!: () => void;
    let acquired!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const locked = new Promise<void>((resolve) => (acquired = resolve));
    const holder = db.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${roleChangeLockKey}::bigint)`;
        acquired();
        await held;
      },
      { timeout: 10_000 },
    );
    await locked;
    let finished = false;
    const first = revokeUserRole("it-admin", "admin").then((result) => {
      finished = true;
      return result;
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(finished).toBe(false);
    release();
    await holder;
    expect(await first).toEqual({ kind: "done", changed: true });
    expect(await revokeUserRole("it-admin2", "admin")).toEqual({
      kind: "last_role_admin",
    });
    expect(await db.userRole.count({ where: { roleId: "admin" } })).toBe(1);
  });

  it("reports an unknown role or user and changes no row", async () => {
    as("it-admin");
    const before = await rows();
    expect(
      await grantRole(headers, { userId: "it-member", roleId: "superuser" }),
    ).toEqual({ kind: "not_found", resource: "role" });
    expect(
      await grantRole(headers, { userId: "missing", roleId: "moderator" }),
    ).toEqual({ kind: "not_found", resource: "user" });
    expect(
      (await grantRole(headers, { userId: "", roleId: "moderator" })).kind,
    ).toBe("invalid");
    expect(await rows()).toEqual(before);
  });

  it("bootstrap grant twice: the second run changes nothing", async () => {
    expect((await bootstrapGrant("IT-Member@example.test", "admin")).kind).toBe(
      "granted",
    );
    const after = await rows();
    expect((await bootstrapGrant("it-member@example.test", "admin")).kind).toBe(
      "unchanged",
    );
    expect(await rows()).toEqual(after);
  });
});
