-- =====================================================================
-- 0031_assignments.sql
-- Reason:
-- 1. Add targeted indexes on assignment, assignment_question,
--    assignment_submission, and learner_level_rule for Subject List,
--    Type A/B/C dashboards, sub-assignment sets, status filtering,
--    student search, and Course File queries.
-- 2. Enforce Business Rule 1 at the PostgreSQL layer as defense-in-depth
--    alongside the NestJS service:
--    "Closing grading locks marks."
-- 3. Register all assignments.* permissions in the permission catalog
--    across module-owned tables and settings configuration.
-- =====================================================================

CREATE INDEX IF NOT EXISTS idx_assignment_offering_type_status
  ON assignment (offering_id, assignment_type, status);
CREATE INDEX IF NOT EXISTS idx_assignment_parent_id
  ON assignment (parent_id);
CREATE INDEX IF NOT EXISTS idx_assignment_question_question_id
  ON assignment_question (question_id);
CREATE INDEX IF NOT EXISTS idx_assignment_submission_assignment_status
  ON assignment_submission (assignment_id, status);
CREATE INDEX IF NOT EXISTS idx_assignment_submission_student_id
  ON assignment_submission (student_id);

CREATE OR REPLACE FUNCTION enforce_assignment_grading_closed_lock()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
  v_closed BOOLEAN;
BEGIN
  SELECT grading_closed INTO v_closed
  FROM assignment
  WHERE id = NEW.assignment_id;

  IF COALESCE(v_closed, false) = true THEN
    IF TG_OP = 'INSERT' AND NEW.marks IS NOT NULL THEN
      RAISE EXCEPTION 'GRADING_CLOSED_MARKS_LOCKED: Closing grading locks marks (assignment id %)', NEW.assignment_id;
    ELSIF TG_OP = 'UPDATE' AND (
      OLD.marks IS DISTINCT FROM NEW.marks
      OR OLD.grade IS DISTINCT FROM NEW.grade
      OR OLD.status IS DISTINCT FROM NEW.status
    ) THEN
      RAISE EXCEPTION 'GRADING_CLOSED_MARKS_LOCKED: Closing grading locks marks (assignment id %)', NEW.assignment_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_assignment_grading_closed_lock ON assignment_submission;
CREATE TRIGGER trg_enforce_assignment_grading_closed_lock
  BEFORE INSERT OR UPDATE ON assignment_submission
  FOR EACH ROW
  EXECUTE FUNCTION enforce_assignment_grading_closed_lock();

INSERT INTO permission (module, action, code) VALUES
  ('assignments.assignment', 'view', 'assignments.assignment.view'),
  ('assignments.assignment', 'create', 'assignments.assignment.create'),
  ('assignments.assignment', 'update', 'assignments.assignment.update'),
  ('assignments.assignment', 'delete', 'assignments.assignment.delete'),
  ('assignments.assignment', 'export', 'assignments.assignment.export'),
  ('assignments.assignment', 'import', 'assignments.assignment.import'),

  ('assignments.assignment_question', 'view', 'assignments.assignment_question.view'),
  ('assignments.assignment_question', 'create', 'assignments.assignment_question.create'),
  ('assignments.assignment_question', 'update', 'assignments.assignment_question.update'),
  ('assignments.assignment_question', 'delete', 'assignments.assignment_question.delete'),
  ('assignments.assignment_question', 'export', 'assignments.assignment_question.export'),
  ('assignments.assignment_question', 'import', 'assignments.assignment_question.import'),

  ('assignments.assignment_submission', 'view', 'assignments.assignment_submission.view'),
  ('assignments.assignment_submission', 'create', 'assignments.assignment_submission.create'),
  ('assignments.assignment_submission', 'update', 'assignments.assignment_submission.update'),
  ('assignments.assignment_submission', 'delete', 'assignments.assignment_submission.delete'),
  ('assignments.assignment_submission', 'export', 'assignments.assignment_submission.export'),
  ('assignments.assignment_submission', 'import', 'assignments.assignment_submission.import'),

  ('assignments.learner_level_rule', 'view', 'assignments.learner_level_rule.view'),
  ('assignments.learner_level_rule', 'create', 'assignments.learner_level_rule.create'),
  ('assignments.learner_level_rule', 'update', 'assignments.learner_level_rule.update'),
  ('assignments.learner_level_rule', 'delete', 'assignments.learner_level_rule.delete'),
  ('assignments.learner_level_rule', 'export', 'assignments.learner_level_rule.export'),

  ('assignments.settings', 'configure', 'assignments.settings.configure')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
