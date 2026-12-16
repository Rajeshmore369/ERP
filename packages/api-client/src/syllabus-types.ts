export interface SyllabusSubtopicNode {
  id: string;
  unit_id: string;
  seq: number;
  title: string;
  parent_topic_id: string;
  instructor_employee_id: string | null;
  instructor_code?: string | null;
  instructor_name?: string | null;
  planned_hours: string | null;
  is_covered: boolean;
}

export interface SyllabusTopicNode {
  id: string;
  unit_id: string;
  seq: number;
  title: string;
  parent_topic_id: string | null;
  instructor_employee_id: string | null;
  instructor_code?: string | null;
  instructor_name?: string | null;
  planned_hours: string | null;
  is_covered: boolean;
  subtopics?: SyllabusSubtopicNode[];
}

export interface LearningOutcomeRecord {
  id: string;
  course_id: string;
  course_code?: string;
  course_title?: string;
  unit_id: string | null;
  unit_title?: string | null;
  code: string;
  statement: string;
  bloom_level: string | null;
  co_id: string | null;
  co_code?: string | null;
  seq: number;
}

export interface CourseOutcomeRecord {
  id: string;
  course_id: string;
  course_code?: string;
  course_title?: string;
  code: string;
  statement: string;
  bloom_level: number | null;
  target_pct: string | null;
  seq: number;
  linked_lo_count?: number;
}

export interface SyllabusUnitNode {
  id: string;
  course_id: string;
  course_code?: string;
  course_title?: string;
  seq: number;
  title: string;
  planned_hours: string | null;
  syllabus_type_id: string | null;
  syllabus_type_label?: string | null;
  topics_count?: number;
  subtopics_count?: number;
  topics?: SyllabusTopicNode[];
  learning_outcomes?: LearningOutcomeRecord[];
}

export interface SyllabusEditAccessRecord {
  offering_id: string;
  course_id?: string;
  course_code?: string;
  course_title?: string;
  course_kind?: string;
  department_code?: string;
  term_name?: string;
  academic_year_label?: string;
  section_name?: string | null;
  offering_status?: string;
  is_open: boolean;
  changed_by: string | null;
  changed_at: string | null;
  changed_at_ist?: string | null;
}

export interface StudentOutcomeVisibilitySettings {
  show_co_to_students: boolean;
  show_lo_to_students: boolean;
  hidden_course_ids: string[];
}

export interface CourseSyllabusTreeResponse {
  course: {
    id: string;
    code: string;
    title: string;
    course_kind: string;
    course_type: string;
    credits: string;
    is_elective: boolean;
    is_experiential: boolean;
    department_code: string;
    department_name: string;
  };
  edit_access_open: boolean;
  offerings: SyllabusEditAccessRecord[];
  units: SyllabusUnitNode[];
  course_outcomes: CourseOutcomeRecord[];
  learning_outcomes: LearningOutcomeRecord[];
}

export interface SyllabusOverviewResponse {
  kpis: {
    courses_with_syllabus: number;
    total_units: number;
    total_topics: number;
    total_subtopics: number;
    topics_with_instructor: number;
    covered_topics: number;
    total_planned_hours: string;
    total_course_outcomes: number;
    total_learning_outcomes: number;
    open_offerings_count: number;
    closed_offerings_count: number;
  };
  course_syllabus_summary: Array<{
    course_id: string;
    course_code: string;
    course_title: string;
    course_kind: string;
    credits: string;
    department_code: string;
    units_count: number;
    topics_count: number;
    subtopics_count: number;
    planned_hours: string;
    co_count: number;
    lo_count: number;
    edit_access_open: boolean;
  }>;
  outcome_visibility: StudentOutcomeVisibilitySettings;
  lookups: {
    departments: Array<{ id: string; code: string; name: string }>;
    courses: Array<{ id: string; code: string; title: string; course_kind: string; credits: string; department_code: string }>;
    employees: Array<{ id: string; employee_code: string; designation: string; full_name: string }>;
    custom_syllabus_types: Array<{ id: string; code: string | null; label: string }>;
  };
  templates: Array<{ id: string; name: string; orientation?: string; body_html?: string; is_default?: boolean }>;
}
