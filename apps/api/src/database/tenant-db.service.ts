import { Injectable, Scope, Inject } from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { TenantRequest } from '../common/middleware/tenant-resolution.middleware.js';
import { withTenantTransaction, TenantContext, DbRow } from '@campus-erp/db';

@Injectable({ scope: Scope.REQUEST })
export class TenantDbService {
  constructor(@Inject(REQUEST) private request: TenantRequest) {}

  get institutionId(): string {
    if (!this.request.tenant?.institutionId) {
      throw new Error('TenantDbService accessed outside of a valid tenant context');
    }
    return this.request.tenant.institutionId;
  }

  /**
   * Execute query block inside tenant transaction with RLS set
   */
  async execute<T>(work: (ctx: TenantContext) => Promise<T>): Promise<T> {
    return withTenantTransaction(this.institutionId, work);
  }

  /**
   * Shorthand single query
   */
  async query<T extends DbRow = DbRow>(sql: string, params?: any[]): Promise<T[]> {
    return withTenantTransaction(this.institutionId, async ({ query }) => {
      const res = await query<T>(sql, params);
      return res.rows;
    });
  }
}
