-- Admin & Identity: first permission catalogue, taken from the agreed catalogue
-- of the Admin & Identity service (migrations 0003-0006, 0010). Data only, no
-- schema change. Must match src/features/admin-identity/types/shop-permission.ts.
-- Seller access is not a role here: it comes from SellerMember. Logistics and
-- Marketing permissions follow once their names are agreed.

INSERT INTO "permission" ("id") VALUES
    ('users:read'),
    ('roles:read'),
    ('roles:assign'),
    ('offers:approve'),
    ('offers:block'),
    ('sellers:verify'),
    ('sellers:suspend'),
    ('products:write'),
    ('customers:read'),
    ('customer_notes:write')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "role" ("id", "description") VALUES
    ('admin', 'Administrator of user accounts and roles'),
    ('auditor', 'Read-only access to accounts and roles'),
    ('moderator', 'Back-office staff: products and moderation'),
    ('support_agent', 'Customer support staff')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "role_permission" ("roleId", "permissionId") VALUES
    ('admin', 'users:read'),
    ('admin', 'roles:read'),
    ('admin', 'roles:assign'),
    ('auditor', 'users:read'),
    ('auditor', 'roles:read'),
    ('moderator', 'offers:approve'),
    ('moderator', 'offers:block'),
    ('moderator', 'sellers:verify'),
    ('moderator', 'sellers:suspend'),
    ('moderator', 'products:write'),
    ('support_agent', 'customers:read'),
    ('support_agent', 'customer_notes:write')
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
