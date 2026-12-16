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
import { TimetableService } from './timetable.service.js';
import {
  BulkUpdateAcademicRulesDto,
  CancelSessionDto,
  ConfirmRecentUpdateResolvedDto,
  CreateClassSessionDto,
  CreateSessionMaterialDto,
  CreateSessionRequestDto,
  CreateSessionTransferRequestDto,
  CreateTimetableSlotDto,
  DecideSessionRequestDto,
  GenerateSessionsFromSlotsDto,
  ImportClassSessionsCsvDto,
  LearnerAttendanceCheckDto,
  MarkSessionCompleteDto,
  PrintTimetableReportDto,
  RespondSessionTransferRequestDto,
  SetSessionTopicsDto,
  UpdateClassSessionDto,
  UpdateSessionMaterialDto,
  UpdateSessionRequestDto,
  UpdateSessionTransferRequestDto,
  UpdateTimetableSlotDto,
  UpsertAcademicRuleDto,
  UpsertTeachingMethodologyDto,
  UpsertTimetableTemplateDto,
} from './dto/timetable.dto.js';

@ApiTags('Timetable and sessions (Academic Planning)')
@ApiBearerAuth()
@RequireModule('timetable')
@Controller('timetable')
export class TimetableController {
  constructor(private readonly service: TimetableService) {}

  // =========================================================================
  // 1. OVERVIEW, CALENDAR VIEW (MONTH / WEEK / DAY), COURSE-WISE & DIAGNOSTICS
  // =========================================================================

  @Get('overview')
  @ApiOperation({ summary: 'Manage Sessions Overview KPIs, effective rules, update diagnostic & lookups' })
  @RequirePermission('timetable.class_session.view')
  async getOverview(@Query() query: Record<string, any>) {
    return this.service.getOverview(query);
  }

  @Get('calendar')
  @ApiOperation({ summary: 'Semester Session Calendar View (Month / Week / Day)' })
  @RequirePermission('timetable.class_session.view')
  async getCalendarView(@Query() query: Record<string, any>) {
    return this.service.getCalendarView(query);
  }

  @Get('courses/sessions-summary')
  @ApiOperation({ summary: 'View Course-wise Sessions summary across lectures, tutorials, revisions & syllabus coverage' })
  @RequirePermission('timetable.class_session.view')
  async getCourseWiseSessionsSummary(@Query() query: Record<string, any>) {
    return this.service.getCourseWiseSessionsSummary(query);
  }

  @Get('diagnostics/update-check')
  @ApiOperation({ summary: 'Live technical diagnostic & recent V3 update resolution check' })
  @RequirePermission('timetable.class_session.view')
  async getRecentUpdateDiagnostic() {
    return this.service.getRecentUpdateDiagnostic();
  }

  @Post('diagnostics/confirm-update')
  @ApiOperation({ summary: 'Confirm technical issue resolution after recent V3 update check' })
  @RequirePermission('timetable.settings.configure')
  async confirmRecentUpdateResolved(@Body() dto: ConfirmRecentUpdateResolvedDto, @CurrentUser() user: any) {
    return this.service.confirmRecentUpdateResolved(dto, user);
  }

  // =========================================================================
  // 2. WEEKLY TIMETABLE SLOTS & TERM SESSION GENERATOR (timetable_slot)
  // =========================================================================

  @Get('slots/export')
  @ApiOperation({ summary: 'Export Weekly Timetable Slots matching filters as CSV' })
  @RequirePermission('timetable.timetable_slot.export')
  async exportSlots(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportSlots(query, user);
  }

  @Post('slots/generate-sessions')
  @ApiOperation({ summary: 'Generate semester class_session rows from weekly timetable_slot definitions' })
  @RequirePermission('timetable.class_session.create')
  async generateSessionsFromSlots(@Body() dto: GenerateSessionsFromSlotsDto, @CurrentUser() user: any) {
    return this.service.generateSessionsFromSlots(dto, user);
  }

  @Get('slots')
  @ApiOperation({ summary: 'List Weekly Timetable Slots with search, filters, sort & pagination' })
  @RequirePermission('timetable.timetable_slot.view')
  async listSlots(@Query() query: Record<string, any>) {
    return this.service.listSlots(query);
  }

  @Get('slots/:id')
  @ApiOperation({ summary: 'Get Weekly Timetable Slot by ID' })
  @RequirePermission('timetable.timetable_slot.view')
  async getSlot(@Param('id') id: string) {
    return this.service.getSlot(id);
  }

  @Post('slots')
  @ApiOperation({ summary: 'Create Weekly Timetable Slot (checks overlap when restrict_overlap is enabled)' })
  @RequirePermission('timetable.timetable_slot.create')
  async createSlot(@Body() dto: CreateTimetableSlotDto) {
    return this.service.createSlot(dto);
  }

  @Put('slots/:id')
  @ApiOperation({ summary: 'Update Weekly Timetable Slot' })
  @RequirePermission('timetable.timetable_slot.update')
  async updateSlot(@Param('id') id: string, @Body() dto: UpdateTimetableSlotDto) {
    return this.service.updateSlot(id, dto);
  }

  @Delete('slots/:id')
  @ApiOperation({ summary: 'Delete Weekly Timetable Slot' })
  @RequirePermission('timetable.timetable_slot.delete')
  async deleteSlot(@Param('id') id: string) {
    return this.service.deleteSlot(id);
  }

  // =========================================================================
  // 3. CLASS SESSIONS, TUTORIALS, REVISIONS & CUSTOM-TIMING SESSION IMPORT
  // =========================================================================

  @Get('sessions/import/template')
  @ApiOperation({ summary: 'Download CSV template for Session Import Feature (Alternative to Predefined Period Timings)' })
  @RequirePermission('timetable.class_session.view')
  async downloadSessionImportTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.service.getSessionImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="session_import_template.csv"');
    return csv;
  }

  @Post('sessions/import')
  @ApiOperation({ summary: 'Import sessions with custom start/end timings via CSV (validates overlaps & rules)' })
  @RequirePermission('timetable.class_session.create')
  async importSessionsCsv(@Body() dto: ImportClassSessionsCsvDto, @CurrentUser() user: any) {
    return this.service.importSessionsCsv(dto, user);
  }

  @Get('import-jobs/:id/errors')
  @ApiOperation({ summary: 'Download CSV validation error report for a Session Import job' })
  @RequirePermission('timetable.class_session.view')
  async downloadImportJobErrors(@Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.service.getImportJobErrorCsv(id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="session_import_errors_${id}.csv"`);
    return csv;
  }

  @Get('sessions/export')
  @ApiOperation({ summary: 'Export Class Sessions, Tutorials & Revisions matching filters as CSV' })
  @RequirePermission('timetable.class_session.export')
  async exportSessions(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportSessions(query, user);
  }

  @Get('sessions')
  @ApiOperation({ summary: 'List Class Sessions, Tutorials & Revisions with search, filters, sort & pagination' })
  @RequirePermission('timetable.class_session.view')
  async listSessions(@Query() query: Record<string, any>) {
    return this.service.listSessions(query);
  }

  @Get('sessions/:id')
  @ApiOperation({ summary: 'Get Class Session details with attached syllabus topics & study materials' })
  @RequirePermission('timetable.class_session.view')
  async getSession(@Param('id') id: string) {
    return this.service.getSession(id);
  }

  @Post('sessions')
  @ApiOperation({ summary: 'Add Subject-wise Session / Tutorial / Revision (enforces academic_rule & overlap checks)' })
  @RequirePermission('timetable.class_session.create')
  async createSession(@Body() dto: CreateClassSessionDto, @CurrentUser() user: any) {
    return this.service.createSession(dto, user);
  }

  @Put('sessions/:id')
  @ApiOperation({ summary: 'Update Class Session (enforces academic_rule & overlap checks)' })
  @RequirePermission('timetable.class_session.update')
  async updateSession(@Param('id') id: string, @Body() dto: UpdateClassSessionDto, @CurrentUser() user: any) {
    return this.service.updateSession(id, dto, user);
  }

  @Post('sessions/:id/complete')
  @ApiOperation({ summary: "Mark Class Session As Complete (enforces lock_after_complete once completed)" })
  @RequirePermission('timetable.class_session.update')
  async markSessionComplete(@Param('id') id: string, @Body() dto: MarkSessionCompleteDto, @CurrentUser() user: any) {
    return this.service.markSessionComplete(id, dto, user);
  }

  @Post('sessions/:id/cancel')
  @ApiOperation({ summary: 'Cancel a scheduled Class Session with reason' })
  @RequirePermission('timetable.class_session.update')
  async cancelSession(@Param('id') id: string, @Body() dto: CancelSessionDto, @CurrentUser() user: any) {
    return this.service.cancelSession(id, dto, user);
  }

  @Delete('sessions/:id')
  @ApiOperation({ summary: 'Delete Class Session (enforces academic_rule locks)' })
  @RequirePermission('timetable.class_session.delete')
  async deleteSession(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deleteSession(id, user);
  }

  @Get('sessions/:id/learner-attendance')
  @ApiOperation({ summary: 'Learner view of session attendance (enforces block_learner_attendance rule)' })
  @RequirePermission('timetable.class_session.view')
  async getLearnerSessionAttendance(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.getLearnerSessionAttendance(id, user);
  }

  @Post('sessions/:id/learner-attendance')
  @ApiOperation({ summary: 'Learner self-attendance check-in (blocked when block_learner_attendance rule is on)' })
  @RequirePermission('timetable.class_session.view')
  async submitLearnerSessionAttendance(
    @Param('id') id: string,
    @Body() dto: LearnerAttendanceCheckDto,
    @CurrentUser() user: any
  ) {
    return this.service.submitLearnerSessionAttendance(id, dto, user);
  }

  // =========================================================================
  // 4. FACULTY TOPIC SELECTION FOR ADMIN-CREATED SESSIONS – V3 (session_topic)
  // =========================================================================

  @Get('session-topics/export')
  @ApiOperation({ summary: 'Export Session Topic coverage mappings as CSV' })
  @RequirePermission('timetable.session_topic.export')
  async exportSessionTopics(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportSessionTopics(query, user);
  }

  @Get('session-topics')
  @ApiOperation({ summary: 'List Session Topic mappings across sessions & offerings' })
  @RequirePermission('timetable.session_topic.view')
  async listSessionTopics(@Query() query: Record<string, any>) {
    return this.service.listSessionTopics(query);
  }

  @Get('sessions/:sessionId/available-topics')
  @ApiOperation({ summary: 'Get hierarchical course syllabus units & topics available for selection on a session' })
  @RequirePermission('timetable.session_topic.view')
  async getAvailableTopicsForSession(@Param('sessionId') sessionId: string) {
    return this.service.getAvailableTopicsForSession(sessionId);
  }

  @Post('sessions/:sessionId/topics')
  @ApiOperation({ summary: 'Faculty Topic Selection for Admin-Created Sessions – V3' })
  @RequirePermission('timetable.session_topic.create')
  async setSessionTopics(
    @Param('sessionId') sessionId: string,
    @Body() dto: SetSessionTopicsDto,
    @CurrentUser() user: any
  ) {
    return this.service.setSessionTopics(sessionId, dto, user);
  }

  @Delete('sessions/:sessionId/topics/:topicId')
  @ApiOperation({ summary: 'Remove a syllabus topic from a session' })
  @RequirePermission('timetable.session_topic.delete')
  async removeSessionTopic(
    @Param('sessionId') sessionId: string,
    @Param('topicId') topicId: string,
    @CurrentUser() user: any
  ) {
    return this.service.removeSessionTopic(sessionId, topicId, user);
  }

  // =========================================================================
  // 5. STUDY MATERIAL ATTACHMENT IN ASSIGNED COURSES – V3 (session_material)
  // =========================================================================

  @Get('materials/export')
  @ApiOperation({ summary: 'Export Session Study Materials as CSV' })
  @RequirePermission('timetable.session_material.export')
  async exportMaterials(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportMaterials(query, user);
  }

  @Get('materials')
  @ApiOperation({ summary: 'List Study Material Attachments across sessions and assigned courses' })
  @RequirePermission('timetable.session_material.view')
  async listMaterials(@Query() query: Record<string, any>) {
    return this.service.listMaterials(query);
  }

  @Get('materials/:id')
  @ApiOperation({ summary: 'Get Study Material Attachment by ID' })
  @RequirePermission('timetable.session_material.view')
  async getMaterial(@Param('id') id: string) {
    return this.service.getMaterial(id);
  }

  @Post('sessions/:sessionId/materials')
  @ApiOperation({ summary: 'Attach Study Material to a Session in an Assigned Course – V3' })
  @RequirePermission('timetable.session_material.create')
  async attachMaterial(
    @Param('sessionId') sessionId: string,
    @Body() dto: CreateSessionMaterialDto,
    @CurrentUser() user: any
  ) {
    return this.service.attachMaterial(sessionId, dto, user);
  }

  @Put('materials/:id')
  @ApiOperation({ summary: 'Update Study Material Attachment' })
  @RequirePermission('timetable.session_material.update')
  async updateMaterial(@Param('id') id: string, @Body() dto: UpdateSessionMaterialDto, @CurrentUser() user: any) {
    return this.service.updateMaterial(id, dto, user);
  }

  @Delete('materials/:id')
  @ApiOperation({ summary: 'Delete Study Material Attachment' })
  @RequirePermission('timetable.session_material.delete')
  async deleteMaterial(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deleteMaterial(id, user);
  }

  // =========================================================================
  // 6. SESSION RULES (academic_rule) & TEACHING METHODOLOGIES (lookup_value)
  // =========================================================================

  @Get('rules/export')
  @ApiOperation({ summary: 'Export Session Rules configuration as CSV' })
  @RequirePermission('timetable.academic_rule.export')
  async exportRules(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportRules(query, user);
  }

  @Put('rules/bulk')
  @ApiOperation({ summary: 'Bulk configure Session Rules (institution-wide or per-programme override)' })
  @RequirePermission('timetable.settings.configure')
  async bulkUpdateRules(@Body() dto: BulkUpdateAcademicRulesDto) {
    return this.service.bulkUpdateRules(dto);
  }

  @Get('rules')
  @ApiOperation({ summary: 'List Session Rules catalog and institution/programme overrides' })
  @RequirePermission('timetable.academic_rule.view')
  async listRules(@Query() query: Record<string, any>) {
    return this.service.listRules(query);
  }

  @Get('rules/:id')
  @ApiOperation({ summary: 'Get Session Rule by ID' })
  @RequirePermission('timetable.academic_rule.view')
  async getRule(@Param('id') id: string) {
    return this.service.getRule(id);
  }

  @Post('rules')
  @ApiOperation({ summary: 'Create or toggle a Session Rule (academic_rule)' })
  @RequirePermission('timetable.academic_rule.create')
  async upsertRule(@Body() dto: UpsertAcademicRuleDto) {
    return this.service.upsertRule(dto);
  }

  @Put('rules/:id')
  @ApiOperation({ summary: 'Update Session Rule by ID' })
  @RequirePermission('timetable.academic_rule.update')
  async updateRuleById(@Param('id') id: string, @Body() dto: Partial<UpsertAcademicRuleDto>) {
    return this.service.updateRuleById(id, dto);
  }

  @Delete('rules/:id')
  @ApiOperation({ summary: 'Delete Session Rule override by ID' })
  @RequirePermission('timetable.academic_rule.delete')
  async deleteRule(@Param('id') id: string) {
    return this.service.deleteRule(id);
  }

  @Get('teaching-methodologies')
  @ApiOperation({ summary: 'List Teaching Methodologies from lookup_value (list teaching_methodology)' })
  @RequirePermission('timetable.class_session.view')
  async listTeachingMethodologies() {
    return this.service.listTeachingMethodologies();
  }

  @Post('teaching-methodologies')
  @ApiOperation({ summary: 'Add Teaching Methodology to lookup_value' })
  @RequirePermission('timetable.settings.configure')
  async createTeachingMethodology(@Body() dto: UpsertTeachingMethodologyDto) {
    return this.service.createTeachingMethodology(dto);
  }

  @Put('teaching-methodologies/:id')
  @ApiOperation({ summary: 'Modify Teaching Methodology in lookup_value' })
  @RequirePermission('timetable.settings.configure')
  async updateTeachingMethodology(@Param('id') id: string, @Body() dto: UpsertTeachingMethodologyDto) {
    return this.service.updateTeachingMethodology(id, dto);
  }

  @Delete('teaching-methodologies/:id')
  @ApiOperation({ summary: 'Deactivate Teaching Methodology in lookup_value' })
  @RequirePermission('timetable.settings.configure')
  async deleteTeachingMethodology(@Param('id') id: string) {
    return this.service.deleteTeachingMethodology(id);
  }

  // =========================================================================
  // 7. SESSION REQUESTS & TRANSFER REQUESTS APPROVAL PANEL
  // =========================================================================

  @Get('session-requests/export')
  @ApiOperation({ summary: 'Export Session Requests as CSV' })
  @RequirePermission('timetable.session_request.export')
  async exportSessionRequests(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportSessionRequests(query, user);
  }

  @Get('session-requests')
  @ApiOperation({ summary: 'List Session Requests for Admin Approval Panel' })
  @RequirePermission('timetable.session_request.view')
  async listSessionRequests(@Query() query: Record<string, any>) {
    return this.service.listSessionRequests(query);
  }

  @Get('session-requests/:id')
  @ApiOperation({ summary: 'Get Session Request by ID' })
  @RequirePermission('timetable.session_request.view')
  async getSessionRequest(@Param('id') id: string) {
    return this.service.getSessionRequest(id);
  }

  @Post('session-requests')
  @ApiOperation({ summary: 'Submit Session Request (extra / tutorial / revision / backdated) into approval workflow' })
  @RequirePermission('timetable.session_request.create')
  async createSessionRequest(@Body() dto: CreateSessionRequestDto, @CurrentUser() user: any) {
    return this.service.createSessionRequest(dto, user);
  }

  @Put('session-requests/:id')
  @ApiOperation({ summary: 'Update pending Session Request' })
  @RequirePermission('timetable.session_request.update')
  async updateSessionRequest(@Param('id') id: string, @Body() dto: UpdateSessionRequestDto) {
    return this.service.updateSessionRequest(id, dto);
  }

  @Post('session-requests/:id/approve')
  @ApiOperation({ summary: 'Approve Session Request via workflow engine and schedule the class_session' })
  @RequirePermission('timetable.session_request.approve')
  async approveSessionRequest(
    @Param('id') id: string,
    @Body() dto: DecideSessionRequestDto,
    @CurrentUser() user: any
  ) {
    return this.service.approveSessionRequest(id, dto, user);
  }

  @Post('session-requests/:id/decline')
  @ApiOperation({ summary: 'Decline Session Request via workflow engine' })
  @RequirePermission('timetable.session_request.approve')
  async declineSessionRequest(
    @Param('id') id: string,
    @Body() dto: DecideSessionRequestDto,
    @CurrentUser() user: any
  ) {
    return this.service.declineSessionRequest(id, dto, user);
  }

  @Delete('session-requests/:id')
  @ApiOperation({ summary: 'Delete Session Request' })
  @RequirePermission('timetable.session_request.delete')
  async deleteSessionRequest(@Param('id') id: string) {
    return this.service.deleteSessionRequest(id);
  }

  // --- Session Transfer Requests (session_transfer_request) ---

  @Get('transfer-requests/export')
  @ApiOperation({ summary: 'Export Session Transfer Requests as CSV' })
  @RequirePermission('timetable.session_transfer_request.export')
  async exportTransferRequests(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportTransferRequests(query, user);
  }

  @Get('transfer-requests')
  @ApiOperation({ summary: 'List Faculty Session Transfer / Swap Requests' })
  @RequirePermission('timetable.session_transfer_request.view')
  async listTransferRequests(@Query() query: Record<string, any>) {
    return this.service.listTransferRequests(query);
  }

  @Get('transfer-requests/:id')
  @ApiOperation({ summary: 'Get Session Transfer Request by ID' })
  @RequirePermission('timetable.session_transfer_request.view')
  async getTransferRequest(@Param('id') id: string) {
    return this.service.getTransferRequest(id);
  }

  @Post('transfer-requests')
  @ApiOperation({ summary: 'Create Faculty Session Transfer Request' })
  @RequirePermission('timetable.session_transfer_request.create')
  async createTransferRequest(@Body() dto: CreateSessionTransferRequestDto) {
    return this.service.createTransferRequest(dto);
  }

  @Put('transfer-requests/:id')
  @ApiOperation({ summary: 'Update pending Session Transfer Request' })
  @RequirePermission('timetable.session_transfer_request.update')
  async updateTransferRequest(@Param('id') id: string, @Body() dto: UpdateSessionTransferRequestDto) {
    return this.service.updateTransferRequest(id, dto);
  }

  @Post('transfer-requests/:id/accept')
  @ApiOperation({ summary: 'Accept / Approve Session Transfer Request and reassign conducting faculty' })
  @RequirePermission('timetable.session_transfer_request.approve')
  async acceptTransferRequest(
    @Param('id') id: string,
    @Body() dto: RespondSessionTransferRequestDto,
    @CurrentUser() user: any
  ) {
    return this.service.acceptTransferRequest(id, dto, user);
  }

  @Post('transfer-requests/:id/decline')
  @ApiOperation({ summary: 'Decline Session Transfer Request' })
  @RequirePermission('timetable.session_transfer_request.approve')
  async declineTransferRequest(
    @Param('id') id: string,
    @Body() dto: RespondSessionTransferRequestDto,
    @CurrentUser() user: any
  ) {
    return this.service.declineTransferRequest(id, dto, user);
  }

  @Post('transfer-requests/:id/cancel')
  @ApiOperation({ summary: 'Cancel Session Transfer Request' })
  @RequirePermission('timetable.session_transfer_request.update')
  async cancelTransferRequest(@Param('id') id: string) {
    return this.service.cancelTransferRequest(id);
  }

  @Delete('transfer-requests/:id')
  @ApiOperation({ summary: 'Delete Session Transfer Request' })
  @RequirePermission('timetable.session_transfer_request.delete')
  async deleteTransferRequest(@Param('id') id: string) {
    return this.service.deleteTransferRequest(id);
  }

  // =========================================================================
  // 8. REPORTS: CONSOLIDATED FACULTY TEACHING HOURS & ENHANCED ATTENDANCE
  // =========================================================================

  @Get('reports/faculty-teaching-hours/export')
  @ApiOperation({ summary: 'Export Consolidated Faculty Teaching Hours Report as CSV' })
  @RequirePermission('timetable.class_session.export')
  async exportFacultyTeachingHoursReport(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportFacultyTeachingHoursReport(query, user);
  }

  @Get('reports/faculty-teaching-hours')
  @ApiOperation({ summary: 'Consolidated Faculty Teaching Hours Report (Admin View)' })
  @RequirePermission('timetable.class_session.view')
  async getFacultyTeachingHoursReport(@Query() query: Record<string, any>) {
    return this.service.getFacultyTeachingHoursReport(query);
  }

  @Get('reports/enhanced-attendance/export')
  @ApiOperation({ summary: 'Export Enhanced Attendance Report – Academic Planning as CSV' })
  @RequirePermission('timetable.class_session.export')
  async exportEnhancedAttendanceReport(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportEnhancedAttendanceReport(query, user);
  }

  @Get('reports/enhanced-attendance')
  @ApiOperation({ summary: 'Enhanced Attendance Report – Academic Planning' })
  @RequirePermission('timetable.class_session.view')
  async getEnhancedAttendanceReport(@Query() query: Record<string, any>) {
    return this.service.getEnhancedAttendanceReport(query);
  }

  // =========================================================================
  // 9. EDITABLE DOCUMENT_TEMPLATE & WORKER PDF PRINT
  // =========================================================================

  @Get('templates')
  @ApiOperation({ summary: 'List editable document_template layouts for Timetable & Reports printing' })
  @RequirePermission('timetable.class_session.view')
  async listTemplates() {
    return this.service.listTemplates();
  }

  @Post('templates')
  @ApiOperation({ summary: 'Create or edit printable Timetable & Teaching Hours document_template' })
  @RequirePermission('timetable.settings.configure')
  async upsertTemplate(@Body() dto: UpsertTimetableTemplateDto, @CurrentUser() user: any) {
    return this.service.upsertTemplate(dto, user);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render Semester Timetable, Teaching Hours or Enhanced Attendance Report to PDF' })
  @RequirePermission('timetable.class_session.export')
  async printReport(@Body() dto: PrintTimetableReportDto, @CurrentUser() user: any) {
    return this.service.printReport(dto, user);
  }
}
