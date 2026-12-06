-- Campus ERP: original relational schema (PostgreSQL 16)
-- Designed from scratch for the feature inventory in the "Campus ERP blueprint" doc.
-- Conventions:
--   * every table has id BIGINT identity PK, created_at / updated_at, and (for tenant data) institution_id
--   * multi-tenant: one database, rows scoped by institution_id (enforce with row-level security)
--   * soft delete via deleted_at where records must be kept for accreditation history
--   * money as NUMERIC(12,2) in INR; statuses as TEXT with CHECK constraints

CREATE EXTENSION IF NOT EXISTS citext;

-- =====================================================================
-- 1. PLATFORM CORE: tenants, org structure, users, roles, audit
-- =====================================================================
CREATE TABLE institution (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  type          TEXT NOT NULL CHECK (type IN ('university','autonomous_college','affiliated_college','school','institute')),
  affiliation   TEXT,                       -- affiliating university / board
  address       JSONB,
  settings      JSONB NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE academic_year (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  label          TEXT NOT NULL,             -- e.g. 2026-27
  starts_on      DATE NOT NULL,
  ends_on        DATE NOT NULL,
  is_current     BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (institution_id, label)
);

CREATE TABLE term (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  academic_year_id BIGINT NOT NULL REFERENCES academic_year(id),
  name             TEXT NOT NULL,           -- Semester 1, Term 2 ...
  seq              SMALLINT NOT NULL,
  starts_on        DATE NOT NULL,
  ends_on          DATE NOT NULL
);

CREATE TABLE department (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  code           TEXT NOT NULL,
  name           TEXT NOT NULL,
  kind           TEXT NOT NULL DEFAULT 'academic' CHECK (kind IN ('academic','administrative')),
  head_employee_id BIGINT,                  -- FK added after employee
  UNIQUE (institution_id, code)
);

CREATE TABLE person (                       -- one human, whatever roles they hold
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  first_name     TEXT NOT NULL,
  last_name      TEXT,
  gender         TEXT,
  date_of_birth  DATE,
  email          CITEXT,
  phone          TEXT,
  address        JSONB,
  photo_file_id  BIGINT,
  extra          JSONB NOT NULL DEFAULT '{}', -- values for configurable profile fields
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE app_user (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  person_id      BIGINT NOT NULL UNIQUE REFERENCES person(id),
  username       CITEXT NOT NULL UNIQUE,
  password_hash  TEXT,                      -- null when SSO only
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked','invited')),
  last_login_at  TIMESTAMPTZ,
  mfa_enabled    BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE role (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT REFERENCES institution(id),  -- null = system role
  code           TEXT NOT NULL,
  name           TEXT NOT NULL,
  UNIQUE (institution_id, code)
);

CREATE TABLE permission (
  id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  module  TEXT NOT NULL,                    -- fees, exams, library ...
  action  TEXT NOT NULL,                    -- view, create, edit, approve, export, delete
  UNIQUE (module, action)
);

CREATE TABLE role_permission (
  role_id       BIGINT NOT NULL REFERENCES role(id) ON DELETE CASCADE,
  permission_id BIGINT NOT NULL REFERENCES permission(id),
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_role (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id       BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  role_id       BIGINT NOT NULL REFERENCES role(id),
  scope_type    TEXT NOT NULL DEFAULT 'institution' CHECK (scope_type IN ('institution','department','self')),
  scope_id      BIGINT                      -- department id when scope_type = department
);

CREATE TABLE stored_file (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  storage_key    TEXT NOT NULL,
  file_name      TEXT NOT NULL,
  mime_type      TEXT,
  size_bytes     BIGINT,
  uploaded_by    BIGINT REFERENCES app_user(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL,
  user_id        BIGINT,
  entity         TEXT NOT NULL,
  entity_id      BIGINT,
  action         TEXT NOT NULL,
  diff           JSONB,
  at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Generic approval engine used by leave, indents, POs, certificates, form responses, enquiries
CREATE TABLE workflow_definition (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  entity         TEXT NOT NULL,             -- leave_request, indent, purchase_order ...
  name           TEXT NOT NULL,
  steps          JSONB NOT NULL             -- [{seq:1, role_code:'hod'}, {seq:2, role_code:'principal'}]
);

CREATE TABLE workflow_instance (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  definition_id  BIGINT NOT NULL REFERENCES workflow_definition(id),
  entity_id      BIGINT NOT NULL,
  current_step   SMALLINT NOT NULL DEFAULT 1,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE workflow_action (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  instance_id  BIGINT NOT NULL REFERENCES workflow_instance(id) ON DELETE CASCADE,
  step         SMALLINT NOT NULL,
  actor_id     BIGINT NOT NULL REFERENCES app_user(id),
  decision     TEXT NOT NULL CHECK (decision IN ('approved','rejected','returned')),
  remark       TEXT,
  acted_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =====================================================================
-- 2. ACADEMIC STRUCTURE
-- =====================================================================
CREATE TABLE program (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  department_id  BIGINT NOT NULL REFERENCES department(id),
  code           TEXT NOT NULL,
  name           TEXT NOT NULL,             -- B.Tech Computer Engineering
  level          TEXT NOT NULL CHECK (level IN ('ug','pg','diploma','phd','school','certificate')),
  duration_terms SMALLINT NOT NULL,
  sanctioned_intake INT
);

CREATE TABLE batch (                        -- cohort, e.g. 2025-2029 admitted students
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  program_id  BIGINT NOT NULL REFERENCES program(id),
  start_year  SMALLINT NOT NULL,
  end_year    SMALLINT NOT NULL,
  UNIQUE (program_id, start_year)
);

CREATE TABLE section (                      -- class / division for a term
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  batch_id   BIGINT NOT NULL REFERENCES batch(id),
  term_id    BIGINT NOT NULL REFERENCES term(id),
  name       TEXT NOT NULL,                 -- A, B
  class_teacher_id BIGINT
);

CREATE TABLE course (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  department_id BIGINT NOT NULL REFERENCES department(id),
  code          TEXT NOT NULL,
  title         TEXT NOT NULL,
  course_type   TEXT NOT NULL CHECK (course_type IN ('theory','practical','tutorial','elective','project')),
  credits       NUMERIC(4,1) NOT NULL DEFAULT 0,
  UNIQUE (department_id, code)
);

CREATE TABLE curriculum_course (            -- which courses a program has in which term number
  program_id  BIGINT NOT NULL REFERENCES program(id),
  course_id   BIGINT NOT NULL REFERENCES course(id),
  term_no     SMALLINT NOT NULL,
  is_elective BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (program_id, course_id)
);

CREATE TABLE course_offering (              -- a course taught in a specific term to specific sections
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  course_id   BIGINT NOT NULL REFERENCES course(id),
  term_id     BIGINT NOT NULL REFERENCES term(id),
  section_id  BIGINT REFERENCES section(id),
  status      TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','running','completed'))
);

CREATE TABLE syllabus_unit (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  course_id   BIGINT NOT NULL REFERENCES course(id),
  seq         SMALLINT NOT NULL,
  title       TEXT NOT NULL,
  planned_hours NUMERIC(5,1)
);

CREATE TABLE syllabus_topic (
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  unit_id   BIGINT NOT NULL REFERENCES syllabus_unit(id) ON DELETE CASCADE,
  seq       SMALLINT NOT NULL,
  title     TEXT NOT NULL
);

-- =====================================================================
-- 3. PEOPLE: students, guardians, employees
-- =====================================================================
CREATE TABLE student (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  person_id        BIGINT NOT NULL UNIQUE REFERENCES person(id),
  admission_no     TEXT NOT NULL,
  enrollment_no    TEXT,                    -- university / board number
  category         TEXT,                    -- general, OBC, SC, ST, EWS ...
  is_differently_abled BOOLEAN NOT NULL DEFAULT false,
  is_lateral_entry BOOLEAN NOT NULL DEFAULT false,
  domicile_state   TEXT,
  nationality      TEXT,
  status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','passed_out','dropped','rusticated','on_hold')),
  admitted_on      DATE
);

CREATE TABLE guardian (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  person_id   BIGINT NOT NULL REFERENCES person(id),
  student_id  BIGINT NOT NULL REFERENCES student(id) ON DELETE CASCADE,
  relation    TEXT NOT NULL,
  occupation  TEXT,
  annual_income NUMERIC(12,2)
);

CREATE TABLE student_enrollment (           -- student placed in a section for a term
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id  BIGINT NOT NULL REFERENCES student(id),
  section_id  BIGINT NOT NULL REFERENCES section(id),
  roll_no     TEXT,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','detained','transferred','completed')),
  UNIQUE (student_id, section_id)
);

CREATE TABLE course_registration (          -- student taking an offering (electives, backlogs)
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id  BIGINT NOT NULL REFERENCES student(id),
  offering_id BIGINT NOT NULL REFERENCES course_offering(id),
  attempt_type TEXT NOT NULL DEFAULT 'regular' CHECK (attempt_type IN ('regular','backlog','improvement')),
  UNIQUE (student_id, offering_id)
);

CREATE TABLE profile_template (             -- configurable profile fields per program
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  applies_to     TEXT NOT NULL CHECK (applies_to IN ('student','employee')),
  name           TEXT NOT NULL,
  fields         JSONB NOT NULL
);

CREATE TABLE profile_change_request (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  person_id   BIGINT NOT NULL REFERENCES person(id),
  changes     JSONB NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reviewed_by BIGINT REFERENCES app_user(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE employee (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  person_id      BIGINT NOT NULL UNIQUE REFERENCES person(id),
  employee_code  TEXT NOT NULL,
  department_id  BIGINT REFERENCES department(id),
  designation    TEXT NOT NULL,
  staff_type     TEXT NOT NULL CHECK (staff_type IN ('teaching','non_teaching')),
  cadre          TEXT,                       -- professor, associate, assistant ...
  employment_type TEXT CHECK (employment_type IN ('permanent','contract','visiting','adjunct')),
  joined_on      DATE,
  left_on        DATE,
  bank_details   JSONB,                      -- encrypt at rest
  pf_number      TEXT
);
ALTER TABLE department ADD FOREIGN KEY (head_employee_id) REFERENCES employee(id);
ALTER TABLE section    ADD FOREIGN KEY (class_teacher_id) REFERENCES employee(id);

CREATE TABLE offering_faculty (             -- many faculty per offering, with history
  offering_id  BIGINT NOT NULL REFERENCES course_offering(id) ON DELETE CASCADE,
  employee_id  BIGINT NOT NULL REFERENCES employee(id),
  role         TEXT NOT NULL DEFAULT 'primary' CHECK (role IN ('primary','co_teacher','lab')),
  from_date    DATE NOT NULL,
  to_date      DATE,
  PRIMARY KEY (offering_id, employee_id, from_date)
);

-- Faculty profile achievements, one flexible table keyed by type
CREATE TABLE faculty_achievement (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id  BIGINT NOT NULL REFERENCES employee(id),
  kind         TEXT NOT NULL CHECK (kind IN ('qualification','experience','publication','research_project','consultancy','certification','award','fdp','patent')),
  title        TEXT NOT NULL,
  organisation TEXT,
  from_date    DATE,
  to_date      DATE,
  amount       NUMERIC(14,2),               -- grant / consultancy value
  details      JSONB NOT NULL DEFAULT '{}',
  evidence_file_id BIGINT REFERENCES stored_file(id)
);

-- =====================================================================
-- 4. TEACHING & ATTENDANCE
-- =====================================================================
CREATE TABLE timetable_slot (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  offering_id BIGINT NOT NULL REFERENCES course_offering(id),
  weekday     SMALLINT NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  starts_at   TIME NOT NULL,
  ends_at     TIME NOT NULL,
  room        TEXT,
  employee_id BIGINT REFERENCES employee(id)
);

CREATE TABLE class_session (                -- one lecture / lab actually held
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  offering_id   BIGINT NOT NULL REFERENCES course_offering(id),
  employee_id   BIGINT NOT NULL REFERENCES employee(id),
  session_type  TEXT NOT NULL DEFAULT 'lecture' CHECK (session_type IN ('lecture','practical','tutorial','revision','extra')),
  held_on       DATE NOT NULL,
  starts_at     TIME,
  ends_at       TIME,
  teaching_method TEXT,                     -- chalk-talk, flipped, case study ...
  online_link   TEXT,
  remarks       TEXT
);

CREATE TABLE session_topic (                -- syllabus coverage
  session_id BIGINT NOT NULL REFERENCES class_session(id) ON DELETE CASCADE,
  topic_id   BIGINT NOT NULL REFERENCES syllabus_topic(id),
  PRIMARY KEY (session_id, topic_id)
);

CREATE TABLE attendance_record (
  session_id BIGINT NOT NULL REFERENCES class_session(id) ON DELETE CASCADE,
  student_id BIGINT NOT NULL REFERENCES student(id),
  status     CHAR(1) NOT NULL CHECK (status IN ('P','A','L','E')),  -- present, absent, leave, excused
  PRIMARY KEY (session_id, student_id)
);

-- =====================================================================
-- 5. OUTCOME-BASED EDUCATION
-- =====================================================================
CREATE TABLE program_outcome (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  program_id BIGINT NOT NULL REFERENCES program(id),
  code       TEXT NOT NULL,                 -- PO1..PO12, PSO1..
  kind       TEXT NOT NULL CHECK (kind IN ('PO','PSO','PEO')),
  statement  TEXT NOT NULL,
  UNIQUE (program_id, code)
);

CREATE TABLE course_outcome (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  course_id  BIGINT NOT NULL REFERENCES course(id),
  code       TEXT NOT NULL,                 -- CO1..
  statement  TEXT NOT NULL,
  bloom_level SMALLINT CHECK (bloom_level BETWEEN 1 AND 6),
  target_pct NUMERIC(5,2) DEFAULT 60,
  UNIQUE (course_id, code)
);

CREATE TABLE co_po_map (
  co_id         BIGINT NOT NULL REFERENCES course_outcome(id) ON DELETE CASCADE,
  po_id         BIGINT NOT NULL REFERENCES program_outcome(id),
  strength      SMALLINT NOT NULL CHECK (strength BETWEEN 1 AND 3),
  justification TEXT,
  PRIMARY KEY (co_id, po_id)
);

CREATE TABLE unit_co_map (
  unit_id BIGINT NOT NULL REFERENCES syllabus_unit(id) ON DELETE CASCADE,
  co_id   BIGINT NOT NULL REFERENCES course_outcome(id) ON DELETE CASCADE,
  PRIMARY KEY (unit_id, co_id)
);

CREATE TABLE performance_indicator (
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  po_id     BIGINT NOT NULL REFERENCES program_outcome(id),
  code      TEXT NOT NULL,                  -- 1.1.1
  statement TEXT NOT NULL
);

CREATE TABLE attainment_rule (              -- level thresholds per institution / program
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  program_id   BIGINT NOT NULL REFERENCES program(id),
  level        SMALLINT NOT NULL CHECK (level BETWEEN 1 AND 3),
  min_pct_students NUMERIC(5,2) NOT NULL,
  direct_weight   NUMERIC(4,2) NOT NULL DEFAULT 0.8,
  indirect_weight NUMERIC(4,2) NOT NULL DEFAULT 0.2
);

CREATE TABLE attainment_result (            -- computed snapshot, recalculated on demand
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  offering_id BIGINT REFERENCES course_offering(id),
  batch_id    BIGINT REFERENCES batch(id),
  outcome_type TEXT NOT NULL CHECK (outcome_type IN ('CO','PO','PSO')),
  outcome_id  BIGINT NOT NULL,
  method      TEXT NOT NULL CHECK (method IN ('direct','indirect','final')),
  value       NUMERIC(5,2) NOT NULL,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE rubric (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  code           TEXT NOT NULL,
  title          TEXT NOT NULL,
  applies_to     TEXT NOT NULL CHECK (applies_to IN ('project','seminar','internship','assignment'))
);

CREATE TABLE rubric_criterion (
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  rubric_id BIGINT NOT NULL REFERENCES rubric(id) ON DELETE CASCADE,
  pi_id     BIGINT REFERENCES performance_indicator(id),
  title     TEXT NOT NULL,
  scale     JSONB NOT NULL                  -- [{score:1,label:'Beginning',desc:..}, ...]
);

CREATE TABLE student_work (                 -- project, seminar or internship
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind         TEXT NOT NULL CHECK (kind IN ('project','seminar','internship')),
  title        TEXT NOT NULL,
  offering_id  BIGINT REFERENCES course_offering(id),
  guide_id     BIGINT REFERENCES employee(id),
  organisation TEXT,
  from_date    DATE,
  to_date      DATE
);

CREATE TABLE student_work_member (
  work_id    BIGINT NOT NULL REFERENCES student_work(id) ON DELETE CASCADE,
  student_id BIGINT NOT NULL REFERENCES student(id),
  PRIMARY KEY (work_id, student_id)
);

CREATE TABLE rubric_score (
  work_id      BIGINT NOT NULL REFERENCES student_work(id) ON DELETE CASCADE,
  student_id   BIGINT NOT NULL REFERENCES student(id),
  criterion_id BIGINT NOT NULL REFERENCES rubric_criterion(id),
  score        SMALLINT NOT NULL,
  assessor_id  BIGINT REFERENCES employee(id),
  PRIMARY KEY (work_id, student_id, criterion_id)
);

-- =====================================================================
-- 6. ASSESSMENT: question bank, exams, assignments, results
-- =====================================================================
CREATE TABLE question (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  course_id    BIGINT NOT NULL REFERENCES course(id),
  unit_id      BIGINT REFERENCES syllabus_unit(id),
  co_id        BIGINT REFERENCES course_outcome(id),
  pi_id        BIGINT REFERENCES performance_indicator(id),
  bloom_level  SMALLINT CHECK (bloom_level BETWEEN 1 AND 6),
  qtype        TEXT NOT NULL CHECK (qtype IN ('mcq_single','mcq_multi','true_false','one_word','numeric','descriptive','file_upload')),
  body         TEXT NOT NULL,
  options      JSONB,                       -- for MCQ
  answer_key   JSONB,
  default_marks NUMERIC(5,2) NOT NULL DEFAULT 1,
  difficulty   SMALLINT,
  created_by   BIGINT REFERENCES employee(id)
);

CREATE TABLE exam (                         -- one exam event: mid-term, end-sem, quiz, assignment
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  term_id      BIGINT NOT NULL REFERENCES term(id),
  name         TEXT NOT NULL,
  category     TEXT NOT NULL CHECK (category IN ('internal','end_term','quiz','assignment','practical')),
  scheme       TEXT NOT NULL DEFAULT 'regular' CHECK (scheme IN ('regular','backlog','summer','supplementary')),
  mode         TEXT NOT NULL CHECK (mode IN ('online','offline')),
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','live','marking','locked','published'))
);

CREATE TABLE exam_paper (                   -- the exam for one course offering
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  exam_id       BIGINT NOT NULL REFERENCES exam(id) ON DELETE CASCADE,
  offering_id   BIGINT NOT NULL REFERENCES course_offering(id),
  starts_at     TIMESTAMPTZ,
  duration_min  INT,
  max_marks     NUMERIC(6,2) NOT NULL,
  pass_marks    NUMERIC(6,2),
  settings      JSONB NOT NULL DEFAULT '{}' -- shuffle, ip_allowlist, block_mobile, late_submit
);

CREATE TABLE paper_set (
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  paper_id  BIGINT NOT NULL REFERENCES exam_paper(id) ON DELETE CASCADE,
  label     TEXT NOT NULL                   -- A, B, C
);

CREATE TABLE paper_question (
  set_id      BIGINT NOT NULL REFERENCES paper_set(id) ON DELETE CASCADE,
  question_id BIGINT NOT NULL REFERENCES question(id),
  seq         SMALLINT NOT NULL,
  marks       NUMERIC(5,2) NOT NULL,
  PRIMARY KEY (set_id, question_id)
);

CREATE TABLE exam_attempt (                 -- one student sitting one paper
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  paper_id     BIGINT NOT NULL REFERENCES exam_paper(id),
  set_id       BIGINT REFERENCES paper_set(id),
  student_id   BIGINT NOT NULL REFERENCES student(id),
  status       TEXT NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned','absent','in_progress','submitted','graded')),
  started_at   TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  client_info  JSONB,                       -- device, ip for proctoring report
  total_marks  NUMERIC(6,2),
  UNIQUE (paper_id, student_id)
);

CREATE TABLE question_score (
  attempt_id  BIGINT NOT NULL REFERENCES exam_attempt(id) ON DELETE CASCADE,
  question_id BIGINT NOT NULL REFERENCES question(id),
  response    JSONB,
  marks       NUMERIC(5,2),
  graded_by   BIGINT REFERENCES employee(id),
  PRIMARY KEY (attempt_id, question_id)
);

CREATE TABLE grade_scale (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  bands          JSONB NOT NULL             -- [{min:90,grade:'O',points:10}, ...]
);

CREATE TABLE course_result (                -- final per student per offering
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  registration_id BIGINT NOT NULL UNIQUE REFERENCES course_registration(id),
  internal_marks NUMERIC(6,2),
  external_marks NUMERIC(6,2),
  total_marks    NUMERIC(6,2),
  grade          TEXT,
  grade_points   NUMERIC(4,2),
  result         TEXT CHECK (result IN ('pass','fail','absent','withheld')),
  locked_at      TIMESTAMPTZ
);

CREATE TABLE term_result (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id  BIGINT NOT NULL REFERENCES student(id),
  term_id     BIGINT NOT NULL REFERENCES term(id),
  sgpa        NUMERIC(4,2),
  cgpa        NUMERIC(4,2),
  credits_earned NUMERIC(5,1),
  published_at TIMESTAMPTZ,
  UNIQUE (student_id, term_id)
);

CREATE TABLE revaluation_request (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  attempt_id  BIGINT NOT NULL REFERENCES exam_attempt(id),
  reason      TEXT,
  fee_invoice_id BIGINT,
  status      TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','in_review','changed','unchanged')),
  old_marks   NUMERIC(6,2),
  new_marks   NUMERIC(6,2)
);

-- =====================================================================
-- 7. LMS
-- =====================================================================
CREATE TABLE lms_course (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  offering_id  BIGINT REFERENCES course_offering(id),  -- null for standalone training courses
  title        TEXT NOT NULL,
  description  TEXT,
  owner_id     BIGINT NOT NULL REFERENCES employee(id),
  is_published BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE lms_collaborator (
  lms_course_id BIGINT NOT NULL REFERENCES lms_course(id) ON DELETE CASCADE,
  employee_id   BIGINT NOT NULL REFERENCES employee(id),
  PRIMARY KEY (lms_course_id, employee_id)
);

CREATE TABLE lms_module (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lms_course_id BIGINT NOT NULL REFERENCES lms_course(id) ON DELETE CASCADE,
  seq           SMALLINT NOT NULL,
  title         TEXT NOT NULL
);

CREATE TABLE lms_content (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  module_id  BIGINT NOT NULL REFERENCES lms_module(id) ON DELETE CASCADE,
  seq        SMALLINT NOT NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('video','document','link','quiz','assignment','live_class')),
  title      TEXT NOT NULL,
  file_id    BIGINT REFERENCES stored_file(id),
  url        TEXT,
  exam_paper_id BIGINT REFERENCES exam_paper(id)  -- quiz / assignment reuse assessment tables
);

CREATE TABLE lms_enrollment (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lms_course_id BIGINT NOT NULL REFERENCES lms_course(id),
  person_id     BIGINT NOT NULL REFERENCES person(id),
  progress_pct  NUMERIC(5,2) NOT NULL DEFAULT 0,
  completed_at  TIMESTAMPTZ,
  points        INT NOT NULL DEFAULT 0,
  UNIQUE (lms_course_id, person_id)
);

CREATE TABLE lms_discussion (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lms_course_id BIGINT NOT NULL REFERENCES lms_course(id) ON DELETE CASCADE,
  parent_id     BIGINT REFERENCES lms_discussion(id),
  author_id     BIGINT NOT NULL REFERENCES person(id),
  body          TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE badge_award (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  person_id   BIGINT NOT NULL REFERENCES person(id),
  badge_code  TEXT NOT NULL,
  awarded_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =====================================================================
-- 8. ADMISSIONS
-- =====================================================================
CREATE TABLE form_definition (              -- shared form builder: enquiry, generic forms, feedback-like forms
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  purpose        TEXT NOT NULL CHECK (purpose IN ('admission_enquiry','generic','event_registration','certificate_request')),
  category       TEXT,
  title          TEXT NOT NULL,
  audience       TEXT NOT NULL DEFAULT 'public' CHECK (audience IN ('public','students','employees')),
  schema         JSONB NOT NULL,            -- ordered field components from the drag-and-drop builder
  require_otp    BOOLEAN NOT NULL DEFAULT false,
  public_slug    TEXT UNIQUE,
  status         TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','open','closed')),
  workflow_definition_id BIGINT REFERENCES workflow_definition(id)
);

CREATE TABLE form_response (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  form_id       BIGINT NOT NULL REFERENCES form_definition(id),
  respondent_person_id BIGINT REFERENCES person(id),
  answers       JSONB NOT NULL,
  status        TEXT NOT NULL DEFAULT 'submitted',
  submitted_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE admission_enquiry (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  form_response_id BIGINT REFERENCES form_response(id),
  program_id    BIGINT REFERENCES program(id),
  academic_year_id BIGINT REFERENCES academic_year(id),
  applicant_name TEXT NOT NULL,
  email         CITEXT,
  phone         TEXT,
  source        TEXT,                       -- website, walk-in, fair, referral
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','interested','approved','rejected','registered','lost')),
  assigned_to   BIGINT REFERENCES employee(id),
  student_id    BIGINT REFERENCES student(id), -- set once registered
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE enquiry_followup (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  enquiry_id  BIGINT NOT NULL REFERENCES admission_enquiry(id) ON DELETE CASCADE,
  channel     TEXT CHECK (channel IN ('call','email','sms','visit','whatsapp')),
  note        TEXT,
  next_on     DATE,
  by_user     BIGINT REFERENCES app_user(id),
  at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =====================================================================
-- 9. FEES & ACCOUNTING
-- =====================================================================
CREATE TABLE fee_head (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,             -- tuition, development, exam, hostel, transport, library fine
  ledger_account_id BIGINT,
  is_refundable  BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE fee_structure (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  academic_year_id BIGINT NOT NULL REFERENCES academic_year(id),
  program_id       BIGINT REFERENCES program(id),
  name             TEXT NOT NULL,
  category         TEXT                     -- for category-wise fees
);

CREATE TABLE fee_structure_item (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  structure_id BIGINT NOT NULL REFERENCES fee_structure(id) ON DELETE CASCADE,
  fee_head_id  BIGINT NOT NULL REFERENCES fee_head(id),
  amount       NUMERIC(12,2) NOT NULL,
  due_on       DATE,
  installment_no SMALLINT NOT NULL DEFAULT 1
);

CREATE TABLE concession (                   -- scholarship, freeship, discount
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id   BIGINT NOT NULL REFERENCES student(id),
  academic_year_id BIGINT NOT NULL REFERENCES academic_year(id),
  source       TEXT NOT NULL CHECK (source IN ('government','institution','other')),
  scheme_name  TEXT NOT NULL,
  fee_head_id  BIGINT REFERENCES fee_head(id),
  amount       NUMERIC(12,2) NOT NULL
);

CREATE TABLE fee_invoice (                  -- also serves as challan when mode = challan
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice_no   TEXT NOT NULL UNIQUE,        -- alphanumeric challan number
  student_id   BIGINT NOT NULL REFERENCES student(id),
  academic_year_id BIGINT NOT NULL REFERENCES academic_year(id),
  issued_on    DATE NOT NULL DEFAULT current_date,
  due_on       DATE,
  total        NUMERIC(12,2) NOT NULL,
  balance      NUMERIC(12,2) NOT NULL,
  is_challan   BOOLEAN NOT NULL DEFAULT false,
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','partially_paid','paid','cancelled'))
);

CREATE TABLE fee_invoice_line (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice_id  BIGINT NOT NULL REFERENCES fee_invoice(id) ON DELETE CASCADE,
  fee_head_id BIGINT NOT NULL REFERENCES fee_head(id),
  amount      NUMERIC(12,2) NOT NULL,
  concession  NUMERIC(12,2) NOT NULL DEFAULT 0
);

CREATE TABLE payment (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  receipt_no    TEXT NOT NULL UNIQUE,
  payer_person_id BIGINT REFERENCES person(id),
  amount        NUMERIC(12,2) NOT NULL,     -- negative for refunds
  mode          TEXT NOT NULL CHECK (mode IN ('cash','cheque','dd','card','upi','netbanking','emi','bank_transfer')),
  gateway_ref   TEXT,
  refund_of_id  BIGINT REFERENCES payment(id),
  paid_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  collected_by  BIGINT REFERENCES app_user(id)
);

CREATE TABLE payment_allocation (
  payment_id BIGINT NOT NULL REFERENCES payment(id),
  invoice_id BIGINT NOT NULL REFERENCES fee_invoice(id),
  amount     NUMERIC(12,2) NOT NULL,
  PRIMARY KEY (payment_id, invoice_id)
);

CREATE TABLE ledger_account (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  code           TEXT NOT NULL,
  name           TEXT NOT NULL,
  kind           TEXT NOT NULL CHECK (kind IN ('asset','liability','income','expense','equity')),
  parent_id      BIGINT REFERENCES ledger_account(id)
);
ALTER TABLE fee_head ADD FOREIGN KEY (ledger_account_id) REFERENCES ledger_account(id);

CREATE TABLE journal_entry (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  entry_date     DATE NOT NULL,
  narration      TEXT,
  source_type    TEXT,                      -- payment, vendor_bill, payrun ...
  source_id      BIGINT
);

CREATE TABLE journal_line (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entry_id   BIGINT NOT NULL REFERENCES journal_entry(id) ON DELETE CASCADE,
  account_id BIGINT NOT NULL REFERENCES ledger_account(id),
  debit      NUMERIC(14,2) NOT NULL DEFAULT 0,
  credit     NUMERIC(14,2) NOT NULL DEFAULT 0
);

CREATE TABLE vendor (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  gstin          TEXT,                      -- null = non-GST vendor
  contact        JSONB,
  bank_details   JSONB
);

-- =====================================================================
-- 10. PROCUREMENT & INVENTORY
-- =====================================================================
CREATE TABLE item (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  category       TEXT,
  unit           TEXT NOT NULL DEFAULT 'nos',
  is_asset       BOOLEAN NOT NULL DEFAULT false,   -- tracked individually vs consumable
  reorder_level  NUMERIC(12,2)
);

CREATE TABLE location (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,             -- store, lab 3, library ...
  department_id  BIGINT REFERENCES department(id)
);

CREATE TABLE purchase_request (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  requested_by  BIGINT NOT NULL REFERENCES employee(id),
  department_id BIGINT REFERENCES department(id),
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent_for_quote','quoted','converted','cancelled')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE purchase_request_line (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id BIGINT NOT NULL REFERENCES purchase_request(id) ON DELETE CASCADE,
  item_id    BIGINT NOT NULL REFERENCES item(id),
  qty        NUMERIC(12,2) NOT NULL
);

CREATE TABLE quotation (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id  BIGINT NOT NULL REFERENCES purchase_request(id),
  vendor_id   BIGINT NOT NULL REFERENCES vendor(id),
  total       NUMERIC(14,2),
  lines       JSONB NOT NULL,               -- [{item_id, unit_price, tax_pct}]
  received_on DATE
);

CREATE TABLE purchase_order (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  po_no        TEXT NOT NULL UNIQUE,
  vendor_id    BIGINT NOT NULL REFERENCES vendor(id),
  request_id   BIGINT REFERENCES purchase_request(id),
  quotation_id BIGINT REFERENCES quotation(id),
  total        NUMERIC(14,2) NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval','approved','partially_received','received','closed','cancelled')),
  ordered_on   DATE
);

CREATE TABLE purchase_order_line (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  po_id      BIGINT NOT NULL REFERENCES purchase_order(id) ON DELETE CASCADE,
  item_id    BIGINT NOT NULL REFERENCES item(id),
  qty        NUMERIC(12,2) NOT NULL,
  unit_price NUMERIC(12,2) NOT NULL,
  tax_pct    NUMERIC(5,2) NOT NULL DEFAULT 0
);

CREATE TABLE vendor_bill (                  -- bills against POs or general expenses
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  vendor_id   BIGINT REFERENCES vendor(id),
  po_id       BIGINT REFERENCES purchase_order(id),
  bill_no     TEXT,
  bill_date   DATE NOT NULL,
  amount      NUMERIC(14,2) NOT NULL,
  expense_account_id BIGINT REFERENCES ledger_account(id),
  status      TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','partially_paid','paid'))
);

CREATE TABLE vendor_payment (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bill_id     BIGINT NOT NULL REFERENCES vendor_bill(id),
  amount      NUMERIC(14,2) NOT NULL,
  mode        TEXT NOT NULL,
  paid_on     DATE NOT NULL,
  reference   TEXT
);

CREATE TABLE stock_movement (               -- every in / out / transfer of stock
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  item_id      BIGINT NOT NULL REFERENCES item(id),
  location_id  BIGINT NOT NULL REFERENCES location(id),
  kind         TEXT NOT NULL CHECK (kind IN ('inward','issue','return','transfer_in','transfer_out','breakage','waste','adjustment')),
  qty          NUMERIC(12,2) NOT NULL,
  inward_no    TEXT,
  po_id        BIGINT REFERENCES purchase_order(id),
  indent_id    BIGINT,
  expiry_on    DATE,
  moved_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE asset (                        -- individually tagged items
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  item_id       BIGINT NOT NULL REFERENCES item(id),
  tag_no        TEXT NOT NULL UNIQUE,
  location_id   BIGINT REFERENCES location(id),
  custodian_id  BIGINT REFERENCES employee(id),
  purchased_on  DATE,
  cost          NUMERIC(14,2),
  status        TEXT NOT NULL DEFAULT 'in_use' CHECK (status IN ('in_store','in_use','under_repair','disposed','missing'))
);

CREATE TABLE asset_maintenance (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  asset_id   BIGINT NOT NULL REFERENCES asset(id),
  kind       TEXT NOT NULL CHECK (kind IN ('preventive','corrective')),
  done_on    DATE NOT NULL,
  cost       NUMERIC(12,2),
  notes      TEXT
);

CREATE TABLE indent (                       -- internal request for stock
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  requested_by  BIGINT NOT NULL REFERENCES person(id),
  department_id BIGINT REFERENCES department(id),
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','issued')),
  lines         JSONB NOT NULL,             -- [{item_id, qty}]
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE stock_movement ADD FOREIGN KEY (indent_id) REFERENCES indent(id);

-- =====================================================================
-- 11. HR: leave, attendance, payroll
-- =====================================================================
CREATE TABLE holiday (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  department_id  BIGINT REFERENCES department(id),  -- null = whole institution
  on_date        DATE NOT NULL,
  name           TEXT NOT NULL
);

CREATE TABLE leave_type (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  code           TEXT NOT NULL,             -- CL, EL, ML, OD
  name           TEXT NOT NULL,
  is_paid        BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE leave_policy (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  rules          JSONB NOT NULL             -- [{leave_type_id, days_per_year, carry_forward, max_continuous}]
);

CREATE TABLE employee_leave_policy (
  employee_id BIGINT NOT NULL REFERENCES employee(id),
  policy_id   BIGINT NOT NULL REFERENCES leave_policy(id),
  from_date   DATE NOT NULL,
  to_date     DATE,
  PRIMARY KEY (employee_id, policy_id, from_date)
);

CREATE TABLE leave_request (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id   BIGINT NOT NULL REFERENCES employee(id),
  leave_type_id BIGINT NOT NULL REFERENCES leave_type(id),
  from_date     DATE NOT NULL,
  to_date       DATE NOT NULL,
  half_day      BOOLEAN NOT NULL DEFAULT false,
  reason        TEXT,
  handover_to   BIGINT REFERENCES employee(id),   -- workload handover
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  workflow_instance_id BIGINT REFERENCES workflow_instance(id)
);

CREATE TABLE staff_attendance (
  employee_id BIGINT NOT NULL REFERENCES employee(id),
  on_date     DATE NOT NULL,
  in_time     TIME,
  out_time    TIME,
  status      TEXT NOT NULL CHECK (status IN ('present','absent','half_day','leave','holiday','od')),
  source      TEXT NOT NULL DEFAULT 'import' CHECK (source IN ('import','biometric','manual','regularised')),
  PRIMARY KEY (employee_id, on_date)
);

CREATE TABLE attendance_regularisation (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id BIGINT NOT NULL REFERENCES employee(id),
  on_date     DATE NOT NULL,
  reason      TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected'))
);

CREATE TABLE salary_component (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,             -- basic, DA, HRA, PF, professional tax
  kind           TEXT NOT NULL CHECK (kind IN ('earning','deduction')),
  formula        TEXT                       -- e.g. 'basic * 0.12'
);

CREATE TABLE salary_template (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  components     JSONB NOT NULL             -- [{component_id, amount | formula}]
);

CREATE TABLE employee_salary (
  employee_id BIGINT NOT NULL REFERENCES employee(id),
  template_id BIGINT NOT NULL REFERENCES salary_template(id),
  ctc_annual  NUMERIC(14,2),
  from_date   DATE NOT NULL,
  PRIMARY KEY (employee_id, from_date)
);

CREATE TABLE payrun (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  period_start   DATE NOT NULL,
  period_end     DATE NOT NULL,
  status         TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','paid'))
);

CREATE TABLE payslip (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  payrun_id   BIGINT NOT NULL REFERENCES payrun(id) ON DELETE CASCADE,
  employee_id BIGINT NOT NULL REFERENCES employee(id),
  paid_days   NUMERIC(5,2) NOT NULL,
  lines       JSONB NOT NULL,               -- [{component_id, amount}]
  gross       NUMERIC(14,2) NOT NULL,
  deductions  NUMERIC(14,2) NOT NULL,
  net_pay     NUMERIC(14,2) NOT NULL,
  UNIQUE (payrun_id, employee_id)
);

-- =====================================================================
-- 12. CAMPUS SERVICES: library, hostel, transport
-- =====================================================================
CREATE TABLE library_title (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  title          TEXT NOT NULL,
  authors        TEXT,
  isbn           TEXT,
  publisher      TEXT,
  edition        TEXT,
  medium         TEXT CHECK (medium IN ('book','journal','cd','ebook','thesis','magazine')),
  category       TEXT,
  department_id  BIGINT REFERENCES department(id),
  tags           TEXT[],
  e_resource_url TEXT
);

CREATE TABLE library_copy (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title_id      BIGINT NOT NULL REFERENCES library_title(id),
  accession_no  TEXT NOT NULL UNIQUE,       -- printed as barcode
  shelf         TEXT,
  acquired_via  TEXT CHECK (acquired_via IN ('purchase','donation')),
  cost          NUMERIC(10,2),
  acquired_on   DATE,
  status        TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','issued','reserved','missing','discarded','damaged'))
);

CREATE TABLE library_member (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  person_id  BIGINT NOT NULL UNIQUE REFERENCES person(id),
  card_no    TEXT NOT NULL UNIQUE,
  member_type TEXT NOT NULL CHECK (member_type IN ('student','faculty','staff')),
  max_books  SMALLINT NOT NULL DEFAULT 3,
  valid_to   DATE
);

CREATE TABLE library_loan (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  copy_id     BIGINT NOT NULL REFERENCES library_copy(id),
  member_id   BIGINT NOT NULL REFERENCES library_member(id),
  issued_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  due_on      DATE NOT NULL,
  returned_at TIMESTAMPTZ,
  renewals    SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE library_fine (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  loan_id     BIGINT NOT NULL REFERENCES library_loan(id),
  amount      NUMERIC(10,2) NOT NULL,
  reason      TEXT,
  settled_via TEXT CHECK (settled_via IN ('cash','fee_invoice','payroll','waived')),
  fee_invoice_id BIGINT REFERENCES fee_invoice(id),
  payslip_id  BIGINT REFERENCES payslip(id)
);

CREATE TABLE hostel (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  gender         TEXT,
  warden_id      BIGINT REFERENCES employee(id)
);

CREATE TABLE hostel_room (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  hostel_id  BIGINT NOT NULL REFERENCES hostel(id),
  room_no    TEXT NOT NULL,
  room_type  TEXT NOT NULL,                 -- single, double, triple, AC
  capacity   SMALLINT NOT NULL,
  annual_fee NUMERIC(12,2),
  UNIQUE (hostel_id, room_no)
);

CREATE TABLE hostel_allocation (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id     BIGINT NOT NULL REFERENCES hostel_room(id),
  student_id  BIGINT NOT NULL REFERENCES student(id),
  from_date   DATE NOT NULL,
  to_date     DATE,
  fee_invoice_id BIGINT REFERENCES fee_invoice(id)
);

CREATE TABLE mess_menu (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  hostel_id  BIGINT NOT NULL REFERENCES hostel(id),
  weekday    SMALLINT NOT NULL,
  meal       TEXT NOT NULL CHECK (meal IN ('breakfast','lunch','snacks','dinner')),
  items      TEXT NOT NULL
);

CREATE TABLE vehicle (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  reg_no         TEXT NOT NULL UNIQUE,
  vehicle_type   TEXT,
  model          TEXT,
  seats          SMALLINT,
  ownership      TEXT CHECK (ownership IN ('owned','leased','contract')),
  documents      JSONB                      -- insurance, fitness, permit with expiry dates
);

CREATE TABLE driver (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id BIGINT REFERENCES employee(id),
  name        TEXT NOT NULL,
  licence_no  TEXT NOT NULL,
  licence_valid_to DATE,
  phone       TEXT
);

CREATE TABLE route (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name        TEXT NOT NULL,
  vehicle_id  BIGINT REFERENCES vehicle(id),
  driver_id   BIGINT REFERENCES driver(id)
);

CREATE TABLE route_stop (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  route_id    BIGINT NOT NULL REFERENCES route(id) ON DELETE CASCADE,
  seq         SMALLINT NOT NULL,
  name        TEXT NOT NULL,
  pickup_time TIME,
  drop_time   TIME,
  fare        NUMERIC(10,2)
);

CREATE TABLE transport_pass (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  person_id   BIGINT NOT NULL REFERENCES person(id),
  stop_id     BIGINT NOT NULL REFERENCES route_stop(id),
  pass_type   TEXT NOT NULL CHECK (pass_type IN ('weekly','monthly','term','annual')),
  valid_from  DATE NOT NULL,
  valid_to    DATE NOT NULL,
  fee_invoice_id BIGINT REFERENCES fee_invoice(id)
);

-- =====================================================================
-- 13. CAREER: mentoring, placement, alumni
-- =====================================================================
CREATE TABLE mentor_assignment (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  mentor_id   BIGINT NOT NULL REFERENCES employee(id),
  student_id  BIGINT NOT NULL REFERENCES student(id),
  from_date   DATE NOT NULL,
  to_date     DATE                          -- set on transfer
);

CREATE TABLE mentoring_meeting (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  mentor_id   BIGINT NOT NULL REFERENCES employee(id),
  agenda      TEXT NOT NULL,
  held_at     TIMESTAMPTZ NOT NULL,
  remarks     TEXT
);

CREATE TABLE mentoring_participant (
  meeting_id  BIGINT NOT NULL REFERENCES mentoring_meeting(id) ON DELETE CASCADE,
  student_id  BIGINT NOT NULL REFERENCES student(id),
  attended    BOOLEAN NOT NULL DEFAULT false,
  mentee_feedback TEXT,
  PRIMARY KEY (meeting_id, student_id)
);

CREATE TABLE company (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  sector         TEXT,
  website        TEXT,
  contacts       JSONB
);

CREATE TABLE job_opening (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id  BIGINT NOT NULL REFERENCES company(id),
  title       TEXT NOT NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('internship','part_time','full_time')),
  ctc         NUMERIC(14,2),
  eligibility JSONB,                        -- programs, min CGPA, backlogs allowed
  apply_by    DATE
);

CREATE TABLE placement_drive (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  opening_id  BIGINT NOT NULL REFERENCES job_opening(id),
  drive_date  DATE NOT NULL,
  venue       TEXT,
  rounds      JSONB                         -- [{name:'Aptitude'}, {name:'HR'}]
);

CREATE TABLE job_application (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  opening_id  BIGINT NOT NULL REFERENCES job_opening(id),
  student_id  BIGINT NOT NULL REFERENCES student(id),
  status      TEXT NOT NULL DEFAULT 'applied' CHECK (status IN ('applied','shortlisted','in_process','selected','rejected','offer_accepted','offer_declined')),
  offer_ctc   NUMERIC(14,2),
  UNIQUE (opening_id, student_id)
);

CREATE TABLE training_program (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  title       TEXT NOT NULL,
  kind        TEXT,                         -- aptitude, soft skills, technical
  provider    TEXT,
  from_date   DATE,
  to_date     DATE
);

CREATE TABLE training_participant (
  program_id  BIGINT NOT NULL REFERENCES training_program(id) ON DELETE CASCADE,
  student_id  BIGINT NOT NULL REFERENCES student(id),
  PRIMARY KEY (program_id, student_id)
);

CREATE TABLE student_progression (          -- for NAAC / NBA placement and higher-study counts
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id  BIGINT NOT NULL REFERENCES student(id),
  kind        TEXT NOT NULL CHECK (kind IN ('placed','higher_studies','entrepreneur','competitive_exam')),
  detail      TEXT,
  year        SMALLINT NOT NULL
);

CREATE TABLE alumnus (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id  BIGINT NOT NULL UNIQUE REFERENCES student(id),
  current_org TEXT,
  designation TEXT,
  city        TEXT,
  is_mentor_willing BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE alumni_contribution (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  alumnus_id  BIGINT NOT NULL REFERENCES alumnus(id),
  kind        TEXT NOT NULL CHECK (kind IN ('donation','guest_lecture','referral','mentoring','other')),
  amount      NUMERIC(14,2),
  on_date     DATE NOT NULL,
  payment_id  BIGINT REFERENCES payment(id)
);

-- =====================================================================
-- 14. GOVERNANCE & QUALITY: committees, grievances, feedback, accreditation
-- =====================================================================
CREATE TABLE committee (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  department_id  BIGINT REFERENCES department(id),  -- null = institute level
  academic_year_id BIGINT REFERENCES academic_year(id),
  name           TEXT NOT NULL,
  purpose        TEXT,
  max_members    SMALLINT,
  handles_grievances BOOLEAN NOT NULL DEFAULT false,
  is_public      BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE committee_member (
  committee_id BIGINT NOT NULL REFERENCES committee(id) ON DELETE CASCADE,
  person_id    BIGINT NOT NULL REFERENCES person(id),
  role         TEXT NOT NULL,               -- chair, secretary, member, external
  PRIMARY KEY (committee_id, person_id)
);

CREATE TABLE meeting (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  committee_id  BIGINT NOT NULL REFERENCES committee(id),
  title         TEXT NOT NULL,
  scheduled_at  TIMESTAMPTZ NOT NULL,
  mode          TEXT CHECK (mode IN ('in_person','online')),
  link          TEXT,
  status        TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed','cancelled','rescheduled')),
  minutes       TEXT,
  minutes_file_id BIGINT REFERENCES stored_file(id)
);

CREATE TABLE meeting_attendance (
  meeting_id BIGINT NOT NULL REFERENCES meeting(id) ON DELETE CASCADE,
  person_id  BIGINT NOT NULL REFERENCES person(id),
  rsvp       TEXT CHECK (rsvp IN ('accepted','declined','tentative')),
  attended   BOOLEAN,
  remark     TEXT,
  PRIMARY KEY (meeting_id, person_id)
);

CREATE TABLE grievance (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  ticket_no     TEXT NOT NULL UNIQUE,
  raised_by     BIGINT NOT NULL REFERENCES person(id),
  stakeholder   TEXT NOT NULL CHECK (stakeholder IN ('student','parent','faculty','staff','alumni','management')),
  category      TEXT,
  subject       TEXT NOT NULL,
  description   TEXT NOT NULL,
  committee_id  BIGINT REFERENCES committee(id),
  status        TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','verified','in_progress','resolved','closed','reopened','rejected')),
  is_anonymous  BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at     TIMESTAMPTZ
);

CREATE TABLE grievance_update (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  grievance_id BIGINT NOT NULL REFERENCES grievance(id) ON DELETE CASCADE,
  author_id    BIGINT NOT NULL REFERENCES person(id),
  body         TEXT NOT NULL,
  new_status   TEXT,
  attachment_ids BIGINT[],
  at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE feedback_type (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT REFERENCES institution(id),  -- null = built-in type
  name           TEXT NOT NULL,             -- teaching, course exit, employer, parent ...
  stakeholder    TEXT NOT NULL
);

CREATE TABLE feedback_question (
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type_id   BIGINT NOT NULL REFERENCES feedback_type(id),
  body      TEXT NOT NULL,
  qkind     TEXT NOT NULL CHECK (qkind IN ('likert5','rating10','choice','text')),
  options   JSONB,
  outcome_type TEXT CHECK (outcome_type IN ('CO','PO','PSO')),
  outcome_id BIGINT                         -- for indirect attainment
);

CREATE TABLE feedback_survey (              -- one run of a feedback for an audience
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type_id     BIGINT NOT NULL REFERENCES feedback_type(id),
  title       TEXT NOT NULL,
  offering_id BIGINT REFERENCES course_offering(id),
  subject_employee_id BIGINT REFERENCES employee(id),  -- teacher being rated
  event_id    BIGINT,
  opens_at    TIMESTAMPTZ,
  closes_at   TIMESTAMPTZ,
  is_anonymous BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE feedback_response (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  survey_id   BIGINT NOT NULL REFERENCES feedback_survey(id),
  respondent_person_id BIGINT REFERENCES person(id),  -- null when anonymous
  answers     JSONB NOT NULL,               -- {question_id: value}
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE feedback_action (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  survey_id   BIGINT NOT NULL REFERENCES feedback_survey(id),
  action_taken TEXT NOT NULL,
  owner_id    BIGINT REFERENCES employee(id),
  done_on     DATE
);

CREATE TABLE accreditation_framework (
  id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code   TEXT NOT NULL UNIQUE,              -- NAAC, NBA, NIRF, AICTE
  name   TEXT NOT NULL
);

CREATE TABLE accreditation_metric (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  framework_id BIGINT NOT NULL REFERENCES accreditation_framework(id),
  code         TEXT NOT NULL,               -- 1.1.1, criterion 3 ...
  title        TEXT NOT NULL,
  data_query   TEXT,                        -- name of the report that fills it automatically
  parent_id    BIGINT REFERENCES accreditation_metric(id)
);

CREATE TABLE accreditation_evidence (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  metric_id    BIGINT NOT NULL REFERENCES accreditation_metric(id),
  academic_year_id BIGINT NOT NULL REFERENCES academic_year(id),
  value        JSONB,
  narrative    TEXT,
  file_ids     BIGINT[],
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','verified'))
);

-- =====================================================================
-- 15. ENGAGEMENT: notices, events, certificates, messaging, letters, helpdesk
-- =====================================================================
CREATE TABLE notice (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  category       TEXT,
  title          TEXT NOT NULL,
  body           TEXT,
  file_ids       BIGINT[],
  audience       JSONB NOT NULL,            -- {all:true} or {roles:[..], sections:[..], people:[..]}
  published_at   TIMESTAMPTZ,
  expires_at     TIMESTAMPTZ,
  posted_by      BIGINT REFERENCES app_user(id)
);

CREATE TABLE event (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  department_id  BIGINT REFERENCES department(id),
  category       TEXT,                      -- seminar, workshop, cultural, sports, NSS, industry visit
  title          TEXT NOT NULL,
  description    TEXT,
  starts_at      TIMESTAMPTZ NOT NULL,
  ends_at        TIMESTAMPTZ NOT NULL,
  venue          TEXT,
  status         TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','completed','cancelled'))
);
ALTER TABLE feedback_survey ADD FOREIGN KEY (event_id) REFERENCES event(id);

CREATE TABLE event_participant (
  event_id  BIGINT NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  person_id BIGINT NOT NULL REFERENCES person(id),
  role      TEXT NOT NULL DEFAULT 'attendee' CHECK (role IN ('coordinator','speaker','attendee','volunteer')),
  confirmed BOOLEAN NOT NULL DEFAULT false,
  attended  BOOLEAN,
  PRIMARY KEY (event_id, person_id)
);

CREATE TABLE event_media (
  id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id BIGINT NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  file_id  BIGINT NOT NULL REFERENCES stored_file(id),
  caption  TEXT
);

CREATE TABLE certificate_template (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  kind           TEXT NOT NULL,             -- bonafide, leaving, transcript, course completion
  name           TEXT NOT NULL,
  layout         JSONB NOT NULL,            -- design with merge fields
  request_form_id BIGINT REFERENCES form_definition(id)
);

CREATE TABLE certificate_request (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  template_id  BIGINT NOT NULL REFERENCES certificate_template(id),
  student_id   BIGINT NOT NULL REFERENCES student(id),
  purpose      TEXT,
  answers      JSONB,
  status       TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','rejected','issued')),
  serial_no    TEXT UNIQUE,
  issued_file_id BIGINT REFERENCES stored_file(id),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE message_template (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  channel        TEXT NOT NULL CHECK (channel IN ('sms','email','push','whatsapp')),
  name           TEXT NOT NULL,
  body           TEXT NOT NULL,
  dlt_template_id TEXT,                     -- Indian SMS DLT registration
  is_approved    BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE message (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  template_id  BIGINT REFERENCES message_template(id),
  channel      TEXT NOT NULL,
  to_person_id BIGINT REFERENCES person(id),
  to_address   TEXT NOT NULL,
  body         TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','delivered','failed')),
  provider_ref TEXT,
  credits_used SMALLINT,
  sent_at      TIMESTAMPTZ
);

CREATE TABLE correspondence (               -- inward / outward letter register
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  direction     TEXT NOT NULL CHECK (direction IN ('inward','outward')),
  ref_no        TEXT NOT NULL,              -- generated per department + year series
  department_id BIGINT REFERENCES department(id),
  party         TEXT NOT NULL,              -- from / to
  subject       TEXT NOT NULL,
  letter_date   DATE NOT NULL,
  file_id       BIGINT REFERENCES stored_file(id),
  transferred_to BIGINT REFERENCES department(id),
  UNIQUE (institution_id, direction, ref_no)
);

CREATE TABLE support_ticket (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  raised_by     BIGINT NOT NULL REFERENCES app_user(id),
  module        TEXT,
  subject       TEXT NOT NULL,
  body          TEXT NOT NULL,
  kind          TEXT CHECK (kind IN ('issue','question','enhancement')),
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved','closed')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Helpful indexes for the heaviest reports
CREATE INDEX ON attendance_record (student_id);
CREATE INDEX ON class_session (offering_id, held_on);
CREATE INDEX ON question_score (question_id);
CREATE INDEX ON fee_invoice (student_id, status);
CREATE INDEX ON payment (paid_at);
CREATE INDEX ON library_loan (member_id) WHERE returned_at IS NULL;
CREATE INDEX ON grievance (institution_id, status, created_at);
CREATE INDEX ON stock_movement (item_id, location_id);
-- Campus ERP: schema extensions (PostgreSQL 16)
-- Load AFTER schema.sql. Adds domain 16, the features found while reading the reference
-- product's documentation (6 Dec 2026). Table design is original; only the feature list
-- was used as input. Same conventions as schema.sql.

-- =====================================================================
-- 16a. ADMISSION CRM: campaigns, calls, drip messaging, merit lists, offers
-- =====================================================================
CREATE TABLE crm_campaign (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  academic_year_id BIGINT REFERENCES academic_year(id),
  name           TEXT NOT NULL,
  channel        TEXT NOT NULL CHECK (channel IN ('web_form','publisher','fair','referral','social','walk_in','phone')),
  publisher_name TEXT,                       -- third-party lead source, when channel = publisher
  budget         NUMERIC(12,2),
  starts_on      DATE,
  ends_on        DATE
);

ALTER TABLE admission_enquiry
  ADD COLUMN campaign_id BIGINT REFERENCES crm_campaign(id),
  ADD COLUMN stage       TEXT NOT NULL DEFAULT 'lead' CHECK (stage IN ('lead','qualified','applied','offered','admitted','dropped')),
  ADD COLUMN score       SMALLINT;           -- lead score from activity

CREATE TABLE crm_activity (                  -- calls (incl. IVR), WhatsApp, SMS, email, visits on one lead
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  enquiry_id   BIGINT NOT NULL REFERENCES admission_enquiry(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL CHECK (kind IN ('call_in','call_out','whatsapp','sms','email','visit','note')),
  by_user_id   BIGINT REFERENCES app_user(id),
  occurred_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  duration_s   INTEGER,
  recording_file_id BIGINT REFERENCES stored_file(id),
  outcome      TEXT,
  body         TEXT
);

CREATE TABLE crm_sequence (                  -- automated drip: a series of timed messages
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  trigger_stage  TEXT NOT NULL,              -- enrol leads when they enter this stage
  is_active      BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE crm_sequence_step (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sequence_id  BIGINT NOT NULL REFERENCES crm_sequence(id) ON DELETE CASCADE,
  seq          SMALLINT NOT NULL,
  delay_hours  INTEGER NOT NULL DEFAULT 24,
  template_id  BIGINT NOT NULL REFERENCES message_template(id),
  UNIQUE (sequence_id, seq)
);

CREATE TABLE crm_sequence_enrollment (
  sequence_id  BIGINT NOT NULL REFERENCES crm_sequence(id) ON DELETE CASCADE,
  enquiry_id   BIGINT NOT NULL REFERENCES admission_enquiry(id) ON DELETE CASCADE,
  next_step    SMALLINT NOT NULL DEFAULT 1,
  next_run_at  TIMESTAMPTZ,
  stopped_at   TIMESTAMPTZ,
  PRIMARY KEY (sequence_id, enquiry_id)
);

CREATE TABLE merit_list (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  program_id   BIGINT NOT NULL REFERENCES program(id),
  academic_year_id BIGINT NOT NULL REFERENCES academic_year(id),
  round        SMALLINT NOT NULL DEFAULT 1,
  category     TEXT,                         -- reservation / quota category, NULL = open
  rule         JSONB NOT NULL,               -- weights and tie-breakers
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','closed')),
  UNIQUE (program_id, academic_year_id, round, category)
);

CREATE TABLE merit_list_entry (
  merit_list_id BIGINT NOT NULL REFERENCES merit_list(id) ON DELETE CASCADE,
  enquiry_id    BIGINT NOT NULL REFERENCES admission_enquiry(id),
  rank          INTEGER NOT NULL,
  score         NUMERIC(7,3) NOT NULL,
  decision      TEXT NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending','offered','accepted','declined','waitlisted')),
  PRIMARY KEY (merit_list_id, enquiry_id)
);

CREATE TABLE admission_offer (               -- offer / admission letter
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  enquiry_id    BIGINT NOT NULL REFERENCES admission_enquiry(id),
  program_id    BIGINT NOT NULL REFERENCES program(id),
  letter_file_id BIGINT REFERENCES stored_file(id),
  identity_verified_at TIMESTAMPTZ,          -- national ID OTP check
  valid_until   DATE,
  status        TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued','accepted','expired','withdrawn')),
  issued_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =====================================================================
-- 16b. EXAM ADMINISTRATION (autonomous institutions)
-- =====================================================================
CREATE TABLE exam_hall (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  rows_count     SMALLINT NOT NULL,
  cols_count     SMALLINT NOT NULL,
  UNIQUE (institution_id, name)
);

CREATE TABLE hall_invigilation (
  exam_paper_id BIGINT NOT NULL REFERENCES exam_paper(id) ON DELETE CASCADE,
  hall_id       BIGINT NOT NULL REFERENCES exam_hall(id),
  employee_id   BIGINT NOT NULL REFERENCES employee(id),
  PRIMARY KEY (exam_paper_id, hall_id, employee_id)
);

CREATE TABLE seat_assignment (
  attempt_id   BIGINT PRIMARY KEY REFERENCES exam_attempt(id) ON DELETE CASCADE,
  hall_id      BIGINT NOT NULL REFERENCES exam_hall(id),
  seat_row     SMALLINT NOT NULL,
  seat_col     SMALLINT NOT NULL
);

CREATE TABLE hall_ticket (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  exam_id      BIGINT NOT NULL REFERENCES exam(id),
  student_id   BIGINT NOT NULL REFERENCES student(id),
  eligible     BOOLEAN NOT NULL DEFAULT true,
  block_reason TEXT,                         -- e.g. fee due, low attendance
  file_id      BIGINT REFERENCES stored_file(id),
  issued_at    TIMESTAMPTZ,
  UNIQUE (exam_id, student_id)
);

CREATE TABLE answer_booklet (                -- physical script, tracked by barcode, coded for blind marking
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  attempt_id    BIGINT NOT NULL UNIQUE REFERENCES exam_attempt(id),
  barcode       TEXT NOT NULL UNIQUE,
  dummy_no      TEXT UNIQUE,                 -- masked number shown to evaluators
  evaluator_id  BIGINT REFERENCES employee(id),
  status        TEXT NOT NULL DEFAULT 'collected' CHECK (status IN ('collected','coded','with_evaluator','marked','moderated','decoded')),
  scan_file_id  BIGINT REFERENCES stored_file(id)
);

CREATE TABLE marks_moderation (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  exam_paper_id BIGINT NOT NULL REFERENCES exam_paper(id),
  moderator_id  BIGINT NOT NULL REFERENCES employee(id),
  method        TEXT NOT NULL CHECK (method IN ('sample_review','scale','add_constant','remark')),
  params        JSONB,
  applied_at    TIMESTAMPTZ
);

CREATE TABLE grace_award (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  course_result_id BIGINT NOT NULL REFERENCES course_result(id),
  marks         NUMERIC(5,2) NOT NULL,
  rule_code     TEXT NOT NULL,               -- which grace ordinance was applied
  approved_by   BIGINT REFERENCES app_user(id)
);

CREATE TABLE transcript_request (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id   BIGINT NOT NULL REFERENCES student(id),
  kind         TEXT NOT NULL CHECK (kind IN ('transcript','grade_card','consolidated','migration','degree')),
  copies       SMALLINT NOT NULL DEFAULT 1,
  fee_invoice_id BIGINT REFERENCES fee_invoice(id),
  workflow_instance_id BIGINT REFERENCES workflow_instance(id),
  file_id      BIGINT REFERENCES stored_file(id),
  status       TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','issued','rejected'))
);

-- =====================================================================
-- 16c. CAMPUS SECURITY AND DEVICES: gate passes, visitors, biometric punches
-- =====================================================================
CREATE TABLE gate_pass (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id    BIGINT NOT NULL REFERENCES student(id),
  hostel_id     BIGINT REFERENCES hostel(id),
  reason        TEXT NOT NULL,
  out_at        TIMESTAMPTZ NOT NULL,
  due_back_at   TIMESTAMPTZ NOT NULL,
  returned_at   TIMESTAMPTZ,
  guardian_ack  BOOLEAN NOT NULL DEFAULT false,
  workflow_instance_id BIGINT REFERENCES workflow_instance(id),
  status        TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','out','returned','late','rejected'))
);

CREATE TABLE visitor_entry (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  hostel_id      BIGINT REFERENCES hostel(id),
  visitor_name   TEXT NOT NULL,
  phone          TEXT,
  visiting_person_id BIGINT REFERENCES person(id),
  purpose        TEXT,
  in_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  out_at         TIMESTAMPTZ,
  photo_file_id  BIGINT REFERENCES stored_file(id)
);

CREATE TABLE biometric_device (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  serial_no      TEXT NOT NULL UNIQUE,
  location_label TEXT NOT NULL,
  purpose        TEXT NOT NULL CHECK (purpose IN ('staff','student','hostel','gate'))
);

CREATE TABLE biometric_punch (               -- raw punches; jobs turn them into attendance rows
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  device_id    BIGINT NOT NULL REFERENCES biometric_device(id),
  person_id    BIGINT NOT NULL REFERENCES person(id),
  punched_at   TIMESTAMPTZ NOT NULL,
  processed    BOOLEAN NOT NULL DEFAULT false
);

-- =====================================================================
-- 16d. HR LIFECYCLE: on/off-boarding, policies, disciplinary cases
-- =====================================================================
CREATE TABLE lifecycle_checklist (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  kind           TEXT NOT NULL CHECK (kind IN ('onboarding','offboarding')),
  name           TEXT NOT NULL,
  items          JSONB NOT NULL              -- ordered list of steps and owner roles
);

CREATE TABLE employee_lifecycle_task (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id   BIGINT NOT NULL REFERENCES employee(id),
  checklist_id  BIGINT NOT NULL REFERENCES lifecycle_checklist(id),
  item_key      TEXT NOT NULL,
  owner_user_id BIGINT REFERENCES app_user(id),
  done_at       TIMESTAMPTZ,
  UNIQUE (employee_id, checklist_id, item_key)
);

CREATE TABLE hr_policy (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  title          TEXT NOT NULL,
  version        SMALLINT NOT NULL DEFAULT 1,
  file_id        BIGINT REFERENCES stored_file(id),
  effective_from DATE NOT NULL
);

CREATE TABLE policy_acknowledgement (
  policy_id    BIGINT NOT NULL REFERENCES hr_policy(id) ON DELETE CASCADE,
  employee_id  BIGINT NOT NULL REFERENCES employee(id),
  acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (policy_id, employee_id)
);

CREATE TABLE disciplinary_case (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subject_person_id BIGINT NOT NULL REFERENCES person(id),   -- employee or student
  opened_by     BIGINT NOT NULL REFERENCES app_user(id),
  summary       TEXT NOT NULL,
  committee_id  BIGINT REFERENCES committee(id),
  outcome       TEXT,
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','hearing','closed')),
  opened_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =====================================================================
-- 16e. FEES EXTRAS: category change requests, cash counts
-- =====================================================================
CREATE TABLE fee_category_change (           -- e.g. a student moves from one quota / payment category to another
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id    BIGINT NOT NULL REFERENCES student(id),
  from_structure_id BIGINT NOT NULL REFERENCES fee_structure(id),
  to_structure_id   BIGINT NOT NULL REFERENCES fee_structure(id),
  reason        TEXT,
  workflow_instance_id BIGINT REFERENCES workflow_instance(id),
  applied_at    TIMESTAMPTZ
);

CREATE TABLE cash_denomination (             -- notes and coins counted for a cash payment or a counter close
  payment_id   BIGINT NOT NULL REFERENCES payment(id) ON DELETE CASCADE,
  face_value   NUMERIC(8,2) NOT NULL,
  count        INTEGER NOT NULL CHECK (count >= 0),
  PRIMARY KEY (payment_id, face_value)
);

-- =====================================================================
-- 16f. ENGAGEMENT EXTRAS: tasks, ID cards, peer learning, points, skills
-- =====================================================================
CREATE TABLE work_task (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  title          TEXT NOT NULL,
  details        TEXT,
  created_by     BIGINT NOT NULL REFERENCES app_user(id),
  assignee_id    BIGINT REFERENCES app_user(id),
  due_on         DATE,
  priority       TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high')),
  status         TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','doing','done','cancelled')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE work_task_comment (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  task_id    BIGINT NOT NULL REFERENCES work_task(id) ON DELETE CASCADE,
  author_id  BIGINT NOT NULL REFERENCES app_user(id),
  body       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE id_card_template (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  audience       TEXT NOT NULL CHECK (audience IN ('student','employee','visitor')),
  layout         JSONB NOT NULL
);

CREATE TABLE id_card_issue (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  template_id  BIGINT NOT NULL REFERENCES id_card_template(id),
  person_id    BIGINT NOT NULL REFERENCES person(id),
  card_no      TEXT NOT NULL,
  valid_until  DATE,
  printed_at   TIMESTAMPTZ,
  is_duplicate BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE peer_session (                  -- student-led tutoring
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  offering_id  BIGINT REFERENCES course_offering(id),
  tutor_student_id BIGINT NOT NULL REFERENCES student(id),
  topic        TEXT NOT NULL,
  held_at      TIMESTAMPTZ NOT NULL,
  approved_by  BIGINT REFERENCES employee(id)
);

CREATE TABLE peer_session_attendee (
  session_id   BIGINT NOT NULL REFERENCES peer_session(id) ON DELETE CASCADE,
  student_id   BIGINT NOT NULL REFERENCES student(id),
  rating       SMALLINT CHECK (rating BETWEEN 1 AND 5),
  PRIMARY KEY (session_id, student_id)
);

CREATE TABLE activity_point (                -- feeds the leaderboard; one row per scored action
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  person_id    BIGINT NOT NULL REFERENCES person(id),
  source       TEXT NOT NULL,                -- e.g. lms_quiz, event, peer_session, attendance
  source_id    BIGINT,
  points       INTEGER NOT NULL,
  earned_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE skill (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  category       TEXT,                       -- technical, soft, employability
  UNIQUE (institution_id, name)
);

CREATE TABLE course_skill (
  course_id  BIGINT NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  skill_id   BIGINT NOT NULL REFERENCES skill(id),
  PRIMARY KEY (course_id, skill_id)
);

CREATE INDEX ON crm_activity (enquiry_id, occurred_at);
CREATE INDEX ON biometric_punch (person_id, punched_at) WHERE NOT processed;
CREATE INDEX ON gate_pass (student_id, status);
CREATE INDEX ON activity_point (person_id, earned_at);

-- =====================================================================
-- 17. SAAS PLATFORM: tenants, per-college module activation, integrations
-- Decisions (6 Dec 2026): multi-tenant SaaS; serve autonomous AND affiliated colleges;
-- the platform operator switches modules on per college; Razorpay for payments to start;
-- Resend for email; SMS provider kept pluggable.
-- =====================================================================
CREATE TABLE platform_operator (             -- your own staff who onboard and support colleges (not tenant users)
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         CITEXT NOT NULL UNIQUE,
  full_name     TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('owner','onboarding','support','billing')),
  is_active     BOOLEAN NOT NULL DEFAULT true
);

ALTER TABLE institution
  ADD COLUMN parent_institution_id BIGINT REFERENCES institution(id),   -- university -> affiliated colleges
  ADD COLUMN status TEXT NOT NULL DEFAULT 'onboarding'
    CHECK (status IN ('onboarding','active','suspended','churned')),
  ADD COLUMN onboarded_by BIGINT REFERENCES platform_operator(id);

CREATE TABLE tenant_domain (                 -- abc.campuserp.app or a college's own domain
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  hostname       CITEXT NOT NULL UNIQUE,
  is_primary     BOOLEAN NOT NULL DEFAULT false,
  verified_at    TIMESTAMPTZ
);

CREATE TABLE module_catalog (                -- every module the product can sell; seeded by the platform
  code          TEXT PRIMARY KEY,             -- e.g. fees, obe, autonomous_exam, admission_crm
  name          TEXT NOT NULL,
  suite         TEXT NOT NULL CHECK (suite IN ('academics','quality','administration','engagement','platform')),
  requires      TEXT[] NOT NULL DEFAULT '{}', -- module codes that must be on first
  institution_types TEXT[],                   -- NULL = any; e.g. autonomous_exam only for autonomous colleges
  is_core       BOOLEAN NOT NULL DEFAULT false -- always on (people, roles, notices)
);

CREATE TABLE tenant_module (                 -- the on/off switch per college
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  module_code    TEXT NOT NULL REFERENCES module_catalog(code),
  enabled        BOOLEAN NOT NULL DEFAULT true,
  activated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  activated_by   BIGINT REFERENCES platform_operator(id),
  expires_on     DATE,                        -- trial or contract end
  settings       JSONB NOT NULL DEFAULT '{}',
  PRIMARY KEY (institution_id, module_code)
);

CREATE TABLE tenant_subscription (           -- what the college pays you
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  starts_on      DATE NOT NULL,
  ends_on        DATE NOT NULL,
  student_limit  INTEGER,
  amount         NUMERIC(12,2) NOT NULL,
  billing_cycle  TEXT NOT NULL CHECK (billing_cycle IN ('monthly','yearly')),
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('trial','active','past_due','cancelled'))
);

CREATE TABLE integration_account (           -- one row per provider per college; NULL institution = platform default
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT REFERENCES institution(id),
  kind           TEXT NOT NULL CHECK (kind IN ('payment','email','sms','whatsapp')),
  provider       TEXT NOT NULL,               -- razorpay, resend, ...
  public_config  JSONB NOT NULL DEFAULT '{}', -- key id, sender domain, DLT sender id, template ids
  secret_ref     TEXT NOT NULL,               -- pointer into the secrets manager, never the secret itself
  is_active      BOOLEAN NOT NULL DEFAULT true,
  UNIQUE NULLS NOT DISTINCT (institution_id, kind, provider)
);

CREATE TABLE gateway_order (                 -- one online payment attempt (Razorpay order -> payment)
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  account_id     BIGINT NOT NULL REFERENCES integration_account(id),
  invoice_id     BIGINT REFERENCES fee_invoice(id),
  amount         NUMERIC(12,2) NOT NULL,
  provider_order_id   TEXT NOT NULL UNIQUE,
  provider_payment_id TEXT UNIQUE,
  signature_verified  BOOLEAN NOT NULL DEFAULT false,
  status         TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created','attempted','paid','failed','refunded')),
  payment_id     BIGINT REFERENCES payment(id),   -- set when the receipt is booked
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE webhook_event (                 -- inbound provider events, stored once (idempotency)
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider      TEXT NOT NULL,
  event_id      TEXT NOT NULL,
  event_type    TEXT NOT NULL,
  payload       JSONB NOT NULL,
  received_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at  TIMESTAMPTZ,
  error         TEXT,
  UNIQUE (provider, event_id)
);

ALTER TABLE message
  ADD COLUMN account_id BIGINT REFERENCES integration_account(id);

CREATE TABLE university_result_import (      -- affiliated colleges: results arrive from the university
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  term_id        BIGINT NOT NULL REFERENCES term(id),
  file_id        BIGINT NOT NULL REFERENCES stored_file(id),
  rows_total     INTEGER,
  rows_matched   INTEGER,
  status         TEXT NOT NULL DEFAULT 'uploaded' CHECK (status IN ('uploaded','validated','applied','failed')),
  imported_by    BIGINT REFERENCES app_user(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ON gateway_order (invoice_id);
CREATE INDEX ON webhook_event (processed_at) WHERE processed_at IS NULL;
-- =====================================================================