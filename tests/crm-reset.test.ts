import { describe, expect, it } from "vitest";
import { crmTestDatabase } from "../scripts/reset-crm.mjs";

describe("isolated CRM reset", () => {
  it("accepts a separate test database", () => {
    const testUrl = "postgresql://user:pass@localhost:5432/crm_test";
    expect(
      crmTestDatabase(testUrl, "postgresql://user:pass@localhost:5432/shop"),
    ).toBe(testUrl);
  });
  it.each([
    undefined,
    "postgresql://localhost/shop",
    "postgresql://localhost/demo",
    "https://localhost/shop_test",
    "postgresql://localhost/shop_test?schema=public",
  ])("rejects unsafe reset target %s", (url) => {
    expect(() => crmTestDatabase(url)).toThrow();
  });
  it("rejects development aliases and credential changes", () => {
    expect(() =>
      crmTestDatabase(
        "postgresql://other@127.0.0.1:5432/shop_test",
        "postgresql://user@localhost/shop_test",
      ),
    ).toThrow();
  });
});
