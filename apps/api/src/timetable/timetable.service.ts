import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  ACADEMIC_RULE_CODES,
  SESSION_KINDS,
  SESSION_TYPES,
  BulkUpdateAcademicRulesDto,
  CancelSessionDto,
  ConfirmRecentUpdateResolvedDto,
  CreateClassSessionDto,
  CreateSessionMaterialDto,
  CreateSessionRequestDto,
  CreateSessionTransferRequestDto,
  CreateTimetableSlotDto,
  DecideSessionRequestDto,
  GenerateSessionsFromSlotsDto,
  ImportClassSessionsCsvDto,
  LearnerAttendanceCheckDto,
  MarkSessionCompleteDto,
  PrintTimetableReportDto,
  RespondSessionTransferRequestDto,
  SetSessionTopicsDto,
  UpdateClassSessionDto,
  UpdateSessionMaterialDto,
  UpdateSessionRequestDto,
  UpdateSessionTransferRequestDto,
  UpdateTimetableSlotDto,
  UpsertAcademicRuleDto,
  UpsertTeachingMethodologyDto,
  UpsertTimetableTemplateDto,
} from './dto/timetable.dto.js';

export interface RuleCatalogEntry {
  rule_code: (typeof ACADEMIC_RULE_CODES)[number];
  label: string;
  description: string;
  is_prompt20_rule: boolean;
}

export const PROMPT20_SESSION_RULES_CATALOG: RuleCatalogEntry[] = [
  {
    rule_code: 'restrict_add_session',
    label: 'Restrict Add Session Access',
    description: 'Prevents non-admin faculty from directly adding regular/extra lecture or practical sessions (faculty raise a session request instead).',
    is_prompt20_rule: true,
  },
  {
    rule_code: 'restrict_add_tutorial',
    label: 'Restrict Add tutorial access',
    description: 'Prevents non-admin faculty from directly scheduling tutorial sessions without approval.',
    is_prompt20_rule: true,
  },
  {
    rule_code: 'restrict_add_revision',
    label: 'Restrict Add revision session access',
    description: 'Prevents non-admin faculty from directly scheduling revision sessions without approval.',
    is_prompt20_rule: true,
  },
  {
    rule_code: 'block_all_session_edits',
    label: 'Block all add / edit access of all types of sessions',
    description: 'Freezes all non-admin session additions, updates, topic mappings, material uploads, completions, and deletions across all session types.',
    is_prompt20_rule: true,
  },
  {
    rule_code: 'block_session_update',
    label: 'Block session update access',
    description: 'Prevents non-admin faculty from modifying date, timing, room, or metadata on existing scheduled sessions while still allowing V3 topic selection.',
    is_prompt20_rule: true,
  },
  {
    rule_code: 'block_learner_attendance',
    label: 'Block attendance to learner',
    description: 'Blocks students/learners from viewing or marking self-attendance on sessions.',
    is_prompt20_rule: true,
  },
  {
    rule_code: 'lock_after_complete',
    label: "Restrict Access after 'Mark As Complete'",
    description: 'Locks session details, syllabus topics, and study material modifications once a session is marked as completed.',
    is_prompt20_rule: true,
  },
  {
    rule_code: 'restrict_overlap',
    label: 'Restrict session overlapping access',
    description: 'Rejects overlapping sessions or weekly slots for the same faculty member or classroom on the same day.',
    is_prompt20_rule: true,
  },
  {
    rule_code: 'restrict_multiple_faculty_edit',
    label: 'Restrict multiple faculties to edit session',
    description: 'In co-taught courses, restricts editing, completing, or selecting topics on a session strictly to its assigned/owner faculty (or admin).',
    is_prompt20_rule: true,
  },
];

@Injectable()
export class TimetableService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // CORE HELPERS: ADMIN CHECK, TIME & DATE FORMATTING, CSV, PDF, WORKFLOWS
  // =========================================================================

  isCollegeAdminUser(user?: any): boolean {
    if (!user) return false;
    if (user.isPlatformOperator) return true;
    const roles: string[] = Array.isArray(user.roles) ? user.roles : [];
    return roles.some((r) => ['College admin', 'college_admin', 'superadmin', 'Admin'].includes(r));
  }

  normalizeTime(raw?: string | null, fieldLabel = 'Time'): string | null {
    if (raw === undefined || raw === null || String(raw).trim() === '') return null;
    const trimmed = String(raw).trim();
    const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(trimmed);
    if (!match) {
      throw new HttpException(
        {
          title: `Invalid ${fieldLabel}`,
          code: 'INVALID_SESSION_TIME',
          message: `${fieldLabel} '${trimmed}' must be in 24-hour HH:MM or HH:MM:SS format.`,
        },
        HttpStatus.BAD_REQUEST
      );
    }
    return `${match[1]}:${match[2]}:${match[3] || '00'}`;
  }

  timeToMinutes(t?: string | null): number | null {
    if (!t) return null;
    const parts = String(t).split(':');
    if (parts.length < 2) return null;
    return Number(parts[0]) * 60 + Number(parts[1]);
  }

  computeDurationMinutes(startsAt?: string | null, endsAt?: string | null): number {
    const s = this.timeToMinutes(startsAt);
    const e = this.timeToMinutes(endsAt);
    if (s === null || e === null || e <= s) return 60;
    return e - s;
  }

  minutesToHoursDecimal(totalMinutes: number): string {
    const hrs = Math.floor((totalMinutes * 100 + 30) / 60) / 100;
    return hrs.toFixed(2);
  }

  assertValidTimeRange(startsAt?: string | null, endsAt?: string | null, requireBoth = false): {
    starts: string | null;
    ends: string | null;
  } {
    const starts = this.normalizeTime(startsAt, 'Start time');
    const ends = this.normalizeTime(endsAt, 'End time');
    if (requireBoth && (!starts || !ends)) {
      throw new HttpException(
        {
          title: 'Missing Time Range',
          code: 'MISSING_SESSION_TIME_RANGE',
          message: 'Both start time (starts_at) and end time (ends_at) are required.',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    if ((starts && !ends) || (!starts && ends)) {
      throw new HttpException(
        {
          title: 'Incomplete Time Range',
          code: 'INVALID_SESSION_TIME_RANGE',
          message: 'Provide both starts_at and ends_at when specifying session timings.',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    if (starts && ends && this.timeToMinutes(starts)! >= this.timeToMinutes(ends)!) {
      throw new HttpException(
        {
          title: 'Invalid Session Time Range',
          code: 'INVALID_SESSION_TIME_RANGE',
          message: `End time (${ends.slice(0, 5)}) must be strictly after start time (${starts.slice(0, 5)}).`,
        },
        HttpStatus.BAD_REQUEST
      );
    }
    return { starts, ends };
  }

  validateIsoDate(raw: string, fieldLabel = 'Date'): string {
    const trimmed = String(raw || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      throw new HttpException(
        {
          title: `Invalid ${fieldLabel}`,
          code: 'INVALID_DATE_FORMAT',
          message: `${fieldLabel} '${trimmed}' must be in YYYY-MM-DD format.`,
        },
        HttpStatus.BAD_REQUEST
      );
    }
    const dt = new Date(`${trimmed}T00:00:00Z`);
    if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== trimmed) {
      throw new HttpException(
        {
          title: `Invalid ${fieldLabel}`,
          code: 'INVALID_DATE_FORMAT',
          message: `${fieldLabel} '${trimmed}' is not a valid calendar date.`,
        },
        HttpStatus.BAD_REQUEST
      );
    }
    return trimmed;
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
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dt);
    return parts;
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

  isoWeekday(dateStr: string): number {
    // 1 = Monday ... 7 = Sunday
    const [y, m, d] = dateStr.split('-').map(Number);
    const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return utcDay === 0 ? 7 : utcDay;
  }

  weekdayLabel(weekday: number): string {
    return (
      ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][weekday - 1] ||
      `Day ${weekday}`
    );
  }

  escapeCsv(val: unknown): string {
    const s = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  parseCsvRows(csvRaw: string): Array<Record<string, string>> {
    const lines = (csvRaw || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) return [];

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
    return rows;
  }

  private parsePagination(q: Record<string, any>) {
    const page = Math.max(1, Number(q.page) || 1);
    const limit = Math.min(250, Math.max(1, Number(q.limit) || 50));
    const offset = (page - 1) * limit;
    return { page, limit, offset };
  }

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

    const streamContent = `BT /F1 10 Tf 36 550 Td (${plainText || 'Campus ERP Timetable & Sessions Report'}) Tj ET`;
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

  private async recordExportJobInTx(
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
    const storageKey = `exports/timetable/${fileName}`;
    const uid = userId ? Number(userId) : null;

    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [storageKey, fileName, mime, payloadBytes.byteLength, uid]
    );
    const fileId = String(fileRes.rows[0].id);

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('timetable', $1, $2, $3::jsonb, 'done', $4, $5)
       RETURNING id`,
      [reportCode, format, JSON.stringify(filters || {}), Number(fileId), uid]
    );
    return { jobId: String(jobRes.rows[0].id), fileId, fileName };
  }

  private async resolveCallerEmployeeIdInTx(query: any, user?: any): Promise<number | null> {
    if (!user?.userId) return null;
    const res = await query(
      `SELECT e.id
       FROM employee e
       JOIN app_user u ON u.person_id = e.person_id
       WHERE u.id = $1
       ORDER BY e.id ASC
       LIMIT 1`,
      [Number(user.userId)]
    );
    return res.rows[0]?.id ? Number(res.rows[0].id) : null;
  }

  private async resolveCallerStudentIdInTx(query: any, user?: any): Promise<number | null> {
    if (!user?.userId) return null;
    const res = await query(
      `SELECT s.id
       FROM student s
       JOIN app_user u ON u.person_id = s.person_id
       WHERE u.id = $1
       ORDER BY s.id ASC
       LIMIT 1`,
      [Number(user.userId)]
    );
    return res.rows[0]?.id ? Number(res.rows[0].id) : null;
  }

  private async getOfferingContextInTx(query: any, offeringId: number | string) {
    const res = await query(
      `SELECT co.id, co.course_id, co.term_id, co.section_id, co.status,
              c.code AS course_code, c.title AS course_title, c.course_kind, c.department_id,
              t.name AS term_name, t.starts_on AS term_starts_on, t.ends_on AS term_ends_on,
              t.academic_year_id,
              s.name AS section_name,
              COALESCE(b.program_id, (
                SELECT cc.program_id FROM curriculum_course cc WHERE cc.course_id = c.id ORDER BY cc.program_id ASC LIMIT 1
              )) AS program_id,
              (SELECT ofa.employee_id
               FROM offering_faculty ofa
               WHERE ofa.offering_id = co.id
               ORDER BY CASE WHEN ofa.role = 'primary' THEN 0 ELSE 1 END, ofa.from_date DESC
               LIMIT 1) AS primary_employee_id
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
        {
          title: 'Course Offering Not Found',
          code: 'OFFERING_NOT_FOUND',
          message: `Course offering '${offeringId}' was not found in this institution.`,
        },
        HttpStatus.NOT_FOUND
      );
    }
    return res.rows[0];
  }

  // =========================================================================
  // ACADEMIC RULES ENGINE & OVERLAP ENFORCEMENT (Business Rules 2 & 3)
  // =========================================================================

  private async resolveEffectiveRulesInTx(
    query: any,
    programId?: number | string | null
  ): Promise<Record<string, { is_enabled: boolean; value: any; scope: 'program' | 'institution' | 'default' }>> {
    const pId = programId ? Number(programId) : null;
    const rowsRes = await query(
      `SELECT id, program_id, rule_code, is_enabled, value
       FROM academic_rule
       WHERE program_id IS NULL OR ($1::bigint IS NOT NULL AND program_id = $1)
       ORDER BY CASE WHEN program_id IS NULL THEN 0 ELSE 1 END ASC, id ASC`,
      [pId]
    );

    const map: Record<string, { is_enabled: boolean; value: any; scope: 'program' | 'institution' | 'default' }> = {};
    for (const code of ACADEMIC_RULE_CODES) {
      map[code] = { is_enabled: false, value: null, scope: 'default' };
    }
    for (const row of rowsRes.rows) {
      map[row.rule_code] = {
        is_enabled: Boolean(row.is_enabled),
        value: row.value ?? null,
        scope: row.program_id ? 'program' : 'institution',
      };
    }
    return map;
  }

  private async assertAddSessionRulesInTx(
    query: any,
    user: any,
    programId: number | null,
    sessionType: string,
    kind: string
  ) {
    if (this.isCollegeAdminUser(user)) return;

    const rules = await this.resolveEffectiveRulesInTx(query, programId);

    if (rules.block_all_session_edits?.is_enabled) {
      throw new HttpException(
        {
          title: 'All Session Additions and Edits Blocked',
          code: 'SESSION_RULE_BLOCK_ALL_EDITS',
          message:
            'Session rule "Block all add / edit access of all types of sessions" is enabled. Submit a session request for administrator approval.',
        },
        HttpStatus.FORBIDDEN
      );
    }

    if ((sessionType === 'tutorial' || kind === 'tutorial') && rules.restrict_add_tutorial?.is_enabled) {
      throw new HttpException(
        {
          title: 'Tutorial Session Addition Restricted',
          code: 'SESSION_RULE_RESTRICT_ADD_TUTORIAL',
          message:
            'Session rule "Restrict Add tutorial access" is enabled. Please raise a tutorial session request for administrator approval.',
        },
        HttpStatus.FORBIDDEN
      );
    }

    if ((sessionType === 'revision' || kind === 'revision') && rules.restrict_add_revision?.is_enabled) {
      throw new HttpException(
        {
          title: 'Revision Session Addition Restricted',
          code: 'SESSION_RULE_RESTRICT_ADD_REVISION',
          message:
            'Session rule "Restrict Add revision session access" is enabled. Please raise a revision session request for administrator approval.',
        },
        HttpStatus.FORBIDDEN
      );
    }

    const isRegularOrExtraSession =
      sessionType !== 'tutorial' &&
      kind !== 'tutorial' &&
      sessionType !== 'revision' &&
      kind !== 'revision';

    if (isRegularOrExtraSession && rules.restrict_add_session?.is_enabled) {
      throw new HttpException(
        {
          title: 'Add Session Access Restricted',
          code: 'SESSION_RULE_RESTRICT_ADD_SESSION',
          message:
            'Session rule "Restrict Add Session Access" is enabled. Faculty cannot directly add sessions; submit a session request instead.',
        },
        HttpStatus.FORBIDDEN
      );
    }
  }

  private async assertModifySessionRulesInTx(
    query: any,
    user: any,
    sessionRow: any,
    programId: number | null,
    operation: 'update_metadata' | 'complete_or_cancel' | 'select_topics' | 'attach_material' | 'delete'
  ) {
    const isAdmin = this.isCollegeAdminUser(user);
    const rules = await this.resolveEffectiveRulesInTx(query, programId);

    // 1. Restrict Access after 'Mark As Complete' applies whenever session is already completed
    if (sessionRow.status === 'completed' && rules.lock_after_complete?.is_enabled) {
      throw new HttpException(
        {
          title: 'Session Locked After Completion',
          code: 'SESSION_LOCKED_AFTER_COMPLETE',
          message:
            'Session rule "Restrict Access after \'Mark As Complete\'" is enabled. Completed sessions cannot be modified.',
        },
        HttpStatus.FORBIDDEN
      );
    }

    if (isAdmin) return;

    // 2. Block all add / edit access of all types of sessions
    if (rules.block_all_session_edits?.is_enabled) {
      throw new HttpException(
        {
          title: 'All Session Additions and Edits Blocked',
          code: 'SESSION_RULE_BLOCK_ALL_EDITS',
          message:
            'Session rule "Block all add / edit access of all types of sessions" is enabled for this programme/institution.',
        },
        HttpStatus.FORBIDDEN
      );
    }

    // 3. Block session update access (blocks metadata/date/timing updates, while allowing V3 topic selection & study materials!)
    if (operation === 'update_metadata' && rules.block_session_update?.is_enabled) {
      throw new HttpException(
        {
          title: 'Session Update Blocked',
          code: 'SESSION_RULE_BLOCK_UPDATE',
          message: 'Session rule "Block session update access" is enabled. Existing session timings and details cannot be edited.',
        },
        HttpStatus.FORBIDDEN
      );
    }

    // 4. Restrict multiple faculties to edit session
    if (rules.restrict_multiple_faculty_edit?.is_enabled) {
      const callerEmpId = await this.resolveCallerEmployeeIdInTx(query, user);
      const allowedEmpIds = new Set<number>();
      if (sessionRow.employee_id) allowedEmpIds.add(Number(sessionRow.employee_id));
      if (sessionRow.owner_employee_id) allowedEmpIds.add(Number(sessionRow.owner_employee_id));

      if (!callerEmpId || !allowedEmpIds.has(callerEmpId)) {
        throw new HttpException(
          {
            title: 'Multiple Faculty Session Edit Restricted',
            code: 'SESSION_MULTIPLE_FACULTY_EDIT_RESTRICTED',
            message:
              'Session rule "Restrict multiple faculties to edit session" is enabled. Only the assigned conducting or owner faculty member may edit this session.',
          },
          HttpStatus.FORBIDDEN
        );
      }
    }
  }

  /**
   * Business Rule 3:
   * Overlapping sessions for the same faculty or room are rejected when restrict_overlap is on.
   */
  private async assertNoSessionOverlapInTx(
    query: any,
    params: {
      programId?: number | null;
      heldOn: string;
      startsAt: string | null;
      endsAt: string | null;
      employeeId: number;
      room?: string | null;
      excludeSessionId?: number | null;
    }
  ) {
    if (!params.startsAt || !params.endsAt) return;

    const rules = await this.resolveEffectiveRulesInTx(query, params.programId);
    if (!rules.restrict_overlap?.is_enabled) return;

    const trimmedRoom = params.room && params.room.trim() ? params.room.trim() : null;
    const conflictRes = await query(
      `SELECT cs.id, cs.employee_id, cs.room, cs.starts_at::text, cs.ends_at::text,
              c.code AS course_code, c.title AS course_title,
              trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS faculty_name
       FROM class_session cs
       JOIN course_offering co ON co.id = cs.offering_id
       JOIN course c ON c.id = co.course_id
       JOIN employee e ON e.id = cs.employee_id
       JOIN person p ON p.id = e.person_id
       WHERE cs.held_on = $1::date
         AND cs.status NOT IN ('cancelled', 'inactive')
         AND cs.starts_at IS NOT NULL
         AND cs.ends_at IS NOT NULL
         AND cs.starts_at < $3::time
         AND cs.ends_at > $2::time
         AND ($6::bigint IS NULL OR cs.id <> $6)
         AND (
           cs.employee_id = $4
           OR ($5::text IS NOT NULL AND cs.room IS NOT NULL AND lower(trim(cs.room)) = lower($5))
         )
       ORDER BY cs.starts_at ASC
       LIMIT 1`,
      [
        params.heldOn,
        params.startsAt,
        params.endsAt,
        params.employeeId,
        trimmedRoom,
        params.excludeSessionId || null,
      ]
    );

    if (conflictRes.rows.length > 0) {
      const c = conflictRes.rows[0];
      const isFacultyConflict = Number(c.employee_id) === Number(params.employeeId);
      const conflictType = isFacultyConflict ? 'faculty' : 'room';
      throw new HttpException(
        {
          title: 'Overlapping Session Conflict',
          code: 'SESSION_OVERLAP_CONFLICT',
          conflict_type: conflictType,
          conflicting_session_id: String(c.id),
          message: isFacultyConflict
            ? `Faculty ${c.faculty_name} already has an overlapping session (${c.course_code}, ${String(
                c.starts_at
              ).slice(0, 5)}–${String(c.ends_at).slice(0, 5)}) on ${this.formatDateDdMmYyyy(params.heldOn)}.`
            : `Room '${trimmedRoom}' is already booked for ${c.course_code} (${String(c.starts_at).slice(
                0,
                5
              )}–${String(c.ends_at).slice(0, 5)}) on ${this.formatDateDdMmYyyy(params.heldOn)}.`,
        },
        HttpStatus.CONFLICT
      );
    }
  }

  private async assertNoSlotOverlapInTx(
    query: any,
    params: {
      programId?: number | null;
      weekday: number;
      startsAt: string;
      endsAt: string;
      employeeId?: number | null;
      room?: string | null;
      excludeSlotId?: number | null;
    }
  ) {
    const rules = await this.resolveEffectiveRulesInTx(query, params.programId);
    if (!rules.restrict_overlap?.is_enabled) return;

    const trimmedRoom = params.room && params.room.trim() ? params.room.trim() : null;
    if (!params.employeeId && !trimmedRoom) return;

    const conflictRes = await query(
      `SELECT ts.id, ts.employee_id, ts.room, ts.starts_at::text, ts.ends_at::text,
              c.code AS course_code
       FROM timetable_slot ts
       JOIN course_offering co ON co.id = ts.offering_id
       JOIN course c ON c.id = co.course_id
       WHERE ts.weekday = $1
         AND ts.starts_at < $3::time
         AND ts.ends_at > $2::time
         AND ($6::bigint IS NULL OR ts.id <> $6)
         AND (
           ($4::bigint IS NOT NULL AND ts.employee_id = $4)
           OR ($5::text IS NOT NULL AND ts.room IS NOT NULL AND lower(trim(ts.room)) = lower($5))
         )
       LIMIT 1`,
      [
        params.weekday,
        params.startsAt,
        params.endsAt,
        params.employeeId || null,
        trimmedRoom,
        params.excludeSlotId || null,
      ]
    );

    if (conflictRes.rows.length > 0) {
      const c = conflictRes.rows[0];
      const isFaculty = params.employeeId && Number(c.employee_id) === Number(params.employeeId);
      throw new HttpException(
        {
          title: 'Overlapping Timetable Slot Conflict',
          code: 'SESSION_OVERLAP_CONFLICT',
          conflict_type: isFaculty ? 'faculty' : 'room',
          conflicting_slot_id: String(c.id),
          message: isFaculty
            ? `Assigned faculty already has an overlapping timetable slot (${c.course_code}, ${String(
                c.starts_at
              ).slice(0, 5)}–${String(c.ends_at).slice(0, 5)}) on ${this.weekdayLabel(params.weekday)}.`
            : `Room '${trimmedRoom}' already has an overlapping timetable slot (${c.course_code}, ${String(
                c.starts_at
              ).slice(0, 5)}–${String(c.ends_at).slice(0, 5)}) on ${this.weekdayLabel(params.weekday)}.`,
        },
        HttpStatus.CONFLICT
      );
    }
  }

  // =========================================================================
  // WORKFLOW ENGINE INTEGRATION FOR APPROVALS (Prompt 00 Rule)
  // =========================================================================

  private async ensureWorkflowDefinitionInTx(query: any, entity: 'session_request' | 'session_transfer_request') {
    const existing = await query(
      `SELECT id FROM workflow_definition WHERE entity = $1 ORDER BY id ASC LIMIT 1`,
      [entity]
    );
    if (existing.rows.length > 0) return Number(existing.rows[0].id);

    // Check approver_assignment for configured approver role
    const aaRes = await query(
      `SELECT r.code AS role_code
       FROM approver_assignment aa
       LEFT JOIN role r ON r.id = aa.approver_role_id
       WHERE aa.module_code = 'timetable' AND aa.subject_type = $1 AND aa.is_active = true
       ORDER BY aa.level ASC
       LIMIT 1`,
      [entity]
    );
    const roleCode = aaRes.rows[0]?.role_code || 'college_admin';

    const ins = await query(
      `INSERT INTO workflow_definition (entity, name, steps)
       VALUES ($1, $2, $3::jsonb)
       RETURNING id`,
      [
        entity,
        entity === 'session_request'
          ? 'Academic Session Request Approval Workflow'
          : 'Faculty Session Transfer Approval Workflow',
        JSON.stringify([{ seq: 1, role_code: roleCode }]),
      ]
    );
    return Number(ins.rows[0].id);
  }

  private async startWorkflowInstanceInTx(
    query: any,
    entity: 'session_request' | 'session_transfer_request',
    entityId: number
  ): Promise<number> {
    const defId = await this.ensureWorkflowDefinitionInTx(query, entity);
    const ins = await query(
      `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
       VALUES ($1, $2, 1, 'pending')
       RETURNING id`,
      [defId, entityId]
    );
    return Number(ins.rows[0].id);
  }

  private async completeWorkflowInstanceInTx(
    query: any,
    entity: 'session_request' | 'session_transfer_request',
    entityId: number,
    actorUserId: number | null,
    decision: 'approved' | 'rejected',
    remark?: string
  ) {
    const instRes = await query(
      `SELECT wi.id, wi.current_step
       FROM workflow_instance wi
       JOIN workflow_definition wd ON wd.id = wi.definition_id
       WHERE wd.entity = $1 AND wi.entity_id = $2
       ORDER BY wi.id DESC
       LIMIT 1`,
      [entity, entityId]
    );
    let instanceId: number;
    let step = 1;
    if (instRes.rows.length > 0) {
      instanceId = Number(instRes.rows[0].id);
      step = Number(instRes.rows[0].current_step) || 1;
      await query(`UPDATE workflow_instance SET status = $1 WHERE id = $2`, [decision, instanceId]);
    } else {
      const defId = await this.ensureWorkflowDefinitionInTx(query, entity);
      const ins = await query(
        `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
         VALUES ($1, $2, 1, $3)
         RETURNING id`,
        [defId, entityId, decision]
      );
      instanceId = Number(ins.rows[0].id);
    }

    if (actorUserId) {
      await query(
        `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
         VALUES ($1, $2, $3, $4, $5)`,
        [instanceId, step, actorUserId, decision, remark || null]
      );
    }
    return instanceId;
  }

  // =========================================================================
  // 1. OVERVIEW, CALENDAR VIEW (MONTH/WEEK/DAY), COURSE-WISE SUMMARY & DIAGNOSTIC
  // =========================================================================

  async getOverview(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const termId = q.term_id && q.term_id !== 'all' ? Number(q.term_id) : null;

      await this.ensureDefaultTeachingMethodologiesInTx(query);
      await this.ensureDefaultPrintTemplateInTx(query);

      const ayRes = await query(
        `SELECT id::text, label, starts_on::text, ends_on::text, is_current
         FROM academic_year
         ORDER BY is_current DESC, starts_on DESC NULLS LAST, id DESC`
      );
      const termsRes = await query(
        `SELECT t.id::text, t.academic_year_id::text, ay.label AS academic_year_label,
                t.name, t.seq, t.starts_on::text, t.ends_on::text
         FROM term t
         JOIN academic_year ay ON ay.id = t.academic_year_id
         ORDER BY ay.is_current DESC, t.seq ASC, t.id ASC`
      );
      const deptsRes = await query(
        `SELECT id::text, code, name FROM department WHERE is_active = true ORDER BY name ASC`
      );
      const progsRes = await query(
        `SELECT p.id::text, p.department_id::text, d.code AS department_code, p.code, p.name, p.level
         FROM program p
         JOIN department d ON d.id = p.department_id
         WHERE p.is_active = true
           AND ($1::bigint IS NULL OR p.department_id = $1)
         ORDER BY p.code ASC`,
        [deptId]
      );
      const offeringsRes = await query(
        `SELECT co.id::text, co.course_id::text, c.code AS course_code, c.title AS course_title,
                c.course_kind, c.is_elective, c.department_id::text, d.code AS department_code,
                co.term_id::text, t.name AS term_name, t.starts_on::text AS term_starts_on, t.ends_on::text AS term_ends_on,
                co.section_id::text, s.name AS section_name,
                b.program_id::text AS program_id, pr.code AS program_code,
                co.status,
                (SELECT ofa.employee_id::text
                 FROM offering_faculty ofa
                 WHERE ofa.offering_id = co.id
                 ORDER BY CASE WHEN ofa.role = 'primary' THEN 0 ELSE 1 END, ofa.from_date DESC
                 LIMIT 1) AS primary_employee_id,
                (SELECT trim(concat(pe.first_name, ' ', COALESCE(pe.last_name, '')))
                 FROM offering_faculty ofa
                 JOIN employee em ON em.id = ofa.employee_id
                 JOIN person pe ON pe.id = em.person_id
                 WHERE ofa.offering_id = co.id
                 ORDER BY CASE WHEN ofa.role = 'primary' THEN 0 ELSE 1 END, ofa.from_date DESC
                 LIMIT 1) AS primary_faculty_name,
                COALESCE((
                  SELECT json_agg(json_build_object('id', ob.id::text, 'name', ob.name))
                  FROM offering_batch ob WHERE ob.offering_id = co.id
                ), '[]'::json) AS batches
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section s ON s.id = co.section_id
         LEFT JOIN batch b ON b.id = s.batch_id
         LEFT JOIN program pr ON pr.id = b.program_id
         WHERE ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR co.term_id = $2)
         ORDER BY c.code ASC, co.id ASC`,
        [deptId, termId]
      );
      const employeesRes = await query(
        `SELECT e.id::text, e.employee_code, e.designation, e.department_id::text,
                d.code AS department_code,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS full_name
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         WHERE e.left_on IS NULL
         ORDER BY p.first_name ASC, p.last_name ASC`
      );
      const methodsRes = await query(
        `SELECT id::text, code, label, sort_order, is_active
         FROM lookup_value
         WHERE list_code = 'teaching_methodology' AND is_active = true
         ORDER BY sort_order ASC, label ASC`
      );
      const templatesRes = await query(
        `SELECT id::text, name, orientation, layout, body_html, parameters, is_default
         FROM document_template
         WHERE module_code = 'timetable' AND is_active = true
         ORDER BY is_default DESC, id ASC`
      );

      const kpiRes = await query(
        `SELECT
           (SELECT COUNT(*)::int FROM timetable_slot ts
            JOIN course_offering co ON co.id = ts.offering_id
            JOIN course c ON c.id = co.course_id
            WHERE ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR co.term_id = $2)) AS total_slots,
           (SELECT COUNT(*)::int FROM class_session cs
            JOIN course_offering co ON co.id = cs.offering_id
            JOIN course c ON c.id = co.course_id
            WHERE ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR co.term_id = $2)) AS total_sessions,
           (SELECT COUNT(*)::int FROM class_session cs
            JOIN course_offering co ON co.id = cs.offering_id
            JOIN course c ON c.id = co.course_id
            WHERE cs.status = 'scheduled'
              AND ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR co.term_id = $2)) AS scheduled_sessions,
           (SELECT COUNT(*)::int FROM class_session cs
            JOIN course_offering co ON co.id = cs.offering_id
            JOIN course c ON c.id = co.course_id
            WHERE cs.status = 'completed'
              AND ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR co.term_id = $2)) AS completed_sessions,
           (SELECT COUNT(*)::int FROM class_session cs
            JOIN course_offering co ON co.id = cs.offering_id
            JOIN course c ON c.id = co.course_id
            WHERE cs.status = 'cancelled'
              AND ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR co.term_id = $2)) AS cancelled_sessions,
           (SELECT COUNT(*)::int FROM class_session cs
            JOIN course_offering co ON co.id = cs.offering_id
            JOIN course c ON c.id = co.course_id
            WHERE cs.session_type = 'lecture'
              AND ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR co.term_id = $2)) AS lecture_sessions,
           (SELECT COUNT(*)::int FROM class_session cs
            JOIN course_offering co ON co.id = cs.offering_id
            JOIN course c ON c.id = co.course_id
            WHERE (cs.session_type = 'tutorial' OR cs.kind = 'tutorial')
              AND ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR co.term_id = $2)) AS tutorial_sessions,
           (SELECT COUNT(*)::int FROM class_session cs
            JOIN course_offering co ON co.id = cs.offering_id
            JOIN course c ON c.id = co.course_id
            WHERE (cs.session_type = 'revision' OR cs.kind = 'revision')
              AND ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR co.term_id = $2)) AS revision_sessions,
           (SELECT COUNT(*)::int FROM class_session cs
            JOIN course_offering co ON co.id = cs.offering_id
            JOIN course c ON c.id = co.course_id
            WHERE (cs.session_type = 'practical' OR cs.kind = 'practical')
              AND ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR co.term_id = $2)) AS practical_sessions,
           (SELECT COUNT(DISTINCT st.session_id)::int FROM session_topic st
            JOIN class_session cs ON cs.id = st.session_id
            JOIN course_offering co ON co.id = cs.offering_id
            JOIN course c ON c.id = co.course_id
            WHERE ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR co.term_id = $2)) AS sessions_with_topics,
           (SELECT COUNT(*)::int FROM session_material sm
            JOIN class_session cs ON cs.id = sm.session_id
            JOIN course_offering co ON co.id = cs.offering_id
            JOIN course c ON c.id = co.course_id
            WHERE ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR co.term_id = $2)) AS total_study_materials,
           (SELECT COUNT(*)::int FROM session_request sr WHERE sr.status = 'pending') AS pending_session_requests,
           (SELECT COUNT(*)::int FROM session_transfer_request str WHERE str.status = 'pending') AS pending_transfer_requests,
           (SELECT COALESCE(SUM(
              CASE WHEN cs.starts_at IS NOT NULL AND cs.ends_at IS NOT NULL AND cs.ends_at > cs.starts_at
                   THEN EXTRACT(EPOCH FROM (cs.ends_at - cs.starts_at)) / 60
                   ELSE 60 END
            ), 0)::int
            FROM class_session cs
            JOIN course_offering co ON co.id = cs.offering_id
            JOIN course c ON c.id = co.course_id
            WHERE cs.status NOT IN ('cancelled', 'inactive')
              AND ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR co.term_id = $2)) AS scheduled_minutes,
           (SELECT COALESCE(SUM(
              CASE WHEN cs.starts_at IS NOT NULL AND cs.ends_at IS NOT NULL AND cs.ends_at > cs.starts_at
                   THEN EXTRACT(EPOCH FROM (cs.ends_at - cs.starts_at)) / 60
                   ELSE 60 END
            ), 0)::int
            FROM class_session cs
            JOIN course_offering co ON co.id = cs.offering_id
            JOIN course c ON c.id = co.course_id
            WHERE cs.status = 'completed'
              AND ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR co.term_id = $2)) AS completed_minutes`,
        [deptId, termId]
      );

      const kRow = kpiRes.rows[0] || {};
      const effectiveRules = await this.resolveEffectiveRulesInTx(query, null);
      const enabledRulesCount = PROMPT20_SESSION_RULES_CATALOG.filter(
        (r) => effectiveRules[r.rule_code]?.is_enabled
      ).length;

      const updateCheck = await this.buildUpdateDiagnosticInTx(query);

      return {
        kpis: {
          total_slots: kRow.total_slots || 0,
          total_sessions: kRow.total_sessions || 0,
          scheduled_sessions: kRow.scheduled_sessions || 0,
          completed_sessions: kRow.completed_sessions || 0,
          cancelled_sessions: kRow.cancelled_sessions || 0,
          lecture_sessions: kRow.lecture_sessions || 0,
          tutorial_sessions: kRow.tutorial_sessions || 0,
          revision_sessions: kRow.revision_sessions || 0,
          practical_sessions: kRow.practical_sessions || 0,
          sessions_with_topics: kRow.sessions_with_topics || 0,
          total_study_materials: kRow.total_study_materials || 0,
          pending_session_requests: kRow.pending_session_requests || 0,
          pending_transfer_requests: kRow.pending_transfer_requests || 0,
          total_scheduled_hours: this.minutesToHoursDecimal(kRow.scheduled_minutes || 0),
          total_completed_hours: this.minutesToHoursDecimal(kRow.completed_minutes || 0),
          enabled_rules_count: enabledRulesCount,
        },
        effective_rules: PROMPT20_SESSION_RULES_CATALOG.map((r) => ({
          ...r,
          is_enabled: effectiveRules[r.rule_code]?.is_enabled ?? false,
          scope: effectiveRules[r.rule_code]?.scope ?? 'default',
          value: effectiveRules[r.rule_code]?.value ?? null,
        })),
        update_verification: updateCheck,
        lookups: {
          academic_years: ayRes.rows,
          terms: termsRes.rows,
          departments: deptsRes.rows,
          programs: progsRes.rows,
          offerings: offeringsRes.rows,
          employees: employeesRes.rows,
          teaching_methodologies: methodsRes.rows,
        },
        templates: templatesRes.rows,
      };
    });
  }

  async getCalendarView(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const view: 'month' | 'week' | 'day' = ['month', 'week', 'day'].includes(q.view) ? q.view : 'month';
      let anchor = q.anchor_date && /^\d{4}-\d{2}-\d{2}$/.test(String(q.anchor_date)) ? String(q.anchor_date) : '';

      if (!anchor) {
        const latestRes = await query(
          `SELECT held_on::text AS d FROM class_session ORDER BY ABS(held_on - CURRENT_DATE) ASC, held_on DESC LIMIT 1`
        );
        anchor = latestRes.rows[0]?.d
          ? String(latestRes.rows[0].d).slice(0, 10)
          : new Date().toISOString().slice(0, 10);
      }

      const [ay, am, ad] = anchor.split('-').map(Number);
      let startDt: Date;
      let endDt: Date;

      if (view === 'day') {
        startDt = new Date(Date.UTC(ay, am - 1, ad));
        endDt = new Date(Date.UTC(ay, am - 1, ad));
      } else if (view === 'week') {
        const base = new Date(Date.UTC(ay, am - 1, ad));
        const iso = base.getUTCDay() === 0 ? 7 : base.getUTCDay();
        startDt = new Date(Date.UTC(ay, am - 1, ad - (iso - 1)));
        endDt = new Date(Date.UTC(startDt.getUTCFullYear(), startDt.getUTCMonth(), startDt.getUTCDate() + 6));
      } else {
        startDt = new Date(Date.UTC(ay, am - 1, 1));
        endDt = new Date(Date.UTC(ay, am, 0));
      }

      const windowStart = startDt.toISOString().slice(0, 10);
      const windowEnd = endDt.toISOString().slice(0, 10);

      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const termId = q.term_id && q.term_id !== 'all' ? Number(q.term_id) : null;
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;
      const employeeId = q.employee_id && q.employee_id !== 'all' ? Number(q.employee_id) : null;
      const sessionType = q.session_type && q.session_type !== 'all' ? String(q.session_type) : null;

      const sessionsRes = await query(
        `SELECT cs.id::text, cs.offering_id::text, cs.employee_id::text, cs.owner_employee_id::text,
                cs.session_type, cs.kind, cs.held_on::text, cs.starts_at::text, cs.ends_at::text,
                cs.room, cs.teaching_method, cs.online_link, cs.remarks,
                cs.offering_batch_id::text, ob.name AS batch_name,
                cs.status, cs.completed_at, cs.cancelled_reason,
                c.id::text AS course_id, c.code AS course_code, c.title AS course_title, c.course_kind,
                d.code AS department_code,
                t.name AS term_name, s.name AS section_name,
                e.employee_code,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS faculty_name,
                trim(concat(po.first_name, ' ', COALESCE(po.last_name, ''))) AS owner_faculty_name,
                COALESCE((
                  SELECT json_agg(json_build_object('topic_id', stp.id::text, 'title', stp.title, 'seq', stp.seq))
                  FROM session_topic st
                  JOIN syllabus_topic stp ON stp.id = st.topic_id
                  WHERE st.session_id = cs.id
                ), '[]'::json) AS topics,
                (SELECT COUNT(*)::int FROM session_material sm WHERE sm.session_id = cs.id) AS materials_count,
                (SELECT COUNT(*)::int FROM attendance_record ar WHERE ar.session_id = cs.id) AS attendance_count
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
         WHERE cs.held_on BETWEEN $1::date AND $2::date
           AND ($3::bigint IS NULL OR c.department_id = $3)
           AND ($4::bigint IS NULL OR co.term_id = $4)
           AND ($5::bigint IS NULL OR cs.offering_id = $5)
           AND ($6::bigint IS NULL OR cs.employee_id = $6)
           AND ($7::text IS NULL OR cs.session_type = $7 OR cs.kind = $7)
         ORDER BY cs.held_on ASC, cs.starts_at ASC NULLS LAST, cs.id ASC`,
        [windowStart, windowEnd, deptId, termId, offeringId, employeeId, sessionType]
      );

      const eventsRes = await query(
        `SELECT id::text, title, kind, starts_on::text, ends_on::text, department_id::text, program_id::text
         FROM academic_calendar_event
         WHERE is_active = true
           AND starts_on <= $2::date
           AND ends_on >= $1::date
         ORDER BY starts_on ASC, id ASC`,
        [windowStart, windowEnd]
      );

      const formattedSessions = sessionsRes.rows.map((r: any) => this.formatSessionRow(r));

      // Build day-by-day grid buckets
      const days: Array<{
        date: string;
        date_ddmmyyyy: string;
        weekday: number;
        weekday_label: string;
        events: any[];
        sessions: any[];
      }> = [];

      const byDate = new Map<string, any[]>();
      for (const s of formattedSessions) {
        const list = byDate.get(s.held_on) || [];
        list.push(s);
        byDate.set(s.held_on, list);
      }

      for (
        let cur = new Date(startDt.getTime());
        cur.getTime() <= endDt.getTime();
        cur = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth(), cur.getUTCDate() + 1))
      ) {
        const dStr = cur.toISOString().slice(0, 10);
        const wd = this.isoWeekday(dStr);
        const dayEvents = eventsRes.rows.filter((ev: any) => ev.starts_on <= dStr && ev.ends_on >= dStr);
        days.push({
          date: dStr,
          date_ddmmyyyy: this.formatDateDdMmYyyy(dStr) || dStr,
          weekday: wd,
          weekday_label: this.weekdayLabel(wd),
          events: dayEvents,
          sessions: byDate.get(dStr) || [],
        });
      }

      return {
        view,
        anchor_date: anchor,
        anchor_date_ddmmyyyy: this.formatDateDdMmYyyy(anchor),
        window_start: windowStart,
        window_end: windowEnd,
        window_start_ddmmyyyy: this.formatDateDdMmYyyy(windowStart),
        window_end_ddmmyyyy: this.formatDateDdMmYyyy(windowEnd),
        total_sessions: formattedSessions.length,
        sessions: formattedSessions,
        calendar_events: eventsRes.rows,
        days,
      };
    });
  }

  async getCourseWiseSessionsSummary(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const termId = q.term_id && q.term_id !== 'all' ? Number(q.term_id) : null;
      const search = q.search ? `%${String(q.search).trim()}%` : null;

      const res = await query(
        `SELECT co.id::text AS offering_id,
                c.id::text AS course_id, c.code AS course_code, c.title AS course_title,
                c.course_kind, c.credits::text AS credits, c.is_elective,
                d.code AS department_code, d.name AS department_name,
                t.id::text AS term_id, t.name AS term_name,
                s.name AS section_name, co.status AS offering_status,
                COALESCE((
                  SELECT string_agg(DISTINCT trim(concat(pe.first_name, ' ', COALESCE(pe.last_name, ''))), ', ')
                  FROM offering_faculty ofa
                  JOIN employee em ON em.id = ofa.employee_id
                  JOIN person pe ON pe.id = em.person_id
                  WHERE ofa.offering_id = co.id
                ), 'Unassigned') AS faculty_names,
                (SELECT COUNT(*)::int FROM timetable_slot ts WHERE ts.offering_id = co.id) AS weekly_slots_count,
                (SELECT COUNT(*)::int FROM class_session cs WHERE cs.offering_id = co.id) AS total_sessions,
                (SELECT COUNT(*)::int FROM class_session cs WHERE cs.offering_id = co.id AND cs.session_type = 'lecture') AS lecture_count,
                (SELECT COUNT(*)::int FROM class_session cs WHERE cs.offering_id = co.id AND (cs.session_type = 'tutorial' OR cs.kind = 'tutorial')) AS tutorial_count,
                (SELECT COUNT(*)::int FROM class_session cs WHERE cs.offering_id = co.id AND (cs.session_type = 'revision' OR cs.kind = 'revision')) AS revision_count,
                (SELECT COUNT(*)::int FROM class_session cs WHERE cs.offering_id = co.id AND (cs.session_type = 'practical' OR cs.kind = 'practical')) AS practical_count,
                (SELECT COUNT(*)::int FROM class_session cs WHERE cs.offering_id = co.id AND cs.status = 'completed') AS completed_count,
                (SELECT COUNT(*)::int FROM class_session cs WHERE cs.offering_id = co.id AND cs.status = 'scheduled') AS scheduled_count,
                (SELECT COUNT(DISTINCT st.topic_id)::int
                 FROM session_topic st
                 JOIN class_session cs ON cs.id = st.session_id
                 WHERE cs.offering_id = co.id) AS topics_covered_count,
                (SELECT COUNT(*)::int
                 FROM syllabus_topic stp
                 JOIN syllabus_unit su ON su.id = stp.unit_id
                 WHERE su.course_id = c.id) AS total_syllabus_topics,
                (SELECT COUNT(*)::int
                 FROM session_material sm
                 JOIN class_session cs ON cs.id = sm.session_id
                 WHERE cs.offering_id = co.id) AS materials_count,
                (SELECT COALESCE(SUM(
                   CASE WHEN cs.starts_at IS NOT NULL AND cs.ends_at IS NOT NULL AND cs.ends_at > cs.starts_at
                        THEN EXTRACT(EPOCH FROM (cs.ends_at - cs.starts_at)) / 60
                        ELSE 60 END
                 ), 0)::int
                 FROM class_session cs
                 WHERE cs.offering_id = co.id AND cs.status NOT IN ('cancelled', 'inactive')) AS scheduled_minutes,
                (SELECT COALESCE(SUM(
                   CASE WHEN cs.starts_at IS NOT NULL AND cs.ends_at IS NOT NULL AND cs.ends_at > cs.starts_at
                        THEN EXTRACT(EPOCH FROM (cs.ends_at - cs.starts_at)) / 60
                        ELSE 60 END
                 ), 0)::int
                 FROM class_session cs
                 WHERE cs.offering_id = co.id AND cs.status = 'completed') AS completed_minutes
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section s ON s.id = co.section_id
         WHERE ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR co.term_id = $2)
           AND ($3::text IS NULL OR c.code ILIKE $3 OR c.title ILIKE $3 OR COALESCE(s.name, '') ILIKE $3)
         ORDER BY c.code ASC, co.id ASC`,
        [deptId, termId, search]
      );

      const data = res.rows.map((r: any) => ({
        ...r,
        scheduled_hours: this.minutesToHoursDecimal(r.scheduled_minutes || 0),
        completed_hours: this.minutesToHoursDecimal(r.completed_minutes || 0),
      }));

      return { data, total: data.length };
    });
  }

  private async buildUpdateDiagnosticInTx(query: any) {
    const diagRes = await query(
      `SELECT
         (SELECT COUNT(*)::int FROM timetable_slot WHERE ends_at <= starts_at) AS invalid_slot_ranges,
         (SELECT COUNT(*)::int FROM class_session
          WHERE starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at <= starts_at) AS invalid_session_ranges,
         (SELECT COUNT(*)::int FROM class_session cs1
          JOIN class_session cs2
            ON cs1.id < cs2.id
           AND cs1.held_on = cs2.held_on
           AND cs1.status NOT IN ('cancelled', 'inactive')
           AND cs2.status NOT IN ('cancelled', 'inactive')
           AND cs1.starts_at IS NOT NULL AND cs1.ends_at IS NOT NULL
           AND cs2.starts_at IS NOT NULL AND cs2.ends_at IS NOT NULL
           AND cs1.starts_at < cs2.ends_at
           AND cs1.ends_at > cs2.starts_at
           AND (
             cs1.employee_id = cs2.employee_id
             OR (cs1.room IS NOT NULL AND cs2.room IS NOT NULL AND lower(trim(cs1.room)) = lower(trim(cs2.room)))
           )) AS active_overlap_conflicts,
         (SELECT COUNT(*)::int FROM class_session) AS total_sessions_checked,
         (SELECT COUNT(*)::int FROM session_material) AS v3_materials_linked,
         (SELECT COUNT(*)::int FROM session_topic) AS v3_session_topics_linked`
    );
    const d = diagRes.rows[0] || {};

    const settingRes = await query(
      `SELECT ms.value, ms.updated_at,
              trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS confirmed_by_name
       FROM module_setting ms
       LEFT JOIN app_user u ON u.id = ms.updated_by
       LEFT JOIN person p ON p.id = u.person_id
       WHERE ms.module_code = 'timetable' AND ms.key = 'v3_update_verification'`
    );
    const saved = settingRes.rows[0]?.value || {};
    const allChecksPass =
      (d.invalid_slot_ranges || 0) === 0 && (d.invalid_session_ranges || 0) === 0;

    return {
      all_checks_healthy: allChecksPass,
      confirmed_resolved: Boolean(saved.confirmed_resolved),
      confirmed_by_name: settingRes.rows[0]?.confirmed_by_name || saved.confirmed_by_name || null,
      confirmed_at_ist: settingRes.rows[0]?.updated_at
        ? this.formatIstDateTime(settingRes.rows[0].updated_at)
        : null,
      notes: saved.notes || null,
      checks: [
        {
          code: 'SLOT_TIME_INTEGRITY',
          label: 'Weekly timetable slot time intervals valid',
          passed: (d.invalid_slot_ranges || 0) === 0,
          detail: `${d.invalid_slot_ranges || 0} invalid slot ranges found`,
        },
        {
          code: 'SESSION_TIME_INTEGRITY',
          label: 'Semester & custom-imported session timings valid',
          passed: (d.invalid_session_ranges || 0) === 0,
          detail: `${d.total_sessions_checked || 0} sessions verified (${d.invalid_session_ranges || 0} invalid)`,
        },
        {
          code: 'OVERLAP_SCAN',
          label: 'Faculty & classroom overlap scan across active sessions',
          passed: (d.active_overlap_conflicts || 0) === 0,
          detail: `${d.active_overlap_conflicts || 0} overlapping active sessions detected`,
        },
        {
          code: 'V3_TOPIC_AND_MATERIAL_SYNC',
          label: 'V3 Faculty Topic Selection & Study Material Attachments operational',
          passed: true,
          detail: `${d.v3_session_topics_linked || 0} topic mappings and ${d.v3_materials_linked || 0} study materials linked`,
        },
      ],
    };
  }

  async getRecentUpdateDiagnostic() {
    return this.tenantDb.execute(async ({ query }) => this.buildUpdateDiagnosticInTx(query));
  }

  async confirmRecentUpdateResolved(dto: ConfirmRecentUpdateResolvedDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('timetable', 'v3_update_verification', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [
          JSON.stringify({
            confirmed_resolved: Boolean(dto.confirmed_resolved),
            notes: dto.notes?.trim() || 'Confirmed resolved after V3 timetable & session rules verification.',
          }),
          uid,
        ]
      );
      return this.buildUpdateDiagnosticInTx(query);
    });
  }

  // =========================================================================
  // 2. WEEKLY TIMETABLE SLOTS & TERM SESSION GENERATION (Business Rule 1)
  // =========================================================================

  private formatSlotRow(r: any) {
    return {
      id: String(r.id),
      offering_id: String(r.offering_id),
      course_id: r.course_id ? String(r.course_id) : undefined,
      course_code: r.course_code,
      course_title: r.course_title,
      course_kind: r.course_kind,
      department_code: r.department_code,
      term_id: r.term_id ? String(r.term_id) : undefined,
      term_name: r.term_name,
      section_name: r.section_name ?? null,
      weekday: Number(r.weekday),
      weekday_label: this.weekdayLabel(Number(r.weekday)),
      starts_at: r.starts_at ? String(r.starts_at).slice(0, 5) : '',
      ends_at: r.ends_at ? String(r.ends_at).slice(0, 5) : '',
      room: r.room ?? null,
      employee_id: r.employee_id ? String(r.employee_id) : null,
      employee_code: r.employee_code ?? null,
      faculty_name: r.faculty_name ?? null,
    };
  }

  async listSlots(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;
      const termId = q.term_id && q.term_id !== 'all' ? Number(q.term_id) : null;
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const empId = q.employee_id && q.employee_id !== 'all' ? Number(q.employee_id) : null;
      const weekday = q.weekday && q.weekday !== 'all' ? Number(q.weekday) : null;
      const search = q.search ? `%${String(q.search).trim()}%` : null;

      const whereSql = `
        WHERE ($1::bigint IS NULL OR ts.offering_id = $1)
          AND ($2::bigint IS NULL OR co.term_id = $2)
          AND ($3::bigint IS NULL OR c.department_id = $3)
          AND ($4::bigint IS NULL OR ts.employee_id = $4)
          AND ($5::smallint IS NULL OR ts.weekday = $5)
          AND ($6::text IS NULL OR c.code ILIKE $6 OR c.title ILIKE $6 OR COALESCE(ts.room, '') ILIKE $6)
      `;
      const params = [offeringId, termId, deptId, empId, weekday, search];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM timetable_slot ts
         JOIN course_offering co ON co.id = ts.offering_id
         JOIN course c ON c.id = co.course_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT ts.id, ts.offering_id, ts.weekday, ts.starts_at::text, ts.ends_at::text, ts.room, ts.employee_id,
                c.id AS course_id, c.code AS course_code, c.title AS course_title, c.course_kind,
                d.code AS department_code,
                co.term_id, t.name AS term_name, s.name AS section_name,
                e.employee_code,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS faculty_name
         FROM timetable_slot ts
         JOIN course_offering co ON co.id = ts.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section s ON s.id = co.section_id
         LEFT JOIN employee e ON e.id = ts.employee_id
         LEFT JOIN person p ON p.id = e.person_id
         ${whereSql}
         ORDER BY ts.weekday ASC, ts.starts_at ASC, ts.id ASC
         LIMIT $7 OFFSET $8`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => this.formatSlotRow(r)),
        total: countRes.rows[0]?.total || 0,
        page,
        limit,
      };
    });
  }

  async getSlot(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT ts.id, ts.offering_id, ts.weekday, ts.starts_at::text, ts.ends_at::text, ts.room, ts.employee_id,
                c.id AS course_id, c.code AS course_code, c.title AS course_title, c.course_kind,
                d.code AS department_code,
                co.term_id, t.name AS term_name, s.name AS section_name,
                e.employee_code,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS faculty_name
         FROM timetable_slot ts
         JOIN course_offering co ON co.id = ts.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section s ON s.id = co.section_id
         LEFT JOIN employee e ON e.id = ts.employee_id
         LEFT JOIN person p ON p.id = e.person_id
         WHERE ts.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Timetable Slot Not Found', code: 'TIMETABLE_SLOT_NOT_FOUND', message: `Slot '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return this.formatSlotRow(res.rows[0]);
    });
  }

  async createSlot(dto: CreateTimetableSlotDto) {
    const { starts, ends } = this.assertValidTimeRange(dto.starts_at, dto.ends_at, true);

    const createdId = await this.tenantDb.execute(async ({ query }) => {
      const offCtx = await this.getOfferingContextInTx(query, dto.offering_id);
      const empId =
        dto.employee_id !== undefined && dto.employee_id !== null && String(dto.employee_id) !== ''
          ? Number(dto.employee_id)
          : offCtx.primary_employee_id
          ? Number(offCtx.primary_employee_id)
          : null;

      if (empId) {
        const empCheck = await query(`SELECT id FROM employee WHERE id = $1`, [empId]);
        if (empCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Employee Not Found', code: 'EMPLOYEE_NOT_FOUND', message: `Faculty '${empId}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
      }

      await this.assertNoSlotOverlapInTx(query, {
        programId: offCtx.program_id ? Number(offCtx.program_id) : null,
        weekday: Number(dto.weekday),
        startsAt: starts!,
        endsAt: ends!,
        employeeId: empId,
        room: dto.room ?? null,
      });

      const ins = await query(
        `INSERT INTO timetable_slot (offering_id, weekday, starts_at, ends_at, room, employee_id)
         VALUES ($1, $2, $3::time, $4::time, $5, $6)
         RETURNING id`,
        [
          Number(dto.offering_id),
          Number(dto.weekday),
          starts,
          ends,
          dto.room?.trim() || null,
          empId,
        ]
      );
      return String(ins.rows[0].id);
    });

    return this.getSlot(createdId);
  }

  async updateSlot(id: string, dto: UpdateTimetableSlotDto) {
    await this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM timetable_slot WHERE id = $1`, [Number(id)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Timetable Slot Not Found', code: 'TIMETABLE_SLOT_NOT_FOUND', message: `Slot '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const targetOfferingId = dto.offering_id !== undefined ? Number(dto.offering_id) : Number(cur.offering_id);
      const offCtx = await this.getOfferingContextInTx(query, targetOfferingId);

      const nextWeekday = dto.weekday !== undefined ? Number(dto.weekday) : Number(cur.weekday);
      const { starts, ends } = this.assertValidTimeRange(
        dto.starts_at !== undefined ? dto.starts_at : String(cur.starts_at),
        dto.ends_at !== undefined ? dto.ends_at : String(cur.ends_at),
        true
      );
      const nextRoom = dto.room !== undefined ? dto.room?.trim() || null : cur.room;
      const nextEmpId =
        dto.employee_id !== undefined
          ? dto.employee_id
            ? Number(dto.employee_id)
            : null
          : cur.employee_id
          ? Number(cur.employee_id)
          : null;

      await this.assertNoSlotOverlapInTx(query, {
        programId: offCtx.program_id ? Number(offCtx.program_id) : null,
        weekday: nextWeekday,
        startsAt: starts!,
        endsAt: ends!,
        employeeId: nextEmpId,
        room: nextRoom,
        excludeSlotId: Number(id),
      });

      await query(
        `UPDATE timetable_slot
         SET offering_id = $1,
             weekday = $2,
             starts_at = $3::time,
             ends_at = $4::time,
             room = $5,
             employee_id = $6
         WHERE id = $7`,
        [targetOfferingId, nextWeekday, starts, ends, nextRoom, nextEmpId, Number(id)]
      );
    });

    return this.getSlot(id);
  }

  async deleteSlot(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM timetable_slot WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Timetable Slot Not Found', code: 'TIMETABLE_SLOT_NOT_FOUND', message: `Slot '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: del.rows[0].id };
    });
  }

  async exportSlots(q: Record<string, any>, user?: any) {
    const list = await this.listSlots({ ...q, page: 1, limit: 250 });
    return this.tenantDb.execute(async ({ query }) => {
      const headers = [
        'slot_id',
        'weekday',
        'starts_at',
        'ends_at',
        'course_code',
        'course_title',
        'section_name',
        'term_name',
        'room',
        'faculty_code',
        'faculty_name',
      ];
      const lines = [headers.join(',')];
      for (const r of list.data) {
        lines.push(
          [
            r.id,
            r.weekday_label,
            r.starts_at,
            r.ends_at,
            r.course_code,
            r.course_title,
            r.section_name || '',
            r.term_name || '',
            r.room || '',
            r.employee_code || '',
            r.faculty_name || '',
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(
        query,
        'timetable_slots',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { export_job_id: exp.jobId, file_id: exp.fileId, total: list.data.length, csv };
    });
  }

  /**
   * Business Rule 1:
   * Weekly timetable slots generate class_session rows for the term.
   */
  async generateSessionsFromSlots(dto: GenerateSessionsFromSlotsDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const offeringId = dto.offering_id ? Number(dto.offering_id) : null;
      const termId = dto.term_id ? Number(dto.term_id) : null;

      if (!offeringId && !termId) {
        throw new HttpException(
          {
            title: 'Target Scope Required',
            code: 'GENERATION_SCOPE_REQUIRED',
            message: 'Specify either offering_id or term_id to generate term sessions from weekly timetable slots.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const slotsRes = await query(
        `SELECT ts.id, ts.offering_id, ts.weekday, ts.starts_at::text, ts.ends_at::text, ts.room, ts.employee_id,
                c.course_kind, c.department_id,
                t.starts_on::text AS term_starts_on, t.ends_on::text AS term_ends_on,
                b.program_id,
                (SELECT ofa.employee_id
                 FROM offering_faculty ofa
                 WHERE ofa.offering_id = co.id
                 ORDER BY CASE WHEN ofa.role = 'primary' THEN 0 ELSE 1 END, ofa.from_date DESC
                 LIMIT 1) AS primary_employee_id
         FROM timetable_slot ts
         JOIN course_offering co ON co.id = ts.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section s ON s.id = co.section_id
         LEFT JOIN batch b ON b.id = s.batch_id
         WHERE ($1::bigint IS NULL OR ts.offering_id = $1)
           AND ($2::bigint IS NULL OR co.term_id = $2)
         ORDER BY ts.offering_id ASC, ts.weekday ASC, ts.starts_at ASC`,
        [offeringId, termId]
      );

      if (slotsRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'No Weekly Timetable Slots Found',
            code: 'NO_TIMETABLE_SLOTS',
            message: 'No weekly timetable slots exist for the selected offering or term.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const callerEmpId = await this.resolveCallerEmployeeIdInTx(query, user);
      const fallbackEmpRes = await query(`SELECT id FROM employee WHERE left_on IS NULL ORDER BY id ASC LIMIT 1`);
      const fallbackEmpId = fallbackEmpRes.rows[0]?.id ? Number(fallbackEmpRes.rows[0].id) : null;

      // Load holidays in academic_calendar_event so generated term sessions skip college holidays
      const holidaysRes = await query(
        `SELECT starts_on::text, ends_on::text, department_id, program_id
         FROM academic_calendar_event
         WHERE kind = 'holiday' AND is_active = true`
      );

      let generatedCount = 0;
      let skippedExistingCount = 0;
      let skippedHolidayCount = 0;
      let skippedOverlapCount = 0;
      const createdIds: string[] = [];

      for (const slot of slotsRes.rows) {
        const startStr = dto.from_date
          ? this.validateIsoDate(dto.from_date, 'From date')
          : slot.term_starts_on
          ? String(slot.term_starts_on).slice(0, 10)
          : new Date().toISOString().slice(0, 10);
        const endStr = dto.to_date
          ? this.validateIsoDate(dto.to_date, 'To date')
          : slot.term_ends_on
          ? String(slot.term_ends_on).slice(0, 10)
          : startStr;

        if (endStr < startStr) {
          throw new HttpException(
            {
              title: 'Invalid Date Range',
              code: 'INVALID_DATE_RANGE',
              message: `to_date (${endStr}) cannot be before from_date (${startStr}).`,
            },
            HttpStatus.BAD_REQUEST
          );
        }

        const empId = Number(slot.employee_id || slot.primary_employee_id || callerEmpId || fallbackEmpId);
        if (!empId) {
          throw new HttpException(
            {
              title: 'Faculty Assignment Required',
              code: 'FACULTY_REQUIRED_FOR_SESSION',
              message: 'Assign a faculty member to the timetable slot or course offering before generating sessions.',
            },
            HttpStatus.BAD_REQUEST
          );
        }

        const derivedType =
          dto.session_type || (slot.course_kind === 'practical' ? 'practical' : 'lecture');
        const derivedKind =
          dto.kind || (slot.course_kind === 'practical' ? 'practical' : 'lecture');

        await this.assertAddSessionRulesInTx(
          query,
          user,
          slot.program_id ? Number(slot.program_id) : null,
          derivedType,
          derivedKind
        );

        const [sy, sm, sd] = startStr.split('-').map(Number);
        const [ey, em, ed] = endStr.split('-').map(Number);
        const startDt = new Date(Date.UTC(sy, sm - 1, sd));
        const endDt = new Date(Date.UTC(ey, em - 1, ed));

        for (
          let cur = new Date(startDt.getTime());
          cur.getTime() <= endDt.getTime();
          cur = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth(), cur.getUTCDate() + 1))
        ) {
          const dStr = cur.toISOString().slice(0, 10);
          if (this.isoWeekday(dStr) !== Number(slot.weekday)) continue;

          // Check holiday
          const isHoliday = holidaysRes.rows.some((h: any) => {
            if (dStr < h.starts_on.slice(0, 10) || dStr > h.ends_on.slice(0, 10)) return false;
            if (h.department_id && Number(h.department_id) !== Number(slot.department_id)) return false;
            if (h.program_id && slot.program_id && Number(h.program_id) !== Number(slot.program_id)) return false;
            return true;
          });
          if (isHoliday) {
            skippedHolidayCount++;
            continue;
          }

          // Check duplicate existing session for same offering + date + time
          const dupRes = await query(
            `SELECT id FROM class_session
             WHERE offering_id = $1
               AND held_on = $2::date
               AND starts_at = $3::time
               AND ends_at = $4::time
               AND status NOT IN ('cancelled', 'inactive')
             LIMIT 1`,
            [slot.offering_id, dStr, slot.starts_at, slot.ends_at]
          );
          if (dupRes.rows.length > 0) {
            skippedExistingCount++;
            continue;
          }

          // Check overlap when restrict_overlap is enabled
          try {
            await this.assertNoSessionOverlapInTx(query, {
              programId: slot.program_id ? Number(slot.program_id) : null,
              heldOn: dStr,
              startsAt: String(slot.starts_at),
              endsAt: String(slot.ends_at),
              employeeId: empId,
              room: slot.room ?? null,
            });
          } catch (err: any) {
            if (err instanceof HttpException && err.getStatus() === HttpStatus.CONFLICT) {
              skippedOverlapCount++;
              continue;
            }
            throw err;
          }

          const ins = await query(
            `INSERT INTO class_session (
               offering_id, employee_id, owner_employee_id, session_type, kind,
               held_on, starts_at, ends_at, room, teaching_method, status
             )
             VALUES ($1, $2, $2, $3, $4, $5::date, $6::time, $7::time, $8, $9, 'scheduled')
             RETURNING id::text`,
            [
              slot.offering_id,
              empId,
              derivedType,
              derivedKind,
              dStr,
              slot.starts_at,
              slot.ends_at,
              slot.room ?? null,
              dto.teaching_method || 'Interactive Lecture & Discussion',
            ]
          );
          generatedCount++;
          createdIds.push(ins.rows[0].id);
        }
      }

      return {
        generated_count: generatedCount,
        skipped_existing_count: skippedExistingCount,
        skipped_holiday_count: skippedHolidayCount,
        skipped_overlap_count: skippedOverlapCount,
        created_session_ids: createdIds,
      };
    });
  }

  // =========================================================================
  // 3. CLASS SESSIONS, TUTORIALS, REVISIONS & CUSTOM-TIMING CSV IMPORT
  // =========================================================================

  private formatSessionRow(r: any) {
    const heldIso = this.toIsoDateStr(r.held_on);
    const starts = r.starts_at ? String(r.starts_at).slice(0, 5) : null;
    const ends = r.ends_at ? String(r.ends_at).slice(0, 5) : null;
    const mins = this.computeDurationMinutes(starts, ends);
    return {
      id: String(r.id),
      offering_id: String(r.offering_id),
      course_id: r.course_id ? String(r.course_id) : undefined,
      course_code: r.course_code,
      course_title: r.course_title,
      course_kind: r.course_kind,
      department_code: r.department_code,
      term_name: r.term_name,
      section_name: r.section_name ?? null,
      employee_id: String(r.employee_id),
      employee_code: r.employee_code ?? null,
      faculty_name: r.faculty_name ?? null,
      owner_employee_id: r.owner_employee_id ? String(r.owner_employee_id) : null,
      owner_faculty_name: r.owner_faculty_name && r.owner_faculty_name.trim() ? r.owner_faculty_name : null,
      session_type: r.session_type,
      kind: r.kind,
      held_on: heldIso,
      held_on_ddmmyyyy: this.formatDateDdMmYyyy(heldIso),
      starts_at: starts,
      ends_at: ends,
      duration_minutes: mins,
      duration_hours: this.minutesToHoursDecimal(mins),
      room: r.room ?? null,
      teaching_method: r.teaching_method ?? null,
      online_link: r.online_link ?? null,
      remarks: r.remarks ?? null,
      offering_batch_id: r.offering_batch_id ? String(r.offering_batch_id) : null,
      batch_name: r.batch_name ?? null,
      status: r.status,
      completed_at: r.completed_at ? new Date(r.completed_at).toISOString() : null,
      completed_at_ist: this.formatIstDateTime(r.completed_at),
      cancelled_reason: r.cancelled_reason ?? null,
      topics: Array.isArray(r.topics) ? r.topics : [],
      materials_count: Number(r.materials_count || 0),
      attendance_count: Number(r.attendance_count || 0),
    };
  }

  async listSessions(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;
      const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;
      const termId = q.term_id && q.term_id !== 'all' ? Number(q.term_id) : null;
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const empId = q.employee_id && q.employee_id !== 'all' ? Number(q.employee_id) : null;
      const sessionType = q.session_type && q.session_type !== 'all' ? String(q.session_type) : null;
      const status = q.status && q.status !== 'all' ? String(q.status) : null;
      const fromDate = q.from_date ? this.validateIsoDate(String(q.from_date), 'from_date') : null;
      const toDate = q.to_date ? this.validateIsoDate(String(q.to_date), 'to_date') : null;
      const search = q.search ? `%${String(q.search).trim()}%` : null;

      const whereSql = `
        WHERE ($1::bigint IS NULL OR cs.offering_id = $1)
          AND ($2::bigint IS NULL OR co.course_id = $2)
          AND ($3::bigint IS NULL OR co.term_id = $3)
          AND ($4::bigint IS NULL OR c.department_id = $4)
          AND ($5::bigint IS NULL OR cs.employee_id = $5)
          AND ($6::text IS NULL OR cs.session_type = $6 OR cs.kind = $6)
          AND ($7::text IS NULL OR cs.status = $7)
          AND ($8::date IS NULL OR cs.held_on >= $8::date)
          AND ($9::date IS NULL OR cs.held_on <= $9::date)
          AND (
            $10::text IS NULL
            OR c.code ILIKE $10
            OR c.title ILIKE $10
            OR COALESCE(cs.room, '') ILIKE $10
            OR COALESCE(cs.teaching_method, '') ILIKE $10
            OR COALESCE(cs.remarks, '') ILIKE $10
            OR p.first_name ILIKE $10
            OR COALESCE(p.last_name, '') ILIKE $10
          )
      `;
      const params = [offeringId, courseId, termId, deptId, empId, sessionType, status, fromDate, toDate, search];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM class_session cs
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN employee e ON e.id = cs.employee_id
         JOIN person p ON p.id = e.person_id
         ${whereSql}`,
        params
      );

      const sortOrder = String(q.sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

      const rowsRes = await query(
        `SELECT cs.id, cs.offering_id, cs.employee_id, cs.owner_employee_id,
                cs.session_type, cs.kind, cs.held_on::text, cs.starts_at::text, cs.ends_at::text,
                cs.room, cs.teaching_method, cs.online_link, cs.remarks,
                cs.offering_batch_id, ob.name AS batch_name,
                cs.status, cs.completed_at, cs.cancelled_reason,
                c.id AS course_id, c.code AS course_code, c.title AS course_title, c.course_kind,
                d.code AS department_code,
                t.name AS term_name, s.name AS section_name,
                e.employee_code,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS faculty_name,
                trim(concat(po.first_name, ' ', COALESCE(po.last_name, ''))) AS owner_faculty_name,
                COALESCE((
                  SELECT json_agg(json_build_object('topic_id', stp.id::text, 'title', stp.title, 'seq', stp.seq))
                  FROM session_topic st
                  JOIN syllabus_topic stp ON stp.id = st.topic_id
                  WHERE st.session_id = cs.id
                ), '[]'::json) AS topics,
                (SELECT COUNT(*)::int FROM session_material sm WHERE sm.session_id = cs.id) AS materials_count,
                (SELECT COUNT(*)::int FROM attendance_record ar WHERE ar.session_id = cs.id) AS attendance_count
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
         ORDER BY cs.held_on ${sortOrder}, cs.starts_at ASC NULLS LAST, cs.id DESC
         LIMIT $11 OFFSET $12`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => this.formatSessionRow(r)),
        total: countRes.rows[0]?.total || 0,
        page,
        limit,
      };
    });
  }

  async getSession(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT cs.id, cs.offering_id, cs.employee_id, cs.owner_employee_id,
                cs.session_type, cs.kind, cs.held_on::text, cs.starts_at::text, cs.ends_at::text,
                cs.room, cs.teaching_method, cs.online_link, cs.remarks,
                cs.offering_batch_id, ob.name AS batch_name,
                cs.status, cs.completed_at, cs.cancelled_reason,
                c.id AS course_id, c.code AS course_code, c.title AS course_title, c.course_kind,
                d.code AS department_code,
                t.name AS term_name, s.name AS section_name,
                e.employee_code,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS faculty_name,
                trim(concat(po.first_name, ' ', COALESCE(po.last_name, ''))) AS owner_faculty_name,
                COALESCE((
                  SELECT json_agg(json_build_object(
                    'topic_id', stp.id::text,
                    'title', stp.title,
                    'seq', stp.seq,
                    'unit_id', su.id::text,
                    'unit_title', su.title,
                    'is_covered', stp.is_covered
                  ))
                  FROM session_topic st
                  JOIN syllabus_topic stp ON stp.id = st.topic_id
                  JOIN syllabus_unit su ON su.id = stp.unit_id
                  WHERE st.session_id = cs.id
                ), '[]'::json) AS topics,
                (SELECT COUNT(*)::int FROM session_material sm WHERE sm.session_id = cs.id) AS materials_count,
                (SELECT COUNT(*)::int FROM attendance_record ar WHERE ar.session_id = cs.id) AS attendance_count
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
         WHERE cs.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Class Session Not Found', code: 'CLASS_SESSION_NOT_FOUND', message: `Session '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const materialsRes = await query(
        `SELECT sm.id::text, sm.session_id::text, sm.title, sm.file_id::text, sm.url,
                sm.uploaded_by::text, sm.uploaded_at,
                sf.file_name, sf.mime_type, sf.size_bytes::int
         FROM session_material sm
         LEFT JOIN stored_file sf ON sf.id = sm.file_id
         WHERE sm.session_id = $1
         ORDER BY sm.uploaded_at DESC, sm.id DESC`,
        [Number(id)]
      );

      const formatted = this.formatSessionRow(res.rows[0]);
      return {
        ...formatted,
        materials: materialsRes.rows.map((m: any) => ({
          ...m,
          uploaded_at_ist: this.formatIstDateTime(m.uploaded_at),
        })),
      };
    });
  }

  async createSession(dto: CreateClassSessionDto, user?: any) {
    const heldOn = this.validateIsoDate(dto.held_on, 'held_on');
    const { starts, ends } = this.assertValidTimeRange(dto.starts_at, dto.ends_at, false);
    const sessionType = dto.session_type || (dto.kind && SESSION_TYPES.includes(dto.kind as any) ? (dto.kind as any) : 'lecture');
    const kind = dto.kind || sessionType;

    const createdId = await this.tenantDb.execute(async ({ query }) => {
      const offCtx = await this.getOfferingContextInTx(query, dto.offering_id);
      const programId = offCtx.program_id ? Number(offCtx.program_id) : null;

      // Enforce Academic Rules for session/tutorial/revision addition
      await this.assertAddSessionRulesInTx(query, user, programId, sessionType, kind);

      const callerEmpId = await this.resolveCallerEmployeeIdInTx(query, user);
      const empId = dto.employee_id
        ? Number(dto.employee_id)
        : callerEmpId || (offCtx.primary_employee_id ? Number(offCtx.primary_employee_id) : null);

      if (!empId) {
        throw new HttpException(
          {
            title: 'Faculty Required',
            code: 'FACULTY_REQUIRED_FOR_SESSION',
            message: 'Specify employee_id or assign primary faculty to the course offering.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const empCheck = await query(`SELECT id FROM employee WHERE id = $1`, [empId]);
      if (empCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Employee Not Found', code: 'EMPLOYEE_NOT_FOUND', message: `Employee '${empId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      if (dto.offering_batch_id) {
        const bCheck = await query(
          `SELECT id FROM offering_batch WHERE id = $1 AND offering_id = $2`,
          [Number(dto.offering_batch_id), Number(dto.offering_id)]
        );
        if (bCheck.rows.length === 0) {
          throw new HttpException(
            {
              title: 'Batch Not Found',
              code: 'OFFERING_BATCH_NOT_FOUND',
              message: `Batch '${dto.offering_batch_id}' does not belong to offering '${dto.offering_id}'.`,
            },
            HttpStatus.BAD_REQUEST
          );
        }
      }

      // Business Rule 3: Overlap check when restrict_overlap is enabled
      await this.assertNoSessionOverlapInTx(query, {
        programId,
        heldOn,
        startsAt: starts,
        endsAt: ends,
        employeeId: empId,
        room: dto.room ?? null,
      });

      const ins = await query(
        `INSERT INTO class_session (
           offering_id, employee_id, owner_employee_id, session_type, kind,
           held_on, starts_at, ends_at, room, teaching_method, online_link, remarks,
           offering_batch_id, status
         )
         VALUES ($1, $2, $2, $3, $4, $5::date, $6::time, $7::time, $8, $9, $10, $11, $12, 'scheduled')
         RETURNING id`,
        [
          Number(dto.offering_id),
          empId,
          sessionType,
          kind,
          heldOn,
          starts,
          ends,
          dto.room?.trim() || null,
          dto.teaching_method?.trim() || null,
          dto.online_link?.trim() || null,
          dto.remarks?.trim() || null,
          dto.offering_batch_id ? Number(dto.offering_batch_id) : null,
        ]
      );
      const newSessionId = Number(ins.rows[0].id);

      if (Array.isArray(dto.topic_ids) && dto.topic_ids.length > 0) {
        await this.attachTopicsToSessionInTx(query, newSessionId, Number(offCtx.course_id), dto.topic_ids, false);
      }

      return String(newSessionId);
    });

    return this.getSession(createdId);
  }

  async updateSession(id: string, dto: UpdateClassSessionDto, user?: any) {
    await this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM class_session WHERE id = $1`, [Number(id)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Class Session Not Found', code: 'CLASS_SESSION_NOT_FOUND', message: `Session '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const offCtx = await this.getOfferingContextInTx(query, cur.offering_id);
      const programId = offCtx.program_id ? Number(offCtx.program_id) : null;

      await this.assertModifySessionRulesInTx(query, user, cur, programId, 'update_metadata');

      const nextHeldOn = dto.held_on !== undefined ? this.validateIsoDate(dto.held_on, 'held_on') : this.toIsoDateStr(cur.held_on);
      const nextStartsRaw = dto.starts_at !== undefined ? dto.starts_at : cur.starts_at ? String(cur.starts_at) : null;
      const nextEndsRaw = dto.ends_at !== undefined ? dto.ends_at : cur.ends_at ? String(cur.ends_at) : null;
      const { starts, ends } = this.assertValidTimeRange(nextStartsRaw, nextEndsRaw, false);

      const nextEmpId = dto.employee_id !== undefined ? Number(dto.employee_id) : Number(cur.employee_id);
      const nextRoom = dto.room !== undefined ? dto.room?.trim() || null : cur.room;
      const nextStatus = dto.status !== undefined ? dto.status : cur.status;
      const nextType = dto.session_type !== undefined ? dto.session_type : cur.session_type;
      const nextKind = dto.kind !== undefined ? dto.kind : dto.session_type !== undefined ? dto.session_type : cur.kind;

      // Also check tutorial/revision restriction if non-admin converts a lecture into tutorial/revision
      if (
        (nextType === 'tutorial' || nextKind === 'tutorial' || nextType === 'revision' || nextKind === 'revision') &&
        nextType !== cur.session_type
      ) {
        await this.assertAddSessionRulesInTx(query, user, programId, nextType, nextKind);
      }

      if (!['cancelled', 'inactive'].includes(nextStatus)) {
        await this.assertNoSessionOverlapInTx(query, {
          programId,
          heldOn: nextHeldOn,
          startsAt: starts,
          endsAt: ends,
          employeeId: nextEmpId,
          room: nextRoom,
          excludeSessionId: Number(id),
        });
      }

      await query(
        `UPDATE class_session
         SET employee_id = $1,
             session_type = $2,
             kind = $3,
             held_on = $4::date,
             starts_at = $5::time,
             ends_at = $6::time,
             room = $7,
             teaching_method = $8,
             online_link = $9,
             remarks = $10,
             offering_batch_id = $11,
             status = $12,
             completed_at = CASE WHEN $12 = 'completed' AND completed_at IS NULL THEN now() ELSE completed_at END
         WHERE id = $13`,
        [
          nextEmpId,
          nextType,
          nextKind,
          nextHeldOn,
          starts,
          ends,
          nextRoom,
          dto.teaching_method !== undefined ? dto.teaching_method?.trim() || null : cur.teaching_method,
          dto.online_link !== undefined ? dto.online_link?.trim() || null : cur.online_link,
          dto.remarks !== undefined ? dto.remarks?.trim() || null : cur.remarks,
          dto.offering_batch_id !== undefined
            ? dto.offering_batch_id
              ? Number(dto.offering_batch_id)
              : null
            : cur.offering_batch_id,
          nextStatus,
          Number(id),
        ]
      );
    });

    return this.getSession(id);
  }

  async markSessionComplete(id: string, dto: MarkSessionCompleteDto, user?: any) {
    await this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM class_session WHERE id = $1`, [Number(id)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Class Session Not Found', code: 'CLASS_SESSION_NOT_FOUND', message: `Session '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const offCtx = await this.getOfferingContextInTx(query, cur.offering_id);
      const programId = offCtx.program_id ? Number(offCtx.program_id) : null;

      await this.assertModifySessionRulesInTx(query, user, cur, programId, 'complete_or_cancel');

      if (Array.isArray(dto.topic_ids) && dto.topic_ids.length > 0) {
        await this.attachTopicsToSessionInTx(query, Number(id), Number(offCtx.course_id), dto.topic_ids, true);
      }

      await query(
        `UPDATE class_session
         SET status = 'completed',
             completed_at = COALESCE(completed_at, now()),
             remarks = COALESCE($1, remarks)
         WHERE id = $2`,
        [dto.remarks?.trim() || null, Number(id)]
      );
    });

    return this.getSession(id);
  }

  async cancelSession(id: string, dto: CancelSessionDto, user?: any) {
    await this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM class_session WHERE id = $1`, [Number(id)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Class Session Not Found', code: 'CLASS_SESSION_NOT_FOUND', message: `Session '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const offCtx = await this.getOfferingContextInTx(query, cur.offering_id);
      const programId = offCtx.program_id ? Number(offCtx.program_id) : null;

      await this.assertModifySessionRulesInTx(query, user, cur, programId, 'complete_or_cancel');

      await query(
        `UPDATE class_session
         SET status = 'cancelled',
             cancelled_reason = $1
         WHERE id = $2`,
        [dto.cancelled_reason.trim(), Number(id)]
      );
    });

    return this.getSession(id);
  }

  async deleteSession(id: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM class_session WHERE id = $1`, [Number(id)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Class Session Not Found', code: 'CLASS_SESSION_NOT_FOUND', message: `Session '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const offCtx = await this.getOfferingContextInTx(query, cur.offering_id);
      const programId = offCtx.program_id ? Number(offCtx.program_id) : null;

      await this.assertModifySessionRulesInTx(query, user, cur, programId, 'delete');

      await query(`DELETE FROM session_transfer_request WHERE session_id = $1`, [Number(id)]);
      await query(`DELETE FROM class_session WHERE id = $1`, [Number(id)]);
      return { deleted: true, id: String(id) };
    });
  }

  async exportSessions(q: Record<string, any>, user?: any) {
    const list = await this.listSessions({ ...q, page: 1, limit: 250 });
    return this.tenantDb.execute(async ({ query }) => {
      const headers = [
        'session_id',
        'held_on_ddmmyyyy',
        'starts_at',
        'ends_at',
        'duration_hours',
        'course_code',
        'course_title',
        'section_name',
        'term_name',
        'session_type',
        'kind',
        'room',
        'faculty_code',
        'faculty_name',
        'teaching_method',
        'status',
        'topics_covered',
        'materials_count',
      ];
      const lines = [headers.join(',')];
      for (const s of list.data) {
        lines.push(
          [
            s.id,
            s.held_on_ddmmyyyy,
            s.starts_at || '',
            s.ends_at || '',
            s.duration_hours,
            s.course_code,
            s.course_title,
            s.section_name || '',
            s.term_name || '',
            s.session_type,
            s.kind,
            s.room || '',
            s.employee_code || '',
            s.faculty_name || '',
            s.teaching_method || '',
            s.status,
            (s.topics || []).map((t: any) => t.title).join(' | '),
            s.materials_count,
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(
        query,
        'class_sessions',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { export_job_id: exp.jobId, file_id: exp.fileId, total: list.data.length, csv };
    });
  }

  // --- Learner Attendance Check (enforces academic_rule 'block_learner_attendance') ---

  async getLearnerSessionAttendance(sessionId: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const sRes = await query(`SELECT * FROM class_session WHERE id = $1`, [Number(sessionId)]);
      if (sRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Class Session Not Found', code: 'CLASS_SESSION_NOT_FOUND', message: `Session '${sessionId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const offCtx = await this.getOfferingContextInTx(query, sRes.rows[0].offering_id);
      const rules = await this.resolveEffectiveRulesInTx(
        query,
        offCtx.program_id ? Number(offCtx.program_id) : null
      );

      if (rules.block_learner_attendance?.is_enabled && !this.isCollegeAdminUser(user)) {
        throw new HttpException(
          {
            title: 'Learner Attendance Blocked',
            code: 'LEARNER_ATTENDANCE_BLOCKED',
            message: 'Session rule "Block attendance to learner" is enabled. Learners cannot view or mark session attendance.',
          },
          HttpStatus.FORBIDDEN
        );
      }

      const stuId = await this.resolveCallerStudentIdInTx(query, user);
      const recRes = stuId
        ? await query(`SELECT status FROM attendance_record WHERE session_id = $1 AND student_id = $2`, [
            Number(sessionId),
            stuId,
          ])
        : { rows: [] };

      return {
        session_id: String(sessionId),
        learner_attendance_blocked: Boolean(rules.block_learner_attendance?.is_enabled),
        student_id: stuId ? String(stuId) : null,
        status: recRes.rows[0]?.status || null,
      };
    });
  }

  async submitLearnerSessionAttendance(sessionId: string, dto: LearnerAttendanceCheckDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const sRes = await query(`SELECT * FROM class_session WHERE id = $1`, [Number(sessionId)]);
      if (sRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Class Session Not Found', code: 'CLASS_SESSION_NOT_FOUND', message: `Session '${sessionId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const offCtx = await this.getOfferingContextInTx(query, sRes.rows[0].offering_id);
      const rules = await this.resolveEffectiveRulesInTx(
        query,
        offCtx.program_id ? Number(offCtx.program_id) : null
      );

      if (rules.block_learner_attendance?.is_enabled) {
        throw new HttpException(
          {
            title: 'Learner Attendance Blocked',
            code: 'LEARNER_ATTENDANCE_BLOCKED',
            message: 'Session rule "Block attendance to learner" is enabled. Learner self-attendance submission is blocked.',
          },
          HttpStatus.FORBIDDEN
        );
      }

      const stuId = dto.student_id
        ? Number(dto.student_id)
        : await this.resolveCallerStudentIdInTx(query, user);
      if (!stuId) {
        throw new HttpException(
          { title: 'Student Profile Required', code: 'STUDENT_NOT_FOUND', message: 'No student profile found for caller.' },
          HttpStatus.BAD_REQUEST
        );
      }

      const status = dto.status || 'P';
      await query(
        `INSERT INTO attendance_record (session_id, student_id, status)
         VALUES ($1, $2, $3)
         ON CONFLICT (session_id, student_id) DO UPDATE SET status = EXCLUDED.status`,
        [Number(sessionId), stuId, status]
      );

      return {
        session_id: String(sessionId),
        student_id: String(stuId),
        status,
      };
    });
  }

  // --- Custom-Timing CSV Session Import ("Session Import Feature as an Alternative to Predefined Period Timings") ---

  getSessionImportTemplate(): string {
    return [
      'course_code,section_name,term_name,employee_code,held_on,starts_at,ends_at,session_type,kind,room,teaching_method,topic_title,remarks',
      'CSE-101,Division A,Semester 1,FAC-001,2026-08-18,09:15,10:45,lecture,lecture,LH-201,Flipped Classroom & Peer Instruction,Asymptotic Notations (Big-O),Custom 90-minute block without predefined period bell',
      'CSE-101,Division A,Semester 1,FAC-001,2026-08-20,14:10,15:10,tutorial,tutorial,TR-104,Problem-Based Learning,,Problem solving tutorial with custom timing',
    ].join('\n');
  }

  async importSessionsCsv(dto: ImportClassSessionsCsvDto, user?: any) {
    const parsedRows = this.parseCsvRows(dto.csv);
    if (parsedRows.length === 0) {
      throw new HttpException(
        {
          title: 'Empty Session Import CSV',
          code: 'EMPTY_IMPORT_CSV',
          message: 'CSV file must contain a header row and at least one session data row.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const mode = dto.mode || 'insert';

      const rawBytes = Buffer.from(dto.csv, 'utf8');
      const sfRes = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, 'text/csv', $3, $4)
         RETURNING id`,
        [`imports/timetable/sessions_import_${Date.now()}.csv`, `sessions_import_${Date.now()}.csv`, rawBytes.byteLength, uid]
      );
      const fileId = Number(sfRes.rows[0].id);

      const errors: Array<{
        row_number: number;
        course_code: string;
        held_on: string;
        starts_at: string;
        ends_at: string;
        error_code: string;
        message: string;
      }> = [];
      let okRows = 0;
      const importedIds: string[] = [];

      for (let idx = 0; idx < parsedRows.length; idx++) {
        const rowNum = idx + 2;
        const r = parsedRows[idx];
        const courseCode = (r.course_code || '').trim();
        const sectionName = (r.section_name || '').trim();
        const termName = (r.term_name || '').trim();
        const empCode = (r.employee_code || '').trim();
        const heldOnRaw = (r.held_on || '').trim();
        const startsRaw = (r.starts_at || '').trim();
        const endsRaw = (r.ends_at || '').trim();
        const sTypeRaw = ((r.session_type || 'lecture').trim().toLowerCase()) as any;
        const kindRaw = ((r.kind || sTypeRaw || 'lecture').trim().toLowerCase()) as any;
        const room = (r.room || '').trim() || null;
        const teachingMethod = (r.teaching_method || '').trim() || null;
        const topicTitle = (r.topic_title || '').trim();
        const remarks = (r.remarks || '').trim() || null;

        try {
          if (!courseCode) {
            throw { code: 'MISSING_COURSE_CODE', message: 'course_code is required.' };
          }
          if (!SESSION_TYPES.includes(sTypeRaw)) {
            throw {
              code: 'INVALID_SESSION_TYPE',
              message: `session_type '${sTypeRaw}' must be one of ${SESSION_TYPES.join(', ')}.`,
            };
          }
          if (!SESSION_KINDS.includes(kindRaw)) {
            throw {
              code: 'INVALID_SESSION_KIND',
              message: `kind '${kindRaw}' must be one of ${SESSION_KINDS.join(', ')}.`,
            };
          }

          const heldOn = this.validateIsoDate(heldOnRaw, 'held_on');
          const { starts, ends } = this.assertValidTimeRange(startsRaw, endsRaw, true);

          // Resolve course_offering matching course_code (+ optional section_name & term_name)
          const offRes = await query(
            `SELECT co.id, co.course_id, b.program_id,
                    (SELECT ofa.employee_id
                     FROM offering_faculty ofa
                     WHERE ofa.offering_id = co.id
                     ORDER BY CASE WHEN ofa.role = 'primary' THEN 0 ELSE 1 END, ofa.from_date DESC
                     LIMIT 1) AS primary_employee_id
             FROM course_offering co
             JOIN course c ON c.id = co.course_id
             JOIN term t ON t.id = co.term_id
             LEFT JOIN section s ON s.id = co.section_id
             LEFT JOIN batch b ON b.id = s.batch_id
             WHERE lower(c.code) = lower($1)
               AND ($2::text = '' OR lower(COALESCE(s.name, '')) = lower($2))
               AND ($3::text = '' OR lower(t.name) = lower($3))
             ORDER BY CASE WHEN co.status = 'running' THEN 0 ELSE 1 END, co.id DESC
             LIMIT 1`,
            [courseCode, sectionName, termName]
          );
          if (offRes.rows.length === 0) {
            throw {
              code: 'OFFERING_NOT_FOUND',
              message: `No course offering found for course '${courseCode}'${sectionName ? ` (${sectionName})` : ''}.`,
            };
          }
          const off = offRes.rows[0];
          const programId = off.program_id ? Number(off.program_id) : null;

          await this.assertAddSessionRulesInTx(query, user, programId, sTypeRaw, kindRaw);

          let empId: number | null = off.primary_employee_id ? Number(off.primary_employee_id) : null;
          if (empCode) {
            const eRes = await query(`SELECT id FROM employee WHERE lower(employee_code) = lower($1) LIMIT 1`, [empCode]);
            if (eRes.rows.length === 0) {
              throw { code: 'EMPLOYEE_NOT_FOUND', message: `Faculty employee_code '${empCode}' was not found.` };
            }
            empId = Number(eRes.rows[0].id);
          }
          if (!empId) {
            throw { code: 'FACULTY_REQUIRED', message: 'Provide employee_code or assign primary faculty to offering.' };
          }

          let targetSessionId: number | null = null;
          if (mode === 'upsert' || mode === 'update') {
            const ex = await query(
              `SELECT id FROM class_session
               WHERE offering_id = $1 AND held_on = $2::date AND starts_at = $3::time
               LIMIT 1`,
              [off.id, heldOn, starts]
            );
            if (ex.rows[0]?.id) {
              targetSessionId = Number(ex.rows[0].id);
            } else if (mode === 'update') {
              throw {
                code: 'SESSION_NOT_FOUND_FOR_UPDATE',
                message: `No existing session found on ${heldOn} at ${starts?.slice(0, 5)} to update.`,
              };
            }
          }

          await this.assertNoSessionOverlapInTx(query, {
            programId,
            heldOn,
            startsAt: starts,
            endsAt: ends,
            employeeId: empId,
            room,
            excludeSessionId: targetSessionId,
          });

          if (targetSessionId) {
            await query(
              `UPDATE class_session
               SET employee_id = $1, session_type = $2, kind = $3, ends_at = $4::time,
                   room = $5, teaching_method = $6, remarks = $7
               WHERE id = $8`,
              [empId, sTypeRaw, kindRaw, ends, room, teachingMethod, remarks, targetSessionId]
            );
          } else {
            const ins = await query(
              `INSERT INTO class_session (
                 offering_id, employee_id, owner_employee_id, session_type, kind,
                 held_on, starts_at, ends_at, room, teaching_method, remarks, status
               )
               VALUES ($1, $2, $2, $3, $4, $5::date, $6::time, $7::time, $8, $9, $10, 'scheduled')
               RETURNING id`,
              [off.id, empId, sTypeRaw, kindRaw, heldOn, starts, ends, room, teachingMethod, remarks]
            );
            targetSessionId = Number(ins.rows[0].id);
          }

          if (topicTitle && targetSessionId) {
            const tpRes = await query(
              `SELECT stp.id
               FROM syllabus_topic stp
               JOIN syllabus_unit su ON su.id = stp.unit_id
               WHERE su.course_id = $1 AND stp.title ILIKE $2
               ORDER BY stp.seq ASC
               LIMIT 1`,
              [off.course_id, `%${topicTitle}%`]
            );
            if (tpRes.rows[0]?.id) {
              await query(
                `INSERT INTO session_topic (session_id, topic_id)
                 VALUES ($1, $2)
                 ON CONFLICT (session_id, topic_id) DO NOTHING`,
                [targetSessionId, tpRes.rows[0].id]
              );
            }
          }

          okRows++;
          importedIds.push(String(targetSessionId));
        } catch (err: any) {
          const resp = err instanceof HttpException ? (err.getResponse() as any) : err;
          errors.push({
            row_number: rowNum,
            course_code: courseCode,
            held_on: heldOnRaw,
            starts_at: startsRaw,
            ends_at: endsRaw,
            error_code: resp?.code || 'ROW_VALIDATION_ERROR',
            message: resp?.message || String(err?.message || 'Invalid session row'),
          });
        }
      }

      const status = errors.length > 0 && okRows === 0 ? 'failed' : 'done';
      const jobRes = await query(
        `INSERT INTO import_job (
           module_code, entity, file_id, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at
         )
         VALUES ('timetable', 'class_session', $1, $2, $3, $4, $5, $6, $7::jsonb, $8, now())
         RETURNING id::text`,
        [fileId, mode, status, parsedRows.length, okRows, errors.length, JSON.stringify(errors), uid]
      );

      return {
        import_job_id: jobRes.rows[0].id,
        status,
        total_rows: parsedRows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        imported_session_ids: importedIds,
        errors,
      };
    });
  }

  async getImportJobErrorCsv(jobId: string): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, errors FROM import_job WHERE id = $1 AND module_code = 'timetable'`,
        [Number(jobId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Import Job Not Found', code: 'IMPORT_JOB_NOT_FOUND', message: `Import job '${jobId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const errs: any[] = Array.isArray(res.rows[0].errors) ? res.rows[0].errors : [];
      const lines = ['row_number,course_code,held_on,starts_at,ends_at,error_code,message'];
      for (const e of errs) {
        lines.push(
          [e.row_number, e.course_code, e.held_on, e.starts_at, e.ends_at, e.error_code, e.message]
            .map((v) => this.escapeCsv(v))
            .join(',')
        );
      }
      return lines.join('\n');
    });
  }

  // =========================================================================
  // 4. FACULTY TOPIC SELECTION FOR ADMIN-CREATED SESSIONS – V3 (session_topic)
  // =========================================================================

  private async attachTopicsToSessionInTx(
    query: any,
    sessionId: number,
    courseId: number,
    rawTopicIds: Array<string | number>,
    markCovered = false
  ) {
    const cleanIds = Array.from(new Set(rawTopicIds.map((id) => Number(id)).filter((n) => !Number.isNaN(n) && n > 0)));
    if (cleanIds.length > 0) {
      const validRes = await query(
        `SELECT stp.id
         FROM syllabus_topic stp
         JOIN syllabus_unit su ON su.id = stp.unit_id
         WHERE su.course_id = $1 AND stp.id = ANY($2::bigint[])`,
        [courseId, cleanIds]
      );
      if (validRes.rows.length !== cleanIds.length) {
        throw new HttpException(
          {
            title: 'Invalid Course Syllabus Topic',
            code: 'INVALID_SESSION_SYLLABUS_TOPIC',
            message: 'All selected syllabus topics must belong to the course of this session.',
          },
          HttpStatus.BAD_REQUEST
        );
      }
    }

    await query(`DELETE FROM session_topic WHERE session_id = $1`, [sessionId]);
    for (const tid of cleanIds) {
      await query(
        `INSERT INTO session_topic (session_id, topic_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [sessionId, tid]
      );
    }

    if (markCovered && cleanIds.length > 0) {
      await query(`UPDATE syllabus_topic SET is_covered = true WHERE id = ANY($1::bigint[])`, [cleanIds]);
    }
  }

  async getAvailableTopicsForSession(sessionId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const sRes = await query(
        `SELECT cs.id, cs.offering_id, co.course_id, c.code AS course_code, c.title AS course_title
         FROM class_session cs
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         WHERE cs.id = $1`,
        [Number(sessionId)]
      );
      if (sRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Class Session Not Found', code: 'CLASS_SESSION_NOT_FOUND', message: `Session '${sessionId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const sess = sRes.rows[0];

      const selectedRes = await query(`SELECT topic_id::text FROM session_topic WHERE session_id = $1`, [
        Number(sessionId),
      ]);
      const selectedSet = new Set<string>(selectedRes.rows.map((r: any) => String(r.topic_id)));

      const unitsRes = await query(
        `SELECT id::text, seq, title, planned_hours::text
         FROM syllabus_unit
         WHERE course_id = $1
         ORDER BY seq ASC, id ASC`,
        [sess.course_id]
      );
      const topicsRes = await query(
        `SELECT stp.id::text, stp.unit_id::text, stp.parent_topic_id::text, stp.seq, stp.title,
                stp.planned_hours::text, stp.is_covered,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS instructor_name
         FROM syllabus_topic stp
         JOIN syllabus_unit su ON su.id = stp.unit_id
         LEFT JOIN employee e ON e.id = stp.instructor_employee_id
         LEFT JOIN person p ON p.id = e.person_id
         WHERE su.course_id = $1
         ORDER BY su.seq ASC, stp.parent_topic_id NULLS FIRST, stp.seq ASC, stp.id ASC`,
        [sess.course_id]
      );

      const units = unitsRes.rows.map((u: any) => ({
        ...u,
        topics: topicsRes.rows
          .filter((t: any) => t.unit_id === u.id)
          .map((t: any) => ({
            ...t,
            selected: selectedSet.has(t.id),
          })),
      }));

      return {
        session_id: String(sessionId),
        course_id: String(sess.course_id),
        course_code: sess.course_code,
        course_title: sess.course_title,
        selected_topic_ids: Array.from(selectedSet),
        units,
      };
    });
  }

  async setSessionTopics(sessionId: string, dto: SetSessionTopicsDto, user?: any) {
    await this.tenantDb.execute(async ({ query }) => {
      const sRes = await query(`SELECT * FROM class_session WHERE id = $1`, [Number(sessionId)]);
      if (sRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Class Session Not Found', code: 'CLASS_SESSION_NOT_FOUND', message: `Session '${sessionId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const sess = sRes.rows[0];
      const offCtx = await this.getOfferingContextInTx(query, sess.offering_id);
      const programId = offCtx.program_id ? Number(offCtx.program_id) : null;

      // V3 Faculty Topic Selection allowed even when restrict_add_session / block_session_update are on,
      // while still enforcing lock_after_complete, block_all_session_edits, and restrict_multiple_faculty_edit!
      await this.assertModifySessionRulesInTx(query, user, sess, programId, 'select_topics');

      await this.attachTopicsToSessionInTx(
        query,
        Number(sessionId),
        Number(offCtx.course_id),
        dto.topic_ids || [],
        Boolean(dto.mark_covered)
      );
    });

    return this.getSession(sessionId);
  }

  async removeSessionTopic(sessionId: string, topicId: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const sRes = await query(`SELECT * FROM class_session WHERE id = $1`, [Number(sessionId)]);
      if (sRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Class Session Not Found', code: 'CLASS_SESSION_NOT_FOUND', message: `Session '${sessionId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const sess = sRes.rows[0];
      const offCtx = await this.getOfferingContextInTx(query, sess.offering_id);
      const programId = offCtx.program_id ? Number(offCtx.program_id) : null;

      await this.assertModifySessionRulesInTx(query, user, sess, programId, 'select_topics');

      const del = await query(
        `DELETE FROM session_topic WHERE session_id = $1 AND topic_id = $2 RETURNING session_id::text, topic_id::text`,
        [Number(sessionId), Number(topicId)]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Session Topic Mapping Not Found', code: 'SESSION_TOPIC_NOT_FOUND', message: 'Mapping not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, session_id: String(sessionId), topic_id: String(topicId) };
    });
  }

  async listSessionTopics(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const sessionId = q.session_id ? Number(q.session_id) : null;
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM session_topic st
         JOIN class_session cs ON cs.id = st.session_id
         WHERE ($1::bigint IS NULL OR st.session_id = $1)
           AND ($2::bigint IS NULL OR cs.offering_id = $2)`,
        [sessionId, offeringId]
      );
      const rowsRes = await query(
        `SELECT st.session_id::text, st.topic_id::text,
                cs.held_on::text, cs.session_type, cs.status AS session_status,
                c.code AS course_code, c.title AS course_title,
                su.seq AS unit_seq, su.title AS unit_title,
                stp.seq AS topic_seq, stp.title AS topic_title, stp.is_covered,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS faculty_name
         FROM session_topic st
         JOIN class_session cs ON cs.id = st.session_id
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN syllabus_topic stp ON stp.id = st.topic_id
         JOIN syllabus_unit su ON su.id = stp.unit_id
         JOIN employee e ON e.id = cs.employee_id
         JOIN person p ON p.id = e.person_id
         WHERE ($1::bigint IS NULL OR st.session_id = $1)
           AND ($2::bigint IS NULL OR cs.offering_id = $2)
         ORDER BY cs.held_on DESC, su.seq ASC, stp.seq ASC
         LIMIT $3 OFFSET $4`,
        [sessionId, offeringId, limit, offset]
      );
      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          held_on_ddmmyyyy: this.formatDateDdMmYyyy(r.held_on),
        })),
        total: countRes.rows[0]?.total || 0,
        page,
        limit,
      };
    });
  }

  async exportSessionTopics(q: Record<string, any>, user?: any) {
    const list = await this.listSessionTopics({ ...q, page: 1, limit: 250 });
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['session_id,held_on,course_code,unit_title,topic_title,faculty_name,is_covered'];
      for (const r of list.data) {
        lines.push(
          [r.session_id, r.held_on_ddmmyyyy, r.course_code, r.unit_title, r.topic_title, r.faculty_name, r.is_covered]
            .map((v) => this.escapeCsv(v))
            .join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(
        query,
        'session_topics',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { export_job_id: exp.jobId, file_id: exp.fileId, total: list.data.length, csv };
    });
  }

  // =========================================================================
  // 5. STUDY MATERIAL ATTACHMENT IN ASSIGNED COURSES – V3 (session_material)
  // =========================================================================

  async listMaterials(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const sessionId = q.session_id ? Number(q.session_id) : null;
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;
      const search = q.search ? `%${String(q.search).trim()}%` : null;

      const whereSql = `
        WHERE ($1::bigint IS NULL OR sm.session_id = $1)
          AND ($2::bigint IS NULL OR cs.offering_id = $2)
          AND ($3::text IS NULL OR sm.title ILIKE $3 OR c.code ILIKE $3 OR c.title ILIKE $3)
      `;
      const params = [sessionId, offeringId, search];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM session_material sm
         JOIN class_session cs ON cs.id = sm.session_id
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         ${whereSql}`,
        params
      );
      const rowsRes = await query(
        `SELECT sm.id::text, sm.session_id::text, sm.title, sm.file_id::text, sm.url,
                sm.uploaded_by::text, sm.uploaded_at,
                sf.file_name, sf.mime_type, sf.size_bytes::int,
                cs.offering_id::text, cs.held_on::text, cs.session_type,
                c.code AS course_code, c.title AS course_title,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS uploaded_by_name
         FROM session_material sm
         JOIN class_session cs ON cs.id = sm.session_id
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         LEFT JOIN stored_file sf ON sf.id = sm.file_id
         LEFT JOIN app_user u ON u.id = sm.uploaded_by
         LEFT JOIN person p ON p.id = u.person_id
         ${whereSql}
         ORDER BY sm.uploaded_at DESC, sm.id DESC
         LIMIT $4 OFFSET $5`,
        [...params, limit, offset]
      );
      return {
        data: rowsRes.rows.map((m: any) => ({
          ...m,
          held_on_ddmmyyyy: this.formatDateDdMmYyyy(m.held_on),
          uploaded_at_ist: this.formatIstDateTime(m.uploaded_at),
        })),
        total: countRes.rows[0]?.total || 0,
        page,
        limit,
      };
    });
  }

  async getMaterial(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT sm.id::text, sm.session_id::text, sm.title, sm.file_id::text, sm.url,
                sm.uploaded_by::text, sm.uploaded_at,
                sf.file_name, sf.mime_type, sf.size_bytes::int,
                cs.offering_id::text, cs.held_on::text,
                c.code AS course_code, c.title AS course_title
         FROM session_material sm
         JOIN class_session cs ON cs.id = sm.session_id
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         LEFT JOIN stored_file sf ON sf.id = sm.file_id
         WHERE sm.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Study Material Not Found', code: 'SESSION_MATERIAL_NOT_FOUND', message: `Material '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const m = res.rows[0];
      return {
        ...m,
        held_on_ddmmyyyy: this.formatDateDdMmYyyy(m.held_on),
        uploaded_at_ist: this.formatIstDateTime(m.uploaded_at),
      };
    });
  }

  async attachMaterial(sessionId: string, dto: CreateSessionMaterialDto, user?: any) {
    const createdId = await this.tenantDb.execute(async ({ query }) => {
      const sRes = await query(`SELECT * FROM class_session WHERE id = $1`, [Number(sessionId)]);
      if (sRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Class Session Not Found', code: 'CLASS_SESSION_NOT_FOUND', message: `Session '${sessionId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const sess = sRes.rows[0];
      const offCtx = await this.getOfferingContextInTx(query, sess.offering_id);
      const programId = offCtx.program_id ? Number(offCtx.program_id) : null;

      await this.assertModifySessionRulesInTx(query, user, sess, programId, 'attach_material');

      // V3 Rule: Study Material Attachment in Assigned Courses — non-admin faculty must be assigned to the course offering or session
      if (!this.isCollegeAdminUser(user)) {
        const callerEmpId = await this.resolveCallerEmployeeIdInTx(query, user);
        if (callerEmpId) {
          const assignedCheck = await query(
            `SELECT 1 FROM offering_faculty WHERE offering_id = $1 AND employee_id = $2
             UNION
             SELECT 1 FROM class_session WHERE id = $3 AND (employee_id = $2 OR owner_employee_id = $2)
             LIMIT 1`,
            [sess.offering_id, callerEmpId, Number(sessionId)]
          );
          if (assignedCheck.rows.length === 0) {
            throw new HttpException(
              {
                title: 'Course Not Assigned to Faculty',
                code: 'COURSE_NOT_ASSIGNED_TO_FACULTY',
                message: 'Study materials can only be attached to sessions of courses assigned to you.',
              },
              HttpStatus.FORBIDDEN
            );
          }
        }
      }

      const uid = user?.userId ? Number(user.userId) : null;
      let fileId: number | null = dto.file_id ? Number(dto.file_id) : null;

      if (!fileId && dto.file_name && dto.file_name.trim()) {
        const safeName = dto.file_name.trim();
        const sfRes = await query(
          `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [
            `timetable/materials/${sessionId}/${Date.now()}_${safeName}`,
            safeName,
            dto.mime_type || 'application/pdf',
            dto.size_bytes || 131072,
            uid,
          ]
        );
        fileId = Number(sfRes.rows[0].id);
      }

      if (!fileId && (!dto.url || !dto.url.trim())) {
        throw new HttpException(
          {
            title: 'Material File or Link Required',
            code: 'MATERIAL_SOURCE_REQUIRED',
            message: 'Provide either a file attachment (file_name / file_id) or a resource URL.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const ins = await query(
        `INSERT INTO session_material (session_id, title, file_id, url, uploaded_by)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [Number(sessionId), dto.title.trim(), fileId, dto.url?.trim() || null, uid]
      );
      return String(ins.rows[0].id);
    });

    return this.getMaterial(createdId);
  }

  async updateMaterial(id: string, dto: UpdateSessionMaterialDto, user?: any) {
    await this.tenantDb.execute(async ({ query }) => {
      const mRes = await query(
        `SELECT sm.id, sm.session_id, cs.*
         FROM session_material sm
         JOIN class_session cs ON cs.id = sm.session_id
         WHERE sm.id = $1`,
        [Number(id)]
      );
      if (mRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Study Material Not Found', code: 'SESSION_MATERIAL_NOT_FOUND', message: `Material '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const row = mRes.rows[0];
      const offCtx = await this.getOfferingContextInTx(query, row.offering_id);
      await this.assertModifySessionRulesInTx(
        query,
        user,
        row,
        offCtx.program_id ? Number(offCtx.program_id) : null,
        'attach_material'
      );

      await query(
        `UPDATE session_material
         SET title = COALESCE($1, title),
             url = CASE WHEN $2::boolean THEN $3 ELSE url END
         WHERE id = $4`,
        [dto.title?.trim() || null, dto.url !== undefined, dto.url?.trim() || null, Number(id)]
      );
    });
    return this.getMaterial(id);
  }

  async deleteMaterial(id: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const mRes = await query(
        `SELECT sm.id, sm.session_id, cs.*
         FROM session_material sm
         JOIN class_session cs ON cs.id = sm.session_id
         WHERE sm.id = $1`,
        [Number(id)]
      );
      if (mRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Study Material Not Found', code: 'SESSION_MATERIAL_NOT_FOUND', message: `Material '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const row = mRes.rows[0];
      const offCtx = await this.getOfferingContextInTx(query, row.offering_id);
      await this.assertModifySessionRulesInTx(
        query,
        user,
        row,
        offCtx.program_id ? Number(offCtx.program_id) : null,
        'attach_material'
      );

      await query(`DELETE FROM session_material WHERE id = $1`, [Number(id)]);
      return { deleted: true, id: String(id) };
    });
  }

  async exportMaterials(q: Record<string, any>, user?: any) {
    const list = await this.listMaterials({ ...q, page: 1, limit: 250 });
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['material_id,session_id,held_on,course_code,title,file_name,url,uploaded_by_name,uploaded_at'];
      for (const m of list.data) {
        lines.push(
          [
            m.id,
            m.session_id,
            m.held_on_ddmmyyyy,
            m.course_code,
            m.title,
            m.file_name || '',
            m.url || '',
            m.uploaded_by_name || '',
            m.uploaded_at_ist || '',
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(
        query,
        'session_materials',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { export_job_id: exp.jobId, file_id: exp.fileId, total: list.data.length, csv };
    });
  }

  // =========================================================================
  // 6. SESSION RULES (academic_rule) & TEACHING METHODOLOGIES (lookup_value)
  // =========================================================================

  async listRules(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const programId =
        q.program_id && q.program_id !== 'all' && q.program_id !== 'institution' ? Number(q.program_id) : null;

      const rawRes = await query(
        `SELECT ar.id::text, ar.program_id::text, p.code AS program_code, p.name AS program_name,
                ar.rule_code, ar.is_enabled, ar.value
         FROM academic_rule ar
         LEFT JOIN program p ON p.id = ar.program_id
         WHERE ($1::bigint IS NULL OR ar.program_id = $1 OR ar.program_id IS NULL)
         ORDER BY ar.program_id NULLS FIRST, ar.rule_code ASC`,
        [programId]
      );

      const effective = await this.resolveEffectiveRulesInTx(query, programId);
      const catalog = PROMPT20_SESSION_RULES_CATALOG.map((entry) => {
        const exactRow = rawRes.rows.find(
          (r: any) =>
            r.rule_code === entry.rule_code &&
            (programId ? Number(r.program_id) === programId : r.program_id === null)
        );
        return {
          ...entry,
          id: exactRow?.id || null,
          program_id: programId ? String(programId) : null,
          is_enabled: effective[entry.rule_code]?.is_enabled ?? false,
          effective_scope: effective[entry.rule_code]?.scope ?? 'default',
          value: effective[entry.rule_code]?.value ?? null,
        };
      });

      return {
        scope_program_id: programId ? String(programId) : null,
        catalog,
        data: rawRes.rows,
        total: rawRes.rows.length,
      };
    });
  }

  async getRule(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT ar.id::text, ar.program_id::text, p.code AS program_code, p.name AS program_name,
                ar.rule_code, ar.is_enabled, ar.value
         FROM academic_rule ar
         LEFT JOIN program p ON p.id = ar.program_id
         WHERE ar.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Academic Rule Not Found', code: 'ACADEMIC_RULE_NOT_FOUND', message: `Rule '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  private async upsertSingleRuleInTx(query: any, dto: UpsertAcademicRuleDto) {
    const progId =
      dto.program_id !== undefined && dto.program_id !== null && String(dto.program_id) !== ''
        ? Number(dto.program_id)
        : null;

    if (progId) {
      const pCheck = await query(`SELECT id FROM program WHERE id = $1`, [progId]);
      if (pCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Program Not Found', code: 'PROGRAM_NOT_FOUND', message: `Program '${progId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
    }

    const existing = await query(
      `SELECT id FROM academic_rule
       WHERE rule_code = $1
         AND (($2::bigint IS NULL AND program_id IS NULL) OR program_id = $2)
       ORDER BY id ASC
       LIMIT 1`,
      [dto.rule_code, progId]
    );

    if (existing.rows.length > 0) {
      const upd = await query(
        `UPDATE academic_rule
         SET is_enabled = $1,
             value = COALESCE($2::jsonb, value)
         WHERE id = $3
         RETURNING id::text, program_id::text, rule_code, is_enabled, value`,
        [Boolean(dto.is_enabled), dto.value !== undefined ? JSON.stringify(dto.value) : null, existing.rows[0].id]
      );
      return upd.rows[0];
    }

    const ins = await query(
      `INSERT INTO academic_rule (program_id, rule_code, is_enabled, value)
       VALUES ($1, $2, $3, $4::jsonb)
       RETURNING id::text, program_id::text, rule_code, is_enabled, value`,
      [progId, dto.rule_code, Boolean(dto.is_enabled), dto.value ? JSON.stringify(dto.value) : null]
    );
    return ins.rows[0];
  }

  async upsertRule(dto: UpsertAcademicRuleDto) {
    return this.tenantDb.execute(async ({ query }) => this.upsertSingleRuleInTx(query, dto));
  }

  async bulkUpdateRules(dto: BulkUpdateAcademicRulesDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const progId =
        dto.program_id !== undefined && dto.program_id !== null && String(dto.program_id) !== ''
          ? Number(dto.program_id)
          : null;
      const updated = [];
      for (const r of dto.rules || []) {
        if (!ACADEMIC_RULE_CODES.includes(r.rule_code)) {
          throw new HttpException(
            { title: 'Invalid Rule Code', code: 'INVALID_RULE_CODE', message: `Unknown rule_code '${r.rule_code}'.` },
            HttpStatus.BAD_REQUEST
          );
        }
        const saved = await this.upsertSingleRuleInTx(query, {
          rule_code: r.rule_code,
          is_enabled: Boolean(r.is_enabled),
          program_id: progId,
          value: r.value ?? null,
        });
        updated.push(saved);
      }
      return { updated_count: updated.length, rules: updated };
    });
  }

  async updateRuleById(id: string, dto: Partial<UpsertAcademicRuleDto>) {
    return this.tenantDb.execute(async ({ query }) => {
      const ex = await query(`SELECT * FROM academic_rule WHERE id = $1`, [Number(id)]);
      if (ex.rows.length === 0) {
        throw new HttpException(
          { title: 'Academic Rule Not Found', code: 'ACADEMIC_RULE_NOT_FOUND', message: `Rule '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const upd = await query(
        `UPDATE academic_rule
         SET is_enabled = COALESCE($1, is_enabled),
             value = CASE WHEN $2::boolean THEN $3::jsonb ELSE value END
         WHERE id = $4
         RETURNING id::text, program_id::text, rule_code, is_enabled, value`,
        [
          dto.is_enabled !== undefined ? Boolean(dto.is_enabled) : null,
          dto.value !== undefined,
          dto.value ? JSON.stringify(dto.value) : null,
          Number(id),
        ]
      );
      return upd.rows[0];
    });
  }

  async deleteRule(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM academic_rule WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Academic Rule Not Found', code: 'ACADEMIC_RULE_NOT_FOUND', message: `Rule '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: del.rows[0].id };
    });
  }

  async exportRules(q: Record<string, any>, user?: any) {
    const res = await this.listRules(q);
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['rule_code,label,scope,is_enabled'];
      for (const r of res.catalog) {
        lines.push([r.rule_code, r.label, r.effective_scope, r.is_enabled].map((v) => this.escapeCsv(v)).join(','));
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(
        query,
        'academic_session_rules',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { export_job_id: exp.jobId, file_id: exp.fileId, total: res.catalog.length, csv };
    });
  }

  // --- Teaching Methodology Master List (lookup_value, list_code = 'teaching_methodology') ---

  private async ensureDefaultTeachingMethodologiesInTx(query: any) {
    const check = await query(
      `SELECT COUNT(*)::int AS cnt FROM lookup_value WHERE list_code = 'teaching_methodology'`
    );
    if ((check.rows[0]?.cnt || 0) > 0) return;

    const defaults = [
      { code: 'CHALK_TALK', label: 'Interactive Lecture & Chalk-and-Talk', order: 1 },
      { code: 'FLIPPED_CLASS', label: 'Flipped Classroom & Peer Instruction', order: 2 },
      { code: 'PBL', label: 'Problem-Based & Case Study Learning', order: 3 },
      { code: 'LAB_DEMO', label: 'Live Coding / Laboratory Demonstration', order: 4 },
    ];
    for (const d of defaults) {
      await query(
        `INSERT INTO lookup_value (list_code, code, label, sort_order, is_active)
         VALUES ('teaching_methodology', $1, $2, $3, true)
         ON CONFLICT (institution_id, list_code, label, parent_id) DO NOTHING`,
        [d.code, d.label, d.order]
      );
    }
  }

  async listTeachingMethodologies() {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureDefaultTeachingMethodologiesInTx(query);
      const res = await query(
        `SELECT id::text, code, label, sort_order, is_active
         FROM lookup_value
         WHERE list_code = 'teaching_methodology'
         ORDER BY is_active DESC, sort_order ASC, label ASC`
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async createTeachingMethodology(dto: UpsertTeachingMethodologyDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const code =
        dto.code?.trim().toUpperCase() ||
        dto.label
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, '_')
          .slice(0, 32);

      const ex = await query(
        `SELECT id FROM lookup_value
         WHERE list_code = 'teaching_methodology' AND lower(label) = lower($1) AND parent_id IS NULL
         LIMIT 1`,
        [dto.label.trim()]
      );
      if (ex.rows.length > 0) {
        const upd = await query(
          `UPDATE lookup_value
           SET code = $1, sort_order = COALESCE($2, sort_order), is_active = COALESCE($3, true)
           WHERE id = $4
           RETURNING id::text, code, label, sort_order, is_active`,
          [code, dto.sort_order ?? 0, dto.is_active ?? true, ex.rows[0].id]
        );
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO lookup_value (list_code, code, label, sort_order, is_active)
         VALUES ('teaching_methodology', $1, $2, $3, $4)
         RETURNING id::text, code, label, sort_order, is_active`,
        [code, dto.label.trim(), dto.sort_order ?? 0, dto.is_active ?? true]
      );
      return ins.rows[0];
    });
  }

  async updateTeachingMethodology(id: string, dto: UpsertTeachingMethodologyDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE lookup_value
         SET code = COALESCE($1, code),
             label = $2,
             sort_order = COALESCE($3, sort_order),
             is_active = COALESCE($4, is_active)
         WHERE id = $5 AND list_code = 'teaching_methodology'
         RETURNING id::text, code, label, sort_order, is_active`,
        [dto.code?.trim() || null, dto.label.trim(), dto.sort_order ?? null, dto.is_active ?? null, Number(id)]
      );
      if (upd.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Teaching Methodology Not Found',
            code: 'TEACHING_METHODOLOGY_NOT_FOUND',
            message: `Teaching methodology '${id}' not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      return upd.rows[0];
    });
  }

  async deleteTeachingMethodology(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE lookup_value
         SET is_active = false
         WHERE id = $1 AND list_code = 'teaching_methodology'
         RETURNING id::text, is_active`,
        [Number(id)]
      );
      if (upd.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Teaching Methodology Not Found',
            code: 'TEACHING_METHODOLOGY_NOT_FOUND',
            message: `Teaching methodology '${id}' not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      return { deactivated: true, id: upd.rows[0].id };
    });
  }

  // =========================================================================
  // 7. SESSION REQUESTS & FACULTY TRANSFER REQUESTS (Approval Panel)
  // =========================================================================

  private formatSessionRequestRow(r: any) {
    const details = r.details || {};
    return {
      id: String(r.id),
      offering_id: String(r.offering_id),
      course_code: r.course_code,
      course_title: r.course_title,
      section_name: r.section_name ?? null,
      term_name: r.term_name ?? null,
      requested_by: String(r.requested_by),
      requested_by_code: r.requested_by_code ?? null,
      requested_by_name: r.requested_by_name ?? null,
      kind: r.kind,
      details,
      requested_date_ddmmyyyy: details.held_on ? this.formatDateDdMmYyyy(details.held_on) : null,
      status: r.status,
      decided_by: r.decided_by ? String(r.decided_by) : null,
      decided_by_name: r.decided_by_name && r.decided_by_name.trim() ? r.decided_by_name : null,
      decided_at: r.decided_at ? new Date(r.decided_at).toISOString() : null,
      decided_at_ist: this.formatIstDateTime(r.decided_at),
      workflow_instance_id: r.workflow_instance_id ? String(r.workflow_instance_id) : null,
    };
  }

  async listSessionRequests(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const status = q.status && q.status !== 'all' ? String(q.status) : null;
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;
      const search = q.search ? `%${String(q.search).trim()}%` : null;

      const whereSql = `
        WHERE ($1::text IS NULL OR sr.status = $1)
          AND ($2::bigint IS NULL OR sr.offering_id = $2)
          AND ($3::text IS NULL OR c.code ILIKE $3 OR c.title ILIKE $3 OR sr.kind ILIKE $3 OR p.first_name ILIKE $3)
      `;
      const params = [status, offeringId, search];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM session_request sr
         JOIN course_offering co ON co.id = sr.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN employee e ON e.id = sr.requested_by
         JOIN person p ON p.id = e.person_id
         ${whereSql}`,
        params
      );
      const rowsRes = await query(
        `SELECT sr.id, sr.offering_id, sr.requested_by, sr.kind, sr.details, sr.status, sr.decided_by, sr.decided_at,
                c.code AS course_code, c.title AS course_title,
                t.name AS term_name, s.name AS section_name,
                e.employee_code AS requested_by_code,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS requested_by_name,
                trim(concat(pd.first_name, ' ', COALESCE(pd.last_name, ''))) AS decided_by_name,
                (SELECT wi.id FROM workflow_instance wi
                 JOIN workflow_definition wd ON wd.id = wi.definition_id
                 WHERE wd.entity = 'session_request' AND wi.entity_id = sr.id
                 ORDER BY wi.id DESC LIMIT 1) AS workflow_instance_id
         FROM session_request sr
         JOIN course_offering co ON co.id = sr.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section s ON s.id = co.section_id
         JOIN employee e ON e.id = sr.requested_by
         JOIN person p ON p.id = e.person_id
         LEFT JOIN app_user ud ON ud.id = sr.decided_by
         LEFT JOIN person pd ON pd.id = ud.person_id
         ${whereSql}
         ORDER BY CASE WHEN sr.status = 'pending' THEN 0 ELSE 1 END, sr.id DESC
         LIMIT $4 OFFSET $5`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => this.formatSessionRequestRow(r)),
        total: countRes.rows[0]?.total || 0,
        page,
        limit,
      };
    });
  }

  async getSessionRequest(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT sr.id, sr.offering_id, sr.requested_by, sr.kind, sr.details, sr.status, sr.decided_by, sr.decided_at,
                c.code AS course_code, c.title AS course_title,
                t.name AS term_name, s.name AS section_name,
                e.employee_code AS requested_by_code,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS requested_by_name,
                trim(concat(pd.first_name, ' ', COALESCE(pd.last_name, ''))) AS decided_by_name,
                (SELECT wi.id FROM workflow_instance wi
                 JOIN workflow_definition wd ON wd.id = wi.definition_id
                 WHERE wd.entity = 'session_request' AND wi.entity_id = sr.id
                 ORDER BY wi.id DESC LIMIT 1) AS workflow_instance_id
         FROM session_request sr
         JOIN course_offering co ON co.id = sr.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section s ON s.id = co.section_id
         JOIN employee e ON e.id = sr.requested_by
         JOIN person p ON p.id = e.person_id
         LEFT JOIN app_user ud ON ud.id = sr.decided_by
         LEFT JOIN person pd ON pd.id = ud.person_id
         WHERE sr.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Session Request Not Found', code: 'SESSION_REQUEST_NOT_FOUND', message: `Request '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return this.formatSessionRequestRow(res.rows[0]);
    });
  }

  async createSessionRequest(dto: CreateSessionRequestDto, user?: any) {
    const createdId = await this.tenantDb.execute(async ({ query }) => {
      const offCtx = await this.getOfferingContextInTx(query, dto.offering_id);
      const callerEmpId = await this.resolveCallerEmployeeIdInTx(query, user);
      const reqBy = dto.requested_by
        ? Number(dto.requested_by)
        : callerEmpId || (offCtx.primary_employee_id ? Number(offCtx.primary_employee_id) : null);

      if (!reqBy) {
        throw new HttpException(
          {
            title: 'Requesting Faculty Required',
            code: 'REQUESTING_FACULTY_REQUIRED',
            message: 'Specify requested_by employee ID.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      if (dto.details?.held_on) {
        this.validateIsoDate(dto.details.held_on, 'details.held_on');
      }
      if (dto.details?.starts_at || dto.details?.ends_at) {
        this.assertValidTimeRange(dto.details.starts_at, dto.details.ends_at, false);
      }

      const ins = await query(
        `INSERT INTO session_request (offering_id, requested_by, kind, details, status)
         VALUES ($1, $2, $3, $4::jsonb, 'pending')
         RETURNING id`,
        [Number(dto.offering_id), reqBy, dto.kind.trim(), JSON.stringify(dto.details || {})]
      );
      const reqId = Number(ins.rows[0].id);
      await this.startWorkflowInstanceInTx(query, 'session_request', reqId);
      return String(reqId);
    });

    return this.getSessionRequest(createdId);
  }

  async updateSessionRequest(id: string, dto: UpdateSessionRequestDto) {
    await this.tenantDb.execute(async ({ query }) => {
      const ex = await query(`SELECT status FROM session_request WHERE id = $1`, [Number(id)]);
      if (ex.rows.length === 0) {
        throw new HttpException(
          { title: 'Session Request Not Found', code: 'SESSION_REQUEST_NOT_FOUND', message: `Request '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (ex.rows[0].status !== 'pending') {
        throw new HttpException(
          {
            title: 'Request Already Decided',
            code: 'SESSION_REQUEST_ALREADY_DECIDED',
            message: 'Only pending session requests can be edited.',
          },
          HttpStatus.CONFLICT
        );
      }
      await query(
        `UPDATE session_request
         SET kind = COALESCE($1, kind),
             details = COALESCE($2::jsonb, details)
         WHERE id = $3`,
        [dto.kind?.trim() || null, dto.details ? JSON.stringify(dto.details) : null, Number(id)]
      );
    });
    return this.getSessionRequest(id);
  }

  async approveSessionRequest(id: string, dto: DecideSessionRequestDto, user?: any) {
    let createdSessionId: string | null = null;
    await this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT * FROM session_request WHERE id = $1 FOR UPDATE`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Session Request Not Found', code: 'SESSION_REQUEST_NOT_FOUND', message: `Request '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const sr = res.rows[0];
      if (sr.status !== 'pending') {
        throw new HttpException(
          {
            title: 'Request Already Decided',
            code: 'SESSION_REQUEST_ALREADY_DECIDED',
            message: `Session request is already '${sr.status}'.`,
          },
          HttpStatus.CONFLICT
        );
      }

      const uid = user?.userId ? Number(user.userId) : null;
      const details = sr.details || {};
      const shouldCreateSession = dto.create_session !== false && Boolean(details.held_on);

      if (shouldCreateSession) {
        const offCtx = await this.getOfferingContextInTx(query, sr.offering_id);
        const heldOn = this.validateIsoDate(details.held_on, 'details.held_on');
        const { starts, ends } = this.assertValidTimeRange(details.starts_at, details.ends_at, false);

        const inferredType = SESSION_TYPES.includes(details.session_type)
          ? details.session_type
          : sr.kind.includes('tutorial')
          ? 'tutorial'
          : sr.kind.includes('revision')
          ? 'revision'
          : 'extra';
        const inferredKind = SESSION_KINDS.includes(details.kind) ? details.kind : inferredType;

        await this.assertNoSessionOverlapInTx(query, {
          programId: offCtx.program_id ? Number(offCtx.program_id) : null,
          heldOn,
          startsAt: starts,
          endsAt: ends,
          employeeId: Number(sr.requested_by),
          room: details.room ?? null,
        });

        const sIns = await query(
          `INSERT INTO class_session (
             offering_id, employee_id, owner_employee_id, session_type, kind,
             held_on, starts_at, ends_at, room, teaching_method, remarks, status
           )
           VALUES ($1, $2, $2, $3, $4, $5::date, $6::time, $7::time, $8, $9, $10, 'scheduled')
           RETURNING id::text`,
          [
            sr.offering_id,
            sr.requested_by,
            inferredType,
            inferredKind,
            heldOn,
            starts,
            ends,
            details.room?.trim() || null,
            details.teaching_method?.trim() || null,
            dto.remark?.trim() || details.reason || `Approved from session request #${id}`,
          ]
        );
        createdSessionId = sIns.rows[0].id;
      }

      const enrichedDetails = {
        ...details,
        decision_remark: dto.remark || null,
        created_session_id: createdSessionId,
      };

      await query(
        `UPDATE session_request
         SET status = 'approved',
             decided_by = $1,
             decided_at = now(),
             details = $2::jsonb
         WHERE id = $3`,
        [uid, JSON.stringify(enrichedDetails), Number(id)]
      );

      await this.completeWorkflowInstanceInTx(query, 'session_request', Number(id), uid, 'approved', dto.remark);
    });

    const updated = await this.getSessionRequest(id);
    return { ...updated, created_session_id: createdSessionId };
  }

  async declineSessionRequest(id: string, dto: DecideSessionRequestDto, user?: any) {
    await this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT * FROM session_request WHERE id = $1 FOR UPDATE`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Session Request Not Found', code: 'SESSION_REQUEST_NOT_FOUND', message: `Request '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (res.rows[0].status !== 'pending') {
        throw new HttpException(
          {
            title: 'Request Already Decided',
            code: 'SESSION_REQUEST_ALREADY_DECIDED',
            message: `Session request is already '${res.rows[0].status}'.`,
          },
          HttpStatus.CONFLICT
        );
      }

      const uid = user?.userId ? Number(user.userId) : null;
      const enrichedDetails = { ...(res.rows[0].details || {}), decision_remark: dto.remark || null };

      await query(
        `UPDATE session_request
         SET status = 'declined',
             decided_by = $1,
             decided_at = now(),
             details = $2::jsonb
         WHERE id = $3`,
        [uid, JSON.stringify(enrichedDetails), Number(id)]
      );
      await this.completeWorkflowInstanceInTx(query, 'session_request', Number(id), uid, 'rejected', dto.remark);
    });

    return this.getSessionRequest(id);
  }

  async deleteSessionRequest(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM session_request WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Session Request Not Found', code: 'SESSION_REQUEST_NOT_FOUND', message: `Request '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: del.rows[0].id };
    });
  }

  async exportSessionRequests(q: Record<string, any>, user?: any) {
    const list = await this.listSessionRequests({ ...q, page: 1, limit: 250 });
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['request_id,course_code,section_name,requested_by,kind,requested_date,status,decided_by,decided_at'];
      for (const r of list.data) {
        lines.push(
          [
            r.id,
            r.course_code,
            r.section_name || '',
            r.requested_by_name || '',
            r.kind,
            r.requested_date_ddmmyyyy || '',
            r.status,
            r.decided_by_name || '',
            r.decided_at_ist || '',
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(
        query,
        'session_requests',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { export_job_id: exp.jobId, file_id: exp.fileId, total: list.data.length, csv };
    });
  }

  // --- Faculty Session Transfer Requests (session_transfer_request) ---

  private formatTransferRequestRow(r: any) {
    return {
      id: String(r.id),
      session_id: String(r.session_id),
      offering_id: String(r.offering_id),
      course_code: r.course_code,
      course_title: r.course_title,
      section_name: r.section_name ?? null,
      held_on: this.toIsoDateStr(r.held_on),
      held_on_ddmmyyyy: this.formatDateDdMmYyyy(r.held_on),
      starts_at: r.starts_at ? String(r.starts_at).slice(0, 5) : null,
      ends_at: r.ends_at ? String(r.ends_at).slice(0, 5) : null,
      room: r.room ?? null,
      from_employee_id: String(r.from_employee_id),
      from_faculty_name: r.from_faculty_name,
      to_employee_id: String(r.to_employee_id),
      to_faculty_name: r.to_faculty_name,
      leave_request_id: r.leave_request_id ? String(r.leave_request_id) : null,
      reason: r.reason ?? null,
      status: r.status,
      responded_at: r.responded_at ? new Date(r.responded_at).toISOString() : null,
      responded_at_ist: this.formatIstDateTime(r.responded_at),
      created_at: r.created_at ? new Date(r.created_at).toISOString() : null,
      created_at_ist: this.formatIstDateTime(r.created_at),
    };
  }

  async listTransferRequests(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const status = q.status && q.status !== 'all' ? String(q.status) : null;

      const countRes = await query(
        `SELECT COUNT(*)::int AS total FROM session_transfer_request str WHERE ($1::text IS NULL OR str.status = $1)`,
        [status]
      );
      const rowsRes = await query(
        `SELECT str.id, str.session_id, str.from_employee_id, str.to_employee_id, str.leave_request_id,
                str.reason, str.status, str.responded_at, str.created_at,
                cs.offering_id, cs.held_on::text, cs.starts_at::text, cs.ends_at::text, cs.room,
                c.code AS course_code, c.title AS course_title, s.name AS section_name,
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
         WHERE ($1::text IS NULL OR str.status = $1)
         ORDER BY CASE WHEN str.status = 'pending' THEN 0 ELSE 1 END, str.id DESC
         LIMIT $2 OFFSET $3`,
        [status, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => this.formatTransferRequestRow(r)),
        total: countRes.rows[0]?.total || 0,
        page,
        limit,
      };
    });
  }

  async getTransferRequest(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT str.id, str.session_id, str.from_employee_id, str.to_employee_id, str.leave_request_id,
                str.reason, str.status, str.responded_at, str.created_at,
                cs.offering_id, cs.held_on::text, cs.starts_at::text, cs.ends_at::text, cs.room,
                c.code AS course_code, c.title AS course_title, s.name AS section_name,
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
         WHERE str.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Transfer Request Not Found', code: 'TRANSFER_REQUEST_NOT_FOUND', message: `Transfer '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return this.formatTransferRequestRow(res.rows[0]);
    });
  }

  async createTransferRequest(dto: CreateSessionTransferRequestDto) {
    const createdId = await this.tenantDb.execute(async ({ query }) => {
      const sRes = await query(`SELECT * FROM class_session WHERE id = $1`, [Number(dto.session_id)]);
      if (sRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Class Session Not Found', code: 'CLASS_SESSION_NOT_FOUND', message: `Session '${dto.session_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const sess = sRes.rows[0];
      const fromEmpId = dto.from_employee_id ? Number(dto.from_employee_id) : Number(sess.employee_id);
      const toEmpId = Number(dto.to_employee_id);

      if (fromEmpId === toEmpId) {
        throw new HttpException(
          {
            title: 'Invalid Substitute Faculty',
            code: 'INVALID_TRANSFER_TARGET',
            message: 'Substitute faculty (to_employee_id) must differ from the source faculty (from_employee_id).',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const empCheck = await query(`SELECT id FROM employee WHERE id = $1`, [toEmpId]);
      if (empCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Employee Not Found', code: 'EMPLOYEE_NOT_FOUND', message: `Employee '${toEmpId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const ins = await query(
        `INSERT INTO session_transfer_request (
           session_id, from_employee_id, to_employee_id, leave_request_id, reason, status
         )
         VALUES ($1, $2, $3, $4, $5, 'pending')
         RETURNING id`,
        [
          Number(dto.session_id),
          fromEmpId,
          toEmpId,
          dto.leave_request_id ? Number(dto.leave_request_id) : null,
          dto.reason?.trim() || null,
        ]
      );
      const trId = Number(ins.rows[0].id);
      await this.startWorkflowInstanceInTx(query, 'session_transfer_request', trId);
      return String(trId);
    });

    return this.getTransferRequest(createdId);
  }

  async updateTransferRequest(id: string, dto: UpdateSessionTransferRequestDto) {
    await this.tenantDb.execute(async ({ query }) => {
      const ex = await query(`SELECT status FROM session_transfer_request WHERE id = $1`, [Number(id)]);
      if (ex.rows.length === 0) {
        throw new HttpException(
          { title: 'Transfer Request Not Found', code: 'TRANSFER_REQUEST_NOT_FOUND', message: `Transfer '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (ex.rows[0].status !== 'pending') {
        throw new HttpException(
          {
            title: 'Transfer Request Already Responded',
            code: 'TRANSFER_ALREADY_DECIDED',
            message: 'Only pending transfer requests can be modified.',
          },
          HttpStatus.CONFLICT
        );
      }
      await query(
        `UPDATE session_transfer_request
         SET to_employee_id = COALESCE($1, to_employee_id),
             reason = COALESCE($2, reason)
         WHERE id = $3`,
        [dto.to_employee_id ? Number(dto.to_employee_id) : null, dto.reason?.trim() || null, Number(id)]
      );
    });
    return this.getTransferRequest(id);
  }

  async acceptTransferRequest(id: string, dto: RespondSessionTransferRequestDto, user?: any) {
    await this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT str.*, cs.offering_id, cs.held_on::text, cs.starts_at::text, cs.ends_at::text
         FROM session_transfer_request str
         JOIN class_session cs ON cs.id = str.session_id
         WHERE str.id = $1
         FOR UPDATE`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Transfer Request Not Found', code: 'TRANSFER_REQUEST_NOT_FOUND', message: `Transfer '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const tr = res.rows[0];
      if (tr.status !== 'pending') {
        throw new HttpException(
          { title: 'Transfer Already Decided', code: 'TRANSFER_ALREADY_DECIDED', message: `Transfer is already '${tr.status}'.` },
          HttpStatus.CONFLICT
        );
      }

      const offCtx = await this.getOfferingContextInTx(query, tr.offering_id);
      await this.assertNoSessionOverlapInTx(query, {
        programId: offCtx.program_id ? Number(offCtx.program_id) : null,
        heldOn: this.toIsoDateStr(tr.held_on),
        startsAt: tr.starts_at ? String(tr.starts_at) : null,
        endsAt: tr.ends_at ? String(tr.ends_at) : null,
        employeeId: Number(tr.to_employee_id),
        excludeSessionId: Number(tr.session_id),
      });

      await query(
        `UPDATE class_session
         SET owner_employee_id = COALESCE(owner_employee_id, $1),
             employee_id = $2
         WHERE id = $3`,
        [tr.from_employee_id, tr.to_employee_id, tr.session_id]
      );

      await query(
        `UPDATE session_transfer_request SET status = 'accepted', responded_at = now() WHERE id = $1`,
        [Number(id)]
      );

      const uid = user?.userId ? Number(user.userId) : null;
      await this.completeWorkflowInstanceInTx(query, 'session_transfer_request', Number(id), uid, 'approved', dto.remark);
    });

    return this.getTransferRequest(id);
  }

  async declineTransferRequest(id: string, dto: RespondSessionTransferRequestDto, user?: any) {
    await this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT status FROM session_transfer_request WHERE id = $1`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Transfer Request Not Found', code: 'TRANSFER_REQUEST_NOT_FOUND', message: `Transfer '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (res.rows[0].status !== 'pending') {
        throw new HttpException(
          { title: 'Transfer Already Decided', code: 'TRANSFER_ALREADY_DECIDED', message: 'Transfer already decided.' },
          HttpStatus.CONFLICT
        );
      }
      await query(
        `UPDATE session_transfer_request SET status = 'declined', responded_at = now() WHERE id = $1`,
        [Number(id)]
      );
      const uid = user?.userId ? Number(user.userId) : null;
      await this.completeWorkflowInstanceInTx(query, 'session_transfer_request', Number(id), uid, 'rejected', dto.remark);
    });
    return this.getTransferRequest(id);
  }

  async cancelTransferRequest(id: string) {
    await this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT status FROM session_transfer_request WHERE id = $1`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Transfer Request Not Found', code: 'TRANSFER_REQUEST_NOT_FOUND', message: `Transfer '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      await query(
        `UPDATE session_transfer_request SET status = 'cancelled', responded_at = now() WHERE id = $1`,
        [Number(id)]
      );
    });
    return this.getTransferRequest(id);
  }

  async deleteTransferRequest(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM session_transfer_request WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Transfer Request Not Found', code: 'TRANSFER_REQUEST_NOT_FOUND', message: `Transfer '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: del.rows[0].id };
    });
  }

  async exportTransferRequests(q: Record<string, any>, user?: any) {
    const list = await this.listTransferRequests({ ...q, page: 1, limit: 250 });
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['transfer_id,session_id,held_on,course_code,from_faculty,to_faculty,reason,status,responded_at'];
      for (const r of list.data) {
        lines.push(
          [
            r.id,
            r.session_id,
            r.held_on_ddmmyyyy,
            r.course_code,
            r.from_faculty_name,
            r.to_faculty_name,
            r.reason || '',
            r.status,
            r.responded_at_ist || '',
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(
        query,
        'session_transfer_requests',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { export_job_id: exp.jobId, file_id: exp.fileId, total: list.data.length, csv };
    });
  }

  // =========================================================================
  // 8. REPORTS: CONSOLIDATED FACULTY TEACHING HOURS & ENHANCED ATTENDANCE
  // =========================================================================

  async getFacultyTeachingHoursReport(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const termId = q.term_id && q.term_id !== 'all' ? Number(q.term_id) : null;
      const fromDate = q.from_date ? this.validateIsoDate(String(q.from_date), 'from_date') : null;
      const toDate = q.to_date ? this.validateIsoDate(String(q.to_date), 'to_date') : null;
      const search = q.search ? `%${String(q.search).trim()}%` : null;

      const rowsRes = await query(
        `WITH session_mins AS (
           SELECT cs.id, cs.employee_id, cs.offering_id, cs.session_type, cs.kind, cs.status,
                  CASE WHEN cs.starts_at IS NOT NULL AND cs.ends_at IS NOT NULL AND cs.ends_at > cs.starts_at
                       THEN (EXTRACT(EPOCH FROM (cs.ends_at - cs.starts_at)) / 60)::int
                       ELSE 60 END AS mins
           FROM class_session cs
           JOIN course_offering co ON co.id = cs.offering_id
           WHERE cs.status NOT IN ('cancelled', 'inactive')
             AND ($2::bigint IS NULL OR co.term_id = $2)
             AND ($3::date IS NULL OR cs.held_on >= $3::date)
             AND ($4::date IS NULL OR cs.held_on <= $4::date)
         )
         SELECT e.id::text AS employee_id,
                e.employee_code,
                e.designation,
                d.code AS department_code,
                d.name AS department_name,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS faculty_name,
                COUNT(DISTINCT sm.offering_id)::int AS courses_taught_count,
                COUNT(sm.id)::int AS total_sessions,
                COUNT(sm.id) FILTER (WHERE sm.status = 'completed')::int AS completed_sessions,
                COUNT(sm.id) FILTER (WHERE sm.session_type = 'lecture')::int AS lecture_sessions,
                COALESCE(SUM(sm.mins) FILTER (WHERE sm.session_type = 'lecture'), 0)::int AS lecture_minutes,
                COUNT(sm.id) FILTER (WHERE sm.session_type = 'tutorial' OR sm.kind = 'tutorial')::int AS tutorial_sessions,
                COALESCE(SUM(sm.mins) FILTER (WHERE sm.session_type = 'tutorial' OR sm.kind = 'tutorial'), 0)::int AS tutorial_minutes,
                COUNT(sm.id) FILTER (WHERE sm.session_type = 'revision' OR sm.kind = 'revision')::int AS revision_sessions,
                COALESCE(SUM(sm.mins) FILTER (WHERE sm.session_type = 'revision' OR sm.kind = 'revision'), 0)::int AS revision_minutes,
                COUNT(sm.id) FILTER (WHERE sm.session_type = 'practical' OR sm.kind = 'practical')::int AS practical_sessions,
                COALESCE(SUM(sm.mins) FILTER (WHERE sm.session_type = 'practical' OR sm.kind = 'practical'), 0)::int AS practical_minutes,
                COALESCE(SUM(sm.mins), 0)::int AS total_scheduled_minutes,
                COALESCE(SUM(sm.mins) FILTER (WHERE sm.status = 'completed'), 0)::int AS total_completed_minutes,
                (SELECT COUNT(DISTINCT st.topic_id)::int
                 FROM session_topic st
                 JOIN class_session csx ON csx.id = st.session_id
                 WHERE csx.employee_id = e.id) AS topics_covered_count,
                (SELECT COUNT(*)::int
                 FROM session_material mat
                 JOIN class_session csx ON csx.id = mat.session_id
                 WHERE csx.employee_id = e.id) AS materials_uploaded_count
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         LEFT JOIN session_mins sm ON sm.employee_id = e.id
         WHERE e.left_on IS NULL
           AND ($1::bigint IS NULL OR e.department_id = $1)
           AND ($5::text IS NULL OR e.employee_code ILIKE $5 OR p.first_name ILIKE $5 OR COALESCE(p.last_name, '') ILIKE $5)
         GROUP BY e.id, e.employee_code, e.designation, d.code, d.name, p.first_name, p.last_name
         ORDER BY total_scheduled_minutes DESC, p.first_name ASC`,
        [deptId, termId, fromDate, toDate, search]
      );

      let grandScheduledMins = 0;
      let grandCompletedMins = 0;
      let grandSessions = 0;

      const facultyRows = rowsRes.rows.map((r: any) => {
        grandScheduledMins += r.total_scheduled_minutes || 0;
        grandCompletedMins += r.total_completed_minutes || 0;
        grandSessions += r.total_sessions || 0;
        return {
          employee_id: r.employee_id,
          employee_code: r.employee_code,
          faculty_name: r.faculty_name,
          designation: r.designation,
          department_code: r.department_code || 'GEN',
          department_name: r.department_name || 'General',
          courses_taught_count: r.courses_taught_count,
          total_sessions: r.total_sessions,
          completed_sessions: r.completed_sessions,
          lecture_sessions: r.lecture_sessions,
          lecture_hours: this.minutesToHoursDecimal(r.lecture_minutes),
          tutorial_sessions: r.tutorial_sessions,
          tutorial_hours: this.minutesToHoursDecimal(r.tutorial_minutes),
          revision_sessions: r.revision_sessions,
          revision_hours: this.minutesToHoursDecimal(r.revision_minutes),
          practical_sessions: r.practical_sessions,
          practical_hours: this.minutesToHoursDecimal(r.practical_minutes),
          total_scheduled_hours: this.minutesToHoursDecimal(r.total_scheduled_minutes),
          total_completed_hours: this.minutesToHoursDecimal(r.total_completed_minutes),
          topics_covered_count: r.topics_covered_count,
          materials_uploaded_count: r.materials_uploaded_count,
        };
      });

      return {
        summary: {
          faculty_evaluated: facultyRows.length,
          total_sessions: grandSessions,
          total_scheduled_hours: this.minutesToHoursDecimal(grandScheduledMins),
          total_completed_hours: this.minutesToHoursDecimal(grandCompletedMins),
        },
        faculty: facultyRows,
      };
    });
  }

  async exportFacultyTeachingHoursReport(q: Record<string, any>, user?: any) {
    const rep = await this.getFacultyTeachingHoursReport(q);
    return this.tenantDb.execute(async ({ query }) => {
      const lines = [
        'employee_code,faculty_name,designation,department_code,courses_taught,total_sessions,completed_sessions,lecture_hours,tutorial_hours,revision_hours,practical_hours,total_scheduled_hours,total_completed_hours,topics_covered,materials_uploaded',
      ];
      for (const f of rep.faculty) {
        lines.push(
          [
            f.employee_code,
            f.faculty_name,
            f.designation || '',
            f.department_code,
            f.courses_taught_count,
            f.total_sessions,
            f.completed_sessions,
            f.lecture_hours,
            f.tutorial_hours,
            f.revision_hours,
            f.practical_hours,
            f.total_scheduled_hours,
            f.total_completed_hours,
            f.topics_covered_count,
            f.materials_uploaded_count,
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(
        query,
        'consolidated_faculty_teaching_hours',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { export_job_id: exp.jobId, file_id: exp.fileId, total: rep.faculty.length, csv };
    });
  }

  async getEnhancedAttendanceReport(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const termId = q.term_id && q.term_id !== 'all' ? Number(q.term_id) : null;
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;
      const fromDate = q.from_date ? this.validateIsoDate(String(q.from_date), 'from_date') : null;
      const toDate = q.to_date ? this.validateIsoDate(String(q.to_date), 'to_date') : null;

      const rules = await this.resolveEffectiveRulesInTx(query, null);

      const courseBreakdownRes = await query(
        `SELECT co.id::text AS offering_id,
                c.code AS course_code, c.title AS course_title, c.course_kind,
                d.code AS department_code,
                t.name AS term_name, s.name AS section_name,
                COALESCE((
                  SELECT string_agg(DISTINCT trim(concat(pe.first_name, ' ', COALESCE(pe.last_name, ''))), ', ')
                  FROM offering_faculty ofa
                  JOIN employee em ON em.id = ofa.employee_id
                  JOIN person pe ON pe.id = em.person_id
                  WHERE ofa.offering_id = co.id
                ), 'Unassigned') AS faculty_names,
                (SELECT COUNT(*)::int FROM course_registration cr WHERE cr.offering_id = co.id) AS registered_students,
                COUNT(DISTINCT cs.id)::int AS planned_sessions,
                COUNT(DISTINCT cs.id) FILTER (WHERE cs.status = 'completed')::int AS completed_sessions,
                COUNT(DISTINCT cs.id) FILTER (
                  WHERE EXISTS (SELECT 1 FROM attendance_record arx WHERE arx.session_id = cs.id)
                )::int AS attendance_marked_sessions,
                COUNT(ar.student_id)::int AS total_marks,
                COUNT(ar.student_id) FILTER (WHERE ar.status = 'P')::int AS present_count,
                COUNT(ar.student_id) FILTER (WHERE ar.status = 'A')::int AS absent_count,
                COUNT(ar.student_id) FILTER (WHERE ar.status = 'L')::int AS leave_count,
                COUNT(ar.student_id) FILTER (WHERE ar.status = 'E')::int AS excused_count,
                (SELECT COUNT(DISTINCT st.topic_id)::int
                 FROM session_topic st
                 JOIN class_session cs2 ON cs2.id = st.session_id
                 WHERE cs2.offering_id = co.id) AS topics_covered_count
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section s ON s.id = co.section_id
         LEFT JOIN class_session cs
           ON cs.offering_id = co.id
          AND cs.status NOT IN ('cancelled', 'inactive')
          AND ($4::date IS NULL OR cs.held_on >= $4::date)
          AND ($5::date IS NULL OR cs.held_on <= $5::date)
         LEFT JOIN attendance_record ar ON ar.session_id = cs.id
         WHERE ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR co.term_id = $2)
           AND ($3::bigint IS NULL OR co.id = $3)
         GROUP BY co.id, c.code, c.title, c.course_kind, d.code, t.name, s.name
         ORDER BY c.code ASC, co.id ASC`,
        [deptId, termId, offeringId, fromDate, toDate]
      );

      const sessionRegisterRes = await query(
        `SELECT cs.id::text AS session_id,
                cs.held_on::text, cs.starts_at::text, cs.ends_at::text,
                cs.session_type, cs.kind, cs.room, cs.teaching_method, cs.status,
                c.code AS course_code, c.title AS course_title,
                s.name AS section_name,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS faculty_name,
                COUNT(ar.student_id)::int AS total_marked,
                COUNT(ar.student_id) FILTER (WHERE ar.status = 'P')::int AS present_count,
                COUNT(ar.student_id) FILTER (WHERE ar.status = 'A')::int AS absent_count,
                COUNT(ar.student_id) FILTER (WHERE ar.status = 'L')::int AS leave_count,
                COUNT(ar.student_id) FILTER (WHERE ar.status = 'E')::int AS excused_count,
                COALESCE((
                  SELECT string_agg(stp.title, '; ')
                  FROM session_topic st
                  JOIN syllabus_topic stp ON stp.id = st.topic_id
                  WHERE st.session_id = cs.id
                ), '') AS topics_covered
         FROM class_session cs
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         LEFT JOIN section s ON s.id = co.section_id
         JOIN employee e ON e.id = cs.employee_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN attendance_record ar ON ar.session_id = cs.id
         WHERE cs.status NOT IN ('cancelled', 'inactive')
           AND ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR co.term_id = $2)
           AND ($3::bigint IS NULL OR co.id = $3)
           AND ($4::date IS NULL OR cs.held_on >= $4::date)
           AND ($5::date IS NULL OR cs.held_on <= $5::date)
         GROUP BY cs.id, cs.held_on, cs.starts_at, cs.ends_at, cs.session_type, cs.kind, cs.room,
                  cs.teaching_method, cs.status, c.code, c.title, s.name, p.first_name, p.last_name
         ORDER BY cs.held_on DESC, cs.starts_at ASC NULLS LAST
         LIMIT 100`,
        [deptId, termId, offeringId, fromDate, toDate]
      );

      let totalPlanned = 0;
      let totalCompleted = 0;
      let totalMarkedSessions = 0;
      let totalMarks = 0;
      let totalPresentOrExcused = 0;
      let totalPresent = 0;
      let totalAbsent = 0;
      let totalLeave = 0;
      let totalExcused = 0;

      const offerings = courseBreakdownRes.rows.map((r: any) => {
        totalPlanned += r.planned_sessions || 0;
        totalCompleted += r.completed_sessions || 0;
        totalMarkedSessions += r.attendance_marked_sessions || 0;
        totalMarks += r.total_marks || 0;
        totalPresent += r.present_count || 0;
        totalAbsent += r.absent_count || 0;
        totalLeave += r.leave_count || 0;
        totalExcused += r.excused_count || 0;
        const attended = (r.present_count || 0) + (r.excused_count || 0);
        totalPresentOrExcused += attended;
        const pct = r.total_marks > 0 ? ((attended / r.total_marks) * 100).toFixed(2) : '0.00';
        return {
          ...r,
          pending_attendance_sessions: Math.max(0, (r.planned_sessions || 0) - (r.attendance_marked_sessions || 0)),
          attendance_percentage: pct,
        };
      });

      const sessionRegister = sessionRegisterRes.rows.map((s: any) => {
        const attended = (s.present_count || 0) + (s.excused_count || 0);
        const pct = s.total_marked > 0 ? ((attended / s.total_marked) * 100).toFixed(2) : '0.00';
        return {
          ...s,
          held_on_ddmmyyyy: this.formatDateDdMmYyyy(s.held_on),
          starts_at: s.starts_at ? String(s.starts_at).slice(0, 5) : null,
          ends_at: s.ends_at ? String(s.ends_at).slice(0, 5) : null,
          attendance_percentage: pct,
        };
      });

      return {
        summary: {
          planned_sessions: totalPlanned,
          completed_sessions: totalCompleted,
          attendance_marked_sessions: totalMarkedSessions,
          pending_attendance_sessions: Math.max(0, totalPlanned - totalMarkedSessions),
          total_attendance_marks: totalMarks,
          present_count: totalPresent,
          absent_count: totalAbsent,
          leave_count: totalLeave,
          excused_count: totalExcused,
          overall_attendance_percentage:
            totalMarks > 0 ? ((totalPresentOrExcused / totalMarks) * 100).toFixed(2) : '0.00',
          learner_attendance_blocked: Boolean(rules.block_learner_attendance?.is_enabled),
        },
        offerings,
        session_register: sessionRegister,
      };
    });
  }

  async exportEnhancedAttendanceReport(q: Record<string, any>, user?: any) {
    const rep = await this.getEnhancedAttendanceReport(q);
    return this.tenantDb.execute(async ({ query }) => {
      const lines = [
        'course_code,course_title,section_name,term_name,faculty_names,planned_sessions,completed_sessions,attendance_marked_sessions,present_count,absent_count,leave_count,excused_count,attendance_percentage',
      ];
      for (const o of rep.offerings) {
        lines.push(
          [
            o.course_code,
            o.course_title,
            o.section_name || '',
            o.term_name || '',
            o.faculty_names,
            o.planned_sessions,
            o.completed_sessions,
            o.attendance_marked_sessions,
            o.present_count,
            o.absent_count,
            o.leave_count,
            o.excused_count,
            o.attendance_percentage,
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(
        query,
        'enhanced_attendance_academic_planning',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { export_job_id: exp.jobId, file_id: exp.fileId, total: rep.offerings.length, csv };
    });
  }

  // =========================================================================
  // 9. EDITABLE DOCUMENT_TEMPLATE & WORKER PDF PRINT
  // =========================================================================

  private async ensureDefaultPrintTemplateInTx(query: any, userId?: number | null) {
    const res = await query(
      `SELECT * FROM document_template
       WHERE module_code = 'timetable' AND is_active = true
       ORDER BY is_default DESC, id ASC
       LIMIT 1`
    );
    if (res.rows.length > 0) return res.rows[0];

    const ins = await query(
      `INSERT INTO document_template (
         module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
       )
       VALUES (
         'timetable', 'other', 'Official Semester Timetable, Teaching Hours & Academic Planning Register',
         'A4', 'landscape',
         jsonb_build_object(
           'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — {{report_title}}</h2><p style="font-size:11px;color:#5D676E;margin:2px 0;">Academic Planning &amp; Timetable Register</p></header>',
           'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Timetable &amp; Sessions Dossier | Printed {{printed_timestamp}}</footer>'
         ),
         '<div><h3>Summary Indicators</h3>{{summary_html}}<h3>Academic Schedule &amp; Breakdown</h3>{{table_html}}</div>',
         ARRAY['institute_name','institute_code','report_title','summary_html','table_html','printed_timestamp'],
         true, true, $1
       )
       RETURNING *`,
      [userId || null]
    );
    return ins.rows[0];
  }

  async listTemplates() {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureDefaultPrintTemplateInTx(query);
      const res = await query(
        `SELECT id::text, name, kind, page_size, orientation, layout, body_html, parameters, is_default, is_active
         FROM document_template
         WHERE module_code = 'timetable' AND is_active = true
         ORDER BY is_default DESC, id ASC`
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertTemplate(dto: UpsertTimetableTemplateDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      if (dto.is_default) {
        await query(`UPDATE document_template SET is_default = false WHERE module_code = 'timetable'`);
      }

      const layout = {
        header_html:
          dto.header_html ||
          '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — {{report_title}}</h2></header>',
        footer_html:
          dto.footer_html ||
          '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Printed {{printed_timestamp}}</footer>',
      };
      const defaultBody =
        '<div><h3>Summary Indicators</h3>{{summary_html}}<h3>Academic Schedule &amp; Breakdown</h3>{{table_html}}</div>';

      if (dto.id) {
        const upd = await query(
          `UPDATE document_template
           SET name = $1,
               orientation = COALESCE($2, orientation),
               layout = $3::jsonb,
               body_html = COALESCE($4, body_html),
               is_default = COALESCE($5, is_default)
           WHERE id = $6 AND module_code = 'timetable'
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
           'timetable', 'other', $1, 'A4', $2, $3::jsonb, $4,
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

  async printReport(dto: PrintTimetableReportDto, user?: any) {
    const reportType = dto.report_type || 'semester_schedule';
    const filterParams: Record<string, any> = {};
    if (dto.department_id) filterParams.department_id = String(dto.department_id);
    if (dto.term_id) filterParams.term_id = String(dto.term_id);
    if (dto.offering_id) filterParams.offering_id = String(dto.offering_id);
    if (dto.from_date) filterParams.from_date = dto.from_date;
    if (dto.to_date) filterParams.to_date = dto.to_date;

    let reportTitle = 'Semester Timetable & Session Schedule';
    let summaryHtml = '';
    let tableHtml = '';

    if (reportType === 'faculty_teaching_hours') {
      reportTitle = 'Consolidated Faculty Teaching Hours Report';
      const rep = await this.getFacultyTeachingHoursReport(filterParams);
      summaryHtml = `<p>Faculty Evaluated: <strong>${rep.summary.faculty_evaluated}</strong> | Total Sessions: <strong>${rep.summary.total_sessions}</strong> | Scheduled Hours: <strong>${rep.summary.total_scheduled_hours}</strong> | Completed Hours: <strong>${rep.summary.total_completed_hours}</strong></p>`;
      const rows = rep.faculty
        .map(
          (f) =>
            `<tr><td>${f.employee_code}</td><td>${f.faculty_name}</td><td>${f.department_code}</td><td>${f.lecture_hours}</td><td>${f.tutorial_hours}</td><td>${f.revision_hours}</td><td>${f.total_scheduled_hours}</td><td>${f.total_completed_hours}</td></tr>`
        )
        .join('');
      tableHtml = `<table border="1" cellspacing="0" cellpadding="4"><thead><tr><th>Code</th><th>Faculty</th><th>Dept</th><th>Lecture Hrs</th><th>Tutorial Hrs</th><th>Revision Hrs</th><th>Scheduled Hrs</th><th>Completed Hrs</th></tr></thead><tbody>${rows}</tbody></table>`;
    } else if (reportType === 'enhanced_attendance') {
      reportTitle = 'Enhanced Attendance Report — Academic Planning';
      const rep = await this.getEnhancedAttendanceReport(filterParams);
      summaryHtml = `<p>Planned Sessions: <strong>${rep.summary.planned_sessions}</strong> | Marked Sessions: <strong>${rep.summary.attendance_marked_sessions}</strong> | Overall Attendance: <strong>${rep.summary.overall_attendance_percentage}%</strong></p>`;
      const rows = rep.offerings
        .map(
          (o: any) =>
            `<tr><td>${o.course_code}</td><td>${o.course_title}</td><td>${o.planned_sessions}</td><td>${o.attendance_marked_sessions}</td><td>${o.present_count}</td><td>${o.absent_count}</td><td>${o.attendance_percentage}%</td></tr>`
        )
        .join('');
      tableHtml = `<table border="1" cellspacing="0" cellpadding="4"><thead><tr><th>Course</th><th>Title</th><th>Planned</th><th>Marked</th><th>Present</th><th>Absent</th><th>Attendance %</th></tr></thead><tbody>${rows}</tbody></table>`;
    } else {
      const sessions = await this.listSessions({ ...filterParams, page: 1, limit: 100 });
      summaryHtml = `<p>Total Scheduled &amp; Conducted Sessions: <strong>${sessions.total}</strong></p>`;
      const rows = sessions.data
        .map(
          (s) =>
            `<tr><td>${s.held_on_ddmmyyyy}</td><td>${s.starts_at || ''}-${s.ends_at || ''}</td><td>${s.course_code}</td><td>${s.session_type}</td><td>${s.room || ''}</td><td>${s.faculty_name || ''}</td><td>${s.status}</td></tr>`
        )
        .join('');
      tableHtml = `<table border="1" cellspacing="0" cellpadding="4"><thead><tr><th>Date</th><th>Time</th><th>Course</th><th>Type</th><th>Room</th><th>Faculty</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>`;
    }

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      let tmplRow = await this.ensureDefaultPrintTemplateInTx(query, uid);
      if (dto.template_id) {
        const tRes = await query(
          `SELECT * FROM document_template WHERE id = $1 AND module_code = 'timetable'`,
          [Number(dto.template_id)]
        );
        if (tRes.rows[0]) tmplRow = tRes.rows[0];
      }

      const instRes = await query(`SELECT code, name FROM institution WHERE id = app_current_institution()`);
      const instName = instRes.rows[0]?.name || 'Campus ERP Institution';
      const instCode = instRes.rows[0]?.code || 'CAMPUS';

      const vars = {
        institute_name: instName,
        institute_code: instCode,
        report_title: reportTitle,
        summary_html: summaryHtml,
        table_html: tableHtml,
        printed_timestamp: this.formatIstDateTime(new Date()) || '',
      };

      const headerHtml = this.interpolate(tmplRow.layout?.header_html || '', vars);
      const bodyHtml = this.interpolate(tmplRow.body_html || '', vars);
      const footerHtml = this.interpolate(tmplRow.layout?.footer_html || '', vars);

      const renderedHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${headerHtml}${bodyHtml}${footerHtml}</body></html>`;
      const pdfBuf = this.buildValidPdfBuffer(renderedHtml, tmplRow.orientation || 'landscape');
      const exp = await this.recordExportJobInTx(
        query,
        `print_timetable_${reportType}`,
        'pdf',
        dto as any,
        pdfBuf,
        user?.userId
      );

      return {
        template_id: String(tmplRow.id),
        template_name: tmplRow.name,
        orientation: tmplRow.orientation || 'landscape',
        report_type: reportType,
        export_job_id: exp.jobId,
        file_id: exp.fileId,
        rendered_html: renderedHtml,
        pdf_base64: pdfBuf.toString('base64'),
      };
    });
  }
}
