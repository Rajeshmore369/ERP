import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Public } from '../common/decorators/public-route.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { OnlineCoursesService } from './online-courses.service.js';
import {
  CreateExternalEnrollmentDto,
  OnlineCoursesImportCsvDto,
  PrintOnlineCoursesDto,
  PublicLearnerLoginDto,
  PublicLearnerSignupDto,
  PublicRateOnlineCourseDto,
  PublicRecordCourseProgressDto,
  PublicUpdateLearnerProfileDto,
  PublishOnlineCourseDto,
  ResetExternalLearnerPasswordDto,
  UpdateExternalEnrollmentDto,
  UpdateOnlineCoursesSettingsDto,
  UpsertExternalLearnerDto,
  UpsertOnlineCourseDto,
  UpsertOnlineCoursesTemplateDto,
} from './dto/online-courses.dto.js';

@ApiTags('Online courses (public)')
@ApiBearerAuth()
@RequireModule('online_courses')
@Controller('online-courses')
export class OnlineCoursesController {
  constructor(private readonly service: OnlineCoursesService) {}

  // =========================================================================
  // 1. DASHBOARD, SETTINGS, TEMPLATES, PRINT & IMPORT ERRORS
  // =========================================================================

  @Get('dashboard')
  @ApiOperation({
    summary: 'Online courses dashboard across public/global lms_course, external_learner, and lms_enrollment',
  })
  @RequirePermission('online_courses.lms_course.view')
  async getDashboard(@CurrentUser() user: any) {
    return this.service.getDashboard(user);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get public online courses portal & external learner sign-up settings' })
  @RequirePermission('online_courses.lms_course.view')
  async getSettings() {
    return this.service.getSettings();
  }

  @Put('settings')
  @ApiOperation({ summary: 'Configure public online courses sign-up rules, certificate auto-issue, and branding' })
  @RequirePermission('online_courses.settings.configure')
  async updateSettings(@Body() dto: UpdateOnlineCoursesSettingsDto, @CurrentUser() user: any) {
    return this.service.updateSettings(dto, user);
  }

  @Get('templates')
  @ApiOperation({ summary: 'List editable document_template designs for online course certificates and catalogue PDFs' })
  @RequirePermission('online_courses.lms_course.view')
  async listTemplates(@CurrentUser() user: any) {
    return this.service.listTemplates(user);
  }

  @Post('templates')
  @ApiOperation({ summary: 'Create or update an editable online_courses document_template' })
  @RequirePermission('online_courses.settings.configure')
  async upsertTemplate(@Body() dto: UpsertOnlineCoursesTemplateDto, @CurrentUser() user: any) {
    return this.service.upsertTemplate(dto, user);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render completion certificate, course QR poster, or public catalogue brochure to PDF' })
  @RequirePermission('online_courses.lms_course.view')
  async printDocument(@Body() dto: PrintOnlineCoursesDto, @CurrentUser() user: any) {
    return this.service.printDocument(dto, user);
  }

  @Get('import-jobs/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV validation error file for an online_courses import job' })
  @RequirePermission('online_courses.lms_course.view')
  async downloadImportJobErrors(@Param('jobId') jobId: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.service.getImportJobErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="online_courses_import_errors_${jobId}.csv"`);
    return csv;
  }

  // =========================================================================
  // 2. CREATE COURSES — PUBLIC & GLOBAL COURSES (lms_course)
  // =========================================================================

  @Get('courses/import/template')
  @ApiOperation({ summary: 'Download CSV template for bulk importing public/global online courses' })
  @RequirePermission('online_courses.lms_course.view')
  async downloadCoursesImportTemplate(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="online_courses_import_template.csv"');
    return this.service.getCoursesImportTemplateCsv();
  }

  @Post('courses/import')
  @ApiOperation({ summary: 'Import public/global online courses from CSV with row-level validation' })
  @RequirePermission('online_courses.lms_course.create')
  async importCourses(@Body() dto: OnlineCoursesImportCsvDto, @CurrentUser() user: any) {
    return this.service.importCoursesCsv(dto, user);
  }

  @Get('courses/export')
  @ApiOperation({ summary: 'Export public/global online courses matching on-screen filters as CSV' })
  @RequirePermission('online_courses.lms_course.export')
  async exportCourses(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.service.exportCoursesCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="online_courses_export.csv"');
    return csv;
  }

  @Get('courses')
  @ApiOperation({ summary: 'List public and global online courses with search, filters, sort, and pagination' })
  @RequirePermission('online_courses.lms_course.view')
  async listCourses(@Query() query: Record<string, any>) {
    return this.service.listCourses(query);
  }

  @Get('courses/:id/qr')
  @ApiOperation({ summary: 'Get shareable public course link and QR code SVG' })
  @RequirePermission('online_courses.lms_course.view')
  async getCourseQr(@Param('id') id: string) {
    return this.service.getCourseQr(id);
  }

  @Post('courses/:id/publish')
  @ApiOperation({ summary: 'Publish or unpublish a public/global online course' })
  @RequirePermission('online_courses.lms_course.update')
  async publishCourse(@Param('id') id: string, @Body() dto: PublishOnlineCourseDto, @CurrentUser() user: any) {
    return this.service.publishCourse(id, dto, user);
  }

  @Get('courses/:id')
  @ApiOperation({ summary: 'Get public/global online course details, curriculum modules, and external enrollments' })
  @RequirePermission('online_courses.lms_course.view')
  async getCourse(@Param('id') id: string) {
    return this.service.getCourse(id);
  }

  @Post('courses')
  @ApiOperation({ summary: 'Create a public or global online course (or promote an institute course)' })
  @RequirePermission('online_courses.lms_course.create')
  async createCourse(@Body() dto: UpsertOnlineCourseDto, @CurrentUser() user: any) {
    return this.service.upsertCourse(dto, user);
  }

  @Put('courses/:id')
  @ApiOperation({ summary: 'Update a public or global online course' })
  @RequirePermission('online_courses.lms_course.update')
  async updateCourse(@Param('id') id: string, @Body() dto: UpsertOnlineCourseDto, @CurrentUser() user: any) {
    return this.service.upsertCourse(dto, user, id);
  }

  @Delete('courses/:id')
  @ApiOperation({ summary: 'Delete an online course (or unpublish/deactivate if enrollments exist)' })
  @RequirePermission('online_courses.lms_course.delete')
  async deleteCourse(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deleteCourse(id, user);
  }

  // =========================================================================
  // 3. EXTERNAL LEARNERS DIRECTORY & SIGN-UP MANAGEMENT (external_learner)
  // =========================================================================

  @Get('learners/import/template')
  @ApiOperation({ summary: 'Download CSV template for importing external learners' })
  @RequirePermission('online_courses.external_learner.view')
  async downloadLearnersImportTemplate(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="external_learners_import_template.csv"');
    return this.service.getLearnersImportTemplateCsv();
  }

  @Post('learners/import')
  @ApiOperation({ summary: 'Bulk import external learners from CSV with validation and optional auto-enrolment' })
  @RequirePermission('online_courses.external_learner.create')
  async importLearners(@Body() dto: OnlineCoursesImportCsvDto, @CurrentUser() user: any) {
    return this.service.importLearnersCsv(dto, user);
  }

  @Get('learners/export')
  @ApiOperation({ summary: 'Export external learners matching on-screen filters as CSV' })
  @RequirePermission('online_courses.external_learner.export')
  async exportLearners(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.service.exportLearnersCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="external_learners_export.csv"');
    return csv;
  }

  @Get('learners')
  @ApiOperation({ summary: 'List external learners with search, filters, sort, and pagination' })
  @RequirePermission('online_courses.external_learner.view')
  async listLearners(@Query() query: Record<string, any>) {
    return this.service.listExternalLearners(query);
  }

  @Post('learners/:id/reset-password')
  @ApiOperation({ summary: 'Reset password for an external learner account' })
  @RequirePermission('online_courses.external_learner.update')
  async resetLearnerPassword(
    @Param('id') id: string,
    @Body() dto: ResetExternalLearnerPasswordDto,
    @CurrentUser() user: any
  ) {
    return this.service.resetExternalLearnerPassword(id, dto, user);
  }

  @Get('learners/:id')
  @ApiOperation({ summary: 'Get external learner details and course enrollment history' })
  @RequirePermission('online_courses.external_learner.view')
  async getLearner(@Param('id') id: string) {
    return this.service.getExternalLearner(id);
  }

  @Post('learners')
  @ApiOperation({ summary: 'Register a new external learner account' })
  @RequirePermission('online_courses.external_learner.create')
  async createLearner(@Body() dto: UpsertExternalLearnerDto, @CurrentUser() user: any) {
    return this.service.upsertExternalLearner(dto, user);
  }

  @Put('learners/:id')
  @ApiOperation({ summary: 'Update external learner profile' })
  @RequirePermission('online_courses.external_learner.update')
  async updateLearner(@Param('id') id: string, @Body() dto: UpsertExternalLearnerDto, @CurrentUser() user: any) {
    return this.service.upsertExternalLearner(dto, user, id);
  }

  @Delete('learners/:id')
  @ApiOperation({ summary: 'Delete external learner account and associated external enrollments' })
  @RequirePermission('online_courses.external_learner.delete')
  async deleteLearner(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deleteExternalLearner(id, user);
  }

  // =========================================================================
  // 4. EXTERNAL LEARNER ENROLLMENTS (lms_enrollment)
  // =========================================================================

  @Get('enrollments/import/template')
  @ApiOperation({ summary: 'Download CSV template for bulk importing external learner enrollments' })
  @RequirePermission('online_courses.lms_enrollment.view')
  async downloadEnrollmentsImportTemplate(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="external_enrollments_import_template.csv"');
    return this.service.getEnrollmentsImportTemplateCsv();
  }

  @Post('enrollments/import')
  @ApiOperation({ summary: 'Bulk import external learner course enrollments from CSV' })
  @RequirePermission('online_courses.lms_enrollment.create')
  async importEnrollments(@Body() dto: OnlineCoursesImportCsvDto, @CurrentUser() user: any) {
    return this.service.importEnrollmentsCsv(dto, user);
  }

  @Get('enrollments/export')
  @ApiOperation({ summary: 'Export external learner enrollments matching on-screen filters as CSV' })
  @RequirePermission('online_courses.lms_enrollment.export')
  async exportEnrollments(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.service.exportEnrollmentsCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="external_enrollments_export.csv"');
    return csv;
  }

  @Get('enrollments')
  @ApiOperation({ summary: 'List external learner enrollments with search, filters, sort, and pagination' })
  @RequirePermission('online_courses.lms_enrollment.view')
  async listEnrollments(@Query() query: Record<string, any>) {
    return this.service.listEnrollments(query);
  }

  @Post('enrollments/:id/issue-certificate')
  @ApiOperation({ summary: 'Issue and render completion certificate PDF for a completed external enrollment' })
  @RequirePermission('online_courses.lms_enrollment.update')
  async issueCertificate(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.issueEnrollmentCertificate(id, user);
  }

  @Get('enrollments/:id')
  @ApiOperation({ summary: 'Get external learner enrollment details and lesson completion progress' })
  @RequirePermission('online_courses.lms_enrollment.view')
  async getEnrollment(@Param('id') id: string) {
    return this.service.getEnrollment(id);
  }

  @Post('enrollments')
  @ApiOperation({ summary: 'Enrol an external learner into a public or global online course' })
  @RequirePermission('online_courses.lms_enrollment.create')
  async createEnrollment(@Body() dto: CreateExternalEnrollmentDto, @CurrentUser() user: any) {
    return this.service.createEnrollment(dto, user);
  }

  @Put('enrollments/:id')
  @ApiOperation({ summary: 'Update external learner enrollment progress, points, or completion status' })
  @RequirePermission('online_courses.lms_enrollment.update')
  async updateEnrollment(
    @Param('id') id: string,
    @Body() dto: UpdateExternalEnrollmentDto,
    @CurrentUser() user: any
  ) {
    return this.service.updateEnrollment(id, dto, user);
  }

  @Delete('enrollments/:id')
  @ApiOperation({ summary: 'Remove external learner enrollment from an online course' })
  @RequirePermission('online_courses.lms_enrollment.delete')
  async deleteEnrollment(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deleteEnrollment(id, user);
  }

  // =========================================================================
  // 5. PUBLIC CATALOGUE, EXTERNAL LEARNER SIGN-UP, LOG-IN & LEARNING PORTAL
  // =========================================================================

  @Public()
  @Get('public/catalogue')
  @ApiOperation({ summary: 'Public course catalogue listing published public and global online courses' })
  async getPublicCatalogue(
    @Query() query: Record<string, any>,
    @Headers('authorization') authHeader: string | undefined,
    @Req() req: Request
  ) {
    return this.service.getPublicCatalogue(query, authHeader, req.cookies);
  }

  @Public()
  @Post('public/signup')
  @ApiOperation({ summary: 'External learner public sign-up with optional instant course enrolment' })
  async publicSignup(@Body() dto: PublicLearnerSignupDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.service.publicSignup(dto);
    res.cookie('campus_learner_session', result.token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    return result;
  }

  @Public()
  @Post('public/login')
  @ApiOperation({ summary: 'External learner public sign-in returning learner JWT session' })
  async publicLogin(@Body() dto: PublicLearnerLoginDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.service.publicLogin(dto);
    res.cookie('campus_learner_session', result.token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    return result;
  }

  @Public()
  @Post('public/logout')
  @ApiOperation({ summary: 'Sign out external learner session' })
  async publicLogout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie('campus_learner_session');
    return { logged_out: true };
  }

  @Public()
  @Get('public/me')
  @ApiOperation({ summary: 'Get signed-in external learner profile and enrolled courses' })
  async getPublicMe(@Headers('authorization') authHeader: string | undefined, @Req() req: Request) {
    return this.service.getPublicLearnerMe(authHeader, req.cookies);
  }

  @Public()
  @Put('public/me')
  @ApiOperation({ summary: 'Update signed-in external learner profile or password' })
  async updatePublicMe(
    @Body() dto: PublicUpdateLearnerProfileDto,
    @Headers('authorization') authHeader: string | undefined,
    @Req() req: Request
  ) {
    return this.service.updatePublicLearnerMe(dto, authHeader, req.cookies);
  }

  @Public()
  @Post('public/courses/:slug/enroll')
  @ApiOperation({ summary: 'Self-enrol signed-in external learner into a published public/global course' })
  async publicSelfEnroll(
    @Param('slug') slug: string,
    @Headers('authorization') authHeader: string | undefined,
    @Req() req: Request
  ) {
    return this.service.publicSelfEnroll(slug, authHeader, req.cookies);
  }

  @Public()
  @Get('public/courses/:slug/learn')
  @ApiOperation({ summary: 'Load interactive course player and lesson progress for an enrolled external learner' })
  async getPublicCoursePlayer(
    @Param('slug') slug: string,
    @Headers('authorization') authHeader: string | undefined,
    @Req() req: Request
  ) {
    return this.service.getPublicCoursePlayer(slug, authHeader, req.cookies);
  }

  @Public()
  @Post('public/courses/:slug/rate')
  @ApiOperation({ summary: 'Submit or update external learner course rating and review' })
  async publicRateCourse(
    @Param('slug') slug: string,
    @Body() dto: PublicRateOnlineCourseDto,
    @Headers('authorization') authHeader: string | undefined,
    @Req() req: Request
  ) {
    return this.service.publicRateCourse(slug, dto, authHeader, req.cookies);
  }

  @Public()
  @Get('public/courses/:slug')
  @ApiOperation({ summary: 'Get published public/global course details, syllabus outline, and reviews by slug' })
  async getPublicCourseBySlug(
    @Param('slug') slug: string,
    @Headers('authorization') authHeader: string | undefined,
    @Req() req: Request
  ) {
    return this.service.getPublicCourseBySlug(slug, authHeader, req.cookies);
  }

  @Public()
  @Post('public/enrollments/:id/progress')
  @ApiOperation({ summary: 'Record external learner lesson completion and update course progress' })
  async publicRecordProgress(
    @Param('id') id: string,
    @Body() dto: PublicRecordCourseProgressDto,
    @Headers('authorization') authHeader: string | undefined,
    @Req() req: Request
  ) {
    return this.service.publicRecordProgress(id, dto, authHeader, req.cookies);
  }

  @Public()
  @Post('public/enrollments/:id/certificate')
  @ApiOperation({ summary: 'Generate and download PDF completion certificate for a completed external enrollment' })
  async publicDownloadCertificate(
    @Param('id') id: string,
    @Headers('authorization') authHeader: string | undefined,
    @Req() req: Request
  ) {
    return this.service.publicDownloadCertificate(id, authHeader, req.cookies);
  }
}
