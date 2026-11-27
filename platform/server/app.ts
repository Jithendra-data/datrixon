import { checkout, billingWebhook, portal } from "./billing.ts";
import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import helmet from "helmet";
import { serialize, parse } from "cookie";
import { z, ZodError } from "zod";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Database, Sql, Row } from "./db.ts";
import { scoped } from "./db.ts";
import {
  id,
  token,
  hash,
  insist,
  Failure,
  allow,
  roles,
  permissions,
  audit,
  consume,
  readable,
  redact,
  type Actor,
} from "./core.ts";
import * as auth from "./auth.ts";
import * as domain from "./domain.ts";
import { seed } from "./seed.ts";
import {
  overview,
  evaluate,
  answer,
  recommendationAction,
  digest,
  evidenceData,
} from "./intelligence.ts";
import { providerCatalog, writeRoles } from "./catalog.ts";
import {
  importCustomers,
  connectShopify,
  syncShopify,
} from "./integrations.ts";
import { deleteOrganization } from "./lifecycle.ts";
import { routeQuestion } from "./ai-provider.ts";
type AuthRequest = Request & { actor: Actor };
declare module "express-serve-static-core" {
  interface Request {
    actor: Actor;
  }
}
const versionSchema = z
  .object({ version: z.number().int().positive() })
  .strict();
export function createApp(db: Database) {
  const app = express();
  app.disable("x-powered-by");
  if (process.env.TRUST_PROXY_HOPS)
    app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS));
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:"],
          connectSrc: [
            "'self'",
            ...(process.env.NODE_ENV === "production"
              ? []
              : ["ws://127.0.0.1:*"]),
          ],
          upgradeInsecureRequests:
            process.env.NODE_ENV === "production" ? [] : null,
        },
      },
      strictTransportSecurity:
        process.env.NODE_ENV === "production" ? undefined : false,
    }),
  );
  app.use((req, res, next) => {
    res.locals.requestId = randomUUID();
    res.setHeader("X-Request-ID", res.locals.requestId);
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.post(
    "/api/billing/webhook",
    express.raw({ type: "application/json", limit: "256kb" }),
    async (req, res) => {
      try {
        res.json(
          await billingWebhook(db, req.body, req.get("stripe-signature") || ""),
        );
      } catch {
        res.status(400).json({ error: "Webhook could not be verified." });
      }
    },
  );
  app.use(express.json({ limit: "600kb" }));
  app.use("/api", async (req, res, next) => {
    try {
      const mutating = !["GET", "HEAD", "OPTIONS"].includes(req.method);
      if (mutating) {
        const origin = req.get("origin");
        insist(
          origin === (process.env.APP_ORIGIN || "http://127.0.0.1:4310"),
          403,
          "Request origin is not allowed.",
        );
      }
      const bucket = Math.floor(Date.now() / 60000),
        key = hash("api:" + req.ip + ":" + bucket);
      await db.run(async (s) => {
        const count = (
          await s.query(
            "INSERT INTO rate_limits(key,count,expires_at) VALUES($1,1,now()+interval '2 minutes') ON CONFLICT(key) DO UPDATE SET count=rate_limits.count+1 RETURNING count",
            [key],
          )
        ).rows[0].count;
        insist(
          count <= (process.env.NODE_ENV === "test" ? 2000 : 240),
          429,
          "Too many requests. Try again shortly.",
        );
      });
      next();
    } catch (e) {
      next(e);
    }
  });
  app.get("/api/health", async (_req, res) => {
    await db.run((s) => s.query("SELECT 1"));
    res.json({
      status: "ok",
      version: "3.0.0-alpha.1",
      database: db.embedded ? "embedded-postgresql" : "postgresql",
      production_ready: false,
    });
  });
  app.get("/api/openapi", async (_req, res) =>
    res.json(
      JSON.parse(await readFile(path.resolve("docs/openapi.json"), "utf8")),
    ),
  );
  app.get("/api/config", (_req, res) =>
    res.json({
      demo_enabled: process.env.NODE_ENV !== "production",
      development_mailbox:
        process.env.NODE_ENV !== "production" && !process.env.SMTP_URL,
      billing_configured: !!process.env.STRIPE_SECRET_KEY,
      roles,
      version: "3.0.0-alpha.1",
    }),
  );
  app.use("/api/auth", async (req, _res, next) => {
    try {
      if (req.method !== "GET") {
        const key = hash(
          "auth:" +
            req.ip +
            ":" +
            String(req.body?.email || "").toLowerCase() +
            ":" +
            Math.floor(Date.now() / 900000),
        );
        await db.run(async (s) => {
          const n = (
            await s.query(
              "INSERT INTO rate_limits(key,count,expires_at) VALUES($1,1,now()+interval '15 minutes') ON CONFLICT(key) DO UPDATE SET count=rate_limits.count+1 RETURNING count",
              [key],
            )
          ).rows[0].count;
          insist(
            n <= (process.env.NODE_ENV === "test" ? 200 : 20),
            429,
            "Too many authentication attempts. Try again later.",
          );
        });
      }
      next();
    } catch (e) {
      next(e);
    }
  });
  app.post("/api/auth/register", async (req, res) =>
    res.status(201).json(await auth.register(db, req.body)),
  );
  app.post("/api/auth/login", async (req, res) =>
    res.json(await auth.login(db, req.body, res)),
  );
  app.post("/api/auth/token", async (req, res) =>
    res.json(
      await auth.useAuthToken(db, req.body, res, await auth.actorFor(db, req)),
    ),
  );
  app.post("/api/auth/reset", async (req, res) =>
    res.json(await auth.resetRequest(db, req.body)),
  );
  app.post("/api/auth/demo", async (req, res) => {
    insist(
      process.env.NODE_ENV !== "production",
      404,
      "Demo is not available.",
    );
    const p = z
      .object({ role: z.enum(roles).default("owner") })
      .strict()
      .parse(req.body || {});
    await db.run(async (s) => {
      const userId = id(),
        tenant = id();
      await s.query(
        "INSERT INTO users(id,email,name,verified) VALUES($1,$2,$3,true)",
        [
          userId,
          "demo-" + token().slice(0, 15) + "@example.invalid",
          "Demo " + p.role,
        ],
      );
      await s.query(
        "INSERT INTO organizations(id,name,demo) VALUES($1,'Northline Distribution',true)",
        [tenant],
      );
      await s.query(
        "INSERT INTO memberships(tenant_id,user_id,role) VALUES($1,$2,$3)",
        [tenant, userId, p.role],
      );
      await s.query("INSERT INTO subscriptions(tenant_id) VALUES($1)", [
        tenant,
      ]);
      await s.query("SELECT set_config('datrixon.tenant',$1,true)", [tenant]);
      await s.query(
        "INSERT INTO workspaces(tenant_id,id,name) VALUES($1,$2,$3)",
        [tenant, id(), "Distribution operations"],
      );
      await s.query("INSERT INTO business_settings(tenant_id) VALUES($1)", [
        tenant,
      ]);
      const a: Actor = {
        user_id: userId,
        tenant_id: tenant,
        role: p.role,
        name: "Demo " + p.role,
        email: "",
        demo: true,
        csrf_token: "",
        platform_admin: false,
        department: "Operations",
      };
      await seed(s, a);
      await auth.newSession(s, userId, tenant, res);
    });
    res.status(201).json({ ok: true });
  });
  app.get("/api/dev/mail", async (req, res) => {
    insist(
      process.env.NODE_ENV !== "production" &&
        !process.env.SMTP_URL &&
        ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
          req.socket.remoteAddress || "",
        ),
      404,
      "Not found.",
    );
    res.json({
      warning: "Local development mailbox. Never enable on a public service.",
      data: await db.run(
        async (s) =>
          (
            await s.query(
              "SELECT id,recipient,subject,body,created_at FROM mail_outbox WHERE state='queued' ORDER BY created_at DESC LIMIT 30",
            )
          ).rows,
      ),
    });
  });
  app.use("/api", async (req, res, next) => {
    try {
      const a = await auth.actorFor(db, req);
      insist(a, 401, "Sign in to continue.");
      (req as AuthRequest).actor = a;
      if (!["GET", "HEAD", "OPTIONS"].includes(req.method))
        insist(
          req.get("x-csrf-token") === a.csrf_token,
          403,
          "Session verification failed. Refresh and retry.",
        );
      next();
    } catch (e) {
      next(e);
    }
  });
  app.get("/api/me", async (req, res) => {
    const a = (req as AuthRequest).actor;
    const data = await db.run(async (s) => ({
      organization: (
        await s.query("SELECT * FROM organizations WHERE id=$1", [a.tenant_id])
      ).rows[0],
      organizations: (
        await s.query(
          "SELECT o.id,o.name,m.role FROM organizations o JOIN memberships m ON m.tenant_id=o.id WHERE m.user_id=$1 AND NOT o.suspended",
          [a.user_id],
        )
      ).rows,
      subscription: (
        await s.query("SELECT * FROM subscriptions WHERE tenant_id=$1", [
          a.tenant_id,
        ])
      ).rows[0],
    }));
    res.json({
      actor: a,
      ...data,
      modules: Object.entries(permissions)
        .filter(([, r]) => r.includes(a.role))
        .map(([k]) => k),
      write_modules: Object.entries(writeRoles)
        .filter(([, r]) => r.includes(a.role))
        .map(([k]) => k),
    });
  });
  app.post("/api/logout", async (req, res) => {
    await db.run(async (s) => {
      await s.query("DELETE FROM sessions WHERE token_hash=$1", [
        hash(parse(req.headers.cookie || "").dx_session || ""),
      ]);
    });
    res.setHeader(
      "Set-Cookie",
      serialize("dx_session", "", {
        path: "/",
        maxAge: 0,
        httpOnly: true,
        sameSite: "lax",
      }),
    );
    res.json({ ok: true });
  });
  app.post("/api/demo/persona", async (req, res) => {
    const a = req.actor;
    insist(
      a.demo && process.env.NODE_ENV !== "production",
      404,
      "Demo persona switching is not available.",
    );
    const p = z
      .object({ role: z.enum(roles) })
      .strict()
      .parse(req.body);
    await db.run(async (s) => {
      await s.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
        a.tenant_id,
      ]);
      await s.query("SELECT set_config('datrixon.tenant',$1,true)", [
        a.tenant_id,
      ]);
      const existing = (
        await s.query(
          "SELECT m.user_id FROM memberships m WHERE m.tenant_id=$1 AND m.role=$2 ORDER BY m.user_id LIMIT 1",
          [a.tenant_id, p.role],
        )
      ).rows[0];
      let userId = existing?.user_id;
      if (!userId) {
        userId = id();
        await s.query(
          "INSERT INTO users(id,email,name,verified) VALUES($1,$2,$3,true)",
          [
            userId,
            `demo-${p.role}-${a.tenant_id}@example.invalid`,
            "Demo " + p.role,
          ],
        );
        await s.query(
          "INSERT INTO memberships(tenant_id,user_id,role) VALUES($1,$2,$3)",
          [a.tenant_id, userId, p.role],
        );
        if (p.role === "sales") {
          await s.query(
            "UPDATE customers SET owner_id=$2,version=version+1 WHERE tenant_id=$1 AND id IN (SELECT id FROM customers WHERE tenant_id=$1 ORDER BY name LIMIT 4)",
            [a.tenant_id, userId],
          );
          await s.query(
            "UPDATE opportunities SET owner_id=$2,version=version+1 WHERE tenant_id=$1 AND customer_id IN (SELECT id FROM customers WHERE tenant_id=$1 AND owner_id=$2)",
            [a.tenant_id, userId],
          );
        }
      }
      await s.query("DELETE FROM sessions WHERE token_hash=$1", [
        hash(parse(req.headers.cookie || "").dx_session || ""),
      ]);
      await auth.newSession(s, userId, a.tenant_id, res);
    });
    res.json({ simulated_identity: true });
  });
  app.post("/api/organizations/switch", async (req, res) => {
    const a = (req as AuthRequest).actor,
      p = z.object({ tenant_id: z.uuid() }).strict().parse(req.body);
    await db.run(async (s) => {
      insist(
        (
          await s.query(
            "SELECT 1 FROM memberships m JOIN organizations o ON o.id=m.tenant_id WHERE m.user_id=$1 AND m.tenant_id=$2 AND NOT o.suspended",
            [a.user_id, p.tenant_id],
          )
        ).rows.length,
        403,
        "No membership in this organization.",
      );
      await s.query(
        "UPDATE sessions SET tenant_id=$2,csrf_token=$3 WHERE token_hash=$1",
        [
          hash(parse(req.headers.cookie || "").dx_session || ""),
          p.tenant_id,
          token(),
        ],
      );
    });
    res.json({ ok: true });
  });
  app.get("/api/overview", async (req, res) => {
    const a = (req as AuthRequest).actor;
    res.json(await scoped(db, a.tenant_id, (s) => overview(s, a)));
  });
  app.get("/api/resources/:resource", async (req, res) =>
    res.json(
      await domain.list(
        db,
        (req as AuthRequest).actor,
        String(req.params.resource),
        req.query as any,
      ),
    ),
  );
  app.get("/api/resources/:resource/:id", async (req, res) => {
    const a = req.actor,
      resource = String(req.params.resource);
    readable(a, resource);
    res.json(
      await scoped(db, a.tenant_id, async (s) => {
        const record = await domain.row(s, a, resource, String(req.params.id));
        if (a.role === "sales" && ["orders", "activities"].includes(resource))
          await domain.row(s, a, "customers", record.customer_id);
        if (resource === "documents" && record.classification === "finance")
          allow(a, ["owner", "admin", "executive", "finance", "analyst"]);
        return redact(a, record);
      }),
    );
  });
  app.get("/api/customers/:id/360", async (req, res) => {
    const a = req.actor;
    readable(a, "customers");
    res.json(
      await scoped(db, a.tenant_id, async (s) => {
        const customer = await domain.row(
          s,
          a,
          "customers",
          String(req.params.id),
        );
        const data = await evidenceData(s, a);
        const orders = data.orders.filter((o) => o.customer_id === customer.id),
          orderIds = new Set(orders.map((o) => o.id));
        return {
          customer,
          opportunities: data.opportunities.filter(
            (o) => o.customer_id === customer.id,
          ),
          orders,
          shipments: data.shipments.filter((o) => orderIds.has(o.order_id)),
          activities: data.activities.filter(
            (o) => o.customer_id === customer.id,
          ),
          tasks: data.tasks.filter((o) => o.customer_id === customer.id),
        };
      }),
    );
  });
  app.get("/api/export/:resource", async (req, res) => {
    const a = (req as AuthRequest).actor,
      resource = String(req.params.resource);
    const records: Row[] = [];
    for (let page = 1; ; page++) {
      const r = await domain.list(db, a, resource, {
        page: String(page),
        limit: "100",
      });
      insist(r.total <= 5000, 422, "Export exceeds 5,000 record limit.");
      records.push(...r.data);
      if (records.length >= r.total) break;
    }
    await scoped(db, a.tenant_id, (s) =>
      audit(s, a, "exported", resource, a.tenant_id, {
        records: records.length,
      }),
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="datrixon-${resource}.json"`,
    );
    res.json({ resource, exported_at: new Date().toISOString(), records });
  });
  app.use("/api", async (req, _res, next) => {
    try {
      const a = (req as AuthRequest).actor;
      if (
        ["GET", "HEAD"].includes(req.method) ||
        req.path.startsWith("/billing") ||
        req.path === "/organization" ||
        req.path === "/resources/support_tickets" ||
        req.path === "/logout" ||
        req.path === "/support"
      )
        return next();
      const sub = await db.run(
        async (s) =>
          (
            await s.query("SELECT * FROM subscriptions WHERE tenant_id=$1", [
              a.tenant_id,
            ])
          ).rows[0],
      );
      insist(
        (sub.status === "trialing" &&
          new Date(sub.trial_ends_at).getTime() > Date.now()) ||
          sub.status === "active",
        402,
        "Trial or subscription is inactive. Exports and billing remain available.",
      );
      next();
    } catch (e) {
      next(e);
    }
  });
  app.post("/api/resources/:resource", async (req, res) => {
    const a = (req as AuthRequest).actor;
    res
      .status(201)
      .json(await domain.create(db, a, String(req.params.resource), req.body));
  });
  app.patch("/api/resources/:resource/:id", async (req, res) =>
    res.json(
      await domain.patch(
        db,
        (req as AuthRequest).actor,
        String(req.params.resource),
        String(req.params.id),
        req.body,
      ),
    ),
  );
  async function command(
    req: Request,
    kind: string,
    fn: (s: Sql, a: Actor) => Promise<Row>,
  ) {
    const a = (req as AuthRequest).actor,
      key = z.uuid().parse(req.get("idempotency-key"));
    return scoped(db, a.tenant_id, async (s) => {
      await s.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
        a.tenant_id + key,
      ]);
      const operation = digest({ kind, body: req.body, actor: a.user_id });
      const prior = (
        await s.query(
          "SELECT * FROM idempotency_keys WHERE tenant_id=$1 AND key=$2",
          [a.tenant_id, key],
        )
      ).rows[0];
      if (prior) {
        insist(
          prior.operation === operation,
          409,
          "Idempotency key was used for another command.",
        );
        return prior.result;
      }
      const result = await fn(s, a);
      await s.query(
        "INSERT INTO idempotency_keys(tenant_id,key,operation,result) VALUES($1,$2,$3,$4)",
        [a.tenant_id, key, operation, JSON.stringify(result)],
      );
      return result;
    });
  }
  app.post("/api/orders", async (req, res) =>
    res
      .status(201)
      .json(
        await command(req, "order", (s, a) => domain.newOrder(s, a, req.body)),
      ),
  );
  app.post("/api/purchases", async (req, res) =>
    res
      .status(201)
      .json(
        await command(req, "purchase", (s, a) =>
          domain.newPurchase(s, a, req.body),
        ),
      ),
  );
  app.post("/api/purchases/:id/receive", async (req, res) =>
    res.json(
      await domain.receive(
        db,
        (req as AuthRequest).actor,
        String(req.params.id),
        versionSchema.parse(req.body).version,
      ),
    ),
  );
  app.post("/api/orders/:id/allocate", async (req, res) =>
    res.json(
      await domain.allocate(
        db,
        (req as AuthRequest).actor,
        String(req.params.id),
        versionSchema.parse(req.body).version,
      ),
    ),
  );
  app.get("/api/carrier/rates", (_req, res) =>
    res.json({
      rates: domain.carrierRates(10),
      weight_kg: 10,
      simulation: true,
    }),
  );
  app.post("/api/orders/:id/ship", async (req, res) => {
    const p = versionSchema
      .extend({ carrier: z.string().max(50) })
      .parse(req.body);
    res.json(
      await domain.ship(
        db,
        (req as AuthRequest).actor,
        String(req.params.id),
        p.version,
        p.carrier,
      ),
    );
  });
  app.post("/api/shipments/:id/event", async (req, res) =>
    res.json(
      await domain.shipmentEvent(
        db,
        (req as AuthRequest).actor,
        String(req.params.id),
        req.body,
      ),
    ),
  );
  app.post("/api/invoices/:id/payment", async (req, res) =>
    res.json(
      await domain.payInvoice(
        db,
        (req as AuthRequest).actor,
        String(req.params.id),
        req.body,
      ),
    ),
  );
  app.post("/api/returns", async (req, res) =>
    res
      .status(201)
      .json(await domain.addReturn(db, (req as AuthRequest).actor, req.body)),
  );
  app.post("/api/activities", async (req, res) =>
    res
      .status(201)
      .json(await domain.addActivity(db, (req as AuthRequest).actor, req.body)),
  );
  app.post("/api/intelligence/evaluate", async (req, res) => {
    const a = (req as AuthRequest).actor;
    res.json(await scoped(db, a.tenant_id, (s) => evaluate(s, a)));
  });
  app.post("/api/intelligence/ask", async (req, res) => {
    const a = req.actor,
      p = z
        .object({ question: z.string().trim().min(3).max(500) })
        .strict()
        .parse(req.body);
    const enabled = await scoped(
      db,
      a.tenant_id,
      async (s) =>
        (
          await s.query(
            "SELECT ai_enabled FROM business_settings WHERE tenant_id=$1",
            [a.tenant_id],
          )
        ).rows[0]?.ai_enabled === true,
    );
    if (/\b(cash|margin|profit|receivables|paid|collected)\b/i.test(p.question))
      allow(a, ["owner", "admin", "executive", "finance", "analyst"]);
    const useProvider =
      enabled &&
      !/\b(20\d{2}|tomorrow|yesterday|next|last|previous|future|for|by customer|customer named)\b/i.test(
        p.question,
      );
    await scoped(db, a.tenant_id, async (s) => {
      await consume(s, a, "questions", a.demo ? 100 : 1000);
      if (useProvider) {
        await consume(s, a, "provider_requests", 100);
        const reserved = (
          await s.query(
            "INSERT INTO usage(tenant_id,period,kind,count) VALUES($1,$2,'provider_budget_reserved',512) ON CONFLICT(tenant_id,period,kind) DO UPDATE SET count=usage.count+512 RETURNING count",
            [a.tenant_id, new Date().toISOString().slice(0, 7)],
          )
        ).rows[0].count;
        insist(
          reserved <= 50000,
          429,
          "Provider budget is exhausted for this month.",
        );
      }
    });
    const routed = await routeQuestion(p.question, useProvider);
    if (routed.tokens)
      await scoped(db, a.tenant_id, async (s) => {
        await s.query(
          "INSERT INTO usage(tenant_id,period,kind,count) VALUES($1,$2,'provider_tokens',$3) ON CONFLICT(tenant_id,period,kind) DO UPDATE SET count=usage.count+EXCLUDED.count",
          [a.tenant_id, new Date().toISOString().slice(0, 7), routed.tokens],
        );
      });
    if (
      routed.provider === "configured_intent_router" &&
      routed.question.toLowerCase() !== p.question.toLowerCase()
    )
      return res.json({
        status: "interpretation_required",
        text: "The provider proposed a reviewed question about current organization records. Confirm this interpretation before any business answer is computed.",
        interpreted_question: routed.question,
        question_routing: routed.provider,
        provider_tokens: routed.tokens,
        evidence: [],
      });
    const result = await scoped(db, a.tenant_id, async (s) => {
      const value = await answer(s, a, { question: routed.question });
      return value;
    });
    res.json({
      ...result,
      question_routing: routed.provider,
      interpreted_question: routed.question,
      provider_fallback: routed.fallback_reason,
      provider_tokens: routed.tokens,
    });
  });
  app.patch("/api/settings/ai", async (req, res) => {
    const a = req.actor;
    allow(a, ["owner"]);
    const p = z.object({ enabled: z.boolean() }).strict().parse(req.body);
    insist(
      !p.enabled ||
        (process.env.AI_API_URL &&
          process.env.AI_API_KEY &&
          process.env.AI_MODEL),
      503,
      "An operator must configure an AI provider first.",
    );
    await scoped(db, a.tenant_id, async (s) => {
      await s.query(
        "UPDATE business_settings SET ai_enabled=$2 WHERE tenant_id=$1",
        [a.tenant_id, p.enabled],
      );
      await audit(
        s,
        a,
        "provider_consent_changed",
        "intelligence",
        a.tenant_id,
        {
          enabled: p.enabled,
          scope: "Question text only; no business records sent.",
        },
      );
    });
    res.json({ ok: true });
  });
  app.get("/api/settings/usage", async (req, res) => {
    const a = req.actor;
    allow(a, ["owner", "admin", "executive"]);
    res.json(
      await scoped(db, a.tenant_id, async (s) => ({
        usage: (
          await s.query(
            "SELECT period,kind,count FROM usage WHERE tenant_id=$1 ORDER BY period DESC",
            [a.tenant_id],
          )
        ).rows,
        ai_enabled:
          (
            await s.query(
              "SELECT ai_enabled FROM business_settings WHERE tenant_id=$1",
              [a.tenant_id],
            )
          ).rows[0]?.ai_enabled || false,
        provider_configured: !!process.env.AI_API_URL,
      })),
    );
  });
  app.post("/api/recommendations/:id/action", async (req, res) =>
    res.json(
      await recommendationAction(
        db,
        (req as AuthRequest).actor,
        String(req.params.id),
        req.body,
      ),
    ),
  );
  app.post("/api/import/customers", async (req, res) =>
    res.json(await importCustomers(db, (req as AuthRequest).actor, req.body)),
  );
  app.get("/api/integrations", (_req, res) =>
    res.json({ providers: providerCatalog }),
  );
  app.post("/api/integrations/shopify", async (req, res) =>
    res.json(await connectShopify(db, (req as AuthRequest).actor, req.body)),
  );
  app.post("/api/integrations/:id/sync", async (req, res) =>
    res.json(
      await syncShopify(db, (req as AuthRequest).actor, String(req.params.id)),
    ),
  );
  app.post("/api/invitations", async (req, res) =>
    res
      .status(201)
      .json(await auth.invite(db, (req as AuthRequest).actor, req.body)),
  );
  app.get("/api/members", async (req, res) => {
    const a = (req as AuthRequest).actor;
    allow(a, ["owner", "admin", "executive"]);
    res.json({
      data: await db.run(
        async (s) =>
          (
            await s.query(
              "SELECT u.id,u.name,u.email,m.role,m.department FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.tenant_id=$1",
              [a.tenant_id],
            )
          ).rows,
      ),
    });
  });
  app.patch("/api/members/:id", async (req, res) => {
    const a = (req as AuthRequest).actor;
    allow(a, ["owner"]);
    const p = z
      .object({
        role: z.enum(roles).refine((r) => r !== "owner"),
        department: z.string().min(2).max(80),
      })
      .strict()
      .parse(req.body);
    insist(
      req.params.id !== a.user_id,
      400,
      "Owner cannot change their own role.",
    );
    await scoped(db, a.tenant_id, async (s) => {
      const r = (
        await s.query(
          "UPDATE memberships SET role=$3,department=$4 WHERE tenant_id=$1 AND user_id=$2 AND role!='owner' RETURNING user_id",
          [a.tenant_id, req.params.id, p.role, p.department],
        )
      ).rows[0];
      insist(r, 404, "Member not found.");
      await audit(s, a, "role_changed", "member", String(req.params.id), {
        role: p.role,
        department: p.department,
      });
    });
    res.json({ ok: true });
  });
  app.patch("/api/settings", async (req, res) => {
    const a = (req as AuthRequest).actor;
    allow(a, ["owner", "admin"]);
    const p = z
      .object({
        name: z.string().trim().min(2).max(100),
        brand_color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        retention_days: z.number().int().min(30).max(3650),
      })
      .strict()
      .parse(req.body);
    await scoped(db, a.tenant_id, async (s) => {
      await s.query(
        "UPDATE organizations SET name=$2,brand_color=$3,retention_days=$4 WHERE id=$1",
        [a.tenant_id, p.name, p.brand_color, p.retention_days],
      );
      await audit(s, a, "updated", "organization", a.tenant_id, {
        settings: p,
      });
    });
    res.json({ ok: true });
  });
  app.post("/api/notifications/:id/read", async (req, res) => {
    const a = (req as AuthRequest).actor;
    await scoped(db, a.tenant_id, async (s) => {
      await domain.row(s, a, "notifications", String(req.params.id));
      await s.query(
        "UPDATE notifications SET read_at=now() WHERE tenant_id=$1 AND id=$2",
        [a.tenant_id, req.params.id],
      );
    });
    res.json({ ok: true });
  });
  app.post("/api/billing/checkout", async (req, res) =>
    res.json(await checkout(db, (req as AuthRequest).actor, req.body)),
  );
  app.post("/api/billing/portal", async (req, res) =>
    res.json(await portal(db, req.actor)),
  );
  app.delete("/api/organization", async (req, res) => {
    res.json(await deleteOrganization(db, req.actor, req.body));
  });
  app.get("/api/admin/organizations", async (req, res) => {
    const a = (req as AuthRequest).actor;
    insist(a.platform_admin, 403, "Platform administration access required.");
    res.json({
      data: await db.run(
        async (s) =>
          (
            await s.query(
              "SELECT o.id,o.name,o.demo,o.suspended,o.created_at,s.plan,s.status FROM organizations o JOIN subscriptions s ON s.tenant_id=o.id ORDER BY o.created_at DESC LIMIT 200",
            )
          ).rows,
      ),
    });
  });
  app.post("/api/admin/organizations/:id/suspension", async (req, res) => {
    const a = (req as AuthRequest).actor;
    insist(a.platform_admin, 403, "Platform administration access required.");
    const p = z.object({ suspended: z.boolean() }).strict().parse(req.body);
    insist(
      req.params.id !== a.tenant_id,
      400,
      "Cannot suspend the active administrator organization.",
    );
    await scoped(db, a.tenant_id, async (s) => {
      await s.query("UPDATE organizations SET suspended=$2 WHERE id=$1", [
        z.uuid().parse(req.params.id),
        p.suspended,
      ]);
      await audit(
        s,
        a,
        "suspension_changed",
        "organization",
        String(req.params.id),
        p,
      );
    });
    res.json({ ok: true });
  });
  app.get("/api/admin/support", async (req, res) => {
    const a = req.actor;
    insist(a.platform_admin, 403, "Platform administration access required.");
    const orgs = await db.run(
      async (s) =>
        (
          await s.query(
            "SELECT id,name FROM organizations ORDER BY created_at DESC LIMIT 200",
          )
        ).rows,
    );
    const tickets: Row[] = [];
    for (const org of orgs) {
      const data = await scoped(
        db,
        org.id,
        async (s) =>
          (
            await s.query(
              "SELECT id,subject,message,status,created_at FROM support_tickets WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 50",
              [org.id],
            )
          ).rows,
      );
      tickets.push(
        ...data.map((t) => ({
          ...t,
          organization: org.name,
          tenant_id: org.id,
        })),
      );
    }
    res.json({ data: tickets });
  });
  app.post("/api/admin/support/:tenant/:id/resolve", async (req, res) => {
    const a = req.actor;
    insist(a.platform_admin, 403, "Platform administration access required.");
    const tenant = z.uuid().parse(req.params.tenant),
      key = z.uuid().parse(req.params.id);
    await scoped(db, tenant, async (s) => {
      const updated = (
        await s.query(
          "UPDATE support_tickets SET status='resolved' WHERE tenant_id=$1 AND id=$2 RETURNING id",
          [tenant, key],
        )
      ).rows[0];
      insist(updated, 404, "Ticket not found.");
      await s.query(
        "INSERT INTO platform_audit(id,actor_id,action,organization_hash,details) VALUES($1,$2,'support_resolved',$3,$4)",
        [id(), a.user_id, hash(tenant), JSON.stringify({ ticket: key })],
      );
    });
    res.json({ ok: true });
  });
  app.get("/api/admin/health", async (req, res) => {
    insist(
      req.actor.platform_admin,
      403,
      "Platform administration access required.",
    );
    res.json(
      await db.run(async (s) => ({
        database: db.embedded ? "embedded PostgreSQL" : "PostgreSQL",
        migrations: (
          await s.query(
            "SELECT version,applied_at FROM migrations ORDER BY version",
          )
        ).rows,
        mail_jobs: (
          await s.query(
            "SELECT state,count(*)::int AS count FROM mail_outbox GROUP BY state",
          )
        ).rows,
      })),
    );
  });
  app.use("/api", (_req, res) =>
    res.status(404).json({ error: "Unknown API operation." }),
  );
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError)
      return res.status(400).json({
        error: "Input validation failed.",
        issues: err.issues.map((x) => ({
          path: x.path.join("."),
          message: x.message,
        })),
      });
    const e = err as Row;
    const known = e instanceof Failure;
    const code = e.code;
    const status = known
      ? e.status
      : code === "23505"
        ? 409
        : code === "23503" || code === "23514" || code === "22P02"
          ? 400
          : code === "23502"
            ? 400
            : e.type === "entity.too.large"
              ? 413
              : 500;
    if (status === 500)
      console.error(
        JSON.stringify({
          event: "request_failed",
          request_id: res.locals.requestId,
          code: code || "internal",
        }),
      );
    res.status(status).json({
      error: known
        ? e.message
        : status === 409
          ? "A conflicting record already exists."
          : status === 400
            ? "Record relationships or values are invalid."
            : status === 413
              ? "Request exceeds size limit."
              : "The request could not be completed.",
      request_id: res.locals.requestId,
    });
  });
  return app;
}
