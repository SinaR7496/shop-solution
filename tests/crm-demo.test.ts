import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertDemoBuild,
  demoOptions,
  nativeSessionCookie,
} from "../scripts/demo-crm.mjs";

describe("manual CRM demo safety boundaries", () => {
  it("accepts only the documented smoke/help flags", () => {
    expect(demoOptions([])).toEqual({ smoke: false, help: false });
    expect(demoOptions(["--smoke"])).toEqual({ smoke: true, help: false });
    expect(demoOptions(["--help"])).toEqual({ smoke: false, help: true });
    expect(() => demoOptions(["--database=production"])).toThrow("Usage");
  });

  it("requires a built app before any database setup", () => {
    const root = mkdtempSync(join(tmpdir(), "crm-demo-build-test-"));
    try {
      expect(() => assertDemoBuild(root)).toThrow("pnpm build --webpack");
      mkdirSync(join(root, ".next"));
      writeFileSync(join(root, ".next/BUILD_ID"), "test-build");
      expect(() => assertDemoBuild(root)).not.toThrow();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("retains only the actual native session cookie", () => {
    expect(
      nativeSessionCookie([
        "unrelated=private; Path=/",
        "better-auth.session_token=opaque.signature; HttpOnly; Path=/",
      ]),
    ).toBe("better-auth.session_token=opaque.signature");
    expect(
      nativeSessionCookie([
        "__Secure-better-auth.session_token=opaque.signature; Secure; HttpOnly",
      ]),
    ).toBe("__Secure-better-auth.session_token=opaque.signature");
    expect(() =>
      nativeSessionCookie(["erp_access_token=legacy; Path=/"]),
    ).toThrow();
    expect(() =>
      nativeSessionCookie(["better-auth.session_token=; Max-Age=0"]),
    ).toThrow();
  });
});
