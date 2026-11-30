-- Accounting: invoice permissions and the accountant staff role, agreed with
-- Accounting on 2026-11-30. Data only, no schema change. Must match
-- src/features/admin-identity/types/shop-permission.ts.

INSERT INTO "permission" ("id") VALUES
    ('invoices:read'),
    ('invoices:write')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "role" ("id", "description") VALUES
    ('accountant', 'Accounting staff: invoices')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "role_permission" ("roleId", "permissionId") VALUES
    ('accountant', 'invoices:read'),
    ('accountant', 'invoices:write')
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
