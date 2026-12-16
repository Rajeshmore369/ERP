-- =====================================================================
-- 0025_syllabus.sql
-- Reason:
-- 1. Add additive ordering column course_outcome.seq SMALLINT NOT NULL DEFAULT 0
--    (matching learning_outcome.seq, syllabus_unit.seq, and syllabus_topic.seq)
--    required by Prompt 19 feature point "Academic Planning – CO Ordering
--    Feature (Faculty Access)" while keeping all existing columns unchanged.
-- 2. Register all syllabus.* permissions in the permission catalog for
--    syllabus_unit, syllabus_topic, syllabus_edit_access, learning_outcome,
--    course_outcome, imports, exports, and settings configuration.
-- =====================================================================

ALTER TABLE course_outcome
  ADD COLUMN IF NOT EXISTS seq SMALLINT NOT NULL DEFAULT 0;

INSERT INTO permission (module, action, code) VALUES
  ('syllabus.syllabus_unit', 'view', 'syllabus.syllabus_unit.view'),
  ('syllabus.syllabus_unit', 'create', 'syllabus.syllabus_unit.create'),
  ('syllabus.syllabus_unit', 'update', 'syllabus.syllabus_unit.update'),
  ('syllabus.syllabus_unit', 'delete', 'syllabus.syllabus_unit.delete'),
  ('syllabus.syllabus_unit', 'export', 'syllabus.syllabus_unit.export'),
  ('syllabus.syllabus_unit', 'import', 'syllabus.syllabus_unit.import'),

  ('syllabus.syllabus_topic', 'view', 'syllabus.syllabus_topic.view'),
  ('syllabus.syllabus_topic', 'create', 'syllabus.syllabus_topic.create'),
  ('syllabus.syllabus_topic', 'update', 'syllabus.syllabus_topic.update'),
  ('syllabus.syllabus_topic', 'delete', 'syllabus.syllabus_topic.delete'),
  ('syllabus.syllabus_topic', 'export', 'syllabus.syllabus_topic.export'),

  ('syllabus.syllabus_edit_access', 'view', 'syllabus.syllabus_edit_access.view'),
  ('syllabus.syllabus_edit_access', 'create', 'syllabus.syllabus_edit_access.create'),
  ('syllabus.syllabus_edit_access', 'update', 'syllabus.syllabus_edit_access.update'),
  ('syllabus.syllabus_edit_access', 'delete', 'syllabus.syllabus_edit_access.delete'),
  ('syllabus.syllabus_edit_access', 'export', 'syllabus.syllabus_edit_access.export'),

  ('syllabus.learning_outcome', 'view', 'syllabus.learning_outcome.view'),
  ('syllabus.learning_outcome', 'create', 'syllabus.learning_outcome.create'),
  ('syllabus.learning_outcome', 'update', 'syllabus.learning_outcome.update'),
  ('syllabus.learning_outcome', 'delete', 'syllabus.learning_outcome.delete'),
  ('syllabus.learning_outcome', 'export', 'syllabus.learning_outcome.export'),

  ('syllabus.course_outcome', 'view', 'syllabus.course_outcome.view'),
  ('syllabus.course_outcome', 'create', 'syllabus.course_outcome.create'),
  ('syllabus.course_outcome', 'update', 'syllabus.course_outcome.update'),
  ('syllabus.course_outcome', 'delete', 'syllabus.course_outcome.delete'),
  ('syllabus.course_outcome', 'export', 'syllabus.course_outcome.export'),

  ('syllabus.settings', 'configure', 'syllabus.settings.configure')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
