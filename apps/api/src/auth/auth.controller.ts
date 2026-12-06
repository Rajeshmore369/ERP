import { Controller, Post, Get, Body, Req, Res, HttpCode, HttpStatus } from '@nestjs/common';
import { Request, Response } from 'express';
import { AuthService, LoginDto } from './auth.service.js';
import { Public } from '../common/decorators/public-route.decorator.js';
import { CurrentTenant } from '../common/decorators/current-tenant.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @CurrentTenant() tenant: any,
    @Body() payload: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const ip = req.ip || req.socket.remoteAddress || '127.0.0.1';
    const ua = req.headers['user-agent'] || 'unknown';

    const result = await this.authService.login(tenant.institutionId, payload, ip, ua);

    // Set secure httpOnly cookie
    res.cookie('campus_session', result.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 12 * 60 * 60 * 1000, // 12 hours
    });

    return result;
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie('campus_session');
    return { success: true, message: 'Signed out successfully' };
  }
}

@Controller('me')
export class MeController {
  @Get()
  getProfile(@CurrentUser() user: any) {
    return user;
  }
}
