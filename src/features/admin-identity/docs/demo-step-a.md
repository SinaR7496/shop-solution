# Live demo: story step a (Admin & Identity)

Step a: **the user logs in once, centrally.** Every module accepts the session; nobody signs in a second time during the whole story. Admin & Identity presents this step and hands over to the next team in the same browser session.

## Before the demo

1. Start the app with `ENABLE_TEST_RESET=true`, `IDENTITY_TEST_PASSWORD`, `LOGISTICS_STAFF_EMAILS=staff-logistics@test.local` and the usual `DATABASE_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET` (see the [README](../README.md#run-the-admin--identity-tests)). Use `pnpm dev` or a build started with `NODE_ENV=test`; with `NODE_ENV=production` the reset is off.
2. Reset: run the shared class reset, or for identity alone `curl -X POST <app>/api/v1/identity/reset` (or `pnpm identity:reset`).
3. Have the fallback recording of this step ready.

## On stage (about 2 minutes)

1. Open the shop as a visitor and go to `/admin/users`: the app asks for the login (redirect to `/login?next=/admin/users`).
2. Sign in once on the shared login page as the presenting account (for the story: `customer@test.local`; to show the back office: `staff-admin-identity@test.local`).
3. Back on `/admin/users` without a second login: the account list with the test accounts and their `<module>_staff` roles.
4. Show that another module accepts the same session: open a Logistics page or `GET /api/v1/logistics/session` as `staff-logistics@test.local`, and `GET /api/v1/identity/session` returning the same user.
5. Optional error state: a wrong password on the login page shows an error and creates no session.
6. Hand over to the next team in the same browser: no second login until step o.

## Rehearsal checklist

- [ ] Presenter for step a agreed in class
- [ ] Rehearsal run from a reset, one login for the whole story
- [ ] Fallback recording made
- [ ] `IDENTITY_E2E=1 pnpm test:e2e identity-step-a` green against the demo app
