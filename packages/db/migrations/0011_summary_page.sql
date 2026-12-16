-- =====================================================================
-- 0011_summary_page.sql
-- Reason: Register all Summary Page permissions under module code
-- 'workspace' (notice, event, class_session, leave_request,
-- recognition_post, activity_point, institution_profile, plus approve
-- and import actions). All underlying tables and columns already exist
-- in schema_v2.sql.
-- =====================================================================

INSERT INTO permission (module, action, code) VALUES
  ('workspace.notice', 'view', 'workspace.notice.view'),
  ('workspace.notice', 'create', 'workspace.notice.create'),
  ('workspace.notice', 'update', 'workspace.notice.update'),
  ('workspace.notice', 'delete', 'workspace.notice.delete'),
  ('workspace.notice', 'export', 'workspace.notice.export'),
  ('workspace.notice', 'import', 'workspace.notice.import'),
  ('workspace.notice', 'approve', 'workspace.notice.approve'),

  ('workspace.event', 'view', 'workspace.event.view'),
  ('workspace.event', 'create', 'workspace.event.create'),
  ('workspace.event', 'update', 'workspace.event.update'),
  ('workspace.event', 'delete', 'workspace.event.delete'),
  ('workspace.event', 'export', 'workspace.event.export'),
  ('workspace.event', 'import', 'workspace.event.import'),
  ('workspace.event', 'approve', 'workspace.event.approve'),

  ('workspace.class_session', 'view', 'workspace.class_session.view'),
  ('workspace.class_session', 'create', 'workspace.class_session.create'),
  ('workspace.class_session', 'update', 'workspace.class_session.update'),
  ('workspace.class_session', 'delete', 'workspace.class_session.delete'),
  ('workspace.class_session', 'export', 'workspace.class_session.export'),
  ('workspace.class_session', 'import', 'workspace.class_session.import'),

  ('workspace.leave_request', 'view', 'workspace.leave_request.view'),
  ('workspace.leave_request', 'create', 'workspace.leave_request.create'),
  ('workspace.leave_request', 'update', 'workspace.leave_request.update'),
  ('workspace.leave_request', 'delete', 'workspace.leave_request.delete'),
  ('workspace.leave_request', 'export', 'workspace.leave_request.export'),
  ('workspace.leave_request', 'import', 'workspace.leave_request.import'),
  ('workspace.leave_request', 'approve', 'workspace.leave_request.approve'),

  ('workspace.recognition_post', 'view', 'workspace.recognition_post.view'),
  ('workspace.recognition_post', 'create', 'workspace.recognition_post.create'),
  ('workspace.recognition_post', 'update', 'workspace.recognition_post.update'),
  ('workspace.recognition_post', 'delete', 'workspace.recognition_post.delete'),
  ('workspace.recognition_post', 'export', 'workspace.recognition_post.export'),
  ('workspace.recognition_post', 'import', 'workspace.recognition_post.import'),
  ('workspace.recognition_post', 'approve', 'workspace.recognition_post.approve'),

  ('workspace.activity_point', 'view', 'workspace.activity_point.view'),
  ('workspace.activity_point', 'create', 'workspace.activity_point.create'),
  ('workspace.activity_point', 'update', 'workspace.activity_point.update'),
  ('workspace.activity_point', 'delete', 'workspace.activity_point.delete'),
  ('workspace.activity_point', 'export', 'workspace.activity_point.export'),
  ('workspace.activity_point', 'import', 'workspace.activity_point.import'),

  ('workspace.institution_profile', 'view', 'workspace.institution_profile.view'),
  ('workspace.institution_profile', 'create', 'workspace.institution_profile.create'),
  ('workspace.institution_profile', 'update', 'workspace.institution_profile.update'),
  ('workspace.institution_profile', 'delete', 'workspace.institution_profile.delete'),
  ('workspace.institution_profile', 'export', 'workspace.institution_profile.export'),

  ('workspace.settings', 'configure', 'workspace.settings.configure'),
  ('workspace.settings', 'approve', 'workspace.settings.approve')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
