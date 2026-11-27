# Datrixon 3.0 external product research

Research date: 2026-11-27. Prices are USD as displayed on that date. This is product and engineering research, not a legal opinion. Vendor statements below are reported capabilities, not independently measured performance. No private account, paid demonstration, customer system, or vendor credential was used.

## Decision

Build a distributor-focused operational intelligence product around an evidence-backed **order commitment loop**: customer promise, available stock, purchasing dependency, shipment event, business exposure, human-approved action, recorded outcome. This direction is an inference from the research. It is not a claim that competitors lack every related feature.

Keep ERP and CRM services as the systems of record where practical. Add a unified exception workspace. Start with authenticated organization onboarding, authorized import, record relationships, deterministic intelligence, approvals, and traceable results. Keep broad HR, autonomous external messaging, and production carrier-label purchasing outside the initial scope.

## 1. Descartes MacroPoint

**Observed product.** MacroPoint targets shippers, brokers, 3PLs, and carriers. Its published catalogue covers transportation visibility, alerts, analytics, appointment coordination, proof of delivery, and other logistics capabilities. Its value is operational visibility across transportation modes. The catalogue also presents carrier-risk and agent capabilities. These are vendor claims, not measured Datrixon findings. [Feature catalogue](https://macropoint.com/features/)

**Workflow and interface pattern.** The real-time visibility page emphasizes shipment status, estimated arrival, and exceptions. The useful interface pattern is an operational work queue linked to individual loads and alert context. Datrixon should connect an exception to its order and customer rather than add a decorative map. [Real-time visibility](https://macropoint.com/features/real-time-visibility/)

**Integration and architecture.** MacroPoint publishes an integration ecosystem for transportation systems. Public pages do not establish its internal language, database, tenant architecture, or API contract. No authenticated API documentation or credentials were obtained. A commercial data agreement and supported event contract are prerequisites for a live adapter. [Integrations](https://macropoint.com/integrations/)

**Commercial assessment.** No public price was established during this review. Obtain a current quote. Carrier-network breadth is a substantial dependency that Datrixon cannot reproduce through a synthetic dataset.

**Datrixon decision.** Implement shipment-to-order lineage, event freshness, exception severity, and customer exposure. Improve the distributor workflow by displaying inventory and purchasing dependencies beside shipment evidence. Exclude proprietary location-network replication, driver surveillance, carrier-fraud scoring, and unsupported ETA accuracy claims.

## 2. Descartes Pacejet

**Observed product.** Pacejet concentrates on ERP-connected parcel and freight execution. Public pages list Dynamics 365, NetSuite, Acumatica, IFS, Infor, and Sage integrations. This makes its comparison point shipping execution rather than general-purpose CRM. [Product](https://www.pacejet.com/) [Integration catalogue](https://www.pacejet.com/integrations/)

**Workflow and value.** Its published packages cover carrier-rate comparison, label generation, shipment reporting, and progressively broader shipping operations. The pricing page lists Emerging from $700/month and Core from $1,200/month. Enterprise uses a quote. Implementation charges depend on the engagement. These are starting prices, not a complete ownership-cost estimate. [Pricing and package details](https://www.pacejet.com/pricing/)

**Integration restrictions.** Pacejet publishes developer registration and API-key requirements. Its developer terms also contain restrictions concerning replication, undocumented API methods, and benchmarking. This review does not accept those terms or establish that a competing product integration is permitted. Keep any live Pacejet implementation blocked pending commercial and legal review. Do not scrape or copy its API or SDK. [Developer terms](https://www.pacejet.com/api-license-terms/)

**Architecture limits.** The product is described as cloud shipping software. Public marketing does not establish its internal implementation. No live rates, label creation, or carrier delivery was tested.

**Datrixon decision.** Build an original provider interface for rates, shipment observations, and document references. Label simulation results explicitly. Improve the workflow by explaining order-margin and customer-promise consequences. Exclude actual postage purchase, carrier certification claims, EDI completeness claims, and invented negotiated rates.

## 3. Reverse Engineer Marketing (REM)

Repository examined at commit `5b78198b2578997412853ab0858b10670fa74984`. MIT license. Inspection covers README, package metadata, evidence model, collection orchestration, local server, and report validator. No code was copied.

**Observed product.** REM accepts a company or app URL and assembles evidence about acquisition channels. It exposes CLI, MCP, and a local browser interface. The README distinguishes sources available without keys from providers requiring keys and discloses unknown evidence. [Repository README](https://github.com/dansugc/reverse-engineer-marketing/tree/5b78198b2578997412853ab0858b10670fa74984)

**Actual architecture.** The TypeScript pipeline discovers the website first, then runs selected source collectors. Evidence records distinguish direct observations from derivations and attach timestamps and optional URLs. Unknowns carry reasons and manual-check references. This is a useful reusable design principle, not permission to copy a company's marketing content. [Evidence model](https://github.com/dansugc/reverse-engineer-marketing/blob/5b78198b2578997412853ab0858b10670fa74984/src/evidence.ts) [Pipeline](https://github.com/dansugc/reverse-engineer-marketing/blob/5b78198b2578997412853ab0858b10670fa74984/src/index.ts)

**Interface and validation.** The local HTTP server streams job events. Its code checks host/origin boundaries. The report validator checks that evidence citations resolve and that required sections and grounded recommendations exist. These checks do not prove that every source observation is correct. [Local server](https://github.com/dansugc/reverse-engineer-marketing/blob/5b78198b2578997412853ab0858b10670fa74984/src/web/server.ts) [Validator](https://github.com/dansugc/reverse-engineer-marketing/blob/5b78198b2578997412853ab0858b10670fa74984/src/report/validate.ts)

**Commercial assessment.** MIT code has no mandatory software license fee. Hosting, model calls, third-party data, and maintenance remain costs. Local CLI/HTTP behavior does not establish hosted multi-tenant security. Public ad duration does not establish spend, return, or profitability.

**Datrixon decision.** Adopt an original observation/derivation/unknown contract. Link permitted campaign evidence to actual CRM opportunities and invoiced or paid outcomes with explicit attribution rules. Exclude inferred ad spend, copying competitor content, unauthorized social scraping, and a claim that an unavailable source means no activity.

## 4. Breakcold

**Observed product.** Breakcold presents an AI sales CRM with multichannel context and AI-agent access. Its target is sales users and lean teams. The differentiation is reducing CRM maintenance and follow-up work. Its interface emphasizes a shared work queue and approvals. [Product](https://www.breakcold.com/)

**Pricing.** The current monthly tiers show $49, $99, and $199 per seat. The page distinguishes tiers by AI workload and displays two connected accounts per seat. Promotions and annual billing change the effective amount. Do not use promotional prices as permanent competitor economics. [Pricing](https://www.breakcold.com/pricing)

**API possibilities.** The documented public API operates under `/api/v1` and counts requests toward plan allowances. It supports CRM records and related workflows. Record archival and restoration provide a useful reversible workflow pattern. No authenticated calls were made. [API overview](https://docs.breakcold.com/api/overview)

**Security contract.** API keys support scopes, workspace limits, and expiration. Requests use bearer authentication. An adapter needs a server-side encrypted credential, least-privilege scopes, and explicit workspace binding. [Authentication](https://docs.breakcold.com/api/authentication)

**Events.** Outbound webhook documentation defines delivery identifiers, timestamped HMAC-SHA256 signatures, bounded retry behavior, and event categories. Datrixon should independently validate signatures and reject stale or duplicate deliveries. [Webhooks](https://docs.breakcold.com/api/webhooks)

**Limits and decisions.** Internal service and database choices were not established. Build a focused next-action queue, customer timeline, and reviewable communications drafts. Improve the operational context by joining promises to stock and shipments. Exclude autonomous external sends until consent, destination, provider access, delivery reconciliation, and audit requirements are implemented.

## 5. Dreamteam.ai

**Verified category.** The referenced current Dreamteam.ai site is an AI sales CRM. It is not evidence for a payroll or HR product. Its public roles cover research, sales assistance, revenue operations, and CRM administration. [Home](https://www.dreamteam.ai/)

**Workflow and interface.** Published demonstrations show meeting preparation, deal context, lead routing, follow-up support, and a reviewed configuration draft. The useful patterns are concise daily priorities, contextual memory, and a review step before enabling a workflow. Marketing demonstrations are not a Datrixon execution test. [Product walkthrough](https://www.dreamteam.ai/product)

**Pricing and access.** The pricing page lists $49 per active seat/month and $30 per monthly AI credit pack. It also describes viewer access, API/MCP access, and shared credits. Credit-pack examples are not a universal token conversion. [Pricing](https://www.dreamteam.ai/pricing)

**Architecture and integration limits.** Public pages link API documentation and advertise email/calendar/meeting integrations. The API documentation endpoint was inaccessible to the research tool. No endpoint shapes, scopes, internal database, or tenant isolation implementation were verified. Do not claim a functional Dreamteam adapter from the marketing description.

**Datrixon decision.** Implement business memory with source references, task ownership, capacity visibility, and reviewable internal actions. Keep workforce scope to operational coordination. Improve cross-department explanations by connecting a sales commitment to warehouse and purchasing evidence. Exclude payroll, benefits, hiring decisions, employee surveillance, and invented personality-based worker scores.

## 6. Comp AI CRM

Repository examined at commit `c9473b82e3b4bfd5d0598bbdf7c1f36f3d2d68f0`. MIT license. Inspection covers README, package metadata, schema, API rules, agent rules, connection rules, currency rules, and setup documentation. No code was copied.

**Observed product and stack.** This is an agent-oriented CRM. Its documented stack uses Bun/Turborepo, Next.js, NestJS/tRPC, Prisma/Postgres, Better Auth, and a separately deployed agent service. Optional providers add capabilities. [README](https://github.com/trycompai/crm/tree/c9473b82e3b4bfd5d0598bbdf7c1f36f3d2d68f0)

**Important tenancy finding.** `docs/api.md` explicitly describes a single-tenant application and a singleton workspace. Its workspace slug is cosmetic. Organization and connection models do not make CRM records tenant-scoped. Datrixon cannot treat this repository as proof of a multi-tenant SaaS foundation. [API architecture](https://github.com/trycompai/crm/blob/c9473b82e3b4bfd5d0598bbdf7c1f36f3d2d68f0/docs/api.md) [Schema](https://github.com/trycompai/crm/blob/c9473b82e3b4bfd5d0598bbdf7c1f36f3d2d68f0/packages/db/prisma/schema.prisma)

**Agent and permission patterns.** Agent work is represented by durable tasks and leases. Connection access and deployed-agent grants are distinct. Disconnecting a connection blocks further use. Agent tools operate through an explicit evidence and capability boundary. [Agent design](https://github.com/trycompai/crm/blob/c9473b82e3b4bfd5d0598bbdf7c1f36f3d2d68f0/docs/agent.md) [Connection model](https://github.com/trycompai/crm/blob/c9473b82e3b4bfd5d0598bbdf7c1f36f3d2d68f0/docs/connections.md)

**Operational cautions.** Setup documentation distinguishes local migration and production deployment. Currency documentation separates original amounts from reporting amounts and discloses missing conversions. Datrixon should keep tenant-bound identifiers, schema checks, integer monetary units, and explicit conversion provenance. [Setup](https://github.com/trycompai/crm/blob/c9473b82e3b4bfd5d0598bbdf7c1f36f3d2d68f0/docs/setup.md) [Currency rules](https://github.com/trycompai/crm/blob/c9473b82e3b4bfd5d0598bbdf7c1f36f3d2d68f0/docs/currency.md)

**Commercial decision.** MIT permits reuse subject to its notice conditions; dependencies and provider terms remain separate obligations. A self-hosted source license does not establish hosted-service pricing. Prefer original bounded workflows over a separate agent runtime in the initial modular monolith. Exclude unbounded model autonomy, shared production/preview databases, and broad connection grants.

## Research limitations and launch gates

- No authenticated competitor trials or private customer demonstrations were accessed.
- MacroPoint pricing and authenticated integration contracts were not established.
- Pacejet API use requires a separate rights review before integration work.
- Dreamteam API documentation was inaccessible in this tool.
- No provider credential, live shipping transaction, paid enrichment, email send, or calendar write was tested.
- Public claims about results, network size, and compliance are not Datrixon certifications or verified performance.
- Repository licenses were inspected at the recorded commits. Dependency licenses and future revisions need release-time review.
- Market gaps and Datrixon differentiation remain product hypotheses until customer interviews and paid pilots validate them.

## Implementation priorities derived from the evidence

1. Tenant-scoped organization, users, records, sessions, and audit entries.
2. Linked customer, opportunity, order, line, inventory, supplier, purchase, and shipment records.
3. Explainable exception rules with source references and disclosed freshness.
4. Independent approval for consequential operations and idempotent execution.
5. CSV import with validation, source identifiers, lineage, and rejection reporting.
6. Simulated logistics provider plus a documented replacement contract.
7. Daily brief and customer memory generated from authorized records.
8. Billing entitlements and usage accounting with paid activation gated on provider configuration.
9. Operational assignments and workload visibility; broad HR is deferred.
10. Live connectors only after documented API access, scope, rights, and integration tests exist.
