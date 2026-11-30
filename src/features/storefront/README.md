# Storefront

## Scope and status

Shop navigation, product presentation, cart UI, UI-only checkout preview, and storefront auth pages (`/login`, `/signup`, `/register`).

- **Owned routes (`src/app/(storefront)/` and `src/app/(auth)/`):** Home (`/`), product listing (`/products`), product detail (`/products/[productId]`), cart (`/cart`), checkout preview (`/checkout`), wishlist (`/wishlist`), info pages (`/info/[slug]`), discount preview (`/discount-preview`), login (`/login`), and signup (`/signup`, `/register`).
- **Boundaries respected:** Checkout in this PR is UI-only/stubbed and does not write to `Order` or `Payment` tables; order placement, payment processing, and inventory write authority remain unassigned per the [team directory](../../../docs/team-ownership.md). Session, permission, and customer-provisioning logic belong to [Admin & Identity](../admin-identity/README.md).
- **Auth integration:** `/login` and `/signup` (`/register`) use `signInWithEmail`, `signUpWithEmail`, and `safeReturnPath` from `@/features/admin-identity` (Better Auth, PR #40). `Header`, `DiscountCodeBox`, `RequireAuth`, and `/checkout` read live sessions via `authClient.useSession()`.
- **Pending PR #42:** Cart currently uses `localStorage` (`cart-store.ts`). Once Admin & Identity PR #42 (`getOrCreateCustomer`) merges, server-side cart persistence will call `readShopActor(headers)` + `getOrCreateCustomer(actor.userId)` from `@/features/admin-identity/server`.

The account menu now links **Support** to CRM's `/account/support`, using the
same native session. This does not implement checkout persistence or purchase
attempts; order-question validation still needs the owner service.

## Integration contract

- **Client-safe entry point:** `src/features/storefront/index.ts`
- **Server-only entry point:** `src/features/storefront/server/index.ts` (uses `server-only`)
- **Shared assets:** `public/assets/` and `public/Layouts/`

See the [feature guide](../../../docs/feature-guide.md) and [feature README template](../../../docs/templates/feature-readme.md) for conventions.

## Verification

```sh
pnpm docs:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```
