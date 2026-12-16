-- =====================================================================
-- 0019_forms.sql
-- Reason: Register all forms module permissions in the permission
-- catalog across module-owned tables (form_category, form_assignment),
-- shared form builder tables (form_definition, form_response), and
-- settings configure/approve actions.
-- All tables (form_category, form_assignment, form_definition,
-- form_response, document_template, import_job, export_job) already
-- exist in schema_v2.sql with tenant_isolation RLS enabled, and
-- module_catalog already has ('forms', 'Forms', 'administration',
-- '{}', NULL, false).
-- =====================================================================

INSERT INTO permission (module, action, code) VALUES
  ('forms.form_category', 'view', 'forms.form_category.view'),
  ('forms.form_category', 'create', 'forms.form_category.create'),
  ('forms.form_category', 'update', 'forms.form_category.update'),
  ('forms.form_category', 'delete', 'forms.form_category.delete'),
  ('forms.form_category', 'export', 'forms.form_category.export'),
  ('forms.form_category', 'import', 'forms.form_category.import'),

  ('forms.form_assignment', 'view', 'forms.form_assignment.view'),
  ('forms.form_assignment', 'create', 'forms.form_assignment.create'),
  ('forms.form_assignment', 'update', 'forms.form_assignment.update'),
  ('forms.form_assignment', 'delete', 'forms.form_assignment.delete'),
  ('forms.form_assignment', 'export', 'forms.form_assignment.export'),
  ('forms.form_assignment', 'import', 'forms.form_assignment.import'),

  ('forms.form_definition', 'view', 'forms.form_definition.view'),
  ('forms.form_definition', 'create', 'forms.form_definition.create'),
  ('forms.form_definition', 'update', 'forms.form_definition.update'),
  ('forms.form_definition', 'delete', 'forms.form_definition.delete'),
  ('forms.form_definition', 'export', 'forms.form_definition.export'),

  ('forms.form_response', 'view', 'forms.form_response.view'),
  ('forms.form_response', 'create', 'forms.form_response.create'),
  ('forms.form_response', 'update', 'forms.form_response.update'),
  ('forms.form_response', 'delete', 'forms.form_response.delete'),
  ('forms.form_response', 'export', 'forms.form_response.export'),
  ('forms.form_response', 'approve', 'forms.form_response.approve'),

  ('forms.settings', 'configure', 'forms.settings.configure'),
  ('forms.settings', 'approve', 'forms.settings.approve')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
