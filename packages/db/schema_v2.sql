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
-- 03. SHARED PLATFORM SERVICES (schema v2)
-- Cross-module building blocks found on almost every documentation page:
-- master lists, number series, print designs, custom fields, screen access,
-- approver chains, bulk import/export, notifications, scheduled reports,
-- report builder, API keys, login activity, workspace, personalisation.
-- institution_id is filled from app.institution_id by 05_tenant_scope.sql.
-- =====================================================================

-- Master lists: one generic home for the dozens of "Add / Edit / Delete <thing>" settings
-- (designation, salutation, religion, admission type, student type, payment category,
-- room type, ticket type, visitor purpose, vendor type, bill category, cash-out category ...).
CREATE TABLE lookup_list (                       -- platform-owned catalogue of list codes
  code         TEXT PRIMARY KEY,                 -- e.g. 'designation'
  module_code  TEXT NOT NULL,
  name         TEXT NOT NULL,
  hierarchical BOOLEAN NOT NULL DEFAULT false,   -- category / sub-category lists
  description  TEXT
);

CREATE TABLE lookup_value (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  list_code      TEXT NOT NULL REFERENCES lookup_list(code),
  code           TEXT,
  label          TEXT NOT NULL,
  parent_id      BIGINT REFERENCES lookup_value(id),
  sort_order     INT NOT NULL DEFAULT 0,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  meta           JSONB NOT NULL DEFAULT '{}',      -- e.g. colour, amount, rules
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institution_id, list_code, label, parent_id)
);

-- Receipt, challan, admission, GRN, accession, call index, inward/outward, certificate,
-- purchase order, bed, exam-fee and other numbering series.
CREATE TABLE number_series (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  purpose          TEXT NOT NULL CHECK (purpose IN ('fee_receipt','general_receipt','challan','admission','grn',
                     'library_accession','library_call_index','inward','outward','certificate','certificate_receipt',
                     'purchase_order','accounting_receipt','hostel_bed','exam_fee_receipt','event_receipt',
                     'employee_code','student_erp_id','other')),
  name             TEXT NOT NULL,
  prefix           TEXT NOT NULL DEFAULT '',
  suffix           TEXT NOT NULL DEFAULT '',
  next_number      BIGINT NOT NULL DEFAULT 1,
  pad_to           SMALLINT NOT NULL DEFAULT 0,
  academic_year_id BIGINT REFERENCES academic_year(id),
  program_ids      BIGINT[],                       -- one admission series can serve several programmes
  is_active        BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (institution_id, purpose, name)
);

-- Every printable or emailed design: receipts, challans, certificates, hall tickets, grade cards,
-- ID cards, bus passes, barcodes, payslips, PO templates, letters, newsletters, report headers/footers.
CREATE TABLE document_template (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  module_code    TEXT NOT NULL,
  kind           TEXT NOT NULL CHECK (kind IN ('fee_receipt','challan','general_receipt','admission_letter',
                   'admission_receipt','certificate','id_card','bus_pass','barcode','hall_ticket','grade_card',
                   'transcript','question_paper','exam_form','exam_fee_receipt','result_report','payslip',
                   'purchase_order','issued_asset_slip','library_receipt','newsletter','event_receipt',
                   'resume','letter','email','report_header_footer','course_file','student_report','other')),
  name           TEXT NOT NULL,
  page_size      TEXT,                              -- A4, ID-1 card, custom WxH mm
  orientation    TEXT CHECK (orientation IN ('portrait','landscape')),
  layout         JSONB NOT NULL DEFAULT '{}',       -- canvas blocks, header/footer, margins
  body_html      TEXT,
  parameters     TEXT[] NOT NULL DEFAULT '{}',      -- merge fields the design uses
  is_default     BOOLEAN NOT NULL DEFAULT false,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  created_by     BIGINT REFERENCES app_user(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Custom fields added through drag-and-drop form/profile designers (student registration,
-- employee registration, faculty profile sections, placement forms, opening forms).
CREATE TABLE custom_field_def (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  entity         TEXT NOT NULL,                     -- student, employee, faculty_profile, placement_profile ...
  section        TEXT,
  key            TEXT NOT NULL,
  label          TEXT NOT NULL,
  field_type     TEXT NOT NULL CHECK (field_type IN ('text','textarea','number','decimal','date','datetime',
                   'select','multiselect','checkbox','radio','file','email','phone','url')),
  options        JSONB,
  is_required    BOOLEAN NOT NULL DEFAULT false,
  max_length     INT,
  sort_order     INT NOT NULL DEFAULT 0,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (institution_id, entity, key)
);

-- Screen-level "Grant access" found in fees, library, inventory, events, notices, assessment, payroll ...
CREATE TABLE access_grant (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  module_code    TEXT NOT NULL,
  screen         TEXT NOT NULL,                     -- e.g. fees.quick_collect, events.category:<id>
  user_id        BIGINT REFERENCES app_user(id),
  role_id        BIGINT REFERENCES role(id),
  scope          JSONB NOT NULL DEFAULT '{}',       -- departments, stores, categories, hostels
  can_view       BOOLEAN NOT NULL DEFAULT true,
  can_add        BOOLEAN NOT NULL DEFAULT false,
  can_edit       BOOLEAN NOT NULL DEFAULT false,
  can_delete     BOOLEAN NOT NULL DEFAULT false,
  granted_by     BIGINT REFERENCES app_user(id),
  granted_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (user_id IS NOT NULL OR role_id IS NOT NULL)
);

-- Who approves what, at which level: leave, regularisation, indents, POs, payruns, profiles,
-- certificates, events, notices, gate passes, results, question papers, transport expenses.
CREATE TABLE approver_assignment (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  module_code    TEXT NOT NULL,
  subject_type   TEXT NOT NULL,                     -- leave, regularisation, indent, payrun, result ...
  level          SMALLINT NOT NULL DEFAULT 1,
  subject_user_id BIGINT REFERENCES app_user(id),   -- whose requests (NULL = scope applies)
  scope          JSONB NOT NULL DEFAULT '{}',       -- department, role, leave type, hostel ...
  approver_user_id BIGINT REFERENCES app_user(id),
  approver_role_id BIGINT REFERENCES role(id),
  is_active      BOOLEAN NOT NULL DEFAULT true,
  CHECK (approver_user_id IS NOT NULL OR approver_role_id IS NOT NULL)
);

-- Module-level toggles and configuration ("Settings", "Configuration", "General configuration").
CREATE TABLE module_setting (
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  module_code    TEXT NOT NULL,
  key            TEXT NOT NULL,
  value          JSONB NOT NULL,
  updated_by     BIGINT REFERENCES app_user(id),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (institution_id, module_code, key)
);

CREATE TABLE import_job (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  module_code    TEXT NOT NULL,
  entity         TEXT NOT NULL,
  file_id        BIGINT REFERENCES stored_file(id),
  mode           TEXT NOT NULL DEFAULT 'insert' CHECK (mode IN ('insert','update','upsert')),
  status         TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','validating','running','done','failed')),
  total_rows     INT, ok_rows INT, error_rows INT,
  errors         JSONB,
  created_by     BIGINT REFERENCES app_user(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at    TIMESTAMPTZ
);

CREATE TABLE export_job (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  module_code    TEXT NOT NULL,
  report_code    TEXT NOT NULL,
  format         TEXT NOT NULL CHECK (format IN ('csv','xlsx','pdf')),
  filters        JSONB NOT NULL DEFAULT '{}',
  status         TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','failed')),
  file_id        BIGINT REFERENCES stored_file(id),
  created_by     BIGINT REFERENCES app_user(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Saved column layouts and filters ("Customize columns", "Show entries", "Advanced filters").
CREATE TABLE user_screen_preference (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  user_id        BIGINT NOT NULL REFERENCES app_user(id),
  screen         TEXT NOT NULL,
  columns        JSONB,
  filters        JSONB,
  page_size      SMALLINT,
  UNIQUE (user_id, screen)
);

CREATE TABLE notification (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  user_id        BIGINT NOT NULL REFERENCES app_user(id),
  module_code    TEXT NOT NULL,
  title          TEXT NOT NULL,
  body           TEXT,
  link           TEXT,                              -- deep link for web and the mobile apps
  channel        TEXT NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app','push')),
  sent_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at        TIMESTAMPTZ
);
CREATE INDEX ON notification (user_id, read_at);

CREATE TABLE device_token (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  user_id        BIGINT NOT NULL REFERENCES app_user(id),
  app            TEXT NOT NULL CHECK (app IN ('student','faculty','parent','admin','kiosk')),
  platform       TEXT NOT NULL CHECK (platform IN ('android','ios','web')),
  token          TEXT NOT NULL UNIQUE,
  last_seen_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE login_activity (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  user_id        BIGINT NOT NULL REFERENCES app_user(id),
  channel        TEXT NOT NULL CHECK (channel IN ('web','android','ios')),
  ip             INET,
  user_agent     TEXT,
  succeeded      BOOLEAN NOT NULL,
  at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One-time passwords for mobile / Aadhaar / email verification on public forms and logins.
CREATE TABLE otp_challenge (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  purpose        TEXT NOT NULL,                     -- enquiry_form, login_2fa, aadhaar_kyc, password_reset
  target         TEXT NOT NULL,                     -- phone or email (hashed if policy requires)
  code_hash      TEXT NOT NULL,
  attempts       SMALLINT NOT NULL DEFAULT 0,
  expires_at     TIMESTAMPTZ NOT NULL,
  verified_at    TIMESTAMPTZ
);

CREATE TABLE scheduled_report (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  module_code    TEXT NOT NULL,
  report_code    TEXT NOT NULL,
  filters        JSONB NOT NULL DEFAULT '{}',
  cron           TEXT NOT NULL,                     -- e.g. leave report every morning 9:00
  recipients     TEXT[] NOT NULL,
  skip_holidays  BOOLEAN NOT NULL DEFAULT false,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  last_run_at    TIMESTAMPTZ
);

-- Report builder and accreditation templates (NAAC SSR / AQAR, NBA SAR, custom reports).
CREATE TABLE report_definition (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT REFERENCES institution(id),  -- NULL = platform template, read-only for colleges
  module_code    TEXT NOT NULL,
  code           TEXT NOT NULL,
  name           TEXT NOT NULL,
  framework      TEXT,                              -- naac_ssr, naac_aqar, nba_sar, nirf, custom
  definition     JSONB NOT NULL,                    -- sections, data sources, columns, filters
  is_template    BOOLEAN NOT NULL DEFAULT false,
  created_by     BIGINT REFERENCES app_user(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE report_run (
  id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id       BIGINT NOT NULL REFERENCES institution(id),
  report_definition_id BIGINT NOT NULL REFERENCES report_definition(id),
  academic_year_id     BIGINT REFERENCES academic_year(id),
  parameters           JSONB NOT NULL DEFAULT '{}',
  status               TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','generated','submitted')),
  data                 JSONB,                       -- section responses and evidence links
  file_id              BIGINT REFERENCES stored_file(id),
  generated_by         BIGINT REFERENCES app_user(id),
  generated_at         TIMESTAMPTZ
);

-- Access Management: module access, lock/unlock, secret keys, allowed origins.
CREATE TABLE user_module_access (
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  user_id        BIGINT NOT NULL REFERENCES app_user(id),
  module_code    TEXT NOT NULL,
  granted_by     BIGINT REFERENCES app_user(id),
  granted_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (institution_id, user_id, module_code)
);

CREATE TABLE access_lock (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  user_id        BIGINT NOT NULL REFERENCES app_user(id),
  module_code    TEXT,                              -- NULL = whole login locked
  reason         TEXT,
  locked_by      BIGINT REFERENCES app_user(id),
  locked_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  unlocked_at    TIMESTAMPTZ
);

CREATE TABLE api_secret_key (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  key_hash       TEXT NOT NULL UNIQUE,
  last4          TEXT NOT NULL,
  scopes         TEXT[] NOT NULL DEFAULT '{}',      -- admission.write, results.read ...
  created_by     BIGINT REFERENCES app_user(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at     TIMESTAMPTZ
);

CREATE TABLE api_allowed_origin (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  integration    TEXT NOT NULL,                     -- admission_api, website_widget, crm_webhook
  kind           TEXT NOT NULL CHECK (kind IN ('domain','ip')),
  value          TEXT NOT NULL,
  UNIQUE (institution_id, integration, kind, value)
);

-- Institute Settings: profile shown on letterheads, apps and the public pages.
CREATE TABLE institution_profile (
  institution_id   BIGINT PRIMARY KEY REFERENCES institution(id),
  short_name       TEXT,
  institute_code   TEXT,                            -- AISHE / university college code
  vision           TEXT,
  mission          TEXT,
  phone            TEXT,
  email            CITEXT,
  website          TEXT,
  logo_file_id     BIGINT REFERENCES stored_file(id),
  banner_file_id   BIGINT REFERENCES stored_file(id),
  established_year SMALLINT,
  extra            JSONB NOT NULL DEFAULT '{}'
);

-- My Workspace and Summary page
CREATE TABLE platform_announcement (               -- platform-owned, shown to every college
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title       TEXT NOT NULL,
  body        TEXT,
  link        TEXT,
  audience    TEXT[] NOT NULL DEFAULT '{admin,faculty,student}',
  starts_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at     TIMESTAMPTZ
);

CREATE TABLE bookmark (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  user_id        BIGINT NOT NULL REFERENCES app_user(id),
  title          TEXT NOT NULL,
  target         TEXT NOT NULL,
  sort_order     INT NOT NULL DEFAULT 0
);

-- Personalise: picture, signature, theme, language
CREATE TABLE user_preference (
  user_id            BIGINT PRIMARY KEY REFERENCES app_user(id),
  institution_id     BIGINT NOT NULL REFERENCES institution(id),
  photo_file_id      BIGINT REFERENCES stored_file(id),
  signature_file_id  BIGINT REFERENCES stored_file(id),
  language           TEXT NOT NULL DEFAULT 'en',
  theme              TEXT NOT NULL DEFAULT 'system',
  notify_email       BOOLEAN NOT NULL DEFAULT true,
  notify_push        BOOLEAN NOT NULL DEFAULT true
);

-- Help desk "Earn rewards" and mobile "Refer and earn"
CREATE TABLE referral (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  referrer_user_id BIGINT NOT NULL REFERENCES app_user(id),
  referred_name    TEXT NOT NULL,                   -- institute being referred
  contact_name     TEXT,
  contact_phone    TEXT,
  contact_email    CITEXT,
  status           TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','contacted','converted','rejected')),
  reward_points    INT NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Biometric identity mapping used by staff attendance, student attendance, hostel and transport
CREATE TABLE biometric_user_map (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  person_id      BIGINT NOT NULL REFERENCES person(id),
  device_id      BIGINT REFERENCES biometric_device(id),
  device_user_id TEXT NOT NULL,                     -- alphanumeric IDs supported
  context        TEXT NOT NULL DEFAULT 'campus' CHECK (context IN ('campus','academic','hostel','transport','library')),
  UNIQUE (institution_id, context, device_user_id)
);

-- Generic documents uploaded against a person (student documents, employee documents, alumni documents)
CREATE TABLE person_document (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  person_id        BIGINT NOT NULL REFERENCES person(id),
  document_type_id BIGINT REFERENCES lookup_value(id),   -- list 'document_type'
  title            TEXT NOT NULL,
  file_id          BIGINT NOT NULL REFERENCES stored_file(id),
  form_response_id BIGINT REFERENCES form_response(id),
  status           TEXT NOT NULL DEFAULT 'uploaded' CHECK (status IN ('requested','uploaded','verified','rejected')),
  verified_by      BIGINT REFERENCES app_user(id),
  verified_at      TIMESTAMPTZ,
  remarks          TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Campus buildings, floors and rooms shared by exams seating, hostel and inventory locations
CREATE TABLE campus_building (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  floors         SMALLINT NOT NULL DEFAULT 1,
  UNIQUE (institution_id, name)
);
-- =====================================================================
-- 04a. PEOPLE, ADMISSIONS, ACADEMICS, OBE (schema v2 additions)
-- Docs modules: Employee Registration, My Profile, Admission, Student Details, Forms,
-- Course Management, Syllabus Management, Timetable Management, Academic Planning,
-- Outcome, Course File, Mobile App (polls, diary), University Governance.
-- =====================================================================

-- ---------- Employee Registration ----------
ALTER TABLE employee DROP CONSTRAINT IF EXISTS employee_staff_type_check;
ALTER TABLE employee ADD CONSTRAINT employee_staff_type_check
  CHECK (staff_type IN ('teaching','non_teaching','technical','supporting'));
ALTER TABLE employee
  ADD COLUMN IF NOT EXISTS salutation_id          BIGINT REFERENCES lookup_value(id),
  ADD COLUMN IF NOT EXISTS designation_id         BIGINT REFERENCES lookup_value(id),
  ADD COLUMN IF NOT EXISTS employee_role_id       BIGINT REFERENCES lookup_value(id),   -- list 'employee_role'
  ADD COLUMN IF NOT EXISTS appointment_type_id    BIGINT REFERENCES lookup_value(id),
  ADD COLUMN IF NOT EXISTS reports_to_employee_id BIGINT REFERENCES employee(id),       -- organogram
  ADD COLUMN IF NOT EXISTS is_key_person          BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS alt_otp_email          CITEXT,
  ADD COLUMN IF NOT EXISTS custom_fields          JSONB NOT NULL DEFAULT '{}';

-- Employee linked to sister institutes of the same group (Link institute / Transfer / default branch)
CREATE TABLE employee_institution_link (
  id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id        BIGINT NOT NULL REFERENCES institution(id),
  employee_id           BIGINT NOT NULL REFERENCES employee(id),
  linked_institution_id BIGINT NOT NULL REFERENCES institution(id),
  is_default_branch     BOOLEAN NOT NULL DEFAULT false,
  kind                  TEXT NOT NULL DEFAULT 'link' CHECK (kind IN ('link','transfer')),
  effective_from        DATE NOT NULL DEFAULT current_date,
  UNIQUE (employee_id, linked_institution_id)
);

CREATE TABLE incident_report (                       -- Complaints & actions / incident management
  id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id      BIGINT NOT NULL REFERENCES institution(id),
  reported_by         BIGINT REFERENCES app_user(id),
  against_employee_id BIGINT REFERENCES employee(id),
  occurred_on         DATE NOT NULL,
  category            TEXT NOT NULL,
  description         TEXT NOT NULL,
  status              TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','investigating','action_taken','closed')),
  action_taken        TEXT,
  disciplinary_case_id BIGINT REFERENCES disciplinary_case(id),
  file_ids            BIGINT[],
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE health_checkup (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  person_id      BIGINT NOT NULL REFERENCES person(id),
  checked_on     DATE NOT NULL,
  kind           TEXT NOT NULL DEFAULT 'periodic',
  findings       TEXT,
  fitness        TEXT CHECK (fitness IN ('fit','fit_with_restrictions','unfit')),
  next_due_on    DATE,
  file_id        BIGINT REFERENCES stored_file(id)
);

CREATE TABLE recruitment_request (                   -- Employee recruitment request + Staff requisition
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  kind             TEXT NOT NULL CHECK (kind IN ('recruitment','staff_requisition')),
  department_id    BIGINT REFERENCES department(id),
  designation_id   BIGINT REFERENCES lookup_value(id),
  positions        SMALLINT NOT NULL DEFAULT 1,
  qualification    TEXT,
  justification    TEXT,
  needed_by        DATE,
  status           TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('draft','submitted','approved','rejected','filled')),
  workflow_instance_id BIGINT REFERENCES workflow_instance(id),
  requested_by     BIGINT REFERENCES app_user(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE budget_request (                        -- Budget request (admin + user view), General queries budget tracking
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  academic_year_id BIGINT NOT NULL REFERENCES academic_year(id),
  department_id    BIGINT REFERENCES department(id),
  title            TEXT NOT NULL,
  head             TEXT NOT NULL,                    -- recurring, non-recurring, equipment, event ...
  amount_requested NUMERIC(14,2) NOT NULL,
  amount_approved  NUMERIC(14,2),
  amount_utilised  NUMERIC(14,2) NOT NULL DEFAULT 0,
  purpose          TEXT,
  status           TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('draft','submitted','approved','partially_approved','rejected')),
  workflow_instance_id BIGINT REFERENCES workflow_instance(id),
  requested_by     BIGINT REFERENCES app_user(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE hr_policy
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS approved_by BIGINT REFERENCES app_user(id),
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;

-- ---------- My Profile (faculty profile) ----------
ALTER TABLE faculty_achievement
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS reviewed_by BIGINT REFERENCES app_user(id),
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS review_remarks TEXT;

-- ---------- Admission ----------
ALTER TABLE student
  ADD COLUMN IF NOT EXISTS erp_id              TEXT,
  ADD COLUMN IF NOT EXISTS grn_series_id       BIGINT REFERENCES number_series(id),
  ADD COLUMN IF NOT EXISTS grn_no              TEXT,
  ADD COLUMN IF NOT EXISTS prn                 TEXT,          -- university / permanent registration number
  ADD COLUMN IF NOT EXISTS abc_id              TEXT,          -- Academic Bank of Credits ID
  ADD COLUMN IF NOT EXISTS admission_series_id BIGINT REFERENCES number_series(id),
  ADD COLUMN IF NOT EXISTS admission_type_id   BIGINT REFERENCES lookup_value(id),
  ADD COLUMN IF NOT EXISTS admission_batch_id  BIGINT REFERENCES lookup_value(id),
  ADD COLUMN IF NOT EXISTS student_type_id     BIGINT REFERENCES lookup_value(id),
  ADD COLUMN IF NOT EXISTS payment_category_id BIGINT REFERENCES lookup_value(id),
  ADD COLUMN IF NOT EXISTS religion_id         BIGINT REFERENCES lookup_value(id),
  ADD COLUMN IF NOT EXISTS caste_category_id   BIGINT REFERENCES lookup_value(id),
  ADD COLUMN IF NOT EXISTS roll_no             TEXT,
  ADD COLUMN IF NOT EXISTS serial_no           INT,
  ADD COLUMN IF NOT EXISTS is_login_locked     BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS custom_fields       JSONB NOT NULL DEFAULT '{}';

CREATE TABLE intake_capacity (                       -- Year-wise intake with limit validation and override
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  academic_year_id BIGINT NOT NULL REFERENCES academic_year(id),
  program_id       BIGINT NOT NULL REFERENCES program(id),
  category_id      BIGINT REFERENCES lookup_value(id),
  seats            INT NOT NULL,
  allow_override   BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (academic_year_id, program_id, category_id)
);

-- Sub-groups / practical batches inside a semester group
CREATE TABLE student_subgroup (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  section_id     BIGINT NOT NULL REFERENCES section(id),
  name           TEXT NOT NULL,
  kind           TEXT NOT NULL DEFAULT 'practical' CHECK (kind IN ('practical','tutorial','elective','other')),
  is_active      BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (section_id, name)
);
CREATE TABLE student_subgroup_member (
  subgroup_id BIGINT NOT NULL REFERENCES student_subgroup(id) ON DELETE CASCADE,
  student_id  BIGINT NOT NULL REFERENCES student(id),
  PRIMARY KEY (subgroup_id, student_id)
);

-- History of department/programme transfer, group/semester change, type change, cancellation, alumni migration
CREATE TABLE student_status_history (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  student_id     BIGINT NOT NULL REFERENCES student(id),
  change_kind    TEXT NOT NULL CHECK (change_kind IN ('program_transfer','group_change','type_change','admission_cancelled',
                   'migrated_to_alumni','locked','unlocked','category_change','readmitted')),
  from_value     JSONB,
  to_value       JSONB,
  reason         TEXT,
  changed_by     BIGINT REFERENCES app_user(id),
  changed_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Forms (public, learner, admission enquiry, applications, exam forms, placement forms)
CREATE TABLE form_category (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  audience       TEXT NOT NULL DEFAULT 'public' CHECK (audience IN ('public','learner','employee','any')),
  is_active      BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (institution_id, name)
);
ALTER TABLE form_definition
  ADD COLUMN IF NOT EXISTS category_id   BIGINT REFERENCES form_category(id),
  ADD COLUMN IF NOT EXISTS program_ids   BIGINT[],
  ADD COLUMN IF NOT EXISTS academic_year_id BIGINT REFERENCES academic_year(id),
  ADD COLUMN IF NOT EXISTS fee_amount    NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS confirmation_message TEXT,
  ADD COLUMN IF NOT EXISTS receipt_template_id  BIGINT REFERENCES document_template(id),
  ADD COLUMN IF NOT EXISTS letter_template_id   BIGINT REFERENCES document_template(id),
  ADD COLUMN IF NOT EXISTS header_template_id   BIGINT REFERENCES document_template(id),
  ADD COLUMN IF NOT EXISTS is_active     BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE form_status_def (                       -- "Customize status and set approvers"
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  form_id        BIGINT NOT NULL REFERENCES form_definition(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  colour         TEXT,
  seq            SMALLINT NOT NULL,
  approver_user_ids BIGINT[] NOT NULL DEFAULT '{}',
  allows_edit    BOOLEAN NOT NULL DEFAULT false,    -- status-based application edit control
  is_final       BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE form_assignment (                       -- Applications: assign forms to registered students
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  form_id        BIGINT NOT NULL REFERENCES form_definition(id),
  student_id     BIGINT REFERENCES student(id),
  section_id     BIGINT REFERENCES section(id),
  due_on         DATE,
  assigned_by    BIGINT REFERENCES app_user(id),
  assigned_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (student_id IS NOT NULL OR section_id IS NOT NULL)
);

ALTER TABLE form_response
  ADD COLUMN IF NOT EXISTS status_id        BIGINT REFERENCES form_status_def(id),
  ADD COLUMN IF NOT EXISTS amount_due       NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS gateway_order_id BIGINT REFERENCES gateway_order(id),
  ADD COLUMN IF NOT EXISTS student_id       BIGINT REFERENCES student(id),  -- set when registered as student
  ADD COLUMN IF NOT EXISTS is_active        BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS evaluated_score  NUMERIC(8,2);

-- ---------- Course Management / Syllabus ----------
ALTER TABLE course
  ALTER COLUMN credits TYPE NUMERIC(4,1),
  ADD COLUMN IF NOT EXISTS course_kind      TEXT NOT NULL DEFAULT 'theory',          -- theory / practical / project
  ADD COLUMN IF NOT EXISTS custom_type_id   BIGINT REFERENCES lookup_value(id),      -- list 'course_type'
  ADD COLUMN IF NOT EXISTS is_experiential  BOOLEAN NOT NULL DEFAULT false,          -- project / field work / internship
  ADD COLUMN IF NOT EXISTS is_elective      BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_active        BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE course_group (                          -- elective baskets, course groups
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  term_id        BIGINT REFERENCES term(id),
  section_id     BIGINT REFERENCES section(id),
  min_select     SMALLINT NOT NULL DEFAULT 1,
  max_select     SMALLINT NOT NULL DEFAULT 1
);
CREATE TABLE course_group_item (
  course_group_id BIGINT NOT NULL REFERENCES course_group(id) ON DELETE CASCADE,
  course_id       BIGINT NOT NULL REFERENCES course(id),
  PRIMARY KEY (course_group_id, course_id)
);

CREATE TABLE offering_batch (                        -- elective / practical batch of a course offering
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  offering_id    BIGINT NOT NULL REFERENCES course_offering(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  employee_id    BIGINT REFERENCES employee(id)
);
CREATE TABLE offering_batch_member (
  batch_id   BIGINT NOT NULL REFERENCES offering_batch(id) ON DELETE CASCADE,
  student_id BIGINT NOT NULL REFERENCES student(id),
  PRIMARY KEY (batch_id, student_id)
);

ALTER TABLE syllabus_unit
  ADD COLUMN IF NOT EXISTS syllabus_type_id BIGINT REFERENCES lookup_value(id);   -- custom syllabus type
ALTER TABLE syllabus_topic
  ADD COLUMN IF NOT EXISTS parent_topic_id        BIGINT REFERENCES syllabus_topic(id),  -- sub-topic
  ADD COLUMN IF NOT EXISTS instructor_employee_id BIGINT REFERENCES employee(id),
  ADD COLUMN IF NOT EXISTS planned_hours          NUMERIC(5,1),
  ADD COLUMN IF NOT EXISTS is_covered             BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE syllabus_edit_access (                  -- "Toggle syllabus addition access"
  offering_id BIGINT PRIMARY KEY REFERENCES course_offering(id),
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  is_open     BOOLEAN NOT NULL DEFAULT true,
  changed_by  BIGINT REFERENCES app_user(id),
  changed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Unit / learning outcomes, course objectives, learning objectives, intellectual and motor skills
CREATE TABLE learning_outcome (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  course_id      BIGINT NOT NULL REFERENCES course(id),
  unit_id        BIGINT REFERENCES syllabus_unit(id),
  code           TEXT NOT NULL,
  statement      TEXT NOT NULL,
  bloom_level    TEXT,
  co_id          BIGINT REFERENCES course_outcome(id),
  seq            SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE course_statement (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  course_id      BIGINT NOT NULL REFERENCES course(id),
  unit_id        BIGINT REFERENCES syllabus_unit(id),
  kind           TEXT NOT NULL CHECK (kind IN ('course_objective','learning_objective','intellectual_skill','motor_skill')),
  code           TEXT,
  statement      TEXT NOT NULL,
  seq            SMALLINT NOT NULL DEFAULT 0
);

-- ---------- Timetable / Academic Planning ----------
ALTER TABLE class_session
  ADD COLUMN IF NOT EXISTS kind            TEXT NOT NULL DEFAULT 'lecture',   -- lecture, tutorial, revision, recess, practical
  ADD COLUMN IF NOT EXISTS offering_batch_id BIGINT REFERENCES offering_batch(id),
  ADD COLUMN IF NOT EXISTS owner_employee_id BIGINT REFERENCES employee(id),  -- session owner when transferred
  ADD COLUMN IF NOT EXISTS status          TEXT NOT NULL DEFAULT 'scheduled', -- scheduled, completed, cancelled, inactive
  ADD COLUMN IF NOT EXISTS completed_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelled_reason TEXT;

CREATE TABLE session_material (                      -- study material attached to a session
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  session_id     BIGINT NOT NULL REFERENCES class_session(id) ON DELETE CASCADE,
  title          TEXT NOT NULL,
  file_id        BIGINT REFERENCES stored_file(id),
  url            TEXT,
  uploaded_by    BIGINT REFERENCES app_user(id),
  uploaded_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE academic_rule (                         -- Session rules / configure rules
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  program_id     BIGINT REFERENCES program(id),
  rule_code      TEXT NOT NULL CHECK (rule_code IN ('restrict_add_session','restrict_add_tutorial','restrict_add_revision',
                   'block_all_session_edits','block_session_update','block_learner_attendance','lock_after_complete',
                   'restrict_overlap','backdated_attendance_days','auto_syllabus_selection','attendance_edit_window_hours')),
  is_enabled     BOOLEAN NOT NULL DEFAULT true,
  value          JSONB,
  UNIQUE (institution_id, program_id, rule_code)
);

CREATE TABLE session_transfer_request (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  session_id       BIGINT NOT NULL REFERENCES class_session(id),
  from_employee_id BIGINT NOT NULL REFERENCES employee(id),
  to_employee_id   BIGINT NOT NULL REFERENCES employee(id),
  leave_request_id BIGINT REFERENCES leave_request(id),   -- transfer raised from a leave application
  reason           TEXT,
  status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','cancelled')),
  responded_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE session_request (                       -- requests needing admin approval (extra / backdated sessions)
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  offering_id    BIGINT NOT NULL REFERENCES course_offering(id),
  requested_by   BIGINT NOT NULL REFERENCES employee(id),
  kind           TEXT NOT NULL,
  details        JSONB NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined')),
  decided_by     BIGINT REFERENCES app_user(id),
  decided_at     TIMESTAMPTZ
);

CREATE TABLE academic_calendar_event (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  academic_year_id BIGINT NOT NULL REFERENCES academic_year(id),
  department_id    BIGINT REFERENCES department(id),
  program_id       BIGINT REFERENCES program(id),
  semester_no      SMALLINT,
  title            TEXT NOT NULL,
  kind             TEXT NOT NULL DEFAULT 'event' CHECK (kind IN ('event','holiday','exam','term_start','term_end','activity')),
  starts_on        DATE NOT NULL,
  ends_on          DATE NOT NULL,
  is_active        BOOLEAN NOT NULL DEFAULT true,
  created_by       BIGINT REFERENCES app_user(id)
);

CREATE TABLE student_leave (                         -- admin-added / student-requested leave that marks attendance
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  student_id     BIGINT NOT NULL REFERENCES student(id),
  leave_type_id  BIGINT REFERENCES lookup_value(id),    -- list 'student_leave_type'
  from_date      DATE NOT NULL,
  to_date        DATE NOT NULL,
  reason         TEXT,
  file_id        BIGINT REFERENCES stored_file(id),
  status         TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending','approved','rejected','inactive')),
  approved_by    BIGINT REFERENCES app_user(id),
  source         TEXT NOT NULL DEFAULT 'admin' CHECK (source IN ('admin','student_app','parent_app')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE attendance_notification_rule (          -- automatic attendance / absent emails
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  trigger        TEXT NOT NULL CHECK (trigger IN ('absent_today','below_threshold','weekly_summary')),
  threshold_pct  NUMERIC(5,2),
  recipients     TEXT[] NOT NULL DEFAULT '{student,parent}',
  template_id    BIGINT REFERENCES message_template(id),
  send_at        TIME,
  is_active      BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE student_poll (                          -- faculty mobile app polls
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  offering_id    BIGINT REFERENCES course_offering(id),
  session_id     BIGINT REFERENCES class_session(id),
  question       TEXT NOT NULL,
  options        JSONB NOT NULL,
  closes_at      TIMESTAMPTZ,
  created_by     BIGINT REFERENCES employee(id)
);
CREATE TABLE student_poll_response (
  poll_id      BIGINT NOT NULL REFERENCES student_poll(id) ON DELETE CASCADE,
  student_id   BIGINT NOT NULL REFERENCES student(id),
  choice       JSONB NOT NULL,
  responded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, student_id)
);

CREATE TABLE student_diary_entry (                   -- Student diary for academic and daily communication
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  student_id     BIGINT REFERENCES student(id),
  section_id     BIGINT REFERENCES section(id),
  author_user_id BIGINT NOT NULL REFERENCES app_user(id),
  entry_date     DATE NOT NULL DEFAULT current_date,
  kind           TEXT NOT NULL DEFAULT 'note' CHECK (kind IN ('note','homework','remark','circular')),
  body           TEXT NOT NULL,
  file_ids       BIGINT[],
  acknowledged_at TIMESTAMPTZ
);

-- ---------- Outcome (OBE) ----------
CREATE TABLE program_educational_objective (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  program_id     BIGINT NOT NULL REFERENCES program(id),
  code           TEXT NOT NULL,
  statement      TEXT NOT NULL,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (program_id, code)
);

CREATE TABLE department_mission (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  department_id  BIGINT NOT NULL REFERENCES department(id),
  kind           TEXT NOT NULL CHECK (kind IN ('vision','mission')),
  code           TEXT,
  statement      TEXT NOT NULL
);

CREATE TABLE peo_mission_map (
  peo_id     BIGINT NOT NULL REFERENCES program_educational_objective(id) ON DELETE CASCADE,
  mission_id BIGINT NOT NULL REFERENCES department_mission(id) ON DELETE CASCADE,
  strength   SMALLINT NOT NULL CHECK (strength BETWEEN 1 AND 3),
  PRIMARY KEY (peo_id, mission_id)
);

ALTER TABLE program_outcome ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE competency (                            -- competency level under each PO / PSO
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  po_id          BIGINT NOT NULL REFERENCES program_outcome(id) ON DELETE CASCADE,
  code           TEXT NOT NULL,
  statement      TEXT NOT NULL
);
ALTER TABLE performance_indicator ADD COLUMN IF NOT EXISTS competency_id BIGINT REFERENCES competency(id);

ALTER TABLE co_po_map
  ADD COLUMN IF NOT EXISTS desired_strength SMALLINT,          -- desired CO-PO mapping
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT false;

-- Attainment range, desired attainment range, exam (internal/external) weightage, direct/indirect weightage
CREATE TABLE obe_setting (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  program_id       BIGINT REFERENCES program(id),
  academic_year_id BIGINT REFERENCES academic_year(id),
  kind             TEXT NOT NULL CHECK (kind IN ('attainment_range','desired_attainment_range','exam_weightage',
                     'direct_indirect_weightage','co_target')),
  config           JSONB NOT NULL,                  -- e.g. {"levels":[{"level":3,"min":70}], "internal":40,"external":60}
  UNIQUE (institution_id, program_id, academic_year_id, kind)
);

-- ---------- Course File ----------
CREATE TABLE course_file_template (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  is_active      BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE course_file_template_item (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  template_id BIGINT NOT NULL REFERENCES course_file_template(id) ON DELETE CASCADE,
  seq         SMALLINT NOT NULL,
  title       TEXT NOT NULL,
  report_code TEXT,                                 -- generated report (syllabus, attendance, result analysis ...)
  columns     JSONB,                                -- configurable report columns / toggles
  needs_upload BOOLEAN NOT NULL DEFAULT false
);
CREATE TABLE course_file (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  offering_id    BIGINT NOT NULL REFERENCES course_offering(id),
  template_id    BIGINT NOT NULL REFERENCES course_file_template(id),
  in_charge_id   BIGINT REFERENCES employee(id),
  status         TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','submitted','verified')),
  completed_at   TIMESTAMPTZ,
  certificate_file_id BIGINT REFERENCES stored_file(id),
  UNIQUE (offering_id, template_id)
);
CREATE TABLE course_file_entry (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  course_file_id BIGINT NOT NULL REFERENCES course_file(id) ON DELETE CASCADE,
  item_id        BIGINT NOT NULL REFERENCES course_file_template_item(id),
  file_id        BIGINT REFERENCES stored_file(id),
  notes          TEXT,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- University Governance ----------
CREATE TABLE affiliated_program (                    -- programmes a university has approved at each college
  id                       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id           BIGINT NOT NULL REFERENCES institution(id),     -- the university
  affiliated_institution_id BIGINT NOT NULL REFERENCES institution(id),    -- the college
  program_name             TEXT NOT NULL,
  intake                   INT,
  approved_from            DATE,
  approved_to              DATE,
  status                   TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('applied','approved','withdrawn'))
);
-- =====================================================================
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
-- 04c. FEES, ACCOUNTING, INVENTORY, LIBRARY, LEAVE, PAYROLL, HOSTEL, TRANSPORT
-- Docs modules: Fees (V1 + V2), Accounting, Inventory, Library (ILMS),
-- Leave Management, Payroll, Hostel Management, Transport.
-- =====================================================================

-- ---------- Banking (shared by Fees and Accounting) ----------
CREATE TABLE bank_account (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  bank_name_id   BIGINT REFERENCES lookup_value(id),     -- list 'bank_name'
  account_name   TEXT NOT NULL,
  account_no     TEXT NOT NULL,
  ifsc           TEXT NOT NULL,
  branch         TEXT,
  purpose        TEXT[] NOT NULL DEFAULT '{fees}',       -- fees, accounting, payroll, exam
  ledger_account_id BIGINT REFERENCES ledger_account(id),
  is_active      BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (institution_id, account_no)
);

-- ---------- Fees ----------
CREATE TABLE fee_head_group (                        -- parent heads and head groups
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  kind           TEXT NOT NULL CHECK (kind IN ('parent_head','head_group')),
  name           TEXT NOT NULL,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (institution_id, kind, name)
);
ALTER TABLE fee_head
  ADD COLUMN IF NOT EXISTS head_type      TEXT NOT NULL DEFAULT 'fee',      -- fee, fine, concession, scholarship
  ADD COLUMN IF NOT EXISTS facility       TEXT NOT NULL DEFAULT 'academic', -- academic, transport, hostel, other
  ADD COLUMN IF NOT EXISTS is_optional    BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS parent_head_id BIGINT REFERENCES fee_head_group(id),
  ADD COLUMN IF NOT EXISTS head_group_id  BIGINT REFERENCES fee_head_group(id),
  ADD COLUMN IF NOT EXISTS bank_account_id BIGINT REFERENCES bank_account(id),
  ADD COLUMN IF NOT EXISTS sort_order     INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_active      BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE payment
  ADD COLUMN IF NOT EXISTS receipt_series_id BIGINT REFERENCES number_series(id),
  ADD COLUMN IF NOT EXISTS payment_mode_id   BIGINT REFERENCES lookup_value(id),   -- list 'payment_mode'
  ADD COLUMN IF NOT EXISTS bank_account_id   BIGINT REFERENCES bank_account(id),
  ADD COLUMN IF NOT EXISTS instrument_no     TEXT,      -- cheque / DD / UTR
  ADD COLUMN IF NOT EXISTS instrument_date   DATE,
  ADD COLUMN IF NOT EXISTS facility          TEXT,
  ADD COLUMN IF NOT EXISTS is_cancelled      BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cancel_reason     TEXT,
  ADD COLUMN IF NOT EXISTS print_count       INT NOT NULL DEFAULT 0;

CREATE TABLE installment_template (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  academic_year_id BIGINT NOT NULL REFERENCES academic_year(id),
  name             TEXT NOT NULL,
  facility         TEXT NOT NULL DEFAULT 'academic' CHECK (facility IN ('academic','transport','hostel','other')),
  is_headwise      BOOLEAN NOT NULL DEFAULT false,
  is_active        BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE installment_template_line (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  template_id BIGINT NOT NULL REFERENCES installment_template(id) ON DELETE CASCADE,
  seq         SMALLINT NOT NULL,
  due_date    DATE NOT NULL,
  amount      NUMERIC(12,2),
  percent     NUMERIC(6,3),
  fee_head_id BIGINT REFERENCES fee_head(id),       -- for head-wise instalments
  CHECK (amount IS NOT NULL OR percent IS NOT NULL)
);
CREATE TABLE student_installment (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  student_id     BIGINT NOT NULL REFERENCES student(id),
  invoice_id     BIGINT REFERENCES fee_invoice(id),
  template_id    BIGINT REFERENCES installment_template(id),
  facility       TEXT NOT NULL DEFAULT 'academic',
  seq            SMALLINT NOT NULL,
  fee_head_id    BIGINT REFERENCES fee_head(id),
  due_date       DATE NOT NULL,
  amount         NUMERIC(12,2) NOT NULL,
  paid_amount    NUMERIC(12,2) NOT NULL DEFAULT 0,
  status         TEXT NOT NULL DEFAULT 'due' CHECK (status IN ('due','partly_paid','paid','waived')),
  last_reminded_at TIMESTAMPTZ
);
CREATE TABLE fine_rule (                             -- instalment rules and date-range fines
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  fine_head_id   BIGINT NOT NULL REFERENCES fee_head(id),
  template_id    BIGINT REFERENCES installment_template(id),
  kind           TEXT NOT NULL CHECK (kind IN ('flat','per_day','slab','date_range')),
  config         JSONB NOT NULL,                    -- grace days, slabs, from/to dates, cap
  is_active      BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE student_fine (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  student_id     BIGINT NOT NULL REFERENCES student(id),
  fine_head_id   BIGINT NOT NULL REFERENCES fee_head(id),
  amount         NUMERIC(12,2) NOT NULL,
  from_date      DATE,
  to_date        DATE,
  reason         TEXT,
  invoice_line_id BIGINT REFERENCES fee_invoice_line(id),
  waived         BOOLEAN NOT NULL DEFAULT false
);
CREATE TABLE scholarship_award (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  student_id       BIGINT NOT NULL REFERENCES student(id),
  scholarship_head_id BIGINT NOT NULL REFERENCES fee_head(id),
  academic_year_id BIGINT NOT NULL REFERENCES academic_year(id),
  sanctioned_amount NUMERIC(12,2) NOT NULL,
  received_amount  NUMERIC(12,2) NOT NULL DEFAULT 0,
  reference        TEXT,
  status           TEXT NOT NULL DEFAULT 'applied' CHECK (status IN ('applied','sanctioned','received','rejected'))
);
CREATE TABLE challan (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  series_id      BIGINT REFERENCES number_series(id),
  challan_no     TEXT NOT NULL,
  student_id     BIGINT NOT NULL REFERENCES student(id),
  bank_account_id BIGINT REFERENCES bank_account(id),
  amount         NUMERIC(12,2) NOT NULL,
  lines          JSONB NOT NULL,                    -- heads and instalments covered
  status         TEXT NOT NULL DEFAULT 'generated' CHECK (status IN ('generated','paid','verified','cancelled')),
  bank_txn_ref   TEXT,
  paid_on        DATE,
  payment_id     BIGINT REFERENCES payment(id),
  verified_by    BIGINT REFERENCES app_user(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institution_id, challan_no)
);
CREATE TABLE general_receipt (                       -- non-student-fee receipts (student, employee, other)
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  series_id      BIGINT REFERENCES number_series(id),
  receipt_no     TEXT NOT NULL,
  payer_kind     TEXT NOT NULL CHECK (payer_kind IN ('student','employee','other')),
  payer_person_id BIGINT REFERENCES person(id),
  payer_name     TEXT NOT NULL,
  purpose_id     BIGINT REFERENCES lookup_value(id),     -- list 'receipt_purpose'
  amount         NUMERIC(12,2) NOT NULL,
  payment_mode_id BIGINT REFERENCES lookup_value(id),
  received_on    DATE NOT NULL,
  remarks        TEXT,
  collected_by   BIGINT REFERENCES app_user(id),
  UNIQUE (institution_id, receipt_no)
);
CREATE TABLE opening_balance (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  student_id       BIGINT NOT NULL REFERENCES student(id),
  academic_year_id BIGINT NOT NULL REFERENCES academic_year(id),
  kind             TEXT NOT NULL CHECK (kind IN ('due','excess')),
  amount           NUMERIC(12,2) NOT NULL,
  import_job_id    BIGINT REFERENCES import_job(id),
  UNIQUE (student_id, academic_year_id, kind)
);
CREATE TABLE payment_request (                       -- student-submitted NEFT/RTGS/DD/cheque proof for verification
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  student_id     BIGINT NOT NULL REFERENCES student(id),
  installment_id BIGINT REFERENCES student_installment(id),
  amount         NUMERIC(12,2) NOT NULL,
  mode           TEXT NOT NULL CHECK (mode IN ('neft','rtgs','dd','cheque','upi_offline')),
  reference_no   TEXT NOT NULL,
  paid_on        DATE NOT NULL,
  file_id        BIGINT REFERENCES stored_file(id),
  status         TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','verified','rejected')),
  payment_id     BIGINT REFERENCES payment(id),
  verified_by    BIGINT REFERENCES app_user(id),
  verified_at    TIMESTAMPTZ
);
CREATE TABLE student_wallet_entry (                  -- excess amount ledger (refunds, carry-forward, consumed excess)
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  student_id     BIGINT NOT NULL REFERENCES student(id),
  amount         NUMERIC(12,2) NOT NULL,            -- + excess received, - consumed or refunded
  source         TEXT NOT NULL CHECK (source IN ('excess_payment','opening_excess','consumed','refund','adjustment')),
  payment_id     BIGINT REFERENCES payment(id),
  remarks        TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE optional_fee_offer (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  academic_year_id BIGINT NOT NULL REFERENCES academic_year(id),
  fee_head_id      BIGINT NOT NULL REFERENCES fee_head(id),
  program_ids      BIGINT[],
  amount           NUMERIC(12,2) NOT NULL,
  opens_on         DATE,
  closes_on        DATE
);

-- ---------- Accounting ----------
ALTER TABLE vendor
  ADD COLUMN IF NOT EXISTS vendor_type_id BIGINT REFERENCES lookup_value(id),
  ADD COLUMN IF NOT EXISTS email CITEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS pan TEXT,
  ADD COLUMN IF NOT EXISTS is_supplier BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS is_manufacturer BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
CREATE UNIQUE INDEX vendor_email_unique ON vendor (institution_id, email) WHERE email IS NOT NULL;
ALTER TABLE purchase_order
  ADD COLUMN IF NOT EXISTS series_id BIGINT REFERENCES number_series(id),
  ADD COLUMN IF NOT EXISTS template_id BIGINT REFERENCES document_template(id),
  ADD COLUMN IF NOT EXISTS payment_terms JSONB;     -- instalment payment terms

CREATE TABLE expense (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  department_id  BIGINT REFERENCES department(id),
  title          TEXT NOT NULL,
  estimated_amount NUMERIC(14,2),
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','approved','closed','inactive')),
  created_by     BIGINT REFERENCES app_user(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE expense_bill (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  expense_id     BIGINT NOT NULL REFERENCES expense(id) ON DELETE CASCADE,
  bill_category_id BIGINT REFERENCES lookup_value(id),   -- list 'bill_category'
  payee_name     TEXT NOT NULL,
  payee_vendor_id BIGINT REFERENCES vendor(id),
  bill_no        TEXT,
  bill_date      DATE NOT NULL,
  amount         NUMERIC(14,2) NOT NULL,
  file_id        BIGINT REFERENCES stored_file(id),
  journal_entry_id BIGINT REFERENCES journal_entry(id)
);
CREATE TABLE cashbook_entry (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  direction      TEXT NOT NULL CHECK (direction IN ('in','out')),
  entry_date     DATE NOT NULL,
  department_id  BIGINT REFERENCES department(id),
  category_id    BIGINT REFERENCES lookup_value(id),     -- list 'cash_out_category'
  series_id      BIGINT REFERENCES number_series(id),
  receipt_no     TEXT,
  party          TEXT,
  amount         NUMERIC(14,2) NOT NULL,
  remarks        TEXT,
  file_id        BIGINT REFERENCES stored_file(id),
  is_active      BOOLEAN NOT NULL DEFAULT true,
  inactivated_reason TEXT,
  created_by     BIGINT REFERENCES app_user(id)
);

-- ---------- Inventory ----------
CREATE TABLE store (                                 -- central store, mini store, department store
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  kind           TEXT NOT NULL CHECK (kind IN ('central','mini','department')),
  department_ids BIGINT[],
  keeper_employee_id BIGINT REFERENCES employee(id),
  is_active      BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (institution_id, name)
);
CREATE TABLE item_category (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  parent_id      BIGINT REFERENCES item_category(id),
  name           TEXT NOT NULL
);
ALTER TABLE item
  ADD COLUMN IF NOT EXISTS category_id     BIGINT REFERENCES item_category(id),
  ADD COLUMN IF NOT EXISTS manufacturer_id BIGINT REFERENCES vendor(id),
  ADD COLUMN IF NOT EXISTS is_consumable   BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS catalogue_code  TEXT,
  ADD COLUMN IF NOT EXISTS specs           JSONB,
  ADD COLUMN IF NOT EXISTS is_active       BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE location ADD COLUMN IF NOT EXISTS store_id BIGINT REFERENCES store(id);
ALTER TABLE stock_movement
  ADD COLUMN IF NOT EXISTS store_id BIGINT REFERENCES store(id),
  ADD COLUMN IF NOT EXISTS remarks TEXT;
CREATE TABLE store_stock (                           -- current stock per store and location (decimal quantities)
  store_id       BIGINT NOT NULL REFERENCES store(id),
  item_id        BIGINT NOT NULL REFERENCES item(id),
  location_id    BIGINT REFERENCES location(id),
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  quantity       NUMERIC(14,3) NOT NULL DEFAULT 0,
  min_level      NUMERIC(14,3),
  is_active      BOOLEAN NOT NULL DEFAULT true,
  UNIQUE NULLS NOT DISTINCT (store_id, item_id, location_id)
);
CREATE TABLE indent_line (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  indent_id      BIGINT NOT NULL REFERENCES indent(id) ON DELETE CASCADE,
  item_id        BIGINT REFERENCES item(id),
  new_item_name  TEXT,                              -- out-of-stock / new asset request
  qty_requested  NUMERIC(14,3) NOT NULL,
  qty_approved   NUMERIC(14,3),
  qty_issued     NUMERIC(14,3) NOT NULL DEFAULT 0,
  qty_received   NUMERIC(14,3) NOT NULL DEFAULT 0,
  purchase_request_id BIGINT REFERENCES purchase_request(id)
);
CREATE TABLE asset_issue (                           -- issue / return against an indent, with issued asset slip
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  indent_line_id BIGINT REFERENCES indent_line(id),
  store_id       BIGINT NOT NULL REFERENCES store(id),
  item_id        BIGINT NOT NULL REFERENCES item(id),
  asset_id       BIGINT REFERENCES asset(id),
  qty            NUMERIC(14,3) NOT NULL,
  issued_to_user_id BIGINT REFERENCES app_user(id),
  issued_to_department_id BIGINT REFERENCES department(id),
  slip_no        TEXT,
  issued_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  returned_qty   NUMERIC(14,3) NOT NULL DEFAULT 0,
  returned_at    TIMESTAMPTZ
);
CREATE TABLE daily_consumption (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  store_id       BIGINT REFERENCES store(id),
  department_id  BIGINT REFERENCES department(id),
  item_id        BIGINT NOT NULL REFERENCES item(id),
  qty            NUMERIC(14,3) NOT NULL,
  consumed_on    DATE NOT NULL,
  remarks        TEXT,
  status         TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','approved','declined')),
  entered_by     BIGINT REFERENCES app_user(id),
  approved_by    BIGINT REFERENCES app_user(id)
);
CREATE TABLE breakage_report (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  reported_on    DATE NOT NULL,
  reported_by    BIGINT REFERENCES app_user(id),
  reason         TEXT,
  responsible_person_id BIGINT REFERENCES person(id),
  recovery_amount NUMERIC(12,2)
);
CREATE TABLE breakage_line (
  breakage_id BIGINT NOT NULL REFERENCES breakage_report(id) ON DELETE CASCADE,
  item_id     BIGINT NOT NULL REFERENCES item(id),
  asset_id    BIGINT REFERENCES asset(id),
  qty         NUMERIC(14,3) NOT NULL,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  PRIMARY KEY (breakage_id, item_id)
);
ALTER TABLE asset_maintenance
  ADD COLUMN IF NOT EXISTS requested_by BIGINT REFERENCES app_user(id),
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'done',     -- requested, scheduled, in_progress, done
  ADD COLUMN IF NOT EXISTS vendor_id BIGINT REFERENCES vendor(id);
CREATE TABLE job_card (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  asset_id       BIGINT REFERENCES asset(id),
  location_id    BIGINT REFERENCES location(id),
  issue          TEXT NOT NULL,
  assigned_to    BIGINT REFERENCES person(id),
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','done','cancelled')),
  cost           NUMERIC(12,2),
  raised_by      BIGINT REFERENCES app_user(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at      TIMESTAMPTZ
);
CREATE TABLE general_purchase (                      -- direct purchase without PR / PO
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  store_id       BIGINT REFERENCES store(id),
  vendor_id      BIGINT REFERENCES vendor(id),
  bill_no        TEXT,
  bill_date      DATE NOT NULL,
  lines          JSONB NOT NULL,                    -- item, qty, rate, tax
  total          NUMERIC(14,2) NOT NULL,
  file_id        BIGINT REFERENCES stored_file(id)
);

-- ---------- Library ----------
CREATE TABLE library_category (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  parent_id      BIGINT REFERENCES library_category(id),
  name           TEXT NOT NULL,
  code           TEXT
);
CREATE TABLE library_location (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  parent_id      BIGINT REFERENCES library_location(id),  -- section > rack > shelf
  name           TEXT NOT NULL
);
CREATE TABLE publisher (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  place          TEXT,
  contact        JSONB,
  UNIQUE (institution_id, name)
);
CREATE TABLE library_donor (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  contact        JSONB,
  remarks        TEXT
);
CREATE TABLE library_invoice (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  vendor_id      BIGINT REFERENCES vendor(id),
  invoice_no     TEXT NOT NULL,
  invoice_date   DATE NOT NULL,
  amount         NUMERIC(14,2) NOT NULL,
  file_id        BIGINT REFERENCES stored_file(id)
);
ALTER TABLE library_title
  ADD COLUMN IF NOT EXISTS resource_type TEXT NOT NULL DEFAULT 'book',  -- book, thesis, CD, report, bound volume ...
  ADD COLUMN IF NOT EXISTS category_id   BIGINT REFERENCES library_category(id),
  ADD COLUMN IF NOT EXISTS publisher_id  BIGINT REFERENCES publisher(id);
ALTER TABLE library_copy
  ADD COLUMN IF NOT EXISTS accession_series_id BIGINT REFERENCES number_series(id),
  ADD COLUMN IF NOT EXISTS call_no      TEXT,
  ADD COLUMN IF NOT EXISTS location_id  BIGINT REFERENCES library_location(id),
  ADD COLUMN IF NOT EXISTS status_id    BIGINT REFERENCES lookup_value(id),   -- list 'library_resource_status'
  ADD COLUMN IF NOT EXISTS donor_id     BIGINT REFERENCES library_donor(id),
  ADD COLUMN IF NOT EXISTS invoice_id   BIGINT REFERENCES library_invoice(id),
  ADD COLUMN IF NOT EXISTS rfid_tag     TEXT;
CREATE TABLE library_policy (                        -- student / teaching / non-teaching policies
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  member_kind    TEXT NOT NULL CHECK (member_kind IN ('student','teaching','non_teaching','external')),
  category_id    BIGINT REFERENCES library_category(id),
  max_items      SMALLINT NOT NULL,
  loan_days      SMALLINT NOT NULL,
  max_renewals   SMALLINT NOT NULL DEFAULT 0,
  fine_per_day   NUMERIC(8,2) NOT NULL DEFAULT 0,
  can_reserve    BOOLEAN NOT NULL DEFAULT true,
  general_rules  TEXT
);
CREATE TABLE library_closed_day (                    -- holidays and week-offs used in student fine calculation
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  kind           TEXT NOT NULL CHECK (kind IN ('holiday','week_off')),
  title          TEXT NOT NULL,
  on_date        DATE,
  weekday        SMALLINT CHECK (weekday BETWEEN 0 AND 6)
);
CREATE TABLE periodical (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  title          TEXT NOT NULL,
  category_id    BIGINT REFERENCES lookup_value(id),     -- list 'periodical_category'
  kind           TEXT NOT NULL DEFAULT 'journal' CHECK (kind IN ('journal','magazine','newspaper')),
  frequency      TEXT,
  issn           TEXT,
  publisher_id   BIGINT REFERENCES publisher(id),
  vendor_id      BIGINT REFERENCES vendor(id),
  copies         SMALLINT NOT NULL DEFAULT 1,
  subscribed_from DATE,
  subscribed_to  DATE,
  is_active      BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE periodical_issue (                      -- daily log of issues received
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  periodical_id  BIGINT NOT NULL REFERENCES periodical(id) ON DELETE CASCADE,
  issue_date     DATE NOT NULL,
  volume         TEXT,
  number         TEXT,
  received_on    DATE,
  copies_received SMALLINT NOT NULL DEFAULT 1
);
CREATE TABLE library_reservation (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  title_id       BIGINT NOT NULL REFERENCES library_title(id),
  member_id      BIGINT NOT NULL REFERENCES library_member(id),
  status         TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','available','issued','cancelled','expired')),
  notified_at    TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE e_resource (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  title          TEXT NOT NULL,
  kind           TEXT NOT NULL CHECK (kind IN ('ebook','ejournal','database','video','audio','link','document')),
  url            TEXT,
  file_id        BIGINT REFERENCES stored_file(id),
  category_id    BIGINT REFERENCES library_category(id),
  syllabus_unit_ids BIGINT[],
  access_note    TEXT,
  is_active      BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE library_visit (                         -- library entry register / visit count
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  section        TEXT,
  person_id      BIGINT REFERENCES person(id),
  visitor_name   TEXT,
  purpose        TEXT,
  in_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  out_at         TIMESTAMPTZ
);
CREATE TABLE library_stock_check (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  title          TEXT NOT NULL,
  scope          JSONB,                              -- categories / locations covered
  started_at     TIMESTAMPTZ,
  completed_at   TIMESTAMPTZ,
  status         TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','completed'))
);
CREATE TABLE library_stock_check_item (
  check_id   BIGINT NOT NULL REFERENCES library_stock_check(id) ON DELETE CASCADE,
  copy_id    BIGINT NOT NULL REFERENCES library_copy(id),
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  result     TEXT NOT NULL CHECK (result IN ('scanned','issued','missing')),
  method     TEXT NOT NULL DEFAULT 'barcode' CHECK (method IN ('barcode','manual','rfid','app')),
  scanned_at TIMESTAMPTZ,
  PRIMARY KEY (check_id, copy_id)
);
CREATE TABLE library_requisition (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  requested_by   BIGINT NOT NULL REFERENCES app_user(id),
  title          TEXT NOT NULL,
  author         TEXT,
  publisher      TEXT,
  copies         SMALLINT NOT NULL DEFAULT 1,
  reason         TEXT,
  status         TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','declined','ordered','received')),
  purchase_request_id BIGINT REFERENCES purchase_request(id)
);
CREATE TABLE library_no_due (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  member_id      BIGINT NOT NULL REFERENCES library_member(id),
  issued_on      DATE NOT NULL DEFAULT current_date,
  serial_no      TEXT,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  file_id        BIGINT REFERENCES stored_file(id)
);
ALTER TABLE library_member
  ADD COLUMN IF NOT EXISTS valid_until DATE,
  ADD COLUMN IF NOT EXISTS renewed_at  TIMESTAMPTZ;

-- ---------- Leave Management ----------
ALTER TABLE holiday
  ADD COLUMN IF NOT EXISTS role_ids         BIGINT[],
  ADD COLUMN IF NOT EXISTS employee_ids     BIGINT[],      -- faculty-specific holidays
  ADD COLUMN IF NOT EXISTS is_working_holiday BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_optional      BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE leave_type
  ADD COLUMN IF NOT EXISTS priority_order   SMALLINT,
  ADD COLUMN IF NOT EXISTS appointment_type_ids BIGINT[],
  ADD COLUMN IF NOT EXISTS encashable       BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS needs_responsible_person BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS config           JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS is_active        BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE leave_request
  ADD COLUMN IF NOT EXISTS responsible_employee_id BIGINT REFERENCES employee(id),
  ADD COLUMN IF NOT EXISTS responsible_status      TEXT,    -- pending, accepted, declined
  ADD COLUMN IF NOT EXISTS file_id                 BIGINT REFERENCES stored_file(id),
  ADD COLUMN IF NOT EXISTS cancelled_at            TIMESTAMPTZ;

CREATE TABLE leave_year (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  label          TEXT NOT NULL,
  starts_on      DATE NOT NULL,
  ends_on        DATE NOT NULL,
  is_current     BOOLEAN NOT NULL DEFAULT false
);
CREATE TABLE leave_balance_entry (                   -- the leave ledger: credits, accruals, carry-forward, availed, encashed
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  employee_id    BIGINT NOT NULL REFERENCES employee(id),
  leave_type_id  BIGINT NOT NULL REFERENCES leave_type(id),
  leave_year_id  BIGINT NOT NULL REFERENCES leave_year(id),
  days           NUMERIC(6,2) NOT NULL,             -- + credit, - debit
  source         TEXT NOT NULL CHECK (source IN ('policy_credit','accrual','carry_forward','manual_credit','availed',
                   'lwp_deduction','encashed','comp_off','lapse','reversal')),
  leave_request_id BIGINT REFERENCES leave_request(id),
  remarks        TEXT,
  created_by     BIGINT REFERENCES app_user(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON leave_balance_entry (employee_id, leave_type_id, leave_year_id);

CREATE TABLE regularization_type (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,                     -- missed punch, on duty, official tour, work from home
  config         JSONB NOT NULL DEFAULT '{}',       -- monthly limit, needs attachment
  is_active      BOOLEAN NOT NULL DEFAULT true
);
ALTER TABLE attendance_regularisation
  ADD COLUMN IF NOT EXISTS regularization_type_id BIGINT REFERENCES regularization_type(id),
  ADD COLUMN IF NOT EXISTS file_id BIGINT REFERENCES stored_file(id),
  ADD COLUMN IF NOT EXISTS entered_by_admin BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE attendance_policy (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  shift_start    TIME NOT NULL,
  shift_end      TIME NOT NULL,
  is_night_shift BOOLEAN NOT NULL DEFAULT false,
  is_rotational  BOOLEAN NOT NULL DEFAULT false,
  rules          JSONB NOT NULL,                    -- grace, late/early counts, half-day on one missed punch,
                                                    -- sandwich leave, paid-leave priority, auto LWP, comp-off hours
  is_active      BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE employee_attendance_policy (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  employee_id    BIGINT NOT NULL REFERENCES employee(id),
  policy_id      BIGINT NOT NULL REFERENCES attendance_policy(id),
  from_date      DATE NOT NULL,
  to_date        DATE
);
CREATE TABLE temporary_timing (                      -- approved temporary college timings
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  from_date      DATE NOT NULL,
  to_date        DATE NOT NULL,
  shift_start    TIME NOT NULL,
  shift_end      TIME NOT NULL,
  reason         TEXT
);
CREATE TABLE extra_work_request (                    -- "My extra work": compensatory leave
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  employee_id    BIGINT NOT NULL REFERENCES employee(id),
  work_date      DATE NOT NULL,
  hours          NUMERIC(4,1),
  reason         TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  biometric_verified BOOLEAN,
  credited_days  NUMERIC(4,2),
  decided_by     BIGINT REFERENCES app_user(id)
);
CREATE TABLE leave_encashment (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  employee_id    BIGINT NOT NULL REFERENCES employee(id),
  leave_type_id  BIGINT NOT NULL REFERENCES leave_type(id),
  days           NUMERIC(6,2) NOT NULL,
  amount         NUMERIC(12,2),
  status         TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','paid','rejected')),
  payrun_id      BIGINT REFERENCES payrun(id)
);
CREATE TABLE payroll_lock (                          -- lock attendance and leave data for a payroll period
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  from_date      DATE NOT NULL,
  to_date        DATE NOT NULL,
  locked_by      BIGINT REFERENCES app_user(id),
  locked_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Payroll ----------
ALTER TABLE salary_component
  ADD COLUMN IF NOT EXISTS calc_type    TEXT NOT NULL DEFAULT 'fixed',     -- fixed, percent_of, formula, slab
  ADD COLUMN IF NOT EXISTS percent      NUMERIC(7,4),
  ADD COLUMN IF NOT EXISTS gross_range  NUMRANGE,                         -- e.g. ESIC applies only within a gross range
  ADD COLUMN IF NOT EXISTS is_taxable   BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS show_on_payslip BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS is_active    BOOLEAN NOT NULL DEFAULT true;
CREATE TABLE employee_pay_profile (
  employee_id    BIGINT PRIMARY KEY REFERENCES employee(id),
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  pay_mode       TEXT NOT NULL DEFAULT 'bank' CHECK (pay_mode IN ('bank','cheque','cash')),
  bank_name      TEXT,
  account_no     TEXT,
  ifsc           TEXT,
  pan            TEXT,
  uan            TEXT,
  esic_no        TEXT,
  is_active      BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE salary_revision (                       -- CTC changes that need approval
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  employee_id    BIGINT NOT NULL REFERENCES employee(id),
  effective_from DATE NOT NULL,
  old_ctc        NUMERIC(14,2),
  new_ctc        NUMERIC(14,2) NOT NULL,
  breakup        JSONB NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  decided_by     BIGINT REFERENCES app_user(id)
);
CREATE TABLE payrun_employee (
  payrun_id      BIGINT NOT NULL REFERENCES payrun(id) ON DELETE CASCADE,
  employee_id    BIGINT NOT NULL REFERENCES employee(id),
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  included       BOOLEAN NOT NULL DEFAULT true,     -- skip / re-consider
  working_days   NUMERIC(5,2),
  extra_days     NUMERIC(5,2) NOT NULL DEFAULT 0,
  lop_days       NUMERIC(5,2) NOT NULL DEFAULT 0,
  gross          NUMERIC(14,2),
  deductions     NUMERIC(14,2),
  net            NUMERIC(14,2),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','paid','partially_paid','on_hold')),
  PRIMARY KEY (payrun_id, employee_id)
);
CREATE TABLE salary_payment (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  payrun_id      BIGINT NOT NULL REFERENCES payrun(id),
  employee_id    BIGINT NOT NULL REFERENCES employee(id),
  amount         NUMERIC(14,2) NOT NULL,
  paid_on        DATE NOT NULL,
  mode           TEXT NOT NULL,
  reference      TEXT
);
CREATE TABLE employee_document_request (             -- Form 16 / TDS and other digital documents
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  employee_id    BIGINT NOT NULL REFERENCES employee(id),
  doc_type       TEXT NOT NULL,                     -- form16, salary_certificate, experience_letter ...
  financial_year TEXT,
  status         TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','uploaded','rejected')),
  file_id        BIGINT REFERENCES stored_file(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Hostel ----------
CREATE TABLE hostel_room_type (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  capacity       SMALLINT NOT NULL,
  annual_fee     NUMERIC(12,2),
  fee_head_id    BIGINT REFERENCES fee_head(id)
);
ALTER TABLE hostel
  ADD COLUMN IF NOT EXISTS building_id BIGINT REFERENCES campus_building(id),
  ADD COLUMN IF NOT EXISTS disclaimer TEXT,
  ADD COLUMN IF NOT EXISTS linked_institution_ids BIGINT[];
ALTER TABLE hostel_room
  ADD COLUMN IF NOT EXISTS room_type_id BIGINT REFERENCES hostel_room_type(id),
  ADD COLUMN IF NOT EXISTS floor_no SMALLINT,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
CREATE TABLE hostel_room_amenity (
  room_id    BIGINT NOT NULL REFERENCES hostel_room(id) ON DELETE CASCADE,
  amenity_id BIGINT NOT NULL REFERENCES lookup_value(id),   -- list 'room_amenity'
  qty        SMALLINT NOT NULL DEFAULT 1,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  PRIMARY KEY (room_id, amenity_id)
);
CREATE TABLE hostel_bed (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  room_id        BIGINT NOT NULL REFERENCES hostel_room(id) ON DELETE CASCADE,
  series_id      BIGINT REFERENCES number_series(id),
  bed_no         TEXT NOT NULL,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (room_id, bed_no)
);
ALTER TABLE hostel_allocation ADD COLUMN IF NOT EXISTS bed_id BIGINT REFERENCES hostel_bed(id);
CREATE TABLE hostel_room_request (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  student_id     BIGINT NOT NULL REFERENCES student(id),
  hostel_id      BIGINT REFERENCES hostel(id),
  room_type_id   BIGINT REFERENCES hostel_room_type(id),
  from_date      DATE NOT NULL,
  to_date        DATE,
  remarks        TEXT,
  status         TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','allocated','declined','cancelled')),
  allocation_id  BIGINT REFERENCES hostel_allocation(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE hostel_team_member (
  hostel_id   BIGINT NOT NULL REFERENCES hostel(id) ON DELETE CASCADE,
  employee_id BIGINT NOT NULL REFERENCES employee(id),
  role        TEXT NOT NULL CHECK (role IN ('chief_warden','warden','assistant_warden','mess_manager','security','staff')),
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  PRIMARY KEY (hostel_id, employee_id)
);
CREATE TABLE mess_fee_assignment (                   -- month-wise mess fees
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  student_id     BIGINT NOT NULL REFERENCES student(id),
  month          DATE NOT NULL,
  amount         NUMERIC(12,2) NOT NULL,
  invoice_line_id BIGINT REFERENCES fee_invoice_line(id),
  UNIQUE (student_id, month)
);
CREATE TABLE hostel_ticket (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  hostel_id      BIGINT NOT NULL REFERENCES hostel(id),
  student_id     BIGINT NOT NULL REFERENCES student(id),
  ticket_type_id BIGINT REFERENCES lookup_value(id),     -- list 'hostel_ticket_type'
  description    TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved','declined')),
  assigned_to    BIGINT REFERENCES employee(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at    TIMESTAMPTZ
);
CREATE TABLE hostel_attendance (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  hostel_id      BIGINT NOT NULL REFERENCES hostel(id),
  student_id     BIGINT NOT NULL REFERENCES student(id),
  on_date        DATE NOT NULL,
  status         TEXT NOT NULL CHECK (status IN ('present','absent','on_leave','on_gate_pass')),
  source         TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','biometric')),
  parent_notified_at TIMESTAMPTZ,
  UNIQUE (student_id, on_date)
);
CREATE TABLE sick_record (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  student_id     BIGINT NOT NULL REFERENCES student(id),
  reported_on    DATE NOT NULL,
  symptoms       TEXT,
  treatment      TEXT,
  referred_to    TEXT,
  recovered_on   DATE,
  recorded_by    BIGINT REFERENCES app_user(id)
);
ALTER TABLE gate_pass
  ADD COLUMN IF NOT EXISTS reason_id BIGINT REFERENCES lookup_value(id),
  ADD COLUMN IF NOT EXISTS parent_notified_out_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS parent_notified_in_at TIMESTAMPTZ;
ALTER TABLE visitor_entry ADD COLUMN IF NOT EXISTS purpose_id BIGINT REFERENCES lookup_value(id);

-- ---------- Transport ----------
CREATE TABLE vehicle_document (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  vehicle_id     BIGINT NOT NULL REFERENCES vehicle(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL,                     -- RC, insurance, fitness, PUC, permit
  number         TEXT,
  valid_till     DATE,
  file_id        BIGINT REFERENCES stored_file(id)
);
ALTER TABLE driver
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'driver',   -- driver / assistant
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
CREATE TABLE transport_schedule (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  route_id       BIGINT NOT NULL REFERENCES route(id),
  vehicle_id     BIGINT REFERENCES vehicle(id),
  vehicle_type   TEXT,
  driver_id      BIGINT REFERENCES driver(id),
  assistant_id   BIGINT REFERENCES driver(id),
  direction      TEXT NOT NULL CHECK (direction IN ('pickup','drop','both')),
  days           SMALLINT[] NOT NULL DEFAULT '{1,2,3,4,5,6}',
  departs_at     TIME NOT NULL,
  from_date      DATE NOT NULL,
  to_date        DATE,
  seats          SMALLINT
);
CREATE TABLE schedule_passenger (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  schedule_id    BIGINT NOT NULL REFERENCES transport_schedule(id) ON DELETE CASCADE,
  person_id      BIGINT REFERENCES person(id),
  external_name  TEXT,                              -- external passenger (e.g. patient transport)
  external_notes TEXT,
  stop_id        BIGINT REFERENCES route_stop(id),
  occupancy_from DATE NOT NULL,
  occupancy_to   DATE,
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive'))
);
ALTER TABLE transport_pass
  ADD COLUMN IF NOT EXISTS status       TEXT NOT NULL DEFAULT 'issued',   -- requested, approved, issued, rejected, expired
  ADD COLUMN IF NOT EXISTS from_stop_id BIGINT REFERENCES route_stop(id),
  ADD COLUMN IF NOT EXISTS template_id  BIGINT REFERENCES document_template(id),
  ADD COLUMN IF NOT EXISTS expiry_notified_at TIMESTAMPTZ;
CREATE TABLE trip (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  schedule_id    BIGINT NOT NULL REFERENCES transport_schedule(id),
  trip_date      DATE NOT NULL,
  status         TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','running','completed','cancelled')),
  started_at     TIMESTAMPTZ,
  completed_at   TIMESTAMPTZ,
  odometer_start INT,
  odometer_end   INT,
  cancel_reason  TEXT,
  UNIQUE (schedule_id, trip_date)
);
CREATE TABLE trip_boarding (
  trip_id        BIGINT NOT NULL REFERENCES trip(id) ON DELETE CASCADE,
  passenger_id   BIGINT NOT NULL REFERENCES schedule_passenger(id),
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  boarded_at     TIMESTAMPTZ,
  method         TEXT CHECK (method IN ('qr','biometric','manual')),
  PRIMARY KEY (trip_id, passenger_id)
);
CREATE TABLE vehicle_expense (                       -- maintenance, fuel and other expenses with approval
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  vehicle_id     BIGINT NOT NULL REFERENCES vehicle(id),
  expense_type_id BIGINT REFERENCES lookup_value(id),    -- list 'vehicle_expense_type'
  spent_on       DATE NOT NULL,
  amount         NUMERIC(12,2) NOT NULL,
  odometer       INT,
  fuel_litres    NUMERIC(8,2),
  description    TEXT,
  file_ids       BIGINT[],
  status         TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','approved','rejected')),
  entered_by     BIGINT REFERENCES app_user(id)
);
-- =====================================================================
-- 04d. ENGAGEMENT, GOVERNANCE, COMMUNICATION, ADMISSION CRM
-- Docs modules: Committee and Meetings, Certificate, Inward-Outward, Website Integration,
-- ID Card, Help Desk, Events, Online Grievance, Leaderboard, Notice Board, SMS Panel,
-- General Queries, Admission CRM.
-- =====================================================================

-- ---------- Committee and Meetings ----------
ALTER TABLE committee
  ADD COLUMN IF NOT EXISTS committee_type_id BIGINT REFERENCES lookup_value(id),   -- statutory, non-statutory ...
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE meeting
  ADD COLUMN IF NOT EXISTS meeting_kind TEXT,                     -- table conference, online, hybrid
  ADD COLUMN IF NOT EXISTS rescheduled_from TIMESTAMPTZ;
CREATE TABLE meeting_agenda_item (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  meeting_id BIGINT NOT NULL REFERENCES meeting(id) ON DELETE CASCADE,
  seq        SMALLINT NOT NULL,
  title      TEXT NOT NULL,
  notes      TEXT
);
CREATE TABLE meeting_minutes (                       -- MOM
  meeting_id  BIGINT PRIMARY KEY REFERENCES meeting(id) ON DELETE CASCADE,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  body        TEXT,
  file_id     BIGINT REFERENCES stored_file(id),
  uploaded_by BIGINT REFERENCES app_user(id),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE meeting_action_item (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  meeting_id  BIGINT NOT NULL REFERENCES meeting(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  owner_person_id BIGINT REFERENCES person(id),
  due_on      DATE,
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','dropped'))
);
ALTER TABLE meeting_attendance
  ADD COLUMN IF NOT EXISTS availability TEXT;                     -- confirmed, declined, tentative

-- ---------- Certificate ----------
CREATE TABLE certificate_external_member (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  organisation   TEXT,
  designation    TEXT,
  email          CITEXT,
  phone          TEXT
);
ALTER TABLE certificate_template
  ADD COLUMN IF NOT EXISTS series_id BIGINT REFERENCES number_series(id),
  ADD COLUMN IF NOT EXISTS audience TEXT[] DEFAULT '{student}',      -- student, employee, external
  ADD COLUMN IF NOT EXISTS fee_amount NUMERIC(12,2),                -- paid certificates
  ADD COLUMN IF NOT EXISTS requirements JSONB,                      -- fields the requester fills
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE certificate_request
  ADD COLUMN IF NOT EXISTS employee_id BIGINT REFERENCES employee(id),
  ADD COLUMN IF NOT EXISTS external_member_id BIGINT REFERENCES certificate_external_member(id),
  ADD COLUMN IF NOT EXISTS gateway_order_id BIGINT REFERENCES gateway_order(id),
  ADD COLUMN IF NOT EXISTS verify_code TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS direct_issue BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE certificate_request ALTER COLUMN student_id DROP NOT NULL;

-- ---------- Inward-Outward ----------
CREATE TABLE letter_source (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  UNIQUE (institution_id, name)
);
ALTER TABLE correspondence
  ADD COLUMN IF NOT EXISTS series_id BIGINT REFERENCES number_series(id),
  ADD COLUMN IF NOT EXISTS source_id BIGINT REFERENCES letter_source(id),
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'received',   -- received, transferred, accepted, rejected, sent
  ADD COLUMN IF NOT EXISTS dispatch_mode TEXT;
CREATE TABLE correspondence_transfer (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id    BIGINT NOT NULL REFERENCES institution(id),
  correspondence_id BIGINT NOT NULL REFERENCES correspondence(id) ON DELETE CASCADE,
  to_department_id  BIGINT REFERENCES department(id),
  to_employee_id    BIGINT REFERENCES employee(id),
  transferred_by    BIGINT REFERENCES app_user(id),
  transferred_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected')),
  remarks           TEXT,
  file_ids          BIGINT[]
);

-- ---------- Website Integration ----------
CREATE TABLE website_widget (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  kind           TEXT NOT NULL CHECK (kind IN ('grievance_portal','lms_login','alumni_portal','news_events','feedback_analysis',
                   'online_admission','enquiry_form','results','notices','crm_web_widget','placement_openings')),
  title          TEXT NOT NULL,
  public_token   TEXT NOT NULL UNIQUE,
  config         JSONB NOT NULL DEFAULT '{}',
  is_active      BOOLEAN NOT NULL DEFAULT true
);

-- ---------- Help Desk ----------
ALTER TABLE support_ticket
  ADD COLUMN IF NOT EXISTS coordinator_id BIGINT REFERENCES employee(id),
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
CREATE TABLE helpdesk_coordinator (
  employee_id    BIGINT PRIMARY KEY REFERENCES employee(id),
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  modules        TEXT[] NOT NULL DEFAULT '{}'
);
CREATE TABLE module_training_session (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  module_code    TEXT NOT NULL,
  scheduled_at   TIMESTAMPTZ NOT NULL,
  mode           TEXT NOT NULL DEFAULT 'online',
  meeting_link   TEXT,
  attendee_user_ids BIGINT[],
  status         TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','done','cancelled')),
  requested_by   BIGINT REFERENCES app_user(id)
);

-- ---------- Events ----------
ALTER TABLE event
  ADD COLUMN IF NOT EXISTS event_category_id BIGINT REFERENCES lookup_value(id),   -- grant-access categories
  ADD COLUMN IF NOT EXISTS level TEXT,                       -- institute, state, national, international
  ADD COLUMN IF NOT EXISTS registration_form_id BIGINT REFERENCES form_definition(id),
  ADD COLUMN IF NOT EXISTS fee_amount NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS share_slug TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS is_backdated BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS report_body TEXT,
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved';
CREATE TABLE event_guest (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  event_id   BIGINT NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  salutation TEXT,
  name       TEXT NOT NULL,
  designation TEXT,
  organisation TEXT,
  role       TEXT,                                  -- chief guest, speaker, judge
  contact    JSONB
);
CREATE TABLE event_schedule_item (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  event_id   BIGINT NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  starts_at  TIMESTAMPTZ NOT NULL,
  ends_at    TIMESTAMPTZ,
  title      TEXT NOT NULL,
  speaker    TEXT
);
CREATE TABLE event_coordinator (
  event_id    BIGINT NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  employee_id BIGINT NOT NULL REFERENCES employee(id),
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  screens     TEXT[] NOT NULL DEFAULT '{}',          -- screen access for this event
  PRIMARY KEY (event_id, employee_id)
);
ALTER TABLE event_participant
  ADD COLUMN IF NOT EXISTS ticket_code TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS gateway_order_id BIGINT REFERENCES gateway_order(id),
  ADD COLUMN IF NOT EXISTS certificate_file_id BIGINT REFERENCES stored_file(id),
  ADD COLUMN IF NOT EXISTS feedback_done BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE event_finance_line (                    -- budget, expense, sponsorship
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  event_id   BIGINT NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('budget','expense','sponsorship')),
  description TEXT NOT NULL,
  amount     NUMERIC(12,2) NOT NULL,
  file_id    BIGINT REFERENCES stored_file(id)
);
CREATE TABLE recognition_post (                      -- awards & appreciations, birthdays, work anniversaries
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  kind           TEXT NOT NULL CHECK (kind IN ('award','appreciation','birthday','work_anniversary')),
  person_id      BIGINT NOT NULL REFERENCES person(id),
  title          TEXT NOT NULL,
  body           TEXT,
  image_file_id  BIGINT REFERENCES stored_file(id),
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined','inactive')),
  posted_by      BIGINT REFERENCES app_user(id),
  posted_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE collaborating_agency (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  kind           TEXT,                              -- industry, academic, government, NGO
  contact        JSONB,
  address        TEXT
);
CREATE TABLE mou (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  agency_id      BIGINT NOT NULL REFERENCES collaborating_agency(id),
  title          TEXT NOT NULL,
  signed_on      DATE NOT NULL,
  valid_till     DATE,
  activities     TEXT,
  file_id        BIGINT REFERENCES stored_file(id)
);
CREATE TABLE newsletter (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  title          TEXT NOT NULL,
  period_from    DATE NOT NULL,
  period_to      DATE NOT NULL,
  event_ids      BIGINT[] NOT NULL,
  template_id    BIGINT REFERENCES document_template(id),
  file_id        BIGINT REFERENCES stored_file(id),
  created_by     BIGINT REFERENCES app_user(id)
);
CREATE TABLE kiosk_display (                         -- TV kiosk app showing events and notices
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  location       TEXT,
  pairing_code   TEXT UNIQUE,
  content        JSONB NOT NULL DEFAULT '{"events":true,"notices":true}',
  last_seen_at   TIMESTAMPTZ
);

-- ---------- Online Grievance ----------
ALTER TABLE grievance
  ADD COLUMN IF NOT EXISTS category_id BIGINT REFERENCES lookup_value(id),   -- list 'grievance_category'
  ADD COLUMN IF NOT EXISTS public_token TEXT UNIQUE,                         -- public link submissions
  ADD COLUMN IF NOT EXISTS file_ids BIGINT[],
  ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ;

-- ---------- Leaderboard ----------
CREATE TABLE credit_rule (                           -- module-wise "green credit" points
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  module_code    TEXT NOT NULL,
  action         TEXT NOT NULL,                     -- session_completed, attendance_marked, lms_content_published ...
  points         INT NOT NULL,
  audience       TEXT NOT NULL DEFAULT 'faculty' CHECK (audience IN ('faculty','student','all')),
  is_active      BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (institution_id, module_code, action, audience)
);
CREATE TABLE leaderboard_certificate (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  person_id      BIGINT NOT NULL REFERENCES person(id),
  period_label   TEXT NOT NULL,
  rank           INT,
  points         INT,
  certificate_date DATE NOT NULL,
  file_id        BIGINT REFERENCES stored_file(id)
);

-- ---------- Notice Board ----------
ALTER TABLE notice
  ADD COLUMN IF NOT EXISTS category_id BIGINT REFERENCES lookup_value(id),   -- grant-access categories
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published';        -- pending_approval, published, declined
CREATE TABLE notice_recipient (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  notice_id      BIGINT NOT NULL REFERENCES notice(id) ON DELETE CASCADE,
  user_id        BIGINT REFERENCES app_user(id),
  scope          JSONB,                             -- department, section, hostel, route, role
  read_at        TIMESTAMPTZ
);

-- ---------- SMS Panel ----------
CREATE TABLE sms_sender_id (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  integration_account_id BIGINT REFERENCES integration_account(id),
  sender_id      TEXT NOT NULL,                     -- 6-character header
  dlt_entity_id  TEXT,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  UNIQUE (institution_id, sender_id)
);
ALTER TABLE message_template ADD COLUMN IF NOT EXISTS sender_id BIGINT REFERENCES sms_sender_id(id);
ALTER TABLE message
  ADD COLUMN IF NOT EXISTS provider_message_id TEXT,
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS error TEXT;

-- ---------- General Queries ----------
CREATE TABLE general_query (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  raised_by      BIGINT NOT NULL REFERENCES app_user(id),
  department_id  BIGINT REFERENCES department(id),
  subject        TEXT NOT NULL,
  body           TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered','closed')),
  reply          TEXT,
  replied_by     BIGINT REFERENCES app_user(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Admission CRM ----------
CREATE TABLE crm_publisher (                         -- lead publishers / aggregators / agencies
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  kind           TEXT NOT NULL DEFAULT 'publisher' CHECK (kind IN ('publisher','consultancy','agent','ad_network')),
  tracking_code  TEXT UNIQUE,
  cost_per_lead  NUMERIC(10,2),
  commission_pct NUMERIC(5,2),
  is_active      BOOLEAN NOT NULL DEFAULT true
);
ALTER TABLE admission_enquiry
  ADD COLUMN IF NOT EXISTS publisher_id BIGINT REFERENCES crm_publisher(id),
  ADD COLUMN IF NOT EXISTS lead_source_id BIGINT REFERENCES lookup_value(id),     -- list 'lead_source'
  ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS duplicate_of_id BIGINT REFERENCES admission_enquiry(id),
  ADD COLUMN IF NOT EXISTS country_code TEXT DEFAULT '+91';
CREATE TABLE crm_raw_lead (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  source         TEXT NOT NULL,                     -- import, facebook_webhook, google_ads, web_widget
  publisher_id   BIGINT REFERENCES crm_publisher(id),
  payload        JSONB NOT NULL,
  phone          TEXT,
  email          CITEXT,
  duplicate_of_enquiry_id BIGINT REFERENCES admission_enquiry(id),
  converted_enquiry_id    BIGINT REFERENCES admission_enquiry(id),
  status         TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','duplicate','converted','discarded')),
  import_job_id  BIGINT REFERENCES import_job(id),
  received_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE crm_team (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  lead_user_id   BIGINT REFERENCES app_user(id)
);
CREATE TABLE crm_team_member (
  team_id BIGINT NOT NULL REFERENCES crm_team(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES app_user(id),
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  PRIMARY KEY (team_id, user_id)
);
CREATE TABLE crm_assignment_rule (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  lead_source_ids BIGINT[],
  program_ids    BIGINT[],
  counsellor_user_ids BIGINT[] NOT NULL,
  strategy       TEXT NOT NULL DEFAULT 'round_robin' CHECK (strategy IN ('round_robin','load_balanced','fixed')),
  is_default     BOOLEAN NOT NULL DEFAULT false,
  priority       SMALLINT NOT NULL DEFAULT 100,
  is_active      BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE crm_workflow (                          -- workflow automation
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  name           TEXT NOT NULL,
  trigger        TEXT NOT NULL,                     -- lead_created, stage_changed, no_activity_days, form_submitted
  conditions     JSONB NOT NULL DEFAULT '{}',
  actions        JSONB NOT NULL,                    -- send email/sms/whatsapp, assign, change stage, create task
  is_active      BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE crm_call (                              -- IVR and click-to-call log
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  enquiry_id     BIGINT REFERENCES admission_enquiry(id),
  counsellor_user_id BIGINT REFERENCES app_user(id),
  direction      TEXT NOT NULL CHECK (direction IN ('inbound','outbound')),
  provider_call_id TEXT,
  status         TEXT NOT NULL CHECK (status IN ('answered','missed','busy','failed')),
  duration_sec   INT,
  recording_url  TEXT,
  started_at     TIMESTAMPTZ NOT NULL
);
CREATE TABLE crm_query (                             -- query manager
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  enquiry_id     BIGINT NOT NULL REFERENCES admission_enquiry(id),
  question       TEXT NOT NULL,
  answer         TEXT,
  answered_by    BIGINT REFERENCES app_user(id),
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered','closed'))
);
CREATE TABLE crm_evaluation_round (                  -- multi-round applicant evaluation
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institution_id BIGINT NOT NULL REFERENCES institution(id),
  program_id     BIGINT REFERENCES program(id),
  seq            SMALLINT NOT NULL,
  name           TEXT NOT NULL,                     -- written test, GD, interview
  max_score      NUMERIC(6,2),
  weightage      NUMERIC(5,2)
);
CREATE TABLE crm_evaluation_score (
  round_id         BIGINT NOT NULL REFERENCES crm_evaluation_round(id) ON DELETE CASCADE,
  form_response_id BIGINT NOT NULL REFERENCES form_response(id),
  institution_id   BIGINT NOT NULL REFERENCES institution(id),
  score            NUMERIC(6,2),
  result           TEXT CHECK (result IN ('pending','pass','fail','absent')),
  remarks          TEXT,
  evaluator_user_id BIGINT REFERENCES app_user(id),
  PRIMARY KEY (round_id, form_response_id)
);
-- 05: give every tenant table its own institution_id so row-level security can isolate colleges.
-- Tables that were only scoped through a parent (fee_invoice -> student -> person) get a direct column.
-- The default fills it from the transaction's tenant setting, so application inserts never pass it.

CREATE OR REPLACE FUNCTION app_current_institution() RETURNS BIGINT
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.institution_id', true), '')::BIGINT
$$;

DO $$
DECLARE
  t TEXT;
  -- platform-wide tables: no tenant column
  global_tables TEXT[] := ARRAY['institution','module_catalog','platform_operator','permission',
                                'accreditation_framework','accreditation_metric','lookup_list',
                                'platform_announcement','lms_collaboration_request'];
  -- NULL institution_id = shared platform row
  shared_tables TEXT[] := ARRAY['role_permission','webhook_event','report_definition'];
BEGIN
  FOR t IN
    SELECT tb.table_name FROM information_schema.tables tb
    WHERE tb.table_schema = 'public' AND tb.table_type = 'BASE TABLE'
      AND tb.table_name <> ALL (global_tables)
      AND NOT EXISTS (SELECT 1 FROM information_schema.columns c
                      WHERE c.table_schema = 'public' AND c.table_name = tb.table_name
                        AND c.column_name = 'institution_id')
  LOOP
    IF t = ANY (shared_tables) THEN
      EXECUTE format('ALTER TABLE %I ADD COLUMN institution_id BIGINT DEFAULT app_current_institution() REFERENCES institution(id)', t);
    ELSE
      EXECUTE format('ALTER TABLE %I ADD COLUMN institution_id BIGINT NOT NULL DEFAULT app_current_institution() REFERENCES institution(id)', t);
    END IF;
    EXECUTE format('CREATE INDEX ON %I (institution_id)', t);
  END LOOP;

  -- tables that already had the column get the same default
  FOR t IN
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables tb ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name
    WHERE c.table_schema = 'public' AND c.column_name = 'institution_id'
      AND tb.table_type = 'BASE TABLE' AND c.column_default IS NULL
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN institution_id SET DEFAULT app_current_institution()', t);
  END LOOP;
END $$;
-- 06: row-level security. The API connects as app_tenant and sets app.institution_id per transaction;
-- every tenant row outside that college is invisible and cannot be written.
-- app_platform (operator console, background jobs) has BYPASSRLS. The two roles are created here if missing.

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_tenant') THEN CREATE ROLE app_tenant NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_platform') THEN CREATE ROLE app_platform NOLOGIN BYPASSRLS; END IF;
END $$;

DO $$
DECLARE
  t TEXT;
  nullable_tables TEXT[] := ARRAY['role','feedback_type','integration_account','role_permission','webhook_event','report_definition'];
BEGIN
  FOR t IN
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables tb ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name
    WHERE c.table_schema = 'public' AND c.column_name = 'institution_id' AND tb.table_type = 'BASE TABLE'
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    IF t = ANY (nullable_tables) THEN
      EXECUTE format($p$CREATE POLICY tenant_isolation ON %I
        USING (institution_id = app_current_institution() OR institution_id IS NULL)
        WITH CHECK (institution_id = app_current_institution())$p$, t);
    ELSE
      EXECUTE format($p$CREATE POLICY tenant_isolation ON %I
        USING (institution_id = app_current_institution())
        WITH CHECK (institution_id = app_current_institution())$p$, t);
    END IF;
  END LOOP;
END $$;

ALTER TABLE institution ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON institution;
CREATE POLICY tenant_isolation ON institution USING (id = app_current_institution());

-- Institute collaboration requests are visible to the sending and the receiving college.
ALTER TABLE lms_collaboration_request ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS collaboration_parties ON lms_collaboration_request;
CREATE POLICY collaboration_parties ON lms_collaboration_request
  USING (app_current_institution() IN (sender_institution_id, receiver_institution_id))
  WITH CHECK (app_current_institution() IN (sender_institution_id, receiver_institution_id));

-- Find the college for a request's hostname before any tenant is set.
CREATE OR REPLACE FUNCTION resolve_tenant(p_host TEXT)
RETURNS TABLE (institution_id BIGINT, institution_type TEXT, institution_status TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT i.id, i.type, i.status
  FROM tenant_domain d JOIN institution i ON i.id = d.institution_id
  WHERE d.hostname = lower(p_host)::citext
$$;
REVOKE ALL ON FUNCTION resolve_tenant(TEXT) FROM PUBLIC;

-- Grants
GRANT USAGE ON SCHEMA public TO app_tenant, app_platform;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_tenant, app_platform;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_tenant, app_platform;
GRANT EXECUTE ON FUNCTION resolve_tenant(TEXT), app_current_institution() TO app_tenant, app_platform;

-- Colleges read but never change platform-owned data
REVOKE INSERT, UPDATE, DELETE ON institution, module_catalog, platform_operator, permission,
  accreditation_framework, accreditation_metric, tenant_module, tenant_subscription,
  tenant_domain, integration_account, lookup_list, platform_announcement FROM app_tenant;
REVOKE SELECT ON platform_operator, tenant_subscription FROM app_tenant;
-- 07: platform catalogue. One row per product module the platform team can switch on for a college,
-- named after the documentation modules so every prompt, screen and table traces back to one code.
-- requires = modules that must already be on; institution_types = NULL means every college type.
INSERT INTO module_catalog (code, name, suite, requires, institution_types, is_core) VALUES
  -- core: always on for every college
  ('institute_settings',   'Institute settings',            'platform',       '{}', NULL, true),
  ('access_management',    'Access management',             'platform',       '{}', NULL, true),
  ('workspace',            'Workspace and summary page',    'platform',       '{}', NULL, true),
  ('personalise',          'Personalise',                   'platform',       '{}', NULL, true),
  ('employee_registration','Employee records',              'platform',       '{}', NULL, true),
  ('student_details',      'Student details',               'platform',       '{}', NULL, true),
  ('notice_board',         'Notice board',                  'platform',       '{}', NULL, true),
  ('help_desk',            'Help desk',                     'platform',       '{}', NULL, true),
  ('mobile_app',           'Student, faculty and parent apps','platform',         '{}', NULL, true),
  -- academics
  ('course_management',    'Courses',                       'academics',      '{}', NULL, false),
  ('syllabus',             'Syllabus',                      'academics',      '{course_management}', NULL, false),
  ('timetable',            'Timetable and sessions',        'academics',      '{course_management}', NULL, false),
  ('academic_planning',    'Academic planning and attendance','academics',    '{timetable,syllabus}', NULL, false),
  ('outcomes',             'Outcome-based education',       'academics',      '{course_management}', NULL, false),
  ('question_bank',        'Question bank',                 'academics',      '{course_management}', NULL, false),
  ('online_exam',          'Online exams',                  'academics',      '{question_bank}', NULL, false),
  ('assignments',          'Assignments and internal tests','academics',      '{course_management}', NULL, false),
  ('result_analysis',      'Result analysis',               'academics',      '{course_management}', NULL, false),
  ('autonomous_exam',      'Exam office (autonomous)',      'academics',      '{course_management,question_bank}', '{autonomous_college,university}', false),
  ('university_results',   'University result import',      'academics',      '{course_management}', '{affiliated_college}', false),
  ('course_file',          'Course file',                   'academics',      '{academic_planning}', NULL, false),
  ('rubrics',              'Rubrics and projects',          'academics',      '{}', NULL, false),
  ('lms',                  'Learning management',           'academics',      '{}', NULL, false),
  ('online_courses',       'Online courses (public)',       'academics',      '{lms}', NULL, false),
  ('peer_learning',        'Peer learning',                 'academics',      '{}', NULL, false),
  ('mentoring',            'Mentoring',                     'academics',      '{}', NULL, false),
  -- quality and governance
  ('online_feedback',      'Online feedback',               'quality',        '{}', NULL, false),
  ('iqac_reports',         'IQAC and accreditation reports','quality',        '{}', NULL, false),
  ('committees',           'Committees and meetings',       'quality',        '{}', NULL, false),
  ('grievance',            'Online grievance',              'quality',        '{}', NULL, false),
  ('management_dashboard', 'Management dashboard',          'quality',        '{}', NULL, false),
  ('university_governance','University governance',         'quality',        '{}', '{university}', false),
  -- administration
  ('admissions',           'Admissions',                    'administration', '{}', NULL, false),
  ('admission_crm',        'Admission CRM',                 'administration', '{admissions,sms_panel}', NULL, false),
  ('forms',                'Forms',                         'administration', '{}', NULL, false),
  ('fees',                 'Fees and online payment',       'administration', '{}', NULL, false),
  ('accounting',           'Accounting and purchasing',     'administration', '{}', NULL, false),
  ('inventory',            'Stores and assets',             'administration', '{}', NULL, false),
  ('library',              'Library',                       'administration', '{}', NULL, false),
  ('leave',                'Leave and staff attendance',    'administration', '{employee_registration}', NULL, false),
  ('payroll',              'Payroll',                       'administration', '{employee_registration,leave}', NULL, false),
  ('faculty_profile',      'Faculty profile',               'administration', '{employee_registration}', NULL, false),
  ('hostel',               'Hostel',                        'administration', '{}', NULL, false),
  ('transport',            'Transport',                     'administration', '{}', NULL, false),
  ('certificates',         'Certificates',                  'administration', '{}', NULL, false),
  ('inward_outward',       'Inward and outward letters',    'administration', '{}', NULL, false),
  ('id_cards',             'ID cards',                      'administration', '{}', NULL, false),
  ('general_queries',      'General queries and budgets',   'administration', '{}', NULL, false),
  -- engagement
  ('sms_panel',            'SMS, email and WhatsApp',       'engagement',     '{}', NULL, false),
  ('events',               'Events',                        'engagement',     '{}', NULL, false),
  ('training_placement',   'Training and placement',        'engagement',     '{}', NULL, false),
  ('alumni',               'Alumni',                        'engagement',     '{}', NULL, false),
  ('leaderboard',          'Leaderboard',                   'engagement',     '{}', NULL, false),
  ('task_management',      'Task management',               'engagement',     '{}', NULL, false),
  ('website_integration',  'Website integration',           'engagement',     '{}', NULL, false)
ON CONFLICT (code) DO NOTHING;

-- Master lists colleges can edit (stored in lookup_value).
INSERT INTO lookup_list (code, module_code, name, hierarchical) VALUES
  ('designation',            'employee_registration', 'Designations', false),
  ('salutation',             'employee_registration', 'Salutations', false),
  ('employee_role',          'employee_registration', 'Employee roles', false),
  ('appointment_type',       'employee_registration', 'Appointment types', false),
  ('admission_type',         'admissions',            'Admission types', false),
  ('admission_batch',        'admissions',            'Admission batches', false),
  ('admission_status',       'admissions',            'Admission statuses', false),
  ('caste_category',         'admissions',            'Categories and sub-categories', true),
  ('payment_category',       'admissions',            'Payment categories', false),
  ('religion',               'admissions',            'Religions', false),
  ('student_type',           'admissions',            'Student types', false),
  ('document_type',          'admissions',            'Document types', false),
  ('course_type',            'course_management',     'Custom course types', false),
  ('teaching_methodology',   'academic_planning',     'Teaching methodologies', false),
  ('syllabus_type',          'syllabus',              'Custom syllabus types', false),
  ('student_leave_type',     'academic_planning',     'Student leave types', false),
  ('result_type',            'autonomous_exam',       'Result types', false),
  ('grade_card_remark',      'autonomous_exam',       'Grade card remarks', false),
  ('project_type',           'rubrics',               'Project types', false),
  ('training_category',      'training_placement',    'Training categories', false),
  ('bank_name',              'fees',                  'Bank names', false),
  ('payment_mode',           'fees',                  'Payment modes', false),
  ('receipt_purpose',        'fees',                  'General receipt purposes', false),
  ('vendor_type',            'accounting',            'Vendor types', false),
  ('bill_category',          'accounting',            'Bill categories', false),
  ('cash_out_category',      'accounting',            'Cash-out categories', false),
  ('library_resource_status','library',               'Resource statuses', false),
  ('periodical_category',    'library',               'Periodical categories', false),
  ('room_amenity',           'hostel',                'Room amenities', false),
  ('hostel_ticket_type',     'hostel',                'Hostel ticket types', false),
  ('visitor_purpose',        'hostel',                'Visitor purposes', false),
  ('gate_pass_reason',       'hostel',                'Gate pass reasons', false),
  ('vehicle_expense_type',   'transport',             'Maintenance and expense types', false),
  ('committee_type',         'committees',            'Committee types', false),
  ('event_category',         'events',                'Event categories', true),
  ('grievance_category',     'grievance',             'Grievance categories', false),
  ('notice_category',        'notice_board',          'Notice categories', false),
  ('lead_source',            'admission_crm',         'Lead sources', false)
ON CONFLICT (code) DO NOTHING;
