import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  CreateFeeHeadGroupDto,
  UpdateFeeHeadGroupDto,
  CreateFeeHeadDto,
  UpdateFeeHeadDto,
  UpsertFeesLookupValueDto,
  CreateBankAccountDto,
  UpdateBankAccountDto,
  CreateFeesNumberSeriesDto,
  UpdateFeesNumberSeriesDto,
  UpdateFeesGeneralConfigDto,
  UpdateGatewayConfigsDto,
  UpdateFeeEmailRecipientsDto,
  UpsertFeesScreenGrantDto,
  UpsertFeesDocumentTemplateDto,
} from './dto/fees.dto.js';

@Injectable()
export class FeesCoreService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // 1. PURE BIGINT DECIMAL MONEY ENGINE (NUMERIC(12,2) INR — ZERO FLOATS)
  // =========================================================================

  assertValidMoneyPaise(val: string | number | null | undefined, field = 'amount', allowNegative = false): bigint {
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
          message: `'${field}' must be an exact INR decimal with at most 2 decimal places (NUMERIC(12,2)).`,
        },
        HttpStatus.UNPROCESSABLE_ENTITY
      );
    }
    const paise = this.toPaise(clean);
    if (!allowNegative && paise < 0n) {
      throw new HttpException(
        { title: 'Negative Amount Not Allowed', code: 'NEGATIVE_AMOUNT_INVALID', message: `'${field}' cannot be negative` },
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
   * Computes exact percentage of paise using integer milli-percent (NUMERIC(6,3), e.g. "33.333" => 33333n / 100000n)
   */
  percentOfPaise(basePaise: bigint, pctRaw: string | number): bigint {
    const clean = String(pctRaw ?? '0').trim();
    const [w = '0', f = ''] = clean.split('.');
    const milliPct = BigInt(w.replace(/\D/g, '') || '0') * 1000n + BigInt((f.replace(/\D/g, '') + '000').slice(0, 3) || '0');
    return (basePaise * milliPct + 50000n) / 100000n;
  }

  roundPaiseToNearestRupee(paise: bigint): bigint {
    if (paise >= 0n) return ((paise + 50n) / 100n) * 100n;
    return -(((-paise + 50n) / 100n) * 100n);
  }

  /**
   * V2 Feature: Removal of Paisa from Total Amount in Words in Fee Receipt
   */
  rupeesInWordsWithoutPaisa(paise: bigint): string {
    const absPaise = paise < 0n ? -paise : paise;
    const rupees = Number(absPaise / 100n);
    if (rupees === 0) return 'Rupees Zero Only';

    const ones = [
      '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
      'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
      'Seventeen', 'Eighteen', 'Nineteen',
    ];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    const belowThousand = (n: number): string => {
      const parts: string[] = [];
      if (n >= 100) {
        parts.push(`${ones[Math.floor(n / 100)]} Hundred`);
        n %= 100;
      }
      if (n >= 20) {
        parts.push(tens[Math.floor(n / 10)]);
        if (n % 10 > 0) parts.push(ones[n % 10]);
      } else if (n > 0) {
        parts.push(ones[n]);
      }
      return parts.join(' ');
    };

    let rem = rupees;
    const segments: string[] = [];
    const crore = Math.floor(rem / 10000000);
    rem %= 10000000;
    const lakh = Math.floor(rem / 100000);
    rem %= 100000;
    const thousand = Math.floor(rem / 1000);
    rem %= 1000;

    if (crore > 0) segments.push(`${belowThousand(crore)} Crore`);
    if (lakh > 0) segments.push(`${belowThousand(lakh)} Lakh`);
    if (thousand > 0) segments.push(`${belowThousand(thousand)} Thousand`);
    if (rem > 0) segments.push(belowThousand(rem));

    return `Rupees ${segments.join(' ')} Only`;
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

  isAdminUser(user?: any): boolean {
    if (!user) return false;
    if (user.isPlatformOperator) return true;
    const roles: string[] = Array.isArray(user.roles) ? user.roles : [];
    if (roles.includes('College admin') || roles.includes('superadmin')) return true;
    const perms: string[] = Array.isArray(user.permissions) ? user.permissions : [];
    return perms.includes('*') || perms.includes('fees.settings.configure');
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

    const streamContent = `BT /F1 10 Tf 36 760 Td (${plainText || 'Campus ERP Fee Document'}) Tj ET`;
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
    format: 'csv' | 'pdf' | 'xlsx',
    filters: Record<string, any>,
    buffer: Buffer,
    userId?: string | number | null
  ): Promise<{ jobId: string; fileId: string }> {
    const uid = userId ? Number(userId) : null;
    const ext = format === 'pdf' ? 'pdf' : format === 'xlsx' ? 'xlsx' : 'csv';
    const mime =
      format === 'pdf'
        ? 'application/pdf'
        : format === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv';
    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [`fees/exports/${reportCode}_${Date.now()}.${ext}`, `${reportCode}.${ext}`, mime, buffer.byteLength, uid]
    );
    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('fees', $1, $2, $3::jsonb, 'done', $4, $5) RETURNING id`,
      [reportCode, format, JSON.stringify(filters || {}), fileRes.rows[0].id, uid]
    );
    return { jobId: String(jobRes.rows[0].id), fileId: String(fileRes.rows[0].id) };
  }

  // =========================================================================
  // 2. GENERAL CONFIGURATION & FACILITY RECEIPT SERIES ROW-LOCK ALLOCATOR
  // =========================================================================

  async getGeneralConfigInTx(query: (sql: string, params?: any[]) => Promise<any>) {
    const res = await query(
      `SELECT value, updated_at FROM module_setting
       WHERE module_code = 'fees' AND key = 'general_config'
       LIMIT 1`
    );
    const defaults = {
      display_fees_in_student_account: true,
      enable_payment_gateway_in_student_account: true,
      display_general_receipt_in_student_account: true,
      enable_neft_dd_in_student_account: true,
      enable_student_modify_fee_amount: false,
      restrict_faculty_modify_receipt_no: true,
      restrict_faculty_modify_payment_date: true,
      display_excess_fee_in_student_account: true,
      display_cancelled_receipts_default: false,
      allowed_student_facilities: ['academic', 'transport', 'hostel', 'other'],
      allow_non_installment_student_payment: true,
      enforce_sequential_installments: true,
      razorpay_webhook_secret_ref: 'razorpay_webhook_secret_2026',
    };
    return {
      ...defaults,
      ...(res.rows[0]?.value || {}),
      updated_at_ist: this.formatIstDateTime(res.rows[0]?.updated_at),
    };
  }

  async getFacilitySeriesMapInTx(query: (sql: string, params?: any[]) => Promise<any>): Promise<Record<string, number>> {
    const res = await query(
      `SELECT value FROM module_setting WHERE module_code = 'fees' AND key = 'facility_series_map' LIMIT 1`
    );
    const raw = res.rows[0]?.value || {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (v && Number.isFinite(Number(v))) out[k] = Number(v);
    }
    return out;
  }

  /**
   * Business Rule 3: Receipt numbers come from the receipt series for the facility; cancelled receipts keep their number.
   */
  async allocateSeriesNumberInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    opts: {
      purpose: 'fee_receipt' | 'general_receipt' | 'challan';
      facility?: string;
      explicitSeriesId?: number | null;
    }
  ): Promise<{ seriesId: number; formattedNo: string }> {
    const fac = (opts.facility || 'academic').toLowerCase();
    let targetSeriesId = opts.explicitSeriesId ? Number(opts.explicitSeriesId) : null;

    if (!targetSeriesId) {
      const map = await this.getFacilitySeriesMapInTx(query);
      const mapKey = opts.purpose === 'general_receipt' ? 'general' : opts.purpose === 'challan' ? 'challan' : fac;
      if (map[mapKey]) {
        targetSeriesId = map[mapKey];
      }
    }

    let seriesRow: any = null;
    if (targetSeriesId) {
      const sRes = await query(
        `SELECT * FROM number_series WHERE id = $1 AND is_active = true FOR UPDATE`,
        [targetSeriesId]
      );
      seriesRow = sRes.rows[0] || null;
    }

    if (!seriesRow) {
      // Match active series for purpose (preferring facility name match)
      const sRes = await query(
        `SELECT * FROM number_series
         WHERE purpose = $1 AND is_active = true
         ORDER BY (LOWER(name) LIKE $2) DESC, id ASC
         LIMIT 1
         FOR UPDATE`,
        [opts.purpose, `%${fac}%`]
      );
      seriesRow = sRes.rows[0] || null;
    }

    if (!seriesRow) {
      const instId = this.tenantDb.institutionId;
      const prefixTag =
        opts.purpose === 'challan'
          ? `CHL-${instId}-`
          : opts.purpose === 'general_receipt'
          ? `GEN-${instId}-`
          : `${fac.slice(0, 3).toUpperCase()}-${instId}-`;
      const seriesName =
        opts.purpose === 'challan'
          ? 'Default Challan Series'
          : opts.purpose === 'general_receipt'
          ? 'Default General Receipt Series'
          : `Default ${fac.toUpperCase()} Fee Receipt Series`;

      const ins = await query(
        `INSERT INTO number_series (purpose, name, prefix, suffix, next_number, pad_to, is_active)
         VALUES ($1, $2, $3, '', 1, 4, true)
         ON CONFLICT (institution_id, purpose, name) DO UPDATE SET is_active = true
         RETURNING *`,
        [opts.purpose, seriesName, prefixTag]
      );
      seriesRow = ins.rows[0];
      // Lock newly ensured row
      const lockRes = await query(`SELECT * FROM number_series WHERE id = $1 FOR UPDATE`, [seriesRow.id]);
      seriesRow = lockRes.rows[0];
    }

    const nextNum = BigInt(seriesRow.next_number || 1);
    const padTo = Number(seriesRow.pad_to || 4);
    const numStr = nextNum.toString().padStart(padTo, '0');
    const formattedNo = `${seriesRow.prefix || ''}${numStr}${seriesRow.suffix || ''}`;

    await query(`UPDATE number_series SET next_number = next_number + 1 WHERE id = $1`, [seriesRow.id]);
    return { seriesId: Number(seriesRow.id), formattedNo };
  }

  // =========================================================================
  // 3. BUSINESS RULE 5: FINE RULE COMPUTATION AT COLLECTION TIME -> student_fine
  // =========================================================================

  private daysBetweenDates(dueDateStr: string, asOfStr: string): number {
    const d1 = new Date(`${dueDateStr.slice(0, 10)}T00:00:00Z`);
    const d2 = new Date(`${asOfStr.slice(0, 10)}T00:00:00Z`);
    const diffMs = d2.getTime() - d1.getTime();
    return diffMs > 0 ? Math.floor(diffMs / 86400000) : 0;
  }

  async computeDueFinesInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    opts: {
      studentId: number;
      invoiceId?: number | null;
      installmentId?: number | null;
      facility?: string;
      collectionDate?: string;
      persist: boolean;
    }
  ): Promise<{ totalFinePaise: bigint; createdFines: any[] }> {
    const asOf = (opts.collectionDate || new Date().toISOString().slice(0, 10)).slice(0, 10);

    // Find overdue unpaid installments for this student (scoped to installmentId / invoiceId / facility)
    const instRes = await query(
      `SELECT si.*
       FROM student_installment si
       WHERE si.student_id = $1
         AND si.status IN ('due', 'partly_paid')
         AND si.due_date < $2::date
         AND ($3::bigint IS NULL OR si.id = $3)
         AND ($4::bigint IS NULL OR si.invoice_id = $4)
         AND ($5::text IS NULL OR si.facility = $5)
       ORDER BY si.due_date ASC, si.seq ASC`,
      [
        opts.studentId,
        asOf,
        opts.installmentId || null,
        opts.invoiceId || null,
        opts.facility || null,
      ]
    );

    const rulesRes = await query(
      `SELECT fr.*, fh.name AS fine_head_name
       FROM fine_rule fr
       JOIN fee_head fh ON fh.id = fr.fine_head_id
       WHERE fr.is_active = true
       ORDER BY fr.id ASC`
    );

    if (rulesRes.rows.length === 0) {
      return { totalFinePaise: 0n, createdFines: [] };
    }

    // Check existing student_fine records to avoid double-assessing or charging waived fines
    const existingFinesRes = await query(
      `SELECT fine_head_id, from_date::text AS from_date_str, waived, amount
       FROM student_fine WHERE student_id = $1`,
      [opts.studentId]
    );

    let totalFinePaise = 0n;
    const createdFines: any[] = [];

    const dueItems =
      instRes.rows.length > 0
        ? instRes.rows.map((r: any) => ({
            due_date: this.toIsoDate(r.due_date),
            template_id: r.template_id ? Number(r.template_id) : null,
            invoice_id: r.invoice_id ? Number(r.invoice_id) : opts.invoiceId || null,
            label: `Instalment #${r.seq}`,
          }))
        : [];

    // Also check overdue invoice due_on if no student_installment rows exist
    if (dueItems.length === 0 && opts.invoiceId) {
      const invDueRes = await query(
        `SELECT id, due_on FROM fee_invoice WHERE id = $1 AND status IN ('open', 'partially_paid') AND due_on IS NOT NULL AND due_on < $2::date`,
        [opts.invoiceId, asOf]
      );
      if (invDueRes.rows.length > 0) {
        dueItems.push({
          due_date: this.toIsoDate(invDueRes.rows[0].due_on),
          template_id: null,
          invoice_id: Number(invDueRes.rows[0].id),
          label: `Invoice #${invDueRes.rows[0].id}`,
        });
      }
    }

    for (const item of dueItems) {
      const matchingRules = rulesRes.rows.filter(
        (r: any) => !r.template_id || (item.template_id && Number(r.template_id) === item.template_id)
      );

      for (const rule of matchingRules) {
        const already = existingFinesRes.rows.find(
          (ef: any) =>
            Number(ef.fine_head_id) === Number(rule.fine_head_id) &&
            ef.from_date_str &&
            ef.from_date_str.slice(0, 10) === item.due_date
        );
        if (already) {
          continue; // Already assessed or waived
        }

        const cfg = rule.config || {};
        const graceDays = Number(cfg.grace_days || 0);
        const rawDaysLate = this.daysBetweenDates(item.due_date, asOf);
        const effectiveDaysLate = rawDaysLate - graceDays;

        let finePaise = 0n;
        if (rule.kind === 'flat') {
          if (effectiveDaysLate > 0) {
            finePaise = this.toPaise(cfg.amount || '0');
          }
        } else if (rule.kind === 'per_day') {
          if (effectiveDaysLate > 0) {
            const perDay = this.toPaise(cfg.per_day_amount || cfg.amount || '0');
            finePaise = perDay * BigInt(effectiveDaysLate);
            if (cfg.max_amount) {
              const cap = this.toPaise(cfg.max_amount);
              if (cap > 0n && finePaise > cap) finePaise = cap;
            }
          }
        } else if (rule.kind === 'slab') {
          if (effectiveDaysLate > 0 && Array.isArray(cfg.slabs)) {
            for (const sl of cfg.slabs) {
              const minD = Number(sl.from_day ?? 1);
              const maxD = Number(sl.to_day ?? 99999);
              if (effectiveDaysLate >= minD && effectiveDaysLate <= maxD) {
                finePaise = this.toPaise(sl.amount || '0');
                break;
              }
            }
          }
        } else if (rule.kind === 'date_range') {
          const fromD = cfg.from_date ? String(cfg.from_date).slice(0, 10) : item.due_date;
          const toD = cfg.to_date ? String(cfg.to_date).slice(0, 10) : '9999-12-31';
          if (asOf >= fromD && asOf <= toD) {
            finePaise = this.toPaise(cfg.amount || '0');
          }
        }

        if (finePaise <= 0n) continue;

        totalFinePaise += finePaise;
        let invoiceLineId: number | null = null;

        if (opts.persist) {
          const fineStr = this.paiseToRupees(finePaise);
          if (item.invoice_id) {
            const lineIns = await query(
              `INSERT INTO fee_invoice_line (invoice_id, fee_head_id, amount, concession)
               VALUES ($1, $2, $3, 0)
               RETURNING id`,
              [item.invoice_id, rule.fine_head_id, fineStr]
            );
            invoiceLineId = Number(lineIns.rows[0].id);

            await query(
              `UPDATE fee_invoice
               SET total = total + $1::numeric(12,2),
                   balance = balance + $1::numeric(12,2)
               WHERE id = $2`,
              [fineStr, item.invoice_id]
            );
          }

          const sfIns = await query(
            `INSERT INTO student_fine (
               student_id, fine_head_id, amount, from_date, to_date, reason, invoice_line_id, waived
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, false)
             RETURNING *`,
            [
              opts.studentId,
              rule.fine_head_id,
              fineStr,
              item.due_date,
              asOf,
              `Late fee (${rule.kind}) for ${item.label} (${rawDaysLate} days overdue)`,
              invoiceLineId,
            ]
          );
          createdFines.push({
            ...sfIns.rows[0],
            id: String(sfIns.rows[0].id),
            fine_head_name: rule.fine_head_name,
          });
        } else {
          createdFines.push({
            fine_head_id: String(rule.fine_head_id),
            fine_head_name: rule.fine_head_name,
            amount: this.paiseToRupees(finePaise),
            from_date: item.due_date,
            to_date: asOf,
            kind: rule.kind,
          });
        }
      }
    }

    return { totalFinePaise, createdFines };
  }

  // =========================================================================
  // 4. DASHBOARD & MASTER OPTIONS (Admin Web Dashboard V1 + V2)
  // =========================================================================

  async getDashboard(academicYearId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const ayId = academicYearId && academicYearId !== 'all' ? Number(academicYearId) : null;

      const invRes = await query(
        `SELECT
           COUNT(*)::int AS total_invoices,
           COALESCE(SUM(total), 0)::numeric(14,2)::text AS total_invoiced,
           COALESCE(SUM(balance), 0)::numeric(14,2)::text AS pending_balance
         FROM fee_invoice
         WHERE status <> 'cancelled'
           AND ($1::bigint IS NULL OR academic_year_id = $1)`,
        [ayId]
      );

      const payRes = await query(
        `SELECT
           COUNT(*) FILTER (WHERE is_cancelled = false AND amount > 0)::int AS active_receipt_count,
           COUNT(*) FILTER (WHERE is_cancelled = true)::int AS cancelled_receipt_count,
           COALESCE(SUM(amount) FILTER (WHERE is_cancelled = false AND amount > 0), 0)::numeric(14,2)::text AS gross_collected,
           COALESCE(SUM(ABS(amount)) FILTER (WHERE is_cancelled = false AND amount < 0), 0)::numeric(14,2)::text AS total_refunded
         FROM payment`
      );

      const walletRes = await query(
        `SELECT COALESCE(SUM(amount), 0)::numeric(14,2)::text AS net_excess_wallet FROM student_wallet_entry`
      );

      const concRes = await query(
        `SELECT COALESCE(SUM(amount), 0)::numeric(14,2)::text AS total_concessions
         FROM concession
         WHERE ($1::bigint IS NULL OR academic_year_id = $1)`,
        [ayId]
      );

      const schRes = await query(
        `SELECT
           COUNT(*)::int AS award_count,
           COALESCE(SUM(sanctioned_amount), 0)::numeric(14,2)::text AS total_sanctioned,
           COALESCE(SUM(received_amount), 0)::numeric(14,2)::text AS total_received
         FROM scholarship_award
         WHERE status IN ('sanctioned', 'received')
           AND ($1::bigint IS NULL OR academic_year_id = $1)`,
        [ayId]
      );

      const opsCounts = await query(
        `SELECT
           (SELECT COUNT(*)::int FROM student_installment WHERE status IN ('due', 'partly_paid')) AS due_installments,
           (SELECT COUNT(*)::int FROM challan WHERE status = 'generated') AS pending_challans,
           (SELECT COUNT(*)::int FROM payment_request WHERE status = 'submitted') AS pending_payment_requests,
           (SELECT COUNT(*)::int FROM fee_category_change WHERE applied_at IS NULL) AS pending_category_changes,
           (SELECT COALESCE(SUM(amount), 0)::numeric(14,2)::text FROM general_receipt WHERE is_active = true) AS general_receipt_total,
           (SELECT COALESCE(SUM(amount), 0)::numeric(14,2)::text FROM gateway_order WHERE status = 'paid') AS online_gateway_total`
      );

      const facRes = await query(
        `SELECT fh.facility,
                COALESCE(SUM(fil.amount - fil.concession), 0)::numeric(14,2)::text AS net_assigned
         FROM fee_invoice_line fil
         JOIN fee_invoice fi ON fi.id = fil.invoice_id AND fi.status <> 'cancelled'
         JOIN fee_head fh ON fh.id = fil.fee_head_id
         WHERE ($1::bigint IS NULL OR fi.academic_year_id = $1)
         GROUP BY fh.facility
         ORDER BY fh.facility ASC`,
        [ayId]
      );

      const modeRes = await query(
        `SELECT mode,
                COUNT(*)::int AS receipt_count,
                COALESCE(SUM(amount), 0)::numeric(14,2)::text AS total_collected
         FROM payment
         WHERE is_cancelled = false AND amount > 0
         GROUP BY mode
         ORDER BY SUM(amount) DESC`
      );

      const inv = invRes.rows[0];
      const pay = payRes.rows[0];
      const ops = opsCounts.rows[0];
      const grossPaise = this.toPaise(pay.gross_collected);
      const refundPaise = this.toPaise(pay.total_refunded);
      const netCollectedPaise = grossPaise - refundPaise;

      return {
        kpis: {
          total_invoices: inv.total_invoices,
          total_invoiced: this.paiseToRupees(this.toPaise(inv.total_invoiced)),
          pending_balance: this.paiseToRupees(this.toPaise(inv.pending_balance)),
          gross_collected: this.paiseToRupees(grossPaise),
          total_refunded: this.paiseToRupees(refundPaise),
          net_collected: this.paiseToRupees(netCollectedPaise),
          active_receipt_count: pay.active_receipt_count,
          cancelled_receipt_count: pay.cancelled_receipt_count,
          net_excess_wallet: this.paiseToRupees(this.toPaise(walletRes.rows[0].net_excess_wallet)),
          total_concessions: this.paiseToRupees(this.toPaise(concRes.rows[0].total_concessions)),
          scholarship_awards: schRes.rows[0].award_count,
          scholarship_sanctioned: this.paiseToRupees(this.toPaise(schRes.rows[0].total_sanctioned)),
          scholarship_received: this.paiseToRupees(this.toPaise(schRes.rows[0].total_received)),
          due_installments: ops.due_installments,
          pending_challans: ops.pending_challans,
          pending_payment_requests: ops.pending_payment_requests,
          pending_category_changes: ops.pending_category_changes,
          general_receipt_total: this.paiseToRupees(this.toPaise(ops.general_receipt_total)),
          online_gateway_total: this.paiseToRupees(this.toPaise(ops.online_gateway_total)),
        },
        facilityBreakdown: facRes.rows.map((f: any) => ({
          facility: f.facility,
          net_assigned: this.paiseToRupees(this.toPaise(f.net_assigned)),
        })),
        modeBreakdown: modeRes.rows.map((m: any) => ({
          mode: m.mode,
          receipt_count: m.receipt_count,
          total_collected: this.paiseToRupees(this.toPaise(m.total_collected)),
        })),
      };
    });
  }

  // =========================================================================
  // 5. SETTINGS V1 & V2: HEADS, HEAD GROUPS, SERIES, BANKS, GATEWAYS, TEMPLATES
  // =========================================================================

  async ensureDefaultTemplatesInTx(query: (sql: string, params?: any[]) => Promise<any>) {
    const existing = await query(`SELECT kind, layout FROM document_template WHERE module_code = 'fees'`);
    const hasFeeReceipt = existing.rows.some((r: any) => r.kind === 'fee_receipt');
    const hasChallan = existing.rows.some((r: any) => r.kind === 'challan');
    const hasGenStudent = existing.rows.some(
      (r: any) => r.kind === 'general_receipt' && r.layout?.sub_kind === 'student'
    );
    const hasGenEmp = existing.rows.some(
      (r: any) => r.kind === 'general_receipt' && r.layout?.sub_kind === 'employee'
    );
    const hasGenExt = existing.rows.some(
      (r: any) => r.kind === 'general_receipt' && r.layout?.sub_kind === 'external'
    );
    const hasStatement = existing.rows.some((r: any) => r.kind === 'other' && r.layout?.sub_kind === 'fee_statement');

    const insertTmpl = async (
      kind: string,
      name: string,
      subKind: string,
      bodyHtml: string,
      params: string[],
      orientation = 'portrait'
    ) => {
      await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
         )
         VALUES ($1, $2, $3, 'A4', $4, $5, $6::jsonb, true, $7::text[])`,
        [
          'fees',
          kind,
          name,
          orientation,
          bodyHtml,
          JSON.stringify({
            sub_kind: subKind,
            custom_css: '.fee-doc { font-family: Public Sans, sans-serif; font-size: 12px; }',
            header_html:
              '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Accounts & Fee Counter</p></header>',
            footer_html:
              '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;display:flex;justify-content:space-between;"><span>Generated By: {{generated_by_id}} {{signature_html}}</span><span>Printed: {{printed_timestamp}}</span></footer>',
          }),
          params,
        ]
      );
    };

    if (!hasFeeReceipt) {
      await insertTmpl(
        'fee_receipt',
        'Standard V2 Academic & Facility Fee Receipt',
        'student',
        '<div class="fee-doc"><h3>Fee Receipt ({{copy_label}}) — {{receipt_no}}</h3><p>Receipt Date & Time: {{receipt_datetime}} | Student: <strong>{{student_name}}</strong> ({{admission_no}}) | DOB: {{dob}}</p><p>Payment Mode: {{payment_mode}} | Instrument: {{instrument_no}} ({{instrument_date}}) | Bank: {{bank_name}} ({{bank_account_name}})</p>{{head_distribution_html}}<p>Previous Closing Payable: ₹{{previous_closing}} | Scholarship Balance: ₹{{scholarship_balance}} | Instalment: {{installment_summary}}</p><p><strong>Total Paid: ₹{{amount_paid}} ({{amount_in_words}})</strong></p></div>',
        [
          'institute_name',
          'institute_code',
          'copy_label',
          'receipt_no',
          'receipt_datetime',
          'student_name',
          'admission_no',
          'dob',
          'payment_mode',
          'instrument_no',
          'instrument_date',
          'bank_name',
          'bank_account_name',
          'head_distribution_html',
          'previous_closing',
          'scholarship_balance',
          'installment_summary',
          'amount_paid',
          'amount_in_words',
          'generated_by_id',
          'signature_html',
          'printed_timestamp',
        ]
      );
    }
    if (!hasChallan) {
      await insertTmpl(
        'challan',
        'Custom Bank Fee Challan Slip',
        'challan',
        '<div class="fee-doc"><h3>Bank Fee Challan — {{challan_no}}</h3><p>Student: {{student_name}} ({{admission_no}}) | Bank Account: {{bank_account_name}} ({{ifsc}})</p>{{content_html}}<p><strong>Payable Amount: ₹{{amount}}</strong></p></div>',
        ['institute_name', 'institute_code', 'challan_no', 'student_name', 'admission_no', 'bank_account_name', 'ifsc', 'amount', 'content_html']
      );
    }
    if (!hasGenStudent) {
      await insertTmpl(
        'general_receipt',
        'Custom General Receipt (Student)',
        'student',
        '<div class="fee-doc"><h3>General Fee Receipt (Student) — {{receipt_no}}</h3><p>Date: {{received_on}} | Timestamp: {{printed_timestamp}} | Student: {{payer_name}} ({{student_type}}) {{photo_html}}</p><p>Purpose: {{purpose_name}} | Amount: ₹{{amount}} ({{amount_in_words}})</p></div>',
        ['institute_name', 'receipt_no', 'received_on', 'printed_timestamp', 'payer_name', 'student_type', 'photo_html', 'purpose_name', 'amount', 'amount_in_words']
      );
    }
    if (!hasGenEmp) {
      await insertTmpl(
        'general_receipt',
        'Custom General Receipt (Employee)',
        'employee',
        '<div class="fee-doc"><h3>General Fee Receipt (Employee) — {{receipt_no}}</h3><p>Date: {{received_on}} | Employee: {{payer_name}}</p><p>Purpose: {{purpose_name}} | Amount: ₹{{amount}}</p></div>',
        ['institute_name', 'receipt_no', 'received_on', 'payer_name', 'purpose_name', 'amount']
      );
    }
    if (!hasGenExt) {
      await insertTmpl(
        'general_receipt',
        'Custom General Receipt (External)',
        'external',
        '<div class="fee-doc"><h3>General Fee Receipt (External) — {{receipt_no}}</h3><p>Date: {{received_on}} | Payer: {{payer_name}}</p><p>Purpose: {{purpose_name}} | Amount: ₹{{amount}}</p></div>',
        ['institute_name', 'receipt_no', 'received_on', 'payer_name', 'purpose_name', 'amount']
      );
    }
    if (!hasStatement) {
      await insertTmpl(
        'other',
        'Default Student Customizable Fee Statement & Report Template',
        'fee_statement',
        '<div class="fee-doc"><h2>{{report_title}}</h2><p>Student / Filter: {{subtitle}} | Generated: {{printed_timestamp}}</p>{{head_distribution_html}}{{payment_history_html}}{{content_html}}</div>',
        [
          'institute_name',
          'institute_code',
          'report_title',
          'subtitle',
          'head_distribution_html',
          'payment_history_html',
          'content_html',
          'printed_timestamp',
        ],
        'landscape'
      );
    }
  }

  async getSettingsBundle() {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureDefaultTemplatesInTx(query);
      const generalConfig = await this.getGeneralConfigInTx(query);
      const facilitySeriesMap = await this.getFacilitySeriesMapInTx(query);

      const groupsRes = await query(
        `SELECT g.*,
                (SELECT COUNT(*)::int FROM fee_head fh WHERE fh.parent_head_id = g.id OR fh.head_group_id = g.id) AS linked_heads_count
         FROM fee_head_group g
         ORDER BY g.kind ASC, g.name ASC`
      );

      const headsRes = await query(
        `SELECT fh.*,
                ph.name AS parent_head_name,
                hg.name AS head_group_name,
                ba.account_name AS bank_account_name
         FROM fee_head fh
         LEFT JOIN fee_head_group ph ON ph.id = fh.parent_head_id
         LEFT JOIN fee_head_group hg ON hg.id = fh.head_group_id
         LEFT JOIN bank_account ba ON ba.id = fh.bank_account_id
         ORDER BY fh.sort_order ASC, fh.id ASC`
      );

      const lookupsRes = await query(
        `SELECT * FROM lookup_value
         WHERE list_code IN ('bank_name', 'payment_mode', 'receipt_purpose', 'payment_category', 'student_type')
         ORDER BY list_code ASC, sort_order ASC, label ASC`
      );

      const banksRes = await query(
        `SELECT ba.*, lv.label AS bank_name
         FROM bank_account ba
         LEFT JOIN lookup_value lv ON lv.id = ba.bank_name_id
         ORDER BY ba.id DESC`
      );

      const seriesRes = await query(
        `SELECT * FROM number_series
         WHERE purpose IN ('fee_receipt', 'general_receipt', 'challan', 'other')
         ORDER BY purpose ASC, id ASC`
      );

      const accountsRes = await query(
        `SELECT id, kind, provider, public_config, secret_ref, is_active, (institution_id IS NULL) AS is_platform_default
         FROM integration_account
         WHERE kind = 'payment'
         ORDER BY (institution_id IS NULL) ASC, id ASC`
      );

      const gwConfigRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'fees' AND key = 'gateway_configs' LIMIT 1`
      );
      const emailRecRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'fees' AND key = 'email_recipients' LIMIT 1`
      );
      const grantsRes = await query(
        `SELECT ag.*, u.username,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS user_name,
                r.name AS role_name
         FROM access_grant ag
         LEFT JOIN app_user u ON u.id = ag.user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN role r ON r.id = ag.role_id
         WHERE ag.module_code = 'fees'
         ORDER BY ag.id DESC`
      );
      const templatesRes = await query(
        `SELECT * FROM document_template WHERE module_code = 'fees' ORDER BY id ASC`
      );
      const ayRes = await query(`SELECT id, label, is_current FROM academic_year ORDER BY starts_on DESC, id DESC`);
      const progRes = await query(`SELECT id, code, name, department_id FROM program WHERE is_active = true ORDER BY code ASC`);
      const deptRes = await query(`SELECT id, code, name FROM department ORDER BY code ASC`);
      const secRes = await query(
        `SELECT sec.id, sec.name, pr.code AS program_code, t.name AS term_name
         FROM section sec
         JOIN batch b ON b.id = sec.batch_id
         JOIN program pr ON pr.id = b.program_id
         JOIN term t ON t.id = sec.term_id
         ORDER BY pr.code ASC, sec.name ASC`
      );
      const staffRes = await query(
        `SELECT u.id, u.username, TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
         FROM app_user u JOIN person p ON p.id = u.person_id
         WHERE u.status = 'active' ORDER BY p.first_name ASC LIMIT 150`
      );
      const rolesRes = await query(`SELECT id, code, name FROM role ORDER BY name ASC`);

      const defaultGatewayConfigs = {
        default_gateway: 'razorpay',
        payu_activation_url: 'https://onboarding.payu.in/merchant/campus-erp-activation',
        gateways: {
          razorpay: { enabled: true, is_default: true, label: 'Razorpay Checkout & Webhooks' },
          payu: { enabled: false, is_default: false, label: 'PayU Payment Gateway' },
          eazypay_icici: { enabled: false, is_default: false, label: 'Eazypay (ICICI Bank)' },
          orange: { enabled: false, is_default: false, label: 'Orange Payment Gateway' },
        },
      };

      const defaultEmailRecipients = {
        send_to_students: true,
        send_to_employees: false,
        subject_parameters: ['receipt_no', 'student_name', 'academic_year'],
        content_parameters: ['receipt_no', 'amount_paid', 'payment_mode', 'receipt_datetime'],
      };

      return {
        generalConfig,
        facilitySeriesMap,
        headGroups: groupsRes.rows.map((g: any) => ({ ...g, id: String(g.id) })),
        feeHeads: headsRes.rows.map((h: any) => ({
          ...h,
          id: String(h.id),
          parent_head_id: h.parent_head_id ? String(h.parent_head_id) : null,
          head_group_id: h.head_group_id ? String(h.head_group_id) : null,
          bank_account_id: h.bank_account_id ? String(h.bank_account_id) : null,
        })),
        bankNames: lookupsRes.rows
          .filter((l: any) => l.list_code === 'bank_name')
          .map((l: any) => ({ ...l, id: String(l.id) })),
        paymentModes: lookupsRes.rows
          .filter((l: any) => l.list_code === 'payment_mode')
          .map((l: any) => ({ ...l, id: String(l.id) })),
        receiptPurposes: lookupsRes.rows
          .filter((l: any) => l.list_code === 'receipt_purpose')
          .map((l: any) => ({ ...l, id: String(l.id) })),
        paymentCategories: lookupsRes.rows
          .filter((l: any) => l.list_code === 'payment_category')
          .map((l: any) => ({ ...l, id: String(l.id) })),
        studentTypes: lookupsRes.rows
          .filter((l: any) => l.list_code === 'student_type')
          .map((l: any) => ({ ...l, id: String(l.id) })),
        bankAccounts: banksRes.rows.map((b: any) => ({
          ...b,
          id: String(b.id),
          bank_name_id: b.bank_name_id ? String(b.bank_name_id) : null,
        })),
        numberSeries: seriesRes.rows.map((s: any) => ({ ...s, id: String(s.id) })),
        paymentIntegrationAccounts: accountsRes.rows.map((a: any) => ({ ...a, id: String(a.id) })),
        gatewayConfigs: { ...defaultGatewayConfigs, ...(gwConfigRes.rows[0]?.value || {}) },
        emailRecipients: { ...defaultEmailRecipients, ...(emailRecRes.rows[0]?.value || {}) },
        screenGrants: grantsRes.rows.map((g: any) => ({ ...g, id: String(g.id) })),
        documentTemplates: templatesRes.rows.map((t: any) => ({ ...t, id: String(t.id) })),
        academicYears: ayRes.rows.map((a: any) => ({ ...a, id: String(a.id) })),
        programs: progRes.rows.map((p: any) => ({ ...p, id: String(p.id) })),
        departments: deptRes.rows.map((d: any) => ({ ...d, id: String(d.id) })),
        sections: secRes.rows.map((s: any) => ({ ...s, id: String(s.id) })),
        staffUsers: staffRes.rows.map((u: any) => ({ ...u, id: String(u.id) })),
        roles: rolesRes.rows.map((r: any) => ({ ...r, id: String(r.id) })),
      };
    });
  }

  // Head Groups & Parent Heads (fee_head_group)
  async listHeadGroups(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const kind = filters.kind && filters.kind !== 'all' ? String(filters.kind) : null;
      const active =
        filters.is_active === 'true' ? true : filters.is_active === 'false' ? false : null;
      const res = await query(
        `SELECT g.*,
                (SELECT COUNT(*)::int FROM fee_head fh WHERE fh.parent_head_id = g.id OR fh.head_group_id = g.id) AS linked_heads_count
         FROM fee_head_group g
         WHERE ($1::text IS NULL OR g.kind = $1)
           AND ($2::boolean IS NULL OR g.is_active = $2)
         ORDER BY g.kind ASC, g.name ASC`,
        [kind, active]
      );
      return { data: res.rows.map((r: any) => ({ ...r, id: String(r.id) })), total: res.rows.length };
    });
  }

  async createHeadGroup(dto: CreateFeeHeadGroupDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO fee_head_group (kind, name, is_active)
         VALUES ($1, $2, $3)
         ON CONFLICT (institution_id, kind, name) DO UPDATE SET is_active = EXCLUDED.is_active
         RETURNING *`,
        [dto.kind, dto.name.trim(), dto.is_active !== false]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async updateHeadGroup(idRaw: string, dto: UpdateFeeHeadGroupDto) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Not Found', code: 'HEAD_GROUP_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE fee_head_group
         SET name = COALESCE($1, name),
             is_active = COALESCE($2, is_active)
         WHERE id = $3 RETURNING *`,
        [dto.name?.trim() || null, dto.is_active !== undefined ? dto.is_active : null, id]
      );
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'HEAD_GROUP_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteHeadGroup(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Not Found', code: 'HEAD_GROUP_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE fee_head SET parent_head_id = NULL WHERE parent_head_id = $1`, [id]);
      await query(`UPDATE fee_head SET head_group_id = NULL WHERE head_group_id = $1`, [id]);
      const del = await query(`DELETE FROM fee_head_group WHERE id = $1 RETURNING id`, [id]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'HEAD_GROUP_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id: String(id) };
    });
  }

  // Fee Heads / Fine Heads / Concession Heads / Scholarship Heads (fee_head)
  async listFeeHeads(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const headType = filters.head_type && filters.head_type !== 'all' ? String(filters.head_type) : null;
      const facility = filters.facility && filters.facility !== 'all' ? String(filters.facility) : null;
      const active =
        filters.is_active === 'true' ? true : filters.is_active === 'false' ? false : null;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;

      const res = await query(
        `SELECT fh.*,
                ph.name AS parent_head_name,
                hg.name AS head_group_name,
                ba.account_name AS bank_account_name
         FROM fee_head fh
         LEFT JOIN fee_head_group ph ON ph.id = fh.parent_head_id
         LEFT JOIN fee_head_group hg ON hg.id = fh.head_group_id
         LEFT JOIN bank_account ba ON ba.id = fh.bank_account_id
         WHERE ($1::text IS NULL OR fh.head_type = $1)
           AND ($2::text IS NULL OR fh.facility = $2)
           AND ($3::boolean IS NULL OR fh.is_active = $3)
           AND ($4::text IS NULL OR fh.name ILIKE $4 OR COALESCE(fh.custom_tag, '') ILIKE $4)
         ORDER BY fh.sort_order ASC, fh.id ASC`,
        [headType, facility, active, search]
      );
      return { data: res.rows.map((r: any) => ({ ...r, id: String(r.id) })), total: res.rows.length };
    });
  }

  async getFeeHead(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Fee Head Not Found', code: 'FEE_HEAD_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT * FROM fee_head WHERE id = $1`, [id]);
      if (res.rows.length === 0) {
        throw new HttpException({ title: 'Fee Head Not Found', code: 'FEE_HEAD_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async createFeeHead(dto: CreateFeeHeadDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO fee_head (
           name, head_type, facility, is_refundable, is_optional,
           parent_head_id, head_group_id, bank_account_id, ledger_account_id,
           sort_order, custom_tag, is_active
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING *`,
        [
          dto.name.trim(),
          dto.head_type || 'fee',
          dto.facility || 'academic',
          Boolean(dto.is_refundable),
          Boolean(dto.is_optional),
          dto.parent_head_id ? Number(dto.parent_head_id) : null,
          dto.head_group_id ? Number(dto.head_group_id) : null,
          dto.bank_account_id ? Number(dto.bank_account_id) : null,
          dto.ledger_account_id ? Number(dto.ledger_account_id) : null,
          dto.sort_order ?? 10,
          dto.custom_tag?.trim() || null,
          dto.is_active !== false,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async updateFeeHead(idRaw: string, dto: UpdateFeeHeadDto) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Fee Head Not Found', code: 'FEE_HEAD_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM fee_head WHERE id = $1`, [id]);
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Fee Head Not Found', code: 'FEE_HEAD_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const cur = curRes.rows[0];
      const upd = await query(
        `UPDATE fee_head
         SET name = COALESCE($1, name),
             head_type = COALESCE($2, head_type),
             facility = COALESCE($3, facility),
             is_refundable = COALESCE($4, is_refundable),
             is_optional = COALESCE($5, is_optional),
             parent_head_id = $6,
             head_group_id = $7,
             bank_account_id = $8,
             sort_order = COALESCE($9, sort_order),
             custom_tag = $10,
             is_active = COALESCE($11, is_active)
         WHERE id = $12 RETURNING *`,
        [
          dto.name?.trim() || null,
          dto.head_type || null,
          dto.facility || null,
          dto.is_refundable !== undefined ? dto.is_refundable : null,
          dto.is_optional !== undefined ? dto.is_optional : null,
          dto.parent_head_id !== undefined ? (dto.parent_head_id ? Number(dto.parent_head_id) : null) : cur.parent_head_id,
          dto.head_group_id !== undefined ? (dto.head_group_id ? Number(dto.head_group_id) : null) : cur.head_group_id,
          dto.bank_account_id !== undefined ? (dto.bank_account_id ? Number(dto.bank_account_id) : null) : cur.bank_account_id,
          dto.sort_order ?? null,
          dto.custom_tag !== undefined ? dto.custom_tag : cur.custom_tag,
          dto.is_active !== undefined ? dto.is_active : null,
          id,
        ]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteFeeHead(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Fee Head Not Found', code: 'FEE_HEAD_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const used = await query(`SELECT 1 FROM fee_invoice_line WHERE fee_head_id = $1 LIMIT 1`, [id]);
      if (used.rows.length > 0) {
        await query(`UPDATE fee_head SET is_active = false WHERE id = $1`, [id]);
        return { deactivated: true, id: String(id) };
      }
      const del = await query(`DELETE FROM fee_head WHERE id = $1 RETURNING id`, [id]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Fee Head Not Found', code: 'FEE_HEAD_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id: String(id) };
    });
  }

  // Bank Accounts, Lookups & Number Series
  async upsertLookupValue(dto: UpsertFeesLookupValueDto) {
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
           SET label = $1, code = $2, is_active = COALESCE($3, is_active), meta = COALESCE($4::jsonb, meta)
           WHERE id = $5 AND list_code = $6 RETURNING *`,
          [
            dto.label.trim(),
            code,
            dto.is_active !== undefined ? dto.is_active : null,
            dto.meta ? JSON.stringify(dto.meta) : null,
            Number(dto.id),
            dto.list_code,
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Lookup Not Found', code: 'LOOKUP_NOT_FOUND' }, HttpStatus.NOT_FOUND);
        }
        return { ...upd.rows[0], id: String(upd.rows[0].id) };
      }

      const existing = await query(
        `SELECT id FROM lookup_value WHERE list_code = $1 AND LOWER(label) = LOWER($2) AND parent_id IS NULL LIMIT 1`,
        [dto.list_code, dto.label.trim()]
      );
      if (existing.rows.length > 0) {
        const upd = await query(
          `UPDATE lookup_value SET is_active = COALESCE($1, is_active) WHERE id = $2 RETURNING *`,
          [dto.is_active !== undefined ? dto.is_active : true, existing.rows[0].id]
        );
        return { ...upd.rows[0], id: String(upd.rows[0].id) };
      }

      const ins = await query(
        `INSERT INTO lookup_value (list_code, code, label, is_active, meta)
         VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING *`,
        [dto.list_code, code, dto.label.trim(), dto.is_active !== false, JSON.stringify(dto.meta || {})]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async listBankAccounts(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const active =
        filters.is_active === 'true' ? true : filters.is_active === 'false' ? false : null;
      const res = await query(
        `SELECT ba.*, lv.label AS bank_name
         FROM bank_account ba
         LEFT JOIN lookup_value lv ON lv.id = ba.bank_name_id
         WHERE ($1::boolean IS NULL OR ba.is_active = $1)
         ORDER BY ba.id DESC`,
        [active]
      );
      return { data: res.rows.map((r: any) => ({ ...r, id: String(r.id) })), total: res.rows.length };
    });
  }

  async createBankAccount(dto: CreateBankAccountDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO bank_account (bank_name_id, account_name, account_no, ifsc, branch, purpose, is_active)
         VALUES ($1, $2, $3, $4, $5, $6::text[], $7)
         RETURNING *`,
        [
          dto.bank_name_id ? Number(dto.bank_name_id) : null,
          dto.account_name.trim(),
          dto.account_no.trim(),
          dto.ifsc.trim().toUpperCase(),
          dto.branch?.trim() || null,
          Array.isArray(dto.purpose) && dto.purpose.length > 0 ? dto.purpose : ['fees'],
          dto.is_active !== false,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async updateBankAccount(idRaw: string, dto: UpdateBankAccountDto) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Bank Account Not Found', code: 'BANK_ACCOUNT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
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
             is_active = COALESCE($6, is_active)
         WHERE id = $7 RETURNING *`,
        [
          dto.bank_name_id !== undefined ? (dto.bank_name_id ? Number(dto.bank_name_id) : null) : cur.bank_name_id,
          dto.account_name?.trim() || null,
          dto.account_no?.trim() || null,
          dto.ifsc?.trim().toUpperCase() || null,
          dto.branch?.trim() || null,
          dto.is_active !== undefined ? dto.is_active : null,
          id,
        ]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteBankAccount(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Bank Account Not Found', code: 'BANK_ACCOUNT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(`UPDATE bank_account SET is_active = false WHERE id = $1 RETURNING id`, [id]);
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Bank Account Not Found', code: 'BANK_ACCOUNT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deactivated: true, id: String(id) };
    });
  }

  async createNumberSeries(dto: CreateFeesNumberSeriesDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO number_series (purpose, name, prefix, suffix, next_number, pad_to, academic_year_id, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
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
      const series = ins.rows[0];

      if (dto.facility_bind) {
        const curMap = await this.getFacilitySeriesMapInTx(query);
        curMap[dto.facility_bind.trim().toLowerCase()] = Number(series.id);
        await query(
          `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
           VALUES ('fees', 'facility_series_map', $1::jsonb, $2, now())
           ON CONFLICT (institution_id, module_code, key)
           DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
          [JSON.stringify(curMap), user?.userId ? Number(user.userId) : null]
        );
      }

      return { ...series, id: String(series.id) };
    });
  }

  async updateNumberSeries(idRaw: string, dto: UpdateFeesNumberSeriesDto, user?: any) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Series Not Found', code: 'SERIES_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE number_series
         SET name = COALESCE($1, name),
             prefix = COALESCE($2, prefix),
             suffix = COALESCE($3, suffix),
             pad_to = COALESCE($4, pad_to),
             is_active = COALESCE($5, is_active)
         WHERE id = $6 RETURNING *`,
        [
          dto.name?.trim() || null,
          dto.prefix !== undefined ? dto.prefix : null,
          dto.suffix !== undefined ? dto.suffix : null,
          dto.pad_to ?? null,
          dto.is_active !== undefined ? dto.is_active : null,
          id,
        ]
      );
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Series Not Found', code: 'SERIES_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      if (dto.facility_bind) {
        const curMap = await this.getFacilitySeriesMapInTx(query);
        curMap[dto.facility_bind.trim().toLowerCase()] = id;
        await query(
          `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
           VALUES ('fees', 'facility_series_map', $1::jsonb, $2, now())
           ON CONFLICT (institution_id, module_code, key)
           DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
          [JSON.stringify(curMap), user?.userId ? Number(user.userId) : null]
        );
      }
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async updateGeneralConfig(dto: UpdateFeesGeneralConfigDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await this.getGeneralConfigInTx(query);
      const merged = {
        ...cur,
        ...Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)),
      };
      delete (merged as any).updated_at_ist;
      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('fees', 'general_config', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(merged), user?.userId ? Number(user.userId) : null]
      );
      return this.getGeneralConfigInTx(query);
    });
  }

  async updateGatewayConfigs(dto: UpdateGatewayConfigsDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'fees' AND key = 'gateway_configs' LIMIT 1`
      );
      const cur = curRes.rows[0]?.value || {};
      const next = {
        ...cur,
        default_gateway: dto.default_gateway || cur.default_gateway || 'razorpay',
        gateways: { ...(cur.gateways || {}), ...(dto.gateways || {}) },
      };
      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('fees', 'gateway_configs', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(next), user?.userId ? Number(user.userId) : null]
      );
      return next;
    });
  }

  async updateEmailRecipients(dto: UpdateFeeEmailRecipientsDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'fees' AND key = 'email_recipients' LIMIT 1`
      );
      const next = {
        ...(curRes.rows[0]?.value || {}),
        ...Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)),
      };
      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('fees', 'email_recipients', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(next), user?.userId ? Number(user.userId) : null]
      );
      return next;
    });
  }

  async upsertScreenGrant(dto: UpsertFeesScreenGrantDto, user?: any) {
    if (!dto.user_id && !dto.role_id) {
      throw new HttpException(
        { title: 'Principal Required', code: 'PRINCIPAL_REQUIRED', message: 'Provide user_id or role_id' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO access_grant (
           module_code, screen, user_id, role_id, scope, can_view, can_add, can_edit, can_delete, granted_by
         )
         VALUES ('fees', $1, $2, $3, '{}'::jsonb, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          dto.screen.trim(),
          dto.user_id ? Number(dto.user_id) : null,
          dto.role_id ? Number(dto.role_id) : null,
          dto.can_view !== false,
          dto.can_add !== false,
          Boolean(dto.can_edit),
          Boolean(dto.can_delete),
          user?.userId ? Number(user.userId) : null,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async deleteScreenGrant(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM access_grant WHERE id = $1 AND module_code = 'fees' RETURNING id`, [
        Number(idRaw),
      ]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Grant Not Found', code: 'GRANT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  async upsertDocumentTemplate(dto: UpsertFeesDocumentTemplateDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (dto.is_default) {
        await query(
          `UPDATE document_template SET is_default = false WHERE module_code = 'fees' AND kind = $1`,
          [dto.kind]
        );
      }

      if (dto.id) {
        const curRes = await query(`SELECT * FROM document_template WHERE id = $1 AND module_code = 'fees'`, [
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
          custom_css: dto.custom_css !== undefined ? dto.custom_css : cur.layout?.custom_css || '',
          sub_kind: dto.sub_kind || cur.layout?.sub_kind || 'student',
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
           module_code, kind, name, page_size, orientation, body_html, layout, is_default, created_by
         )
         VALUES ('fees', $1, $2, 'A4', $3, $4, $5::jsonb, $6, $7)
         RETURNING *`,
        [
          dto.kind,
          dto.name.trim(),
          dto.orientation || 'portrait',
          dto.body_html || '<div class="fee-doc"><h3>{{receipt_no}}</h3>{{content_html}}</div>',
          JSON.stringify({
            header_html: dto.header_html || '<header><h2>{{institute_name}}</h2></header>',
            footer_html: dto.footer_html || '<footer>Printed: {{printed_timestamp}}</footer>',
            custom_css: dto.custom_css || '',
            sub_kind: dto.sub_kind || 'student',
          }),
          Boolean(dto.is_default),
          user?.userId ? Number(user.userId) : null,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }
}
