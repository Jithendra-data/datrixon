# Existing Datrixon repositories: source audit

Audit date: 2026-11-27. This document audits the existing products, not the new platform. Paths below are relative to the named repository. Findings distinguish code inspection, tests executed in this audit, and unverified operating assumptions.

## Immutable source baseline

| Repository | Inspected default-branch commit | Release evidence | License |
| --- | --- | --- | --- |
| [Datrixon ERP](https://github.com/Jithendra-data/datrixon) | `ab41fa523306d3f7f595f99e5692a7b5d2bc28ab` | Public GitHub release `v2.0.0`, published 2026-10-01; local tag present | MIT; copyright Jithendra-data |
| [Datrixon AI CRM](https://github.com/Jithendra-data/datrixon-ai-crm) | `d841cd640b41e6b9e86b9fea71d5801d710b2c0a` | GitHub Releases API returned an empty list; package version `1.0.0` | MIT; copyright Datrixon AI CRM contributors |

Release API reads: `https://api.github.com/repos/Jithendra-data/datrixon/releases?per_page=20` and the equivalent AI CRM path. An empty Releases response does not mean the CRM is unversioned source; its commit remains the reproducible baseline.

No `AGENTS.md` was found inside either first-party checkout. Stable branches, releases, existing dashboard source, and existing deployment files should remain unchanged. The new platform belongs in its own `platform/` directory and isolated branch, with its own migration and validation boundary.

## 1. Datrixon ERP Intelligence

### Actual architecture

`etl/run_pipeline.py` orchestrates a batch pipeline: synthetic master/transaction generation, source quality controls, versioned source contracts, normalized CSV staging, a SQLite warehouse, analytics, independent reconciliation, governance enrichment, publication contract checks, and an atomic replacement of `web/data/dashboard.json`.

The implementation does more than render a dashboard. A candidate JSON publication is validated again after serialization. Run manifests record source SHA-256 hashes, dependency versions, business cutoff, run ID, source commit, working-tree state, timing, memory measurements, and published-artifact hash. The warehouse and candidate publication are copied into a run evidence bundle before replacing the approved public artifact. A failure records its stage and does not replace the approved JSON. This is worth preserving as a trust pattern.

The execution path is Python/Pandas plus SQLite. T-SQL files under `sql/01_database` through `sql/08_validation` are separate warehouse design assets; they are not evidence that a SQL Server deployment is operating. `sql/sqlite/warehouse.sql` defines the warehouse actually executed by the pipeline.

The website is a static HTML/CSS/JavaScript distribution under `web/`, deployed to GitHub Pages. Its JavaScript consumes a publication artifact rather than a shared transactional application API.

### Data model and measures

The SQLite schema includes date, customer, product, warehouse, vendor, and sales-representative dimensions; invoice-line sales, inventory transaction, purchase-line, and return facts; purchase receipt events; and order service information. Facts retain natural source identifiers and enforce relational links.

Examples of implemented semantics:

- Invoice-line revenue and COGS feed gross profit and gross margin.
- Inventory is a transaction ledger grouped by product and warehouse, rather than an unexplained dashboard balance.
- `etl/operational.py` computes consumption windows, inventory cover, inbound purchase quantities, expected purchase dates, remaining purchase value, and late days.
- `validation/publication.py` checks five independent reconciliations: revenue, gross profit, units, ending inventory value, and open purchase-order value.
- Source arithmetic and key controls must pass. The synthetic negative-stock scenario is an explicit, narrow exception with a visible reason; it is not a blanket acceptance of bad physical inventory data.

`governance/metrics/metric_registry.json` has 19 definitions, of which 16 are executable/certified for the demonstration. Net sales, average order value, and overall return rate remain uncertified because the underlying credit, cancellation, and denominator policies are unresolved. Their existence in the catalog must not be represented as working financial answers.

### Governance and AI boundary

`governance/trust.py` names ten dimensions: schema, quality, referential integrity, freshness, reconciliation, metric certification, lineage, access policy, contract, and semantic equivalence. Missing dimensions fail closed. `governance/lineage.py` combines actual SQL-authorizer reads with reviewed loader mappings and validates that certified metrics connect source columns to downstream consumers.

`web/js/governed-ai.js` implements a deterministic, allow-listed question parser and answer provider. Unknown questions, unsupported periods, restricted fields, absent approval, stale publication, failed reconciliation, and uncertified metrics are blocked. It exposes definitions, executed query references, controls, lineage, data version, and business cutoff. It does not call a live language model.

Browser role switching and local audit are demonstration controls. The complete publication is a client-readable static artifact; role-dependent hiding is not server authorization. Do not ingest customer confidential data into the public Pages artifact or promote this distribution as secure tenant isolation.

`etl/mock_erp_adapter.py` has a functioning, tested invoice change contract with source/legal-entity keys, integer USD cents, upsert/delete operations, monotonic versions, conflict rejection at equal versions, and transaction rollback. It is explicitly a mock contract, not a Dynamics 365 connector.

### Runtime, CI, and release controls

Python dependencies are pinned in `requirements.txt` (`pandas`, `numpy`, Faker, date/time dependencies). JavaScript checks use Node core's test runner and Playwright for browser tests; the package is version 2.0.0. Existing CI selects Python 3.12 and Node 22, installs the Python requirements and frozen pnpm dependencies, runs Python and Node regression/security tests, executes pipeline replay/integration checks, validates publication and governance, runs browser recovery tests, and checks JavaScript syntax.

Pages deployment is gated on CI and only triggered on `main` pushes or explicit workflow dispatch. A separate weekly synthetic refresh workflow generates, validates, commits the approved publication, retains evidence, and deploys Pages. That workflow is not a general customer-data integration scheduler. It must not be carried onto a new production dataset without reviewing credentials, approval boundaries, data classification, and retention.

### Missing commercial capabilities

No secure customer registration, password/reset/invitation lifecycle, authenticated organizations, operational order entry, inventory reservation, receiving transactions, shipment execution, carrier credentials, subscription billing, or customer support portal is established by the existing ERP code. It is a governed analytics reference implementation, not an operational ERP replacement.

## 2. Datrixon AI CRM

### Actual architecture

The CRM is a modular TypeScript monolith with React 19 and App Router conventions, built through Vinext to a Cloudflare Worker. `app/api/[...path]/route.ts` owns transport, sessions, same-origin checks, request limits, response headers, and server provider configuration. `lib/crm/service.ts` owns validated domain commands. `lib/crm/repository.ts` owns prepared SQL, workspace loading, transactional batches, audit rows, and hashed session lookup.

There are two distributions:

1. The Worker edition enforces server-side controls against SQLite/D1.
2. The GitHub Pages edition runs SQLite/WASM in the visitor's browser through `static-demo/`, `lib/crm/transport.ts`, and `lib/crm/browser-database.ts`. It reuses domain services but has no trusted server or secure login. Its banner explicitly discloses this boundary.

This distinction is material. The same visible workflow in Pages is not proof of production enforcement.

### Database and integrity

`db/schema.ts` plus three `drizzle/*.sql` migrations define 40 tables. Domain entities use compound `(workspace_id, id)` primary and foreign keys. The model covers workspaces, users, teams, territories, sessions, rate limits, accounts, contacts, stages, opportunities, stakeholders, stage history, activities, tasks, notes, products, orders/lines, quotes/lines, cases, leads, campaigns, tags, data sources, recommendations, agent runs, quality issues, workflow rules/runs, notifications, memories, AI requests, approvals, snapshots, feedback, and ingestion provenance.

Money is represented in integer USD cents. Opportunity updates have optimistic versions. Core data links are workspace-bound at the database layer. Audits are part of mutation transactions. `loadData` retrieves a consistent bounded workspace snapshot through one batch; it rejects more than 2,000 rows per operational table instead of silently truncating analytics. This is a useful correctness guard but a significant scale limit, not pagination.

The CRM has no supplier, purchase-order, warehouse, physical inventory, shipment, carrier quote, invoice ledger, or workforce HR domain tables. Its `orders`/`order_lines` are CRM order records; `status='paid'` contributes a paid-order-value metric, not a GAAP revenue recognition system.

### Authentication and permissions

`security.ts` has a deny-by-default action matrix for Administrator, Executive, Sales Manager, Sales Representative, Customer Success, Support, and Analyst. A sales representative's data is scoped to owned accounts and dependent records. The route validates same-origin POSTs and caps bodies; mutations use strict Zod discriminated unions with allow-listed actions and valid calendar-date checks.

Sessions use random tokens, SHA-256 hashes in the database, expiry, and HttpOnly/SameSite cookies, with Secure added under HTTPS. These are useful session primitives. Nevertheless, the entry point provisions an isolated 24-hour synthetic workspace and lets visitors switch synthetic personas. There is no real customer password, verified-email, MFA, organization invitation, SSO, or billing lifecycle.

The public rate limits include a global daily provisioning bucket and per-workspace minute mutation bucket. Retention/cleanup and distributed-operating behavior require production design. Do not represent quota counters as a fully evaluated abuse-protection service.

### Implemented CRM and intelligence workflows

Code inspection finds functioning commands for opportunity creation/update, activities, task/notification handling, quality acknowledgment, agent/workflow execution, meeting briefs, snapshots, scoped questions, synthetic email ingestion, recommendation feedback, and independently approved internal planning.

`intelligence.ts` computes explainable opportunity risk and customer health. Factors include engagement age, stage age, close-date movement, missing next actions, critical cases, and stakeholder coverage. Scores are heuristics, explicitly not learned probabilities.

`history.ts` persists versioned account frames and calculates exact changes with source record contributions, matched-account coverage, and baseline age. `memory.ts` creates source-versioned customer memory; `priorities.ts` ranks actionable items for roles. `agents.ts` defines deterministic analytical agents rather than unconstrained autonomous model tools.

`ingestion.ts` is a synthetic email-event adapter with strict input validation, idempotent external IDs, conflicting-payload rejection, future-time rejection, exact unique contact matching, source provenance, and atomic activity/memory/snapshot updates. It is not a connected Microsoft 365 or Google inbox.

Recommendation acceptance creates internal tasks/approval records. Independent approval is required for planning. Execution transitions internal planning/task state; it does not buy inventory, send mail, transact money, or alter customer ERP systems. Preserve that explicit distinction when creating genuine operational actions in 3.0.

### AI and grounding

`copilot.ts` routes supported question families to deterministic scoped data computations and returns intent, method, logic, uncertainty, evidence, and generation time. Unknown requests do not generate arbitrary SQL.

`narrative.server.ts` implements an optional OpenAI-compatible HTTPS provider from server configuration. It rejects URL credentials/query/hash, uses no model tools, bounds response size, and supplies only computed answer evidence. `narrative.ts` enforces a response schema, known citation IDs, numerical-token consistency, an eight-second deadline, and deterministic fallback. These checks reduce unsupported output; they do not establish formal semantic correctness or eliminate hallucinations. No live provider credential was exercised during this audit.

`economics.ts` provides an editable three/five-year ownership-cost model. Defaults are illustrative assumptions, not verified competitor prices or evidence of customer savings.

### Dependencies, CI, and deployment

The existing package requires Node >=24. Its dependency set includes React 19, Next conventions, Vinext, Vite, Cloudflare tooling, Drizzle, Zod, Lucide, and SQL.js. A new conventional Node/PostgreSQL application should not inherit the full Worker build toolchain solely for superficial reuse. Pure domain modules are more portable than framework transport/runtime imports.

CRM CI installs with `npm ci`, then runs lint, typecheck, tests, formatting checks, Worker build, migrations, real HTTP smoke checks, and the Pages build. Only main non-PR runs deploy the Pages artifact. Existing Docker configuration is a reference for this edition; its mere presence is not proof of a running production container.

## 3. Capability comparison and reuse decisions

| Capability | ERP code | CRM code | 3.0 decision |
| --- | --- | --- | --- |
| Trustworthy analytics | Implemented source checks, independent reconciliation, semantic registry, lineage, publication gate | Implemented scoped computed analytics and exact snapshot attribution | Retain definitions/provenance and fail-closed checks; distinguish operational reads from approved analytics |
| Transactional business commands | Batch analytics only | Validated CRM mutations with audit/versioning | Reuse service-boundary and concurrency principles; add explicit order, stock, receipt, fulfillment transactions |
| Tenant isolation | Absent in public static distribution | Server workspace compound keys; no real customer identity | Add real identity/membership lifecycle and enforce tenant scope at every query and write |
| CRM | Historical customer analytics | Customer 360, opportunities, activities, health, tasks | Migrate valuable fields and tested pure calculations without rewriting unrelated legacy UI |
| Inventory/purchasing | Read analytics from ledgers and open POs | Absent | Build operational domain on reviewed ledger semantics; never treat negative demo stock as sellable availability |
| Logistics | Shipping service analytics, no live carrier connector | Absent | New shipment/events domain and replaceable provider contract; label simulations |
| Marketing | No campaign attribution | Campaign/lead schema, narrow management surface | Add campaign→opportunity→order attribution with known denominator/cost limitations |
| Workforce | Representative dimension only | Teams/users/tasks | Limit initial scope to directory, team assignment and workload; no payroll or sensitive HR decisions |
| Consequential automation | No external action execution | Independent approval for internal planning | Transactional proposal/approval/action/outcome state machine with stale-evidence and duplicate-execution protection |
| Provider LLM | No LLM | Optional bounded server narration | Reuse evidence-only provider boundary; deterministic fallback; real credential testing remains required |
| Integration framework | Mock invoice change-event adapter | Synthetic email import | Preserve idempotency/version/provenance patterns; do not relabel mocks as live connectors |
| Commercial SaaS | Absent | Synthetic demo lifecycle | Implement registration/onboarding/invites/entitlements/admin; classify payment/email delivery gates honestly |

## 4. Migration strategy

1. Preserve the two baselines and ERP `v2.0.0`; develop under an isolated branch and `platform/` directory. Do not modify existing Pages deployments or trigger production publication.
2. Introduce tenant/workspace IDs, memberships, source IDs, business currency, integer monetary storage, version counters, and server-enforced scopes before importing any customer records.
3. Treat old warehouse and CRM datasets as explicit adapter inputs. Require source record keys and map them to the new model; avoid accidental ID equivalence between unrelated synthetic products.
4. Keep transactional facts distinct: an opportunity is not an order, an order is not an invoice, a shipment is not a proof of payment, and paid-order value is not recognized revenue.
5. Reuse pure risk, health, attribution, staleness, and trust algorithms only where the new data model supports their assumptions. Include original MIT attribution for any copied code. Porting ideas does not require copying entire dependencies.
6. Build one extensible order-to-cash exception workflow: opportunity→order→stock demand→purchase receipt→shipment event→impact estimate→proposal→independent approval→execution→outcome. Evidence references must include tenant, record version, and capture time.
7. Keep external commercial actions disabled until real provider configuration, account ownership, credentials, independent testing, and user authorization are available. A simulation adapter must return a simulation mode/source marker.
8. Reconcile imports by row counts, key uniqueness, rejected rows, currency, money totals, and lineage. Failed batches must not partially publish trusted intelligence.

## 5. Validation actually performed in this audit

| Check | Result | Limit |
| --- | --- | --- |
| ERP Node regression suite: `node --test tests/metrics.test.cjs tests/decisions.test.cjs tests/governance.test.cjs` | 21 passed, 0 failed | Does not execute Python pipeline or browser UI |
| CRM three SQL migrations applied sequentially to fresh Node `DatabaseSync(':memory:')` with foreign keys enabled | 40 tables created; `PRAGMA foreign_key_check` returned no errors | Empty-database migration/schema check, not complete seeded integration suite |
| Source schema/service/security/AI/CI review | Completed for paths cited above | Static review is not an independent penetration test |
| Release API reads | ERP `v2.0.0` exists; CRM releases list empty | Does not verify deployed Pages artifacts match HEAD |
| Python runtime probe | Python executable unavailable in this workstation session | No claim that Python suites ran here |
| Docker engine probe | Docker CLI present; Linux engine pipe unavailable | No container or PostgreSQL validation claimed |
| CRM full `npm check` / live LLM / live customer connectors | Not executed as part of this audit | New platform validation must be reported separately |

Tests in the existing CRM source cover migrations/seeds, tenant foreign-key rejection, rollback, scopes, roles, optimistic versions, independent approvals, idempotent agents/workflows, quality resolution, memory, request validation, and session hashing/expiry. Their presence is evidence of intended coverage, not a claim of a fresh passing execution in this audit.

## 6. Production risks to carry into the platform register

- Static Pages and synthetic persona roles cannot secure real customer data.
- Every tenant-scoped read, mutation, search, export, notification, AI prompt, and administrative endpoint requires a tested server authorization boundary.
- Existing schema integrity is valuable but not sufficient for password recovery, membership revocation, billing hooks, abuse limits, or secrets rotation.
- Cross-module actions require atomic stock/order state changes, optimistic concurrency, idempotency, and approval separation. Internal task completion is insufficient proof of fulfillment.
- SQLite/D1 and PostgreSQL are different deployment targets. A documented future schema must not be claimed as a tested PostgreSQL implementation.
- Retention jobs, backup restoration, operational monitoring, email delivery, billing reconciliation, load behavior, accessibility, and independent security review are launch requirements, not implications of CI or Docker files.
- AI narratives need evidence permissions, prompt/data minimization, bounded outputs, trustworthy calculations, and safe fallback. Neither risk scores nor model prose establishes causality or guaranteed business benefit.
