export type CourseFileStatusCode = 'in_progress' | 'submitted' | 'verified';

export type CourseFileReportCode =
  | 'student_list'
  | 'syllabus_coverage'
  | 'attendance_register'
  | 'co_po_mapping'
  | 'question_paper_structure'
  | 'result_analysis'
  | 'slow_advance_learners'
  | 'co_attainment'
  | 'outcome_attainment'
  | 'mentoring_meetings';

export type CourseInChargeDisplayMode =
  | 'in_charge_only'
  | 'in_charge_with_designation'
  | 'in_charge_and_co_faculty'
  | 'salutation_name_code';

export type AttendanceApParameterMode = 'A_P' | 'P_ONLY' | 'A_ONLY' | 'NUMERIC_SUMMARY';

export interface CourseFileTemplateItemRecord {
  id: string;
  template_id: string;
  template_name?: string;
  seq: number;
  title: string;
  report_code: CourseFileReportCode | null;
  columns: {
    enabled_columns?: string[];
    toggles?: Record<string, boolean>;
    parameters?: Record<string, any>;
  };
  needs_upload: boolean;
}

export interface CourseFileTemplateRecord {
  id: string;
  name: string;
  is_active: boolean;
  items_count: number;
  generated_reports_count: number;
  required_uploads_count: number;
  course_files_count: number;
  items?: CourseFileTemplateItemRecord[];
}

export interface CourseFileChecklistItemRecord {
  item_id: string;
  seq: number;
  title: string;
  report_code: CourseFileReportCode | null;
  columns: Record<string, any>;
  needs_upload: boolean;
  entry_id: string | null;
  file_id: string | null;
  file_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  notes: string | null;
  updated_at_ist: string | null;
  is_satisfied: boolean;
  satisfaction_mode: 'uploaded_file' | 'generated_report' | 'missing_required_upload';
}

export interface CourseFileRecord {
  id: string;
  offering_id: string;
  template_id: string;
  in_charge_id: string | null;
  status: CourseFileStatusCode;
  completed_at: string | null;
  completed_at_ist?: string | null;
  completed_on_display: string | null;
  certificate_file_id: string | null;
  certificate_file_name: string | null;
  template_name: string;
  course_code: string;
  course_title: string;
  department_code: string;
  term_name: string;
  academic_year_label: string;
  section_name: string | null;
  in_charge_name?: string | null;
  in_charge_display?: {
    effective_employee_id: string | null;
    display_mode: CourseInChargeDisplayMode;
    label: string;
    formatted_name: string;
    formatted_header_line: string;
    co_faculty_names: string[];
  };
  terminology?: Record<string, string>;
  page_numbering_notice?: string;
  total_items_count: number;
  satisfied_items_count: number;
  missing_items_count?: number;
  missing_items?: Array<{ item_id: string; seq: number; title: string }>;
  ready_to_complete?: boolean;
  completion_pct: string;
  checklist_items?: CourseFileChecklistItemRecord[];
}

export interface CourseFileOverviewResponse {
  kpis: {
    total_course_files: number;
    in_progress_count: number;
    submitted_count: number;
    verified_count: number;
    certificates_issued_count: number;
    active_templates_count: number;
    total_templates_count: number;
    total_template_items: number;
    completion_rate_pct: string;
  };
  general_settings: Record<string, any>;
  terminology: Record<string, string>;
  page_numbering_notice: string;
  report_catalog: Array<{
    code: CourseFileReportCode;
    name: string;
    description: string;
    default_columns: string[];
  }>;
  lookups: {
    academic_years: Array<Record<string, any>>;
    departments: Array<Record<string, any>>;
    terms: Array<Record<string, any>>;
    offerings: Array<Record<string, any>>;
    faculty: Array<Record<string, any>>;
    templates: Array<Record<string, any>>;
    doc_templates: Array<Record<string, any>>;
  };
}
