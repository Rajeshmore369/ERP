import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import bcrypt from 'bcrypt';
import { PlatformDbService } from '../database/platform-db.service.js';
import { InstitutionOnboardRequest, ModuleSwitchRequest } from '@campus-erp/api-client';

@Injectable()
export class PlatformService {
  constructor(private platformDb: PlatformDbService) {}

  /**
   * List all colleges
   */
  async listColleges() {
    return this.platformDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT i.id, i.code, i.name, i.type, i.status, i.created_at,
                d.hostname,
                p.city, p.state, p.phone, p.email
         FROM institution i
         LEFT JOIN tenant_domain d ON d.institution_id = i.id AND d.is_primary = true
         LEFT JOIN institution_profile p ON p.institution_id = i.id
         ORDER BY i.id DESC`
      );
      return res.rows;
    });
  }

  /**
   * Onboard a new college
   */
  async onboardCollege(dto: InstitutionOnboardRequest) {
    return this.platformDb.execute(async ({ query }) => {
      // 1. Create institution
      const instRes = await query(
        `INSERT INTO institution (code, name, type, affiliation, status)
         VALUES ($1, $2, $3, $4, 'active')
         RETURNING id, code, name, type, status`,
        [dto.code.trim().toLowerCase(), dto.name.trim(), dto.type, dto.affiliation || null]
      );
      const institution = instRes.rows[0];
      const institutionId = institution.id;

      // 2. Create institution_profile
      await query(
        `INSERT INTO institution_profile (institution_id, email)
         VALUES ($1, $2)`,
        [institutionId, dto.adminEmail]
      );

      // 3. Create tenant_domain
      await query(
        `INSERT INTO tenant_domain (institution_id, hostname, is_primary)
         VALUES ($1, $2, true)`,
        [institutionId, dto.hostname.trim().toLowerCase()]
      );

      // 4. Create tenant_subscription
      await query(
        `INSERT INTO tenant_subscription (institution_id, plan, starts_on, is_active)
         VALUES ($1, 'standard', CURRENT_DATE, true)`,
        [institutionId]
      );

      // 5. Create default academic year
      const currentYear = new Date().getFullYear();
      await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, $2, $3, $4, true)`,
        [institutionId, `${currentYear}-${(currentYear + 1).toString().slice(-2)}`, `${currentYear}-06-01`, `${currentYear + 1}-05-31`]
      );

      // 6. Create person for the first college admin
      const personRes = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, mobile)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [institutionId, dto.adminFirstName, dto.adminLastName || null, dto.adminEmail, dto.adminMobile || null]
      );
      const personId = personRes.rows[0].id;

      // 7. Create app_user
      const defaultPassword = 'Password@123';
      const hash = await bcrypt.hash(defaultPassword, 10);
      const userRes = await query(
        `INSERT INTO app_user (institution_id, person_id, email, mobile, password_hash, status)
         VALUES ($1, $2, $3, $4, $5, 'active')
         RETURNING id, email`,
        [institutionId, personId, dto.adminEmail, dto.adminMobile || null, hash]
      );
      const userId = userRes.rows[0].id;

      // 8. Create or assign 'College admin' role
      const roleRes = await query(
        `INSERT INTO role (institution_id, code, name, is_system)
         VALUES ($1, 'college_admin', 'College admin', true)
         RETURNING id`,
        [institutionId]
      );
      const roleId = roleRes.rows[0].id;

      await query(
        `INSERT INTO user_role (institution_id, app_user_id, role_id)
         VALUES ($1, $2, $3)`,
        [institutionId, userId, roleId]
      );

      // 9. Turn on core modules and requested modules
      const coreModulesRes = await query('SELECT code FROM module_catalog WHERE is_core = true');
      const modulesToEnable = new Set<string>([
        ...coreModulesRes.rows.map((r: any) => r.code),
        ...(dto.enabledModules || []),
      ]);

      for (const modCode of modulesToEnable) {
        await query(
          `INSERT INTO tenant_module (institution_id, module_code, enabled)
           VALUES ($1, $2, true)
           ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
          [institutionId, modCode]
        );
      }

      return {
        institution,
        adminUser: { id: userId, email: dto.adminEmail, temporaryPassword: defaultPassword },
      };
    });
  }

  /**
   * Module switchboard: Get modules status for a college
   */
  async getCollegeModules(institutionId: string) {
    return this.platformDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT mc.code, mc.name, mc.suite, mc.requires, mc.institution_types, mc.is_core,
                COALESCE(tm.enabled, mc.is_core) as enabled,
                tm.expires_on,
                tm.settings
         FROM module_catalog mc
         LEFT JOIN tenant_module tm ON tm.module_code = mc.code AND tm.institution_id = $1
         ORDER BY mc.suite, mc.name`,
        [institutionId]
      );
      return res.rows;
    });
  }

  /**
   * Switch a module on or off with dependency and institution type checks
   */
  async switchCollegeModule(institutionId: string, dto: ModuleSwitchRequest) {
    return this.platformDb.execute(async ({ query }) => {
      // 1. Check module catalog info
      const catRes = await query(
        `SELECT code, name, requires, institution_types, is_core
         FROM module_catalog WHERE code = $1`,
        [dto.moduleCode]
      );

      if (catRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'MODULE_NOT_FOUND', message: `Unknown module: ${dto.moduleCode}` },
          HttpStatus.NOT_FOUND
        );
      }

      const mod = catRes.rows[0];

      if (mod.is_core && !dto.enabled) {
        throw new HttpException(
          { title: 'Cannot Disable Core', code: 'CANNOT_DISABLE_CORE', message: 'Core modules cannot be disabled' },
          HttpStatus.BAD_REQUEST
        );
      }

      const instRes = await query('SELECT id, type FROM institution WHERE id = $1', [institutionId]);
      if (instRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'INSTITUTION_NOT_FOUND', message: 'Institution not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const instType = instRes.rows[0].type;

      if (dto.enabled) {
        // Check institution type compatibility
        if (mod.institution_types && !mod.institution_types.includes(instType)) {
          throw new HttpException(
            {
              title: 'Incompatible Institution Type',
              code: 'INCOMPATIBLE_TYPE',
              message: `Module '${mod.name}' is only available for: ${mod.institution_types.join(', ')}`,
            },
            HttpStatus.BAD_REQUEST
          );
        }

        // Check required dependencies
        if (mod.requires && mod.requires.length > 0) {
          const enabledRes = await query(
            `SELECT module_code FROM tenant_module
             WHERE institution_id = $1 AND module_code = ANY($2::text[]) AND enabled = true`,
            [institutionId, mod.requires]
          );
          const enabledSet = new Set(enabledRes.rows.map((r: any) => r.module_code));
          const missing = mod.requires.filter((r: string) => !enabledSet.has(r));

          if (missing.length > 0) {
            throw new HttpException(
              {
                title: 'Missing Required Dependencies',
                code: 'DEPENDENCY_MISSING',
                message: `Module '${mod.name}' requires the following modules to be enabled first: ${missing.join(', ')}`,
              },
              HttpStatus.BAD_REQUEST
            );
          }
        }
      } else {
        // Disabling: check if other enabled modules depend on this one
        const dependentRes = await query(
          `SELECT mc.code, mc.name
           FROM module_catalog mc
           JOIN tenant_module tm ON tm.module_code = mc.code AND tm.institution_id = $1 AND tm.enabled = true
           WHERE $2 = ANY(mc.requires)`,
          [institutionId, dto.moduleCode]
        );

        if (dependentRes.rows.length > 0) {
          const names = dependentRes.rows.map((r: any) => r.name).join(', ');
          throw new HttpException(
            {
              title: 'Cannot Disable Module',
              code: 'DEPENDENT_MODULES_ACTIVE',
              message: `Cannot disable '${mod.name}' because active modules depend on it: ${names}`,
            },
            HttpStatus.BAD_REQUEST
          );
        }
      }

      // Upsert tenant_module
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled, expires_on, settings)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (institution_id, module_code)
         DO UPDATE SET enabled = $3, expires_on = $4, settings = COALESCE($5, tenant_module.settings), updated_at = now()`,
        [institutionId, dto.moduleCode, dto.enabled, dto.expiresOn || null, dto.settings ? JSON.stringify(dto.settings) : null]
      );

      return { success: true, moduleCode: dto.moduleCode, enabled: dto.enabled };
    });
  }

  /**
   * Suspend or reactivate college
   */
  async updateCollegeStatus(institutionId: string, status: 'active' | 'suspended') {
    return this.platformDb.execute(async ({ query }) => {
      await query('UPDATE institution SET status = $1, updated_at = now() WHERE id = $2', [status, institutionId]);
      return { success: true, institutionId, status };
    });
  }
}
