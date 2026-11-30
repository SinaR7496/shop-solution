import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { shopPermissions } from "../types/shop-permission";
import { staffRoleId, testStaffModules } from "../utils/test-accounts";

const readMigration = (name: string) =>
  readFileSync(
    new URL(
      `../../../../prisma/migrations/${name}/migration.sql`,
      import.meta.url,
    ),
    "utf8",
  );
const migration = readMigration(
  "20261129120000_admin_identity_permission_catalog",
);
const staffRoles = readMigration(
  "20261130090000_admin_identity_module_staff_roles",
);
const accounting = readMigration("20261130120000_accounting_permissions");
const crmTickets = readMigration(
  "20261130120000_admin_identity_crm_ticket_permissions",
);
// In the order Prisma applies them (by folder name). Add each new one here.
const permissionMigrations = [migration, accounting, crmTickets];
const grantMigrations = [migration, staffRoles, accounting, crmTickets];

function section(table: string, sql = migration) {
  const start = sql.indexOf(`INSERT INTO "${table}"`);
  if (start < 0) return "";
  return sql.slice(start, sql.indexOf("ON CONFLICT", start));
}

function grants(sql: string) {
  return [
    ...section("role_permission", sql).matchAll(/\('([^']+)', '([^']+)'\)/g),
  ].map(([, roleId, permission]) => ({ roleId, permission }));
}

function grantsOf(roleId: string) {
  return grantMigrations
    .flatMap(grants)
    .filter((grant) => grant.roleId === roleId)
    .map((grant) => grant.permission);
}

describe("permission catalogue", () => {
  it("lists exactly the permissions the migrations insert", () => {
    const inserted = permissionMigrations.flatMap((sql) =>
      [...section("permission", sql).matchAll(/\('([^']+)'\)/g)].map(
        (match) => match[1],
      ),
    );
    expect(inserted).toEqual([...shopPermissions]);
  });

  it("grants roles only permissions from the catalogue", () => {
    const granted = grantMigrations.flatMap(grants);
    expect(granted.length).toBeGreaterThan(0);
    for (const { permission } of granted)
      expect(shopPermissions).toContain(permission);
  });

  it("gives the accountant role exactly invoices:read and invoices:write", () => {
    expect(grantsOf("accountant")).toEqual(["invoices:read", "invoices:write"]);
  });

  it("gives crm_staff the customer and ticket permissions CRM agreed", () => {
    expect(grantsOf("crm_staff")).toEqual([
      "customers:read",
      "customer_notes:write",
      "tickets:read",
      "tickets:write",
      "tickets:reply",
    ]);
  });

  it("grants ticket permissions to no role but crm_staff", () => {
    const ticketRoles = grantMigrations
      .flatMap(grants)
      .filter((grant) => grant.permission.startsWith("tickets:"))
      .map((grant) => grant.roleId);
    expect(new Set(ticketRoles)).toEqual(new Set(["crm_staff"]));
  });

  it("creates a <module>_staff role for every test staff module", () => {
    const roles = [
      ...section("role", staffRoles).matchAll(/\('([^']+)', '/g),
    ].map((match) => match[1]);
    expect(roles).toEqual(testStaffModules.map(staffRoleId));
  });

  it("uses <resource>:<action> names, no wildcards", () => {
    for (const permission of shopPermissions)
      expect(permission).toMatch(/^[a-z_]+:[a-z_]+$/);
  });
});
