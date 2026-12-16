import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { InstituteSettingsController } from './institute-settings.controller.js';
import { InstituteSettingsService } from './institute-settings.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [InstituteSettingsController],
  providers: [InstituteSettingsService],
  exports: [InstituteSettingsService],
})
export class InstituteSettingsModule {}
