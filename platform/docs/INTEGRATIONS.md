# API and integration specification

The [OpenAPI 3.1 document](openapi.json) is generated from the actual registered route inventory and reviewed request schemas. `GET /api/openapi` serves it. The TypeScript/Zod definitions and transactional services are authoritative for detailed state transitions.

## HTTP boundary

All business routes require the server-issued HttpOnly `dx_session` cookie. Mutations require the configured exact `Origin` and `X-CSRF-Token` supplied by `/api/me`. The server derives organization and role from the session; client tenant IDs never select business scope. Organization switching verifies membership. Values use parameterized queries; table names originate from a fixed allow-list.

Lists return `{data,total,page,limit}` with a maximum of 100 rows per page. Search is a bounded `q` filter; sortable display is within the current page. Exports preserve the same authorization/field policy and stop with an error above 5,000 rows rather than silently omitting data. Intelligence likewise refuses to aggregate a table above its 5,000-record bound. Resource references displayed in select controls are paginated and searchable.

| Operation | Route | Key boundary |
|---|---|---|
| Register/sign in/verify/reset | `/api/auth/*` | Rate limits, salted password hashes, one-time expiring tokens |
| Create/update/list | `/api/resources/{resource}` | Allowed schemas, roles, row scope, optimistic versions |
| Customer relationship view | `/api/customers/{id}/360` | Customer ownership plus linked order/activity scope |
| Order/purchase creation | `/api/orders`, `/api/purchases` | UUID Idempotency-Key, catalog values, tenant foreign keys |
| Allocate/receive/ship | Dedicated order/purchase routes | Transaction, status and version checks |
| Delivery/payment/return | Dedicated shipment/invoice/return routes | Role, quantity/balance, no external funds movement |
| Intelligence | `/api/intelligence/ask`, `/evaluate` | Approved metric catalog, source age, reconciliation, scope |
| Recommendation review | `/api/recommendations/{id}/action` | Version, source evidence and independent identity |
| Billing | `/api/billing/checkout`, `/portal`, `/webhook` | Owner access or raw signed webhook; provider idempotency |
| Organization deletion | `DELETE /api/organization` | Owner, exact name, canceled billing, transactional cleanup |
| Operator portal | `/api/admin/*` | Separately provisioned platform-admin flag |

## Connector contract

An adapter has a provider identifier, explicit mode, validated configuration, secure operator credential path, scope/permissions, bounded fetch policy, result attribution and durable run outcome. An integration catalog entry is not an active connection. `functional` means an exercised local adapter; `credential_required` means implemented but not connected/live-tested; `simulated` is synthetic; `planned` is a specification only.

### Executing adapters

- **CSV customers:** in-process parsing, explicit allowed columns, 1–500 rows, full-batch validation, source label, hash replay protection and transactional audit. No macros or arbitrary uploaded code. File uploads, Excel workbooks and arbitrary customer database imports are not silently treated as supported.
- **Shopify:** encrypted authorized app token; strict `*.myshopify.com` shop construction; fixed supported API version; customer read only; request timeout; redirects rejected; bounded provider response; retry on 429/5xx; durable sync runs. Response pagination beyond 250 customers is explicitly blocked. Requires approved customer-data scopes, partner/API rights review and staging validation. No actual shop is connected.
- **SMTP:** durable verification/invitation/reset outbox, finite retry count, claim recovery, private operator transport settings. Message content is redacted after successful delivery. Local mailbox is a loopback-only development tool; production requires SMTP configuration and disables the mailbox.
- **Carrier sandbox:** original rate formulas and tracking transitions; no real quote, label, carrier transmission or physical proof of delivery. Every shipment remains marked simulated.
- **Stripe:** stable checkout reservation and provider idempotency key; raw-body HMAC signature verification; duplicate-event rejection; canonical subscription reconciliation and provider price/customer association. No charge or provider interaction has been made in this environment. Test-mode fixtures are distinct from real integration validation. Pending checkout recovery is deliberately conservative and may require operator reconciliation.
- **AI intent router:** operator-defined HTTPS endpoint, private key and model. Owner consent sends question text only. Request and conservative provider-capacity budgets are reserved before network work; actual reported token usage is recorded separately. Only a validated intent can reach reviewed queries; provider text cannot supply totals, SQL or actions. Source/date qualifiers that cannot be honored are not sent for reinterpretation. Deterministic fallback is always available.

### Prioritized future specifications

1. Microsoft Dynamics 365 and QuickBooks: read-only customer/product/order/invoice snapshots, connector-specific freshness contracts, incremental watermarks and reconciliation before publication.
2. Microsoft 365 or Google Workspace: delegated approved mailbox/calendar scopes, exact contact attribution, immutable source references and optional draft approval. No unsolicited sending.
3. Independent UPS/FedEx/DHL/USPS adapters: rating, shipment confirmation, label artifact, tracking webhook signature, idempotent booking, cancellation and explicit charge authorization.
4. Salesforce/HubSpot, Odoo, NetSuite/SAP, Slack/Teams and SQL Server: prioritize only after customer demand and provider rights/scopes are established. Arbitrary REST/webhook URLs require SSRF and authentication design before exposure.

No Pacejet API is used. Its public API terms require review before integration into a competing offering. No public-web scraping/enrichment provider is enabled, and no research report is evidence of permission to collect restricted third-party records.
