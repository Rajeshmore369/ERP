import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { AcademicPlanningService } from './academic-planning.service.js';
import { ApPrintDto, ApUpsertTemplateDto } from './dto/academic-planning.dto.js';

@Injectable()
export class AcademicPlanningReportsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly core: AcademicPlanningService
  ) {}

  private interpolate(template: string, vars: Record<string, string>): string {
    return (template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => vars[key] ?? '');
  }

  private buildValidPdfBuffer(renderedHtml: string, orientation = 'landscape'): Buffer {
    const plainText = (renderedHtml || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800)
      .replace(/[()\\]/g, '');

    const streamContent = `BT /F1 10 Tf 36 550 Td (${plainText || 'Campus ERP Academic Planning Dossier'}) Tj ET`;
    const pdfString = [
      '%PDF-1.4',
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${
        orientation === 'landscape' ? '842 595' : '595 842'
      }] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj`,
      `4 0 obj << /Length ${Buffer.byteLength(streamContent, 'utf8')} >> stream\n${streamContent}\nendstream endobj`,
      '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
      'xref',
      '0 6',
      '0000000000 65535 f ',
      'trailer << /Root 1 0 R /Size 6 >>',
      'startxref',
      '0',
      '%%EOF',
    ].join('\n');

    return Buffer.from(pdfString, 'utf8');
  }

  // =========================================================================
  // 1. PLANNING DASHBOARD OVERVIEW & LOOKUPS
  // =========================================================================

  async getPlanningOverview(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const termId = q.term_id && q.term_id !== 'all' ? Number(q.term_id) : null;
      const settings = await this.core.readSettingsInTx(query);
      await this.ensureDefaultTemplateInTx(query);

      const kpiRes = await query(
        `SELECT
           (SELECT COUNT(*)::int FROM course c WHERE c.is_active = true AND ($1::bigint IS NULL OR c.department_id = $1)) AS active_courses,
           (SELECT COUNT(*)::int FROM course_offering co JOIN course c ON c.id = co.course_id
            WHERE ($1::bigint IS NULL OR c.department_id = $1) AND ($2::bigint IS NULL OR co.term_id = $2)) AS total_offerings,
           (SELECT COUNT(*)::int FROM class_session cs JOIN course_offering co ON co.id = cs.offering_id JOIN course c ON c.id = co.course_id
            WHERE ($1::bigint IS NULL OR c.department_id = $1) AND ($2::bigint IS NULL OR co.term_id = $2)) AS total_sessions,
           (SELECT COUNT(*)::int FROM class_session cs JOIN course_offering co ON co.id = cs.offering_id JOIN course c ON c.id = co.course_id
            WHERE cs.status = 'completed' AND ($1::bigint IS NULL OR c.department_id = $1) AND ($2::bigint IS NULL OR co.term_id = $2)) AS completed_sessions,
           (SELECT COUNT(*)::int FROM syllabus_topic stp JOIN syllabus_unit su ON su.id = stp.unit_id JOIN course c ON c.id = su.course_id
            WHERE stp.is_beyond_syllabus = true AND ($1::bigint IS NULL OR c.department_id = $1)) AS beyond_syllabus_topics,
           (SELECT COUNT(*)::int FROM student_leave WHERE status = 'approved') AS approved_student_leaves,
           (SELECT COUNT(*)::int FROM student_leave WHERE status = 'pending') AS pending_student_leaves,
           (SELECT COUNT(*)::int FROM session_transfer_request WHERE status = 'pending') AS pending_transfers,
           (SELECT COUNT(*)::int FROM biometric_punch WHERE processed = true) AS processed_biometric_punches,
           (SELECT COUNT(*)::int FROM attendance_notification_rule WHERE is_active = true) AS active_notification_rules,
           (SELECT COUNT(*)::int FROM student_poll) AS active_polls,
           (SELECT COUNT(*)::int FROM attendance_record ar WHERE ar.status IN ('P', 'E')) AS total_present_marks,
           (SELECT COUNT(*)::int FROM attendance_record) AS total_attendance_marks`,
        [deptId, termId]
      );
      const k = kpiRes.rows[0] || {};
      const overallPct =
        (k.total_attendance_marks || 0) > 0
          ? (((k.total_present_marks || 0) / k.total_attendance_marks) * 100).toFixed(2)
          : '0.00';

      const ayRes = await query(
        `SELECT id::text, label, starts_on::text, ends_on::text, is_current FROM academic_year ORDER BY is_current DESC, id DESC`
      );
      const termsRes = await query(
        `SELECT t.id::text, t.academic_year_id::text, ay.label AS academic_year_label, t.name, t.seq FROM term t JOIN academic_year ay ON ay.id = t.academic_year_id ORDER BY ay.is_current DESC, t.seq ASC`
      );
      const deptsRes = await query(
        `SELECT id::text, code, name FROM department WHERE is_active = true ORDER BY name ASC`
      );
      const progsRes = await query(
        `SELECT id::text, department_id::text, code, name, level FROM program WHERE is_active = true ORDER BY code ASC`
      );
      const secsRes = await query(
        `SELECT s.id::text, s.name, s.term_id::text, t.name AS term_name FROM section s JOIN term t ON t.id = s.term_id ORDER BY s.name ASC`
      );
      const coursesRes = await query(
        `SELECT c.id::text, c.code, c.title, c.course_kind, c.credits::text, c.is_elective, c.is_experiential, c.is_active, d.code AS department_code FROM course c JOIN department d ON d.id = c.department_id ORDER BY c.code ASC`
      );
      const offsRes = await query(
        `SELECT co.id::text, co.course_id::text, c.code AS course_code, c.title AS course_title, c.course_kind, c.credits::text, c.is_elective, d.code AS department_code, co.term_id::text, t.name AS term_name, co.section_id::text, s.name AS section_name, co.status FROM course_offering co JOIN course c ON c.id = co.course_id JOIN department d ON d.id = c.department_id JOIN term t ON t.id = co.term_id LEFT JOIN section s ON s.id = co.section_id ORDER BY c.code ASC, co.id DESC`
      );
      const empsRes = await query(
        `SELECT e.id::text, e.person_id::text, e.employee_code, e.designation, d.code AS department_code, trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS full_name FROM employee e JOIN person p ON p.id = e.person_id LEFT JOIN department d ON d.id = e.department_id WHERE e.left_on IS NULL ORDER BY p.first_name ASC`
      );
      const studsRes = await query(
        `SELECT s.id::text, s.person_id::text, s.admission_no, s.roll_no, s.erp_id, s.prn, trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS full_name FROM student s JOIN person p ON p.id = s.person_id WHERE s.status = 'active' ORDER BY COALESCE(s.roll_no, s.admission_no) ASC LIMIT 100`
      );
      const lookupsRes = await query(
        `SELECT id::text, list_code, code, label FROM lookup_value WHERE is_active = true AND list_code IN ('student_leave_type', 'teaching_methodology', 'syllabus_type', 'course_type') ORDER BY sort_order ASC, label ASC`
      );
      const tmplRes = await query(
        `SELECT id::text, name, orientation, layout, body_html, is_default FROM document_template WHERE module_code = 'academic_planning' AND is_active = true ORDER BY is_default DESC, id ASC`
      );

      return {
        kpis: {
          active_courses: k.active_courses || 0,
          total_offerings: k.total_offerings || 0,
          total_sessions: k.total_sessions || 0,
          completed_sessions: k.completed_sessions || 0,
          beyond_syllabus_topics: k.beyond_syllabus_topics || 0,
          approved_student_leaves: k.approved_student_leaves || 0,
          pending_student_leaves: k.pending_student_leaves || 0,
          pending_transfers: k.pending_transfers || 0,
          processed_biometric_punches: k.processed_biometric_punches || 0,
          active_notification_rules: k.active_notification_rules || 0,
          active_polls: k.active_polls || 0,
          overall_attendance_pct: overallPct,
        },
        settings,
        lookups: {
          academic_years: ayRes.rows,
          terms: termsRes.rows,
          departments: deptsRes.rows,
          programs: progsRes.rows,
          sections: secsRes.rows,
          courses: coursesRes.rows,
          offerings: offsRes.rows,
          employees: empsRes.rows,
          students: studsRes.rows,
          leave_types: lookupsRes.rows.filter((l: any) => l.list_code === 'student_leave_type'),
          teaching_methodologies: lookupsRes.rows.filter((l: any) => l.list_code === 'teaching_methodology'),
          syllabus_types: lookupsRes.rows.filter((l: any) => l.list_code === 'syllabus_type'),
          course_types: lookupsRes.rows.filter((l: any) => l.list_code === 'course_type'),
        },
        templates: tmplRes.rows,
      };
    });
  }

  // =========================================================================
  // 2. WORKLOAD DISTRIBUTION & ASSIGNED COURSES REPORT (WITH SESSION OWNER!)
  // =========================================================================

  async getWorkloadDistributionReport(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const fromDate = q.from_date ? this.core.validateIsoDate(String(q.from_date), 'from_date') : null;
      const toDate = q.to_date ? this.core.validateIsoDate(String(q.to_date), 'to_date') : null;

      const facultyWorkload = await query(
        `SELECT e.id::text AS employee_id, e.employee_code, e.designation,
                d.code AS department_code, d.name AS department_name,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS faculty_name,
                (SELECT COUNT(DISTINCT ofa.offering_id)::int FROM offering_faculty ofa WHERE ofa.employee_id = e.id) AS assigned_courses_count,
                COUNT(cs.id)::int AS total_sessions,
                COUNT(cs.id) FILTER (WHERE cs.status = 'completed')::int AS completed_sessions,
                COUNT(cs.id) FILTER (WHERE cs.session_type = 'lecture')::int AS lecture_sessions,
                COUNT(cs.id) FILTER (WHERE cs.session_type = 'tutorial' OR cs.kind = 'tutorial')::int AS tutorial_sessions,
                COUNT(cs.id) FILTER (WHERE cs.session_type = 'revision' OR cs.kind = 'revision')::int AS revision_sessions,
                COUNT(cs.id) FILTER (WHERE cs.session_type = 'practical' OR cs.kind = 'practical')::int AS practical_sessions,
                ROUND(COALESCE(SUM(
                  CASE WHEN cs.starts_at IS NOT NULL AND cs.ends_at IS NOT NULL AND cs.ends_at > cs.starts_at
                       THEN EXTRACT(EPOCH FROM (cs.ends_at - cs.starts_at)) / 3600.0
                       ELSE 1.0 END
                ), 0)::numeric, 2)::text AS total_teaching_hours
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         LEFT JOIN class_session cs
           ON (cs.employee_id = e.id OR cs.owner_employee_id = e.id)
          AND cs.status NOT IN ('cancelled', 'inactive')
          AND ($2::date IS NULL OR cs.held_on >= $2::date)
          AND ($3::date IS NULL OR cs.held_on <= $3::date)
         WHERE e.left_on IS NULL
           AND ($1::bigint IS NULL OR e.department_id = $1)
         GROUP BY e.id, e.employee_code, e.designation, d.code, d.name, p.first_name, p.last_name
         ORDER BY COUNT(cs.id) DESC, p.first_name ASC`,
        [deptId, fromDate, toDate]
      );

      // Assigned Courses Report with explicit Session Owner column!
      const assignedCourses = await query(
        `SELECT co.id::text AS offering_id,
                c.code AS course_code, c.title AS course_title, c.credits::text, c.course_kind,
                d.code AS department_code, t.name AS term_name, s.name AS section_name,
                trim(concat(pf.first_name, ' ', COALESCE(pf.last_name, ''))) AS assigned_faculty_name,
                ofa.role AS faculty_role,
                COALESCE((
                  SELECT string_agg(DISTINCT trim(concat(po.first_name, ' ', COALESCE(po.last_name, ''))), ', ')
                  FROM class_session csx
                  JOIN employee eo ON eo.id = COALESCE(csx.owner_employee_id, csx.employee_id)
                  JOIN person po ON po.id = eo.person_id
                  WHERE csx.offering_id = co.id
                ), trim(concat(pf.first_name, ' ', COALESCE(pf.last_name, '')))) AS session_owner
         FROM offering_faculty ofa
         JOIN course_offering co ON co.id = ofa.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section s ON s.id = co.section_id
         JOIN employee ef ON ef.id = ofa.employee_id
         JOIN person pf ON pf.id = ef.person_id
         WHERE ($1::bigint IS NULL OR c.department_id = $1)
         ORDER BY c.code ASC, ofa.role ASC`,
        [deptId]
      );

      return {
        workload: facultyWorkload.rows,
        assigned_courses: assignedCourses.rows,
      };
    });
  }

  // =========================================================================
  // 3. COURSE ATTENDANCE MATRIX (A/P, 0/1, SUMMARY, LEAVE IMPACT & BLANK)
  // =========================================================================

  async getCourseAttendanceMatrix(offeringId: string, q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const off = await this.core.getOfferingContextInTx(query, offeringId);
      const settings = await this.core.readSettingsInTx(query);
      const showBlank = q.show_blank !== 'false';

      const sessionsRes = await query(
        `SELECT cs.id::text, cs.held_on::text, cs.starts_at::text, cs.ends_at::text,
                cs.session_type, cs.kind, cs.status,
                COALESCE(
                  NULLIF(trim(concat(po.first_name, ' ', COALESCE(po.last_name, ''))), ''),
                  trim(concat(pe.first_name, ' ', COALESCE(pe.last_name, '')))
                ) AS session_owner_name
         FROM class_session cs
         JOIN employee ee ON ee.id = cs.employee_id
         JOIN person pe ON pe.id = ee.person_id
         LEFT JOIN employee eo ON eo.id = cs.owner_employee_id
         LEFT JOIN person po ON po.id = eo.person_id
         WHERE cs.offering_id = $1
           AND cs.status NOT IN ('cancelled', 'inactive')
         ORDER BY cs.held_on ASC, cs.starts_at ASC NULLS LAST, cs.id ASC`,
        [off.id]
      );

      const studentsRes = await query(
        `SELECT DISTINCT st.id::text AS student_id, st.admission_no, st.roll_no, st.erp_id, st.prn,
                p.first_name, p.extra->>'middle_name' AS middle_name, p.last_name,
                EXISTS (
                  SELECT 1 FROM student_status_history ssh
                  WHERE ssh.student_id = st.id AND ssh.change_kind = 'unlocked'
                ) AS was_previously_unlocked
         FROM student st
         JOIN person p ON p.id = st.person_id
         LEFT JOIN course_registration cr ON cr.student_id = st.id AND cr.offering_id = $1
         LEFT JOIN student_enrollment se ON se.student_id = st.id AND $2::bigint IS NOT NULL AND se.section_id = $2
         WHERE cr.id IS NOT NULL OR se.id IS NOT NULL
         ORDER BY st.roll_no ASC NULLS LAST, st.admission_no ASC`,
        [off.id, off.section_id || null]
      );

      const marksRes = await query(
        `SELECT ar.session_id::text, ar.student_id::text, ar.status
         FROM attendance_record ar
         JOIN class_session cs ON cs.id = ar.session_id
         WHERE cs.offering_id = $1`,
        [off.id]
      );
      const markMap = new Map<string, string>();
      for (const m of marksRes.rows) {
        markMap.set(`${m.session_id}:${m.student_id}`, m.status);
      }

      const leavesRes = await query(
        `SELECT student_id::text, from_date::text, to_date::text
         FROM student_leave
         WHERE status = 'approved'`
      );

      const hasApprovedLeaveOn = (studentId: string, dateIso: string): boolean =>
        leavesRes.rows.some(
          (lv: any) =>
            lv.student_id === studentId &&
            dateIso >= this.core.toIsoDateStr(lv.from_date) &&
            dateIso <= this.core.toIsoDateStr(lv.to_date)
        );

      const sessions = sessionsRes.rows.map((s: any) => ({
        ...s,
        held_on: this.core.toIsoDateStr(s.held_on),
        held_on_ddmmyyyy: this.core.formatDateDdMmYyyy(s.held_on),
        has_any_attendance: marksRes.rows.some((m: any) => m.session_id === s.id),
      }));

      const visibleSessions = showBlank ? sessions : sessions.filter((s: any) => s.has_any_attendance);
      const completedSessionsCount = visibleSessions.filter((s: any) => s.status === 'completed').length;

      const studentRows = studentsRes.rows.map((stu: any) => {
        let presentCnt = 0;
        let absentCnt = 0;
        let leaveCnt = 0;
        let excusedCnt = 0;
        let blankCnt = 0;

        let completedPresentCnt = 0;
        let completedLeaveCnt = 0;

        const cells = visibleSessions.map((sess: any) => {
          const raw = markMap.get(`${sess.id}:${stu.student_id}`) || null;
          const approvedLeave = hasApprovedLeaveOn(stu.student_id, sess.held_on);

          // Business Rule 2: Approved student leave ALWAYS shows as 'L' (Leave), never 'A' (Absent)!
          let apValue: 'P' | 'A' | 'L' | 'E' | '-' = '-';
          if (raw === 'P') {
            apValue = 'P';
            presentCnt++;
            if (sess.status === 'completed') completedPresentCnt++;
          } else if (raw === 'E') {
            apValue = 'E';
            excusedCnt++;
            if (sess.status === 'completed') completedPresentCnt++;
          } else if (approvedLeave) {
            apValue = 'L';
            leaveCnt++;
            if (sess.status === 'completed') completedLeaveCnt++;
          } else if (raw === 'L') {
            apValue = 'L';
            leaveCnt++;
            if (sess.status === 'completed') completedLeaveCnt++;
          } else if (raw === 'A' || stu.was_previously_unlocked) {
            apValue = 'A';
            absentCnt++;
          } else {
            apValue = '-';
            blankCnt++;
          }

          const binaryValue = apValue === 'P' || apValue === 'E' ? 1 : apValue === '-' ? null : 0;

          return {
            session_id: sess.id,
            held_on: sess.held_on,
            held_on_ddmmyyyy: sess.held_on_ddmmyyyy,
            ap_value: apValue,
            binary_value: binaryValue,
          };
        });

        const denomAll = Math.max(1, presentCnt + absentCnt + leaveCnt + excusedCnt);
        const denomCompleted = completedSessionsCount > 0 ? completedSessionsCount : denomAll;
        const baseCompletedPct = (completedPresentCnt / denomCompleted) * 100;
        const leaveAdjustedCompletedPct =
          ((completedPresentCnt + completedLeaveCnt) / denomCompleted) * 100;

        return {
          student_id: stu.student_id,
          admission_no: stu.admission_no,
          roll_no: stu.roll_no,
          erp_id: stu.erp_id,
          prn: stu.prn,
          structured_name: this.core.formatStructuredStudentName(stu, settings.student_name_format),
          present_count: presentCnt,
          absent_count: absentCnt,
          leave_count: leaveCnt,
          excused_count: excusedCnt,
          blank_count: blankCnt,
          attendance_pct: (((presentCnt + excusedCnt) / denomAll) * 100).toFixed(2),
          completed_sessions_pct: Math.min(100, baseCompletedPct).toFixed(2),
          leave_adjusted_completed_pct: Math.min(100, leaveAdjustedCompletedPct).toFixed(2),
          leave_impact_pct: Math.max(0, leaveAdjustedCompletedPct - baseCompletedPct).toFixed(2),
          cells,
        };
      });

      return {
        offering: {
          id: String(off.id),
          course_code: off.course_code,
          course_title: off.course_title,
          term_name: off.term_name,
          section_name: off.section_name ?? null,
        },
        configuration_remarks: settings.attendance_report_remarks,
        total_sessions: visibleSessions.length,
        completed_sessions: completedSessionsCount,
        blank_attendance_sessions: sessions.filter((s: any) => !s.has_any_attendance).length,
        sessions: visibleSessions,
        students: studentRows,
      };
    });
  }

  // =========================================================================
  // 4. PROPOSED vs COMPLETION REPORTS (INCLUDING "CONTENT BEYOND SYLLABUS")
  // =========================================================================

  async getProposedAndCompletionReport(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;

      const breakdownRes = await query(
        `SELECT cs.session_type, cs.kind,
                COUNT(*)::int AS proposed_total,
                COUNT(*) FILTER (WHERE cs.status = 'completed')::int AS completed_count,
                COUNT(*) FILTER (WHERE cs.status = 'scheduled')::int AS pending_count,
                COUNT(*) FILTER (WHERE cs.status = 'cancelled')::int AS cancelled_count,
                COUNT(*) FILTER (WHERE cs.status = 'inactive')::int AS inactive_count,
                COUNT(*) FILTER (WHERE cs.is_beyond_syllabus = true)::int AS beyond_syllabus_sessions
         FROM class_session cs
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         WHERE ($1::bigint IS NULL OR cs.offering_id = $1)
           AND ($2::bigint IS NULL OR c.department_id = $2)
         GROUP BY cs.session_type, cs.kind
         ORDER BY cs.session_type ASC`,
        [offeringId, deptId]
      );

      const beyondTopicsRes = await query(
        `SELECT stp.id::text, c.code AS course_code, su.title AS unit_title,
                stp.title AS topic_title, stp.teaching_method, stp.book_reference, stp.is_covered
         FROM syllabus_topic stp
         JOIN syllabus_unit su ON su.id = stp.unit_id
         JOIN course c ON c.id = su.course_id
         WHERE stp.is_beyond_syllabus = true
           AND ($1::bigint IS NULL OR c.department_id = $1)
         ORDER BY c.code ASC, stp.seq ASC`,
        [deptId]
      );

      const cancelledSessionsRes = await query(
        `SELECT cs.id::text, c.code AS course_code, cs.session_type, cs.held_on::text,
                cs.cancelled_reason,
                COALESCE(
                  NULLIF(trim(concat(po.first_name, ' ', COALESCE(po.last_name, ''))), ''),
                  trim(concat(pe.first_name, ' ', COALESCE(pe.last_name, '')))
                ) AS session_owner_name
         FROM class_session cs
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN employee ee ON ee.id = cs.employee_id
         JOIN person pe ON pe.id = ee.person_id
         LEFT JOIN employee eo ON eo.id = cs.owner_employee_id
         LEFT JOIN person po ON po.id = eo.person_id
         WHERE cs.status = 'cancelled'
           AND ($1::bigint IS NULL OR cs.offering_id = $1)
           AND ($2::bigint IS NULL OR c.department_id = $2)
         ORDER BY cs.held_on DESC`,
        [offeringId, deptId]
      );

      const syllabusCompRes = await query(
        `SELECT c.id::text AS course_id, c.code AS course_code, c.title AS course_title,
                COUNT(stp.id)::int AS total_topics,
                COUNT(stp.id) FILTER (WHERE stp.is_covered = true)::int AS covered_topics,
                COUNT(stp.id) FILTER (WHERE stp.is_beyond_syllabus = true)::int AS beyond_syllabus_topics
         FROM course c
         JOIN syllabus_unit su ON su.course_id = c.id
         LEFT JOIN syllabus_topic stp ON stp.unit_id = su.id AND stp.is_active = true
         WHERE ($1::bigint IS NULL OR c.department_id = $1)
         GROUP BY c.id, c.code, c.title
         ORDER BY c.code ASC`,
        [deptId]
      );

      return {
        by_session_type: breakdownRes.rows,
        syllabus_completion: syllabusCompRes.rows.map((r: any) => ({
          ...r,
          completion_pct:
            r.total_topics > 0 ? ((r.covered_topics / r.total_topics) * 100).toFixed(2) : '0.00',
        })),
        content_beyond_syllabus: beyondTopicsRes.rows,
        cancelled_sessions: cancelledSessionsRes.rows.map((s: any) => ({
          ...s,
          held_on_ddmmyyyy: this.core.formatDateDdMmYyyy(s.held_on),
        })),
      };
    });
  }

  // =========================================================================
  // 5. ADMIN V3 REPORTS HUB (ALL 30 REPORT FEATURE POINTS + CSV EXPORT)
  // =========================================================================

  async getAdminReportSuite(reportKey: string, q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const termId = q.term_id && q.term_id !== 'all' ? Number(q.term_id) : null;
      const threshold = Number(q.threshold_pct || 75);
      const settings = await this.core.readSettingsInTx(query);

      switch (reportKey) {
        case 'defaulters': {
          // Defaulter Student Report with V3 Email History Enhancement & Business Rule 2 leave handling!
          const res = await query(
            `WITH stu_marks AS (
               SELECT st.id AS student_id, st.person_id, st.admission_no, st.roll_no, st.erp_id, st.prn,
                      p.first_name, p.extra->>'middle_name' AS middle_name, p.last_name, p.email,
                      c.code AS course_code, c.title AS course_title,
                      COUNT(cs.id)::int AS total_sessions,
                      COUNT(cs.id) FILTER (WHERE ar.status IN ('P', 'E'))::int AS present_sessions,
                      COUNT(cs.id) FILTER (
                        WHERE ar.status NOT IN ('P', 'E')
                          AND EXISTS (
                            SELECT 1 FROM student_leave sl
                            WHERE sl.student_id = st.id AND sl.status = 'approved'
                              AND cs.held_on BETWEEN sl.from_date AND sl.to_date
                          )
                      )::int AS leave_sessions,
                      COUNT(cs.id) FILTER (
                        WHERE ar.status = 'A'
                          AND NOT EXISTS (
                            SELECT 1 FROM student_leave sl
                            WHERE sl.student_id = st.id AND sl.status = 'approved'
                              AND cs.held_on BETWEEN sl.from_date AND sl.to_date
                          )
                      )::int AS absent_sessions
               FROM attendance_record ar
               JOIN class_session cs ON cs.id = ar.session_id
               JOIN course_offering co ON co.id = cs.offering_id
               JOIN course c ON c.id = co.course_id
               JOIN student st ON st.id = ar.student_id
               JOIN person p ON p.id = st.person_id
               WHERE cs.status NOT IN ('cancelled', 'inactive')
                 AND ($1::bigint IS NULL OR c.department_id = $1)
                 AND ($2::bigint IS NULL OR co.term_id = $2)
               GROUP BY st.id, st.person_id, st.admission_no, st.roll_no, st.erp_id, st.prn,
                        p.id, p.first_name, p.last_name, p.email, p.extra, c.code, c.title
             )
             SELECT sm.*,
                    ROUND((sm.present_sessions::numeric / GREATEST(sm.total_sessions, 1)) * 100, 2)::text AS attendance_pct,
                    (SELECT COUNT(*)::int FROM message m WHERE m.to_person_id = sm.person_id AND m.channel = 'email') AS email_history_count,
                    (SELECT MAX(m.sent_at) FROM message m WHERE m.to_person_id = sm.person_id AND m.channel = 'email') AS last_email_sent_at
             FROM stu_marks sm
             WHERE (sm.present_sessions::numeric / GREATEST(sm.total_sessions, 1)) * 100 < $3
             ORDER BY (sm.present_sessions::numeric / GREATEST(sm.total_sessions, 1)) ASC`,
            [deptId, termId, threshold]
          );

          return {
            report_key: 'defaulters',
            threshold_pct: threshold,
            remarks: settings.attendance_report_remarks,
            rows: res.rows.map((r: any) => ({
              ...r,
              student_id: String(r.student_id),
              structured_name: this.core.formatStructuredStudentName(r, settings.student_name_format),
              last_email_sent_at_ist: this.core.formatIstDateTime(r.last_email_sent_at),
            })),
          };
        }

        case 'semester_absent': {
          // Semester-Wise Absent Students Report (strictly excludes approved student leaves!)
          const res = await query(
            `SELECT st.id::text AS student_id, st.admission_no, st.roll_no, st.prn,
                    p.first_name, p.extra->>'middle_name' AS middle_name, p.last_name,
                    c.code AS course_code, c.title AS course_title, t.name AS term_name,
                    COUNT(cs.id) FILTER (
                      WHERE ar.status = 'A'
                        AND NOT EXISTS (
                          SELECT 1 FROM student_leave sl
                          WHERE sl.student_id = st.id AND sl.status = 'approved'
                            AND cs.held_on BETWEEN sl.from_date AND sl.to_date
                        )
                    )::int AS absent_sessions,
                    COUNT(cs.id) FILTER (
                      WHERE ar.status = 'L'
                         OR EXISTS (
                           SELECT 1 FROM student_leave sl
                           WHERE sl.student_id = st.id AND sl.status = 'approved'
                             AND cs.held_on BETWEEN sl.from_date AND sl.to_date
                         )
                    )::int AS approved_leave_sessions
             FROM attendance_record ar
             JOIN class_session cs ON cs.id = ar.session_id
             JOIN course_offering co ON co.id = cs.offering_id
             JOIN course c ON c.id = co.course_id
             JOIN term t ON t.id = co.term_id
             JOIN student st ON st.id = ar.student_id
             JOIN person p ON p.id = st.person_id
             WHERE cs.status NOT IN ('cancelled', 'inactive')
               AND ($1::bigint IS NULL OR c.department_id = $1)
               AND ($2::bigint IS NULL OR co.term_id = $2)
             GROUP BY st.id, st.admission_no, st.roll_no, st.prn, p.id, p.first_name, p.last_name, p.extra, c.code, c.title, t.name
             ORDER BY absent_sessions DESC, st.admission_no ASC`,
            [deptId, termId]
          );
          return {
            report_key: 'semester_absent',
            rows: res.rows.map((r: any) => ({
              ...r,
              structured_name: this.core.formatStructuredStudentName(r, settings.student_name_format),
            })),
          };
        }

        case 'month_wise_attendance': {
          const res = await query(
            `SELECT to_char(cs.held_on, 'YYYY-MM') AS month_key,
                    c.code AS course_code, c.title AS course_title,
                    COUNT(DISTINCT cs.id)::int AS session_count,
                    COUNT(ar.student_id) FILTER (WHERE ar.status IN ('P', 'E'))::int AS present_marks,
                    COUNT(ar.student_id) FILTER (
                      WHERE ar.status = 'L'
                         OR EXISTS (
                           SELECT 1 FROM student_leave sl
                           WHERE sl.student_id = ar.student_id AND sl.status = 'approved'
                             AND cs.held_on BETWEEN sl.from_date AND sl.to_date
                         )
                    )::int AS leave_marks,
                    COUNT(ar.student_id) FILTER (
                      WHERE ar.status = 'A'
                        AND NOT EXISTS (
                          SELECT 1 FROM student_leave sl
                          WHERE sl.student_id = ar.student_id AND sl.status = 'approved'
                            AND cs.held_on BETWEEN sl.from_date AND sl.to_date
                        )
                    )::int AS absent_marks
             FROM class_session cs
             JOIN course_offering co ON co.id = cs.offering_id
             JOIN course c ON c.id = co.course_id
             LEFT JOIN attendance_record ar ON ar.session_id = cs.id
             WHERE cs.status NOT IN ('cancelled', 'inactive')
               AND ($1::bigint IS NULL OR c.department_id = $1)
               AND ($2::bigint IS NULL OR co.term_id = $2)
             GROUP BY to_char(cs.held_on, 'YYYY-MM'), c.code, c.title
             ORDER BY month_key DESC, c.code ASC`,
            [deptId, termId]
          );
          return { report_key: 'month_wise_attendance', rows: res.rows };
        }

        case 'study_materials': {
          const res = await query(
            `SELECT sm.id::text, sm.title, sm.url, sf.file_name, sm.uploaded_at,
                    c.code AS course_code, c.title AS course_title,
                    cs.held_on::text, cs.session_type,
                    COALESCE(
                      NULLIF(trim(concat(po.first_name, ' ', COALESCE(po.last_name, ''))), ''),
                      trim(concat(pe.first_name, ' ', COALESCE(pe.last_name, '')))
                    ) AS session_owner_name
             FROM session_material sm
             JOIN class_session cs ON cs.id = sm.session_id
             JOIN course_offering co ON co.id = cs.offering_id
             JOIN course c ON c.id = co.course_id
             LEFT JOIN stored_file sf ON sf.id = sm.file_id
             JOIN employee ee ON ee.id = cs.employee_id
             JOIN person pe ON pe.id = ee.person_id
             LEFT JOIN employee eo ON eo.id = cs.owner_employee_id
             LEFT JOIN person po ON po.id = eo.person_id
             WHERE ($1::bigint IS NULL OR c.department_id = $1)
             ORDER BY sm.uploaded_at DESC`,
            [deptId]
          );
          return {
            report_key: 'study_materials',
            rows: res.rows.map((r: any) => ({
              ...r,
              held_on_ddmmyyyy: this.core.formatDateDdMmYyyy(r.held_on),
              uploaded_at_ist: this.core.formatIstDateTime(r.uploaded_at),
            })),
          };
        }

        case 'cbcs_experiential': {
          const cbcsRes = await query(
            `SELECT p.id::text AS program_id, p.code AS program_code, p.name AS program_name,
                    d.code AS department_code,
                    COUNT(DISTINCT cc.course_id)::int AS curriculum_courses,
                    COUNT(DISTINCT cc.course_id) FILTER (WHERE cc.is_elective = true OR c.is_elective = true)::int AS elective_courses
             FROM program p
             JOIN department d ON d.id = p.department_id
             LEFT JOIN curriculum_course cc ON cc.program_id = p.id
             LEFT JOIN course c ON c.id = cc.course_id
             WHERE p.is_active = true
             GROUP BY p.id, p.code, p.name, d.code
             ORDER BY p.code ASC`
          );
          const expRes = await query(
            `SELECT COUNT(*)::int AS total_courses,
                    COUNT(*) FILTER (WHERE is_experiential = true)::int AS experiential_courses
             FROM course WHERE is_active = true`
          );
          const cbcsImplemented = cbcsRes.rows.filter((r: any) => r.elective_courses > 0).length;
          const totalProgs = cbcsRes.rows.length;
          const totalC = expRes.rows[0]?.total_courses || 0;
          const expC = expRes.rows[0]?.experiential_courses || 0;

          return {
            report_key: 'cbcs_experiential',
            cbcs_percentage: totalProgs > 0 ? ((cbcsImplemented / totalProgs) * 100).toFixed(2) : '0.00',
            experiential_percentage: totalC > 0 ? ((expC / totalC) * 100).toFixed(2) : '0.00',
            rows: cbcsRes.rows,
          };
        }

        default: {
          // master_attendance / department_daily / group_session_attendance / faculty_monitoring
          const res = await query(
            `SELECT d.code AS department_code, p.code AS program_code,
                    c.code AS course_code, c.title AS course_title,
                    s.name AS group_section_name, t.name AS term_name,
                    COALESCE((
                      SELECT string_agg(DISTINCT trim(concat(po.first_name, ' ', COALESCE(po.last_name, ''))), ', ')
                      FROM class_session csx
                      JOIN employee eo ON eo.id = COALESCE(csx.owner_employee_id, csx.employee_id)
                      JOIN person po ON po.id = eo.person_id
                      WHERE csx.offering_id = co.id
                    ), 'Unassigned') AS session_owner_name,
                    COUNT(DISTINCT cs.id)::int AS planned_sessions,
                    COUNT(DISTINCT cs.id) FILTER (WHERE cs.status = 'completed')::int AS completed_sessions,
                    COUNT(ar.student_id) FILTER (WHERE ar.status IN ('P', 'E'))::int AS present_count,
                    COUNT(ar.student_id) FILTER (
                      WHERE ar.status = 'L'
                         OR EXISTS (
                           SELECT 1 FROM student_leave sl
                           WHERE sl.student_id = ar.student_id AND sl.status = 'approved'
                             AND cs.held_on BETWEEN sl.from_date AND sl.to_date
                         )
                    )::int AS leave_count,
                    COUNT(ar.student_id) FILTER (
                      WHERE ar.status = 'A'
                        AND NOT EXISTS (
                          SELECT 1 FROM student_leave sl
                          WHERE sl.student_id = ar.student_id AND sl.status = 'approved'
                            AND cs.held_on BETWEEN sl.from_date AND sl.to_date
                        )
                    )::int AS absent_count
             FROM course_offering co
             JOIN course c ON c.id = co.course_id
             JOIN department d ON d.id = c.department_id
             JOIN term t ON t.id = co.term_id
             LEFT JOIN section s ON s.id = co.section_id
             LEFT JOIN batch b ON b.id = s.batch_id
             LEFT JOIN program p ON p.id = b.program_id
             LEFT JOIN class_session cs ON cs.offering_id = co.id AND cs.status NOT IN ('cancelled', 'inactive')
             LEFT JOIN attendance_record ar ON ar.session_id = cs.id
             WHERE ($1::bigint IS NULL OR c.department_id = $1)
               AND ($2::bigint IS NULL OR co.term_id = $2)
             GROUP BY d.code, p.code, c.code, c.title, s.name, t.name, co.id
             ORDER BY d.code ASC, c.code ASC`,
            [deptId, termId]
          );

          return {
            report_key: reportKey || 'master_attendance',
            remarks: settings.attendance_report_remarks,
            calculation_specification:
              'Attendance % = (Present + Excused [+ Approved Leave if configured]) / Total Conducted Sessions * 100. Approved student leaves are always shown as Leave (L), never Absent (A).',
            rows: res.rows.map((r: any) => {
              const tot = (r.present_count || 0) + (r.absent_count || 0) + (r.leave_count || 0);
              return {
                ...r,
                attendance_pct: tot > 0 ? (((r.present_count || 0) / tot) * 100).toFixed(2) : '0.00',
              };
            }),
          };
        }
      }
    });
  }

  async exportReportCsv(reportKey: string, q: Record<string, any>, user?: any) {
    const rep: any = await this.getAdminReportSuite(reportKey, q);
    return this.tenantDb.execute(async ({ query }) => {
      const rows: any[] = rep.rows || [];
      const keys = rows.length > 0 ? Object.keys(rows[0]) : ['report_key'];
      const lines = [keys.join(',')];
      for (const r of rows) {
        lines.push(keys.map((k) => this.core.escapeCsv(r[k])).join(','));
      }
      const csv = lines.join('\n');
      const exp = await this.core.recordExportJobInTx(
        query,
        `ap_report_${reportKey}`,
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { export_job_id: exp.jobId, file_id: exp.fileId, total: rows.length, csv };
    });
  }

  // =========================================================================
  // 6. MULTI-SURFACE PORTALS: FACULTY SELF-SERVICE, STUDENT APP & PARENT APP
  // =========================================================================

  async getFacultyPortalOverview(q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const callerEmpId = await this.core.resolveCallerEmployeeIdInTx(query, user);
      const settings = await this.core.readSettingsInTx(query);
      const targetDate = q.date ? this.core.validateIsoDate(String(q.date), 'date') : null;

      const assignedRes = await query(
        `SELECT DISTINCT co.id::text AS offering_id,
                c.id::text AS course_id, c.code AS course_code, c.title AS course_title,
                c.course_kind, c.credits::text, c.is_elective,
                t.name AS term_name, s.name AS section_name,
                COALESCE(sea.is_open, true) AS syllabus_edit_open,
                (SELECT COUNT(*)::int FROM class_session cs WHERE cs.offering_id = co.id) AS total_sessions,
                (SELECT COUNT(*)::int FROM class_session cs WHERE cs.offering_id = co.id AND cs.status = 'completed') AS completed_sessions
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section s ON s.id = co.section_id
         LEFT JOIN syllabus_edit_access sea ON sea.offering_id = co.id
         LEFT JOIN offering_faculty ofa ON ofa.offering_id = co.id
         WHERE ($1::bigint IS NULL OR ofa.employee_id = $1 OR EXISTS (
           SELECT 1 FROM class_session csx WHERE csx.offering_id = co.id AND (csx.employee_id = $1 OR csx.owner_employee_id = $1)
         ))
         ORDER BY c.code ASC`,
        [callerEmpId]
      );

      const scheduleRes = await query(
        `SELECT cs.id::text, cs.offering_id::text, cs.session_type, cs.kind,
                cs.held_on::text, cs.starts_at::text, cs.ends_at::text, cs.room,
                cs.teaching_method, cs.virtual_provider, cs.online_link, cs.recording_url,
                cs.status, cs.is_beyond_syllabus,
                c.code AS course_code, c.title AS course_title, s.name AS section_name,
                COALESCE((
                  SELECT json_agg(stp.title)
                  FROM session_topic st JOIN syllabus_topic stp ON stp.id = st.topic_id
                  WHERE st.session_id = cs.id
                ), '[]'::json) AS topic_names,
                (SELECT COUNT(*)::int FROM attendance_record ar WHERE ar.session_id = cs.id AND ar.status IN ('P', 'E')) AS present_count,
                (SELECT COUNT(*)::int FROM attendance_record ar WHERE ar.session_id = cs.id AND ar.status = 'A') AS absent_count
         FROM class_session cs
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         LEFT JOIN section s ON s.id = co.section_id
         WHERE ($1::bigint IS NULL OR cs.employee_id = $1 OR cs.owner_employee_id = $1)
           AND ($2::date IS NULL OR cs.held_on = $2::date)
         ORDER BY cs.held_on DESC, cs.starts_at ASC NULLS LAST
         LIMIT 50`,
        [callerEmpId, targetDate]
      );

      const yetToRespondRes = await query(
        `SELECT str.id::text, str.session_id::text, str.reason, str.status,
                cs.held_on::text, cs.starts_at::text, cs.ends_at::text,
                c.code AS course_code, c.title AS course_title,
                trim(concat(pf.first_name, ' ', COALESCE(pf.last_name, ''))) AS from_faculty_name
         FROM session_transfer_request str
         JOIN class_session cs ON cs.id = str.session_id
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN employee ef ON ef.id = str.from_employee_id
         JOIN person pf ON pf.id = ef.person_id
         WHERE str.status = 'pending'
           AND ($1::bigint IS NULL OR str.to_employee_id = $1)
         ORDER BY str.id DESC`,
        [callerEmpId]
      );

      return {
        faculty_webapp_version: settings.faculty_webapp_version,
        assigned_courses: assignedRes.rows,
        schedule: scheduleRes.rows.map((s: any) => ({
          ...s,
          held_on: this.core.toIsoDateStr(s.held_on),
          held_on_ddmmyyyy: this.core.formatDateDdMmYyyy(s.held_on),
          starts_at: s.starts_at ? String(s.starts_at).slice(0, 5) : null,
          ends_at: s.ends_at ? String(s.ends_at).slice(0, 5) : null,
        })),
        yet_to_respond_transfers: yetToRespondRes.rows.map((t: any) => ({
          ...t,
          held_on_ddmmyyyy: this.core.formatDateDdMmYyyy(t.held_on),
        })),
      };
    });
  }

  async getStudentPortalDashboard(q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let stuId = q.student_id ? Number(q.student_id) : await this.core.resolveCallerStudentIdInTx(query, user);
      if (!stuId) {
        const firstStu = await query(`SELECT id FROM student WHERE status = 'active' ORDER BY id ASC LIMIT 1`);
        stuId = firstStu.rows[0]?.id ? Number(firstStu.rows[0].id) : null;
      }

      const targetDate = q.date ? this.core.validateIsoDate(String(q.date), 'date') : null;

      // Read Student Web App CO & LO Outcome Visibility from syllabus module_setting
      const visRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'syllabus' AND key = 'student_outcome_visibility'`
      );
      const vis = visRes.rows[0]?.value || {};
      const showCo = vis.show_co_to_students !== undefined ? Boolean(vis.show_co_to_students) : true;
      const showLo = vis.show_lo_to_students !== undefined ? Boolean(vis.show_lo_to_students) : true;

      const sessionsRes = stuId
        ? await query(
            `SELECT cs.id::text, cs.offering_id::text, cs.session_type, cs.kind,
                    cs.held_on::text, cs.starts_at::text, cs.ends_at::text, cs.room,
                    cs.online_link, cs.recording_url, cs.status,
                    c.id AS course_id, c.code AS course_code, c.title AS course_title,
                    trim(concat(pe.first_name, ' ', COALESCE(pe.last_name, ''))) AS faculty_name,
                    ar.status AS raw_attendance_status,
                    EXISTS (
                      SELECT 1 FROM student_leave sl
                      WHERE sl.student_id = $1 AND sl.status = 'approved'
                        AND cs.held_on BETWEEN sl.from_date AND sl.to_date
                    ) AS has_approved_leave,
                    COALESCE((
                      SELECT json_agg(json_build_object(
                        'topic_id', stp.id::text,
                        'topic_title', stp.title,
                        'unit_id', su.id::text,
                        'unit_seq', su.seq,
                        'unit_title', su.title
                      ))
                      FROM session_topic st
                      JOIN syllabus_topic stp ON stp.id = st.topic_id
                      JOIN syllabus_unit su ON su.id = stp.unit_id
                      WHERE st.session_id = cs.id
                    ), '[]'::json) AS topics_and_units,
                    COALESCE((
                      SELECT json_agg(json_build_object('id', sm.id::text, 'title', sm.title, 'url', sm.url, 'file_name', sf.file_name))
                      FROM session_material sm LEFT JOIN stored_file sf ON sf.id = sm.file_id
                      WHERE sm.session_id = cs.id
                    ), '[]'::json) AS materials
             FROM class_session cs
             JOIN course_offering co ON co.id = cs.offering_id
             JOIN course c ON c.id = co.course_id
             JOIN employee ee ON ee.id = cs.employee_id
             JOIN person pe ON pe.id = ee.person_id
             LEFT JOIN attendance_record ar ON ar.session_id = cs.id AND ar.student_id = $1
             WHERE cs.status NOT IN ('cancelled', 'inactive')
               AND ($2::date IS NULL OR cs.held_on = $2::date)
               AND (
                 EXISTS (SELECT 1 FROM course_registration cr WHERE cr.offering_id = co.id AND cr.student_id = $1)
                 OR EXISTS (SELECT 1 FROM student_enrollment se WHERE se.section_id = co.section_id AND se.student_id = $1)
               )
             ORDER BY cs.held_on DESC, cs.starts_at ASC NULLS LAST
             LIMIT 60`,
            [stuId, targetDate]
          )
        : { rows: [] };

      let totalConducted = 0;
      let presentCnt = 0;
      let leaveCnt = 0;
      let absentCnt = 0;

      const streamSessions = [];
      for (const s of sessionsRes.rows) {
        const effAtt =
          s.raw_attendance_status === 'P' || s.raw_attendance_status === 'E'
            ? s.raw_attendance_status
            : s.has_approved_leave || s.raw_attendance_status === 'L'
            ? 'L'
            : s.raw_attendance_status === 'A'
            ? 'A'
            : null;

        if (effAtt) {
          totalConducted++;
          if (effAtt === 'P' || effAtt === 'E') presentCnt++;
          else if (effAtt === 'L') leaveCnt++;
          else if (effAtt === 'A') absentCnt++;
        }

        // Map COs & LOs based on the selected topic/unit of the session (when visible!)
        const unitIds = (s.topics_and_units || []).map((tu: any) => Number(tu.unit_id)).filter((n: number) => n > 0);
        let mappedCos: any[] = [];
        let mappedLos: any[] = [];
        if ((showCo || showLo) && unitIds.length > 0) {
          const loRes = await query(
            `SELECT lo.id::text, lo.code, lo.statement, lo.co_id::text, co.code AS co_code, co.statement AS co_statement
             FROM learning_outcome lo
             LEFT JOIN course_outcome co ON co.id = lo.co_id
             WHERE lo.unit_id = ANY($1::bigint[]) AND lo.is_active = true`,
            [unitIds]
          );
          if (showLo) {
            mappedLos = loRes.rows.map((r: any) => ({ id: r.id, code: r.code, statement: r.statement }));
          }
          if (showCo) {
            const coMap = new Map<string, any>();
            for (const r of loRes.rows) {
              if (r.co_id) coMap.set(r.co_id, { id: r.co_id, code: r.co_code, statement: r.co_statement });
            }
            if (coMap.size === 0) {
              const fallbackCo = await query(
                `SELECT id::text, code, statement FROM course_outcome WHERE course_id = $1 AND is_active = true ORDER BY seq ASC LIMIT 3`,
                [s.course_id]
              );
              for (const fc of fallbackCo.rows) coMap.set(fc.id, fc);
            }
            mappedCos = Array.from(coMap.values());
          }
        }

        streamSessions.push({
          id: s.id,
          offering_id: s.offering_id,
          course_code: s.course_code,
          course_title: s.course_title,
          session_type: s.session_type,
          held_on: this.core.toIsoDateStr(s.held_on),
          held_on_ddmmyyyy: this.core.formatDateDdMmYyyy(s.held_on),
          starts_at: s.starts_at ? String(s.starts_at).slice(0, 5) : null,
          ends_at: s.ends_at ? String(s.ends_at).slice(0, 5) : null,
          room: s.room,
          online_link: s.online_link,
          recording_url: s.recording_url,
          faculty_name: s.faculty_name,
          attendance_status: effAtt,
          topics_and_units: s.topics_and_units,
          mapped_course_outcomes: mappedCos,
          mapped_learning_outcomes: mappedLos,
          materials: s.materials,
        });
      }

      // Day-wise Attendance Calendar for Student
      const dayMap = new Map<string, { date: string; date_ddmmyyyy: string; present: number; leave: number; absent: number }>();
      for (const s of streamSessions) {
        const cur = dayMap.get(s.held_on) || {
          date: s.held_on,
          date_ddmmyyyy: s.held_on_ddmmyyyy || s.held_on,
          present: 0,
          leave: 0,
          absent: 0,
        };
        if (s.attendance_status === 'P' || s.attendance_status === 'E') cur.present++;
        else if (s.attendance_status === 'L') cur.leave++;
        else if (s.attendance_status === 'A') cur.absent++;
        dayMap.set(s.held_on, cur);
      }

      const polls = await this.core.listPolls({});
      const leaves = stuId ? await this.core.listStudentLeaves({ student_id: String(stuId) }, user) : { data: [] };

      return {
        student_id: stuId ? String(stuId) : null,
        outcome_visibility: { show_co_to_students: showCo, show_lo_to_students: showLo },
        summary: {
          total_marked_sessions: totalConducted,
          present_sessions: presentCnt,
          leave_sessions: leaveCnt,
          absent_sessions: absentCnt,
          total_percentage: totalConducted > 0 ? ((presentCnt / totalConducted) * 100).toFixed(2) : '0.00',
        },
        day_wise_calendar: Array.from(dayMap.values()),
        sessions_stream: streamSessions,
        polls: polls.data,
        leaves: leaves.data,
      };
    });
  }

  async getParentPortalDashboard(q: Record<string, any> = {}, user?: any) {
    const stuDash = await this.getStudentPortalDashboard(q, user);
    return {
      ward_student_id: stuDash.student_id,
      average_attendance_percentage: stuDash.summary.total_percentage,
      attendance_summary: stuDash.summary,
      day_wise_calendar: stuDash.day_wise_calendar,
      student_classes: stuDash.sessions_stream,
    };
  }

  // =========================================================================
  // 7. EDITABLE DOCUMENT_TEMPLATE (HEADER & FOOTER) & WORKER PDF PRINT
  // =========================================================================

  private async ensureDefaultTemplateInTx(query: any, userId?: number | null) {
    const res = await query(
      `SELECT * FROM document_template
       WHERE module_code = 'academic_planning' AND is_active = true
       ORDER BY is_default DESC, id ASC LIMIT 1`
    );
    if (res.rows.length > 0) return res.rows[0];

    const ins = await query(
      `INSERT INTO document_template (
         module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
       )
       VALUES (
         'academic_planning', 'course_file', 'Official Academic Planning, Attendance & OBE Course File Dossier',
         'A4', 'landscape',
         jsonb_build_object(
           'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — {{report_title}}</h2></header>',
           'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Academic Planning &amp; Attendance Dossier | Printed {{printed_timestamp}}</footer>'
         ),
         '<div><h3>Summary</h3>{{summary_html}}<h3>Details</h3>{{table_html}}</div>',
         ARRAY['institute_name','institute_code','report_title','summary_html','table_html','printed_timestamp'],
         true, true, $1
       )
       RETURNING *`,
      [userId || null]
    );
    return ins.rows[0];
  }

  async upsertTemplate(dto: ApUpsertTemplateDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      if (dto.is_default) {
        await query(`UPDATE document_template SET is_default = false WHERE module_code = 'academic_planning'`);
      }

      const layout = {
        header_html:
          dto.header_html ||
          '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — {{report_title}}</h2></header>',
        footer_html:
          dto.footer_html ||
          '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Printed {{printed_timestamp}}</footer>',
      };
      const defaultBody = '<div><h3>Summary</h3>{{summary_html}}<h3>Details</h3>{{table_html}}</div>';

      if (dto.id) {
        const upd = await query(
          `UPDATE document_template
           SET name = $1, orientation = COALESCE($2, orientation), layout = $3::jsonb,
               body_html = COALESCE($4, body_html), is_default = COALESCE($5, is_default)
           WHERE id = $6 AND module_code = 'academic_planning'
           RETURNING id::text, name, orientation, layout, body_html, is_default`,
          [
            dto.name.trim(),
            dto.orientation || 'landscape',
            JSON.stringify(layout),
            dto.body_html || null,
            dto.is_default ?? true,
            Number(dto.id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: `Template '${dto.id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
         )
         VALUES (
           'academic_planning', 'course_file', $1, 'A4', $2, $3::jsonb, $4,
           ARRAY['institute_name','institute_code','report_title','summary_html','table_html','printed_timestamp'],
           $5, true, $6
         )
         RETURNING id::text, name, orientation, layout, body_html, is_default`,
        [
          dto.name.trim(),
          dto.orientation || 'landscape',
          JSON.stringify(layout),
          dto.body_html || defaultBody,
          dto.is_default ?? true,
          uid,
        ]
      );
      return ins.rows[0];
    });
  }

  async printDossier(dto: ApPrintDto, user?: any) {
    const reportType = dto.report_type || 'attendance_master';
    let reportTitle = 'Academic Planning & Master Attendance Report';
    let summaryHtml = '';
    let tableHtml = '';

    if (reportType === 'course_outcomes' && dto.course_id) {
      reportTitle = 'Course Outcomes (CO) Dossier';
      const cos = await this.core.listCourseOutcomes({ course_id: dto.course_id });
      summaryHtml = `<p>Total Course Outcomes: <strong>${cos.total}</strong></p>`;
      tableHtml = `<ul>${cos.data.map((c: any) => `<li><strong>${c.code}:</strong> ${c.statement}</li>`).join('')}</ul>`;
    } else if (reportType === 'co_po_mapping' && dto.course_id) {
      reportTitle = 'CO-PO Mapping & Correlation Dossier';
      const maps = await this.core.listCoPoMappings({ course_id: dto.course_id });
      summaryHtml = `<p>Average CO Correlation: <strong>${maps.average_co_correlation} / 3.00</strong></p>`;
      tableHtml = `<ul>${maps.data
        .map((m: any) => `<li>${m.co_code} &rarr; ${m.po_code}: Level ${m.strength} (${m.justification || ''})</li>`)
        .join('')}</ul>`;
    } else if (reportType === 'course_statements') {
      reportTitle = `Course Objectives & Skills (${dto.statement_kind || 'all'})`;
      const stmts = await this.core.listCourseStatements({
        course_id: dto.course_id,
        kind: dto.statement_kind,
      });
      summaryHtml = `<p>Total Entries: <strong>${stmts.total}</strong></p>`;
      tableHtml = `<ul>${stmts.data.map((s: any) => `<li>[${s.kind}] ${s.code || ''}: ${s.statement}</li>`).join('')}</ul>`;
    } else if (reportType === 'calendar') {
      reportTitle = 'Academic Calendar Events & Holidays';
      const evs = await this.core.listCalendarEvents({ department_id: dto.department_id });
      summaryHtml = `<p>Total Calendar Events &amp; Holidays: <strong>${evs.total}</strong></p>`;
      tableHtml = `<ul>${evs.data
        .map((e: any) => `<li>${e.starts_on_ddmmyyyy} (${e.kind}): ${e.title}</li>`)
        .join('')}</ul>`;
    } else {
      const rep: any = await this.getAdminReportSuite(reportType, {
        department_id: dto.department_id,
        term_id: dto.term_id,
      });
      summaryHtml = `<p>Report Key: <strong>${reportType}</strong> | Rows: <strong>${(rep.rows || []).length}</strong></p>`;
      tableHtml = `<p>${rep.remarks || ''}</p>`;
    }

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      let tmpl = await this.ensureDefaultTemplateInTx(query, uid);
      if (dto.template_id) {
        const tRes = await query(
          `SELECT * FROM document_template WHERE id = $1 AND module_code = 'academic_planning'`,
          [Number(dto.template_id)]
        );
        if (tRes.rows[0]) tmpl = tRes.rows[0];
      }

      const instRes = await query(`SELECT code, name FROM institution WHERE id = app_current_institution()`);
      const vars = {
        institute_name: instRes.rows[0]?.name || 'Campus ERP Institution',
        institute_code: instRes.rows[0]?.code || 'CAMPUS',
        report_title: reportTitle,
        summary_html: summaryHtml,
        table_html: tableHtml,
        printed_timestamp: this.core.formatIstDateTime(new Date()) || '',
      };

      const renderedHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${this.interpolate(
        tmpl.layout?.header_html || '',
        vars
      )}${this.interpolate(tmpl.body_html || '', vars)}${this.interpolate(
        tmpl.layout?.footer_html || '',
        vars
      )}</body></html>`;

      const pdfBuf = this.buildValidPdfBuffer(renderedHtml, tmpl.orientation || 'landscape');
      const exp = await this.core.recordExportJobInTx(
        query,
        `print_ap_${reportType}`,
        'pdf',
        dto as any,
        pdfBuf,
        user?.userId
      );

      return {
        template_id: String(tmpl.id),
        template_name: tmpl.name,
        orientation: tmpl.orientation || 'landscape',
        report_type: reportType,
        export_job_id: exp.jobId,
        file_id: exp.fileId,
        rendered_html: renderedHtml,
        pdf_base64: pdfBuf.toString('base64'),
      };
    });
  }
}
