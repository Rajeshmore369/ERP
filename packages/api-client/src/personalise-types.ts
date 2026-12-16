// =========================================================================
// Personalise Types (Prompt 06)
// =========================================================================

export interface PersonaliseProfileResponse {
  user: {
    id: string;
    username: string;
    status: string;
    last_login_at?: string | null;
    mfa_enabled: boolean;
  };
  person: {
    id: string;
    first_name: string;
    last_name?: string | null;
    gender?: string | null;
    date_of_birth?: string | null;
    dob_formatted?: string | null;
    email?: string | null;
    phone?: string | null;
    address: Record<string, any>;
    photo_file_id?: string | null;
    extra: Record<string, any>;
  };
  preferences: {
    user_id: string;
    photo_file_id?: string | null;
    photo_file_name?: string | null;
    photo_storage_key?: string | null;
    signature_file_id?: string | null;
    signature_file_name?: string | null;
    signature_storage_key?: string | null;
    language: string;
    theme: 'system' | 'light' | 'dark';
    notify_email: boolean;
    notify_push: boolean;
  };
  roleContext: {
    isStudent: boolean;
    isEmployee: boolean;
    employee_code?: string | null;
    designation?: string | null;
    department_name?: string | null;
    admission_no?: string | null;
    canSignOfficialDocuments: boolean;
  };
  completion: {
    percentage: number;
    missingFields: string[];
  };
}

export interface UserPreferenceItem {
  user_id: string;
  institution_id: string;
  photo_file_id?: string | null;
  signature_file_id?: string | null;
  language: string;
  theme: string;
  notify_email: boolean;
  notify_push: boolean;
  username: string;
  full_name: string;
  email?: string | null;
  phone?: string | null;
  date_of_birth?: string | null;
  photo_file_name?: string | null;
  signature_file_name?: string | null;
}

export interface ChangePasswordResponse {
  success: boolean;
  message: string;
  sessionRevokedAt: string;
  token: string;
}

export interface SignedDocumentResponse {
  status: string;
  jobId: string;
  exportJobId: string;
  kind: 'certificate' | 'letter';
  templateId: string;
  templateName: string;
  signatureFile: { id: string; file_name: string; storage_key: string };
  signer: { name: string; designation: string };
  renderedHtml: string;
  pdfUrl: string;
}
