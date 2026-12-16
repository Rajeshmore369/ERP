-- =====================================================================
-- 0036_online_courses.sql
-- Reason:
-- 1. Add targeted indexes on external_learner, lms_enrollment, and lms_course
--    to accelerate public course catalogue lookups by public_slug, external
--    learner directory/sign-up/sign-in queries, and external learner enrollment
--    rosters for Prompt 30 (Online courses - public).
-- 2. Register all online_courses.* permissions in the platform permission
--    catalog (lms_course, external_learner, lms_enrollment, and settings).
-- =====================================================================

CREATE INDEX IF NOT EXISTS idx_external_learner_inst_created
  ON external_learner (institution_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_lms_enrollment_external_learner
  ON lms_enrollment (external_learner_id)
  WHERE external_learner_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_lms_course_public_slug
  ON lms_course (public_slug)
  WHERE public_slug IS NOT NULL;

INSERT INTO permission (module, action, code) VALUES
  ('online_courses.lms_course', 'view', 'online_courses.lms_course.view'),
  ('online_courses.lms_course', 'create', 'online_courses.lms_course.create'),
  ('online_courses.lms_course', 'update', 'online_courses.lms_course.update'),
  ('online_courses.lms_course', 'delete', 'online_courses.lms_course.delete'),
  ('online_courses.lms_course', 'export', 'online_courses.lms_course.export'),
  ('online_courses.lms_course', 'import', 'online_courses.lms_course.import'),

  ('online_courses.external_learner', 'view', 'online_courses.external_learner.view'),
  ('online_courses.external_learner', 'create', 'online_courses.external_learner.create'),
  ('online_courses.external_learner', 'update', 'online_courses.external_learner.update'),
  ('online_courses.external_learner', 'delete', 'online_courses.external_learner.delete'),
  ('online_courses.external_learner', 'export', 'online_courses.external_learner.export'),
  ('online_courses.external_learner', 'import', 'online_courses.external_learner.import'),

  ('online_courses.lms_enrollment', 'view', 'online_courses.lms_enrollment.view'),
  ('online_courses.lms_enrollment', 'create', 'online_courses.lms_enrollment.create'),
  ('online_courses.lms_enrollment', 'update', 'online_courses.lms_enrollment.update'),
  ('online_courses.lms_enrollment', 'delete', 'online_courses.lms_enrollment.delete'),
  ('online_courses.lms_enrollment', 'export', 'online_courses.lms_enrollment.export'),
  ('online_courses.lms_enrollment', 'import', 'online_courses.lms_enrollment.import'),

  ('online_courses.settings', 'configure', 'online_courses.settings.configure')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
