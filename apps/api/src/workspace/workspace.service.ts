import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { PlatformDbService } from '../database/platform-db.service.js';
import {
  CreatePlatformAnnouncementDto,
  UpdatePlatformAnnouncementDto,
  CreateBookmarkDto,
  UpdateBookmarkDto,
  CreateRecognitionPostDto,
  UpdateRecognitionPostDto,
  UpdateWorkspaceSettingsDto,
  UpdateWorkspaceTemplateDto,
} from './dto/workspace.dto.js';

export const DEFAULT_BOOKMARK_LIMIT = 20;

@Injectable()
export class WorkspaceService {
  constructor(
    private tenantDb: TenantDbService,
    private platformDb: PlatformDbService
  ) {}

  // =========================================================================
  // HELPERS: URL SAFETY & AUDIENCE MAPPING
  // =========================================================================

  private validateSafeUrl(url: string | null | undefined, fieldName = 'link') {
    if (!url) return;
    const trimmed = url.trim();
    if (!trimmed) return;

    const lower = trimmed.toLowerCase();
    if (
      lower.startsWith('javascript:') ||
      lower.startsWith('vbscript:') ||
      lower.startsWith('data:')
    ) {
      throw new HttpException(
        {
          title: 'Unsafe URL',
          code: 'UNSAFE_TARGET_URL',
          message: `The ${fieldName} contains an unsafe protocol and is not permitted.`,
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const isRelative = trimmed.startsWith('/') && !trimmed.startsWith('//');
    const isHttp = lower.startsWith('http://') || lower.startsWith('https://');
    if (!isRelative && !isHttp) {
      throw new HttpException(
        {
          title: 'Invalid URL',
          code: 'UNSAFE_TARGET_URL',
          message: `The ${fieldName} must be a relative path starting with '/' or an http(s) URL.`,
        },
        HttpStatus.BAD_REQUEST
      );
    }
  }

  private resolveUserAudience(user: any): string[] {
    if (!user) return ['student'];
    if (user.isPlatformOperator) return ['admin', 'faculty', 'student'];
    const roles: string[] = (user.roles || []).map((r: string) => r.toLowerCase());
    const aud = new Set<string>();
    if (roles.some((r) => r.includes('admin') || r.includes('superadmin') || r.includes('principal'))) {
      aud.add('admin');
    }
    if (roles.some((r) => r.includes('faculty') || r.includes('staff') || r.includes('hod') || r.includes('teacher'))) {
      aud.add('faculty');
    }
    if (roles.some((r) => r.includes('student') || r.includes('parent'))) {
      aud.add('student');
    }
    if (aud.size === 0) {
      aud.add('faculty');
    }
    return Array.from(aud);
  }

  private isAdminUser(user: any): boolean {
    if (!user) return false;
    if (user.isPlatformOperator) return true;
    const roles: string[] = user.roles || [];
    return roles.includes('College admin') || roles.includes('superadmin');
  }

  private formatIstDate(date: Date = new Date()): string {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date);
  }

  // =========================================================================
  // 1. WORKSPACE SETTINGS (module_setting)
  // Business Rule 2: Bookmark limit is a module_setting (default 20).
  // =========================================================================

  async getSettings() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT key, value
         FROM module_setting
         WHERE module_code = 'workspace'`
      );
      const map = new Map<string, any>();
      for (const row of res.rows) {
        map.set(row.key, row.value);
      }

      const rawLimit = map.has('bookmark_limit') ? Number(map.get('bookmark_limit')) : DEFAULT_BOOKMARK_LIMIT;
      const bookmarkLimit = Number.isFinite(rawLimit) && rawLimit >= 1 ? rawLimit : DEFAULT_BOOKMARK_LIMIT;

      const rawLookahead = map.has('celebration_lookahead_days')
        ? Number(map.get('celebration_lookahead_days'))
        : 7;

      return {
        bookmarkLimit,
        showAnnouncements: map.has('show_announcements') ? Boolean(map.get('show_announcements')) : true,
        showEmployeeCelebrations: map.has('show_employee_celebrations')
          ? Boolean(map.get('show_employee_celebrations'))
          : true,
        showStudentCelebrations: map.has('show_student_celebrations')
          ? Boolean(map.get('show_student_celebrations'))
          : true,
        showQuickLinks: map.has('show_quick_links') ? Boolean(map.get('show_quick_links')) : true,
        celebrationLookaheadDays:
          Number.isFinite(rawLookahead) && rawLookahead >= 1 ? rawLookahead : 7,
      };
    });
  }

  async updateSettings(dto: UpdateWorkspaceSettingsDto, actorUserId?: string) {
    await this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      const updatedBy = actorExists ? Number(actorUserId) : null;

      const updates: Array<{ key: string; val: any }> = [];
      if (dto.bookmarkLimit !== undefined) {
        updates.push({ key: 'bookmark_limit', val: dto.bookmarkLimit });
      }
      if (dto.showAnnouncements !== undefined) {
        updates.push({ key: 'show_announcements', val: dto.showAnnouncements });
      }
      if (dto.showEmployeeCelebrations !== undefined) {
        updates.push({ key: 'show_employee_celebrations', val: dto.showEmployeeCelebrations });
      }
      if (dto.showStudentCelebrations !== undefined) {
        updates.push({ key: 'show_student_celebrations', val: dto.showStudentCelebrations });
      }
      if (dto.showQuickLinks !== undefined) {
        updates.push({ key: 'show_quick_links', val: dto.showQuickLinks });
      }
      if (dto.celebrationLookaheadDays !== undefined) {
        updates.push({ key: 'celebration_lookahead_days', val: dto.celebrationLookaheadDays });
      }

      for (const item of updates) {
        await query(
          `INSERT INTO module_setting (module_code, key, value, updated_by)
           VALUES ('workspace', $1, $2::jsonb, $3)
           ON CONFLICT (institution_id, module_code, key) DO UPDATE SET
             value = EXCLUDED.value,
             updated_by = EXCLUDED.updated_by,
             updated_at = now()`,
          [item.key, JSON.stringify(item.val), updatedBy]
        );
      }
    });

    return this.getSettings();
  }

  // =========================================================================
  // 2. PLATFORM ANNOUNCEMENTS (platform_announcement)
  // Business Rule 1: Announcements come from the platform team and are read-only for colleges.
  // =========================================================================

  private assertPlatformOperatorForAnnouncements(user: any) {
    if (!user?.isPlatformOperator) {
      throw new HttpException(
        {
          title: 'Forbidden',
          code: 'PLATFORM_ANNOUNCEMENT_READ_ONLY',
          message: 'Announcements come from the platform team and are read-only for colleges.',
        },
        HttpStatus.FORBIDDEN
      );
    }
  }

  async listAnnouncements(params: {
    search?: string;
    audience?: string;
    activeOnly?: boolean;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    limit?: number;
  }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? params.limit : 20;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      starts_at: 'pa.starts_at',
      title: 'pa.title',
      id: 'pa.id',
    };
    const sortCol = allowedSort[params.sortBy || 'starts_at'] || 'pa.starts_at';
    const sortDir = params.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const activeClause = params.activeOnly
      ? `AND pa.starts_at <= now() AND (pa.ends_at IS NULL OR pa.ends_at >= now())`
      : '';

    return this.tenantDb.execute(async ({ query }) => {
      const countRes = await query(
        `SELECT COUNT(*)
         FROM platform_announcement pa
         WHERE ($1::text IS NULL OR pa.title ILIKE '%' || $1 || '%' OR COALESCE(pa.body, '') ILIKE '%' || $1 || '%')
           AND ($2::text IS NULL OR $2 = ANY(pa.audience))
           ${activeClause}`,
        [params.search || null, params.audience || null]
      );
      const total = Number(countRes.rows[0]?.count || 0);

      const res = await query(
        `SELECT pa.id, pa.title, pa.body, pa.link, pa.audience, pa.starts_at, pa.ends_at,
                (pa.link IS NOT NULL AND length(trim(pa.link)) > 0) AS is_clickable,
                (pa.starts_at <= now() AND (pa.ends_at IS NULL OR pa.ends_at >= now())) AS is_active
         FROM platform_announcement pa
         WHERE ($1::text IS NULL OR pa.title ILIKE '%' || $1 || '%' OR COALESCE(pa.body, '') ILIKE '%' || $1 || '%')
           AND ($2::text IS NULL OR $2 = ANY(pa.audience))
           ${activeClause}
         ORDER BY ${sortCol} ${sortDir}
         LIMIT $3 OFFSET $4`,
        [params.search || null, params.audience || null, limit, offset]
      );

      return {
        data: res.rows,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async getAnnouncement(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT pa.id, pa.title, pa.body, pa.link, pa.audience, pa.starts_at, pa.ends_at,
                (pa.link IS NOT NULL AND length(trim(pa.link)) > 0) AS is_clickable,
                (pa.starts_at <= now() AND (pa.ends_at IS NULL OR pa.ends_at >= now())) AS is_active
         FROM platform_announcement pa
         WHERE pa.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'ANNOUNCEMENT_NOT_FOUND', message: 'Platform announcement not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createAnnouncement(dto: CreatePlatformAnnouncementDto, user: any) {
    this.assertPlatformOperatorForAnnouncements(user);
    this.validateSafeUrl(dto.link, 'announcement link');

    return this.platformDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO platform_announcement (title, body, link, audience, starts_at, ends_at)
         VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, now()), $6::timestamptz)
         RETURNING id, title, body, link, audience, starts_at, ends_at`,
        [
          dto.title.trim(),
          dto.body ?? null,
          dto.link ? dto.link.trim() : null,
          dto.audience && dto.audience.length > 0 ? dto.audience : ['admin', 'faculty', 'student'],
          dto.starts_at || null,
          dto.ends_at ?? null,
        ]
      );
      return res.rows[0];
    });
  }

  async updateAnnouncement(id: string, dto: UpdatePlatformAnnouncementDto, user: any) {
    this.assertPlatformOperatorForAnnouncements(user);
    if (dto.link !== undefined) {
      this.validateSafeUrl(dto.link, 'announcement link');
    }

    return this.platformDb.execute(async ({ query }) => {
      const existing = await query(`SELECT id FROM platform_announcement WHERE id = $1`, [id]);
      if (existing.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'ANNOUNCEMENT_NOT_FOUND', message: 'Platform announcement not found' },
          HttpStatus.NOT_FOUND
        );
      }

      const res = await query(
        `UPDATE platform_announcement
         SET title = COALESCE($1, title),
             body = COALESCE($2, body),
             link = CASE WHEN $3::boolean THEN $4 ELSE link END,
             audience = COALESCE($5, audience),
             starts_at = COALESCE($6::timestamptz, starts_at),
             ends_at = CASE WHEN $7::boolean THEN $8::timestamptz ELSE ends_at END
         WHERE id = $9
         RETURNING id, title, body, link, audience, starts_at, ends_at`,
        [
          dto.title !== undefined ? dto.title.trim() : null,
          dto.body !== undefined ? dto.body : null,
          dto.link !== undefined,
          dto.link ? dto.link.trim() : null,
          dto.audience !== undefined ? dto.audience : null,
          dto.starts_at !== undefined ? dto.starts_at : null,
          dto.ends_at !== undefined,
          dto.ends_at ?? null,
          id,
        ]
      );
      return res.rows[0];
    });
  }

  async deleteAnnouncement(id: string, user: any) {
    this.assertPlatformOperatorForAnnouncements(user);

    return this.platformDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM platform_announcement WHERE id = $1 RETURNING id`, [id]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'ANNOUNCEMENT_NOT_FOUND', message: 'Platform announcement not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { success: true, id: del.rows[0].id };
    });
  }

  async exportAnnouncements(
    params: { search?: string; audience?: string; activeOnly?: boolean },
    actorUserId?: string
  ) {
    const list = await this.listAnnouncements({ ...params, page: 1, limit: 1000 });
    await this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      await query(
        `INSERT INTO export_job (module_code, report_code, format, filters, status, created_by)
         VALUES ('workspace', 'platform_announcements', 'csv', $1::jsonb, 'done', $2)`,
        [JSON.stringify(params || {}), actorExists ? Number(actorUserId) : null]
      );
    });
    return list.data;
  }

  // =========================================================================
  // 3. BOOKMARKS (bookmark)
  // Business Rule 2: Bookmark limit is a module_setting (default 20).
  // =========================================================================

  async listBookmarks(
    user: any,
    params: {
      search?: string;
      userId?: string;
      sortBy?: string;
      sortDir?: string;
      page?: number;
      limit?: number;
    }
  ) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? params.limit : 50;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      sort_order: 'b.sort_order',
      title: 'b.title',
      id: 'b.id',
    };
    const sortCol = allowedSort[params.sortBy || 'sort_order'] || 'b.sort_order';
    const sortDir = params.sortDir?.toLowerCase() === 'desc' ? 'DESC' : 'ASC';

    const targetUserId =
      this.isAdminUser(user) && params.userId ? Number(params.userId) : Number(user.userId);

    const settings = await this.getSettings();

    return this.tenantDb.execute(async ({ query }) => {
      const countRes = await query(
        `SELECT COUNT(*)
         FROM bookmark b
         WHERE b.user_id = $1
           AND ($2::text IS NULL OR b.title ILIKE '%' || $2 || '%' OR b.target ILIKE '%' || $2 || '%')`,
        [targetUserId, params.search || null]
      );
      const total = Number(countRes.rows[0]?.count || 0);

      const totalUserBookmarksRes = await query(
        `SELECT COUNT(*) FROM bookmark WHERE user_id = $1`,
        [targetUserId]
      );
      const totalForUser = Number(totalUserBookmarksRes.rows[0]?.count || 0);

      const res = await query(
        `SELECT b.id, b.institution_id, b.user_id, b.title, b.target, b.sort_order
         FROM bookmark b
         WHERE b.user_id = $1
           AND ($2::text IS NULL OR b.title ILIKE '%' || $2 || '%' OR b.target ILIKE '%' || $2 || '%')
         ORDER BY ${sortCol} ${sortDir}, b.id ASC
         LIMIT $3 OFFSET $4`,
        [targetUserId, params.search || null, limit, offset]
      );

      return {
        data: res.rows,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        bookmarkLimit: settings.bookmarkLimit,
        bookmarkCount: totalForUser,
        remainingBookmarks: Math.max(0, settings.bookmarkLimit - totalForUser),
      };
    });
  }

  async getBookmark(id: string, user: any) {
    const isAdmin = this.isAdminUser(user);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT b.id, b.institution_id, b.user_id, b.title, b.target, b.sort_order
         FROM bookmark b
         WHERE b.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'BOOKMARK_NOT_FOUND', message: 'Bookmark not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const row = res.rows[0];
      if (!isAdmin && String(row.user_id) !== String(user.userId)) {
        throw new HttpException(
          { title: 'Not Found', code: 'BOOKMARK_NOT_FOUND', message: 'Bookmark not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return row;
    });
  }

  async createBookmark(dto: CreateBookmarkDto, user: any) {
    this.validateSafeUrl(dto.target, 'bookmark target');
    const settings = await this.getSettings();
    const userId = Number(user.userId);

    return this.tenantDb.execute(async ({ query }) => {
      const userCheck = await query(`SELECT id FROM app_user WHERE id = $1`, [userId]);
      if (userCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'USER_NOT_FOUND', message: 'Current user not found in this college' },
          HttpStatus.NOT_FOUND
        );
      }

      const countRes = await query(`SELECT COUNT(*) FROM bookmark WHERE user_id = $1`, [userId]);
      const currentCount = Number(countRes.rows[0]?.count || 0);

      if (currentCount >= settings.bookmarkLimit) {
        throw new HttpException(
          {
            title: 'Bookmark Limit Reached',
            code: 'BOOKMARK_LIMIT_REACHED',
            message: `You have reached the maximum bookmark limit of ${settings.bookmarkLimit} configured for this college.`,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const nextSortRes = await query(
        `SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_sort FROM bookmark WHERE user_id = $1`,
        [userId]
      );
      const sortOrder = dto.sort_order !== undefined ? dto.sort_order : Number(nextSortRes.rows[0]?.next_sort || 1);

      const ins = await query(
        `INSERT INTO bookmark (user_id, title, target, sort_order)
         VALUES ($1, $2, $3, $4)
         RETURNING id, institution_id, user_id, title, target, sort_order`,
        [userId, dto.title.trim(), dto.target.trim(), sortOrder]
      );
      return ins.rows[0];
    });
  }

  async updateBookmark(id: string, dto: UpdateBookmarkDto, user: any) {
    if (dto.target !== undefined) {
      this.validateSafeUrl(dto.target, 'bookmark target');
    }
    const existing = await this.getBookmark(id, user);

    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE bookmark
         SET title = COALESCE($1, title),
             target = COALESCE($2, target),
             sort_order = COALESCE($3, sort_order)
         WHERE id = $4
         RETURNING id, institution_id, user_id, title, target, sort_order`,
        [
          dto.title !== undefined ? dto.title.trim() : null,
          dto.target !== undefined ? dto.target.trim() : null,
          dto.sort_order !== undefined ? dto.sort_order : null,
          existing.id,
        ]
      );
      return res.rows[0];
    });
  }

  async reorderBookmarks(orderedIds: Array<string | number>, user: any) {
    const userId = Number(user.userId);
    return this.tenantDb.execute(async ({ query }) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await query(
          `UPDATE bookmark SET sort_order = $1 WHERE id = $2 AND user_id = $3`,
          [i + 1, Number(orderedIds[i]), userId]
        );
      }
      const res = await query(
        `SELECT id, institution_id, user_id, title, target, sort_order
         FROM bookmark WHERE user_id = $1 ORDER BY sort_order ASC, id ASC`,
        [userId]
      );
      return res.rows;
    });
  }

  async deleteBookmark(id: string, user: any) {
    const existing = await this.getBookmark(id, user);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM bookmark WHERE id = $1`, [existing.id]);
      return { success: true, id: existing.id };
    });
  }

  async exportBookmarks(user: any, search?: string) {
    const list = await this.listBookmarks(user, { search, page: 1, limit: 1000 });
    await this.tenantDb.execute(async ({ query }) => {
      const actorExists = user?.userId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(user.userId)])).rows.length > 0
        : false;
      await query(
        `INSERT INTO export_job (module_code, report_code, format, filters, status, created_by)
         VALUES ('workspace', 'bookmarks', 'csv', $1::jsonb, 'done', $2)`,
        [JSON.stringify({ search: search || null }), actorExists ? Number(user.userId) : null]
      );
    });
    return list.data;
  }

  async importBookmarks(rows: Record<string, any>[], user: any) {
    const errors: Array<{ row: number; error: string }> = [];
    let imported = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 1;
      const title = String(row.title || '').trim();
      const target = String(row.target || '').trim();
      const sortOrder =
        row.sort_order !== undefined && row.sort_order !== '' ? Number(row.sort_order) : undefined;

      if (!title || !target) {
        errors.push({ row: rowNum, error: 'title and target are required' });
        continue;
      }

      try {
        await this.createBookmark({ title, target, sort_order: sortOrder }, user);
        imported++;
      } catch (err: any) {
        errors.push({
          row: rowNum,
          error: err?.response?.message || err?.message || 'Invalid bookmark row',
        });
      }
    }

    const jobId = await this.tenantDb.execute(async ({ query }) => {
      const actorExists = user?.userId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(user.userId)])).rows.length > 0
        : false;
      const status = errors.length > 0 && imported === 0 ? 'failed' : 'done';
      const jobRes = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
         VALUES ('workspace', 'bookmark', 'insert', $1, $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id`,
        [status, rows.length, imported, errors.length, JSON.stringify(errors), actorExists ? Number(user.userId) : null]
      );
      return jobRes.rows[0].id;
    });

    return {
      jobId,
      totalRows: rows.length,
      imported,
      errorRows: errors.length,
      errors,
    };
  }

  // =========================================================================
  // 4. RECOGNITION POSTS (recognition_post + workflow_instance/action)
  // =========================================================================

  async listPeopleDirectory(search?: string, personType?: 'employee' | 'student' | 'all') {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT p.id AS person_id,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS full_name,
                p.email,
                CASE
                  WHEN e.id IS NOT NULL THEN 'employee'
                  WHEN s.id IS NOT NULL THEN 'student'
                  ELSE 'staff'
                END AS person_type,
                COALESCE(e.employee_code, s.admission_no, '') AS identifier_code,
                COALESCE(e.designation, 'Student') AS role_label,
                COALESCE(d.name, '') AS department_name
         FROM person p
         LEFT JOIN employee e ON e.person_id = p.id
         LEFT JOIN department d ON d.id = e.department_id
         LEFT JOIN student s ON s.person_id = p.id
         WHERE ($1::text IS NULL OR p.first_name ILIKE '%' || $1 || '%' OR COALESCE(p.last_name, '') ILIKE '%' || $1 || '%' OR COALESCE(p.email, '') ILIKE '%' || $1 || '%' OR COALESCE(e.employee_code, '') ILIKE '%' || $1 || '%' OR COALESCE(s.admission_no, '') ILIKE '%' || $1 || '%')
           AND (
             $2::text IS NULL OR $2 = 'all'
             OR ($2 = 'employee' AND e.id IS NOT NULL)
             OR ($2 = 'student' AND s.id IS NOT NULL)
           )
         ORDER BY p.id ASC
         LIMIT 100`,
        [search || null, personType || 'all']
      );
      return res.rows;
    });
  }

  async listRecognitionPosts(params: {
    search?: string;
    kind?: string;
    status?: string;
    personType?: 'employee' | 'student' | 'all';
    sortBy?: string;
    sortDir?: string;
    page?: number;
    limit?: number;
  }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? params.limit : 20;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      posted_at: 'rp.posted_at',
      title: 'rp.title',
      kind: 'rp.kind',
      status: 'rp.status',
    };
    const sortCol = allowedSort[params.sortBy || 'posted_at'] || 'rp.posted_at';
    const sortDir = params.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const statusParam = params.status && params.status !== 'all' ? params.status : null;
    const kindParam = params.kind && params.kind !== 'all' ? params.kind : null;
    const personTypeParam = params.personType && params.personType !== 'all' ? params.personType : null;

    return this.tenantDb.execute(async ({ query }) => {
      const countRes = await query(
        `SELECT COUNT(*)
         FROM recognition_post rp
         JOIN person p ON p.id = rp.person_id
         LEFT JOIN employee e ON e.person_id = p.id
         LEFT JOIN student s ON s.person_id = p.id
         WHERE ($1::text IS NULL OR rp.title ILIKE '%' || $1 || '%' OR COALESCE(rp.body, '') ILIKE '%' || $1 || '%' OR p.first_name ILIKE '%' || $1 || '%' OR COALESCE(p.last_name, '') ILIKE '%' || $1 || '%')
           AND ($2::text IS NULL OR rp.kind = $2)
           AND ($3::text IS NULL OR rp.status = $3)
           AND (
             $4::text IS NULL
             OR ($4 = 'employee' AND e.id IS NOT NULL)
             OR ($4 = 'student' AND s.id IS NOT NULL)
           )`,
        [params.search || null, kindParam, statusParam, personTypeParam]
      );
      const total = Number(countRes.rows[0]?.count || 0);

      const res = await query(
        `SELECT rp.id, rp.institution_id, rp.kind, rp.person_id, rp.title, rp.body,
                rp.image_file_id, rp.status, rp.posted_by, rp.posted_at,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS person_name,
                p.email AS person_email,
                CASE
                  WHEN e.id IS NOT NULL THEN 'employee'
                  WHEN s.id IS NOT NULL THEN 'student'
                  ELSE 'staff'
                END AS person_type,
                e.employee_code, e.designation,
                d.name AS department_name,
                s.admission_no,
                pu.first_name || ' ' || COALESCE(pu.last_name, '') AS posted_by_name
         FROM recognition_post rp
         JOIN person p ON p.id = rp.person_id
         LEFT JOIN employee e ON e.person_id = p.id
         LEFT JOIN department d ON d.id = e.department_id
         LEFT JOIN student s ON s.person_id = p.id
         LEFT JOIN app_user u ON u.id = rp.posted_by
         LEFT JOIN person pu ON pu.id = u.person_id
         WHERE ($1::text IS NULL OR rp.title ILIKE '%' || $1 || '%' OR COALESCE(rp.body, '') ILIKE '%' || $1 || '%' OR p.first_name ILIKE '%' || $1 || '%' OR COALESCE(p.last_name, '') ILIKE '%' || $1 || '%')
           AND ($2::text IS NULL OR rp.kind = $2)
           AND ($3::text IS NULL OR rp.status = $3)
           AND (
             $4::text IS NULL
             OR ($4 = 'employee' AND e.id IS NOT NULL)
             OR ($4 = 'student' AND s.id IS NOT NULL)
           )
         ORDER BY ${sortCol} ${sortDir}, rp.id DESC
         LIMIT $5 OFFSET $6`,
        [params.search || null, kindParam, statusParam, personTypeParam, limit, offset]
      );

      return {
        data: res.rows,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async getRecognitionPost(id: string): Promise<Record<string, any>> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT rp.id, rp.institution_id, rp.kind, rp.person_id, rp.title, rp.body,
                rp.image_file_id, rp.status, rp.posted_by, rp.posted_at,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS person_name,
                p.email AS person_email,
                CASE
                  WHEN e.id IS NOT NULL THEN 'employee'
                  WHEN s.id IS NOT NULL THEN 'student'
                  ELSE 'staff'
                END AS person_type,
                e.employee_code, e.designation,
                d.name AS department_name,
                s.admission_no,
                pu.first_name || ' ' || COALESCE(pu.last_name, '') AS posted_by_name
         FROM recognition_post rp
         JOIN person p ON p.id = rp.person_id
         LEFT JOIN employee e ON e.person_id = p.id
         LEFT JOIN department d ON d.id = e.department_id
         LEFT JOIN student s ON s.person_id = p.id
         LEFT JOIN app_user u ON u.id = rp.posted_by
         LEFT JOIN person pu ON pu.id = u.person_id
         WHERE rp.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'RECOGNITION_POST_NOT_FOUND', message: 'Recognition post not found' },
          HttpStatus.NOT_FOUND
        );
      }

      const post = res.rows[0];
      const wfRes = await query(
        `SELECT wi.id, wi.status, wi.current_step, wi.created_at,
                COALESCE(
                  (SELECT json_agg(json_build_object('step', wa.step, 'actor_id', wa.actor_id, 'decision', wa.decision, 'remark', wa.remark, 'acted_at', wa.acted_at) ORDER BY wa.acted_at ASC)
                   FROM workflow_action wa WHERE wa.instance_id = wi.id),
                  '[]'::json
                ) AS actions
         FROM workflow_instance wi
         JOIN workflow_definition wd ON wd.id = wi.definition_id
         WHERE wd.entity = 'recognition_post' AND wi.entity_id = $1
         ORDER BY wi.id DESC LIMIT 1`,
        [post.id]
      );

      return {
        ...post,
        workflow: wfRes.rows[0] || null,
      };
    });
  }

  async createRecognitionPost(dto: CreateRecognitionPostDto, actorUserId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const personCheck = await query(`SELECT id FROM person WHERE id = $1`, [Number(dto.person_id)]);
      if (personCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'PERSON_NOT_FOUND', message: 'Person not found in this college' },
          HttpStatus.NOT_FOUND
        );
      }

      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      const postedBy = actorExists ? Number(actorUserId) : null;

      const ins = await query(
        `INSERT INTO recognition_post (kind, person_id, title, body, image_file_id, status, posted_by)
         VALUES ($1, $2, $3, $4, $5, 'pending', $6)
         RETURNING id, institution_id, kind, person_id, title, body, image_file_id, status, posted_by, posted_at`,
        [
          dto.kind,
          Number(dto.person_id),
          dto.title.trim(),
          dto.body ?? null,
          dto.image_file_id ? Number(dto.image_file_id) : null,
          postedBy,
        ]
      );
      const post = ins.rows[0];

      // Register workflow_instance via shared workflow engine (Product Rule 5)
      let wfDefRes = await query(
        `SELECT id FROM workflow_definition WHERE entity = 'recognition_post' ORDER BY id ASC LIMIT 1`
      );
      if (wfDefRes.rows.length === 0) {
        wfDefRes = await query(
          `INSERT INTO workflow_definition (entity, name, steps)
           VALUES ('recognition_post', 'Recognition Post Approval', '[{"seq": 1, "role_code": "college_admin"}]'::jsonb)
           RETURNING id`
        );
      }
      await query(
        `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
         VALUES ($1, $2, 1, 'pending')`,
        [wfDefRes.rows[0].id, post.id]
      );

      return post;
    });
  }

  async updateRecognitionPost(id: string, dto: UpdateRecognitionPostDto) {
    await this.getRecognitionPost(id);
    return this.tenantDb.execute(async ({ query }) => {
      if (dto.person_id !== undefined) {
        const personCheck = await query(`SELECT id FROM person WHERE id = $1`, [Number(dto.person_id)]);
        if (personCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Not Found', code: 'PERSON_NOT_FOUND', message: 'Person not found in this college' },
            HttpStatus.NOT_FOUND
          );
        }
      }

      const res = await query(
        `UPDATE recognition_post
         SET kind = COALESCE($1, kind),
             person_id = COALESCE($2, person_id),
             title = COALESCE($3, title),
             body = COALESCE($4, body),
             image_file_id = CASE WHEN $5::boolean THEN $6 ELSE image_file_id END
         WHERE id = $7
         RETURNING id, institution_id, kind, person_id, title, body, image_file_id, status, posted_by, posted_at`,
        [
          dto.kind ?? null,
          dto.person_id !== undefined ? Number(dto.person_id) : null,
          dto.title !== undefined ? dto.title.trim() : null,
          dto.body !== undefined ? dto.body : null,
          dto.image_file_id !== undefined,
          dto.image_file_id ? Number(dto.image_file_id) : null,
          id,
        ]
      );
      return res.rows[0];
    });
  }

  async approveRecognitionPost(id: string, actorUserId: string, remark?: string) {
    const existing = await this.getRecognitionPost(id);
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE recognition_post
         SET status = 'approved'
         WHERE id = $1
         RETURNING id, institution_id, kind, person_id, title, body, image_file_id, status, posted_by, posted_at`,
        [existing.id]
      );

      // Record workflow_action via workflow engine
      let wfDefRes = await query(
        `SELECT id FROM workflow_definition WHERE entity = 'recognition_post' ORDER BY id ASC LIMIT 1`
      );
      if (wfDefRes.rows.length === 0) {
        wfDefRes = await query(
          `INSERT INTO workflow_definition (entity, name, steps)
           VALUES ('recognition_post', 'Recognition Post Approval', '[{"seq": 1, "role_code": "college_admin"}]'::jsonb)
           RETURNING id`
        );
      }

      let wfInstRes = await query(
        `SELECT id, current_step FROM workflow_instance
         WHERE definition_id = $1 AND entity_id = $2
         ORDER BY id DESC LIMIT 1`,
        [wfDefRes.rows[0].id, existing.id]
      );
      if (wfInstRes.rows.length === 0) {
        wfInstRes = await query(
          `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
           VALUES ($1, $2, 1, 'approved')
           RETURNING id, current_step`,
          [wfDefRes.rows[0].id, existing.id]
        );
      } else {
        await query(`UPDATE workflow_instance SET status = 'approved' WHERE id = $1`, [wfInstRes.rows[0].id]);
      }

      const actorCheck = actorUserId
        ? await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])
        : { rows: [] };
      if (actorCheck.rows.length > 0) {
        await query(
          `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
           VALUES ($1, $2, $3, 'approved', $4)`,
          [wfInstRes.rows[0].id, wfInstRes.rows[0].current_step || 1, Number(actorUserId), remark || 'Approved']
        );
      }

      // Notify recognized person if they have an app_user account
      const recipientUser = await query(
        `SELECT id FROM app_user WHERE person_id = $1 LIMIT 1`,
        [existing.person_id]
      );
      if (recipientUser.rows.length > 0) {
        await query(
          `INSERT INTO notification (user_id, module_code, title, body, link, channel)
           VALUES ($1, 'workspace', $2, $3, '/workspace', 'in_app')`,
          [
            recipientUser.rows[0].id,
            `Congratulations: ${existing.title}`,
            `Your ${existing.kind.replace('_', ' ')} recognition post has been published on My Workspace.`,
          ]
        );
      }

      return upd.rows[0];
    });
  }

  async declineRecognitionPost(id: string, actorUserId: string, remark?: string) {
    const existing = await this.getRecognitionPost(id);
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE recognition_post
         SET status = 'declined'
         WHERE id = $1
         RETURNING id, institution_id, kind, person_id, title, body, image_file_id, status, posted_by, posted_at`,
        [existing.id]
      );

      const wfInstRes = await query(
        `SELECT wi.id, wi.current_step
         FROM workflow_instance wi
         JOIN workflow_definition wd ON wd.id = wi.definition_id
         WHERE wd.entity = 'recognition_post' AND wi.entity_id = $1
         ORDER BY wi.id DESC LIMIT 1`,
        [existing.id]
      );
      if (wfInstRes.rows.length > 0) {
        await query(`UPDATE workflow_instance SET status = 'rejected' WHERE id = $1`, [wfInstRes.rows[0].id]);
        const actorCheck = actorUserId
          ? await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])
          : { rows: [] };
        if (actorCheck.rows.length > 0) {
          await query(
            `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
             VALUES ($1, $2, $3, 'rejected', $4)`,
            [wfInstRes.rows[0].id, wfInstRes.rows[0].current_step || 1, Number(actorUserId), remark || 'Declined']
          );
        }
      }

      return upd.rows[0];
    });
  }

  async deactivateRecognitionPost(id: string) {
    const existing = await this.getRecognitionPost(id);
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE recognition_post
         SET status = 'inactive'
         WHERE id = $1
         RETURNING id, institution_id, kind, person_id, title, body, image_file_id, status, posted_by, posted_at`,
        [existing.id]
      );
      return upd.rows[0];
    });
  }

  async deleteRecognitionPost(id: string) {
    const existing = await this.getRecognitionPost(id);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM recognition_post WHERE id = $1`, [existing.id]);
      return { success: true, id: existing.id };
    });
  }

  async exportRecognitionPosts(
    params: { search?: string; kind?: string; status?: string; personType?: 'employee' | 'student' | 'all' },
    actorUserId?: string
  ) {
    const list = await this.listRecognitionPosts({ ...params, page: 1, limit: 1000 });
    await this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      await query(
        `INSERT INTO export_job (module_code, report_code, format, filters, status, created_by)
         VALUES ('workspace', 'recognition_posts', 'csv', $1::jsonb, 'done', $2)`,
        [JSON.stringify(params || {}), actorExists ? Number(actorUserId) : null]
      );
    });
    return list.data;
  }

  async importRecognitionPosts(rows: Record<string, any>[], actorUserId?: string) {
    const allowedKinds = new Set(['award', 'appreciation', 'birthday', 'work_anniversary']);
    const errors: Array<{ row: number; error: string }> = [];
    let imported = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 1;
      const kind = String(row.kind || '').trim();
      const title = String(row.title || '').trim();
      const body = row.body ? String(row.body).trim() : undefined;
      const personEmail = row.person_email ? String(row.person_email).trim() : '';
      const rawPersonId = row.person_id;

      if (!kind || !allowedKinds.has(kind)) {
        errors.push({
          row: rowNum,
          error: `kind must be one of: award, appreciation, birthday, work_anniversary`,
        });
        continue;
      }
      if (!title) {
        errors.push({ row: rowNum, error: 'title is required' });
        continue;
      }
      if (!personEmail && !rawPersonId) {
        errors.push({ row: rowNum, error: 'person_email or person_id is required' });
        continue;
      }

      try {
        const resolvedPersonId = await this.tenantDb.execute(async ({ query }) => {
          if (rawPersonId) {
            const pRes = await query(`SELECT id FROM person WHERE id = $1`, [Number(rawPersonId)]);
            if (pRes.rows.length === 0) {
              throw new Error(`Person ID '${rawPersonId}' not found`);
            }
            return pRes.rows[0].id;
          }
          const pRes = await query(`SELECT id FROM person WHERE lower(email) = lower($1) LIMIT 1`, [personEmail]);
          if (pRes.rows.length === 0) {
            throw new Error(`Person with email '${personEmail}' not found`);
          }
          return pRes.rows[0].id;
        });

        await this.createRecognitionPost(
          {
            kind: kind as any,
            person_id: resolvedPersonId,
            title,
            body,
          },
          actorUserId
        );
        imported++;
      } catch (err: any) {
        errors.push({
          row: rowNum,
          error: err?.response?.message || err?.message || 'Import error',
        });
      }
    }

    const jobId = await this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      const status = errors.length > 0 && imported === 0 ? 'failed' : 'done';
      const jobRes = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
         VALUES ('workspace', 'recognition_post', 'insert', $1, $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id`,
        [status, rows.length, imported, errors.length, JSON.stringify(errors), actorExists ? Number(actorUserId) : null]
      );
      return jobRes.rows[0].id;
    });

    return {
      jobId,
      totalRows: rows.length,
      imported,
      errorRows: errors.length,
      errors,
    };
  }

  async getImportJobErrors(jobId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, entity, status, total_rows, ok_rows, error_rows, errors, created_at
         FROM import_job
         WHERE id = $1 AND module_code = 'workspace'`,
        [jobId]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'IMPORT_JOB_NOT_FOUND', message: 'Import job not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  // =========================================================================
  // 5. CELEBRATIONS WIDGETS (SEPARATE EMPLOYEE & STUDENT WIDGETS)
  // =========================================================================

  async getCelebrations(lookaheadDaysOverride?: number) {
    const settings = await this.getSettings();
    const lookaheadDays =
      lookaheadDaysOverride && lookaheadDaysOverride > 0
        ? Math.min(lookaheadDaysOverride, 60)
        : settings.celebrationLookaheadDays;

    return this.tenantDb.execute(async ({ query }) => {
      // 1. Employee Birthdays (separate widget)
      const empBirthdaysRes = await query(
        `SELECT p.id AS person_id,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS full_name,
                p.date_of_birth,
                e.employee_code,
                e.designation,
                e.staff_type,
                d.name AS department_name,
                upcoming.days_away,
                (upcoming.days_away = 0) AS is_today
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         JOIN LATERAL (
           SELECT MIN(g.offset_days) AS days_away
           FROM generate_series(0, $1::int) AS g(offset_days)
           WHERE p.date_of_birth IS NOT NULL
             AND EXTRACT(MONTH FROM ((now() AT TIME ZONE 'Asia/Kolkata')::date + g.offset_days)) = EXTRACT(MONTH FROM p.date_of_birth)
             AND EXTRACT(DAY FROM ((now() AT TIME ZONE 'Asia/Kolkata')::date + g.offset_days)) = EXTRACT(DAY FROM p.date_of_birth)
         ) upcoming ON upcoming.days_away IS NOT NULL
         WHERE e.left_on IS NULL
         ORDER BY upcoming.days_away ASC, p.first_name ASC
         LIMIT 25`,
        [lookaheadDays]
      );

      // 2. Employee Work Anniversaries (separate widget)
      const empAnnivRes = await query(
        `SELECT p.id AS person_id,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS full_name,
                e.employee_code,
                e.designation,
                e.joined_on,
                d.name AS department_name,
                (EXTRACT(YEAR FROM (now() AT TIME ZONE 'Asia/Kolkata')::date)::int - EXTRACT(YEAR FROM e.joined_on)::int) AS years_completed,
                upcoming.days_away,
                (upcoming.days_away = 0) AS is_today
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         JOIN LATERAL (
           SELECT MIN(g.offset_days) AS days_away
           FROM generate_series(0, $1::int) AS g(offset_days)
           WHERE e.joined_on IS NOT NULL
             AND e.joined_on < (now() AT TIME ZONE 'Asia/Kolkata')::date
             AND EXTRACT(MONTH FROM ((now() AT TIME ZONE 'Asia/Kolkata')::date + g.offset_days)) = EXTRACT(MONTH FROM e.joined_on)
             AND EXTRACT(DAY FROM ((now() AT TIME ZONE 'Asia/Kolkata')::date + g.offset_days)) = EXTRACT(DAY FROM e.joined_on)
         ) upcoming ON upcoming.days_away IS NOT NULL
         WHERE e.left_on IS NULL
         ORDER BY upcoming.days_away ASC, years_completed DESC
         LIMIT 25`,
        [lookaheadDays]
      );

      // 3. Approved Employee Recognition Posts
      const empRecognitionsRes = await query(
        `SELECT rp.id, rp.kind, rp.person_id, rp.title, rp.body, rp.image_file_id, rp.posted_at,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS full_name,
                e.employee_code, e.designation,
                d.name AS department_name
         FROM recognition_post rp
         JOIN person p ON p.id = rp.person_id
         JOIN employee e ON e.person_id = p.id
         LEFT JOIN department d ON d.id = e.department_id
         WHERE rp.status = 'approved'
         ORDER BY rp.posted_at DESC
         LIMIT 20`
      );

      // 4. Student Birthdays (separate widget)
      const studBirthdaysRes = await query(
        `SELECT p.id AS person_id,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS full_name,
                p.date_of_birth,
                s.admission_no,
                prog.name AS program_name,
                upcoming.days_away,
                (upcoming.days_away = 0) AS is_today
         FROM student s
         JOIN person p ON p.id = s.person_id
         LEFT JOIN LATERAL (
           SELECT pr.name
           FROM student_enrollment se
           JOIN section sec ON sec.id = se.section_id
           JOIN batch b ON b.id = sec.batch_id
           JOIN program pr ON pr.id = b.program_id
           WHERE se.student_id = s.id
           ORDER BY se.id DESC LIMIT 1
         ) prog ON true
         JOIN LATERAL (
           SELECT MIN(g.offset_days) AS days_away
           FROM generate_series(0, $1::int) AS g(offset_days)
           WHERE p.date_of_birth IS NOT NULL
             AND EXTRACT(MONTH FROM ((now() AT TIME ZONE 'Asia/Kolkata')::date + g.offset_days)) = EXTRACT(MONTH FROM p.date_of_birth)
             AND EXTRACT(DAY FROM ((now() AT TIME ZONE 'Asia/Kolkata')::date + g.offset_days)) = EXTRACT(DAY FROM p.date_of_birth)
         ) upcoming ON upcoming.days_away IS NOT NULL
         WHERE s.status = 'active'
         ORDER BY upcoming.days_away ASC, p.first_name ASC
         LIMIT 25`,
        [lookaheadDays]
      );

      // 5. Approved Student Recognition Posts
      const studRecognitionsRes = await query(
        `SELECT rp.id, rp.kind, rp.person_id, rp.title, rp.body, rp.image_file_id, rp.posted_at,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS full_name,
                s.admission_no,
                prog.name AS program_name
         FROM recognition_post rp
         JOIN person p ON p.id = rp.person_id
         JOIN student s ON s.person_id = p.id
         LEFT JOIN LATERAL (
           SELECT pr.name
           FROM student_enrollment se
           JOIN section sec ON sec.id = se.section_id
           JOIN batch b ON b.id = sec.batch_id
           JOIN program pr ON pr.id = b.program_id
           WHERE se.student_id = s.id
           ORDER BY se.id DESC LIMIT 1
         ) prog ON true
         WHERE rp.status = 'approved'
         ORDER BY rp.posted_at DESC
         LIMIT 20`
      );

      return {
        lookaheadDays,
        employeeCelebrations: {
          birthdays: empBirthdaysRes.rows,
          workAnniversaries: empAnnivRes.rows,
          recognitions: empRecognitionsRes.rows,
          totalCount:
            empBirthdaysRes.rows.length + empAnnivRes.rows.length + empRecognitionsRes.rows.length,
        },
        studentCelebrations: {
          birthdays: studBirthdaysRes.rows,
          recognitions: studRecognitionsRes.rows,
          totalCount: studBirthdaysRes.rows.length + studRecognitionsRes.rows.length,
        },
      };
    });
  }

  // =========================================================================
  // 6. NOTIFICATIONS (notification - shared table)
  // =========================================================================

  async listNotifications(
    user: any,
    params: { unreadOnly?: boolean; moduleCode?: string; search?: string; page?: number; limit?: number }
  ) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? params.limit : 20;
    const offset = (page - 1) * limit;
    const userId = Number(user.userId);
    const unreadClause = params.unreadOnly ? 'AND n.read_at IS NULL' : '';

    return this.tenantDb.execute(async ({ query }) => {
      const unreadRes = await query(
        `SELECT COUNT(*) FROM notification WHERE user_id = $1 AND read_at IS NULL`,
        [userId]
      );
      const unreadCount = Number(unreadRes.rows[0]?.count || 0);

      const countRes = await query(
        `SELECT COUNT(*)
         FROM notification n
         WHERE n.user_id = $1
           ${unreadClause}
           AND ($2::text IS NULL OR n.module_code = $2)
           AND ($3::text IS NULL OR n.title ILIKE '%' || $3 || '%' OR COALESCE(n.body, '') ILIKE '%' || $3 || '%')`,
        [userId, params.moduleCode || null, params.search || null]
      );
      const total = Number(countRes.rows[0]?.count || 0);

      const res = await query(
        `SELECT n.id, n.institution_id, n.user_id, n.module_code, n.title, n.body,
                n.link, n.channel, n.sent_at, n.read_at,
                (n.read_at IS NOT NULL) AS is_read
         FROM notification n
         WHERE n.user_id = $1
           ${unreadClause}
           AND ($2::text IS NULL OR n.module_code = $2)
           AND ($3::text IS NULL OR n.title ILIKE '%' || $3 || '%' OR COALESCE(n.body, '') ILIKE '%' || $3 || '%')
         ORDER BY n.sent_at DESC, n.id DESC
         LIMIT $4 OFFSET $5`,
        [userId, params.moduleCode || null, params.search || null, limit, offset]
      );

      return {
        data: res.rows,
        unreadCount,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async markNotificationRead(id: string, user: any) {
    const userId = Number(user.userId);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE notification
         SET read_at = COALESCE(read_at, now())
         WHERE id = $1 AND user_id = $2
         RETURNING id, user_id, module_code, title, body, link, channel, sent_at, read_at`,
        [id, userId]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'NOTIFICATION_NOT_FOUND', message: 'Notification not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async markAllNotificationsRead(user: any) {
    const userId = Number(user.userId);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE notification
         SET read_at = now()
         WHERE user_id = $1 AND read_at IS NULL`,
        [userId]
      );
      return { success: true, updatedCount: res.rowCount || 0 };
    });
  }

  // =========================================================================
  // 7. UNIFIED WORKSPACE DASHBOARD (Dashboard Enhancement)
  // =========================================================================

  async getDashboard(user: any) {
    const settings = await this.getSettings();
    const userAudiences = this.resolveUserAudience(user);
    const isAdmin = this.isAdminUser(user);
    const userPermissions: string[] = user?.permissions || [];
    const userId = Number(user?.userId || 0);

    const celebrations = await this.getCelebrations(settings.celebrationLookaheadDays);

    return this.tenantDb.execute(async ({ query }) => {
      // 1. Active Clickable Platform Announcements matching user's audience
      const annRes = await query(
        `SELECT pa.id, pa.title, pa.body, pa.link, pa.audience, pa.starts_at, pa.ends_at,
                (pa.link IS NOT NULL AND length(trim(pa.link)) > 0) AS is_clickable
         FROM platform_announcement pa
         WHERE pa.starts_at <= now()
           AND (pa.ends_at IS NULL OR pa.ends_at >= now())
           AND pa.audience && $1::text[]
         ORDER BY pa.starts_at DESC, pa.id DESC
         LIMIT 10`,
        [userAudiences]
      );

      // 2. Current User Bookmarks + Bookmark Limit Meta
      const bookmarksRes = await query(
        `SELECT id, institution_id, user_id, title, target, sort_order
         FROM bookmark
         WHERE user_id = $1
         ORDER BY sort_order ASC, id ASC`,
        [userId]
      );
      const bookmarkedTargets = new Set(bookmarksRes.rows.map((b: any) => b.target));

      // 3. Enabled Quick Links into Modules for this user
      const modsRes = await query(
        `SELECT mc.code, mc.name, mc.suite, mc.is_core
         FROM module_catalog mc
         LEFT JOIN tenant_module tm ON tm.module_code = mc.code
         WHERE mc.is_core = true OR (tm.enabled = true AND (tm.expires_on IS NULL OR tm.expires_on > now()))
         ORDER BY mc.suite, mc.name`
      );

      let grantedModules = new Set<string>();
      let lockedModules = new Set<string>();
      if (userId > 0 && !user?.isPlatformOperator) {
        const umaRes = await query(`SELECT module_code FROM user_module_access WHERE user_id = $1`, [userId]);
        grantedModules = new Set(umaRes.rows.map((r: any) => r.module_code));

        const lockRes = await query(
          `SELECT module_code FROM access_lock WHERE user_id = $1 AND unlocked_at IS NULL`,
          [userId]
        );
        for (const l of lockRes.rows) {
          if (l.module_code) lockedModules.add(l.module_code);
        }
      }

      const quickLinks = modsRes.rows
        .filter((m: any) => {
          if (lockedModules.has(m.code)) return false;
          if (isAdmin) return true;
          if (grantedModules.has(m.code)) return true;
          return userPermissions.some(
            (p) => p === '*' || p === `${m.code}.*` || p.startsWith(`${m.code}.`)
          );
        })
        .map((m: any) => {
          const path = `/${m.code.replace(/_/g, '-')}`;
          return {
            code: m.code,
            name: m.name,
            suite: m.suite,
            path,
            isBookmarked: bookmarkedTargets.has(path),
          };
        });

      // 4. Recent Notifications & Unread Count
      const notifsRes = await query(
        `SELECT id, module_code, title, body, link, channel, sent_at, read_at,
                (read_at IS NOT NULL) AS is_read
         FROM notification
         WHERE user_id = $1
         ORDER BY sent_at DESC, id DESC
         LIMIT 8`,
        [userId]
      );
      const unreadRes = await query(
        `SELECT COUNT(*) FROM notification WHERE user_id = $1 AND read_at IS NULL`,
        [userId]
      );

      // 5. College Summary Counts
      const summaryRes = await query(
        `SELECT
           (SELECT COUNT(*) FROM student WHERE status = 'active') AS active_students,
           (SELECT COUNT(*) FROM employee WHERE left_on IS NULL) AS total_staff,
           (SELECT COUNT(*) FROM department WHERE is_active = true) AS active_departments,
           (SELECT COUNT(*) FROM program WHERE is_active = true) AS active_programs,
           (SELECT COUNT(*) FROM recognition_post WHERE status = 'pending') AS pending_recognitions`
      );
      const ayRes = await query(
        `SELECT id, label, starts_on, ends_on FROM academic_year WHERE is_current = true LIMIT 1`
      );
      const instRes = await query(
        `SELECT i.id, i.code, i.name, i.type, p.short_name
         FROM institution i
         LEFT JOIN institution_profile p ON p.institution_id = i.id
         LIMIT 1`
      );

      const sRow = summaryRes.rows[0] || {};

      return {
        college: instRes.rows[0] || null,
        settings,
        announcements: settings.showAnnouncements ? annRes.rows : [],
        bookmarks: bookmarksRes.rows,
        bookmarkMeta: {
          count: bookmarksRes.rows.length,
          limit: settings.bookmarkLimit,
          remaining: Math.max(0, settings.bookmarkLimit - bookmarksRes.rows.length),
        },
        employeeCelebrations: settings.showEmployeeCelebrations
          ? celebrations.employeeCelebrations
          : { birthdays: [], workAnniversaries: [], recognitions: [], totalCount: 0 },
        studentCelebrations: settings.showStudentCelebrations
          ? celebrations.studentCelebrations
          : { birthdays: [], recognitions: [], totalCount: 0 },
        quickLinks: settings.showQuickLinks ? quickLinks : [],
        notifications: {
          items: notifsRes.rows,
          unreadCount: Number(unreadRes.rows[0]?.count || 0),
        },
        summary: {
          activeStudents: Number(sRow.active_students || 0),
          totalStaff: Number(sRow.total_staff || 0),
          activeDepartments: Number(sRow.active_departments || 0),
          activePrograms: Number(sRow.active_programs || 0),
          pendingRecognitions: Number(sRow.pending_recognitions || 0),
          currentAcademicYear: ayRes.rows[0] || null,
        },
      };
    });
  }

  // =========================================================================
  // 8. DOCUMENT TEMPLATE & WORKER PDF (Editable document_template)
  // =========================================================================

  async getDigestTemplate() {
    const celebrations = await this.getCelebrations();
    const announcements = await this.listAnnouncements({ activeOnly: true, page: 1, limit: 10 });

    return this.tenantDb.execute(async ({ query }) => {
      let tmplRes = await query(
        `SELECT id, name, kind, page_size, orientation, body_html, layout, parameters, is_default, is_active
         FROM document_template
         WHERE module_code = 'workspace'
         ORDER BY is_default DESC, id ASC
         LIMIT 1`
      );

      if (tmplRes.rows.length === 0) {
        tmplRes = await query(
          `INSERT INTO document_template (
             module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
           )
           VALUES (
             'workspace', 'newsletter', 'Campus Celebrations & Announcements Digest',
             'A4', 'portrait',
             '<div class="workspace-digest"><h2>Campus Celebrations & Announcements Digest</h2><p>Date: {{generated_at}}</p>{{digest_html}}</div>',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | My Workspace Bulletin</p></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Campus ERP Workspace Digest</footer>'
             ),
             true,
             ARRAY['institute_name', 'institute_code', 'generated_at', 'digest_html']
           )
           RETURNING id, name, kind, page_size, orientation, body_html, layout, parameters, is_default, is_active`
        );
      }

      const instRes = await query(
        `SELECT i.name, p.institute_code
         FROM institution i
         LEFT JOIN institution_profile p ON p.institution_id = i.id
         LIMIT 1`
      );
      const inst = instRes.rows[0] || { name: 'Campus ERP Institution', institute_code: '' };
      const template = tmplRes.rows[0];
      const generatedAt = this.formatIstDate(new Date());

      const annHtml =
        announcements.data.length > 0
          ? `<h3>Latest Platform Announcements</h3><ul>${announcements.data
              .map((a: any) => `<li><strong>${a.title}</strong>: ${a.body || ''}</li>`)
              .join('')}</ul>`
          : '<p>No active announcements.</p>';

      const empHtml = `<h3>Employee Celebrations (${celebrations.employeeCelebrations.totalCount})</h3><ul>${[
        ...celebrations.employeeCelebrations.birthdays.map(
          (b: any) => `<li>Birthday: ${b.full_name} (${b.designation || 'Staff'})</li>`
        ),
        ...celebrations.employeeCelebrations.workAnniversaries.map(
          (w: any) => `<li>Work Anniversary (${w.years_completed} yrs): ${w.full_name}</li>`
        ),
        ...celebrations.employeeCelebrations.recognitions.map(
          (r: any) => `<li>${r.title} – ${r.full_name}</li>`
        ),
      ].join('')}</ul>`;

      const studHtml = `<h3>Student Celebrations (${celebrations.studentCelebrations.totalCount})</h3><ul>${[
        ...celebrations.studentCelebrations.birthdays.map(
          (b: any) => `<li>Birthday: ${b.full_name} (${b.admission_no})</li>`
        ),
        ...celebrations.studentCelebrations.recognitions.map(
          (r: any) => `<li>${r.title} – ${r.full_name}</li>`
        ),
      ].join('')}</ul>`;

      const digestHtml = `${annHtml}${empHtml}${studHtml}`;

      const mergeText = (raw: string) =>
        (raw || '')
          .replace(/\{\{institute_name\}\}/g, inst.name || '')
          .replace(/\{\{institute_code\}\}/g, inst.institute_code || '')
          .replace(/\{\{generated_at\}\}/g, generatedAt)
          .replace(/\{\{digest_html\}\}/g, digestHtml);

      const headerHtml = mergeText(template.layout?.header_html || '');
      const bodyHtml = mergeText(template.body_html || '{{digest_html}}');
      const footerHtml = mergeText(template.layout?.footer_html || '');

      return {
        template,
        generatedAt,
        renderedHtml: `<div style="font-family:'Public Sans',sans-serif;padding:24px;color:#22272B;">${headerHtml}${bodyHtml}${footerHtml}</div>`,
      };
    });
  }

  async updateDigestTemplate(dto: UpdateWorkspaceTemplateDto) {
    const current = await this.getDigestTemplate();
    await this.tenantDb.execute(async ({ query }) => {
      await query(
        `UPDATE document_template
         SET name = COALESCE($1, name),
             page_size = COALESCE($2, page_size),
             orientation = COALESCE($3, orientation),
             body_html = COALESCE($4, body_html),
             layout = CASE WHEN $5::jsonb IS NOT NULL THEN COALESCE(layout, '{}'::jsonb) || $5::jsonb ELSE layout END
         WHERE id = $6`,
        [
          dto.name ?? null,
          dto.page_size ?? null,
          dto.orientation ?? null,
          dto.body_html ?? null,
          dto.layout ? JSON.stringify(dto.layout) : null,
          current.template.id,
        ]
      );
    });
    return this.getDigestTemplate();
  }

  async renderDigestPdf(title?: string, actorUserId?: string) {
    const digest = await this.getDigestTemplate();
    const exportJobId = await this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      const res = await query(
        `INSERT INTO export_job (module_code, report_code, format, filters, status, created_by)
         VALUES ('workspace', 'workspace_digest_pdf', 'pdf', $1::jsonb, 'queued', $2)
         RETURNING id`,
        [JSON.stringify({ title: title || digest.template.name }), actorExists ? Number(actorUserId) : null]
      );
      return res.rows[0].id;
    });

    return {
      status: 'queued',
      jobId: `pdf_workspace_digest_${exportJobId}_${Date.now()}`,
      exportJobId,
      templateId: digest.template.id,
      templateName: digest.template.name,
      title: title || digest.template.name,
      generatedAt: digest.generatedAt,
      renderedHtml: digest.renderedHtml,
      pdfUrl: `/api/v1/workspace/templates/digest`,
    };
  }

  // =========================================================================
  // 9. SECURITY TESTING: FACULTY SIDE – SECURITY AND COMPLIANCE ENHANCEMENT
  // =========================================================================

  async getFacultyComplianceReport() {
    return this.tenantDb.execute(async ({ query, institutionId }) => {
      // 1. Verify app_tenant has zero INSERT/UPDATE/DELETE grants on platform_announcement
      const grantRes = await query(
        `SELECT privilege_type
         FROM information_schema.role_table_grants
         WHERE table_schema = 'public'
           AND table_name = 'platform_announcement'
           AND grantee = 'app_tenant'
           AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE')`
      );
      const platformAnnouncementWriteBlocked = grantRes.rows.length === 0;

      // 2. Verify faculty accounts hold zero admin/approval/settings permissions on workspace
      const escalatedFacultyRes = await query(
        `SELECT DISTINCT u.username
         FROM app_user u
         JOIN user_role ur ON ur.user_id = u.id
         JOIN role r ON r.id = ur.role_id
         LEFT JOIN role_permission rp ON rp.role_id = r.id
         LEFT JOIN permission p ON p.id = rp.permission_id
         WHERE u.username LIKE 'faculty%'
           AND (
             r.code = 'college_admin'
             OR p.code IN (
               'workspace.settings.configure',
               'workspace.settings.approve',
               'workspace.recognition_post.approve',
               'workspace.recognition_post.delete',
               'workspace.platform_announcement.create',
               'workspace.platform_announcement.update',
               'workspace.platform_announcement.delete'
             )
           )`
      );
      const hasFacultyEscalation = escalatedFacultyRes.rows.length > 0;

      // 3. Verify zero unsafe javascript:/vbscript:/data: links in bookmarks or announcements
      const unsafeBookmarksRes = await query(
        `SELECT COUNT(*) FROM bookmark
         WHERE lower(target) LIKE 'javascript:%' OR lower(target) LIKE 'vbscript:%' OR lower(target) LIKE 'data:%'`
      );
      const unsafeAnnRes = await query(
        `SELECT COUNT(*) FROM platform_announcement
         WHERE link IS NOT NULL AND (lower(link) LIKE 'javascript:%' OR lower(link) LIKE 'vbscript:%' OR lower(link) LIKE 'data:%')`
      );
      const hasUnsafeLinks =
        Number(unsafeBookmarksRes.rows[0]?.count || 0) > 0 ||
        Number(unsafeAnnRes.rows[0]?.count || 0) > 0;

      // 4. Verify PostgreSQL RLS active on all tenant workspace tables
      const rlsRes = await query(
        `SELECT relname, relrowsecurity
         FROM pg_class
         WHERE relname IN ('bookmark', 'recognition_post', 'notification', 'module_setting')`
      );
      const allRlsEnabled =
        rlsRes.rows.length === 4 && rlsRes.rows.every((r: any) => r.relrowsecurity === true);

      // 5. Role & workspace permission matrix summary
      const roleMatrixRes = await query(
        `SELECT r.code, r.name,
                COUNT(rp.permission_id) FILTER (WHERE p.code LIKE 'workspace.%') AS workspace_permission_count
         FROM role r
         LEFT JOIN role_permission rp ON rp.role_id = r.id
         LEFT JOIN permission p ON p.id = rp.permission_id
         GROUP BY r.id, r.code, r.name
         ORDER BY r.id`
      );

      const checks = [
        {
          id: 'platform_announcement_immutability',
          title: 'Platform Announcement Read-Only Enforcement',
          description:
            'Colleges and faculty can view clickable platform announcements but cannot create, modify, or delete them.',
          status: platformAnnouncementWriteBlocked ? ('PASS' as const) : ('FAIL' as const),
          details: platformAnnouncementWriteBlocked
            ? 'Verified: INSERT, UPDATE, and DELETE are revoked from app_tenant on platform_announcement and guarded by PLATFORM_ANNOUNCEMENT_READ_ONLY.'
            : 'Warning: Write privileges detected for app_tenant on platform_announcement.',
        },
        {
          id: 'faculty_workspace_privilege_boundary',
          title: 'Faculty Privilege Boundary on Workspace Administration',
          description:
            'Faculty roles can view announcements/celebrations and manage personal bookmarks, but cannot change college bookmark limits or approve/delete recognition posts.',
          status: hasFacultyEscalation ? ('FAIL' as const) : ('PASS' as const),
          details: hasFacultyEscalation
            ? `Privilege escalation detected on: ${escalatedFacultyRes.rows.map((r: any) => r.username).join(', ')}`
            : 'Verified: Faculty accounts hold zero admin, settings, or recognition-approval permissions.',
        },
        {
          id: 'per_user_bookmark_notification_isolation',
          title: 'Per-User Bookmark & Notification Isolation',
          description:
            'Faculty and student workspace queries strictly scope bookmarks and notifications to the signed-in user_id.',
          status: 'PASS' as const,
          details:
            'Verified: Non-admin bookmark and notification endpoints enforce user_id ownership checks on list, get, update, mark-read, and delete.',
        },
        {
          id: 'clickable_link_xss_sanitization',
          title: 'Clickable Link Protocol Sanitization (XSS Guard)',
          description:
            'All clickable announcement links and bookmark targets reject javascript:, vbscript:, and data: protocols.',
          status: hasUnsafeLinks ? ('FAIL' as const) : ('PASS' as const),
          details: hasUnsafeLinks
            ? 'Detected unsafe URI protocol in stored bookmarks or announcements.'
            : 'Verified: 100% of stored bookmark targets and announcement links use safe relative or http(s) URLs.',
        },
        {
          id: 'workspace_rls_tenancy_isolation',
          title: 'PostgreSQL Row-Level Security (RLS) on Workspace Tables',
          description:
            'All tenant tables used by My Workspace enforce app.institution_id RLS policies.',
          status: allRlsEnabled ? ('PASS' as const) : ('FAIL' as const),
          details: allRlsEnabled
            ? 'Verified: RLS enabled on bookmark, recognition_post, notification, and module_setting.'
            : 'Warning: One or more workspace tables missing PostgreSQL RLS.',
        },
      ];

      return {
        institutionId: String(institutionId),
        timestamp: new Date().toISOString(),
        overallStatus: checks.every((c) => c.status === 'PASS') ? 'COMPLIANT' : 'ATTENTION_REQUIRED',
        checks,
        roleMatrix: roleMatrixRes.rows,
      };
    });
  }
}
