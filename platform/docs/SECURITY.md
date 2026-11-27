# Defensive security and production requirements

## Implemented controls

The server owns session, organization, role, subscription and record scope. Passwords are salted with Node's scrypt; random session and one-time link tokens are hashed in the database. Session cookies are HttpOnly/SameSite, Secure in production, and expire. Reset revokes sessions and outstanding reset links. Origin and CSRF checks protect mutations; authentication and general API requests have database-backed limits. Inputs use strict Zod schemas, table identifiers are allow-listed, SQL values are parameterized, body sizes and exports are bounded, and errors avoid returning provider secrets or database queries.

Domain primary and foreign keys carry tenant IDs. Tenant tables receive forced RLS policies using transaction-local context. Application queries also specify tenant scope. Sales ownership extends to dependent records, while financial fields and restricted documents have separate policies. Independent approval uses different actual identities and the same organization-level transaction lock as source-changing operations. Secrets for integration tokens use authenticated AES-256-GCM with a private 32-byte operator key. Provider keys are never bundled into client code.

The framework sends CSP and other security headers. Production requires HTTPS origin configuration and external PostgreSQL and refuses to provide demo account creation or the local mailbox. Static assets are served from the built client directory only. Platform-operator rights are provisioned through an explicit CLI against an already verified identity; owning a customer organization does not grant operator access.

## Review and fixes

[Initial defensive review](audit/DEFENSIVE-REVIEW.md) records real findings, including ownership/export inconsistencies, freshness renewed by audit activity, billing ordering/checkout idempotency, canceled-subscription deletion, AI budget ordering and reset-token revocation. The final resolution log and regression-test results distinguish fixes from remaining concerns. The review was code-based; it is not an independent penetration test or certification.

## Explicit residual risks and launch gates

- Run the provided external PostgreSQL CI job and a staging test with the actual non-superuser, non-BYPASSRLS runtime account. PGlite local tests and a superuser PostgreSQL session alone do not establish runtime RLS enforcement. Restrict schema CREATE and role-management rights to the migrator/operator.
- Authenticate the migration/worker/operator plane separately and protect environment files, backups and encryption keys. Rotate credentials with a documented decrypt/re-encrypt procedure; this release does not contain a hosted secret manager or automatic key rotation.
- Configure and verify SMTP delivery, domain authentication, verification/link routing, password recovery abuse protection and alerts. Rate limiting is implemented; production-scale abuse and account enumeration resistance need independent validation.
- Complete Stripe test-mode checkout, portal, cancellation, upgrade/downgrade, failed-payment and webhook replay exercises with approved commercial prices. Pending checkout reconciliation is deliberately conservative. Do not enable live billing merely because the adapter passes fixtures.
- Validate every real provider's scopes, data terms, tenant mapping, retry behavior and reconciliation. Shopify is bounded to 250 customers and fixed API/customer-data access requirements. Carrier services are simulated.
- Source freshness is a conservative per-dataset ledger/source observation policy, not a claim that a physical warehouse was surveyed. External source completeness and incremental watermarks require connector-specific contracts. No LLM may attest source freshness.
- Apply request timeouts, managed TLS, network policies, encryption-at-rest, least-privilege credentials and monitoring appropriate to the chosen hosting service. Backups contain customer data and must be encrypted and access-controlled outside this repository.
- Complete real restore drills, production load/concurrency tests, accessibility audit, operational alerting, incident response, support access procedures and disaster-recovery objectives before customer commitments.
- Implement or establish an operator-reviewed full individual-identity deletion process, legal retention exceptions, customer data agreements, privacy notices and applicable regulatory assessments. Organization operational deletion exists; identity/audit retention is deliberately disclosed.
- Define SSO/MFA and organization lifecycle requirements for the initial customer segment. They are not present as enterprise-certified features.
- Audit history is transactional application data, not an immutable external ledger. Database administrators can modify it; immutable exports/retention controls require deployment design.
- Organization transactions are intentionally serialized. Test expected customer concurrency and capacity before promising response-time or throughput SLAs.

No SOC 2, GDPR, HIPAA or other certification is asserted. No independent security review has been purchased or represented as completed. Any security-sensitive integration or live-customer onboarding remains subject to the user's explicit authorization and these evidence gates.
