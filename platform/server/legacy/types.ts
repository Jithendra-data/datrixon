// Narrow migration contract for the unchanged risk and health functions from CRM d841cd6.
export type Score = {
  score: number;
  factors: { label: string; points: number; source: string }[];
  method: string;
};
export type Account = { id: string };
export type Opportunity = {
  id: string;
  account_id: string;
  stage_id: string;
  stage_entered_at: string;
  next_action: string;
  close_date: string;
  close_date_changes: number;
};
export type Dataset = {
  activities: {
    id: string;
    account_id: string;
    opportunity_id?: string;
    occurred_at: string;
    kind: string;
  }[];
  cases: {
    id: string;
    account_id: string;
    severity: string;
    status: string;
    subject: string;
  }[];
  tasks: { id: string; account_id: string; status: string; due_date: string }[];
  stakeholders: { opportunity_id: string }[];
};
