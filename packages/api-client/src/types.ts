/**
 * RFC 7807 Problem Details
 */
export interface ProblemDetails {
  type?: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  code: string;
  errors?: Record<string, string[]>;
}

export interface UserSession {
  userId: string;
  personId: string;
  email: string;
  mobile?: string;
  displayName: string;
  institutionId: string;
  roles: string[];
  permissions: string[];
  activeChildPersonId?: string; // for parent sign-in
}

export interface NavigationScreen {
  code: string;
  title: string;
  path: string;
  icon?: string;
  surface: 'admin' | 'staff' | 'student';
}

export interface NavigationSubModule {
  code: string;
  title: string;
  screens: NavigationScreen[];
}

export interface NavigationModule {
  code: string;
  name: string;
  suite: string;
  subModules: NavigationSubModule[];
}

export interface NavigationResponse {
  suites: {
    suite: string;
    modules: NavigationModule[];
  }[];
}

export interface InstitutionOnboardRequest {
  code: string;
  name: string;
  type: 'university' | 'autonomous_college' | 'affiliated_college' | 'school' | 'institute';
  affiliation?: string;
  hostname: string;
  adminEmail: string;
  adminFirstName: string;
  adminLastName?: string;
  adminMobile?: string;
  enabledModules?: string[];
}

export interface ModuleSwitchRequest {
  moduleCode: string;
  enabled: boolean;
  expiresOn?: string;
  settings?: Record<string, any>;
}

export interface LookupValueDto {
  id: string;
  listCode: string;
  code: string;
  label: string;
  parentId?: string;
  isActive: boolean;
  seq: number;
  metadata?: Record<string, any>;
}

export interface WorkflowActionRequest {
  instanceId: string;
  action: 'approve' | 'reject' | 'request_change';
  comments?: string;
}

// =========================================================================
// Institute Settings Types
// =========================================================================

export interface InstitutionProfileResponse {
  id: string;
  code: string;
  name: string;
  type: string;
  affiliation?: string;
  address?: {
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    pincode?: string;
    country?: string;
  };
  status: string;
  short_name?: string;
  institute_code?: string;
  vision?: string;
  mission?: string;
  phone?: string;
  email?: string;
  website?: string;
  logo_file_id?: string;
  banner_file_id?: string;
  established_year?: number;
  extra?: Record<string, any>;
  secondary_logo_file_id?: string;
  summary?: {
    departments: { active: number; inactive: number; total: number };
    programs: { active: number; inactive: number; total: number };
    buildings: number;
    currentAcademicYear?: { id: string; label: string; starts_on: string; ends_on: string };
  };
}

export interface UpdateProfileRequest {
  name?: string;
  short_name?: string;
  institute_code?: string;
  vision?: string;
  mission?: string;
  phone?: string;
  email?: string;
  website?: string;
  established_year?: number;
  logo_file_id?: string | number | null;
  banner_file_id?: string | number | null;
  secondary_logo_file_id?: string | number | null;
  address?: {
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    pincode?: string;
    country?: string;
  };
  extra?: Record<string, any>;
  type?: string;
  status?: string;
}

export interface CampusBuilding {
  id: string;
  name: string;
  floors: number;
}

export interface DepartmentItem {
  id: string;
  code: string;
  name: string;
  kind: 'academic' | 'administrative';
  is_active: boolean;
  head_employee_id?: string;
  head_employee_name?: string;
  program_count?: number;
  programs?: ProgramItem[];
}

export interface ProgramItem {
  id: string;
  department_id: string;
  code: string;
  name: string;
  level: 'ug' | 'pg' | 'diploma' | 'phd' | 'school' | 'certificate';
  duration_terms: number;
  sanctioned_intake?: number;
  is_active: boolean;
  department_name?: string;
  department_code?: string;
}

export interface AcademicYearItem {
  id: string;
  label: string;
  starts_on: string;
  ends_on: string;
  is_current: boolean;
  terms?: Array<{
    id: string;
    name: string;
    seq: number;
    starts_on: string;
    ends_on: string;
  }>;
}

export interface SummaryHeaderResponse {
  institute: {
    id: string;
    code: string;
    name: string;
    type: string;
    affiliation?: string;
    status: string;
    short_name?: string;
    institute_code?: string;
    logo_file_id?: string;
    banner_file_id?: string;
    secondary_logo_file_id?: string;
  };
  counts: {
    activeDepartments: number;
    inactiveDepartments: number;
    totalDepartments: number;
    activePrograms: number;
    inactivePrograms: number;
    totalPrograms: number;
    totalBuildings: number;
  };
  academicYear?: {
    id: string;
    label: string;
    starts_on: string;
    ends_on: string;
    active_term?: string;
  };
  quickActions: Array<{
    label: string;
    key: string;
    enabled: boolean;
  }>;
}

export interface FacultyComplianceResponse {
  institutionId: string;
  timestamp: string;
  overallStatus: 'COMPLIANT' | 'ATTENTION_REQUIRED';
  checks: Array<{
    id: string;
    title: string;
    description: string;
    status: 'PASS' | 'FAIL';
    details: string;
  }>;
}

export interface LetterheadTemplateResponse {
  template: any;
  renderedHeader: string;
  renderedFooter: string;
  sampleLetter: string;
}

// =========================================================================
// Access Management Types
// =========================================================================

export interface UserModuleAccessItem {
  institution_id: string;
  user_id: string;
  module_code: string;
  granted_by?: string;
  granted_at: string;
  username: string;
  user_full_name: string;
  user_email?: string;
  module_name?: string;
  suite?: string;
  module_enabled: boolean;
  granted_by_name?: string;
}

export interface AccessLockItem {
  id: string;
  institution_id: string;
  user_id: string;
  module_code: string | null;
  reason?: string;
  locked_by?: string;
  locked_at: string;
  unlocked_at?: string | null;
  is_locked: boolean;
  username: string;
  user_full_name: string;
  user_email?: string;
  student_id?: string;
  admission_no?: string;
  is_login_locked?: boolean;
  locked_by_name?: string;
}

export interface AccessManagementSettings {
  globalLockdownEnabled: boolean;
  autoLockOnFailedAttempts: boolean;
  maxFailedAttempts: number;
  facultyLockingEnabled: boolean;
  studentDetailsAccessControl: {
    allowProfileEdit: boolean;
    allowDocumentDownload: boolean;
    lockDefaultersLogin: boolean;
    allowParentAccess: boolean;
    maskSensitiveFields: boolean;
  };
}

export interface ApiSecretKeyItem {
  id: string;
  name: string;
  last4: string;
  scopes: string[];
  created_by?: string;
  created_at: string;
  revoked_at?: string | null;
  is_active: boolean;
  created_by_name?: string;
  secretKey?: string;
}

export interface ApiAllowedOriginItem {
  id: string;
  institution_id: string;
  integration: string;
  kind: 'domain' | 'ip';
  value: string;
}

export interface ModuleUserAccessReportRow {
  user_id: string;
  username: string;
  user_status: string;
  full_name: string;
  email?: string;
  roles: string[];
  module_access: Array<{ module_code: string; granted_at: string }>;
  screen_grants: Array<{ module_code: string; screen: string; can_view: boolean; can_edit: boolean }>;
  has_active_lock: boolean;
  last_succeeded_login?: string;
  failed_login_count: number;
}

// =========================================================================
// Workspace Types
// =========================================================================

export interface PlatformAnnouncementItem {
  id: string;
  title: string;
  body?: string | null;
  link?: string | null;
  audience: string[];
  starts_at: string;
  ends_at?: string | null;
  is_clickable?: boolean;
  is_active?: boolean;
}

export interface BookmarkItem {
  id: string;
  institution_id: string;
  user_id: string;
  title: string;
  target: string;
  sort_order: number;
}

export interface RecognitionPostItem {
  id: string;
  institution_id: string;
  kind: 'award' | 'appreciation' | 'birthday' | 'work_anniversary';
  person_id: string;
  title: string;
  body?: string | null;
  image_file_id?: string | null;
  status: 'pending' | 'approved' | 'declined' | 'inactive';
  posted_by?: string | null;
  posted_at: string;
  person_name?: string;
  person_email?: string;
  person_type?: 'employee' | 'student' | 'staff';
  employee_code?: string;
  designation?: string;
  department_name?: string;
  admission_no?: string;
  posted_by_name?: string;
  workflow?: {
    id: string;
    status: string;
    current_step: number;
    created_at: string;
    actions: Array<{
      step: number;
      actor_id: string;
      decision: string;
      remark?: string;
      acted_at: string;
    }>;
  } | null;
}

export interface WorkspaceNotificationItem {
  id: string;
  institution_id?: string;
  user_id?: string;
  module_code?: string | null;
  title: string;
  body?: string | null;
  link?: string | null;
  channel: 'in_app' | 'push';
  sent_at: string;
  read_at?: string | null;
  is_read: boolean;
}

export interface WorkspaceSettings {
  bookmarkLimit: number;
  showAnnouncements: boolean;
  showEmployeeCelebrations: boolean;
  showStudentCelebrations: boolean;
  showQuickLinks: boolean;
  celebrationLookaheadDays: number;
}

export interface WorkspaceCelebrationsResponse {
  lookaheadDays: number;
  employeeCelebrations: {
    birthdays: Array<{
      person_id: string;
      full_name: string;
      date_of_birth: string;
      employee_code: string;
      designation: string;
      staff_type: string;
      department_name?: string;
      days_away: number;
      is_today: boolean;
    }>;
    workAnniversaries: Array<{
      person_id: string;
      full_name: string;
      employee_code: string;
      designation: string;
      joined_on: string;
      department_name?: string;
      years_completed: number;
      days_away: number;
      is_today: boolean;
    }>;
    recognitions: RecognitionPostItem[];
    totalCount: number;
  };
  studentCelebrations: {
    birthdays: Array<{
      person_id: string;
      full_name: string;
      date_of_birth: string;
      admission_no: string;
      program_name?: string;
      days_away: number;
      is_today: boolean;
    }>;
    recognitions: RecognitionPostItem[];
    totalCount: number;
  };
}

export interface WorkspaceDashboardResponse {
  college?: {
    id: string;
    code: string;
    name: string;
    type: string;
    short_name?: string;
  } | null;
  settings: WorkspaceSettings;
  announcements: PlatformAnnouncementItem[];
  bookmarks: BookmarkItem[];
  bookmarkMeta: {
    count: number;
    limit: number;
    remaining: number;
  };
  employeeCelebrations: WorkspaceCelebrationsResponse['employeeCelebrations'];
  studentCelebrations: WorkspaceCelebrationsResponse['studentCelebrations'];
  quickLinks: Array<{
    code: string;
    name: string;
    suite: string;
    path: string;
    isBookmarked: boolean;
  }>;
  notifications: {
    items: WorkspaceNotificationItem[];
    unreadCount: number;
  };
  summary: {
    activeStudents: number;
    totalStaff: number;
    activeDepartments: number;
    activePrograms: number;
    pendingRecognitions: number;
    currentAcademicYear?: {
      id: string;
      label: string;
      starts_on: string;
      ends_on: string;
    } | null;
  };
}

// =========================================================================
// Summary Page Types (Prompt 05)
// =========================================================================

export interface WorkspaceNoticeItem {
  id: string;
  institution_id: string;
  category?: string | null;
  title: string;
  body?: string | null;
  file_ids?: number[] | null;
  audience: Record<string, any>;
  published_at?: string | null;
  expires_at?: string | null;
  posted_by?: string | null;
  category_id?: string | null;
  status: string;
  posted_by_name?: string;
}

export interface WorkspaceEventItem {
  id: string;
  institution_id: string;
  department_id?: string | null;
  department_name?: string | null;
  category?: string | null;
  title: string;
  description?: string | null;
  starts_at: string;
  ends_at: string;
  venue?: string | null;
  status: 'planned' | 'completed' | 'cancelled';
  level?: string | null;
  fee_amount: string;
  approval_status: string;
}

export interface WorkspaceClassSessionItem {
  id: string;
  institution_id: string;
  offering_id: string;
  employee_id: string;
  session_type: 'lecture' | 'practical' | 'tutorial' | 'revision' | 'extra';
  held_on: string;
  starts_at?: string | null;
  ends_at?: string | null;
  teaching_method?: string | null;
  online_link?: string | null;
  remarks?: string | null;
  kind: string;
  status: string;
  course_code?: string;
  course_title?: string;
  section_name?: string;
  faculty_name?: string;
  employee_code?: string;
}

export interface WorkspaceLeaveRequestItem {
  id: string;
  institution_id: string;
  employee_id: string;
  leave_type_id: string;
  from_date: string;
  to_date: string;
  half_day: boolean;
  reason?: string | null;
  handover_to?: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  workflow_instance_id?: string | null;
  responsible_employee_id?: string | null;
  responsible_status?: string | null;
  employee_name?: string;
  employee_code?: string;
  designation?: string;
  department_name?: string;
  leave_type_code?: string;
  leave_type_name?: string;
  responsible_employee_name?: string;
  responsible_employee_code?: string;
  handover_employee_name?: string;
}

export interface WorkspaceLeaderboardEntry {
  rank: number;
  person_id: string;
  full_name: string;
  person_type: 'employee' | 'student' | 'member';
  identifier_code: string;
  total_points: number;
  activities_count: number;
  last_earned_at: string;
}

export interface DailyCollectionReportResponse {
  reportDate: string;
  grossCollected: string;
  refundsTotal: string;
  netCollected: string;
  receiptCount: number;
  byMode: Array<{
    mode: string;
    count: number;
    total_amount: string;
  }>;
  receipts: Array<{
    id: string;
    receipt_no: string;
    amount: string;
    mode: string;
    gateway_ref?: string | null;
    paid_at: string;
    payer_name?: string;
    admission_no?: string;
  }>;
}

export interface SummaryPageDashboardResponse {
  overview: {
    institutionName: string;
    institutionType: string;
    academicYearLabel: string;
    activeTermName: string;
    todayIst: string;
    signedInEmployeeId?: string | null;
    counts: {
      unreadNotifications: number;
      profileCompletionPct: number;
      activeNotices: number;
      upcomingEvents: number;
      todaysLectures: number;
      staffOnLeaveToday: number;
    };
  };
  visibleWidgets: {
    notifications: boolean;
    profileCompletion: boolean;
    leaderboard: boolean;
    weeklyCelebrations: boolean;
    notices: boolean;
    events: boolean;
    todaysLectures: boolean;
    employeesOnLeaveToday: boolean;
    visionAndMission: boolean;
    productDocumentation: boolean;
    contactUs: boolean;
    dailyCollectionReport: boolean;
  };
  availableModuleFilters: Array<{ code: string; label: string }>;
  activeModuleFilter: string;
  widgets: {
    notifications: { items: WorkspaceNotificationItem[]; unreadCount: number } | null;
    profileCompletion: {
      person: any;
      completionPercentage: number;
      missingFields: string[];
    } | null;
    recentUpdates: Array<{
      id: string;
      module_code: string;
      kind: string;
      title: string;
      subtitle?: string;
      occurred_at: string;
      link?: string;
    }>;
    leaderboard: WorkspaceLeaderboardEntry[] | null;
    weeklyCelebrations: WorkspaceCelebrationsResponse | null;
    notices: WorkspaceNoticeItem[] | null;
    events: WorkspaceEventItem[] | null;
    todaysLectures: WorkspaceClassSessionItem[] | null;
    employeesOnLeaveToday: WorkspaceLeaveRequestItem[] | null;
    visionAndMission: any | null;
    productDocumentation: Array<{
      id: string;
      module_code: string;
      title: string;
      summary: string;
      link: string;
    }> | null;
    contactUs: any | null;
    dailyCollectionReport: DailyCollectionReportResponse | null;
  };
}

