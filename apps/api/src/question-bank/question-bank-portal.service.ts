import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { TenantDbService } from '../database/tenant-db.service.js';
import { BLOOM_LABELS, QuestionBankService } from './question-bank.service.js';
import {
  InitiateForgotPasswordDto,
  QuestionBankPrintDto,
  ResetForgotPasswordDto,
  SaveQuestionBankScreenPreferenceDto,
  UpdateForgotPasswordPolicyDto,
  UpdateInstituteLoginUrlSettingsDto,
  UpdateQuestionBankSettingsDto,
  UpsertQuestionBankTemplateDto,
} from './dto/question-bank.dto.js';

@Injectable()
export class QuestionBankPortalService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly core: QuestionBankService
  ) {}

  private escapeHtml(val: unknown): string {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private interpolate(template: string, vars: Record<string, string>): string {
    let out = template || '';
    for (const [k, v] of Object.entries(vars)) {
      out = out.split(`{{${k}}}`).join(v);
    }
    return out;
  }

  private maskTarget(target: string): string {
    const t = (target || '').trim();
    if (t.includes('@')) {
      const [local, dom] = t.split('@');
      const prefix = local.slice(0, Math.min(2, local.length));
      return `${prefix}***@${dom}`;
    }
    if (t.length > 4) {
      return `${'*'.repeat(t.length - 4)}${t.slice(-4)}`;
    }
    return '***';
  }

  private buildPdfBuffer(renderedHtml: string, orientation = 'portrait'): Buffer {
    const plainText = (renderedHtml || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800)
      .replace(/[()\\]/g, '');

    const streamContent = `BT /F1 10 Tf 36 760 Td (${plainText || 'Campus ERP Question Bank Document'}) Tj ET`;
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

  // =========================================================================
  // 1. INSTITUTE LOGIN URL SUB-MODULE (Tables: question, paper_set, paper_question + tenant_domain)
  // =========================================================================

  private defaultPortalAccessSettings(instEmail?: string | null) {
    return {
      login_banner_title: 'Campus ERP Question Bank & Paper Setter Portal',
      login_instructions:
        'Sign in through your official college domain URL using your institutional email or employee username. Mobile apps sign in using the college code below.',
      paper_setter_notice:
        'Tag every question with Course, Syllabus Unit, Course Outcome (CO), Performance Indicator (PI), and Bloom Taxonomy Level before assembling paper sets.',
      support_email: instEmail || 'examcell@campus-erp.edu.in',
      support_phone: '+91-80-26540100',
      show_mobile_institution_code: true,
    };
  }

  async getInstituteLoginUrlWorkspace(requestHost?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const instRes = await query(
        `SELECT i.id::text, i.code, i.name, i.type,
                ip.short_name, ip.institute_code, ip.email, ip.phone, ip.website
         FROM institution i
         LEFT JOIN institution_profile ip ON ip.institution_id = i.id
         WHERE i.id = app_current_institution()`
      );
      const inst = instRes.rows[0] || { code: 'campus', name: 'Campus ERP College', type: 'autonomous_college' };

      const domRes = await query(
        `SELECT hostname::text AS hostname, is_primary
         FROM tenant_domain
         ORDER BY is_primary DESC, id ASC`
      );
      const primaryHost =
        domRes.rows[0]?.hostname || (requestHost ? requestHost.split(':')[0] : `${inst.code}.localhost`);
      const isLocal =
        primaryHost.includes('localhost') || primaryHost.endsWith('.test') || primaryHost.startsWith('127.');
      const protocol = isLocal ? 'http' : 'https';
      const portPart = requestHost && requestHost.includes(':') && isLocal ? `:${requestHost.split(':')[1]}` : '';
      const baseOrigin = `${protocol}://${primaryHost}${portPart}`;

      const settingRes = await query(
        `SELECT value, updated_at
         FROM module_setting
         WHERE module_code = 'question_bank' AND key = 'portal_access'`
      );
      const portalSettings = {
        ...this.defaultPortalAccessSettings(inst.email),
        ...(settingRes.rows[0]?.value || {}),
      };

      const summaryRes = await query(
        `SELECT
           (SELECT COUNT(*)::int FROM question) AS total_questions,
           (SELECT COUNT(*)::int FROM question WHERE is_active = true) AS active_questions,
           (SELECT COUNT(DISTINCT course_id)::int FROM question WHERE is_active = true) AS courses_covered,
           (SELECT COUNT(*)::int FROM paper_set) AS total_paper_sets,
           (SELECT COUNT(*)::int
            FROM paper_set ps
            JOIN exam_paper ep ON ep.id = ps.paper_id
            JOIN exam e ON e.id = ep.exam_id
            WHERE e.status = 'published') AS published_paper_sets,
           (SELECT COUNT(*)::int FROM paper_question) AS total_paper_questions`
      );

      const courseCoverageRes = await query(
        `SELECT c.id::text AS course_id, c.code AS course_code, c.title AS course_title,
                d.code AS department_code,
                COUNT(DISTINCT qu.id) FILTER (WHERE qu.is_active = true)::int AS active_questions,
                COUNT(DISTINCT ps.id)::int AS paper_sets_count,
                COUNT(pq.question_id)::int AS paper_questions_count
         FROM course c
         JOIN department d ON d.id = c.department_id
         LEFT JOIN question qu ON qu.course_id = c.id
         LEFT JOIN course_offering co ON co.course_id = c.id
         LEFT JOIN exam_paper ep ON ep.offering_id = co.id
         LEFT JOIN paper_set ps ON ps.paper_id = ep.id
         LEFT JOIN paper_question pq ON pq.set_id = ps.id
         GROUP BY c.id, c.code, c.title, d.code
         ORDER BY active_questions DESC, c.code ASC
         LIMIT 20`
      );

      return {
        institution: {
          code: inst.code,
          name: inst.name,
          type: inst.type,
          short_name: inst.short_name || inst.code.toUpperCase(),
          institute_code: inst.institute_code || null,
          website: inst.website || null,
        },
        domains: domRes.rows,
        primary_hostname: primaryHost,
        urls: {
          institute_login_url: `${baseOrigin}/login`,
          question_bank_portal_url: `${baseOrigin}/question-bank`,
          forgot_password_portal_url: `${baseOrigin}/question-bank?tab=forgot_password`,
        },
        mobile_institution_code: inst.code,
        portal_settings: portalSettings,
        updated_at_ist: this.core.formatIstDateTime(settingRes.rows[0]?.updated_at),
        bank_summary: summaryRes.rows[0] || {
          total_questions: 0,
          active_questions: 0,
          courses_covered: 0,
          total_paper_sets: 0,
          published_paper_sets: 0,
          total_paper_questions: 0,
        },
        course_readiness: courseCoverageRes.rows,
      };
    });
  }

  async updateInstituteLoginUrlSettings(dto: UpdateInstituteLoginUrlSettingsDto, user?: any, requestHost?: string) {
    await this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const curRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'question_bank' AND key = 'portal_access'`
      );
      const merged = {
        ...this.defaultPortalAccessSettings(),
        ...(curRes.rows[0]?.value || {}),
        ...(dto.login_banner_title !== undefined ? { login_banner_title: dto.login_banner_title.trim() } : {}),
        ...(dto.login_instructions !== undefined ? { login_instructions: dto.login_instructions.trim() } : {}),
        ...(dto.paper_setter_notice !== undefined ? { paper_setter_notice: dto.paper_setter_notice.trim() } : {}),
        ...(dto.support_email !== undefined ? { support_email: dto.support_email.trim() } : {}),
        ...(dto.support_phone !== undefined ? { support_phone: dto.support_phone.trim() } : {}),
        ...(dto.show_mobile_institution_code !== undefined
          ? { show_mobile_institution_code: dto.show_mobile_institution_code }
          : {}),
      };

      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('question_bank', 'portal_access', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(merged), uid]
      );
    });

    return this.getInstituteLoginUrlWorkspace(requestHost);
  }

  // =========================================================================
  // 2. FORGOT PASSWORD SUB-MODULE (Tables: question, paper_set, paper_question + otp_challenge, app_user)
  // =========================================================================

  private defaultForgotPasswordPolicy() {
    return {
      otp_expiry_minutes: 15,
      max_attempts: 5,
      channels: ['email', 'sms'],
      revoke_active_sessions_on_reset: true,
      notify_admin_on_paper_setter_reset: true,
    };
  }

  async getForgotPasswordWorkspace() {
    return this.tenantDb.execute(async ({ query }) => {
      const polRes = await query(
        `SELECT value, updated_at
         FROM module_setting
         WHERE module_code = 'question_bank' AND key = 'forgot_password_policy'`
      );
      const policy = {
        ...this.defaultForgotPasswordPolicy(),
        ...(polRes.rows[0]?.value || {}),
      };

      const settersRes = await query(
        `SELECT u.id::text AS user_id, u.username::text AS username, u.status, u.last_login_at,
                p.id::text AS person_id,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                p.email::text AS email, p.phone,
                emp.id::text AS employee_id, emp.employee_code, emp.designation,
                d.code AS department_code,
                (SELECT COUNT(*)::int FROM question qu WHERE qu.created_by = emp.id) AS questions_authored,
                (SELECT COUNT(DISTINCT pq.set_id)::int
                 FROM paper_question pq
                 JOIN question qu ON qu.id = pq.question_id
                 WHERE qu.created_by = emp.id) AS paper_sets_contributed,
                (SELECT COUNT(*)::int
                 FROM paper_question pq
                 JOIN question qu ON qu.id = pq.question_id
                 WHERE qu.created_by = emp.id) AS paper_questions_contributed
         FROM app_user u
         JOIN person p ON p.id = u.person_id
         JOIN employee emp ON emp.person_id = p.id
         LEFT JOIN department d ON d.id = emp.department_id
         ORDER BY questions_authored DESC, emp.employee_code ASC
         LIMIT 40`
      );

      const challengesRes = await query(
        `SELECT id::text, purpose, target, attempts, expires_at, verified_at
         FROM otp_challenge
         WHERE purpose = 'password_reset'
         ORDER BY id DESC
         LIMIT 20`
      );

      const nowMs = Date.now();
      return {
        policy,
        policy_updated_at_ist: this.core.formatIstDateTime(polRes.rows[0]?.updated_at),
        paper_setters: settersRes.rows.map((r: any) => ({
          ...r,
          last_login_at_ist: this.core.formatIstDateTime(r.last_login_at),
        })),
        recent_challenges: challengesRes.rows.map((c: any) => ({
          id: c.id,
          purpose: c.purpose,
          target_masked: this.maskTarget(c.target),
          attempts: c.attempts,
          expires_at_ist: this.core.formatIstDateTime(c.expires_at),
          verified_at_ist: this.core.formatIstDateTime(c.verified_at),
          status: c.verified_at
            ? 'verified'
            : new Date(c.expires_at).getTime() < nowMs
            ? 'expired'
            : 'pending',
        })),
      };
    });
  }

  async updateForgotPasswordPolicy(dto: UpdateForgotPasswordPolicyDto, user?: any) {
    await this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const curRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'question_bank' AND key = 'forgot_password_policy'`
      );
      const merged = {
        ...this.defaultForgotPasswordPolicy(),
        ...(curRes.rows[0]?.value || {}),
        ...(dto.otp_expiry_minutes !== undefined ? { otp_expiry_minutes: dto.otp_expiry_minutes } : {}),
        ...(dto.max_attempts !== undefined ? { max_attempts: dto.max_attempts } : {}),
        ...(dto.channels !== undefined ? { channels: dto.channels } : {}),
        ...(dto.revoke_active_sessions_on_reset !== undefined
          ? { revoke_active_sessions_on_reset: dto.revoke_active_sessions_on_reset }
          : {}),
        ...(dto.notify_admin_on_paper_setter_reset !== undefined
          ? { notify_admin_on_paper_setter_reset: dto.notify_admin_on_paper_setter_reset }
          : {}),
      };

      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('question_bank', 'forgot_password_policy', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(merged), uid]
      );
    });
    return this.getForgotPasswordWorkspace();
  }

  async initiateForgotPassword(dto: InitiateForgotPasswordDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ident = dto.identifier.trim();
      const userRes = await query(
        `SELECT u.id, u.username::text AS username, u.status,
                p.email::text AS email, p.phone,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
         FROM app_user u
         JOIN person p ON p.id = u.person_id
         LEFT JOIN employee emp ON emp.person_id = p.id
         WHERE LOWER(u.username::text) = LOWER($1)
            OR LOWER(COALESCE(p.email::text, '')) = LOWER($1)
            OR COALESCE(p.phone, '') = $1
            OR LOWER(COALESCE(emp.employee_code, '')) = LOWER($1)
         LIMIT 1`,
        [ident]
      );

      if (userRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Account Not Found',
            code: 'USER_NOT_FOUND',
            message: `No user matching '${ident}' exists in this institution.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      const targetUser = userRes.rows[0];
      if (targetUser.status !== 'active') {
        throw new HttpException(
          {
            title: 'Account Inactive',
            code: 'ACCOUNT_INACTIVE',
            message: 'Password recovery is disabled for blocked or inactive accounts.',
          },
          HttpStatus.FORBIDDEN
        );
      }

      const polRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'question_bank' AND key = 'forgot_password_policy'`
      );
      const policy = {
        ...this.defaultForgotPasswordPolicy(),
        ...(polRes.rows[0]?.value || {}),
      };

      const channel = dto.channel || 'email';
      const targetValue =
        channel === 'sms' && targetUser.phone
          ? targetUser.phone
          : targetUser.email || targetUser.username;

      const otpCode = String(crypto.randomInt(100000, 999999));
      const codeHash = await bcrypt.hash(otpCode, 10);

      const chRes = await query(
        `INSERT INTO otp_challenge (purpose, target, code_hash, attempts, expires_at)
         VALUES ('password_reset', $1, $2, 0, now() + ($3::int * interval '1 minute'))
         RETURNING id::text, expires_at`,
        [targetValue, codeHash, Number(policy.otp_expiry_minutes) || 15]
      );

      await query(
        `INSERT INTO notification (user_id, module_code, title, body, link, channel)
         VALUES ($1, 'question_bank', 'Password recovery OTP generated', $2, '/question-bank?tab=forgot_password', 'in_app')`,
        [
          Number(targetUser.id),
          `A password recovery OTP was issued for ${targetUser.full_name} (${this.maskTarget(targetValue)}).`,
        ]
      );

      return {
        challenge_id: chRes.rows[0].id,
        username: targetUser.username,
        full_name: targetUser.full_name,
        channel,
        target_masked: this.maskTarget(targetValue),
        expires_at_ist: this.core.formatIstDateTime(chRes.rows[0].expires_at),
        ...(process.env.NODE_ENV !== 'production' ? { dev_otp: otpCode } : {}),
      };
    });
  }

  async resetForgotPassword(dto: ResetForgotPasswordDto) {
    return this.tenantDb.execute(async ({ query }) => {
      if ((dto.new_password || '').trim().length < 8) {
        throw new HttpException(
          {
            title: 'Weak Password',
            code: 'PASSWORD_TOO_SHORT',
            message: 'New password must be at least 8 characters long.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const polRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'question_bank' AND key = 'forgot_password_policy'`
      );
      const policy = {
        ...this.defaultForgotPasswordPolicy(),
        ...(polRes.rows[0]?.value || {}),
      };
      const maxAttempts = Number(policy.max_attempts) || 5;

      const ident = dto.identifier.trim();
      const userRes = await query(
        `SELECT u.id, u.username::text AS username, p.email::text AS email, p.phone
         FROM app_user u
         JOIN person p ON p.id = u.person_id
         LEFT JOIN employee emp ON emp.person_id = p.id
         WHERE LOWER(u.username::text) = LOWER($1)
            OR LOWER(COALESCE(p.email::text, '')) = LOWER($1)
            OR COALESCE(p.phone, '') = $1
            OR LOWER(COALESCE(emp.employee_code, '')) = LOWER($1)
         LIMIT 1`,
        [ident]
      );
      if (userRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Account Not Found', code: 'USER_NOT_FOUND', message: `User '${ident}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const targetUser = userRes.rows[0];

      const chRes = await query(
        `SELECT id, target, code_hash, attempts, expires_at, verified_at
         FROM otp_challenge
         WHERE id = $1 AND purpose = 'password_reset'`,
        [Number(dto.challenge_id)]
      );
      if (chRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'OTP Challenge Not Found',
            code: 'OTP_CHALLENGE_NOT_FOUND',
            message: `Reset challenge '${dto.challenge_id}' was not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      const ch = chRes.rows[0];

      const validTargets = [targetUser.username, targetUser.email, targetUser.phone]
        .filter(Boolean)
        .map((s: string) => s.toLowerCase());
      if (!validTargets.includes(String(ch.target).toLowerCase())) {
        throw new HttpException(
          {
            title: 'Challenge Target Mismatch',
            code: 'OTP_TARGET_MISMATCH',
            message: 'This OTP challenge does not belong to the specified account.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      if (ch.verified_at) {
        throw new HttpException(
          { title: 'OTP Already Used', code: 'OTP_ALREADY_USED', message: 'This OTP challenge has already been redeemed.' },
          HttpStatus.CONFLICT
        );
      }
      if (new Date(ch.expires_at).getTime() < Date.now()) {
        throw new HttpException(
          { title: 'OTP Expired', code: 'OTP_EXPIRED', message: 'This OTP challenge has expired.' },
          HttpStatus.BAD_REQUEST
        );
      }
      if (Number(ch.attempts) >= maxAttempts) {
        throw new HttpException(
          {
            title: 'Maximum Attempts Exceeded',
            code: 'OTP_MAX_ATTEMPTS_EXCEEDED',
            message: 'Maximum OTP verification attempts exceeded. Initiate a new challenge.',
          },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }

      const validOtp = await bcrypt.compare(dto.otp.trim(), ch.code_hash);
      if (!validOtp) {
        await query(`UPDATE otp_challenge SET attempts = attempts + 1 WHERE id = $1`, [Number(ch.id)]);
        throw new HttpException(
          { title: 'Invalid OTP', code: 'INVALID_RESET_OTP', message: 'The entered OTP code is incorrect.' },
          HttpStatus.BAD_REQUEST
        );
      }

      const newHash = await bcrypt.hash(dto.new_password, 10);
      const verifiedRes = await query(
        `UPDATE otp_challenge SET verified_at = now() WHERE id = $1 RETURNING verified_at`,
        [Number(ch.id)]
      );

      await query(
        `UPDATE app_user
         SET password_hash = $1,
             session_revoked_at = CASE WHEN $2::boolean THEN now() ELSE session_revoked_at END
         WHERE id = $3`,
        [newHash, Boolean(policy.revoke_active_sessions_on_reset), Number(targetUser.id)]
      );

      return {
        reset: true,
        username: targetUser.username,
        sessions_revoked: Boolean(policy.revoke_active_sessions_on_reset),
        verified_at_ist: this.core.formatIstDateTime(verifiedRes.rows[0]?.verified_at),
      };
    });
  }

  // =========================================================================
  // 3. SETTINGS, SAVED SCREEN PREFERENCES & EDITABLE DOCUMENT TEMPLATES / PDF
  // =========================================================================

  private defaultGeneralSettings() {
    return {
      default_marks: '2.00',
      require_co_tag: false,
      require_bloom_level: false,
      default_image_width_px: 360,
      default_image_height_px: 220,
      difficulty_labels: {
        '1': 'Easy',
        '2': 'Medium',
        '3': 'Hard',
      },
    };
  }

  async ensureDefaultTemplateInTx(query: any, userId?: number | null) {
    const res = await query(
      `SELECT *
       FROM document_template
       WHERE module_code = 'question_bank' AND is_active = true
       ORDER BY is_default DESC, id ASC
       LIMIT 1`
    );
    if (res.rows.length > 0) return res.rows[0];

    const ins = await query(
      `INSERT INTO document_template (
         module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
       )
       VALUES (
         'question_bank', 'question_paper', 'Official Examination Question Paper & OBE Blueprint',
         'A4', 'portrait',
         jsonb_build_object(
           'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{paper_title}}</h3><p style="font-size:12px;color:#5D676E;">{{paper_meta}}</p></header>',
           'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Question Bank | Printed {{printed_timestamp}}</footer>'
         ),
         '<div>{{blueprint_html}}<hr style="margin:12px 0;"/>{{questions_html}}</div>',
         ARRAY['institute_name','institute_code','paper_title','paper_meta','blueprint_html','questions_html','printed_timestamp'],
         true, true, $1
       )
       RETURNING *`,
      [userId || null]
    );
    return ins.rows[0];
  }

  async getSettingsBundle(user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      await this.ensureDefaultTemplateInTx(query, uid);

      const genRes = await query(
        `SELECT value, updated_at
         FROM module_setting
         WHERE module_code = 'question_bank' AND key = 'general_settings'`
      );
      const templatesRes = await query(
        `SELECT id::text, name, kind, page_size, orientation, layout, body_html, parameters, is_default
         FROM document_template
         WHERE module_code = 'question_bank' AND is_active = true
         ORDER BY is_default DESC, id ASC`
      );

      let preferences: any[] = [];
      if (uid) {
        const prefRes = await query(
          `SELECT screen, columns, filters, page_size
           FROM user_screen_preference
           WHERE user_id = $1 AND screen LIKE 'question_bank.%'`,
          [uid]
        );
        preferences = prefRes.rows;
      }

      return {
        general_settings: {
          ...this.defaultGeneralSettings(),
          ...(genRes.rows[0]?.value || {}),
        },
        updated_at_ist: this.core.formatIstDateTime(genRes.rows[0]?.updated_at),
        templates: templatesRes.rows,
        screen_preferences: preferences,
      };
    });
  }

  async updateGeneralSettings(dto: UpdateQuestionBankSettingsDto, user?: any) {
    await this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const curRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'question_bank' AND key = 'general_settings'`
      );
      const defaultMarks =
        dto.default_marks !== undefined
          ? this.core.formatDecimal2(dto.default_marks, '2.00')
          : curRes.rows[0]?.value?.default_marks || '2.00';

      const merged = {
        ...this.defaultGeneralSettings(),
        ...(curRes.rows[0]?.value || {}),
        default_marks: defaultMarks,
        ...(dto.require_co_tag !== undefined ? { require_co_tag: dto.require_co_tag } : {}),
        ...(dto.require_bloom_level !== undefined ? { require_bloom_level: dto.require_bloom_level } : {}),
        ...(dto.default_image_width_px !== undefined ? { default_image_width_px: dto.default_image_width_px } : {}),
        ...(dto.default_image_height_px !== undefined ? { default_image_height_px: dto.default_image_height_px } : {}),
        ...(dto.difficulty_labels !== undefined ? { difficulty_labels: dto.difficulty_labels } : {}),
      };

      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('question_bank', 'general_settings', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(merged), uid]
      );
    });
    return this.getSettingsBundle(user);
  }

  async saveScreenPreference(dto: SaveQuestionBankScreenPreferenceDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (!user?.userId) {
        throw new HttpException(
          { title: 'User Context Missing', code: 'USER_REQUIRED', message: 'Authenticated user required.' },
          HttpStatus.UNAUTHORIZED
        );
      }
      const screen = dto.screen.startsWith('question_bank.') ? dto.screen : `question_bank.${dto.screen}`;
      const res = await query(
        `INSERT INTO user_screen_preference (user_id, screen, columns, filters, page_size)
         VALUES ($1, $2, $3::jsonb, $4::jsonb, $5)
         ON CONFLICT (user_id, screen)
         DO UPDATE SET
           columns = COALESCE(EXCLUDED.columns, user_screen_preference.columns),
           filters = COALESCE(EXCLUDED.filters, user_screen_preference.filters),
           page_size = COALESCE(EXCLUDED.page_size, user_screen_preference.page_size)
         RETURNING screen, columns, filters, page_size`,
        [
          Number(user.userId),
          screen,
          dto.columns ? JSON.stringify(dto.columns) : null,
          dto.filters ? JSON.stringify(dto.filters) : null,
          dto.page_size ?? null,
        ]
      );
      return res.rows[0];
    });
  }

  async upsertTemplate(dto: UpsertQuestionBankTemplateDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      if (dto.is_default) {
        await query(`UPDATE document_template SET is_default = false WHERE module_code = 'question_bank'`);
      }

      const layout = {
        header_html:
          dto.header_html ||
          '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — {{paper_title}}</h2><p>{{paper_meta}}</p></header>',
        footer_html:
          dto.footer_html ||
          '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Printed {{printed_timestamp}}</footer>',
      };
      const defaultBody = '<div>{{blueprint_html}}{{questions_html}}</div>';

      if (dto.id) {
        const upd = await query(
          `UPDATE document_template
           SET name = $1,
               orientation = COALESCE($2, orientation),
               layout = $3::jsonb,
               body_html = COALESCE($4, body_html),
               is_default = COALESCE($5, is_default)
           WHERE id = $6 AND module_code = 'question_bank'
           RETURNING id::text, name, orientation, layout, body_html, is_default`,
          [
            dto.name.trim(),
            dto.orientation || 'portrait',
            JSON.stringify(layout),
            dto.body_html || null,
            dto.is_default ?? true,
            Number(dto.id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: `Template '${dto.id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
         )
         VALUES (
           'question_bank', 'question_paper', $1, 'A4', $2, $3::jsonb, $4,
           ARRAY['institute_name','institute_code','paper_title','paper_meta','blueprint_html','questions_html','printed_timestamp'],
           $5, true, $6
         )
         RETURNING id::text, name, orientation, layout, body_html, is_default`,
        [
          dto.name.trim(),
          dto.orientation || 'portrait',
          JSON.stringify(layout),
          dto.body_html || defaultBody,
          dto.is_default ?? true,
          uid,
        ]
      );
      return ins.rows[0];
    });
  }

  async printDocument(dto: QuestionBankPrintDto, user?: any, requestHost?: string) {
    const printType = dto.print_type || 'paper_set';
    let paperTitle = '';
    let paperMeta = '';
    let blueprintHtml = '';
    let questionsHtml = '';

    if (printType === 'paper_set') {
      let targetSetId = dto.set_id ? String(dto.set_id) : '';
      if (!targetSetId) {
        const sets = await this.core.listPaperSets({ limit: 1 });
        if (sets.data[0]) targetSetId = sets.data[0].id;
      }
      if (!targetSetId) {
        throw new HttpException(
          { title: 'Paper Set Required', code: 'PAPER_SET_NOT_FOUND', message: 'No paper set available to print.' },
          HttpStatus.NOT_FOUND
        );
      }
      const ps: any = await this.core.getPaperSet(targetSetId);
      paperTitle = `${this.escapeHtml(ps.course_code)} — ${this.escapeHtml(ps.course_title)} (${this.escapeHtml(ps.exam_name)} · Set ${this.escapeHtml(ps.label)})`;
      paperMeta = `Term: ${this.escapeHtml(ps.term_name)} | Duration: ${ps.duration_min ?? 90} mins | Max Marks: ${this.escapeHtml(ps.max_marks)} | Allocated Marks: ${this.escapeHtml(ps.allocated_marks)}`;

      if (dto.include_obe_tags !== false) {
        const coSummary = (ps.co_marks_breakdown || [])
          .map((c: any) => `${this.escapeHtml(c.co_code)}: ${this.escapeHtml(c.marks)}M`)
          .join(' | ');
        const blSummary = (ps.bloom_marks_breakdown || [])
          .map((b: any) => `${this.escapeHtml(b.bloom_label)}: ${this.escapeHtml(b.marks)}M`)
          .join(' | ');
        blueprintHtml = `<section style="background:#F4F6F3;padding:8px 12px;border-radius:4px;font-size:12px;"><div><strong>CO Distribution:</strong> ${coSummary || 'N/A'}</div><div><strong>Bloom Distribution:</strong> ${blSummary || 'N/A'}</div></section>`;
      }

      const itemsHtml = (ps.questions || []).map((q: any) => {
        const tags =
          dto.include_obe_tags !== false
            ? ` <span style="font-size:11px;color:#5D676E;">[${this.escapeHtml(q.co_code || 'CO-NA')} | ${this.escapeHtml(q.bloom_label || 'Bloom-NA')}${q.pi_code ? ` | PI ${this.escapeHtml(q.pi_code)}` : ''}]</span>`
            : '';
        const opts =
          Array.isArray(q.options) && q.options.length > 0
            ? `<ol type="A" style="margin:4px 0 4px 20px;">${q.options
                .map((o: any) => `<li>${this.escapeHtml(typeof o === 'object' ? o.text || o.label || JSON.stringify(o) : o)}</li>`)
                .join('')}</ol>`
            : '';
        const imgDim =
          q.image_file_name && q.image_px
            ? `<div style="font-size:11px;color:#5D676E;">[Diagram: ${this.escapeHtml(q.image_file_name)} (${q.image_px.width || 360}x${q.image_px.height || 220}px)]</div>`
            : '';
        const ans = dto.include_answer_key
          ? `<div style="margin-top:4px;font-size:12px;color:#1F7A4D;"><strong>Answer Key:</strong> ${this.escapeHtml(
              JSON.stringify(q.answer_key ?? '')
            )}${q.explanation ? ` — <em>${this.escapeHtml(q.explanation)}</em>` : ''}</div>`
          : '';
        return `<div style="margin-bottom:12px;"><div><strong>Q${q.seq}.</strong> ${this.escapeHtml(q.body)}${tags} <strong style="float:right;">(${this.escapeHtml(q.marks)} Marks)</strong></div>${imgDim}${opts}${ans}</div>`;
      });
      questionsHtml = itemsHtml.join('');
    } else if (printType === 'login_access_sheet') {
      const loginData = await this.getInstituteLoginUrlWorkspace(requestHost);
      paperTitle = 'Institute Login URL & Question Bank Paper Setter Access Sheet';
      paperMeta = `Primary Domain: ${this.escapeHtml(loginData.primary_hostname)} | Mobile Institution Code: ${this.escapeHtml(loginData.mobile_institution_code)}`;
      blueprintHtml = `<div><p><strong>Institute Login URL:</strong> ${this.escapeHtml(loginData.urls.institute_login_url)}</p><p><strong>Question Bank Portal URL:</strong> ${this.escapeHtml(loginData.urls.question_bank_portal_url)}</p><p><strong>Forgot Password URL:</strong> ${this.escapeHtml(loginData.urls.forgot_password_portal_url)}</p></div>`;
      questionsHtml = `<p>${this.escapeHtml(loginData.portal_settings.login_instructions)}</p><p><strong>Active Questions:</strong> ${loginData.bank_summary.active_questions} | <strong>Paper Sets:</strong> ${loginData.bank_summary.total_paper_sets}</p>`;
    } else {
      const qList = await this.core.listQuestions({
        course_id: dto.course_id,
        department_id: dto.department_id,
        limit: 100,
      });
      paperTitle = 'Question Bank OBE Repository Register';
      paperMeta = `Total Matching Questions: ${qList.total}`;
      questionsHtml = `<ol>${qList.data
        .map(
          (q: any) =>
            `<li><strong>[${this.escapeHtml(q.course_code)} | ${this.escapeHtml(q.qtype)} | ${this.escapeHtml(
              q.co_code || 'No CO'
            )} | ${this.escapeHtml(q.bloom_label || 'No Bloom')}]</strong> ${this.escapeHtml(q.body)} (${this.escapeHtml(
              q.default_marks
            )}M)</li>`
        )
        .join('')}</ol>`;
    }

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      let tmpl = await this.ensureDefaultTemplateInTx(query, uid);
      if (dto.template_id) {
        const tRes = await query(
          `SELECT * FROM document_template WHERE id = $1 AND module_code = 'question_bank'`,
          [Number(dto.template_id)]
        );
        if (tRes.rows[0]) tmpl = tRes.rows[0];
      }

      const instRes = await query(`SELECT code, name FROM institution WHERE id = app_current_institution()`);
      const vars = {
        institute_name: this.escapeHtml(instRes.rows[0]?.name || 'Campus ERP Institution'),
        institute_code: this.escapeHtml(instRes.rows[0]?.code || 'CAMPUS'),
        paper_title: paperTitle,
        paper_meta: paperMeta,
        blueprint_html: blueprintHtml,
        questions_html: questionsHtml,
        printed_timestamp: this.core.formatIstDateTime(new Date()) || '',
      };

      const renderedHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${this.interpolate(
        tmpl.layout?.header_html || '',
        vars
      )}${this.interpolate(tmpl.body_html || '', vars)}${this.interpolate(
        tmpl.layout?.footer_html || '',
        vars
      )}</body></html>`;

      const pdfBuf = this.buildPdfBuffer(renderedHtml, tmpl.orientation || 'portrait');
      const exp = await this.core.recordExportJobInTx(
        query,
        `print_question_bank_${printType}`,
        'pdf',
        dto as any,
        pdfBuf,
        user?.userId
      );

      return {
        template_id: String(tmpl.id),
        template_name: tmpl.name,
        orientation: tmpl.orientation || 'portrait',
        print_type: printType,
        export_job_id: exp.export_job_id,
        file_id: exp.file_id,
        rendered_html: renderedHtml,
        pdf_base64: pdfBuf.toString('base64'),
      };
    });
  }
}
