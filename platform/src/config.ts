import {
  LayoutDashboard,
  Users,
  GitBranch,
  Package,
  ShoppingCart,
  Truck,
  Receipt,
  Target,
  UsersRound,
  Sparkles,
  ShieldCheck,
  Plug,
  ClipboardList,
  FileText,
  Bell,
  Settings,
  Building2,
  Boxes,
  Warehouse,
} from "lucide-react";
export type Row = Record<string, any>;
export const nav = [
  {
    id: "overview",
    label: "Commitment control",
    icon: LayoutDashboard,
    section: "WORKSPACE",
  },
  { id: "customers", label: "Customer 360", icon: Users, section: "CUSTOMERS" },
  {
    id: "pipeline",
    label: "Sales pipeline",
    icon: GitBranch,
    permission: "opportunities",
  },
  { id: "campaigns", label: "Marketing", icon: Target },
  {
    id: "orders",
    label: "Sales orders",
    icon: ShoppingCart,
    section: "OPERATIONS",
  },
  { id: "inventory", label: "Inventory", icon: Boxes },
  { id: "products", label: "Product catalog", icon: Package },
  { id: "purchase_orders", label: "Purchasing", icon: ClipboardList },
  { id: "suppliers", label: "Suppliers", icon: Building2 },
  { id: "warehouses", label: "Warehouses", icon: Warehouse },
  { id: "shipments", label: "Logistics", icon: Truck },
  { id: "invoices", label: "Finance", icon: Receipt },
  { id: "returns", label: "Returns", icon: Package },
  {
    id: "employees",
    label: "Team & workload",
    icon: UsersRound,
    section: "ORGANIZATION",
  },
  { id: "tasks", label: "Tasks", icon: ClipboardList },
  { id: "intelligence", label: "Business intelligence", icon: Sparkles },
  { id: "trust", label: "Trust & evidence", icon: ShieldCheck },
  { id: "documents", label: "Documents", icon: FileText },
  { id: "notifications", label: "Notifications", icon: Bell },
  {
    id: "integrations",
    label: "Integrations",
    icon: Plug,
    permission: "connections",
  },
  {
    id: "settings",
    label: "Organization settings",
    icon: Settings,
    permission: "connections",
  },
  {
    id: "admin",
    label: "Platform administration",
    icon: Building2,
    permission: "platform_admin",
  },
];
export const money = (cents: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format((cents || 0) / 100);
export const pretty = (s: string) =>
  s.replaceAll("_", " ").replace(/\b\w/g, (x) => x.toUpperCase());
export type Field = {
  key: string;
  label: string;
  type?: string;
  options?: string[];
  resource?: string;
  required?: boolean;
  default?: any;
};
export const fields: Record<string, Field[]> = {
  customers: [
    { key: "name", label: "Company name" },
    { key: "email", label: "Business email", type: "email" },
    { key: "industry", label: "Industry", default: "Distribution" },
    {
      key: "segment",
      label: "Customer segment",
      options: ["Growth", "Strategic", "Core"],
    },
  ],
  opportunities: [
    { key: "customer_id", label: "Customer", resource: "customers" },
    {
      key: "campaign_id",
      label: "Source campaign",
      resource: "campaigns",
      required: false,
    },
    { key: "name", label: "Opportunity name" },
    { key: "amount_cents", label: "Opportunity value (USD)", type: "money" },
    { key: "close_date", label: "Expected close", type: "date" },
    { key: "next_action", label: "Next action", required: false },
    {
      key: "stage",
      label: "Stage",
      options: ["qualified", "discovery", "proposal", "negotiation"],
    },
  ],
  campaigns: [
    { key: "name", label: "Campaign name" },
    {
      key: "channel",
      label: "Channel",
      options: ["email", "event", "referral", "organic", "paid"],
    },
    { key: "budget_cents", label: "Budget (USD)", type: "money" },
    {
      key: "status",
      label: "Status",
      options: ["planned", "active", "complete"],
    },
  ],
  products: [
    { key: "name", label: "Product name" },
    { key: "sku", label: "SKU" },
    { key: "supplier_id", label: "Supplier", resource: "suppliers" },
    { key: "unit_price_cents", label: "Selling price (USD)", type: "money" },
    { key: "unit_cost_cents", label: "Unit cost (USD)", type: "money" },
    {
      key: "reorder_point",
      label: "Reorder point",
      type: "number",
      default: 15,
    },
  ],
  suppliers: [
    { key: "name", label: "Supplier name" },
    { key: "email", label: "Supplier email", type: "email" },
    { key: "lead_days", label: "Lead time (days)", type: "number", default: 7 },
  ],
  warehouses: [
    { key: "name", label: "Warehouse name" },
    { key: "location", label: "Location" },
  ],
  employees: [
    { key: "name", label: "Employee name" },
    { key: "department", label: "Department" },
    { key: "title", label: "Job title" },
    {
      key: "capacity_hours",
      label: "Weekly capacity (hours)",
      type: "number",
      default: 40,
    },
  ],
  tasks: [
    { key: "title", label: "Task title" },
    { key: "due_date", label: "Due date", type: "date" },
    {
      key: "customer_id",
      label: "Related customer",
      resource: "customers",
      required: false,
    },
    {
      key: "employee_id",
      label: "Assigned employee",
      resource: "employees",
      required: false,
    },
    {
      key: "estimated_hours",
      label: "Estimated hours",
      type: "number",
      default: 1,
    },
  ],
  documents: [
    { key: "name", label: "Document title" },
    { key: "body", label: "Document contents", type: "textarea" },
    {
      key: "classification",
      label: "Classification",
      options: ["internal", "finance"],
    },
  ],
  support_tickets: [
    { key: "subject", label: "Subject" },
    { key: "message", label: "How can we help?", type: "textarea" },
  ],
  activities: [
    { key: "customer_id", label: "Customer", resource: "customers" },
    {
      key: "kind",
      label: "Activity type",
      options: ["call", "meeting", "email", "note"],
    },
    { key: "summary", label: "What happened?", type: "textarea" },
  ],
};
export const columns: Record<string, string[]> = {
  customers: ["name", "industry", "segment", "email"],
  opportunities: ["name", "customer_id", "stage", "amount_cents", "close_date"],
  campaigns: ["name", "channel", "budget_cents", "status"],
  products: [
    "name",
    "sku",
    "supplier_id",
    "unit_price_cents",
    "unit_cost_cents",
  ],
  suppliers: ["name", "email", "lead_days"],
  warehouses: ["name", "location"],
  orders: [
    "reference",
    "customer_id",
    "status",
    "total_cents",
    "promised_date",
  ],
  inventory: ["product_id", "warehouse_id", "on_hand", "reserved", "version"],
  purchase_orders: [
    "reference",
    "supplier_id",
    "expected_date",
    "status",
    "total_cents",
  ],
  shipments: [
    "tracking_number",
    "order_id",
    "carrier",
    "status",
    "estimated_date",
    "cost_cents",
  ],
  invoices: [
    "reference",
    "order_id",
    "amount_cents",
    "paid_cents",
    "status",
    "due_date",
  ],
  returns: ["order_id", "product_id", "quantity", "refund_cents", "reason"],
  employees: ["name", "department", "title", "capacity_hours"],
  tasks: ["title", "employee_id", "due_date", "estimated_hours", "status"],
  documents: ["name", "classification", "created_at"],
  notifications: ["title", "body", "read_at"],
  audit: ["action", "entity_type", "entity_id", "created_at"],
  events: ["kind", "entity_id", "created_at"],
  support_tickets: ["subject", "status", "created_at"],
  sync_runs: ["status", "records", "attempts", "error", "created_at"],
};
