# Product requirements and acceptance boundaries

## Customer and problem

The initial buyer is an operations or commercial leader at a small or medium wholesale distributor with customer commitments split between a CRM, stock ledger, purchasing records and shipment tracking. The first job is to identify a promise that cannot be met, explain its dependencies, coordinate an accountable response and retain the outcome. This is a focused operational application, not a replacement for a statutory general ledger, payroll, tax engine or carrier network.

## Supported journey

1. A customer evaluates the original marketing site and creates an organization with their own identity.
2. They verify their email through SMTP, or the visibly development-only local mailbox, and receive an expiring session.
3. An owner imports authorized customer data or creates customers, suppliers, products and warehouses. Clean organizations contain no fabricated business records.
4. The owner invites colleagues and assigns a server-enforced department role. A sales representative sees only assigned customers and dependent records.
5. A salesperson creates an opportunity and converts it to an order with catalog-derived line prices and immutable cost snapshots.
6. Stock allocation is all-or-nothing. Purchasing receipt updates stock once. Sandbox shipment creation consumes reserved inventory and creates an invoice ledger entry.
7. Commitment rules connect shortages and delivery exceptions to affected orders and evidence. Exposure deduplicates orders across rules.
8. A user requests a proposed internal action; a different qualified user approves; execution reevaluates evidence under an organization transaction lock. No external carrier booking or supplier transmission occurs.
9. A logistics user records sandbox delivery and proof. Finance records collected payment entries and warehouse/finance receive returns with bounded quantities and separate credit values.
10. Authorized users inspect customer history, campaign attribution, task workload, reconciliation controls, scoped exports and evidence-backed answers.
11. Owners manage configuration, invite roles, support requests and deletion. Platform operators separately manage organization availability without gaining a customer data UI.

## Roles

| Role | Intended workspace |
|---|---|
| Owner / admin | Organization configuration and operational administration; owner controls billing and role changes |
| Executive | Cross-function read, decision review, independent approvals |
| Sales | Assigned customer records, opportunities, activities and dependent orders/tasks/shipments; costs and financial modules restricted |
| Purchasing | Suppliers, products, purchase records and operational evidence |
| Warehouse | Stock, allocation, receipts, fulfillment and returns |
| Logistics | Delivery exceptions, shipment events and operating records |
| Finance | Invoice entries, payments, credits and financial definitions |
| Analyst | Read-only analysis and evidence; no operational mutations |
| Platform operator | Separately provisioned account flag; customer organization/subscription metadata and suspension controls |

Permissions are implemented in `core.ts`, `domain.ts` and HTTP boundary checks. UI visibility is not authorization. Employee directory entries do not create login accounts or confer access. Workspace records label organization work areas; this release's security/data boundary is the organization, not a second nested workspace partition.

## Intelligence acceptance criteria

- Business facts come from parameterized, bounded SQL-backed records and reviewed deterministic definitions.
- Unsupported date/entity scopes and unsupported questions receive a withholding response.
- Reconciliation failure prevents answers. Dataset source observation age is distinct from audit activity; reading, answering and evaluating do not refresh sources.
- The displayed exposure is order value linked to exceptions, not a probability, loss forecast or claimed savings.
- Current answers and source IDs, hashes, formulas, scope and uncertainty travel together.
- Provider configuration is optional. After explicit owner consent, only question text may be classified into a reviewed intent. No model-generated SQL, numerical business facts or direct tool actions are accepted.

## Scope choices

Research justifies original commitment-control workflows, source-cited evidence, task coordination, a small set of useful connectors, and explainable customer/pipeline analytics. Broad HR, payroll, unrestricted web scraping, autonomous commercial outreach, arbitrary database access and claims of enterprise ERP replacement are excluded. Dreamteam is a sales CRM, not evidence for an HR product. Pacejet's API is not used. See the six-source research and commercial reports.

## Complete evaluation versus production launch

The alpha acceptance target is a working evaluation of the supported journey above with recorded tests and operational artifacts. Production launch additionally requires real SMTP and provider testing, a least-privilege external PostgreSQL exercise, disaster recovery drills, security and accessibility review, legal/customer agreements, measured support capacity and approved commercial terms. These gates are tracked explicitly rather than implied by the interface.
