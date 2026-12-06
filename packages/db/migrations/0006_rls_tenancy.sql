-- 05: give every tenant table its own institution_id so row-level security can isolate colleges.
-- Tables that were only scoped through a parent (fee_invoice -> student -> person) get a direct column.
-- The default fills it from the transaction's tenant setting, so application inserts never pass it.

CREATE OR REPLACE FUNCTION app_current_institution() RETURNS BIGINT
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.institution_id', true), '')::BIGINT
$$;

DO $$
DECLARE
  t TEXT;
  -- platform-wide tables: no tenant column
  global_tables TEXT[] := ARRAY['institution','module_catalog','platform_operator','permission',
                                'accreditation_framework','accreditation_metric','lookup_list',
                                'platform_announcement','lms_collaboration_request','_migrations'];
  -- NULL institution_id = shared platform row
  shared_tables TEXT[] := ARRAY['role_permission','webhook_event','report_definition'];
BEGIN
  FOR t IN
    SELECT tb.table_name FROM information_schema.tables tb
    WHERE tb.table_schema = 'public' AND tb.table_type = 'BASE TABLE'
      AND tb.table_name <> ALL (global_tables)
      AND NOT EXISTS (SELECT 1 FROM information_schema.columns c
                      WHERE c.table_schema = 'public' AND c.table_name = tb.table_name
                        AND c.column_name = 'institution_id')
  LOOP
    IF t = ANY (shared_tables) THEN
      EXECUTE format('ALTER TABLE %I ADD COLUMN institution_id BIGINT DEFAULT app_current_institution() REFERENCES institution(id)', t);
    ELSE
      EXECUTE format('ALTER TABLE %I ADD COLUMN institution_id BIGINT NOT NULL DEFAULT app_current_institution() REFERENCES institution(id)', t);
    END IF;
    EXECUTE format('CREATE INDEX ON %I (institution_id)', t);
  END LOOP;

  -- tables that already had the column get the same default
  FOR t IN
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables tb ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name
    WHERE c.table_schema = 'public' AND c.column_name = 'institution_id'
      AND tb.table_type = 'BASE TABLE' AND c.column_default IS NULL
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN institution_id SET DEFAULT app_current_institution()', t);
  END LOOP;
END $$;
-- 06: row-level security. The API connects as app_tenant and sets app.institution_id per transaction;
-- every tenant row outside that college is invisible and cannot be written.
-- app_platform (operator console, background jobs) has BYPASSRLS. The two roles are created here if missing.

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_tenant') THEN CREATE ROLE app_tenant NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_platform') THEN CREATE ROLE app_platform NOLOGIN BYPASSRLS; END IF;
END $$;

DO $$
DECLARE
  t TEXT;
  nullable_tables TEXT[] := ARRAY['role','feedback_type','integration_account','role_permission','webhook_event','report_definition'];
BEGIN
  FOR t IN
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables tb ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name
    WHERE c.table_schema = 'public' AND c.column_name = 'institution_id' AND tb.table_type = 'BASE TABLE'
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    IF t = ANY (nullable_tables) THEN
      EXECUTE format($p$CREATE POLICY tenant_isolation ON %I
        USING (institution_id = app_current_institution() OR institution_id IS NULL)
        WITH CHECK (institution_id = app_current_institution())$p$, t);
    ELSE
      EXECUTE format($p$CREATE POLICY tenant_isolation ON %I
        USING (institution_id = app_current_institution())
        WITH CHECK (institution_id = app_current_institution())$p$, t);
    END IF;
  END LOOP;
END $$;

ALTER TABLE institution ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON institution;
CREATE POLICY tenant_isolation ON institution USING (id = app_current_institution());

-- Institute collaboration requests are visible to the sending and the receiving college.
ALTER TABLE lms_collaboration_request ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS collaboration_parties ON lms_collaboration_request;
CREATE POLICY collaboration_parties ON lms_collaboration_request
  USING (app_current_institution() IN (sender_institution_id, receiver_institution_id))
  WITH CHECK (app_current_institution() IN (sender_institution_id, receiver_institution_id));

-- Find the college for a request's hostname before any tenant is set.
CREATE OR REPLACE FUNCTION resolve_tenant(p_host TEXT)
RETURNS TABLE (institution_id BIGINT, institution_type TEXT, institution_status TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT i.id, i.type, i.status
  FROM tenant_domain d JOIN institution i ON i.id = d.institution_id
  WHERE d.hostname = lower(p_host)::citext
$$;
REVOKE ALL ON FUNCTION resolve_tenant(TEXT) FROM PUBLIC;

-- Grants
GRANT USAGE ON SCHEMA public TO app_tenant, app_platform;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_tenant, app_platform;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_tenant, app_platform;
GRANT EXECUTE ON FUNCTION resolve_tenant(TEXT), app_current_institution() TO app_tenant, app_platform;

-- Colleges read but never change platform-owned data
REVOKE INSERT, UPDATE, DELETE ON institution, module_catalog, platform_operator, permission,
  accreditation_framework, accreditation_metric, tenant_module, tenant_subscription,
  tenant_domain, integration_account, lookup_list, platform_announcement FROM app_tenant;
REVOKE SELECT ON platform_operator, tenant_subscription FROM app_tenant;