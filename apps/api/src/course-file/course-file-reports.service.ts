import { Injectable } from '@nestjs/common';

export const DEFAULT_TERMINOLOGY: Record<string, string> = {
  course_label: 'Course',
  in_charge_label: 'Course In-Charge',
  proposed_sessions_label: 'Proposed Sessions',
  completed_sessions_label: 'Completed Sessions',
  slow_learner_label: 'Slow Learners',
  advance_learner_label: 'Advanced Learners',
  result_analysis_label: 'Result Analysis & Question-Wise Attainment',
  completion_certificate_label: 'Course Work File Completion Certificate',
};

export const REPORT_CATALOG: Array<{
  code: string;
  name: string;
  description: string;
  default_columns: string[];
}> = [
  {
    code: 'student_list',
    name: 'Student List Report (Toggle-Based Columns)',
    description: 'Enrolled student roster with toggle-based column control.',
    default_columns: [
      'roll_no',
      'admission_no',
      'erp_id',
      'prn',
      'student_name',
      'gender',
      'email',
      'section_name',
      'mentor_name',
    ],
  },
  {
    code: 'syllabus_coverage',
    name: 'Proposed & Completed Syllabus Coverage Report',
    description: 'Unit-wise syllabus coverage with total sessions visibility for proposed and completed syllabus.',
    default_columns: [
      'unit_seq',
      'unit_title',
      'topics_count',
      'proposed_sessions',
      'completed_sessions',
      'beyond_syllabus_sessions',
      'completion_pct',
    ],
  },
  {
    code: 'attendance_register',
    name: 'Course Attendance Report (A/P Parameter)',
    description: 'Student attendance matrix and summary supporting A/P, P-only, A-only, and numeric modes.',
    default_columns: [
      'roll_no',
      'admission_no',
      'student_name',
      'session_matrix',
      'present_count',
      'absent_count',
      'total_sessions',
      'attendance_pct',
    ],
  },
  {
    code: 'co_po_mapping',
    name: 'CO–PO / PSO Mapping & Justification Report',
    description: 'Natural numerical PO order (PO1..PO12, PSO1..) with correlation matrix and justification display.',
    default_columns: ['co_code', 'co_statement', 'po_matrix', 'justification'],
  },
  {
    code: 'question_paper_structure',
    name: 'Section & Sub-Section Wise Question Structure Report',
    description: 'Hierarchical section and sub-section question paper blueprint with CO and Bloom distribution.',
    default_columns: [
      'exam_name',
      'section_title',
      'sub_section_title',
      'seq',
      'question_body',
      'qtype',
      'marks',
      'co_code',
      'bloom_level',
    ],
  },
  {
    code: 'result_analysis',
    name: 'Enhanced Result Analysis with Question-Wise Performance & Attainment',
    description: 'Exam result summary, consolidated CIE marks, and question-wise CO performance & attainment.',
    default_columns: [
      'exam_name',
      'appeared',
      'passed',
      'pass_pct',
      'average_marks',
      'highest_marks',
      'question_wise_attainment',
    ],
  },
  {
    code: 'slow_advance_learners',
    name: 'Slow vs Advanced Learner Report',
    description: 'Learner classification from assessment scores and learner_level_rule with remedial tracking.',
    default_columns: [
      'roll_no',
      'admission_no',
      'student_name',
      'score_pct',
      'learner_category',
      'remedial_status',
    ],
  },
  {
    code: 'co_attainment',
    name: 'Course-wise CO Attainment Report (Alternative to Outcome Attainment)',
    description: 'Standalone course-wise CO attainment report with configurable method and target threshold parameters.',
    default_columns: [
      'co_code',
      'co_statement',
      'bloom_level',
      'target_pct',
      'direct_attainment',
      'indirect_attainment',
      'final_attainment',
      'attainment_level',
      'status',
    ],
  },
  {
    code: 'outcome_attainment',
    name: 'Full Outcome Attainment Report (CO + PO + PSO)',
    description: 'Combined CO, PO, and PSO attainment matrix ordered by natural PO sequence.',
    default_columns: ['outcome_type', 'code', 'statement', 'direct_attainment', 'indirect_attainment', 'final_attainment'],
  },
  {
    code: 'mentoring_meetings',
    name: 'Faculty-Assigned Mentoring Meetings Report',
    description: 'Displays strictly mentoring meetings assigned to and conducted by the Course File faculty in-charge.',
    default_columns: ['held_at', 'agenda', 'participants_count', 'attended_count', 'remarks'],
  },
];

@Injectable()
export class CourseFileReportsService {
  formatDdMmYyyy(val: Date | string | null | undefined): string | null {
    if (!val) return null;
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
      const [y, m, d] = val.trim().split('-');
      return `${d}/${m}/${y}`;
    }
    const dt = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(dt.getTime())) return null;
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).formatToParts(dt);
    const map: Record<string, string> = {};
    for (const p of parts) map[p.type] = p.value;
    return `${map.day}/${map.month}/${map.year}`;
  }

  formatIstDateTime(val: Date | string | null | undefined): string | null {
    if (!val) return null;
    const dt = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(dt.getTime())) return null;
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(dt);
    const map: Record<string, string> = {};
    for (const p of parts) map[p.type] = p.value;
    return `${map.day}/${map.month}/${map.year}, ${map.hour}:${map.minute}:${map.second}`;
  }

  escapeHtml(val: unknown): string {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /**
   * Course File – Program Outcome (PO) Order Dependency:
   * Enforces natural numeric ordering: PO1, PO2, ..., PO9, PO10, PO11, PO12, PSO1, PSO2, ...
   */
  compareNaturalPoOrder(a: { code?: string; kind?: string }, b: { code?: string; kind?: string }): number {
    const kindRank = (k?: string, code?: string) => {
      const upper = (k || code || '').toUpperCase();
      if (upper.startsWith('PSO')) return 2;
      if (upper.startsWith('PEO')) return 3;
      return 1; // PO first
    };
    const rA = kindRank(a.kind, a.code);
    const rB = kindRank(b.kind, b.code);
    if (rA !== rB) return rA - rB;

    const numA = parseInt(String(a.code || '').replace(/[^0-9]/g, ''), 10);
    const numB = parseInt(String(b.code || '').replace(/[^0-9]/g, ''), 10);
    const hasNumA = !Number.isNaN(numA);
    const hasNumB = !Number.isNaN(numB);
    if (hasNumA && hasNumB && numA !== numB) return numA - numB;
    if (hasNumA !== hasNumB) return hasNumA ? -1 : 1;
    return String(a.code || '').localeCompare(String(b.code || ''));
  }

  async loadModuleConfigInTx(query: any) {
    const genRes = await query(
      `SELECT value FROM module_setting WHERE module_code = 'course_file' AND key = 'general_settings'`
    );
    const termRes = await query(
      `SELECT value FROM module_setting WHERE module_code = 'course_file' AND key = 'terminology_settings'`
    );

    const general = {
      in_charge_display_mode: 'in_charge_with_designation',
      show_in_charge_employee_code: true,
      show_in_charge_department: true,
      default_ap_parameter: 'A_P',
      default_co_attainment_as_alternative: true,
      only_assigned_faculty_mentoring: true,
      automatic_page_numbering_enabled: false,
      page_numbering_limitation_notice:
        'Continuous automatic cross-document page numbering is not feasible because Course File dossiers bundle dynamic HTML reports with externally uploaded multi-page PDF attachments; section-wise checklist indexing is generated instead.',
      ...(genRes.rows[0]?.value || {}),
    };

    const terminology: Record<string, string> = {
      ...DEFAULT_TERMINOLOGY,
      ...(termRes.rows[0]?.value || {}),
    };

    return { general, terminology };
  }

  /**
   * Course In-Charge Name Display Settings in Course File Reports
   */
  async resolveInChargeDisplayInTx(
    query: any,
    offeringId: number,
    inChargeId: number | null,
    generalSettings: Record<string, any>,
    terminology: Record<string, string>,
    overrideMode?: string
  ) {
    let primaryEmp: any = null;
    if (inChargeId) {
      const r = await query(
        `SELECT e.id::text, e.employee_code, e.designation, d.code AS department_code, d.name AS department_name,
                sal.label AS salutation,
                CONCAT_WS(' ', p.first_name, p.last_name) AS full_name
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         LEFT JOIN lookup_value sal ON sal.id = e.salutation_id
         WHERE e.id = $1`,
        [inChargeId]
      );
      primaryEmp = r.rows[0] || null;
    }

    const coFacRes = await query(
      `SELECT ofac.role, e.id::text, e.employee_code, e.designation, d.code AS department_code,
              sal.label AS salutation,
              CONCAT_WS(' ', p.first_name, p.last_name) AS full_name
       FROM offering_faculty ofac
       JOIN employee e ON e.id = ofac.employee_id
       JOIN person p ON p.id = e.person_id
       LEFT JOIN department d ON d.id = e.department_id
       LEFT JOIN lookup_value sal ON sal.id = e.salutation_id
       WHERE ofac.offering_id = $1
       ORDER BY CASE WHEN ofac.role = 'primary' THEN 0 ELSE 1 END, ofac.from_date DESC`,
      [offeringId]
    );

    if (!primaryEmp && coFacRes.rows[0]) {
      primaryEmp = coFacRes.rows[0];
    }

    const mode = overrideMode || generalSettings.in_charge_display_mode || 'in_charge_with_designation';
    const label = terminology.in_charge_label || 'Course In-Charge';

    if (!primaryEmp) {
      return {
        effective_employee_id: null,
        display_mode: mode,
        label,
        formatted_name: 'Unassigned',
        formatted_header_line: `${label}: Unassigned`,
        co_faculty_names: [],
      };
    }

    const salPrefix = primaryEmp.salutation ? `${primaryEmp.salutation} ` : '';
    const baseName = `${salPrefix}${primaryEmp.full_name}`.trim();
    const codePart =
      generalSettings.show_in_charge_employee_code && primaryEmp.employee_code
        ? ` (${primaryEmp.employee_code})`
        : '';
    const deptPart =
      generalSettings.show_in_charge_department && primaryEmp.department_code
        ? ` — ${primaryEmp.department_code}`
        : '';

    const coTeachers = coFacRes.rows
      .filter((f: any) => String(f.id) !== String(primaryEmp.id))
      .map((f: any) => `${f.salutation ? f.salutation + ' ' : ''}${f.full_name}`.trim());

    let formattedName = baseName;
    if (mode === 'in_charge_only') {
      formattedName = `${primaryEmp.full_name}${codePart}`;
    } else if (mode === 'salutation_name_code') {
      formattedName = `${baseName}${primaryEmp.employee_code ? ` [${primaryEmp.employee_code}]` : ''}`;
    } else if (mode === 'in_charge_and_co_faculty') {
      formattedName = `${baseName}${primaryEmp.designation ? `, ${primaryEmp.designation}` : ''}${codePart}${
        coTeachers.length > 0 ? ` | Co-Faculty: ${coTeachers.join(', ')}` : ''
      }`;
    } else {
      // in_charge_with_designation
      formattedName = `${baseName}${primaryEmp.designation ? `, ${primaryEmp.designation}` : ''}${codePart}${deptPart}`;
    }

    return {
      effective_employee_id: String(primaryEmp.id),
      display_mode: mode,
      label,
      formatted_name: formattedName,
      formatted_header_line: `${label}: ${formattedName}`,
      co_faculty_names: coTeachers,
    };
  }

  private resolveEnabledColumns(reportCode: string, itemColumns?: Record<string, any> | null): string[] {
    const cat = REPORT_CATALOG.find((c) => c.code === reportCode);
    const defaults = cat?.default_columns || [];
    if (!itemColumns) return defaults;

    const canonicalStudentOrder = [
      'roll_no',
      'admission_no',
      'erp_id',
      'prn',
      'student_name',
      'gender',
      'email',
      'phone',
      'section_name',
      'mentor_name',
      'enrollment_status',
    ];

    if (Array.isArray(itemColumns.enabled_columns) && itemColumns.enabled_columns.length > 0) {
      return itemColumns.enabled_columns.map((x: any) => String(x));
    }

    if (reportCode === 'student_list' && itemColumns.toggles && typeof itemColumns.toggles === 'object') {
      const toggled = Object.entries(itemColumns.toggles)
        .filter(([, on]) => Boolean(on))
        .map(([col]) => col)
        .sort((a, b) => {
          const ia = canonicalStudentOrder.indexOf(a);
          const ib = canonicalStudentOrder.indexOf(b);
          return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        });
      if (toggled.length > 0) return toggled;
    }

    return defaults;
  }

  async generateReportInTx(
    query: any,
    params: {
      offeringId: number;
      inChargeId: number | null;
      reportCode: string;
      itemColumns?: Record<string, any> | null;
      queryOverrides?: Record<string, any>;
    }
  ): Promise<Record<string, any>> {
    const { general, terminology } = await this.loadModuleConfigInTx(query);
    const offRes = await query(
      `SELECT co.id::text AS offering_id, co.course_id, co.term_id, co.section_id,
              c.code AS course_code, c.title AS course_title, c.credits::text,
              d.id::text AS department_id, d.code AS department_code, d.name AS department_name,
              t.name AS term_name, ay.label AS academic_year_label,
              sec.name AS section_name, sec.batch_id,
              b.program_id
       FROM course_offering co
       JOIN course c ON c.id = co.course_id
       JOIN department d ON d.id = c.department_id
       JOIN term t ON t.id = co.term_id
       JOIN academic_year ay ON ay.id = t.academic_year_id
       LEFT JOIN section sec ON sec.id = co.section_id
       LEFT JOIN batch b ON b.id = sec.batch_id
       WHERE co.id = $1`,
      [params.offeringId]
    );

    const offering = offRes.rows[0] || {};
    const inChargeDisplay = await this.resolveInChargeDisplayInTx(
      query,
      params.offeringId,
      params.inChargeId,
      general,
      terminology,
      params.queryOverrides?.in_charge_display_mode
    );

    const itemParams = {
      ...(params.itemColumns?.parameters || {}),
      ...(params.queryOverrides || {}),
    };
    const enabledColumns = this.resolveEnabledColumns(params.reportCode, params.itemColumns);

    // -----------------------------------------------------------------------
    // 1. STUDENT LIST REPORT (Toggle-Based Column Control)
    // -----------------------------------------------------------------------
    if (params.reportCode === 'student_list') {
      const stuRes = await query(
        `SELECT DISTINCT ON (st.id)
           st.id::text AS student_id,
           COALESCE(se.roll_no, st.roll_no, '') AS roll_no,
           st.admission_no,
           COALESCE(st.erp_id, '') AS erp_id,
           COALESCE(st.prn, '') AS prn,
           CONCAT_WS(' ', p.first_name, p.last_name) AS student_name,
           COALESCE(p.gender, '') AS gender,
           COALESCE(p.email::text, '') AS email,
           COALESCE(p.phone, '') AS phone,
           COALESCE(sec.name, '') AS section_name,
           COALESCE(se.status, st.status) AS enrollment_status,
           COALESCE(
             (
               SELECT CONCAT_WS(' ', mp.first_name, mp.last_name)
               FROM mentor_assignment ma
               JOIN employee me ON me.id = ma.mentor_id
               JOIN person mp ON mp.id = me.person_id
               WHERE ma.student_id = st.id AND ma.to_date IS NULL
               ORDER BY ma.from_date DESC
               LIMIT 1
             ),
             ''
           ) AS mentor_name
         FROM student st
         JOIN person p ON p.id = st.person_id
         LEFT JOIN student_enrollment se ON se.student_id = st.id AND ($1::bigint IS NULL OR se.section_id = $1)
         LEFT JOIN section sec ON sec.id = se.section_id
         LEFT JOIN course_registration cr ON cr.student_id = st.id AND cr.offering_id = $2
         WHERE ( ($1::bigint IS NOT NULL AND se.section_id = $1) OR cr.offering_id = $2 )
         ORDER BY st.id ASC`,
        [offering.section_id ? Number(offering.section_id) : null, params.offeringId]
      );

      // Project only toggled / enabled columns per row alongside student_id
      const projectedRows = stuRes.rows.map((r: any) => {
        const out: Record<string, any> = { student_id: r.student_id };
        for (const col of enabledColumns) {
          out[col] = r[col] ?? '';
        }
        return out;
      });

      return {
        report_code: 'student_list',
        title: `${terminology.course_label} Student List Report`,
        terminology,
        in_charge: inChargeDisplay,
        enabled_columns: enabledColumns,
        column_toggles: params.itemColumns?.toggles || Object.fromEntries(enabledColumns.map((c) => [c, true])),
        summary: { total_students: projectedRows.length },
        rows: projectedRows,
      };
    }

    // -----------------------------------------------------------------------
    // 2. SYLLABUS COVERAGE REPORT (Total Sessions Visibility for Proposed & Completed Syllabus)
    // -----------------------------------------------------------------------
    if (params.reportCode === 'syllabus_coverage') {
      const unitsRes = await query(
        `SELECT su.id, su.seq AS unit_seq, su.title AS unit_title,
                COALESCE(su.planned_hours, 0)::numeric AS unit_planned_hours,
                (SELECT COUNT(*)::int FROM syllabus_topic st WHERE st.unit_id = su.id AND COALESCE(st.is_active, true) = true) AS topics_count,
                COALESCE(
                  (SELECT SUM(COALESCE(st.planned_hours, 1)) FROM syllabus_topic st WHERE st.unit_id = su.id AND COALESCE(st.is_active, true) = true),
                  0
                )::numeric AS topics_planned_hours,
                (
                  SELECT COUNT(DISTINCT cs.id)::int
                  FROM class_session cs
                  JOIN session_topic stp ON stp.session_id = cs.id
                  JOIN syllabus_topic st2 ON st2.id = stp.topic_id
                  WHERE cs.offering_id = $2
                    AND st2.unit_id = su.id
                    AND cs.session_type <> 'recess'
                ) AS completed_sessions
         FROM syllabus_unit su
         WHERE su.course_id = $1 AND COALESCE(su.is_active, true) = true
         ORDER BY su.seq ASC, su.id ASC`,
        [Number(offering.course_id), params.offeringId]
      );

      const totalHeldRes = await query(
        `SELECT
           COUNT(*) FILTER (WHERE session_type <> 'recess')::int AS total_sessions_held,
           COUNT(*) FILTER (WHERE session_type <> 'recess' AND COALESCE(is_beyond_syllabus, false) = true)::int AS beyond_syllabus_sessions
         FROM class_session
         WHERE offering_id = $1`,
        [params.offeringId]
      );

      let totalProposed = 0;
      let totalCompletedFromTopics = 0;
      const rows = unitsRes.rows.map((u: any) => {
        const proposed = Math.max(
          Math.round(Number(u.unit_planned_hours || 0)),
          Math.round(Number(u.topics_planned_hours || 0)),
          Number(u.topics_count || 0)
        );
        const completed = Number(u.completed_sessions || 0);
        totalProposed += proposed;
        totalCompletedFromTopics += completed;
        const pct = proposed > 0 ? ((completed * 100) / proposed).toFixed(2) : '0.00';
        return {
          unit_seq: u.unit_seq,
          unit_title: u.unit_title,
          topics_count: u.topics_count,
          proposed_sessions: proposed,
          completed_sessions: completed,
          beyond_syllabus_sessions: 0,
          completion_pct: pct,
        };
      });

      const totalHeld = Number(totalHeldRes.rows[0]?.total_sessions_held || 0);
      const beyondCount = Number(totalHeldRes.rows[0]?.beyond_syllabus_sessions || 0);
      const effectiveCompleted = Math.max(totalCompletedFromTopics, totalHeld);
      const overallPct =
        totalProposed > 0 ? Math.min(100, (effectiveCompleted * 100) / totalProposed).toFixed(2) : '0.00';

      return {
        report_code: 'syllabus_coverage',
        title: `${terminology.proposed_sessions_label} & ${terminology.completed_sessions_label} Syllabus Report`,
        terminology,
        in_charge: inChargeDisplay,
        enabled_columns: enabledColumns,
        summary: {
          proposed_sessions_label: terminology.proposed_sessions_label,
          completed_sessions_label: terminology.completed_sessions_label,
          total_units: rows.length,
          total_proposed_sessions: totalProposed,
          total_completed_sessions: effectiveCompleted,
          total_beyond_syllabus_sessions: beyondCount,
          overall_completion_pct: overallPct,
        },
        rows,
      };
    }

    // -----------------------------------------------------------------------
    // 3. ATTENDANCE REPORT (A/P Parameter Enhancement)
    // -----------------------------------------------------------------------
    if (params.reportCode === 'attendance_register') {
      const apMode: string = itemParams.ap_parameter || general.default_ap_parameter || 'A_P';
      const sessionsRes = await query(
        `SELECT id::text, held_on::text, session_type
         FROM class_session
         WHERE offering_id = $1 AND session_type <> 'recess'
         ORDER BY held_on ASC, starts_at ASC NULLS LAST, id ASC`,
        [params.offeringId]
      );
      const sessions = sessionsRes.rows.map((s: any) => ({
        session_id: s.id,
        date_iso: s.held_on,
        date_display: this.formatDdMmYyyy(s.held_on),
        session_type: s.session_type,
      }));

      const stuRes = await query(
        `SELECT DISTINCT ON (st.id)
           st.id::text AS student_id,
           COALESCE(se.roll_no, st.roll_no, '') AS roll_no,
           st.admission_no,
           CONCAT_WS(' ', p.first_name, p.last_name) AS student_name
         FROM student st
         JOIN person p ON p.id = st.person_id
         LEFT JOIN student_enrollment se ON se.student_id = st.id AND ($1::bigint IS NULL OR se.section_id = $1)
         LEFT JOIN course_registration cr ON cr.student_id = st.id AND cr.offering_id = $2
         WHERE ( ($1::bigint IS NOT NULL AND se.section_id = $1) OR cr.offering_id = $2 )
         ORDER BY st.id ASC`,
        [offering.section_id ? Number(offering.section_id) : null, params.offeringId]
      );

      const attRes = await query(
        `SELECT ar.session_id::text, ar.student_id::text, trim(ar.status) AS status
         FROM attendance_record ar
         JOIN class_session cs ON cs.id = ar.session_id
         WHERE cs.offering_id = $1 AND cs.session_type <> 'recess'`,
        [params.offeringId]
      );

      const statusByStuSession = new Map<string, string>();
      for (const a of attRes.rows) {
        statusByStuSession.set(`${a.student_id}:${a.session_id}`, a.status);
      }

      const formatCell = (rawStatus: string) => {
        if (apMode === 'P_ONLY') return rawStatus === 'P' ? 'P' : '';
        if (apMode === 'A_ONLY') return rawStatus === 'A' ? 'A' : '';
        return rawStatus; // 'A_P' shows 'P', 'A', 'L', 'E'
      };

      const rows = stuRes.rows.map((stu: any) => {
        let present = 0;
        let absent = 0;
        const matrix: Record<string, string> = {};
        for (const ses of sessions) {
          const raw = statusByStuSession.get(`${stu.student_id}:${ses.session_id}`) || 'A';
          if (raw === 'P' || raw === 'E') present++;
          else if (raw === 'A') absent++;
          if (apMode !== 'NUMERIC_SUMMARY') {
            matrix[ses.date_display || ses.date_iso] = formatCell(raw);
          }
        }
        const totalSes = sessions.length;
        const pct = totalSes > 0 ? ((present * 100) / totalSes).toFixed(2) : '0.00';
        return {
          student_id: stu.student_id,
          roll_no: stu.roll_no,
          admission_no: stu.admission_no,
          student_name: stu.student_name,
          session_matrix: apMode === 'NUMERIC_SUMMARY' ? {} : matrix,
          present_count: present,
          absent_count: absent,
          total_sessions: totalSes,
          attendance_pct: pct,
        };
      });

      return {
        report_code: 'attendance_register',
        title: `${terminology.course_label} Attendance Register (${apMode})`,
        terminology,
        in_charge: inChargeDisplay,
        enabled_columns: enabledColumns,
        parameters: { ap_parameter: apMode },
        sessions,
        summary: {
          ap_parameter: apMode,
          total_sessions: sessions.length,
          total_students: rows.length,
        },
        rows,
      };
    }

    // -----------------------------------------------------------------------
    // 4. CO–PO MAPPING REPORT (Natural PO Order Dependency + Justification Display Enhancement)
    // -----------------------------------------------------------------------
    if (params.reportCode === 'co_po_mapping') {
      const showJustification = itemParams.show_justification !== false;
      const cosRes = await query(
        `SELECT id::text, code, statement, bloom_level
         FROM course_outcome
         WHERE course_id = $1 AND COALESCE(is_active, true) = true
         ORDER BY id ASC`,
        [Number(offering.course_id)]
      );

      let progId = offering.program_id ? Number(offering.program_id) : null;
      if (!progId) {
        const fallbackProg = await query(
          `SELECT id FROM program WHERE department_id = $1 ORDER BY id ASC LIMIT 1`,
          [Number(offering.department_id)]
        );
        progId = fallbackProg.rows[0]?.id ? Number(fallbackProg.rows[0].id) : null;
      }

      const posRes = progId
        ? await query(
            `SELECT id::text, code, kind, statement
             FROM program_outcome
             WHERE program_id = $1`,
            [progId]
          )
        : { rows: [] };

      const orderedPos = [...posRes.rows].sort((a, b) => this.compareNaturalPoOrder(a, b));

      const mapRes = await query(
        `SELECT m.co_id::text, m.po_id::text, m.strength, m.justification,
                co.code AS co_code, po.code AS po_code, po.kind AS po_kind
         FROM co_po_map m
         JOIN course_outcome co ON co.id = m.co_id
         JOIN program_outcome po ON po.id = m.po_id
         WHERE co.course_id = $1`,
        [Number(offering.course_id)]
      );

      const cellMap = new Map<string, { strength: number; justification: string | null }>();
      for (const m of mapRes.rows) {
        cellMap.set(`${m.co_id}:${m.po_id}`, {
          strength: Number(m.strength),
          justification: m.justification || null,
        });
      }

      const matrixRows = cosRes.rows.map((co: any) => {
        const poValues: Record<string, number | null> = {};
        for (const po of orderedPos) {
          const cell = cellMap.get(`${co.id}:${po.id}`);
          poValues[po.code] = cell ? cell.strength : null;
        }
        return {
          co_id: co.id,
          co_code: co.code,
          co_statement: co.statement,
          bloom_level: co.bloom_level,
          po_values: poValues,
        };
      });

      const justifications = showJustification
        ? [...mapRes.rows]
            .sort((a, b) => {
              if (a.co_code !== b.co_code) return String(a.co_code).localeCompare(String(b.co_code));
              return this.compareNaturalPoOrder(
                { code: a.po_code, kind: a.po_kind },
                { code: b.po_code, kind: b.po_kind }
              );
            })
            .map((m) => ({
              co_code: m.co_code,
              po_code: m.po_code,
              strength: Number(m.strength),
              justification: m.justification || 'Aligned with syllabus unit learning activities and assessments.',
            }))
        : [];

      return {
        report_code: 'co_po_mapping',
        title: 'CO–PO / PSO Mapping Matrix & Pedagogical Justification',
        terminology,
        in_charge: inChargeDisplay,
        enabled_columns: enabledColumns,
        parameters: { show_justification: showJustification, enforce_natural_po_order: true },
        ordered_pos: orderedPos,
        justifications,
        summary: {
          total_cos: cosRes.rows.length,
          total_pos: orderedPos.length,
          ordered_po_codes: orderedPos.map((p: any) => p.code),
          total_mappings: mapRes.rows.length,
          show_justification: showJustification,
        },
        rows: matrixRows,
      };
    }

    // -----------------------------------------------------------------------
    // 5. SECTION & SUB-SECTION WISE QUESTION STRUCTURE REPORT
    // -----------------------------------------------------------------------
    if (params.reportCode === 'question_paper_structure') {
      const pqRes = await query(
        `SELECT
           e.id::text AS exam_id,
           e.name AS exam_name,
           ep.id::text AS paper_id,
           ep.max_marks::text AS paper_max_marks,
           ep.settings,
           ps.label AS set_label,
           pq.seq,
           pq.marks::text,
           q.id::text AS question_id,
           q.qtype,
           q.body AS question_body,
           q.bloom_level,
           co.code AS co_code
         FROM exam e
         JOIN exam_paper ep ON ep.exam_id = e.id
         JOIN paper_set ps ON ps.paper_id = ep.id
         JOIN paper_question pq ON pq.set_id = ps.id
         JOIN question q ON q.id = pq.question_id
         LEFT JOIN course_outcome co ON co.id = q.co_id
         WHERE ep.offering_id = $1
         ORDER BY e.id ASC, ps.label ASC, pq.seq ASC`,
        [params.offeringId]
      );

      const sectionsHierarchy: Array<{
        exam_name: string;
        section_id: string;
        section_title: string;
        sub_sections: Array<{
          sub_section_title: string;
          subtotal_marks: string;
          questions: Array<Record<string, any>>;
        }>;
        section_total_marks: string;
      }> = [];

      const flatRows: Array<Record<string, any>> = [];
      const groupMap = new Map<string, any>();

      for (const r of pqRes.rows) {
        const settings = r.settings || {};
        const secDefs: any[] = Array.isArray(settings.sections) ? settings.sections : [];
        const qMeta = settings.question_meta?.[r.question_id] || {};
        const secDef = secDefs.find((s) => s.id === qMeta.section_id);
        const sectionId = qMeta.section_id || 'sec_main';
        const sectionTitle = secDef?.title || qMeta.section_title || 'Section A — Main Questions';
        const subSectionTitle = qMeta.sub_section || qMeta.part || 'Sub-Section 1';

        const flatItem = {
          exam_name: r.exam_name,
          set_label: r.set_label,
          section_id: sectionId,
          section_title: sectionTitle,
          sub_section_title: subSectionTitle,
          seq: r.seq,
          question_id: r.question_id,
          question_body: r.question_body,
          qtype: r.qtype,
          marks: Number(r.marks || 0).toFixed(2),
          co_code: r.co_code || 'Unmapped',
          bloom_level: r.bloom_level || null,
        };
        flatRows.push(flatItem);

        const gKey = `${r.exam_id}:${r.set_label}:${sectionId}`;
        if (!groupMap.has(gKey)) {
          const secObj = {
            exam_name: `${r.exam_name} (Set ${r.set_label})`,
            section_id: sectionId,
            section_title: sectionTitle,
            subMap: new Map<string, any>(),
            totalMarks: 0,
          };
          groupMap.set(gKey, secObj);
        }
        const secObj = groupMap.get(gKey);
        secObj.totalMarks += Number(r.marks || 0);
        if (!secObj.subMap.has(subSectionTitle)) {
          secObj.subMap.set(subSectionTitle, {
            sub_section_title: subSectionTitle,
            subtotalMarks: 0,
            questions: [],
          });
        }
        const subObj = secObj.subMap.get(subSectionTitle);
        subObj.subtotalMarks += Number(r.marks || 0);
        subObj.questions.push(flatItem);
      }

      for (const secObj of groupMap.values()) {
        sectionsHierarchy.push({
          exam_name: secObj.exam_name,
          section_id: secObj.section_id,
          section_title: secObj.section_title,
          section_total_marks: secObj.totalMarks.toFixed(2),
          sub_sections: Array.from(secObj.subMap.values()).map((sub: any) => ({
            sub_section_title: sub.sub_section_title,
            subtotal_marks: sub.subtotalMarks.toFixed(2),
            questions: sub.questions,
          })),
        });
      }

      return {
        report_code: 'question_paper_structure',
        title: 'Section & Sub-Section Wise Question Paper Structure Report',
        terminology,
        in_charge: inChargeDisplay,
        enabled_columns: enabledColumns,
        sections_hierarchy: sectionsHierarchy,
        summary: {
          total_sections: sectionsHierarchy.length,
          total_questions: flatRows.length,
        },
        rows: flatRows,
      };
    }

    // -----------------------------------------------------------------------
    // 6. ENHANCED RESULT ANALYSIS WITH QUESTION-WISE PERFORMANCE & ATTAINMENT
    // -----------------------------------------------------------------------
    if (params.reportCode === 'result_analysis') {
      const targetThresholdPct = Number(itemParams.question_target_pct ?? 60);
      const examsRes = await query(
        `SELECT
           e.id::text AS exam_id,
           e.name AS exam_name,
           e.category,
           ep.id::text AS paper_id,
           ep.max_marks::numeric AS max_marks,
           COALESCE(ep.pass_marks, ep.max_marks * 0.4)::numeric AS pass_marks,
           COUNT(ea.id) FILTER (WHERE ea.status <> 'absent')::int AS appeared,
           COUNT(ea.id) FILTER (WHERE ea.status = 'absent')::int AS absent,
           COUNT(ea.id) FILTER (WHERE ea.status <> 'absent' AND COALESCE(ea.total_marks, 0) >= COALESCE(ep.pass_marks, ep.max_marks * 0.4))::int AS passed,
           COALESCE(ROUND(AVG(ea.total_marks) FILTER (WHERE ea.status <> 'absent'), 2), 0)::text AS average_marks,
           COALESCE(MAX(ea.total_marks) FILTER (WHERE ea.status <> 'absent'), 0)::text AS highest_marks
         FROM exam e
         JOIN exam_paper ep ON ep.exam_id = e.id
         LEFT JOIN exam_attempt ea ON ea.paper_id = ep.id
         WHERE ep.offering_id = $1
         GROUP BY e.id, e.name, e.category, ep.id, ep.max_marks, ep.pass_marks
         ORDER BY e.id ASC`,
        [params.offeringId]
      );

      const examSummaries = examsRes.rows.map((ex: any) => {
        const appeared = Number(ex.appeared || 0);
        const passed = Number(ex.passed || 0);
        return {
          exam_id: ex.exam_id,
          exam_name: ex.exam_name,
          category: ex.category,
          max_marks: Number(ex.max_marks || 0).toFixed(2),
          pass_marks: Number(ex.pass_marks || 0).toFixed(2),
          appeared,
          absent: Number(ex.absent || 0),
          passed,
          pass_pct: appeared > 0 ? ((passed * 100) / appeared).toFixed(2) : '0.00',
          average_marks: ex.average_marks,
          highest_marks: Number(ex.highest_marks || 0).toFixed(2),
        };
      });

      // Question-wise performance & attainment across offering exams
      const qwRes = await query(
        `SELECT
           e.name AS exam_name,
           pq.seq,
           pq.marks::numeric AS max_marks,
           q.id::text AS question_id,
           q.body AS question_body,
           q.bloom_level,
           co.code AS co_code,
           COUNT(qs.marks)::int AS attempted_students,
           COALESCE(ROUND(AVG(qs.marks), 2), 0)::text AS avg_marks,
           COUNT(qs.marks) FILTER (
             WHERE pq.marks > 0 AND ((qs.marks * 100.0) / pq.marks) >= $2
           )::int AS students_meeting_target
         FROM exam e
         JOIN exam_paper ep ON ep.exam_id = e.id
         JOIN paper_set ps ON ps.paper_id = ep.id
         JOIN paper_question pq ON pq.set_id = ps.id
         JOIN question q ON q.id = pq.question_id
         LEFT JOIN course_outcome co ON co.id = q.co_id
         LEFT JOIN exam_attempt ea ON ea.paper_id = ep.id AND ea.status <> 'absent'
         LEFT JOIN question_score qs ON qs.attempt_id = ea.id AND qs.question_id = q.id
         WHERE ep.offering_id = $1
         GROUP BY e.id, e.name, pq.seq, pq.marks, q.id, q.body, q.bloom_level, co.code
         ORDER BY e.id ASC, pq.seq ASC`,
        [params.offeringId, targetThresholdPct]
      );

      const questionWiseAttainment = qwRes.rows.map((qw: any) => {
        const attempted = Number(qw.attempted_students || 0);
        const met = Number(qw.students_meeting_target || 0);
        const attPctNum = attempted > 0 ? (met * 100) / attempted : 0;
        const level = attPctNum >= 70 ? 3 : attPctNum >= 60 ? 2 : attPctNum >= 50 ? 1 : 0;
        return {
          exam_name: qw.exam_name,
          seq: qw.seq,
          question_id: qw.question_id,
          question_body: qw.question_body,
          max_marks: Number(qw.max_marks || 0).toFixed(2),
          co_code: qw.co_code || 'Unmapped',
          bloom_level: qw.bloom_level,
          attempted_students: attempted,
          avg_marks: qw.avg_marks,
          students_meeting_target: met,
          attainment_pct: attPctNum.toFixed(2),
          attainment_level: level,
        };
      });

      return {
        report_code: 'result_analysis',
        title: terminology.result_analysis_label,
        terminology,
        in_charge: inChargeDisplay,
        enabled_columns: enabledColumns,
        parameters: {
          include_question_wise_attainment: itemParams.include_question_wise_attainment !== false,
          question_target_pct: targetThresholdPct,
        },
        question_wise_attainment: questionWiseAttainment,
        summary: {
          total_exams: examSummaries.length,
          total_questions_analyzed: questionWiseAttainment.length,
          question_target_pct: targetThresholdPct,
        },
        rows: examSummaries,
      };
    }

    // -----------------------------------------------------------------------
    // 7. SLOW VS ADVANCE LEARNER REPORT – COURSE FILE INTEGRATION
    // -----------------------------------------------------------------------
    if (params.reportCode === 'slow_advance_learners') {
      const ruleRes = await query(
        `SELECT levels, remedial_assignment
         FROM learner_level_rule
         WHERE offering_id = $1 OR offering_id IS NULL
         ORDER BY CASE WHEN offering_id = $1 THEN 0 ELSE 1 END, id DESC
         LIMIT 1`,
        [params.offeringId]
      );

      let slowMaxPct = Number(itemParams.slow_threshold_pct ?? 40);
      let advMinPct = Number(itemParams.advanced_threshold_pct ?? 75);
      const levelsJson = ruleRes.rows[0]?.levels;
      if (Array.isArray(levelsJson)) {
        const slowBand = levelsJson.find((l: any) => String(l.name || '').toLowerCase().includes('slow'));
        const advBand = levelsJson.find((l: any) => String(l.name || '').toLowerCase().includes('adv'));
        if (slowBand?.max_pct !== undefined) slowMaxPct = Number(slowBand.max_pct);
        if (advBand?.min_pct !== undefined) advMinPct = Number(advBand.min_pct);
      }

      const stuPerfRes = await query(
        `SELECT
           st.id::text AS student_id,
           COALESCE(se.roll_no, st.roll_no, '') AS roll_no,
           st.admission_no,
           CONCAT_WS(' ', p.first_name, p.last_name) AS student_name,
           COALESCE(
             (
               SELECT ROUND(
                 (SUM(ea.total_marks) * 100.0) / NULLIF(SUM(ep.max_marks), 0),
                 2
               )
               FROM exam_attempt ea
               JOIN exam_paper ep ON ep.id = ea.paper_id
               WHERE ep.offering_id = $2 AND ea.student_id = st.id AND ea.status <> 'absent'
             ),
             (
               SELECT ROUND(
                 (SUM(asub.marks) * 100.0) / NULLIF(SUM(a.max_marks), 0),
                 2
               )
               FROM assignment_submission asub
               JOIN assignment a ON a.id = asub.assignment_id
               WHERE a.offering_id = $2 AND asub.student_id = st.id AND asub.marks IS NOT NULL
             ),
             0
           )::numeric AS score_pct,
           (
             SELECT COUNT(*)::int
             FROM assignment_submission rsub
             JOIN assignment ra ON ra.id = rsub.assignment_id
             WHERE ra.offering_id = $2 AND ra.is_remedial = true AND rsub.student_id = st.id
           ) AS remedial_count
         FROM student st
         JOIN person p ON p.id = st.person_id
         LEFT JOIN student_enrollment se ON se.student_id = st.id AND ($1::bigint IS NULL OR se.section_id = $1)
         LEFT JOIN course_registration cr ON cr.student_id = st.id AND cr.offering_id = $2
         WHERE ( ($1::bigint IS NOT NULL AND se.section_id = $1) OR cr.offering_id = $2 )
         ORDER BY score_pct ASC, st.id ASC`,
        [offering.section_id ? Number(offering.section_id) : null, params.offeringId]
      );

      let slowCount = 0;
      let advCount = 0;
      let midCount = 0;

      const rows = stuPerfRes.rows.map((s: any) => {
        const pct = Number(s.score_pct || 0);
        let category = 'Proficient / Intermediate Learner';
        let band: 'slow' | 'intermediate' | 'advanced' = 'intermediate';
        if (pct <= slowMaxPct) {
          category = terminology.slow_learner_label;
          band = 'slow';
          slowCount++;
        } else if (pct >= advMinPct) {
          category = terminology.advance_learner_label;
          band = 'advanced';
          advCount++;
        } else {
          midCount++;
        }

        const remCount = Number(s.remedial_count || 0);
        const remedialStatus =
          band === 'slow'
            ? remCount > 0
              ? `Remedial assigned (${remCount})`
              : 'Remedial tutorial scheduled'
            : band === 'advanced'
            ? 'Peer mentor / advanced problem set'
            : 'Regular tracking';

        return {
          student_id: s.student_id,
          roll_no: s.roll_no,
          admission_no: s.admission_no,
          student_name: s.student_name,
          score_pct: pct.toFixed(2),
          band,
          learner_category: category,
          remedial_status: remedialStatus,
        };
      });

      return {
        report_code: 'slow_advance_learners',
        title: `${terminology.slow_learner_label} vs ${terminology.advance_learner_label} Report`,
        terminology,
        in_charge: inChargeDisplay,
        enabled_columns: enabledColumns,
        summary: {
          slow_threshold_pct: slowMaxPct,
          advanced_threshold_pct: advMinPct,
          slow_learners_count: slowCount,
          intermediate_learners_count: midCount,
          advanced_learners_count: advCount,
          total_students: rows.length,
        },
        rows,
      };
    }

    // -----------------------------------------------------------------------
    // 8. COURSE-WISE CO ATTAINMENT REPORT (With Parameters & Alternative to Outcome Attainment)
    // -----------------------------------------------------------------------
    if (params.reportCode === 'co_attainment') {
      const methodParam: string = itemParams.attainment_method || 'all';
      const targetLevelThreshold = Number(itemParams.target_level_threshold ?? 2.0);
      const showGapAnalysis = itemParams.show_gap_analysis !== false;

      const cosRes = await query(
        `SELECT co.id::text, co.code, co.statement, co.bloom_level, COALESCE(co.target_pct, 60)::text AS target_pct
         FROM course_outcome co
         WHERE co.course_id = $1 AND COALESCE(co.is_active, true) = true
         ORDER BY co.id ASC`,
        [Number(offering.course_id)]
      );

      const snapRes = await query(
        `SELECT outcome_id::text, method, value::text, attainment_level, pct_students::text
         FROM attainment_result
         WHERE offering_id = $1 AND outcome_type = 'CO'`,
        [params.offeringId]
      );

      const snapMap = new Map<string, any>();
      for (const s of snapRes.rows) {
        snapMap.set(`${s.outcome_id}:${s.method}`, s);
      }

      const rows = cosRes.rows.map((co: any) => {
        const directSnap = snapMap.get(`${co.id}:direct`);
        const indirectSnap = snapMap.get(`${co.id}:indirect`);
        const finalSnap = snapMap.get(`${co.id}:final`);

        const directVal = directSnap ? Number(directSnap.value) : 0;
        const indirectVal = indirectSnap ? Number(indirectSnap.value) : directVal;
        const finalVal = finalSnap
          ? Number(finalSnap.value)
          : Number((directVal * 0.8 + indirectVal * 0.2).toFixed(2));

        const primaryVal =
          methodParam === 'direct'
            ? directVal
            : methodParam === 'indirect'
            ? indirectVal
            : finalVal;
        const level =
          finalSnap?.attainment_level ??
          (primaryVal >= 2.5 ? 3 : primaryVal >= 1.75 ? 2 : primaryVal > 0 ? 1 : 0);

        return {
          co_id: co.id,
          co_code: co.code,
          co_statement: co.statement,
          bloom_level: co.bloom_level,
          target_pct: co.target_pct,
          direct_attainment: directVal.toFixed(2),
          indirect_attainment: indirectVal.toFixed(2),
          final_attainment: finalVal.toFixed(2),
          selected_method_value: primaryVal.toFixed(2),
          attainment_level: level,
          status: showGapAnalysis
            ? primaryVal >= targetLevelThreshold
              ? 'Target Attained'
              : 'Action Plan Required'
            : 'Recorded',
        };
      });

      return {
        report_code: 'co_attainment',
        title: `Course-wise CO Attainment Report (${methodParam.toUpperCase()})`,
        terminology,
        in_charge: inChargeDisplay,
        enabled_columns: enabledColumns,
        is_alternative_to_outcome_attainment: true,
        parameters: {
          attainment_method: methodParam,
          target_level_threshold: targetLevelThreshold,
          show_gap_analysis: showGapAnalysis,
          use_as_alternative_to_outcome_attainment: true,
        },
        summary: {
          total_cos: rows.length,
          attainment_method: methodParam,
          target_level_threshold: targetLevelThreshold,
          attained_cos_count: rows.filter((r: any) => r.status === 'Target Attained').length,
        },
        rows,
      };
    }

    // -----------------------------------------------------------------------
    // 9. FULL OUTCOME ATTAINMENT REPORT (CO + Natural-Ordered PO + PSO)
    // -----------------------------------------------------------------------
    if (params.reportCode === 'outcome_attainment') {
      const coRep = await this.generateReportInTx(query, {
        ...params,
        reportCode: 'co_attainment',
      });

      let progId = offering.program_id ? Number(offering.program_id) : null;
      if (!progId) {
        const fallbackProg = await query(
          `SELECT id FROM program WHERE department_id = $1 ORDER BY id ASC LIMIT 1`,
          [Number(offering.department_id)]
        );
        progId = fallbackProg.rows[0]?.id ? Number(fallbackProg.rows[0].id) : null;
      }

      const posRes = progId
        ? await query(`SELECT id::text, code, kind, statement FROM program_outcome WHERE program_id = $1`, [progId])
        : { rows: [] };
      const orderedPos = [...posRes.rows].sort((a, b) => this.compareNaturalPoOrder(a, b));

      const poSnapRes = await query(
        `SELECT outcome_id::text, outcome_type, method, value::text
         FROM attainment_result
         WHERE offering_id = $1 AND outcome_type IN ('PO', 'PSO')`,
        [params.offeringId]
      );
      const poSnapMap = new Map<string, string>();
      for (const s of poSnapRes.rows) {
        poSnapMap.set(`${s.outcome_id}:${s.method}`, s.value);
      }

      const combinedRows = [
        ...(coRep.rows || []).map((c: any) => ({
          outcome_type: 'CO',
          code: c.co_code,
          statement: c.co_statement,
          direct_attainment: c.direct_attainment,
          indirect_attainment: c.indirect_attainment,
          final_attainment: c.final_attainment,
        })),
        ...orderedPos.map((po: any) => {
          const d = poSnapMap.get(`${po.id}:direct`) || '0.00';
          const ind = poSnapMap.get(`${po.id}:indirect`) || d;
          const fin = poSnapMap.get(`${po.id}:final`) || d;
          return {
            outcome_type: po.kind,
            code: po.code,
            statement: po.statement,
            direct_attainment: Number(d).toFixed(2),
            indirect_attainment: Number(ind).toFixed(2),
            final_attainment: Number(fin).toFixed(2),
          };
        }),
      ];

      return {
        report_code: 'outcome_attainment',
        title: 'Outcome Attainment Report (CO + PO + PSO)',
        terminology,
        in_charge: inChargeDisplay,
        enabled_columns: enabledColumns,
        is_alternative_to_outcome_attainment: false,
        summary: {
          total_outcomes: combinedRows.length,
          ordered_po_codes: orderedPos.map((p: any) => p.code),
        },
        rows: combinedRows,
      };
    }

    // -----------------------------------------------------------------------
    // 10. MENTORING MEETINGS REPORT (Strictly Only Faculty-Assigned Meetings)
    // -----------------------------------------------------------------------
    if (params.reportCode === 'mentoring_meetings') {
      const assignedMentorId = inChargeDisplay.effective_employee_id
        ? Number(inChargeDisplay.effective_employee_id)
        : null;

      let meetingsRows: any[] = [];
      if (assignedMentorId) {
        const mmRes = await query(
          `SELECT
             mm.id::text AS meeting_id,
             mm.mentor_id::text,
             mm.agenda,
             mm.held_at,
             mm.remarks,
             (SELECT COUNT(*)::int FROM mentoring_participant mp WHERE mp.meeting_id = mm.id) AS participants_count,
             (SELECT COUNT(*)::int FROM mentoring_participant mp WHERE mp.meeting_id = mm.id AND mp.attended = true) AS attended_count
           FROM mentoring_meeting mm
           WHERE mm.mentor_id = $1
           ORDER BY mm.held_at DESC, mm.id DESC`,
          [assignedMentorId]
        );

        meetingsRows = mmRes.rows.map((m: any) => ({
          meeting_id: m.meeting_id,
          mentor_id: m.mentor_id,
          held_at: this.formatIstDateTime(m.held_at),
          held_on_display: this.formatDdMmYyyy(m.held_at),
          agenda: m.agenda,
          participants_count: m.participants_count,
          attended_count: m.attended_count,
          remarks: m.remarks || '',
        }));
      }

      return {
        report_code: 'mentoring_meetings',
        title: 'Faculty-Assigned Mentoring Meetings Report',
        terminology,
        in_charge: inChargeDisplay,
        enabled_columns: enabledColumns,
        parameters: {
          only_assigned_faculty_meetings: true,
          filtered_mentor_employee_id: assignedMentorId ? String(assignedMentorId) : null,
        },
        summary: {
          only_assigned_faculty_meetings: true,
          mentor_employee_id: assignedMentorId ? String(assignedMentorId) : null,
          total_meetings: meetingsRows.length,
        },
        rows: meetingsRows,
      };
    }

    return {
      report_code: params.reportCode,
      title: `Generated Course File Report (${params.reportCode})`,
      terminology,
      in_charge: inChargeDisplay,
      enabled_columns: enabledColumns,
      summary: {},
      rows: [],
    };
  }

  renderGeneratedReportHtml(report: any): string {
    const rows: any[] = Array.isArray(report?.rows) ? report.rows : [];
    const cols: string[] =
      Array.isArray(report?.enabled_columns) && report.enabled_columns.length > 0
        ? report.enabled_columns
        : rows[0]
        ? Object.keys(rows[0])
        : [];

    let extraHtml = '';
    if (report.report_code === 'syllabus_coverage' && report.summary) {
      extraHtml += `<p style="font-size:11px;color:#1E3A5F;margin:4px 0;"><strong>${this.escapeHtml(
        report.summary.proposed_sessions_label
      )}:</strong> ${report.summary.total_proposed_sessions} | <strong>${this.escapeHtml(
        report.summary.completed_sessions_label
      )}:</strong> ${report.summary.total_completed_sessions} | <strong>Content Beyond Syllabus:</strong> ${
        report.summary.total_beyond_syllabus_sessions
      } | <strong>Coverage:</strong> ${this.escapeHtml(report.summary.overall_completion_pct)}%</p>`;
    }

    if (report.report_code === 'co_po_mapping' && Array.isArray(report.justifications) && report.justifications.length > 0) {
      extraHtml += `<div style="margin-top:8px;"><strong>CO–PO Mapping Justifications:</strong><ul>${report.justifications
        .map(
          (j: any) =>
            `<li><strong>${this.escapeHtml(j.co_code)} → ${this.escapeHtml(j.po_code)} (Level ${j.strength}):</strong> ${this.escapeHtml(
              j.justification
            )}</li>`
        )
        .join('')}</ul></div>`;
    }

    if (
      report.report_code === 'result_analysis' &&
      Array.isArray(report.question_wise_attainment) &&
      report.question_wise_attainment.length > 0
    ) {
      extraHtml += `<div style="margin-top:8px;"><strong>Question-Wise Performance &amp; Attainment:</strong><table border="1" cellpadding="4" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:11px;margin-top:4px;"><thead><tr style="background:#F4F6F3;"><th>Exam</th><th>Q#</th><th>CO</th><th>Max</th><th>Avg</th><th>Attainment %</th><th>Level</th></tr></thead><tbody>${report.question_wise_attainment
        .map(
          (q: any) =>
            `<tr><td>${this.escapeHtml(q.exam_name)}</td><td>Q${q.seq}</td><td>${this.escapeHtml(
              q.co_code
            )}</td><td>${this.escapeHtml(q.max_marks)}</td><td>${this.escapeHtml(
              q.avg_marks
            )}</td><td>${this.escapeHtml(q.attainment_pct)}%</td><td>L${q.attainment_level}</td></tr>`
        )
        .join('')}</tbody></table></div>`;
    }

    if (rows.length === 0) {
      return `<div><p style="font-size:11px;color:#5D676E;">No records recorded for this section.</p>${extraHtml}</div>`;
    }

    const ths = cols
      .map(
        (c) =>
          `<th style="border:1px solid #23362F;padding:5px;background:#F4F6F3;text-align:left;">${this.escapeHtml(
            c.replace(/_/g, ' ')
          )}</th>`
      )
      .join('');

    const trs = rows
      .map((r) => {
        const tds = cols
          .map((c) => {
            let val = r[c];
            if (c === 'po_matrix' || c === 'po_values') {
              val = JSON.stringify(r.po_values || {});
            } else if (c === 'session_matrix') {
              val = Object.entries(r.session_matrix || {})
                .map(([dt, st]) => `${dt}:${st}`)
                .join(' ');
            } else if (typeof val === 'object' && val !== null) {
              val = JSON.stringify(val);
            }
            return `<td style="border:1px solid #D5DBD7;padding:5px;vertical-align:top;">${this.escapeHtml(
              val ?? ''
            )}</td>`;
          })
          .join('');
        return `<tr>${tds}</tr>`;
      })
      .join('');

    return `<div><table style="width:100%;border-collapse:collapse;font-size:11px;"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>${extraHtml}</div>`;
  }
}
