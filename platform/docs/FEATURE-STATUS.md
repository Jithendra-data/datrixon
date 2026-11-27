# Feature status

Status refers to the supplied source and the recorded validation environment. A provider entry, UI label or deployment file is not proof of a live connection or production operation.

| Capability | Status | Evidence / boundary |
|---|---|---|
| Original unified React product and marketing site | Implemented | Responsive routes, light/dark styling, accessible form labels and task-based navigation |
| Real registration, email verification, login and reset | Implemented locally | HTTP/database integration tests; local development mail only until SMTP configured |
| Organization invitations and role assignment | Implemented | One-time invitation link; an actual colleague identity; owner/admin restrictions |
| Tenants, compound foreign keys and RLS policies | Implemented / local tests | Restricted-role database probe and cross-tenant HTTP tests; production runtime-role gate remains |
| Department roles and sales record ownership | Implemented | Shared list/detail/export/mutation policies; role and cost restrictions |
| Workspaces | Implemented as organization labels | No nested workspace security partition or separate workspace data scopes |
| Customer 360, pipeline and activity records | Implemented | Linked customer opportunities/orders/shipments/activities/tasks; reusable original CRM health/risk functions |
| Opportunity conversion and order pricing | Implemented | Server-derived catalog price, cost snapshot, exact line totals and idempotency |
| Supplier/product/warehouse records | Implemented | Validated create/list/export and tenant references |
| Inventory, allocation and purchasing receipt | Implemented | Transactional quantity invariants; no overselling or double receipt |
| Shipment, delivery and proof workflow | Simulated provider, real local state | Sandbox services only; stock/invoice transactions execute on the server |
| Invoice payment and return credit entries | Implemented local ledger | No external transfer, general ledger recognition, tax or refund provider |
| Campaign attribution and segmentation | Implemented, bounded | Explicit campaign-to-opportunity/order links and customer segments; not multi-touch attribution |
| Marketing research/enrichment/campaign sending | Pending | Research reports exist; no scraping, enrichment subscription or outreach sender enabled |
| Employee directory and team task workload | Implemented, bounded | Directory, departments, capacity and assigned open task estimates; no payroll/benefits/performance decisions |
| Commitment-control rules | Implemented | Inventory/order and shipment/order dependencies, source versions, order exposure deduplication |
| Independent recommendation approval | Implemented | Distinct requester/approver; evidence recheck and internal PO/task execution |
| Operational outcome tracking | Implemented | Executing/dismissing a proposal does not erase an active stock/delivery condition; risk clears only when source evidence resolves it |
| Reconciliation and deterministic AI answers | Implemented | Order headers, invoice totals, reservations; narrow question catalog, source IDs/hashes and fail-closed responses |
| Optional AI providers | Adapter implemented; unconfigured | Intent routing only; no generated business facts; mocked validation and fallback tests |
| Forecasting | Heuristic implemented | Stage-weighted sales pipeline. No trained demand model or calibrated loss forecast |
| Historical analytical warehouse migration | Pending expansion | Original ERP pipeline preserved; v3 executes operational reconciliations, not all v2 historical metrics |
| Data lineage | Implemented at record/metric level | Source IDs, record versions, query definitions and evidence hash; v2 column lineage remains in legacy ERP |
| CSV customers and scoped JSON exports | Implemented | Atomic validation, deduplication, attribution and limits |
| Shopify customers | Adapter implemented; unconfigured | Encrypted credentials and bounded sync/history; no live shop test |
| SMTP | Adapter implemented; unconfigured | Outbox, retries, claim recovery; real delivery, SPF/DKIM and abuse controls require staging |
| Stripe subscriptions | Adapter and signed fixtures | Checkout idempotency and canonical subscription state; real checkout/portal/event testing pending |
| Trial/plan/seat/question entitlements | Implemented, bounded | Trial expiry, seat checks, server quota; production commercial packaging remains a hypothesis |
| Platform administration | Implemented, bounded | Separately provisioned operator, organization/subscription metadata and suspension; advanced support operations pending |
| Notifications, audit, text documents, search | Implemented | Tenant-aware records; text documents only; bounded permitted-resource search |
| Retention and organization deletion | Implemented | History cleanup worker and exact-name owner deletion, including canceled subscriptions |
| Individual identity deletion | Assisted / pending automation | Organization deletion retains identity for other memberships and security audit; full identity deletion requires operator process |
| Docker, CI and staging/production templates | Prepared | No Docker engine or cloud deployment execution claimed |
| Offline embedded backup/restore tooling | Implemented / exercise recorded separately | Enforced stop/lock requirement; production pg_dump path requires PostgreSQL client |
| SSO/MFA, billing tax, contractual compliance, immutable audit storage | Pending production gates | No certification claims or implied enterprise compliance |
| Other named integrations | Specifications only | Marketplace entries explicitly marked planned |

This is a functioning alpha for evaluation of the supported end-to-end workflows. It is not a claim that every proposed enterprise module or connector has been completed.
