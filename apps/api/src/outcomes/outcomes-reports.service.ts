import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { OutcomesService } from './outcomes.service.js';
import { OutcomesPrintDto, UpsertOutcomesTemplateDto } from './dto/outcomes.dto.js';

@Injectable()
export class OutcomesReportsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly core: OutcomesService
  ) {}

  // =========================================================================
  // 1. OUTCOME DASHBOARD OVERVIEW & LOOKUPS
  // =========================================================================

  async getDashboardOverview(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const progId = q.program_id && q.program_id !== 'all' ? Number(q.program_id) : null;

      const kpiRes = await query(
        `SELECT
           (SELECT COUNT(*)::int FROM program_outcome po JOIN program p ON p.id = po.program_id
            WHERE po.kind = 'PO' AND po.is_active = true
              AND ($1::bigint IS NULL OR p.department_id = $1)
              AND ($2::bigint IS NULL OR po.program_id = $2)) AS total_pos,
           (SELECT COUNT(*)::int FROM program_outcome po JOIN program p ON p.id = po.program_id
            WHERE po.kind = 'PSO' AND po.is_active = true
              AND ($1::bigint IS NULL OR p.department_id = $1)
              AND ($2::bigint IS NULL OR po.program_id = $2)) AS total_psos,
           (SELECT COUNT(*)::int FROM program_educational_objective peo JOIN program p ON p.id = peo.program_id
            WHERE peo.is_active = true
              AND ($1::bigint IS NULL OR p.department_id = $1)
              AND ($2::bigint IS NULL OR peo.program_id = $2)) AS total_peos,
           (SELECT COUNT(*)::int FROM department_mission dm
            WHERE dm.is_active = true AND ($1::bigint IS NULL OR dm.department_id = $1)) AS total_missions,
           (SELECT COUNT(*)::int FROM competency) AS total_competencies,
           (SELECT COUNT(*)::int FROM performance_indicator) AS total_performance_indicators,
           (SELECT COUNT(*)::int FROM course_outcome co JOIN course c ON c.id = co.course_id
            WHERE co.is_active = true AND ($1::bigint IS NULL OR c.department_id = $1)) AS total_course_outcomes,
           (SELECT COUNT(*)::int FROM co_po_map) AS total_co_po_mappings,
           (SELECT COUNT(*)::int FROM peo_mission_map) AS total_peo_mission_mappings,
           (SELECT ROUND(COALESCE(AVG(value), 0)::numeric, 2)::text FROM attainment_result
            WHERE outcome_type = 'CO' AND method = 'final') AS avg_co_attainment,
           (SELECT ROUND(COALESCE(AVG(value), 0)::numeric, 2)::text FROM attainment_result
            WHERE outcome_type IN ('PO', 'PSO') AND method = 'final') AS avg_po_attainment`,
        [deptId, progId]
      );

      const ayRes = await query(
        `SELECT id::text, label, starts_on::text, ends_on::text, is_current
         FROM academic_year ORDER BY is_current DESC, id DESC`
      );
      const deptsRes = await query(
        `SELECT id::text, code, name FROM department WHERE is_active = true ORDER BY name ASC`
      );
      const progsRes = await query(
        `SELECT p.id::text, p.department_id::text, d.code AS department_code, p.code, p.name, p.level
         FROM program p JOIN department d ON d.id = p.department_id
         WHERE p.is_active = true ORDER BY p.code ASC`
      );
      const batchesRes = await query(
        `SELECT b.id::text, b.program_id::text, p.code AS program_code, b.start_year, b.end_year
         FROM batch b JOIN program p ON p.id = b.program_id
         ORDER BY b.start_year DESC, p.code ASC`
      );
      const coursesRes = await query(
        `SELECT c.id::text, c.department_id::text, d.code AS department_code, c.code, c.title, c.credits::text
         FROM course c JOIN department d ON d.id = c.department_id
         WHERE c.is_active = true ORDER BY c.code ASC`
      );
      const offeringsRes = await query(
        `SELECT co.id::text, co.course_id::text, c.code AS course_code, c.title AS course_title,
                d.code AS department_code, t.name AS term_name, ay.label AS academic_year_label,
                s.name AS section_name, s.batch_id::text, co.status
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section s ON s.id = co.section_id
         ORDER BY c.code ASC, co.id DESC`
      );
      const unitsRes = await query(
        `SELECT su.id::text, su.course_id::text, c.code AS course_code, su.seq, su.title
         FROM syllabus_unit su JOIN course c ON c.id = su.course_id
         ORDER BY c.code ASC, su.seq ASC`
      );
      const tmplRes = await query(
        `SELECT id::text, name, orientation, layout, body_html, is_default
         FROM document_template
         WHERE module_code = 'outcomes' AND is_active = true
         ORDER BY is_default DESC, id ASC`
      );

      const recentAttRes = await query(
        `SELECT ar.id::text, ar.offering_id::text, c.code AS course_code, c.title AS course_title,
                ar.outcome_type,
                CASE
                  WHEN ar.outcome_type = 'CO' THEN (SELECT cox.code FROM course_outcome cox WHERE cox.id = ar.outcome_id)
                  ELSE (SELECT pox.code FROM program_outcome pox WHERE pox.id = ar.outcome_id)
                END AS outcome_code,
                ar.method, ar.value::text, ar.attainment_level, ar.computed_at
         FROM attainment_result ar
         LEFT JOIN course_offering co ON co.id = ar.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         WHERE ar.method = 'final'
         ORDER BY ar.computed_at DESC, ar.id DESC
         LIMIT 20`
      );

      return {
        kpis: kpiRes.rows[0] || {},
        recent_attainment: recentAttRes.rows.map((r: any) => ({
          ...r,
          computed_at_ist: this.core.formatIstDateTime(r.computed_at),
        })),
        lookups: {
          academic_years: ayRes.rows,
          departments: deptsRes.rows,
          programs: progsRes.rows,
          batches: batchesRes.rows,
          courses: coursesRes.rows,
          offerings: offeringsRes.rows,
          syllabus_units: unitsRes.rows,
          templates: tmplRes.rows,
        },
      };
    });
  }

  // =========================================================================
  // 2. REPORTS SECTION (NEW VERSION) — ALL 13 OBE REPORTS + CSV EXPORT
  // =========================================================================

  async getReportSuite(reportKey: string, q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const progId = q.program_id && q.program_id !== 'all' ? Number(q.program_id) : null;
      const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;
      const courseCode = q.course_code ? `%${String(q.course_code).trim()}%` : null;
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;
      const batchId = q.batch_id && q.batch_id !== 'all' ? Number(q.batch_id) : null;
      const ayId = q.academic_year_id && q.academic_year_id !== 'all' ? Number(q.academic_year_id) : null;

      switch (reportKey) {
        case 'course_outcomes': {
          const res = await query(
            `SELECT d.code AS department_code, c.code AS course_code, c.title AS course_title,
                    co.code AS co_code, co.statement, co.bloom_level, co.target_pct::text, co.is_active
             FROM course_outcome co
             JOIN course c ON c.id = co.course_id
             JOIN department d ON d.id = c.department_id
             WHERE ($1::bigint IS NULL OR c.department_id = $1)
               AND ($2::bigint IS NULL OR co.course_id = $2)
             ORDER BY c.code ASC, co.code ASC`,
            [deptId, courseId]
          );
          return { report_key: 'course_outcomes', category: 'Desired Mapping', rows: res.rows };
        }

        case 'desired_co_po':
        case 'desired_co_po_justification': {
          const withJust = reportKey === 'desired_co_po_justification';
          const res = await query(
            `SELECT c.code AS course_code, c.title AS course_title,
                    co.code AS co_code, p.code AS program_code,
                    po.code AS po_code, po.kind AS po_kind,
                    m.strength AS mapped_strength,
                    COALESCE(m.desired_strength, m.strength) AS desired_strength,
                    m.is_published,
                    ${withJust ? 'm.justification,' : ''}
                    (COALESCE(m.desired_strength, m.strength) - m.strength)::int AS mapping_gap
             FROM co_po_map m
             JOIN course_outcome co ON co.id = m.co_id
             JOIN course c ON c.id = co.course_id
             JOIN program_outcome po ON po.id = m.po_id
             JOIN program p ON p.id = po.program_id
             WHERE ($1::bigint IS NULL OR c.department_id = $1)
               AND ($2::bigint IS NULL OR po.program_id = $2)
               AND ($3::bigint IS NULL OR co.course_id = $3)
             ORDER BY c.code ASC, co.code ASC, po.kind ASC, po.code ASC`,
            [deptId, progId, courseId]
          );
          return { report_key: reportKey, category: 'Desired Mapping', rows: res.rows };
        }

        case 'course_po_matrix': {
          const res = await query(
            `SELECT c.code AS course_code, c.title AS course_title,
                    p.code AS program_code, po.code AS po_code, po.kind AS po_kind,
                    ROUND(AVG(m.strength)::numeric, 2)::text AS avg_co_po_strength,
                    COALESCE((
                      SELECT ROUND(AVG(ar.value)::numeric, 2)::text
                      FROM attainment_result ar
                      JOIN course_offering coff ON coff.id = ar.offering_id
                      WHERE coff.course_id = c.id
                        AND ar.outcome_type = po.kind
                        AND ar.outcome_id = po.id
                        AND ar.method = 'final'
                    ), '0.00') AS achieved_po_attainment
             FROM co_po_map m
             JOIN course_outcome co ON co.id = m.co_id
             JOIN course c ON c.id = co.course_id
             JOIN program_outcome po ON po.id = m.po_id
             JOIN program p ON p.id = po.program_id
             WHERE ($1::bigint IS NULL OR c.department_id = $1)
               AND ($2::bigint IS NULL OR po.program_id = $2)
             GROUP BY c.id, c.code, c.title, p.code, po.id, po.code, po.kind
             ORDER BY c.code ASC, po.kind ASC, po.code ASC`,
            [deptId, progId]
          );
          return { report_key: 'course_po_matrix', category: 'Attainment', rows: res.rows };
        }

        case 'co_attainment':
        case 'course_code_co_attainment': {
          const res = await query(
            `SELECT c.code AS course_code, c.title AS course_title,
                    t.name AS term_name, s.name AS section_name,
                    co.code AS co_code, co.target_pct::text,
                    MAX(CASE WHEN ar.method = 'direct' THEN ar.value END)::text AS direct_attainment,
                    MAX(CASE WHEN ar.method = 'indirect' THEN ar.value END)::text AS indirect_attainment,
                    MAX(CASE WHEN ar.method = 'final' THEN ar.value END)::text AS final_attainment,
                    MAX(CASE WHEN ar.method = 'final' THEN ar.attainment_level END) AS attainment_level
             FROM attainment_result ar
             JOIN course_offering coff ON coff.id = ar.offering_id
             JOIN course c ON c.id = coff.course_id
             JOIN term t ON t.id = coff.term_id
             LEFT JOIN section s ON s.id = coff.section_id
             JOIN course_outcome co ON co.id = ar.outcome_id AND ar.outcome_type = 'CO'
             WHERE ($1::bigint IS NULL OR c.department_id = $1)
               AND ($2::bigint IS NULL OR coff.course_id = $2)
               AND ($3::text IS NULL OR c.code ILIKE $3)
               AND ($4::bigint IS NULL OR ar.offering_id = $4)
             GROUP BY c.code, c.title, t.name, s.name, co.code, co.target_pct, ar.offering_id
             ORDER BY c.code ASC, co.code ASC`,
            [deptId, courseId, courseCode, offeringId]
          );
          return { report_key: reportKey, category: 'Attainment', rows: res.rows };
        }

        case 'course_co_po_attainment': {
          const res = await query(
            `SELECT c.code AS course_code, c.title AS course_title,
                    co.code AS co_code,
                    po.code AS po_code, po.kind AS po_kind,
                    m.strength AS mapping_strength,
                    ar_co.value::text AS co_final_attainment,
                    ar_po.value::text AS po_final_attainment
             FROM co_po_map m
             JOIN course_outcome co ON co.id = m.co_id
             JOIN course c ON c.id = co.course_id
             JOIN program_outcome po ON po.id = m.po_id
             LEFT JOIN course_offering coff ON coff.course_id = c.id
             LEFT JOIN attainment_result ar_co
               ON ar_co.offering_id = coff.id AND ar_co.outcome_type = 'CO' AND ar_co.outcome_id = co.id AND ar_co.method = 'final'
             LEFT JOIN attainment_result ar_po
               ON ar_po.offering_id = coff.id AND ar_po.outcome_type = po.kind AND ar_po.outcome_id = po.id AND ar_po.method = 'final'
             WHERE ($1::bigint IS NULL OR c.department_id = $1)
               AND ($2::bigint IS NULL OR po.program_id = $2)
               AND ($3::bigint IS NULL OR c.id = $3)
             ORDER BY c.code ASC, co.code ASC, po.code ASC`,
            [deptId, progId, courseId]
          );
          return { report_key: 'course_co_po_attainment', category: 'Attainment', rows: res.rows };
        }

        case 'co_attainment_gap': {
          const cfg = await this.core.resolveEffectiveObeConfigInTx(query, progId, ayId);
          const desiredTarget = cfg.desiredTargetLevel;

          const res = await query(
            `SELECT c.code AS course_code, c.title AS course_title,
                    co.code AS co_code, co.statement,
                    ar.value::numeric AS achieved_final_value
             FROM attainment_result ar
             JOIN course_offering coff ON coff.id = ar.offering_id
             JOIN course c ON c.id = coff.course_id
             JOIN course_outcome co ON co.id = ar.outcome_id AND ar.outcome_type = 'CO'
             WHERE ar.method = 'final'
               AND ($1::bigint IS NULL OR c.department_id = $1)
               AND ($2::bigint IS NULL OR coff.course_id = $2)
               AND ($3::bigint IS NULL OR ar.offering_id = $3)
             ORDER BY c.code ASC, co.code ASC`,
            [deptId, courseId, offeringId]
          );

          return {
            report_key: 'co_attainment_gap',
            category: 'Attainment',
            desired_target_level: desiredTarget.toFixed(2),
            rows: res.rows.map((r: any) => {
              const achieved = Number(r.achieved_final_value || 0);
              const gap = this.core.round2(desiredTarget - achieved);
              return {
                course_code: r.course_code,
                course_title: r.course_title,
                co_code: r.co_code,
                statement: r.statement,
                desired_target_level: desiredTarget.toFixed(2),
                achieved_attainment: achieved.toFixed(2),
                attainment_gap: gap.toFixed(2),
                status: gap <= 0 ? 'Target Met' : 'Action Required',
              };
            }),
          };
        }

        case 'direct_attainment':
        case 'indirect_attainment': {
          const targetMethod = reportKey === 'direct_attainment' ? 'direct' : 'indirect';
          const res = await query(
            `SELECT c.code AS course_code, c.title AS course_title,
                    ar.outcome_type,
                    CASE
                      WHEN ar.outcome_type = 'CO' THEN (SELECT cox.code FROM course_outcome cox WHERE cox.id = ar.outcome_id)
                      ELSE (SELECT pox.code FROM program_outcome pox WHERE pox.id = ar.outcome_id)
                    END AS outcome_code,
                    ar.method, ar.pct_students::text, ar.value::text, ar.attainment_level
             FROM attainment_result ar
             JOIN course_offering coff ON coff.id = ar.offering_id
             JOIN course c ON c.id = coff.course_id
             WHERE ar.method = $1
               AND ($2::bigint IS NULL OR c.department_id = $2)
               AND ($3::bigint IS NULL OR coff.course_id = $3)
               AND ($4::bigint IS NULL OR ar.offering_id = $4)
             ORDER BY c.code ASC, ar.outcome_type ASC, outcome_code ASC`,
            [targetMethod, deptId, courseId, offeringId]
          );
          return { report_key: reportKey, category: 'Attainment', rows: res.rows };
        }

        case 'instructor_direct_attainment': {
          const res = await query(
            `SELECT em.employee_code,
                    trim(concat(pe.first_name, ' ', COALESCE(pe.last_name, ''))) AS instructor_name,
                    c.code AS course_code, c.title AS course_title,
                    co.code AS co_code,
                    ar.pct_students::text, ar.value::text AS direct_attainment
             FROM attainment_result ar
             JOIN course_offering coff ON coff.id = ar.offering_id
             JOIN course c ON c.id = coff.course_id
             JOIN course_outcome co ON co.id = ar.outcome_id AND ar.outcome_type = 'CO'
             LEFT JOIN offering_faculty ofa ON ofa.offering_id = coff.id
             LEFT JOIN employee em ON em.id = ofa.employee_id
             LEFT JOIN person pe ON pe.id = em.person_id
             WHERE ar.method = 'direct'
               AND ($1::bigint IS NULL OR c.department_id = $1)
               AND ($2::bigint IS NULL OR ar.offering_id = $2)
             ORDER BY instructor_name ASC NULLS LAST, c.code ASC, co.code ASC`,
            [deptId, offeringId]
          );
          return { report_key: 'instructor_direct_attainment', category: 'Attainment', rows: res.rows };
        }

        case 'batch_wise_outcome': {
          const res = await query(
            `SELECT p.code AS program_code,
                    COALESCE(b.start_year::text || '-' || b.end_year::text, 'All Cohorts') AS batch_label,
                    ar.outcome_type,
                    CASE
                      WHEN ar.outcome_type = 'CO' THEN (SELECT cox.code FROM course_outcome cox WHERE cox.id = ar.outcome_id)
                      ELSE (SELECT pox.code FROM program_outcome pox WHERE pox.id = ar.outcome_id)
                    END AS outcome_code,
                    ROUND(AVG(CASE WHEN ar.method = 'direct' THEN ar.value END)::numeric, 2)::text AS direct_avg,
                    ROUND(AVG(CASE WHEN ar.method = 'indirect' THEN ar.value END)::numeric, 2)::text AS indirect_avg,
                    ROUND(AVG(CASE WHEN ar.method = 'final' THEN ar.value END)::numeric, 2)::text AS final_avg
             FROM attainment_result ar
             LEFT JOIN batch b ON b.id = ar.batch_id
             LEFT JOIN program p ON p.id = b.program_id
             WHERE ($1::bigint IS NULL OR ar.batch_id = $1)
               AND ($2::bigint IS NULL OR b.program_id = $2)
             GROUP BY p.code, b.start_year, b.end_year, ar.outcome_type, ar.outcome_id
             ORDER BY batch_label DESC, ar.outcome_type ASC, outcome_code ASC`,
            [batchId, progId]
          );
          return { report_key: 'batch_wise_outcome', category: 'Outcome', rows: res.rows };
        }

        default: {
          // combined_direct_indirect
          const res = await query(
            `SELECT c.code AS course_code, c.title AS course_title,
                    ar.outcome_type,
                    CASE
                      WHEN ar.outcome_type = 'CO' THEN (SELECT cox.code FROM course_outcome cox WHERE cox.id = ar.outcome_id)
                      ELSE (SELECT pox.code FROM program_outcome pox WHERE pox.id = ar.outcome_id)
                    END AS outcome_code,
                    MAX(CASE WHEN ar.method = 'direct' THEN ar.value END)::text AS direct_value,
                    MAX(CASE WHEN ar.method = 'indirect' THEN ar.value END)::text AS indirect_value,
                    MAX(CASE WHEN ar.method = 'final' THEN ar.value END)::text AS combined_final_value
             FROM attainment_result ar
             LEFT JOIN course_offering coff ON coff.id = ar.offering_id
             LEFT JOIN course c ON c.id = coff.course_id
             WHERE ($1::bigint IS NULL OR c.department_id = $1)
               AND ($2::bigint IS NULL OR ar.offering_id = $2)
             GROUP BY c.code, c.title, ar.outcome_type, ar.outcome_id
             ORDER BY c.code ASC NULLS LAST, ar.outcome_type ASC, outcome_code ASC`,
            [deptId, offeringId]
          );
          return { report_key: 'combined_direct_indirect', category: 'Outcome', rows: res.rows };
        }
      }
    });
  }

  async exportReportCsv(reportKey: string, q: Record<string, any>, user?: any) {
    const rep: any = await this.getReportSuite(reportKey, q);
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
        `outcomes_report_${reportKey}`,
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: rows.length, csv };
    });
  }

  // =========================================================================
  // 3. EDITABLE DOCUMENT_TEMPLATE & WORKER PDF PRINT
  // =========================================================================

  private interpolate(html: string, vars: Record<string, string>): string {
    return (html || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) => vars[k] ?? '');
  }

  private buildPdfBuffer(htmlText: string, orientation: string): Buffer {
    const clean = htmlText
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 320)
      .replace(/[()\\]/g, '');
    const mediaBox = orientation === 'landscape' ? '[0 0 842 595]' : '[0 0 595 842]';
    const stream = `BT /F1 10 Tf 36 540 Td (${clean}) Tj ET`;
    const pdf = [
      '%PDF-1.4',
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox ${mediaBox} /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj`,
      '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
      `5 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj`,
      'xref',
      '0 6',
      '0000000000 65535 f ',
      'trailer << /Size 6 /Root 1 0 R >>',
      'startxref',
      '0',
      '%%EOF',
    ].join('\n');
    return Buffer.from(pdf, 'utf8');
  }

  private async ensureDefaultTemplateInTx(query: any, userId?: number | null) {
    const res = await query(
      `SELECT * FROM document_template
       WHERE module_code = 'outcomes' AND is_active = true
       ORDER BY is_default DESC, id ASC LIMIT 1`
    );
    if (res.rows.length > 0) return res.rows[0];

    const ins = await query(
      `INSERT INTO document_template (
         module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
       )
       VALUES (
         'outcomes', 'result_report', 'Official NBA / NAAC Outcome-Based Education Attainment Register',
         'A4', 'landscape',
         jsonb_build_object(
           'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — {{report_title}}</h2></header>',
           'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Outcome-Based Education (OBE) Register | Printed {{printed_timestamp}}</footer>'
         ),
         '<div><h3>Executive Summary</h3>{{summary_html}}<h3>OBE Matrix &amp; Attainment Details</h3>{{table_html}}</div>',
         ARRAY['institute_name','institute_code','report_title','summary_html','table_html','printed_timestamp'],
         true, true, $1
       )
       RETURNING *`,
      [userId || null]
    );
    return ins.rows[0];
  }

  async upsertTemplate(dto: UpsertOutcomesTemplateDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      if (dto.is_default) {
        await query(`UPDATE document_template SET is_default = false WHERE module_code = 'outcomes'`);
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
           WHERE id = $6 AND module_code = 'outcomes'
           RETURNING id::text, name, orientation, layout, body_html, is_default`,
          [dto.name.trim(), dto.orientation || 'landscape', JSON.stringify(layout), dto.body_html || null, dto.is_default ?? true, Number(dto.id)]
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
           'outcomes', 'result_report', $1, 'A4', $2, $3::jsonb, $4,
           ARRAY['institute_name','institute_code','report_title','summary_html','table_html','printed_timestamp'],
           $5, true, $6
         )
         RETURNING id::text, name, orientation, layout, body_html, is_default`,
        [dto.name.trim(), dto.orientation || 'landscape', JSON.stringify(layout), dto.body_html || defaultBody, dto.is_default ?? true, uid]
      );
      return ins.rows[0];
    });
  }

  async printDossier(dto: OutcomesPrintDto, user?: any) {
    const reportType = dto.report_type || 'combined_direct_indirect';
    let reportTitle = `Outcome-Based Education Report (${reportType})`;
    let summaryHtml = '';
    let tableHtml = '';

    if (reportType === 'po_pso') {
      reportTitle = 'Program Outcomes (PO / PSO), Competency Levels & Performance Indicators';
      const pos = await this.core.listProgramOutcomes({ program_id: dto.program_id, department_id: dto.department_id });
      summaryHtml = `<p>Total PO / PSO Definitions: <strong>${pos.total}</strong></p>`;
      tableHtml = `<ul>${pos.data.map((p: any) => `<li><strong>[${p.kind}] ${p.code}:</strong> ${p.statement}</li>`).join('')}</ul>`;
    } else if (reportType === 'peo') {
      reportTitle = 'Program Educational Objectives (PEO) Register';
      const peos = await this.core.listPeos({ program_id: dto.program_id, department_id: dto.department_id });
      summaryHtml = `<p>Total PEOs: <strong>${peos.total}</strong></p>`;
      tableHtml = `<ul>${peos.data.map((p: any) => `<li><strong>${p.code}:</strong> ${p.statement}</li>`).join('')}</ul>`;
    } else if (reportType === 'mission') {
      reportTitle = 'Department Vision & Mission Statements';
      const ms = await this.core.listMissions({ department_id: dto.department_id });
      summaryHtml = `<p>Total Statements: <strong>${ms.total}</strong></p>`;
      tableHtml = `<ul>${ms.data.map((m: any) => `<li><strong>[${m.kind}] ${m.code}:</strong> ${m.statement}</li>`).join('')}</ul>`;
    } else if (reportType === 'settings') {
      reportTitle = `OBE Attainment Range & Weightage Configuration (${dto.setting_kind || 'all'})`;
      const st = await this.core.listObeSettings({
        program_id: dto.program_id,
        academic_year_id: dto.academic_year_id,
        kind: dto.setting_kind,
      });
      summaryHtml = `<p>Total Configured Rules: <strong>${st.total}</strong></p>`;
      tableHtml = `<ul>${st.settings.map((s: any) => `<li><strong>${s.kind}:</strong> ${JSON.stringify(s.config)}</li>`).join('')}</ul>`;
    } else {
      const rep: any = await this.getReportSuite(reportType, {
        department_id: dto.department_id,
        program_id: dto.program_id,
        course_id: dto.course_id,
        offering_id: dto.offering_id,
        batch_id: dto.batch_id,
        academic_year_id: dto.academic_year_id,
      });
      summaryHtml = `<p>Category: <strong>${rep.category || 'OBE'}</strong> | Rows: <strong>${(rep.rows || []).length}</strong></p>`;
      tableHtml = `<table><tbody>${(rep.rows || [])
        .slice(0, 30)
        .map((r: any) => `<tr>${Object.values(r).map((v) => `<td>${v ?? ''}</td>`).join('')}</tr>`)
        .join('')}</tbody></table>`;
    }

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      let tmpl = await this.ensureDefaultTemplateInTx(query, uid);
      if (dto.template_id) {
        const tRes = await query(
          `SELECT * FROM document_template WHERE id = $1 AND module_code = 'outcomes'`,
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

      const pdfBuf = this.buildPdfBuffer(renderedHtml, tmpl.orientation || 'landscape');
      const exp = await this.core.recordExportJobInTx(
        query,
        `print_outcomes_${reportType}`,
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
        export_job_id: exp.export_job_id,
        file_id: exp.file_id,
        rendered_html: renderedHtml,
        pdf_base64: pdfBuf.toString('base64'),
      };
    });
  }
}
