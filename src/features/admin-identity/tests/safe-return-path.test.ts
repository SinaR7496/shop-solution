import { describe, expect, it } from "vitest";
import { safeReturnPath } from "../utils/safe-return-path";
import { withReturnPath } from "../utils/with-return-path";

describe("safeReturnPath", () => {
  it.each([
    ["/", "/"],
    ["/cart", "/cart"],
    ["/products/abc?tab=offers#reviews", "/products/abc?tab=offers#reviews"],
    ["/docs/../cart", "/cart"],
    ["/%2F%2Fevil.example", "/%2F%2Fevil.example"],
  ])("keeps the internal path %s", (input, expected) => {
    expect(safeReturnPath(input)).toBe(expected);
  });

  it.each([
    ["absolute https URL", "https://evil.example"],
    ["absolute http URL", "http://evil.example/cart"],
    ["protocol-relative URL", "//evil.example"],
    ["protocol-relative with path", "//evil.example/login"],
    ["backslash host", "\\evil.example"],
    ["slash-backslash host", "/\\evil.example"],
    ["backslash-slash host", "\\/evil.example"],
    ["javascript URL", "javascript:alert(1)"],
    ["data URL", "data:text/html,hi"],
    ["relative path", "cart"],
    ["tab before host", "/\t/evil.example"],
    ["newline before host", "/\n/evil.example"],
    ["leading space", " /cart"],
    ["dot segment to double slash", "/.//evil.example"],
    ["empty string", ""],
    ["too long", `/${"a".repeat(2048)}`],
  ])("falls back for %s", (_label, input) => {
    expect(safeReturnPath(input)).toBe("/");
  });

  it.each([
    ["missing", undefined],
    ["repeated parameter", ["/cart", "//evil.example"]],
    ["number", 42],
  ])("falls back when the value is %s", (_label, input) => {
    expect(safeReturnPath(input)).toBe("/");
  });

  it("uses the given fallback", () => {
    expect(safeReturnPath("https://evil.example", "/account")).toBe("/account");
  });
});

describe("withReturnPath", () => {
  it("leaves the default home path out of the link", () => {
    expect(withReturnPath("/signup", "/")).toBe("/signup");
  });

  it("encodes the return path as the next parameter", () => {
    expect(withReturnPath("/login", "/products/a?tab=offers")).toBe(
      "/login?next=%2Fproducts%2Fa%3Ftab%3Doffers",
    );
  });
});
