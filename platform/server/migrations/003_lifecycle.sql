CREATE TABLE platform_audit (id uuid PRIMARY KEY, actor_id uuid NOT NULL REFERENCES users(id), action text NOT NULL, organization_hash text NOT NULL, details jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE deletion_requests (id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id), tenant_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE, status text NOT NULL DEFAULT 'requested', created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE mail_outbox ADD COLUMN claimed_at timestamptz;
