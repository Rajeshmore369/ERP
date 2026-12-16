export type LmsVisibilityOption = 'institute' | 'public' | 'global';

export type LmsContentKindOption =
  | 'audio'
  | 'video'
  | 'document'
  | 'file'
  | 'link'
  | 'url'
  | 'quiz'
  | 'test'
  | 'assignment'
  | 'live_class';

export type LmsApprovalStatusOption =
  | 'draft'
  | 'in_progress'
  | 'pending'
  | 'approved'
  | 'change_requested';

export type LmsReportCodeOption =
  | 'academic_year_course_count'
  | 'individual_instructor_course'
  | 'public_global_courses'
  | 'collaboration_institute_faculty'
  | 'collaboration_other_faculty'
  | 'collaboration_institute_summary'
  | 'class_wise_student_completion'
  | 'student_learning_list'
  | 'instructor_learning_count'
  | 'instructor_learning_list'
  | 'course_discussion_count'
  | 'course_discussion_list'
  | 'individual_course_discussion'
  | 'addon_certificate_programs'
  | 'global_courses_my_learners'
  | 'learners_by_course_id';

export interface LmsContentItemRecord {
  id: string;
  module_id: string;
  seq: number;
  kind: LmsContentKindOption;
  display_kind?: string;
  title: string;
  file_id: string | null;
  file_name?: string | null;
  mime_type?: string | null;
  size_bytes?: string | null;
  url: string | null;
  exam_paper_id: string | null;
  approval_status: LmsApprovalStatusOption;
  is_live_for_learners?: boolean;
  questions_count?: number;
  latest_review?: Record<string, any> | null;
  test_paper?: Record<string, any> | null;
}

export interface LmsModuleUnitRecord {
  id: string;
  lms_course_id: string;
  seq: number;
  title: string;
  contents?: LmsContentItemRecord[];
  syllabus_links?: Array<Record<string, any>>;
}

export interface LmsCourseRecord {
  id: string;
  offering_id: string | null;
  title: string;
  description: string | null;
  owner_id: string;
  owner_name?: string;
  owner_code?: string;
  department_name?: string;
  is_published: boolean;
  visibility: LmsVisibilityOption;
  public_slug: string | null;
  public_url?: string;
  qr_svg?: string | null;
  self_enrol: boolean;
  certificate_template_id: string | null;
  certificate_template_name?: string | null;
  config: Record<string, any>;
  units_count?: number;
  contents_count?: number;
  learners_count?: number;
  avg_rating?: string;
  modules?: LmsModuleUnitRecord[];
  linked_syllabus_units?: Array<Record<string, any>>;
  collaborators?: Array<Record<string, any>>;
  inactive_learners?: Array<Record<string, any>>;
}

export interface LmsEnrollmentRecord {
  id: string;
  lms_course_id: string;
  course_title?: string;
  person_id: string | null;
  external_learner_id: string | null;
  learner_name: string;
  learner_email: string;
  learner_kind: 'student' | 'instructor' | 'global' | 'institute';
  progress_pct: string;
  points: number;
  completed_at: string | null;
  completed_on_display?: string;
  certificate_file_id: string | null;
  certificate_file_name?: string | null;
}

export interface LmsCollaborationRequestRecord {
  id: string;
  direction?: 'sender' | 'receiver';
  sender_institution_id: string;
  sender_institution_code?: string;
  sender_institution_name?: string;
  receiver_institution_id: string;
  receiver_institution_code?: string;
  receiver_institution_name?: string;
  lms_course_id: string;
  course_title?: string;
  status: 'pending' | 'approved' | 'declined';
  requested_by: string | null;
  decided_by: string | null;
  created_at: string;
  decided_at: string | null;
  created_on_display?: string;
  decided_on_display?: string;
}

export interface LmsEmployeeLearningRecord {
  id: string;
  lms_course_id: string;
  course_title: string;
  is_platform_product_training: boolean;
  person_id: string;
  employee_name: string;
  employee_code: string;
  department_name: string;
  instructor_id: string | null;
  instructor_name: string | null;
  due_on: string | null;
  due_on_display: string;
  last_reminded_at: string | null;
  last_reminded_display: string;
  enrollment_id: string | null;
  progress_pct: string;
  points: number;
  first_attempt_score: string | null;
  second_attempt_score: string | null;
  third_attempt_score: string | null;
  completed_on_display: string;
}

export interface LmsDashboardResponse {
  kpis: Record<string, any>;
  sections: {
    my_courses: LmsCourseRecord[];
    my_learnings: Array<Record<string, any>>;
    public_courses: LmsCourseRecord[];
    global_courses: LmsCourseRecord[];
    institute_courses: LmsCourseRecord[];
  };
  security_compliance: {
    student_side: { status: string; controls: string[] };
    faculty_side: { status: string; controls: string[] };
  };
  tutorial_steps: Array<{ step: number; title: string; detail: string }>;
  supported_formats: Record<string, any>;
  page_numbering_notice: string;
  report_catalog: Array<{
    code: LmsReportCodeOption;
    title: string;
    description: string;
    columns: string[];
  }>;
  lookups: Record<string, any>;
}
