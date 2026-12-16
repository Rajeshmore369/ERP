-- =====================================================================
-- 0029_question_bank.sql
-- Reason:
-- 1. Register all question_bank.* permissions in the permission catalog
--    across module-owned tables (question, paper_set, paper_question) and
--    settings configuration (question_bank.settings.configure).
-- 2. Add performance indexes on question, paper_set, and paper_question
--    for course/CO/unit filtering and published-paper usage lookups.
-- 3. Enforce Business Rule at the PostgreSQL layer as a defense-in-depth
--    guard alongside the NestJS service:
--    "Questions are never hard-deleted once used in a published paper."
-- =====================================================================

CREATE INDEX IF NOT EXISTS idx_question_course_id ON question (course_id);
CREATE INDEX IF NOT EXISTS idx_question_co_id ON question (co_id);
CREATE INDEX IF NOT EXISTS idx_question_unit_id ON question (unit_id);
CREATE INDEX IF NOT EXISTS idx_paper_set_paper_id ON paper_set (paper_id);
CREATE INDEX IF NOT EXISTS idx_paper_question_question_id ON paper_question (question_id);

CREATE OR REPLACE FUNCTION prevent_published_question_hard_delete()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM paper_question pq
    JOIN paper_set ps ON ps.id = pq.set_id
    JOIN exam_paper ep ON ep.id = ps.paper_id
    JOIN exam e ON e.id = ep.exam_id
    WHERE pq.question_id = OLD.id
      AND e.status = 'published'
  ) THEN
    RAISE EXCEPTION 'QUESTION_USED_IN_PUBLISHED_PAPER: Questions are never hard-deleted once used in a published paper (question id %)', OLD.id;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_published_question_hard_delete ON question;
CREATE TRIGGER trg_prevent_published_question_hard_delete
  BEFORE DELETE ON question
  FOR EACH ROW
  EXECUTE FUNCTION prevent_published_question_hard_delete();

INSERT INTO permission (module, action, code) VALUES
  ('question_bank.question', 'view', 'question_bank.question.view'),
  ('question_bank.question', 'create', 'question_bank.question.create'),
  ('question_bank.question', 'update', 'question_bank.question.update'),
  ('question_bank.question', 'delete', 'question_bank.question.delete'),
  ('question_bank.question', 'export', 'question_bank.question.export'),
  ('question_bank.question', 'import', 'question_bank.question.import'),

  ('question_bank.paper_set', 'view', 'question_bank.paper_set.view'),
  ('question_bank.paper_set', 'create', 'question_bank.paper_set.create'),
  ('question_bank.paper_set', 'update', 'question_bank.paper_set.update'),
  ('question_bank.paper_set', 'delete', 'question_bank.paper_set.delete'),
  ('question_bank.paper_set', 'export', 'question_bank.paper_set.export'),
  ('question_bank.paper_set', 'import', 'question_bank.paper_set.import'),

  ('question_bank.paper_question', 'view', 'question_bank.paper_question.view'),
  ('question_bank.paper_question', 'create', 'question_bank.paper_question.create'),
  ('question_bank.paper_question', 'update', 'question_bank.paper_question.update'),
  ('question_bank.paper_question', 'delete', 'question_bank.paper_question.delete'),
  ('question_bank.paper_question', 'export', 'question_bank.paper_question.export'),
  ('question_bank.paper_question', 'import', 'question_bank.paper_question.import'),

  ('question_bank.settings', 'configure', 'question_bank.settings.configure')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
