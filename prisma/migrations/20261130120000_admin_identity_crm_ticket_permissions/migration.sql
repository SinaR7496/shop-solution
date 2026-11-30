-- Admin & Identity: ticket permissions requested by CRM (fork issue #18).
-- Data only, no schema change. Tickets themselves (model, pages, APIs) belong
-- to CRM; Admin & Identity adds only the permission names and grants them to
-- crm_staff. Must match src/features/admin-identity/types/shop-permission.ts.
-- customer_notes:write stays until CRM says whether tickets replace it.

INSERT INTO "permission" ("id") VALUES
    ('tickets:read'),
    ('tickets:write'),
    ('tickets:reply')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "role_permission" ("roleId", "permissionId") VALUES
    ('crm_staff', 'tickets:read'),
    ('crm_staff', 'tickets:write'),
    ('crm_staff', 'tickets:reply')
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
