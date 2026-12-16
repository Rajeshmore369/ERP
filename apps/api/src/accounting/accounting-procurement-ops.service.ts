import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { AccountingCoreService } from './accounting-core.service.js';
import {
  CreateAccountingItemDto,
  CreatePurchaseRequestDto,
  UpdatePurchaseRequestDto,
  ShareRequirementWithVendorsDto,
  CreateQuotationDto,
  GeneratePurchaseOrderDto,
  DecidePurchaseOrderDto,
  CreateExpenseDto,
  UpdateExpenseDto,
  CreateExpenseBillDto,
  ImportAccountingCsvDto,
  CreateVendorBillDto,
  CreateVendorPaymentDto,
  CreateCashbookEntryDto,
  UpdateCashbookEntryDto,
  InactivateCashbookEntryDto,
  PrintAccountingDocumentDto,
} from './dto/accounting.dto.js';

export const ACCOUNTING_REPORTS_CATALOG = [
  {
    code: 'vendor_list',
    title: 'Vendor List Report',
    description: 'Complete directory of active and inactive suppliers & manufacturers with GSTIN, PAN, and PO counts.',
  },
  {
    code: 'purchase_request',
    title: 'Purchase Request Report',
    description: 'Department-wise purchase requests, line items, quotation counts, and conversion status.',
  },
  {
    code: 'purchase_order',
    title: 'Purchase Order Report',
    description: 'Purchase orders with vendor details, approval status, dispatch timestamps, and order values.',
  },
  {
    code: 'expense_list',
    title: 'Expense List Report',
    description: 'Departmental expenses with estimated amounts, posted bills subtotals, and budget variances.',
  },
  {
    code: 'cashbook_balance_summary',
    title: 'Cash-book Balance Summary Report',
    description: 'Date-range and department-filtered Cash In, Cash Out, and net cashbook balance register.',
  },
];

@Injectable()
export class AccountingProcurementOpsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly core: AccountingCoreService
  ) {}

  // =========================================================================
  // 1. ITEMS HELPER (item)
  // =========================================================================

  async listItems() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT id, name, category, unit, is_asset FROM item ORDER BY name ASC LIMIT 300`);
      return { data: res.rows.map((r: any) => ({ ...r, id: String(r.id) })), total: res.rows.length };
    });
  }

  async createItem(dto: CreateAccountingItemDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO item (name, category, unit, is_asset)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [dto.name.trim(), dto.category?.trim() || null, dto.unit?.trim() || 'nos', Boolean(dto.is_asset)]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  private async resolveOrCreateItemInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    itemIdRaw?: string | number | null,
    itemNameRaw?: string | null,
    unitRaw?: string | null
  ): Promise<{ id: number; name: string; unit: string }> {
    if (itemIdRaw) {
      const res = await query(`SELECT id, name, unit FROM item WHERE id = $1`, [Number(itemIdRaw)]);
      if (res.rows.length > 0) {
        return { id: Number(res.rows[0].id), name: res.rows[0].name, unit: res.rows[0].unit };
      }
    }
    const cleanName = (itemNameRaw || 'General Procurement Item').trim();
    const existing = await query(`SELECT id, name, unit FROM item WHERE LOWER(name) = LOWER($1) LIMIT 1`, [cleanName]);
    if (existing.rows.length > 0) {
      return { id: Number(existing.rows[0].id), name: existing.rows[0].name, unit: existing.rows[0].unit };
    }
    const ins = await query(
      `INSERT INTO item (name, unit) VALUES ($1, $2) RETURNING id, name, unit`,
      [cleanName, (unitRaw || 'nos').trim()]
    );
    return { id: Number(ins.rows[0].id), name: ins.rows[0].name, unit: ins.rows[0].unit };
  }

  private async resolveRequesterEmployeeIdInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    explicitEmployeeId?: string | number | null,
    user?: any
  ): Promise<number> {
    if (explicitEmployeeId) {
      const eRes = await query(`SELECT id FROM employee WHERE id = $1`, [Number(explicitEmployeeId)]);
      if (eRes.rows.length > 0) return Number(eRes.rows[0].id);
    }
    if (user?.personId) {
      const eRes = await query(`SELECT id FROM employee WHERE person_id = $1 LIMIT 1`, [Number(user.personId)]);
      if (eRes.rows.length > 0) return Number(eRes.rows[0].id);
    }
    const anyEmp = await query(`SELECT id FROM employee ORDER BY id ASC LIMIT 1`);
    if (anyEmp.rows.length > 0) return Number(anyEmp.rows[0].id);

    // Fallback: create an accounting staff employee record linked to current user's person or new person
    let personId = user?.personId ? Number(user.personId) : null;
    if (!personId) {
      const pIns = await query(
        `INSERT INTO person (first_name, last_name) VALUES ('Procurement', 'Officer') RETURNING id`
      );
      personId = Number(pIns.rows[0].id);
    }
    const empIns = await query(
      `INSERT INTO employee (person_id, employee_code, designation, staff_type)
       VALUES ($1, $2, 'Procurement Officer', 'non_teaching')
       ON CONFLICT (person_id) DO UPDATE SET designation = EXCLUDED.designation
       RETURNING id`,
      [personId, `EMP-ACC-${Date.now().toString().slice(-5)}`]
    );
    return Number(empIns.rows[0].id);
  }

  // =========================================================================
  // 2. PURCHASE REQUESTS & QUOTATIONS (purchase_request, quotation)
  // =========================================================================

  async listPurchaseRequests(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const status = filters.status && filters.status !== 'all' ? String(filters.status) : null;
      const deptId = filters.department_id && filters.department_id !== 'all' ? Number(filters.department_id) : null;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
      const page = Math.max(1, Number(filters.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(filters.limit) || 50));
      const offset = (page - 1) * limit;

      const res = await query(
        `SELECT pr.*,
                d.name AS department_name,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS requested_by_name,
                dt.name AS po_template_name,
                (SELECT COUNT(*)::int FROM quotation q WHERE q.request_id = pr.id) AS quotations_count
         FROM purchase_request pr
         JOIN employee e ON e.id = pr.requested_by
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = pr.department_id
         LEFT JOIN document_template dt ON dt.id = pr.template_id
         WHERE ($1::text IS NULL OR pr.status = $1)
           AND ($2::bigint IS NULL OR pr.department_id = $2)
           AND ($3::text IS NULL OR COALESCE(pr.notes, '') ILIKE $3 OR COALESCE(d.name, '') ILIKE $3 OR TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ILIKE $3)
         ORDER BY pr.id DESC
         LIMIT $4 OFFSET $5`,
        [status, deptId, search, limit, offset]
      );

      const ids = res.rows.map((r: any) => Number(r.id));
      const linesByReq = new Map<number, any[]>();
      if (ids.length > 0) {
        const lRes = await query(
          `SELECT prl.*, it.name AS item_name, it.unit
           FROM purchase_request_line prl
           JOIN item it ON it.id = prl.item_id
           WHERE prl.request_id = ANY($1::bigint[])
           ORDER BY prl.id ASC`,
          [ids]
        );
        for (const l of lRes.rows) {
          const rid = Number(l.request_id);
          const arr = linesByReq.get(rid) || [];
          arr.push({
            ...l,
            id: String(l.id),
            request_id: String(rid),
            item_id: String(l.item_id),
            qty: this.core.paiseToRupees(this.core.toPaise(l.qty)),
          });
          linesByReq.set(rid, arr);
        }
      }

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          requested_by: String(r.requested_by),
          department_id: r.department_id ? String(r.department_id) : null,
          template_id: r.template_id ? String(r.template_id) : null,
          created_at_ist: this.core.formatIstDateTime(r.created_at),
          lines: linesByReq.get(Number(r.id)) || [],
        })),
        total: res.rows.length,
        page,
        limit,
      };
    });
  }

  async getPurchaseRequest(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Purchase Request Not Found', code: 'PR_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT pr.*,
                d.name AS department_name,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS requested_by_name,
                dt.name AS po_template_name
         FROM purchase_request pr
         JOIN employee e ON e.id = pr.requested_by
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = pr.department_id
         LEFT JOIN document_template dt ON dt.id = pr.template_id
         WHERE pr.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException({ title: 'Purchase Request Not Found', code: 'PR_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }

      const lRes = await query(
        `SELECT prl.*, it.name AS item_name, it.unit
         FROM purchase_request_line prl
         JOIN item it ON it.id = prl.item_id
         WHERE prl.request_id = $1
         ORDER BY prl.id ASC`,
        [id]
      );
      const qRes = await query(
        `SELECT q.*, v.name AS vendor_name, v.email AS vendor_email, v.gstin AS vendor_gstin
         FROM quotation q
         JOIN vendor v ON v.id = q.vendor_id
         WHERE q.request_id = $1
         ORDER BY q.total ASC NULLS LAST, q.id ASC`,
        [id]
      );

      const pr = res.rows[0];
      return {
        ...pr,
        id: String(pr.id),
        requested_by: String(pr.requested_by),
        department_id: pr.department_id ? String(pr.department_id) : null,
        template_id: pr.template_id ? String(pr.template_id) : null,
        created_at_ist: this.core.formatIstDateTime(pr.created_at),
        lines: lRes.rows.map((l: any) => ({
          ...l,
          id: String(l.id),
          request_id: String(id),
          item_id: String(l.item_id),
          qty: this.core.paiseToRupees(this.core.toPaise(l.qty)),
        })),
        quotations: qRes.rows.map((q: any) => ({
          ...q,
          id: String(q.id),
          request_id: String(id),
          vendor_id: String(q.vendor_id),
          total: this.core.paiseToRupees(this.core.toPaise(q.total)),
          received_on_ist: this.core.formatIstDate(q.received_on),
        })),
      };
    });
  }

  async createPurchaseRequest(dto: CreatePurchaseRequestDto, user?: any) {
    if (!Array.isArray(dto.lines) || dto.lines.length === 0) {
      throw new HttpException({ title: 'Lines Required', code: 'PR_LINES_REQUIRED' }, HttpStatus.BAD_REQUEST);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const empId = await this.resolveRequesterEmployeeIdInTx(query, dto.requested_by, user);
      const ins = await query(
        `INSERT INTO purchase_request (requested_by, department_id, template_id, notes, status)
         VALUES ($1, $2, $3, $4, 'draft')
         RETURNING *`,
        [
          empId,
          dto.department_id ? Number(dto.department_id) : null,
          dto.template_id ? Number(dto.template_id) : null,
          dto.notes?.trim() || null,
        ]
      );
      const prId = Number(ins.rows[0].id);

      const insertedLines: any[] = [];
      for (const l of dto.lines) {
        const qtyP = this.core.assertValidMoneyPaise(l.qty, 'qty', false);
        const item = await this.resolveOrCreateItemInTx(query, l.item_id, l.item_name, l.unit);
        const lIns = await query(
          `INSERT INTO purchase_request_line (request_id, item_id, qty)
           VALUES ($1, $2, $3) RETURNING *`,
          [prId, item.id, this.core.paiseToRupees(qtyP)]
        );
        insertedLines.push({
          ...lIns.rows[0],
          id: String(lIns.rows[0].id),
          item_id: String(item.id),
          item_name: item.name,
          unit: item.unit,
          qty: this.core.paiseToRupees(qtyP),
        });
      }

      return {
        ...ins.rows[0],
        id: String(prId),
        template_id: ins.rows[0].template_id ? String(ins.rows[0].template_id) : null,
        lines: insertedLines,
      };
    });
  }

  async updatePurchaseRequest(idRaw: string, dto: UpdatePurchaseRequestDto) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM purchase_request WHERE id = $1`, [id]);
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Purchase Request Not Found', code: 'PR_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const cur = curRes.rows[0];
      const upd = await query(
        `UPDATE purchase_request
         SET department_id = $1,
             template_id = $2,
             notes = COALESCE($3, notes),
             status = COALESCE($4, status)
         WHERE id = $5 RETURNING *`,
        [
          dto.department_id !== undefined ? (dto.department_id ? Number(dto.department_id) : null) : cur.department_id,
          dto.template_id !== undefined ? (dto.template_id ? Number(dto.template_id) : null) : cur.template_id,
          dto.notes !== undefined ? dto.notes : null,
          dto.status || null,
          id,
        ]
      );

      if (Array.isArray(dto.lines) && dto.lines.length > 0) {
        await query(`DELETE FROM purchase_request_line WHERE request_id = $1`, [id]);
        for (const l of dto.lines) {
          const qtyP = this.core.assertValidMoneyPaise(l.qty, 'qty', false);
          const item = await this.resolveOrCreateItemInTx(query, l.item_id, l.item_name, l.unit);
          await query(`INSERT INTO purchase_request_line (request_id, item_id, qty) VALUES ($1, $2, $3)`, [
            id,
            item.id,
            this.core.paiseToRupees(qtyP),
          ]);
        }
      }

      return { ...upd.rows[0], id: String(id) };
    });
  }

  async deletePurchaseRequest(idRaw: string) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE purchase_request SET status = 'cancelled' WHERE id = $1 RETURNING id`,
        [id]
      );
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Purchase Request Not Found', code: 'PR_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { cancelled: true, id: String(id) };
    });
  }

  /**
   * Feature: "Share Requirement with Vendor"
   */
  async shareRequirementWithVendors(idRaw: string, dto: ShareRequirementWithVendorsDto) {
    const id = Number(idRaw);
    const vendorIds = (dto.vendor_ids || []).map(Number).filter((n) => Number.isFinite(n) && n > 0);
    if (vendorIds.length === 0) {
      throw new HttpException({ title: 'Vendors Required', code: 'VENDORS_REQUIRED' }, HttpStatus.BAD_REQUEST);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const prRes = await query(`SELECT * FROM purchase_request WHERE id = $1`, [id]);
      if (prRes.rows.length === 0) {
        throw new HttpException({ title: 'Purchase Request Not Found', code: 'PR_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const linesRes = await query(
        `SELECT prl.qty, it.name, it.unit
         FROM purchase_request_line prl JOIN item it ON it.id = prl.item_id
         WHERE prl.request_id = $1`,
        [id]
      );
      const summary = linesRes.rows.map((l: any) => `${l.name} (${l.qty} ${l.unit})`).join(', ');
      const vendorsRes = await query(`SELECT id, name, email FROM vendor WHERE id = ANY($1::bigint[])`, [vendorIds]);

      let sharedCount = 0;
      for (const v of vendorsRes.rows) {
        const addr = v.email || `procurement-vendor-${v.id}@vendor.local`;
        await query(
          `INSERT INTO message (channel, to_address, body, status, provider_ref, sent_at)
           VALUES ('email', $1, $2, 'sent', $3, now())`,
          [
            addr,
            `RFQ for Purchase Request #${id}: Please submit quotation for [${summary}]. ${dto.message_note || ''}`.trim(),
            `resend_rfq_pr_${id}_v_${v.id}_${Date.now()}`,
          ]
        );
        sharedCount++;
      }

      await query(
        `UPDATE purchase_request SET status = CASE WHEN status = 'draft' THEN 'sent_for_quote' ELSE status END WHERE id = $1`,
        [id]
      );

      return { request_id: String(id), shared_vendors_count: sharedCount, status: 'sent_for_quote' };
    });
  }

  async exportPurchaseRequests(filters: Record<string, any> = {}, user?: any) {
    const listed = await this.listPurchaseRequests({ ...filters, limit: 1000 });
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['id,department,requested_by,status,items_count,quotations_count,po_template,created_at_ist'];
      for (const pr of listed.data) {
        lines.push(
          [
            pr.id,
            this.core.escapeCsv(pr.department_name || ''),
            this.core.escapeCsv(pr.requested_by_name || ''),
            pr.status,
            pr.lines.length,
            pr.quotations_count,
            this.core.escapeCsv(pr.po_template_name || ''),
            this.core.escapeCsv(pr.created_at_ist || ''),
          ].join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.core.recordExportJobInTx(query, 'purchase_requests_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, total: listed.data.length };
    });
  }

  // Quotations & Quotation Comparison
  async listQuotations(requestIdRaw?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const reqId = requestIdRaw ? Number(requestIdRaw) : null;
      const res = await query(
        `SELECT q.*, v.name AS vendor_name, v.gstin AS vendor_gstin, v.email AS vendor_email
         FROM quotation q
         JOIN vendor v ON v.id = q.vendor_id
         WHERE ($1::bigint IS NULL OR q.request_id = $1)
         ORDER BY q.total ASC NULLS LAST, q.id DESC`,
        [reqId]
      );
      return {
        data: res.rows.map((q: any) => ({
          ...q,
          id: String(q.id),
          request_id: String(q.request_id),
          vendor_id: String(q.vendor_id),
          total: this.core.paiseToRupees(this.core.toPaise(q.total)),
          received_on_ist: this.core.formatIstDate(q.received_on),
        })),
        total: res.rows.length,
      };
    });
  }

  async createQuotation(dto: CreateQuotationDto) {
    const requestId = Number(dto.request_id);
    const vendorId = Number(dto.vendor_id);
    return this.tenantDb.execute(async ({ query }) => {
      const prLinesRes = await query(
        `SELECT prl.item_id, prl.qty, it.name AS item_name
         FROM purchase_request_line prl
         JOIN item it ON it.id = prl.item_id
         WHERE prl.request_id = $1`,
        [requestId]
      );
      if (prLinesRes.rows.length === 0) {
        throw new HttpException({ title: 'Purchase Request Not Found', code: 'PR_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }

      let grandTotalPaise = 0n;
      const normalizedLines: any[] = [];

      for (const l of dto.lines || []) {
        const matchPrLine = l.item_id
          ? prLinesRes.rows.find((p: any) => Number(p.item_id) === Number(l.item_id))
          : prLinesRes.rows[0];
        const item = await this.resolveOrCreateItemInTx(
          query,
          l.item_id || matchPrLine?.item_id,
          l.item_name || matchPrLine?.item_name
        );
        const qtyRaw = l.qty ?? matchPrLine?.qty ?? '1';
        const calc = this.core.computeLineAmountsPaise(qtyRaw, l.unit_price, l.tax_pct ?? '0');
        grandTotalPaise += calc.totalPaise;

        normalizedLines.push({
          item_id: String(item.id),
          item_name: item.name,
          qty: calc.qtyStr,
          unit_price: calc.unitPriceStr,
          tax_pct: calc.taxPctStr,
          subtotal: this.core.paiseToRupees(calc.subtotalPaise),
          tax_amount: this.core.paiseToRupees(calc.taxPaise),
          line_total: this.core.paiseToRupees(calc.totalPaise),
        });
      }

      const totalStr = this.core.paiseToRupees(grandTotalPaise);
      const ins = await query(
        `INSERT INTO quotation (request_id, vendor_id, total, lines, received_on)
         VALUES ($1, $2, $3, $4::jsonb, COALESCE($5::date, CURRENT_DATE))
         RETURNING *`,
        [requestId, vendorId, totalStr, JSON.stringify(normalizedLines), dto.received_on || null]
      );

      await query(
        `UPDATE purchase_request SET status = CASE WHEN status IN ('draft', 'sent_for_quote') THEN 'quoted' ELSE status END WHERE id = $1`,
        [requestId]
      );

      return {
        ...ins.rows[0],
        id: String(ins.rows[0].id),
        request_id: String(requestId),
        vendor_id: String(vendorId),
        total: totalStr,
      };
    });
  }

  async deleteQuotation(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM quotation WHERE id = $1 RETURNING id`, [Number(idRaw)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Quotation Not Found', code: 'QUOTATION_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  /**
   * Feature: "Compare Quotation"
   */
  async compareQuotations(requestIdRaw: string) {
    const pr = await this.getPurchaseRequest(requestIdRaw);
    const quotes = [...(pr.quotations || [])].sort((a, b) => {
      const pa = this.core.toPaise(a.total);
      const pb = this.core.toPaise(b.total);
      return pa < pb ? -1 : pa > pb ? 1 : 0;
    });

    const lowestQuotationId = quotes[0]?.id || null;
    const rankedQuotations = quotes.map((q, idx) => ({
      ...q,
      rank: `L${idx + 1}`,
      is_lowest_l1: idx === 0,
    }));

    const itemComparison = (pr.lines || []).map((prLine: any) => {
      const vendorRates = rankedQuotations.map((q) => {
        const ql = Array.isArray(q.lines)
          ? q.lines.find((x: any) => String(x.item_id) === String(prLine.item_id))
          : null;
        return {
          quotation_id: q.id,
          vendor_id: q.vendor_id,
          vendor_name: q.vendor_name,
          unit_price: ql?.unit_price || null,
          tax_pct: ql?.tax_pct || '0.00',
          line_total: ql?.line_total || null,
        };
      });
      return {
        item_id: prLine.item_id,
        item_name: prLine.item_name,
        qty: prLine.qty,
        unit: prLine.unit,
        vendor_rates: vendorRates,
      };
    });

    return {
      request_id: pr.id,
      recommended_l1_quotation_id: lowestQuotationId,
      quotations: rankedQuotations,
      item_comparison: itemComparison,
    };
  }

  // =========================================================================
  // 3. PURCHASE ORDERS & BUSINESS RULE 2 (MULTI-LEVEL APPROVAL BEFORE SEND)
  // =========================================================================

  private async getActivePoApprovalLevelsInTx(query: (sql: string, params?: any[]) => Promise<any>) {
    const res = await query(
      `SELECT aa.*,
              u.username AS approver_username,
              TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS approver_name,
              r.code AS approver_role_code,
              r.name AS approver_role_name
       FROM approver_assignment aa
       LEFT JOIN app_user u ON u.id = aa.approver_user_id
       LEFT JOIN person p ON p.id = u.person_id
       LEFT JOIN role r ON r.id = aa.approver_role_id
       WHERE aa.module_code = 'accounting'
         AND aa.subject_type = 'purchase_order'
         AND aa.is_active = true
       ORDER BY aa.level ASC, aa.id ASC`
    );
    const distinctLevels = Array.from(new Set<number>(res.rows.map((r: any) => Number(r.level)))).sort((a, b) => a - b);
    return { rows: res.rows, distinctLevels };
  }

  async listPurchaseOrders(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const status = filters.status && filters.status !== 'all' ? String(filters.status) : null;
      const vendorId = filters.vendor_id && filters.vendor_id !== 'all' ? Number(filters.vendor_id) : null;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
      const page = Math.max(1, Number(filters.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(filters.limit) || 50));
      const offset = (page - 1) * limit;

      const res = await query(
        `SELECT po.*,
                v.name AS vendor_name,
                v.email AS vendor_email,
                v.gstin AS vendor_gstin,
                wi.current_step AS workflow_current_step,
                wi.status AS workflow_status,
                dt.name AS template_name
         FROM purchase_order po
         JOIN vendor v ON v.id = po.vendor_id
         LEFT JOIN workflow_instance wi ON wi.id = po.workflow_instance_id
         LEFT JOIN document_template dt ON dt.id = po.template_id
         WHERE ($1::text IS NULL OR po.status = $1)
           AND ($2::bigint IS NULL OR po.vendor_id = $2)
           AND ($3::text IS NULL OR po.po_no ILIKE $3 OR v.name ILIKE $3)
         ORDER BY po.id DESC
         LIMIT $4 OFFSET $5`,
        [status, vendorId, search, limit, offset]
      );

      const { distinctLevels } = await this.getActivePoApprovalLevelsInTx(query);

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          vendor_id: String(r.vendor_id),
          request_id: r.request_id ? String(r.request_id) : null,
          quotation_id: r.quotation_id ? String(r.quotation_id) : null,
          template_id: r.template_id ? String(r.template_id) : null,
          total: this.core.paiseToRupees(this.core.toPaise(r.total)),
          ordered_on_ist: this.core.formatIstDate(r.ordered_on),
          sent_at_ist: this.core.formatIstDateTime(r.sent_at),
          required_approval_levels: distinctLevels,
        })),
        total: res.rows.length,
        page,
        limit,
      };
    });
  }

  async getPurchaseOrder(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Purchase Order Not Found', code: 'PO_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT po.*,
                v.name AS vendor_name,
                v.email AS vendor_email,
                v.phone AS vendor_phone,
                v.gstin AS vendor_gstin,
                v.pan AS vendor_pan,
                wi.current_step AS workflow_current_step,
                wi.status AS workflow_status,
                dt.name AS template_name
         FROM purchase_order po
         JOIN vendor v ON v.id = po.vendor_id
         LEFT JOIN workflow_instance wi ON wi.id = po.workflow_instance_id
         LEFT JOIN document_template dt ON dt.id = po.template_id
         WHERE po.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException({ title: 'Purchase Order Not Found', code: 'PO_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const po = res.rows[0];

      const linesRes = await query(
        `SELECT pol.*, it.name AS item_name, it.unit
         FROM purchase_order_line pol
         JOIN item it ON it.id = pol.item_id
         WHERE pol.po_id = $1
         ORDER BY pol.id ASC`,
        [id]
      );

      let actions: any[] = [];
      if (po.workflow_instance_id) {
        const actRes = await query(
          `SELECT wa.*, u.username AS actor_username,
                  TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS actor_name
           FROM workflow_action wa
           JOIN app_user u ON u.id = wa.actor_id
           LEFT JOIN person p ON p.id = u.person_id
           WHERE wa.instance_id = $1
           ORDER BY wa.step ASC, wa.id ASC`,
          [po.workflow_instance_id]
        );
        actions = actRes.rows.map((a: any) => ({
          ...a,
          id: String(a.id),
          acted_at_ist: this.core.formatIstDateTime(a.acted_at),
        }));
      }

      const { rows: approverRows, distinctLevels } = await this.getActivePoApprovalLevelsInTx(query);

      return {
        ...po,
        id: String(po.id),
        vendor_id: String(po.vendor_id),
        request_id: po.request_id ? String(po.request_id) : null,
        quotation_id: po.quotation_id ? String(po.quotation_id) : null,
        template_id: po.template_id ? String(po.template_id) : null,
        total: this.core.paiseToRupees(this.core.toPaise(po.total)),
        ordered_on_ist: this.core.formatIstDate(po.ordered_on),
        sent_at_ist: this.core.formatIstDateTime(po.sent_at),
        lines: linesRes.rows.map((l: any) => {
          const calc = this.core.computeLineAmountsPaise(l.qty, l.unit_price, l.tax_pct);
          return {
            ...l,
            id: String(l.id),
            po_id: String(id),
            item_id: String(l.item_id),
            qty: calc.qtyStr,
            unit_price: calc.unitPriceStr,
            tax_pct: calc.taxPctStr,
            line_total: this.core.paiseToRupees(calc.totalPaise),
          };
        }),
        required_approval_levels: distinctLevels,
        configured_approvers: approverRows.map((a: any) => ({
          id: String(a.id),
          level: a.level,
          approver_user_id: a.approver_user_id ? String(a.approver_user_id) : null,
          approver_name: a.approver_name || a.approver_role_name,
        })),
        approval_history: actions,
      };
    });
  }

  async generatePurchaseOrder(dto: GeneratePurchaseOrderDto) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.core.ensureDefaultTemplatesInTx(query);

      let requestId = dto.request_id ? Number(dto.request_id) : null;
      const quotationId = dto.quotation_id ? Number(dto.quotation_id) : null;
      let vendorId = Number(dto.vendor_id);
      let templateId = dto.template_id ? Number(dto.template_id) : null;

      let sourceLines: Array<{
        item_id?: string | number;
        item_name?: string;
        qty: string | number;
        unit_price: string | number;
        tax_pct?: string | number;
      }> = Array.isArray(dto.lines) ? dto.lines : [];

      if (quotationId) {
        const qRes = await query(`SELECT * FROM quotation WHERE id = $1`, [quotationId]);
        if (qRes.rows.length === 0) {
          throw new HttpException({ title: 'Quotation Not Found', code: 'QUOTATION_NOT_FOUND' }, HttpStatus.NOT_FOUND);
        }
        const q = qRes.rows[0];
        requestId = requestId || Number(q.request_id);
        vendorId = Number(q.vendor_id);
        if (sourceLines.length === 0 && Array.isArray(q.lines)) {
          sourceLines = q.lines.map((l: any) => ({
            item_id: l.item_id,
            item_name: l.item_name,
            qty: l.qty ?? '1',
            unit_price: l.unit_price ?? '0',
            tax_pct: l.tax_pct ?? '0',
          }));
        }
      }

      if (requestId && !templateId) {
        const prRes = await query(`SELECT template_id FROM purchase_request WHERE id = $1`, [requestId]);
        if (prRes.rows[0]?.template_id) {
          templateId = Number(prRes.rows[0].template_id);
        }
      }
      if (!templateId) {
        const defTmpl = await query(
          `SELECT id FROM document_template WHERE module_code = 'accounting' AND kind = 'purchase_order' ORDER BY is_default DESC, id ASC LIMIT 1`
        );
        if (defTmpl.rows[0]) templateId = Number(defTmpl.rows[0].id);
      }

      if (sourceLines.length === 0) {
        throw new HttpException(
          { title: 'PO Lines Required', code: 'PO_LINES_REQUIRED', message: 'Provide quotation_id or lines' },
          HttpStatus.BAD_REQUEST
        );
      }

      let grandTotalPaise = 0n;
      const resolvedPoLines: Array<{ itemId: number; qtyStr: string; unitPriceStr: string; taxPctStr: string }> = [];
      for (const l of sourceLines) {
        const item = await this.resolveOrCreateItemInTx(query, l.item_id, l.item_name);
        const calc = this.core.computeLineAmountsPaise(l.qty, l.unit_price, l.tax_pct ?? '0');
        grandTotalPaise += calc.totalPaise;
        resolvedPoLines.push({
          itemId: item.id,
          qtyStr: calc.qtyStr,
          unitPriceStr: calc.unitPriceStr,
          taxPctStr: calc.taxPctStr,
        });
      }

      const seriesAlloc = await this.core.allocateSeriesNumberInTx(
        query,
        'purchase_order',
        dto.series_id ? Number(dto.series_id) : null
      );

      // Initialize shared workflow_definition & workflow_instance for multi-level PO approval
      const { distinctLevels } = await this.getActivePoApprovalLevelsInTx(query);
      const stepsJson = JSON.stringify(
        (distinctLevels.length > 0 ? distinctLevels : [1]).map((lvl) => ({
          seq: lvl,
          name: `PO Approval Level ${lvl}`,
        }))
      );

      let wfDefRes = await query(
        `SELECT id FROM workflow_definition WHERE entity = 'purchase_order' ORDER BY id DESC LIMIT 1`
      );
      if (wfDefRes.rows.length === 0) {
        wfDefRes = await query(
          `INSERT INTO workflow_definition (entity, name, steps)
           VALUES ('purchase_order', 'Multi-Level Purchase Order Approval', $1::jsonb)
           RETURNING id`,
          [stepsJson]
        );
      } else {
        await query(`UPDATE workflow_definition SET steps = $1::jsonb WHERE id = $2`, [
          stepsJson,
          wfDefRes.rows[0].id,
        ]);
      }

      const firstLevel = distinctLevels.length > 0 ? distinctLevels[0] : 1;
      const wfInst = await query(
        `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
         VALUES ($1, 0, $2, 'pending')
         RETURNING id`,
        [wfDefRes.rows[0].id, firstLevel]
      );
      const wfInstId = Number(wfInst.rows[0].id);

      const defaultPaymentTerms = dto.payment_terms || [
        { installment_no: 1, label: '50% Advance on PO Acceptance', percent: 50 },
        { installment_no: 2, label: '50% Post Delivery & Inspection', percent: 50 },
      ];

      const poIns = await query(
        `INSERT INTO purchase_order (
           po_no, vendor_id, request_id, quotation_id, total, status, ordered_on,
           series_id, template_id, payment_terms, workflow_instance_id
         )
         VALUES ($1, $2, $3, $4, $5, 'pending_approval', COALESCE($6::date, CURRENT_DATE), $7, $8, $9::jsonb, $10)
         RETURNING *`,
        [
          seriesAlloc.formattedNo,
          vendorId,
          requestId,
          quotationId,
          this.core.paiseToRupees(grandTotalPaise),
          dto.ordered_on || null,
          seriesAlloc.seriesId,
          templateId,
          JSON.stringify(defaultPaymentTerms),
          wfInstId,
        ]
      );
      const poId = Number(poIns.rows[0].id);
      await query(`UPDATE workflow_instance SET entity_id = $1 WHERE id = $2`, [poId, wfInstId]);

      for (const rl of resolvedPoLines) {
        await query(
          `INSERT INTO purchase_order_line (po_id, item_id, qty, unit_price, tax_pct)
           VALUES ($1, $2, $3, $4, $5)`,
          [poId, rl.itemId, rl.qtyStr, rl.unitPriceStr, rl.taxPctStr]
        );
      }

      if (requestId) {
        await query(`UPDATE purchase_request SET status = 'converted' WHERE id = $1`, [requestId]);
      }

      return {
        ...poIns.rows[0],
        id: String(poId),
        total: this.core.paiseToRupees(grandTotalPaise),
        required_approval_levels: distinctLevels.length > 0 ? distinctLevels : [1],
      };
    });
  }

  /**
   * Business Rule 2: Approve / Reject PO level-by-level in order using approver_assignment & workflow_instance.
   */
  async decidePurchaseOrder(idRaw: string, dto: DecidePurchaseOrderDto, user: any) {
    const id = Number(idRaw);
    const rawActorId = user?.userId ?? user?.sub;
    const actorUserId = rawActorId ? Number(rawActorId) : null;
    if (!actorUserId) {
      throw new HttpException({ title: 'Authentication Required', code: 'AUTH_REQUIRED' }, HttpStatus.UNAUTHORIZED);
    }

    return this.tenantDb.execute(async ({ query }) => {
      const poRes = await query(`SELECT * FROM purchase_order WHERE id = $1 FOR UPDATE`, [id]);
      if (poRes.rows.length === 0) {
        throw new HttpException({ title: 'Purchase Order Not Found', code: 'PO_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const po = poRes.rows[0];

      if (po.status !== 'pending_approval') {
        throw new HttpException(
          {
            title: 'PO Not Pending Approval',
            code: 'PO_NOT_PENDING_APPROVAL',
            message: `Purchase order ${po.po_no} is already in status '${po.status}'.`,
          },
          HttpStatus.CONFLICT
        );
      }

      const { rows: approverRows, distinctLevels } = await this.getActivePoApprovalLevelsInTx(query);
      const levels = distinctLevels.length > 0 ? distinctLevels : [1];

      let wfInstId = po.workflow_instance_id ? Number(po.workflow_instance_id) : null;
      let currentLevel = levels[0];

      if (wfInstId) {
        const wfRes = await query(`SELECT * FROM workflow_instance WHERE id = $1 FOR UPDATE`, [wfInstId]);
        if (wfRes.rows[0]) {
          currentLevel = Number(wfRes.rows[0].current_step);
        }
      }

      // Check authorization for currentLevel if approver_assignment rows exist for this level
      const levelAssignments = approverRows.filter((a: any) => Number(a.level) === currentLevel);
      if (levelAssignments.length > 0 && !user?.isPlatformOperator) {
        const userRoleIdsRes = await query(`SELECT role_id FROM user_role WHERE user_id = $1`, [actorUserId]);
        const actorRoleIds = new Set<number>(userRoleIdsRes.rows.map((r: any) => Number(r.role_id)));
        const actorRoleNames: string[] = Array.isArray(user?.roles) ? user.roles : [];

        const isAssignedForLevel = levelAssignments.some(
          (a: any) =>
            (a.approver_user_id && Number(a.approver_user_id) === actorUserId) ||
            (a.approver_role_id && actorRoleIds.has(Number(a.approver_role_id))) ||
            (a.approver_role_name && actorRoleNames.includes(a.approver_role_name))
        );

        if (!isAssignedForLevel) {
          throw new HttpException(
            {
              title: 'Not Assigned Approver for Current Level',
              code: 'NOT_ASSIGNED_PO_APPROVER',
              message: `User is not an assigned approver for PO Approval Level ${currentLevel}.`,
            },
            HttpStatus.FORBIDDEN
          );
        }
      }

      if (wfInstId) {
        await query(
          `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
           VALUES ($1, $2, $3, $4, $5)`,
          [wfInstId, currentLevel, actorUserId, dto.decision, dto.remark?.trim() || null]
        );
      }

      if (dto.decision === 'rejected') {
        if (wfInstId) {
          await query(`UPDATE workflow_instance SET status = 'rejected' WHERE id = $1`, [wfInstId]);
        }
        const upd = await query(`UPDATE purchase_order SET status = 'cancelled' WHERE id = $1 RETURNING *`, [id]);
        return {
          po_id: String(id),
          po_no: upd.rows[0].po_no,
          decided_level: currentLevel,
          decision: 'rejected',
          status: 'cancelled',
          fully_approved: false,
        };
      }

      // Approved currentLevel -> check if more approval levels remain!
      const curIdx = levels.indexOf(currentLevel);
      const hasNextLevel = curIdx >= 0 && curIdx < levels.length - 1;

      if (hasNextLevel) {
        const nextLevel = levels[curIdx + 1];
        if (wfInstId) {
          await query(`UPDATE workflow_instance SET current_step = $1 WHERE id = $2`, [nextLevel, wfInstId]);
        }
        return {
          po_id: String(id),
          po_no: po.po_no,
          decided_level: currentLevel,
          next_level: nextLevel,
          decision: 'approved',
          status: 'pending_approval',
          fully_approved: false,
        };
      }

      // Every configured approval level has now approved!
      if (wfInstId) {
        await query(`UPDATE workflow_instance SET status = 'approved' WHERE id = $1`, [wfInstId]);
      }
      const upd = await query(`UPDATE purchase_order SET status = 'approved' WHERE id = $1 RETURNING *`, [id]);

      return {
        po_id: String(id),
        po_no: upd.rows[0].po_no,
        decided_level: currentLevel,
        decision: 'approved',
        status: 'approved',
        fully_approved: true,
      };
    });
  }

  /**
   * Business Rule 2: A PO needs every approval level before it can be sent.
   */
  async sendPurchaseOrder(idRaw: string) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const poRes = await query(
        `SELECT po.*, v.name AS vendor_name, v.email AS vendor_email
         FROM purchase_order po
         JOIN vendor v ON v.id = po.vendor_id
         WHERE po.id = $1 FOR UPDATE`,
        [id]
      );
      if (poRes.rows.length === 0) {
        throw new HttpException({ title: 'Purchase Order Not Found', code: 'PO_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const po = poRes.rows[0];

      const { distinctLevels } = await this.getActivePoApprovalLevelsInTx(query);
      if (distinctLevels.length > 0 && po.workflow_instance_id) {
        const approvedStepsRes = await query(
          `SELECT DISTINCT step::int AS step
           FROM workflow_action
           WHERE instance_id = $1 AND decision = 'approved'`,
          [po.workflow_instance_id]
        );
        const approvedSet = new Set<number>(approvedStepsRes.rows.map((r: any) => Number(r.step)));
        const missingLevels = distinctLevels.filter((lvl) => !approvedSet.has(lvl));
        if (missingLevels.length > 0) {
          throw new HttpException(
            {
              title: 'Purchase Order Approval Incomplete',
              code: 'PO_APPROVAL_INCOMPLETE',
              message: `Purchase order ${po.po_no} cannot be sent until approval level(s) [${missingLevels.join(', ')}] have approved.`,
            },
            HttpStatus.CONFLICT
          );
        }
      }

      if (po.status !== 'approved') {
        throw new HttpException(
          {
            title: 'Purchase Order Not Approved',
            code: 'PO_APPROVAL_INCOMPLETE',
            message: `Purchase order ${po.po_no} is currently '${po.status}' and needs every approval level before it can be sent.`,
          },
          HttpStatus.CONFLICT
        );
      }

      const upd = await query(
        `UPDATE purchase_order SET sent_at = now() WHERE id = $1 RETURNING *`,
        [id]
      );

      await query(
        `INSERT INTO message (channel, to_address, body, status, provider_ref, sent_at)
         VALUES ('email', $1, $2, 'sent', $3, now())`,
        [
          po.vendor_email || `orders@${po.vendor_name.toLowerCase().replace(/[^a-z0-9]+/g, '')}.in`,
          `Official Purchase Order ${po.po_no} for INR ${this.core.paiseToRupees(this.core.toPaise(po.total))} has been approved and issued to ${po.vendor_name}.`,
          `resend_po_send_${po.id}_${Date.now()}`,
        ]
      );

      return {
        ...upd.rows[0],
        id: String(id),
        total: this.core.paiseToRupees(this.core.toPaise(upd.rows[0].total)),
        sent: true,
        sent_at_ist: this.core.formatIstDateTime(upd.rows[0].sent_at),
      };
    });
  }

  async exportPurchaseOrders(filters: Record<string, any> = {}, user?: any) {
    const listed = await this.listPurchaseOrders({ ...filters, limit: 1000 });
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['po_no,ordered_on_ist,vendor_name,vendor_gstin,total,status,sent_at_ist'];
      for (const po of listed.data) {
        lines.push(
          [
            this.core.escapeCsv(po.po_no),
            this.core.escapeCsv(po.ordered_on_ist || ''),
            this.core.escapeCsv(po.vendor_name || ''),
            this.core.escapeCsv(po.vendor_gstin || ''),
            po.total,
            po.status,
            this.core.escapeCsv(po.sent_at_ist || ''),
          ].join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.core.recordExportJobInTx(query, 'purchase_orders_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, total: listed.data.length };
    });
  }

  // =========================================================================
  // 4. EXPENSES, BILLS, VENDOR BILLS & BUSINESS RULE 3 (JOURNAL ENTRY POSTING)
  // =========================================================================

  async listExpenses(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const status = filters.status && filters.status !== 'all' ? String(filters.status) : null;
      const deptId = filters.department_id && filters.department_id !== 'all' ? Number(filters.department_id) : null;
      const includeInactive = filters.include_inactive === 'true' || filters.include_inactive === true;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;

      const res = await query(
        `SELECT ex.*,
                d.name AS department_name,
                u.username AS created_by_username
         FROM expense ex
         LEFT JOIN department d ON d.id = ex.department_id
         LEFT JOIN app_user u ON u.id = ex.created_by
         WHERE ($1::text IS NULL OR ex.status = $1)
           AND ($2::bigint IS NULL OR ex.department_id = $2)
           AND ($3::boolean = true OR ex.status <> 'inactive')
           AND ($4::text IS NULL OR ex.title ILIKE $4)
         ORDER BY ex.id DESC`,
        [status, deptId, includeInactive || status === 'inactive', search]
      );

      const ids = res.rows.map((r: any) => Number(r.id));
      const billsByExp = new Map<number, any[]>();
      if (ids.length > 0) {
        const bRes = await query(
          `SELECT eb.*,
                  bc.label AS bill_category_label,
                  v.name AS vendor_name,
                  sf.file_name AS attachment_file_name
           FROM expense_bill eb
           LEFT JOIN lookup_value bc ON bc.id = eb.bill_category_id
           LEFT JOIN vendor v ON v.id = eb.payee_vendor_id
           LEFT JOIN stored_file sf ON sf.id = eb.file_id
           WHERE eb.expense_id = ANY($1::bigint[])
           ORDER BY eb.bill_date DESC, eb.id DESC`,
          [ids]
        );
        for (const b of bRes.rows) {
          const eid = Number(b.expense_id);
          const arr = billsByExp.get(eid) || [];
          arr.push({
            ...b,
            id: String(b.id),
            expense_id: String(eid),
            journal_entry_id: b.journal_entry_id ? String(b.journal_entry_id) : null,
            file_id: b.file_id ? String(b.file_id) : null,
            amount: this.core.paiseToRupees(this.core.toPaise(b.amount)),
            bill_date_ist: this.core.formatIstDate(b.bill_date),
          });
          billsByExp.set(eid, arr);
        }
      }

      let grandEstimatedPaise = 0n;
      let grandBillsSubtotalPaise = 0n;

      const data = res.rows.map((ex: any) => {
        const bills = billsByExp.get(Number(ex.id)) || [];
        const estP = this.core.toPaise(ex.estimated_amount);
        let billsSubP = 0n;
        for (const b of bills) {
          billsSubP += this.core.toPaise(b.amount);
        }
        grandEstimatedPaise += estP;
        grandBillsSubtotalPaise += billsSubP;

        return {
          ...ex,
          id: String(ex.id),
          department_id: ex.department_id ? String(ex.department_id) : null,
          journal_entry_id: ex.journal_entry_id ? String(ex.journal_entry_id) : null,
          estimated_amount: this.core.paiseToRupees(estP),
          bills_subtotal: this.core.paiseToRupees(billsSubP),
          estimation_variance: this.core.paiseToRupees(estP - billsSubP),
          bills_count: bills.length,
          created_at_ist: this.core.formatIstDateTime(ex.created_at),
          bills,
        };
      });

      return {
        data,
        total: data.length,
        estimation_summary: {
          total_estimated: this.core.paiseToRupees(grandEstimatedPaise),
          total_bills_subtotal: this.core.paiseToRupees(grandBillsSubtotalPaise),
          net_variance: this.core.paiseToRupees(grandEstimatedPaise - grandBillsSubtotalPaise),
        },
      };
    });
  }

  async getExpense(idRaw: string) {
    const listed = await this.listExpenses({ include_inactive: true });
    const found = listed.data.find((e: any) => e.id === String(idRaw));
    if (!found) {
      throw new HttpException({ title: 'Expense Not Found', code: 'EXPENSE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return found;
  }

  async createExpense(dto: CreateExpenseDto, user?: any) {
    const estPaise =
      dto.estimated_amount !== undefined && dto.estimated_amount !== ''
        ? this.core.assertValidMoneyPaise(dto.estimated_amount, 'estimated_amount', true)
        : 0n;
    return this.tenantDb.execute(async ({ query }) => {
      const defaults = await this.core.ensureDefaultLedgerAccountsInTx(query);
      const status = dto.status || 'open';
      const ins = await query(
        `INSERT INTO expense (department_id, title, estimated_amount, status, created_by)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [
          dto.department_id ? Number(dto.department_id) : null,
          dto.title.trim(),
          this.core.paiseToRupees(estPaise),
          status,
          user?.userId ? Number(user.userId) : null,
        ]
      );
      const expId = Number(ins.rows[0].id);

      let journalEntryId: number | null = null;
      if (status === 'approved' && estPaise > 0n) {
        journalEntryId = await this.core.postBalancedJournalEntryInTx(query, {
          entryDate: new Date().toISOString().slice(0, 10),
          narration: `Approved Expense Provision: ${dto.title.trim()}`,
          sourceType: 'expense',
          sourceId: expId,
          debitAccountId: defaults.operatingExpenseAccountId,
          creditAccountId: defaults.payableAccountId,
          amountPaise: estPaise,
        });
        await query(`UPDATE expense SET journal_entry_id = $1 WHERE id = $2`, [journalEntryId, expId]);
      }

      return {
        ...ins.rows[0],
        id: String(expId),
        estimated_amount: this.core.paiseToRupees(estPaise),
        journal_entry_id: journalEntryId ? String(journalEntryId) : null,
      };
    });
  }

  async updateExpense(idRaw: string, dto: UpdateExpenseDto) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM expense WHERE id = $1`, [id]);
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Expense Not Found', code: 'EXPENSE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const cur = curRes.rows[0];
      const estStr =
        dto.estimated_amount !== undefined
          ? this.core.paiseToRupees(this.core.assertValidMoneyPaise(dto.estimated_amount, 'estimated_amount', true))
          : null;

      const upd = await query(
        `UPDATE expense
         SET department_id = $1,
             title = COALESCE($2, title),
             estimated_amount = COALESCE($3::numeric(14,2), estimated_amount),
             status = COALESCE($4, status)
         WHERE id = $5 RETURNING *`,
        [
          dto.department_id !== undefined ? (dto.department_id ? Number(dto.department_id) : null) : cur.department_id,
          dto.title?.trim() || null,
          estStr,
          dto.status || null,
          id,
        ]
      );

      // Business Rule 3: If transitioning to approved and no journal entry exists yet on expense or bills, post provision!
      let jeId = upd.rows[0].journal_entry_id;
      if (dto.status === 'approved' && !jeId) {
        const billCheck = await query(`SELECT 1 FROM expense_bill WHERE expense_id = $1 LIMIT 1`, [id]);
        const amtP = this.core.toPaise(upd.rows[0].estimated_amount);
        if (billCheck.rows.length === 0 && amtP > 0n) {
          const defaults = await this.core.ensureDefaultLedgerAccountsInTx(query);
          jeId = await this.core.postBalancedJournalEntryInTx(query, {
            entryDate: new Date().toISOString().slice(0, 10),
            narration: `Approved Expense Provision: ${upd.rows[0].title}`,
            sourceType: 'expense',
            sourceId: id,
            debitAccountId: defaults.operatingExpenseAccountId,
            creditAccountId: defaults.payableAccountId,
            amountPaise: amtP,
          });
          await query(`UPDATE expense SET journal_entry_id = $1 WHERE id = $2`, [jeId, id]);
        }
      }

      return { ...upd.rows[0], id: String(id), journal_entry_id: jeId ? String(jeId) : null };
    });
  }

  async deleteExpense(idRaw: string) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(`UPDATE expense SET status = 'inactive' WHERE id = $1 RETURNING id`, [id]);
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Expense Not Found', code: 'EXPENSE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deactivated: true, id: String(id) };
    });
  }

  async bulkDeleteExpenses(idsRaw: Array<string | number>) {
    const ids = idsRaw.map(Number).filter((n) => Number.isFinite(n) && n > 0);
    return this.tenantDb.execute(async ({ query }) => {
      if (ids.length === 0) return { deactivated: 0 };
      const upd = await query(
        `UPDATE expense SET status = 'inactive' WHERE id = ANY($1::bigint[]) RETURNING id`,
        [ids]
      );
      return { deactivated: upd.rows.length };
    });
  }

  /**
   * Business Rule 3: Adding an Expense Bill automatically posts a balanced double-entry journal_entry to the ledger!
   */
  private async createExpenseBillInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    expenseId: number,
    dto: CreateExpenseBillDto,
    user?: any
  ) {
    const expRes = await query(`SELECT id, title FROM expense WHERE id = $1`, [expenseId]);
    if (expRes.rows.length === 0) {
      throw new HttpException({ title: 'Expense Not Found', code: 'EXPENSE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }

    const amountPaise = this.core.assertValidMoneyPaise(dto.amount, 'amount', false);
    const defaults = await this.core.ensureDefaultLedgerAccountsInTx(query);
    const debitAccountId = dto.expense_account_id
      ? Number(dto.expense_account_id)
      : defaults.operatingExpenseAccountId;

    let fileId = dto.file_id ? Number(dto.file_id) : null;
    if (!fileId && dto.attachment_name) {
      const fIns = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, 'application/pdf', 2048, $3) RETURNING id`,
        [
          `accounting/bills/bill_${expenseId}_${Date.now()}.pdf`,
          dto.attachment_name.trim(),
          user?.userId ? Number(user.userId) : null,
        ]
      );
      fileId = Number(fIns.rows[0].id);
    }

    const billIns = await query(
      `INSERT INTO expense_bill (
         expense_id, bill_category_id, payee_name, payee_vendor_id, bill_no, bill_date, amount, file_id
       )
       VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8)
       RETURNING *`,
      [
        expenseId,
        dto.bill_category_id ? Number(dto.bill_category_id) : null,
        dto.payee_name.trim(),
        dto.payee_vendor_id ? Number(dto.payee_vendor_id) : null,
        dto.bill_no?.trim() || null,
        dto.bill_date,
        this.core.paiseToRupees(amountPaise),
        fileId,
      ]
    );
    const billId = Number(billIns.rows[0].id);

    const journalEntryId = await this.core.postBalancedJournalEntryInTx(query, {
      entryDate: dto.bill_date,
      narration: `Expense Bill ${dto.bill_no || `#${billId}`} — Payee: ${dto.payee_name.trim()} (${expRes.rows[0].title})`,
      sourceType: 'expense_bill',
      sourceId: billId,
      debitAccountId,
      creditAccountId: defaults.payableAccountId,
      amountPaise,
    });

    await query(`UPDATE expense_bill SET journal_entry_id = $1 WHERE id = $2`, [journalEntryId, billId]);

    return {
      ...billIns.rows[0],
      id: String(billId),
      expense_id: String(expenseId),
      amount: this.core.paiseToRupees(amountPaise),
      file_id: fileId ? String(fileId) : null,
      journal_entry_id: String(journalEntryId),
    };
  }

  async createExpenseBill(expenseIdRaw: string, dto: CreateExpenseBillDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) =>
      this.createExpenseBillInTx(query, Number(expenseIdRaw), dto, user)
    );
  }

  async getExpenseBillAttachment(billIdRaw: string) {
    const id = Number(billIdRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT eb.id, eb.bill_no, eb.payee_name, eb.amount, sf.file_name, sf.storage_key
         FROM expense_bill eb
         LEFT JOIN stored_file sf ON sf.id = eb.file_id
         WHERE eb.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException({ title: 'Bill Not Found', code: 'BILL_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return res.rows[0];
    });
  }

  getExpenseBillImportTemplate(): string {
    return [
      'expense_title,bill_category,payee_name,bill_no,bill_date,amount',
      'Annual Robotics Workshop,Laboratory Consumables,Metro Electricals,INV-2026-881,2026-08-18,18500.00',
    ].join('\n');
  }

  async importExpenseBills(dto: ImportAccountingCsvDto, user?: any) {
    const rows = this.core.parseCsvRows(dto.csv);
    return this.tenantDb.execute(async ({ query }) => {
      const expsRes = await query(`SELECT id, title FROM expense WHERE status <> 'inactive'`);
      const catsRes = await query(`SELECT id, label FROM lookup_value WHERE list_code = 'bill_category'`);
      const uid = user?.userId ? Number(user.userId) : null;

      const errors: Array<{ row: number; error: string }> = [];
      const createdBillIds: string[] = [];

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNum = i + 2;
        const payeeName = (r.payee_name || '').trim();
        const billDate = (r.bill_date || '').trim();
        const amtRaw = (r.amount || '').trim();
        const expTitle = (r.expense_title || '').trim();

        if (!payeeName) {
          errors.push({ row: rowNum, error: 'Missing payee_name' });
          continue;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(billDate)) {
          errors.push({ row: rowNum, error: `Invalid YYYY-MM-DD bill_date '${billDate}'` });
          continue;
        }
        if (!/^\d+(\.\d{1,2})?$/.test(amtRaw) || this.core.toPaise(amtRaw) <= 0n) {
          errors.push({ row: rowNum, error: `Invalid positive decimal amount '${amtRaw}'` });
          continue;
        }

        let expenseId = dto.default_expense_id ? Number(dto.default_expense_id) : null;
        if (!expenseId && expTitle) {
          const matchExp = expsRes.rows.find((e: any) => e.title.toLowerCase() === expTitle.toLowerCase());
          if (matchExp) {
            expenseId = Number(matchExp.id);
          } else {
            const newExp = await query(
              `INSERT INTO expense (title, estimated_amount, status, created_by)
               VALUES ($1, $2, 'open', $3) RETURNING id, title`,
              [expTitle, this.core.paiseToRupees(this.core.toPaise(amtRaw)), uid]
            );
            expenseId = Number(newExp.rows[0].id);
            expsRes.rows.push(newExp.rows[0]);
          }
        }
        if (!expenseId) {
          errors.push({ row: rowNum, error: 'Missing expense_title or default_expense_id' });
          continue;
        }

        let catId: number | null = null;
        if (r.bill_category) {
          const mc = catsRes.rows.find((c: any) => c.label.toLowerCase() === r.bill_category.toLowerCase());
          if (mc) catId = Number(mc.id);
        }

        const created = await this.createExpenseBillInTx(
          query,
          expenseId,
          {
            bill_category_id: catId,
            payee_name: payeeName,
            bill_no: r.bill_no || undefined,
            bill_date: billDate,
            amount: amtRaw,
          },
          user
        );
        createdBillIds.push(created.id);
      }

      const okRows = rows.length - errors.length;
      const jobIns = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
         VALUES ('accounting', 'expense_bill', 'insert', $1, $2, $3, $4, $5::jsonb, $6, now())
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
        created_bill_ids: createdBillIds,
      };
    });
  }

  async exportExpenses(filters: Record<string, any> = {}, user?: any) {
    const listed = await this.listExpenses(filters);
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['id,title,department,status,estimated_amount,bills_count,bills_subtotal,estimation_variance'];
      for (const ex of listed.data) {
        lines.push(
          [
            ex.id,
            this.core.escapeCsv(ex.title),
            this.core.escapeCsv(ex.department_name || ''),
            ex.status,
            ex.estimated_amount,
            ex.bills_count,
            ex.bills_subtotal,
            ex.estimation_variance,
          ].join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.core.recordExportJobInTx(query, 'expenses_bulk_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, total: listed.data.length };
    });
  }

  // Vendor Bills & Vendor Payments (also posting double-entry journal entries!)
  async listVendorBills() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT vb.*,
                v.name AS vendor_name,
                po.po_no,
                la.name AS expense_account_name,
                COALESCE((SELECT SUM(vp.amount) FROM vendor_payment vp WHERE vp.bill_id = vb.id), 0)::numeric(14,2)::text AS paid_amount
         FROM vendor_bill vb
         LEFT JOIN vendor v ON v.id = vb.vendor_id
         LEFT JOIN purchase_order po ON po.id = vb.po_id
         LEFT JOIN ledger_account la ON la.id = vb.expense_account_id
         ORDER BY vb.id DESC`
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          amount: this.core.paiseToRupees(this.core.toPaise(r.amount)),
          paid_amount: this.core.paiseToRupees(this.core.toPaise(r.paid_amount)),
          bill_date_ist: this.core.formatIstDate(r.bill_date),
        })),
        total: res.rows.length,
      };
    });
  }

  async createVendorBill(dto: CreateVendorBillDto) {
    const amtPaise = this.core.assertValidMoneyPaise(dto.amount, 'amount', false);
    return this.tenantDb.execute(async ({ query }) => {
      const defaults = await this.core.ensureDefaultLedgerAccountsInTx(query);
      const expAccId = dto.expense_account_id
        ? Number(dto.expense_account_id)
        : defaults.procurementExpenseAccountId;

      const ins = await query(
        `INSERT INTO vendor_bill (vendor_id, po_id, bill_no, bill_date, amount, expense_account_id, status)
         VALUES ($1, $2, $3, $4::date, $5, $6, 'unpaid')
         RETURNING *`,
        [
          dto.vendor_id ? Number(dto.vendor_id) : null,
          dto.po_id ? Number(dto.po_id) : null,
          dto.bill_no?.trim() || null,
          dto.bill_date,
          this.core.paiseToRupees(amtPaise),
          expAccId,
        ]
      );
      const billId = Number(ins.rows[0].id);

      const jeId = await this.core.postBalancedJournalEntryInTx(query, {
        entryDate: dto.bill_date,
        narration: `Vendor Bill ${dto.bill_no || `#${billId}`}`,
        sourceType: 'vendor_bill',
        sourceId: billId,
        debitAccountId: expAccId,
        creditAccountId: defaults.payableAccountId,
        amountPaise: amtPaise,
      });

      return { ...ins.rows[0], id: String(billId), journal_entry_id: String(jeId) };
    });
  }

  async createVendorPayment(billIdRaw: string, dto: CreateVendorPaymentDto) {
    const billId = Number(billIdRaw);
    const payPaise = this.core.assertValidMoneyPaise(dto.amount, 'amount', false);
    return this.tenantDb.execute(async ({ query }) => {
      const billRes = await query(`SELECT * FROM vendor_bill WHERE id = $1 FOR UPDATE`, [billId]);
      if (billRes.rows.length === 0) {
        throw new HttpException({ title: 'Vendor Bill Not Found', code: 'VENDOR_BILL_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const bill = billRes.rows[0];

      const ins = await query(
        `INSERT INTO vendor_payment (bill_id, amount, mode, paid_on, reference)
         VALUES ($1, $2, $3, $4::date, $5)
         RETURNING *`,
        [billId, this.core.paiseToRupees(payPaise), dto.mode.trim(), dto.paid_on, dto.reference?.trim() || null]
      );
      const vpId = Number(ins.rows[0].id);

      const sumRes = await query(
        `SELECT COALESCE(SUM(amount), 0)::numeric(14,2)::text AS paid FROM vendor_payment WHERE bill_id = $1`,
        [billId]
      );
      const totalPaidP = this.core.toPaise(sumRes.rows[0].paid);
      const billAmtP = this.core.toPaise(bill.amount);
      const nextStatus = totalPaidP >= billAmtP ? 'paid' : 'partially_paid';
      await query(`UPDATE vendor_bill SET status = $1 WHERE id = $2`, [nextStatus, billId]);

      const defaults = await this.core.ensureDefaultLedgerAccountsInTx(query);
      const jeId = await this.core.postBalancedJournalEntryInTx(query, {
        entryDate: dto.paid_on,
        narration: `Vendor Payment (${dto.mode}) for Bill #${billId}`,
        sourceType: 'vendor_payment',
        sourceId: vpId,
        debitAccountId: defaults.payableAccountId,
        creditAccountId: defaults.cashBankAccountId,
        amountPaise: payPaise,
      });

      return { ...ins.rows[0], id: String(vpId), bill_status: nextStatus, journal_entry_id: String(jeId) };
    });
  }

  // =========================================================================
  // 5. CASHBOOK (cashbook_entry — Cash In/Out, Date Range, Dept, Inactivate)
  // =========================================================================

  async listCashbookEntries(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const direction = filters.direction && filters.direction !== 'all' ? String(filters.direction) : null;
      const deptId = filters.department_id && filters.department_id !== 'all' ? Number(filters.department_id) : null;
      const fromDate = filters.from_date ? String(filters.from_date).slice(0, 10) : null;
      const toDate = filters.to_date ? String(filters.to_date).slice(0, 10) : null;
      const includeInactive = filters.include_inactive === 'true' || filters.include_inactive === true;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
      const sortOrder = String(filters.sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

      const res = await query(
        `SELECT cb.*,
                d.name AS department_name,
                cat.label AS category_label,
                sf.file_name AS attachment_file_name
         FROM cashbook_entry cb
         LEFT JOIN department d ON d.id = cb.department_id
         LEFT JOIN lookup_value cat ON cat.id = cb.category_id
         LEFT JOIN stored_file sf ON sf.id = cb.file_id
         WHERE ($1::text IS NULL OR cb.direction = $1)
           AND ($2::bigint IS NULL OR cb.department_id = $2)
           AND ($3::date IS NULL OR cb.entry_date >= $3::date)
           AND ($4::date IS NULL OR cb.entry_date <= $4::date)
           AND ($5::boolean = true OR cb.is_active = true)
           AND ($6::text IS NULL OR COALESCE(cb.party, '') ILIKE $6 OR COALESCE(cb.receipt_no, '') ILIKE $6 OR COALESCE(cb.remarks, '') ILIKE $6)
         ORDER BY cb.entry_date ${sortOrder}, cb.id ${sortOrder}`,
        [direction, deptId, fromDate, toDate, includeInactive, search]
      );

      let activeInPaise = 0n;
      let activeOutPaise = 0n;
      const data = res.rows.map((r: any) => {
        const amtP = this.core.toPaise(r.amount);
        if (r.is_active) {
          if (r.direction === 'in') activeInPaise += amtP;
          else activeOutPaise += amtP;
        }
        return {
          ...r,
          id: String(r.id),
          department_id: r.department_id ? String(r.department_id) : null,
          category_id: r.category_id ? String(r.category_id) : null,
          file_id: r.file_id ? String(r.file_id) : null,
          amount: this.core.paiseToRupees(amtP),
          entry_date_ist: this.core.formatIstDate(r.entry_date),
        };
      });

      return {
        data,
        total: data.length,
        balance_summary: {
          total_cash_in: this.core.paiseToRupees(activeInPaise),
          total_cash_out: this.core.paiseToRupees(activeOutPaise),
          net_balance: this.core.paiseToRupees(activeInPaise - activeOutPaise),
        },
      };
    });
  }

  async createCashbookEntry(dto: CreateCashbookEntryDto, user?: any) {
    const amtPaise = this.core.assertValidMoneyPaise(dto.amount, 'amount', false);
    return this.tenantDb.execute(async ({ query }) => {
      const seriesAlloc = await this.core.allocateSeriesNumberInTx(
        query,
        'accounting_receipt',
        dto.series_id ? Number(dto.series_id) : null
      );

      let fileId = dto.file_id ? Number(dto.file_id) : null;
      if (!fileId && dto.attachment_name) {
        const fIns = await query(
          `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'application/pdf', 1024, $3) RETURNING id`,
          [
            `accounting/cashbook/cb_${Date.now()}.pdf`,
            dto.attachment_name.trim(),
            user?.userId ? Number(user.userId) : null,
          ]
        );
        fileId = Number(fIns.rows[0].id);
      }

      const ins = await query(
        `INSERT INTO cashbook_entry (
           direction, entry_date, department_id, category_id, series_id, receipt_no,
           party, amount, remarks, file_id, is_active, created_by
         )
         VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10, true, $11)
         RETURNING *`,
        [
          dto.direction,
          dto.entry_date,
          dto.department_id ? Number(dto.department_id) : null,
          dto.category_id ? Number(dto.category_id) : null,
          seriesAlloc.seriesId,
          seriesAlloc.formattedNo,
          dto.party?.trim() || null,
          this.core.paiseToRupees(amtPaise),
          dto.remarks?.trim() || null,
          fileId,
          user?.userId ? Number(user.userId) : null,
        ]
      );

      return {
        ...ins.rows[0],
        id: String(ins.rows[0].id),
        amount: this.core.paiseToRupees(amtPaise),
        entry_date_ist: this.core.formatIstDate(ins.rows[0].entry_date),
      };
    });
  }

  async updateCashbookEntry(idRaw: string, dto: UpdateCashbookEntryDto) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM cashbook_entry WHERE id = $1`, [id]);
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Cashbook Entry Not Found', code: 'CASHBOOK_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const cur = curRes.rows[0];
      const amtStr =
        dto.amount !== undefined
          ? this.core.paiseToRupees(this.core.assertValidMoneyPaise(dto.amount, 'amount', false))
          : null;

      const upd = await query(
        `UPDATE cashbook_entry
         SET direction = COALESCE($1, direction),
             entry_date = COALESCE($2::date, entry_date),
             department_id = $3,
             category_id = $4,
             party = COALESCE($5, party),
             amount = COALESCE($6::numeric(14,2), amount),
             remarks = COALESCE($7, remarks)
         WHERE id = $8 RETURNING *`,
        [
          dto.direction || null,
          dto.entry_date || null,
          dto.department_id !== undefined ? (dto.department_id ? Number(dto.department_id) : null) : cur.department_id,
          dto.category_id !== undefined ? (dto.category_id ? Number(dto.category_id) : null) : cur.category_id,
          dto.party !== undefined ? dto.party : null,
          amtStr,
          dto.remarks !== undefined ? dto.remarks : null,
          id,
        ]
      );
      return { ...upd.rows[0], id: String(id) };
    });
  }

  async inactivateCashbookEntry(idRaw: string, dto: InactivateCashbookEntryDto) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE cashbook_entry
         SET is_active = false,
             inactivated_reason = $1
         WHERE id = $2 RETURNING *`,
        [dto.inactivated_reason.trim(), id]
      );
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Cashbook Entry Not Found', code: 'CASHBOOK_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { ...upd.rows[0], id: String(id) };
    });
  }

  async exportCashbookEntries(filters: Record<string, any> = {}, user?: any) {
    const listed = await this.listCashbookEntries(filters);
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['receipt_no,entry_date_ist,direction,department,category,party,amount,is_active,inactivated_reason,remarks'];
      for (const c of listed.data) {
        lines.push(
          [
            this.core.escapeCsv(c.receipt_no || ''),
            this.core.escapeCsv(c.entry_date_ist || ''),
            c.direction,
            this.core.escapeCsv(c.department_name || ''),
            this.core.escapeCsv(c.category_label || ''),
            this.core.escapeCsv(c.party || ''),
            c.amount,
            c.is_active,
            this.core.escapeCsv(c.inactivated_reason || ''),
            this.core.escapeCsv(c.remarks || ''),
          ].join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.core.recordExportJobInTx(query, 'cashbook_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, total: listed.data.length };
    });
  }

  // =========================================================================
  // 6. REPORTS (5 ACCOUNTING REPORTS) & EDITABLE DOCUMENT_TEMPLATE PDF PRINT
  // =========================================================================

  getReportsCatalog() {
    return { reports: ACCOUNTING_REPORTS_CATALOG, total: ACCOUNTING_REPORTS_CATALOG.length };
  }

  async runReport(reportCode: string, filters: Record<string, any> = {}) {
    const meta = ACCOUNTING_REPORTS_CATALOG.find((r) => r.code === reportCode) || ACCOUNTING_REPORTS_CATALOG[0];
    let columns: string[] = [];
    let rows: Array<Record<string, any>> = [];
    let summary: Record<string, any> = {};

    if (reportCode === 'vendor_list') {
      const listed = await this.core.listVendors({ ...filters, limit: 500 });
      columns = ['name', 'vendor_type_label', 'email', 'phone', 'gstin', 'pan', 'po_count', 'status'];
      rows = listed.data.map((v: any) => ({
        name: v.name,
        vendor_type_label: v.vendor_type_label || 'General',
        email: v.email || '-',
        phone: v.phone || '-',
        gstin: v.gstin || '-',
        pan: v.pan || '-',
        po_count: v.po_count || 0,
        status: v.is_active ? 'Active' : 'Inactive',
      }));
    } else if (reportCode === 'purchase_request') {
      const listed = await this.listPurchaseRequests({ ...filters, limit: 500 });
      columns = ['id', 'department_name', 'requested_by_name', 'items_count', 'quotations_count', 'status', 'created_at_ist'];
      rows = listed.data.map((pr: any) => ({
        id: `PR-${pr.id}`,
        department_name: pr.department_name || 'Central',
        requested_by_name: pr.requested_by_name,
        items_count: pr.lines.length,
        quotations_count: pr.quotations_count,
        status: pr.status,
        created_at_ist: pr.created_at_ist,
      }));
    } else if (reportCode === 'purchase_order') {
      const listed = await this.listPurchaseOrders({ ...filters, limit: 500 });
      columns = ['po_no', 'ordered_on_ist', 'vendor_name', 'total', 'status', 'sent_at_ist'];
      rows = listed.data.map((po: any) => ({
        po_no: po.po_no,
        ordered_on_ist: po.ordered_on_ist || '',
        vendor_name: po.vendor_name,
        total: po.total,
        status: po.status,
        sent_at_ist: po.sent_at_ist || 'Pending Send',
      }));
    } else if (reportCode === 'expense_list') {
      const listed = await this.listExpenses(filters);
      columns = ['title', 'department_name', 'status', 'estimated_amount', 'bills_count', 'bills_subtotal', 'estimation_variance'];
      rows = listed.data.map((ex: any) => ({
        title: ex.title,
        department_name: ex.department_name || 'Central',
        status: ex.status,
        estimated_amount: ex.estimated_amount,
        bills_count: ex.bills_count,
        bills_subtotal: ex.bills_subtotal,
        estimation_variance: ex.estimation_variance,
      }));
      summary = listed.estimation_summary;
    } else {
      const listed = await this.listCashbookEntries(filters);
      columns = ['receipt_no', 'entry_date_ist', 'direction', 'department_name', 'category_label', 'party', 'amount', 'status'];
      rows = listed.data.map((c: any) => ({
        receipt_no: c.receipt_no || '-',
        entry_date_ist: c.entry_date_ist,
        direction: c.direction === 'in' ? 'Cash In' : 'Cash Out',
        department_name: c.department_name || 'Central',
        category_label: c.category_label || '-',
        party: c.party || '-',
        amount: c.amount,
        status: c.is_active ? 'Active' : `Inactive (${c.inactivated_reason || ''})`,
      }));
      summary = listed.balance_summary;
    }

    return {
      report: meta,
      columns,
      rows,
      total_rows: rows.length,
      summary,
      generated_at_ist: this.core.formatIstDateTime(new Date()),
    };
  }

  async exportReportCsv(reportCode: string, filters: Record<string, any> = {}, user?: any) {
    const rep = await this.runReport(reportCode, filters);
    return this.tenantDb.execute(async ({ query }) => {
      const lines = [rep.columns.join(',')];
      for (const r of rep.rows) {
        lines.push(rep.columns.map((c) => this.core.escapeCsv(r[c])).join(','));
      }
      const csv = lines.join('\n');
      const exp = await this.core.recordExportJobInTx(query, `report_${reportCode}`, 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, total_rows: rep.total_rows };
    });
  }

  private interpolate(html: string, vars: Record<string, string>): string {
    let out = html || '';
    for (const [k, v] of Object.entries(vars)) {
      out = out.split(`{{${k}}}`).join(v ?? '');
    }
    return out;
  }

  async printDocument(dto: PrintAccountingDocumentDto, user?: any) {
    let prePo: any = null;
    let preReport: any = null;
    if (dto.print_kind === 'purchase_order' && dto.po_id) {
      prePo = await this.getPurchaseOrder(String(dto.po_id));
    } else if (dto.print_kind === 'cashbook_register') {
      preReport = await this.runReport('cashbook_balance_summary', dto.filters || {});
    } else if (dto.print_kind === 'accounting_report' && dto.report_code) {
      preReport = await this.runReport(dto.report_code, dto.filters || {});
    }

    return this.tenantDb.execute(async ({ query }) => {
      await this.core.ensureDefaultTemplatesInTx(query);
      const instRes = await query(`SELECT code, name FROM institution WHERE id = app_current_institution()`);
      const instName = instRes.rows[0]?.name || 'Campus ERP Demo College';
      const instCode = instRes.rows[0]?.code || 'CAMPUS';
      const printedTs = this.core.formatIstDateTime(new Date()) || '';

      let targetKind = 'other';
      if (dto.print_kind === 'purchase_order') targetKind = 'purchase_order';
      else if (dto.print_kind === 'cashbook_receipt') targetKind = 'general_receipt';

      let tmplRow: any = null;
      const explicitTemplateId = dto.template_id || prePo?.template_id;
      if (explicitTemplateId) {
        const tRes = await query(`SELECT * FROM document_template WHERE id = $1 AND module_code = 'accounting'`, [
          Number(explicitTemplateId),
        ]);
        tmplRow = tRes.rows[0] || null;
      }
      if (!tmplRow) {
        const tRes = await query(
          `SELECT * FROM document_template
           WHERE module_code = 'accounting' AND kind = $1 AND is_active = true
           ORDER BY is_default DESC, id ASC LIMIT 1`,
          [targetKind]
        );
        tmplRow = tRes.rows[0];
      }

      let bodyRendered = '';
      if (dto.print_kind === 'purchase_order' && prePo) {
        const linesHtml = `<table border="1" cellspacing="0" cellpadding="4" width="100%"><thead><tr><th>Item</th><th>Qty</th><th>Unit Price</th><th>Tax %</th><th>Line Total</th></tr></thead><tbody>${(
          prePo.lines || []
        )
          .map(
            (l: any) =>
              `<tr><td>${l.item_name}</td><td>${l.qty} ${l.unit || ''}</td><td>₹${l.unit_price}</td><td>${l.tax_pct}%</td><td>₹${l.line_total}</td></tr>`
          )
          .join('')}</tbody></table>`;

        const termsArr = Array.isArray(prePo.payment_terms)
          ? prePo.payment_terms
          : Array.isArray(prePo.payment_terms?.installments)
          ? prePo.payment_terms.installments
          : prePo.payment_terms
          ? [prePo.payment_terms]
          : [];
        const termsHtml =
          termsArr.length > 0
            ? `<ul>${termsArr
                .map(
                  (t: any, idx: number) =>
                    `<li>Instalment #${t.installment_no || idx + 1}: ${t.label || t.description || ''} (${t.percent ? `${t.percent}%` : t.amount || ''})</li>`
                )
                .join('')}</ul>`
            : '<p>100% Net 30 Days Post Delivery</p>';

        const approvalHtml =
          (prePo.approval_history || []).length > 0
            ? `<ul>${prePo.approval_history
                .map((a: any) => `<li>Level ${a.step}: ${a.decision} by ${a.actor_name || a.actor_username} (${a.acted_at_ist})</li>`)
                .join('')}</ul>`
            : '<p>Pending Multi-Level Approval</p>';

        bodyRendered = this.interpolate(tmplRow.body_html, {
          institute_name: instName,
          institute_code: instCode,
          po_no: prePo.po_no,
          ordered_on: prePo.ordered_on_ist || '',
          department_name: 'Central Procurement',
          request_no: prePo.request_id ? `PR-${prePo.request_id}` : 'Direct PO',
          request_id: prePo.request_id ? `PR-${prePo.request_id}` : 'Direct PO',
          vendor_name: prePo.vendor_name,
          vendor_gstin: prePo.vendor_gstin || '-',
          vendor_pan: prePo.vendor_pan || '-',
          vendor_email: prePo.vendor_email || '-',
          vendor_phone: prePo.vendor_phone || '-',
          vendor_contact: prePo.vendor_phone || prePo.vendor_email || '-',
          lines_table_html: linesHtml,
          po_lines_html: linesHtml,
          grand_total: prePo.total,
          po_total: prePo.total,
          delivery_terms: prePo.payment_terms?.delivery_terms || 'Standard Campus Delivery',
          warranty_terms: prePo.payment_terms?.warranty_terms || 'Standard Manufacturer Warranty',
          installment_payment_terms_html: termsHtml,
          approval_chain_html: approvalHtml,
          printed_timestamp: printedTs,
        });
      } else if (dto.print_kind === 'cashbook_receipt') {
        const cbRes = await query(
          `SELECT cb.*, d.name AS department_name, cat.label AS category_name
           FROM cashbook_entry cb
           LEFT JOIN department d ON d.id = cb.department_id
           LEFT JOIN lookup_value cat ON cat.id = cb.category_id
           WHERE cb.id = $1`,
          [Number(dto.cashbook_id)]
        );
        if (cbRes.rows.length === 0) {
          throw new HttpException({ title: 'Cashbook Entry Not Found', code: 'CASHBOOK_NOT_FOUND' }, HttpStatus.NOT_FOUND);
        }
        const cb = cbRes.rows[0];
        bodyRendered = this.interpolate(tmplRow.body_html, {
          institute_name: instName,
          institute_code: instCode,
          receipt_no: cb.receipt_no || `CB-${cb.id}`,
          direction_label: cb.direction === 'in' ? 'Cash In' : 'Cash Out',
          entry_date: this.core.formatIstDate(cb.entry_date) || '',
          department_name: cb.department_name || 'General',
          category_name: cb.category_name || 'General',
          party: cb.party || '-',
          amount: this.core.paiseToRupees(this.core.toPaise(cb.amount)),
          remarks: cb.remarks || '-',
          printed_timestamp: printedTs,
        });
      } else if (dto.print_kind === 'receipt_series_list') {
        const sRes = await query(`SELECT * FROM number_series WHERE purpose = 'accounting_receipt' ORDER BY id ASC`);
        const tbl = `<table border="1" cellspacing="0" cellpadding="4" width="100%"><thead><tr><th>Series Name</th><th>Prefix</th><th>Next No</th></tr></thead><tbody>${sRes.rows
          .map((s: any) => `<tr><td>${s.name}</td><td>${s.prefix}</td><td>${s.next_number}</td></tr>`)
          .join('')}</tbody></table>`;
        bodyRendered = this.interpolate(tmplRow.body_html, {
          institute_name: instName,
          institute_code: instCode,
          report_title: 'Accounting Receipt Series Register',
          subtitle: `${sRes.rows.length} Series`,
          content_html: tbl,
          printed_timestamp: printedTs,
        });
      } else if (dto.print_kind === 'cash_out_categories') {
        const cRes = await query(`SELECT * FROM lookup_value WHERE list_code = 'cash_out_category' ORDER BY label ASC`);
        const tbl = `<table border="1" cellspacing="0" cellpadding="4" width="100%"><thead><tr><th>Code</th><th>Category</th><th>Status</th></tr></thead><tbody>${cRes.rows
          .map((c: any) => `<tr><td>${c.code || ''}</td><td>${c.label}</td><td>${c.is_active ? 'Active' : 'Inactive'}</td></tr>`)
          .join('')}</tbody></table>`;
        bodyRendered = this.interpolate(tmplRow.body_html, {
          institute_name: instName,
          institute_code: instCode,
          report_title: 'Cash-Out Categories Master List',
          subtitle: `${cRes.rows.length} Categories`,
          content_html: tbl,
          printed_timestamp: printedTs,
        });
      } else {
        const rep = preReport || { report: { title: 'Accounting Register' }, columns: [], rows: [] };
        const tbl = `<table border="1" cellspacing="0" cellpadding="4" width="100%"><thead><tr>${rep.columns
          .map((c: string) => `<th>${c}</th>`)
          .join('')}</tr></thead><tbody>${rep.rows
          .map((r: any) => `<tr>${rep.columns.map((c: string) => `<td>${r[c] ?? ''}</td>`).join('')}</tr>`)
          .join('')}</tbody></table>`;
        bodyRendered = this.interpolate(tmplRow.body_html, {
          institute_name: instName,
          institute_code: instCode,
          report_title: rep.report.title,
          subtitle: `${rep.rows.length} Rows`,
          content_html: tbl,
          printed_timestamp: printedTs,
        });
      }

      const headerHtml = this.interpolate(tmplRow.layout?.header_html || '', {
        institute_name: instName,
        institute_code: instCode,
      });
      const footerHtml = this.interpolate(tmplRow.layout?.footer_html || '', {
        printed_timestamp: printedTs,
      });

      const renderedHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${headerHtml}${bodyRendered}${footerHtml}</body></html>`;
      const pdfBuf = this.core.buildValidPdfBuffer(renderedHtml, tmplRow.orientation || 'portrait');
      const exp = await this.core.recordExportJobInTx(
        query,
        `print_${dto.print_kind}`,
        'pdf',
        dto as any,
        pdfBuf,
        user?.userId
      );

      return {
        template_id: String(tmplRow.id),
        template_name: tmplRow.name,
        orientation: tmplRow.orientation,
        export_job_id: exp.jobId,
        file_id: exp.fileId,
        rendered_html: renderedHtml,
        pdf_base64: pdfBuf.toString('base64'),
      };
    });
  }
}
