import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  CreateVendorDto,
  UpdateVendorDto,
  CreateLedgerAccountDto,
  CreateAccountingBankAccountDto,
  UpdateAccountingBankAccountDto,
  UpsertAccountingSeriesDto,
  UpsertPoApproverDto,
  UpsertAccountingLookupDto,
  UpsertAccountingTemplateDto,
} from './dto/accounting.dto.js';

@Injectable()
export class AccountingCoreService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // 1. PURE BIGINT DECIMAL MONEY ENGINE (NUMERIC(12,2) / NUMERIC(14,2) INR)
  // =========================================================================

  assertValidMoneyPaise(val: string | number | null | undefined, field = 'amount', allowZero = false): bigint {
    if (val === null || val === undefined || String(val).trim() === '') {
      throw new HttpException(
        { title: 'Invalid Money Amount', code: 'INVALID_DECIMAL_MONEY', message: `'${field}' is required` },
        HttpStatus.UNPROCESSABLE_ENTITY
      );
    }
    const clean = String(val).trim().replace(/,/g, '');
    if (!/^-?\d+(\.\d{1,2})?$/.test(clean)) {
      throw new HttpException(
        {
          title: 'Invalid Money Precision',
          code: 'INVALID_DECIMAL_MONEY',
          message: `'${field}' must be an exact INR decimal with at most 2 decimal places.`,
        },
        HttpStatus.UNPROCESSABLE_ENTITY
      );
    }
    const paise = this.toPaise(clean);
    if (paise < 0n || (!allowZero && paise === 0n)) {
      throw new HttpException(
        {
          title: 'Invalid Amount',
          code: 'NON_POSITIVE_AMOUNT_INVALID',
          message: `'${field}' must be ${allowZero ? 'non-negative' : 'greater than 0.00'}`,
        },
        HttpStatus.UNPROCESSABLE_ENTITY
      );
    }
    return paise;
  }

  toPaise(val: string | number | bigint | null | undefined): bigint {
    if (typeof val === 'bigint') return val;
    if (val === null || val === undefined || val === '') return 0n;
    const clean = String(val).trim().replace(/,/g, '');
    if (!clean) return 0n;
    const neg = clean.startsWith('-');
    const unsigned = neg ? clean.slice(1) : clean;
    const [wholePart = '0', fracPart = ''] = unsigned.split('.');
    const whole = BigInt(wholePart.replace(/\D/g, '') || '0');
    const paddedFrac = (fracPart.replace(/\D/g, '') + '00').slice(0, 2);
    const frac = BigInt(paddedFrac || '0');
    const res = whole * 100n + frac;
    return neg ? -res : res;
  }

  paiseToRupees(paise: bigint): string {
    const neg = paise < 0n;
    const abs = neg ? -paise : paise;
    const whole = abs / 100n;
    const frac = abs % 100n;
    return `${neg ? '-' : ''}${whole.toString()}.${frac.toString().padStart(2, '0')}`;
  }

  /**
   * Computes exact line subtotal, tax, and line total in BigInt paise without floats:
   * qty (up to 2 decimals) * unit_price (paise) * (1 + tax_pct/100)
   */
  computeLineAmountsPaise(
    qtyRaw: string | number,
    unitPriceRaw: string | number,
    taxPctRaw: string | number = '0'
  ): { qtyStr: string; unitPriceStr: string; taxPctStr: string; subtotalPaise: bigint; taxPaise: bigint; totalPaise: bigint } {
    const qtyClean = String(qtyRaw ?? '1').trim();
    if (!/^\d+(\.\d{1,2})?$/.test(qtyClean) || this.toPaise(qtyClean) <= 0n) {
      throw new HttpException(
        { title: 'Invalid Quantity', code: 'INVALID_QTY', message: 'Quantity must be a positive decimal' },
        HttpStatus.UNPROCESSABLE_ENTITY
      );
    }
    const qtyHundredths = this.toPaise(qtyClean); // qty * 100
    const unitPricePaise = this.assertValidMoneyPaise(unitPriceRaw, 'unit_price', true);

    const taxClean = String(taxPctRaw ?? '0').trim() || '0';
    if (!/^\d+(\.\d{1,2})?$/.test(taxClean)) {
      throw new HttpException(
        { title: 'Invalid Tax Percent', code: 'INVALID_TAX_PCT', message: 'tax_pct must be a non-negative percentage' },
        HttpStatus.UNPROCESSABLE_ENTITY
      );
    }
    const taxBps = this.toPaise(taxClean); // tax_pct * 100 (basis points, e.g. 18.00% -> 1800n)

    const subtotalPaise = (qtyHundredths * unitPricePaise + 50n) / 100n;
    const taxPaise = (subtotalPaise * taxBps + 5000n) / 10000n;
    const totalPaise = subtotalPaise + taxPaise;

    return {
      qtyStr: this.paiseToRupees(qtyHundredths),
      unitPriceStr: this.paiseToRupees(unitPricePaise),
      taxPctStr: this.paiseToRupees(taxBps),
      subtotalPaise,
      taxPaise,
      totalPaise,
    };
  }

  toIsoDate(val: any): string {
    if (!val) return new Date().toISOString().slice(0, 10);
    if (typeof val === 'string') return val.slice(0, 10);
    if (val instanceof Date && !Number.isNaN(val.getTime())) {
      const y = val.getFullYear();
      const m = String(val.getMonth() + 1).padStart(2, '0');
      const d = String(val.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    return String(val).slice(0, 10);
  }

  formatIstDate(val: any): string | null {
    if (!val) return null;
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d);
  }

  formatIstDateTime(val: any): string | null {
    if (!val) return null;
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return null;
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

  escapeCsv(val: any): string {
    if (val === null || val === undefined) return '';
    const s = String(val);
    if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  parseCsvRows(csvText: string): Array<Record<string, string>> {
    const lines = (csvText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) return [];

    const splitLine = (line: string): string[] => {
      const cols: string[] = [];
      let cur = '';
      let inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQ = !inQ;
          }
        } else if (ch === ',' && !inQ) {
          cols.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cols.push(cur.trim());
      return cols;
    };

    const headers = splitLine(lines[0]).map((h) => h.toLowerCase().trim());
    const out: Array<Record<string, string>> = [];
    for (let i = 1; i < lines.length; i++) {
      const vals = splitLine(lines[i]);
      const row: Record<string, string> = {};
      headers.forEach((h, idx) => {
        row[h] = vals[idx] ?? '';
      });
      out.push(row);
    }
    return out;
  }

  buildValidPdfBuffer(renderedHtml: string, orientation = 'portrait'): Buffer {
    const plainText = (renderedHtml || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800)
      .replace(/[()\\]/g, '');

    const streamContent = `BT /F1 10 Tf 36 760 Td (${plainText || 'Campus ERP Accounting Document'}) Tj ET`;
    const mediaBox = orientation === 'landscape' ? '842 595' : '595 842';
    const pdf = [
      '%PDF-1.4',
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${mediaBox}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj`,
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
    return Buffer.from(pdf, 'utf8');
  }

  async recordExportJobInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    reportCode: string,
    format: 'csv' | 'pdf',
    filters: Record<string, any>,
    buffer: Buffer,
    userId?: string | number | null
  ): Promise<{ jobId: string; fileId: string }> {
    const uid = userId ? Number(userId) : null;
    const ext = format === 'pdf' ? 'pdf' : 'csv';
    const mime = format === 'pdf' ? 'application/pdf' : 'text/csv';
    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [`accounting/exports/${reportCode}_${Date.now()}.${ext}`, `${reportCode}.${ext}`, mime, buffer.byteLength, uid]
    );
    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('accounting', $1, $2, $3::jsonb, 'done', $4, $5) RETURNING id`,
      [reportCode, format, JSON.stringify(filters || {}), fileRes.rows[0].id, uid]
    );
    return { jobId: String(jobRes.rows[0].id), fileId: String(fileRes.rows[0].id) };
  }

  async allocateSeriesNumberInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    purpose: 'purchase_order' | 'accounting_receipt',
    explicitSeriesId?: number | null
  ): Promise<{ seriesId: number; formattedNo: string }> {
    let seriesRow: any = null;
    if (explicitSeriesId) {
      const sRes = await query(`SELECT * FROM number_series WHERE id = $1 AND is_active = true FOR UPDATE`, [
        explicitSeriesId,
      ]);
      seriesRow = sRes.rows[0] || null;
    }
    if (!seriesRow) {
      const sRes = await query(
        `SELECT * FROM number_series WHERE purpose = $1 AND is_active = true ORDER BY id ASC LIMIT 1 FOR UPDATE`,
        [purpose]
      );
      seriesRow = sRes.rows[0] || null;
    }
    if (!seriesRow) {
      const instId = this.tenantDb.institutionId;
      const prefix = purpose === 'purchase_order' ? `PO-${instId}-` : `CB-${instId}-`;
      const name = purpose === 'purchase_order' ? 'Default Purchase Order Series' : 'Default Cashbook Receipt Series';
      const ins = await query(
        `INSERT INTO number_series (purpose, name, prefix, suffix, next_number, pad_to, is_active)
         VALUES ($1, $2, $3, '', 1, 4, true)
         ON CONFLICT (institution_id, purpose, name) DO UPDATE SET is_active = true
         RETURNING *`,
        [purpose, name, prefix]
      );
      const lockRes = await query(`SELECT * FROM number_series WHERE id = $1 FOR UPDATE`, [ins.rows[0].id]);
      seriesRow = lockRes.rows[0];
    }

    const nextNum = BigInt(seriesRow.next_number || 1);
    const padTo = Number(seriesRow.pad_to || 4);
    const formattedNo = `${seriesRow.prefix || ''}${nextNum.toString().padStart(padTo, '0')}${seriesRow.suffix || ''}`;
    await query(`UPDATE number_series SET next_number = next_number + 1 WHERE id = $1`, [seriesRow.id]);
    return { seriesId: Number(seriesRow.id), formattedNo };
  }

  // =========================================================================
  // 2. BUSINESS RULE 3 HELPER: CHART OF ACCOUNTS & BALANCED DOUBLE-ENTRY LEDGER
  // =========================================================================

  async ensureDefaultLedgerAccountsInTx(query: (sql: string, params?: any[]) => Promise<any>): Promise<{
    cashBankAccountId: number;
    payableAccountId: number;
    operatingExpenseAccountId: number;
    procurementExpenseAccountId: number;
  }> {
    const existing = await query(`SELECT id, code, kind FROM ledger_account ORDER BY id ASC`);
    const findOrCreate = async (code: string, name: string, kind: string): Promise<number> => {
      const match = existing.rows.find((r: any) => r.code === code);
      if (match) return Number(match.id);
      const ins = await query(
        `INSERT INTO ledger_account (code, name, kind) VALUES ($1, $2, $3) RETURNING id`,
        [code, name, kind]
      );
      return Number(ins.rows[0].id);
    };

    const cashBankAccountId = await findOrCreate('1001', 'Cash & Bank Account', 'asset');
    const payableAccountId = await findOrCreate('2001', 'Accounts Payable (Vendors & Payees)', 'liability');
    const operatingExpenseAccountId = await findOrCreate('5001', 'General & Departmental Operating Expense', 'expense');
    const procurementExpenseAccountId = await findOrCreate('5002', 'Procurement & Purchase Expense', 'expense');

    return {
      cashBankAccountId,
      payableAccountId,
      operatingExpenseAccountId,
      procurementExpenseAccountId,
    };
  }

  async postBalancedJournalEntryInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    opts: {
      entryDate: string;
      narration: string;
      sourceType: 'expense' | 'expense_bill' | 'vendor_bill' | 'vendor_payment' | 'manual';
      sourceId: number | null;
      debitAccountId: number;
      creditAccountId: number;
      amountPaise: bigint;
    }
  ): Promise<number> {
    const amtStr = this.paiseToRupees(opts.amountPaise);
    const jeIns = await query(
      `INSERT INTO journal_entry (entry_date, narration, source_type, source_id)
       VALUES ($1::date, $2, $3, $4)
       RETURNING id`,
      [opts.entryDate, opts.narration, opts.sourceType, opts.sourceId]
    );
    const entryId = Number(jeIns.rows[0].id);

    await query(
      `INSERT INTO journal_line (entry_id, account_id, debit, credit)
       VALUES
         ($1, $2, $4::numeric(14,2), 0.00),
         ($1, $3, 0.00, $4::numeric(14,2))`,
      [entryId, opts.debitAccountId, opts.creditAccountId, amtStr]
    );

    return entryId;
  }

  // =========================================================================
  // 3. EDITABLE DOCUMENT TEMPLATES (PO TEMPLATE PARAMETERS + RECEIPT DESIGN)
  // =========================================================================

  async ensureDefaultTemplatesInTx(query: (sql: string, params?: any[]) => Promise<any>) {
    const existing = await query(`SELECT id, kind FROM document_template WHERE module_code = 'accounting'`);
    const hasPo = existing.rows.some((r: any) => r.kind === 'purchase_order');
    const hasReceipt = existing.rows.some((r: any) => r.kind === 'general_receipt');
    const hasReport = existing.rows.some((r: any) => r.kind === 'other');

    if (!hasPo) {
      await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
         )
         VALUES ($1, 'purchase_order', 'Standard Official Purchase Order Template', 'A4', 'portrait', $2, $3::jsonb, true, $4::text[])`,
        [
          'accounting',
          '<div class="po-doc"><h2>Purchase Order — {{po_no}}</h2><p>Ordered Date: {{ordered_on}} | Department: {{department_name}} | PR Ref: {{request_no}}</p><p><strong>Vendor:</strong> {{vendor_name}} | GSTIN: {{vendor_gstin}} | PAN: {{vendor_pan}} | Contact: {{vendor_contact}}</p>{{lines_table_html}}<p><strong>Grand Total: ₹{{grand_total}}</strong></p><h4>Instalment & Payment Terms</h4>{{installment_payment_terms_html}}<h4>Approval Chain</h4>{{approval_chain_html}}</div>',
          JSON.stringify({
            header_html:
              '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Central Procurement & Accounts Section</p></header>',
            footer_html:
              '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;display:flex;justify-content:space-between;"><span>Authorized Purchase Order | Campus ERP</span><span>Printed: {{printed_timestamp}}</span></footer>',
          }),
          [
            'institute_name',
            'institute_code',
            'po_no',
            'ordered_on',
            'department_name',
            'request_no',
            'vendor_name',
            'vendor_gstin',
            'vendor_pan',
            'vendor_contact',
            'lines_table_html',
            'grand_total',
            'installment_payment_terms_html',
            'approval_chain_html',
            'printed_timestamp',
          ],
        ]
      );
    }

    if (!hasReceipt) {
      await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
         )
         VALUES ($1, 'general_receipt', 'Cashbook Voucher & Accounting Receipt Design', 'A4', 'portrait', $2, $3::jsonb, true, $4::text[])`,
        [
          'accounting',
          '<div class="cb-receipt"><h3>Cashbook {{direction_label}} Voucher — {{receipt_no}}</h3><p>Date: {{entry_date}} | Department: {{department_name}} | Category: {{category_name}}</p><p>Party: <strong>{{party}}</strong> | Amount: <strong>₹{{amount}}</strong></p><p>Remarks: {{remarks}}</p></div>',
          JSON.stringify({
            header_html:
              '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Accounts & Cash Office</p></header>',
            footer_html:
              '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;"><span>Cashier / Accounts Officer | Printed: {{printed_timestamp}}</span></footer>',
          }),
          [
            'institute_name',
            'institute_code',
            'receipt_no',
            'direction_label',
            'entry_date',
            'department_name',
            'category_name',
            'party',
            'amount',
            'remarks',
            'printed_timestamp',
          ],
        ]
      );
    }

    if (!hasReport) {
      await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
         )
         VALUES ($1, 'other', 'Accounting & Purchasing Register Report Template', 'A4', 'landscape', $2, $3::jsonb, true, $4::text[])`,
        [
          'accounting',
          '<div class="acc-report"><h2>{{report_title}}</h2><p>{{subtitle}} | Printed: {{printed_timestamp}}</p>{{content_html}}</div>',
          JSON.stringify({
            header_html:
              '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Accounting & Purchasing Reports</p></header>',
            footer_html:
              '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;"><span>Campus ERP Accounting Register</span></footer>',
          }),
          ['institute_name', 'institute_code', 'report_title', 'subtitle', 'content_html', 'printed_timestamp'],
        ]
      );
    }
  }

  // =========================================================================
  // 4. DASHBOARD (Module Overview)
  // =========================================================================

  async getDashboard() {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureDefaultLedgerAccountsInTx(query);
      await this.ensureDefaultTemplatesInTx(query);

      const countsRes = await query(
        `SELECT
           (SELECT COUNT(*)::int FROM vendor WHERE is_active = true) AS active_vendors,
           (SELECT COUNT(*)::int FROM vendor) AS total_vendors,
           (SELECT COUNT(*)::int FROM purchase_request) AS total_purchase_requests,
           (SELECT COUNT(*)::int FROM purchase_request WHERE status IN ('draft', 'sent_for_quote', 'quoted')) AS open_purchase_requests,
           (SELECT COUNT(*)::int FROM purchase_order) AS total_purchase_orders,
           (SELECT COUNT(*)::int FROM purchase_order WHERE status = 'pending_approval') AS pending_approval_pos,
           (SELECT COUNT(*)::int FROM purchase_order WHERE status = 'approved') AS approved_pos,
           (SELECT COALESCE(SUM(total), 0)::numeric(14,2)::text FROM purchase_order WHERE status <> 'cancelled') AS total_po_value,
           (SELECT COUNT(*)::int FROM expense WHERE status <> 'inactive') AS active_expenses,
           (SELECT COALESCE(SUM(estimated_amount), 0)::numeric(14,2)::text FROM expense WHERE status <> 'inactive') AS total_estimated_expenses,
           (SELECT COALESCE(SUM(amount), 0)::numeric(14,2)::text FROM expense_bill) AS total_expense_bills,
           (SELECT COALESCE(SUM(amount), 0)::numeric(14,2)::text FROM cashbook_entry WHERE is_active = true AND direction = 'in') AS cash_in_total,
           (SELECT COALESCE(SUM(amount), 0)::numeric(14,2)::text FROM cashbook_entry WHERE is_active = true AND direction = 'out') AS cash_out_total,
           (SELECT COUNT(*)::int FROM journal_entry) AS journal_entries_count,
           (SELECT COALESCE(SUM(amount), 0)::numeric(14,2)::text FROM vendor_bill) AS total_vendor_bills`
      );

      const c = countsRes.rows[0];
      const cashInP = this.toPaise(c.cash_in_total);
      const cashOutP = this.toPaise(c.cash_out_total);
      const netCashP = cashInP - cashOutP;

      const recentPos = await query(
        `SELECT po.id, po.po_no, po.total, po.status, po.ordered_on, po.sent_at, v.name AS vendor_name
         FROM purchase_order po
         JOIN vendor v ON v.id = po.vendor_id
         ORDER BY po.id DESC LIMIT 5`
      );

      return {
        kpis: {
          active_vendors: c.active_vendors,
          total_vendors: c.total_vendors,
          total_purchase_requests: c.total_purchase_requests,
          open_purchase_requests: c.open_purchase_requests,
          total_purchase_orders: c.total_purchase_orders,
          pending_approval_pos: c.pending_approval_pos,
          approved_pos: c.approved_pos,
          total_po_value: this.paiseToRupees(this.toPaise(c.total_po_value)),
          active_expenses: c.active_expenses,
          total_estimated_expenses: this.paiseToRupees(this.toPaise(c.total_estimated_expenses)),
          total_expense_bills: this.paiseToRupees(this.toPaise(c.total_expense_bills)),
          cash_in_total: this.paiseToRupees(cashInP),
          cash_out_total: this.paiseToRupees(cashOutP),
          net_cash_balance: this.paiseToRupees(netCashP),
          journal_entries_count: c.journal_entries_count,
          total_vendor_bills: this.paiseToRupees(this.toPaise(c.total_vendor_bills)),
        },
        recentPurchaseOrders: recentPos.rows.map((p: any) => ({
          ...p,
          id: String(p.id),
          total: this.paiseToRupees(this.toPaise(p.total)),
          ordered_on_ist: this.formatIstDate(p.ordered_on),
        })),
      };
    });
  }

  // =========================================================================
  // 5. VENDOR MANAGEMENT & BUSINESS RULE 1 (UNIQUE VENDOR EMAIL PER COLLEGE)
  // =========================================================================

  async listVendors(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const typeId = filters.vendor_type_id && filters.vendor_type_id !== 'all' ? Number(filters.vendor_type_id) : null;
      const isSupplier =
        filters.is_supplier === 'true' ? true : filters.is_supplier === 'false' ? false : null;
      const isManufacturer =
        filters.is_manufacturer === 'true' ? true : filters.is_manufacturer === 'false' ? false : null;
      const isActive =
        filters.is_active === 'true' ? true : filters.is_active === 'false' ? false : null;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
      const page = Math.max(1, Number(filters.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(filters.limit) || 50));
      const offset = (page - 1) * limit;

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM vendor v
         LEFT JOIN lookup_value vt ON vt.id = v.vendor_type_id
         WHERE ($1::bigint IS NULL OR v.vendor_type_id = $1)
           AND ($2::boolean IS NULL OR v.is_supplier = $2)
           AND ($3::boolean IS NULL OR v.is_manufacturer = $3)
           AND ($4::boolean IS NULL OR v.is_active = $4)
           AND ($5::text IS NULL OR
                v.name ILIKE $5 OR
                COALESCE(v.email::text, '') ILIKE $5 OR
                COALESCE(v.phone, '') ILIKE $5 OR
                COALESCE(v.gstin, '') ILIKE $5 OR
                COALESCE(v.pan, '') ILIKE $5 OR
                COALESCE(v.contact::text, '') ILIKE $5 OR
                COALESCE(vt.label, '') ILIKE $5)`,
        [typeId, isSupplier, isManufacturer, isActive, search]
      );

      const res = await query(
        `SELECT v.*, vt.label AS vendor_type_label,
                (SELECT COUNT(*)::int FROM purchase_order po WHERE po.vendor_id = v.id) AS po_count
         FROM vendor v
         LEFT JOIN lookup_value vt ON vt.id = v.vendor_type_id
         WHERE ($1::bigint IS NULL OR v.vendor_type_id = $1)
           AND ($2::boolean IS NULL OR v.is_supplier = $2)
           AND ($3::boolean IS NULL OR v.is_manufacturer = $3)
           AND ($4::boolean IS NULL OR v.is_active = $4)
           AND ($5::text IS NULL OR
                v.name ILIKE $5 OR
                COALESCE(v.email::text, '') ILIKE $5 OR
                COALESCE(v.phone, '') ILIKE $5 OR
                COALESCE(v.gstin, '') ILIKE $5 OR
                COALESCE(v.pan, '') ILIKE $5 OR
                COALESCE(v.contact::text, '') ILIKE $5 OR
                COALESCE(vt.label, '') ILIKE $5)
         ORDER BY v.id DESC
         LIMIT $6 OFFSET $7`,
        [typeId, isSupplier, isManufacturer, isActive, search, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          vendor_type_id: r.vendor_type_id ? String(r.vendor_type_id) : null,
        })),
        total: countRes.rows[0].total,
        page,
        limit,
      };
    });
  }

  async getVendor(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Vendor Not Found', code: 'VENDOR_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT v.*, vt.label AS vendor_type_label
         FROM vendor v
         LEFT JOIN lookup_value vt ON vt.id = v.vendor_type_id
         WHERE v.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException({ title: 'Vendor Not Found', code: 'VENDOR_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return {
        ...res.rows[0],
        id: String(res.rows[0].id),
        vendor_type_id: res.rows[0].vendor_type_id ? String(res.rows[0].vendor_type_id) : null,
      };
    });
  }

  /**
   * Business Rule 1: Vendor email must be unique per college.
   */
  private async assertUniqueVendorEmailInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    emailRaw?: string | null,
    excludeVendorId?: number
  ) {
    const email = (emailRaw || '').trim();
    if (!email) return;
    const dup = await query(
      `SELECT id, name FROM vendor
       WHERE LOWER(email::text) = LOWER($1)
         AND ($2::bigint IS NULL OR id <> $2)
       LIMIT 1`,
      [email, excludeVendorId || null]
    );
    if (dup.rows.length > 0) {
      throw new HttpException(
        {
          title: 'Duplicate Vendor Email',
          code: 'DUPLICATE_VENDOR_EMAIL',
          message: `A vendor with email '${email}' already exists in this college (${dup.rows[0].name}).`,
        },
        HttpStatus.CONFLICT
      );
    }
  }

  async createVendor(dto: CreateVendorDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const cleanEmail = dto.email?.trim() || null;
      await this.assertUniqueVendorEmailInTx(query, cleanEmail);

      const ins = await query(
        `INSERT INTO vendor (
           name, gstin, contact, bank_details, vendor_type_id, email, phone, pan,
           is_supplier, is_manufacturer, is_active
         )
         VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6, $7, $8, $9, $10, $11)
         RETURNING *`,
        [
          dto.name.trim(),
          dto.gstin?.trim() || null,
          JSON.stringify(dto.contact || {}),
          JSON.stringify(dto.bank_details || {}),
          dto.vendor_type_id ? Number(dto.vendor_type_id) : null,
          cleanEmail,
          dto.phone?.trim() || null,
          dto.pan?.trim().toUpperCase() || null,
          dto.is_supplier !== false,
          Boolean(dto.is_manufacturer),
          dto.is_active !== false,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async updateVendor(idRaw: string, dto: UpdateVendorDto) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Vendor Not Found', code: 'VENDOR_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM vendor WHERE id = $1`, [id]);
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Vendor Not Found', code: 'VENDOR_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const cur = curRes.rows[0];
      const nextEmail = dto.email !== undefined ? (dto.email?.trim() || null) : cur.email;
      if (nextEmail) {
        await this.assertUniqueVendorEmailInTx(query, nextEmail, id);
      }

      const upd = await query(
        `UPDATE vendor
         SET name = COALESCE($1, name),
             gstin = $2,
             email = $3,
             phone = $4,
             pan = $5,
             vendor_type_id = $6,
             is_supplier = COALESCE($7, is_supplier),
             is_manufacturer = COALESCE($8, is_manufacturer),
             is_active = COALESCE($9, is_active),
             contact = COALESCE($10::jsonb, contact),
             bank_details = COALESCE($11::jsonb, bank_details)
         WHERE id = $12 RETURNING *`,
        [
          dto.name?.trim() || null,
          dto.gstin !== undefined ? (dto.gstin?.trim() || null) : cur.gstin,
          nextEmail,
          dto.phone !== undefined ? (dto.phone?.trim() || null) : cur.phone,
          dto.pan !== undefined ? (dto.pan?.trim().toUpperCase() || null) : cur.pan,
          dto.vendor_type_id !== undefined ? (dto.vendor_type_id ? Number(dto.vendor_type_id) : null) : cur.vendor_type_id,
          dto.is_supplier !== undefined ? dto.is_supplier : null,
          dto.is_manufacturer !== undefined ? dto.is_manufacturer : null,
          dto.is_active !== undefined ? dto.is_active : null,
          dto.contact ? JSON.stringify(dto.contact) : null,
          dto.bank_details ? JSON.stringify(dto.bank_details) : null,
          id,
        ]
      );
      return { ...upd.rows[0], id: String(id) };
    });
  }

  private async removeOrDeactivateVendorInTx(query: (sql: string, params?: any[]) => Promise<any>, id: number) {
    const usedRes = await query(
      `SELECT 1 FROM purchase_order WHERE vendor_id = $1
       UNION ALL SELECT 1 FROM quotation WHERE vendor_id = $1
       UNION ALL SELECT 1 FROM vendor_bill WHERE vendor_id = $1
       UNION ALL SELECT 1 FROM expense_bill WHERE payee_vendor_id = $1
       LIMIT 1`,
      [id]
    );
    if (usedRes.rows.length > 0) {
      await query(`UPDATE vendor SET is_active = false WHERE id = $1`, [id]);
      return 'deactivated';
    }
    const del = await query(`DELETE FROM vendor WHERE id = $1 RETURNING id`, [id]);
    return del.rows.length > 0 ? 'deleted' : 'not_found';
  }

  async deleteVendor(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Vendor Not Found', code: 'VENDOR_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const outcome = await this.removeOrDeactivateVendorInTx(query, id);
      if (outcome === 'not_found') {
        throw new HttpException({ title: 'Vendor Not Found', code: 'VENDOR_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { id: String(id), outcome };
    });
  }

  async bulkDeleteVendors(idsRaw: Array<string | number>) {
    const ids = idsRaw.map(Number).filter((n) => Number.isFinite(n) && n > 0);
    return this.tenantDb.execute(async ({ query }) => {
      let deleted = 0;
      let deactivated = 0;
      for (const id of ids) {
        const res = await this.removeOrDeactivateVendorInTx(query, id);
        if (res === 'deleted') deleted++;
        else if (res === 'deactivated') deactivated++;
      }
      return { deleted, deactivated, total_processed: deleted + deactivated };
    });
  }

  async exportVendors(filters: Record<string, any> = {}, user?: any) {
    const listed = await this.listVendors({ ...filters, limit: 1000 });
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['id,name,vendor_type,email,phone,gstin,pan,is_supplier,is_manufacturer,is_active'];
      for (const v of listed.data) {
        lines.push(
          [
            v.id,
            this.escapeCsv(v.name),
            this.escapeCsv(v.vendor_type_label || ''),
            this.escapeCsv(v.email || ''),
            this.escapeCsv(v.phone || ''),
            this.escapeCsv(v.gstin || ''),
            this.escapeCsv(v.pan || ''),
            v.is_supplier,
            v.is_manufacturer,
            v.is_active,
          ].join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(query, 'vendors_bulk_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, total: listed.data.length };
    });
  }

  // =========================================================================
  // 6. ACCOUNT SETTING, LEDGER ACCOUNTS, JOURNAL ENTRIES & PO APPROVERS
  // =========================================================================

  async getSettingsBundle() {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureDefaultLedgerAccountsInTx(query);
      await this.ensureDefaultTemplatesInTx(query);

      const banksRes = await query(
        `SELECT ba.*, lv.label AS bank_name, la.name AS ledger_account_name
         FROM bank_account ba
         LEFT JOIN lookup_value lv ON lv.id = ba.bank_name_id
         LEFT JOIN ledger_account la ON la.id = ba.ledger_account_id
         ORDER BY ba.id DESC`
      );
      const seriesRes = await query(
        `SELECT * FROM number_series
         WHERE purpose IN ('purchase_order', 'accounting_receipt')
         ORDER BY purpose ASC, id ASC`
      );
      const approversRes = await query(
        `SELECT aa.*,
                u.username AS approver_username,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS approver_name,
                r.name AS approver_role_name
         FROM approver_assignment aa
         LEFT JOIN app_user u ON u.id = aa.approver_user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN role r ON r.id = aa.approver_role_id
         WHERE aa.module_code = 'accounting' AND aa.subject_type = 'purchase_order'
         ORDER BY aa.level ASC, aa.id ASC`
      );
      const lookupsRes = await query(
        `SELECT * FROM lookup_value
         WHERE list_code IN ('vendor_type', 'bill_category', 'cash_out_category', 'bank_name')
         ORDER BY list_code ASC, sort_order ASC, label ASC`
      );
      const templatesRes = await query(
        `SELECT * FROM document_template WHERE module_code = 'accounting' ORDER BY id ASC`
      );
      const ledgerRes = await query(`SELECT * FROM ledger_account ORDER BY code ASC, id ASC`);
      const deptRes = await query(`SELECT id, code, name FROM department ORDER BY code ASC`);
      const empRes = await query(
        `SELECT e.id, e.employee_code, e.designation,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                u.id AS user_id
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN app_user u ON u.person_id = p.id
         ORDER BY p.first_name ASC LIMIT 150`
      );
      const staffUsersRes = await query(
        `SELECT u.id, u.username, TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
         FROM app_user u JOIN person p ON p.id = u.person_id
         WHERE u.status = 'active'
         ORDER BY p.first_name ASC LIMIT 150`
      );
      const rolesRes = await query(`SELECT id, code, name FROM role ORDER BY name ASC`);
      const itemsRes = await query(`SELECT id, name, category, unit, is_asset FROM item ORDER BY name ASC LIMIT 200`);

      return {
        bankAccounts: banksRes.rows.map((b: any) => ({ ...b, id: String(b.id) })),
        poSeries: seriesRes.rows
          .filter((s: any) => s.purpose === 'purchase_order')
          .map((s: any) => ({ ...s, id: String(s.id) })),
        receiptSeries: seriesRes.rows
          .filter((s: any) => s.purpose === 'accounting_receipt')
          .map((s: any) => ({ ...s, id: String(s.id) })),
        poApprovers: approversRes.rows.map((a: any) => ({
          ...a,
          id: String(a.id),
          approver_user_id: a.approver_user_id ? String(a.approver_user_id) : null,
          approver_role_id: a.approver_role_id ? String(a.approver_role_id) : null,
        })),
        vendorTypes: lookupsRes.rows
          .filter((l: any) => l.list_code === 'vendor_type')
          .map((l: any) => ({ ...l, id: String(l.id) })),
        billCategories: lookupsRes.rows
          .filter((l: any) => l.list_code === 'bill_category')
          .map((l: any) => ({ ...l, id: String(l.id) })),
        cashOutCategories: lookupsRes.rows
          .filter((l: any) => l.list_code === 'cash_out_category')
          .map((l: any) => ({ ...l, id: String(l.id) })),
        bankNames: lookupsRes.rows
          .filter((l: any) => l.list_code === 'bank_name')
          .map((l: any) => ({ ...l, id: String(l.id) })),
        documentTemplates: templatesRes.rows.map((t: any) => ({ ...t, id: String(t.id) })),
        ledgerAccounts: ledgerRes.rows.map((l: any) => ({ ...l, id: String(l.id) })),
        departments: deptRes.rows.map((d: any) => ({ ...d, id: String(d.id) })),
        employees: empRes.rows.map((e: any) => ({ ...e, id: String(e.id), user_id: e.user_id ? String(e.user_id) : null })),
        staffUsers: staffUsersRes.rows.map((u: any) => ({ ...u, id: String(u.id) })),
        roles: rolesRes.rows.map((r: any) => ({ ...r, id: String(r.id) })),
        items: itemsRes.rows.map((i: any) => ({ ...i, id: String(i.id) })),
      };
    });
  }

  // Ledger Accounts & Journal Entries
  async listLedgerAccounts() {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureDefaultLedgerAccountsInTx(query);
      const res = await query(
        `SELECT la.*,
                COALESCE((SELECT SUM(jl.debit) FROM journal_line jl WHERE jl.account_id = la.id), 0)::numeric(14,2)::text AS total_debit,
                COALESCE((SELECT SUM(jl.credit) FROM journal_line jl WHERE jl.account_id = la.id), 0)::numeric(14,2)::text AS total_credit
         FROM ledger_account la
         ORDER BY la.code ASC, la.id ASC`
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          total_debit: this.paiseToRupees(this.toPaise(r.total_debit)),
          total_credit: this.paiseToRupees(this.toPaise(r.total_credit)),
        })),
        total: res.rows.length,
      };
    });
  }

  async createLedgerAccount(dto: CreateLedgerAccountDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO ledger_account (code, name, kind, parent_id)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [dto.code.trim(), dto.name.trim(), dto.kind, dto.parent_id ? Number(dto.parent_id) : null]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async listJournalEntries(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const sourceType = filters.source_type && filters.source_type !== 'all' ? String(filters.source_type) : null;
      const res = await query(
        `SELECT * FROM journal_entry
         WHERE ($1::text IS NULL OR source_type = $1)
         ORDER BY entry_date DESC, id DESC LIMIT 100`,
        [sourceType]
      );
      const ids = res.rows.map((r: any) => Number(r.id));
      const linesByEntry = new Map<number, any[]>();
      if (ids.length > 0) {
        const lRes = await query(
          `SELECT jl.*, la.code AS account_code, la.name AS account_name, la.kind AS account_kind
           FROM journal_line jl
           JOIN ledger_account la ON la.id = jl.account_id
           WHERE jl.entry_id = ANY($1::bigint[])
           ORDER BY jl.id ASC`,
          [ids]
        );
        for (const l of lRes.rows) {
          const eid = Number(l.entry_id);
          const arr = linesByEntry.get(eid) || [];
          arr.push({
            ...l,
            id: String(l.id),
            entry_id: String(eid),
            account_id: String(l.account_id),
            debit: this.paiseToRupees(this.toPaise(l.debit)),
            credit: this.paiseToRupees(this.toPaise(l.credit)),
          });
          linesByEntry.set(eid, arr);
        }
      }

      return {
        data: res.rows.map((r: any) => {
          const entryLines = linesByEntry.get(Number(r.id)) || [];
          const debitPaise = entryLines.reduce((acc, l) => acc + this.toPaise(l.debit), 0n);
          const creditPaise = entryLines.reduce((acc, l) => acc + this.toPaise(l.credit), 0n);
          return {
            ...r,
            id: String(r.id),
            source_id: r.source_id ? String(r.source_id) : null,
            entry_date_ist: this.formatIstDate(r.entry_date),
            total_debit: this.paiseToRupees(debitPaise),
            total_credit: this.paiseToRupees(creditPaise),
            is_balanced: debitPaise === creditPaise && debitPaise > 0n,
            lines: entryLines,
          };
        }),
        total: res.rows.length,
      };
    });
  }

  // Bank Accounts (Add, Edit, Delete, Bulk Delete, Sync with Fees Bank Accounts)
  async listBankAccounts() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT ba.*, lv.label AS bank_name
         FROM bank_account ba
         LEFT JOIN lookup_value lv ON lv.id = ba.bank_name_id
         ORDER BY ba.id DESC`
      );
      return { data: res.rows.map((r: any) => ({ ...r, id: String(r.id) })), total: res.rows.length };
    });
  }

  async createBankAccount(dto: CreateAccountingBankAccountDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const defaults = await this.ensureDefaultLedgerAccountsInTx(query);
      const ledgerId = dto.ledger_account_id ? Number(dto.ledger_account_id) : defaults.cashBankAccountId;
      const ins = await query(
        `INSERT INTO bank_account (bank_name_id, account_name, account_no, ifsc, branch, purpose, ledger_account_id, is_active)
         VALUES ($1, $2, $3, $4, $5, ARRAY['accounting']::text[], $6, $7)
         RETURNING *`,
        [
          dto.bank_name_id ? Number(dto.bank_name_id) : null,
          dto.account_name.trim(),
          dto.account_no.trim(),
          dto.ifsc.trim().toUpperCase(),
          dto.branch?.trim() || null,
          ledgerId,
          dto.is_active !== false,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async updateBankAccount(idRaw: string, dto: UpdateAccountingBankAccountDto) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM bank_account WHERE id = $1`, [id]);
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Bank Account Not Found', code: 'BANK_ACCOUNT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const cur = curRes.rows[0];
      const upd = await query(
        `UPDATE bank_account
         SET bank_name_id = $1,
             account_name = COALESCE($2, account_name),
             account_no = COALESCE($3, account_no),
             ifsc = COALESCE($4, ifsc),
             branch = COALESCE($5, branch),
             ledger_account_id = $6,
             is_active = COALESCE($7, is_active)
         WHERE id = $8 RETURNING *`,
        [
          dto.bank_name_id !== undefined ? (dto.bank_name_id ? Number(dto.bank_name_id) : null) : cur.bank_name_id,
          dto.account_name?.trim() || null,
          dto.account_no?.trim() || null,
          dto.ifsc?.trim().toUpperCase() || null,
          dto.branch !== undefined ? dto.branch : null,
          dto.ledger_account_id !== undefined ? (dto.ledger_account_id ? Number(dto.ledger_account_id) : null) : cur.ledger_account_id,
          dto.is_active !== undefined ? dto.is_active : null,
          id,
        ]
      );
      return { ...upd.rows[0], id: String(id) };
    });
  }

  async deleteBankAccount(idRaw: string) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(`UPDATE bank_account SET is_active = false WHERE id = $1 RETURNING id`, [id]);
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Bank Account Not Found', code: 'BANK_ACCOUNT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deactivated: true, id: String(id) };
    });
  }

  async bulkDeleteBankAccounts(idsRaw: Array<string | number>) {
    const ids = idsRaw.map(Number).filter((n) => Number.isFinite(n) && n > 0);
    return this.tenantDb.execute(async ({ query }) => {
      if (ids.length === 0) return { deactivated: 0 };
      const upd = await query(
        `UPDATE bank_account SET is_active = false WHERE id = ANY($1::bigint[]) RETURNING id`,
        [ids]
      );
      return { deactivated: upd.rows.length };
    });
  }

  /**
   * Feature: "Update with Fees Bank Account Details"
   */
  async syncBankAccountsFromFees() {
    return this.tenantDb.execute(async ({ query }) => {
      const defaults = await this.ensureDefaultLedgerAccountsInTx(query);
      const upd = await query(
        `UPDATE bank_account
         SET purpose = CASE
               WHEN purpose IS NULL THEN ARRAY['fees', 'accounting']::text[]
               WHEN NOT ('accounting' = ANY(purpose)) THEN array_append(purpose, 'accounting')
               ELSE purpose
             END,
             ledger_account_id = COALESCE(ledger_account_id, $1)
         WHERE is_active = true
         RETURNING id, account_name`,
        [defaults.cashBankAccountId]
      );
      return { synced_count: upd.rows.length, accounts: upd.rows.map((r: any) => ({ ...r, id: String(r.id) })) };
    });
  }

  // PO Series & Accounting Receipt Series
  async upsertNumberSeries(dto: UpsertAccountingSeriesDto) {
    return this.tenantDb.execute(async ({ query }) => {
      if (dto.id) {
        const upd = await query(
          `UPDATE number_series
           SET name = $1,
               prefix = COALESCE($2, prefix),
               suffix = COALESCE($3, suffix),
               pad_to = COALESCE($4, pad_to),
               is_active = COALESCE($5, is_active)
           WHERE id = $6 RETURNING *`,
          [
            dto.name.trim(),
            dto.prefix ?? null,
            dto.suffix ?? null,
            dto.pad_to ?? null,
            dto.is_active !== undefined ? dto.is_active : null,
            Number(dto.id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Series Not Found', code: 'SERIES_NOT_FOUND' }, HttpStatus.NOT_FOUND);
        }
        return { ...upd.rows[0], id: String(upd.rows[0].id) };
      }

      const ins = await query(
        `INSERT INTO number_series (purpose, name, prefix, suffix, next_number, pad_to, academic_year_id, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (institution_id, purpose, name)
         DO UPDATE SET prefix = EXCLUDED.prefix, suffix = EXCLUDED.suffix, is_active = EXCLUDED.is_active
         RETURNING *`,
        [
          dto.purpose,
          dto.name.trim(),
          dto.prefix ?? '',
          dto.suffix ?? '',
          dto.next_number ?? 1,
          dto.pad_to ?? 4,
          dto.academic_year_id ? Number(dto.academic_year_id) : null,
          dto.is_active !== false,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async deleteNumberSeries(idRaw: string) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(`UPDATE number_series SET is_active = false WHERE id = $1 RETURNING id`, [id]);
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Series Not Found', code: 'SERIES_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deactivated: true, id: String(id) };
    });
  }

  async exportReceiptSeries(user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT * FROM number_series WHERE purpose = 'accounting_receipt' ORDER BY id ASC`
      );
      const lines = ['id,name,prefix,suffix,next_number,pad_to,is_active'];
      for (const s of res.rows) {
        lines.push([s.id, this.escapeCsv(s.name), this.escapeCsv(s.prefix), this.escapeCsv(s.suffix), s.next_number, s.pad_to, s.is_active].join(','));
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(query, 'accounting_receipt_series', 'csv', {}, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, total: res.rows.length };
    });
  }

  // Purchase Order Multi-Level Approvers (approver_assignment)
  async upsertPoApprover(dto: UpsertPoApproverDto) {
    if (!dto.approver_user_id && !dto.approver_role_id) {
      throw new HttpException(
        { title: 'Approver Principal Required', code: 'APPROVER_PRINCIPAL_REQUIRED', message: 'Provide approver_user_id or approver_role_id' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const scopeJson = JSON.stringify(dto.department_id ? { department_id: Number(dto.department_id) } : {});
      if (dto.id) {
        const upd = await query(
          `UPDATE approver_assignment
           SET level = $1,
               approver_user_id = $2,
               approver_role_id = $3,
               scope = $4::jsonb,
               is_active = COALESCE($5, is_active)
           WHERE id = $6 AND module_code = 'accounting' RETURNING *`,
          [
            Number(dto.level || 1),
            dto.approver_user_id ? Number(dto.approver_user_id) : null,
            dto.approver_role_id ? Number(dto.approver_role_id) : null,
            scopeJson,
            dto.is_active !== undefined ? dto.is_active : null,
            Number(dto.id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Approver Not Found', code: 'APPROVER_NOT_FOUND' }, HttpStatus.NOT_FOUND);
        }
        return { ...upd.rows[0], id: String(upd.rows[0].id) };
      }

      const ins = await query(
        `INSERT INTO approver_assignment (
           module_code, subject_type, level, scope, approver_user_id, approver_role_id, is_active
         )
         VALUES ('accounting', 'purchase_order', $1, $2::jsonb, $3, $4, $5)
         RETURNING *`,
        [
          Number(dto.level || 1),
          scopeJson,
          dto.approver_user_id ? Number(dto.approver_user_id) : null,
          dto.approver_role_id ? Number(dto.approver_role_id) : null,
          dto.is_active !== false,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async deletePoApprover(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(
        `DELETE FROM approver_assignment WHERE id = $1 AND module_code = 'accounting' RETURNING id`,
        [Number(idRaw)]
      );
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Approver Not Found', code: 'APPROVER_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  // Vendor Types, Bill Categories & Cash-Out Categories (lookup_value)
  async upsertLookupValue(dto: UpsertAccountingLookupDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const code =
        dto.code?.trim() ||
        dto.label
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_');

      if (dto.id) {
        const upd = await query(
          `UPDATE lookup_value
           SET label = $1, code = $2, is_active = COALESCE($3, is_active)
           WHERE id = $4 AND list_code = $5 RETURNING *`,
          [dto.label.trim(), code, dto.is_active !== undefined ? dto.is_active : null, Number(dto.id), dto.list_code]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Category Not Found', code: 'LOOKUP_NOT_FOUND' }, HttpStatus.NOT_FOUND);
        }
        return { ...upd.rows[0], id: String(upd.rows[0].id) };
      }

      const ins = await query(
        `INSERT INTO lookup_value (list_code, code, label, is_active)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (institution_id, list_code, label, parent_id)
         DO UPDATE SET is_active = EXCLUDED.is_active, code = EXCLUDED.code
         RETURNING *`,
        [dto.list_code, code, dto.label.trim(), dto.is_active !== false]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async deleteLookupValue(idRaw: string) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE vendor SET vendor_type_id = NULL WHERE vendor_type_id = $1`, [id]);
      await query(`UPDATE expense_bill SET bill_category_id = NULL WHERE bill_category_id = $1`, [id]);
      await query(`UPDATE cashbook_entry SET category_id = NULL WHERE category_id = $1`, [id]);
      const del = await query(
        `DELETE FROM lookup_value WHERE id = $1 AND list_code IN ('vendor_type', 'bill_category', 'cash_out_category', 'bank_name') RETURNING id`,
        [id]
      );
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Category Not Found', code: 'LOOKUP_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id: String(id) };
    });
  }

  async exportCashOutCategories(user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT * FROM lookup_value WHERE list_code = 'cash_out_category' ORDER BY sort_order ASC, label ASC`
      );
      const lines = ['id,code,label,is_active'];
      for (const c of res.rows) {
        lines.push([c.id, this.escapeCsv(c.code || ''), this.escapeCsv(c.label), c.is_active].join(','));
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(query, 'cash_out_categories', 'csv', {}, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, total: res.rows.length };
    });
  }

  // PO & Receipt Document Templates
  async upsertDocumentTemplate(dto: UpsertAccountingTemplateDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (dto.is_default) {
        await query(
          `UPDATE document_template SET is_default = false WHERE module_code = 'accounting' AND kind = $1`,
          [dto.kind]
        );
      }

      if (dto.id) {
        const curRes = await query(`SELECT * FROM document_template WHERE id = $1 AND module_code = 'accounting'`, [
          Number(dto.id),
        ]);
        if (curRes.rows.length === 0) {
          throw new HttpException({ title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
        }
        const cur = curRes.rows[0];
        const nextLayout = {
          ...(cur.layout || {}),
          header_html: dto.header_html !== undefined ? dto.header_html : cur.layout?.header_html || '',
          footer_html: dto.footer_html !== undefined ? dto.footer_html : cur.layout?.footer_html || '',
        };
        const upd = await query(
          `UPDATE document_template
           SET name = $1,
               orientation = COALESCE($2, orientation),
               body_html = COALESCE($3, body_html),
               layout = $4::jsonb,
               is_default = COALESCE($5, is_default)
           WHERE id = $6 RETURNING *`,
          [
            dto.name.trim(),
            dto.orientation || null,
            dto.body_html || null,
            JSON.stringify(nextLayout),
            dto.is_default !== undefined ? dto.is_default : null,
            Number(dto.id),
          ]
        );
        return { ...upd.rows[0], id: String(upd.rows[0].id) };
      }

      const ins = await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters, created_by
         )
         VALUES ('accounting', $1, $2, 'A4', $3, $4, $5::jsonb, $6, $7::text[], $8)
         RETURNING *`,
        [
          dto.kind,
          dto.name.trim(),
          dto.orientation || 'portrait',
          dto.body_html || '<div><h3>{{po_no}}</h3>{{lines_table_html}}{{installment_payment_terms_html}}</div>',
          JSON.stringify({
            header_html: dto.header_html || '<header><h2>{{institute_name}}</h2></header>',
            footer_html: dto.footer_html || '<footer><span>Printed: {{printed_timestamp}}</span></footer>',
          }),
          dto.is_default !== false,
          [
            'institute_name',
            'po_no',
            'vendor_name',
            'lines_table_html',
            'grand_total',
            'installment_payment_terms_html',
            'approval_chain_html',
            'printed_timestamp',
          ],
          user?.userId ? Number(user.userId) : null,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }
}
