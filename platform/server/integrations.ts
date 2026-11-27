import { parse as csvParse } from "csv-parse/sync";
import { z } from "zod";
import nodemailer from "nodemailer";

import type { Database, Sql, Row } from "./db.ts";
import { scoped } from "./db.ts";
import {
  allow,
  insist,
  id,
  hash,
  audit,
  encryptSecret,
  decryptSecret,
  type Actor,
} from "./core.ts";
import { createRecord, row } from "./domain.ts";
import { schemas } from "./catalog.ts";
export async function importCustomers(db: Database, a: Actor, input: unknown) {
  allow(a, ["owner", "admin"]);
  const p = z
    .object({
      csv: z.string().min(10).max(500000),
      source: z.string().min(3).max(100),
    })
    .strict()
    .parse(input);
  const records = csvParse(p.csv, {
    bom: true,
    columns: true,
    skip_empty_lines: true,
    max_record_size: 5000,
  }) as Row[];
  insist(
    records.length > 0 && records.length <= 500,
    400,
    "Import between 1 and 500 rows.",
  );
  const validated = records.map((r, i) => {
    const { name, email, industry, segment, ...extra } = r;
    insist(
      !Object.keys(extra).length,
      400,
      `Row ${i + 2}: unknown columns. Use name,email,industry,segment.`,
    );
    return schemas.customers.parse({
      name,
      email,
      industry: industry || "Distribution",
      segment: segment || "Growth",
    });
  });
  insist(
    new Set(validated.map((x) => x.email)).size === validated.length,
    400,
    "Duplicate email in import.",
  );
  return scoped(db, a.tenant_id, async (s) => {
    const contentHash = hash(p.csv);
    const prior = (
      await s.query(
        "SELECT * FROM import_batches WHERE tenant_id=$1 AND content_hash=$2",
        [a.tenant_id, contentHash],
      )
    ).rows[0];
    if (prior) return { records: prior.records, duplicate: true };
    for (const record of validated)
      await createRecord(s, a, "customers", record);
    await s.query(
      "INSERT INTO import_batches(tenant_id,id,content_hash,source,records) VALUES($1,$2,$3,$4,$5)",
      [a.tenant_id, id(), contentHash, p.source, records.length],
    );
    await audit(s, a, "imported", "customers", contentHash, {
      source: p.source,
      records: records.length,
    });
    return { records: records.length, duplicate: false };
  });
}
export async function connectShopify(db: Database, a: Actor, input: unknown) {
  allow(a, ["owner", "admin"]);
  const p = z
    .object({
      shop: z.string().regex(/^[a-z0-9][a-z0-9-]{1,60}$/),
      access_token: z.string().min(20).max(300),
    })
    .strict()
    .parse(input);
  const encrypted = encryptSecret(
    p.access_token,
    process.env.ENCRYPTION_KEY || "",
  );
  return scoped(db, a.tenant_id, async (s) => {
    const key = id();
    await s.query(
      "INSERT INTO connections(tenant_id,id,provider,label,config,encrypted_secret,state) VALUES($1,$2,'shopify',$3,$4,$5,'configured') ON CONFLICT(tenant_id,provider) DO UPDATE SET label=EXCLUDED.label,config=EXCLUDED.config,encrypted_secret=EXCLUDED.encrypted_secret,state='configured'",
      [
        a.tenant_id,
        key,
        p.shop + ".myshopify.com",
        JSON.stringify({ shop: p.shop }),
        encrypted,
      ],
    );
    await audit(s, a, "configured", "connections", "shopify", { shop: p.shop });
    return { ok: true };
  });
}
export async function syncShopify(db: Database, a: Actor, key: string) {
  allow(a, ["owner", "admin"]);
  const c = await scoped(db, a.tenant_id, (s) => row(s, a, "connections", key));
  insist(
    c.provider === "shopify",
    400,
    "This connection does not support live synchronization.",
  );
  const secret = decryptSecret(
    c.encrypted_secret,
    process.env.ENCRYPTION_KEY || "",
  );
  const shop = z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{1,60}$/)
    .parse(c.config.shop);
  const run = id();
  await scoped(db, a.tenant_id, async (s) => {
    await s.query(
      "INSERT INTO sync_runs(tenant_id,id,connection_id,status) VALUES($1,$2,$3,'running')",
      [a.tenant_id, run, key],
    );
  });
  try {
    let payload: Row | undefined;
    let attempts = 0;
    for (; attempts < 3; attempts++) {
      const response = await fetch(
        `https://${shop}.myshopify.com/admin/api/2026-10/customers.json?limit=250`,
        {
          headers: { "X-Shopify-Access-Token": secret },
          redirect: "error",
          signal: AbortSignal.timeout(15000),
        },
      );
      if (response.status === 429 || response.status >= 500) {
        if (attempts < 2) {
          await new Promise((r) =>
            setTimeout(r, Math.min(2000, 500 * 2 ** attempts)),
          );
          continue;
        }
      }
      insist(
        response.ok,
        502,
        "Shopify rejected synchronization; check access and API permissions.",
      );
      insist(
        !response.headers.get("link")?.includes('rel="next"'),
        422,
        "Shop contains more than 250 customers. Sync is blocked rather than silently truncated.",
      );
      const text = await response.text();
      insist(
        text.length < 2000000,
        422,
        "Provider response exceeds safety limits.",
      );
      payload = JSON.parse(text);
      break;
    }
    insist(payload, 502, "Provider retry limit reached.");
    const customers = z
      .array(
        z
          .object({
            email: z.email().nullable(),
            first_name: z.string().nullable(),
            last_name: z.string().nullable(),
            id: z.union([z.string(), z.number()]),
          })
          .passthrough(),
      )
      .max(250)
      .parse(payload.customers);
    return scoped(db, a.tenant_id, async (s) => {
      let n = 0;
      for (const customer of customers) {
        if (!customer.email) continue;
        const name =
          [customer.first_name, customer.last_name].filter(Boolean).join(" ") ||
          customer.email;
        await s.query(
          "INSERT INTO customers(tenant_id,id,name,email,owner_id) VALUES($1,$2,$3,$4,$5) ON CONFLICT(tenant_id,email) DO UPDATE SET name=EXCLUDED.name,version=customers.version+1",
          [a.tenant_id, id(), name, customer.email.toLowerCase(), a.user_id],
        );
        n++;
      }
      await s.query(
        "UPDATE sync_runs SET status='succeeded',records=$3,attempts=$4 WHERE tenant_id=$1 AND id=$2",
        [a.tenant_id, run, n, attempts + 1],
      );
      await audit(s, a, "synchronized", "connections", key, {
        source: `shopify:${shop}`,
        records: n,
      });
      await s.query(
        "INSERT INTO source_observations(tenant_id,dataset,source) VALUES($1,'customers',$2) ON CONFLICT(tenant_id,dataset) DO UPDATE SET observed_at=now(),source=EXCLUDED.source",
        [a.tenant_id, `shopify:${shop}`],
      );
      return { records: n };
    });
  } catch (e) {
    await scoped(db, a.tenant_id, async (s) => {
      await s.query(
        "UPDATE sync_runs SET status='failed',error=$3 WHERE tenant_id=$1 AND id=$2",
        [
          a.tenant_id,
          run,
          e instanceof Error ? e.message.slice(0, 200) : "Provider failed",
        ],
      );
    });
    throw e;
  }
}
export async function sendQueuedMail(db: Database) {
  if (!process.env.SMTP_URL) return { mode: "development mailbox", sent: 0 };
  const transport = nodemailer.createTransport(process.env.SMTP_URL, {
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  const jobs = await db.run(
    async (s) =>
      (
        await s.query(
          "UPDATE mail_outbox SET state='sending',claimed_at=now(),attempts=attempts+1 WHERE id IN (SELECT id FROM mail_outbox WHERE state='queued' AND next_attempt_at<=now() AND attempts<5 ORDER BY created_at LIMIT 10 FOR UPDATE SKIP LOCKED) RETURNING *",
        )
      ).rows,
  );
  let sent = 0;
  for (const job of jobs) {
    try {
      await transport.sendMail({
        from: process.env.MAIL_FROM,
        to: job.recipient,
        subject: job.subject,
        text: job.body,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      await db.run(async (s) => {
        await s.query(
          "UPDATE mail_outbox SET state='sent',body='[delivered token redacted]' WHERE id=$1",
          [job.id],
        );
      });
      sent++;
    } catch {
      await db.run(async (s) => {
        await s.query(
          "UPDATE mail_outbox SET state=$2,next_attempt_at=now()+interval '5 minutes' WHERE id=$1",
          [job.id, job.attempts >= 5 ? "failed" : "queued"],
        );
      });
    }
  }
  return { sent };
}
