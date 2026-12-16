import { Injectable } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';

export interface NavigationModuleItem {
  code: string;
  name: string;
  suite: string;
  path: string;
}

export interface NavigationSuiteGroup {
  suite: string;
  label: string;
  modules: NavigationModuleItem[];
}

const SUITE_LABELS: Record<string, string> = {
  platform: 'Core & Setup',
  academics: 'Academics & Learning',
  administration: 'Administration & Finance',
  quality: 'Quality & Governance',
  engagement: 'Student & Campus Life',
};

@Injectable()
export class NavigationService {
  constructor(private tenantDb: TenantDbService) {}

  async getUserNavigation(institutionId: string, user: any): Promise<{ suites: NavigationSuiteGroup[] }> {
    return this.tenantDb.execute(async ({ query }) => {
      // Find modules enabled for this college (and compatible with institution.type)
      const modulesRes = await query(
        `SELECT mc.code, mc.name, mc.suite, mc.is_core
         FROM module_catalog mc
         JOIN institution i ON i.id = $1
         LEFT JOIN tenant_module tm ON tm.module_code = mc.code AND tm.institution_id = $1
         WHERE (mc.institution_types IS NULL OR i.type = ANY(mc.institution_types))
           AND (mc.is_core = true OR (tm.enabled = true AND (tm.expires_on IS NULL OR tm.expires_on > now())))
         ORDER BY mc.suite, mc.name`,
        [institutionId]
      );

      const isCollegeAdmin = user.roles && (user.roles.includes('College admin') || user.roles.includes('superadmin'));
      const userPermissions: string[] = user.permissions || [];

      // Fetch user_module_access grants & active access_locks for this user
      let grantedModules = new Set<string>();
      let lockedModules = new Set<string>();
      let wholeLoginLocked = false;

      if (user.userId && !user.isPlatformOperator) {
        const umaRes = await query(
          `SELECT module_code FROM user_module_access WHERE institution_id = $1 AND user_id = $2`,
          [institutionId, user.userId]
        );
        grantedModules = new Set(umaRes.rows.map((r: any) => r.module_code));

        const lockRes = await query(
          `SELECT module_code FROM access_lock
           WHERE institution_id = $1 AND user_id = $2 AND unlocked_at IS NULL`,
          [institutionId, user.userId]
        );
        for (const l of lockRes.rows) {
          if (l.module_code === null) {
            wholeLoginLocked = true;
          } else {
            lockedModules.add(l.module_code);
          }
        }
      }

      const availableModules: NavigationModuleItem[] = [];

      if (!wholeLoginLocked) {
        for (const m of modulesRes.rows) {
          if (lockedModules.has(m.code)) {
            continue;
          }

          // User can open a module only if college has it on AND user has role permission or user_module_access
          const hasAccess =
            isCollegeAdmin ||
            user.isPlatformOperator ||
            grantedModules.has(m.code) ||
            userPermissions.some((p) => p === '*' || p === `${m.code}.*` || p.startsWith(`${m.code}.`));

          if (hasAccess) {
            availableModules.push({
              code: m.code,
              name: m.name,
              suite: m.suite,
              path: `/${m.code.replace(/_/g, '-')}`,
            });
          }
        }
      }

      // Group by suite
      const suiteMap = new Map<string, NavigationModuleItem[]>();
      for (const m of availableModules) {
        if (!suiteMap.has(m.suite)) {
          suiteMap.set(m.suite, []);
        }
        suiteMap.get(m.suite)!.push(m);
      }

      const suites: NavigationSuiteGroup[] = [];
      const suiteOrder = ['platform', 'academics', 'administration', 'quality', 'engagement'];

      for (const s of suiteOrder) {
        if (suiteMap.has(s) && suiteMap.get(s)!.length > 0) {
          suites.push({
            suite: s,
            label: SUITE_LABELS[s] || s,
            modules: suiteMap.get(s)!,
          });
        }
      }

      return { suites };
    });
  }
}
