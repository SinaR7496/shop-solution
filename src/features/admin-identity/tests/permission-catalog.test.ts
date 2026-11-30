import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { shopPermissions } from "../types/shop-permission";

const migration = readFileSync(
  new URL(
    "../../../../prisma/migrations/20261129120000_admin_identity_permission_catalog/migration.sql",
    import.meta.url,
  ),
  "utf8",
);

function section(table: string) {
  const start = migration.indexOf(`INSERT INTO "${table}"`);
  return migration.slice(start, migration.indexOf("ON CONFLICT", start));
}

describe("permission catalogue", () => {
  it("lists exactly the permissions the migration inserts", () => {
    const inserted = [...section("permission").matchAll(/\('([^']+)'\)/g)].map(
      (match) => match[1],
    );
    expect(inserted).toEqual([...shopPermissions]);
  });

  it("grants roles only permissions from the catalogue", () => {
    const granted = [
      ...section("role_permission").matchAll(/\('[^']+', '([^']+)'\)/g),
    ].map((match) => match[1]);
    expect(granted.length).toBeGreaterThan(0);
    for (const permission of granted)
      expect(shopPermissions).toContain(permission);
  });

  it("uses <resource>:<action> names, no wildcards", () => {
    for (const permission of shopPermissions)
      expect(permission).toMatch(/^[a-z_]+:[a-z_]+$/);
  });
});
