export type TimetableSessionType = 'lecture' | 'practical' | 'tutorial' | 'revision' | 'extra';
export type TimetableSessionKind = 'lecture' | 'tutorial' | 'revision' | 'recess' | 'practical' | 'extra';
export type TimetableSessionStatus = 'scheduled' | 'completed' | 'cancelled' | 'inactive';

export type AcademicRuleCode =
  | 'restrict_add_session'
  | 'restrict_add_tutorial'
  | 'restrict_add_revision'
  | 'block_all_session_edits'
  | 'block_session_update'
  | 'block_learner_attendance'
  | 'lock_after_complete'
  | 'restrict_overlap'
  | 'restrict_multiple_faculty_edit'
  | 'backdated_attendance_days'
  | 'auto_syllabus_selection'
  | 'attendance_edit_window_hours';

export interface TimetableSlotRecord {
  id: string;
  offering_id: string;
  course_id?: string;
  course_code: string;
  course_title: string;
  course_kind?: string;
  department_code?: string;
  term_id?: string;
  term_name?: string;
  section_name: string | null;
  weekday: number;
  weekday_label: string;
  starts_at: string;
  ends_at: string;
  room: string | null;
  employee_id: string | null;
  employee_code: string | null;
  faculty_name: string | null;
}

export interface ClassSessionTopicSummary {
  topic_id: string;
  title: string;
  seq: number;
  unit_id?: string;
  unit_title?: string;
  is_covered?: boolean;
}

export interface SessionMaterialRecord {
  id: string;
  session_id: string;
  offering_id?: string;
  course_code?: string;
  course_title?: string;
  held_on?: string;
  held_on_ddmmyyyy?: string | null;
  title: string;
  file_id: string | null;
  file_name?: string | null;
  mime_type?: string | null;
  size_bytes?: number | null;
  url: string | null;
  uploaded_by: string | null;
  uploaded_by_name?: string | null;
  uploaded_at: string;
  uploaded_at_ist?: string | null;
}

export interface ClassSessionRecord {
  id: string;
  offering_id: string;
  course_id?: string;
  course_code: string;
  course_title: string;
  course_kind?: string;
  department_code?: string;
  term_name?: string;
  section_name: string | null;
  employee_id: string;
  employee_code: string | null;
  faculty_name: string | null;
  owner_employee_id: string | null;
  owner_faculty_name: string | null;
  session_type: TimetableSessionType;
  kind: TimetableSessionKind;
  held_on: string;
  held_on_ddmmyyyy: string | null;
  starts_at: string | null;
  ends_at: string | null;
  duration_minutes: number;
  duration_hours: string;
  room: string | null;
  teaching_method: string | null;
  online_link: string | null;
  remarks: string | null;
  offering_batch_id: string | null;
  batch_name: string | null;
  status: TimetableSessionStatus;
  completed_at: string | null;
  completed_at_ist: string | null;
  cancelled_reason: string | null;
  topics: ClassSessionTopicSummary[];
  materials_count: number;
  attendance_count: number;
  materials?: SessionMaterialRecord[];
}

export interface AcademicRuleCatalogItem {
  id: string | null;
  program_id: string | null;
  rule_code: AcademicRuleCode;
  label: string;
  description: string;
  is_enabled: boolean;
  effective_scope?: 'program' | 'institution' | 'default';
  scope?: 'program' | 'institution' | 'default';
  value: Record<string, any> | null;
}

export interface SessionRequestRecord {
  id: string;
  offering_id: string;
  course_code: string;
  course_title: string;
  section_name: string | null;
  term_name: string | null;
  requested_by: string;
  requested_by_code: string | null;
  requested_by_name: string | null;
  kind: string;
  details: Record<string, any>;
  requested_date_ddmmyyyy: string | null;
  status: 'pending' | 'approved' | 'declined';
  decided_by: string | null;
  decided_by_name: string | null;
  decided_at: string | null;
  decided_at_ist: string | null;
  workflow_instance_id: string | null;
  created_session_id?: string | null;
}

export interface SessionTransferRequestRecord {
  id: string;
  session_id: string;
  offering_id: string;
  course_code: string;
  course_title: string;
  section_name: string | null;
  held_on: string;
  held_on_ddmmyyyy: string | null;
  starts_at: string | null;
  ends_at: string | null;
  room: string | null;
  from_employee_id: string;
  from_faculty_name: string;
  to_employee_id: string;
  to_faculty_name: string;
  leave_request_id: string | null;
  reason: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  responded_at: string | null;
  responded_at_ist: string | null;
  created_at: string | null;
  created_at_ist: string | null;
}

export interface TimetableOverviewResponse {
  kpis: {
    total_slots: number;
    total_sessions: number;
    scheduled_sessions: number;
    completed_sessions: number;
    cancelled_sessions: number;
    lecture_sessions: number;
    tutorial_sessions: number;
    revision_sessions: number;
    practical_sessions: number;
    sessions_with_topics: number;
    total_study_materials: number;
    pending_session_requests: number;
    pending_transfer_requests: number;
    total_scheduled_hours: string;
    total_completed_hours: string;
    enabled_rules_count: number;
  };
  effective_rules: AcademicRuleCatalogItem[];
  update_verification: {
    all_checks_healthy: boolean;
    confirmed_resolved: boolean;
    confirmed_by_name: string | null;
    confirmed_at_ist: string | null;
    notes: string | null;
    checks: Array<{ code: string; label: string; passed: boolean; detail: string }>;
  };
  lookups: {
    academic_years: Array<{ id: string; label: string; starts_on: string | null; ends_on: string | null; is_current: boolean }>;
    terms: Array<{ id: string; academic_year_id: string; academic_year_label: string; name: string; seq: number; starts_on: string | null; ends_on: string | null }>;
    departments: Array<{ id: string; code: string; name: string }>;
    programs: Array<{ id: string; department_id: string; department_code: string; code: string; name: string; level: string }>;
    offerings: Array<{
      id: string;
      course_id: string;
      course_code: string;
      course_title: string;
      course_kind: string;
      is_elective: boolean;
      department_id: string;
      department_code: string;
      term_id: string;
      term_name: string;
      term_starts_on: string | null;
      term_ends_on: string | null;
      section_id: string | null;
      section_name: string | null;
      program_id: string | null;
      program_code: string | null;
      status: string;
      primary_employee_id: string | null;
      primary_faculty_name: string | null;
      batches: Array<{ id: string; name: string }>;
    }>;
    employees: Array<{ id: string; employee_code: string; designation: string; department_id: string | null; department_code: string | null; full_name: string }>;
    teaching_methodologies: Array<{ id: string; code: string | null; label: string; sort_order: number; is_active: boolean }>;
  };
  templates: Array<{ id: string; name: string; orientation?: string; body_html?: string; is_default?: boolean }>;
}

export interface TimetableCalendarViewResponse {
  view: 'month' | 'week' | 'day';
  anchor_date: string;
  anchor_date_ddmmyyyy: string | null;
  window_start: string;
  window_end: string;
  window_start_ddmmyyyy: string | null;
  window_end_ddmmyyyy: string | null;
  total_sessions: number;
  sessions: ClassSessionRecord[];
  calendar_events: Array<{ id: string; title: string; kind: string; starts_on: string; ends_on: string }>;
  days: Array<{
    date: string;
    date_ddmmyyyy: string;
    weekday: number;
    weekday_label: string;
    events: Array<{ id: string; title: string; kind: string }>;
    sessions: ClassSessionRecord[];
  }>;
}

export interface FacultyTeachingHoursReportResponse {
  summary: {
    faculty_evaluated: number;
    total_sessions: number;
    total_scheduled_hours: string;
    total_completed_hours: string;
  };
  faculty: Array<{
    employee_id: string;
    employee_code: string;
    faculty_name: string;
    designation: string | null;
    department_code: string;
    department_name: string;
    courses_taught_count: number;
    total_sessions: number;
    completed_sessions: number;
    lecture_sessions: number;
    lecture_hours: string;
    tutorial_sessions: number;
    tutorial_hours: string;
    revision_sessions: number;
    revision_hours: string;
    practical_sessions: number;
    practical_hours: string;
    total_scheduled_hours: string;
    total_completed_hours: string;
    topics_covered_count: number;
    materials_uploaded_count: number;
  }>;
}

export interface EnhancedAttendanceReportResponse {
  summary: {
    planned_sessions: number;
    completed_sessions: number;
    attendance_marked_sessions: number;
    pending_attendance_sessions: number;
    total_attendance_marks: number;
    present_count: number;
    absent_count: number;
    leave_count: number;
    excused_count: number;
    overall_attendance_percentage: string;
    learner_attendance_blocked: boolean;
  };
  offerings: Array<{
    offering_id: string;
    course_code: string;
    course_title: string;
    course_kind: string;
    department_code: string;
    term_name: string;
    section_name: string | null;
    faculty_names: string;
    registered_students: number;
    planned_sessions: number;
    completed_sessions: number;
    attendance_marked_sessions: number;
    pending_attendance_sessions: number;
    total_marks: number;
    present_count: number;
    absent_count: number;
    leave_count: number;
    excused_count: number;
    topics_covered_count: number;
    attendance_percentage: string;
  }>;
  session_register: Array<Record<string, any>>;
}
