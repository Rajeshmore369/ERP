-- =====================================================================
-- 0033_rubrics.sql
-- Reason:
-- 1. Ensure 'project_type' master list is registered in lookup_list for
--    "Rubrics Module – New Project Type Options Added" via shared lookup_value.
-- 2. Enforce "Rubrics Module – 500 Character Limit for Rubrics Title" and
--    per-institution unique rubric codes at the PostgreSQL layer as
--    defense-in-depth alongside NestJS DTO/service validation.
-- 3. Enforce rubric_score integrity at the PostgreSQL layer:
--    - Evaluated student must be an enrolled attendee in student_work_member.
--    - Criterion score must be non-negative and within the rubric/criterion maximum.
-- 4. Add targeted indexes on rubric, rubric_criterion, rubric_level,
--    student_work, student_work_member, and rubric_score for Rubrics Overview,
--    Project Details Dashboard, Evaluate Student Performance, and Project List Report.
-- 5. Register all rubrics.* permissions in the permission catalog.
-- =====================================================================

INSERT INTO lookup_list (code, module_code, name, hierarchical, description)
VALUES (
  'project_type',
  'rubrics',
  'Project types',
  false,
  'Configurable project, capstone, mini-project, research, prototype, seminar, and internship type options'
)
ON CONFLICT (code) DO NOTHING;

CREATE UNIQUE INDEX IF NOT EXISTS idx_rubric_institution_code
  ON rubric (institution_id, lower(code));
CREATE INDEX IF NOT EXISTS idx_rubric_applies_to
  ON rubric (institution_id, applies_to);
CREATE INDEX IF NOT EXISTS idx_rubric_criterion_rubric_id
  ON rubric_criterion (rubric_id);
CREATE INDEX IF NOT EXISTS idx_rubric_criterion_pi_id
  ON rubric_criterion (pi_id);
CREATE INDEX IF NOT EXISTS idx_rubric_level_rubric_seq
  ON rubric_level (rubric_id, seq);
CREATE INDEX IF NOT EXISTS idx_student_work_offering_kind
  ON student_work (institution_id, offering_id, kind);
CREATE INDEX IF NOT EXISTS idx_student_work_project_type
  ON student_work (project_type_id);
CREATE INDEX IF NOT EXISTS idx_student_work_guide
  ON student_work (guide_id);
CREATE INDEX IF NOT EXISTS idx_student_work_member_student
  ON student_work_member (student_id);
CREATE INDEX IF NOT EXISTS idx_rubric_score_work_student
  ON rubric_score (work_id, student_id);
CREATE INDEX IF NOT EXISTS idx_rubric_score_criterion
  ON rubric_score (criterion_id);

-- Defense-in-depth: 500-character limit and non-empty title on rubric
CREATE OR REPLACE FUNCTION enforce_rubric_title_limit()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.title IS NULL OR char_length(btrim(NEW.title)) = 0 THEN
    RAISE EXCEPTION 'RUBRIC_TITLE_REQUIRED: Rubric title cannot be empty';
  END IF;

  IF char_length(NEW.title) > 500 THEN
    RAISE EXCEPTION 'RUBRIC_TITLE_TOO_LONG: Rubric title cannot exceed 500 characters (received % characters)',
      char_length(NEW.title);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_rubric_title_limit ON rubric;
CREATE TRIGGER trg_enforce_rubric_title_limit
  BEFORE INSERT OR UPDATE ON rubric
  FOR EACH ROW
  EXECUTE FUNCTION enforce_rubric_title_limit();

-- Defense-in-depth: rubric_score attendee membership & score range validation
CREATE OR REPLACE FUNCTION enforce_rubric_score_validity()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
  v_rubric_id BIGINT;
  v_max_level_score NUMERIC(5,2);
  v_scale JSONB;
  v_scale_max NUMERIC(5,2);
  v_effective_max NUMERIC(5,2);
BEGIN
  IF NEW.score < 0 THEN
    RAISE EXCEPTION 'RUBRIC_SCORE_INVALID: Rubric score (%) cannot be negative', NEW.score;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM student_work_member swm
    WHERE swm.work_id = NEW.work_id
      AND swm.student_id = NEW.student_id
  ) THEN
    RAISE EXCEPTION 'STUDENT_NOT_PROJECT_MEMBER: Student id % is not an enrolled attendee of project work id %',
      NEW.student_id, NEW.work_id;
  END IF;

  SELECT rc.rubric_id, rc.scale
    INTO v_rubric_id, v_scale
  FROM rubric_criterion rc
  WHERE rc.id = NEW.criterion_id;

  IF v_rubric_id IS NULL THEN
    RAISE EXCEPTION 'CRITERION_NOT_FOUND: Rubric criterion id % not found', NEW.criterion_id;
  END IF;

  SELECT MAX(rl.score)
    INTO v_max_level_score
  FROM rubric_level rl
  WHERE rl.rubric_id = v_rubric_id;

  IF jsonb_typeof(v_scale) = 'array' AND jsonb_array_length(v_scale) > 0 THEN
    SELECT MAX((elem->>'score')::NUMERIC(5,2))
      INTO v_scale_max
    FROM jsonb_array_elements(v_scale) AS elem
    WHERE (elem->>'score') ~ '^-?[0-9]+(\.[0-9]+)?$';
  END IF;

  v_effective_max := COALESCE(GREATEST(v_max_level_score, v_scale_max), v_max_level_score, v_scale_max);

  IF v_effective_max IS NOT NULL AND NEW.score > v_effective_max THEN
    RAISE EXCEPTION 'RUBRIC_SCORE_EXCEEDS_MAX: Score (%) exceeds maximum rubric score (%) for criterion id %',
      NEW.score, v_effective_max, NEW.criterion_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_rubric_score_validity ON rubric_score;
CREATE TRIGGER trg_enforce_rubric_score_validity
  BEFORE INSERT OR UPDATE ON rubric_score
  FOR EACH ROW
  EXECUTE FUNCTION enforce_rubric_score_validity();

INSERT INTO permission (module, action, code) VALUES
  ('rubrics.rubric', 'view', 'rubrics.rubric.view'),
  ('rubrics.rubric', 'create', 'rubrics.rubric.create'),
  ('rubrics.rubric', 'update', 'rubrics.rubric.update'),
  ('rubrics.rubric', 'delete', 'rubrics.rubric.delete'),
  ('rubrics.rubric', 'export', 'rubrics.rubric.export'),
  ('rubrics.rubric', 'import', 'rubrics.rubric.import'),

  ('rubrics.rubric_criterion', 'view', 'rubrics.rubric_criterion.view'),
  ('rubrics.rubric_criterion', 'create', 'rubrics.rubric_criterion.create'),
  ('rubrics.rubric_criterion', 'update', 'rubrics.rubric_criterion.update'),
  ('rubrics.rubric_criterion', 'delete', 'rubrics.rubric_criterion.delete'),
  ('rubrics.rubric_criterion', 'export', 'rubrics.rubric_criterion.export'),

  ('rubrics.rubric_level', 'view', 'rubrics.rubric_level.view'),
  ('rubrics.rubric_level', 'create', 'rubrics.rubric_level.create'),
  ('rubrics.rubric_level', 'update', 'rubrics.rubric_level.update'),
  ('rubrics.rubric_level', 'delete', 'rubrics.rubric_level.delete'),
  ('rubrics.rubric_level', 'export', 'rubrics.rubric_level.export'),

  ('rubrics.student_work', 'view', 'rubrics.student_work.view'),
  ('rubrics.student_work', 'create', 'rubrics.student_work.create'),
  ('rubrics.student_work', 'update', 'rubrics.student_work.update'),
  ('rubrics.student_work', 'delete', 'rubrics.student_work.delete'),
  ('rubrics.student_work', 'export', 'rubrics.student_work.export'),
  ('rubrics.student_work', 'import', 'rubrics.student_work.import'),

  ('rubrics.student_work_member', 'view', 'rubrics.student_work_member.view'),
  ('rubrics.student_work_member', 'create', 'rubrics.student_work_member.create'),
  ('rubrics.student_work_member', 'update', 'rubrics.student_work_member.update'),
  ('rubrics.student_work_member', 'delete', 'rubrics.student_work_member.delete'),
  ('rubrics.student_work_member', 'export', 'rubrics.student_work_member.export'),
  ('rubrics.student_work_member', 'import', 'rubrics.student_work_member.import'),

  ('rubrics.rubric_score', 'view', 'rubrics.rubric_score.view'),
  ('rubrics.rubric_score', 'create', 'rubrics.rubric_score.create'),
  ('rubrics.rubric_score', 'update', 'rubrics.rubric_score.update'),
  ('rubrics.rubric_score', 'delete', 'rubrics.rubric_score.delete'),
  ('rubrics.rubric_score', 'export', 'rubrics.rubric_score.export'),
  ('rubrics.rubric_score', 'import', 'rubrics.rubric_score.import'),

  ('rubrics.settings', 'configure', 'rubrics.settings.configure')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
