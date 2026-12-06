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