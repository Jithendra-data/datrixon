# Datrixon 3 handoff and launch readiness

## Status

**Working alpha evaluation candidate, not approved for paying production customers.** Source is isolated in local branch `codex/datrixon-3`. The existing ERP v2 implementation and the separate AI CRM repository/releases remain intact. No paid infrastructure, live company integration, GitHub publication or public deployment has been performed.

The implementation supports an original, connected commitment-control workflow, real local registration and tenant permissions, clean onboarding, customer CSV import, operational transactions, independent review, record-grounded answers and distinct business workspaces. Simulated and unconfigured services are labeled. This is not a claim that the entire proposed enterprise roadmap is complete.

## What is ready to review

- The first-party source, locked dependencies, schema migrations, executable tests and original UI.
- Research and source audits, including actual limitations, licenses and integration restrictions.
- Synthetic demonstration and clean organization onboarding. Demo personas are isolated simulations; real organization approvals require another invited user.
- Local evaluation instructions, Docker/staging/production preparation, migration and backup/recovery procedures.
- Recorded test, browser, dependency, restore and performance evidence with explicit limits.

## Before accepting a paying customer

1. Run the PostgreSQL CI/staging path using the actual least-privilege runtime login, container build and intended HTTPS topology.
2. Configure and validate SMTP, recovery, invitations, identity lifecycle and operator access in staging. Complete individual-identity deletion and legal retention handling.
3. Complete Stripe test-mode checkout, portal, plan changes, cancellation, failed-payment, abandoned-checkout and webhook recovery drills; approve real commercial terms/prices before live billing.
4. Authorize and test the initial customer's real source/provider integrations. Reconcile source completeness and incremental sync; replace carrier simulation only with an authorized, tested independent adapter.
5. Perform independent security/accessibility reviews and sustained load/concurrency/restore exercises; establish monitoring, support ownership and measured operational commitments.
6. Validate positioning, willingness to pay, onboarding effort, implementation costs and support burden with actual design partners. Price figures are hypotheses, not an active offer or committed savings.

## Required-deliverable index

| Requested deliverable | Location |
|---|---|
| External research report | `docs/research/external-product-research.md` and `source-register.md` |
| Existing repository architecture/capability audit | `docs/audit/EXISTING-REPOSITORIES.md` |
| Competitive comparison | `docs/research/competitive-matrix.md` |
| Product requirements | `docs/PRODUCT.md` |
| Commercial strategy | `docs/research/commercial-strategy.md` |
| Architecture | `docs/ARCHITECTURE.md` |
| Database schema / ERD | `server/migrations/` and ERD in `docs/ARCHITECTURE.md` |
| API / integration specifications | `docs/openapi.json`, `docs/INTEGRATIONS.md` |
| Working v3 source | `server/`, `src/`, `scripts/`, lockfile |
| Unified enterprise UI | `src/main.tsx`, `config.ts`, `styles.css` |
| Synthetic demonstration | `server/seed.ts`, isolated demo endpoints, `docs/DEMO.md` |
| Clean onboarding | Real registration, verification, invitations, customer import |
| Platform administration | Operator provisioning, organization/subscription metadata, suspension, support and health routes/views |
| Marketing website | Public React product/pricing/evaluation pages |
| Tests/results | `tests/`, `docs/VALIDATION.md`, validation logs in the handoff |
| Security review | `docs/SECURITY.md`, `docs/audit/DEFENSIVE-REVIEW.md` |
| Deployment configurations | `Dockerfile`, `compose.yaml`, `deploy/`, scoped GitHub CI |
| Operations | `docs/OPERATIONS.md` |
| Pricing/cost analysis | `docs/research/commercial-strategy.md` |
| Screenshots/walkthrough | `docs/screenshots/`, `docs/DEMO.md` |
| Implemented/simulated/pending matrix | `docs/FEATURE-STATUS.md` |
| Prioritized roadmap | `docs/ROADMAP.md` |
| Professional README | `platform/README.md`, branch notice in repository README |
| Release notes | `platform/CHANGELOG.md` |

## Publication decision

The user's plan requires approval for external publication. The local branch and source bundle are prepared for concrete review; pushing the isolated branch or publishing a deployment is the next approval step, not an action already taken. Production/customer-system authorization is separate from approving a source-branch push.
