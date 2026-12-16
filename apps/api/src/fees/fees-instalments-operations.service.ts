import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import { TenantDbService } from '../database/tenant-db.service.js';
import { FeesCoreService } from './fees-core.service.js';
import { FeesStructuresCollectService } from './fees-structures-collect.service.js';
import {
  CreateInstallmentTemplateDto,
  UpdateInstallmentTemplateDto,
  BulkToggleTemplatesDto,
  AssignStudentInstallmentsDto,
  UpdateStudentInstallmentDto,
  BulkUpdateInstallmentDateDto,
  CreateFineRuleDto,
  UpdateFineRuleDto,
  AssignDateRangeStudentFineDto,
  SendInstallmentRemindersDto,
  CreateGeneralReceiptDto,
  UpdateGeneralReceiptDto,
  CreateRazorpayOrderDto,
  VerifyRazorpayReturnDto,
  CreatePaymentRequestDto,
  DecidePaymentRequestDto,
  CreateOpeningBalanceDto,
  CreateOptionalFeeOfferDto,
  CreateFeeCategoryChangeDto,
  MigrateFeeCategoryChangeDto,
  ImportFeeCsvDto,
} from './dto/fees.dto.js';

@Injectable()
export class FeesInstalmentsOperationsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly core: FeesCoreService,
    private readonly structuresCollect: FeesStructuresCollectService
  ) {}

  // =========================================================================
  // 1. INSTALMENT TEMPLATES & STUDENT INSTALMENTS (V1/V2 + HEADWISE V2)
  // =========================================================================

  async listInstallmentTemplates(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const ayId = filters.academic_year_id && filters.academic_year_id !== 'all' ? Number(filters.academic_year_id) : null;
      const facility = filters.facility && filters.facility !== 'all' ? String(filters.facility) : null;
      const isHeadwise =
        filters.is_headwise === 'true' ? true : filters.is_headwise === 'false' ? false : null;
      const isActive =
        filters.is_active === 'true' ? true : filters.is_active === 'false' ? false : null;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;

      const res = await query(
        `SELECT it.*, ay.label AS academic_year_label,
                (SELECT COUNT(DISTINCT si.student_id)::int FROM student_installment si WHERE si.template_id = it.id) AS assigned_students_count
         FROM installment_template it
         LEFT JOIN academic_year ay ON ay.id = it.academic_year_id
         WHERE ($1::bigint IS NULL OR it.academic_year_id = $1)
           AND ($2::text IS NULL OR it.facility = $2)
           AND ($3::boolean IS NULL OR it.is_headwise = $3)
           AND ($4::boolean IS NULL OR it.is_active = $4)
           AND ($5::text IS NULL OR it.name ILIKE $5)
         ORDER BY it.id DESC`,
        [ayId, facility, isHeadwise, isActive, search]
      );

      const ids = res.rows.map((r: any) => Number(r.id));
      const linesByTmpl = new Map<number, any[]>();
      if (ids.length > 0) {
        const lRes = await query(
          `SELECT itl.*, fh.name AS fee_head_name
           FROM installment_template_line itl
           LEFT JOIN fee_head fh ON fh.id = itl.fee_head_id
           WHERE itl.template_id = ANY($1::bigint[])
           ORDER BY itl.seq ASC, itl.id ASC`,
          [ids]
        );
        for (const l of lRes.rows) {
          const tid = Number(l.template_id);
          const arr = linesByTmpl.get(tid) || [];
          arr.push({
            ...l,
            id: String(l.id),
            template_id: String(tid),
            fee_head_id: l.fee_head_id ? String(l.fee_head_id) : null,
            amount: l.amount !== null ? this.core.paiseToRupees(this.core.toPaise(l.amount)) : null,
            due_date_ist: this.core.formatIstDate(l.due_date),
          });
          linesByTmpl.set(tid, arr);
        }
      }

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          academic_year_id: String(r.academic_year_id),
          lines: linesByTmpl.get(Number(r.id)) || [],
        })),
        total: res.rows.length,
      };
    });
  }

  async createInstallmentTemplate(dto: CreateInstallmentTemplateDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO installment_template (academic_year_id, name, facility, is_headwise, is_active)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [
          Number(dto.academic_year_id),
          dto.name.trim(),
          dto.facility || 'academic',
          Boolean(dto.is_headwise),
          dto.is_active !== false,
        ]
      );
      const tid = Number(ins.rows[0].id);

      const insertedLines: any[] = [];
      for (const l of dto.lines || []) {
        const amtStr =
          l.amount !== undefined && l.amount !== null && String(l.amount).trim() !== ''
            ? this.core.paiseToRupees(this.core.assertValidMoneyPaise(l.amount, 'line.amount', false))
            : null;
        const pctStr =
          l.percent !== undefined && l.percent !== null && String(l.percent).trim() !== ''
            ? String(l.percent).trim()
            : null;

        if (!amtStr && !pctStr) {
          throw new HttpException(
            { title: 'Invalid Instalment Line', code: 'INSTALMENT_AMOUNT_OR_PERCENT_REQUIRED' },
            HttpStatus.UNPROCESSABLE_ENTITY
          );
        }

        const lIns = await query(
          `INSERT INTO installment_template_line (template_id, seq, due_date, amount, percent, fee_head_id)
           VALUES ($1, $2, $3::date, $4, $5, $6)
           RETURNING *`,
          [tid, Number(l.seq || 1), l.due_date, amtStr, pctStr, l.fee_head_id ? Number(l.fee_head_id) : null]
        );
        insertedLines.push({ ...lIns.rows[0], id: String(lIns.rows[0].id) });
      }

      return { ...ins.rows[0], id: String(tid), lines: insertedLines };
    });
  }

  async updateInstallmentTemplate(idRaw: string, dto: UpdateInstallmentTemplateDto) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE installment_template
         SET name = COALESCE($1, name),
             facility = COALESCE($2, facility),
             is_headwise = COALESCE($3, is_headwise),
             is_active = COALESCE($4, is_active)
         WHERE id = $5 RETURNING *`,
        [
          dto.name?.trim() || null,
          dto.facility || null,
          dto.is_headwise !== undefined ? dto.is_headwise : null,
          dto.is_active !== undefined ? dto.is_active : null,
          id,
        ]
      );
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }

      if (Array.isArray(dto.lines)) {
        await query(`DELETE FROM installment_template_line WHERE template_id = $1`, [id]);
        for (const l of dto.lines) {
          const amtStr =
            l.amount !== undefined && l.amount !== null && String(l.amount).trim() !== ''
              ? this.core.paiseToRupees(this.core.assertValidMoneyPaise(l.amount, 'line.amount', false))
              : null;
          const pctStr =
            l.percent !== undefined && l.percent !== null && String(l.percent).trim() !== ''
              ? String(l.percent).trim()
              : null;
          await query(
            `INSERT INTO installment_template_line (template_id, seq, due_date, amount, percent, fee_head_id)
             VALUES ($1, $2, $3::date, $4, $5, $6)`,
            [id, Number(l.seq || 1), l.due_date, amtStr, pctStr, l.fee_head_id ? Number(l.fee_head_id) : null]
          );
        }
      }

      return { ...upd.rows[0], id: String(id) };
    });
  }

  async bulkToggleInstallmentTemplates(dto: BulkToggleTemplatesDto) {
    const ids = (dto.template_ids || []).map(Number).filter((n) => Number.isFinite(n) && n > 0);
    return this.tenantDb.execute(async ({ query }) => {
      if (ids.length === 0) return { updated: 0 };
      const upd = await query(
        `UPDATE installment_template SET is_active = $1 WHERE id = ANY($2::bigint[]) RETURNING id`,
        [Boolean(dto.is_active), ids]
      );
      return { updated: upd.rows.length };
    });
  }

  async deleteInstallmentTemplate(idRaw: string) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE student_installment SET template_id = NULL WHERE template_id = $1`, [id]);
      await query(`UPDATE fine_rule SET template_id = NULL WHERE template_id = $1`, [id]);
      await query(`DELETE FROM installment_template_line WHERE template_id = $1`, [id]);
      const del = await query(`DELETE FROM installment_template WHERE id = $1 RETURNING id`, [id]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id: String(id) };
    });
  }

  async listStudentInstallments(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const facility = filters.facility && filters.facility !== 'all' ? String(filters.facility) : null;
      const status = filters.status && filters.status !== 'all' ? String(filters.status) : null;
      const stuId = filters.student_id ? Number(filters.student_id) : null;
      const tmplId = filters.template_id && filters.template_id !== 'all' ? Number(filters.template_id) : null;
      const headwiseOnly =
        filters.is_headwise === 'true' ? true : filters.is_headwise === 'false' ? false : null;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
      const page = Math.max(1, Number(filters.page) || 1);
      const limit = Math.min(250, Math.max(1, Number(filters.limit) || 100));
      const offset = (page - 1) * limit;

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM student_installment si
         JOIN student s ON s.id = si.student_id
         JOIN person p ON p.id = s.person_id
         WHERE ($1::text IS NULL OR si.facility = $1)
           AND ($2::text IS NULL OR si.status = $2)
           AND ($3::bigint IS NULL OR si.student_id = $3)
           AND ($4::bigint IS NULL OR si.template_id = $4)
           AND ($5::boolean IS NULL OR ($5 = true AND si.fee_head_id IS NOT NULL) OR ($5 = false AND si.fee_head_id IS NULL))
           AND ($6::text IS NULL OR COALESCE(s.admission_no, '') ILIKE $6 OR COALESCE(s.erp_id, '') ILIKE $6 OR TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ILIKE $6)`,
        [facility, status, stuId, tmplId, headwiseOnly, search]
      );

      const res = await query(
        `SELECT si.*,
                s.admission_no,
                s.erp_id,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                fh.name AS fee_head_name,
                it.name AS template_name
         FROM student_installment si
         JOIN student s ON s.id = si.student_id
         JOIN person p ON p.id = s.person_id
         LEFT JOIN fee_head fh ON fh.id = si.fee_head_id
         LEFT JOIN installment_template it ON it.id = si.template_id
         WHERE ($1::text IS NULL OR si.facility = $1)
           AND ($2::text IS NULL OR si.status = $2)
           AND ($3::bigint IS NULL OR si.student_id = $3)
           AND ($4::bigint IS NULL OR si.template_id = $4)
           AND ($5::boolean IS NULL OR ($5 = true AND si.fee_head_id IS NOT NULL) OR ($5 = false AND si.fee_head_id IS NULL))
           AND ($6::text IS NULL OR COALESCE(s.admission_no, '') ILIKE $6 OR COALESCE(s.erp_id, '') ILIKE $6 OR TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ILIKE $6)
         ORDER BY si.student_id ASC, si.facility ASC, si.seq ASC, si.due_date ASC
         LIMIT $7 OFFSET $8`,
        [facility, status, stuId, tmplId, headwiseOnly, search, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => {
          const amtP = this.core.toPaise(r.amount);
          const paidP = this.core.toPaise(r.paid_amount);
          return {
            ...r,
            id: String(r.id),
            student_id: String(r.student_id),
            invoice_id: r.invoice_id ? String(r.invoice_id) : null,
            template_id: r.template_id ? String(r.template_id) : null,
            fee_head_id: r.fee_head_id ? String(r.fee_head_id) : null,
            amount: this.core.paiseToRupees(amtP),
            paid_amount: this.core.paiseToRupees(paidP),
            balance: this.core.paiseToRupees(amtP > paidP ? amtP - paidP : 0n),
            due_date_ist: this.core.formatIstDate(r.due_date),
            last_reminded_at_ist: this.core.formatIstDateTime(r.last_reminded_at),
          };
        }),
        total: countRes.rows[0].total,
        page,
        limit,
      };
    });
  }

  /**
   * Supports Academic / Transport / Hostel / Other & Headwise Instalment assignment
   * in Amount, Percentage, Semester (50/50), or Template mode + Installment Round-Off Enhancement.
   */
  async assignStudentInstallments(dto: AssignStudentInstallmentsDto) {
    const studentIds = Array.from(
      new Set((dto.student_ids || []).map(Number).filter((n) => Number.isFinite(n) && n > 0))
    );
    if (studentIds.length === 0) {
      throw new HttpException({ title: 'Students Required', code: 'STUDENTS_REQUIRED' }, HttpStatus.BAD_REQUEST);
    }

    return this.tenantDb.execute(async ({ query }) => {
      let facility = dto.facility || 'academic';
      const templateId = dto.template_id ? Number(dto.template_id) : null;
      let scheduleLines: Array<{
        seq: number;
        due_date: string;
        amount?: string | number | null;
        percent?: string | number | null;
        fee_head_id?: number | null;
      }> = [];

      if (templateId) {
        const tRes = await query(`SELECT * FROM installment_template WHERE id = $1`, [templateId]);
        if (tRes.rows.length === 0) {
          throw new HttpException({ title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
        }
        facility = tRes.rows[0].facility;
        const lRes = await query(`SELECT * FROM installment_template_line WHERE template_id = $1 ORDER BY seq ASC, id ASC`, [
          templateId,
        ]);
        scheduleLines = lRes.rows.map((l: any) => ({
          seq: Number(l.seq),
          due_date: this.core.toIsoDate(l.due_date),
          amount: l.amount,
          percent: l.percent,
          fee_head_id: l.fee_head_id ? Number(l.fee_head_id) : null,
        }));
      } else if (Array.isArray(dto.schedule) && dto.schedule.length > 0) {
        scheduleLines = dto.schedule.map((s, idx) => ({
          seq: Number(s.seq || idx + 1),
          due_date: s.due_date,
          amount: s.amount,
          percent: s.percent,
          fee_head_id: s.fee_head_id ? Number(s.fee_head_id) : null,
        }));
      } else if (dto.mode === 'semester') {
        const d1 = new Date();
        const d2 = new Date(d1.getTime() + 120 * 86400000);
        scheduleLines = [
          { seq: 1, due_date: d1.toISOString().slice(0, 10), percent: '50.000' },
          { seq: 2, due_date: d2.toISOString().slice(0, 10), percent: '50.000' },
        ];
      }

      if (scheduleLines.length === 0) {
        throw new HttpException(
          { title: 'Schedule Required', code: 'INSTALMENT_SCHEDULE_REQUIRED', message: 'Provide template_id or schedule lines' },
          HttpStatus.BAD_REQUEST
        );
      }

      const roundOff = dto.round_off !== false;
      let createdCount = 0;

      for (const sid of studentIds) {
        // Resolve student's open invoice balance for this facility
        const invRes = await query(
          `SELECT fi.id, fi.balance
           FROM fee_invoice fi
           WHERE fi.student_id = $1
             AND fi.status IN ('open', 'partially_paid')
             AND ($2::bigint IS NULL OR fi.id = $2)
           ORDER BY fi.id DESC LIMIT 1`,
          [sid, dto.invoice_id ? Number(dto.invoice_id) : null]
        );
        const invoiceId = invRes.rows[0]?.id ? Number(invRes.rows[0].id) : null;
        let baseBalancePaise = invRes.rows[0] ? this.core.toPaise(invRes.rows[0].balance) : 0n;

        if (invoiceId) {
          const facLineRes = await query(
            `SELECT COALESCE(SUM(fil.amount - fil.concession), 0)::numeric(12,2)::text AS fac_total
             FROM fee_invoice_line fil
             JOIN fee_head fh ON fh.id = fil.fee_head_id
             WHERE fil.invoice_id = $1 AND fh.facility = $2`,
            [invoiceId, facility]
          );
          const facTotalP = this.core.toPaise(facLineRes.rows[0]?.fac_total);
          if (facTotalP > 0n && facTotalP < baseBalancePaise) {
            baseBalancePaise = facTotalP;
          }
        }

        // Remove unpaid prior installments for this student & facility before assigning new schedule
        await query(
          `DELETE FROM student_installment
           WHERE student_id = $1 AND facility = $2 AND paid_amount = 0`,
          [sid, facility]
        );

        const hasPct = scheduleLines.some((l) => l.percent !== undefined && l.percent !== null && !l.amount);
        let allocatedSoFarPaise = 0n;

        for (let idx = 0; idx < scheduleLines.length; idx++) {
          const line = scheduleLines[idx];
          let linePaise = 0n;

          if (line.amount !== undefined && line.amount !== null && String(line.amount).trim() !== '') {
            linePaise = this.core.assertValidMoneyPaise(line.amount, 'schedule.amount', false);
          } else if (line.percent !== undefined && line.percent !== null) {
            if (hasPct && idx === scheduleLines.length - 1 && baseBalancePaise > allocatedSoFarPaise) {
              // Exact remainder on final instalment so sum equals baseBalancePaise without 1-paisa drift!
              linePaise = baseBalancePaise - allocatedSoFarPaise;
            } else {
              const rawPctPaise = this.core.percentOfPaise(baseBalancePaise, line.percent);
              linePaise = roundOff ? this.core.roundPaiseToNearestRupee(rawPctPaise) : rawPctPaise;
            }
          }

          if (linePaise <= 0n && baseBalancePaise === 0n) {
            linePaise = 100000n; // fallback INR 1000.00 when student has no open invoice yet
          }
          allocatedSoFarPaise += linePaise;

          await query(
            `INSERT INTO student_installment (
               student_id, invoice_id, template_id, facility, seq, fee_head_id, due_date, amount, paid_amount, status
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8, 0, 'due')`,
            [
              sid,
              invoiceId,
              templateId,
              facility,
              line.seq,
              line.fee_head_id || null,
              line.due_date,
              this.core.paiseToRupees(linePaise),
            ]
          );
          createdCount++;
        }
      }

      return { assigned_students: studentIds.length, created_installments: createdCount };
    });
  }

  async updateStudentInstallment(idRaw: string, dto: UpdateStudentInstallmentDto) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const amtStr =
        dto.amount !== undefined
          ? this.core.paiseToRupees(this.core.assertValidMoneyPaise(dto.amount, 'amount', false))
          : null;
      const upd = await query(
        `UPDATE student_installment
         SET due_date = COALESCE($1::date, due_date),
             amount = COALESCE($2::numeric(12,2), amount),
             status = COALESCE($3, status)
         WHERE id = $4 RETURNING *`,
        [dto.due_date || null, amtStr, dto.status || null, id]
      );
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Instalment Not Found', code: 'INSTALMENT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async bulkUpdateInstallmentDueDate(dto: BulkUpdateInstallmentDateDto) {
    const ids = (dto.installment_ids || []).map(Number).filter((n) => Number.isFinite(n) && n > 0);
    return this.tenantDb.execute(async ({ query }) => {
      if (ids.length === 0) return { updated: 0 };
      const upd = await query(
        `UPDATE student_installment SET due_date = $1::date WHERE id = ANY($2::bigint[]) RETURNING id`,
        [dto.due_date, ids]
      );
      return { updated: upd.rows.length };
    });
  }

  async recalculateStudentInstallments(studentIdsRaw: Array<string | number>, facility?: string) {
    const sids = studentIdsRaw.map(Number).filter((n) => Number.isFinite(n) && n > 0);
    return this.tenantDb.execute(async ({ query }) => {
      let recalculated = 0;
      for (const sid of sids) {
        const invRes = await query(
          `SELECT COALESCE(SUM(balance), 0)::numeric(12,2)::text AS bal
           FROM fee_invoice WHERE student_id = $1 AND status IN ('open', 'partially_paid')`,
          [sid]
        );
        const totalOpenP = this.core.toPaise(invRes.rows[0].bal);
        const dueRes = await query(
          `SELECT * FROM student_installment
           WHERE student_id = $1 AND status = 'due' AND paid_amount = 0
             AND ($2::text IS NULL OR facility = $2)
           ORDER BY seq ASC, id ASC`,
          [sid, facility && facility !== 'all' ? facility : null]
        );
        const count = dueRes.rows.length;
        if (count === 0 || totalOpenP <= 0n) continue;

        const perRow = this.core.roundPaiseToNearestRupee(totalOpenP / BigInt(count));
        let acc = 0n;
        for (let i = 0; i < count; i++) {
          const rowP = i === count - 1 ? (totalOpenP > acc ? totalOpenP - acc : 0n) : perRow;
          acc += rowP;
          await query(`UPDATE student_installment SET amount = $1 WHERE id = $2`, [
            this.core.paiseToRupees(rowP),
            dueRes.rows[i].id,
          ]);
          recalculated++;
        }
      }
      return { recalculated };
    });
  }

  async deleteStudentInstallment(idRaw: string) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM student_installment WHERE id = $1 RETURNING id`, [id]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Instalment Not Found', code: 'INSTALMENT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id: String(id) };
    });
  }

  async deleteAllStudentInstallments(studentIdsRaw: Array<string | number>, facility?: string) {
    const sids = studentIdsRaw.map(Number).filter((n) => Number.isFinite(n) && n > 0);
    return this.tenantDb.execute(async ({ query }) => {
      if (sids.length === 0) return { deleted: 0 };
      const del = await query(
        `DELETE FROM student_installment
         WHERE student_id = ANY($1::bigint[])
           AND paid_amount = 0
           AND ($2::text IS NULL OR facility = $2)
         RETURNING id`,
        [sids, facility && facility !== 'all' ? facility : null]
      );
      return { deleted: del.rows.length };
    });
  }

  async exportStudentInstallments(filters: Record<string, any> = {}, user?: any) {
    const listed = await this.listStudentInstallments({ ...filters, limit: 1000 });
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['admission_no,student_name,facility,seq,fee_head_name,due_date_ist,amount,paid_amount,balance,status'];
      for (const i of listed.data) {
        lines.push(
          [
            this.core.escapeCsv(i.admission_no || ''),
            this.core.escapeCsv(i.student_name || ''),
            i.facility,
            i.seq,
            this.core.escapeCsv(i.fee_head_name || 'Consolidated'),
            this.core.escapeCsv(i.due_date_ist || ''),
            i.amount,
            i.paid_amount,
            i.balance,
            i.status,
          ].join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.core.recordExportJobInTx(query, 'student_installments_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, total: listed.data.length };
    });
  }

  // =========================================================================
  // 2. FINE RULES, DATE-RANGE FINES & REMINDER NOTIFICATIONS
  // =========================================================================

  async listFineRules() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT fr.*, fh.name AS fine_head_name, it.name AS template_name
         FROM fine_rule fr
         JOIN fee_head fh ON fh.id = fr.fine_head_id
         LEFT JOIN installment_template it ON it.id = fr.template_id
         ORDER BY fr.id DESC`
      );
      return { data: res.rows.map((r: any) => ({ ...r, id: String(r.id) })), total: res.rows.length };
    });
  }

  async createFineRule(dto: CreateFineRuleDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO fine_rule (fine_head_id, template_id, kind, config, is_active)
         VALUES ($1, $2, $3, $4::jsonb, $5)
         RETURNING *`,
        [
          Number(dto.fine_head_id),
          dto.template_id ? Number(dto.template_id) : null,
          dto.kind,
          JSON.stringify(dto.config || {}),
          dto.is_active !== false,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async updateFineRule(idRaw: string, dto: UpdateFineRuleDto) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE fine_rule
         SET kind = COALESCE($1, kind),
             config = COALESCE($2::jsonb, config),
             is_active = COALESCE($3, is_active)
         WHERE id = $4 RETURNING *`,
        [
          dto.kind || null,
          dto.config ? JSON.stringify(dto.config) : null,
          dto.is_active !== undefined ? dto.is_active : null,
          id,
        ]
      );
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Fine Rule Not Found', code: 'FINE_RULE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteFineRule(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM fine_rule WHERE id = $1 RETURNING id`, [Number(idRaw)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Fine Rule Not Found', code: 'FINE_RULE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  async listStudentFines(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const stuId = filters.student_id ? Number(filters.student_id) : null;
      const res = await query(
        `SELECT sf.*,
                s.admission_no,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                fh.name AS fine_head_name
         FROM student_fine sf
         JOIN student s ON s.id = sf.student_id
         JOIN person p ON p.id = s.person_id
         JOIN fee_head fh ON fh.id = sf.fine_head_id
         WHERE ($1::bigint IS NULL OR sf.student_id = $1)
         ORDER BY sf.id DESC`,
        [stuId]
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          amount: this.core.paiseToRupees(this.core.toPaise(r.amount)),
          from_date_ist: this.core.formatIstDate(r.from_date),
          to_date_ist: this.core.formatIstDate(r.to_date),
        })),
        total: res.rows.length,
      };
    });
  }

  async assignDateRangeStudentFine(dto: AssignDateRangeStudentFineDto) {
    const finePaise = this.core.assertValidMoneyPaise(dto.amount, 'amount', false);
    const fineStr = this.core.paiseToRupees(finePaise);
    return this.tenantDb.execute(async ({ query }) => {
      const invRes = await query(
        `SELECT id FROM fee_invoice WHERE student_id = $1 AND status IN ('open', 'partially_paid') ORDER BY id DESC LIMIT 1`,
        [Number(dto.student_id)]
      );
      let invoiceLineId: number | null = null;
      if (invRes.rows.length > 0) {
        const invId = Number(invRes.rows[0].id);
        const lIns = await query(
          `INSERT INTO fee_invoice_line (invoice_id, fee_head_id, amount, concession)
           VALUES ($1, $2, $3, 0) RETURNING id`,
          [invId, Number(dto.fine_head_id), fineStr]
        );
        invoiceLineId = Number(lIns.rows[0].id);
        await query(
          `UPDATE fee_invoice SET total = total + $1::numeric(12,2), balance = balance + $1::numeric(12,2) WHERE id = $2`,
          [fineStr, invId]
        );
      }

      const ins = await query(
        `INSERT INTO student_fine (student_id, fine_head_id, amount, from_date, to_date, reason, invoice_line_id, waived)
         VALUES ($1, $2, $3, $4::date, $5::date, $6, $7, false)
         RETURNING *`,
        [
          Number(dto.student_id),
          Number(dto.fine_head_id),
          fineStr,
          dto.from_date || null,
          dto.to_date || null,
          dto.reason?.trim() || 'Admin assigned date-range fine',
          invoiceLineId,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id), amount: fineStr };
    });
  }

  async waiveStudentFine(idRaw: string) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM student_fine WHERE id = $1 FOR UPDATE`, [id]);
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Fine Not Found', code: 'FINE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const sf = curRes.rows[0];
      if (!sf.waived && sf.invoice_line_id) {
        const lineRes = await query(`SELECT invoice_id, amount, concession FROM fee_invoice_line WHERE id = $1`, [
          sf.invoice_line_id,
        ]);
        if (lineRes.rows.length > 0) {
          const line = lineRes.rows[0];
          const waiveP = this.core.toPaise(line.amount) - this.core.toPaise(line.concession);
          if (waiveP > 0n) {
            await query(`UPDATE fee_invoice_line SET concession = amount WHERE id = $1`, [sf.invoice_line_id]);
            await query(
              `UPDATE fee_invoice SET balance = GREATEST(0, balance - $1::numeric(12,2)) WHERE id = $2`,
              [this.core.paiseToRupees(waiveP), line.invoice_id]
            );
          }
        }
      }
      const upd = await query(`UPDATE student_fine SET waived = true WHERE id = $1 RETURNING *`, [id]);
      return { ...upd.rows[0], id: String(id) };
    });
  }

  async sendInstallmentReminders(dto: SendInstallmentRemindersDto) {
    const ids = (dto.installment_ids || []).map(Number).filter((n) => Number.isFinite(n) && n > 0);
    return this.tenantDb.execute(async ({ query }) => {
      if (ids.length === 0) return { dispatched: 0 };
      const rowsRes = await query(
        `SELECT si.*,
                s.person_id,
                s.admission_no,
                p.email,
                p.phone,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                u.id AS app_user_id
         FROM student_installment si
         JOIN student s ON s.id = si.student_id
         JOIN person p ON p.id = s.person_id
         LEFT JOIN app_user u ON u.person_id = p.id
         WHERE si.id = ANY($1::bigint[])`,
        [ids]
      );

      let dispatched = 0;
      for (const row of rowsRes.rows) {
        const balStr = this.core.paiseToRupees(this.core.toPaise(row.amount) - this.core.toPaise(row.paid_amount));
        const dueStr = this.core.formatIstDate(row.due_date) || '';
        const text = `Campus ERP Fee Reminder: Instalment #${row.seq} (${row.facility}) of INR ${balStr} for ${row.student_name} is due on ${dueStr}.`;

        if (dto.channel === 'app_notification') {
          if (row.app_user_id) {
            await query(
              `INSERT INTO notification (user_id, title, body, link)
               VALUES ($1, $2, $3, '/student-fees')`,
              [row.app_user_id, 'Fee Instalment Due Reminder', text]
            );
            dispatched++;
          }
        } else {
          const ch = dto.channel === 'sms' ? 'sms' : 'email';
          const addr = ch === 'sms' ? row.phone || '+919999999999' : row.email || 'student@college.edu.in';
          await query(
            `INSERT INTO message (channel, to_person_id, to_address, body, status, provider_ref, sent_at)
             VALUES ($1, $2, $3, $4, 'sent', $5, now())`,
            [ch, row.person_id, addr, text, `${ch === 'sms' ? 'twilio' : 'resend'}_inst_${row.id}_${Date.now()}`]
          );
          dispatched++;
        }

        await query(`UPDATE student_installment SET last_reminded_at = now() WHERE id = $1`, [row.id]);
      }

      return { dispatched, channel: dto.channel };
    });
  }

  async listInstallmentNotifications() {
    return this.tenantDb.execute(async ({ query }) => {
      const msgRes = await query(
        `SELECT id, channel, to_address, body, status, sent_at
         FROM message
         WHERE body ILIKE '%Instalment%' OR body ILIKE '%Fee Receipt%'
         ORDER BY id DESC LIMIT 100`
      );
      const notifRes = await query(
        `SELECT id, user_id, title, body, created_at
         FROM notification
         WHERE link = '/student-fees' OR title ILIKE '%Fee%'
         ORDER BY id DESC LIMIT 100`
      );
      return {
        messages: msgRes.rows.map((m: any) => ({
          ...m,
          id: String(m.id),
          sent_at_ist: this.core.formatIstDateTime(m.sent_at),
        })),
        app_notifications: notifRes.rows.map((n: any) => ({
          ...n,
          id: String(n.id),
          created_at_ist: this.core.formatIstDateTime(n.created_at),
        })),
      };
    });
  }

  // =========================================================================
  // 3. GENERAL RECEIPTS V1 & V2 (general_receipt — Student, Employee, External)
  // =========================================================================

  async listGeneralReceipts(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const payerKind = filters.payer_kind && filters.payer_kind !== 'all' ? String(filters.payer_kind) : null;
      const purposeId = filters.purpose_id && filters.purpose_id !== 'all' ? Number(filters.purpose_id) : null;
      const includeInactive = filters.include_inactive === 'true' || filters.include_inactive === true;
      const onlyInactive = filters.only_inactive === 'true' || filters.only_inactive === true;
      const fromDate = filters.from_date ? String(filters.from_date).slice(0, 10) : null;
      const toDate = filters.to_date ? String(filters.to_date).slice(0, 10) : null;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
      const page = Math.max(1, Number(filters.page) || 1);
      const limit = Math.min(250, Math.max(1, Number(filters.limit) || 50));
      const offset = (page - 1) * limit;

      const res = await query(
        `SELECT gr.*,
                purp.label AS purpose_label,
                pm.label AS payment_mode_label,
                s.admission_no,
                st_lv.label AS student_type_label,
                u.username AS collected_by_username
         FROM general_receipt gr
         LEFT JOIN lookup_value purp ON purp.id = gr.purpose_id
         LEFT JOIN lookup_value pm ON pm.id = gr.payment_mode_id
         LEFT JOIN student s ON s.person_id = gr.payer_person_id
         LEFT JOIN lookup_value st_lv ON st_lv.id = s.student_type_id
         LEFT JOIN app_user u ON u.id = gr.collected_by
         WHERE ($1::text IS NULL OR gr.payer_kind = $1)
           AND ($2::bigint IS NULL OR gr.purpose_id = $2)
           AND ($3::boolean = true OR gr.is_active = true)
           AND ($4::boolean = false OR gr.is_active = false)
           AND ($5::date IS NULL OR gr.received_on >= $5::date)
           AND ($6::date IS NULL OR gr.received_on <= $6::date)
           AND ($7::text IS NULL OR gr.receipt_no ILIKE $7 OR gr.payer_name ILIKE $7)
         ORDER BY gr.received_on DESC, gr.id DESC
         LIMIT $8 OFFSET $9`,
        [payerKind, purposeId, includeInactive || onlyInactive, onlyInactive, fromDate, toDate, search, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          amount: this.core.paiseToRupees(this.core.toPaise(r.amount)),
          received_on_ist: this.core.formatIstDate(r.received_on),
        })),
        total: res.rows.length,
        page,
        limit,
      };
    });
  }

  async createGeneralReceipt(dto: CreateGeneralReceiptDto, user?: any) {
    const amountPaise = this.core.assertValidMoneyPaise(dto.amount, 'amount', false);
    if (amountPaise <= 0n) {
      throw new HttpException({ title: 'Invalid Amount', code: 'INVALID_GENERAL_RECEIPT_AMOUNT' }, HttpStatus.BAD_REQUEST);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const seriesAlloc = await this.core.allocateSeriesNumberInTx(query, {
        purpose: 'general_receipt',
        explicitSeriesId: dto.series_id ? Number(dto.series_id) : null,
      });

      const ins = await query(
        `INSERT INTO general_receipt (
           series_id, receipt_no, payer_kind, payer_person_id, payer_name,
           purpose_id, amount, payment_mode_id, received_on, remarks, collected_by, is_active
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9::date, CURRENT_DATE), $10, $11, true)
         RETURNING *`,
        [
          seriesAlloc.seriesId,
          seriesAlloc.formattedNo,
          dto.payer_kind,
          dto.payer_person_id ? Number(dto.payer_person_id) : null,
          dto.payer_name.trim(),
          dto.purpose_id ? Number(dto.purpose_id) : null,
          this.core.paiseToRupees(amountPaise),
          dto.payment_mode_id ? Number(dto.payment_mode_id) : null,
          dto.received_on || null,
          dto.remarks?.trim() || null,
          user?.userId ? Number(user.userId) : null,
        ]
      );

      return {
        ...ins.rows[0],
        id: String(ins.rows[0].id),
        amount: this.core.paiseToRupees(amountPaise),
        received_on_ist: this.core.formatIstDate(ins.rows[0].received_on),
      };
    });
  }

  async updateGeneralReceipt(idRaw: string, dto: UpdateGeneralReceiptDto) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const amtStr =
        dto.amount !== undefined
          ? this.core.paiseToRupees(this.core.assertValidMoneyPaise(dto.amount, 'amount', false))
          : null;
      const upd = await query(
        `UPDATE general_receipt
         SET payer_name = COALESCE($1, payer_name),
             purpose_id = COALESCE($2, purpose_id),
             amount = COALESCE($3::numeric(12,2), amount),
             payment_mode_id = COALESCE($4, payment_mode_id),
             received_on = COALESCE($5::date, received_on),
             remarks = COALESCE($6, remarks)
         WHERE id = $7 RETURNING *`,
        [
          dto.payer_name?.trim() || null,
          dto.purpose_id ? Number(dto.purpose_id) : null,
          amtStr,
          dto.payment_mode_id ? Number(dto.payment_mode_id) : null,
          dto.received_on || null,
          dto.remarks !== undefined ? dto.remarks : null,
          id,
        ]
      );
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'General Receipt Not Found', code: 'GENERAL_RECEIPT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return {
        ...upd.rows[0],
        id: String(id),
        received_on_ist: this.core.formatIstDate(upd.rows[0].received_on),
      };
    });
  }

  async deleteGeneralReceipt(idRaw: string) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(`UPDATE general_receipt SET is_active = false WHERE id = $1 RETURNING id, receipt_no`, [id]);
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'General Receipt Not Found', code: 'GENERAL_RECEIPT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deactivated: true, id: String(id), receipt_no: upd.rows[0].receipt_no };
    });
  }

  async exportGeneralReceipts(filters: Record<string, any> = {}, user?: any) {
    const listed = await this.listGeneralReceipts({ ...filters, limit: 1000 });
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['receipt_no,received_on_dd_mm_yyyy,payer_kind,payer_name,admission_no,student_type,purpose,payment_mode,amount,is_active,remarks'];
      for (const r of listed.data) {
        lines.push(
          [
            this.core.escapeCsv(r.receipt_no),
            this.core.escapeCsv(r.received_on_ist || ''),
            r.payer_kind,
            this.core.escapeCsv(r.payer_name),
            this.core.escapeCsv(r.admission_no || ''),
            this.core.escapeCsv(r.student_type_label || ''),
            this.core.escapeCsv(r.purpose_label || ''),
            this.core.escapeCsv(r.payment_mode_label || ''),
            r.amount,
            r.is_active,
            this.core.escapeCsv(r.remarks || ''),
          ].join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.core.recordExportJobInTx(query, 'general_receipts_excel_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, total: listed.data.length };
    });
  }

  // =========================================================================
  // 4. BUSINESS RULE 4: RAZORPAY ORDERS, SIGNATURE CHECK, IDEMPOTENT WEBHOOKS
  // =========================================================================

  private async getRazorpaySecretInTx(query: (sql: string, params?: any[]) => Promise<any>): Promise<string> {
    const cfg = await this.core.getGeneralConfigInTx(query);
    return cfg.razorpay_webhook_secret_ref || 'razorpay_webhook_secret_2026';
  }

  async createRazorpayOrderInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    dto: CreateRazorpayOrderDto
  ) {
    let studentId = dto.student_id ? Number(dto.student_id) : null;
    let invoiceId = dto.invoice_id ? Number(dto.invoice_id) : null;
    const installmentId = dto.installment_id ? Number(dto.installment_id) : null;
    let facility = (dto.facility || 'academic').toLowerCase();
    let orderPaise = dto.amount !== undefined ? this.core.assertValidMoneyPaise(dto.amount, 'amount', false) : 0n;

    if (installmentId) {
      const siRes = await query(`SELECT * FROM student_installment WHERE id = $1`, [installmentId]);
      if (siRes.rows.length === 0) {
        throw new HttpException({ title: 'Instalment Not Found', code: 'INSTALMENT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const si = siRes.rows[0];
      studentId = Number(si.student_id);
      if (!invoiceId && si.invoice_id) invoiceId = Number(si.invoice_id);
      facility = si.facility;
      if (orderPaise <= 0n) {
        const dueP = this.core.toPaise(si.amount) - this.core.toPaise(si.paid_amount);
        orderPaise = dueP > 0n ? dueP : 0n;
      }
    }

    if (invoiceId) {
      const invRes = await query(`SELECT * FROM fee_invoice WHERE id = $1`, [invoiceId]);
      if (invRes.rows.length === 0) {
        throw new HttpException({ title: 'Invoice Not Found', code: 'INVOICE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      studentId = Number(invRes.rows[0].student_id);
      if (orderPaise <= 0n) {
        orderPaise = this.core.toPaise(invRes.rows[0].balance);
      }
    } else if (studentId) {
      const invRes = await query(
        `SELECT id, balance FROM fee_invoice WHERE student_id = $1 AND status IN ('open', 'partially_paid') ORDER BY id ASC LIMIT 1`,
        [studentId]
      );
      if (invRes.rows.length > 0) {
        invoiceId = Number(invRes.rows[0].id);
        if (orderPaise <= 0n) {
          orderPaise = this.core.toPaise(invRes.rows[0].balance);
        }
      }
    }

    if (!studentId) {
      throw new HttpException({ title: 'Student Required', code: 'STUDENT_REQUIRED' }, HttpStatus.BAD_REQUEST);
    }

    // Add preview overdue fines at order creation so online checkout collects exact payable amount
    const dueFines = await this.core.computeDueFinesInTx(query, {
      studentId,
      invoiceId,
      installmentId,
      facility,
      persist: false,
    });
    if (!dto.amount && dueFines.totalFinePaise > 0n) {
      orderPaise += dueFines.totalFinePaise;
    }

    if (dto.use_previous_excess) {
      const wRes = await query(
        `SELECT COALESCE(SUM(amount), 0)::numeric(12,2)::text AS bal FROM student_wallet_entry WHERE student_id = $1`,
        [studentId]
      );
      const walletP = this.core.toPaise(wRes.rows[0].bal);
      if (walletP > 0n && !dto.amount) {
        orderPaise = orderPaise > walletP ? orderPaise - walletP : 0n;
      }
    }

    if (orderPaise <= 0n) {
      throw new HttpException(
        { title: 'Zero Order Amount', code: 'INVALID_GATEWAY_ORDER_AMOUNT', message: 'Online order amount must be positive' },
        HttpStatus.UNPROCESSABLE_ENTITY
      );
    }

    const accRes = await query(
      `SELECT id, public_config FROM integration_account
       WHERE kind = 'payment' AND is_active = true
       ORDER BY (institution_id IS NULL) ASC, id ASC LIMIT 1`
    );
    const accountId = accRes.rows[0]?.id ? Number(accRes.rows[0].id) : null;
    const keyId = accRes.rows[0]?.public_config?.key_id || 'rzp_test_campus_erp';

    const instId = this.tenantDb.institutionId;
    const providerOrderId = `order_rzp_${instId}_${Date.now()}_${Math.floor(Math.random() * 9000 + 1000)}`;
    const amountStr = this.core.paiseToRupees(orderPaise);

    const ins = await query(
      `INSERT INTO gateway_order (account_id, invoice_id, amount, provider_order_id, signature_verified, status)
       VALUES ($1, $2, $3, $4, false, 'created')
       RETURNING *`,
      [accountId, invoiceId, amountStr, providerOrderId]
    );

    await query(
      `INSERT INTO module_setting (module_code, key, value, updated_at)
       VALUES ('fees', $1, $2::jsonb, now())
       ON CONFLICT (institution_id, module_code, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [
        `order_meta:${providerOrderId}`,
        JSON.stringify({
          student_id: studentId,
          invoice_id: invoiceId,
          installment_id: installmentId,
          facility,
          use_previous_excess: Boolean(dto.use_previous_excess),
        }),
      ]
    );

    return {
      gateway_order: {
        ...ins.rows[0],
        id: String(ins.rows[0].id),
        invoice_id: invoiceId ? String(invoiceId) : null,
        amount: amountStr,
        amount_paise: Number(orderPaise),
      },
      checkout: {
        provider: 'razorpay',
        key_id: keyId,
        order_id: providerOrderId,
        amount_paise: Number(orderPaise),
        currency: 'INR',
      },
    };
  }

  async createRazorpayOrder(dto: CreateRazorpayOrderDto) {
    return this.tenantDb.execute(async ({ query }) => this.createRazorpayOrderInTx(query, dto));
  }

  /**
   * Business Rule 4: Verify HMAC-SHA256 signature on return -> marks signature_verified=true and status='attempted'.
   * Does NOT mark invoice paid or create payment; webhook is the sole source of truth!
   */
  async verifyRazorpayReturnSignature(dto: VerifyRazorpayReturnDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const secret = await this.getRazorpaySecretInTx(query);
      const expected = crypto
        .createHmac('sha256', secret)
        .update(`${dto.razorpay_order_id}|${dto.razorpay_payment_id}`)
        .digest('hex');

      const expectedBuf = Buffer.from(expected, 'utf8');
      const providedBuf = Buffer.from(dto.razorpay_signature || '', 'utf8');
      const isValid =
        expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);

      if (!isValid) {
        await query(
          `UPDATE gateway_order SET status = CASE WHEN status = 'paid' THEN 'paid' ELSE 'failed' END WHERE provider_order_id = $1`,
          [dto.razorpay_order_id]
        );
        throw new HttpException(
          { title: 'Invalid Razorpay Signature', code: 'INVALID_RAZORPAY_SIGNATURE' },
          HttpStatus.BAD_REQUEST
        );
      }

      const upd = await query(
        `UPDATE gateway_order
         SET provider_payment_id = COALESCE(provider_payment_id, $1),
             signature_verified = true,
             status = CASE WHEN status = 'paid' THEN 'paid' ELSE 'attempted' END
         WHERE provider_order_id = $2
         RETURNING *`,
        [dto.razorpay_payment_id, dto.razorpay_order_id]
      );
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Gateway Order Not Found', code: 'GATEWAY_ORDER_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }

      return {
        verified: true,
        awaiting_webhook_settlement: upd.rows[0].status !== 'paid',
        gateway_order: {
          ...upd.rows[0],
          id: String(upd.rows[0].id),
          amount: this.core.paiseToRupees(this.core.toPaise(upd.rows[0].amount)),
        },
      };
    });
  }

  /**
   * Business Rule 4: Razorpay Webhook is the source of truth & webhook_event is idempotent.
   */
  async handleRazorpayWebhook(payload: Record<string, any>, signatureHeader?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const secret = await this.getRazorpaySecretInTx(query);
      const rawJson = JSON.stringify(payload || {});
      const expectedSig = crypto.createHmac('sha256', secret).update(rawJson).digest('hex');

      const expBuf = Buffer.from(expectedSig, 'utf8');
      const gotBuf = Buffer.from((signatureHeader || '').trim(), 'utf8');
      if (expBuf.length !== gotBuf.length || !crypto.timingSafeEqual(expBuf, gotBuf)) {
        throw new HttpException(
          { title: 'Invalid Webhook Signature', code: 'INVALID_WEBHOOK_SIGNATURE' },
          HttpStatus.UNAUTHORIZED
        );
      }

      const eventId = String(payload.event_id || payload.id || '').trim();
      const eventType = String(payload.event || payload.event_type || 'payment.captured').trim();
      if (!eventId) {
        throw new HttpException({ title: 'Missing Event ID', code: 'WEBHOOK_EVENT_ID_REQUIRED' }, HttpStatus.BAD_REQUEST);
      }

      // Idempotency check on webhook_event (UNIQUE(provider, event_id))
      const existingEvt = await query(
        `SELECT id, processed_at FROM webhook_event WHERE provider = 'razorpay' AND event_id = $1 FOR UPDATE`,
        [eventId]
      );
      if (existingEvt.rows.length > 0 && existingEvt.rows[0].processed_at) {
        return {
          received: true,
          idempotent: true,
          already_processed: true,
          event_id: eventId,
        };
      }

      let webhookEventDbId: number;
      if (existingEvt.rows.length === 0) {
        const insEvt = await query(
          `INSERT INTO webhook_event (provider, event_id, event_type, payload, received_at)
           VALUES ('razorpay', $1, $2, $3::jsonb, now())
           RETURNING id`,
          [eventId, eventType, rawJson]
        );
        webhookEventDbId = Number(insEvt.rows[0].id);
      } else {
        webhookEventDbId = Number(existingEvt.rows[0].id);
      }

      const paymentEntity = payload?.payload?.payment?.entity || payload?.payment || {};
      const orderEntity = payload?.payload?.order?.entity || payload?.order || {};
      const providerOrderId = String(
        paymentEntity.order_id || orderEntity.id || payload.provider_order_id || ''
      ).trim();
      const providerPaymentId = String(
        paymentEntity.id || payload.provider_payment_id || `pay_rzp_${Date.now()}`
      ).trim();
      const methodRaw = String(paymentEntity.method || 'upi').toLowerCase();
      const mappedMode = ['card', 'upi', 'netbanking', 'emi'].includes(methodRaw) ? methodRaw : 'upi';

      if (!providerOrderId) {
        await query(`UPDATE webhook_event SET processed_at = now(), error = 'Missing order_id' WHERE id = $1`, [
          webhookEventDbId,
        ]);
        return { received: true, idempotent: false, skipped: true };
      }

      const ordRes = await query(`SELECT * FROM gateway_order WHERE provider_order_id = $1 FOR UPDATE`, [
        providerOrderId,
      ]);
      if (ordRes.rows.length === 0) {
        await query(`UPDATE webhook_event SET processed_at = now(), error = 'Unknown order' WHERE id = $1`, [
          webhookEventDbId,
        ]);
        throw new HttpException({ title: 'Gateway Order Not Found', code: 'GATEWAY_ORDER_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const ord = ordRes.rows[0];

      let bookedPayment: any = null;
      if (eventType === 'payment.captured' || eventType === 'order.paid') {
        if (ord.status !== 'paid' || !ord.payment_id) {
          const metaRes = await query(
            `SELECT value FROM module_setting WHERE module_code = 'fees' AND key = $1 LIMIT 1`,
            [`order_meta:${providerOrderId}`]
          );
          const meta = metaRes.rows[0]?.value || {};
          let studentId = meta.student_id ? Number(meta.student_id) : null;
          if (!studentId && ord.invoice_id) {
            const invStu = await query(`SELECT student_id FROM fee_invoice WHERE id = $1`, [ord.invoice_id]);
            studentId = invStu.rows[0]?.student_id ? Number(invStu.rows[0].student_id) : null;
          }
          if (!studentId) {
            throw new HttpException({ title: 'Order Student Missing', code: 'ORDER_STUDENT_MISSING' }, HttpStatus.UNPROCESSABLE_ENTITY);
          }

          const collected = await this.structuresCollect.collectPaymentInTx(
            query,
            {
              student_id: studentId,
              invoice_id: ord.invoice_id || undefined,
              installment_id: meta.installment_id || undefined,
              amount: this.core.paiseToRupees(this.core.toPaise(ord.amount)),
              mode: mappedMode,
              facility: meta.facility || 'academic',
              instrument_no: providerPaymentId,
              use_previous_excess: Boolean(meta.use_previous_excess),
            },
            undefined,
            { gatewayRef: providerPaymentId, bypassStaffRestriction: true }
          );
          bookedPayment = collected.payment;

          await query(
            `UPDATE gateway_order
             SET status = 'paid',
                 provider_payment_id = $1,
                 signature_verified = true,
                 payment_id = $2
             WHERE id = $3`,
            [providerPaymentId, Number(bookedPayment.id), ord.id]
          );
        }
      } else if (eventType === 'payment.failed') {
        await query(
          `UPDATE gateway_order SET status = CASE WHEN status = 'paid' THEN 'paid' ELSE 'failed' END WHERE id = $1`,
          [ord.id]
        );
      } else if (eventType === 'refund.processed') {
        await query(`UPDATE gateway_order SET status = 'refunded' WHERE id = $1`, [ord.id]);
      }

      await query(`UPDATE webhook_event SET processed_at = now() WHERE id = $1`, [webhookEventDbId]);

      // Explicit audit_log write for @Public() webhook endpoint
      await query(
        `INSERT INTO audit_log (action, entity, entity_id, diff)
         VALUES ($1, 'fees.gateway_order', $2, $3::jsonb)`,
        [
          `WEBHOOK_${eventType.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`,
          Number(ord.id),
          JSON.stringify({ event_id: eventId, provider_order_id: providerOrderId, payment_id: bookedPayment?.id || ord.payment_id }),
        ]
      );

      return {
        received: true,
        idempotent: false,
        event_id: eventId,
        order_status: eventType === 'payment.failed' ? 'failed' : 'paid',
        payment: bookedPayment,
      };
    });
  }

  async listOnlineTransactionLogs(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const status = filters.status && filters.status !== 'all' ? String(filters.status) : null;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
      const page = Math.max(1, Number(filters.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(filters.limit) || 50));
      const offset = (page - 1) * limit;

      const res = await query(
        `SELECT go.*,
                fi.invoice_no,
                s.admission_no,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS student_name,
                pay.receipt_no,
                EXISTS(
                  SELECT 1 FROM webhook_event we
                  WHERE we.provider = 'razorpay'
                    AND we.processed_at IS NOT NULL
                    AND we.payload::text LIKE '%' || go.provider_order_id || '%'
                ) AS webhook_reconciled
         FROM gateway_order go
         LEFT JOIN fee_invoice fi ON fi.id = go.invoice_id
         LEFT JOIN student s ON s.id = fi.student_id
         LEFT JOIN person p ON p.id = s.person_id
         LEFT JOIN payment pay ON pay.id = go.payment_id
         WHERE ($1::text IS NULL OR go.status = $1)
           AND ($2::text IS NULL OR go.provider_order_id ILIKE $2 OR COALESCE(go.provider_payment_id, '') ILIKE $2 OR COALESCE(s.admission_no, '') ILIKE $2 OR TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) ILIKE $2)
         ORDER BY go.id DESC
         LIMIT $3 OFFSET $4`,
        [status, search, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          amount: this.core.paiseToRupees(this.core.toPaise(r.amount)),
          created_at_ist: this.core.formatIstDateTime(r.created_at),
          checklist: {
            order_created: true,
            signature_verified: Boolean(r.signature_verified),
            webhook_reconciled: Boolean(r.webhook_reconciled || r.status === 'paid'),
            receipt_generated: Boolean(r.payment_id),
          },
        })),
        total: res.rows.length,
        page,
        limit,
      };
    });
  }

  async checkGatewayOrderStatus(idRaw: string) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT go.*, pay.receipt_no
         FROM gateway_order go
         LEFT JOIN payment pay ON pay.id = go.payment_id
         WHERE go.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException({ title: 'Gateway Order Not Found', code: 'GATEWAY_ORDER_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const r = res.rows[0];
      return {
        ...r,
        id: String(r.id),
        amount: this.core.paiseToRupees(this.core.toPaise(r.amount)),
        created_at_ist: this.core.formatIstDateTime(r.created_at),
      };
    });
  }

  async exportOnlineTransactionLogs(filters: Record<string, any> = {}, user?: any) {
    const listed = await this.listOnlineTransactionLogs({ ...filters, limit: 1000 });
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['provider_order_id,provider_payment_id,admission_no,student_name,amount,status,signature_verified,receipt_no,created_at_ist'];
      for (const l of listed.data) {
        lines.push(
          [
            l.provider_order_id,
            l.provider_payment_id || '',
            this.core.escapeCsv(l.admission_no || ''),
            this.core.escapeCsv(l.student_name || ''),
            l.amount,
            l.status,
            l.signature_verified,
            this.core.escapeCsv(l.receipt_no || ''),
            this.core.escapeCsv(l.created_at_ist || ''),
          ].join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.core.recordExportJobInTx(query, 'online_transaction_logs_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, total: listed.data.length };
    });
  }

  // =========================================================================
  // 5. PAYMENT REQUESTS, OPENING BALANCES, OPTIONAL FEES & CATEGORY CHANGE
  // =========================================================================

  async listPaymentRequests(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const status = filters.status && filters.status !== 'all' ? String(filters.status) : null;
      const stuId = filters.student_id ? Number(filters.student_id) : null;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;

      const res = await query(
        `SELECT pr.*,
                s.admission_no,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                si.seq AS installment_seq,
                si.facility AS installment_facility,
                pay.receipt_no,
                sf.file_name AS attachment_file_name
         FROM payment_request pr
         JOIN student s ON s.id = pr.student_id
         JOIN person p ON p.id = s.person_id
         LEFT JOIN student_installment si ON si.id = pr.installment_id
         LEFT JOIN payment pay ON pay.id = pr.payment_id
         LEFT JOIN stored_file sf ON sf.id = pr.file_id
         WHERE ($1::text IS NULL OR pr.status = $1)
           AND ($2::bigint IS NULL OR pr.student_id = $2)
           AND ($3::text IS NULL OR pr.reference_no ILIKE $3 OR COALESCE(s.admission_no, '') ILIKE $3 OR TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ILIKE $3)
         ORDER BY pr.id DESC`,
        [status, stuId, search]
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          student_id: String(r.student_id),
          amount: this.core.paiseToRupees(this.core.toPaise(r.amount)),
          paid_on_ist: this.core.formatIstDate(r.paid_on),
          verified_at_ist: this.core.formatIstDateTime(r.verified_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async createPaymentRequestInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    dto: CreatePaymentRequestDto,
    studentIdOverride?: number
  ) {
    const studentId = studentIdOverride || Number(dto.student_id);
    if (!studentId) {
      throw new HttpException({ title: 'Student Required', code: 'STUDENT_REQUIRED' }, HttpStatus.BAD_REQUEST);
    }
    const amtPaise = this.core.assertValidMoneyPaise(dto.amount, 'amount', false);
    if (amtPaise <= 0n) {
      throw new HttpException({ title: 'Invalid Amount', code: 'INVALID_PAYMENT_REQUEST_AMOUNT' }, HttpStatus.BAD_REQUEST);
    }

    const ins = await query(
      `INSERT INTO payment_request (
         student_id, installment_id, amount, mode, reference_no, paid_on, file_id, status
       )
       VALUES ($1, $2, $3, $4, $5, $6::date, $7, 'submitted')
       RETURNING *`,
      [
        studentId,
        dto.installment_id ? Number(dto.installment_id) : null,
        this.core.paiseToRupees(amtPaise),
        dto.mode,
        dto.reference_no.trim(),
        dto.paid_on,
        dto.file_id ? Number(dto.file_id) : null,
      ]
    );
    return {
      ...ins.rows[0],
      id: String(ins.rows[0].id),
      amount: this.core.paiseToRupees(amtPaise),
      paid_on_ist: this.core.formatIstDate(ins.rows[0].paid_on),
    };
  }

  async createPaymentRequest(dto: CreatePaymentRequestDto) {
    return this.tenantDb.execute(async ({ query }) => this.createPaymentRequestInTx(query, dto));
  }

  async decidePaymentRequest(idRaw: string, dto: DecidePaymentRequestDto, user?: any) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const prRes = await query(`SELECT * FROM payment_request WHERE id = $1 FOR UPDATE`, [id]);
      if (prRes.rows.length === 0) {
        throw new HttpException({ title: 'Payment Request Not Found', code: 'PAYMENT_REQUEST_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const pr = prRes.rows[0];
      if (pr.status !== 'submitted') {
        return { ...pr, id: String(pr.id), already_decided: true };
      }

      const uid = user?.userId ? Number(user.userId) : null;
      if (dto.decision === 'rejected') {
        const upd = await query(
          `UPDATE payment_request SET status = 'rejected', verified_by = $1, verified_at = now() WHERE id = $2 RETURNING *`,
          [uid, id]
        );
        return { ...upd.rows[0], id: String(id) };
      }

      let facility = 'academic';
      if (pr.installment_id) {
        const siRes = await query(`SELECT facility FROM student_installment WHERE id = $1`, [pr.installment_id]);
        if (siRes.rows[0]?.facility) facility = siRes.rows[0].facility;
      }

      const mappedPaymentMode =
        pr.mode === 'neft' || pr.mode === 'rtgs'
          ? 'bank_transfer'
          : pr.mode === 'upi_offline'
          ? 'upi'
          : pr.mode;

      const paidOnStr = this.core.toIsoDate(pr.paid_on);
      const collected = await this.structuresCollect.collectPaymentInTx(
        query,
        {
          student_id: pr.student_id,
          installment_id: pr.installment_id || undefined,
          amount: this.core.paiseToRupees(this.core.toPaise(pr.amount)),
          mode: mappedPaymentMode,
          facility,
          instrument_no: pr.reference_no,
          instrument_date: paidOnStr,
          receipt_date: paidOnStr,
        },
        user,
        { gatewayRef: pr.reference_no, bypassStaffRestriction: true }
      );

      const upd = await query(
        `UPDATE payment_request
         SET status = 'verified',
             payment_id = $1,
             verified_by = $2,
             verified_at = now()
         WHERE id = $3 RETURNING *`,
        [Number(collected.payment.id), uid, id]
      );

      return {
        payment_request: { ...upd.rows[0], id: String(id) },
        payment: collected.payment,
      };
    });
  }

  async exportPaymentRequests(filters: Record<string, any> = {}, user?: any) {
    const listed = await this.listPaymentRequests(filters);
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['id,admission_no,student_name,mode,reference_no,paid_on_ist,amount,status,receipt_no'];
      for (const r of listed.data) {
        lines.push(
          [
            r.id,
            this.core.escapeCsv(r.admission_no || ''),
            this.core.escapeCsv(r.student_name || ''),
            r.mode,
            this.core.escapeCsv(r.reference_no),
            this.core.escapeCsv(r.paid_on_ist || ''),
            r.amount,
            r.status,
            this.core.escapeCsv(r.receipt_no || ''),
          ].join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.core.recordExportJobInTx(query, 'payment_requests_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, total: listed.data.length };
    });
  }

  // Opening Balances (opening_balance)
  async listOpeningBalances(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const ayId = filters.academic_year_id && filters.academic_year_id !== 'all' ? Number(filters.academic_year_id) : null;
      const kind = filters.kind && filters.kind !== 'all' ? String(filters.kind) : null;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;

      const res = await query(
        `SELECT ob.*,
                s.admission_no,
                s.grn_no,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                ay.label AS academic_year_label
         FROM opening_balance ob
         JOIN student s ON s.id = ob.student_id
         JOIN person p ON p.id = s.person_id
         LEFT JOIN academic_year ay ON ay.id = ob.academic_year_id
         WHERE ($1::bigint IS NULL OR ob.academic_year_id = $1)
           AND ($2::text IS NULL OR ob.kind = $2)
           AND ($3::text IS NULL OR COALESCE(s.admission_no, '') ILIKE $3 OR TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ILIKE $3)
         ORDER BY ob.id DESC`,
        [ayId, kind, search]
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          amount: this.core.paiseToRupees(this.core.toPaise(r.amount)),
        })),
        total: res.rows.length,
      };
    });
  }

  private async upsertOpeningBalanceInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    dto: CreateOpeningBalanceDto,
    importJobId?: number | null
  ) {
    const studentId = Number(dto.student_id);
    const ayId = Number(dto.academic_year_id);
    const amtPaise = this.core.assertValidMoneyPaise(dto.amount, 'amount', false);
    const amtStr = this.core.paiseToRupees(amtPaise);

    const prevRes = await query(
      `SELECT id, amount FROM opening_balance WHERE student_id = $1 AND academic_year_id = $2 AND kind = $3`,
      [studentId, ayId, dto.kind]
    );
    const prevPaise = prevRes.rows[0] ? this.core.toPaise(prevRes.rows[0].amount) : 0n;

    const ins = await query(
      `INSERT INTO opening_balance (student_id, academic_year_id, kind, amount, import_job_id)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (student_id, academic_year_id, kind)
       DO UPDATE SET amount = EXCLUDED.amount, import_job_id = COALESCE(EXCLUDED.import_job_id, opening_balance.import_job_id)
       RETURNING *`,
      [studentId, ayId, dto.kind, amtStr, importJobId || null]
    );

    if (dto.kind === 'excess') {
      const deltaPaise = amtPaise - prevPaise;
      if (deltaPaise !== 0n) {
        await query(
          `INSERT INTO student_wallet_entry (student_id, amount, source, remarks)
           VALUES ($1, $2, 'opening_excess', $3)`,
          [studentId, this.core.paiseToRupees(deltaPaise), `Opening excess balance for Academic Year #${ayId}`]
        );
      }
    } else if (dto.kind === 'due' && amtPaise > 0n) {
      let headRes = await query(`SELECT id FROM fee_head WHERE head_type = 'fee' ORDER BY sort_order ASC, id ASC LIMIT 1`);
      if (headRes.rows.length === 0) {
        headRes = await query(
          `INSERT INTO fee_head (name, head_type, facility, sort_order) VALUES ('Opening Balance Arrears', 'fee', 'academic', 1) RETURNING id`
        );
      }
      const headId = Number(headRes.rows[0].id);
      const invNo = `OPEN-${this.tenantDb.institutionId}-${studentId}-${ayId}`;
      const existingInv = await query(`SELECT id FROM fee_invoice WHERE invoice_no = $1`, [invNo]);
      if (existingInv.rows.length === 0) {
        const invIns = await query(
          `INSERT INTO fee_invoice (invoice_no, student_id, academic_year_id, issued_on, total, balance, status)
           VALUES ($1, $2, $3, CURRENT_DATE, $4, $4, 'open') RETURNING id`,
          [invNo, studentId, ayId, amtStr]
        );
        await query(
          `INSERT INTO fee_invoice_line (invoice_id, fee_head_id, amount, concession) VALUES ($1, $2, $3, 0)`,
          [invIns.rows[0].id, headId, amtStr]
        );
      }
    }

    return { ...ins.rows[0], id: String(ins.rows[0].id), amount: amtStr };
  }

  async createOpeningBalance(dto: CreateOpeningBalanceDto) {
    return this.tenantDb.execute(async ({ query }) => this.upsertOpeningBalanceInTx(query, dto));
  }

  getOpeningBalanceImportTemplate(): string {
    return [
      'admission_no,academic_year_label,kind,amount',
      'ADM-2026-0001,2026-27,due,12500.00',
      'ADM-2026-0002,2026-27,excess,3000.00',
    ].join('\n');
  }

  async importOpeningBalances(dto: ImportFeeCsvDto, user?: any) {
    const rows = this.core.parseCsvRows(dto.csv);
    return this.tenantDb.execute(async ({ query }) => {
      const stuRes = await query(`SELECT id, admission_no, erp_id FROM student`);
      const ayRes = await query(`SELECT id, label FROM academic_year`);
      const uid = user?.userId ? Number(user.userId) : null;

      const preJob = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, created_by)
         VALUES ('fees', 'opening_balance', 'upsert', 'running', $1, $2) RETURNING id`,
        [rows.length, uid]
      );
      const jobId = Number(preJob.rows[0].id);

      const errors: Array<{ row: number; error: string }> = [];
      const createdIds: string[] = [];

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNum = i + 2;
        const admNo = (r.admission_no || '').trim();
        const kind = (r.kind || '').trim().toLowerCase() as 'due' | 'excess';
        const amtRaw = (r.amount || '').trim();

        const stu = stuRes.rows.find(
          (s: any) =>
            (s.admission_no && s.admission_no.toLowerCase() === admNo.toLowerCase()) ||
            (s.erp_id && s.erp_id.toLowerCase() === admNo.toLowerCase())
        );
        if (!stu) {
          errors.push({ row: rowNum, error: `Student '${admNo}' not found` });
          continue;
        }
        if (kind !== 'due' && kind !== 'excess') {
          errors.push({ row: rowNum, error: `Invalid kind '${kind}' (must be 'due' or 'excess')` });
          continue;
        }
        if (!/^\d+(\.\d{1,2})?$/.test(amtRaw) || this.core.toPaise(amtRaw) <= 0n) {
          errors.push({ row: rowNum, error: `Invalid positive decimal amount '${amtRaw}'` });
          continue;
        }

        let ayId = dto.academic_year_id ? Number(dto.academic_year_id) : null;
        if (!ayId && r.academic_year_label) {
          const may = ayRes.rows.find((a: any) => a.label.toLowerCase() === r.academic_year_label.toLowerCase());
          if (may) ayId = Number(may.id);
        }
        if (!ayId && ayRes.rows[0]) ayId = Number(ayRes.rows[0].id);
        if (!ayId) {
          errors.push({ row: rowNum, error: `Academic year '${r.academic_year_label || ''}' not found` });
          continue;
        }

        const saved = await this.upsertOpeningBalanceInTx(
          query,
          { student_id: stu.id, academic_year_id: ayId, kind, amount: amtRaw },
          jobId
        );
        createdIds.push(saved.id);
      }

      const okRows = rows.length - errors.length;
      await query(
        `UPDATE import_job SET status = $1, ok_rows = $2, error_rows = $3, errors = $4::jsonb, finished_at = now() WHERE id = $5`,
        [errors.length > 0 && okRows === 0 ? 'failed' : 'done', okRows, errors.length, JSON.stringify(errors), jobId]
      );
      const errorCsv =
        errors.length > 0
          ? ['row,error', ...errors.map((e) => `${e.row},${this.core.escapeCsv(e.error)}`)].join('\n')
          : null;

      return {
        import_job_id: String(jobId),
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
        error_csv: errorCsv,
        opening_balance_ids: createdIds,
      };
    });
  }

  async exportOpeningBalances(filters: Record<string, any> = {}, user?: any) {
    const listed = await this.listOpeningBalances(filters);
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['admission_no,student_name,academic_year,kind,amount'];
      for (const o of listed.data) {
        lines.push(
          [
            this.core.escapeCsv(o.admission_no || ''),
            this.core.escapeCsv(o.student_name || ''),
            this.core.escapeCsv(o.academic_year_label || ''),
            o.kind,
            o.amount,
          ].join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.core.recordExportJobInTx(query, 'opening_balances_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, total: listed.data.length };
    });
  }

  // Optional Fee Offers (optional_fee_offer)
  async listOptionalFeeOffers(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const ayId = filters.academic_year_id && filters.academic_year_id !== 'all' ? Number(filters.academic_year_id) : null;
      const res = await query(
        `SELECT ofo.*, fh.name AS fee_head_name, fh.facility, ay.label AS academic_year_label
         FROM optional_fee_offer ofo
         JOIN fee_head fh ON fh.id = ofo.fee_head_id
         LEFT JOIN academic_year ay ON ay.id = ofo.academic_year_id
         WHERE ($1::bigint IS NULL OR ofo.academic_year_id = $1)
         ORDER BY ofo.id DESC`,
        [ayId]
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          amount: this.core.paiseToRupees(this.core.toPaise(r.amount)),
          opens_on_ist: this.core.formatIstDate(r.opens_on),
          closes_on_ist: this.core.formatIstDate(r.closes_on),
        })),
        total: res.rows.length,
      };
    });
  }

  async createOptionalFeeOffer(dto: CreateOptionalFeeOfferDto) {
    const amtPaise = this.core.assertValidMoneyPaise(dto.amount, 'amount', false);
    return this.tenantDb.execute(async ({ query }) => {
      const progIds = Array.isArray(dto.program_ids) ? dto.program_ids.map(Number) : [];
      const ins = await query(
        `INSERT INTO optional_fee_offer (academic_year_id, fee_head_id, program_ids, amount, opens_on, closes_on)
         VALUES ($1, $2, $3::bigint[], $4, $5::date, $6::date)
         RETURNING *`,
        [
          Number(dto.academic_year_id),
          Number(dto.fee_head_id),
          progIds,
          this.core.paiseToRupees(amtPaise),
          dto.opens_on || null,
          dto.closes_on || null,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id), amount: this.core.paiseToRupees(amtPaise) };
    });
  }

  async deleteOptionalFeeOffer(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM optional_fee_offer WHERE id = $1 RETURNING id`, [Number(idRaw)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Offer Not Found', code: 'OFFER_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  // Business Rule 6: Payment Category Change Requests & Head Migration (fee_category_change)
  async listCategoryChanges(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const pendingOnly = filters.status === 'pending' ? true : filters.status === 'migrated' ? false : null;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;

      const res = await query(
        `SELECT fcc.*,
                s.admission_no,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                fs1.name AS from_structure_name,
                fs1.category AS from_category,
                fs2.name AS to_structure_name,
                fs2.category AS to_category,
                wi.status AS workflow_status
         FROM fee_category_change fcc
         JOIN student s ON s.id = fcc.student_id
         JOIN person p ON p.id = s.person_id
         LEFT JOIN fee_structure fs1 ON fs1.id = fcc.from_structure_id
         LEFT JOIN fee_structure fs2 ON fs2.id = fcc.to_structure_id
         LEFT JOIN workflow_instance wi ON wi.id = fcc.workflow_instance_id
         WHERE ($1::boolean IS NULL OR ($1 = true AND fcc.applied_at IS NULL) OR ($1 = false AND fcc.applied_at IS NOT NULL))
           AND ($2::text IS NULL OR COALESCE(s.admission_no, '') ILIKE $2 OR TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ILIKE $2)
         ORDER BY fcc.id DESC`,
        [pendingOnly, search]
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          student_id: String(r.student_id),
          applied_at_ist: this.core.formatIstDateTime(r.applied_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async createCategoryChange(dto: CreateFeeCategoryChangeDto, _user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let wfDefRes = await query(
        `SELECT id FROM workflow_definition WHERE entity = 'fee_category_change' LIMIT 1`
      );
      if (wfDefRes.rows.length === 0) {
        wfDefRes = await query(
          `INSERT INTO workflow_definition (entity, name, steps)
           VALUES ('fee_category_change', 'Fee Payment Category & Structure Migration', '[{"seq":1,"role_code":"college_admin"}]'::jsonb)
           RETURNING id`
        );
      }
      const wfDefId = Number(wfDefRes.rows[0].id);

      const wfInst = await query(
        `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
         VALUES ($1, 0, 1, 'pending')
         RETURNING id`,
        [wfDefId]
      );
      const wfInstId = Number(wfInst.rows[0].id);

      const ins = await query(
        `INSERT INTO fee_category_change (student_id, from_structure_id, to_structure_id, reason, workflow_instance_id)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [
          Number(dto.student_id),
          Number(dto.from_structure_id),
          Number(dto.to_structure_id),
          dto.reason?.trim() || 'Category change requested',
          wfInstId,
        ]
      );
      await query(`UPDATE workflow_instance SET entity_id = $1 WHERE id = $2`, [ins.rows[0].id, wfInstId]);

      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  /**
   * Business Rule 6: Payment category change migrates assigned heads through fee_category_change.
   */
  async migrateCategoryChange(idRaw: string, dto: MigrateFeeCategoryChangeDto, user?: any) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const fccRes = await query(`SELECT * FROM fee_category_change WHERE id = $1 FOR UPDATE`, [id]);
      if (fccRes.rows.length === 0) {
        throw new HttpException({ title: 'Category Change Not Found', code: 'CATEGORY_CHANGE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const fcc = fccRes.rows[0];
      if (fcc.applied_at) {
        return { ...fcc, id: String(id), already_migrated: true };
      }

      const toStructRes = await query(`SELECT * FROM fee_structure WHERE id = $1`, [fcc.to_structure_id]);
      if (toStructRes.rows.length === 0) {
        throw new HttpException({ title: 'Target Structure Not Found', code: 'FEE_STRUCTURE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const toStruct = toStructRes.rows[0];
      const toItemsRes = await query(
        `SELECT fsi.* FROM fee_structure_item fsi
         JOIN fee_head fh ON fh.id = fsi.fee_head_id
         WHERE fsi.structure_id = $1
         ORDER BY fh.sort_order ASC, fsi.id ASC`,
        [fcc.to_structure_id]
      );
      if (toItemsRes.rows.length === 0) {
        throw new HttpException({ title: 'Empty Target Structure', code: 'EMPTY_FEE_STRUCTURE' }, HttpStatus.UNPROCESSABLE_ENTITY);
      }

      let newTotalPaise = 0n;
      for (const it of toItemsRes.rows) {
        newTotalPaise += this.core.toPaise(it.amount);
      }

      // Find student's invoice assigned from from_structure_id (or current open invoice for that year)
      const invRes = await query(
        `SELECT * FROM fee_invoice
         WHERE student_id = $1
           AND status <> 'cancelled'
           AND (structure_id = $2 OR academic_year_id = $3)
         ORDER BY (structure_id = $2) DESC, id DESC
         LIMIT 1
         FOR UPDATE`,
        [fcc.student_id, fcc.from_structure_id, toStruct.academic_year_id]
      );

      let invoiceId: number;
      let alreadyPaidPaise = 0n;

      if (invRes.rows.length > 0) {
        const inv = invRes.rows[0];
        invoiceId = Number(inv.id);
        const allocRes = await query(
          `SELECT COALESCE(SUM(pa.amount), 0)::numeric(12,2)::text AS paid
           FROM payment_allocation pa
           JOIN payment p ON p.id = pa.payment_id AND p.is_cancelled = false
           WHERE pa.invoice_id = $1`,
          [invoiceId]
        );
        alreadyPaidPaise = this.core.toPaise(allocRes.rows[0].paid);
        await query(`DELETE FROM fee_invoice_line WHERE invoice_id = $1`, [invoiceId]);
      } else {
        const invNo = `INV-${this.tenantDb.institutionId}-MIG-${fcc.student_id}-${Date.now().toString().slice(-6)}`;
        const insInv = await query(
          `INSERT INTO fee_invoice (invoice_no, student_id, academic_year_id, structure_id, issued_on, total, balance, status)
           VALUES ($1, $2, $3, $4, CURRENT_DATE, $5, $5, 'open') RETURNING id`,
          [invNo, fcc.student_id, toStruct.academic_year_id, toStruct.id, this.core.paiseToRupees(newTotalPaise)]
        );
        invoiceId = Number(insInv.rows[0].id);
      }

      for (const it of toItemsRes.rows) {
        await query(
          `INSERT INTO fee_invoice_line (invoice_id, fee_head_id, amount, concession)
           VALUES ($1, $2, $3, 0)`,
          [invoiceId, it.fee_head_id, this.core.paiseToRupees(this.core.toPaise(it.amount))]
        );
      }

      let newBalancePaise = 0n;
      let excessCreditedPaise = 0n;
      if (newTotalPaise >= alreadyPaidPaise) {
        newBalancePaise = newTotalPaise - alreadyPaidPaise;
      } else {
        newBalancePaise = 0n;
        excessCreditedPaise = alreadyPaidPaise - newTotalPaise;
        await query(
          `INSERT INTO student_wallet_entry (student_id, amount, source, remarks)
           VALUES ($1, $2, 'adjustment', $3)`,
          [
            fcc.student_id,
            this.core.paiseToRupees(excessCreditedPaise),
            `Category migration excess (${toStruct.name})`,
          ]
        );
      }

      const nextStatus = newBalancePaise === 0n ? 'paid' : alreadyPaidPaise > 0n ? 'partially_paid' : 'open';
      await query(
        `UPDATE fee_invoice SET structure_id = $1, total = $2, balance = $3, status = $4 WHERE id = $5`,
        [
          toStruct.id,
          this.core.paiseToRupees(newTotalPaise),
          this.core.paiseToRupees(newBalancePaise),
          nextStatus,
          invoiceId,
        ]
      );

      // Update student's payment_category_id if matching lookup exists
      if (toStruct.category) {
        const pcRes = await query(
          `SELECT id FROM lookup_value WHERE list_code = 'payment_category' AND LOWER(code) = LOWER($1) LIMIT 1`,
          [toStruct.category]
        );
        if (pcRes.rows.length > 0) {
          await query(`UPDATE student SET payment_category_id = $1 WHERE id = $2`, [pcRes.rows[0].id, fcc.student_id]);
        }
      }

      await query(`UPDATE fee_category_change SET applied_at = now() WHERE id = $1`, [id]);

      if (fcc.workflow_instance_id) {
        await query(`UPDATE workflow_instance SET status = 'approved' WHERE id = $1`, [fcc.workflow_instance_id]);
        if (user?.userId) {
          await query(
            `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
             VALUES ($1, 1, $2, 'approved', $3)`,
            [fcc.workflow_instance_id, Number(user.userId), dto.remark || 'Migrated assigned fee structure heads']
          );
        }
      }

      return {
        category_change_id: String(id),
        invoice_id: String(invoiceId),
        to_structure_id: String(toStruct.id),
        migrated_heads_count: toItemsRes.rows.length,
        new_total: this.core.paiseToRupees(newTotalPaise),
        new_balance: this.core.paiseToRupees(newBalancePaise),
        excess_credited: this.core.paiseToRupees(excessCreditedPaise),
      };
    });
  }
}
