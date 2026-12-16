import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  ComputeAttainmentDto,
  OBE_MISSION_KINDS,
  OBE_PO_KINDS,
  OBE_SETTING_KINDS,
  OutcomesImportCsvDto,
  UpsertAttainmentRuleDto,
  UpsertCompetencyDto,
  UpsertDepartmentMissionDto,
  UpsertObeCoPoMapDto,
  UpsertObeCourseOutcomeDto,
  UpsertObeSettingDto,
  UpsertPeoDto,
  UpsertPeoMissionMapDto,
  UpsertPerformanceIndicatorDto,
  UpsertProgramOutcomeDto,
  UpsertUnitCoMapDto,
} from './dto/outcomes.dto.js';

export interface AttainmentBand {
  level: number;
  min: number;
  max?: number;
}

@Injectable()
export class OutcomesService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // HELPERS: EXACT DECIMAL ROUNDING, IST FORMATTING, CSV & EXPORT JOBS
  // =========================================================================

  round2(n: number): number {
    return Math.round((n + Number.EPSILON) * 100) / 100;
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
    const s = String(val);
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

  private parsePagination(q: Record<string, any>) {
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
    userId?: string | number | null
  ) {
    const uid = userId ? Number(userId) : null;
    const ext = format === 'pdf' ? 'pdf' : 'csv';
    const mime = format === 'pdf' ? 'application/pdf' : 'text/csv';
    const fileName = `${reportCode}_${Date.now()}.${ext}`;
    const storageKey = `exports/outcomes/${fileName}`;

    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id::text`,
      [storageKey, fileName, mime, payloadBytes.byteLength, uid]
    );
    const fileId = fileRes.rows[0].id;

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('outcomes', $1, $2, $3::jsonb, 'done', $4, $5) RETURNING id::text`,
      [reportCode, format, JSON.stringify(filters || {}), Number(fileId), uid]
    );

    return { export_job_id: jobRes.rows[0].id, file_id: fileId, file_name: fileName };
  }

  // =========================================================================
  // 1. PROGRAM OUTCOMES (PO / PSO), COMPETENCIES (CL) & PERFORMANCE INDICATORS (PI)
  // =========================================================================

  async listProgramOutcomes(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const progId = q.program_id && q.program_id !== 'all' ? Number(q.program_id) : null;
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const kind = q.kind && ['PO', 'PSO'].includes(String(q.kind).toUpperCase()) ? String(q.kind).toUpperCase() : null;
      const activeFilter = q.is_active === 'true' ? true : q.is_active === 'false' ? false : null;
      const search = q.search ? `%${String(q.search).trim()}%` : null;

      const whereSql = `
        WHERE po.kind IN ('PO', 'PSO')
          AND ($1::bigint IS NULL OR po.program_id = $1)
          AND ($2::bigint IS NULL OR p.department_id = $2)
          AND ($3::text IS NULL OR po.kind = $3)
          AND ($4::boolean IS NULL OR po.is_active = $4)
          AND ($5::text IS NULL OR po.code ILIKE $5 OR po.statement ILIKE $5 OR p.code ILIKE $5)
      `;
      const params = [progId, deptId, kind, activeFilter, search];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM program_outcome po
         JOIN program p ON p.id = po.program_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT po.id::text, po.program_id::text, p.code AS program_code, p.name AS program_name,
                p.department_id::text, d.code AS department_code, d.name AS department_name,
                po.code, po.kind, po.statement, po.is_active
         FROM program_outcome po
         JOIN program p ON p.id = po.program_id
         JOIN department d ON d.id = p.department_id
         ${whereSql}
         ORDER BY p.code ASC, po.kind ASC, po.code ASC
         LIMIT $6 OFFSET $7`,
        [...params, limit, offset]
      );

      const poIds = rowsRes.rows.map((r: any) => Number(r.id));
      let comps: any[] = [];
      let pis: any[] = [];

      if (poIds.length > 0) {
        const compRes = await query(
          `SELECT id::text, po_id::text, code, statement
           FROM competency
           WHERE po_id = ANY($1::bigint[])
           ORDER BY code ASC, id ASC`,
          [poIds]
        );
        comps = compRes.rows;

        const piRes = await query(
          `SELECT pi.id::text, pi.po_id::text, pi.competency_id::text, c.code AS competency_code,
                  pi.code, pi.statement
           FROM performance_indicator pi
           LEFT JOIN competency c ON c.id = pi.competency_id
           WHERE pi.po_id = ANY($1::bigint[])
           ORDER BY pi.code ASC, pi.id ASC`,
          [poIds]
        );
        pis = piRes.rows;
      }

      const data = rowsRes.rows.map((po: any) => {
        const poComps = comps
          .filter((c) => c.po_id === po.id)
          .map((c) => ({
            ...c,
            performance_indicators: pis.filter((pi) => pi.competency_id === c.id),
          }));
        const unlinkedPis = pis.filter((pi) => pi.po_id === po.id && !pi.competency_id);
        return {
          ...po,
          competencies: poComps,
          performance_indicators: pis.filter((pi) => pi.po_id === po.id),
          unlinked_performance_indicators: unlinkedPis,
        };
      });

      return {
        data,
        total: countRes.rows[0]?.total || 0,
        page,
        limit,
        po_vs_pso_guide: {
          PO: 'Program Outcomes (PO1–PO12) represent broad engineering/graduate attributes defined across all programmes (e.g., engineering knowledge, problem analysis, ethics, teamwork, lifelong learning).',
          PSO: 'Program Specific Outcomes (PSO1–PSO4) describe specialized technical capabilities unique to a particular discipline or degree programme (e.g., designing cloud-native distributed systems in B.Tech CSE).',
        },
      };
    });
  }

  async upsertProgramOutcome(dto: UpsertProgramOutcomeDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const upd = await query(
          `UPDATE program_outcome
           SET program_id = $1,
               code = $2,
               kind = $3,
               statement = $4,
               is_active = COALESCE($5, is_active)
           WHERE id = $6
           RETURNING id::text, program_id::text, code, kind, statement, is_active`,
          [
            Number(dto.program_id),
            dto.code.trim().toUpperCase(),
            dto.kind,
            dto.statement.trim(),
            dto.is_active ?? null,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Program Outcome Not Found', code: 'PO_NOT_FOUND', message: `PO/PSO '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO program_outcome (program_id, code, kind, statement, is_active)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (program_id, code)
         DO UPDATE SET kind = EXCLUDED.kind, statement = EXCLUDED.statement, is_active = EXCLUDED.is_active
         RETURNING id::text, program_id::text, code, kind, statement, is_active`,
        [
          Number(dto.program_id),
          dto.code.trim().toUpperCase(),
          dto.kind,
          dto.statement.trim(),
          dto.is_active ?? true,
        ]
      );
      return ins.rows[0];
    });
  }

  async deleteProgramOutcome(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM performance_indicator WHERE po_id = $1`, [Number(id)]);
      await query(`DELETE FROM competency WHERE po_id = $1`, [Number(id)]);
      await query(`DELETE FROM co_po_map WHERE po_id = $1`, [Number(id)]);
      const del = await query(`DELETE FROM program_outcome WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Program Outcome Not Found', code: 'PO_NOT_FOUND', message: `PO/PSO '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: del.rows[0].id };
    });
  }

  async exportProgramOutcomesCsv(q: Record<string, any>, user?: any) {
    const list = await this.listProgramOutcomes({ ...q, limit: 250 });
    return this.tenantDb.execute(async ({ query }) => {
      const lines = [
        'program_code,department_code,kind,po_code,po_statement,is_active,competency_code,competency_statement,pi_code,pi_statement',
      ];
      for (const po of list.data) {
        if (po.competencies.length === 0 && po.performance_indicators.length === 0) {
          lines.push(
            [
              po.program_code,
              po.department_code,
              po.kind,
              po.code,
              po.statement,
              po.is_active,
              '',
              '',
              '',
              '',
            ]
              .map((v) => this.escapeCsv(v))
              .join(',')
          );
        } else {
          for (const comp of po.competencies) {
            if (comp.performance_indicators.length === 0) {
              lines.push(
                [
                  po.program_code,
                  po.department_code,
                  po.kind,
                  po.code,
                  po.statement,
                  po.is_active,
                  comp.code,
                  comp.statement,
                  '',
                  '',
                ]
                  .map((v) => this.escapeCsv(v))
                  .join(',')
              );
            } else {
              for (const pi of comp.performance_indicators) {
                lines.push(
                  [
                    po.program_code,
                    po.department_code,
                    po.kind,
                    po.code,
                    po.statement,
                    po.is_active,
                    comp.code,
                    comp.statement,
                    pi.code,
                    pi.statement,
                  ]
                    .map((v) => this.escapeCsv(v))
                    .join(',')
                );
              }
            }
          }
          for (const pi of po.unlinked_performance_indicators) {
            lines.push(
              [
                po.program_code,
                po.department_code,
                po.kind,
                po.code,
                po.statement,
                po.is_active,
                '',
                '',
                pi.code,
                pi.statement,
              ]
                .map((v) => this.escapeCsv(v))
                .join(',')
            );
          }
        }
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(query, 'outcomes_po_pso_cl_pi', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { ...exp, total: list.data.length, csv };
    });
  }

  // --- Competency Levels (competency) ---

  async listCompetencies(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const poId = q.po_id ? Number(q.po_id) : null;
      const progId = q.program_id && q.program_id !== 'all' ? Number(q.program_id) : null;
      const res = await query(
        `SELECT c.id::text, c.po_id::text, po.code AS po_code, po.kind AS po_kind,
                po.program_id::text, p.code AS program_code,
                c.code, c.statement
         FROM competency c
         JOIN program_outcome po ON po.id = c.po_id
         JOIN program p ON p.id = po.program_id
         WHERE ($1::bigint IS NULL OR c.po_id = $1)
           AND ($2::bigint IS NULL OR po.program_id = $2)
         ORDER BY p.code ASC, po.code ASC, c.code ASC`,
        [poId, progId]
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertCompetency(dto: UpsertCompetencyDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const poCheck = await query(`SELECT id FROM program_outcome WHERE id = $1`, [Number(dto.po_id)]);
      if (poCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Program Outcome Not Found', code: 'PO_NOT_FOUND', message: `PO '${dto.po_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (id) {
        const upd = await query(
          `UPDATE competency
           SET po_id = $1, code = $2, statement = $3
           WHERE id = $4
           RETURNING id::text, po_id::text, code, statement`,
          [Number(dto.po_id), dto.code.trim(), dto.statement.trim(), Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Competency Not Found', code: 'COMPETENCY_NOT_FOUND', message: `Competency '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }
      const ins = await query(
        `INSERT INTO competency (po_id, code, statement)
         VALUES ($1, $2, $3)
         RETURNING id::text, po_id::text, code, statement`,
        [Number(dto.po_id), dto.code.trim(), dto.statement.trim()]
      );
      return ins.rows[0];
    });
  }

  async deleteCompetency(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE performance_indicator SET competency_id = NULL WHERE competency_id = $1`, [Number(id)]);
      const del = await query(`DELETE FROM competency WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Competency Not Found', code: 'COMPETENCY_NOT_FOUND', message: `Competency '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: del.rows[0].id };
    });
  }

  // --- Performance Indicators (performance_indicator) ---

  async listPerformanceIndicators(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const poId = q.po_id ? Number(q.po_id) : null;
      const compId = q.competency_id ? Number(q.competency_id) : null;
      const progId = q.program_id && q.program_id !== 'all' ? Number(q.program_id) : null;

      const res = await query(
        `SELECT pi.id::text, pi.po_id::text, po.code AS po_code,
                pi.competency_id::text, c.code AS competency_code,
                po.program_id::text, p.code AS program_code,
                pi.code, pi.statement
         FROM performance_indicator pi
         JOIN program_outcome po ON po.id = pi.po_id
         JOIN program p ON p.id = po.program_id
         LEFT JOIN competency c ON c.id = pi.competency_id
         WHERE ($1::bigint IS NULL OR pi.po_id = $1)
           AND ($2::bigint IS NULL OR pi.competency_id = $2)
           AND ($3::bigint IS NULL OR po.program_id = $3)
         ORDER BY p.code ASC, po.code ASC, pi.code ASC`,
        [poId, compId, progId]
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertPerformanceIndicator(dto: UpsertPerformanceIndicatorDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const poCheck = await query(`SELECT id FROM program_outcome WHERE id = $1`, [Number(dto.po_id)]);
      if (poCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Program Outcome Not Found', code: 'PO_NOT_FOUND', message: `PO '${dto.po_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const compId = dto.competency_id ? Number(dto.competency_id) : null;

      if (id) {
        const upd = await query(
          `UPDATE performance_indicator
           SET po_id = $1, competency_id = $2, code = $3, statement = $4
           WHERE id = $5
           RETURNING id::text, po_id::text, competency_id::text, code, statement`,
          [Number(dto.po_id), compId, dto.code.trim(), dto.statement.trim(), Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Performance Indicator Not Found', code: 'PI_NOT_FOUND', message: `PI '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO performance_indicator (po_id, competency_id, code, statement)
         VALUES ($1, $2, $3, $4)
         RETURNING id::text, po_id::text, competency_id::text, code, statement`,
        [Number(dto.po_id), compId, dto.code.trim(), dto.statement.trim()]
      );
      return ins.rows[0];
    });
  }

  async deletePerformanceIndicator(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM performance_indicator WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Performance Indicator Not Found', code: 'PI_NOT_FOUND', message: `PI '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: del.rows[0].id };
    });
  }

  // =========================================================================
  // 2. PROGRAM EDUCATIONAL OBJECTIVES (PEO), DEPARTMENT MISSION & PEO-MISSION MATRIX
  // =========================================================================

  async listPeos(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const progId = q.program_id && q.program_id !== 'all' ? Number(q.program_id) : null;
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const activeFilter = q.is_active === 'true' ? true : q.is_active === 'false' ? false : null;
      const search = q.search ? `%${String(q.search).trim()}%` : null;

      const res = await query(
        `SELECT peo.id::text, peo.program_id::text, p.code AS program_code, p.name AS program_name,
                p.department_id::text, d.code AS department_code, d.name AS department_name,
                peo.code, peo.statement, peo.is_active
         FROM program_educational_objective peo
         JOIN program p ON p.id = peo.program_id
         JOIN department d ON d.id = p.department_id
         WHERE ($1::bigint IS NULL OR peo.program_id = $1)
           AND ($2::bigint IS NULL OR p.department_id = $2)
           AND ($3::boolean IS NULL OR peo.is_active = $3)
           AND ($4::text IS NULL OR peo.code ILIKE $4 OR peo.statement ILIKE $4)
         ORDER BY p.code ASC, peo.code ASC`,
        [progId, deptId, activeFilter, search]
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertPeo(dto: UpsertPeoDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const upd = await query(
          `UPDATE program_educational_objective
           SET program_id = $1, code = $2, statement = $3, is_active = COALESCE($4, is_active)
           WHERE id = $5
           RETURNING id::text, program_id::text, code, statement, is_active`,
          [Number(dto.program_id), dto.code.trim().toUpperCase(), dto.statement.trim(), dto.is_active ?? null, Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'PEO Not Found', code: 'PEO_NOT_FOUND', message: `PEO '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO program_educational_objective (program_id, code, statement, is_active)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (program_id, code)
         DO UPDATE SET statement = EXCLUDED.statement, is_active = EXCLUDED.is_active
         RETURNING id::text, program_id::text, code, statement, is_active`,
        [Number(dto.program_id), dto.code.trim().toUpperCase(), dto.statement.trim(), dto.is_active ?? true]
      );
      return ins.rows[0];
    });
  }

  async deletePeo(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM peo_mission_map WHERE peo_id = $1`, [Number(id)]);
      const del = await query(
        `DELETE FROM program_educational_objective WHERE id = $1 RETURNING id::text`,
        [Number(id)]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'PEO Not Found', code: 'PEO_NOT_FOUND', message: `PEO '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: del.rows[0].id };
    });
  }

  async exportPeosCsv(q: Record<string, any>, user?: any) {
    const list = await this.listPeos(q);
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['program_code,department_code,peo_code,statement,is_active'];
      for (const r of list.data) {
        lines.push([r.program_code, r.department_code, r.code, r.statement, r.is_active].map((v) => this.escapeCsv(v)).join(','));
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(query, 'outcomes_peos', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { ...exp, total: list.total, csv };
    });
  }

  // --- Department-Wise Vision & Mission (department_mission) ---

  async listMissions(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const kind = q.kind && ['vision', 'mission'].includes(String(q.kind)) ? String(q.kind) : null;
      const activeFilter = q.is_active === 'true' ? true : q.is_active === 'false' ? false : null;

      const res = await query(
        `SELECT dm.id::text, dm.department_id::text, d.code AS department_code, d.name AS department_name,
                dm.kind, dm.code, dm.statement, dm.is_active
         FROM department_mission dm
         JOIN department d ON d.id = dm.department_id
         WHERE ($1::bigint IS NULL OR dm.department_id = $1)
           AND ($2::text IS NULL OR dm.kind = $2)
           AND ($3::boolean IS NULL OR dm.is_active = $3)
         ORDER BY d.code ASC, dm.kind DESC, dm.code ASC, dm.id ASC`,
        [deptId, kind, activeFilter]
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertMission(dto: UpsertDepartmentMissionDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const kind = dto.kind || 'mission';
      if (id) {
        const upd = await query(
          `UPDATE department_mission
           SET department_id = $1, kind = $2, code = $3, statement = $4, is_active = COALESCE($5, is_active)
           WHERE id = $6
           RETURNING id::text, department_id::text, kind, code, statement, is_active`,
          [Number(dto.department_id), kind, dto.code.trim().toUpperCase(), dto.statement.trim(), dto.is_active ?? null, Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Department Mission Not Found', code: 'MISSION_NOT_FOUND', message: `Mission '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO department_mission (department_id, kind, code, statement, is_active)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id::text, department_id::text, kind, code, statement, is_active`,
        [Number(dto.department_id), kind, dto.code.trim().toUpperCase(), dto.statement.trim(), dto.is_active ?? true]
      );
      return ins.rows[0];
    });
  }

  async deleteMission(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM peo_mission_map WHERE mission_id = $1`, [Number(id)]);
      const del = await query(`DELETE FROM department_mission WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Department Mission Not Found', code: 'MISSION_NOT_FOUND', message: `Mission '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: del.rows[0].id };
    });
  }

  async exportMissionsCsv(q: Record<string, any>, user?: any) {
    const list = await this.listMissions(q);
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['department_code,department_name,kind,code,statement,is_active'];
      for (const r of list.data) {
        lines.push([r.department_code, r.department_name, r.kind, r.code, r.statement, r.is_active].map((v) => this.escapeCsv(v)).join(','));
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(query, 'outcomes_missions', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { ...exp, total: list.total, csv };
    });
  }

  // --- PEO and Mission Correlation Matrix & Justification (peo_mission_map) ---

  async listPeoMissionMaps(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const progId = q.program_id && q.program_id !== 'all' ? Number(q.program_id) : null;

      const res = await query(
        `SELECT pmm.peo_id::text, peo.code AS peo_code, peo.statement AS peo_statement,
                peo.program_id::text, p.code AS program_code,
                pmm.mission_id::text, dm.code AS mission_code, dm.kind AS mission_kind, dm.statement AS mission_statement,
                d.id::text AS department_id, d.code AS department_code,
                pmm.strength, pmm.justification
         FROM peo_mission_map pmm
         JOIN program_educational_objective peo ON peo.id = pmm.peo_id
         JOIN program p ON p.id = peo.program_id
         JOIN department_mission dm ON dm.id = pmm.mission_id
         JOIN department d ON d.id = dm.department_id
         WHERE ($1::bigint IS NULL OR d.id = $1 OR p.department_id = $1)
           AND ($2::bigint IS NULL OR peo.program_id = $2)
         ORDER BY p.code ASC, peo.code ASC, dm.code ASC`,
        [deptId, progId]
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertPeoMissionMap(dto: UpsertPeoMissionMapDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const peoCheck = await query(`SELECT id FROM program_educational_objective WHERE id = $1`, [Number(dto.peo_id)]);
      if (peoCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'PEO Not Found', code: 'PEO_NOT_FOUND', message: `PEO '${dto.peo_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const misCheck = await query(`SELECT id FROM department_mission WHERE id = $1`, [Number(dto.mission_id)]);
      if (misCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Mission Not Found', code: 'MISSION_NOT_FOUND', message: `Mission '${dto.mission_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const ins = await query(
        `INSERT INTO peo_mission_map (peo_id, mission_id, strength, justification)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (peo_id, mission_id)
         DO UPDATE SET strength = EXCLUDED.strength, justification = EXCLUDED.justification
         RETURNING peo_id::text, mission_id::text, strength, justification`,
        [Number(dto.peo_id), Number(dto.mission_id), dto.strength, dto.justification?.trim() || null]
      );
      return ins.rows[0];
    });
  }

  async deletePeoMissionMap(peoId: string, missionId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(
        `DELETE FROM peo_mission_map WHERE peo_id = $1 AND mission_id = $2 RETURNING peo_id::text`,
        [Number(peoId), Number(missionId)]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'PEO-Mission Map Not Found', code: 'PEO_MISSION_MAP_NOT_FOUND', message: 'Mapping not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true };
    });
  }

  async exportPeoMissionMapsCsv(q: Record<string, any>, user?: any) {
    const list = await this.listPeoMissionMaps(q);
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['department_code,program_code,peo_code,mission_code,strength,justification'];
      for (const r of list.data) {
        lines.push(
          [r.department_code, r.program_code, r.peo_code, r.mission_code, r.strength, r.justification]
            .map((v) => this.escapeCsv(v))
            .join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(query, 'outcomes_peo_mission_matrix', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { ...exp, total: list.total, csv };
    });
  }

  // =========================================================================
  // 3. COURSE OUTCOMES (CO), CO-PO MAPPING & UNIT-CO MAPPING
  // =========================================================================

  async listCourseOutcomes(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const search = q.search ? `%${String(q.search).trim()}%` : null;

      const res = await query(
        `SELECT co.id::text, co.course_id::text, c.code AS course_code, c.title AS course_title,
                c.department_id::text, d.code AS department_code,
                co.code, co.statement, co.bloom_level, co.target_pct::text, co.is_active
         FROM course_outcome co
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         WHERE ($1::bigint IS NULL OR co.course_id = $1)
           AND ($2::bigint IS NULL OR c.department_id = $2)
           AND ($3::text IS NULL OR co.code ILIKE $3 OR co.statement ILIKE $3 OR c.code ILIKE $3)
         ORDER BY c.code ASC, co.code ASC`,
        [courseId, deptId, search]
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertCourseOutcome(dto: UpsertObeCourseOutcomeDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const targetPct = dto.target_pct !== undefined && dto.target_pct !== null ? Number(dto.target_pct).toFixed(2) : '60.00';
      if (id) {
        const upd = await query(
          `UPDATE course_outcome
           SET course_id = $1, code = $2, statement = $3, bloom_level = $4,
               target_pct = $5::numeric, is_active = COALESCE($6, is_active)
           WHERE id = $7
           RETURNING id::text, course_id::text, code, statement, bloom_level, target_pct::text, is_active`,
          [
            Number(dto.course_id),
            dto.code.trim().toUpperCase(),
            dto.statement.trim(),
            dto.bloom_level ?? null,
            targetPct,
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
        `INSERT INTO course_outcome (course_id, code, statement, bloom_level, target_pct, is_active)
         VALUES ($1, $2, $3, $4, $5::numeric, $6)
         ON CONFLICT (course_id, code)
         DO UPDATE SET statement = EXCLUDED.statement, bloom_level = EXCLUDED.bloom_level,
                       target_pct = EXCLUDED.target_pct, is_active = EXCLUDED.is_active
         RETURNING id::text, course_id::text, code, statement, bloom_level, target_pct::text, is_active`,
        [
          Number(dto.course_id),
          dto.code.trim().toUpperCase(),
          dto.statement.trim(),
          dto.bloom_level ?? null,
          targetPct,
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

  async listCoPoMaps(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;
      const progId = q.program_id && q.program_id !== 'all' ? Number(q.program_id) : null;

      const res = await query(
        `SELECT m.co_id::text, co.code AS co_code, co.statement AS co_statement,
                co.course_id::text, c.code AS course_code, c.title AS course_title,
                m.po_id::text, po.code AS po_code, po.kind AS po_kind, po.program_id::text, p.code AS program_code,
                m.strength, m.desired_strength, m.justification, m.is_published
         FROM co_po_map m
         JOIN course_outcome co ON co.id = m.co_id
         JOIN course c ON c.id = co.course_id
         JOIN program_outcome po ON po.id = m.po_id
         JOIN program p ON p.id = po.program_id
         WHERE ($1::bigint IS NULL OR co.course_id = $1)
           AND ($2::bigint IS NULL OR po.program_id = $2)
         ORDER BY c.code ASC, co.code ASC, po.kind ASC, po.code ASC`,
        [courseId, progId]
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertCoPoMap(dto: UpsertObeCoPoMapDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const coCheck = await query(`SELECT id FROM course_outcome WHERE id = $1`, [Number(dto.co_id)]);
      if (coCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Outcome Not Found', code: 'CO_NOT_FOUND', message: `CO '${dto.co_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const poCheck = await query(`SELECT id FROM program_outcome WHERE id = $1`, [Number(dto.po_id)]);
      if (poCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Program Outcome Not Found', code: 'PO_NOT_FOUND', message: `PO '${dto.po_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const ins = await query(
        `INSERT INTO co_po_map (co_id, po_id, strength, desired_strength, justification, is_published)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (co_id, po_id)
         DO UPDATE SET strength = EXCLUDED.strength,
                       desired_strength = EXCLUDED.desired_strength,
                       justification = EXCLUDED.justification,
                       is_published = EXCLUDED.is_published
         RETURNING co_id::text, po_id::text, strength, desired_strength, justification, is_published`,
        [
          Number(dto.co_id),
          Number(dto.po_id),
          dto.strength,
          dto.desired_strength ?? dto.strength,
          dto.justification?.trim() || null,
          dto.is_published ?? true,
        ]
      );
      return ins.rows[0];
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
          { title: 'CO-PO Map Not Found', code: 'CO_PO_MAP_NOT_FOUND', message: 'CO-PO mapping not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true };
    });
  }

  async listUnitCoMaps(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;
      const res = await query(
        `SELECT ucm.unit_id::text, su.seq AS unit_seq, su.title AS unit_title,
                ucm.co_id::text, co.code AS co_code, co.statement AS co_statement,
                su.course_id::text, c.code AS course_code
         FROM unit_co_map ucm
         JOIN syllabus_unit su ON su.id = ucm.unit_id
         JOIN course_outcome co ON co.id = ucm.co_id
         JOIN course c ON c.id = su.course_id
         WHERE ($1::bigint IS NULL OR su.course_id = $1)
         ORDER BY c.code ASC, su.seq ASC, co.code ASC`,
        [courseId]
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertUnitCoMap(dto: UpsertUnitCoMapDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const uCheck = await query(`SELECT id FROM syllabus_unit WHERE id = $1`, [Number(dto.unit_id)]);
      if (uCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Syllabus Unit Not Found', code: 'UNIT_NOT_FOUND', message: `Unit '${dto.unit_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const cCheck = await query(`SELECT id FROM course_outcome WHERE id = $1`, [Number(dto.co_id)]);
      if (cCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Outcome Not Found', code: 'CO_NOT_FOUND', message: `CO '${dto.co_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const ins = await query(
        `INSERT INTO unit_co_map (unit_id, co_id)
         VALUES ($1, $2)
         ON CONFLICT (unit_id, co_id) DO NOTHING
         RETURNING unit_id::text, co_id::text`,
        [Number(dto.unit_id), Number(dto.co_id)]
      );
      return ins.rows[0] || { unit_id: String(dto.unit_id), co_id: String(dto.co_id) };
    });
  }

  async deleteUnitCoMap(unitId: string, coId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM unit_co_map WHERE unit_id = $1 AND co_id = $2`, [Number(unitId), Number(coId)]);
      return { deleted: true };
    });
  }

  // =========================================================================
  // 4. OBE SETTINGS (obe_setting) & ATTAINMENT RULES (attainment_rule)
  // =========================================================================

  async listObeSettings(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const progId = q.program_id && q.program_id !== 'all' ? Number(q.program_id) : null;
      const ayId = q.academic_year_id && q.academic_year_id !== 'all' ? Number(q.academic_year_id) : null;
      const kind = q.kind && q.kind !== 'all' ? String(q.kind) : null;

      const res = await query(
        `SELECT os.id::text, os.program_id::text, p.code AS program_code, p.name AS program_name,
                os.academic_year_id::text, ay.label AS academic_year_label,
                os.kind, os.config
         FROM obe_setting os
         LEFT JOIN program p ON p.id = os.program_id
         LEFT JOIN academic_year ay ON ay.id = os.academic_year_id
         WHERE ($1::bigint IS NULL OR os.program_id = $1 OR os.program_id IS NULL)
           AND ($2::bigint IS NULL OR os.academic_year_id = $2 OR os.academic_year_id IS NULL)
           AND ($3::text IS NULL OR os.kind = $3)
         ORDER BY os.kind ASC, p.code ASC NULLS FIRST, ay.label DESC NULLS FIRST`,
        [progId, ayId, kind]
      );

      const rulesRes = await query(
        `SELECT ar.id::text, ar.program_id::text, p.code AS program_code,
                ar.level, ar.min_pct_students::text, ar.direct_weight::text, ar.indirect_weight::text
         FROM attainment_rule ar
         JOIN program p ON p.id = ar.program_id
         WHERE ($1::bigint IS NULL OR ar.program_id = $1)
         ORDER BY p.code ASC, ar.level DESC`,
        [progId]
      );

      return {
        settings: res.rows,
        attainment_rules: rulesRes.rows,
        total: res.rows.length,
      };
    });
  }

  async upsertObeSetting(dto: UpsertObeSettingDto, id?: string) {
    // Validate weightages sum to 100 when kind is exam_weightage or direct_indirect_weightage
    if (dto.kind === 'exam_weightage') {
      const internal = Number(dto.config?.internal ?? 0);
      const external = Number(dto.config?.external ?? 0);
      if (Math.round((internal + external) * 100) !== 10000) {
        throw new HttpException(
          {
            title: 'Invalid Exam Weightage',
            code: 'INVALID_EXAM_WEIGHTAGE',
            message: 'Internal and external exam weightages must sum to 100%.',
          },
          HttpStatus.BAD_REQUEST
        );
      }
    }
    if (dto.kind === 'direct_indirect_weightage') {
      const direct = Number(dto.config?.direct ?? 0);
      const indirect = Number(dto.config?.indirect ?? 0);
      const sum = direct + indirect;
      if (Math.round(sum * 100) !== 10000 && Math.round(sum * 100) !== 100) {
        throw new HttpException(
          {
            title: 'Invalid Direct/Indirect Weightage',
            code: 'INVALID_DIRECT_INDIRECT_WEIGHTAGE',
            message: 'Direct and indirect CO attainment weightages must sum to 100% (or 1.00).',
          },
          HttpStatus.BAD_REQUEST
        );
      }
    }

    return this.tenantDb.execute(async ({ query }) => {
      const progId = dto.program_id ? Number(dto.program_id) : null;
      const ayId = dto.academic_year_id ? Number(dto.academic_year_id) : null;

      let savedRow: any;
      if (id) {
        const upd = await query(
          `UPDATE obe_setting
           SET program_id = $1, academic_year_id = $2, kind = $3, config = $4::jsonb
           WHERE id = $5
           RETURNING id::text, program_id::text, academic_year_id::text, kind, config`,
          [progId, ayId, dto.kind, JSON.stringify(dto.config), Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'OBE Setting Not Found', code: 'OBE_SETTING_NOT_FOUND', message: `Setting '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        savedRow = upd.rows[0];
      } else {
        const existing = await query(
          `SELECT id FROM obe_setting
           WHERE kind = $1
             AND (($2::bigint IS NULL AND program_id IS NULL) OR program_id = $2)
             AND (($3::bigint IS NULL AND academic_year_id IS NULL) OR academic_year_id = $3)
           LIMIT 1`,
          [dto.kind, progId, ayId]
        );
        if (existing.rows[0]) {
          const upd = await query(
            `UPDATE obe_setting
             SET config = $1::jsonb
             WHERE id = $2
             RETURNING id::text, program_id::text, academic_year_id::text, kind, config`,
            [JSON.stringify(dto.config), existing.rows[0].id]
          );
          savedRow = upd.rows[0];
        } else {
          const ins = await query(
            `INSERT INTO obe_setting (program_id, academic_year_id, kind, config)
             VALUES ($1, $2, $3, $4::jsonb)
             RETURNING id::text, program_id::text, academic_year_id::text, kind, config`,
            [progId, ayId, dto.kind, JSON.stringify(dto.config)]
          );
          savedRow = ins.rows[0];
        }
      }

      // Synchronize attainment_rule rows for programme when attainment_range or direct_indirect_weightage is saved!
      if (progId && dto.kind === 'attainment_range' && Array.isArray(dto.config?.levels)) {
        for (const lv of dto.config.levels) {
          const levelNum = Number(lv.level);
          const minPct = Number(lv.min);
          if ([1, 2, 3].includes(levelNum) && !Number.isNaN(minPct)) {
            const exRule = await query(
              `SELECT id FROM attainment_rule WHERE program_id = $1 AND level = $2 LIMIT 1`,
              [progId, levelNum]
            );
            if (exRule.rows[0]) {
              await query(`UPDATE attainment_rule SET min_pct_students = $1::numeric WHERE id = $2`, [
                minPct.toFixed(2),
                exRule.rows[0].id,
              ]);
            } else {
              await query(
                `INSERT INTO attainment_rule (program_id, level, min_pct_students, direct_weight, indirect_weight)
                 VALUES ($1, $2, $3::numeric, 0.80, 0.20)`,
                [progId, levelNum, minPct.toFixed(2)]
              );
            }
          }
        }
      }

      if (progId && dto.kind === 'direct_indirect_weightage') {
        const rawDir = Number(dto.config?.direct ?? 80);
        const rawInd = Number(dto.config?.indirect ?? 20);
        const dirFrac = rawDir > 1 ? rawDir / 100 : rawDir;
        const indFrac = rawInd > 1 ? rawInd / 100 : rawInd;
        await query(
          `UPDATE attainment_rule SET direct_weight = $1::numeric, indirect_weight = $2::numeric WHERE program_id = $3`,
          [dirFrac.toFixed(2), indFrac.toFixed(2), progId]
        );
      }

      return savedRow;
    });
  }

  async upsertAttainmentRule(dto: UpsertAttainmentRuleDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const dirW = dto.direct_weight !== undefined ? Number(dto.direct_weight).toFixed(2) : '0.80';
      const indW = dto.indirect_weight !== undefined ? Number(dto.indirect_weight).toFixed(2) : '0.20';

      if (id) {
        const upd = await query(
          `UPDATE attainment_rule
           SET program_id = $1, level = $2, min_pct_students = $3::numeric,
               direct_weight = $4::numeric, indirect_weight = $5::numeric
           WHERE id = $6
           RETURNING id::text, program_id::text, level, min_pct_students::text, direct_weight::text, indirect_weight::text`,
          [Number(dto.program_id), dto.level, Number(dto.min_pct_students).toFixed(2), dirW, indW, Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Attainment Rule Not Found', code: 'ATTAINMENT_RULE_NOT_FOUND', message: `Rule '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const ex = await query(
        `SELECT id FROM attainment_rule WHERE program_id = $1 AND level = $2 LIMIT 1`,
        [Number(dto.program_id), dto.level]
      );
      if (ex.rows[0]) {
        const upd = await query(
          `UPDATE attainment_rule
           SET min_pct_students = $1::numeric, direct_weight = $2::numeric, indirect_weight = $3::numeric
           WHERE id = $4
           RETURNING id::text, program_id::text, level, min_pct_students::text, direct_weight::text, indirect_weight::text`,
          [Number(dto.min_pct_students).toFixed(2), dirW, indW, ex.rows[0].id]
        );
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO attainment_rule (program_id, level, min_pct_students, direct_weight, indirect_weight)
         VALUES ($1, $2, $3::numeric, $4::numeric, $5::numeric)
         RETURNING id::text, program_id::text, level, min_pct_students::text, direct_weight::text, indirect_weight::text`,
        [Number(dto.program_id), dto.level, Number(dto.min_pct_students).toFixed(2), dirW, indW]
      );
      return ins.rows[0];
    });
  }

  async deleteAttainmentRule(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM attainment_rule WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Attainment Rule Not Found', code: 'ATTAINMENT_RULE_NOT_FOUND', message: `Rule '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: del.rows[0].id };
    });
  }

  async exportSettingsCsv(q: Record<string, any>, user?: any) {
    const bundle = await this.listObeSettings(q);
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['kind,program_code,academic_year_label,config_json'];
      for (const s of bundle.settings) {
        lines.push(
          [s.kind, s.program_code || 'ALL', s.academic_year_label || 'ALL', JSON.stringify(s.config)]
            .map((v) => this.escapeCsv(v))
            .join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(query, 'outcomes_obe_settings', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { ...exp, total: bundle.settings.length, csv };
    });
  }

  // =========================================================================
  // 5. OUTCOME ATTAINMENT COMPUTATION ENGINE (BUSINESS RULES 1, 2 & 3)
  // =========================================================================

  async resolveEffectiveObeConfigInTx(query: any, programId: number | null, academicYearId: number | null) {
    const fetchKind = async (kind: string) => {
      const r = await query(
        `SELECT config, program_id, academic_year_id
         FROM obe_setting
         WHERE kind = $1
           AND (program_id IS NULL OR ($2::bigint IS NOT NULL AND program_id = $2))
           AND (academic_year_id IS NULL OR ($3::bigint IS NOT NULL AND academic_year_id = $3))
         ORDER BY
           CASE
             WHEN program_id IS NOT NULL AND academic_year_id IS NOT NULL THEN 4
             WHEN program_id IS NOT NULL THEN 3
             WHEN academic_year_id IS NOT NULL THEN 2
             ELSE 1
           END DESC,
           id DESC
         LIMIT 1`,
        [kind, programId, academicYearId]
      );
      return r.rows[0]?.config || null;
    };

    // 1. Attainment Range Bands (Business Rule 2: per programme and year!)
    const rangeCfg = await fetchKind('attainment_range');
    let bands: AttainmentBand[] = [];
    if (Array.isArray(rangeCfg?.levels) && rangeCfg.levels.length > 0) {
      bands = rangeCfg.levels
        .map((l: any) => ({ level: Number(l.level), min: Number(l.min), max: l.max !== undefined ? Number(l.max) : 100 }))
        .sort((a: AttainmentBand, b: AttainmentBand) => b.min - a.min);
    } else if (programId) {
      const ruleRows = await query(
        `SELECT level, min_pct_students FROM attainment_rule WHERE program_id = $1 ORDER BY min_pct_students DESC`,
        [programId]
      );
      if (ruleRows.rows.length > 0) {
        bands = ruleRows.rows.map((r: any) => ({ level: Number(r.level), min: Number(r.min_pct_students) }));
      }
    }
    if (bands.length === 0) {
      bands = [
        { level: 3, min: 70, max: 100 },
        { level: 2, min: 60, max: 69.99 },
        { level: 1, min: 50, max: 59.99 },
      ];
    }

    // 2. Desired Outcome Attainment Range (for Gap Report)
    const desiredCfg = await fetchKind('desired_attainment_range');
    const desiredTargetLevel = Number(desiredCfg?.target_level ?? desiredCfg?.desired_level ?? 2.4);

    // 3. Exam Weightage (Internal vs External)
    const examCfg = await fetchKind('exam_weightage');
    const internalExamPct = Number(examCfg?.internal ?? 40);
    const externalExamPct = Number(examCfg?.external ?? 60);

    // 4. Direct vs Indirect CO Attainment Weightage (Business Rule 1)
    const diCfg = await fetchKind('direct_indirect_weightage');
    let directWeight = 0.8;
    let indirectWeight = 0.2;
    if (diCfg && diCfg.direct !== undefined && diCfg.indirect !== undefined) {
      const d = Number(diCfg.direct);
      const i = Number(diCfg.indirect);
      directWeight = d > 1 ? d / 100 : d;
      indirectWeight = i > 1 ? i / 100 : i;
    } else if (programId) {
      const rw = await query(
        `SELECT direct_weight, indirect_weight FROM attainment_rule WHERE program_id = $1 ORDER BY level DESC LIMIT 1`,
        [programId]
      );
      if (rw.rows[0]) {
        directWeight = Number(rw.rows[0].direct_weight);
        indirectWeight = Number(rw.rows[0].indirect_weight);
      }
    }

    return {
      bands,
      desiredTargetLevel,
      internalExamWeight: internalExamPct / 100,
      externalExamWeight: externalExamPct / 100,
      directWeight,
      indirectWeight,
    };
  }

  /**
   * Business Rule 2:
   * Maps % of students achieving target to Attainment Level (0..3) using the programme & year range bands.
   */
  mapPctToAttainmentLevel(pctStudents: number, bands: AttainmentBand[]): number {
    const sorted = [...bands].sort((a, b) => b.min - a.min);
    for (const b of sorted) {
      if (pctStudents >= b.min) {
        return b.level;
      }
    }
    return 0;
  }

  /**
   * Computes and persists CO, PO & PSO attainment_result rows for a course offering:
   * - Business Rule 1: CO attainment = direct (exam questions tagged to COs) and indirect (feedback) combined by direct/indirect weightage.
   * - Business Rule 2: Attainment level comes from the attainment range bands per programme and year.
   * - Business Rule 3: PO attainment = CO attainment weighted by CO-PO mapping strength.
   */
  async computeAttainment(dto: ComputeAttainmentDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const offRes = await query(
        `SELECT co.id, co.course_id, co.term_id, co.section_id,
                c.code AS course_code, c.title AS course_title,
                t.academic_year_id,
                s.batch_id,
                COALESCE(b.program_id, (
                  SELECT cc.program_id FROM curriculum_course cc WHERE cc.course_id = co.course_id ORDER BY cc.program_id ASC LIMIT 1
                ), (
                  SELECT po.program_id FROM co_po_map m
                  JOIN course_outcome cox ON cox.id = m.co_id
                  JOIN program_outcome po ON po.id = m.po_id
                  WHERE cox.course_id = co.course_id
                  ORDER BY po.program_id ASC LIMIT 1
                )) AS program_id
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section s ON s.id = co.section_id
         LEFT JOIN batch b ON b.id = s.batch_id
         WHERE co.id = $1`,
        [Number(dto.offering_id)]
      );

      if (offRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${dto.offering_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const off = offRes.rows[0];
      const offeringId = Number(off.id);
      const batchId = dto.batch_id ? Number(dto.batch_id) : off.batch_id ? Number(off.batch_id) : null;
      const academicYearId = dto.academic_year_id
        ? Number(dto.academic_year_id)
        : off.academic_year_id
        ? Number(off.academic_year_id)
        : null;
      const programId = off.program_id ? Number(off.program_id) : null;

      const cfg = await this.resolveEffectiveObeConfigInTx(query, programId, academicYearId);

      // Load all active COs for the course
      const cosRes = await query(
        `SELECT id, code, statement, COALESCE(target_pct, 60)::numeric AS target_pct
         FROM course_outcome
         WHERE course_id = $1 AND is_active = true
         ORDER BY code ASC, id ASC`,
        [off.course_id]
      );

      if (cosRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'No Course Outcomes Found',
            code: 'NO_COURSE_OUTCOMES',
            message: `Course '${off.course_code}' has no active Course Outcomes to compute attainment for.`,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const directOverrideMap = new Map<number, any>();
      for (const di of dto.direct_inputs || []) {
        directOverrideMap.set(Number(di.co_id), di);
      }
      const indirectOverrideMap = new Map<number, number>();
      for (const ii of dto.indirect_inputs || []) {
        indirectOverrideMap.set(Number(ii.co_id), Number(ii.pct_students));
      }

      // Clear previous attainment_result snapshot for this (offering_id, batch_id)
      await query(
        `DELETE FROM attainment_result
         WHERE offering_id = $1
           AND (($2::bigint IS NULL AND batch_id IS NULL) OR batch_id = $2)`,
        [offeringId, batchId]
      );

      const coComputed: Array<{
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
      }> = [];

      const coValuesByMethod = new Map<number, { direct: number; indirect: number; final: number }>();

      for (const co of cosRes.rows) {
        const coId = Number(co.id);
        const targetPct = Number(co.target_pct || 60);

        // --- A. Direct CO Attainment (exam questions tagged to COs!) ---
        let internalPct: number | null = null;
        let externalPct: number | null = null;

        const dirOverride = directOverrideMap.get(coId);
        if (dirOverride) {
          if (dirOverride.internal_pct_students !== undefined) internalPct = Number(dirOverride.internal_pct_students);
          if (dirOverride.external_pct_students !== undefined) externalPct = Number(dirOverride.external_pct_students);
          if (dirOverride.pct_students !== undefined && internalPct === null && externalPct === null) {
            internalPct = Number(dirOverride.pct_students);
          }
        } else {
          // Query actual question_score rows for exam questions tagged to co_id on this offering
          const examScoresRes = await query(
            `SELECT ex.category,
                    ea.student_id,
                    SUM(COALESCE(qs.marks, 0))::numeric AS scored_marks,
                    SUM(COALESCE(pq.marks, q.default_marks, 1))::numeric AS max_marks
             FROM question_score qs
             JOIN exam_attempt ea ON ea.id = qs.attempt_id
             JOIN exam_paper ep ON ep.id = ea.paper_id
             JOIN exam ex ON ex.id = ep.exam_id
             JOIN question q ON q.id = qs.question_id
             LEFT JOIN paper_question pq ON pq.set_id = ea.set_id AND pq.question_id = q.id
             WHERE ep.offering_id = $1
               AND q.co_id = $2
               AND ea.status IN ('submitted', 'graded')
             GROUP BY ex.category, ea.student_id`,
            [offeringId, coId]
          );

          const intStudents = new Map<string, { scored: number; max: number }>();
          const extStudents = new Map<string, { scored: number; max: number }>();

          for (const row of examScoresRes.rows) {
            const sid = String(row.student_id);
            const bucket = row.category === 'end_term' ? extStudents : intStudents;
            const cur = bucket.get(sid) || { scored: 0, max: 0 };
            cur.scored += Number(row.scored_marks || 0);
            cur.max += Number(row.max_marks || 0);
            bucket.set(sid, cur);
          }

          if (intStudents.size > 0) {
            let met = 0;
            for (const st of intStudents.values()) {
              const pct = st.max > 0 ? (st.scored / st.max) * 100 : 0;
              if (pct >= targetPct) met++;
            }
            internalPct = (met / intStudents.size) * 100;
          }

          if (extStudents.size > 0) {
            let met = 0;
            for (const st of extStudents.values()) {
              const pct = st.max > 0 ? (st.scored / st.max) * 100 : 0;
              if (pct >= targetPct) met++;
            }
            externalPct = (met / extStudents.size) * 100;
          }
        }

        let directVal = 0;
        let directPctStudents = 0;
        if (internalPct !== null && externalPct !== null) {
          const intLevel = this.mapPctToAttainmentLevel(internalPct, cfg.bands);
          const extLevel = this.mapPctToAttainmentLevel(externalPct, cfg.bands);
          directVal = this.round2(intLevel * cfg.internalExamWeight + extLevel * cfg.externalExamWeight);
          directPctStudents = this.round2(internalPct * cfg.internalExamWeight + externalPct * cfg.externalExamWeight);
        } else if (internalPct !== null) {
          directPctStudents = this.round2(internalPct);
          directVal = this.mapPctToAttainmentLevel(directPctStudents, cfg.bands);
        } else if (externalPct !== null) {
          directPctStudents = this.round2(externalPct);
          directVal = this.mapPctToAttainmentLevel(directPctStudents, cfg.bands);
        }

        // --- B. Indirect CO Attainment (feedback survey questions tagged to COs!) ---
        let indirectPctStudents = 0;
        let indirectVal = 0;

        if (indirectOverrideMap.has(coId)) {
          indirectPctStudents = this.round2(indirectOverrideMap.get(coId)!);
          indirectVal = this.mapPctToAttainmentLevel(indirectPctStudents, cfg.bands);
        } else {
          const fbRes = await query(
            `SELECT fq.id::text AS qid, fq.qkind, fr.answers
             FROM feedback_response fr
             JOIN feedback_survey fs ON fs.id = fr.survey_id
             JOIN feedback_question fq ON fq.type_id = fs.type_id
             WHERE fs.offering_id = $1
               AND fq.outcome_type = 'CO'
               AND fq.outcome_id = $2`,
            [offeringId, coId]
          );

          let totalVotes = 0;
          let metVotes = 0;
          for (const r of fbRes.rows) {
            const rawAns = r.answers?.[r.qid];
            if (rawAns === undefined || rawAns === null || rawAns === '') continue;
            const num = Number(rawAns);
            if (Number.isNaN(num)) continue;
            totalVotes++;
            const normalizedPct =
              r.qkind === 'likert5' ? (num / 5) * 100 : r.qkind === 'rating10' ? (num / 10) * 100 : num;
            if (normalizedPct >= targetPct) metVotes++;
          }
          if (totalVotes > 0) {
            indirectPctStudents = this.round2((metVotes / totalVotes) * 100);
            indirectVal = this.mapPctToAttainmentLevel(indirectPctStudents, cfg.bands);
          }
        }

        // --- C. Business Rule 1: Combined Final CO Attainment by Direct/Indirect Weightage ---
        const finalVal = this.round2(directVal * cfg.directWeight + indirectVal * cfg.indirectWeight);
        const finalBandLevel = Math.round(finalVal);

        coValuesByMethod.set(coId, { direct: directVal, indirect: indirectVal, final: finalVal });

        // Persist direct, indirect, final CO rows in attainment_result
        await query(
          `INSERT INTO attainment_result (offering_id, batch_id, outcome_type, outcome_id, method, value, attainment_level, pct_students)
           VALUES
             ($1, $2, 'CO', $3, 'direct', $4::numeric, $5, $6::numeric),
             ($1, $2, 'CO', $3, 'indirect', $7::numeric, $8, $9::numeric),
             ($1, $2, 'CO', $3, 'final', $10::numeric, $11, $12::numeric)`,
          [
            offeringId,
            batchId,
            coId,
            directVal.toFixed(2),
            Math.round(directVal),
            directPctStudents.toFixed(2),
            indirectVal.toFixed(2),
            Math.round(indirectVal),
            indirectPctStudents.toFixed(2),
            finalVal.toFixed(2),
            finalBandLevel,
            this.round2(directPctStudents * cfg.directWeight + indirectPctStudents * cfg.indirectWeight).toFixed(2),
          ]
        );

        coComputed.push({
          co_id: String(coId),
          co_code: co.code,
          target_pct: targetPct,
          direct_pct_students: directPctStudents,
          direct_value: directVal,
          indirect_pct_students: indirectPctStudents,
          indirect_value: indirectVal,
          final_value: finalVal,
          desired_target: cfg.desiredTargetLevel,
          gap: this.round2(cfg.desiredTargetLevel - finalVal),
        });
      }

      // --- D. Business Rule 3: PO & PSO Attainment = CO Attainment weighted by CO-PO mapping strength ---
      const mapRows = await query(
        `SELECT m.co_id, m.po_id, m.strength, po.code AS po_code, po.kind AS po_kind
         FROM co_po_map m
         JOIN course_outcome co ON co.id = m.co_id
         JOIN program_outcome po ON po.id = m.po_id
         WHERE co.course_id = $1
           AND co.is_active = true
           AND po.is_active = true
           AND po.kind IN ('PO', 'PSO')
         ORDER BY po.kind ASC, po.code ASC`,
        [off.course_id]
      );

      const poBuckets = new Map<
        number,
        {
          po_code: string;
          po_kind: 'PO' | 'PSO';
          weightSum: number;
          directWeightedSum: number;
          indirectWeightedSum: number;
          finalWeightedSum: number;
        }
      >();

      for (const m of mapRows.rows) {
        const coVals = coValuesByMethod.get(Number(m.co_id));
        if (!coVals) continue;
        const poId = Number(m.po_id);
        const strength = Number(m.strength);
        const b = poBuckets.get(poId) || {
          po_code: m.po_code,
          po_kind: m.po_kind,
          weightSum: 0,
          directWeightedSum: 0,
          indirectWeightedSum: 0,
          finalWeightedSum: 0,
        };
        b.weightSum += strength;
        b.directWeightedSum += coVals.direct * strength;
        b.indirectWeightedSum += coVals.indirect * strength;
        b.finalWeightedSum += coVals.final * strength;
        poBuckets.set(poId, b);
      }

      const poComputed: Array<{
        po_id: string;
        po_code: string;
        outcome_type: 'PO' | 'PSO';
        direct_value: number;
        indirect_value: number;
        final_value: number;
      }> = [];

      for (const [poId, b] of poBuckets.entries()) {
        if (b.weightSum <= 0) continue;
        const poDirect = this.round2(b.directWeightedSum / b.weightSum);
        const poIndirect = this.round2(b.indirectWeightedSum / b.weightSum);
        const poFinal = this.round2(b.finalWeightedSum / b.weightSum);

        await query(
          `INSERT INTO attainment_result (offering_id, batch_id, outcome_type, outcome_id, method, value, attainment_level)
           VALUES
             ($1, $2, $3, $4, 'direct', $5::numeric, $6),
             ($1, $2, $3, $4, 'indirect', $7::numeric, $8),
             ($1, $2, $3, $4, 'final', $9::numeric, $10)`,
          [
            offeringId,
            batchId,
            b.po_kind,
            poId,
            poDirect.toFixed(2),
            Math.round(poDirect),
            poIndirect.toFixed(2),
            Math.round(poIndirect),
            poFinal.toFixed(2),
            Math.round(poFinal),
          ]
        );

        poComputed.push({
          po_id: String(poId),
          po_code: b.po_code,
          outcome_type: b.po_kind,
          direct_value: poDirect,
          indirect_value: poIndirect,
          final_value: poFinal,
        });
      }

      return {
        offering_id: String(offeringId),
        batch_id: batchId ? String(batchId) : null,
        program_id: programId ? String(programId) : null,
        academic_year_id: academicYearId ? String(academicYearId) : null,
        effective_config: cfg,
        co_attainment: coComputed,
        po_attainment: poComputed,
      };
    });
  }

  async listAttainmentResults(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;
      const batchId = q.batch_id && q.batch_id !== 'all' ? Number(q.batch_id) : null;
      const outcomeType = q.outcome_type && ['CO', 'PO', 'PSO'].includes(String(q.outcome_type)) ? String(q.outcome_type) : null;
      const method = q.method && ['direct', 'indirect', 'final'].includes(String(q.method)) ? String(q.method) : null;

      const res = await query(
        `SELECT ar.id::text, ar.offering_id::text, ar.batch_id::text,
                c.code AS course_code, c.title AS course_title,
                b.start_year, b.end_year,
                ar.outcome_type, ar.outcome_id::text,
                CASE
                  WHEN ar.outcome_type = 'CO' THEN (SELECT cox.code FROM course_outcome cox WHERE cox.id = ar.outcome_id)
                  ELSE (SELECT pox.code FROM program_outcome pox WHERE pox.id = ar.outcome_id)
                END AS outcome_code,
                ar.method, ar.value::text, ar.attainment_level, ar.pct_students::text, ar.computed_at
         FROM attainment_result ar
         LEFT JOIN course_offering co ON co.id = ar.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN batch b ON b.id = ar.batch_id
         WHERE ($1::bigint IS NULL OR ar.offering_id = $1)
           AND ($2::bigint IS NULL OR ar.batch_id = $2)
           AND ($3::text IS NULL OR ar.outcome_type = $3)
           AND ($4::text IS NULL OR ar.method = $4)
         ORDER BY c.code ASC NULLS LAST, ar.outcome_type ASC, outcome_code ASC, ar.method ASC`,
        [offeringId, batchId, outcomeType, method]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          computed_at_ist: this.formatIstDateTime(r.computed_at),
        })),
        total: res.rows.length,
      };
    });
  }

  // =========================================================================
  // 6. UNIFIED CSV TEMPLATES, ROUND-TRIP IMPORTS & VALIDATION ERROR FILES
  // =========================================================================

  getImportTemplate(entity: string): string {
    switch (entity) {
      case 'program_outcomes':
        return [
          'program_code,kind,code,statement,is_active',
          'BTECH-CSE,PO,PO1,Apply mathematics and engineering fundamentals to complex computing problems.,true',
          'BTECH-CSE,PSO,PSO1,Design cloud-native distributed systems with verifiable performance guarantees.,true',
        ].join('\n');
      case 'peos':
        return [
          'program_code,code,statement,is_active',
          'BTECH-CSE,PEO1,Excel in software architecture or postgraduate research with ethical leadership.,true',
        ].join('\n');
      case 'missions':
        return [
          'department_code,kind,code,statement,is_active',
          'CSE,mission,M1,Impart rigorous computing education bridging theory and experiential engineering.,true',
        ].join('\n');
      case 'competencies_pis':
        return [
          'program_code,po_code,competency_code,competency_statement,pi_code,pi_statement',
          'BTECH-CSE,PO1,CL1.1,Mathematical and algorithmic modelling competence,1.1.1,Derive tight complexity bounds using recurrence equations.',
        ].join('\n');
      case 'co_po_maps':
        return [
          'course_code,co_code,program_code,po_code,strength,desired_strength,justification',
          'CSE-101,CO1,BTECH-CSE,PO1,3,3,Directly evaluates formal complexity proof skills.',
        ].join('\n');
      case 'peo_mission_maps':
        return [
          'program_code,peo_code,department_code,mission_code,strength,justification',
          'BTECH-CSE,PEO1,CSE,M1,3,Core technical leadership objective directly fulfills foundational mission.',
        ].join('\n');
      default:
        throw new HttpException(
          { title: 'Unsupported Import Entity', code: 'UNSUPPORTED_IMPORT_ENTITY', message: `Unknown entity '${entity}'.` },
          HttpStatus.BAD_REQUEST
        );
    }
  }

  async importEntityCsv(entity: string, dto: OutcomesImportCsvDto, user?: any) {
    const { rows } = this.parseCsvWithHeaders(dto.csv);
    if (rows.length === 0) {
      throw new HttpException(
        { title: 'Empty Import CSV', code: 'EMPTY_IMPORT_CSV', message: 'CSV must contain a header and at least one data row.' },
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
        [`imports/outcomes/${entity}_${Date.now()}.csv`, `${entity}_import.csv`, rawBytes.byteLength, uid]
      );
      const fileId = Number(sfRes.rows[0].id);

      const errors: Array<{ row_number: number; identifier: string; error_code: string; message: string }> = [];
      let okRows = 0;

      for (let idx = 0; idx < rows.length; idx++) {
        const rowNum = idx + 2;
        const r = rows[idx];
        try {
          if (entity === 'program_outcomes') {
            const pCode = (r.program_code || '').trim();
            const kind = (r.kind || 'PO').trim().toUpperCase();
            if (!['PO', 'PSO'].includes(kind)) throw { code: 'INVALID_PO_KIND', message: 'kind must be PO or PSO.' };
            const pRes = await query(`SELECT id FROM program WHERE lower(code) = lower($1) LIMIT 1`, [pCode]);
            if (!pRes.rows[0]) throw { code: 'PROGRAM_NOT_FOUND', message: `Program '${pCode}' not found.` };
            if (!r.code?.trim() || !r.statement?.trim()) throw { code: 'MISSING_FIELDS', message: 'code and statement are required.' };
            const active = !['false', '0', 'no'].includes((r.is_active || 'true').toLowerCase());
            await query(
              `INSERT INTO program_outcome (program_id, code, kind, statement, is_active)
               VALUES ($1, $2, $3, $4, $5)
               ON CONFLICT (program_id, code)
               DO UPDATE SET kind = EXCLUDED.kind, statement = EXCLUDED.statement, is_active = EXCLUDED.is_active`,
              [pRes.rows[0].id, r.code.trim().toUpperCase(), kind, r.statement.trim(), active]
            );
          } else if (entity === 'peos') {
            const pCode = (r.program_code || '').trim();
            const pRes = await query(`SELECT id FROM program WHERE lower(code) = lower($1) LIMIT 1`, [pCode]);
            if (!pRes.rows[0]) throw { code: 'PROGRAM_NOT_FOUND', message: `Program '${pCode}' not found.` };
            if (!r.code?.trim() || !r.statement?.trim()) throw { code: 'MISSING_FIELDS', message: 'code and statement are required.' };
            const active = !['false', '0', 'no'].includes((r.is_active || 'true').toLowerCase());
            await query(
              `INSERT INTO program_educational_objective (program_id, code, statement, is_active)
               VALUES ($1, $2, $3, $4)
               ON CONFLICT (program_id, code)
               DO UPDATE SET statement = EXCLUDED.statement, is_active = EXCLUDED.is_active`,
              [pRes.rows[0].id, r.code.trim().toUpperCase(), r.statement.trim(), active]
            );
          } else if (entity === 'missions') {
            const dCode = (r.department_code || '').trim();
            const dRes = await query(`SELECT id FROM department WHERE lower(code) = lower($1) LIMIT 1`, [dCode]);
            if (!dRes.rows[0]) throw { code: 'DEPARTMENT_NOT_FOUND', message: `Department '${dCode}' not found.` };
            const kind = ['vision', 'mission'].includes((r.kind || '').toLowerCase()) ? r.kind.toLowerCase() : 'mission';
            if (!r.code?.trim() || !r.statement?.trim()) throw { code: 'MISSING_FIELDS', message: 'code and statement are required.' };
            const active = !['false', '0', 'no'].includes((r.is_active || 'true').toLowerCase());
            await query(
              `INSERT INTO department_mission (department_id, kind, code, statement, is_active)
               VALUES ($1, $2, $3, $4, $5)`,
              [dRes.rows[0].id, kind, r.code.trim().toUpperCase(), r.statement.trim(), active]
            );
          } else if (entity === 'competencies_pis') {
            const pCode = (r.program_code || '').trim();
            const poCode = (r.po_code || '').trim();
            const poRes = await query(
              `SELECT po.id FROM program_outcome po JOIN program p ON p.id = po.program_id
               WHERE lower(p.code) = lower($1) AND lower(po.code) = lower($2) LIMIT 1`,
              [pCode, poCode]
            );
            if (!poRes.rows[0]) throw { code: 'PO_NOT_FOUND', message: `PO '${poCode}' on '${pCode}' not found.` };
            const poId = poRes.rows[0].id;
            let compId: number | null = null;
            if (r.competency_code?.trim()) {
              const exC = await query(`SELECT id FROM competency WHERE po_id = $1 AND lower(code) = lower($2) LIMIT 1`, [
                poId,
                r.competency_code.trim(),
              ]);
              if (exC.rows[0]) {
                compId = exC.rows[0].id;
              } else {
                const insC = await query(
                  `INSERT INTO competency (po_id, code, statement) VALUES ($1, $2, $3) RETURNING id`,
                  [poId, r.competency_code.trim(), r.competency_statement?.trim() || r.competency_code.trim()]
                );
                compId = insC.rows[0].id;
              }
            }
            if (r.pi_code?.trim() && r.pi_statement?.trim()) {
              await query(
                `INSERT INTO performance_indicator (po_id, competency_id, code, statement) VALUES ($1, $2, $3, $4)`,
                [poId, compId, r.pi_code.trim(), r.pi_statement.trim()]
              );
            }
          } else if (entity === 'co_po_maps') {
            const strength = Number(r.strength);
            if (![1, 2, 3].includes(strength)) throw { code: 'INVALID_STRENGTH', message: 'strength must be 1, 2, or 3.' };
            const coRes = await query(
              `SELECT co.id FROM course_outcome co JOIN course c ON c.id = co.course_id
               WHERE lower(c.code) = lower($1) AND lower(co.code) = lower($2) LIMIT 1`,
              [(r.course_code || '').trim(), (r.co_code || '').trim()]
            );
            if (!coRes.rows[0]) throw { code: 'CO_NOT_FOUND', message: `CO '${r.co_code}' not found.` };
            const poRes = await query(
              `SELECT po.id FROM program_outcome po JOIN program p ON p.id = po.program_id
               WHERE lower(p.code) = lower($1) AND lower(po.code) = lower($2) LIMIT 1`,
              [(r.program_code || '').trim(), (r.po_code || '').trim()]
            );
            if (!poRes.rows[0]) throw { code: 'PO_NOT_FOUND', message: `PO '${r.po_code}' not found.` };
            await query(
              `INSERT INTO co_po_map (co_id, po_id, strength, desired_strength, justification, is_published)
               VALUES ($1, $2, $3, $4, $5, true)
               ON CONFLICT (co_id, po_id)
               DO UPDATE SET strength = EXCLUDED.strength, desired_strength = EXCLUDED.desired_strength, justification = EXCLUDED.justification`,
              [coRes.rows[0].id, poRes.rows[0].id, strength, r.desired_strength ? Number(r.desired_strength) : strength, r.justification || null]
            );
          } else if (entity === 'peo_mission_maps') {
            const strength = Number(r.strength);
            if (![1, 2, 3].includes(strength)) throw { code: 'INVALID_STRENGTH', message: 'strength must be 1, 2, or 3.' };
            const peoRes = await query(
              `SELECT peo.id FROM program_educational_objective peo JOIN program p ON p.id = peo.program_id
               WHERE lower(p.code) = lower($1) AND lower(peo.code) = lower($2) LIMIT 1`,
              [(r.program_code || '').trim(), (r.peo_code || '').trim()]
            );
            if (!peoRes.rows[0]) throw { code: 'PEO_NOT_FOUND', message: `PEO '${r.peo_code}' not found.` };
            const misRes = await query(
              `SELECT dm.id FROM department_mission dm JOIN department d ON d.id = dm.department_id
               WHERE lower(d.code) = lower($1) AND lower(dm.code) = lower($2) LIMIT 1`,
              [(r.department_code || '').trim(), (r.mission_code || '').trim()]
            );
            if (!misRes.rows[0]) throw { code: 'MISSION_NOT_FOUND', message: `Mission '${r.mission_code}' not found.` };
            await query(
              `INSERT INTO peo_mission_map (peo_id, mission_id, strength, justification)
               VALUES ($1, $2, $3, $4)
               ON CONFLICT (peo_id, mission_id)
               DO UPDATE SET strength = EXCLUDED.strength, justification = EXCLUDED.justification`,
              [peoRes.rows[0].id, misRes.rows[0].id, strength, r.justification || null]
            );
          } else {
            throw { code: 'UNSUPPORTED_ENTITY', message: `Entity '${entity}' not supported.` };
          }
          okRows++;
        } catch (err: any) {
          errors.push({
            row_number: rowNum,
            identifier: r.code || r.co_code || r.peo_code || r.po_code || `Row ${rowNum}`,
            error_code: err?.code || 'ROW_VALIDATION_ERROR',
            message: err?.message || 'Row validation failed',
          });
        }
      }

      const status = errors.length > 0 && okRows === 0 ? 'failed' : 'done';
      const jobRes = await query(
        `INSERT INTO import_job (
           module_code, entity, file_id, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at
         )
         VALUES ('outcomes', $1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, now())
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
        errors,
      };
    });
  }

  async getImportJobErrorCsv(jobId: string): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT errors FROM import_job WHERE id = $1 AND module_code = 'outcomes'`,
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
}
