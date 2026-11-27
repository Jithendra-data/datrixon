import Stripe from "stripe";
import { z } from "zod";
import type { Database, Row } from "./db.ts";
import { allow, insist, id, type Actor } from "./core.ts";
function configured() {
  insist(
    process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET,
    503,
    "Billing is not configured. No charge was made.",
  );
  return new Stripe(process.env.STRIPE_SECRET_KEY, {
    timeout: 10000,
    maxNetworkRetries: 1,
  });
}
export async function checkout(
  db: Database,
  a: Actor,
  input: unknown,
  provider?: Stripe,
) {
  allow(a, ["owner"]);
  insist(!a.demo, 403, "Demo workspaces cannot purchase subscriptions.");
  const p = z
    .object({ plan: z.enum(["team", "business"]) })
    .strict()
    .parse(input);
  const stripe = provider || configured();
  const price =
    process.env[
      p.plan === "team" ? "STRIPE_TEAM_PRICE" : "STRIPE_BUSINESS_PRICE"
    ];
  insist(price, 503, "Plan price is not configured.");
  const reservation = await db.run(async (s) => {
    await s.query("SELECT pg_advisory_xact_lock(hashtext($1))", [a.tenant_id]);
    const sub = (
      await s.query(
        "SELECT * FROM subscriptions WHERE tenant_id=$1 FOR UPDATE",
        [a.tenant_id],
      )
    ).rows[0];
    insist(sub, 404, "Subscription not found.");
    insist(
      !sub.stripe_subscription_id ||
        ["canceled", "incomplete_expired"].includes(sub.status),
      409,
      "Manage the current subscription through the billing portal.",
    );
    let request = (
      await s.query(
        "SELECT * FROM billing_checkout_requests WHERE tenant_id=$1 FOR UPDATE",
        [a.tenant_id],
      )
    ).rows[0];
    if (request?.state === "pending") {
      insist(
        request.plan === p.plan,
        409,
        "An evaluation checkout is already pending for another plan. Finish or contact support before starting another.",
      );
      insist(
        Date.now() - new Date(request.created_at).getTime() < 23 * 3600000,
        409,
        "Pending checkout needs operator reconciliation before another can be created.",
      );
    } else {
      request = { request_key: id(), plan: p.plan };
      await s.query(
        "INSERT INTO billing_checkout_requests(tenant_id,request_key,plan) VALUES($1,$2,$3) ON CONFLICT(tenant_id) DO UPDATE SET request_key=EXCLUDED.request_key,plan=EXCLUDED.plan,checkout_id=NULL,checkout_url=NULL,state='pending',created_at=now()",
        [a.tenant_id, request.request_key, p.plan],
      );
    }
    return { request, sub };
  });
  if (reservation.request.checkout_url)
    return { url: reservation.request.checkout_url, reused: true };
  const metadata = {
    tenant_id: a.tenant_id,
    plan: p.plan,
    checkout_key: reservation.request.request_key,
  };
  const session = await stripe.checkout.sessions.create(
    {
      mode: "subscription",
      line_items: [{ price, quantity: 1 }],
      customer: reservation.sub.stripe_customer_id || undefined,
      customer_email: reservation.sub.stripe_customer_id ? undefined : a.email,
      client_reference_id: a.tenant_id,
      metadata,
      subscription_data: { metadata },
      success_url: process.env.APP_ORIGIN + "/?billing=success",
      cancel_url: process.env.APP_ORIGIN + "/?billing=cancelled",
    },
    { idempotencyKey: reservation.request.request_key },
  );
  await db.run(async (s) => {
    await s.query(
      "UPDATE billing_checkout_requests SET checkout_id=$3,checkout_url=$4 WHERE tenant_id=$1 AND request_key=$2",
      [a.tenant_id, reservation.request.request_key, session.id, session.url],
    );
  });
  return { url: session.url, reused: false };
}
export async function portal(db: Database, a: Actor) {
  allow(a, ["owner"]);
  const stripe = configured();
  const sub = await db.run(
    async (s) =>
      (
        await s.query(
          "SELECT stripe_customer_id FROM subscriptions WHERE tenant_id=$1",
          [a.tenant_id],
        )
      ).rows[0],
  );
  insist(
    sub?.stripe_customer_id,
    409,
    "There is no connected billing customer.",
  );
  const session = await stripe.billingPortal.sessions.create({
    customer: sub.stripe_customer_id,
    return_url: process.env.APP_ORIGIN,
  });
  return { url: session.url };
}
export async function billingWebhook(
  db: Database,
  raw: Buffer,
  signature: string,
  provider?: Stripe,
) {
  const stripe = provider || configured();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  insist(secret, 503, "Billing webhook is not configured.");
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, signature, secret);
  } catch {
    throw new Error("Invalid Stripe webhook signature.");
  }
  insist(
    event.livemode === /_live_/.test(process.env.STRIPE_SECRET_KEY || ""),
    400,
    "Billing event mode mismatch.",
  );
  return db.run(async (s) => {
    const inserted = (
      await s.query(
        "INSERT INTO billing_events(id) VALUES($1) ON CONFLICT DO NOTHING RETURNING id",
        [event.id],
      )
    ).rows.length;
    if (!inserted) return { duplicate: true };
    if (
      ![
        "customer.subscription.created",
        "customer.subscription.updated",
        "customer.subscription.deleted",
      ].includes(event.type)
    )
      return { received: true };
    const incoming = event.data.object as unknown as Row;
    const tenant = z.uuid().parse(incoming.metadata?.tenant_id);
    await s.query("SELECT pg_advisory_xact_lock(hashtext($1))", [tenant]);
    const existing = (
      await s.query(
        "SELECT * FROM subscriptions WHERE tenant_id=$1 FOR UPDATE",
        [tenant],
      )
    ).rows[0];
    insist(existing, 404, "Unknown billing organization.");
    // Read canonical provider state under the per-tenant lock. An old signed event cannot restore its stale payload.
    const current = (await stripe.subscriptions.retrieve(
      incoming.id,
    )) as unknown as Row;
    insist(
      current.id === incoming.id && current.metadata?.tenant_id === tenant,
      400,
      "Provider subscription association is invalid.",
    );
    const initialPlan = z
        .enum(["team", "business"])
        .parse(current.metadata?.plan),
      key = z.uuid().parse(current.metadata?.checkout_key);
    const request = (
      await s.query(
        "SELECT * FROM billing_checkout_requests WHERE tenant_id=$1 AND request_key=$2",
        [tenant, key],
      )
    ).rows[0];
    if (
      existing.stripe_subscription_id &&
      existing.stripe_subscription_id !== current.id &&
      !["canceled", "incomplete_expired"].includes(existing.status)
    )
      return { ignored: "Old or unexpected subscription." };
    insist(
      request && request.plan === initialPlan,
      400,
      "No matching checkout reservation.",
    );
    if (
      existing.stripe_subscription_id &&
      existing.stripe_subscription_id !== current.id &&
      request.state !== "pending"
    )
      return { ignored: "Old subscription association." };
    const actualPrice = current.items?.data?.[0]?.price?.id;
    const plan =
      actualPrice === process.env.STRIPE_TEAM_PRICE
        ? "team"
        : actualPrice === process.env.STRIPE_BUSINESS_PRICE
          ? "business"
          : null;
    insist(
      current.items?.data?.length === 1 &&
        plan &&
        (!existing.stripe_subscription_id ||
          existing.stripe_subscription_id === current.id ||
          plan === request.plan),
      400,
      "Subscription price does not match the selected plan.",
    );
    const customer =
      typeof current.customer === "string"
        ? current.customer
        : current.customer.id;
    insist(
      !existing.stripe_customer_id || existing.stripe_customer_id === customer,
      400,
      "Billing customer association does not match.",
    );
    await s.query(
      "UPDATE subscriptions SET plan=$2,status=$3,stripe_customer_id=$4,stripe_subscription_id=$5,provider_event_created=GREATEST(provider_event_created,$6),updated_at=now() WHERE tenant_id=$1",
      [tenant, plan, current.status, customer, current.id, event.created],
    );
    await s.query(
      "UPDATE billing_checkout_requests SET state='completed' WHERE tenant_id=$1 AND request_key=$2",
      [tenant, key],
    );
    return { received: true };
  });
}
