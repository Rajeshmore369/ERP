import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  BulkQuestionStatusDto,
  CreateExamPaperContainerDto,
  EXAM_CATEGORIES,
  EXAM_MODES,
  EXAM_STATUSES,
  QUESTION_TYPES,
  QuestionBankImportCsvDto,
  UpdatePaperQuestionItemDto,
  UploadQuestionImageDto,
  UpsertPaperQuestionDto,
  UpsertPaperSetDto,
  UpsertQuestionDto,
} from './dto/question-bank.dto.js';

export const BLOOM_LABELS: Record<number, string> = {
  1: 'L1: Remember',
  2: 'L2: Understand',
  3: 'L3: Apply',
  4: 'L4: Analyze',
  5: 'L5: Evaluate',
  6: 'L6: Create',
};

@Injectable()
export class QuestionBankService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // HELPERS: EXACT DECIMAL FORMATTING, IST TIMESTAMPS, CSV & EXPORT JOBS
  // =========================================================================

  formatDecimal2(val: string | number | null | undefined, fallback = '1.00'): string {
    if (val === null || val === undefined || String(val).trim() === '') return fallback;
    const raw = String(val).trim();
    if (!/^-?\d+(\.\d{1,4})?$/.test(raw)) {
      throw new HttpException(
        {
          title: 'Invalid Decimal Value',
          code: 'INVALID_DECIMAL_MARKS',
          message: `Marks value '${raw}' must be a valid decimal number.`,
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
    const sign = negative && scaled > 0n ? '-' : '';
    const intOut = (scaled / 100n).toString();
    const decOut = (scaled % 100n).toString().padStart(2, '0');
    return `${sign}${intOut}.${decOut}`;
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
    const storageKey = `exports/question_bank/${fileName}`;

    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id::text`,
      [storageKey, fileName, mime, payloadBytes.byteLength, uid]
    );
    const fileId = fileRes.rows[0].id;

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('question_bank', $1, $2, $3::jsonb, 'done', $4, $5) RETURNING id::text`,
      [reportCode, format, JSON.stringify(filters || {}), Number(fileId), uid]
    );

    return { export_job_id: jobRes.rows[0].id, file_id: fileId, file_name: fileName };
  }

  // =========================================================================
  // 1. OVERVIEW DASHBOARD & MASTER LOOKUPS
  // =========================================================================

  async getOverview(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;

      const kpiRes = await query(
        `SELECT
           COUNT(*)::int AS total_questions,
           COUNT(*) FILTER (WHERE qu.is_active = true)::int AS active_questions,
           COUNT(*) FILTER (WHERE qu.is_active = false)::int AS inactive_questions,
           COUNT(*) FILTER (WHERE qu.co_id IS NOT NULL)::int AS co_tagged_questions,
           COUNT(*) FILTER (WHERE qu.pi_id IS NOT NULL)::int AS pi_tagged_questions,
           COUNT(*) FILTER (WHERE qu.bloom_level IS NOT NULL)::int AS bloom_tagged_questions,
           COUNT(*) FILTER (WHERE EXISTS (
             SELECT 1
             FROM paper_question pq
             JOIN paper_set ps ON ps.id = pq.set_id
             JOIN exam_paper ep ON ep.id = ps.paper_id
             JOIN exam e ON e.id = ep.exam_id
             WHERE pq.question_id = qu.id AND e.status = 'published'
           ))::int AS published_locked_questions
         FROM question qu
         JOIN course c ON c.id = qu.course_id
         WHERE ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR qu.course_id = $2)`,
        [deptId, courseId]
      );

      const setKpiRes = await query(
        `SELECT
           COUNT(DISTINCT ps.id)::int AS total_paper_sets,
           COUNT(DISTINCT ps.id) FILTER (WHERE e.status = 'published')::int AS published_paper_sets,
           COUNT(DISTINCT ps.id) FILTER (WHERE e.status <> 'published')::int AS draft_paper_sets,
           COUNT(pq.question_id)::int AS total_paper_questions
         FROM paper_set ps
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN exam e ON e.id = ep.exam_id
         JOIN course_offering co ON co.id = ep.offering_id
         JOIN course c ON c.id = co.course_id
         LEFT JOIN paper_question pq ON pq.set_id = ps.id
         WHERE ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR co.course_id = $2)`,
        [deptId, courseId]
      );

      const bloomDistRes = await query(
        `SELECT COALESCE(qu.bloom_level, 0)::int AS bloom_level, COUNT(*)::int AS count
         FROM question qu
         JOIN course c ON c.id = qu.course_id
         WHERE ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR qu.course_id = $2)
         GROUP BY COALESCE(qu.bloom_level, 0)
         ORDER BY bloom_level ASC`,
        [deptId, courseId]
      );

      const qtypeDistRes = await query(
        `SELECT qu.qtype, COUNT(*)::int AS count
         FROM question qu
         JOIN course c ON c.id = qu.course_id
         WHERE ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR qu.course_id = $2)
         GROUP BY qu.qtype
         ORDER BY count DESC, qu.qtype ASC`,
        [deptId, courseId]
      );

      const recentRes = await query(
        `SELECT qu.id::text, qu.course_id::text, c.code AS course_code, c.title AS course_title,
                qu.qtype, qu.bloom_level, qu.default_marks::text, qu.difficulty, qu.is_active,
                LEFT(qu.body, 140) AS body_preview, co.code AS co_code, pi.code AS pi_code
         FROM question qu
         JOIN course c ON c.id = qu.course_id
         LEFT JOIN course_outcome co ON co.id = qu.co_id
         LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
         WHERE ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR qu.course_id = $2)
         ORDER BY qu.id DESC
         LIMIT 8`,
        [deptId, courseId]
      );

      // Lookups for filters, forms, and paper assembly (executed sequentially on transaction client)
      const departmentsRes = await query(
        `SELECT id::text, code, name FROM department WHERE is_active = true ORDER BY code ASC`
      );
      const programsRes = await query(
        `SELECT p.id::text, p.department_id::text, d.code AS department_code, p.code, p.name, p.level
         FROM program p
         JOIN department d ON d.id = p.department_id
         WHERE p.is_active = true
         ORDER BY p.code ASC`
      );
      const coursesRes = await query(
        `SELECT c.id::text, c.department_id::text, d.code AS department_code, c.code, c.title,
                c.course_kind, c.credits::text, c.is_active
         FROM course c
         JOIN department d ON d.id = c.department_id
         ORDER BY c.code ASC`
      );
      const termsRes = await query(
        `SELECT t.id::text, t.name, t.seq, ay.label AS academic_year_label
         FROM term t
         JOIN academic_year ay ON ay.id = t.academic_year_id
         ORDER BY ay.is_current DESC, t.seq ASC`
      );
      const offeringsRes = await query(
        `SELECT co.id::text, co.course_id::text, c.code AS course_code, c.title AS course_title,
                co.term_id::text, t.name AS term_name, ay.label AS academic_year_label,
                s.name AS section_name, co.status
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section s ON s.id = co.section_id
         ORDER BY co.id DESC`
      );
      const unitsRes = await query(
        `SELECT su.id::text, su.course_id::text, c.code AS course_code, su.seq, su.title
         FROM syllabus_unit su
         JOIN course c ON c.id = su.course_id
         ORDER BY c.code ASC, su.seq ASC`
      );
      const cosRes = await query(
        `SELECT co.id::text, co.course_id::text, c.code AS course_code, co.code, co.statement, co.bloom_level
         FROM course_outcome co
         JOIN course c ON c.id = co.course_id
         ORDER BY c.code ASC, co.seq ASC, co.code ASC`
      );
      const pisRes = await query(
        `SELECT pi.id::text, pi.po_id::text, po.code AS po_code, po.program_id::text, pi.code, pi.statement
         FROM performance_indicator pi
         JOIN program_outcome po ON po.id = pi.po_id
         ORDER BY po.code ASC, pi.code ASC`
      );
      const papersRes = await query(
        `SELECT ep.id::text, ep.exam_id::text, e.name AS exam_name, e.category AS exam_category,
                e.mode AS exam_mode, e.status AS exam_status, ep.offering_id::text,
                c.id::text AS course_id, c.code AS course_code, c.title AS course_title,
                t.name AS term_name, ep.duration_min, ep.max_marks::text, ep.pass_marks::text,
                (SELECT COUNT(*)::int FROM paper_set ps WHERE ps.paper_id = ep.id) AS sets_count
         FROM exam_paper ep
         JOIN exam e ON e.id = ep.exam_id
         JOIN course_offering co ON co.id = ep.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = e.term_id
         ORDER BY ep.id DESC`
      );
      const employeesRes = await query(
        `SELECT e.id::text, e.employee_code, e.designation,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
         FROM employee e
         JOIN person p ON p.id = e.person_id
         ORDER BY e.employee_code ASC`
      );
      const templatesRes = await query(
        `SELECT id::text, name, orientation, is_default
         FROM document_template
         WHERE module_code = 'question_bank' AND is_active = true
         ORDER BY is_default DESC, id ASC`
      );

      return {
        kpis: {
          ...(kpiRes.rows[0] || {}),
          ...(setKpiRes.rows[0] || {}),
        },
        bloom_distribution: bloomDistRes.rows.map((r: any) => ({
          bloom_level: r.bloom_level,
          label: r.bloom_level ? BLOOM_LABELS[r.bloom_level] || `L${r.bloom_level}` : 'Untagged',
          count: r.count,
        })),
        qtype_distribution: qtypeDistRes.rows,
        recent_questions: recentRes.rows,
        lookups: {
          departments: departmentsRes.rows,
          programs: programsRes.rows,
          courses: coursesRes.rows,
          terms: termsRes.rows,
          offerings: offeringsRes.rows,
          syllabus_units: unitsRes.rows,
          course_outcomes: cosRes.rows,
          performance_indicators: pisRes.rows,
          exam_papers: papersRes.rows,
          employees: employeesRes.rows,
          templates: templatesRes.rows,
        },
      };
    });
  }

  // =========================================================================
  // 2. EXAM PAPER CONTAINERS (Parent exam + exam_paper for paper_set)
  // =========================================================================

  async listExamPapers(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;
      const status = q.status && q.status !== 'all' ? String(q.status) : null;

      const res = await query(
        `SELECT ep.id::text, ep.exam_id::text, e.name AS exam_name, e.category AS exam_category,
                e.scheme AS exam_scheme, e.mode AS exam_mode, e.status AS exam_status,
                ep.offering_id::text, co.course_id::text, c.code AS course_code, c.title AS course_title,
                t.id::text AS term_id, t.name AS term_name, ep.duration_min,
                ep.max_marks::text, ep.pass_marks::text,
                (SELECT COUNT(*)::int FROM paper_set ps WHERE ps.paper_id = ep.id) AS sets_count
         FROM exam_paper ep
         JOIN exam e ON e.id = ep.exam_id
         JOIN course_offering co ON co.id = ep.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = e.term_id
         WHERE ($1::bigint IS NULL OR co.course_id = $1)
           AND ($2::text IS NULL OR e.status = $2)
         ORDER BY ep.id DESC`,
        [courseId, status]
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async createExamPaperContainer(dto: CreateExamPaperContainerDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const offRes = await query(
        `SELECT co.id, co.term_id, co.course_id, c.code AS course_code, c.title AS course_title
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         WHERE co.id = $1`,
        [Number(dto.offering_id)]
      );
      if (offRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Course Offering Not Found',
            code: 'OFFERING_NOT_FOUND',
            message: `Course offering '${dto.offering_id}' does not exist in this institution.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      const offering = offRes.rows[0];
      const termId = dto.term_id ? Number(dto.term_id) : Number(offering.term_id);

      const termCheck = await query(`SELECT id, name FROM term WHERE id = $1`, [termId]);
      if (termCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Term Not Found', code: 'TERM_NOT_FOUND', message: `Term '${termId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const maxMarks = this.formatDecimal2(dto.max_marks, '30.00');
      const passMarks =
        dto.pass_marks !== undefined && dto.pass_marks !== null && String(dto.pass_marks).trim() !== ''
          ? this.formatDecimal2(dto.pass_marks, '12.00')
          : null;
      const uid = user?.userId ? Number(user.userId) : null;

      const examIns = await query(
        `INSERT INTO exam (term_id, offering_id, name, category, scheme, mode, status, created_by)
         VALUES ($1, $2, $3, $4, 'regular', $5, $6, $7)
         RETURNING id::text, name, category, mode, status`,
        [
          termId,
          Number(offering.id),
          dto.exam_name.trim(),
          dto.category || 'internal',
          dto.mode || 'offline',
          dto.status || 'draft',
          uid,
        ]
      );

      const paperIns = await query(
        `INSERT INTO exam_paper (exam_id, offering_id, duration_min, max_marks, pass_marks)
         VALUES ($1, $2, $3, $4::numeric, $5::numeric)
         RETURNING id::text, exam_id::text, offering_id::text, duration_min, max_marks::text, pass_marks::text`,
        [Number(examIns.rows[0].id), Number(offering.id), dto.duration_min ?? 90, maxMarks, passMarks]
      );

      return {
        ...paperIns.rows[0],
        exam_name: examIns.rows[0].name,
        exam_category: examIns.rows[0].category,
        exam_mode: examIns.rows[0].mode,
        exam_status: examIns.rows[0].status,
        course_id: String(offering.course_id),
        course_code: offering.course_code,
        course_title: offering.course_title,
        term_name: termCheck.rows[0].name,
      };
    });
  }

  async publishExamPaper(paperId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const pRes = await query(
        `SELECT ep.id, ep.exam_id, e.name AS exam_name, e.status AS exam_status
         FROM exam_paper ep
         JOIN exam e ON e.id = ep.exam_id
         WHERE ep.id = $1`,
        [Number(paperId)]
      );
      if (pRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Paper Not Found', code: 'EXAM_PAPER_NOT_FOUND', message: `Exam paper '${paperId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const setsCountRes = await query(
        `SELECT COUNT(*)::int AS sets_cnt,
                (SELECT COUNT(*)::int FROM paper_question pq JOIN paper_set ps ON ps.id = pq.set_id WHERE ps.paper_id = $1) AS q_cnt
         FROM paper_set
         WHERE paper_id = $1`,
        [Number(paperId)]
      );
      if ((setsCountRes.rows[0]?.sets_cnt || 0) === 0 || (setsCountRes.rows[0]?.q_cnt || 0) === 0) {
        throw new HttpException(
          {
            title: 'Cannot Publish Empty Paper',
            code: 'EMPTY_PAPER_CANNOT_PUBLISH',
            message: 'Add at least one paper set with at least one question before publishing.',
          },
          HttpStatus.CONFLICT
        );
      }

      await query(`UPDATE exam SET status = 'published' WHERE id = $1`, [Number(pRes.rows[0].exam_id)]);

      return {
        id: String(pRes.rows[0].id),
        exam_id: String(pRes.rows[0].exam_id),
        exam_name: pRes.rows[0].exam_name,
        exam_status: 'published',
      };
    });
  }

  // =========================================================================
  // 3. QUESTIONS REPOSITORY (table: question)
  // =========================================================================

  private async resolveEmployeeForUserInTx(query: any, user?: any): Promise<number | null> {
    if (!user?.personId) return null;
    const empRes = await query(`SELECT id FROM employee WHERE person_id = $1 LIMIT 1`, [Number(user.personId)]);
    return empRes.rows[0]?.id ? Number(empRes.rows[0].id) : null;
  }

  private async validateQuestionRelationsInTx(query: any, dto: UpsertQuestionDto) {
    const courseId = Number(dto.course_id);
    const cRes = await query(`SELECT id, code, title FROM course WHERE id = $1`, [courseId]);
    if (cRes.rows.length === 0) {
      throw new HttpException(
        { title: 'Course Not Found', code: 'COURSE_NOT_FOUND', message: `Course '${dto.course_id}' not found.` },
        HttpStatus.NOT_FOUND
      );
    }

    const unitId = dto.unit_id !== undefined && dto.unit_id !== null && String(dto.unit_id) !== '' ? Number(dto.unit_id) : null;
    if (unitId !== null) {
      const uRes = await query(`SELECT id, course_id FROM syllabus_unit WHERE id = $1`, [unitId]);
      if (uRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Syllabus Unit Not Found', code: 'SYLLABUS_UNIT_NOT_FOUND', message: `Unit '${unitId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (Number(uRes.rows[0].course_id) !== courseId) {
        throw new HttpException(
          {
            title: 'Unit Course Mismatch',
            code: 'UNIT_COURSE_MISMATCH',
            message: 'Selected syllabus unit belongs to a different course.',
          },
          HttpStatus.BAD_REQUEST
        );
      }
    }

    const coId = dto.co_id !== undefined && dto.co_id !== null && String(dto.co_id) !== '' ? Number(dto.co_id) : null;
    if (coId !== null) {
      const coRes = await query(`SELECT id, course_id FROM course_outcome WHERE id = $1`, [coId]);
      if (coRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Outcome Not Found', code: 'COURSE_OUTCOME_NOT_FOUND', message: `CO '${coId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (Number(coRes.rows[0].course_id) !== courseId) {
        throw new HttpException(
          {
            title: 'Course Outcome Mismatch',
            code: 'CO_COURSE_MISMATCH',
            message: 'Selected course outcome belongs to a different course.',
          },
          HttpStatus.BAD_REQUEST
        );
      }
    }

    const piId = dto.pi_id !== undefined && dto.pi_id !== null && String(dto.pi_id) !== '' ? Number(dto.pi_id) : null;
    if (piId !== null) {
      const piRes = await query(`SELECT id FROM performance_indicator WHERE id = $1`, [piId]);
      if (piRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Performance Indicator Not Found',
            code: 'PI_NOT_FOUND',
            message: `Performance indicator '${piId}' not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
    }

    const imageFileId =
      dto.image_file_id !== undefined && dto.image_file_id !== null && String(dto.image_file_id) !== ''
        ? Number(dto.image_file_id)
        : null;
    if (imageFileId !== null) {
      const imgRes = await query(`SELECT id FROM stored_file WHERE id = $1`, [imageFileId]);
      if (imgRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Image File Not Found', code: 'IMAGE_FILE_NOT_FOUND', message: `Image file '${imageFileId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
    }

    if ((dto.qtype === 'mcq_single' || dto.qtype === 'mcq_multi') && dto.options !== undefined && dto.options !== null) {
      if (!Array.isArray(dto.options) || dto.options.length < 2) {
        throw new HttpException(
          {
            title: 'MCQ Options Required',
            code: 'INVALID_MCQ_OPTIONS',
            message: 'Multiple-choice questions require an options array with at least 2 choices.',
          },
          HttpStatus.BAD_REQUEST
        );
      }
    }

    const defaultMarks = this.formatDecimal2(dto.default_marks ?? '1.00', '1.00');
    if (Number(defaultMarks) <= 0 || Number(defaultMarks) > 999.99) {
      throw new HttpException(
        {
          title: 'Invalid Default Marks',
          code: 'INVALID_DEFAULT_MARKS',
          message: 'Default marks must be between 0.01 and 999.99.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return { courseId, unitId, coId, piId, imageFileId, defaultMarks };
  }

  private buildQuestionFilters(q: Record<string, any>) {
    const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
    const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;
    const unitId = q.unit_id && q.unit_id !== 'all' ? Number(q.unit_id) : null;
    const coId = q.co_id && q.co_id !== 'all' ? Number(q.co_id) : null;
    const piId = q.pi_id && q.pi_id !== 'all' ? Number(q.pi_id) : null;
    const bloomLevel = q.bloom_level && q.bloom_level !== 'all' ? Number(q.bloom_level) : null;
    const qtype =
      q.qtype && q.qtype !== 'all' && (QUESTION_TYPES as readonly string[]).includes(String(q.qtype))
        ? String(q.qtype)
        : null;
    const difficulty = q.difficulty && q.difficulty !== 'all' ? Number(q.difficulty) : null;
    const isActive = q.is_active === 'true' ? true : q.is_active === 'false' ? false : null;
    const search = q.search && String(q.search).trim() ? `%${String(q.search).trim()}%` : null;

    const whereSql = `
      WHERE ($1::bigint IS NULL OR c.department_id = $1)
        AND ($2::bigint IS NULL OR qu.course_id = $2)
        AND ($3::bigint IS NULL OR qu.unit_id = $3)
        AND ($4::bigint IS NULL OR qu.co_id = $4)
        AND ($5::bigint IS NULL OR qu.pi_id = $5)
        AND ($6::smallint IS NULL OR qu.bloom_level = $6)
        AND ($7::text IS NULL OR qu.qtype = $7)
        AND ($8::smallint IS NULL OR qu.difficulty = $8)
        AND ($9::boolean IS NULL OR qu.is_active = $9)
        AND (
          $10::text IS NULL
          OR qu.body ILIKE $10
          OR COALESCE(qu.explanation, '') ILIKE $10
          OR c.code ILIKE $10
          OR c.title ILIKE $10
          OR COALESCE(co.code, '') ILIKE $10
          OR COALESCE(pi.code, '') ILIKE $10
        )
    `;
    const params = [deptId, courseId, unitId, coId, piId, bloomLevel, qtype, difficulty, isActive, search];
    return { whereSql, params };
  }

  async listQuestions(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const { whereSql, params } = this.buildQuestionFilters(q);

      const sortMap: Record<string, string> = {
        id: 'qu.id',
        course_code: 'c.code',
        qtype: 'qu.qtype',
        bloom_level: 'qu.bloom_level',
        default_marks: 'qu.default_marks',
        difficulty: 'qu.difficulty',
        is_active: 'qu.is_active',
      };
      const sortCol = sortMap[String(q.sort_by || '')] || 'qu.id';
      const sortDir = String(q.sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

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
                c.department_id::text, d.code AS department_code,
                qu.unit_id::text, su.seq AS unit_seq, su.title AS unit_title,
                qu.co_id::text, co.code AS co_code, co.statement AS co_statement,
                qu.pi_id::text, pi.code AS pi_code, pi.statement AS pi_statement,
                qu.bloom_level, qu.qtype, qu.body, qu.options, qu.answer_key,
                qu.default_marks::text, qu.difficulty, qu.created_by::text,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS created_by_name,
                qu.explanation, qu.image_file_id::text, sf.file_name AS image_file_name,
                qu.image_px, qu.is_active,
                (SELECT COUNT(*)::int FROM paper_question pq WHERE pq.question_id = qu.id) AS paper_sets_count,
                (SELECT COUNT(*)::int
                 FROM paper_question pq
                 JOIN paper_set ps ON ps.id = pq.set_id
                 JOIN exam_paper ep ON ep.id = ps.paper_id
                 JOIN exam e ON e.id = ep.exam_id
                 WHERE pq.question_id = qu.id AND e.status = 'published') AS published_papers_count
         FROM question qu
         JOIN course c ON c.id = qu.course_id
         JOIN department d ON d.id = c.department_id
         LEFT JOIN syllabus_unit su ON su.id = qu.unit_id
         LEFT JOIN course_outcome co ON co.id = qu.co_id
         LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
         LEFT JOIN employee emp ON emp.id = qu.created_by
         LEFT JOIN person p ON p.id = emp.person_id
         LEFT JOIN stored_file sf ON sf.id = qu.image_file_id
         ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, qu.id DESC
         LIMIT $11 OFFSET $12`,
        [...params, limit, offset]
      );

      const total = countRes.rows[0]?.total || 0;
      const data = rowsRes.rows.map((r: any) => ({
        ...r,
        bloom_label: r.bloom_level ? BLOOM_LABELS[r.bloom_level] || `L${r.bloom_level}` : null,
        is_locked_by_published_paper: Number(r.published_papers_count) > 0,
        can_hard_delete: Number(r.published_papers_count) === 0 && Number(r.paper_sets_count) === 0,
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

  private async getQuestionInTx(query: any, id: string) {
    const res = await query(
      `SELECT qu.id::text, qu.course_id::text, c.code AS course_code, c.title AS course_title,
              c.department_id::text, d.code AS department_code,
              qu.unit_id::text, su.seq AS unit_seq, su.title AS unit_title,
              qu.co_id::text, co.code AS co_code, co.statement AS co_statement,
              qu.pi_id::text, pi.code AS pi_code, pi.statement AS pi_statement,
              qu.bloom_level, qu.qtype, qu.body, qu.options, qu.answer_key,
              qu.default_marks::text, qu.difficulty, qu.created_by::text,
              TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS created_by_name,
              qu.explanation, qu.image_file_id::text, sf.file_name AS image_file_name,
              qu.image_px, qu.is_active
       FROM question qu
       JOIN course c ON c.id = qu.course_id
       JOIN department d ON d.id = c.department_id
       LEFT JOIN syllabus_unit su ON su.id = qu.unit_id
       LEFT JOIN course_outcome co ON co.id = qu.co_id
       LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
       LEFT JOIN employee emp ON emp.id = qu.created_by
       LEFT JOIN person p ON p.id = emp.person_id
       LEFT JOIN stored_file sf ON sf.id = qu.image_file_id
       WHERE qu.id = $1`,
      [Number(id)]
    );
    if (res.rows.length === 0) {
      throw new HttpException(
        { title: 'Question Not Found', code: 'QUESTION_NOT_FOUND', message: `Question '${id}' not found.` },
        HttpStatus.NOT_FOUND
      );
    }

    const usageRes = await query(
      `SELECT pq.set_id::text, ps.label AS set_label, ps.paper_id::text,
              e.id::text AS exam_id, e.name AS exam_name, e.status AS exam_status,
              pq.seq, pq.marks::text
       FROM paper_question pq
       JOIN paper_set ps ON ps.id = pq.set_id
       JOIN exam_paper ep ON ep.id = ps.paper_id
       JOIN exam e ON e.id = ep.exam_id
       WHERE pq.question_id = $1
       ORDER BY ps.id DESC, pq.seq ASC`,
      [Number(id)]
    );

    const publishedCount = usageRes.rows.filter((u: any) => u.exam_status === 'published').length;

    return {
      ...(res.rows[0] as Record<string, any>),
      bloom_label: res.rows[0].bloom_level ? BLOOM_LABELS[res.rows[0].bloom_level] : null,
      used_in_sets: usageRes.rows,
      published_papers_count: publishedCount,
      is_locked_by_published_paper: publishedCount > 0,
    };
  }

  async getQuestion(id: string) {
    return this.tenantDb.execute(async ({ query }) => this.getQuestionInTx(query, id));
  }

  async upsertQuestion(dto: UpsertQuestionDto, user?: any, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const ex = await query(`SELECT id, created_by FROM question WHERE id = $1`, [Number(id)]);
        if (ex.rows.length === 0) {
          throw new HttpException(
            { title: 'Question Not Found', code: 'QUESTION_NOT_FOUND', message: `Question '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
      }

      const { courseId, unitId, coId, piId, imageFileId, defaultMarks } = await this.validateQuestionRelationsInTx(
        query,
        dto
      );

      let createdBy: number | null =
        dto.created_by !== undefined && dto.created_by !== null && String(dto.created_by) !== ''
          ? Number(dto.created_by)
          : null;
      if (createdBy !== null) {
        const empCheck = await query(`SELECT id FROM employee WHERE id = $1`, [createdBy]);
        if (empCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Author Employee Not Found', code: 'EMPLOYEE_NOT_FOUND', message: `Employee '${createdBy}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
      } else if (!id) {
        createdBy = await this.resolveEmployeeForUserInTx(query, user);
      }

      const optionsJson = dto.options !== undefined && dto.options !== null ? JSON.stringify(dto.options) : null;
      const answerKeyJson = dto.answer_key !== undefined && dto.answer_key !== null ? JSON.stringify(dto.answer_key) : null;
      const imagePxJson = dto.image_px !== undefined && dto.image_px !== null ? JSON.stringify(dto.image_px) : null;

      if (id) {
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
               difficulty = $11,
               created_by = COALESCE($12, created_by),
               explanation = $13,
               image_file_id = $14,
               image_px = $15::jsonb,
               is_active = COALESCE($16, is_active)
           WHERE id = $17`,
          [
            courseId,
            unitId,
            coId,
            piId,
            dto.bloom_level ?? null,
            dto.qtype,
            dto.body.trim(),
            optionsJson,
            answerKeyJson,
            defaultMarks,
            dto.difficulty ?? null,
            createdBy,
            dto.explanation ?? null,
            imageFileId,
            imagePxJson,
            dto.is_active ?? null,
            Number(id),
          ]
        );
        return this.getQuestionInTx(query, id);
      }

      const ins = await query(
        `INSERT INTO question (
           course_id, unit_id, co_id, pi_id, bloom_level, qtype, body, options, answer_key,
           default_marks, difficulty, created_by, explanation, image_file_id, image_px, is_active
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb,
           $10::numeric, $11, $12, $13, $14, $15::jsonb, $16
         )
         RETURNING id::text`,
        [
          courseId,
          unitId,
          coId,
          piId,
          dto.bloom_level ?? null,
          dto.qtype,
          dto.body.trim(),
          optionsJson,
          answerKeyJson,
          defaultMarks,
          dto.difficulty ?? 2,
          createdBy,
          dto.explanation ?? null,
          imageFileId,
          imagePxJson,
          dto.is_active ?? true,
        ]
      );
      return this.getQuestionInTx(query, ins.rows[0].id);
    });
  }

  async setQuestionActiveStatus(id: string, isActive: boolean) {
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE question SET is_active = $1 WHERE id = $2 RETURNING id::text, is_active`,
        [isActive, Number(id)]
      );
      if (upd.rows.length === 0) {
        throw new HttpException(
          { title: 'Question Not Found', code: 'QUESTION_NOT_FOUND', message: `Question '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { id: upd.rows[0].id, is_active: upd.rows[0].is_active };
    });
  }

  async bulkUpdateQuestionStatus(dto: BulkQuestionStatusDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ids = (dto.ids || []).map((x) => Number(x)).filter((n) => !Number.isNaN(n) && n > 0);
      if (ids.length === 0) {
        return { updated_count: 0, is_active: dto.is_active };
      }
      const res = await query(
        `UPDATE question SET is_active = $1 WHERE id = ANY($2::bigint[]) RETURNING id::text`,
        [dto.is_active, ids]
      );
      return {
        updated_count: res.rows.length,
        updated_ids: res.rows.map((r: any) => r.id),
        is_active: dto.is_active,
      };
    });
  }

  async uploadQuestionImage(dto: UploadQuestionImageDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const cleanName = dto.file_name.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
      const storageKey = `question_bank/images/${Date.now()}_${cleanName}`;
      const ins = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id::text AS file_id, file_name, mime_type, size_bytes::text, storage_key`,
        [storageKey, dto.file_name.trim(), dto.mime_type || 'image/png', dto.size_bytes ?? 32768, uid]
      );
      return {
        ...ins.rows[0],
        image_px: {
          width: dto.width_px ?? 360,
          height: dto.height_px ?? 220,
        },
      };
    });
  }

  /**
   * Business Rule:
   * Questions are never hard-deleted once used in a published paper.
   */
  async deleteQuestion(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const qRes = await query(`SELECT id, is_active FROM question WHERE id = $1`, [Number(id)]);
      if (qRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Question Not Found', code: 'QUESTION_NOT_FOUND', message: `Question '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const pubRes = await query(
        `SELECT COUNT(*)::int AS published_count
         FROM paper_question pq
         JOIN paper_set ps ON ps.id = pq.set_id
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN exam e ON e.id = ep.exam_id
         WHERE pq.question_id = $1
           AND e.status = 'published'`,
        [Number(id)]
      );

      if ((pubRes.rows[0]?.published_count || 0) > 0) {
        throw new HttpException(
          {
            title: 'Question Used in Published Paper',
            code: 'QUESTION_USED_IN_PUBLISHED_PAPER',
            message:
              'Questions are never hard-deleted once used in a published paper. Deactivate the question instead so historical papers and OBE attainment remain intact.',
          },
          HttpStatus.CONFLICT
        );
      }

      const usageRes = await query(
        `SELECT
           (SELECT COUNT(*)::int FROM paper_question WHERE question_id = $1) AS pq_cnt,
           (SELECT COUNT(*)::int FROM question_score WHERE question_id = $1) AS qs_cnt,
           (SELECT COUNT(*)::int FROM assignment_question WHERE question_id = $1) AS aq_cnt`,
        [Number(id)]
      );
      const u = usageRes.rows[0] || {};
      if ((u.pq_cnt || 0) + (u.qs_cnt || 0) + (u.aq_cnt || 0) > 0) {
        throw new HttpException(
          {
            title: 'Question Referenced in Draft Set or Test',
            code: 'QUESTION_IN_USE',
            message:
              'Question is referenced in a draft paper set, internal test, or student score. Remove it from the draft set first or deactivate it.',
          },
          HttpStatus.CONFLICT
        );
      }

      await query(`DELETE FROM question WHERE id = $1`, [Number(id)]);
      return { deleted: true, id: String(id) };
    });
  }

  getQuestionsImportTemplate(): string {
    return [
      'course_code,unit_seq,co_code,pi_code,bloom_level,qtype,body,options_json,answer_key_json,default_marks,difficulty,explanation,is_active',
      'CSE-101,1,CO1,1.1.1,4,mcq_single,"What is the worst-case time complexity of lookup in a balanced AVL tree of n nodes?","[{""key"":""A"",""text"":""O(log n)""},{""key"":""B"",""text"":""O(n)""}]","{""correct"":""A""}",2.00,2,"AVL tree height is strictly bounded by 1.44 log2(n+2).",true',
      'CSE-101,1,CO1,,5,descriptive,"Derive the closed-form solution for T(n) = 2T(n/2) + n log n using recursion trees.",,,8.00,3,"Depth is log2(n); summing n(log n - i) across levels yields Theta(n log^2 n).",true',
    ].join('\n');
  }

  async importQuestionsCsv(dto: QuestionBankImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const authorEmpId = await this.resolveEmployeeForUserInTx(query, user);
      const { rows } = this.parseCsvWithHeaders(dto.csv);

      let okRows = 0;
      const errors: Array<{ row: number; code: string; message: string; raw: Record<string, string> }> = [];

      for (let idx = 0; idx < rows.length; idx++) {
        const r = rows[idx];
        const rowNo = idx + 2;
        const sp = `sp_qb_q_${idx}`;
        await query(`SAVEPOINT ${sp}`);
        try {
          const courseCode = (r.course_code || '').trim();
          if (!courseCode) {
            throw { code: 'COURSE_CODE_REQUIRED', message: 'course_code is required' };
          }
          const cRes = await query(`SELECT id FROM course WHERE LOWER(code) = LOWER($1) LIMIT 1`, [courseCode]);
          if (cRes.rows.length === 0) {
            throw { code: 'COURSE_NOT_FOUND', message: `Course '${courseCode}' not found` };
          }
          const courseId = Number(cRes.rows[0].id);

          let unitId: number | null = null;
          if ((r.unit_seq || '').trim()) {
            const uRes = await query(`SELECT id FROM syllabus_unit WHERE course_id = $1 AND seq = $2 LIMIT 1`, [
              courseId,
              Number(r.unit_seq),
            ]);
            if (uRes.rows.length === 0) {
              throw { code: 'UNIT_NOT_FOUND', message: `Unit seq '${r.unit_seq}' not found on course '${courseCode}'` };
            }
            unitId = Number(uRes.rows[0].id);
          }

          let coId: number | null = null;
          if ((r.co_code || '').trim()) {
            const coRes = await query(
              `SELECT id FROM course_outcome WHERE course_id = $1 AND LOWER(code) = LOWER($2) LIMIT 1`,
              [courseId, r.co_code.trim()]
            );
            if (coRes.rows.length === 0) {
              throw { code: 'CO_NOT_FOUND', message: `CO '${r.co_code}' not found on course '${courseCode}'` };
            }
            coId = Number(coRes.rows[0].id);
          }

          let piId: number | null = null;
          if ((r.pi_code || '').trim()) {
            const piRes = await query(`SELECT id FROM performance_indicator WHERE LOWER(code) = LOWER($1) LIMIT 1`, [
              r.pi_code.trim(),
            ]);
            if (piRes.rows.length === 0) {
              throw { code: 'PI_NOT_FOUND', message: `Performance indicator '${r.pi_code}' not found` };
            }
            piId = Number(piRes.rows[0].id);
          }

          const qtype = (r.qtype || '').trim();
          if (!(QUESTION_TYPES as readonly string[]).includes(qtype)) {
            throw {
              code: 'INVALID_QTYPE',
              message: `qtype '${qtype}' must be one of ${QUESTION_TYPES.join(', ')}`,
            };
          }

          const body = (r.body || '').trim();
          if (!body) {
            throw { code: 'BODY_REQUIRED', message: 'Question body cannot be empty' };
          }

          let bloomLevel: number | null = null;
          if ((r.bloom_level || '').trim()) {
            bloomLevel = Number(r.bloom_level);
            if (!Number.isInteger(bloomLevel) || bloomLevel < 1 || bloomLevel > 6) {
              throw { code: 'INVALID_BLOOM_LEVEL', message: 'bloom_level must be an integer between 1 and 6' };
            }
          }

          let optionsObj: any = null;
          if ((r.options_json || '').trim()) {
            try {
              optionsObj = JSON.parse(r.options_json);
            } catch {
              throw { code: 'INVALID_OPTIONS_JSON', message: 'options_json is not valid JSON' };
            }
          }
          if ((qtype === 'mcq_single' || qtype === 'mcq_multi') && (!Array.isArray(optionsObj) || optionsObj.length < 2)) {
            throw { code: 'INVALID_MCQ_OPTIONS', message: 'MCQ questions require at least 2 choices in options_json' };
          }

          let answerKeyObj: any = null;
          if ((r.answer_key_json || '').trim()) {
            try {
              answerKeyObj = JSON.parse(r.answer_key_json);
            } catch {
              throw { code: 'INVALID_ANSWER_KEY_JSON', message: 'answer_key_json is not valid JSON' };
            }
          }

          let defaultMarks = '1.00';
          try {
            defaultMarks = this.formatDecimal2(r.default_marks || '1.00', '1.00');
          } catch {
            throw { code: 'INVALID_MARKS', message: `Invalid default_marks '${r.default_marks}'` };
          }
          if (Number(defaultMarks) <= 0) {
            throw { code: 'INVALID_MARKS', message: 'default_marks must be greater than 0' };
          }

          const difficulty = (r.difficulty || '').trim() ? Number(r.difficulty) : 2;
          if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5) {
            throw { code: 'INVALID_DIFFICULTY', message: 'difficulty must be an integer between 1 and 5' };
          }

          const isActive = (r.is_active || 'true').trim().toLowerCase() !== 'false';

          await query(
            `INSERT INTO question (
               course_id, unit_id, co_id, pi_id, bloom_level, qtype, body,
               options, answer_key, default_marks, difficulty, created_by, explanation, is_active
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::numeric, $11, $12, $13, $14)`,
            [
              courseId,
              unitId,
              coId,
              piId,
              bloomLevel,
              qtype,
              body,
              optionsObj ? JSON.stringify(optionsObj) : null,
              answerKeyObj ? JSON.stringify(answerKeyObj) : null,
              defaultMarks,
              difficulty,
              authorEmpId,
              (r.explanation || '').trim() || null,
              isActive,
            ]
          );

          await query(`RELEASE SAVEPOINT ${sp}`);
          okRows++;
        } catch (err: any) {
          await query(`ROLLBACK TO SAVEPOINT ${sp}`);
          errors.push({
            row: rowNo,
            code: err?.code || 'ROW_VALIDATION_ERROR',
            message: err?.message || 'Invalid CSV row',
            raw: r,
          });
        }
      }

      const jobRes = await query(
        `INSERT INTO import_job (
           module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at
         )
         VALUES ('question_bank', 'question', $1, 'done', $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id::text`,
        [dto.mode || 'insert', rows.length, okRows, errors.length, JSON.stringify(errors), uid]
      );

      return {
        import_job_id: jobRes.rows[0].id,
        entity: 'question',
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
      };
    });
  }

  async exportQuestionsCsv(q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const { whereSql, params } = this.buildQuestionFilters(q);
      const res = await query(
        `SELECT qu.id::text, c.code AS course_code, c.title AS course_title,
                su.seq AS unit_seq, co.code AS co_code, pi.code AS pi_code,
                qu.bloom_level, qu.qtype, qu.body, qu.options, qu.answer_key,
                qu.default_marks::text, qu.difficulty, qu.explanation, qu.is_active
         FROM question qu
         JOIN course c ON c.id = qu.course_id
         LEFT JOIN syllabus_unit su ON su.id = qu.unit_id
         LEFT JOIN course_outcome co ON co.id = qu.co_id
         LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
         ${whereSql}
         ORDER BY c.code ASC, qu.id ASC`,
        params
      );

      const header =
        'id,course_code,course_title,unit_seq,co_code,pi_code,bloom_level,qtype,body,options_json,answer_key_json,default_marks,difficulty,explanation,is_active';
      const lines = res.rows.map((r: any) =>
        [
          r.id,
          r.course_code,
          r.course_title,
          r.unit_seq ?? '',
          r.co_code ?? '',
          r.pi_code ?? '',
          r.bloom_level ?? '',
          r.qtype,
          r.body,
          r.options ? JSON.stringify(r.options) : '',
          r.answer_key ? JSON.stringify(r.answer_key) : '',
          r.default_marks,
          r.difficulty ?? '',
          r.explanation ?? '',
          r.is_active,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
      const csv = [header, ...lines].join('\n');
      const exp = await this.recordExportJobInTx(
        query,
        'question_bank_questions',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );

      return { ...exp, row_count: res.rows.length, csv };
    });
  }

  // =========================================================================
  // 4. PAPER SETS (table: paper_set)
  // =========================================================================

  private buildPaperSetFilters(q: Record<string, any>) {
    const paperId = q.paper_id && q.paper_id !== 'all' ? Number(q.paper_id) : null;
    const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;
    const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
    const examStatus =
      q.exam_status && q.exam_status !== 'all' && (EXAM_STATUSES as readonly string[]).includes(String(q.exam_status))
        ? String(q.exam_status)
        : null;
    const search = q.search && String(q.search).trim() ? `%${String(q.search).trim()}%` : null;

    const whereSql = `
      WHERE ($1::bigint IS NULL OR ps.paper_id = $1)
        AND ($2::bigint IS NULL OR co.course_id = $2)
        AND ($3::bigint IS NULL OR c.department_id = $3)
        AND ($4::text IS NULL OR e.status = $4)
        AND (
          $5::text IS NULL
          OR ps.label ILIKE $5
          OR e.name ILIKE $5
          OR c.code ILIKE $5
          OR c.title ILIKE $5
        )
    `;
    const params = [paperId, courseId, deptId, examStatus, search];
    return { whereSql, params };
  }

  async listPaperSets(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const { whereSql, params } = this.buildPaperSetFilters(q);

      const sortMap: Record<string, string> = {
        id: 'ps.id',
        label: 'ps.label',
        exam_name: 'e.name',
        course_code: 'c.code',
        exam_status: 'e.status',
      };
      const sortCol = sortMap[String(q.sort_by || '')] || 'ps.id';
      const sortDir = String(q.sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM paper_set ps
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN exam e ON e.id = ep.exam_id
         JOIN course_offering co ON co.id = ep.offering_id
         JOIN course c ON c.id = co.course_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT ps.id::text, ps.paper_id::text, ps.label,
                ep.exam_id::text, e.name AS exam_name, e.category AS exam_category,
                e.mode AS exam_mode, e.status AS exam_status,
                ep.offering_id::text, co.course_id::text, c.code AS course_code, c.title AS course_title,
                c.department_id::text, d.code AS department_code,
                t.name AS term_name, ep.duration_min, ep.max_marks::text, ep.pass_marks::text,
                (SELECT COUNT(*)::int FROM paper_question pq WHERE pq.set_id = ps.id) AS question_count,
                (SELECT COALESCE(SUM(pq.marks), 0)::numeric(8,2)::text FROM paper_question pq WHERE pq.set_id = ps.id) AS allocated_marks
         FROM paper_set ps
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN exam e ON e.id = ep.exam_id
         JOIN course_offering co ON co.id = ep.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = e.term_id
         ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, ps.id DESC
         LIMIT $6 OFFSET $7`,
        [...params, limit, offset]
      );

      const total = countRes.rows[0]?.total || 0;
      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          is_published: r.exam_status === 'published',
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  private async getPaperSetInTx(query: any, id: string) {
    const psRes = await query(
      `SELECT ps.id::text, ps.paper_id::text, ps.label,
              ep.exam_id::text, e.name AS exam_name, e.category AS exam_category,
              e.mode AS exam_mode, e.status AS exam_status,
              ep.offering_id::text, co.course_id::text, c.code AS course_code, c.title AS course_title,
              c.department_id::text, d.code AS department_code,
              t.name AS term_name, ep.duration_min, ep.max_marks::text, ep.pass_marks::text
       FROM paper_set ps
       JOIN exam_paper ep ON ep.id = ps.paper_id
       JOIN exam e ON e.id = ep.exam_id
       JOIN course_offering co ON co.id = ep.offering_id
       JOIN course c ON c.id = co.course_id
       JOIN department d ON d.id = c.department_id
       JOIN term t ON t.id = e.term_id
       WHERE ps.id = $1`,
      [Number(id)]
    );
    if (psRes.rows.length === 0) {
      throw new HttpException(
        { title: 'Paper Set Not Found', code: 'PAPER_SET_NOT_FOUND', message: `Paper set '${id}' not found.` },
        HttpStatus.NOT_FOUND
      );
    }

    const qRes = await query(
      `SELECT pq.set_id::text, pq.question_id::text, pq.seq, pq.marks::text,
              qu.qtype, qu.body, qu.options, qu.answer_key, qu.explanation,
              qu.bloom_level, qu.difficulty, qu.is_active,
              qu.image_file_id::text, sf.file_name AS image_file_name, qu.image_px,
              su.seq AS unit_seq, su.title AS unit_title,
              co.code AS co_code, pi.code AS pi_code
       FROM paper_question pq
       JOIN question qu ON qu.id = pq.question_id
       LEFT JOIN syllabus_unit su ON su.id = qu.unit_id
       LEFT JOIN course_outcome co ON co.id = qu.co_id
       LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
       LEFT JOIN stored_file sf ON sf.id = qu.image_file_id
       WHERE pq.set_id = $1
       ORDER BY pq.seq ASC, pq.question_id ASC`,
      [Number(id)]
    );

    let totalScaled = 0n;
    const coMarksMap: Record<string, bigint> = {};
    const bloomMarksMap: Record<string, bigint> = {};

    for (const item of qRes.rows) {
      const [w, f = '00'] = String(item.marks).split('.');
      const sc = BigInt(w) * 100n + BigInt((f + '00').slice(0, 2));
      totalScaled += sc;
      const coKey = item.co_code || 'Untagged';
      coMarksMap[coKey] = (coMarksMap[coKey] || 0n) + sc;
      const blKey = item.bloom_level ? BLOOM_LABELS[item.bloom_level] || `L${item.bloom_level}` : 'Untagged';
      bloomMarksMap[blKey] = (bloomMarksMap[blKey] || 0n) + sc;
    }

    const fmtScaled = (v: bigint) => `${(v / 100n).toString()}.${(v % 100n).toString().padStart(2, '0')}`;

    return {
      ...(psRes.rows[0] as Record<string, any>),
      is_published: psRes.rows[0].exam_status === 'published',
      question_count: qRes.rows.length,
      allocated_marks: fmtScaled(totalScaled),
      co_marks_breakdown: Object.entries(coMarksMap).map(([co_code, sc]) => ({
        co_code,
        marks: fmtScaled(sc),
      })),
      bloom_marks_breakdown: Object.entries(bloomMarksMap).map(([bloom_label, sc]) => ({
        bloom_label,
        marks: fmtScaled(sc),
      })),
      questions: qRes.rows.map((r: any) => ({
        ...r,
        bloom_label: r.bloom_level ? BLOOM_LABELS[r.bloom_level] : null,
      })),
    };
  }

  async getPaperSet(id: string) {
    return this.tenantDb.execute(async ({ query }) => this.getPaperSetInTx(query, id));
  }

  async upsertPaperSet(dto: UpsertPaperSetDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const paperId = Number(dto.paper_id);
      const label = dto.label.trim();

      const paperRes = await query(
        `SELECT ep.id, e.status AS exam_status
         FROM exam_paper ep
         JOIN exam e ON e.id = ep.exam_id
         WHERE ep.id = $1`,
        [paperId]
      );
      if (paperRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Paper Not Found', code: 'EXAM_PAPER_NOT_FOUND', message: `Exam paper '${paperId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (paperRes.rows[0].exam_status === 'published') {
        throw new HttpException(
          {
            title: 'Paper Already Published',
            code: 'PAPER_ALREADY_PUBLISHED',
            message: 'Cannot add or modify paper sets on an already published examination paper.',
          },
          HttpStatus.CONFLICT
        );
      }

      if (id) {
        const existingRes = await query(
          `SELECT ps.id, e.status AS exam_status
           FROM paper_set ps
           JOIN exam_paper ep ON ep.id = ps.paper_id
           JOIN exam e ON e.id = ep.exam_id
           WHERE ps.id = $1`,
          [Number(id)]
        );
        if (existingRes.rows.length === 0) {
          throw new HttpException(
            { title: 'Paper Set Not Found', code: 'PAPER_SET_NOT_FOUND', message: `Paper set '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        if (existingRes.rows[0].exam_status === 'published') {
          throw new HttpException(
            {
              title: 'Paper Already Published',
              code: 'PAPER_ALREADY_PUBLISHED',
              message: 'Published paper sets cannot be modified.',
            },
            HttpStatus.CONFLICT
          );
        }

        const dupCheck = await query(
          `SELECT id FROM paper_set WHERE paper_id = $1 AND LOWER(label) = LOWER($2) AND id <> $3`,
          [paperId, label, Number(id)]
        );
        if (dupCheck.rows.length > 0) {
          throw new HttpException(
            {
              title: 'Duplicate Paper Set Label',
              code: 'PAPER_SET_LABEL_EXISTS',
              message: `Set '${label}' already exists on this exam paper.`,
            },
            HttpStatus.CONFLICT
          );
        }

        await query(`UPDATE paper_set SET paper_id = $1, label = $2 WHERE id = $3`, [paperId, label, Number(id)]);
        return this.getPaperSetInTx(query, id);
      }

      const dupCheck = await query(`SELECT id FROM paper_set WHERE paper_id = $1 AND LOWER(label) = LOWER($2)`, [
        paperId,
        label,
      ]);
      if (dupCheck.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Duplicate Paper Set Label',
            code: 'PAPER_SET_LABEL_EXISTS',
            message: `Set '${label}' already exists on this exam paper.`,
          },
          HttpStatus.CONFLICT
        );
      }

      const ins = await query(`INSERT INTO paper_set (paper_id, label) VALUES ($1, $2) RETURNING id::text`, [
        paperId,
        label,
      ]);
      const newSetId = ins.rows[0].id;

      if (dto.source_set_id) {
        const srcQuestions = await query(
          `SELECT question_id, seq, marks::text
           FROM paper_question
           WHERE set_id = $1
           ORDER BY seq ASC, question_id ASC`,
          [Number(dto.source_set_id)]
        );
        const items = [...srcQuestions.rows];
        if (dto.shuffle_from_source && items.length > 1) {
          items.reverse();
        }
        for (let i = 0; i < items.length; i++) {
          await query(
            `INSERT INTO paper_question (set_id, question_id, seq, marks)
             VALUES ($1, $2, $3, $4::numeric)`,
            [Number(newSetId), Number(items[i].question_id), i + 1, items[i].marks]
          );
        }
      }

      return this.getPaperSetInTx(query, newSetId);
    });
  }

  async deletePaperSet(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const psRes = await query(
        `SELECT ps.id, e.status AS exam_status,
                (SELECT COUNT(*)::int FROM exam_attempt ea WHERE ea.set_id = ps.id) AS attempts_cnt,
                (SELECT COUNT(*)::int FROM question_paper_review qpr WHERE qpr.paper_set_id = ps.id) AS reviews_cnt
         FROM paper_set ps
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN exam e ON e.id = ep.exam_id
         WHERE ps.id = $1`,
        [Number(id)]
      );
      if (psRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Paper Set Not Found', code: 'PAPER_SET_NOT_FOUND', message: `Paper set '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (psRes.rows[0].exam_status === 'published') {
        throw new HttpException(
          {
            title: 'Paper Already Published',
            code: 'PAPER_ALREADY_PUBLISHED',
            message: 'Cannot delete a paper set belonging to a published examination paper.',
          },
          HttpStatus.CONFLICT
        );
      }
      if ((psRes.rows[0].attempts_cnt || 0) > 0 || (psRes.rows[0].reviews_cnt || 0) > 0) {
        throw new HttpException(
          {
            title: 'Paper Set Has Attempts or Reviews',
            code: 'PAPER_SET_IN_USE',
            message: 'Paper set is already linked to student attempts or formal paper reviews.',
          },
          HttpStatus.CONFLICT
        );
      }

      await query(`DELETE FROM paper_set WHERE id = $1`, [Number(id)]);
      return { deleted: true, id: String(id) };
    });
  }

  getPaperSetsImportTemplate(): string {
    return ['paper_id,label', '1,A', '1,B'].join('\n');
  }

  async importPaperSetsCsv(dto: QuestionBankImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      let okRows = 0;
      const errors: Array<{ row: number; code: string; message: string; raw: Record<string, string> }> = [];

      for (let idx = 0; idx < rows.length; idx++) {
        const r = rows[idx];
        const rowNo = idx + 2;
        const sp = `sp_qb_ps_${idx}`;
        await query(`SAVEPOINT ${sp}`);
        try {
          const paperId = Number(r.paper_id);
          const label = (r.label || '').trim();
          if (!paperId || Number.isNaN(paperId)) {
            throw { code: 'INVALID_PAPER_ID', message: 'Valid numeric paper_id is required' };
          }
          if (!label) {
            throw { code: 'LABEL_REQUIRED', message: 'Paper set label is required' };
          }
          const pRes = await query(
            `SELECT ep.id, e.status AS exam_status
             FROM exam_paper ep JOIN exam e ON e.id = ep.exam_id
             WHERE ep.id = $1`,
            [paperId]
          );
          if (pRes.rows.length === 0) {
            throw { code: 'EXAM_PAPER_NOT_FOUND', message: `Exam paper '${paperId}' not found` };
          }
          if (pRes.rows[0].exam_status === 'published') {
            throw { code: 'PAPER_ALREADY_PUBLISHED', message: `Exam paper '${paperId}' is already published` };
          }
          const dup = await query(`SELECT id FROM paper_set WHERE paper_id = $1 AND LOWER(label) = LOWER($2)`, [
            paperId,
            label,
          ]);
          if (dup.rows.length > 0) {
            throw { code: 'PAPER_SET_LABEL_EXISTS', message: `Set '${label}' already exists for paper '${paperId}'` };
          }
          await query(`INSERT INTO paper_set (paper_id, label) VALUES ($1, $2)`, [paperId, label]);
          await query(`RELEASE SAVEPOINT ${sp}`);
          okRows++;
        } catch (err: any) {
          await query(`ROLLBACK TO SAVEPOINT ${sp}`);
          errors.push({
            row: rowNo,
            code: err?.code || 'ROW_VALIDATION_ERROR',
            message: err?.message || 'Invalid paper_set CSV row',
            raw: r,
          });
        }
      }

      const jobRes = await query(
        `INSERT INTO import_job (
           module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at
         )
         VALUES ('question_bank', 'paper_set', $1, 'done', $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id::text`,
        [dto.mode || 'insert', rows.length, okRows, errors.length, JSON.stringify(errors), uid]
      );

      return {
        import_job_id: jobRes.rows[0].id,
        entity: 'paper_set',
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
      };
    });
  }

  async exportPaperSetsCsv(q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const { whereSql, params } = this.buildPaperSetFilters(q);
      const res = await query(
        `SELECT ps.id::text, ps.paper_id::text, ps.label, e.name AS exam_name, e.status AS exam_status,
                c.code AS course_code, c.title AS course_title, ep.max_marks::text,
                (SELECT COUNT(*)::int FROM paper_question pq WHERE pq.set_id = ps.id) AS question_count,
                (SELECT COALESCE(SUM(pq.marks), 0)::numeric(8,2)::text FROM paper_question pq WHERE pq.set_id = ps.id) AS allocated_marks
         FROM paper_set ps
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN exam e ON e.id = ep.exam_id
         JOIN course_offering co ON co.id = ep.offering_id
         JOIN course c ON c.id = co.course_id
         ${whereSql}
         ORDER BY ps.id ASC`,
        params
      );

      const header =
        'id,paper_id,label,exam_name,exam_status,course_code,course_title,max_marks,question_count,allocated_marks';
      const lines = res.rows.map((r: any) =>
        [
          r.id,
          r.paper_id,
          r.label,
          r.exam_name,
          r.exam_status,
          r.course_code,
          r.course_title,
          r.max_marks,
          r.question_count,
          r.allocated_marks,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
      const csv = [header, ...lines].join('\n');
      const exp = await this.recordExportJobInTx(
        query,
        'question_bank_paper_sets',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );

      return { ...exp, row_count: res.rows.length, csv };
    });
  }

  // =========================================================================
  // 5. PAPER QUESTIONS (table: paper_question)
  // =========================================================================

  private buildPaperQuestionFilters(q: Record<string, any>) {
    const setId = q.set_id && q.set_id !== 'all' ? Number(q.set_id) : null;
    const paperId = q.paper_id && q.paper_id !== 'all' ? Number(q.paper_id) : null;
    const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;
    const coId = q.co_id && q.co_id !== 'all' ? Number(q.co_id) : null;
    const bloomLevel = q.bloom_level && q.bloom_level !== 'all' ? Number(q.bloom_level) : null;
    const qtype =
      q.qtype && q.qtype !== 'all' && (QUESTION_TYPES as readonly string[]).includes(String(q.qtype))
        ? String(q.qtype)
        : null;
    const search = q.search && String(q.search).trim() ? `%${String(q.search).trim()}%` : null;

    const whereSql = `
      WHERE ($1::bigint IS NULL OR pq.set_id = $1)
        AND ($2::bigint IS NULL OR ps.paper_id = $2)
        AND ($3::bigint IS NULL OR qu.course_id = $3)
        AND ($4::bigint IS NULL OR qu.co_id = $4)
        AND ($5::smallint IS NULL OR qu.bloom_level = $5)
        AND ($6::text IS NULL OR qu.qtype = $6)
        AND (
          $7::text IS NULL
          OR qu.body ILIKE $7
          OR ps.label ILIKE $7
          OR e.name ILIKE $7
          OR c.code ILIKE $7
        )
    `;
    const params = [setId, paperId, courseId, coId, bloomLevel, qtype, search];
    return { whereSql, params };
  }

  async listPaperQuestions(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const { whereSql, params } = this.buildPaperQuestionFilters(q);

      const sortMap: Record<string, string> = {
        seq: 'pq.seq',
        marks: 'pq.marks',
        bloom_level: 'qu.bloom_level',
        set_id: 'pq.set_id',
      };
      const sortCol = sortMap[String(q.sort_by || '')] || 'pq.seq';
      const sortDir = String(q.sort_dir || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM paper_question pq
         JOIN paper_set ps ON ps.id = pq.set_id
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN exam e ON e.id = ep.exam_id
         JOIN question qu ON qu.id = pq.question_id
         JOIN course c ON c.id = qu.course_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT pq.set_id::text, ps.label AS set_label, ps.paper_id::text,
                e.name AS exam_name, e.status AS exam_status,
                pq.question_id::text, pq.seq, pq.marks::text,
                qu.course_id::text, c.code AS course_code, c.title AS course_title,
                qu.qtype, qu.body, qu.bloom_level, qu.difficulty, qu.is_active,
                co.code AS co_code, pi.code AS pi_code, su.seq AS unit_seq
         FROM paper_question pq
         JOIN paper_set ps ON ps.id = pq.set_id
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN exam e ON e.id = ep.exam_id
         JOIN question qu ON qu.id = pq.question_id
         JOIN course c ON c.id = qu.course_id
         LEFT JOIN course_outcome co ON co.id = qu.co_id
         LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
         LEFT JOIN syllabus_unit su ON su.id = qu.unit_id
         ${whereSql}
         ORDER BY pq.set_id DESC, ${sortCol} ${sortDir}, pq.question_id ASC
         LIMIT $8 OFFSET $9`,
        [...params, limit, offset]
      );

      const total = countRes.rows[0]?.total || 0;
      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          bloom_label: r.bloom_level ? BLOOM_LABELS[r.bloom_level] : null,
          is_published: r.exam_status === 'published',
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  private async getPaperQuestionInTx(query: any, setId: string, questionId: string) {
    const res = await query(
      `SELECT pq.set_id::text, ps.label AS set_label, ps.paper_id::text,
              e.name AS exam_name, e.status AS exam_status,
              pq.question_id::text, pq.seq, pq.marks::text,
              qu.course_id::text, c.code AS course_code, c.title AS course_title,
              qu.qtype, qu.body, qu.options, qu.answer_key, qu.explanation,
              qu.bloom_level, qu.difficulty, qu.is_active,
              co.code AS co_code, pi.code AS pi_code
       FROM paper_question pq
       JOIN paper_set ps ON ps.id = pq.set_id
       JOIN exam_paper ep ON ep.id = ps.paper_id
       JOIN exam e ON e.id = ep.exam_id
       JOIN question qu ON qu.id = pq.question_id
       JOIN course c ON c.id = qu.course_id
       LEFT JOIN course_outcome co ON co.id = qu.co_id
       LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
       WHERE pq.set_id = $1 AND pq.question_id = $2`,
      [Number(setId), Number(questionId)]
    );
    if (res.rows.length === 0) {
      throw new HttpException(
        {
          title: 'Paper Question Not Found',
          code: 'PAPER_QUESTION_NOT_FOUND',
          message: `Question '${questionId}' is not in paper set '${setId}'.`,
        },
        HttpStatus.NOT_FOUND
      );
    }
    return res.rows[0];
  }

  async getPaperQuestion(setId: string, questionId: string) {
    return this.tenantDb.execute(async ({ query }) => this.getPaperQuestionInTx(query, setId, questionId));
  }

  async addPaperQuestion(dto: UpsertPaperQuestionDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const setId = Number(dto.set_id);
      const questionId = Number(dto.question_id);

      const psRes = await query(
        `SELECT ps.id, e.status AS exam_status
         FROM paper_set ps
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN exam e ON e.id = ep.exam_id
         WHERE ps.id = $1`,
        [setId]
      );
      if (psRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Paper Set Not Found', code: 'PAPER_SET_NOT_FOUND', message: `Paper set '${setId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (psRes.rows[0].exam_status === 'published') {
        throw new HttpException(
          {
            title: 'Paper Already Published',
            code: 'PAPER_ALREADY_PUBLISHED',
            message: 'Cannot add questions to an already published examination paper.',
          },
          HttpStatus.CONFLICT
        );
      }

      const qRes = await query(`SELECT id, default_marks::text, is_active FROM question WHERE id = $1`, [questionId]);
      if (qRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Question Not Found', code: 'QUESTION_NOT_FOUND', message: `Question '${questionId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (!qRes.rows[0].is_active) {
        throw new HttpException(
          {
            title: 'Inactive Question',
            code: 'QUESTION_INACTIVE',
            message: 'Inactive questions cannot be added to new paper sets.',
          },
          HttpStatus.CONFLICT
        );
      }

      const dup = await query(`SELECT 1 FROM paper_question WHERE set_id = $1 AND question_id = $2`, [setId, questionId]);
      if (dup.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Question Already in Set',
            code: 'QUESTION_ALREADY_IN_SET',
            message: 'This question is already included in the selected paper set.',
          },
          HttpStatus.CONFLICT
        );
      }

      let seq = dto.seq ? Number(dto.seq) : 0;
      if (!seq) {
        const nextSeqRes = await query(
          `SELECT COALESCE(MAX(seq), 0)::int + 1 AS next_seq FROM paper_question WHERE set_id = $1`,
          [setId]
        );
        seq = nextSeqRes.rows[0]?.next_seq || 1;
      }

      const marks = this.formatDecimal2(dto.marks ?? qRes.rows[0].default_marks, qRes.rows[0].default_marks);
      if (Number(marks) <= 0 || Number(marks) > 999.99) {
        throw new HttpException(
          { title: 'Invalid Marks', code: 'INVALID_MARKS', message: 'Question marks must be between 0.01 and 999.99.' },
          HttpStatus.BAD_REQUEST
        );
      }

      await query(
        `INSERT INTO paper_question (set_id, question_id, seq, marks)
         VALUES ($1, $2, $3, $4::numeric)`,
        [setId, questionId, seq, marks]
      );

      return this.getPaperQuestionInTx(query, String(setId), String(questionId));
    });
  }

  async updatePaperQuestion(setId: string, questionId: string, dto: UpdatePaperQuestionItemDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const exRes = await query(
        `SELECT pq.seq, pq.marks::text, e.status AS exam_status
         FROM paper_question pq
         JOIN paper_set ps ON ps.id = pq.set_id
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN exam e ON e.id = ep.exam_id
         WHERE pq.set_id = $1 AND pq.question_id = $2`,
        [Number(setId), Number(questionId)]
      );
      if (exRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Paper Question Not Found',
            code: 'PAPER_QUESTION_NOT_FOUND',
            message: `Question '${questionId}' is not in paper set '${setId}'.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      if (exRes.rows[0].exam_status === 'published') {
        throw new HttpException(
          {
            title: 'Paper Already Published',
            code: 'PAPER_ALREADY_PUBLISHED',
            message: 'Cannot modify question sequence or marks on a published examination paper.',
          },
          HttpStatus.CONFLICT
        );
      }

      const seq = dto.seq !== undefined ? Number(dto.seq) : Number(exRes.rows[0].seq);
      const marks = dto.marks !== undefined ? this.formatDecimal2(dto.marks, exRes.rows[0].marks) : exRes.rows[0].marks;
      if (Number(marks) <= 0) {
        throw new HttpException(
          { title: 'Invalid Marks', code: 'INVALID_MARKS', message: 'Marks must be greater than 0.' },
          HttpStatus.BAD_REQUEST
        );
      }

      await query(
        `UPDATE paper_question SET seq = $1, marks = $2::numeric WHERE set_id = $3 AND question_id = $4`,
        [seq, marks, Number(setId), Number(questionId)]
      );
      return this.getPaperQuestionInTx(query, setId, questionId);
    });
  }

  async removePaperQuestion(setId: string, questionId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const exRes = await query(
        `SELECT e.status AS exam_status
         FROM paper_question pq
         JOIN paper_set ps ON ps.id = pq.set_id
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN exam e ON e.id = ep.exam_id
         WHERE pq.set_id = $1 AND pq.question_id = $2`,
        [Number(setId), Number(questionId)]
      );
      if (exRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Paper Question Not Found',
            code: 'PAPER_QUESTION_NOT_FOUND',
            message: `Question '${questionId}' is not in paper set '${setId}'.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      if (exRes.rows[0].exam_status === 'published') {
        throw new HttpException(
          {
            title: 'Paper Already Published',
            code: 'PAPER_ALREADY_PUBLISHED',
            message: 'Questions cannot be removed from a published examination paper.',
          },
          HttpStatus.CONFLICT
        );
      }

      await query(`DELETE FROM paper_question WHERE set_id = $1 AND question_id = $2`, [
        Number(setId),
        Number(questionId),
      ]);
      return { deleted: true, set_id: String(setId), question_id: String(questionId) };
    });
  }

  getPaperQuestionsImportTemplate(): string {
    return ['set_id,question_id,seq,marks', '1,1,1,2.00', '1,2,2,8.00'].join('\n');
  }

  async importPaperQuestionsCsv(dto: QuestionBankImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      let okRows = 0;
      const errors: Array<{ row: number; code: string; message: string; raw: Record<string, string> }> = [];

      for (let idx = 0; idx < rows.length; idx++) {
        const r = rows[idx];
        const rowNo = idx + 2;
        const sp = `sp_qb_pq_${idx}`;
        await query(`SAVEPOINT ${sp}`);
        try {
          const setId = Number(r.set_id);
          const questionId = Number(r.question_id);
          const seq = Number(r.seq || idx + 1);
          if (!setId || Number.isNaN(setId)) {
            throw { code: 'INVALID_SET_ID', message: 'Valid numeric set_id is required' };
          }
          if (!questionId || Number.isNaN(questionId)) {
            throw { code: 'INVALID_QUESTION_ID', message: 'Valid numeric question_id is required' };
          }
          if (!Number.isInteger(seq) || seq < 1) {
            throw { code: 'INVALID_SEQ', message: 'seq must be a positive integer' };
          }

          const psRes = await query(
            `SELECT ps.id, e.status AS exam_status
             FROM paper_set ps
             JOIN exam_paper ep ON ep.id = ps.paper_id
             JOIN exam e ON e.id = ep.exam_id
             WHERE ps.id = $1`,
            [setId]
          );
          if (psRes.rows.length === 0) {
            throw { code: 'PAPER_SET_NOT_FOUND', message: `Paper set '${setId}' not found` };
          }
          if (psRes.rows[0].exam_status === 'published') {
            throw { code: 'PAPER_ALREADY_PUBLISHED', message: `Paper set '${setId}' belongs to a published exam` };
          }

          const qRes = await query(`SELECT id, default_marks::text, is_active FROM question WHERE id = $1`, [questionId]);
          if (qRes.rows.length === 0) {
            throw { code: 'QUESTION_NOT_FOUND', message: `Question '${questionId}' not found` };
          }
          if (!qRes.rows[0].is_active) {
            throw { code: 'QUESTION_INACTIVE', message: `Question '${questionId}' is inactive` };
          }

          let marks = qRes.rows[0].default_marks;
          if ((r.marks || '').trim()) {
            try {
              marks = this.formatDecimal2(r.marks, marks);
            } catch {
              throw { code: 'INVALID_MARKS', message: `Invalid marks '${r.marks}'` };
            }
          }
          if (Number(marks) <= 0) {
            throw { code: 'INVALID_MARKS', message: 'marks must be greater than 0' };
          }

          await query(
            `INSERT INTO paper_question (set_id, question_id, seq, marks)
             VALUES ($1, $2, $3, $4::numeric)
             ON CONFLICT (set_id, question_id) DO UPDATE SET seq = EXCLUDED.seq, marks = EXCLUDED.marks`,
            [setId, questionId, seq, marks]
          );
          await query(`RELEASE SAVEPOINT ${sp}`);
          okRows++;
        } catch (err: any) {
          await query(`ROLLBACK TO SAVEPOINT ${sp}`);
          errors.push({
            row: rowNo,
            code: err?.code || 'ROW_VALIDATION_ERROR',
            message: err?.message || 'Invalid paper_question CSV row',
            raw: r,
          });
        }
      }

      const jobRes = await query(
        `INSERT INTO import_job (
           module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at
         )
         VALUES ('question_bank', 'paper_question', $1, 'done', $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id::text`,
        [dto.mode || 'upsert', rows.length, okRows, errors.length, JSON.stringify(errors), uid]
      );

      return {
        import_job_id: jobRes.rows[0].id,
        entity: 'paper_question',
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
      };
    });
  }

  async exportPaperQuestionsCsv(q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const { whereSql, params } = this.buildPaperQuestionFilters(q);
      const res = await query(
        `SELECT pq.set_id::text, ps.label AS set_label, ps.paper_id::text, e.name AS exam_name,
                e.status AS exam_status, pq.question_id::text, pq.seq, pq.marks::text,
                c.code AS course_code, qu.qtype, qu.bloom_level, co.code AS co_code, qu.body
         FROM paper_question pq
         JOIN paper_set ps ON ps.id = pq.set_id
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN exam e ON e.id = ep.exam_id
         JOIN question qu ON qu.id = pq.question_id
         JOIN course c ON c.id = qu.course_id
         LEFT JOIN course_outcome co ON co.id = qu.co_id
         ${whereSql}
         ORDER BY pq.set_id ASC, pq.seq ASC`,
        params
      );

      const header =
        'set_id,set_label,paper_id,exam_name,exam_status,question_id,seq,marks,course_code,qtype,bloom_level,co_code,body';
      const lines = res.rows.map((r: any) =>
        [
          r.set_id,
          r.set_label,
          r.paper_id,
          r.exam_name,
          r.exam_status,
          r.question_id,
          r.seq,
          r.marks,
          r.course_code,
          r.qtype,
          r.bloom_level ?? '',
          r.co_code ?? '',
          r.body,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
      const csv = [header, ...lines].join('\n');
      const exp = await this.recordExportJobInTx(
        query,
        'question_bank_paper_questions',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );

      return { ...exp, row_count: res.rows.length, csv };
    });
  }

  async getImportJobErrorsCsv(jobId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id::text, entity, errors
         FROM import_job
         WHERE id = $1 AND module_code = 'question_bank'`,
        [Number(jobId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Import Job Not Found', code: 'IMPORT_JOB_NOT_FOUND', message: `Import job '${jobId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const errs: Array<{ row: number; code: string; message: string; raw: any }> = res.rows[0].errors || [];
      const header = 'row_number,error_code,message,raw_row_json';
      const lines = errs.map((e) =>
        [e.row, e.code, e.message, JSON.stringify(e.raw || {})].map((v) => this.escapeCsv(v)).join(',')
      );
      return [header, ...lines].join('\n');
    });
  }
}
