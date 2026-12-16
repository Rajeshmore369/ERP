import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { HelpDeskCoreService } from './help-desk-core.service.js';
import {
  CreateModuleTrainingSessionDto,
  UpdateModuleTrainingSessionDto,
  ImportModuleTrainingsDto,
  CreateReferralDto,
  UpdateReferralDto,
  ImportReferralsDto,
  UpdateLibraryScanOutSettingDto,
  UpdateModuleOnboardingDto,
  UpdateHelpDeskTemplateDto,
  PrintHelpDeskPdfDto,
} from './dto/help-desk.dto.js';

@Injectable()
export class HelpDeskOperationsService {
  constructor(
    private tenantDb: TenantDbService,
    private coreService: HelpDeskCoreService
  ) {}

  // =========================================================================
  // 1. MODULE TRAINING & PRODUCT DEMOS (module_training_session)
  // =========================================================================

  async listTrainings(filters: {
    search?: string;
    module_code?: string;
    mode?: string;
    status?: string;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    limit?: number;
  }) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 250) : 25;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      scheduled_at: 'mts.scheduled_at',
      module_code: 'mts.module_code',
      status: 'mts.status',
      mode: 'mts.mode',
      id: 'mts.id',
    };
    const sortCol = allowedSort[filters.sortBy || 'scheduled_at'] || 'mts.scheduled_at';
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
          `(mts.module_code ILIKE ${p} OR COALESCE(mc.name, '') ILIKE ${p} OR COALESCE(mts.meeting_link, '') ILIKE ${p})`
        );
      }
      if (filters.module_code && filters.module_code !== 'all') {
        const p = add(filters.module_code.trim().toLowerCase());
        clauses.push(`LOWER(mts.module_code) = ${p}`);
      }
      if (filters.mode && filters.mode !== 'all') {
        const p = add(filters.mode.trim().toLowerCase());
        clauses.push(`LOWER(mts.mode) = ${p}`);
      }
      if (filters.status && filters.status !== 'all') {
        const p = add(filters.status.trim());
        clauses.push(`mts.status = ${p}`);
      }

      const whereSql = clauses.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM module_training_session mts
         LEFT JOIN module_catalog mc ON mc.code = mts.module_code
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;
      const rowsRes = await query(
        `SELECT
           mts.id, mts.module_code, mts.scheduled_at, mts.mode, mts.meeting_link,
           mts.attendee_user_ids, mts.status, mts.requested_by,
           COALESCE(mc.name, mts.module_code) AS module_name,
           TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS requested_by_name,
           COALESCE(cardinality(mts.attendee_user_ids), 0) AS attendee_count
         FROM module_training_session mts
         LEFT JOIN module_catalog mc ON mc.code = mts.module_code
         LEFT JOIN app_user u ON u.id = mts.requested_by
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, mts.id DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          scheduled_at_ist: this.coreService.formatIstDate(r.scheduled_at),
          scheduled_datetime_ist: this.coreService.formatIstDateTime(r.scheduled_at),
        })),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async getTraining(idRaw: string): Promise<Record<string, any>> {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        {
          title: 'Training Session Not Found',
          code: 'TRAINING_SESSION_NOT_FOUND',
          message: `Training session '${idRaw}' not found`,
        },
        HttpStatus.NOT_FOUND
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT
           mts.id, mts.module_code, mts.scheduled_at, mts.mode, mts.meeting_link,
           mts.attendee_user_ids, mts.status, mts.requested_by,
           COALESCE(mc.name, mts.module_code) AS module_name,
           TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS requested_by_name
         FROM module_training_session mts
         LEFT JOIN module_catalog mc ON mc.code = mts.module_code
         LEFT JOIN app_user u ON u.id = mts.requested_by
         LEFT JOIN person p ON p.id = u.person_id
         WHERE mts.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Training Session Not Found',
            code: 'TRAINING_SESSION_NOT_FOUND',
            message: `Training session '${idRaw}' not found`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      const r = res.rows[0];

      let attendees: Array<Record<string, any>> = [];
      if (Array.isArray(r.attendee_user_ids) && r.attendee_user_ids.length > 0) {
        const attRes = await query(
          `SELECT u.id, u.username,
                  TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
           FROM app_user u
           JOIN person p ON p.id = u.person_id
           WHERE u.id = ANY($1::bigint[])`,
          [r.attendee_user_ids.map(Number)]
        );
        attendees = attRes.rows;
      }

      return {
        ...r,
        attendee_count: Array.isArray(r.attendee_user_ids) ? r.attendee_user_ids.length : 0,
        attendees,
        scheduled_at_ist: this.coreService.formatIstDate(r.scheduled_at),
        scheduled_datetime_ist: this.coreService.formatIstDateTime(r.scheduled_at),
      };
    });
  }

  async scheduleTraining(dto: CreateModuleTrainingSessionDto, user: any): Promise<Record<string, any>> {
    const modCode = (dto.module_code || '').trim().toLowerCase();
    if (!modCode) {
      throw new HttpException(
        { title: 'Module Required', code: 'TRAINING_MODULE_REQUIRED', message: 'module_code is required' },
        HttpStatus.BAD_REQUEST
      );
    }
    if (!dto.scheduled_at || Number.isNaN(new Date(dto.scheduled_at).getTime())) {
      throw new HttpException(
        {
          title: 'Invalid Schedule Date',
          code: 'INVALID_SCHEDULED_AT',
          message: 'Valid ISO scheduled_at timestamp is required',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const attendeeIds = Array.isArray(dto.attendee_user_ids)
      ? dto.attendee_user_ids.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0)
      : user?.userId
      ? [Number(user.userId)]
      : [];

    const createdId = await this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO module_training_session (
           module_code, scheduled_at, mode, meeting_link, attendee_user_ids, status, requested_by
         )
         VALUES ($1, $2::timestamptz, $3, $4, $5::bigint[], 'scheduled', $6)
         RETURNING id`,
        [
          modCode,
          dto.scheduled_at,
          (dto.mode || 'online').trim().toLowerCase(),
          dto.meeting_link?.trim() || null,
          attendeeIds.length > 0 ? attendeeIds : null,
          user?.userId ? Number(user.userId) : null,
        ]
      );
      return String(ins.rows[0].id);
    });

    return this.getTraining(createdId);
  }

  async updateTraining(idRaw: string, dto: UpdateModuleTrainingSessionDto): Promise<Record<string, any>> {
    const existing = await this.getTraining(idRaw);
    if (dto.status && !['scheduled', 'done', 'cancelled'].includes(dto.status)) {
      throw new HttpException(
        { title: 'Invalid Training Status', code: 'INVALID_TRAINING_STATUS', message: 'Invalid training status' },
        HttpStatus.BAD_REQUEST
      );
    }
    if (dto.scheduled_at && Number.isNaN(new Date(dto.scheduled_at).getTime())) {
      throw new HttpException(
        { title: 'Invalid Schedule Date', code: 'INVALID_SCHEDULED_AT', message: 'Valid scheduled_at is required' },
        HttpStatus.BAD_REQUEST
      );
    }

    const hasAttendees = Array.isArray(dto.attendee_user_ids);
    const attendeeIds = hasAttendees
      ? dto.attendee_user_ids!.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0)
      : null;

    await this.tenantDb.execute(async ({ query }) => {
      await query(
        `UPDATE module_training_session
         SET module_code = COALESCE($1, module_code),
             scheduled_at = COALESCE($2::timestamptz, scheduled_at),
             mode = COALESCE($3, mode),
             meeting_link = CASE WHEN $4::boolean THEN $5 ELSE meeting_link END,
             attendee_user_ids = CASE WHEN $6::boolean THEN $7::bigint[] ELSE attendee_user_ids END,
             status = COALESCE($8, status)
         WHERE id = $9`,
        [
          dto.module_code ? dto.module_code.trim().toLowerCase() : null,
          dto.scheduled_at || null,
          dto.mode ? dto.mode.trim().toLowerCase() : null,
          dto.meeting_link !== undefined,
          dto.meeting_link?.trim() || null,
          hasAttendees,
          attendeeIds,
          dto.status || null,
          Number(existing.id),
        ]
      );
    });

    return this.getTraining(idRaw);
  }

  async cancelTraining(idRaw: string): Promise<Record<string, any>> {
    const existing = await this.getTraining(idRaw);
    await this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE module_training_session SET status = 'cancelled' WHERE id = $1`, [Number(existing.id)]);
    });
    return this.getTraining(idRaw);
  }

  async deleteTraining(idRaw: string) {
    const existing = await this.getTraining(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM module_training_session WHERE id = $1`, [Number(existing.id)]);
      return { deleted: true, id: idRaw };
    });
  }

  getTrainingImportTemplate(): string {
    return [
      'module_code,scheduled_at,mode,meeting_link',
      'student_details,2027-01-15T10:00:00.000Z,online,https://meet.campus-erp.in/student-details-training',
    ].join('\n');
  }

  async importTrainings(dto: ImportModuleTrainingsDto, user: any) {
    const rawRows: Array<Record<string, any>> =
      dto.rows && dto.rows.length > 0
        ? dto.rows
        : dto.csvContent
        ? this.coreService.parseCsvToObjects(dto.csvContent)
        : [];

    if (rawRows.length === 0) {
      throw new HttpException(
        { title: 'Empty Import', code: 'EMPTY_IMPORT_PAYLOAD', message: 'Provide non-empty csvContent or rows' },
        HttpStatus.BAD_REQUEST
      );
    }

    const errors: Array<{ row: number; field: string; value: string; message: string }> = [];
    let okRows = 0;

    for (let idx = 0; idx < rawRows.length; idx++) {
      const rowNum = idx + 2;
      const r = rawRows[idx];
      const modCode = String(r.module_code || '').trim();
      const sched = String(r.scheduled_at || '').trim();

      if (!modCode) {
        errors.push({ row: rowNum, field: 'module_code', value: '', message: 'module_code is required' });
        continue;
      }
      if (!sched || Number.isNaN(new Date(sched).getTime())) {
        errors.push({
          row: rowNum,
          field: 'scheduled_at',
          value: sched,
          message: 'valid ISO scheduled_at timestamp is required',
        });
        continue;
      }

      await this.scheduleTraining(
        {
          module_code: modCode,
          scheduled_at: sched,
          mode: r.mode ? String(r.mode).trim() : 'online',
          meeting_link: r.meeting_link ? String(r.meeting_link).trim() : undefined,
        },
        user
      );
      okRows++;
    }

    const jobId = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordImportJobInTx(
        query,
        'module_training_session',
        rawRows.length,
        okRows,
        errors,
        user?.userId
      )
    );

    return {
      jobId,
      totalRows: rawRows.length,
      okRows,
      errorRows: errors.length,
      errors,
      errorDownloadPath: `/api/v1/help-desk/imports/${jobId}/errors`,
    };
  }

  async exportTrainings(filters: Record<string, any>, user: any) {
    const listing = await this.listTrainings({ ...filters, page: 1, limit: 250 });
    const lines = ['id,module_code,module_name,scheduled_datetime_ist,mode,status,meeting_link,attendee_count'];
    for (const t of listing.data) {
      lines.push(
        [
          t.id,
          t.module_code,
          t.module_name || '',
          t.scheduled_datetime_ist || '',
          t.mode,
          t.status,
          t.meeting_link || '',
          t.attendee_count || 0,
        ]
          .map((v) => this.coreService.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordExportJobInTx(
        query,
        'module_trainings_export',
        'csv',
        filters,
        Buffer.from(csv, 'utf8'),
        user?.userId
      )
    );
    return { jobId, rowCount: listing.data.length, csv };
  }

  // =========================================================================
  // 2. EARN REWARDS & INSTITUTE REFERRALS (referral)
  // =========================================================================

  async listReferrals(filters: {
    search?: string;
    status?: string;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    limit?: number;
  }) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 250) : 25;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      created_at: 'r.created_at',
      referred_name: 'r.referred_name',
      reward_points: 'r.reward_points',
      status: 'r.status',
      id: 'r.id',
    };
    const sortCol = allowedSort[filters.sortBy || 'id'] || 'r.id';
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
          `(r.referred_name ILIKE ${p} OR COALESCE(r.contact_name, '') ILIKE ${p} OR COALESCE(r.contact_email::text, '') ILIKE ${p})`
        );
      }
      if (filters.status && filters.status !== 'all') {
        const p = add(filters.status.trim());
        clauses.push(`r.status = ${p}`);
      }

      const whereSql = clauses.join(' AND ');
      const countRes = await query(`SELECT COUNT(*)::int AS total FROM referral r WHERE ${whereSql}`, params);
      const summaryRes = await query(
        `SELECT
           COUNT(*)::int AS total_referrals,
           COUNT(*) FILTER (WHERE status = 'converted')::int AS converted_count,
           COUNT(*) FILTER (WHERE status = 'contacted')::int AS contacted_count,
           COALESCE(SUM(reward_points), 0)::int AS total_reward_points
         FROM referral`
      );
      const total = countRes.rows[0]?.total || 0;

      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;
      const rowsRes = await query(
        `SELECT r.id, r.referrer_user_id, r.referred_name, r.contact_name, r.contact_phone,
                r.contact_email, r.status, r.reward_points, r.created_at,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS referrer_name
         FROM referral r
         LEFT JOIN app_user u ON u.id = r.referrer_user_id
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, r.id DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, limit, offset]
      );

      return {
        summary: summaryRes.rows[0],
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          created_at_ist: this.coreService.formatIstDate(r.created_at),
        })),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async getReferral(idRaw: string): Promise<Record<string, any>> {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        { title: 'Referral Not Found', code: 'REFERRAL_NOT_FOUND', message: `Referral '${idRaw}' not found` },
        HttpStatus.NOT_FOUND
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT r.id, r.referrer_user_id, r.referred_name, r.contact_name, r.contact_phone,
                r.contact_email, r.status, r.reward_points, r.created_at,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS referrer_name
         FROM referral r
         LEFT JOIN app_user u ON u.id = r.referrer_user_id
         LEFT JOIN person p ON p.id = u.person_id
         WHERE r.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Referral Not Found', code: 'REFERRAL_NOT_FOUND', message: `Referral '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const r = res.rows[0];
      return {
        ...r,
        created_at_ist: this.coreService.formatIstDate(r.created_at),
      };
    });
  }

  async createReferral(dto: CreateReferralDto, user: any): Promise<Record<string, any>> {
    if (!dto.referred_name || !dto.referred_name.trim()) {
      throw new HttpException(
        {
          title: 'Institute Name Required',
          code: 'REFERRAL_NAME_REQUIRED',
          message: 'Referred institute name is required',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const createdId = await this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO referral (
           referrer_user_id, referred_name, contact_name, contact_phone, contact_email, status, reward_points
         )
         VALUES ($1, $2, $3, $4, $5, 'submitted', $6)
         RETURNING id`,
        [
          Number(user.userId),
          dto.referred_name.trim(),
          dto.contact_name?.trim() || null,
          dto.contact_phone?.trim() || null,
          dto.contact_email?.trim() || null,
          dto.reward_points ?? 50,
        ]
      );
      return String(ins.rows[0].id);
    });

    return this.getReferral(createdId);
  }

  async updateReferral(idRaw: string, dto: UpdateReferralDto): Promise<Record<string, any>> {
    const existing = await this.getReferral(idRaw);
    if (dto.status && !['submitted', 'contacted', 'converted', 'rejected'].includes(dto.status)) {
      throw new HttpException(
        { title: 'Invalid Referral Status', code: 'INVALID_REFERRAL_STATUS', message: 'Invalid referral status' },
        HttpStatus.BAD_REQUEST
      );
    }

    const nextRewardPoints =
      dto.reward_points !== undefined
        ? Number(dto.reward_points)
        : dto.status === 'converted' && existing.reward_points < 500
        ? 500
        : null;

    await this.tenantDb.execute(async ({ query }) => {
      await query(
        `UPDATE referral
         SET referred_name = COALESCE($1, referred_name),
             contact_name = CASE WHEN $2::boolean THEN $3 ELSE contact_name END,
             contact_phone = CASE WHEN $4::boolean THEN $5 ELSE contact_phone END,
             contact_email = CASE WHEN $6::boolean THEN $7 ELSE contact_email END,
             status = COALESCE($8, status),
             reward_points = COALESCE($9, reward_points)
         WHERE id = $10`,
        [
          dto.referred_name?.trim() || null,
          dto.contact_name !== undefined,
          dto.contact_name?.trim() || null,
          dto.contact_phone !== undefined,
          dto.contact_phone?.trim() || null,
          dto.contact_email !== undefined,
          dto.contact_email?.trim() || null,
          dto.status || null,
          nextRewardPoints,
          Number(existing.id),
        ]
      );
    });

    return this.getReferral(idRaw);
  }

  async deleteReferral(idRaw: string) {
    const existing = await this.getReferral(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM referral WHERE id = $1`, [Number(existing.id)]);
      return { deleted: true, id: idRaw };
    });
  }

  getReferralImportTemplate(): string {
    return [
      'referred_name,contact_name,contact_phone,contact_email',
      'Deccan Institute of Engineering & Management,Dr. Vivek Menon,+91-9886011223,director@deccan-iem.edu.in',
    ].join('\n');
  }

  async importReferrals(dto: ImportReferralsDto, user: any) {
    const rawRows: Array<Record<string, any>> =
      dto.rows && dto.rows.length > 0
        ? dto.rows
        : dto.csvContent
        ? this.coreService.parseCsvToObjects(dto.csvContent)
        : [];

    if (rawRows.length === 0) {
      throw new HttpException(
        { title: 'Empty Import', code: 'EMPTY_IMPORT_PAYLOAD', message: 'Provide non-empty csvContent or rows' },
        HttpStatus.BAD_REQUEST
      );
    }

    const errors: Array<{ row: number; field: string; value: string; message: string }> = [];
    let okRows = 0;

    for (let idx = 0; idx < rawRows.length; idx++) {
      const rowNum = idx + 2;
      const r = rawRows[idx];
      const referredName = String(r.referred_name || '').trim();
      const email = String(r.contact_email || '').trim();

      if (!referredName) {
        errors.push({ row: rowNum, field: 'referred_name', value: '', message: 'referred_name is required' });
        continue;
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push({ row: rowNum, field: 'contact_email', value: email, message: 'invalid email format' });
        continue;
      }

      await this.createReferral(
        {
          referred_name: referredName,
          contact_name: r.contact_name ? String(r.contact_name).trim() : undefined,
          contact_phone: r.contact_phone ? String(r.contact_phone).trim() : undefined,
          contact_email: email || undefined,
        },
        user
      );
      okRows++;
    }

    const jobId = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordImportJobInTx(query, 'referral', rawRows.length, okRows, errors, user?.userId)
    );

    return {
      jobId,
      totalRows: rawRows.length,
      okRows,
      errorRows: errors.length,
      errors,
      errorDownloadPath: `/api/v1/help-desk/imports/${jobId}/errors`,
    };
  }

  async exportReferrals(filters: Record<string, any>, user: any) {
    const listing = await this.listReferrals({ ...filters, page: 1, limit: 250 });
    const lines = ['id,referred_name,contact_name,contact_phone,contact_email,status,reward_points,created_at_ist'];
    for (const r of listing.data) {
      lines.push(
        [
          r.id,
          r.referred_name,
          r.contact_name || '',
          r.contact_phone || '',
          r.contact_email || '',
          r.status,
          r.reward_points,
          r.created_at_ist || '',
        ]
          .map((v) => this.coreService.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordExportJobInTx(
        query,
        'referrals_export',
        'csv',
        filters,
        Buffer.from(csv, 'utf8'),
        user?.userId
      )
    );
    return { jobId, rowCount: listing.data.length, csv };
  }

  // =========================================================================
  // 3. LIBRARY MODULE – AUTOMATIC SCAN-OUT TIME CONFIGURATION (module_setting)
  // =========================================================================

  async getLibraryScanOutSetting() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT value, updated_at
         FROM module_setting
         WHERE module_code = 'help_desk' AND key = 'library_auto_scan_out'
         LIMIT 1`
      );
      const val = res.rows[0]?.value || {
        enabled: true,
        scan_out_time: '20:00',
        grace_minutes: 15,
        notify_members: true,
        weekend_scan_out_time: '18:00',
      };
      return {
        ...val,
        updated_at_ist: this.coreService.formatIstDateTime(res.rows[0]?.updated_at),
      };
    });
  }

  async updateLibraryScanOutSetting(dto: UpdateLibraryScanOutSettingDto, user: any) {
    if (!dto.scan_out_time || !/^\d{2}:\d{2}$/.test(dto.scan_out_time.trim())) {
      throw new HttpException(
        {
          title: 'Invalid Scan-Out Time',
          code: 'INVALID_SCAN_OUT_TIME',
          message: 'scan_out_time must be in 24-hour HH:mm format (e.g. 20:00)',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const payload = {
      enabled: Boolean(dto.enabled),
      scan_out_time: dto.scan_out_time.trim(),
      grace_minutes: dto.grace_minutes ?? 15,
      notify_members: dto.notify_members !== false,
      weekend_scan_out_time: dto.weekend_scan_out_time?.trim() || '18:00',
    };

    await this.tenantDb.execute(async ({ query }) => {
      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('help_desk', 'library_auto_scan_out', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(payload), user?.userId ? Number(user.userId) : null]
      );
    });

    let ticket: Record<string, any> | null = null;
    if (dto.raise_support_ticket) {
      ticket = await this.coreService.createTicket(
        {
          module: 'library',
          kind: 'enhancement',
          subject: `Library Module Automatic Scan-Out Time Set to ${payload.scan_out_time} IST`,
          body: `Configured automatic Library visitor scan-out at ${payload.scan_out_time} IST (grace: ${payload.grace_minutes} mins, weekend: ${payload.weekend_scan_out_time} IST).`,
        },
        user
      );
    }

    const updated = await this.getLibraryScanOutSetting();
    return {
      setting: updated,
      ticket,
    };
  }

  // =========================================================================
  // 4. ONBOARDING & CERTIFICATION SUB-MODULES
  // =========================================================================

  async getOnboardingMatrix() {
    return this.tenantDb.execute(async ({ query }) => {
      const modulesRes = await query(
        `SELECT
           mc.code AS module_code,
           mc.name AS module_name,
           mc.suite,
           mc.is_core,
           COALESCE(
             (SELECT json_agg(json_build_object(
               'employee_id', hc.employee_id,
               'employee_name', TRIM(p.first_name || ' ' || COALESCE(p.last_name, ''))
             ))
             FROM helpdesk_coordinator hc
             JOIN employee e ON e.id = hc.employee_id
             JOIN person p ON p.id = e.person_id
             WHERE mc.code = ANY(hc.modules) OR '*' = ANY(hc.modules)),
             '[]'::json
           ) AS coordinators,
           (SELECT COUNT(*)::int FROM module_training_session mts WHERE mts.module_code = mc.code AND mts.status = 'scheduled') AS scheduled_trainings,
           (SELECT COUNT(*)::int FROM module_training_session mts WHERE mts.module_code = mc.code AND mts.status = 'done') AS completed_trainings,
           (SELECT COUNT(*)::int FROM support_ticket st WHERE st.module = mc.code AND st.status IN ('open', 'in_progress')) AS open_blocker_tickets
         FROM module_catalog mc
         LEFT JOIN tenant_module tm ON tm.module_code = mc.code
         WHERE mc.is_core = true OR COALESCE(tm.enabled, false) = true
         ORDER BY mc.suite ASC, mc.name ASC`
      );
      const settingRes = await query(
        `SELECT value FROM module_setting
         WHERE module_code = 'help_desk' AND key = 'onboarding_checklist'
         LIMIT 1`
      );

      const checklistMap: Record<string, any> = settingRes.rows[0]?.value || {};

      const rows = modulesRes.rows.map((m: any) => {
        const saved = checklistMap[m.module_code] || {};
        const hasCoordinator = Array.isArray(m.coordinators) && m.coordinators.length > 0;
        const hasCompletedTraining = Number(m.completed_trainings) > 0;
        const hasScheduledTraining = Number(m.scheduled_trainings) > 0;
        const openBlockers = Number(m.open_blocker_tickets) || 0;

        let inferredStage: string = saved.stage || 'not_started';
        if (!saved.stage) {
          if (hasCoordinator && hasCompletedTraining && openBlockers === 0) {
            inferredStage = 'completed';
          } else if (hasCoordinator && (hasCompletedTraining || hasScheduledTraining)) {
            inferredStage = 'ready_for_go_live';
          } else if (hasCoordinator || hasScheduledTraining) {
            inferredStage = 'in_progress';
          }
        }

        let readinessScore = 0;
        if (hasCoordinator) readinessScore += 35;
        if (hasCompletedTraining) readinessScore += 35;
        else if (hasScheduledTraining) readinessScore += 20;
        if (saved.data_migrated || inferredStage === 'completed') readinessScore += 15;
        if (openBlockers === 0) readinessScore += 15;

        return {
          ...m,
          has_coordinator: hasCoordinator,
          stage: inferredStage,
          data_migrated: Boolean(saved.data_migrated ?? inferredStage === 'completed'),
          notes: saved.notes || '',
          readiness_score: Math.min(readinessScore, 100),
        };
      });

      const completedCount = rows.filter((r: any) => r.stage === 'completed').length;
      const overallProgressPct =
        rows.length > 0
          ? Math.round(rows.reduce((acc: number, r: any) => acc + r.readiness_score, 0) / rows.length)
          : 0;

      return {
        summary: {
          total_enabled_modules: rows.length,
          completed_modules: completedCount,
          in_progress_modules: rows.filter((r: any) => r.stage !== 'completed' && r.stage !== 'not_started').length,
          overall_progress_pct: overallProgressPct,
        },
        rows,
      };
    });
  }

  async updateModuleOnboarding(moduleCodeRaw: string, dto: UpdateModuleOnboardingDto, user: any) {
    const moduleCode = moduleCodeRaw.trim().toLowerCase();
    const allowed = new Set(['not_started', 'in_progress', 'ready_for_go_live', 'completed']);
    if (!allowed.has(dto.stage)) {
      throw new HttpException(
        { title: 'Invalid Stage', code: 'INVALID_ONBOARDING_STAGE', message: 'Invalid onboarding stage' },
        HttpStatus.BAD_REQUEST
      );
    }

    await this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'help_desk' AND key = 'onboarding_checklist' LIMIT 1`
      );
      const curMap: Record<string, any> = curRes.rows[0]?.value || {};
      curMap[moduleCode] = {
        ...(curMap[moduleCode] || {}),
        stage: dto.stage,
        data_migrated: dto.data_migrated ?? curMap[moduleCode]?.data_migrated ?? false,
        notes: dto.notes !== undefined ? dto.notes : curMap[moduleCode]?.notes || '',
        updated_at: new Date().toISOString(),
      };

      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('help_desk', 'onboarding_checklist', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(curMap), user?.userId ? Number(user.userId) : null]
      );
    });

    return this.getOnboardingMatrix();
  }

  async getCertifications(filters: { search?: string; module_code?: string }) {
    return this.tenantDb.execute(async ({ query }) => {
      const sParam = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
      const modParam =
        filters.module_code && filters.module_code !== 'all' ? filters.module_code.trim().toLowerCase() : null;

      // Certified participants come from completed module_training_session rows
      const res = await query(
        `SELECT
           mts.id AS training_session_id,
           mts.module_code,
           COALESCE(mc.name, mts.module_code) AS module_name,
           mts.scheduled_at AS completed_at,
           mts.mode,
           u.id AS user_id,
           u.username,
           TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS participant_name,
           e.employee_code,
           e.designation,
           d.name AS department_name,
           EXISTS (
             SELECT 1 FROM helpdesk_coordinator hc
             WHERE hc.employee_id = e.id AND (mts.module_code = ANY(hc.modules) OR '*' = ANY(hc.modules))
           ) AS is_module_coordinator
         FROM module_training_session mts
         LEFT JOIN module_catalog mc ON mc.code = mts.module_code
         JOIN LATERAL unnest(
           CASE
             WHEN mts.attendee_user_ids IS NOT NULL AND cardinality(mts.attendee_user_ids) > 0
               THEN mts.attendee_user_ids
             WHEN mts.requested_by IS NOT NULL
               THEN ARRAY[mts.requested_by]
             ELSE ARRAY[]::bigint[]
           END
         ) AS att_uid ON true
         JOIN app_user u ON u.id = att_uid
         JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = p.id
         LEFT JOIN department d ON d.id = e.department_id
         WHERE mts.status = 'done'
           AND ($1::text IS NULL OR p.first_name ILIKE $1 OR COALESCE(p.last_name, '') ILIKE $1 OR COALESCE(mc.name, mts.module_code) ILIKE $1)
           AND ($2::text IS NULL OR LOWER(mts.module_code) = $2)
         ORDER BY mts.scheduled_at DESC, mts.id DESC`,
        [sParam, modParam]
      );

      const rows = res.rows.map((r: any) => ({
        ...r,
        certificate_no: `CERT-HD-${r.training_session_id}-${r.user_id}`,
        completed_at_ist: this.coreService.formatIstDate(r.completed_at),
      }));

      return {
        summary: {
          total_certificates_issued: rows.length,
          certified_staff_count: new Set(rows.map((r: any) => String(r.user_id))).size,
          certified_modules_count: new Set(rows.map((r: any) => String(r.module_code))).size,
          certified_coordinators_count: rows.filter((r: any) => r.is_module_coordinator).length,
        },
        data: rows,
        total: rows.length,
      };
    });
  }

  // =========================================================================
  // 5. EDITABLE PRINT & CERTIFICATE TEMPLATES (document_template) & WORKER PDF
  // =========================================================================

  async getOrEnsureTemplate(kind: 'other' | 'certificate' = 'other') {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active
         FROM document_template
         WHERE module_code = 'help_desk' AND kind = $1
         ORDER BY is_default DESC, id ASC LIMIT 1`,
        [kind]
      );
      if (res.rows.length > 0) return res.rows[0];

      if (kind === 'certificate') {
        const ins = await query(
          `INSERT INTO document_template (
             module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
           )
           VALUES (
             'help_desk', 'certificate', 'Campus ERP Module Training Completion Certificate',
             'A4', 'landscape',
             '<div style="border:3px double #1E3A5F;padding:32px;text-align:center;"><h1>Certificate of Module Proficiency</h1><p>This certifies that <strong>{{participant_name}}</strong> of <strong>{{institute_name}}</strong> has completed official training in <strong>{{module_name}}</strong> on {{completed_at}} (Certificate No: {{certificate_no}}).</p></div>',
             jsonb_build_object(
               'header_html', '<header style="text-align:center;"><h3>{{institute_name}} ({{institute_code}})</h3></header>',
               'footer_html', '<footer style="text-align:center;font-size:11px;">Verified by Campus ERP Help Desk & Training Academy</footer>'
             ),
             true,
             ARRAY['institute_name', 'institute_code', 'participant_name', 'module_name', 'completed_at', 'certificate_no']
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
           'help_desk', 'other', 'Official Help Desk Service Request Logbook Register',
           'A4', 'portrait',
           '<div class="helpdesk-print"><h2>{{report_title}}</h2><p>Generated on {{generated_at}}</p>{{content_html}}</div>',
           jsonb_build_object(
             'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Help Desk & Service Request Logbook</p></header>',
             'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Generated by Campus ERP Help Desk</footer>'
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
    await this.getOrEnsureTemplate('certificate');
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active
         FROM document_template
         WHERE module_code = 'help_desk'
         ORDER BY id ASC`
      );
      return { data: res.rows };
    });
  }

  async updateTemplate(idRaw: string, dto: UpdateHelpDeskTemplateDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(
        `SELECT * FROM document_template WHERE id = $1 AND module_code = 'help_desk'`,
        [Number(idRaw)]
      );
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: 'Help Desk template not found' },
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
         WHERE id = $5 AND module_code = 'help_desk'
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

  async renderPdfPrintJob(dto: PrintHelpDeskPdfDto, user: any) {
    const reportCode = dto.report_code || 'logbook';
    const desiredKind = reportCode === 'certificate' ? 'certificate' : 'other';

    const template = dto.template_id
      ? await this.tenantDb.execute(async ({ query }) => {
          const r = await query(`SELECT * FROM document_template WHERE id = $1 AND module_code = 'help_desk'`, [
            Number(dto.template_id),
          ]);
          return r.rows[0];
        })
      : await this.getOrEnsureTemplate(desiredKind);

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

    const generatedAt = this.coreService.formatIstDate(new Date()) || '';
    let reportTitle = 'Service Request Query Logbook';
    let contentHtml = '';
    let extraVars: Record<string, string> = {};

    if (reportCode === 'certificate') {
      const certs = await this.getCertifications({});
      const match =
        certs.data.find(
          (c: any) =>
            (!dto.training_session_id || String(c.training_session_id) === String(dto.training_session_id)) &&
            (!dto.user_id || String(c.user_id) === String(dto.user_id))
        ) ||
        certs.data[0] || {
          participant_name: 'Certified Module Co-ordinator',
          module_name: 'Campus ERP Core Suite',
          completed_at_ist: generatedAt,
          certificate_no: `CERT-HD-DEMO`,
        };
      reportTitle = `Module Certification — ${match.participant_name}`;
      extraVars = {
        participant_name: match.participant_name,
        module_name: match.module_name,
        completed_at: match.completed_at_ist || generatedAt,
        certificate_no: match.certificate_no,
      };
      contentHtml = `<p>${match.participant_name} — ${match.module_name} (${match.certificate_no})</p>`;
    } else if (reportCode === 'single_ticket' && dto.ticket_id) {
      const t = await this.coreService.getTicket(dto.ticket_id);
      reportTitle = `Service Request #${t.id} — ${t.subject}`;
      contentHtml = `<article style="border:1px solid #D5DBD7;padding:16px;border-radius:6px;">
        <p><strong>Module:</strong> ${t.module_name} | <strong>Kind:</strong> ${t.kind} | <strong>Status:</strong> ${t.status}</p>
        <p><strong>Raised By:</strong> ${t.raised_by_name} on ${t.created_at_ist} | <strong>Co-ordinator:</strong> ${t.coordinator_name || '—'}</p>
        <h3>${t.subject}</h3>
        <div style="margin-top:8px;white-space:pre-wrap;">${t.body}</div>
      </article>`;
    } else if (reportCode === 'training_schedule') {
      reportTitle = 'Module Training & Demo Schedule';
      const trs = await this.listTrainings({ ...(dto.filters || {}), page: 1, limit: 150 });
      contentHtml = `<table border="1" cellspacing="0" cellpadding="6" width="100%">
        <thead><tr><th>Module</th><th>Scheduled (IST)</th><th>Mode</th><th>Status</th><th>Attendees</th></tr></thead>
        <tbody>${trs.data
          .map(
            (t: any) =>
              `<tr><td>${t.module_name}</td><td>${t.scheduled_datetime_ist || ''}</td><td>${t.mode}</td><td>${t.status}</td><td>${t.attendee_count}</td></tr>`
          )
          .join('')}</tbody>
      </table>`;
    } else {
      const tickets = await this.coreService.listTickets({ ...(dto.filters || {}), page: 1, limit: 150 }, user);
      contentHtml = `<table border="1" cellspacing="0" cellpadding="6" width="100%">
        <thead><tr><th>ID</th><th>Date (IST)</th><th>Module</th><th>Kind</th><th>Subject</th><th>Status</th><th>Co-ordinator</th></tr></thead>
        <tbody>${tickets.data
          .map(
            (t: any) =>
              `<tr><td>#${t.id}</td><td>${t.created_at_ist || ''}</td><td>${t.module_name}</td><td>${t.kind || 'issue'}</td><td>${t.subject}</td><td>${t.status}</td><td>${t.coordinator_name || '—'}</td></tr>`
          )
          .join('')}</tbody>
      </table>`;
    }

    const replaceVars = (html: string) => {
      let out = (html || '')
        .replace(/\{\{institute_name\}\}/g, instInfo.name || '')
        .replace(/\{\{institute_code\}\}/g, instInfo.institute_code || instInfo.code || '')
        .replace(/\{\{report_title\}\}/g, reportTitle)
        .replace(/\{\{generated_at\}\}/g, generatedAt)
        .replace(/\{\{content_html\}\}/g, contentHtml);
      for (const [k, v] of Object.entries(extraVars)) {
        out = out.replace(new RegExp(`\\{\\{${k}\\}\\}`, 'g'), v || '');
      }
      return out;
    };

    const renderedHtml = [
      replaceVars(template.layout?.header_html || ''),
      replaceVars(template.body_html || '<div><h2>{{report_title}}</h2>{{content_html}}</div>'),
      replaceVars(template.layout?.footer_html || ''),
    ].join('\n');

    const pdfBuffer = this.coreService.buildValidPdfBuffer(renderedHtml, template.orientation || 'portrait');
    const { jobId, fileId } = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordExportJobInTx(
        query,
        `help_desk_${reportCode}`,
        'pdf',
        { ...(dto.filters || {}), ticket_id: dto.ticket_id || null, templateId: template.id },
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
}
