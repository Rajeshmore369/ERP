import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { MODULE_KEY } from '../decorators/require-module.decorator.js';
import { withTenantTransaction } from '@campus-erp/db';

@Injectable()
export class ModuleEnabledGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const moduleCode = this.reflector.getAllAndOverride<string>(MODULE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!moduleCode) {
      return true;
    }

    const req = context.switchToHttp().getRequest();
    const institutionId = req.tenant?.institutionId;
    const user = req.user;

    if (!institutionId) {
      return true;
    }

    // 1. Check if module is enabled for this institution (tenant_module or is_core, plus institution_types)
    // 2. Check if user has module access (role permission or user_module_access) and is not locked
    const accessCheck = await withTenantTransaction(institutionId, async ({ query }) => {
      const catCheck = await query(
        `SELECT mc.is_core, mc.institution_types, i.type AS institution_type
         FROM module_catalog mc
         CROSS JOIN institution i
         WHERE mc.code = $1 AND i.id = $2`,
        [moduleCode, institutionId]
      );
      if (catCheck.rows.length > 0) {
        const { institution_types, institution_type } = catCheck.rows[0];
        if (institution_types && !institution_types.includes(institution_type)) {
          return {
            allowed: false,
            code: 'MODULE_DISABLED',
            message: `Module '${moduleCode}' is not available for institution type '${institution_type}'`,
          };
        }
      }

      const res = await query(
        `SELECT enabled, expires_on FROM tenant_module
         WHERE institution_id = $1 AND module_code = $2`,
        [institutionId, moduleCode]
      );

      let moduleEnabled = false;
      if (res.rows.length === 0) {
        moduleEnabled = catCheck.rows.length > 0 && catCheck.rows[0].is_core === true;
      } else {
        const row = res.rows[0];
        moduleEnabled = row.enabled && (!row.expires_on || new Date(row.expires_on) >= new Date());
      }

      if (!moduleEnabled) {
        return { allowed: false, code: 'MODULE_DISABLED', message: `Module '${moduleCode}' is not enabled for this institution` };
      }

      if (!user || user.isPlatformOperator) {
        return { allowed: true };
      }

      const isCollegeAdmin = user.roles && (user.roles.includes('College admin') || user.roles.includes('superadmin'));
      if (isCollegeAdmin) {
        return { allowed: true };
      }

      // Check active module lock for this user
      if (user.userId) {
        const lockRes = await query(
          `SELECT id, reason FROM access_lock
           WHERE institution_id = $1 AND user_id = $2 AND (module_code = $3 OR module_code IS NULL) AND unlocked_at IS NULL
           LIMIT 1`,
          [institutionId, user.userId, moduleCode]
        );
        if (lockRes.rows.length > 0) {
          return {
            allowed: false,
            code: 'MODULE_LOCKED',
            message: lockRes.rows[0].reason || `Access to module '${moduleCode}' is locked for this user`,
          };
        }
      }

      // Check role permissions
      const userPermissions: string[] = user.permissions || [];
      const hasRolePermission = userPermissions.some(
        (p) => p === '*' || p === `${moduleCode}.*` || p.startsWith(`${moduleCode}.`)
      );
      if (hasRolePermission) {
        return { allowed: true };
      }

      // Check explicit user_module_access grant
      if (user.userId) {
        const umaRes = await query(
          `SELECT 1 FROM user_module_access
           WHERE institution_id = $1 AND user_id = $2 AND module_code = $3`,
          [institutionId, user.userId, moduleCode]
        );
        if (umaRes.rows.length > 0) {
          return { allowed: true };
        }
      }

      return {
        allowed: false,
        code: 'MODULE_ACCESS_DENIED',
        message: `User does not have access to module '${moduleCode}'`,
      };
    });

    if (!accessCheck.allowed) {
      throw new HttpException(
        {
          title: accessCheck.code === 'MODULE_DISABLED' ? 'Module Disabled' : 'Access Denied',
          code: accessCheck.code,
          message: accessCheck.message,
        },
        HttpStatus.FORBIDDEN
      );
    }

    return true;
  }
}
