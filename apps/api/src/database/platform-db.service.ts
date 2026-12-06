import { Injectable } from '@nestjs/common';
import { withPlatformTransaction, PlatformContext, DbRow } from '@campus-erp/db';

@Injectable()
export class PlatformDbService {
  /**
   * Execute query block with BYPASSRLS privileges for platform operations
   */
  async execute<T>(work: (ctx: PlatformContext) => Promise<T>): Promise<T> {
    return withPlatformTransaction(work);
  }

  async query<T extends DbRow = DbRow>(sql: string, params?: any[]): Promise<T[]> {
    return withPlatformTransaction(async ({ query }) => {
      const res = await query<T>(sql, params);
      return res.rows;
    });
  }
}
