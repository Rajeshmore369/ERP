import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  RegisterStudentDto,
  UpdateRegisteredStudentDto,
  CancelAdmissionDto,
  ToggleStudentAccessLockDto,
  ImportStudentsCsvDto,
  CreateAdmissionCustomFieldDto,
  ReorderCustomFieldsDto,
  CreateGuardianDto,
  UpdateGuardianDto,
  CreateParentGroupProgramDto,
  UpdateParentGroupProgramDto,
  CreateBatchDto,
  UpdateBatchDto,
  CreateSemesterGroupDto,
  ToggleGroupActiveDto,
  CreateSubgroupDto,
  UpdateSubgroupDto,
  AssignSubgroupStudentsDto,
  BulkGroupStudentsActionDto,
  BulkPrnUpdateDto,
  CreateIntakeCapacityDto,
  UpdateIntakeCapacityDto,
} from './dto/admissions.dto.js';

@Injectable()
export class AdmissionsCoreService {
  constructor(private tenantDb: TenantDbService) {}

  // =========================================================================
  // SHARED HELPERS: IST DATES, EXACT PAISA DECIMAL MATH, CSV, PDF, SERIES, INTAKE
  // =========================================================================

  public formatIstDate(val?: string | Date | null): string | null {
    if (!val) return null;
    const d = typeof val === 'string' ? new Date(val) : val;
    if (Number.isNaN(d.getTime())) return String(val);
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d);
  }

  public formatIstDateTime(val?: string | Date | null): string | null {
    if (!val) return null;
    const d = typeof val === 'string' ? new Date(val) : val;
    if (Number.isNaN(d.getTime())) return String(val);
    const datePart = this.formatIstDate(d);
    const timePart = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
    return `${datePart}, ${timePart} IST`;
  }

  public isAdminUser(user: any): boolean {
    const roles: string[] = user?.roles || [];
    return (
      Boolean(user?.isPlatformOperator) ||
      roles.some((r) => ['College admin', 'superadmin', 'college_admin'].includes(r))
    );
  }

  public hasIntakeOverridePermission(user: any): boolean {
    if (this.isAdminUser(user)) return true;
    const perms: string[] = user?.permissions || [];
    return perms.some(
      (p) =>
        p === '*' ||
        p === 'admissions.*' ||
        p === 'admissions.intake_capacity.*' ||
        p === 'admissions.intake_capacity.override' ||
        p === 'admissions.intake_capacity.approve' ||
        p === 'admissions.settings.approve'
    );
  }

  public toPaise(raw?: string | number | null): bigint {
    if (raw === null || raw === undefined || raw === '') return 0n;
    const cleaned = String(raw).trim();
    const neg = cleaned.startsWith('-');
    const unsigned = neg ? cleaned.slice(1) : cleaned;
    const [wholePart = '0', fracPart = ''] = unsigned.split('.');
    const whole = BigInt(wholePart.replace(/[^\d]/g, '') || '0');
    const paddedFrac = (fracPart.replace(/[^\d]/g, '') + '00').slice(0, 2);
    const paise = whole * 100n + BigInt(paddedFrac || '0');
    return neg ? -paise : paise;
  }

  public paiseToRupees(paise: bigint): string {
    const neg = paise < 0n;
    const abs = neg ? -paise : paise;
    const whole = abs / 100n;
    const frac = String(abs % 100n).padStart(2, '0');
    return `${neg ? '-' : ''}${whole.toString()}.${frac}`;
  }

  public validateDecimalRupees(raw: string | number, fieldName: string): string {
    const trimmed = String(raw ?? '').trim();
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
      throw new HttpException(
        {
          title: 'Invalid Decimal Amount',
          code: 'INVALID_DECIMAL_AMOUNT',
          message: `${fieldName} must be a valid INR decimal with up to 2 decimal places (e.g. "500.00")`,
        },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.paiseToRupees(this.toPaise(trimmed));
  }

  public formatDisplayName(
    firstName?: string | null,
    lastName?: string | null,
    displayFormat: string = 'first_last'
  ): string {
    const f = (firstName || '').trim();
    const l = (lastName || '').trim();
    if (!l) return f;
    if (displayFormat === 'last_first') {
      return `${l}, ${f}`;
    }
    return `${f} ${l}`.trim();
  }

  public escapeCsv(val: any): string {
    if (val === null || val === undefined) return '';
    const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  public parseCsvToObjects(csvContent: string): Array<Record<string, string>> {
    const lines = csvContent
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) return [];

    // Support both standard comma-separated CSV and Excel tab-separated TSV paste/export
    const delimiter = lines[0].includes('\t') && !lines[0].includes(',') ? '\t' : ',';

    const parseLine = (line: string): string[] => {
      const result: string[] = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === delimiter && !inQuotes) {
          result.push(current.trim());
          current = '';
        } else {
          current += ch;
        }
      }
      result.push(current.trim());
      return result;
    };

    const headers = parseLine(lines[0]).map((h) => h.trim());
    const rows: Array<Record<string, string>> = [];
    for (let i = 1; i < lines.length; i++) {
      const vals = parseLine(lines[i]);
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = vals[idx] ?? '';
      });
      rows.push(obj);
    }
    return rows;
  }

  public buildValidPdfBuffer(renderedHtml: string, orientation: string = 'portrait'): Buffer {
    const plainText = (renderedHtml || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800)
      .replace(/[()\\]/g, '');

    const streamContent = `BT /F1 10 Tf 36 760 Td (${plainText || 'Campus ERP Admissions Document'}) Tj ET`;
    const pdfString = [
      '%PDF-1.4',
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${
        orientation === 'landscape' ? '842 595' : '595 842'
      }] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj`,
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

    return Buffer.from(pdfString, 'utf8');
  }

  public async renderTemplateInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    opts: {
      templateId?: string | number | null;
      fallbackKind: string;
      reportCode: string;
      mergeVars: Record<string, string>;
      actorUserId?: string;
    }
  ): Promise<{
    templateId: string | null;
    templateName: string;
    exportJobId: string;
    fileId: string;
    renderedHtml: string;
    pdfBase64: string;
    byteLength: number;
    orientation: string;
  }> {
    const instProfRes = await query(
      `SELECT i.name AS institute_name, ip.short_name, ip.institute_code, ip.phone, ip.website
       FROM institution i
       LEFT JOIN institution_profile ip ON ip.institution_id = i.id
       LIMIT 1`
    );
    const inst = instProfRes.rows[0] || {};

    let tmplRow: any = null;
    if (opts.templateId) {
      const r = await query(`SELECT * FROM document_template WHERE id = $1 LIMIT 1`, [Number(opts.templateId)]);
      tmplRow = r.rows[0] || null;
    }
    if (!tmplRow) {
      const r = await query(
        `SELECT * FROM document_template
         WHERE module_code = 'admissions' AND kind = $1 AND is_active = true
         ORDER BY is_default DESC, id ASC LIMIT 1`,
        [opts.fallbackKind]
      );
      tmplRow = r.rows[0] || null;
    }
    if (!tmplRow) {
      const r = await query(
        `SELECT * FROM document_template
         WHERE kind = 'report_header_footer' AND is_active = true
         ORDER BY is_default DESC, id ASC LIMIT 1`
      );
      tmplRow = r.rows[0] || null;
    }

    const headerHtml =
      tmplRow?.layout?.header_html ||
      '<header><h2>{{institute_name}}</h2><p>{{institute_code}} | Office of Admissions</p></header>';
    const bodyHtml = tmplRow?.body_html || '<div>{{content_html}}</div>';
    const footerHtml =
      tmplRow?.layout?.footer_html || '<footer>Generated by Campus ERP Admissions</footer>';
    const orientation = tmplRow?.orientation || 'portrait';

    const vars: Record<string, string> = {
      institute_name: inst.institute_name || 'Campus ERP Institution',
      institute_code: inst.institute_code || inst.short_name || 'CAMPUS',
      institute_phone: inst.phone || '',
      institute_website: inst.website || '',
      generated_at: this.formatIstDateTime(new Date()) || '',
      issued_date: this.formatIstDate(new Date()) || '',
      paid_date: this.formatIstDate(new Date()) || '',
      ...opts.mergeVars,
    };

    let fullHtml = `<div class="campus-erp-doc">${headerHtml}${bodyHtml}${footerHtml}</div>`;
    for (const [k, v] of Object.entries(vars)) {
      fullHtml = fullHtml.split(`{{${k}}}`).join(v ?? '');
    }

    const pdfBuf = this.buildValidPdfBuffer(fullHtml, orientation);
    const exp = await this.recordExportJobInTx(
      query,
      opts.reportCode,
      'pdf',
      { template_id: tmplRow?.id || null },
      pdfBuf,
      opts.actorUserId
    );

    return {
      templateId: tmplRow?.id ? String(tmplRow.id) : null,
      templateName: tmplRow?.name || 'Default Admissions Template',
      exportJobId: exp.jobId,
      fileId: exp.fileId,
      renderedHtml: fullHtml,
      pdfBase64: pdfBuf.toString('base64'),
      byteLength: pdfBuf.byteLength,
      orientation,
    };
  }

  public async recordExportJobInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    reportCode: string,
    format: 'csv' | 'xlsx' | 'pdf',
    filters: Record<string, any>,
    contentBuffer: Buffer,
    actorUserId?: string
  ): Promise<{ jobId: string; fileId: string }> {
    const mime =
      format === 'csv'
        ? 'text/csv'
        : format === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [
        `exports/admissions/${Date.now()}_${reportCode}.${format}`,
        `${reportCode}.${format}`,
        mime,
        contentBuffer.byteLength,
        actorUserId ? Number(actorUserId) : null,
      ]
    );

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('admissions', $1, $2, $3::jsonb, 'done', $4, $5)
       RETURNING id`,
      [
        reportCode,
        format,
        JSON.stringify(filters || {}),
        fileRes.rows[0].id,
        actorUserId ? Number(actorUserId) : null,
      ]
    );

    return {
      jobId: String(jobRes.rows[0].id),
      fileId: String(fileRes.rows[0].id),
    };
  }

  public async recordImportJobInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    entity: string,
    mode: 'insert' | 'update' | 'upsert',
    totalRows: number,
    okRows: number,
    errors: Array<{ row: number; field: string; value: string; message: string }>,
    actorUserId?: string
  ): Promise<string> {
    const res = await query(
      `INSERT INTO import_job (
         module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at
       )
       VALUES ('admissions', $1, $2, 'done', $3, $4, $5, $6::jsonb, $7, now())
       RETURNING id`,
      [
        entity,
        mode,
        totalRows,
        okRows,
        errors.length,
        JSON.stringify(errors),
        actorUserId ? Number(actorUserId) : null,
      ]
    );
    return String(res.rows[0].id);
  }

  public async writeAuditInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    entity: string,
    entityId: number | string | null,
    action: string,
    diff: Record<string, any> | null,
    actorUserId?: string | number | null
  ): Promise<void> {
    await query(
      `INSERT INTO audit_log (user_id, entity, entity_id, action, diff)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [
        actorUserId ? Number(actorUserId) : null,
        entity,
        entityId && !Number.isNaN(Number(entityId)) ? Number(entityId) : null,
        action,
        diff ? JSON.stringify(diff) : null,
      ]
    );
  }

  public async getAdmissionsSettingsInTx(
    query: (sql: string, params?: any[]) => Promise<any>
  ): Promise<Record<string, any>> {
    const res = await query(
      `SELECT value FROM module_setting WHERE module_code = 'admissions' AND key = 'admission_settings' LIMIT 1`
    );
    const raw = res.rows[0]?.value || {};
    return {
      online_confirmation_message: raw.online_confirmation_message || 'Registration Completed Successfully',
      enable_email_acknowledgment: raw.enable_email_acknowledgment ?? true,
      enable_whatsapp_acknowledgment: raw.enable_whatsapp_acknowledgment ?? true,
      automated_faculty_alert_emails: Array.isArray(raw.automated_faculty_alert_emails)
        ? raw.automated_faculty_alert_emails
        : [],
      require_mobile_otp_default: raw.require_mobile_otp_default ?? true,
      enable_aadhaar_otp_kyc: raw.enable_aadhaar_otp_kyc ?? true,
      resequence_roll_numbers_on_cancel: Boolean(raw.resequence_roll_numbers_on_cancel ?? false),
      attachment_customization_enquiry_only: Boolean(raw.attachment_customization_enquiry_only ?? true),
      student_name_display_format: raw.student_name_display_format || 'first_last',
    };
  }

  // =========================================================================
  // BUSINESS RULE 1: NUMBER SERIES ALLOCATION WITH ROW LOCK & MULTI-PROGRAM SUPPORT
  // =========================================================================

  public async allocateFromNumberSeriesInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    opts: {
      purpose: 'admission' | 'grn' | 'student_erp_id';
      seriesId?: string | number | null;
      programId?: string | number | null;
      academicYearId?: string | number | null;
      fallbackPrefix: string;
    }
  ): Promise<{ seriesId: number | null; formattedNumber: string }> {
    let row: any = null;
    const progNum = opts.programId ? Number(opts.programId) : null;
    const ayNum = opts.academicYearId ? Number(opts.academicYearId) : null;

    if (opts.seriesId) {
      const r = await query(
        `SELECT id, prefix, suffix, next_number, pad_to, program_ids, is_active
         FROM number_series
         WHERE id = $1 AND purpose = $2
         FOR UPDATE`,
        [Number(opts.seriesId), opts.purpose]
      );
      if (r.rows.length === 0 || !r.rows[0].is_active) {
        throw new HttpException(
          {
            title: 'Invalid Number Series',
            code: 'INVALID_NUMBER_SERIES',
            message: `Active ${opts.purpose} number series '${opts.seriesId}' not found`,
          },
          HttpStatus.BAD_REQUEST
        );
      }
      row = r.rows[0];
      if (
        progNum &&
        Array.isArray(row.program_ids) &&
        row.program_ids.length > 0 &&
        !row.program_ids.map((x: any) => Number(x)).includes(progNum)
      ) {
        throw new HttpException(
          {
            title: 'Series Program Mismatch',
            code: 'SERIES_PROGRAM_MISMATCH',
            message: `Selected ${opts.purpose} series does not serve program ID ${progNum}`,
          },
          HttpStatus.BAD_REQUEST
        );
      }
    } else {
      // 1) Look for an active series serving this specific program_id (one series may serve several programmes!)
      if (progNum) {
        const rProg = await query(
          `SELECT id, prefix, suffix, next_number, pad_to, program_ids
           FROM number_series
           WHERE purpose = $1
             AND is_active = true
             AND $2::bigint = ANY(program_ids)
             AND ($3::bigint IS NULL OR academic_year_id IS NULL OR academic_year_id = $3)
           ORDER BY (academic_year_id IS NOT NULL) DESC, id ASC
           LIMIT 1
           FOR UPDATE`,
          [opts.purpose, progNum, ayNum]
        );
        row = rProg.rows[0] || null;
      }

      // 2) Fallback to an active open series (program_ids empty or NULL)
      if (!row) {
        const rOpen = await query(
          `SELECT id, prefix, suffix, next_number, pad_to, program_ids
           FROM number_series
           WHERE purpose = $1
             AND is_active = true
             AND (program_ids IS NULL OR cardinality(program_ids) = 0)
             AND ($2::bigint IS NULL OR academic_year_id IS NULL OR academic_year_id = $2)
           ORDER BY (academic_year_id IS NOT NULL) DESC, id ASC
           LIMIT 1
           FOR UPDATE`,
          [opts.purpose, ayNum]
        );
        row = rOpen.rows[0] || null;
      }
    }

    if (row) {
      const seqNum = Number(row.next_number);
      const padTo = Number(row.pad_to || 0);
      const numPart = padTo > 0 ? String(seqNum).padStart(padTo, '0') : String(seqNum);
      const formatted = `${row.prefix || ''}${numPart}${row.suffix || ''}`;
      await query(`UPDATE number_series SET next_number = next_number + 1 WHERE id = $1`, [row.id]);
      return { seriesId: Number(row.id), formattedNumber: formatted };
    }

    // Auto-bootstrap a default series in number_series so numbering is always atomic
    const created = await query(
      `INSERT INTO number_series (purpose, name, prefix, suffix, next_number, pad_to, is_active)
       VALUES ($1, $2, $3, '', 2, 4, true)
       ON CONFLICT (institution_id, purpose, name)
       DO UPDATE SET next_number = number_series.next_number + 1
       RETURNING id, prefix, suffix, (next_number - 1) AS allocated_no, pad_to`,
      [opts.purpose, `Auto ${opts.purpose.toUpperCase()} Series`, opts.fallbackPrefix]
    );
    const cRow = created.rows[0];
    const formatted = `${cRow.prefix}${String(cRow.allocated_no).padStart(Number(cRow.pad_to || 4), '0')}${cRow.suffix}`;
    return { seriesId: Number(cRow.id), formattedNumber: formatted };
  }

  // =========================================================================
  // BUSINESS RULE 2: YEAR-WISE INTAKE LIMIT VALIDATION WITH OVERRIDE PERMISSION
  // =========================================================================

  public async countAdmittedForIntakeInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    programId: number,
    academicYearId: number,
    categoryId?: number | null
  ): Promise<number> {
    const res = await query(
      `SELECT COUNT(DISTINCT s.id) AS cnt
       FROM student s
       LEFT JOIN student_enrollment se ON se.student_id = s.id AND se.status = 'active'
       LEFT JOIN section sec ON sec.id = se.section_id
       LEFT JOIN batch b ON b.id = sec.batch_id
       LEFT JOIN term t ON t.id = sec.term_id
       WHERE s.status = 'active'
         AND (
           (b.program_id = $1 AND (t.academic_year_id = $2 OR (s.custom_fields->>'academic_year_id')::bigint = $2))
           OR (
             (s.custom_fields->>'program_id')::bigint = $1
             AND (s.custom_fields->>'academic_year_id')::bigint = $2
           )
         )
         AND ($3::bigint IS NULL OR s.caste_category_id = $3)`,
      [programId, academicYearId, categoryId || null]
    );
    return Number(res.rows[0]?.cnt || 0);
  }

  public async validateIntakeCapacityInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    opts: {
      programId?: string | number | null;
      academicYearId?: string | number | null;
      casteCategoryId?: string | number | null;
      user: any;
    }
  ): Promise<{ intakeChecked: boolean; overridden: boolean }> {
    if (!opts.programId || !opts.academicYearId) {
      return { intakeChecked: false, overridden: false };
    }
    const progId = Number(opts.programId);
    const ayId = Number(opts.academicYearId);
    const catId = opts.casteCategoryId ? Number(opts.casteCategoryId) : null;

    let overridden = false;

    // 1. Check category-specific intake row if caste_category_id is provided
    if (catId) {
      const catCapRes = await query(
        `SELECT id, seats, allow_override
         FROM intake_capacity
         WHERE academic_year_id = $1 AND program_id = $2 AND category_id = $3
         FOR UPDATE`,
        [ayId, progId, catId]
      );
      if (catCapRes.rows.length > 0) {
        const cap = catCapRes.rows[0];
        const count = await this.countAdmittedForIntakeInTx(query, progId, ayId, catId);
        if (count >= Number(cap.seats)) {
          if (!cap.allow_override) {
            throw new HttpException(
              {
                title: 'Category Intake Limit Exceeded',
                code: 'INTAKE_LIMIT_EXCEEDED',
                message: `Category seat limit (${cap.seats}) reached for this programme and academic year; override is disabled`,
              },
              HttpStatus.CONFLICT
            );
          }
          if (!this.hasIntakeOverridePermission(opts.user)) {
            throw new HttpException(
              {
                title: 'Intake Override Permission Required',
                code: 'INTAKE_OVERRIDE_FORBIDDEN',
                message: `Category seat limit (${cap.seats}) reached; user lacks 'admissions.intake_capacity.override' permission`,
              },
              HttpStatus.FORBIDDEN
            );
          }
          overridden = true;
        }
      }
    }

    // 2. Check overall programme year-wise intake row (category_id IS NULL)
    const overallCapRes = await query(
      `SELECT id, seats, allow_override
       FROM intake_capacity
       WHERE academic_year_id = $1 AND program_id = $2 AND category_id IS NULL
       FOR UPDATE`,
      [ayId, progId]
    );
    if (overallCapRes.rows.length > 0) {
      const cap = overallCapRes.rows[0];
      const count = await this.countAdmittedForIntakeInTx(query, progId, ayId, null);
      if (count >= Number(cap.seats)) {
        if (!cap.allow_override) {
          throw new HttpException(
            {
              title: 'Year-wise Intake Limit Exceeded',
              code: 'INTAKE_LIMIT_EXCEEDED',
              message: `Year-wise intake seat limit (${cap.seats}) reached for this programme; override is disabled`,
            },
            HttpStatus.CONFLICT
          );
        }
        if (!this.hasIntakeOverridePermission(opts.user)) {
          throw new HttpException(
            {
              title: 'Intake Override Permission Required',
              code: 'INTAKE_OVERRIDE_FORBIDDEN',
              message: `Year-wise intake seat limit (${cap.seats}) reached; user lacks 'admissions.intake_capacity.override' permission`,
            },
            HttpStatus.FORBIDDEN
          );
        }
        overridden = true;
      }
    }

    return { intakeChecked: true, overridden };
  }

  // =========================================================================
  // 1. ADMISSIONS DASHBOARD & FILTER OPTIONS
  // =========================================================================

  async getDashboard() {
    return this.tenantDb.execute(async ({ query }) => {
      const studentStats = await query(
        `SELECT
           COUNT(*) AS total_students,
           COUNT(*) FILTER (WHERE status = 'active') AS active_students,
           COUNT(*) FILTER (WHERE status = 'dropped') AS cancelled_students,
           COUNT(*) FILTER (WHERE is_login_locked = true) AS locked_students,
           COUNT(*) FILTER (WHERE is_lateral_entry = true) AS lateral_students
         FROM student`
      );

      const responseStats = await query(
        `SELECT
           COUNT(*) AS total_responses,
           COUNT(*) FILTER (WHERE f.purpose = 'admission_enquiry') AS enquiry_responses,
           COUNT(*) FILTER (WHERE f.purpose = 'generic' AND f.audience = 'students') AS application_responses,
           COUNT(*) FILTER (WHERE fr.student_id IS NOT NULL) AS converted_students,
           COUNT(*) FILTER (WHERE fr.is_active = true) AS active_responses
         FROM form_response fr
         JOIN form_definition f ON f.id = fr.form_id`
      );

      const intakeStats = await query(
        `SELECT COALESCE(SUM(seats), 0) AS total_intake_seats
         FROM intake_capacity
         WHERE category_id IS NULL`
      );

      const docStats = await query(
        `SELECT
           COUNT(*) AS total_docs,
           COUNT(*) FILTER (WHERE status = 'verified') AS verified_docs,
           COUNT(*) FILTER (WHERE status IN ('uploaded', 'requested')) AS pending_docs
         FROM person_document`
      );

      const profReqStats = await query(
        `SELECT COUNT(*) FILTER (WHERE status = 'pending') AS pending_profile_requests
         FROM profile_change_request`
      );

      const meritStats = await query(
        `SELECT COUNT(*) AS merit_lists,
                (SELECT COUNT(*) FROM merit_list_entry) AS shortlisted_entries
         FROM merit_list`
      );

      const programIntakeRows = await query(
        `SELECT ic.id, ic.seats, ic.allow_override,
                p.id AS program_id, p.code AS program_code, p.name AS program_name,
                ay.id AS academic_year_id, ay.label AS academic_year_label
         FROM intake_capacity ic
         JOIN program p ON p.id = ic.program_id
         JOIN academic_year ay ON ay.id = ic.academic_year_id
         WHERE ic.category_id IS NULL
         ORDER BY ay.starts_on DESC, p.code ASC`
      );

      const programBreakdown = [];
      for (const row of programIntakeRows.rows) {
        const admitted = await this.countAdmittedForIntakeInTx(
          query,
          Number(row.program_id),
          Number(row.academic_year_id),
          null
        );
        const seats = Number(row.seats || 0);
        programBreakdown.push({
          id: String(row.id),
          program_id: String(row.program_id),
          program_code: row.program_code,
          program_name: row.program_name,
          academic_year_label: row.academic_year_label,
          seats,
          admitted,
          remaining: Math.max(0, seats - admitted),
          fill_pct: seats > 0 ? Number(((admitted / seats) * 100).toFixed(1)) : 0,
          allow_override: row.allow_override,
        });
      }

      const categoryBreakdownRes = await query(
        `SELECT COALESCE(lv.label, s.category, 'General / Unspecified') AS category_label,
                COUNT(*) AS count
         FROM student s
         LEFT JOIN lookup_value lv ON lv.id = s.caste_category_id
         WHERE s.status = 'active'
         GROUP BY 1
         ORDER BY count DESC`
      );

      const genderBreakdownRes = await query(
        `SELECT COALESCE(NULLIF(LOWER(p.gender), ''), 'unspecified') AS gender,
                COUNT(*) AS count
         FROM student s
         JOIN person p ON p.id = s.person_id
         WHERE s.status = 'active'
         GROUP BY 1
         ORDER BY count DESC`
      );

      const s = studentStats.rows[0] || {};
      const r = responseStats.rows[0] || {};
      const totalSeats = Number(intakeStats.rows[0]?.total_intake_seats || 0);
      const activeStud = Number(s.active_students || 0);

      return {
        kpis: {
          total_students: Number(s.total_students || 0),
          active_students: activeStud,
          cancelled_students: Number(s.cancelled_students || 0),
          locked_students: Number(s.locked_students || 0),
          lateral_students: Number(s.lateral_students || 0),
          total_intake_seats: totalSeats,
          seat_fill_pct: totalSeats > 0 ? Number(((activeStud / totalSeats) * 100).toFixed(1)) : 0,
          enquiry_responses: Number(r.enquiry_responses || 0),
          application_responses: Number(r.application_responses || 0),
          converted_students: Number(r.converted_students || 0),
          merit_lists: Number(meritStats.rows[0]?.merit_lists || 0),
          shortlisted_entries: Number(meritStats.rows[0]?.shortlisted_entries || 0),
          verified_docs: Number(docStats.rows[0]?.verified_docs || 0),
          pending_docs: Number(docStats.rows[0]?.pending_docs || 0),
          pending_profile_requests: Number(profReqStats.rows[0]?.pending_profile_requests || 0),
        },
        programBreakdown,
        categoryBreakdown: categoryBreakdownRes.rows.map((x: any) => ({
          category: x.category_label,
          count: Number(x.count),
        })),
        genderBreakdown: genderBreakdownRes.rows.map((x: any) => ({
          gender: x.gender,
          count: Number(x.count),
        })),
      };
    });
  }

  async getFilterOptions() {
    return this.tenantDb.execute(async ({ query }) => {
      const [depts, progs, batches, sections, ays, terms, lookups, series, customFields, users, templates] =
        await Promise.all([
          query(`SELECT id, code, name, is_active FROM department ORDER BY name ASC`),
          query(`SELECT id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active FROM program ORDER BY name ASC`),
          query(
            `SELECT b.id, b.program_id, b.start_year, b.end_year, b.is_active, p.code AS program_code, p.name AS program_name
             FROM batch b JOIN program p ON p.id = b.program_id
             ORDER BY b.start_year DESC, p.code ASC`
          ),
          query(
            `SELECT sec.id, sec.batch_id, sec.term_id, sec.name, sec.is_active,
                    b.program_id, b.start_year, b.end_year,
                    p.code AS program_code, p.name AS program_name,
                    t.name AS term_name, t.academic_year_id
             FROM section sec
             JOIN batch b ON b.id = sec.batch_id
             JOIN program p ON p.id = b.program_id
             JOIN term t ON t.id = sec.term_id
             ORDER BY b.start_year DESC, p.code ASC, sec.name ASC`
          ),
          query(`SELECT id, label, starts_on, ends_on, is_current FROM academic_year ORDER BY starts_on DESC`),
          query(`SELECT id, academic_year_id, name, seq FROM term ORDER BY seq ASC`),
          query(
            `SELECT id, list_code, code, label, parent_id, sort_order, is_active
             FROM lookup_value
             WHERE list_code IN (
               'admission_type','admission_batch','admission_status','caste_category',
               'payment_category','religion','student_type','document_type','blood_group','nationality'
             )
             ORDER BY list_code ASC, sort_order ASC, label ASC`
          ),
          query(
            `SELECT id, purpose, name, prefix, suffix, next_number, pad_to, academic_year_id, program_ids, is_active
             FROM number_series
             WHERE purpose IN ('admission', 'grn', 'student_erp_id')
             ORDER BY purpose ASC, id ASC`
          ),
          query(
            `SELECT id, section, key, label, field_type, options, is_required, max_length, sort_order, is_active
             FROM custom_field_def
             WHERE entity = 'student'
             ORDER BY sort_order ASC, id ASC`
          ),
          query(
            `SELECT u.id, u.username, p.first_name || ' ' || COALESCE(p.last_name, '') AS full_name
             FROM app_user u JOIN person p ON p.id = u.person_id
             WHERE u.status = 'active'
             ORDER BY full_name ASC LIMIT 100`
          ),
          query(
            `SELECT id, kind, name, page_size, orientation, is_default, is_active
             FROM document_template
             WHERE module_code IN ('admissions', 'institute_settings')
             ORDER BY module_code ASC, id ASC`
          ),
        ]);

      const settings = await this.getAdmissionsSettingsInTx(query);

      return {
        departments: depts.rows,
        programs: progs.rows,
        batches: batches.rows,
        sections: sections.rows,
        academicYears: ays.rows,
        terms: terms.rows,
        lookups: lookups.rows,
        numberSeries: series.rows,
        customFields: customFields.rows,
        approverUsers: users.rows,
        documentTemplates: templates.rows,
        settings,
      };
    });
  }

  // =========================================================================
  // 2. REGISTERED STUDENTS, CUSTOM FIELDS, IMPORT / EXPORT, GUARDIANS
  // =========================================================================

  async listStudents(params: {
    search?: string;
    program_id?: string;
    department_id?: string;
    section_id?: string;
    academic_year_id?: string;
    admission_year?: string;
    status?: string;
    caste_category_id?: string;
    admission_type_id?: string;
    payment_category_id?: string;
    student_type_id?: string;
    parent_app_downloaded?: string;
    is_login_locked?: string;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    limit?: number;
  }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? Math.min(params.limit, 500) : 25;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      admission_no: 's.admission_no',
      student_name: 'p.first_name',
      admitted_on: 's.admitted_on',
      roll_no: 's.roll_no',
      serial_no: 's.serial_no',
      id: 's.id',
    };
    const sortCol = allowedSort[params.sortBy || 'id'] || 's.id';
    const sortDir = params.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    return this.tenantDb.execute(async ({ query }) => {
      const settings = await this.getAdmissionsSettingsInTx(query);
      const displayFormat = settings.student_name_display_format || 'first_last';

      const whereClauses: string[] = ['1=1'];
      const values: any[] = [];
      const pushVal = (v: any) => {
        values.push(v);
        return `$${values.length}`;
      };

      // Enhanced Multi-Identifier Student Search
      if (params.search && params.search.trim()) {
        const ph = pushVal(`%${params.search.trim()}%`);
        whereClauses.push(`(
          s.admission_no ILIKE ${ph}
          OR COALESCE(s.grn_no, '') ILIKE ${ph}
          OR COALESCE(s.prn, '') ILIKE ${ph}
          OR COALESCE(s.erp_id, '') ILIKE ${ph}
          OR COALESCE(s.abc_id, '') ILIKE ${ph}
          OR COALESCE(s.enrollment_no, '') ILIKE ${ph}
          OR COALESCE(s.roll_no, '') ILIKE ${ph}
          OR p.first_name ILIKE ${ph}
          OR COALESCE(p.last_name, '') ILIKE ${ph}
          OR (p.first_name || ' ' || COALESCE(p.last_name, '')) ILIKE ${ph}
          OR COALESCE(p.email::text, '') ILIKE ${ph}
          OR COALESCE(p.phone, '') ILIKE ${ph}
          OR COALESCE(p.extra->>'regional_name', '') ILIKE ${ph}
        )`);
      }

      if (params.status && params.status !== 'all') {
        whereClauses.push(`s.status = ${pushVal(params.status)}`);
      }
      if (params.program_id && params.program_id !== 'all') {
        const ph = pushVal(Number(params.program_id));
        whereClauses.push(`(prog.id = ${ph} OR (s.custom_fields->>'program_id')::bigint = ${ph})`);
      }
      if (params.department_id && params.department_id !== 'all') {
        whereClauses.push(`prog.department_id = ${pushVal(Number(params.department_id))}`);
      }
      if (params.section_id && params.section_id !== 'all') {
        whereClauses.push(`sec.id = ${pushVal(Number(params.section_id))}`);
      }
      if (params.academic_year_id && params.academic_year_id !== 'all') {
        const ph = pushVal(Number(params.academic_year_id));
        whereClauses.push(`(t.academic_year_id = ${ph} OR (s.custom_fields->>'academic_year_id')::bigint = ${ph})`);
      }
      if (params.admission_year && params.admission_year !== 'all') {
        const ph = pushVal(Number(params.admission_year));
        whereClauses.push(`(EXTRACT(YEAR FROM s.admitted_on) = ${ph} OR b.start_year = ${ph})`);
      }
      if (params.caste_category_id && params.caste_category_id !== 'all') {
        whereClauses.push(`s.caste_category_id = ${pushVal(Number(params.caste_category_id))}`);
      }
      if (params.admission_type_id && params.admission_type_id !== 'all') {
        whereClauses.push(`s.admission_type_id = ${pushVal(Number(params.admission_type_id))}`);
      }
      if (params.payment_category_id && params.payment_category_id !== 'all') {
        whereClauses.push(`s.payment_category_id = ${pushVal(Number(params.payment_category_id))}`);
      }
      if (params.student_type_id && params.student_type_id !== 'all') {
        whereClauses.push(`s.student_type_id = ${pushVal(Number(params.student_type_id))}`);
      }
      if (params.is_login_locked === 'true' || params.is_login_locked === 'false') {
        whereClauses.push(`s.is_login_locked = ${pushVal(params.is_login_locked === 'true')}`);
      }
      if (params.parent_app_downloaded === 'true') {
        whereClauses.push(`EXISTS (
          SELECT 1 FROM guardian g
          JOIN app_user gu ON gu.person_id = g.person_id
          JOIN device_token dt ON dt.user_id = gu.id AND dt.app = 'parent'
          WHERE g.student_id = s.id
        )`);
      } else if (params.parent_app_downloaded === 'false') {
        whereClauses.push(`NOT EXISTS (
          SELECT 1 FROM guardian g
          JOIN app_user gu ON gu.person_id = g.person_id
          JOIN device_token dt ON dt.user_id = gu.id AND dt.app = 'parent'
          WHERE g.student_id = s.id
        )`);
      }

      const fromSql = `
        FROM student s
        JOIN person p ON p.id = s.person_id
        LEFT JOIN LATERAL (
          SELECT se1.section_id, se1.roll_no AS enrolled_roll
          FROM student_enrollment se1
          WHERE se1.student_id = s.id AND se1.status = 'active'
          ORDER BY se1.id DESC LIMIT 1
        ) se ON true
        LEFT JOIN section sec ON sec.id = se.section_id
        LEFT JOIN batch b ON b.id = sec.batch_id
        LEFT JOIN term t ON t.id = sec.term_id
        LEFT JOIN program prog ON prog.id = COALESCE(b.program_id, NULLIF(s.custom_fields->>'program_id', '')::bigint)
        LEFT JOIN department dept ON dept.id = prog.department_id
        LEFT JOIN lookup_value lv_cat ON lv_cat.id = s.caste_category_id
        LEFT JOIN lookup_value lv_adm ON lv_adm.id = s.admission_type_id
        LEFT JOIN lookup_value lv_pay ON lv_pay.id = s.payment_category_id
        LEFT JOIN lookup_value lv_stype ON lv_stype.id = s.student_type_id
        LEFT JOIN lookup_value lv_rel ON lv_rel.id = s.religion_id
      `;

      const whereSql = `WHERE ${whereClauses.join(' AND ')}`;
      const countRes = await query(`SELECT COUNT(*) ${fromSql} ${whereSql}`, values);
      const total = Number(countRes.rows[0]?.count || 0);

      const limitPh = pushVal(limit);
      const offsetPh = pushVal(offset);

      const rowsRes = await query(
        `SELECT
           s.id, s.person_id, s.admission_no, s.enrollment_no, s.category,
           s.is_differently_abled, s.is_lateral_entry, s.domicile_state, s.nationality,
           s.status, s.admitted_on, s.erp_id, s.grn_series_id, s.grn_no, s.prn, s.abc_id,
           s.admission_series_id, s.admission_type_id, s.admission_batch_id, s.student_type_id,
           s.payment_category_id, s.religion_id, s.caste_category_id,
           s.roll_no, s.serial_no, s.is_login_locked, s.custom_fields,
           p.first_name, p.last_name, p.gender, p.date_of_birth, p.email, p.phone, p.address, p.photo_file_id, p.extra,
           sec.id AS section_id, sec.name AS section_name,
           b.id AS batch_id, b.start_year, b.end_year,
           prog.id AS program_id, prog.code AS program_code, prog.name AS program_name,
           dept.id AS department_id, dept.code AS department_code, dept.name AS department_name,
           lv_cat.label AS caste_category_label,
           lv_adm.label AS admission_type_label,
           lv_pay.label AS payment_category_label,
           lv_stype.label AS student_type_label,
           lv_rel.label AS religion_label,
           EXISTS (
             SELECT 1 FROM guardian g
             JOIN app_user gu ON gu.person_id = g.person_id
             JOIN device_token dt ON dt.user_id = gu.id AND dt.app = 'parent'
             WHERE g.student_id = s.id
           ) AS parent_app_downloaded,
           EXISTS (
             SELECT 1 FROM fee_invoice fi WHERE fi.student_id = s.id AND fi.status <> 'cancelled'
           ) AS has_fee_structure,
           (
             SELECT json_build_object(
               'id', g.id,
               'relation', g.relation,
               'occupation', g.occupation,
               'annual_income', g.annual_income,
               'name', gp.first_name || ' ' || COALESCE(gp.last_name, ''),
               'phone', gp.phone,
               'email', gp.email
             )
             FROM guardian g JOIN person gp ON gp.id = g.person_id
             WHERE g.student_id = s.id
             ORDER BY g.id ASC LIMIT 1
           ) AS primary_guardian
         ${fromSql}
         ${whereSql}
         ORDER BY ${sortCol} ${sortDir} NULLS LAST, s.id DESC
         LIMIT ${limitPh} OFFSET ${offsetPh}`,
        values
      );

      const data = rowsRes.rows.map((r: any) => ({
        ...r,
        id: String(r.id),
        person_id: String(r.person_id),
        display_name: this.formatDisplayName(r.first_name, r.last_name, displayFormat),
        regional_name: r.extra?.regional_name || r.custom_fields?.regional_name || null,
        blood_group: r.extra?.blood_group || r.custom_fields?.blood_group || null,
        admitted_on_ist: this.formatIstDate(r.admitted_on),
        dob_ist: this.formatIstDate(r.date_of_birth),
      }));

      return {
        data,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        displayFormat,
      };
    });
  }

  async getStudent(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT s.*, p.first_name, p.last_name, p.gender, p.date_of_birth, p.email, p.phone, p.address, p.photo_file_id, p.extra
         FROM student s
         JOIN person p ON p.id = s.person_id
         WHERE s.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: `Student '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const student = res.rows[0];
      const guardians = await query(
        `SELECT g.id, g.person_id, g.student_id, g.relation, g.occupation, g.annual_income,
                p.first_name, p.last_name, p.email, p.phone
         FROM guardian g
         JOIN person p ON p.id = g.person_id
         WHERE g.student_id = $1
         ORDER BY g.id ASC`,
        [Number(id)]
      );
      const history = await query(
        `SELECT h.*, p.first_name || ' ' || COALESCE(p.last_name, '') AS changed_by_name
         FROM student_status_history h
         LEFT JOIN app_user u ON u.id = h.changed_by
         LEFT JOIN person p ON p.id = u.person_id
         WHERE h.student_id = $1
         ORDER BY h.changed_at DESC, h.id DESC`,
        [Number(id)]
      );
      const documents = await query(
        `SELECT pd.*, lv.label AS document_type_label, sf.file_name, sf.mime_type
         FROM person_document pd
         LEFT JOIN lookup_value lv ON lv.id = pd.document_type_id
         LEFT JOIN stored_file sf ON sf.id = pd.file_id
         WHERE pd.person_id = $1
         ORDER BY pd.created_at DESC`,
        [student.person_id]
      );

      return {
        ...student,
        id: String(student.id),
        person_id: String(student.person_id),
        admitted_on_ist: this.formatIstDate(student.admitted_on),
        guardians: guardians.rows,
        status_history: history.rows.map((h: any) => ({
          ...h,
          changed_at_ist: this.formatIstDateTime(h.changed_at),
        })),
        documents: documents.rows,
      };
    });
  }

  public async createRegisteredStudentInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    dto: RegisterStudentDto,
    user: any
  ): Promise<{
    student: Record<string, any>;
    person: Record<string, any>;
    guardian: Record<string, any> | null;
    intakeOverridden: boolean;
  }> {
    if (!dto.first_name || dto.first_name.trim().length === 0) {
      throw new HttpException(
        { title: 'First Name Required', code: 'FIRST_NAME_REQUIRED', message: 'Student first_name is required' },
        HttpStatus.BAD_REQUEST
      );
    }
    if ((dto.first_name + ' ' + (dto.last_name || '')).trim().length > 250) {
      throw new HttpException(
        {
          title: 'Name Limit Exceeded',
          code: 'NAME_TOO_LONG',
          message: 'Student name cannot exceed 250 characters',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    if (dto.address_line && dto.address_line.length > 400) {
      throw new HttpException(
        {
          title: 'Address Too Long',
          code: 'ADDRESS_TOO_LONG',
          message: 'Address line supports up to 400 characters',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    // Resolve program_id & academic_year_id from section_id if provided
    let programId: number | null = dto.program_id ? Number(dto.program_id) : null;
    let academicYearId: number | null = dto.academic_year_id ? Number(dto.academic_year_id) : null;
    if (dto.section_id && (!programId || !academicYearId)) {
      const secMeta = await query(
        `SELECT b.program_id, t.academic_year_id
         FROM section sec
         JOIN batch b ON b.id = sec.batch_id
         JOIN term t ON t.id = sec.term_id
         WHERE sec.id = $1`,
        [Number(dto.section_id)]
      );
      if (secMeta.rows[0]) {
        programId = programId || Number(secMeta.rows[0].program_id);
        academicYearId = academicYearId || Number(secMeta.rows[0].academic_year_id);
      }
    }
    if (!academicYearId) {
      const curAy = await query(`SELECT id FROM academic_year WHERE is_current = true ORDER BY id DESC LIMIT 1`);
      if (curAy.rows[0]) academicYearId = Number(curAy.rows[0].id);
    }

    // Business Rule 2: Validate Year-Wise Intake Limit & Override Permission
    const intakeCheck = await this.validateIntakeCapacityInTx(query, {
      programId,
      academicYearId,
      casteCategoryId: dto.caste_category_id || null,
      user,
    });

    // Business Rule 1: Allocate Admission Number & GRN from number_series (multi-program capable)
    let admissionSeriesId: number | null = dto.admission_series_id ? Number(dto.admission_series_id) : null;
    let admissionNo = dto.admission_no?.trim() || '';
    if (!admissionNo) {
      const admAlloc = await this.allocateFromNumberSeriesInTx(query, {
        purpose: 'admission',
        seriesId: admissionSeriesId,
        programId,
        academicYearId,
        fallbackPrefix: 'ADM-',
      });
      admissionSeriesId = admAlloc.seriesId;
      admissionNo = admAlloc.formattedNumber;
    }

    let grnSeriesId: number | null = dto.grn_series_id ? Number(dto.grn_series_id) : null;
    let grnNo = dto.grn_no?.trim() || '';
    if (!grnNo) {
      const grnAlloc = await this.allocateFromNumberSeriesInTx(query, {
        purpose: 'grn',
        seriesId: grnSeriesId,
        programId,
        academicYearId,
        fallbackPrefix: 'GRN-',
      });
      grnSeriesId = grnAlloc.seriesId;
      grnNo = grnAlloc.formattedNumber;
    }

    const addressObj = {
      line1: dto.address_line || '',
      district: dto.district || '',
      city: dto.city || '',
      state: dto.state || dto.domicile_state || '',
      pincode: dto.pincode || '',
    };

    const extraObj: Record<string, any> = {};
    if (dto.regional_name) extraObj.regional_name = dto.regional_name;
    if (dto.blood_group) extraObj.blood_group = dto.blood_group;

    // 1. Insert person (special characters in last_name such as D'Souza-Patil fully supported)
    const personRes = await query(
      `INSERT INTO person (first_name, last_name, gender, date_of_birth, email, phone, address, extra)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)
       RETURNING *`,
      [
        dto.first_name.trim(),
        dto.last_name !== undefined ? dto.last_name : null,
        dto.gender || null,
        dto.date_of_birth || null,
        dto.email?.trim() || null,
        dto.phone?.trim() || null,
        JSON.stringify(addressObj),
        JSON.stringify(extraObj),
      ]
    );
    const person = personRes.rows[0];

    // Determine serial_no & roll_no if enrolling in a section
    let serialNo = dto.serial_no ?? null;
    let rollNo = dto.roll_no ?? null;
    if (dto.section_id && (serialNo === null || !rollNo)) {
      const maxSeqRes = await query(
        `SELECT COALESCE(MAX(s.serial_no), 0) AS max_seq
         FROM student s
         JOIN student_enrollment se ON se.student_id = s.id
         WHERE se.section_id = $1 AND s.status = 'active'`,
        [Number(dto.section_id)]
      );
      const nextSeq = Number(maxSeqRes.rows[0]?.max_seq || 0) + 1;
      if (serialNo === null) serialNo = nextSeq;
      if (!rollNo) rollNo = `R-${String(nextSeq).padStart(3, '0')}`;
    }

    const customFieldsPayload: Record<string, any> = {
      ...(dto.custom_fields || {}),
      ...(dto.blood_group ? { blood_group: dto.blood_group } : {}),
      ...(dto.regional_name ? { regional_name: dto.regional_name } : {}),
      ...(programId ? { program_id: String(programId) } : {}),
      ...(academicYearId ? { academic_year_id: String(academicYearId) } : {}),
    };

    // 2. Insert student
    const studentRes = await query(
      `INSERT INTO student (
         person_id, admission_no, enrollment_no, category, is_differently_abled, is_lateral_entry,
         domicile_state, nationality, status, admitted_on, erp_id, grn_series_id, grn_no, prn, abc_id,
         admission_series_id, admission_type_id, admission_batch_id, student_type_id, payment_category_id,
         religion_id, caste_category_id, roll_no, serial_no, custom_fields
       )
       VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, $8, 'active', COALESCE($9::date, CURRENT_DATE), $10, $11, $12, $13, $14,
         $15, $16, $17, $18, $19,
         $20, $21, $22, $23, $24::jsonb
       )
       RETURNING *`,
      [
        person.id,
        admissionNo,
        dto.enrollment_no || null,
        dto.category || 'general',
        Boolean(dto.is_differently_abled ?? false),
        Boolean(dto.is_lateral_entry ?? false),
        dto.domicile_state || dto.state || null,
        dto.nationality || 'Indian',
        dto.admitted_on || null,
        dto.erp_id || `ERP-${admissionNo}`,
        grnSeriesId,
        grnNo,
        dto.prn || null,
        dto.abc_id || null,
        admissionSeriesId,
        dto.admission_type_id ? Number(dto.admission_type_id) : null,
        dto.admission_batch_id ? Number(dto.admission_batch_id) : null,
        dto.student_type_id ? Number(dto.student_type_id) : null,
        dto.payment_category_id ? Number(dto.payment_category_id) : null,
        dto.religion_id ? Number(dto.religion_id) : null,
        dto.caste_category_id ? Number(dto.caste_category_id) : null,
        rollNo,
        serialNo,
        JSON.stringify(customFieldsPayload),
      ]
    );
    const student = studentRes.rows[0];

    // 3. Optional section enrollment
    if (dto.section_id) {
      await query(
        `INSERT INTO student_enrollment (student_id, section_id, roll_no, status)
         VALUES ($1, $2, $3, 'active')
         ON CONFLICT (student_id, section_id) DO UPDATE SET roll_no = EXCLUDED.roll_no, status = 'active'`,
        [student.id, Number(dto.section_id), rollNo]
      );
    }

    // 4. Optional guardian creation (with decimal money check for annual_income)
    let guardianRow: Record<string, any> | null = null;
    if (dto.guardian && dto.guardian.first_name) {
      const incomeFormatted =
        dto.guardian.annual_income !== undefined && dto.guardian.annual_income !== ''
          ? this.validateDecimalRupees(dto.guardian.annual_income, 'guardian.annual_income')
          : null;

      const gpRes = await query(
        `INSERT INTO person (first_name, last_name, email, phone)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [
          dto.guardian.first_name.trim(),
          dto.guardian.last_name ?? dto.last_name ?? null,
          dto.guardian.email?.trim() || null,
          dto.guardian.phone?.trim() || null,
        ]
      );
      const gIns = await query(
        `INSERT INTO guardian (person_id, student_id, relation, occupation, annual_income)
         VALUES ($1, $2, $3, $4, $5::numeric(12,2))
         RETURNING *`,
        [
          gpRes.rows[0].id,
          student.id,
          dto.guardian.relation || 'Parent',
          dto.guardian.occupation || null,
          incomeFormatted,
        ]
      );
      guardianRow = gIns.rows[0];
    }

    return {
      student,
      person,
      guardian: guardianRow,
      intakeOverridden: intakeCheck.overridden,
    };
  }

  async registerStudent(dto: RegisterStudentDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const created = await this.createRegisteredStudentInTx(query, dto, user);
      return {
        id: String(created.student.id),
        student: { ...created.student, id: String(created.student.id), person_id: String(created.person.id) },
        person: { ...created.person, id: String(created.person.id) },
        guardian: created.guardian ? { ...created.guardian, id: String(created.guardian.id) } : null,
        intake_overridden: created.intakeOverridden,
      };
    });
  }

  async updateStudent(id: string, dto: UpdateRegisteredStudentDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const existing = await query(
        `SELECT s.*, p.address, p.extra
         FROM student s JOIN person p ON p.id = s.person_id
         WHERE s.id = $1`,
        [Number(id)]
      );
      if (existing.rows.length === 0) {
        throw new HttpException(
          { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: `Student '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = existing.rows[0];

      if (dto.address_line && dto.address_line.length > 400) {
        throw new HttpException(
          { title: 'Address Too Long', code: 'ADDRESS_TOO_LONG', message: 'Address supports up to 400 characters' },
          HttpStatus.BAD_REQUEST
        );
      }

      const mergedAddr = {
        ...(cur.address || {}),
        ...(dto.address_line !== undefined ? { line1: dto.address_line } : {}),
        ...(dto.district !== undefined ? { district: dto.district } : {}),
        ...(dto.city !== undefined ? { city: dto.city } : {}),
        ...(dto.state !== undefined ? { state: dto.state } : {}),
        ...(dto.pincode !== undefined ? { pincode: dto.pincode } : {}),
      };
      const mergedExtra = {
        ...(cur.extra || {}),
        ...(dto.regional_name !== undefined ? { regional_name: dto.regional_name } : {}),
        ...(dto.blood_group !== undefined ? { blood_group: dto.blood_group } : {}),
      };

      await query(
        `UPDATE person
         SET first_name = COALESCE($1, first_name),
             last_name = CASE WHEN $2::boolean THEN $3 ELSE last_name END,
             gender = COALESCE($4, gender),
             date_of_birth = COALESCE($5::date, date_of_birth),
             email = COALESCE($6, email),
             phone = COALESCE($7, phone),
             address = $8::jsonb,
             extra = $9::jsonb,
             updated_at = now()
         WHERE id = $10`,
        [
          dto.first_name?.trim() || null,
          dto.last_name !== undefined,
          dto.last_name ?? null,
          dto.gender || null,
          dto.date_of_birth || null,
          dto.email || null,
          dto.phone || null,
          JSON.stringify(mergedAddr),
          JSON.stringify(mergedExtra),
          cur.person_id,
        ]
      );

      const mergedCustom = {
        ...(cur.custom_fields || {}),
        ...(dto.custom_fields || {}),
        ...(dto.blood_group !== undefined ? { blood_group: dto.blood_group } : {}),
        ...(dto.regional_name !== undefined ? { regional_name: dto.regional_name } : {}),
        ...(dto.program_id !== undefined ? { program_id: dto.program_id } : {}),
        ...(dto.academic_year_id !== undefined ? { academic_year_id: dto.academic_year_id } : {}),
      };

      const updRes = await query(
        `UPDATE student
         SET enrollment_no = COALESCE($1, enrollment_no),
             category = COALESCE($2, category),
             is_differently_abled = COALESCE($3, is_differently_abled),
             is_lateral_entry = COALESCE($4, is_lateral_entry),
             domicile_state = COALESCE($5, domicile_state),
             nationality = COALESCE($6, nationality),
             status = COALESCE($7, status),
             prn = COALESCE($8, prn),
             abc_id = COALESCE($9, abc_id),
             admission_type_id = COALESCE($10, admission_type_id),
             admission_batch_id = COALESCE($11, admission_batch_id),
             student_type_id = COALESCE($12, student_type_id),
             payment_category_id = COALESCE($13, payment_category_id),
             religion_id = COALESCE($14, religion_id),
             caste_category_id = COALESCE($15, caste_category_id),
             roll_no = COALESCE($16, roll_no),
             serial_no = COALESCE($17, serial_no),
             custom_fields = $18::jsonb
         WHERE id = $19
         RETURNING *`,
        [
          dto.enrollment_no ?? null,
          dto.category ?? null,
          dto.is_differently_abled ?? null,
          dto.is_lateral_entry ?? null,
          dto.domicile_state ?? null,
          dto.nationality ?? null,
          dto.status ?? null,
          dto.prn ?? null,
          dto.abc_id ?? null,
          dto.admission_type_id ? Number(dto.admission_type_id) : null,
          dto.admission_batch_id ? Number(dto.admission_batch_id) : null,
          dto.student_type_id ? Number(dto.student_type_id) : null,
          dto.payment_category_id ? Number(dto.payment_category_id) : null,
          dto.religion_id ? Number(dto.religion_id) : null,
          dto.caste_category_id ? Number(dto.caste_category_id) : null,
          dto.roll_no ?? null,
          dto.serial_no ?? null,
          JSON.stringify(mergedCustom),
          Number(id),
        ]
      );

      if (dto.caste_category_id && String(dto.caste_category_id) !== String(cur.caste_category_id || '')) {
        await query(
          `INSERT INTO student_status_history (student_id, change_kind, from_value, to_value, reason, changed_by)
           VALUES ($1, 'category_change', $2::jsonb, $3::jsonb, 'Student category updated', $4)`,
          [
            Number(id),
            JSON.stringify({ caste_category_id: cur.caste_category_id }),
            JSON.stringify({ caste_category_id: Number(dto.caste_category_id) }),
            user?.userId ? Number(user.userId) : null,
          ]
        );
      }

      return { ...updRes.rows[0], id: String(updRes.rows[0].id) };
    });
  }

  // =========================================================================
  // BUSINESS RULE 5: CANCEL ADMISSION -> RECORD HISTORY & CONDITIONAL ROLL RESEQUENCING
  // =========================================================================

  async cancelAdmission(studentId: string, dto: CancelAdmissionDto, user: any) {
    if (!dto.reason || !dto.reason.trim()) {
      throw new HttpException(
        { title: 'Reason Required', code: 'REASON_REQUIRED', message: 'Cancellation reason is mandatory' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const sRes = await query(`SELECT * FROM student WHERE id = $1 FOR UPDATE`, [Number(studentId)]);
      if (sRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: `Student '${studentId}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const student = sRes.rows[0];

      const activeEnrolls = await query(
        `SELECT section_id, roll_no FROM student_enrollment WHERE student_id = $1 AND status = 'active'`,
        [Number(studentId)]
      );
      const affectedSectionIds = activeEnrolls.rows.map((r: any) => Number(r.section_id));

      await query(`UPDATE student SET status = 'dropped' WHERE id = $1`, [Number(studentId)]);
      await query(
        `UPDATE student_enrollment SET status = 'transferred' WHERE student_id = $1 AND status = 'active'`,
        [Number(studentId)]
      );

      const histRes = await query(
        `INSERT INTO student_status_history (student_id, change_kind, from_value, to_value, reason, changed_by)
         VALUES ($1, 'admission_cancelled', $2::jsonb, $3::jsonb, $4, $5)
         RETURNING *`,
        [
          Number(studentId),
          JSON.stringify({
            status: student.status,
            roll_no: student.roll_no,
            serial_no: student.serial_no,
            section_ids: affectedSectionIds,
          }),
          JSON.stringify({ status: 'dropped' }),
          dto.reason.trim(),
          user?.userId ? Number(user.userId) : null,
        ]
      );

      // Check setting: resequence_roll_numbers_on_cancel
      const settings = await this.getAdmissionsSettingsInTx(query);
      let resequencedCount = 0;

      if (settings.resequence_roll_numbers_on_cancel === true) {
        if (affectedSectionIds.length > 0) {
          for (const secId of affectedSectionIds) {
            const peers = await query(
              `SELECT s.id, s.roll_no, s.serial_no
               FROM student s
               JOIN student_enrollment se ON se.student_id = s.id
               WHERE se.section_id = $1 AND se.status = 'active' AND s.status = 'active'
               ORDER BY COALESCE(s.serial_no, 999999) ASC, s.admission_no ASC, s.id ASC
               FOR UPDATE`,
              [secId]
            );
            for (let idx = 0; idx < peers.rows.length; idx++) {
              const peer = peers.rows[0 + idx];
              const newSerial = idx + 1;
              // Preserve prefix style if existing roll_no had one (e.g. "R-001" or "R-101" or "1")
              let newRoll = String(newSerial);
              const oldRoll = String(peer.roll_no || '');
              const match = oldRoll.match(/^([A-Za-z-]+)(\d+)$/);
              if (match) {
                newRoll = `${match[1]}${String(newSerial).padStart(match[2].length, '0')}`;
              }
              await query(`UPDATE student SET serial_no = $1, roll_no = $2 WHERE id = $3`, [
                newSerial,
                newRoll,
                peer.id,
              ]);
              await query(
                `UPDATE student_enrollment SET roll_no = $1 WHERE student_id = $2 AND section_id = $3`,
                [newRoll, peer.id, secId]
              );
              resequencedCount++;
            }
          }
        } else if (student.custom_fields?.program_id) {
          const peers = await query(
            `SELECT id, roll_no, serial_no
             FROM student
             WHERE status = 'active'
               AND custom_fields->>'program_id' = $1
             ORDER BY COALESCE(serial_no, 999999) ASC, admission_no ASC, id ASC
             FOR UPDATE`,
            [String(student.custom_fields.program_id)]
          );
          for (let idx = 0; idx < peers.rows.length; idx++) {
            const peer = peers.rows[idx];
            const newSerial = idx + 1;
            const oldRoll = String(peer.roll_no || '');
            const match = oldRoll.match(/^([A-Za-z-]+)(\d+)$/);
            const newRoll = match
              ? `${match[1]}${String(newSerial).padStart(match[2].length, '0')}`
              : String(newSerial);
            await query(`UPDATE student SET serial_no = $1, roll_no = $2 WHERE id = $3`, [
              newSerial,
              newRoll,
              peer.id,
            ]);
            resequencedCount++;
          }
        }
      }

      return {
        id: String(studentId),
        status: 'dropped',
        history_id: String(histRes.rows[0].id),
        resequence_applied: Boolean(settings.resequence_roll_numbers_on_cancel),
        resequenced_students: resequencedCount,
      };
    });
  }

  // Lock/Unlock Student Access with Mandatory Remarks
  async toggleStudentAccessLock(studentId: string, dto: ToggleStudentAccessLockDto, user: any) {
    if (!dto.remarks || !dto.remarks.trim()) {
      throw new HttpException(
        {
          title: 'Mandatory Remarks Missing',
          code: 'REMARKS_REQUIRED',
          message: 'Mandatory remarks are required to lock or unlock student access',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const sRes = await query(
        `SELECT s.id, s.person_id, s.is_login_locked, u.id AS user_id
         FROM student s
         LEFT JOIN app_user u ON u.person_id = s.person_id
         WHERE s.id = $1`,
        [Number(studentId)]
      );
      if (sRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: `Student '${studentId}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const st = sRes.rows[0];

      await query(`UPDATE student SET is_login_locked = $1 WHERE id = $2`, [Boolean(dto.locked), st.id]);

      if (st.user_id) {
        if (dto.locked) {
          await query(
            `INSERT INTO access_lock (user_id, module_code, reason, locked_by)
             VALUES ($1, NULL, $2, $3)`,
            [st.user_id, dto.remarks.trim(), user?.userId ? Number(user.userId) : null]
          );
          await query(`UPDATE app_user SET session_revoked_at = now() WHERE id = $1`, [st.user_id]);
        } else {
          await query(
            `UPDATE access_lock SET unlocked_at = now() WHERE user_id = $1 AND module_code IS NULL AND unlocked_at IS NULL`,
            [st.user_id]
          );
        }
      }

      await query(
        `INSERT INTO student_status_history (student_id, change_kind, from_value, to_value, reason, changed_by)
         VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6)`,
        [
          st.id,
          dto.locked ? 'locked' : 'unlocked',
          JSON.stringify({ is_login_locked: st.is_login_locked }),
          JSON.stringify({ is_login_locked: Boolean(dto.locked) }),
          dto.remarks.trim(),
          user?.userId ? Number(user.userId) : null,
        ]
      );

      return {
        id: String(st.id),
        is_login_locked: Boolean(dto.locked),
        remarks: dto.remarks.trim(),
      };
    });
  }

  getStudentImportTemplate(): string {
    return [
      'first_name,last_name,regional_name,gender,date_of_birth,email,phone,blood_group,nationality,address_line,district,city,state,pincode,category,prn,abc_id,guardian_first_name,guardian_relation,guardian_phone,guardian_annual_income',
      'Ananya,"D\'Souza-Rao",अनन्या राव,female,2008-08-21,ananya.rao@demo.edu,+919845100201,A+,Indian,"Flat 402, Green Park Residency, MG Road Extension",Bengaluru Urban,Bengaluru,Karnataka,560001,general,PRN20269001,910020269901,Suresh,Father,+919845100202,720000.00',
    ].join('\n');
  }

  getImportPrerequisites() {
    return {
      supported_states: [
        'Andhra Pradesh',
        'Assam',
        'Bihar',
        'Chhattisgarh',
        'Delhi',
        'Goa',
        'Gujarat',
        'Haryana',
        'Himachal Pradesh',
        'Jharkhand',
        'Karnataka',
        'Kerala',
        'Madhya Pradesh',
        'Maharashtra',
        'Odisha',
        'Punjab',
        'Rajasthan',
        'Tamil Nadu',
        'Telangana',
        'Uttar Pradesh',
        'Uttarakhand',
        'West Bengal',
      ],
      sample_cities_by_state: {
        Karnataka: ['Bengaluru', 'Mysuru', 'Mangaluru', 'Hubballi', 'Belagavi'],
        Maharashtra: ['Mumbai', 'Pune', 'Nagpur', 'Nashik', 'Chhatrapati Sambhajinagar'],
        'Tamil Nadu': ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli'],
        Delhi: ['New Delhi', 'North Delhi', 'South Delhi'],
      },
      supported_blood_groups: ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'],
      max_name_length: 250,
      max_address_length: 400,
      supports_excel_tsv_and_csv: true,
      special_characters_in_last_name: true,
    };
  }

  async importStudents(dto: ImportStudentsCsvDto, user: any) {
    const mode = dto.mode || 'insert';
    const rows = this.parseCsvToObjects(dto.csvContent);
    const errors: Array<{ row: number; field: string; value: string; message: string }> = [];
    let okRows = 0;
    const createdIds: string[] = [];

    return this.tenantDb.execute(async ({ query }) => {
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNum = i + 2; // 1-indexed header is row 1

        try {
          if (mode === 'update') {
            const admNo = (r.admission_no || '').trim();
            if (!admNo) {
              errors.push({ row: rowNum, field: 'admission_no', value: '', message: 'admission_no is required in update mode' });
              continue;
            }
            const stRes = await query(`SELECT id FROM student WHERE admission_no = $1 LIMIT 1`, [admNo]);
            if (stRes.rows.length === 0) {
              errors.push({ row: rowNum, field: 'admission_no', value: admNo, message: `Student with admission_no '${admNo}' not found` });
              continue;
            }
            if (r.address_line && r.address_line.length > 400) {
              errors.push({ row: rowNum, field: 'address_line', value: r.address_line.slice(0, 30), message: 'Address exceeds 400 characters' });
              continue;
            }
            await this.updateStudent(
              String(stRes.rows[0].id),
              {
                first_name: r.first_name || 'Student',
                last_name: r.last_name || undefined,
                regional_name: r.regional_name || undefined,
                phone: r.phone || undefined,
                email: r.email || undefined,
                blood_group: r.blood_group || undefined,
                nationality: r.nationality || undefined,
                address_line: r.address_line || undefined,
                district: r.district || undefined,
                city: r.city || undefined,
                state: r.state || undefined,
                pincode: r.pincode || undefined,
                prn: r.prn || undefined,
                abc_id: r.abc_id || undefined,
                roll_no: r.roll_no || undefined,
              },
              user
            );
            okRows++;
            continue;
          }

          // Insert / Upsert mode validations
          const firstName = (r.first_name || '').trim();
          if (!firstName) {
            errors.push({ row: rowNum, field: 'first_name', value: '', message: 'first_name is required' });
            continue;
          }
          if ((firstName + ' ' + (r.last_name || '')).trim().length > 250) {
            errors.push({ row: rowNum, field: 'first_name', value: firstName.slice(0, 30), message: 'Name exceeds 250 characters' });
            continue;
          }
          if (r.address_line && r.address_line.length > 400) {
            errors.push({ row: rowNum, field: 'address_line', value: r.address_line.slice(0, 30), message: 'Address exceeds 400 characters' });
            continue;
          }
          if (!r.city || !r.state) {
            errors.push({
              row: rowNum,
              field: !r.city ? 'city' : 'state',
              value: '',
              message: 'Prerequisite City and State details are required in CSV',
            });
            continue;
          }

          const created = await this.createRegisteredStudentInTx(
            query,
            {
              first_name: firstName,
              last_name: r.last_name || undefined,
              regional_name: r.regional_name || undefined,
              gender: r.gender || undefined,
              date_of_birth: r.date_of_birth || undefined,
              email: r.email || undefined,
              phone: r.phone || undefined,
              blood_group: r.blood_group || undefined,
              nationality: r.nationality || 'Indian',
              address_line: r.address_line || undefined,
              district: r.district || undefined,
              city: r.city,
              state: r.state,
              domicile_state: r.state,
              pincode: r.pincode || undefined,
              category: r.category || 'general',
              prn: r.prn || undefined,
              abc_id: r.abc_id || undefined,
              program_id: dto.program_id,
              academic_year_id: dto.academic_year_id,
              section_id: dto.section_id,
              guardian: r.guardian_first_name
                ? {
                    first_name: r.guardian_first_name,
                    relation: r.guardian_relation || 'Parent',
                    phone: r.guardian_phone || undefined,
                    annual_income: r.guardian_annual_income || undefined,
                  }
                : undefined,
            },
            user
          );
          okRows++;
          createdIds.push(String(created.student.id));
        } catch (err: any) {
          errors.push({
            row: rowNum,
            field: 'row',
            value: r.first_name || r.admission_no || '',
            message: err?.response?.message || err?.message || 'Import validation failed',
          });
        }
      }

      const jobId = await this.recordImportJobInTx(
        query,
        'student',
        mode,
        rows.length,
        okRows,
        errors,
        user?.userId
      );

      return {
        job_id: jobId,
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
        created_ids: createdIds,
      };
    });
  }

  async listImportJobs() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_at, finished_at
         FROM import_job
         WHERE module_code = 'admissions'
         ORDER BY created_at DESC
         LIMIT 50`
      );
      return res.rows.map((r: any) => ({
        ...r,
        id: String(r.id),
        created_at_ist: this.formatIstDateTime(r.created_at),
      }));
    });
  }

  async getImportJob(jobId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_at, finished_at
         FROM import_job
         WHERE id = $1 AND module_code = 'admissions'`,
        [Number(jobId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Import Job Not Found', code: 'IMPORT_JOB_NOT_FOUND', message: `Import job '${jobId}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async getImportErrorsCsv(jobId: string): Promise<string> {
    const job = await this.getImportJob(jobId);
    const errors: Array<{ row: number; field: string; value: string; message: string }> = job.errors || [];
    const lines = ['row,field,value,message'];
    for (const e of errors) {
      lines.push([e.row, this.escapeCsv(e.field), this.escapeCsv(e.value), this.escapeCsv(e.message)].join(','));
    }
    return lines.join('\n');
  }

  async exportStudents(queryFilters: Record<string, any>, user: any) {
    const list = await this.listStudents({ ...queryFilters, page: 1, limit: 500 });
    const headers = [
      'admission_no',
      'grn_no',
      'prn',
      'erp_id',
      'display_name',
      'regional_name',
      'gender',
      'blood_group',
      'nationality',
      'program_code',
      'section_name',
      'roll_no',
      'category',
      'status',
      'phone',
      'email',
      'parent_app_downloaded',
      'admitted_on_ist',
    ];
    const lines = [headers.join(',')];
    for (const row of list.data) {
      lines.push(headers.map((h) => this.escapeCsv((row as any)[h])).join(','));
    }
    const csv = lines.join('\n');

    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'registered_students',
        'csv',
        queryFilters,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { export_job_id: exp.jobId, file_id: exp.fileId, total: list.total, csv };
    });
  }

  // Custom Registration Fields (custom_field_def)
  async listCustomFields() {
    return this.tenantDb.execute(async ({ query }) => {
      const settings = await this.getAdmissionsSettingsInTx(query);
      const res = await query(
        `SELECT * FROM custom_field_def WHERE entity = 'student' ORDER BY sort_order ASC, id ASC`
      );
      return {
        attachment_customization_enquiry_only: settings.attachment_customization_enquiry_only,
        fields: res.rows,
      };
    });
  }

  async createCustomField(dto: CreateAdmissionCustomFieldDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const settings = await this.getAdmissionsSettingsInTx(query);
      if (dto.field_type === 'file' && settings.attachment_customization_enquiry_only) {
        throw new HttpException(
          {
            title: 'Attachment Customization via Enquiry Form Only',
            code: 'ATTACHMENT_ENQUIRY_FORM_ONLY',
            message: 'File attachment custom fields are restricted to Enquiry / Admission Forms as per college policy',
          },
          HttpStatus.BAD_REQUEST
        );
      }
      const res = await query(
        `INSERT INTO custom_field_def (entity, section, key, label, field_type, options, is_required, max_length, sort_order, is_active)
         VALUES ('student', $1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9)
         ON CONFLICT (institution_id, entity, key)
         DO UPDATE SET label = EXCLUDED.label, section = EXCLUDED.section, field_type = EXCLUDED.field_type,
                       options = EXCLUDED.options, is_required = EXCLUDED.is_required, is_active = EXCLUDED.is_active
         RETURNING *`,
        [
          dto.section || 'General',
          dto.key.trim(),
          dto.label.trim(),
          dto.field_type,
          dto.options ? JSON.stringify(dto.options) : null,
          Boolean(dto.is_required ?? false),
          dto.max_length ?? null,
          dto.sort_order ?? 0,
          dto.is_active ?? true,
        ]
      );
      return res.rows[0];
    });
  }

  async updateCustomField(id: string, dto: Partial<CreateAdmissionCustomFieldDto>) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE custom_field_def
         SET section = COALESCE($1, section),
             label = COALESCE($2, label),
             is_required = COALESCE($3, is_required),
             max_length = COALESCE($4, max_length),
             sort_order = COALESCE($5, sort_order),
             is_active = COALESCE($6, is_active)
         WHERE id = $7 AND entity = 'student'
         RETURNING *`,
        [
          dto.section ?? null,
          dto.label ?? null,
          dto.is_required ?? null,
          dto.max_length ?? null,
          dto.sort_order ?? null,
          dto.is_active ?? null,
          Number(id),
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'CUSTOM_FIELD_NOT_FOUND', message: 'Custom field not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async reorderCustomFields(dto: ReorderCustomFieldsDto) {
    return this.tenantDb.execute(async ({ query }) => {
      for (let idx = 0; idx < dto.orderedIds.length; idx++) {
        await query(
          `UPDATE custom_field_def SET sort_order = $1 WHERE id = $2 AND entity = 'student'`,
          [idx + 1, Number(dto.orderedIds[idx])]
        );
      }
      const res = await query(`SELECT * FROM custom_field_def WHERE entity = 'student' ORDER BY sort_order ASC, id ASC`);
      return res.rows;
    });
  }

  async deleteCustomField(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM custom_field_def WHERE id = $1 AND entity = 'student' RETURNING id`, [
        Number(id),
      ]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'CUSTOM_FIELD_NOT_FOUND', message: 'Custom field not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  // Guardian CRUD & Export (admissions.guardian.*)
  async listGuardians(params: { search?: string; student_id?: string; page?: number; limit?: number }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? params.limit : 25;
    const offset = (page - 1) * limit;
    return this.tenantDb.execute(async ({ query }) => {
      const countRes = await query(
        `SELECT COUNT(*)
         FROM guardian g
         JOIN person gp ON gp.id = g.person_id
         JOIN student s ON s.id = g.student_id
         JOIN person sp ON sp.id = s.person_id
         WHERE ($1::bigint IS NULL OR g.student_id = $1)
           AND ($2::text IS NULL OR gp.first_name ILIKE '%' || $2 || '%' OR COALESCE(gp.last_name, '') ILIKE '%' || $2 || '%' OR s.admission_no ILIKE '%' || $2 || '%' OR sp.first_name ILIKE '%' || $2 || '%')`,
        [params.student_id ? Number(params.student_id) : null, params.search || null]
      );
      const total = Number(countRes.rows[0]?.count || 0);
      const res = await query(
        `SELECT g.id, g.person_id, g.student_id, g.relation, g.occupation, g.annual_income,
                gp.first_name, gp.last_name, gp.email, gp.phone,
                s.admission_no, sp.first_name || ' ' || COALESCE(sp.last_name, '') AS student_name
         FROM guardian g
         JOIN person gp ON gp.id = g.person_id
         JOIN student s ON s.id = g.student_id
         JOIN person sp ON sp.id = s.person_id
         WHERE ($1::bigint IS NULL OR g.student_id = $1)
           AND ($2::text IS NULL OR gp.first_name ILIKE '%' || $2 || '%' OR COALESCE(gp.last_name, '') ILIKE '%' || $2 || '%' OR s.admission_no ILIKE '%' || $2 || '%' OR sp.first_name ILIKE '%' || $2 || '%')
         ORDER BY g.id DESC
         LIMIT $3 OFFSET $4`,
        [params.student_id ? Number(params.student_id) : null, params.search || null, limit, offset]
      );
      return { data: res.rows, total, page, limit };
    });
  }

  async getGuardian(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT g.*, gp.first_name, gp.last_name, gp.email, gp.phone
         FROM guardian g JOIN person gp ON gp.id = g.person_id
         WHERE g.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Guardian Not Found', code: 'GUARDIAN_NOT_FOUND', message: `Guardian '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createGuardian(dto: CreateGuardianDto) {
    const income =
      dto.annual_income !== undefined && dto.annual_income !== ''
        ? this.validateDecimalRupees(dto.annual_income, 'annual_income')
        : null;
    return this.tenantDb.execute(async ({ query }) => {
      const stCheck = await query(`SELECT id FROM student WHERE id = $1`, [Number(dto.student_id)]);
      if (stCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: 'Target student not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const gp = await query(
        `INSERT INTO person (first_name, last_name, email, phone)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [dto.first_name.trim(), dto.last_name || null, dto.email || null, dto.phone || null]
      );
      const g = await query(
        `INSERT INTO guardian (person_id, student_id, relation, occupation, annual_income)
         VALUES ($1, $2, $3, $4, $5::numeric(12,2))
         RETURNING *`,
        [gp.rows[0].id, Number(dto.student_id), dto.relation, dto.occupation || null, income]
      );
      return g.rows[0];
    });
  }

  async updateGuardian(id: string, dto: UpdateGuardianDto) {
    const income =
      dto.annual_income !== undefined && dto.annual_income !== ''
        ? this.validateDecimalRupees(dto.annual_income, 'annual_income')
        : null;
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await this.getGuardian(id);
      await query(
        `UPDATE person
         SET first_name = COALESCE($1, first_name),
             last_name = COALESCE($2, last_name),
             email = COALESCE($3, email),
             phone = COALESCE($4, phone)
         WHERE id = $5`,
        [dto.first_name ?? null, dto.last_name ?? null, dto.email ?? null, dto.phone ?? null, cur.person_id]
      );
      const upd = await query(
        `UPDATE guardian
         SET relation = COALESCE($1, relation),
             occupation = COALESCE($2, occupation),
             annual_income = COALESCE($3::numeric(12,2), annual_income)
         WHERE id = $4
         RETURNING *`,
        [dto.relation ?? null, dto.occupation ?? null, income, Number(id)]
      );
      return upd.rows[0];
    });
  }

  async deleteGuardian(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM guardian WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Guardian Not Found', code: 'GUARDIAN_NOT_FOUND', message: `Guardian '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportGuardians(search?: string, user?: any) {
    const list = await this.listGuardians({ search, page: 1, limit: 1000 });
    const headers = ['id', 'admission_no', 'student_name', 'first_name', 'last_name', 'relation', 'phone', 'email', 'occupation', 'annual_income'];
    const lines = [headers.join(',')];
    for (const r of list.data) {
      lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(query, 'guardians', 'csv', { search }, Buffer.from(csv, 'utf8'), user?.userId);
      return { export_job_id: exp.jobId, csv };
    });
  }

  // =========================================================================
  // 3. GROUPS, BATCHES, SEMESTERS, SUBGROUPS & BULK OPERATIONS
  // =========================================================================

  async listGroupsOverview(filters: {
    department_id?: string;
    program_id?: string;
    batch_id?: string;
    is_active?: string;
    search?: string;
  }) {
    return this.tenantDb.execute(async ({ query }) => {
      const programsRes = await query(
        `SELECT p.id, p.department_id, p.code, p.name, p.level, p.duration_terms, p.sanctioned_intake, p.is_active,
                d.code AS department_code, d.name AS department_name
         FROM program p
         JOIN department d ON d.id = p.department_id
         WHERE ($1::bigint IS NULL OR p.department_id = $1)
           AND ($2::bigint IS NULL OR p.id = $2)
         ORDER BY d.name ASC, p.name ASC`,
        [
          filters.department_id && filters.department_id !== 'all' ? Number(filters.department_id) : null,
          filters.program_id && filters.program_id !== 'all' ? Number(filters.program_id) : null,
        ]
      );

      const batchesRes = await query(
        `SELECT b.id, b.program_id, b.start_year, b.end_year, b.is_active,
                p.code AS program_code, p.name AS program_name
         FROM batch b
         JOIN program p ON p.id = b.program_id
         WHERE ($1::bigint IS NULL OR b.program_id = $1)
           AND ($2::bigint IS NULL OR b.id = $2)
         ORDER BY b.start_year DESC, p.code ASC`,
        [
          filters.program_id && filters.program_id !== 'all' ? Number(filters.program_id) : null,
          filters.batch_id && filters.batch_id !== 'all' ? Number(filters.batch_id) : null,
        ]
      );

      const sectionsRes = await query(
        `SELECT sec.id, sec.batch_id, sec.term_id, sec.name AS section_name, sec.is_active,
                b.start_year, b.end_year, b.program_id,
                p.code AS program_code, p.name AS program_name,
                d.id AS department_id, d.name AS department_name,
                t.name AS term_name, t.seq AS term_seq,
                ay.id AS academic_year_id, ay.label AS academic_year_label,
                (SELECT COUNT(*) FROM student_enrollment se JOIN student s ON s.id = se.student_id
                 WHERE se.section_id = sec.id AND se.status = 'active' AND s.status = 'active') AS student_count,
                (SELECT COUNT(*) FROM student_subgroup sg WHERE sg.section_id = sec.id) AS subgroup_count
         FROM section sec
         JOIN batch b ON b.id = sec.batch_id
         JOIN program p ON p.id = b.program_id
         JOIN department d ON d.id = p.department_id
         JOIN term t ON t.id = sec.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         WHERE ($1::bigint IS NULL OR d.id = $1)
           AND ($2::bigint IS NULL OR p.id = $2)
           AND ($3::bigint IS NULL OR b.id = $3)
           AND ($4::boolean IS NULL OR sec.is_active = $4)
           AND ($5::text IS NULL OR sec.name ILIKE '%' || $5 || '%' OR p.name ILIKE '%' || $5 || '%' OR t.name ILIKE '%' || $5 || '%')
         ORDER BY b.start_year DESC, p.code ASC, t.seq ASC, sec.name ASC`,
        [
          filters.department_id && filters.department_id !== 'all' ? Number(filters.department_id) : null,
          filters.program_id && filters.program_id !== 'all' ? Number(filters.program_id) : null,
          filters.batch_id && filters.batch_id !== 'all' ? Number(filters.batch_id) : null,
          filters.is_active === 'true' ? true : filters.is_active === 'false' ? false : null,
          filters.search || null,
        ]
      );

      return {
        parentGroups: programsRes.rows,
        batches: batchesRes.rows,
        semesterGroups: sectionsRes.rows.map((r: any) => ({
          ...r,
          student_count: Number(r.student_count || 0),
          subgroup_count: Number(r.subgroup_count || 0),
        })),
      };
    });
  }

  async createParentGroup(dto: CreateParentGroupProgramDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO program (department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, true)
         RETURNING *`,
        [
          Number(dto.department_id),
          dto.code.trim(),
          dto.name.trim(),
          dto.level || 'ug',
          dto.duration_terms || 8,
          dto.sanctioned_intake ?? 60,
        ]
      );
      return res.rows[0];
    });
  }

  async updateParentGroup(id: string, dto: UpdateParentGroupProgramDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE program
         SET name = COALESCE($1, name),
             duration_terms = COALESCE($2, duration_terms),
             sanctioned_intake = COALESCE($3, sanctioned_intake),
             is_active = COALESCE($4, is_active)
         WHERE id = $5
         RETURNING *`,
        [dto.name ?? null, dto.duration_terms ?? null, dto.sanctioned_intake ?? null, dto.is_active ?? null, Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Parent Group Not Found', code: 'PARENT_GROUP_NOT_FOUND', message: 'Parent group not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteParentGroup(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const hasBatches = await query(`SELECT 1 FROM batch WHERE program_id = $1 LIMIT 1`, [Number(id)]);
      if (hasBatches.rows.length > 0) {
        const res = await query(`UPDATE program SET is_active = false WHERE id = $1 RETURNING *`, [Number(id)]);
        return { deactivated: true, program: res.rows[0] };
      }
      const del = await query(`DELETE FROM program WHERE id = $1 RETURNING id`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Parent Group Not Found', code: 'PARENT_GROUP_NOT_FOUND', message: 'Parent group not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async createBatch(dto: CreateBatchDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO batch (program_id, start_year, end_year, is_active)
         VALUES ($1, $2, $3, true)
         ON CONFLICT (program_id, start_year) DO UPDATE SET end_year = EXCLUDED.end_year, is_active = true
         RETURNING *`,
        [Number(dto.program_id), dto.start_year, dto.end_year]
      );
      return res.rows[0];
    });
  }

  async updateBatch(id: string, dto: UpdateBatchDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE batch
         SET start_year = COALESCE($1, start_year),
             end_year = COALESCE($2, end_year),
             is_active = COALESCE($3, is_active)
         WHERE id = $4
         RETURNING *`,
        [dto.start_year ?? null, dto.end_year ?? null, dto.is_active ?? null, Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Batch Not Found', code: 'BATCH_NOT_FOUND', message: 'Batch not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteBatch(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const hasSec = await query(`SELECT 1 FROM section WHERE batch_id = $1 LIMIT 1`, [Number(id)]);
      if (hasSec.rows.length > 0) {
        const res = await query(`UPDATE batch SET is_active = false WHERE id = $1 RETURNING *`, [Number(id)]);
        return { deactivated: true, batch: res.rows[0] };
      }
      const del = await query(`DELETE FROM batch WHERE id = $1 RETURNING id`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Batch Not Found', code: 'BATCH_NOT_FOUND', message: 'Batch not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async createSemesterGroup(dto: CreateSemesterGroupDto) {
    return this.tenantDb.execute(async ({ query }) => {
      let termId = dto.term_id ? Number(dto.term_id) : null;
      if (!termId) {
        let ayId = dto.academic_year_id ? Number(dto.academic_year_id) : null;
        if (!ayId) {
          const ayRes = await query(`SELECT id, starts_on, ends_on FROM academic_year ORDER BY is_current DESC, id DESC LIMIT 1`);
          ayId = Number(ayRes.rows[0]?.id);
        }
        const ayRow = (await query(`SELECT starts_on, ends_on FROM academic_year WHERE id = $1`, [ayId])).rows[0];
        const tIns = await query(
          `INSERT INTO term (academic_year_id, name, seq, starts_on, ends_on)
           VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE), COALESCE($5::date, CURRENT_DATE + 180))
           RETURNING id`,
          [ayId, dto.term_name || 'Semester 1', dto.term_seq || 1, ayRow?.starts_on || null, ayRow?.ends_on || null]
        );
        termId = Number(tIns.rows[0].id);
      }

      const secRes = await query(
        `INSERT INTO section (batch_id, term_id, name, class_teacher_id, is_active)
         VALUES ($1, $2, $3, $4, true)
         RETURNING *`,
        [
          Number(dto.batch_id),
          termId,
          dto.section_name.trim(),
          dto.class_teacher_id ? Number(dto.class_teacher_id) : null,
        ]
      );
      return secRes.rows[0];
    });
  }

  async toggleSemesterGroupActive(sectionId: string, dto: ToggleGroupActiveDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE section SET is_active = $1 WHERE id = $2 RETURNING *`,
        [Boolean(dto.is_active), Number(sectionId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Group Not Found', code: 'GROUP_NOT_FOUND', message: 'Program semester group not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  // Restriction on Removing Students with Assigned Fee Structure
  async removeStudentsFromGroup(dto: BulkGroupStudentsActionDto) {
    return this.tenantDb.execute(async ({ query }) => {
      for (const sid of dto.student_ids) {
        const feeCheck = await query(
          `SELECT id, invoice_no FROM fee_invoice WHERE student_id = $1 AND status <> 'cancelled' LIMIT 1`,
          [Number(sid)]
        );
        if (feeCheck.rows.length > 0) {
          throw new HttpException(
            {
              title: 'Assigned Fee Structure Restriction',
              code: 'STUDENT_HAS_ASSIGNED_FEE_STRUCTURE',
              message: `Cannot remove student ID ${sid} from group because an active fee structure/invoice (${feeCheck.rows[0].invoice_no}) is assigned`,
            },
            HttpStatus.CONFLICT
          );
        }
      }

      let removed = 0;
      for (const sid of dto.student_ids) {
        const del = await query(
          `DELETE FROM student_enrollment
           WHERE student_id = $1 AND ($2::bigint IS NULL OR section_id = $2)
           RETURNING id`,
          [Number(sid), dto.section_id ? Number(dto.section_id) : null]
        );
        removed += del.rowCount || 0;
      }
      return { removed, student_ids: dto.student_ids };
    });
  }

  async sendCredentialsAndRecordMessages(
    dto: BulkGroupStudentsActionDto,
    target: 'student' | 'parent'
  ) {
    const pwHash = await bcrypt.hash('Welcome@2026', 10);
    return this.tenantDb.execute(async ({ query }) => {
      let sent = 0;
      const credentials: Array<{ student_id: string; admission_no: string; name: string; username: string; temp_password: string }> = [];

      for (const sid of dto.student_ids) {
        if (target === 'student') {
          const stRes = await query(
            `SELECT s.id, s.admission_no, p.id AS person_id, p.first_name, p.last_name, p.email, p.phone
             FROM student s JOIN person p ON p.id = s.person_id
             WHERE s.id = $1`,
            [Number(sid)]
          );
          const st = stRes.rows[0];
          if (!st) continue;
          const username = st.email || `${st.admission_no.toLowerCase()}@student.campus-erp.in`;
          const tempPass = `Stu@${String(st.id).padStart(4, '0')}#26`;
          await query(
            `INSERT INTO app_user (person_id, username, password_hash, status)
             VALUES ($1, $2, $3, 'active')
             ON CONFLICT (person_id) DO UPDATE SET status = 'active'`,
            [st.person_id, username, pwHash]
          );
          await query(
            `INSERT INTO message (channel, to_person_id, to_address, body, status, provider_ref, credits_used, sent_at)
             VALUES ('email', $1, $2, $3, 'sent', 'resend', 1, now())`,
            [
              st.person_id,
              username,
              `Subject: Student Portal Login Credentials\n\nDear ${st.first_name}, your Campus ERP login ID is ${username}.`,
            ]
          );
          credentials.push({
            student_id: String(st.id),
            admission_no: st.admission_no,
            name: `${st.first_name} ${st.last_name || ''}`.trim(),
            username,
            temp_password: tempPass,
          });
          sent++;
        } else {
          const gRes = await query(
            `SELECT s.id AS student_id, s.admission_no, g.person_id, gp.first_name, gp.last_name, gp.email, gp.phone
             FROM student s
             JOIN guardian g ON g.student_id = s.id
             JOIN person gp ON gp.id = g.person_id
             WHERE s.id = $1
             ORDER BY g.id ASC LIMIT 1`,
            [Number(sid)]
          );
          const g = gRes.rows[0];
          if (!g) continue;
          const username = g.email || `parent.${g.admission_no.toLowerCase()}@parent.campus-erp.in`;
          const tempPass = `Par@${String(g.student_id).padStart(4, '0')}#26`;
          await query(
            `INSERT INTO app_user (person_id, username, password_hash, status)
             VALUES ($1, $2, $3, 'active')
             ON CONFLICT (person_id) DO UPDATE SET status = 'active'`,
            [g.person_id, username, pwHash]
          );
          await query(
            `INSERT INTO message (channel, to_person_id, to_address, body, status, provider_ref, credits_used, sent_at)
             VALUES ('email', $1, $2, $3, 'sent', 'resend', 1, now())`,
            [
              g.person_id,
              username,
              `Subject: Parent Portal Login Credentials\n\nDear ${g.first_name}, your Campus ERP Parent login ID is ${username}.`,
            ]
          );
          credentials.push({
            student_id: String(g.student_id),
            admission_no: g.admission_no,
            name: `${g.first_name} ${g.last_name || ''}`.trim(),
            username,
            temp_password: tempPass,
          });
          sent++;
        }
      }

      const csvLines = ['student_id,admission_no,name,username,temp_password'];
      for (const c of credentials) {
        csvLines.push(
          [c.student_id, this.escapeCsv(c.admission_no), this.escapeCsv(c.name), this.escapeCsv(c.username), this.escapeCsv(c.temp_password)].join(',')
        );
      }

      return { sent, target, credentials, password_csv: csvLines.join('\n') };
    });
  }

  async bulkUpdateStudentType(dto: BulkGroupStudentsActionDto, user: any) {
    if (!dto.student_type_id) {
      throw new HttpException(
        { title: 'Student Type Required', code: 'STUDENT_TYPE_REQUIRED', message: 'student_type_id is required' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      let updated = 0;
      for (const sid of dto.student_ids) {
        const curRes = await query(`SELECT student_type_id, custom_fields FROM student WHERE id = $1`, [Number(sid)]);
        if (curRes.rows.length === 0) continue;
        const cur = curRes.rows[0];
        const nextCustom = {
          ...(cur.custom_fields || {}),
          ...(dto.academic_year_ids ? { multi_year_type_ay_ids: dto.academic_year_ids } : {}),
        };
        await query(
          `UPDATE student SET student_type_id = $1, custom_fields = $2::jsonb WHERE id = $3`,
          [Number(dto.student_type_id), JSON.stringify(nextCustom), Number(sid)]
        );
        await query(
          `INSERT INTO student_status_history (student_id, change_kind, from_value, to_value, reason, changed_by)
           VALUES ($1, 'type_change', $2::jsonb, $3::jsonb, $4, $5)`,
          [
            Number(sid),
            JSON.stringify({ student_type_id: cur.student_type_id }),
            JSON.stringify({ student_type_id: Number(dto.student_type_id), academic_year_ids: dto.academic_year_ids || [] }),
            dto.reason || 'Bulk student type update',
            user?.userId ? Number(user.userId) : null,
          ]
        );
        updated++;
      }
      return { updated };
    });
  }

  async bulkTransferOrChangeGroup(dto: BulkGroupStudentsActionDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let updated = 0;
      for (const sid of dto.student_ids) {
        const curEnroll = await query(
          `SELECT se.section_id, b.program_id
           FROM student_enrollment se
           JOIN section sec ON sec.id = se.section_id
           JOIN batch b ON b.id = sec.batch_id
           WHERE se.student_id = $1 AND se.status = 'active'
           ORDER BY se.id DESC LIMIT 1`,
          [Number(sid)]
        );
        const fromSec = curEnroll.rows[0]?.section_id || null;
        const fromProg = curEnroll.rows[0]?.program_id || null;

        if (dto.target_section_id) {
          await query(`UPDATE student_enrollment SET status = 'transferred' WHERE student_id = $1 AND status = 'active'`, [
            Number(sid),
          ]);
          await query(
            `INSERT INTO student_enrollment (student_id, section_id, status)
             VALUES ($1, $2, 'active')
             ON CONFLICT (student_id, section_id) DO UPDATE SET status = 'active'`,
            [Number(sid), Number(dto.target_section_id)]
          );
          await query(
            `INSERT INTO student_status_history (student_id, change_kind, from_value, to_value, reason, changed_by)
             VALUES ($1, 'group_change', $2::jsonb, $3::jsonb, $4, $5)`,
            [
              Number(sid),
              JSON.stringify({ section_id: fromSec }),
              JSON.stringify({ section_id: Number(dto.target_section_id) }),
              dto.reason || 'Semester/Group promotion or change',
              user?.userId ? Number(user.userId) : null,
            ]
          );
        }

        if (dto.target_program_id) {
          await query(
            `UPDATE student
             SET custom_fields = COALESCE(custom_fields, '{}'::jsonb) || jsonb_build_object(
               'program_id', $1::text,
               'migrated_institute_code', COALESCE($2::text, '')
             )
             WHERE id = $3`,
            [String(dto.target_program_id), dto.target_institution_code || null, Number(sid)]
          );
          await query(
            `INSERT INTO student_status_history (student_id, change_kind, from_value, to_value, reason, changed_by)
             VALUES ($1, 'program_transfer', $2::jsonb, $3::jsonb, $4, $5)`,
            [
              Number(sid),
              JSON.stringify({ program_id: fromProg }),
              JSON.stringify({
                program_id: Number(dto.target_program_id),
                target_institution_code: dto.target_institution_code || null,
              }),
              dto.reason || 'Department / Programme transfer',
              user?.userId ? Number(user.userId) : null,
            ]
          );
        }
        updated++;
      }
      return { updated };
    });
  }

  async bulkUpdatePrn(dto: BulkPrnUpdateDto) {
    return this.tenantDb.execute(async ({ query }) => {
      let updated = 0;
      for (const item of dto.updates) {
        const res = await query(
          `UPDATE student
           SET prn = $1,
               enrollment_no = COALESCE($2, enrollment_no)
           WHERE id = $3`,
          [item.prn.trim(), item.enrollment_no?.trim() || null, Number(item.student_id)]
        );
        updated += res.rowCount || 0;
      }
      return { updated };
    });
  }

  async migrateToAlumni(dto: BulkGroupStudentsActionDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let migrated = 0;
      for (const sid of dto.student_ids) {
        await query(`UPDATE student SET status = 'passed_out' WHERE id = $1`, [Number(sid)]);
        await query(`UPDATE student_enrollment SET status = 'completed' WHERE student_id = $1 AND status = 'active'`, [
          Number(sid),
        ]);
        await query(
          `INSERT INTO alumnus (student_id) VALUES ($1) ON CONFLICT (student_id) DO NOTHING`,
          [Number(sid)]
        );
        await query(
          `INSERT INTO student_status_history (student_id, change_kind, from_value, to_value, reason, changed_by)
           VALUES ($1, 'migrated_to_alumni', '{"status":"active"}'::jsonb, '{"status":"passed_out"}'::jsonb, $2, $3)`,
          [Number(sid), dto.reason || 'Graduated and migrated to Alumni module', user?.userId ? Number(user.userId) : null]
        );
        migrated++;
      }
      return { migrated };
    });
  }

  // Subgroups & Subgroup Members (student_subgroup, student_subgroup_member)
  async listSubgroups(params: { section_id?: string; search?: string }) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT sg.*, sec.name AS section_name, p.code AS program_code, p.name AS program_name,
                (SELECT COUNT(*) FROM student_subgroup_member sgm WHERE sgm.subgroup_id = sg.id) AS member_count
         FROM student_subgroup sg
         JOIN section sec ON sec.id = sg.section_id
         JOIN batch b ON b.id = sec.batch_id
         JOIN program p ON p.id = b.program_id
         WHERE ($1::bigint IS NULL OR sg.section_id = $1)
           AND ($2::text IS NULL OR sg.name ILIKE '%' || $2 || '%')
         ORDER BY sg.id DESC`,
        [params.section_id && params.section_id !== 'all' ? Number(params.section_id) : null, params.search || null]
      );
      return res.rows.map((r: any) => ({ ...r, member_count: Number(r.member_count || 0) }));
    });
  }

  async getSubgroup(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT * FROM student_subgroup WHERE id = $1`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Subgroup Not Found', code: 'SUBGROUP_NOT_FOUND', message: `Subgroup '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const members = await query(
        `SELECT sgm.subgroup_id, sgm.student_id, s.admission_no, s.roll_no,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS student_name
         FROM student_subgroup_member sgm
         JOIN student s ON s.id = sgm.student_id
         JOIN person p ON p.id = s.person_id
         WHERE sgm.subgroup_id = $1
         ORDER BY s.roll_no ASC NULLS LAST, s.admission_no ASC`,
        [Number(id)]
      );
      return { ...res.rows[0], members: members.rows };
    });
  }

  async createSubgroup(dto: CreateSubgroupDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO student_subgroup (section_id, name, kind, is_active)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [Number(dto.section_id), dto.name.trim(), dto.kind || 'practical', dto.is_active ?? true]
      );
      return res.rows[0];
    });
  }

  async updateSubgroup(id: string, dto: UpdateSubgroupDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE student_subgroup
         SET name = COALESCE($1, name),
             kind = COALESCE($2, kind),
             is_active = COALESCE($3, is_active)
         WHERE id = $4
         RETURNING *`,
        [dto.name ?? null, dto.kind ?? null, dto.is_active ?? null, Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Subgroup Not Found', code: 'SUBGROUP_NOT_FOUND', message: `Subgroup '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteSubgroup(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM student_subgroup WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Subgroup Not Found', code: 'SUBGROUP_NOT_FOUND', message: `Subgroup '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async assignSubgroupMembers(subgroupId: string, dto: AssignSubgroupStudentsDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const sg = await query(`SELECT id FROM student_subgroup WHERE id = $1`, [Number(subgroupId)]);
      if (sg.rows.length === 0) {
        throw new HttpException(
          { title: 'Subgroup Not Found', code: 'SUBGROUP_NOT_FOUND', message: 'Subgroup not found' },
          HttpStatus.NOT_FOUND
        );
      }
      let assigned = 0;
      for (const sid of dto.student_ids) {
        await query(
          `INSERT INTO student_subgroup_member (subgroup_id, student_id)
           VALUES ($1, $2)
           ON CONFLICT (subgroup_id, student_id) DO NOTHING`,
          [Number(subgroupId), Number(sid)]
        );
        assigned++;
      }
      return { subgroup_id: subgroupId, assigned };
    });
  }

  async removeSubgroupMember(subgroupId: string, studentId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM student_subgroup_member WHERE subgroup_id = $1 AND student_id = $2`, [
        Number(subgroupId),
        Number(studentId),
      ]);
      return { deleted: true, subgroup_id: subgroupId, student_id: studentId };
    });
  }

  async exportSubgroups(sectionId?: string, user?: any) {
    const rows = await this.listSubgroups({ section_id: sectionId });
    const headers = ['id', 'program_code', 'section_name', 'name', 'kind', 'member_count', 'is_active'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(query, 'subgroups', 'csv', { section_id: sectionId }, Buffer.from(csv, 'utf8'), user?.userId);
      return { export_job_id: exp.jobId, csv };
    });
  }

  // Student Status History CRUD & Export
  async listStatusHistory(params: { student_id?: string; change_kind?: string; page?: number; limit?: number }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? params.limit : 50;
    const offset = (page - 1) * limit;
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT h.*, s.admission_no, p.first_name || ' ' || COALESCE(p.last_name, '') AS student_name
         FROM student_status_history h
         JOIN student s ON s.id = h.student_id
         JOIN person p ON p.id = s.person_id
         WHERE ($1::bigint IS NULL OR h.student_id = $1)
           AND ($2::text IS NULL OR h.change_kind = $2)
         ORDER BY h.changed_at DESC, h.id DESC
         LIMIT $3 OFFSET $4`,
        [
          params.student_id ? Number(params.student_id) : null,
          params.change_kind && params.change_kind !== 'all' ? params.change_kind : null,
          limit,
          offset,
        ]
      );
      return res.rows.map((r: any) => ({ ...r, changed_at_ist: this.formatIstDateTime(r.changed_at) }));
    });
  }

  async exportStatusHistory(studentId?: string, user?: any) {
    const rows = await this.listStatusHistory({ student_id: studentId, limit: 500 });
    const headers = ['id', 'admission_no', 'student_name', 'change_kind', 'reason', 'changed_at_ist'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(query, 'student_status_history', 'csv', { student_id: studentId }, Buffer.from(csv, 'utf8'), user?.userId);
      return { export_job_id: exp.jobId, csv };
    });
  }

  // =========================================================================
  // 4. YEAR-WISE INTAKE CAPACITY (intake_capacity)
  // =========================================================================

  async listIntakeCapacities(params: { academic_year_id?: string; program_id?: string }) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT ic.id, ic.academic_year_id, ic.program_id, ic.category_id, ic.seats, ic.allow_override,
                ay.label AS academic_year_label,
                p.code AS program_code, p.name AS program_name, p.sanctioned_intake,
                d.name AS department_name,
                lv.label AS category_label
         FROM intake_capacity ic
         JOIN academic_year ay ON ay.id = ic.academic_year_id
         JOIN program p ON p.id = ic.program_id
         JOIN department d ON d.id = p.department_id
         LEFT JOIN lookup_value lv ON lv.id = ic.category_id
         WHERE ($1::bigint IS NULL OR ic.academic_year_id = $1)
           AND ($2::bigint IS NULL OR ic.program_id = $2)
         ORDER BY ay.starts_on DESC, p.code ASC, (ic.category_id IS NULL) DESC, lv.label ASC`,
        [
          params.academic_year_id && params.academic_year_id !== 'all' ? Number(params.academic_year_id) : null,
          params.program_id && params.program_id !== 'all' ? Number(params.program_id) : null,
        ]
      );

      const enriched = [];
      for (const row of res.rows) {
        const admitted = await this.countAdmittedForIntakeInTx(
          query,
          Number(row.program_id),
          Number(row.academic_year_id),
          row.category_id ? Number(row.category_id) : null
        );
        const seats = Number(row.seats);
        enriched.push({
          ...row,
          id: String(row.id),
          seats,
          admitted_count: admitted,
          remaining_seats: Math.max(0, seats - admitted),
          fill_pct: seats > 0 ? Number(((admitted / seats) * 100).toFixed(1)) : 0,
        });
      }
      return enriched;
    });
  }

  async getIntakeCapacity(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT * FROM intake_capacity WHERE id = $1`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Intake Record Not Found', code: 'INTAKE_NOT_FOUND', message: `Intake capacity '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createIntakeCapacity(dto: CreateIntakeCapacityDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const catId = dto.category_id ? Number(dto.category_id) : null;
      const existing = await query(
        `SELECT id FROM intake_capacity
         WHERE academic_year_id = $1 AND program_id = $2 AND (category_id IS NOT DISTINCT FROM $3)
         LIMIT 1`,
        [Number(dto.academic_year_id), Number(dto.program_id), catId]
      );
      if (existing.rows.length > 0) {
        const upd = await query(
          `UPDATE intake_capacity
           SET seats = $1, allow_override = $2
           WHERE id = $3
           RETURNING *`,
          [dto.seats, Boolean(dto.allow_override ?? false), existing.rows[0].id]
        );
        return upd.rows[0];
      }
      const ins = await query(
        `INSERT INTO intake_capacity (academic_year_id, program_id, category_id, seats, allow_override)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [Number(dto.academic_year_id), Number(dto.program_id), catId, dto.seats, Boolean(dto.allow_override ?? false)]
      );
      return ins.rows[0];
    });
  }

  async updateIntakeCapacity(id: string, dto: UpdateIntakeCapacityDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE intake_capacity
         SET seats = COALESCE($1, seats),
             allow_override = COALESCE($2, allow_override)
         WHERE id = $3
         RETURNING *`,
        [dto.seats ?? null, dto.allow_override ?? null, Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Intake Record Not Found', code: 'INTAKE_NOT_FOUND', message: `Intake capacity '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteIntakeCapacity(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM intake_capacity WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Intake Record Not Found', code: 'INTAKE_NOT_FOUND', message: `Intake capacity '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportIntakeCapacities(academicYearId?: string, user?: any) {
    const rows = await this.listIntakeCapacities({ academic_year_id: academicYearId });
    const headers = ['id', 'academic_year_label', 'program_code', 'program_name', 'category_label', 'seats', 'admitted_count', 'remaining_seats', 'fill_pct', 'allow_override'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(query, 'intake_capacity', 'csv', { academic_year_id: academicYearId }, Buffer.from(csv, 'utf8'), user?.userId);
      return { export_job_id: exp.jobId, csv };
    });
  }
}
