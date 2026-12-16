export type ExamResultStatus =
  | 'draft'
  | 'calculated'
  | 'pending_approval'
  | 'approved'
  | 'published'
  | 'locked';

export type AssessmentStatus = 'draft' | 'scheduled' | 'in_progress' | 'evaluated' | 'closed';

export interface AutonomousExamSessionRecord {
  id: string;
  academic_year_id: string;
  academic_year_label?: string;
  title: string;
  month_year: string | null;
  month_year_ddmmyyyy?: string | null;
  is_active: boolean;
  assessments_count?: number;
  results_count?: number;
}

export interface AutonomousAssessmentRecord {
  id: string;
  exam_session_id: string;
  exam_session_title?: string;
  assessment_type_id: string;
  assessment_type_name?: string;
  title: string;
  program_id: string | null;
  program_code?: string | null;
  program_name?: string | null;
  semester_no: number | null;
  faculty_can_add_exams: boolean;
  hall_ticket_fee_restriction: boolean;
  hall_ticket_template_id: string | null;
  marks_entry_until: string | null;
  answer_sheet_view_until: string | null;
  marks_entry_open?: boolean;
  answer_sheet_view_open?: boolean;
  status: AssessmentStatus;
  exams_count?: number;
  detention_count?: number;
}

export interface AutonomousExamRecord {
  id: string;
  assessment_id: string;
  assessment_title?: string;
  term_id: string;
  term_name?: string;
  offering_id: string;
  course_code?: string;
  course_title?: string;
  name: string;
  category: string;
  scheme: string;
  mode: string;
  status: string;
  is_active: boolean;
  show_result_to_students: boolean;
  requires_model_answer: boolean;
  paper_setter_id: string | null;
  paper_setter_name?: string | null;
  question_paper_pattern_id: string | null;
  paper_id?: string | null;
  max_marks?: string;
  pass_marks?: string | null;
  registered_students_count?: number;
  sets_count?: number;
  barcodes_count?: number;
}

export interface BlindAnswerBookletRecord {
  booklet_id: string;
  barcode: string;
  dummy_no: string | null;
  status: string;
  evaluator_id: string | null;
  scan_file_id: string | null;
  packet_id: string | null;
  packet_no?: string | null;
  uploaded_at: string | null;
  annotations: Record<string, any>;
  exam_id: string;
  exam_name: string;
  course_code?: string;
  course_title?: string;
  max_marks?: string;
  pass_marks?: string | null;
  evaluated_marks?: string | null;
}

export interface ExamFormRecord {
  id: string;
  exam_session_id: string;
  exam_session_title?: string;
  title: string;
  semester_type: 'odd' | 'even' | 'all' | null;
  includes: string[];
  form_definition_id: string | null;
  fee_applicable: boolean;
  fee_restriction: boolean;
  attendance_restriction: boolean;
  auto_select_subjects: boolean;
  lock_subject_selection: boolean;
  accepts_responses: boolean;
  is_active: boolean;
  applications_count?: number;
  pending_applications_count?: number;
}

export interface AutonomousExamResultRecord {
  id: string;
  exam_session_id: string;
  exam_session_title?: string;
  assessment_id: string | null;
  assessment_title?: string | null;
  title: string;
  result_type_id: string | null;
  result_type_label?: string | null;
  template_id: string | null;
  is_external: boolean;
  consider_for_sgpa: boolean;
  status: ExamResultStatus;
  published_at: string | null;
  published_at_ddmmyyyy?: string | null;
  website_slug: string | null;
  is_active: boolean;
  course_results_count?: number;
  pass_count?: number;
  backlog_count?: number;
}

export interface RevaluationRequestRecord {
  id: string;
  attempt_id: string;
  kind: 'revaluation' | 'recheck' | 'photocopy' | 'backlog_grievance';
  reason: string | null;
  status: string;
  old_marks: string | null;
  new_marks: string | null;
  revised_marks: string | null;
  re_evaluator_id: string | null;
  re_evaluator_name?: string | null;
  linked_result_id: string | null;
  student_name?: string;
  prn?: string;
  course_code?: string;
  exam_name?: string;
}

export interface AutonomousExamOverviewResponse {
  kpis: {
    active_sessions: number;
    total_assessments: number;
    autonomous_exams: number;
    eligible_hall_tickets: number;
    blocked_hall_tickets: number;
    total_booklets: number;
    evaluated_booklets: number;
    published_results: number;
    pending_revaluations: number;
    pending_transcripts: number;
    malpractice_cases: number;
    detention_records: number;
  };
  assessments: AutonomousAssessmentRecord[];
  exam_setter_evaluator_matrix: Array<Record<string, any>>;
  recent_activity_logs: Array<Record<string, any>>;
  lookups: Record<string, any[]>;
}

export interface StudentAutonomousExamDashboardResponse {
  student: {
    id: string;
    admission_no: string;
    prn: string | null;
    roll_no: string | null;
    student_name: string;
  } | null;
  assessments: Array<Record<string, any>>;
  exam_forms: Array<Record<string, any>>;
  hall_tickets: Array<Record<string, any>>;
  published_results: Array<Record<string, any>>;
  course_results: Array<Record<string, any>>;
  grade_cards: Array<Record<string, any>>;
  revaluation_requests: Array<Record<string, any>>;
  transcript_requests: Array<Record<string, any>>;
  detention_records: Array<Record<string, any>>;
  malpractice_cases: Array<Record<string, any>>;
}
