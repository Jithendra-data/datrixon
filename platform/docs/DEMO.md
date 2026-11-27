# Product demonstration walkthrough

All Northline Distribution entities are synthetic. Example prices, payments, staffing, customer activity and delivery evidence are not real business records or results. A fresh demo has its own random organization, identities and session; no developer password is needed.

## Commitment loop

1. Start **Explore the working demo**. Commitment control shows open order value, deduplicated exposure, a heuristic pipeline and available inventory. Inspect the business cutoff and reconciliation status.
2. Review the precision-valve or scanner shortage. The recommendation states demand, available stock, inbound purchasing and impacted orders. Exposure is order value, not a probability of loss.
3. Open **Review evidence** and **Request independent review**. The request is recorded with the current evidence versions.
4. Use the explicitly simulated **Executive persona** in the demo banner to illustrate the second reviewer. Approve the request, return to the **Owner persona**, and execute the approved internal action. This creates a real local purchase-order record or task. These are demo identities, not proof of enterprise authentication or two independent humans.
5. Open **Purchasing**, receive an ordered PO and inspect the stock change. Evaluate commitment rules again. Fulfillment may still require other lines; the app will not allocate partially.
6. In **Sales orders**, allocate an order that has sufficient physical stock, then create a sandbox shipment. Stock is consumed and an invoice ledger entry is created in the same transaction.
7. In **Logistics**, record a synthetic delivery receipt. In **Finance**, record an invoice payment entry. No funds are transferred. A received return restores bounded stock and records a separate credit value.
8. Ask **What is at risk?**, **What is weighted pipeline?**, or **What stock is available?**. If operational events changed after the latest rule run, evaluate again before exposure is used. Open source provenance and Trust & evidence.

## Additional personas

The demo selector supports owner, executive, sales, purchasing, warehouse, logistics, finance, admin and analyst views. Sales receives four assigned synthetic customers; dependent records follow that assignment. Warehouse can allocate/receive and sees cost-restricted records. Finance can access invoice/payment information. Analyst is read-only. Switching demo personas is unavailable for real organizations and in production.

## Clean customer onboarding

Sign out, select **Create organization**, enter your own identity and organization name, and verify the one-time email. Local evaluation messages are accessible through the development-only **Local mail** panel; real hosting requires SMTP.

The new organization is empty. Import a customer CSV using the published column template, then add supplier, warehouse and catalog records. Create an actual invitation for a colleague, choose a role and accept through their email. A real recommendation approval requires a separate invited identity. The demo persona endpoint cannot elevate or switch a real customer's user.

Configure only authorized providers. The catalog distinguishes working local adapters, synthetic services, credential-dependent implementations and future specifications. No company systems, real email accounts, carrier accounts, payment service or AI provider are connected by this demonstration.

## Screenshots

Validated screenshots are stored in `docs/screenshots/` and included in the output bundle. They show the running local product at recorded desktop/mobile viewport sizes; they are not claims of public deployment or real customer outcomes.
