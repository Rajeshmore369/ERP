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