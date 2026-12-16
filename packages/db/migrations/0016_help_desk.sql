-- =====================================================================
-- 0016_help_desk.sql
-- Reason: Register all help_desk module permissions in the permission
-- catalog (support_ticket, module_training_session, helpdesk_coordinator,
-- referral CRUD/export/import, and settings.configure).
-- All tables (support_ticket, module_training_session, helpdesk_coordinator,
-- referral, module_setting, document_template, import_job, export_job)
-- already exist in schema_v2.sql with tenant_isolation RLS enabled.
-- =====================================================================

INSERT INTO permission (module, action, code) VALUES
  ('help_desk.support_ticket', 'view', 'help_desk.support_ticket.view'),
  ('help_desk.support_ticket', 'create', 'help_desk.support_ticket.create'),
  ('help_desk.support_ticket', 'update', 'help_desk.support_ticket.update'),
  ('help_desk.support_ticket', 'delete', 'help_desk.support_ticket.delete'),
  ('help_desk.support_ticket', 'export', 'help_desk.support_ticket.export'),
  ('help_desk.support_ticket', 'import', 'help_desk.support_ticket.import'),

  ('help_desk.module_training_session', 'view', 'help_desk.module_training_session.view'),
  ('help_desk.module_training_session', 'create', 'help_desk.module_training_session.create'),
  ('help_desk.module_training_session', 'update', 'help_desk.module_training_session.update'),
  ('help_desk.module_training_session', 'delete', 'help_desk.module_training_session.delete'),
  ('help_desk.module_training_session', 'export', 'help_desk.module_training_session.export'),
  ('help_desk.module_training_session', 'import', 'help_desk.module_training_session.import'),

  ('help_desk.helpdesk_coordinator', 'view', 'help_desk.helpdesk_coordinator.view'),
  ('help_desk.helpdesk_coordinator', 'create', 'help_desk.helpdesk_coordinator.create'),
  ('help_desk.helpdesk_coordinator', 'update', 'help_desk.helpdesk_coordinator.update'),
  ('help_desk.helpdesk_coordinator', 'delete', 'help_desk.helpdesk_coordinator.delete'),
  ('help_desk.helpdesk_coordinator', 'export', 'help_desk.helpdesk_coordinator.export'),
  ('help_desk.helpdesk_coordinator', 'import', 'help_desk.helpdesk_coordinator.import'),

  ('help_desk.referral', 'view', 'help_desk.referral.view'),
  ('help_desk.referral', 'create', 'help_desk.referral.create'),
  ('help_desk.referral', 'update', 'help_desk.referral.update'),
  ('help_desk.referral', 'delete', 'help_desk.referral.delete'),
  ('help_desk.referral', 'export', 'help_desk.referral.export'),
  ('help_desk.referral', 'import', 'help_desk.referral.import'),

  ('help_desk.settings', 'configure', 'help_desk.settings.configure')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
