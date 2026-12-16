import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import jwt from 'jsonwebtoken';
import { withTenantTransaction } from '@campus-erp/db';
import { IS_PUBLIC_KEY } from '../decorators/public-route.decorator.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const req = context.switchToHttp().getRequest();
    const path = req.path;

    if (isPublic || path.includes('/auth/login') || path.includes('/auth/otp') || path === '/health') {
      return true;
    }

    const authHeader = req.headers.authorization;
    let token: string | undefined;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    } else if (req.cookies && req.cookies['campus_session']) {
      token = req.cookies['campus_session'];
    }

    if (!token) {
      throw new HttpException(
        { title: 'Unauthorized', code: 'UNAUTHORIZED', message: 'Authentication required' },
        HttpStatus.UNAUTHORIZED
      );
    }

    try {
      const secret = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';
      const decoded = jwt.verify(token, secret) as any;

      // Platform requests can bypass tenant check
      if (decoded.isPlatformOperator) {
        req.user = decoded;
        return true;
      }

      // Check tenant matching
      if (req.tenant && decoded.institutionId && decoded.institutionId.toString() !== req.tenant.institutionId.toString()) {
        throw new HttpException(
          { title: 'Forbidden', code: 'CROSS_TENANT_ACCESS', message: 'Token tenant does not match request tenant' },
          HttpStatus.FORBIDDEN
        );
      }

      // Enforce immediate session revocation & active account lock check
      const tenantId = req.tenant?.institutionId || decoded.institutionId;
      if (tenantId && decoded.userId) {
        await withTenantTransaction(tenantId, async ({ query }) => {
          const userRes = await query(
            `SELECT status, session_revoked_at FROM app_user WHERE id = $1`,
            [decoded.userId]
          );

          if (userRes.rows.length === 0) {
            throw new HttpException(
              { title: 'Unauthorized', code: 'USER_NOT_FOUND', message: 'User account not found' },
              HttpStatus.UNAUTHORIZED
            );
          }

          const u = userRes.rows[0];
          if (u.status !== 'active') {
            throw new HttpException(
              { title: 'Account Inactive', code: 'ACCOUNT_INACTIVE', message: 'Your account is inactive or disabled' },
              HttpStatus.UNAUTHORIZED
            );
          }

          if (u.session_revoked_at) {
            const revokedMs = new Date(u.session_revoked_at).getTime();
            const tokenIssuedMs = decoded.issuedAtMs ? Number(decoded.issuedAtMs) : (decoded.iat || 0) * 1000;
            if (tokenIssuedMs < revokedMs) {
              throw new HttpException(
                { title: 'Session Revoked', code: 'SESSION_REVOKED', message: 'Your session was revoked because access was locked' },
                HttpStatus.UNAUTHORIZED
              );
            }
          }

          const lockRes = await query(
            `SELECT id, reason FROM access_lock
             WHERE institution_id = $1 AND user_id = $2 AND module_code IS NULL AND unlocked_at IS NULL
             LIMIT 1`,
            [tenantId, decoded.userId]
          );

          if (lockRes.rows.length > 0) {
            throw new HttpException(
              { title: 'Session Revoked', code: 'SESSION_REVOKED', message: lockRes.rows[0].reason || 'Account login is locked' },
              HttpStatus.UNAUTHORIZED
            );
          }

          if (decoded.permissionsFromDb) {
            const permsRes = await query(
              `SELECT DISTINCT COALESCE(p.code, p.module || '.' || p.action) AS code
               FROM role_permission rp
               JOIN permission p ON p.id = rp.permission_id
               JOIN user_role ur ON ur.role_id = rp.role_id
               WHERE ur.user_id = $1`,
              [decoded.userId]
            );
            decoded.permissions = permsRes.rows.map((r: any) => r.code);
          }
        });
      }

      req.user = decoded;
      return true;
    } catch (err: any) {
      if (err instanceof HttpException) throw err;
      throw new HttpException(
        { title: 'Invalid Token', code: 'INVALID_TOKEN', message: err.message || 'Session expired or invalid' },
        HttpStatus.UNAUTHORIZED
      );
    }
  }
}
