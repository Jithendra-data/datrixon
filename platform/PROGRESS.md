# Datrixon 3 implementation ledger

Started 2026-11-27. Branch: `codex/datrixon-3`. Existing ERP v2 and CRM source and releases remain untouched. No deployment or paid infrastructure authorized.

## Intended outcome
Working modular enterprise platform focused on an evidence-backed commitment-to-cash workflow, with truthful feature status and commercial readiness gates.

## Implemented
- Source-backed audit of ERP `ab41fa5` / v2.0.0 and CRM `d841cd6`; six-reference external product research, feature comparison and commercialization reports.
- Original responsive React interface and marketing site, task-oriented views and light/dark themes.
- Six checksummed PostgreSQL migrations, server-side PGlite local execution, `pg` deployment adapter, tenant keys and forced RLS policies.
- Real registration/verification/reset/invitations, expiring hashed sessions, role and sales record policies, department assignments and explicit platform operator provisioning.
- Connected customer, pipeline, order, stock allocation, purchase receipt, sandbox shipment, manual invoice/payment/credit, returns, campaign, directory and task workflows.
- Commitment rules, deduplicated order exposure, independent approval, bounded internal execution, source freshness, reconciliation and grounded metric answers.
- Atomic CSV import, scoped exports, encrypted/bounded Shopify adapter, SMTP outbox, guarded Stripe checkout/webhook/portal and opt-in bounded AI intent adapter.
- Organization deletion, history retention worker, support/operator metadata portal and deployment preparation.
- Isolated demo personas are explicitly simulated; real organizations cannot use persona switching.

## Handoff
- Final compiled and fresh-install builds passed, and both database/HTTP runs passed all 37 tests. Desktop/mobile screenshots, a bounded local benchmark, validation evidence and source packaging are included in the handoff.
- The isolated local branch is prepared for review. No external push/publication without approval. Read `docs/READINESS.md` for the distinct production gates.

## Environment observations
- Windows; Node 24.22.0 and Git available.
- Python launcher reports Python missing; legacy Python tests cannot run yet.
- Docker CLI installed; engine unavailable. Do not record Docker validation as passed.
- Node must use the Windows trusted CA store (`NODE_USE_SYSTEM_CA=1`) for dependency installation in this environment; TLS verification remains enabled.

## Validation ledger
- Legacy ERP Node regression: 21/21 passed. CRM migrations: 40 tables, zero foreign-key errors (recorded in source audit).
- New platform integration suite: 37/37 passed, zero failures, including an independent fresh-directory run. Includes real restricted-role RLS, tenant isolation, role/row/field restrictions, one-time account tokens, trial expiry, atomic stock, independent review, invoice/return lifecycle, source age, AI budget/fallback, signed canonical billing fixtures and organization deletion. Executing a follow-up task preserves exposure until source evidence resolves the underlying condition.
- TypeScript client/server and Vite builds passed; generated API inventory contains 51 paths.
- Locked dependency audit: zero known vulnerabilities at the recorded check.
- Browser QA: actual demo creation, Customer 360 links, customer creation, grounded answers, simulated independent approval/execution and mobile navigation exercised at desktop/mobile sizes. Five desktop/mobile/light/dark captures are included.
- Offline backup and restore exercise completed against a separate copy: two organizations, 13/12 customers and 8/8 orders; both reconciliations certified. Initial stale-lock attempt was correctly blocked; source process absence was verified before clearing its old lock and rerunning.
- Docker engine and Python remain unavailable. No live Stripe, Shopify, SMTP or AI provider calls were made; fixtures are not live integration validation.

## Production gates
No real customer systems, paid infrastructure, commercial charges or external publication. Provider credentials, security review, production PostgreSQL runtime validation, mail delivery and operational readiness must be evidenced before real customer use.
