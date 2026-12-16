-- =====================================================================
-- 0039_autonomous_exam.sql
-- Module: autonomous_exam (Prompt 33: Exam office - autonomous)
-- Reason:
-- 1. Register 'assessment_exam_type' in lookup_list alongside existing
--    'result_type' and 'grade_card_remark' so "Setting - Assessment Exam Type"
--    uses shared lookup_value.
-- 2. Re-point marks_moderation.moderator_id and answer_booklet.evaluator_id
--    foreign keys from employee(id) to exam_moderator(id) so both internal
--    faculty and external evaluators/moderators registered in exam_moderator
--    can evaluate answer booklets and moderate marks uniformly.
-- 3. Expand result_template_column.operation CHECK constraint to accept all 30
--    Result Template column modes while keeping every existing operation code.
-- 4. Expand revaluation_request.status CHECK constraint for pending, reviewed,
--    recheck_confirmed, rejected, approved, and approved_pass states, and add
--    optional kind and linked_result_id columns for Re-evaluation and Backlog
--    Grievance workflows without creating separate approval/grievance tables.
-- 5. Add optional, defaulted additive columns required by Prompt 33 features
--    while keeping all schema_v2.sql table and column names untouched:
--    - exam.is_active (Exam Active / Inactive toggle)
--    - exam_form.created_at (Examination Form Added On column)
--    - exam_result.workflow_instance_id & parent_result_id (Result Approval
--      workflow engine integration & Result History linked results)
--    - answer_booklet.annotations (DVS page annotations, L1/L2/L3 multi-level
--      marks, and bulk annotated answer sheet export metadata)
--    - malpractice_case.rule_code (Rule 1 and Rule 2 malpractice marking)
--    - course_exam_setting.exam_category, applicable_credits, and
--      exclude_credit_based_sgpa (Exam-type credit & SGPA exclusion settings)
-- 6. Add targeted indexes and register all autonomous_exam.* permissions in
--    the platform permission catalog.
-- =====================================================================

INSERT INTO lookup_list (code, module_code, name, hierarchical, description)
VALUES (
  'assessment_exam_type',
  'autonomous_exam',
  'Assessment exam types',
  false,
  'Configurable assessment exam types and sub-categories for Autonomous Examination'
)
ON CONFLICT (code) DO NOTHING;

-- Align marks_moderation.moderator_id and answer_booklet.evaluator_id FKs to exam_moderator(id)
ALTER TABLE marks_moderation
  DROP CONSTRAINT IF EXISTS marks_moderation_moderator_id_fkey;
ALTER TABLE marks_moderation
  ADD CONSTRAINT marks_moderation_moderator_id_fkey
  FOREIGN KEY (moderator_id) REFERENCES exam_moderator(id);

ALTER TABLE answer_booklet
  DROP CONSTRAINT IF EXISTS answer_booklet_evaluator_id_fkey;
ALTER TABLE answer_booklet
  ADD CONSTRAINT answer_booklet_evaluator_id_fkey
  FOREIGN KEY (evaluator_id) REFERENCES exam_moderator(id);

-- Expand result_template_column operation modes (preserving all 14 original modes)
ALTER TABLE result_template_column
  DROP CONSTRAINT IF EXISTS result_template_column_operation_check;
ALTER TABLE result_template_column
  ADD CONSTRAINT result_template_column_operation_check
  CHECK (operation IN (
    'obtained_score','sum','average','percentage_of','total_exam_marks',
    'exam_marks','marks_out_of','percentage','best_of','grade','grade_point',
    'result','credits','custom',
    'highest','second_highest','lowest','conditional','latest_value',
    'division','multiply','multiply_columns','pass','pass_with_grace',
    'course_credits','obtained_credits','obtained_credits_custom',
    'credits_earned','combined_pass','combined_pass_custom',
    'applied_grace_marks','applied_grace_symbol','template_pass','template_cgpa'
  ));

-- Expand revaluation_request statuses and add kind + linked_result_id
ALTER TABLE revaluation_request
  DROP CONSTRAINT IF EXISTS revaluation_request_status_check;
ALTER TABLE revaluation_request
  ADD CONSTRAINT revaluation_request_status_check
  CHECK (status IN (
    'requested','pending','in_review','reviewed','recheck_confirmed',
    'changed','unchanged','rejected','approved','approved_pass'
  ));

ALTER TABLE revaluation_request
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'revaluation'
    CHECK (kind IN ('revaluation','recheck','photocopy','backlog_grievance')),
  ADD COLUMN IF NOT EXISTS linked_result_id BIGINT REFERENCES exam_result(id);

-- Additive defaulted columns on module tables
ALTER TABLE exam
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE exam_form
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE exam_result
  ADD COLUMN IF NOT EXISTS workflow_instance_id BIGINT REFERENCES workflow_instance(id),
  ADD COLUMN IF NOT EXISTS parent_result_id BIGINT REFERENCES exam_result(id);

ALTER TABLE answer_booklet
  ADD COLUMN IF NOT EXISTS annotations JSONB NOT NULL DEFAULT '{}';

ALTER TABLE malpractice_case
  ADD COLUMN IF NOT EXISTS rule_code TEXT NOT NULL DEFAULT 'rule_1'
    CHECK (rule_code IN ('rule_1','rule_2','other'));

ALTER TABLE course_exam_setting
  ADD COLUMN IF NOT EXISTS exam_category TEXT,
  ADD COLUMN IF NOT EXISTS applicable_credits NUMERIC(4,1),
  ADD COLUMN IF NOT EXISTS exclude_credit_based_sgpa BOOLEAN NOT NULL DEFAULT false;

-- Targeted indexes for COE dashboards, DVS evaluation, results, seating, and ledgers
CREATE INDEX IF NOT EXISTS idx_exam_session_inst_ay
  ON exam_session (institution_id, academic_year_id, is_active);
CREATE INDEX IF NOT EXISTS idx_assessment_inst_session
  ON assessment (institution_id, exam_session_id, status);
CREATE INDEX IF NOT EXISTS idx_exam_inst_assessment
  ON exam (institution_id, assessment_id)
  WHERE assessment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_exam_form_inst_session
  ON exam_form (institution_id, exam_session_id, is_active);
CREATE INDEX IF NOT EXISTS idx_exam_form_app_inst_form_status
  ON exam_form_application (institution_id, exam_form_id, status);
CREATE INDEX IF NOT EXISTS idx_exam_result_inst_session_status
  ON exam_result (institution_id, exam_session_id, status);
CREATE INDEX IF NOT EXISTS idx_course_result_exam_result
  ON course_result (exam_result_id)
  WHERE exam_result_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_term_result_exam_result
  ON term_result (exam_result_id)
  WHERE exam_result_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_exam_moderator_inst_active
  ON exam_moderator (institution_id, is_active);
CREATE INDEX IF NOT EXISTS idx_exam_mod_assign_exam_mod
  ON exam_moderator_assignment (institution_id, exam_id, moderator_id, level);
CREATE INDEX IF NOT EXISTS idx_answer_packet_inst_exam
  ON answer_sheet_packet (institution_id, exam_id, moderator_id);
CREATE INDEX IF NOT EXISTS idx_answer_booklet_inst_packet
  ON answer_booklet (institution_id, packet_id, status);
CREATE INDEX IF NOT EXISTS idx_hall_ticket_inst_exam_student
  ON hall_ticket (institution_id, exam_id, student_id);
CREATE INDEX IF NOT EXISTS idx_seat_assignment_inst_hall
  ON seat_assignment (institution_id, hall_id);
CREATE INDEX IF NOT EXISTS idx_revaluation_req_inst_status
  ON revaluation_request (institution_id, status, kind);
CREATE INDEX IF NOT EXISTS idx_grade_card_issue_inst_structure
  ON grade_card_issue (institution_id, structure_id, student_id);
CREATE INDEX IF NOT EXISTS idx_transcript_req_inst_student
  ON transcript_request (institution_id, student_id, status);

-- Register permissions in platform permission catalog
INSERT INTO permission (module, action, code) VALUES
  ('autonomous_exam.exam_session', 'view', 'autonomous_exam.exam_session.view'),
  ('autonomous_exam.exam_session', 'create', 'autonomous_exam.exam_session.create'),
  ('autonomous_exam.exam_session', 'update', 'autonomous_exam.exam_session.update'),
  ('autonomous_exam.exam_session', 'delete', 'autonomous_exam.exam_session.delete'),
  ('autonomous_exam.exam_session', 'export', 'autonomous_exam.exam_session.export'),

  ('autonomous_exam.assessment', 'view', 'autonomous_exam.assessment.view'),
  ('autonomous_exam.assessment', 'create', 'autonomous_exam.assessment.create'),
  ('autonomous_exam.assessment', 'update', 'autonomous_exam.assessment.update'),
  ('autonomous_exam.assessment', 'delete', 'autonomous_exam.assessment.delete'),
  ('autonomous_exam.assessment', 'export', 'autonomous_exam.assessment.export'),
  ('autonomous_exam.assessment', 'import', 'autonomous_exam.assessment.import'),
  ('autonomous_exam.assessment', 'approve', 'autonomous_exam.assessment.approve'),

  ('autonomous_exam.assessment_type', 'view', 'autonomous_exam.assessment_type.view'),
  ('autonomous_exam.assessment_type', 'create', 'autonomous_exam.assessment_type.create'),
  ('autonomous_exam.assessment_type', 'update', 'autonomous_exam.assessment_type.update'),
  ('autonomous_exam.assessment_type', 'delete', 'autonomous_exam.assessment_type.delete'),
  ('autonomous_exam.assessment_type', 'export', 'autonomous_exam.assessment_type.export'),

  ('autonomous_exam.exam', 'view', 'autonomous_exam.exam.view'),
  ('autonomous_exam.exam', 'create', 'autonomous_exam.exam.create'),
  ('autonomous_exam.exam', 'update', 'autonomous_exam.exam.update'),
  ('autonomous_exam.exam', 'delete', 'autonomous_exam.exam.delete'),
  ('autonomous_exam.exam', 'export', 'autonomous_exam.exam.export'),
  ('autonomous_exam.exam', 'import', 'autonomous_exam.exam.import'),
  ('autonomous_exam.exam', 'approve', 'autonomous_exam.exam.approve'),

  ('autonomous_exam.exam_form', 'view', 'autonomous_exam.exam_form.view'),
  ('autonomous_exam.exam_form', 'create', 'autonomous_exam.exam_form.create'),
  ('autonomous_exam.exam_form', 'update', 'autonomous_exam.exam_form.update'),
  ('autonomous_exam.exam_form', 'delete', 'autonomous_exam.exam_form.delete'),
  ('autonomous_exam.exam_form', 'export', 'autonomous_exam.exam_form.export'),

  ('autonomous_exam.exam_form_application', 'view', 'autonomous_exam.exam_form_application.view'),
  ('autonomous_exam.exam_form_application', 'create', 'autonomous_exam.exam_form_application.create'),
  ('autonomous_exam.exam_form_application', 'update', 'autonomous_exam.exam_form_application.update'),
  ('autonomous_exam.exam_form_application', 'delete', 'autonomous_exam.exam_form_application.delete'),
  ('autonomous_exam.exam_form_application', 'export', 'autonomous_exam.exam_form_application.export'),
  ('autonomous_exam.exam_form_application', 'approve', 'autonomous_exam.exam_form_application.approve'),

  ('autonomous_exam.exam_form_course', 'view', 'autonomous_exam.exam_form_course.view'),
  ('autonomous_exam.exam_form_course', 'create', 'autonomous_exam.exam_form_course.create'),
  ('autonomous_exam.exam_form_course', 'update', 'autonomous_exam.exam_form_course.update'),
  ('autonomous_exam.exam_form_course', 'delete', 'autonomous_exam.exam_form_course.delete'),
  ('autonomous_exam.exam_form_course', 'export', 'autonomous_exam.exam_form_course.export'),

  ('autonomous_exam.exam_result', 'view', 'autonomous_exam.exam_result.view'),
  ('autonomous_exam.exam_result', 'create', 'autonomous_exam.exam_result.create'),
  ('autonomous_exam.exam_result', 'update', 'autonomous_exam.exam_result.update'),
  ('autonomous_exam.exam_result', 'delete', 'autonomous_exam.exam_result.delete'),
  ('autonomous_exam.exam_result', 'export', 'autonomous_exam.exam_result.export'),
  ('autonomous_exam.exam_result', 'import', 'autonomous_exam.exam_result.import'),
  ('autonomous_exam.exam_result', 'approve', 'autonomous_exam.exam_result.approve'),

  ('autonomous_exam.course_result', 'view', 'autonomous_exam.course_result.view'),
  ('autonomous_exam.course_result', 'create', 'autonomous_exam.course_result.create'),
  ('autonomous_exam.course_result', 'update', 'autonomous_exam.course_result.update'),
  ('autonomous_exam.course_result', 'delete', 'autonomous_exam.course_result.delete'),
  ('autonomous_exam.course_result', 'export', 'autonomous_exam.course_result.export'),
  ('autonomous_exam.course_result', 'import', 'autonomous_exam.course_result.import'),

  ('autonomous_exam.term_result', 'view', 'autonomous_exam.term_result.view'),
  ('autonomous_exam.term_result', 'create', 'autonomous_exam.term_result.create'),
  ('autonomous_exam.term_result', 'update', 'autonomous_exam.term_result.update'),
  ('autonomous_exam.term_result', 'delete', 'autonomous_exam.term_result.delete'),
  ('autonomous_exam.term_result', 'export', 'autonomous_exam.term_result.export'),

  ('autonomous_exam.exam_moderator', 'view', 'autonomous_exam.exam_moderator.view'),
  ('autonomous_exam.exam_moderator', 'create', 'autonomous_exam.exam_moderator.create'),
  ('autonomous_exam.exam_moderator', 'update', 'autonomous_exam.exam_moderator.update'),
  ('autonomous_exam.exam_moderator', 'delete', 'autonomous_exam.exam_moderator.delete'),
  ('autonomous_exam.exam_moderator', 'export', 'autonomous_exam.exam_moderator.export'),

  ('autonomous_exam.exam_moderator_assignment', 'view', 'autonomous_exam.exam_moderator_assignment.view'),
  ('autonomous_exam.exam_moderator_assignment', 'create', 'autonomous_exam.exam_moderator_assignment.create'),
  ('autonomous_exam.exam_moderator_assignment', 'update', 'autonomous_exam.exam_moderator_assignment.update'),
  ('autonomous_exam.exam_moderator_assignment', 'delete', 'autonomous_exam.exam_moderator_assignment.delete'),
  ('autonomous_exam.exam_moderator_assignment', 'export', 'autonomous_exam.exam_moderator_assignment.export'),

  ('autonomous_exam.marks_moderation', 'view', 'autonomous_exam.marks_moderation.view'),
  ('autonomous_exam.marks_moderation', 'create', 'autonomous_exam.marks_moderation.create'),
  ('autonomous_exam.marks_moderation', 'update', 'autonomous_exam.marks_moderation.update'),
  ('autonomous_exam.marks_moderation', 'delete', 'autonomous_exam.marks_moderation.delete'),
  ('autonomous_exam.marks_moderation', 'export', 'autonomous_exam.marks_moderation.export'),
  ('autonomous_exam.marks_moderation', 'approve', 'autonomous_exam.marks_moderation.approve'),

  ('autonomous_exam.moderation_criteria', 'view', 'autonomous_exam.moderation_criteria.view'),
  ('autonomous_exam.moderation_criteria', 'create', 'autonomous_exam.moderation_criteria.create'),
  ('autonomous_exam.moderation_criteria', 'update', 'autonomous_exam.moderation_criteria.update'),
  ('autonomous_exam.moderation_criteria', 'delete', 'autonomous_exam.moderation_criteria.delete'),
  ('autonomous_exam.moderation_criteria', 'export', 'autonomous_exam.moderation_criteria.export'),

  ('autonomous_exam.revaluation_request', 'view', 'autonomous_exam.revaluation_request.view'),
  ('autonomous_exam.revaluation_request', 'create', 'autonomous_exam.revaluation_request.create'),
  ('autonomous_exam.revaluation_request', 'update', 'autonomous_exam.revaluation_request.update'),
  ('autonomous_exam.revaluation_request', 'delete', 'autonomous_exam.revaluation_request.delete'),
  ('autonomous_exam.revaluation_request', 'export', 'autonomous_exam.revaluation_request.export'),
  ('autonomous_exam.revaluation_request', 'approve', 'autonomous_exam.revaluation_request.approve'),

  ('autonomous_exam.result_ledger', 'view', 'autonomous_exam.result_ledger.view'),
  ('autonomous_exam.result_ledger', 'create', 'autonomous_exam.result_ledger.create'),
  ('autonomous_exam.result_ledger', 'update', 'autonomous_exam.result_ledger.update'),
  ('autonomous_exam.result_ledger', 'delete', 'autonomous_exam.result_ledger.delete'),
  ('autonomous_exam.result_ledger', 'export', 'autonomous_exam.result_ledger.export'),

  ('autonomous_exam.grade_card_issue', 'view', 'autonomous_exam.grade_card_issue.view'),
  ('autonomous_exam.grade_card_issue', 'create', 'autonomous_exam.grade_card_issue.create'),
  ('autonomous_exam.grade_card_issue', 'update', 'autonomous_exam.grade_card_issue.update'),
  ('autonomous_exam.grade_card_issue', 'delete', 'autonomous_exam.grade_card_issue.delete'),
  ('autonomous_exam.grade_card_issue', 'export', 'autonomous_exam.grade_card_issue.export'),

  ('autonomous_exam.transcript_request', 'view', 'autonomous_exam.transcript_request.view'),
  ('autonomous_exam.transcript_request', 'create', 'autonomous_exam.transcript_request.create'),
  ('autonomous_exam.transcript_request', 'update', 'autonomous_exam.transcript_request.update'),
  ('autonomous_exam.transcript_request', 'delete', 'autonomous_exam.transcript_request.delete'),
  ('autonomous_exam.transcript_request', 'export', 'autonomous_exam.transcript_request.export'),
  ('autonomous_exam.transcript_request', 'approve', 'autonomous_exam.transcript_request.approve'),

  ('autonomous_exam.settings', 'configure', 'autonomous_exam.settings.configure'),
  ('autonomous_exam.settings', 'approve', 'autonomous_exam.settings.approve')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
