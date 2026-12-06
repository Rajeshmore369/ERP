import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import jwt from 'jsonwebtoken';
import { IS_PUBLIC_KEY } from '../decorators/public-route.decorator.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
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
