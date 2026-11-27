import { z } from "zod";
import type { Database, Sql, Row } from "./db.ts";
import { scoped } from "./db.ts";
import {
  allow,
  readable,
  redact,
  insist,
  Failure,
  audit,
  id,
  dateAfter,
  type Actor,
} from "./core.ts";
import {
  schemas,
  writeRoles,
  orderSchema,
  purchaseSchema,
  patchSchema,
} from "./catalog.ts";
const resources = new Set([
  ...Object.keys(schemas),
  "inventory",
  "orders",
  "purchase_orders",
  "shipments",
  "invoices",
  "returns",
  "recommendations",
  "audit",
  "events",
  "notifications",
  "connections",
  "sync_runs",
]);
export async function row(
  sql: Sql,
  a: Actor,
  table: string,
  key: string,
  lock = false,
): Promise<Row> {
  insist(resources.has(table), 404, "Unknown resource.");
  const filter = recordFilter(a, table);
  const params: unknown[] = [a.tenant_id, z.uuid().parse(key)];
  if (filter.includes("$2")) params.push(a.user_id);
  const result = (
    await sql.query(
      `SELECT * FROM ${table} WHERE tenant_id=$1 AND id=$2${filter.replaceAll("$2", "$3")}${lock ? " FOR UPDATE" : ""}`,
      params,
    )
  ).rows[0];
  insist(result, 404, "Record not found.");
  if (a.role === "sales" && ["customers", "opportunities"].includes(table))
    insist(result.owner_id === a.user_id, 404, "Record not found.");
  return result;
}
export function recordFilter(a: Actor, resource: string) {
  if (a.role === "sales") {
    if (["customers", "opportunities"].includes(resource))
      return " AND owner_id=$2";
    if (["orders", "activities"].includes(resource))
      return " AND customer_id IN (SELECT id FROM customers WHERE tenant_id=$1 AND owner_id=$2)";
    if (["shipments", "invoices", "returns"].includes(resource))
      return " AND order_id IN (SELECT id FROM orders WHERE tenant_id=$1 AND customer_id IN (SELECT id FROM customers WHERE tenant_id=$1 AND owner_id=$2))";
    if (resource === "tasks")
      return " AND (customer_id IN (SELECT id FROM customers WHERE tenant_id=$1 AND owner_id=$2) OR employee_id IN (SELECT id FROM employees WHERE tenant_id=$1 AND user_id=$2))";
  }
  if (
    resource === "documents" &&
    !["owner", "admin", "finance", "executive", "analyst"].includes(a.role)
  )
    return " AND classification='internal'";
  return "";
}
export async function list(
  db: Database,
  a: Actor,
  resource: string,
  query: { q?: string; page?: string; limit?: string } = {},
) {
  insist(resources.has(resource), 404, "Unknown resource.");
  readable(a, resource);
  const page = Math.max(1, Math.min(1000, Number(query.page) || 1)),
    limit = Math.max(1, Math.min(100, Number(query.limit) || 50));
  return scoped(db, a.tenant_id, async (s) => {
    const filter = recordFilter(a, resource),
      params: unknown[] = [a.tenant_id];
    if (filter.includes("$2")) params.push(a.user_id);
    let where = "tenant_id=$1" + filter;
    if (query.q) {
      params.push("%" + query.q.slice(0, 100) + "%");
      where += ` AND to_jsonb(${resource})::text ILIKE $${params.length}`;
    }
    const total = (
      await s.query(
        `SELECT count(*)::int AS count FROM ${resource} WHERE ${where}`,
        params,
      )
    ).rows[0].count;
    params.push(limit, (page - 1) * limit);
    const data = (
      await s.query(
        `SELECT * FROM ${resource} WHERE ${where} ORDER BY ${resource === "inventory" ? "product_id" : "id"} LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      )
    ).rows.map((r) => redact(a, r));
    return { data, total, page, limit };
  });
}
export async function createRecord(
  sql: Sql,
  a: Actor,
  resource: string,
  input: unknown,
) {
  const schema = schemas[resource as keyof typeof schemas];
  insist(schema, 404, "This resource cannot be created directly.");
  allow(a, writeRoles[resource]);
  const data: Row = schema.parse(input);
  if (resource === "documents" && data.classification === "finance")
    allow(a, ["owner", "admin", "finance", "executive"]);
  if (
    resource === "opportunities" ||
    (resource === "tasks" && data.customer_id)
  ) {
    await row(sql, a, "customers", data.customer_id);
  }
  const key = id();
  if (["customers", "opportunities"].includes(resource))
    data.owner_id = a.user_id;
  const keys = Object.keys(data);
  const r = (
    await sql.query(
      `INSERT INTO ${resource}(tenant_id,id,${keys.join(",")}) VALUES($1,$2,${keys.map((_, i) => "$" + (i + 3)).join(",")}) RETURNING *`,
      [a.tenant_id, key, ...Object.values(data)],
    )
  ).rows[0];
  await audit(sql, a, "created", resource, key, { fields: keys });
  return redact(a, r);
}
export async function create(
  db: Database,
  a: Actor,
  resource: string,
  input: unknown,
) {
  return scoped(db, a.tenant_id, (s) => createRecord(s, a, resource, input));
}
export async function patch(
  db: Database,
  a: Actor,
  resource: string,
  key: string,
  input: unknown,
) {
  insist(
    ["opportunities", "tasks", "campaigns"].includes(resource),
    404,
    "This record has a dedicated workflow.",
  );
  allow(a, writeRoles[resource]);
  const p = patchSchema.parse(input),
    { version, ...fields } = p;
  const allowed =
    resource === "opportunities"
      ? ["stage", "next_action", "close_date"]
      : resource === "tasks"
        ? ["status"]
        : ["status"];
  insist(
    Object.keys(fields).length &&
      Object.keys(fields).every((k) => allowed.includes(k)),
    400,
    "Unsupported update fields.",
  );
  if (resource === "tasks")
    insist(
      fields.status === "complete",
      400,
      "Tasks can only be marked complete.",
    );
  if (resource === "campaigns")
    insist(
      ["planned", "active", "complete"].includes(fields.status || ""),
      400,
      "Invalid campaign status.",
    );
  return scoped(db, a.tenant_id, async (s) => {
    await row(s, a, resource, key);
    const keys = Object.keys(fields);
    const r = (
      await s.query(
        `UPDATE ${resource} SET ${keys.map((k, i) => k + "=$" + (i + 4)).join(",")},version=version+1 WHERE tenant_id=$1 AND id=$2 AND version=$3 RETURNING *`,
        [a.tenant_id, key, version, ...Object.values(fields)],
      )
    ).rows[0];
    insist(r, 409, "This record changed. Refresh before updating.");
    await audit(s, a, "updated", resource, key, { fields, version });
    return r;
  });
}
export async function newOrder(sql: Sql, a: Actor, input: unknown) {
  allow(a, ["owner", "admin", "sales"]);
  const p = orderSchema.parse(input);
  await row(sql, a, "customers", p.customer_id);
  insist(
    new Set(p.lines.map((x) => x.product_id)).size === p.lines.length,
    400,
    "Duplicate products in order.",
  );
  if (p.opportunity_id) {
    const opp = await row(sql, a, "opportunities", p.opportunity_id, true);
    insist(
      !["won", "lost"].includes(opp.stage),
      409,
      "Opportunity is already closed.",
    );
    insist(
      opp.customer_id === p.customer_id && opp.campaign_id === p.campaign_id,
      400,
      "Opportunity customer/campaign mismatch.",
    );
  }
  const lines = [];
  for (const l of p.lines) {
    const product = await row(sql, a, "products", l.product_id);
    lines.push({
      ...l,
      unit_price_cents: product.unit_price_cents,
      unit_cost_cents: product.unit_cost_cents,
    });
  }
  const total = lines.reduce((n, l) => n + l.quantity * l.unit_price_cents, 0);
  insist(
    total > 0 && total <= 2000000000,
    400,
    "Order total exceeds supported limits.",
  );
  const key = id(),
    reference = "SO-" + key.slice(0, 8).toUpperCase();
  await sql.query(
    "INSERT INTO orders(tenant_id,id,customer_id,opportunity_id,warehouse_id,campaign_id,reference,promised_date,total_cents) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [
      a.tenant_id,
      key,
      p.customer_id,
      p.opportunity_id,
      p.warehouse_id,
      p.campaign_id,
      reference,
      p.promised_date,
      total,
    ],
  );
  for (const l of lines)
    await sql.query(
      "INSERT INTO order_lines(tenant_id,id,order_id,product_id,quantity,unit_price_cents,unit_cost_cents) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [
        a.tenant_id,
        id(),
        key,
        l.product_id,
        l.quantity,
        l.unit_price_cents,
        l.unit_cost_cents,
      ],
    );
  if (p.opportunity_id)
    await sql.query(
      "UPDATE opportunities SET stage='won',version=version+1 WHERE tenant_id=$1 AND id=$2",
      [a.tenant_id, p.opportunity_id],
    );
  await audit(sql, a, "created", "orders", key, {
    reference,
    total_cents: total,
  });
  return { id: key, reference, total_cents: total };
}
export async function newPurchase(sql: Sql, a: Actor, input: unknown) {
  allow(a, ["owner", "admin", "purchasing"]);
  const p = purchaseSchema.parse(input);
  insist(
    new Set(p.lines.map((x) => x.product_id)).size === p.lines.length,
    400,
    "Duplicate purchase lines.",
  );
  const lines = [];
  for (const l of p.lines) {
    const product = await row(sql, a, "products", l.product_id);
    insist(
      product.supplier_id === p.supplier_id,
      400,
      "Product does not belong to this supplier.",
    );
    insist(
      product.unit_cost_cents > 0,
      400,
      "Product requires a purchasing cost.",
    );
    lines.push({ ...l, unit_cost_cents: product.unit_cost_cents });
  }
  const total = lines.reduce((n, l) => n + l.quantity * l.unit_cost_cents, 0);
  insist(total <= 2000000000, 400, "Purchase total exceeds supported limits.");
  const key = id(),
    reference = "PO-" + key.slice(0, 8).toUpperCase();
  await sql.query(
    "INSERT INTO purchase_orders(tenant_id,id,supplier_id,warehouse_id,reference,expected_date,total_cents) VALUES($1,$2,$3,$4,$5,$6,$7)",
    [
      a.tenant_id,
      key,
      p.supplier_id,
      p.warehouse_id,
      reference,
      p.expected_date,
      total,
    ],
  );
  for (const l of lines)
    await sql.query(
      "INSERT INTO purchase_lines(tenant_id,id,purchase_order_id,product_id,quantity,unit_cost_cents) VALUES($1,$2,$3,$4,$5,$6)",
      [a.tenant_id, id(), key, l.product_id, l.quantity, l.unit_cost_cents],
    );
  await audit(sql, a, "created", "purchase_orders", key, {
    reference,
    total_cents: total,
  });
  return { id: key, reference };
}
export async function receive(
  db: Database,
  a: Actor,
  key: string,
  version: number,
) {
  allow(a, ["owner", "admin", "warehouse", "purchasing"]);
  return scoped(db, a.tenant_id, async (s) => {
    const po = await row(s, a, "purchase_orders", key, true);
    insist(
      po.version === version && po.status === "ordered",
      409,
      "Purchase order changed or has already been received.",
    );
    const lines = (
      await s.query(
        "SELECT * FROM purchase_lines WHERE tenant_id=$1 AND purchase_order_id=$2",
        [a.tenant_id, key],
      )
    ).rows;
    for (const l of lines)
      await s.query(
        "INSERT INTO inventory(tenant_id,product_id,warehouse_id,on_hand) VALUES($1,$2,$3,$4) ON CONFLICT(tenant_id,product_id,warehouse_id) DO UPDATE SET on_hand=inventory.on_hand+EXCLUDED.on_hand,version=inventory.version+1",
        [a.tenant_id, l.product_id, po.warehouse_id, l.quantity],
      );
    await s.query(
      "UPDATE purchase_orders SET status='received',version=version+1 WHERE tenant_id=$1 AND id=$2",
      [a.tenant_id, key],
    );
    await audit(s, a, "received", "purchase_orders", key, {
      lines: lines.length,
    });
    return { ok: true };
  });
}
export async function allocate(
  db: Database,
  a: Actor,
  key: string,
  version: number,
) {
  allow(a, ["owner", "admin", "warehouse"]);
  return scoped(db, a.tenant_id, async (s) => {
    const order = await row(s, a, "orders", key, true);
    insist(
      order.version === version && order.status === "confirmed",
      409,
      "Order changed or is not ready for allocation.",
    );
    const lines = (
      await s.query(
        "SELECT * FROM order_lines WHERE tenant_id=$1 AND order_id=$2 ORDER BY product_id",
        [a.tenant_id, key],
      )
    ).rows;
    for (const l of lines) {
      const inv = (
        await s.query(
          "UPDATE inventory SET reserved=reserved+$4,version=version+1 WHERE tenant_id=$1 AND product_id=$2 AND warehouse_id=$3 AND on_hand-reserved >= $4 RETURNING product_id",
          [a.tenant_id, l.product_id, order.warehouse_id, l.quantity],
        )
      ).rows[0];
      insist(inv, 409, "Insufficient available stock. Nothing was allocated.");
    }
    await s.query(
      "UPDATE orders SET status='allocated',version=version+1 WHERE tenant_id=$1 AND id=$2",
      [a.tenant_id, key],
    );
    await audit(s, a, "allocated", "orders", key);
    return { ok: true };
  });
}
export function carrierRates(weightKg: number) {
  return [
    {
      carrier: "Sandbox Ground",
      cost_cents: Math.round(890 + weightKg * 72),
      transit_days: 4,
    },
    {
      carrier: "Sandbox Express",
      cost_cents: Math.round(1990 + weightKg * 130),
      transit_days: 2,
    },
    {
      carrier: "Sandbox Freight",
      cost_cents: Math.round(4200 + weightKg * 40),
      transit_days: 5,
    },
  ].map((r) => ({
    ...r,
    simulated: true,
    currency: "USD",
    basis: "Illustrative sandbox formula, not a carrier quote.",
  }));
}
export async function ship(
  db: Database,
  a: Actor,
  key: string,
  version: number,
  carrier: string,
) {
  allow(a, ["owner", "admin", "logistics", "warehouse"]);
  const rate = carrierRates(10).find((x) => x.carrier === carrier);
  insist(rate, 400, "Select a supported sandbox carrier.");
  return scoped(db, a.tenant_id, async (s) => {
    const order = await row(s, a, "orders", key, true);
    insist(
      order.version === version && order.status === "allocated",
      409,
      "Only an allocated, current order can ship.",
    );
    const lines = (
      await s.query(
        "SELECT * FROM order_lines WHERE tenant_id=$1 AND order_id=$2 ORDER BY product_id",
        [a.tenant_id, key],
      )
    ).rows;
    for (const l of lines) {
      const changed = (
        await s.query(
          "UPDATE inventory SET on_hand=on_hand-$4,reserved=reserved-$4,version=version+1 WHERE tenant_id=$1 AND product_id=$2 AND warehouse_id=$3 AND reserved>=$4 RETURNING product_id",
          [a.tenant_id, l.product_id, order.warehouse_id, l.quantity],
        )
      ).rows[0];
      insist(changed, 409, "Reserved stock changed. Shipment rolled back.");
    }
    const shipment = id();
    await s.query(
      "INSERT INTO shipments(tenant_id,id,order_id,carrier,tracking_number,estimated_date,cost_cents,simulated) VALUES($1,$2,$3,$4,$5,$6,$7,true)",
      [
        a.tenant_id,
        shipment,
        key,
        carrier,
        "SIM-" + shipment.slice(0, 12),
        dateAfter(rate.transit_days),
        rate.cost_cents,
      ],
    );
    await s.query(
      "UPDATE orders SET status='shipped',version=version+1 WHERE tenant_id=$1 AND id=$2",
      [a.tenant_id, key],
    );
    await s.query(
      "INSERT INTO invoices(tenant_id,id,order_id,reference,amount_cents,due_date) VALUES($1,$2,$3,$4,$5,$6)",
      [
        a.tenant_id,
        id(),
        key,
        "INV-" + shipment.slice(0, 8).toUpperCase(),
        order.total_cents,
        dateAfter(30),
      ],
    );
    await audit(s, a, "shipped", "orders", key, {
      shipment_id: shipment,
      simulated: true,
    });
    return { id: shipment, simulated: true };
  });
}
export async function shipmentEvent(
  db: Database,
  a: Actor,
  key: string,
  input: unknown,
) {
  allow(a, ["owner", "admin", "logistics"]);
  const p = z
    .object({
      version: z.number().int().positive(),
      status: z.enum(["delayed", "delivered"]),
      estimated_date: z.iso.date().optional(),
      proof_of_delivery: z.string().max(1000).optional(),
    })
    .strict()
    .parse(input);
  return scoped(db, a.tenant_id, async (s) => {
    const shipment = await row(s, a, "shipments", key, true);
    insist(
      shipment.simulated,
      403,
      "Real shipment updates require a verified provider webhook.",
    );
    insist(
      shipment.version === p.version && shipment.status !== "delivered",
      409,
      "Shipment changed or was already delivered.",
    );
    if (p.status === "delivered")
      insist(
        p.proof_of_delivery && p.proof_of_delivery.length >= 5,
        400,
        "Record sandbox proof of delivery.",
      );
    await s.query(
      "UPDATE shipments SET status=$3,estimated_date=COALESCE($4,estimated_date),proof_of_delivery=$5,version=version+1 WHERE tenant_id=$1 AND id=$2",
      [
        a.tenant_id,
        key,
        p.status,
        p.estimated_date || null,
        p.proof_of_delivery || null,
      ],
    );
    if (p.status === "delivered")
      await s.query(
        "UPDATE orders SET status='delivered',version=version+1 WHERE tenant_id=$1 AND id=$2",
        [a.tenant_id, shipment.order_id],
      );
    await audit(s, a, "tracking_updated", "shipments", key, {
      status: p.status,
      simulated: true,
    });
    return { ok: true };
  });
}
export async function payInvoice(
  db: Database,
  a: Actor,
  key: string,
  input: unknown,
) {
  allow(a, ["owner", "admin", "finance"]);
  const p = z
    .object({
      version: z.number().int().positive(),
      amount_cents: z.number().int().positive(),
    })
    .strict()
    .parse(input);
  return scoped(db, a.tenant_id, async (s) => {
    const invoice = await row(s, a, "invoices", key, true);
    insist(
      invoice.version === p.version &&
        invoice.paid_cents + p.amount_cents <= invoice.amount_cents,
      409,
      "Payment exceeds balance or invoice changed.",
    );
    const paid = invoice.paid_cents + p.amount_cents;
    await s.query(
      "UPDATE invoices SET paid_cents=$3,status=$4,version=version+1 WHERE tenant_id=$1 AND id=$2",
      [a.tenant_id, key, paid, paid === invoice.amount_cents ? "paid" : "open"],
    );
    await audit(s, a, "payment_recorded", "invoices", key, {
      amount_cents: p.amount_cents,
      method: "Manual ledger entry; no money transferred.",
    });
    return { ok: true };
  });
}
export async function addReturn(db: Database, a: Actor, input: unknown) {
  allow(a, ["owner", "admin", "warehouse", "finance"]);
  const p = z
    .object({
      order_id: z.uuid(),
      product_id: z.uuid(),
      quantity: z.number().int().min(1).max(1000),
      reason: z.string().min(5).max(500),
    })
    .strict()
    .parse(input);
  return scoped(db, a.tenant_id, async (s) => {
    const order = await row(s, a, "orders", p.order_id, true);
    insist(
      order.status === "delivered",
      409,
      "Returns require a delivered order.",
    );
    const line = (
      await s.query(
        "SELECT l.*,COALESCE((SELECT sum(r.quantity) FROM returns r WHERE r.tenant_id=l.tenant_id AND r.order_id=l.order_id AND r.product_id=l.product_id),0)::int AS returned FROM order_lines l WHERE tenant_id=$1 AND order_id=$2 AND product_id=$3 FOR UPDATE",
        [a.tenant_id, p.order_id, p.product_id],
      )
    ).rows[0];
    insist(
      line && line.returned + p.quantity <= line.quantity,
      409,
      "Return quantity exceeds delivered quantity.",
    );
    const key = id();
    await s.query(
      "INSERT INTO returns(tenant_id,id,order_id,product_id,quantity,refund_cents,reason) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [
        a.tenant_id,
        key,
        p.order_id,
        p.product_id,
        p.quantity,
        line.unit_price_cents * p.quantity,
        p.reason,
      ],
    );
    await s.query(
      "UPDATE inventory SET on_hand=on_hand+$4,version=version+1 WHERE tenant_id=$1 AND product_id=$2 AND warehouse_id=$3",
      [a.tenant_id, p.product_id, order.warehouse_id, p.quantity],
    );
    await audit(s, a, "received", "returns", key, {
      refund_cents: line.unit_price_cents * p.quantity,
      method: "Credit ledger only; no external refund.",
    });
    return { id: key };
  });
}
export async function addActivity(db: Database, a: Actor, input: unknown) {
  allow(a, ["owner", "admin", "sales"]);
  const p = z
    .object({
      customer_id: z.uuid(),
      kind: z.enum(["call", "email", "meeting", "note"]),
      summary: z.string().min(3).max(2000),
    })
    .strict()
    .parse(input);
  return scoped(db, a.tenant_id, async (s) => {
    await row(s, a, "customers", p.customer_id);
    const key = id();
    await s.query(
      "INSERT INTO activities(tenant_id,id,customer_id,actor_id,kind,summary) VALUES($1,$2,$3,$4,$5,$6)",
      [a.tenant_id, key, p.customer_id, a.user_id, p.kind, p.summary],
    );
    if (p.kind !== "note")
      await s.query(
        "UPDATE opportunities SET last_contact_at=now(),version=version+1 WHERE tenant_id=$1 AND customer_id=$2",
        [a.tenant_id, p.customer_id],
      );
    await audit(s, a, "recorded", "activities", key);
    return { id: key };
  });
}
