import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { RubricsService } from './rubrics.service.js';
import {
  STUDENT_WORK_KINDS,
  RubricsEditTypeWeightageDto,
  RubricsEvaluateStudentDto,
  RubricsImportCsvDto,
  RubricsManageMembersDto,
  RubricsManageProjectRubricsDto,
  RubricsPrintDto,
  RubricsProjectBasicDetailsDto,
  RubricsUpsertProjectDto,
  RubricsUpsertScoreDto,
  RubricsUpsertWorkMemberDto,
} from './dto/rubrics.dto.js';

@Injectable()
export class RubricsProjectsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly core: RubricsService
  ) {}

  // =========================================================================
  // WEIGHTAGE & REFERENCE VALIDATION HELPERS
  // =========================================================================

  private async normalizeAndValidateWeightageInTx(
    query: any,
    rawWeightage: any,
    autoDistributeIfMissing = false
  ): Promise<{ rubrics: Array<{ rubric_id: string; weight_pct: number }>; notes?: string }> {
    if (!rawWeightage) {
      return { rubrics: [] };
    }

    const rawList: any[] = Array.isArray(rawWeightage)
      ? rawWeightage
      : Array.isArray(rawWeightage.rubrics)
      ? rawWeightage.rubrics
      : [];

    const notes =
      typeof rawWeightage === 'object' && !Array.isArray(rawWeightage) && rawWeightage.notes
        ? String(rawWeightage.notes)
        : undefined;

    if (rawList.length === 0) {
      return notes ? { rubrics: [], notes } : { rubrics: [] };
    }

    // Deduplicate rubric_ids preserving order
    const seen = new Set<string>();
    const deduped: any[] = [];
    for (const item of rawList) {
      const rid = String(item?.rubric_id ?? '').trim();
      if (!rid) continue;
      if (seen.has(rid)) continue;
      seen.add(rid);
      deduped.push({ rubric_id: rid, weight_pct: item?.weight_pct });
    }

    if (deduped.length === 0) {
      return notes ? { rubrics: [], notes } : { rubrics: [] };
    }

    // Verify all referenced rubrics exist in this tenant
    for (const item of deduped) {
      const check = await query(`SELECT id FROM rubric WHERE id = $1`, [Number(item.rubric_id)]);
      if (check.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Rubric Not Found',
            code: 'RUBRIC_NOT_FOUND',
            message: `Rubric '${item.rubric_id}' not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
    }

    const allMissingWeights = deduped.every(
      (x) => x.weight_pct === undefined || x.weight_pct === null || String(x.weight_pct).trim() === ''
    );

    if (allMissingWeights && autoDistributeIfMissing) {
      const count = BigInt(deduped.length);
      const base = 10000n / count;
      const remainder = 10000n % count;
      const distributed = deduped.map((x, idx) => {
        const hundredths = base + (BigInt(idx) < remainder ? 1n : 0n);
        return {
          rubric_id: x.rubric_id,
          weight_pct: Number(this.core.formatHundredths(hundredths)),
        };
      });
      return notes ? { rubrics: distributed, notes } : { rubrics: distributed };
    }

    let sumHundredths = 0n;
    const normalized: Array<{ rubric_id: string; weight_pct: number }> = [];
    for (const x of deduped) {
      const wHundredths = this.core.parseScaledHundredths(x.weight_pct ?? 0, 'weight_pct');
      if (wHundredths <= 0n || wHundredths > 10000n) {
        throw new HttpException(
          {
            title: 'Invalid Rubric Weightage',
            code: 'INVALID_RUBRIC_WEIGHTAGE',
            message: `Each attached rubric weight_pct must be between 0.01 and 100.00 (got '${x.weight_pct}').`,
          },
          HttpStatus.BAD_REQUEST
        );
      }
      sumHundredths += wHundredths;
      normalized.push({
        rubric_id: x.rubric_id,
        weight_pct: Number(this.core.formatHundredths(wHundredths)),
      });
    }

    if (sumHundredths !== 10000n) {
      throw new HttpException(
        {
          title: 'Rubric Weightage Must Total 100%',
          code: 'RUBRIC_WEIGHTAGE_MUST_TOTAL_100',
          message: `Attached rubric weightages must sum to 100.00% (currently ${this.core.formatHundredths(
            sumHundredths
          )}%).`,
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return notes ? { rubrics: normalized, notes } : { rubrics: normalized };
  }

  private async validateWorkReferencesInTx(
    query: any,
    refs: {
      offering_id?: string | number | null;
      guide_id?: string | number | null;
      project_type_id?: string | number | null;
      from_date?: string | null;
      to_date?: string | null;
    }
  ) {
    const offeringId =
      refs.offering_id !== null && refs.offering_id !== undefined && String(refs.offering_id).trim() !== ''
        ? Number(refs.offering_id)
        : null;
    if (offeringId !== null) {
      const c = await query(`SELECT id FROM course_offering WHERE id = $1`, [offeringId]);
      if (c.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${offeringId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
    }

    const guideId =
      refs.guide_id !== null && refs.guide_id !== undefined && String(refs.guide_id).trim() !== ''
        ? Number(refs.guide_id)
        : null;
    if (guideId !== null) {
      const g = await query(`SELECT id FROM employee WHERE id = $1`, [guideId]);
      if (g.rows.length === 0) {
        throw new HttpException(
          { title: 'Faculty Guide Not Found', code: 'GUIDE_NOT_FOUND', message: `Faculty guide '${guideId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
    }

    const projectTypeId =
      refs.project_type_id !== null &&
      refs.project_type_id !== undefined &&
      String(refs.project_type_id).trim() !== ''
        ? Number(refs.project_type_id)
        : null;
    if (projectTypeId !== null) {
      const pt = await query(
        `SELECT id FROM lookup_value WHERE id = $1 AND list_code = 'project_type'`,
        [projectTypeId]
      );
      if (pt.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Project Type Not Found',
            code: 'PROJECT_TYPE_NOT_FOUND',
            message: `Project type '${projectTypeId}' not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
    }

    const fromDate = this.core.toIsoDateOnly(refs.from_date);
    const toDate = this.core.toIsoDateOnly(refs.to_date);
    if (fromDate && toDate && toDate < fromDate) {
      throw new HttpException(
        {
          title: 'Invalid Project Date Range',
          code: 'INVALID_PROJECT_DATE_RANGE',
          message: `Project end date (${toDate}) cannot be earlier than start date (${fromDate}).`,
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return { offeringId, guideId, projectTypeId, fromDate, toDate };
  }

  // =========================================================================
  // EXACT DECIMAL WEIGHTED EVALUATION COMPUTATION ENGINE
  // =========================================================================

  private computeStudentEvaluationSummary(
    attachedRubrics: Array<{
      rubric: any;
      weight_pct: string;
    }>,
    studentScoresByCriterion: Map<string, { score: number; assessor_id: string | null; assessor_name: string | null }>
  ) {
    let totalCriteriaRequired = 0;
    let totalCriteriaScored = 0;
    let weightedSumTenThousandths = 0n; // pct (hundredths) * weight (hundredths) / 100
    let rawObtainedSum = 0;
    let rawMaxSumHundredths = 0n;

    const rubricBreakdowns = attachedRubrics.map(({ rubric, weight_pct }) => {
      const weightHundredths = this.core.parseScaledHundredths(weight_pct || '0');
      const maxLevelHundredths = this.core.parseScaledHundredths(rubric.max_level_score || '0');
      const criteria: any[] = rubric.criteria || [];
      const rubricMaxHundredths = maxLevelHundredths * BigInt(criteria.length);
      rawMaxSumHundredths += rubricMaxHundredths;

      let rubricObtainedInt = 0;
      let rubricScoredCount = 0;

      const criterionScores = criteria.map((c: any) => {
        totalCriteriaRequired++;
        const entry = studentScoresByCriterion.get(String(c.id));
        if (entry) {
          totalCriteriaScored++;
          rubricScoredCount++;
          rubricObtainedInt += Number(entry.score);
          rawObtainedSum += Number(entry.score);
        }
        return {
          criterion_id: String(c.id),
          title: c.title,
          category_type: c.category_type,
          pi_code: c.pi_code || null,
          po_code: c.po_code || null,
          max_score: rubric.max_level_score,
          score: entry ? entry.score : null,
          assessor_id: entry?.assessor_id || null,
          assessor_name: entry?.assessor_name || null,
        };
      });

      const obtainedHundredths = BigInt(rubricObtainedInt) * 100n;
      const rubricPctHundredths =
        rubricMaxHundredths > 0n
          ? (obtainedHundredths * 10000n + rubricMaxHundredths / 2n) / rubricMaxHundredths
          : 0n;

      // weighted contribution in hundredths = (rubricPctHundredths * weightHundredths) / 10000
      const weightedContribHundredths =
        (rubricPctHundredths * weightHundredths + 5000n) / 10000n;
      weightedSumTenThousandths += weightedContribHundredths;

      return {
        rubric_id: String(rubric.id),
        rubric_code: rubric.code,
        rubric_title: rubric.title,
        weight_pct: this.core.formatHundredths(weightHundredths),
        criteria_total: criteria.length,
        criteria_evaluated: rubricScoredCount,
        obtained_score: String(rubricObtainedInt),
        max_score: this.core.formatHundredths(rubricMaxHundredths),
        percentage: this.core.formatHundredths(rubricPctHundredths),
        weighted_score: this.core.formatHundredths(weightedContribHundredths),
        criteria_scores: criterionScores,
      };
    });

    // If a project has scores recorded even when no rubric_weightage was configured yet, fallback to raw average
    let overallWeightedPct = this.core.formatHundredths(weightedSumTenThousandths);
    if (attachedRubrics.length === 0 && studentScoresByCriterion.size > 0) {
      totalCriteriaScored = studentScoresByCriterion.size;
    }

    const evaluationStatus: 'evaluated' | 'partial' | 'pending' =
      totalCriteriaScored === 0
        ? 'pending'
        : totalCriteriaRequired > 0 && totalCriteriaScored >= totalCriteriaRequired
        ? 'evaluated'
        : totalCriteriaRequired === 0 && totalCriteriaScored > 0
        ? 'evaluated'
        : 'partial';

    return {
      evaluation_status: evaluationStatus,
      criteria_required: totalCriteriaRequired,
      criteria_evaluated: totalCriteriaScored,
      raw_obtained_score: String(rawObtainedSum),
      raw_max_score: this.core.formatHundredths(rawMaxSumHundredths),
      weighted_percentage: overallWeightedPct,
      rubric_breakdowns: rubricBreakdowns,
    };
  }

  // =========================================================================
  // 1. PROJECTS / STUDENT WORKS (student_work) & PROJECT DETAILS DASHBOARD
  // =========================================================================

  async getProjectInTx(query: any, id: string | number) {
    const res = await query(
      `SELECT
         sw.id::text,
         sw.kind,
         sw.title,
         sw.offering_id::text,
         sw.guide_id::text,
         sw.organisation,
         sw.from_date::text AS from_date_iso,
         sw.to_date::text AS to_date_iso,
         sw.project_type_id::text,
         sw.rubric_weightage,
         lv.code AS project_type_code,
         lv.label AS project_type_label,
         c.id::text AS course_id,
         c.code AS course_code,
         c.title AS course_title,
         d.id::text AS department_id,
         d.code AS department_code,
         d.name AS department_name,
         t.id::text AS term_id,
         t.name AS term_name,
         ay.label AS academic_year_label,
         sec.id::text AS section_id,
         sec.name AS section_name,
         emp.employee_code AS guide_code,
         CONCAT_WS(' ', gp.first_name, gp.last_name) AS guide_name
       FROM student_work sw
       LEFT JOIN lookup_value lv ON lv.id = sw.project_type_id
       LEFT JOIN course_offering co ON co.id = sw.offering_id
       LEFT JOIN course c ON c.id = co.course_id
       LEFT JOIN department d ON d.id = c.department_id
       LEFT JOIN term t ON t.id = co.term_id
       LEFT JOIN academic_year ay ON ay.id = t.academic_year_id
       LEFT JOIN section sec ON sec.id = co.section_id
       LEFT JOIN employee emp ON emp.id = sw.guide_id
       LEFT JOIN person gp ON gp.id = emp.person_id
       WHERE sw.id = $1`,
      [Number(id)]
    );

    if (res.rows.length === 0) {
      throw new HttpException(
        { title: 'Project Not Found', code: 'PROJECT_NOT_FOUND', message: `Project '${id}' not found.` },
        HttpStatus.NOT_FOUND
      );
    }
    const row = res.rows[0];

    // Resolve attached rubrics with full levels & criteria
    const rawRubricEntries: Array<{ rubric_id: string; weight_pct: number | string }> = Array.isArray(
      row.rubric_weightage?.rubrics
    )
      ? row.rubric_weightage.rubrics
      : [];

    const attachedRubrics: Array<{ rubric: any; weight_pct: string }> = [];
    let totalWeightHundredths = 0n;

    for (const entry of rawRubricEntries) {
      try {
        const fullRubric = await this.core.getRubricInTx(query, entry.rubric_id);
        const wStr = this.core.formatDecimal2(entry.weight_pct ?? 0);
        totalWeightHundredths += this.core.parseScaledHundredths(wStr);
        attachedRubrics.push({
          rubric: fullRubric,
          weight_pct: wStr,
        });
      } catch {
        // Ignore stale deleted rubric references
      }
    }

    // Fetch enrolled attendees (student_work_member)
    const membersRes = await query(
      `SELECT
         swm.work_id::text,
         swm.student_id::text,
         st.admission_no,
         st.roll_no,
         st.erp_id,
         st.prn,
         CONCAT_WS(' ', p.first_name, p.last_name) AS student_name,
         p.email AS student_email
       FROM student_work_member swm
       JOIN student st ON st.id = swm.student_id
       JOIN person p ON p.id = st.person_id
       WHERE swm.work_id = $1
       ORDER BY st.roll_no ASC NULLS LAST, st.admission_no ASC, st.id ASC`,
      [Number(id)]
    );

    // Fetch all rubric_score rows for this project
    const scoresRes = await query(
      `SELECT
         rs.work_id::text,
         rs.student_id::text,
         rs.criterion_id::text,
         rs.score,
         rs.assessor_id::text,
         CONCAT_WS(' ', ep.first_name, ep.last_name) AS assessor_name
       FROM rubric_score rs
       LEFT JOIN employee emp ON emp.id = rs.assessor_id
       LEFT JOIN person ep ON ep.id = emp.person_id
       WHERE rs.work_id = $1`,
      [Number(id)]
    );

    const scoresByStudent = new Map<
      string,
      Map<string, { score: number; assessor_id: string | null; assessor_name: string | null }>
    >();
    for (const sc of scoresRes.rows) {
      const sid = String(sc.student_id);
      if (!scoresByStudent.has(sid)) {
        scoresByStudent.set(sid, new Map());
      }
      scoresByStudent.get(sid)!.set(String(sc.criterion_id), {
        score: Number(sc.score),
        assessor_id: sc.assessor_id ? String(sc.assessor_id) : null,
        assessor_name: sc.assessor_name || null,
      });
    }

    let evaluatedCount = 0;
    let partialCount = 0;
    let pendingCount = 0;
    let sumWeightedHundredths = 0n;
    let scoredAttendeesForAvg = 0;

    const attendees = membersRes.rows.map((m: any, idx: number) => {
      const stuMap = scoresByStudent.get(String(m.student_id)) || new Map();
      const evalSummary = this.computeStudentEvaluationSummary(attachedRubrics, stuMap);

      if (evalSummary.evaluation_status === 'evaluated') evaluatedCount++;
      else if (evalSummary.evaluation_status === 'partial') partialCount++;
      else pendingCount++;

      if (evalSummary.criteria_evaluated > 0) {
        sumWeightedHundredths += this.core.parseScaledHundredths(evalSummary.weighted_percentage);
        scoredAttendeesForAvg++;
      }

      const assessorNames = Array.from(
        new Set(
          Array.from(stuMap.values())
            .map((v) => v.assessor_name)
            .filter(Boolean)
        )
      );

      return {
        ...m,
        position_index: idx + 1,
        prev_student_id: idx > 0 ? String(membersRes.rows[idx - 1].student_id) : null,
        next_student_id:
          idx < membersRes.rows.length - 1 ? String(membersRes.rows[idx + 1].student_id) : null,
        assessor_name: assessorNames.join(', ') || null,
        ...evalSummary,
      };
    });

    const avgWeightedHundredths =
      scoredAttendeesForAvg > 0
        ? (sumWeightedHundredths + BigInt(Math.floor(scoredAttendeesForAvg / 2))) /
          BigInt(scoredAttendeesForAvg)
        : 0n;

    return {
      id: row.id,
      kind: row.kind,
      title: row.title,
      offering_id: row.offering_id,
      course_id: row.course_id,
      course_code: row.course_code,
      course_title: row.course_title,
      department_id: row.department_id,
      department_code: row.department_code,
      department_name: row.department_name,
      term_id: row.term_id,
      term_name: row.term_name,
      academic_year_label: row.academic_year_label,
      section_id: row.section_id,
      section_name: row.section_name,
      guide_id: row.guide_id,
      guide_code: row.guide_code,
      guide_name: row.guide_name || null,
      organisation: row.organisation,
      from_date: row.from_date_iso,
      to_date: row.to_date_iso,
      from_date_display: this.core.formatDdMmYyyy(row.from_date_iso),
      to_date_display: this.core.formatDdMmYyyy(row.to_date_iso),
      project_type_id: row.project_type_id,
      project_type_code: row.project_type_code,
      project_type_label: row.project_type_label,
      rubric_weightage: row.rubric_weightage || { rubrics: [] },
      total_weight_pct: this.core.formatHundredths(totalWeightHundredths),
      attached_rubrics: attachedRubrics.map((ar) => ({
        ...ar.rubric,
        weight_pct: ar.weight_pct,
      })),
      attendees,
      dashboard_kpis: {
        attendees_count: attendees.length,
        attached_rubrics_count: attachedRubrics.length,
        total_weight_pct: this.core.formatHundredths(totalWeightHundredths),
        evaluated_students_count: evaluatedCount,
        partial_students_count: partialCount,
        pending_students_count: pendingCount,
        average_weighted_pct: this.core.formatHundredths(avgWeightedHundredths),
      },
    };
  }

  async getProject(id: string) {
    return this.tenantDb.execute(async ({ query }) => this.getProjectInTx(query, id));
  }

  async listProjects(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const conds: string[] = [];
      const params: any[] = [];

      if (q.kind && q.kind !== 'all') {
        params.push(String(q.kind));
        conds.push(`sw.kind = $${params.length}`);
      }
      if (q.project_type_id && q.project_type_id !== 'all') {
        params.push(Number(q.project_type_id));
        conds.push(`sw.project_type_id = $${params.length}`);
      }
      if (q.offering_id && q.offering_id !== 'all') {
        params.push(Number(q.offering_id));
        conds.push(`sw.offering_id = $${params.length}`);
      }
      if (q.department_id && q.department_id !== 'all') {
        params.push(Number(q.department_id));
        conds.push(`c.department_id = $${params.length}`);
      }
      if (q.term_id && q.term_id !== 'all') {
        params.push(Number(q.term_id));
        conds.push(`co.term_id = $${params.length}`);
      }
      if (q.guide_id && q.guide_id !== 'all') {
        params.push(Number(q.guide_id));
        conds.push(`sw.guide_id = $${params.length}`);
      }
      if (q.rubric_id && q.rubric_id !== 'all') {
        params.push(String(q.rubric_id));
        conds.push(
          `jsonb_typeof(sw.rubric_weightage->'rubrics') = 'array' AND EXISTS (
             SELECT 1 FROM jsonb_array_elements(sw.rubric_weightage->'rubrics') AS elem
             WHERE (elem->>'rubric_id') = $${params.length}
           )`
        );
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        const p = `$${params.length}`;
        conds.push(
          `(sw.title ILIKE ${p} OR COALESCE(sw.organisation, '') ILIKE ${p} OR COALESCE(lv.label, '') ILIKE ${p} OR COALESCE(c.code, '') ILIKE ${p} OR COALESCE(CONCAT_WS(' ', gp.first_name, gp.last_name), '') ILIKE ${p})`
        );
      }

      const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
      const sortMap: Record<string, string> = {
        title: 'sw.title',
        kind: 'sw.kind',
        from_date: 'sw.from_date',
        id: 'sw.id',
      };
      const sortCol = sortMap[String(q.sort_by || 'id')] || 'sw.id';
      const sortDir = String(q.sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

      const cntRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM student_work sw
         LEFT JOIN lookup_value lv ON lv.id = sw.project_type_id
         LEFT JOIN course_offering co ON co.id = sw.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN employee emp ON emp.id = sw.guide_id
         LEFT JOIN person gp ON gp.id = emp.person_id
         ${whereSql}`,
        params
      );
      const total = cntRes.rows[0]?.total || 0;

      const listRes = await query(
        `SELECT
           sw.id::text,
           sw.kind,
           sw.title,
           sw.offering_id::text,
           sw.guide_id::text,
           sw.organisation,
           sw.from_date::text AS from_date,
           sw.to_date::text AS to_date,
           sw.project_type_id::text,
           sw.rubric_weightage,
           lv.code AS project_type_code,
           lv.label AS project_type_label,
           c.code AS course_code,
           c.title AS course_title,
           d.code AS department_code,
           t.name AS term_name,
           ay.label AS academic_year_label,
           CONCAT_WS(' ', gp.first_name, gp.last_name) AS guide_name,
           (SELECT COUNT(*)::int FROM student_work_member swm WHERE swm.work_id = sw.id) AS attendees_count,
           (SELECT COUNT(DISTINCT rs.student_id)::int FROM rubric_score rs WHERE rs.work_id = sw.id) AS evaluated_students_count,
           COALESCE(
             (
               SELECT ROUND(
                 AVG(
                   CASE WHEN ml.max_score > 0 THEN (rs2.score::numeric * 100.0) / ml.max_score ELSE 0 END
                 ),
                 2
               )
               FROM rubric_score rs2
               JOIN rubric_criterion rc2 ON rc2.id = rs2.criterion_id
               LEFT JOIN LATERAL (
                 SELECT MAX(rl2.score) AS max_score FROM rubric_level rl2 WHERE rl2.rubric_id = rc2.rubric_id
               ) ml ON true
               WHERE rs2.work_id = sw.id
             ),
             0
           )::text AS average_score_pct
         FROM student_work sw
         LEFT JOIN lookup_value lv ON lv.id = sw.project_type_id
         LEFT JOIN course_offering co ON co.id = sw.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN department d ON d.id = c.department_id
         LEFT JOIN term t ON t.id = co.term_id
         LEFT JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN employee emp ON emp.id = sw.guide_id
         LEFT JOIN person gp ON gp.id = emp.person_id
         ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, sw.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      const data = listRes.rows.map((r: any) => {
        const rubArr = Array.isArray(r.rubric_weightage?.rubrics) ? r.rubric_weightage.rubrics : [];
        const attendeesCount = Number(r.attendees_count || 0);
        const evalCount = Number(r.evaluated_students_count || 0);
        const evalStatus =
          attendeesCount === 0 || evalCount === 0
            ? 'pending'
            : evalCount >= attendeesCount
            ? 'evaluated'
            : 'partial';
        return {
          ...r,
          from_date_display: this.core.formatDdMmYyyy(r.from_date),
          to_date_display: this.core.formatDdMmYyyy(r.to_date),
          attached_rubrics_count: rubArr.length,
          average_score_pct: this.core.formatDecimal2(r.average_score_pct, '0.00'),
          evaluation_status: evalStatus,
        };
      });

      return {
        data,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  private parsePagination(q: Record<string, any>) {
    return this.core.parsePagination(q);
  }

  async upsertProject(dto: RubricsUpsertProjectDto, id?: string) {
    const title = String(dto.title || '').trim();
    if (!title) {
      throw new HttpException(
        { title: 'Project Title Required', code: 'PROJECT_TITLE_REQUIRED', message: 'Project title cannot be empty.' },
        HttpStatus.BAD_REQUEST
      );
    }
    if (!(STUDENT_WORK_KINDS as readonly string[]).includes(dto.kind)) {
      throw new HttpException(
        {
          title: 'Invalid Project Kind',
          code: 'INVALID_PROJECT_KIND',
          message: `kind must be one of: ${STUDENT_WORK_KINDS.join(', ')}.`,
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const { offeringId, guideId, projectTypeId, fromDate, toDate } =
        await this.validateWorkReferencesInTx(query, dto);

      const normalizedWeightage =
        dto.rubric_weightage !== undefined
          ? await this.normalizeAndValidateWeightageInTx(query, dto.rubric_weightage, true)
          : undefined;

      let workId: string;
      if (id) {
        const cur = await query(`SELECT rubric_weightage FROM student_work WHERE id = $1`, [Number(id)]);
        if (cur.rows.length === 0) {
          throw new HttpException(
            { title: 'Project Not Found', code: 'PROJECT_NOT_FOUND', message: `Project '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        const finalWeightage =
          normalizedWeightage !== undefined ? normalizedWeightage : cur.rows[0].rubric_weightage || { rubrics: [] };

        await query(
          `UPDATE student_work
           SET kind = $1,
               title = $2,
               offering_id = $3,
               guide_id = $4,
               organisation = $5,
               from_date = $6::date,
               to_date = $7::date,
               project_type_id = $8,
               rubric_weightage = $9::jsonb
           WHERE id = $10`,
          [
            dto.kind,
            title,
            offeringId,
            guideId,
            dto.organisation?.trim() || null,
            fromDate,
            toDate,
            projectTypeId,
            JSON.stringify(finalWeightage),
            Number(id),
          ]
        );
        workId = String(id);
      } else {
        const ins = await query(
          `INSERT INTO student_work (
             kind, title, offering_id, guide_id, organisation,
             from_date, to_date, project_type_id, rubric_weightage
           )
           VALUES ($1, $2, $3, $4, $5, $6::date, $7::date, $8, $9::jsonb)
           RETURNING id::text`,
          [
            dto.kind,
            title,
            offeringId,
            guideId,
            dto.organisation?.trim() || null,
            fromDate,
            toDate,
            projectTypeId,
            JSON.stringify(normalizedWeightage || { rubrics: [] }),
          ]
        );
        workId = ins.rows[0].id;
      }

      if (Array.isArray(dto.student_ids) && dto.student_ids.length > 0) {
        for (const rawSid of dto.student_ids) {
          const stuCheck = await query(`SELECT id FROM student WHERE id = $1`, [Number(rawSid)]);
          if (stuCheck.rows.length > 0) {
            await query(
              `INSERT INTO student_work_member (work_id, student_id)
               VALUES ($1, $2)
               ON CONFLICT DO NOTHING`,
              [Number(workId), Number(rawSid)]
            );
          }
        }
      }

      return this.getProjectInTx(query, workId);
    });
  }

  async updateProjectBasicDetails(id: string, dto: RubricsProjectBasicDetailsDto) {
    const title = String(dto.title || '').trim();
    if (!title) {
      throw new HttpException(
        { title: 'Project Title Required', code: 'PROJECT_TITLE_REQUIRED', message: 'Project title cannot be empty.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id, kind FROM student_work WHERE id = $1`, [Number(id)]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Project Not Found', code: 'PROJECT_NOT_FOUND', message: `Project '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const { offeringId, guideId, fromDate, toDate } = await this.validateWorkReferencesInTx(query, dto);

      await query(
        `UPDATE student_work
         SET kind = $1,
             title = $2,
             offering_id = $3,
             guide_id = $4,
             organisation = $5,
             from_date = $6::date,
             to_date = $7::date
         WHERE id = $8`,
        [
          dto.kind || cur.rows[0].kind,
          title,
          offeringId,
          guideId,
          dto.organisation?.trim() || null,
          fromDate,
          toDate,
          Number(id),
        ]
      );

      return this.getProjectInTx(query, id);
    });
  }

  async manageProjectRubrics(id: string, dto: RubricsManageProjectRubricsDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id, rubric_weightage FROM student_work WHERE id = $1`, [Number(id)]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Project Not Found', code: 'PROJECT_NOT_FOUND', message: `Project '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const normalized = await this.normalizeAndValidateWeightageInTx(
        query,
        {
          rubrics: dto.rubrics || [],
          notes: dto.notes ?? cur.rows[0].rubric_weightage?.notes,
        },
        true
      );

      await query(`UPDATE student_work SET rubric_weightage = $1::jsonb WHERE id = $2`, [
        JSON.stringify(normalized),
        Number(id),
      ]);

      return this.getProjectInTx(query, id);
    });
  }

  async editProjectTypeAndWeightage(id: string, dto: RubricsEditTypeWeightageDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await query(
        `SELECT id, kind, project_type_id, rubric_weightage FROM student_work WHERE id = $1`,
        [Number(id)]
      );
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Project Not Found', code: 'PROJECT_NOT_FOUND', message: `Project '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      let projectTypeId: number | null = cur.rows[0].project_type_id
        ? Number(cur.rows[0].project_type_id)
        : null;
      if (dto.project_type_id !== undefined) {
        const validated = await this.validateWorkReferencesInTx(query, {
          project_type_id: dto.project_type_id,
        });
        projectTypeId = validated.projectTypeId;
      }

      let finalWeightage = cur.rows[0].rubric_weightage || { rubrics: [] };
      if (dto.rubrics !== undefined) {
        finalWeightage = await this.normalizeAndValidateWeightageInTx(
          query,
          { rubrics: dto.rubrics, notes: dto.notes ?? finalWeightage?.notes },
          false
        );
      } else if (dto.rubric_weightage !== undefined) {
        finalWeightage = await this.normalizeAndValidateWeightageInTx(query, dto.rubric_weightage, false);
      }

      await query(
        `UPDATE student_work
         SET kind = $1,
             project_type_id = $2,
             rubric_weightage = $3::jsonb
         WHERE id = $4`,
        [dto.kind || cur.rows[0].kind, projectTypeId, JSON.stringify(finalWeightage), Number(id)]
      );

      return this.getProjectInTx(query, id);
    });
  }

  async deleteProject(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(
        `DELETE FROM student_work WHERE id = $1 RETURNING id::text, title`,
        [Number(id)]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Project Not Found', code: 'PROJECT_NOT_FOUND', message: `Project '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: del.rows[0].id, title: del.rows[0].title };
    });
  }

  getProjectsImportTemplate(): string {
    return [
      'kind,title,project_type_code,offering_id,guide_employee_code,organisation,from_date,to_date,rubric_codes_weights',
      'project,"Smart Grid Load Forecasting & Edge Controller",capstone_major,1,,In-House Power Lab,2026-07-15,2026-11-30,"RUB-CAP-01:100"',
      'internship,"Cloud Security Audit & SIEM Pipeline",industrial_internship,1,,"CyberShield Technologies, Pune",2026-06-01,2026-08-15,""',
    ].join('\n');
  }

  async importProjectsCsv(dto: RubricsImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.core.ensureDefaultProjectTypesInTx(query);
      const { rows } = this.core.parseCsvWithHeaders(dto.csv);
      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNo = i + 2;
        const kind = (r.kind || 'project').trim().toLowerCase();
        if (!(STUDENT_WORK_KINDS as readonly string[]).includes(kind)) {
          errors.push({
            row: rowNo,
            field: 'kind',
            message: `Invalid kind '${r.kind}' (must be project, seminar, or internship).`,
          });
          continue;
        }
        const title = (r.title || '').trim();
        if (!title) {
          errors.push({ row: rowNo, field: 'title', message: 'title is required.' });
          continue;
        }

        let offeringId: number | null = null;
        const rawOff = r.offering_id || dto.offering_id;
        if (rawOff && String(rawOff).trim()) {
          const oc = await query(`SELECT id FROM course_offering WHERE id = $1`, [Number(rawOff)]);
          if (oc.rows.length === 0) {
            errors.push({ row: rowNo, field: 'offering_id', message: `Offering '${rawOff}' not found.` });
            continue;
          }
          offeringId = Number(rawOff);
        }

        let guideId: number | null = null;
        if (r.guide_employee_code && r.guide_employee_code.trim()) {
          const gc = await query(`SELECT id FROM employee WHERE lower(employee_code) = lower($1)`, [
            r.guide_employee_code.trim(),
          ]);
          if (gc.rows.length === 0) {
            errors.push({
              row: rowNo,
              field: 'guide_employee_code',
              message: `Employee '${r.guide_employee_code}' not found.`,
            });
            continue;
          }
          guideId = Number(gc.rows[0].id);
        }

        let projectTypeId: number | null = null;
        if (r.project_type_code && r.project_type_code.trim()) {
          const pt = await query(
            `SELECT id FROM lookup_value WHERE list_code = 'project_type' AND (lower(code) = lower($1) OR lower(label) = lower($1)) LIMIT 1`,
            [r.project_type_code.trim()]
          );
          if (pt.rows.length === 0) {
            errors.push({
              row: rowNo,
              field: 'project_type_code',
              message: `Project type '${r.project_type_code}' not found.`,
            });
            continue;
          }
          projectTypeId = Number(pt.rows[0].id);
        }

        const fromDate = this.core.toIsoDateOnly(r.from_date);
        const toDate = this.core.toIsoDateOnly(r.to_date);
        if (fromDate && toDate && toDate < fromDate) {
          errors.push({
            row: rowNo,
            field: 'to_date',
            message: `to_date (${toDate}) cannot be earlier than from_date (${fromDate}).`,
          });
          continue;
        }

        let weightageObj: any = { rubrics: [] };
        if (r.rubric_codes_weights && r.rubric_codes_weights.trim()) {
          const parts = r.rubric_codes_weights.split('|').map((s) => s.trim()).filter(Boolean);
          const entries: Array<{ rubric_id: string; weight_pct?: string }> = [];
          let rubErr = false;
          for (const part of parts) {
            const [rcode, rw] = part.split(':').map((s) => s.trim());
            const rRes = await query(`SELECT id::text FROM rubric WHERE lower(code) = lower($1)`, [rcode]);
            if (rRes.rows.length === 0) {
              errors.push({
                row: rowNo,
                field: 'rubric_codes_weights',
                message: `Rubric code '${rcode}' not found.`,
              });
              rubErr = true;
              break;
            }
            entries.push({ rubric_id: rRes.rows[0].id, weight_pct: rw });
          }
          if (rubErr) continue;
          try {
            weightageObj = await this.normalizeAndValidateWeightageInTx(query, { rubrics: entries }, true);
          } catch (err: any) {
            errors.push({
              row: rowNo,
              field: 'rubric_codes_weights',
              message: err?.response?.message || 'Invalid rubric weightages.',
            });
            continue;
          }
        }

        await query(
          `INSERT INTO student_work (
             kind, title, offering_id, guide_id, organisation,
             from_date, to_date, project_type_id, rubric_weightage
           )
           VALUES ($1, $2, $3, $4, $5, $6::date, $7::date, $8, $9::jsonb)`,
          [
            kind,
            title,
            offeringId,
            guideId,
            r.organisation?.trim() || null,
            fromDate,
            toDate,
            projectTypeId,
            JSON.stringify(weightageObj),
          ]
        );
        okRows++;
      }

      const jobId = await this.core.recordImportJobInTx(
        query,
        'student_work',
        dto.csv,
        rows.length,
        okRows,
        errors,
        user?.userId
      );
      return {
        import_job_id: jobId,
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
      };
    });
  }

  async exportProjectsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listProjects({ ...q, page: 1, limit: 250 });
    const lines = [
      'work_id,kind,project_type,title,course_code,term_name,guide_name,organisation,from_date,to_date,attached_rubrics_count,attendees_count,evaluated_students_count,evaluation_status,average_score_pct',
    ];
    for (const p of listed.data) {
      lines.push(
        [
          p.id,
          p.kind,
          p.project_type_label || '',
          p.title,
          p.course_code || '',
          p.term_name || '',
          p.guide_name || '',
          p.organisation || '',
          p.from_date_display || '',
          p.to_date_display || '',
          p.attached_rubrics_count,
          p.attendees_count,
          p.evaluated_students_count,
          p.evaluation_status,
          p.average_score_pct,
        ]
          .map((v) => this.core.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.core.recordExportJobInTx(
        query,
        'projects_register',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  // =========================================================================
  // 2. MANAGE ATTENDEES (student_work_member)
  // =========================================================================

  async listEligibleStudents(workId: string, q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const workRes = await query(
        `SELECT sw.id, sw.offering_id, co.section_id
         FROM student_work sw
         LEFT JOIN course_offering co ON co.id = sw.offering_id
         WHERE sw.id = $1`,
        [Number(workId)]
      );
      if (workRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Project Not Found', code: 'PROJECT_NOT_FOUND', message: `Project '${workId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const conds: string[] = [`st.status = 'active'`];
      const params: any[] = [Number(workId)];

      if (q.scope === 'section' && workRes.rows[0].section_id) {
        params.push(Number(workRes.rows[0].section_id));
        conds.push(
          `EXISTS (SELECT 1 FROM student_enrollment se WHERE se.student_id = st.id AND se.section_id = $${params.length})`
        );
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        const p = `$${params.length}`;
        conds.push(
          `(st.admission_no ILIKE ${p} OR COALESCE(st.roll_no, '') ILIKE ${p} OR COALESCE(st.erp_id, '') ILIKE ${p} OR COALESCE(st.prn, '') ILIKE ${p} OR CONCAT_WS(' ', pe.first_name, pe.last_name) ILIKE ${p})`
        );
      }

      const res = await query(
        `SELECT
           st.id::text,
           st.admission_no,
           st.roll_no,
           st.erp_id,
           st.prn,
           CONCAT_WS(' ', pe.first_name, pe.last_name) AS student_name,
           EXISTS (
             SELECT 1 FROM student_work_member swm WHERE swm.work_id = $1 AND swm.student_id = st.id
           ) AS is_enrolled
         FROM student st
         JOIN person pe ON pe.id = st.person_id
         WHERE ${conds.join(' AND ')}
         ORDER BY is_enrolled DESC, st.roll_no ASC NULLS LAST, st.admission_no ASC
         LIMIT 150`,
        params
      );

      return { data: res.rows, total: res.rows.length };
    });
  }

  async addProjectMembers(workId: string, dto: RubricsManageMembersDto) {
    if (!Array.isArray(dto.student_ids) || dto.student_ids.length === 0) {
      throw new HttpException(
        { title: 'Students Required', code: 'STUDENT_IDS_REQUIRED', message: 'Provide at least one student_id.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const workCheck = await query(`SELECT id FROM student_work WHERE id = $1`, [Number(workId)]);
      if (workCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Project Not Found', code: 'PROJECT_NOT_FOUND', message: `Project '${workId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      for (const rawSid of dto.student_ids) {
        const stuCheck = await query(`SELECT id FROM student WHERE id = $1`, [Number(rawSid)]);
        if (stuCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: `Student '${rawSid}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        await query(
          `INSERT INTO student_work_member (work_id, student_id)
           VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [Number(workId), Number(rawSid)]
        );
      }

      return this.getProjectInTx(query, workId);
    });
  }

  async removeProjectMember(workId: string, studentId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM rubric_score WHERE work_id = $1 AND student_id = $2`, [
        Number(workId),
        Number(studentId),
      ]);
      const del = await query(
        `DELETE FROM student_work_member WHERE work_id = $1 AND student_id = $2 RETURNING work_id::text`,
        [Number(workId), Number(studentId)]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Attendee Not Found',
            code: 'MEMBER_NOT_FOUND',
            message: `Student '${studentId}' is not enrolled in project '${workId}'.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      return this.getProjectInTx(query, workId);
    });
  }

  async listWorkMembers(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const conds: string[] = [];
      const params: any[] = [];

      if (q.work_id) {
        params.push(Number(q.work_id));
        conds.push(`swm.work_id = $${params.length}`);
      }
      if (q.student_id) {
        params.push(Number(q.student_id));
        conds.push(`swm.student_id = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        const p = `$${params.length}`;
        conds.push(
          `(sw.title ILIKE ${p} OR st.admission_no ILIKE ${p} OR CONCAT_WS(' ', pe.first_name, pe.last_name) ILIKE ${p})`
        );
      }

      const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
      const cntRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM student_work_member swm
         JOIN student_work sw ON sw.id = swm.work_id
         JOIN student st ON st.id = swm.student_id
         JOIN person pe ON pe.id = st.person_id
         ${whereSql}`,
        params
      );
      const total = cntRes.rows[0]?.total || 0;

      const res = await query(
        `SELECT
           swm.work_id::text,
           sw.title AS project_title,
           sw.kind,
           swm.student_id::text,
           st.admission_no,
           st.roll_no,
           st.erp_id,
           st.prn,
           CONCAT_WS(' ', pe.first_name, pe.last_name) AS student_name
         FROM student_work_member swm
         JOIN student_work sw ON sw.id = swm.work_id
         JOIN student st ON st.id = swm.student_id
         JOIN person pe ON pe.id = st.person_id
         ${whereSql}
         ORDER BY swm.work_id DESC, st.admission_no ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return {
        data: res.rows,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async createWorkMember(dto: RubricsUpsertWorkMemberDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const wCheck = await query(`SELECT id FROM student_work WHERE id = $1`, [Number(dto.work_id)]);
      if (wCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Project Not Found', code: 'PROJECT_NOT_FOUND', message: `Project '${dto.work_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const sCheck = await query(`SELECT id FROM student WHERE id = $1`, [Number(dto.student_id)]);
      if (sCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: `Student '${dto.student_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      await query(
        `INSERT INTO student_work_member (work_id, student_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [Number(dto.work_id), Number(dto.student_id)]
      );

      const res = await query(
        `SELECT swm.work_id::text, swm.student_id::text, st.admission_no, st.roll_no,
                CONCAT_WS(' ', pe.first_name, pe.last_name) AS student_name
         FROM student_work_member swm
         JOIN student st ON st.id = swm.student_id
         JOIN person pe ON pe.id = st.person_id
         WHERE swm.work_id = $1 AND swm.student_id = $2`,
        [Number(dto.work_id), Number(dto.student_id)]
      );
      return res.rows[0];
    });
  }

  async exportWorkMembersCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listWorkMembers({ ...q, page: 1, limit: 250 });
    const lines = ['work_id,project_title,kind,student_id,admission_no,roll_no,erp_id,prn,student_name'];
    for (const m of listed.data) {
      lines.push(
        [
          m.work_id,
          m.project_title,
          m.kind,
          m.student_id,
          m.admission_no,
          m.roll_no || '',
          m.erp_id || '',
          m.prn || '',
          m.student_name,
        ]
          .map((v) => this.core.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.core.recordExportJobInTx(
        query,
        'project_attendees_register',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  // =========================================================================
  // 3. EVALUATE STUDENTS & PERFORMANCE IMPORT/EXPORT ENHANCEMENT (rubric_score)
  // =========================================================================

  async evaluateStudentPerformance(workId: string, dto: RubricsEvaluateStudentDto, user?: any) {
    if (!Array.isArray(dto.scores) || dto.scores.length === 0) {
      throw new HttpException(
        {
          title: 'Evaluation Scores Required',
          code: 'RUBRIC_SCORES_REQUIRED',
          message: 'Provide at least one criterion score to evaluate student performance.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const project = await this.getProjectInTx(query, workId);
      const studentId = Number(dto.student_id);

      const memberEntry = project.attendees.find((a: any) => Number(a.student_id) === studentId);
      if (!memberEntry) {
        throw new HttpException(
          {
            title: 'Student Not Enrolled In Project',
            code: 'STUDENT_NOT_PROJECT_MEMBER',
            message: `Student '${dto.student_id}' is not an enrolled attendee of project '${project.title}'.`,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      let assessorId: number | null = null;
      if (dto.assessor_id) {
        const empCheck = await query(`SELECT id FROM employee WHERE id = $1`, [Number(dto.assessor_id)]);
        if (empCheck.rows.length > 0) assessorId = Number(dto.assessor_id);
      }
      if (!assessorId) {
        assessorId = (await this.core.resolveEmployeeForUserInTx(query, user)) || (project.guide_id ? Number(project.guide_id) : null);
      }

      const attachedRubricIds = new Set<string>(
        project.attached_rubrics.map((r: any) => String(r.id))
      );

      for (const item of dto.scores) {
        const critId = Number(item.criterion_id);
        const rawScore = Number(item.score);
        if (!Number.isInteger(rawScore) || rawScore < 0) {
          throw new HttpException(
            {
              title: 'Invalid Rubric Score',
              code: 'RUBRIC_SCORE_INVALID',
              message: `Score for criterion '${critId}' must be a non-negative integer (received '${item.score}').`,
            },
            HttpStatus.BAD_REQUEST
          );
        }

        const critRes = await query(
          `SELECT rc.id, rc.rubric_id::text, rc.scale,
                  COALESCE((SELECT MAX(rl.score) FROM rubric_level rl WHERE rl.rubric_id = rc.rubric_id), 0) AS max_level_score
           FROM rubric_criterion rc
           WHERE rc.id = $1`,
          [critId]
        );
        if (critRes.rows.length === 0) {
          throw new HttpException(
            { title: 'Criterion Not Found', code: 'CRITERION_NOT_FOUND', message: `Criterion '${critId}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }

        const critRow = critRes.rows[0];
        if (attachedRubricIds.size > 0 && !attachedRubricIds.has(String(critRow.rubric_id))) {
          throw new HttpException(
            {
              title: 'Criterion Not Attached To Project',
              code: 'CRITERION_RUBRIC_NOT_ATTACHED',
              message: `Criterion '${critId}' belongs to rubric '${critRow.rubric_id}', which is not attached to project '${project.title}'.`,
            },
            HttpStatus.BAD_REQUEST
          );
        }

        const maxScoreNum = Number(critRow.max_level_score || 0);
        if (maxScoreNum > 0 && rawScore > maxScoreNum) {
          throw new HttpException(
            {
              title: 'Score Exceeds Rubric Maximum',
              code: 'RUBRIC_SCORE_EXCEEDS_MAX',
              message: `Score ${rawScore} exceeds maximum score ${maxScoreNum} for criterion '${critId}'.`,
            },
            HttpStatus.BAD_REQUEST
          );
        }

        await query(
          `INSERT INTO rubric_score (work_id, student_id, criterion_id, score, assessor_id)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (work_id, student_id, criterion_id)
           DO UPDATE SET score = EXCLUDED.score, assessor_id = COALESCE(EXCLUDED.assessor_id, rubric_score.assessor_id)`,
          [Number(workId), studentId, critId, rawScore, assessorId]
        );
      }

      const updatedProject = await this.getProjectInTx(query, workId);
      const updatedAttendee = updatedProject.attendees.find(
        (a: any) => Number(a.student_id) === studentId
      );

      let navigateToStudentId = String(studentId);
      if (dto.navigate === 'previous' && updatedAttendee?.prev_student_id) {
        navigateToStudentId = updatedAttendee.prev_student_id;
      } else if (dto.navigate === 'next' && updatedAttendee?.next_student_id) {
        navigateToStudentId = updatedAttendee.next_student_id;
      }

      return {
        evaluated_student: updatedAttendee,
        navigate_requested: dto.navigate || 'stay',
        navigate_to_student_id: navigateToStudentId,
        project: updatedProject,
      };
    });
  }

  async listScores(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const conds: string[] = [];
      const params: any[] = [];

      if (q.work_id && q.work_id !== 'all') {
        params.push(Number(q.work_id));
        conds.push(`rs.work_id = $${params.length}`);
      }
      if (q.student_id && q.student_id !== 'all') {
        params.push(Number(q.student_id));
        conds.push(`rs.student_id = $${params.length}`);
      }
      if (q.rubric_id && q.rubric_id !== 'all') {
        params.push(Number(q.rubric_id));
        conds.push(`rc.rubric_id = $${params.length}`);
      }
      if (q.offering_id && q.offering_id !== 'all') {
        params.push(Number(q.offering_id));
        conds.push(`sw.offering_id = $${params.length}`);
      }
      if (q.project_type_id && q.project_type_id !== 'all') {
        params.push(Number(q.project_type_id));
        conds.push(`sw.project_type_id = $${params.length}`);
      }
      if (q.guide_id && q.guide_id !== 'all') {
        params.push(Number(q.guide_id));
        conds.push(`sw.guide_id = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        const p = `$${params.length}`;
        conds.push(
          `(sw.title ILIKE ${p} OR st.admission_no ILIKE ${p} OR CONCAT_WS(' ', sp.first_name, sp.last_name) ILIKE ${p} OR r.code ILIKE ${p} OR rc.title ILIKE ${p})`
        );
      }

      const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
      const cntRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM rubric_score rs
         JOIN student_work sw ON sw.id = rs.work_id
         JOIN student st ON st.id = rs.student_id
         JOIN person sp ON sp.id = st.person_id
         JOIN rubric_criterion rc ON rc.id = rs.criterion_id
         JOIN rubric r ON r.id = rc.rubric_id
         ${whereSql}`,
        params
      );
      const total = cntRes.rows[0]?.total || 0;

      const res = await query(
        `SELECT
           rs.work_id::text,
           sw.title AS project_title,
           sw.kind,
           lv.label AS project_type_label,
           c.code AS course_code,
           rs.student_id::text,
           st.admission_no,
           st.roll_no,
           CONCAT_WS(' ', sp.first_name, sp.last_name) AS student_name,
           rc.rubric_id::text,
           r.code AS rubric_code,
           r.title AS rubric_title,
           rs.criterion_id::text,
           rc.title AS criterion_title,
           pi.code AS pi_code,
           rs.score,
           COALESCE((SELECT MAX(rl.score) FROM rubric_level rl WHERE rl.rubric_id = r.id), 0)::text AS max_score,
           rs.assessor_id::text,
           CONCAT_WS(' ', ep.first_name, ep.last_name) AS assessor_name
         FROM rubric_score rs
         JOIN student_work sw ON sw.id = rs.work_id
         LEFT JOIN lookup_value lv ON lv.id = sw.project_type_id
         LEFT JOIN course_offering co ON co.id = sw.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         JOIN student st ON st.id = rs.student_id
         JOIN person sp ON sp.id = st.person_id
         JOIN rubric_criterion rc ON rc.id = rs.criterion_id
         LEFT JOIN performance_indicator pi ON pi.id = rc.pi_id
         JOIN rubric r ON r.id = rc.rubric_id
         LEFT JOIN employee emp ON emp.id = rs.assessor_id
         LEFT JOIN person ep ON ep.id = emp.person_id
         ${whereSql}
         ORDER BY rs.work_id DESC, st.admission_no ASC, rs.criterion_id ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return {
        data: res.rows,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async getScore(workId: string, studentId: string, criterionId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT
           rs.work_id::text,
           rs.student_id::text,
           rs.criterion_id::text,
           rs.score,
           rs.assessor_id::text,
           sw.title AS project_title,
           st.admission_no,
           CONCAT_WS(' ', sp.first_name, sp.last_name) AS student_name,
           rc.title AS criterion_title,
           r.code AS rubric_code
         FROM rubric_score rs
         JOIN student_work sw ON sw.id = rs.work_id
         JOIN student st ON st.id = rs.student_id
         JOIN person sp ON sp.id = st.person_id
         JOIN rubric_criterion rc ON rc.id = rs.criterion_id
         JOIN rubric r ON r.id = rc.rubric_id
         WHERE rs.work_id = $1 AND rs.student_id = $2 AND rs.criterion_id = $3`,
        [Number(workId), Number(studentId), Number(criterionId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Rubric Score Not Found', code: 'RUBRIC_SCORE_NOT_FOUND', message: 'Rubric score record not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async upsertScore(dto: RubricsUpsertScoreDto, user?: any) {
    await this.evaluateStudentPerformance(
      String(dto.work_id),
      {
        student_id: dto.student_id,
        scores: [{ criterion_id: dto.criterion_id, score: dto.score }],
        assessor_id: dto.assessor_id,
      },
      user
    );
    return this.getScore(String(dto.work_id), String(dto.student_id), String(dto.criterion_id));
  }

  async deleteScore(workId: string, studentId: string, criterionId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(
        `DELETE FROM rubric_score
         WHERE work_id = $1 AND student_id = $2 AND criterion_id = $3
         RETURNING work_id::text, student_id::text, criterion_id::text`,
        [Number(workId), Number(studentId), Number(criterionId)]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Rubric Score Not Found', code: 'RUBRIC_SCORE_NOT_FOUND', message: 'Rubric score record not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, ...del.rows[0] };
    });
  }

  /**
   * Rubrics Module – Performance Import & Export Enhancement:
   * Context-aware pre-populated template when work_id is supplied, or universal CSV template.
   */
  async getPerformanceImportTemplate(workId?: string): Promise<string> {
    if (!workId) {
      return [
        'work_id,admission_no,student_id,rubric_code,criterion_id,criterion_title,max_score,score',
        '1,ADM-2026-001,1,RUB-CAP-01,1,"Problem Formulation & PI Alignment",4,4',
        '1,ADM-2026-001,1,RUB-CAP-01,2,"System Architecture & Implementation",4,3',
      ].join('\n');
    }

    return this.tenantDb.execute(async ({ query }) => {
      const proj = await this.getProjectInTx(query, workId);
      const lines = [
        'work_id,project_title,admission_no,student_id,student_name,rubric_code,criterion_id,criterion_title,max_score,score',
      ];

      for (const att of proj.attendees) {
        for (const rb of att.rubric_breakdowns || []) {
          for (const cs of rb.criteria_scores || []) {
            lines.push(
              [
                proj.id,
                proj.title,
                att.admission_no,
                att.student_id,
                att.student_name,
                rb.rubric_code,
                cs.criterion_id,
                cs.title,
                cs.max_score,
                cs.score ?? '',
              ]
                .map((v) => this.core.escapeCsv(v))
                .join(',')
            );
          }
        }
      }

      return lines.join('\n');
    });
  }

  async importPerformanceScoresCsv(dto: RubricsImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const { rows } = this.core.parseCsvWithHeaders(dto.csv);
      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;
      const defaultAssessorId = await this.core.resolveEmployeeForUserInTx(query, user);

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNo = i + 2;

        const workIdNum = Number(r.work_id || dto.work_id || 0);
        if (!workIdNum) {
          errors.push({ row: rowNo, field: 'work_id', message: 'work_id is required.' });
          continue;
        }
        const wCheck = await query(`SELECT id, guide_id FROM student_work WHERE id = $1`, [workIdNum]);
        if (wCheck.rows.length === 0) {
          errors.push({ row: rowNo, field: 'work_id', message: `Project work '${workIdNum}' not found.` });
          continue;
        }

        // Resolve student by student_id or admission_no / erp_id
        let studentIdNum = Number(r.student_id || 0);
        if (!studentIdNum && r.admission_no && r.admission_no.trim()) {
          const stByAdm = await query(
            `SELECT id FROM student WHERE lower(admission_no) = lower($1) OR lower(COALESCE(erp_id, '')) = lower($1) LIMIT 1`,
            [r.admission_no.trim()]
          );
          if (stByAdm.rows[0]) studentIdNum = Number(stByAdm.rows[0].id);
        }
        if (!studentIdNum) {
          errors.push({
            row: rowNo,
            field: 'student_id',
            message: `Student could not be resolved from student_id '${r.student_id || ''}' or admission_no '${r.admission_no || ''}'.`,
          });
          continue;
        }

        const memCheck = await query(
          `SELECT 1 FROM student_work_member WHERE work_id = $1 AND student_id = $2`,
          [workIdNum, studentIdNum]
        );
        if (memCheck.rows.length === 0) {
          errors.push({
            row: rowNo,
            field: 'student_id',
            message: `Student '${r.admission_no || studentIdNum}' is not an enrolled attendee of project '${workIdNum}'.`,
          });
          continue;
        }

        // Resolve criterion by criterion_id or (rubric_code + criterion_title)
        let critIdNum = Number(r.criterion_id || 0);
        if (!critIdNum && r.rubric_code && r.criterion_title) {
          const cByTitle = await query(
            `SELECT rc.id
             FROM rubric_criterion rc
             JOIN rubric rb ON rb.id = rc.rubric_id
             WHERE lower(rb.code) = lower($1) AND lower(rc.title) = lower($2)
             LIMIT 1`,
            [r.rubric_code.trim(), r.criterion_title.trim()]
          );
          if (cByTitle.rows[0]) critIdNum = Number(cByTitle.rows[0].id);
        }
        if (!critIdNum) {
          errors.push({ row: rowNo, field: 'criterion_id', message: 'Valid criterion_id is required.' });
          continue;
        }

        const critInfo = await query(
          `SELECT rc.id,
                  COALESCE((SELECT MAX(rl.score) FROM rubric_level rl WHERE rl.rubric_id = rc.rubric_id), 0) AS max_score
           FROM rubric_criterion rc
           WHERE rc.id = $1`,
          [critIdNum]
        );
        if (critInfo.rows.length === 0) {
          errors.push({ row: rowNo, field: 'criterion_id', message: `Criterion '${critIdNum}' not found.` });
          continue;
        }

        const rawScoreStr = (r.score ?? '').trim();
        if (!rawScoreStr || !/^-?\d+$/.test(rawScoreStr)) {
          errors.push({
            row: rowNo,
            field: 'score',
            message: `Score '${r.score}' must be a valid integer.`,
          });
          continue;
        }
        const scoreVal = Number(rawScoreStr);
        const maxScoreVal = Number(critInfo.rows[0].max_score || 0);
        if (scoreVal < 0 || (maxScoreVal > 0 && scoreVal > maxScoreVal)) {
          errors.push({
            row: rowNo,
            field: 'score',
            message: `Score ${scoreVal} is outside valid range [0, ${maxScoreVal}] for criterion '${critIdNum}'.`,
          });
          continue;
        }

        const assessorId = defaultAssessorId || (wCheck.rows[0].guide_id ? Number(wCheck.rows[0].guide_id) : null);

        await query(
          `INSERT INTO rubric_score (work_id, student_id, criterion_id, score, assessor_id)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (work_id, student_id, criterion_id)
           DO UPDATE SET score = EXCLUDED.score, assessor_id = COALESCE(EXCLUDED.assessor_id, rubric_score.assessor_id)`,
          [workIdNum, studentIdNum, critIdNum, scoreVal, assessorId]
        );
        okRows++;
      }

      const jobId = await this.core.recordImportJobInTx(
        query,
        'rubric_score',
        dto.csv,
        rows.length,
        okRows,
        errors,
        user?.userId
      );

      return {
        import_job_id: jobId,
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
      };
    });
  }

  async exportPerformanceScoresCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listScores({ ...q, page: 1, limit: 250 });

    return this.tenantDb.execute(async ({ query }) => {
      // Cache project weighted totals per (work_id, student_id) for rich export columns
      const workCache = new Map<string, any>();
      const lines = [
        'work_id,project_title,kind,project_type,course_code,student_id,admission_no,roll_no,student_name,rubric_code,rubric_weight_pct,criterion_id,criterion_title,pi_code,score,max_score,criterion_pct,overall_project_weighted_pct,assessor_name',
      ];

      for (const row of listed.data) {
        if (!workCache.has(row.work_id)) {
          workCache.set(row.work_id, await this.getProjectInTx(query, row.work_id));
        }
        const proj = workCache.get(row.work_id);
        const att = proj?.attendees?.find((a: any) => String(a.student_id) === String(row.student_id));
        const rb = att?.rubric_breakdowns?.find(
          (b: any) => String(b.rubric_id) === String(row.rubric_id)
        );

        const maxHundredths = this.core.parseScaledHundredths(row.max_score || '0');
        const scoreHundredths = BigInt(Number(row.score || 0)) * 100n;
        const critPct =
          maxHundredths > 0n
            ? this.core.formatHundredths((scoreHundredths * 10000n + maxHundredths / 2n) / maxHundredths)
            : '0.00';

        lines.push(
          [
            row.work_id,
            row.project_title,
            row.kind,
            row.project_type_label || '',
            row.course_code || '',
            row.student_id,
            row.admission_no,
            row.roll_no || '',
            row.student_name,
            row.rubric_code,
            rb?.weight_pct || '100.00',
            row.criterion_id,
            row.criterion_title,
            row.pi_code || '',
            row.score,
            row.max_score,
            critPct,
            att?.weighted_percentage || critPct,
            row.assessor_name || '',
          ]
            .map((v) => this.core.escapeCsv(v))
            .join(',')
        );
      }

      const csv = lines.join('\n');
      const exp = await this.core.recordExportJobInTx(
        query,
        'rubrics_student_performance',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  // =========================================================================
  // 4. REPORTS: PROJECT LIST REPORT & PRINT PDF
  // =========================================================================

  async getProjectListReport(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const listed = await this.listProjects({ ...q, page: 1, limit: 250 });

      const rows: any[] = [];
      let totalAttendees = 0;
      let totalEvaluated = 0;
      let sumAvgHundredths = 0n;
      let projectsWithScores = 0;

      for (const item of listed.data) {
        const detail = await this.getProjectInTx(query, item.id);
        if (q.evaluation_status && q.evaluation_status !== 'all') {
          const computedStatus =
            detail.dashboard_kpis.attendees_count === 0 || detail.dashboard_kpis.evaluated_students_count === 0
              ? detail.dashboard_kpis.partial_students_count > 0
                ? 'partial'
                : 'pending'
              : detail.dashboard_kpis.evaluated_students_count >= detail.dashboard_kpis.attendees_count
              ? 'evaluated'
              : 'partial';
          if (computedStatus !== q.evaluation_status) {
            continue;
          }
        }

        totalAttendees += detail.dashboard_kpis.attendees_count;
        totalEvaluated += detail.dashboard_kpis.evaluated_students_count;

        const avgPctHundredths = this.core.parseScaledHundredths(
          detail.dashboard_kpis.average_weighted_pct || '0'
        );
        if (
          detail.dashboard_kpis.evaluated_students_count > 0 ||
          detail.dashboard_kpis.partial_students_count > 0
        ) {
          sumAvgHundredths += avgPctHundredths;
          projectsWithScores++;
        }

        const evaluationStatus =
          detail.dashboard_kpis.attendees_count === 0 ||
          (detail.dashboard_kpis.evaluated_students_count === 0 &&
            detail.dashboard_kpis.partial_students_count === 0)
            ? 'pending'
            : detail.dashboard_kpis.evaluated_students_count >= detail.dashboard_kpis.attendees_count
            ? 'evaluated'
            : 'partial';

        rows.push({
          work_id: detail.id,
          kind: detail.kind,
          project_type_id: detail.project_type_id,
          project_type_label: detail.project_type_label || 'Uncategorized',
          title: detail.title,
          course_code: detail.course_code || null,
          course_title: detail.course_title || null,
          department_code: detail.department_code || null,
          term_name: detail.term_name || null,
          academic_year_label: detail.academic_year_label || null,
          guide_name: detail.guide_name || null,
          organisation: detail.organisation || null,
          from_date: detail.from_date,
          to_date: detail.to_date,
          from_date_display: detail.from_date_display,
          to_date_display: detail.to_date_display,
          attached_rubrics_summary: detail.attached_rubrics
            .map((r: any) => `${r.code} (${r.weight_pct}%)`)
            .join(', '),
          attendees_summary: detail.attendees
            .map((a: any) => `${a.student_name} (${a.admission_no})`)
            .join('; '),
          attendees_count: detail.dashboard_kpis.attendees_count,
          evaluated_students_count: detail.dashboard_kpis.evaluated_students_count,
          partial_students_count: detail.dashboard_kpis.partial_students_count,
          pending_students_count: detail.dashboard_kpis.pending_students_count,
          evaluation_status: evaluationStatus,
          average_weighted_pct: detail.dashboard_kpis.average_weighted_pct,
        });
      }

      const overallAvg =
        projectsWithScores > 0
          ? this.core.formatHundredths(
              (sumAvgHundredths + BigInt(Math.floor(projectsWithScores / 2))) / BigInt(projectsWithScores)
            )
          : '0.00';

      return {
        summary: {
          total_projects: rows.length,
          total_attendees: totalAttendees,
          total_evaluated_students: totalEvaluated,
          overall_average_weighted_pct: overallAvg,
        },
        data: rows,
      };
    });
  }

  async exportProjectListReportCsv(q: Record<string, any> = {}, user?: any) {
    const report = await this.getProjectListReport(q);
    const lines = [
      'work_id,kind,project_type,title,department_code,course_code,term_name,guide_name,organisation,from_date,to_date,attached_rubrics,attendees_count,evaluated_students_count,evaluation_status,average_weighted_pct,attendees',
    ];
    for (const r of report.data) {
      lines.push(
        [
          r.work_id,
          r.kind,
          r.project_type_label,
          r.title,
          r.department_code || '',
          r.course_code || '',
          r.term_name || '',
          r.guide_name || '',
          r.organisation || '',
          r.from_date_display || '',
          r.to_date_display || '',
          r.attached_rubrics_summary,
          r.attendees_count,
          r.evaluated_students_count,
          r.evaluation_status,
          r.average_weighted_pct,
          r.attendees_summary,
        ]
          .map((v) => this.core.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.core.recordExportJobInTx(
        query,
        'project_list_report',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: report.data.length, csv };
    });
  }

  async printDocument(dto: RubricsPrintDto, user?: any) {
    const printType = dto.print_type || 'rubric_full';
    let reportTitle = '';
    let reportMeta = '';
    let summaryHtml = '';
    let contentHtml = '';

    if (printType === 'rubric_full') {
      let targetRubricId = dto.rubric_id ? String(dto.rubric_id) : '';
      if (!targetRubricId) {
        const listed = await this.core.listRubrics({ limit: 1 });
        if (listed.data[0]) targetRubricId = listed.data[0].id;
      }
      if (!targetRubricId) {
        throw new HttpException(
          { title: 'Rubric Not Found', code: 'RUBRIC_NOT_FOUND', message: 'No rubric available to print.' },
          HttpStatus.NOT_FOUND
        );
      }
      const rubric = await this.core.getRubric(targetRubricId);
      const built = this.core.buildRubricMatrixFullHtml(rubric);
      reportTitle = built.reportTitle;
      reportMeta = built.reportMeta;
      summaryHtml = built.summaryHtml;
      contentHtml = built.contentHtml;
    } else if (printType === 'project_evaluation') {
      let targetWorkId = dto.work_id ? String(dto.work_id) : '';
      if (!targetWorkId) {
        const listed = await this.listProjects({ limit: 1 });
        if (listed.data[0]) targetWorkId = listed.data[0].id;
      }
      if (!targetWorkId) {
        throw new HttpException(
          { title: 'Project Not Found', code: 'PROJECT_NOT_FOUND', message: 'No project available to print.' },
          HttpStatus.NOT_FOUND
        );
      }
      const proj = await this.getProject(targetWorkId);
      reportTitle = `Project Evaluation Dossier — ${this.core.escapeHtml(proj.title)}`;
      reportMeta = `Kind: ${this.core.escapeHtml(proj.kind)} | Type: ${this.core.escapeHtml(
        proj.project_type_label || 'N/A'
      )} | Course: ${this.core.escapeHtml(proj.course_code || 'N/A')} | Guide: ${this.core.escapeHtml(
        proj.guide_name || 'N/A'
      )} | Duration: ${this.core.escapeHtml(proj.from_date_display || 'N/A')} to ${this.core.escapeHtml(
        proj.to_date_display || 'N/A'
      )}`;
      summaryHtml = `<div><strong>Attached Rubrics &amp; Weightage:</strong> ${
        proj.attached_rubrics
          .map((r: any) => `${this.core.escapeHtml(r.code)} — ${this.core.escapeHtml(r.title)} (${this.core.escapeHtml(r.weight_pct)}%)`)
          .join(' | ') || 'None'
      } | <strong>Average Team Score:</strong> ${this.core.escapeHtml(
        proj.dashboard_kpis.average_weighted_pct
      )}%</div>`;

      const attRows = proj.attendees
        .map(
          (a: any) =>
            `<tr>
              <td style="border:1px solid #D5DBD7;padding:6px;">${this.core.escapeHtml(a.admission_no)}</td>
              <td style="border:1px solid #D5DBD7;padding:6px;">${this.core.escapeHtml(a.student_name)}</td>
              <td style="border:1px solid #D5DBD7;padding:6px;">${this.core.escapeHtml(a.evaluation_status)}</td>
              <td style="border:1px solid #D5DBD7;padding:6px;">${this.core.escapeHtml(a.raw_obtained_score)} / ${this.core.escapeHtml(a.raw_max_score)}</td>
              <td style="border:1px solid #D5DBD7;padding:6px;"><strong>${this.core.escapeHtml(a.weighted_percentage)}%</strong></td>
              <td style="border:1px solid #D5DBD7;padding:6px;">${this.core.escapeHtml(a.assessor_name || '-')}</td>
            </tr>`
        )
        .join('');

      const rubMatricesHtml = proj.attached_rubrics
        .map((r: any) => {
          const built = this.core.buildRubricMatrixFullHtml(r);
          return `<div style="margin-top:16px;"><h4 style="margin:4px 0;">${built.reportTitle} (Weightage: ${this.core.escapeHtml(
            r.weight_pct
          )}%)</h4>${built.contentHtml}</div>`;
        })
        .join('');

      contentHtml = `<table style="width:100%;border-collapse:collapse;font-size:12px;">
        <thead>
          <tr style="background:#F4F6F3;">
            <th style="border:1px solid #23362F;padding:6px;text-align:left;">Admission No</th>
            <th style="border:1px solid #23362F;padding:6px;text-align:left;">Student Name</th>
            <th style="border:1px solid #23362F;padding:6px;text-align:left;">Status</th>
            <th style="border:1px solid #23362F;padding:6px;text-align:left;">Raw Score</th>
            <th style="border:1px solid #23362F;padding:6px;text-align:left;">Weighted Score (%)</th>
            <th style="border:1px solid #23362F;padding:6px;text-align:left;">Assessor</th>
          </tr>
        </thead>
        <tbody>${attRows}</tbody>
      </table>${rubMatricesHtml}`;
    } else {
      const report = await this.getProjectListReport(dto.filters || {});
      reportTitle = 'Project List Report — Rubrics & Evaluated Student Works';
      reportMeta = `Projects: ${report.summary.total_projects} | Total Attendees: ${report.summary.total_attendees} | Evaluated Students: ${report.summary.total_evaluated_students} | Overall Average: ${report.summary.overall_average_weighted_pct}%`;
      summaryHtml = `<p style="font-size:12px;">Official Institution Project, Seminar &amp; Internship List Report</p>`;
      const trs = report.data
        .map(
          (r: any) =>
            `<tr>
              <td style="border:1px solid #D5DBD7;padding:6px;white-space:pre-wrap;word-break:break-word;">${this.core.escapeHtml(r.title)}</td>
              <td style="border:1px solid #D5DBD7;padding:6px;">${this.core.escapeHtml(r.kind)} / ${this.core.escapeHtml(r.project_type_label)}</td>
              <td style="border:1px solid #D5DBD7;padding:6px;">${this.core.escapeHtml(r.course_code || '-')}</td>
              <td style="border:1px solid #D5DBD7;padding:6px;">${this.core.escapeHtml(r.guide_name || '-')}</td>
              <td style="border:1px solid #D5DBD7;padding:6px;">${this.core.escapeHtml(r.from_date_display || '-')} – ${this.core.escapeHtml(r.to_date_display || '-')}</td>
              <td style="border:1px solid #D5DBD7;padding:6px;">${this.core.escapeHtml(r.attached_rubrics_summary || '-')}</td>
              <td style="border:1px solid #D5DBD7;padding:6px;">${r.evaluated_students_count} / ${r.attendees_count}</td>
              <td style="border:1px solid #D5DBD7;padding:6px;">${this.core.escapeHtml(r.average_weighted_pct)}%</td>
            </tr>`
        )
        .join('');
      contentHtml = `<table style="width:100%;border-collapse:collapse;font-size:11px;">
        <thead>
          <tr style="background:#F4F6F3;">
            <th style="border:1px solid #23362F;padding:6px;text-align:left;">Project Title</th>
            <th style="border:1px solid #23362F;padding:6px;text-align:left;">Kind / Type</th>
            <th style="border:1px solid #23362F;padding:6px;text-align:left;">Course</th>
            <th style="border:1px solid #23362F;padding:6px;text-align:left;">Guide</th>
            <th style="border:1px solid #23362F;padding:6px;text-align:left;">Duration</th>
            <th style="border:1px solid #23362F;padding:6px;text-align:left;">Rubrics</th>
            <th style="border:1px solid #23362F;padding:6px;text-align:left;">Evaluated</th>
            <th style="border:1px solid #23362F;padding:6px;text-align:left;">Avg %</th>
          </tr>
        </thead>
        <tbody>${trs}</tbody>
      </table>`;
    }

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      let tmpl = await this.core.ensureDefaultTemplatesInTx(query, uid);
      if (dto.template_id) {
        const tRes = await query(
          `SELECT * FROM document_template WHERE id = $1 AND module_code = 'rubrics'`,
          [Number(dto.template_id)]
        );
        if (tRes.rows[0]) tmpl = tRes.rows[0];
      }

      const instRes = await query(`SELECT code, name FROM institution WHERE id = app_current_institution()`);
      const vars = {
        institute_name: this.core.escapeHtml(instRes.rows[0]?.name || 'Campus ERP Institution'),
        institute_code: this.core.escapeHtml(instRes.rows[0]?.code || 'CAMPUS'),
        report_title: reportTitle,
        report_meta: reportMeta,
        summary_html: summaryHtml,
        content_html: contentHtml,
        printed_timestamp: this.core.formatIstDateTime(new Date()) || '',
      };

      const renderedHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="white-space:normal;word-break:break-word;overflow:visible;">${this.core.interpolate(
        tmpl.layout?.header_html || '',
        vars
      )}${this.core.interpolate(tmpl.body_html || '', vars)}${this.core.interpolate(
        tmpl.layout?.footer_html || '',
        vars
      )}</body></html>`;

      const pdfBuf = this.core.buildFullContentPdfBuffer(renderedHtml, tmpl.orientation || 'landscape');
      const exp = await this.core.recordExportJobInTx(
        query,
        `print_rubrics_${printType}`,
        'pdf',
        dto as any,
        pdfBuf,
        user?.userId
      );

      return {
        template_id: String(tmpl.id),
        template_name: tmpl.name,
        orientation: tmpl.orientation || 'landscape',
        print_type: printType,
        export_job_id: exp.export_job_id,
        file_id: exp.file_id,
        rendered_html: renderedHtml,
        pdf_base64: pdfBuf.toString('base64'),
      };
    });
  }
}
