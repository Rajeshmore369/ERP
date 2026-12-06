import { Module, MiddlewareConsumer, NestModule, RequestMethod } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';

import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './auth/auth.module.js';
import { NavigationModule } from './navigation/navigation.module.js';
import { PlatformModule } from './platform/platform.module.js';
import { SharedServicesModule } from './shared-services/shared.module.js';

import { TenantResolutionMiddleware } from './common/middleware/tenant-resolution.middleware.js';
import { ProblemDetailsFilter } from './common/filters/problem-details.filter.js';
import { TenantGuard } from './common/guards/tenant.guard.js';
import { AuthGuard } from './common/guards/auth.guard.js';
import { ModuleEnabledGuard } from './common/guards/module-enabled.guard.js';
import { PermissionGuard } from './common/guards/permission.guard.js';
import { AuditLogInterceptor } from './common/interceptors/audit-log.interceptor.js';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    NavigationModule,
    PlatformModule,
    SharedServicesModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: ProblemDetailsFilter,
    },
    {
      provide: APP_GUARD,
      useClass: TenantGuard,
    },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ModuleEnabledGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditLogInterceptor,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(TenantResolutionMiddleware)
      .forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
