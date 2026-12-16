import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  CreateFormsCategoryDto,
  UpdateFormsCategoryDto,
  ImportFormsCsvDto,
  CreateFormBuilderDefinitionDto,
  UpdateFormBuilderDefinitionDto,
  CreateLearnerFormAssignmentDto,
  UpdateLearnerFormAssignmentDto,
  SendFormOtpDto,
  VerifyFormOtpDto,
  SubmitFormResponseDto,
  ReviewFormResponseDto,
  UpdateFormsPrintTemplateDto,
} from './dto/forms.dto.js';

export const ALLOWED_FORM_FIELD_TYPES = [
  'text',
  'textarea',
  'number',
  'decimal',
  'date',
  'datetime',
  'select',
  'multiselect',
  'checkbox',
  'radio',
  'email',
  'phone',
  'url',
  'file',
] as const;

export const ALLOWED_VISIBILITY_OPERATORS = [
  'equals',
  'not_equals',
  'in',
  'not_empty',
  'greater_than',
] as const;

export interface ConditionalVisibilityRule {
  depends_on: string;
  operator: (typeof ALLOWED_VISIBILITY_OPERATORS)[number];
  value?: any;
}

@Injectable()
export class FormsService {
  constructor(private tenantDb: TenantDbService) {}

  // =========================================================================
  // HELPERS: IST DATE/TIME, DECIMAL MATH, CSV, QR SVG, WORKER PDF & AUDIT LOG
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
          message: `${fieldName} must be a valid non-negative decimal with up to 2 decimal places`,
        },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.paiseToRupees(this.toPaise(trimmed));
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
        } else if (ch === ',' && !inQuotes) {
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

  public generateQrSvg(targetUrl: string): string {
    const hash = crypto.createHash('sha256').update(targetUrl).digest();
    const cells: string[] = [];
    for (let r = 0; r < 13; r++) {
      for (let c = 0; c < 13; c++) {
        const isFinder = (r < 3 && c < 3) || (r < 3 && c > 9) || (r > 9 && c < 3);
        const bit = (hash[(r * 13 + c) % hash.length] >> (c % 8)) & 1;
        if (isFinder || bit === 1) {
          cells.push(`<rect x="${14 + c * 11}" y="${14 + r * 11}" width="9" height="9" fill="#23362F"/>`);
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 172 172" width="172" height="172"><rect width="172" height="172" fill="#FFFFFF" stroke="#D5DBD7"/>${cells.join('')}</svg>`;
  }

  public buildValidPdfBuffer(renderedHtml: string, orientation: string = 'portrait'): Buffer {
    const plainText = (renderedHtml || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800)
      .replace(/[()\\]/g, '');

    const streamContent = `BT /F1 10 Tf 36 760 Td (${plainText || 'Campus ERP Forms Document'}) Tj ET`;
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

  public async recordExportJobInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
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
        `exports/forms/${Date.now()}_${reportCode}.${format}`,
        `${reportCode}.${format}`,
        mime,
        contentBuffer.byteLength,
        actorUserId ? Number(actorUserId) : null,
      ]
    );

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('forms', $1, $2, $3::jsonb, 'done', $4, $5)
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
    query: (sql: string, params?: any[]) => Promise<any>,
    entity: string,
    totalRows: number,
    okRows: number,
    errors: Array<{ row: number; field: string; value: string; message: string }>,
    actorUserId?: string
  ): Promise<string> {
    const res = await query(
      `INSERT INTO import_job (
         module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at
       )
       VALUES ('forms', $1, 'insert', 'done', $2, $3, $4, $5::jsonb, $6, now())
       RETURNING id`,
      [
        entity,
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

  public async renderFormsDocumentInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    opts: {
      templateId?: string | number | null;
      reportCode: string;
      mergeVars: Record<string, string>;
      actorUserId?: string;
    }
  ) {
    const instRes = await query(
      `SELECT i.name AS institute_name, ip.short_name, ip.institute_code
       FROM institution i
       LEFT JOIN institution_profile ip ON ip.institution_id = i.id
       LIMIT 1`
    );
    const inst = instRes.rows[0] || {};

    let tmpl: any = null;
    if (opts.templateId) {
      const r = await query(`SELECT * FROM document_template WHERE id = $1 LIMIT 1`, [Number(opts.templateId)]);
      tmpl = r.rows[0] || null;
    }
    if (!tmpl) {
      const r = await query(
        `SELECT * FROM document_template
         WHERE module_code = 'forms' AND is_active = true
         ORDER BY is_default DESC, id ASC LIMIT 1`
      );
      tmpl = r.rows[0] || null;
    }
    if (!tmpl) {
      const ins = await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
         )
         VALUES (
           'forms', 'other', 'Default Campus ERP Form & QR Print Template',
           'A4', 'portrait',
           '<div><h2>{{form_title}}</h2><p>Category: {{category_name}} | Audience: {{audience}}</p>{{content_html}}</div>',
           jsonb_build_object(
             'header_html', '<header><h2>{{institute_name}}</h2><p>{{institute_code}} | Forms Builder</p></header>',
             'footer_html', '<footer>Generated by Campus ERP Forms</footer>'
           ),
           true,
           ARRAY['institute_name', 'institute_code', 'form_title', 'category_name', 'audience', 'generated_at', 'content_html']
         )
         RETURNING *`
      );
      tmpl = ins.rows[0];
    }

    const headerHtml = tmpl.layout?.header_html || '<header><h2>{{institute_name}}</h2></header>';
    const bodyHtml = tmpl.body_html || '<div>{{content_html}}</div>';
    const footerHtml = tmpl.layout?.footer_html || '<footer>Campus ERP Forms</footer>';
    const orientation = tmpl.orientation || 'portrait';

    const vars: Record<string, string> = {
      institute_name: inst.institute_name || 'Campus ERP Institution',
      institute_code: inst.institute_code || inst.short_name || 'CAMPUS',
      generated_at: this.formatIstDateTime(new Date()) || '',
      form_title: 'Forms Register',
      category_name: 'General',
      audience: 'public',
      ...opts.mergeVars,
    };

    let renderedHtml = `<div class="forms-pdf-doc">${headerHtml}${bodyHtml}${footerHtml}</div>`;
    for (const [k, v] of Object.entries(vars)) {
      renderedHtml = renderedHtml.split(`{{${k}}}`).join(v ?? '');
    }

    const pdfBuf = this.buildValidPdfBuffer(renderedHtml, orientation);
    const exp = await this.recordExportJobInTx(
      query,
      opts.reportCode,
      'pdf',
      { template_id: tmpl.id },
      pdfBuf,
      opts.actorUserId
    );

    return {
      templateId: String(tmpl.id),
      templateName: tmpl.name,
      exportJobId: exp.jobId,
      fileId: exp.fileId,
      renderedHtml,
      pdfBase64: pdfBuf.toString('base64'),
      byteLength: pdfBuf.byteLength,
      orientation,
    };
  }

  // =========================================================================
  // BUSINESS RULE 2: JSON SCHEMA VALIDATION (SECTIONS, FIELD TYPES, VALIDATION, CONDITIONAL VISIBILITY)
  // =========================================================================

  public validateAndNormalizeSchema(rawSchema: Record<string, any>): Record<string, any> {
    if (!rawSchema || typeof rawSchema !== 'object') {
      throw new HttpException(
        {
          title: 'Invalid Form Schema',
          code: 'INVALID_FORM_SCHEMA',
          message: 'Form schema must be a JSON object with sections and fields',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    let sectionsInput: any[] = [];
    if (Array.isArray(rawSchema.sections)) {
      sectionsInput = rawSchema.sections;
    } else if (Array.isArray(rawSchema.fields)) {
      // Allow normalizing flat field list into a single section if provided
      sectionsInput = [
        {
          id: 'sec_default',
          title: 'General Details',
          sort_order: 1,
          fields: rawSchema.fields,
        },
      ];
    }

    if (sectionsInput.length === 0) {
      throw new HttpException(
        {
          title: 'Invalid Form Schema',
          code: 'INVALID_FORM_SCHEMA',
          message: 'Form schema must define at least one section containing fields',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const seenFieldKeys = new Set<string>();
    const pendingVisibilityRefs: Array<{ owner: string; rule: ConditionalVisibilityRule }> = [];

    const normalizedSections = sectionsInput.map((sec: any, sIdx: number) => {
      if (!sec || typeof sec !== 'object' || !String(sec.title || '').trim()) {
        throw new HttpException(
          {
            title: 'Invalid Form Section',
            code: 'INVALID_FORM_SCHEMA',
            message: `Section at index ${sIdx} must have a non-empty title`,
          },
          HttpStatus.BAD_REQUEST
        );
      }
      if (!Array.isArray(sec.fields) || sec.fields.length === 0) {
        throw new HttpException(
          {
            title: 'Empty Form Section',
            code: 'INVALID_FORM_SCHEMA',
            message: `Section '${sec.title}' must contain at least one field`,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const secId = String(sec.id || `sec_${sIdx + 1}`).trim();
      if (sec.conditional_visibility) {
        this.assertValidVisibilitySyntax(`section:${secId}`, sec.conditional_visibility);
        pendingVisibilityRefs.push({ owner: `section:${secId}`, rule: sec.conditional_visibility });
      }

      const normalizedFields = sec.fields.map((f: any, fIdx: number) => {
        const key = String(f?.key || '').trim();
        const label = String(f?.label || '').trim();
        const fieldType = String(f?.field_type || '').trim();

        if (!key || !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(key)) {
          throw new HttpException(
            {
              title: 'Invalid Field Key',
              code: 'INVALID_FORM_SCHEMA',
              message: `Field #${fIdx + 1} in section '${sec.title}' must have an alphanumeric/underscore key starting with a letter`,
            },
            HttpStatus.BAD_REQUEST
          );
        }
        if (seenFieldKeys.has(key)) {
          throw new HttpException(
            {
              title: 'Duplicate Field Key',
              code: 'INVALID_FORM_SCHEMA',
              message: `Duplicate field key '${key}' in form schema`,
            },
            HttpStatus.BAD_REQUEST
          );
        }
        seenFieldKeys.add(key);

        if (!label) {
          throw new HttpException(
            {
              title: 'Invalid Field Label',
              code: 'INVALID_FORM_SCHEMA',
              message: `Field '${key}' must have a non-empty label`,
            },
            HttpStatus.BAD_REQUEST
          );
        }

        if (!(ALLOWED_FORM_FIELD_TYPES as readonly string[]).includes(fieldType)) {
          throw new HttpException(
            {
              title: 'Unsupported Field Type',
              code: 'INVALID_FORM_SCHEMA',
              message: `Field '${key}' has unsupported field_type '${fieldType}'`,
            },
            HttpStatus.BAD_REQUEST
          );
        }

        if (['select', 'multiselect', 'radio'].includes(fieldType)) {
          if (!Array.isArray(f.options) || f.options.length === 0) {
            throw new HttpException(
              {
                title: 'Field Options Required',
                code: 'INVALID_FORM_SCHEMA',
                message: `Field '${key}' (${fieldType}) requires a non-empty options array`,
              },
              HttpStatus.BAD_REQUEST
            );
          }
        }

        if (f.validation?.pattern) {
          try {
            new RegExp(String(f.validation.pattern));
          } catch {
            throw new HttpException(
              {
                title: 'Invalid Regex Pattern',
                code: 'INVALID_FORM_SCHEMA',
                message: `Field '${key}' has an invalid regex validation pattern`,
              },
              HttpStatus.BAD_REQUEST
            );
          }
        }

        if (f.conditional_visibility) {
          this.assertValidVisibilitySyntax(`field:${key}`, f.conditional_visibility);
          pendingVisibilityRefs.push({ owner: `field:${key}`, rule: f.conditional_visibility });
        }

        return {
          key,
          label,
          field_type: fieldType,
          placeholder: f.placeholder || null,
          help_text: f.help_text || null,
          options: Array.isArray(f.options) ? f.options.map((o: any) => String(o)) : undefined,
          is_required: Boolean(f.is_required ?? false),
          is_active: f.is_active !== false,
          default_value: f.default_value ?? undefined,
          validation: f.validation
            ? {
                min_length: f.validation.min_length !== undefined ? Number(f.validation.min_length) : undefined,
                max_length: f.validation.max_length !== undefined ? Number(f.validation.max_length) : undefined,
                min: f.validation.min !== undefined ? Number(f.validation.min) : undefined,
                max: f.validation.max !== undefined ? Number(f.validation.max) : undefined,
                pattern: f.validation.pattern || undefined,
              }
            : undefined,
          conditional_visibility: f.conditional_visibility || null,
        };
      });

      return {
        id: secId,
        title: String(sec.title).trim(),
        description: sec.description ? String(sec.description).trim() : null,
        sort_order: sec.sort_order !== undefined ? Number(sec.sort_order) : sIdx + 1,
        conditional_visibility: sec.conditional_visibility || null,
        fields: normalizedFields,
      };
    });

    // Verify every conditional_visibility depends_on references an actual field key in this form
    for (const ref of pendingVisibilityRefs) {
      if (!seenFieldKeys.has(ref.rule.depends_on)) {
        throw new HttpException(
          {
            title: 'Invalid Conditional Visibility Dependency',
            code: 'INVALID_FORM_SCHEMA',
            message: `${ref.owner} conditional_visibility depends on unknown field '${ref.rule.depends_on}'`,
          },
          HttpStatus.BAD_REQUEST
        );
      }
    }

    return {
      version: 1,
      description: rawSchema.description || null,
      sections: normalizedSections,
    };
  }

  private assertValidVisibilitySyntax(owner: string, rule: any): void {
    if (!rule || typeof rule !== 'object' || !String(rule.depends_on || '').trim()) {
      throw new HttpException(
        {
          title: 'Invalid Conditional Visibility',
          code: 'INVALID_FORM_SCHEMA',
          message: `${owner} conditional_visibility requires a non-empty depends_on field key`,
        },
        HttpStatus.BAD_REQUEST
      );
    }
    if (!(ALLOWED_VISIBILITY_OPERATORS as readonly string[]).includes(String(rule.operator || ''))) {
      throw new HttpException(
        {
          title: 'Invalid Visibility Operator',
          code: 'INVALID_FORM_SCHEMA',
          message: `${owner} conditional_visibility operator must be one of: ${ALLOWED_VISIBILITY_OPERATORS.join(', ')}`,
        },
        HttpStatus.BAD_REQUEST
      );
    }
  }

  public evaluateConditionalVisibility(
    rule: ConditionalVisibilityRule | null | undefined,
    answers: Record<string, any>
  ): boolean {
    if (!rule || !rule.depends_on) return true;
    const actual = answers[rule.depends_on];

    switch (rule.operator) {
      case 'equals':
        return String(actual ?? '') === String(rule.value ?? '');
      case 'not_equals':
        return String(actual ?? '') !== String(rule.value ?? '');
      case 'in':
        return Array.isArray(rule.value)
          ? rule.value.map((x: any) => String(x)).includes(String(actual ?? ''))
          : false;
      case 'not_empty':
        return actual !== undefined && actual !== null && String(actual).trim().length > 0;
      case 'greater_than': {
        const aNum = Number(actual);
        const targetNum = Number(rule.value);
        return Number.isFinite(aNum) && Number.isFinite(targetNum) && aNum > targetNum;
      }
      default:
        return true;
    }
  }

  public validateAnswersAgainstSchema(
    rawSchema: Record<string, any>,
    rawAnswers: Record<string, any>
  ): Record<string, any> {
    const schema = Array.isArray(rawSchema?.sections)
      ? rawSchema
      : this.validateAndNormalizeSchema(rawSchema);

    const answers = rawAnswers && typeof rawAnswers === 'object' ? rawAnswers : {};
    const sanitized: Record<string, any> = {};
    const fieldErrors: Array<{ key: string; label: string; message: string }> = [];

    for (const sec of schema.sections || []) {
      const sectionVisible = this.evaluateConditionalVisibility(sec.conditional_visibility, answers);
      if (!sectionVisible) {
        continue;
      }

      for (const field of sec.fields || []) {
        if (field.is_active === false) continue;

        const fieldVisible = this.evaluateConditionalVisibility(field.conditional_visibility, answers);
        if (!fieldVisible) {
          continue;
        }

        const val = answers[field.key];
        const isEmpty =
          val === undefined ||
          val === null ||
          (typeof val === 'string' && val.trim() === '') ||
          (Array.isArray(val) && val.length === 0) ||
          (field.field_type === 'checkbox' && field.is_required && val !== true);

        if (isEmpty) {
          if (field.is_required) {
            fieldErrors.push({
              key: field.key,
              label: field.label,
              message: `'${field.label}' is required`,
            });
          }
          continue;
        }

        const valRules = field.validation || {};

        // Type-specific & validation constraint checks
        switch (field.field_type) {
          case 'email': {
            const str = String(val).trim();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str)) {
              fieldErrors.push({ key: field.key, label: field.label, message: `'${field.label}' must be a valid email address` });
            } else {
              sanitized[field.key] = str;
            }
            break;
          }
          case 'phone': {
            const str = String(val).trim();
            if (!/^[+\d][\d\s-]{6,19}$/.test(str)) {
              fieldErrors.push({ key: field.key, label: field.label, message: `'${field.label}' must be a valid phone number` });
            } else {
              sanitized[field.key] = str;
            }
            break;
          }
          case 'url': {
            const str = String(val).trim();
            if (!/^https?:\/\/.+/i.test(str)) {
              fieldErrors.push({ key: field.key, label: field.label, message: `'${field.label}' must be a valid http/https URL` });
            } else {
              sanitized[field.key] = str;
            }
            break;
          }
          case 'number': {
            const num = Number(val);
            if (!Number.isFinite(num)) {
              fieldErrors.push({ key: field.key, label: field.label, message: `'${field.label}' must be a valid number` });
            } else {
              if (valRules.min !== undefined && num < valRules.min) {
                fieldErrors.push({ key: field.key, label: field.label, message: `'${field.label}' must be at least ${valRules.min}` });
              }
              if (valRules.max !== undefined && num > valRules.max) {
                fieldErrors.push({ key: field.key, label: field.label, message: `'${field.label}' must be at most ${valRules.max}` });
              }
              sanitized[field.key] = num;
            }
            break;
          }
          case 'decimal': {
            const str = String(val).trim();
            if (!/^-?\d+(\.\d{1,2})?$/.test(str)) {
              fieldErrors.push({
                key: field.key,
                label: field.label,
                message: `'${field.label}' must be a decimal number with up to 2 decimal places`,
              });
            } else {
              const paise = this.toPaise(str);
              if (valRules.min !== undefined && paise < this.toPaise(valRules.min)) {
                fieldErrors.push({ key: field.key, label: field.label, message: `'${field.label}' must be at least ${valRules.min}` });
              }
              if (valRules.max !== undefined && paise > this.toPaise(valRules.max)) {
                fieldErrors.push({ key: field.key, label: field.label, message: `'${field.label}' must be at most ${valRules.max}` });
              }
              sanitized[field.key] = this.paiseToRupees(paise);
            }
            break;
          }
          case 'date': {
            const str = String(val).trim();
            if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
              fieldErrors.push({ key: field.key, label: field.label, message: `'${field.label}' must be a YYYY-MM-DD date` });
            } else {
              sanitized[field.key] = str;
            }
            break;
          }
          case 'select':
          case 'radio': {
            const str = String(val);
            const allowed: string[] = field.options || [];
            if (allowed.length > 0 && !allowed.includes(str)) {
              fieldErrors.push({
                key: field.key,
                label: field.label,
                message: `'${field.label}' must be one of: ${allowed.join(', ')}`,
              });
            } else {
              sanitized[field.key] = str;
            }
            break;
          }
          case 'multiselect': {
            const arr = Array.isArray(val) ? val.map((x) => String(x)) : [String(val)];
            const allowed: string[] = field.options || [];
            const invalid = arr.filter((x) => allowed.length > 0 && !allowed.includes(x));
            if (invalid.length > 0) {
              fieldErrors.push({
                key: field.key,
                label: field.label,
                message: `'${field.label}' contains invalid choice(s): ${invalid.join(', ')}`,
              });
            } else {
              sanitized[field.key] = arr;
            }
            break;
          }
          case 'checkbox': {
            sanitized[field.key] = Boolean(val);
            break;
          }
          default: {
            const str = String(val).trim();
            if (valRules.min_length !== undefined && str.length < valRules.min_length) {
              fieldErrors.push({
                key: field.key,
                label: field.label,
                message: `'${field.label}' must be at least ${valRules.min_length} characters`,
              });
            }
            if (valRules.max_length !== undefined && str.length > valRules.max_length) {
              fieldErrors.push({
                key: field.key,
                label: field.label,
                message: `'${field.label}' cannot exceed ${valRules.max_length} characters`,
              });
            }
            if (valRules.pattern && !new RegExp(valRules.pattern).test(str)) {
              fieldErrors.push({
                key: field.key,
                label: field.label,
                message: `'${field.label}' does not match required format`,
              });
            }
            sanitized[field.key] = str;
            break;
          }
        }
      }
    }

    if (fieldErrors.length > 0) {
      throw new HttpException(
        {
          title: 'Form Validation Failed',
          code: 'FORM_VALIDATION_FAILED',
          message: fieldErrors.map((e) => e.message).join('; '),
          field_errors: fieldErrors,
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return sanitized;
  }

  // =========================================================================
  // 1. OVERVIEW & OPTIONS
  // =========================================================================

  async getOverview() {
    return this.tenantDb.execute(async ({ query }) => {
      const statsRes = await query(
        `SELECT
           (SELECT COUNT(*) FROM form_category) AS total_categories,
           (SELECT COUNT(*) FROM form_category WHERE is_active = true) AS active_categories,
           (SELECT COUNT(*) FROM form_definition WHERE purpose <> 'admission_enquiry' AND audience = 'public') AS public_forms,
           (SELECT COUNT(*) FROM form_definition WHERE purpose <> 'admission_enquiry' AND audience = 'students') AS learner_forms,
           (SELECT COUNT(*) FROM form_assignment fa JOIN form_definition fd ON fd.id = fa.form_id WHERE fd.purpose <> 'admission_enquiry') AS total_assignments,
           (SELECT COUNT(*) FROM form_response fr JOIN form_definition fd ON fd.id = fr.form_id WHERE fd.purpose <> 'admission_enquiry') AS total_responses`
      );
      const [sections, students, academicYears, templates] = await Promise.all([
        query(
          `SELECT sec.id, sec.name, p.code AS program_code, p.name AS program_name, t.name AS term_name
           FROM section sec
           JOIN batch b ON b.id = sec.batch_id
           JOIN program p ON p.id = b.program_id
           JOIN term t ON t.id = sec.term_id
           ORDER BY p.code ASC, sec.name ASC`
        ),
        query(
          `SELECT s.id, s.admission_no, p.first_name || ' ' || COALESCE(p.last_name, '') AS full_name
           FROM student s JOIN person p ON p.id = s.person_id
           WHERE s.status = 'active'
           ORDER BY s.admission_no ASC LIMIT 200`
        ),
        query(`SELECT id, label, is_current FROM academic_year ORDER BY starts_on DESC`),
        query(`SELECT id, kind, name, orientation, is_default FROM document_template WHERE module_code = 'forms' ORDER BY id ASC`),
      ]);

      const s = statsRes.rows[0] || {};
      return {
        kpis: {
          total_categories: Number(s.total_categories || 0),
          active_categories: Number(s.active_categories || 0),
          public_forms: Number(s.public_forms || 0),
          learner_forms: Number(s.learner_forms || 0),
          total_assignments: Number(s.total_assignments || 0),
          total_responses: Number(s.total_responses || 0),
        },
        options: {
          sections: sections.rows,
          students: students.rows,
          academicYears: academicYears.rows,
          printTemplates: templates.rows,
          fieldTypes: ALLOWED_FORM_FIELD_TYPES,
          visibilityOperators: ALLOWED_VISIBILITY_OPERATORS,
        },
      };
    });
  }

  // =========================================================================
  // 2. CATEGORY MANAGEMENT (form_category — CRUD, IMPORT, EXPORT)
  // =========================================================================

  async listCategories(params: {
    search?: string;
    audience?: string;
    is_active?: string;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    limit?: number;
  }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? Math.min(params.limit, 500) : 25;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      name: 'fc.name',
      audience: 'fc.audience',
      id: 'fc.id',
    };
    const sortCol = allowedSort[params.sortBy || 'name'] || 'fc.name';
    const sortDir = params.sortDir?.toLowerCase() === 'desc' ? 'DESC' : 'ASC';

    return this.tenantDb.execute(async ({ query }) => {
      const isAct =
        params.is_active === 'true' ? true : params.is_active === 'false' ? false : null;
      const aud = params.audience && params.audience !== 'all' ? params.audience : null;
      const srch = params.search?.trim() || null;

      const countRes = await query(
        `SELECT COUNT(*)
         FROM form_category fc
         WHERE ($1::text IS NULL OR fc.audience = $1)
           AND ($2::boolean IS NULL OR fc.is_active = $2)
           AND ($3::text IS NULL OR fc.name ILIKE '%' || $3 || '%')`,
        [aud, isAct, srch]
      );
      const total = Number(countRes.rows[0]?.count || 0);

      const res = await query(
        `SELECT fc.*,
                (SELECT COUNT(*) FROM form_definition fd WHERE fd.category_id = fc.id) AS form_count,
                (SELECT COUNT(*) FROM form_response fr JOIN form_definition fd ON fd.id = fr.form_id WHERE fd.category_id = fc.id) AS response_count
         FROM form_category fc
         WHERE ($1::text IS NULL OR fc.audience = $1)
           AND ($2::boolean IS NULL OR fc.is_active = $2)
           AND ($3::text IS NULL OR fc.name ILIKE '%' || $3 || '%')
         ORDER BY ${sortCol} ${sortDir}, fc.id DESC
         LIMIT $4 OFFSET $5`,
        [aud, isAct, srch, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          form_count: Number(r.form_count || 0),
          response_count: Number(r.response_count || 0),
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async getCategory(id: string): Promise<Record<string, any>> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT fc.*,
                (SELECT COUNT(*) FROM form_definition fd WHERE fd.category_id = fc.id) AS form_count
         FROM form_category fc
         WHERE fc.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Category Not Found', code: 'FORM_CATEGORY_NOT_FOUND', message: `Category '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return {
        ...res.rows[0],
        id: String(res.rows[0].id),
        form_count: Number(res.rows[0].form_count || 0),
      };
    });
  }

  async createCategory(dto: CreateFormsCategoryDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO form_category (name, audience, is_active)
         VALUES ($1, $2, $3)
         ON CONFLICT (institution_id, name)
         DO UPDATE SET audience = EXCLUDED.audience, is_active = EXCLUDED.is_active
         RETURNING *`,
        [dto.name.trim(), dto.audience || 'public', dto.is_active ?? true]
      );
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async updateCategory(id: string, dto: UpdateFormsCategoryDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE form_category
         SET name = COALESCE($1, name),
             audience = COALESCE($2, audience),
             is_active = COALESCE($3, is_active)
         WHERE id = $4
         RETURNING *`,
        [dto.name?.trim() ?? null, dto.audience ?? null, dto.is_active ?? null, Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Category Not Found', code: 'FORM_CATEGORY_NOT_FOUND', message: `Category '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async deleteCategory(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const linked = await query(`SELECT 1 FROM form_definition WHERE category_id = $1 LIMIT 1`, [Number(id)]);
      if (linked.rows.length > 0) {
        const deact = await query(
          `UPDATE form_category SET is_active = false WHERE id = $1 RETURNING *`,
          [Number(id)]
        );
        if (deact.rows.length === 0) {
          throw new HttpException(
            { title: 'Category Not Found', code: 'FORM_CATEGORY_NOT_FOUND', message: `Category '${id}' not found` },
            HttpStatus.NOT_FOUND
          );
        }
        return { deactivated: true, id, category: deact.rows[0] };
      }
      const del = await query(`DELETE FROM form_category WHERE id = $1 RETURNING id`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Category Not Found', code: 'FORM_CATEGORY_NOT_FOUND', message: `Category '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  getCategoryImportTemplate(): string {
    return [
      'name,audience,is_active',
      'Public Alumni & Visitor Feedback,public,true',
      'Learner Course Exit Surveys,learner,true',
    ].join('\n');
  }

  async importCategories(dto: ImportFormsCsvDto, user: any) {
    const rows = this.parseCsvToObjects(dto.csvContent);
    const errors: Array<{ row: number; field: string; value: string; message: string }> = [];
    let okRows = 0;

    return this.tenantDb.execute(async ({ query }) => {
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNum = i + 2;
        const name = (r.name || '').trim();
        const audience = (r.audience || 'public').trim();
        const isActive = (r.is_active || 'true').trim().toLowerCase() !== 'false';

        if (!name) {
          errors.push({ row: rowNum, field: 'name', value: '', message: 'Category name is required' });
          continue;
        }
        if (!['public', 'learner', 'employee', 'any'].includes(audience)) {
          errors.push({
            row: rowNum,
            field: 'audience',
            value: audience,
            message: 'audience must be one of: public, learner, employee, any',
          });
          continue;
        }

        await query(
          `INSERT INTO form_category (name, audience, is_active)
           VALUES ($1, $2, $3)
           ON CONFLICT (institution_id, name)
           DO UPDATE SET audience = EXCLUDED.audience, is_active = EXCLUDED.is_active`,
          [name, audience, isActive]
        );
        okRows++;
      }

      const jobId = await this.recordImportJobInTx(
        query,
        'form_category',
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
      };
    });
  }

  async exportCategories(filters: Record<string, any>, user: any) {
    const list = await this.listCategories({ ...filters, page: 1, limit: 500 });
    const headers = ['id', 'name', 'audience', 'form_count', 'response_count', 'is_active'];
    const lines = [headers.join(',')];
    for (const r of list.data) {
      lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'form_categories',
        'csv',
        filters,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { export_job_id: exp.jobId, total: list.total, csv };
    });
  }

  // =========================================================================
  // 3. PUBLIC FORMS & LEARNER FORMS (form_definition — BUSINESS RULES 1 & 2)
  // =========================================================================

  async listFormDefinitions(
    params: {
      search?: string;
      audience?: string;
      category_id?: string;
      status?: string;
      is_active?: string;
      sortBy?: string;
      sortDir?: string;
      page?: number;
      limit?: number;
    },
    host: string
  ) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? Math.min(params.limit, 500) : 25;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      title: 'fd.title',
      status: 'fd.status',
      id: 'fd.id',
    };
    const sortCol = allowedSort[params.sortBy || 'id'] || 'fd.id';
    const sortDir = params.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    return this.tenantDb.execute(async ({ query }) => {
      const aud = params.audience && params.audience !== 'all' ? params.audience : null;
      const catId = params.category_id && params.category_id !== 'all' ? Number(params.category_id) : null;
      const st = params.status && params.status !== 'all' ? params.status : null;
      const isAct =
        params.is_active === 'true' ? true : params.is_active === 'false' ? false : null;
      const srch = params.search?.trim() || null;

      const countRes = await query(
        `SELECT COUNT(*)
         FROM form_definition fd
         WHERE fd.purpose <> 'admission_enquiry'
           AND ($1::text IS NULL OR fd.audience = $1)
           AND ($2::bigint IS NULL OR fd.category_id = $2)
           AND ($3::text IS NULL OR fd.status = $3)
           AND ($4::boolean IS NULL OR fd.is_active = $4)
           AND ($5::text IS NULL OR fd.title ILIKE '%' || $5 || '%' OR COALESCE(fd.public_slug, '') ILIKE '%' || $5 || '%')`,
        [aud, catId, st, isAct, srch]
      );
      const total = Number(countRes.rows[0]?.count || 0);

      const res = await query(
        `SELECT fd.*,
                fc.name AS category_name,
                ay.label AS academic_year_label,
                (SELECT COUNT(*) FROM form_response fr WHERE fr.form_id = fd.id) AS response_count,
                (SELECT COUNT(*) FROM form_assignment fa WHERE fa.form_id = fd.id) AS assignment_count
         FROM form_definition fd
         LEFT JOIN form_category fc ON fc.id = fd.category_id
         LEFT JOIN academic_year ay ON ay.id = fd.academic_year_id
         WHERE fd.purpose <> 'admission_enquiry'
           AND ($1::text IS NULL OR fd.audience = $1)
           AND ($2::bigint IS NULL OR fd.category_id = $2)
           AND ($3::text IS NULL OR fd.status = $3)
           AND ($4::boolean IS NULL OR fd.is_active = $4)
           AND ($5::text IS NULL OR fd.title ILIKE '%' || $5 || '%' OR COALESCE(fd.public_slug, '') ILIKE '%' || $5 || '%')
         ORDER BY ${sortCol} ${sortDir}, fd.id DESC
         LIMIT $6 OFFSET $7`,
        [aud, catId, st, isAct, srch, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => {
          const isPublic = r.audience === 'public';
          const publicUrl = isPublic && r.public_slug ? `http://${host}/public/forms/${r.public_slug}` : null;
          return {
            ...r,
            id: String(r.id),
            response_count: Number(r.response_count || 0),
            assignment_count: Number(r.assignment_count || 0),
            section_count: Array.isArray(r.schema?.sections) ? r.schema.sections.length : 1,
            public_url: publicUrl,
            qr_svg: publicUrl ? this.generateQrSvg(publicUrl) : null,
            requires_sign_in: !isPublic,
          };
        }),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async getFormDefinition(id: string, host: string): Promise<Record<string, any>> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT fd.*, fc.name AS category_name, ay.label AS academic_year_label,
                (SELECT COUNT(*) FROM form_response fr WHERE fr.form_id = fd.id) AS response_count
         FROM form_definition fd
         LEFT JOIN form_category fc ON fc.id = fd.category_id
         LEFT JOIN academic_year ay ON ay.id = fd.academic_year_id
         WHERE fd.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Form Not Found', code: 'FORM_NOT_FOUND', message: `Form '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const row = res.rows[0];
      const isPublic = row.audience === 'public';
      const publicUrl = isPublic && row.public_slug ? `http://${host}/public/forms/${row.public_slug}` : null;

      return {
        ...row,
        id: String(row.id),
        response_count: Number(row.response_count || 0),
        public_url: publicUrl,
        qr_svg: publicUrl ? this.generateQrSvg(publicUrl) : null,
        requires_sign_in: !isPublic,
      };
    });
  }

  async createFormDefinition(dto: CreateFormBuilderDefinitionDto, host: string) {
    // Business Rule 2: Validate structured JSON schema (sections, field types, validation, conditional visibility)
    const normalizedSchema = this.validateAndNormalizeSchema(dto.schema);

    const feeFormatted =
      dto.fee_amount !== undefined && dto.fee_amount !== ''
        ? this.validateDecimalRupees(dto.fee_amount, 'fee_amount')
        : null;

    // Business Rule 1: A public form gets a slug and QR code; learner forms get NO public slug (sign-in required)
    let publicSlug: string | null = null;
    if (dto.audience === 'public') {
      const slugSeed = (dto.public_slug || dto.title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 44);
      publicSlug = dto.public_slug
        ? slugSeed
        : `${slugSeed || 'public-form'}-${crypto.randomBytes(3).toString('hex')}`;
    }

    return this.tenantDb.execute(async ({ query }) => {
      if (publicSlug) {
        const clash = await query(`SELECT 1 FROM form_definition WHERE public_slug = $1 LIMIT 1`, [publicSlug]);
        if (clash.rows.length > 0) {
          publicSlug = `${publicSlug}-${crypto.randomBytes(2).toString('hex')}`;
        }
      }

      const progIds = dto.program_ids ? dto.program_ids.map((p) => Number(p)) : null;
      const res = await query(
        `INSERT INTO form_definition (
           purpose, category, title, audience, schema, require_otp, public_slug, status,
           category_id, program_ids, academic_year_id, fee_amount, confirmation_message,
           header_template_id, is_active
         )
         VALUES (
           $1, $2, $3, $4, $5::jsonb, $6, $7, $8,
           $9, $10::bigint[], $11, $12::numeric(12,2), $13,
           $14, $15
         )
         RETURNING *`,
        [
          dto.purpose || 'generic',
          dto.category || null,
          dto.title.trim(),
          dto.audience,
          JSON.stringify(normalizedSchema),
          dto.audience === 'public' ? Boolean(dto.require_otp ?? false) : false,
          publicSlug,
          dto.status || 'open',
          dto.category_id ? Number(dto.category_id) : null,
          progIds,
          dto.academic_year_id ? Number(dto.academic_year_id) : null,
          feeFormatted,
          dto.confirmation_message || 'Thank you! Your response has been recorded.',
          dto.header_template_id ? Number(dto.header_template_id) : null,
          dto.is_active ?? true,
        ]
      );

      const created = res.rows[0];
      const publicUrl =
        created.audience === 'public' && created.public_slug
          ? `http://${host}/public/forms/${created.public_slug}`
          : null;

      return {
        ...created,
        id: String(created.id),
        public_url: publicUrl,
        qr_svg: publicUrl ? this.generateQrSvg(publicUrl) : null,
        requires_sign_in: created.audience !== 'public',
      };
    });
  }

  async updateFormDefinition(id: string, dto: UpdateFormBuilderDefinitionDto, host: string) {
    const normalizedSchema = dto.schema ? this.validateAndNormalizeSchema(dto.schema) : null;
    const feeFormatted =
      dto.fee_amount !== undefined && dto.fee_amount !== null && dto.fee_amount !== ''
        ? this.validateDecimalRupees(dto.fee_amount, 'fee_amount')
        : null;

    const cur = await this.getFormDefinition(id, host);

    return this.tenantDb.execute(async ({ query }) => {
      const nextAudience = dto.audience || cur.audience;

      let nextSlug: string | null = cur.public_slug;
      if (nextAudience === 'public') {
        if (dto.public_slug) {
          nextSlug = dto.public_slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
        } else if (!nextSlug) {
          const base = (dto.title || cur.title)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 44);
          nextSlug = `${base}-${crypto.randomBytes(3).toString('hex')}`;
        }
      } else {
        // Learner/Employee forms strictly clear public_slug so they cannot be accessed publicly
        nextSlug = null;
      }

      const progIds = dto.program_ids ? dto.program_ids.map((x) => Number(x)) : null;

      const res = await query(
        `UPDATE form_definition
         SET title = COALESCE($1, title),
             audience = $2,
             category = COALESCE($3, category),
             category_id = CASE WHEN $4::boolean THEN $5 ELSE category_id END,
             schema = COALESCE($6::jsonb, schema),
             require_otp = COALESCE($7, require_otp),
             public_slug = $8,
             status = COALESCE($9, status),
             program_ids = COALESCE($10::bigint[], program_ids),
             academic_year_id = CASE WHEN $11::boolean THEN $12 ELSE academic_year_id END,
             fee_amount = COALESCE($13::numeric(12,2), fee_amount),
             confirmation_message = COALESCE($14, confirmation_message),
             header_template_id = CASE WHEN $15::boolean THEN $16 ELSE header_template_id END,
             is_active = COALESCE($17, is_active)
         WHERE id = $18
         RETURNING *`,
        [
          dto.title?.trim() ?? null,
          nextAudience,
          dto.category ?? null,
          dto.category_id !== undefined,
          dto.category_id ? Number(dto.category_id) : null,
          normalizedSchema ? JSON.stringify(normalizedSchema) : null,
          dto.require_otp ?? null,
          nextSlug,
          dto.status ?? null,
          progIds,
          dto.academic_year_id !== undefined,
          dto.academic_year_id ? Number(dto.academic_year_id) : null,
          feeFormatted,
          dto.confirmation_message ?? null,
          dto.header_template_id !== undefined,
          dto.header_template_id ? Number(dto.header_template_id) : null,
          dto.is_active ?? null,
          Number(id),
        ]
      );

      const upd = res.rows[0];
      const publicUrl =
        upd.audience === 'public' && upd.public_slug ? `http://${host}/public/forms/${upd.public_slug}` : null;

      return {
        ...upd,
        id: String(upd.id),
        public_url: publicUrl,
        qr_svg: publicUrl ? this.generateQrSvg(publicUrl) : null,
        requires_sign_in: upd.audience !== 'public',
      };
    });
  }

  async deleteFormDefinition(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const hasResponses = await query(`SELECT 1 FROM form_response WHERE form_id = $1 LIMIT 1`, [Number(id)]);
      const hasAssigns = await query(`SELECT 1 FROM form_assignment WHERE form_id = $1 LIMIT 1`, [Number(id)]);
      if (hasResponses.rows.length > 0 || hasAssigns.rows.length > 0) {
        const upd = await query(
          `UPDATE form_definition SET is_active = false, status = 'closed' WHERE id = $1 RETURNING *`,
          [Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Form Not Found', code: 'FORM_NOT_FOUND', message: `Form '${id}' not found` },
            HttpStatus.NOT_FOUND
          );
        }
        return { deactivated: true, id, form: upd.rows[0] };
      }
      const del = await query(`DELETE FROM form_definition WHERE id = $1 RETURNING id`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Form Not Found', code: 'FORM_NOT_FOUND', message: `Form '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async getPublicFormQr(id: string, host: string) {
    const form = await this.getFormDefinition(id, host);
    if (form.audience !== 'public' || !form.public_slug) {
      throw new HttpException(
        {
          title: 'Public Form Only',
          code: 'LEARNER_FORM_NO_PUBLIC_SLUG',
          message: 'Learner forms require sign-in and do not expose a public slug or QR code',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    const publicUrl = `http://${host}/public/forms/${form.public_slug}`;
    return {
      form_id: String(form.id),
      title: form.title,
      public_slug: form.public_slug,
      public_url: publicUrl,
      qr_svg: this.generateQrSvg(publicUrl),
    };
  }

  async exportFormDefinitions(filters: Record<string, any>, host: string, user: any) {
    const list = await this.listFormDefinitions({ ...filters, page: 1, limit: 500 }, host);
    const headers = [
      'id',
      'title',
      'audience',
      'category_name',
      'status',
      'public_slug',
      'section_count',
      'response_count',
      'assignment_count',
      'is_active',
    ];
    const lines = [headers.join(',')];
    for (const r of list.data) {
      lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'form_definitions',
        'csv',
        filters,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { export_job_id: exp.jobId, total: list.total, csv };
    });
  }

  async printFormDefinitionPdf(id: string, host: string, user: any) {
    const form = await this.getFormDefinition(id, host);
    const sectionsHtml = (form.schema?.sections || [])
      .map(
        (sec: any) =>
          `<section><h3>${sec.title}</h3><ul>${(sec.fields || [])
            .map((f: any) => `<li><strong>${f.label}</strong> (${f.field_type}${f.is_required ? ' *' : ''})</li>`)
            .join('')}</ul></section>`
      )
      .join('');

    return this.tenantDb.execute(async ({ query }) => {
      return this.renderFormsDocumentInTx(query, {
        templateId: form.header_template_id,
        reportCode: `form_definition_${form.id}`,
        mergeVars: {
          form_title: form.title,
          category_name: form.category_name || 'General',
          audience: form.audience,
          content_html: `${form.public_url ? `<p>Public Link: ${form.public_url}</p>` : '<p>Learner Sign-In Required</p>'}${sectionsHtml}`,
        },
        actorUserId: user?.userId,
      });
    });
  }

  // =========================================================================
  // 4. FORM ASSIGNMENTS (form_assignment — CRUD, IMPORT, EXPORT)
  // =========================================================================

  async listAssignments(params: {
    search?: string;
    form_id?: string;
    section_id?: string;
    student_id?: string;
    page?: number;
    limit?: number;
  }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? Math.min(params.limit, 500) : 25;
    const offset = (page - 1) * limit;

    return this.tenantDb.execute(async ({ query }) => {
      const fId = params.form_id && params.form_id !== 'all' ? Number(params.form_id) : null;
      const secId = params.section_id && params.section_id !== 'all' ? Number(params.section_id) : null;
      const stId = params.student_id && params.student_id !== 'all' ? Number(params.student_id) : null;
      const srch = params.search?.trim() || null;

      const fromSql = `
        FROM form_assignment fa
        JOIN form_definition fd ON fd.id = fa.form_id
        LEFT JOIN student s ON s.id = fa.student_id
        LEFT JOIN person sp ON sp.id = s.person_id
        LEFT JOIN section sec ON sec.id = fa.section_id
      `;
      const whereSql = `
        WHERE fd.purpose <> 'admission_enquiry'
          AND ($1::bigint IS NULL OR fa.form_id = $1)
          AND ($2::bigint IS NULL OR fa.section_id = $2)
          AND ($3::bigint IS NULL OR fa.student_id = $3)
          AND ($4::text IS NULL OR fd.title ILIKE '%' || $4 || '%' OR COALESCE(s.admission_no, '') ILIKE '%' || $4 || '%' OR COALESCE(sec.name, '') ILIKE '%' || $4 || '%')
      `;

      const countRes = await query(`SELECT COUNT(*) ${fromSql} ${whereSql}`, [fId, secId, stId, srch]);
      const total = Number(countRes.rows[0]?.count || 0);

      const res = await query(
        `SELECT fa.*,
                fd.title AS form_title, fd.audience AS form_audience,
                s.admission_no,
                sp.first_name || ' ' || COALESCE(sp.last_name, '') AS student_name,
                sec.name AS section_name
         ${fromSql}
         ${whereSql}
         ORDER BY fa.assigned_at DESC, fa.id DESC
         LIMIT $5 OFFSET $6`,
        [fId, secId, stId, srch, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          due_on_ist: this.formatIstDate(r.due_on),
          assigned_at_ist: this.formatIstDateTime(r.assigned_at),
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async getAssignment(id: string): Promise<Record<string, any>> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT fa.*, fd.title AS form_title, s.admission_no, sec.name AS section_name
         FROM form_assignment fa
         JOIN form_definition fd ON fd.id = fa.form_id
         LEFT JOIN student s ON s.id = fa.student_id
         LEFT JOIN section sec ON sec.id = fa.section_id
         WHERE fa.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Assignment Not Found', code: 'FORM_ASSIGNMENT_NOT_FOUND', message: `Assignment '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async createAssignment(dto: CreateLearnerFormAssignmentDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const fRes = await query(`SELECT id, audience FROM form_definition WHERE id = $1`, [Number(dto.form_id)]);
      if (fRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Form Not Found', code: 'FORM_NOT_FOUND', message: `Form '${dto.form_id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }

      const actorId = user?.userId ? Number(user.userId) : null;
      const created: any[] = [];

      if (dto.student_ids && dto.student_ids.length > 0) {
        for (const sid of dto.student_ids) {
          const ins = await query(
            `INSERT INTO form_assignment (form_id, student_id, due_on, assigned_by)
             VALUES ($1, $2, $3::date, $4)
             RETURNING *`,
            [Number(dto.form_id), Number(sid), dto.due_on || null, actorId]
          );
          created.push({ ...ins.rows[0], id: String(ins.rows[0].id) });
        }
      } else {
        if (!dto.student_id && !dto.section_id) {
          throw new HttpException(
            {
              title: 'Assignment Target Required',
              code: 'ASSIGNMENT_TARGET_REQUIRED',
              message: 'Provide student_id, student_ids, or section_id',
            },
            HttpStatus.BAD_REQUEST
          );
        }
        const ins = await query(
          `INSERT INTO form_assignment (form_id, student_id, section_id, due_on, assigned_by)
           VALUES ($1, $2, $3, $4::date, $5)
           RETURNING *`,
          [
            Number(dto.form_id),
            dto.student_id ? Number(dto.student_id) : null,
            dto.section_id ? Number(dto.section_id) : null,
            dto.due_on || null,
            actorId,
          ]
        );
        created.push({ ...ins.rows[0], id: String(ins.rows[0].id) });
      }

      return {
        id: created[0]?.id,
        assigned_count: created.length,
        assignments: created,
      };
    });
  }

  async updateAssignment(id: string, dto: UpdateLearnerFormAssignmentDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE form_assignment
         SET due_on = CASE WHEN $1::boolean THEN $2::date ELSE due_on END,
             section_id = CASE WHEN $3::boolean THEN $4 ELSE section_id END,
             student_id = CASE WHEN $5::boolean THEN $6 ELSE student_id END
         WHERE id = $7
         RETURNING *`,
        [
          dto.due_on !== undefined,
          dto.due_on || null,
          dto.section_id !== undefined,
          dto.section_id ? Number(dto.section_id) : null,
          dto.student_id !== undefined,
          dto.student_id ? Number(dto.student_id) : null,
          Number(id),
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Assignment Not Found', code: 'FORM_ASSIGNMENT_NOT_FOUND', message: `Assignment '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async deleteAssignment(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM form_assignment WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Assignment Not Found', code: 'FORM_ASSIGNMENT_NOT_FOUND', message: `Assignment '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  getAssignmentImportTemplate(): string {
    return [
      'form_id,admission_no,section_name,due_on',
      '1,ADM-DEMO_AUTO-202601,,2027-01-31',
      '1,,Division A,2027-01-31',
    ].join('\n');
  }

  async importAssignments(dto: ImportFormsCsvDto, user: any) {
    const rows = this.parseCsvToObjects(dto.csvContent);
    const errors: Array<{ row: number; field: string; value: string; message: string }> = [];
    let okRows = 0;

    return this.tenantDb.execute(async ({ query }) => {
      const actorId = user?.userId ? Number(user.userId) : null;

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNum = i + 2;
        const formIdNum = Number(r.form_id || 0);
        if (!Number.isFinite(formIdNum) || formIdNum <= 0) {
          errors.push({ row: rowNum, field: 'form_id', value: r.form_id || '', message: 'Valid form_id is required' });
          continue;
        }
        const fCheck = await query(`SELECT id FROM form_definition WHERE id = $1`, [formIdNum]);
        if (fCheck.rows.length === 0) {
          errors.push({ row: rowNum, field: 'form_id', value: String(formIdNum), message: `Form '${formIdNum}' not found` });
          continue;
        }

        let studentId: number | null = null;
        let sectionId: number | null = null;

        if ((r.admission_no || '').trim()) {
          const stRes = await query(`SELECT id FROM student WHERE admission_no = $1 LIMIT 1`, [r.admission_no.trim()]);
          if (stRes.rows.length === 0) {
            errors.push({
              row: rowNum,
              field: 'admission_no',
              value: r.admission_no,
              message: `Student with admission_no '${r.admission_no}' not found`,
            });
            continue;
          }
          studentId = Number(stRes.rows[0].id);
        } else if ((r.section_name || '').trim()) {
          const secRes = await query(`SELECT id FROM section WHERE name = $1 ORDER BY id ASC LIMIT 1`, [
            r.section_name.trim(),
          ]);
          if (secRes.rows.length === 0) {
            errors.push({
              row: rowNum,
              field: 'section_name',
              value: r.section_name,
              message: `Section '${r.section_name}' not found`,
            });
            continue;
          }
          sectionId = Number(secRes.rows[0].id);
        } else {
          errors.push({
            row: rowNum,
            field: 'target',
            value: '',
            message: 'Either admission_no or section_name is required',
          });
          continue;
        }

        const dueOn = (r.due_on || '').trim() || null;
        if (dueOn && !/^\d{4}-\d{2}-\d{2}$/.test(dueOn)) {
          errors.push({ row: rowNum, field: 'due_on', value: dueOn, message: 'due_on must be YYYY-MM-DD' });
          continue;
        }

        await query(
          `INSERT INTO form_assignment (form_id, student_id, section_id, due_on, assigned_by)
           VALUES ($1, $2, $3, $4::date, $5)`,
          [formIdNum, studentId, sectionId, dueOn, actorId]
        );
        okRows++;
      }

      const jobId = await this.recordImportJobInTx(
        query,
        'form_assignment',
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
      };
    });
  }

  async exportAssignments(filters: Record<string, any>, user: any) {
    const list = await this.listAssignments({ ...filters, page: 1, limit: 500 });
    const headers = ['id', 'form_title', 'admission_no', 'student_name', 'section_name', 'due_on_ist', 'assigned_at_ist'];
    const lines = [headers.join(',')];
    for (const r of list.data) {
      lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'form_assignments',
        'csv',
        filters,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { export_job_id: exp.jobId, total: list.total, csv };
    });
  }

  // Import Job inspection & error CSV
  async getImportJob(jobId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_at, finished_at
         FROM import_job
         WHERE id = $1 AND module_code = 'forms'`,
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

  // =========================================================================
  // 5. PUBLIC SUBMISSION (SLUG + QR) vs SIGNED-IN LEARNER SUBMISSION
  // =========================================================================

  async getPublicFormBySlug(slug: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT fd.id, fd.title, fd.audience, fd.schema, fd.require_otp, fd.public_slug,
                fd.status, fd.is_active, fd.confirmation_message,
                fc.name AS category_name
         FROM form_definition fd
         LEFT JOIN form_category fc ON fc.id = fd.category_id
         WHERE fd.public_slug = $1`,
        [slug]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Public Form Not Found', code: 'PUBLIC_FORM_NOT_FOUND', message: `Public form '${slug}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const form = res.rows[0];
      if (form.audience !== 'public') {
        throw new HttpException(
          {
            title: 'Learner Sign-In Required',
            code: 'LEARNER_SIGNIN_REQUIRED',
            message: 'Learner forms require sign-in and cannot be accessed publicly',
          },
          HttpStatus.FORBIDDEN
        );
      }
      if (!form.is_active || form.status !== 'open') {
        throw new HttpException(
          { title: 'Form Closed', code: 'FORM_CLOSED', message: 'This public form is currently closed' },
          HttpStatus.FORBIDDEN
        );
      }

      const instRes = await query(`SELECT name AS institute_name FROM institution LIMIT 1`);
      return {
        id: String(form.id),
        title: form.title,
        category_name: form.category_name,
        public_slug: form.public_slug,
        require_otp: Boolean(form.require_otp),
        confirmation_message: form.confirmation_message || 'Thank you! Your response has been recorded.',
        schema: form.schema,
        institute_name: instRes.rows[0]?.institute_name || 'Campus ERP',
      };
    });
  }

  async sendPublicFormOtp(slug: string, dto: SendFormOtpDto) {
    await this.getPublicFormBySlug(slug);
    return this.tenantDb.execute(async ({ query }) => {
      const otpCode = String(crypto.randomInt(100000, 999999));
      const codeHash = crypto.createHash('sha256').update(otpCode).digest('hex');

      const ch = await query(
        `INSERT INTO otp_challenge (purpose, target, code_hash, attempts, expires_at)
         VALUES ('public_form', $1, $2, 0, now() + interval '10 minutes')
         RETURNING id, expires_at`,
        [dto.target.trim(), codeHash]
      );

      await this.writeAuditInTx(
        query,
        'forms.otp_challenge',
        ch.rows[0].id,
        'POST',
        { slug, target_masked: dto.target.slice(-4) },
        null
      );

      return {
        challenge_id: String(ch.rows[0].id),
        expires_at: ch.rows[0].expires_at,
        ...(process.env.NODE_ENV !== 'production' ? { dev_otp_code: otpCode } : {}),
      };
    });
  }

  async verifyPublicFormOtp(slug: string, dto: VerifyFormOtpDto) {
    await this.getPublicFormBySlug(slug);
    return this.tenantDb.execute(async ({ query }) => {
      const chRes = await query(`SELECT * FROM otp_challenge WHERE id = $1 FOR UPDATE`, [
        Number(dto.challenge_id),
      ]);
      if (chRes.rows.length === 0) {
        throw new HttpException(
          { title: 'OTP Not Found', code: 'OTP_NOT_FOUND', message: 'OTP challenge not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const ch = chRes.rows[0];
      const hash = crypto.createHash('sha256').update(dto.code.trim()).digest('hex');
      if (hash !== ch.code_hash) {
        await query(`UPDATE otp_challenge SET attempts = attempts + 1 WHERE id = $1`, [ch.id]);
        throw new HttpException(
          { title: 'Invalid OTP', code: 'INVALID_OTP_CODE', message: 'Incorrect OTP code' },
          HttpStatus.BAD_REQUEST
        );
      }
      await query(`UPDATE otp_challenge SET attempts = attempts + 1, verified_at = now() WHERE id = $1`, [ch.id]);
      await this.writeAuditInTx(query, 'forms.otp_challenge', ch.id, 'VERIFY', { verified: true }, null);
      return { verified: true, challenge_id: String(ch.id) };
    });
  }

  async submitPublicForm(slug: string, dto: SubmitFormResponseDto) {
    const form = await this.getPublicFormBySlug(slug);
    return this.tenantDb.execute(async ({ query }) => {
      if (form.require_otp) {
        if (!dto.otp_challenge_id) {
          throw new HttpException(
            { title: 'OTP Required', code: 'OTP_REQUIRED', message: 'Verified OTP is required to submit this public form' },
            HttpStatus.BAD_REQUEST
          );
        }
        const otpRes = await query(
          `SELECT verified_at FROM otp_challenge WHERE id = $1 AND purpose = 'public_form'`,
          [Number(dto.otp_challenge_id)]
        );
        if (otpRes.rows.length === 0 || !otpRes.rows[0].verified_at) {
          throw new HttpException(
            { title: 'OTP Not Verified', code: 'OTP_REQUIRED', message: 'OTP challenge has not been verified' },
            HttpStatus.BAD_REQUEST
          );
        }
      }

      // Business Rule 2: Validate answers against sections, field types, validation & conditional visibility
      const sanitizedAnswers = this.validateAnswersAgainstSchema(form.schema, dto.answers);

      const ins = await query(
        `INSERT INTO form_response (form_id, answers, status, is_active)
         VALUES ($1, $2::jsonb, 'submitted', true)
         RETURNING id, form_id, answers, status, submitted_at`,
        [Number(form.id), JSON.stringify(sanitizedAnswers)]
      );

      await this.writeAuditInTx(
        query,
        'forms.public_response',
        ins.rows[0].id,
        'PUBLIC_SUBMIT',
        { form_id: form.id, slug },
        null
      );

      return {
        id: String(ins.rows[0].id),
        form_id: String(form.id),
        status: ins.rows[0].status,
        answers: ins.rows[0].answers,
        confirmation_message: form.confirmation_message,
      };
    });
  }

  // Signed-in Learner Form endpoints (Business Rule 1: learner forms need sign-in!)
  async listMyLearnerForms(user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (!user?.userId) {
        throw new HttpException(
          { title: 'Sign-In Required', code: 'LEARNER_SIGNIN_REQUIRED', message: 'Sign-in is required to view learner forms' },
          HttpStatus.UNAUTHORIZED
        );
      }

      const uRes = await query(
        `SELECT u.person_id, s.id AS student_id
         FROM app_user u
         LEFT JOIN student s ON s.person_id = u.person_id
         WHERE u.id = $1`,
        [Number(user.userId)]
      );
      const personId = uRes.rows[0]?.person_id || null;
      const studentId = uRes.rows[0]?.student_id || null;

      let res;
      if (studentId) {
        res = await query(
          `SELECT DISTINCT fd.id, fd.title, fd.audience, fd.schema, fd.status, fd.confirmation_message,
                  fc.name AS category_name,
                  (SELECT MIN(fa.due_on) FROM form_assignment fa WHERE fa.form_id = fd.id) AS due_on,
                  (SELECT fr.id FROM form_response fr
                   WHERE fr.form_id = fd.id AND (fr.student_id = $1 OR fr.respondent_person_id = $2)
                   ORDER BY fr.id DESC LIMIT 1) AS my_response_id,
                  (SELECT fr.status FROM form_response fr
                   WHERE fr.form_id = fd.id AND (fr.student_id = $1 OR fr.respondent_person_id = $2)
                   ORDER BY fr.id DESC LIMIT 1) AS my_response_status
           FROM form_definition fd
           LEFT JOIN form_category fc ON fc.id = fd.category_id
           LEFT JOIN form_assignment fa ON fa.form_id = fd.id
           WHERE fd.purpose <> 'admission_enquiry'
             AND fd.audience = 'students'
             AND fd.is_active = true
             AND fd.status = 'open'
             AND (
               fa.id IS NULL
               OR fa.student_id = $1
               OR fa.section_id IN (SELECT section_id FROM student_enrollment WHERE student_id = $1 AND status = 'active')
             )
           ORDER BY fd.id DESC`,
          [studentId, personId]
        );
      } else {
        // Admin / Staff preview of active learner forms
        res = await query(
          `SELECT fd.id, fd.title, fd.audience, fd.schema, fd.status, fd.confirmation_message,
                  fc.name AS category_name,
                  NULL::date AS due_on,
                  NULL::bigint AS my_response_id,
                  NULL::text AS my_response_status
           FROM form_definition fd
           LEFT JOIN form_category fc ON fc.id = fd.category_id
           WHERE fd.purpose <> 'admission_enquiry'
             AND fd.audience = 'students'
             AND fd.is_active = true
           ORDER BY fd.id DESC`
        );
      }

      return res.rows.map((r: any) => ({
        ...r,
        id: String(r.id),
        due_on_ist: this.formatIstDate(r.due_on),
        my_response_id: r.my_response_id ? String(r.my_response_id) : null,
      }));
    });
  }

  async submitLearnerForm(formId: string, dto: SubmitFormResponseDto, user: any) {
    if (!user?.userId) {
      throw new HttpException(
        { title: 'Sign-In Required', code: 'LEARNER_SIGNIN_REQUIRED', message: 'Learner forms require sign-in' },
        HttpStatus.UNAUTHORIZED
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const fRes = await query(`SELECT * FROM form_definition WHERE id = $1`, [Number(formId)]);
      if (fRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Form Not Found', code: 'FORM_NOT_FOUND', message: `Learner form '${formId}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const form = fRes.rows[0];
      if (!form.is_active || form.status !== 'open') {
        throw new HttpException(
          { title: 'Form Closed', code: 'FORM_CLOSED', message: 'This learner form is closed' },
          HttpStatus.FORBIDDEN
        );
      }

      // Business Rule 2: Validate answers against sections, field types, validation & conditional visibility
      const sanitizedAnswers = this.validateAnswersAgainstSchema(form.schema, dto.answers);

      const uRes = await query(
        `SELECT u.person_id, s.id AS student_id
         FROM app_user u
         LEFT JOIN student s ON s.person_id = u.person_id
         WHERE u.id = $1`,
        [Number(user.userId)]
      );
      const personId = uRes.rows[0]?.person_id || null;
      const studentId = uRes.rows[0]?.student_id || null;

      // If this learner form has explicit form_assignment rows and caller is a student, verify assignment!
      const assignCountRes = await query(`SELECT COUNT(*) FROM form_assignment WHERE form_id = $1`, [form.id]);
      if (Number(assignCountRes.rows[0]?.count || 0) > 0 && studentId && !this.isAdminUser(user)) {
        const assignedCheck = await query(
          `SELECT 1 FROM form_assignment
           WHERE form_id = $1
             AND (
               student_id = $2
               OR section_id IN (SELECT section_id FROM student_enrollment WHERE student_id = $2 AND status = 'active')
             )
           LIMIT 1`,
          [form.id, studentId]
        );
        if (assignedCheck.rows.length === 0) {
          throw new HttpException(
            {
              title: 'Form Not Assigned',
              code: 'FORM_NOT_ASSIGNED_TO_LEARNER',
              message: 'This learner form is not assigned to your student account or section',
            },
            HttpStatus.FORBIDDEN
          );
        }
      }

      const ins = await query(
        `INSERT INTO form_response (form_id, respondent_person_id, student_id, answers, status, is_active)
         VALUES ($1, $2, $3, $4::jsonb, 'submitted', true)
         RETURNING id, form_id, respondent_person_id, student_id, answers, status, submitted_at`,
        [form.id, personId, studentId, JSON.stringify(sanitizedAnswers)]
      );

      return {
        ...ins.rows[0],
        id: String(ins.rows[0].id),
        form_id: String(form.id),
        confirmation_message: form.confirmation_message || 'Your learner form response has been submitted.',
      };
    });
  }

  // =========================================================================
  // 6. FORM RESPONSES & PRINT TEMPLATES (form_response, document_template)
  // =========================================================================

  async listResponses(params: {
    form_id?: string;
    audience?: string;
    category_id?: string;
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? Math.min(params.limit, 500) : 25;
    const offset = (page - 1) * limit;

    return this.tenantDb.execute(async ({ query }) => {
      const fId = params.form_id && params.form_id !== 'all' ? Number(params.form_id) : null;
      const aud = params.audience && params.audience !== 'all' ? params.audience : null;
      const catId = params.category_id && params.category_id !== 'all' ? Number(params.category_id) : null;
      const st = params.status && params.status !== 'all' ? params.status : null;
      const srch = params.search?.trim() || null;

      const fromSql = `
        FROM form_response fr
        JOIN form_definition fd ON fd.id = fr.form_id
        LEFT JOIN form_category fc ON fc.id = fd.category_id
        LEFT JOIN student s ON s.id = fr.student_id
        LEFT JOIN person p ON p.id = COALESCE(fr.respondent_person_id, s.person_id)
      `;
      const whereSql = `
        WHERE fd.purpose <> 'admission_enquiry'
          AND ($1::bigint IS NULL OR fr.form_id = $1)
          AND ($2::text IS NULL OR fd.audience = $2)
          AND ($3::bigint IS NULL OR fd.category_id = $3)
          AND ($4::text IS NULL OR fr.status = $4)
          AND ($5::text IS NULL OR fr.answers::text ILIKE '%' || $5 || '%' OR fd.title ILIKE '%' || $5 || '%' OR COALESCE(s.admission_no, '') ILIKE '%' || $5 || '%')
      `;

      const countRes = await query(`SELECT COUNT(*) ${fromSql} ${whereSql}`, [fId, aud, catId, st, srch]);
      const total = Number(countRes.rows[0]?.count || 0);

      const res = await query(
        `SELECT fr.*,
                fd.title AS form_title, fd.audience AS form_audience,
                fc.name AS category_name,
                s.admission_no,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS respondent_name
         ${fromSql}
         ${whereSql}
         ORDER BY fr.submitted_at DESC, fr.id DESC
         LIMIT $6 OFFSET $7`,
        [fId, aud, catId, st, srch, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          submitted_at_ist: this.formatIstDateTime(r.submitted_at),
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async getResponse(id: string): Promise<Record<string, any>> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT fr.*, fd.title AS form_title, fd.audience AS form_audience, fd.header_template_id,
                fc.name AS category_name, s.admission_no,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS respondent_name
         FROM form_response fr
         JOIN form_definition fd ON fd.id = fr.form_id
         LEFT JOIN form_category fc ON fc.id = fd.category_id
         LEFT JOIN student s ON s.id = fr.student_id
         LEFT JOIN person p ON p.id = COALESCE(fr.respondent_person_id, s.person_id)
         WHERE fr.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Response Not Found', code: 'FORM_RESPONSE_NOT_FOUND', message: `Response '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return {
        ...res.rows[0],
        id: String(res.rows[0].id),
        submitted_at_ist: this.formatIstDateTime(res.rows[0].submitted_at),
      };
    });
  }

  async reviewResponse(id: string, dto: ReviewFormResponseDto, user: any) {
    await this.getResponse(id);
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE form_response
         SET status = $1,
             is_active = COALESCE($2, is_active)
         WHERE id = $3
         RETURNING *`,
        [dto.status, dto.is_active ?? null, Number(id)]
      );

      if (user?.userId && (dto.status === 'approved' || dto.status === 'rejected')) {
        let wfDef = await query(`SELECT id FROM workflow_definition WHERE entity = 'forms_response' LIMIT 1`);
        let wfDefId = wfDef.rows[0]?.id;
        if (!wfDefId) {
          const ins = await query(
            `INSERT INTO workflow_definition (entity, name, steps)
             VALUES ('forms_response', 'General Forms Response Review', '[{"seq":1,"role_code":"college_admin"}]'::jsonb)
             RETURNING id`
          );
          wfDefId = ins.rows[0].id;
        }
        let wfInst = await query(
          `SELECT id FROM workflow_instance WHERE definition_id = $1 AND entity_id = $2 LIMIT 1`,
          [wfDefId, Number(id)]
        );
        let wfInstId = wfInst.rows[0]?.id;
        if (!wfInstId) {
          const insI = await query(
            `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
             VALUES ($1, $2, 1, $3) RETURNING id`,
            [wfDefId, Number(id), dto.status]
          );
          wfInstId = insI.rows[0].id;
        } else {
          await query(`UPDATE workflow_instance SET status = $1 WHERE id = $2`, [dto.status, wfInstId]);
        }
        await query(
          `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
           VALUES ($1, 1, $2, $3, $4)`,
          [wfInstId, Number(user.userId), dto.status, dto.remark || `Response marked ${dto.status}`]
        );
      }

      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteResponse(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM form_response WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Response Not Found', code: 'FORM_RESPONSE_NOT_FOUND', message: `Response '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportResponses(filters: Record<string, any>, user: any) {
    const list = await this.listResponses({ ...filters, page: 1, limit: 500 });
    const headers = [
      'id',
      'form_title',
      'form_audience',
      'category_name',
      'respondent_name',
      'admission_no',
      'status',
      'answers',
      'submitted_at_ist',
    ];
    const lines = [headers.join(',')];
    for (const r of list.data) {
      lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'form_responses',
        'csv',
        filters,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { export_job_id: exp.jobId, total: list.total, csv };
    });
  }

  async printResponsePdf(id: string, user: any) {
    const resp = await this.getResponse(id);
    const ansRows = Object.entries(resp.answers || {})
      .map(([k, v]) => `<tr><td><strong>${k}</strong></td><td>${String(v ?? '')}</td></tr>`)
      .join('');

    return this.tenantDb.execute(async ({ query }) => {
      return this.renderFormsDocumentInTx(query, {
        templateId: resp.header_template_id,
        reportCode: `form_response_${resp.id}`,
        mergeVars: {
          form_title: `${resp.form_title} — Submission #${resp.id}`,
          category_name: resp.category_name || 'General',
          audience: resp.form_audience,
          content_html: `<p>Respondent: ${resp.respondent_name?.trim() || 'Public Visitor'} | Status: ${resp.status}</p><table>${ansRows}</table>`,
        },
        actorUserId: user?.userId,
      });
    });
  }

  async listPrintTemplates() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT * FROM document_template WHERE module_code = 'forms' ORDER BY is_default DESC, id ASC`
      );
      if (res.rows.length === 0) {
        await this.renderFormsDocumentInTx(query, {
          reportCode: 'bootstrap_template_check',
          mergeVars: { content_html: '<p>Initialized template</p>' },
        });
        const retry = await query(
          `SELECT * FROM document_template WHERE module_code = 'forms' ORDER BY is_default DESC, id ASC`
        );
        return retry.rows;
      }
      return res.rows;
    });
  }

  async updatePrintTemplate(id: string, dto: UpdateFormsPrintTemplateDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM document_template WHERE id = $1 AND module_code = 'forms'`, [
        Number(id),
      ]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'PRINT_TEMPLATE_NOT_FOUND', message: 'Forms print template not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const nextLayout = {
        ...(cur.layout || {}),
        ...(dto.header_html !== undefined ? { header_html: dto.header_html } : {}),
        ...(dto.footer_html !== undefined ? { footer_html: dto.footer_html } : {}),
      };

      const upd = await query(
        `UPDATE document_template
         SET name = COALESCE($1, name),
             orientation = COALESCE($2, orientation),
             body_html = COALESCE($3, body_html),
             layout = $4::jsonb
         WHERE id = $5
         RETURNING *`,
        [
          dto.name?.trim() ?? null,
          dto.orientation ?? null,
          dto.body_html ?? null,
          JSON.stringify(nextLayout),
          Number(id),
        ]
      );
      return upd.rows[0];
    });
  }
}
