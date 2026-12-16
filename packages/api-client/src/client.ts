import {
  ProblemDetails,
  NavigationResponse,
  UserSession,
  InstitutionProfileResponse,
  UpdateProfileRequest,
  CampusBuilding,
  DepartmentItem,
  ProgramItem,
  AcademicYearItem,
  SummaryHeaderResponse,
  FacultyComplianceResponse,
  LetterheadTemplateResponse,
  UserModuleAccessItem,
  AccessLockItem,
  AccessManagementSettings,
  ApiSecretKeyItem,
  ApiAllowedOriginItem,
  ModuleUserAccessReportRow,
  PlatformAnnouncementItem,
  BookmarkItem,
  RecognitionPostItem,
  WorkspaceNotificationItem,
  WorkspaceSettings,
  WorkspaceCelebrationsResponse,
  WorkspaceDashboardResponse,
  WorkspaceNoticeItem,
  WorkspaceEventItem,
  WorkspaceClassSessionItem,
  WorkspaceLeaveRequestItem,
  WorkspaceLeaderboardEntry,
  DailyCollectionReportResponse,
  SummaryPageDashboardResponse,
} from './types.js';
import {
  PersonaliseProfileResponse,
  UserPreferenceItem,
  ChangePasswordResponse,
  SignedDocumentResponse,
} from './personalise-types.js';
import {
  EmployeeRecord,
  EmployeeRegistrationDashboardResponse,
  OrganogramResponse,
  EmployeeDocumentRequestItem,
  EmployeeBudgetRequestItem,
  EmployeeSelfServiceOverviewResponse,
} from './employee-registration-types.js';
import {
  StudentDetailsOverviewResponse,
  StudentListItem,
  StudentSubgroupItem,
  StudentDiaryEntryItem,
  StudentCommunicationItem,
  StudentReportTemplateItem,
} from './student-details-types.js';
import {
  NoticeBoardOverviewResponse,
  NoticeItem,
  NoticeCategoryItem,
  NoticeAnalyticsResponse,
} from './notice-board-types.js';
import {
  HelpDeskDashboardResponse,
  SupportTicketItem,
  ModuleTrainingSessionItem,
  HelpdeskCoordinatorItem,
  ReferralItem,
  LibraryAutoScanOutSetting,
} from './help-desk-types.js';
import {
  SmsPanelDashboardResponse,
  SmsSenderIdItem,
  SmsMessageTemplateItem,
  SmsDeliveryReportItem,
  SmsRegisteredUserItem,
} from './sms-panel-types.js';
import {
  AdmissionsDashboardResponse,
  AdmissionRegisteredStudentItem,
  AdmissionIntakeCapacityItem,
  AdmissionFormDefinitionItem,
  AdmissionFormResponseItem,
  AdmissionMeritListItem,
  AdmissionProfileTemplateItem,
  AdmissionProfileChangeRequestItem,
  AdmissionPersonDocumentItem,
} from './admissions-types.js';
import {
  FormsOverviewResponse,
  FormsCategoryItem,
  FormsDefinitionItem,
  FormsAssignmentItem,
  FormsResponseItem,
  PublicFormPayload,
  LearnerFormItem,
} from './forms-types.js';
import {
  AdmissionCrmDashboardResponse,
  CrmLeadItem,
  CrmRawLeadItem,
  CrmPublisherItem,
  CrmSequenceItem,
  CrmCampaignItem,
  CrmAssignmentRuleItem,
  CrmOfferItem,
  CrmCallItem,
} from './admission-crm-types.js';

export interface ApiClientOptions {
  baseUrl: string;
  tenantHost?: string;
  token?: string;
  credentials?: RequestCredentials;
}

export class CampusErpClient {
  private baseUrl: string;
  private tenantHost?: string;
  private token?: string;
  private credentials?: RequestCredentials;

  constructor(options: ApiClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.tenantHost = options.tenantHost;
    this.token = options.token;
    this.credentials = options.credentials || 'include';
  }

  setToken(token?: string) {
    this.token = token;
  }

  setTenantHost(host?: string) {
    this.tenantHost = host;
  }

  private async request<T>(endpoint: string, init: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    const headers = new Headers(init.headers);

    headers.set('Accept', 'application/json');
    if (!headers.has('Content-Type') && init.body && typeof init.body === 'string') {
      headers.set('Content-Type', 'application/json');
    }

    if (this.token) {
      headers.set('Authorization', `Bearer ${this.token}`);
    }

    if (this.tenantHost) {
      headers.set('Host', this.tenantHost);
      headers.set('x-tenant-domain', this.tenantHost);
    }

    const response = await fetch(url, {
      ...init,
      headers,
      credentials: this.credentials,
    });

    if (!response.ok) {
      let problem: ProblemDetails;
      try {
        problem = (await response.json()) as ProblemDetails;
      } catch {
        problem = {
          title: response.statusText || 'An unexpected error occurred',
          status: response.status,
          code: 'UNKNOWN_ERROR',
        };
      }
      throw problem;
    }

    if (response.status === 204) {
      return null as unknown as T;
    }

    return (await response.json()) as T;
  }

  // --- Auth endpoints ---
  async login(payload: { email?: string; mobile?: string; password?: string; otp?: string }) {
    return this.request<{ session: UserSession; token?: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async logout() {
    return this.request<void>('/auth/logout', { method: 'POST' });
  }

  async getMe() {
    return this.request<UserSession>('/me');
  }

  async getNavigation() {
    return this.request<NavigationResponse>('/me/navigation');
  }

  // --- Shared services ---
  async getLookupValues(listCode: string) {
    return this.request<any[]>(`/shared/lookups/${listCode}`);
  }

  async nextNumber(purpose: string, scope?: string) {
    return this.request<{ number: string }>(`/shared/numbers/next`, {
      method: 'POST',
      body: JSON.stringify({ purpose, scope }),
    });
  }

  // --- Institute Settings ---
  async getInstituteProfile() {
    return this.request<InstitutionProfileResponse>('/institute-settings/profile');
  }

  async updateInstituteProfile(payload: UpdateProfileRequest) {
    return this.request<InstitutionProfileResponse>('/institute-settings/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async uploadInstituteAsset(target: 'logo' | 'banner' | 'secondary-logo', fileName: string, mimeType: string, fileSize?: number) {
    return this.request<any>(`/institute-settings/profile/${target}`, {
      method: 'POST',
      body: JSON.stringify({ fileName, mimeType, fileSize }),
    });
  }

  async getSummaryHeader() {
    return this.request<SummaryHeaderResponse>('/institute-settings/summary-header');
  }

  async listBuildings(search?: string, page = 1, limit = 20) {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    params.set('page', String(page));
    params.set('limit', String(limit));
    return this.request<{ data: CampusBuilding[]; total: number; page: number; totalPages: number }>(
      `/institute-settings/buildings?${params.toString()}`
    );
  }

  async createBuilding(payload: { name: string; floors?: number }) {
    return this.request<CampusBuilding>('/institute-settings/buildings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateBuilding(id: string, payload: { name?: string; floors?: number }) {
    return this.request<CampusBuilding>(`/institute-settings/buildings/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async deleteBuilding(id: string) {
    return this.request<{ success: boolean }>(`/institute-settings/buildings/${id}`, {
      method: 'DELETE',
    });
  }

  async importBuildings(data: Array<{ name: string; floors?: number }>) {
    return this.request<{ imported: number; errors: any[] }>('/institute-settings/buildings/import', {
      method: 'POST',
      body: JSON.stringify({ data }),
    });
  }

  async listDepartments(params?: { search?: string; status?: string; kind?: string; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.status) qs.set('status', params.status);
    if (params?.kind) qs.set('kind', params.kind);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return this.request<{ data: DepartmentItem[]; total: number; page: number; totalPages: number }>(
      `/institute-settings/departments?${qs.toString()}`
    );
  }

  async getDepartment(id: string) {
    return this.request<DepartmentItem>(`/institute-settings/departments/${id}`);
  }

  async createDepartment(payload: { code: string; name: string; kind?: 'academic' | 'administrative'; head_employee_id?: string; is_active?: boolean }) {
    return this.request<DepartmentItem>('/institute-settings/departments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateDepartment(id: string, payload: Partial<{ code: string; name: string; kind: 'academic' | 'administrative'; head_employee_id: string; is_active: boolean }>) {
    return this.request<DepartmentItem>(`/institute-settings/departments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async deactivateDepartment(id: string) {
    return this.request<{ id: string; code: string; name: string; is_active: boolean }>(
      `/institute-settings/departments/${id}/deactivate`,
      { method: 'POST' }
    );
  }

  async activateDepartment(id: string) {
    return this.request<{ id: string; code: string; name: string; is_active: boolean }>(
      `/institute-settings/departments/${id}/activate`,
      { method: 'POST' }
    );
  }

  async importDepartments(data: Array<{ code: string; name: string; kind?: string; is_active?: boolean }>) {
    return this.request<{ imported: number; errors: any[] }>('/institute-settings/departments/import', {
      method: 'POST',
      body: JSON.stringify({ data }),
    });
  }

  async listPrograms(params?: { department_id?: string; level?: string; status?: string; search?: string; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.department_id) qs.set('department_id', params.department_id);
    if (params?.level) qs.set('level', params.level);
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return this.request<{ data: ProgramItem[]; total: number; page: number; totalPages: number }>(
      `/institute-settings/programs?${qs.toString()}`
    );
  }

  async getProgram(id: string) {
    return this.request<ProgramItem>(`/institute-settings/programs/${id}`);
  }

  async createProgram(payload: { department_id: string; code: string; name: string; level: string; duration_terms: number; sanctioned_intake?: number; is_active?: boolean }) {
    return this.request<ProgramItem>('/institute-settings/programs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateProgram(id: string, payload: Partial<{ department_id: string; code: string; name: string; level: string; duration_terms: number; sanctioned_intake: number; is_active: boolean }>) {
    return this.request<ProgramItem>(`/institute-settings/programs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async deactivateProgram(id: string) {
    return this.request<{ id: string; code: string; name: string; is_active: boolean }>(
      `/institute-settings/programs/${id}/deactivate`,
      { method: 'POST' }
    );
  }

  async activateProgram(id: string) {
    return this.request<{ id: string; code: string; name: string; is_active: boolean }>(
      `/institute-settings/programs/${id}/activate`,
      { method: 'POST' }
    );
  }

  async importPrograms(data: Array<{ code: string; name: string; department_code: string; level?: string; duration_terms?: number; sanctioned_intake?: number; is_active?: boolean }>) {
    return this.request<{ imported: number; errors: any[] }>('/institute-settings/programs/import', {
      method: 'POST',
      body: JSON.stringify({ data }),
    });
  }

  async listAcademicYears() {
    return this.request<AcademicYearItem[]>('/institute-settings/academic-years');
  }

  async createAcademicYear(payload: { label: string; starts_on: string; ends_on: string; is_current?: boolean }) {
    return this.request<AcademicYearItem>('/institute-settings/academic-years', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async setCurrentAcademicYear(id: string) {
    return this.request<{ id: string; label: string; is_current: boolean }>(
      `/institute-settings/academic-years/${id}/set-current`,
      { method: 'POST' }
    );
  }

  async createTerm(academicYearId: string, payload: { name: string; seq: number; starts_on: string; ends_on: string }) {
    return this.request<any>(`/institute-settings/academic-years/${academicYearId}/terms`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listScopedAccess() {
    return this.request<{ accessGrants: any[]; scopedRoles: any[] }>('/institute-settings/access-management');
  }

  async grantScopedAccess(payload: any) {
    return this.request<any>('/institute-settings/access-management/grant', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async revokeAccessGrant(id: string) {
    return this.request<{ success: boolean }>(`/institute-settings/access-management/grants/${id}`, {
      method: 'DELETE',
    });
  }

  async getFacultyComplianceReport() {
    return this.request<FacultyComplianceResponse>('/institute-settings/security-testing/faculty-compliance');
  }

  async getLetterheadTemplate() {
    return this.request<LetterheadTemplateResponse>('/institute-settings/templates/letterhead');
  }

  async renderPdf(title: string, content: string) {
    return this.request<any>('/institute-settings/templates/render-pdf', {
      method: 'POST',
      body: JSON.stringify({ title, content }),
    });
  }

  // --- Access Management ---
  async listAccessModules() {
    return this.request<any[]>('/access-management/modules');
  }

  async listAccessUsers(search?: string, roleCode?: string) {
    const qs = new URLSearchParams();
    if (search) qs.set('search', search);
    if (roleCode) qs.set('role_code', roleCode);
    return this.request<any[]>(`/access-management/users?${qs.toString()}`);
  }

  async checkCanOpenModule(moduleCode: string) {
    return this.request<{ allowed: boolean; reason: string }>(`/access-management/modules/${moduleCode}/check`);
  }

  async listModuleAccessHolders(params?: { search?: string; module_code?: string; user_id?: string; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.module_code) qs.set('module_code', params.module_code);
    if (params?.user_id) qs.set('user_id', params.user_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return this.request<{ data: UserModuleAccessItem[]; total: number; page: number; totalPages: number }>(
      `/access-management/module-access?${qs.toString()}`
    );
  }

  async grantModuleAccess(payload: { userId: string | number; moduleCode: string }) {
    return this.request<UserModuleAccessItem>('/access-management/module-access/grant', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async removeModuleAccess(userId: string | number, moduleCode: string) {
    return this.request<{ success: boolean }>(`/access-management/module-access/${userId}/${moduleCode}`, {
      method: 'DELETE',
    });
  }

  async listAccessLocks(params?: { search?: string; status?: 'active' | 'unlocked' | 'all'; module_code?: string; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.status) qs.set('status', params.status);
    if (params?.module_code) qs.set('module_code', params.module_code);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return this.request<{ data: AccessLockItem[]; total: number; page: number; totalPages: number }>(
      `/access-management/locks?${qs.toString()}`
    );
  }

  async lockUserAccess(payload: { userId: string | number; moduleCode?: string | null; reason?: string }) {
    return this.request<AccessLockItem>('/access-management/locks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async unlockUserAccess(lockId: string) {
    return this.request<AccessLockItem>(`/access-management/locks/${lockId}/unlock`, {
      method: 'POST',
    });
  }

  async deleteAccessLock(lockId: string) {
    return this.request<{ success: boolean }>(`/access-management/locks/${lockId}`, {
      method: 'DELETE',
    });
  }

  async getAccessManagementSettings() {
    return this.request<AccessManagementSettings>('/access-management/settings');
  }

  async updateAccessManagementSettings(payload: Partial<AccessManagementSettings>) {
    return this.request<AccessManagementSettings>('/access-management/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async listStudentAccessControls(search?: string, page = 1, limit = 20) {
    const qs = new URLSearchParams();
    if (search) qs.set('search', search);
    qs.set('page', String(page));
    qs.set('limit', String(limit));
    return this.request<{ data: any[]; total: number; page: number; totalPages: number }>(
      `/access-management/student-access?${qs.toString()}`
    );
  }

  async toggleStudentLock(studentId: string, locked: boolean, reason?: string) {
    return this.request<{ studentId: string; is_login_locked: boolean }>(
      `/access-management/student-access/${studentId}/toggle-lock`,
      {
        method: 'POST',
        body: JSON.stringify({ locked, reason }),
      }
    );
  }

  async listSecretKeys(params?: { search?: string; status?: 'active' | 'revoked' | 'all'; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.status) qs.set('status', params.status);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return this.request<{ data: ApiSecretKeyItem[]; total: number; page: number; totalPages: number }>(
      `/access-management/secret-keys?${qs.toString()}`
    );
  }

  async createSecretKey(payload: { name: string; scopes?: string[] }) {
    return this.request<ApiSecretKeyItem>('/access-management/secret-keys', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async regenerateSecretKey(id: string) {
    return this.request<ApiSecretKeyItem>(`/access-management/secret-keys/${id}/regenerate`, {
      method: 'POST',
    });
  }

  async deleteSecretKey(id: string) {
    return this.request<{ success: boolean }>(`/access-management/secret-keys/${id}`, {
      method: 'DELETE',
    });
  }

  async listAllowedOrigins(params?: { search?: string; integration?: string; kind?: string }) {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.integration) qs.set('integration', params.integration);
    if (params?.kind) qs.set('kind', params.kind);
    return this.request<{ data: ApiAllowedOriginItem[]; total: number }>(
      `/access-management/allowed-origins?${qs.toString()}`
    );
  }

  async createAllowedOrigin(payload: { integration: string; kind: 'domain' | 'ip'; value: string }) {
    return this.request<ApiAllowedOriginItem>('/access-management/allowed-origins', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteAllowedOrigin(id: string) {
    return this.request<{ success: boolean }>(`/access-management/allowed-origins/${id}`, {
      method: 'DELETE',
    });
  }

  async getModuleUserAccessReport(params?: { module_code?: string; user_id?: string; search?: string }) {
    const qs = new URLSearchParams();
    if (params?.module_code) qs.set('module_code', params.module_code);
    if (params?.user_id) qs.set('user_id', params.user_id);
    if (params?.search) qs.set('search', params.search);
    return this.request<{ data: ModuleUserAccessReportRow[]; recentLogins: any[]; total: number }>(
      `/access-management/reports/module-user-access?${qs.toString()}`
    );
  }

  async getAccessManagementComplianceReport() {
    return this.request<FacultyComplianceResponse>('/access-management/security-testing/faculty-compliance');
  }

  // --- Workspace ---
  async getWorkspaceDashboard() {
    return this.request<WorkspaceDashboardResponse>('/workspace/dashboard');
  }

  async getWorkspaceCelebrations(lookaheadDays?: number) {
    const qs = lookaheadDays ? `?lookahead_days=${lookaheadDays}` : '';
    return this.request<WorkspaceCelebrationsResponse>(`/workspace/celebrations${qs}`);
  }

  async getWorkspaceSettings() {
    return this.request<WorkspaceSettings>('/workspace/settings');
  }

  async updateWorkspaceSettings(payload: Partial<WorkspaceSettings>) {
    return this.request<WorkspaceSettings>('/workspace/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async listPlatformAnnouncements(params?: {
    search?: string;
    audience?: string;
    active_only?: boolean;
    sort_by?: string;
    sort_dir?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.audience) qs.set('audience', params.audience);
    if (params?.active_only) qs.set('active_only', 'true');
    if (params?.sort_by) qs.set('sort_by', params.sort_by);
    if (params?.sort_dir) qs.set('sort_dir', params.sort_dir);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return this.request<{
      data: PlatformAnnouncementItem[];
      total: number;
      page: number;
      totalPages: number;
    }>(`/workspace/announcements?${qs.toString()}`);
  }

  async listBookmarks(params?: {
    search?: string;
    sort_by?: string;
    sort_dir?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.sort_by) qs.set('sort_by', params.sort_by);
    if (params?.sort_dir) qs.set('sort_dir', params.sort_dir);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return this.request<{
      data: BookmarkItem[];
      total: number;
      page: number;
      totalPages: number;
      bookmarkLimit: number;
      bookmarkCount: number;
      remainingBookmarks: number;
    }>(`/workspace/bookmarks?${qs.toString()}`);
  }

  async createBookmark(payload: { title: string; target: string; sort_order?: number }) {
    return this.request<BookmarkItem>('/workspace/bookmarks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateBookmark(id: string, payload: Partial<{ title: string; target: string; sort_order: number }>) {
    return this.request<BookmarkItem>(`/workspace/bookmarks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async reorderBookmarks(orderedIds: Array<string | number>) {
    return this.request<BookmarkItem[]>('/workspace/bookmarks/reorder', {
      method: 'POST',
      body: JSON.stringify({ orderedIds }),
    });
  }

  async deleteBookmark(id: string) {
    return this.request<{ success: boolean }>(`/workspace/bookmarks/${id}`, {
      method: 'DELETE',
    });
  }

  async importBookmarks(data: Array<{ title: string; target: string; sort_order?: number }>) {
    return this.request<{ jobId: string; imported: number; errors: any[] }>('/workspace/bookmarks/import', {
      method: 'POST',
      body: JSON.stringify({ data }),
    });
  }

  async listRecognitionPosts(params?: {
    search?: string;
    kind?: string;
    status?: string;
    person_type?: 'employee' | 'student' | 'all';
    sort_by?: string;
    sort_dir?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.kind) qs.set('kind', params.kind);
    if (params?.status) qs.set('status', params.status);
    if (params?.person_type) qs.set('person_type', params.person_type);
    if (params?.sort_by) qs.set('sort_by', params.sort_by);
    if (params?.sort_dir) qs.set('sort_dir', params.sort_dir);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return this.request<{
      data: RecognitionPostItem[];
      total: number;
      page: number;
      totalPages: number;
    }>(`/workspace/recognition-posts?${qs.toString()}`);
  }

  async createRecognitionPost(payload: {
    kind: 'award' | 'appreciation' | 'birthday' | 'work_anniversary';
    person_id: string | number;
    title: string;
    body?: string;
    image_file_id?: string | number | null;
  }) {
    return this.request<RecognitionPostItem>('/workspace/recognition-posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateRecognitionPost(
    id: string,
    payload: Partial<{
      kind: 'award' | 'appreciation' | 'birthday' | 'work_anniversary';
      person_id: string | number;
      title: string;
      body: string;
      image_file_id: string | number | null;
    }>
  ) {
    return this.request<RecognitionPostItem>(`/workspace/recognition-posts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async approveRecognitionPost(id: string, remark?: string) {
    return this.request<RecognitionPostItem>(`/workspace/recognition-posts/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ remark }),
    });
  }

  async declineRecognitionPost(id: string, remark?: string) {
    return this.request<RecognitionPostItem>(`/workspace/recognition-posts/${id}/decline`, {
      method: 'POST',
      body: JSON.stringify({ remark }),
    });
  }

  async deactivateRecognitionPost(id: string) {
    return this.request<RecognitionPostItem>(`/workspace/recognition-posts/${id}/deactivate`, {
      method: 'POST',
    });
  }

  async deleteRecognitionPost(id: string) {
    return this.request<{ success: boolean }>(`/workspace/recognition-posts/${id}`, {
      method: 'DELETE',
    });
  }

  async importRecognitionPosts(
    data: Array<{ person_email?: string; person_id?: string | number; kind: string; title: string; body?: string }>
  ) {
    return this.request<{ jobId: string; imported: number; errors: any[] }>(
      '/workspace/recognition-posts/import',
      {
        method: 'POST',
        body: JSON.stringify({ data }),
      }
    );
  }

  async listWorkspaceNotifications(params?: { unread_only?: boolean; module_code?: string; search?: string }) {
    const qs = new URLSearchParams();
    if (params?.unread_only) qs.set('unread_only', 'true');
    if (params?.module_code) qs.set('module_code', params.module_code);
    if (params?.search) qs.set('search', params.search);
    return this.request<{ data: WorkspaceNotificationItem[]; unreadCount: number; total: number }>(
      `/workspace/notifications?${qs.toString()}`
    );
  }

  async markWorkspaceNotificationRead(id: string) {
    return this.request<WorkspaceNotificationItem>(`/workspace/notifications/${id}/read`, {
      method: 'POST',
    });
  }

  async markAllWorkspaceNotificationsRead() {
    return this.request<{ success: boolean; updatedCount: number }>('/workspace/notifications/read-all', {
      method: 'POST',
    });
  }

  async getWorkspaceDigestTemplate() {
    return this.request<{ template: any; generatedAt: string; renderedHtml: string }>(
      '/workspace/templates/digest'
    );
  }

  async updateWorkspaceDigestTemplate(payload: {
    name?: string;
    page_size?: string;
    orientation?: 'portrait' | 'landscape';
    body_html?: string;
    layout?: Record<string, any>;
  }) {
    return this.request<{ template: any; generatedAt: string; renderedHtml: string }>(
      '/workspace/templates/digest',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  }

  async renderWorkspaceDigestPdf(title?: string) {
    return this.request<any>('/workspace/templates/render-pdf', {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
  }

  async getWorkspaceComplianceReport() {
    return this.request<FacultyComplianceResponse>('/workspace/security-testing/faculty-compliance');
  }

  // --- Summary Page (Prompt 05) ---
  async getSummaryDashboard(params?: { module_code?: string; collection_date?: string }) {
    const qs = new URLSearchParams();
    if (params?.module_code) qs.set('module_code', params.module_code);
    if (params?.collection_date) qs.set('collection_date', params.collection_date);
    return this.request<SummaryPageDashboardResponse>(`/workspace/summary?${qs.toString()}`);
  }

  async getMyProfile() {
    return this.request<{ person: any; completionPercentage: number; missingFields: string[] }>(
      '/workspace/my-profile'
    );
  }

  async updateMyProfile(payload: Partial<{
    first_name: string;
    last_name: string;
    gender: string;
    date_of_birth: string;
    phone: string;
    address: Record<string, any>;
  }>) {
    return this.request<{ person: any; completionPercentage: number; missingFields: string[] }>(
      '/workspace/my-profile',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  }

  async listWorkspaceNotices(params?: { search?: string; category?: string; status?: string; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.category) qs.set('category', params.category);
    if (params?.status) qs.set('status', params.status);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return this.request<{ data: WorkspaceNoticeItem[]; total: number; page: number; totalPages: number }>(
      `/workspace/notices?${qs.toString()}`
    );
  }

  async createWorkspaceNotice(payload: { category?: string; title: string; body?: string; status?: string }) {
    return this.request<WorkspaceNoticeItem>('/workspace/notices', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listWorkspaceEvents(params?: { search?: string; category?: string; status?: string; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.category) qs.set('category', params.category);
    if (params?.status) qs.set('status', params.status);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return this.request<{ data: WorkspaceEventItem[]; total: number; page: number; totalPages: number }>(
      `/workspace/events?${qs.toString()}`
    );
  }

  async listWorkspaceClassSessions(params?: { search?: string; held_on?: string; mine_only?: boolean; status?: string; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.held_on) qs.set('held_on', params.held_on);
    if (params?.mine_only) qs.set('mine_only', 'true');
    if (params?.status) qs.set('status', params.status);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return this.request<{ data: WorkspaceClassSessionItem[]; total: number; page: number; totalPages: number }>(
      `/workspace/class-sessions?${qs.toString()}`
    );
  }

  async listWorkspaceLeaveRequests(params?: { search?: string; status?: string; on_leave_today?: boolean; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.status) qs.set('status', params.status);
    if (params?.on_leave_today) qs.set('on_leave_today', 'true');
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return this.request<{ data: WorkspaceLeaveRequestItem[]; total: number; page: number; totalPages: number }>(
      `/workspace/leave-requests?${qs.toString()}`
    );
  }

  async respondAlternateLeave(id: string, decision: 'accepted' | 'declined') {
    return this.request<WorkspaceLeaveRequestItem>(`/workspace/leave-requests/${id}/respond-alternate`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
  }

  async getWorkspaceLeaderboard(personType?: 'all' | 'student' | 'employee') {
    const qs = personType ? `?person_type=${personType}` : '';
    return this.request<WorkspaceLeaderboardEntry[]>(`/workspace/leaderboard${qs}`);
  }

  async getDailyCollectionReport(onDate?: string) {
    const qs = onDate ? `?on_date=${onDate}` : '';
    return this.request<DailyCollectionReportResponse>(`/workspace/daily-collection${qs}`);
  }

  async submitContactSupport(payload: { module?: string; subject: string; body: string; kind?: 'issue' | 'question' | 'enhancement' }) {
    return this.request<any>('/workspace/contact-support', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Personalise (Prompt 06) ---
  async getMyPersonaliseProfile() {
    return this.request<PersonaliseProfileResponse>('/personalise/me');
  }

  async updateMyPersonaliseProfile(
    payload: Partial<{
      first_name: string;
      last_name: string;
      gender: string;
      date_of_birth: string;
      email: string;
      phone: string;
      address: Record<string, any>;
      language: string;
      theme: 'system' | 'light' | 'dark';
      notify_email: boolean;
      notify_push: boolean;
    }>
  ) {
    return this.request<PersonaliseProfileResponse>('/personalise/me', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async updateMyContactDetails(
    payload: Partial<{
      email: string;
      phone: string;
      address: Record<string, any>;
      alternate_phone: string;
      emergency_contact: string;
      notify_email: boolean;
      notify_push: boolean;
    }>
  ) {
    return this.request<PersonaliseProfileResponse>('/personalise/me/contact', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async updateMyDateOfBirth(payload: { date_of_birth: string; gender?: string }) {
    return this.request<PersonaliseProfileResponse>('/personalise/me/dob', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async uploadMyProfilePicture(payload: { fileName: string; mimeType: string; sizeBytes?: number }) {
    return this.request<PersonaliseProfileResponse>('/personalise/me/photo', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async removeMyProfilePicture() {
    return this.request<PersonaliseProfileResponse>('/personalise/me/photo', {
      method: 'DELETE',
    });
  }

  async uploadMyDigitalSignature(payload: { fileName: string; mimeType: string; sizeBytes?: number }) {
    return this.request<PersonaliseProfileResponse>('/personalise/me/signature', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async removeMyDigitalSignature() {
    return this.request<PersonaliseProfileResponse>('/personalise/me/signature', {
      method: 'DELETE',
    });
  }

  async changeMyPassword(payload: { currentPassword: string; newPassword: string }) {
    return this.request<ChangePasswordResponse>('/personalise/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getSignedDocumentTemplate(kind: 'certificate' | 'letter' = 'certificate') {
    return this.request<{ template: any; issuedDate: string; signer: any; renderedHtml: string }>(
      `/personalise/templates/signed-document?kind=${kind}`
    );
  }

  async updateSignedDocumentTemplate(payload: {
    kind: 'certificate' | 'letter';
    name?: string;
    page_size?: string;
    orientation?: 'portrait' | 'landscape';
    body_html?: string;
    layout?: Record<string, any>;
  }) {
    return this.request<{ template: any; issuedDate: string; signer: any; renderedHtml: string }>(
      '/personalise/templates/signed-document',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  }

  async signAndRenderDocument(payload: {
    kind: 'certificate' | 'letter';
    recipientName: string;
    documentBody?: string;
  }) {
    return this.request<SignedDocumentResponse>('/personalise/sign-document', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listUserPreferences(params?: {
    search?: string;
    language?: string;
    theme?: string;
    has_photo?: boolean;
    has_signature?: boolean;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.language) qs.set('language', params.language);
    if (params?.theme) qs.set('theme', params.theme);
    if (params?.has_photo !== undefined) qs.set('has_photo', String(params.has_photo));
    if (params?.has_signature !== undefined) qs.set('has_signature', String(params.has_signature));
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return this.request<{
      data: UserPreferenceItem[];
      total: number;
      page: number;
      totalPages: number;
    }>(`/personalise/preferences?${qs.toString()}`);
  }

  async getPersonaliseComplianceReport() {
    return this.request<FacultyComplianceResponse>('/personalise/security-testing/compliance');
  }

  // --- Employee Registration (Prompt 07) ---

  async getEmployeeRegistrationDashboard() {
    return this.request<EmployeeRegistrationDashboardResponse>('/employee-registration/dashboard');
  }

  async getEmployeeOrganogram() {
    return this.request<OrganogramResponse>('/employee-registration/organogram');
  }

  async listEmployees(params?: Record<string, string | number | boolean | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    return this.request<{
      data: EmployeeRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/employee-registration/employees?${qs.toString()}`);
  }

  async createEmployee(payload: Record<string, any>) {
    return this.request<EmployeeRecord>('/employee-registration/employees', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateEmployee(id: string, payload: Record<string, any>) {
    return this.request<EmployeeRecord>(`/employee-registration/employees/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async sendEmployeeLoginEmail(id: string) {
    return this.request<{
      employeeId: string;
      username: string;
      toEmail: string;
      provider: 'resend';
      providerRef: string;
      setPasswordUrl: string;
    }>(`/employee-registration/employees/${id}/send-login-email`, {
      method: 'POST',
    });
  }

  async getEmployeeRegistrationSettings() {
    return this.request<Record<string, any>>('/employee-registration/settings');
  }

  async getEmployeeSelfServiceOverview() {
    return this.request<EmployeeSelfServiceOverviewResponse>('/employee-registration/self-service/overview');
  }

  async createSelfServiceDocumentRequest(payload: { doc_type: string; financial_year?: string }) {
    return this.request<EmployeeDocumentRequestItem>('/employee-registration/self-service/document-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listSelfServiceBudgetRequests() {
    return this.request<{
      totals: { total_requested: string; total_approved: string; total_utilised: string };
      data: EmployeeBudgetRequestItem[];
      total: number;
    }>('/employee-registration/self-service/budget-requests');
  }

  async createSelfServiceBudgetRequest(payload: {
    title: string;
    head: string;
    amount_requested: string;
    purpose?: string;
    department_id?: string | number | null;
  }) {
    return this.request<EmployeeBudgetRequestItem>('/employee-registration/self-service/budget-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Student Details (Prompt 08) ---

  async getStudentDetailsOverview() {
    return this.request<StudentDetailsOverviewResponse>('/student-details/overview');
  }

  async getStudentDetailsFacultyAppOverview() {
    return this.request<StudentDetailsOverviewResponse & { sections: any[]; subgroups: any[]; programs: any[] }>(
      '/student-details/faculty-app/overview'
    );
  }

  async listStudentDetails(params?: Record<string, string | number | boolean | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    return this.request<{
      scope: Record<string, any>;
      data: StudentListItem[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/student-details/students?${qs.toString()}`);
  }

  async getStudentProfile(studentId: string) {
    return this.request<Record<string, any>>(`/student-details/students/${studentId}`);
  }

  async getStudentPhoto(studentId: string) {
    return this.request<{
      student_id: string;
      full_name: string;
      admission_no: string;
      roll_no?: string | null;
      section_name?: string | null;
      program_name?: string | null;
      enlarged_url: string;
    }>(`/student-details/students/${studentId}/photo`);
  }

  async updateStudentDetails(studentId: string, payload: Record<string, any>) {
    return this.request<Record<string, any>>(`/student-details/students/${studentId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async listStudentSubgroups(params?: Record<string, string | number | boolean | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    return this.request<{ data: StudentSubgroupItem[]; total: number }>(`/student-details/subgroups?${qs.toString()}`);
  }

  async createStudentSubgroup(payload: Record<string, any>) {
    return this.request<StudentSubgroupItem>('/student-details/subgroups', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateStudentSubgroup(id: string, payload: Record<string, any>) {
    return this.request<StudentSubgroupItem>(`/student-details/subgroups/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async toggleStudentSubgroupActive(id: string, is_active: boolean) {
    return this.request<StudentSubgroupItem>(`/student-details/subgroups/${id}/toggle-active`, {
      method: 'POST',
      body: JSON.stringify({ is_active }),
    });
  }

  async listStudentDiaryEntries(params?: Record<string, string | number | boolean | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    return this.request<{ viewerRoleMode: string; data: StudentDiaryEntryItem[]; total: number }>(
      `/student-details/diary-entries?${qs.toString()}`
    );
  }

  async createStudentDiaryEntry(payload: Record<string, any>) {
    return this.request<StudentDiaryEntryItem>('/student-details/diary-entries', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async acknowledgeStudentDiaryEntry(id: string) {
    return this.request<StudentDiaryEntryItem>(`/student-details/diary-entries/${id}/acknowledge`, {
      method: 'POST',
    });
  }

  async listStudentCommunications(params?: Record<string, string | number | boolean | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    return this.request<{ data: StudentCommunicationItem[]; total: number }>(
      `/student-details/communications?${qs.toString()}`
    );
  }

  async bulkPrintStudentCommunications(payload: {
    message_ids?: string[];
    template_id?: string;
    filters?: Record<string, any>;
  }) {
    return this.request<{
      jobId: string;
      fileId: string;
      printedCount: number;
      renderedHtml: string;
      pdfBase64: string;
    }>('/student-details/communications/bulk-print', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getStudentColumnPreferences(programId?: string) {
    const qs = programId ? `?program_id=${encodeURIComponent(programId)}` : '';
    return this.request<{
      screen: string;
      program_id: string | null;
      columns: string[];
      availableColumns: Array<{ key: string; label: string }>;
    }>(`/student-details/column-preferences${qs}`);
  }

  async saveStudentColumnPreferences(payload: { program_id?: string; columns: string[] }) {
    return this.request<Record<string, any>>('/student-details/column-preferences', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async listStudentReportTemplates(kind?: string) {
    const qs = kind ? `?kind=${encodeURIComponent(kind)}` : '';
    return this.request<{ data: StudentReportTemplateItem[]; defaultReportParameters: Record<string, boolean> }>(
      `/student-details/templates${qs}`
    );
  }

  async generateStudentProfileReport(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/student-details/reports/profile', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async generateStudentProgressReport(payload: { student_id: string; template_id?: string; term_id?: string }) {
    return this.request<Record<string, any>>('/student-details/reports/progress', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Notice Board (Prompt 09) ---

  async getNoticeBoardOverview() {
    return this.request<NoticeBoardOverviewResponse>('/notice-board/overview');
  }

  async getNoticeBoardAudienceOptions() {
    return this.request<Record<string, any>>('/notice-board/audience-options');
  }

  async getMyNoticesFeed(params?: Record<string, string | number | boolean | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    return this.request<{
      overview: { total_notices: number; read_notices: number; unread_notices: number; is_parent_ward_feed: boolean };
      categories: NoticeCategoryItem[];
      data: Array<NoticeItem & { is_read: boolean; read_at_ist?: string | null }>;
      total: number;
    }>(`/notice-board/my-notices?${qs.toString()}`);
  }

  async listNotices(params?: Record<string, string | number | boolean | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    return this.request<{ data: NoticeItem[]; total: number; page: number; limit: number; totalPages: number }>(
      `/notice-board/notices?${qs.toString()}`
    );
  }

  async getNotice(id: string, markRead = false) {
    return this.request<NoticeItem>(`/notice-board/notices/${id}?markRead=${markRead ? 'true' : 'false'}`);
  }

  async createNotice(payload: Record<string, any>) {
    return this.request<NoticeItem>('/notice-board/notices', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateNotice(id: string, payload: Record<string, any>) {
    return this.request<NoticeItem>(`/notice-board/notices/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async deleteNotice(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/notice-board/notices/${id}`, {
      method: 'DELETE',
    });
  }

  async decideNoticeApproval(id: string, payload: { decision: 'approved' | 'declined'; remark?: string }) {
    return this.request<NoticeItem>(`/notice-board/notices/${id}/decision`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async markNoticeRead(id: string) {
    return this.request<NoticeItem>(`/notice-board/notices/${id}/read`, {
      method: 'POST',
    });
  }

  async getNoticeAnalytics(id: string) {
    return this.request<NoticeAnalyticsResponse>(`/notice-board/notices/${id}/analytics`);
  }

  async listNoticeCategories(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ data: NoticeCategoryItem[]; total: number }>(`/notice-board/categories?${qs.toString()}`);
  }

  async createNoticeCategory(payload: Record<string, any>) {
    return this.request<NoticeCategoryItem>('/notice-board/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async assignNoticeCategoryAccess(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/notice-board/grants', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async printNoticeBoardPdf(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/notice-board/print', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Help Desk (Prompt 10) ---
  async getHelpDeskDashboard() {
    return this.request<HelpDeskDashboardResponse>('/help-desk/dashboard');
  }

  async getHelpDeskRecentUpdates(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ data: HelpDeskDashboardResponse['recentUpdates']; total: number }>(
      `/help-desk/recent-updates?${qs.toString()}`
    );
  }

  async listHelpDeskTickets(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ data: SupportTicketItem[]; total: number; page: number; totalPages: number }>(
      `/help-desk/tickets?${qs.toString()}`
    );
  }

  async getHelpDeskTicket(id: string) {
    return this.request<SupportTicketItem>(`/help-desk/tickets/${id}`);
  }

  async createHelpDeskTicket(payload: {
    module: string;
    subject: string;
    body: string;
    kind?: 'issue' | 'question' | 'enhancement';
  }) {
    return this.request<SupportTicketItem>('/help-desk/tickets', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateHelpDeskTicket(id: string, payload: Record<string, any>) {
    return this.request<SupportTicketItem>(`/help-desk/tickets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async deleteHelpDeskTicket(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/help-desk/tickets/${id}`, {
      method: 'DELETE',
    });
  }

  async listHelpDeskTrainings(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ data: ModuleTrainingSessionItem[]; total: number; page: number; totalPages: number }>(
      `/help-desk/trainings?${qs.toString()}`
    );
  }

  async scheduleHelpDeskTraining(payload: Record<string, any>) {
    return this.request<ModuleTrainingSessionItem>('/help-desk/trainings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateHelpDeskTraining(id: string, payload: Record<string, any>) {
    return this.request<ModuleTrainingSessionItem>(`/help-desk/trainings/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async cancelHelpDeskTraining(id: string) {
    return this.request<ModuleTrainingSessionItem>(`/help-desk/trainings/${id}/cancel`, {
      method: 'POST',
    });
  }

  async listHelpDeskCoordinators(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ data: HelpdeskCoordinatorItem[]; total: number }>(
      `/help-desk/coordinators?${qs.toString()}`
    );
  }

  async upsertHelpDeskCoordinator(payload: { employee_id: string | number; modules: string[] }) {
    return this.request<HelpdeskCoordinatorItem>('/help-desk/coordinators', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteHelpDeskCoordinator(employeeId: string) {
    return this.request<{ deleted: boolean; employee_id: string }>(`/help-desk/coordinators/${employeeId}`, {
      method: 'DELETE',
    });
  }

  async listHelpDeskReferrals(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ summary: Record<string, number>; data: ReferralItem[]; total: number }>(
      `/help-desk/referrals?${qs.toString()}`
    );
  }

  async createHelpDeskReferral(payload: Record<string, any>) {
    return this.request<ReferralItem>('/help-desk/referrals', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateHelpDeskReferral(id: string, payload: Record<string, any>) {
    return this.request<ReferralItem>(`/help-desk/referrals/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async updateHelpDeskLibraryScanOut(payload: Partial<LibraryAutoScanOutSetting> & { raise_support_ticket?: boolean }) {
    return this.request<{ setting: LibraryAutoScanOutSetting; ticket: SupportTicketItem | null }>(
      '/help-desk/settings/library-scan-out',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  }

  async printHelpDeskPdf(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/help-desk/print', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- SMS, Email and WhatsApp Panel (Prompt 11) ---
  async getSmsPanelDashboard() {
    return this.request<SmsPanelDashboardResponse>('/sms-panel/dashboard');
  }

  async listSmsRegisteredUsers(search?: string) {
    const qs = new URLSearchParams();
    if (search) qs.set('search', search);
    return this.request<{ data: SmsRegisteredUserItem[]; total: number }>(`/sms-panel/users?${qs.toString()}`);
  }

  async registerSmsUser(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/sms-panel/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteSmsRegisteredUser(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/sms-panel/users/${id}`, {
      method: 'DELETE',
    });
  }

  async listSmsSenders(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ data: SmsSenderIdItem[]; total: number }>(`/sms-panel/senders?${qs.toString()}`);
  }

  async createSmsSender(payload: Record<string, any>) {
    return this.request<SmsSenderIdItem>('/sms-panel/senders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateSmsSender(id: string, payload: Record<string, any>) {
    return this.request<SmsSenderIdItem>(`/sms-panel/senders/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async deleteSmsSender(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/sms-panel/senders/${id}`, {
      method: 'DELETE',
    });
  }

  async listSmsTemplates(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ data: SmsMessageTemplateItem[]; total: number }>(`/sms-panel/templates?${qs.toString()}`);
  }

  async createSmsTemplate(payload: Record<string, any>) {
    return this.request<SmsMessageTemplateItem>('/sms-panel/templates', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateSmsTemplate(id: string, payload: Record<string, any>) {
    return this.request<SmsMessageTemplateItem>(`/sms-panel/templates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async deleteSmsTemplate(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/sms-panel/templates/${id}`, {
      method: 'DELETE',
    });
  }

  async sendPanelMessages(payload: Record<string, any>) {
    return this.request<{
      channel: string;
      provider: string;
      sentCount: number;
      totalCreditsUsed: number;
      messages: SmsDeliveryReportItem[];
    }>('/sms-panel/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listSmsDeliveryReports(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ data: SmsDeliveryReportItem[]; total: number }>(
      `/sms-panel/delivery-reports?${qs.toString()}`
    );
  }

  async getSmsPanelSettings() {
    return this.request<Record<string, any>>('/sms-panel/settings');
  }

  async updateSmsPanelSettings(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/sms-panel/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async printSmsPanelPdf(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/sms-panel/print', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Admissions endpoints ---
  async getAdmissionsDashboard() {
    return this.request<AdmissionsDashboardResponse>('/admissions/dashboard');
  }

  async getAdmissionsFilterOptions() {
    return this.request<Record<string, any>>('/admissions/filter-options');
  }

  async listAdmissionStudents(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{
      data: AdmissionRegisteredStudentItem[];
      total: number;
      page: number;
      limit: number;
    }>(`/admissions/students?${qs.toString()}`);
  }

  async registerAdmissionStudent(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/admissions/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateAdmissionStudent(id: string, payload: Record<string, any>) {
    return this.request<Record<string, any>>(`/admissions/students/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async cancelStudentAdmission(id: string, reason: string) {
    return this.request<Record<string, any>>(`/admissions/students/${id}/cancel-admission`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  async importAdmissionStudents(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/admissions/students/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listAdmissionGroups(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<Record<string, any>>(`/admissions/groups?${qs.toString()}`);
  }

  async listAdmissionIntake(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<AdmissionIntakeCapacityItem[]>(`/admissions/intake?${qs.toString()}`);
  }

  async createAdmissionIntake(payload: Record<string, any>) {
    return this.request<AdmissionIntakeCapacityItem>('/admissions/intake', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listAdmissionForms(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<AdmissionFormDefinitionItem[]>(`/admissions/forms?${qs.toString()}`);
  }

  async createAdmissionForm(payload: Record<string, any>) {
    return this.request<AdmissionFormDefinitionItem>('/admissions/forms', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listAdmissionResponses(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ data: AdmissionFormResponseItem[]; total: number }>(
      `/admissions/responses?${qs.toString()}`
    );
  }

  async registerResponseAsStudent(responseId: string, payload: Record<string, any>) {
    return this.request<Record<string, any>>(`/admissions/responses/${responseId}/register-student`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async generateAdmissionLetter(responseId: string) {
    return this.request<Record<string, any>>(`/admissions/responses/${responseId}/admission-letter`, {
      method: 'POST',
    });
  }

  async listAdmissionMeritLists(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<AdmissionMeritListItem[]>(`/admissions/merit-lists?${qs.toString()}`);
  }

  async listAdmissionProfileTemplates() {
    return this.request<AdmissionProfileTemplateItem[]>('/admissions/profile-templates');
  }

  async listAdmissionProfileRequests(status?: string) {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.request<AdmissionProfileChangeRequestItem[]>(`/admissions/profile-requests${qs}`);
  }

  async getMyStudentWebProfile() {
    return this.request<Record<string, any>>('/admissions/student-web/profile');
  }

  async submitMyStudentWebProfileChange(changes: Record<string, any>) {
    return this.request<AdmissionProfileChangeRequestItem>('/admissions/student-web/profile/requests', {
      method: 'POST',
      body: JSON.stringify({ changes }),
    });
  }

  async listAdmissionDocuments(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<AdmissionPersonDocumentItem[]>(`/admissions/documents?${qs.toString()}`);
  }

  async getAdmissionsSettings() {
    return this.request<Record<string, any>>('/admissions/settings');
  }

  async updateAdmissionsSettings(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/admissions/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async runAdmissionReport(reportCode: string, params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ reportCode: string; columns: string[]; rows: Record<string, any>[] }>(
      `/admissions/reports/${reportCode}?${qs.toString()}`
    );
  }

  // --- Forms Module (Prompt 13: Public Form, Learner Form, Category Management) ---

  async getFormsOverview() {
    return this.request<FormsOverviewResponse>('/forms/overview');
  }

  async listFormsCategories(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ data: FormsCategoryItem[]; total: number; page: number; totalPages: number }>(
      `/forms/categories?${qs.toString()}`
    );
  }

  async createFormsCategory(payload: {
    name: string;
    audience?: 'public' | 'learner' | 'employee' | 'any';
    is_active?: boolean;
  }) {
    return this.request<FormsCategoryItem>('/forms/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateFormsCategory(
    id: string,
    payload: Partial<{ name: string; audience: 'public' | 'learner' | 'employee' | 'any'; is_active: boolean }>
  ) {
    return this.request<FormsCategoryItem>(`/forms/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async deleteFormsCategory(id: string) {
    return this.request<{ deleted?: boolean; deactivated?: boolean; id: string }>(`/forms/categories/${id}`, {
      method: 'DELETE',
    });
  }

  async listFormDefinitions(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ data: FormsDefinitionItem[]; total: number; page: number; totalPages: number }>(
      `/forms/definitions?${qs.toString()}`
    );
  }

  async getFormDefinition(id: string) {
    return this.request<FormsDefinitionItem>(`/forms/definitions/${id}`);
  }

  async createFormDefinition(payload: Record<string, any>) {
    return this.request<FormsDefinitionItem>('/forms/definitions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateFormDefinition(id: string, payload: Record<string, any>) {
    return this.request<FormsDefinitionItem>(`/forms/definitions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async deleteFormDefinition(id: string) {
    return this.request<{ deleted?: boolean; deactivated?: boolean; id: string }>(`/forms/definitions/${id}`, {
      method: 'DELETE',
    });
  }

  async getPublicFormQr(id: string) {
    return this.request<{
      form_id: string;
      title: string;
      public_slug: string;
      public_url: string;
      qr_svg: string;
    }>(`/forms/definitions/${id}/qr`);
  }

  async listFormsAssignments(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ data: FormsAssignmentItem[]; total: number; page: number; totalPages: number }>(
      `/forms/assignments?${qs.toString()}`
    );
  }

  async createFormsAssignment(payload: {
    form_id: string;
    student_id?: string;
    student_ids?: string[];
    section_id?: string;
    due_on?: string;
  }) {
    return this.request<{ id: string; assigned_count: number; assignments: FormsAssignmentItem[] }>(
      '/forms/assignments',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async deleteFormsAssignment(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/forms/assignments/${id}`, {
      method: 'DELETE',
    });
  }

  async getPublicFormBySlug(slug: string) {
    return this.request<PublicFormPayload>(`/forms/public/${encodeURIComponent(slug)}`);
  }

  async submitPublicFormBySlug(slug: string, answers: Record<string, any>, otp_challenge_id?: string) {
    return this.request<{ id: string; form_id: string; status: string; confirmation_message: string }>(
      `/forms/public/${encodeURIComponent(slug)}/submit`,
      {
        method: 'POST',
        body: JSON.stringify({ answers, otp_challenge_id }),
      }
    );
  }

  async listMyLearnerForms() {
    return this.request<LearnerFormItem[]>('/forms/learner/my-forms');
  }

  async submitLearnerForm(id: string, answers: Record<string, any>) {
    return this.request<{ id: string; form_id: string; status: string; confirmation_message: string }>(
      `/forms/learner/${id}/submit`,
      {
        method: 'POST',
        body: JSON.stringify({ answers }),
      }
    );
  }

  async listFormsResponses(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ data: FormsResponseItem[]; total: number; page: number; totalPages: number }>(
      `/forms/responses?${qs.toString()}`
    );
  }

  async reviewFormsResponse(id: string, payload: { status: 'approved' | 'rejected' | 'submitted'; remark?: string }) {
    return this.request<FormsResponseItem>(`/forms/responses/${id}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Admission CRM Module (Prompt 14) ---

  async getAdmissionCrmDashboard(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<AdmissionCrmDashboardResponse>(`/admission-crm/dashboard?${qs.toString()}`);
  }

  async getAdmissionCrmFilterOptions() {
    return this.request<Record<string, any>>('/admission-crm/filter-options');
  }

  async listCrmLeads(params?: Record<string, string | number | boolean | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    return this.request<{ data: CrmLeadItem[]; total: number; page: number; totalPages: number }>(
      `/admission-crm/leads?${qs.toString()}`
    );
  }

  async getCrmLead(id: string) {
    return this.request<CrmLeadItem & { activities: any[]; followups: any[]; calls: any[]; queries: any[] }>(
      `/admission-crm/leads/${id}`
    );
  }

  async createCrmLead(payload: Record<string, any>) {
    return this.request<CrmLeadItem>('/admission-crm/leads', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateCrmLead(id: string, payload: Record<string, any>) {
    return this.request<CrmLeadItem>(`/admission-crm/leads/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async deleteCrmLead(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/admission-crm/leads/${id}`, {
      method: 'DELETE',
    });
  }

  async listCrmRawLeads(params?: Record<string, string | number | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    return this.request<{ data: CrmRawLeadItem[]; importJobs: any[]; total: number }>(
      `/admission-crm/raw-leads?${qs.toString()}`
    );
  }

  async importCrmRawLeads(payload: {
    csv: string;
    publisher_id?: string;
    duplicate_handling?: 'flag' | 'skip' | 'update_payload';
  }) {
    return this.request<Record<string, any>>('/admission-crm/raw-leads/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async bulkConvertCrmRawLeads(payload: { raw_lead_ids: string[]; include_duplicates?: boolean }) {
    return this.request<Record<string, any>>('/admission-crm/raw-leads/bulk-convert', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listCrmPublishers(params?: Record<string, string | boolean | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    return this.request<{ overview: Record<string, any>; data: CrmPublisherItem[]; total: number }>(
      `/admission-crm/publishers?${qs.toString()}`
    );
  }

  async listCrmSequences() {
    return this.request<{ data: CrmSequenceItem[]; enrollments: any[]; total: number }>(
      '/admission-crm/sequences'
    );
  }

  async listCrmCampaigns(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ data: CrmCampaignItem[]; total: number }>(`/admission-crm/campaigns?${qs.toString()}`);
  }

  async listCrmOffers(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ data: CrmOfferItem[]; total: number }>(`/admission-crm/offers?${qs.toString()}`);
  }

  async getCrmIvrDashboard(params?: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    return this.request<{ kpis: Record<string, any>; counsellorMetrics: any[]; data: CrmCallItem[] }>(
      `/admission-crm/calls?${qs.toString()}`
    );
  }

  async listCrmAssignmentRules() {
    return this.request<{ data: CrmAssignmentRuleItem[]; total: number }>('/admission-crm/assignment-rules');
  }

  async getCrmSettings() {
    return this.request<Record<string, any>>('/admission-crm/settings');
  }

  async getCrmWhatsAppIntegration() {
    return this.request<Record<string, any>>('/admission-crm/settings/whatsapp');
  }

  async getCrmTeamLeadDashboard(teamId?: string) {
    const qs = teamId ? `?team_id=${encodeURIComponent(teamId)}` : '';
    return this.request<{ roleTier: string; teams: any[]; counsellorMonitoring: any[] }>(
      `/admission-crm/team-lead-dashboard${qs}`
    );
  }

  async verifyCrmChallan(id: string, payload?: { mode?: string; instrument_no?: string; amount?: string }) {
    return this.request<Record<string, any>>(`/admission-crm/challans/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  }

  // --- Fees & Online Payment (/fees) ---
  async getFeesDashboard(academicYearId?: string) {
    const qs = academicYearId ? `?academic_year_id=${encodeURIComponent(academicYearId)}` : '';
    return this.request<import('./fees-types.js').FeesDashboardResponse>(`/fees/dashboard${qs}`);
  }

  async getFeesSettings() {
    return this.request<Record<string, any>>('/fees/settings');
  }

  async listFeeStructures(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./fees-types.js').FeeStructureRecord[]; total: number }>(`/fees/structures${qs}`);
  }

  async searchFeesQuickCollectStudents(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: any[]; total: number }>(`/fees/quick-collect/students${qs}`);
  }

  async getStudentFeeProfile(studentId: string, collectionDate?: string) {
    const qs = collectionDate ? `?collection_date=${encodeURIComponent(collectionDate)}` : '';
    return this.request<Record<string, any>>(`/fees/quick-collect/students/${studentId}${qs}`);
  }

  async collectFeePayment(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/fees/collect', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async verifyFeeChallan(id: string, payload?: Record<string, any>) {
    return this.request<Record<string, any>>(`/fees/challans/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  }

  async getFeesReportsCatalog() {
    return this.request<{ reports: Array<{ code: string; category: string; title: string; description: string }>; total: number }>(
      '/fees/reports/catalog'
    );
  }

  async runFeesReport(reportCode: string, params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(`/fees/reports/${reportCode}${qs}`);
  }

  async getStudentFeesPortalDashboard(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./fees-types.js').StudentFeesPortalResponse>(`/fees/student/dashboard${qs}`);
  }

  // --- Accounting & Purchasing (/accounting) ---
  async getAccountingDashboard() {
    return this.request<import('./accounting-types.js').AccountingDashboardResponse>('/accounting/dashboard');
  }

  async getAccountingSettings() {
    return this.request<Record<string, any>>('/accounting/settings');
  }

  async listVendors(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./accounting-types.js').VendorRecord[]; total: number }>(
      `/accounting/vendors${qs}`
    );
  }

  async listPurchaseRequests(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: any[]; total: number }>(`/accounting/purchase-requests${qs}`);
  }

  async compareQuotations(requestId: string) {
    return this.request<Record<string, any>>(`/accounting/purchase-requests/${requestId}/compare-quotations`);
  }

  async listPurchaseOrders(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./accounting-types.js').PurchaseOrderRecord[]; total: number }>(
      `/accounting/purchase-orders${qs}`
    );
  }

  async decidePurchaseOrder(id: string, payload: { decision: 'approved' | 'rejected'; remark?: string }) {
    return this.request<Record<string, any>>(`/accounting/purchase-orders/${id}/decide`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async sendPurchaseOrder(id: string) {
    return this.request<Record<string, any>>(`/accounting/purchase-orders/${id}/send`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  async listAccountingExpenses(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: any[]; total: number; estimation_summary: Record<string, string> }>(
      `/accounting/expenses${qs}`
    );
  }

  async listCashbookEntries(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: any[]; total: number; balance_summary: Record<string, string> }>(
      `/accounting/cashbook${qs}`
    );
  }

  // --- Website Integration (Prompt 17) ---
  async getWebsiteIntegrationOverview() {
    return this.request<import('./website-integration-types.js').WebsiteIntegrationOverviewResponse>(
      '/website-integration/overview'
    );
  }

  async provisionStandardWebsiteIntegrations() {
    return this.request<{ provisioned_count: number; created_widgets: import('./website-integration-types.js').WebsiteWidgetRecord[] }>(
      '/website-integration/provision-defaults',
      { method: 'POST', body: JSON.stringify({}) }
    );
  }

  async listWebsiteWidgets(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./website-integration-types.js').WebsiteWidgetRecord[]; total: number }>(
      `/website-integration/widgets${qs}`
    );
  }

  async createWebsiteWidget(payload: {
    kind: import('./website-integration-types.js').WebsiteWidgetKind;
    title: string;
    config?: Record<string, any>;
    is_active?: boolean;
  }) {
    return this.request<import('./website-integration-types.js').WebsiteWidgetRecord>(
      '/website-integration/widgets',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async updateWebsiteWidget(id: string, payload: Record<string, any>) {
    return this.request<import('./website-integration-types.js').WebsiteWidgetRecord>(
      `/website-integration/widgets/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    );
  }

  async regenerateWebsiteWidgetToken(id: string) {
    return this.request<import('./website-integration-types.js').WebsiteWidgetRecord>(
      `/website-integration/widgets/${id}/regenerate-token`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  }

  async previewWebsiteWidget(id: string, params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./website-integration-types.js').PublicWebsiteWidgetFeedResponse>(
      `/website-integration/widgets/${id}/preview${qs}`
    );
  }

  async listWebsiteAllowedOrigins(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./website-integration-types.js').WebsiteAllowedOriginRecord[]; total: number }>(
      `/website-integration/allowed-origins${qs}`
    );
  }

  async createWebsiteAllowedOrigin(payload: { kind: 'domain' | 'ip'; value: string; integration?: string }) {
    return this.request<import('./website-integration-types.js').WebsiteAllowedOriginRecord>(
      '/website-integration/allowed-origins',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async renderPublicWebsiteWidget(token: string, params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./website-integration-types.js').PublicWebsiteWidgetFeedResponse>(
      `/website-integration/public/widgets/${token}${qs}`
    );
  }

  // --- Courses / Course Management (Prompt 18) ---
  async getCourseManagementOverview(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./course-management-types.js').CourseManagementOverviewResponse>(
      `/course-management/overview${qs}`
    );
  }

  async listCourses(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./course-management-types.js').CourseRecord[]; total: number }>(
      `/course-management/courses${qs}`
    );
  }

  async createCourse(payload: Record<string, any>) {
    return this.request<import('./course-management-types.js').CourseRecord>('/course-management/courses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateCourse(id: string, payload: Record<string, any>) {
    return this.request<import('./course-management-types.js').CourseRecord>(`/course-management/courses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async setCourseExperientialTag(id: string, is_experiential: boolean) {
    return this.request<import('./course-management-types.js').CourseRecord>(
      `/course-management/courses/${id}/experiential-tag`,
      { method: 'POST', body: JSON.stringify({ is_experiential }) }
    );
  }

  async listCourseOfferings(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./course-management-types.js').CourseOfferingRecord[]; total: number }>(
      `/course-management/offerings${qs}`
    );
  }

  async createCourseOffering(payload: {
    course_id: string | number;
    term_id: string | number;
    section_id?: string | number | null;
    status?: import('./course-management-types.js').OfferingStatusOption;
  }) {
    return this.request<Record<string, any>>('/course-management/offerings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async removeCourseOfferingFromGroup(id: string) {
    return this.request<{ removed: boolean; id: string }>(
      `/course-management/offerings/${id}/remove-from-group`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  }

  async copyCoursesFromPreviousYear(payload: Record<string, any>) {
    return this.request<import('./course-management-types.js').CopyPreviousYearCoursesResponse>(
      '/course-management/copy-from-previous-year',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async listCourseGroups(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./course-management-types.js').CourseGroupRecord[]; total: number }>(
      `/course-management/course-groups${qs}`
    );
  }

  async listOfferingBatches(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./course-management-types.js').OfferingBatchRecord[]; total: number }>(
      `/course-management/offering-batches${qs}`
    );
  }

  async createOfferingBatch(payload: {
    offering_id: string | number;
    name: string;
    employee_id?: string | number | null;
  }) {
    return this.request<import('./course-management-types.js').OfferingBatchRecord>(
      '/course-management/offering-batches',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async addOfferingBatchMembers(payload: {
    batch_id: string | number;
    student_id?: string | number;
    student_ids?: Array<string | number>;
  }) {
    return this.request<Record<string, any>>('/course-management/offering-batch-members', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listCourseRegistrations(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./course-management-types.js').CourseRegistrationRecord[]; total: number }>(
      `/course-management/course-registrations${qs}`
    );
  }

  async createCourseRegistrations(payload: {
    offering_id: string | number;
    student_id?: string | number;
    student_ids?: Array<string | number>;
    attempt_type?: import('./course-management-types.js').CourseAttemptTypeOption;
  }) {
    return this.request<Record<string, any>>('/course-management/course-registrations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async assignOfferingFaculty(payload: {
    offering_id: string | number;
    employee_id: string | number;
    role?: import('./course-management-types.js').OfferingFacultyRoleOption;
    from_date?: string;
    to_date?: string | null;
  }) {
    return this.request<import('./course-management-types.js').OfferingFacultyRecord>(
      '/course-management/offering-faculty',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async importOfferingFacultyCsv(payload: { csv: string; mode?: 'insert' | 'update' | 'upsert' }) {
    return this.request<Record<string, any>>('/course-management/offering-faculty/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getExperientialLearningReport(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./course-management-types.js').ExperientialLearningReportResponse>(
      `/course-management/reports/experiential-learning${qs}`
    );
  }

  async getCbcsImplementationReport(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./course-management-types.js').CbcsImplementationReportResponse>(
      `/course-management/reports/cbcs-implementation${qs}`
    );
  }

  // --- Syllabus / Syllabus Management (Prompt 19) ---
  async getSyllabusOverview(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./syllabus-types.js').SyllabusOverviewResponse>(`/syllabus/overview${qs}`);
  }

  async getCourseSyllabusTree(courseId: string) {
    return this.request<import('./syllabus-types.js').CourseSyllabusTreeResponse>(
      `/syllabus/courses/${courseId}/tree`
    );
  }

  async createSyllabusUnit(payload: Record<string, any>) {
    return this.request<import('./syllabus-types.js').SyllabusUnitNode>('/syllabus/units', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async createSyllabusTopic(payload: Record<string, any>) {
    return this.request<import('./syllabus-types.js').SyllabusTopicNode>('/syllabus/topics', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async addSyllabusSubtopic(parentTopicId: string, payload: Record<string, any>) {
    return this.request<import('./syllabus-types.js').SyllabusSubtopicNode>(
      `/syllabus/topics/${parentTopicId}/subtopics`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async assignSyllabusTopicInstructor(topicId: string, instructor_employee_id: string | number | null) {
    return this.request<import('./syllabus-types.js').SyllabusTopicNode>(
      `/syllabus/topics/${topicId}/assign-instructor`,
      { method: 'POST', body: JSON.stringify({ instructor_employee_id }) }
    );
  }

  async importSyllabusCsv(payload: { csv: string; mode?: 'insert' | 'update' | 'upsert' }) {
    return this.request<Record<string, any>>('/syllabus/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listSyllabusEditAccess(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./syllabus-types.js').SyllabusEditAccessRecord[]; total: number }>(
      `/syllabus/edit-access${qs}`
    );
  }

  async toggleSyllabusEditAccess(offeringId: string, is_open?: boolean) {
    return this.request<import('./syllabus-types.js').SyllabusEditAccessRecord>(
      `/syllabus/edit-access/${offeringId}/toggle`,
      { method: 'POST', body: JSON.stringify(is_open !== undefined ? { is_open } : {}) }
    );
  }

  async reorderCourseOutcomes(course_id: string | number, ordered_co_ids: Array<string | number>) {
    return this.request<{ course_id: string; course_outcomes: import('./syllabus-types.js').CourseOutcomeRecord[] }>(
      '/syllabus/course-outcomes/reorder',
      { method: 'POST', body: JSON.stringify({ course_id, ordered_co_ids }) }
    );
  }

  async getStudentOutcomeVisibilitySettings() {
    return this.request<import('./syllabus-types.js').StudentOutcomeVisibilitySettings>(
      '/syllabus/settings/outcome-visibility'
    );
  }

  async updateStudentOutcomeVisibilitySettings(payload: {
    show_co_to_students: boolean;
    show_lo_to_students: boolean;
    hidden_course_ids?: Array<string | number>;
  }) {
    return this.request<import('./syllabus-types.js').StudentOutcomeVisibilitySettings>(
      '/syllabus/settings/outcome-visibility',
      { method: 'PUT', body: JSON.stringify(payload) }
    );
  }

  async getStudentCourseSyllabus(courseId: string) {
    return this.request<Record<string, any>>(`/syllabus/student/courses/${courseId}`);
  }

  // --- Timetable and sessions (Prompt 20) ---
  async getTimetableOverview(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./timetable-types.js').TimetableOverviewResponse>(`/timetable/overview${qs}`);
  }

  async getTimetableCalendar(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./timetable-types.js').TimetableCalendarViewResponse>(`/timetable/calendar${qs}`);
  }

  async listTimetableSlots(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./timetable-types.js').TimetableSlotRecord[]; total: number }>(
      `/timetable/slots${qs}`
    );
  }

  async createTimetableSlot(payload: {
    offering_id: string | number;
    weekday: number;
    starts_at: string;
    ends_at: string;
    room?: string | null;
    employee_id?: string | number | null;
  }) {
    return this.request<import('./timetable-types.js').TimetableSlotRecord>('/timetable/slots', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async generateSessionsFromTimetableSlots(payload: {
    offering_id?: string | number | null;
    term_id?: string | number | null;
    from_date?: string;
    to_date?: string;
    session_type?: import('./timetable-types.js').TimetableSessionType;
    kind?: import('./timetable-types.js').TimetableSessionKind;
    teaching_method?: string | null;
  }) {
    return this.request<{
      generated_count: number;
      skipped_existing_count: number;
      skipped_holiday_count: number;
      skipped_overlap_count: number;
      created_session_ids: string[];
    }>('/timetable/slots/generate-sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listClassSessions(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./timetable-types.js').ClassSessionRecord[]; total: number }>(
      `/timetable/sessions${qs}`
    );
  }

  async createClassSession(payload: Record<string, any>) {
    return this.request<import('./timetable-types.js').ClassSessionRecord>('/timetable/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateClassSession(id: string, payload: Record<string, any>) {
    return this.request<import('./timetable-types.js').ClassSessionRecord>(`/timetable/sessions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async markClassSessionComplete(id: string, payload?: { topic_ids?: Array<string | number>; remarks?: string }) {
    return this.request<import('./timetable-types.js').ClassSessionRecord>(`/timetable/sessions/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  }

  async setClassSessionTopics(
    sessionId: string,
    payload: { topic_ids: Array<string | number>; mark_covered?: boolean }
  ) {
    return this.request<import('./timetable-types.js').ClassSessionRecord>(`/timetable/sessions/${sessionId}/topics`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async attachSessionMaterial(sessionId: string, payload: Record<string, any>) {
    return this.request<import('./timetable-types.js').SessionMaterialRecord>(
      `/timetable/sessions/${sessionId}/materials`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async importClassSessionsCsv(payload: { csv: string; mode?: 'insert' | 'update' | 'upsert' }) {
    return this.request<Record<string, any>>('/timetable/sessions/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listTimetableSessionRules(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      scope_program_id: string | null;
      catalog: import('./timetable-types.js').AcademicRuleCatalogItem[];
      data: any[];
      total: number;
    }>(`/timetable/rules${qs}`);
  }

  async upsertTimetableSessionRule(payload: {
    rule_code: import('./timetable-types.js').AcademicRuleCode;
    is_enabled: boolean;
    program_id?: string | number | null;
    value?: Record<string, any> | null;
  }) {
    return this.request<Record<string, any>>('/timetable/rules', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listSessionRequests(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./timetable-types.js').SessionRequestRecord[]; total: number }>(
      `/timetable/session-requests${qs}`
    );
  }

  async createSessionRequest(payload: {
    offering_id: string | number;
    requested_by?: string | number;
    kind: string;
    details: Record<string, any>;
  }) {
    return this.request<import('./timetable-types.js').SessionRequestRecord>('/timetable/session-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async approveSessionRequest(id: string, payload?: { remark?: string; create_session?: boolean }) {
    return this.request<import('./timetable-types.js').SessionRequestRecord>(
      `/timetable/session-requests/${id}/approve`,
      { method: 'POST', body: JSON.stringify(payload || {}) }
    );
  }

  async listSessionTransferRequests(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./timetable-types.js').SessionTransferRequestRecord[]; total: number }>(
      `/timetable/transfer-requests${qs}`
    );
  }

  async acceptSessionTransferRequest(id: string, payload?: { remark?: string }) {
    return this.request<import('./timetable-types.js').SessionTransferRequestRecord>(
      `/timetable/transfer-requests/${id}/accept`,
      { method: 'POST', body: JSON.stringify(payload || {}) }
    );
  }

  async getFacultyTeachingHoursReport(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./timetable-types.js').FacultyTeachingHoursReportResponse>(
      `/timetable/reports/faculty-teaching-hours${qs}`
    );
  }

  async getEnhancedAttendanceReport(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./timetable-types.js').EnhancedAttendanceReportResponse>(
      `/timetable/reports/enhanced-attendance${qs}`
    );
  }

  async confirmTimetableRecentUpdate(payload: { confirmed_resolved: boolean; notes?: string }) {
    return this.request<Record<string, any>>('/timetable/diagnostics/confirm-update', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Academic planning and attendance (Prompt 21) ---
  async getAcademicPlanningOverview(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./academic-planning-types.js').AcademicPlanningOverviewResponse>(
      `/academic-planning/overview${qs}`
    );
  }

  async getAcademicPlanningCourseDashboard(offeringId: string) {
    return this.request<import('./academic-planning-types.js').AcademicPlanningCourseDashboardResponse>(
      `/academic-planning/offerings/${offeringId}/dashboard`
    );
  }

  async getAcademicPlanningAttendanceMatrix(offeringId: string, params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./academic-planning-types.js').AcademicPlanningAttendanceMatrixResponse>(
      `/academic-planning/offerings/${offeringId}/attendance-matrix${qs}`
    );
  }

  async markAcademicPlanningSessionAttendance(
    sessionId: string,
    payload: {
      records?: Array<{ student_id: string | number; status: 'P' | 'A' | 'L' | 'E' }>;
      absent_identifiers_csv?: string;
      default_status?: 'P' | 'A';
      mark_session_complete?: boolean;
      dispatch_notifications?: boolean;
    }
  ) {
    return this.request<Record<string, any>>(`/academic-planning/sessions/${sessionId}/attendance`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async createAcademicPlanningStudentLeave(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/academic-planning/student-leaves', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async approveAcademicPlanningStudentLeave(id: string) {
    return this.request<Record<string, any>>(`/academic-planning/student-leaves/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  async syncAcademicPlanningBiometric(payload: { punches?: Array<Record<string, any>> }) {
    return this.request<{
      punches_ingested: number;
      punches_processed: number;
      attendance_records_marked: number;
    }>('/academic-planning/biometric/sync', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async dispatchAcademicPlanningNotifications(payload: Record<string, any>) {
    return this.request<{
      rules_evaluated: number;
      students_matched: number;
      emails_sent: number;
      push_notifications_sent: number;
      sms_sent: number;
    }>('/academic-planning/notification-rules/dispatch', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async acceptAcademicPlanningTransfer(id: string, remark?: string) {
    return this.request<Record<string, any>>(`/academic-planning/transfer-requests/${id}/accept`, {
      method: 'POST',
      body: JSON.stringify(remark ? { remark } : {}),
    });
  }

  async getFacultyAcademicPlanningPortal(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(`/academic-planning/faculty/portal${qs}`);
  }

  async getStudentAcademicPlanningPortal(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./academic-planning-types.js').StudentAcademicPlanningPortalResponse>(
      `/academic-planning/student/portal${qs}`
    );
  }

  async getParentAcademicPlanningPortal(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./academic-planning-types.js').ParentAcademicPlanningPortalResponse>(
      `/academic-planning/parent/portal${qs}`
    );
  }

  // --- Outcome-based education (outcomes) endpoints ---
  async getOutcomesOverview(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./outcomes-types.js').OutcomesDashboardOverviewResponse>(`/outcomes/overview${qs}`);
  }

  async listProgramOutcomes(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./outcomes-types.js').ProgramOutcomeItem[];
      total: number;
      po_vs_pso_guide: { PO: string; PSO: string };
    }>(`/outcomes/program-outcomes${qs}`);
  }

  async createProgramOutcome(payload: Record<string, any>) {
    return this.request<import('./outcomes-types.js').ProgramOutcomeItem>('/outcomes/program-outcomes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateProgramOutcome(id: string, payload: Record<string, any>) {
    return this.request<import('./outcomes-types.js').ProgramOutcomeItem>(`/outcomes/program-outcomes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async deleteProgramOutcome(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/outcomes/program-outcomes/${id}`, {
      method: 'DELETE',
    });
  }

  async listObePeos(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./outcomes-types.js').PeoItem[]; total: number }>(`/outcomes/peos${qs}`);
  }

  async listDepartmentMissions(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./outcomes-types.js').DepartmentMissionItem[]; total: number }>(
      `/outcomes/missions${qs}`
    );
  }

  async listObeSettings(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ settings: Array<Record<string, any>>; attainment_rules: Array<Record<string, any>> }>(
      `/outcomes/settings${qs}`
    );
  }

  async upsertObeSetting(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/outcomes/settings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async computeObeAttainment(payload: Record<string, any>) {
    return this.request<import('./outcomes-types.js').ObeComputeAttainmentResponse>('/outcomes/attainment/compute', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getOutcomesReport(reportKey: string, params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(`/outcomes/reports/${reportKey}${qs}`);
  }

  // --- Question bank (question_bank) endpoints ---
  async getQuestionBankOverview(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./question-bank-types.js').QuestionBankOverviewResponse>(
      `/question-bank/overview${qs}`
    );
  }

  async listQuestionBankQuestions(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./question-bank-types.js').QuestionRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/question-bank/questions${qs}`);
  }

  async getQuestionBankQuestion(id: string) {
    return this.request<import('./question-bank-types.js').QuestionRecord>(`/question-bank/questions/${id}`);
  }

  async createQuestionBankQuestion(payload: Record<string, any>) {
    return this.request<import('./question-bank-types.js').QuestionRecord>('/question-bank/questions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateQuestionBankQuestion(id: string, payload: Record<string, any>) {
    return this.request<import('./question-bank-types.js').QuestionRecord>(`/question-bank/questions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async deactivateQuestionBankQuestion(id: string) {
    return this.request<{ id: string; is_active: boolean }>(`/question-bank/questions/${id}/deactivate`, {
      method: 'POST',
    });
  }

  async activateQuestionBankQuestion(id: string) {
    return this.request<{ id: string; is_active: boolean }>(`/question-bank/questions/${id}/activate`, {
      method: 'POST',
    });
  }

  async deleteQuestionBankQuestion(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/question-bank/questions/${id}`, {
      method: 'DELETE',
    });
  }

  async listQuestionBankPaperSets(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./question-bank-types.js').PaperSetRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/question-bank/paper-sets${qs}`);
  }

  async getQuestionBankPaperSet(id: string) {
    return this.request<import('./question-bank-types.js').PaperSetRecord>(`/question-bank/paper-sets/${id}`);
  }

  async createQuestionBankPaperSet(payload: Record<string, any>) {
    return this.request<import('./question-bank-types.js').PaperSetRecord>('/question-bank/paper-sets', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateQuestionBankPaperSet(id: string, payload: Record<string, any>) {
    return this.request<import('./question-bank-types.js').PaperSetRecord>(`/question-bank/paper-sets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async deleteQuestionBankPaperSet(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/question-bank/paper-sets/${id}`, {
      method: 'DELETE',
    });
  }

  async listQuestionBankPaperQuestions(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./question-bank-types.js').PaperQuestionRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/question-bank/paper-questions${qs}`);
  }

  async addQuestionBankPaperQuestion(payload: Record<string, any>) {
    return this.request<import('./question-bank-types.js').PaperQuestionRecord>('/question-bank/paper-questions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateQuestionBankPaperQuestion(setId: string, questionId: string, payload: Record<string, any>) {
    return this.request<import('./question-bank-types.js').PaperQuestionRecord>(
      `/question-bank/paper-questions/${setId}/${questionId}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  }

  async removeQuestionBankPaperQuestion(setId: string, questionId: string) {
    return this.request<{ deleted: boolean; set_id: string; question_id: string }>(
      `/question-bank/paper-questions/${setId}/${questionId}`,
      { method: 'DELETE' }
    );
  }

  async getQuestionBankInstituteLoginUrl() {
    return this.request<import('./question-bank-types.js').QuestionBankInstituteLoginUrlResponse>(
      '/question-bank/institute-login-url'
    );
  }

  async updateQuestionBankInstituteLoginUrl(payload: Record<string, any>) {
    return this.request<import('./question-bank-types.js').QuestionBankInstituteLoginUrlResponse>(
      '/question-bank/institute-login-url',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  }

  async getQuestionBankForgotPasswordWorkspace() {
    return this.request<import('./question-bank-types.js').QuestionBankForgotPasswordWorkspaceResponse>(
      '/question-bank/forgot-password'
    );
  }

  async initiateQuestionBankForgotPassword(payload: { identifier: string; channel?: 'email' | 'sms' }) {
    return this.request<Record<string, any>>('/question-bank/forgot-password/initiate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async resetQuestionBankForgotPassword(payload: {
    challenge_id: string | number;
    identifier: string;
    otp: string;
    new_password: string;
  }) {
    return this.request<Record<string, any>>('/question-bank/forgot-password/reset', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async printQuestionBankPdf(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/question-bank/print', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Online Exams (Prompt 24 — module code: online_exam) ---

  async getOnlineExamOverview(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./online-exam-types.js').OnlineExamOverviewResponse>(`/online-exam/overview${qs}`);
  }

  async listOnlineExams(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./online-exam-types.js').OnlineExamRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/online-exam/exams${qs}`);
  }

  async getOnlineExam(id: string) {
    return this.request<import('./online-exam-types.js').OnlineExamRecord>(`/online-exam/exams/${id}`);
  }

  async getOnlineExamDetails(id: string) {
    return this.request<Record<string, any>>(`/online-exam/exams/${id}/details`);
  }

  async previewOnlineExamPaper(examId: string, setId?: string) {
    const qs = setId ? `?set_id=${encodeURIComponent(setId)}` : '';
    return this.request<Record<string, any>>(`/online-exam/exams/${examId}/preview${qs}`);
  }

  async createOnlineExam(payload: Record<string, any>) {
    return this.request<import('./online-exam-types.js').OnlineExamRecord>('/online-exam/exams', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateOnlineExam(id: string, payload: Record<string, any>) {
    return this.request<import('./online-exam-types.js').OnlineExamRecord>(`/online-exam/exams/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async copyOnlineExam(id: string, payload?: Record<string, any>) {
    return this.request<import('./online-exam-types.js').OnlineExamRecord>(`/online-exam/exams/${id}/copy`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  }

  async updateOnlineExamStatus(id: string, payload: Record<string, any>) {
    return this.request<import('./online-exam-types.js').OnlineExamRecord>(`/online-exam/exams/${id}/status`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteOnlineExam(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/online-exam/exams/${id}`, {
      method: 'DELETE',
    });
  }

  async listOnlineExamQuestions(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: Array<Record<string, any>>;
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/online-exam/questions${qs}`);
  }

  async createOnlineExamQuestion(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/online-exam/questions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async copyOnlineExamQuestion(id: string, payload?: Record<string, any>) {
    return this.request<Record<string, any>>(`/online-exam/questions/${id}/copy`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  }

  async updateOnlineExamQuestion(id: string, payload: Record<string, any>) {
    return this.request<Record<string, any>>(`/online-exam/questions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async bulkUpdateOnlineExamQuestions(payload: Record<string, any>) {
    return this.request<{ updated_count: number; question_ids: string[] }>('/online-exam/questions/bulk-update', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteOnlineExamQuestion(id: string) {
    return this.request<{ deleted: boolean; deactivated?: boolean; id: string }>(`/online-exam/questions/${id}`, {
      method: 'DELETE',
    });
  }

  async listOnlineExamPaperQuestions(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./online-exam-types.js').OnlineExamPaperQuestionRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/online-exam/paper-questions${qs}`);
  }

  async addOnlineExamPaperQuestions(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/online-exam/paper-questions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateOnlineExamPaperQuestion(setId: string, questionId: string, payload: Record<string, any>) {
    return this.request<import('./online-exam-types.js').OnlineExamPaperQuestionRecord>(
      `/online-exam/paper-questions/${setId}/${questionId}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  }

  async bulkDeleteOnlineExamPaperQuestions(payload: { set_id: string | number; question_ids: Array<string | number> }) {
    return this.request<{ deleted_count: number; set_id: string }>('/online-exam/paper-questions/bulk-delete', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getOnlineExamAssignDashboard(examId: string, params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./online-exam-types.js').OnlineExamAssignDashboardResponse>(
      `/online-exam/exams/${examId}/assign-dashboard${qs}`
    );
  }

  async listOnlineExamAssignments(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./online-exam-types.js').OnlineExamAssignmentRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/online-exam/exam-assignments${qs}`);
  }

  async createOnlineExamAssignment(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/online-exam/exam-assignments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async createOnlineExamRemedialAssignment(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/online-exam/exam-assignments/remedial', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getOnlineExamResultAnalysis(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./online-exam-types.js').OnlineExamResultAnalysisResponse>(
      `/online-exam/result-analysis${qs}`
    );
  }

  async listOnlineExamAttempts(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./online-exam-types.js').OnlineExamAttemptRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/online-exam/exam-attempts${qs}`);
  }

  async listOnlineExamProctorEvents(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./online-exam-types.js').OnlineExamProctorEventRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/online-exam/proctor-events${qs}`);
  }

  async logOnlineExamProctorEvent(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/online-exam/proctor-events', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listOnlineExamLearnerLevelRules(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./online-exam-types.js').OnlineExamLearnerLevelRuleRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/online-exam/learner-level-rules${qs}`);
  }

  async upsertOnlineExamLearnerLevelRule(payload: Record<string, any>, id?: string) {
    return this.request<import('./online-exam-types.js').OnlineExamLearnerLevelRuleRecord>(
      id ? `/online-exam/learner-level-rules/${id}` : '/online-exam/learner-level-rules',
      {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async getOnlineExamStudentPortal(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./online-exam-types.js').OnlineExamStudentPortalResponse>(
      `/online-exam/student/portal${qs}`
    );
  }

  async startOnlineExamStudentAttempt(examId: string, payload?: Record<string, any>) {
    return this.request<Record<string, any>>(`/online-exam/student/exams/${examId}/start`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  }

  async saveOnlineExamStudentAnswer(attemptId: string, payload: Record<string, any>) {
    return this.request<Record<string, any>>(`/online-exam/student/attempts/${attemptId}/answer`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async submitOnlineExamStudentAttempt(attemptId: string, payload?: Record<string, any>) {
    return this.request<Record<string, any>>(`/online-exam/student/attempts/${attemptId}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  }

  async getOnlineExamFacultyPortal(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(`/online-exam/faculty/portal${qs}`);
  }

  async printOnlineExamPdf(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/online-exam/print', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Assignments and internal tests (Prompt 25) ---
  async getAssignmentsOverview(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./assignments-types.js').AssignmentsOverviewResponse>(
      `/assignments/overview${qs}`
    );
  }

  async getAssignmentsCourseFileView(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ assignments: any[]; submitted_evidence: any[] }>(
      `/assignments/course-file${qs}`
    );
  }

  async getAssignmentsReports(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      by_type_summary: any[];
      assignment_sets_report: any[];
      learner_level_distribution: any[];
    }>(`/assignments/reports${qs}`);
  }

  async listAssignments(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./assignments-types.js').AssignmentRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/assignments/assignments${qs}`);
  }

  async getAssignment(id: string) {
    return this.request<import('./assignments-types.js').AssignmentRecord>(
      `/assignments/assignments/${id}`
    );
  }

  async createAssignment(payload: Record<string, any>) {
    return this.request<import('./assignments-types.js').AssignmentRecord>('/assignments/assignments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateAssignment(id: string, payload: Record<string, any>) {
    return this.request<import('./assignments-types.js').AssignmentRecord>(
      `/assignments/assignments/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  }

  async createSubAssignment(parentId: string, payload: Record<string, any>) {
    return this.request<import('./assignments-types.js').AssignmentRecord>(
      `/assignments/assignments/${parentId}/sub-assignments`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async copyAssignment(id: string, payload?: Record<string, any>) {
    return this.request<import('./assignments-types.js').AssignmentRecord>(
      `/assignments/assignments/${id}/copy`,
      {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      }
    );
  }

  async closeAssignmentGrading(id: string) {
    return this.request<import('./assignments-types.js').AssignmentRecord>(
      `/assignments/assignments/${id}/close-grading`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    );
  }

  async reopenAssignmentGrading(id: string) {
    return this.request<import('./assignments-types.js').AssignmentRecord>(
      `/assignments/assignments/${id}/reopen-grading`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    );
  }

  async deleteAssignment(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/assignments/assignments/${id}`, {
      method: 'DELETE',
    });
  }

  async listEligibleStudentsForAssignment(assignmentId: string, params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: any[]; total: number }>(
      `/assignments/assignments/${assignmentId}/eligible-students${qs}`
    );
  }

  async assignAssignmentToStudents(assignmentId: string, payload: Record<string, any>) {
    return this.request<{ assignment_id: string; assigned_count: number; status: string }>(
      `/assignments/assignments/${assignmentId}/assign-students`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async unassignStudentsFromAssignment(assignmentId: string, studentIds: Array<string | number>) {
    return this.request<{ assignment_id: string; unassigned_count: number }>(
      `/assignments/assignments/${assignmentId}/unassign-students`,
      {
        method: 'POST',
        body: JSON.stringify({ student_ids: studentIds }),
      }
    );
  }

  async listAssignmentQuestions(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./assignments-types.js').AssignmentQuestionRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/assignments/questions${qs}`);
  }

  async addAssignmentQuestion(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/assignments/questions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listAssignmentSubmissions(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./assignments-types.js').AssignmentSubmissionRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/assignments/submissions${qs}`);
  }

  async getAssignmentSubmission(id: string) {
    return this.request<import('./assignments-types.js').AssignmentSubmissionRecord>(
      `/assignments/submissions/${id}`
    );
  }

  async gradeAssignmentSubmission(id: string, payload: Record<string, any>) {
    return this.request<import('./assignments-types.js').AssignmentSubmissionRecord>(
      `/assignments/submissions/${id}/grade`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async requestChangeOnAssignmentSubmission(id: string, feedback: string) {
    return this.request<import('./assignments-types.js').AssignmentSubmissionRecord>(
      `/assignments/submissions/${id}/request-change`,
      {
        method: 'POST',
        body: JSON.stringify({ feedback }),
      }
    );
  }

  async listAssignmentLearnerLevelRules(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./assignments-types.js').AssignmentLearnerLevelRuleRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/assignments/learner-level-rules${qs}`);
  }

  async upsertAssignmentLearnerLevelRule(payload: Record<string, any>, id?: string) {
    return this.request<import('./assignments-types.js').AssignmentLearnerLevelRuleRecord>(
      id ? `/assignments/learner-level-rules/${id}` : '/assignments/learner-level-rules',
      {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async getAssignmentsStudentPortal(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./assignments-types.js').AssignmentsStudentPortalResponse>(
      `/assignments/student/portal${qs}`
    );
  }

  async getStudentAssignmentDetails(assignmentId: string, params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(`/assignments/student/assignments/${assignmentId}${qs}`);
  }

  async submitStudentAssignment(assignmentId: string, payload: Record<string, any>) {
    return this.request<import('./assignments-types.js').AssignmentSubmissionRecord>(
      `/assignments/student/assignments/${assignmentId}/submit`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async printAssignmentPdf(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/assignments/print', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Result analysis (Prompt 26) ---
  async getResultAnalysisOverview(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./result-analysis-types.js').ResultAnalysisOverviewResponse>(
      `/result-analysis/overview${qs}`
    );
  }

  async getResultAnalysisReports(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(`/result-analysis/reports${qs}`);
  }

  async getResultAnalysisExamMonitoring(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(`/result-analysis/exam-monitoring${qs}`);
  }

  async listResultAnalysisExams(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./result-analysis-types.js').ResultAnalysisExamModuleRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/result-analysis/exams${qs}`);
  }

  async getResultAnalysisExam(id: string) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisExamModuleRecord>(
      `/result-analysis/exams/${id}`
    );
  }

  async createResultAnalysisExam(payload: Record<string, any>) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisExamModuleRecord>(
      '/result-analysis/exams',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async updateResultAnalysisExam(id: string, payload: Record<string, any>) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisExamModuleRecord>(
      `/result-analysis/exams/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  }

  async copyResultAnalysisExam(id: string, payload?: Record<string, any>) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisExamModuleRecord>(
      `/result-analysis/exams/${id}/copy`,
      {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      }
    );
  }

  async copyResultAnalysisExamQuestions(id: string, payload: Record<string, any>) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisExamModuleRecord>(
      `/result-analysis/exams/${id}/copy-questions`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async addResultAnalysisAttachment(examId: string, payload: Record<string, any>) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisExamModuleRecord>(
      `/result-analysis/exams/${examId}/attachments`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async saveResultAnalysisPaperConfig(examId: string, payload: Record<string, any>) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisExamModuleRecord>(
      `/result-analysis/exams/${examId}/paper-config`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async getResultAnalysisPaperQuality(examId: string, setId?: string) {
    const qs = setId ? `?set_id=${encodeURIComponent(setId)}` : '';
    return this.request<Record<string, any>>(`/result-analysis/exams/${examId}/paper-quality${qs}`);
  }

  async deleteResultAnalysisExam(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/result-analysis/exams/${id}`, {
      method: 'DELETE',
    });
  }

  async getResultAnalysisQuestionWise(examId: string, params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./result-analysis-types.js').ResultAnalysisQuestionWiseResponse>(
      `/result-analysis/exams/${examId}/question-wise-analysis${qs}`
    );
  }

  async enterResultAnalysisQuestionScores(payload: Record<string, any>) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisQuestionWiseResponse>(
      '/result-analysis/question-scores',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async updateResultAnalysisStudentPerformance(payload: Record<string, any>) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisQuestionWiseResponse>(
      '/result-analysis/student-performance',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async importResultAnalysisQuestionScoresCsv(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/result-analysis/question-scores/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async importResultAnalysisMarkSheetCsv(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/result-analysis/mark-sheet/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async clearResultAnalysisExamScores(payload: { exam_id: string | number; student_id?: string | number }) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisQuestionWiseResponse>(
      '/result-analysis/question-scores/clear',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async listResultAnalysisSheets(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./result-analysis-types.js').ResultAnalysisSheetRecord[];
      total: number;
    }>(`/result-analysis/result-sheets${qs}`);
  }

  async getResultAnalysisSheet(id: string, params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./result-analysis-types.js').ResultAnalysisSheetRecord>(
      `/result-analysis/result-sheets/${id}${qs}`
    );
  }

  async upsertResultAnalysisSheet(payload: Record<string, any>, id?: string) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisSheetRecord>(
      id ? `/result-analysis/result-sheets/${id}` : '/result-analysis/result-sheets',
      {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async publishResultAnalysisSheet(id: string) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisSheetRecord>(
      `/result-analysis/result-sheets/${id}/publish`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    );
  }

  async unpublishResultAnalysisSheet(id: string) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisSheetRecord>(
      `/result-analysis/result-sheets/${id}/unpublish`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    );
  }

  async listResultAnalysisUpdateRequests(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./result-analysis-types.js').ResultAnalysisUpdateRequestRecord[];
      total: number;
    }>(`/result-analysis/result-update-requests${qs}`);
  }

  async createResultAnalysisUpdateRequest(payload: { result_sheet_id: string | number; reason: string }) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisUpdateRequestRecord>(
      '/result-analysis/result-update-requests',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async decideResultAnalysisUpdateRequest(
    id: string,
    payload: { status: 'approved' | 'declined'; remark?: string }
  ) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisUpdateRequestRecord>(
      `/result-analysis/result-update-requests/${id}/decide`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async getResultAnalysisOutcomes(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./result-analysis-types.js').ResultAnalysisOutcomeOverviewResponse>(
      `/result-analysis/outcomes${qs}`
    );
  }

  async computeResultAnalysisAttainment(payload: Record<string, any>) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisOutcomeOverviewResponse>(
      '/result-analysis/attainment/calculate',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async listResultAnalysisTemplates(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./result-analysis-types.js').ResultAnalysisExamModuleTemplateRecord[];
      total: number;
    }>(`/result-analysis/templates${qs}`);
  }

  async upsertResultAnalysisTemplate(payload: Record<string, any>, id?: string) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisExamModuleTemplateRecord>(
      id ? `/result-analysis/templates/${id}` : '/result-analysis/templates',
      {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async assignResultAnalysisTemplateUsers(payload: {
    template_id: string | number;
    user_ids: Array<string | number>;
  }) {
    return this.request<import('./result-analysis-types.js').ResultAnalysisExamModuleTemplateRecord>(
      '/result-analysis/template-users',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async getResultAnalysisFacultyPortal(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(`/result-analysis/faculty/portal${qs}`);
  }

  async getResultAnalysisStudentPortal(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./result-analysis-types.js').ResultAnalysisStudentPortalResponse>(
      `/result-analysis/student/portal${qs}`
    );
  }

  async getResultAnalysisParentPortal(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(`/result-analysis/parent/portal${qs}`);
  }

  async printResultAnalysisPdf(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/result-analysis/print', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // =========================================================================
  // Rubrics and Projects (Prompt 27 — /api/v1/rubrics)
  // =========================================================================

  async getRubricsOverview(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./rubrics-types.js').RubricsOverviewResponse>(`/rubrics/overview${qs}`);
  }

  async listRubricsPerformanceIndicators(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: Array<Record<string, any>>; total: number }>(
      `/rubrics/performance-indicators${qs}`
    );
  }

  async listRubricsProjectTypes(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./rubrics-types.js').ProjectTypeOptionRecord[];
      total: number;
    }>(`/rubrics/project-types${qs}`);
  }

  async upsertRubricsProjectType(payload: Record<string, any>, id?: string) {
    return this.request<import('./rubrics-types.js').ProjectTypeOptionRecord>(
      id ? `/rubrics/project-types/${id}` : '/rubrics/project-types',
      {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async deleteRubricsProjectType(id: string) {
    return this.request<{ deleted: boolean; deactivated: boolean; id: string }>(
      `/rubrics/project-types/${id}`,
      { method: 'DELETE' }
    );
  }

  async listRubrics(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./rubrics-types.js').RubricRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/rubrics/rubrics${qs}`);
  }

  async getRubric(id: string) {
    return this.request<import('./rubrics-types.js').RubricRecord>(`/rubrics/rubrics/${id}`);
  }

  async upsertRubric(payload: Record<string, any>, id?: string) {
    return this.request<import('./rubrics-types.js').RubricRecord>(
      id ? `/rubrics/rubrics/${id}` : '/rubrics/rubrics',
      {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async updateRubricFull(id: string, payload: Record<string, any>) {
    return this.request<import('./rubrics-types.js').RubricRecord>(`/rubrics/rubrics/${id}/full`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async addRubricLevelAndCategory(id: string, payload: Record<string, any>) {
    return this.request<import('./rubrics-types.js').RubricRecord>(
      `/rubrics/rubrics/${id}/levels-and-categories`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async deleteRubric(id: string) {
    return this.request<{ deleted: boolean; id: string; code: string }>(`/rubrics/rubrics/${id}`, {
      method: 'DELETE',
    });
  }

  async selectRubricCriteriaFromPi(payload: {
    rubric_id: string | number;
    pi_ids: Array<string | number>;
    custom_title?: string;
    scale?: Array<Record<string, any>>;
  }) {
    return this.request<{
      added_criteria_ids: string[];
      added_count: number;
      rubric: import('./rubrics-types.js').RubricRecord;
    }>('/rubrics/criteria/from-pi', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async addRubricCustomCategory(payload: Record<string, any>) {
    return this.request<import('./rubrics-types.js').RubricCriterionRecord>(
      '/rubrics/criteria/custom',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async listRubricProjects(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./rubrics-types.js').StudentWorkProjectRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/rubrics/projects${qs}`);
  }

  async getRubricProject(id: string) {
    return this.request<import('./rubrics-types.js').StudentWorkProjectRecord>(
      `/rubrics/projects/${id}`
    );
  }

  async upsertRubricProject(payload: Record<string, any>, id?: string) {
    return this.request<import('./rubrics-types.js').StudentWorkProjectRecord>(
      id ? `/rubrics/projects/${id}` : '/rubrics/projects',
      {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async updateRubricProjectBasicDetails(id: string, payload: Record<string, any>) {
    return this.request<import('./rubrics-types.js').StudentWorkProjectRecord>(
      `/rubrics/projects/${id}/basic-details`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  }

  async addRubricProjectMembers(id: string, studentIds: Array<string | number>) {
    return this.request<import('./rubrics-types.js').StudentWorkProjectRecord>(
      `/rubrics/projects/${id}/members`,
      {
        method: 'POST',
        body: JSON.stringify({ student_ids: studentIds }),
      }
    );
  }

  async removeRubricProjectMember(id: string, studentId: string) {
    return this.request<import('./rubrics-types.js').StudentWorkProjectRecord>(
      `/rubrics/projects/${id}/members/${studentId}`,
      { method: 'DELETE' }
    );
  }

  async manageRubricProjectRubrics(
    id: string,
    rubrics: Array<{ rubric_id: string | number; weight_pct?: number | string }>,
    notes?: string
  ) {
    return this.request<import('./rubrics-types.js').StudentWorkProjectRecord>(
      `/rubrics/projects/${id}/rubrics`,
      {
        method: 'PUT',
        body: JSON.stringify({ rubrics, notes }),
      }
    );
  }

  async editRubricProjectTypeWeightage(id: string, payload: Record<string, any>) {
    return this.request<import('./rubrics-types.js').StudentWorkProjectRecord>(
      `/rubrics/projects/${id}/type-weightage`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  }

  async evaluateRubricProjectStudent(id: string, payload: Record<string, any>) {
    return this.request<{
      evaluated_student: import('./rubrics-types.js').ProjectAttendeeEvaluationRecord;
      navigate_requested: 'stay' | 'previous' | 'next';
      navigate_to_student_id: string;
      project: import('./rubrics-types.js').StudentWorkProjectRecord;
    }>(`/rubrics/projects/${id}/evaluate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteRubricProject(id: string) {
    return this.request<{ deleted: boolean; id: string; title: string }>(`/rubrics/projects/${id}`, {
      method: 'DELETE',
    });
  }

  async importRubricPerformanceScoresCsv(payload: { csv: string; work_id?: string | number }) {
    return this.request<Record<string, any>>('/rubrics/scores/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async exportRubricPerformanceScoresCsv(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(`/rubrics/scores/export${qs}`);
  }

  async getRubricsProjectListReport(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./rubrics-types.js').ProjectListReportResponse>(
      `/rubrics/reports/project-list${qs}`
    );
  }

  async printRubricsPdf(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/rubrics/print', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // =========================================================================
  // Course File (Prompt 28 — /api/v1/course-file)
  // =========================================================================

  async getCourseFileOverview(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./course-file-types.js').CourseFileOverviewResponse>(
      `/course-file/overview${qs}`
    );
  }

  async listCourseFileTemplates(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./course-file-types.js').CourseFileTemplateRecord[];
      total: number;
    }>(`/course-file/templates${qs}`);
  }

  async getCourseFileTemplate(id: string) {
    return this.request<import('./course-file-types.js').CourseFileTemplateRecord>(
      `/course-file/templates/${id}`
    );
  }

  async upsertCourseFileTemplate(payload: Record<string, any>, id?: string) {
    return this.request<import('./course-file-types.js').CourseFileTemplateRecord>(
      id ? `/course-file/templates/${id}` : '/course-file/templates',
      {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async deleteCourseFileTemplate(id: string) {
    return this.request<{ deleted: boolean; deactivated: boolean; id: string }>(
      `/course-file/templates/${id}`,
      { method: 'DELETE' }
    );
  }

  async upsertCourseFileTemplateItem(payload: Record<string, any>, id?: string) {
    return this.request<import('./course-file-types.js').CourseFileTemplateItemRecord>(
      id ? `/course-file/template-items/${id}` : '/course-file/template-items',
      {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async configureCourseFileStudentListToggles(
    itemId: string,
    toggles: Record<string, boolean>
  ) {
    return this.request<import('./course-file-types.js').CourseFileTemplateItemRecord>(
      `/course-file/template-items/${itemId}/student-list-toggles`,
      {
        method: 'PUT',
        body: JSON.stringify({ toggles }),
      }
    );
  }

  async switchCourseFileAttainmentMode(itemId: string, payload: Record<string, any>) {
    return this.request<import('./course-file-types.js').CourseFileTemplateItemRecord>(
      `/course-file/template-items/${itemId}/attainment-mode`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  }

  async deleteCourseFileTemplateItem(itemId: string) {
    return this.request<{ deleted: boolean; id: string }>(
      `/course-file/template-items/${itemId}`,
      { method: 'DELETE' }
    );
  }

  async listCourseFiles(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./course-file-types.js').CourseFileRecord[];
      total: number;
    }>(`/course-file/files${qs}`);
  }

  async getCourseFile(id: string) {
    return this.request<import('./course-file-types.js').CourseFileRecord>(
      `/course-file/files/${id}`
    );
  }

  async getCourseFileItemReport(id: string, itemId: string, params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(
      `/course-file/files/${id}/items/${itemId}/report${qs}`
    );
  }

  async upsertCourseFile(payload: Record<string, any>, id?: string) {
    return this.request<import('./course-file-types.js').CourseFileRecord>(
      id ? `/course-file/files/${id}` : '/course-file/files',
      {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async upsertCourseFileEntry(payload: Record<string, any>, id?: string) {
    return this.request<import('./course-file-types.js').CourseFileRecord>(
      id ? `/course-file/entries/${id}` : '/course-file/entries',
      {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async completeCourseFile(id: string, payload: Record<string, any> = {}) {
    return this.request<{
      course_file: import('./course-file-types.js').CourseFileRecord;
      certificate: Record<string, any>;
    }>(`/course-file/files/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async verifyCourseFile(id: string, payload: Record<string, any> = {}) {
    return this.request<{
      course_file: import('./course-file-types.js').CourseFileRecord;
      certificate: Record<string, any> | null;
    }>(`/course-file/files/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async printCourseFilePdf(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/course-file/print', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // =========================================================================
  // Learning Management (Prompt 29 — /api/v1/lms)
  // =========================================================================

  async getLmsDashboard(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./lms-types.js').LmsDashboardResponse>(`/lms/dashboard${qs}`);
  }

  async listLmsCourses(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./lms-types.js').LmsCourseRecord[];
      total: number;
    }>(`/lms/courses${qs}`);
  }

  async getLmsCourse(id: string) {
    return this.request<import('./lms-types.js').LmsCourseRecord>(`/lms/courses/${id}`);
  }

  async upsertLmsCourse(payload: Record<string, any>, id?: string) {
    return this.request<import('./lms-types.js').LmsCourseRecord>(
      id ? `/lms/courses/${id}` : '/lms/courses',
      {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async updateLmsCourseConfiguration(id: string, payload: Record<string, any>) {
    return this.request<import('./lms-types.js').LmsCourseRecord>(
      `/lms/courses/${id}/configuration`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  }

  async previewLmsCourse(id: string) {
    return this.request<Record<string, any>>(`/lms/courses/${id}/preview`);
  }

  async getLmsCourseQr(id: string) {
    return this.request<{
      course_id: string;
      title: string;
      visibility: string;
      public_slug: string;
      public_url: string;
      qr_svg: string;
    }>(`/lms/courses/${id}/qr`);
  }

  async deleteLmsCourse(id: string) {
    return this.request<{ deleted: boolean; deactivated: boolean; id: string }>(
      `/lms/courses/${id}`,
      { method: 'DELETE' }
    );
  }

  async upsertLmsModule(payload: Record<string, any>, id?: string) {
    return this.request<import('./lms-types.js').LmsModuleUnitRecord>(
      id ? `/lms/modules/${id}` : '/lms/modules',
      {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async deleteLmsModule(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/lms/modules/${id}`, {
      method: 'DELETE',
    });
  }

  async listLmsContents(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./lms-types.js').LmsContentItemRecord[];
      total: number;
    }>(`/lms/contents${qs}`);
  }

  async upsertLmsContent(payload: Record<string, any>, id?: string) {
    return this.request<import('./lms-types.js').LmsContentItemRecord>(
      id ? `/lms/contents/${id}` : '/lms/contents',
      {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async sendLmsContentForApproval(id: string) {
    return this.request<import('./lms-types.js').LmsContentItemRecord>(
      `/lms/contents/${id}/send-for-approval`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  }

  async reviewLmsContent(
    id: string,
    payload: { decision: 'approved' | 'change_requested'; remarks?: string }
  ) {
    return this.request<import('./lms-types.js').LmsContentItemRecord>(
      `/lms/contents/${id}/review`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async deleteLmsContent(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/lms/contents/${id}`, {
      method: 'DELETE',
    });
  }

  async listLmsEnrollments(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./lms-types.js').LmsEnrollmentRecord[];
      total: number;
    }>(`/lms/enrollments${qs}`);
  }

  async getLmsEnrollmentAssessments(enrollmentId: string) {
    return this.request<Record<string, any>>(`/lms/enrollments/${enrollmentId}/assessments`);
  }

  async recordLmsProgress(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/lms/progress', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listLmsCollaborationRequests(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./lms-types.js').LmsCollaborationRequestRecord[];
      summary: Record<string, number>;
      total: number;
    }>(`/lms/collaboration-requests${qs}`);
  }

  async createLmsCollaborationRequest(payload: {
    lms_course_id: string | number;
    receiver_institution_id: string | number;
  }) {
    return this.request<import('./lms-types.js').LmsCollaborationRequestRecord>(
      '/lms/collaboration-requests',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async decideLmsCollaborationRequest(
    id: string,
    decision: 'approved' | 'declined'
  ) {
    return this.request<import('./lms-types.js').LmsCollaborationRequestRecord>(
      `/lms/collaboration-requests/${id}/decide`,
      { method: 'POST', body: JSON.stringify({ decision }) }
    );
  }

  async listLmsApprovers(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: Array<Record<string, any>>; total: number }>(
      `/lms/approvers${qs}`
    );
  }

  async listLmsEmployeeLearnings(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./lms-types.js').LmsEmployeeLearningRecord[];
      total: number;
    }>(`/lms/employee-learnings${qs}`);
  }

  async assignLmsEmployeeCourse(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/lms/employee-learnings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listLmsCertificates(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      overview: Record<string, number>;
      data: Array<Record<string, any>>;
      total: number;
    }>(`/lms/certificates${qs}`);
  }

  async runLmsReport(
    reportCode: import('./lms-types.js').LmsReportCodeOption,
    params?: Record<string, string>
  ) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(`/lms/reports/${reportCode}${qs}`);
  }

  async printLmsPdf(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/lms/print', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getLmsSelfServiceCourses(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(`/lms/self-service/courses${qs}`);
  }

  async selfEnrollLmsCourse(lms_course_id: string | number) {
    return this.request<Record<string, any>>('/lms/self-service/enroll', {
      method: 'POST',
      body: JSON.stringify({ lms_course_id }),
    });
  }

  async getLmsSelfServiceCoursePlayer(courseId: string) {
    return this.request<Record<string, any>>(`/lms/self-service/courses/${courseId}`);
  }

  async downloadLmsSelfServiceCertificate(enrollmentId: string) {
    return this.request<Record<string, any>>(
      `/lms/self-service/enrollments/${enrollmentId}/certificate`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  }

  // --- Online Courses (Public) ---
  async getOnlineCoursesDashboard() {
    return this.request<import('./online-courses-types.js').OnlineCoursesDashboardResponse>(
      '/online-courses/dashboard'
    );
  }

  async getOnlineCoursesSettings() {
    return this.request<import('./online-courses-types.js').OnlineCoursesPortalSettingsRecord>(
      '/online-courses/settings'
    );
  }

  async updateOnlineCoursesSettings(
    payload: Partial<import('./online-courses-types.js').OnlineCoursesPortalSettingsRecord>
  ) {
    return this.request<import('./online-courses-types.js').OnlineCoursesPortalSettingsRecord>(
      '/online-courses/settings',
      { method: 'PUT', body: JSON.stringify(payload) }
    );
  }

  async listOnlineCourses(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./online-courses-types.js').OnlineCourseRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/online-courses/courses${qs}`);
  }

  async getOnlineCourse(id: string) {
    return this.request<import('./online-courses-types.js').OnlineCourseRecord>(
      `/online-courses/courses/${id}`
    );
  }

  async createOnlineCourse(payload: Record<string, any>) {
    return this.request<import('./online-courses-types.js').OnlineCourseRecord>(
      '/online-courses/courses',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async updateOnlineCourse(id: string, payload: Record<string, any>) {
    return this.request<import('./online-courses-types.js').OnlineCourseRecord>(
      `/online-courses/courses/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    );
  }

  async publishOnlineCourse(
    id: string,
    payload: { is_published: boolean; self_enrol?: boolean; visibility?: 'public' | 'global' }
  ) {
    return this.request<import('./online-courses-types.js').OnlineCourseRecord>(
      `/online-courses/courses/${id}/publish`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async deleteOnlineCourse(id: string) {
    return this.request<{ id: string; deleted: boolean; deactivated: boolean }>(
      `/online-courses/courses/${id}`,
      { method: 'DELETE' }
    );
  }

  async listExternalLearners(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./online-courses-types.js').ExternalLearnerRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/online-courses/learners${qs}`);
  }

  async createExternalLearner(payload: Record<string, any>) {
    return this.request<import('./online-courses-types.js').ExternalLearnerRecord>(
      '/online-courses/learners',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async updateExternalLearner(id: string, payload: Record<string, any>) {
    return this.request<import('./online-courses-types.js').ExternalLearnerRecord>(
      `/online-courses/learners/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    );
  }

  async resetExternalLearnerPassword(id: string, new_password: string) {
    return this.request<{ id: string; password_reset: boolean }>(
      `/online-courses/learners/${id}/reset-password`,
      { method: 'POST', body: JSON.stringify({ new_password }) }
    );
  }

  async deleteExternalLearner(id: string) {
    return this.request<{ id: string; deleted: boolean }>(`/online-courses/learners/${id}`, {
      method: 'DELETE',
    });
  }

  async listOnlineCourseEnrollments(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./online-courses-types.js').OnlineCourseExternalEnrollmentRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/online-courses/enrollments${qs}`);
  }

  async createOnlineCourseEnrollment(payload: Record<string, any>) {
    return this.request<import('./online-courses-types.js').OnlineCourseExternalEnrollmentRecord>(
      '/online-courses/enrollments',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async updateOnlineCourseEnrollment(id: string, payload: Record<string, any>) {
    return this.request<import('./online-courses-types.js').OnlineCourseExternalEnrollmentRecord>(
      `/online-courses/enrollments/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    );
  }

  async issueOnlineCourseCertificate(enrollmentId: string) {
    return this.request<Record<string, any>>(
      `/online-courses/enrollments/${enrollmentId}/issue-certificate`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  }

  async deleteOnlineCourseEnrollment(id: string) {
    return this.request<{ id: string; deleted: boolean }>(`/online-courses/enrollments/${id}`, {
      method: 'DELETE',
    });
  }

  async printOnlineCoursesPdf(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/online-courses/print', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getPublicOnlineCoursesCatalogue(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./online-courses-types.js').PublicCourseCatalogueResponse>(
      `/online-courses/public/catalogue${qs}`
    );
  }

  async getPublicOnlineCourseBySlug(slug: string) {
    return this.request<Record<string, any>>(`/online-courses/public/courses/${slug}`);
  }

  async signupPublicExternalLearner(payload: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    course_slug?: string;
  }) {
    return this.request<import('./online-courses-types.js').PublicLearnerAuthResponse>(
      '/online-courses/public/signup',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async loginPublicExternalLearner(payload: { email: string; password: string }) {
    return this.request<import('./online-courses-types.js').PublicLearnerAuthResponse>(
      '/online-courses/public/login',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async getPublicExternalLearnerMe() {
    return this.request<Record<string, any>>('/online-courses/public/me');
  }

  async selfEnrollPublicOnlineCourse(slug: string) {
    return this.request<Record<string, any>>(
      `/online-courses/public/courses/${slug}/enroll`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  }

  async getPublicOnlineCoursePlayer(slug: string) {
    return this.request<Record<string, any>>(`/online-courses/public/courses/${slug}/learn`);
  }

  async recordPublicOnlineCourseProgress(enrollmentId: string, payload: Record<string, any>) {
    return this.request<Record<string, any>>(
      `/online-courses/public/enrollments/${enrollmentId}/progress`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async downloadPublicOnlineCourseCertificate(enrollmentId: string) {
    return this.request<Record<string, any>>(
      `/online-courses/public/enrollments/${enrollmentId}/certificate`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  }

  // --- Peer Learning ---
  async getPeerLearningOverview() {
    return this.request<import('./peer-learning-types.js').PeerLearningOverviewResponse>(
      '/peer-learning/overview'
    );
  }

  async getPeerLearningHelp() {
    return this.request<Record<string, any>>('/peer-learning/help');
  }

  async getPeerLearningMyWorkspace() {
    return this.request<Record<string, any>>('/peer-learning/my/workspace');
  }

  async getPeerLearningSettings() {
    return this.request<import('./peer-learning-types.js').PeerLearningSettingsRecord>(
      '/peer-learning/settings'
    );
  }

  async updatePeerLearningSettings(
    payload: Partial<import('./peer-learning-types.js').PeerLearningSettingsRecord>
  ) {
    return this.request<import('./peer-learning-types.js').PeerLearningSettingsRecord>(
      '/peer-learning/settings',
      { method: 'PUT', body: JSON.stringify(payload) }
    );
  }

  async listPeerPosts(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./peer-learning-types.js').PeerPostRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/peer-learning/posts${qs}`);
  }

  async getPeerPost(id: string) {
    return this.request<import('./peer-learning-types.js').PeerPostRecord>(
      `/peer-learning/posts/${id}`
    );
  }

  async createPeerPost(payload: Record<string, any>) {
    return this.request<import('./peer-learning-types.js').PeerPostRecord>(
      '/peer-learning/posts',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async updatePeerPost(id: string, payload: Record<string, any>) {
    return this.request<import('./peer-learning-types.js').PeerPostRecord>(
      `/peer-learning/posts/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    );
  }

  async deletePeerPost(id: string) {
    return this.request<{ id: string; deleted: boolean }>(`/peer-learning/posts/${id}`, {
      method: 'DELETE',
    });
  }

  async listPeerAnswers(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./peer-learning-types.js').PeerAnswerRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/peer-learning/answers${qs}`);
  }

  async createPeerAnswer(postId: string, body: string) {
    return this.request<import('./peer-learning-types.js').PeerAnswerRecord>(
      `/peer-learning/posts/${postId}/answers`,
      { method: 'POST', body: JSON.stringify({ body }) }
    );
  }

  async updatePeerAnswer(id: string, body: string) {
    return this.request<import('./peer-learning-types.js').PeerAnswerRecord>(
      `/peer-learning/answers/${id}`,
      { method: 'PUT', body: JSON.stringify({ body }) }
    );
  }

  async upvotePeerAnswer(id: string) {
    return this.request<import('./peer-learning-types.js').PeerAnswerRecord>(
      `/peer-learning/answers/${id}/upvote`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  }

  async acceptPeerAnswer(id: string) {
    return this.request<import('./peer-learning-types.js').PeerAnswerRecord>(
      `/peer-learning/answers/${id}/accept`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  }

  async deletePeerAnswer(id: string) {
    return this.request<{ id: string; deleted: boolean }>(`/peer-learning/answers/${id}`, {
      method: 'DELETE',
    });
  }

  async listPeerSessions(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./peer-learning-types.js').PeerSessionRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/peer-learning/sessions${qs}`);
  }

  async createPeerSession(payload: Record<string, any>) {
    return this.request<import('./peer-learning-types.js').PeerSessionRecord>(
      '/peer-learning/sessions',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async approvePeerSession(
    id: string,
    payload: { decision?: 'approved' | 'rejected'; remark?: string }
  ) {
    return this.request<import('./peer-learning-types.js').PeerSessionRecord>(
      `/peer-learning/sessions/${id}/approve`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async upsertPeerSessionAttendee(payload: Record<string, any>) {
    return this.request<import('./peer-learning-types.js').PeerSessionAttendeeRecord>(
      '/peer-learning/attendees',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async printPeerLearningPdf(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/peer-learning/print', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // =========================================================================
  // Mentoring (Prompt 32 — /api/v1/mentoring)
  // =========================================================================

  async getMentoringOverview(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./mentoring-types.js').MentoringOverviewResponse>(
      `/mentoring/overview${qs}`
    );
  }

  async getMentoringSettings() {
    return this.request<import('./mentoring-types.js').MentoringSettingsRecord>(
      '/mentoring/settings'
    );
  }

  async updateMentoringSettings(
    payload: Partial<import('./mentoring-types.js').MentoringSettingsRecord>
  ) {
    return this.request<import('./mentoring-types.js').MentoringSettingsRecord>(
      '/mentoring/settings',
      { method: 'PUT', body: JSON.stringify(payload) }
    );
  }

  async listMentors(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./mentoring-types.js').MentorOverviewRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/mentoring/mentors${qs}`);
  }

  async listMentorAssignments(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./mentoring-types.js').MentorAssignmentRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/mentoring/assignments${qs}`);
  }

  async createMentorAssignment(payload: Record<string, any>) {
    return this.request<import('./mentoring-types.js').MentorAssignmentRecord>(
      '/mentoring/assignments',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async bulkCreateMentorAssignments(payload: Record<string, any>) {
    return this.request<{ assigned_count: number; assignment_ids: string[] }>(
      '/mentoring/assignments/bulk',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async updateMentorAssignment(id: string, payload: Record<string, any>) {
    return this.request<import('./mentoring-types.js').MentorAssignmentRecord>(
      `/mentoring/assignments/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    );
  }

  async bulkUpdateMentorAssignmentDuration(payload: Record<string, any>) {
    return this.request<{ updated_count: number; updated_ids?: string[] }>(
      '/mentoring/assignments/bulk-duration',
      { method: 'PUT', body: JSON.stringify(payload) }
    );
  }

  async bulkRemoveMentorAssignments(payload: Record<string, any>) {
    return this.request<{ mode?: string; affected_count: number }>(
      '/mentoring/assignments/bulk-remove',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async listMentoringMeetings(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./mentoring-types.js').MentoringMeetingRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/mentoring/meetings${qs}`);
  }

  async getMentoringMeeting(id: string) {
    return this.request<import('./mentoring-types.js').MentoringMeetingRecord>(
      `/mentoring/meetings/${id}`
    );
  }

  async createMentoringMeeting(payload: Record<string, any>) {
    return this.request<import('./mentoring-types.js').MentoringMeetingRecord>(
      '/mentoring/meetings',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async updateMentoringMeeting(id: string, payload: Record<string, any>) {
    return this.request<import('./mentoring-types.js').MentoringMeetingRecord>(
      `/mentoring/meetings/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    );
  }

  async deleteMentoringMeeting(id: string) {
    return this.request<{ id: string; deleted: boolean }>(`/mentoring/meetings/${id}`, {
      method: 'DELETE',
    });
  }

  async manageMeetingParticipants(meetingId: string, payload: Record<string, any>) {
    return this.request<import('./mentoring-types.js').MentoringMeetingRecord>(
      `/mentoring/meetings/${meetingId}/participants`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async manageMeetingQuestions(meetingId: string, payload: Record<string, any>) {
    return this.request<import('./mentoring-types.js').MentoringMeetingRecord>(
      `/mentoring/meetings/${meetingId}/questions`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async removeMeetingQuestion(meetingId: string, questionId: string) {
    return this.request<import('./mentoring-types.js').MentoringMeetingRecord>(
      `/mentoring/meetings/${meetingId}/questions/${questionId}`,
      { method: 'DELETE' }
    );
  }

  async bulkUpdateMeetingResponses(meetingId: string, payload: Record<string, any>) {
    return this.request<import('./mentoring-types.js').MentoringMeetingRecord>(
      `/mentoring/meetings/${meetingId}/responses/bulk`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async listMentoringQuestions(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./mentoring-types.js').MentoringQuestionRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/mentoring/questions${qs}`);
  }

  async upsertMentoringQuestion(payload: Record<string, any>, id?: string) {
    return this.request<import('./mentoring-types.js').MentoringQuestionRecord>(
      id ? `/mentoring/questions/${id}` : '/mentoring/questions',
      { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) }
    );
  }

  async deleteMentoringQuestion(id: string) {
    return this.request<{ id: string; deleted: boolean; deactivated: boolean }>(
      `/mentoring/questions/${id}`,
      { method: 'DELETE' }
    );
  }

  async listMentoringGuidelines(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./mentoring-types.js').MentoringGuidelineRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/mentoring/guidelines${qs}`);
  }

  async upsertMentoringGuideline(payload: Record<string, any>, id?: string) {
    return this.request<import('./mentoring-types.js').MentoringGuidelineRecord>(
      id ? `/mentoring/guidelines/${id}` : '/mentoring/guidelines',
      { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) }
    );
  }

  async deleteMentoringGuideline(id: string) {
    return this.request<{ id: string; deleted: boolean }>(`/mentoring/guidelines/${id}`, {
      method: 'DELETE',
    });
  }

  async listMenteeTransfers(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{
      data: import('./mentoring-types.js').MenteeTransferRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/mentoring/transfers${qs}`);
  }

  async createMenteeTransfer(payload: Record<string, any>) {
    return this.request<import('./mentoring-types.js').MenteeTransferRecord>(
      '/mentoring/transfers',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async decideMenteeTransfer(
    id: string,
    payload: { decision: 'approved' | 'declined'; remark?: string }
  ) {
    return this.request<import('./mentoring-types.js').MenteeTransferRecord>(
      `/mentoring/transfers/${id}/decide`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async runMentoringReport(reportCode: string, params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(`/mentoring/reports/${reportCode}${qs}`);
  }

  async getMyMentees(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(`/mentoring/my-mentees${qs}`);
  }

  async sendPersonalizedMenteeEmail(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/mentoring/my-mentees/email', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getMentee360View(studentId: string) {
    return this.request<import('./mentoring-types.js').Mentee360ViewResponse>(
      `/mentoring/mentees/${studentId}/360`
    );
  }

  async getStudentMentoringPortal(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(`/mentoring/student/portal${qs}`);
  }

  async studentSolveMentoringQuestions(meetingId: string, payload: Record<string, any>) {
    return this.request<import('./mentoring-types.js').MentoringMeetingRecord>(
      `/mentoring/student/meetings/${meetingId}/solve`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async studentRequestMentorTransfer(payload: Record<string, any>) {
    return this.request<import('./mentoring-types.js').MenteeTransferRecord>(
      '/mentoring/student/transfer-requests',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async printMentoringPdf(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/mentoring/print', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Exam Office (Autonomous) Module (Prompt 33) ---

  async getAutonomousExamOverview(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./autonomous-exam-types.js').AutonomousExamOverviewResponse>(
      `/autonomous-exam/overview${qs}`
    );
  }

  async getAutonomousExamSettings() {
    return this.request<Record<string, any>>('/autonomous-exam/settings');
  }

  async updateAutonomousExamGeneralSettings(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/autonomous-exam/settings/general', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async listAutonomousExamSessions(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./autonomous-exam-types.js').AutonomousExamSessionRecord[]; total: number }>(
      `/autonomous-exam/sessions${qs}`
    );
  }

  async listAutonomousAssessments(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./autonomous-exam-types.js').AutonomousAssessmentRecord[]; total: number }>(
      `/autonomous-exam/assessments${qs}`
    );
  }

  async listAutonomousExams(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./autonomous-exam-types.js').AutonomousExamRecord[]; total: number }>(
      `/autonomous-exam/exams${qs}`
    );
  }

  async getAutonomousExamDetails(examId: string) {
    return this.request<Record<string, any>>(`/autonomous-exam/exams/${examId}`);
  }

  async listAutonomousBlindBooklets(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./autonomous-exam-types.js').BlindAnswerBookletRecord[]; total: number }>(
      `/autonomous-exam/moderator/booklets${qs}`
    );
  }

  async evaluateAutonomousBlindBooklet(barcode: string, payload: Record<string, any>) {
    return this.request<Record<string, any>>(`/autonomous-exam/moderator/booklets/${encodeURIComponent(barcode)}/evaluate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listAutonomousExamForms(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./autonomous-exam-types.js').ExamFormRecord[]; total: number }>(
      `/autonomous-exam/exam-forms${qs}`
    );
  }

  async listAutonomousExamResults(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./autonomous-exam-types.js').AutonomousExamResultRecord[]; total: number }>(
      `/autonomous-exam/results${qs}`
    );
  }

  async getAutonomousExamResultDetail(id: string) {
    return this.request<Record<string, any>>(`/autonomous-exam/results/${id}`);
  }

  async calculateAutonomousExamResult(id: string, payload?: Record<string, any>) {
    return this.request<Record<string, any>>(`/autonomous-exam/results/${id}/calculate`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  }

  async lookupPublicAutonomousResult(slug: string, payload: { prn: string; dob?: string }) {
    return this.request<Record<string, any>>(`/autonomous-exam/public/results/${encodeURIComponent(slug)}/lookup`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listAutonomousRevaluations(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ data: import('./autonomous-exam-types.js').RevaluationRequestRecord[]; total: number }>(
      `/autonomous-exam/revaluations${qs}`
    );
  }

  async listAutonomousResultLedgers() {
    return this.request<{ data: any[]; total: number }>('/autonomous-exam/ledgers');
  }

  async listAutonomousGradeCards(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<{ structures: any[]; issues: any[] }>(`/autonomous-exam/grade-cards${qs}`);
  }

  async listAutonomousTranscripts() {
    return this.request<{ data: any[]; total: number }>('/autonomous-exam/transcripts');
  }

  async runAutonomousExamReport(reportCode: string, params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<Record<string, any>>(`/autonomous-exam/reports/${encodeURIComponent(reportCode)}${qs}`);
  }

  async getStudentAutonomousExamDashboard(params?: Record<string, string>) {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return this.request<import('./autonomous-exam-types.js').StudentAutonomousExamDashboardResponse>(
      `/autonomous-exam/student/dashboard${qs}`
    );
  }

  async printAutonomousExamPdf(payload: Record<string, any>) {
    return this.request<Record<string, any>>('/autonomous-exam/print', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Generic API calls ---
  async get<T>(path: string) {
    return this.request<T>(path, { method: 'GET' });
  }

  async post<T>(path: string, body: any) {
    return this.request<T>(path, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async put<T>(path: string, body: any) {
    return this.request<T>(path, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  }

  async delete<T>(path: string) {
    return this.request<T>(path, { method: 'DELETE' });
  }
}
