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
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { PersonaliseService } from './personalise.service.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import {
  UploadPersonaliseAssetDto,
  UpdateContactDetailsDto,
  UpdateDateOfBirthDto,
  UpdatePersonaliseMeDto,
  ChangePasswordDto,
  CreateUserPreferenceDto,
  UpdateUserPreferenceDto,
  UpdateSignedDocumentTemplateDto,
  SignDocumentDto,
  ImportPersonaliseRowsDto,
} from './dto/personalise.dto.js';

@ApiTags('Personalise')
@ApiBearerAuth()
@RequireModule('personalise')
@Controller('personalise')
export class PersonaliseController {
  constructor(private service: PersonaliseService) {}

  // =========================================================================
  // 1. NEW USER PROFILE INTERFACE (SELF-SERVICE)
  // =========================================================================

  @Get('me')
  @ApiOperation({
    summary:
      'Get signed-in user personalise profile: photo, contact details, DOB, preferences, digital signature, and completion %',
  })
  @RequirePermission('personalise.user_preference.view')
  async getMe(@CurrentUser() user: any) {
    return this.service.getMyPersonaliseProfile(user);
  }

  @Put('me')
  @ApiOperation({ summary: 'Update personalise profile details and preferences' })
  @RequirePermission('personalise.user_preference.update')
  async updateMe(@CurrentUser() user: any, @Body() dto: UpdatePersonaliseMeDto) {
    return this.service.updateMyPersonaliseProfile(user, dto);
  }

  @Put('me/contact')
  @ApiOperation({ summary: 'Add or update contact details and notification channels' })
  @RequirePermission('personalise.user_preference.update')
  async updateContact(@CurrentUser() user: any, @Body() dto: UpdateContactDetailsDto) {
    return this.service.updateMyContactDetails(user, dto);
  }

  @Put('me/dob')
  @ApiOperation({ summary: 'Add or update date of birth and gender' })
  @RequirePermission('personalise.user_preference.update')
  async updateDob(@CurrentUser() user: any, @Body() dto: UpdateDateOfBirthDto) {
    return this.service.updateMyDateOfBirth(user, dto);
  }

  @Post('me/photo')
  @ApiOperation({ summary: 'Add or update profile picture' })
  @RequirePermission('personalise.user_preference.update')
  async uploadPhoto(@CurrentUser() user: any, @Body() dto: UploadPersonaliseAssetDto) {
    return this.service.uploadProfilePicture(user, dto);
  }

  @Delete('me/photo')
  @ApiOperation({ summary: 'Remove profile picture' })
  @RequirePermission('personalise.user_preference.update')
  async removePhoto(@CurrentUser() user: any) {
    return this.service.removeProfilePicture(user);
  }

  @Post('me/signature')
  @ApiOperation({ summary: 'Add or update digital signature image for certificates and letters' })
  @RequirePermission('personalise.user_preference.update')
  async uploadSignature(@CurrentUser() user: any, @Body() dto: UploadPersonaliseAssetDto) {
    return this.service.uploadDigitalSignature(user, dto);
  }

  @Delete('me/signature')
  @ApiOperation({ summary: 'Remove digital signature' })
  @RequirePermission('personalise.user_preference.update')
  async removeSignature(@CurrentUser() user: any) {
    return this.service.removeDigitalSignature(user);
  }

  @Post('change-password')
  @ApiOperation({
    summary: 'Change password (verifies current password and revokes all other active sessions)',
  })
  @RequirePermission('personalise.user_preference.update')
  async changePassword(
    @CurrentUser() user: any,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response
  ) {
    const result = await this.service.changePassword(user, dto);
    res.cookie('campus_session', result.token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 12 * 60 * 60 * 1000,
    });
    return result;
  }

  // =========================================================================
  // 2. DIGITAL SIGNATURE ON CERTIFICATES & LETTERS (document_template + PDF)
  // =========================================================================

  @Get('templates/signed-document')
  @ApiOperation({
    summary:
      'Preview editable certificate or official letter document_template merged with user digital signature',
  })
  @RequirePermission('personalise.user_preference.view')
  async getSignedDocumentTemplate(
    @CurrentUser() user: any,
    @Query('kind') kind?: 'certificate' | 'letter',
    @Query('recipient_name') recipientName?: string
  ) {
    const validKind = kind === 'letter' ? 'letter' : 'certificate';
    return this.service.getSignedDocumentTemplate(
      user,
      validKind,
      recipientName || 'Rohan Deshmukh'
    );
  }

  @Put('templates/signed-document')
  @ApiOperation({ summary: 'Edit signed certificate or official letter document_template' })
  @RequirePermission('personalise.settings.configure')
  async updateSignedDocumentTemplate(
    @CurrentUser() user: any,
    @Body() dto: UpdateSignedDocumentTemplateDto
  ) {
    return this.service.updateSignedDocumentTemplate(user, dto);
  }

  @Post('sign-document')
  @ApiOperation({
    summary:
      'Sign a certificate or official letter using the user digital signature file and queue PDF in worker',
  })
  @RequirePermission('personalise.user_preference.update')
  async signDocument(@CurrentUser() user: any, @Body() dto: SignDocumentDto) {
    return this.service.signAndRenderDocumentPdf(user, dto);
  }

  // =========================================================================
  // 3. USER PREFERENCES CRUD, IMPORT & EXPORT (user_preference)
  // =========================================================================

  @Get('preferences')
  @ApiOperation({ summary: 'List user preferences with search, filters, sort, and pagination' })
  @RequirePermission('personalise.user_preference.view')
  async listPreferences(
    @CurrentUser() user: any,
    @Query('search') search?: string,
    @Query('language') language?: string,
    @Query('theme') theme?: string,
    @Query('has_photo') hasPhoto?: string,
    @Query('has_signature') hasSignature?: string,
    @Query('sort_by') sortBy?: string,
    @Query('sort_dir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listPreferences(user, {
      search,
      language,
      theme,
      hasPhoto: hasPhoto === 'true' ? true : hasPhoto === 'false' ? false : undefined,
      hasSignature: hasSignature === 'true' ? true : hasSignature === 'false' ? false : undefined,
      sortBy,
      sortDir,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('preferences/export')
  @ApiOperation({ summary: 'Export user preferences matching on-screen filters as CSV' })
  @RequirePermission('personalise.user_preference.export')
  async exportPreferences(
    @CurrentUser() user: any,
    @Query('search') search: string | undefined,
    @Query('language') language: string | undefined,
    @Query('theme') theme: string | undefined,
    @Res() res: Response
  ) {
    const data = await this.service.exportPreferences(user, { search, language, theme });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="user_preferences.csv"');
    const header =
      'user_id,username,full_name,email,phone,date_of_birth,language,theme,notify_email,notify_push,has_photo,has_signature\n';
    const csv = data
      .map(
        (r: any) =>
          `"${r.user_id}","${r.username}","${(r.full_name || '').trim().replace(/"/g, '""')}","${r.email || ''}","${r.phone || ''}","${r.date_of_birth ? String(r.date_of_birth).slice(0, 10) : ''}","${r.language}","${r.theme}",${r.notify_email},${r.notify_push},${Boolean(r.photo_file_id)},${Boolean(r.signature_file_id)}`
      )
      .join('\n');
    res.send(header + csv);
  }

  @Get('preferences/import/template')
  @ApiOperation({ summary: 'Download CSV template for user preferences import' })
  @RequirePermission('personalise.user_preference.view')
  async downloadPreferencesTemplate(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="user_preferences_import_template.csv"'
    );
    res.send(
      'username,language,theme,notify_email,notify_push,phone,date_of_birth\n"faculty1@demo_auto.edu","en","light",true,true,"+91 9888800001","1990-05-15"\n'
    );
  }

  @Post('preferences/import')
  @ApiOperation({ summary: 'Import user preferences in batch with validation' })
  @RequirePermission('personalise.settings.configure')
  async importPreferences(
    @CurrentUser() user: any,
    @Body() body: ImportPersonaliseRowsDto
  ) {
    return this.service.importPreferences(body.data, user);
  }

  @Get('preferences/import/:jobId/errors')
  @ApiOperation({ summary: 'Download user preference import validation errors as CSV' })
  @RequirePermission('personalise.user_preference.view')
  async downloadPreferenceImportErrors(@Param('jobId') jobId: string, @Res() res: Response) {
    const job = await this.service.getImportJobErrors(jobId);
    const errs: Array<{ row: number; error: string }> = job.errors || [];
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="personalise_import_errors_${jobId}.csv"`
    );
    res.send(
      'row,error\n' + errs.map((e) => `${e.row},"${(e.error || '').replace(/"/g, '""')}"`).join('\n')
    );
  }

  @Get('preferences/:userId')
  @ApiOperation({ summary: 'Get single user preference record' })
  @RequirePermission('personalise.user_preference.view')
  async getPreference(@CurrentUser() user: any, @Param('userId') userId: string) {
    return this.service.getPreference(userId, user);
  }

  @Post('preferences')
  @ApiOperation({ summary: 'Create or upsert user preference record' })
  @RequirePermission('personalise.user_preference.create')
  async createPreference(
    @CurrentUser() user: any,
    @Body() dto: CreateUserPreferenceDto
  ) {
    return this.service.createPreference(dto, user);
  }

  @Put('preferences/:userId')
  @ApiOperation({ summary: 'Update user preference record' })
  @RequirePermission('personalise.user_preference.update')
  async updatePreference(
    @CurrentUser() user: any,
    @Param('userId') userId: string,
    @Body() dto: UpdateUserPreferenceDto
  ) {
    return this.service.updatePreference(userId, dto, user);
  }

  @Delete('preferences/:userId')
  @ApiOperation({ summary: 'Delete user preference record' })
  @RequirePermission('personalise.user_preference.delete')
  async deletePreference(@CurrentUser() user: any, @Param('userId') userId: string) {
    return this.service.deletePreference(userId, user);
  }

  // =========================================================================
  // 4. STUDENT & FACULTY SECURITY AND COMPLIANCE ENHANCEMENT
  // =========================================================================

  @Get('security-testing/compliance')
  @ApiOperation({
    summary:
      'Run Student Side and Faculty Side security and compliance verification for Personalise',
  })
  @RequirePermission('personalise.settings.configure')
  async getSecurityComplianceReport() {
    return this.service.getSecurityComplianceReport();
  }
}
