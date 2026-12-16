export type OnlineCourseVisibilityOption = 'public' | 'global';

export interface OnlineCoursesPortalSettingsRecord {
  allow_public_signup: boolean;
  require_phone_on_signup: boolean;
  auto_issue_certificate_on_completion: boolean;
  min_password_length: number;
  catalogue_headline: string;
  catalogue_subtitle: string;
}

export interface OnlineCourseRecord {
  id: string;
  offering_id: string | null;
  title: string;
  description: string | null;
  owner_id: string;
  owner_name?: string;
  owner_email?: string;
  department_id?: string | null;
  department_name?: string | null;
  academic_course_code?: string | null;
  academic_course_title?: string | null;
  is_published: boolean;
  visibility: OnlineCourseVisibilityOption;
  public_slug: string | null;
  public_url: string;
  qr_svg?: string;
  self_enrol: boolean;
  certificate_template_id: string | null;
  certificate_template_name?: string | null;
  config: Record<string, any>;
  units_count?: number;
  contents_count?: number;
  external_learners_count?: number;
  completed_count?: number;
  certificates_count?: number;
  avg_rating?: string;
  modules?: Array<Record<string, any>>;
  external_enrollments?: OnlineCourseExternalEnrollmentRecord[];
}

export interface ExternalLearnerRecord {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  has_password: boolean;
  created_at: string;
  enrollments_count?: number;
  completed_count?: number;
  certificates_count?: number;
  total_points?: number;
  avg_progress_pct?: string;
  enrollments?: OnlineCourseExternalEnrollmentRecord[];
}

export interface OnlineCourseExternalEnrollmentRecord {
  id: string;
  lms_course_id: string;
  external_learner_id: string;
  learner_name: string;
  learner_email: string;
  learner_phone?: string | null;
  course_title: string;
  public_slug: string | null;
  visibility: OnlineCourseVisibilityOption;
  progress_pct: string;
  points: number;
  completed_at: string | null;
  certificate_file_id: string | null;
  certificate_file_name?: string | null;
}

export interface OnlineCoursesDashboardResponse {
  institution: { id: string; code: string; name: string };
  public_catalogue_url: string;
  kpis: {
    total_courses: number;
    published_courses: number;
    draft_courses: number;
    self_enrol_courses: number;
    global_courses: number;
    certificate_courses: number;
    total_external_learners: number;
    learners_with_login: number;
    new_learners_30d: number;
    total_external_enrollments: number;
    active_external_learners: number;
    completed_enrollments: number;
    in_progress_enrollments: number;
    avg_progress_pct: string;
    certificates_issued: number;
    total_points_awarded: number;
    avg_rating: string;
  };
  portal_settings: OnlineCoursesPortalSettingsRecord;
  featured_courses: OnlineCourseRecord[];
  recent_learners: ExternalLearnerRecord[];
  recent_enrollments: OnlineCourseExternalEnrollmentRecord[];
  templates: Array<Record<string, any>>;
  lookups: {
    employees: Array<{ id: string; employee_code: string; name: string; email: string; department_name?: string }>;
    offerings: Array<{ id: string; course_code: string; course_title: string; term_name?: string }>;
    institute_courses: Array<{ id: string; title: string; visibility: string; is_published: boolean }>;
    departments: Array<{ id: string; code: string; name: string }>;
    certificate_templates: Array<Record<string, any>>;
  };
}

export interface PublicCourseCatalogueResponse {
  institution: { id: string; code: string; name: string };
  portal_settings: OnlineCoursesPortalSettingsRecord;
  data: Array<Record<string, any>>;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PublicLearnerAuthResponse {
  token: string;
  learner: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    created_at: string;
  };
  enrolled_course?: Record<string, any> | null;
  summary?: {
    enrollments_count: number;
    completed_count: number;
    total_points: number;
  };
}
