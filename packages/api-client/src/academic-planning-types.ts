export interface AcademicPlanningOverviewResponse {
  kpis: {
    active_courses: number;
    total_offerings: number;
    total_sessions: number;
    completed_sessions: number;
    beyond_syllabus_topics: number;
    approved_student_leaves: number;
    pending_student_leaves: number;
    pending_transfers: number;
    processed_biometric_punches: number;
    active_notification_rules: number;
    active_polls: number;
    overall_attendance_pct: string;
  };
  settings: {
    faculty_webapp_version: string;
    syllabus_selection_mode: 'manual' | 'automatic';
    student_name_format: string;
    attendance_report_remarks: string;
    count_approved_leave_as_attended: boolean;
    allow_faculty_calendar_overlap: boolean;
    biometric_session_config: {
      enabled: boolean;
      early_grace_minutes: number;
      late_grace_minutes: number;
    };
    sms_schedule_config: {
      enabled: boolean;
      cron: string;
      send_to_parent: boolean;
      send_to_student: boolean;
    };
  };
  lookups: Record<string, any[]>;
  templates: Array<Record<string, any>>;
}

export interface AcademicPlanningCourseDashboardResponse {
  offering: {
    id: string;
    course_id: string;
    course_code: string;
    course_title: string;
    course_kind: string;
    credits: string;
    is_elective: boolean;
    is_experiential: boolean;
    term_id: string;
    term_name: string;
    section_id: string | null;
    section_name: string | null;
    program_id: string | null;
    status: string;
    syllabus_edit_open: boolean;
  };
  units: Array<Record<string, any>>;
  course_outcomes: Array<Record<string, any>>;
  program_outcomes: Array<Record<string, any>>;
  co_po_mappings: Array<Record<string, any>>;
  co_po_average_strength: string;
  learning_outcomes: Array<Record<string, any>>;
  course_objectives: Array<Record<string, any>>;
  learning_objectives: Array<Record<string, any>>;
  intellectual_skills: Array<Record<string, any>>;
  motor_skills: Array<Record<string, any>>;
  students: Array<Record<string, any>>;
}

export interface AcademicPlanningAttendanceMatrixResponse {
  offering: {
    id: string;
    course_code: string;
    course_title: string;
    term_name: string;
    section_name: string | null;
  };
  configuration_remarks: string;
  total_sessions: number;
  completed_sessions: number;
  blank_attendance_sessions: number;
  sessions: Array<Record<string, any>>;
  students: Array<Record<string, any>>;
}

export interface StudentAcademicPlanningPortalResponse {
  student_id: string | null;
  outcome_visibility: { show_co_to_students: boolean; show_lo_to_students: boolean };
  summary: {
    total_marked_sessions: number;
    present_sessions: number;
    leave_sessions: number;
    absent_sessions: number;
    total_percentage: string;
  };
  day_wise_calendar: Array<Record<string, any>>;
  sessions_stream: Array<Record<string, any>>;
  polls: Array<Record<string, any>>;
  leaves: Array<Record<string, any>>;
}

export interface ParentAcademicPlanningPortalResponse {
  ward_student_id: string | null;
  average_attendance_percentage: string;
  attendance_summary: Record<string, any>;
  day_wise_calendar: Array<Record<string, any>>;
  student_classes: Array<Record<string, any>>;
}
