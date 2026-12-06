import pg from 'pg';
import { tenantPool, platformPool } from './connection.js';

export type DbRow = Record<string, any>;

export interface TenantContext {
  institutionId: string | number;
  client: pg.PoolClient;
  query<T extends DbRow = DbRow>(sql: string, params?: any[]): Promise<pg.QueryResult<T>>;
}

export interface PlatformContext {
  client: pg.PoolClient;
  query<T extends DbRow = DbRow>(sql: string, params?: any[]): Promise<pg.QueryResult<T>>;
}

/**
 * Execute work inside a dedicated tenant transaction where RLS is enforced
 * and app.institution_id is scoped to the current transaction.
 */
export async function withTenantTransaction<T>(
  institutionId: string | number,
  work: (ctx: TenantContext) => Promise<T>
): Promise<T> {
  const client = await tenantPool.connect();
  try {
    await client.query('BEGIN');
    // Ensure role is app_tenant
    await client.query('SET ROLE app_tenant');
    // Set tenant session config scoped to transaction (is_local = true)
    await client.query("SELECT set_config('app.institution_id', $1, true)", [institutionId.toString()]);

    const ctx: TenantContext = {
      institutionId,
      client,
      query: <R extends pg.QueryResultRow = any>(sql: string, params?: any[]) => client.query<R>(sql, params),
    };

    const result = await work(ctx);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback errors on disconnected client
    }
    throw err;
  } finally {
    try {
      await client.query('RESET ROLE');
    } catch {
      // ignore reset errors
    }
    client.release();
  }
}

/**
 * Execute work as platform operator with BYPASSRLS privileges
 */
export async function withPlatformTransaction<T>(
  work: (ctx: PlatformContext) => Promise<T>
): Promise<T> {
  const client = await platformPool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET ROLE app_platform');

    const ctx: PlatformContext = {
      client,
      query: <R extends pg.QueryResultRow = any>(sql: string, params?: any[]) => client.query<R>(sql, params),
    };

    const result = await work(ctx);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  } finally {
    try {
      await client.query('RESET ROLE');
    } catch {
      // ignore reset error
    }
    client.release();
  }
}
