-- =====================================================================
-- 0010_workspace.sql
-- Reason: Register all workspace module permissions in the permission
-- catalog (platform_announcement, bookmark, recognition_post, settings,
-- plus import and approval actions). All module-owned and shared tables
-- (platform_announcement, bookmark, recognition_post, notification,
-- module_setting) are already defined in schema_v2.sql.
-- =====================================================================

INSERT INTO permission (module, action, code) VALUES
  ('workspace.platform_announcement', 'view', 'workspace.platform_announcement.view'),
  ('workspace.platform_announcement', 'create', 'workspace.platform_announcement.create'),
  ('workspace.platform_announcement', 'update', 'workspace.platform_announcement.update'),
  ('workspace.platform_announcement', 'delete', 'workspace.platform_announcement.delete'),
  ('workspace.platform_announcement', 'export', 'workspace.platform_announcement.export'),
  ('workspace.bookmark', 'view', 'workspace.bookmark.view'),
  ('workspace.bookmark', 'create', 'workspace.bookmark.create'),
  ('workspace.bookmark', 'update', 'workspace.bookmark.update'),
  ('workspace.bookmark', 'delete', 'workspace.bookmark.delete'),
  ('workspace.bookmark', 'export', 'workspace.bookmark.export'),
  ('workspace.bookmark', 'import', 'workspace.bookmark.import'),
  ('workspace.recognition_post', 'view', 'workspace.recognition_post.view'),
  ('workspace.recognition_post', 'create', 'workspace.recognition_post.create'),
  ('workspace.recognition_post', 'update', 'workspace.recognition_post.update'),
  ('workspace.recognition_post', 'delete', 'workspace.recognition_post.delete'),
  ('workspace.recognition_post', 'export', 'workspace.recognition_post.export'),
  ('workspace.recognition_post', 'import', 'workspace.recognition_post.import'),
  ('workspace.recognition_post', 'approve', 'workspace.recognition_post.approve'),
  ('workspace.settings', 'configure', 'workspace.settings.configure'),
  ('workspace.settings', 'approve', 'workspace.settings.approve')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
