import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  AutonomousExamImportCsvDto,
  UpdateAssessmentTypeDto,
  UpdateAutonomousExamSettingsDto,
  UpdateExamSessionDto,
  UpsertAccessGrantDto,
  UpsertApproverConfigDto,
  UpsertAssessmentTypeDto,
  UpsertCampusBuildingDto,
  UpsertCourseExamSettingDto,
  UpsertDocumentTemplateDto,
  UpsertExamFeeHeadDto,
  UpsertExamHallDto,
  UpsertExamSessionDto,
  UpsertGraceMarkRuleDto,
  UpsertGradePatternDto,
  UpsertGradePenaltyDto,
  UpsertLookupItemDto,
  UpsertModerationCriteriaDto,
  UpsertPassingRuleDto,
  UpsertQuestionPaperPatternDto,
  UpsertResultTemplateDto,
} from './dto/autonomous-exam.dto.js';
import {
  formatDdMmYyyy,
  interpolateHtml,
  paiseToRupees,
  parseCsvRows,
  toCsv,
  toPaise,
  writeAuditInTx,
} from './autonomous-exam-helpers.js';

@Injectable()
export class AutonomousExamSettingsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // 1. MODULE SETTINGS & ACTIVITY LOGS
  // =========================================================================

  async getGeneralSettingsInTx(query: (sql: string, params?: any[]) => Promise<any>) {
    const res = await query(
      `SELECT value FROM module_setting WHERE module_code = 'autonomous_exam' AND key = 'general_settings' LIMIT 1`
    );
    const defaults = {
      grace_marks_enabled: true,
      allow_evaluated_sheet_download: true,
      allow_evaluated_sheet_print: false,
      delegate_barcode_generation: false,
      prn_dob_public_result_auth: true,
      multi_level_moderation_levels: 3,
    };
    return { ...defaults, ...(res.rows[0]?.value || {}) };
  }

  async getSettingsBundle() {
    return this.tenantDb.execute(async ({ query }) => {
      const [
        general,
        sessions,
        assessmentTypes,
        lookups,
        buildings,
        halls,
        feeHeads,
        graceRules,
        passingRules,
        gradePatterns,
        gradePenalties,
        resultTemplates,
        moderationCriteria,
        courseSettings,
        qpPatterns,
        templates,
        accessGrants,
        approvers,
        academicYears,
        programs,
        courses,
        employees,
        roles,
      ] = await Promise.all([
        this.getGeneralSettingsInTx(query),
        query(
          `SELECT es.id::text, es.academic_year_id::text, ay.label AS academic_year_label,
                  es.title, es.month_year::text, es.is_active
           FROM exam_session es
           LEFT JOIN academic_year ay ON ay.id = es.academic_year_id
           ORDER BY es.id DESC`
        ),
        query(`SELECT id::text, name, is_external, is_active FROM assessment_type ORDER BY id ASC`),
        query(
          `SELECT id::text, list_code, code, label, sort_order, is_active, meta
           FROM lookup_value
           WHERE list_code IN ('result_type', 'grade_card_remark', 'assessment_exam_type')
           ORDER BY list_code ASC, sort_order ASC, id ASC`
        ),
        query(`SELECT id::text, name, floors FROM campus_building ORDER BY name ASC`),
        query(
          `SELECT eh.id::text, eh.name, eh.rows_count, eh.cols_count, eh.building_id::text,
                  cb.name AS building_name, eh.floor_no,
                  COALESCE(eh.capacity, eh.rows_count * eh.cols_count) AS capacity, eh.is_active
           FROM exam_hall eh
           LEFT JOIN campus_building cb ON cb.id = eh.building_id
           ORDER BY eh.name ASC`
        ),
        query(
          `SELECT id::text, kind, name, amount::text, per, fee_head_id::text, is_active
           FROM exam_fee_head ORDER BY kind ASC, id ASC`
        ),
        query(`SELECT id::text, grace_type, rule, is_active FROM grace_mark_rule ORDER BY id ASC`),
        query(
          `SELECT pr.id::text, pr.title, pr.program_id::text, p.name AS program_name, pr.year_no, pr.rule
           FROM passing_rule pr
           LEFT JOIN program p ON p.id = pr.program_id
           ORDER BY pr.id DESC`
        ),
        query(`SELECT id::text, name, kind, applies_to, relative_method, is_active FROM grade_pattern ORDER BY id ASC`),
        query(`SELECT id::text, name, config FROM grade_penalty ORDER BY id ASC`),
        query(`SELECT id::text, name, is_active FROM result_template ORDER BY id ASC`),
        query(`SELECT id::text, name, config FROM moderation_criteria ORDER BY id ASC`),
        query(
          `SELECT ces.id::text, ces.course_id::text, c.code AS course_code, c.title AS course_title,
                  c.credits::text AS course_credits,
                  ces.assessment_type_id::text, at.name AS assessment_type_name,
                  ces.passing_rule_id::text, ces.grade_pattern_id::text, ces.grade_penalty_id::text,
                  ces.consider_for_sgpa, ces.regular_fee::text, ces.backlog_fee::text,
                  ces.exam_category, ces.applicable_credits::text, ces.exclude_credit_based_sgpa
           FROM course_exam_setting ces
           JOIN course c ON c.id = ces.course_id
           JOIN assessment_type at ON at.id = ces.assessment_type_id
           ORDER BY c.code ASC, at.name ASC`
        ),
        query(
          `SELECT qpp.id::text, qpp.name, qpp.header_template_id::text, dt.name AS header_template_name,
                  qpp.sections, qpp.total_marks::text, qpp.is_active
           FROM question_paper_pattern qpp
           LEFT JOIN document_template dt ON dt.id = qpp.header_template_id
           ORDER BY qpp.id DESC`
        ),
        query(
          `SELECT id::text, module_code, kind, name, page_size, orientation, layout, body_html,
                  parameters, is_default, is_active, created_at
           FROM document_template
           WHERE module_code = 'autonomous_exam'
           ORDER BY kind ASC, is_default DESC, id DESC`
        ),
        query(
          `SELECT ag.id::text, ag.screen, ag.user_id::text, ag.role_id::text,
                  TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS user_name,
                  r.name AS role_name,
                  ag.scope, ag.can_view, ag.can_add, ag.can_edit, ag.can_delete, ag.granted_at
           FROM access_grant ag
           LEFT JOIN app_user u ON u.id = ag.user_id
           LEFT JOIN person p ON p.id = u.person_id
           LEFT JOIN role r ON r.id = ag.role_id
           WHERE ag.module_code = 'autonomous_exam'
           ORDER BY ag.id DESC`
        ),
        query(
          `SELECT aa.id::text, aa.subject_type, aa.level, aa.approver_user_id::text, aa.approver_role_id::text,
                  TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS approver_name,
                  r.name AS role_name, aa.scope, aa.is_active
           FROM approver_assignment aa
           LEFT JOIN app_user u ON u.id = aa.approver_user_id
           LEFT JOIN person p ON p.id = u.person_id
           LEFT JOIN role r ON r.id = aa.approver_role_id
           WHERE aa.module_code = 'autonomous_exam'
           ORDER BY aa.subject_type ASC, aa.level ASC`
        ),
        query(`SELECT id::text, label, is_current FROM academic_year ORDER BY is_current DESC, id DESC`),
        query(`SELECT id::text, code, name FROM program ORDER BY code ASC`),
        query(`SELECT id::text, code, title, credits::text, course_type FROM course ORDER BY code ASC`),
        query(
          `SELECT e.id::text, e.employee_code, e.person_id::text, u.id::text AS user_id,
                  TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS full_name,
                  p.email
           FROM employee e
           JOIN person p ON p.id = e.person_id
           LEFT JOIN app_user u ON u.person_id = p.id
           ORDER BY p.first_name ASC`
        ),
        query(`SELECT id::text, code, name FROM role ORDER BY name ASC`),
      ]);

      const bandsRes = await query(
        `SELECT id::text, grade_pattern_id::text, grade, min_value::text, max_value::text,
                grade_point::text, is_pass, remark
         FROM grade_pattern_band
         ORDER BY min_value DESC, id ASC`
      );
      const colsRes = await query(
        `SELECT id::text, template_id::text, seq, name, operation, operands
         FROM result_template_column
         ORDER BY seq ASC, id ASC`
      );

      const patternsWithBands = gradePatterns.rows.map((gp: any) => ({
        ...gp,
        bands: bandsRes.rows.filter((b: any) => b.grade_pattern_id === gp.id),
      }));
      const templatesWithCols = resultTemplates.rows.map((rt: any) => ({
        ...rt,
        columns: colsRes.rows.filter((c: any) => c.template_id === rt.id),
      }));

      return {
        general_settings: general,
        exam_sessions: sessions.rows,
        assessment_types: assessmentTypes.rows,
        lookups: lookups.rows,
        buildings: buildings.rows,
        exam_halls: halls.rows,
        exam_fee_heads: feeHeads.rows,
        grace_mark_rules: graceRules.rows,
        passing_rules: passingRules.rows,
        grade_patterns: patternsWithBands,
        grade_penalties: gradePenalties.rows,
        result_templates: templatesWithCols,
        moderation_criteria: moderationCriteria.rows,
        course_exam_settings: courseSettings.rows,
        question_paper_patterns: qpPatterns.rows,
        document_templates: templates.rows,
        access_grants: accessGrants.rows,
        approvers: approvers.rows,
        reference_data: {
          academic_years: academicYears.rows,
          programs: programs.rows,
          courses: courses.rows,
          employees: employees.rows,
          roles: roles.rows,
        },
      };
    });
  }

  async updateGeneralSettings(dto: UpdateAutonomousExamSettingsDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const current = await this.getGeneralSettingsInTx(query);
      const next = {
        ...current,
        ...(dto.extra || {}),
        ...(dto.grace_marks_enabled !== undefined ? { grace_marks_enabled: dto.grace_marks_enabled } : {}),
        ...(dto.allow_evaluated_sheet_download !== undefined
          ? { allow_evaluated_sheet_download: dto.allow_evaluated_sheet_download }
          : {}),
        ...(dto.allow_evaluated_sheet_print !== undefined
          ? { allow_evaluated_sheet_print: dto.allow_evaluated_sheet_print }
          : {}),
        ...(dto.delegate_barcode_generation !== undefined
          ? { delegate_barcode_generation: dto.delegate_barcode_generation }
          : {}),
        ...(dto.prn_dob_public_result_auth !== undefined
          ? { prn_dob_public_result_auth: dto.prn_dob_public_result_auth }
          : {}),
        ...(dto.multi_level_moderation_levels !== undefined
          ? { multi_level_moderation_levels: Number(dto.multi_level_moderation_levels) }
          : {}),
      };

      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('autonomous_exam', 'general_settings', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(next), user?.userId ? Number(user.userId) : null]
      );

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.settings', null, 'UPDATE_SETTINGS', next);
      return next;
    });
  }

  async listActivityLogs(filters: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const limit = Math.min(200, Math.max(1, Number(filters.limit || 50)));
      const params: any[] = [];
      const clauses = [`(al.entity LIKE 'autonomous-exam%' OR al.entity LIKE 'autonomous_exam%')`];

      if (filters.entity_filter) {
        params.push(`%${String(filters.entity_filter).trim()}%`);
        clauses.push(`al.entity ILIKE $${params.length}`);
      }
      if (filters.entity_id) {
        params.push(Number(filters.entity_id));
        clauses.push(`al.entity_id = $${params.length}`);
      }
      params.push(limit);

      const res = await query(
        `SELECT al.id::text, al.user_id::text,
                COALESCE(NULLIF(TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')), ''), u.username::text, 'System') AS actor_name,
                al.entity, al.entity_id::text, al.action, al.diff, al.at
         FROM audit_log al
         LEFT JOIN app_user u ON u.id = al.user_id
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY al.at DESC, al.id DESC
         LIMIT $${params.length}`,
        params
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          at_ddmmyyyy: formatDdMmYyyy(r.at),
        })),
        total: res.rows.length,
      };
    });
  }

  // =========================================================================
  // 2. EXAM SESSIONS (exam_session)
  // =========================================================================

  async listExamSessions(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const page = Math.max(1, Number(q.page || 1));
      const limit = Math.min(200, Math.max(1, Number(q.limit || 25)));
      const offset = (page - 1) * limit;
      const params: any[] = [];
      const clauses: string[] = ['1=1'];

      if (q.academic_year_id) {
        params.push(Number(q.academic_year_id));
        clauses.push(`es.academic_year_id = $${params.length}`);
      }
      if (q.is_active !== undefined && q.is_active !== '' && q.is_active !== 'all') {
        params.push(String(q.is_active) === 'true');
        clauses.push(`es.is_active = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        clauses.push(`(es.title ILIKE $${params.length} OR ay.label ILIKE $${params.length})`);
      }

      const sortCol = q.sort_by === 'title' ? 'es.title' : q.sort_by === 'month_year' ? 'es.month_year' : 'es.id';
      const sortDir = String(q.sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM exam_session es
         LEFT JOIN academic_year ay ON ay.id = es.academic_year_id
         WHERE ${clauses.join(' AND ')}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const dataRes = await query(
        `SELECT es.id::text, es.academic_year_id::text, ay.label AS academic_year_label,
                es.title, es.month_year::text, es.is_active,
                (SELECT COUNT(*)::int FROM assessment a WHERE a.exam_session_id = es.id) AS assessments_count,
                (SELECT COUNT(*)::int FROM exam_result er WHERE er.exam_session_id = es.id) AS results_count
         FROM exam_session es
         LEFT JOIN academic_year ay ON ay.id = es.academic_year_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY ${sortCol} ${sortDir}
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return {
        data: dataRes.rows.map((r: any) => ({
          ...r,
          month_year_ddmmyyyy: formatDdMmYyyy(r.month_year),
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async createExamSession(dto: UpsertExamSessionDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO exam_session (academic_year_id, title, month_year, is_active)
         VALUES ($1, $2, $3::date, $4)
         RETURNING id::text, academic_year_id::text, title, month_year::text, is_active`,
        [
          Number(dto.academic_year_id),
          dto.title.trim(),
          dto.month_year || null,
          dto.is_active !== false,
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_session', res.rows[0].id, 'CREATE', dto);
      return res.rows[0];
    });
  }

  async updateExamSession(id: string, dto: UpdateExamSessionDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const existing = await query(`SELECT * FROM exam_session WHERE id = $1`, [Number(id)]);
      if (existing.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'EXAM_SESSION_NOT_FOUND', message: 'Examination session not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = existing.rows[0];
      const res = await query(
        `UPDATE exam_session
         SET academic_year_id = $1,
             title = $2,
             month_year = $3::date,
             is_active = $4
         WHERE id = $5
         RETURNING id::text, academic_year_id::text, title, month_year::text, is_active`,
        [
          dto.academic_year_id !== undefined ? Number(dto.academic_year_id) : cur.academic_year_id,
          dto.title !== undefined ? dto.title.trim() : cur.title,
          dto.month_year !== undefined ? dto.month_year || null : cur.month_year,
          dto.is_active !== undefined ? dto.is_active : cur.is_active,
          Number(id),
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_session', id, 'UPDATE', dto);
      return res.rows[0];
    });
  }

  async deleteExamSession(id: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const used = await query(`SELECT COUNT(*)::int AS cnt FROM assessment WHERE exam_session_id = $1`, [Number(id)]);
      if ((used.rows[0]?.cnt || 0) > 0) {
        const res = await query(
          `UPDATE exam_session SET is_active = false WHERE id = $1 RETURNING id::text, is_active`,
          [Number(id)]
        );
        if (res.rows.length === 0) {
          throw new HttpException(
            { title: 'Not Found', code: 'EXAM_SESSION_NOT_FOUND', message: 'Examination session not found' },
            HttpStatus.NOT_FOUND
          );
        }
        await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_session', id, 'DEACTIVATE', null);
        return { deleted: false, deactivated: true, id };
      }
      const del = await query(`DELETE FROM exam_session WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'EXAM_SESSION_NOT_FOUND', message: 'Examination session not found' },
          HttpStatus.NOT_FOUND
        );
      }
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_session', id, 'DELETE', null);
      return { deleted: true, id };
    });
  }

  async exportExamSessionsCsv(q: Record<string, any>) {
    const res = await this.listExamSessions({ ...q, limit: 1000, page: 1 });
    return toCsv(
      ['id', 'title', 'academic_year_label', 'month_year_ddmmyyyy', 'is_active', 'assessments_count', 'results_count'],
      res.data
    );
  }

  // =========================================================================
  // 3. ASSESSMENT TYPES & LOOKUPS (assessment_type, lookup_value)
  // =========================================================================

  async listAssessmentTypes(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const clauses = ['1=1'];
      if (q.is_active !== undefined && q.is_active !== '' && q.is_active !== 'all') {
        params.push(String(q.is_active) === 'true');
        clauses.push(`is_active = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        clauses.push(`name ILIKE $${params.length}`);
      }
      const res = await query(
        `SELECT id::text, name, is_external, is_active FROM assessment_type WHERE ${clauses.join(' AND ')} ORDER BY id ASC`,
        params
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async createAssessmentType(dto: UpsertAssessmentTypeDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO assessment_type (name, is_external, is_active)
         VALUES ($1, $2, $3)
         RETURNING id::text, name, is_external, is_active`,
        [dto.name.trim(), dto.is_external !== false, dto.is_active !== false]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.assessment_type', res.rows[0].id, 'CREATE', dto);
      return res.rows[0];
    });
  }

  async updateAssessmentType(id: string, dto: UpdateAssessmentTypeDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM assessment_type WHERE id = $1`, [Number(id)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'ASSESSMENT_TYPE_NOT_FOUND', message: 'Assessment type not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const res = await query(
        `UPDATE assessment_type
         SET name = $1, is_external = $2, is_active = $3
         WHERE id = $4
         RETURNING id::text, name, is_external, is_active`,
        [
          dto.name !== undefined ? dto.name.trim() : cur.name,
          dto.is_external !== undefined ? dto.is_external : cur.is_external,
          dto.is_active !== undefined ? dto.is_active : cur.is_active,
          Number(id),
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.assessment_type', id, 'UPDATE', dto);
      return res.rows[0];
    });
  }

  async deleteAssessmentType(id: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const used = await query(`SELECT COUNT(*)::int AS cnt FROM assessment WHERE assessment_type_id = $1`, [Number(id)]);
      if ((used.rows[0]?.cnt || 0) > 0) {
        await query(`UPDATE assessment_type SET is_active = false WHERE id = $1`, [Number(id)]);
        return { deleted: false, deactivated: true, id };
      }
      const del = await query(`DELETE FROM assessment_type WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'ASSESSMENT_TYPE_NOT_FOUND', message: 'Assessment type not found' },
          HttpStatus.NOT_FOUND
        );
      }
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.assessment_type', id, 'DELETE', null);
      return { deleted: true, id };
    });
  }

  async listLookupItems(listCode: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id::text, list_code, code, label, sort_order, is_active, meta
         FROM lookup_value
         WHERE list_code = $1
         ORDER BY sort_order ASC, id ASC`,
        [listCode]
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertLookupItem(id: string | null, dto: UpsertLookupItemDto, user: any) {
    const allowed = new Set(['result_type', 'grade_card_remark', 'assessment_exam_type']);
    if (!allowed.has(dto.list_code)) {
      throw new HttpException(
        { title: 'Invalid Lookup List', code: 'INVALID_LOOKUP_LIST', message: `Unsupported list_code '${dto.list_code}'` },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const upd = await query(
          `UPDATE lookup_value
           SET code = COALESCE($1, code),
               label = $2,
               is_active = COALESCE($3, is_active),
               sort_order = COALESCE($4, sort_order),
               meta = COALESCE($5::jsonb, meta)
           WHERE id = $6
           RETURNING id::text, list_code, code, label, sort_order, is_active, meta`,
          [
            dto.code || null,
            dto.label.trim(),
            dto.is_active ?? null,
            dto.sort_order ?? null,
            dto.meta ? JSON.stringify(dto.meta) : null,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'LOOKUP_NOT_FOUND', message: 'Lookup item not found' }, HttpStatus.NOT_FOUND);
        }
        return upd.rows[0];
      }
      const code = dto.code?.trim() || dto.label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
      const ins = await query(
        `INSERT INTO lookup_value (list_code, code, label, sort_order, is_active, meta)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb)
         RETURNING id::text, list_code, code, label, sort_order, is_active, meta`,
        [
          dto.list_code,
          code,
          dto.label.trim(),
          dto.sort_order ?? 0,
          dto.is_active !== false,
          JSON.stringify(dto.meta || {}),
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.lookup_value', ins.rows[0].id, 'CREATE', dto);
      return ins.rows[0];
    });
  }

  async deleteLookupItem(id: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM lookup_value WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'LOOKUP_NOT_FOUND', message: 'Lookup item not found' }, HttpStatus.NOT_FOUND);
      }
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.lookup_value', id, 'DELETE', null);
      return { deleted: true, id };
    });
  }

  // =========================================================================
  // 4. SEATING LOCATIONS (campus_building, exam_hall)
  // =========================================================================

  async upsertBuilding(id: string | null, dto: UpsertCampusBuildingDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const res = await query(
          `UPDATE campus_building SET name = $1, floors = COALESCE($2, floors) WHERE id = $3 RETURNING id::text, name, floors`,
          [dto.name.trim(), dto.floors ?? null, Number(id)]
        );
        if (res.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'BUILDING_NOT_FOUND', message: 'Building not found' }, HttpStatus.NOT_FOUND);
        }
        return res.rows[0];
      }
      const res = await query(
        `INSERT INTO campus_building (name, floors) VALUES ($1, $2) RETURNING id::text, name, floors`,
        [dto.name.trim(), dto.floors ?? 1]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.campus_building', res.rows[0].id, 'CREATE', dto);
      return res.rows[0];
    });
  }

  async deleteBuilding(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE exam_hall SET building_id = NULL WHERE building_id = $1`, [Number(id)]);
      const del = await query(`DELETE FROM campus_building WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'BUILDING_NOT_FOUND', message: 'Building not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id };
    });
  }

  async upsertExamHall(id: string | null, dto: UpsertExamHallDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const cap = dto.capacity ?? Number(dto.rows_count) * Number(dto.cols_count);
      if (id) {
        const res = await query(
          `UPDATE exam_hall
           SET name = $1, rows_count = $2, cols_count = $3, building_id = $4, floor_no = $5, capacity = $6, is_active = $7
           WHERE id = $8
           RETURNING id::text, name, rows_count, cols_count, building_id::text, floor_no, capacity, is_active`,
          [
            dto.name.trim(),
            Number(dto.rows_count),
            Number(dto.cols_count),
            dto.building_id ? Number(dto.building_id) : null,
            dto.floor_no ?? null,
            cap,
            dto.is_active !== false,
            Number(id),
          ]
        );
        if (res.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'EXAM_HALL_NOT_FOUND', message: 'Exam hall not found' }, HttpStatus.NOT_FOUND);
        }
        return res.rows[0];
      }
      const res = await query(
        `INSERT INTO exam_hall (name, rows_count, cols_count, building_id, floor_no, capacity, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id::text, name, rows_count, cols_count, building_id::text, floor_no, capacity, is_active`,
        [
          dto.name.trim(),
          Number(dto.rows_count),
          Number(dto.cols_count),
          dto.building_id ? Number(dto.building_id) : null,
          dto.floor_no ?? null,
          cap,
          dto.is_active !== false,
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_hall', res.rows[0].id, 'CREATE', dto);
      return res.rows[0];
    });
  }

  async deleteExamHall(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const used = await query(`SELECT COUNT(*)::int AS cnt FROM seat_assignment WHERE hall_id = $1`, [Number(id)]);
      if ((used.rows[0]?.cnt || 0) > 0) {
        await query(`UPDATE exam_hall SET is_active = false WHERE id = $1`, [Number(id)]);
        return { deleted: false, deactivated: true, id };
      }
      const del = await query(`DELETE FROM exam_hall WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_HALL_NOT_FOUND', message: 'Exam hall not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id };
    });
  }

  // =========================================================================
  // 5. FEE HEADS, GRACE RULES, PASSING RULES, GRADE PATTERNS, PENALTIES
  // =========================================================================

  async upsertExamFeeHead(id: string | null, dto: UpsertExamFeeHeadDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const amtRupees = paiseToRupees(toPaise(dto.amount));
      if (id) {
        const res = await query(
          `UPDATE exam_fee_head
           SET kind = $1, name = $2, amount = $3::numeric(12,2), per = $4, fee_head_id = $5, is_active = $6
           WHERE id = $7
           RETURNING id::text, kind, name, amount::text, per, fee_head_id::text, is_active`,
          [
            dto.kind,
            dto.name.trim(),
            amtRupees,
            dto.per || 'form',
            dto.fee_head_id ? Number(dto.fee_head_id) : null,
            dto.is_active !== false,
            Number(id),
          ]
        );
        if (res.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'EXAM_FEE_HEAD_NOT_FOUND', message: 'Exam fee head not found' }, HttpStatus.NOT_FOUND);
        }
        return res.rows[0];
      }
      const res = await query(
        `INSERT INTO exam_fee_head (kind, name, amount, per, fee_head_id, is_active)
         VALUES ($1, $2, $3::numeric(12,2), $4, $5, $6)
         RETURNING id::text, kind, name, amount::text, per, fee_head_id::text, is_active`,
        [
          dto.kind,
          dto.name.trim(),
          amtRupees,
          dto.per || 'form',
          dto.fee_head_id ? Number(dto.fee_head_id) : null,
          dto.is_active !== false,
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_fee_head', res.rows[0].id, 'CREATE', dto);
      return res.rows[0];
    });
  }

  async deleteExamFeeHead(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM exam_fee_head WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_FEE_HEAD_NOT_FOUND', message: 'Exam fee head not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id };
    });
  }

  async upsertGraceMarkRule(id: string | null, dto: UpsertGraceMarkRuleDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const res = await query(
          `UPDATE grace_mark_rule
           SET grace_type = $1, rule = $2::jsonb, is_active = $3
           WHERE id = $4
           RETURNING id::text, grace_type, rule, is_active`,
          [dto.grace_type.trim(), JSON.stringify(dto.rule || {}), dto.is_active !== false, Number(id)]
        );
        if (res.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'GRACE_RULE_NOT_FOUND', message: 'Grace mark rule not found' }, HttpStatus.NOT_FOUND);
        }
        return res.rows[0];
      }
      const res = await query(
        `INSERT INTO grace_mark_rule (grace_type, rule, is_active)
         VALUES ($1, $2::jsonb, $3)
         RETURNING id::text, grace_type, rule, is_active`,
        [dto.grace_type.trim(), JSON.stringify(dto.rule || {}), dto.is_active !== false]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.grace_mark_rule', res.rows[0].id, 'CREATE', dto);
      return res.rows[0];
    });
  }

  async deleteGraceMarkRule(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM grace_mark_rule WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'GRACE_RULE_NOT_FOUND', message: 'Grace mark rule not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id };
    });
  }

  async upsertPassingRule(id: string | null, dto: UpsertPassingRuleDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const res = await query(
          `UPDATE passing_rule
           SET title = $1, program_id = $2, year_no = $3, rule = $4::jsonb
           WHERE id = $5
           RETURNING id::text, title, program_id::text, year_no, rule`,
          [
            dto.title.trim(),
            dto.program_id ? Number(dto.program_id) : null,
            dto.year_no ?? null,
            JSON.stringify(dto.rule || {}),
            Number(id),
          ]
        );
        if (res.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'PASSING_RULE_NOT_FOUND', message: 'Passing rule not found' }, HttpStatus.NOT_FOUND);
        }
        return res.rows[0];
      }
      const res = await query(
        `INSERT INTO passing_rule (title, program_id, year_no, rule)
         VALUES ($1, $2, $3, $4::jsonb)
         RETURNING id::text, title, program_id::text, year_no, rule`,
        [
          dto.title.trim(),
          dto.program_id ? Number(dto.program_id) : null,
          dto.year_no ?? null,
          JSON.stringify(dto.rule || {}),
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.passing_rule', res.rows[0].id, 'CREATE', dto);
      return res.rows[0];
    });
  }

  async deletePassingRule(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE course_exam_setting SET passing_rule_id = NULL WHERE passing_rule_id = $1`, [Number(id)]);
      const del = await query(`DELETE FROM passing_rule WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'PASSING_RULE_NOT_FOUND', message: 'Passing rule not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id };
    });
  }

  async upsertGradePattern(id: string | null, dto: UpsertGradePatternDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let patternRow: any;
      if (id) {
        const upd = await query(
          `UPDATE grade_pattern
           SET name = $1, kind = $2, applies_to = $3, relative_method = $4::jsonb, is_active = $5
           WHERE id = $6
           RETURNING id::text, name, kind, applies_to, relative_method, is_active`,
          [
            dto.name.trim(),
            dto.kind,
            dto.applies_to || null,
            dto.relative_method ? JSON.stringify(dto.relative_method) : null,
            dto.is_active !== false,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'GRADE_PATTERN_NOT_FOUND', message: 'Grade pattern not found' }, HttpStatus.NOT_FOUND);
        }
        patternRow = upd.rows[0];
      } else {
        const ins = await query(
          `INSERT INTO grade_pattern (name, kind, applies_to, relative_method, is_active)
           VALUES ($1, $2, $3, $4::jsonb, $5)
           RETURNING id::text, name, kind, applies_to, relative_method, is_active`,
          [
            dto.name.trim(),
            dto.kind,
            dto.applies_to || null,
            dto.relative_method ? JSON.stringify(dto.relative_method) : null,
            dto.is_active !== false,
          ]
        );
        patternRow = ins.rows[0];
      }

      if (Array.isArray(dto.bands)) {
        await query(`DELETE FROM grade_pattern_band WHERE grade_pattern_id = $1`, [Number(patternRow.id)]);
        for (const b of dto.bands) {
          await query(
            `INSERT INTO grade_pattern_band (grade_pattern_id, grade, min_value, max_value, grade_point, is_pass, remark)
             VALUES ($1, $2, $3::numeric(6,2), $4::numeric(6,2), $5::numeric(4,2), $6, $7)`,
            [
              Number(patternRow.id),
              b.grade.trim(),
              Number(b.min_value),
              Number(b.max_value),
              Number(b.grade_point),
              b.is_pass !== false,
              b.remark || null,
            ]
          );
        }
      }

      const bandsRes = await query(
        `SELECT id::text, grade, min_value::text, max_value::text, grade_point::text, is_pass, remark
         FROM grade_pattern_band WHERE grade_pattern_id = $1 ORDER BY min_value DESC`,
        [Number(patternRow.id)]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.grade_pattern', patternRow.id, id ? 'UPDATE' : 'CREATE', dto);
      return { ...patternRow, bands: bandsRes.rows };
    });
  }

  async copyGradePattern(id: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const src = await query(`SELECT * FROM grade_pattern WHERE id = $1`, [Number(id)]);
      if (src.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'GRADE_PATTERN_NOT_FOUND', message: 'Grade pattern not found' }, HttpStatus.NOT_FOUND);
      }
      const p = src.rows[0];
      const ins = await query(
        `INSERT INTO grade_pattern (name, kind, applies_to, relative_method, is_active)
         VALUES ($1, $2, $3, $4::jsonb, $5)
         RETURNING id::text, name, kind, applies_to, relative_method, is_active`,
        [`${p.name} (Copy)`, p.kind, p.applies_to, p.relative_method ? JSON.stringify(p.relative_method) : null, p.is_active]
      );
      await query(
        `INSERT INTO grade_pattern_band (grade_pattern_id, grade, min_value, max_value, grade_point, is_pass, remark)
         SELECT $1, grade, min_value, max_value, grade_point, is_pass, remark
         FROM grade_pattern_band WHERE grade_pattern_id = $2`,
        [Number(ins.rows[0].id), Number(id)]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.grade_pattern', ins.rows[0].id, 'COPY', { source_id: id });
      return ins.rows[0];
    });
  }

  async deleteGradePattern(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE course_exam_setting SET grade_pattern_id = NULL WHERE grade_pattern_id = $1`, [Number(id)]);
      const del = await query(`DELETE FROM grade_pattern WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'GRADE_PATTERN_NOT_FOUND', message: 'Grade pattern not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id };
    });
  }

  async upsertGradePenalty(id: string | null, dto: UpsertGradePenaltyDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const res = await query(
          `UPDATE grade_penalty SET name = $1, config = $2::jsonb WHERE id = $3 RETURNING id::text, name, config`,
          [dto.name.trim(), JSON.stringify(dto.config || {}), Number(id)]
        );
        if (res.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'GRADE_PENALTY_NOT_FOUND', message: 'Grade penalty not found' }, HttpStatus.NOT_FOUND);
        }
        return res.rows[0];
      }
      const res = await query(
        `INSERT INTO grade_penalty (name, config) VALUES ($1, $2::jsonb) RETURNING id::text, name, config`,
        [dto.name.trim(), JSON.stringify(dto.config || {})]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.grade_penalty', res.rows[0].id, 'CREATE', dto);
      return res.rows[0];
    });
  }

  async deleteGradePenalty(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE course_exam_setting SET grade_penalty_id = NULL WHERE grade_penalty_id = $1`, [Number(id)]);
      const del = await query(`DELETE FROM grade_penalty WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'GRADE_PENALTY_NOT_FOUND', message: 'Grade penalty not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id };
    });
  }

  // =========================================================================
  // 6. RESULT TEMPLATES, MODERATION CRITERIA, COURSE-WISE SETTINGS, QP PATTERNS
  // =========================================================================

  async upsertResultTemplate(id: string | null, dto: UpsertResultTemplateDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let tmpl: any;
      if (id) {
        const upd = await query(
          `UPDATE result_template SET name = $1, is_active = $2 WHERE id = $3 RETURNING id::text, name, is_active`,
          [dto.name.trim(), dto.is_active !== false, Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'RESULT_TEMPLATE_NOT_FOUND', message: 'Result template not found' }, HttpStatus.NOT_FOUND);
        }
        tmpl = upd.rows[0];
      } else {
        const ins = await query(
          `INSERT INTO result_template (name, is_active) VALUES ($1, $2) RETURNING id::text, name, is_active`,
          [dto.name.trim(), dto.is_active !== false]
        );
        tmpl = ins.rows[0];
      }

      if (Array.isArray(dto.columns)) {
        await query(`DELETE FROM result_template_column WHERE template_id = $1`, [Number(tmpl.id)]);
        for (let idx = 0; idx < dto.columns.length; idx++) {
          const col = dto.columns[idx]!;
          await query(
            `INSERT INTO result_template_column (template_id, seq, name, operation, operands)
             VALUES ($1, $2, $3, $4, $5::jsonb)`,
            [
              Number(tmpl.id),
              col.seq ?? idx + 1,
              col.name.trim(),
              col.operation,
              JSON.stringify(col.operands ?? []),
            ]
          );
        }
      }

      const colsRes = await query(
        `SELECT id::text, seq, name, operation, operands
         FROM result_template_column WHERE template_id = $1 ORDER BY seq ASC`,
        [Number(tmpl.id)]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.result_template', tmpl.id, id ? 'UPDATE' : 'CREATE', dto);
      return { ...tmpl, columns: colsRes.rows };
    });
  }

  async deleteResultTemplate(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE exam_result SET template_id = NULL WHERE template_id = $1`, [Number(id)]);
      const del = await query(`DELETE FROM result_template WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'RESULT_TEMPLATE_NOT_FOUND', message: 'Result template not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id };
    });
  }

  async upsertModerationCriteria(id: string | null, dto: UpsertModerationCriteriaDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const upd = await query(
          `UPDATE moderation_criteria SET name = $1, config = $2::jsonb WHERE id = $3 RETURNING id::text, name, config`,
          [dto.name.trim(), JSON.stringify(dto.config || {}), Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'MODERATION_CRITERIA_NOT_FOUND', message: 'Moderation criteria not found' }, HttpStatus.NOT_FOUND);
        }
        return upd.rows[0];
      }
      const ins = await query(
        `INSERT INTO moderation_criteria (name, config) VALUES ($1, $2::jsonb) RETURNING id::text, name, config`,
        [dto.name.trim(), JSON.stringify(dto.config || {})]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.moderation_criteria', ins.rows[0].id, 'CREATE', dto);
      return ins.rows[0];
    });
  }

  async deleteModerationCriteria(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM moderation_criteria WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'MODERATION_CRITERIA_NOT_FOUND', message: 'Moderation criteria not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id };
    });
  }

  async upsertCourseExamSetting(dto: UpsertCourseExamSettingDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const regFee = dto.regular_fee !== undefined && dto.regular_fee !== null && dto.regular_fee !== ''
        ? paiseToRupees(toPaise(dto.regular_fee))
        : null;
      const backFee = dto.backlog_fee !== undefined && dto.backlog_fee !== null && dto.backlog_fee !== ''
        ? paiseToRupees(toPaise(dto.backlog_fee))
        : null;

      const res = await query(
        `INSERT INTO course_exam_setting (
           course_id, assessment_type_id, passing_rule_id, grade_pattern_id, grade_penalty_id,
           consider_for_sgpa, regular_fee, backlog_fee, exam_category, applicable_credits, exclude_credit_based_sgpa
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7::numeric(12,2), $8::numeric(12,2), $9, $10::numeric(4,1), $11)
         ON CONFLICT (course_id, assessment_type_id)
         DO UPDATE SET
           passing_rule_id = EXCLUDED.passing_rule_id,
           grade_pattern_id = EXCLUDED.grade_pattern_id,
           grade_penalty_id = EXCLUDED.grade_penalty_id,
           consider_for_sgpa = EXCLUDED.consider_for_sgpa,
           regular_fee = EXCLUDED.regular_fee,
           backlog_fee = EXCLUDED.backlog_fee,
           exam_category = EXCLUDED.exam_category,
           applicable_credits = EXCLUDED.applicable_credits,
           exclude_credit_based_sgpa = EXCLUDED.exclude_credit_based_sgpa
         RETURNING id::text, course_id::text, assessment_type_id::text, consider_for_sgpa,
                   regular_fee::text, backlog_fee::text, exam_category, applicable_credits::text, exclude_credit_based_sgpa`,
        [
          Number(dto.course_id),
          Number(dto.assessment_type_id),
          dto.passing_rule_id ? Number(dto.passing_rule_id) : null,
          dto.grade_pattern_id ? Number(dto.grade_pattern_id) : null,
          dto.grade_penalty_id ? Number(dto.grade_penalty_id) : null,
          dto.consider_for_sgpa !== false,
          regFee,
          backFee,
          dto.exam_category || null,
          dto.applicable_credits !== undefined && dto.applicable_credits !== null && dto.applicable_credits !== ''
            ? Number(dto.applicable_credits)
            : null,
          dto.exclude_credit_based_sgpa === true,
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.course_exam_setting', res.rows[0].id, 'UPSERT', dto);
      return res.rows[0];
    });
  }

  getCourseExamSettingsImportTemplateCsv(): string {
    return toCsv(
      ['course_code', 'assessment_type', 'consider_for_sgpa', 'regular_fee', 'backlog_fee', 'applicable_credits', 'exclude_credit_based_sgpa'],
      [
        {
          course_code: 'CS101',
          assessment_type: 'End-Semester Regular Theory',
          consider_for_sgpa: 'true',
          regular_fee: '350.00',
          backlog_fee: '500.00',
          applicable_credits: '4.0',
          exclude_credit_based_sgpa: 'false',
        },
      ]
    );
  }

  async importCourseExamSettingsCsv(dto: AutonomousExamImportCsvDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const rows = parseCsvRows(dto.csv);
      const errors: Array<{ row: number; error: string }> = [];
      let okRows = 0;

      const coursesRes = await query(`SELECT id, LOWER(code) AS code FROM course`);
      const courseMap = new Map<string, number>(coursesRes.rows.map((r: any) => [r.code, Number(r.id)]));

      const atRes = await query(`SELECT id, LOWER(name) AS name FROM assessment_type`);
      const atMap = new Map<string, number>(atRes.rows.map((r: any) => [r.name, Number(r.id)]));

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i]!;
        const rowNo = i + 2;
        const cCode = (r.course_code || '').trim().toLowerCase();
        const atName = (r.assessment_type || '').trim().toLowerCase();
        if (!cCode || !courseMap.has(cCode)) {
          errors.push({ row: rowNo, error: `Unknown course_code '${r.course_code || ''}'` });
          continue;
        }
        if (!atName || !atMap.has(atName)) {
          errors.push({ row: rowNo, error: `Unknown assessment_type '${r.assessment_type || ''}'` });
          continue;
        }
        try {
          const regFee = r.regular_fee ? paiseToRupees(toPaise(r.regular_fee)) : null;
          const backFee = r.backlog_fee ? paiseToRupees(toPaise(r.backlog_fee)) : null;
          const consider = r.consider_for_sgpa ? r.consider_for_sgpa.toLowerCase() !== 'false' : true;
          const excl = r.exclude_credit_based_sgpa ? r.exclude_credit_based_sgpa.toLowerCase() === 'true' : false;
          const appCred = r.applicable_credits ? Number(r.applicable_credits) : null;

          await query(
            `INSERT INTO course_exam_setting (
               course_id, assessment_type_id, consider_for_sgpa, regular_fee, backlog_fee, applicable_credits, exclude_credit_based_sgpa
             )
             VALUES ($1, $2, $3, $4::numeric(12,2), $5::numeric(12,2), $6::numeric(4,1), $7)
             ON CONFLICT (course_id, assessment_type_id)
             DO UPDATE SET
               consider_for_sgpa = EXCLUDED.consider_for_sgpa,
               regular_fee = COALESCE(EXCLUDED.regular_fee, course_exam_setting.regular_fee),
               backlog_fee = COALESCE(EXCLUDED.backlog_fee, course_exam_setting.backlog_fee),
               applicable_credits = COALESCE(EXCLUDED.applicable_credits, course_exam_setting.applicable_credits),
               exclude_credit_based_sgpa = EXCLUDED.exclude_credit_based_sgpa`,
            [courseMap.get(cCode), atMap.get(atName), consider, regFee, backFee, appCred, excl]
          );
          okRows++;
        } catch (err: any) {
          errors.push({ row: rowNo, error: err.message || 'Invalid row format' });
        }
      }

      const jobRes = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
         VALUES ('autonomous_exam', 'course_exam_setting', $1, $2, $3, $4, $5, $6::jsonb, $7, now())
         RETURNING id::text`,
        [
          dto.mode || 'upsert',
          errors.length > 0 && okRows === 0 ? 'failed' : 'done',
          rows.length,
          okRows,
          errors.length,
          JSON.stringify(errors),
          user?.userId ? Number(user.userId) : null,
        ]
      );

      return {
        import_job_id: jobRes.rows[0].id,
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
      };
    });
  }

  async getImportJobErrorsCsv(jobId: string): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT errors FROM import_job WHERE id = $1 AND module_code = 'autonomous_exam'`,
        [Number(jobId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'IMPORT_JOB_NOT_FOUND', message: 'Import job not found' }, HttpStatus.NOT_FOUND);
      }
      const errs = Array.isArray(res.rows[0].errors) ? res.rows[0].errors : [];
      return toCsv(['row', 'error'], errs);
    });
  }

  async upsertQuestionPaperPattern(id: string | null, dto: UpsertQuestionPaperPatternDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const res = await query(
          `UPDATE question_paper_pattern
           SET name = $1, header_template_id = $2, sections = $3::jsonb, total_marks = $4::numeric(6,2), is_active = $5
           WHERE id = $6
           RETURNING id::text, name, header_template_id::text, sections, total_marks::text, is_active`,
          [
            dto.name.trim(),
            dto.header_template_id ? Number(dto.header_template_id) : null,
            JSON.stringify(dto.sections || []),
            Number(dto.total_marks),
            dto.is_active !== false,
            Number(id),
          ]
        );
        if (res.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'QP_PATTERN_NOT_FOUND', message: 'Question paper pattern not found' }, HttpStatus.NOT_FOUND);
        }
        return res.rows[0];
      }
      const res = await query(
        `INSERT INTO question_paper_pattern (name, header_template_id, sections, total_marks, is_active)
         VALUES ($1, $2, $3::jsonb, $4::numeric(6,2), $5)
         RETURNING id::text, name, header_template_id::text, sections, total_marks::text, is_active`,
        [
          dto.name.trim(),
          dto.header_template_id ? Number(dto.header_template_id) : null,
          JSON.stringify(dto.sections || []),
          Number(dto.total_marks),
          dto.is_active !== false,
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.question_paper_pattern', res.rows[0].id, 'CREATE', dto);
      return res.rows[0];
    });
  }

  async deleteQuestionPaperPattern(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE exam SET question_paper_pattern_id = NULL WHERE question_paper_pattern_id = $1`, [Number(id)]);
      const del = await query(`DELETE FROM question_paper_pattern WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'QP_PATTERN_NOT_FOUND', message: 'Question paper pattern not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id };
    });
  }

  // =========================================================================
  // 7. DOCUMENT TEMPLATES, ACCESS GRANTS & APPROVERS
  // =========================================================================

  async listDocumentTemplates(kind?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id::text, module_code, kind, name, page_size, orientation, layout, body_html,
                parameters, is_default, is_active, created_at
         FROM document_template
         WHERE module_code = 'autonomous_exam' AND ($1::text IS NULL OR kind = $1)
         ORDER BY kind ASC, is_default DESC, id DESC`,
        [kind || null]
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertDocumentTemplate(dto: UpsertDocumentTemplateDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (dto.is_default) {
        await query(
          `UPDATE document_template SET is_default = false WHERE module_code = 'autonomous_exam' AND kind = $1`,
          [dto.kind]
        );
      }

      if (dto.id) {
        const upd = await query(
          `UPDATE document_template
           SET kind = $1,
               name = $2,
               page_size = COALESCE($3, page_size),
               orientation = COALESCE($4, orientation),
               layout = COALESCE($5::jsonb, layout),
               body_html = COALESCE($6, body_html),
               parameters = COALESCE($7::text[], parameters),
               is_default = COALESCE($8, is_default),
               is_active = COALESCE($9, is_active)
           WHERE id = $10 AND module_code = 'autonomous_exam'
           RETURNING id::text, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active`,
          [
            dto.kind,
            dto.name.trim(),
            dto.page_size || null,
            dto.orientation || null,
            dto.layout ? JSON.stringify(dto.layout) : null,
            dto.body_html ?? null,
            dto.parameters || null,
            dto.is_default ?? null,
            dto.is_active ?? null,
            Number(dto.id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'TEMPLATE_NOT_FOUND', message: 'Template not found' }, HttpStatus.NOT_FOUND);
        }
        await writeAuditInTx(query, user?.userId, 'autonomous_exam.document_template', dto.id, 'UPDATE', dto);
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
         )
         VALUES ('autonomous_exam', $1, $2, $3, $4, $5::jsonb, $6, $7::text[], $8, $9, $10)
         RETURNING id::text, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active`,
        [
          dto.kind,
          dto.name.trim(),
          dto.page_size || 'A4',
          dto.orientation || 'portrait',
          JSON.stringify(dto.layout || {}),
          dto.body_html || '<div>{{content_html}}</div>',
          dto.parameters || ['institute_name', 'content_html'],
          dto.is_default === true,
          dto.is_active !== false,
          user?.userId ? Number(user.userId) : null,
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.document_template', ins.rows[0].id, 'CREATE', dto);
      return ins.rows[0];
    });
  }

  async previewDocumentTemplate(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT * FROM document_template WHERE id = $1 AND module_code = 'autonomous_exam'`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'TEMPLATE_NOT_FOUND', message: 'Template not found' }, HttpStatus.NOT_FOUND);
      }
      const tmpl = res.rows[0];
      const instRes = await query(`SELECT name, code FROM institution LIMIT 1`);
      const sampleVars: Record<string, string> = {
        institute_name: instRes.rows[0]?.name || 'Campus ERP Autonomous College',
        institute_code: instRes.rows[0]?.code || 'DAIT',
        exam_session: 'Nov-Dec 2026 Regular End-Semester',
        semester_no: '1',
        student_name: 'Aarav Deshmukh',
        prn: 'PRN001001',
        admission_no: 'ADM-2026-0001',
        detention_remark: 'Eligible — Cleared Attendance & Fee Criteria',
        barcode: 'BC-DAIT-26-0001',
        dummy_no: 'DMY-DAIT-9001',
        course_code: 'CS101',
        course_title: 'Data Structures and Algorithms',
        receipt_no: 'EXF-DAIT-01001',
        paid_date: formatDdMmYyyy(new Date()) || '15/12/2026',
        amount: '1500.00',
        sgpa: '9.00',
        cgpa: '8.95',
        serial_no: 'GC-DAIT-26-05001',
        remarks: 'First Class with Distinction',
        content_html: '<p>Sample tabular output preview</p>',
      };
      return {
        id: String(tmpl.id),
        kind: tmpl.kind,
        name: tmpl.name,
        rendered_html: [
          interpolateHtml(tmpl.layout?.header_html, sampleVars),
          interpolateHtml(tmpl.body_html, sampleVars),
          interpolateHtml(tmpl.layout?.footer_html, sampleVars),
        ].join('\n'),
      };
    });
  }

  async deleteDocumentTemplate(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(
        `DELETE FROM document_template WHERE id = $1 AND module_code = 'autonomous_exam' RETURNING id::text`,
        [Number(id)]
      );
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'TEMPLATE_NOT_FOUND', message: 'Template not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id };
    });
  }

  async upsertAccessGrant(id: string | null, dto: UpsertAccessGrantDto, user: any) {
    if (!dto.user_id && !dto.role_id) {
      throw new HttpException(
        { title: 'Invalid Grant', code: 'USER_OR_ROLE_REQUIRED', message: 'Either user_id or role_id is required' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const upd = await query(
          `UPDATE access_grant
           SET screen = $1, user_id = $2, role_id = $3, scope = $4::jsonb,
               can_view = $5, can_add = $6, can_edit = $7, can_delete = $8
           WHERE id = $9 AND module_code = 'autonomous_exam'
           RETURNING id::text, screen, user_id::text, role_id::text, scope, can_view, can_add, can_edit, can_delete`,
          [
            dto.screen.trim(),
            dto.user_id ? Number(dto.user_id) : null,
            dto.role_id ? Number(dto.role_id) : null,
            JSON.stringify(dto.scope || {}),
            dto.can_view !== false,
            dto.can_add === true,
            dto.can_edit === true,
            dto.can_delete === true,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'ACCESS_GRANT_NOT_FOUND', message: 'Access grant not found' }, HttpStatus.NOT_FOUND);
        }
        return upd.rows[0];
      }
      const ins = await query(
        `INSERT INTO access_grant (
           module_code, screen, user_id, role_id, scope, can_view, can_add, can_edit, can_delete, granted_by
         )
         VALUES ('autonomous_exam', $1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9)
         RETURNING id::text, screen, user_id::text, role_id::text, scope, can_view, can_add, can_edit, can_delete`,
        [
          dto.screen.trim(),
          dto.user_id ? Number(dto.user_id) : null,
          dto.role_id ? Number(dto.role_id) : null,
          JSON.stringify(dto.scope || {}),
          dto.can_view !== false,
          dto.can_add === true,
          dto.can_edit === true,
          dto.can_delete === true,
          user?.userId ? Number(user.userId) : null,
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.access_grant', ins.rows[0].id, 'CREATE', dto);
      return ins.rows[0];
    });
  }

  async deleteAccessGrant(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(
        `DELETE FROM access_grant WHERE id = $1 AND module_code = 'autonomous_exam' RETURNING id::text`,
        [Number(id)]
      );
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'ACCESS_GRANT_NOT_FOUND', message: 'Access grant not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id };
    });
  }

  async upsertApproverConfig(id: string | null, dto: UpsertApproverConfigDto, user: any) {
    if (!dto.approver_user_id && !dto.approver_role_id) {
      throw new HttpException(
        { title: 'Approver Required', code: 'APPROVER_REQUIRED', message: 'approver_user_id or approver_role_id is required' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const upd = await query(
          `UPDATE approver_assignment
           SET subject_type = $1, level = $2, approver_user_id = $3, approver_role_id = $4, scope = $5::jsonb, is_active = $6
           WHERE id = $7 AND module_code = 'autonomous_exam'
           RETURNING id::text, subject_type, level, approver_user_id::text, approver_role_id::text, scope, is_active`,
          [
            dto.subject_type,
            dto.level ?? 1,
            dto.approver_user_id ? Number(dto.approver_user_id) : null,
            dto.approver_role_id ? Number(dto.approver_role_id) : null,
            JSON.stringify(dto.scope || {}),
            dto.is_active !== false,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'APPROVER_NOT_FOUND', message: 'Approver configuration not found' }, HttpStatus.NOT_FOUND);
        }
        return upd.rows[0];
      }
      const ins = await query(
        `INSERT INTO approver_assignment (module_code, subject_type, level, approver_user_id, approver_role_id, scope, is_active)
         VALUES ('autonomous_exam', $1, $2, $3, $4, $5::jsonb, $6)
         RETURNING id::text, subject_type, level, approver_user_id::text, approver_role_id::text, scope, is_active`,
        [
          dto.subject_type,
          dto.level ?? 1,
          dto.approver_user_id ? Number(dto.approver_user_id) : null,
          dto.approver_role_id ? Number(dto.approver_role_id) : null,
          JSON.stringify(dto.scope || {}),
          dto.is_active !== false,
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.approver_assignment', ins.rows[0].id, 'CREATE', dto);
      return ins.rows[0];
    });
  }

  async deleteApproverConfig(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(
        `DELETE FROM approver_assignment WHERE id = $1 AND module_code = 'autonomous_exam' RETURNING id::text`,
        [Number(id)]
      );
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'APPROVER_NOT_FOUND', message: 'Approver configuration not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id };
    });
  }
}
