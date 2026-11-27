import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { database, migrate, scoped, type Database } from "../server/db.ts";
import { createApp } from "../server/app.ts";
import {
  id,
  token,
  hash,
  dateAfter,
  passwordHash,
  passwordMatches,
  type Actor,
} from "../server/core.ts";
import { newSession } from "../server/auth.ts";
import { seed } from "../server/seed.ts";
import Stripe from "stripe";
import { checkout, billingWebhook } from "../server/billing.ts";
import { routeQuestion } from "../server/ai-provider.ts";
import {
  overview,
  quality,
  evidenceData,
  evaluate,
  metrics,
} from "../server/intelligence.ts";
process.env.DATA_DIR = ":memory:";
process.env.NODE_ENV = "test";
process.env.APP_ORIGIN = "http://127.0.0.1:4311";
let db: Database, server: Server, base: string;
type Client = { actor: Actor; cookie: string; csrf: string };
let owner: Client,
  other: Client,
  sales: Client,
  warehouse: Client,
  approver: Client;
async function client(role = "owner", tenant?: string): Promise<Client> {
  const actor: Actor = {
    user_id: id(),
    tenant_id: tenant || id(),
    role,
    name: "Test " + role,
    email: token().slice(0, 12) + "@example.invalid",
    demo: false,
    csrf_token: "",
    platform_admin: false,
    department: "Operations",
  };
  let session: { token: string; csrf_token: string };
  await db.run(async (s) => {
    await s.query(
      "INSERT INTO users(id,email,name,verified) VALUES($1,$2,$3,true)",
      [actor.user_id, actor.email, actor.name],
    );
    if (!tenant) {
      await s.query("INSERT INTO organizations(id,name) VALUES($1,$2)", [
        actor.tenant_id,
        "Test organization",
      ]);
      await s.query("INSERT INTO subscriptions(tenant_id) VALUES($1)", [
        actor.tenant_id,
      ]);
    }
    await s.query(
      "INSERT INTO memberships(tenant_id,user_id,role) VALUES($1,$2,$3)",
      [actor.tenant_id, actor.user_id, role],
    );
    session = await newSession(s, actor.user_id, actor.tenant_id);
  });
  actor.csrf_token = session!.csrf_token;
  return {
    actor,
    cookie: "dx_session=" + session!.token,
    csrf: session!.csrf_token,
  };
}
async function call(
  c: Client | null,
  url: string,
  method = "GET",
  body?: unknown,
  headers: Record<string, string> = {},
) {
  const r = await fetch(base + url, {
    method,
    headers: {
      "Content-Type": "application/json",
      Origin: process.env.APP_ORIGIN!,
      ...(c ? { Cookie: c.cookie, "X-CSRF-Token": c.csrf } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, body: await r.json(), headers: r.headers };
}
before(async () => {
  db = await database();
  await migrate(db);
  await migrate(db);
  server = createApp(db).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", () => r()));
  base = "http://127.0.0.1:" + (server.address() as any).port;
  owner = await client();
  other = await client();
  sales = await client("sales", owner.actor.tenant_id);
  warehouse = await client("warehouse", owner.actor.tenant_id);
  approver = await client("executive", owner.actor.tenant_id);
  await scoped(db, owner.actor.tenant_id, (s) => seed(s, owner.actor));
});
after(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  await db.close();
});
test("weighted pipeline rounds the aggregate once and excludes closed deals", () => {
  const d = {
    opportunities: [
      { stage: "qualified", amount_cents: 99 },
      { stage: "discovery", amount_cents: 101 },
      { stage: "won", amount_cents: 900000 },
    ],
    orders: [],
    invoices: [],
    returns: [],
    inventory: [],
    shipments: [],
    order_lines: [],
  };
  const m = metrics(d);
  assert.equal(m.open_pipeline_cents, 200);
  assert.equal(m.weighted_pipeline_cents, 55);
  assert.equal(m.cash_collected_cents, 0);
});
test("missing required datasets never become a zero-valued grounded answer", async () => {
  const clean = await client();
  await call(clean, "/api/resources/customers", "POST", {
    name: "Only a customer",
    email: "empty-source@example.invalid",
  });
  const answer = await call(clean, "/api/intelligence/ask", "POST", {
    question: "What stock is available?",
  });
  assert.equal(answer.body.status, "withheld");
  assert.deepEqual(answer.body.evidence, []);
});
test("demo personas are isolated simulations and unavailable to real organizations", async () => {
  assert.equal(
    (await call(owner, "/api/demo/persona", "POST", { role: "owner" })).status,
    404,
  );
  const demo = await call(null, "/api/auth/demo", "POST", { role: "owner" });
  assert.equal(demo.status, 201);
  let cookie = demo.headers.get("set-cookie")!.split(";")[0];
  let state = await fetch(base + "/api/me", {
    headers: { Cookie: cookie },
  }).then((r) => r.json());
  let session: Client = {
    actor: state.actor,
    cookie,
    csrf: state.actor.csrf_token,
  };
  const tenant = state.actor.tenant_id;
  const switched = await call(session, "/api/demo/persona", "POST", {
    role: "sales",
  });
  assert.equal(switched.status, 200);
  cookie = switched.headers.get("set-cookie")!.split(";")[0];
  state = await fetch(base + "/api/me", { headers: { Cookie: cookie } }).then(
    (r) => r.json(),
  );
  session = { actor: state.actor, cookie, csrf: state.actor.csrf_token };
  assert.equal(state.actor.tenant_id, tenant);
  assert.equal(state.actor.role, "sales");
  assert.equal(state.actor.demo, true);
  assert.equal((await call(session, "/api/resources/customers")).body.total, 4);
  assert.equal((await call(session, "/api/resources/invoices")).status, 403);
});
test("successful reset invalidates all other outstanding reset links", async () => {
  const c = await client();
  const email = c.actor.email.toLowerCase();
  await db.run(async (s) => {
    await s.query("UPDATE users SET email=$2 WHERE id=$1", [
      c.actor.user_id,
      email,
    ]);
  });
  await call(null, "/api/auth/reset", "POST", { email });
  await call(null, "/api/auth/reset", "POST", { email });
  const mails = (await call(null, "/api/dev/mail")).body.data.filter(
    (m: any) => m.recipient === email && m.subject === "Datrixon reset",
  );
  assert.equal(mails.length, 2);
  const tokens = mails.map((m: any) =>
    new URL(m.body.match(/https?:\/\/\S+/)[0]).searchParams.get("reset"),
  );
  assert.equal(
    (
      await call(null, "/api/auth/token", "POST", {
        purpose: "reset",
        token: tokens[0],
        password: "Safe recovered password 123",
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await call(null, "/api/auth/token", "POST", {
        purpose: "reset",
        token: tokens[1],
        password: "Stolen old-link password 123",
      })
    ).status,
    400,
  );
});
test("support resolution requires an explicitly provisioned platform operator", async () => {
  const ticket = await call(owner, "/api/resources/support_tickets", "POST", {
    subject: "Evaluation assistance",
    message: "Please help review this synthetic test organization.",
  });
  assert.equal(ticket.status, 201);
  await db.run(async (s) => {
    await s.query("UPDATE users SET platform_admin=true WHERE id=$1", [
      approver.actor.user_id,
    ]);
  });
  const support = await call(approver, "/api/admin/support");
  assert.equal(support.status, 200);
  assert.ok(support.body.data.some((t: any) => t.id === ticket.body.id));
  const target =
    "/api/admin/support/" +
    owner.actor.tenant_id +
    "/" +
    ticket.body.id +
    "/resolve";
  assert.equal((await call(owner, target, "POST", {})).status, 403);
  assert.equal((await call(approver, target, "POST", {})).status, 200);
  assert.equal((await call(approver, "/api/admin/health")).status, 200);
  await db.run(async (s) => {
    await s.query("UPDATE users SET platform_admin=false WHERE id=$1", [
      approver.actor.user_id,
    ]);
  });
});
test("published API inventory describes the executable health and order routes", async () => {
  const spec = await call(null, "/api/openapi");
  assert.equal(spec.status, 200);
  assert.equal(spec.body.openapi, "3.1.0");
  assert.ok(spec.body.paths["/api/health"].get);
  assert.ok(
    spec.body.paths["/api/orders"].post.parameters.some(
      (p: any) => p.name === "Idempotency-Key" && p.required,
    ),
  );
  const h = await call(null, "/api/health");
  assert.equal(h.body.status, "ok");
  assert.equal(typeof h.body.version, "string");
});

test("fresh migrations are repeatable and have checksums", async () => {
  const r = await db.run((s) => s.query("SELECT * FROM migrations"));
  assert.equal(r.rows.length, 6);
  assert.ok(r.rows.every((x) => x.checksum.length === 64));
});
test("scrypt password hashes are salted and verify correctly", async () => {
  const p = "long secret test password";
  const a = await passwordHash(p),
    b = await passwordHash(p);
  assert.notEqual(a, b);
  assert.equal(await passwordMatches(p, a), true);
  assert.equal(await passwordMatches("incorrect password", a), false);
});
test("health endpoint and unauthenticated boundary", async () => {
  assert.equal((await call(null, "/api/health")).status, 200);
  assert.equal((await call(null, "/api/overview")).status, 401);
});
test("origin and CSRF checks reject mutations", async () => {
  assert.equal(
    (
      await call(
        owner,
        "/api/intelligence/evaluate",
        "POST",
        {},
        { Origin: "https://evil.example" },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        owner,
        "/api/intelligence/evaluate",
        "POST",
        {},
        { "X-CSRF-Token": "wrong" },
      )
    ).status,
    403,
  );
});
test("tenant datasets and guessed IDs cannot cross organizations", async () => {
  const a = await call(owner, "/api/resources/customers");
  assert.equal(a.body.total, 12);
  const b = await call(other, "/api/resources/customers");
  assert.equal(b.body.total, 0);
  const guessed = await call(
    other,
    "/api/resources/customers/" + a.body.data[0].id,
  );
  assert.equal(guessed.status, 404);
});
test("RLS policies deny cross-tenant reads to a restricted DB role", async () => {
  await db.run(async (s) => {
    await s.query("CREATE ROLE isolation_probe NOLOGIN");
    await s.query("GRANT SELECT ON customers TO isolation_probe");
    await s.query("SELECT set_config('datrixon.tenant',$1,true)", [
      other.actor.tenant_id,
    ]);
    await s.query("SET LOCAL ROLE isolation_probe");
    const r = await s.query("SELECT * FROM customers");
    assert.equal(r.rows.length, 0);
  });
});
test("composite foreign keys reject cross-tenant relationships", async () => {
  const customer = (await call(owner, "/api/resources/customers")).body.data[0];
  const r = await call(other, "/api/resources/opportunities", "POST", {
    customer_id: customer.id,
    name: "Invalid cross-tenant deal",
    amount_cents: 100,
    close_date: dateAfter(7),
  });
  assert.equal(r.status, 404);
});
test("roles enforce module boundaries and field redaction", async () => {
  assert.equal((await call(warehouse, "/api/resources/invoices")).status, 403);
  const products = await call(warehouse, "/api/resources/products");
  assert.ok(!("unit_cost_cents" in products.body.data[0]));
  const view = (await call(warehouse, "/api/overview")).body;
  assert.deepEqual(view.customers, []);
  assert.deepEqual(view.opportunities, []);
  assert.ok(!("cash_collected_cents" in view.metrics));
});
test("sales sees only assigned customers and cannot create stock", async () => {
  assert.equal((await call(sales, "/api/resources/customers")).body.total, 0);
  assert.equal(
    (
      await call(sales, "/api/resources/warehouses", "POST", {
        name: "Forbidden warehouse",
        location: "Nowhere",
      })
    ).status,
    403,
  );
});
test("seeded operational data reconciles without invented revenue", async () => {
  const r = await call(owner, "/api/overview");
  assert.equal(r.status, 200);
  assert.equal(r.body.trust.status, "certified");
  assert.ok(r.body.trust.total >= 30);
  assert.equal(r.body.counts.customers, 12);
  assert.ok(r.body.metrics.cash_collected_cents > 0);
  assert.ok(r.body.recommendations.length >= 3);
});
test("unsupported and financially unauthorized questions fail closed", async () => {
  const unknown = await call(owner, "/api/intelligence/ask", "POST", {
    question: "Make up next year stock price",
  });
  assert.equal(unknown.body.status, "withheld");
  const forbidden = await call(warehouse, "/api/intelligence/ask", "POST", {
    question: "What cash was collected?",
  });
  assert.equal(forbidden.status, 403);
  const good = await call(owner, "/api/intelligence/ask", "POST", {
    question: "What is at risk?",
  });
  assert.equal(good.body.status, "answered");
  assert.ok(good.body.evidence[0].evidence_hash.length === 64);
});
test("reconciliation failure blocks business answers", async () => {
  await scoped(db, other.actor.tenant_id, async (s) => {
    await seed(s, other.actor);
    await s.query(
      "UPDATE orders SET total_cents=total_cents+1 WHERE tenant_id=$1",
      [other.actor.tenant_id],
    );
  });
  const r = await call(other, "/api/intelligence/ask", "POST", {
    question: "What is weighted pipeline?",
  });
  assert.equal(r.body.status, "withheld");
});
test("CSV import validates atomically, attributes source and deduplicates replay", async () => {
  const csv =
    "name,email,industry,segment\nNew Customer,new@example.invalid,Manufacturing,Growth";
  const a = await call(owner, "/api/import/customers", "POST", {
    csv,
    source: "authorized-test.csv",
  });
  assert.equal(a.status, 200);
  assert.equal(a.body.records, 1);
  const b = await call(owner, "/api/import/customers", "POST", {
    csv,
    source: "authorized-test.csv",
  });
  assert.equal(b.body.duplicate, true);
  const bad = await call(owner, "/api/import/customers", "POST", {
    csv: "name,email\nValid Name,okay@example.invalid\nBad Name,not-email",
    source: "bad.csv",
  });
  assert.equal(bad.status, 400);
  assert.equal(
    (await call(owner, "/api/resources/customers?q=okay%40example")).body.total,
    0,
  );
});
test("optimistic versions reject stale edits", async () => {
  const opp = (
    await call(owner, "/api/resources/opportunities")
  ).body.data.find((r: any) => r.stage === "qualified");
  assert.ok(opp);
  const a = await call(
    owner,
    "/api/resources/opportunities/" + opp.id,
    "PATCH",
    { version: opp.version, next_action: "Confirm requirements" },
  );
  assert.equal(a.status, 200);
  const b = await call(
    owner,
    "/api/resources/opportunities/" + opp.id,
    "PATCH",
    { version: opp.version, next_action: "Stale edit" },
  );
  assert.equal(b.status, 409);
});
test("allocation is atomic and rejects overselling", async () => {
  const orders = (await call(owner, "/api/resources/orders")).body.data;
  const o = orders.find((x: any) => x.status === "confirmed");
  const before = (await call(owner, "/api/resources/inventory")).body.data;
  const r = await call(warehouse, "/api/orders/" + o.id + "/allocate", "POST", {
    version: o.version,
  });
  if (r.status === 409) {
    const after = (await call(owner, "/api/resources/inventory")).body.data;
    assert.deepEqual(after, before);
  } else assert.equal(r.status, 200);
});
test("independent review rejects self approval and prevents stale execution", async () => {
  let rec = (await call(owner, "/api/overview")).body.recommendations.find(
    (r: any) =>
      r.status === "open" && r.action.kind === "create_purchase_order",
  );
  assert.ok(rec);
  let r = await call(
    owner,
    "/api/recommendations/" + rec.id + "/action",
    "POST",
    { action: "request", version: rec.version },
  );
  assert.equal(r.status, 200);
  rec = (await call(owner, "/api/overview")).body.recommendations.find(
    (r: any) => r.id === rec.id,
  );
  r = await call(owner, "/api/recommendations/" + rec.id + "/action", "POST", {
    action: "approve",
    version: rec.version,
  });
  assert.equal(r.status, 403);
  r = await call(
    approver,
    "/api/recommendations/" + rec.id + "/action",
    "POST",
    { action: "approve", version: rec.version },
  );
  assert.equal(r.status, 200);
  r = await call(owner, "/api/recommendations/" + rec.id + "/action", "POST", {
    action: "execute",
    version: rec.version,
  });
  assert.equal(r.status, 409);
  rec = (await call(owner, "/api/overview")).body.recommendations.find(
    (r: any) => r.id === rec.id,
  );
  r = await call(owner, "/api/recommendations/" + rec.id + "/action", "POST", {
    action: "execute",
    version: rec.version,
  });
  assert.equal(r.status, 200);
});
test("fulfillment, invoice ledger and return form a consistent lifecycle", async () => {
  const c = (await call(owner, "/api/resources/customers")).body.data[0],
    p = (await call(owner, "/api/resources/products")).body.data.find(
      (x: any) => x.sku === "DX-109",
    ),
    w = (await call(owner, "/api/resources/warehouses")).body.data.find(
      (x: any) => x.name.includes("Denver"),
    );
  const key = id(),
    input = {
      customer_id: c.id,
      warehouse_id: w.id,
      promised_date: dateAfter(6),
      lines: [{ product_id: p.id, quantity: 2 }],
    };
  const created = await call(owner, "/api/orders", "POST", input, {
    "Idempotency-Key": key,
  });
  assert.equal(created.status, 201);
  const replay = await call(owner, "/api/orders", "POST", input, {
    "Idempotency-Key": key,
  });
  assert.equal(replay.body.id, created.body.id);
  assert.equal(
    (
      await call(
        owner,
        "/api/orders",
        "POST",
        { ...input, promised_date: dateAfter(10) },
        { "Idempotency-Key": key },
      )
    ).status,
    409,
  );
  let o = (await call(owner, "/api/resources/orders")).body.data.find(
    (r: any) => r.id === created.body.id,
  );
  assert.equal(
    (
      await call(warehouse, "/api/orders/" + o.id + "/allocate", "POST", {
        version: o.version,
      })
    ).status,
    200,
  );
  o = (await call(owner, "/api/resources/orders")).body.data.find(
    (r: any) => r.id === o.id,
  );
  const shipped = await call(
    warehouse,
    "/api/orders/" + o.id + "/ship",
    "POST",
    { version: o.version, carrier: "Sandbox Ground" },
  );
  assert.equal(shipped.status, 200);
  let shipment = (await call(owner, "/api/resources/shipments")).body.data.find(
    (r: any) => r.id === shipped.body.id,
  );
  assert.equal(
    (
      await call(owner, "/api/shipments/" + shipment.id + "/event", "POST", {
        version: shipment.version,
        status: "delivered",
        proof_of_delivery: "Synthetic received by Casey",
      })
    ).status,
    200,
  );
  const invoice = (await call(owner, "/api/resources/invoices")).body.data.find(
    (r: any) => r.order_id === o.id,
  );
  assert.equal(
    (
      await call(owner, "/api/invoices/" + invoice.id + "/payment", "POST", {
        version: invoice.version,
        amount_cents: invoice.amount_cents,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await call(owner, "/api/returns", "POST", {
        order_id: o.id,
        product_id: p.id,
        quantity: 1,
        reason: "Synthetic damaged packaging",
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await call(owner, "/api/returns", "POST", {
        order_id: o.id,
        product_id: p.id,
        quantity: 2,
        reason: "Too many units returned",
      })
    ).status,
    409,
  );
  assert.equal(
    (await call(owner, "/api/overview")).body.trust.status,
    "certified",
  );
});
test("purchase receipt is transactional and cannot be repeated", async () => {
  const po = (
    await call(owner, "/api/resources/purchase_orders")
  ).body.data.find((r: any) => r.status === "ordered");
  assert.ok(po);
  assert.equal(
    (
      await call(warehouse, "/api/purchases/" + po.id + "/receive", "POST", {
        version: po.version,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await call(warehouse, "/api/purchases/" + po.id + "/receive", "POST", {
        version: po.version,
      })
    ).status,
    409,
  );
});
test("platform administrator is never inferred from organization ownership", async () => {
  assert.equal((await call(owner, "/api/admin/organizations")).status, 403);
});
test("credentials never ship to browser and unavailable providers are explicit", async () => {
  const catalog = await call(owner, "/api/integrations");
  assert.equal(
    catalog.body.providers.find((p: any) => p.id === "carrier_simulator")
      .status,
    "simulated",
  );
  assert.equal(
    (await call(owner, "/api/billing/checkout", "POST", { plan: "team" }))
      .status,
    503,
  );
  const c = (await call(owner, "/api/resources/connections")).body.data[0];
  assert.ok(!("encrypted_secret" in c));
});
test("expiry and trial entitlements are server enforced", async () => {
  const expired = await client();
  await db.run(async (s) => {
    await s.query(
      "UPDATE subscriptions SET trial_ends_at=now()-interval '1 day' WHERE tenant_id=$1",
      [expired.actor.tenant_id],
    );
  });
  assert.equal(
    (
      await call(expired, "/api/resources/warehouses", "POST", {
        name: "Expired tenant",
        location: "Denver",
      })
    ).status,
    402,
  );
  await db.run(async (s) => {
    await s.query(
      "UPDATE sessions SET expires_at=now()-interval '1 hour' WHERE token_hash=$1",
      [hash(expired.cookie.split("=")[1])],
    );
  });
  assert.equal((await call(expired, "/api/me")).status, 401);
});
test("registration, email verification, invitation and password reset work without hardcoded accounts", async () => {
  const email = (
      "new-" +
      token().slice(0, 8) +
      "@example.invalid"
    ).toLowerCase(),
    password = "Original safe passphrase 123";
  let r = await call(null, "/api/auth/register", "POST", {
    name: "Real Organization Owner",
    email,
    password,
    organization: "Customer Import Company",
  });
  assert.equal(r.status, 201);
  assert.equal(
    (await call(null, "/api/auth/login", "POST", { email, password })).status,
    403,
  );
  const mail = (await call(null, "/api/dev/mail")).body.data.find(
    (m: any) => m.recipient === email,
  );
  const url = new URL(mail.body.match(/https?:\/\/\S+/)[0]);
  r = await call(null, "/api/auth/token", "POST", {
    token: url.searchParams.get("verify"),
    purpose: "verify",
  });
  assert.equal(r.status, 200);
  assert.ok(r.headers.get("set-cookie")?.includes("HttpOnly"));
  const cookie = r.headers.get("set-cookie")!.split(";")[0];
  const me = await fetch(base + "/api/me", {
    headers: { Cookie: cookie },
  }).then((r) => r.json());
  const current: Client = {
    actor: me.actor,
    cookie,
    csrf: me.actor.csrf_token,
  };
  assert.equal((await call(current, "/api/resources/customers")).body.total, 0);
  assert.equal(
    (
      await call(null, "/api/auth/token", "POST", {
        token: url.searchParams.get("verify"),
        purpose: "verify",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await call(current, "/api/invitations", "POST", {
        email: "colleague-" + email,
        role: "warehouse",
      })
    ).status,
    201,
  );
  await call(null, "/api/auth/reset", "POST", { email });
  const reset = (await call(null, "/api/dev/mail")).body.data.find(
    (m: any) => m.recipient === email && m.subject === "Datrixon reset",
  );
  const resetUrl = new URL(reset.body.match(/https?:\/\/\S+/)[0]);
  assert.equal(
    (
      await call(null, "/api/auth/token", "POST", {
        token: resetUrl.searchParams.get("reset"),
        purpose: "reset",
        password: "Updated safe passphrase 456",
      })
    ).status,
    200,
  );
  assert.equal((await call(current, "/api/me")).status, 401);
  assert.equal(
    (await call(null, "/api/auth/login", "POST", { email, password })).status,
    401,
  );
});

test("dependent sales records, detail APIs and exports share ownership policies", async () => {
  assert.equal((await call(sales, "/api/resources/shipments")).body.total, 0);
  assert.equal((await call(sales, "/api/resources/tasks")).body.total, 0);
  assert.equal(
    (await call(sales, "/api/resources/recommendations")).status,
    403,
  );
  assert.equal((await call(sales, "/api/export/recommendations")).status, 403);
  const shipment = (await call(owner, "/api/resources/shipments")).body.data[0];
  assert.equal(
    (await call(sales, "/api/resources/shipments/" + shipment.id)).status,
    404,
  );
  const task = (await call(owner, "/api/resources/tasks")).body.data[0];
  assert.equal(
    (
      await call(sales, "/api/resources/tasks/" + task.id, "PATCH", {
        version: task.version,
        status: "complete",
      })
    ).status,
    404,
  );
});

test("source freshness cannot be renewed by questions, evaluation or export", async () => {
  const fresh = await client();
  await scoped(db, fresh.actor.tenant_id, async (s) => {
    await seed(s, fresh.actor);
    await s.query(
      "UPDATE source_observations SET observed_at=now()-interval '3 days' WHERE tenant_id=$1",
      [fresh.actor.tenant_id],
    );
  });
  assert.equal(
    (
      await call(fresh, "/api/intelligence/ask", "POST", {
        question: "What is weighted pipeline?",
      })
    ).body.status,
    "withheld",
  );
  assert.equal(
    (await call(fresh, "/api/intelligence/evaluate", "POST", {})).status,
    200,
  );
  await call(fresh, "/api/export/customers");
  const second = await call(fresh, "/api/intelligence/ask", "POST", {
    question: "What stock is available?",
  });
  assert.equal(second.body.status, "withheld");
  const state = (await call(fresh, "/api/overview")).body;
  assert.ok(state.source_freshness.every((r: any) => r.status === "stale"));
});

test("database date normalization supports exact due-date and overdue calculations", async () => {
  const state = (await call(owner, "/api/overview")).body;
  assert.equal(state.metrics.overdue_invoices, 1);
  const invoices = (await call(owner, "/api/resources/invoices")).body.data;
  assert.ok(invoices.every((i: any) => /^\d{4}-\d{2}-\d{2}/.test(i.due_date)));
});

test("expired and canceled organizations can delete only their own confirmed data", async () => {
  const expired = await client();
  await scoped(db, expired.actor.tenant_id, async (s) => {
    await seed(s, expired.actor);
    await s.query(
      "UPDATE subscriptions SET status='canceled',stripe_subscription_id='sub_fixture' WHERE tenant_id=$1",
      [expired.actor.tenant_id],
    );
  });
  assert.equal(
    (
      await call(expired, "/api/organization", "DELETE", {
        confirmation: "wrong",
      })
    ).status,
    400,
  );
  const r = await call(expired, "/api/organization", "DELETE", {
    confirmation: "Test organization",
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.deleted, true);
  assert.equal((await call(expired, "/api/me")).status, 401);
  assert.equal((await call(owner, "/api/me")).status, 200);
});

test("AI provider output is bounded to reviewed intents and falls back on invalid responses", async () => {
  const saved = {
    url: process.env.AI_API_URL,
    key: process.env.AI_API_KEY,
    model: process.env.AI_MODEL,
  };
  process.env.AI_API_URL = "https://ai.example.invalid/completions";
  process.env.AI_API_KEY = "fixture";
  process.env.AI_MODEL = "fixture";
  try {
    const mock = async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"intent":"pipeline"}' } }],
          usage: { total_tokens: 99 },
        }),
      );
    const r = await routeQuestion(
      "How much weighted pipeline is open?",
      true,
      mock as any,
    );
    assert.equal(r.provider, "configured_intent_router");
    assert.equal(r.question, "What is weighted pipeline?");
    const invalid = await routeQuestion(
      "Question",
      true,
      (async () => new Response('{"choices":[]}')) as any,
    );
    assert.equal(invalid.provider, "deterministic");
    assert.ok(invalid.fallback_reason);
  } finally {
    for (const [key, value] of Object.entries({
      AI_API_URL: saved.url,
      AI_API_KEY: saved.key,
      AI_MODEL: saved.model,
    }))
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
  }
});

test("question quota rejects requests before a configured provider can spend", async () => {
  const a = await client();
  await scoped(db, a.actor.tenant_id, async (s) => {
    await s.query(
      "INSERT INTO business_settings(tenant_id,ai_enabled) VALUES($1,true)",
      [a.actor.tenant_id],
    );
    await s.query(
      "INSERT INTO usage(tenant_id,period,kind,count) VALUES($1,$2,'questions',1000)",
      [a.actor.tenant_id, new Date().toISOString().slice(0, 7)],
    );
  });
  const r = await call(a, "/api/intelligence/ask", "POST", {
    question: "What is weighted pipeline?",
  });
  assert.equal(r.status, 429);
});

test("billing checkout retries reuse one provider idempotency reservation", async () => {
  const a = await client(),
    old = process.env.STRIPE_TEAM_PRICE;
  process.env.STRIPE_TEAM_PRICE = "price_fixture";
  const keys: string[] = [];
  const provider = {
    checkout: {
      sessions: {
        create: async (_args: any, options: any) => {
          keys.push(options.idempotencyKey);
          return {
            id: "cs_fixture",
            url: "https://checkout.stripe.com/fixture",
          };
        },
      },
    },
  } as unknown as Stripe;
  try {
    const r = await Promise.all([
      checkout(db, a.actor, { plan: "team" }, provider),
      checkout(db, a.actor, { plan: "team" }, provider),
    ]);
    assert.equal(r[0].url, r[1].url);
    assert.equal(new Set(keys).size, 1);
    const rows = await db.run((s) =>
      s.query("SELECT * FROM billing_checkout_requests WHERE tenant_id=$1", [
        a.actor.tenant_id,
      ]),
    );
    assert.equal(rows.rows.length, 1);
  } finally {
    if (old === undefined) delete process.env.STRIPE_TEAM_PRICE;
    else process.env.STRIPE_TEAM_PRICE = old;
  }
});

test("signed billing events are deduplicated and old events reconcile canonical cancellation", async () => {
  const a = await client(),
    key = id(),
    secret = "whsec_fixture_only";
  const saved = {
    secret: process.env.STRIPE_WEBHOOK_SECRET,
    price: process.env.STRIPE_TEAM_PRICE,
  };
  process.env.STRIPE_WEBHOOK_SECRET = secret;
  process.env.STRIPE_TEAM_PRICE = "price_fixture";
  await db.run(async (s) => {
    await s.query(
      "INSERT INTO billing_checkout_requests(tenant_id,request_key,plan) VALUES($1,$2,'team')",
      [a.actor.tenant_id, key],
    );
  });
  const sdk = new Stripe("sk_test_fixture");
  let canonical = "active";
  const provider = {
    webhooks: sdk.webhooks,
    subscriptions: {
      retrieve: async () => ({
        id: "sub_fixture",
        status: canonical,
        customer: "cus_fixture",
        metadata: {
          tenant_id: a.actor.tenant_id,
          plan: "team",
          checkout_key: key,
        },
        items: { data: [{ price: { id: "price_fixture" } }] },
      }),
    },
  } as unknown as Stripe;
  function signed(eventId: string, created: number, status: string) {
    const raw = JSON.stringify({
      id: eventId,
      object: "event",
      created,
      livemode: false,
      type: "customer.subscription.updated",
      data: {
        object: {
          id: "sub_fixture",
          status,
          metadata: {
            tenant_id: a.actor.tenant_id,
            plan: "team",
            checkout_key: key,
          },
        },
      },
    });
    return {
      raw: Buffer.from(raw),
      signature: sdk.webhooks.generateTestHeaderString({
        payload: raw,
        secret,
      }),
    };
  }
  try {
    const first = signed("evt_first", 200, "active");
    await billingWebhook(db, first.raw, first.signature, provider);
    assert.equal(
      (await billingWebhook(db, first.raw, first.signature, provider))
        .duplicate,
      true,
    );
    canonical = "canceled";
    const newer = signed("evt_newer", 300, "canceled");
    await billingWebhook(db, newer.raw, newer.signature, provider);
    const older = signed("evt_older", 100, "active");
    await billingWebhook(db, older.raw, older.signature, provider);
    const current = (
      await db.run((s) =>
        s.query("SELECT * FROM subscriptions WHERE tenant_id=$1", [
          a.actor.tenant_id,
        ]),
      )
    ).rows[0];
    assert.equal(current.status, "canceled");
    assert.equal(Number(current.provider_event_created), 300);
    await assert.rejects(() =>
      billingWebhook(db, older.raw, "invalid-signature", provider),
    );
  } finally {
    if (saved.secret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
    else process.env.STRIPE_WEBHOOK_SECRET = saved.secret;
    if (saved.price === undefined) delete process.env.STRIPE_TEAM_PRICE;
    else process.env.STRIPE_TEAM_PRICE = saved.price;
  }
});

test("executed follow-up tasks preserve exposure until the delivery outcome and do not duplicate proposals", async () => {
  const c = await client(),
    reviewer = await client("executive", c.actor.tenant_id);
  await scoped(db, c.actor.tenant_id, (s) => seed(s, c.actor));
  let state = (await call(c, "/api/overview")).body;
  let rec = state.recommendations.find(
    (r: any) => r.rule === "delivery_commitment_v1",
  );
  const originalExposure = state.metrics.risk_exposure_cents;
  await call(c, "/api/recommendations/" + rec.id + "/action", "POST", {
    action: "request",
    version: rec.version,
  });
  rec = (await call(c, "/api/overview")).body.recommendations.find(
    (r: any) => r.id === rec.id,
  );
  await call(reviewer, "/api/recommendations/" + rec.id + "/action", "POST", {
    action: "approve",
    version: rec.version,
  });
  rec = (await call(c, "/api/overview")).body.recommendations.find(
    (r: any) => r.id === rec.id,
  );
  assert.equal(
    (
      await call(c, "/api/recommendations/" + rec.id + "/action", "POST", {
        action: "execute",
        version: rec.version,
      })
    ).status,
    200,
  );
  await call(c, "/api/intelligence/evaluate", "POST", {});
  state = (await call(c, "/api/overview")).body;
  assert.equal(state.metrics.risk_exposure_cents, originalExposure);
  assert.equal(
    state.recommendations.filter(
      (r: any) => r.rule === "delivery_commitment_v1",
    ).length,
    1,
  );
  assert.equal(
    state.recommendations.find((r: any) => r.id === rec.id).condition_active,
    true,
  );
  await call(c, "/api/intelligence/evaluate", "POST", {});
  assert.equal(
    (await call(c, "/api/overview")).body.recommendations.filter(
      (r: any) => r.rule === "delivery_commitment_v1",
    ).length,
    1,
  );
  const shipment = (await call(c, "/api/resources/shipments")).body.data.find(
    (s: any) => s.status === "delayed",
  );
  assert.equal(
    (
      await call(c, "/api/shipments/" + shipment.id + "/event", "POST", {
        version: shipment.version,
        status: "delivered",
        proof_of_delivery: "Synthetic final outcome receipt",
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await call(c, "/api/intelligence/ask", "POST", {
        question: "What is at risk?",
      })
    ).body.status,
    "withheld",
  );
  await call(c, "/api/intelligence/evaluate", "POST", {});
  state = (await call(c, "/api/overview")).body;
  assert.equal(
    state.recommendations.find((r: any) => r.id === rec.id).condition_active,
    false,
  );
  assert.ok(state.metrics.risk_exposure_cents < originalExposure);
});
