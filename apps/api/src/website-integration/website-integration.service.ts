import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  WEBSITE_WIDGET_KINDS,
  WebsiteWidgetKind,
  CreateWebsiteWidgetDto,
  UpdateWebsiteWidgetDto,
  CreateWebsiteAllowedOriginDto,
  UpdateWebsiteAllowedOriginDto,
  ImportWebsiteIntegrationCsvDto,
  UpsertWebsiteIntegrationTemplateDto,
  PrintWebsiteIntegrationDto,
  SubmitPublicGrievanceWidgetDto,
} from './dto/website-integration.dto.js';

export interface StandardIntegrationBlueprint {
  kind: WebsiteWidgetKind;
  feature_point: string;
  default_title: string;
  description: string;
  default_config: Record<string, any>;
}

export const STANDARD_WEBSITE_INTEGRATIONS: StandardIntegrationBlueprint[] = [
  {
    kind: 'grievance_portal',
    feature_point: 'Grievance Redressal Portal Integration with Institute Website',
    default_title: 'Online Grievance Redressal Portal',
    description: 'Public stakeholder grievance submission and ticket status tracker linked to statutory redressal committees.',
    default_config: { theme_color: '#1E3A5F', allow_anonymous: true, cta_label: 'Submit Grievance' },
  },
  {
    kind: 'lms_login',
    feature_point: 'Institute Learning Management System Login',
    default_title: 'Institute Learning Management System (LMS) Login',
    description: 'Embeddable Campus ERP LMS sign-in launcher and published digital learning portal gateway.',
    default_config: { theme_color: '#23362F', show_published_courses: true, cta_label: 'Sign in to LMS' },
  },
  {
    kind: 'alumni_portal',
    feature_point: 'Alumni Portal Integration with Institute Website',
    default_title: 'Official Alumni Network & Mentorship Portal',
    description: 'Public alumni mentorship directory (mentor-willing alumni) and approved alumni homecoming events.',
    default_config: { theme_color: '#1E3A5F', show_mentors: true, max_items: 12, cta_label: 'Join Alumni Network' },
  },
  {
    kind: 'news_events',
    feature_point: 'Latest News & Events of Institute',
    default_title: 'Latest Campus News, Notices & Events',
    description: 'Live ticker and calendar feed of published public notices and approved institute events.',
    default_config: { theme_color: '#23362F', max_items: 10, show_events: true, show_notices: true },
  },
  {
    kind: 'feedback_analysis',
    feature_point: 'Teaching Learning Feedback and Analysis',
    default_title: 'Teaching-Learning Feedback & Stakeholder Analysis',
    description: 'NAAC/IQAC public summary of stakeholder feedback surveys marked public with action-taken highlights.',
    default_config: { theme_color: '#1F7A4D', show_action_taken: true, max_items: 10 },
  },
  {
    kind: 'online_courses',
    feature_point: 'Institute Online Courses',
    default_title: 'Institute Public Online & Certificate Courses',
    description: 'Catalog of published public and global self-enrol online courses with ratings and syllabus count.',
    default_config: { theme_color: '#1E3A5F', self_enrol_only: false, max_items: 12, cta_label: 'Explore Course' },
  },
  {
    kind: 'faculty_profile',
    feature_point: 'Latest Faculty Profile',
    default_title: 'Department-Wise Faculty Directory & Research Profiles',
    description: 'Public academic directory of active teaching faculty and their approved publications, patents, and awards.',
    default_config: { theme_color: '#23362F', show_achievements: true, max_items: 25 },
  },
  {
    kind: 'committee_meetings',
    feature_point: 'Committee & Meetings Management Integration with Institute Website',
    default_title: 'Statutory Committees & Published Meeting Schedules',
    description: 'Public statutory and academic committees (IQAC, Anti-Ragging, ICC) with member roles and meeting schedules.',
    default_config: { theme_color: '#1E3A5F', show_minutes_summary: true, max_items: 15 },
  },
  {
    kind: 'caste_discrimination_portal',
    feature_point: 'Caste Based Discrimination Portal Integration with Institute Website',
    default_title: 'SC/ST/OBC Caste-Based Discrimination Redressal Portal',
    description: 'UGC-mandated Equal Opportunity & Anti-Discrimination online complaint filing and tracking portal.',
    default_config: {
      theme_color: '#B42318',
      allow_anonymous: true,
      helpline_notice: 'All complaints are routed directly to the Statutory SC/ST/OBC Equal Opportunity Cell.',
      cta_label: 'Register Confidential Complaint',
    },
  },
  {
    kind: 'library_opac',
    feature_point: 'Library OPAC (Open Public Access Catalog) Integration with Institute Website',
    default_title: 'Central Library OPAC — Online Public Access Catalog',
    description: 'Searchable public bibliographic catalog with real-time shelf availability and e-resource links.',
    default_config: { theme_color: '#23362F', show_e_resources: true, max_items: 25 },
  },
];

@Injectable()
export class WebsiteIntegrationService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // HELPERS: FORMATTING, ORIGIN NORMALIZATION & CSV/PDF UTILITIES
  // =========================================================================

  formatIstDate(val: unknown): string | null {
    if (!val) return null;
    const d = val instanceof Date ? val : new Date(String(val));
    if (Number.isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d);
  }

  formatIstDateTime(val: unknown): string | null {
    if (!val) return null;
    const d = val instanceof Date ? val : new Date(String(val));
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

  escapeCsv(val: unknown): string {
    const s = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  parseCsvRows(csvRaw: string): Array<Record<string, string>> {
    const lines = (csvRaw || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) return [];

    const parseLine = (line: string): string[] => {
      const out: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          out.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      out.push(cur.trim());
      return out;
    };

    const headers = parseLine(lines[0]).map((h) => h.toLowerCase().trim());
    const rows: Array<Record<string, string>> = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseLine(lines[i]);
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = cols[idx] ?? '';
      });
      rows.push(obj);
    }
    return rows;
  }

  normalizeOriginEntryValue(kind: 'domain' | 'ip', rawValue: string): string {
    const trimmed = (rawValue || '').trim().toLowerCase();
    if (!trimmed) {
      throw new HttpException(
        { title: 'Invalid Origin Value', code: 'INVALID_ALLOWED_ORIGIN', message: 'Allowed origin value cannot be empty.' },
        HttpStatus.BAD_REQUEST
      );
    }

    if (kind === 'ip') {
      if (!/^[0-9a-f:.]+(\/\d{1,3})?$/i.test(trimmed)) {
        throw new HttpException(
          { title: 'Invalid IP Address', code: 'INVALID_ALLOWED_ORIGIN', message: `'${rawValue}' is not a valid IPv4/IPv6 address.` },
          HttpStatus.BAD_REQUEST
        );
      }
      return trimmed;
    }

    // Domain normalization: strip scheme, path, query, port
    let candidate = trimmed;
    const isWildcard = candidate.startsWith('*.');
    if (isWildcard) {
      candidate = candidate.slice(2);
    }
    if (candidate.includes('://')) {
      try {
        const u = new URL(candidate);
        candidate = u.hostname.toLowerCase();
      } catch {
        throw new HttpException(
          { title: 'Invalid Domain', code: 'INVALID_ALLOWED_ORIGIN', message: `'${rawValue}' is not a valid domain.` },
          HttpStatus.BAD_REQUEST
        );
      }
    } else {
      candidate = candidate.split('/')[0].split('?')[0].split(':')[0];
    }

    if (!candidate || !/^[a-z0-9.-]+$/.test(candidate) || candidate.startsWith('.') || candidate.endsWith('.')) {
      throw new HttpException(
        { title: 'Invalid Domain', code: 'INVALID_ALLOWED_ORIGIN', message: `'${rawValue}' is not a valid domain hostname.` },
        HttpStatus.BAD_REQUEST
      );
    }

    return isWildcard ? `*.${candidate}` : candidate;
  }

  extractCallerHostname(headerUrl?: string | null): string | null {
    if (!headerUrl || typeof headerUrl !== 'string') return null;
    const raw = headerUrl.trim();
    if (!raw || raw === 'null') return null;
    try {
      const parsed = raw.includes('://') ? new URL(raw) : new URL(`https://${raw}`);
      return parsed.hostname.toLowerCase();
    } catch {
      return null;
    }
  }

  domainMatchesPattern(callerHost: string, pattern: string): boolean {
    const cleanHost = callerHost.toLowerCase();
    const cleanPattern = pattern.toLowerCase();
    if (cleanHost === cleanPattern) return true;
    if (cleanPattern.startsWith('*.')) {
      const base = cleanPattern.slice(2);
      return cleanHost.endsWith(`.${base}`);
    }
    return false;
  }

  private generateWidgetToken(): string {
    return `ww_${this.tenantDb.institutionId}_${crypto.randomBytes(10).toString('hex')}`;
  }

  private decorateWidgetEmbeds(row: any, hostHeader = 'localhost:3000') {
    const cleanHost = hostHeader || 'localhost:3000';
    const scheme = cleanHost.includes('localhost') || cleanHost.endsWith('.test') ? 'http' : 'https';
    const baseUrl = `${scheme}://${cleanHost}`;
    const publicUrl = `${baseUrl}/public/widgets/${row.public_token}`;
    const apiFeedUrl = `${baseUrl}/api/v1/website-integration/public/widgets/${row.public_token}`;
    const scriptUrl = `${baseUrl}/api/v1/website-integration/public/widgets/${row.public_token}/embed.js`;
    const safeTitle = String(row.title || 'Campus ERP Widget').replace(/"/g, '&quot;');

    return {
      ...row,
      id: String(row.id),
      institution_id: row.institution_id ? String(row.institution_id) : undefined,
      public_url: publicUrl,
      api_feed_url: apiFeedUrl,
      iframe_snippet: `<iframe src="${publicUrl}" width="100%" height="560" style="border:1px solid #D5DBD7;border-radius:8px;" loading="lazy" title="${safeTitle}"></iframe>`,
      script_snippet: `<div data-campus-widget="${row.public_token}"></div>\n<script async src="${scriptUrl}"></script>`,
    };
  }

  private buildValidPdfBuffer(htmlSummary: string, orientation = 'portrait'): Buffer {
    const plain = htmlSummary
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 700)
      .replace(/[()\\]/g, '');
    const mediaBox = orientation === 'landscape' ? '[0 0 842 595]' : '[0 0 595 842]';
    const startY = orientation === 'landscape' ? 545 : 790;
    const stream = `BT /F1 10 Tf 40 ${startY} Td (${plain || 'Campus ERP Website Integration Handover Document'}) Tj ET`;

    const objs = [
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
      `2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n`,
      `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox ${mediaBox} /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n`,
      `4 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj\n`,
      '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
    ];

    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [0];
    for (const o of objs) {
      offsets.push(Buffer.byteLength(pdf, 'utf8'));
      pdf += o;
    }
    const xrefPos = Buffer.byteLength(pdf, 'utf8');
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i < offsets.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
    return Buffer.from(pdf, 'utf8');
  }

  private async recordExportJobInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    reportCode: string,
    format: 'csv' | 'pdf',
    filters: Record<string, any>,
    fileBuf: Buffer,
    userId?: string | number | null
  ) {
    const uid = userId ? Number(userId) : null;
    const ext = format === 'pdf' ? 'pdf' : 'csv';
    const mime = format === 'pdf' ? 'application/pdf' : 'text/csv';
    const fIns = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [
        `website_integration/exports/${reportCode}_${Date.now()}.${ext}`,
        `${reportCode}.${ext}`,
        mime,
        fileBuf.byteLength,
        uid,
      ]
    );
    const jIns = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('website_integration', $1, $2, $3::jsonb, 'done', $4, $5)
       RETURNING id`,
      [reportCode, format, JSON.stringify(filters || {}), fIns.rows[0].id, uid]
    );
    return { fileId: String(fIns.rows[0].id), jobId: String(jIns.rows[0].id) };
  }

  private async ensureDefaultPrintTemplateInTx(query: (sql: string, params?: any[]) => Promise<any>) {
    const existing = await query(
      `SELECT * FROM document_template
       WHERE module_code = 'website_integration' AND kind = 'other' AND is_active = true
       ORDER BY is_default DESC, id ASC LIMIT 1`
    );
    if (existing.rows.length > 0) return existing.rows[0];

    const ins = await query(
      `INSERT INTO document_template (
         module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active
       )
       VALUES (
         'website_integration', 'other', 'Website Integration & Embed Snippets Guide',
         'A4', 'portrait',
         $1::jsonb,
         $2,
         ARRAY['institute_name','institute_code','allowed_domains_html','widgets_table_html','printed_timestamp'],
         true, true
       )
       RETURNING *`,
      [
        JSON.stringify({
          header_html:
            '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — Website Integration Kit</h2></header>',
          footer_html:
            '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Generated by Campus ERP on {{printed_timestamp}}</footer>',
        }),
        '<div><h3>Whitelisted Website Domains & IPs</h3>{{allowed_domains_html}}<h3>Active Website Widgets & Embed Tokens</h3>{{widgets_table_html}}</div>',
      ]
    );
    return ins.rows[0];
  }

  // =========================================================================
  // 1. OVERVIEW & ONE-CLICK PROVISIONING OF ALL 10 COLLEGE WEBSITE PORTALS
  // =========================================================================

  async getOverview(hostHeader = 'localhost:3000') {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureDefaultPrintTemplateInTx(query);

      const widgetsRes = await query(`SELECT * FROM website_widget ORDER BY id ASC`);
      const originsRes = await query(
        `SELECT * FROM api_allowed_origin WHERE integration = 'website_widget' ORDER BY kind ASC, value ASC`
      );
      const noticesCnt = await query(
        `SELECT COUNT(*)::int AS cnt FROM notice
         WHERE status = 'published'
           AND published_at IS NOT NULL
           AND published_at <= now()
           AND (expires_at IS NULL OR expires_at > now())
           AND COALESCE((audience->>'all')::boolean, false) = true`
      );
      const eventsCnt = await query(
        `SELECT COUNT(*)::int AS cnt FROM event WHERE approval_status = 'approved' AND status IN ('planned', 'completed')`
      );
      const coursesCnt = await query(
        `SELECT COUNT(*)::int AS cnt FROM lms_course WHERE is_published = true AND visibility IN ('public', 'global')`
      );
      const committeesCnt = await query(`SELECT COUNT(*)::int AS cnt FROM committee WHERE is_public = true`);
      const opacCnt = await query(`SELECT COUNT(*)::int AS cnt FROM library_title`);
      const feedbackCnt = await query(
        `SELECT COUNT(*)::int AS cnt FROM feedback_survey WHERE analysis_public = true AND is_blocked = false`
      );
      const facultyCnt = await query(
        `SELECT COUNT(*)::int AS cnt FROM employee WHERE staff_type = 'teaching' AND left_on IS NULL`
      );
      const templatesRes = await query(
        `SELECT * FROM document_template WHERE module_code = 'website_integration' AND is_active = true ORDER BY is_default DESC, id ASC`
      );
      const deptsRes = await query(`SELECT id, code, name FROM department ORDER BY name ASC`);

      const widgets = widgetsRes.rows.map((w: any) => this.decorateWidgetEmbeds(w, hostHeader));
      const activeCount = widgets.filter((w: any) => w.is_active).length;

      const integrationCatalog = STANDARD_WEBSITE_INTEGRATIONS.map((bp) => {
        const match = widgets.find((w: any) => w.kind === bp.kind);
        return {
          ...bp,
          provisioned: Boolean(match),
          active: Boolean(match?.is_active),
          widget_id: match?.id || null,
          public_token: match?.public_token || null,
          public_url: match?.public_url || null,
        };
      });

      return {
        kpis: {
          total_widgets: widgets.length,
          active_widgets: activeCount,
          inactive_widgets: widgets.length - activeCount,
          allowed_domains_count: originsRes.rows.filter((o: any) => o.kind === 'domain').length,
          allowed_ips_count: originsRes.rows.filter((o: any) => o.kind === 'ip').length,
          published_notices_count: noticesCnt.rows[0].cnt,
          approved_events_count: eventsCnt.rows[0].cnt,
          public_online_courses_count: coursesCnt.rows[0].cnt,
          public_committees_count: committeesCnt.rows[0].cnt,
          opac_titles_count: opacCnt.rows[0].cnt,
          public_feedback_surveys_count: feedbackCnt.rows[0].cnt,
          active_faculty_count: facultyCnt.rows[0].cnt,
        },
        integrationCatalog,
        templates: templatesRes.rows.map((t: any) => ({ ...t, id: String(t.id) })),
        departments: deptsRes.rows.map((d: any) => ({ ...d, id: String(d.id) })),
      };
    });
  }

  async provisionStandardIntegrations(hostHeader = 'localhost:3000') {
    return this.tenantDb.execute(async ({ query }) => {
      const existingRes = await query(`SELECT kind FROM website_widget`);
      const existingKinds = new Set<string>(existingRes.rows.map((r: any) => String(r.kind)));

      const created: any[] = [];
      for (const bp of STANDARD_WEBSITE_INTEGRATIONS) {
        if (existingKinds.has(bp.kind)) continue;
        const token = this.generateWidgetToken();
        const ins = await query(
          `INSERT INTO website_widget (kind, title, public_token, config, is_active)
           VALUES ($1, $2, $3, $4::jsonb, true)
           RETURNING *`,
          [bp.kind, bp.default_title, token, JSON.stringify(bp.default_config)]
        );
        created.push(this.decorateWidgetEmbeds(ins.rows[0], hostHeader));
      }

      return {
        provisioned_count: created.length,
        created_widgets: created,
      };
    });
  }

  // =========================================================================
  // 2. WEBSITE WIDGETS CRUD, TOKEN ROTATION, IMPORT & EXPORT (website_widget)
  // =========================================================================

  async listWidgets(filters: Record<string, any> = {}, hostHeader = 'localhost:3000') {
    return this.tenantDb.execute(async ({ query }) => {
      const kind = filters.kind && filters.kind !== 'all' ? String(filters.kind) : null;
      const isActive =
        filters.is_active === 'true' ? true : filters.is_active === 'false' ? false : null;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
      const sortCol =
        filters.sort_by === 'title' ? 'title' : filters.sort_by === 'kind' ? 'kind' : 'id';
      const sortDir = String(filters.sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
      const page = Math.max(1, Number(filters.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(filters.limit) || 50));
      const offset = (page - 1) * limit;

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM website_widget
         WHERE ($1::text IS NULL OR kind = $1)
           AND ($2::boolean IS NULL OR is_active = $2)
           AND ($3::text IS NULL OR title ILIKE $3 OR kind ILIKE $3 OR public_token ILIKE $3)`,
        [kind, isActive, search]
      );

      const res = await query(
        `SELECT * FROM website_widget
         WHERE ($1::text IS NULL OR kind = $1)
           AND ($2::boolean IS NULL OR is_active = $2)
           AND ($3::text IS NULL OR title ILIKE $3 OR kind ILIKE $3 OR public_token ILIKE $3)
         ORDER BY ${sortCol} ${sortDir}, id DESC
         LIMIT $4 OFFSET $5`,
        [kind, isActive, search, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => this.decorateWidgetEmbeds(r, hostHeader)),
        total: countRes.rows[0].total,
        page,
        limit,
      };
    });
  }

  async getWidget(idRaw: string, hostHeader = 'localhost:3000') {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Widget Not Found', code: 'WIDGET_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT * FROM website_widget WHERE id = $1`, [id]);
      if (res.rows.length === 0) {
        throw new HttpException({ title: 'Widget Not Found', code: 'WIDGET_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return this.decorateWidgetEmbeds(res.rows[0], hostHeader);
    });
  }

  async createWidget(dto: CreateWebsiteWidgetDto, hostHeader = 'localhost:3000') {
    return this.tenantDb.execute(async ({ query }) => {
      const bp = STANDARD_WEBSITE_INTEGRATIONS.find((x) => x.kind === dto.kind);
      const mergedConfig = {
        theme_color: '#1E3A5F',
        ...(bp?.default_config || {}),
        ...(dto.config || {}),
      };
      const token = this.generateWidgetToken();

      const ins = await query(
        `INSERT INTO website_widget (kind, title, public_token, config, is_active)
         VALUES ($1, $2, $3, $4::jsonb, $5)
         RETURNING *`,
        [dto.kind, dto.title.trim(), token, JSON.stringify(mergedConfig), dto.is_active !== false]
      );
      return this.decorateWidgetEmbeds(ins.rows[0], hostHeader);
    });
  }

  async updateWidget(idRaw: string, dto: UpdateWebsiteWidgetDto, hostHeader = 'localhost:3000') {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Widget Not Found', code: 'WIDGET_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM website_widget WHERE id = $1`, [id]);
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Widget Not Found', code: 'WIDGET_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const cur = curRes.rows[0];
      const nextConfig = dto.config !== undefined ? dto.config : cur.config;

      const upd = await query(
        `UPDATE website_widget
         SET kind = COALESCE($1, kind),
             title = COALESCE($2, title),
             config = $3::jsonb,
             is_active = COALESCE($4, is_active)
         WHERE id = $5
         RETURNING *`,
        [
          dto.kind || null,
          dto.title?.trim() || null,
          JSON.stringify(nextConfig || {}),
          dto.is_active !== undefined ? dto.is_active : null,
          id,
        ]
      );
      return this.decorateWidgetEmbeds(upd.rows[0], hostHeader);
    });
  }

  async regenerateWidgetToken(idRaw: string, hostHeader = 'localhost:3000') {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const newToken = this.generateWidgetToken();
      const upd = await query(
        `UPDATE website_widget SET public_token = $1 WHERE id = $2 RETURNING *`,
        [newToken, id]
      );
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Widget Not Found', code: 'WIDGET_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return this.decorateWidgetEmbeds(upd.rows[0], hostHeader);
    });
  }

  async deleteWidget(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Widget Not Found', code: 'WIDGET_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM website_widget WHERE id = $1 RETURNING id`, [id]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Widget Not Found', code: 'WIDGET_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id: String(id) };
    });
  }

  async bulkDeleteWidgets(idsRaw: Array<string | number>) {
    const ids = (idsRaw || []).map(Number).filter((n) => Number.isFinite(n) && n > 0);
    return this.tenantDb.execute(async ({ query }) => {
      if (ids.length === 0) return { deleted: 0 };
      const del = await query(`DELETE FROM website_widget WHERE id = ANY($1::bigint[]) RETURNING id`, [ids]);
      return { deleted: del.rows.length };
    });
  }

  getWidgetsImportTemplate(): string {
    return [
      'kind,title,theme_color,max_items,is_active',
      'news_events,Campus News & Upcoming Events,#23362F,10,true',
      'library_opac,Central Library OPAC Search,#1E3A5F,25,true',
    ].join('\n');
  }

  async importWidgets(dto: ImportWebsiteIntegrationCsvDto, user?: any, hostHeader = 'localhost:3000') {
    const rows = this.parseCsvRows(dto.csv);
    const validKinds = new Set<string>(WEBSITE_WIDGET_KINDS);

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const errors: Array<{ row: number; error: string }> = [];
      const createdIds: string[] = [];

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNum = i + 2;
        const kind = (r.kind || '').trim();
        const title = (r.title || '').trim();
        const themeColor = (r.theme_color || '#1E3A5F').trim();
        const maxItemsRaw = (r.max_items || '10').trim();
        const isActiveRaw = (r.is_active || 'true').trim().toLowerCase();

        if (!validKinds.has(kind)) {
          errors.push({ row: rowNum, error: `Unsupported widget kind '${kind}'` });
          continue;
        }
        if (!title) {
          errors.push({ row: rowNum, error: 'Missing required title' });
          continue;
        }
        const maxItems = Number(maxItemsRaw);
        if (!Number.isFinite(maxItems) || maxItems <= 0 || maxItems > 200) {
          errors.push({ row: rowNum, error: `Invalid max_items '${maxItemsRaw}' (must be 1..200)` });
          continue;
        }

        const token = this.generateWidgetToken();
        const ins = await query(
          `INSERT INTO website_widget (kind, title, public_token, config, is_active)
           VALUES ($1, $2, $3, $4::jsonb, $5)
           RETURNING *`,
          [
            kind,
            title,
            token,
            JSON.stringify({ theme_color: themeColor || '#1E3A5F', max_items: maxItems }),
            isActiveRaw !== 'false' && isActiveRaw !== '0',
          ]
        );
        const decorated = this.decorateWidgetEmbeds(ins.rows[0], hostHeader);
        createdIds.push(decorated.id);
      }

      const okRows = rows.length - errors.length;
      const jobIns = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
         VALUES ('website_integration', 'website_widget', 'insert', $1, $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id`,
        [
          errors.length > 0 && okRows === 0 ? 'failed' : 'done',
          rows.length,
          okRows,
          errors.length,
          JSON.stringify(errors),
          uid,
        ]
      );

      const errorCsv =
        errors.length > 0
          ? ['row,error', ...errors.map((e) => `${e.row},${this.escapeCsv(e.error)}`)].join('\n')
          : null;

      return {
        import_job_id: String(jobIns.rows[0].id),
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
        error_csv: errorCsv,
        created_widget_ids: createdIds,
      };
    });
  }

  async exportWidgets(filters: Record<string, any> = {}, user?: any, hostHeader = 'localhost:3000') {
    const listed = await this.listWidgets({ ...filters, limit: 1000 }, hostHeader);
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['id,kind,title,public_token,public_url,is_active'];
      for (const w of listed.data) {
        lines.push(
          [
            w.id,
            w.kind,
            this.escapeCsv(w.title),
            w.public_token,
            this.escapeCsv(w.public_url),
            w.is_active ? 'Active' : 'Inactive',
          ].join(',')
        );
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(
        query,
        'website_widgets_export',
        'csv',
        filters,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { csv, export_job_id: exp.jobId, total: listed.data.length };
    });
  }

  // =========================================================================
  // 3. ALLOWED DOMAINS & IPS CRUD, IMPORT & EXPORT (api_allowed_origin)
  // =========================================================================

  async listAllowedOrigins(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const integration =
        filters.integration === 'all' ? null : String(filters.integration || 'website_widget');
      const kind = filters.kind && filters.kind !== 'all' ? String(filters.kind) : null;
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
      const page = Math.max(1, Number(filters.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(filters.limit) || 50));
      const offset = (page - 1) * limit;

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM api_allowed_origin
         WHERE ($1::text IS NULL OR integration = $1)
           AND ($2::text IS NULL OR kind = $2)
           AND ($3::text IS NULL OR value ILIKE $3 OR integration ILIKE $3)`,
        [integration, kind, search]
      );

      const res = await query(
        `SELECT * FROM api_allowed_origin
         WHERE ($1::text IS NULL OR integration = $1)
           AND ($2::text IS NULL OR kind = $2)
           AND ($3::text IS NULL OR value ILIKE $3 OR integration ILIKE $3)
         ORDER BY kind ASC, value ASC
         LIMIT $4 OFFSET $5`,
        [integration, kind, search, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => ({ ...r, id: String(r.id), institution_id: String(r.institution_id) })),
        total: countRes.rows[0].total,
        page,
        limit,
      };
    });
  }

  async getAllowedOrigin(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Allowed Origin Not Found', code: 'ALLOWED_ORIGIN_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT * FROM api_allowed_origin WHERE id = $1`, [id]);
      if (res.rows.length === 0) {
        throw new HttpException({ title: 'Allowed Origin Not Found', code: 'ALLOWED_ORIGIN_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { ...res.rows[0], id: String(res.rows[0].id), institution_id: String(res.rows[0].institution_id) };
    });
  }

  async createAllowedOrigin(dto: CreateWebsiteAllowedOriginDto) {
    const integration = (dto.integration || 'website_widget').trim();
    const cleanValue = this.normalizeOriginEntryValue(dto.kind, dto.value);

    return this.tenantDb.execute(async ({ query }) => {
      const dup = await query(
        `SELECT id FROM api_allowed_origin WHERE integration = $1 AND kind = $2 AND LOWER(value) = LOWER($3) LIMIT 1`,
        [integration, dto.kind, cleanValue]
      );
      if (dup.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Allowed Origin Already Exists',
            code: 'ALLOWED_ORIGIN_EXISTS',
            message: `${dto.kind} '${cleanValue}' is already whitelisted for ${integration}.`,
          },
          HttpStatus.CONFLICT
        );
      }

      const ins = await query(
        `INSERT INTO api_allowed_origin (integration, kind, value)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [integration, dto.kind, cleanValue]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id), institution_id: String(ins.rows[0].institution_id) };
    });
  }

  async updateAllowedOrigin(idRaw: string, dto: UpdateWebsiteAllowedOriginDto) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM api_allowed_origin WHERE id = $1`, [id]);
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Allowed Origin Not Found', code: 'ALLOWED_ORIGIN_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const cur = curRes.rows[0];
      const nextKind: 'domain' | 'ip' = dto.kind || cur.kind;
      const nextValue =
        dto.value !== undefined ? this.normalizeOriginEntryValue(nextKind, dto.value) : cur.value;
      const nextIntegration = dto.integration?.trim() || cur.integration;

      const dup = await query(
        `SELECT id FROM api_allowed_origin
         WHERE integration = $1 AND kind = $2 AND LOWER(value) = LOWER($3) AND id <> $4 LIMIT 1`,
        [nextIntegration, nextKind, nextValue, id]
      );
      if (dup.rows.length > 0) {
        throw new HttpException(
          { title: 'Allowed Origin Already Exists', code: 'ALLOWED_ORIGIN_EXISTS' },
          HttpStatus.CONFLICT
        );
      }

      const upd = await query(
        `UPDATE api_allowed_origin
         SET integration = $1, kind = $2, value = $3
         WHERE id = $4 RETURNING *`,
        [nextIntegration, nextKind, nextValue, id]
      );
      return { ...upd.rows[0], id: String(id), institution_id: String(upd.rows[0].institution_id) };
    });
  }

  async deleteAllowedOrigin(idRaw: string) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM api_allowed_origin WHERE id = $1 RETURNING id`, [id]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Allowed Origin Not Found', code: 'ALLOWED_ORIGIN_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id: String(id) };
    });
  }

  getAllowedOriginsImportTemplate(): string {
    return [
      'kind,value,integration',
      'domain,www.college.edu.in,website_widget',
      'domain,*.college.edu.in,website_widget',
    ].join('\n');
  }

  async importAllowedOrigins(dto: ImportWebsiteIntegrationCsvDto, user?: any) {
    const rows = this.parseCsvRows(dto.csv);
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const errors: Array<{ row: number; error: string }> = [];
      const createdIds: string[] = [];

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNum = i + 2;
        const kindRaw = (r.kind || '').trim().toLowerCase();
        const valRaw = (r.value || '').trim();
        const integration = (r.integration || 'website_widget').trim() || 'website_widget';

        if (kindRaw !== 'domain' && kindRaw !== 'ip') {
          errors.push({ row: rowNum, error: `Invalid kind '${kindRaw}' (must be domain or ip)` });
          continue;
        }

        let cleanVal = '';
        try {
          cleanVal = this.normalizeOriginEntryValue(kindRaw as 'domain' | 'ip', valRaw);
        } catch (err: any) {
          errors.push({ row: rowNum, error: err?.response?.message || `Invalid value '${valRaw}'` });
          continue;
        }

        const ins = await query(
          `INSERT INTO api_allowed_origin (integration, kind, value)
           VALUES ($1, $2, $3)
           ON CONFLICT (institution_id, integration, kind, value) DO UPDATE SET value = EXCLUDED.value
           RETURNING id`,
          [integration, kindRaw, cleanVal]
        );
        createdIds.push(String(ins.rows[0].id));
      }

      const okRows = rows.length - errors.length;
      const jobIns = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
         VALUES ('website_integration', 'api_allowed_origin', 'upsert', $1, $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id`,
        [
          errors.length > 0 && okRows === 0 ? 'failed' : 'done',
          rows.length,
          okRows,
          errors.length,
          JSON.stringify(errors),
          uid,
        ]
      );

      const errorCsv =
        errors.length > 0
          ? ['row,error', ...errors.map((e) => `${e.row},${this.escapeCsv(e.error)}`)].join('\n')
          : null;

      return {
        import_job_id: String(jobIns.rows[0].id),
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
        error_csv: errorCsv,
        created_origin_ids: createdIds,
      };
    });
  }

  async exportAllowedOrigins(filters: Record<string, any> = {}, user?: any) {
    const listed = await this.listAllowedOrigins({ ...filters, limit: 1000 });
    return this.tenantDb.execute(async ({ query }) => {
      const lines = ['id,integration,kind,value'];
      for (const o of listed.data) {
        lines.push([o.id, o.integration, o.kind, this.escapeCsv(o.value)].join(','));
      }
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(
        query,
        'website_allowed_origins_export',
        'csv',
        filters,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { csv, export_job_id: exp.jobId, total: listed.data.length };
    });
  }

  // =========================================================================
  // 4. BUSINESS RULE 1 & BUSINESS RULE 2: DOMAIN CHECK + PUBLISHED-ONLY FEEDS
  // =========================================================================

  /**
   * Business Rule 1: Each widget has a public token and only renders on allowed domains.
   */
  private async verifyWidgetAndAllowedOriginInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    publicTokenRaw: string,
    originHeader?: string,
    refererHeader?: string,
    clientIp?: string
  ) {
    const token = (publicTokenRaw || '').trim();
    if (!token) {
      throw new HttpException({ title: 'Widget Not Found', code: 'WIDGET_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }

    const wRes = await query(
      `SELECT * FROM website_widget WHERE public_token = $1 AND is_active = true LIMIT 1`,
      [token]
    );
    if (wRes.rows.length === 0) {
      throw new HttpException(
        {
          title: 'Widget Not Found',
          code: 'WIDGET_NOT_FOUND',
          message: 'Active website widget not found for this token.',
        },
        HttpStatus.NOT_FOUND
      );
    }
    const widget = wRes.rows[0];

    const originsRes = await query(
      `SELECT kind, value FROM api_allowed_origin WHERE integration = 'website_widget'`
    );
    const allowedDomains = originsRes.rows
      .filter((r: any) => r.kind === 'domain')
      .map((r: any) => String(r.value).toLowerCase());
    const allowedIps = originsRes.rows
      .filter((r: any) => r.kind === 'ip')
      .map((r: any) => String(r.value).toLowerCase());

    if (allowedDomains.length === 0 && allowedIps.length === 0) {
      throw new HttpException(
        {
          title: 'Widget Domain Not Allowed',
          code: 'WIDGET_DOMAIN_NOT_ALLOWED',
          message: 'No allowed domains are configured for website widget rendering in this college.',
        },
        HttpStatus.FORBIDDEN
      );
    }

    const callerHost = this.extractCallerHostname(originHeader) || this.extractCallerHostname(refererHeader);
    const normalizedIp = (clientIp || '').replace(/^::ffff:/i, '').trim().toLowerCase();

    let domainMatched = false;
    if (callerHost && allowedDomains.length > 0) {
      domainMatched = allowedDomains.some((pattern: string) => this.domainMatchesPattern(callerHost, pattern));
    }

    // Optional per-widget allowed_domains subset filter inside widget.config
    const widgetScopedDomains: string[] = Array.isArray(widget.config?.allowed_domains)
      ? widget.config.allowed_domains.map((d: any) => String(d).trim().toLowerCase()).filter(Boolean)
      : [];
    if (domainMatched && widgetScopedDomains.length > 0 && callerHost) {
      domainMatched = widgetScopedDomains.some((pattern: string) =>
        this.domainMatchesPattern(callerHost, pattern)
      );
    }

    const ipMatched =
      !callerHost &&
      Boolean(normalizedIp) &&
      allowedIps.length > 0 &&
      allowedIps.includes(normalizedIp);

    if (!domainMatched && !ipMatched) {
      throw new HttpException(
        {
          title: 'Widget Domain Not Allowed',
          code: 'WIDGET_DOMAIN_NOT_ALLOWED',
          message: callerHost
            ? `Domain '${callerHost}' is not in this college's allowed website domains.`
            : 'Request must originate from a whitelisted college website domain.',
        },
        HttpStatus.FORBIDDEN
      );
    }

    const cspDomains = allowedDomains
      .map((d: string) => `https://${d} http://${d}`)
      .join(' ')
      .trim();

    return {
      widget,
      callerHost,
      matchedOrigin: originHeader || (callerHost ? `https://${callerHost}` : '*'),
      frameAncestorsCsp: cspDomains ? `frame-ancestors ${cspDomains};` : "frame-ancestors 'none';",
    };
  }

  /**
   * Business Rule 2: Widgets read only published, public data.
   * Never returns unpublished, draft, declined, internal-audience, unapproved, or PII records.
   */
  private async buildPublishedWidgetFeedInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    widget: any,
    filters: Record<string, any> = {}
  ) {
    const instRes = await query(
      `SELECT i.code, i.name, i.type,
              ip.short_name, ip.institute_code, ip.website, ip.email, ip.phone, ip.established_year
       FROM institution i
       LEFT JOIN institution_profile ip ON ip.institution_id = i.id
       WHERE i.id = app_current_institution()
       LIMIT 1`
    );
    const institution = instRes.rows[0] || { name: 'Campus ERP College', code: 'CAMPUS' };
    const maxItems = Math.min(100, Math.max(1, Number(widget.config?.max_items) || 20));
    const qFilter = filters.q?.trim() ? `%${filters.q.trim()}%` : null;
    const deptFilter =
      filters.department_id && filters.department_id !== 'all' ? Number(filters.department_id) : null;
    const mediumFilter = filters.medium && filters.medium !== 'all' ? String(filters.medium) : null;

    const kind = String(widget.kind) as WebsiteWidgetKind;
    let payload: Record<string, any> = {};

    switch (kind) {
      case 'news_events':
      case 'notices': {
        // ONLY status = 'published', published_at <= now(), non-expired, and public audience { "all": true }
        const noticesRes = await query(
          `SELECT id, category, title, body, published_at, expires_at
           FROM notice
           WHERE status = 'published'
             AND published_at IS NOT NULL
             AND published_at <= now()
             AND (expires_at IS NULL OR expires_at > now())
             AND COALESCE((audience->>'all')::boolean, false) = true
             AND ($1::text IS NULL OR title ILIKE $1 OR COALESCE(body, '') ILIKE $1)
           ORDER BY published_at DESC, id DESC
           LIMIT $2`,
          [qFilter, maxItems]
        );

        let eventsRows: any[] = [];
        if (kind === 'news_events' && widget.config?.show_events !== false) {
          // ONLY approval_status = 'approved' AND status IN ('planned', 'completed') — never cancelled or unapproved
          const eventsRes = await query(
            `SELECT e.id, e.category, e.level, e.title, e.description, e.starts_at, e.ends_at, e.venue, e.status, e.share_slug,
                    d.name AS department_name
             FROM event e
             LEFT JOIN department d ON d.id = e.department_id
             WHERE e.approval_status = 'approved'
               AND e.status IN ('planned', 'completed')
               AND ($1::text IS NULL OR e.title ILIKE $1 OR COALESCE(e.description, '') ILIKE $1)
             ORDER BY e.starts_at DESC, e.id DESC
             LIMIT $2`,
            [qFilter, maxItems]
          );
          eventsRows = eventsRes.rows.map((ev: any) => ({
            id: String(ev.id),
            category: ev.category,
            level: ev.level,
            title: ev.title,
            description: ev.description,
            venue: ev.venue,
            status: ev.status,
            share_slug: ev.share_slug,
            department_name: ev.department_name,
            starts_at_ist: this.formatIstDateTime(ev.starts_at),
            ends_at_ist: this.formatIstDateTime(ev.ends_at),
          }));
        }

        payload = {
          notices: noticesRes.rows.map((n: any) => ({
            id: String(n.id),
            category: n.category || 'General',
            title: n.title,
            body: n.body,
            published_on_ist: this.formatIstDate(n.published_at),
          })),
          events: eventsRows,
        };
        break;
      }

      case 'grievance_portal':
      case 'caste_discrimination_portal': {
        // ONLY public grievance committees & active lookup categories — NEVER individual private grievance rows!
        const catsRes = await query(
          `SELECT id, code, label
           FROM lookup_value
           WHERE list_code = 'grievance_category' AND is_active = true
           ORDER BY sort_order ASC, label ASC`
        );
        const commsRes = await query(
          `SELECT id, name, purpose
           FROM committee
           WHERE is_public = true AND handles_grievances = true
           ORDER BY name ASC`
        );
        const resolvedStatsRes = await query(
          `SELECT COUNT(*) FILTER (WHERE status IN ('resolved', 'closed'))::int AS resolved_count
           FROM grievance`
        );

        payload = {
          portal_mode:
            kind === 'caste_discrimination_portal'
              ? 'ugc_caste_discrimination_redressal'
              : 'general_grievance_redressal',
          allow_anonymous: widget.config?.allow_anonymous !== false,
          helpline_notice:
            widget.config?.helpline_notice ||
            'Complaints are acknowledged with a unique tracking ticket number and routed to the statutory redressal committee.',
          categories:
            kind === 'caste_discrimination_portal'
              ? [
                  { code: 'caste_sc_st', label: 'SC / ST Discrimination Complaint' },
                  { code: 'caste_obc', label: 'OBC Equal Opportunity Grievance' },
                  ...catsRes.rows.map((c: any) => ({ id: String(c.id), code: c.code, label: c.label })),
                ]
              : catsRes.rows.length > 0
              ? catsRes.rows.map((c: any) => ({ id: String(c.id), code: c.code, label: c.label }))
              : [
                  { code: 'academic', label: 'Academic & Examination' },
                  { code: 'campus_facilities', label: 'Campus Infrastructure & Hostel' },
                  { code: 'anti_ragging', label: 'Anti-Ragging / Student Welfare' },
                ],
          public_redressal_committees: commsRes.rows.map((c: any) => ({
            id: String(c.id),
            name: c.name,
            purpose: c.purpose,
          })),
          public_statistics: {
            resolved_grievances_count: resolvedStatsRes.rows[0]?.resolved_count || 0,
          },
        };
        break;
      }

      case 'lms_login': {
        const pubCoursesRes = await query(
          `SELECT lc.id, lc.title, lc.description, lc.public_slug, lc.self_enrol
           FROM lms_course lc
           WHERE lc.is_published = true
             AND lc.visibility IN ('public', 'global')
           ORDER BY lc.id DESC
           LIMIT 6`
        );
        payload = {
          login_portal: {
            sso_enabled: Boolean(widget.config?.sso_enabled),
            login_url: widget.config?.login_url || '/login?redirect=/lms',
            support_email: institution.email || null,
            cta_label: widget.config?.cta_label || 'Sign in to Institute LMS',
          },
          featured_published_courses: pubCoursesRes.rows.map((c: any) => ({
            id: String(c.id),
            title: c.title,
            description: c.description,
            public_slug: c.public_slug,
            self_enrol: c.self_enrol,
          })),
        };
        break;
      }

      case 'online_courses': {
        // ONLY is_published = true AND visibility IN ('public', 'global')
        const coursesRes = await query(
          `SELECT lc.id, lc.title, lc.description, lc.visibility, lc.public_slug, lc.self_enrol,
                  TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS instructor_name,
                  d.name AS department_name,
                  (SELECT COUNT(*)::int FROM lms_module lm WHERE lm.lms_course_id = lc.id) AS modules_count,
                  (SELECT COUNT(*)::int FROM lms_content lcnt
                   JOIN lms_module lm2 ON lm2.id = lcnt.module_id
                   WHERE lm2.lms_course_id = lc.id AND lcnt.approval_status = 'approved') AS approved_lessons_count,
                  (SELECT ROUND(AVG(lr.rating)::numeric, 2)::text FROM lms_rating lr WHERE lr.lms_course_id = lc.id) AS avg_rating
           FROM lms_course lc
           JOIN employee e ON e.id = lc.owner_id
           JOIN person p ON p.id = e.person_id
           LEFT JOIN department d ON d.id = e.department_id
           WHERE lc.is_published = true
             AND lc.visibility IN ('public', 'global')
             AND ($1::text IS NULL OR lc.title ILIKE $1 OR COALESCE(lc.description, '') ILIKE $1)
           ORDER BY lc.id DESC
           LIMIT $2`,
          [qFilter, maxItems]
        );

        payload = {
          courses: coursesRes.rows.map((c: any) => ({
            id: String(c.id),
            title: c.title,
            description: c.description,
            visibility: c.visibility,
            public_slug: c.public_slug,
            self_enrol: c.self_enrol,
            instructor_name: c.instructor_name,
            department_name: c.department_name,
            modules_count: c.modules_count,
            approved_lessons_count: c.approved_lessons_count,
            avg_rating: c.avg_rating || null,
          })),
        };
        break;
      }

      case 'alumni_portal': {
        // ONLY mentor-willing alumni (public professional fields only — never phone, personal email, address, or fee records)
        const mentorsRes = await query(
          `SELECT a.id, a.current_org, a.designation, a.city,
                  TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS alumni_name
           FROM alumnus a
           JOIN student s ON s.id = a.student_id
           JOIN person p ON p.id = s.person_id
           WHERE a.is_mentor_willing = true
             AND ($1::text IS NULL OR p.first_name ILIKE $1 OR COALESCE(a.current_org, '') ILIKE $1)
           ORDER BY a.id DESC
           LIMIT $2`,
          [qFilter, maxItems]
        );
        const alumniEventsRes = await query(
          `SELECT id, title, description, starts_at, venue, status
           FROM event
           WHERE approval_status = 'approved'
             AND status IN ('planned', 'completed')
             AND (LOWER(COALESCE(category, '')) LIKE '%alumn%' OR LOWER(title) LIKE '%alumn%')
           ORDER BY starts_at DESC
           LIMIT 10`
        );

        payload = {
          mentors: mentorsRes.rows.map((m: any) => ({
            id: String(m.id),
            alumni_name: m.alumni_name,
            current_org: m.current_org,
            designation: m.designation,
            city: m.city,
          })),
          alumni_events: alumniEventsRes.rows.map((ev: any) => ({
            id: String(ev.id),
            title: ev.title,
            description: ev.description,
            venue: ev.venue,
            status: ev.status,
            starts_at_ist: this.formatIstDateTime(ev.starts_at),
          })),
        };
        break;
      }

      case 'feedback_analysis': {
        // ONLY feedback_survey with analysis_public = true AND is_blocked = false; aggregated stats only!
        const surveysRes = await query(
          `SELECT fs.id, fs.title, fs.stage, fs.opens_at, fs.closes_at,
                  ft.name AS feedback_type_name, ft.stakeholder,
                  (SELECT COUNT(*)::int FROM feedback_response fr WHERE fr.survey_id = fs.id) AS responses_count
           FROM feedback_survey fs
           JOIN feedback_type ft ON ft.id = fs.type_id
           WHERE fs.analysis_public = true
             AND fs.is_blocked = false
             AND ($1::text IS NULL OR fs.title ILIKE $1)
           ORDER BY fs.id DESC
           LIMIT $2`,
          [qFilter, maxItems]
        );

        const surveyIds = surveysRes.rows.map((s: any) => Number(s.id));
        const actionsBySurvey = new Map<number, any[]>();
        const avgBySurvey = new Map<number, string | null>();

        if (surveyIds.length > 0) {
          const actRes = await query(
            `SELECT survey_id, action_taken, done_on
             FROM feedback_action
             WHERE survey_id = ANY($1::bigint[])
             ORDER BY id ASC`,
            [surveyIds]
          );
          const respRes = await query(
            `SELECT survey_id, answers
             FROM feedback_response
             WHERE survey_id = ANY($1::bigint[])`,
            [surveyIds]
          );

          for (const a of actRes.rows) {
            const sid = Number(a.survey_id);
            const arr = actionsBySurvey.get(sid) || [];
            arr.push({
              action_taken: a.action_taken,
              done_on_ist: this.formatIstDate(a.done_on),
            });
            actionsBySurvey.set(sid, arr);
          }

          // Compute aggregated numeric average across numeric answers without leaking any individual response
          const sums = new Map<number, { total: number; count: number }>();
          for (const r of respRes.rows) {
            const sid = Number(r.survey_id);
            const vals = Object.values(r.answers || {});
            for (const v of vals) {
              const num = Number(v);
              if (Number.isFinite(num) && num >= 0 && num <= 10) {
                const cur = sums.get(sid) || { total: 0, count: 0 };
                cur.total += num;
                cur.count += 1;
                sums.set(sid, cur);
              }
            }
          }
          for (const [sid, agg] of sums.entries()) {
            avgBySurvey.set(sid, agg.count > 0 ? (agg.total / agg.count).toFixed(2) : null);
          }
        }

        payload = {
          surveys: surveysRes.rows.map((s: any) => ({
            id: String(s.id),
            title: s.title,
            feedback_type_name: s.feedback_type_name,
            stakeholder: s.stakeholder,
            stage: s.stage,
            responses_count: s.responses_count,
            average_rating: avgBySurvey.get(Number(s.id)) ?? null,
            actions_taken: actionsBySurvey.get(Number(s.id)) || [],
          })),
        };
        break;
      }

      case 'faculty_profile': {
        // ONLY active teaching faculty (left_on IS NULL) and ONLY approved faculty_achievement rows — zero HR/payroll PII!
        const facRes = await query(
          `SELECT e.id, e.designation, e.cadre,
                  sal.label AS salutation,
                  TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS full_name,
                  d.id AS department_id, d.code AS department_code, d.name AS department_name
           FROM employee e
           JOIN person p ON p.id = e.person_id
           LEFT JOIN department d ON d.id = e.department_id
           LEFT JOIN lookup_value sal ON sal.id = e.salutation_id
           WHERE e.staff_type = 'teaching'
             AND e.left_on IS NULL
             AND ($1::bigint IS NULL OR e.department_id = $1)
             AND ($2::text IS NULL OR
                  p.first_name ILIKE $2 OR
                  COALESCE(p.last_name, '') ILIKE $2 OR
                  e.designation ILIKE $2 OR
                  COALESCE(d.name, '') ILIKE $2)
           ORDER BY d.name ASC NULLS LAST, p.first_name ASC
           LIMIT $3`,
          [deptFilter, qFilter, maxItems]
        );

        const empIds = facRes.rows.map((f: any) => Number(f.id));
        const achByEmp = new Map<number, any[]>();
        if (empIds.length > 0) {
          const achRes = await query(
            `SELECT id, employee_id, kind, title, organisation,
                    EXTRACT(YEAR FROM from_date)::int AS year
             FROM faculty_achievement
             WHERE employee_id = ANY($1::bigint[])
               AND status = 'approved'
             ORDER BY from_date DESC NULLS LAST, id DESC`,
            [empIds]
          );
          for (const a of achRes.rows) {
            const eid = Number(a.employee_id);
            const arr = achByEmp.get(eid) || [];
            arr.push({
              id: String(a.id),
              kind: a.kind,
              title: a.title,
              organisation: a.organisation || null,
              year: a.year || null,
            });
            achByEmp.set(eid, arr);
          }
        }

        payload = {
          faculty: facRes.rows.map((f: any) => ({
            id: String(f.id),
            display_name: [f.salutation, f.full_name].filter(Boolean).join(' '),
            designation: f.designation,
            cadre: f.cadre,
            department_code: f.department_code,
            department_name: f.department_name,
            approved_achievements: achByEmp.get(Number(f.id)) || [],
          })),
        };
        break;
      }

      case 'committee_meetings': {
        // ONLY committee WHERE is_public = true and non-cancelled meetings
        const commRes = await query(
          `SELECT c.id, c.name, c.purpose, c.handles_grievances, d.name AS department_name
           FROM committee c
           LEFT JOIN department d ON d.id = c.department_id
           WHERE c.is_public = true
             AND ($1::text IS NULL OR c.name ILIKE $1 OR COALESCE(c.purpose, '') ILIKE $1)
           ORDER BY c.name ASC
           LIMIT $2`,
          [qFilter, maxItems]
        );

        const commIds = commRes.rows.map((c: any) => Number(c.id));
        const membersByComm = new Map<number, any[]>();
        const meetingsByComm = new Map<number, any[]>();

        if (commIds.length > 0) {
          const memRes = await query(
            `SELECT cm.committee_id, cm.role,
                    TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS member_name
             FROM committee_member cm
             JOIN person p ON p.id = cm.person_id
             WHERE cm.committee_id = ANY($1::bigint[])
             ORDER BY cm.role ASC`,
            [commIds]
          );
          const mtgRes = await query(
            `SELECT id, committee_id, title, scheduled_at, mode, status, minutes
             FROM meeting
             WHERE committee_id = ANY($1::bigint[])
               AND status IN ('scheduled', 'completed', 'rescheduled')
             ORDER BY scheduled_at DESC`,
            [commIds]
          );

          for (const m of memRes.rows) {
            const cid = Number(m.committee_id);
            const arr = membersByComm.get(cid) || [];
            arr.push({ member_name: m.member_name, role: m.role });
            membersByComm.set(cid, arr);
          }

          for (const mt of mtgRes.rows) {
            const cid = Number(mt.committee_id);
            const arr = meetingsByComm.get(cid) || [];
            arr.push({
              id: String(mt.id),
              title: mt.title,
              scheduled_at_ist: this.formatIstDateTime(mt.scheduled_at),
              mode: mt.mode,
              status: mt.status,
              published_minutes: mt.status === 'completed' ? mt.minutes || null : null,
            });
            meetingsByComm.set(cid, arr);
          }
        }

        payload = {
          committees: commRes.rows.map((c: any) => ({
            id: String(c.id),
            name: c.name,
            purpose: c.purpose,
            handles_grievances: c.handles_grievances,
            department_name: c.department_name || 'Institute Level',
            members: membersByComm.get(Number(c.id)) || [],
            meetings: meetingsByComm.get(Number(c.id)) || [],
          })),
        };
        break;
      }

      case 'library_opac': {
        // Public bibliographic catalog with copy availability counts — zero loan/member/fine records!
        const titlesRes = await query(
          `SELECT lt.id, lt.title, lt.authors, lt.isbn, lt.publisher, lt.edition, lt.medium,
                  lt.resource_type, lt.category, lt.e_resource_url,
                  d.name AS department_name,
                  COUNT(lc.id) FILTER (WHERE lc.status = 'available')::int AS available_copies,
                  COUNT(lc.id) FILTER (WHERE lc.status NOT IN ('discarded', 'missing'))::int AS total_copies,
                  ARRAY_REMOVE(ARRAY_AGG(DISTINCT lc.shelf), NULL) AS shelves
           FROM library_title lt
           LEFT JOIN library_copy lc ON lc.title_id = lt.id
           LEFT JOIN department d ON d.id = lt.department_id
           WHERE ($1::text IS NULL OR
                  lt.title ILIKE $1 OR
                  COALESCE(lt.authors, '') ILIKE $1 OR
                  COALESCE(lt.isbn, '') ILIKE $1 OR
                  COALESCE(lt.category, '') ILIKE $1)
             AND ($2::text IS NULL OR lt.medium = $2 OR lt.resource_type = $2)
           GROUP BY lt.id, d.name
           ORDER BY lt.title ASC
           LIMIT $3`,
          [qFilter, mediumFilter, maxItems]
        );

        payload = {
          catalog: titlesRes.rows.map((t: any) => ({
            id: String(t.id),
            title: t.title,
            authors: t.authors,
            isbn: t.isbn,
            publisher: t.publisher,
            edition: t.edition,
            medium: t.medium || t.resource_type,
            category: t.category,
            department_name: t.department_name,
            e_resource_url: t.e_resource_url || null,
            available_copies: t.available_copies,
            total_copies: t.total_copies,
            shelves: t.shelves || [],
          })),
        };
        break;
      }

      case 'online_admission':
      case 'enquiry_form':
      case 'crm_web_widget': {
        const formsRes = await query(
          `SELECT id, title, purpose, public_slug
           FROM form_definition
           WHERE status = 'open' AND audience = 'public'
           ORDER BY id DESC`
        );
        const progsRes = await query(
          `SELECT id, code, name, level, sanctioned_intake
           FROM program
           WHERE is_active = true
           ORDER BY name ASC`
        );
        payload = {
          open_public_forms: formsRes.rows.map((f: any) => ({ ...f, id: String(f.id) })),
          active_programs: progsRes.rows.map((p: any) => ({ ...p, id: String(p.id) })),
        };
        break;
      }

      case 'placement_openings': {
        const jobsRes = await query(
          `SELECT jo.id, jo.title, jo.kind, jo.apply_by, jo.share_slug, co.name AS company_name, co.sector
           FROM job_opening jo
           JOIN company co ON co.id = jo.company_id
           WHERE jo.share_slug IS NOT NULL
             AND (jo.apply_by IS NULL OR jo.apply_by >= CURRENT_DATE)
           ORDER BY jo.apply_by ASC NULLS LAST, jo.id DESC
           LIMIT $1`,
          [maxItems]
        );
        payload = {
          openings: jobsRes.rows.map((j: any) => ({
            id: String(j.id),
            title: j.title,
            kind: j.kind,
            company_name: j.company_name,
            sector: j.sector,
            share_slug: j.share_slug,
            apply_by_ist: this.formatIstDate(j.apply_by),
          })),
        };
        break;
      }

      default: {
        payload = { items: [] };
      }
    }

    return {
      widget: {
        id: String(widget.id),
        kind: widget.kind,
        title: widget.title,
        public_token: widget.public_token,
        config: widget.config || {},
      },
      institution: {
        code: institution.code,
        name: institution.name,
        short_name: institution.short_name || null,
        institute_code: institution.institute_code || null,
        website: institution.website || null,
      },
      published_only: true,
      generated_at_ist: this.formatIstDateTime(new Date()),
      data: payload,
    };
  }

  async previewWidgetForAdmin(idRaw: string, filters: Record<string, any> = {}) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException({ title: 'Widget Not Found', code: 'WIDGET_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return this.tenantDb.execute(async ({ query }) => {
      const wRes = await query(`SELECT * FROM website_widget WHERE id = $1`, [id]);
      if (wRes.rows.length === 0) {
        throw new HttpException({ title: 'Widget Not Found', code: 'WIDGET_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      return this.buildPublishedWidgetFeedInTx(query, wRes.rows[0], filters);
    });
  }

  async renderPublicWidget(
    publicToken: string,
    filters: Record<string, any>,
    originHeader?: string,
    refererHeader?: string,
    clientIp?: string
  ) {
    return this.tenantDb.execute(async ({ query }) => {
      const verified = await this.verifyWidgetAndAllowedOriginInTx(
        query,
        publicToken,
        originHeader,
        refererHeader,
        clientIp
      );
      const feed = await this.buildPublishedWidgetFeedInTx(query, verified.widget, filters);
      return {
        ...feed,
        security: {
          matched_domain: verified.callerHost,
          matched_origin: verified.matchedOrigin,
          frame_ancestors_csp: verified.frameAncestorsCsp,
        },
      };
    });
  }

  async renderPublicEmbedScript(
    publicToken: string,
    hostHeader: string,
    originHeader?: string,
    refererHeader?: string,
    clientIp?: string
  ) {
    return this.tenantDb.execute(async ({ query }) => {
      const verified = await this.verifyWidgetAndAllowedOriginInTx(
        query,
        publicToken,
        originHeader,
        refererHeader,
        clientIp
      );
      const decorated = this.decorateWidgetEmbeds(verified.widget, hostHeader);
      const js = `(function(){var containers=document.querySelectorAll('[data-campus-widget="${verified.widget.public_token}"]');for(var i=0;i<containers.length;i++){var f=document.createElement('iframe');f.src=${JSON.stringify(
        decorated.public_url
      )};f.width='100%';f.height='560';f.style.border='1px solid #D5DBD7';f.style.borderRadius='8px';f.title=${JSON.stringify(
        verified.widget.title
      )};containers[i].innerHTML='';containers[i].appendChild(f);}})();`;

      return {
        script: js,
        matchedOrigin: verified.matchedOrigin,
        frameAncestorsCsp: verified.frameAncestorsCsp,
      };
    });
  }

  async submitPublicGrievance(
    publicToken: string,
    dto: SubmitPublicGrievanceWidgetDto,
    originHeader?: string,
    refererHeader?: string,
    clientIp?: string
  ) {
    return this.tenantDb.execute(async ({ query }) => {
      const verified = await this.verifyWidgetAndAllowedOriginInTx(
        query,
        publicToken,
        originHeader,
        refererHeader,
        clientIp
      );
      if (
        verified.widget.kind !== 'grievance_portal' &&
        verified.widget.kind !== 'caste_discrimination_portal'
      ) {
        throw new HttpException(
          {
            title: 'Unsupported Widget Action',
            code: 'WIDGET_ACTION_NOT_SUPPORTED',
            message: 'This widget does not accept grievance submissions.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const isAnonymous = Boolean(dto.is_anonymous);
      let personId: number | null = null;

      if (!isAnonymous && dto.email?.trim()) {
        const existingPerson = await query(`SELECT id FROM person WHERE LOWER(email::text) = LOWER($1) LIMIT 1`, [
          dto.email.trim(),
        ]);
        if (existingPerson.rows[0]?.id) {
          personId = Number(existingPerson.rows[0].id);
        }
      }

      if (!personId) {
        const fullName = isAnonymous
          ? 'Anonymous Website Complainant'
          : (dto.complainant_name || 'Website Visitor').trim();
        const parts = fullName.split(/\s+/);
        const firstName = parts[0] || 'Visitor';
        const lastName = parts.slice(1).join(' ') || null;
        const pIns = await query(
          `INSERT INTO person (first_name, last_name, email, phone)
           VALUES ($1, $2, $3, $4)
           RETURNING id`,
          [
            firstName,
            lastName,
            isAnonymous ? null : dto.email?.trim() || null,
            isAnonymous ? null : dto.phone?.trim() || null,
          ]
        );
        personId = Number(pIns.rows[0].id);
      }

      let committeeId: number | null = null;
      if (dto.committee_id) {
        const cCheck = await query(
          `SELECT id FROM committee WHERE id = $1 AND is_public = true AND handles_grievances = true`,
          [Number(dto.committee_id)]
        );
        if (cCheck.rows[0]?.id) committeeId = Number(cCheck.rows[0].id);
      }

      const prefix = verified.widget.kind === 'caste_discrimination_portal' ? 'CBD' : 'GRV';
      const ticketNo = `${prefix}-${this.tenantDb.institutionId}-${Date.now().toString().slice(-6)}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`;
      const submissionToken = `grvtok_${crypto.randomBytes(8).toString('hex')}`;

      const category =
        verified.widget.kind === 'caste_discrimination_portal'
          ? dto.category?.trim() || 'caste_based_discrimination'
          : dto.category?.trim() || 'general_website_grievance';

      const gIns = await query(
        `INSERT INTO grievance (
           ticket_no, raised_by, stakeholder, category, subject, description,
           committee_id, status, is_anonymous, public_token
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'submitted', $8, $9)
         RETURNING id, ticket_no, category, status, created_at`,
        [
          ticketNo,
          personId,
          dto.stakeholder || 'student',
          category,
          dto.subject.trim(),
          dto.description.trim(),
          committeeId,
          isAnonymous,
          submissionToken,
        ]
      );

      return {
        ticket_no: gIns.rows[0].ticket_no,
        category: gIns.rows[0].category,
        status: gIns.rows[0].status,
        submitted_at_ist: this.formatIstDateTime(gIns.rows[0].created_at),
      };
    });
  }

  async trackPublicGrievanceStatus(
    publicToken: string,
    ticketNoRaw: string,
    originHeader?: string,
    refererHeader?: string,
    clientIp?: string
  ) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.verifyWidgetAndAllowedOriginInTx(query, publicToken, originHeader, refererHeader, clientIp);
      const res = await query(
        `SELECT g.ticket_no, g.category, g.status, g.created_at, g.closed_at,
                (SELECT COUNT(*)::int FROM grievance_update gu WHERE gu.grievance_id = g.id) AS updates_count
         FROM grievance g
         WHERE UPPER(g.ticket_no) = UPPER($1)
         LIMIT 1`,
        [(ticketNoRaw || '').trim()]
      );
      if (res.rows.length === 0) {
        throw new HttpException({ title: 'Ticket Not Found', code: 'GRIEVANCE_TICKET_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const row = res.rows[0];
      return {
        ticket_no: row.ticket_no,
        category: row.category,
        status: row.status,
        created_at_ist: this.formatIstDateTime(row.created_at),
        closed_at_ist: this.formatIstDateTime(row.closed_at),
        updates_count: row.updates_count,
      };
    });
  }

  // =========================================================================
  // 5. EDITABLE DOCUMENT_TEMPLATE & WORKER PDF PRINT
  // =========================================================================

  async upsertTemplate(dto: UpsertWebsiteIntegrationTemplateDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      if (dto.is_default) {
        await query(
          `UPDATE document_template SET is_default = false
           WHERE module_code = 'website_integration' AND kind = 'other'`
        );
      }

      const defaultBody =
        '<div><h3>Whitelisted Website Domains & IPs</h3>{{allowed_domains_html}}<h3>Active Website Widgets & Embed Tokens</h3>{{widgets_table_html}}</div>';
      const layout = {
        header_html:
          dto.header_html ||
          '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — Website Integration Kit</h2></header>',
        footer_html:
          dto.footer_html ||
          '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Printed on {{printed_timestamp}}</footer>',
      };

      if (dto.id) {
        const upd = await query(
          `UPDATE document_template
           SET name = $1,
               orientation = COALESCE($2, orientation),
               layout = $3::jsonb,
               body_html = COALESCE($4, body_html),
               is_default = COALESCE($5, is_default)
           WHERE id = $6 AND module_code = 'website_integration'
           RETURNING *`,
          [
            dto.name.trim(),
            dto.orientation || 'portrait',
            JSON.stringify(layout),
            dto.body_html || null,
            dto.is_default !== undefined ? dto.is_default : true,
            Number(dto.id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND' }, HttpStatus.NOT_FOUND);
        }
        return { ...upd.rows[0], id: String(upd.rows[0].id) };
      }

      const ins = await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, layout, body_html,
           parameters, is_default, is_active, created_by
         )
         VALUES (
           'website_integration', 'other', $1, 'A4', $2, $3::jsonb, $4,
           ARRAY['institute_name','institute_code','allowed_domains_html','widgets_table_html','printed_timestamp'],
           $5, true, $6
         )
         RETURNING *`,
        [
          dto.name.trim(),
          dto.orientation || 'portrait',
          JSON.stringify(layout),
          dto.body_html || defaultBody,
          dto.is_default !== false,
          uid,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  private interpolate(html: string, vars: Record<string, string>): string {
    return (html || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, k) => vars[k] ?? '');
  }

  async printIntegrationGuide(dto: PrintWebsiteIntegrationDto, user?: any, hostHeader = 'localhost:3000') {
    return this.tenantDb.execute(async ({ query }) => {
      const defaultTmpl = await this.ensureDefaultPrintTemplateInTx(query);
      let tmplRow = defaultTmpl;

      if (dto.template_id) {
        const tRes = await query(
          `SELECT * FROM document_template WHERE id = $1 AND module_code = 'website_integration'`,
          [Number(dto.template_id)]
        );
        if (tRes.rows[0]) tmplRow = tRes.rows[0];
      }

      const instRes = await query(`SELECT code, name FROM institution WHERE id = app_current_institution()`);
      const originsRes = await query(
        `SELECT * FROM api_allowed_origin WHERE integration = 'website_widget' ORDER BY kind ASC, value ASC`
      );
      const widgetsRes = await query(
        `SELECT * FROM website_widget
         WHERE ($1::bigint IS NULL OR id = $1)
           AND ($2::text IS NULL OR kind = $2)
         ORDER BY id ASC`,
        [dto.widget_id ? Number(dto.widget_id) : null, dto.kind && dto.kind !== 'all' ? dto.kind : null]
      );

      const instName = instRes.rows[0]?.name || 'Campus ERP College';
      const instCode = instRes.rows[0]?.code || 'CAMPUS';
      const printedTs = this.formatIstDateTime(new Date()) || '';

      const originsHtml =
        originsRes.rows.length > 0
          ? `<ul>${originsRes.rows
              .map((o: any) => `<li><strong>${o.kind.toUpperCase()}:</strong> ${o.value}</li>`)
              .join('')}</ul>`
          : '<p>No allowed domains configured yet.</p>';

      const widgetsHtml = `<table border="1" cellspacing="0" cellpadding="5" width="100%"><thead><tr><th>Portal / Widget</th><th>Kind</th><th>Status</th><th>Public Embed URL</th></tr></thead><tbody>${widgetsRes.rows
        .map((w: any) => {
          const dec = this.decorateWidgetEmbeds(w, hostHeader);
          return `<tr><td>${dec.title}</td><td>${dec.kind}</td><td>${
            dec.is_active ? 'Active' : 'Inactive'
          }</td><td>${dec.public_url}</td></tr>`;
        })
        .join('')}</tbody></table>`;

      const vars = {
        institute_name: instName,
        institute_code: instCode,
        allowed_domains_html: originsHtml,
        widgets_table_html: widgetsHtml,
        printed_timestamp: printedTs,
      };

      const headerHtml = this.interpolate(tmplRow.layout?.header_html || '', vars);
      const bodyHtml = this.interpolate(tmplRow.body_html || '', vars);
      const footerHtml = this.interpolate(tmplRow.layout?.footer_html || '', vars);

      const renderedHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${headerHtml}${bodyHtml}${footerHtml}</body></html>`;
      const pdfBuf = this.buildValidPdfBuffer(renderedHtml, tmplRow.orientation || 'portrait');
      const exp = await this.recordExportJobInTx(
        query,
        'print_website_integration_guide',
        'pdf',
        dto as any,
        pdfBuf,
        user?.userId
      );

      return {
        template_id: String(tmplRow.id),
        template_name: tmplRow.name,
        orientation: tmplRow.orientation || 'portrait',
        export_job_id: exp.jobId,
        file_id: exp.fileId,
        rendered_html: renderedHtml,
        pdf_base64: pdfBuf.toString('base64'),
      };
    });
  }
}
