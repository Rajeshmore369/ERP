-- =====================================================================
-- 0012_personalise.sql
-- Reason: Register all personalise module permissions in the permission
-- catalog (user_preference CRUD/export/import and settings configure/approve).
-- Tables user_preference, person, app_user, stored_file, and document_template
-- already exist in schema_v2.sql with RLS enabled.
-- =====================================================================

INSERT INTO permission (module, action, code) VALUES
  ('personalise.user_preference', 'view', 'personalise.user_preference.view'),
  ('personalise.user_preference', 'create', 'personalise.user_preference.create'),
  ('personalise.user_preference', 'update', 'personalise.user_preference.update'),
  ('personalise.user_preference', 'delete', 'personalise.user_preference.delete'),
  ('personalise.user_preference', 'export', 'personalise.user_preference.export'),
  ('personalise.user_preference', 'import', 'personalise.user_preference.import'),
  ('personalise.settings', 'configure', 'personalise.settings.configure'),
  ('personalise.settings', 'approve', 'personalise.settings.approve')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
