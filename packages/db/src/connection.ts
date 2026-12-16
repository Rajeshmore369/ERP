import pg from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load .env from workspace root if not already loaded
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const { Pool } = pg;

export const databaseUrl = process.env.DATABASE_URL || 'postgresql://postgres:postgrespassword@localhost:5432/campus_erp';

const isTestEnv = Boolean(process.env.VITEST || process.env.NODE_ENV === 'test');

/**
 * Migration & Owner Pool (connects as postgres/owner)
 */
export const ownerPool = new Pool({
  connectionString: databaseUrl,
  max: isTestEnv ? 3 : 10,
  idleTimeoutMillis: isTestEnv ? 5000 : 30000,
});

/**
 * Platform Pool (connects with platform privileges / BYPASSRLS)
 */
export const platformPool = new Pool({
  connectionString: databaseUrl,
  max: isTestEnv ? 4 : 20,
  idleTimeoutMillis: isTestEnv ? 5000 : 30000,
});

/**
 * Tenant Pool (connects as app_tenant role or sets role app_tenant)
 */
export const tenantPool = new Pool({
  connectionString: databaseUrl,
  max: isTestEnv ? 8 : 50,
  idleTimeoutMillis: isTestEnv ? 5000 : 30000,
});

export async function closePools(): Promise<void> {
  await Promise.allSettled([
    ownerPool.end(),
    platformPool.end(),
    tenantPool.end(),
  ]);
}
