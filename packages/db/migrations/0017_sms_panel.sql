-- =====================================================================
-- 0017_sms_panel.sql
-- Reason: Register all sms_panel module permissions in the permission
-- catalog (sms_sender_id CRUD/export/import and settings.configure/approve).
-- All tables (sms_sender_id, integration_account, message_template,
-- message, webhook_event, access_grant, module_setting, document_template)
-- already exist in schema_v2.sql with tenant_isolation RLS enabled, and
-- module_catalog already has ('sms_panel', 'SMS, email and WhatsApp',
-- 'engagement', '{}', NULL, false).
-- =====================================================================

INSERT INTO permission (module, action, code) VALUES
  ('sms_panel.sms_sender_id', 'view', 'sms_panel.sms_sender_id.view'),
  ('sms_panel.sms_sender_id', 'create', 'sms_panel.sms_sender_id.create'),
  ('sms_panel.sms_sender_id', 'update', 'sms_panel.sms_sender_id.update'),
  ('sms_panel.sms_sender_id', 'delete', 'sms_panel.sms_sender_id.delete'),
  ('sms_panel.sms_sender_id', 'export', 'sms_panel.sms_sender_id.export'),
  ('sms_panel.sms_sender_id', 'import', 'sms_panel.sms_sender_id.import'),

  ('sms_panel.settings', 'configure', 'sms_panel.settings.configure'),
  ('sms_panel.settings', 'approve', 'sms_panel.settings.approve')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
