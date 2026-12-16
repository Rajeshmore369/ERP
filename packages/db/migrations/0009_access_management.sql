-- =====================================================================
-- 0009_access_management.sql
-- Reason: Add session_revoked_at to app_user so locking a user login
-- immediately invalidates previously issued JWTs in AuthGuard.
-- Also registers all access_management permissions in the permission catalog.
-- =====================================================================

ALTER TABLE app_user ADD COLUMN IF NOT EXISTS session_revoked_at TIMESTAMPTZ;

INSERT INTO permission (module, action, code) VALUES
  ('access_management.user_module_access', 'view', 'access_management.user_module_access.view'),
  ('access_management.user_module_access', 'create', 'access_management.user_module_access.create'),
  ('access_management.user_module_access', 'update', 'access_management.user_module_access.update'),
  ('access_management.user_module_access', 'delete', 'access_management.user_module_access.delete'),
  ('access_management.user_module_access', 'export', 'access_management.user_module_access.export'),
  ('access_management.access_lock', 'view', 'access_management.access_lock.view'),
  ('access_management.access_lock', 'create', 'access_management.access_lock.create'),
  ('access_management.access_lock', 'update', 'access_management.access_lock.update'),
  ('access_management.access_lock', 'delete', 'access_management.access_lock.delete'),
  ('access_management.access_lock', 'export', 'access_management.access_lock.export'),
  ('access_management.api_secret_key', 'view', 'access_management.api_secret_key.view'),
  ('access_management.api_secret_key', 'create', 'access_management.api_secret_key.create'),
  ('access_management.api_secret_key', 'update', 'access_management.api_secret_key.update'),
  ('access_management.api_secret_key', 'delete', 'access_management.api_secret_key.delete'),
  ('access_management.api_secret_key', 'export', 'access_management.api_secret_key.export'),
  ('access_management.api_allowed_origin', 'view', 'access_management.api_allowed_origin.view'),
  ('access_management.api_allowed_origin', 'create', 'access_management.api_allowed_origin.create'),
  ('access_management.api_allowed_origin', 'update', 'access_management.api_allowed_origin.update'),
  ('access_management.api_allowed_origin', 'delete', 'access_management.api_allowed_origin.delete'),
  ('access_management.api_allowed_origin', 'export', 'access_management.api_allowed_origin.export'),
  ('access_management.settings', 'configure', 'access_management.settings.configure')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
