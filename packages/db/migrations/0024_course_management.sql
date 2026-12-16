-- =====================================================================
-- 0024_course_management.sql
-- Reason:
-- 1. All 11 tables used by Prompt 18 (course_management) already exist in
--    schema_v2.sql with exact columns and tenant RLS policies:
--    curriculum_course, course_group, course_group_item, offering_batch,
--    offering_batch_member, course_registration, offering_faculty,
--    skill, course_skill, course (shared), and course_offering (shared).
-- 2. Register all course_management.* permissions in the permission catalog
--    for every module-owned resource, bulk faculty import, exports, and
--    settings configuration.
-- =====================================================================

INSERT INTO permission (module, action, code) VALUES
  ('course_management.curriculum_course', 'view', 'course_management.curriculum_course.view'),
  ('course_management.curriculum_course', 'create', 'course_management.curriculum_course.create'),
  ('course_management.curriculum_course', 'update', 'course_management.curriculum_course.update'),
  ('course_management.curriculum_course', 'delete', 'course_management.curriculum_course.delete'),
  ('course_management.curriculum_course', 'export', 'course_management.curriculum_course.export'),

  ('course_management.course_group', 'view', 'course_management.course_group.view'),
  ('course_management.course_group', 'create', 'course_management.course_group.create'),
  ('course_management.course_group', 'update', 'course_management.course_group.update'),
  ('course_management.course_group', 'delete', 'course_management.course_group.delete'),
  ('course_management.course_group', 'export', 'course_management.course_group.export'),

  ('course_management.course_group_item', 'view', 'course_management.course_group_item.view'),
  ('course_management.course_group_item', 'create', 'course_management.course_group_item.create'),
  ('course_management.course_group_item', 'update', 'course_management.course_group_item.update'),
  ('course_management.course_group_item', 'delete', 'course_management.course_group_item.delete'),
  ('course_management.course_group_item', 'export', 'course_management.course_group_item.export'),

  ('course_management.offering_batch', 'view', 'course_management.offering_batch.view'),
  ('course_management.offering_batch', 'create', 'course_management.offering_batch.create'),
  ('course_management.offering_batch', 'update', 'course_management.offering_batch.update'),
  ('course_management.offering_batch', 'delete', 'course_management.offering_batch.delete'),
  ('course_management.offering_batch', 'export', 'course_management.offering_batch.export'),

  ('course_management.offering_batch_member', 'view', 'course_management.offering_batch_member.view'),
  ('course_management.offering_batch_member', 'create', 'course_management.offering_batch_member.create'),
  ('course_management.offering_batch_member', 'update', 'course_management.offering_batch_member.update'),
  ('course_management.offering_batch_member', 'delete', 'course_management.offering_batch_member.delete'),
  ('course_management.offering_batch_member', 'export', 'course_management.offering_batch_member.export'),

  ('course_management.course_registration', 'view', 'course_management.course_registration.view'),
  ('course_management.course_registration', 'create', 'course_management.course_registration.create'),
  ('course_management.course_registration', 'update', 'course_management.course_registration.update'),
  ('course_management.course_registration', 'delete', 'course_management.course_registration.delete'),
  ('course_management.course_registration', 'export', 'course_management.course_registration.export'),

  ('course_management.offering_faculty', 'view', 'course_management.offering_faculty.view'),
  ('course_management.offering_faculty', 'create', 'course_management.offering_faculty.create'),
  ('course_management.offering_faculty', 'update', 'course_management.offering_faculty.update'),
  ('course_management.offering_faculty', 'delete', 'course_management.offering_faculty.delete'),
  ('course_management.offering_faculty', 'export', 'course_management.offering_faculty.export'),
  ('course_management.offering_faculty', 'import', 'course_management.offering_faculty.import'),

  ('course_management.skill', 'view', 'course_management.skill.view'),
  ('course_management.skill', 'create', 'course_management.skill.create'),
  ('course_management.skill', 'update', 'course_management.skill.update'),
  ('course_management.skill', 'delete', 'course_management.skill.delete'),
  ('course_management.skill', 'export', 'course_management.skill.export'),

  ('course_management.course_skill', 'view', 'course_management.course_skill.view'),
  ('course_management.course_skill', 'create', 'course_management.course_skill.create'),
  ('course_management.course_skill', 'update', 'course_management.course_skill.update'),
  ('course_management.course_skill', 'delete', 'course_management.course_skill.delete'),
  ('course_management.course_skill', 'export', 'course_management.course_skill.export'),

  ('course_management.settings', 'configure', 'course_management.settings.configure')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
