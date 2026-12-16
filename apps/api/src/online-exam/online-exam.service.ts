import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  OE_EXAM_CATEGORIES,
  OE_EXAM_MODES,
  OE_EXAM_SCHEMES,
  OE_EXAM_STATUSES,
  OE_QUESTION_TYPES,
  OeBulkDeletePaperQuestionsDto,
  OeBulkUpdateQuestionsDto,
  OeCopyExamDto,
  OeCopyQuestionDto,
  OeCreatePaperSetDto,
  OeImportCsvDto,
  OePrintDto,
  OeSaveScreenPreferenceDto,
  OeUpdateExamStatusDto,
  OeUpdatePaperQuestionDto,
  OeUpdateSettingsDto,
  OeUpsertBloomLookupDto,
  OeUpsertExamAssignmentDto,
  OeUpsertExamDto,
  OeUpsertExamPaperDto,
  OeUpsertPaperQuestionDto,
  OeUpsertQuestionDto,
  OeUpsertTemplateDto,
} from './dto/online-exam.dto.js';

export const DEFAULT_BLOOM_MASTER: Array<{ level: number; code: string; label: string; verbs: string }> = [
  { level: 1, code: '1', label: 'L1: Remember', verbs: 'Define, Recall, Identify, List' },
  { level: 2, code: '2', label: 'L2: Understand', verbs: 'Explain, Classify, Summarize, Compare' },
  { level: 3, code: '3', label: 'L3: Apply', verbs: 'Compute, Implement, Solve, Execute' },
  { level: 4, code: '4', label: 'L4: Analyze', verbs: 'Differentiate, Trace, Decompose, Contrast' },
  { level: 5, code: '5', label: 'L5: Evaluate', verbs: 'Critique, Justify, Verify, Assess' },
  { level: 6, code: '6', label: 'L6: Create', verbs: 'Design, Formulate, Synthesize, Construct' },
];

@Injectable()
export class OnlineExamService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // 1. EXACT DECIMAL ARITHMETIC, IST FORMATTING, CSV & EXPORT/IMPORT HELPERS
  // =========================================================================

  toScaledHundredths(val: string | number | null | undefined, fallback = '0.00'): bigint {
    const raw =
      val === null || val === undefined || String(val).trim() === '' ? fallback : String(val).trim();
    if (!/^-?\d+(\.\d+)?$/.test(raw)) {
      throw new HttpException(
        {
          title: 'Invalid Decimal Value',
          code: 'INVALID_DECIMAL_VALUE',
          message: `Value '${raw}' must be a valid decimal number.`,
        },
        HttpStatus.BAD_REQUEST
      );
    }
    const [wholePart, fracPart = ''] = raw.split('.');
    const negative = wholePart.startsWith('-');
    const absWhole = BigInt(negative ? wholePart.slice(1) || '0' : wholePart || '0');
    const padded3 = (fracPart + '000').slice(0, 3);
    let scaled = absWhole * 100n + BigInt(padded3.slice(0, 2));
    if (Number(padded3[2]) >= 5) {
      scaled += 1n;
    }
    return negative && scaled > 0n ? -scaled : scaled;
  }

  fromScaledHundredths(scaled: bigint): string {
    const neg = scaled < 0n;
    const abs = neg ? -scaled : scaled;
    const whole = (abs / 100n).toString();
    const frac = (abs % 100n).toString().padStart(2, '0');
    return `${neg ? '-' : ''}${whole}.${frac}`;
  }

  formatDecimal2(val: string | number | null | undefined, fallback = '1.00'): string {
    return this.fromScaledHundredths(this.toScaledHundredths(val, fallback));
  }

  computePercentage2(numerator: string | number | bigint, denominator: string | number | bigint): string {
    const numScaled = typeof numerator === 'bigint' ? numerator : this.toScaledHundredths(numerator, '0.00');
    const denScaled = typeof denominator === 'bigint' ? denominator : this.toScaledHundredths(denominator, '0.00');
    if (denScaled <= 0n) return '0.00';
    // (numScaled / denScaled) * 100.00 -> scaled by 100 means (numScaled * 10000) / denScaled with half-up rounding
    const times = numScaled * 10000n;
    const half = denScaled / 2n;
    const pctScaled = times >= 0n ? (times + half) / denScaled : (times - half) / denScaled;
    return this.fromScaledHundredths(pctScaled);
  }

  formatIstDateTime(value: string | Date | null | undefined): string | null {
    if (!value) return null;
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(d);
  }

  formatIstDate(value: string | Date | null | undefined): string | null {
    if (!value) return null;
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d);
  }

  escapeCsv(val: unknown): string {
    if (val === null || val === undefined) return '';
    const s = typeof val === 'object' ? JSON.stringify(val) : String(val);
    if (/[",\r\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  private parseCsvLine(line: string): string[] {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  parseCsvWithHeaders(csv: string): { headers: string[]; rows: Array<Record<string, string>> } {
    const lines = (csv || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((l) => l.trim().length > 0);
    if (lines.length === 0) return { headers: [], rows: [] };
    const headers = this.parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
    const rows: Array<Record<string, string>> = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = this.parseCsvLine(lines[i]);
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
    const limit = Math.min(250, Math.max(1, Number(q.limit) || 25));
    const offset = (page - 1) * limit;
    return { page, limit, offset };
  }

  async recordExportJobInTx(
    query: any,
    reportCode: string,
    format: 'csv' | 'pdf',
    filters: Record<string, any>,
    payloadBytes: Buffer,
    userId?: string | number | null
  ) {
    const uid = userId ? Number(userId) : null;
    const ext = format === 'pdf' ? 'pdf' : 'csv';
    const mime = format === 'pdf' ? 'application/pdf' : 'text/csv';
    const fileName = `${reportCode}_${Date.now()}.${ext}`;
    const storageKey = `exports/online_exam/${fileName}`;

    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id::text`,
      [storageKey, fileName, mime, payloadBytes.byteLength, uid]
    );
    const fileId = fileRes.rows[0].id;

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('online_exam', $1, $2, $3::jsonb, 'done', $4, $5) RETURNING id::text`,
      [reportCode, format, JSON.stringify(filters || {}), Number(fileId), uid]
    );

    return { export_job_id: jobRes.rows[0].id, file_id: fileId, file_name: fileName };
  }

  async recordImportJobInTx(
    query: any,
    entity: string,
    csv: string,
    totalRows: number,
    importedRows: number,
    errors: Array<{ row: number; field?: string; message: string }>,
    userId?: string | number | null
  ) {
    const uid = userId ? Number(userId) : null;
    const buf = Buffer.from(csv || '', 'utf8');
    const fileName = `import_${entity}_${Date.now()}.csv`;
    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, 'text/csv', $3, $4) RETURNING id::text`,
      [`imports/online_exam/${fileName}`, fileName, buf.byteLength, uid]
    );
    const status = errors.length > 0 && importedRows === 0 ? 'failed' : 'done';
    const jobRes = await query(
      `INSERT INTO import_job (module_code, entity, file_id, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
       VALUES ('online_exam', $1, $2, $3, $4, $5, $6, $7::jsonb, $8, now())
       RETURNING id::text`,
      [entity, Number(fileRes.rows[0].id), status, totalRows, importedRows, errors.length, JSON.stringify(errors), uid]
    );
    return jobRes.rows[0].id as string;
  }

  async getImportJobErrorsCsv(jobId: string): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id::text, entity, status, total_rows, ok_rows, error_rows, errors
         FROM import_job
         WHERE id = $1 AND module_code = 'online_exam'`,
        [Number(jobId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Import Job Not Found', code: 'IMPORT_JOB_NOT_FOUND', message: `Import job '${jobId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const errs: Array<{ row?: number; field?: string; message?: string }> = Array.isArray(res.rows[0].errors)
        ? res.rows[0].errors
        : [];
      const lines = ['row_number,field,error_message'];
      for (const e of errs) {
        lines.push([this.escapeCsv(e.row ?? ''), this.escapeCsv(e.field ?? ''), this.escapeCsv(e.message ?? '')].join(','));
      }
      return lines.join('\n');
    });
  }

  // =========================================================================
  // 2. BLOOM'S LEVEL MASTER SELECTION (lookup_value: list_code = 'bloom_level')
  // =========================================================================

  async ensureBloomLookupsInTx(query: any) {
    const existing = await query(
      `SELECT id::text, code, label, sort_order, is_active, meta
       FROM lookup_value
       WHERE list_code = 'bloom_level'
       ORDER BY sort_order ASC, id ASC`
    );
    if (existing.rows.length > 0) {
      return existing.rows.map((r: any) => ({
        ...r,
        level: Number(r.code || r.meta?.level || r.sort_order || 1),
      }));
    }

    for (const b of DEFAULT_BLOOM_MASTER) {
      await query(
        `INSERT INTO lookup_value (list_code, code, label, sort_order, is_active, meta)
         VALUES ('bloom_level', $1, $2, $3, true, $4::jsonb)
         ON CONFLICT DO NOTHING`,
        [b.code, b.label, b.level, JSON.stringify({ level: b.level, action_verbs: b.verbs })]
      );
    }

    const seeded = await query(
      `SELECT id::text, code, label, sort_order, is_active, meta
       FROM lookup_value
       WHERE list_code = 'bloom_level'
       ORDER BY sort_order ASC, id ASC`
    );
    return seeded.rows.map((r: any) => ({
      ...r,
      level: Number(r.code || r.meta?.level || r.sort_order || 1),
    }));
  }

  async getBloomLabelMapInTx(query: any): Promise<Record<number, string>> {
    const rows = await this.ensureBloomLookupsInTx(query);
    const map: Record<number, string> = {};
    for (const b of DEFAULT_BLOOM_MASTER) {
      map[b.level] = b.label;
    }
    for (const r of rows) {
      if (r.level >= 1 && r.level <= 6) {
        map[r.level] = r.label;
      }
    }
    return map;
  }

  async listBloomLevels() {
    return this.tenantDb.execute(async ({ query }) => {
      const items = await this.ensureBloomLookupsInTx(query);
      return { data: items, total: items.length };
    });
  }

  async upsertBloomLevel(dto: OeUpsertBloomLookupDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureBloomLookupsInTx(query);
      const levelNum = Number(dto.code);
      if (!Number.isInteger(levelNum) || levelNum < 1 || levelNum > 6) {
        throw new HttpException(
          {
            title: 'Invalid Bloom Level Code',
            code: 'INVALID_BLOOM_CODE',
            message: 'Bloom level code must be an integer from 1 to 6.',
          },
          HttpStatus.BAD_REQUEST
        );
      }
      const meta = {
        level: levelNum,
        ...(dto.meta || {}),
      };

      if (id) {
        const upd = await query(
          `UPDATE lookup_value
           SET code = $1,
               label = $2,
               sort_order = COALESCE($3, sort_order),
               is_active = COALESCE($4, is_active),
               meta = $5::jsonb
           WHERE id = $6 AND list_code = 'bloom_level'
           RETURNING id::text, code, label, sort_order, is_active, meta`,
          [
            String(levelNum),
            dto.label.trim(),
            dto.sort_order ?? levelNum,
            dto.is_active ?? true,
            JSON.stringify(meta),
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Bloom Level Not Found', code: 'BLOOM_LOOKUP_NOT_FOUND', message: `Bloom lookup '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return { ...upd.rows[0], level: levelNum };
      }

      // Check if code already exists so admin can update by code seamlessly
      const byCode = await query(
        `SELECT id FROM lookup_value WHERE list_code = 'bloom_level' AND code = $1 LIMIT 1`,
        [String(levelNum)]
      );
      if (byCode.rows[0]?.id) {
        const upd = await query(
          `UPDATE lookup_value
           SET label = $1,
               sort_order = $2,
               is_active = $3,
               meta = $4::jsonb
           WHERE id = $5
           RETURNING id::text, code, label, sort_order, is_active, meta`,
          [dto.label.trim(), dto.sort_order ?? levelNum, dto.is_active ?? true, JSON.stringify(meta), Number(byCode.rows[0].id)]
        );
        return { ...upd.rows[0], level: levelNum };
      }

      const ins = await query(
        `INSERT INTO lookup_value (list_code, code, label, sort_order, is_active, meta)
         VALUES ('bloom_level', $1, $2, $3, $4, $5::jsonb)
         RETURNING id::text, code, label, sort_order, is_active, meta`,
        [String(levelNum), dto.label.trim(), dto.sort_order ?? levelNum, dto.is_active ?? true, JSON.stringify(meta)]
      );
      return { ...ins.rows[0], level: levelNum };
    });
  }

  // =========================================================================
  // 3. OVERVIEW DASHBOARD & MASTER LOOKUPS
  // =========================================================================

  async getOverview(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const bloomLevels = await this.ensureBloomLookupsInTx(query);
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const termId = q.term_id && q.term_id !== 'all' ? Number(q.term_id) : null;
      const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;

      const examKpiRes = await query(
        `SELECT
           COUNT(DISTINCT e.id)::int AS total_online_exams,
           COUNT(DISTINCT e.id) FILTER (WHERE e.status IN ('live', 'published'))::int AS active_published_exams,
           COUNT(DISTINCT e.id) FILTER (WHERE e.status = 'draft')::int AS draft_exams,
           COUNT(DISTINCT e.id) FILTER (WHERE e.proctoring = true)::int AS proctored_exams,
           COUNT(DISTINCT e.id) FILTER (WHERE e.category = 'assignment')::int AS remedial_or_assignment_exams
         FROM exam e
         LEFT JOIN course_offering co ON co.id = e.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         WHERE e.mode = 'online'
           AND ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR e.term_id = $2)
           AND ($3::bigint IS NULL OR co.course_id = $3)`,
        [deptId, termId, courseId]
      );

      const attemptKpiRes = await query(
        `SELECT
           (SELECT COUNT(*)::int FROM exam_assignment ea JOIN exam e2 ON e2.id = ea.exam_id WHERE e2.mode = 'online') AS total_assignments,
           COUNT(att.id)::int AS total_attempts,
           COUNT(att.id) FILTER (WHERE att.status IN ('submitted', 'graded'))::int AS completed_attempts,
           COUNT(att.id) FILTER (WHERE att.status = 'in_progress')::int AS in_progress_attempts,
           COUNT(att.id) FILTER (
             WHERE att.status IN ('submitted', 'graded')
               AND att.total_marks IS NOT NULL
               AND att.total_marks >= COALESCE(ep.pass_marks, ep.max_marks * 0.40)
           )::int AS passed_attempts,
           (SELECT COUNT(*)::int
            FROM proctor_event pe
            JOIN exam_attempt att2 ON att2.id = pe.attempt_id
            JOIN exam_paper ep2 ON ep2.id = att2.paper_id
            JOIN exam e3 ON e3.id = ep2.exam_id
            WHERE e3.mode = 'online') AS total_proctor_events,
           (SELECT COUNT(*)::int FROM learner_level_rule llr WHERE llr.module_code = 'online_exam') AS learner_rules_count
         FROM exam_attempt att
         JOIN exam_paper ep ON ep.id = att.paper_id
         JOIN exam e ON e.id = ep.exam_id
         LEFT JOIN course_offering co ON co.id = ep.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         WHERE e.mode = 'online'
           AND ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR e.term_id = $2)
           AND ($3::bigint IS NULL OR co.course_id = $3)`,
        [deptId, termId, courseId]
      );

      const recentExamsRes = await query(
        `SELECT e.id::text, e.name, e.category, e.scheme, e.mode, e.status,
                e.proctoring, e.show_result_to_students,
                t.name AS term_name,
                c.code AS course_code, c.title AS course_title,
                ep.id::text AS paper_id, ep.duration_min, ep.max_marks::text, ep.pass_marks::text, ep.starts_at,
                (SELECT COUNT(*)::int
                 FROM paper_question pq
                 JOIN paper_set ps ON ps.id = pq.set_id
                 WHERE ps.paper_id = ep.id) AS question_count,
                (SELECT COUNT(*)::int FROM exam_assignment ea WHERE ea.exam_id = e.id) AS assignment_count,
                (SELECT COUNT(*)::int FROM exam_attempt att WHERE att.paper_id = ep.id AND att.status IN ('submitted','graded')) AS completed_attempts
         FROM exam e
         JOIN term t ON t.id = e.term_id
         LEFT JOIN exam_paper ep ON ep.exam_id = e.id
         LEFT JOIN course_offering co ON co.id = COALESCE(ep.offering_id, e.offering_id)
         LEFT JOIN course c ON c.id = co.course_id
         WHERE e.mode = 'online'
           AND ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR e.term_id = $2)
           AND ($3::bigint IS NULL OR co.course_id = $3)
         ORDER BY e.id DESC
         LIMIT 8`,
        [deptId, termId, courseId]
      );

      const deptsRes = await query(`SELECT id::text, code, name FROM department ORDER BY code ASC`);
      const termsRes = await query(
        `SELECT t.id::text, t.name, t.seq, ay.label AS academic_year_label
         FROM term t
         JOIN academic_year ay ON ay.id = t.academic_year_id
         ORDER BY ay.starts_on DESC, t.seq ASC`
      );
      const coursesRes = await query(
        `SELECT c.id::text, c.department_id::text, d.code AS department_code,
                c.code, c.title, c.course_kind, c.credits::text
         FROM course c
         JOIN department d ON d.id = c.department_id
         ORDER BY c.code ASC`
      );
      const offeringsRes = await query(
        `SELECT co.id::text, co.course_id::text, c.code AS course_code, c.title AS course_title,
                c.department_id::text, d.code AS department_code,
                co.term_id::text, t.name AS term_name, ay.label AS academic_year_label,
                co.section_id::text, s.name AS section_name, co.status
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section s ON s.id = co.section_id
         ORDER BY co.id DESC`
      );
      const sectionsRes = await query(
        `SELECT s.id::text, s.name, s.term_id::text, t.name AS term_name,
                p.code AS program_code,
                (SELECT COUNT(*)::int FROM student_enrollment se WHERE se.section_id = s.id AND se.status = 'active') AS student_count
         FROM section s
         JOIN term t ON t.id = s.term_id
         JOIN batch b ON b.id = s.batch_id
         JOIN program p ON p.id = b.program_id
         ORDER BY s.name ASC`
      );
      const studentsRes = await query(
        `SELECT st.id::text, st.person_id::text, st.admission_no, st.roll_no,
                COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
                COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                se.section_id::text, sec.name AS section_name
         FROM student st
         JOIN person p ON p.id = st.person_id
         LEFT JOIN LATERAL (
           SELECT section_id FROM student_enrollment WHERE student_id = st.id ORDER BY id DESC LIMIT 1
         ) se ON true
         LEFT JOIN section sec ON sec.id = se.section_id
         WHERE st.status = 'active'
         ORDER BY st.roll_no ASC NULLS LAST, st.id ASC
         LIMIT 250`
      );
      const unitsRes = await query(
        `SELECT su.id::text, su.course_id::text, c.code AS course_code, su.seq, su.title
         FROM syllabus_unit su
         JOIN course c ON c.id = su.course_id
         ORDER BY su.course_id ASC, su.seq ASC`
      );
      const cosRes = await query(
        `SELECT co.id::text, co.course_id::text, c.code AS course_code, co.code, co.statement, co.bloom_level
         FROM course_outcome co
         JOIN course c ON c.id = co.course_id
         ORDER BY co.course_id ASC, co.seq ASC, co.code ASC`
      );
      const pisRes = await query(
        `SELECT pi.id::text, pi.po_id::text, po.code AS po_code, pi.code, pi.statement
         FROM performance_indicator pi
         JOIN program_outcome po ON po.id = pi.po_id
         ORDER BY po.code ASC, pi.code ASC`
      );
      const rulesRes = await query(
        `SELECT llr.id::text, llr.module_code, llr.offering_id::text,
                c.code AS course_code, c.title AS course_title,
                llr.levels, llr.remedial_assignment
         FROM learner_level_rule llr
         LEFT JOIN course_offering co ON co.id = llr.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         WHERE llr.module_code = 'online_exam'
         ORDER BY llr.id DESC`
      );

      const completed = Number(attemptKpiRes.rows[0]?.completed_attempts || 0);
      const passed = Number(attemptKpiRes.rows[0]?.passed_attempts || 0);
      const passRatePct = completed > 0 ? this.computePercentage2(passed, completed) : '0.00';

      return {
        kpis: {
          ...(examKpiRes.rows[0] || {}),
          ...(attemptKpiRes.rows[0] || {}),
          pass_rate_pct: passRatePct,
        },
        recent_exams: recentExamsRes.rows.map((r: any) => ({
          ...r,
          starts_at_ist: this.formatIstDateTime(r.starts_at),
        })),
        bloom_master: bloomLevels,
        lookups: {
          departments: deptsRes.rows,
          terms: termsRes.rows,
          courses: coursesRes.rows,
          offerings: offeringsRes.rows,
          sections: sectionsRes.rows,
          students: studentsRes.rows,
          syllabus_units: unitsRes.rows,
          course_outcomes: cosRes.rows,
          performance_indicators: pisRes.rows,
          learner_level_rules: rulesRes.rows,
        },
      };
    });
  }

  // =========================================================================
  // 4. EXAMS (table: exam + primary exam_paper & paper_set)
  // =========================================================================

  private buildExamFilters(q: Record<string, any>) {
    const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
    const termId = q.term_id && q.term_id !== 'all' ? Number(q.term_id) : null;
    const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;
    const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;
    const category =
      q.category && q.category !== 'all' && (OE_EXAM_CATEGORIES as readonly string[]).includes(String(q.category))
        ? String(q.category)
        : null;
    const scheme =
      q.scheme && q.scheme !== 'all' && (OE_EXAM_SCHEMES as readonly string[]).includes(String(q.scheme))
        ? String(q.scheme)
        : null;
    const mode =
      q.mode && q.mode !== 'all' && (OE_EXAM_MODES as readonly string[]).includes(String(q.mode))
        ? String(q.mode)
        : 'online';
    const includeAllModes = q.mode === 'all';
    const status =
      q.status && q.status !== 'all' && (OE_EXAM_STATUSES as readonly string[]).includes(String(q.status))
        ? String(q.status)
        : null;
    const proctoring = q.proctoring === 'true' ? true : q.proctoring === 'false' ? false : null;
    const search = q.search && String(q.search).trim() ? `%${String(q.search).trim()}%` : null;

    const whereSql = `
      WHERE ($1::bigint IS NULL OR c.department_id = $1)
        AND ($2::bigint IS NULL OR e.term_id = $2)
        AND ($3::bigint IS NULL OR co.course_id = $3)
        AND ($4::bigint IS NULL OR COALESCE(e.offering_id, ep.offering_id) = $4)
        AND ($5::text IS NULL OR e.category = $5)
        AND ($6::text IS NULL OR e.scheme = $6)
        AND ($7::boolean = true OR e.mode = $8)
        AND ($9::text IS NULL OR e.status = $9)
        AND ($10::boolean IS NULL OR e.proctoring = $10)
        AND (
          $11::text IS NULL
          OR e.name ILIKE $11
          OR COALESCE(c.code, '') ILIKE $11
          OR COALESCE(c.title, '') ILIKE $11
          OR t.name ILIKE $11
        )
    `;
    const params = [
      deptId,
      termId,
      courseId,
      offeringId,
      category,
      scheme,
      includeAllModes,
      mode,
      status,
      proctoring,
      search,
    ];
    return { whereSql, params };
  }

  async listExams(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const { whereSql, params } = this.buildExamFilters(q);

      const sortMap: Record<string, string> = {
        id: 'e.id',
        name: 'e.name',
        status: 'e.status',
        category: 'e.category',
        course_code: 'c.code',
        starts_at: 'ep.starts_at',
      };
      const sortCol = sortMap[String(q.sort_by || '')] || 'e.id';
      const sortDir = String(q.sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

      const countRes = await query(
        `SELECT COUNT(DISTINCT e.id)::int AS total
         FROM exam e
         JOIN term t ON t.id = e.term_id
         LEFT JOIN LATERAL (
           SELECT * FROM exam_paper WHERE exam_id = e.id ORDER BY id ASC LIMIT 1
         ) ep ON true
         LEFT JOIN course_offering co ON co.id = COALESCE(e.offering_id, ep.offering_id)
         LEFT JOIN course c ON c.id = co.course_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT e.id::text, e.term_id::text, t.name AS term_name, ay.label AS academic_year_label,
                e.name, e.category, e.scheme, e.mode, e.status,
                COALESCE(e.offering_id, ep.offering_id)::text AS offering_id,
                e.show_result_to_students, e.proctoring, e.requires_model_answer,
                e.created_by::text, e.assessment_id::text, e.paper_setter_id::text,
                e.question_paper_pattern_id::text,
                co.course_id::text, c.code AS course_code, c.title AS course_title,
                c.department_id::text, d.code AS department_code,
                co.section_id::text, sec.name AS section_name,
                ep.id::text AS paper_id, ep.starts_at, ep.duration_min,
                ep.max_marks::text, ep.pass_marks::text, ep.settings AS paper_settings,
                ps_first.id::text AS default_set_id, ps_first.label AS default_set_label,
                (SELECT COUNT(*)::int FROM paper_set ps WHERE ps.paper_id = ep.id) AS sets_count,
                (SELECT COUNT(*)::int FROM paper_question pq WHERE pq.set_id = ps_first.id) AS question_count,
                (SELECT COALESCE(SUM(pq.marks), 0)::numeric(6,2)::text FROM paper_question pq WHERE pq.set_id = ps_first.id) AS allocated_marks,
                (SELECT COUNT(*)::int FROM exam_assignment ea WHERE ea.exam_id = e.id) AS assignments_count,
                (SELECT COUNT(*)::int FROM exam_attempt att WHERE att.paper_id = ep.id) AS attempts_count,
                (SELECT COUNT(*)::int FROM exam_attempt att WHERE att.paper_id = ep.id AND att.status IN ('submitted','graded')) AS completed_attempts_count,
                (SELECT COUNT(*)::int
                 FROM proctor_event pe
                 JOIN exam_attempt att ON att.id = pe.attempt_id
                 WHERE att.paper_id = ep.id) AS proctor_events_count
         FROM exam e
         JOIN term t ON t.id = e.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN LATERAL (
           SELECT * FROM exam_paper WHERE exam_id = e.id ORDER BY id ASC LIMIT 1
         ) ep ON true
         LEFT JOIN LATERAL (
           SELECT * FROM paper_set WHERE paper_id = ep.id ORDER BY id ASC LIMIT 1
         ) ps_first ON true
         LEFT JOIN course_offering co ON co.id = COALESCE(e.offering_id, ep.offering_id)
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN department d ON d.id = c.department_id
         LEFT JOIN section sec ON sec.id = co.section_id
         ${whereSql}
         ORDER BY ${sortCol} ${sortDir} NULLS LAST, e.id DESC
         LIMIT $12 OFFSET $13`,
        [...params, limit, offset]
      );

      const total = countRes.rows[0]?.total || 0;
      const data = rowsRes.rows.map((r: any) => ({
        ...r,
        starts_at_ist: this.formatIstDateTime(r.starts_at),
      }));

      return {
        data,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async exportExamsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listExams({ ...q, page: 1, limit: 250 });
    const header = [
      'exam_id',
      'exam_name',
      'course_code',
      'course_title',
      'term_name',
      'category',
      'scheme',
      'mode',
      'status',
      'proctoring',
      'show_result_to_students',
      'duration_min',
      'max_marks',
      'pass_marks',
      'question_count',
      'assignments_count',
      'completed_attempts_count',
      'starts_at_ist',
    ];
    const lines = [header.join(',')];
    for (const r of listed.data) {
      lines.push(
        [
          r.id,
          r.name,
          r.course_code,
          r.course_title,
          r.term_name,
          r.category,
          r.scheme,
          r.mode,
          r.status,
          r.proctoring,
          r.show_result_to_students,
          r.duration_min,
          r.max_marks,
          r.pass_marks,
          r.question_count,
          r.assignments_count,
          r.completed_attempts_count,
          r.starts_at_ist,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');

    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'online_exam_list',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  async getExam(id: string) {
    return this.tenantDb.execute(async ({ query }) => this.getExamInTx(query, id));
  }

  async getExamInTx(query: any, id: string) {
    const bloomMap = await this.getBloomLabelMapInTx(query);
    const res = await query(
      `SELECT e.id::text, e.term_id::text, t.name AS term_name, ay.label AS academic_year_label,
              e.name, e.category, e.scheme, e.mode, e.status,
              e.offering_id::text, e.show_result_to_students, e.proctoring, e.requires_model_answer,
              e.created_by::text, e.assessment_id::text, e.paper_setter_id::text,
              e.question_paper_pattern_id::text,
              co.course_id::text, c.code AS course_code, c.title AS course_title,
              c.department_id::text, d.code AS department_code, d.name AS department_name,
              co.section_id::text, sec.name AS section_name
       FROM exam e
       JOIN term t ON t.id = e.term_id
       JOIN academic_year ay ON ay.id = t.academic_year_id
       LEFT JOIN course_offering co ON co.id = e.offering_id
       LEFT JOIN course c ON c.id = co.course_id
       LEFT JOIN department d ON d.id = c.department_id
       LEFT JOIN section sec ON sec.id = co.section_id
       WHERE e.id = $1`,
      [Number(id)]
    );
    if (res.rows.length === 0) {
      throw new HttpException(
        { title: 'Exam Not Found', code: 'EXAM_NOT_FOUND', message: `Online exam '${id}' not found.` },
        HttpStatus.NOT_FOUND
      );
    }

    const papersRes = await query(
      `SELECT ep.id::text, ep.exam_id::text, ep.offering_id::text,
              ep.starts_at, ep.duration_min, ep.max_marks::text, ep.pass_marks::text, ep.settings,
              c.id::text AS course_id, c.code AS course_code, c.title AS course_title
       FROM exam_paper ep
       JOIN course_offering co ON co.id = ep.offering_id
       JOIN course c ON c.id = co.course_id
       WHERE ep.exam_id = $1
       ORDER BY ep.id ASC`,
      [Number(id)]
    );

    const setsRes = await query(
      `SELECT ps.id::text, ps.paper_id::text, ps.label,
              (SELECT COUNT(*)::int FROM paper_question pq WHERE pq.set_id = ps.id) AS question_count,
              (SELECT COALESCE(SUM(pq.marks), 0)::numeric(6,2)::text FROM paper_question pq WHERE pq.set_id = ps.id) AS allocated_marks
       FROM paper_set ps
       JOIN exam_paper ep ON ep.id = ps.paper_id
       WHERE ep.exam_id = $1
       ORDER BY ps.id ASC`,
      [Number(id)]
    );

    const primarySetId = setsRes.rows[0]?.id ? Number(setsRes.rows[0].id) : null;
    let questions: any[] = [];
    if (primarySetId) {
      const qRes = await query(
        `SELECT pq.set_id::text, ps.label AS set_label, pq.question_id::text, pq.seq, pq.marks::text,
                qu.course_id::text, qu.unit_id::text, su.seq AS unit_seq, su.title AS unit_title,
                qu.co_id::text, co.code AS co_code,
                qu.pi_id::text, pi.code AS pi_code,
                qu.bloom_level, qu.qtype, qu.body, qu.options, qu.answer_key,
                qu.default_marks::text, qu.difficulty, qu.explanation,
                qu.image_file_id::text, qu.image_px, qu.is_active
         FROM paper_question pq
         JOIN paper_set ps ON ps.id = pq.set_id
         JOIN question qu ON qu.id = pq.question_id
         LEFT JOIN syllabus_unit su ON su.id = qu.unit_id
         LEFT JOIN course_outcome co ON co.id = qu.co_id
         LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
         WHERE ps.paper_id = $1
         ORDER BY ps.id ASC, pq.seq ASC, pq.question_id ASC`,
        [Number(papersRes.rows[0].id)]
      );
      questions = qRes.rows.map((q: any) => ({
        ...q,
        bloom_label: q.bloom_level ? bloomMap[q.bloom_level] || `L${q.bloom_level}` : null,
        shuffle_answers: Boolean(q.answer_key?.shuffle_answers),
      }));
    }

    const assignmentsRes = await query(
      `SELECT ea.id::text, ea.exam_id::text, ea.student_id::text, ea.section_id::text,
              ea.opens_at, ea.closes_at,
              sec.name AS section_name,
              st.admission_no, st.roll_no,
              COALESCE(st.erp_id, CASE WHEN st.id IS NOT NULL THEN 'ERP-' || st.id::text ELSE NULL END) AS erp_id,
              COALESCE(st.prn, st.enrollment_no) AS prn,
              TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name
       FROM exam_assignment ea
       LEFT JOIN section sec ON sec.id = ea.section_id
       LEFT JOIN student st ON st.id = ea.student_id
       LEFT JOIN person p ON p.id = st.person_id
       WHERE ea.exam_id = $1
       ORDER BY ea.id DESC`,
      [Number(id)]
    );

    const primaryPaper = papersRes.rows[0] || null;
    const examRow = res.rows[0];

    return {
      ...examRow,
      offering_id: examRow.offering_id || primaryPaper?.offering_id || null,
      course_id: examRow.course_id || primaryPaper?.course_id || null,
      course_code: examRow.course_code || primaryPaper?.course_code || null,
      course_title: examRow.course_title || primaryPaper?.course_title || null,
      primary_paper: primaryPaper
        ? {
            ...primaryPaper,
            starts_at_ist: this.formatIstDateTime(primaryPaper.starts_at),
          }
        : null,
      papers: papersRes.rows.map((p: any) => ({
        ...p,
        starts_at_ist: this.formatIstDateTime(p.starts_at),
      })),
      paper_sets: setsRes.rows,
      questions,
      assignments: assignmentsRes.rows.map((a: any) => ({
        ...a,
        opens_at_ist: this.formatIstDateTime(a.opens_at),
        closes_at_ist: this.formatIstDateTime(a.closes_at),
      })),
    };
  }

  async upsertExam(dto: OeUpsertExamDto, user?: any, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const offeringId = Number(dto.offering_id);
      const offRes = await query(
        `SELECT co.id, co.term_id, co.course_id, c.code AS course_code, c.title AS course_title
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         WHERE co.id = $1`,
        [offeringId]
      );
      if (offRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${dto.offering_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const offering = offRes.rows[0];
      const termId = dto.term_id ? Number(dto.term_id) : Number(offering.term_id);
      const termCheck = await query(`SELECT id FROM term WHERE id = $1`, [termId]);
      if (termCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Term Not Found', code: 'TERM_NOT_FOUND', message: `Term '${termId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const maxMarks = this.formatDecimal2(dto.max_marks ?? '20.00', '20.00');
      const passMarks =
        dto.pass_marks !== undefined && dto.pass_marks !== null && String(dto.pass_marks) !== ''
          ? this.formatDecimal2(dto.pass_marks, '8.00')
          : null;
      if (Number(maxMarks) <= 0) {
        throw new HttpException(
          { title: 'Invalid Max Marks', code: 'INVALID_MAX_MARKS', message: 'Max marks must be greater than zero.' },
          HttpStatus.BAD_REQUEST
        );
      }
      if (passMarks !== null && Number(passMarks) > Number(maxMarks)) {
        throw new HttpException(
          {
            title: 'Pass Marks Exceed Max Marks',
            code: 'PASS_EXCEEDS_MAX_MARKS',
            message: 'Pass marks cannot exceed max marks.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const uid = user?.userId ? Number(user.userId) : null;
      const assessmentId =
        dto.assessment_id !== undefined && dto.assessment_id !== null && String(dto.assessment_id) !== ''
          ? Number(dto.assessment_id)
          : null;
      const paperSetterId =
        dto.paper_setter_id !== undefined && dto.paper_setter_id !== null && String(dto.paper_setter_id) !== ''
          ? Number(dto.paper_setter_id)
          : null;
      const qppId =
        dto.question_paper_pattern_id !== undefined &&
        dto.question_paper_pattern_id !== null &&
        String(dto.question_paper_pattern_id) !== ''
          ? Number(dto.question_paper_pattern_id)
          : null;

      const defaultPaperSettings = {
        shuffle_questions: true,
        shuffle_answers: true,
        block_mobile: false,
        late_submit: false,
        instructions: 'Read every objective question carefully. Responses are auto-scored upon submission.',
        proctoring_config: {
          warn_on_tab_switch: true,
          warn_on_fullscreen_exit: true,
          warn_on_copy_paste: true,
          snapshot_interval_sec: 120,
        },
        ...(dto.settings || {}),
      };

      if (id) {
        const existing = await query(`SELECT id FROM exam WHERE id = $1`, [Number(id)]);
        if (existing.rows.length === 0) {
          throw new HttpException(
            { title: 'Exam Not Found', code: 'EXAM_NOT_FOUND', message: `Online exam '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }

        await query(
          `UPDATE exam
           SET term_id = $1,
               offering_id = $2,
               name = $3,
               category = COALESCE($4, category),
               scheme = COALESCE($5, scheme),
               mode = COALESCE($6, mode),
               status = COALESCE($7, status),
               show_result_to_students = COALESCE($8, show_result_to_students),
               proctoring = COALESCE($9, proctoring),
               requires_model_answer = COALESCE($10, requires_model_answer),
               assessment_id = $11,
               paper_setter_id = $12,
               question_paper_pattern_id = $13
           WHERE id = $14`,
          [
            termId,
            offeringId,
            dto.name.trim(),
            dto.category || null,
            dto.scheme || null,
            dto.mode || 'online',
            dto.status || null,
            dto.show_result_to_students ?? null,
            dto.proctoring ?? null,
            dto.requires_model_answer ?? null,
            assessmentId,
            paperSetterId,
            qppId,
            Number(id),
          ]
        );

        const pRes = await query(`SELECT id, settings FROM exam_paper WHERE exam_id = $1 ORDER BY id ASC LIMIT 1`, [
          Number(id),
        ]);
        if (pRes.rows.length > 0) {
          const mergedSettings = {
            ...(pRes.rows[0].settings || {}),
            ...(dto.settings || {}),
          };
          await query(
            `UPDATE exam_paper
             SET offering_id = $1,
                 starts_at = COALESCE($2::timestamptz, starts_at),
                 duration_min = COALESCE($3, duration_min),
                 max_marks = COALESCE($4::numeric, max_marks),
                 pass_marks = $5::numeric,
                 settings = $6::jsonb
             WHERE id = $7`,
            [
              offeringId,
              dto.starts_at || null,
              dto.duration_min ?? null,
              dto.max_marks !== undefined ? maxMarks : null,
              passMarks,
              JSON.stringify(mergedSettings),
              Number(pRes.rows[0].id),
            ]
          );
        } else {
          const newP = await query(
            `INSERT INTO exam_paper (exam_id, offering_id, starts_at, duration_min, max_marks, pass_marks, settings)
             VALUES ($1, $2, $3::timestamptz, $4, $5::numeric, $6::numeric, $7::jsonb)
             RETURNING id`,
            [
              Number(id),
              offeringId,
              dto.starts_at || null,
              dto.duration_min ?? 45,
              maxMarks,
              passMarks,
              JSON.stringify(defaultPaperSettings),
            ]
          );
          await query(`INSERT INTO paper_set (paper_id, label) VALUES ($1, $2)`, [
            Number(newP.rows[0].id),
            (dto.default_set_label || 'A').trim(),
          ]);
        }

        return this.getExamInTx(query, id);
      }

      const examIns = await query(
        `INSERT INTO exam (
           term_id, offering_id, name, category, scheme, mode, status,
           show_result_to_students, proctoring, requires_model_answer,
           created_by, assessment_id, paper_setter_id, question_paper_pattern_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING id::text`,
        [
          termId,
          offeringId,
          dto.name.trim(),
          dto.category || 'quiz',
          dto.scheme || 'regular',
          dto.mode || 'online',
          dto.status || 'draft',
          dto.show_result_to_students ?? true,
          dto.proctoring ?? true,
          dto.requires_model_answer ?? false,
          uid,
          assessmentId,
          paperSetterId,
          qppId,
        ]
      );
      const newExamId = examIns.rows[0].id;

      const paperIns = await query(
        `INSERT INTO exam_paper (exam_id, offering_id, starts_at, duration_min, max_marks, pass_marks, settings)
         VALUES ($1, $2, $3::timestamptz, $4, $5::numeric, $6::numeric, $7::jsonb)
         RETURNING id`,
        [
          Number(newExamId),
          offeringId,
          dto.starts_at || null,
          dto.duration_min ?? 45,
          maxMarks,
          passMarks,
          JSON.stringify(defaultPaperSettings),
        ]
      );

      await query(`INSERT INTO paper_set (paper_id, label) VALUES ($1, $2)`, [
        Number(paperIns.rows[0].id),
        (dto.default_set_label || 'A').trim(),
      ]);

      return this.getExamInTx(query, newExamId);
    });
  }

  async copyExam(id: string, dto: OeCopyExamDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const src = await query(`SELECT * FROM exam WHERE id = $1`, [Number(id)]);
      if (src.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Not Found', code: 'EXAM_NOT_FOUND', message: `Source exam '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const s = src.rows[0];
      const uid = user?.userId ? Number(user.userId) : null;
      const targetOfferingId = dto.offering_id ? Number(dto.offering_id) : s.offering_id ? Number(s.offering_id) : null;
      const targetTermId = dto.term_id ? Number(dto.term_id) : Number(s.term_id);
      const copyName = (dto.name && dto.name.trim()) || `${s.name} (Copy)`;

      const copiedExam = await query(
        `INSERT INTO exam (
           term_id, offering_id, name, category, scheme, mode, status,
           show_result_to_students, proctoring, requires_model_answer,
           created_by, assessment_id, paper_setter_id, question_paper_pattern_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, 'draft', $7, $8, $9, $10, $11, $12, $13)
         RETURNING id::text`,
        [
          targetTermId,
          targetOfferingId,
          copyName,
          s.category,
          s.scheme,
          s.mode,
          s.show_result_to_students,
          s.proctoring,
          s.requires_model_answer,
          uid,
          s.assessment_id,
          s.paper_setter_id,
          s.question_paper_pattern_id,
        ]
      );
      const newExamId = copiedExam.rows[0].id;

      const papers = await query(`SELECT * FROM exam_paper WHERE exam_id = $1 ORDER BY id ASC`, [Number(id)]);
      for (const p of papers.rows) {
        const newPaper = await query(
          `INSERT INTO exam_paper (exam_id, offering_id, starts_at, duration_min, max_marks, pass_marks, settings)
           VALUES ($1, $2, $3::timestamptz, $4, $5, $6, $7::jsonb)
           RETURNING id`,
          [
            Number(newExamId),
            targetOfferingId || Number(p.offering_id),
            dto.starts_at !== undefined ? dto.starts_at : p.starts_at,
            p.duration_min,
            p.max_marks,
            p.pass_marks,
            JSON.stringify(p.settings || {}),
          ]
        );

        const sets = await query(`SELECT * FROM paper_set WHERE paper_id = $1 ORDER BY id ASC`, [Number(p.id)]);
        for (const ps of sets.rows) {
          const newSet = await query(`INSERT INTO paper_set (paper_id, label) VALUES ($1, $2) RETURNING id`, [
            Number(newPaper.rows[0].id),
            ps.label,
          ]);
          await query(
            `INSERT INTO paper_question (set_id, question_id, seq, marks)
             SELECT $1, question_id, seq, marks
             FROM paper_question
             WHERE set_id = $2
             ORDER BY seq ASC`,
            [Number(newSet.rows[0].id), Number(ps.id)]
          );
        }
      }

      return this.getExamInTx(query, newExamId);
    });
  }

  async updateExamStatus(id: string, dto: OeUpdateExamStatusDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ex = await query(`SELECT id, status FROM exam WHERE id = $1`, [Number(id)]);
      if (ex.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Not Found', code: 'EXAM_NOT_FOUND', message: `Online exam '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (dto.status === 'published' || dto.status === 'live') {
        const qCnt = await query(
          `SELECT COUNT(*)::int AS cnt
           FROM paper_question pq
           JOIN paper_set ps ON ps.id = pq.set_id
           JOIN exam_paper ep ON ep.id = ps.paper_id
           WHERE ep.exam_id = $1`,
          [Number(id)]
        );
        if ((qCnt.rows[0]?.cnt || 0) === 0) {
          throw new HttpException(
            {
              title: 'Cannot Publish Empty Online Exam',
              code: 'EMPTY_EXAM_CANNOT_PUBLISH',
              message: 'Add at least one objective question to the exam paper before making it live or published.',
            },
            HttpStatus.CONFLICT
          );
        }
      }

      await query(
        `UPDATE exam
         SET status = COALESCE($1, status),
             show_result_to_students = COALESCE($2, show_result_to_students),
             proctoring = COALESCE($3, proctoring)
         WHERE id = $4`,
        [dto.status ?? null, dto.show_result_to_students ?? null, dto.proctoring ?? null, Number(id)]
      );
      return this.getExamInTx(query, id);
    });
  }

  async deleteExam(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const ex = await query(`SELECT id, status, name FROM exam WHERE id = $1`, [Number(id)]);
      if (ex.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Not Found', code: 'EXAM_NOT_FOUND', message: `Online exam '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (ex.rows[0].status === 'locked') {
        throw new HttpException(
          {
            title: 'Locked Exam Cannot Be Deleted',
            code: 'EXAM_LOCKED_CANNOT_DELETE',
            message: 'Unlock the online exam before deleting it.',
          },
          HttpStatus.CONFLICT
        );
      }

      // Clean up attempts referencing this exam's papers (proctor_event & question_score cascade on attempt delete)
      await query(
        `DELETE FROM exam_attempt
         WHERE paper_id IN (SELECT id FROM exam_paper WHERE exam_id = $1)`,
        [Number(id)]
      );
      await query(`DELETE FROM exam WHERE id = $1`, [Number(id)]);
      return { deleted: true, id: String(id) };
    });
  }

  // =========================================================================
  // 5. EXAM PAPERS & PAPER SETS + QUESTION PAPER PREVIEW
  // =========================================================================

  async listExamPapers(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const examId = q.exam_id && q.exam_id !== 'all' ? Number(q.exam_id) : null;
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;
      const search = q.search && String(q.search).trim() ? `%${String(q.search).trim()}%` : null;

      const whereSql = `
        WHERE ($1::bigint IS NULL OR ep.exam_id = $1)
          AND ($2::bigint IS NULL OR ep.offering_id = $2)
          AND ($3::text IS NULL OR e.name ILIKE $3 OR c.code ILIKE $3 OR c.title ILIKE $3)
      `;
      const params = [examId, offeringId, search];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM exam_paper ep
         JOIN exam e ON e.id = ep.exam_id
         JOIN course_offering co ON co.id = ep.offering_id
         JOIN course c ON c.id = co.course_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT ep.id::text, ep.exam_id::text, e.name AS exam_name, e.mode AS exam_mode,
                e.status AS exam_status, e.proctoring, e.show_result_to_students,
                ep.offering_id::text, c.id::text AS course_id, c.code AS course_code, c.title AS course_title,
                t.name AS term_name,
                ep.starts_at, ep.duration_min, ep.max_marks::text, ep.pass_marks::text, ep.settings,
                (SELECT COUNT(*)::int FROM paper_set ps WHERE ps.paper_id = ep.id) AS sets_count,
                (SELECT COUNT(*)::int
                 FROM paper_question pq
                 JOIN paper_set ps ON ps.id = pq.set_id
                 WHERE ps.paper_id = ep.id) AS questions_count
         FROM exam_paper ep
         JOIN exam e ON e.id = ep.exam_id
         JOIN term t ON t.id = e.term_id
         JOIN course_offering co ON co.id = ep.offering_id
         JOIN course c ON c.id = co.course_id
         ${whereSql}
         ORDER BY ep.id DESC
         LIMIT $4 OFFSET $5`,
        [...params, limit, offset]
      );

      const total = countRes.rows[0]?.total || 0;
      return {
        data: rowsRes.rows.map((r: any) => ({ ...r, starts_at_ist: this.formatIstDateTime(r.starts_at) })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async exportExamPapersCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listExamPapers({ ...q, page: 1, limit: 250 });
    const lines = [
      'paper_id,exam_id,exam_name,course_code,term_name,duration_min,max_marks,pass_marks,sets_count,questions_count,starts_at_ist',
    ];
    for (const r of listed.data) {
      lines.push(
        [
          r.id,
          r.exam_id,
          r.exam_name,
          r.course_code,
          r.term_name,
          r.duration_min,
          r.max_marks,
          r.pass_marks,
          r.sets_count,
          r.questions_count,
          r.starts_at_ist,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(query, 'online_exam_papers', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { ...exp, total: listed.data.length, csv };
    });
  }

  async getExamPaper(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT ep.id::text, ep.exam_id::text, e.name AS exam_name, e.mode AS exam_mode,
                e.status AS exam_status, e.proctoring, e.show_result_to_students,
                ep.offering_id::text, c.id::text AS course_id, c.code AS course_code, c.title AS course_title,
                t.name AS term_name,
                ep.starts_at, ep.duration_min, ep.max_marks::text, ep.pass_marks::text, ep.settings
         FROM exam_paper ep
         JOIN exam e ON e.id = ep.exam_id
         JOIN term t ON t.id = e.term_id
         JOIN course_offering co ON co.id = ep.offering_id
         JOIN course c ON c.id = co.course_id
         WHERE ep.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Paper Not Found', code: 'EXAM_PAPER_NOT_FOUND', message: `Exam paper '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const sets = await query(
        `SELECT ps.id::text, ps.paper_id::text, ps.label,
                (SELECT COUNT(*)::int FROM paper_question pq WHERE pq.set_id = ps.id) AS question_count
         FROM paper_set ps
         WHERE ps.paper_id = $1
         ORDER BY ps.id ASC`,
        [Number(id)]
      );
      return {
        ...res.rows[0],
        starts_at_ist: this.formatIstDateTime(res.rows[0].starts_at),
        paper_sets: sets.rows,
      };
    });
  }

  async upsertExamPaper(dto: OeUpsertExamPaperDto, id?: string) {
    const savedId = await this.tenantDb.execute(async ({ query }) => {
      const exCheck = await query(`SELECT id FROM exam WHERE id = $1`, [Number(dto.exam_id)]);
      if (exCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Not Found', code: 'EXAM_NOT_FOUND', message: `Exam '${dto.exam_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const offCheck = await query(`SELECT id FROM course_offering WHERE id = $1`, [Number(dto.offering_id)]);
      if (offCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${dto.offering_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const maxMarks = this.formatDecimal2(dto.max_marks, '20.00');
      const passMarks =
        dto.pass_marks !== undefined && dto.pass_marks !== null && String(dto.pass_marks) !== ''
          ? this.formatDecimal2(dto.pass_marks, '8.00')
          : null;

      if (id) {
        const cur = await query(`SELECT id, settings FROM exam_paper WHERE id = $1`, [Number(id)]);
        if (cur.rows.length === 0) {
          throw new HttpException(
            { title: 'Exam Paper Not Found', code: 'EXAM_PAPER_NOT_FOUND', message: `Exam paper '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        const mergedSettings = { ...(cur.rows[0].settings || {}), ...(dto.settings || {}) };
        await query(
          `UPDATE exam_paper
           SET exam_id = $1,
               offering_id = $2,
               starts_at = $3::timestamptz,
               duration_min = $4,
               max_marks = $5::numeric,
               pass_marks = $6::numeric,
               settings = $7::jsonb
           WHERE id = $8`,
          [
            Number(dto.exam_id),
            Number(dto.offering_id),
            dto.starts_at || null,
            dto.duration_min ?? 45,
            maxMarks,
            passMarks,
            JSON.stringify(mergedSettings),
            Number(id),
          ]
        );
        return id;
      }

      const ins = await query(
        `INSERT INTO exam_paper (exam_id, offering_id, starts_at, duration_min, max_marks, pass_marks, settings)
         VALUES ($1, $2, $3::timestamptz, $4, $5::numeric, $6::numeric, $7::jsonb)
         RETURNING id::text`,
        [
          Number(dto.exam_id),
          Number(dto.offering_id),
          dto.starts_at || null,
          dto.duration_min ?? 45,
          maxMarks,
          passMarks,
          JSON.stringify(dto.settings || {}),
        ]
      );
      await query(`INSERT INTO paper_set (paper_id, label) VALUES ($1, 'A')`, [Number(ins.rows[0].id)]);
      return ins.rows[0].id as string;
    });
    return this.getExamPaper(savedId);
  }

  async deleteExamPaper(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id FROM exam_paper WHERE id = $1`, [Number(id)]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Paper Not Found', code: 'EXAM_PAPER_NOT_FOUND', message: `Exam paper '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      await query(`DELETE FROM exam_attempt WHERE paper_id = $1`, [Number(id)]);
      await query(`DELETE FROM exam_paper WHERE id = $1`, [Number(id)]);
      return { deleted: true, id: String(id) };
    });
  }

  async createPaperSetForExam(examId: string, dto: OeCreatePaperSetDto) {
    return this.tenantDb.execute(async ({ query }) => {
      let paperId = dto.paper_id ? Number(dto.paper_id) : null;
      if (!paperId) {
        const pRes = await query(`SELECT id FROM exam_paper WHERE exam_id = $1 ORDER BY id ASC LIMIT 1`, [
          Number(examId),
        ]);
        if (pRes.rows.length === 0) {
          throw new HttpException(
            { title: 'Exam Paper Not Found', code: 'EXAM_PAPER_NOT_FOUND', message: `No paper found for exam '${examId}'.` },
            HttpStatus.NOT_FOUND
          );
        }
        paperId = Number(pRes.rows[0].id);
      }

      const ins = await query(
        `INSERT INTO paper_set (paper_id, label)
         VALUES ($1, $2)
         RETURNING id::text, paper_id::text, label`,
        [paperId, dto.label.trim()]
      );
      const newSetId = Number(ins.rows[0].id);

      if (dto.source_set_id) {
        const srcQs = await query(
          `SELECT question_id, seq, marks FROM paper_question WHERE set_id = $1 ORDER BY seq ASC`,
          [Number(dto.source_set_id)]
        );
        const rows = [...srcQs.rows];
        if (dto.shuffle_from_source && rows.length > 1) {
          rows.reverse();
        }
        for (let idx = 0; idx < rows.length; idx++) {
          await query(
            `INSERT INTO paper_question (set_id, question_id, seq, marks)
             VALUES ($1, $2, $3, $4)`,
            [newSetId, Number(rows[idx].question_id), idx + 1, rows[idx].marks]
          );
        }
      }

      return ins.rows[0];
    });
  }

  async previewExamQuestionPaper(examId: string, setId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const bloomMap = await this.getBloomLabelMapInTx(query);
      const exam = await this.getExamInTx(query, examId);
      const targetSet =
        (setId && exam.paper_sets.find((s: any) => String(s.id) === String(setId))) || exam.paper_sets[0] || null;

      let setQuestions: any[] = [];
      let allocatedScaled = 0n;
      const coBreakdown: Record<string, bigint> = {};
      const bloomBreakdown: Record<string, bigint> = {};

      if (targetSet) {
        const qRes = await query(
          `SELECT pq.set_id::text, pq.question_id::text, pq.seq, pq.marks::text,
                  qu.qtype, qu.body, qu.options, qu.answer_key, qu.explanation,
                  qu.bloom_level, qu.difficulty, qu.image_file_id::text, qu.image_px,
                  co.code AS co_code, co.statement AS co_statement,
                  pi.code AS pi_code, su.seq AS unit_seq, su.title AS unit_title
           FROM paper_question pq
           JOIN question qu ON qu.id = pq.question_id
           LEFT JOIN course_outcome co ON co.id = qu.co_id
           LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
           LEFT JOIN syllabus_unit su ON su.id = qu.unit_id
           WHERE pq.set_id = $1
           ORDER BY pq.seq ASC, pq.question_id ASC`,
          [Number(targetSet.id)]
        );
        setQuestions = qRes.rows.map((r: any) => {
          const mScaled = this.toScaledHundredths(r.marks, '0.00');
          allocatedScaled += mScaled;
          const coKey = r.co_code || 'Unmapped CO';
          coBreakdown[coKey] = (coBreakdown[coKey] || 0n) + mScaled;
          const bLabel = r.bloom_level ? bloomMap[r.bloom_level] || `L${r.bloom_level}` : 'Unmapped Bloom';
          bloomBreakdown[bLabel] = (bloomBreakdown[bLabel] || 0n) + mScaled;
          return {
            ...r,
            bloom_label: r.bloom_level ? bloomMap[r.bloom_level] || `L${r.bloom_level}` : null,
            shuffle_answers: Boolean(r.answer_key?.shuffle_answers ?? exam.primary_paper?.settings?.shuffle_answers),
          };
        });
      }

      return {
        exam_id: exam.id,
        exam_name: exam.name,
        category: exam.category,
        scheme: exam.scheme,
        mode: exam.mode,
        status: exam.status,
        proctoring: exam.proctoring,
        show_result_to_students: exam.show_result_to_students,
        course_code: exam.course_code,
        course_title: exam.course_title,
        term_name: exam.term_name,
        paper: exam.primary_paper,
        selected_set: targetSet,
        available_sets: exam.paper_sets,
        allocated_marks: this.fromScaledHundredths(allocatedScaled),
        question_count: setQuestions.length,
        co_marks_breakdown: Object.entries(coBreakdown).map(([co_code, sc]) => ({
          co_code,
          marks: this.fromScaledHundredths(sc),
        })),
        bloom_marks_breakdown: Object.entries(bloomBreakdown).map(([bloom_label, sc]) => ({
          bloom_label,
          marks: this.fromScaledHundredths(sc),
        })),
        questions: setQuestions,
      };
    });
  }

  // =========================================================================
  // 6. QUESTIONS & PAPER QUESTIONS (Single/Multi/TF/OneWord, OBE Updates, Import)
  // =========================================================================

  private normalizeQuestionOptionsAndKey(dto: OeUpsertQuestionDto) {
    let options = dto.options ?? null;
    let answerKey: Record<string, any> =
      dto.answer_key && typeof dto.answer_key === 'object' && !Array.isArray(dto.answer_key)
        ? { ...dto.answer_key }
        : dto.answer_key !== undefined && dto.answer_key !== null
        ? { correct: dto.answer_key }
        : {};

    if (dto.qtype === 'true_false') {
      if (!Array.isArray(options) || options.length === 0) {
        options = [
          { key: 'true', text: 'True' },
          { key: 'false', text: 'False' },
        ];
      }
      if (answerKey.correct !== undefined) {
        const s = String(answerKey.correct).trim().toLowerCase();
        answerKey.correct = s === 'true' || s === '1' || s === 't' || s === 'yes';
      }
    } else if (dto.qtype === 'mcq_single' || dto.qtype === 'mcq_multi') {
      if (!Array.isArray(options) || options.length < 2) {
        throw new HttpException(
          {
            title: 'MCQ Options Required',
            code: 'INVALID_MCQ_OPTIONS',
            message: 'Single-correct and multiple-correct questions require at least 2 options.',
          },
          HttpStatus.BAD_REQUEST
        );
      }
      if (dto.qtype === 'mcq_multi' && answerKey.correct !== undefined && !Array.isArray(answerKey.correct)) {
        answerKey.correct = String(answerKey.correct)
          .split(/[;|,]/)
          .map((x) => x.trim())
          .filter(Boolean);
      }
    } else if (dto.qtype === 'one_word') {
      options = null;
      if (answerKey.text === undefined && answerKey.correct !== undefined) {
        answerKey.text = String(answerKey.correct).trim();
      }
    }

    if (dto.shuffle_answers !== undefined) {
      answerKey.shuffle_answers = Boolean(dto.shuffle_answers);
    }

    return { options, answerKey };
  }

  async listQuestions(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const bloomMap = await this.getBloomLabelMapInTx(query);
      const { page, limit, offset } = this.parsePagination(q);

      const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;
      const coId = q.co_id && q.co_id !== 'all' ? Number(q.co_id) : null;
      const piId = q.pi_id && q.pi_id !== 'all' ? Number(q.pi_id) : null;
      const bloomLevel = q.bloom_level && q.bloom_level !== 'all' ? Number(q.bloom_level) : null;
      const qtype =
        q.qtype && q.qtype !== 'all' && (OE_QUESTION_TYPES as readonly string[]).includes(String(q.qtype))
          ? String(q.qtype)
          : null;
      const isActive = q.is_active === 'true' ? true : q.is_active === 'false' ? false : null;
      const search = q.search && String(q.search).trim() ? `%${String(q.search).trim()}%` : null;

      const whereSql = `
        WHERE ($1::bigint IS NULL OR qu.course_id = $1)
          AND ($2::bigint IS NULL OR qu.co_id = $2)
          AND ($3::bigint IS NULL OR qu.pi_id = $3)
          AND ($4::smallint IS NULL OR qu.bloom_level = $4)
          AND ($5::text IS NULL OR qu.qtype = $5)
          AND ($6::boolean IS NULL OR qu.is_active = $6)
          AND (
            $7::text IS NULL
            OR qu.body ILIKE $7
            OR c.code ILIKE $7
            OR c.title ILIKE $7
            OR COALESCE(co.code, '') ILIKE $7
            OR COALESCE(pi.code, '') ILIKE $7
          )
      `;
      const params = [courseId, coId, piId, bloomLevel, qtype, isActive, search];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM question qu
         JOIN course c ON c.id = qu.course_id
         LEFT JOIN course_outcome co ON co.id = qu.co_id
         LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT qu.id::text, qu.course_id::text, c.code AS course_code, c.title AS course_title,
                qu.unit_id::text, su.seq AS unit_seq, su.title AS unit_title,
                qu.co_id::text, co.code AS co_code,
                qu.pi_id::text, pi.code AS pi_code,
                qu.bloom_level, qu.qtype, qu.body, qu.options, qu.answer_key,
                qu.default_marks::text, qu.difficulty, qu.created_by::text,
                qu.explanation, qu.image_file_id::text, qu.image_px, qu.is_active,
                (SELECT COUNT(*)::int FROM paper_question pq WHERE pq.question_id = qu.id) AS paper_sets_count
         FROM question qu
         JOIN course c ON c.id = qu.course_id
         LEFT JOIN syllabus_unit su ON su.id = qu.unit_id
         LEFT JOIN course_outcome co ON co.id = qu.co_id
         LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
         ${whereSql}
         ORDER BY qu.id DESC
         LIMIT $8 OFFSET $9`,
        [...params, limit, offset]
      );

      const total = countRes.rows[0]?.total || 0;
      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          bloom_label: r.bloom_level ? bloomMap[r.bloom_level] || `L${r.bloom_level}` : null,
          shuffle_answers: Boolean(r.answer_key?.shuffle_answers),
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async exportQuestionsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listQuestions({ ...q, page: 1, limit: 250 });
    const lines = [
      'question_id,course_code,qtype,bloom_level,co_code,pi_code,default_marks,difficulty,shuffle_answers,is_active,body',
    ];
    for (const r of listed.data) {
      lines.push(
        [
          r.id,
          r.course_code,
          r.qtype,
          r.bloom_level,
          r.co_code,
          r.pi_code,
          r.default_marks,
          r.difficulty,
          r.shuffle_answers,
          r.is_active,
          r.body,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'online_exam_questions',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  getQuestionsImportTemplate(): string {
    return [
      'course_code,qtype,body,option_a,option_b,option_c,option_d,correct_answer,marks,bloom_level,co_code,pi_code,shuffle_answers,explanation',
      'CSE-201,mcq_single,"What is the worst-case height of an AVL tree with n nodes?",O(log n),O(n),O(n log n),O(1),A,2.00,2,CO1,1.1.1,true,"AVL balance factor bounds height by 1.44 log2(n+2)."',
      'CSE-201,mcq_multi,"Select all stable comparison-based sorting algorithms.",Merge Sort,Insertion Sort,Quick Sort,Heap Sort,A|B,3.00,4,CO1,1.1.1,true,"Merge Sort and Insertion Sort preserve relative order of equal keys."',
      'CSE-201,true_false,"Dijkstra\'s algorithm always produces shortest paths even with negative-weight edges.",True,False,,,false,1.00,2,CO1,,false,"Negative edge weights can invalidate greedy relaxation in Dijkstra\'s algorithm."',
      'CSE-201,one_word,"Name the tree traversal order that visits Left subtree, Root, then Right subtree.",,,,,Inorder,2.00,1,CO1,,false,"Inorder traversal of a BST yields keys in sorted non-decreasing order."',
    ].join('\n');
  }

  async importQuestionsCsv(dto: OeImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const errors: Array<{ row: number; field?: string; message: string }> = [];
      const createdIds: string[] = [];

      let targetSetId: number | null = dto.set_id ? Number(dto.set_id) : null;
      let targetCourseIdFromExam: number | null = dto.course_id ? Number(dto.course_id) : null;

      if (!targetSetId && dto.exam_id) {
        const setRes = await query(
          `SELECT ps.id AS set_id, co.course_id
           FROM paper_set ps
           JOIN exam_paper ep ON ep.id = ps.paper_id
           JOIN course_offering co ON co.id = ep.offering_id
           WHERE ep.exam_id = $1
           ORDER BY ps.id ASC
           LIMIT 1`,
          [Number(dto.exam_id)]
        );
        if (setRes.rows[0]) {
          targetSetId = Number(setRes.rows[0].set_id);
          if (!targetCourseIdFromExam) targetCourseIdFromExam = Number(setRes.rows[0].course_id);
        }
      } else if (targetSetId && !targetCourseIdFromExam) {
        const cRes = await query(
          `SELECT co.course_id
           FROM paper_set ps
           JOIN exam_paper ep ON ep.id = ps.paper_id
           JOIN course_offering co ON co.id = ep.offering_id
           WHERE ps.id = $1`,
          [targetSetId]
        );
        if (cRes.rows[0]) targetCourseIdFromExam = Number(cRes.rows[0].course_id);
      }

      let nextSeq = 1;
      if (targetSetId) {
        const seqRes = await query(`SELECT COALESCE(MAX(seq), 0)::int AS max_seq FROM paper_question WHERE set_id = $1`, [
          targetSetId,
        ]);
        nextSeq = Number(seqRes.rows[0]?.max_seq || 0) + 1;
      }

      let empId: number | null = null;
      if (user?.personId) {
        const empRes = await query(`SELECT id FROM employee WHERE person_id = $1 LIMIT 1`, [Number(user.personId)]);
        if (empRes.rows[0]?.id) empId = Number(empRes.rows[0].id);
      }

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNo = i + 2;

        let courseId: number | null = targetCourseIdFromExam;
        if (r.course_code) {
          const cLookup = await query(`SELECT id FROM course WHERE LOWER(code) = LOWER($1) LIMIT 1`, [r.course_code]);
          if (cLookup.rows.length === 0) {
            errors.push({ row: rowNo, field: 'course_code', message: `Course '${r.course_code}' not found.` });
            continue;
          }
          courseId = Number(cLookup.rows[0].id);
        }
        if (!courseId) {
          errors.push({ row: rowNo, field: 'course_code', message: 'course_code is required.' });
          continue;
        }

        const qtype = (r.qtype || '').trim().toLowerCase();
        if (!(OE_QUESTION_TYPES as readonly string[]).includes(qtype)) {
          errors.push({
            row: rowNo,
            field: 'qtype',
            message: `Invalid qtype '${r.qtype}'. Allowed: ${OE_QUESTION_TYPES.join(', ')}.`,
          });
          continue;
        }

        const body = (r.body || '').trim();
        if (!body) {
          errors.push({ row: rowNo, field: 'body', message: 'Question body is required.' });
          continue;
        }

        let marksStr = '1.00';
        try {
          marksStr = this.formatDecimal2(r.marks || r.default_marks || '1.00', '1.00');
          if (Number(marksStr) <= 0) throw new Error('Marks <= 0');
        } catch {
          errors.push({ row: rowNo, field: 'marks', message: `Invalid marks '${r.marks}'.` });
          continue;
        }

        let bloomLevel: number | null = null;
        if (r.bloom_level) {
          const bl = Number(r.bloom_level);
          if (!Number.isInteger(bl) || bl < 1 || bl > 6) {
            errors.push({ row: rowNo, field: 'bloom_level', message: `Bloom level '${r.bloom_level}' must be 1..6.` });
            continue;
          }
          bloomLevel = bl;
        }

        let coId: number | null = null;
        if (r.co_code) {
          const coRes = await query(
            `SELECT id FROM course_outcome WHERE course_id = $1 AND LOWER(code) = LOWER($2) LIMIT 1`,
            [courseId, r.co_code]
          );
          if (coRes.rows.length === 0) {
            errors.push({ row: rowNo, field: 'co_code', message: `CO '${r.co_code}' not found for course.` });
            continue;
          }
          coId = Number(coRes.rows[0].id);
        }

        let piId: number | null = null;
        if (r.pi_code) {
          const piRes = await query(`SELECT id FROM performance_indicator WHERE LOWER(code) = LOWER($1) LIMIT 1`, [
            r.pi_code,
          ]);
          if (piRes.rows.length === 0) {
            errors.push({ row: rowNo, field: 'pi_code', message: `PI '${r.pi_code}' not found.` });
            continue;
          }
          piId = Number(piRes.rows[0].id);
        }

        const shuffleAnswers = String(r.shuffle_answers || '').toLowerCase() === 'true';
        let options: any = null;
        let answerKey: Record<string, any> = { shuffle_answers: shuffleAnswers };
        const corr = (r.correct_answer || '').trim();

        if (qtype === 'mcq_single' || qtype === 'mcq_multi') {
          const opts: Array<{ key: string; text: string }> = [];
          if (r.option_a) opts.push({ key: 'A', text: r.option_a });
          if (r.option_b) opts.push({ key: 'B', text: r.option_b });
          if (r.option_c) opts.push({ key: 'C', text: r.option_c });
          if (r.option_d) opts.push({ key: 'D', text: r.option_d });
          if (opts.length < 2) {
            errors.push({ row: rowNo, field: 'option_a', message: 'MCQ requires at least option_a and option_b.' });
            continue;
          }
          if (!corr) {
            errors.push({ row: rowNo, field: 'correct_answer', message: 'correct_answer is required for MCQ.' });
            continue;
          }
          options = opts;
          if (qtype === 'mcq_single') {
            answerKey.correct = corr.toUpperCase();
          } else {
            answerKey.correct = corr
              .split(/[|;,]/)
              .map((s) => s.trim().toUpperCase())
              .filter(Boolean);
          }
        } else if (qtype === 'true_false') {
          options = [
            { key: 'true', text: 'True' },
            { key: 'false', text: 'False' },
          ];
          if (!corr) {
            errors.push({ row: rowNo, field: 'correct_answer', message: 'correct_answer (true/false) is required.' });
            continue;
          }
          answerKey.correct = ['true', '1', 't', 'yes'].includes(corr.toLowerCase());
        } else if (qtype === 'one_word') {
          if (!corr) {
            errors.push({ row: rowNo, field: 'correct_answer', message: 'correct_answer word/phrase is required.' });
            continue;
          }
          answerKey.text = corr;
        } else if (qtype === 'numeric') {
          if (!corr || Number.isNaN(Number(corr))) {
            errors.push({ row: rowNo, field: 'correct_answer', message: 'Numeric correct_answer is required.' });
            continue;
          }
          answerKey.numeric = Number(corr);
          answerKey.tolerance = 0;
        } else {
          answerKey.rubric = corr || r.explanation || 'Manual evaluation';
        }

        const qIns = await query(
          `INSERT INTO question (
             course_id, co_id, pi_id, bloom_level, qtype, body,
             options, answer_key, default_marks, difficulty, created_by, explanation, is_active
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9::numeric, 2, $10, $11, true)
           RETURNING id::text`,
          [
            courseId,
            coId,
            piId,
            bloomLevel,
            qtype,
            body,
            options ? JSON.stringify(options) : null,
            JSON.stringify(answerKey),
            marksStr,
            empId,
            r.explanation || null,
          ]
        );
        const qId = qIns.rows[0].id;
        createdIds.push(qId);

        if (targetSetId) {
          await query(
            `INSERT INTO paper_question (set_id, question_id, seq, marks)
             VALUES ($1, $2, $3, $4::numeric)
             ON CONFLICT (set_id, question_id) DO UPDATE SET marks = EXCLUDED.marks`,
            [targetSetId, Number(qId), nextSeq++, marksStr]
          );
        }
      }

      const importJobId = await this.recordImportJobInTx(
        query,
        'online_exam_questions',
        dto.csv,
        rows.length,
        createdIds.length,
        errors,
        user?.userId
      );

      return {
        import_job_id: importJobId,
        total_rows: rows.length,
        imported_rows: createdIds.length,
        error_count: errors.length,
        errors,
        created_question_ids: createdIds,
        attached_set_id: targetSetId ? String(targetSetId) : null,
      };
    });
  }

  async getQuestion(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const bloomMap = await this.getBloomLabelMapInTx(query);
      const res = await query(
        `SELECT qu.id::text, qu.course_id::text, c.code AS course_code, c.title AS course_title,
                qu.unit_id::text, qu.co_id::text, co.code AS co_code,
                qu.pi_id::text, pi.code AS pi_code,
                qu.bloom_level, qu.qtype, qu.body, qu.options, qu.answer_key,
                qu.default_marks::text, qu.difficulty, qu.created_by::text,
                qu.explanation, qu.image_file_id::text, qu.image_px, qu.is_active
         FROM question qu
         JOIN course c ON c.id = qu.course_id
         LEFT JOIN course_outcome co ON co.id = qu.co_id
         LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
         WHERE qu.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Question Not Found', code: 'QUESTION_NOT_FOUND', message: `Question '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return {
        ...res.rows[0],
        bloom_label: res.rows[0].bloom_level ? bloomMap[res.rows[0].bloom_level] : null,
        shuffle_answers: Boolean(res.rows[0].answer_key?.shuffle_answers),
      };
    });
  }

  async upsertQuestion(dto: OeUpsertQuestionDto, user?: any, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      let targetSetId = dto.set_id ? Number(dto.set_id) : null;
      let courseId = dto.course_id ? Number(dto.course_id) : null;

      if (!targetSetId && dto.exam_id) {
        const sRes = await query(
          `SELECT ps.id AS set_id, co.course_id
           FROM paper_set ps
           JOIN exam_paper ep ON ep.id = ps.paper_id
           JOIN course_offering co ON co.id = ep.offering_id
           WHERE ep.exam_id = $1
           ORDER BY ps.id ASC
           LIMIT 1`,
          [Number(dto.exam_id)]
        );
        if (sRes.rows[0]) {
          targetSetId = Number(sRes.rows[0].set_id);
          if (!courseId) courseId = Number(sRes.rows[0].course_id);
        }
      } else if (targetSetId && !courseId) {
        const sRes = await query(
          `SELECT co.course_id
           FROM paper_set ps
           JOIN exam_paper ep ON ep.id = ps.paper_id
           JOIN course_offering co ON co.id = ep.offering_id
           WHERE ps.id = $1`,
          [targetSetId]
        );
        if (sRes.rows[0]) courseId = Number(sRes.rows[0].course_id);
      }

      if (id && !courseId) {
        const exQ = await query(`SELECT course_id FROM question WHERE id = $1`, [Number(id)]);
        if (exQ.rows[0]) courseId = Number(exQ.rows[0].course_id);
      }

      if (!courseId) {
        throw new HttpException(
          { title: 'Course Required', code: 'COURSE_REQUIRED', message: 'course_id (or exam_id / set_id) is required.' },
          HttpStatus.BAD_REQUEST
        );
      }

      const cCheck = await query(`SELECT id FROM course WHERE id = $1`, [courseId]);
      if (cCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Not Found', code: 'COURSE_NOT_FOUND', message: `Course '${courseId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const { options, answerKey } = this.normalizeQuestionOptionsAndKey(dto);
      const defaultMarks = this.formatDecimal2(dto.default_marks ?? dto.paper_marks ?? '2.00', '2.00');
      const unitId = dto.unit_id ? Number(dto.unit_id) : null;
      const coId = dto.co_id ? Number(dto.co_id) : null;
      const piId = dto.pi_id ? Number(dto.pi_id) : null;
      const imageFileId = dto.image_file_id ? Number(dto.image_file_id) : null;

      let createdBy = dto.created_by ? Number(dto.created_by) : null;
      if (!createdBy && !id && user?.personId) {
        const empRes = await query(`SELECT id FROM employee WHERE person_id = $1 LIMIT 1`, [Number(user.personId)]);
        if (empRes.rows[0]?.id) createdBy = Number(empRes.rows[0].id);
      }

      let questionId = id ? String(id) : '';
      if (id) {
        const ex = await query(`SELECT id FROM question WHERE id = $1`, [Number(id)]);
        if (ex.rows.length === 0) {
          throw new HttpException(
            { title: 'Question Not Found', code: 'QUESTION_NOT_FOUND', message: `Question '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        await query(
          `UPDATE question
           SET course_id = $1,
               unit_id = $2,
               co_id = $3,
               pi_id = $4,
               bloom_level = $5,
               qtype = $6,
               body = $7,
               options = $8::jsonb,
               answer_key = $9::jsonb,
               default_marks = $10::numeric,
               difficulty = COALESCE($11, difficulty),
               explanation = $12,
               image_file_id = $13,
               image_px = $14::jsonb,
               is_active = COALESCE($15, is_active)
           WHERE id = $16`,
          [
            courseId,
            unitId,
            coId,
            piId,
            dto.bloom_level ?? null,
            dto.qtype,
            dto.body.trim(),
            options ? JSON.stringify(options) : null,
            JSON.stringify(answerKey),
            defaultMarks,
            dto.difficulty ?? null,
            dto.explanation ?? null,
            imageFileId,
            dto.image_px ? JSON.stringify(dto.image_px) : null,
            dto.is_active ?? null,
            Number(id),
          ]
        );
      } else {
        const ins = await query(
          `INSERT INTO question (
             course_id, unit_id, co_id, pi_id, bloom_level, qtype, body,
             options, answer_key, default_marks, difficulty, created_by,
             explanation, image_file_id, image_px, is_active
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::numeric, $11, $12, $13, $14, $15::jsonb, $16)
           RETURNING id::text`,
          [
            courseId,
            unitId,
            coId,
            piId,
            dto.bloom_level ?? null,
            dto.qtype,
            dto.body.trim(),
            options ? JSON.stringify(options) : null,
            JSON.stringify(answerKey),
            defaultMarks,
            dto.difficulty ?? 2,
            createdBy,
            dto.explanation ?? null,
            imageFileId,
            dto.image_px ? JSON.stringify(dto.image_px) : null,
            dto.is_active ?? true,
          ]
        );
        questionId = ins.rows[0].id;
      }

      if (targetSetId) {
        const seqRes = await query(`SELECT COALESCE(MAX(seq), 0)::int AS max_seq FROM paper_question WHERE set_id = $1`, [
          targetSetId,
        ]);
        const seq = dto.seq ?? Number(seqRes.rows[0]?.max_seq || 0) + 1;
        const pMarks = this.formatDecimal2(dto.paper_marks ?? defaultMarks, defaultMarks);
        await query(
          `INSERT INTO paper_question (set_id, question_id, seq, marks)
           VALUES ($1, $2, $3, $4::numeric)
           ON CONFLICT (set_id, question_id)
           DO UPDATE SET marks = EXCLUDED.marks, seq = COALESCE($5, paper_question.seq)`,
          [targetSetId, Number(questionId), seq, pMarks, dto.seq ?? null]
        );
      }

      const bloomMap = await this.getBloomLabelMapInTx(query);
      const out = await query(
        `SELECT qu.id::text, qu.course_id::text, qu.unit_id::text, qu.co_id::text, qu.pi_id::text,
                qu.bloom_level, qu.qtype, qu.body, qu.options, qu.answer_key,
                qu.default_marks::text, qu.difficulty, qu.explanation, qu.is_active
         FROM question qu WHERE qu.id = $1`,
        [Number(questionId)]
      );
      return {
        ...out.rows[0],
        bloom_label: out.rows[0].bloom_level ? bloomMap[out.rows[0].bloom_level] : null,
        shuffle_answers: Boolean(out.rows[0].answer_key?.shuffle_answers),
        attached_set_id: targetSetId ? String(targetSetId) : null,
      };
    });
  }

  async copyQuestion(id: string, dto: OeCopyQuestionDto = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const src = await query(`SELECT * FROM question WHERE id = $1`, [Number(id)]);
      if (src.rows.length === 0) {
        throw new HttpException(
          { title: 'Question Not Found', code: 'QUESTION_NOT_FOUND', message: `Question '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const q = src.rows[0];
      const targetCourseId = dto.target_course_id ? Number(dto.target_course_id) : Number(q.course_id);
      const copyBody = `${q.body} (Copy)`;
      const marks = dto.marks !== undefined && dto.marks !== null ? this.formatDecimal2(dto.marks) : q.default_marks;

      const ins = await query(
        `INSERT INTO question (
           course_id, unit_id, co_id, pi_id, bloom_level, qtype, body,
           options, answer_key, default_marks, difficulty, created_by,
           explanation, image_file_id, image_px, is_active
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::numeric, $11, $12, $13, $14, $15::jsonb, true)
         RETURNING id::text, course_id::text, qtype, body, default_marks::text, bloom_level, co_id::text, pi_id::text, answer_key`,
        [
          targetCourseId,
          targetCourseId === Number(q.course_id) ? q.unit_id : null,
          targetCourseId === Number(q.course_id) ? q.co_id : null,
          q.pi_id,
          q.bloom_level,
          q.qtype,
          copyBody,
          q.options ? JSON.stringify(q.options) : null,
          q.answer_key ? JSON.stringify(q.answer_key) : null,
          marks,
          q.difficulty,
          q.created_by,
          q.explanation,
          q.image_file_id,
          q.image_px ? JSON.stringify(q.image_px) : null,
        ]
      );

      if (dto.attach_to_set_id) {
        const setId = Number(dto.attach_to_set_id);
        const seqRes = await query(`SELECT COALESCE(MAX(seq), 0)::int AS max_seq FROM paper_question WHERE set_id = $1`, [
          setId,
        ]);
        await query(
          `INSERT INTO paper_question (set_id, question_id, seq, marks)
           VALUES ($1, $2, $3, $4::numeric)`,
          [setId, Number(ins.rows[0].id), Number(seqRes.rows[0]?.max_seq || 0) + 1, marks]
        );
      }

      return {
        ...ins.rows[0],
        attached_set_id: dto.attach_to_set_id ? String(dto.attach_to_set_id) : null,
      };
    });
  }

  async bulkUpdateQuestions(dto: OeBulkUpdateQuestionsDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ids = (dto.question_ids || []).map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0);
      if (ids.length === 0) {
        throw new HttpException(
          { title: 'No Questions Selected', code: 'NO_QUESTIONS_SELECTED', message: 'Provide at least one question_id.' },
          HttpStatus.BAD_REQUEST
        );
      }

      const formattedMarks = dto.marks !== undefined ? this.formatDecimal2(dto.marks) : null;

      if (dto.co_id !== undefined) {
        const coVal = dto.co_id === null || String(dto.co_id) === '' ? null : Number(dto.co_id);
        await query(`UPDATE question SET co_id = $1 WHERE id = ANY($2::bigint[])`, [coVal, ids]);
      }
      if (dto.bloom_level !== undefined) {
        const blVal = dto.bloom_level === null ? null : Number(dto.bloom_level);
        await query(`UPDATE question SET bloom_level = $1 WHERE id = ANY($2::bigint[])`, [blVal, ids]);
      }
      if (dto.pi_id !== undefined) {
        const piVal = dto.pi_id === null || String(dto.pi_id) === '' ? null : Number(dto.pi_id);
        await query(`UPDATE question SET pi_id = $1 WHERE id = ANY($2::bigint[])`, [piVal, ids]);
      }
      if (dto.is_active !== undefined) {
        await query(`UPDATE question SET is_active = $1 WHERE id = ANY($2::bigint[])`, [Boolean(dto.is_active), ids]);
      }
      if (dto.shuffle_answers !== undefined) {
        await query(
          `UPDATE question
           SET answer_key = COALESCE(answer_key, '{}'::jsonb) || jsonb_build_object('shuffle_answers', $1::boolean)
           WHERE id = ANY($2::bigint[])`,
          [Boolean(dto.shuffle_answers), ids]
        );
      }
      if (formattedMarks !== null) {
        await query(`UPDATE question SET default_marks = $1::numeric WHERE id = ANY($2::bigint[])`, [formattedMarks, ids]);
        if (dto.set_id) {
          await query(
            `UPDATE paper_question
             SET marks = $1::numeric
             WHERE set_id = $2 AND question_id = ANY($3::bigint[])`,
            [formattedMarks, Number(dto.set_id), ids]
          );
        }
      }

      if (dto.target_set_id) {
        const targetSetId = Number(dto.target_set_id);
        const setCheck = await query(`SELECT id FROM paper_set WHERE id = $1`, [targetSetId]);
        if (setCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Target Set Not Found', code: 'PAPER_SET_NOT_FOUND', message: `Set '${targetSetId}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        const seqRes = await query(`SELECT COALESCE(MAX(seq), 0)::int AS max_seq FROM paper_question WHERE set_id = $1`, [
          targetSetId,
        ]);
        let nextSeq = Number(seqRes.rows[0]?.max_seq || 0) + 1;
        for (const qId of ids) {
          const qRow = await query(`SELECT default_marks FROM question WHERE id = $1`, [qId]);
          if (qRow.rows[0]) {
            const m = formattedMarks ?? qRow.rows[0].default_marks;
            await query(
              `INSERT INTO paper_question (set_id, question_id, seq, marks)
               VALUES ($1, $2, $3, $4::numeric)
               ON CONFLICT (set_id, question_id) DO UPDATE SET marks = EXCLUDED.marks`,
              [targetSetId, qId, nextSeq++, m]
            );
            if (dto.set_id && Number(dto.set_id) !== targetSetId) {
              await query(`DELETE FROM paper_question WHERE set_id = $1 AND question_id = $2`, [
                Number(dto.set_id),
                qId,
              ]);
            }
          }
        }
      }

      return { updated_count: ids.length, question_ids: ids.map(String) };
    });
  }

  async deleteQuestion(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const ex = await query(`SELECT id FROM question WHERE id = $1`, [Number(id)]);
      if (ex.rows.length === 0) {
        throw new HttpException(
          { title: 'Question Not Found', code: 'QUESTION_NOT_FOUND', message: `Question '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const pubUsage = await query(
        `SELECT 1
         FROM paper_question pq
         JOIN paper_set ps ON ps.id = pq.set_id
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN exam e ON e.id = ep.exam_id
         WHERE pq.question_id = $1 AND e.status = 'published'
         LIMIT 1`,
        [Number(id)]
      );
      if (pubUsage.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Question Used in Published Paper',
            code: 'QUESTION_USED_IN_PUBLISHED_PAPER',
            message: 'Questions used in a published paper cannot be hard-deleted; deactivate instead.',
          },
          HttpStatus.CONFLICT
        );
      }

      const scoredUsage = await query(`SELECT 1 FROM question_score WHERE question_id = $1 LIMIT 1`, [Number(id)]);
      if (scoredUsage.rows.length > 0) {
        await query(`UPDATE question SET is_active = false WHERE id = $1`, [Number(id)]);
        return { deleted: false, deactivated: true, id: String(id) };
      }

      await query(`DELETE FROM paper_question WHERE question_id = $1`, [Number(id)]);
      await query(`DELETE FROM question WHERE id = $1`, [Number(id)]);
      return { deleted: true, id: String(id) };
    });
  }

  // ---- paper_question endpoints ----

  async listPaperQuestions(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const bloomMap = await this.getBloomLabelMapInTx(query);
      const { page, limit, offset } = this.parsePagination(q);
      const examId = q.exam_id && q.exam_id !== 'all' ? Number(q.exam_id) : null;
      const paperId = q.paper_id && q.paper_id !== 'all' ? Number(q.paper_id) : null;
      const setId = q.set_id && q.set_id !== 'all' ? Number(q.set_id) : null;
      const search = q.search && String(q.search).trim() ? `%${String(q.search).trim()}%` : null;

      const whereSql = `
        WHERE ($1::bigint IS NULL OR ep.exam_id = $1)
          AND ($2::bigint IS NULL OR ps.paper_id = $2)
          AND ($3::bigint IS NULL OR pq.set_id = $3)
          AND ($4::text IS NULL OR qu.body ILIKE $4 OR COALESCE(co.code, '') ILIKE $4)
      `;
      const params = [examId, paperId, setId, search];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM paper_question pq
         JOIN paper_set ps ON ps.id = pq.set_id
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN question qu ON qu.id = pq.question_id
         LEFT JOIN course_outcome co ON co.id = qu.co_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT pq.set_id::text, ps.label AS set_label, ps.paper_id::text,
                ep.exam_id::text, e.name AS exam_name,
                pq.question_id::text, pq.seq, pq.marks::text,
                qu.qtype, qu.body, qu.options, qu.answer_key, qu.explanation,
                qu.bloom_level, qu.co_id::text, co.code AS co_code,
                qu.pi_id::text, pi.code AS pi_code,
                qu.unit_id::text, su.seq AS unit_seq, su.title AS unit_title,
                qu.difficulty, qu.is_active
         FROM paper_question pq
         JOIN paper_set ps ON ps.id = pq.set_id
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN exam e ON e.id = ep.exam_id
         JOIN question qu ON qu.id = pq.question_id
         LEFT JOIN course_outcome co ON co.id = qu.co_id
         LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
         LEFT JOIN syllabus_unit su ON su.id = qu.unit_id
         ${whereSql}
         ORDER BY pq.set_id ASC, pq.seq ASC
         LIMIT $5 OFFSET $6`,
        [...params, limit, offset]
      );

      const total = countRes.rows[0]?.total || 0;
      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          bloom_label: r.bloom_level ? bloomMap[r.bloom_level] || `L${r.bloom_level}` : null,
          shuffle_answers: Boolean(r.answer_key?.shuffle_answers),
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async exportPaperQuestionsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listPaperQuestions({ ...q, page: 1, limit: 250 });
    const lines = ['set_id,set_label,exam_name,seq,question_id,qtype,marks,co_code,pi_code,bloom_level,shuffle_answers,body'];
    for (const r of listed.data) {
      lines.push(
        [
          r.set_id,
          r.set_label,
          r.exam_name,
          r.seq,
          r.question_id,
          r.qtype,
          r.marks,
          r.co_code,
          r.pi_code,
          r.bloom_level,
          r.shuffle_answers,
          r.body,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'online_exam_paper_questions',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  async getPaperQuestion(setId: string, questionId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT pq.set_id::text, ps.label AS set_label, pq.question_id::text, pq.seq, pq.marks::text,
                qu.qtype, qu.body, qu.options, qu.answer_key, qu.bloom_level, qu.co_id::text, qu.pi_id::text
         FROM paper_question pq
         JOIN paper_set ps ON ps.id = pq.set_id
         JOIN question qu ON qu.id = pq.question_id
         WHERE pq.set_id = $1 AND pq.question_id = $2`,
        [Number(setId), Number(questionId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Paper Question Not Found',
            code: 'PAPER_QUESTION_NOT_FOUND',
            message: `Question '${questionId}' is not in set '${setId}'.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async addPaperQuestions(dto: OeUpsertPaperQuestionDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const setId = Number(dto.set_id);
      const sCheck = await query(`SELECT id FROM paper_set WHERE id = $1`, [setId]);
      if (sCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Paper Set Not Found', code: 'PAPER_SET_NOT_FOUND', message: `Paper set '${dto.set_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const rawIds =
        Array.isArray(dto.question_ids) && dto.question_ids.length > 0
          ? dto.question_ids
          : dto.question_id !== undefined
          ? [dto.question_id]
          : [];
      const qIds = rawIds.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0);
      if (qIds.length === 0) {
        throw new HttpException(
          { title: 'Question Required', code: 'QUESTION_REQUIRED', message: 'Provide question_id or question_ids.' },
          HttpStatus.BAD_REQUEST
        );
      }

      const seqRes = await query(`SELECT COALESCE(MAX(seq), 0)::int AS max_seq FROM paper_question WHERE set_id = $1`, [
        setId,
      ]);
      let nextSeq = dto.seq ?? Number(seqRes.rows[0]?.max_seq || 0) + 1;
      const added: any[] = [];

      for (const qId of qIds) {
        const qCheck = await query(`SELECT id, default_marks FROM question WHERE id = $1`, [qId]);
        if (qCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Question Not Found', code: 'QUESTION_NOT_FOUND', message: `Question '${qId}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        const marks =
          dto.marks !== undefined ? this.formatDecimal2(dto.marks) : this.formatDecimal2(qCheck.rows[0].default_marks);
        const ins = await query(
          `INSERT INTO paper_question (set_id, question_id, seq, marks)
           VALUES ($1, $2, $3, $4::numeric)
           ON CONFLICT (set_id, question_id) DO UPDATE SET marks = EXCLUDED.marks, seq = EXCLUDED.seq
           RETURNING set_id::text, question_id::text, seq, marks::text`,
          [setId, qId, nextSeq++, marks]
        );
        added.push(ins.rows[0]);
      }

      return qIds.length === 1 ? added[0] : { added_count: added.length, items: added };
    });
  }

  async updatePaperQuestion(setId: string, questionId: string, dto: OeUpdatePaperQuestionDto) {
    const finalSetId = await this.tenantDb.execute(async ({ query }) => {
      const cur = await query(
        `SELECT set_id, question_id, seq, marks FROM paper_question WHERE set_id = $1 AND question_id = $2`,
        [Number(setId), Number(questionId)]
      );
      if (cur.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Paper Question Not Found',
            code: 'PAPER_QUESTION_NOT_FOUND',
            message: `Question '${questionId}' is not in set '${setId}'.`,
          },
          HttpStatus.NOT_FOUND
        );
      }

      const marks = dto.marks !== undefined ? this.formatDecimal2(dto.marks) : cur.rows[0].marks;
      const seq = dto.seq ?? cur.rows[0].seq;

      if (dto.target_set_id && Number(dto.target_set_id) !== Number(setId)) {
        const targetSetId = Number(dto.target_set_id);
        await query(
          `INSERT INTO paper_question (set_id, question_id, seq, marks)
           VALUES ($1, $2, $3, $4::numeric)
           ON CONFLICT (set_id, question_id) DO UPDATE SET seq = EXCLUDED.seq, marks = EXCLUDED.marks`,
          [targetSetId, Number(questionId), seq, marks]
        );
        await query(`DELETE FROM paper_question WHERE set_id = $1 AND question_id = $2`, [
          Number(setId),
          Number(questionId),
        ]);
        return String(targetSetId);
      }

      await query(
        `UPDATE paper_question
         SET seq = $1, marks = $2::numeric
         WHERE set_id = $3 AND question_id = $4`,
        [seq, marks, Number(setId), Number(questionId)]
      );
      return setId;
    });
    return this.getPaperQuestion(finalSetId, questionId);
  }

  async bulkDeletePaperQuestions(dto: OeBulkDeletePaperQuestionsDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ids = (dto.question_ids || []).map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0);
      if (ids.length === 0) {
        return { deleted_count: 0 };
      }
      const res = await query(
        `DELETE FROM paper_question
         WHERE set_id = $1 AND question_id = ANY($2::bigint[])
         RETURNING question_id::text`,
        [Number(dto.set_id), ids]
      );
      return { deleted_count: res.rows.length, set_id: String(dto.set_id) };
    });
  }

  async removePaperQuestion(setId: string, questionId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `DELETE FROM paper_question WHERE set_id = $1 AND question_id = $2 RETURNING set_id::text, question_id::text`,
        [Number(setId), Number(questionId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Paper Question Not Found',
            code: 'PAPER_QUESTION_NOT_FOUND',
            message: `Question '${questionId}' not found in set '${setId}'.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, set_id: String(setId), question_id: String(questionId) };
    });
  }

  // =========================================================================
  // 7. EXAM ASSIGNMENTS & ENHANCED ASSIGN EXAM DASHBOARD (ERP ID & PRN)
  // =========================================================================

  async listExamAssignments(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const examId = q.exam_id && q.exam_id !== 'all' ? Number(q.exam_id) : null;
      const sectionId = q.section_id && q.section_id !== 'all' ? Number(q.section_id) : null;
      const studentId = q.student_id && q.student_id !== 'all' ? Number(q.student_id) : null;
      const category = q.category && q.category !== 'all' ? String(q.category) : null;
      const search = q.search && String(q.search).trim() ? `%${String(q.search).trim()}%` : null;

      const whereSql = `
        WHERE ($1::bigint IS NULL OR ea.exam_id = $1)
          AND ($2::bigint IS NULL OR ea.section_id = $2)
          AND ($3::bigint IS NULL OR ea.student_id = $3)
          AND ($4::text IS NULL OR e.category = $4)
          AND (
            $5::text IS NULL
            OR e.name ILIKE $5
            OR COALESCE(sec.name, '') ILIKE $5
            OR COALESCE(st.erp_id, '') ILIKE $5
            OR COALESCE(st.prn, '') ILIKE $5
            OR COALESCE(st.roll_no, '') ILIKE $5
            OR COALESCE(st.admission_no, '') ILIKE $5
            OR COALESCE(p.first_name || ' ' || COALESCE(p.last_name, ''), '') ILIKE $5
          )
      `;
      const params = [examId, sectionId, studentId, category, search];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM exam_assignment ea
         JOIN exam e ON e.id = ea.exam_id
         LEFT JOIN section sec ON sec.id = ea.section_id
         LEFT JOIN student st ON st.id = ea.student_id
         LEFT JOIN person p ON p.id = st.person_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT ea.id::text, ea.exam_id::text, e.name AS exam_name, e.category AS exam_category,
                e.status AS exam_status, e.proctoring,
                c.code AS course_code, c.title AS course_title,
                ea.student_id::text,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                st.admission_no, st.roll_no,
                CASE WHEN st.id IS NOT NULL THEN COALESCE(st.erp_id, 'ERP-' || st.id::text) ELSE NULL END AS erp_id,
                CASE WHEN st.id IS NOT NULL THEN COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) ELSE NULL END AS prn,
                ea.section_id::text, sec.name AS section_name,
                ea.opens_at, ea.closes_at
         FROM exam_assignment ea
         JOIN exam e ON e.id = ea.exam_id
         LEFT JOIN course_offering co ON co.id = e.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN section sec ON sec.id = ea.section_id
         LEFT JOIN student st ON st.id = ea.student_id
         LEFT JOIN person p ON p.id = st.person_id
         ${whereSql}
         ORDER BY ea.id DESC
         LIMIT $6 OFFSET $7`,
        [...params, limit, offset]
      );

      const total = countRes.rows[0]?.total || 0;
      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          target_kind: r.student_id ? 'student' : 'section',
          is_remedial: r.exam_category === 'assignment' || /remedial/i.test(r.exam_name || ''),
          opens_at_ist: this.formatIstDateTime(r.opens_at),
          closes_at_ist: this.formatIstDateTime(r.closes_at),
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async exportExamAssignmentsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listExamAssignments({ ...q, page: 1, limit: 250 });
    const lines = [
      'assignment_id,exam_id,exam_name,course_code,target_kind,section_name,student_name,erp_id,prn,roll_no,opens_at_ist,closes_at_ist',
    ];
    for (const r of listed.data) {
      lines.push(
        [
          r.id,
          r.exam_id,
          r.exam_name,
          r.course_code,
          r.target_kind,
          r.section_name,
          r.student_name,
          r.erp_id,
          r.prn,
          r.roll_no,
          r.opens_at_ist,
          r.closes_at_ist,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'online_exam_assignments',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  getExamAssignmentsImportTemplate(): string {
    return [
      'exam_id,erp_id,prn,section_name,opens_at,closes_at',
      '1,ERP-101,PRN20260001,,2026-12-14T00:00:00Z,2026-12-31T23:59:59Z',
      '1,,,Division A,2026-12-14T00:00:00Z,2026-12-31T23:59:59Z',
    ].join('\n');
  }

  async importExamAssignmentsCsv(dto: OeImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let importedCount = 0;

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNo = i + 2;
        const examId = Number(r.exam_id || dto.exam_id || 0);
        if (!examId) {
          errors.push({ row: rowNo, field: 'exam_id', message: 'exam_id is required.' });
          continue;
        }
        const exCheck = await query(`SELECT id FROM exam WHERE id = $1`, [examId]);
        if (exCheck.rows.length === 0) {
          errors.push({ row: rowNo, field: 'exam_id', message: `Exam '${examId}' not found.` });
          continue;
        }

        let studentId: number | null = null;
        let sectionId: number | null = null;

        if (r.erp_id || r.prn || r.admission_no || r.roll_no) {
          const ident = (r.erp_id || r.prn || r.admission_no || r.roll_no).trim();
          const stRes = await query(
            `SELECT id FROM student
             WHERE LOWER(COALESCE(erp_id, '')) = LOWER($1)
                OR LOWER(COALESCE(prn, '')) = LOWER($1)
                OR LOWER(COALESCE(admission_no, '')) = LOWER($1)
                OR LOWER(COALESCE(roll_no, '')) = LOWER($1)
             LIMIT 1`,
            [ident]
          );
          if (stRes.rows.length === 0) {
            errors.push({ row: rowNo, field: 'erp_id', message: `Student matching '${ident}' not found.` });
            continue;
          }
          studentId = Number(stRes.rows[0].id);
        } else if (r.section_name) {
          const secRes = await query(`SELECT id FROM section WHERE LOWER(name) = LOWER($1) LIMIT 1`, [
            r.section_name.trim(),
          ]);
          if (secRes.rows.length === 0) {
            errors.push({ row: rowNo, field: 'section_name', message: `Section '${r.section_name}' not found.` });
            continue;
          }
          sectionId = Number(secRes.rows[0].id);
        } else {
          errors.push({
            row: rowNo,
            field: 'erp_id',
            message: 'Provide either erp_id / prn / admission_no or section_name.',
          });
          continue;
        }

        await query(
          `INSERT INTO exam_assignment (exam_id, student_id, section_id, opens_at, closes_at)
           VALUES ($1, $2, $3, $4::timestamptz, $5::timestamptz)`,
          [examId, studentId, sectionId, r.opens_at || null, r.closes_at || null]
        );
        importedCount++;
      }

      const jobId = await this.recordImportJobInTx(
        query,
        'exam_assignment',
        dto.csv,
        rows.length,
        importedCount,
        errors,
        user?.userId
      );
      return {
        import_job_id: jobId,
        total_rows: rows.length,
        imported_rows: importedCount,
        error_count: errors.length,
        errors,
      };
    });
  }

  async getExamAssignment(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT ea.id::text, ea.exam_id::text, e.name AS exam_name,
                ea.student_id::text, ea.section_id::text, sec.name AS section_name,
                st.admission_no, st.roll_no,
                CASE WHEN st.id IS NOT NULL THEN COALESCE(st.erp_id, 'ERP-' || st.id::text) ELSE NULL END AS erp_id,
                CASE WHEN st.id IS NOT NULL THEN COALESCE(st.prn, st.enrollment_no) ELSE NULL END AS prn,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                ea.opens_at, ea.closes_at
         FROM exam_assignment ea
         JOIN exam e ON e.id = ea.exam_id
         LEFT JOIN section sec ON sec.id = ea.section_id
         LEFT JOIN student st ON st.id = ea.student_id
         LEFT JOIN person p ON p.id = st.person_id
         WHERE ea.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Assignment Not Found', code: 'EXAM_ASSIGNMENT_NOT_FOUND', message: `Assignment '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return {
        ...res.rows[0],
        opens_at_ist: this.formatIstDateTime(res.rows[0].opens_at),
        closes_at_ist: this.formatIstDateTime(res.rows[0].closes_at),
      };
    });
  }

  async upsertExamAssignment(dto: OeUpsertExamAssignmentDto, id?: string) {
    const resObj = await this.tenantDb.execute(async ({ query }) => {
      const examId = Number(dto.exam_id);
      const exCheck = await query(`SELECT id FROM exam WHERE id = $1`, [examId]);
      if (exCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Not Found', code: 'EXAM_NOT_FOUND', message: `Exam '${dto.exam_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      if (id) {
        const cur = await query(`SELECT id, student_id, section_id FROM exam_assignment WHERE id = $1`, [Number(id)]);
        if (cur.rows.length === 0) {
          throw new HttpException(
            {
              title: 'Exam Assignment Not Found',
              code: 'EXAM_ASSIGNMENT_NOT_FOUND',
              message: `Assignment '${id}' not found.`,
            },
            HttpStatus.NOT_FOUND
          );
        }
        const stuId =
          dto.student_id !== undefined ? (dto.student_id ? Number(dto.student_id) : null) : cur.rows[0].student_id;
        const secId =
          dto.section_id !== undefined ? (dto.section_id ? Number(dto.section_id) : null) : cur.rows[0].section_id;
        if (!stuId && !secId) {
          throw new HttpException(
            {
              title: 'Assignment Target Required',
              code: 'ASSIGNMENT_TARGET_REQUIRED',
              message: 'Either student_id or section_id is required.',
            },
            HttpStatus.BAD_REQUEST
          );
        }
        await query(
          `UPDATE exam_assignment
           SET exam_id = $1, student_id = $2, section_id = $3, opens_at = $4::timestamptz, closes_at = $5::timestamptz
           WHERE id = $6`,
          [examId, stuId, secId, dto.opens_at || null, dto.closes_at || null, Number(id)]
        );
        return { singleId: id, created: [id] };
      }

      const studentIds = [
        ...(dto.student_id ? [Number(dto.student_id)] : []),
        ...((dto.student_ids || []).map((x) => Number(x))),
      ].filter((n) => Number.isFinite(n) && n > 0);

      const sectionIds = [
        ...(dto.section_id ? [Number(dto.section_id)] : []),
        ...((dto.section_ids || []).map((x) => Number(x))),
      ].filter((n) => Number.isFinite(n) && n > 0);

      if (studentIds.length === 0 && sectionIds.length === 0) {
        throw new HttpException(
          {
            title: 'Assignment Target Required',
            code: 'ASSIGNMENT_TARGET_REQUIRED',
            message: 'Provide at least one student_id / student_ids or section_id / section_ids.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const created: any[] = [];
      for (const secId of Array.from(new Set(sectionIds))) {
        const secCheck = await query(`SELECT id FROM section WHERE id = $1`, [secId]);
        if (secCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Section Not Found', code: 'SECTION_NOT_FOUND', message: `Section '${secId}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        const dup = await query(
          `SELECT id::text FROM exam_assignment WHERE exam_id = $1 AND section_id = $2 AND student_id IS NULL LIMIT 1`,
          [examId, secId]
        );
        if (dup.rows[0]) {
          await query(
            `UPDATE exam_assignment SET opens_at = COALESCE($1::timestamptz, opens_at), closes_at = COALESCE($2::timestamptz, closes_at) WHERE id = $3`,
            [dto.opens_at || null, dto.closes_at || null, Number(dup.rows[0].id)]
          );
          created.push(dup.rows[0].id);
        } else {
          const ins = await query(
            `INSERT INTO exam_assignment (exam_id, section_id, opens_at, closes_at)
             VALUES ($1, $2, $3::timestamptz, $4::timestamptz) RETURNING id::text`,
            [examId, secId, dto.opens_at || null, dto.closes_at || null]
          );
          created.push(ins.rows[0].id);
        }
      }

      for (const stuId of Array.from(new Set(studentIds))) {
        const stCheck = await query(`SELECT id FROM student WHERE id = $1`, [stuId]);
        if (stCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: `Student '${stuId}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        const dup = await query(
          `SELECT id::text FROM exam_assignment WHERE exam_id = $1 AND student_id = $2 LIMIT 1`,
          [examId, stuId]
        );
        if (dup.rows[0]) {
          await query(
            `UPDATE exam_assignment SET opens_at = COALESCE($1::timestamptz, opens_at), closes_at = COALESCE($2::timestamptz, closes_at) WHERE id = $3`,
            [dto.opens_at || null, dto.closes_at || null, Number(dup.rows[0].id)]
          );
          created.push(dup.rows[0].id);
        } else {
          const ins = await query(
            `INSERT INTO exam_assignment (exam_id, student_id, opens_at, closes_at)
             VALUES ($1, $2, $3::timestamptz, $4::timestamptz) RETURNING id::text`,
            [examId, stuId, dto.opens_at || null, dto.closes_at || null]
          );
          created.push(ins.rows[0].id);
        }
      }

      if (created.length === 1) {
        return { singleId: created[0] as string, created };
      }
      return { singleId: null, created };
    });
    if (resObj.singleId) {
      return this.getExamAssignment(resObj.singleId);
    }
    return { assigned_count: resObj.created.length, assignment_ids: resObj.created };
  }

  async deleteExamAssignment(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM exam_assignment WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Assignment Not Found', code: 'EXAM_ASSIGNMENT_NOT_FOUND', message: `Assignment '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  /**
   * Enhanced Assign Exam Dashboard with Student Summary, Search, ERP ID & PRN Visibility, and Proctoring Summary.
   */
  async getAssignExamDashboard(examId: string, q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const exam = await this.getExamInTx(query, examId);
      const paperId = exam.primary_paper?.id ? Number(exam.primary_paper.id) : null;
      const search = q.search && String(q.search).trim() ? `%${String(q.search).trim()}%` : null;
      const statusFilter = q.attempt_status && q.attempt_status !== 'all' ? String(q.attempt_status) : null;
      const sectionFilter = q.section_id && q.section_id !== 'all' ? Number(q.section_id) : null;

      // Resolve all assigned students (via direct exam_assignment.student_id OR section_id -> student_enrollment, plus any existing attempt)
      const rosterRes = await query(
        `WITH assigned_pool AS (
           SELECT ea.student_id, ea.section_id AS assigned_section_id, ea.opens_at, ea.closes_at, 'direct'::text AS assign_via
           FROM exam_assignment ea
           WHERE ea.exam_id = $1 AND ea.student_id IS NOT NULL
           UNION ALL
           SELECT se.student_id, ea.section_id AS assigned_section_id, ea.opens_at, ea.closes_at, 'section'::text AS assign_via
           FROM exam_assignment ea
           JOIN student_enrollment se ON se.section_id = ea.section_id AND se.status = 'active'
           WHERE ea.exam_id = $1 AND ea.section_id IS NOT NULL
           UNION ALL
           SELECT att.student_id, NULL::bigint AS assigned_section_id, NULL::timestamptz, NULL::timestamptz, 'attempt'::text AS assign_via
           FROM exam_attempt att
           WHERE $2::bigint IS NOT NULL AND att.paper_id = $2
         ),
         dedup_students AS (
           SELECT DISTINCT ON (student_id)
             student_id, assigned_section_id, opens_at, closes_at, assign_via
           FROM assigned_pool
           WHERE student_id IS NOT NULL
           ORDER BY student_id, CASE assign_via WHEN 'direct' THEN 1 WHEN 'section' THEN 2 ELSE 3 END
         )
         SELECT st.id::text AS student_id,
                st.admission_no,
                st.roll_no,
                COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
                COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                p.email::text AS email,
                COALESCE(ds.assigned_section_id, se_latest.section_id)::text AS section_id,
                sec.name AS section_name,
                ds.assign_via,
                ds.opens_at,
                ds.closes_at,
                att.id::text AS attempt_id,
                COALESCE(att.status, 'not_started') AS attempt_status,
                att.started_at,
                att.submitted_at,
                att.total_marks::text,
                ps.label AS set_label,
                COALESCE(pe_agg.proctor_events_count, 0)::int AS proctor_events_count,
                COALESCE(pe_agg.tab_switches, 0)::int AS tab_switches,
                COALESCE(pe_agg.fullscreen_exits, 0)::int AS fullscreen_exits,
                COALESCE(pe_agg.face_alerts, 0)::int AS face_alerts,
                COALESCE(pe_agg.snapshots, 0)::int AS snapshots
         FROM dedup_students ds
         JOIN student st ON st.id = ds.student_id
         JOIN person p ON p.id = st.person_id
         LEFT JOIN LATERAL (
           SELECT section_id FROM student_enrollment WHERE student_id = st.id ORDER BY id DESC LIMIT 1
         ) se_latest ON true
         LEFT JOIN section sec ON sec.id = COALESCE(ds.assigned_section_id, se_latest.section_id)
         LEFT JOIN exam_attempt att ON ($2::bigint IS NOT NULL AND att.paper_id = $2 AND att.student_id = st.id)
         LEFT JOIN paper_set ps ON ps.id = att.set_id
         LEFT JOIN LATERAL (
           SELECT
             COUNT(*)::int AS proctor_events_count,
             COUNT(*) FILTER (WHERE kind = 'tab_switch')::int AS tab_switches,
             COUNT(*) FILTER (WHERE kind = 'fullscreen_exit')::int AS fullscreen_exits,
             COUNT(*) FILTER (WHERE kind IN ('face_missing', 'multiple_faces'))::int AS face_alerts,
             COUNT(*) FILTER (WHERE kind = 'snapshot')::int AS snapshots
           FROM proctor_event pe
           WHERE att.id IS NOT NULL AND pe.attempt_id = att.id
         ) pe_agg ON true
         WHERE ($3::bigint IS NULL OR COALESCE(ds.assigned_section_id, se_latest.section_id) = $3)
           AND ($4::text IS NULL OR COALESCE(att.status, 'not_started') = $4)
           AND (
             $5::text IS NULL
             OR TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ILIKE $5
             OR COALESCE(st.erp_id, 'ERP-' || st.id::text) ILIKE $5
             OR COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) ILIKE $5
             OR COALESCE(st.roll_no, '') ILIKE $5
             OR COALESCE(st.admission_no, '') ILIKE $5
           )
         ORDER BY st.roll_no ASC NULLS LAST, st.id ASC`,
        [Number(examId), paperId, sectionFilter, statusFilter, search]
      );

      const students = rosterRes.rows.map((r: any) => ({
        ...r,
        opens_at_ist: this.formatIstDateTime(r.opens_at),
        closes_at_ist: this.formatIstDateTime(r.closes_at),
        started_at_ist: this.formatIstDateTime(r.started_at),
        submitted_at_ist: this.formatIstDateTime(r.submitted_at),
      }));

      const summary = {
        total_assigned_students: students.length,
        not_started_count: students.filter((s: any) => s.attempt_status === 'not_started' || s.attempt_status === 'assigned').length,
        in_progress_count: students.filter((s: any) => s.attempt_status === 'in_progress').length,
        submitted_or_graded_count: students.filter((s: any) => s.attempt_status === 'submitted' || s.attempt_status === 'graded').length,
        absent_count: students.filter((s: any) => s.attempt_status === 'absent').length,
        proctor_flagged_students: students.filter((s: any) => s.proctor_events_count > 0).length,
        total_proctor_events: students.reduce((acc: number, s: any) => acc + Number(s.proctor_events_count || 0), 0),
      };

      return {
        exam_id: exam.id,
        exam_name: exam.name,
        course_code: exam.course_code,
        course_title: exam.course_title,
        term_name: exam.term_name,
        proctoring_enabled: exam.proctoring,
        proctoring_policy_note: 'Proctoring events are logged for faculty review and never auto-fail a student.',
        proctoring_config: exam.primary_paper?.settings?.proctoring_config || {},
        assignment_rules: exam.assignments,
        student_summary: summary,
        students,
      };
    });
  }

  // =========================================================================
  // 8. SETTINGS, SCREEN PREFERENCES & EDITABLE DOCUMENT TEMPLATES / PDF PRINT
  // =========================================================================

  private defaultSettings() {
    return {
      default_duration_min: 45,
      default_pass_percentage: '40.00',
      default_proctoring: true,
      default_show_result_to_students: true,
      default_shuffle_questions: true,
      default_shuffle_answers: true,
      snapshot_interval_sec: 120,
    };
  }

  async ensureDefaultTemplateInTx(query: any, userId?: number | null) {
    const res = await query(
      `SELECT *
       FROM document_template
       WHERE module_code = 'online_exam' AND is_active = true
       ORDER BY is_default DESC, id ASC
       LIMIT 1`
    );
    if (res.rows.length > 0) return res.rows[0];

    const ins = await query(
      `INSERT INTO document_template (
         module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
       )
       VALUES (
         'online_exam', 'question_paper', 'Official Online Exam Question Paper & Result Analysis Dossier',
         'A4', 'portrait',
         jsonb_build_object(
           'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3><p style="font-size:12px;color:#5D676E;">{{report_meta}}</p></header>',
           'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Online Exams | Printed {{printed_timestamp}}</footer>'
         ),
         '<div>{{summary_html}}<hr style="margin:12px 0;"/>{{content_html}}</div>',
         ARRAY['institute_name','institute_code','report_title','report_meta','summary_html','content_html','printed_timestamp'],
         true, true, $1
       )
       RETURNING *`,
      [userId || null]
    );
    return ins.rows[0];
  }

  async getSettingsBundle(user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      await this.ensureDefaultTemplateInTx(query, uid);
      const bloomLevels = await this.ensureBloomLookupsInTx(query);

      const genRes = await query(
        `SELECT value, updated_at FROM module_setting WHERE module_code = 'online_exam' AND key = 'general_settings'`
      );
      const templatesRes = await query(
        `SELECT id::text, name, kind, page_size, orientation, layout, body_html, parameters, is_default
         FROM document_template
         WHERE module_code = 'online_exam' AND is_active = true
         ORDER BY is_default DESC, id ASC`
      );

      let preferences: any[] = [];
      if (uid) {
        const prefRes = await query(
          `SELECT screen, columns, filters, page_size
           FROM user_screen_preference
           WHERE user_id = $1 AND screen LIKE 'online_exam.%'`,
          [uid]
        );
        preferences = prefRes.rows;
      }

      return {
        general_settings: {
          ...this.defaultSettings(),
          ...(genRes.rows[0]?.value || {}),
        },
        updated_at_ist: this.formatIstDateTime(genRes.rows[0]?.updated_at),
        bloom_master: bloomLevels,
        templates: templatesRes.rows,
        screen_preferences: preferences,
      };
    });
  }

  async updateSettings(dto: OeUpdateSettingsDto, user?: any) {
    await this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const curRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'online_exam' AND key = 'general_settings'`
      );
      const merged = {
        ...this.defaultSettings(),
        ...(curRes.rows[0]?.value || {}),
        ...(dto.default_duration_min !== undefined ? { default_duration_min: dto.default_duration_min } : {}),
        ...(dto.default_pass_percentage !== undefined
          ? { default_pass_percentage: this.formatDecimal2(dto.default_pass_percentage, '40.00') }
          : {}),
        ...(dto.default_proctoring !== undefined ? { default_proctoring: dto.default_proctoring } : {}),
        ...(dto.default_show_result_to_students !== undefined
          ? { default_show_result_to_students: dto.default_show_result_to_students }
          : {}),
        ...(dto.default_shuffle_questions !== undefined
          ? { default_shuffle_questions: dto.default_shuffle_questions }
          : {}),
        ...(dto.default_shuffle_answers !== undefined
          ? { default_shuffle_answers: dto.default_shuffle_answers }
          : {}),
        ...(dto.snapshot_interval_sec !== undefined ? { snapshot_interval_sec: dto.snapshot_interval_sec } : {}),
      };

      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('online_exam', 'general_settings', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(merged), uid]
      );
    });
    return this.getSettingsBundle(user);
  }

  async saveScreenPreference(dto: OeSaveScreenPreferenceDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (!user?.userId) {
        throw new HttpException(
          { title: 'User Required', code: 'USER_REQUIRED', message: 'Authenticated user required.' },
          HttpStatus.UNAUTHORIZED
        );
      }
      const screen = dto.screen.startsWith('online_exam.') ? dto.screen : `online_exam.${dto.screen}`;
      const res = await query(
        `INSERT INTO user_screen_preference (user_id, screen, columns, filters, page_size)
         VALUES ($1, $2, $3::jsonb, $4::jsonb, $5)
         ON CONFLICT (user_id, screen)
         DO UPDATE SET
           columns = COALESCE(EXCLUDED.columns, user_screen_preference.columns),
           filters = COALESCE(EXCLUDED.filters, user_screen_preference.filters),
           page_size = COALESCE(EXCLUDED.page_size, user_screen_preference.page_size)
         RETURNING screen, columns, filters, page_size`,
        [
          Number(user.userId),
          screen,
          dto.columns ? JSON.stringify(dto.columns) : null,
          dto.filters ? JSON.stringify(dto.filters) : null,
          dto.page_size ?? null,
        ]
      );
      return res.rows[0];
    });
  }

  async upsertTemplate(dto: OeUpsertTemplateDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      if (dto.is_default) {
        await query(`UPDATE document_template SET is_default = false WHERE module_code = 'online_exam'`);
      }

      const layout = {
        header_html:
          dto.header_html ||
          '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — {{report_title}}</h2><p>{{report_meta}}</p></header>',
        footer_html:
          dto.footer_html ||
          '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Online Exams | Printed {{printed_timestamp}}</footer>',
      };
      const defaultBody = '<div>{{summary_html}}{{content_html}}</div>';

      if (dto.id) {
        const upd = await query(
          `UPDATE document_template
           SET name = $1,
               kind = COALESCE($2, kind),
               orientation = COALESCE($3, orientation),
               layout = $4::jsonb,
               body_html = COALESCE($5, body_html),
               is_default = COALESCE($6, is_default)
           WHERE id = $7 AND module_code = 'online_exam'
           RETURNING id::text, name, kind, orientation, layout, body_html, is_default`,
          [
            dto.name.trim(),
            dto.kind || 'question_paper',
            dto.orientation || 'portrait',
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
           'online_exam', $1, $2, 'A4', $3, $4::jsonb, $5,
           ARRAY['institute_name','institute_code','report_title','report_meta','summary_html','content_html','printed_timestamp'],
           $6, true, $7
         )
         RETURNING id::text, name, kind, orientation, layout, body_html, is_default`,
        [
          dto.kind || 'question_paper',
          dto.name.trim(),
          dto.orientation || 'portrait',
          JSON.stringify(layout),
          dto.body_html || defaultBody,
          dto.is_default ?? true,
          uid,
        ]
      );
      return ins.rows[0];
    });
  }

  escapeHtml(val: unknown): string {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private interpolate(template: string, vars: Record<string, string>): string {
    return (template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) => vars[k] ?? '');
  }

  buildPdfBuffer(renderedHtml: string, orientation = 'portrait'): Buffer {
    const plainText = (renderedHtml || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800)
      .replace(/[()\\]/g, '');

    const streamContent = `BT /F1 10 Tf 36 760 Td (${plainText || 'Campus ERP Online Exam Document'}) Tj ET`;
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

  async renderTemplateAndRecordPdf(
    dto: OePrintDto,
    reportTitle: string,
    reportMeta: string,
    summaryHtml: string,
    contentHtml: string,
    user?: any
  ) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      let tmpl = await this.ensureDefaultTemplateInTx(query, uid);
      if (dto.template_id) {
        const tRes = await query(`SELECT * FROM document_template WHERE id = $1 AND module_code = 'online_exam'`, [
          Number(dto.template_id),
        ]);
        if (tRes.rows[0]) tmpl = tRes.rows[0];
      }

      const instRes = await query(`SELECT code, name FROM institution WHERE id = app_current_institution()`);
      const vars = {
        institute_name: this.escapeHtml(instRes.rows[0]?.name || 'Campus ERP Institution'),
        institute_code: this.escapeHtml(instRes.rows[0]?.code || 'CAMPUS'),
        report_title: reportTitle,
        report_meta: reportMeta,
        summary_html: summaryHtml,
        content_html: contentHtml,
        printed_timestamp: this.formatIstDateTime(new Date()) || '',
      };

      const renderedHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${this.interpolate(
        tmpl.layout?.header_html || '',
        vars
      )}${this.interpolate(tmpl.body_html || '', vars)}${this.interpolate(
        tmpl.layout?.footer_html || '',
        vars
      )}</body></html>`;

      const pdfBuf = this.buildPdfBuffer(renderedHtml, tmpl.orientation || 'portrait');
      const exp = await this.recordExportJobInTx(
        query,
        `print_online_exam_${dto.print_type || 'question_paper'}`,
        'pdf',
        dto as any,
        pdfBuf,
        user?.userId
      );

      return {
        template_id: String(tmpl.id),
        template_name: tmpl.name,
        orientation: tmpl.orientation || 'portrait',
        print_type: dto.print_type || 'question_paper',
        export_job_id: exp.export_job_id,
        file_id: exp.file_id,
        rendered_html: renderedHtml,
        pdf_base64: pdfBuf.toString('base64'),
      };
    });
  }
}
