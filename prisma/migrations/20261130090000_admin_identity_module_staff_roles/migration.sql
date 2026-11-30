-- Admin & Identity: one staff role per module for the test accounts and the
-- demo story (role naming rule <module>_staff). Data only, no schema change.
-- A role gets only permissions its team has agreed. Roles without agreed
-- permission names stay empty until their team agrees and a new migration
-- adds the names (see the Admin & Identity README, "Staff roles per module").

INSERT INTO "role" ("id", "description") VALUES
    ('admin_identity_staff', 'Admin & Identity staff: accounts and roles'),
    ('storefront_staff', 'Storefront staff'),
    ('search_recommendations_staff', 'Search & Recommendations staff'),
    ('marketplace_staff', 'Marketplace staff: offer and seller moderation'),
    ('logistics_staff', 'Logistics staff'),
    ('accounting_staff', 'Accounting staff'),
    ('crm_staff', 'CRM staff: customer support'),
    ('marketing_staff', 'Marketing staff')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "role_permission" ("roleId", "permissionId") VALUES
    ('admin_identity_staff', 'users:read'),
    ('admin_identity_staff', 'roles:read'),
    ('admin_identity_staff', 'roles:assign'),
    ('marketplace_staff', 'offers:approve'),
    ('marketplace_staff', 'offers:block'),
    ('marketplace_staff', 'sellers:verify'),
    ('marketplace_staff', 'sellers:suspend'),
    ('crm_staff', 'customers:read'),
    ('crm_staff', 'customer_notes:write')
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
