export type RubricAppliesToCode = 'project' | 'seminar' | 'internship' | 'assignment';
export type StudentWorkKindCode = 'project' | 'seminar' | 'internship';
export type ProjectEvaluationStatusCode = 'evaluated' | 'partial' | 'pending';
export type RubricsPrintTypeCode = 'rubric_full' | 'project_evaluation' | 'project_list_report';

export interface RubricLevelRecord {
  id: string;
  rubric_id: string;
  rubric_code?: string;
  rubric_title?: string;
  name: string;
  score: string;
  seq: number;
}

export interface RubricScaleCellRecord {
  seq: number;
  score: number;
  label: string;
  desc: string;
}

export interface RubricCriterionRecord {
  id: string;
  rubric_id: string;
  rubric_code?: string;
  rubric_title?: string;
  pi_id: string | null;
  category_type: 'performance_indicator' | 'custom';
  title: string;
  scale: RubricScaleCellRecord[];
  pi_code?: string | null;
  pi_statement?: string | null;
  po_code?: string | null;
  po_kind?: string | null;
  po_statement?: string | null;
  program_code?: string | null;
  competency_code?: string | null;
  evaluations_count?: number;
}

export interface RubricRecord {
  id: string;
  code: string;
  title: string;
  title_length: number;
  applies_to: RubricAppliesToCode;
  levels_count: number;
  criteria_count: number;
  pi_criteria_count: number;
  custom_criteria_count: number;
  max_level_score: string;
  max_total_score: string;
  linked_projects_count: number;
  evaluations_count: number;
  levels?: RubricLevelRecord[];
  criteria?: RubricCriterionRecord[];
}

export interface ProjectTypeOptionRecord {
  id: string;
  code: string | null;
  label: string;
  sort_order: number;
  is_active: boolean;
  meta?: Record<string, any>;
  projects_count?: number;
}

export interface ProjectAttendeeEvaluationRecord {
  work_id: string;
  student_id: string;
  admission_no: string;
  roll_no: string | null;
  erp_id: string | null;
  prn: string | null;
  student_name: string;
  student_email?: string | null;
  position_index: number;
  prev_student_id: string | null;
  next_student_id: string | null;
  assessor_name: string | null;
  evaluation_status: ProjectEvaluationStatusCode;
  criteria_required: number;
  criteria_evaluated: number;
  raw_obtained_score: string;
  raw_max_score: string;
  weighted_percentage: string;
  rubric_breakdowns: Array<{
    rubric_id: string;
    rubric_code: string;
    rubric_title: string;
    weight_pct: string;
    criteria_total: number;
    criteria_evaluated: number;
    obtained_score: string;
    max_score: string;
    percentage: string;
    weighted_score: string;
    criteria_scores: Array<{
      criterion_id: string;
      title: string;
      category_type: 'performance_indicator' | 'custom';
      pi_code: string | null;
      po_code: string | null;
      max_score: string;
      score: number | null;
      assessor_id: string | null;
      assessor_name: string | null;
    }>;
  }>;
}

export interface StudentWorkProjectRecord {
  id: string;
  kind: StudentWorkKindCode;
  title: string;
  offering_id: string | null;
  course_id?: string | null;
  course_code?: string | null;
  course_title?: string | null;
  department_id?: string | null;
  department_code?: string | null;
  department_name?: string | null;
  term_id?: string | null;
  term_name?: string | null;
  academic_year_label?: string | null;
  section_id?: string | null;
  section_name?: string | null;
  guide_id: string | null;
  guide_code?: string | null;
  guide_name?: string | null;
  organisation: string | null;
  from_date: string | null;
  to_date: string | null;
  from_date_display: string | null;
  to_date_display: string | null;
  project_type_id: string | null;
  project_type_code?: string | null;
  project_type_label?: string | null;
  rubric_weightage: {
    rubrics: Array<{ rubric_id: string; weight_pct: number }>;
    notes?: string;
  };
  total_weight_pct?: string;
  attached_rubrics_count?: number;
  attendees_count?: number;
  evaluated_students_count?: number;
  evaluation_status?: ProjectEvaluationStatusCode;
  average_score_pct?: string;
  attached_rubrics?: Array<RubricRecord & { weight_pct: string }>;
  attendees?: ProjectAttendeeEvaluationRecord[];
  dashboard_kpis?: {
    attendees_count: number;
    attached_rubrics_count: number;
    total_weight_pct: string;
    evaluated_students_count: number;
    partial_students_count: number;
    pending_students_count: number;
    average_weighted_pct: string;
  };
}

export interface RubricScoreRecord {
  work_id: string;
  project_title?: string;
  kind?: StudentWorkKindCode;
  project_type_label?: string | null;
  course_code?: string | null;
  student_id: string;
  admission_no?: string;
  roll_no?: string | null;
  student_name?: string;
  rubric_id?: string;
  rubric_code?: string;
  rubric_title?: string;
  criterion_id: string;
  criterion_title?: string;
  pi_code?: string | null;
  score: number;
  max_score?: string;
  assessor_id: string | null;
  assessor_name?: string | null;
}

export interface RubricsOverviewResponse {
  kpis: {
    total_rubrics: number;
    project_rubrics_count: number;
    seminar_rubrics_count: number;
    internship_rubrics_count: number;
    assignment_rubrics_count: number;
    total_levels: number;
    total_criteria: number;
    pi_linked_criteria_count: number;
    custom_criteria_count: number;
    total_projects: number;
    projects_kind_count: number;
    seminars_kind_count: number;
    internships_kind_count: number;
    total_project_types: number;
    total_attendees: number;
    evaluated_attendees: number;
    pending_attendees: number;
    total_criterion_evaluations: number;
    average_score_pct: string;
  };
  projects_by_type: Array<{
    project_type_id: string;
    code: string | null;
    label: string;
    is_active: boolean;
    projects_count: number;
  }>;
  recent_evaluations: Array<Record<string, any>>;
  lookups: {
    academic_years: Array<{ id: string; label: string; is_current: boolean }>;
    departments: Array<{ id: string; code: string; name: string }>;
    programs: Array<Record<string, any>>;
    terms: Array<Record<string, any>>;
    courses: Array<Record<string, any>>;
    offerings: Array<Record<string, any>>;
    faculty_guides: Array<Record<string, any>>;
    students: Array<Record<string, any>>;
    performance_indicators: Array<Record<string, any>>;
    project_types: ProjectTypeOptionRecord[];
    rubrics: Array<Record<string, any>>;
    templates: Array<Record<string, any>>;
  };
}

export interface ProjectListReportResponse {
  summary: {
    total_projects: number;
    total_attendees: number;
    total_evaluated_students: number;
    overall_average_weighted_pct: string;
  };
  data: Array<{
    work_id: string;
    kind: StudentWorkKindCode;
    project_type_id: string | null;
    project_type_label: string;
    title: string;
    course_code: string | null;
    course_title: string | null;
    department_code: string | null;
    term_name: string | null;
    academic_year_label: string | null;
    guide_name: string | null;
    organisation: string | null;
    from_date: string | null;
    to_date: string | null;
    from_date_display: string | null;
    to_date_display: string | null;
    attached_rubrics_summary: string;
    attendees_summary: string;
    attendees_count: number;
    evaluated_students_count: number;
    partial_students_count: number;
    pending_students_count: number;
    evaluation_status: ProjectEvaluationStatusCode;
    average_weighted_pct: string;
  }>;
}
