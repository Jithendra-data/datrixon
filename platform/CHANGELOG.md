# Datrixon 3 release notes

## 3.0.0-alpha.1 — evaluation candidate, 2026-11-27

Introduces an original unified TypeScript/React platform in an isolated `platform/` directory, preserving the existing ERP v2 and separate AI CRM releases.

### Added

- PostgreSQL schema, embedded local execution, checksummed migrations and production database adapter.
- Real account and organization registration, email-token verification/reset/invitations, hashed expiring sessions, roles, tenant keys, RLS policies and audit.
- Connected customer, opportunity, campaign, product, supplier, stock, purchasing, order, shipment, invoice, return and team-task workflows.
- Commitment-control rules, evidence-backed exposure, independent approval and transactional internal actions.
- Operational reconciliation and narrow deterministic business questions with source references, freshness, definitions and uncertainty.
- Distinct responsive workspaces, customer relationship views, pipeline, marketing attribution, trust center, integration catalog and operator metadata portal.
- Working local CSV import/export, carrier simulation and credential-dependent Shopify, SMTP, Stripe and optional bounded AI adapters.
- Commercial research, product/architecture/schema/API documentation, feature status, security findings, operations, Docker/CI templates, roadmap and persistent progress ledger.

### Preserved and reused

CRM risk/health functions and MIT terms are retained through a narrow compatibility adapter. ERP publication/reconciliation principles and tenant compound-key, cents, versioning and approval patterns are carried into the operational model. No third-party competitor source was copied. Existing stable release artifacts and Pages publications remain unchanged.

### Important limits

Carrier data is simulated. Payment/credit entries do not move funds. The AI provider can classify reviewed intents but cannot author business facts or actions. Live provider credentials, public deployment, production PostgreSQL/container execution, independent review and commercial/legal readiness are not implied by this candidate. Read `docs/READINESS.md` before customer use.
