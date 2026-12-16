import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { FeesCoreService } from './fees-core.service.js';
import {
  CreateFeeStructureDto,
  UpdateFeeStructureDto,
  ConfigureFeeStructureItemsDto,
  AssignFeeStructureDto,
  YearlyFeeIncreaseDto,
  ImportFeeCsvDto,
  CreateConcessionDto,
  CreateScholarshipAwardDto,
  UpdateScholarshipAwardDto,
  CollectFeePaymentDto,
  RefundFeePaymentDto,
  CancelFeeReceiptDto,
  UpdateFeeReceiptDto,
  ModifyStudentInvoiceDto,
  ModifyStudentGroupDto,
  CreateChallanDto,
  UpdateChallanDto,
  VerifyFeeChallanDto,
} from './dto/fees.dto.js';

@Injectable()
export class FeesStructuresCollectService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly core: FeesCoreService
  ) {}

  // =========================================================================
  // 1. FEE STRUCTURES V1 & V2 (fee_structure, fee_structure_item, fee_invoice)
  // =========================================================================

  async listFeeStructures(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const ayId = filters.academic_year_id && filters.academic_year_id !== 'all' ? Number(filters.academic_year_id) : null;
      const progId = filters.program_id && filters.program_id !== 'all' ? Number(filters.program_id) : null;
      const category = filters.category && filters.category !== 'all' ? String(filters.category) : null;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
      const page = Math.max(1, Number(filters.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(filters.limit) || 50));
      const offset = (page - 1) * limit;

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM fee_structure fs
         WHERE ($1::bigint IS NULL OR fs.academic_year_id = $1)
           AND ($2::bigint IS NULL OR fs.program_id = $2)
           AND ($3::text IS NULL OR LOWER(COALESCE(fs.category, '')) = LOWER($3))
           AND ($4::text IS NULL OR fs.name ILIKE $4)`,
        [ayId, progId, category, search]
      );

      const res = await query(
        `SELECT fs.*,
                ay.label AS academic_year_label,
                pr.code AS program_code,
                pr.name AS program_name,
                (SELECT COUNT(*)::int FROM fee_invoice fi WHERE fi.structure_id = fs.id AND fi.status <> 'cancelled') AS assigned_students_count
         FROM fee_structure fs
         LEFT JOIN academic_year ay ON ay.id = fs.academic_year_id
         LEFT JOIN program pr ON pr.id = fs.program_id
         WHERE ($1::bigint IS NULL OR fs.academic_year_id = $1)
           AND ($2::bigint IS NULL OR fs.program_id = $2)
           AND ($3::text IS NULL OR LOWER(COALESCE(fs.category, '')) = LOWER($3))
           AND ($4::text IS NULL OR fs.name ILIKE $4)
         ORDER BY fs.id DESC
         LIMIT $5 OFFSET $6`,
        [ayId, progId, category, search, limit, offset]
      );

      const structureIds = res.rows.map((r: any) => Number(r.id));
      let itemsByStructure = new Map<number, any[]>();
      if (structureIds.length > 0) {
        const itemsRes = await query(
          `SELECT fsi.*, fh.name AS fee_head_name, fh.facility, fh.head_type, fh.custom_tag, fh.sort_order
           FROM fee_structure_item fsi
           JOIN fee_head fh ON fh.id = fsi.fee_head_id
           WHERE fsi.structure_id = ANY($1::bigint[])
           ORDER BY fh.sort_order ASC, fsi.installment_no ASC NULLS FIRST, fsi.id ASC`,
          [structureIds]
        );
        for (const it of itemsRes.rows) {
          const sid = Number(it.structure_id);
          const arr = itemsByStructure.get(sid) || [];
          arr.push({
            ...it,
            id: String(it.id),
            structure_id: String(it.structure_id),
            fee_head_id: String(it.fee_head_id),
            amount: this.core.paiseToRupees(this.core.toPaise(it.amount)),
          });
          itemsByStructure.set(sid, arr);
        }
      }

      const data = res.rows.map((row: any) => {
        const items = itemsByStructure.get(Number(row.id)) || [];
        let subtotalPaise = 0n;
        for (const item of items) {
          subtotalPaise += this.core.toPaise(item.amount);
        }
        return {
          ...row,
          id: String(row.id),
          academic_year_id: String(row.academic_year_id),
          program_id: row.program_id ? String(row.program_id) : null,
          currency: row.meta?.currency || 'INR',
          default_receipt_series_id: row.meta?.default_receipt_series_id ? String(row.meta.default_receipt_series_id) : null,
          department_ids: (row.meta?.department_ids || []).map(String),
          section_ids: (row.meta?.section_ids || []).map(String),
          items_count: items.length,
          subtotal: this.core.paiseToRupees(subtotalPaise),
          grand_total: this.core.paiseToRupees(subtotalPaise),
          items,
        };
      });

      return { data, total: countRes.rows[0].total, page, limit };
    });
  }

  async getFeeStructure(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Fee Structure Not Found', code: 'FEE_STRUCTURE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT fs.*, ay.label AS academic_year_label, pr.code AS program_code, pr.name AS program_name,
                (SELECT COUNT(*)::int FROM fee_invoice fi WHERE fi.structure_id = fs.id AND fi.status <> 'cancelled') AS assigned_students_count
         FROM fee_structure fs
         LEFT JOIN academic_year ay ON ay.id = fs.academic_year_id
         LEFT JOIN program pr ON pr.id = fs.program_id
         WHERE fs.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException({ title: 'Fee Structure Not Found', code: 'FEE_STRUCTURE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const itemsRes = await query(
        `SELECT fsi.*, fh.name AS fee_head_name, fh.facility, fh.head_type, fh.custom_tag, fh.sort_order
         FROM fee_structure_item fsi
         JOIN fee_head fh ON fh.id = fsi.fee_head_id
         WHERE fsi.structure_id = $1
         ORDER BY fh.sort_order ASC, fsi.installment_no ASC NULLS FIRST, fsi.id ASC`,
        [id]
      );
      let subtotalPaise = 0n;
      const items = itemsRes.rows.map((it: any) => {
        const p = this.core.toPaise(it.amount);
        subtotalPaise += p;
        return {
          ...it,
          id: String(it.id),
          structure_id: String(it.structure_id),
          fee_head_id: String(it.fee_head_id),
          amount: this.core.paiseToRupees(p),
        };
      });
      const row = res.rows[0];
      return {
        ...row,
        id: String(row.id),
        academic_year_id: String(row.academic_year_id),
        program_id: row.program_id ? String(row.program_id) : null,
        currency: row.meta?.currency || 'INR',
        default_receipt_series_id: row.meta?.default_receipt_series_id ? String(row.meta.default_receipt_series_id) : null,
        department_ids: (row.meta?.department_ids || []).map(String),
        section_ids: (row.meta?.section_ids || []).map(String),
        subtotal: this.core.paiseToRupees(subtotalPaise),
        grand_total: this.core.paiseToRupees(subtotalPaise),
        items,
      };
    });
  }

  async createFeeStructure(dto: CreateFeeStructureDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const meta = {
        currency: (dto.currency || 'INR').trim().toUpperCase(),
        department_ids: Array.isArray(dto.department_ids) ? dto.department_ids.map(Number) : [],
        section_ids: Array.isArray(dto.section_ids) ? dto.section_ids.map(Number) : [],
        default_receipt_series_id: dto.default_receipt_series_id ? Number(dto.default_receipt_series_id) : null,
      };

      const ins = await query(
        `INSERT INTO fee_structure (academic_year_id, program_id, name, category, meta)
         VALUES ($1, $2, $3, $4, $5::jsonb)
         RETURNING *`,
        [
          Number(dto.academic_year_id),
          dto.program_id ? Number(dto.program_id) : null,
          dto.name.trim(),
          dto.category?.trim() || 'general',
          JSON.stringify(meta),
        ]
      );
      const structureId = Number(ins.rows[0].id);

      let subtotalPaise = 0n;
      const insertedItems: any[] = [];
      if (Array.isArray(dto.items)) {
        for (const item of dto.items) {
          const paise = this.core.assertValidMoneyPaise(item.amount, 'item.amount', false);
          subtotalPaise += paise;
          const itRes = await query(
            `INSERT INTO fee_structure_item (structure_id, fee_head_id, amount, due_on, installment_no)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [
              structureId,
              Number(item.fee_head_id),
              this.core.paiseToRupees(paise),
              item.due_on || null,
              item.installment_no ?? 1,
            ]
          );
          insertedItems.push({
            ...itRes.rows[0],
            id: String(itRes.rows[0].id),
            structure_id: String(structureId),
            fee_head_id: String(itRes.rows[0].fee_head_id),
          });
        }
      }

      return {
        ...ins.rows[0],
        id: String(structureId),
        academic_year_id: String(ins.rows[0].academic_year_id),
        program_id: ins.rows[0].program_id ? String(ins.rows[0].program_id) : null,
        currency: meta.currency,
        subtotal: this.core.paiseToRupees(subtotalPaise),
        grand_total: this.core.paiseToRupees(subtotalPaise),
        items: insertedItems,
      };
    });
  }

  async updateFeeStructure(idRaw: string, dto: UpdateFeeStructureDto) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Fee Structure Not Found', code: 'FEE_STRUCTURE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM fee_structure WHERE id = $1`, [id]);
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Fee Structure Not Found', code: 'FEE_STRUCTURE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const cur = curRes.rows[0];
      const nextMeta = {
        ...(cur.meta || {}),
        ...(dto.currency !== undefined ? { currency: dto.currency.trim().toUpperCase() } : {}),
        ...(dto.default_receipt_series_id !== undefined
          ? { default_receipt_series_id: dto.default_receipt_series_id ? Number(dto.default_receipt_series_id) : null }
          : {}),
        ...(dto.department_ids !== undefined ? { department_ids: dto.department_ids.map(Number) } : {}),
        ...(dto.section_ids !== undefined ? { section_ids: dto.section_ids.map(Number) } : {}),
      };

      const upd = await query(
        `UPDATE fee_structure
         SET name = COALESCE($1, name),
             academic_year_id = COALESCE($2, academic_year_id),
             program_id = $3,
             category = $4,
             meta = $5::jsonb
         WHERE id = $6 RETURNING *`,
        [
          dto.name?.trim() || null,
          dto.academic_year_id ? Number(dto.academic_year_id) : null,
          dto.program_id !== undefined ? (dto.program_id ? Number(dto.program_id) : null) : cur.program_id,
          dto.category !== undefined ? dto.category : cur.category,
          JSON.stringify(nextMeta),
          id,
        ]
      );
      return {
        ...upd.rows[0],
        id: String(upd.rows[0].id),
        academic_year_id: String(upd.rows[0].academic_year_id),
        program_id: upd.rows[0].program_id ? String(upd.rows[0].program_id) : null,
      };
    });
  }

  async configureFeeStructureItems(idRaw: string, dto: ConfigureFeeStructureItemsDto) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Fee Structure Not Found', code: 'FEE_STRUCTURE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT id FROM fee_structure WHERE id = $1`, [id]);
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Fee Structure Not Found', code: 'FEE_STRUCTURE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }

      await query(`DELETE FROM fee_structure_item WHERE structure_id = $1`, [id]);

      let subtotalPaise = 0n;
      const items: any[] = [];
      for (const it of dto.items || []) {
        const paise = this.core.assertValidMoneyPaise(it.amount, 'item.amount', false);
        subtotalPaise += paise;
        const ins = await query(
          `INSERT INTO fee_structure_item (structure_id, fee_head_id, amount, due_on, installment_no)
           VALUES ($1, $2, $3, $4, $5) RETURNING *`,
          [id, Number(it.fee_head_id), this.core.paiseToRupees(paise), it.due_on || null, it.installment_no ?? 1]
        );
        items.push({
          ...ins.rows[0],
          id: String(ins.rows[0].id),
          structure_id: String(id),
          fee_head_id: String(ins.rows[0].fee_head_id),
        });
      }

      return {
        structure_id: String(id),
        subtotal: this.core.paiseToRupees(subtotalPaise),
        grand_total: this.core.paiseToRupees(subtotalPaise),
        items,
      };
    });
  }

  async yearlyFeeIncrease(idRaw: string, dto: YearlyFeeIncreaseDto) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Fee Structure Not Found', code: 'FEE_STRUCTURE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const srcRes = await query(`SELECT * FROM fee_structure WHERE id = $1`, [id]);
      if (srcRes.rows.length === 0) {
        throw new HttpException({ title: 'Fee Structure Not Found', code: 'FEE_STRUCTURE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const src = srcRes.rows[0];
      const itemsRes = await query(`SELECT * FROM fee_structure_item WHERE structure_id = $1 ORDER BY id ASC`, [id]);

      const newName = dto.new_name?.trim() || `${src.name} (+${dto.increase_pct}%)`;
      const insStruct = await query(
        `INSERT INTO fee_structure (academic_year_id, program_id, name, category, meta)
         VALUES ($1, $2, $3, $4, $5::jsonb)
         RETURNING *`,
        [
          Number(dto.target_academic_year_id),
          src.program_id,
          newName,
          src.category,
          JSON.stringify({ ...(src.meta || {}), cloned_from_structure_id: id, increase_pct: String(dto.increase_pct) }),
        ]
      );
      const newStructId = Number(insStruct.rows[0].id);

      let subtotalPaise = 0n;
      const newItems: any[] = [];
      for (const item of itemsRes.rows) {
        const basePaise = this.core.toPaise(item.amount);
        const deltaPaise = this.core.percentOfPaise(basePaise, dto.increase_pct);
        const increasedPaise = basePaise + deltaPaise;
        subtotalPaise += increasedPaise;

        const insItem = await query(
          `INSERT INTO fee_structure_item (structure_id, fee_head_id, amount, due_on, installment_no)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING *`,
          [newStructId, item.fee_head_id, this.core.paiseToRupees(increasedPaise), item.due_on, item.installment_no]
        );
        newItems.push({
          ...insItem.rows[0],
          id: String(insItem.rows[0].id),
          structure_id: String(newStructId),
          fee_head_id: String(insItem.rows[0].fee_head_id),
        });
      }

      return {
        ...insStruct.rows[0],
        id: String(newStructId),
        academic_year_id: String(insStruct.rows[0].academic_year_id),
        subtotal: this.core.paiseToRupees(subtotalPaise),
        grand_total: this.core.paiseToRupees(subtotalPaise),
        items: newItems,
      };
    });
  }

  private async assignStructureToStudentIdsInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    structureId: number,
    studentIds: number[],
    dueOnOverride?: string
  ) {
    const structRes = await query(`SELECT * FROM fee_structure WHERE id = $1`, [structureId]);
    if (structRes.rows.length === 0) {
      throw new HttpException({ title: 'Fee Structure Not Found', code: 'FEE_STRUCTURE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    const structure = structRes.rows[0];
    const itemsRes = await query(
      `SELECT fsi.*, fh.sort_order
       FROM fee_structure_item fsi
       JOIN fee_head fh ON fh.id = fsi.fee_head_id
       WHERE fsi.structure_id = $1
       ORDER BY fh.sort_order ASC, fsi.id ASC`,
      [structureId]
    );
    if (itemsRes.rows.length === 0) {
      throw new HttpException(
        {
          title: 'Empty Fee Structure',
          code: 'EMPTY_FEE_STRUCTURE',
          message: 'Configure at least one fee head item before assigning this fee structure.',
        },
        HttpStatus.UNPROCESSABLE_ENTITY
      );
    }

    let totalPaise = 0n;
    let earliestDue: string | null = dueOnOverride || null;
    for (const item of itemsRes.rows) {
      totalPaise += this.core.toPaise(item.amount);
      if (!earliestDue && item.due_on) {
        earliestDue = this.core.toIsoDate(item.due_on);
      }
    }
    const totalStr = this.core.paiseToRupees(totalPaise);
    const instId = this.tenantDb.institutionId;

    let assignedCount = 0;
    let skippedCount = 0;
    const invoiceIds: string[] = [];

    for (const sid of studentIds) {
      if (!Number.isFinite(sid) || sid <= 0) continue;

      const existing = await query(
        `SELECT id FROM fee_invoice
         WHERE student_id = $1 AND structure_id = $2 AND status <> 'cancelled'
         LIMIT 1`,
        [sid, structureId]
      );
      if (existing.rows.length > 0) {
        skippedCount++;
        continue;
      }

      const invoiceNo = `INV-${instId}-${structureId}-${sid}-${Date.now().toString().slice(-6)}`;
      const invIns = await query(
        `INSERT INTO fee_invoice (
           invoice_no, student_id, academic_year_id, structure_id, issued_on, due_on, total, balance, is_challan, status
         )
         VALUES ($1, $2, $3, $4, CURRENT_DATE, $5, $6, $6, false, 'open')
         RETURNING id`,
        [invoiceNo, sid, structure.academic_year_id, structureId, earliestDue, totalStr]
      );
      const invoiceId = Number(invIns.rows[0].id);

      for (const item of itemsRes.rows) {
        await query(
          `INSERT INTO fee_invoice_line (invoice_id, fee_head_id, amount, concession)
           VALUES ($1, $2, $3, 0)`,
          [invoiceId, item.fee_head_id, this.core.paiseToRupees(this.core.toPaise(item.amount))]
        );
      }

      assignedCount++;
      invoiceIds.push(String(invoiceId));
    }

    return { structure_id: String(structureId), assigned_count: assignedCount, skipped_count: skippedCount, invoice_ids: invoiceIds };
  }

  async assignFeeStructure(idRaw: string, dto: AssignFeeStructureDto) {
    const id = Number(idRaw);
    const ids: number[] = [];
    if (dto.student_id) ids.push(Number(dto.student_id));
    if (Array.isArray(dto.student_ids)) {
      for (const s of dto.student_ids) ids.push(Number(s));
    }
    const uniqueIds = Array.from(new Set(ids.filter((n) => Number.isFinite(n) && n > 0)));
    if (uniqueIds.length === 0) {
      throw new HttpException(
        { title: 'Students Required', code: 'STUDENTS_REQUIRED', message: 'Provide student_id or student_ids' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.tenantDb.execute(async ({ query }) =>
      this.assignStructureToStudentIdsInTx(query, id, uniqueIds, dto.due_on)
    );
  }

  async assignFeeStructureToMatchingStudents(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Fee Structure Not Found', code: 'FEE_STRUCTURE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const structRes = await query(`SELECT * FROM fee_structure WHERE id = $1`, [id]);
      if (structRes.rows.length === 0) {
        throw new HttpException({ title: 'Fee Structure Not Found', code: 'FEE_STRUCTURE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const st = structRes.rows[0];
      const secIds: number[] = Array.isArray(st.meta?.section_ids) ? st.meta.section_ids.map(Number) : [];
      const deptIds: number[] = Array.isArray(st.meta?.department_ids) ? st.meta.department_ids.map(Number) : [];
      const progId = st.program_id ? Number(st.program_id) : null;

      let stuRes: any;
      if (secIds.length > 0 || progId || deptIds.length > 0) {
        stuRes = await query(
          `SELECT DISTINCT s.id
           FROM student s
           LEFT JOIN student_enrollment sse ON sse.student_id = s.id
           LEFT JOIN section sec ON sec.id = sse.section_id
           LEFT JOIN batch b ON b.id = sec.batch_id
           LEFT JOIN program pr ON pr.id = b.program_id
           WHERE s.status = 'active'
             AND ($1::bigint IS NULL OR b.program_id = $1)
             AND ($2::int = 0 OR sec.id = ANY($3::bigint[]))
             AND ($4::int = 0 OR pr.department_id = ANY($5::bigint[]))`,
          [progId, secIds.length, secIds, deptIds.length, deptIds]
        );
      } else {
        stuRes = await query(`SELECT id FROM student WHERE status = 'active' ORDER BY id ASC LIMIT 250`);
      }

      const studentIds = stuRes.rows.map((r: any) => Number(r.id));
      if (studentIds.length === 0) {
        return { structure_id: String(id), assigned_count: 0, skipped_count: 0, invoice_ids: [] };
      }
      return this.assignStructureToStudentIdsInTx(query, id, studentIds);
    });
  }

  async removeAssignedFeeStructure(structureIdRaw: string, studentIdRaw?: string) {
    const structureId = Number(structureIdRaw);
    const studentId = studentIdRaw ? Number(studentIdRaw) : null;
    return this.tenantDb.execute(async ({ query }) => {
      const invRes = await query(
        `SELECT fi.id,
                EXISTS(SELECT 1 FROM payment_allocation pa JOIN payment p ON p.id = pa.payment_id WHERE pa.invoice_id = fi.id AND p.is_cancelled = false) AS has_payments
         FROM fee_invoice fi
         WHERE fi.structure_id = $1
           AND ($2::bigint IS NULL OR fi.student_id = $2)
           AND fi.status <> 'cancelled'`,
        [structureId, studentId]
      );
      if (invRes.rows.some((r: any) => r.has_payments)) {
        throw new HttpException(
          {
            title: 'Cannot Remove Paid Structure',
            code: 'INVOICE_ALREADY_PAID',
            message: 'Cannot remove assigned fee structure because payment receipts have already been collected against it.',
          },
          HttpStatus.CONFLICT
        );
      }

      const ids = invRes.rows.map((r: any) => Number(r.id));
      if (ids.length > 0) {
        await query(`DELETE FROM student_installment WHERE invoice_id = ANY($1::bigint[])`, [ids]);
        await query(`DELETE FROM fee_invoice_line WHERE invoice_id = ANY($1::bigint[])`, [ids]);
        await query(`DELETE FROM fee_invoice WHERE id = ANY($1::bigint[])`, [ids]);
      }
      return { removed_invoices: ids.length };
    });
  }

  async deleteFeeStructure(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Fee Structure Not Found', code: 'FEE_STRUCTURE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const paidCheck = await query(
        `SELECT 1
         FROM fee_invoice fi
         JOIN payment_allocation pa ON pa.invoice_id = fi.id
         JOIN payment p ON p.id = pa.payment_id AND p.is_cancelled = false
         WHERE fi.structure_id = $1
         LIMIT 1`,
        [id]
      );
      if (paidCheck.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Fee Structure In Use',
            code: 'STRUCTURE_HAS_PAID_INVOICES',
            message: 'Cannot delete a fee structure that has active paid invoices.',
          },
          HttpStatus.CONFLICT
        );
      }

      const unpaidInvs = await query(`SELECT id FROM fee_invoice WHERE structure_id = $1`, [id]);
      const invIds = unpaidInvs.rows.map((r: any) => Number(r.id));
      if (invIds.length > 0) {
        await query(`UPDATE fee_invoice SET structure_id = NULL WHERE id = ANY($1::bigint[])`, [invIds]);
      }

      await query(`DELETE FROM fee_category_change WHERE (from_structure_id = $1 OR to_structure_id = $1) AND applied_at IS NULL`, [id]);
      await query(`DELETE FROM fee_structure_item WHERE structure_id = $1`, [id]);
      const del = await query(`DELETE FROM fee_structure WHERE id = $1 RETURNING id`, [id]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Fee Structure Not Found', code: 'FEE_STRUCTURE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id: String(id) };
    });
  }

  getFeeStructureImportTemplate(): string {
    return [
      'structure_name,academic_year_label,program_code,category,currency,fee_head_name,amount,due_on,installment_no',
      'B.Tech First Year Merit 2026-27,2026-27,BTECH-CSE,general,INR,Tuition Fee,65000.00,2026-08-15,1',
      'B.Tech First Year Merit 2026-27,2026-27,BTECH-CSE,general,INR,Development Fee,15000.00,2026-08-15,1',
    ].join('\n');
  }

  async importFeeStructures(dto: ImportFeeCsvDto, user?: any) {
    const rows = this.core.parseCsvRows(dto.csv);
    return this.tenantDb.execute(async ({ query }) => {
      const ayRes = await query(`SELECT id, label FROM academic_year`);
      const progRes = await query(`SELECT id, code FROM program`);
      const headRes = await query(`SELECT id, name FROM fee_head WHERE is_active = true`);

      const errors: Array<{ row: number; error: string }> = [];
      const validGroups = new Map<
        string,
        {
          name: string;
          ayId: number;
          progId: number | null;
          category: string;
          currency: string;
          items: Array<{ headId: number; amountStr: string; dueOn: string | null; instNo: number | null }>;
        }
      >();

      rows.forEach((r, idx) => {
        const rowNum = idx + 2;
        const name = (r.structure_name || '').trim();
        const headName = (r.fee_head_name || '').trim();
        const amtRaw = (r.amount || '').trim();

        if (!name) {
          errors.push({ row: rowNum, error: 'Missing structure_name' });
          return;
        }
        if (!headName) {
          errors.push({ row: rowNum, error: 'Missing fee_head_name' });
          return;
        }

        let ayId = dto.academic_year_id ? Number(dto.academic_year_id) : null;
        if (!ayId && r.academic_year_label) {
          const matchAy = ayRes.rows.find((a: any) => a.label.toLowerCase() === r.academic_year_label.toLowerCase());
          if (matchAy) ayId = Number(matchAy.id);
        }
        if (!ayId && ayRes.rows[0]) ayId = Number(ayRes.rows[0].id);
        if (!ayId) {
          errors.push({ row: rowNum, error: `Unknown academic_year_label '${r.academic_year_label || ''}'` });
          return;
        }

        const matchHead = headRes.rows.find((h: any) => h.name.toLowerCase() === headName.toLowerCase());
        if (!matchHead) {
          errors.push({ row: rowNum, error: `Unknown fee_head_name '${headName}'` });
          return;
        }

        if (!/^\d+(\.\d{1,2})?$/.test(amtRaw) || this.core.toPaise(amtRaw) <= 0n) {
          errors.push({ row: rowNum, error: `Invalid positive NUMERIC(12,2) amount '${amtRaw}'` });
          return;
        }

        let progId: number | null = null;
        if (r.program_code) {
          const mp = progRes.rows.find((p: any) => p.code.toLowerCase() === r.program_code.toLowerCase());
          if (mp) progId = Number(mp.id);
        }

        const category = (r.category || 'general').trim();
        const currency = (r.currency || 'INR').trim().toUpperCase();
        const key = `${name.toLowerCase()}::${ayId}::${category.toLowerCase()}`;
        const grp = validGroups.get(key) || {
          name,
          ayId,
          progId,
          category,
          currency,
          items: [],
        };
        grp.items.push({
          headId: Number(matchHead.id),
          amountStr: this.core.paiseToRupees(this.core.toPaise(amtRaw)),
          dueOn: r.due_on || null,
          instNo: r.installment_no ? Number(r.installment_no) : 1,
        });
        validGroups.set(key, grp);
      });

      const createdStructureIds: string[] = [];
      for (const grp of validGroups.values()) {
        const ins = await query(
          `INSERT INTO fee_structure (academic_year_id, program_id, name, category, meta)
           VALUES ($1, $2, $3, $4, $5::jsonb)
           RETURNING id`,
          [grp.ayId, grp.progId, grp.name, grp.category, JSON.stringify({ currency: grp.currency })]
        );
        const sid = Number(ins.rows[0].id);
        for (const it of grp.items) {
          await query(
            `INSERT INTO fee_structure_item (structure_id, fee_head_id, amount, due_on, installment_no)
             VALUES ($1, $2, $3, $4, $5)`,
            [sid, it.headId, it.amountStr, it.dueOn, it.instNo]
          );
        }
        createdStructureIds.push(String(sid));
      }

      const uid = user?.userId ? Number(user.userId) : null;
      const okRows = rows.length - errors.length;
      const jobIns = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
         VALUES ('fees', 'fee_structure', 'insert', $1, $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id`,
        [errors.length > 0 && okRows === 0 ? 'failed' : 'done', rows.length, okRows, errors.length, JSON.stringify(errors), uid]
      );

      const errorCsv =
        errors.length > 0
          ? ['row,error', ...errors.map((e) => `${e.row},${this.core.escapeCsv(e.error)}`)].join('\n')
          : null;

      return {
        import_job_id: String(jobIns.rows[0].id),
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
        error_csv: errorCsv,
        created_structure_ids: createdStructureIds,
      };
    });
  }

  async exportFeeStructures(filters: Record<string, any> = {}, user?: any) {
    const listed = await this.listFeeStructures({ ...filters, limit: 1000 });
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['id,name,academic_year,program_code,category,currency,items_count,subtotal,grand_total,assigned_students'];
      for (const s of listed.data) {
        lines.push(
          [
            s.id,
            this.core.escapeCsv(s.name),
            this.core.escapeCsv(s.academic_year_label || ''),
            this.core.escapeCsv(s.program_code || ''),
            this.core.escapeCsv(s.category || ''),
            s.currency,
            s.items_count,
            s.subtotal,
            s.grand_total,
            s.assigned_students_count,
          ].join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.core.recordExportJobInTx(
        query,
        'fee_structures_export',
        'csv',
        filters,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { csv, export_job_id: exp.jobId, total: listed.data.length };
    });
  }

  // =========================================================================
  // 2. QUICK COLLECT V1 & V2 — SEARCH, STUDENT PROFILE, COLLECT, REFUND, CANCEL
  // =========================================================================

  async searchStudentsForQuickCollect(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const qRaw = (filters.search || '').trim();
      const qLike = qRaw ? `%${qRaw}%` : null;
      const searchBy = (filters.search_by || 'all').toLowerCase();
      const grnSeriesId = filters.grn_series_id ? Number(filters.grn_series_id) : null;
      const admSeriesId = filters.admission_series_id ? Number(filters.admission_series_id) : null;
      const progId = filters.program_id && filters.program_id !== 'all' ? Number(filters.program_id) : null;

      let searchClause = `($1::text IS NULL OR
        s.erp_id ILIKE $1 OR
        s.admission_no ILIKE $1 OR
        s.grn_no ILIKE $1 OR
        s.prn ILIKE $1 OR
        s.enrollment_no ILIKE $1 OR
        p.first_name ILIKE $1 OR
        COALESCE(p.last_name, '') ILIKE $1 OR
        TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ILIKE $1 OR
        COALESCE(p.email, '') ILIKE $1 OR
        COALESCE(p.phone, '') ILIKE $1)`;

      if (qLike) {
        if (searchBy === 'erp_id') searchClause = `COALESCE(s.erp_id, '') ILIKE $1`;
        else if (searchBy === 'first_name') searchClause = `p.first_name ILIKE $1`;
        else if (searchBy === 'last_name') searchClause = `COALESCE(p.last_name, '') ILIKE $1`;
        else if (searchBy === 'email') searchClause = `COALESCE(p.email, '') ILIKE $1`;
        else if (searchBy === 'phone') searchClause = `COALESCE(p.phone, '') ILIKE $1`;
        else if (searchBy === 'grn') searchClause = `COALESCE(s.grn_no, '') ILIKE $1`;
        else if (searchBy === 'admission_no') searchClause = `COALESCE(s.admission_no, '') ILIKE $1`;
        else if (searchBy === 'prn') searchClause = `(COALESCE(s.prn, '') ILIKE $1 OR COALESCE(s.enrollment_no, '') ILIKE $1)`;
      }

      const res = await query(
        `SELECT s.id,
                s.person_id,
                s.admission_no,
                s.enrollment_no,
                s.erp_id,
                s.grn_no,
                s.prn,
                s.status,
                p.first_name,
                p.last_name,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                p.email,
                p.phone,
                pr.code AS program_code,
                pr.name AS program_name,
                sec.name AS section_name,
                t.name AS term_name,
                COALESCE((SELECT SUM(total) FROM fee_invoice fi WHERE fi.student_id = s.id AND fi.status <> 'cancelled'), 0)::numeric(12,2)::text AS total_invoiced,
                COALESCE((SELECT SUM(balance) FROM fee_invoice fi WHERE fi.student_id = s.id AND fi.status <> 'cancelled'), 0)::numeric(12,2)::text AS total_balance,
                COALESCE((SELECT SUM(amount) FROM student_wallet_entry swe WHERE swe.student_id = s.id), 0)::numeric(12,2)::text AS excess_wallet
         FROM student s
         JOIN person p ON p.id = s.person_id
         LEFT JOIN LATERAL (
           SELECT sse.section_id
           FROM student_enrollment sse
           WHERE sse.student_id = s.id
           ORDER BY sse.id DESC
           LIMIT 1
         ) cur_sse ON true
         LEFT JOIN section sec ON sec.id = cur_sse.section_id
         LEFT JOIN term t ON t.id = sec.term_id
         LEFT JOIN batch b ON b.id = sec.batch_id
         LEFT JOIN program pr ON pr.id = b.program_id
         WHERE ${searchClause}
           AND ($2::bigint IS NULL OR s.grn_series_id = $2)
           AND ($3::bigint IS NULL OR s.admission_series_id = $3)
           AND ($4::bigint IS NULL OR b.program_id = $4)
         ORDER BY s.id DESC
         LIMIT 50`,
        [qLike, grnSeriesId, admSeriesId, progId]
      );

      return {
        data: res.rows.map((r: any) => {
          const invP = this.core.toPaise(r.total_invoiced);
          const balP = this.core.toPaise(r.total_balance);
          const paidP = invP > balP ? invP - balP : 0n;
          return {
            ...r,
            id: String(r.id),
            person_id: String(r.person_id),
            total_invoiced: this.core.paiseToRupees(invP),
            total_paid: this.core.paiseToRupees(paidP),
            total_balance: this.core.paiseToRupees(balP),
            excess_wallet: this.core.paiseToRupees(this.core.toPaise(r.excess_wallet)),
          };
        }),
        total: res.rows.length,
      };
    });
  }

  async getStudentFeeProfile(studentIdRaw: string, collectionDate?: string) {
    const studentId = Number(studentIdRaw);
    if (!Number.isFinite(studentId) || studentId <= 0) {
      throw new HttpException({ title: 'Student Not Found', code: 'STUDENT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const stuRes = await query(
        `SELECT s.*,
                p.first_name, p.last_name,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                p.email, p.phone, p.date_of_birth AS dob,
                cur_sse.section_id,
                sec.name AS section_name,
                t.name AS term_name,
                pr.id AS program_id,
                pr.code AS program_code,
                pr.name AS program_name,
                d.name AS department_name,
                pc.label AS payment_category_label,
                st.label AS student_type_label
         FROM student s
         JOIN person p ON p.id = s.person_id
         LEFT JOIN LATERAL (
           SELECT sse.section_id
           FROM student_enrollment sse
           WHERE sse.student_id = s.id
           ORDER BY sse.id DESC
           LIMIT 1
         ) cur_sse ON true
         LEFT JOIN section sec ON sec.id = cur_sse.section_id
         LEFT JOIN term t ON t.id = sec.term_id
         LEFT JOIN batch b ON b.id = sec.batch_id
         LEFT JOIN program pr ON pr.id = b.program_id
         LEFT JOIN department d ON d.id = pr.department_id
         LEFT JOIN lookup_value pc ON pc.id = s.payment_category_id
         LEFT JOIN lookup_value st ON st.id = s.student_type_id
         WHERE s.id = $1`,
        [studentId]
      );
      if (stuRes.rows.length === 0) {
        throw new HttpException({ title: 'Student Not Found', code: 'STUDENT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const student = stuRes.rows[0];

      const invRes = await query(
        `SELECT fi.*, ay.label AS academic_year_label, fs.name AS structure_name
         FROM fee_invoice fi
         LEFT JOIN academic_year ay ON ay.id = fi.academic_year_id
         LEFT JOIN fee_structure fs ON fs.id = fi.structure_id
         WHERE fi.student_id = $1 AND fi.status <> 'cancelled'
         ORDER BY fi.id ASC`,
        [studentId]
      );

      const invIds = invRes.rows.map((r: any) => Number(r.id));
      let linesByInv = new Map<number, any[]>();
      let allocByInv = new Map<number, bigint>();

      if (invIds.length > 0) {
        const linesRes = await query(
          `SELECT fil.*, fh.name AS fee_head_name, fh.facility, fh.head_type, fh.sort_order, fh.custom_tag
           FROM fee_invoice_line fil
           JOIN fee_head fh ON fh.id = fil.fee_head_id
           WHERE fil.invoice_id = ANY($1::bigint[])
           ORDER BY fh.sort_order ASC, fil.id ASC`,
          [invIds]
        );
        const allocRes = await query(
          `SELECT pa.invoice_id, COALESCE(SUM(pa.amount), 0)::numeric(12,2)::text AS paid_total
           FROM payment_allocation pa
           JOIN payment p ON p.id = pa.payment_id AND p.is_cancelled = false
           WHERE pa.invoice_id = ANY($1::bigint[])
           GROUP BY pa.invoice_id`,
          [invIds]
        );
        for (const a of allocRes.rows) {
          allocByInv.set(Number(a.invoice_id), this.core.toPaise(a.paid_total));
        }
        for (const l of linesRes.rows) {
          const iid = Number(l.invoice_id);
          const arr = linesByInv.get(iid) || [];
          arr.push(l);
          linesByInv.set(iid, arr);
        }
      }

      let totalAssignedPaise = 0n;
      let totalConcessionPaise = 0n;
      let totalPaidPaise = 0n;
      let totalBalancePaise = 0n;
      const yearMap = new Map<string, { academic_year_id: string; label: string; total: bigint; paid: bigint; balance: bigint }>();

      const invoices = invRes.rows.map((inv: any) => {
        const iid = Number(inv.id);
        const rawLines = linesByInv.get(iid) || [];
        let remPaidForInv = allocByInv.get(iid) || 0n;
        // Also account for wallet excess consumed directly against invoice balance
        const invNetTotalPaise = rawLines.reduce(
          (acc, l) => acc + (this.core.toPaise(l.amount) - this.core.toPaise(l.concession)),
          0n
        );
        const invBalPaise = this.core.toPaise(inv.balance);
        const effectivePaidOnInv = invNetTotalPaise > invBalPaise ? invNetTotalPaise - invBalPaise : remPaidForInv;
        remPaidForInv = effectivePaidOnInv;

        const lines = rawLines.map((l: any) => {
          const amtP = this.core.toPaise(l.amount);
          const concP = this.core.toPaise(l.concession);
          const netP = amtP > concP ? amtP - concP : 0n;
          const linePaidP = remPaidForInv >= netP ? netP : remPaidForInv;
          remPaidForInv -= linePaidP;
          const lineBalP = netP - linePaidP;

          totalAssignedPaise += amtP;
          totalConcessionPaise += concP;

          return {
            id: String(l.id),
            invoice_id: String(iid),
            fee_head_id: String(l.fee_head_id),
            fee_head_name: l.fee_head_name,
            facility: l.facility,
            head_type: l.head_type,
            sort_order: l.sort_order,
            custom_tag: l.custom_tag,
            amount: this.core.paiseToRupees(amtP),
            concession: this.core.paiseToRupees(concP),
            net_payable: this.core.paiseToRupees(netP),
            paid_amount: this.core.paiseToRupees(linePaidP),
            balance: this.core.paiseToRupees(lineBalP),
          };
        });

        totalPaidPaise += effectivePaidOnInv;
        totalBalancePaise += invBalPaise;

        const yKey = String(inv.academic_year_id);
        const curY = yearMap.get(yKey) || {
          academic_year_id: yKey,
          label: inv.academic_year_label || `Year #${yKey}`,
          total: 0n,
          paid: 0n,
          balance: 0n,
        };
        curY.total += invNetTotalPaise;
        curY.paid += effectivePaidOnInv;
        curY.balance += invBalPaise;
        yearMap.set(yKey, curY);

        return {
          ...inv,
          id: String(inv.id),
          student_id: String(inv.student_id),
          academic_year_id: String(inv.academic_year_id),
          structure_id: inv.structure_id ? String(inv.structure_id) : null,
          total: this.core.paiseToRupees(this.core.toPaise(inv.total)),
          paid_amount: this.core.paiseToRupees(effectivePaidOnInv),
          balance: this.core.paiseToRupees(invBalPaise),
          issued_on_ist: this.core.formatIstDate(inv.issued_on),
          due_on_ist: this.core.formatIstDate(inv.due_on),
          lines,
        };
      });

      const instRes = await query(
        `SELECT si.*, fh.name AS fee_head_name, it.name AS template_name
         FROM student_installment si
         LEFT JOIN fee_head fh ON fh.id = si.fee_head_id
         LEFT JOIN installment_template it ON it.id = si.template_id
         WHERE si.student_id = $1
         ORDER BY si.facility ASC, si.seq ASC, si.due_date ASC`,
        [studentId]
      );

      const concRes = await query(
        `SELECT c.*, fh.name AS fee_head_name, ay.label AS academic_year_label
         FROM concession c
         LEFT JOIN fee_head fh ON fh.id = c.fee_head_id
         LEFT JOIN academic_year ay ON ay.id = c.academic_year_id
         WHERE c.student_id = $1
         ORDER BY c.id DESC`,
        [studentId]
      );

      const schRes = await query(
        `SELECT sa.*, fh.name AS scholarship_head_name, ay.label AS academic_year_label
         FROM scholarship_award sa
         JOIN fee_head fh ON fh.id = sa.scholarship_head_id
         LEFT JOIN academic_year ay ON ay.id = sa.academic_year_id
         WHERE sa.student_id = $1
         ORDER BY sa.id DESC`,
        [studentId]
      );

      const finesRes = await query(
        `SELECT sf.*, fh.name AS fine_head_name
         FROM student_fine sf
         JOIN fee_head fh ON fh.id = sf.fine_head_id
         WHERE sf.student_id = $1
         ORDER BY sf.id DESC`,
        [studentId]
      );

      const previewFine = await this.core.computeDueFinesInTx(query, {
        studentId,
        collectionDate,
        persist: false,
      });

      const walletRes = await query(
        `SELECT * FROM student_wallet_entry WHERE student_id = $1 ORDER BY id DESC`,
        [studentId]
      );
      let netWalletPaise = 0n;
      for (const w of walletRes.rows) {
        netWalletPaise += this.core.toPaise(w.amount);
      }

      const receiptsRes = await query(
        `SELECT pay.*,
                ba.account_name AS bank_account_name,
                lv.label AS payment_mode_label,
                u.username AS collected_by_username
         FROM payment pay
         LEFT JOIN bank_account ba ON ba.id = pay.bank_account_id
         LEFT JOIN lookup_value lv ON lv.id = pay.payment_mode_id
         LEFT JOIN app_user u ON u.id = pay.collected_by
         WHERE pay.payer_person_id = $1
            OR EXISTS (
              SELECT 1 FROM payment_allocation pa
              JOIN fee_invoice fi ON fi.id = pa.invoice_id
              WHERE pa.payment_id = pay.id AND fi.student_id = $2
            )
         ORDER BY pay.paid_at DESC, pay.id DESC`,
        [student.person_id, studentId]
      );

      const challanRes = await query(
        `SELECT ch.*, ba.account_name AS bank_account_name
         FROM challan ch
         LEFT JOIN bank_account ba ON ba.id = ch.bank_account_id
         WHERE ch.student_id = $1
         ORDER BY ch.id DESC`,
        [studentId]
      );

      return {
        student: {
          ...student,
          id: String(student.id),
          person_id: String(student.person_id),
          section_id: student.section_id ? String(student.section_id) : null,
          program_id: student.program_id ? String(student.program_id) : null,
          dob_ist: this.core.formatIstDate(student.dob),
        },
        totals: {
          total_assigned: this.core.paiseToRupees(totalAssignedPaise),
          total_concession: this.core.paiseToRupees(totalConcessionPaise),
          total_paid: this.core.paiseToRupees(totalPaidPaise),
          total_balance: this.core.paiseToRupees(totalBalancePaise),
          total_excess_wallet: this.core.paiseToRupees(netWalletPaise > 0n ? netWalletPaise : 0n),
          net_wallet: this.core.paiseToRupees(netWalletPaise),
          pending_computed_fine: this.core.paiseToRupees(previewFine.totalFinePaise),
        },
        year_wise_summary: Array.from(yearMap.values()).map((y) => ({
          academic_year_id: y.academic_year_id,
          academic_year_label: y.label,
          total_amount: this.core.paiseToRupees(y.total),
          paid_amount: this.core.paiseToRupees(y.paid),
          balance_amount: this.core.paiseToRupees(y.balance),
        })),
        invoices,
        installments: instRes.rows.map((i: any) => ({
          ...i,
          id: String(i.id),
          student_id: String(i.student_id),
          invoice_id: i.invoice_id ? String(i.invoice_id) : null,
          template_id: i.template_id ? String(i.template_id) : null,
          fee_head_id: i.fee_head_id ? String(i.fee_head_id) : null,
          amount: this.core.paiseToRupees(this.core.toPaise(i.amount)),
          paid_amount: this.core.paiseToRupees(this.core.toPaise(i.paid_amount)),
          balance: this.core.paiseToRupees(this.core.toPaise(i.amount) - this.core.toPaise(i.paid_amount)),
          due_date_ist: this.core.formatIstDate(i.due_date),
        })),
        concessions: concRes.rows.map((c: any) => ({
          ...c,
          id: String(c.id),
          amount: this.core.paiseToRupees(this.core.toPaise(c.amount)),
        })),
        scholarships: schRes.rows.map((s: any) => ({
          ...s,
          id: String(s.id),
          sanctioned_amount: this.core.paiseToRupees(this.core.toPaise(s.sanctioned_amount)),
          received_amount: this.core.paiseToRupees(this.core.toPaise(s.received_amount)),
        })),
        fines: finesRes.rows.map((f: any) => ({
          ...f,
          id: String(f.id),
          amount: this.core.paiseToRupees(this.core.toPaise(f.amount)),
        })),
        computed_due_fines: previewFine.createdFines,
        wallet_entries: walletRes.rows.map((w: any) => ({
          ...w,
          id: String(w.id),
          amount: this.core.paiseToRupees(this.core.toPaise(w.amount)),
          created_at_ist: this.core.formatIstDateTime(w.created_at),
        })),
        receipts: receiptsRes.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          amount: this.core.paiseToRupees(this.core.toPaise(r.amount)),
          receipt_date_ist: this.core.formatIstDate(r.paid_at),
          receipt_datetime_ist: this.core.formatIstDateTime(r.paid_at),
        })),
        challans: challanRes.rows.map((ch: any) => ({
          ...ch,
          id: String(ch.id),
          amount: this.core.paiseToRupees(this.core.toPaise(ch.amount)),
          paid_on_ist: this.core.formatIstDate(ch.paid_on),
        })),
      };
    });
  }

  async modifyStudentGroup(studentIdRaw: string, dto: ModifyStudentGroupDto) {
    const studentId = Number(studentIdRaw);
    const sectionId = Number(dto.section_id);
    return this.tenantDb.execute(async ({ query }) => {
      await query(
        `INSERT INTO student_enrollment (student_id, section_id, status)
         VALUES ($1, $2, 'active')
         ON CONFLICT (student_id, section_id) DO UPDATE SET status = 'active'`,
        [studentId, sectionId]
      );
      return { student_id: String(studentId), section_id: String(sectionId), updated: true };
    });
  }

  async modifyStudentInvoiceLines(invoiceIdRaw: string, dto: ModifyStudentInvoiceDto) {
    const invoiceId = Number(invoiceIdRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const invRes = await query(`SELECT * FROM fee_invoice WHERE id = $1 FOR UPDATE`, [invoiceId]);
      if (invRes.rows.length === 0) {
        throw new HttpException({ title: 'Invoice Not Found', code: 'INVOICE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const inv = invRes.rows[0];

      const allocRes = await query(
        `SELECT COALESCE(SUM(pa.amount), 0)::numeric(12,2)::text AS paid
         FROM payment_allocation pa
         JOIN payment p ON p.id = pa.payment_id AND p.is_cancelled = false
         WHERE pa.invoice_id = $1`,
        [invoiceId]
      );
      const alreadyPaidPaise = this.core.toPaise(allocRes.rows[0].paid);

      await query(`DELETE FROM fee_invoice_line WHERE invoice_id = $1`, [invoiceId]);

      let grossTotalPaise = 0n;
      let netTotalPaise = 0n;
      for (const line of dto.lines || []) {
        const amtP = this.core.assertValidMoneyPaise(line.amount, 'line.amount', false);
        const concP = line.concession ? this.core.assertValidMoneyPaise(line.concession, 'line.concession', false) : 0n;
        grossTotalPaise += amtP;
        netTotalPaise += amtP > concP ? amtP - concP : 0n;

        await query(
          `INSERT INTO fee_invoice_line (invoice_id, fee_head_id, amount, concession)
           VALUES ($1, $2, $3, $4)`,
          [invoiceId, Number(line.fee_head_id), this.core.paiseToRupees(amtP), this.core.paiseToRupees(concP)]
        );
      }

      let newBalancePaise = 0n;
      let excessCreditedPaise = 0n;
      if (netTotalPaise >= alreadyPaidPaise) {
        newBalancePaise = netTotalPaise - alreadyPaidPaise;
      } else {
        newBalancePaise = 0n;
        excessCreditedPaise = alreadyPaidPaise - netTotalPaise;
        await query(
          `INSERT INTO student_wallet_entry (student_id, amount, source, remarks)
           VALUES ($1, $2, 'adjustment', $3)`,
          [inv.student_id, this.core.paiseToRupees(excessCreditedPaise), `Excess from modified assigned fee structure on ${inv.invoice_no}`]
        );
      }

      const nextStatus = newBalancePaise === 0n ? 'paid' : alreadyPaidPaise > 0n ? 'partially_paid' : 'open';
      await query(
        `UPDATE fee_invoice SET total = $1, balance = $2, status = $3 WHERE id = $4`,
        [this.core.paiseToRupees(grossTotalPaise), this.core.paiseToRupees(newBalancePaise), nextStatus, invoiceId]
      );

      return {
        invoice_id: String(invoiceId),
        total: this.core.paiseToRupees(grossTotalPaise),
        balance: this.core.paiseToRupees(newBalancePaise),
        status: nextStatus,
        excess_credited: this.core.paiseToRupees(excessCreditedPaise),
      };
    });
  }

  // Concessions & Scholarships
  async listConcessions(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const ayId = filters.academic_year_id && filters.academic_year_id !== 'all' ? Number(filters.academic_year_id) : null;
      const stuId = filters.student_id ? Number(filters.student_id) : null;
      const source = filters.source && filters.source !== 'all' ? String(filters.source) : null;
      const deptId = filters.department_id && filters.department_id !== 'all' ? Number(filters.department_id) : null;

      const res = await query(
        `SELECT c.*,
                s.admission_no,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                fh.name AS fee_head_name,
                ay.label AS academic_year_label,
                d.name AS department_name
         FROM concession c
         JOIN student s ON s.id = c.student_id
         JOIN person p ON p.id = s.person_id
         LEFT JOIN fee_head fh ON fh.id = c.fee_head_id
         LEFT JOIN academic_year ay ON ay.id = c.academic_year_id
         LEFT JOIN LATERAL (
           SELECT pr.department_id
           FROM student_enrollment sse
           JOIN section sec ON sec.id = sse.section_id
           JOIN batch b ON b.id = sec.batch_id
           JOIN program pr ON pr.id = b.program_id
           WHERE sse.student_id = s.id
           LIMIT 1
         ) cur_dept ON true
         LEFT JOIN department d ON d.id = cur_dept.department_id
         WHERE ($1::bigint IS NULL OR c.academic_year_id = $1)
           AND ($2::bigint IS NULL OR c.student_id = $2)
           AND ($3::text IS NULL OR c.source = $3)
           AND ($4::bigint IS NULL OR cur_dept.department_id = $4)
         ORDER BY c.id DESC`,
        [ayId, stuId, source, deptId]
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

  async createConcession(dto: CreateConcessionDto) {
    const amountPaise = this.core.assertValidMoneyPaise(dto.amount, 'amount', false);
    if (amountPaise <= 0n) {
      throw new HttpException({ title: 'Invalid Concession', code: 'INVALID_CONCESSION_AMOUNT' }, HttpStatus.BAD_REQUEST);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO concession (student_id, academic_year_id, source, scheme_name, fee_head_id, amount)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
          Number(dto.student_id),
          Number(dto.academic_year_id),
          dto.source,
          dto.scheme_name.trim(),
          dto.fee_head_id ? Number(dto.fee_head_id) : null,
          this.core.paiseToRupees(amountPaise),
        ]
      );

      // Apply concession reduction to student's matching open invoice line
      const lineRes = await query(
        `SELECT fil.id, fil.invoice_id, fil.amount, fil.concession, fi.balance
         FROM fee_invoice_line fil
         JOIN fee_invoice fi ON fi.id = fil.invoice_id
         WHERE fi.student_id = $1
           AND fi.academic_year_id = $2
           AND fi.status IN ('open', 'partially_paid')
           AND ($3::bigint IS NULL OR fil.fee_head_id = $3)
         ORDER BY (fil.amount - fil.concession) DESC, fil.id ASC
         LIMIT 1`,
        [Number(dto.student_id), Number(dto.academic_year_id), dto.fee_head_id ? Number(dto.fee_head_id) : null]
      );

      if (lineRes.rows.length > 0) {
        const line = lineRes.rows[0];
        const invBalP = this.core.toPaise(line.balance);
        const lineAvailableP = this.core.toPaise(line.amount) - this.core.toPaise(line.concession);
        const applyP = amountPaise <= lineAvailableP ? amountPaise : lineAvailableP;
        if (applyP > 0n) {
          await query(`UPDATE fee_invoice_line SET concession = concession + $1::numeric(12,2) WHERE id = $2`, [
            this.core.paiseToRupees(applyP),
            line.id,
          ]);
          const nextBalP = invBalP > applyP ? invBalP - applyP : 0n;
          await query(`UPDATE fee_invoice SET balance = $1, status = $2 WHERE id = $3`, [
            this.core.paiseToRupees(nextBalP),
            nextBalP === 0n ? 'paid' : 'open',
            line.invoice_id,
          ]);
        }
      }

      return { ...ins.rows[0], id: String(ins.rows[0].id), amount: this.core.paiseToRupees(amountPaise) };
    });
  }

  async deleteConcession(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM concession WHERE id = $1 RETURNING id`, [Number(idRaw)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Concession Not Found', code: 'CONCESSION_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  async listScholarships(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const ayId = filters.academic_year_id && filters.academic_year_id !== 'all' ? Number(filters.academic_year_id) : null;
      const stuId = filters.student_id ? Number(filters.student_id) : null;
      const status = filters.status && filters.status !== 'all' ? String(filters.status) : null;

      const res = await query(
        `SELECT sa.*,
                s.admission_no,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                fh.name AS scholarship_head_name,
                fh.custom_tag AS scholarship_source_tag,
                ay.label AS academic_year_label
         FROM scholarship_award sa
         JOIN student s ON s.id = sa.student_id
         JOIN person p ON p.id = s.person_id
         JOIN fee_head fh ON fh.id = sa.scholarship_head_id
         LEFT JOIN academic_year ay ON ay.id = sa.academic_year_id
         WHERE ($1::bigint IS NULL OR sa.academic_year_id = $1)
           AND ($2::bigint IS NULL OR sa.student_id = $2)
           AND ($3::text IS NULL OR sa.status = $3)
         ORDER BY sa.id DESC`,
        [ayId, stuId, status]
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          sanctioned_amount: this.core.paiseToRupees(this.core.toPaise(r.sanctioned_amount)),
          received_amount: this.core.paiseToRupees(this.core.toPaise(r.received_amount)),
        })),
        total: res.rows.length,
      };
    });
  }

  async createScholarshipAward(dto: CreateScholarshipAwardDto) {
    const sancP = this.core.assertValidMoneyPaise(dto.sanctioned_amount, 'sanctioned_amount', false);
    const recvP = dto.received_amount !== undefined ? this.core.assertValidMoneyPaise(dto.received_amount, 'received_amount', false) : 0n;
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO scholarship_award (
           student_id, scholarship_head_id, academic_year_id, sanctioned_amount, received_amount, reference, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          Number(dto.student_id),
          Number(dto.scholarship_head_id),
          Number(dto.academic_year_id),
          this.core.paiseToRupees(sancP),
          this.core.paiseToRupees(recvP),
          dto.reference?.trim() || null,
          dto.status || 'sanctioned',
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async updateScholarshipAward(idRaw: string, dto: UpdateScholarshipAwardDto) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const sancStr =
        dto.sanctioned_amount !== undefined
          ? this.core.paiseToRupees(this.core.assertValidMoneyPaise(dto.sanctioned_amount, 'sanctioned_amount', false))
          : null;
      const recvStr =
        dto.received_amount !== undefined
          ? this.core.paiseToRupees(this.core.assertValidMoneyPaise(dto.received_amount, 'received_amount', false))
          : null;
      const upd = await query(
        `UPDATE scholarship_award
         SET sanctioned_amount = COALESCE($1::numeric(12,2), sanctioned_amount),
             received_amount = COALESCE($2::numeric(12,2), received_amount),
             status = COALESCE($3, status),
             reference = COALESCE($4, reference)
         WHERE id = $5 RETURNING *`,
        [sancStr, recvStr, dto.status || null, dto.reference || null, id]
      );
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Scholarship Not Found', code: 'SCHOLARSHIP_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  /**
   * CORE FEE COLLECTION ENGINE (Used by Quick Collect, Challan Verify, Payment Request Verify, Razorpay Webhook)
   * Enforces Business Rules 1, 2, 3, and 5 inside an active tenant transaction.
   */
  async collectPaymentInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    dto: CollectFeePaymentDto,
    user?: any,
    opts: { gatewayRef?: string | null; bypassStaffRestriction?: boolean } = {}
  ) {
    const studentId = Number(dto.student_id);
    const amountPaise = this.core.assertValidMoneyPaise(dto.amount, 'amount', false);
    if (amountPaise <= 0n && !dto.use_previous_excess) {
      throw new HttpException(
        { title: 'Invalid Payment Amount', code: 'INVALID_PAYMENT_AMOUNT', message: 'Payment amount must be greater than 0.00' },
        HttpStatus.UNPROCESSABLE_ENTITY
      );
    }

    const stuRes = await query(
      `SELECT s.id, s.person_id, s.admission_no, p.email, TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
       FROM student s JOIN person p ON p.id = s.person_id
       WHERE s.id = $1`,
      [studentId]
    );
    if (stuRes.rows.length === 0) {
      throw new HttpException({ title: 'Student Not Found', code: 'STUDENT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    const student = stuRes.rows[0];

    const generalConfig = await this.core.getGeneralConfigInTx(query);
    if (!opts.bypassStaffRestriction && !this.core.isAdminUser(user)) {
      if (dto.receipt_no && generalConfig.restrict_faculty_modify_receipt_no) {
        throw new HttpException(
          {
            title: 'Receipt Number Modification Restricted',
            code: 'RECEIPT_NO_MODIFICATION_RESTRICTED',
            message: 'General configuration restricts non-admin staff from modifying receipt numbers.',
          },
          HttpStatus.FORBIDDEN
        );
      }
      if (dto.receipt_date && generalConfig.restrict_faculty_modify_payment_date) {
        throw new HttpException(
          {
            title: 'Receipt Date Modification Restricted',
            code: 'RECEIPT_DATE_MODIFICATION_RESTRICTED',
            message: 'General configuration restricts non-admin staff from modifying receipt dates.',
          },
          HttpStatus.FORBIDDEN
        );
      }
    }

    const facility = (dto.facility || 'academic').toLowerCase();
    const collectionDateStr = dto.receipt_date
      ? dto.receipt_date.slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    // Business Rule 5: Compute overdue fines from fine_rule at collection time and persist to student_fine
    const computedFines = await this.core.computeDueFinesInTx(query, {
      studentId,
      invoiceId: dto.invoice_id ? Number(dto.invoice_id) : null,
      installmentId: dto.installment_id ? Number(dto.installment_id) : null,
      facility,
      collectionDate: collectionDateStr,
      persist: true,
    });

    // Load open invoices for this student (target invoice first, then oldest open)
    const targetInvId = dto.invoice_id ? Number(dto.invoice_id) : null;
    const invRes = await query(
      `SELECT *
       FROM fee_invoice
       WHERE student_id = $1 AND status IN ('open', 'partially_paid') AND balance > 0
       ORDER BY (CASE WHEN $2::bigint IS NOT NULL AND id = $2 THEN 0 ELSE 1 END) ASC, id ASC
       FOR UPDATE`,
      [studentId, targetInvId]
    );

    // Load prior head allocations across those invoices so we allocate strictly in head priority order!
    const invIds = invRes.rows.map((r: any) => Number(r.id));
    let linesByInvoice = new Map<number, Array<{ id: number; fee_head_id: number; fee_head_name: string; sort_order: number; facility: string; openPaise: bigint }>>();

    if (invIds.length > 0) {
      const linesRes = await query(
        `SELECT fil.id, fil.invoice_id, fil.fee_head_id, fil.amount, fil.concession,
                fh.name AS fee_head_name, fh.sort_order, fh.facility
         FROM fee_invoice_line fil
         JOIN fee_head fh ON fh.id = fil.fee_head_id
         WHERE fil.invoice_id = ANY($1::bigint[])
         ORDER BY fh.sort_order ASC, fil.id ASC`,
        [invIds]
      );

      for (const inv of invRes.rows) {
        const iid = Number(inv.id);
        const invLines = linesRes.rows.filter((l: any) => Number(l.invoice_id) === iid);
        const invNetTotalP = invLines.reduce(
          (acc: bigint, l: any) => acc + (this.core.toPaise(l.amount) - this.core.toPaise(l.concession)),
          0n
        );
        const invBalP = this.core.toPaise(inv.balance);
        let alreadyPaidOnInvP = invNetTotalP > invBalP ? invNetTotalP - invBalP : 0n;

        const computedLines: Array<{ id: number; fee_head_id: number; fee_head_name: string; sort_order: number; facility: string; openPaise: bigint }> = [];
        for (const l of invLines) {
          const netLineP = this.core.toPaise(l.amount) - this.core.toPaise(l.concession);
          const absorbedByPrior = alreadyPaidOnInvP >= netLineP ? netLineP : alreadyPaidOnInvP;
          alreadyPaidOnInvP -= absorbedByPrior;
          computedLines.push({
            id: Number(l.id),
            fee_head_id: Number(l.fee_head_id),
            fee_head_name: l.fee_head_name,
            sort_order: Number(l.sort_order),
            facility: l.facility,
            openPaise: netLineP - absorbedByPrior,
          });
        }
        linesByInvoice.set(iid, computedLines);
      }
    }

    // Business Rule 3: Allocate receipt_no from receipt series for the facility
    let seriesId: number | null = dto.receipt_series_id ? Number(dto.receipt_series_id) : null;
    let receiptNo = dto.receipt_no?.trim() || '';
    if (!receiptNo) {
      const allocSeries = await this.core.allocateSeriesNumberInTx(query, {
        purpose: 'fee_receipt',
        facility,
        explicitSeriesId: seriesId,
      });
      seriesId = allocSeries.seriesId;
      receiptNo = allocSeries.formattedNo;
    }

    const paidAtIso = dto.receipt_date ? `${dto.receipt_date.slice(0, 10)}T10:00:00+05:30` : new Date().toISOString();
    const uid = user?.userId ? Number(user.userId) : null;

    const payIns = await query(
      `INSERT INTO payment (
         receipt_no, payer_person_id, amount, mode, gateway_ref, paid_at, collected_by,
         receipt_series_id, payment_mode_id, bank_account_id, instrument_no, instrument_date, facility
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        receiptNo,
        student.person_id,
        this.core.paiseToRupees(amountPaise),
        dto.mode,
        opts.gatewayRef || null,
        paidAtIso,
        uid,
        seriesId,
        dto.payment_mode_id ? Number(dto.payment_mode_id) : null,
        dto.bank_account_id ? Number(dto.bank_account_id) : null,
        dto.instrument_no?.trim() || null,
        dto.instrument_date || null,
        facility,
      ]
    );
    const paymentId = Number(payIns.rows[0].id);

    // Cash Denominations
    if (Array.isArray(dto.denominations)) {
      for (const den of dto.denominations) {
        if (den && Number(den.count) > 0) {
          const fvPaise = this.core.assertValidMoneyPaise(den.face_value, 'face_value', false);
          await query(
            `INSERT INTO cash_denomination (payment_id, face_value, count)
             VALUES ($1, $2, $3)
             ON CONFLICT (payment_id, face_value) DO UPDATE SET count = EXCLUDED.count`,
            [paymentId, this.core.paiseToRupees(fvPaise), Number(den.count)]
          );
        }
      }
    }

    // Consume previous excess wallet if requested
    let consumedExcessPaise = 0n;
    if (dto.use_previous_excess) {
      const wRes = await query(
        `SELECT COALESCE(SUM(amount), 0)::numeric(12,2)::text AS wallet_bal FROM student_wallet_entry WHERE student_id = $1`,
        [studentId]
      );
      const availWalletP = this.core.toPaise(wRes.rows[0].wallet_bal);
      const totalOpenAcrossInvsP = invRes.rows.reduce(
        (acc: bigint, inv: any) => acc + this.core.toPaise(inv.balance),
        0n
      );
      if (availWalletP > 0n && totalOpenAcrossInvsP > 0n) {
        consumedExcessPaise = availWalletP <= totalOpenAcrossInvsP ? availWalletP : totalOpenAcrossInvsP;
        await query(
          `INSERT INTO student_wallet_entry (student_id, amount, source, payment_id, remarks)
           VALUES ($1, $2, 'consumed', $3, $4)`,
          [
            studentId,
            this.core.paiseToRupees(-consumedExcessPaise),
            paymentId,
            `Consumed previous excess on receipt ${receiptNo}`,
          ]
        );
      }
    }

    // Business Rule 2: Allocate payment across open invoice lines in head priority order (sort_order ASC, line.id ASC)
    let remainingCashPaise = amountPaise;
    let remainingWalletCreditPaise = consumedExcessPaise;
    const headAllocations: Array<{
      invoice_id: string;
      line_id: string;
      fee_head_id: string;
      fee_head_name: string;
      sort_order: number;
      allocated_amount: string;
    }> = [];
    const allocations: Array<{ invoice_id: string; amount: string }> = [];

    for (const inv of invRes.rows) {
      if (remainingCashPaise <= 0n && remainingWalletCreditPaise <= 0n) break;
      const iid = Number(inv.id);
      const lines = linesByInvoice.get(iid) || [];
      let cashAllocatedToInvP = 0n;
      let walletAppliedToInvP = 0n;

      for (const line of lines) {
        if (line.openPaise <= 0n) continue;
        if (remainingCashPaise <= 0n && remainingWalletCreditPaise <= 0n) break;

        let lineNeedP = line.openPaise;
        let fromWalletP = 0n;
        if (remainingWalletCreditPaise > 0n) {
          fromWalletP = remainingWalletCreditPaise >= lineNeedP ? lineNeedP : remainingWalletCreditPaise;
          remainingWalletCreditPaise -= fromWalletP;
          walletAppliedToInvP += fromWalletP;
          lineNeedP -= fromWalletP;
        }

        let fromCashP = 0n;
        if (lineNeedP > 0n && remainingCashPaise > 0n) {
          fromCashP = remainingCashPaise >= lineNeedP ? lineNeedP : remainingCashPaise;
          remainingCashPaise -= fromCashP;
          cashAllocatedToInvP += fromCashP;
          lineNeedP -= fromCashP;
        }

        const totalLinePaidP = fromWalletP + fromCashP;
        if (totalLinePaidP > 0n) {
          line.openPaise -= totalLinePaidP;
          headAllocations.push({
            invoice_id: String(iid),
            line_id: String(line.id),
            fee_head_id: String(line.fee_head_id),
            fee_head_name: line.fee_head_name,
            sort_order: line.sort_order,
            allocated_amount: this.core.paiseToRupees(totalLinePaidP),
          });
        }
      }

      if (cashAllocatedToInvP > 0n) {
        await query(
          `INSERT INTO payment_allocation (payment_id, invoice_id, amount)
           VALUES ($1, $2, $3)`,
          [paymentId, iid, this.core.paiseToRupees(cashAllocatedToInvP)]
        );
        allocations.push({ invoice_id: String(iid), amount: this.core.paiseToRupees(cashAllocatedToInvP) });
      }

      const totalInvReductionP = cashAllocatedToInvP + walletAppliedToInvP;
      if (totalInvReductionP > 0n) {
        const curBalP = this.core.toPaise(inv.balance);
        const nextBalP = curBalP > totalInvReductionP ? curBalP - totalInvReductionP : 0n;
        const nextStatus = nextBalP === 0n ? 'paid' : 'partially_paid';
        await query(`UPDATE fee_invoice SET balance = $1, status = $2 WHERE id = $3`, [
          this.core.paiseToRupees(nextBalP),
          nextStatus,
          iid,
        ]);
      }
    }

    // Update student_installment progress
    const totalSettledPaise = (amountPaise - remainingCashPaise) + consumedExcessPaise;
    if (totalSettledPaise > 0n) {
      const targetInstId = dto.installment_id ? Number(dto.installment_id) : null;
      const instRowsRes = await query(
        `SELECT * FROM student_installment
         WHERE student_id = $1 AND status IN ('due', 'partly_paid')
         ORDER BY (CASE WHEN $2::bigint IS NOT NULL AND id = $2 THEN 0 ELSE 1 END) ASC,
                  (CASE WHEN facility = $3 THEN 0 ELSE 1 END) ASC,
                  seq ASC, due_date ASC
         FOR UPDATE`,
        [studentId, targetInstId, facility]
      );
      let remInstP = totalSettledPaise;
      for (const si of instRowsRes.rows) {
        if (remInstP <= 0n) break;
        const amtP = this.core.toPaise(si.amount);
        const paidP = this.core.toPaise(si.paid_amount);
        const dueP = amtP > paidP ? amtP - paidP : 0n;
        if (dueP <= 0n) continue;
        const addP = remInstP >= dueP ? dueP : remInstP;
        remInstP -= addP;
        const nextPaidP = paidP + addP;
        const nextSt = nextPaidP >= amtP ? 'paid' : 'partly_paid';
        await query(`UPDATE student_installment SET paid_amount = $1, status = $2 WHERE id = $3`, [
          this.core.paiseToRupees(nextPaidP),
          nextSt,
          si.id,
        ]);
      }
    }

    // Business Rule 2: Over-payment goes to student_wallet_entry as excess
    let excessWalletPaise = 0n;
    if (remainingCashPaise > 0n) {
      excessWalletPaise = remainingCashPaise;
      await query(
        `INSERT INTO student_wallet_entry (student_id, amount, source, payment_id, remarks)
         VALUES ($1, $2, 'excess_payment', $3, $4)`,
        [
          studentId,
          this.core.paiseToRupees(excessWalletPaise),
          paymentId,
          `Over-payment excess from receipt ${receiptNo}`,
        ]
      );
    }

    // Optional automated Resend receipt email
    const emailCfgRes = await query(
      `SELECT value FROM module_setting WHERE module_code = 'fees' AND key = 'email_recipients' LIMIT 1`
    );
    const emailCfg = emailCfgRes.rows[0]?.value || { send_to_students: true };
    if (emailCfg.send_to_students && student.email) {
      await query(
        `INSERT INTO message (channel, to_person_id, to_address, body, status, provider_ref, sent_at)
         VALUES ('email', $1, $2, $3, 'sent', $4, now())`,
        [
          student.person_id,
          student.email,
          `Fee Receipt ${receiptNo}: Received INR ${this.core.paiseToRupees(amountPaise)} for ${student.full_name} (${student.admission_no || ''}).`,
          `resend_fee_rcpt_${paymentId}`,
        ]
      );
    }

    return {
      payment: {
        ...payIns.rows[0],
        id: String(paymentId),
        amount: this.core.paiseToRupees(amountPaise),
        receipt_date_ist: this.core.formatIstDate(payIns.rows[0].paid_at),
        receipt_datetime_ist: this.core.formatIstDateTime(payIns.rows[0].paid_at),
      },
      allocations,
      head_allocations: headAllocations,
      consumed_previous_excess: this.core.paiseToRupees(consumedExcessPaise),
      excess_to_wallet: this.core.paiseToRupees(excessWalletPaise),
      fines_assessed: computedFines.createdFines,
    };
  }

  async collectPayment(dto: CollectFeePaymentDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => this.collectPaymentInTx(query, dto, user));
  }

  async refundPayment(dto: RefundFeePaymentDto, user?: any) {
    const studentId = Number(dto.student_id);
    const refundPaise = this.core.assertValidMoneyPaise(dto.amount, 'amount', false);
    if (refundPaise <= 0n) {
      throw new HttpException({ title: 'Invalid Refund Amount', code: 'INVALID_REFUND_AMOUNT' }, HttpStatus.BAD_REQUEST);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const stuRes = await query(`SELECT person_id FROM student WHERE id = $1`, [studentId]);
      if (stuRes.rows.length === 0) {
        throw new HttpException({ title: 'Student Not Found', code: 'STUDENT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }

      if (dto.from_excess_wallet !== false) {
        const wRes = await query(
          `SELECT COALESCE(SUM(amount), 0)::numeric(12,2)::text AS bal FROM student_wallet_entry WHERE student_id = $1`,
          [studentId]
        );
        const walletBalP = this.core.toPaise(wRes.rows[0].bal);
        if (walletBalP < refundPaise) {
          throw new HttpException(
            {
              title: 'Insufficient Excess Balance',
              code: 'INSUFFICIENT_EXCESS_BALANCE',
              message: `Available excess wallet balance is INR ${this.core.paiseToRupees(walletBalP)}`,
            },
            HttpStatus.UNPROCESSABLE_ENTITY
          );
        }
      }

      const seriesAlloc = await this.core.allocateSeriesNumberInTx(query, {
        purpose: 'fee_receipt',
        facility: 'academic',
      });
      const receiptNo = `${seriesAlloc.formattedNo}-RFD`;

      const payIns = await query(
        `INSERT INTO payment (
           receipt_no, payer_person_id, amount, mode, refund_of_id, paid_at, collected_by, receipt_series_id, facility
         )
         VALUES ($1, $2, $3, $4, $5, now(), $6, $7, 'academic')
         RETURNING *`,
        [
          receiptNo,
          stuRes.rows[0].person_id,
          this.core.paiseToRupees(-refundPaise),
          dto.mode || 'bank_transfer',
          dto.refund_of_id ? Number(dto.refund_of_id) : null,
          user?.userId ? Number(user.userId) : null,
          seriesAlloc.seriesId,
        ]
      );
      const paymentId = Number(payIns.rows[0].id);

      if (dto.from_excess_wallet !== false) {
        await query(
          `INSERT INTO student_wallet_entry (student_id, amount, source, payment_id, remarks)
           VALUES ($1, $2, 'refund', $3, $4)`,
          [studentId, this.core.paiseToRupees(-refundPaise), paymentId, dto.remarks || `Excess refund ${receiptNo}`]
        );
      }

      return {
        ...payIns.rows[0],
        id: String(paymentId),
        amount: this.core.paiseToRupees(-refundPaise),
      };
    });
  }

  // Fee Receipts (payment)
  async listReceipts(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const cfg = await this.core.getGeneralConfigInTx(query);
      const includeCancelled =
        filters.include_cancelled !== undefined
          ? filters.include_cancelled === 'true' || filters.include_cancelled === true
          : Boolean(cfg.display_cancelled_receipts_default || filters.show_all === 'true');
      const mode = filters.mode && filters.mode !== 'all' ? String(filters.mode) : null;
      const facility = filters.facility && filters.facility !== 'all' ? String(filters.facility) : null;
      const fromDate = filters.from_date ? String(filters.from_date).slice(0, 10) : null;
      const toDate = filters.to_date ? String(filters.to_date).slice(0, 10) : null;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
      const page = Math.max(1, Number(filters.page) || 1);
      const limit = Math.min(250, Math.max(1, Number(filters.limit) || 50));
      const offset = (page - 1) * limit;

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM payment pay
         LEFT JOIN person p ON p.id = pay.payer_person_id
         LEFT JOIN student s ON s.person_id = p.id
         WHERE ($1::boolean = true OR pay.is_cancelled = false)
           AND ($2::text IS NULL OR pay.mode = $2)
           AND ($3::text IS NULL OR pay.facility = $3)
           AND ($4::date IS NULL OR (pay.paid_at AT TIME ZONE 'Asia/Kolkata')::date >= $4::date)
           AND ($5::date IS NULL OR (pay.paid_at AT TIME ZONE 'Asia/Kolkata')::date <= $5::date)
           AND ($6::text IS NULL OR pay.receipt_no ILIKE $6 OR COALESCE(s.admission_no, '') ILIKE $6 OR TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) ILIKE $6)`,
        [includeCancelled, mode, facility, fromDate, toDate, search]
      );

      const res = await query(
        `SELECT pay.*,
                s.id AS student_id,
                s.admission_no,
                s.grn_no,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS student_name,
                ba.account_name AS bank_account_name,
                u.username AS collected_by_username
         FROM payment pay
         LEFT JOIN person p ON p.id = pay.payer_person_id
         LEFT JOIN student s ON s.person_id = p.id
         LEFT JOIN bank_account ba ON ba.id = pay.bank_account_id
         LEFT JOIN app_user u ON u.id = pay.collected_by
         WHERE ($1::boolean = true OR pay.is_cancelled = false)
           AND ($2::text IS NULL OR pay.mode = $2)
           AND ($3::text IS NULL OR pay.facility = $3)
           AND ($4::date IS NULL OR (pay.paid_at AT TIME ZONE 'Asia/Kolkata')::date >= $4::date)
           AND ($5::date IS NULL OR (pay.paid_at AT TIME ZONE 'Asia/Kolkata')::date <= $5::date)
           AND ($6::text IS NULL OR pay.receipt_no ILIKE $6 OR COALESCE(s.admission_no, '') ILIKE $6 OR TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) ILIKE $6)
         ORDER BY pay.paid_at DESC, pay.id DESC
         LIMIT $7 OFFSET $8`,
        [includeCancelled, mode, facility, fromDate, toDate, search, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          student_id: r.student_id ? String(r.student_id) : null,
          amount: this.core.paiseToRupees(this.core.toPaise(r.amount)),
          receipt_date_ist: this.core.formatIstDate(r.paid_at),
          receipt_datetime_ist: this.core.formatIstDateTime(r.paid_at),
          instrument_date_ist: this.core.formatIstDate(r.instrument_date),
        })),
        total: countRes.rows[0].total,
        page,
        limit,
      };
    });
  }

  async getReceipt(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Receipt Not Found', code: 'RECEIPT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT pay.*,
                s.id AS student_id,
                s.admission_no,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS student_name,
                ba.account_name AS bank_account_name,
                lv.label AS bank_name
         FROM payment pay
         LEFT JOIN person p ON p.id = pay.payer_person_id
         LEFT JOIN student s ON s.person_id = p.id
         LEFT JOIN bank_account ba ON ba.id = pay.bank_account_id
         LEFT JOIN lookup_value lv ON lv.id = ba.bank_name_id
         WHERE pay.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException({ title: 'Receipt Not Found', code: 'RECEIPT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const allocRes = await query(`SELECT * FROM payment_allocation WHERE payment_id = $1`, [id]);
      const denomRes = await query(`SELECT * FROM cash_denomination WHERE payment_id = $1 ORDER BY face_value DESC`, [id]);
      const r = res.rows[0];
      return {
        ...r,
        id: String(r.id),
        student_id: r.student_id ? String(r.student_id) : null,
        amount: this.core.paiseToRupees(this.core.toPaise(r.amount)),
        receipt_date_ist: this.core.formatIstDate(r.paid_at),
        receipt_datetime_ist: this.core.formatIstDateTime(r.paid_at),
        allocations: allocRes.rows.map((a: any) => ({
          invoice_id: String(a.invoice_id),
          amount: this.core.paiseToRupees(this.core.toPaise(a.amount)),
        })),
        denominations: denomRes.rows,
      };
    });
  }

  async updateReceipt(idRaw: string, dto: UpdateFeeReceiptDto) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Receipt Not Found', code: 'RECEIPT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM payment WHERE id = $1`, [id]);
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Receipt Not Found', code: 'RECEIPT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const cur = curRes.rows[0];
      const upd = await query(
        `UPDATE payment
         SET mode = COALESCE($1, mode),
             payment_mode_id = $2,
             bank_account_id = $3,
             instrument_no = COALESCE($4, instrument_no),
             instrument_date = COALESCE($5::date, instrument_date)
         WHERE id = $6 RETURNING *`,
        [
          dto.mode || null,
          dto.payment_mode_id !== undefined ? (dto.payment_mode_id ? Number(dto.payment_mode_id) : null) : cur.payment_mode_id,
          dto.bank_account_id !== undefined ? (dto.bank_account_id ? Number(dto.bank_account_id) : null) : cur.bank_account_id,
          dto.instrument_no !== undefined ? dto.instrument_no : null,
          dto.instrument_date || null,
          id,
        ]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  /**
   * Business Rule 3: Cancelled receipts keep their number; invoice/wallet balances are reversed cleanly.
   */
  async cancelReceipt(idRaw: string, dto: CancelFeeReceiptDto) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Receipt Not Found', code: 'RECEIPT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM payment WHERE id = $1 FOR UPDATE`, [id]);
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Receipt Not Found', code: 'RECEIPT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const pay = curRes.rows[0];
      if (pay.is_cancelled) {
        return { ...pay, id: String(pay.id), already_cancelled: true };
      }

      // Reverse payment_allocation on fee_invoice
      const allocRes = await query(`SELECT * FROM payment_allocation WHERE payment_id = $1`, [id]);
      for (const al of allocRes.rows) {
        const revP = this.core.toPaise(al.amount);
        const invRes = await query(`SELECT id, total, balance FROM fee_invoice WHERE id = $1 FOR UPDATE`, [al.invoice_id]);
        if (invRes.rows.length > 0) {
          const inv = invRes.rows[0];
          const nextBalP = this.core.toPaise(inv.balance) + revP;
          const totalP = this.core.toPaise(inv.total);
          const nextStatus = nextBalP >= totalP ? 'open' : 'partially_paid';
          await query(`UPDATE fee_invoice SET balance = $1, status = $2 WHERE id = $3`, [
            this.core.paiseToRupees(nextBalP),
            nextStatus,
            inv.id,
          ]);
        }
      }

      // Reverse wallet entries created by this receipt (both excess_payment and consumed)
      const wRes = await query(`SELECT * FROM student_wallet_entry WHERE payment_id = $1`, [id]);
      for (const w of wRes.rows) {
        const wPaise = this.core.toPaise(w.amount);
        if (wPaise !== 0n) {
          await query(
            `INSERT INTO student_wallet_entry (student_id, amount, source, payment_id, remarks)
             VALUES ($1, $2, 'adjustment', $3, $4)`,
            [w.student_id, this.core.paiseToRupees(-wPaise), id, `Reversal for cancelled receipt ${pay.receipt_no}`]
          );
        }
      }

      const upd = await query(
        `UPDATE payment
         SET is_cancelled = true,
             cancel_reason = $1
         WHERE id = $2
         RETURNING *`,
        [dto.cancel_reason.trim(), id]
      );

      return {
        ...upd.rows[0],
        id: String(upd.rows[0].id),
        receipt_no: upd.rows[0].receipt_no,
        amount: this.core.paiseToRupees(this.core.toPaise(upd.rows[0].amount)),
      };
    });
  }

  getReceiptImportTemplate(): string {
    return [
      'admission_no,amount,mode,facility,receipt_date,instrument_no,instrument_date',
      'ADM-2026-0001,25000.00,upi,academic,2026-08-10,UTR9988776655,2026-08-10',
    ].join('\n');
  }

  async importReceipts(dto: ImportFeeCsvDto, user?: any) {
    const rows = this.core.parseCsvRows(dto.csv);
    return this.tenantDb.execute(async ({ query }) => {
      const stuRes = await query(`SELECT id, admission_no, erp_id FROM student`);
      const validModes = new Set(['cash', 'cheque', 'dd', 'card', 'upi', 'netbanking', 'emi', 'bank_transfer']);
      const errors: Array<{ row: number; error: string }> = [];
      const createdReceiptIds: string[] = [];

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNum = i + 2;
        const admNo = (r.admission_no || '').trim();
        const amtRaw = (r.amount || '').trim();
        const mode = (r.mode || 'cash').trim().toLowerCase();
        const facility = (r.facility || 'academic').trim().toLowerCase();

        const stu = stuRes.rows.find(
          (s: any) =>
            (s.admission_no && s.admission_no.toLowerCase() === admNo.toLowerCase()) ||
            (s.erp_id && s.erp_id.toLowerCase() === admNo.toLowerCase())
        );
        if (!stu) {
          errors.push({ row: rowNum, error: `Student '${admNo}' not found` });
          continue;
        }
        if (!/^\d+(\.\d{1,2})?$/.test(amtRaw) || this.core.toPaise(amtRaw) <= 0n) {
          errors.push({ row: rowNum, error: `Invalid positive decimal amount '${amtRaw}'` });
          continue;
        }
        if (!validModes.has(mode)) {
          errors.push({ row: rowNum, error: `Invalid payment mode '${mode}'` });
          continue;
        }

        const collected = await this.collectPaymentInTx(
          query,
          {
            student_id: stu.id,
            amount: amtRaw,
            mode,
            facility,
            receipt_date: r.receipt_date || undefined,
            instrument_no: r.instrument_no || undefined,
            instrument_date: r.instrument_date || undefined,
          },
          user,
          { bypassStaffRestriction: true }
        );
        createdReceiptIds.push(collected.payment.id);
      }

      const okRows = rows.length - errors.length;
      const jobIns = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
         VALUES ('fees', 'payment', 'insert', $1, $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id`,
        [
          errors.length > 0 && okRows === 0 ? 'failed' : 'done',
          rows.length,
          okRows,
          errors.length,
          JSON.stringify(errors),
          user?.userId ? Number(user.userId) : null,
        ]
      );
      const errorCsv =
        errors.length > 0
          ? ['row,error', ...errors.map((e) => `${e.row},${this.core.escapeCsv(e.error)}`)].join('\n')
          : null;

      return {
        import_job_id: String(jobIns.rows[0].id),
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
        error_csv: errorCsv,
        created_receipt_ids: createdReceiptIds,
      };
    });
  }

  async exportReceipts(filters: Record<string, any> = {}, user?: any) {
    const listed = await this.listReceipts({ ...filters, limit: 1000 });
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['receipt_no,receipt_datetime_ist,admission_no,student_name,facility,mode,instrument_no,amount,is_cancelled,cancel_reason'];
      for (const r of listed.data) {
        lines.push(
          [
            this.core.escapeCsv(r.receipt_no),
            this.core.escapeCsv(r.receipt_datetime_ist || ''),
            this.core.escapeCsv(r.admission_no || ''),
            this.core.escapeCsv(r.student_name || ''),
            r.facility,
            r.mode,
            this.core.escapeCsv(r.instrument_no || ''),
            r.amount,
            r.is_cancelled,
            this.core.escapeCsv(r.cancel_reason || ''),
          ].join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.core.recordExportJobInTx(query, 'fee_receipts_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, total: listed.data.length };
    });
  }

  // =========================================================================
  // 3. CHALLAN V1 & V2 (challan, number_series)
  // =========================================================================

  async listChallans(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const status = filters.status && filters.status !== 'all' ? String(filters.status) : null;
      const stuId = filters.student_id ? Number(filters.student_id) : null;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
      const page = Math.max(1, Number(filters.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(filters.limit) || 50));
      const offset = (page - 1) * limit;

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM challan ch
         JOIN student s ON s.id = ch.student_id
         JOIN person p ON p.id = s.person_id
         WHERE ($1::text IS NULL OR ch.status = $1)
           AND ($2::bigint IS NULL OR ch.student_id = $2)
           AND ($3::text IS NULL OR ch.challan_no ILIKE $3 OR COALESCE(ch.bank_txn_ref, '') ILIKE $3 OR COALESCE(s.admission_no, '') ILIKE $3 OR TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ILIKE $3)`,
        [status, stuId, search]
      );

      const res = await query(
        `SELECT ch.*,
                s.admission_no,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                ba.account_name AS bank_account_name,
                ba.ifsc AS bank_ifsc,
                pay.receipt_no AS payment_receipt_no
         FROM challan ch
         JOIN student s ON s.id = ch.student_id
         JOIN person p ON p.id = s.person_id
         LEFT JOIN bank_account ba ON ba.id = ch.bank_account_id
         LEFT JOIN payment pay ON pay.id = ch.payment_id
         WHERE ($1::text IS NULL OR ch.status = $1)
           AND ($2::bigint IS NULL OR ch.student_id = $2)
           AND ($3::text IS NULL OR ch.challan_no ILIKE $3 OR COALESCE(ch.bank_txn_ref, '') ILIKE $3 OR COALESCE(s.admission_no, '') ILIKE $3 OR TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ILIKE $3)
         ORDER BY ch.id DESC
         LIMIT $4 OFFSET $5`,
        [status, stuId, search, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          student_id: String(r.student_id),
          amount: this.core.paiseToRupees(this.core.toPaise(r.amount)),
          paid_on_ist: this.core.formatIstDate(r.paid_on),
          created_at_ist: this.core.formatIstDateTime(r.created_at),
        })),
        total: countRes.rows[0].total,
        page,
        limit,
      };
    });
  }

  async createChallan(dto: CreateChallanDto) {
    const amountPaise = this.core.assertValidMoneyPaise(dto.amount, 'amount', false);
    return this.tenantDb.execute(async ({ query }) => {
      const seriesAlloc = await this.core.allocateSeriesNumberInTx(query, {
        purpose: 'challan',
        explicitSeriesId: dto.series_id ? Number(dto.series_id) : null,
      });

      const linesJson = Array.isArray(dto.lines) && dto.lines.length > 0
        ? dto.lines
        : [{ description: 'Academic Fee Challan', amount: this.core.paiseToRupees(amountPaise), invoice_id: dto.invoice_id || null }];

      const ins = await query(
        `INSERT INTO challan (series_id, challan_no, student_id, bank_account_id, amount, lines, status)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'generated')
         RETURNING *`,
        [
          seriesAlloc.seriesId,
          seriesAlloc.formattedNo,
          Number(dto.student_id),
          dto.bank_account_id ? Number(dto.bank_account_id) : null,
          this.core.paiseToRupees(amountPaise),
          JSON.stringify(linesJson),
        ]
      );

      return {
        ...ins.rows[0],
        id: String(ins.rows[0].id),
        amount: this.core.paiseToRupees(amountPaise),
      };
    });
  }

  async updateChallan(idRaw: string, dto: UpdateChallanDto) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM challan WHERE id = $1`, [id]);
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Challan Not Found', code: 'CHALLAN_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const cur = curRes.rows[0];
      const upd = await query(
        `UPDATE challan
         SET bank_account_id = $1,
             bank_txn_ref = COALESCE($2, bank_txn_ref),
             status = COALESCE($3, status),
             paid_on = COALESCE($4::date, paid_on)
         WHERE id = $5 RETURNING *`,
        [
          dto.bank_account_id !== undefined ? (dto.bank_account_id ? Number(dto.bank_account_id) : null) : cur.bank_account_id,
          dto.bank_txn_ref !== undefined ? dto.bank_txn_ref : null,
          dto.status || null,
          dto.paid_on || null,
          id,
        ]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async verifyChallan(idRaw: string, dto: VerifyFeeChallanDto, user?: any) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const chRes = await query(`SELECT * FROM challan WHERE id = $1 FOR UPDATE`, [id]);
      if (chRes.rows.length === 0) {
        throw new HttpException({ title: 'Challan Not Found', code: 'CHALLAN_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const ch = chRes.rows[0];
      if (ch.status === 'verified' && ch.payment_id) {
        return { ...ch, id: String(ch.id), already_verified: true };
      }

      const txnRef = dto.bank_txn_ref?.trim() || ch.bank_txn_ref || `CHLN-REF-${ch.challan_no}`;
      const paidOn = dto.paid_on || (ch.paid_on ? this.core.toIsoDate(ch.paid_on) : new Date().toISOString().slice(0, 10));
      const invIdFromLines = Array.isArray(ch.lines) && ch.lines[0]?.invoice_id ? Number(ch.lines[0].invoice_id) : undefined;

      const collected = await this.collectPaymentInTx(
        query,
        {
          student_id: ch.student_id,
          invoice_id: invIdFromLines,
          amount: this.core.paiseToRupees(this.core.toPaise(ch.amount)),
          mode: dto.mode || 'bank_transfer',
          facility: 'academic',
          bank_account_id: ch.bank_account_id || undefined,
          instrument_no: txnRef,
          instrument_date: paidOn,
          receipt_date: paidOn,
        },
        user,
        { gatewayRef: txnRef, bypassStaffRestriction: true }
      );

      const upd = await query(
        `UPDATE challan
         SET status = 'verified',
             bank_txn_ref = $1,
             paid_on = $2::date,
             payment_id = $3,
             verified_by = $4
         WHERE id = $5 RETURNING *`,
        [txnRef, paidOn, Number(collected.payment.id), user?.userId ? Number(user.userId) : null, id]
      );

      return {
        challan: { ...upd.rows[0], id: String(upd.rows[0].id), amount: this.core.paiseToRupees(this.core.toPaise(upd.rows[0].amount)) },
        payment: collected.payment,
      };
    });
  }

  getChallanImportTemplate(): string {
    return [
      'admission_no,challan_no,amount,bank_txn_ref,paid_on,status',
      'ADM-2026-0001,CHL-2026-0099,20000.00,NEFT-TXN-889900,2026-08-12,verified',
    ].join('\n');
  }

  /**
   * V2 Fix: Ensures bank_txn_ref (Transaction ID) is persisted on both challan.bank_txn_ref and payment.instrument_no!
   */
  async importChallans(dto: ImportFeeCsvDto, user?: any) {
    const rows = this.core.parseCsvRows(dto.csv);
    return this.tenantDb.execute(async ({ query }) => {
      const stuRes = await query(`SELECT id, admission_no, erp_id FROM student`);
      const errors: Array<{ row: number; error: string }> = [];
      const importedChallanIds: string[] = [];

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNum = i + 2;
        const admNo = (r.admission_no || '').trim();
        const amtRaw = (r.amount || '').trim();
        const txnRef = (r.bank_txn_ref || r.transaction_id || '').trim();
        const status = ((r.status || 'generated').trim().toLowerCase()) as any;

        const stu = stuRes.rows.find(
          (s: any) =>
            (s.admission_no && s.admission_no.toLowerCase() === admNo.toLowerCase()) ||
            (s.erp_id && s.erp_id.toLowerCase() === admNo.toLowerCase())
        );
        if (!stu) {
          errors.push({ row: rowNum, error: `Student '${admNo}' not found` });
          continue;
        }
        if (!/^\d+(\.\d{1,2})?$/.test(amtRaw) || this.core.toPaise(amtRaw) <= 0n) {
          errors.push({ row: rowNum, error: `Invalid positive decimal amount '${amtRaw}'` });
          continue;
        }
        if (!['generated', 'paid', 'verified', 'cancelled'].includes(status)) {
          errors.push({ row: rowNum, error: `Invalid challan status '${status}'` });
          continue;
        }

        let challanNo = (r.challan_no || '').trim();
        let seriesId: number | null = null;
        if (!challanNo) {
          const sa = await this.core.allocateSeriesNumberInTx(query, { purpose: 'challan' });
          seriesId = sa.seriesId;
          challanNo = sa.formattedNo;
        }

        const amtStr = this.core.paiseToRupees(this.core.toPaise(amtRaw));
        const paidOn = r.paid_on || (status === 'verified' || status === 'paid' ? new Date().toISOString().slice(0, 10) : null);

        const insCh = await query(
          `INSERT INTO challan (series_id, challan_no, student_id, amount, lines, status, bank_txn_ref, paid_on)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8::date)
           ON CONFLICT (institution_id, challan_no)
           DO UPDATE SET bank_txn_ref = COALESCE(EXCLUDED.bank_txn_ref, challan.bank_txn_ref),
                         paid_on = COALESCE(EXCLUDED.paid_on, challan.paid_on),
                         status = EXCLUDED.status
           RETURNING *`,
          [
            seriesId,
            challanNo,
            stu.id,
            amtStr,
            JSON.stringify([{ description: 'Imported Bank Challan', amount: amtStr }]),
            status === 'verified' ? 'paid' : status,
            txnRef || null,
            paidOn,
          ]
        );
        const chRow = insCh.rows[0];

        if (status === 'verified' && !chRow.payment_id) {
          const collected = await this.collectPaymentInTx(
            query,
            {
              student_id: stu.id,
              amount: amtStr,
              mode: 'bank_transfer',
              facility: 'academic',
              instrument_no: txnRef || challanNo,
              instrument_date: paidOn || undefined,
              receipt_date: paidOn || undefined,
            },
            user,
            { gatewayRef: txnRef || challanNo, bypassStaffRestriction: true }
          );
          await query(
            `UPDATE challan SET status = 'verified', payment_id = $1, bank_txn_ref = $2, verified_by = $3 WHERE id = $4`,
            [Number(collected.payment.id), txnRef || challanNo, user?.userId ? Number(user.userId) : null, chRow.id]
          );
        }

        importedChallanIds.push(String(chRow.id));
      }

      const okRows = rows.length - errors.length;
      const jobIns = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
         VALUES ('fees', 'challan', 'upsert', $1, $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id`,
        [
          errors.length > 0 && okRows === 0 ? 'failed' : 'done',
          rows.length,
          okRows,
          errors.length,
          JSON.stringify(errors),
          user?.userId ? Number(user.userId) : null,
        ]
      );
      const errorCsv =
        errors.length > 0
          ? ['row,error', ...errors.map((e) => `${e.row},${this.core.escapeCsv(e.error)}`)].join('\n')
          : null;

      return {
        import_job_id: String(jobIns.rows[0].id),
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
        error_csv: errorCsv,
        imported_challan_ids: importedChallanIds,
      };
    });
  }

  async exportChallans(filters: Record<string, any> = {}, user?: any) {
    const listed = await this.listChallans({ ...filters, limit: 1000 });
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['challan_no,admission_no,student_name,amount,status,bank_txn_ref,paid_on_ist,payment_receipt_no'];
      for (const c of listed.data) {
        lines.push(
          [
            this.core.escapeCsv(c.challan_no),
            this.core.escapeCsv(c.admission_no || ''),
            this.core.escapeCsv(c.student_name || ''),
            c.amount,
            c.status,
            this.core.escapeCsv(c.bank_txn_ref || ''),
            this.core.escapeCsv(c.paid_on_ist || ''),
            this.core.escapeCsv(c.payment_receipt_no || ''),
          ].join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.core.recordExportJobInTx(query, 'challans_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, total: listed.data.length };
    });
  }
}
