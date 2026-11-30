-- Admin & Identity: the test staff role for Accounting gets the invoice
-- permissions Accounting agreed on 2026-11-30 (PR #49, role accountant), so
-- staff-accounting@test.local can act in the demo story (steps f, k, o).
-- Data only, no schema change. Must match
-- src/features/admin-identity/types/shop-permission.ts.

INSERT INTO "role_permission" ("roleId", "permissionId") VALUES
    ('accounting_staff', 'invoices:read'),
    ('accounting_staff', 'invoices:write')
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
