import { z } from "zod";
import { roles } from "./core.ts";
const name = z.string().trim().min(2).max(160),
  money = z.number().int().min(0).max(1000000),
  uuid = z.uuid(),
  date = z.iso.date(),
  positive = z.number().int().min(1).max(1000);
export const schemas = {
  customers: z
    .object({
      name,
      email: z
        .email()
        .max(254)
        .transform((x) => x.toLowerCase()),
      industry: name.default("Distribution"),
      segment: z.enum(["Strategic", "Growth", "Core"]).default("Growth"),
      credit_limit_cents: z
        .number()
        .int()
        .min(0)
        .max(100000000)
        .default(5000000),
    })
    .strict(),
  campaigns: z
    .object({
      name,
      channel: z.enum(["email", "event", "referral", "organic", "paid"]),
      budget_cents: money,
      status: z.enum(["planned", "active", "complete"]).default("planned"),
    })
    .strict(),
  suppliers: z
    .object({
      name,
      email: z.email(),
      lead_days: z.number().int().min(1).max(365),
    })
    .strict(),
  products: z
    .object({
      supplier_id: uuid,
      sku: z.string().regex(/^[A-Za-z0-9_-]{2,40}$/),
      name,
      unit_price_cents: money,
      unit_cost_cents: money,
      reorder_point: z.number().int().min(0).max(10000).default(10),
    })
    .strict(),
  warehouses: z.object({ name, location: name }).strict(),
  opportunities: z
    .object({
      customer_id: uuid,
      campaign_id: uuid.nullable().default(null),
      name,
      amount_cents: z.number().int().min(1).max(2000000000),
      close_date: date,
      next_action: z.string().max(500).default(""),
      stage: z
        .enum(["qualified", "discovery", "proposal", "negotiation"])
        .default("qualified"),
    })
    .strict(),
  employees: z
    .object({
      name,
      department: name,
      title: name,
      capacity_hours: z.number().int().min(1).max(80).default(40),
    })
    .strict(),
  tasks: z
    .object({
      customer_id: uuid.nullable().default(null),
      employee_id: uuid.nullable().default(null),
      title: name,
      due_date: date,
      estimated_hours: z.number().int().min(1).max(80).default(1),
    })
    .strict(),
  documents: z
    .object({
      name,
      body: z.string().min(1).max(16000),
      classification: z.enum(["internal", "finance"]).default("internal"),
    })
    .strict(),
  support_tickets: z
    .object({ subject: name, message: z.string().min(10).max(4000) })
    .strict(),
  workspaces: z.object({ name }).strict(),
};
export const writeRoles: Record<string, readonly string[]> = {
  customers: ["owner", "admin", "sales"],
  campaigns: ["owner", "admin", "sales"],
  suppliers: ["owner", "admin", "purchasing"],
  products: ["owner", "admin", "purchasing"],
  warehouses: ["owner", "admin", "warehouse"],
  opportunities: ["owner", "admin", "sales"],
  employees: ["owner", "admin"],
  tasks: roles.filter((x) => x !== "analyst"),
  documents: roles.filter((x) => x !== "analyst"),
  support_tickets: ["owner", "admin"],
  workspaces: ["owner", "admin"],
};
export const orderSchema = z
  .object({
    customer_id: uuid,
    opportunity_id: uuid.nullable().default(null),
    campaign_id: uuid.nullable().default(null),
    warehouse_id: uuid,
    promised_date: date,
    lines: z
      .array(z.object({ product_id: uuid, quantity: positive }))
      .min(1)
      .max(20),
  })
  .strict();
export const purchaseSchema = z
  .object({
    supplier_id: uuid,
    warehouse_id: uuid,
    expected_date: date,
    lines: z
      .array(z.object({ product_id: uuid, quantity: positive }))
      .min(1)
      .max(20),
  })
  .strict();
export const patchSchema = z
  .object({
    version: z.number().int().positive(),
    stage: z
      .enum(["qualified", "discovery", "proposal", "negotiation", "lost"])
      .optional(),
    next_action: z.string().max(500).optional(),
    status: z.enum(["complete", "planned", "active", "open"]).optional(),
    close_date: date.optional(),
  })
  .strict();
export const providerCatalog = [
  {
    id: "csv",
    name: "CSV import",
    status: "functional",
    detail:
      "Atomic, validated customer import with hash deduplication and source attribution.",
  },
  {
    id: "carrier_simulator",
    name: "Carrier sandbox",
    status: "simulated",
    detail:
      "Rate comparisons, shipment status and delivery evidence. No carrier label purchase or real tracking.",
  },
  {
    id: "shopify",
    name: "Shopify",
    status: "credential_required",
    detail:
      "Read-only customer synchronization from an authorized shop; encrypted token, bounded pages, retries and run history.",
  },
  {
    id: "stripe",
    name: "Stripe Billing",
    status: "credential_required",
    detail:
      "Hosted checkout and signed, idempotent subscription events. Not configured or live-tested.",
  },
  {
    id: "smtp",
    name: "SMTP email",
    status: "credential_required",
    detail:
      "Verification, invitation and reset outbox. Local mailbox available in development only.",
  },
  {
    id: "ai",
    name: "AI narration",
    status: "credential_required",
    detail:
      "Optional server-only summary provider; deterministic governed answers remain authoritative.",
  },
  ...[
    "Microsoft Dynamics 365",
    "NetSuite",
    "QuickBooks",
    "SAP",
    "Odoo",
    "Salesforce",
    "HubSpot",
    "Microsoft 365",
    "Google Workspace",
    "Slack",
    "Microsoft Teams",
    "UPS",
    "FedEx",
    "USPS",
    "DHL",
    "Excel",
    "SQL Server",
  ].map((name) => ({
    id: name.toLowerCase().replaceAll(" ", "_"),
    name,
    status: "planned",
    detail: "Specification only. No active connection or data access.",
  })),
  {
    id: "postgresql",
    name: "PostgreSQL",
    status: "functional",
    detail:
      "Application database adapter, not arbitrary external database ingestion.",
  },
];
