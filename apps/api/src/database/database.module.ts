import { Module, Global } from '@nestjs/common';
import { TenantDbService } from './tenant-db.service.js';
import { PlatformDbService } from './platform-db.service.js';

@Global()
@Module({
  providers: [TenantDbService, PlatformDbService],
  exports: [TenantDbService, PlatformDbService],
})
export class DatabaseModule {}
