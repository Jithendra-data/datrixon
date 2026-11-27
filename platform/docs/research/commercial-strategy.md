# Datrixon commercial strategy and operating economics

Date: 2026-11-27. This document records **hypotheses**, not approved prices, committed infrastructure purchases, measured ROI, or a readiness claim. No paid infrastructure or customer connection is authorized by this document.

## Initial customer and problem

Focus discovery on independent wholesale distributors with a small operations team, repeat business customers, and multiple fulfillment dependencies. Suggested discovery range: 10–100 employees, one to five warehouses, an existing accounting/ERP product, and operational coordination through spreadsheets or email. These ranges are segmentation hypotheses, not market research measurements.

The buyer is the owner, operations lead, or finance/operations sponsor. The daily users are inside sales, purchasing, warehouse coordination, customer service, and an executive reviewer. Their useful job is to keep customer commitments despite stock shortages and delivery changes.

Primary pains to validate are late discovery of shortages, inconsistent order status, repeated manual checking, unclear exception ownership, and reports that cannot explain their sources. Interview at least ten relevant businesses before selecting final packaging. Ask for actual process artifacts and consent to use them. Do not ask for credentials during discovery.

## Positioning

Proposed message: **Know which customer promises need attention, understand the evidence, and coordinate the next approved action.**

Position Datrixon as an intelligence and coordination layer around existing records. It should not require a company to replace accounting, carrier contracts, or its entire CRM to try one workflow. The core buying unit is operational confidence across departments. Validate this with observed use, not invented savings claims.

## Product packages to test

| Hypothesis | Illustrative monthly price | Included scope to validate | Explicit boundary |
|---|---:|---|---|
| Team | $199 per organization | One organization, up to 25 users, governed CSV import, customer/order/inventory context, audit, deterministic answers | No live ERP sync or carrier purchase |
| Business | $499 per organization | Team plus purchasing/logistics exceptions, approvals, assignment queues, higher import and storage allowances | Live providers require supported configuration |
| Connected operations | From $999 per organization | Supported read integrations, scheduled synchronization, higher-volume support and operational reporting | Quote implementation, data mapping, and provider costs separately |

These are discovery anchors. No customer is charged from this document. Avoid both unlimited AI usage and per-module proliferation. Include bounded usage and disclose overages only after metering and billing reconciliation exist. Offer read-only/viewer access where it reduces operational friction.

Competitor packaging provides context, not equivalent value. Pacejet publishes shipping packages, Breakcold prices sales seats with AI tiers, and Dreamteam combines seats and AI credits. Datrixon's organization-based hypothesis must be validated against its narrower initial workflow. See [research](external-product-research.md) for dated source links and exact distinctions.

## Operating-cost model

The following is a **planning scenario**, not a cloud-provider quote. Choose the actual host, region, data residency, capacity, and SLO before procurement. Every input is editable and requires a vendor estimate during deployment planning.

| Shared monthly category | Low scenario | High scenario | Assumption |
|---|---:|---:|---|
| Application processes | $25 | $100 | Small modular monolith; no separate agent fleet |
| Managed PostgreSQL | $30 | $150 | Backups and recovery features depend on chosen plan |
| Object storage and backup copies | $10 | $60 | Small imports/documents; capped retention |
| Logs, errors, metrics | $0 | $60 | Retention and ingestion capped |
| Transactional email | $5 | $35 | Invitations/reset/support, no bulk outreach |
| AI usage | $0 | $100 | Deterministic fallback; explicit model budget |
| **Shared service total** | **$70** | **$505** | Excludes labor, tax, egress surprises, payment fees, and commercial data APIs |

At ten organizations, this scenario allocates $7–$50.50 per organization before support and usage-heavy provider costs. This is arithmetic on assumptions, not observed cost. Do not sell based on this allocation until load and restore tests establish required capacity.

Operating-cost formula:

`monthly operating cost = shared hosting + database + storage + observability + transactional email + model usage + provider usage + payment fees + support hours × labor cost`

`contribution = collected revenue − refunds − payment fees − variable provider usage − allocated operating cost − customer support labor`

Do not report gross margin without stating labor treatment. A low cloud bill does not establish a viable SaaS business.

## Pilot and market entry

1. Recruit three design partners from wholesale/distribution relationships. Do not advertise fabricated logos or testimonials.
2. Choose one order-to-fulfillment exception workflow per partner. Capture the current process and baseline measurement method.
3. Import a bounded, authorized dataset. Reconcile counts and values with the data owner before allowing business answers.
4. Run a reviewed pilot with named users, explicit limitations, support contacts, and data export/delete procedures.
5. Measure time-to-first-valid-import, exception acknowledgement, resolution cycle time, stale-data rate, and unresolved-answer rate.
6. Review actual outcomes with the customer. Use measured evidence to decide price and the next integration.

Suggested sales demonstration: a CRM opportunity becomes an order; stock is insufficient; a purchase dependency arrives late; the shipment timeline changes; Datrixon explains exposure; an authorized employee proposes an action; a different approver accepts it; execution and outcome appear in the audit. Clearly identify synthetic records and simulation providers.

## Onboarding and implementation

Organization registration creates a clean tenant. The owner configures business timezone, reporting currency, workspace, users, and permissions. Imports use documented templates, source identifiers, reject reports, and atomic validation. The data owner reconciles totals. A small pilot begins with read access and internal tasks. External actions remain disabled until provider scope and approval controls are tested.

Implementation work includes mapping customer/order/product identifiers, checking units and currency, assigning source ownership, selecting retention, and rehearsing recovery. Price this work separately after inspecting customer complexity. Do not promise an ERP connector merely because a provider appears in the marketplace list.

## Support and administration

Provide in-product feedback tied to a request identifier. Keep customer content out of routine logs. Platform administrators receive operational metadata by default; tenant-content access requires a separately authorized support workflow and audit. Publish service hours and escalation boundaries before accepting a support contract.

Do not promise a 24/7 SLA from a single-developer operating model. Do not mark certifications as complete. Agree a data processing arrangement, incident contact, retention policy, and supported deployment boundary before a paid production pilot.

## Revenue activation gates

- Demonstrated tenant isolation and server authorization under adversarial tests.
- Secure email delivery, invitation, verification, and reset operation.
- Payment-provider configuration, signed webhook validation, idempotent event handling, and invoice reconciliation.
- Explicit entitlements with consistent UI/API enforcement and an export path after cancellation.
- Customer-approved import reconciliation and documented source freshness.
- Tested backups and restore rehearsal with measured RPO/RTO.
- Independent security assessment and dependency/license review.
- Privacy, terms, support, billing, and cancellation documents reviewed for the actual launch jurisdiction.
- Live integration approval and provider-contract review for each supported connector.
- Customer interview and pilot evidence supporting price and differentiation.

## Roadmap priorities

**First:** complete the order commitment loop and customer onboarding with truthful integration status. **Next:** support the single read integration that multiple pilot customers request. **Then:** add provider event callbacks, reconciliation dashboards, workload trends, and controlled financial-impact estimates. Defer broad HR, accounting replacement, autonomous outreach, and generalized web agents until customer evidence supports them.
