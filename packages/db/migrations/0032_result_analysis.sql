-- =====================================================================
-- 0032_result_analysis.sql
-- Reason:
-- 1. Register the 'result_analysis_column_type' master list in lookup_list
--    for "Column Type Overview / Add Column Type & Active-Inactive /
--    Update Column Title" via shared lookup_value.
-- 2. Add targeted indexes on exam_module_template, exam_module_template_user,
--    result_sheet, result_update_request, and attainment_result for fast
--    Result Analysis dashboards, exam monitoring, attainment calculation,
--    and faculty/semester/consolidated reports.
-- 3. Enforce Business Rules 1 and 2 at the PostgreSQL layer as defense-in-depth
--    alongside the NestJS service:
--    - Rule 1: Marks import/entry validates against max marks per question.
--    - Rule 2: Unpublishing a result needs an approved result_update_request.
-- 4. Register all result_analysis.* permissions in the permission catalog.
-- =====================================================================

INSERT INTO lookup_list (code, module_code, name, hierarchical, description)
VALUES (
  'result_analysis_column_type',
  'result_analysis',
  'Result Analysis Column Types',
  false,
  'Configurable column types and titles for Result Analysis sheets (Summation, Average, Highest, Second Highest, Attendance, Score Out Of, Custom)'
)
ON CONFLICT (code) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_exam_module_template_active
  ON exam_module_template (institution_id, is_active);
CREATE INDEX IF NOT EXISTS idx_exam_module_template_user_user_id
  ON exam_module_template_user (user_id);
CREATE INDEX IF NOT EXISTS idx_result_sheet_offering_id
  ON result_sheet (offering_id);
CREATE INDEX IF NOT EXISTS idx_result_sheet_template_id
  ON result_sheet (template_id);
CREATE INDEX IF NOT EXISTS idx_result_update_request_sheet_status
  ON result_update_request (result_sheet_id, status);
CREATE INDEX IF NOT EXISTS idx_attainment_result_offering_outcome
  ON attainment_result (offering_id, outcome_type, method);

-- Business Rule 1 defense-in-depth: question_score.marks cannot exceed paper_question.marks
CREATE OR REPLACE FUNCTION enforce_question_score_max_marks()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
  v_max_marks NUMERIC(6,2);
BEGIN
  IF NEW.marks IS NOT NULL THEN
    SELECT pq.marks INTO v_max_marks
    FROM exam_attempt ea
    JOIN paper_question pq
      ON pq.question_id = NEW.question_id
     AND (
       (ea.set_id IS NOT NULL AND pq.set_id = ea.set_id)
       OR (ea.set_id IS NULL AND pq.set_id IN (SELECT ps.id FROM paper_set ps WHERE ps.paper_id = ea.paper_id))
     )
    WHERE ea.id = NEW.attempt_id
    ORDER BY pq.marks DESC
    LIMIT 1;

    IF v_max_marks IS NOT NULL AND NEW.marks > v_max_marks THEN
      RAISE EXCEPTION 'QUESTION_MARKS_EXCEED_MAX: Marks (%) exceed max marks (%) for question id %',
        NEW.marks, v_max_marks, NEW.question_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_question_score_max_marks ON question_score;
CREATE TRIGGER trg_enforce_question_score_max_marks
  BEFORE INSERT OR UPDATE ON question_score
  FOR EACH ROW
  EXECUTE FUNCTION enforce_question_score_max_marks();

-- Business Rule 2 defense-in-depth: unpublishing a published result_sheet requires an approved result_update_request
CREATE OR REPLACE FUNCTION enforce_result_sheet_unpublish_approval()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.published_at IS NOT NULL AND NEW.published_at IS NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM result_update_request rur
      WHERE rur.result_sheet_id = OLD.id
        AND rur.status = 'approved'
        AND (rur.decided_at IS NULL OR rur.decided_at >= OLD.published_at - interval '1 second')
    ) THEN
      RAISE EXCEPTION 'APPROVED_UPDATE_REQUEST_REQUIRED: Unpublishing a result needs an approved result_update_request (result_sheet id %)',
        OLD.id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_result_sheet_unpublish_approval ON result_sheet;
CREATE TRIGGER trg_enforce_result_sheet_unpublish_approval
  BEFORE UPDATE ON result_sheet
  FOR EACH ROW
  EXECUTE FUNCTION enforce_result_sheet_unpublish_approval();

INSERT INTO permission (module, action, code) VALUES
  ('result_analysis.exam', 'view', 'result_analysis.exam.view'),
  ('result_analysis.exam', 'create', 'result_analysis.exam.create'),
  ('result_analysis.exam', 'update', 'result_analysis.exam.update'),
  ('result_analysis.exam', 'delete', 'result_analysis.exam.delete'),
  ('result_analysis.exam', 'export', 'result_analysis.exam.export'),
  ('result_analysis.exam', 'import', 'result_analysis.exam.import'),

  ('result_analysis.exam_paper', 'view', 'result_analysis.exam_paper.view'),
  ('result_analysis.exam_paper', 'create', 'result_analysis.exam_paper.create'),
  ('result_analysis.exam_paper', 'update', 'result_analysis.exam_paper.update'),
  ('result_analysis.exam_paper', 'delete', 'result_analysis.exam_paper.delete'),
  ('result_analysis.exam_paper', 'export', 'result_analysis.exam_paper.export'),
  ('result_analysis.exam_paper', 'import', 'result_analysis.exam_paper.import'),

  ('result_analysis.paper_set', 'view', 'result_analysis.paper_set.view'),
  ('result_analysis.paper_set', 'create', 'result_analysis.paper_set.create'),
  ('result_analysis.paper_set', 'update', 'result_analysis.paper_set.update'),
  ('result_analysis.paper_set', 'delete', 'result_analysis.paper_set.delete'),
  ('result_analysis.paper_set', 'export', 'result_analysis.paper_set.export'),
  ('result_analysis.paper_set', 'import', 'result_analysis.paper_set.import'),

  ('result_analysis.paper_question', 'view', 'result_analysis.paper_question.view'),
  ('result_analysis.paper_question', 'create', 'result_analysis.paper_question.create'),
  ('result_analysis.paper_question', 'update', 'result_analysis.paper_question.update'),
  ('result_analysis.paper_question', 'delete', 'result_analysis.paper_question.delete'),
  ('result_analysis.paper_question', 'export', 'result_analysis.paper_question.export'),
  ('result_analysis.paper_question', 'import', 'result_analysis.paper_question.import'),

  ('result_analysis.question_score', 'view', 'result_analysis.question_score.view'),
  ('result_analysis.question_score', 'create', 'result_analysis.question_score.create'),
  ('result_analysis.question_score', 'update', 'result_analysis.question_score.update'),
  ('result_analysis.question_score', 'delete', 'result_analysis.question_score.delete'),
  ('result_analysis.question_score', 'export', 'result_analysis.question_score.export'),
  ('result_analysis.question_score', 'import', 'result_analysis.question_score.import'),

  ('result_analysis.exam_module_template', 'view', 'result_analysis.exam_module_template.view'),
  ('result_analysis.exam_module_template', 'create', 'result_analysis.exam_module_template.create'),
  ('result_analysis.exam_module_template', 'update', 'result_analysis.exam_module_template.update'),
  ('result_analysis.exam_module_template', 'delete', 'result_analysis.exam_module_template.delete'),
  ('result_analysis.exam_module_template', 'export', 'result_analysis.exam_module_template.export'),

  ('result_analysis.result_sheet', 'view', 'result_analysis.result_sheet.view'),
  ('result_analysis.result_sheet', 'create', 'result_analysis.result_sheet.create'),
  ('result_analysis.result_sheet', 'update', 'result_analysis.result_sheet.update'),
  ('result_analysis.result_sheet', 'delete', 'result_analysis.result_sheet.delete'),
  ('result_analysis.result_sheet', 'export', 'result_analysis.result_sheet.export'),
  ('result_analysis.result_sheet', 'import', 'result_analysis.result_sheet.import'),

  ('result_analysis.result_update_request', 'view', 'result_analysis.result_update_request.view'),
  ('result_analysis.result_update_request', 'create', 'result_analysis.result_update_request.create'),
  ('result_analysis.result_update_request', 'update', 'result_analysis.result_update_request.update'),
  ('result_analysis.result_update_request', 'delete', 'result_analysis.result_update_request.delete'),
  ('result_analysis.result_update_request', 'export', 'result_analysis.result_update_request.export'),
  ('result_analysis.result_update_request', 'approve', 'result_analysis.result_update_request.approve'),

  ('result_analysis.attainment_result', 'view', 'result_analysis.attainment_result.view'),
  ('result_analysis.attainment_result', 'create', 'result_analysis.attainment_result.create'),
  ('result_analysis.attainment_result', 'update', 'result_analysis.attainment_result.update'),
  ('result_analysis.attainment_result', 'delete', 'result_analysis.attainment_result.delete'),
  ('result_analysis.attainment_result', 'export', 'result_analysis.attainment_result.export'),

  ('result_analysis.question', 'view', 'result_analysis.question.view'),
  ('result_analysis.question', 'create', 'result_analysis.question.create'),
  ('result_analysis.question', 'update', 'result_analysis.question.update'),
  ('result_analysis.question', 'delete', 'result_analysis.question.delete'),
  ('result_analysis.question', 'export', 'result_analysis.question.export'),
  ('result_analysis.question', 'import', 'result_analysis.question.import'),

  ('result_analysis.exam_module_template_user', 'view', 'result_analysis.exam_module_template_user.view'),
  ('result_analysis.exam_module_template_user', 'create', 'result_analysis.exam_module_template_user.create'),
  ('result_analysis.exam_module_template_user', 'update', 'result_analysis.exam_module_template_user.update'),
  ('result_analysis.exam_module_template_user', 'delete', 'result_analysis.exam_module_template_user.delete'),
  ('result_analysis.exam_module_template_user', 'export', 'result_analysis.exam_module_template_user.export'),

  ('result_analysis.settings', 'configure', 'result_analysis.settings.configure')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
