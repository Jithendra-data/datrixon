CREATE TABLE rate_limits (key text PRIMARY KEY, count integer NOT NULL, expires_at timestamptz NOT NULL);
CREATE INDEX rate_limits_expiry ON rate_limits(expires_at);
CREATE INDEX order_customer ON orders(tenant_id,customer_id);
CREATE INDEX order_line_order ON order_lines(tenant_id,order_id);
CREATE INDEX opportunity_stage ON opportunities(tenant_id,stage);
CREATE INDEX shipment_status ON shipments(tenant_id,status);
CREATE INDEX event_processing ON events(tenant_id,processed_at);
