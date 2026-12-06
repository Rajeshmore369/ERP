import { Module } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { AuthController, MeController } from './auth.controller.js';

@Module({
  controllers: [AuthController, MeController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
