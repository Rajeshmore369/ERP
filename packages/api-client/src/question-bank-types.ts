export type QuestionBankQType =
  | 'mcq_single'
  | 'mcq_multi'
  | 'true_false'
  | 'one_word'
  | 'numeric'
  | 'descriptive'
  | 'file_upload';

export interface QuestionBankOverviewResponse {
  kpis: {
    total_questions: number;
    active_questions: number;
    inactive_questions: number;
    co_tagged_questions: number;
    pi_tagged_questions: number;
    bloom_tagged_questions: number;
    published_locked_questions: number;
    total_paper_sets: number;
    published_paper_sets: number;
    draft_paper_sets: number;
    total_paper_questions: number;
  };
  bloom_distribution: Array<{ bloom_level: number; label: string; count: number }>;
  qtype_distribution: Array<{ qtype: QuestionBankQType; count: number }>;
  recent_questions: Array<{
    id: string;
    course_id: string;
    course_code: string;
    course_title: string;
    qtype: QuestionBankQType;
    bloom_level: number | null;
    default_marks: string;
    difficulty: number | null;
    is_active: boolean;
    body_preview: string;
    co_code: string | null;
    pi_code: string | null;
  }>;
  lookups: {
    departments: Array<{ id: string; code: string; name: string }>;
    programs: Array<{ id: string; department_id: string; department_code: string; code: string; name: string; level: string }>;
    courses: Array<{
      id: string;
      department_id: string;
      department_code: string;
      code: string;
      title: string;
      course_kind: string;
      credits: string;
      is_active: boolean;
    }>;
    terms: Array<{ id: string; name: string; seq: number; academic_year_label: string }>;
    offerings: Array<{
      id: string;
      course_id: string;
      course_code: string;
      course_title: string;
      term_id: string;
      term_name: string;
      academic_year_label: string;
      section_name: string | null;
      status: string;
    }>;
    syllabus_units: Array<{ id: string; course_id: string; course_code: string; seq: number; title: string }>;
    course_outcomes: Array<{
      id: string;
      course_id: string;
      course_code: string;
      code: string;
      statement: string;
      bloom_level: number | null;
    }>;
    performance_indicators: Array<{
      id: string;
      po_id: string;
      po_code: string;
      program_id: string;
      code: string;
      statement: string;
    }>;
    exam_papers: Array<{
      id: string;
      exam_id: string;
      exam_name: string;
      exam_category: string;
      exam_mode: string;
      exam_status: string;
      offering_id: string;
      course_id: string;
      course_code: string;
      course_title: string;
      term_name: string;
      duration_min: number | null;
      max_marks: string;
      pass_marks: string | null;
      sets_count: number;
    }>;
    employees: Array<{ id: string; employee_code: string; designation: string; full_name: string }>;
    templates: Array<{ id: string; name: string; orientation: string; is_default: boolean }>;
  };
}

export interface QuestionRecord {
  id: string;
  course_id: string;
  course_code?: string;
  course_title?: string;
  department_id?: string;
  department_code?: string;
  unit_id: string | null;
  unit_seq?: number | null;
  unit_title?: string | null;
  co_id: string | null;
  co_code?: string | null;
  co_statement?: string | null;
  pi_id: string | null;
  pi_code?: string | null;
  pi_statement?: string | null;
  bloom_level: number | null;
  bloom_label?: string | null;
  qtype: QuestionBankQType;
  body: string;
  options: any;
  answer_key: any;
  default_marks: string;
  difficulty: number | null;
  created_by: string | null;
  created_by_name?: string | null;
  explanation: string | null;
  image_file_id: string | null;
  image_file_name?: string | null;
  image_px: { width?: number; height?: number } | null;
  is_active: boolean;
  paper_sets_count?: number;
  published_papers_count?: number;
  is_locked_by_published_paper?: boolean;
  can_hard_delete?: boolean;
}

export interface PaperSetRecord {
  id: string;
  paper_id: string;
  label: string;
  exam_id?: string;
  exam_name?: string;
  exam_category?: string;
  exam_mode?: string;
  exam_status?: string;
  is_published?: boolean;
  offering_id?: string;
  course_id?: string;
  course_code?: string;
  course_title?: string;
  department_id?: string;
  department_code?: string;
  term_name?: string;
  duration_min?: number | null;
  max_marks?: string;
  pass_marks?: string | null;
  question_count?: number;
  allocated_marks?: string;
  co_marks_breakdown?: Array<{ co_code: string; marks: string }>;
  bloom_marks_breakdown?: Array<{ bloom_label: string; marks: string }>;
  questions?: PaperQuestionRecord[];
}

export interface PaperQuestionRecord {
  set_id: string;
  set_label?: string;
  paper_id?: string;
  exam_name?: string;
  exam_status?: string;
  is_published?: boolean;
  question_id: string;
  seq: number;
  marks: string;
  course_id?: string;
  course_code?: string;
  course_title?: string;
  qtype?: QuestionBankQType;
  body?: string;
  options?: any;
  answer_key?: any;
  explanation?: string | null;
  bloom_level?: number | null;
  bloom_label?: string | null;
  difficulty?: number | null;
  is_active?: boolean;
  co_code?: string | null;
  pi_code?: string | null;
  unit_seq?: number | null;
  image_file_id?: string | null;
  image_file_name?: string | null;
  image_px?: { width?: number; height?: number } | null;
}

export interface QuestionBankInstituteLoginUrlResponse {
  institution: {
    code: string;
    name: string;
    type: string;
    short_name: string;
    institute_code: string | null;
    website: string | null;
  };
  domains: Array<{ hostname: string; is_primary: boolean }>;
  primary_hostname: string;
  urls: {
    institute_login_url: string;
    question_bank_portal_url: string;
    forgot_password_portal_url: string;
  };
  mobile_institution_code: string;
  portal_settings: {
    login_banner_title: string;
    login_instructions: string;
    paper_setter_notice: string;
    support_email: string;
    support_phone: string;
    show_mobile_institution_code: boolean;
  };
  updated_at_ist: string | null;
  bank_summary: {
    total_questions: number;
    active_questions: number;
    courses_covered: number;
    total_paper_sets: number;
    published_paper_sets: number;
    total_paper_questions: number;
  };
  course_readiness: Array<{
    course_id: string;
    course_code: string;
    course_title: string;
    department_code: string;
    active_questions: number;
    paper_sets_count: number;
    paper_questions_count: number;
  }>;
}

export interface QuestionBankForgotPasswordWorkspaceResponse {
  policy: {
    otp_expiry_minutes: number;
    max_attempts: number;
    channels: string[];
    revoke_active_sessions_on_reset: boolean;
    notify_admin_on_paper_setter_reset: boolean;
  };
  policy_updated_at_ist: string | null;
  paper_setters: Array<{
    user_id: string;
    username: string;
    status: string;
    full_name: string;
    email: string | null;
    phone: string | null;
    employee_id: string;
    employee_code: string;
    designation: string;
    department_code: string | null;
    questions_authored: number;
    paper_sets_contributed: number;
    paper_questions_contributed: number;
    last_login_at_ist: string | null;
  }>;
  recent_challenges: Array<{
    id: string;
    purpose: string;
    target_masked: string;
    attempts: number;
    expires_at_ist: string | null;
    verified_at_ist: string | null;
    status: 'verified' | 'expired' | 'pending';
  }>;
}
