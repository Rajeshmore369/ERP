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