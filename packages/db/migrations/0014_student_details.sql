-- =====================================================================
-- 0014_student_details.sql
-- Reason: Register all student_details module permissions in the
-- permission catalog (all 5 module-owned tables: guardian,
-- student_subgroup, student_subgroup_member, student_diary_entry,
-- student_enrollment, plus shared student directory/import/export,
-- communication history message actions, and settings configure/approve).
-- All tables and columns already exist in schema_v2.sql with RLS enabled.
-- =====================================================================

INSERT INTO permission (module, action, code) VALUES
  ('student_details.guardian', 'view', 'student_details.guardian.view'),
  ('student_details.guardian', 'create', 'student_details.guardian.create'),
  ('student_details.guardian', 'update', 'student_details.guardian.update'),
  ('student_details.guardian', 'delete', 'student_details.guardian.delete'),
  ('student_details.guardian', 'export', 'student_details.guardian.export'),

  ('student_details.student_subgroup', 'view', 'student_details.student_subgroup.view'),
  ('student_details.student_subgroup', 'create', 'student_details.student_subgroup.create'),
  ('student_details.student_subgroup', 'update', 'student_details.student_subgroup.update'),
  ('student_details.student_subgroup', 'delete', 'student_details.student_subgroup.delete'),
  ('student_details.student_subgroup', 'export', 'student_details.student_subgroup.export'),

  ('student_details.student_subgroup_member', 'view', 'student_details.student_subgroup_member.view'),
  ('student_details.student_subgroup_member', 'create', 'student_details.student_subgroup_member.create'),
  ('student_details.student_subgroup_member', 'update', 'student_details.student_subgroup_member.update'),
  ('student_details.student_subgroup_member', 'delete', 'student_details.student_subgroup_member.delete'),
  ('student_details.student_subgroup_member', 'export', 'student_details.student_subgroup_member.export'),

  ('student_details.student_diary_entry', 'view', 'student_details.student_diary_entry.view'),
  ('student_details.student_diary_entry', 'create', 'student_details.student_diary_entry.create'),
  ('student_details.student_diary_entry', 'update', 'student_details.student_diary_entry.update'),
  ('student_details.student_diary_entry', 'delete', 'student_details.student_diary_entry.delete'),
  ('student_details.student_diary_entry', 'export', 'student_details.student_diary_entry.export'),

  ('student_details.student_enrollment', 'view', 'student_details.student_enrollment.view'),
  ('student_details.student_enrollment', 'create', 'student_details.student_enrollment.create'),
  ('student_details.student_enrollment', 'update', 'student_details.student_enrollment.update'),
  ('student_details.student_enrollment', 'delete', 'student_details.student_enrollment.delete'),
  ('student_details.student_enrollment', 'export', 'student_details.student_enrollment.export'),

  ('student_details.student', 'view', 'student_details.student.view'),
  ('student_details.student', 'create', 'student_details.student.create'),
  ('student_details.student', 'update', 'student_details.student.update'),
  ('student_details.student', 'delete', 'student_details.student.delete'),
  ('student_details.student', 'export', 'student_details.student.export'),
  ('student_details.student', 'import', 'student_details.student.import'),

  ('student_details.message', 'view', 'student_details.message.view'),
  ('student_details.message', 'create', 'student_details.message.create'),
  ('student_details.message', 'export', 'student_details.message.export'),

  ('student_details.settings', 'configure', 'student_details.settings.configure'),
  ('student_details.settings', 'approve', 'student_details.settings.approve')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
