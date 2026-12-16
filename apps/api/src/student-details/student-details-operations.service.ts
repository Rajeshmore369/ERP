import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { StudentDetailsCoreService, CallerAccessScope } from './student-details-core.service.js';
import {
  CreateGuardianDto,
  UpdateGuardianDto,
  CreateSubgroupDto,
  UpdateSubgroupDto,
  ToggleSubgroupActiveDto,
  AssignSubgroupMembersDto,
  UpdateSubgroupMemberDto,
  CreateDiaryEntryDto,
  UpdateDiaryEntryDto,
  CreateStudentEnrollmentDto,
  UpdateStudentEnrollmentDto,
  UpsertColumnPreferenceDto,
  CreateStudentTemplateDto,
  UpdateStudentTemplateDto,
  GenerateStudentReportDto,
  GenerateProgressReportDto,
  BulkPrintCommunicationsDto,
  CreateStudentCustomFieldDto,
  UpdateStudentCustomFieldDto,
  UpdateStudentDetailsPolicyDto,
  CreateStudentDetailsAccessGrantDto,
} from './dto/student-details.dto.js';

export const DEFAULT_REPORT_PARAMETERS: Record<string, boolean> = {
  include_photo: true,
  include_guardian_details: true,
  include_fee_summary: true,
  include_assessment_results: true,
  include_subgroup_batches: true,
  include_diary_remarks: true,
  include_custom_fields: true,
  include_communication_log: false,
};

export const DEFAULT_STUDENT_COLUMNS: string[] = [
  'photo',
  'admission_no',
  'roll_no',
  'full_name',
  'department_name',
  'program_name',
  'section_name',
  'subgroups',
  'category',
  'phone',
  'fee_balance',
  'latest_cgpa',
  'status',
];

@Injectable()
export class StudentDetailsOperationsService {
  constructor(
    private tenantDb: TenantDbService,
    private coreService: StudentDetailsCoreService
  ) {}

  // =========================================================================
  // 1. GUARDIANS CRUD & EXPORT (guardian)
  // =========================================================================

  async listGuardians(
    filters: {
      search?: string;
      student_id?: string;
      section_id?: string;
      relation?: string;
      sortBy?: string;
      sortDir?: string;
      page?: number;
      limit?: number;
    },
    user: any
  ) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 250) : 25;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      name: 'gp.first_name',
      relation: 'g.relation',
      annual_income: 'g.annual_income',
      student_name: 'sp.first_name',
      id: 'g.id',
    };
    const sortCol = allowedSort[filters.sortBy || 'id'] || 'g.id';
    const sortDir = filters.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      const clauses: string[] = [this.coreService.buildStudentScopeSqlClause(scope, 'g.student_id', add)];

      if (filters.search && filters.search.trim()) {
        const p = add(`%${filters.search.trim()}%`);
        clauses.push(
          `(gp.first_name ILIKE ${p} OR COALESCE(gp.last_name, '') ILIKE ${p} OR COALESCE(gp.email, '') ILIKE ${p} OR COALESCE(gp.phone, '') ILIKE ${p} OR sp.first_name ILIKE ${p} OR s.admission_no ILIKE ${p})`
        );
      }
      if (filters.student_id && filters.student_id !== 'all') {
        const p = add(Number(filters.student_id));
        clauses.push(`g.student_id = ${p}`);
      }
      if (filters.section_id && filters.section_id !== 'all') {
        const p = add(Number(filters.section_id));
        clauses.push(
          `EXISTS (SELECT 1 FROM student_enrollment se WHERE se.student_id = g.student_id AND se.section_id = ${p})`
        );
      }
      if (filters.relation && filters.relation !== 'all') {
        const p = add(filters.relation.trim().toLowerCase());
        clauses.push(`LOWER(g.relation) = ${p}`);
      }

      const whereSql = clauses.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM guardian g
         JOIN person gp ON gp.id = g.person_id
         JOIN student s ON s.id = g.student_id
         JOIN person sp ON sp.id = s.person_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;
      const rowsRes = await query(
        `SELECT g.id, g.person_id, g.student_id, g.relation, g.occupation,
                g.annual_income::text AS annual_income,
                gp.first_name, gp.last_name,
                TRIM(gp.first_name || ' ' || COALESCE(gp.last_name, '')) AS guardian_name,
                gp.email, gp.phone,
                s.admission_no,
                TRIM(sp.first_name || ' ' || COALESCE(sp.last_name, '')) AS student_name
         FROM guardian g
         JOIN person gp ON gp.id = g.person_id
         JOIN student s ON s.id = g.student_id
         JOIN person sp ON sp.id = s.person_id
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, g.id DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, limit, offset]
      );

      const shouldMask = scope.policy.maskSensitiveFields && !scope.isAdmin;
      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          email: shouldMask ? this.coreService.maskEmail(r.email) : r.email,
          phone: shouldMask ? this.coreService.maskPhone(r.phone) : r.phone,
          annual_income: shouldMask && r.annual_income ? 'MASKED' : r.annual_income,
        })),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async exportGuardians(filters: Record<string, any>, user: any) {
    const listing = await this.listGuardians({ ...filters, page: 1, limit: 250 }, user);
    const lines = ['id,student_admission_no,student_name,guardian_name,relation,occupation,annual_income,email,phone'];
    for (const r of listing.data) {
      lines.push(
        [
          r.id,
          r.admission_no,
          r.student_name,
          r.guardian_name,
          r.relation,
          r.occupation || '',
          r.annual_income || '',
          r.email || '',
          r.phone || '',
        ]
          .map((v) => this.coreService.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordExportJobInTx(query, 'guardians_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { jobId, rowCount: listing.data.length, csv };
  }

  async getGuardian(idRaw: string, user: any): Promise<Record<string, any>> {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      const res = await query(
        `SELECT g.id, g.person_id, g.student_id, g.relation, g.occupation,
                g.annual_income::text AS annual_income,
                gp.first_name, gp.last_name,
                TRIM(gp.first_name || ' ' || COALESCE(gp.last_name, '')) AS guardian_name,
                gp.email, gp.phone, gp.address,
                s.admission_no,
                TRIM(sp.first_name || ' ' || COALESCE(sp.last_name, '')) AS student_name
         FROM guardian g
         JOIN person gp ON gp.id = g.person_id
         JOIN student s ON s.id = g.student_id
         JOIN person sp ON sp.id = s.person_id
         WHERE g.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Guardian Not Found', code: 'GUARDIAN_NOT_FOUND', message: `Guardian '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const row = res.rows[0];
      await this.coreService.assertStudentAccessibleInTx(query, scope, Number(row.student_id));
      return row;
    });
  }

  async createGuardian(dto: CreateGuardianDto, user: any) {
    const annualIncome =
      dto.annual_income !== undefined && dto.annual_income !== ''
        ? this.coreService.validateDecimalRupees(dto.annual_income, 'annual_income')
        : null;

    const createdId = await this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      const studentId = Number(dto.student_id);
      await this.coreService.assertStudentAccessibleInTx(query, scope, studentId);

      const pRes = await query(
        `INSERT INTO person (first_name, last_name, email, phone)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [
          dto.first_name.trim(),
          dto.last_name?.trim() || null,
          dto.email ? dto.email.trim().toLowerCase() : null,
          dto.phone?.trim() || null,
        ]
      );

      const gRes = await query(
        `INSERT INTO guardian (person_id, student_id, relation, occupation, annual_income)
         VALUES ($1, $2, $3, $4, $5::numeric(12,2))
         RETURNING id`,
        [pRes.rows[0].id, studentId, dto.relation.trim(), dto.occupation?.trim() || null, annualIncome]
      );

      return String(gRes.rows[0].id);
    });

    return this.getGuardian(createdId, user);
  }

  async updateGuardian(idRaw: string, dto: UpdateGuardianDto, user: any) {
    const existing = await this.getGuardian(idRaw, user);
    const annualIncome =
      dto.annual_income !== undefined
        ? dto.annual_income === null || dto.annual_income === ''
          ? null
          : this.coreService.validateDecimalRupees(dto.annual_income, 'annual_income')
        : undefined;

    await this.tenantDb.execute(async ({ query }) => {
      await query(
        `UPDATE person
         SET first_name = COALESCE($1, first_name),
             last_name = COALESCE($2, last_name),
             email = COALESCE($3, email),
             phone = COALESCE($4, phone),
             updated_at = now()
         WHERE id = $5`,
        [
          dto.first_name?.trim() || null,
          dto.last_name !== undefined ? dto.last_name?.trim() || null : null,
          dto.email ? dto.email.trim().toLowerCase() : null,
          dto.phone !== undefined ? dto.phone?.trim() || null : null,
          existing.person_id,
        ]
      );

      await query(
        `UPDATE guardian
         SET relation = COALESCE($1, relation),
             occupation = CASE WHEN $2::boolean THEN $3 ELSE occupation END,
             annual_income = CASE WHEN $4::boolean THEN $5::numeric(12,2) ELSE annual_income END
         WHERE id = $6`,
        [
          dto.relation?.trim() || null,
          dto.occupation !== undefined,
          dto.occupation?.trim() || null,
          annualIncome !== undefined,
          annualIncome ?? null,
          Number(idRaw),
        ]
      );
    });

    return this.getGuardian(idRaw, user);
  }

  async deleteGuardian(idRaw: string, user: any) {
    await this.getGuardian(idRaw, user);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM guardian WHERE id = $1`, [Number(idRaw)]);
      return { deleted: true, id: idRaw };
    });
  }

  // =========================================================================
  // 2. SUBGROUPS / PRACTICAL BATCHES CRUD & EXPORT (student_subgroup)
  // =========================================================================

  async listSubgroups(
    filters: {
      search?: string;
      section_id?: string;
      department_id?: string;
      program_id?: string;
      kind?: string;
      is_active?: string;
      sortBy?: string;
      sortDir?: string;
      page?: number;
      limit?: number;
    },
    user: any
  ) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 250) : 50;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      name: 'sg.name',
      kind: 'sg.kind',
      section: 'sec.name',
      is_active: 'sg.is_active',
      id: 'sg.id',
    };
    const sortCol = allowedSort[filters.sortBy || 'name'] || 'sg.name';
    const sortDir = filters.sortDir?.toLowerCase() === 'desc' ? 'DESC' : 'ASC';

    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      const clauses: string[] = ['1=1'];

      if (scope.mode !== 'all') {
        const p = add(scope.allowedSectionIds.length > 0 ? scope.allowedSectionIds : [-1]);
        clauses.push(`sg.section_id = ANY(${p}::bigint[])`);
      }

      if (filters.search && filters.search.trim()) {
        const p = add(`%${filters.search.trim()}%`);
        clauses.push(`(sg.name ILIKE ${p} OR sec.name ILIKE ${p} OR pr.name ILIKE ${p})`);
      }
      if (filters.section_id && filters.section_id !== 'all') {
        const p = add(Number(filters.section_id));
        clauses.push(`sg.section_id = ${p}`);
      }
      if (filters.department_id && filters.department_id !== 'all') {
        const p = add(Number(filters.department_id));
        clauses.push(`pr.department_id = ${p}`);
      }
      if (filters.program_id && filters.program_id !== 'all') {
        const p = add(Number(filters.program_id));
        clauses.push(`b.program_id = ${p}`);
      }
      if (filters.kind && filters.kind !== 'all') {
        const p = add(filters.kind.trim());
        clauses.push(`sg.kind = ${p}`);
      }
      if (filters.is_active === 'true' || filters.is_active === 'false') {
        const p = add(filters.is_active === 'true');
        clauses.push(`sg.is_active = ${p}`);
      }

      const whereSql = clauses.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM student_subgroup sg
         JOIN section sec ON sec.id = sg.section_id
         JOIN batch b ON b.id = sec.batch_id
         JOIN program pr ON pr.id = b.program_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;
      const rowsRes = await query(
        `SELECT sg.id, sg.section_id, sg.name, sg.kind, sg.is_active,
                sec.name AS section_name,
                t.name AS term_name,
                pr.id AS program_id, pr.code AS program_code, pr.name AS program_name,
                d.id AS department_id, d.code AS department_code, d.name AS department_name,
                (SELECT COUNT(*)::int FROM student_subgroup_member sgm WHERE sgm.subgroup_id = sg.id) AS member_count
         FROM student_subgroup sg
         JOIN section sec ON sec.id = sg.section_id
         JOIN term t ON t.id = sec.term_id
         JOIN batch b ON b.id = sec.batch_id
         JOIN program pr ON pr.id = b.program_id
         JOIN department d ON d.id = pr.department_id
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, sg.id ASC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async exportSubgroups(filters: Record<string, any>, user: any) {
    const listing = await this.listSubgroups({ ...filters, page: 1, limit: 250 }, user);
    const lines = ['id,name,kind,is_active,section_name,program_name,department_name,member_count'];
    for (const r of listing.data) {
      lines.push(
        [
          r.id,
          r.name,
          r.kind,
          r.is_active,
          r.section_name,
          r.program_name,
          r.department_name,
          r.member_count,
        ]
          .map((v) => this.coreService.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordExportJobInTx(query, 'subgroups_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { jobId, rowCount: listing.data.length, csv };
  }

  async getSubgroup(idRaw: string, user: any): Promise<Record<string, any>> {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      const res = await query(
        `SELECT sg.id, sg.section_id, sg.name, sg.kind, sg.is_active,
                sec.name AS section_name,
                pr.id AS program_id, pr.code AS program_code, pr.name AS program_name,
                d.id AS department_id, d.code AS department_code, d.name AS department_name
         FROM student_subgroup sg
         JOIN section sec ON sec.id = sg.section_id
         JOIN batch b ON b.id = sec.batch_id
         JOIN program pr ON pr.id = b.program_id
         JOIN department d ON d.id = pr.department_id
         WHERE sg.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Subgroup Not Found', code: 'SUBGROUP_NOT_FOUND', message: `Subgroup '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const row = res.rows[0];
      await this.coreService.assertSectionAccessibleInTx(query, scope, Number(row.section_id));

      const membersRes = await query(
        `SELECT sgm.subgroup_id, sgm.student_id,
                s.admission_no, COALESCE(s.roll_no, se.roll_no) AS roll_no, s.status,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                p.email
         FROM student_subgroup_member sgm
         JOIN student s ON s.id = sgm.student_id
         JOIN person p ON p.id = s.person_id
         LEFT JOIN student_enrollment se ON se.student_id = s.id AND se.section_id = $2
         WHERE sgm.subgroup_id = $1
         ORDER BY COALESCE(s.roll_no, se.roll_no, s.admission_no) ASC`,
        [id, row.section_id]
      );

      return {
        ...row,
        member_count: membersRes.rows.length,
        members: membersRes.rows,
      };
    });
  }

  async createSubgroup(dto: CreateSubgroupDto, user: any) {
    const sectionId = Number(dto.section_id);
    const createdId = await this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      await this.coreService.assertSectionAccessibleInTx(query, scope, sectionId);

      const dup = await query(
        `SELECT id FROM student_subgroup WHERE section_id = $1 AND LOWER(name) = LOWER($2) LIMIT 1`,
        [sectionId, dto.name.trim()]
      );
      if (dup.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Duplicate Subgroup Name',
            code: 'SUBGROUP_NAME_EXISTS',
            message: `Subgroup '${dto.name.trim()}' already exists in this section`,
          },
          HttpStatus.CONFLICT
        );
      }

      const sgRes = await query(
        `INSERT INTO student_subgroup (section_id, name, kind, is_active)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [sectionId, dto.name.trim(), dto.kind || 'practical', dto.is_active !== false]
      );
      const sgId = Number(sgRes.rows[0].id);

      if (Array.isArray(dto.student_ids) && dto.student_ids.length > 0) {
        for (const sidRaw of dto.student_ids) {
          const sid = Number(sidRaw);
          const studCheck = await query(`SELECT id FROM student WHERE id = $1`, [sid]);
          if (studCheck.rows.length > 0) {
            await query(
              `INSERT INTO student_subgroup_member (subgroup_id, student_id)
               VALUES ($1, $2)
               ON CONFLICT DO NOTHING`,
              [sgId, sid]
            );
          }
        }
      }

      return String(sgId);
    });

    return this.getSubgroup(createdId, user);
  }

  async updateSubgroup(idRaw: string, dto: UpdateSubgroupDto, user: any) {
    const existing = await this.getSubgroup(idRaw, user);
    const targetSectionId = dto.section_id ? Number(dto.section_id) : Number(existing.section_id);

    await this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      await this.coreService.assertSectionAccessibleInTx(query, scope, targetSectionId);

      if (dto.name && dto.name.trim().toLowerCase() !== String(existing.name).toLowerCase()) {
        const dup = await query(
          `SELECT id FROM student_subgroup WHERE section_id = $1 AND LOWER(name) = LOWER($2) AND id <> $3 LIMIT 1`,
          [targetSectionId, dto.name.trim(), Number(idRaw)]
        );
        if (dup.rows.length > 0) {
          throw new HttpException(
            {
              title: 'Duplicate Subgroup Name',
              code: 'SUBGROUP_NAME_EXISTS',
              message: `Subgroup '${dto.name.trim()}' already exists in this section`,
            },
            HttpStatus.CONFLICT
          );
        }
      }

      await query(
        `UPDATE student_subgroup
         SET section_id = $1,
             name = COALESCE($2, name),
             kind = COALESCE($3, kind),
             is_active = COALESCE($4, is_active)
         WHERE id = $5`,
        [
          targetSectionId,
          dto.name?.trim() || null,
          dto.kind || null,
          dto.is_active !== undefined ? dto.is_active : null,
          Number(idRaw),
        ]
      );

      if (Array.isArray(dto.student_ids)) {
        await query(`DELETE FROM student_subgroup_member WHERE subgroup_id = $1`, [Number(idRaw)]);
        for (const sidRaw of dto.student_ids) {
          const sid = Number(sidRaw);
          const studCheck = await query(`SELECT id FROM student WHERE id = $1`, [sid]);
          if (studCheck.rows.length > 0) {
            await query(
              `INSERT INTO student_subgroup_member (subgroup_id, student_id)
               VALUES ($1, $2)
               ON CONFLICT DO NOTHING`,
              [Number(idRaw), sid]
            );
          }
        }
      }
    });

    return this.getSubgroup(idRaw, user);
  }

  async toggleSubgroupActive(idRaw: string, dto: ToggleSubgroupActiveDto, user: any) {
    return this.updateSubgroup(idRaw, { is_active: dto.is_active }, user);
  }

  async deleteSubgroup(idRaw: string, user: any) {
    await this.getSubgroup(idRaw, user);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM student_subgroup WHERE id = $1`, [Number(idRaw)]);
      return { deleted: true, id: idRaw };
    });
  }

  // =========================================================================
  // 3. SUBGROUP MEMBERS CRUD & EXPORT (student_subgroup_member)
  // =========================================================================

  async listSubgroupMembers(
    filters: {
      search?: string;
      subgroup_id?: string;
      section_id?: string;
      student_id?: string;
      sortBy?: string;
      sortDir?: string;
      page?: number;
      limit?: number;
    },
    user: any
  ) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 250) : 50;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      student_name: 'p.first_name',
      admission_no: 's.admission_no',
      subgroup_name: 'sg.name',
    };
    const sortCol = allowedSort[filters.sortBy || 'subgroup_name'] || 'sg.name';
    const sortDir = filters.sortDir?.toLowerCase() === 'desc' ? 'DESC' : 'ASC';

    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      const clauses: string[] = ['1=1'];

      if (scope.mode !== 'all') {
        const p = add(scope.allowedSectionIds.length > 0 ? scope.allowedSectionIds : [-1]);
        clauses.push(`sg.section_id = ANY(${p}::bigint[])`);
      }

      if (filters.search && filters.search.trim()) {
        const p = add(`%${filters.search.trim()}%`);
        clauses.push(`(p.first_name ILIKE ${p} OR COALESCE(p.last_name, '') ILIKE ${p} OR s.admission_no ILIKE ${p} OR sg.name ILIKE ${p})`);
      }
      if (filters.subgroup_id && filters.subgroup_id !== 'all') {
        const p = add(Number(filters.subgroup_id));
        clauses.push(`sgm.subgroup_id = ${p}`);
      }
      if (filters.section_id && filters.section_id !== 'all') {
        const p = add(Number(filters.section_id));
        clauses.push(`sg.section_id = ${p}`);
      }
      if (filters.student_id && filters.student_id !== 'all') {
        const p = add(Number(filters.student_id));
        clauses.push(`sgm.student_id = ${p}`);
      }

      const whereSql = clauses.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM student_subgroup_member sgm
         JOIN student_subgroup sg ON sg.id = sgm.subgroup_id
         JOIN student s ON s.id = sgm.student_id
         JOIN person p ON p.id = s.person_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;
      const rowsRes = await query(
        `SELECT sgm.subgroup_id, sgm.student_id,
                sg.name AS subgroup_name, sg.kind AS subgroup_kind, sg.is_active AS subgroup_is_active,
                sg.section_id, sec.name AS section_name,
                s.admission_no, s.roll_no, s.status AS student_status,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name
         FROM student_subgroup_member sgm
         JOIN student_subgroup sg ON sg.id = sgm.subgroup_id
         JOIN section sec ON sec.id = sg.section_id
         JOIN student s ON s.id = sgm.student_id
         JOIN person p ON p.id = s.person_id
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, sgm.student_id ASC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async exportSubgroupMembers(filters: Record<string, any>, user: any) {
    const listing = await this.listSubgroupMembers({ ...filters, page: 1, limit: 250 }, user);
    const lines = ['subgroup_id,subgroup_name,subgroup_kind,section_name,student_id,admission_no,roll_no,student_name'];
    for (const r of listing.data) {
      lines.push(
        [
          r.subgroup_id,
          r.subgroup_name,
          r.subgroup_kind,
          r.section_name,
          r.student_id,
          r.admission_no,
          r.roll_no || '',
          r.student_name,
        ]
          .map((v) => this.coreService.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordExportJobInTx(
        query,
        'subgroup_members_export',
        'csv',
        filters,
        Buffer.from(csv, 'utf8'),
        user?.userId
      )
    );
    return { jobId, rowCount: listing.data.length, csv };
  }

  async getSubgroupMember(subgroupIdRaw: string, studentIdRaw: string, user: any) {
    const subgroupId = Number(subgroupIdRaw);
    const studentId = Number(studentIdRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      const res = await query(
        `SELECT sgm.subgroup_id, sgm.student_id,
                sg.name AS subgroup_name, sg.kind AS subgroup_kind, sg.section_id,
                sec.name AS section_name,
                s.admission_no, TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name
         FROM student_subgroup_member sgm
         JOIN student_subgroup sg ON sg.id = sgm.subgroup_id
         JOIN section sec ON sec.id = sg.section_id
         JOIN student s ON s.id = sgm.student_id
         JOIN person p ON p.id = s.person_id
         WHERE sgm.subgroup_id = $1 AND sgm.student_id = $2`,
        [subgroupId, studentId]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Subgroup Member Not Found',
            code: 'SUBGROUP_MEMBER_NOT_FOUND',
            message: 'Subgroup membership not found',
          },
          HttpStatus.NOT_FOUND
        );
      }
      await this.coreService.assertSectionAccessibleInTx(query, scope, Number(res.rows[0].section_id));
      return res.rows[0];
    });
  }

  async assignSubgroupMembers(dto: AssignSubgroupMembersDto, user: any) {
    const subgroupId = Number(dto.subgroup_id);
    const rawIds = [
      ...(dto.student_id ? [dto.student_id] : []),
      ...(Array.isArray(dto.student_ids) ? dto.student_ids : []),
    ]
      .map((x) => Number(x))
      .filter((n) => n > 0);

    if (rawIds.length === 0) {
      throw new HttpException(
        {
          title: 'Missing Student IDs',
          code: 'STUDENT_IDS_REQUIRED',
          message: 'Provide student_id or student_ids to add to the subgroup',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      const sgRes = await query(`SELECT id, section_id, name FROM student_subgroup WHERE id = $1`, [subgroupId]);
      if (sgRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Subgroup Not Found', code: 'SUBGROUP_NOT_FOUND', message: `Subgroup '${subgroupId}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      await this.coreService.assertSectionAccessibleInTx(query, scope, Number(sgRes.rows[0].section_id));

      let assignedCount = 0;
      for (const sid of rawIds) {
        const studRes = await query(`SELECT id FROM student WHERE id = $1`, [sid]);
        if (studRes.rows.length === 0) {
          throw new HttpException(
            { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: `Student '${sid}' not found` },
            HttpStatus.NOT_FOUND
          );
        }
        await query(
          `INSERT INTO student_subgroup_member (subgroup_id, student_id)
           VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [subgroupId, sid]
        );
        assignedCount++;
      }

      return {
        subgroup_id: String(subgroupId),
        assignedCount,
        student_ids: rawIds.map(String),
      };
    });
  }

  async updateSubgroupMember(subgroupIdRaw: string, studentIdRaw: string, dto: UpdateSubgroupMemberDto, user: any) {
    await this.getSubgroupMember(subgroupIdRaw, studentIdRaw, user);
    const newSgId = Number(dto.new_subgroup_id);
    const studentId = Number(studentIdRaw);

    await this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      const targetSg = await query(`SELECT id, section_id FROM student_subgroup WHERE id = $1`, [newSgId]);
      if (targetSg.rows.length === 0) {
        throw new HttpException(
          { title: 'Subgroup Not Found', code: 'SUBGROUP_NOT_FOUND', message: 'Target subgroup not found' },
          HttpStatus.NOT_FOUND
        );
      }
      await this.coreService.assertSectionAccessibleInTx(query, scope, Number(targetSg.rows[0].section_id));

      await query(`DELETE FROM student_subgroup_member WHERE subgroup_id = $1 AND student_id = $2`, [
        Number(subgroupIdRaw),
        studentId,
      ]);
      await query(
        `INSERT INTO student_subgroup_member (subgroup_id, student_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [newSgId, studentId]
      );
    });

    return this.getSubgroupMember(String(newSgId), String(studentId), user);
  }

  async removeSubgroupMember(subgroupIdRaw: string, studentIdRaw: string, user: any) {
    await this.getSubgroupMember(subgroupIdRaw, studentIdRaw, user);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM student_subgroup_member WHERE subgroup_id = $1 AND student_id = $2`, [
        Number(subgroupIdRaw),
        Number(studentIdRaw),
      ]);
      return { deleted: true, subgroup_id: subgroupIdRaw, student_id: studentIdRaw };
    });
  }

  // =========================================================================
  // 4. STUDENT DIARY ENTRIES CRUD, EXPORT & STUDENT/PARENT VISIBILITY (student_diary_entry)
  // =========================================================================

  private buildDiaryVisibilitySql(scope: CallerAccessScope, addParam: (val: any) => string): string {
    if (scope.mode === 'all') {
      return '1=1';
    }

    if (scope.mode === 'student' || scope.mode === 'parent') {
      // Business Rule 2: Student diary entries are visible to the student and parents
      // (their own direct entries + section-wide entries for sections they/their child are enrolled in)
      const studP = addParam(scope.allowedStudentIds.length > 0 ? scope.allowedStudentIds : [-1]);
      const secP = addParam(scope.allowedSectionIds.length > 0 ? scope.allowedSectionIds : [-1]);
      return `(
        d.student_id = ANY(${studP}::bigint[])
        OR (d.student_id IS NULL AND d.section_id = ANY(${secP}::bigint[]))
      )`;
    }

    // Faculty scoped (Business Rule 1): sections taught or mentored students
    const secP = addParam(scope.allowedSectionIds.length > 0 ? scope.allowedSectionIds : [-1]);
    const studP = addParam(scope.allowedStudentIds.length > 0 ? scope.allowedStudentIds : [-1]);
    return `(
      d.section_id = ANY(${secP}::bigint[])
      OR d.student_id = ANY(${studP}::bigint[])
      OR EXISTS (
        SELECT 1 FROM student_enrollment se_d
        WHERE se_d.student_id = d.student_id AND se_d.section_id = ANY(${secP}::bigint[])
      )
    )`;
  }

  async listDiaryEntries(
    filters: {
      search?: string;
      student_id?: string;
      section_id?: string;
      kind?: string;
      acknowledged?: string;
      from_date?: string;
      to_date?: string;
      sortBy?: string;
      sortDir?: string;
      page?: number;
      limit?: number;
    },
    user: any
  ) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 250) : 25;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      entry_date: 'd.entry_date',
      kind: 'd.kind',
      id: 'd.id',
    };
    const sortCol = allowedSort[filters.sortBy || 'entry_date'] || 'd.entry_date';
    const sortDir = filters.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      const clauses: string[] = [this.buildDiaryVisibilitySql(scope, add)];

      if (filters.search && filters.search.trim()) {
        const p = add(`%${filters.search.trim()}%`);
        clauses.push(`(d.body ILIKE ${p} OR COALESCE(sp.first_name, '') ILIKE ${p} OR COALESCE(sec.name, '') ILIKE ${p})`);
      }
      if (filters.student_id && filters.student_id !== 'all') {
        const p = add(Number(filters.student_id));
        clauses.push(`d.student_id = ${p}`);
      }
      if (filters.section_id && filters.section_id !== 'all') {
        const p = add(Number(filters.section_id));
        clauses.push(`d.section_id = ${p}`);
      }
      if (filters.kind && filters.kind !== 'all') {
        const p = add(filters.kind.trim());
        clauses.push(`d.kind = ${p}`);
      }
      if (filters.acknowledged === 'true') {
        clauses.push(`d.acknowledged_at IS NOT NULL`);
      } else if (filters.acknowledged === 'false') {
        clauses.push(`d.acknowledged_at IS NULL`);
      }
      if (filters.from_date) {
        const p = add(filters.from_date);
        clauses.push(`d.entry_date >= ${p}::date`);
      }
      if (filters.to_date) {
        const p = add(filters.to_date);
        clauses.push(`d.entry_date <= ${p}::date`);
      }

      const whereSql = clauses.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM student_diary_entry d
         LEFT JOIN student s ON s.id = d.student_id
         LEFT JOIN person sp ON sp.id = s.person_id
         LEFT JOIN section sec ON sec.id = d.section_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;
      const rowsRes = await query(
        `SELECT d.id, d.student_id, d.section_id, d.author_user_id, d.entry_date, d.kind, d.body,
                d.file_ids, d.acknowledged_at,
                s.admission_no,
                CASE WHEN sp.id IS NOT NULL THEN TRIM(sp.first_name || ' ' || COALESCE(sp.last_name, '')) ELSE NULL END AS student_name,
                sec.name AS section_name,
                TRIM(ap.first_name || ' ' || COALESCE(ap.last_name, '')) AS author_name
         FROM student_diary_entry d
         LEFT JOIN student s ON s.id = d.student_id
         LEFT JOIN person sp ON sp.id = s.person_id
         LEFT JOIN section sec ON sec.id = d.section_id
         LEFT JOIN app_user au ON au.id = d.author_user_id
         LEFT JOIN person ap ON ap.id = au.person_id
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, d.id DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, limit, offset]
      );

      return {
        viewerRoleMode: scope.mode,
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          entry_date_ist: this.coreService.formatIstDate(r.entry_date),
          acknowledged_at_ist: this.coreService.formatIstDate(r.acknowledged_at),
          is_acknowledged: Boolean(r.acknowledged_at),
        })),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async exportDiaryEntries(filters: Record<string, any>, user: any) {
    const listing = await this.listDiaryEntries({ ...filters, page: 1, limit: 250 }, user);
    const lines = ['id,entry_date,kind,student_admission_no,student_name,section_name,author_name,is_acknowledged,body'];
    for (const r of listing.data) {
      lines.push(
        [
          r.id,
          r.entry_date_ist || r.entry_date,
          r.kind,
          r.admission_no || '',
          r.student_name || 'All Section Students',
          r.section_name || '',
          r.author_name || '',
          r.is_acknowledged,
          r.body,
        ]
          .map((v) => this.coreService.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordExportJobInTx(query, 'diary_entries_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { jobId, rowCount: listing.data.length, csv };
  }

  async getDiaryEntry(idRaw: string, user: any): Promise<Record<string, any>> {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      const params: any[] = [id];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      const visSql = this.buildDiaryVisibilitySql(scope, add);

      const res = await query(
        `SELECT d.id, d.student_id, d.section_id, d.author_user_id, d.entry_date, d.kind, d.body,
                d.file_ids, d.acknowledged_at,
                s.admission_no,
                CASE WHEN sp.id IS NOT NULL THEN TRIM(sp.first_name || ' ' || COALESCE(sp.last_name, '')) ELSE NULL END AS student_name,
                sec.name AS section_name,
                TRIM(ap.first_name || ' ' || COALESCE(ap.last_name, '')) AS author_name
         FROM student_diary_entry d
         LEFT JOIN student s ON s.id = d.student_id
         LEFT JOIN person sp ON sp.id = s.person_id
         LEFT JOIN section sec ON sec.id = d.section_id
         LEFT JOIN app_user au ON au.id = d.author_user_id
         LEFT JOIN person ap ON ap.id = au.person_id
         WHERE d.id = $1 AND (${visSql})`,
        params
      );
      if (res.rows.length === 0) {
        const rawExists = await query(`SELECT id FROM student_diary_entry WHERE id = $1`, [id]);
        if (rawExists.rows.length > 0) {
          throw new HttpException(
            {
              title: 'Diary Entry Restricted',
              code: 'DIARY_ENTRY_ACCESS_RESTRICTED',
              message: 'You do not have access to view this student diary entry',
            },
            HttpStatus.FORBIDDEN
          );
        }
        throw new HttpException(
          { title: 'Diary Entry Not Found', code: 'DIARY_ENTRY_NOT_FOUND', message: `Diary entry '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }

      const r = res.rows[0];
      return {
        ...r,
        entry_date_ist: this.coreService.formatIstDate(r.entry_date),
        acknowledged_at_ist: this.coreService.formatIstDate(r.acknowledged_at),
        is_acknowledged: Boolean(r.acknowledged_at),
      };
    });
  }

  async createDiaryEntry(dto: CreateDiaryEntryDto, user: any) {
    if (!dto.student_id && !dto.section_id) {
      throw new HttpException(
        {
          title: 'Target Required',
          code: 'DIARY_TARGET_REQUIRED',
          message: 'Provide at least student_id or section_id for a student diary entry',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const createdId = await this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      const studentId = dto.student_id ? Number(dto.student_id) : null;
      const sectionId = dto.section_id ? Number(dto.section_id) : null;

      if (studentId) {
        await this.coreService.assertStudentAccessibleInTx(query, scope, studentId);
      }
      if (sectionId) {
        await this.coreService.assertSectionAccessibleInTx(query, scope, sectionId);
      }

      const fileIds = Array.isArray(dto.file_ids) ? dto.file_ids.map((x) => Number(x)) : null;

      const res = await query(
        `INSERT INTO student_diary_entry (
           student_id, section_id, author_user_id, entry_date, kind, body, file_ids
         )
         VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE), $5, $6, $7::bigint[])
         RETURNING id`,
        [
          studentId,
          sectionId,
          Number(user.userId),
          dto.entry_date || null,
          dto.kind || 'note',
          dto.body.trim(),
          fileIds,
        ]
      );
      return String(res.rows[0].id);
    });

    return this.getDiaryEntry(createdId, user);
  }

  async updateDiaryEntry(idRaw: string, dto: UpdateDiaryEntryDto, user: any) {
    await this.getDiaryEntry(idRaw, user);
    await this.tenantDb.execute(async ({ query }) => {
      const fileIds = Array.isArray(dto.file_ids) ? dto.file_ids.map((x) => Number(x)) : null;
      await query(
        `UPDATE student_diary_entry
         SET entry_date = COALESCE($1::date, entry_date),
             kind = COALESCE($2, kind),
             body = COALESCE($3, body),
             file_ids = CASE WHEN $4::boolean THEN $5::bigint[] ELSE file_ids END
         WHERE id = $6`,
        [
          dto.entry_date || null,
          dto.kind || null,
          dto.body?.trim() || null,
          dto.file_ids !== undefined,
          fileIds,
          Number(idRaw),
        ]
      );
    });
    return this.getDiaryEntry(idRaw, user);
  }

  async acknowledgeDiaryEntry(idRaw: string, user: any) {
    await this.getDiaryEntry(idRaw, user);
    await this.tenantDb.execute(async ({ query }) => {
      await query(
        `UPDATE student_diary_entry
         SET acknowledged_at = COALESCE(acknowledged_at, now())
         WHERE id = $1`,
        [Number(idRaw)]
      );
    });
    return this.getDiaryEntry(idRaw, user);
  }

  async deleteDiaryEntry(idRaw: string, user: any) {
    await this.getDiaryEntry(idRaw, user);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM student_diary_entry WHERE id = $1`, [Number(idRaw)]);
      return { deleted: true, id: idRaw };
    });
  }

  // =========================================================================
  // 5. STUDENT ENROLLMENTS CRUD & EXPORT (student_enrollment)
  // =========================================================================

  async listEnrollments(
    filters: {
      search?: string;
      student_id?: string;
      section_id?: string;
      department_id?: string;
      program_id?: string;
      status?: string;
      sortBy?: string;
      sortDir?: string;
      page?: number;
      limit?: number;
    },
    user: any
  ) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 250) : 50;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      roll_no: 'se.roll_no',
      student_name: 'p.first_name',
      section_name: 'sec.name',
      status: 'se.status',
      id: 'se.id',
    };
    const sortCol = allowedSort[filters.sortBy || 'roll_no'] || 'se.roll_no';
    const sortDir = filters.sortDir?.toLowerCase() === 'desc' ? 'DESC' : 'ASC';

    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      const clauses: string[] = ['1=1'];

      if (scope.mode !== 'all') {
        const secP = add(scope.allowedSectionIds.length > 0 ? scope.allowedSectionIds : [-1]);
        const studP = add(scope.allowedStudentIds.length > 0 ? scope.allowedStudentIds : [-1]);
        clauses.push(`(se.section_id = ANY(${secP}::bigint[]) OR se.student_id = ANY(${studP}::bigint[]))`);
      }

      if (filters.search && filters.search.trim()) {
        const p = add(`%${filters.search.trim()}%`);
        clauses.push(`(p.first_name ILIKE ${p} OR COALESCE(p.last_name, '') ILIKE ${p} OR s.admission_no ILIKE ${p} OR COALESCE(se.roll_no, '') ILIKE ${p} OR sec.name ILIKE ${p})`);
      }
      if (filters.student_id && filters.student_id !== 'all') {
        const p = add(Number(filters.student_id));
        clauses.push(`se.student_id = ${p}`);
      }
      if (filters.section_id && filters.section_id !== 'all') {
        const p = add(Number(filters.section_id));
        clauses.push(`se.section_id = ${p}`);
      }
      if (filters.department_id && filters.department_id !== 'all') {
        const p = add(Number(filters.department_id));
        clauses.push(`pr.department_id = ${p}`);
      }
      if (filters.program_id && filters.program_id !== 'all') {
        const p = add(Number(filters.program_id));
        clauses.push(`b.program_id = ${p}`);
      }
      if (filters.status && filters.status !== 'all') {
        const p = add(filters.status.trim());
        clauses.push(`se.status = ${p}`);
      }

      const whereSql = clauses.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM student_enrollment se
         JOIN student s ON s.id = se.student_id
         JOIN person p ON p.id = s.person_id
         JOIN section sec ON sec.id = se.section_id
         JOIN batch b ON b.id = sec.batch_id
         JOIN program pr ON pr.id = b.program_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;
      const rowsRes = await query(
        `SELECT se.id, se.student_id, se.section_id, se.roll_no, se.status,
                s.admission_no,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                sec.name AS section_name,
                t.name AS term_name,
                pr.code AS program_code, pr.name AS program_name,
                d.code AS department_code, d.name AS department_name
         FROM student_enrollment se
         JOIN student s ON s.id = se.student_id
         JOIN person p ON p.id = s.person_id
         JOIN section sec ON sec.id = se.section_id
         JOIN term t ON t.id = sec.term_id
         JOIN batch b ON b.id = sec.batch_id
         JOIN program pr ON pr.id = b.program_id
         JOIN department d ON d.id = pr.department_id
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, se.id DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async exportEnrollments(filters: Record<string, any>, user: any) {
    const listing = await this.listEnrollments({ ...filters, page: 1, limit: 250 }, user);
    const lines = ['id,admission_no,student_name,roll_no,section_name,term_name,program_name,department_name,status'];
    for (const r of listing.data) {
      lines.push(
        [
          r.id,
          r.admission_no,
          r.student_name,
          r.roll_no || '',
          r.section_name,
          r.term_name,
          r.program_name,
          r.department_name,
          r.status,
        ]
          .map((v) => this.coreService.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordExportJobInTx(query, 'enrollments_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { jobId, rowCount: listing.data.length, csv };
  }

  async getEnrollment(idRaw: string, user: any): Promise<Record<string, any>> {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      const res = await query(
        `SELECT se.id, se.student_id, se.section_id, se.roll_no, se.status,
                s.admission_no,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                sec.name AS section_name,
                t.name AS term_name,
                pr.name AS program_name,
                d.name AS department_name
         FROM student_enrollment se
         JOIN student s ON s.id = se.student_id
         JOIN person p ON p.id = s.person_id
         JOIN section sec ON sec.id = se.section_id
         JOIN term t ON t.id = sec.term_id
         JOIN batch b ON b.id = sec.batch_id
         JOIN program pr ON pr.id = b.program_id
         JOIN department d ON d.id = pr.department_id
         WHERE se.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Enrollment Not Found', code: 'ENROLLMENT_NOT_FOUND', message: `Enrollment '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const row = res.rows[0];
      if (scope.mode !== 'all') {
        const canSee =
          scope.allowedSectionIds.includes(Number(row.section_id)) ||
          scope.allowedStudentIds.includes(Number(row.student_id));
        if (!canSee) {
          throw new HttpException(
            {
              title: 'Section Access Restricted',
              code: 'SECTION_ACCESS_RESTRICTED',
              message: 'You do not have access to this enrollment section',
            },
            HttpStatus.FORBIDDEN
          );
        }
      }
      return row;
    });
  }

  async createEnrollment(dto: CreateStudentEnrollmentDto, user: any) {
    const studentId = Number(dto.student_id);
    const sectionId = Number(dto.section_id);

    const createdId = await this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      await this.coreService.assertSectionAccessibleInTx(query, scope, sectionId);

      const studCheck = await query(`SELECT id FROM student WHERE id = $1`, [studentId]);
      if (studCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: `Student '${studentId}' not found` },
          HttpStatus.NOT_FOUND
        );
      }

      const dup = await query(
        `SELECT id FROM student_enrollment WHERE student_id = $1 AND section_id = $2 LIMIT 1`,
        [studentId, sectionId]
      );
      if (dup.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Duplicate Enrollment',
            code: 'ENROLLMENT_ALREADY_EXISTS',
            message: 'Student is already enrolled in this section',
          },
          HttpStatus.CONFLICT
        );
      }

      const ins = await query(
        `INSERT INTO student_enrollment (student_id, section_id, roll_no, status)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [studentId, sectionId, dto.roll_no?.trim() || null, dto.status || 'active']
      );
      return String(ins.rows[0].id);
    });

    return this.getEnrollment(createdId, user);
  }

  async updateEnrollment(idRaw: string, dto: UpdateStudentEnrollmentDto, user: any) {
    const existing = await this.getEnrollment(idRaw, user);
    const targetSecId = dto.section_id ? Number(dto.section_id) : Number(existing.section_id);

    await this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      await this.coreService.assertSectionAccessibleInTx(query, scope, targetSecId);

      await query(
        `UPDATE student_enrollment
         SET section_id = $1,
             roll_no = CASE WHEN $2::boolean THEN $3 ELSE roll_no END,
             status = COALESCE($4, status)
         WHERE id = $5`,
        [
          targetSecId,
          dto.roll_no !== undefined,
          dto.roll_no?.trim() || null,
          dto.status || null,
          Number(idRaw),
        ]
      );
    });

    return this.getEnrollment(idRaw, user);
  }

  async deleteEnrollment(idRaw: string, user: any) {
    await this.getEnrollment(idRaw, user);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM student_enrollment WHERE id = $1`, [Number(idRaw)]);
      return { deleted: true, id: idRaw };
    });
  }

  // =========================================================================
  // 6. COMMUNICATION HISTORY & ADMIN BULK PRINT (message + document_template)
  // =========================================================================

  async listCommunications(
    filters: {
      search?: string;
      channel?: string;
      status?: string;
      recipient_kind?: string;
      department_id?: string;
      section_id?: string;
      student_id?: string;
      from_date?: string;
      to_date?: string;
      sortBy?: string;
      sortDir?: string;
      page?: number;
      limit?: number;
    },
    user: any
  ) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 250) : 25;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      sent_at: 'm.sent_at',
      to_address: 'm.to_address',
      status: 'm.status',
      channel: 'm.channel',
      id: 'm.id',
    };
    const sortCol = allowedSort[filters.sortBy || 'id'] || 'm.id';
    const sortDir = filters.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.coreService.resolveCallerScopeInTx(query, user);
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      const clauses: string[] = [`(stud_link.student_id IS NOT NULL)`];

      if (scope.mode !== 'all') {
        clauses.push(this.coreService.buildStudentScopeSqlClause(scope, 'stud_link.student_id', add));
      }

      if (filters.search && filters.search.trim()) {
        const p = add(`%${filters.search.trim()}%`);
        clauses.push(
          `(m.to_address ILIKE ${p} OR m.body ILIKE ${p} OR COALESCE(rp.first_name, '') ILIKE ${p} OR COALESCE(stud_link.student_name, '') ILIKE ${p} OR COALESCE(stud_link.admission_no, '') ILIKE ${p})`
        );
      }
      if (filters.channel && filters.channel !== 'all') {
        const p = add(filters.channel.trim());
        clauses.push(`m.channel = ${p}`);
      }
      if (filters.status && filters.status !== 'all') {
        const p = add(filters.status.trim());
        clauses.push(`m.status = ${p}`);
      }
      if (filters.recipient_kind && filters.recipient_kind !== 'all') {
        const p = add(filters.recipient_kind.trim());
        clauses.push(`stud_link.recipient_kind = ${p}`);
      }
      if (filters.student_id && filters.student_id !== 'all') {
        const p = add(Number(filters.student_id));
        clauses.push(`stud_link.student_id = ${p}`);
      }
      if (filters.section_id && filters.section_id !== 'all') {
        const p = add(Number(filters.section_id));
        clauses.push(
          `EXISTS (SELECT 1 FROM student_enrollment se_c WHERE se_c.student_id = stud_link.student_id AND se_c.section_id = ${p})`
        );
      }
      if (filters.department_id && filters.department_id !== 'all') {
        const p = add(Number(filters.department_id));
        clauses.push(
          `EXISTS (
            SELECT 1 FROM student_enrollment se_c
            JOIN section sec_c ON sec_c.id = se_c.section_id
            JOIN batch b_c ON b_c.id = sec_c.batch_id
            JOIN program pr_c ON pr_c.id = b_c.program_id
            WHERE se_c.student_id = stud_link.student_id AND pr_c.department_id = ${p}
          )`
        );
      }
      if (filters.from_date) {
        const p = add(filters.from_date);
        clauses.push(`(m.sent_at AT TIME ZONE 'Asia/Kolkata')::date >= ${p}::date`);
      }
      if (filters.to_date) {
        const p = add(filters.to_date);
        clauses.push(`(m.sent_at AT TIME ZONE 'Asia/Kolkata')::date <= ${p}::date`);
      }

      const baseFrom = `
        FROM message m
        LEFT JOIN person rp ON rp.id = m.to_person_id
        LEFT JOIN LATERAL (
          SELECT s.id AS student_id, s.admission_no,
                 TRIM(sp.first_name || ' ' || COALESCE(sp.last_name, '')) AS student_name,
                 'student'::text AS recipient_kind
          FROM student s
          JOIN person sp ON sp.id = s.person_id
          WHERE s.person_id = m.to_person_id
          UNION ALL
          SELECT s.id AS student_id, s.admission_no,
                 TRIM(sp.first_name || ' ' || COALESCE(sp.last_name, '')) AS student_name,
                 'parent'::text AS recipient_kind
          FROM guardian g
          JOIN student s ON s.id = g.student_id
          JOIN person sp ON sp.id = s.person_id
          WHERE g.person_id = m.to_person_id
          LIMIT 1
        ) stud_link ON true
      `;

      const whereSql = clauses.join(' AND ');
      const countRes = await query(`SELECT COUNT(*)::int AS total ${baseFrom} WHERE ${whereSql}`, params);
      const total = countRes.rows[0]?.total || 0;

      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;
      const rowsRes = await query(
        `SELECT m.id, m.template_id, m.channel, m.to_person_id, m.to_address, m.body, m.status,
                m.provider_ref, m.sent_at, m.delivered_at, m.error,
                TRIM(COALESCE(rp.first_name, '') || ' ' || COALESCE(rp.last_name, '')) AS recipient_name,
                stud_link.student_id, stud_link.admission_no, stud_link.student_name, stud_link.recipient_kind
         ${baseFrom}
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, m.id DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => {
          const firstLine = String(r.body || '').split('\n')[0] || '';
          const subject = firstLine.startsWith('Subject:')
            ? firstLine.replace(/^Subject:\s*/i, '').trim()
            : firstLine.slice(0, 80);
          return {
            ...r,
            subject,
            sent_at_ist: this.coreService.formatIstDate(r.sent_at),
            delivered_at_ist: this.coreService.formatIstDate(r.delivered_at),
          };
        }),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async exportCommunications(filters: Record<string, any>, user: any) {
    const listing = await this.listCommunications({ ...filters, page: 1, limit: 250 }, user);
    const lines = ['id,sent_at_ist,channel,recipient_kind,recipient_name,to_address,admission_no,student_name,status,subject'];
    for (const r of listing.data) {
      lines.push(
        [
          r.id,
          r.sent_at_ist || '',
          r.channel,
          r.recipient_kind,
          r.recipient_name,
          r.to_address,
          r.admission_no,
          r.student_name,
          r.status,
          r.subject,
        ]
          .map((v) => this.coreService.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordExportJobInTx(
        query,
        'communication_history_export',
        'csv',
        filters,
        Buffer.from(csv, 'utf8'),
        user?.userId
      )
    );
    return { jobId, rowCount: listing.data.length, csv };
  }

  async bulkPrintCommunications(dto: BulkPrintCommunicationsDto, user: any) {
    const template = await this.resolveOrEnsureTemplate(dto.template_id, 'other', 'Communication History Bulk Print Register');
    const listing = await this.listCommunications({ ...(dto.filters || {}), page: 1, limit: 250 }, user);

    const selectedIdsSet =
      Array.isArray(dto.message_ids) && dto.message_ids.length > 0
        ? new Set(dto.message_ids.map(String))
        : null;
    const rows = selectedIdsSet
      ? listing.data.filter((m: any) => selectedIdsSet.has(String(m.id)))
      : listing.data;

    if (rows.length === 0) {
      throw new HttpException(
        {
          title: 'No Communications Selected',
          code: 'NO_COMMUNICATIONS_TO_PRINT',
          message: 'No matching email/communication history records found to bulk print',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const instInfo = await this.getInstitutionHeaderInfo();
    const generatedAt = this.coreService.formatIstDate(new Date()) || '';

    const tableHtml = `<table border="1" cellspacing="0" cellpadding="6" width="100%" style="border-collapse:collapse;font-size:12px;">
      <thead>
        <tr style="background:#23362F;color:#FFFFFF;">
          <th>Date (IST)</th>
          <th>Channel</th>
          <th>Recipient</th>
          <th>Email / Address</th>
          <th>Student</th>
          <th>Subject & Message</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        ${rows
          .map(
            (m: any) => `<tr>
              <td>${m.sent_at_ist || '—'}</td>
              <td>${String(m.channel || '').toUpperCase()}</td>
              <td>${m.recipient_name || '—'} (${m.recipient_kind || ''})</td>
              <td>${m.to_address || ''}</td>
              <td>${m.student_name || ''} (${m.admission_no || ''})</td>
              <td><strong>${m.subject || ''}</strong><div style="font-size:11px;color:#5D676E;margin-top:2px;">${String(
                m.body || ''
              )
                .replace(/</g, '&lt;')
                .slice(0, 220)}</div></td>
              <td>${m.status || ''}</td>
            </tr>`
          )
          .join('')}
      </tbody>
    </table>`;

    const replaceVars = (html: string) =>
      (html || '')
        .replace(/\{\{institute_name\}\}/g, instInfo.name || '')
        .replace(/\{\{institute_code\}\}/g, instInfo.code || '')
        .replace(/\{\{report_title\}\}/g, `Email Communication History Register (${rows.length} record(s))`)
        .replace(/\{\{generated_at\}\}/g, generatedAt)
        .replace(/\{\{record_count\}\}/g, String(rows.length))
        .replace(/\{\{table_html\}\}/g, tableHtml)
        .replace(/\{\{content_html\}\}/g, tableHtml);

    const renderedHtml = [
      replaceVars(template.layout?.header_html || ''),
      replaceVars(template.body_html || '<div><h2>{{report_title}}</h2>{{table_html}}</div>'),
      replaceVars(template.layout?.footer_html || ''),
    ].join('\n');

    const pdfBuffer = this.coreService.buildValidPdfBuffer(renderedHtml, template.orientation || 'landscape');
    const { jobId, fileId } = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordExportJobInTx(
        query,
        'communication_history_bulk_print',
        'pdf',
        { message_ids: dto.message_ids || [], filters: dto.filters || {}, templateId: template.id },
        pdfBuffer,
        user?.userId
      )
    );

    return {
      jobId,
      fileId,
      status: 'done',
      format: 'pdf',
      templateId: String(template.id),
      templateName: template.name,
      printedCount: rows.length,
      renderedHtml,
      pdfBase64: pdfBuffer.toString('base64'),
      byteLength: pdfBuffer.byteLength,
    };
  }

  // =========================================================================
  // 7. CUSTOMIZE COLUMNS — GLOBAL & PROGRAM-WISE (user_screen_preference)
  // =========================================================================

  async getColumnPreferences(programId: string | undefined, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const cfRes = await query(
        `SELECT key, label FROM custom_field_def WHERE entity = 'student' AND is_active = true ORDER BY sort_order ASC`
      );
      const availableColumns = [
        { key: 'photo', label: 'Photo' },
        { key: 'admission_no', label: 'Admission No' },
        { key: 'roll_no', label: 'Roll No' },
        { key: 'full_name', label: 'Student Name' },
        { key: 'erp_id', label: 'ERP ID' },
        { key: 'prn', label: 'PRN / University No' },
        { key: 'abc_id', label: 'ABC ID' },
        { key: 'department_name', label: 'Department' },
        { key: 'program_name', label: 'Program' },
        { key: 'section_name', label: 'Section' },
        { key: 'subgroups', label: 'Practical Subgroup' },
        { key: 'category', label: 'Category' },
        { key: 'gender', label: 'Gender' },
        { key: 'email', label: 'Email' },
        { key: 'phone', label: 'Mobile' },
        { key: 'guardian_name', label: 'Parent / Guardian' },
        { key: 'fee_balance', label: 'Fee Pending (INR)' },
        { key: 'latest_cgpa', label: 'Latest CGPA' },
        { key: 'login_status', label: 'Login Status' },
        { key: 'status', label: 'Academic Status' },
        ...cfRes.rows.map((cf: any) => ({
          key: `custom:${cf.key}`,
          label: `${cf.label} (Custom)`,
        })),
      ];

      if (!user?.userId) {
        return {
          screen: 'student_details.all_students',
          program_id: programId || null,
          columns: DEFAULT_STUDENT_COLUMNS,
          availableColumns,
        };
      }

      const targetScreen =
        programId && programId !== 'all'
          ? `student_details.program:${programId}`
          : 'student_details.all_students';

      const prefRes = await query(
        `SELECT screen, columns, filters, page_size
         FROM user_screen_preference
         WHERE user_id = $1 AND screen IN ($2, 'student_details.all_students')
         ORDER BY CASE WHEN screen = $2 THEN 0 ELSE 1 END
         LIMIT 1`,
        [Number(user.userId), targetScreen]
      );

      const saved = prefRes.rows[0];
      return {
        screen: targetScreen,
        matchedScreen: saved?.screen || null,
        program_id: programId && programId !== 'all' ? programId : null,
        columns: Array.isArray(saved?.columns) && saved.columns.length > 0 ? saved.columns : DEFAULT_STUDENT_COLUMNS,
        filters: saved?.filters || {},
        page_size: saved?.page_size || 25,
        availableColumns,
      };
    });
  }

  async saveColumnPreferences(dto: UpsertColumnPreferenceDto, user: any) {
    if (!user?.userId) {
      throw new HttpException(
        { title: 'Unauthorized', code: 'UNAUTHORIZED', message: 'User session required' },
        HttpStatus.UNAUTHORIZED
      );
    }
    const targetScreen =
      dto.program_id && dto.program_id !== 'all'
        ? `student_details.program:${dto.program_id}`
        : 'student_details.all_students';

    await this.tenantDb.execute(async ({ query }) => {
      await query(
        `INSERT INTO user_screen_preference (user_id, screen, columns, filters, page_size)
         VALUES ($1, $2, $3::jsonb, $4::jsonb, $5)
         ON CONFLICT (user_id, screen) DO UPDATE
         SET columns = EXCLUDED.columns,
             filters = COALESCE(EXCLUDED.filters, user_screen_preference.filters),
             page_size = COALESCE(EXCLUDED.page_size, user_screen_preference.page_size)`,
        [
          Number(user.userId),
          targetScreen,
          JSON.stringify(dto.columns || DEFAULT_STUDENT_COLUMNS),
          dto.filters ? JSON.stringify(dto.filters) : null,
          dto.page_size || 25,
        ]
      );
    });

    return this.getColumnPreferences(dto.program_id, user);
  }

  // =========================================================================
  // 8. SETTINGS: DOCUMENT TEMPLATES, REPORT PARAMETERS & CUSTOM FIELDS
  // =========================================================================

  private async getInstitutionHeaderInfo() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT i.name, i.code, ip.institute_code, ip.website, ip.phone
         FROM institution i
         LEFT JOIN institution_profile ip ON ip.institution_id = i.id
         LIMIT 1`
      );
      const row = res.rows[0];
      return {
        name: row?.name || 'Campus ERP Institution',
        code: row?.institute_code || row?.code || 'INST',
        website: row?.website || '',
        phone: row?.phone || '',
      };
    });
  }

  async listTemplates(kind?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const kindParam = kind && kind !== 'all' ? kind : null;
      const res = await query(
        `SELECT id, module_code, kind, name, page_size, orientation, layout, body_html,
                parameters, is_default, is_active, created_by, created_at
         FROM document_template
         WHERE module_code = 'student_details'
           AND ($1::text IS NULL OR kind = $1)
         ORDER BY is_default DESC, id ASC`,
        [kindParam]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          report_parameters: {
            ...DEFAULT_REPORT_PARAMETERS,
            ...(r.layout?.report_parameters || {}),
          },
          created_at_ist: this.coreService.formatIstDate(r.created_at),
        })),
        defaultReportParameters: DEFAULT_REPORT_PARAMETERS,
      };
    });
  }

  async getTemplate(idRaw: string): Promise<Record<string, any>> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, module_code, kind, name, page_size, orientation, layout, body_html,
                parameters, is_default, is_active, created_by, created_at
         FROM document_template
         WHERE id = $1 AND module_code = 'student_details'`,
        [Number(idRaw)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: `Template '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const r = res.rows[0];
      return {
        ...r,
        report_parameters: {
          ...DEFAULT_REPORT_PARAMETERS,
          ...(r.layout?.report_parameters || {}),
        },
        created_at_ist: this.coreService.formatIstDate(r.created_at),
      };
    });
  }

  async createTemplate(dto: CreateStudentTemplateDto, actorUserId?: string) {
    const kind = dto.kind || 'student_report';
    const reportParams = {
      ...DEFAULT_REPORT_PARAMETERS,
      ...(dto.report_parameters || {}),
    };
    const layout = {
      header_html:
        dto.header_html ??
        '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Student Details Office</p></header>',
      footer_html:
        dto.footer_html ??
        '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Generated by Campus ERP on {{generated_at}}</footer>',
      report_parameters: reportParams,
    };

    const defaultParams = [
      'institute_name',
      'institute_code',
      'report_title',
      'generated_at',
      'student_name',
      'admission_no',
      'roll_no',
      'program_name',
      'section_name',
      'content_html',
    ];

    const createdId = await this.tenantDb.execute(async ({ query }) => {
      if (dto.is_default) {
        await query(
          `UPDATE document_template SET is_default = false WHERE module_code = 'student_details' AND kind = $1`,
          [kind]
        );
      }

      const res = await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
         )
         VALUES (
           'student_details', $1, $2, $3, $4, $5::jsonb, $6, $7::text[], $8, $9, $10
         )
         RETURNING id`,
        [
          kind,
          dto.name.trim(),
          dto.page_size || 'A4',
          dto.orientation || 'portrait',
          JSON.stringify(layout),
          dto.body_html || '<div class="student-report"><h2>{{report_title}}</h2>{{content_html}}</div>',
          dto.parameters && dto.parameters.length > 0 ? dto.parameters : defaultParams,
          Boolean(dto.is_default),
          dto.is_active !== false,
          actorUserId ? Number(actorUserId) : null,
        ]
      );
      return String(res.rows[0].id);
    });

    return this.getTemplate(createdId);
  }

  async updateTemplate(idRaw: string, dto: UpdateStudentTemplateDto) {
    const existing = await this.getTemplate(idRaw);
    const nextKind = dto.kind || existing.kind;
    const curLayout = existing.layout || {};
    const nextLayout = {
      ...curLayout,
      header_html: dto.header_html !== undefined ? dto.header_html : curLayout.header_html || '',
      footer_html: dto.footer_html !== undefined ? dto.footer_html : curLayout.footer_html || '',
      report_parameters: {
        ...DEFAULT_REPORT_PARAMETERS,
        ...(curLayout.report_parameters || {}),
        ...(dto.report_parameters || {}),
      },
    };

    await this.tenantDb.execute(async ({ query }) => {
      if (dto.is_default) {
        await query(
          `UPDATE document_template SET is_default = false WHERE module_code = 'student_details' AND kind = $1 AND id <> $2`,
          [nextKind, Number(idRaw)]
        );
      }

      await query(
        `UPDATE document_template
         SET name = COALESCE($1, name),
             kind = COALESCE($2, kind),
             page_size = COALESCE($3, page_size),
             orientation = COALESCE($4, orientation),
             body_html = COALESCE($5, body_html),
             layout = $6::jsonb,
             parameters = COALESCE($7::text[], parameters),
             is_default = COALESCE($8, is_default),
             is_active = COALESCE($9, is_active)
         WHERE id = $10 AND module_code = 'student_details'`,
        [
          dto.name?.trim() || null,
          dto.kind || null,
          dto.page_size || null,
          dto.orientation || null,
          dto.body_html || null,
          JSON.stringify(nextLayout),
          dto.parameters || null,
          dto.is_default !== undefined ? dto.is_default : null,
          dto.is_active !== undefined ? dto.is_active : null,
          Number(idRaw),
        ]
      );
    });

    return this.getTemplate(idRaw);
  }

  async deleteTemplate(idRaw: string) {
    await this.getTemplate(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM document_template WHERE id = $1 AND module_code = 'student_details'`, [Number(idRaw)]);
      return { deleted: true, id: idRaw };
    });
  }

  private async resolveOrEnsureTemplate(
    templateIdRaw: string | undefined,
    preferredKind: string,
    fallbackName: string
  ) {
    if (templateIdRaw) {
      return this.getTemplate(templateIdRaw);
    }
    const existingList = await this.listTemplates(preferredKind);
    const active = existingList.data.filter((t: any) => t.is_active !== false);
    if (active.length > 0) {
      return active[0];
    }
    return this.createTemplate({
      name: fallbackName,
      kind: preferredKind,
      page_size: 'A4',
      orientation: preferredKind === 'other' ? 'landscape' : 'portrait',
      is_default: true,
    });
  }

  // =========================================================================
  // 9. GENERATE PROFILE REPORT & GENERATE PROGRESS REPORT (WORKER PDF)
  // =========================================================================

  async generateProfileReport(dto: GenerateStudentReportDto, user: any) {
    const scope = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.resolveCallerScopeInTx(query, user)
    );
    if (!scope.isAdmin && !scope.policy.allowDocumentDownload) {
      throw new HttpException(
        {
          title: 'Report Download Disabled',
          code: 'DOCUMENT_DOWNLOAD_DISABLED',
          message: 'Student report downloads are currently disabled by institution policy',
        },
        HttpStatus.FORBIDDEN
      );
    }

    const template = await this.resolveOrEnsureTemplate(
      dto.template_id,
      'student_report',
      'Student Profile Details Report'
    );
    const activeParams: Record<string, boolean> = {
      ...DEFAULT_REPORT_PARAMETERS,
      ...(template.report_parameters || {}),
      ...(dto.report_parameters || {}),
    };

    const instInfo = await this.getInstitutionHeaderInfo();
    const generatedAt = this.coreService.formatIstDate(new Date()) || '';

    let targetStudentIds: string[] = [];
    if (dto.student_id) {
      targetStudentIds = [dto.student_id];
    } else if (Array.isArray(dto.student_ids) && dto.student_ids.length > 0) {
      targetStudentIds = dto.student_ids;
    } else {
      const listing = await this.coreService.listStudents({ ...(dto.filters || {}), page: 1, limit: 25 }, user);
      targetStudentIds = listing.data.map((s: any) => String(s.id));
    }

    if (targetStudentIds.length === 0) {
      throw new HttpException(
        {
          title: 'No Students Found',
          code: 'NO_STUDENTS_FOR_REPORT',
          message: 'No accessible students matched the selected report filters',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const profiles = [];
    for (const sid of targetStudentIds) {
      profiles.push(await this.coreService.getStudentProfile(sid, user));
    }

    const sectionsHtml = profiles
      .map((st: any) => {
        const blocks: string[] = [];
        blocks.push(
          `<div style="border:1px solid #D5DBD7;border-radius:8px;padding:14px;margin-bottom:16px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div>
                <h3 style="margin:0;color:#23362F;">${st.full_name} (${st.admission_no})</h3>
                <p style="margin:4px 0;font-size:12px;color:#5D676E;">
                  Roll No: ${st.roll_no || st.enrollments?.[0]?.roll_no || '—'} |
                  ERP ID: ${st.erp_id || '—'} | PRN: ${st.prn || '—'} | ABC ID: ${st.abc_id || '—'}
                </p>
                <p style="margin:2px 0;font-size:12px;">
                  Program: ${st.enrollments?.[0]?.program_name || '—'} |
                  Section: ${st.enrollments?.[0]?.section_name || '—'} |
                  Category: ${st.category || 'general'} | Status: ${st.status}
                </p>
              </div>
              ${
                activeParams.include_photo
                  ? `<div style="font-size:11px;border:1px solid #D5DBD7;padding:8px;text-align:center;">[Photo: ${st.photo?.file_name}]</div>`
                  : ''
              }
            </div>`
        );

        if (activeParams.include_subgroup_batches && st.subgroups?.length > 0) {
          blocks.push(
            `<p style="font-size:12px;"><strong>Practical / Tutorial Subgroups:</strong> ${st.subgroups
              .map((sg: any) => `${sg.name} (${sg.kind})`)
              .join(', ')}</p>`
          );
        }

        if (activeParams.include_guardian_details && st.guardians?.length > 0) {
          blocks.push(
            `<div style="font-size:12px;margin-top:8px;"><strong>Guardians:</strong> ${st.guardians
              .map(
                (g: any) =>
                  `${g.full_name} (${g.relation}) — ${g.phone || ''} ${
                    g.annual_income ? `| Annual Income: INR ${g.annual_income}` : ''
                  }`
              )
              .join('; ')}</div>`
          );
        }

        if (activeParams.include_fee_summary && st.fee_summary?.visible) {
          blocks.push(
            `<div style="font-size:12px;margin-top:8px;"><strong>Fee Summary (INR):</strong> Invoiced: ₹${st.fee_summary.total_invoiced} | Paid: ₹${st.fee_summary.total_paid} | Balance: ₹${st.fee_summary.pending_balance} (${st.fee_summary.fee_status})</div>`
          );
        }

        if (activeParams.include_assessment_results && st.assessment_results?.term_results?.length > 0) {
          blocks.push(
            `<div style="font-size:12px;margin-top:8px;"><strong>Assessment Summary:</strong> ${st.assessment_results.term_results
              .map((tr: any) => `${tr.term_name}: SGPA ${tr.sgpa}, CGPA ${tr.cgpa}`)
              .join(' | ')}</div>`
          );
        }

        if (activeParams.include_custom_fields && st.custom_fields && Object.keys(st.custom_fields).length > 0) {
          const cfPairs = Object.entries(st.custom_fields)
            .map(([k, v]) => `${k}: ${v}`)
            .join(' | ');
          blocks.push(`<div style="font-size:12px;margin-top:8px;"><strong>Custom Fields:</strong> ${cfPairs}</div>`);
        }

        if (activeParams.include_diary_remarks && st.diary_entries?.length > 0) {
          blocks.push(
            `<div style="font-size:12px;margin-top:8px;"><strong>Recent Diary Remarks:</strong> ${st.diary_entries
              .slice(0, 3)
              .map((d: any) => `[${d.entry_date_ist} - ${d.kind}] ${d.body}`)
              .join(' | ')}</div>`
          );
        }

        if (activeParams.include_communication_log && st.communications?.length > 0) {
          blocks.push(
            `<div style="font-size:12px;margin-top:8px;"><strong>Communications Sent:</strong> ${st.communications.length} record(s)</div>`
          );
        }

        blocks.push(`</div>`);
        return blocks.join('\n');
      })
      .join('\n');

    const primary = profiles[0];
    const reportTitle =
      profiles.length === 1
        ? `Student Profile Details Report — ${primary.full_name}`
        : `Department Student Profile Details Report (${profiles.length} Students)`;

    const replaceVars = (html: string) => {
      let out = (html || '')
        .replace(/\{\{institute_name\}\}/g, instInfo.name)
        .replace(/\{\{institute_code\}\}/g, instInfo.code)
        .replace(/\{\{report_title\}\}/g, reportTitle)
        .replace(/\{\{generated_at\}\}/g, generatedAt)
        .replace(/\{\{student_name\}\}/g, primary.full_name || '')
        .replace(/\{\{admission_no\}\}/g, primary.admission_no || '')
        .replace(/\{\{roll_no\}\}/g, primary.roll_no || primary.enrollments?.[0]?.roll_no || '')
        .replace(/\{\{program_name\}\}/g, primary.enrollments?.[0]?.program_name || '')
        .replace(/\{\{section_name\}\}/g, primary.enrollments?.[0]?.section_name || '')
        .replace(/\{\{content_html\}\}/g, sectionsHtml);

      if (primary.custom_fields) {
        for (const [k, v] of Object.entries(primary.custom_fields)) {
          out = out.replace(new RegExp(`\\{\\{custom_field:${k}\\}\\}`, 'g'), String(v ?? ''));
        }
      }
      return out;
    };

    const renderedHtml = [
      replaceVars(template.layout?.header_html || ''),
      replaceVars(template.body_html || '<div><h2>{{report_title}}</h2>{{content_html}}</div>'),
      replaceVars(template.layout?.footer_html || ''),
    ].join('\n');

    const pdfBuffer = this.coreService.buildValidPdfBuffer(renderedHtml, template.orientation || 'portrait');
    const { jobId, fileId } = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordExportJobInTx(
        query,
        'student_profile_report',
        'pdf',
        { studentIds: targetStudentIds, templateId: template.id, reportParameters: activeParams },
        pdfBuffer,
        user?.userId
      )
    );

    return {
      jobId,
      fileId,
      status: 'done',
      format: 'pdf',
      templateId: String(template.id),
      templateName: template.name,
      reportParametersUsed: activeParams,
      studentCount: profiles.length,
      renderedHtml,
      pdfBase64: pdfBuffer.toString('base64'),
      byteLength: pdfBuffer.byteLength,
    };
  }

  async generateProgressReport(dto: GenerateProgressReportDto, user: any) {
    const profile = await this.coreService.getStudentProfile(dto.student_id, user);
    const template = await this.resolveOrEnsureTemplate(
      dto.template_id,
      'result_report',
      'Student Academic Progress Report'
    );
    const instInfo = await this.getInstitutionHeaderInfo();
    const generatedAt = this.coreService.formatIstDate(new Date()) || '';

    const termRows = profile.assessment_results?.term_results || [];
    const courseRows = profile.assessment_results?.course_results || [];

    const progressHtml = `
      <div class="progress-summary">
        <p><strong>Student:</strong> ${profile.full_name} (${profile.admission_no}) | <strong>Roll No:</strong> ${
      profile.roll_no || profile.enrollments?.[0]?.roll_no || '—'
    }</p>
        <p><strong>Program:</strong> ${profile.enrollments?.[0]?.program_name || '—'} | <strong>Section:</strong> ${
      profile.enrollments?.[0]?.section_name || '—'
    }</p>
        <h4>Semester / Term GPA Summary</h4>
        <table border="1" cellspacing="0" cellpadding="6" width="100%" style="border-collapse:collapse;font-size:12px;">
          <thead><tr><th>Term</th><th>SGPA</th><th>CGPA</th><th>Credits Earned</th></tr></thead>
          <tbody>
            ${
              termRows.length > 0
                ? termRows
                    .map(
                      (tr: any) =>
                        `<tr><td>${tr.term_name}</td><td>${tr.sgpa || '—'}</td><td>${tr.cgpa || '—'}</td><td>${
                          tr.credits_earned || '—'
                        }</td></tr>`
                    )
                    .join('')
                : '<tr><td colspan="4">No published term results yet</td></tr>'
            }
          </tbody>
        </table>
        <h4 style="margin-top:14px;">Course-wise Assessment Marks & Grades</h4>
        <table border="1" cellspacing="0" cellpadding="6" width="100%" style="border-collapse:collapse;font-size:12px;">
          <thead><tr><th>Course Code</th><th>Course Title</th><th>Internal</th><th>External</th><th>Total</th><th>Grade</th><th>Result</th></tr></thead>
          <tbody>
            ${
              courseRows.length > 0
                ? courseRows
                    .map(
                      (cr: any) =>
                        `<tr><td>${cr.course_code}</td><td>${cr.course_title}</td><td>${cr.internal_marks || '—'}</td><td>${
                          cr.external_marks || '—'
                        }</td><td>${cr.total_marks || '—'}</td><td>${cr.grade || '—'}</td><td>${String(
                          cr.result || ''
                        ).toUpperCase()}</td></tr>`
                    )
                    .join('')
                : '<tr><td colspan="7">No course results recorded yet</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `;

    const replaceVars = (html: string) =>
      (html || '')
        .replace(/\{\{institute_name\}\}/g, instInfo.name)
        .replace(/\{\{institute_code\}\}/g, instInfo.code)
        .replace(/\{\{report_title\}\}/g, `Academic Progress Report — ${profile.full_name}`)
        .replace(/\{\{generated_at\}\}/g, generatedAt)
        .replace(/\{\{student_name\}\}/g, profile.full_name || '')
        .replace(/\{\{admission_no\}\}/g, profile.admission_no || '')
        .replace(/\{\{content_html\}\}/g, progressHtml);

    const renderedHtml = [
      replaceVars(template.layout?.header_html || ''),
      replaceVars(template.body_html || '<div><h2>{{report_title}}</h2>{{content_html}}</div>'),
      replaceVars(template.layout?.footer_html || ''),
    ].join('\n');

    const pdfBuffer = this.coreService.buildValidPdfBuffer(renderedHtml, template.orientation || 'portrait');
    const { jobId, fileId } = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordExportJobInTx(
        query,
        'student_progress_report',
        'pdf',
        { studentId: dto.student_id, templateId: template.id, termId: dto.term_id || null },
        pdfBuffer,
        user?.userId
      )
    );

    return {
      jobId,
      fileId,
      status: 'done',
      format: 'pdf',
      templateId: String(template.id),
      templateName: template.name,
      studentId: String(profile.id),
      studentName: profile.full_name,
      renderedHtml,
      pdfBase64: pdfBuffer.toString('base64'),
      byteLength: pdfBuffer.byteLength,
    };
  }

  // =========================================================================
  // 10. SETTINGS: CUSTOM FIELD DEFINITIONS (custom_field_def where entity='student')
  // =========================================================================

  async listCustomFields() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, entity, section, key, label, field_type, options, is_required, max_length, sort_order, is_active
         FROM custom_field_def
         WHERE entity = 'student'
         ORDER BY sort_order ASC, id ASC`
      );
      return { data: res.rows };
    });
  }

  async createCustomField(dto: CreateStudentCustomFieldDto) {
    const cleanKey = dto.key.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    return this.tenantDb.execute(async ({ query }) => {
      const dup = await query(
        `SELECT id FROM custom_field_def WHERE entity = 'student' AND key = $1 LIMIT 1`,
        [cleanKey]
      );
      if (dup.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Duplicate Custom Field Key',
            code: 'CUSTOM_FIELD_KEY_EXISTS',
            message: `Custom field key '${cleanKey}' already exists for students`,
          },
          HttpStatus.CONFLICT
        );
      }

      const res = await query(
        `INSERT INTO custom_field_def (
           entity, section, key, label, field_type, options, is_required, max_length, sort_order, is_active
         )
         VALUES ('student', $1, $2, $3, $4, $5::jsonb, $6, $7, $8, true)
         RETURNING *`,
        [
          dto.section?.trim() || 'Academic',
          cleanKey,
          dto.label.trim(),
          dto.field_type,
          dto.options ? JSON.stringify(dto.options) : null,
          Boolean(dto.is_required),
          dto.max_length || null,
          dto.sort_order || 0,
        ]
      );
      return res.rows[0];
    });
  }

  async updateCustomField(idRaw: string, dto: UpdateStudentCustomFieldDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const check = await query(`SELECT id FROM custom_field_def WHERE id = $1 AND entity = 'student'`, [
        Number(idRaw),
      ]);
      if (check.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Custom Field Not Found',
            code: 'CUSTOM_FIELD_NOT_FOUND',
            message: `Custom field '${idRaw}' not found`,
          },
          HttpStatus.NOT_FOUND
        );
      }

      const res = await query(
        `UPDATE custom_field_def
         SET section = COALESCE($1, section),
             label = COALESCE($2, label),
             field_type = COALESCE($3, field_type),
             options = CASE WHEN $4::boolean THEN $5::jsonb ELSE options END,
             is_required = COALESCE($6, is_required),
             max_length = COALESCE($7, max_length),
             sort_order = COALESCE($8, sort_order),
             is_active = COALESCE($9, is_active)
         WHERE id = $10 AND entity = 'student'
         RETURNING *`,
        [
          dto.section?.trim() || null,
          dto.label?.trim() || null,
          dto.field_type || null,
          dto.options !== undefined,
          dto.options ? JSON.stringify(dto.options) : null,
          dto.is_required !== undefined ? dto.is_required : null,
          dto.max_length !== undefined ? dto.max_length : null,
          dto.sort_order !== undefined ? dto.sort_order : null,
          dto.is_active !== undefined ? dto.is_active : null,
          Number(idRaw),
        ]
      );
      return res.rows[0];
    });
  }

  async deleteCustomField(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `DELETE FROM custom_field_def WHERE id = $1 AND entity = 'student' RETURNING id`,
        [Number(idRaw)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Custom Field Not Found',
            code: 'CUSTOM_FIELD_NOT_FOUND',
            message: `Custom field '${idRaw}' not found`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: idRaw };
    });
  }

  // =========================================================================
  // 11. STUDENT DETAILS ACCESS CONTROL (access_grant + policy)
  // =========================================================================

  async getAccessControl() {
    return this.tenantDb.execute(async ({ query }) => {
      const policy = await this.coreService.getPolicyInTx(query);
      const grantsRes = await query(
        `SELECT ag.id, ag.module_code, ag.screen, ag.user_id, ag.role_id, ag.scope,
                ag.can_view, ag.can_add, ag.can_edit, ag.can_delete, ag.granted_at,
                u.username,
                CASE WHEN p.id IS NOT NULL THEN TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ELSE NULL END AS user_name,
                r.code AS role_code, r.name AS role_name
         FROM access_grant ag
         LEFT JOIN app_user u ON u.id = ag.user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN role r ON r.id = ag.role_id
         WHERE ag.module_code = 'student_details'
         ORDER BY ag.id DESC`
      );

      const staffUsersRes = await query(
        `SELECT u.id AS user_id, u.username,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                e.employee_code, e.designation
         FROM app_user u
         JOIN person p ON p.id = u.person_id
         JOIN employee e ON e.person_id = p.id
         ORDER BY p.first_name ASC`
      );

      const rolesRes = await query(`SELECT id, code, name FROM role ORDER BY name ASC`);

      return {
        policy,
        grants: grantsRes.rows.map((g: any) => ({
          ...g,
          granted_at_ist: this.coreService.formatIstDate(g.granted_at),
        })),
        staffUsers: staffUsersRes.rows,
        roles: rolesRes.rows,
      };
    });
  }

  async updateAccessPolicy(dto: UpdateStudentDetailsPolicyDto, actorUserId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const current = await this.coreService.getPolicyInTx(query);
      const updated = {
        ...current,
        ...(dto.allowProfileEdit !== undefined ? { allowProfileEdit: dto.allowProfileEdit } : {}),
        ...(dto.allowDocumentDownload !== undefined ? { allowDocumentDownload: dto.allowDocumentDownload } : {}),
        ...(dto.lockDefaultersLogin !== undefined ? { lockDefaultersLogin: dto.lockDefaultersLogin } : {}),
        ...(dto.allowParentAccess !== undefined ? { allowParentAccess: dto.allowParentAccess } : {}),
        ...(dto.maskSensitiveFields !== undefined ? { maskSensitiveFields: dto.maskSensitiveFields } : {}),
        ...(dto.showFeeInformationToFaculty !== undefined
          ? { showFeeInformationToFaculty: dto.showFeeInformationToFaculty }
          : {}),
      };

      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('student_details', 'access_policy', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(updated), actorUserId ? Number(actorUserId) : null]
      );

      return { policy: updated };
    });
  }

  async createAccessGrant(dto: CreateStudentDetailsAccessGrantDto, actorUserId?: string) {
    if (!dto.user_id && !dto.role_id) {
      throw new HttpException(
        {
          title: 'Principal Required',
          code: 'GRANT_PRINCIPAL_REQUIRED',
          message: 'Provide user_id or role_id for the Student Details access grant',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      if (dto.user_id) {
        const uCheck = await query(`SELECT id FROM app_user WHERE id = $1`, [Number(dto.user_id)]);
        if (uCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'User Not Found', code: 'USER_NOT_FOUND', message: 'Target user not found in this college' },
            HttpStatus.NOT_FOUND
          );
        }
      }
      if (dto.role_id) {
        const rCheck = await query(`SELECT id FROM role WHERE id = $1`, [Number(dto.role_id)]);
        if (rCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Role Not Found', code: 'ROLE_NOT_FOUND', message: 'Target role not found in this college' },
            HttpStatus.NOT_FOUND
          );
        }
      }

      const ins = await query(
        `INSERT INTO access_grant (
           module_code, screen, user_id, role_id, scope, can_view, can_add, can_edit, can_delete, granted_by
         )
         VALUES ('student_details', $1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          dto.screen?.trim() || 'student_details.all_sections',
          dto.user_id ? Number(dto.user_id) : null,
          dto.role_id ? Number(dto.role_id) : null,
          JSON.stringify(dto.scope || { all: true }),
          dto.can_view !== false,
          Boolean(dto.can_add),
          Boolean(dto.can_edit),
          Boolean(dto.can_delete),
          actorUserId ? Number(actorUserId) : null,
        ]
      );
      return ins.rows[0];
    });
  }

  async deleteAccessGrant(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `DELETE FROM access_grant WHERE id = $1 AND module_code = 'student_details' RETURNING id`,
        [Number(idRaw)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Access Grant Not Found', code: 'ACCESS_GRANT_NOT_FOUND', message: 'Access grant not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: idRaw };
    });
  }
}
