-- =====================================================================
-- 0015_notice_board.sql
-- Reason: Register all notice_board module permissions in the permission
-- catalog (notice CRUD/export/import/approve, notice_recipient CRUD/export,
-- and settings configure/approve).
-- All tables (notice, notice_recipient, lookup_value, access_grant,
-- approver_assignment, workflow_*, notification, device_token, message,
-- document_template) already exist in schema_v2.sql with RLS enabled.
-- =====================================================================

INSERT INTO permission (module, action, code) VALUES
  ('notice_board.notice', 'view', 'notice_board.notice.view'),
  ('notice_board.notice', 'create', 'notice_board.notice.create'),
  ('notice_board.notice', 'update', 'notice_board.notice.update'),
  ('notice_board.notice', 'delete', 'notice_board.notice.delete'),
  ('notice_board.notice', 'export', 'notice_board.notice.export'),
  ('notice_board.notice', 'import', 'notice_board.notice.import'),
  ('notice_board.notice', 'approve', 'notice_board.notice.approve'),

  ('notice_board.notice_recipient', 'view', 'notice_board.notice_recipient.view'),
  ('notice_board.notice_recipient', 'create', 'notice_board.notice_recipient.create'),
  ('notice_board.notice_recipient', 'update', 'notice_board.notice_recipient.update'),
  ('notice_board.notice_recipient', 'delete', 'notice_board.notice_recipient.delete'),
  ('notice_board.notice_recipient', 'export', 'notice_board.notice_recipient.export'),

  ('notice_board.settings', 'configure', 'notice_board.settings.configure'),
  ('notice_board.settings', 'approve', 'notice_board.settings.approve')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
