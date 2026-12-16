-- =====================================================================
-- 0030_online_exam.sql
-- Reason:
-- 1. Register the 'bloom_level' master list in lookup_list for
--    "Online Exam – Bloom’s Level Master Selection" via shared lookup_value.
-- 2. Add targeted indexes across exam, exam_paper, exam_assignment,
--    exam_attempt, question_score, proctor_event, and learner_level_rule
--    for fast roster, proctoring, auto-scoring, and result-analysis queries.
-- 3. Register all online_exam.* permissions in the permission catalog
--    across module-owned/managed tables and settings configuration.
-- =====================================================================

INSERT INTO lookup_list (code, module_code, name, hierarchical, description)
VALUES (
  'bloom_level',
  'online_exam',
  'Bloom''s Taxonomy Levels',
  false,
  'Configurable Bloom''s taxonomy level master labels and active options for Online Exam'
)
ON CONFLICT (code) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_exam_term_offering_mode ON exam (term_id, offering_id, mode);
CREATE INDEX IF NOT EXISTS idx_exam_paper_exam_id ON exam_paper (exam_id);
CREATE INDEX IF NOT EXISTS idx_exam_paper_offering_id ON exam_paper (offering_id);
CREATE INDEX IF NOT EXISTS idx_exam_assignment_exam_id ON exam_assignment (exam_id);
CREATE INDEX IF NOT EXISTS idx_exam_assignment_student_id ON exam_assignment (student_id);
CREATE INDEX IF NOT EXISTS idx_exam_assignment_section_id ON exam_assignment (section_id);
CREATE INDEX IF NOT EXISTS idx_exam_attempt_paper_id ON exam_attempt (paper_id);
CREATE INDEX IF NOT EXISTS idx_exam_attempt_student_id ON exam_attempt (student_id);
CREATE INDEX IF NOT EXISTS idx_question_score_question_id ON question_score (question_id);
CREATE INDEX IF NOT EXISTS idx_proctor_event_attempt_id ON proctor_event (attempt_id);
CREATE INDEX IF NOT EXISTS idx_learner_level_rule_module_offering ON learner_level_rule (module_code, offering_id);

INSERT INTO permission (module, action, code) VALUES
  ('online_exam.exam', 'view', 'online_exam.exam.view'),
  ('online_exam.exam', 'create', 'online_exam.exam.create'),
  ('online_exam.exam', 'update', 'online_exam.exam.update'),
  ('online_exam.exam', 'delete', 'online_exam.exam.delete'),
  ('online_exam.exam', 'export', 'online_exam.exam.export'),

  ('online_exam.exam_paper', 'view', 'online_exam.exam_paper.view'),
  ('online_exam.exam_paper', 'create', 'online_exam.exam_paper.create'),
  ('online_exam.exam_paper', 'update', 'online_exam.exam_paper.update'),
  ('online_exam.exam_paper', 'delete', 'online_exam.exam_paper.delete'),
  ('online_exam.exam_paper', 'export', 'online_exam.exam_paper.export'),

  ('online_exam.question', 'view', 'online_exam.question.view'),
  ('online_exam.question', 'create', 'online_exam.question.create'),
  ('online_exam.question', 'update', 'online_exam.question.update'),
  ('online_exam.question', 'delete', 'online_exam.question.delete'),
  ('online_exam.question', 'export', 'online_exam.question.export'),
  ('online_exam.question', 'import', 'online_exam.question.import'),

  ('online_exam.exam_assignment', 'view', 'online_exam.exam_assignment.view'),
  ('online_exam.exam_assignment', 'create', 'online_exam.exam_assignment.create'),
  ('online_exam.exam_assignment', 'update', 'online_exam.exam_assignment.update'),
  ('online_exam.exam_assignment', 'delete', 'online_exam.exam_assignment.delete'),
  ('online_exam.exam_assignment', 'export', 'online_exam.exam_assignment.export'),
  ('online_exam.exam_assignment', 'import', 'online_exam.exam_assignment.import'),

  ('online_exam.exam_attempt', 'view', 'online_exam.exam_attempt.view'),
  ('online_exam.exam_attempt', 'create', 'online_exam.exam_attempt.create'),
  ('online_exam.exam_attempt', 'update', 'online_exam.exam_attempt.update'),
  ('online_exam.exam_attempt', 'delete', 'online_exam.exam_attempt.delete'),
  ('online_exam.exam_attempt', 'export', 'online_exam.exam_attempt.export'),

  ('online_exam.question_score', 'view', 'online_exam.question_score.view'),
  ('online_exam.question_score', 'create', 'online_exam.question_score.create'),
  ('online_exam.question_score', 'update', 'online_exam.question_score.update'),
  ('online_exam.question_score', 'delete', 'online_exam.question_score.delete'),
  ('online_exam.question_score', 'export', 'online_exam.question_score.export'),

  ('online_exam.proctor_event', 'view', 'online_exam.proctor_event.view'),
  ('online_exam.proctor_event', 'create', 'online_exam.proctor_event.create'),
  ('online_exam.proctor_event', 'update', 'online_exam.proctor_event.update'),
  ('online_exam.proctor_event', 'delete', 'online_exam.proctor_event.delete'),
  ('online_exam.proctor_event', 'export', 'online_exam.proctor_event.export'),

  ('online_exam.learner_level_rule', 'view', 'online_exam.learner_level_rule.view'),
  ('online_exam.learner_level_rule', 'create', 'online_exam.learner_level_rule.create'),
  ('online_exam.learner_level_rule', 'update', 'online_exam.learner_level_rule.update'),
  ('online_exam.learner_level_rule', 'delete', 'online_exam.learner_level_rule.delete'),
  ('online_exam.learner_level_rule', 'export', 'online_exam.learner_level_rule.export'),

  ('online_exam.paper_question', 'view', 'online_exam.paper_question.view'),
  ('online_exam.paper_question', 'create', 'online_exam.paper_question.create'),
  ('online_exam.paper_question', 'update', 'online_exam.paper_question.update'),
  ('online_exam.paper_question', 'delete', 'online_exam.paper_question.delete'),
  ('online_exam.paper_question', 'export', 'online_exam.paper_question.export'),
  ('online_exam.paper_question', 'import', 'online_exam.paper_question.import'),

  ('online_exam.settings', 'configure', 'online_exam.settings.configure')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
