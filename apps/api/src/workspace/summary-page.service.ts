import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { WorkspaceService } from './workspace.service.js';
import {
  CreateNoticeDto,
  UpdateNoticeDto,
  CreateEventDto,
  UpdateEventDto,
  CreateClassSessionDto,
  UpdateClassSessionDto,
  CreateLeaveRequestDto,
  UpdateLeaveRequestDto,
  RespondAlternateLeaveDto,
  CreateActivityPointDto,
  UpdateActivityPointDto,
  UpdateWorkspaceInstitutionProfileDto,
  UpdateMyProfileDto,
  CreateContactSupportDto,
} from './dto/summary-page.dto.js';
import { UpdateWorkspaceTemplateDto } from './dto/workspace.dto.js';

@Injectable()
export class SummaryPageService {
  constructor(
    private tenantDb: TenantDbService,
    private workspaceService: WorkspaceService
  ) {}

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
  // BUSINESS RULE 1 HELPER: SOURCE MODULE ACCESS CHECK
  // "Each widget only shows if the user can access the source module."
  // =========================================================================

  async getAccessibleSourceModules(user: any): Promise<Set<string>> {
    return this.tenantDb.execute(async ({ query }) => {
      const modsRes = await query(
        `SELECT mc.code, mc.is_core, tm.enabled, tm.expires_on
         FROM module_catalog mc
         LEFT JOIN tenant_module tm ON tm.module_code = mc.code`
      );

      const collegeEnabled = new Set<string>();
      for (const m of modsRes.rows) {
        const isEnabled =
          m.enabled !== null && m.enabled !== undefined
            ? Boolean(m.enabled) && (!m.expires_on || new Date(m.expires_on) >= new Date())
            : Boolean(m.is_core);
        if (isEnabled) {
          collegeEnabled.add(m.code);
        }
      }

      if (!user) {
        return new Set<string>();
      }
      if (user.isPlatformOperator || this.isAdminUser(user)) {
        return collegeEnabled;
      }

      const userId = Number(user.userId || 0);
      const lockedModules = new Set<string>();
      let wholeLoginLocked = false;
      const grantedModules = new Set<string>();

      if (userId > 0) {
        const lockRes = await query(
          `SELECT module_code FROM access_lock WHERE user_id = $1 AND unlocked_at IS NULL`,
          [userId]
        );
        for (const l of lockRes.rows) {
          if (l.module_code === null) {
            wholeLoginLocked = true;
          } else {
            lockedModules.add(l.module_code);
          }
        }

        const umaRes = await query(
          `SELECT module_code FROM user_module_access WHERE user_id = $1`,
          [userId]
        );
        for (const g of umaRes.rows) {
          grantedModules.add(g.module_code);
        }
      }

      if (wholeLoginLocked) {
        return new Set<string>();
      }

      const perms: string[] = user.permissions || [];
      const accessible = new Set<string>();

      for (const code of collegeEnabled) {
        if (lockedModules.has(code)) continue;
        const hasPerm =
          grantedModules.has(code) ||
          perms.some((p) => p === '*' || p === `${code}.*` || p.startsWith(`${code}.`));
        if (hasPerm) {
          accessible.add(code);
        }
      }

      return accessible;
    });
  }

  private async ensureWorkflowInstance(query: any, entity: string, name: string, entityId: number) {
    let defRes = await query(
      `SELECT id FROM workflow_definition WHERE entity = $1 ORDER BY id ASC LIMIT 1`,
      [entity]
    );
    if (defRes.rows.length === 0) {
      defRes = await query(
        `INSERT INTO workflow_definition (entity, name, steps)
         VALUES ($1, $2, '[{"seq": 1, "role_code": "college_admin"}]'::jsonb)
         RETURNING id`,
        [entity, name]
      );
    }
    const instRes = await query(
      `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
       VALUES ($1, $2, 1, 'pending')
       RETURNING id`,
      [defRes.rows[0].id, entityId]
    );
    return instRes.rows[0].id;
  }

  private async recordWorkflowDecision(
    query: any,
    entity: string,
    entityId: number,
    decision: 'approved' | 'rejected',
    actorUserId?: string,
    remark?: string
  ) {
    let wfRes = await query(
      `SELECT wi.id, wi.current_step
       FROM workflow_instance wi
       JOIN workflow_definition wd ON wd.id = wi.definition_id
       WHERE wd.entity = $1 AND wi.entity_id = $2
       ORDER BY wi.id DESC LIMIT 1`,
      [entity, entityId]
    );
    if (wfRes.rows.length === 0) {
      const instId = await this.ensureWorkflowInstance(query, entity, `${entity} Approval`, entityId);
      wfRes = { rows: [{ id: instId, current_step: 1 }] };
    }

    await query(`UPDATE workflow_instance SET status = $1 WHERE id = $2`, [
      decision,
      wfRes.rows[0].id,
    ]);

    if (actorUserId) {
      const actorCheck = await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)]);
      if (actorCheck.rows.length > 0) {
        await query(
          `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            wfRes.rows[0].id,
            wfRes.rows[0].current_step || 1,
            Number(actorUserId),
            decision,
            remark || (decision === 'approved' ? 'Approved' : 'Rejected'),
          ]
        );
      }
    }
    return wfRes.rows[0].id;
  }

  // =========================================================================
  // 1. UNIFIED SUMMARY PAGE DASHBOARD (/api/v1/workspace/summary)
  // =========================================================================

  async getSummaryDashboard(
    user: any,
    params?: { moduleFilter?: string; collectionDate?: string }
  ) {
    const accessibleModules = await this.getAccessibleSourceModules(user);
    const moduleFilter =
      params?.moduleFilter && params.moduleFilter !== 'all' ? params.moduleFilter : null;

    const visibleWidgets = {
      notifications: accessibleModules.has('workspace'),
      profileCompletion:
        accessibleModules.has('personalise') || accessibleModules.has('workspace'),
      leaderboard: accessibleModules.has('leaderboard'),
      weeklyCelebrations: accessibleModules.has('workspace'),
      notices: accessibleModules.has('notice_board'),
      events: accessibleModules.has('events'),
      todaysLectures:
        accessibleModules.has('timetable') || accessibleModules.has('academic_planning'),
      employeesOnLeaveToday: accessibleModules.has('leave'),
      visionAndMission: accessibleModules.has('institute_settings'),
      productDocumentation:
        accessibleModules.has('help_desk') || accessibleModules.has('workspace'),
      contactUs: accessibleModules.has('help_desk') || accessibleModules.has('workspace'),
      dailyCollectionReport: accessibleModules.has('fees'),
    };

    const weeklyCelebrations = visibleWidgets.weeklyCelebrations
      ? await this.workspaceService.getCelebrations(7)
      : null;

    const myProfile = visibleWidgets.profileCompletion ? await this.getMyProfile(user) : null;

    const dailyCollectionReport = visibleWidgets.dailyCollectionReport
      ? await this.getDailyCollectionReport(user, params?.collectionDate, true)
      : null;

    const productHelp =
      visibleWidgets.productDocumentation || visibleWidgets.contactUs
        ? await this.getProductHelp(user)
        : null;

    return this.tenantDb.execute(async ({ query }) => {
      const userId = Number(user?.userId || 0);

      // Resolve signed-in faculty/employee ID for Business Rule 2
      const empLookup = await query(
        `SELECT e.id AS employee_id, e.employee_code, e.designation
         FROM app_user u
         JOIN employee e ON e.person_id = u.person_id
         WHERE u.id = $1
         LIMIT 1`,
        [userId]
      );
      const signedInEmployee = empLookup.rows[0] || null;

      // 1. Notifications (filtered by moduleFilter when selected)
      let notificationsData: any = null;
      if (visibleWidgets.notifications) {
        const notifRes = await query(
          `SELECT id, module_code, title, body, link, channel, sent_at, read_at,
                  (read_at IS NOT NULL) AS is_read
           FROM notification
           WHERE user_id = $1
             AND ($2::text IS NULL OR module_code = $2)
           ORDER BY sent_at DESC, id DESC
           LIMIT 10`,
          [userId, moduleFilter]
        );
        const unreadRes = await query(
          `SELECT COUNT(*) FROM notification WHERE user_id = $1 AND read_at IS NULL`,
          [userId]
        );
        notificationsData = {
          items: notifRes.rows,
          unreadCount: Number(unreadRes.rows[0]?.count || 0),
        };
      }

      // 2. Notices (gated by notice_board access)
      let noticesData: any[] | null = null;
      if (visibleWidgets.notices && (!moduleFilter || moduleFilter === 'notice_board')) {
        const nRes = await query(
          `SELECT n.id, n.category, n.title, n.body, n.audience, n.published_at, n.expires_at, n.status,
                  p.first_name || ' ' || COALESCE(p.last_name, '') AS posted_by_name
           FROM notice n
           LEFT JOIN app_user u ON u.id = n.posted_by
           LEFT JOIN person p ON p.id = u.person_id
           WHERE n.status = 'published'
             AND (n.published_at IS NULL OR n.published_at <= now())
             AND (n.expires_at IS NULL OR n.expires_at >= now())
           ORDER BY COALESCE(n.published_at, now()) DESC, n.id DESC
           LIMIT 8`
        );
        noticesData = nRes.rows;
      } else if (visibleWidgets.notices) {
        noticesData = [];
      }

      // 3. Events (gated by events module access)
      let eventsData: any[] | null = null;
      if (visibleWidgets.events && (!moduleFilter || moduleFilter === 'events')) {
        const evRes = await query(
          `SELECT e.id, e.department_id, d.name AS department_name, e.category, e.title,
                  e.description, e.starts_at, e.ends_at, e.venue, e.status, e.level,
                  COALESCE(e.fee_amount, 0)::numeric(12,2)::text AS fee_amount,
                  e.approval_status
           FROM event e
           LEFT JOIN department d ON d.id = e.department_id
           WHERE e.status <> 'cancelled'
             AND e.approval_status = 'approved'
           ORDER BY e.starts_at ASC, e.id DESC
           LIMIT 8`
        );
        eventsData = evRes.rows;
      } else if (visibleWidgets.events) {
        eventsData = [];
      }

      // 4. Today's Lectures (Business Rule 2: from class_session for the signed-in faculty member!)
      let todaysLecturesData: any[] | null = null;
      if (visibleWidgets.todaysLectures) {
        if (
          signedInEmployee &&
          (!moduleFilter || moduleFilter === 'timetable' || moduleFilter === 'academic_planning')
        ) {
          const csRes = await query(
            `SELECT cs.id, cs.offering_id, cs.employee_id, cs.session_type, cs.held_on,
                    cs.starts_at, cs.ends_at, cs.teaching_method, cs.online_link, cs.remarks,
                    cs.kind, cs.owner_employee_id, cs.status, cs.completed_at,
                    c.code AS course_code, c.title AS course_title,
                    sec.name AS section_name,
                    d.name AS department_name
             FROM class_session cs
             JOIN course_offering co ON co.id = cs.offering_id
             JOIN course c ON c.id = co.course_id
             LEFT JOIN department d ON d.id = c.department_id
             LEFT JOIN section sec ON sec.id = co.section_id
             WHERE cs.held_on = (now() AT TIME ZONE 'Asia/Kolkata')::date
               AND cs.employee_id = $1
               AND cs.status <> 'inactive'
             ORDER BY cs.starts_at ASC NULLS LAST, cs.id ASC`,
            [signedInEmployee.employee_id]
          );
          todaysLecturesData = csRes.rows;
        } else {
          todaysLecturesData = [];
        }
      }

      // 5. Employees on Leave Today (with Alternate Responsible) - gated by leave module access
      let employeesOnLeaveData: any[] | null = null;
      if (visibleWidgets.employeesOnLeaveToday && (!moduleFilter || moduleFilter === 'leave')) {
        const lrRes = await query(
          `SELECT lr.id, lr.employee_id, lr.leave_type_id, lr.from_date, lr.to_date,
                  lr.half_day, lr.reason, lr.status,
                  lr.handover_to, lr.responsible_employee_id, lr.responsible_status,
                  p.first_name || ' ' || COALESCE(p.last_name, '') AS employee_name,
                  e.employee_code, e.designation,
                  d.name AS department_name,
                  lt.code AS leave_type_code, lt.name AS leave_type_name,
                  rp.first_name || ' ' || COALESCE(rp.last_name, '') AS responsible_employee_name,
                  re.employee_code AS responsible_employee_code,
                  hp.first_name || ' ' || COALESCE(hp.last_name, '') AS handover_employee_name
           FROM leave_request lr
           JOIN employee e ON e.id = lr.employee_id
           JOIN person p ON p.id = e.person_id
           LEFT JOIN department d ON d.id = e.department_id
           JOIN leave_type lt ON lt.id = lr.leave_type_id
           LEFT JOIN employee re ON re.id = lr.responsible_employee_id
           LEFT JOIN person rp ON rp.id = re.person_id
           LEFT JOIN employee he ON he.id = lr.handover_to
           LEFT JOIN person hp ON hp.id = he.person_id
           WHERE lr.status = 'approved'
             AND lr.cancelled_at IS NULL
             AND (now() AT TIME ZONE 'Asia/Kolkata')::date BETWEEN lr.from_date AND lr.to_date
           ORDER BY p.first_name ASC, lr.id ASC`
        );
        employeesOnLeaveData = lrRes.rows;
      } else if (visibleWidgets.employeesOnLeaveToday) {
        employeesOnLeaveData = [];
      }

      // 6. Leaderboard (gated by leaderboard module access)
      let leaderboardData: any[] | null = null;
      if (visibleWidgets.leaderboard && (!moduleFilter || moduleFilter === 'leaderboard')) {
        const lbRes = await query(
          `SELECT p.id AS person_id,
                  p.first_name || ' ' || COALESCE(p.last_name, '') AS full_name,
                  CASE
                    WHEN e.id IS NOT NULL THEN 'employee'
                    WHEN s.id IS NOT NULL THEN 'student'
                    ELSE 'member'
                  END AS person_type,
                  COALESCE(e.employee_code, s.admission_no, '') AS identifier_code,
                  SUM(ap.points)::int AS total_points,
                  COUNT(ap.id)::int AS activities_count,
                  MAX(ap.earned_at) AS last_earned_at
           FROM activity_point ap
           JOIN person p ON p.id = ap.person_id
           LEFT JOIN employee e ON e.person_id = p.id
           LEFT JOIN student s ON s.person_id = p.id
           GROUP BY p.id, p.first_name, p.last_name, e.id, e.employee_code, s.id, s.admission_no
           ORDER BY total_points DESC, p.id ASC
           LIMIT 10`
        );
        leaderboardData = lbRes.rows.map((r: any, idx: number) => ({
          rank: idx + 1,
          ...r,
        }));
      } else if (visibleWidgets.leaderboard) {
        leaderboardData = [];
      }

      // 7. Vision and Mission (gated by institute_settings access)
      let visionAndMissionData: any = null;
      if (visibleWidgets.visionAndMission) {
        const vmRes = await query(
          `SELECT i.name AS institution_name, i.type, i.affiliation,
                  ip.short_name, ip.institute_code, ip.vision, ip.mission, ip.established_year,
                  ip.phone, ip.email, ip.website
           FROM institution i
           LEFT JOIN institution_profile ip ON ip.institution_id = i.id
           LIMIT 1`
        );
        visionAndMissionData = vmRes.rows[0] || null;
      }

      // 8. Recent Updates stream (aggregates accessible updates, respects moduleFilter)
      const recentUpdates: Array<{
        id: string;
        module_code: string;
        kind: string;
        title: string;
        subtitle?: string;
        occurred_at: string;
        link?: string;
      }> = [];

      if (noticesData) {
        for (const n of noticesData.slice(0, 4)) {
          recentUpdates.push({
            id: `notice-${n.id}`,
            module_code: 'notice_board',
            kind: 'Notice',
            title: n.title,
            subtitle: n.category || 'Campus Notice',
            occurred_at: n.published_at || new Date().toISOString(),
            link: '/workspace/summary',
          });
        }
      }
      if (eventsData) {
        for (const ev of eventsData.slice(0, 4)) {
          recentUpdates.push({
            id: `event-${ev.id}`,
            module_code: 'events',
            kind: 'Event',
            title: ev.title,
            subtitle: ev.venue || ev.category || 'Campus Event',
            occurred_at: ev.starts_at,
            link: '/workspace/summary',
          });
        }
      }
      if (weeklyCelebrations && (!moduleFilter || moduleFilter === 'workspace')) {
        for (const rec of [
          ...weeklyCelebrations.employeeCelebrations.recognitions.slice(0, 2),
          ...weeklyCelebrations.studentCelebrations.recognitions.slice(0, 2),
        ]) {
          recentUpdates.push({
            id: `rec-${rec.id}`,
            module_code: 'workspace',
            kind: 'Recognition',
            title: `${rec.title} – ${rec.full_name}`,
            subtitle: String(rec.kind).replace('_', ' '),
            occurred_at: rec.posted_at,
            link: '/workspace',
          });
        }
      }

      recentUpdates.sort(
        (a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime()
      );

      // 9. Overview of section
      const instOverviewRes = await query(
        `SELECT i.id, i.code, i.name, i.type,
                (SELECT label FROM academic_year WHERE is_current = true LIMIT 1) AS academic_year_label,
                (SELECT t.name FROM term t JOIN academic_year ay ON ay.id = t.academic_year_id WHERE ay.is_current = true ORDER BY t.seq ASC LIMIT 1) AS active_term_name
         FROM institution i
         LIMIT 1`
      );
      const instOverview = instOverviewRes.rows[0] || {};

      // Module filter options (only modules user can access)
      const moduleFilterCatalog = [
        { code: 'all', label: 'All Accessible Modules' },
        { code: 'workspace', label: 'Workspace & Celebrations' },
        { code: 'notice_board', label: 'Notice Board' },
        { code: 'events', label: 'Events' },
        { code: 'timetable', label: 'Today’s Lectures' },
        { code: 'leave', label: 'Staff Leave & Attendance' },
        { code: 'leaderboard', label: 'Leaderboard' },
        { code: 'fees', label: 'Fees & Daily Collection' },
      ].filter((m) => m.code === 'all' || accessibleModules.has(m.code));

      return {
        overview: {
          institutionName: instOverview.name || 'Campus ERP',
          institutionType: instOverview.type || 'autonomous_college',
          academicYearLabel: instOverview.academic_year_label || '2026-27',
          activeTermName: instOverview.active_term_name || 'Semester 1',
          todayIst: this.formatIstDate(new Date()),
          signedInEmployeeId: signedInEmployee?.employee_id || null,
          counts: {
            unreadNotifications: notificationsData?.unreadCount ?? 0,
            profileCompletionPct: myProfile?.completionPercentage ?? 0,
            activeNotices: noticesData ? noticesData.length : 0,
            upcomingEvents: eventsData ? eventsData.length : 0,
            todaysLectures: todaysLecturesData ? todaysLecturesData.length : 0,
            staffOnLeaveToday: employeesOnLeaveData ? employeesOnLeaveData.length : 0,
          },
        },
        visibleWidgets,
        availableModuleFilters: moduleFilterCatalog,
        activeModuleFilter: moduleFilter || 'all',
        widgets: {
          notifications: notificationsData,
          profileCompletion: myProfile,
          recentUpdates: recentUpdates.slice(0, 10),
          leaderboard: leaderboardData,
          weeklyCelebrations: visibleWidgets.weeklyCelebrations ? weeklyCelebrations : null,
          notices: noticesData,
          events: eventsData,
          todaysLectures: todaysLecturesData,
          employeesOnLeaveToday: employeesOnLeaveData,
          visionAndMission: visionAndMissionData,
          productDocumentation: visibleWidgets.productDocumentation
            ? productHelp?.documentation || []
            : null,
          contactUs: visibleWidgets.contactUs ? productHelp?.contactUs || null : null,
          dailyCollectionReport,
        },
      };
    });
  }

  // =========================================================================
  // 2. UPDATE PROFILE TAB (my-profile)
  // =========================================================================

  async getMyProfile(user: any) {
    const userId = Number(user?.userId || 0);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT p.id AS person_id, p.first_name, p.last_name, p.gender, p.date_of_birth,
                p.email, p.phone, p.address, p.photo_file_id,
                u.username,
                e.employee_code, e.designation, d.name AS department_name,
                s.admission_no
         FROM app_user u
         JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = p.id
         LEFT JOIN department d ON d.id = e.department_id
         LEFT JOIN student s ON s.person_id = p.id
         WHERE u.id = $1
         LIMIT 1`,
        [userId]
      );

      if (res.rows.length === 0) {
        return {
          person: null,
          completionPercentage: 0,
          missingFields: [],
        };
      }

      const row = res.rows[0];
      const checks: Array<{ key: string; label: string; filled: boolean }> = [
        { key: 'first_name', label: 'First name', filled: Boolean(row.first_name) },
        { key: 'last_name', label: 'Last name', filled: Boolean(row.last_name) },
        { key: 'email', label: 'Email address', filled: Boolean(row.email) },
        { key: 'phone', label: 'Mobile number', filled: Boolean(row.phone) },
        { key: 'gender', label: 'Gender', filled: Boolean(row.gender) },
        { key: 'date_of_birth', label: 'Date of birth', filled: Boolean(row.date_of_birth) },
        {
          key: 'address',
          label: 'Residential address',
          filled: Boolean(row.address && Object.keys(row.address).length > 0),
        },
      ];

      const filledCount = checks.filter((c) => c.filled).length;
      const completionPercentage = Math.round((filledCount / checks.length) * 100);
      const missingFields = checks.filter((c) => !c.filled).map((c) => c.label);

      return {
        person: row,
        completionPercentage,
        missingFields,
      };
    });
  }

  async updateMyProfile(user: any, dto: UpdateMyProfileDto) {
    const userId = Number(user?.userId || 0);
    await this.tenantDb.execute(async ({ query }) => {
      const uRes = await query(`SELECT person_id FROM app_user WHERE id = $1`, [userId]);
      if (uRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'USER_NOT_FOUND', message: 'User profile not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const personId = uRes.rows[0].person_id;

      await query(
        `UPDATE person
         SET first_name = COALESCE($1, first_name),
             last_name = COALESCE($2, last_name),
             gender = COALESCE($3, gender),
             date_of_birth = COALESCE($4::date, date_of_birth),
             phone = COALESCE($5, phone),
             address = CASE WHEN $6::jsonb IS NOT NULL THEN $6::jsonb ELSE address END,
             updated_at = now()
         WHERE id = $7`,
        [
          dto.first_name !== undefined ? dto.first_name.trim() : null,
          dto.last_name !== undefined ? dto.last_name.trim() : null,
          dto.gender !== undefined ? dto.gender.trim() : null,
          dto.date_of_birth || null,
          dto.phone !== undefined ? dto.phone.trim() : null,
          dto.address !== undefined ? JSON.stringify(dto.address) : null,
          personId,
        ]
      );
    });

    return this.getMyProfile(user);
  }

  // =========================================================================
  // 3. NOTICES CRUD, APPROVAL, IMPORT & EXPORT (notice)
  // =========================================================================

  async listNotices(params: {
    search?: string;
    category?: string;
    status?: string;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    limit?: number;
  }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? params.limit : 20;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      published_at: 'n.published_at',
      title: 'n.title',
      category: 'n.category',
      status: 'n.status',
      id: 'n.id',
    };
    const sortCol = allowedSort[params.sortBy || 'id'] || 'n.id';
    const sortDir = params.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const catParam = params.category && params.category !== 'all' ? params.category : null;
    const statusParam = params.status && params.status !== 'all' ? params.status : null;

    return this.tenantDb.execute(async ({ query }) => {
      const countRes = await query(
        `SELECT COUNT(*)
         FROM notice n
         WHERE ($1::text IS NULL OR n.title ILIKE '%' || $1 || '%' OR COALESCE(n.body, '') ILIKE '%' || $1 || '%')
           AND ($2::text IS NULL OR n.category = $2)
           AND ($3::text IS NULL OR n.status = $3)`,
        [params.search || null, catParam, statusParam]
      );
      const total = Number(countRes.rows[0]?.count || 0);

      const res = await query(
        `SELECT n.id, n.institution_id, n.category, n.title, n.body, n.file_ids, n.audience,
                n.published_at, n.expires_at, n.posted_by, n.category_id, n.status,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS posted_by_name
         FROM notice n
         LEFT JOIN app_user u ON u.id = n.posted_by
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ($1::text IS NULL OR n.title ILIKE '%' || $1 || '%' OR COALESCE(n.body, '') ILIKE '%' || $1 || '%')
           AND ($2::text IS NULL OR n.category = $2)
           AND ($3::text IS NULL OR n.status = $3)
         ORDER BY ${sortCol} ${sortDir} NULLS LAST, n.id DESC
         LIMIT $4 OFFSET $5`,
        [params.search || null, catParam, statusParam, limit, offset]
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

  async getNotice(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT n.id, n.institution_id, n.category, n.title, n.body, n.file_ids, n.audience,
                n.published_at, n.expires_at, n.posted_by, n.category_id, n.status,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS posted_by_name
         FROM notice n
         LEFT JOIN app_user u ON u.id = n.posted_by
         LEFT JOIN person p ON p.id = u.person_id
         WHERE n.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'NOTICE_NOT_FOUND', message: 'Notice not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createNotice(dto: CreateNoticeDto, actorUserId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      const status = dto.status || 'published';
      const fileIds = dto.file_ids ? dto.file_ids.map((f) => Number(f)) : null;

      const res = await query(
        `INSERT INTO notice (
           category, title, body, file_ids, audience, published_at, expires_at, posted_by, category_id, status
         )
         VALUES ($1, $2, $3, $4, $5::jsonb, COALESCE($6::timestamptz, now()), $7::timestamptz, $8, $9, $10)
         RETURNING *`,
        [
          dto.category || 'General',
          dto.title.trim(),
          dto.body ?? null,
          fileIds,
          JSON.stringify(dto.audience || { all: true }),
          dto.published_at || null,
          dto.expires_at ?? null,
          actorExists ? Number(actorUserId) : null,
          dto.category_id ? Number(dto.category_id) : null,
          status,
        ]
      );

      if (status === 'pending_approval') {
        await this.ensureWorkflowInstance(query, 'notice', 'Notice Approval', res.rows[0].id);
      }
      return res.rows[0];
    });
  }

  async updateNotice(id: string, dto: UpdateNoticeDto) {
    await this.getNotice(id);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE notice
         SET category = COALESCE($1, category),
             title = COALESCE($2, title),
             body = COALESCE($3, body),
             audience = CASE WHEN $4::jsonb IS NOT NULL THEN $4::jsonb ELSE audience END,
             published_at = COALESCE($5::timestamptz, published_at),
             expires_at = CASE WHEN $6::boolean THEN $7::timestamptz ELSE expires_at END,
             status = COALESCE($8, status)
         WHERE id = $9
         RETURNING *`,
        [
          dto.category ?? null,
          dto.title !== undefined ? dto.title.trim() : null,
          dto.body !== undefined ? dto.body : null,
          dto.audience !== undefined ? JSON.stringify(dto.audience) : null,
          dto.published_at ?? null,
          dto.expires_at !== undefined,
          dto.expires_at ?? null,
          dto.status ?? null,
          id,
        ]
      );
      return res.rows[0];
    });
  }

  async approveNotice(id: string, actorUserId?: string, remark?: string) {
    const existing = await this.getNotice(id);
    return this.tenantDb.execute(async ({ query }) => {
      await this.recordWorkflowDecision(query, 'notice', Number(existing.id), 'approved', actorUserId, remark);
      const res = await query(
        `UPDATE notice
         SET status = 'published', published_at = COALESCE(published_at, now())
         WHERE id = $1
         RETURNING *`,
        [existing.id]
      );
      return res.rows[0];
    });
  }

  async deleteNotice(id: string) {
    const existing = await this.getNotice(id);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM notice WHERE id = $1`, [existing.id]);
      return { success: true, id: existing.id };
    });
  }

  async exportNotices(
    params: { search?: string; category?: string; status?: string },
    actorUserId?: string
  ) {
    const list = await this.listNotices({ ...params, page: 1, limit: 1000 });
    await this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      await query(
        `INSERT INTO export_job (module_code, report_code, format, filters, status, created_by)
         VALUES ('workspace', 'notices', 'csv', $1::jsonb, 'done', $2)`,
        [JSON.stringify(params || {}), actorExists ? Number(actorUserId) : null]
      );
    });
    return list.data;
  }

  async importNotices(rows: Record<string, any>[], actorUserId?: string) {
    const errors: Array<{ row: number; error: string }> = [];
    let imported = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 1;
      const title = String(row.title || '').trim();
      const category = String(row.category || 'General').trim();
      const body = row.body ? String(row.body).trim() : undefined;

      if (!title) {
        errors.push({ row: rowNum, error: 'title is required' });
        continue;
      }
      try {
        await this.createNotice({ title, category, body, status: 'published' }, actorUserId);
        imported++;
      } catch (err: any) {
        errors.push({ row: rowNum, error: err?.response?.message || err?.message || 'Import error' });
      }
    }

    const jobId = await this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      const status = errors.length > 0 && imported === 0 ? 'failed' : 'done';
      const jobRes = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
         VALUES ('workspace', 'notice', 'insert', $1, $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id`,
        [status, rows.length, imported, errors.length, JSON.stringify(errors), actorExists ? Number(actorUserId) : null]
      );
      return jobRes.rows[0].id;
    });

    return { jobId, totalRows: rows.length, imported, errorRows: errors.length, errors };
  }

  // =========================================================================
  // 4. EVENTS CRUD, APPROVAL, IMPORT & EXPORT (event)
  // =========================================================================

  async listEvents(params: {
    search?: string;
    category?: string;
    status?: string;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    limit?: number;
  }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? params.limit : 20;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      starts_at: 'e.starts_at',
      title: 'e.title',
      status: 'e.status',
    };
    const sortCol = allowedSort[params.sortBy || 'starts_at'] || 'e.starts_at';
    const sortDir = params.sortDir?.toLowerCase() === 'desc' ? 'DESC' : 'ASC';
    const catParam = params.category && params.category !== 'all' ? params.category : null;
    const statusParam = params.status && params.status !== 'all' ? params.status : null;

    return this.tenantDb.execute(async ({ query }) => {
      const countRes = await query(
        `SELECT COUNT(*)
         FROM event e
         WHERE ($1::text IS NULL OR e.title ILIKE '%' || $1 || '%' OR COALESCE(e.description, '') ILIKE '%' || $1 || '%' OR COALESCE(e.venue, '') ILIKE '%' || $1 || '%')
           AND ($2::text IS NULL OR e.category = $2)
           AND ($3::text IS NULL OR e.status = $3)`,
        [params.search || null, catParam, statusParam]
      );
      const total = Number(countRes.rows[0]?.count || 0);

      const res = await query(
        `SELECT e.id, e.institution_id, e.department_id, d.name AS department_name,
                e.category, e.title, e.description, e.starts_at, e.ends_at, e.venue,
                e.status, e.event_category_id, e.level, e.registration_form_id,
                COALESCE(e.fee_amount, 0)::numeric(12,2)::text AS fee_amount,
                e.share_slug, e.is_backdated, e.report_body, e.approval_status
         FROM event e
         LEFT JOIN department d ON d.id = e.department_id
         WHERE ($1::text IS NULL OR e.title ILIKE '%' || $1 || '%' OR COALESCE(e.description, '') ILIKE '%' || $1 || '%' OR COALESCE(e.venue, '') ILIKE '%' || $1 || '%')
           AND ($2::text IS NULL OR e.category = $2)
           AND ($3::text IS NULL OR e.status = $3)
         ORDER BY ${sortCol} ${sortDir}, e.id DESC
         LIMIT $4 OFFSET $5`,
        [params.search || null, catParam, statusParam, limit, offset]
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

  async getEvent(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT e.id, e.institution_id, e.department_id, d.name AS department_name,
                e.category, e.title, e.description, e.starts_at, e.ends_at, e.venue,
                e.status, e.event_category_id, e.level, e.registration_form_id,
                COALESCE(e.fee_amount, 0)::numeric(12,2)::text AS fee_amount,
                e.share_slug, e.is_backdated, e.report_body, e.approval_status
         FROM event e
         LEFT JOIN department d ON d.id = e.department_id
         WHERE e.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'EVENT_NOT_FOUND', message: 'Event not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createEvent(dto: CreateEventDto) {
    return this.tenantDb.execute(async ({ query }) => {
      if (dto.department_id) {
        const dCheck = await query(`SELECT id FROM department WHERE id = $1`, [Number(dto.department_id)]);
        if (dCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Not Found', code: 'DEPARTMENT_NOT_FOUND', message: 'Department not found' },
            HttpStatus.NOT_FOUND
          );
        }
      }

      const res = await query(
        `INSERT INTO event (
           department_id, category, title, description, starts_at, ends_at,
           venue, status, event_category_id, level, fee_amount, is_backdated, report_body, approval_status
         )
         VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz, $7, $8, $9, $10, COALESCE($11::numeric(12,2), 0.00), COALESCE($12, false), $13, 'approved')
         RETURNING *, COALESCE(fee_amount, 0)::numeric(12,2)::text AS fee_amount`,
        [
          dto.department_id ? Number(dto.department_id) : null,
          dto.category || 'seminar',
          dto.title.trim(),
          dto.description ?? null,
          dto.starts_at,
          dto.ends_at,
          dto.venue ?? null,
          dto.status || 'planned',
          dto.event_category_id ? Number(dto.event_category_id) : null,
          dto.level || 'institute',
          dto.fee_amount || '0.00',
          dto.is_backdated ?? false,
          dto.report_body ?? null,
        ]
      );
      return res.rows[0];
    });
  }

  async updateEvent(id: string, dto: UpdateEventDto) {
    await this.getEvent(id);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE event
         SET department_id = CASE WHEN $1::boolean THEN $2 ELSE department_id END,
             category = COALESCE($3, category),
             title = COALESCE($4, title),
             description = COALESCE($5, description),
             starts_at = COALESCE($6::timestamptz, starts_at),
             ends_at = COALESCE($7::timestamptz, ends_at),
             venue = COALESCE($8, venue),
             status = COALESCE($9, status),
             level = COALESCE($10, level),
             fee_amount = COALESCE($11::numeric(12,2), fee_amount),
             report_body = COALESCE($12, report_body)
         WHERE id = $13
         RETURNING *, COALESCE(fee_amount, 0)::numeric(12,2)::text AS fee_amount`,
        [
          dto.department_id !== undefined,
          dto.department_id ? Number(dto.department_id) : null,
          dto.category ?? null,
          dto.title !== undefined ? dto.title.trim() : null,
          dto.description ?? null,
          dto.starts_at ?? null,
          dto.ends_at ?? null,
          dto.venue ?? null,
          dto.status ?? null,
          dto.level ?? null,
          dto.fee_amount ?? null,
          dto.report_body ?? null,
          id,
        ]
      );
      return res.rows[0];
    });
  }

  async approveEvent(id: string, actorUserId?: string, remark?: string) {
    const existing = await this.getEvent(id);
    return this.tenantDb.execute(async ({ query }) => {
      await this.recordWorkflowDecision(query, 'event', Number(existing.id), 'approved', actorUserId, remark);
      const res = await query(
        `UPDATE event SET approval_status = 'approved' WHERE id = $1
         RETURNING *, COALESCE(fee_amount, 0)::numeric(12,2)::text AS fee_amount`,
        [existing.id]
      );
      return res.rows[0];
    });
  }

  async cancelEvent(id: string) {
    const existing = await this.getEvent(id);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE event SET status = 'cancelled' WHERE id = $1
         RETURNING *, COALESCE(fee_amount, 0)::numeric(12,2)::text AS fee_amount`,
        [existing.id]
      );
      return res.rows[0];
    });
  }

  async deleteEvent(id: string) {
    const existing = await this.getEvent(id);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM event WHERE id = $1`, [existing.id]);
      return { success: true, id: existing.id };
    });
  }

  async exportEvents(
    params: { search?: string; category?: string; status?: string },
    actorUserId?: string
  ) {
    const list = await this.listEvents({ ...params, page: 1, limit: 1000 });
    await this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      await query(
        `INSERT INTO export_job (module_code, report_code, format, filters, status, created_by)
         VALUES ('workspace', 'events', 'csv', $1::jsonb, 'done', $2)`,
        [JSON.stringify(params || {}), actorExists ? Number(actorUserId) : null]
      );
    });
    return list.data;
  }

  async importEvents(rows: Record<string, any>[], actorUserId?: string) {
    const errors: Array<{ row: number; error: string }> = [];
    let imported = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 1;
      const title = String(row.title || '').trim();
      const startsAt = String(row.starts_at || '').trim();
      const endsAt = String(row.ends_at || '').trim();
      if (!title || !startsAt || !endsAt) {
        errors.push({ row: rowNum, error: 'title, starts_at, and ends_at are required' });
        continue;
      }
      try {
        await this.createEvent({
          title,
          category: row.category ? String(row.category) : 'seminar',
          starts_at: startsAt,
          ends_at: endsAt,
          venue: row.venue ? String(row.venue) : undefined,
          level: row.level ? String(row.level) : 'institute',
          fee_amount: row.fee_amount !== undefined ? String(row.fee_amount) : '0.00',
        });
        imported++;
      } catch (err: any) {
        errors.push({ row: rowNum, error: err?.response?.message || err?.message || 'Import error' });
      }
    }

    const jobId = await this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      const status = errors.length > 0 && imported === 0 ? 'failed' : 'done';
      const jobRes = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
         VALUES ('workspace', 'event', 'insert', $1, $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id`,
        [status, rows.length, imported, errors.length, JSON.stringify(errors), actorExists ? Number(actorUserId) : null]
      );
      return jobRes.rows[0].id;
    });

    return { jobId, totalRows: rows.length, imported, errorRows: errors.length, errors };
  }

  // =========================================================================
  // 5. CLASS SESSIONS CRUD, IMPORT & EXPORT (class_session - Today's Lecture)
  // =========================================================================

  async listLectureLookups() {
    return this.tenantDb.execute(async ({ query }) => {
      const offerings = await query(
        `SELECT co.id, c.code AS course_code, c.title AS course_title, sec.name AS section_name
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         LEFT JOIN section sec ON sec.id = co.section_id
         ORDER BY co.id ASC`
      );
      const employees = await query(
        `SELECT e.id, e.employee_code, e.designation,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS full_name,
                d.name AS department_name
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         WHERE e.left_on IS NULL
         ORDER BY e.id ASC`
      );
      const leaveTypes = await query(
        `SELECT id, code, name, is_paid, needs_responsible_person
         FROM leave_type WHERE is_active = true ORDER BY id ASC`
      );
      return {
        offerings: offerings.rows,
        employees: employees.rows,
        leaveTypes: leaveTypes.rows,
      };
    });
  }

  async listClassSessions(
    user: any,
    params: {
      search?: string;
      heldOn?: string;
      mineOnly?: boolean;
      status?: string;
      sessionType?: string;
      sortBy?: string;
      sortDir?: string;
      page?: number;
      limit?: number;
    }
  ) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? params.limit : 20;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      held_on: 'cs.held_on',
      starts_at: 'cs.starts_at',
      status: 'cs.status',
    };
    const sortCol = allowedSort[params.sortBy || 'held_on'] || 'cs.held_on';
    const sortDir = params.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    return this.tenantDb.execute(async ({ query }) => {
      let employeeFilterId: number | null = null;
      if (params.mineOnly) {
        const empRes = await query(
          `SELECT e.id FROM app_user u JOIN employee e ON e.person_id = u.person_id WHERE u.id = $1`,
          [Number(user?.userId || 0)]
        );
        if (empRes.rows.length === 0) {
          return { data: [], total: 0, page, limit, totalPages: 0 };
        }
        employeeFilterId = Number(empRes.rows[0].id);
      }

      const statusParam = params.status && params.status !== 'all' ? params.status : null;
      const typeParam = params.sessionType && params.sessionType !== 'all' ? params.sessionType : null;

      const countRes = await query(
        `SELECT COUNT(*)
         FROM class_session cs
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN employee e ON e.id = cs.employee_id
         JOIN person p ON p.id = e.person_id
         WHERE ($1::date IS NULL OR cs.held_on = $1::date)
           AND ($2::bigint IS NULL OR cs.employee_id = $2)
           AND ($3::text IS NULL OR cs.status = $3)
           AND ($4::text IS NULL OR cs.session_type = $4)
           AND ($5::text IS NULL OR c.code ILIKE '%' || $5 || '%' OR c.title ILIKE '%' || $5 || '%' OR p.first_name ILIKE '%' || $5 || '%' OR COALESCE(cs.remarks, '') ILIKE '%' || $5 || '%')`,
        [
          params.heldOn || null,
          employeeFilterId,
          statusParam,
          typeParam,
          params.search || null,
        ]
      );
      const total = Number(countRes.rows[0]?.count || 0);

      const res = await query(
        `SELECT cs.id, cs.institution_id, cs.offering_id, cs.employee_id, cs.session_type,
                cs.held_on, cs.starts_at, cs.ends_at, cs.teaching_method, cs.online_link,
                cs.remarks, cs.kind, cs.offering_batch_id, cs.owner_employee_id,
                cs.status, cs.completed_at, cs.cancelled_reason,
                c.code AS course_code, c.title AS course_title,
                sec.name AS section_name,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS faculty_name,
                e.employee_code
         FROM class_session cs
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         LEFT JOIN section sec ON sec.id = co.section_id
         JOIN employee e ON e.id = cs.employee_id
         JOIN person p ON p.id = e.person_id
         WHERE ($1::date IS NULL OR cs.held_on = $1::date)
           AND ($2::bigint IS NULL OR cs.employee_id = $2)
           AND ($3::text IS NULL OR cs.status = $3)
           AND ($4::text IS NULL OR cs.session_type = $4)
           AND ($5::text IS NULL OR c.code ILIKE '%' || $5 || '%' OR c.title ILIKE '%' || $5 || '%' OR p.first_name ILIKE '%' || $5 || '%' OR COALESCE(cs.remarks, '') ILIKE '%' || $5 || '%')
         ORDER BY ${sortCol} ${sortDir}, cs.starts_at ASC NULLS LAST
         LIMIT $6 OFFSET $7`,
        [
          params.heldOn || null,
          employeeFilterId,
          statusParam,
          typeParam,
          params.search || null,
          limit,
          offset,
        ]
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

  async getClassSession(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT cs.*, c.code AS course_code, c.title AS course_title,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS faculty_name
         FROM class_session cs
         JOIN course_offering co ON co.id = cs.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN employee e ON e.id = cs.employee_id
         JOIN person p ON p.id = e.person_id
         WHERE cs.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'CLASS_SESSION_NOT_FOUND', message: 'Class session not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createClassSession(dto: CreateClassSessionDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const offCheck = await query(`SELECT id FROM course_offering WHERE id = $1`, [Number(dto.offering_id)]);
      if (offCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'OFFERING_NOT_FOUND', message: 'Course offering not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const empCheck = await query(`SELECT id FROM employee WHERE id = $1`, [Number(dto.employee_id)]);
      if (empCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'EMPLOYEE_NOT_FOUND', message: 'Employee not found' },
          HttpStatus.NOT_FOUND
        );
      }

      const res = await query(
        `INSERT INTO class_session (
           offering_id, employee_id, session_type, held_on, starts_at, ends_at,
           teaching_method, online_link, remarks, kind, owner_employee_id, status
         )
         VALUES ($1, $2, $3, $4::date, $5::time, $6::time, $7, $8, $9, $10, $11, 'scheduled')
         RETURNING *`,
        [
          Number(dto.offering_id),
          Number(dto.employee_id),
          dto.session_type || 'lecture',
          dto.held_on,
          dto.starts_at || null,
          dto.ends_at || null,
          dto.teaching_method ?? null,
          dto.online_link ?? null,
          dto.remarks ?? null,
          dto.kind || dto.session_type || 'lecture',
          dto.owner_employee_id ? Number(dto.owner_employee_id) : null,
        ]
      );
      return res.rows[0];
    });
  }

  async updateClassSession(id: string, dto: UpdateClassSessionDto) {
    await this.getClassSession(id);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE class_session
         SET offering_id = COALESCE($1, offering_id),
             employee_id = COALESCE($2, employee_id),
             session_type = COALESCE($3, session_type),
             held_on = COALESCE($4::date, held_on),
             starts_at = COALESCE($5::time, starts_at),
             ends_at = COALESCE($6::time, ends_at),
             teaching_method = COALESCE($7, teaching_method),
             online_link = COALESCE($8, online_link),
             remarks = COALESCE($9, remarks),
             status = COALESCE($10, status),
             cancelled_reason = COALESCE($11, cancelled_reason)
         WHERE id = $12
         RETURNING *`,
        [
          dto.offering_id !== undefined ? Number(dto.offering_id) : null,
          dto.employee_id !== undefined ? Number(dto.employee_id) : null,
          dto.session_type ?? null,
          dto.held_on ?? null,
          dto.starts_at ?? null,
          dto.ends_at ?? null,
          dto.teaching_method ?? null,
          dto.online_link ?? null,
          dto.remarks ?? null,
          dto.status ?? null,
          dto.cancelled_reason ?? null,
          id,
        ]
      );
      return res.rows[0];
    });
  }

  async completeClassSession(id: string) {
    const existing = await this.getClassSession(id);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE class_session SET status = 'completed', completed_at = now() WHERE id = $1 RETURNING *`,
        [existing.id]
      );
      return res.rows[0];
    });
  }

  async deleteClassSession(id: string) {
    const existing = await this.getClassSession(id);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM class_session WHERE id = $1`, [existing.id]);
      return { success: true, id: existing.id };
    });
  }

  async exportClassSessions(
    user: any,
    params: { search?: string; heldOn?: string; mineOnly?: boolean; status?: string },
    actorUserId?: string
  ) {
    const list = await this.listClassSessions(user, { ...params, page: 1, limit: 1000 });
    await this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      await query(
        `INSERT INTO export_job (module_code, report_code, format, filters, status, created_by)
         VALUES ('workspace', 'class_sessions', 'csv', $1::jsonb, 'done', $2)`,
        [JSON.stringify(params || {}), actorExists ? Number(actorUserId) : null]
      );
    });
    return list.data;
  }

  async importClassSessions(rows: Record<string, any>[], actorUserId?: string) {
    const errors: Array<{ row: number; error: string }> = [];
    let imported = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 1;
      const offeringId = row.offering_id;
      const employeeCode = row.employee_code ? String(row.employee_code).trim() : '';
      const rawEmployeeId = row.employee_id;
      const heldOn = String(row.held_on || '').trim();

      if ((!offeringId && !row.course_code) || (!rawEmployeeId && !employeeCode) || !heldOn) {
        errors.push({
          row: rowNum,
          error: 'offering_id (or course_code), employee_id (or employee_code), and held_on are required',
        });
        continue;
      }

      try {
        const resolved = await this.tenantDb.execute(async ({ query }) => {
          let offId = offeringId ? Number(offeringId) : null;
          if (!offId && row.course_code) {
            const oRes = await query(
              `SELECT co.id FROM course_offering co JOIN course c ON c.id = co.course_id WHERE c.code = $1 LIMIT 1`,
              [String(row.course_code).trim()]
            );
            if (oRes.rows.length === 0) throw new Error(`Course '${row.course_code}' offering not found`);
            offId = oRes.rows[0].id;
          }
          let empId = rawEmployeeId ? Number(rawEmployeeId) : null;
          if (!empId && employeeCode) {
            const eRes = await query(`SELECT id FROM employee WHERE employee_code = $1 LIMIT 1`, [
              employeeCode,
            ]);
            if (eRes.rows.length === 0) throw new Error(`Employee '${employeeCode}' not found`);
            empId = eRes.rows[0].id;
          }
          return { offId: offId!, empId: empId! };
        });

        await this.createClassSession({
          offering_id: resolved.offId,
          employee_id: resolved.empId,
          held_on: heldOn,
          session_type: row.session_type || 'lecture',
          starts_at: row.starts_at || '09:00:00',
          ends_at: row.ends_at || '10:00:00',
          teaching_method: row.teaching_method || undefined,
          remarks: row.remarks || undefined,
        });
        imported++;
      } catch (err: any) {
        errors.push({ row: rowNum, error: err?.response?.message || err?.message || 'Import error' });
      }
    }

    const jobId = await this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      const status = errors.length > 0 && imported === 0 ? 'failed' : 'done';
      const jobRes = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
         VALUES ('workspace', 'class_session', 'insert', $1, $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id`,
        [status, rows.length, imported, errors.length, JSON.stringify(errors), actorExists ? Number(actorUserId) : null]
      );
      return jobRes.rows[0].id;
    });

    return { jobId, totalRows: rows.length, imported, errorRows: errors.length, errors };
  }

  // =========================================================================
  // 6. LEAVE REQUESTS (WITH ALTERNATE RESPONSIBLE) CRUD, WORKFLOW & EXPORT
  // =========================================================================

  async listLeaveRequests(params: {
    search?: string;
    status?: string;
    onLeaveToday?: boolean;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    limit?: number;
  }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? params.limit : 20;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      from_date: 'lr.from_date',
      status: 'lr.status',
      id: 'lr.id',
    };
    const sortCol = allowedSort[params.sortBy || 'from_date'] || 'lr.from_date';
    const sortDir = params.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const statusParam = params.status && params.status !== 'all' ? params.status : null;
    const todayClause = params.onLeaveToday
      ? `AND lr.status = 'approved' AND lr.cancelled_at IS NULL AND (now() AT TIME ZONE 'Asia/Kolkata')::date BETWEEN lr.from_date AND lr.to_date`
      : '';

    return this.tenantDb.execute(async ({ query }) => {
      const countRes = await query(
        `SELECT COUNT(*)
         FROM leave_request lr
         JOIN employee e ON e.id = lr.employee_id
         JOIN person p ON p.id = e.person_id
         WHERE ($1::text IS NULL OR lr.status = $1)
           ${todayClause}
           AND ($2::text IS NULL OR p.first_name ILIKE '%' || $2 || '%' OR COALESCE(p.last_name, '') ILIKE '%' || $2 || '%' OR e.employee_code ILIKE '%' || $2 || '%' OR COALESCE(lr.reason, '') ILIKE '%' || $2 || '%')`,
        [statusParam, params.search || null]
      );
      const total = Number(countRes.rows[0]?.count || 0);

      const res = await query(
        `SELECT lr.id, lr.institution_id, lr.employee_id, lr.leave_type_id,
                lr.from_date, lr.to_date, lr.half_day, lr.reason,
                lr.handover_to, lr.status, lr.workflow_instance_id,
                lr.responsible_employee_id, lr.responsible_status, lr.file_id, lr.cancelled_at,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS employee_name,
                e.employee_code, e.designation,
                d.name AS department_name,
                lt.code AS leave_type_code, lt.name AS leave_type_name,
                rp.first_name || ' ' || COALESCE(rp.last_name, '') AS responsible_employee_name,
                re.employee_code AS responsible_employee_code,
                hp.first_name || ' ' || COALESCE(hp.last_name, '') AS handover_employee_name
         FROM leave_request lr
         JOIN employee e ON e.id = lr.employee_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         JOIN leave_type lt ON lt.id = lr.leave_type_id
         LEFT JOIN employee re ON re.id = lr.responsible_employee_id
         LEFT JOIN person rp ON rp.id = re.person_id
         LEFT JOIN employee he ON he.id = lr.handover_to
         LEFT JOIN person hp ON hp.id = he.person_id
         WHERE ($1::text IS NULL OR lr.status = $1)
           ${todayClause}
           AND ($2::text IS NULL OR p.first_name ILIKE '%' || $2 || '%' OR COALESCE(p.last_name, '') ILIKE '%' || $2 || '%' OR e.employee_code ILIKE '%' || $2 || '%' OR COALESCE(lr.reason, '') ILIKE '%' || $2 || '%')
         ORDER BY ${sortCol} ${sortDir}, lr.id DESC
         LIMIT $3 OFFSET $4`,
        [statusParam, params.search || null, limit, offset]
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

  async getLeaveRequest(id: string): Promise<Record<string, any>> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT lr.*,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS employee_name,
                e.employee_code, e.designation,
                lt.code AS leave_type_code, lt.name AS leave_type_name,
                rp.first_name || ' ' || COALESCE(rp.last_name, '') AS responsible_employee_name,
                hp.first_name || ' ' || COALESCE(hp.last_name, '') AS handover_employee_name
         FROM leave_request lr
         JOIN employee e ON e.id = lr.employee_id
         JOIN person p ON p.id = e.person_id
         JOIN leave_type lt ON lt.id = lr.leave_type_id
         LEFT JOIN employee re ON re.id = lr.responsible_employee_id
         LEFT JOIN person rp ON rp.id = re.person_id
         LEFT JOIN employee he ON he.id = lr.handover_to
         LEFT JOIN person hp ON hp.id = he.person_id
         WHERE lr.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'LEAVE_REQUEST_NOT_FOUND', message: 'Leave request not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createLeaveRequest(dto: CreateLeaveRequestDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const empCheck = await query(`SELECT id FROM employee WHERE id = $1`, [Number(dto.employee_id)]);
      if (empCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'EMPLOYEE_NOT_FOUND', message: 'Employee not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const ltCheck = await query(`SELECT id FROM leave_type WHERE id = $1`, [Number(dto.leave_type_id)]);
      if (ltCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'LEAVE_TYPE_NOT_FOUND', message: 'Leave type not found' },
          HttpStatus.NOT_FOUND
        );
      }

      const respId = dto.responsible_employee_id ? Number(dto.responsible_employee_id) : null;
      const handoverId = dto.handover_to ? Number(dto.handover_to) : respId;

      if (respId) {
        const rCheck = await query(`SELECT id FROM employee WHERE id = $1`, [respId]);
        if (rCheck.rows.length === 0) {
          throw new HttpException(
            {
              title: 'Not Found',
              code: 'RESPONSIBLE_EMPLOYEE_NOT_FOUND',
              message: 'Alternate responsible employee not found',
            },
            HttpStatus.NOT_FOUND
          );
        }
      }

      const ins = await query(
        `INSERT INTO leave_request (
           employee_id, leave_type_id, from_date, to_date, half_day, reason,
           handover_to, status, responsible_employee_id, responsible_status
         )
         VALUES ($1, $2, $3::date, $4::date, COALESCE($5, false), $6, $7, 'pending', $8, $9)
         RETURNING *`,
        [
          Number(dto.employee_id),
          Number(dto.leave_type_id),
          dto.from_date,
          dto.to_date,
          dto.half_day ?? false,
          dto.reason ?? null,
          handoverId,
          respId,
          respId ? 'pending' : null,
        ]
      );
      const leave = ins.rows[0];

      const wfInstId = await this.ensureWorkflowInstance(
        query,
        'leave_request',
        'Staff Leave Approval',
        leave.id
      );
      const upd = await query(
        `UPDATE leave_request SET workflow_instance_id = $1 WHERE id = $2 RETURNING *`,
        [wfInstId, leave.id]
      );
      return upd.rows[0];
    });
  }

  async updateLeaveRequest(id: string, dto: UpdateLeaveRequestDto) {
    await this.getLeaveRequest(id);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE leave_request
         SET leave_type_id = COALESCE($1, leave_type_id),
             from_date = COALESCE($2::date, from_date),
             to_date = COALESCE($3::date, to_date),
             half_day = COALESCE($4, half_day),
             reason = COALESCE($5, reason),
             handover_to = CASE WHEN $6::boolean THEN $7 ELSE handover_to END,
             responsible_employee_id = CASE WHEN $8::boolean THEN $9 ELSE responsible_employee_id END
         WHERE id = $10
         RETURNING *`,
        [
          dto.leave_type_id !== undefined ? Number(dto.leave_type_id) : null,
          dto.from_date ?? null,
          dto.to_date ?? null,
          dto.half_day ?? null,
          dto.reason ?? null,
          dto.handover_to !== undefined,
          dto.handover_to ? Number(dto.handover_to) : null,
          dto.responsible_employee_id !== undefined,
          dto.responsible_employee_id ? Number(dto.responsible_employee_id) : null,
          id,
        ]
      );
      return res.rows[0];
    });
  }

  async approveLeaveRequest(id: string, actorUserId?: string, remark?: string) {
    const existing = await this.getLeaveRequest(id);
    return this.tenantDb.execute(async ({ query }) => {
      await this.recordWorkflowDecision(
        query,
        'leave_request',
        Number(existing.id),
        'approved',
        actorUserId,
        remark
      );
      const res = await query(
        `UPDATE leave_request SET status = 'approved' WHERE id = $1 RETURNING *`,
        [existing.id]
      );
      return res.rows[0];
    });
  }

  async rejectLeaveRequest(id: string, actorUserId?: string, remark?: string) {
    const existing = await this.getLeaveRequest(id);
    return this.tenantDb.execute(async ({ query }) => {
      await this.recordWorkflowDecision(
        query,
        'leave_request',
        Number(existing.id),
        'rejected',
        actorUserId,
        remark
      );
      const res = await query(
        `UPDATE leave_request SET status = 'rejected' WHERE id = $1 RETURNING *`,
        [existing.id]
      );
      return res.rows[0];
    });
  }

  async respondAlternateLeave(id: string, dto: RespondAlternateLeaveDto) {
    const existing = await this.getLeaveRequest(id);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE leave_request SET responsible_status = $1 WHERE id = $2 RETURNING *`,
        [dto.decision, existing.id]
      );
      return res.rows[0];
    });
  }

  async cancelLeaveRequest(id: string) {
    const existing = await this.getLeaveRequest(id);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE leave_request SET status = 'cancelled', cancelled_at = now() WHERE id = $1 RETURNING *`,
        [existing.id]
      );
      return res.rows[0];
    });
  }

  async deleteLeaveRequest(id: string) {
    const existing = await this.getLeaveRequest(id);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM leave_request WHERE id = $1`, [existing.id]);
      return { success: true, id: existing.id };
    });
  }

  async exportLeaveRequests(
    params: { search?: string; status?: string; onLeaveToday?: boolean },
    actorUserId?: string
  ) {
    const list = await this.listLeaveRequests({ ...params, page: 1, limit: 1000 });
    await this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      await query(
        `INSERT INTO export_job (module_code, report_code, format, filters, status, created_by)
         VALUES ('workspace', 'leave_requests', 'csv', $1::jsonb, 'done', $2)`,
        [JSON.stringify(params || {}), actorExists ? Number(actorUserId) : null]
      );
    });
    return list.data;
  }

  async importLeaveRequests(rows: Record<string, any>[], actorUserId?: string) {
    const errors: Array<{ row: number; error: string }> = [];
    let imported = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 1;
      const empCode = String(row.employee_code || '').trim();
      const ltCode = String(row.leave_type_code || '').trim();
      const fromDate = String(row.from_date || '').trim();
      const toDate = String(row.to_date || '').trim();
      const respCode = row.responsible_employee_code
        ? String(row.responsible_employee_code).trim()
        : '';

      if (!empCode || !ltCode || !fromDate || !toDate) {
        errors.push({
          row: rowNum,
          error: 'employee_code, leave_type_code, from_date, and to_date are required',
        });
        continue;
      }

      try {
        const resolved = await this.tenantDb.execute(async ({ query }) => {
          const eRes = await query(`SELECT id FROM employee WHERE employee_code = $1 LIMIT 1`, [
            empCode,
          ]);
          if (eRes.rows.length === 0) throw new Error(`Employee '${empCode}' not found`);
          const ltRes = await query(`SELECT id FROM leave_type WHERE code = $1 LIMIT 1`, [ltCode]);
          if (ltRes.rows.length === 0) throw new Error(`Leave type '${ltCode}' not found`);
          let respId: number | null = null;
          if (respCode) {
            const rRes = await query(`SELECT id FROM employee WHERE employee_code = $1 LIMIT 1`, [
              respCode,
            ]);
            if (rRes.rows.length === 0) {
              throw new Error(`Alternate responsible employee '${respCode}' not found`);
            }
            respId = rRes.rows[0].id;
          }
          return { empId: eRes.rows[0].id, ltId: ltRes.rows[0].id, respId };
        });

        await this.createLeaveRequest({
          employee_id: resolved.empId,
          leave_type_id: resolved.ltId,
          from_date: fromDate,
          to_date: toDate,
          reason: row.reason ? String(row.reason) : undefined,
          responsible_employee_id: resolved.respId,
        });
        imported++;
      } catch (err: any) {
        errors.push({ row: rowNum, error: err?.response?.message || err?.message || 'Import error' });
      }
    }

    const jobId = await this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      const status = errors.length > 0 && imported === 0 ? 'failed' : 'done';
      const jobRes = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
         VALUES ('workspace', 'leave_request', 'insert', $1, $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id`,
        [status, rows.length, imported, errors.length, JSON.stringify(errors), actorExists ? Number(actorUserId) : null]
      );
      return jobRes.rows[0].id;
    });

    return { jobId, totalRows: rows.length, imported, errorRows: errors.length, errors };
  }

  // =========================================================================
  // 7. ACTIVITY POINTS & LEADERBOARD (activity_point)
  // =========================================================================

  async getLeaderboard(personType?: 'all' | 'student' | 'employee', limit = 20) {
    return this.tenantDb.execute(async ({ query }) => {
      const pType = personType && personType !== 'all' ? personType : null;
      const res = await query(
        `SELECT p.id AS person_id,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS full_name,
                CASE
                  WHEN e.id IS NOT NULL THEN 'employee'
                  WHEN s.id IS NOT NULL THEN 'student'
                  ELSE 'member'
                END AS person_type,
                COALESCE(e.employee_code, s.admission_no, '') AS identifier_code,
                SUM(ap.points)::int AS total_points,
                COUNT(ap.id)::int AS activities_count,
                MAX(ap.earned_at) AS last_earned_at
         FROM activity_point ap
         JOIN person p ON p.id = ap.person_id
         LEFT JOIN employee e ON e.person_id = p.id
         LEFT JOIN student s ON s.person_id = p.id
         WHERE (
           $1::text IS NULL
           OR ($1 = 'employee' AND e.id IS NOT NULL)
           OR ($1 = 'student' AND s.id IS NOT NULL)
         )
         GROUP BY p.id, p.first_name, p.last_name, e.id, e.employee_code, s.id, s.admission_no
         ORDER BY total_points DESC, p.id ASC
         LIMIT $2`,
        [pType, limit]
      );
      return res.rows.map((r: any, idx: number) => ({ rank: idx + 1, ...r }));
    });
  }

  async listActivityPoints(params: {
    search?: string;
    source?: string;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    limit?: number;
  }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? params.limit : 20;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      earned_at: 'ap.earned_at',
      points: 'ap.points',
      source: 'ap.source',
    };
    const sortCol = allowedSort[params.sortBy || 'earned_at'] || 'ap.earned_at';
    const sortDir = params.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const sourceParam = params.source && params.source !== 'all' ? params.source : null;

    return this.tenantDb.execute(async ({ query }) => {
      const countRes = await query(
        `SELECT COUNT(*)
         FROM activity_point ap
         JOIN person p ON p.id = ap.person_id
         WHERE ($1::text IS NULL OR ap.source = $1)
           AND ($2::text IS NULL OR p.first_name ILIKE '%' || $2 || '%' OR COALESCE(p.last_name, '') ILIKE '%' || $2 || '%' OR ap.source ILIKE '%' || $2 || '%')`,
        [sourceParam, params.search || null]
      );
      const total = Number(countRes.rows[0]?.count || 0);

      const res = await query(
        `SELECT ap.id, ap.institution_id, ap.person_id, ap.source, ap.source_id,
                ap.points, ap.earned_at,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS person_name,
                p.email AS person_email,
                COALESCE(e.employee_code, s.admission_no, '') AS identifier_code
         FROM activity_point ap
         JOIN person p ON p.id = ap.person_id
         LEFT JOIN employee e ON e.person_id = p.id
         LEFT JOIN student s ON s.person_id = p.id
         WHERE ($1::text IS NULL OR ap.source = $1)
           AND ($2::text IS NULL OR p.first_name ILIKE '%' || $2 || '%' OR COALESCE(p.last_name, '') ILIKE '%' || $2 || '%' OR ap.source ILIKE '%' || $2 || '%')
         ORDER BY ${sortCol} ${sortDir}, ap.id DESC
         LIMIT $3 OFFSET $4`,
        [sourceParam, params.search || null, limit, offset]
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

  async getActivityPoint(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT ap.*, p.first_name || ' ' || COALESCE(p.last_name, '') AS person_name
         FROM activity_point ap
         JOIN person p ON p.id = ap.person_id
         WHERE ap.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'ACTIVITY_POINT_NOT_FOUND', message: 'Activity point record not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createActivityPoint(dto: CreateActivityPointDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const pCheck = await query(`SELECT id FROM person WHERE id = $1`, [Number(dto.person_id)]);
      if (pCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'PERSON_NOT_FOUND', message: 'Person not found in this college' },
          HttpStatus.NOT_FOUND
        );
      }
      const res = await query(
        `INSERT INTO activity_point (person_id, source, source_id, points)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [
          Number(dto.person_id),
          dto.source.trim(),
          dto.source_id ? Number(dto.source_id) : null,
          Number(dto.points),
        ]
      );
      return res.rows[0];
    });
  }

  async updateActivityPoint(id: string, dto: UpdateActivityPointDto) {
    await this.getActivityPoint(id);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE activity_point
         SET source = COALESCE($1, source),
             points = COALESCE($2, points)
         WHERE id = $3
         RETURNING *`,
        [dto.source ? dto.source.trim() : null, dto.points ?? null, id]
      );
      return res.rows[0];
    });
  }

  async deleteActivityPoint(id: string) {
    const existing = await this.getActivityPoint(id);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM activity_point WHERE id = $1`, [existing.id]);
      return { success: true, id: existing.id };
    });
  }

  async exportActivityPoints(
    params: { search?: string; source?: string },
    actorUserId?: string
  ) {
    const list = await this.listActivityPoints({ ...params, page: 1, limit: 1000 });
    await this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      await query(
        `INSERT INTO export_job (module_code, report_code, format, filters, status, created_by)
         VALUES ('workspace', 'activity_points', 'csv', $1::jsonb, 'done', $2)`,
        [JSON.stringify(params || {}), actorExists ? Number(actorUserId) : null]
      );
    });
    return list.data;
  }

  async importActivityPoints(rows: Record<string, any>[], actorUserId?: string) {
    const errors: Array<{ row: number; error: string }> = [];
    let imported = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 1;
      const email = String(row.person_email || '').trim();
      const source = String(row.source || '').trim();
      const pts = Number(row.points);

      if ((!email && !row.person_id) || !source || !Number.isInteger(pts)) {
        errors.push({
          row: rowNum,
          error: 'person_email (or person_id), source, and integer points are required',
        });
        continue;
      }

      try {
        const personId = await this.tenantDb.execute(async ({ query }) => {
          if (row.person_id) {
            const p = await query(`SELECT id FROM person WHERE id = $1`, [Number(row.person_id)]);
            if (p.rows.length === 0) throw new Error(`Person '${row.person_id}' not found`);
            return p.rows[0].id;
          }
          const p = await query(`SELECT id FROM person WHERE lower(email) = lower($1) LIMIT 1`, [
            email,
          ]);
          if (p.rows.length === 0) throw new Error(`Person with email '${email}' not found`);
          return p.rows[0].id;
        });

        await this.createActivityPoint({ person_id: personId, source, points: pts });
        imported++;
      } catch (err: any) {
        errors.push({ row: rowNum, error: err?.response?.message || err?.message || 'Import error' });
      }
    }

    const jobId = await this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      const status = errors.length > 0 && imported === 0 ? 'failed' : 'done';
      const jobRes = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
         VALUES ('workspace', 'activity_point', 'insert', $1, $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id`,
        [status, rows.length, imported, errors.length, JSON.stringify(errors), actorExists ? Number(actorUserId) : null]
      );
      return jobRes.rows[0].id;
    });

    return { jobId, totalRows: rows.length, imported, errorRows: errors.length, errors };
  }

  // =========================================================================
  // 8. INSTITUTION PROFILE (VISION & MISSION) UNDER WORKSPACE
  // =========================================================================

  async getInstitutionProfile() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT i.id AS institution_id, i.code, i.name, i.type, i.affiliation,
                ip.short_name, ip.institute_code, ip.vision, ip.mission,
                ip.phone, ip.email, ip.website, ip.logo_file_id, ip.banner_file_id,
                ip.established_year, ip.extra
         FROM institution i
         LEFT JOIN institution_profile ip ON ip.institution_id = i.id
         LIMIT 1`
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'INSTITUTION_NOT_FOUND', message: 'Institution not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async upsertInstitutionProfile(dto: UpdateWorkspaceInstitutionProfileDto) {
    await this.tenantDb.execute(async ({ query }) => {
      await query(
        `INSERT INTO institution_profile (
           short_name, institute_code, vision, mission, phone, email, website, established_year
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (institution_id) DO UPDATE SET
           short_name = COALESCE($1, institution_profile.short_name),
           institute_code = COALESCE($2, institution_profile.institute_code),
           vision = COALESCE($3, institution_profile.vision),
           mission = COALESCE($4, institution_profile.mission),
           phone = COALESCE($5, institution_profile.phone),
           email = COALESCE($6, institution_profile.email),
           website = COALESCE($7, institution_profile.website),
           established_year = COALESCE($8, institution_profile.established_year)`,
        [
          dto.short_name ?? null,
          dto.institute_code ?? null,
          dto.vision ?? null,
          dto.mission ?? null,
          dto.phone ?? null,
          dto.email ?? null,
          dto.website ?? null,
          dto.established_year ?? null,
        ]
      );
    });
    return this.getInstitutionProfile();
  }

  async clearVisionMission() {
    await this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE institution_profile SET vision = NULL, mission = NULL`);
    });
    return this.getInstitutionProfile();
  }

  async exportInstitutionProfile(actorUserId?: string) {
    const profile = await this.getInstitutionProfile();
    await this.tenantDb.execute(async ({ query }) => {
      const actorExists = actorUserId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(actorUserId)])).rows.length > 0
        : false;
      await query(
        `INSERT INTO export_job (module_code, report_code, format, filters, status, created_by)
         VALUES ('workspace', 'institution_profile_vision_mission', 'csv', '{}'::jsonb, 'done', $1)`,
        [actorExists ? Number(actorUserId) : null]
      );
    });
    return profile;
  }

  // =========================================================================
  // 9. PRODUCT DOCUMENTATION & CONTACT US (support_ticket)
  // =========================================================================

  async getProductHelp(user: any) {
    const accessible = await this.getAccessibleSourceModules(user);
    const docs = [
      {
        id: 'doc-summary',
        module_code: 'workspace',
        title: 'Summary Page & Daily Campus Briefing',
        summary:
          'Review notifications, profile completion, weekly birthdays & anniversaries, notices, events, lectures, and staff leave handovers from one screen.',
        link: '/workspace/summary',
      },
      {
        id: 'doc-lectures',
        module_code: 'timetable',
        title: 'Managing Today’s Lectures & Attendance',
        summary:
          'View scheduled class sessions, launch online links, and mark completed sessions directly from your daily timetable.',
        link: '/workspace/summary',
      },
      {
        id: 'doc-leave-alternate',
        module_code: 'leave',
        title: 'Staff Leave & Alternate Responsible Handover',
        summary:
          'Assign an alternate responsible colleague when applying for leave and track acceptance status on the Summary Page.',
        link: '/workspace/summary',
      },
      {
        id: 'doc-fees-collection',
        module_code: 'fees',
        title: 'Daily Fee Collection & Razorpay Reconciliation',
        summary:
          'Monitor real-time INR collections by mode (UPI, Netbanking, Card, Cash, Bank Challan) with exact decimal totals and PDF export.',
        link: '/workspace/summary',
      },
      {
        id: 'doc-settings',
        module_code: 'institute_settings',
        title: 'Institute Profile, Vision & Mission & Letterheads',
        summary:
          'Maintain AISHE code, Vision & Mission statements, departments, programs, and official printable headers.',
        link: '/institute-settings',
      },
    ].filter((d) => accessible.has(d.module_code) || d.module_code === 'workspace');

    return this.tenantDb.execute(async ({ query }) => {
      const profRes = await query(
        `SELECT i.name, ip.phone, ip.email, ip.website
         FROM institution i
         LEFT JOIN institution_profile ip ON ip.institution_id = i.id
         LIMIT 1`
      );
      const prof = profRes.rows[0] || {};
      const userId = Number(user?.userId || 0);
      const ticketsRes = await query(
        `SELECT id, module, subject, body, kind, status, created_at
         FROM support_ticket
         WHERE ($1::boolean OR raised_by = $2)
         ORDER BY created_at DESC
         LIMIT 10`,
        [this.isAdminUser(user), userId]
      );

      return {
        documentation: docs,
        contactUs: {
          institutionName: prof.name || 'Campus ERP Helpdesk',
          helpdeskEmail: prof.email || 'support@campus-erp.in',
          helpdeskPhone: prof.phone || '+91 80 4000 1000',
          website: prof.website || '',
          supportHours: 'Monday to Saturday, 08:30 – 18:30 IST',
          recentTickets: ticketsRes.rows,
        },
      };
    });
  }

  async createContactSupportTicket(user: any, dto: CreateContactSupportDto) {
    const userId = Number(user?.userId || 0);
    return this.tenantDb.execute(async ({ query }) => {
      const userCheck = await query(`SELECT id FROM app_user WHERE id = $1`, [userId]);
      if (userCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'USER_NOT_FOUND', message: 'Current user not found' },
          HttpStatus.NOT_FOUND
        );
      }

      const res = await query(
        `INSERT INTO support_ticket (raised_by, module, subject, body, kind, status)
         VALUES ($1, $2, $3, $4, $5, 'open')
         RETURNING id, module, subject, body, kind, status, created_at`,
        [
          userId,
          dto.module || 'workspace',
          dto.subject.trim(),
          dto.body.trim(),
          dto.kind || 'question',
        ]
      );
      return res.rows[0];
    });
  }

  // =========================================================================
  // 10. DAILY COLLECTION REPORT – FEES MODULE (payment, NUMERIC(12,2))
  // =========================================================================

  async getDailyCollectionReport(user: any, onDate?: string, skipThrow = false) {
    const accessible = await this.getAccessibleSourceModules(user);
    if (!accessible.has('fees')) {
      if (skipThrow) return null;
      throw new HttpException(
        {
          title: 'Access Denied',
          code: 'SOURCE_MODULE_INACCESSIBLE',
          message: 'Daily Collection Report requires access to an enabled fees module.',
        },
        HttpStatus.FORBIDDEN
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const dateExpr = onDate ? `$1::date` : `(now() AT TIME ZONE 'Asia/Kolkata')::date`;
      const dateParams = onDate ? [onDate] : [];

      const totalsRes = await query(
        `SELECT
           (${dateExpr})::text AS report_date,
           COALESCE(SUM(amount) FILTER (WHERE amount > 0), 0)::numeric(12,2)::text AS gross_collected,
           COALESCE(ABS(SUM(amount) FILTER (WHERE amount < 0)), 0)::numeric(12,2)::text AS refunds_total,
           COALESCE(SUM(amount), 0)::numeric(12,2)::text AS net_collected,
           COUNT(*)::int AS receipt_count
         FROM payment
         WHERE (paid_at AT TIME ZONE 'Asia/Kolkata')::date = ${dateExpr}`,
        dateParams
      );

      const byModeRes = await query(
        `SELECT mode,
                COUNT(*)::int AS count,
                COALESCE(SUM(amount), 0)::numeric(12,2)::text AS total_amount
         FROM payment
         WHERE (paid_at AT TIME ZONE 'Asia/Kolkata')::date = ${dateExpr}
         GROUP BY mode
         ORDER BY SUM(amount) DESC`,
        dateParams
      );

      const receiptsRes = await query(
        `SELECT pay.id, pay.receipt_no, pay.amount::numeric(12,2)::text AS amount,
                pay.mode, pay.gateway_ref, pay.paid_at,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS payer_name,
                s.admission_no
         FROM payment pay
         LEFT JOIN person p ON p.id = pay.payer_person_id
         LEFT JOIN student s ON s.person_id = p.id
         WHERE (pay.paid_at AT TIME ZONE 'Asia/Kolkata')::date = ${dateExpr}
         ORDER BY pay.paid_at DESC, pay.id DESC
         LIMIT 50`,
        dateParams
      );

      const t = totalsRes.rows[0];
      return {
        reportDate: t.report_date,
        grossCollected: t.gross_collected,
        refundsTotal: t.refunds_total,
        netCollected: t.net_collected,
        receiptCount: t.receipt_count,
        byMode: byModeRes.rows,
        receipts: receiptsRes.rows,
      };
    });
  }

  async exportDailyCollectionReport(user: any, onDate?: string) {
    const report = await this.getDailyCollectionReport(user, onDate, false);
    await this.tenantDb.execute(async ({ query }) => {
      const actorExists = user?.userId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(user.userId)])).rows.length > 0
        : false;
      await query(
        `INSERT INTO export_job (module_code, report_code, format, filters, status, created_by)
         VALUES ('workspace', 'daily_fee_collection', 'csv', $1::jsonb, 'done', $2)`,
        [JSON.stringify({ onDate: onDate || 'today' }), actorExists ? Number(user.userId) : null]
      );
    });
    return report!;
  }

  // =========================================================================
  // 11. SUMMARY REPORT PRINT TEMPLATE & WORKER PDF (document_template)
  // =========================================================================

  async getSummaryReportTemplate(user: any, onDate?: string) {
    const summary = await this.getSummaryDashboard(user, { collectionDate: onDate });

    return this.tenantDb.execute(async ({ query }) => {
      let tmplRes = await query(
        `SELECT id, name, kind, page_size, orientation, body_html, layout, parameters, is_default, is_active
         FROM document_template
         WHERE module_code = 'workspace' AND kind = 'other'
         ORDER BY id ASC
         LIMIT 1`
      );

      if (tmplRes.rows.length === 0) {
        tmplRes = await query(
          `INSERT INTO document_template (
             module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
           )
           VALUES (
             'workspace', 'other', 'Daily Campus Summary & Fee Collection Report',
             'A4', 'portrait',
             '<div class="summary-report"><h2>Daily Campus Summary & Fee Collection Report</h2><p>Report Date: {{report_date}}</p>{{summary_html}}</div>',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Daily Operational Summary</p></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Generated by Campus ERP</footer>'
             ),
             false,
             ARRAY['institute_name', 'institute_code', 'report_date', 'summary_html']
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
      const reportDate = summary.overview.todayIst;

      const feeLine = summary.widgets.dailyCollectionReport
        ? `<p><strong>Daily Fee Collection (Net):</strong> INR ${summary.widgets.dailyCollectionReport.netCollected} (${summary.widgets.dailyCollectionReport.receiptCount} receipt(s))</p>`
        : '';

      const summaryHtml = `
        <ul>
          <li><strong>Active Notices:</strong> ${summary.overview.counts.activeNotices}</li>
          <li><strong>Upcoming Events:</strong> ${summary.overview.counts.upcomingEvents}</li>
          <li><strong>Today's Lectures (Signed-In Faculty):</strong> ${summary.overview.counts.todaysLectures}</li>
          <li><strong>Employees on Leave Today:</strong> ${summary.overview.counts.staffOnLeaveToday}</li>
        </ul>
        ${feeLine}
      `;

      const merge = (raw: string) =>
        (raw || '')
          .replace(/\{\{institute_name\}\}/g, inst.name || '')
          .replace(/\{\{institute_code\}\}/g, inst.institute_code || '')
          .replace(/\{\{report_date\}\}/g, reportDate)
          .replace(/\{\{summary_html\}\}/g, summaryHtml);

      const headerHtml = merge(template.layout?.header_html || '');
      const bodyHtml = merge(template.body_html || '{{summary_html}}');
      const footerHtml = merge(template.layout?.footer_html || '');

      return {
        template,
        reportDate,
        renderedHtml: `<div style="font-family:'Public Sans',sans-serif;padding:24px;color:#22272B;">${headerHtml}${bodyHtml}${footerHtml}</div>`,
      };
    });
  }

  async updateSummaryReportTemplate(user: any, dto: UpdateWorkspaceTemplateDto) {
    const current = await this.getSummaryReportTemplate(user);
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
    return this.getSummaryReportTemplate(user);
  }

  async renderSummaryReportPdf(user: any, onDate?: string) {
    const tmpl = await this.getSummaryReportTemplate(user, onDate);
    const exportJobId = await this.tenantDb.execute(async ({ query }) => {
      const actorExists = user?.userId
        ? (await query(`SELECT id FROM app_user WHERE id = $1`, [Number(user.userId)])).rows.length > 0
        : false;
      const res = await query(
        `INSERT INTO export_job (module_code, report_code, format, filters, status, created_by)
         VALUES ('workspace', 'summary_daily_report_pdf', 'pdf', $1::jsonb, 'queued', $2)
         RETURNING id`,
        [JSON.stringify({ onDate: onDate || 'today' }), actorExists ? Number(user.userId) : null]
      );
      return res.rows[0].id;
    });

    return {
      status: 'queued',
      jobId: `pdf_summary_report_${exportJobId}_${Date.now()}`,
      exportJobId,
      templateId: tmpl.template.id,
      templateName: tmpl.template.name,
      reportDate: tmpl.reportDate,
      renderedHtml: tmpl.renderedHtml,
      pdfUrl: `/api/v1/workspace/templates/summary-report`,
    };
  }
}
