import { beforeEach, describe, expect, it, vi } from "vitest";

const checkShopPermission = vi.fn();
vi.mock("@/features/admin-identity/server", () => ({ checkShopPermission }));

const { checkAccountingStaff, isDemoMode } = await import("../server/session");

const headers = new Headers({ cookie: "better-auth.session_token=abc" });
const devEnv = { NODE_ENV: "development" };

beforeEach(() => {
  checkShopPermission.mockReset();
});

describe("who may work with invoices", () => {
  it("lets in an account with the permission (accountant role)", async () => {
    checkShopPermission.mockResolvedValue({
      kind: "allowed",
      actor: { userId: "u1", emailVerified: true },
    });
    expect(
      await checkAccountingStaff(headers, "invoices:read", devEnv),
    ).toEqual({ ok: true, mode: "staff" });
    expect(checkShopPermission).toHaveBeenCalledWith(headers, "invoices:read");
  });

  it("asks for invoices:write when creating", async () => {
    checkShopPermission.mockResolvedValue({ kind: "forbidden" });
    expect(
      await checkAccountingStaff(headers, "invoices:write", devEnv),
    ).toEqual({ ok: false, status: 403 });
    expect(checkShopPermission).toHaveBeenCalledWith(headers, "invoices:write");
  });

  it.each([
    ["unauthenticated", 401],
    ["forbidden", 403],
    ["unavailable", 503],
  ])("answers %s with %i", async (kind, status) => {
    checkShopPermission.mockResolvedValue({ kind });
    expect(
      await checkAccountingStaff(headers, "invoices:read", devEnv),
    ).toEqual({ ok: false, status });
  });

  it("opens the page in demo mode, but never in production", async () => {
    expect(
      await checkAccountingStaff(headers, "invoices:write", {
        ACCOUNTING_DEMO_MODE: "true",
        NODE_ENV: "development",
      }),
    ).toEqual({ ok: true, mode: "demo" });
    expect(checkShopPermission).not.toHaveBeenCalled();

    checkShopPermission.mockResolvedValue({ kind: "unauthenticated" });
    expect(
      await checkAccountingStaff(headers, "invoices:read", {
        ACCOUNTING_DEMO_MODE: "true",
        NODE_ENV: "production",
      }),
    ).toEqual({ ok: false, status: 401 });
  });

  it("reads the demo switch strictly", () => {
    expect(isDemoMode({ ACCOUNTING_DEMO_MODE: "TRUE" })).toBe(false);
    expect(isDemoMode({ ACCOUNTING_DEMO_MODE: "1" })).toBe(false);
    expect(isDemoMode({})).toBe(false);
  });
});
