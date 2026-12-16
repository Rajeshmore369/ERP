import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { TenantDbService } from '../database/tenant-db.service.js';
import { PlatformDbService } from '../database/platform-db.service.js';

export interface LoginDto {
  email?: string;
  mobile?: string;
  password?: string;
  otp?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private tenantDb: TenantDbService,
    private platformDb: PlatformDbService
  ) {}

  async login(institutionId: string, payload: LoginDto, ipAddress: string, userAgent: string) {
    if (!payload.email && !payload.mobile) {
      throw new HttpException(
        { title: 'Bad Request', code: 'INVALID_CREDENTIALS', message: 'Email or mobile is required' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      // Find app_user linked to person
      const userRes = await query(
        `SELECT u.id, u.person_id, u.username, u.password_hash, u.status,
                p.first_name, p.last_name, p.email, p.phone
         FROM app_user u
         JOIN person p ON p.id = u.person_id
         WHERE u.username = $1 OR p.email = $1 OR p.phone = $2
         LIMIT 1`,
        [payload.email || payload.mobile || '', payload.mobile || payload.email || '']
      );

      if (userRes.rows.length === 0) {
        // Record failed login attempt
        await this.recordLoginActivity(institutionId, null, false, 'USER_NOT_FOUND', ipAddress, userAgent);
        throw new HttpException(
          { title: 'Invalid Credentials', code: 'INVALID_CREDENTIALS', message: 'Invalid email, mobile or password' },
          HttpStatus.UNAUTHORIZED
        );
      }

      const user = userRes.rows[0];

      if (user.status !== 'active') {
        await this.recordLoginActivity(institutionId, user.id, false, 'USER_INACTIVE', ipAddress, userAgent);
        throw new HttpException(
          { title: 'Account Inactive', code: 'ACCOUNT_INACTIVE', message: 'Your account is inactive or disabled' },
          HttpStatus.FORBIDDEN
        );
      }

      // Check access_lock (whole login lock: module_code IS NULL and unlocked_at IS NULL)
      const lockRes = await query(
        `SELECT id, reason FROM access_lock
         WHERE institution_id = $1 AND user_id = $2 AND module_code IS NULL AND unlocked_at IS NULL
         LIMIT 1`,
        [institutionId, user.id]
      );

      if (lockRes.rows.length > 0) {
        await this.recordLoginActivity(institutionId, user.id, false, 'ACCOUNT_LOCKED', ipAddress, userAgent);
        throw new HttpException(
          { title: 'Account Locked', code: 'ACCOUNT_LOCKED', message: lockRes.rows[0].reason || 'Account is locked' },
          HttpStatus.FORBIDDEN
        );
      }

      // Password verification
      if (payload.password) {
        const matches = await bcrypt.compare(payload.password, user.password_hash || '');
        if (!matches) {
          await this.recordLoginActivity(institutionId, user.id, false, 'PASSWORD_MISMATCH', ipAddress, userAgent);
          throw new HttpException(
            { title: 'Invalid Credentials', code: 'INVALID_CREDENTIALS', message: 'Invalid email, mobile or password' },
            HttpStatus.UNAUTHORIZED
          );
        }
      } else if (payload.otp) {
        // OTP challenge verification
        const otpRes = await query(
          `SELECT id, code, expires_at FROM otp_challenge
           WHERE institution_id = $1 AND app_user_id = $2 AND code = $3 AND is_used = false AND expires_at > now()
           ORDER BY id DESC LIMIT 1`,
          [institutionId, user.id, payload.otp]
        );

        if (otpRes.rows.length === 0) {
          await this.recordLoginActivity(institutionId, user.id, false, 'INVALID_OTP', ipAddress, userAgent);
          throw new HttpException(
            { title: 'Invalid OTP', code: 'INVALID_OTP', message: 'OTP is invalid or expired' },
            HttpStatus.UNAUTHORIZED
          );
        }

        // Mark OTP as used
        await query('UPDATE otp_challenge SET is_used = true WHERE id = $1', [otpRes.rows[0].id]);
      } else {
        throw new HttpException(
          { title: 'Bad Request', code: 'CREDENTIALS_MISSING', message: 'Password or OTP required' },
          HttpStatus.BAD_REQUEST
        );
      }

      // Fetch user roles
      const rolesRes = await query(
        `SELECT r.name FROM user_role ur
         JOIN role r ON r.id = ur.role_id
         WHERE ur.user_id = $1`,
        [user.id]
      );
      const roles = rolesRes.rows.map((r: any) => r.name);

      // Fetch user permissions
      const permsRes = await query(
        `SELECT DISTINCT COALESCE(p.code, p.module || '.' || p.action) AS code FROM role_permission rp
         JOIN permission p ON p.id = rp.permission_id
         JOIN user_role ur ON ur.role_id = rp.role_id
         WHERE ur.user_id = $1`,
        [user.id]
      );
      const permissions = permsRes.rows.map((p: any) => p.code);

      // Update last_login_at
      await query('UPDATE app_user SET last_login_at = now() WHERE id = $1', [user.id]);

      // Record successful login
      await this.recordLoginActivity(institutionId, user.id, true, null, ipAddress, userAgent);

      const secret = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';
      const isFullAdmin = roles.includes('College admin') || roles.includes('superadmin');
      const useDbHydration = !isFullAdmin && permissions.length > 35;

      const sessionPayload = {
        userId: user.id.toString(),
        personId: user.person_id.toString(),
        institutionId: institutionId.toString(),
        email: user.email || user.username,
        mobile: user.phone,
        displayName: `${user.first_name} ${user.last_name || ''}`.trim(),
        roles,
        permissions,
        issuedAtMs: Date.now(),
      };

      const jwtPayload = {
        ...sessionPayload,
        permissions: isFullAdmin ? ['*'] : useDbHydration ? [] : permissions,
        ...(useDbHydration ? { permissionsFromDb: true } : {}),
      };

      const token = jwt.sign(jwtPayload, secret, { expiresIn: '12h' });

      return {
        session: sessionPayload,
        token,
      };
    });
  }

  async recordLoginActivity(
    institutionId: string,
    userId: string | null,
    success: boolean,
    failureReason: string | null,
    ipAddress: string,
    userAgent: string
  ) {
    if (!userId) return;
    try {
      await this.tenantDb.execute(async ({ query }) => {
        await query(
          `INSERT INTO login_activity (user_id, channel, ip, user_agent, succeeded)
           VALUES ($1, 'web', $2::inet, $3, $4)`,
          [userId, ipAddress === '::1' ? '127.0.0.1' : ipAddress, userAgent, success]
        );
      });
    } catch (err) {
      console.error('Failed to log login activity:', err);
    }
  }

  async platformLogin(email: string) {
    return this.platformDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, full_name, email, role
         FROM platform_operator
         WHERE email = $1 AND is_active = true`,
        [email]
      );

      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Invalid Operator', code: 'INVALID_CREDENTIALS', message: 'Platform operator not found' },
          HttpStatus.UNAUTHORIZED
        );
      }

      const op = res.rows[0];

      const secret = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';
      const tokenPayload = {
        operatorId: op.id.toString(),
        name: op.full_name,
        email: op.email,
        role: op.role,
        isPlatformOperator: true,
      };

      const token = jwt.sign(tokenPayload, secret, { expiresIn: '8h' });

      return {
        operator: tokenPayload,
        token,
      };
    });
  }
}
