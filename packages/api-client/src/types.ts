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
