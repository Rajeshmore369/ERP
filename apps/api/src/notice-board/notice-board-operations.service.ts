import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import { TenantDbService } from '../database/tenant-db.service.js';
import { NoticeBoardCoreService } from './notice-board-core.service.js';
import {
  CreateNoticeRecipientDto,
  UpdateNoticeRecipientDto,
  CreateNoticeCategoryDto,
  UpdateNoticeCategoryDto,
  AssignNoticeCategoryAccessDto,
  AssignNoticeApproverDto,
  UpdateNoticeTemplateDto,
  PrintNoticesPdfDto,
  SendNoticeDigestDto,
} from './dto/notice-board.dto.js';

@Injectable()
export class NoticeBoardOperationsService {
  constructor(
    private tenantDb: TenantDbService,
    private coreService: NoticeBoardCoreService
  ) {}

  // =========================================================================
  // 1. NOTICE RECIPIENTS CRUD & EXPORT (notice_recipient)
  // =========================================================================

  async listRecipients(filters: {
    search?: string;
    notice_id?: string;
    user_id?: string;
    read_status?: string;
    source?: string;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    limit?: number;
  }) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 250) : 25;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      read_at: 'nr.read_at',
      recipient_name: 'p.first_name',
      notice_title: 'n.title',
      id: 'nr.id',
    };
    const sortCol = allowedSort[filters.sortBy || 'id'] || 'nr.id';
    const sortDir = filters.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      const clauses: string[] = ['1=1'];

      if (filters.search && filters.search.trim()) {
        const p = add(`%${filters.search.trim()}%`);
        clauses.push(
          `(n.title ILIKE ${p} OR COALESCE(p.first_name, '') ILIKE ${p} OR COALESCE(p.last_name, '') ILIKE ${p} OR COALESCE(u.username, '') ILIKE ${p})`
        );
      }
      if (filters.notice_id && filters.notice_id !== 'all') {
        const p = add(Number(filters.notice_id));
        clauses.push(`nr.notice_id = ${p}`);
      }
      if (filters.user_id && filters.user_id !== 'all') {
        const p = add(Number(filters.user_id));
        clauses.push(`nr.user_id = ${p}`);
      }
      if (filters.read_status === 'read') {
        clauses.push(`nr.read_at IS NOT NULL`);
      } else if (filters.read_status === 'unread') {
        clauses.push(`nr.read_at IS NULL`);
      }
      if (filters.source && filters.source !== 'all') {
        const p = add(filters.source.trim());
        clauses.push(`nr.scope->>'source' = ${p}`);
      }

      const whereSql = clauses.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM notice_recipient nr
         JOIN notice n ON n.id = nr.notice_id
         LEFT JOIN app_user u ON u.id = nr.user_id
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;
      const rowsRes = await query(
        `SELECT nr.id, nr.notice_id, nr.user_id, nr.scope, nr.read_at,
                n.title AS notice_title, n.category AS notice_category, n.status AS notice_status,
                u.username,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS recipient_name,
                p.email
         FROM notice_recipient nr
         JOIN notice n ON n.id = nr.notice_id
         LEFT JOIN app_user u ON u.id = nr.user_id
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, nr.id DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          is_read: Boolean(r.read_at),
          read_at_ist: this.coreService.formatIstDate(r.read_at),
        })),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async exportRecipients(filters: Record<string, any>, user: any) {
    const listing = await this.listRecipients({ ...filters, page: 1, limit: 250 });
    const lines = ['id,notice_id,notice_title,recipient_name,username,source,is_read,read_at_ist'];
    for (const r of listing.data) {
      lines.push(
        [
          r.id,
          r.notice_id,
          r.notice_title,
          r.recipient_name,
          r.username || '',
          r.scope?.source || 'all',
          r.is_read,
          r.read_at_ist || '',
        ]
          .map((v) => this.coreService.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordExportJobInTx(
        query,
        'notice_recipients_export',
        'csv',
        filters,
        Buffer.from(csv, 'utf8'),
        user?.userId
      )
    );
    return { jobId, rowCount: listing.data.length, csv };
  }

  async getRecipient(idRaw: string): Promise<Record<string, any>> {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        { title: 'Recipient Not Found', code: 'NOTICE_RECIPIENT_NOT_FOUND', message: `Recipient '${idRaw}' not found` },
        HttpStatus.NOT_FOUND
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT nr.id, nr.notice_id, nr.user_id, nr.scope, nr.read_at,
                n.title AS notice_title,
                u.username,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS recipient_name
         FROM notice_recipient nr
         JOIN notice n ON n.id = nr.notice_id
         LEFT JOIN app_user u ON u.id = nr.user_id
         LEFT JOIN person p ON p.id = u.person_id
         WHERE nr.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Recipient Not Found', code: 'NOTICE_RECIPIENT_NOT_FOUND', message: `Recipient '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const r = res.rows[0];
      return {
        ...r,
        is_read: Boolean(r.read_at),
        read_at_ist: this.coreService.formatIstDate(r.read_at),
      };
    });
  }

  async createRecipient(dto: CreateNoticeRecipientDto) {
    const createdId = await this.tenantDb.execute(async ({ query }) => {
      const nCheck = await query(`SELECT id FROM notice WHERE id = $1`, [Number(dto.notice_id)]);
      if (nCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Notice Not Found', code: 'NOTICE_NOT_FOUND', message: 'Notice not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const uCheck = await query(`SELECT id FROM app_user WHERE id = $1`, [Number(dto.user_id)]);
      if (uCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'User Not Found', code: 'USER_NOT_FOUND', message: 'Target user not found in this college' },
          HttpStatus.NOT_FOUND
        );
      }

      const existing = await query(
        `SELECT id FROM notice_recipient WHERE notice_id = $1 AND user_id = $2 LIMIT 1`,
        [Number(dto.notice_id), Number(dto.user_id)]
      );
      if (existing.rows.length > 0) {
        return String(existing.rows[0].id);
      }

      const ins = await query(
        `INSERT INTO notice_recipient (notice_id, user_id, scope)
         VALUES ($1, $2, $3::jsonb)
         RETURNING id`,
        [Number(dto.notice_id), Number(dto.user_id), JSON.stringify(dto.scope || { source: 'direct' })]
      );
      return String(ins.rows[0].id);
    });
    return this.getRecipient(createdId);
  }

  async updateRecipient(idRaw: string, dto: UpdateNoticeRecipientDto) {
    await this.getRecipient(idRaw);
    await this.tenantDb.execute(async ({ query }) => {
      await query(
        `UPDATE notice_recipient
         SET scope = COALESCE($1::jsonb, scope),
             read_at = CASE
               WHEN $2::boolean IS TRUE THEN COALESCE(read_at, now())
               WHEN $2::boolean IS FALSE THEN NULL
               ELSE read_at
             END
         WHERE id = $3`,
        [dto.scope ? JSON.stringify(dto.scope) : null, dto.mark_read ?? null, Number(idRaw)]
      );
    });
    return this.getRecipient(idRaw);
  }

  async deleteRecipient(idRaw: string) {
    await this.getRecipient(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM notice_recipient WHERE id = $1`, [Number(idRaw)]);
      return { deleted: true, id: idRaw };
    });
  }

  // =========================================================================
  // 2. GRANT ACCESS SETTINGS: CATEGORIES, POSTING GRANTS & APPROVERS
  // =========================================================================

  async getGrantAccessOverview() {
    return this.tenantDb.execute(async ({ query }) => {
      const catStats = await query(
        `SELECT
           COUNT(*)::int AS total_categories,
           COUNT(*) FILTER (WHERE is_active = true)::int AS active_categories,
           COUNT(*) FILTER (WHERE (meta->>'requires_approval')::boolean IS TRUE AND is_active = true)::int AS approval_required_categories
         FROM lookup_value
         WHERE list_code = 'notice_category'`
      );
      const grantStats = await query(
        `SELECT
           COUNT(*)::int AS total_grants,
           COUNT(DISTINCT user_id) FILTER (WHERE user_id IS NOT NULL)::int AS granted_users_count
         FROM access_grant
         WHERE module_code = 'notice_board'`
      );
      const approverStats = await query(
        `SELECT COUNT(*)::int AS active_approvers_count
         FROM approver_assignment
         WHERE module_code = 'notice_board' AND subject_type = 'notice' AND is_active = true`
      );

      return {
        ...catStats.rows[0],
        ...grantStats.rows[0],
        ...approverStats.rows[0],
      };
    });
  }

  async listCategories(filters: { search?: string; requires_approval?: string; is_active?: string }) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      const clauses: string[] = [`lv.list_code = 'notice_category'`];

      if (filters.search && filters.search.trim()) {
        const p = add(`%${filters.search.trim()}%`);
        clauses.push(`(lv.label ILIKE ${p} OR COALESCE(lv.code, '') ILIKE ${p})`);
      }
      if (filters.requires_approval === 'true' || filters.requires_approval === 'false') {
        const p = add(filters.requires_approval === 'true');
        clauses.push(`COALESCE((lv.meta->>'requires_approval')::boolean, false) = ${p}`);
      }
      if (filters.is_active === 'true' || filters.is_active === 'false') {
        const p = add(filters.is_active === 'true');
        clauses.push(`lv.is_active = ${p}`);
      }

      const res = await query(
        `SELECT lv.id, lv.list_code, lv.code, lv.label, lv.sort_order, lv.is_active, lv.meta, lv.created_at,
                (SELECT COUNT(*)::int FROM notice n WHERE n.category_id = lv.id) AS notice_count,
                (SELECT COUNT(*)::int FROM access_grant ag
                 WHERE ag.module_code = 'notice_board' AND ag.screen = 'notice_board.category:' || lv.id::text) AS grant_count
         FROM lookup_value lv
         WHERE ${clauses.join(' AND ')}
         ORDER BY lv.sort_order ASC, lv.label ASC`,
        params
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          requires_approval: Boolean(r.meta?.requires_approval),
          color: r.meta?.color || '#1E3A5F',
          description: r.meta?.description || '',
          created_at_ist: this.coreService.formatIstDate(r.created_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async createCategory(dto: CreateNoticeCategoryDto) {
    const label = dto.label.trim();
    const code =
      dto.code?.trim() ||
      label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');

    return this.tenantDb.execute(async ({ query }) => {
      const dup = await query(
        `SELECT id FROM lookup_value WHERE list_code = 'notice_category' AND LOWER(label) = LOWER($1) LIMIT 1`,
        [label]
      );
      if (dup.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Duplicate Category',
            code: 'NOTICE_CATEGORY_EXISTS',
            message: `Notice category '${label}' already exists`,
          },
          HttpStatus.CONFLICT
        );
      }

      const meta = {
        requires_approval: Boolean(dto.requires_approval),
        color: dto.color || '#1E3A5F',
        description: dto.description?.trim() || '',
      };

      const res = await query(
        `INSERT INTO lookup_value (list_code, code, label, sort_order, is_active, meta)
         VALUES ('notice_category', $1, $2, $3, true, $4::jsonb)
         RETURNING *`,
        [code, label, dto.sort_order ?? 0, JSON.stringify(meta)]
      );
      const r = res.rows[0];
      return {
        ...r,
        requires_approval: Boolean(r.meta?.requires_approval),
        color: r.meta?.color || '#1E3A5F',
        description: r.meta?.description || '',
      };
    });
  }

  async updateCategory(idRaw: string, dto: UpdateNoticeCategoryDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(
        `SELECT id, label, meta FROM lookup_value WHERE id = $1 AND list_code = 'notice_category'`,
        [Number(idRaw)]
      );
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Category Not Found', code: 'NOTICE_CATEGORY_NOT_FOUND', message: `Category '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const nextMeta = {
        ...(cur.meta || {}),
        ...(dto.requires_approval !== undefined ? { requires_approval: dto.requires_approval } : {}),
        ...(dto.color !== undefined ? { color: dto.color } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
      };

      const res = await query(
        `UPDATE lookup_value
         SET label = COALESCE($1, label),
             sort_order = COALESCE($2, sort_order),
             is_active = COALESCE($3, is_active),
             meta = $4::jsonb
         WHERE id = $5 AND list_code = 'notice_category'
         RETURNING *`,
        [
          dto.label?.trim() || null,
          dto.sort_order ?? null,
          dto.is_active ?? null,
          JSON.stringify(nextMeta),
          Number(idRaw),
        ]
      );

      if (dto.label?.trim()) {
        await query(`UPDATE notice SET category = $1 WHERE category_id = $2`, [dto.label.trim(), Number(idRaw)]);
      }

      const r = res.rows[0];
      return {
        ...r,
        requires_approval: Boolean(r.meta?.requires_approval),
        color: r.meta?.color || '#1E3A5F',
        description: r.meta?.description || '',
      };
    });
  }

  async deleteCategory(idRaw: string) {
    const id = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id FROM lookup_value WHERE id = $1 AND list_code = 'notice_category'`, [id]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Category Not Found', code: 'NOTICE_CATEGORY_NOT_FOUND', message: `Category '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }

      // Clean up category grants
      await query(
        `DELETE FROM access_grant WHERE module_code = 'notice_board' AND screen = $1`,
        [`notice_board.category:${id}`]
      );

      const used = await query(`SELECT COUNT(*)::int AS c FROM notice WHERE category_id = $1`, [id]);
      if ((used.rows[0]?.c || 0) > 0) {
        await query(`UPDATE lookup_value SET is_active = false WHERE id = $1`, [id]);
        return { deleted: false, deactivated: true, id: idRaw };
      }

      await query(`DELETE FROM lookup_value WHERE id = $1`, [id]);
      return { deleted: true, id: idRaw };
    });
  }

  async listCategoryGrants(filters: { search?: string; category_id?: string }) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      const clauses: string[] = [`ag.module_code = 'notice_board'`];

      if (filters.category_id && filters.category_id !== 'all') {
        const p = add(`notice_board.category:${filters.category_id}`);
        clauses.push(`(ag.screen = ${p} OR ag.screen = 'notice_board.category:*')`);
      }
      if (filters.search && filters.search.trim()) {
        const p = add(`%${filters.search.trim()}%`);
        clauses.push(
          `(COALESCE(p.first_name, '') ILIKE ${p} OR COALESCE(p.last_name, '') ILIKE ${p} OR COALESCE(u.username, '') ILIKE ${p} OR COALESCE(r.name, '') ILIKE ${p} OR COALESCE(e.employee_code, '') ILIKE ${p})`
        );
      }

      const res = await query(
        `SELECT ag.id, ag.module_code, ag.screen, ag.user_id, ag.role_id, ag.scope,
                ag.can_view, ag.can_add, ag.can_edit, ag.can_delete, ag.granted_at,
                u.username,
                CASE WHEN p.id IS NOT NULL THEN TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ELSE NULL END AS user_name,
                e.employee_code, e.designation,
                r.code AS role_code, r.name AS role_name,
                lv.id AS category_id, lv.label AS category_label
         FROM access_grant ag
         LEFT JOIN app_user u ON u.id = ag.user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = p.id
         LEFT JOIN role r ON r.id = ag.role_id
         LEFT JOIN lookup_value lv ON ('notice_board.category:' || lv.id::text) = ag.screen
         WHERE ${clauses.join(' AND ')}
         ORDER BY ag.id DESC`,
        params
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          category_label:
            r.screen === 'notice_board.category:*' ? 'All Notice Categories' : r.category_label || r.screen,
          granted_at_ist: this.coreService.formatIstDate(r.granted_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async assignCategoryAccess(dto: AssignNoticeCategoryAccessDto, actorUserId?: string) {
    if (!dto.user_id && !dto.role_id) {
      throw new HttpException(
        { title: 'Principal Required', code: 'GRANT_PRINCIPAL_REQUIRED', message: 'Provide user_id or role_id' },
        HttpStatus.BAD_REQUEST
      );
    }

    const screen =
      !dto.category_id || dto.category_id === '*' || dto.category_id === 'all'
        ? 'notice_board.category:*'
        : `notice_board.category:${dto.category_id}`;

    return this.tenantDb.execute(async ({ query }) => {
      if (dto.category_id && dto.category_id !== '*' && dto.category_id !== 'all') {
        const catCheck = await query(
          `SELECT id FROM lookup_value WHERE id = $1 AND list_code = 'notice_category'`,
          [Number(dto.category_id)]
        );
        if (catCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Category Not Found', code: 'NOTICE_CATEGORY_NOT_FOUND', message: 'Notice category not found' },
            HttpStatus.NOT_FOUND
          );
        }
      }

      if (dto.user_id) {
        const uCheck = await query(`SELECT id FROM app_user WHERE id = $1`, [Number(dto.user_id)]);
        if (uCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'User Not Found', code: 'USER_NOT_FOUND', message: 'User not found in this college' },
            HttpStatus.NOT_FOUND
          );
        }
      }

      // Upsert access_grant for same user/role + screen
      const existing = await query(
        `SELECT id FROM access_grant
         WHERE module_code = 'notice_board'
           AND screen = $1
           AND (
             ($2::bigint IS NOT NULL AND user_id = $2)
             OR ($3::bigint IS NOT NULL AND role_id = $3)
           )
         LIMIT 1`,
        [screen, dto.user_id ? Number(dto.user_id) : null, dto.role_id ? Number(dto.role_id) : null]
      );

      if (existing.rows.length > 0) {
        const upd = await query(
          `UPDATE access_grant
           SET can_view = $1, can_add = $2, can_edit = $3, can_delete = $4,
               scope = COALESCE($5::jsonb, scope), granted_by = $6, granted_at = now()
           WHERE id = $7
           RETURNING *`,
          [
            dto.can_view !== false,
            dto.can_add !== false,
            dto.can_edit !== false,
            Boolean(dto.can_delete),
            dto.scope ? JSON.stringify(dto.scope) : null,
            actorUserId ? Number(actorUserId) : null,
            existing.rows[0].id,
          ]
        );
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO access_grant (
           module_code, screen, user_id, role_id, scope, can_view, can_add, can_edit, can_delete, granted_by
         )
         VALUES ('notice_board', $1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          screen,
          dto.user_id ? Number(dto.user_id) : null,
          dto.role_id ? Number(dto.role_id) : null,
          JSON.stringify(dto.scope || {}),
          dto.can_view !== false,
          dto.can_add !== false,
          dto.can_edit !== false,
          Boolean(dto.can_delete),
          actorUserId ? Number(actorUserId) : null,
        ]
      );
      return ins.rows[0];
    });
  }

  async deleteCategoryGrant(grantIdRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(
        `DELETE FROM access_grant WHERE id = $1 AND module_code = 'notice_board' RETURNING id`,
        [Number(grantIdRaw)]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Grant Not Found', code: 'GRANT_NOT_FOUND', message: 'Category access grant not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: grantIdRaw };
    });
  }

  async listApproverAssignments(search?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const sParam = search?.trim() ? `%${search.trim()}%` : null;
      const res = await query(
        `SELECT aa.id, aa.module_code, aa.subject_type, aa.level, aa.scope,
                aa.approver_user_id, aa.approver_role_id, aa.is_active,
                u.username,
                CASE WHEN p.id IS NOT NULL THEN TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ELSE NULL END AS approver_user_name,
                r.code AS approver_role_code, r.name AS approver_role_name,
                lv.label AS category_label
         FROM approver_assignment aa
         LEFT JOIN app_user u ON u.id = aa.approver_user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN role r ON r.id = aa.approver_role_id
         LEFT JOIN lookup_value lv ON lv.id::text = (aa.scope->>'category_id')
         WHERE aa.module_code = 'notice_board' AND aa.subject_type = 'notice'
           AND ($1::text IS NULL OR COALESCE(p.first_name, '') ILIKE $1 OR COALESCE(u.username, '') ILIKE $1 OR COALESCE(r.name, '') ILIKE $1)
         ORDER BY aa.level ASC, aa.id DESC`,
        [sParam]
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          category_label: r.category_label || 'All Approval-Gated Categories',
        })),
        total: res.rows.length,
      };
    });
  }

  async createApproverAssignment(dto: AssignNoticeApproverDto) {
    if (!dto.approver_user_id && !dto.approver_role_id) {
      throw new HttpException(
        {
          title: 'Approver Required',
          code: 'APPROVER_PRINCIPAL_REQUIRED',
          message: 'Provide approver_user_id or approver_role_id',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const scope = dto.category_id && dto.category_id !== 'all' ? { category_id: String(dto.category_id) } : {};
      const ins = await query(
        `INSERT INTO approver_assignment (
           module_code, subject_type, level, scope, approver_user_id, approver_role_id, is_active
         )
         VALUES ('notice_board', 'notice', $1, $2::jsonb, $3, $4, true)
         RETURNING *`,
        [
          dto.level || 1,
          JSON.stringify(scope),
          dto.approver_user_id ? Number(dto.approver_user_id) : null,
          dto.approver_role_id ? Number(dto.approver_role_id) : null,
        ]
      );
      return ins.rows[0];
    });
  }

  async deleteApproverAssignment(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(
        `DELETE FROM approver_assignment
         WHERE id = $1 AND module_code = 'notice_board' AND subject_type = 'notice'
         RETURNING id`,
        [Number(idRaw)]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Approver Assignment Not Found', code: 'APPROVER_NOT_FOUND', message: 'Approver assignment not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: idRaw };
    });
  }

  // =========================================================================
  // 3. REPORTS (OVERVIEW, DEPARTMENT COUNT, DEPARTMENT LIST, NOTICES LIST)
  // =========================================================================

  async getReportsOverview() {
    const deptCounts = await this.getDepartmentNoticeCountReport();
    return this.tenantDb.execute(async ({ query }) => {
      const totalsRes = await query(
        `SELECT
           COUNT(*)::int AS total_notices,
           COUNT(*) FILTER (WHERE status = 'published')::int AS published_notices,
           COUNT(*) FILTER (WHERE status = 'pending_approval')::int AS pending_notices,
           COUNT(*) FILTER (WHERE status = 'declined')::int AS declined_notices
         FROM notice`
      );
      return {
        summary: totalsRes.rows[0],
        departmentCounts: deptCounts.rows,
      };
    });
  }

  async getDepartmentNoticeCountReport(search?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const sParam = search?.trim() ? `%${search.trim()}%` : null;
      const res = await query(
        `SELECT
           d.id AS department_id,
           d.code AS department_code,
           d.name AS department_name,
           COUNT(DISTINCT n.id)::int AS total_notices,
           COUNT(DISTINCT n.id) FILTER (WHERE n.status = 'published')::int AS published_count,
           COUNT(DISTINCT n.id) FILTER (WHERE n.status = 'pending_approval')::int AS pending_count,
           COUNT(nr.id)::int AS recipient_deliveries,
           COUNT(nr.id) FILTER (WHERE nr.read_at IS NOT NULL)::int AS read_count
         FROM department d
         LEFT JOIN notice n ON (
           (n.audience->>'all')::boolean IS TRUE
           OR (n.audience->>'select_all_departments')::boolean IS TRUE
           OR EXISTS (
             SELECT 1 FROM jsonb_array_elements_text(COALESCE(n.audience->'department_ids', '[]'::jsonb)) elem
             WHERE elem::bigint = d.id
           )
         )
         LEFT JOIN notice_recipient nr ON nr.notice_id = n.id
         WHERE d.is_active = true
           AND ($1::text IS NULL OR d.name ILIKE $1 OR d.code ILIKE $1)
         GROUP BY d.id, d.code, d.name
         ORDER BY total_notices DESC, d.name ASC`,
        [sParam]
      );

      return {
        rows: res.rows.map((r: any) => ({
          ...r,
          read_percentage:
            r.recipient_deliveries > 0
              ? Number(((r.read_count / r.recipient_deliveries) * 100).toFixed(2))
              : 0,
        })),
        total: res.rows.length,
      };
    });
  }

  async getDepartmentNoticeListReport(filters: {
    department_id?: string;
    category_id?: string;
    status?: string;
    search?: string;
  }) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      const clauses: string[] = ['d.is_active = true'];

      if (filters.department_id && filters.department_id !== 'all') {
        const p = add(Number(filters.department_id));
        clauses.push(`d.id = ${p}`);
      }
      if (filters.category_id && filters.category_id !== 'all') {
        const p = add(Number(filters.category_id));
        clauses.push(`n.category_id = ${p}`);
      }
      if (filters.status && filters.status !== 'all') {
        const p = add(filters.status.trim());
        clauses.push(`n.status = ${p}`);
      }
      if (filters.search && filters.search.trim()) {
        const p = add(`%${filters.search.trim()}%`);
        clauses.push(`(n.title ILIKE ${p} OR d.name ILIKE ${p})`);
      }

      const res = await query(
        `SELECT
           d.id AS department_id,
           d.code AS department_code,
           d.name AS department_name,
           n.id AS notice_id,
           n.title,
           COALESCE(lv.label, n.category, 'General') AS category_label,
           n.status,
           n.published_at,
           TRIM(COALESCE(pp.first_name, '') || ' ' || COALESCE(pp.last_name, '')) AS posted_by_name,
           (SELECT COUNT(*)::int FROM notice_recipient nr WHERE nr.notice_id = n.id) AS recipient_count,
           (SELECT COUNT(*)::int FROM notice_recipient nr WHERE nr.notice_id = n.id AND nr.read_at IS NOT NULL) AS read_count
         FROM department d
         JOIN notice n ON (
           (n.audience->>'all')::boolean IS TRUE
           OR (n.audience->>'select_all_departments')::boolean IS TRUE
           OR EXISTS (
             SELECT 1 FROM jsonb_array_elements_text(COALESCE(n.audience->'department_ids', '[]'::jsonb)) elem
             WHERE elem::bigint = d.id
           )
         )
         LEFT JOIN lookup_value lv ON lv.id = n.category_id
         LEFT JOIN app_user pu ON pu.id = n.posted_by
         LEFT JOIN person pp ON pp.id = pu.person_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY d.name ASC, n.id DESC`,
        params
      );

      return {
        rows: res.rows.map((r: any) => ({
          ...r,
          published_at_ist: this.coreService.formatIstDate(r.published_at),
          read_percentage:
            r.recipient_count > 0 ? Number(((r.read_count / r.recipient_count) * 100).toFixed(2)) : 0,
        })),
        total: res.rows.length,
      };
    });
  }

  // =========================================================================
  // 4. EDITABLE PRINT & EMAIL TEMPLATES, WORKER PDF & RESEND DIGEST
  // =========================================================================

  async getOrEnsureTemplate(kind: 'other' | 'email' = 'other') {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active
         FROM document_template
         WHERE module_code = 'notice_board' AND kind = $1
         ORDER BY is_default DESC, id ASC LIMIT 1`,
        [kind]
      );
      if (res.rows.length > 0) return res.rows[0];

      if (kind === 'email') {
        const ins = await query(
          `INSERT INTO document_template (
             module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
           )
           VALUES (
             'notice_board', 'email', 'Official Campus Notice Board Email Digest',
             'A4', 'portrait',
             '<div><h2>{{institute_name}} — Notice Board Digest</h2><p>Date: {{generated_at}}</p>{{content_html}}</div>',
             '{}'::jsonb,
             true,
             ARRAY['institute_name', 'generated_at', 'notice_title', 'notice_category', 'notice_body', 'content_html']
           )
           RETURNING *`
        );
        return ins.rows[0];
      }

      const ins = await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
         )
         VALUES (
           'notice_board', 'other', 'Official Notice Board Bulletin & Reports Register',
           'A4', 'portrait',
           '<div class="notice-print"><h2>{{report_title}}</h2><p>Printed on {{generated_at}}</p>{{content_html}}</div>',
           jsonb_build_object(
             'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Official Notice Board</p></header>',
             'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Generated by Campus ERP Notice Board</footer>'
           ),
           true,
           ARRAY['institute_name', 'institute_code', 'report_title', 'generated_at', 'content_html']
         )
         RETURNING *`
      );
      return ins.rows[0];
    });
  }

  async listTemplates() {
    await this.getOrEnsureTemplate('other');
    await this.getOrEnsureTemplate('email');
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active
         FROM document_template
         WHERE module_code = 'notice_board'
         ORDER BY id ASC`
      );
      return { data: res.rows };
    });
  }

  async updateTemplate(idRaw: string, dto: UpdateNoticeTemplateDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(
        `SELECT * FROM document_template WHERE id = $1 AND module_code = 'notice_board'`,
        [Number(idRaw)]
      );
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: 'Notice Board template not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const curLayout = cur.layout || {};
      const nextLayout = {
        ...curLayout,
        header_html: dto.header_html !== undefined ? dto.header_html : curLayout.header_html || '',
        footer_html: dto.footer_html !== undefined ? dto.footer_html : curLayout.footer_html || '',
      };

      const upd = await query(
        `UPDATE document_template
         SET name = COALESCE($1, name),
             orientation = COALESCE($2, orientation),
             body_html = COALESCE($3, body_html),
             layout = $4::jsonb
         WHERE id = $5 AND module_code = 'notice_board'
         RETURNING *`,
        [
          dto.name?.trim() || null,
          dto.orientation || null,
          dto.body_html || null,
          JSON.stringify(nextLayout),
          Number(idRaw),
        ]
      );
      return upd.rows[0];
    });
  }

  async renderPdfPrintJob(dto: PrintNoticesPdfDto, user: any) {
    const template = dto.template_id
      ? await this.tenantDb.execute(async ({ query }) => {
          const r = await query(`SELECT * FROM document_template WHERE id = $1 AND module_code = 'notice_board'`, [
            Number(dto.template_id),
          ]);
          return r.rows[0];
        })
      : await this.getOrEnsureTemplate('other');

    if (!template) {
      throw new HttpException(
        { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: 'Print template not found' },
        HttpStatus.NOT_FOUND
      );
    }

    const instInfo = await this.tenantDb.execute(async ({ query }) => {
      const r = await query(
        `SELECT i.name, i.code, ip.institute_code
         FROM institution i LEFT JOIN institution_profile ip ON ip.institution_id = i.id LIMIT 1`
      );
      return r.rows[0] || { name: 'Campus ERP Institution', code: 'INST' };
    });

    const reportCode = dto.report_code || 'notices_list';
    let reportTitle = 'Notices List Register';
    let contentHtml = '';

    if (reportCode === 'single_notice' && dto.notice_id) {
      const n = await this.coreService.getNotice(dto.notice_id, user, false);
      reportTitle = `Official Notice — ${n.title}`;
      contentHtml = `<article style="border:1px solid #D5DBD7;padding:16px;border-radius:6px;">
        <p><strong>Category:</strong> ${n.category_label} | <strong>Published:</strong> ${n.published_at_ist || 'Pending'} | <strong>Posted By:</strong> ${n.posted_by_name || 'Office'}</p>
        <h3>${n.title}</h3>
        <div style="margin-top:10px;white-space:pre-wrap;">${n.body || ''}</div>
      </article>`;
    } else if (reportCode === 'department_count') {
      reportTitle = 'Department-wise Notice Count Report';
      const rep = await this.getDepartmentNoticeCountReport(dto.filters?.search);
      contentHtml = `<table border="1" cellspacing="0" cellpadding="6" width="100%">
        <thead><tr><th>Department</th><th>Total Notices</th><th>Published</th><th>Pending</th><th>Recipients</th><th>Reads</th><th>Read %</th></tr></thead>
        <tbody>${rep.rows
          .map(
            (r: any) =>
              `<tr><td>${r.department_name} (${r.department_code})</td><td>${r.total_notices}</td><td>${r.published_count}</td><td>${r.pending_count}</td><td>${r.recipient_deliveries}</td><td>${r.read_count}</td><td>${r.read_percentage}%</td></tr>`
          )
          .join('')}</tbody>
      </table>`;
    } else if (reportCode === 'department_list') {
      reportTitle = 'Department-wise Notice List Report';
      const rep = await this.getDepartmentNoticeListReport(dto.filters || {});
      contentHtml = `<table border="1" cellspacing="0" cellpadding="6" width="100%">
        <thead><tr><th>Department</th><th>Notice Title</th><th>Category</th><th>Status</th><th>Published (IST)</th><th>Read Rate</th></tr></thead>
        <tbody>${rep.rows
          .map(
            (r: any) =>
              `<tr><td>${r.department_name}</td><td>${r.title}</td><td>${r.category_label}</td><td>${r.status}</td><td>${r.published_at_ist || '—'}</td><td>${r.read_count}/${r.recipient_count} (${r.read_percentage}%)</td></tr>`
          )
          .join('')}</tbody>
      </table>`;
    } else {
      const listing = await this.coreService.listNotices({ ...(dto.filters || {}), page: 1, limit: 150 }, user);
      contentHtml = `<table border="1" cellspacing="0" cellpadding="6" width="100%">
        <thead><tr><th>Date (IST)</th><th>Category</th><th>Title</th><th>Status</th><th>Posted By</th><th>Reads</th></tr></thead>
        <tbody>${listing.data
          .map(
            (n: any) =>
              `<tr><td>${n.published_at_ist || '—'}</td><td>${n.category_label}</td><td>${n.title}</td><td>${n.status}</td><td>${n.posted_by_name || ''}</td><td>${n.read_count}/${n.recipient_count}</td></tr>`
          )
          .join('')}</tbody>
      </table>`;
    }

    const generatedAt = this.coreService.formatIstDate(new Date()) || '';
    const replaceVars = (html: string) =>
      (html || '')
        .replace(/\{\{institute_name\}\}/g, instInfo.name || '')
        .replace(/\{\{institute_code\}\}/g, instInfo.institute_code || instInfo.code || '')
        .replace(/\{\{report_title\}\}/g, reportTitle)
        .replace(/\{\{generated_at\}\}/g, generatedAt)
        .replace(/\{\{content_html\}\}/g, contentHtml);

    const renderedHtml = [
      replaceVars(template.layout?.header_html || ''),
      replaceVars(template.body_html || '<div><h2>{{report_title}}</h2>{{content_html}}</div>'),
      replaceVars(template.layout?.footer_html || ''),
    ].join('\n');

    const pdfBuffer = this.coreService.buildValidPdfBuffer(renderedHtml, template.orientation || 'portrait');
    const { jobId, fileId } = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordExportJobInTx(
        query,
        `notice_board_${reportCode}`,
        'pdf',
        { ...(dto.filters || {}), notice_id: dto.notice_id || null, templateId: template.id },
        pdfBuffer,
        user?.userId
      )
    );

    return {
      jobId,
      fileId,
      status: 'done',
      format: 'pdf',
      reportCode,
      templateId: String(template.id),
      templateName: template.name,
      renderedHtml,
      pdfBase64: pdfBuffer.toString('base64'),
      byteLength: pdfBuffer.byteLength,
    };
  }

  async sendEmailDigest(dto: SendNoticeDigestDto) {
    const emailTmpl = await this.getOrEnsureTemplate('email');
    return this.tenantDb.execute(async ({ query }) => {
      const instRes = await query(`SELECT name FROM institution LIMIT 1`);
      const collegeName = instRes.rows[0]?.name || 'Campus ERP Institution';

      const noticesRes =
        Array.isArray(dto.notice_ids) && dto.notice_ids.length > 0
          ? await query(
              `SELECT id, category, title, body, published_at
               FROM notice
               WHERE status = 'published' AND id = ANY($1::bigint[])
               ORDER BY id DESC`,
              [dto.notice_ids.map(Number)]
            )
          : await query(
              `SELECT id, category, title, body, published_at
               FROM notice
               WHERE status = 'published'
               ORDER BY id DESC LIMIT 10`
            );

      if (noticesRes.rows.length === 0) {
        return { sentCount: 0, noticeCount: 0 };
      }

      const noticeIds = noticesRes.rows.map((n: any) => Number(n.id));
      const recipientsRes = await query(
        `SELECT DISTINCT u.id AS user_id, p.id AS person_id, p.email,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
         FROM notice_recipient nr
         JOIN app_user u ON u.id = nr.user_id
         JOIN person p ON p.id = u.person_id
         WHERE nr.notice_id = ANY($1::bigint[]) AND p.email IS NOT NULL`,
        [noticeIds]
      );

      const digestItemsHtml = noticesRes.rows
        .map(
          (n: any) =>
            `<li><strong>[${n.category || 'Notice'}] ${n.title}</strong> — ${(n.body || '').slice(0, 180)}</li>`
        )
        .join('\n');

      const generatedAt = this.coreService.formatIstDate(new Date()) || '';
      let sentCount = 0;
      for (const rec of recipientsRes.rows) {
        const html = (emailTmpl.body_html || '{{content_html}}')
          .replace(/\{\{institute_name\}\}/g, collegeName)
          .replace(/\{\{generated_at\}\}/g, generatedAt)
          .replace(/\{\{content_html\}\}/g, `<ul>${digestItemsHtml}</ul>`);

        await query(
          `INSERT INTO message (channel, to_person_id, to_address, body, status, provider_ref, sent_at)
           VALUES ('email', $1, $2, $3, 'sent', $4, now())`,
          [
            rec.person_id,
            rec.email,
            `Subject: ${collegeName} — Notice Board Digest (${noticesRes.rows.length} Notices)\n\n${html}`,
            `resend_digest_${crypto.randomBytes(6).toString('hex')}`,
          ]
        );
        sentCount++;
      }

      return {
        sentCount,
        noticeCount: noticesRes.rows.length,
        templateId: String(emailTmpl.id),
      };
    });
  }

  // =========================================================================
  // 5. STUDENT WEB / STUDENT APP / PARENT APP / FACULTY APP PERSONALISED FEED
  // =========================================================================

  async getMyNoticesFeed(
    filters: {
      search?: string;
      category_id?: string;
      read_status?: string;
      page?: number;
      limit?: number;
    },
    user: any
  ) {
    if (!user?.userId) {
      throw new HttpException(
        { title: 'Unauthorized', code: 'UNAUTHORIZED', message: 'Signed-in user required' },
        HttpStatus.UNAUTHORIZED
      );
    }

    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 100) : 25;
    const offset = (page - 1) * limit;
    const callerUserId = Number(user.userId);

    return this.tenantDb.execute(async ({ query }) => {
      // Check if caller is also a guardian of one or more ward students (for Parent App!)
      const wardUsersRes = await query(
        `SELECT DISTINCT su.id AS ward_user_id
         FROM app_user cu
         JOIN guardian g ON g.person_id = cu.person_id
         JOIN student s ON s.id = g.student_id
         JOIN app_user su ON su.person_id = s.person_id
         WHERE cu.id = $1`,
        [callerUserId]
      );
      const effectiveTargetUserIds = [
        callerUserId,
        ...wardUsersRes.rows.map((r: any) => Number(r.ward_user_id)),
      ];

      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };

      const targetIdsParam = add(effectiveTargetUserIds);
      const clauses: string[] = [
        `n.status = 'published'`,
        `(n.expires_at IS NULL OR n.expires_at >= now())`,
        `(
          (n.audience->>'all')::boolean IS TRUE
          OR EXISTS (
            SELECT 1 FROM notice_recipient nr_vis
            WHERE nr_vis.notice_id = n.id AND nr_vis.user_id = ANY(${targetIdsParam}::bigint[])
          )
        )`,
      ];

      if (filters.search && filters.search.trim()) {
        const p = add(`%${filters.search.trim()}%`);
        clauses.push(`(n.title ILIKE ${p} OR COALESCE(n.body, '') ILIKE ${p} OR COALESCE(n.category, '') ILIKE ${p})`);
      }
      if (filters.category_id && filters.category_id !== 'all') {
        const p = add(Number(filters.category_id));
        clauses.push(`n.category_id = ${p}`);
      }
      if (filters.read_status === 'read') {
        const callerP = add(callerUserId);
        clauses.push(
          `EXISTS (SELECT 1 FROM notice_recipient nr_r WHERE nr_r.notice_id = n.id AND nr_r.user_id = ${callerP} AND nr_r.read_at IS NOT NULL)`
        );
      } else if (filters.read_status === 'unread') {
        const callerP = add(callerUserId);
        clauses.push(
          `NOT EXISTS (SELECT 1 FROM notice_recipient nr_r WHERE nr_r.notice_id = n.id AND nr_r.user_id = ${callerP} AND nr_r.read_at IS NOT NULL)`
        );
      }

      const whereSql = clauses.join(' AND ');
      const countRes = await query(`SELECT COUNT(*)::int AS total FROM notice n WHERE ${whereSql}`, params);
      const total = countRes.rows[0]?.total || 0;

      // Also compute overall unread count for this user across all their published live notices
      const summaryRes = await query(
        `SELECT
           COUNT(*)::int AS total_for_me,
           COUNT(*) FILTER (WHERE EXISTS (
             SELECT 1 FROM notice_recipient nr_r
             WHERE nr_r.notice_id = n.id AND nr_r.user_id = $2 AND nr_r.read_at IS NOT NULL
           ))::int AS read_for_me
         FROM notice n
         WHERE n.status = 'published'
           AND (n.expires_at IS NULL OR n.expires_at >= now())
           AND (
             (n.audience->>'all')::boolean IS TRUE
             OR EXISTS (
               SELECT 1 FROM notice_recipient nr_vis
               WHERE nr_vis.notice_id = n.id AND nr_vis.user_id = ANY($1::bigint[])
             )
           )`,
        [effectiveTargetUserIds, callerUserId]
      );

      const categoriesRes = await query(
        `SELECT id, label, meta FROM lookup_value WHERE list_code = 'notice_category' AND is_active = true ORDER BY sort_order ASC, label ASC`
      );

      const callerIdx = params.length + 1;
      const limitIdx = params.length + 2;
      const offsetIdx = params.length + 3;
      const rowsRes = await query(
        `SELECT
           n.id, n.category, n.category_id, n.title, n.body, n.file_ids, n.audience,
           n.published_at, n.expires_at, n.status,
           COALESCE(lv.label, n.category, 'General') AS category_label,
           COALESCE(lv.meta->>'color', '#1E3A5F') AS category_color,
           TRIM(COALESCE(pp.first_name, '') || ' ' || COALESCE(pp.last_name, '')) AS posted_by_name,
           my_rec.read_at AS my_read_at,
           my_rec.scope AS my_scope
         FROM notice n
         LEFT JOIN lookup_value lv ON lv.id = n.category_id
         LEFT JOIN app_user pu ON pu.id = n.posted_by
         LEFT JOIN person pp ON pp.id = pu.person_id
         LEFT JOIN LATERAL (
           SELECT nr_m.read_at, nr_m.scope
           FROM notice_recipient nr_m
           WHERE nr_m.notice_id = n.id AND nr_m.user_id = $${callerIdx}
           LIMIT 1
         ) my_rec ON true
         WHERE ${whereSql}
         ORDER BY COALESCE(n.published_at, now()) DESC, n.id DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, callerUserId, limit, offset]
      );

      const totalForMe = summaryRes.rows[0]?.total_for_me || 0;
      const readForMe = summaryRes.rows[0]?.read_for_me || 0;

      return {
        overview: {
          total_notices: totalForMe,
          read_notices: readForMe,
          unread_notices: Math.max(totalForMe - readForMe, 0),
          is_parent_ward_feed: wardUsersRes.rows.length > 0,
        },
        categories: categoriesRes.rows,
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          published_at_ist: this.coreService.formatIstDate(r.published_at),
          expires_at_ist: this.coreService.formatIstDate(r.expires_at),
          is_read: Boolean(r.my_read_at),
          read_at_ist: this.coreService.formatIstDate(r.my_read_at),
        })),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }
}
