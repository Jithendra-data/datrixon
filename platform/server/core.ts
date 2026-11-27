import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { promisify } from "node:util";
import type { Sql, Row } from "./db.ts";
export const id = () => randomUUID();
export const token = () => randomBytes(32).toString("base64url");
export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const today = () => new Date().toISOString().slice(0, 10);
export const dateAfter = (days: number) =>
  new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
export class Failure extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "request_failed",
  ) {
    super(message);
  }
}
export function insist(
  value: unknown,
  status: number,
  message: string,
): asserts value {
  if (!value) throw new Failure(status, message);
}
export type Actor = {
  user_id: string;
  tenant_id: string;
  role: string;
  name: string;
  email: string;
  csrf_token: string;
  demo: boolean;
  platform_admin: boolean;
  department: string;
};
export const roles = [
  "owner",
  "admin",
  "executive",
  "sales",
  "finance",
  "purchasing",
  "warehouse",
  "logistics",
  "analyst",
] as const;
export const permissions: Record<string, string[]> = {
  customers: ["owner", "admin", "executive", "sales", "analyst"],
  campaigns: ["owner", "admin", "executive", "sales", "analyst"],
  opportunities: ["owner", "admin", "executive", "sales", "analyst"],
  activities: ["owner", "admin", "executive", "sales", "analyst"],
  products: [...roles],
  inventory: [...roles],
  warehouses: [...roles],
  orders: [...roles],
  suppliers: ["owner", "admin", "executive", "purchasing", "analyst"],
  purchase_orders: [
    "owner",
    "admin",
    "executive",
    "purchasing",
    "warehouse",
    "analyst",
  ],
  shipments: [...roles],
  invoices: ["owner", "admin", "executive", "finance", "analyst"],
  returns: ["owner", "admin", "executive", "finance", "warehouse"],
  employees: ["owner", "admin", "executive", "analyst"],
  tasks: [...roles],
  recommendations: roles.filter((role) => role !== "sales"),
  audit: ["owner", "admin", "executive", "analyst"],
  events: ["owner", "admin", "executive", "analyst"],
  notifications: [...roles],
  documents: [...roles],
  connections: ["owner", "admin"],
  sync_runs: ["owner", "admin"],
  support_tickets: ["owner", "admin"],
  workspaces: [...roles],
};
export function allow(actor: Actor, allowed: readonly string[]) {
  insist(
    allowed.includes(actor.role),
    403,
    "Your role cannot perform this action.",
  );
}
export function readable(actor: Actor, resource: string) {
  insist(
    permissions[resource]?.includes(actor.role),
    403,
    "Your role cannot access this module.",
  );
}
export function redact(actor: Actor, row: Row): Row {
  const out = { ...row };
  if (
    ![
      "owner",
      "admin",
      "executive",
      "finance",
      "purchasing",
      "analyst",
    ].includes(actor.role)
  ) {
    delete out.unit_cost_cents;
    delete out.gross_margin_cents;
  }
  delete out.encrypted_secret;
  if (
    row.action &&
    ![
      "owner",
      "admin",
      "executive",
      "finance",
      "purchasing",
      "analyst",
    ].includes(actor.role)
  )
    out.action = { kind: row.action.kind, requires_approval: true };
  return out;
}
const scrypt = promisify(scryptCallback);
export async function passwordHash(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString("hex")}`;
}
export async function passwordMatches(password: string, encoded: string) {
  const [kind, salt, key] = encoded.split("$");
  if (kind !== "scrypt" || !salt || !key) return false;
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  const stored = Buffer.from(key, "hex");
  return stored.length === derived.length && timingSafeEqual(stored, derived);
}
export async function audit(
  sql: Sql,
  a: Actor,
  action: string,
  entity: string,
  entityId: string,
  details: Row = {},
) {
  await sql.query(
    "INSERT INTO audit(tenant_id,id,actor_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5,$6,$7)",
    [
      a.tenant_id,
      id(),
      a.user_id,
      action,
      entity,
      entityId,
      JSON.stringify(details),
    ],
  );
  await sql.query(
    "INSERT INTO events(tenant_id,id,kind,entity_id,payload) VALUES($1,$2,$3,$4,$5)",
    [
      a.tenant_id,
      id(),
      `${entity}.${action}`,
      entityId,
      JSON.stringify({ actor_id: a.user_id }),
    ],
  );
  const sources: Record<string, string[]> = {
    orders:
      action === "shipped"
        ? ["orders", "order_lines", "inventory", "shipments", "invoices"]
        : action === "allocated"
          ? ["orders", "inventory"]
          : ["orders", "order_lines"],
    purchase_orders:
      action === "received"
        ? ["purchase_orders", "purchase_lines", "inventory"]
        : ["purchase_orders", "purchase_lines"],
    shipments: ["shipments", "orders"],
    returns: ["returns", "inventory"],
  };
  const operational = [
    "customers",
    "campaigns",
    "opportunities",
    "activities",
    "suppliers",
    "products",
    "warehouses",
    "inventory",
    "invoices",
    "employees",
    "tasks",
  ];
  if (
    [
      "created",
      "updated",
      "received",
      "allocated",
      "shipped",
      "payment_recorded",
      "tracking_updated",
      "recorded",
      "converted",
    ].includes(action)
  )
    for (const dataset of sources[entity] ||
      (operational.includes(entity) ? [entity] : []))
      await sql.query(
        "INSERT INTO source_observations(tenant_id,dataset,source) VALUES($1,$2,'first-party ledger write') ON CONFLICT(tenant_id,dataset) DO UPDATE SET observed_at=now(),source=EXCLUDED.source",
        [a.tenant_id, dataset],
      );
}
export async function consume(
  sql: Sql,
  actor: Actor,
  kind: string,
  limit: number,
) {
  const period = today().slice(0, 7);
  const r = (
    await sql.query(
      "INSERT INTO usage(tenant_id,period,kind,count) VALUES($1,$2,$3,1) ON CONFLICT(tenant_id,period,kind) DO UPDATE SET count=usage.count+1 RETURNING count",
      [actor.tenant_id, period, kind],
    )
  ).rows[0];
  insist(r.count <= limit, 429, "Monthly usage limit reached.");
}
export function encryptSecret(secret: string, keyHex: string) {
  insist(
    /^[a-f0-9]{64}$/i.test(keyHex),
    503,
    "A 32-byte encryption key must be configured.",
  );
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), iv);
  const data = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return [
    iv.toString("hex"),
    cipher.getAuthTag().toString("hex"),
    data.toString("hex"),
  ].join(".");
}
export function decryptSecret(encoded: string, keyHex: string) {
  const [iv, tag, data] = encoded.split(".");
  const c = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(keyHex, "hex"),
    Buffer.from(iv, "hex"),
  );
  c.setAuthTag(Buffer.from(tag, "hex"));
  return Buffer.concat([
    c.update(Buffer.from(data, "hex")),
    c.final(),
  ]).toString("utf8");
}
