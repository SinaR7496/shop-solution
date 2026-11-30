# Shared CRM port verification

Date: 2026-11-30. Target branch: `feat/crm/erp-week`, baseline
`27469664feb11f455770fd524d19c0d9f42f0673`. Changes are local and uncommitted;
no merge, push, deployment or shared-course completion is claimed.

## Executed checks

| Check                            | Result                                                                                                           |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Frozen dependency install        | Passed using the unchanged shared lockfile                                                                       |
| Shared unit/policy suite         | 477 tests passed in 49 files                                                                                     |
| Typecheck                        | Passed, including native Identity, CRM UI, routes and MCP                                                        |
| Lint                             | Passed with 3 existing Storefront checkout warnings (2 unused mock address imports and combobox ARIA attributes) |
| Documentation check              | Passed: 10 feature READMEs and 49 maintained Markdown files                                                      |
| Formatting                       | Passed                                                                                                           |
| CRM OpenAPI validation           | Passed; final license metadata removes the initial missing-license warning                                       |
| Migration on empty PostgreSQL    | All 6 shared migrations applied to a fresh isolated database; previous migrations unchanged                      |
| Standard build                   | Turbopack failed at worker-port binding (`Operation not permitted`), including the permitted retry               |
| Webpack production build         | Passed after allowing existing Google Fonts downloads and repeating after the framework advisory                 |
| Native CRM browser/API suite     | 7/7 passed, including actual native-session MCP discovery/tool calls                                             |
| Existing browser-suite discovery | Existing default configuration still discovers its 20 tests; CRM's guarded suite is opt-in                       |

The pinned shared Next.js 16.4.2 build reports a security vulnerability and
recommends upgrading. The first invocation for each bundler stopped after that
advisory; subsequent execution continued. No dependency upgrade or advisory
suppression was included in this CRM change. The existing Storefront Marketing
fetch logs a dynamic-rendering fallback during the successful build.

## Native session and persistence evidence

A separate `shop_crm_integration_test` PostgreSQL database was used, never the
normal development or shared demo database. The suite starts its own app on
127.0.0.1:3110 and explicit order-owner fixture on port 3111. Better Auth issues
actual cookies through its native signup/login endpoints; no fake-session or
CRM authentication bypass is enabled. Private generated passwords and signing
secrets stay in memory; request traces are disabled.

The successful journey creates a customer question in the browser, queries CRM's
owning API, switches to an independently authenticated staff account, persists a
reply and private note, then confirms the customer can see the reply/history and
cannot see internal notes. Desktop and 390px mobile screenshots were inspected;
no horizontal-page overflow or clipped controls was observed. Screenshots and
videos are retained under git-ignored `test-results/crm/`.

The final 7/7 run also verifies the real `/api/mcp/crm` endpoint: discovery and
own-customer tools succeed; foreign customer tools fail without data; missing
sessions return401 and missing Origin returns403.

Other checks verify foreign-customer denial, staff-only note/reply access,
same-origin enforcement, no partial writes for unknown/foreign orders and
unverified attempts, missing customer binding without automatic provisioning,
actual session/grant revocation and two resets preserving shared users,
customers, roles and migration history. Duplicate source/event IDs are rejected
by PostgreSQL. Events are explicit CRM-owned test setup, not verified owner delivery.

## Scope and external dependencies

Order lookup and order/shipment records in these tests are proposal-shaped
fixtures. They do not prove real Storefront/Logistics compatibility. The common
checkout is still UI-only and publishes no verified purchase-attempt operation;
CRM intentionally returns 503 for m. No owner-owned Order or Shipment table is
read or written by CRM, and no order number is fabricated in application code.

The read-only Identity customer-binding query is a review candidate. Ticket
grants come from Admin & Identity's `crm_staff` role. Customer provisioning and production staff assignment
remain with Identity. There is no automatic copy of records from the separate
CRM database. Real event delivery/authentication, Storefront checkout/order and
attempt interfaces, the shared independent a-o suite, five full-story agent runs,
and the course-wide live demo remain open. Historical separate-CRM test counts
must not be represented as shared-app verification.

## Manual demo readiness

`pnpm demo:crm --smoke` passed against the separate `shop_crm_demo_test`
database: native customer/staff sign-in and owning CRM API reads succeeded;
private credentials and own fixture rows were cleaned up. The launcher uses
ports 3112/3113 and adds three guard/parser checks to the shared suite (now 477
passing tests in 49 files). The seven existing native browser/API/MCP results
above remain unchanged; this is not a new full-story or agent-run claim.
See [the submission and presentation runbook](submission-and-demo.md).
