import { database, migrate, scoped } from "../server/db.ts";
import { retention } from "../server/lifecycle.ts";
import { sendQueuedMail } from "../server/integrations.ts";
import { evaluate } from "../server/intelligence.ts";
import type { Actor } from "../server/core.ts";
const db = await database();
try {
  const orgs = await db.run(
    async (s) =>
      (
        await s.query(
          "SELECT m.tenant_id,m.user_id,u.name,u.email,o.demo,m.department FROM memberships m JOIN users u ON u.id=m.user_id JOIN organizations o ON o.id=m.tenant_id WHERE m.role='owner' AND NOT o.suspended",
        )
      ).rows,
  );
  for (const org of orgs) {
    try {
      await scoped(db, org.tenant_id, async (s) => {
        await s.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
          org.tenant_id,
        ]);
        const pending = (
          await s.query(
            "SELECT 1 FROM events WHERE tenant_id=$1 AND processed_at IS NULL AND kind!='intelligence.evaluated' LIMIT 1",
            [org.tenant_id],
          )
        ).rows.length;
        if (pending)
          await evaluate(s, {
            ...org,
            role: "owner",
            platform_admin: false,
            csrf_token: "",
          } as Actor);
      });
    } catch (e) {
      console.error(
        JSON.stringify({
          tenant: org.tenant_id,
          error: e instanceof Error ? e.message : "evaluation failed",
        }),
      );
    }
  }
  console.log(
    JSON.stringify({
      mail: await sendQueuedMail(db),
      retention: await retention(db),
    }),
  );
} finally {
  await db.close();
}
