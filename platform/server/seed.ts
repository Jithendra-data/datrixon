import type { Sql } from "./db.ts";
import { id, dateAfter, token, type Actor, audit } from "./core.ts";
import { newOrder, newPurchase, createRecord } from "./domain.ts";
import { evaluate } from "./intelligence.ts";
export async function seed(sql: Sql, actor: Actor) {
  const a = { ...actor, role: "owner" };
  const warehouses = [
    { id: id(), name: "Denver distribution center", location: "Denver, CO" },
    { id: id(), name: "Front Range cross-dock", location: "Fort Collins, CO" },
  ];
  for (const w of warehouses)
    await sql.query(
      "INSERT INTO warehouses(tenant_id,id,name,location) VALUES($1,$2,$3,$4)",
      [a.tenant_id, w.id, w.name, w.location],
    );
  const suppliers = [];
  for (const [name, days] of [
    ["Alpine Components", 7],
    ["Mesa Industrial", 4],
    ["Summit Packaging", 10],
  ] as const) {
    const r = await createRecord(sql, a, "suppliers", {
      name,
      email: name.toLowerCase().replaceAll(" ", "") + "@example.invalid",
      lead_days: days,
    });
    suppliers.push(r);
  }
  const products = [];
  for (const [i, name] of [
    "Precision valve kit",
    "Warehouse scanner",
    "Safety seal pack",
    "Industrial filter",
    "Control relay",
    "Packing sleeve",
    "Hydraulic fitting",
    "Sensor module",
    "Pallet wrap",
    "Service coupling",
  ].entries()) {
    const r = await createRecord(sql, a, "products", {
      name,
      sku: "DX-" + String(100 + i),
      supplier_id: suppliers[i % 3].id,
      unit_price_cents: 2500 + i * 1700,
      unit_cost_cents: 1400 + i * 900,
      reorder_point: 15,
    });
    products.push(r);
    for (const [j, w] of warehouses.entries())
      await sql.query(
        "INSERT INTO inventory(tenant_id,product_id,warehouse_id,on_hand) VALUES($1,$2,$3,$4)",
        [
          a.tenant_id,
          r.id,
          w.id,
          j === 0 ? (i === 0 ? 8 : i === 1 ? 6 : 60 + i * 3) : 20 + i,
        ],
      );
  }
  const employees = [];
  for (const [name, department, title] of [
    ["Taylor Morgan", "Sales", "Account lead"],
    ["Avery Chen", "Purchasing", "Buyer"],
    ["Jordan Ellis", "Warehouse", "Fulfillment lead"],
    ["Casey Rivera", "Logistics", "Delivery coordinator"],
  ])
    employees.push(
      await createRecord(sql, a, "employees", {
        name,
        department,
        title,
        capacity_hours: 40,
      }),
    );
  const campaigns = [];
  for (const [name, channel, budget] of [
    ["Autumn distributor outreach", "email", 180000],
    ["Front Range industry day", "event", 350000],
    ["Partner referral network", "referral", 80000],
  ] as const)
    campaigns.push(
      await createRecord(sql, a, "campaigns", {
        name,
        channel,
        budget_cents: budget,
        status: "active",
      }),
    );
  const names = [
    "Juniper Supply Co.",
    "Clearwater Equipment",
    "Copperline Fabrication",
    "Aspen Field Services",
    "Highland Machine Works",
    "Canyon Retail Group",
    "Northstar Maintenance",
    "Silver Creek Packaging",
    "Ridgeline Foods",
    "Blue Mesa Hardware",
    "Pineworks Distribution",
    "Westward Instruments",
  ];
  const customers = [];
  for (const [i, name] of names.entries()) {
    const customer = await createRecord(sql, a, "customers", {
      name,
      email: "operations" + i + "@example.invalid",
      industry: i % 2 ? "Manufacturing" : "Distribution",
      segment: i < 3 ? "Strategic" : "Growth",
    });
    customers.push(customer);
    const opportunity = await createRecord(sql, a, "opportunities", {
      customer_id: customer.id,
      campaign_id: campaigns[i % 3].id,
      name: name.split(" ")[0] + " replenishment program",
      amount_cents: 240000 + i * 87500,
      close_date: dateAfter(i - 3),
      next_action: i % 3 ? "Confirm delivery window" : "",
      stage: ["qualified", "discovery", "proposal", "negotiation"][i % 4],
    });
    if (i < 8) {
      const order = await newOrder(sql, a, {
        customer_id: customer.id,
        opportunity_id: i < 3 ? opportunity.id : null,
        campaign_id: campaigns[i % 3].id,
        warehouse_id: warehouses[0].id,
        promised_date: dateAfter(i < 2 ? 2 : 7 + i),
        lines: [
          { product_id: products[i % 10].id, quantity: i < 2 ? 35 : 8 + i },
          {
            product_id: products[i >= 4 ? ((i + 2) % 8) + 2 : (i + 3) % 10].id,
            quantity: 4 + i,
          },
        ],
      });
      if (i >= 4) {
        const lines = (
          await sql.query(
            "SELECT * FROM order_lines WHERE tenant_id=$1 AND order_id=$2",
            [a.tenant_id, order.id],
          )
        ).rows;
        for (const l of lines)
          await sql.query(
            "UPDATE inventory SET on_hand=on_hand-$4 WHERE tenant_id=$1 AND product_id=$2 AND warehouse_id=$3",
            [a.tenant_id, l.product_id, warehouses[0].id, l.quantity],
          );
        await sql.query(
          "UPDATE orders SET status='shipped',version=2 WHERE tenant_id=$1 AND id=$2",
          [a.tenant_id, order.id],
        );
        const shipment = id();
        await sql.query(
          "INSERT INTO shipments(tenant_id,id,order_id,carrier,tracking_number,status,estimated_date,cost_cents) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
          [
            a.tenant_id,
            shipment,
            order.id,
            "Sandbox Ground",
            "SIM-" + token().slice(0, 10),
            i === 4 ? "delayed" : "in_transit",
            dateAfter(i === 4 ? 12 : 4),
            2290 + i * 100,
          ],
        );
        await sql.query(
          "INSERT INTO invoices(tenant_id,id,order_id,reference,amount_cents,paid_cents,status,due_date) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
          [
            a.tenant_id,
            id(),
            order.id,
            "INV-DEMO-" + i,
            order.total_cents,
            i === 6 ? order.total_cents : 0,
            i === 6 ? "paid" : "open",
            dateAfter(i === 5 ? -4 : 30),
          ],
        );
      }
    }
    await sql.query(
      "INSERT INTO activities(tenant_id,id,customer_id,actor_id,kind,summary,created_at) VALUES($1,$2,$3,$4,'call',$5,now()-($6::int*interval '1 day'))",
      [
        a.tenant_id,
        id(),
        customer.id,
        a.user_id,
        i % 3
          ? "Discussed restocking needs and lead times."
          : "Awaiting confirmation of delivery commitments.",
        i % 3 === 0 ? 24 : i,
      ],
    );
    if (i < 6)
      await createRecord(sql, a, "tasks", {
        customer_id: customer.id,
        employee_id: employees[i % 4].id,
        title: [
          "Confirm supplier arrival",
          "Review delivery commitment",
          "Prepare customer follow-up",
        ][i % 3],
        due_date: dateAfter(i - 2),
        estimated_hours: 2 + i,
      });
  }
  await newPurchase(sql, a, {
    supplier_id: suppliers[0].id,
    warehouse_id: warehouses[0].id,
    expected_date: dateAfter(7),
    lines: [{ product_id: products[0].id, quantity: 12 }],
  });
  await createRecord(sql, a, "documents", {
    name: "Wholesale operating playbook",
    body: "Synthetic Northline Distribution scenario. Inventory is checked before allocation. Purchase recommendations need independent approval. Carrier results are simulated. Cash payments are manual ledger entries.",
    classification: "internal",
  });
  await sql.query(
    "INSERT INTO connections(tenant_id,id,provider,label,config,state) VALUES($1,$2,'carrier_simulator','Synthetic carrier sandbox','{}','simulated')",
    [a.tenant_id, id()],
  );
  await audit(sql, a, "seeded", "organization", a.tenant_id, {
    synthetic: true,
  });
  for (const dataset of [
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
  ])
    await sql.query(
      "INSERT INTO source_observations(tenant_id,dataset,source) VALUES($1,$2,'synthetic seeded source') ON CONFLICT(tenant_id,dataset) DO UPDATE SET observed_at=now(),source=EXCLUDED.source",
      [a.tenant_id, dataset],
    );
  await evaluate(sql, a);
}
