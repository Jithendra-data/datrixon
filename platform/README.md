# Datrixon 3

## Connect the customer promise to the operational outcome

Datrixon 3 is a working, server-backed enterprise workflow platform for a wholesale distribution evaluation. Sales, inventory, purchasing, shipments, invoice entries, customer activity, marketing attribution, team tasks, governance and administration share one tenant-aware PostgreSQL model.

**Release candidate:** `3.0.0-alpha.1`. **Not approved for paying production customers.** The [feature status](docs/FEATURE-STATUS.md), [security review](docs/SECURITY.md), and [release readiness](docs/READINESS.md) distinguish verified workflows, sandbox behavior, credential-dependent adapters and remaining requirements. No customer savings or certifications are claimed.

### Start from a fresh checkout

Requires Node.js 24 and npm. No carrier, AI key, Docker daemon or payment account is needed for local evaluation.

```powershell
cd platform
npm ci
npm run dev
```

Open **http://127.0.0.1:4310**. Choose **Explore the working demo** for an isolated Northline Distribution tenant, or **Create organization** for an empty customer workspace. Local verification/invitation/reset messages appear in **Local mail**; that mailbox and demo provisioning are unavailable in production. Use your own email and a password of at least 12 characters for registration. No developer credentials are shipped.

Persistent local data lives in `.data/postgres`, ignored by Git. Only one embedded process may open a data directory. Stop the local app before migrations, backups or one-off maintenance, or choose a separate `DATA_DIR`. `npm run dev` loads an optional private `.env`; see [.env.example](.env.example).

### What actually works

- Register an organization, verify email, sign in, reset a password, invite a colleague and assign a department role.
- Create customers, suppliers, products, warehouses, opportunities, campaigns, employee directory records, tasks and internal documents.
- Convert an opportunity to a priced order, allocate stock, receive purchasing, create a sandbox shipment, record delivery and invoice payment entries, and receive bounded returns.
- Trace a stock or delivery exception to affected orders. Request a review, obtain approval from a different actual user, and execute the approved internal purchase-order/task creation.
- Import CSV customers atomically; export permitted records; inspect audit, reconciliation and answer provenance.
- View explicit campaign-to-order attribution, account health, stage-weighted pipeline and assigned task workload.
- Configure encrypted Shopify read-only synchronization, SMTP, a bounded AI intent provider and Stripe through operator-provided credentials. These adapters are **not live-tested or connected** in the supplied environment.

### The differentiator: commitment control

The same order joins the customer promise to available stock, inbound purchasing, fulfillment, shipment exceptions and invoice ledger entries. Rules generate proposals with record versions and evidence. Impact is affected order value, never invented predicted loss. Recommendations count overlapping affected orders once. A changed source invalidates stale approval; consequential execution requires an independent colleague and a transactionally consistent check.

```mermaid
flowchart LR
  CRM[Customer and opportunity] --> O[Customer order]
  O --> I[Inventory and purchasing]
  I --> F[Allocation and shipment]
  F --> R[Invoice and return ledger]
  O --> E[Versioned source evidence]
  I --> E
  F --> E
  E --> C[Commitment rules]
  C --> H[Request and independent review]
  H --> A[Approved internal action]
  A --> T[Audit and recorded outcome]
```

### Validate

```powershell
npm run build
npm test
npm audit --audit-level=moderate
```

The Node integration suite exercises HTTP boundaries against real PostgreSQL execution in PGlite, including restricted-role RLS, tenant keys, authentication, row ownership, stock transactions, independent review, data freshness, imports, billing fixtures and lifecycle behavior. The CI PostgreSQL service is provided separately; local Docker/PostgreSQL validation is a distinct production gate. See [validation results](docs/VALIDATION.md).

### Deployment

Use external PostgreSQL, an HTTPS reverse proxy, a non-superuser runtime role, configured email and private operator secrets. Apply migrations with a separate migrator, then start the compiled server. Docker, Compose and environment examples are included. Nothing has been deployed or published. See [operations](docs/OPERATIONS.md).

### Source map

| Path | Responsibility |
|---|---|
| `server/app.ts` | HTTP, origins, CSRF, quotas, entitlements, session and admin boundaries |
| `server/auth.ts` | Registration, verification, invitations, passwords and sessions |
| `server/domain.ts` | Tenant- and role-aware operational transactions |
| `server/intelligence.ts` | Evidence, reconciliation, exposure, grounding and independent review |
| `server/billing.ts` | Idempotent checkout reservations and canonical signed subscription reconciliation |
| `server/integrations.ts` | CSV, Shopify and email outbox adapters |
| `server/ai-provider.ts` | Optional bounded intent classification; no business fact generation |
| `server/migrations/` | Checksummed PostgreSQL schema migrations |
| `server/legacy/` | Preserved MIT CRM risk/health functions and narrow migration contract |
| `src/` | Responsive React product and marketing interface |
| `tests/` | Real database and HTTP integration regression suite |
| `docs/` | Research, architecture, product, commercial, security and operational evidence |

The original ERP v2 tree and the separate CRM repository remain intact. New work is isolated in branch `codex/datrixon-3`, in this `platform/` subdirectory. [Existing-product audit](docs/audit/EXISTING-REPOSITORIES.md) identifies the source commits and reuse decisions. Third-party reference code was researched, not copied. MIT terms for reused first-party CRM functions are retained in `server/legacy/LICENSE`.

See [product requirements](docs/PRODUCT.md), [architecture and ERD](docs/ARCHITECTURE.md), [API specification](docs/openapi.json), [external research](docs/research/external-product-research.md), [commercial strategy](docs/research/commercial-strategy.md), [roadmap](docs/ROADMAP.md) and [release notes](CHANGELOG.md).
