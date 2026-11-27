# Prioritized roadmap

| Priority | Outcome | Exit evidence |
|---|---|---|
| P0 before paying customers | External PostgreSQL least-privilege role, container staging, SMTP and identity recovery validation | Passing provider/staging logs, role isolation tests and restore drill |
| P0 | Independent application security and accessibility review | Findings resolved or accepted with named owner; no unsupported certification claim |
| P0 | Stripe controlled test-mode lifecycle and approved commercial terms | Checkout, portal, cancellation, failure, webhook replay and tenant association evidence |
| P0 | Identity deletion and legal retention/support process | Tested identity requests, privacy terms and operator handling |
| P1 | First customer-authorized ERP/accounting connector | Scoped incremental extraction, source contract, watermarks and independent reconciliation |
| P1 | Independent real carrier adapter | Sandbox-to-live booking boundaries, label artifacts, provider webhooks, charge approval and cancellation |
| P1 | Split shipments and invoices, reservations by line, warehouse transfers | End-to-end quantity and financial reconciliation tests |
| P1 | Production-scale query aggregation and search pagination | Load/capacity evidence, database-side metrics and no bounded-table truncation |
| P1 | Expand migrated ERP semantic catalog and historical lineage | Reuse published certified definitions; no migration of uncertified measures as facts |
| P2 | Email/calendar ingestion and customer business memory | Delegated scopes, exact participant attribution, consent, source freshness and retention |
| P2 | Demand planning with historical data | Backtesting and error distributions, baseline comparison and uncertainty; no invented ML performance |
| P2 | Expanded platform support operations and immutable audit exports | Access approvals, redacted support views, retention and incident evidence |
| Demand-led | SSO/MFA, nested workspace partitions, advanced field policies | Customer requirement, security design and tested enforcement |
| Demand-led | Additional ERP/CRM/marketing integrations and workforce workflows | Commercial justification, provider rights and end-to-end verified value |

Each new connector or module must preserve the commitment evidence/approval contract. Broad feature parity is not the release criterion. The initial buyer and pricing hypotheses remain subject to customer discovery; they are not established willingness to pay.
