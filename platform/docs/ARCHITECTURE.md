# Architecture, schema and decisions

## Executing architecture

```mermaid
flowchart TB
  UI[Original React workspace and marketing site] --> HTTP[Express typed and validated HTTP boundary]
  HTTP --> ID[Hashed session, Origin, CSRF, role and entitlement checks]
  ID --> DOM[Customer, sales, inventory, purchasing, shipment and finance services]
  ID --> INT[Reviewed metrics, reconciliation and commitment rules]
  DOM --> TX[Organization transaction lock and parameterized SQL]
  INT --> TX
  TX --> PG[(PostgreSQL)]
  TX --> E[Transactional events, audit and source observations]
  E --> W[Explicit background worker]
  W --> INT
  DOM --> AD[Bounded provider adapters]
  AD --> MAIL[SMTP outbox]
  AD --> SHOP[Authorized Shopify customer API]
  HTTP --> BILL[Stripe signature and canonical subscription reconciliation]
  ID --> AI[Opt-in question intent router]
  AI --> INT
```

Local development uses server-side PGlite, an embedded PostgreSQL engine. It is not browser storage and does not replace the authentication server. Production refuses to boot without an external PostgreSQL URL. The same DDL and SQL values run through PGlite and `pg` adapters. Compiled server code is separate from the Vite-built React assets; only public assets are served to browsers.

## Relational model

```mermaid
erDiagram
  organizations ||--o{ memberships : includes
  users ||--o{ memberships : joins
  organizations ||--|| subscriptions : owns
  organizations ||--o{ workspaces : labels
  users ||--o{ sessions : authenticates
  organizations ||--o{ customers : isolates
  memberships ||--o{ customers : owns
  customers ||--o{ opportunities : develops
  campaigns ||--o{ opportunities : attributes
  customers ||--o{ orders : places
  opportunities o|--o| orders : converts
  campaigns o|--o{ orders : attributes
  orders ||--|{ order_lines : contains
  products ||--o{ order_lines : prices
  suppliers ||--o{ products : supplies
  products ||--o{ inventory : stocked
  warehouses ||--o{ inventory : holds
  warehouses ||--o{ orders : fulfills
  suppliers ||--o{ purchase_orders : replenishes
  purchase_orders ||--|{ purchase_lines : contains
  products ||--o{ purchase_lines : replenished
  orders ||--o| shipments : tracks
  orders ||--o| invoices : invoices
  orders ||--o{ returns : receives
  customers ||--o{ activities : records
  customers o|--o{ tasks : follows
  employees o|--o{ tasks : assigned
  organizations ||--o{ recommendations : reviews
  organizations ||--o{ audit : audits
  organizations ||--o{ events : processes
  organizations ||--o{ source_observations : observes
  organizations ||--o{ connections : configures
  connections ||--o{ sync_runs : records
```

Schema source is `server/migrations/*.sql`; migration checksums detect changed history. Domain foreign keys include `(tenant_id, id)`, preventing cross-organization references even if an application lookup is missed. USD amounts are bounded integer cents. Snapshot line prices and costs preserve order arithmetic; quantities are positive bounded integers. There is one invoice and shipment per order in this release; partial shipments, multi-currency and split invoices are not implemented.

## Transaction invariants

- Every operational transaction sets the tenant context and obtains a PostgreSQL advisory transaction lock derived from the tenant ID. This serializes operational transactions within an organization, while allowing different organizations to proceed separately. It deliberately favors correctness over unmeasured high write throughput at this stage.
- Allocation locks the order and conditionally reserves every product, or rolls the entire transaction back.
- Shipment consumes on-hand and reserved stock together; a failed line rolls back the shipment and invoice.
- Purchase receipt checks status/version and increases stock exactly once.
- Return totals cannot exceed a delivered order's line quantity. Credit entries do not transfer funds.
- Approval requester and approver identities must differ. Execution reevaluates evidence and recommendation version while holding the same organization lock used by operational writes.
- Operational commands with supplied idempotency keys bind the key to actor, body and command type. Reusing a key for a different request is rejected.
- Audit/event writes accompany business changes. Source observations update only on actual ledger changes or explicit successful source synchronization; queries, exports and recommendation evaluations cannot renew data freshness.
- Proposal execution and operational resolution are separate states. A completed internal task/PO action remains linked to an active exception until the underlying condition resolves. Identical executed proposals are not regenerated; exposure includes the still-active condition and deduplicates its orders. Pending source changes withhold exposure until a new evaluation.

## Decision records

**ADR 001 — Modular monolith.** The target customer's end-to-end operational transaction and maintainability needs outweigh speculative independent scaling. Domain modules share a database and HTTP boundary. No service mesh, Redis, Kafka or distributed warehouse is introduced without measured need.

**ADR 002 — PostgreSQL, with embedded local execution.** The ERP's batch SQLite artifact remains suitable for governed historical publication; the CRM's D1 model supplies valuable tenant-key and transaction patterns. The new server needs unified writes and PostgreSQL deployment. PGlite makes fresh local execution reproducible without a Docker daemon; it is not a claimed production substitute. External PostgreSQL CI and production-role verification are separate evidence.

**ADR 003 — Preserve first-party intelligence primitives.** Existing CRM risk/health functions are retained under `server/legacy`, with their license and a narrow compatibility contract. Existing ERP reconciliation, fail-closed and lineage design informs executing v3 controls. The historic pipeline and Pages publications are not rewritten or republished.

**ADR 004 — Evidence before generative facts.** Numerical answers and actions remain reviewed functions. Optional providers only classify question intent after owner consent. A failed or unvalidated provider falls back to the deterministic catalog. This avoids treating fluent text as financial evidence.

**ADR 005 — Original carrier sandbox.** The app demonstrates replaceable rates/tracking interfaces, not live carrier coverage. No MacroPoint/Pacejet API, SDK or private workflow is used. A carrier label purchase is a future consequential provider operation with separate credentials, contracts and authorization.

**ADR 006 — Independent review is real identity separation.** Real organizations require a different invited user for approval. An isolated synthetic demo can switch explicitly simulated personas to demonstrate the review sequence; that endpoint is unavailable for real organizations and in production. It is not enterprise authentication. Real registration starts with empty business data.

**ADR 007 — Shared-design system with task-based views.** Neutral surfaces, readable operational tables, a restrained teal accent and one navigation model replace unrelated dashboards. Executive control, sales pipeline, warehouse stock, purchasing, logistics, finance and owner settings are distinct routes backed by common permission rules.

**ADR 008 — Entitlements follow authoritative billing state.** Local trials are enforced by the server. Stripe checkout reserves a stable provider idempotency key; signed events deduplicate and reconcile the canonical subscription under a tenant lock. Live credentials and test-mode integration validation remain prerequisites. Deletion/export access is preserved after trial expiry/cancellation.
