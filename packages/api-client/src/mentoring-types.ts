export type MentoringQuestionKind = 'text' | 'choice' | 'rating';
export type MentoringGuidelineKind = 'rule' | 'guideline';
export type MenteeTransferStatus = 'requested' | 'approved' | 'declined';

export interface MentoringSettingsRecord {
  custom_header_html: string;
  custom_footer_html: string;
  show_mentor_signature: boolean;
  mentor_signature_label: string;
  hod_signature_label: string;
  principal_signature_label: string;
  mentor_signature_file_id: string | null;
  mentor_signature_file?: {
    id: string;
    file_name: string;
    mime_type: string;
    size_bytes: string;
  } | null;
  order_mentees_by_serial_no: boolean;
  show_inactive_mentees_on_dashboard: boolean;
  require_transfer_approval: boolean;
}

export interface MentorOverviewRecord {
  mentor_id: string;
  employee_code: string;
  designation: string | null;
  staff_type: string;
  department_id: string | null;
  department_code: string;
  department_name: string;
  mentor_name: string;
  email: string | null;
  phone: string | null;
  active_mentees_count: number;
  inactive_mentees_count: number;
  meetings_count: number;
  pending_transfers_count: number;
}

export interface MentorAssignmentRecord {
  id: string;
  mentor_id: string;
  mentor_code?: string;
  mentor_designation?: string | null;
  mentor_name?: string;
  mentor_department_code?: string;
  mentor_department_name?: string;
  student_id: string;
  admission_no?: string;
  roll_no?: string | null;
  serial_no?: number | null;
  student_name?: string;
  student_email?: string | null;
  student_phone?: string | null;
  section_id?: string | null;
  section_name?: string | null;
  term_id?: string | null;
  term_name?: string | null;
  program_id?: string | null;
  program_code?: string | null;
  program_name?: string | null;
  from_date: string;
  to_date: string | null;
  from_date_ddmmyyyy?: string;
  to_date_ddmmyyyy?: string;
  is_active: boolean;
  meetings_count?: number;
  attended_meetings_count?: number;
}

export interface MentoringParticipantRecord {
  meeting_id: string;
  student_id: string;
  attended: boolean;
  mentee_feedback: string | null;
  admission_no?: string;
  roll_no?: string | null;
  serial_no?: number | null;
  student_name?: string;
  student_email?: string | null;
  section_name?: string | null;
  program_code?: string | null;
  agenda?: string;
  held_at?: string;
  held_at_ddmmyyyy?: string;
}

export interface MentoringQuestionRecord {
  id: string;
  body: string;
  kind: MentoringQuestionKind;
  options: any;
  is_active: boolean;
  responses_count?: number;
  meetings_count?: number;
}

export interface MentoringResponseRecord {
  meeting_id: string;
  question_id: string;
  student_id: string;
  response: string | null;
  mentor_reply: string | null;
  question_body?: string;
  question_kind?: MentoringQuestionKind;
  question_options?: any;
  meeting_agenda?: string;
  held_at?: string;
  held_at_ddmmyyyy?: string;
  admission_no?: string;
  serial_no?: number | null;
  student_name?: string;
}

export interface MentoringMeetingRecord {
  id: string;
  mentor_id: string;
  mentor_code?: string;
  mentor_designation?: string | null;
  mentor_name?: string;
  department_code?: string;
  department_name?: string;
  term_id?: string | null;
  term_name?: string | null;
  agenda: string;
  held_at: string;
  held_at_ddmmyyyy?: string;
  held_at_ist?: string;
  remarks: string | null;
  meeting_link: string | null;
  file_ids: string[];
  question_ids: string[];
  attachments?: Array<{
    id: string;
    file_name: string;
    mime_type: string;
    size_bytes: string;
    download_url: string;
  }>;
  attachments_count?: number;
  participants?: MentoringParticipantRecord[];
  participants_count?: number;
  attended_count?: number;
  absent_count?: number;
  questions?: MentoringQuestionRecord[];
  questions_count?: number;
  responses?: MentoringResponseRecord[];
  responses_count?: number;
}

export interface MentoringGuidelineRecord {
  id: string;
  kind: MentoringGuidelineKind;
  title: string;
  body: string | null;
  file_id: string | null;
  file_name?: string | null;
  mime_type?: string | null;
  size_bytes?: string | null;
  download_url?: string | null;
}

export interface MenteeTransferRecord {
  id: string;
  student_id: string;
  admission_no?: string;
  serial_no?: number | null;
  roll_no?: string | null;
  student_name?: string;
  section_name?: string | null;
  program_code?: string | null;
  from_mentor_id: string;
  from_mentor_code?: string;
  from_mentor_name?: string;
  to_mentor_id: string;
  to_mentor_code?: string;
  to_mentor_name?: string;
  status: MenteeTransferStatus;
  reason?: string | null;
  requested_at: string;
  requested_at_ddmmyyyy?: string;
  requested_at_ist?: string;
  decided_at: string | null;
  decided_at_ddmmyyyy?: string | null;
  decided_at_ist?: string | null;
  workflow_instance_id?: string | null;
  workflow_status?: string | null;
}

export interface Mentee360DomainSection<T = any> {
  module_code: string;
  enabled: boolean;
  code?: string;
  message?: string;
  data: T | null;
}

export interface Mentee360ViewResponse {
  profile: Record<string, any>;
  module_switches: Record<string, boolean>;
  mentoring: {
    current_mentor: MentorAssignmentRecord | null;
    previous_mentors: MentorAssignmentRecord[];
    all_mentor_assignments: MentorAssignmentRecord[];
    transfer_history: Array<Record<string, any>>;
    meetings: Array<Record<string, any>>;
    responses: Array<Record<string, any>>;
    summary: {
      total_meetings: number;
      attended_meetings: number;
      responses_submitted: number;
      previous_mentors_count: number;
    };
  };
  interview_details: Mentee360DomainSection;
  consent_declaration: Mentee360DomainSection;
  attendance: Mentee360DomainSection;
  exam: Mentee360DomainSection;
  results: Mentee360DomainSection;
  assignments: Mentee360DomainSection;
  library: Mentee360DomainSection;
  lms: Mentee360DomainSection;
  events: Mentee360DomainSection;
  feedback: Mentee360DomainSection;
  fees: Mentee360DomainSection;
}

export interface MentoringOverviewResponse {
  actor: {
    user_id: string | null;
    employee_id: string | null;
    student_id: string | null;
    display_name: string;
    role_kind: 'admin' | 'faculty' | 'student' | 'staff';
    is_college_admin: boolean;
  };
  kpis: {
    active_mentors: number;
    total_teaching_faculty: number;
    active_mentees: number;
    inactive_mentees: number;
    unassigned_students: number;
    total_meetings: number;
    total_participations: number;
    attended_participations: number;
    attendance_rate_pct: string;
    active_questions: number;
    answered_responses: number;
    mentor_replied_count: number;
    rules_count: number;
    guidelines_count: number;
    pending_transfers: number;
  };
  recent_meetings: MentoringMeetingRecord[];
  department_summary: Array<Record<string, any>>;
  settings: MentoringSettingsRecord;
  templates: Array<Record<string, any>>;
  lookups: {
    departments: Array<{ id: string; code: string; name: string }>;
    programs: Array<{ id: string; department_id: string; code: string; name: string }>;
    academic_years: Array<{ id: string; label: string; is_current: boolean; starts_on: string; ends_on: string }>;
    terms: Array<{ id: string; academic_year_id: string; name: string; seq: number; academic_year_label: string }>;
    sections: Array<{
      id: string;
      name: string;
      term_id: string;
      term_name: string;
      program_id: string;
      program_code: string;
      program_name: string;
    }>;
    mentors: Array<Record<string, any>>;
    students: Array<Record<string, any>>;
    questions: MentoringQuestionRecord[];
  };
}
