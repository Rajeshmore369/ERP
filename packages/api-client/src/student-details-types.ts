export type StudentAcademicStatus = 'active' | 'passed_out' | 'dropped' | 'rusticated' | 'on_hold';
export type StudentSubgroupKind = 'practical' | 'tutorial' | 'elective' | 'other';
export type StudentDiaryKind = 'note' | 'homework' | 'remark' | 'circular';

export interface StudentDetailsFeeSummary {
  visible: boolean;
  total_invoiced?: string;
  total_concession?: string;
  total_paid?: string;
  pending_balance?: string;
  fee_status?: 'paid' | 'partially_paid' | 'dues_pending' | 'no_invoices';
}

export interface StudentListItem {
  id: string;
  person_id: string;
  admission_no: string;
  enrollment_no?: string | null;
  erp_id?: string | null;
  grn_no?: string | null;
  prn?: string | null;
  abc_id?: string | null;
  roll_no?: string | null;
  serial_no?: number | null;
  category?: string | null;
  status: StudentAcademicStatus;
  is_differently_abled: boolean;
  is_lateral_entry: boolean;
  is_login_locked: boolean;
  first_name: string;
  last_name?: string | null;
  full_name: string;
  gender?: string | null;
  date_of_birth?: string | null;
  date_of_birth_ist?: string | null;
  email?: string | null;
  phone?: string | null;
  section_id?: string | null;
  section_name?: string | null;
  term_name?: string | null;
  program_id?: string | null;
  program_code?: string | null;
  program_name?: string | null;
  department_id?: string | null;
  department_code?: string | null;
  department_name?: string | null;
  subgroups?: Array<{ id: string; name: string; kind: StudentSubgroupKind; is_active: boolean }>;
  guardian_name?: string | null;
  guardian_relation?: string | null;
  guardian_phone?: string | null;
  guardian_email?: string | null;
  photo_preview_url?: string;
  fee_summary: StudentDetailsFeeSummary;
  latest_sgpa?: string | null;
  latest_cgpa?: string | null;
  custom_fields?: Record<string, any>;
  masked_by_compliance?: boolean;
}

export interface StudentDetailsOverviewResponse {
  scope: {
    mode: 'all' | 'faculty_scoped' | 'student' | 'parent';
    isAdmin: boolean;
    isFaculty: boolean;
    hasWiderGrant: boolean;
    scopeLabel: string;
    allowedSectionCount: number;
    mentoredStudentCount: number;
    policy: {
      allowProfileEdit: boolean;
      allowDocumentDownload: boolean;
      lockDefaultersLogin: boolean;
      allowParentAccess: boolean;
      maskSensitiveFields: boolean;
      showFeeInformationToFaculty: boolean;
    };
  };
  metrics: {
    total_students: number;
    active_students: number;
    male_count: number;
    female_count: number;
    other_gender_count: number;
    differently_abled_count: number;
    lateral_entry_count: number;
    locked_logins_count: number;
    active_subgroups_count: number;
    diary_entries_count: number;
    communications_count: number;
  };
  categoryBreakdown: Array<{ category: string; student_count: number }>;
  departmentBreakdown: Array<{
    department_id: string;
    department_code: string;
    department_name: string;
    program_count: number;
    section_count: number;
    student_count: number;
    active_subgroup_count: number;
  }>;
}

export interface StudentSubgroupItem {
  id: string;
  section_id: string;
  name: string;
  kind: StudentSubgroupKind;
  is_active: boolean;
  section_name?: string;
  term_name?: string;
  program_id?: string;
  program_name?: string;
  department_id?: string;
  department_name?: string;
  member_count?: number;
  members?: Array<{
    subgroup_id: string;
    student_id: string;
    admission_no: string;
    roll_no?: string | null;
    student_name: string;
    email?: string | null;
  }>;
}

export interface StudentDiaryEntryItem {
  id: string;
  student_id?: string | null;
  section_id?: string | null;
  author_user_id: string;
  entry_date: string;
  entry_date_ist?: string | null;
  kind: StudentDiaryKind;
  body: string;
  file_ids?: string[] | null;
  acknowledged_at?: string | null;
  acknowledged_at_ist?: string | null;
  is_acknowledged: boolean;
  admission_no?: string | null;
  student_name?: string | null;
  section_name?: string | null;
  author_name?: string | null;
}

export interface StudentCommunicationItem {
  id: string;
  channel: string;
  to_person_id?: string | null;
  to_address: string;
  subject: string;
  body: string;
  status: string;
  sent_at?: string | null;
  sent_at_ist?: string | null;
  recipient_name?: string | null;
  recipient_kind?: 'student' | 'parent';
  student_id?: string | null;
  admission_no?: string | null;
  student_name?: string | null;
}

export interface StudentReportTemplateItem {
  id: string;
  module_code: string;
  kind: string;
  name: string;
  page_size?: string | null;
  orientation?: 'portrait' | 'landscape' | null;
  layout?: {
    header_html?: string;
    footer_html?: string;
    report_parameters?: Record<string, boolean>;
  };
  body_html?: string | null;
  parameters: string[];
  report_parameters: Record<string, boolean>;
  is_default: boolean;
  is_active: boolean;
  created_at_ist?: string | null;
}
