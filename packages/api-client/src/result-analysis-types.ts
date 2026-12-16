export interface ResultAnalysisOverviewResponse {
  kpis: {
    total_offerings: number;
    total_exams: number;
    published_exams: number;
    total_result_sheets: number;
    published_result_sheets: number;
    pending_update_requests: number;
    active_templates: number;
    avg_co_attainment: string;
    overall_pass_percentage: string;
  };
  top_rank_holders: Array<{
    rank: number;
    student_id: string;
    student_name: string;
    erp_id: string;
    prn: string;
    roll_no: string;
    section_name: string;
    program_code: string;
    exams_appeared: number;
    obtained_marks: string;
    max_marks: string;
    percentage: string;
  }>;
  group_list: Array<Record<string, any>>;
  course_list: Array<Record<string, any>>;
  lookups: Record<string, any[]>;
}

export interface ResultAnalysisExamModuleRecord {
  id: string;
  term_id: string;
  term_name: string;
  offering_id: string;
  name: string;
  category: 'internal' | 'end_term' | 'quiz' | 'assignment' | 'practical';
  subject_kind: 'theory' | 'practical';
  scheme: string;
  mode: 'online' | 'offline';
  status: string;
  show_result_to_students: boolean;
  is_active: boolean;
  paper_id: string | null;
  max_marks: string;
  pass_marks: string | null;
  course_code: string;
  course_title: string;
  question_count?: number;
  graded_count?: number;
  paper_sets?: Array<{ id: string; paper_id: string; label: string }>;
  questions?: Array<Record<string, any>>;
  attachments?: Array<{ file_id: string; file_name: string }>;
  activities?: Array<{ step: string; completed: boolean }>;
}

export interface ResultAnalysisQuestionWiseResponse {
  exam: Record<string, any>;
  kpis: {
    total_students: number;
    graded_count: number;
    absent_count: number;
    slow_learners_count: number;
    advanced_learners_count: number;
    target_threshold_pct: number;
  };
  questions: Array<Record<string, any>>;
  students: Array<Record<string, any>>;
  slow_learners: Array<Record<string, any>>;
  advanced_learners: Array<Record<string, any>>;
  short_attainment_report: Array<Record<string, any>>;
  detailed_attainment_report: Record<string, any>;
}

export interface ResultAnalysisSheetRecord {
  id: string;
  offering_id: string;
  template_id: string | null;
  template_name: string | null;
  title: string;
  columns: Record<string, any>;
  round_off: number | null;
  score_out_of: string | null;
  custom_weightage: Record<string, any> | null;
  is_published: boolean;
  published_at: string | null;
  published_at_ist: string | null;
  last_marks_update_at: string | null;
  last_marks_update_at_ist: string | null;
  course_code: string;
  course_title: string;
  term_name: string;
  exam_columns?: Array<Record<string, any>>;
  derived_columns?: Record<string, boolean>;
  students?: Array<Record<string, any>>;
  update_requests?: Array<Record<string, any>>;
}

export interface ResultAnalysisUpdateRequestRecord {
  id: string;
  result_sheet_id: string;
  requested_by: string;
  requested_by_name?: string;
  reason: string;
  status: 'pending' | 'approved' | 'declined';
  decided_by: string | null;
  decided_at: string | null;
  decided_at_ist?: string | null;
}

export interface ResultAnalysisExamModuleTemplateRecord {
  id: string;
  name: string;
  modules: Array<{
    id: string;
    name: string;
    max: number;
    kind: 'theory' | 'practical';
    is_active: boolean;
  }>;
  is_active: boolean;
  assigned_users_count?: number;
  assigned_users?: Array<{ user_id: string; username: string; full_name: string }>;
}

export interface ResultAnalysisOutcomeOverviewResponse {
  offering_id: string | null;
  course_code?: string;
  course_title?: string;
  co_attainment: Array<Record<string, any>>;
  po_columns: Array<Record<string, any>>;
  co_po_attainment_matrix: Array<Record<string, any>>;
  average_po_attainment: Record<string, string>;
  overall_average_po_attainment: string;
}

export interface ResultAnalysisStudentPortalResponse {
  student: {
    id: string;
    full_name: string;
    erp_id: string;
    prn: string;
    roll_no: string;
  } | null;
  summary: {
    published_exams_count: number;
    published_sheets_count: number;
    total_obtained?: string;
    total_max?: string;
    overall_percentage: string;
    learner_level: string;
    grade?: string;
  };
  exam_results: Array<Record<string, any>>;
  published_result_sheets: Array<Record<string, any>>;
  co_attainment_summary: Array<Record<string, any>>;
}
