# Datrixon 3.0 alpha defensive source review

Review date: 2026-11-27. Scope: `server/` and `src/` in the new `platform/` application. This is a bounded source review conducted during active implementation, not an independent security assessment, penetration test, or certification. No external customer systems, payment accounts, live inboxes, or paid AI providers were exercised by the reviewer. No application code was edited by the reviewer.

The implementation owner was sent the concrete findings immediately. Paths and line ranges identify the code at initial review; they may shift as fixes land. Findings below are **open at initial review** unless a later resolution entry states otherwise. The release owner must rerun regression checks and reconcile this list with the final source.

## Priority meanings

- **P1:** address before enabling the affected feature for real customers; includes authorization leaks, unbounded billing risk, and incorrect trust decisions.
- **P2:** meaningful correctness, reliability, or lifecycle gap; fix or explicitly gate before the relevant production workflow.
- **P3:** hardening or experience issue that does not by itself establish a confidentiality/integrity failure.

## Findings

### P1 — Resource and export endpoints bypass recommendation redaction and sales ownership

**Evidence:** `server/domain.ts`, `row`, `recordFilter`, and `list` (initially lines 37–106); `server/core.ts`, `redact` (initially lines 104–125); `server/app.ts`, generic resource detail/list/export routes; `server/intelligence.ts`, overview-specific recommendation redaction.

`recordFilter` scopes sales customers/opportunities by owner and orders/activities through owned customers. It does not scope recommendations or shipments. `list` returns `redact(a, r)`, which initially removes only top-level cost/margin fields and encrypted secrets. A recommendation's nested action still includes `estimated_cost_cents`, supplier/warehouse IDs, and proposed purchase lines, and its evidence can contain orders owned by other sales representatives. The overview's custom redaction is not applied to the generic list, detail, or export surfaces.

**Code-based reproduction:** provision two sales owners in one tenant, with a stock recommendation referencing one owner's order. As the other owner, request `/api/resources/recommendations`, `/api/resources/recommendations/:id`, or `/api/export/recommendations`. The resource permission matrix allows sales, the row filter is empty, and generic redaction does not scrub nested action/evidence. Likewise `/api/resources/shipments` returns shipments for unowned customer orders because shipment ownership is not joined through orders/customers.

**Impact:** same-tenant record authorization and financial-field boundaries differ by endpoint. Hiding overview fields is insufficient if the API can retrieve the original record.

**Required correction:** centralize row filters, dependent-record ownership checks, and resource-aware redaction; apply them to list, detail, export, search, intelligence, notifications, and error evidence. Add paired-owner tests and assert both absence of foreign record IDs and absence of nested purchase costs.

### P1 — Sales users can complete other owners' customer-linked tasks

**Evidence:** `server/catalog.ts`, `writeRoles.tasks`; `server/domain.ts`, `patch` and `row`.

Task mutations are allowed for sales. `patch` checks the target through `row`, but `row` initially ownership-checks only customers and opportunities. A sales user who knows a same-tenant task ID can therefore submit the current version and set `status='complete'` for a task linked to another owner's customer. The task list also has no sales ownership filter.

**Code-based reproduction:** create customer A and a task for A under sales user A; call PATCH `/api/resources/tasks/:id` as sales user B with `{version: currentVersion, status: 'complete'}`. Tenant filtering passes; no ownership check is applied to the task's customer. This scenario was reasoned from the code, not run by the reviewer.

**Required correction:** define an explicit policy for customer-linked, employee-assigned, and unassigned tasks. Enforce it in both list and locked mutation lookup, not only in the UI.

### P1 — Audit activity refreshes data freshness without a source refresh

**Evidence:** `server/intelligence.ts`, `overview` initially lines 291–305 and `answer` initially line 738; `server/core.ts`, `audit`.

Freshness initially uses the newest event's `created_at`. Every audit inserts an event, including answered questions, intelligence evaluations, settings changes, and exports. These events do not establish when inventory, orders, or supplier evidence was observed. An unrelated recent operation can make old source records appear fresh. With no events, `stale` initially evaluates to false.

**Code-based reproduction:** while evidence is still under the 48-hour threshold, ask a supported question. Its audit/event becomes the latest event. Ask again within 48 hours of that audit, even when the underlying source records are older than policy. The freshness clock has been extended without any source synchronization. A settings mutation or evaluation can have the same effect.

**Impact:** the fail-closed stale-evidence guard can be bypassed by ordinary application activity. The displayed business cutoff is today's date even when the source observation is older.

**Required correction:** track source observation/synchronization timestamps independently of audit history, scoped to each required dataset or connector. Unknown timestamps must withhold an answer that requires freshness. Local operational writes may explicitly refresh the datasets they author, but never unrelated source collections. Tests must show that asking, exporting, or changing settings does not refresh evidence.

### P1 — Distinct signed Stripe events can roll subscription state backward

**Evidence:** `server/integrations.ts`, `billingWebhook`, initially lines 309–362; `server/migrations/001_core.sql`, `billing_events` and `subscriptions`.

Signature verification and event-ID deduplication are present. However, every distinct subscription created/updated/deleted event initially overwrites the tenant subscription using event metadata, without an event ordering/version guard, current-subscription-ID match, or retrieval of canonical current provider state. Deduplication does not establish ordering.

**Code-based reproduction:** process a newer cancellation event, then a delayed older active/created event with a different event ID and the same tenant metadata. Both signatures can be valid and both IDs unseen. The second unconditional UPDATE restores the stale active status. An event for an older subscription can similarly overwrite the current subscription association.

**Impact:** entitlements can be re-enabled after cancellation or disabled after a valid upgrade. No live Stripe request was made by the reviewer.

**Required correction:** persist provider event time/current subscription association and handle out-of-order events, preferably reconciling the canonical provider subscription. Verify expected price/plan mapping, tenant/customer/subscription association, event mode, and permitted transitions. Test duplicate, reordered, old-subscription, and missing-tenant cases with signed fixtures before enabling billing.

### P1 — Checkout retries can create multiple payable subscriptions

**Evidence:** `server/integrations.ts`, `checkout`, initially lines 265–307.

Checkout initially checks only `stripe_subscription_id` in the database. That field is populated asynchronously by a later subscription webhook. There is no pending checkout record, lock covering the reservation, or stable provider idempotency key. Two requests before the webhook can both create a new hosted checkout session; a lost response followed by retry has the same problem.

**Code-based reproduction:** issue two owner checkout requests while no subscription ID is persisted; both reads pass, both calls create a subscription-mode session. Completing both sessions can create duplicate recurring subscriptions. The reviewer did not create any live checkout.

**Required correction:** transactionally reserve a pending checkout operation per organization/plan, use a stable provider idempotency key, store/reuse a still-open checkout session, and reconcile expired/completed sessions. Do not hold a database transaction open for arbitrary provider latency. Test concurrent checkout initiation and network retries with a provider stub.

### P1/P2 — Subscription gating blocks organization deletion after cancellation

**Evidence:** `server/app.ts`, entitlement middleware initially lines 451–478 and DELETE `/api/organization` initially line 822; `server/lifecycle.ts`, `deleteOrganization` initially lines 58–68.

The deletion service correctly requires connected subscriptions to be canceled before deleting an organization. The earlier entitlement middleware permits mutations only for an active/trialing organization, except billing/logout/support routes. Organization deletion is not initially exempted. Therefore canceling the subscription makes the required deletion endpoint inaccessible with HTTP 402. Expired-trial owners have the same lifecycle problem.

**Code-based reproduction:** use a tenant with `stripe_subscription_id` set and status `canceled`, then DELETE `/api/organization` with owner CSRF and exact organization-name confirmation. Middleware rejects before the deletion service can permit it. This was source reasoning, not an executed deletion.

**Required correction:** exempt the narrowly defined organization deletion route from active-subscription gating while retaining ownership, exact-name, subscription-cancellation, transactional cleanup, and audit controls. Add canceled-subscription and expired-trial deletion tests.

### P1/P2 — Paid AI routing occurs before quota enforcement and may escape usage accounting

**Evidence:** `server/app.ts`, intelligence ask route initially lines 624–663; `server/ai-provider.ts`, `routeQuestion`; `server/intelligence.ts`, `answer` initially line 669.

The route calls the configured provider before `answer` consumes the question quota. A user who has exhausted the quota can still trigger provider traffic; the later quota failure occurs after the billable network call. A request mapped to an unauthorized metric can also call the provider and then fail authorization. Provider-token accounting is inside the answer transaction and is skipped/rolled back on these errors.

**Code-based reproduction:** enable a provider, exhaust the question quota, then submit another question. The provider call happens before the quota increment/rejection. Repeat requests up to the general rate limit. This was not exercised against a paid provider.

**Required correction:** atomically reserve request/provider budget before network work; use plan-aware limits, account for attempted paid calls even if downstream authorization or answering fails, and separately authorize the proposed intent. Provide bounded retries/timeouts and a provider token/cost ceiling.

### P2 — Model intent routing can silently discard unsupported scope qualifiers

**Evidence:** `server/ai-provider.ts`, `intentQuestions` and `routeQuestion`; `server/app.ts`, ask route; `server/intelligence.ts`, canonical approved-question catalog.

The deterministic answer catalog is narrow, which is good. A configured provider can nevertheless map arbitrary user text to a canonical question, dropping requested date, warehouse, customer, or comparison scope. The canonical question then passes the deterministic catalog. The UI/API discloses `interpreted_question`, but there is no deterministic guard that ensures the requested scope is supported.

**Code-based reproduction:** a provider classifies a question asking for a future-period or single-customer pipeline as `pipeline`; the application computes current organization-wide weighted pipeline. No numbers are invented, but the returned computation does not answer the user's requested scope. The system prompt requests abstention, which is not an enforced boundary.

**Required correction:** reject unsupported date/entity/filter qualifiers before provider routing, or return a clearly labeled proposed interpretation requiring user acceptance. Test that unsupported scope cannot be converted into an apparently answered current-global query by a faulty provider stub.

### P2 — Reset tokens remain valid after another reset succeeds

**Evidence:** `server/auth.ts`, `resetRequest` and `useAuthToken`.

Successful reset changes the password, revokes sessions, and marks the consumed token used. Other outstanding reset tokens for that user are initially left usable until expiry. After a user recovers their account, a previously exposed but unused reset link can still reset it again during the two-hour window.

**Required correction:** when a reset succeeds, atomically revoke all outstanding reset tokens for the user. Consider invalidating old verification tokens as appropriate and recording a credential-change audit/notification. Test two outstanding reset links: consume the first, then assert the second fails. This is hardening beyond the already implemented session revocation.

### P2 — Scoped recommendation evaluation can race operational mutations

**Evidence:** `server/intelligence.ts`, `evaluate` and `recommendationAction`; `server/domain.ts`, stock allocation, receiving, and purchase creation.

Recommendation execution reevaluates evidence and checks recommendation version in one transaction, a good defense against straightforward stale approvals. However, evidence reads do not initially lock all contributing inventory, order, purchase, product, and supplier rows, and the pg adapter uses default read-committed transactions. A concurrent receipt/allocation/purchase can commit after evaluation but before approved purchase creation. The recommendation row lock alone does not protect source facts.

**Code-based reproduction:** pause an execute transaction after evaluate computes shortage; commit a second transaction receiving sufficient stock or adding inbound supply; resume execution to create the now-unnecessary purchase. No concurrent stress test was run by the reviewer.

**Required correction:** choose and document serializable execution with retry or a consistent lock/version strategy for operational source rows. Recheck the proposal's source-version set immediately before mutation under those guarantees. Maintain deterministic lock order and test concurrent receipt/execute scenarios.

## Positive controls observed

- SQL resource identifiers originate from allow-lists; values use parameters.
- Tenant IDs participate in domain keys and foreign keys; tenant tables receive RLS policies and `scoped` sets the tenant configuration transaction-locally.
- Session tokens use random bytes and hashes; passwords use scrypt with salts and timing-safe comparison; reset revokes active sessions.
- Server mutation routes require a configured Origin and session CSRF token, with separate authentication rate limiting.
- Demo provisioning and the local token mailbox are disabled in production; the mailbox also checks loopback socket origin.
- Inventory allocation and shipment mutations use conditional updates, row/version checks, and transaction rollback; shipment and manual payment semantics are disclosed.
- Return quantities are checked against ordered/delivered quantities under a locked order, with credits explicitly separated from money transfer.
- Recommendations enforce distinct requester and approver identities and reevaluate before action; sandbox carrier results are labeled simulated.
- Provider URLs are operator configuration, use HTTPS, reject redirects, and have timeouts. Shopify hosts are constructed from a restricted shop slug rather than an arbitrary user URL.
- AI providers select a bounded intent rather than generating SQL, business totals, or actions.
- Stripe raw-body signature verification precedes subscription mutation, and event IDs are deduplicated transactionally.
- Organization cleanup checks exact-name confirmation, connected-subscription state, and writes a retained platform audit hash.

These controls reduce risk but do not by themselves establish production readiness. In particular, RLS requires testing under a non-superuser/non-BYPASSRLS runtime role; using an embedded privileged engine or a PostgreSQL superuser does not prove enforcement.

## Validation boundary and required follow-up

The reviewer inspected code and traced concrete request/data paths. The reviewer did **not** run new HTTP exploit tests, payment webhooks, SMTP delivery, load tests, provider calls, production PostgreSQL RLS tests, or deletion workflows in this review task. Existing platform tests should not be assumed to cover these findings merely because they pass.

Before launch, require regression tests for each accepted correction; a real PostgreSQL test using the intended least-privilege runtime role; backup/restore exercise; real provider credential tests in controlled staging; accessibility and responsive workflow checks; concurrency tests for stock and approvals; bounded request/provider budgets; identity/account-deletion behavior; and an independent security review.

## Resolution log

The implementation owner should append exact fixes and passing test names/results here. Until that is done, this is a dated findings report, not a claim that the final implementation still contains every issue listed above.

### Follow-up source reconciliation — 2026-11-27

The reviewer re-read the revised implementation and expanded `tests/platform.test.ts` after the owner reported **30 tests passed, 0 failed**. That execution result was reported by the implementation owner; this follow-up reviewer inspected the test assertions and corrected source, and did not rerun the suite or exercise live providers. The following table supersedes the initial open statuses for the specific paths addressed.

| Initial finding | Current disposition | Source correction and regression evidence |
| --- | --- | --- |
| Resource/export recommendation costs and dependent ownership | **Main API paths corrected; residual projection hardening below** | `permissions.recommendations` excludes sales from raw resource/detail/export; `redact` scrubs nested recommendation actions for restricted roles; `recordFilter` joins shipments/invoices/returns through owned orders/customers; `row` now applies the same filter to detail/mutation lookup. The `dependent sales records, detail APIs and exports share ownership policies` test asserts denied raw recommendation list/export and inaccessible foreign shipment detail. Sales overview recomputes exposure and limits evidence to assigned orders. |
| Sales completing another owner's task | **Corrected in source; covered by denial test** | Shared task filter allows customer ownership or an employee row linked to the actor. `row` applies that filter before PATCH. The dependent-record regression test verifies a foreign task cannot be completed. Organization-wide/unassigned tasks are not implicitly exposed to every sales user. |
| Audit events renewing source freshness | **Original renewal path corrected; empty-source edge below** | New `source_observations` stores observation times separately. `audit` updates observations only for listed actual domain-write actions and relevant datasets, not questions/evaluation/exports. Overview reads source observations; answering checks required metric sources and refuses pending exception-evaluation state. `source freshness cannot be renewed by questions, evaluation or export` ages observations and verifies questions remain withheld after evaluation/export. |
| Out-of-order signed billing events | **Corrected by canonical reconciliation; fixture-tested only** | New `server/billing.ts` verifies signature/mode, acquires the tenant advisory lock, retrieves canonical provider subscription state, checks tenant/checkout/customer/current-subscription association and configured price, and deduplicates event IDs. It records the maximum provider event timestamp. The signed-event fixture verifies duplicate rejection, invalid signature rejection, and cancellation remaining canceled after an older active payload. No live Stripe webhook was processed. |
| Duplicate checkout after retry/concurrency | **Corrected for initial scenario; fixture-tested only** | A per-tenant transaction reserves `billing_checkout_requests` with a stable request key; provider session creation uses that key as Stripe idempotency key, then stores/reuses the returned URL. Pending different-plan requests are rejected, and old pending requests require operator reconciliation instead of blindly creating another chargeable session. The concurrent checkout fixture asserts one unique idempotency reservation and one database request row. Provider-guaranteed idempotency still needs staging validation. |
| Canceled/expired subscription prevents organization deletion | **Corrected in routing; regression-covered** | Entitlement middleware exempts the narrow DELETE organization route; lifecycle owner/name/subscription guards remain. `expired and canceled organizations can delete only their own confirmed data` verifies wrong-name denial, canceled-tenant cleanup, session invalidation, and another tenant remaining usable. |
| AI request before quota / dropped usage | **Original ordering corrected; bounded alpha budgets** | The ask route reserves question usage, provider-request count, and a provider-budget allowance in a committed scoped transaction before calling `routeQuestion`. Actual returned tokens are recorded in a separate transaction before deterministic answering, so a later answer failure does not roll that accounting back. Obvious financial requests are role-checked before routing. A quota regression checks exhausted question quota returns 429 before routing. This is a request/reservation budget, not yet a reconciled provider-invoice dollar ceiling. |
| Model discards unsupported scope | **Partially mitigated; broader scope assurance remains a gate** | The route disables provider routing for recognized year/relative-time/`for`/customer qualifiers; the unchanged deterministic catalog then withholds those unsupported questions. Provider output remains one of the reviewed intents and API output discloses the interpreted question. This regex is not a complete parser for every warehouse/customer/region qualifier; see remaining limitations. |
| Other outstanding reset links survive a reset | **Corrected in source; targeted two-token regression still recommended** | `useAuthToken` now marks every unused reset token for the user consumed after changing the password and deleting sessions. The existing end-to-end auth test covers register/verify/invite/reset and old-password denial, but the reviewer did not see a specific assertion creating two distinct reset links and rejecting the second after first consumption. |
| Concurrent source changes after proposal reevaluation | **Known application race addressed by serialization; production concurrency validation remains** | `scoped` now takes a transaction-scoped advisory lock derived from tenant ID. Application operational writes and recommendation reevaluation/execution participate in that same lock, serializing their source reads and writes. Row locks, versions, transactional mutations, and independent approval remain in place. The stale execution/atomic allocation tests cover sequential conflicts; sustained concurrent tests on the intended PostgreSQL deployment are still required. |

The revised suite also contains a **restricted-role RLS test**, which sets a non-superuser role in the test database and asserts cross-tenant reads are denied. This is stronger than merely observing RLS DDL while running privileged queries. It does not replace a test against the eventual managed PostgreSQL service with its actual runtime grants, connection pool, TLS configuration, and backup/restore environment.

### Residual findings and explicit production gates

1. **P2: Sales overview still needs fully scoped presentation.** The sales recommendation projection replaces explanation/evidence/impact/action but spreads the original row, preserving a title such as “product: N units short of commitments” whose quantity can derive from organization-wide demand. Overview timeline filters events by module permission, not dependent ownership, so sales can still receive IDs/timestamps of other owners' order/activity events. Raw dependent API authorization is corrected; these remaining disclosures are narrower presentation paths. Use generic sales recommendation titles and assigned-record event projection, or omit the timeline for sales. The reviewer reported both to the owner.
2. **P2: Required empty datasets are omitted from source freshness.** `source_freshness` initially includes only datasets with rows. If an organization has some unrelated records but no inventory observation/rows, the inventory metric's required-source filter can match no stale source and return zero with an empty inventory evidence ID set. Treat each required dataset as explicitly observed-empty or unavailable, and fail closed on the latter. The all-empty-organization guard is useful but does not cover partially initialized organizations. This was reported to the owner for correction.
3. **P2: Unsupported-scope detection remains lexical.** Questions phrased as “inventory at Denver warehouse” or with an unrecognized possessive customer name can still be mapped by a faulty provider to a current global metric, despite the newly added qualifier guard. A reviewed structured-intent schema with explicit scope support, or a confirmation/withheld response for unsupported qualifiers, is the stronger production boundary. Keep `interpreted_question` visible and do not market the current router as general business question answering.
4. **P2/operational: Billing pending-session expiry requires operator reconciliation.** This is an intentional safe failure rather than duplicate charging. The owner must provide a support procedure for expired/abandoned checkout reservations and validate upgrades, cancellations, portal configuration, real webhook delivery/retry, SDK idempotency behavior, price mapping, event mode, and subscription renewal in controlled Stripe staging before enabling purchases.
5. **Operational: Provider budgeting is conservative alpha accounting, not complete cost reconciliation.** Fixed monthly question/request/reservation limits bound traffic. Real provider input/output token behavior, failures with billable but missing usage, streaming response-size enforcement, per-plan commercial limits, and dollar spend monitoring still need controlled staging validation. SMTP delivery/retry and Shopify credential/scope behavior likewise remain unverified live integrations.
6. **Operational: Tenant-wide advisory locking favors correctness over throughput.** Every participating scoped operation serializes per organization, including reads. Measure long queries, network calls held inside transactions, lock waits, cancellation, and load before promising concurrent-user capacity. The billing canonical-state retrieval currently holds its tenant lock across a bounded provider call; this trades correctness for temporary tenant contention and needs monitoring.
7. **Launch gate: Identity deletion remains a support process.** Organization deletion preserves the global user identity for memberships in other organizations and tells the caller to request identity deletion through support. This is disclosed behavior, not a complete automated person-level erasure workflow. Support must have a reviewed operational procedure before accepting customer personal data.

No additional critical vulnerability was established during this reconciliation. The original priority issues should not be described as still wholly open, and this report should not be described as a clean independent security sign-off. Ship the current work as an alpha/evaluation build with the remaining production gates explicit.

### Final bounded reconciliation — 2026-11-27

The owner subsequently reported **36 tests passed, 0 failed**, with one final fresh-install execution still pending at the time of this note. The reviewer inspected the exact follow-up code and test additions without rerunning tests or performing a broader re-audit. This status supersedes residual findings 1–3 and the missing reset-link regression noted above:

- **Sales overview projection corrected:** recommendation titles are now the generic “Review an assigned customer commitment.” Timeline entries for customer-dependent sales modules are filtered against the actor's scoped record IDs. Original source costs and foreign order evidence remain withheld as described in the earlier resolution.
- **Empty required sources fail closed:** `answer` now withholds when a required dataset has no records, rather than accepting an unrelated initialized dataset as proof of a zero inventory balance. `source_freshness` explicitly includes order-line and permitted purchase-line observations, so source age is not silently skipped for those dependent facts. The new `missing required datasets never become a zero-valued grounded answer` regression covers this boundary. The alpha deliberately withholds instead of claiming a certified observed-empty result.
- **Provider scope changes require explicit user acceptance:** when a configured router proposes a canonical question different from the supplied wording, the route returns `status: 'interpretation_required'`, the proposed interpretation, and an empty evidence list before computing business facts. The UI exposes an explicit “Ask: [interpreted question]” action. This addresses silent qualifier loss without depending solely on the lexical qualifier guard. The provider may still propose an imperfect interpretation; the user can see and decline it, and subsequent answering still runs server role/trust/freshness checks.
- **Outstanding reset links have a targeted regression:** `successful reset invalidates all other outstanding reset links` now explicitly exercises the multi-link invalidation case, in addition to the existing source correction and auth lifecycle test.
- **Demo personas remain a disclosed simulation:** `/api/demo/persona` checks both `actor.demo` and `NODE_ENV !== 'production'`, uses the current tenant ID, and rotates the session to a selected synthetic tenant member. The UI labels simulated identities. A real organization cannot use this endpoint; a new test checks that denial and the sales persona's four assigned synthetic customer records. Persona switching is not evidence of enterprise authentication or a way to bypass independent approval in real organizations.

No urgent new concern was identified in these exact follow-up changes. The remaining gates continue unchanged: live Stripe/SMTP/Shopify/AI staging validation; production PostgreSQL runtime-role/RLS verification; sustained concurrency, timeout, and load tests; provider-dollar reconciliation; abandoned checkout support procedures; backup/restore verification; and a reviewed person-level identity deletion process. A passing embedded evaluation suite and this source review do not authorize a production-readiness or compliance-certification claim.

### Release-owner outcome correction and final validation — 2026-11-27

The implementation owner found and corrected a separate correctness issue after that bounded review: executing an internal follow-up task previously removed the delayed shipment from exposure even though the shipment remained delayed. Migration `006_exception_outcomes.sql` separates active source conditions from proposal status. Exposure follows the current source condition; an identical executed proposal is retained instead of regenerated, and only resolving source evidence clears that condition. The regression `executed follow-up tasks preserve exposure until the delivery outcome and do not duplicate proposals` passed in both final runs. Final counts are **37 passed, 0 failed** in the working checkout and the separately installed fresh directory, with production builds passing in each. A final browser evaluation retained the executed proposal and its $2,404 delayed-order exposure inside the $5,518 deduplicated total. These are owner-run validation results, not an additional independent security sign-off. Raw logs and environment limitations are recorded in `../VALIDATION.md` and `../validation/`.
