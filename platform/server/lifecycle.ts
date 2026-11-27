import { z } from "zod";
import type { Database } from "./db.ts";
import { scoped } from "./db.ts";
import { id, hash, insist, allow, audit, type Actor } from "./core.ts";
const deleteOrder = [
  "source_observations",
  "idempotency_keys",
  "usage",
  "sync_runs",
  "connections",
  "documents",
  "notifications",
  "recommendations",
  "events",
  "audit",
  "support_tickets",
  "business_settings",
  "tasks",
  "employees",
  "activities",
  "returns",
  "shipments",
  "invoices",
  "purchase_lines",
  "purchase_orders",
  "order_lines",
  "orders",
  "opportunities",
  "customers",
  "campaigns",
  "inventory",
  "products",
  "suppliers",
  "warehouses",
  "workspaces",
  "import_batches",
];
export async function deleteOrganization(
  db: Database,
  a: Actor,
  input: unknown,
) {
  allow(a, ["owner"]);
  const p = z
    .object({ confirmation: z.string().min(2).max(100) })
    .strict()
    .parse(input);
  return scoped(db, a.tenant_id, async (s) => {
    const org = (
      await s.query("SELECT * FROM organizations WHERE id=$1 FOR UPDATE", [
        a.tenant_id,
      ])
    ).rows[0];
    insist(
      org && p.confirmation === org.name,
      400,
      "Type the exact organization name to confirm deletion.",
    );
    const sub = (
      await s.query("SELECT * FROM subscriptions WHERE tenant_id=$1", [
        a.tenant_id,
      ])
    ).rows[0];
    insist(
      !sub?.stripe_subscription_id ||
        ["canceled", "incomplete_expired"].includes(sub.status),
      409,
      "Cancel the connected subscription before deleting the organization.",
    );
    await s.query(
      "INSERT INTO platform_audit(id,actor_id,action,organization_hash) VALUES($1,$2,$3,$4)",
      [id(), a.user_id, "organization_deleted", hash(a.tenant_id)],
    );
    for (const table of deleteOrder)
      await s.query(`DELETE FROM ${table} WHERE tenant_id=$1`, [a.tenant_id]);
    await s.query(
      "DELETE FROM mail_outbox WHERE token_hash IN (SELECT token_hash FROM auth_tokens WHERE tenant_id=$1)",
      [a.tenant_id],
    );
    await s.query("DELETE FROM organizations WHERE id=$1", [a.tenant_id]);
    return {
      deleted: true,
      identity_retained:
        "Your identity remains available for other organizations. Request identity deletion through support.",
    };
  });
}
export async function retention(db: Database) {
  return db.run(async (s) => {
    const orgs = (
      await s.query(
        "SELECT id,retention_days,demo,created_at FROM organizations",
      )
    ).rows;
    let removed = 0;
    for (const org of orgs) {
      await s.query("SELECT set_config('datrixon.tenant',$1,true)", [org.id]);
      for (const table of ["audit", "events", "notifications"]) {
        const result = await s.query(
          `DELETE FROM ${table} WHERE tenant_id=$1 AND created_at<now()-($2::int*interval '1 day') RETURNING id`,
          [org.id, org.retention_days],
        );
        removed += result.rows.length;
      }
    }
    await s.query("DELETE FROM sessions WHERE expires_at<now()");
    await s.query("DELETE FROM rate_limits WHERE expires_at<now()");
    await s.query(
      "UPDATE mail_outbox SET state='queued',claimed_at=NULL WHERE state='sending' AND claimed_at<now()-interval '15 minutes'",
    );
    await s.query(
      "DELETE FROM mail_outbox WHERE created_at<now()-interval '7 days'",
    );
    await s.query(
      "DELETE FROM auth_tokens WHERE expires_at<now() AND token_hash NOT IN (SELECT token_hash FROM mail_outbox WHERE token_hash IS NOT NULL)",
    );
    return { removed_history: removed };
  });
}
