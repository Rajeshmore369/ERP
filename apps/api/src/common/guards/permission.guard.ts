import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSION_KEY } from '../decorators/require-permission.decorator.js';

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermission = this.reflector.getAllAndOverride<string>(PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredPermission) {
      return true;
    }

    const req = context.switchToHttp().getRequest();
    const user = req.user;

    if (!user) {
      throw new HttpException(
        { title: 'Unauthorized', code: 'UNAUTHORIZED', message: 'Authentication required' },
        HttpStatus.UNAUTHORIZED
      );
    }

    // Platform operators bypass tenant permissions
    if (user.isPlatformOperator) {
      return true;
    }

    // College admins or roles with wildcard bypass
    if (user.roles && (user.roles.includes('College admin') || user.roles.includes('superadmin'))) {
      return true;
    }

    const userPermissions: string[] = user.permissions || [];
    const hasPermission = userPermissions.some(
      (p) => p === '*' || p === requiredPermission || (p.endsWith('.*') && requiredPermission.startsWith(p.slice(0, -1)))
    );

    if (!hasPermission) {
      throw new HttpException(
        {
          title: 'Permission Denied',
          code: 'PERMISSION_DENIED',
          message: `User lacks required permission '${requiredPermission}'`,
        },
        HttpStatus.FORBIDDEN
      );
    }

    return true;
  }
}
