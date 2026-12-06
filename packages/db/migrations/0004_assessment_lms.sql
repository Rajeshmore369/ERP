-- 04b. ASSESSMENT, EXAM OFFICE, FEEDBACK, LMS, MENTORING, PLACEMENT, ALUMNI
-- Docs modules: Online Exam, Assignment (Internal Test), Result Analysis, Question Bank,
-- Autonomous Examination (Assessment), Online Feedback, Learning Management System,
-- Online Courses, Rubrics, Peer Learning, Mentoring, Training and Placement, Alumni.
-- =====================================================================

-- ---------- Question bank / Online exam ----------
ALTER TABLE question
  ADD COLUMN IF NOT EXISTS explanation    TEXT,              -- model answer / explanation text
  ADD COLUMN IF NOT EXISTS image_file_id  BIGINT REFERENCES stored_file(id),
  ADD COLUMN IF NOT EXISTS image_px       JSONB,             -- custom pixel dimensions in papers
  ADD COLUMN IF NOT EXISTS is_active      BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE exam
  ADD COLUMN IF NOT EXISTS offering_id        BIGINT REFERENCES course_offering(id),
  ADD COLUMN IF NOT EXISTS show_result_to_students BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS proctoring         BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS requires_model_answer BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS created_by         BIGINT REFERENCES app_user(id);

CREATE TABLE exam_assignment (                       -- assign an online exam to students / groups
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  exam_id        BIGINT NOT NULL REFERENCES exam(id) ON DELETE CASCADE,
  student_id     BIGINT REFERENCES student(id),
  section_id     BIGINT REFERENCES section(id),
  opens_at       TIMESTAMPTZ,
  closes_at      TIMESTAMPTZ,
  CHECK (student_id IS NOT NULL OR section_id IS NOT NULL)
);

CREATE TABLE proctor_event (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  attempt_id BIGINT NOT NULL REFERENCES exam_attempt(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('tab_switch','face_missing','multiple_faces','fullscreen_exit','copy_paste','snapshot')),
  snapshot_file_id BIGINT REFERENCES stored_file(id),
  at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Advanced / slow learner rules used by online exam, assignments and result analysis
CREATE TABLE learner_level_rule (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  module_code    TEXT NOT NULL,
  offering_id    BIGINT REFERENCES course_offering(id),
  levels         JSONB NOT NULL,                    -- [{"name":"slow","max_pct":40},{"name":"advanced","min_pct":75}]
  remedial_assignment BOOLEAN NOT NULL DEFAULT false
);

-- ---------- Assignment (Internal Test): Type A (file/questions upload), B (questions), C (objective) ----------
CREATE TABLE assignment (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  offering_id    BIGINT NOT NULL REFERENCES course_offering(id),
  parent_id      BIGINT REFERENCES assignment(id),  -- assignment sets / sub-assignments
  assignment_type TEXT NOT NULL CHECK (assignment_type IN ('A','B','C')),
  title          TEXT NOT NULL,
  instructions   TEXT,
  file_id        BIGINT REFERENCES stored_file(id),
  max_marks      NUMERIC(6,2),
  due_at         TIMESTAMPTZ,
  is_remedial    BOOLEAN NOT NULL DEFAULT false,
  grading_closed BOOLEAN NOT NULL DEFAULT false,
  status         TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','assigned','closed')),
  created_by     BIGINT REFERENCES employee(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE assignment_question (
  assignment_id BIGINT NOT NULL REFERENCES assignment(id) ON DELETE CASCADE,
  question_id   BIGINT NOT NULL REFERENCES question(id),
  seq           SMALLINT NOT NULL,
  marks         NUMERIC(6,2),
  PRIMARY KEY (assignment_id, question_id)
);
CREATE TABLE assignment_submission (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  assignment_id  BIGINT NOT NULL REFERENCES assignment(id) ON DELETE CASCADE,
  student_id     BIGINT NOT NULL REFERENCES student(id),
  file_ids       BIGINT[],
  answers        JSONB,
  submitted_at   TIMESTAMPTZ,
  status         TEXT NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned','submitted','change_requested','graded','unassigned')),
  marks          NUMERIC(6,2),
  grade          TEXT,
  learner_level  TEXT,
  feedback       TEXT,
  graded_by      BIGINT REFERENCES employee(id),
  graded_at      TIMESTAMPTZ,
  UNIQUE (assignment_id, student_id)
);

-- ---------- Result Analysis (internal exams per course) ----------
CREATE TABLE exam_module_template (                  -- Exam monitoring / manage examination templates
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  modules        JSONB NOT NULL,                    -- [{"name":"Unit test 1","max":20,"kind":"theory"}]
  is_active      BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE exam_module_template_user (
  template_id BIGINT NOT NULL REFERENCES exam_module_template(id) ON DELETE CASCADE,
  user_id     BIGINT NOT NULL REFERENCES app_user(id),
  PRIMARY KEY (template_id, user_id)
);

CREATE TABLE result_sheet (                          -- "View analysis (new)": per-offering result sheet
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  offering_id    BIGINT NOT NULL REFERENCES course_offering(id),
  template_id    BIGINT REFERENCES exam_module_template(id),
  columns        JSONB NOT NULL,                    -- considered exams, sum / average / highest / second highest
  round_off      SMALLINT,
  score_out_of   NUMERIC(6,2),
  custom_weightage JSONB,
  published_at   TIMESTAMPTZ,
  last_marks_update_at TIMESTAMPTZ
);

CREATE TABLE result_update_request (                 -- request to unpublish / correct a published result
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  result_sheet_id BIGINT NOT NULL REFERENCES result_sheet(id),
  requested_by   BIGINT NOT NULL REFERENCES app_user(id),
  reason         TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined')),
  decided_by     BIGINT REFERENCES app_user(id),
  decided_at     TIMESTAMPTZ
);

-- ---------- Autonomous Examination (Controller of Examinations) ----------
CREATE TABLE exam_session (                          -- e.g. "Nov-Dec 2026 regular"
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  academic_year_id BIGINT NOT NULL REFERENCES academic_year(id),
  title            TEXT NOT NULL,
  month_year       DATE,
  is_active        BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (institution_id, title)
);

CREATE TABLE assessment_type (                       -- regular, backlog, supplementary, internal, practical ...
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  is_external    BOOLEAN NOT NULL DEFAULT true,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (institution_id, name)
);

CREATE TABLE assessment (                            -- one examination event for a programme / semester
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id     BIGINT NOT NULL REFERENCES institution(id),
  exam_session_id    BIGINT NOT NULL REFERENCES exam_session(id),
  assessment_type_id BIGINT NOT NULL REFERENCES assessment_type(id),
  title              TEXT NOT NULL,
  program_id         BIGINT REFERENCES program(id),
  semester_no        SMALLINT,
  faculty_can_add_exams     BOOLEAN NOT NULL DEFAULT false,
  hall_ticket_fee_restriction BOOLEAN NOT NULL DEFAULT false,
  hall_ticket_template_id   BIGINT REFERENCES document_template(id),
  marks_entry_until         TIMESTAMPTZ,
  answer_sheet_view_until   TIMESTAMPTZ,
  status             TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','in_progress','evaluated','closed')),
  created_by         BIGINT REFERENCES app_user(id),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE exam
  ADD COLUMN IF NOT EXISTS assessment_id        BIGINT REFERENCES assessment(id),
  ADD COLUMN IF NOT EXISTS paper_setter_id      BIGINT REFERENCES person(id),
  ADD COLUMN IF NOT EXISTS question_paper_pattern_id BIGINT;   -- FK added below

CREATE TABLE question_paper_pattern (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  header_template_id BIGINT REFERENCES document_template(id),
  sections       JSONB NOT NULL,                    -- sections, question counts, choices, marks, CO / bloom constraints
  total_marks    NUMERIC(6,2) NOT NULL,
  is_active      BOOLEAN NOT NULL DEFAULT true
);
ALTER TABLE exam ADD CONSTRAINT exam_qpp_fk FOREIGN KEY (question_paper_pattern_id) REFERENCES question_paper_pattern(id);

CREATE TABLE question_paper_review (                 -- secure question paper approver workflow
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  paper_set_id   BIGINT NOT NULL REFERENCES paper_set(id),
  reviewer_id    BIGINT NOT NULL REFERENCES person(id),
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','changes_requested')),
  remarks        TEXT,
  reviewed_at    TIMESTAMPTZ
);

ALTER TABLE exam_hall
  ADD COLUMN IF NOT EXISTS building_id BIGINT REFERENCES campus_building(id),
  ADD COLUMN IF NOT EXISTS floor_no    SMALLINT,
  ADD COLUMN IF NOT EXISTS capacity    INT,
  ADD COLUMN IF NOT EXISTS is_active   BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE exam_fee_head (                         -- exam fee heads and re-evaluation fee heads
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  kind           TEXT NOT NULL CHECK (kind IN ('exam','revaluation','photocopy','transcript','late_fee')),
  name           TEXT NOT NULL,
  amount         NUMERIC(12,2) NOT NULL,
  per            TEXT NOT NULL DEFAULT 'form' CHECK (per IN ('form','course','credit','page')),
  fee_head_id    BIGINT REFERENCES fee_head(id),
  is_active      BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE grace_mark_rule (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  grace_type     TEXT NOT NULL,                     -- passing, distinction, NSS/NCC/sports ...
  rule           JSONB NOT NULL,                    -- max per course, max per term, conditions
  is_active      BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE passing_rule (                          -- year-wise passing rule
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  title          TEXT NOT NULL,
  program_id     BIGINT REFERENCES program(id),
  year_no        SMALLINT,
  rule           JSONB NOT NULL                     -- min internal / external / total, ATKT limits, carry-over
);

CREATE TABLE grade_pattern (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  kind           TEXT NOT NULL CHECK (kind IN ('absolute','relative')),
  applies_to     TEXT,                              -- all, theory, practical, grade-based subjects
  relative_method JSONB,                            -- mean / standard deviation bands
  is_active      BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE grade_pattern_band (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  grade_pattern_id BIGINT NOT NULL REFERENCES grade_pattern(id) ON DELETE CASCADE,
  grade            TEXT NOT NULL,
  min_value        NUMERIC(6,2) NOT NULL,
  max_value        NUMERIC(6,2) NOT NULL,
  grade_point      NUMERIC(4,2) NOT NULL,
  is_pass          BOOLEAN NOT NULL DEFAULT true,
  remark           TEXT
);

CREATE TABLE grade_penalty (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  config         JSONB NOT NULL                     -- e.g. backlog attempts cap grade at B
);

CREATE TABLE course_exam_setting (                   -- Course-wise setting as per assessment type
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id     BIGINT NOT NULL REFERENCES institution(id),
  course_id          BIGINT NOT NULL REFERENCES course(id),
  assessment_type_id BIGINT NOT NULL REFERENCES assessment_type(id),
  passing_rule_id    BIGINT REFERENCES passing_rule(id),
  grade_pattern_id   BIGINT REFERENCES grade_pattern(id),
  grade_penalty_id   BIGINT REFERENCES grade_penalty(id),
  consider_for_sgpa  BOOLEAN NOT NULL DEFAULT true,
  regular_fee        NUMERIC(12,2),
  backlog_fee        NUMERIC(12,2),
  UNIQUE (course_id, assessment_type_id)
);

CREATE TABLE result_template (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  is_active      BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE result_template_column (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  template_id BIGINT NOT NULL REFERENCES result_template(id) ON DELETE CASCADE,
  seq         SMALLINT NOT NULL,
  name        TEXT NOT NULL,
  operation   TEXT NOT NULL CHECK (operation IN ('obtained_score','sum','average','percentage_of','total_exam_marks',
                'exam_marks','marks_out_of','percentage','best_of','grade','grade_point','result','credits','custom')),
  operands    JSONB NOT NULL DEFAULT '[]'
);

CREATE TABLE moderation_criteria (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  config         JSONB NOT NULL                     -- difference threshold for third valuation, sample %
);

CREATE TABLE exam_moderator (                        -- internal or external evaluators / moderators
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  person_id      BIGINT NOT NULL REFERENCES person(id),
  is_external    BOOLEAN NOT NULL DEFAULT false,
  organisation   TEXT,
  course_ids     BIGINT[],
  is_active      BOOLEAN NOT NULL DEFAULT true,
  credentials_sent_at TIMESTAMPTZ
);
CREATE TABLE exam_moderator_assignment (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  exam_id        BIGINT NOT NULL REFERENCES exam(id),
  moderator_id   BIGINT NOT NULL REFERENCES exam_moderator(id),
  level          SMALLINT NOT NULL DEFAULT 1,
  deadline       TIMESTAMPTZ,
  role           TEXT NOT NULL DEFAULT 'evaluator' CHECK (role IN ('paper_setter','evaluator','moderator','re_evaluator'))
);
CREATE TABLE moderator_suggestion (                  -- faculty recommends moderators per subject
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  course_id      BIGINT NOT NULL REFERENCES course(id),
  suggested_by   BIGINT NOT NULL REFERENCES employee(id),
  moderator_name TEXT NOT NULL,
  moderator_contact JSONB,
  status         TEXT NOT NULL DEFAULT 'suggested' CHECK (status IN ('suggested','accepted','rejected'))
);

CREATE TABLE answer_sheet_packet (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  exam_id        BIGINT NOT NULL REFERENCES exam(id),
  packet_no      TEXT NOT NULL,
  moderator_id   BIGINT REFERENCES exam_moderator(id),
  sheet_count    INT NOT NULL DEFAULT 0,
  is_locked      BOOLEAN NOT NULL DEFAULT false,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (exam_id, packet_no)
);
ALTER TABLE answer_booklet
  ADD COLUMN IF NOT EXISTS packet_id BIGINT REFERENCES answer_sheet_packet(id),
  ADD COLUMN IF NOT EXISTS uploaded_at TIMESTAMPTZ;

CREATE TABLE detention_record (                      -- detention / condonation
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  assessment_id  BIGINT NOT NULL REFERENCES assessment(id),
  student_id     BIGINT NOT NULL REFERENCES student(id),
  course_id      BIGINT REFERENCES course(id),
  kind           TEXT NOT NULL CHECK (kind IN ('detained','condoned')),
  reason         TEXT,
  fee_amount     NUMERIC(12,2),
  decided_by     BIGINT REFERENCES app_user(id)
);

CREATE TABLE malpractice_case (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  exam_id        BIGINT NOT NULL REFERENCES exam(id),
  student_id     BIGINT NOT NULL REFERENCES student(id),
  description    TEXT NOT NULL,
  reported_by    BIGINT REFERENCES app_user(id),
  action         TEXT,
  status         TEXT NOT NULL DEFAULT 'reported' CHECK (status IN ('reported','under_review','penalised','dismissed'))
);

CREATE TABLE exam_form (                             -- examination forms with fee, attendance and subject rules
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id     BIGINT NOT NULL REFERENCES institution(id),
  exam_session_id    BIGINT NOT NULL REFERENCES exam_session(id),
  title              TEXT NOT NULL,
  semester_type      TEXT CHECK (semester_type IN ('odd','even','all')),
  includes           TEXT[] NOT NULL DEFAULT '{regular}',  -- regular, assessment exams, backlog
  form_definition_id BIGINT REFERENCES form_definition(id),
  fee_applicable     BOOLEAN NOT NULL DEFAULT true,
  fee_restriction    BOOLEAN NOT NULL DEFAULT false,  -- block if fees unpaid
  attendance_restriction BOOLEAN NOT NULL DEFAULT false,
  auto_select_subjects BOOLEAN NOT NULL DEFAULT true,
  lock_subject_selection BOOLEAN NOT NULL DEFAULT false,
  integration_account_id BIGINT REFERENCES integration_account(id),
  accepts_responses  BOOLEAN NOT NULL DEFAULT true,
  is_active          BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE exam_form_application (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  exam_form_id   BIGINT NOT NULL REFERENCES exam_form(id),
  student_id     BIGINT NOT NULL REFERENCES student(id),
  form_response_id BIGINT REFERENCES form_response(id),
  status         TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('draft','submitted','approved','rejected','registered')),
  fee_amount     NUMERIC(12,2),
  gateway_order_id BIGINT REFERENCES gateway_order(id),
  payment_id     BIGINT REFERENCES payment(id),
  acknowledged_offline BOOLEAN NOT NULL DEFAULT false,
  submitted_at   TIMESTAMPTZ,
  UNIQUE (exam_form_id, student_id)
);
CREATE TABLE exam_form_course (
  application_id BIGINT NOT NULL REFERENCES exam_form_application(id) ON DELETE CASCADE,
  course_id      BIGINT NOT NULL REFERENCES course(id),
  kind           TEXT NOT NULL DEFAULT 'regular' CHECK (kind IN ('regular','backlog','improvement')),
  PRIMARY KEY (application_id, course_id)
);

CREATE TABLE exam_result (                           -- a calculated result for an exam session
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  exam_session_id  BIGINT NOT NULL REFERENCES exam_session(id),
  assessment_id    BIGINT REFERENCES assessment(id),
  title            TEXT NOT NULL,
  result_type_id   BIGINT REFERENCES lookup_value(id),     -- list 'result_type'
  template_id      BIGINT REFERENCES result_template(id),
  is_external      BOOLEAN NOT NULL DEFAULT true,
  consider_for_sgpa BOOLEAN NOT NULL DEFAULT true,
  status           TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','calculated','pending_approval','approved','published','locked')),
  published_at     TIMESTAMPTZ,
  website_slug     TEXT UNIQUE,                     -- public result website link
  is_active        BOOLEAN NOT NULL DEFAULT true
);
ALTER TABLE course_result ADD COLUMN IF NOT EXISTS exam_result_id BIGINT REFERENCES exam_result(id);
ALTER TABLE term_result   ADD COLUMN IF NOT EXISTS exam_result_id BIGINT REFERENCES exam_result(id);

CREATE TABLE result_ledger (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  title          TEXT NOT NULL,
  columns        JSONB NOT NULL DEFAULT '[]',       -- custom ledger columns and mappings
  is_active      BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE result_ledger_source (
  ledger_id      BIGINT NOT NULL REFERENCES result_ledger(id) ON DELETE CASCADE,
  exam_result_id BIGINT NOT NULL REFERENCES exam_result(id),
  consider_backlog BOOLEAN NOT NULL DEFAULT false,
  only_these_students BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (ledger_id, exam_result_id)
);

CREATE TABLE grade_card_structure (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  academic_year_id BIGINT NOT NULL REFERENCES academic_year(id),
  program_id       BIGINT REFERENCES program(id),
  template_id      BIGINT NOT NULL REFERENCES document_template(id),
  config           JSONB NOT NULL
);
CREATE TABLE grade_card_issue (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  structure_id   BIGINT NOT NULL REFERENCES grade_card_structure(id),
  student_id     BIGINT NOT NULL REFERENCES student(id),
  exam_result_id BIGINT REFERENCES exam_result(id),
  serial_no      TEXT NOT NULL,
  remark_ids     BIGINT[],                          -- from list 'grade_card_remark'
  file_id        BIGINT REFERENCES stored_file(id),
  issued_on      DATE NOT NULL DEFAULT current_date,
  UNIQUE (institution_id, serial_no)
);

CREATE TABLE evaluation_remuneration (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  moderator_id   BIGINT NOT NULL REFERENCES exam_moderator(id),
  exam_id        BIGINT NOT NULL REFERENCES exam(id),
  sheets_evaluated INT NOT NULL,
  rate           NUMERIC(10,2) NOT NULL,
  amount         NUMERIC(12,2) NOT NULL,
  paid_on        DATE
);

ALTER TABLE revaluation_request
  ADD COLUMN IF NOT EXISTS re_evaluator_id BIGINT REFERENCES exam_moderator(id),
  ADD COLUMN IF NOT EXISTS revised_marks   NUMERIC(6,2),
  ADD COLUMN IF NOT EXISTS gateway_order_id BIGINT REFERENCES gateway_order(id);

-- ---------- Online Feedback ----------
CREATE TABLE feedback_category (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  stakeholder    TEXT NOT NULL CHECK (stakeholder IN ('student','teaching','non_teaching','alumni','parent','employer','external','institute')),
  parent_id      BIGINT REFERENCES feedback_category(id),
  is_active      BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE feedback_category_access (
  category_id BIGINT NOT NULL REFERENCES feedback_category(id) ON DELETE CASCADE,
  employee_id BIGINT NOT NULL REFERENCES employee(id),
  PRIMARY KEY (category_id, employee_id)
);
ALTER TABLE feedback_question
  ADD COLUMN IF NOT EXISTS category_id BIGINT REFERENCES feedback_category(id),
  ADD COLUMN IF NOT EXISTS section     TEXT,
  ADD COLUMN IF NOT EXISTS po_ids      BIGINT[];
ALTER TABLE feedback_survey
  ADD COLUMN IF NOT EXISTS category_id   BIGINT REFERENCES feedback_category(id),
  ADD COLUMN IF NOT EXISTS stage         TEXT,                -- pre / post
  ADD COLUMN IF NOT EXISTS is_blocked    BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS public_slug   TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS analysis_public BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS letter_template_id BIGINT REFERENCES document_template(id);
CREATE TABLE feedback_assignee (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  survey_id      BIGINT NOT NULL REFERENCES feedback_survey(id) ON DELETE CASCADE,
  person_id      BIGINT REFERENCES person(id),
  section_id     BIGINT REFERENCES section(id),
  external_email CITEXT,
  responded_at   TIMESTAMPTZ
);

-- ---------- LMS / Online Courses ----------
ALTER TABLE lms_course
  ADD COLUMN IF NOT EXISTS visibility    TEXT NOT NULL DEFAULT 'institute',   -- institute, public, global
  ADD COLUMN IF NOT EXISTS public_slug   TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS self_enrol    BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS certificate_template_id BIGINT REFERENCES document_template(id),
  ADD COLUMN IF NOT EXISTS config        JSONB NOT NULL DEFAULT '{}';
ALTER TABLE lms_content
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'draft';     -- draft, in_progress, pending, approved, change_requested

CREATE TABLE lms_content_review (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  content_id     BIGINT NOT NULL REFERENCES lms_content(id) ON DELETE CASCADE,
  reviewer_id    BIGINT NOT NULL REFERENCES employee(id),
  decision       TEXT NOT NULL CHECK (decision IN ('approved','change_requested')),
  remarks        TEXT,
  decided_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE lms_unit_syllabus_link (
  lms_module_id    BIGINT NOT NULL REFERENCES lms_module(id) ON DELETE CASCADE,
  syllabus_unit_id BIGINT NOT NULL REFERENCES syllabus_unit(id),
  PRIMARY KEY (lms_module_id, syllabus_unit_id)
);
CREATE TABLE lms_rating (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  lms_course_id BIGINT NOT NULL REFERENCES lms_course(id) ON DELETE CASCADE,
  person_id     BIGINT REFERENCES person(id),
  external_learner_id BIGINT,
  rating        SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment       TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE lms_progress (
  enrollment_id BIGINT NOT NULL REFERENCES lms_enrollment(id) ON DELETE CASCADE,
  content_id    BIGINT NOT NULL REFERENCES lms_content(id) ON DELETE CASCADE,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  attempt_no    SMALLINT NOT NULL DEFAULT 1,
  score         NUMERIC(6,2),
  completed_at  TIMESTAMPTZ,
  PRIMARY KEY (enrollment_id, content_id, attempt_no)
);
CREATE TABLE lms_course_assignment (                 -- "Employee's learnings": assign course, due date, reminders
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  lms_course_id  BIGINT NOT NULL REFERENCES lms_course(id),
  person_id      BIGINT NOT NULL REFERENCES person(id),
  instructor_id  BIGINT REFERENCES employee(id),
  due_on         DATE,
  last_reminded_at TIMESTAMPTZ,
  assigned_by    BIGINT REFERENCES app_user(id)
);
CREATE TABLE external_learner (                      -- Online courses sign-up / global learners
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  email          CITEXT NOT NULL,
  phone          TEXT,
  password_hash  TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institution_id, email)
);
ALTER TABLE lms_rating ADD CONSTRAINT lms_rating_learner_fk FOREIGN KEY (external_learner_id) REFERENCES external_learner(id);
ALTER TABLE lms_enrollment
  ADD COLUMN IF NOT EXISTS external_learner_id BIGINT REFERENCES external_learner(id),
  ADD COLUMN IF NOT EXISTS certificate_file_id BIGINT REFERENCES stored_file(id);
ALTER TABLE lms_enrollment ALTER COLUMN person_id DROP NOT NULL;

-- Institute collaboration: visible to both colleges (custom RLS policy in 06_rls.sql)
CREATE TABLE lms_collaboration_request (
  id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sender_institution_id   BIGINT NOT NULL REFERENCES institution(id),
  receiver_institution_id BIGINT NOT NULL REFERENCES institution(id),
  lms_course_id           BIGINT NOT NULL REFERENCES lms_course(id),
  status                  TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined')),
  requested_by            BIGINT REFERENCES app_user(id),
  decided_by              BIGINT REFERENCES app_user(id),
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at              TIMESTAMPTZ
);

-- ---------- Rubrics ----------
CREATE TABLE rubric_level (
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  rubric_id BIGINT NOT NULL REFERENCES rubric(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,                          -- excellent, good, fair ...
  score     NUMERIC(5,2) NOT NULL,
  seq       SMALLINT NOT NULL
);
ALTER TABLE student_work
  ADD COLUMN IF NOT EXISTS project_type_id BIGINT REFERENCES lookup_value(id),
  ADD COLUMN IF NOT EXISTS rubric_weightage JSONB;

-- ---------- Peer Learning ----------
CREATE TABLE peer_post (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  author_user_id BIGINT NOT NULL REFERENCES app_user(id),
  scope          TEXT NOT NULL DEFAULT 'local' CHECK (scope IN ('local','global')),
  course_id      BIGINT REFERENCES course(id),
  title          TEXT NOT NULL,
  body           TEXT NOT NULL,
  file_ids       BIGINT[],
  is_active      BOOLEAN NOT NULL DEFAULT true,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE peer_answer (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  post_id        BIGINT NOT NULL REFERENCES peer_post(id) ON DELETE CASCADE,
  author_user_id BIGINT NOT NULL REFERENCES app_user(id),
  body           TEXT NOT NULL,
  is_accepted    BOOLEAN NOT NULL DEFAULT false,
  upvotes        INT NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Mentoring ----------
CREATE TABLE mentoring_question (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  body           TEXT NOT NULL,
  kind           TEXT NOT NULL DEFAULT 'text' CHECK (kind IN ('text','choice','rating')),
  options        JSONB,
  is_active      BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE mentoring_response (
  meeting_id   BIGINT NOT NULL REFERENCES mentoring_meeting(id) ON DELETE CASCADE,
  question_id  BIGINT NOT NULL REFERENCES mentoring_question(id),
  student_id   BIGINT NOT NULL REFERENCES student(id),
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  response     TEXT,
  mentor_reply TEXT,
  PRIMARY KEY (meeting_id, question_id, student_id)
);
CREATE TABLE mentoring_guideline (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  kind           TEXT NOT NULL CHECK (kind IN ('rule','guideline')),
  title          TEXT NOT NULL,
  body           TEXT,
  file_id        BIGINT REFERENCES stored_file(id)
);
CREATE TABLE mentee_transfer (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  student_id       BIGINT NOT NULL REFERENCES student(id),
  from_mentor_id   BIGINT NOT NULL REFERENCES employee(id),
  to_mentor_id     BIGINT NOT NULL REFERENCES employee(id),
  status           TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','declined')),
  requested_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at       TIMESTAMPTZ
);

-- ---------- Training and Placement ----------
CREATE TABLE placement_batch (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  academic_year_id BIGINT NOT NULL REFERENCES academic_year(id),
  batch_id         BIGINT REFERENCES batch(id),
  name             TEXT NOT NULL,
  config           JSONB NOT NULL DEFAULT '{}'
);
CREATE TABLE placement_status (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id     BIGINT NOT NULL REFERENCES institution(id),
  placement_batch_id BIGINT NOT NULL REFERENCES placement_batch(id),
  student_id         BIGINT NOT NULL REFERENCES student(id),
  status             TEXT NOT NULL DEFAULT 'eligible' CHECK (status IN ('eligible','placed','not_placed','opted_out','higher_studies','entrepreneur')),
  company_id         BIGINT REFERENCES company(id),
  package_lpa        NUMERIC(8,2),
  document_file_id   BIGINT REFERENCES stored_file(id),
  UNIQUE (placement_batch_id, student_id)
);
CREATE TABLE recruiter_contact (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  company_id   BIGINT NOT NULL REFERENCES company(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  designation  TEXT,
  email        CITEXT,
  phone        TEXT,
  status       TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('registered','approved','declined'))
);
ALTER TABLE job_opening
  ADD COLUMN IF NOT EXISTS opening_type       TEXT,          -- job, internship, apprenticeship, centralized drive
  ADD COLUMN IF NOT EXISTS description        TEXT,
  ADD COLUMN IF NOT EXISTS form_definition_id BIGINT REFERENCES form_definition(id),
  ADD COLUMN IF NOT EXISTS section_ids        BIGINT[],
  ADD COLUMN IF NOT EXISTS share_slug         TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS file_ids           BIGINT[];
CREATE TABLE opening_round (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  opening_id BIGINT NOT NULL REFERENCES job_opening(id) ON DELETE CASCADE,
  seq        SMALLINT NOT NULL,
  name       TEXT NOT NULL,                         -- aptitude, technical, HR
  mode       TEXT CHECK (mode IN ('online','offline')),
  scheduled_at TIMESTAMPTZ,
  venue      TEXT
);
CREATE TABLE interview_result (
  application_id BIGINT NOT NULL REFERENCES job_application(id) ON DELETE CASCADE,
  round_id       BIGINT NOT NULL REFERENCES opening_round(id) ON DELETE CASCADE,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  scheduled_at   TIMESTAMPTZ,
  result         TEXT CHECK (result IN ('pending','cleared','rejected','absent')),
  remarks        TEXT,
  PRIMARY KEY (application_id, round_id)
);
CREATE TABLE training_slot (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  training_id BIGINT NOT NULL REFERENCES training_program(id) ON DELETE CASCADE,
  starts_at   TIMESTAMPTZ NOT NULL,
  ends_at     TIMESTAMPTZ NOT NULL,
  capacity    INT,
  venue       TEXT
);
ALTER TABLE training_program
  ADD COLUMN IF NOT EXISTS category_id BIGINT REFERENCES lookup_value(id),
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved';
CREATE TABLE placement_profile (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  student_id     BIGINT NOT NULL UNIQUE REFERENCES student(id),
  template_id    BIGINT REFERENCES document_template(id),  -- resume template
  data           JSONB NOT NULL DEFAULT '{}',
  resume_file_id BIGINT REFERENCES stored_file(id),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Alumni ----------
ALTER TABLE alumnus
  ADD COLUMN IF NOT EXISTS registration_status TEXT NOT NULL DEFAULT 'approved',  -- pending, approved, declined
  ADD COLUMN IF NOT EXISTS batch_year SMALLINT,
  ADD COLUMN IF NOT EXISTS email CITEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT;
CREATE TABLE alumni_experience (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  alumnus_id BIGINT NOT NULL REFERENCES alumnus(id) ON DELETE CASCADE,
  organisation TEXT NOT NULL,
  designation TEXT,
  from_date  DATE,
  to_date    DATE,
  document_file_id BIGINT REFERENCES stored_file(id)   -- appointment letter, experience certificate
);
-- =====================================================================