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

    if (!institutionId) {
      return true;
    }

    // Check if module is enabled for this institution
    const isEnabled = await withTenantTransaction(institutionId, async ({ query }) => {
      const res = await query(
        `SELECT enabled, expires_on FROM tenant_module
         WHERE institution_id = $1 AND module_code = $2`,
        [institutionId, moduleCode]
      );

      if (res.rows.length === 0) {
        // Check if module is core in module_catalog
        const catRes = await query(
          'SELECT is_core FROM module_catalog WHERE code = $1',
          [moduleCode]
        );
        return catRes.rows.length > 0 && catRes.rows[0].is_core === true;
      }

      const row = res.rows[0];
      if (!row.enabled) return false;
      if (row.expires_on && new Date(row.expires_on) < new Date()) return false;
      return true;
    });

    if (!isEnabled) {
      throw new HttpException(
        {
          title: 'Module Disabled',
          code: 'MODULE_DISABLED',
          message: `Module '${moduleCode}' is not enabled for this institution`,
        },
        HttpStatus.FORBIDDEN
      );
    }

    return true;
  }
}
