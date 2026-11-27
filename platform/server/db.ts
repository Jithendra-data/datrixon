import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { readdir, readFile, mkdir, open, unlink } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
export type Row = Record<string, any>;
export interface Sql {
  query<T extends Row = Row>(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: T[] }>;
}
export interface Database {
  run<T>(fn: (sql: Sql) => Promise<T>): Promise<T>;
  close(): Promise<void>;
  embedded: boolean;
}
pg.types.setTypeParser(20, (value) => Number(value));
pg.types.setTypeParser(1700, (value) => Number(value));
pg.types.setTypeParser(1082, (value) => value);
const normalized = (value: any): any =>
  value instanceof Date
    ? value.toISOString()
    : Array.isArray(value)
      ? value.map(normalized)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value).map(([key, v]) => [key, normalized(v)]),
          )
        : value;
export async function database(
  url = process.env.DATABASE_URL,
): Promise<Database> {
  if (url) {
    const pool = new pg.Pool({
      connectionString: url,
      max: 10,
      ssl:
        process.env.PGSSL === "require"
          ? { rejectUnauthorized: true }
          : undefined,
    });
    return {
      embedded: false,
      close: () => pool.end(),
      run: async (fn) => {
        const c = await pool.connect();
        try {
          await c.query("BEGIN");
          const sql = {
            query: async (text: string, params?: unknown[]) => {
              const r = await c.query(text, params);
              return { rows: normalized(r.rows) };
            },
          } as Sql;
          const out = await fn(sql);
          await c.query("COMMIT");
          return out;
        } catch (e) {
          await c.query("ROLLBACK");
          throw e;
        } finally {
          c.release();
        }
      },
    };
  }
  if (process.env.NODE_ENV === "production")
    throw new Error("Production requires DATABASE_URL (PostgreSQL).");
  const directory = process.env.DATA_DIR || ".data/postgres";
  if (directory !== ":memory:")
    await mkdir(path.resolve(directory), { recursive: true });
  const lockPath =
    directory === ":memory:" ? null : path.resolve(directory) + ".lock";
  const lock = lockPath
    ? await open(lockPath, "wx").catch(() => {
        throw new Error(
          "Embedded database is in use. Stop the other process, or use a separate DATA_DIR. After a verified process crash, remove the stale .lock file.",
        );
      })
    : null;
  if (lock)
    await lock.writeFile(
      JSON.stringify({
        pid: process.pid,
        started_at: new Date().toISOString(),
      }),
    );
  const lite = new PGlite(directory === ":memory:" ? undefined : directory);
  await lite.waitReady;
  return {
    embedded: true,
    close: async () => {
      try {
        await lite.close();
      } finally {
        await lock?.close();
        if (lockPath) await unlink(lockPath);
      }
    },
    run: (fn) =>
      lite.transaction((tx) =>
        fn({
          query: async (text: string, params?: unknown[]) => {
            const r = await tx.query(text, params);
            return { rows: normalized(r.rows) };
          },
        } as Sql),
      ),
  };
}
const tenantTables = [
  "source_observations",
  "workspaces",
  "customers",
  "campaigns",
  "opportunities",
  "activities",
  "suppliers",
  "products",
  "warehouses",
  "inventory",
  "orders",
  "order_lines",
  "purchase_orders",
  "purchase_lines",
  "shipments",
  "invoices",
  "returns",
  "employees",
  "tasks",
  "recommendations",
  "audit",
  "events",
  "notifications",
  "documents",
  "connections",
  "sync_runs",
  "import_batches",
  "usage",
  "support_tickets",
  "business_settings",
  "idempotency_keys",
];
export async function migrate(db: Database) {
  const dir = fileURLToPath(new URL("./migrations/", import.meta.url));
  await db.run(async (s) => {
    await s.query(
      "CREATE TABLE IF NOT EXISTS migrations(version text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())",
    );
  });
  for (const file of (await readdir(dir))
    .filter((x) => x.endsWith(".sql"))
    .sort()) {
    const text = await readFile(path.join(dir, file), "utf8");
    const hash = createHash("sha256").update(text).digest("hex");
    await db.run(async (s) => {
      await s.query("SELECT pg_advisory_xact_lock(8372981)");
      const found = (
        await s.query("SELECT checksum FROM migrations WHERE version=$1", [
          file,
        ])
      ).rows[0];
      if (found) {
        if (found.checksum !== hash)
          throw new Error("Migration checksum mismatch: " + file);
        return;
      }
      // Migrations contain simple DDL only; execute each statement in the same transaction.
      for (const statement of text
        .split(";")
        .map((x) => x.trim())
        .filter(Boolean))
        await s.query(statement);
      await s.query("INSERT INTO migrations(version,checksum) VALUES($1,$2)", [
        file,
        hash,
      ]);
    });
  }
  await db.run(async (s) => {
    for (const table of tenantTables) {
      await s.query(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
      await s.query(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY`);
      const policy = (
        await s.query(
          "SELECT 1 FROM pg_policies WHERE tablename=$1 AND policyname=$2",
          [table, "tenant_boundary"],
        )
      ).rows.length;
      if (!policy)
        await s.query(
          `CREATE POLICY tenant_boundary ON ${table} USING (tenant_id::text = current_setting('datrixon.tenant', true)) WITH CHECK (tenant_id::text = current_setting('datrixon.tenant', true))`,
        );
    }
  });
}
export async function scoped<T>(
  db: Database,
  tenantId: string,
  fn: (sql: Sql) => Promise<T>,
) {
  return db.run(async (sql) => {
    await sql.query("SELECT set_config('datrixon.tenant',$1,true)", [tenantId]);
    await sql.query("SELECT pg_advisory_xact_lock(hashtext($1))", [tenantId]);
    return fn(sql);
  });
}
