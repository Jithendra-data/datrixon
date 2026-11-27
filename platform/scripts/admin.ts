import { database } from "../server/db.ts";
import { id } from "../server/core.ts";
import { z } from "zod";
const email = z.email().parse(process.argv[2]?.toLowerCase());
const db = await database();
try {
  await db.run(async (s) => {
    const user = (
      await s.query(
        "UPDATE users SET platform_admin=true WHERE email=$1 AND verified RETURNING id",
        [email],
      )
    ).rows[0];
    if (!user) throw new Error("A verified existing user is required.");
    await s.query(
      "INSERT INTO platform_audit(id,actor_id,action,organization_hash) VALUES($1,$2,'operator_provisioned','operator-console')",
      [id(), user.id],
    );
  });
  console.log("Operator access provisioned for the verified user.");
} finally {
  await db.close();
}
