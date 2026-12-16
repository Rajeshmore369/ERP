import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { withTenantTransaction } from '@campus-erp/db';

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    const method = req.method.toUpperCase();

    // Only audit mutating actions
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      return next.handle();
    }

    const institutionId = req.tenant?.institutionId;
    const actorId = req.user?.userId;
    const path = req.path;
    const body = req.body;

    return next.handle().pipe(
      tap({
        next: async (resData) => {
          if (!institutionId || !actorId) return;

          try {
            // Determine entity name from path e.g. /api/v1/admissions/enquiries -> admissions.enquiry
            const segments = path.replace(/^\/api\/v1\//, '').split('/');
            const entity = segments.slice(0, 2).join('.');

            await withTenantTransaction(institutionId, async ({ query }) => {
              const entityId = resData?.id && !isNaN(Number(resData.id))
                ? Number(resData.id)
                : req.params?.id && !isNaN(Number(req.params.id))
                ? Number(req.params.id)
                : null;

              let sanitizedBody: Record<string, any> | null = null;
              if (body && typeof body === 'object') {
                const clone: Record<string, any> = { ...body };
                for (const key of ['password', 'currentPassword', 'newPassword', 'confirmPassword', 'otp', 'token']) {
                  if (key in clone) {
                    clone[key] = '[REDACTED]';
                  }
                }
                sanitizedBody = clone;
              }

              await query(
                `INSERT INTO audit_log (institution_id, user_id, action, entity, entity_id, diff)
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [
                  institutionId,
                  actorId ? Number(actorId) : null,
                  method,
                  entity || 'resource',
                  entityId,
                  sanitizedBody ? JSON.stringify(sanitizedBody) : null,
                ]
              );
            });
          } catch (err) {
            console.error('Audit log recording failed:', err);
          }
        },
      })
    );
  }
}
