import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Res,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AccessManagementService } from './access-management.service.js';
import { CurrentTenant } from '../common/decorators/current-tenant.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import {
  GrantModuleAccessDto,
  CreateAccessLockDto,
  UpdateAccessLockDto,
  ToggleStudentLockDto,
  UpdateAccessSettingsDto,
  UpdateStudentAccessPolicyDto,
  CreateApiSecretKeyDto,
  UpdateApiSecretKeyDto,
  CreateAllowedOriginDto,
  UpdateAllowedOriginDto,
  ImportAccessRowsDto,
} from './dto/access-management.dto.js';

@ApiTags('Access Management')
@ApiBearerAuth()
@RequireModule('access_management')
@Controller('access-management')
export class AccessManagementController {
  constructor(private service: AccessManagementService) {}

  // =========================================================================
  // 1. CATALOG & DIRECTORY HELPERS
  // =========================================================================

  @Get('modules')
  @ApiOperation({ summary: 'List enabled modules for this college' })
  @RequirePermission('access_management.user_module_access.view')
  async listEnabledModules(@CurrentTenant() tenant: any) {
    return this.service.listEnabledModules(tenant.institutionId);
  }

  @Get('users')
  @ApiOperation({ summary: 'List users in this college for access assignment' })
  @RequirePermission('access_management.user_module_access.view')
  async listUsers(
    @CurrentTenant() tenant: any,
    @Query('search') search?: string,
    @Query('role_code') roleCode?: string
  ) {
    return this.service.listUsers(tenant.institutionId, search, roleCode);
  }

  @Get('modules/:moduleCode/check')
  @RequireModule('')
  @ApiOperation({ summary: 'Verify whether current user can open a module' })
  async checkModuleAccess(
    @CurrentTenant() tenant: any,
    @CurrentUser() user: any,
    @Param('moduleCode') moduleCode: string
  ) {
    const result = await this.service.checkUserCanOpenModule(tenant.institutionId, user, moduleCode);
    if (!result.allowed) {
      throw new HttpException(
        {
          title: result.reason === 'MODULE_DISABLED' ? 'Module Disabled' : 'Access Denied',
          code: result.reason,
          message: `Cannot open module '${moduleCode}': ${result.reason}`,
        },
        HttpStatus.FORBIDDEN
      );
    }
    return result;
  }

  // =========================================================================
  // 2. MODULE ACCESS (user_module_access)
  // =========================================================================

  @Get('module-access')
  @ApiOperation({ summary: 'List module access holders' })
  @RequirePermission('access_management.user_module_access.view')
  async listModuleAccess(
    @CurrentTenant() tenant: any,
    @Query('search') search?: string,
    @Query('module_code') moduleCode?: string,
    @Query('user_id') userId?: string,
    @Query('sort_by') sortBy?: string,
    @Query('sort_dir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listModuleAccess(tenant.institutionId, {
      search,
      moduleCode,
      userId,
      sortBy,
      sortDir,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('module-access/export')
  @ApiOperation({ summary: 'Export module access holders matching filters as CSV' })
  @RequirePermission('access_management.user_module_access.export')
  async exportModuleAccess(
    @CurrentTenant() tenant: any,
    @Query('module_code') moduleCode: string | undefined,
    @Query('search') search: string | undefined,
    @Res() res: Response
  ) {
    const data = await this.service.exportModuleAccess(tenant.institutionId, moduleCode, search);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="module_access_holders.csv"');
    const header = 'user_id,username,user_full_name,module_code,module_name,granted_at\n';
    const csv = data
      .map(
        (r) =>
          `"${r.user_id}","${r.username}","${r.user_full_name}","${r.module_code}","${r.module_name || r.module_code}","${r.granted_at}"`
      )
      .join('\n');
    res.send(header + csv);
  }

  @Get('module-access/import/template')
  @ApiOperation({ summary: 'Download module access import CSV template' })
  @RequirePermission('access_management.user_module_access.view')
  async downloadModuleAccessTemplate(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="module_access_template.csv"');
    res.send('username,module_code\n"faculty1@demo_auto.edu","institute_settings"\n"faculty2@demo_auto.edu","notice_board"\n');
  }

  @Post('module-access/import')
  @ApiOperation({ summary: 'Import module access grants in batch' })
  @RequirePermission('access_management.user_module_access.create')
  async importModuleAccess(
    @CurrentTenant() tenant: any,
    @CurrentUser() user: any,
    @Body() body: ImportAccessRowsDto
  ) {
    return this.service.importModuleAccess(tenant.institutionId, body.data, user?.userId);
  }

  @Get('module-access/:userId/:moduleCode')
  @ApiOperation({ summary: 'Get single module access record' })
  @RequirePermission('access_management.user_module_access.view')
  async getModuleAccess(
    @CurrentTenant() tenant: any,
    @Param('userId') userId: string,
    @Param('moduleCode') moduleCode: string
  ) {
    return this.service.getModuleAccess(tenant.institutionId, userId, moduleCode);
  }

  @Post('module-access/grant')
  @ApiOperation({ summary: 'Grant module access to a user' })
  @RequirePermission('access_management.user_module_access.create')
  async grantModuleAccess(
    @CurrentTenant() tenant: any,
    @CurrentUser() user: any,
    @Body() dto: GrantModuleAccessDto
  ) {
    return this.service.grantModuleAccess(tenant.institutionId, dto, user?.userId);
  }

  @Delete('module-access/:userId/:moduleCode')
  @ApiOperation({ summary: 'Remove module access from a user' })
  @RequirePermission('access_management.user_module_access.delete')
  async removeModuleAccess(
    @CurrentTenant() tenant: any,
    @Param('userId') userId: string,
    @Param('moduleCode') moduleCode: string
  ) {
    return this.service.removeModuleAccess(tenant.institutionId, userId, moduleCode);
  }

  // =========================================================================
  // 3. LOCK / UNLOCK ACCESS (access_lock, app_user)
  // =========================================================================

  @Get('locks')
  @ApiOperation({ summary: 'List access locks with search, status and pagination' })
  @RequirePermission('access_management.access_lock.view')
  async listAccessLocks(
    @CurrentTenant() tenant: any,
    @Query('search') search?: string,
    @Query('status') status: 'active' | 'unlocked' | 'all' = 'all',
    @Query('module_code') moduleCode?: string,
    @Query('sort_by') sortBy?: string,
    @Query('sort_dir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listAccessLocks(tenant.institutionId, {
      search,
      status,
      moduleCode,
      sortBy,
      sortDir,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('locks/export')
  @ApiOperation({ summary: 'Export access locks matching filters as CSV' })
  @RequirePermission('access_management.access_lock.export')
  async exportAccessLocks(
    @CurrentTenant() tenant: any,
    @Query('status') status: 'active' | 'unlocked' | 'all' = 'all',
    @Query('search') search: string | undefined,
    @Res() res: Response
  ) {
    const data = await this.service.exportAccessLocks(tenant.institutionId, status, search);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="access_locks.csv"');
    const header = 'id,user_id,username,user_full_name,module_code,reason,is_locked,locked_at,unlocked_at\n';
    const csv = data
      .map(
        (r) =>
          `"${r.id}","${r.user_id}","${r.username}","${r.user_full_name}","${r.module_code || 'ALL'}","${(r.reason || '').replace(/"/g, '""')}",${r.is_locked},"${r.locked_at}","${r.unlocked_at || ''}"`
      )
      .join('\n');
    res.send(header + csv);
  }

  @Get('locks/:id')
  @ApiOperation({ summary: 'Get single access lock record' })
  @RequirePermission('access_management.access_lock.view')
  async getAccessLock(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.getAccessLock(tenant.institutionId, id);
  }

  @Post('locks')
  @ApiOperation({ summary: 'Lock login or module access (immediately revokes active sessions)' })
  @RequirePermission('access_management.access_lock.create')
  async lockAccess(
    @CurrentTenant() tenant: any,
    @CurrentUser() user: any,
    @Body() dto: CreateAccessLockDto
  ) {
    return this.service.lockAccess(tenant.institutionId, dto, user?.userId);
  }

  @Put('locks/:id')
  @ApiOperation({ summary: 'Update access lock reason or module scope' })
  @RequirePermission('access_management.access_lock.update')
  async updateAccessLock(
    @CurrentTenant() tenant: any,
    @Param('id') id: string,
    @Body() dto: UpdateAccessLockDto
  ) {
    return this.service.updateAccessLock(tenant.institutionId, id, dto);
  }

  @Post('locks/:id/unlock')
  @ApiOperation({ summary: 'Unlock a previously locked login or module' })
  @RequirePermission('access_management.access_lock.update')
  async unlockAccess(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.unlockAccess(tenant.institutionId, id);
  }

  @Delete('locks/:id')
  @ApiOperation({ summary: 'Delete access lock history record' })
  @RequirePermission('access_management.access_lock.delete')
  async deleteAccessLock(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.deleteAccessLock(tenant.institutionId, id);
  }

  // Student Details Access Control
  @Get('student-access')
  @ApiOperation({ summary: 'List students and their login lock status' })
  @RequirePermission('access_management.access_lock.view')
  async listStudentAccessControls(
    @CurrentTenant() tenant: any,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listStudentAccessControls(
      tenant.institutionId,
      search,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20
    );
  }

  @Post('student-access/:studentId/toggle-lock')
  @ApiOperation({ summary: 'Lock or unlock a student login' })
  @RequirePermission('access_management.access_lock.update')
  async toggleStudentLock(
    @CurrentTenant() tenant: any,
    @CurrentUser() user: any,
    @Param('studentId') studentId: string,
    @Body() dto: ToggleStudentLockDto
  ) {
    return this.service.toggleStudentLock(tenant.institutionId, studentId, dto, user?.userId);
  }

  // Set On/Off Settings & Student Details Access Control Policy
  @Get('settings')
  @ApiOperation({ summary: 'Get Access Management on/off settings and student details access policy' })
  @RequirePermission('access_management.access_lock.view')
  async getSettings(@CurrentTenant() tenant: any) {
    return this.service.getSettings(tenant.institutionId);
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update Access Management on/off settings' })
  @RequirePermission('access_management.settings.configure')
  async updateSettings(@CurrentTenant() tenant: any, @Body() dto: UpdateAccessSettingsDto) {
    return this.service.updateSettings(tenant.institutionId, dto);
  }

  @Put('student-access/policy')
  @ApiOperation({ summary: 'Update Student Details Access Control policy' })
  @RequirePermission('access_management.settings.configure')
  async updateStudentAccessPolicy(@CurrentTenant() tenant: any, @Body() dto: UpdateStudentAccessPolicyDto) {
    return this.service.updateStudentAccessPolicy(tenant.institutionId, dto);
  }

  // =========================================================================
  // 4. API SECRET KEYS (api_secret_key)
  // =========================================================================

  @Get('secret-keys')
  @ApiOperation({ summary: 'List API secret keys (never exposes key_hash or plaintext)' })
  @RequirePermission('access_management.api_secret_key.view')
  async listSecretKeys(
    @CurrentTenant() tenant: any,
    @Query('search') search?: string,
    @Query('status') status: 'active' | 'revoked' | 'all' = 'all',
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listSecretKeys(tenant.institutionId, {
      search,
      status,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('secret-keys/export')
  @ApiOperation({ summary: 'Export API secret key metadata as CSV' })
  @RequirePermission('access_management.api_secret_key.export')
  async exportSecretKeys(
    @CurrentTenant() tenant: any,
    @Query('status') status: 'active' | 'revoked' | 'all' = 'all',
    @Res() res: Response
  ) {
    const data = await this.service.exportSecretKeys(tenant.institutionId, status);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="api_secret_keys.csv"');
    const header = 'id,name,last4,scopes,is_active,created_at,revoked_at\n';
    const csv = data
      .map(
        (k) =>
          `"${k.id}","${k.name}","${k.last4}","${(k.scopes || []).join(';')}","${k.is_active}","${k.created_at}","${k.revoked_at || ''}"`
      )
      .join('\n');
    res.send(header + csv);
  }

  @Get('secret-keys/:id')
  @ApiOperation({ summary: 'Get single API secret key metadata' })
  @RequirePermission('access_management.api_secret_key.view')
  async getSecretKey(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.getSecretKey(tenant.institutionId, id);
  }

  @Post('secret-keys')
  @ApiOperation({ summary: 'Generate a new API secret key (plaintext returned once)' })
  @RequirePermission('access_management.api_secret_key.create')
  async createSecretKey(
    @CurrentTenant() tenant: any,
    @CurrentUser() user: any,
    @Body() dto: CreateApiSecretKeyDto
  ) {
    return this.service.createSecretKey(tenant.institutionId, dto, user?.userId);
  }

  @Put('secret-keys/:id')
  @ApiOperation({ summary: 'Update API secret key name or scopes' })
  @RequirePermission('access_management.api_secret_key.update')
  async updateSecretKey(
    @CurrentTenant() tenant: any,
    @Param('id') id: string,
    @Body() dto: UpdateApiSecretKeyDto
  ) {
    return this.service.updateSecretKey(tenant.institutionId, id, dto);
  }

  @Post('secret-keys/:id/regenerate')
  @ApiOperation({ summary: 'Regenerate API secret key (revokes old key and issues a new one once)' })
  @RequirePermission('access_management.api_secret_key.update')
  async regenerateSecretKey(
    @CurrentTenant() tenant: any,
    @CurrentUser() user: any,
    @Param('id') id: string
  ) {
    return this.service.regenerateSecretKey(tenant.institutionId, id, user?.userId);
  }

  @Delete('secret-keys/:id')
  @ApiOperation({ summary: 'Delete API secret key' })
  @RequirePermission('access_management.api_secret_key.delete')
  async deleteSecretKey(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.deleteSecretKey(tenant.institutionId, id);
  }

  // =========================================================================
  // 5. ALLOWED ORIGINS (api_allowed_origin)
  // =========================================================================

  @Get('allowed-origins')
  @ApiOperation({ summary: 'List allowed API origins (domains and IPs)' })
  @RequirePermission('access_management.api_allowed_origin.view')
  async listAllowedOrigins(
    @CurrentTenant() tenant: any,
    @Query('search') search?: string,
    @Query('integration') integration?: string,
    @Query('kind') kind?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listAllowedOrigins(tenant.institutionId, {
      search,
      integration,
      kind,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 50,
    });
  }

  @Get('allowed-origins/export')
  @ApiOperation({ summary: 'Export allowed API origins as CSV' })
  @RequirePermission('access_management.api_allowed_origin.export')
  async exportAllowedOrigins(
    @CurrentTenant() tenant: any,
    @Query('integration') integration: string | undefined,
    @Res() res: Response
  ) {
    const data = await this.service.exportAllowedOrigins(tenant.institutionId, integration);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="api_allowed_origins.csv"');
    const header = 'id,integration,kind,value\n';
    const csv = data.map((o) => `"${o.id}","${o.integration}","${o.kind}","${o.value}"`).join('\n');
    res.send(header + csv);
  }

  @Get('allowed-origins/:id')
  @ApiOperation({ summary: 'Get single allowed origin' })
  @RequirePermission('access_management.api_allowed_origin.view')
  async getAllowedOrigin(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.getAllowedOrigin(tenant.institutionId, id);
  }

  @Post('allowed-origins')
  @ApiOperation({ summary: 'Add allowed origin domain or IP' })
  @RequirePermission('access_management.api_allowed_origin.create')
  async createAllowedOrigin(@CurrentTenant() tenant: any, @Body() dto: CreateAllowedOriginDto) {
    return this.service.createAllowedOrigin(tenant.institutionId, dto);
  }

  @Put('allowed-origins/:id')
  @ApiOperation({ summary: 'Update allowed origin' })
  @RequirePermission('access_management.api_allowed_origin.update')
  async updateAllowedOrigin(
    @CurrentTenant() tenant: any,
    @Param('id') id: string,
    @Body() dto: UpdateAllowedOriginDto
  ) {
    return this.service.updateAllowedOrigin(tenant.institutionId, id, dto);
  }

  @Delete('allowed-origins/:id')
  @ApiOperation({ summary: 'Delete allowed origin' })
  @RequirePermission('access_management.api_allowed_origin.delete')
  async deleteAllowedOrigin(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.deleteAllowedOrigin(tenant.institutionId, id);
  }

  // =========================================================================
  // 6. REPORTS: MODULE AND USER WISE ACCESS REPORT
  // =========================================================================

  @Get('reports/module-user-access')
  @ApiOperation({ summary: 'Module and User Wise Access Report' })
  @RequirePermission('access_management.user_module_access.view')
  async getModuleUserAccessReport(
    @CurrentTenant() tenant: any,
    @Query('module_code') moduleCode?: string,
    @Query('user_id') userId?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.getModuleUserAccessReport(tenant.institutionId, {
      moduleCode,
      userId,
      search,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 50,
    });
  }

  @Get('reports/module-user-access/export')
  @ApiOperation({ summary: 'Export Module and User Wise Access Report matching filters as CSV' })
  @RequirePermission('access_management.user_module_access.export')
  async exportModuleUserAccessReport(
    @CurrentTenant() tenant: any,
    @Query('module_code') moduleCode: string | undefined,
    @Query('search') search: string | undefined,
    @Res() res: Response
  ) {
    const report = await this.service.getModuleUserAccessReport(tenant.institutionId, {
      moduleCode,
      search,
      page: 1,
      limit: 1000,
    });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="module_user_access_report.csv"');
    const header = 'user_id,username,full_name,roles,modules_granted,has_active_lock,last_login,failed_logins\n';
    const csv = report.data
      .map(
        (r) =>
          `"${r.user_id}","${r.username}","${r.full_name}","${(r.roles || []).join(';')}","${(r.module_access || []).map((m: any) => m.module_code).join(';')}",${r.has_active_lock},"${r.last_succeeded_login || ''}",${r.failed_login_count || 0}`
      )
      .join('\n');
    res.send(header + csv);
  }

  @Post('reports/module-user-access/render-pdf')
  @ApiOperation({ summary: 'Render Module and User Wise Access Report to PDF in worker' })
  @RequirePermission('access_management.user_module_access.view')
  async renderAccessReportPdf(
    @CurrentTenant() tenant: any,
    @Body() body: { moduleCode?: string; search?: string }
  ) {
    return this.service.renderAccessReportPdf(tenant.institutionId, body || {});
  }

  // =========================================================================
  // 7. SECURITY TESTING
  // =========================================================================

  @Get('security-testing/faculty-compliance')
  @ApiOperation({ summary: 'Run faculty-side security and compliance verification for Access Management' })
  @RequirePermission('access_management.settings.configure')
  async getFacultyComplianceReport(@CurrentTenant() tenant: any) {
    return this.service.getFacultyComplianceReport(tenant.institutionId);
  }
}
