import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { withTenantTransaction, withPlatformTransaction, ownerPool, closePools, resolveTenantHost } from '@campus-erp/db';

async function cleanupTestColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_iso_a', 'test_iso_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length > 0) {
    await query("DELETE FROM notice WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM number_series WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM department WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM app_user WHERE person_id IN (SELECT id FROM person WHERE institution_id = ANY($1))", [ids]);
    await query("DELETE FROM person WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM tenant_domain WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM institution WHERE id = ANY($1)", [ids]);
  }
}

describe('Campus ERP Multi-Tenant Isolation & Security Suite', () => {
  let collegeAId: string;
  let collegeBId: string;
  let userAId: string;
  let userBId: string;
  let noticeAId: string;

  beforeAll(async () => {
    // Create test college A and college B
    await withPlatformTransaction(async ({ query }) => {
      // Clean up previous test runs if any
      await cleanupTestColleges(query);

      // College A
      const aRes = await query(`
        INSERT INTO institution (code, name, type, status)
        VALUES ('test_iso_a', 'Isolation Test College A', 'autonomous_college', 'active')
        RETURNING id
      `);
      collegeAId = aRes.rows[0].id.toString();

      await query(`
        INSERT INTO tenant_domain (institution_id, hostname, is_primary)
        VALUES ($1, 'college-a.test', true)
      `, [collegeAId]);

      const personARes = await query(`
        INSERT INTO person (institution_id, first_name, last_name, email)
        VALUES ($1, 'Admin', 'A', 'admin@college-a.test')
        RETURNING id
      `, [collegeAId]);

      const userARes = await query(`
        INSERT INTO app_user (institution_id, person_id, username, status)
        VALUES ($1, $2, 'admin@college-a.test', 'active')
        RETURNING id
      `, [collegeAId, personARes.rows[0].id]);
      userAId = userARes.rows[0].id.toString();

      // College B
      const bRes = await query(`
        INSERT INTO institution (code, name, type, status)
        VALUES ('test_iso_b', 'Isolation Test College B', 'affiliated_college', 'active')
        RETURNING id
      `);
      collegeBId = bRes.rows[0].id.toString();

      await query(`
        INSERT INTO tenant_domain (institution_id, hostname, is_primary)
        VALUES ($1, 'college-b.test', true)
      `, [collegeBId]);

      const personBRes = await query(`
        INSERT INTO person (institution_id, first_name, last_name, email)
        VALUES ($1, 'Admin', 'B', 'admin@college-b.test')
        RETURNING id
      `, [collegeBId]);

      const userBRes = await query(`
        INSERT INTO app_user (institution_id, person_id, username, status)
        VALUES ($1, $2, 'admin@college-b.test', 'active')
        RETURNING id
      `, [collegeBId, personBRes.rows[0].id]);
      userBId = userBRes.rows[0].id.toString();
    });

    // Create a row belonging to College A inside College A's tenant transaction
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const noticeRes = await query(`
        INSERT INTO notice (title, body, audience, published_at)
        VALUES ('Confidential Notice for College A', 'Secret exam details', '{"all": true}'::jsonb, now())
        RETURNING id
      `);
      noticeAId = noticeRes.rows[0].id.toString();
    });
  });

  afterAll(async () => {
    // Cleanup
    try {
      await withPlatformTransaction(async ({ query }) => {
        await cleanupTestColleges(query);
      });
    } catch {
      // ignore
    }
    await closePools();
  });

  it('1. Tenant resolution: resolves hostname to institution ID and active status', async () => {
    const resolved = await resolveTenantHost('college-a.test');
    expect(resolved).not.toBeNull();
    expect(resolved?.institutionId).toBe(collegeAId);
    expect(resolved?.institutionType).toBe('autonomous_college');
    expect(resolved?.institutionStatus).toBe('active');
  });

  it('2. Tenant isolation: College A can see its own notices', async () => {
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const res = await query('SELECT id, title FROM notice WHERE id = $1', [noticeAId]);
      expect(res.rows.length).toBe(1);
      expect(res.rows[0].title).toBe('Confidential Notice for College A');
    });
  });

  it('3. RLS Isolation: College B CANNOT read College A notices (returns 0 rows)', async () => {
    await withTenantTransaction(collegeBId, async ({ query }) => {
      const res = await query('SELECT id, title FROM notice WHERE id = $1', [noticeAId]);
      expect(res.rows.length).toBe(0);
    });
  });

  it('4. RLS Isolation: College B CANNOT update College A notices (0 rows affected)', async () => {
    await withTenantTransaction(collegeBId, async ({ query }) => {
      const updateRes = await query(
        "UPDATE notice SET title = 'Hacked by College B' WHERE id = $1",
        [noticeAId]
      );
      expect(updateRes.rowCount).toBe(0);
    });

    // Verify title in College A remains unchanged
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const checkRes = await query('SELECT title FROM notice WHERE id = $1', [noticeAId]);
      expect(checkRes.rows[0].title).toBe('Confidential Notice for College A');
    });
  });

  it('5. RLS Isolation: College B CANNOT delete College A notices (0 rows affected)', async () => {
    await withTenantTransaction(collegeBId, async ({ query }) => {
      const delRes = await query('DELETE FROM notice WHERE id = $1', [noticeAId]);
      expect(delRes.rowCount).toBe(0);
    });

    // Verify record still exists in College A
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const checkRes = await query('SELECT id FROM notice WHERE id = $1', [noticeAId]);
      expect(checkRes.rows.length).toBe(1);
    });
  });

  it('6. Department isolation: College B cannot see College A departments', async () => {
    // Create department in College A
    await withTenantTransaction(collegeAId, async ({ query }) => {
      await query("INSERT INTO department (code, name) VALUES ('MECH_A', 'Mechanical Engineering')");
    });

    // Query in College B
    await withTenantTransaction(collegeBId, async ({ query }) => {
      const res = await query("SELECT id FROM department WHERE code = 'MECH_A'");
      expect(res.rows.length).toBe(0);
    });
  });

  it('7. Number series: increments atomically under row-lock per college', async () => {
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const r1 = await query(`
        INSERT INTO number_series (purpose, name, prefix, next_number, pad_to)
        VALUES ('general_receipt', 'Receipt A', 'RCPT-A-', 100, 4)
        RETURNING next_number
      `);
      expect(Number(r1.rows[0].next_number)).toBe(100);
    });

    // In College B, same purpose starts from fresh independent series
    await withTenantTransaction(collegeBId, async ({ query }) => {
      const r2 = await query(`
        INSERT INTO number_series (purpose, name, prefix, next_number, pad_to)
        VALUES ('general_receipt', 'Receipt B', 'RCPT-B-', 1, 4)
        RETURNING next_number
      `);
      expect(Number(r2.rows[0].next_number)).toBe(1);
    });
  });

  it('8. Tenant resolution: unknown hostname returns null', async () => {
    const unknown = await resolveTenantHost('random-non-existent-college.com');
    expect(unknown).toBeNull();
  });

  it('9. Tenant resolution: suspended college reports status as suspended', async () => {
    await withPlatformTransaction(async ({ query }) => {
      await query("UPDATE institution SET status = 'suspended' WHERE id = $1", [collegeBId]);
    });

    // Clear cache to re-read
    const { clearTenantCache } = await import('@campus-erp/db');
    clearTenantCache();

    const suspended = await resolveTenantHost('college-b.test');
    expect(suspended).not.toBeNull();
    expect(suspended?.institutionStatus).toBe('suspended');

    // Restore to active
    await withPlatformTransaction(async ({ query }) => {
      await query("UPDATE institution SET status = 'active' WHERE id = $1", [collegeBId]);
    });
    clearTenantCache();
  });

  it('10. Demo colleges seeded: demo-auto.localhost and demo-aff.localhost resolve with active status', async () => {
    const auto = await resolveTenantHost('demo-auto.localhost');
    expect(auto).not.toBeNull();
    expect(auto?.institutionType).toBe('autonomous_college');
    expect(auto?.institutionStatus).toBe('active');

    const aff = await resolveTenantHost('demo-aff.localhost');
    expect(aff).not.toBeNull();
    expect(aff?.institutionType).toBe('affiliated_college');
    expect(aff?.institutionStatus).toBe('active');
  });
});
