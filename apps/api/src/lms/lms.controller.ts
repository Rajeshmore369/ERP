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
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { LmsService } from './lms.service.js';
import { LmsReportsService } from './lms-reports.service.js';
import {
  LmsAssignEmployeeCourseDto,
  LmsAssignLearnersDto,
  LmsBulkUnassignLearnersDto,
  LmsCreateCollaborationRequestDto,
  LmsDecideCollaborationRequestDto,
  LmsEnrollGlobalLearnerDto,
  LmsImportCsvDto,
  LmsLinkCourseSyllabusUnitsDto,
  LmsPrintDto,
  LmsRecordProgressDto,
  LmsReorderItemsDto,
  LmsRestoreLearnerDto,
  LmsReviewContentDto,
  LmsSelfEnrollDto,
  LmsUnassignPreviousBatchDto,
  LmsUpdateAssignmentInstructorDto,
  LmsUpdateCourseConfigDto,
  LmsUpsertApproverDto,
  LmsUpsertBadgeDto,
  LmsUpsertCertificateTemplateDto,
  LmsUpsertCollaboratorDto,
  LmsUpsertContentDto,
  LmsUpsertCourseDto,
  LmsUpsertDiscussionDto,
  LmsUpsertModuleDto,
  LmsUpsertRatingDto,
  LmsUpsertSyllabusLinkDto,
} from './dto/lms.dto.js';

@ApiTags('Learning management')
@ApiBearerAuth()
@RequireModule('lms')
@Controller('lms')
export class LmsController {
  constructor(
    private readonly core: LmsService,
    private readonly reports: LmsReportsService
  ) {}

  // =========================================================================
  // 1. DASHBOARD, SECURITY / COMPLIANCE & IMPORT ERROR DOWNLOAD
  // =========================================================================

  @Get('dashboard')
  @ApiOperation({
    summary:
      'LMS Module Overview, Tutorial, Public Courses with QR Code, My Courses, My Learnings, Global & Institute Courses, and Security/Compliance',
  })
  @RequirePermission('lms.lms_course.view')
  async getDashboard(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.getDashboard(query, user);
  }

  @Get('security-testing/compliance')
  @ApiOperation({
    summary: 'Verify Student Side and Faculty Side security, RLS isolation, and upload compliance controls',
  })
  @RequirePermission('lms.settings.configure')
  async verifyCompliance() {
    return this.core.getSecurityComplianceVerification();
  }

  @Get('import-jobs/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV error file for an LMS import job' })
  @RequirePermission('lms.lms_course.view')
  async downloadImportJobErrors(@Param('jobId') jobId: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.core.getImportJobErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="lms_import_errors_${jobId}.csv"`);
    return csv;
  }

  // =========================================================================
  // 2. CREATED COURSES (lms_course)
  // =========================================================================

  @Get('courses/export')
  @ApiOperation({ summary: 'Export LMS courses matching on-screen filters as CSV' })
  @RequirePermission('lms.lms_course.export')
  async exportCourses(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportCoursesCsv(query, user);
  }

  @Get('courses')
  @ApiOperation({ summary: 'List LMS courses with search, visibility/status/owner filters, sort, and pagination' })
  @RequirePermission('lms.lms_course.view')
  async listCourses(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.listCourses(query, user);
  }

  @Get('courses/:id/qr')
  @ApiOperation({ summary: 'Generate Public/Global Course shareable URL and QR Code SVG' })
  @RequirePermission('lms.lms_course.view')
  async getCourseQr(@Param('id') id: string) {
    return this.core.getCourseQr(id);
  }

  @Get('courses/:id/preview')
  @ApiOperation({
    summary:
      'Preview Course in learner mode with sequential lock simulation, dynamic watermark, and Mobile Notes PDF Viewing Enhancement',
  })
  @RequirePermission('lms.lms_course.view')
  async previewCourse(@Param('id') id: string, @CurrentUser() user: any) {
    return this.core.getCoursePreview(id, user);
  }

  @Put('courses/:id/configuration')
  @ApiOperation({ summary: 'Update Course Configuration (visibility, restrictions, attempts, certificate template, badges)' })
  @RequirePermission('lms.settings.configure')
  async updateCourseConfig(@Param('id') id: string, @Body() dto: LmsUpdateCourseConfigDto) {
    return this.core.updateCourseConfiguration(id, dto);
  }

  @Post('courses/:id/link-syllabus-units')
  @ApiOperation({ summary: 'Link Course to Multiple Syllabus Units' })
  @RequirePermission('lms.lms_unit_syllabus_link.create')
  async linkCourseSyllabusUnits(@Param('id') id: string, @Body() dto: LmsLinkCourseSyllabusUnitsDto) {
    return this.core.linkCourseToMultipleSyllabusUnits(id, dto);
  }

  @Put('courses/:id/modules/reorder')
  @ApiOperation({ summary: 'Learning Material Sequence Management: reorder course units' })
  @RequirePermission('lms.lms_module.update')
  async reorderModules(@Param('id') id: string, @Body() dto: LmsReorderItemsDto) {
    return this.core.reorderModules(id, dto.ordered_ids);
  }

  @Get('courses/:id/unassigned-learners')
  @ApiOperation({ summary: 'List unassigned students and instructors available to assign to this course' })
  @RequirePermission('lms.lms_enrollment.view')
  async listUnassignedLearners(@Param('id') id: string, @Query() query: Record<string, any>) {
    return this.core.listUnassignedLearners(id, query);
  }

  @Get('courses/:id/learners-roster/export')
  @ApiOperation({ summary: 'Export Student/Instructor assigned & unassigned list for a course' })
  @RequirePermission('lms.lms_enrollment.export')
  async exportCourseLearnersRoster(
    @Param('id') id: string,
    @Query() query: Record<string, any>,
    @CurrentUser() user: any
  ) {
    return this.core.exportLearnersRosterCsv(id, query, user);
  }

  @Post('courses/:id/learners/assign')
  @ApiOperation({ summary: 'Assign Institute Student Learners or Instructor Learners to course' })
  @RequirePermission('lms.lms_enrollment.create')
  async assignLearners(@Param('id') id: string, @Body() dto: LmsAssignLearnersDto) {
    return this.core.assignLearnersToCourse(id, dto);
  }

  @Post('courses/:id/learners/global-enroll')
  @ApiOperation({ summary: 'Enroll Self-Enrolled Global External Learner on global/public course' })
  @RequirePermission('lms.lms_enrollment.create')
  async enrollGlobalLearner(@Param('id') id: string, @Body() dto: LmsEnrollGlobalLearnerDto) {
    return this.core.enrollGlobalLearner(id, dto);
  }

  @Post('courses/:id/learners/restore')
  @ApiOperation({ summary: 'Restore Inactive Self-Enrolled Student back into course preserving progress' })
  @RequirePermission('lms.lms_enrollment.update')
  async restoreInactiveLearner(@Param('id') id: string, @Body() dto: LmsRestoreLearnerDto) {
    return this.core.restoreInactiveLearner(id, dto.person_id);
  }

  @Post('courses/:id/learners/bulk-unassign')
  @ApiOperation({ summary: 'Bulk remove/unassign learners from course' })
  @RequirePermission('lms.lms_enrollment.delete')
  async bulkUnassignLearners(@Param('id') id: string, @Body() dto: LmsBulkUnassignLearnersDto) {
    return this.core.bulkUnassignLearners(id, dto);
  }

  @Post('courses/:id/learners/unassign-previous-batch')
  @ApiOperation({ summary: 'Course Assignment – Previous Student Unassignment Workaround' })
  @RequirePermission('lms.lms_enrollment.delete')
  async unassignPreviousBatch(@Param('id') id: string, @Body() dto: LmsUnassignPreviousBatchDto) {
    return this.core.unassignPreviousBatchLearners(id, dto);
  }

  @Get('courses/:id')
  @ApiOperation({ summary: 'Get full LMS course details including sequenced units, contents, syllabus links, and collaborators' })
  @RequirePermission('lms.lms_course.view')
  async getCourse(@Param('id') id: string) {
    return this.core.getCourse(id);
  }

  @Post('courses')
  @ApiOperation({ summary: 'Create LMS Course' })
  @RequirePermission('lms.lms_course.create')
  async createCourse(@Body() dto: LmsUpsertCourseDto, @CurrentUser() user: any) {
    return this.core.upsertCourse(dto, user);
  }

  @Put('courses/:id')
  @ApiOperation({ summary: 'Update LMS Course' })
  @RequirePermission('lms.lms_course.update')
  async updateCourse(@Param('id') id: string, @Body() dto: LmsUpsertCourseDto, @CurrentUser() user: any) {
    return this.core.upsertCourse(dto, user, id);
  }

  @Delete('courses/:id')
  @ApiOperation({ summary: 'Delete or deactivate LMS Course' })
  @RequirePermission('lms.lms_course.delete')
  async deleteCourse(@Param('id') id: string) {
    return this.core.deleteCourse(id);
  }

  // =========================================================================
  // 3. COURSE UNITS (lms_module) & SYLLABUS LINKS (lms_unit_syllabus_link)
  // =========================================================================

  @Get('modules/export')
  @ApiOperation({ summary: 'Export LMS units as CSV' })
  @RequirePermission('lms.lms_module.export')
  async exportModules(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportModulesCsv(query, user);
  }

  @Get('modules')
  @ApiOperation({ summary: 'List LMS course units' })
  @RequirePermission('lms.lms_module.view')
  async listModules(@Query() query: Record<string, any>) {
    return this.core.listModules(query);
  }

  @Put('modules/:id/contents/reorder')
  @ApiOperation({ summary: 'Learning Material Sequence Management: reorder content materials inside unit' })
  @RequirePermission('lms.lms_content.update')
  async reorderContents(@Param('id') id: string, @Body() dto: LmsReorderItemsDto) {
    return this.core.reorderContents(id, dto.ordered_ids);
  }

  @Get('modules/:id')
  @ApiOperation({ summary: 'Get LMS unit details' })
  @RequirePermission('lms.lms_module.view')
  async getModule(@Param('id') id: string) {
    return this.core.getModule(id);
  }

  @Post('modules')
  @ApiOperation({ summary: 'Add Unit to LMS Course' })
  @RequirePermission('lms.lms_module.create')
  async createModule(@Body() dto: LmsUpsertModuleDto) {
    return this.core.upsertModule(dto);
  }

  @Put('modules/:id')
  @ApiOperation({ summary: 'Modify LMS Course Unit' })
  @RequirePermission('lms.lms_module.update')
  async updateModule(@Param('id') id: string, @Body() dto: LmsUpsertModuleDto) {
    return this.core.upsertModule(dto, id);
  }

  @Delete('modules/:id')
  @ApiOperation({ summary: 'Delete LMS Course Unit' })
  @RequirePermission('lms.lms_module.delete')
  async deleteModule(@Param('id') id: string) {
    return this.core.deleteModule(id);
  }

  @Get('syllabus-links/export')
  @ApiOperation({ summary: 'Export LMS Unit to Academic Syllabus links as CSV' })
  @RequirePermission('lms.lms_unit_syllabus_link.export')
  async exportSyllabusLinks(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportSyllabusLinksCsv(query, user);
  }

  @Get('syllabus-links')
  @ApiOperation({ summary: 'List LMS Unit to Academic Syllabus links' })
  @RequirePermission('lms.lms_unit_syllabus_link.view')
  async listSyllabusLinks(@Query() query: Record<string, any>) {
    return this.core.listSyllabusLinks(query);
  }

  @Post('syllabus-links')
  @ApiOperation({ summary: 'Link LMS Unit to one or multiple Academic Syllabus units' })
  @RequirePermission('lms.lms_unit_syllabus_link.create')
  async createSyllabusLink(@Body() dto: LmsUpsertSyllabusLinkDto) {
    return this.core.upsertSyllabusLink(dto);
  }

  @Delete('syllabus-links/:moduleId/:syllabusUnitId')
  @ApiOperation({ summary: 'Unlink LMS Unit from Academic Syllabus unit' })
  @RequirePermission('lms.lms_unit_syllabus_link.delete')
  async deleteSyllabusLink(
    @Param('moduleId') moduleId: string,
    @Param('syllabusUnitId') syllabusUnitId: string
  ) {
    return this.core.deleteSyllabusLink(moduleId, syllabusUnitId);
  }

  // =========================================================================
  // 4. COURSE CONTENT, LMS TESTS & COURSE UNIT APPROVAL (lms_content, lms_content_review)
  // =========================================================================

  @Get('contents/export')
  @ApiOperation({ summary: 'Export LMS content items as CSV' })
  @RequirePermission('lms.lms_content.export')
  async exportContents(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportContentsCsv(query, user);
  }

  @Get('contents/questions/import/template')
  @ApiOperation({ summary: 'Download Excel-compatible CSV template for LMS Test Bulk Question Upload' })
  @RequirePermission('lms.lms_content.view')
  async downloadTestQuestionsTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.core.getTestQuestionsImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="lms_test_questions_template.csv"');
    return csv;
  }

  @Get('contents')
  @ApiOperation({ summary: 'List LMS contents with unit, kind, and approval_status filters' })
  @RequirePermission('lms.lms_content.view')
  async listContents(@Query() query: Record<string, any>) {
    return this.core.listContents(query);
  }

  @Post('contents/:id/mark-in-progress')
  @ApiOperation({ summary: 'Mark content authoring status as in_progress' })
  @RequirePermission('lms.lms_content.update')
  async markContentInProgress(@Param('id') id: string) {
    return this.core.markContentInProgress(id);
  }

  @Post('contents/:id/send-for-approval')
  @ApiOperation({ summary: 'Send Content for Approval to assigned LMS approvers' })
  @RequirePermission('lms.lms_content.update')
  async sendContentForApproval(@Param('id') id: string, @CurrentUser() user: any) {
    return this.core.sendContentForApproval(id, user);
  }

  @Post('contents/:id/review')
  @ApiOperation({ summary: 'Preview & Approve or Request for Change on LMS Unit Content' })
  @RequirePermission('lms.lms_content_review.approve')
  async reviewContent(@Param('id') id: string, @Body() dto: LmsReviewContentDto, @CurrentUser() user: any) {
    return this.core.reviewContent(id, dto, user);
  }

  @Post('contents/:id/questions/import')
  @ApiOperation({ summary: 'LMS Test – Bulk Question Upload via Excel/CSV Import' })
  @RequirePermission('lms.lms_content.import')
  async importTestQuestions(@Param('id') id: string, @Body() dto: LmsImportCsvDto, @CurrentUser() user: any) {
    return this.core.importTestQuestionsCsv(id, dto, user);
  }

  @Delete('contents/:id/questions/:questionId')
  @ApiOperation({ summary: 'LMS Test Management – Delete individual Question from LMS Test' })
  @RequirePermission('lms.lms_content.delete')
  async deleteTestQuestion(@Param('id') id: string, @Param('questionId') questionId: string) {
    return this.core.deleteTestQuestion(id, questionId);
  }

  @Get('contents/:id')
  @ApiOperation({ summary: 'Get LMS content item details, approval history, and test questions' })
  @RequirePermission('lms.lms_content.view')
  async getContent(@Param('id') id: string) {
    return this.core.getContent(id);
  }

  @Post('contents')
  @ApiOperation({ summary: 'Add Content Type (Audio, Video, File, URL, or Test) to LMS Unit' })
  @RequirePermission('lms.lms_content.create')
  async createContent(@Body() dto: LmsUpsertContentDto, @CurrentUser() user: any) {
    return this.core.upsertContent(dto, user);
  }

  @Put('contents/:id')
  @ApiOperation({ summary: 'Edit LMS Content item' })
  @RequirePermission('lms.lms_content.update')
  async updateContent(@Param('id') id: string, @Body() dto: LmsUpsertContentDto, @CurrentUser() user: any) {
    return this.core.upsertContent(dto, user, id);
  }

  @Delete('contents/:id')
  @ApiOperation({ summary: 'Delete LMS Content item or Test' })
  @RequirePermission('lms.lms_content.delete')
  async deleteContent(@Param('id') id: string) {
    return this.core.deleteContent(id);
  }

  @Get('content-reviews/export')
  @ApiOperation({ summary: 'Export LMS Content Reviews as CSV' })
  @RequirePermission('lms.lms_content_review.export')
  async exportContentReviews(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportContentReviewsCsv(query, user);
  }

  @Get('content-reviews')
  @ApiOperation({ summary: 'List LMS Content Review audit decisions' })
  @RequirePermission('lms.lms_content_review.view')
  async listContentReviews(@Query() query: Record<string, any>) {
    return this.core.listContentReviews(query);
  }

  // =========================================================================
  // 5. MANAGE APPROVER (approver_assignment)
  // =========================================================================

  @Get('approvers')
  @ApiOperation({ summary: 'List & Filter assigned LMS Approvers' })
  @RequirePermission('lms.settings.configure')
  async listApprovers(@Query() query: Record<string, any>) {
    return this.core.listApprovers(query);
  }

  @Post('approvers')
  @ApiOperation({ summary: 'Assign LMS Approver (user or role)' })
  @RequirePermission('lms.settings.configure')
  async createApprover(@Body() dto: LmsUpsertApproverDto) {
    return this.core.createApprover(dto);
  }

  @Delete('approvers/:id')
  @ApiOperation({ summary: 'Unassign LMS Approver' })
  @RequirePermission('lms.settings.configure')
  async deleteApprover(@Param('id') id: string) {
    return this.core.deleteApprover(id);
  }

  // =========================================================================
  // 6. ENROLLMENTS (lms_enrollment), PROGRESS & 3-ATTEMPT ASSESSMENTS (lms_progress)
  // =========================================================================

  @Get('enrollments/import/template')
  @ApiOperation({ summary: 'Download CSV import template for LMS learner enrollments' })
  @RequirePermission('lms.lms_enrollment.view')
  async downloadEnrollmentsTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.core.getEnrollmentsImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="lms_enrollments_template.csv"');
    return csv;
  }

  @Post('enrollments/import')
  @ApiOperation({ summary: 'Bulk import LMS learner enrollments via CSV' })
  @RequirePermission('lms.lms_enrollment.import')
  async importEnrollments(@Body() dto: LmsImportCsvDto, @CurrentUser() user: any) {
    return this.core.importEnrollmentsCsv(dto, user);
  }

  @Get('enrollments/export')
  @ApiOperation({ summary: 'Export LMS enrollments matching filters as CSV' })
  @RequirePermission('lms.lms_enrollment.export')
  async exportEnrollments(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportEnrollmentsCsv(query, user);
  }

  @Get('enrollments')
  @ApiOperation({ summary: 'List LMS learner enrollments (institute students, instructors, self-enrolled, global)' })
  @RequirePermission('lms.lms_enrollment.view')
  async listEnrollments(@Query() query: Record<string, any>) {
    return this.core.listEnrollments(query);
  }

  @Get('enrollments/:id/assessments')
  @ApiOperation({ summary: "View Learner's Assessment — First Attempt, Second Attempt, Third Attempt breakdown" })
  @RequirePermission('lms.lms_progress.view')
  async getEnrollmentAssessments(@Param('id') id: string) {
    return this.core.getEnrollmentAssessmentAttempts(id);
  }

  @Post('enrollments/:id/deactivate')
  @ApiOperation({ summary: 'Remove/Deactivate Self Enrolled Institute Learner with restorable snapshot' })
  @RequirePermission('lms.lms_enrollment.delete')
  async deactivateSelfEnrolledLearner(@Param('id') id: string) {
    return this.core.deactivateSelfEnrolledLearner(id);
  }

  @Delete('enrollments/:id')
  @ApiOperation({ summary: 'Remove/Unassign Learner enrollment permanently' })
  @RequirePermission('lms.lms_enrollment.delete')
  async deleteEnrollment(@Param('id') id: string) {
    return this.core.deleteEnrollment(id);
  }

  @Get('progress/export')
  @ApiOperation({ summary: 'Export LMS learner progress and assessment attempt records as CSV' })
  @RequirePermission('lms.lms_progress.export')
  async exportProgress(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportProgressCsv(query, user);
  }

  @Get('progress')
  @ApiOperation({ summary: 'List LMS content completion and assessment attempt records' })
  @RequirePermission('lms.lms_progress.view')
  async listProgress(@Query() query: Record<string, any>) {
    return this.core.listProgress(query);
  }

  @Post('progress')
  @ApiOperation({ summary: 'Record content completion or submit auto-graded LMS Test attempt (up to 3 attempts)' })
  @RequirePermission('lms.lms_progress.create')
  async recordProgress(@Body() dto: LmsRecordProgressDto, @CurrentUser() user: any) {
    return this.core.recordProgressOrAttempt(dto, user);
  }

  // =========================================================================
  // 7. BADGES, DISCUSSIONS (Q & A) & RATINGS
  // =========================================================================

  @Get('badges/export')
  @ApiOperation({ summary: 'Export LMS Badge Awards as CSV' })
  @RequirePermission('lms.badge_award.export')
  async exportBadges(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportBadgesCsv(query, user);
  }

  @Get('badges')
  @ApiOperation({ summary: 'List awarded LMS learner badges' })
  @RequirePermission('lms.badge_award.view')
  async listBadges(@Query() query: Record<string, any>) {
    return this.core.listBadges(query);
  }

  @Post('badges')
  @ApiOperation({ summary: 'Award LMS badge to learner' })
  @RequirePermission('lms.badge_award.create')
  async awardBadge(@Body() dto: LmsUpsertBadgeDto) {
    return this.core.awardBadge(dto);
  }

  @Delete('badges/:id')
  @ApiOperation({ summary: 'Revoke LMS badge award' })
  @RequirePermission('lms.badge_award.delete')
  async deleteBadge(@Param('id') id: string) {
    return this.core.deleteBadge(id);
  }

  @Get('discussions/export')
  @ApiOperation({ summary: 'Export LMS Course Q & A Discussions as CSV' })
  @RequirePermission('lms.lms_discussion.export')
  async exportDiscussions(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportDiscussionsCsv(query, user);
  }

  @Get('discussions')
  @ApiOperation({ summary: 'List Course Q & A Discussions and threaded replies' })
  @RequirePermission('lms.lms_discussion.view')
  async listDiscussions(@Query() query: Record<string, any>) {
    return this.core.listDiscussions(query);
  }

  @Post('discussions')
  @ApiOperation({ summary: 'Post a Course Q & A question or reply' })
  @RequirePermission('lms.lms_discussion.create')
  async createDiscussion(@Body() dto: LmsUpsertDiscussionDto, @CurrentUser() user: any) {
    return this.core.createDiscussion(dto, user);
  }

  @Put('discussions/:id')
  @ApiOperation({ summary: 'Edit Course Q & A post' })
  @RequirePermission('lms.lms_discussion.update')
  async updateDiscussion(@Param('id') id: string, @Body() body: { body: string }) {
    return this.core.updateDiscussion(id, body?.body || '');
  }

  @Delete('discussions/:id')
  @ApiOperation({ summary: 'Delete Course Q & A post' })
  @RequirePermission('lms.lms_discussion.delete')
  async deleteDiscussion(@Param('id') id: string) {
    return this.core.deleteDiscussion(id);
  }

  @Get('ratings/export')
  @ApiOperation({ summary: 'Export Course Ratings and Comments as CSV' })
  @RequirePermission('lms.lms_rating.export')
  async exportRatings(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportRatingsCsv(query, user);
  }

  @Get('ratings')
  @ApiOperation({ summary: 'View Ratings and Comments of LMS Courses' })
  @RequirePermission('lms.lms_rating.view')
  async listRatings(@Query() query: Record<string, any>) {
    return this.core.listRatings(query);
  }

  @Post('ratings')
  @ApiOperation({ summary: 'Submit Course Star Rating and Comment' })
  @RequirePermission('lms.lms_rating.create')
  async createRating(@Body() dto: LmsUpsertRatingDto, @CurrentUser() user: any) {
    return this.core.createRating(dto, user);
  }

  @Delete('ratings/:id')
  @ApiOperation({ summary: 'Delete Course Rating' })
  @RequirePermission('lms.lms_rating.delete')
  async deleteRating(@Param('id') id: string) {
    return this.core.deleteRating(id);
  }

  // =========================================================================
  // 8. COLLABORATORS & INSTITUTE COLLABORATION (lms_collaboration_request)
  // =========================================================================

  @Get('collaborators/export')
  @ApiOperation({ summary: 'Export LMS Course Collaborators as CSV' })
  @RequirePermission('lms.lms_collaborator.export')
  async exportCollaborators(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportCollaboratorsCsv(query, user);
  }

  @Get('collaborators')
  @ApiOperation({ summary: 'List internal faculty collaborators on LMS courses' })
  @RequirePermission('lms.lms_collaborator.view')
  async listCollaborators(@Query() query: Record<string, any>) {
    return this.core.listCollaborators(query);
  }

  @Post('collaborators')
  @ApiOperation({ summary: 'Assign faculty collaborator to LMS course' })
  @RequirePermission('lms.lms_collaborator.create')
  async addCollaborator(@Body() dto: LmsUpsertCollaboratorDto) {
    return this.core.addCollaborator(dto);
  }

  @Delete('collaborators/:courseId/:employeeId')
  @ApiOperation({ summary: 'Remove faculty collaborator from LMS course' })
  @RequirePermission('lms.lms_collaborator.delete')
  async removeCollaborator(
    @Param('courseId') courseId: string,
    @Param('employeeId') employeeId: string
  ) {
    return this.core.removeCollaborator(courseId, employeeId);
  }

  @Get('collaboration-requests/partners')
  @ApiOperation({ summary: 'List active partner institutions available for LMS course collaboration' })
  @RequirePermission('lms.lms_collaboration_request.view')
  async listCollaborationPartners() {
    return this.core.listCollaborationPartners();
  }

  @Get('collaboration-requests/export')
  @ApiOperation({ summary: 'Export Sender and Receiver Institute Collaboration Requests as CSV' })
  @RequirePermission('lms.lms_collaboration_request.export')
  async exportCollaborationRequests(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportCollaborationRequestsCsv(query, user);
  }

  @Get('collaboration-requests')
  @ApiOperation({
    summary: 'List Sender and Receiver Institute Collaboration Requests (Pending, Approved, Declined)',
  })
  @RequirePermission('lms.lms_collaboration_request.view')
  async listCollaborationRequests(@Query() query: Record<string, any>) {
    return this.core.listCollaborationRequests(query);
  }

  @Post('collaboration-requests')
  @ApiOperation({ summary: 'Send Course Collaboration Request to a partner college' })
  @RequirePermission('lms.lms_collaboration_request.create')
  async createCollaborationRequest(
    @Body() dto: LmsCreateCollaborationRequestDto,
    @CurrentUser() user: any
  ) {
    return this.core.createCollaborationRequest(dto, user);
  }

  @Post('collaboration-requests/:id/decide')
  @ApiOperation({ summary: 'Approve or Decline a Pending / Approved / Declined Collaboration Request' })
  @RequirePermission('lms.lms_collaboration_request.approve')
  async decideCollaborationRequest(
    @Param('id') id: string,
    @Body() dto: LmsDecideCollaborationRequestDto,
    @CurrentUser() user: any
  ) {
    return this.core.decideCollaborationRequest(id, dto, user);
  }

  @Delete('collaboration-requests/:id')
  @ApiOperation({ summary: 'Delete Collaboration Request' })
  @RequirePermission('lms.lms_collaboration_request.delete')
  async deleteCollaborationRequest(@Param('id') id: string) {
    return this.core.deleteCollaborationRequest(id);
  }

  // =========================================================================
  // 9. EMPLOYEE'S LEARNINGS (lms_course_assignment)
  // =========================================================================

  @Get('employee-learnings/import/template')
  @ApiOperation({ summary: "Download CSV template for Employee's Learnings bulk course assignment" })
  @RequirePermission('lms.lms_course_assignment.view')
  async downloadEmployeeLearningsTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.core.getEmployeeLearningsImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="lms_employee_learnings_template.csv"');
    return csv;
  }

  @Post('employee-learnings/import')
  @ApiOperation({ summary: "Bulk import Employee's Learnings course assignments via CSV" })
  @RequirePermission('lms.lms_course_assignment.import')
  async importEmployeeLearnings(@Body() dto: LmsImportCsvDto, @CurrentUser() user: any) {
    return this.core.importEmployeeLearningsCsv(dto, user);
  }

  @Get('employee-learnings/export')
  @ApiOperation({ summary: "Export Employee's Learnings & Performance Analysis as CSV" })
  @RequirePermission('lms.lms_course_assignment.export')
  async exportEmployeeLearnings(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportEmployeeLearningsCsv(query, user);
  }

  @Get('employee-learnings')
  @ApiOperation({
    summary:
      "Employee's Learnings & Performance Analysis (filters, Platform Product Training, 1st/2nd/3rd attempt scores)",
  })
  @RequirePermission('lms.lms_course_assignment.view')
  async listEmployeeLearnings(@Query() query: Record<string, any>) {
    return this.core.listEmployeeLearnings(query);
  }

  @Post('employee-learnings')
  @ApiOperation({ summary: 'Assign Course to Employee(s) with mentor instructor and due date' })
  @RequirePermission('lms.lms_course_assignment.create')
  async assignEmployeeCourse(@Body() dto: LmsAssignEmployeeCourseDto, @CurrentUser() user: any) {
    return this.core.assignCourseToEmployees(dto, user);
  }

  @Put('employee-learnings/:id/assign-instructor')
  @ApiOperation({ summary: 'Employee Performance Analysis — Assign or update Instructor and due date' })
  @RequirePermission('lms.lms_course_assignment.update')
  async updateEmployeeLearningInstructor(
    @Param('id') id: string,
    @Body() dto: LmsUpdateAssignmentInstructorDto
  ) {
    return this.core.updateEmployeeLearningInstructor(id, dto);
  }

  @Post('employee-learnings/:id/remind')
  @ApiOperation({ summary: 'Employee Performance Analysis — Send Reminder notification to employee' })
  @RequirePermission('lms.lms_course_assignment.update')
  async sendEmployeeReminder(@Param('id') id: string) {
    return this.core.sendEmployeeLearningReminder(id);
  }

  @Delete('employee-learnings/:id')
  @ApiOperation({ summary: 'Delete Employee Course Assignment' })
  @RequirePermission('lms.lms_course_assignment.delete')
  async deleteEmployeeLearning(@Param('id') id: string) {
    return this.core.deleteEmployeeLearning(id);
  }

  // =========================================================================
  // 10. CERTIFICATES AND DESIGNS (document_template) & PDF PRINT
  // =========================================================================

  @Get('certificates')
  @ApiOperation({ summary: 'Overview & list of LMS Completion Certificates and Designs' })
  @RequirePermission('lms.lms_course.view')
  async listCertificates(@Query() query: Record<string, any>) {
    return this.core.listCertificates(query);
  }

  @Post('certificates')
  @ApiOperation({ summary: 'Add new editable LMS Completion Certificate Design' })
  @RequirePermission('lms.settings.configure')
  async createCertificate(@Body() dto: LmsUpsertCertificateTemplateDto, @CurrentUser() user: any) {
    return this.core.upsertCertificate(dto, user);
  }

  @Put('certificates/:id')
  @ApiOperation({ summary: 'Edit LMS Completion Certificate Design' })
  @RequirePermission('lms.settings.configure')
  async updateCertificate(
    @Param('id') id: string,
    @Body() dto: LmsUpsertCertificateTemplateDto,
    @CurrentUser() user: any
  ) {
    return this.core.upsertCertificate(dto, user, id);
  }

  @Post('certificates/:id/toggle-status')
  @ApiOperation({ summary: 'Toggle Inactive / Active status of LMS Certificate Design' })
  @RequirePermission('lms.settings.configure')
  async toggleCertificateStatus(@Param('id') id: string) {
    return this.core.toggleCertificateActive(id);
  }

  @Post('print')
  @ApiOperation({
    summary:
      'Render editable document_template (Completion Certificate, Course File Summary, Public QR Poster, or Report) to PDF',
  })
  @RequirePermission('lms.lms_course.view')
  async printPdf(@Body() dto: LmsPrintDto, @CurrentUser() user: any) {
    return this.core.printDocument(dto, user);
  }

  // =========================================================================
  // 11. ANALYTICAL REPORTS (16 LMS REPORTS)
  // =========================================================================

  @Get('reports')
  @ApiOperation({ summary: 'List all 16 LMS analytical report definitions' })
  @RequirePermission('lms.lms_course.view')
  async getReportsCatalog() {
    return this.reports.getCatalog();
  }

  @Get('reports/:reportCode/export')
  @ApiOperation({ summary: 'Export any of the 16 LMS reports matching filters as CSV' })
  @RequirePermission('lms.lms_course.export')
  async exportReport(
    @Param('reportCode') reportCode: string,
    @Query() query: Record<string, any>,
    @CurrentUser() user: any
  ) {
    return this.core.exportReportCsv(reportCode, query, user);
  }

  @Get('reports/:reportCode')
  @ApiOperation({ summary: 'Run any of the 16 LMS analytical reports with filters' })
  @RequirePermission('lms.lms_course.view')
  async runReport(@Param('reportCode') reportCode: string, @Query() query: Record<string, any>) {
    return this.reports.runReport(reportCode, query);
  }

  // =========================================================================
  // 12. STAFF SELF-SERVICE: MY LEARNING
  // =========================================================================

  @Get('self-service/courses')
  @ApiOperation({ summary: 'Staff Self-Service My Learning: Filter enrolled and available LMS courses' })
  @RequirePermission('lms.lms_course.view')
  async getSelfServiceCourses(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.getSelfServiceCatalog(query, user);
  }

  @Post('self-service/enroll')
  @ApiOperation({ summary: 'Staff Self-Service My Learning: Enroll to New Course' })
  @RequirePermission('lms.lms_enrollment.create')
  async selfEnroll(@Body() dto: LmsSelfEnrollDto, @CurrentUser() user: any) {
    return this.core.selfEnroll(dto, user);
  }

  @Get('self-service/courses/:id')
  @ApiOperation({ summary: 'Staff Self-Service My Learning: View Course Completion Progress & live content player' })
  @RequirePermission('lms.lms_course.view')
  async getSelfServiceCoursePlayer(@Param('id') id: string, @CurrentUser() user: any) {
    return this.core.getSelfServiceCoursePlayer(id, user);
  }

  @Post('self-service/progress')
  @ApiOperation({ summary: 'Staff Self-Service My Learning: Complete unit content or submit Test attempt' })
  @RequirePermission('lms.lms_progress.create')
  async recordSelfServiceProgress(@Body() dto: LmsRecordProgressDto, @CurrentUser() user: any) {
    return this.core.recordProgressOrAttempt(dto, user);
  }

  @Post('self-service/enrollments/:id/certificate')
  @ApiOperation({ summary: 'Staff Self-Service My Learning: Download Course Completion Certificate PDF' })
  @RequirePermission('lms.lms_course.view')
  async downloadSelfServiceCertificate(@Param('id') id: string, @CurrentUser() user: any) {
    return this.core.downloadSelfServiceCertificate(id, user);
  }
}
