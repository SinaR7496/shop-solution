# CRM exercise status

Date: 2026-11-30. Branch: `feat/crm/erp-week`. Local review candidate; nothing
merged, pushed or deployed.

**Working in the shared app:** native Better Auth login, canonical read-only
user/customer binding, staff customer search, own-customer questions/replies,
staff responses, internal customer notes and deterministic history. CRM-only
PostgreSQL tables and a forward migration preserve existing shared data. Ten
MCP tools use the same session and permission checks as screens and APIs.

**h/i:** CRM persistence, customer submission, staff answer and customer-visible
readback are tested in the shared app. Order validation and sale/shipment data
still use explicit owner fixtures; these are not complete real shared story steps.

**m/n:** Failed-attempt tickets retain their contract shape, but creation is
safely refused with 503 because no purchase-attempt owner interface exists. No
order is invented. The real failed-purchase/report/reply journey remains blocked.

**Evidence:** shared unit/policy suite 477/477; native PostgreSQL browser/API/MCP
suite 7/7; typecheck, docs, formatting and Webpack build passed. Three existing
Storefront lint warnings remain. See [verification](verification.md) for final
native MCP results, build limitations, screenshots and exact scope.

**Review needed:** Admin & Identity for the minimal binding query, ticket
permissions and support-agent grants; shared schema maintainer for canonical
foreign keys; affected Storefront/Logistics teams and two independent groups
before merge. CRM does not provision accounts/customers or assign production roles.

**Still missing course-wide:** real orders/attempt lookup and checkout, verified
owner event delivery, shared reset orchestration, independent a-o system tests,
whole-story agent evidence, team presenters and full-story fallback recording.
The pinned Next.js version also reports a security advisory requiring a separately
reviewed upgrade. A CRM port alone does not establish full exercise completion.
