-- =====================================================================
-- 0026_timetable.sql
-- Reason:
-- 1. Add additive nullable column class_session.room TEXT so sessions
--    generated from weekly timetable_slot rows, manually scheduled
--    subject-wise sessions, and CSV-imported sessions track their room
--    and enforce Business Rule 3 ("Overlapping sessions for the same
--    faculty or room are rejected when restrict_overlap is on").
-- 2. Expand academic_rule.rule_code CHECK constraint to include
--    'restrict_multiple_faculty_edit' (required by Prompt 20 Session
--    Rules feature point "Restrict multiple faculties to edit session")
--    while keeping all 11 original rule codes intact.
-- 3. Register all timetable.* permissions in the permission catalog for
--    timetable_slot, class_session (with import), session_topic,
--    academic_rule, session_request (with approve), session_material,
--    session_transfer_request (with approve), and settings.configure.
-- =====================================================================

ALTER TABLE class_session
  ADD COLUMN IF NOT EXISTS room TEXT;

DO $$
DECLARE
  con_name TEXT;
BEGIN
  FOR con_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'academic_rule'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%rule_code%'
  LOOP
    EXECUTE format('ALTER TABLE academic_rule DROP CONSTRAINT %I', con_name);
  END LOOP;
END $$;

ALTER TABLE academic_rule
  ADD CONSTRAINT academic_rule_rule_code_check
  CHECK (rule_code IN (
    'restrict_add_session',
    'restrict_add_tutorial',
    'restrict_add_revision',
    'block_all_session_edits',
    'block_session_update',
    'block_learner_attendance',
    'lock_after_complete',
    'restrict_overlap',
    'restrict_multiple_faculty_edit',
    'backdated_attendance_days',
    'auto_syllabus_selection',
    'attendance_edit_window_hours'
  ));

INSERT INTO permission (module, action, code) VALUES
  ('timetable.timetable_slot', 'view', 'timetable.timetable_slot.view'),
  ('timetable.timetable_slot', 'create', 'timetable.timetable_slot.create'),
  ('timetable.timetable_slot', 'update', 'timetable.timetable_slot.update'),
  ('timetable.timetable_slot', 'delete', 'timetable.timetable_slot.delete'),
  ('timetable.timetable_slot', 'export', 'timetable.timetable_slot.export'),

  ('timetable.class_session', 'view', 'timetable.class_session.view'),
  ('timetable.class_session', 'create', 'timetable.class_session.create'),
  ('timetable.class_session', 'update', 'timetable.class_session.update'),
  ('timetable.class_session', 'delete', 'timetable.class_session.delete'),
  ('timetable.class_session', 'export', 'timetable.class_session.export'),
  ('timetable.class_session', 'import', 'timetable.class_session.import'),

  ('timetable.session_topic', 'view', 'timetable.session_topic.view'),
  ('timetable.session_topic', 'create', 'timetable.session_topic.create'),
  ('timetable.session_topic', 'update', 'timetable.session_topic.update'),
  ('timetable.session_topic', 'delete', 'timetable.session_topic.delete'),
  ('timetable.session_topic', 'export', 'timetable.session_topic.export'),

  ('timetable.academic_rule', 'view', 'timetable.academic_rule.view'),
  ('timetable.academic_rule', 'create', 'timetable.academic_rule.create'),
  ('timetable.academic_rule', 'update', 'timetable.academic_rule.update'),
  ('timetable.academic_rule', 'delete', 'timetable.academic_rule.delete'),
  ('timetable.academic_rule', 'export', 'timetable.academic_rule.export'),

  ('timetable.session_request', 'view', 'timetable.session_request.view'),
  ('timetable.session_request', 'create', 'timetable.session_request.create'),
  ('timetable.session_request', 'update', 'timetable.session_request.update'),
  ('timetable.session_request', 'delete', 'timetable.session_request.delete'),
  ('timetable.session_request', 'export', 'timetable.session_request.export'),
  ('timetable.session_request', 'approve', 'timetable.session_request.approve'),

  ('timetable.session_material', 'view', 'timetable.session_material.view'),
  ('timetable.session_material', 'create', 'timetable.session_material.create'),
  ('timetable.session_material', 'update', 'timetable.session_material.update'),
  ('timetable.session_material', 'delete', 'timetable.session_material.delete'),
  ('timetable.session_material', 'export', 'timetable.session_material.export'),

  ('timetable.session_transfer_request', 'view', 'timetable.session_transfer_request.view'),
  ('timetable.session_transfer_request', 'create', 'timetable.session_transfer_request.create'),
  ('timetable.session_transfer_request', 'update', 'timetable.session_transfer_request.update'),
  ('timetable.session_transfer_request', 'delete', 'timetable.session_transfer_request.delete'),
  ('timetable.session_transfer_request', 'export', 'timetable.session_transfer_request.export'),
  ('timetable.session_transfer_request', 'approve', 'timetable.session_transfer_request.approve'),

  ('timetable.settings', 'configure', 'timetable.settings.configure')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
