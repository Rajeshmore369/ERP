import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public-route.decorator.js';

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const req = context.switchToHttp().getRequest();
    const path = req.path;

    if (isPublic || path.includes('/platform') || path === '/health') {
      return true;
    }

    if (!req.tenant || !req.tenant.institutionId) {
      throw new HttpException(
        { title: 'Tenant Required', code: 'TENANT_REQUIRED', message: 'Request requires a resolved tenant context' },
        HttpStatus.BAD_REQUEST
      );
    }

    return true;
  }
}
