-- =====================================================================
-- 0027_academic_planning.sql
-- Reason:
-- 1. Add additive V3 active/inactive lifecycle flags (is_active BOOLEAN NOT NULL DEFAULT true)
--    on syllabus_unit, syllabus_topic, course_outcome, learning_outcome, and course_statement
--    required by Prompt 21 V3 syllabus/outcomes/objectives/skills screens ("Make it Active/Inactive",
--    "Filter Active/Inactive"), plus syllabus_unit.linked_from_unit_id for "Link Syllabus from
--    Other Course/Subject" and course_outcome.outcome_type for "Outcome Type (Course Outcome Type)".
-- 2. Add additive V3 pedagogy & curriculum-gap columns on syllabus_topic (teaching_method TEXT,
--    book_reference TEXT, is_beyond_syllabus BOOLEAN NOT NULL DEFAULT false) required by
--    "Course Syllabus Import Enhancement – Teaching Methodology & Book Reference (V3 Version)"
--    and "Managing Curriculum Gaps Using Content Beyond Syllabus".
-- 3. Add additive virtual classroom & recording columns on class_session (virtual_provider TEXT,
--    recording_url TEXT, is_beyond_syllabus BOOLEAN NOT NULL DEFAULT false) for Google Meet/Zoom
--    linking, "Share Recordings", and "'Content Beyond Syllabus' Added to Completion Report",
--    and expand class_session.session_type CHECK constraint to allow 'recess' ("Add Recces").
-- 4. Register all academic_planning.* permissions in the permission catalog.
-- =====================================================================

ALTER TABLE syllabus_unit
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS linked_from_unit_id BIGINT REFERENCES syllabus_unit(id) ON DELETE SET NULL;

ALTER TABLE syllabus_topic
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS teaching_method TEXT,
  ADD COLUMN IF NOT EXISTS book_reference TEXT,
  ADD COLUMN IF NOT EXISTS is_beyond_syllabus BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE course_outcome
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS outcome_type TEXT;

ALTER TABLE learning_outcome
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE course_statement
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE class_session
  ADD COLUMN IF NOT EXISTS virtual_provider TEXT,
  ADD COLUMN IF NOT EXISTS recording_url TEXT,
  ADD COLUMN IF NOT EXISTS is_beyond_syllabus BOOLEAN NOT NULL DEFAULT false;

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
      AND t.relname = 'class_session'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%session_type%'
  LOOP
    EXECUTE format('ALTER TABLE class_session DROP CONSTRAINT %I', con_name);
  END LOOP;
END $$;

ALTER TABLE class_session
  ADD CONSTRAINT class_session_session_type_check
  CHECK (session_type IN ('lecture', 'practical', 'tutorial', 'revision', 'extra', 'recess'));

INSERT INTO permission (module, action, code) VALUES
  ('academic_planning.class_session', 'view', 'academic_planning.class_session.view'),
  ('academic_planning.class_session', 'create', 'academic_planning.class_session.create'),
  ('academic_planning.class_session', 'update', 'academic_planning.class_session.update'),
  ('academic_planning.class_session', 'delete', 'academic_planning.class_session.delete'),
  ('academic_planning.class_session', 'export', 'academic_planning.class_session.export'),
  ('academic_planning.class_session', 'import', 'academic_planning.class_session.import'),

  ('academic_planning.attendance_record', 'view', 'academic_planning.attendance_record.view'),
  ('academic_planning.attendance_record', 'create', 'academic_planning.attendance_record.create'),
  ('academic_planning.attendance_record', 'update', 'academic_planning.attendance_record.update'),
  ('academic_planning.attendance_record', 'delete', 'academic_planning.attendance_record.delete'),
  ('academic_planning.attendance_record', 'export', 'academic_planning.attendance_record.export'),
  ('academic_planning.attendance_record', 'import', 'academic_planning.attendance_record.import'),

  ('academic_planning.session_topic', 'view', 'academic_planning.session_topic.view'),
  ('academic_planning.session_topic', 'create', 'academic_planning.session_topic.create'),
  ('academic_planning.session_topic', 'update', 'academic_planning.session_topic.update'),
  ('academic_planning.session_topic', 'delete', 'academic_planning.session_topic.delete'),
  ('academic_planning.session_topic', 'export', 'academic_planning.session_topic.export'),

  ('academic_planning.session_transfer_request', 'view', 'academic_planning.session_transfer_request.view'),
  ('academic_planning.session_transfer_request', 'create', 'academic_planning.session_transfer_request.create'),
  ('academic_planning.session_transfer_request', 'update', 'academic_planning.session_transfer_request.update'),
  ('academic_planning.session_transfer_request', 'delete', 'academic_planning.session_transfer_request.delete'),
  ('academic_planning.session_transfer_request', 'export', 'academic_planning.session_transfer_request.export'),
  ('academic_planning.session_transfer_request', 'approve', 'academic_planning.session_transfer_request.approve'),

  ('academic_planning.academic_calendar_event', 'view', 'academic_planning.academic_calendar_event.view'),
  ('academic_planning.academic_calendar_event', 'create', 'academic_planning.academic_calendar_event.create'),
  ('academic_planning.academic_calendar_event', 'update', 'academic_planning.academic_calendar_event.update'),
  ('academic_planning.academic_calendar_event', 'delete', 'academic_planning.academic_calendar_event.delete'),
  ('academic_planning.academic_calendar_event', 'export', 'academic_planning.academic_calendar_event.export'),
  ('academic_planning.academic_calendar_event', 'import', 'academic_planning.academic_calendar_event.import'),

  ('academic_planning.student_leave', 'view', 'academic_planning.student_leave.view'),
  ('academic_planning.student_leave', 'create', 'academic_planning.student_leave.create'),
  ('academic_planning.student_leave', 'update', 'academic_planning.student_leave.update'),
  ('academic_planning.student_leave', 'delete', 'academic_planning.student_leave.delete'),
  ('academic_planning.student_leave', 'export', 'academic_planning.student_leave.export'),
  ('academic_planning.student_leave', 'import', 'academic_planning.student_leave.import'),
  ('academic_planning.student_leave', 'approve', 'academic_planning.student_leave.approve'),

  ('academic_planning.learning_outcome', 'view', 'academic_planning.learning_outcome.view'),
  ('academic_planning.learning_outcome', 'create', 'academic_planning.learning_outcome.create'),
  ('academic_planning.learning_outcome', 'update', 'academic_planning.learning_outcome.update'),
  ('academic_planning.learning_outcome', 'delete', 'academic_planning.learning_outcome.delete'),
  ('academic_planning.learning_outcome', 'export', 'academic_planning.learning_outcome.export'),
  ('academic_planning.learning_outcome', 'import', 'academic_planning.learning_outcome.import'),

  ('academic_planning.course_statement', 'view', 'academic_planning.course_statement.view'),
  ('academic_planning.course_statement', 'create', 'academic_planning.course_statement.create'),
  ('academic_planning.course_statement', 'update', 'academic_planning.course_statement.update'),
  ('academic_planning.course_statement', 'delete', 'academic_planning.course_statement.delete'),
  ('academic_planning.course_statement', 'export', 'academic_planning.course_statement.export'),
  ('academic_planning.course_statement', 'import', 'academic_planning.course_statement.import'),

  ('academic_planning.session_material', 'view', 'academic_planning.session_material.view'),
  ('academic_planning.session_material', 'create', 'academic_planning.session_material.create'),
  ('academic_planning.session_material', 'update', 'academic_planning.session_material.update'),
  ('academic_planning.session_material', 'delete', 'academic_planning.session_material.delete'),
  ('academic_planning.session_material', 'export', 'academic_planning.session_material.export'),

  ('academic_planning.offering_faculty', 'view', 'academic_planning.offering_faculty.view'),
  ('academic_planning.offering_faculty', 'create', 'academic_planning.offering_faculty.create'),
  ('academic_planning.offering_faculty', 'update', 'academic_planning.offering_faculty.update'),
  ('academic_planning.offering_faculty', 'delete', 'academic_planning.offering_faculty.delete'),
  ('academic_planning.offering_faculty', 'export', 'academic_planning.offering_faculty.export'),
  ('academic_planning.offering_faculty', 'import', 'academic_planning.offering_faculty.import'),

  ('academic_planning.offering_batch', 'view', 'academic_planning.offering_batch.view'),
  ('academic_planning.offering_batch', 'create', 'academic_planning.offering_batch.create'),
  ('academic_planning.offering_batch', 'update', 'academic_planning.offering_batch.update'),
  ('academic_planning.offering_batch', 'delete', 'academic_planning.offering_batch.delete'),
  ('academic_planning.offering_batch', 'export', 'academic_planning.offering_batch.export'),
  ('academic_planning.offering_batch', 'import', 'academic_planning.offering_batch.import'),

  ('academic_planning.syllabus_unit', 'view', 'academic_planning.syllabus_unit.view'),
  ('academic_planning.syllabus_unit', 'create', 'academic_planning.syllabus_unit.create'),
  ('academic_planning.syllabus_unit', 'update', 'academic_planning.syllabus_unit.update'),
  ('academic_planning.syllabus_unit', 'delete', 'academic_planning.syllabus_unit.delete'),
  ('academic_planning.syllabus_unit', 'export', 'academic_planning.syllabus_unit.export'),
  ('academic_planning.syllabus_unit', 'import', 'academic_planning.syllabus_unit.import'),

  ('academic_planning.syllabus_topic', 'view', 'academic_planning.syllabus_topic.view'),
  ('academic_planning.syllabus_topic', 'create', 'academic_planning.syllabus_topic.create'),
  ('academic_planning.syllabus_topic', 'update', 'academic_planning.syllabus_topic.update'),
  ('academic_planning.syllabus_topic', 'delete', 'academic_planning.syllabus_topic.delete'),
  ('academic_planning.syllabus_topic', 'export', 'academic_planning.syllabus_topic.export'),
  ('academic_planning.syllabus_topic', 'import', 'academic_planning.syllabus_topic.import'),

  ('academic_planning.syllabus_edit_access', 'view', 'academic_planning.syllabus_edit_access.view'),
  ('academic_planning.syllabus_edit_access', 'create', 'academic_planning.syllabus_edit_access.create'),
  ('academic_planning.syllabus_edit_access', 'update', 'academic_planning.syllabus_edit_access.update'),
  ('academic_planning.syllabus_edit_access', 'delete', 'academic_planning.syllabus_edit_access.delete'),
  ('academic_planning.syllabus_edit_access', 'export', 'academic_planning.syllabus_edit_access.export'),

  ('academic_planning.course_outcome', 'view', 'academic_planning.course_outcome.view'),
  ('academic_planning.course_outcome', 'create', 'academic_planning.course_outcome.create'),
  ('academic_planning.course_outcome', 'update', 'academic_planning.course_outcome.update'),
  ('academic_planning.course_outcome', 'delete', 'academic_planning.course_outcome.delete'),
  ('academic_planning.course_outcome', 'export', 'academic_planning.course_outcome.export'),

  ('academic_planning.co_po_map', 'view', 'academic_planning.co_po_map.view'),
  ('academic_planning.co_po_map', 'create', 'academic_planning.co_po_map.create'),
  ('academic_planning.co_po_map', 'update', 'academic_planning.co_po_map.update'),
  ('academic_planning.co_po_map', 'delete', 'academic_planning.co_po_map.delete'),
  ('academic_planning.co_po_map', 'export', 'academic_planning.co_po_map.export'),
  ('academic_planning.co_po_map', 'import', 'academic_planning.co_po_map.import'),

  ('academic_planning.student_poll', 'view', 'academic_planning.student_poll.view'),
  ('academic_planning.student_poll', 'create', 'academic_planning.student_poll.create'),
  ('academic_planning.student_poll', 'update', 'academic_planning.student_poll.update'),
  ('academic_planning.student_poll', 'delete', 'academic_planning.student_poll.delete'),
  ('academic_planning.student_poll', 'export', 'academic_planning.student_poll.export'),

  ('academic_planning.student_poll_response', 'view', 'academic_planning.student_poll_response.view'),
  ('academic_planning.student_poll_response', 'create', 'academic_planning.student_poll_response.create'),
  ('academic_planning.student_poll_response', 'update', 'academic_planning.student_poll_response.update'),
  ('academic_planning.student_poll_response', 'delete', 'academic_planning.student_poll_response.delete'),
  ('academic_planning.student_poll_response', 'export', 'academic_planning.student_poll_response.export'),

  ('academic_planning.academic_rule', 'view', 'academic_planning.academic_rule.view'),
  ('academic_planning.academic_rule', 'create', 'academic_planning.academic_rule.create'),
  ('academic_planning.academic_rule', 'update', 'academic_planning.academic_rule.update'),
  ('academic_planning.academic_rule', 'delete', 'academic_planning.academic_rule.delete'),
  ('academic_planning.academic_rule', 'export', 'academic_planning.academic_rule.export'),

  ('academic_planning.attendance_notification_rule', 'view', 'academic_planning.attendance_notification_rule.view'),
  ('academic_planning.attendance_notification_rule', 'create', 'academic_planning.attendance_notification_rule.create'),
  ('academic_planning.attendance_notification_rule', 'update', 'academic_planning.attendance_notification_rule.update'),
  ('academic_planning.attendance_notification_rule', 'delete', 'academic_planning.attendance_notification_rule.delete'),
  ('academic_planning.attendance_notification_rule', 'export', 'academic_planning.attendance_notification_rule.export'),

  ('academic_planning.biometric_user_map', 'view', 'academic_planning.biometric_user_map.view'),
  ('academic_planning.biometric_user_map', 'create', 'academic_planning.biometric_user_map.create'),
  ('academic_planning.biometric_user_map', 'update', 'academic_planning.biometric_user_map.update'),
  ('academic_planning.biometric_user_map', 'delete', 'academic_planning.biometric_user_map.delete'),
  ('academic_planning.biometric_user_map', 'export', 'academic_planning.biometric_user_map.export'),
  ('academic_planning.biometric_user_map', 'import', 'academic_planning.biometric_user_map.import'),

  ('academic_planning.settings', 'configure', 'academic_planning.settings.configure')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
