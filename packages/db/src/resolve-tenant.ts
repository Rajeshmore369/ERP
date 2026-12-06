import { ownerPool } from './connection.js';

export interface ResolvedTenant {
  institutionId: string;
  institutionType: string;
  institutionStatus: string;
}

interface CacheEntry {
  data: ResolvedTenant | null;
  expiresAt: number;
}

const tenantCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 60 * 1000; // 60 seconds

/**
 * Resolve tenant from request hostname with a 60-second cache.
 */
export async function resolveTenantHost(rawHost: string): Promise<ResolvedTenant | null> {
  const host = rawHost.split(':')[0].trim().toLowerCase();

  const cached = tenantCache.get(host);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  try {
    const res = await ownerPool.query(
      'SELECT institution_id, institution_type, institution_status FROM resolve_tenant($1)',
      [host]
    );

    if (res.rows.length === 0) {
      tenantCache.set(host, { data: null, expiresAt: now + CACHE_TTL_MS });
      return null;
    }

    const row = res.rows[0];
    const resolved: ResolvedTenant = {
      institutionId: row.institution_id.toString(),
      institutionType: row.institution_type,
      institutionStatus: row.institution_status,
    };

    tenantCache.set(host, { data: resolved, expiresAt: now + CACHE_TTL_MS });
    return resolved;
  } catch (err) {
    console.error(`Failed to resolve tenant for host: ${host}`, err);
    throw err;
  }
}

export function clearTenantCache(): void {
  tenantCache.clear();
}
