# Local, staging and production operations

## Local evaluation

From `platform/`: `npm ci`, then `npm run dev`. The printed URL is `http://127.0.0.1:4310` by default. Node 24 loads `.env` when present; copy only the blank template and fill operator values privately. Windows environments with an enterprise trusted CA can set `NODE_USE_SYSTEM_CA=1`; TLS verification must remain enabled. No paid service is required.

The embedded PostgreSQL data directory is `.data/postgres`. It is protected by a process lock. Stop the server before one-off local maintenance that opens that directory. A separate `DATA_DIR` is appropriate for tests. Do not delete a stale lock until the owning process is confirmed stopped. Unit/HTTP tests use an independent in-memory engine and do not touch the preview tenant.

## Build and migration

`npm run build` generates the OpenAPI inventory, typechecks the client and server, compiles server TypeScript, copies DDL assets and builds the client. `npm test` executes the real-database regression suite. `npm audit --audit-level=moderate` checks the locked dependency tree. No lint claim is implied.

For PostgreSQL, first run `npm run db:migrate` with a private `DATABASE_MIGRATION_URL`. After compilation, the deployment equivalent is `npm run db:migrate:production`. Migrations take an advisory lock, run transactionally and store checksums. Never modify an applied migration. Roll forward with a new migration; rehearse backup restore for destructive schema rollback.

Production startup does not run DDL as the runtime account. It requires the existing migration table, a `DATABASE_URL`, HTTPS `APP_ORIGIN`, `SMTP_URL` and `MAIL_FROM`. Start compiled code with `npm start`. Use `HOST=0.0.0.0` only in the intended container/network; terminate TLS at the approved reverse proxy. Set `TRUST_PROXY_HOPS` only to the exact trusted topology, because it influences client IP/rate limits.

## Least-privilege PostgreSQL setup

The migrator owns schema changes. Create a separate private runtime login with `NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE`; assign a generated password outside SQL history. Grant CONNECT on the selected database, USAGE on the application schema and SELECT/INSERT/UPDATE/DELETE on required application tables. Do not grant ownership or schema CREATE to the runtime user. Forced RLS uses the tenant setting from `scoped()`; global identity/billing tables remain governed by dedicated server services.

Before deployment, test all HTTP workflows using that exact runtime account and prove cross-tenant RLS with direct restricted-role probes. The supplied CI PostgreSQL service is disposable validation infrastructure, not a production account template. Do not reuse its explicitly disposable test password.

## Containers and environments

The multi-stage Dockerfile builds the application, installs only production runtime dependencies in the final image, runs as the unprivileged Node user and exposes a health probe. `compose.yaml` supplies PostgreSQL, a separate migrator and an application. Provide private deployment interpolation values plus `.env.production`; do not commit either. The examples under `deploy/` contain placeholders, not credentials. `Caddyfile` illustrates managed TLS/reverse proxy routing. No infrastructure has been provisioned or paid for.

The Docker engine was unavailable in the authoring environment. Image build, Compose health, PostgreSQL runtime-role exercise and staging deployment must be run before approval. GitHub CI has separate embedded and PostgreSQL jobs and no publication job.

## Background work

Run `npm run worker` against the configured database on the approved scheduler after the application schema is migrated. It processes pending commitment events, handles SMTP outbox work and performs retention cleanup. Embedded mode requires stopping the foreground embedded server first; production PostgreSQL supports a separate worker process. One-off worker execution is not an automation created in the user's account.

The HTTP process also polls its SMTP outbox. Claimed mail jobs have retry and recovery state; processing is bounded. Monitor failed jobs. Requesting an evaluation never refreshes business-source timestamps. A successful authorized synchronization must record source observations explicitly.

## Backup and recovery

For local embedded data, stop the app and run `npm run db:backup`. The script acquires the same database-directory lock, copies the entire stopped data directory to a separate timestamped destination, and writes a manifest. Set `BACKUP_DIR` for a deliberate destination. To restore for a drill, point a fresh process's `DATA_DIR` at a copy of that backup; verify migration checksums, organization counts and reconciliation before reusing it. Never run two embedded processes against the same original or restored directory.

For external PostgreSQL, `npm run db:backup` invokes installed `pg_dump` in custom format, passing its connection through process environment rather than logging a password in arguments. Restore using the approved PostgreSQL `pg_restore` procedure to an empty isolated database and verify row counts, foreign keys, schema versions and application workflows. Encrypt and restrict backup storage; configure managed point-in-time recovery separately. Customer-facing RPO/RTO remains uncommitted until measured restore drills.

## Deploy, observe, and roll back

1. Freeze a reviewed source commit and dependency lock; run checks and tests.
2. Back up the target and rehearse migrations in staging using production-like identity and provider test credentials.
3. Apply migrations through the migrator, deploy compiled code behind HTTPS and verify `/api/health`, authentication, scoped data and provider status.
4. Validate SMTP and billing only in their controlled test modes. Do not enable live credentials or customer systems without authorization.
5. Monitor request IDs, error rates, database health, mail/sync failure state, pending events, question/provider quotas, evidence failures and real response distributions. The health endpoint is readiness evidence, not a complete observability platform.
6. Roll back application code to the previous compatible image/commit if needed. Retain forward-compatible schema; restore only through a tested recovery procedure. Keep both prior stable Datrixon products and their GitHub Pages releases unchanged.

## Operator administration

After creating and verifying an intended operator account, run `npx tsx scripts/admin.ts operator-email@example.com` against the intended private environment. This explicitly provisions the platform flag and records an operator event; no developer account or password is built in. Use the same database/secret controls as migrations. The portal can inspect organization/subscription metadata and suspend another organization; it does not expose a bypass customer-data browser.
