import { z } from "zod";
import { createHash } from "node:crypto";
import type { Sql, Database, Row } from "./db.ts";
import { scoped } from "./db.ts";
import {
  id,
  allow,
  insist,
  Failure,
  audit,
  today,
  dateAfter,
  redact,
  consume,
  type Actor,
  permissions,
} from "./core.ts";
import { newPurchase, recordFilter, row } from "./domain.ts";
import { risk, health } from "./legacy/intelligence.ts";
import type { Dataset } from "./legacy/types.ts";
export const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const financialRoles = ["owner", "admin", "executive", "finance", "analyst"];
export async function evidenceData(s: Sql, a: Actor) {
  const names = [
    "customers",
    "opportunities",
    "activities",
    "products",
    "inventory",
    "orders",
    "order_lines",
    "purchase_orders",
    "purchase_lines",
    "shipments",
    "invoices",
    "returns",
    "tasks",
    "campaigns",
    "warehouses",
    "suppliers",
    "employees",
  ];
  const data: Record<string, Row[]> = {};
  for (const name of names) {
    const filter = recordFilter(a, name),
      params = filter.includes("$2") ? [a.tenant_id, a.user_id] : [a.tenant_id];
    data[name] = (
      await s.query(
        `SELECT * FROM ${name} WHERE tenant_id=$1${filter} ORDER BY ${name === "inventory" ? "product_id,warehouse_id" : "id"} LIMIT 5001`,
        params,
      )
    ).rows;
    insist(
      data[name].length <= 5000,
      422,
      "Dataset exceeds the bounded intelligence limit; no partial answer was computed.",
    );
  }
  if (a.role === "sales") {
    const orderIds = new Set(data.orders.map((x) => x.id));
    data.order_lines = data.order_lines.filter((x) => orderIds.has(x.order_id));
    data.invoices = data.invoices.filter((x) => orderIds.has(x.order_id));
    data.returns = data.returns.filter((x) => orderIds.has(x.order_id));
    data.shipments = data.shipments.filter((x) => orderIds.has(x.order_id));
  }
  return data;
}
export function quality(d: Record<string, Row[]>, roleScoped = false) {
  const checks: Row[] = [];
  for (const o of d.orders) {
    const total = d.order_lines
      .filter((l) => l.order_id === o.id)
      .reduce((n, l) => n + l.quantity * l.unit_price_cents, 0);
    checks.push({
      id: `order:${o.id}`,
      label: `${o.reference}: lines reconcile to header`,
      pass: total === o.total_cents,
      source: total,
      published: o.total_cents,
      entity_id: o.id,
    });
  }
  for (const i of roleScoped ? [] : d.inventory) {
    const reserved = d.order_lines
      .filter(
        (l) =>
          l.product_id === i.product_id &&
          d.orders.some(
            (o) =>
              o.id === l.order_id &&
              o.warehouse_id === i.warehouse_id &&
              o.status === "allocated",
          ),
      )
      .reduce((n, l) => n + l.quantity, 0);
    checks.push({
      id: `inventory:${i.product_id}:${i.warehouse_id}`,
      label: "Inventory reservations reconcile to allocated orders",
      pass: reserved === i.reserved,
      source: reserved,
      published: i.reserved,
      entity_id: i.product_id,
    });
  }
  for (const invoice of d.invoices) {
    const order = d.orders.find((o) => o.id === invoice.order_id);
    checks.push({
      id: `invoice:${invoice.id}`,
      label: `${invoice.reference}: invoice reconciles to order`,
      pass: !!order && order.total_cents === invoice.amount_cents,
      source: order?.total_cents,
      published: invoice.amount_cents,
      entity_id: invoice.id,
    });
  }
  return {
    status: checks.some((c) => !c.pass)
      ? "blocked"
      : checks.length
        ? "certified"
        : "empty",
    scope: roleScoped
      ? "Assigned orders only; warehouse-wide reservation controls excluded."
      : "Organization operations",
    passed: checks.filter((c) => c.pass).length,
    total: checks.length,
    checks,
  };
}
export function metrics(d: Record<string, Row[]>) {
  const probabilities: Record<string, number> = {
    qualified: 20,
    discovery: 35,
    proposal: 60,
    negotiation: 80,
  };
  const open = d.opportunities.filter(
    (o) => o.stage !== "won" && o.stage !== "lost",
  );
  const orders = d.orders.filter(
    (o) => !["delivered", "cancelled"].includes(o.status),
  );
  return {
    open_pipeline_cents: open.reduce((n, o) => n + o.amount_cents, 0),
    weighted_pipeline_cents: Math.round(
      open.reduce(
        (n, o) => n + (o.amount_cents * (probabilities[o.stage] || 0)) / 100,
        0,
      ),
    ),
    open_commitments_cents: orders.reduce((n, o) => n + o.total_cents, 0),
    cash_collected_cents: d.invoices.reduce((n, i) => n + i.paid_cents, 0),
    credits_recorded_cents: d.returns.reduce((n, r) => n + r.refund_cents, 0),
    receivables_cents: d.invoices.reduce(
      (n, i) => n + i.amount_cents - i.paid_cents,
      0,
    ),
    inventory_units: d.inventory.reduce((n, i) => n + i.on_hand, 0),
    available_units: d.inventory.reduce(
      (n, i) => n + i.on_hand - i.reserved,
      0,
    ),
    overdue_invoices: d.invoices.filter(
      (i) => i.status !== "paid" && String(i.due_date).slice(0, 10) < today(),
    ).length,
    open_orders: orders.length,
    delayed_shipments: d.shipments.filter((x) => x.status === "delayed").length,
    gross_order_margin_cents: d.order_lines
      .filter((l) =>
        d.orders.some((o) => o.id === l.order_id && o.status !== "cancelled"),
      )
      .reduce(
        (n, l) => n + l.quantity * (l.unit_price_cents - l.unit_cost_cents),
        0,
      ),
  };
}
function legacyDataset(d: Record<string, Row[]>): Dataset {
  return {
    activities: d.activities.map((x) => ({
      id: x.id,
      account_id: x.customer_id,
      occurred_at: new Date(x.created_at).toISOString(),
      kind: x.kind,
    })),
    cases: [],
    tasks: d.tasks.map((x) => ({
      id: x.id,
      account_id: x.customer_id,
      status: x.status === "complete" ? "completed" : "open",
      due_date: String(x.due_date).slice(0, 10),
    })),
    stakeholders: [],
  };
}
export async function overview(sql: Sql, a: Actor) {
  const d = await evidenceData(sql, a),
    m: Row = metrics(d),
    trust = quality(
      {
        ...d,
        invoices: permissions.invoices.includes(a.role) ? d.invoices : [],
      },
      a.role === "sales",
    );
  const legacy = legacyDataset(d);
  const customerHealth = permissions.customers.includes(a.role)
    ? d.customers.map((c) => ({
        id: c.id,
        name: c.name,
        health: health({ id: c.id }, legacy),
        orders: d.orders.filter((o) => o.customer_id === c.id).length,
      }))
    : [];
  const opportunities = permissions.opportunities.includes(a.role)
    ? d.opportunities.map((o) => ({
        ...o,
        risk: risk(
          {
            id: o.id,
            account_id: o.customer_id,
            stage_id: o.stage,
            stage_entered_at: new Date(o.created_at).toISOString(),
            next_action: o.next_action,
            close_date: String(o.close_date).slice(0, 10),
            close_date_changes: 0,
          },
          legacy,
        ),
      }))
    : [];
  const allRecs = (
    await sql.query(
      "SELECT * FROM recommendations WHERE tenant_id=$1 ORDER BY impact_cents DESC,created_at DESC LIMIT 5001",
      [a.tenant_id],
    )
  ).rows;
  insist(
    allRecs.length <= 5000,
    422,
    "Recommendation history exceeds the bounded intelligence limit. No partial exposure was computed.",
  );
  const ownOrderIds = new Set(d.orders.map((o) => o.id));
  let recs =
    a.role === "sales"
      ? allRecs.filter((r) =>
          r.evidence?.some(
            (e: Row) => e.type === "orders" && ownOrderIds.has(e.id),
          ),
        )
      : allRecs;
  if (a.role === "sales")
    recs = recs.map((r) => {
      const evidence = (r.evidence as Row[]).filter(
        (e) => e.type === "orders" && ownOrderIds.has(e.id),
      );
      const ids = new Set(evidence.map((e) => e.id));
      return {
        ...r,
        title: "Review an assigned customer commitment",
        explanation:
          "Assigned customer orders have a stock or delivery exception. Organization-wide purchasing details are restricted.",
        impact_cents: d.orders
          .filter((o) => ids.has(o.id))
          .reduce((n, o) => n + o.total_cents, 0),
        evidence,
        action: { kind: r.action.kind, requires_approval: true },
      };
    });
  const exposed = new Set<string>();
  for (const r of recs.filter((r) => r.condition_active !== false))
    for (const e of r.evidence as Row[])
      if (e.type === "orders") exposed.add(e.id);
  m.risk_exposure_cents = d.orders
    .filter((o) => exposed.has(o.id))
    .reduce((n, o) => n + o.total_cents, 0);
  const campaigns = d.campaigns.map((c) => {
    const orders = d.orders.filter((o) => o.campaign_id === c.id),
      invoices = d.invoices.filter((i) =>
        orders.some((o) => o.id === i.order_id),
      );
    return {
      ...c,
      opportunities: d.opportunities.filter((o) => o.campaign_id === c.id)
        .length,
      ordered_cents: orders
        .filter((o) => o.status !== "cancelled")
        .reduce((n, o) => n + o.total_cents, 0),
      cash_collected_cents: invoices.reduce((n, i) => n + i.paid_cents, 0),
      credits_cents: d.returns
        .filter((r) => orders.some((o) => o.id === r.order_id))
        .reduce((n, r) => n + r.refund_cents, 0),
    };
  });
  if (!financialRoles.includes(a.role)) {
    for (const key of [
      "cash_collected_cents",
      "receivables_cents",
      "credits_recorded_cents",
      "gross_order_margin_cents",
      "overdue_invoices",
    ])
      delete m[key];
    for (const c of campaigns) {
      delete (c as Row).cash_collected_cents;
      delete (c as Row).credits_cents;
    }
  }
  if (!permissions.opportunities.includes(a.role)) {
    delete m.open_pipeline_cents;
    delete m.weighted_pipeline_cents;
  }
  const workload = d.employees.map((e) => ({
    ...e,
    assigned_hours: d.tasks
      .filter((t) => t.employee_id === e.id && t.status !== "complete")
      .reduce((n, t) => n + t.estimated_hours, 0),
  }));
  const timeline = (
    await sql.query(
      "SELECT * FROM events WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 12",
      [a.tenant_id],
    )
  ).rows;
  const observed = (
    await sql.query("SELECT * FROM source_observations WHERE tenant_id=$1", [
      a.tenant_id,
    ])
  ).rows;
  const source_freshness = Object.entries(d)
    .filter(
      ([name, records]) =>
        records.length &&
        (permissions[name]?.includes(a.role) ||
          name === "order_lines" ||
          (name === "purchase_lines" &&
            permissions.purchase_orders.includes(a.role))),
    )
    .map(([name]) => {
      const source = observed.find((o) => o.dataset === name);
      return {
        dataset: name,
        observed_at: source?.observed_at || null,
        source: source?.source || "unobserved",
        status: !source
          ? "unobserved"
          : Date.now() - new Date(source.observed_at).getTime() > 48 * 3600000
            ? "stale"
            : "current",
      };
    });
  const stale = source_freshness.some((source) => source.status !== "current");
  const pending = (
    await sql.query(
      "SELECT count(*)::int AS n FROM events WHERE tenant_id=$1 AND processed_at IS NULL AND split_part(kind,'.',1) IN ('orders','inventory','purchase_orders','shipments','products','suppliers','returns')",
      [a.tenant_id],
    )
  ).rows[0].n;
  if (pending > 0) m.risk_exposure_cents = null;
  return {
    metrics: m,
    trust,
    stale,
    source_freshness,
    pending_events: pending,
    business_cutoff: today(),
    generated_at: new Date().toISOString(),
    evidence_hash: digest(d),
    customers: customerHealth,
    opportunities,
    recommendations: recs.map((r) => {
      const out = redact(a, r);
      if (
        ![
          "owner",
          "admin",
          "executive",
          "purchasing",
          "finance",
          "analyst",
        ].includes(a.role)
      ) {
        out.action = { kind: r.action.kind, requires_approval: true };
      }
      return out;
    }),
    campaigns: permissions.campaigns.includes(a.role) ? campaigns : [],
    workload: ["owner", "admin", "executive", "analyst"].includes(a.role)
      ? workload
      : [],
    timeline: timeline
      .filter((e) => permissions[e.kind.split(".")[0]]?.includes(a.role))
      .filter(
        (e) =>
          a.role !== "sales" ||
          ![
            "customers",
            "opportunities",
            "orders",
            "activities",
            "tasks",
            "shipments",
          ].includes(e.kind.split(".")[0]) ||
          (d[e.kind.split(".")[0]] || []).some(
            (record) => record.id === e.entity_id,
          ),
      )
      .map((e) => ({
        id: e.id,
        kind: e.kind,
        entity_id: e.entity_id,
        created_at: e.created_at,
      })),
    counts: Object.fromEntries(
      Object.entries(d).map(([k, v]) => [k, v.length]),
    ),
  };
}
export async function evaluate(sql: Sql, a: Actor) {
  allow(a, [
    "owner",
    "admin",
    "executive",
    "purchasing",
    "warehouse",
    "logistics",
  ]);
  const d = await evidenceData(sql, { ...a, role: "owner" });
  insist(
    quality(d).status !== "blocked",
    409,
    "Reconciliation failed. Recommendations are blocked.",
  );
  const candidates: Row[] = [];
  const groups = new Map<string, Row>();
  for (const l of d.order_lines) {
    const order = d.orders.find(
      (o) => o.id === l.order_id && o.status === "confirmed",
    );
    if (!order) continue;
    const key = l.product_id + ":" + order.warehouse_id;
    const group = groups.get(key) || {
      product_id: l.product_id,
      warehouse_id: order.warehouse_id,
      required: 0,
      orders: [],
    };
    group.required += l.quantity;
    if (!group.orders.some((o: Row) => o.id === order.id))
      group.orders.push(order);
    groups.set(key, group);
  }
  for (const [key, g] of groups) {
    const p = d.products.find((p) => p.id === g.product_id)!;
    const inv = d.inventory.find(
      (i) => i.product_id === p.id && i.warehouse_id === g.warehouse_id,
    );
    const available = (inv?.on_hand || 0) - (inv?.reserved || 0);
    const shortage = Math.max(0, g.required - available);
    if (!shortage) continue;
    const inbound = d.purchase_lines.filter(
      (l) =>
        l.product_id === p.id &&
        d.purchase_orders.some(
          (po) =>
            po.id === l.purchase_order_id &&
            po.warehouse_id === g.warehouse_id &&
            po.status === "ordered",
        ),
    );
    const inboundQty = inbound.reduce((n, l) => n + l.quantity, 0);
    const supplier = d.suppliers.find((s) => s.id === p.supplier_id)!;
    const quantity = Math.min(1000, Math.max(0, shortage - inboundQty));
    const evidence = [
      { type: "products", id: p.id, label: p.name, version: p.version },
      {
        type: "inventory",
        id: p.id,
        warehouse_id: g.warehouse_id,
        label: `${available} available; ${g.required} committed; ${inboundQty} inbound`,
        version: inv?.version || 0,
      },
      ...g.orders.map((o: Row) => ({
        type: "orders",
        id: o.id,
        label: o.reference,
        version: o.version,
      })),
      ...inbound.map((l) => ({
        type: "purchase_orders",
        id: l.purchase_order_id,
        label: "Open replenishment",
        quantity: l.quantity,
      })),
    ];
    const action = quantity
      ? {
          kind: "create_purchase_order",
          supplier_id: p.supplier_id,
          warehouse_id: g.warehouse_id,
          expected_date: dateAfter(supplier.lead_days),
          lines: [{ product_id: p.id, quantity }],
          estimated_cost_cents: quantity * p.unit_cost_cents,
        }
      : {
          kind: "create_task",
          title: `Receive or expedite inbound ${p.name}`,
          due_date: today(),
        };
    candidates.push({
      fingerprint: "stock:" + key + ":" + action.kind,
      rule: "inventory_commitment_v1",
      subject_id: p.id,
      title: `${p.name}: ${shortage} units short of commitments`,
      explanation: `${g.orders.length} open order(s) require ${g.required} units; ${available} are physically available and ${inboundQty} are on open purchase orders. ${quantity ? "Review replenishment; supplier lead time is " + supplier.lead_days + " days." : "Inbound purchase orders cover the shortage; confirm receipt before allocation."}`,
      evidence,
      impact_cents: g.orders.reduce(
        (n: number, o: Row) => n + o.total_cents,
        0,
      ),
      action,
    });
  }
  for (const shipment of d.shipments.filter(
    (x) =>
      x.status === "delayed" ||
      (x.status !== "delivered" &&
        String(x.estimated_date).slice(0, 10) < today()),
  )) {
    const order = d.orders.find((o) => o.id === shipment.order_id);
    if (!order) continue;
    candidates.push({
      fingerprint: "delay:" + shipment.id,
      rule: "delivery_commitment_v1",
      subject_id: shipment.id,
      title: `Delivery exception: ${order.reference}`,
      explanation: `${shipment.carrier} reports ${shipment.status}. Expected delivery ${String(shipment.estimated_date).slice(0, 10)}; customer promise ${String(order.promised_date).slice(0, 10)}. Amount is order value exposed, not predicted loss.`,
      evidence: [
        {
          type: "shipments",
          id: shipment.id,
          label: shipment.tracking_number,
          version: shipment.version,
          simulated: shipment.simulated,
        },
        {
          type: "orders",
          id: order.id,
          label: order.reference,
          version: order.version,
        },
      ],
      impact_cents: order.total_cents,
      action: {
        kind: "create_task",
        title: `Review delivery exception for ${order.reference}`,
        due_date: today(),
      },
    });
  }
  const active: string[] = [];
  await sql.query(
    "UPDATE recommendations SET condition_active=false WHERE tenant_id=$1",
    [a.tenant_id],
  );
  for (const c of candidates) {
    const sourceVersion = digest({ evidence: c.evidence, action: c.action });
    let current = (
      await sql.query(
        "SELECT * FROM recommendations WHERE tenant_id=$1 AND fingerprint=$2 FOR UPDATE",
        [a.tenant_id, c.fingerprint],
      )
    ).rows[0];
    if (current?.status === "executed") {
      if (current.action.source_version === sourceVersion) {
        active.push(current.fingerprint);
        await sql.query(
          "UPDATE recommendations SET condition_active=true WHERE tenant_id=$1 AND id=$2",
          [a.tenant_id, current.id],
        );
        continue;
      }
      c.fingerprint += ":" + sourceVersion.slice(0, 12);
      current = (
        await sql.query(
          "SELECT * FROM recommendations WHERE tenant_id=$1 AND fingerprint=$2 FOR UPDATE",
          [a.tenant_id, c.fingerprint],
        )
      ).rows[0];
    }
    active.push(c.fingerprint);
    if (current)
      await sql.query(
        "UPDATE recommendations SET condition_active=true WHERE tenant_id=$1 AND id=$2",
        [a.tenant_id, current.id],
      );
    if (!current) {
      const key = id();
      await sql.query(
        "INSERT INTO recommendations(tenant_id,id,fingerprint,rule,subject_id,title,explanation,evidence,impact_cents,action) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        [
          a.tenant_id,
          key,
          c.fingerprint,
          c.rule,
          c.subject_id,
          c.title,
          c.explanation,
          JSON.stringify(c.evidence),
          c.impact_cents,
          JSON.stringify({ ...c.action, source_version: sourceVersion }),
        ],
      );
      await sql.query(
        "INSERT INTO notifications(tenant_id,id,title,body) VALUES($1,$2,$3,$4)",
        [a.tenant_id, id(), c.title, c.explanation],
      );
    } else if (
      current.action.source_version !== sourceVersion ||
      current.status === "resolved" ||
      current.explanation !== c.explanation
    ) {
      await sql.query(
        "UPDATE recommendations SET title=$3,explanation=$4,evidence=$5,impact_cents=$6,action=$7,status='open',requested_by=NULL,approved_by=NULL,executed_at=NULL,version=version+1,updated_at=now() WHERE tenant_id=$1 AND id=$2",
        [
          a.tenant_id,
          current.id,
          c.title,
          c.explanation,
          JSON.stringify(c.evidence),
          c.impact_cents,
          JSON.stringify({ ...c.action, source_version: sourceVersion }),
        ],
      );
    }
  }
  const prior = (
    await sql.query(
      "SELECT * FROM recommendations WHERE tenant_id=$1 AND status IN ('open','requested','approved')",
      [a.tenant_id],
    )
  ).rows;
  for (const rec of prior)
    if (!active.includes(rec.fingerprint))
      await sql.query(
        "UPDATE recommendations SET status='resolved',version=version+1,updated_at=now() WHERE tenant_id=$1 AND id=$2",
        [a.tenant_id, rec.id],
      );
  await sql.query(
    "UPDATE events SET processed_at=now() WHERE tenant_id=$1 AND processed_at IS NULL",
    [a.tenant_id],
  );
  await audit(sql, a, "evaluated", "intelligence", a.tenant_id, {
    rules: 2,
    candidates: candidates.length,
  });
  return { evaluated: candidates.length };
}
export async function recommendationAction(
  db: Database,
  a: Actor,
  key: string,
  input: unknown,
) {
  const p = z
    .object({
      action: z.enum(["request", "approve", "dismiss", "execute"]),
      version: z.number().int().positive(),
    })
    .strict()
    .parse(input);
  allow(
    a,
    p.action === "approve"
      ? ["owner", "admin", "executive"]
      : ["owner", "admin", "executive", "purchasing", "warehouse", "logistics"],
  );
  return scoped(db, a.tenant_id, async (sql) => {
    await evaluate(sql, a);
    const rec = await row(sql, a, "recommendations", key, true);
    insist(
      rec.version === p.version,
      409,
      "Evidence or recommendation changed. Refresh and review again.",
    );
    let status = "";
    if (p.action === "request") {
      insist(rec.status === "open", 409, "Recommendation is not open.");
      status = "requested";
      await sql.query(
        "UPDATE recommendations SET requested_by=$3 WHERE tenant_id=$1 AND id=$2",
        [a.tenant_id, key, a.user_id],
      );
    }
    if (p.action === "approve") {
      insist(rec.status === "requested", 409, "Request review first.");
      insist(
        rec.requested_by !== a.user_id,
        403,
        "An independent colleague must approve this action.",
      );
      status = "approved";
      await sql.query(
        "UPDATE recommendations SET approved_by=$3 WHERE tenant_id=$1 AND id=$2",
        [a.tenant_id, key, a.user_id],
      );
    }
    if (p.action === "dismiss") {
      insist(
        ["open", "requested"].includes(rec.status),
        409,
        "This action can no longer be dismissed.",
      );
      status = "dismissed";
    }
    if (p.action === "execute") {
      insist(
        rec.status === "approved" &&
          rec.approved_by &&
          rec.approved_by !== rec.requested_by,
        403,
        "Independent approval is required.",
      );
      const action = rec.action;
      if (action.kind === "create_purchase_order") {
        allow(a, ["owner", "admin", "purchasing"]);
        await newPurchase(sql, a, {
          supplier_id: action.supplier_id,
          warehouse_id: action.warehouse_id,
          expected_date: action.expected_date,
          lines: action.lines,
        });
      } else if (action.kind === "create_task") {
        await sql.query(
          "INSERT INTO tasks(tenant_id,id,title,due_date) VALUES($1,$2,$3,$4)",
          [a.tenant_id, id(), action.title, action.due_date],
        );
      } else throw new Failure(400, "Unsupported approved action.");
      status = "executed";
      await sql.query(
        "UPDATE recommendations SET executed_at=now() WHERE tenant_id=$1 AND id=$2",
        [a.tenant_id, key],
      );
    }
    await sql.query(
      "UPDATE recommendations SET status=$3,version=version+1,updated_at=now() WHERE tenant_id=$1 AND id=$2",
      [a.tenant_id, key, status],
    );
    await audit(sql, a, p.action, "recommendations", key, {
      source_version: rec.action.source_version,
    });
    return { status };
  });
}
export async function answer(sql: Sql, a: Actor, input: unknown) {
  const p = z
    .object({ question: z.string().trim().min(3).max(500) })
    .strict()
    .parse(input);
  const view = await overview(sql, a);
  const q = p.question.toLowerCase();
  const data = await evidenceData(sql, a);
  const evidence = (type: string, ids?: string[]) => ({
    type,
    ids:
      ids ||
      (data[type] || []).map(
        (record) => record.id || `${record.product_id}:${record.warehouse_id}`,
      ),
    scope: "current organization and server-enforced role",
    evidence_hash: view.evidence_hash,
  });
  let metric: string | undefined,
    description = "";
  if (/pipeline|forecast/.test(q)) {
    allow(a, ["owner", "admin", "executive", "sales", "analyst"]);
    metric = "weighted_pipeline_cents";
    description =
      "Weighted open pipeline uses fixed stage weights 20/35/60/80%; this is a heuristic, not a trained probability or booked revenue.";
  } else if (/cash|collected|paid/.test(q)) {
    allow(a, financialRoles);
    metric = "cash_collected_cents";
    description =
      "Cash recorded on invoice payment entries. Manual entries do not transfer money; credits are reported separately.";
  } else if (/receivable|overdue|outstanding invoice/.test(q)) {
    allow(a, financialRoles);
    metric = "receivables_cents";
    description =
      "Invoiced amount less recorded payments, before separately recorded return credits.";
  } else if (/margin|profit/.test(q)) {
    allow(a, financialRoles);
    metric = "gross_order_margin_cents";
    description =
      "Noncancelled order-line quantity × (snapshotted unit selling price − cost). Excludes overhead, shipping, taxes and return credits; not net profit.";
  } else if (/risk|delay|exception|short|commitment/.test(q)) {
    metric = "risk_exposure_cents";
    description =
      "Value of unique orders linked to active stock or delivery exceptions. Overlapping exceptions count each order once. Exposure is not predicted loss.";
  } else if (/inventory|stock|available unit/.test(q)) {
    metric = "available_units";
    description =
      "On-hand units less reserved units across recorded warehouses; different products are counted as units, not interchangeable demand.";
  }
  const approvedQuestions =
    /^(what (is (at risk|weighted pipeline|the weighted pipeline|gross order margin|available stock|available inventory)|cash was collected|stock is available|are (receivables|the receivables|delivery exceptions))|show (weighted pipeline|available stock|receivables|commitment risk))\??$/;
  if (!metric || !approvedQuestions.test(q))
    return {
      status: "withheld",
      text: "This question is outside the approved metric catalog. Try: What is at risk? What is weighted pipeline? What cash was collected? What stock is available?",
      provider: "deterministic",
      evidence: [],
    };
  const requiredSources =
    metric === "weighted_pipeline_cents"
      ? ["opportunities"]
      : metric === "available_units"
        ? ["inventory"]
        : ["cash_collected_cents", "receivables_cents"].includes(metric)
          ? ["invoices"]
          : metric === "gross_order_margin_cents"
            ? ["orders", "order_lines"]
            : [
                "orders",
                "order_lines",
                "inventory",
                ...(data.shipments.length ? ["shipments"] : []),
              ];
  const staleSources = view.source_freshness.filter(
    (source) =>
      requiredSources.includes(source.dataset) && source.status !== "current",
  );
  if (metric === "risk_exposure_cents" && view.pending_events > 0)
    return {
      status: "withheld",
      text: "Operational records changed after the latest exception evaluation. Evaluate the commitment rules before using exposure.",
      provider: "deterministic",
      evidence: [],
    };
  if (
    view.trust.status === "blocked" ||
    staleSources.length > 0 ||
    requiredSources.some((name) => !data[name]?.length) ||
    !Object.values(view.counts).some(Boolean)
  )
    return {
      status: "withheld",
      text:
        staleSources.length > 0
          ? "Evidence is older than the 48-hour freshness policy. Synchronize source data before answering."
          : "No certified, reconciled operational evidence is available for this answer.",
      provider: "deterministic",
      evidence: [],
      trust: view.trust.status,
    };
  const value = view.metrics[metric];
  await audit(sql, a, "answered", "intelligence", metric, {
    question: p.question,
    evidence_hash: view.evidence_hash,
  });
  return {
    status: "answered",
    metric,
    value,
    currency: metric.endsWith("_cents") ? "USD" : null,
    text: description,
    provider: "deterministic",
    uncertainty:
      "Based only on recorded data at the displayed cutoff. Missing external records cannot be inferred.",
    evidence: (metric === "weighted_pipeline_cents"
      ? ["opportunities"]
      : metric === "available_units"
        ? ["inventory"]
        : ["cash_collected_cents", "receivables_cents"].includes(metric)
          ? ["invoices"]
          : metric === "gross_order_margin_cents"
            ? ["orders", "order_lines"]
            : ["orders", "inventory", "shipments"]
    ).map((type) => evidence(type)),
    generated_at: view.generated_at,
    business_cutoff: view.business_cutoff,
  };
}
