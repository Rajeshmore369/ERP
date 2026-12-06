import { Injectable, NestMiddleware, HttpException, HttpStatus } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { resolveTenantHost } from '@campus-erp/db';

export interface TenantRequest extends Request {
  tenant?: {
    institutionId: string;
    institutionType: string;
    institutionStatus: string;
  };
}

@Injectable()
export class TenantResolutionMiddleware implements NestMiddleware {
  async use(req: TenantRequest, res: Response, next: NextFunction) {
    const path = req.path;

    // Platform endpoints and health checks bypass tenant requirement
    if (
      path.includes('/platform') ||
      path === '/health' ||
      path === '/' ||
      path.startsWith('/api/v1/platform')
    ) {
      return next();
    }

    const hostHeader = (req.headers['x-tenant-domain'] || req.headers.host || '') as string;
    if (!hostHeader) {
      throw new HttpException(
        { title: 'Tenant Not Specified', code: 'TENANT_HEADER_MISSING', message: 'Missing Host or x-tenant-domain header' },
        HttpStatus.BAD_REQUEST
      );
    }

    const tenant = await resolveTenantHost(hostHeader);
    if (!tenant) {
      throw new HttpException(
        { title: 'Tenant Not Found', code: 'TENANT_NOT_FOUND', message: `No active institution mapped to hostname '${hostHeader}'` },
        HttpStatus.NOT_FOUND
      );
    }

    if (tenant.institutionStatus !== 'active') {
      throw new HttpException(
        { title: 'Tenant Suspended', code: 'TENANT_SUSPENDED', message: 'Institution account is currently suspended' },
        HttpStatus.FORBIDDEN
      );
    }

    req.tenant = tenant;
    next();
  }
}
