import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  supportJson,
  supportQuery,
  supportResponse,
} from "../server/support.http";
import { SupportError } from "../server/support.error";

describe("CRM JSON boundary", () => {
  it("accepts actual Host when the framework normalizes the internal URL", async () => {
    const response = await supportResponse(
      new Request("http://localhost/api", {
        method: "POST",
        headers: { host: "127.0.0.1:3110", origin: "http://127.0.0.1:3110" },
      }),
      async () => ({ id: "saved" }),
      201,
    );
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
  it.each([
    undefined,
    "http://other.test",
    "http://127.0.0.1:3110.attacker.test",
    "http://127.0.0.1:3110/",
  ])("rejects invalid Origin %s without running mutation", async (origin) => {
    const run = vi.fn();
    const response = await supportResponse(
      new Request("http://localhost/api", {
        method: "POST",
        headers: {
          host: "127.0.0.1:3110",
          "x-forwarded-host": "attacker.test",
          ...(origin ? { origin } : {}),
        },
      }),
      run,
    );
    expect(response.status).toBe(403);
    expect(run).not.toHaveBeenCalled();
  });
  it("maps validation, domain and internal failures without exposing details", async () => {
    for (const [error, status] of [
      [new SupportError(503, "DEPENDENCY_UNAVAILABLE", "Unavailable"), 503],
      [new Error("private SQL or token"), 500],
      [z.string().safeParse(42).error!, 400],
    ] as const) {
      const response = await supportResponse(
        new Request("http://localhost/api"),
        async () => {
          throw error;
        },
      );
      expect(response.status).toBe(status);
      expect(await response.text()).not.toContain("private SQL");
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    }
  });
  it("rejects malformed JSON and duplicated query fields", async () => {
    await expect(
      supportJson(
        new Request("http://localhost/api", { method: "POST", body: "{" }),
      ),
    ).rejects.toMatchObject({ status: 400 });
    expect(() =>
      supportQuery(new Request("http://localhost/api?limit=1&limit=2")),
    ).toThrow(SupportError);
  });
});
