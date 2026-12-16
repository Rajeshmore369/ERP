export type PeerPostScopeOption = 'local' | 'global';

export interface PeerLearningSettingsRecord {
  allow_global_posts: boolean;
  allow_student_file_attachments: boolean;
  max_attachments_per_post: number;
  accepted_answer_points: number;
  approved_session_points: number;
  faculty_help_note: string;
  student_help_note: string;
}

export interface PeerAnswerRecord {
  id: string;
  post_id: string;
  author_user_id: string;
  author_name: string;
  author_role: 'faculty' | 'student' | 'staff';
  body: string;
  is_accepted: boolean;
  upvotes: number;
  created_at: string;
  post_title?: string;
  post_scope?: PeerPostScopeOption;
  course_code?: string | null;
  is_mine?: boolean;
}

export interface PeerPostRecord {
  id: string;
  author_user_id: string;
  author_name: string;
  author_role: 'faculty' | 'student' | 'staff';
  scope: PeerPostScopeOption;
  course_id: string | null;
  course_code?: string | null;
  course_title?: string | null;
  department_name?: string | null;
  title: string;
  body: string;
  file_ids: string[];
  attachments?: Array<{ id: string; file_name: string; mime_type: string; size_bytes: string }>;
  is_active: boolean;
  created_at: string;
  answers_count?: number;
  has_accepted_answer?: boolean;
  total_upvotes?: number;
  is_mine?: boolean;
  can_accept_answers?: boolean;
  answers?: PeerAnswerRecord[];
}

export interface PeerSessionAttendeeRecord {
  session_id: string;
  student_id: string;
  student_name?: string;
  admission_no?: string;
  session_topic?: string;
  held_at?: string;
  rating: number | null;
}

export interface PeerSessionRecord {
  id: string;
  offering_id: string | null;
  tutor_student_id: string;
  tutor_name?: string;
  tutor_admission_no?: string;
  course_code?: string | null;
  course_title?: string | null;
  topic: string;
  held_at: string;
  approved_by: string | null;
  approved_by_name?: string | null;
  attendees_count?: number;
  avg_rating?: string;
  attendees?: PeerSessionAttendeeRecord[];
  workflow?: Record<string, any> | null;
}

export interface PeerLearningOverviewResponse {
  actor: {
    user_id: string | null;
    employee_id: string | null;
    student_id: string | null;
    display_name: string;
    role_kind: 'admin' | 'faculty' | 'student' | 'staff';
    is_college_admin: boolean;
  };
  kpis: {
    total_posts: number;
    active_posts: number;
    local_posts: number;
    global_posts: number;
    answered_posts: number;
    unanswered_posts: number;
    resolved_posts: number;
    total_answers: number;
    accepted_answers: number;
    total_upvotes: number;
    total_sessions: number;
    approved_sessions: number;
    pending_sessions: number;
    total_attendees: number;
    avg_session_rating: string;
  };
  my_summary: {
    my_posts_count: number;
    my_answers_count: number;
    my_accepted_answers_count: number;
    my_tutoring_sessions_count: number;
  };
  settings: PeerLearningSettingsRecord;
  templates: Array<Record<string, any>>;
  top_contributors: Array<Record<string, any>>;
  lookups: {
    courses: Array<{ id: string; code: string; title: string; department_id?: string; department_name?: string }>;
    offerings: Array<{ id: string; course_code: string; course_title: string; term_name?: string; section_name?: string }>;
    students: Array<{ id: string; admission_no: string; name: string }>;
    employees: Array<{ id: string; employee_code: string; name: string }>;
    departments: Array<{ id: string; code: string; name: string }>;
  };
}
