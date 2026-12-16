export interface OutcomesDashboardOverviewResponse {
  kpis: {
    total_pos: number;
    total_psos: number;
    total_peos: number;
    total_missions: number;
    total_competencies: number;
    total_performance_indicators: number;
    total_course_outcomes: number;
    total_co_po_mappings: number;
    total_peo_mission_mappings: number;
    avg_co_attainment: string;
    avg_po_attainment: string;
  };
  recent_attainment: Array<{
    id: string;
    offering_id: string | null;
    course_code: string | null;
    course_title: string | null;
    outcome_type: 'CO' | 'PO' | 'PSO';
    outcome_code: string;
    method: 'direct' | 'indirect' | 'final';
    value: string;
    attainment_level: number | null;
    computed_at_ist: string | null;
  }>;
  lookups: {
    academic_years: Array<{ id: string; label: string; is_current: boolean }>;
    departments: Array<{ id: string; code: string; name: string }>;
    programs: Array<{ id: string; department_id: string; department_code: string; code: string; name: string; level: string }>;
    batches: Array<{ id: string; program_id: string; program_code: string; start_year: number; end_year: number }>;
    courses: Array<{ id: string; department_id: string; department_code: string; code: string; title: string; credits: string }>;
    offerings: Array<{
      id: string;
      course_id: string;
      course_code: string;
      course_title: string;
      department_code: string;
      term_name: string;
      academic_year_label: string;
      section_name: string | null;
      batch_id: string | null;
      status: string;
    }>;
    syllabus_units: Array<{ id: string; course_id: string; course_code: string; seq: number; title: string }>;
    templates: Array<{ id: string; name: string; orientation: string; is_default: boolean }>;
  };
}

export interface ProgramOutcomeItem {
  id: string;
  program_id: string;
  program_code?: string;
  program_name?: string;
  department_id?: string;
  department_code?: string;
  code: string;
  kind: 'PO' | 'PSO';
  statement: string;
  is_active: boolean;
  competencies?: Array<{
    id: string;
    po_id: string;
    code: string;
    statement: string;
    performance_indicators: Array<{ id: string; po_id: string; competency_id: string | null; code: string; statement: string }>;
  }>;
  performance_indicators?: Array<{ id: string; po_id: string; competency_id: string | null; code: string; statement: string }>;
}

export interface PeoItem {
  id: string;
  program_id: string;
  program_code?: string;
  department_code?: string;
  code: string;
  statement: string;
  is_active: boolean;
}

export interface DepartmentMissionItem {
  id: string;
  department_id: string;
  department_code?: string;
  department_name?: string;
  kind: 'vision' | 'mission';
  code: string;
  statement: string;
  is_active: boolean;
}

export interface ObeComputeAttainmentResponse {
  offering_id: string;
  batch_id: string | null;
  program_id: string | null;
  academic_year_id: string | null;
  co_attainment: Array<{
    co_id: string;
    co_code: string;
    target_pct: number;
    direct_pct_students: number;
    direct_value: number;
    indirect_pct_students: number;
    indirect_value: number;
    final_value: number;
    desired_target: number;
    gap: number;
  }>;
  po_attainment: Array<{
    po_id: string;
    po_code: string;
    outcome_type: 'PO' | 'PSO';
    direct_value: number;
    indirect_value: number;
    final_value: number;
  }>;
}
