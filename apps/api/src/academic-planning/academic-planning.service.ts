import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  AP_CALENDAR_KINDS,
  AP_NOTIFICATION_TRIGGERS,
  AP_SESSION_KINDS,
  AP_SESSION_TYPES,
  AP_STATEMENT_KINDS,
  ApAssignOfferingFacultyDto,
  ApBiometricSyncDto,
  ApBulkIdsDto,
  ApBulkToggleEditAccessDto,
  ApBulkUpdateAttendanceDto,
  ApCopyCourseDataDto,
  ApCreatePollDto,
  ApCreateSessionDto,
  ApCreateTransferDto,
  ApDispatchNotificationsDto,
  ApImportCsvDto,
  ApLinkVirtualClassroomDto,
  ApMarkAttendanceDto,
  ApPublishCoPoDto,
  ApUpdateCourseCodeCreditsDto,
  ApUpdateSessionDto,
  ApUpdateSettingsDto,
  ApUpsertBiometricDeviceDto,
  ApUpsertBiometricMapDto,
  ApUpsertCalendarEventDto,
  ApUpsertCoPoMapDto,
  ApUpsertCourseDto,
  ApUpsertCourseOutcomeDto,
  ApUpsertCourseStatementDto,
  ApUpsertLearningOutcomeDto,
  ApUpsertLookupDto,
  ApUpsertNotificationRuleDto,
  ApUpsertOfferingBatchDto,
  ApUpsertRuleDto,
  ApUpsertStudentLeaveDto,
  ApUpsertSyllabusTopicDto,
  ApUpsertSyllabusUnitDto,
  ApUpsertTemplateDto,
  ApVotePollDto,
} from './dto/academic-planning.dto.js';

@Injectable()
export class AcademicPlanningService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // SHARED UTILITIES: FORMATTING, STRUCTURED NAMES, CSV, WORKFLOWS & RULES
  // =========================================================================

  isCollegeAdminUser(user?: any): boolean {
    if (!user) return false;
    if (user.isPlatformOperator) return true;
    const roles: string[] = Array.isArray(user.roles) ? user.roles : [];
    return roles.some((r) => ['College admin', 'college_admin', 'superadmin', 'Admin'].includes(r));
  }

  formatDateDdMmYyyy(val: unknown): string | null {
    if (!val) return null;
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) {
      const [y, m, d] = val.slice(0, 10).split('-');
      return `${d}/${m}/${y}`;
    }
    const dt = val instanceof Date ? val : new Date(String(val));
    if (Number.isNaN(dt.getTime())) return null;
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(dt);
  }

  toIsoDateStr(val: unknown): string {
    if (!val) return '';
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) {
      return val.slice(0, 10);
    }
    const dt = val instanceof Date ? val : new Date(String(val));
    if (Number.isNaN(dt.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dt);
  }

  formatIstDateTime(val: unknown): string | null {
    if (!val) return null;
    const dt = val instanceof Date ? val : new Date(String(val));
    if (Number.isNaN(dt.getTime())) return null;
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(dt);
  }

  validateIsoDate(raw: string, label = 'Date'): string {
    const trimmed = String(raw || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      throw new HttpException(
        { title: `Invalid ${label}`, code: 'INVALID_DATE_FORMAT', message: `${label} '${trimmed}' must be YYYY-MM-DD.` },
        HttpStatus.BAD_REQUEST
      );
    }
    const dt = new Date(`${trimmed}T00:00:00Z`);
    if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== trimmed) {
      throw new HttpException(
        { title: `Invalid ${label}`, code: 'INVALID_DATE_FORMAT', message: `${label} '${trimmed}' is not a valid date.` },
        HttpStatus.BAD_REQUEST
      );
    }
    return trimmed;
  }

  normalizeTime(raw?: string | null, label = 'Time'): string | null {
    if (raw === undefined || raw === null || String(raw).trim() === '') return null;
    const trimmed = String(raw).trim();
    const m = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(trimmed);
    if (!m) {
      throw new HttpException(
        { title: `Invalid ${label}`, code: 'INVALID_TIME_FORMAT', message: `${label} '${trimmed}' must be HH:MM.` },
        HttpStatus.BAD_REQUEST
      );
    }
    return `${m[1]}:${m[2]}:${m[3] || '00'}`;
  }

  formatStructuredStudentName(
    row: { first_name?: string | null; middle_name?: string | null; last_name?: string | null; roll_no?: string | null },
    format = 'last_first_middle'
  ): string {
    const first = (row.first_name || '').trim();
    const middle = (row.middle_name || '').trim();
    const last = (row.last_name || '').trim();
    if (format === 'first_last') {
      return [first, middle, last].filter(Boolean).join(' ');
    }
    if (format === 'roll_first_last') {
      const base = [first, last].filter(Boolean).join(' ');
      return row.roll_no ? `${row.roll_no} — ${base}` : base;
    }
    // Structured V3 default: LASTNAME Firstname Middlename
    return [last ? last.toUpperCase() : '', first, middle].filter(Boolean).join(' ');
  }

  escapeCsv(val: unknown): string {
    const s = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  parseCsvWithHeaders(csvRaw: string): { headers: string[]; rows: Array<Record<string, string>> } {
    const lines = (csvRaw || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) return { headers: [], rows: [] };

    const parseLine = (line: string): string[] => {
      const out: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          out.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      out.push(cur.trim());
      return out;
    };

    const headers = parseLine(lines[0]).map((h) => h.toLowerCase().trim());
    const rows: Array<Record<string, string>> = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseLine(lines[i]);
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = cols[idx] ?? '';
      });
      rows.push(obj);
    }
    return { headers, rows };
  }

  parsePagination(q: Record<string, any>) {
    const page = Math.max(1, Number(q.page) || 1);
    const limit = Math.min(250, Math.max(1, Number(q.limit) || 50));
    const offset = (page - 1) * limit;
    return { page, limit, offset };
  }

  async recordExportJobInTx(
    query: any,
    reportCode: string,
    format: 'csv' | 'pdf',
    filters: Record<string, any>,
    payloadBytes: Buffer,
    userId?: string | number
  ) {
    const ext = format === 'pdf' ? 'pdf' : 'csv';
    const mime = format === 'pdf' ? 'application/pdf' : 'text/csv';
    const fileName = `${reportCode}_${Date.now()}.${ext}`;
    const storageKey = `exports/academic_planning/${fileName}`;
    const uid = userId ? Number(userId) : null;

    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [storageKey, fileName, mime, payloadBytes.byteLength, uid]
    );
    const fileId = String(fileRes.rows[0].id);

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('academic_planning', $1, $2, $3::jsonb, 'done', $4, $5) RETURNING id`,
      [reportCode, format, JSON.stringify(filters || {}), Number(fileId), uid]
    );
    return { jobId: String(jobRes.rows[0].id), fileId, fileName };
  }

  async resolveCallerEmployeeIdInTx(query: any, user?: any): Promise<number | null> {
    if (!user?.userId) return null;
    const res = await query(
      `SELECT e.id FROM employee e JOIN app_user u ON u.person_id = e.person_id WHERE u.id = $1 ORDER BY e.id ASC LIMIT 1`,
      [Number(user.userId)]
    );
    return res.rows[0]?.id ? Number(res.rows[0].id) : null;
  }

  async resolveCallerStudentIdInTx(query: any, user?: any): Promise<number | null> {
    if (!user?.userId) return null;
    // Direct student login
    const stuRes = await query(
      `SELECT s.id FROM student s JOIN app_user u ON u.person_id = s.person_id WHERE u.id = $1 ORDER BY s.id ASC LIMIT 1`,
      [Number(user.userId)]
    );
    if (stuRes.rows[0]?.id) return Number(stuRes.rows[0].id);

    // Parent login signed in for a child (guardian)
    const parRes = await query(
      `SELECT g.student_id
       FROM guardian g
       JOIN app_user u ON u.person_id = g.person_id
       WHERE u.id = $1
       ORDER BY g.id ASC
       LIMIT 1`,
      [Number(user.userId)]
    );
    return parRes.rows[0]?.student_id ? Number(parRes.rows[0].student_id) : null;
  }

  async readSettingsInTx(query: any) {
    const res = await query(
      `SELECT value FROM module_setting WHERE module_code = 'academic_planning' AND key = 'general_settings'`
    );
    const v = res.rows[0]?.value || {};
    return {
      faculty_webapp_version: v.faculty_webapp_version || 'v2_and_v3',
      syllabus_selection_mode: v.syllabus_selection_mode || 'manual',
      student_name_format: v.student_name_format || 'last_first_middle',
      attendance_report_remarks:
        v.attendance_report_remarks ||
        'Approved student leaves are recorded as Leave (L) and never treated as Absent (A). Minimum 75% attendance required.',
      count_approved_leave_as_attended: Boolean(v.count_approved_leave_as_attended ?? false),
      allow_faculty_calendar_overlap: Boolean(v.allow_faculty_calendar_overlap ?? true),
      biometric_session_config: {
        enabled: Boolean(v.biometric_session_config?.enabled ?? true),
        early_grace_minutes: Number(v.biometric_session_config?.early_grace_minutes ?? 15),
        late_grace_minutes: Number(v.biometric_session_config?.late_grace_minutes ?? 20),
      },
      sms_schedule_config: {
        enabled: Boolean(v.sms_schedule_config?.enabled ?? false),
        cron: v.sms_schedule_config?.cron || '0 18 * * 6',
        send_to_parent: Boolean(v.sms_schedule_config?.send_to_parent ?? true),
        send_to_student: Boolean(v.sms_schedule_config?.send_to_student ?? true),
      },
    };
  }

  async resolveEffectiveRulesInTx(query: any, programId?: number | null) {
    const rowsRes = await query(
      `SELECT program_id, rule_code, is_enabled, value
       FROM academic_rule
       WHERE program_id IS NULL OR ($1::bigint IS NOT NULL AND program_id = $1)
       ORDER BY CASE WHEN program_id IS NULL THEN 0 ELSE 1 END ASC, id ASC`,
      [programId || null]
    );
    const map: Record<string, { is_enabled: boolean; value: any; scope: string }> = {};
    for (const r of rowsRes.rows) {
      map[r.rule_code] = {
        is_enabled: Boolean(r.is_enabled),
        value: r.value ?? null,
        scope: r.program_id ? 'program' : 'institution',
      };
    }
    return map;
  }

  async getOfferingContextInTx(query: any, offeringId: number | string) {
    const res = await query(
      `SELECT co.id, co.course_id, co.term_id, co.section_id, co.status,
              c.code AS course_code, c.title AS course_title, c.course_kind, c.credits::text,
              c.department_id, c.is_elective, c.is_experiential,
              t.name AS term_name, t.starts_on::text AS term_starts_on, t.ends_on::text AS term_ends_on,
              t.academic_year_id,
              s.name AS section_name,
              COALESCE(b.program_id, (
                SELECT cc.program_id FROM curriculum_course cc WHERE cc.course_id = c.id ORDER BY cc.program_id ASC LIMIT 1
              )) AS program_id,
              (SELECT ofa.employee_id FROM offering_faculty ofa
               WHERE ofa.offering_id = co.id
               ORDER BY CASE WHEN ofa.role = 'primary' THEN 0 ELSE 1 END, ofa.from_date DESC LIMIT 1) AS primary_employee_id
       FROM course_offering co
       JOIN course c ON c.id = co.course_id
       JOIN term t ON t.id = co.term_id
       LEFT JOIN section s ON s.id = co.section_id
       LEFT JOIN batch b ON b.id = s.batch_id
       WHERE co.id = $1`,
      [Number(offeringId)]
    );
    if (res.rows.length === 0) {
      throw new HttpException(
        { title: 'Course Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${offeringId}' not found.` },
        HttpStatus.NOT_FOUND
      );
    }
    return res.rows[0];
  }

  /**
   * Business Rule 1:
   * Attendance can be edited only inside the window set in academic_rule.
   */
  async assertAttendanceEditWindowInTx(query: any, sessionRow: any, programId?: number | null) {
    const rules = await this.resolveEffectiveRulesInTx(query, programId || null);
    const heldIso = this.toIsoDateStr(sessionRow.held_on);

    // 1. Check attendance_edit_window_hours
    const hourRule = rules.attendance_edit_window_hours;
    if (hourRule?.is_enabled) {
      const rawVal = hourRule.value;
      const windowHours =
        typeof rawVal === 'number'
          ? rawVal
          : rawVal && typeof rawVal === 'object' && (rawVal.hours !== undefined || rawVal.window_hours !== undefined)
          ? Number(rawVal.hours ?? rawVal.window_hours)
          : 48;

      let refMs: number;
      if (sessionRow.completed_at) {
        refMs = new Date(sessionRow.completed_at).getTime();
      } else {
        const endOrStart = sessionRow.ends_at
          ? String(sessionRow.ends_at).slice(0, 8)
          : sessionRow.starts_at
          ? String(sessionRow.starts_at).slice(0, 8)
          : '17:00:00';
        const paddedTime = endOrStart.length === 5 ? `${endOrStart}:00` : endOrStart;
        refMs = new Date(`${heldIso}T${paddedTime}+05:30`).getTime();
      }

      const deadlineMs = refMs + windowHours * 3600 * 1000;
      if (Date.now() > deadlineMs) {
        throw new HttpException(
          {
            title: 'Attendance Edit Window Expired',
            code: 'ATTENDANCE_EDIT_WINDOW_EXPIRED',
            message: `Attendance can only be edited within ${windowHours} hour(s) of the session as configured in academic_rule (attendance_edit_window_hours).`,
          },
          HttpStatus.FORBIDDEN
        );
      }
    }

    // 2. Check backdated_attendance_days
    const dayRule = rules.backdated_attendance_days;
    if (dayRule?.is_enabled) {
      const rawVal = dayRule.value;
      const maxDays =
        typeof rawVal === 'number'
          ? rawVal
          : rawVal && typeof rawVal === 'object' && rawVal.days !== undefined
          ? Number(rawVal.days)
          : 7;

      const todayIso = this.toIsoDateStr(new Date());
      const diffMs =
        new Date(`${todayIso}T00:00:00Z`).getTime() - new Date(`${heldIso}T00:00:00Z`).getTime();
      const elapsedDays = Math.floor(diffMs / 86400000);
      if (elapsedDays > maxDays) {
        throw new HttpException(
          {
            title: 'Backdated Attendance Window Expired',
            code: 'ATTENDANCE_EDIT_WINDOW_EXPIRED',
            message: `Backdated attendance cannot be edited beyond ${maxDays} day(s) after the session date (${this.formatDateDdMmYyyy(
              heldIso
            )}).`,
          },
          HttpStatus.FORBIDDEN
        );
      }
    }
  }

  private async ensureWorkflowAndStartInTx(query: any, entity: string, entityId: number) {
    let defRes = await query(`SELECT id FROM workflow_definition WHERE entity = $1 ORDER BY id ASC LIMIT 1`, [entity]);
    let defId: number;
    if (defRes.rows.length === 0) {
      const ins = await query(
        `INSERT INTO workflow_definition (entity, name, steps)
         VALUES ($1, $2, '[{"seq":1,"role_code":"college_admin"}]'::jsonb) RETURNING id`,
        [entity, `Academic Planning ${entity} Workflow`]
      );
      defId = Number(ins.rows[0].id);
    } else {
      defId = Number(defRes.rows[0].id);
    }
    const wi = await query(
      `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
       VALUES ($1, $2, 1, 'pending') RETURNING id`,
      [defId, entityId]
    );
    return Number(wi.rows[0].id);
  }

  private async completeWorkflowInTx(
    query: any,
    entity: string,
    entityId: number,
    actorId: number | null,
    decision: 'approved' | 'rejected',
    remark?: string
  ) {
    const wiRes = await query(
      `SELECT wi.id, wi.current_step
       FROM workflow_instance wi
       JOIN workflow_definition wd ON wd.id = wi.definition_id
       WHERE wd.entity = $1 AND wi.entity_id = $2
       ORDER BY wi.id DESC LIMIT 1`,
      [entity, entityId]
    );
    let instId: number;
    if (wiRes.rows.length > 0) {
      instId = Number(wiRes.rows[0].id);
      await query(`UPDATE workflow_instance SET status = $1 WHERE id = $2`, [decision, instId]);
    } else {
      instId = await this.ensureWorkflowAndStartInTx(query, entity, entityId);
      await query(`UPDATE workflow_instance SET status = $1 WHERE id = $2`, [decision, instId]);
    }
    if (actorId) {
      await query(
        `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
         VALUES ($1, 1, $2, $3, $4)`,
        [instId, actorId, decision, remark || null]
      );
    }
  }

  // =========================================================================
  // 1. COURSE LIST, MANAGE COURSES, FACULTY, BATCHES & COURSE DASHBOARD
  // =========================================================================

  async listCoursesAndOfferings(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const termId = q.term_id && q.term_id !== 'all' ? Number(q.term_id) : null;
      const activeFilter =
        q.is_active === 'true' ? true : q.is_active === 'false' ? false : null;
      const search = q.search ? `%${String(q.search).trim()}%` : null;

      const whereSql = `
        WHERE ($1::bigint IS NULL OR c.department_id = $1)
          AND ($2::bigint IS NULL OR co.term_id = $2)
          AND ($3::boolean IS NULL OR c.is_active = $3)
          AND ($4::text IS NULL OR c.code ILIKE $4 OR c.title ILIKE $4 OR d.code ILIKE $4)
      `;
      const params = [deptId, termId, activeFilter, search];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT co.id::text AS offering_id,
                c.id::text AS course_id, c.code AS course_code, c.title AS course_title,
                c.course_type, c.course_kind, c.credits::text AS credits,
                c.is_elective, c.is_experiential, c.is_active,
                d.id::text AS department_id, d.code AS department_code, d.name AS department_name,
                t.id::text AS term_id, t.name AS term_name, ay.label AS academic_year_label,
                s.id::text AS section_id, s.name AS section_name,
                co.status AS offering_status,
                COALESCE(sea.is_open, true) AS syllabus_edit_open,
                (SELECT COUNT(*)::int FROM course_registration cr WHERE cr.offering_id = co.id) AS registered_students,
                (SELECT COUNT(*)::int FROM class_session cs WHERE cs.offering_id = co.id) AS total_sessions,
                (SELECT COUNT(*)::int FROM class_session cs WHERE cs.offering_id = co.id AND cs.status = 'completed') AS completed_sessions,
                COALESCE((
                  SELECT string_agg(DISTINCT trim(concat(pe.first_name, ' ', COALESCE(pe.last_name, ''))), ', ')
                  FROM class_session cs
                  JOIN employee eo ON eo.id = COALESCE(cs.owner_employee_id, cs.employee_id)
                  JOIN person pe ON pe.id = eo.person_id
                  WHERE cs.offering_id = co.id
                ), (
                  SELECT string_agg(DISTINCT trim(concat(pe.first_name, ' ', COALESCE(pe.last_name, ''))), ', ')
                  FROM offering_faculty ofa
                  JOIN employee em ON em.id = ofa.employee_id
                  JOIN person pe ON pe.id = em.person_id
                  WHERE ofa.offering_id = co.id
                ), 'Unassigned') AS session_owner_names,
                COALESCE((
                  SELECT json_agg(json_build_object(
                    'employee_id', ofa.employee_id::text,
                    'role', ofa.role,
                    'employee_code', em.employee_code,
                    'faculty_name', trim(concat(pe.first_name, ' ', COALESCE(pe.last_name, '')))
                  ))
                  FROM offering_faculty ofa
                  JOIN employee em ON em.id = ofa.employee_id
                  JOIN person pe ON pe.id = em.person_id
                  WHERE ofa.offering_id = co.id
                ), '[]'::json) AS faculty,
                COALESCE((
                  SELECT json_agg(json_build_object(
                    'id', ob.id::text,
                    'name', ob.name,
                    'employee_id', ob.employee_id::text,
                    'member_count', (SELECT COUNT(*)::int FROM offering_batch_member obm WHERE obm.batch_id = ob.id)
                  ))
                  FROM offering_batch ob
                  WHERE ob.offering_id = co.id
                ), '[]'::json) AS batches
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section s ON s.id = co.section_id
         LEFT JOIN syllabus_edit_access sea ON sea.offering_id = co.id
         ${whereSql}
         ORDER BY c.code ASC, co.id DESC
         LIMIT $5 OFFSET $6`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows,
        total: countRes.rows[0]?.total || 0,
        page,
        limit,
      };
    });
  }

  async createCourseAndOffering(dto: ApUpsertCourseDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const creditsNum = dto.credits !== undefined && dto.credits !== '' ? Number(dto.credits) : 3.0;
      if (Number.isNaN(creditsNum) || creditsNum < 0 || creditsNum > 30) {
        throw new HttpException(
          { title: 'Invalid Course Credits', code: 'INVALID_CREDITS', message: 'Credits must be a decimal between 0 and 30 (e.g. 1.5).' },
          HttpStatus.BAD_REQUEST
        );
      }

      const cRes = await query(
        `INSERT INTO course (
           department_id, code, title, course_type, credits, course_kind,
           custom_type_id, is_elective, is_experiential, is_active
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (department_id, code)
         DO UPDATE SET title = EXCLUDED.title, credits = EXCLUDED.credits,
                       course_kind = EXCLUDED.course_kind, is_elective = EXCLUDED.is_elective,
                       is_experiential = EXCLUDED.is_experiential, is_active = EXCLUDED.is_active
         RETURNING id::text, code, title, credits::text, course_kind, is_elective, is_experiential, is_active`,
        [
          Number(dto.department_id),
          dto.code.trim(),
          dto.title.trim(),
          dto.course_type || (dto.course_kind === 'practical' ? 'practical' : dto.is_elective ? 'elective' : 'theory'),
          creditsNum.toFixed(1),
          dto.course_kind || 'theory',
          dto.custom_type_id ? Number(dto.custom_type_id) : null,
          Boolean(dto.is_elective),
          Boolean(dto.is_experiential),
          dto.is_active ?? true,
        ]
      );

      let offeringId: string | null = null;
      const targetTermId = dto.term_id
        ? Number(dto.term_id)
        : (await query(`SELECT id FROM term ORDER BY id DESC LIMIT 1`)).rows[0]?.id;

      if (targetTermId) {
        const offIns = await query(
          `INSERT INTO course_offering (course_id, term_id, section_id, status)
           VALUES ($1, $2, $3, 'running')
           RETURNING id::text`,
          [Number(cRes.rows[0].id), targetTermId, dto.section_id ? Number(dto.section_id) : null]
        );
        offeringId = offIns.rows[0].id;
      }

      return { ...cRes.rows[0], offering_id: offeringId };
    });
  }

  async updateCourseCodeAndCredits(courseId: string, dto: ApUpdateCourseCodeCreditsDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const creditsVal =
        dto.credits !== undefined && dto.credits !== null && String(dto.credits) !== ''
          ? Number(dto.credits).toFixed(1)
          : null;

      const upd = await query(
        `UPDATE course
         SET code = COALESCE($1, code),
             title = COALESCE($2, title),
             credits = COALESCE($3::numeric, credits),
             is_experiential = COALESCE($4, is_experiential),
             is_active = COALESCE($5, is_active)
         WHERE id = $6
         RETURNING id::text, code, title, credits::text, course_kind, is_elective, is_experiential, is_active`,
        [
          dto.code?.trim() || null,
          dto.title?.trim() || null,
          creditsVal,
          dto.is_experiential ?? null,
          dto.is_active ?? null,
          Number(courseId),
        ]
      );
      if (upd.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Not Found', code: 'COURSE_NOT_FOUND', message: `Course '${courseId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return upd.rows[0];
    });
  }

  async assignOfferingFaculty(dto: ApAssignOfferingFacultyDto) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.getOfferingContextInTx(query, dto.offering_id);
      const fromDate = dto.from_date
        ? this.validateIsoDate(dto.from_date, 'from_date')
        : new Date().toISOString().slice(0, 10);

      await query(
        `INSERT INTO offering_faculty (offering_id, employee_id, role, from_date, to_date)
         VALUES ($1, $2, $3, $4::date, $5::date)
         ON CONFLICT (offering_id, employee_id, role)
         DO UPDATE SET from_date = EXCLUDED.from_date, to_date = EXCLUDED.to_date`,
        [
          Number(dto.offering_id),
          Number(dto.employee_id),
          dto.role || 'primary',
          fromDate,
          dto.to_date || null,
        ]
      );
      return {
        offering_id: String(dto.offering_id),
        employee_id: String(dto.employee_id),
        role: dto.role || 'primary',
        from_date: fromDate,
      };
    });
  }

  async removeOfferingFaculty(offeringId: string, employeeId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(
        `DELETE FROM offering_faculty WHERE offering_id = $1 AND employee_id = $2 RETURNING offering_id::text`,
        [Number(offeringId), Number(employeeId)]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Faculty Assignment Not Found', code: 'FACULTY_ASSIGNMENT_NOT_FOUND', message: 'Assignment not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, offering_id: offeringId, employee_id: employeeId };
    });
  }

  async createOrUpdateOfferingBatch(dto: ApUpsertOfferingBatchDto, batchId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.getOfferingContextInTx(query, dto.offering_id);
      let targetBatchId: number;
      if (batchId) {
        const upd = await query(
          `UPDATE offering_batch
           SET name = $1, employee_id = $2
           WHERE id = $3
           RETURNING id`,
          [dto.name.trim(), dto.employee_id ? Number(dto.employee_id) : null, Number(batchId)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Batch Not Found', code: 'BATCH_NOT_FOUND', message: `Batch '${batchId}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        targetBatchId = Number(upd.rows[0].id);
      } else {
        const ins = await query(
          `INSERT INTO offering_batch (offering_id, name, employee_id)
           VALUES ($1, $2, $3) RETURNING id`,
          [Number(dto.offering_id), dto.name.trim(), dto.employee_id ? Number(dto.employee_id) : null]
        );
        targetBatchId = Number(ins.rows[0].id);
      }

      if (Array.isArray(dto.student_ids)) {
        for (const sid of dto.student_ids) {
          await query(
            `INSERT INTO offering_batch_member (batch_id, student_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [targetBatchId, Number(sid)]
          );
          await query(
            `INSERT INTO course_registration (student_id, offering_id, attempt_type)
             VALUES ($1, $2, 'regular') ON CONFLICT (student_id, offering_id) DO NOTHING`,
            [Number(sid), Number(dto.offering_id)]
          );
        }
      }

      return { id: String(targetBatchId), offering_id: String(dto.offering_id), name: dto.name.trim() };
    });
  }

  async removeStudentFromBatchOrOffering(offeringId: string, studentId: string, batchId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      if (batchId) {
        await query(`DELETE FROM offering_batch_member WHERE batch_id = $1 AND student_id = $2`, [
          Number(batchId),
          Number(studentId),
        ]);
      } else {
        await query(`DELETE FROM course_registration WHERE offering_id = $1 AND student_id = $2`, [
          Number(offeringId),
          Number(studentId),
        ]);
      }
      return { removed: true, offering_id: offeringId, student_id: studentId };
    });
  }

  async getCourseDashboard(offeringId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const off = await this.getOfferingContextInTx(query, offeringId);
      const settings = await this.readSettingsInTx(query);

      const unitsRes = await query(
        `SELECT su.id::text, su.course_id::text, su.seq, su.title, su.planned_hours::text,
                su.syllabus_type_id::text, lv.label AS syllabus_type_label,
                su.is_active, su.linked_from_unit_id::text
         FROM syllabus_unit su
         LEFT JOIN lookup_value lv ON lv.id = su.syllabus_type_id
         WHERE su.course_id = $1
         ORDER BY su.seq ASC, su.id ASC`,
        [off.course_id]
      );

      const topicsRes = await query(
        `SELECT stp.id::text, stp.unit_id::text, stp.parent_topic_id::text, stp.seq, stp.title,
                stp.instructor_employee_id::text, stp.planned_hours::text, stp.is_covered,
                stp.is_active, stp.teaching_method, stp.book_reference, stp.is_beyond_syllabus,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS instructor_name,
                (SELECT COUNT(*)::int FROM session_topic st
                 JOIN class_session cs ON cs.id = st.session_id
                 WHERE st.topic_id = stp.id AND cs.offering_id = $2) AS linked_sessions_count
         FROM syllabus_topic stp
         JOIN syllabus_unit su ON su.id = stp.unit_id
         LEFT JOIN employee e ON e.id = stp.instructor_employee_id
         LEFT JOIN person p ON p.id = e.person_id
         WHERE su.course_id = $1
         ORDER BY su.seq ASC, stp.parent_topic_id NULLS FIRST, stp.seq ASC, stp.id ASC`,
        [off.course_id, off.id]
      );

      const cosRes = await query(
        `SELECT id::text, course_id::text, code, statement, bloom_level, target_pct::text,
                seq, is_active, outcome_type
         FROM course_outcome
         WHERE course_id = $1
         ORDER BY seq ASC, code ASC`,
        [off.course_id]
      );

      const posRes = off.program_id
        ? await query(
            `SELECT id::text, code, kind, statement FROM program_outcome WHERE program_id = $1 ORDER BY code ASC`,
            [off.program_id]
          )
        : { rows: [] };

      const coPoRes = await query(
        `SELECT m.co_id::text, co.code AS co_code, m.po_id::text, po.code AS po_code, po.kind AS po_kind,
                m.strength, m.desired_strength, m.justification, m.is_published
         FROM co_po_map m
         JOIN course_outcome co ON co.id = m.co_id
         JOIN program_outcome po ON po.id = m.po_id
         WHERE co.course_id = $1
         ORDER BY co.seq ASC, po.code ASC`,
        [off.course_id]
      );

      const losRes = await query(
        `SELECT lo.id::text, lo.course_id::text, lo.unit_id::text, su.title AS unit_title,
                lo.code, lo.statement, lo.bloom_level, lo.co_id::text, co.code AS co_code,
                lo.seq, lo.is_active
         FROM learning_outcome lo
         LEFT JOIN syllabus_unit su ON su.id = lo.unit_id
         LEFT JOIN course_outcome co ON co.id = lo.co_id
         WHERE lo.course_id = $1
         ORDER BY lo.seq ASC, lo.code ASC`,
        [off.course_id]
      );

      const statementsRes = await query(
        `SELECT cs.id::text, cs.course_id::text, cs.unit_id::text, su.title AS unit_title,
                cs.kind, cs.code, cs.statement, cs.seq, cs.is_active
         FROM course_statement cs
         LEFT JOIN syllabus_unit su ON su.id = cs.unit_id
         WHERE cs.course_id = $1
         ORDER BY cs.kind ASC, cs.seq ASC, cs.id ASC`,
        [off.course_id]
      );

      // Enrolled students with structured name format & leave-adjusted attendance %
      const studentsRes = await query(
        `WITH enrolled AS (
           SELECT DISTINCT s.id AS student_id
           FROM student s
           LEFT JOIN course_registration cr ON cr.student_id = s.id AND cr.offering_id = $1
           LEFT JOIN student_enrollment se ON se.student_id = s.id AND $2::bigint IS NOT NULL AND se.section_id = $2
           WHERE cr.id IS NOT NULL OR se.id IS NOT NULL
         ),
         off_sessions AS (
           SELECT id, held_on
           FROM class_session
           WHERE offering_id = $1 AND status NOT IN ('cancelled', 'inactive')
         )
         SELECT st.id::text AS student_id,
                st.admission_no, st.roll_no, st.erp_id, st.prn,
                p.first_name, p.extra->>'middle_name' AS middle_name, p.last_name, p.email,
                COUNT(os.id)::int AS total_sessions,
                COUNT(os.id) FILTER (WHERE ar.status IN ('P', 'E'))::int AS present_count,
                COUNT(os.id) FILTER (
                  WHERE ar.status NOT IN ('P', 'E')
                    AND EXISTS (
                      SELECT 1 FROM student_leave sl
                      WHERE sl.student_id = st.id AND sl.status = 'approved'
                        AND os.held_on BETWEEN sl.from_date AND sl.to_date
                    )
                )::int AS approved_leave_count,
                COUNT(os.id) FILTER (
                  WHERE ar.status = 'A'
                    AND NOT EXISTS (
                      SELECT 1 FROM student_leave sl
                      WHERE sl.student_id = st.id AND sl.status = 'approved'
                        AND os.held_on BETWEEN sl.from_date AND sl.to_date
                    )
                )::int AS absent_count
         FROM enrolled en
         JOIN student st ON st.id = en.student_id
         JOIN person p ON p.id = st.person_id
         LEFT JOIN off_sessions os ON true
         LEFT JOIN attendance_record ar ON ar.session_id = os.id AND ar.student_id = st.id
         GROUP BY st.id, st.admission_no, st.roll_no, st.erp_id, st.prn, p.id, p.first_name, p.last_name, p.email, p.extra
         ORDER BY COALESCE(st.roll_no, st.admission_no) ASC`,
        [off.id, off.section_id || null]
      );

      const students = studentsRes.rows.map((s: any) => {
        const denom = s.total_sessions || 0;
        const rawAttended = s.present_count || 0;
        const withLeave = rawAttended + (settings.count_approved_leave_as_attended ? s.approved_leave_count || 0 : 0);
        return {
          ...s,
          structured_name: this.formatStructuredStudentName(s, settings.student_name_format),
          attendance_pct: denom > 0 ? ((withLeave / denom) * 100).toFixed(2) : '0.00',
          raw_present_pct: denom > 0 ? ((rawAttended / denom) * 100).toFixed(2) : '0.00',
        };
      });

      const editAccessRes = await query(
        `SELECT is_open FROM syllabus_edit_access WHERE offering_id = $1`,
        [off.id]
      );

      // Compute CO-PO average correlation (Max 3.00)
      const avgStrength =
        coPoRes.rows.length > 0
          ? (
              coPoRes.rows.reduce((acc: number, r: any) => acc + Number(r.strength || 0), 0) /
              coPoRes.rows.length
            ).toFixed(2)
          : '0.00';

      return {
        offering: {
          id: String(off.id),
          course_id: String(off.course_id),
          course_code: off.course_code,
          course_title: off.course_title,
          course_kind: off.course_kind,
          credits: off.credits,
          is_elective: off.is_elective,
          is_experiential: off.is_experiential,
          term_id: String(off.term_id),
          term_name: off.term_name,
          section_id: off.section_id ? String(off.section_id) : null,
          section_name: off.section_name ?? null,
          program_id: off.program_id ? String(off.program_id) : null,
          status: off.status,
          syllabus_edit_open: editAccessRes.rows[0]?.is_open ?? true,
        },
        units: unitsRes.rows.map((u: any) => ({
          ...u,
          topics: topicsRes.rows.filter((t: any) => t.unit_id === u.id),
        })),
        course_outcomes: cosRes.rows,
        program_outcomes: posRes.rows,
        co_po_mappings: coPoRes.rows,
        co_po_average_strength: avgStrength,
        learning_outcomes: losRes.rows,
        course_objectives: statementsRes.rows.filter((s: any) => s.kind === 'course_objective'),
        learning_objectives: statementsRes.rows.filter((s: any) => s.kind === 'learning_objective'),
        intellectual_skills: statementsRes.rows.filter((s: any) => s.kind === 'intellectual_skill'),
        motor_skills: statementsRes.rows.filter((s: any) => s.kind === 'motor_skill'),
        students,
      };
    });
  }

  // =========================================================================
  // 2. SYLLABUS UNITS, TOPICS, COPY/LINK, BULK DELETE & EDIT ACCESS
  // =========================================================================

  private async assertSyllabusOpenForCallerInTx(query: any, user: any, courseId: number) {
    if (this.isCollegeAdminUser(user)) return;
    const closed = await query(
      `SELECT 1 FROM syllabus_edit_access sea
       JOIN course_offering co ON co.id = sea.offering_id
       WHERE co.course_id = $1 AND sea.is_open = false LIMIT 1`,
      [courseId]
    );
    if (closed.rows.length > 0) {
      throw new HttpException(
        {
          title: 'Syllabus Edit Access Closed',
          code: 'SYLLABUS_EDIT_ACCESS_CLOSED',
          message: 'Syllabus addition access is closed for this course.',
        },
        HttpStatus.FORBIDDEN
      );
    }
  }

  async upsertSyllabusUnit(dto: ApUpsertSyllabusUnitDto, user?: any, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.assertSyllabusOpenForCallerInTx(query, user, Number(dto.course_id));
      const hrs =
        dto.planned_hours !== undefined && dto.planned_hours !== null && String(dto.planned_hours) !== ''
          ? Number(dto.planned_hours).toFixed(1)
          : null;

      if (id) {
        const upd = await query(
          `UPDATE syllabus_unit
           SET seq = COALESCE($1, seq),
               title = $2,
               planned_hours = $3::numeric,
               syllabus_type_id = $4,
               is_active = COALESCE($5, is_active)
           WHERE id = $6
           RETURNING id::text, course_id::text, seq, title, planned_hours::text, syllabus_type_id::text, is_active`,
          [
            dto.seq ?? null,
            dto.title.trim(),
            hrs,
            dto.syllabus_type_id ? Number(dto.syllabus_type_id) : null,
            dto.is_active ?? null,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Syllabus Unit Not Found', code: 'UNIT_NOT_FOUND', message: `Unit '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const nextSeq =
        dto.seq ??
        ((await query(`SELECT COALESCE(MAX(seq), 0) + 1 AS s FROM syllabus_unit WHERE course_id = $1`, [Number(dto.course_id)]))
          .rows[0]?.s || 1);

      const ins = await query(
        `INSERT INTO syllabus_unit (course_id, seq, title, planned_hours, syllabus_type_id, is_active)
         VALUES ($1, $2, $3, $4::numeric, $5, $6)
         RETURNING id::text, course_id::text, seq, title, planned_hours::text, syllabus_type_id::text, is_active`,
        [
          Number(dto.course_id),
          nextSeq,
          dto.title.trim(),
          hrs,
          dto.syllabus_type_id ? Number(dto.syllabus_type_id) : null,
          dto.is_active ?? true,
        ]
      );
      return ins.rows[0];
    });
  }

  async upsertSyllabusTopic(dto: ApUpsertSyllabusTopicDto, user?: any, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const uRes = await query(`SELECT course_id FROM syllabus_unit WHERE id = $1`, [Number(dto.unit_id)]);
      if (uRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Syllabus Unit Not Found', code: 'UNIT_NOT_FOUND', message: `Unit '${dto.unit_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      await this.assertSyllabusOpenForCallerInTx(query, user, Number(uRes.rows[0].course_id));
      const hrs =
        dto.planned_hours !== undefined && dto.planned_hours !== null && String(dto.planned_hours) !== ''
          ? Number(dto.planned_hours).toFixed(1)
          : null;

      if (id) {
        const upd = await query(
          `UPDATE syllabus_topic
           SET seq = COALESCE($1, seq),
               title = $2,
               parent_topic_id = $3,
               instructor_employee_id = $4,
               planned_hours = $5::numeric,
               teaching_method = $6,
               book_reference = $7,
               is_beyond_syllabus = COALESCE($8, is_beyond_syllabus),
               is_covered = COALESCE($9, is_covered),
               is_active = COALESCE($10, is_active)
           WHERE id = $11
           RETURNING id::text, unit_id::text, parent_topic_id::text, seq, title, instructor_employee_id::text,
                     planned_hours::text, teaching_method, book_reference, is_beyond_syllabus, is_covered, is_active`,
          [
            dto.seq ?? null,
            dto.title.trim(),
            dto.parent_topic_id ? Number(dto.parent_topic_id) : null,
            dto.instructor_employee_id ? Number(dto.instructor_employee_id) : null,
            hrs,
            dto.teaching_method?.trim() || null,
            dto.book_reference?.trim() || null,
            dto.is_beyond_syllabus ?? null,
            dto.is_covered ?? null,
            dto.is_active ?? null,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Syllabus Topic Not Found', code: 'TOPIC_NOT_FOUND', message: `Topic '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const nextSeq =
        dto.seq ??
        ((
          await query(`SELECT COALESCE(MAX(seq), 0) + 1 AS s FROM syllabus_topic WHERE unit_id = $1`, [
            Number(dto.unit_id),
          ])
        ).rows[0]?.s || 1);

      const ins = await query(
        `INSERT INTO syllabus_topic (
           unit_id, seq, title, parent_topic_id, instructor_employee_id, planned_hours,
           teaching_method, book_reference, is_beyond_syllabus, is_covered, is_active
         )
         VALUES ($1, $2, $3, $4, $5, $6::numeric, $7, $8, $9, $10, $11)
         RETURNING id::text, unit_id::text, parent_topic_id::text, seq, title, instructor_employee_id::text,
                   planned_hours::text, teaching_method, book_reference, is_beyond_syllabus, is_covered, is_active`,
        [
          Number(dto.unit_id),
          nextSeq,
          dto.title.trim(),
          dto.parent_topic_id ? Number(dto.parent_topic_id) : null,
          dto.instructor_employee_id ? Number(dto.instructor_employee_id) : null,
          hrs,
          dto.teaching_method?.trim() || null,
          dto.book_reference?.trim() || null,
          Boolean(dto.is_beyond_syllabus),
          Boolean(dto.is_covered),
          dto.is_active ?? true,
        ]
      );
      return ins.rows[0];
    });
  }

  async bulkDeleteUnitsOrTopics(kind: 'units' | 'topics', dto: ApBulkIdsDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const ids = (dto.ids || []).map(Number).filter((n) => n > 0);
      if (ids.length === 0) return { deleted_count: 0 };

      if (kind === 'units') {
        const uRes = await query(`SELECT DISTINCT course_id FROM syllabus_unit WHERE id = ANY($1::bigint[])`, [ids]);
        for (const r of uRes.rows) {
          await this.assertSyllabusOpenForCallerInTx(query, user, Number(r.course_id));
        }
        await query(
          `DELETE FROM session_topic WHERE topic_id IN (SELECT id FROM syllabus_topic WHERE unit_id = ANY($1::bigint[]))`,
          [ids]
        );
        await query(`DELETE FROM syllabus_topic WHERE unit_id = ANY($1::bigint[])`, [ids]);
        const del = await query(`DELETE FROM syllabus_unit WHERE id = ANY($1::bigint[]) RETURNING id`, [ids]);
        return { deleted_count: del.rows.length };
      }

      const tRes = await query(
        `SELECT DISTINCT su.course_id FROM syllabus_topic stp JOIN syllabus_unit su ON su.id = stp.unit_id WHERE stp.id = ANY($1::bigint[])`,
        [ids]
      );
      for (const r of tRes.rows) {
        await this.assertSyllabusOpenForCallerInTx(query, user, Number(r.course_id));
      }
      await query(`DELETE FROM session_topic WHERE topic_id = ANY($1::bigint[])`, [ids]);
      await query(`DELETE FROM syllabus_topic WHERE parent_topic_id = ANY($1::bigint[])`, [ids]);
      const del = await query(`DELETE FROM syllabus_topic WHERE id = ANY($1::bigint[]) RETURNING id`, [ids]);
      return { deleted_count: del.rows.length };
    });
  }

  async copyOrLinkSyllabusFromCourse(targetCourseId: string, dto: ApCopyCourseDataDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.assertSyllabusOpenForCallerInTx(query, user, Number(targetCourseId));
      const srcUnits = await query(
        `SELECT * FROM syllabus_unit WHERE course_id = $1 AND is_active = true ORDER BY seq ASC, id ASC`,
        [Number(dto.source_course_id)]
      );
      let unitsCopied = 0;
      let topicsCopied = 0;

      for (const u of srcUnits.rows) {
        const uIns = await query(
          `INSERT INTO syllabus_unit (course_id, seq, title, planned_hours, syllabus_type_id, is_active, linked_from_unit_id)
           VALUES ($1, $2, $3, $4, $5, true, $6) RETURNING id`,
          [
            Number(targetCourseId),
            u.seq,
            u.title,
            u.planned_hours,
            u.syllabus_type_id,
            dto.link_units ? u.id : null,
          ]
        );
        unitsCopied++;
        const newUnitId = uIns.rows[0].id;

        const srcTopics = await query(
          `SELECT * FROM syllabus_topic WHERE unit_id = $1 AND parent_topic_id IS NULL ORDER BY seq ASC, id ASC`,
          [u.id]
        );
        for (const tp of srcTopics.rows) {
          const tpIns = await query(
            `INSERT INTO syllabus_topic (
               unit_id, seq, title, instructor_employee_id, planned_hours,
               teaching_method, book_reference, is_beyond_syllabus, is_covered, is_active
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false, true) RETURNING id`,
            [
              newUnitId,
              tp.seq,
              tp.title,
              tp.instructor_employee_id,
              tp.planned_hours,
              tp.teaching_method,
              tp.book_reference,
              tp.is_beyond_syllabus,
            ]
          );
          topicsCopied++;

          const subs = await query(
            `SELECT * FROM syllabus_topic WHERE parent_topic_id = $1 ORDER BY seq ASC, id ASC`,
            [tp.id]
          );
          for (const sub of subs.rows) {
            await query(
              `INSERT INTO syllabus_topic (
                 unit_id, seq, title, parent_topic_id, instructor_employee_id, planned_hours,
                 teaching_method, book_reference, is_beyond_syllabus, is_covered, is_active
               )
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, false, true)`,
              [
                newUnitId,
                sub.seq,
                sub.title,
                tpIns.rows[0].id,
                sub.instructor_employee_id,
                sub.planned_hours,
                sub.teaching_method,
                sub.book_reference,
                sub.is_beyond_syllabus,
              ]
            );
            topicsCopied++;
          }
        }
      }

      return {
        target_course_id: targetCourseId,
        source_course_id: String(dto.source_course_id),
        linked: Boolean(dto.link_units),
        units_copied: unitsCopied,
        topics_copied: topicsCopied,
      };
    });
  }

  async bulkToggleSyllabusEditAccess(dto: ApBulkToggleEditAccessDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const updated = [];
      for (const oid of dto.offering_ids || []) {
        const res = await query(
          `INSERT INTO syllabus_edit_access (offering_id, is_open, changed_by, changed_at)
           VALUES ($1, $2, $3, now())
           ON CONFLICT (offering_id)
           DO UPDATE SET is_open = EXCLUDED.is_open, changed_by = EXCLUDED.changed_by, changed_at = now()
           RETURNING offering_id::text, is_open`,
          [Number(oid), Boolean(dto.is_open), uid]
        );
        updated.push(res.rows[0]);
      }
      return { updated_count: updated.length, items: updated };
    });
  }

  // =========================================================================
  // 3. OUTCOMES (CO, CO-PO MAPPING, LO) & COURSE STATEMENTS (OBJECTIVES & SKILLS)
  // =========================================================================

  async listCourseOutcomes(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const courseId = q.course_id ? Number(q.course_id) : null;
      const activeFilter = q.is_active === 'true' ? true : q.is_active === 'false' ? false : null;
      const res = await query(
        `SELECT co.id::text, co.course_id::text, c.code AS course_code, c.title AS course_title,
                co.code, co.statement, co.bloom_level, co.target_pct::text,
                co.seq, co.is_active, co.outcome_type
         FROM course_outcome co
         JOIN course c ON c.id = co.course_id
         WHERE ($1::bigint IS NULL OR co.course_id = $1)
           AND ($2::boolean IS NULL OR co.is_active = $2)
         ORDER BY co.course_id ASC, co.seq ASC, co.code ASC`,
        [courseId, activeFilter]
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertCourseOutcome(dto: ApUpsertCourseOutcomeDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const upd = await query(
          `UPDATE course_outcome
           SET code = $1, statement = $2, bloom_level = $3, target_pct = COALESCE($4::numeric, target_pct),
               outcome_type = $5, seq = COALESCE($6, seq), is_active = COALESCE($7, is_active)
           WHERE id = $8
           RETURNING id::text, course_id::text, code, statement, bloom_level, target_pct::text, outcome_type, seq, is_active`,
          [
            dto.code.trim(),
            dto.statement.trim(),
            dto.bloom_level ?? null,
            dto.target_pct ?? null,
            dto.outcome_type || null,
            dto.seq ?? null,
            dto.is_active ?? null,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Course Outcome Not Found', code: 'CO_NOT_FOUND', message: `CO '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO course_outcome (course_id, code, statement, bloom_level, target_pct, outcome_type, seq, is_active)
         VALUES ($1, $2, $3, $4, COALESCE($5::numeric, 60.0), $6, $7, $8)
         ON CONFLICT (course_id, code)
         DO UPDATE SET statement = EXCLUDED.statement, bloom_level = EXCLUDED.bloom_level,
                       outcome_type = EXCLUDED.outcome_type, is_active = EXCLUDED.is_active
         RETURNING id::text, course_id::text, code, statement, bloom_level, target_pct::text, outcome_type, seq, is_active`,
        [
          Number(dto.course_id),
          dto.code.trim(),
          dto.statement.trim(),
          dto.bloom_level ?? null,
          dto.target_pct ?? null,
          dto.outcome_type || 'Cognitive',
          dto.seq ?? 1,
          dto.is_active ?? true,
        ]
      );
      return ins.rows[0];
    });
  }

  async deleteCourseOutcome(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM course_outcome WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Outcome Not Found', code: 'CO_NOT_FOUND', message: `CO '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: del.rows[0].id };
    });
  }

  async copyOutcomesOrStatementsFromCourse(
    targetCourseId: string,
    entity: 'co' | 'lo' | 'co_po' | 'course_objective' | 'learning_objective' | 'intellectual_skill' | 'motor_skill',
    dto: ApCopyCourseDataDto
  ) {
    return this.tenantDb.execute(async ({ query }) => {
      const srcCid = Number(dto.source_course_id);
      const dstCid = Number(targetCourseId);
      let copied = 0;

      if (entity === 'co') {
        const rows = await query(`SELECT * FROM course_outcome WHERE course_id = $1 AND is_active = true`, [srcCid]);
        for (const r of rows.rows) {
          await query(
            `INSERT INTO course_outcome (course_id, code, statement, bloom_level, target_pct, outcome_type, seq, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, $7, true)
             ON CONFLICT (course_id, code) DO NOTHING`,
            [dstCid, r.code, r.statement, r.bloom_level, r.target_pct, r.outcome_type, r.seq]
          );
          copied++;
        }
      } else if (entity === 'lo') {
        const rows = await query(`SELECT * FROM learning_outcome WHERE course_id = $1 AND is_active = true`, [srcCid]);
        for (const r of rows.rows) {
          await query(
            `INSERT INTO learning_outcome (course_id, code, statement, bloom_level, seq, is_active)
             VALUES ($1, $2, $3, $4, $5, true)`,
            [dstCid, r.code, r.statement, r.bloom_level, r.seq]
          );
          copied++;
        }
      } else if (entity === 'co_po') {
        const srcMaps = await query(
          `SELECT co.code AS co_code, m.po_id, m.strength, m.desired_strength, m.justification
           FROM co_po_map m
           JOIN course_outcome co ON co.id = m.co_id
           WHERE co.course_id = $1`,
          [srcCid]
        );
        for (const m of srcMaps.rows) {
          const dstCo = await query(`SELECT id FROM course_outcome WHERE course_id = $1 AND code = $2 LIMIT 1`, [
            dstCid,
            m.co_code,
          ]);
          if (dstCo.rows[0]?.id) {
            await query(
              `INSERT INTO co_po_map (co_id, po_id, strength, desired_strength, justification, is_published)
               VALUES ($1, $2, $3, $4, $5, false)
               ON CONFLICT (co_id, po_id)
               DO UPDATE SET strength = EXCLUDED.strength, justification = EXCLUDED.justification`,
              [dstCo.rows[0].id, m.po_id, m.strength, m.desired_strength, m.justification]
            );
            copied++;
          }
        }
      } else {
        const rows = await query(
          `SELECT * FROM course_statement WHERE course_id = $1 AND kind = $2 AND is_active = true`,
          [srcCid, entity]
        );
        for (const r of rows.rows) {
          await query(
            `INSERT INTO course_statement (course_id, kind, code, statement, seq, is_active)
             VALUES ($1, $2, $3, $4, $5, true)`,
            [dstCid, entity, r.code, r.statement, r.seq]
          );
          copied++;
        }
      }

      return { target_course_id: targetCourseId, entity, copied_count: copied };
    });
  }

  async listCoPoMappings(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const courseId = q.course_id ? Number(q.course_id) : null;
      const res = await query(
        `SELECT m.co_id::text, co.code AS co_code, co.statement AS co_statement, co.course_id::text,
                m.po_id::text, po.code AS po_code, po.kind AS po_kind, po.statement AS po_statement,
                m.strength, m.desired_strength, m.justification, m.is_published
         FROM co_po_map m
         JOIN course_outcome co ON co.id = m.co_id
         JOIN program_outcome po ON po.id = m.po_id
         WHERE ($1::bigint IS NULL OR co.course_id = $1)
         ORDER BY co.seq ASC, po.code ASC`,
        [courseId]
      );

      // Average Course Outcome correlation (Max 3.00)
      const avg =
        res.rows.length > 0
          ? Math.min(
              3.0,
              res.rows.reduce((sum: number, r: any) => sum + Number(r.strength || 0), 0) / res.rows.length
            ).toFixed(2)
          : '0.00';

      return { data: res.rows, total: res.rows.length, average_co_correlation: avg };
    });
  }

  async upsertCoPoMap(dto: ApUpsertCoPoMapDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO co_po_map (co_id, po_id, strength, desired_strength, justification, is_published)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (co_id, po_id)
         DO UPDATE SET strength = EXCLUDED.strength,
                       desired_strength = COALESCE(EXCLUDED.desired_strength, co_po_map.desired_strength),
                       justification = COALESCE(EXCLUDED.justification, co_po_map.justification),
                       is_published = COALESCE(EXCLUDED.is_published, co_po_map.is_published)
         RETURNING co_id::text, po_id::text, strength, desired_strength, justification, is_published`,
        [
          Number(dto.co_id),
          Number(dto.po_id),
          Number(dto.strength),
          dto.desired_strength ?? Number(dto.strength),
          dto.justification?.trim() || null,
          Boolean(dto.is_published),
        ]
      );
      return res.rows[0];
    });
  }

  async publishCourseCoPoMappings(dto: ApPublishCoPoDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE co_po_map m
         SET is_published = $1
         FROM course_outcome co
         WHERE co.id = m.co_id AND co.course_id = $2
         RETURNING m.co_id::text, m.po_id::text`,
        [Boolean(dto.is_published), Number(dto.course_id)]
      );
      return {
        course_id: String(dto.course_id),
        is_published: Boolean(dto.is_published),
        updated_count: upd.rows.length,
      };
    });
  }

  async deleteCoPoMap(coId: string, poId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(
        `DELETE FROM co_po_map WHERE co_id = $1 AND po_id = $2 RETURNING co_id::text`,
        [Number(coId), Number(poId)]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'CO-PO Mapping Not Found', code: 'CO_PO_MAP_NOT_FOUND', message: 'Mapping not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, co_id: coId, po_id: poId };
    });
  }

  async listLearningOutcomes(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const courseId = q.course_id ? Number(q.course_id) : null;
      const activeFilter = q.is_active === 'true' ? true : q.is_active === 'false' ? false : null;
      const res = await query(
        `SELECT lo.id::text, lo.course_id::text, c.code AS course_code,
                lo.unit_id::text, su.title AS unit_title,
                lo.code, lo.statement, lo.bloom_level, lo.co_id::text, co.code AS co_code,
                lo.seq, lo.is_active
         FROM learning_outcome lo
         JOIN course c ON c.id = lo.course_id
         LEFT JOIN syllabus_unit su ON su.id = lo.unit_id
         LEFT JOIN course_outcome co ON co.id = lo.co_id
         WHERE ($1::bigint IS NULL OR lo.course_id = $1)
           AND ($2::boolean IS NULL OR lo.is_active = $2)
         ORDER BY lo.seq ASC, lo.id ASC`,
        [courseId, activeFilter]
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertLearningOutcome(dto: ApUpsertLearningOutcomeDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const upd = await query(
          `UPDATE learning_outcome
           SET unit_id = $1, code = $2, statement = $3, bloom_level = $4, co_id = $5,
               seq = COALESCE($6, seq), is_active = COALESCE($7, is_active)
           WHERE id = $8
           RETURNING id::text, course_id::text, unit_id::text, code, statement, bloom_level, co_id::text, seq, is_active`,
          [
            dto.unit_id ? Number(dto.unit_id) : null,
            dto.code.trim(),
            dto.statement.trim(),
            dto.bloom_level || null,
            dto.co_id ? Number(dto.co_id) : null,
            dto.seq ?? null,
            dto.is_active ?? null,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Learning Outcome Not Found', code: 'LO_NOT_FOUND', message: `LO '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO learning_outcome (course_id, unit_id, code, statement, bloom_level, co_id, seq, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id::text, course_id::text, unit_id::text, code, statement, bloom_level, co_id::text, seq, is_active`,
        [
          Number(dto.course_id),
          dto.unit_id ? Number(dto.unit_id) : null,
          dto.code.trim(),
          dto.statement.trim(),
          dto.bloom_level || null,
          dto.co_id ? Number(dto.co_id) : null,
          dto.seq ?? 1,
          dto.is_active ?? true,
        ]
      );
      return ins.rows[0];
    });
  }

  async bulkDeleteLearningOutcomes(dto: ApBulkIdsDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ids = (dto.ids || []).map(Number).filter((n) => n > 0);
      const del = await query(`DELETE FROM learning_outcome WHERE id = ANY($1::bigint[]) RETURNING id`, [ids]);
      return { deleted_count: del.rows.length };
    });
  }

  async listCourseStatements(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const courseId = q.course_id ? Number(q.course_id) : null;
      const kind = q.kind && AP_STATEMENT_KINDS.includes(q.kind) ? q.kind : null;
      const activeFilter = q.is_active === 'true' ? true : q.is_active === 'false' ? false : null;
      const res = await query(
        `SELECT cs.id::text, cs.course_id::text, c.code AS course_code,
                cs.unit_id::text, su.title AS unit_title,
                cs.kind, cs.code, cs.statement, cs.seq, cs.is_active
         FROM course_statement cs
         JOIN course c ON c.id = cs.course_id
         LEFT JOIN syllabus_unit su ON su.id = cs.unit_id
         WHERE ($1::bigint IS NULL OR cs.course_id = $1)
           AND ($2::text IS NULL OR cs.kind = $2)
           AND ($3::boolean IS NULL OR cs.is_active = $3)
         ORDER BY cs.kind ASC, cs.seq ASC, cs.id ASC`,
        [courseId, kind, activeFilter]
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertCourseStatement(dto: ApUpsertCourseStatementDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const upd = await query(
          `UPDATE course_statement
           SET unit_id = $1, kind = $2, code = $3, statement = $4,
               seq = COALESCE($5, seq), is_active = COALESCE($6, is_active)
           WHERE id = $7
           RETURNING id::text, course_id::text, unit_id::text, kind, code, statement, seq, is_active`,
          [
            dto.unit_id ? Number(dto.unit_id) : null,
            dto.kind,
            dto.code?.trim() || null,
            dto.statement.trim(),
            dto.seq ?? null,
            dto.is_active ?? null,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Course Statement Not Found', code: 'COURSE_STATEMENT_NOT_FOUND', message: `Statement '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO course_statement (course_id, unit_id, kind, code, statement, seq, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id::text, course_id::text, unit_id::text, kind, code, statement, seq, is_active`,
        [
          Number(dto.course_id),
          dto.unit_id ? Number(dto.unit_id) : null,
          dto.kind,
          dto.code?.trim() || null,
          dto.statement.trim(),
          dto.seq ?? 1,
          dto.is_active ?? true,
        ]
      );
      return ins.rows[0];
    });
  }

  async bulkDeleteCourseStatements(dto: ApBulkIdsDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ids = (dto.ids || []).map(Number).filter((n) => n > 0);
      const del = await query(`DELETE FROM course_statement WHERE id = ANY($1::bigint[]) RETURNING id`, [ids]);
      return { deleted_count: del.rows.length };
    });
  }

  // =========================================================================
  // 4. SESSIONS, VIRTUAL CLASSROOM, ATTENDANCE (Rule 1 & 2), POLLS & TRANSFERS (Rule 4)
  // =========================================================================

  async listSessions(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const empId = q.employee_id && q.employee_id !== 'all' ? Number(q.employee_id) : null;
      const status = q.status && q.status !== 'all' ? String(q.status) : null;
      const sessionType = q.session_type && q.session_type !== 'all' ? String(q.session_type) : null;
      const heldOn = q.held_on ? this.validateIsoDate(String(q.held_on), 'held_on') : null;
      const fromDate = q.from_date ? this.validateIsoDate(String(q.from_date), 'from_date') : null;
      const toDate = q.to_date ? this.validateIsoDate(String(q.to_date), 'to_date') : null;

      const whereSql = `
        WHERE ($1::bigint IS NULL OR cs.offering_id = $1)
          AND ($2::bigint IS NULL OR c.department_id = $2)
          AND ($3::bigint IS NULL OR cs.employee_id = $3 OR cs.owner_employee_id = $3)
          AND ($4::text IS NULL OR cs.status = $4)
          AND ($5::text IS NULL OR cs.session_type = $5 OR cs.kind = $5)
          AND ($6::date IS NULL OR cs.held_on = $6::date)
          AND ($7::date IS NULL OR cs.held_on >= $7::date)
          AND ($8::date IS NULL OR cs.held_on <= $8::date)
      `;
      const params = [offeringId, deptId, empId, status, sessionType, heldOn, fromDate, toDate];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM class_session cs
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT cs.id::text, cs.offering_id::text, cs.employee_id::text, cs.owner_employee_id::text,
                cs.session_type, cs.kind, cs.held_on::text, cs.starts_at::text, cs.ends_at::text,
                cs.room, cs.teaching_method, cs.virtual_provider, cs.online_link, cs.recording_url,
                cs.remarks, cs.offering_batch_id::text, ob.name AS batch_name,
                cs.status, cs.completed_at, cs.cancelled_reason, cs.is_beyond_syllabus,
                c.id::text AS course_id, c.code AS course_code, c.title AS course_title,
                d.code AS department_code, t.name AS term_name, s.name AS section_name,
                e.employee_code,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS faculty_name,
                COALESCE(
                  NULLIF(trim(concat(po.first_name, ' ', COALESCE(po.last_name, ''))), ''),
                  trim(concat(p.first_name, ' ', COALESCE(p.last_name, '')))
                ) AS session_owner_name,
                COALESCE((
                  SELECT json_agg(json_build_object(
                    'topic_id', stp.id::text,
                    'title', stp.title,
                    'unit_title', su.title,
                    'is_covered', stp.is_covered,
                    'is_beyond_syllabus', stp.is_beyond_syllabus
                  ))
                  FROM session_topic st
                  JOIN syllabus_topic stp ON stp.id = st.topic_id
                  JOIN syllabus_unit su ON su.id = stp.unit_id
                  WHERE st.session_id = cs.id
                ), '[]'::json) AS topics,
                (SELECT COUNT(*)::int FROM session_material sm WHERE sm.session_id = cs.id) AS materials_count,
                (SELECT COUNT(*)::int FROM attendance_record ar WHERE ar.session_id = cs.id) AS attendance_marked_count,
                (SELECT COUNT(*)::int FROM student_poll sp WHERE sp.session_id = cs.id) AS polls_count
         FROM class_session cs
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section s ON s.id = co.section_id
         LEFT JOIN offering_batch ob ON ob.id = cs.offering_batch_id
         JOIN employee e ON e.id = cs.employee_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN employee eo ON eo.id = cs.owner_employee_id
         LEFT JOIN person po ON po.id = eo.person_id
         ${whereSql}
         ORDER BY cs.held_on DESC, cs.starts_at ASC NULLS LAST, cs.id DESC
         LIMIT $9 OFFSET $10`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          held_on: this.toIsoDateStr(r.held_on),
          held_on_ddmmyyyy: this.formatDateDdMmYyyy(r.held_on),
          starts_at: r.starts_at ? String(r.starts_at).slice(0, 5) : null,
          ends_at: r.ends_at ? String(r.ends_at).slice(0, 5) : null,
          completed_at_ist: this.formatIstDateTime(r.completed_at),
          completion_indicator:
            r.status === 'completed'
              ? 'Completed'
              : r.attendance_marked_count > 0
              ? 'Attendance Marked (Pending Final Complete)'
              : 'Planned / Pending',
        })),
        total: countRes.rows[0]?.total || 0,
        page,
        limit,
      };
    });
  }

  async createSession(dto: ApCreateSessionDto, user?: any) {
    const heldOn = this.validateIsoDate(dto.held_on, 'held_on');
    const starts = this.normalizeTime(dto.starts_at, 'starts_at');
    const ends = this.normalizeTime(dto.ends_at, 'ends_at');

    return this.tenantDb.execute(async ({ query }) => {
      const off = await this.getOfferingContextInTx(query, dto.offering_id);
      const settings = await this.readSettingsInTx(query);
      const rules = await this.resolveEffectiveRulesInTx(query, off.program_id ? Number(off.program_id) : null);

      // Session Scheduling Fix – Weekly Offs (Sunday = 0) & Holiday Validation
      if (!dto.allow_holiday_override) {
        const [y, m, d] = heldOn.split('-').map(Number);
        const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
        if (utcDay === 0) {
          throw new HttpException(
            {
              title: 'Weekly Off Scheduling Restricted',
              code: 'WEEKLY_OFF_SCHEDULING_BLOCKED',
              message: `Cannot schedule session on Sunday (${this.formatDateDdMmYyyy(heldOn)}) without holiday override.`,
            },
            HttpStatus.BAD_REQUEST
          );
        }

        const holCheck = await query(
          `SELECT title FROM academic_calendar_event
           WHERE kind = 'holiday' AND is_active = true
             AND $1::date BETWEEN starts_on AND ends_on
             AND (department_id IS NULL OR department_id = $2)
           LIMIT 1`,
          [heldOn, off.department_id]
        );
        if (holCheck.rows.length > 0) {
          throw new HttpException(
            {
              title: 'Holiday Scheduling Restricted',
              code: 'HOLIDAY_SCHEDULING_BLOCKED',
              message: `Date ${this.formatDateDdMmYyyy(heldOn)} is an academic holiday (${holCheck.rows[0].title}).`,
            },
            HttpStatus.BAD_REQUEST
          );
        }
      }

      const callerEmpId = await this.resolveCallerEmployeeIdInTx(query, user);
      const fallbackEmpRes = await query(`SELECT id FROM employee WHERE left_on IS NULL ORDER BY id ASC LIMIT 1`);
      const empId = Number(
        dto.employee_id || callerEmpId || off.primary_employee_id || fallbackEmpRes.rows[0]?.id
      );

      const sType = dto.session_type || 'lecture';
      const kind = dto.kind || sType;

      // Overlap check when restrict_overlap is enabled
      if (rules.restrict_overlap?.is_enabled && starts && ends) {
        const ov = await query(
          `SELECT id FROM class_session
           WHERE held_on = $1::date AND status NOT IN ('cancelled', 'inactive')
             AND starts_at < $3::time AND ends_at > $2::time
             AND (employee_id = $4 OR ($5::text IS NOT NULL AND room IS NOT NULL AND lower(trim(room)) = lower($5)))
           LIMIT 1`,
          [heldOn, starts, ends, empId, dto.room?.trim() || null]
        );
        if (ov.rows.length > 0) {
          throw new HttpException(
            { title: 'Session Overlap Conflict', code: 'SESSION_OVERLAP_CONFLICT', message: 'Overlapping session detected.' },
            HttpStatus.CONFLICT
          );
        }
      }

      const ins = await query(
        `INSERT INTO class_session (
           offering_id, employee_id, owner_employee_id, session_type, kind,
           held_on, starts_at, ends_at, room, teaching_method,
           virtual_provider, online_link, recording_url, remarks,
           offering_batch_id, is_beyond_syllabus, status
         )
         VALUES ($1, $2, $2, $3, $4, $5::date, $6::time, $7::time, $8, $9, $10, $11, $12, $13, $14, $15, 'scheduled')
         RETURNING id`,
        [
          Number(dto.offering_id),
          empId,
          sType,
          kind,
          heldOn,
          starts,
          ends,
          dto.room?.trim() || null,
          dto.teaching_method?.trim() || null,
          dto.virtual_provider || null,
          dto.online_link?.trim() || null,
          dto.recording_url?.trim() || null,
          dto.remarks?.trim() || null,
          dto.offering_batch_id ? Number(dto.offering_batch_id) : null,
          Boolean(dto.is_beyond_syllabus),
        ]
      );
      const newSessionId = Number(ins.rows[0].id);

      // Automatic vs Manual Syllabus Selection – V3 Configuration
      let topicIdsToAttach = Array.isArray(dto.topic_ids) ? dto.topic_ids.map(Number).filter((n) => n > 0) : [];
      if (
        topicIdsToAttach.length === 0 &&
        (settings.syllabus_selection_mode === 'automatic' || rules.auto_syllabus_selection?.is_enabled)
      ) {
        const nextUncovered = await query(
          `SELECT stp.id
           FROM syllabus_topic stp
           JOIN syllabus_unit su ON su.id = stp.unit_id
           WHERE su.course_id = $1 AND stp.is_covered = false AND stp.is_active = true
           ORDER BY su.seq ASC, stp.seq ASC
           LIMIT 1`,
          [off.course_id]
        );
        if (nextUncovered.rows[0]?.id) {
          topicIdsToAttach = [Number(nextUncovered.rows[0].id)];
        }
      }

      for (const tid of topicIdsToAttach) {
        await query(`INSERT INTO session_topic (session_id, topic_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [
          newSessionId,
          tid,
        ]);
      }

      const list = await query(
        `SELECT id::text, offering_id::text, employee_id::text, owner_employee_id::text, held_on::text, session_type, kind, status
         FROM class_session WHERE id = $1`,
        [newSessionId]
      );
      return {
        ...list.rows[0],
        held_on: heldOn,
        held_on_ddmmyyyy: this.formatDateDdMmYyyy(heldOn),
        topic_ids: topicIdsToAttach.map(String),
      };
    });
  }

  async updateSession(sessionId: string, dto: ApUpdateSessionDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM class_session WHERE id = $1`, [Number(sessionId)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Session Not Found', code: 'SESSION_NOT_FOUND', message: `Session '${sessionId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const off = await this.getOfferingContextInTx(query, cur.offering_id);
      const rules = await this.resolveEffectiveRulesInTx(query, off.program_id ? Number(off.program_id) : null);

      if (cur.status === 'completed' && rules.lock_after_complete?.is_enabled) {
        throw new HttpException(
          { title: 'Session Locked After Complete', code: 'SESSION_LOCKED_AFTER_COMPLETE', message: 'Completed session is locked.' },
          HttpStatus.FORBIDDEN
        );
      }

      const heldOn = dto.held_on ? this.validateIsoDate(dto.held_on, 'held_on') : this.toIsoDateStr(cur.held_on);
      const starts =
        dto.starts_at !== undefined
          ? this.normalizeTime(dto.starts_at, 'starts_at')
          : cur.starts_at
          ? String(cur.starts_at)
          : null;
      const ends =
        dto.ends_at !== undefined
          ? this.normalizeTime(dto.ends_at, 'ends_at')
          : cur.ends_at
          ? String(cur.ends_at)
          : null;

      const nextStatus = dto.status || cur.status;

      const upd = await query(
        `UPDATE class_session
         SET employee_id = COALESCE($1, employee_id),
             session_type = COALESCE($2, session_type),
             kind = COALESCE($3, kind),
             held_on = $4::date,
             starts_at = $5::time,
             ends_at = $6::time,
             room = $7,
             teaching_method = $8,
             virtual_provider = $9,
             online_link = $10,
             recording_url = $11,
             remarks = $12,
             status = $13,
             is_beyond_syllabus = COALESCE($14, is_beyond_syllabus),
             completed_at = CASE WHEN $13 = 'completed' AND completed_at IS NULL THEN now() ELSE completed_at END
         WHERE id = $15
         RETURNING id::text, offering_id::text, employee_id::text, owner_employee_id::text,
                   session_type, kind, held_on::text, starts_at::text, ends_at::text,
                   room, teaching_method, virtual_provider, online_link, recording_url, status, is_beyond_syllabus`,
        [
          dto.employee_id ? Number(dto.employee_id) : null,
          dto.session_type || null,
          dto.kind || dto.session_type || null,
          heldOn,
          starts,
          ends,
          dto.room !== undefined ? dto.room?.trim() || null : cur.room,
          dto.teaching_method !== undefined ? dto.teaching_method?.trim() || null : cur.teaching_method,
          dto.virtual_provider !== undefined ? dto.virtual_provider : cur.virtual_provider,
          dto.online_link !== undefined ? dto.online_link?.trim() || null : cur.online_link,
          dto.recording_url !== undefined ? dto.recording_url?.trim() || null : cur.recording_url,
          dto.remarks !== undefined ? dto.remarks?.trim() || null : cur.remarks,
          nextStatus,
          dto.is_beyond_syllabus ?? null,
          Number(sessionId),
        ]
      );

      if (Array.isArray(dto.topic_ids)) {
        const tids = dto.topic_ids.map(Number).filter((n) => n > 0);
        await query(`DELETE FROM session_topic WHERE session_id = $1`, [Number(sessionId)]);
        for (const tid of tids) {
          await query(`INSERT INTO session_topic (session_id, topic_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [
            Number(sessionId),
            tid,
          ]);
        }
        if (dto.mark_topics_covered && tids.length > 0) {
          await query(`UPDATE syllabus_topic SET is_covered = true WHERE id = ANY($1::bigint[])`, [tids]);
        }
      }

      return {
        ...upd.rows[0],
        held_on: heldOn,
        held_on_ddmmyyyy: this.formatDateDdMmYyyy(heldOn),
      };
    });
  }

  async linkVirtualClassroom(sessionId: string, dto: ApLinkVirtualClassroomDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const defaultUrl =
        dto.provider === 'google_meet'
          ? `https://meet.google.com/campus-erp-${sessionId}`
          : dto.provider === 'zoom'
          ? `https://zoom.us/j/99000${sessionId}`
          : `https://live.campus-erp.edu.in/session/${sessionId}`;

      const upd = await query(
        `UPDATE class_session
         SET virtual_provider = $1,
             online_link = $2,
             recording_url = COALESCE($3, recording_url)
         WHERE id = $4
         RETURNING id::text, virtual_provider, online_link, recording_url`,
        [dto.provider, dto.online_link?.trim() || defaultUrl, dto.recording_url?.trim() || null, Number(sessionId)]
      );
      if (upd.rows.length === 0) {
        throw new HttpException(
          { title: 'Session Not Found', code: 'SESSION_NOT_FOUND', message: `Session '${sessionId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return upd.rows[0];
    });
  }

  async bulkCancelOrDeleteSessions(action: 'cancel' | 'delete', dto: ApBulkIdsDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ids = (dto.ids || []).map(Number).filter((n) => n > 0);
      if (ids.length === 0) return { affected_count: 0 };

      if (action === 'cancel') {
        const upd = await query(
          `UPDATE class_session
           SET status = 'cancelled', cancelled_reason = $1
           WHERE id = ANY($2::bigint[])
           RETURNING id`,
          [dto.reason?.trim() || 'Cancelled in bulk', ids]
        );
        return { affected_count: upd.rows.length, status: 'cancelled' };
      }

      await query(`DELETE FROM session_transfer_request WHERE session_id = ANY($1::bigint[])`, [ids]);
      const del = await query(`DELETE FROM class_session WHERE id = ANY($1::bigint[]) RETURNING id`, [ids]);
      return { affected_count: del.rows.length, deleted: true };
    });
  }

  // --- Session Attendance (Enforces Business Rules 1 & 2 + Bulk Comma-Separated Absent Marking!) ---

  async getSessionAttendance(sessionId: string, q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const sRes = await query(`SELECT * FROM class_session WHERE id = $1`, [Number(sessionId)]);
      if (sRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Session Not Found', code: 'SESSION_NOT_FOUND', message: `Session '${sessionId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const sess = sRes.rows[0];
      const off = await this.getOfferingContextInTx(query, sess.offering_id);
      const settings = await this.readSettingsInTx(query);
      const heldIso = this.toIsoDateStr(sess.held_on);
      const statusFilter = q.status && ['P', 'A', 'L', 'E', 'blank'].includes(q.status) ? q.status : null;

      const rosterRes = await query(
        `WITH enrolled AS (
           SELECT DISTINCT s.id AS student_id
           FROM student s
           LEFT JOIN course_registration cr ON cr.student_id = s.id AND cr.offering_id = $1
           LEFT JOIN student_enrollment se ON se.student_id = s.id AND $2::bigint IS NOT NULL AND se.section_id = $2
           LEFT JOIN offering_batch_member obm ON obm.student_id = s.id AND $3::bigint IS NOT NULL AND obm.batch_id = $3
           WHERE ($3::bigint IS NOT NULL AND obm.student_id IS NOT NULL)
              OR ($3::bigint IS NULL AND (cr.id IS NOT NULL OR se.id IS NOT NULL))
         )
         SELECT st.id::text AS student_id,
                st.admission_no, st.roll_no, st.erp_id, st.prn,
                p.first_name, p.extra->>'middle_name' AS middle_name, p.last_name,
                ar.status AS raw_status,
                EXISTS (
                  SELECT 1 FROM student_leave sl
                  WHERE sl.student_id = st.id AND sl.status = 'approved'
                    AND $4::date BETWEEN sl.from_date AND sl.to_date
                ) AS has_approved_leave,
                EXISTS (
                  SELECT 1 FROM student_status_history ssh
                  WHERE ssh.student_id = st.id AND ssh.change_kind = 'unlocked'
                ) AS was_previously_unlocked
         FROM enrolled en
         JOIN student st ON st.id = en.student_id
         JOIN person p ON p.id = st.person_id
         LEFT JOIN attendance_record ar ON ar.session_id = $5 AND ar.student_id = st.id
         ORDER BY COALESCE(st.roll_no, st.admission_no) ASC`,
        [off.id, off.section_id || null, sess.offering_batch_id || null, heldIso, Number(sessionId)]
      );

      let rows = rosterRes.rows.map((r: any) => {
        // Business Rule 2: Approved student leave shows as 'L' (Leave), never 'A' (Absent)!
        // Feature point: Unlocked student shows absent by default for previously locked days when unmarked!
        let effectiveStatus: string | null = r.raw_status || null;
        if (r.raw_status === 'P' || r.raw_status === 'E') {
          effectiveStatus = r.raw_status;
        } else if (r.has_approved_leave) {
          effectiveStatus = 'L';
        } else if (!r.raw_status && r.was_previously_unlocked) {
          effectiveStatus = 'A';
        }

        return {
          student_id: r.student_id,
          admission_no: r.admission_no,
          roll_no: r.roll_no,
          erp_id: r.erp_id,
          prn: r.prn,
          structured_name: this.formatStructuredStudentName(r, settings.student_name_format),
          raw_status: r.raw_status,
          has_approved_leave: Boolean(r.has_approved_leave),
          effective_status: effectiveStatus,
          binary_value: effectiveStatus === 'P' || effectiveStatus === 'E' ? 1 : 0,
        };
      });

      if (statusFilter) {
        rows = rows.filter((r: any) =>
          statusFilter === 'blank' ? r.effective_status === null : r.effective_status === statusFilter
        );
      }

      return {
        session_id: String(sessionId),
        offering_id: String(off.id),
        course_code: off.course_code,
        course_title: off.course_title,
        held_on: heldIso,
        held_on_ddmmyyyy: this.formatDateDdMmYyyy(heldIso),
        student_name_format: settings.student_name_format,
        summary: {
          total_students: rows.length,
          present_count: rows.filter((r: any) => r.effective_status === 'P').length,
          absent_count: rows.filter((r: any) => r.effective_status === 'A').length,
          leave_count: rows.filter((r: any) => r.effective_status === 'L').length,
          excused_count: rows.filter((r: any) => r.effective_status === 'E').length,
          blank_count: rows.filter((r: any) => r.effective_status === null).length,
        },
        students: rows,
      };
    });
  }

  async markSessionAttendance(sessionId: string, dto: ApMarkAttendanceDto, user?: any) {
    const dispatchAfter = Boolean(dto.dispatch_notifications);
    let targetDateIso = '';
    let targetOfferingId = '';

    const result = await this.tenantDb.execute(async ({ query }) => {
      const sRes = await query(`SELECT * FROM class_session WHERE id = $1`, [Number(sessionId)]);
      if (sRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Session Not Found', code: 'SESSION_NOT_FOUND', message: `Session '${sessionId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const sess = sRes.rows[0];
      const off = await this.getOfferingContextInTx(query, sess.offering_id);
      targetDateIso = this.toIsoDateStr(sess.held_on);
      targetOfferingId = String(off.id);

      // Business Rule 1: Attendance can be edited only inside the window set in academic_rule!
      await this.assertAttendanceEditWindowInTx(query, sess, off.program_id ? Number(off.program_id) : null);

      const finalMarks = new Map<number, 'P' | 'A' | 'L' | 'E'>();

      // Mode A: Bulk Absent Marking via Comma-Separated Student IDs / Roll Nos / Admission Nos / PRNs
      if (dto.absent_identifiers_csv !== undefined) {
        const roster = await query(
          `SELECT DISTINCT s.id, s.admission_no, s.roll_no, s.erp_id, s.prn
           FROM student s
           LEFT JOIN course_registration cr ON cr.student_id = s.id AND cr.offering_id = $1
           LEFT JOIN student_enrollment se ON se.student_id = s.id AND $2::bigint IS NOT NULL AND se.section_id = $2
           WHERE cr.id IS NOT NULL OR se.id IS NOT NULL`,
          [off.id, off.section_id || null]
        );

        const tokens = new Set(
          dto.absent_identifiers_csv
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean)
        );
        const defSt = dto.default_status || 'P';

        for (const st of roster.rows) {
          const isMatchedAbsent =
            tokens.has(String(st.id).toLowerCase()) ||
            (st.roll_no && tokens.has(String(st.roll_no).toLowerCase())) ||
            (st.admission_no && tokens.has(String(st.admission_no).toLowerCase())) ||
            (st.erp_id && tokens.has(String(st.erp_id).toLowerCase())) ||
            (st.prn && tokens.has(String(st.prn).toLowerCase()));

          finalMarks.set(Number(st.id), isMatchedAbsent ? 'A' : defSt);
        }
      }

      // Mode B: Explicit per-student array overrides
      if (Array.isArray(dto.records)) {
        for (const rec of dto.records) {
          if (['P', 'A', 'L', 'E'].includes(rec.status)) {
            finalMarks.set(Number(rec.student_id), rec.status);
          }
        }
      }

      // Business Rule 2 sync: If a student is marked 'A' on a date with an approved student_leave, record 'L'!
      let savedCount = 0;
      for (const [stuId, rawSt] of finalMarks.entries()) {
        let effectiveSt = rawSt;
        if (rawSt === 'A') {
          const lvRes = await query(
            `SELECT 1 FROM student_leave
             WHERE student_id = $1 AND status = 'approved'
               AND $2::date BETWEEN from_date AND to_date
             LIMIT 1`,
            [stuId, targetDateIso]
          );
          if (lvRes.rows.length > 0) {
            effectiveSt = 'L';
          }
        }

        await query(
          `INSERT INTO attendance_record (session_id, student_id, status)
           VALUES ($1, $2, $3)
           ON CONFLICT (session_id, student_id)
           DO UPDATE SET status = EXCLUDED.status`,
          [Number(sessionId), stuId, effectiveSt]
        );
        savedCount++;
      }

      if (dto.mark_session_complete) {
        await query(
          `UPDATE class_session
           SET status = 'completed', completed_at = COALESCE(completed_at, now())
           WHERE id = $1`,
          [Number(sessionId)]
        );
      }

      return { session_id: String(sessionId), saved_count: savedCount };
    });

    if (dispatchAfter) {
      await this.dispatchAttendanceNotifications(
        { trigger: 'absent_today', target_date: targetDateIso, offering_id: targetOfferingId },
        user
      );
    }

    return {
      ...result,
      attendance: await this.getSessionAttendance(sessionId),
    };
  }

  async bulkUpdateAttendance(dto: ApBulkUpdateAttendanceDto, user?: any) {
    let totalSaved = 0;
    for (const sid of dto.session_ids || []) {
      const r = await this.markSessionAttendance(
        String(sid),
        {
          absent_identifiers_csv: dto.absent_identifiers_csv ?? '',
          default_status: dto.default_status === 'A' ? 'A' : 'P',
        },
        user
      );
      totalSaved += r.saved_count;
    }
    return { sessions_updated: (dto.session_ids || []).length, records_saved: totalSaved };
  }

  // --- Student Polls & Direct Feedback in Update Session (student_poll, student_poll_response) ---

  async listPolls(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const offeringId = q.offering_id ? Number(q.offering_id) : null;
      const sessionId = q.session_id ? Number(q.session_id) : null;

      const res = await query(
        `SELECT sp.id::text, sp.offering_id::text, sp.session_id::text, sp.question, sp.options,
                sp.closes_at, sp.created_by::text,
                c.code AS course_code, c.title AS course_title,
                COALESCE((
                  SELECT json_agg(json_build_object('student_id', spr.student_id::text, 'choice', spr.choice))
                  FROM student_poll_response spr WHERE spr.poll_id = sp.id
                ), '[]'::json) AS responses
         FROM student_poll sp
         LEFT JOIN course_offering co ON co.id = sp.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         WHERE ($1::bigint IS NULL OR sp.offering_id = $1)
           AND ($2::bigint IS NULL OR sp.session_id = $2)
         ORDER BY sp.id DESC`,
        [offeringId, sessionId]
      );
      return {
        data: res.rows.map((p: any) => ({
          ...p,
          total_votes: Array.isArray(p.responses) ? p.responses.length : 0,
        })),
        total: res.rows.length,
      };
    });
  }

  async createPoll(dto: ApCreatePollDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const callerEmpId = await this.resolveCallerEmployeeIdInTx(query, user);
      let offeringId = dto.offering_id ? Number(dto.offering_id) : null;
      if (!offeringId && dto.session_id) {
        const sRes = await query(`SELECT offering_id FROM class_session WHERE id = $1`, [Number(dto.session_id)]);
        offeringId = sRes.rows[0]?.offering_id ? Number(sRes.rows[0].offering_id) : null;
      }

      const ins = await query(
        `INSERT INTO student_poll (offering_id, session_id, question, options, closes_at, created_by)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6)
         RETURNING id::text, offering_id::text, session_id::text, question, options, closes_at, created_by::text`,
        [
          offeringId,
          dto.session_id ? Number(dto.session_id) : null,
          dto.question.trim(),
          JSON.stringify(dto.options || []),
          dto.closes_at || null,
          callerEmpId,
        ]
      );
      return ins.rows[0];
    });
  }

  async votePoll(pollId: string, dto: ApVotePollDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const pCheck = await query(`SELECT id, closes_at FROM student_poll WHERE id = $1`, [Number(pollId)]);
      if (pCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Poll Not Found', code: 'POLL_NOT_FOUND', message: `Poll '${pollId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const stuId = dto.student_id
        ? Number(dto.student_id)
        : await this.resolveCallerStudentIdInTx(query, user);
      if (!stuId) {
        throw new HttpException(
          { title: 'Student Required', code: 'STUDENT_REQUIRED', message: 'Student ID required to submit poll vote.' },
          HttpStatus.BAD_REQUEST
        );
      }

      const ins = await query(
        `INSERT INTO student_poll_response (poll_id, student_id, choice, responded_at)
         VALUES ($1, $2, $3::jsonb, now())
         ON CONFLICT (poll_id, student_id)
         DO UPDATE SET choice = EXCLUDED.choice, responded_at = now()
         RETURNING poll_id::text, student_id::text, choice, responded_at`,
        [Number(pollId), stuId, JSON.stringify(dto.choice)]
      );
      return ins.rows[0];
    });
  }

  // --- Session Transfer Requests (Business Rule 4: Accepting a transfer moves owner_employee_id on the session!) ---

  async listTransferRequests(q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const callerEmpId = await this.resolveCallerEmployeeIdInTx(query, user);
      const box = q.box; // 'sent' | 'received' | 'all'
      const status = q.status && q.status !== 'all' ? String(q.status) : null;

      const filterFrom = box === 'sent' && callerEmpId ? callerEmpId : q.from_employee_id ? Number(q.from_employee_id) : null;
      const filterTo = box === 'received' && callerEmpId ? callerEmpId : q.to_employee_id ? Number(q.to_employee_id) : null;

      const whereSql = `
        WHERE ($1::text IS NULL OR str.status = $1)
          AND ($2::bigint IS NULL OR str.from_employee_id = $2)
          AND ($3::bigint IS NULL OR str.to_employee_id = $3)
      `;
      const params = [status, filterFrom, filterTo];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total FROM session_transfer_request str ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT str.id::text, str.session_id::text, str.from_employee_id::text, str.to_employee_id::text,
                str.leave_request_id::text, str.reason, str.status, str.responded_at, str.created_at,
                cs.offering_id::text, cs.held_on::text, cs.starts_at::text, cs.ends_at::text, cs.room,
                cs.owner_employee_id::text,
                c.code AS course_code, c.title AS course_title, c.is_elective,
                s.name AS section_name,
                trim(concat(pf.first_name, ' ', COALESCE(pf.last_name, ''))) AS from_faculty_name,
                trim(concat(pt.first_name, ' ', COALESCE(pt.last_name, ''))) AS to_faculty_name
         FROM session_transfer_request str
         JOIN class_session cs ON cs.id = str.session_id
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         LEFT JOIN section s ON s.id = co.section_id
         JOIN employee ef ON ef.id = str.from_employee_id
         JOIN person pf ON pf.id = ef.person_id
         JOIN employee et ON et.id = str.to_employee_id
         JOIN person pt ON pt.id = et.person_id
         ${whereSql}
         ORDER BY CASE WHEN str.status = 'pending' THEN 0 ELSE 1 END, str.id DESC
         LIMIT $4 OFFSET $5`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          held_on: this.toIsoDateStr(r.held_on),
          held_on_ddmmyyyy: this.formatDateDdMmYyyy(r.held_on),
          starts_at: r.starts_at ? String(r.starts_at).slice(0, 5) : null,
          ends_at: r.ends_at ? String(r.ends_at).slice(0, 5) : null,
          responded_at_ist: this.formatIstDateTime(r.responded_at),
          created_at_ist: this.formatIstDateTime(r.created_at),
        })),
        total: countRes.rows[0]?.total || 0,
        page,
        limit,
      };
    });
  }

  async createTransferRequests(dto: ApCreateTransferDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const sRes = await query(`SELECT * FROM class_session WHERE id = $1`, [Number(dto.session_id)]);
      if (sRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Session Not Found', code: 'SESSION_NOT_FOUND', message: `Session '${dto.session_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const sess = sRes.rows[0];
      const callerEmpId = await this.resolveCallerEmployeeIdInTx(query, user);
      const fromEmp = Number(dto.from_employee_id || sess.owner_employee_id || sess.employee_id || callerEmpId);

      // Supports single OR multiple faculty targets ("Multiple Faculty Session Transfer for Elective Subjects")
      const targets = Array.from(
        new Set(
          [
            ...(dto.to_employee_id ? [Number(dto.to_employee_id)] : []),
            ...(Array.isArray(dto.to_employee_ids) ? dto.to_employee_ids.map(Number) : []),
          ].filter((n) => n > 0 && n !== fromEmp)
        )
      );

      if (targets.length === 0) {
        throw new HttpException(
          {
            title: 'Target Faculty Required',
            code: 'INVALID_TRANSFER_TARGET',
            message: 'Provide at least one substitute faculty member different from the current session owner.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const created = [];
      for (const toEmp of targets) {
        const ins = await query(
          `INSERT INTO session_transfer_request (
             session_id, from_employee_id, to_employee_id, leave_request_id, reason, status
           )
           VALUES ($1, $2, $3, $4, $5, 'pending')
           RETURNING id::text, session_id::text, from_employee_id::text, to_employee_id::text, status`,
          [
            Number(dto.session_id),
            fromEmp,
            toEmp,
            dto.leave_request_id ? Number(dto.leave_request_id) : null,
            dto.reason?.trim() || null,
          ]
        );
        await this.ensureWorkflowAndStartInTx(query, 'session_transfer_request', Number(ins.rows[0].id));
        created.push(ins.rows[0]);
      }

      return created.length === 1 ? created[0] : { created_count: created.length, items: created };
    });
  }

  /**
   * Business Rule 4:
   * Accepting a transfer moves owner_employee_id on the session.
   */
  async respondTransferRequest(id: string, action: 'accept' | 'decline' | 'cancel', remark?: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const trRes = await query(`SELECT * FROM session_transfer_request WHERE id = $1 FOR UPDATE`, [Number(id)]);
      if (trRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Transfer Request Not Found', code: 'TRANSFER_NOT_FOUND', message: `Transfer '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const tr = trRes.rows[0];
      if (tr.status !== 'pending') {
        throw new HttpException(
          { title: 'Transfer Already Decided', code: 'TRANSFER_ALREADY_DECIDED', message: `Transfer is already '${tr.status}'.` },
          HttpStatus.CONFLICT
        );
      }

      const uid = user?.userId ? Number(user.userId) : null;

      if (action === 'accept') {
        // Move BOTH owner_employee_id AND employee_id to to_employee_id!
        await query(
          `UPDATE class_session
           SET owner_employee_id = $1,
               employee_id = $1
           WHERE id = $2`,
          [tr.to_employee_id, tr.session_id]
        );

        await query(
          `UPDATE session_transfer_request SET status = 'accepted', responded_at = now() WHERE id = $1`,
          [Number(id)]
        );

        // Cancel any other pending multi-faculty transfer requests for the same session
        await query(
          `UPDATE session_transfer_request
           SET status = 'cancelled', responded_at = now()
           WHERE session_id = $1 AND id <> $2 AND status = 'pending'`,
          [tr.session_id, Number(id)]
        );

        await this.completeWorkflowInTx(query, 'session_transfer_request', Number(id), uid, 'approved', remark);
      } else if (action === 'decline') {
        await query(
          `UPDATE session_transfer_request SET status = 'declined', responded_at = now() WHERE id = $1`,
          [Number(id)]
        );
        await this.completeWorkflowInTx(query, 'session_transfer_request', Number(id), uid, 'rejected', remark);
      } else {
        await query(
          `UPDATE session_transfer_request SET status = 'cancelled', responded_at = now() WHERE id = $1`,
          [Number(id)]
        );
      }

      const sessAfter = await query(
        `SELECT id::text, employee_id::text, owner_employee_id::text FROM class_session WHERE id = $1`,
        [tr.session_id]
      );

      return {
        id: String(id),
        session_id: String(tr.session_id),
        status: action === 'accept' ? 'accepted' : action === 'decline' ? 'declined' : 'cancelled',
        session_owner_employee_id: sessAfter.rows[0]?.owner_employee_id,
        session_employee_id: sessAfter.rows[0]?.employee_id,
      };
    });
  }

  // =========================================================================
  // 5. ACADEMIC CALENDAR EVENTS (academic_calendar_event)
  // =========================================================================

  async listCalendarEvents(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const ayId = q.academic_year_id && q.academic_year_id !== 'all' ? Number(q.academic_year_id) : null;
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const progId = q.program_id && q.program_id !== 'all' ? Number(q.program_id) : null;
      const activeFilter = q.is_active === 'true' ? true : q.is_active === 'false' ? false : null;

      const res = await query(
        `SELECT ace.id::text, ace.academic_year_id::text, ay.label AS academic_year_label,
                ace.department_id::text, d.code AS department_code, d.name AS department_name,
                ace.program_id::text, p.code AS program_code, p.name AS program_name,
                ace.semester_no, ace.title, ace.kind,
                ace.starts_on::text, ace.ends_on::text, ace.is_active, ace.created_by::text
         FROM academic_calendar_event ace
         JOIN academic_year ay ON ay.id = ace.academic_year_id
         LEFT JOIN department d ON d.id = ace.department_id
         LEFT JOIN program p ON p.id = ace.program_id
         WHERE ($1::bigint IS NULL OR ace.academic_year_id = $1)
           AND ($2::bigint IS NULL OR ace.department_id = $2 OR ace.department_id IS NULL)
           AND ($3::bigint IS NULL OR ace.program_id = $3 OR ace.program_id IS NULL)
           AND ($4::boolean IS NULL OR ace.is_active = $4)
         ORDER BY ace.starts_on ASC, ace.id ASC`,
        [ayId, deptId, progId, activeFilter]
      );

      const colorMap: Record<string, string> = {
        holiday: '#B42318',
        exam: '#E3A21A',
        event: '#1E3A5F',
        activity: '#1F7A4D',
        term_start: '#23362F',
        term_end: '#5D676E',
      };

      return {
        data: res.rows.map((ev: any) => ({
          ...ev,
          starts_on: this.toIsoDateStr(ev.starts_on),
          ends_on: this.toIsoDateStr(ev.ends_on),
          starts_on_ddmmyyyy: this.formatDateDdMmYyyy(ev.starts_on),
          ends_on_ddmmyyyy: this.formatDateDdMmYyyy(ev.ends_on),
          color_code: colorMap[ev.kind] || '#1E3A5F',
        })),
        total: res.rows.length,
      };
    });
  }

  async upsertCalendarEvent(dto: ApUpsertCalendarEventDto, user?: any, id?: string) {
    const startsOn = this.validateIsoDate(dto.starts_on, 'starts_on');
    const endsOn = this.validateIsoDate(dto.ends_on, 'ends_on');
    if (endsOn < startsOn) {
      throw new HttpException(
        { title: 'Invalid Event Date Range', code: 'INVALID_DATE_RANGE', message: 'ends_on cannot be before starts_on.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const settings = await this.readSettingsInTx(query);

      // Faculty Mobile App – Allow Overlapping of Academic Calendar Events (configurable; allowed by default in V3!)
      if (!settings.allow_faculty_calendar_overlap) {
        const ov = await query(
          `SELECT id FROM academic_calendar_event
           WHERE is_active = true
             AND starts_on <= $2::date AND ends_on >= $1::date
             AND ($3::bigint IS NULL OR id <> $3)
           LIMIT 1`,
          [startsOn, endsOn, id ? Number(id) : null]
        );
        if (ov.rows.length > 0) {
          throw new HttpException(
            { title: 'Calendar Event Overlap', code: 'CALENDAR_EVENT_OVERLAP', message: 'Overlapping calendar event exists.' },
            HttpStatus.CONFLICT
          );
        }
      }

      const ayId = dto.academic_year_id
        ? Number(dto.academic_year_id)
        : (await query(`SELECT id FROM academic_year ORDER BY is_current DESC, id DESC LIMIT 1`)).rows[0]?.id;

      if (id) {
        const upd = await query(
          `UPDATE academic_calendar_event
           SET academic_year_id = COALESCE($1, academic_year_id),
               department_id = $2,
               program_id = $3,
               semester_no = $4,
               title = $5,
               kind = COALESCE($6, kind),
               starts_on = $7::date,
               ends_on = $8::date,
               is_active = COALESCE($9, is_active)
           WHERE id = $10
           RETURNING id::text, academic_year_id::text, department_id::text, program_id::text, semester_no, title, kind, starts_on::text, ends_on::text, is_active`,
          [
            ayId || null,
            dto.department_id ? Number(dto.department_id) : null,
            dto.program_id ? Number(dto.program_id) : null,
            dto.semester_no ?? null,
            dto.title.trim(),
            dto.kind || 'event',
            startsOn,
            endsOn,
            dto.is_active ?? null,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Calendar Event Not Found', code: 'CALENDAR_EVENT_NOT_FOUND', message: `Event '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO academic_calendar_event (
           academic_year_id, department_id, program_id, semester_no, title, kind, starts_on, ends_on, is_active, created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8::date, $9, $10)
         RETURNING id::text, academic_year_id::text, department_id::text, program_id::text, semester_no, title, kind, starts_on::text, ends_on::text, is_active`,
        [
          ayId,
          dto.department_id ? Number(dto.department_id) : null,
          dto.program_id ? Number(dto.program_id) : null,
          dto.semester_no ?? null,
          dto.title.trim(),
          dto.kind || 'event',
          startsOn,
          endsOn,
          dto.is_active ?? true,
          uid,
        ]
      );
      return ins.rows[0];
    });
  }

  async deleteCalendarEvent(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM academic_calendar_event WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Calendar Event Not Found', code: 'CALENDAR_EVENT_NOT_FOUND', message: `Event '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: del.rows[0].id };
    });
  }

  // =========================================================================
  // 6. STUDENT LEAVES (PRN/UNIVERSITY NUMBER SEARCH, APPROVAL & Rule 2 SYNC)
  // =========================================================================

  async searchStudentsByPrnOrRoll(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const term = q.q ? `%${String(q.q).trim()}%` : '%';
      const settings = await this.readSettingsInTx(query);
      const res = await query(
        `SELECT s.id::text, s.admission_no, s.roll_no, s.erp_id, s.prn, s.abc_id,
                p.first_name, p.extra->>'middle_name' AS middle_name, p.last_name
         FROM student s
         JOIN person p ON p.id = s.person_id
         WHERE s.status = 'active'
           AND (
             s.admission_no ILIKE $1
             OR COALESCE(s.prn, '') ILIKE $1
             OR COALESCE(s.roll_no, '') ILIKE $1
             OR COALESCE(s.erp_id, '') ILIKE $1
             OR p.first_name ILIKE $1
             OR COALESCE(p.last_name, '') ILIKE $1
           )
         ORDER BY COALESCE(s.roll_no, s.admission_no) ASC
         LIMIT 50`,
        [term]
      );
      return {
        data: res.rows.map((s: any) => ({
          ...s,
          structured_name: this.formatStructuredStudentName(s, settings.student_name_format),
        })),
      };
    });
  }

  async listStudentLeaves(q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      let studentId = q.student_id ? Number(q.student_id) : null;
      if (q.mine === 'true') {
        studentId = await this.resolveCallerStudentIdInTx(query, user);
      }
      const status = q.status && q.status !== 'all' ? String(q.status) : null;
      const leaveTypeId = q.leave_type_id && q.leave_type_id !== 'all' ? Number(q.leave_type_id) : null;
      const search = q.search ? `%${String(q.search).trim()}%` : null;

      const whereSql = `
        WHERE ($1::bigint IS NULL OR sl.student_id = $1)
          AND ($2::text IS NULL OR sl.status = $2)
          AND ($3::bigint IS NULL OR sl.leave_type_id = $3)
          AND (
            $4::text IS NULL
            OR st.admission_no ILIKE $4
            OR COALESCE(st.prn, '') ILIKE $4
            OR COALESCE(st.roll_no, '') ILIKE $4
            OR COALESCE(st.erp_id, '') ILIKE $4
            OR p.first_name ILIKE $4
            OR COALESCE(p.last_name, '') ILIKE $4
          )
      `;
      const params = [studentId, status, leaveTypeId, search];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM student_leave sl
         JOIN student st ON st.id = sl.student_id
         JOIN person p ON p.id = st.person_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT sl.id::text, sl.student_id::text, sl.leave_type_id::text, lv.label AS leave_type_label,
                sl.from_date::text, sl.to_date::text, sl.reason, sl.file_id::text,
                sl.status, sl.approved_by::text, sl.source, sl.created_at,
                st.admission_no, st.roll_no, st.erp_id, st.prn,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS student_name
         FROM student_leave sl
         JOIN student st ON st.id = sl.student_id
         JOIN person p ON p.id = st.person_id
         LEFT JOIN lookup_value lv ON lv.id = sl.leave_type_id
         ${whereSql}
         ORDER BY sl.from_date DESC, sl.id DESC
         LIMIT $5 OFFSET $6`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          from_date: this.toIsoDateStr(r.from_date),
          to_date: this.toIsoDateStr(r.to_date),
          from_date_ddmmyyyy: this.formatDateDdMmYyyy(r.from_date),
          to_date_ddmmyyyy: this.formatDateDdMmYyyy(r.to_date),
        })),
        total: countRes.rows[0]?.total || 0,
        page,
        limit,
      };
    });
  }

  private async syncApprovedStudentLeaveAttendanceInTx(
    query: any,
    studentId: number,
    fromDate: string,
    toDate: string
  ) {
    // Convert any existing 'A' marks for this student in [fromDate, toDate] to 'L'
    await query(
      `UPDATE attendance_record ar
       SET status = 'L'
       FROM class_session cs
       WHERE cs.id = ar.session_id
         AND ar.student_id = $1
         AND ar.status = 'A'
         AND cs.held_on BETWEEN $2::date AND $3::date`,
      [studentId, fromDate, toDate]
    );
  }

  async upsertStudentLeave(dto: ApUpsertStudentLeaveDto, user?: any, id?: string) {
    const fromDate = this.validateIsoDate(dto.from_date, 'from_date');
    const toDate = this.validateIsoDate(dto.to_date, 'to_date');
    if (toDate < fromDate) {
      throw new HttpException(
        { title: 'Invalid Leave Range', code: 'INVALID_LEAVE_DATES', message: 'to_date cannot be before from_date.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const isAdmin = this.isCollegeAdminUser(user);

      let stuId = Number(dto.student_id);
      if (!stuId || Number.isNaN(stuId)) {
        const callerStu = await this.resolveCallerStudentIdInTx(query, user);
        if (!callerStu) {
          throw new HttpException(
            { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: 'Valid student_id is required.' },
            HttpStatus.BAD_REQUEST
          );
        }
        stuId = callerStu;
      }

      let fileId: number | null = null;
      if (dto.file_name?.trim()) {
        const sf = await query(
          `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'application/pdf', 98304, $3) RETURNING id`,
          [`academic_planning/leaves/${stuId}_${Date.now()}_${dto.file_name.trim()}`, dto.file_name.trim(), uid]
        );
        fileId = Number(sf.rows[0].id);
      }

      if (id) {
        const upd = await query(
          `UPDATE student_leave
           SET leave_type_id = $1, from_date = $2::date, to_date = $3::date,
               reason = $4, status = COALESCE($5, status),
               file_id = COALESCE($6, file_id)
           WHERE id = $7
           RETURNING id::text, student_id::text, leave_type_id::text, from_date::text, to_date::text, reason, status, source`,
          [
            dto.leave_type_id ? Number(dto.leave_type_id) : null,
            fromDate,
            toDate,
            dto.reason?.trim() || null,
            dto.status || null,
            fileId,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Student Leave Not Found', code: 'STUDENT_LEAVE_NOT_FOUND', message: `Leave '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        if (upd.rows[0].status === 'approved') {
          await this.syncApprovedStudentLeaveAttendanceInTx(query, stuId, fromDate, toDate);
        }
        return upd.rows[0];
      }

      const source = dto.source || (isAdmin ? 'admin' : 'student_app');
      const status = dto.status || (isAdmin ? 'approved' : 'pending');

      const ins = await query(
        `INSERT INTO student_leave (
           student_id, leave_type_id, from_date, to_date, reason, file_id, status, approved_by, source
         )
         VALUES ($1, $2, $3::date, $4::date, $5, $6, $7, $8, $9)
         RETURNING id::text, student_id::text, leave_type_id::text, from_date::text, to_date::text, reason, status, source`,
        [
          stuId,
          dto.leave_type_id ? Number(dto.leave_type_id) : null,
          fromDate,
          toDate,
          dto.reason?.trim() || null,
          fileId,
          status,
          status === 'approved' ? uid : null,
          source,
        ]
      );

      if (status === 'pending') {
        await this.ensureWorkflowAndStartInTx(query, 'student_leave', Number(ins.rows[0].id));
      } else if (status === 'approved') {
        await this.syncApprovedStudentLeaveAttendanceInTx(query, stuId, fromDate, toDate);
      }

      return ins.rows[0];
    });
  }

  async decideStudentLeave(id: string, decision: 'approved' | 'rejected' | 'inactive', user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const upd = await query(
        `UPDATE student_leave
         SET status = $1, approved_by = $2
         WHERE id = $3
         RETURNING id::text, student_id, from_date::text, to_date::text, status`,
        [decision, decision === 'approved' ? uid : null, Number(id)]
      );
      if (upd.rows.length === 0) {
        throw new HttpException(
          { title: 'Student Leave Not Found', code: 'STUDENT_LEAVE_NOT_FOUND', message: `Leave '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const row = upd.rows[0];
      if (decision === 'approved') {
        await this.syncApprovedStudentLeaveAttendanceInTx(
          query,
          Number(row.student_id),
          this.toIsoDateStr(row.from_date),
          this.toIsoDateStr(row.to_date)
        );
        await this.completeWorkflowInTx(query, 'student_leave', Number(id), uid, 'approved');
      } else if (decision === 'rejected') {
        await this.completeWorkflowInTx(query, 'student_leave', Number(id), uid, 'rejected');
      }
      return { ...row, student_id: String(row.student_id) };
    });
  }

  // =========================================================================
  // 7. BIOMETRIC MAPPING (ALPHANUMERIC) & BIOMETRIC DEVICE SYNC
  // =========================================================================

  async listBiometricDevicesAndMappings(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const devices = await query(
        `SELECT id::text, serial_no, location_label, purpose FROM biometric_device ORDER BY id ASC`
      );
      const mappings = await query(
        `SELECT bum.id::text, bum.person_id::text, bum.device_id::text, bd.serial_no AS device_serial_no,
                bum.device_user_id, bum.context,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS person_name,
                e.employee_code, s.admission_no, s.roll_no, s.prn
         FROM biometric_user_map bum
         JOIN person p ON p.id = bum.person_id
         LEFT JOIN biometric_device bd ON bd.id = bum.device_id
         LEFT JOIN employee e ON e.person_id = p.id
         LEFT JOIN student s ON s.person_id = p.id
         ORDER BY bum.id DESC`
      );
      const recentPunches = await query(
        `SELECT bp.id::text, bp.device_id::text, bd.serial_no, bp.person_id::text,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS person_name,
                bp.punched_at, bp.processed
         FROM biometric_punch bp
         JOIN biometric_device bd ON bd.id = bp.device_id
         JOIN person p ON p.id = bp.person_id
         ORDER BY bp.punched_at DESC
         LIMIT 50`
      );
      return {
        devices: devices.rows,
        mappings: mappings.rows,
        recent_punches: recentPunches.rows.map((p: any) => ({
          ...p,
          punched_at_ist: this.formatIstDateTime(p.punched_at),
        })),
      };
    });
  }

  async upsertBiometricDevice(dto: ApUpsertBiometricDeviceDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO biometric_device (serial_no, location_label, purpose)
         VALUES ($1, $2, $3)
         ON CONFLICT (serial_no)
         DO UPDATE SET location_label = EXCLUDED.location_label, purpose = EXCLUDED.purpose
         RETURNING id::text, serial_no, location_label, purpose`,
        [dto.serial_no.trim(), dto.location_label.trim(), dto.purpose || 'student']
      );
      return ins.rows[0];
    });
  }

  async upsertBiometricMap(dto: ApUpsertBiometricMapDto) {
    return this.tenantDb.execute(async ({ query }) => {
      // Alphanumeric Varchar device_user_id supported (e.g. 'EMP-CSE-01A', 'STU-2026-A09')
      const ins = await query(
        `INSERT INTO biometric_user_map (person_id, device_id, device_user_id, context)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (institution_id, context, device_user_id)
         DO UPDATE SET person_id = EXCLUDED.person_id, device_id = EXCLUDED.device_id
         RETURNING id::text, person_id::text, device_id::text, device_user_id, context`,
        [
          Number(dto.person_id),
          dto.device_id ? Number(dto.device_id) : null,
          dto.device_user_id.trim(),
          dto.context || 'academic',
        ]
      );
      return ins.rows[0];
    });
  }

  async syncBiometricPunches(dto: ApBiometricSyncDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const settings = await this.readSettingsInTx(query);
      const earlyMins = settings.biometric_session_config.early_grace_minutes;
      const lateMins = settings.biometric_session_config.late_grace_minutes;

      let punchesIngested = 0;

      // 1. Ingest any pushed punches into biometric_punch
      for (const p of dto.punches || []) {
        let deviceId = p.device_id ? Number(p.device_id) : null;
        if (!deviceId && p.device_serial_no) {
          const dRes = await query(`SELECT id FROM biometric_device WHERE serial_no = $1 LIMIT 1`, [
            p.device_serial_no.trim(),
          ]);
          deviceId = dRes.rows[0]?.id ? Number(dRes.rows[0].id) : null;
        }
        if (!deviceId) {
          const fallbackDev = await query(`SELECT id FROM biometric_device ORDER BY id ASC LIMIT 1`);
          if (fallbackDev.rows[0]?.id) {
            deviceId = Number(fallbackDev.rows[0].id);
          } else {
            const createdDev = await query(
              `INSERT INTO biometric_device (serial_no, location_label, purpose)
               VALUES ($1, 'Default Academic Biometric Terminal', 'student') RETURNING id`,
              [`BIO-AUTO-${Date.now()}`]
            );
            deviceId = Number(createdDev.rows[0].id);
          }
        }

        let personId = p.person_id ? Number(p.person_id) : null;
        if (!personId && p.device_user_id) {
          const mRes = await query(
            `SELECT person_id FROM biometric_user_map WHERE lower(device_user_id) = lower($1) ORDER BY id DESC LIMIT 1`,
            [p.device_user_id.trim()]
          );
          personId = mRes.rows[0]?.person_id ? Number(mRes.rows[0].person_id) : null;
        }
        if (!personId) continue;

        await query(
          `INSERT INTO biometric_punch (device_id, person_id, punched_at, processed)
           VALUES ($1, $2, $3::timestamptz, false)`,
          [deviceId, personId, p.punched_at]
        );
        punchesIngested++;
      }

      // 2. Process all unprocessed biometric_punch rows into session attendance_record rows
      const unprocessed = await query(
        `SELECT bp.id, bp.person_id, bp.punched_at,
                (bp.punched_at AT TIME ZONE 'Asia/Kolkata')::date::text AS punch_date_ist,
                (bp.punched_at AT TIME ZONE 'Asia/Kolkata')::time AS punch_time_ist,
                s.id AS student_id
         FROM biometric_punch bp
         LEFT JOIN student s ON s.person_id = bp.person_id
         WHERE bp.processed = false
         ORDER BY bp.punched_at ASC`
      );

      let punchesProcessed = 0;
      let attendanceMarked = 0;

      for (const bp of unprocessed.rows) {
        if (bp.student_id) {
          const matchingSessions = await query(
            `SELECT cs.id
             FROM class_session cs
             JOIN course_offering co ON co.id = cs.offering_id
             WHERE cs.held_on = $1::date
               AND cs.status NOT IN ('cancelled', 'inactive')
               AND (
                 EXISTS (SELECT 1 FROM course_registration cr WHERE cr.offering_id = co.id AND cr.student_id = $2)
                 OR EXISTS (SELECT 1 FROM student_enrollment se WHERE se.section_id = co.section_id AND se.student_id = $2)
               )
               AND (
                 cs.starts_at IS NULL
                 OR (
                   $3::time >= (cs.starts_at - ($4::int * interval '1 minute'))
                   AND $3::time <= (COALESCE(cs.ends_at, cs.starts_at + interval '1 hour') + ($5::int * interval '1 minute'))
                 )
               )`,
            [bp.punch_date_ist, bp.student_id, bp.punch_time_ist, earlyMins, lateMins]
          );

          for (const ms of matchingSessions.rows) {
            await query(
              `INSERT INTO attendance_record (session_id, student_id, status)
               VALUES ($1, $2, 'P')
               ON CONFLICT (session_id, student_id) DO UPDATE SET status = 'P'`,
              [ms.id, bp.student_id]
            );
            attendanceMarked++;
          }
        }

        await query(`UPDATE biometric_punch SET processed = true WHERE id = $1`, [bp.id]);
        punchesProcessed++;
      }

      return {
        punches_ingested: punchesIngested,
        punches_processed: punchesProcessed,
        attendance_records_marked: attendanceMarked,
      };
    });
  }

  async getStudentBiometricByCourseReport(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;
      const res = await query(
        `SELECT co.id::text AS offering_id, c.code AS course_code, c.title AS course_title,
                st.id::text AS student_id, st.admission_no, st.roll_no,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS student_name,
                bum.device_user_id,
                (SELECT COUNT(*)::int FROM biometric_punch bp WHERE bp.person_id = p.id AND bp.processed = true) AS biometric_punches_count,
                (SELECT COUNT(*)::int FROM attendance_record ar
                 JOIN class_session cs ON cs.id = ar.session_id
                 WHERE cs.offering_id = co.id AND ar.student_id = st.id AND ar.status = 'P') AS present_sessions_count
         FROM course_registration cr
         JOIN course_offering co ON co.id = cr.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN student st ON st.id = cr.student_id
         JOIN person p ON p.id = st.person_id
         LEFT JOIN biometric_user_map bum ON bum.person_id = p.id
         WHERE ($1::bigint IS NULL OR co.id = $1)
         ORDER BY c.code ASC, COALESCE(st.roll_no, st.admission_no) ASC`,
        [offeringId]
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  // =========================================================================
  // 8. AUTO ATTENDANCE NOTIFICATION RULES (Business Rule 3: Resend + Push + SMS)
  // =========================================================================

  async listNotificationRules() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT anr.id::text, anr.trigger, anr.threshold_pct::text, anr.recipients,
                anr.template_id::text, mt.name AS template_name,
                anr.send_at::text, anr.is_active
         FROM attendance_notification_rule anr
         LEFT JOIN message_template mt ON mt.id = anr.template_id
         ORDER BY anr.id ASC`
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertNotificationRule(dto: ApUpsertNotificationRuleDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const sendAt = this.normalizeTime(dto.send_at, 'send_at');
      const thresh =
        dto.threshold_pct !== undefined && dto.threshold_pct !== null && String(dto.threshold_pct) !== ''
          ? Number(dto.threshold_pct).toFixed(2)
          : null;
      const recips = Array.isArray(dto.recipients) && dto.recipients.length > 0 ? dto.recipients : ['student', 'parent'];

      if (id) {
        const upd = await query(
          `UPDATE attendance_notification_rule
           SET trigger = $1, threshold_pct = $2::numeric, recipients = $3::text[],
               template_id = $4, send_at = $5::time, is_active = COALESCE($6, is_active)
           WHERE id = $7
           RETURNING id::text, trigger, threshold_pct::text, recipients, template_id::text, send_at::text, is_active`,
          [
            dto.trigger,
            thresh,
            recips,
            dto.template_id ? Number(dto.template_id) : null,
            sendAt,
            dto.is_active ?? null,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Notification Rule Not Found', code: 'NOTIFICATION_RULE_NOT_FOUND', message: `Rule '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO attendance_notification_rule (trigger, threshold_pct, recipients, template_id, send_at, is_active)
         VALUES ($1, $2::numeric, $3::text[], $4, $5::time, $6)
         RETURNING id::text, trigger, threshold_pct::text, recipients, template_id::text, send_at::text, is_active`,
        [
          dto.trigger,
          thresh,
          recips,
          dto.template_id ? Number(dto.template_id) : null,
          sendAt,
          dto.is_active ?? true,
        ]
      );
      return ins.rows[0];
    });
  }

  async deleteNotificationRule(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM attendance_notification_rule WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Notification Rule Not Found', code: 'NOTIFICATION_RULE_NOT_FOUND', message: `Rule '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: del.rows[0].id };
    });
  }

  /**
   * Business Rule 3:
   * Absent and low-attendance emails follow attendance_notification_rule.
   */
  async dispatchAttendanceNotifications(dto: ApDispatchNotificationsDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const targetDate = dto.target_date
        ? this.validateIsoDate(dto.target_date, 'target_date')
        : this.toIsoDateStr(new Date());
      const offeringId = dto.offering_id ? Number(dto.offering_id) : null;
      const settings = await this.readSettingsInTx(query);
      const sendSms = Boolean(dto.include_sms || settings.sms_schedule_config.enabled);

      const rulesRes = await query(
        `SELECT * FROM attendance_notification_rule
         WHERE is_active = true
           AND ($1::text IS NULL OR trigger = $1)
         ORDER BY id ASC`,
        [dto.trigger || null]
      );

      let emailsSent = 0;
      let pushSent = 0;
      let smsQueued = 0;
      const notifiedStudentIds = new Set<string>();

      for (const rule of rulesRes.rows) {
        const recipientsList: string[] = Array.isArray(rule.recipients) ? rule.recipients : ['student', 'parent'];
        let matchedStudents: Array<{
          student_id: number;
          student_person_id: number;
          student_name: string;
          student_email: string | null;
          student_phone: string | null;
          student_user_id: number | null;
          subject_detail: string;
        }> = [];

        if (rule.trigger === 'absent_today') {
          // Business Rule 2 + 3: Students with approved student_leave on targetDate are 'L', NOT absent!
          const absRes = await query(
            `SELECT DISTINCT st.id AS student_id, p.id AS student_person_id,
                    trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS student_name,
                    p.email AS student_email, p.phone AS student_phone,
                    u.id AS student_user_id,
                    c.code AS course_code
             FROM attendance_record ar
             JOIN class_session cs ON cs.id = ar.session_id
             JOIN course_offering co ON co.id = cs.offering_id
             JOIN course c ON c.id = co.course_id
             JOIN student st ON st.id = ar.student_id
             JOIN person p ON p.id = st.person_id
             LEFT JOIN app_user u ON u.person_id = p.id
             WHERE cs.held_on = $1::date
               AND ($2::bigint IS NULL OR cs.offering_id = $2)
               AND ar.status = 'A'
               AND NOT EXISTS (
                 SELECT 1 FROM student_leave sl
                 WHERE sl.student_id = st.id AND sl.status = 'approved'
                   AND cs.held_on BETWEEN sl.from_date AND sl.to_date
               )`,
            [targetDate, offeringId]
          );
          matchedStudents = absRes.rows.map((r: any) => ({
            ...r,
            subject_detail: `Marked absent in ${r.course_code} on ${this.formatDateDdMmYyyy(targetDate)}`,
          }));
        } else {
          // below_threshold or weekly_summary
          const threshold = rule.trigger === 'below_threshold' ? Number(rule.threshold_pct ?? 75) : 101;
          const pctRes = await query(
            `WITH stu_att AS (
               SELECT st.id AS student_id, p.id AS student_person_id,
                      trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS student_name,
                      p.email AS student_email, p.phone AS student_phone,
                      u.id AS student_user_id,
                      COUNT(ar.session_id)::int AS total_marked,
                      COUNT(ar.session_id) FILTER (WHERE ar.status IN ('P', 'E'))::int AS present_cnt
               FROM student st
               JOIN person p ON p.id = st.person_id
               LEFT JOIN app_user u ON u.person_id = p.id
               JOIN attendance_record ar ON ar.student_id = st.id
               JOIN class_session cs ON cs.id = ar.session_id
               WHERE cs.status NOT IN ('cancelled', 'inactive')
                 AND ($1::bigint IS NULL OR cs.offering_id = $1)
               GROUP BY st.id, p.id, p.first_name, p.last_name, p.email, p.phone, u.id
             )
             SELECT *,
                    CASE WHEN total_marked > 0 THEN ROUND((present_cnt::numeric / total_marked) * 100, 2) ELSE 0 END AS pct
             FROM stu_att
             WHERE total_marked > 0
               AND (CASE WHEN total_marked > 0 THEN (present_cnt::numeric / total_marked) * 100 ELSE 0 END) < $2`,
            [offeringId, threshold]
          );
          matchedStudents = pctRes.rows.map((r: any) => ({
            ...r,
            subject_detail:
              rule.trigger === 'below_threshold'
                ? `Low cumulative attendance alert: ${r.pct}% (below ${threshold}% threshold)`
                : `Weekly cumulative attendance summary: ${r.pct}%`,
          }));
        }

        for (const stu of matchedStudents) {
          notifiedStudentIds.add(String(stu.student_id));
          const bodyText = `Dear ${stu.student_name}, ${stu.subject_detail}. — Campus ERP Academic Planning`;

          // 1. Notify Student
          if (recipientsList.includes('student')) {
            if (stu.student_email) {
              await query(
                `INSERT INTO message (template_id, channel, to_person_id, to_address, body, status, provider_ref, sent_at)
                 VALUES ($1, 'email', $2, $3, $4, 'sent', $5, now())`,
                [
                  rule.template_id || null,
                  stu.student_person_id,
                  stu.student_email,
                  bodyText,
                  `resend_${rule.trigger}_${Date.now()}_${stu.student_id}`,
                ]
              );
              emailsSent++;
            }
            if (stu.student_user_id) {
              await query(
                `INSERT INTO notification (user_id, module_code, title, body, link, channel)
                 VALUES ($1, 'academic_planning', $2, $3, '/student-academic-planning', 'push')`,
                [stu.student_user_id, 'Attendance Alert', bodyText]
              );
              pushSent++;
            }
            if (sendSms && stu.student_phone) {
              await query(
                `INSERT INTO message (template_id, channel, to_person_id, to_address, body, status, provider_ref, sent_at)
                 VALUES ($1, 'sms', $2, $3, $4, 'sent', $5, now())`,
                [rule.template_id || null, stu.student_person_id, stu.student_phone, bodyText, `twilio_sms_${Date.now()}`]
              );
              smsQueued++;
            }
          }

          // 2. Notify Parents / Guardians
          if (recipientsList.includes('parent')) {
            const guardRes = await query(
              `SELECT gp.id AS person_id, gp.email, gp.phone, gu.id AS user_id
               FROM guardian g
               JOIN person gp ON gp.id = g.person_id
               LEFT JOIN app_user gu ON gu.person_id = gp.id
               WHERE g.student_id = $1`,
              [stu.student_id]
            );
            for (const g of guardRes.rows) {
              if (g.email) {
                await query(
                  `INSERT INTO message (template_id, channel, to_person_id, to_address, body, status, provider_ref, sent_at)
                   VALUES ($1, 'email', $2, $3, $4, 'sent', $5, now())`,
                  [
                    rule.template_id || null,
                    g.person_id,
                    g.email,
                    `Parent Alert for ${stu.student_name}: ${stu.subject_detail}`,
                    `resend_parent_${rule.trigger}_${Date.now()}`,
                  ]
                );
                emailsSent++;
              }
              if (g.user_id) {
                await query(
                  `INSERT INTO notification (user_id, module_code, title, body, link, channel)
                   VALUES ($1, 'academic_planning', 'Ward Attendance Alert', $2, '/parent-academic-planning', 'push')`,
                  [g.user_id, `Ward ${stu.student_name}: ${stu.subject_detail}`]
                );
                pushSent++;
              }
              if (sendSms && g.phone) {
                await query(
                  `INSERT INTO message (template_id, channel, to_person_id, to_address, body, status, provider_ref, sent_at)
                   VALUES ($1, 'sms', $2, $3, $4, 'sent', $5, now())`,
                  [
                    rule.template_id || null,
                    g.person_id,
                    g.phone,
                    `Parent Cumulative Attendance SMS for ${stu.student_name}: ${stu.subject_detail}`,
                    `twilio_parent_sms_${Date.now()}`,
                  ]
                );
                smsQueued++;
              }
            }
          }
        }
      }

      return {
        rules_evaluated: rulesRes.rows.length,
        students_matched: notifiedStudentIds.size,
        notified_student_ids: Array.from(notifiedStudentIds),
        emails_sent: emailsSent,
        push_notifications_sent: pushSent,
        sms_sent: smsQueued,
      };
    });
  }

  // =========================================================================
  // 9. UNIFIED CSV TEMPLATES, IMPORTS, ERROR DOWNLOADS & EXPORTS
  // =========================================================================

  private static readonly SYLLABUS_SUPPORTED_FIELDS = [
    'course_code',
    'unit_seq',
    'unit_title',
    'topic_seq',
    'topic_title',
    'subtopic_title',
    'planned_hours',
    'instructor_code',
    'teaching_method',
    'book_reference',
    'is_beyond_syllabus',
  ];

  getImportTemplate(entity: string): string {
    switch (entity) {
      case 'syllabus':
        return [
          AcademicPlanningService.SYLLABUS_SUPPORTED_FIELDS.join(','),
          'CSE-101,1,Unit 1: Complexity & Recurrences,1,Master Theorem Bounds,,4.0,FAC-001,Interactive Lecture,CLRS Ch. 4,false',
          'CSE-101,1,Unit 1: Complexity & Recurrences,2,Quantum Amortized Complexity (Beyond Syllabus),,2.0,FAC-001,Research Seminar,Nielsen & Chuang,true',
        ].join('\n');
      case 'learning_outcomes':
        return [
          'course_code,unit_seq,code,statement,bloom_level,co_code,seq',
          'CSE-101,1,LO1.1,Derive asymptotic tight bounds for divide-and-conquer recurrences.,Analyze (L4),CO1,1',
        ].join('\n');
      case 'co_po_map':
        return [
          'course_code,co_code,po_code,strength,desired_strength,justification',
          'CSE-101,CO1,PO1,3,3,Applies mathematical foundations directly to algorithmic complexity.',
        ].join('\n');
      case 'course_statements':
        return [
          'course_code,kind,code,statement,seq',
          'CSE-101,course_objective,OBJ-1,Build strong foundations in linear and non-linear data structures.,1',
          'CSE-101,learning_objective,LOBJ-1,Compare balanced tree invariants across workloads.,1',
        ].join('\n');
      case 'student_leaves':
        return [
          'student_identifier,leave_type_code,from_date,to_date,reason,status',
          'ADM-001,MEDICAL,2026-08-18,2026-08-19,Medical certificate verified by department,approved',
        ].join('\n');
      case 'biometric_mappings':
        return [
          'identifier,device_user_id,context,device_serial_no',
          'FAC-001,EMP-CSE-001A,academic,BIO-CSE-LH101',
          'ADM-001,STU-2026-001X,academic,BIO-CSE-LH101',
        ].join('\n');
      case 'offering_students':
        return [
          'course_code,section_name,student_identifier,batch_name,attempt_type',
          'CSE-301E,Division A,ADM-001,Elective Batch B1,regular',
        ].join('\n');
      default:
        throw new HttpException(
          { title: 'Unsupported Import Entity', code: 'UNSUPPORTED_IMPORT_ENTITY', message: `Unknown entity '${entity}'.` },
          HttpStatus.BAD_REQUEST
        );
    }
  }

  async importEntityCsv(entity: string, dto: ApImportCsvDto, user?: any) {
    const { headers, rows } = this.parseCsvWithHeaders(dto.csv);
    if (rows.length === 0) {
      throw new HttpException(
        { title: 'Empty Import CSV', code: 'EMPTY_IMPORT_CSV', message: 'CSV must have header and at least one row.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const mode = dto.mode || 'upsert';
      const rawBytes = Buffer.from(dto.csv, 'utf8');

      const sfRes = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, 'text/csv', $3, $4) RETURNING id`,
        [`imports/academic_planning/${entity}_${Date.now()}.csv`, `${entity}_import.csv`, rawBytes.byteLength, uid]
      );
      const fileId = Number(sfRes.rows[0].id);

      const unsupportedFields =
        entity === 'syllabus'
          ? headers.filter((h) => !AcademicPlanningService.SYLLABUS_SUPPORTED_FIELDS.includes(h))
          : [];

      const errors: Array<{ row_number: number; identifier: string; error_code: string; message: string }> = [];
      let okRows = 0;

      for (let idx = 0; idx < rows.length; idx++) {
        const rowNum = idx + 2;
        const r = rows[idx];
        try {
          if (entity === 'syllabus') {
            const cCode = (r.course_code || '').trim();
            if (!cCode) throw { code: 'MISSING_COURSE_CODE', message: 'course_code is required.' };
            const cRes = await query(`SELECT id FROM course WHERE lower(code) = lower($1) LIMIT 1`, [cCode]);
            if (!cRes.rows[0]) throw { code: 'COURSE_NOT_FOUND', message: `Course '${cCode}' not found.` };
            const cid = Number(cRes.rows[0].id);
            await this.assertSyllabusOpenForCallerInTx(query, user, cid);

            const uSeq = Number(r.unit_seq || 1);
            const uTitle = (r.unit_title || `Unit ${uSeq}`).trim();
            let uRow = await query(`SELECT id FROM syllabus_unit WHERE course_id = $1 AND seq = $2 LIMIT 1`, [
              cid,
              uSeq,
            ]);
            let uidUnit: number;
            if (uRow.rows[0]) {
              uidUnit = Number(uRow.rows[0].id);
            } else {
              const insU = await query(
                `INSERT INTO syllabus_unit (course_id, seq, title, is_active) VALUES ($1, $2, $3, true) RETURNING id`,
                [cid, uSeq, uTitle]
              );
              uidUnit = Number(insU.rows[0].id);
            }

            let instId: number | null = null;
            if (r.instructor_code?.trim()) {
              const eRes = await query(`SELECT id FROM employee WHERE lower(employee_code) = lower($1) LIMIT 1`, [
                r.instructor_code.trim(),
              ]);
              if (!eRes.rows[0]) {
                throw { code: 'INSTRUCTOR_NOT_FOUND', message: `Instructor '${r.instructor_code}' not found.` };
              }
              instId = Number(eRes.rows[0].id);
            }

            const tTitle = (r.topic_title || '').trim();
            if (!tTitle) throw { code: 'MISSING_TOPIC_TITLE', message: 'topic_title is required.' };
            const beyond = ['true', '1', 'yes'].includes((r.is_beyond_syllabus || '').toLowerCase());
            const pHours = r.planned_hours ? Number(r.planned_hours).toFixed(1) : null;

            await query(
              `INSERT INTO syllabus_topic (
                 unit_id, seq, title, instructor_employee_id, planned_hours,
                 teaching_method, book_reference, is_beyond_syllabus, is_active
               )
               VALUES ($1, $2, $3, $4, $5::numeric, $6, $7, $8, true)`,
              [
                uidUnit,
                Number(r.topic_seq || 1),
                tTitle,
                instId,
                pHours,
                r.teaching_method?.trim() || null,
                r.book_reference?.trim() || null,
                beyond,
              ]
            );
          } else if (entity === 'learning_outcomes') {
            const cCode = (r.course_code || '').trim();
            const cRes = await query(`SELECT id FROM course WHERE lower(code) = lower($1) LIMIT 1`, [cCode]);
            if (!cRes.rows[0]) throw { code: 'COURSE_NOT_FOUND', message: `Course '${cCode}' not found.` };
            if (!r.code?.trim() || !r.statement?.trim()) {
              throw { code: 'MISSING_LO_FIELDS', message: 'code and statement are required.' };
            }
            let coId: number | null = null;
            if (r.co_code?.trim()) {
              const coRes = await query(
                `SELECT id FROM course_outcome WHERE course_id = $1 AND lower(code) = lower($2) LIMIT 1`,
                [cRes.rows[0].id, r.co_code.trim()]
              );
              coId = coRes.rows[0]?.id ? Number(coRes.rows[0].id) : null;
            }
            await query(
              `INSERT INTO learning_outcome (course_id, code, statement, bloom_level, co_id, seq, is_active)
               VALUES ($1, $2, $3, $4, $5, $6, true)`,
              [cRes.rows[0].id, r.code.trim(), r.statement.trim(), r.bloom_level || null, coId, Number(r.seq || 1)]
            );
          } else if (entity === 'co_po_map') {
            const cCode = (r.course_code || '').trim();
            const coCode = (r.co_code || '').trim();
            const poCode = (r.po_code || '').trim();
            const strength = Number(r.strength);
            if (![1, 2, 3].includes(strength)) {
              throw { code: 'INVALID_STRENGTH', message: 'strength must be 1, 2, or 3.' };
            }
            const coRes = await query(
              `SELECT co.id FROM course_outcome co JOIN course c ON c.id = co.course_id
               WHERE lower(c.code) = lower($1) AND lower(co.code) = lower($2) LIMIT 1`,
              [cCode, coCode]
            );
            if (!coRes.rows[0]) throw { code: 'CO_NOT_FOUND', message: `CO '${coCode}' on '${cCode}' not found.` };
            const poRes = await query(`SELECT id FROM program_outcome WHERE lower(code) = lower($1) LIMIT 1`, [poCode]);
            if (!poRes.rows[0]) throw { code: 'PO_NOT_FOUND', message: `PO '${poCode}' not found.` };

            await query(
              `INSERT INTO co_po_map (co_id, po_id, strength, desired_strength, justification, is_published)
               VALUES ($1, $2, $3, $4, $5, false)
               ON CONFLICT (co_id, po_id)
               DO UPDATE SET strength = EXCLUDED.strength, justification = EXCLUDED.justification`,
              [
                coRes.rows[0].id,
                poRes.rows[0].id,
                strength,
                r.desired_strength ? Number(r.desired_strength) : strength,
                r.justification || null,
              ]
            );
          } else if (entity === 'course_statements') {
            const cCode = (r.course_code || '').trim();
            const kind = (r.kind || '').trim() as any;
            if (!AP_STATEMENT_KINDS.includes(kind)) {
              throw { code: 'INVALID_STATEMENT_KIND', message: `kind must be one of ${AP_STATEMENT_KINDS.join(', ')}.` };
            }
            const cRes = await query(`SELECT id FROM course WHERE lower(code) = lower($1) LIMIT 1`, [cCode]);
            if (!cRes.rows[0]) throw { code: 'COURSE_NOT_FOUND', message: `Course '${cCode}' not found.` };
            if (!r.statement?.trim()) throw { code: 'MISSING_STATEMENT', message: 'statement is required.' };
            await query(
              `INSERT INTO course_statement (course_id, kind, code, statement, seq, is_active)
               VALUES ($1, $2, $3, $4, $5, true)`,
              [cRes.rows[0].id, kind, r.code?.trim() || null, r.statement.trim(), Number(r.seq || 1)]
            );
          } else if (entity === 'student_leaves') {
            const ident = (r.student_identifier || '').trim();
            const sRes = await query(
              `SELECT id FROM student
               WHERE lower(admission_no) = lower($1)
                  OR lower(COALESCE(prn, '')) = lower($1)
                  OR lower(COALESCE(roll_no, '')) = lower($1)
                  OR lower(COALESCE(erp_id, '')) = lower($1)
               LIMIT 1`,
              [ident]
            );
            if (!sRes.rows[0]) throw { code: 'STUDENT_NOT_FOUND', message: `Student '${ident}' not found.` };
            const fDate = this.validateIsoDate(r.from_date, 'from_date');
            const tDate = this.validateIsoDate(r.to_date, 'to_date');
            const st = ['pending', 'approved', 'rejected', 'inactive'].includes(r.status) ? r.status : 'approved';
            await query(
              `INSERT INTO student_leave (student_id, from_date, to_date, reason, status, approved_by, source)
               VALUES ($1, $2::date, $3::date, $4, $5, $6, 'admin')`,
              [sRes.rows[0].id, fDate, tDate, r.reason || null, st, st === 'approved' ? uid : null]
            );
            if (st === 'approved') {
              await this.syncApprovedStudentLeaveAttendanceInTx(query, Number(sRes.rows[0].id), fDate, tDate);
            }
          } else if (entity === 'biometric_mappings') {
            const ident = (r.identifier || '').trim();
            const devUid = (r.device_user_id || '').trim();
            if (!ident || !devUid) {
              throw { code: 'MISSING_BIOMETRIC_FIELDS', message: 'identifier and device_user_id are required.' };
            }
            const pRes = await query(
              `SELECT person_id FROM employee WHERE lower(employee_code) = lower($1)
               UNION
               SELECT person_id FROM student WHERE lower(admission_no) = lower($1) OR lower(COALESCE(prn, '')) = lower($1)
               LIMIT 1`,
              [ident]
            );
            if (!pRes.rows[0]) throw { code: 'PERSON_NOT_FOUND', message: `Student/Employee '${ident}' not found.` };
            await query(
              `INSERT INTO biometric_user_map (person_id, device_user_id, context)
               VALUES ($1, $2, $3)
               ON CONFLICT (institution_id, context, device_user_id)
               DO UPDATE SET person_id = EXCLUDED.person_id`,
              [pRes.rows[0].person_id, devUid, r.context || 'academic']
            );
          } else if (entity === 'offering_students') {
            const cCode = (r.course_code || '').trim();
            const ident = (r.student_identifier || '').trim();
            const offRes = await query(
              `SELECT co.id FROM course_offering co JOIN course c ON c.id = co.course_id
               WHERE lower(c.code) = lower($1) ORDER BY co.id DESC LIMIT 1`,
              [cCode]
            );
            if (!offRes.rows[0]) throw { code: 'OFFERING_NOT_FOUND', message: `Offering for '${cCode}' not found.` };
            const sRes = await query(
              `SELECT id FROM student
               WHERE lower(admission_no) = lower($1) OR lower(COALESCE(prn, '')) = lower($1) OR lower(COALESCE(roll_no, '')) = lower($1)
               LIMIT 1`,
              [ident]
            );
            if (!sRes.rows[0]) throw { code: 'STUDENT_NOT_FOUND', message: `Student '${ident}' not found.` };
            await query(
              `INSERT INTO course_registration (student_id, offering_id, attempt_type)
               VALUES ($1, $2, $3) ON CONFLICT (student_id, offering_id) DO NOTHING`,
              [sRes.rows[0].id, offRes.rows[0].id, r.attempt_type || 'regular']
            );
          } else {
            throw { code: 'UNSUPPORTED_ENTITY', message: `Entity '${entity}' is not supported.` };
          }

          okRows++;
        } catch (err: any) {
          const resp = err instanceof HttpException ? (err.getResponse() as any) : err;
          errors.push({
            row_number: rowNum,
            identifier: r.course_code || r.student_identifier || r.identifier || `Row ${rowNum}`,
            error_code: resp?.code || 'ROW_VALIDATION_ERROR',
            message: resp?.message || String(err?.message || 'Validation error'),
          });
        }
      }

      const status = errors.length > 0 && okRows === 0 ? 'failed' : 'done';
      const jobRes = await query(
        `INSERT INTO import_job (
           module_code, entity, file_id, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at
         )
         VALUES ('academic_planning', $1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, now())
         RETURNING id::text`,
        [entity, fileId, mode, status, rows.length, okRows, errors.length, JSON.stringify(errors), uid]
      );

      return {
        import_job_id: jobRes.rows[0].id,
        entity,
        status,
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        supported_fields: entity === 'syllabus' ? AcademicPlanningService.SYLLABUS_SUPPORTED_FIELDS : headers,
        unsupported_fields: unsupportedFields,
        errors,
      };
    });
  }

  async getImportJobErrorCsv(jobId: string): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT errors FROM import_job WHERE id = $1 AND module_code = 'academic_planning'`,
        [Number(jobId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Import Job Not Found', code: 'IMPORT_JOB_NOT_FOUND', message: `Import job '${jobId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const errs: any[] = Array.isArray(res.rows[0].errors) ? res.rows[0].errors : [];
      const lines = ['row_number,identifier,error_code,message'];
      for (const e of errs) {
        lines.push([e.row_number, e.identifier, e.error_code, e.message].map((v) => this.escapeCsv(v)).join(','));
      }
      return lines.join('\n');
    });
  }

  // =========================================================================
  // 10. SETTINGS, MASTER LOOKUPS, RULES & DOCUMENT_TEMPLATE HEADER/FOOTER
  // =========================================================================

  async getSettingsBundle() {
    return this.tenantDb.execute(async ({ query }) => {
      const general = await this.readSettingsInTx(query);
      const rules = await query(
        `SELECT id::text, program_id::text, rule_code, is_enabled, value
         FROM academic_rule ORDER BY program_id NULLS FIRST, rule_code ASC`
      );
      const lookups = await query(
        `SELECT id::text, list_code, code, label, sort_order, is_active
         FROM lookup_value
         WHERE list_code IN ('student_leave_type', 'teaching_methodology', 'syllabus_type', 'course_type')
         ORDER BY list_code ASC, sort_order ASC, label ASC`
      );
      const templates = await query(
        `SELECT id::text, name, kind, orientation, layout, body_html, parameters, is_default
         FROM document_template
         WHERE module_code = 'academic_planning' AND is_active = true
         ORDER BY is_default DESC, id ASC`
      );
      const emailTemplates = await query(
        `SELECT id::text, name, channel, name AS subject, body, dlt_template_id, is_approved
         FROM message_template
         WHERE channel IN ('email', 'sms')
         ORDER BY id DESC LIMIT 20`
      );
      const notificationRules = await query(
        `SELECT id::text, trigger, threshold_pct::text, recipients, template_id::text, send_at::text, is_active
         FROM attendance_notification_rule ORDER BY id ASC`
      );
      return {
        general,
        academic_rules: rules.rows,
        lookups: lookups.rows,
        document_templates: templates.rows,
        message_templates: emailTemplates.rows,
        notification_rules: notificationRules.rows,
      };
    });
  }

  async updateGeneralSettings(dto: ApUpdateSettingsDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const cur = await this.readSettingsInTx(query);
      const merged = {
        ...cur,
        ...dto,
        biometric_session_config: {
          ...cur.biometric_session_config,
          ...(dto.biometric_session_config || {}),
        },
        sms_schedule_config: {
          ...cur.sms_schedule_config,
          ...(dto.sms_schedule_config || {}),
        },
      };

      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('academic_planning', 'general_settings', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(merged), uid]
      );
      return merged;
    });
  }

  async upsertAcademicRule(dto: ApUpsertRuleDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const progId = dto.program_id ? Number(dto.program_id) : null;
      const ex = await query(
        `SELECT id FROM academic_rule
         WHERE rule_code = $1 AND (($2::bigint IS NULL AND program_id IS NULL) OR program_id = $2)
         LIMIT 1`,
        [dto.rule_code, progId]
      );
      if (ex.rows[0]) {
        const upd = await query(
          `UPDATE academic_rule SET is_enabled = $1, value = $2::jsonb WHERE id = $3
           RETURNING id::text, program_id::text, rule_code, is_enabled, value`,
          [Boolean(dto.is_enabled), dto.value !== undefined ? JSON.stringify(dto.value) : null, ex.rows[0].id]
        );
        return upd.rows[0];
      }
      const ins = await query(
        `INSERT INTO academic_rule (program_id, rule_code, is_enabled, value)
         VALUES ($1, $2, $3, $4::jsonb)
         RETURNING id::text, program_id::text, rule_code, is_enabled, value`,
        [progId, dto.rule_code, Boolean(dto.is_enabled), dto.value !== undefined ? JSON.stringify(dto.value) : null]
      );
      return ins.rows[0];
    });
  }

  async upsertLookupValue(dto: ApUpsertLookupDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const code =
        dto.code?.trim().toUpperCase() ||
        dto.label
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, '_')
          .slice(0, 32);

      if (id) {
        const upd = await query(
          `UPDATE lookup_value
           SET code = $1, label = $2, sort_order = COALESCE($3, sort_order), is_active = COALESCE($4, is_active)
           WHERE id = $5
           RETURNING id::text, list_code, code, label, sort_order, is_active`,
          [code, dto.label.trim(), dto.sort_order ?? null, dto.is_active ?? null, Number(id)]
        );
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO lookup_value (list_code, code, label, sort_order, is_active)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (institution_id, list_code, label, parent_id)
         DO UPDATE SET code = EXCLUDED.code, is_active = EXCLUDED.is_active
         RETURNING id::text, list_code, code, label, sort_order, is_active`,
        [dto.list_code, code, dto.label.trim(), dto.sort_order ?? 0, dto.is_active ?? true]
      );
      return ins.rows[0];
    });
  }
}
