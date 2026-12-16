export type AssignmentTypeCode = 'A' | 'B' | 'C';
export type AssignmentStatusCode = 'draft' | 'assigned' | 'closed';
export type AssignmentSubmissionStatusCode =
  | 'assigned'
  | 'submitted'
  | 'change_requested'
  | 'graded'
  | 'unassigned';

export interface AssignmentSubjectListRecord {
  offering_id: string;
  course_id: string;
  course_code: string;
  course_title: string;
  credits: string;
  course_kind: string;
  department_id: string;
  department_code: string;
  term_id: string;
  term_name: string;
  academic_year_label: string;
  section_id: string | null;
  section_name: string | null;
  main_assignments_count: number;
  type_a_count: number;
  type_b_count: number;
  type_c_count: number;
  sub_assignments_count: number;
  received_submissions: number;
  graded_submissions: number;
}

export interface AssignmentRecord {
  id: string;
  offering_id: string;
  parent_id: string | null;
  parent_title?: string | null;
  assignment_type: AssignmentTypeCode;
  title: string;
  instructions: string | null;
  file_id: string | null;
  file_name?: string | null;
  max_marks: string;
  due_at: string | null;
  due_at_ist: string | null;
  is_remedial: boolean;
  grading_closed: boolean;
  status: AssignmentStatusCode;
  created_by: string | null;
  created_at: string;
  created_at_ist?: string | null;
  course_id: string;
  course_code: string;
  course_title: string;
  department_id: string;
  department_code: string;
  term_id: string;
  term_name: string;
  section_id: string | null;
  section_name: string | null;
  sub_assignments_count?: number;
  questions_count?: number;
  assigned_students_count?: number;
  submitted_count?: number;
  change_requested_count?: number;
  graded_count?: number;
  sub_assignments?: Array<Record<string, any>>;
  questions?: AssignmentQuestionRecord[];
  submission_counts?: {
    total_rows: number;
    assigned: number;
    submitted: number;
    change_requested: number;
    graded: number;
    unassigned: number;
  };
  learner_level_rule?: AssignmentLearnerLevelRuleRecord;
}

export interface AssignmentQuestionRecord {
  assignment_id: string;
  assignment_title?: string;
  assignment_type?: AssignmentTypeCode;
  question_id: string;
  seq: number;
  marks: string;
  qtype: string;
  body: string;
  options: any;
  answer_key?: any;
  explanation?: string | null;
  bloom_level?: number | null;
  co_code?: string | null;
  pi_code?: string | null;
}

export interface AssignmentSubmissionRecord {
  id: string;
  assignment_id: string;
  assignment_title: string;
  assignment_type: AssignmentTypeCode;
  max_marks: string;
  grading_closed: boolean;
  course_code: string;
  course_title: string;
  student_id: string;
  admission_no: string;
  roll_no: string | null;
  erp_id: string;
  prn: string;
  student_name: string;
  file_ids: number[] | null;
  file_names?: string[];
  files?: Array<{ id: string; file_name: string; mime_type: string; size_bytes: number }>;
  answers: any;
  submitted_at: string | null;
  submitted_at_ist: string | null;
  status: AssignmentSubmissionStatusCode;
  marks: string | null;
  grade: string | null;
  learner_level: string | null;
  feedback: string | null;
  graded_by: string | null;
  graded_at: string | null;
  graded_at_ist: string | null;
  question_breakdown?: Array<{
    seq: number;
    question_id: string;
    max_marks: string;
    qtype: string;
    body: string;
    options: any;
    answer_key: any;
    student_answer: any;
    auto_suggested_marks: string;
  }>;
  auto_suggested_total_marks?: string;
  prev_submission_id: string | null;
  next_submission_id: string | null;
  position_index?: number;
  total_siblings?: number;
  navigate_requested?: 'stay' | 'previous' | 'next';
  navigate_to_submission_id?: string;
}

export interface AssignmentLearnerPerformanceLevel {
  name: string;
  label: string;
  min_pct: number;
  max_pct: number;
  grade: string;
  needs_remedial: boolean;
}

export interface AssignmentLearnerLevelRuleRecord {
  id: string | null;
  module_code: string;
  offering_id: string | null;
  course_code?: string | null;
  course_title?: string | null;
  term_name?: string | null;
  levels: AssignmentLearnerPerformanceLevel[];
  remedial_assignment: boolean;
}

export interface AssignmentsOverviewResponse {
  kpis: {
    total_assignments: number;
    type_a_count: number;
    type_b_count: number;
    type_c_count: number;
    sub_assignments_count: number;
    grading_closed_count: number;
    remedial_count: number;
    total_submissions: number;
    assigned_pending_count: number;
    submitted_awaiting_grading: number;
    change_requested_count: number;
    graded_count: number;
    unassigned_count: number;
  };
  subject_list: AssignmentSubjectListRecord[];
  lookups: {
    departments: Array<{ id: string; code: string; name: string }>;
    terms: Array<{ id: string; name: string; seq: number; academic_year_label: string }>;
    courses: Array<{ id: string; department_id: string; department_code: string; code: string; title: string }>;
    offerings: Array<Record<string, any>>;
    sections: Array<{ id: string; name: string; term_name: string; student_count: number }>;
    students: Array<Record<string, any>>;
    questions: Array<Record<string, any>>;
    learner_level_rules: AssignmentLearnerLevelRuleRecord[];
  };
}

export interface AssignmentsStudentPortalResponse {
  student: {
    id: string;
    admission_no: string;
    roll_no: string | null;
    erp_id: string;
    prn: string;
    full_name: string;
  };
  overview: {
    total_assignments: number;
    type_a_count: number;
    type_b_count: number;
    type_c_count: number;
    pending_to_submit: number;
    change_requested_count: number;
    submitted_count: number;
    graded_count: number;
    with_remarks_count: number;
  };
  assignments: Array<Record<string, any>>;
  type_a_assignments: Array<Record<string, any>>;
  type_b_assignments: Array<Record<string, any>>;
  type_c_assignments: Array<Record<string, any>>;
}
