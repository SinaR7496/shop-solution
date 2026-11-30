import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
const userHasPermission = vi.fn();
const repo = {
  findUsers: vi.fn(),
  listRoles: vi.fn(),
  grantUserRole: vi.fn(),
  revokeUserRole: vi.fn(),
  findUserIdByEmail: vi.fn(),
};
vi.mock("@/server/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("../server/repositories/grant-repository", () => ({
  userHasPermission,
}));
vi.mock("../server/repositories/role-assignment-repository", () => repo);

const { grantRole, listUsers, revokeRole } =
  await import("../server/services/role-admin");
const { bootstrapGrant } = await import("../server/services/bootstrap-grant");

const headers = new Headers({ cookie: "better-auth.session_token=abc" });
const signedIn = (userId: string) =>
  getSession.mockResolvedValue({
    session: { id: "s", token: "t", userId },
    user: { id: userId, emailVerified: true },
  });
const grants = (...permissions: string[]) =>
  userHasPermission.mockImplementation(async (_u: string, p: string) =>
    permissions.includes(p),
  );
const writes = () => [
  ...repo.grantUserRole.mock.calls,
  ...repo.revokeUserRole.mock.calls,
];
const auditLines = () =>
  info.mock.calls.map((call) => JSON.parse(String(call[0])));

const info = vi.spyOn(console, "info").mockImplementation(() => {});

beforeEach(() => {
  vi.clearAllMocks();
  getSession.mockReset();
  userHasPermission.mockReset();
  repo.findUsers.mockResolvedValue({ users: [], total: 0 });
  repo.listRoles.mockResolvedValue([{ id: "admin", description: null }]);
  repo.grantUserRole.mockResolvedValue({ kind: "done", changed: true });
  repo.revokeUserRole.mockResolvedValue({ kind: "done", changed: true });
});

describe("grantRole and revokeRole", () => {
  const input = { userId: "u2", roleId: "moderator" };

  it("refuses an actor without roles:assign and changes no row", async () => {
    signedIn("u1");
    grants("users:read", "roles:read");
    expect(await grantRole(headers, input)).toEqual({ kind: "forbidden" });
    expect(await revokeRole(headers, input)).toEqual({ kind: "forbidden" });
    expect(writes()).toEqual([]);
    expect(auditLines().map((l) => l.outcome)).toEqual([
      "forbidden",
      "forbidden",
    ]);
  });

  it("refuses without a session and changes no row", async () => {
    getSession.mockResolvedValue(null);
    expect(await grantRole(headers, input)).toEqual({
      kind: "unauthenticated",
    });
    expect(writes()).toEqual([]);
  });

  it("grants as the session user, ignoring an actor sent in the input", async () => {
    signedIn("u1");
    grants("roles:assign");
    const result = await grantRole(headers, { ...input, actorId: "root" });
    expect(result).toEqual({ kind: "done", action: "grant", changed: true });
    expect(repo.grantUserRole).toHaveBeenCalledWith("u2", "moderator");
    expect(auditLines()).toEqual([
      expect.objectContaining({
        event: "admin_identity.role_change",
        actor: { type: "user", userId: "u1" },
        subjectUserId: "u2",
        roleId: "moderator",
        action: "grant",
        outcome: "granted",
      }),
    ]);
  });

  it("rejects malformed input with field errors before writing", async () => {
    signedIn("u1");
    grants("roles:assign");
    const result = await grantRole(headers, { userId: "", roleId: 7 });
    expect(result.kind).toBe("invalid");
    expect(result).toHaveProperty("fieldErrors.userId");
    expect(result).toHaveProperty("fieldErrors.roleId");
    expect(writes()).toEqual([]);
  });

  it("reports an unknown user or role as not_found", async () => {
    signedIn("u1");
    grants("roles:assign");
    repo.grantUserRole.mockResolvedValue({
      kind: "not_found",
      resource: "role",
    });
    expect(await grantRole(headers, input)).toEqual({
      kind: "not_found",
      resource: "role",
    });
    expect(auditLines()[0].outcome).toBe("not_found");
  });

  it("passes the last roles:assign holder refusal through", async () => {
    signedIn("u1");
    grants("roles:assign");
    repo.revokeUserRole.mockResolvedValue({ kind: "last_role_admin" });
    expect(
      await revokeRole(headers, { userId: "u1", roleId: "admin" }),
    ).toEqual({ kind: "last_role_admin" });
    expect(auditLines()[0]).toMatchObject({
      action: "revoke",
      outcome: "last_role_admin",
    });
  });

  it("reports a repeated grant as unchanged", async () => {
    signedIn("u1");
    grants("roles:assign");
    repo.grantUserRole.mockResolvedValue({ kind: "done", changed: false });
    expect(await grantRole(headers, input)).toEqual({
      kind: "done",
      action: "grant",
      changed: false,
    });
    expect(auditLines()[0].outcome).toBe("unchanged");
  });

  it("is unavailable when the database fails", async () => {
    signedIn("u1");
    grants("roles:assign");
    repo.revokeUserRole.mockRejectedValue(new Error("down"));
    expect(await revokeRole(headers, input)).toEqual({ kind: "unavailable" });
  });
});

describe("listUsers", () => {
  it("needs users:read", async () => {
    signedIn("u1");
    grants("roles:read");
    expect(await listUsers(headers, {})).toEqual({ kind: "forbidden" });
    expect(repo.findUsers).not.toHaveBeenCalled();
  });

  it("hides roles without roles:read", async () => {
    signedIn("u1");
    grants("users:read");
    const result = await listUsers(headers, { query: " Ada ", page: "2" });
    expect(repo.findUsers).toHaveBeenCalledWith({
      query: "Ada",
      skip: 20,
      take: 20,
      withRoles: false,
    });
    expect(repo.listRoles).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      kind: "ok",
      roles: [],
      canReadRoles: false,
      canAssignRoles: false,
    });
  });

  it("shows roles and assignment controls to an admin", async () => {
    signedIn("u1");
    grants("users:read", "roles:read", "roles:assign");
    const result = await listUsers(headers, {});
    expect(repo.findUsers).toHaveBeenCalledWith(
      expect.objectContaining({ withRoles: true, skip: 0 }),
    );
    expect(result).toMatchObject({
      kind: "ok",
      page: 1,
      canReadRoles: true,
      canAssignRoles: true,
      roles: [{ id: "admin", description: null }],
    });
  });

  it("rejects an invalid page", async () => {
    signedIn("u1");
    grants("users:read");
    expect((await listUsers(headers, { page: "0" })).kind).toBe("invalid");
  });
});

describe("bootstrapGrant", () => {
  it("normalises the email and reports a second run as unchanged", async () => {
    repo.findUserIdByEmail.mockResolvedValue("u9");
    repo.grantUserRole
      .mockResolvedValueOnce({ kind: "done", changed: true })
      .mockResolvedValueOnce({ kind: "done", changed: false });
    expect(await bootstrapGrant(" Ops@Example.TEST ", "admin")).toEqual({
      kind: "granted",
      userId: "u9",
      roleId: "admin",
    });
    expect(repo.findUserIdByEmail).toHaveBeenCalledWith("ops@example.test");
    expect((await bootstrapGrant("ops@example.test", "admin")).kind).toBe(
      "unchanged",
    );
    expect(auditLines().map((l) => [l.actor.type, l.outcome])).toEqual([
      ["operator", "granted"],
      ["operator", "unchanged"],
    ]);
  });

  it("rejects an unknown account or a malformed email", async () => {
    repo.findUserIdByEmail.mockResolvedValue(null);
    expect(await bootstrapGrant("nobody@example.test", "admin")).toEqual({
      kind: "not_found",
      resource: "user",
    });
    expect((await bootstrapGrant("not-an-email", "admin")).kind).toBe(
      "invalid",
    );
    expect(repo.grantUserRole).not.toHaveBeenCalled();
  });
});
