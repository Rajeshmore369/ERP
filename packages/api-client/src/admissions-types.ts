export interface AdmissionsDashboardResponse {
  kpis: {
    total_students: number;
    active_students: number;
    cancelled_students: number;
    locked_students: number;
    lateral_students: number;
    total_intake_seats: number;
    seat_fill_pct: number;
    enquiry_responses: number;
    application_responses: number;
    converted_students: number;
    merit_lists: number;
    shortlisted_entries: number;
    verified_docs: number;
    pending_docs: number;
    pending_profile_requests: number;
  };
  programBreakdown: Array<{
    id: string;
    program_id: string;
    program_code: string;
    program_name: string;
    academic_year_label: string;
    seats: number;
    admitted: number;
    remaining: number;
    fill_pct: number;
    allow_override: boolean;
  }>;
  categoryBreakdown: Array<{ category: string; count: number }>;
  genderBreakdown: Array<{ gender: string; count: number }>;
}

export interface AdmissionRegisteredStudentItem {
  id: string;
  person_id: string;
  admission_no: string;
  grn_no: string | null;
  prn: string | null;
  erp_id: string | null;
  abc_id: string | null;
  first_name: string;
  last_name: string | null;
  display_name: string;
  regional_name: string | null;
  blood_group: string | null;
  gender: string | null;
  email: string | null;
  phone: string | null;
  nationality: string | null;
  domicile_state: string | null;
  category: string | null;
  status: string;
  roll_no: string | null;
  serial_no: number | null;
  is_login_locked: boolean;
  program_id?: string | null;
  program_code?: string | null;
  program_name?: string | null;
  section_id?: string | null;
  section_name?: string | null;
  parent_app_downloaded?: boolean;
  has_fee_structure?: boolean;
  admitted_on_ist?: string | null;
  primary_guardian?: Record<string, any> | null;
}

export interface AdmissionIntakeCapacityItem {
  id: string;
  academic_year_id: string;
  academic_year_label: string;
  program_id: string;
  program_code: string;
  program_name: string;
  category_id: string | null;
  category_label: string | null;
  seats: number;
  admitted_count: number;
  remaining_seats: number;
  fill_pct: number;
  allow_override: boolean;
}

export interface AdmissionFormDefinitionItem {
  id: string;
  purpose: 'admission_enquiry' | 'generic';
  title: string;
  audience: string;
  category_id: string | null;
  category_name?: string | null;
  public_slug: string | null;
  require_otp: boolean;
  fee_amount: string | null;
  confirmation_message: string | null;
  status: string;
  is_active: boolean;
  schema: Record<string, any>;
  total_responses?: number;
  active_responses?: number;
  registered_count?: number;
}

export interface AdmissionFormResponseItem {
  id: string;
  form_id: string;
  form_title: string;
  applicant_display_name: string;
  answers: Record<string, any>;
  status: string;
  status_id: string | null;
  amount_due: string | null;
  evaluated_score: string | null;
  student_id: string | null;
  admission_no?: string | null;
  registration_status: 'registered' | 'unregistered';
  parent_group_code?: string | null;
  parent_group_name?: string | null;
  is_active: boolean;
  submitted_at_ist: string | null;
}

export interface AdmissionMeritListItem {
  id: string;
  program_id: string;
  program_code: string;
  program_name: string;
  academic_year_id: string;
  academic_year_label: string;
  round: number;
  category: string | null;
  rule: Record<string, any>;
  status: 'draft' | 'published' | 'closed';
  entry_count?: number;
}

export interface AdmissionProfileTemplateItem {
  id: string;
  applies_to: 'student' | 'employee';
  name: string;
  fields: Record<string, any>;
  assigned_count?: number;
}

export interface AdmissionProfileChangeRequestItem {
  id: string;
  person_id: string;
  person_name?: string;
  admission_no?: string | null;
  changes: Record<string, any>;
  status: 'pending' | 'approved' | 'rejected';
  created_at_ist?: string | null;
}

export interface AdmissionPersonDocumentItem {
  id: string;
  person_id: string;
  person_name?: string;
  admission_no?: string | null;
  document_type_id: string | null;
  document_type_label?: string | null;
  title: string;
  file_id: string;
  file_name?: string;
  status: 'requested' | 'uploaded' | 'verified' | 'rejected';
  remarks: string | null;
  verified_at_ist?: string | null;
  download_url?: string;
}
