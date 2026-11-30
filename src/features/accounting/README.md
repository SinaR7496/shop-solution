# Accounting

## Scope and status

Invoices, VAT calculation, refund bookkeeping, financial exports. The shared app has a scaffold for this feature. See the [team directory](../../../docs/team-ownership.md) for ownership and pending cross-team decisions.

## Integration contract

Authorization: invoice reads check `invoices:read` and invoice writes check `invoices:write` with `checkShopPermission` from `@/features/admin-identity/server`. Staff get both through the `accountant` role (see the [permission catalogue](../admin-identity/README.md#permission-catalogue)); customers never hold them.

The team will record further agreed public operations, errors, and writes to shared data here. Use the [feature README template](../../../docs/templates/feature-readme.md) as the feature adds setup, contracts, and test commands. See the [feature guide](../../../docs/feature-guide.md) for folders and public imports.
