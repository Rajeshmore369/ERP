export type EmployeeStaffType = 'teaching' | 'non_teaching' | 'technical' | 'supporting';

export interface EmployeeRecord {
  id: string;
  person_id: string;
  employee_code: string;
  department_id?: string | null;
  department_code?: string | null;
  department_name?: string | null;
  designation: string;
  designation_id?: string | null;
  designation_label?: string | null;
  salutation_id?: string | null;
  salutation_label?: string | null;
  employee_role_id?: string | null;
  employee_role_label?: string | null;
  appointment_type_id?: string | null;
  appointment_type_label?: string | null;
  staff_type: EmployeeStaffType;
  cadre?: string | null;
  employment_type?: string | null;
  joined_on?: string | null;
  joined_on_ist?: string | null;
  left_on?: string | null;
  left_on_ist?: string | null;
  reports_to_employee_id?: string | null;
  reports_to_name?: string | null;
  is_key_person: boolean;
  alt_otp_email?: string | null;
  pf_number?: string | null;
  custom_fields?: Record<string, any>;
  first_name: string;
  last_name?: string | null;
  full_name: string;
  gender?: string | null;
  date_of_birth?: string | null;
  date_of_birth_ist?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: {
    line1?: string;
    district?: string;
    taluka?: string;
    city?: string;
    state?: string;
    pincode?: string;
  } | null;
  user_id?: string | null;
  username?: string | null;
  user_status?: string | null;
  is_locked?: boolean;
  linked_institutes_count?: number;
}

export interface EmployeeRegistrationDashboardResponse {
  metrics: {
    total_employees: number;
    active_employees: number;
    relieved_employees: number;
    teaching_count: number;
    non_teaching_count: number;
    technical_count: number;
    supporting_count: number;
    key_persons_count: number;
    locked_accounts_count: number;
    linked_institutes_count: number;
  };
  departmentBreakdown: Array<{
    department_id: string;
    department_code: string;
    department_name: string;
    employee_count: number;
    teaching_count: number;
    non_academic_count: number;
  }>;
  pendingQueues: Record<string, number>;
  recentEmployees: Array<Partial<EmployeeRecord>>;
  accessibleSections: {
    canManageEmployees: boolean;
    canConfigureSettings: boolean;
    canApprovePolicies: boolean;
    canApproveRecruitment: boolean;
    canApproveBudgets: boolean;
    canViewSelfService: boolean;
  };
}

export interface OrganogramNode {
  id: string;
  employee_code: string;
  full_name: string;
  designation: string;
  staff_type: EmployeeStaffType;
  department_name: string;
  employee_role_label?: string | null;
  reports_to_employee_id?: string | null;
  is_key_person: boolean;
  children: OrganogramNode[];
}

export interface OrganogramResponse {
  totalActive: number;
  keyPersonsCount: number;
  roots: OrganogramNode[];
  flatNodes: Array<Omit<OrganogramNode, 'children'>>;
}

export interface EmployeeDocumentRequestItem {
  id: string;
  employee_id: string;
  employee_code?: string;
  employee_name?: string;
  doc_type: string;
  financial_year?: string | null;
  status: 'requested' | 'uploaded' | 'rejected';
  file_id?: string | null;
  file_name?: string | null;
  created_at: string;
  created_at_ist?: string | null;
}

export interface EmployeeBudgetRequestItem {
  id: string;
  academic_year_id: string;
  academic_year_code?: string;
  department_id?: string | null;
  department_name?: string;
  title: string;
  head: string;
  amount_requested: string;
  amount_approved?: string | null;
  amount_utilised: string;
  balance_available?: string;
  purpose?: string | null;
  status: 'draft' | 'submitted' | 'approved' | 'partially_approved' | 'rejected';
  workflow_instance_id?: string | null;
  requested_by?: string | null;
  requested_by_name?: string;
  created_at: string;
  created_at_ist?: string | null;
}

export interface EmployeeSelfServiceOverviewResponse {
  employee: EmployeeRecord & { employee_id: string };
  documentRequests: EmployeeDocumentRequestItem[];
  uploadedDocuments: Array<{
    id: string;
    title: string;
    status: string;
    remarks?: string | null;
    file_name: string;
    created_at_ist?: string | null;
  }>;
  policies: Array<{
    id: string;
    title: string;
    version: number;
    effective_from_ist?: string | null;
    is_acknowledged: boolean;
    acknowledged_at_ist?: string | null;
  }>;
  lifecycleTasks: Array<{
    id: string;
    item_key: string;
    kind: 'onboarding' | 'offboarding';
    checklist_name: string;
    is_done: boolean;
    done_at_ist?: string | null;
  }>;
}
