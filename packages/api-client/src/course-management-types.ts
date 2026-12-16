export type CourseKindOption = 'theory' | 'practical' | 'project';
export type CourseTypeOption = 'theory' | 'practical' | 'tutorial' | 'elective' | 'project';
export type OfferingStatusOption = 'planned' | 'running' | 'completed';
export type OfferingFacultyRoleOption = 'primary' | 'co_teacher' | 'lab';
export type CourseAttemptTypeOption = 'regular' | 'backlog' | 'improvement';

export interface CourseSkillBadge {
  id: string;
  name: string;
  category: string | null;
}

export interface CourseRecord {
  id: string;
  department_id: string;
  department_code?: string;
  department_name?: string;
  code: string;
  title: string;
  course_type: CourseTypeOption;
  credits: string;
  course_kind: CourseKindOption;
  custom_type_id: string | null;
  custom_type_label?: string | null;
  is_experiential: boolean;
  is_elective: boolean;
  is_active: boolean;
  skills?: CourseSkillBadge[];
  offerings_count?: number;
}

export interface CourseOfferingFacultySummary {
  employee_id: string;
  employee_code: string;
  full_name: string;
  role: OfferingFacultyRoleOption;
  from_date: string;
  to_date: string | null;
}

export interface CourseOfferingBatchSummary {
  id: string;
  name: string;
  employee_id: string | null;
  faculty_name: string | null;
  member_count: number;
}

export interface CourseOfferingRecord {
  id: string;
  course_id: string;
  course_code: string;
  course_title: string;
  course_kind: CourseKindOption;
  course_type: CourseTypeOption;
  credits: string;
  is_elective: boolean;
  is_experiential: boolean;
  department_id: string;
  department_code: string;
  department_name: string;
  term_id: string;
  term_name: string;
  term_seq: number;
  academic_year_id: string;
  academic_year_label: string;
  section_id: string | null;
  section_name: string | null;
  program_id?: string | null;
  program_code?: string | null;
  program_name?: string | null;
  status: OfferingStatusOption;
  faculty: CourseOfferingFacultySummary[];
  batches: CourseOfferingBatchSummary[];
  registered_students_count: number;
}

export interface CurriculumCourseRecord {
  program_id: string;
  program_code?: string;
  program_name?: string;
  course_id: string;
  course_code?: string;
  course_title?: string;
  course_kind?: CourseKindOption;
  credits?: string;
  is_experiential?: boolean;
  term_no: number;
  is_elective: boolean;
}

export interface CourseGroupRecord {
  id: string;
  name: string;
  term_id: string | null;
  term_name?: string | null;
  academic_year_label?: string | null;
  section_id: string | null;
  section_name?: string | null;
  min_select: number;
  max_select: number;
  courses?: Array<{
    course_id: string;
    code: string;
    title: string;
    course_kind: CourseKindOption;
    credits: string;
  }>;
}

export interface OfferingBatchRecord {
  id: string;
  offering_id: string;
  name: string;
  employee_id: string | null;
  employee_code?: string | null;
  faculty_name?: string | null;
  course_id?: string;
  course_code?: string;
  course_title?: string;
  course_kind?: CourseKindOption;
  is_elective?: boolean;
  term_name?: string;
  section_name?: string | null;
  member_count?: number;
  members?: Array<{
    student_id: string;
    admission_no: string;
    roll_no: string | null;
    full_name: string;
  }>;
}

export interface CourseRegistrationRecord {
  id: string;
  offering_id: string;
  student_id: string;
  attempt_type: CourseAttemptTypeOption;
  admission_no?: string;
  roll_no?: string | null;
  enrollment_no?: string | null;
  student_name?: string;
  student_email?: string | null;
  course_id?: string;
  course_code?: string;
  course_title?: string;
  course_kind?: CourseKindOption;
  credits?: string;
  is_elective?: boolean;
  term_name?: string;
  section_name?: string | null;
}

export interface OfferingFacultyRecord {
  offering_id: string;
  employee_id: string;
  role: OfferingFacultyRoleOption;
  from_date: string;
  to_date: string | null;
  from_date_ist?: string | null;
  to_date_ist?: string | null;
  employee_code?: string;
  designation?: string;
  faculty_name?: string;
  course_id?: string;
  course_code?: string;
  course_title?: string;
  course_kind?: CourseKindOption;
  is_elective?: boolean;
  term_name?: string;
  academic_year_label?: string;
  section_name?: string | null;
}

export interface SkillRecord {
  id: string;
  name: string;
  category: string | null;
  courses_count?: number;
}

export interface CourseManagementOverviewResponse {
  kpis: {
    total_courses: number;
    active_courses: number;
    theory_regular_courses: number;
    theory_elective_courses: number;
    practical_regular_courses: number;
    practical_elective_courses: number;
    experiential_courses: number;
    total_offerings: number;
    offerings_with_faculty: number;
    offerings_without_faculty: number;
    elective_groups_count: number;
    practical_batches_count: number;
    student_registrations_count: number;
    skills_count: number;
  };
  semester_group_breakdown: Array<Record<string, any>>;
  lookups: {
    academic_years: Array<{ id: string; label: string; starts_on: string | null; ends_on: string | null; is_current: boolean }>;
    terms: Array<{ id: string; academic_year_id: string; academic_year_label: string; name: string; seq: number }>;
    departments: Array<{ id: string; code: string; name: string; kind: string }>;
    programs: Array<{ id: string; department_id: string; department_code: string; code: string; name: string; level: string; duration_terms: number }>;
    sections: Array<{ id: string; name: string; term_id: string; term_name: string; academic_year_id: string; program_id: string; program_code: string }>;
    employees: Array<{ id: string; employee_code: string; designation: string; full_name: string; department_code?: string }>;
    students: Array<{ id: string; admission_no: string; roll_no: string | null; full_name: string }>;
    custom_course_types: Array<{ id: string; code: string | null; label: string }>;
    skills: SkillRecord[];
  };
  templates: Array<{ id: string; name: string; orientation?: string; body_html?: string; is_default?: boolean }>;
}

export interface CopyPreviousYearCoursesResponse {
  copied_courses_count: number;
  copied_offerings_count: number;
  copied_faculty_assignments_count: number;
  copied_batches_count: number;
  copied_course_groups_count: number;
  copied_syllabus_units_count: number;
  copied_syllabus_topics_count: number;
  copied_students_count: number;
  offerings: Array<{
    source_offering_id: string;
    target_offering_id: string;
    course_id: string;
    term_id: string;
    section_id: string | null;
  }>;
}

export interface ExperientialLearningReportResponse {
  summary: {
    academic_years_evaluated: number;
    total_distinct_courses: number;
    experiential_courses_count: number;
    catalog_percentage: string;
    average_percentage: string;
  };
  year_wise: Array<{
    academic_year_id: string;
    academic_year_label: string;
    total_courses: number;
    experiential_courses: number;
    percentage: string;
  }>;
  courses: Array<Record<string, any>>;
}

export interface CbcsImplementationReportResponse {
  summary: {
    total_programmes: number;
    cbcs_implemented_programmes: number;
    non_cbcs_programmes: number;
    cbcs_percentage: string;
  };
  programmes: Array<{
    program_id: string;
    program_code: string;
    program_name: string;
    level: string;
    duration_terms: number;
    department_code: string;
    department_name: string;
    curriculum_courses_count: number;
    total_curriculum_credits: string;
    elective_courses_count: number;
    elective_groups_count: number;
    elective_registrations_count: number;
    cbcs_implemented: boolean;
  }>;
}
