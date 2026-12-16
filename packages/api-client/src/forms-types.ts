export type FormsFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'decimal'
  | 'date'
  | 'datetime'
  | 'select'
  | 'multiselect'
  | 'checkbox'
  | 'radio'
  | 'email'
  | 'phone'
  | 'url'
  | 'file';

export type FormsVisibilityOperator = 'equals' | 'not_equals' | 'in' | 'not_empty' | 'greater_than';

export interface FormsConditionalVisibilityRule {
  depends_on: string;
  operator: FormsVisibilityOperator;
  value?: any;
}

export interface FormsFieldValidation {
  min_length?: number;
  max_length?: number;
  min?: number;
  max?: number;
  pattern?: string;
}

export interface FormsFieldSchemaItem {
  key: string;
  label: string;
  field_type: FormsFieldType;
  placeholder?: string | null;
  help_text?: string | null;
  options?: string[];
  is_required?: boolean;
  is_active?: boolean;
  default_value?: any;
  validation?: FormsFieldValidation;
  conditional_visibility?: FormsConditionalVisibilityRule | null;
}

export interface FormsSectionSchemaItem {
  id: string;
  title: string;
  description?: string | null;
  sort_order?: number;
  conditional_visibility?: FormsConditionalVisibilityRule | null;
  fields: FormsFieldSchemaItem[];
}

export interface FormsJsonSchema {
  version: number;
  description?: string | null;
  sections: FormsSectionSchemaItem[];
}

export interface FormsOverviewResponse {
  kpis: {
    total_categories: number;
    active_categories: number;
    public_forms: number;
    learner_forms: number;
    total_assignments: number;
    total_responses: number;
  };
  options: {
    sections: Array<{
      id: string;
      name: string;
      program_code: string;
      program_name: string;
      term_name: string;
    }>;
    students: Array<{
      id: string;
      admission_no: string;
      full_name: string;
    }>;
    academicYears: Array<{
      id: string;
      label: string;
      is_current: boolean;
    }>;
    printTemplates: Array<{
      id: string;
      kind: string;
      name: string;
      orientation: string;
      is_default: boolean;
    }>;
    fieldTypes: FormsFieldType[];
    visibilityOperators: FormsVisibilityOperator[];
  };
}

export interface FormsCategoryItem {
  id: string;
  institution_id: string;
  name: string;
  audience: 'public' | 'learner' | 'employee' | 'any';
  is_active: boolean;
  form_count: number;
  response_count: number;
}

export interface FormsDefinitionItem {
  id: string;
  institution_id: string;
  purpose: string;
  category?: string | null;
  category_id?: string | null;
  category_name?: string | null;
  title: string;
  audience: 'public' | 'students' | 'employees';
  schema: FormsJsonSchema;
  require_otp: boolean;
  public_slug?: string | null;
  public_url?: string | null;
  qr_svg?: string | null;
  requires_sign_in: boolean;
  status: 'draft' | 'open' | 'closed';
  fee_amount?: string | null;
  confirmation_message?: string | null;
  header_template_id?: string | null;
  is_active: boolean;
  section_count: number;
  response_count: number;
  assignment_count: number;
}

export interface FormsAssignmentItem {
  id: string;
  institution_id: string;
  form_id: string;
  form_title: string;
  form_audience: string;
  student_id?: string | null;
  admission_no?: string | null;
  student_name?: string | null;
  section_id?: string | null;
  section_name?: string | null;
  due_on?: string | null;
  due_on_ist?: string | null;
  assigned_by?: string | null;
  assigned_at?: string;
  assigned_at_ist?: string | null;
}

export interface FormsResponseItem {
  id: string;
  institution_id: string;
  form_id: string;
  form_title: string;
  form_audience: string;
  category_name?: string | null;
  respondent_person_id?: string | null;
  respondent_name?: string | null;
  student_id?: string | null;
  admission_no?: string | null;
  answers: Record<string, any>;
  status: string;
  submitted_at: string;
  submitted_at_ist?: string | null;
  is_active: boolean;
}

export interface PublicFormPayload {
  id: string;
  title: string;
  category_name?: string | null;
  public_slug: string;
  require_otp: boolean;
  confirmation_message: string;
  schema: FormsJsonSchema;
  institute_name: string;
}

export interface LearnerFormItem {
  id: string;
  title: string;
  audience: 'students';
  category_name?: string | null;
  schema: FormsJsonSchema;
  status: string;
  confirmation_message?: string | null;
  due_on?: string | null;
  due_on_ist?: string | null;
  my_response_id?: string | null;
  my_response_status?: string | null;
}
