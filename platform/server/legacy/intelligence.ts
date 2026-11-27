import type { Dataset, Opportunity, Score, Account } from "./types.ts";
export const DAY = 86400000;
export function daysSince(date: string, now = new Date()) {
  return Math.max(0, Math.floor((now.getTime() - Date.parse(date)) / DAY));
}
export const isOpen = (o: Opportunity) => !["won", "lost"].includes(o.stage_id);
export function lastContact(
  d: Dataset,
  accountId: string,
  opportunityId?: string,
  now = new Date(),
) {
  return d.activities
    .filter(
      (a) =>
        a.account_id === accountId &&
        Date.parse(a.occurred_at) <= now.getTime() &&
        (!opportunityId || a.opportunity_id === opportunityId) &&
        ["email", "call", "meeting"].includes(a.kind),
    )
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))[0];
}
export function risk(o: Opportunity, d: Dataset, now = new Date()): Score {
  if (!isOpen(o))
    return { score: 0, factors: [], method: "rule-based / risk-v1" };
  const factors: Score["factors"] = [];
  const contact = lastContact(d, o.account_id, o.id, now);
  const quiet = contact ? daysSince(contact.occurred_at, now) : null;
  if (quiet === null || quiet >= 14)
    factors.push({
      label:
        quiet === null
          ? "No recorded customer contact"
          : `${quiet} days without customer contact`,
      points: quiet === null || quiet >= 30 ? 30 : 20,
      source: contact ? `activities:${contact.id}` : `opportunities:${o.id}`,
    });
  if (daysSince(o.stage_entered_at, now) > 30)
    factors.push({
      label: `${daysSince(o.stage_entered_at, now)} days in current stage`,
      points: 15,
      source: `opportunities:${o.id}`,
    });
  if (!o.next_action)
    factors.push({
      label: "No next action recorded",
      points: 15,
      source: `opportunities:${o.id}`,
    });
  const closeDays = Math.ceil(
    (Date.parse(o.close_date + "T23:59:59Z") - now.getTime()) / DAY,
  );
  if (closeDays < 0)
    factors.push({
      label: "Close date has passed",
      points: 20,
      source: `opportunities:${o.id}`,
    });
  else if (closeDays <= 14 && (quiet === null || quiet >= 14))
    factors.push({
      label: "Closing within 14 days with stale engagement",
      points: 10,
      source: `opportunities:${o.id}`,
    });
  if (o.close_date_changes >= 2)
    factors.push({
      label: `Close date moved ${o.close_date_changes} times`,
      points: 10,
      source: `opportunities:${o.id}`,
    });
  const urgent = d.cases.find(
    (c) =>
      c.account_id === o.account_id &&
      c.severity === "critical" &&
      c.status !== "resolved",
  );
  if (urgent)
    factors.push({
      label: "Unresolved critical support case",
      points: 15,
      source: `cases:${urgent.id}`,
    });
  if (d.stakeholders.filter((s) => s.opportunity_id === o.id).length < 2)
    factors.push({
      label: "Fewer than two documented stakeholders",
      points: 10,
      source: `opportunities:${o.id}`,
    });
  return {
    score: Math.min(
      100,
      factors.reduce((s, f) => s + f.points, 0),
    ),
    factors,
    method: "rule-based / risk-v1; not a probability",
  };
}
export function health(a: Account, d: Dataset, now = new Date()): Score {
  const factors: Score["factors"] = [];
  const last = lastContact(d, a.id, undefined, now);
  const quiet = last ? daysSince(last.occurred_at, now) : 999;
  if (quiet >= 14)
    factors.push({
      label: last
        ? `${quiet} days without customer interaction`
        : "No recorded interaction",
      points: quiet >= 30 ? 35 : 20,
      source: last ? `activities:${last.id}` : `accounts:${a.id}`,
    });
  for (const c of d.cases.filter(
    (c) => c.account_id === a.id && c.status !== "resolved",
  ))
    factors.push({
      label: `${c.severity} case: ${c.subject}`,
      points: c.severity === "critical" ? 25 : 8,
      source: `cases:${c.id}`,
    });
  const overdue = d.tasks.filter(
    (t) =>
      t.account_id === a.id &&
      t.status !== "completed" &&
      t.due_date < now.toISOString().slice(0, 10),
  );
  if (overdue.length)
    factors.push({
      label: `${overdue.length} overdue follow-up tasks`,
      points: Math.min(15, overdue.length * 5),
      source: `tasks:${overdue[0].id}`,
    });
  const recent = d.activities.filter(
    (x) =>
      x.account_id === a.id &&
      Date.parse(x.occurred_at) <= now.getTime() &&
      daysSince(x.occurred_at, now) <= 30,
  ).length;
  const prior = d.activities.filter(
    (x) =>
      x.account_id === a.id &&
      daysSince(x.occurred_at, now) > 30 &&
      daysSince(x.occurred_at, now) <= 60,
  ).length;
  if (prior > 2 && recent < prior / 2)
    factors.push({
      label: `Engagement declined from ${prior} to ${recent} interactions across consecutive 30-day windows`,
      points: 15,
      source: `accounts:${a.id}`,
    });
  return {
    score: Math.max(0, 100 - factors.reduce((s, f) => s + f.points, 0)),
    factors,
    method:
      "rule-based / health-v1; excludes unavailable adoption and sentiment inference",
  };
}
