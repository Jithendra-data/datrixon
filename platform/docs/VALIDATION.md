# Validation evidence

Recorded locally on 2026-11-27 using Windows, Node.js 24.22.0 and npm 11.19.1. Synthetic data only. The results below describe executed checks, not vendor certification or production operation.

## Executed checks

| Check | Result | Scope |
|---|---|---|
| Platform TypeScript client/server + Vite production build | Passed | Compiled server, generated API inventory, copied migration assets, built React client |
| Platform HTTP/database regression suite | **37 passed, 0 failed** | Real PostgreSQL execution through PGlite; test runner logs retained |
| Fresh dependency installation | Passed | Separate source directory, `npm ci`, no reused node_modules; system CA enabled for the Windows trust store |
| Fresh-directory build/tests | **37 passed, 0 failed; build passed** | Final source copied into the separately installed directory; final run duration 47.14 seconds |
| Locked npm dependency audit | **0 known vulnerabilities** | Full recorded dependency tree at the check time; not proof of absence of future vulnerabilities |
| Legacy ERP Node regression | 21 passed | Original ERP audit; Python tests unavailable locally |
| Legacy CRM migrations | 40 tables, 0 FK errors | Source audit's fresh SQLite migration exercise |
| Browser workflows | Passed observed steps | Demo creation, customer table creation, linked Customer 360, grounded answer, explicit persona review/approval/execution, trust views, mobile navigation and theme toggle |
| Offline embedded backup/restore | Passed | Separate restored directory; two organizations; customer counts 13 and 12; eight orders each; both reconciliations certified |
| Small local overview benchmark | Mean 257.47 ms, p50 187.06 ms, p95 575.36 ms | 20 sequential warm requests against the final compiled source, one synthetic 12-customer organization; single-user local sample |

Raw build, test, dependency-audit and benchmark logs are retained in `validation/`. Final artifact metadata identifies the frozen source commit. A benchmark against a small synthetic tenant is not a production PostgreSQL, sustained throughput or SLA result.

## Regression coverage

The suite checks weighted-pipeline arithmetic, migration checksums and repeatability, scrypt verification, unauthenticated access, Origin/CSRF, tenant-ID guessing, restricted-role RLS, compound foreign keys, module/field restrictions, assigned sales records and dependencies, reconciliation, unsupported/unauthorized/stale AI answers, source observation age, CSV atomicity/replay, optimistic versions, allocation rollback, independent review, idempotent order creation, shipment/invoice/return lifecycle, duplicate receipts, operator provisioning, provider status and secret redaction, trial/session expiry, email verification/reset/invitations, outstanding reset-link revocation, empty source refusal, demo isolation, support resolution, published API inventory, question/provider budgets, signed billing deduplication/canonical event reordering and stable checkout reservations.

The final outcome regression proves that executing an internal follow-up task does not clear a still-delayed shipment's exposure, identical executed proposals are not regenerated, stale pending changes withhold exposure answers, and delivery evidence followed by evaluation resolves the condition. Dismissing or executing a proposal is deliberately separate from operational resolution.

## Browser and accessibility checks

The product was inspected at 1440×1000 and 390×844 CSS viewports. Desktop/mobile screenshots are in `screenshots/`. Keyboard-visible focus, labeled form controls, modal role/label, Escape/Tab handling, skip-to-workspace behavior, responsive navigation and theme affordances are implemented. The source contains reduced-motion handling. These are targeted checks, not a complete WCAG audit or assistive-technology certification. A dedicated accessibility audit remains a launch gate.

## Not executed / not claimed

- Docker image or Compose execution: Docker engine unavailable.
- Production/external PostgreSQL runtime account, deployment, capacity or failover: prepared CI/configuration, not executed in this environment.
- Python ERP regression: Python executable unavailable; source and Node audit still completed.
- Actual SMTP delivery, Shopify access, Stripe checkout/portal or paid AI calls: no live credentials supplied or invoked.
- Real carrier quotes, labels, shipment transmission or funds movement: intentionally simulated or internal ledger entries.
- Independent penetration test, compliance certification, production disaster recovery objectives, customer ROI or willingness-to-pay validation: not performed.

The security findings and resolution log are in `audit/DEFENSIVE-REVIEW.md`. Read `READINESS.md` and `SECURITY.md` before enabling customer use.
