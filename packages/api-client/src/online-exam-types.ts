export type OnlineExamCategory = 'internal' | 'end_term' | 'quiz' | 'assignment' | 'practical';
export type OnlineExamScheme = 'regular' | 'backlog' | 'summer' | 'supplementary';
export type OnlineExamMode = 'online' | 'offline';
export type OnlineExamStatus = 'draft' | 'scheduled' | 'live' | 'marking' | 'locked' | 'published';
export type OnlineExamQType =
  | 'mcq_single'
  | 'mcq_multi'
  | 'true_false'
  | 'one_word'
  | 'numeric'
  | 'descriptive'
  | 'file_upload';
export type OnlineExamAttemptStatus = 'assigned' | 'absent' | 'in_progress' | 'submitted' | 'graded';
export type OnlineExamProctorKind =
  | 'tab_switch'
  | 'face_missing'
  | 'multiple_faces'
  | 'fullscreen_exit'
  | 'copy_paste'
  | 'snapshot';

export interface OnlineExamRecord {
  id: string;
  term_id: string;
  term_name?: string;
  academic_year_label?: string;
  name: string;
  category: OnlineExamCategory;
  scheme: OnlineExamScheme;
  mode: OnlineExamMode;
  status: OnlineExamStatus;
  offering_id: string | null;
  show_result_to_students: boolean;
  proctoring: boolean;
  requires_model_answer: boolean;
  created_by: string | null;
  course_id?: string | null;
  course_code?: string | null;
  course_title?: string | null;
  department_id?: string | null;
  department_code?: string | null;
  section_id?: string | null;
  section_name?: string | null;
  paper_id?: string | null;
  starts_at?: string | null;
  starts_at_ist?: string | null;
  duration_min?: number | null;
  max_marks?: string;
  pass_marks?: string | null;
  default_set_id?: string | null;
  default_set_label?: string | null;
  sets_count?: number;
  question_count?: number;
  allocated_marks?: string;
  assignments_count?: number;
  attempts_count?: number;
  completed_attempts_count?: number;
  proctor_events_count?: number;
  primary_paper?: OnlineExamPaperRecord | null;
  papers?: OnlineExamPaperRecord[];
  paper_sets?: Array<{ id: string; paper_id: string; label: string; question_count: number; allocated_marks?: string }>;
  questions?: OnlineExamPaperQuestionRecord[];
  assignments?: OnlineExamAssignmentRecord[];
}

export interface OnlineExamPaperRecord {
  id: string;
  exam_id: string;
  exam_name?: string;
  offering_id: string;
  course_id?: string;
  course_code?: string;
  course_title?: string;
  term_name?: string;
  starts_at: string | null;
  starts_at_ist?: string | null;
  duration_min: number | null;
  max_marks: string;
  pass_marks: string | null;
  settings: Record<string, any>;
  sets_count?: number;
  questions_count?: number;
}

export interface OnlineExamPaperQuestionRecord {
  set_id: string;
  set_label?: string;
  paper_id?: string;
  exam_id?: string;
  exam_name?: string;
  question_id: string;
  seq: number;
  marks: string;
  qtype: OnlineExamQType;
  body: string;
  options?: any;
  answer_key?: any;
  explanation?: string | null;
  bloom_level?: number | null;
  bloom_label?: string | null;
  co_id?: string | null;
  co_code?: string | null;
  pi_id?: string | null;
  pi_code?: string | null;
  shuffle_answers?: boolean;
  is_active?: boolean;
}

export interface OnlineExamAssignmentRecord {
  id: string;
  exam_id: string;
  exam_name?: string;
  exam_category?: OnlineExamCategory;
  exam_status?: OnlineExamStatus;
  course_code?: string | null;
  course_title?: string | null;
  student_id: string | null;
  student_name?: string | null;
  erp_id?: string | null;
  prn?: string | null;
  roll_no?: string | null;
  admission_no?: string | null;
  section_id: string | null;
  section_name?: string | null;
  target_kind?: 'student' | 'section';
  is_remedial?: boolean;
  opens_at: string | null;
  opens_at_ist?: string | null;
  closes_at: string | null;
  closes_at_ist?: string | null;
}

export interface OnlineExamAttemptRecord {
  id: string;
  paper_id: string;
  exam_id?: string;
  exam_name?: string;
  course_code?: string;
  set_id: string | null;
  set_label?: string | null;
  student_id: string;
  student_name?: string;
  erp_id?: string;
  prn?: string;
  roll_no?: string | null;
  admission_no?: string;
  status: OnlineExamAttemptStatus;
  started_at: string | null;
  started_at_ist?: string | null;
  submitted_at: string | null;
  submitted_at_ist?: string | null;
  client_info?: Record<string, any> | null;
  total_marks: string | null;
  max_marks?: string;
  pass_marks?: string | null;
  percentage?: string | null;
  proctor_events_count?: number;
}

export interface OnlineExamQuestionScoreRecord {
  attempt_id: string;
  question_id: string;
  response: any;
  marks: string | null;
  graded_by: string | null;
  qtype?: OnlineExamQType;
  body?: string;
  student_name?: string;
  erp_id?: string;
  prn?: string;
}

export interface OnlineExamProctorEventRecord {
  id: string;
  attempt_id: string;
  exam_id?: string;
  exam_name?: string;
  student_id?: string;
  student_name?: string;
  erp_id?: string;
  prn?: string;
  kind: OnlineExamProctorKind;
  snapshot_file_id: string | null;
  snapshot_file_name?: string | null;
  at: string;
  at_ist?: string | null;
  attempt_status?: string;
  auto_failed?: boolean;
}

export interface OnlineExamLearnerLevelRuleRecord {
  id: string;
  module_code: string;
  offering_id: string | null;
  course_code?: string | null;
  course_title?: string | null;
  term_name?: string | null;
  levels: Array<{ name: string; label?: string; min_pct?: number; max_pct?: number }>;
  remedial_assignment: boolean;
}

export interface OnlineExamOverviewResponse {
  kpis: {
    total_online_exams: number;
    active_published_exams: number;
    draft_exams: number;
    proctored_exams: number;
    remedial_or_assignment_exams: number;
    total_assignments: number;
    total_attempts: number;
    completed_attempts: number;
    in_progress_attempts: number;
    passed_attempts: number;
    total_proctor_events: number;
    learner_rules_count: number;
    pass_rate_pct: string;
  };
  recent_exams: Array<Record<string, any>>;
  bloom_master: Array<{
    id: string;
    code: string;
    label: string;
    level: number;
    sort_order: number;
    is_active: boolean;
    meta?: Record<string, any>;
  }>;
  lookups: Record<string, any>;
}

export interface OnlineExamAssignDashboardResponse {
  exam_id: string;
  exam_name: string;
  course_code: string | null;
  course_title: string | null;
  term_name: string;
  proctoring_enabled: boolean;
  proctoring_policy_note: string;
  proctoring_config: Record<string, any>;
  assignment_rules: OnlineExamAssignmentRecord[];
  student_summary: {
    total_assigned_students: number;
    not_started_count: number;
    in_progress_count: number;
    submitted_or_graded_count: number;
    absent_count: number;
    proctor_flagged_students: number;
    total_proctor_events: number;
  };
  students: Array<{
    student_id: string;
    student_name: string;
    erp_id: string;
    prn: string;
    roll_no: string | null;
    admission_no: string;
    section_id: string | null;
    section_name: string | null;
    assign_via: string;
    attempt_id: string | null;
    attempt_status: string;
    total_marks: string | null;
    proctor_events_count: number;
    tab_switches: number;
    fullscreen_exits: number;
    face_alerts: number;
    snapshots: number;
    opens_at_ist: string | null;
    closes_at_ist: string | null;
    submitted_at_ist: string | null;
  }>;
}

export interface OnlineExamResultAnalysisResponse {
  exam: Record<string, any> | null;
  rule: OnlineExamLearnerLevelRuleRecord;
  kpis: {
    total_attempts: number;
    completed_attempts: number;
    average_score: string;
    average_percentage: string;
    pass_count: number;
    fail_count: number;
    pass_percentage: string;
    slow_learners_count: number;
    average_learners_count: number;
    advanced_learners_count: number;
  };
  student_performance: Array<Record<string, any>>;
  question_wise_analysis: Array<Record<string, any>>;
  learner_groups: {
    slow: Array<Record<string, any>>;
    average: Array<Record<string, any>>;
    advanced: Array<Record<string, any>>;
  };
  remedial_assignments: Array<Record<string, any>>;
}

export interface OnlineExamStudentPortalResponse {
  student: {
    id: string;
    full_name: string;
    erp_id: string;
    prn: string;
    roll_no: string | null;
    admission_no: string;
    section_name: string | null;
  };
  overview: {
    total_assigned: number;
    available_to_solve: number;
    completed_count: number;
    remedial_count: number;
    average_percentage: string;
  };
  semesters: Array<{
    term_id: string;
    term_name: string;
    academic_year_label: string;
    courses: Array<{
      course_id: string;
      course_code: string;
      course_title: string;
      offering_id: string;
      total_exams: number;
      completed_exams: number;
      pending_exams: number;
    }>;
  }>;
  assessments: Array<Record<string, any>>;
}
