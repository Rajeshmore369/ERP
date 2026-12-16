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
import { AcademicPlanningService } from './academic-planning.service.js';
import { AcademicPlanningReportsService } from './academic-planning-reports.service.js';
import {
  ApAssignOfferingFacultyDto,
  ApBiometricSyncDto,
  ApBulkIdsDto,
  ApBulkToggleEditAccessDto,
  ApBulkUpdateAttendanceDto,
  ApCopyCourseDataDto,
  ApCreatePollDto,
  ApCreateSessionDto,
  ApCreateTransferDto,
  ApDispatchNotificationsDto,
  ApImportCsvDto,
  ApLinkVirtualClassroomDto,
  ApMarkAttendanceDto,
  ApPrintDto,
  ApPublishCoPoDto,
  ApUpdateCourseCodeCreditsDto,
  ApUpdateSessionDto,
  ApUpdateSettingsDto,
  ApUpsertBiometricDeviceDto,
  ApUpsertBiometricMapDto,
  ApUpsertCalendarEventDto,
  ApUpsertCoPoMapDto,
  ApUpsertCourseDto,
  ApUpsertCourseOutcomeDto,
  ApUpsertCourseStatementDto,
  ApUpsertLearningOutcomeDto,
  ApUpsertLookupDto,
  ApUpsertNotificationRuleDto,
  ApUpsertOfferingBatchDto,
  ApUpsertRuleDto,
  ApUpsertStudentLeaveDto,
  ApUpsertSyllabusTopicDto,
  ApUpsertSyllabusUnitDto,
  ApUpsertTemplateDto,
  ApVotePollDto,
} from './dto/academic-planning.dto.js';

@ApiTags('Academic planning and attendance')
@ApiBearerAuth()
@RequireModule('academic_planning')
@Controller('academic-planning')
export class AcademicPlanningController {
  constructor(
    private readonly core: AcademicPlanningService,
    private readonly reports: AcademicPlanningReportsService
  ) {}

  // =========================================================================
  // 1. PLANNING DASHBOARD, WORKLOAD DISTRIBUTION & COURSE DASHBOARD
  // =========================================================================

  @Get('overview')
  @ApiOperation({ summary: 'Planning Dashboard KPIs, settings, templates & lookups' })
  @RequirePermission('academic_planning.class_session.view')
  async getOverview(@Query() query: Record<string, any>) {
    return this.reports.getPlanningOverview(query);
  }

  @Get('workload')
  @ApiOperation({ summary: 'Workload Distribution & Assigned Courses Report (with Session Owner column)' })
  @RequirePermission('academic_planning.offering_faculty.view')
  async getWorkload(@Query() query: Record<string, any>) {
    return this.reports.getWorkloadDistributionReport(query);
  }

  @Get('courses')
  @ApiOperation({ summary: 'Course List & Manage Courses with Session Owner, decimal credits, batches & pagination (10..250)' })
  @RequirePermission('academic_planning.class_session.view')
  async listCourses(@Query() query: Record<string, any>) {
    return this.core.listCoursesAndOfferings(query);
  }

  @Post('courses')
  @ApiOperation({ summary: 'Add Regular/Elective Theory or Practical Course (supports decimal credits e.g. 1.5)' })
  @RequirePermission('academic_planning.offering_faculty.create')
  async createCourse(@Body() dto: ApUpsertCourseDto) {
    return this.core.createCourseAndOffering(dto);
  }

  @Put('courses/:courseId')
  @ApiOperation({ summary: 'Update Course/Subject Codes, Name, Decimal Credits, Active/Inactive & Experiential Flag' })
  @RequirePermission('academic_planning.offering_faculty.update')
  async updateCourse(@Param('courseId') courseId: string, @Body() dto: ApUpdateCourseCodeCreditsDto) {
    return this.core.updateCourseCodeAndCredits(courseId, dto);
  }

  @Post('offering-faculty')
  @ApiOperation({ summary: 'Assign Faculty to Subject / Offering' })
  @RequirePermission('academic_planning.offering_faculty.create')
  async assignFaculty(@Body() dto: ApAssignOfferingFacultyDto) {
    return this.core.assignOfferingFaculty(dto);
  }

  @Delete('offering-faculty/:offeringId/:employeeId')
  @ApiOperation({ summary: 'Remove Faculty from Subject / Offering' })
  @RequirePermission('academic_planning.offering_faculty.delete')
  async removeFaculty(@Param('offeringId') offeringId: string, @Param('employeeId') employeeId: string) {
    return this.core.removeOfferingFaculty(offeringId, employeeId);
  }

  @Post('offering-batches')
  @ApiOperation({ summary: 'Add Batch & Students to Elective/Practical Subject' })
  @RequirePermission('academic_planning.offering_batch.create')
  async createBatch(@Body() dto: ApUpsertOfferingBatchDto) {
    return this.core.createOrUpdateOfferingBatch(dto);
  }

  @Put('offering-batches/:batchId')
  @ApiOperation({ summary: 'Edit Batch & Students on Elective/Practical Subject' })
  @RequirePermission('academic_planning.offering_batch.update')
  async updateBatch(@Param('batchId') batchId: string, @Body() dto: ApUpsertOfferingBatchDto) {
    return this.core.createOrUpdateOfferingBatch(dto, batchId);
  }

  @Delete('offerings/:offeringId/students/:studentId')
  @ApiOperation({ summary: 'Remove Student from Elective Subject or Practical Batch' })
  @RequirePermission('academic_planning.offering_batch.delete')
  async removeStudent(
    @Param('offeringId') offeringId: string,
    @Param('studentId') studentId: string,
    @Query('batch_id') batchId?: string
  ) {
    return this.core.removeStudentFromBatchOrOffering(offeringId, studentId, batchId);
  }

  @Get('offerings/:offeringId/dashboard')
  @ApiOperation({ summary: 'Complete Course Dashboard: Units, Topics, COs, CO-PO Map, LOs, Objectives, Skills & Students' })
  @RequirePermission('academic_planning.class_session.view')
  async getCourseDashboard(@Param('offeringId') offeringId: string) {
    return this.core.getCourseDashboard(offeringId);
  }

  @Get('offerings/:offeringId/attendance-matrix')
  @ApiOperation({ summary: 'Course Attendance Reports (A/P, 0/1, Summary, Blank Sessions & Leave Impact on Completed Sessions)' })
  @RequirePermission('academic_planning.attendance_record.view')
  async getCourseAttendanceMatrix(@Param('offeringId') offeringId: string, @Query() query: Record<string, any>) {
    return this.reports.getCourseAttendanceMatrix(offeringId, query);
  }

  // =========================================================================
  // 2. SYLLABUS UNITS, TOPICS, OUTCOMES (CO, CO-PO, LO) & STATEMENTS
  // =========================================================================

  @Post('syllabus/edit-access/bulk-toggle')
  @ApiOperation({ summary: 'Toggle Syllabus Addition Access in Bulk across Course Offerings' })
  @RequirePermission('academic_planning.syllabus_edit_access.update')
  async bulkToggleEditAccess(@Body() dto: ApBulkToggleEditAccessDto, @CurrentUser() user: any) {
    return this.core.bulkToggleSyllabusEditAccess(dto, user);
  }

  @Post('syllabus/units')
  @ApiOperation({ summary: 'Add Syllabus Unit' })
  @RequirePermission('academic_planning.syllabus_unit.create')
  async createUnit(@Body() dto: ApUpsertSyllabusUnitDto, @CurrentUser() user: any) {
    return this.core.upsertSyllabusUnit(dto, user);
  }

  @Put('syllabus/units/:id')
  @ApiOperation({ summary: 'Edit Syllabus Unit or toggle Active/Inactive' })
  @RequirePermission('academic_planning.syllabus_unit.update')
  async updateUnit(@Param('id') id: string, @Body() dto: ApUpsertSyllabusUnitDto, @CurrentUser() user: any) {
    return this.core.upsertSyllabusUnit(dto, user, id);
  }

  @Post('syllabus/units/bulk-delete')
  @ApiOperation({ summary: 'Delete Syllabus Units in Bulk' })
  @RequirePermission('academic_planning.syllabus_unit.delete')
  async bulkDeleteUnits(@Body() dto: ApBulkIdsDto, @CurrentUser() user: any) {
    return this.core.bulkDeleteUnitsOrTopics('units', dto, user);
  }

  @Post('syllabus/topics')
  @ApiOperation({ summary: 'Add Topic, Subtopic, or Content Beyond Syllabus (with Pedagogy & Book Reference)' })
  @RequirePermission('academic_planning.syllabus_topic.create')
  async createTopic(@Body() dto: ApUpsertSyllabusTopicDto, @CurrentUser() user: any) {
    return this.core.upsertSyllabusTopic(dto, user);
  }

  @Put('syllabus/topics/:id')
  @ApiOperation({ summary: 'Edit Topic/Subtopic, Assign Instructor, or toggle Active/Inactive' })
  @RequirePermission('academic_planning.syllabus_topic.update')
  async updateTopic(@Param('id') id: string, @Body() dto: ApUpsertSyllabusTopicDto, @CurrentUser() user: any) {
    return this.core.upsertSyllabusTopic(dto, user, id);
  }

  @Post('syllabus/topics/bulk-delete')
  @ApiOperation({ summary: 'Delete Topics/Subtopics in Bulk' })
  @RequirePermission('academic_planning.syllabus_topic.delete')
  async bulkDeleteTopics(@Body() dto: ApBulkIdsDto, @CurrentUser() user: any) {
    return this.core.bulkDeleteUnitsOrTopics('topics', dto, user);
  }

  @Post('courses/:courseId/copy-syllabus')
  @ApiOperation({ summary: 'Get or Link Syllabus from Other Course/Subject' })
  @RequirePermission('academic_planning.syllabus_unit.create')
  async copyOrLinkSyllabus(
    @Param('courseId') courseId: string,
    @Body() dto: ApCopyCourseDataDto,
    @CurrentUser() user: any
  ) {
    return this.core.copyOrLinkSyllabusFromCourse(courseId, dto, user);
  }

  @Get('course-outcomes')
  @ApiOperation({ summary: 'List Course Outcomes (CO) with Active/Inactive filter' })
  @RequirePermission('academic_planning.course_outcome.view')
  async listCourseOutcomes(@Query() query: Record<string, any>) {
    return this.core.listCourseOutcomes(query);
  }

  @Post('course-outcomes')
  @ApiOperation({ summary: 'Add Course Outcome (CO)' })
  @RequirePermission('academic_planning.course_outcome.create')
  async createCourseOutcome(@Body() dto: ApUpsertCourseOutcomeDto) {
    return this.core.upsertCourseOutcome(dto);
  }

  @Put('course-outcomes/:id')
  @ApiOperation({ summary: 'Edit Course Outcome or toggle Active/Inactive' })
  @RequirePermission('academic_planning.course_outcome.update')
  async updateCourseOutcome(@Param('id') id: string, @Body() dto: ApUpsertCourseOutcomeDto) {
    return this.core.upsertCourseOutcome(dto, id);
  }

  @Delete('course-outcomes/:id')
  @ApiOperation({ summary: 'Delete Course Outcome' })
  @RequirePermission('academic_planning.course_outcome.delete')
  async deleteCourseOutcome(@Param('id') id: string) {
    return this.core.deleteCourseOutcome(id);
  }

  @Get('co-po-mappings')
  @ApiOperation({ summary: 'List CO-PO Mappings & Average CO Correlation (Max 3.00)' })
  @RequirePermission('academic_planning.co_po_map.view')
  async listCoPoMappings(@Query() query: Record<string, any>) {
    return this.core.listCoPoMappings(query);
  }

  @Post('co-po-mappings')
  @ApiOperation({ summary: 'Upsert CO-PO Mapping Value (1..3) & Justification' })
  @RequirePermission('academic_planning.co_po_map.create')
  async upsertCoPoMap(@Body() dto: ApUpsertCoPoMapDto) {
    return this.core.upsertCoPoMap(dto);
  }

  @Post('co-po-mappings/publish')
  @ApiOperation({ summary: 'Publish or Unpublish CO-PO Mappings for a Course' })
  @RequirePermission('academic_planning.co_po_map.update')
  async publishCoPo(@Body() dto: ApPublishCoPoDto) {
    return this.core.publishCourseCoPoMappings(dto);
  }

  @Delete('co-po-mappings/:coId/:poId')
  @ApiOperation({ summary: 'Delete CO-PO Mapping' })
  @RequirePermission('academic_planning.co_po_map.delete')
  async deleteCoPo(@Param('coId') coId: string, @Param('poId') poId: string) {
    return this.core.deleteCoPoMap(coId, poId);
  }

  @Get('learning-outcomes')
  @ApiOperation({ summary: 'List Unit / Learning Outcomes (LO)' })
  @RequirePermission('academic_planning.learning_outcome.view')
  async listLearningOutcomes(@Query() query: Record<string, any>) {
    return this.core.listLearningOutcomes(query);
  }

  @Post('learning-outcomes')
  @ApiOperation({ summary: 'Add Unit / Learning Outcome' })
  @RequirePermission('academic_planning.learning_outcome.create')
  async createLearningOutcome(@Body() dto: ApUpsertLearningOutcomeDto) {
    return this.core.upsertLearningOutcome(dto);
  }

  @Put('learning-outcomes/:id')
  @ApiOperation({ summary: 'Update Unit / Learning Outcome or toggle Active/Inactive' })
  @RequirePermission('academic_planning.learning_outcome.update')
  async updateLearningOutcome(@Param('id') id: string, @Body() dto: ApUpsertLearningOutcomeDto) {
    return this.core.upsertLearningOutcome(dto, id);
  }

  @Post('learning-outcomes/bulk-delete')
  @ApiOperation({ summary: 'Delete Unit / Learning Outcomes in Bulk' })
  @RequirePermission('academic_planning.learning_outcome.delete')
  async bulkDeleteLearningOutcomes(@Body() dto: ApBulkIdsDto) {
    return this.core.bulkDeleteLearningOutcomes(dto);
  }

  @Get('course-statements')
  @ApiOperation({ summary: 'List Course Objectives, Learning Objectives, Intellectual Skills & Motor Skills' })
  @RequirePermission('academic_planning.course_statement.view')
  async listCourseStatements(@Query() query: Record<string, any>) {
    return this.core.listCourseStatements(query);
  }

  @Post('course-statements')
  @ApiOperation({ summary: 'Add Course Objective, Learning Objective, Intellectual Skill or Motor Skill' })
  @RequirePermission('academic_planning.course_statement.create')
  async createCourseStatement(@Body() dto: ApUpsertCourseStatementDto) {
    return this.core.upsertCourseStatement(dto);
  }

  @Put('course-statements/:id')
  @ApiOperation({ summary: 'Edit Course Statement or toggle Active/Inactive' })
  @RequirePermission('academic_planning.course_statement.update')
  async updateCourseStatement(@Param('id') id: string, @Body() dto: ApUpsertCourseStatementDto) {
    return this.core.upsertCourseStatement(dto, id);
  }

  @Post('course-statements/bulk-delete')
  @ApiOperation({ summary: 'Delete Course Statements / Objectives in Bulk' })
  @RequirePermission('academic_planning.course_statement.delete')
  async bulkDeleteCourseStatements(@Body() dto: ApBulkIdsDto) {
    return this.core.bulkDeleteCourseStatements(dto);
  }

  @Post('courses/:courseId/copy-items/:entity')
  @ApiOperation({ summary: 'Get COs, LOs, CO-PO Maps, Objectives, or Intellectual/Motor Skills from Other Course' })
  @RequirePermission('academic_planning.course_statement.create')
  async copyItemsFromCourse(
    @Param('courseId') courseId: string,
    @Param('entity') entity: any,
    @Body() dto: ApCopyCourseDataDto
  ) {
    return this.core.copyOutcomesOrStatementsFromCourse(courseId, entity, dto);
  }

  // =========================================================================
  // 3. SESSIONS, VIRTUAL CLASSROOM, ATTENDANCE, POLLS & TRANSFERS
  // =========================================================================

  @Get('sessions')
  @ApiOperation({ summary: 'List Sessions, Tutorials, Revisions, Recesses & Inactive/Cancelled Sessions with Session Owner' })
  @RequirePermission('academic_planning.class_session.view')
  async listSessions(@Query() query: Record<string, any>) {
    return this.core.listSessions(query);
  }

  @Post('sessions')
  @ApiOperation({ summary: 'Add Session, Tutorial, Revision, or Recess (validates weekly offs & holidays)' })
  @RequirePermission('academic_planning.class_session.create')
  async createSession(@Body() dto: ApCreateSessionDto, @CurrentUser() user: any) {
    return this.core.createSession(dto, user);
  }

  @Put('sessions/:id')
  @ApiOperation({ summary: 'Update Session, Topics, Completion Status, Online Link & Recording' })
  @RequirePermission('academic_planning.class_session.update')
  async updateSession(@Param('id') id: string, @Body() dto: ApUpdateSessionDto) {
    return this.core.updateSession(id, dto);
  }

  @Post('sessions/:id/virtual-classroom')
  @ApiOperation({ summary: 'Link Virtual Classroom (Google Meet / Zoom) & Share Recording' })
  @RequirePermission('academic_planning.class_session.update')
  async linkVirtualClassroom(@Param('id') id: string, @Body() dto: ApLinkVirtualClassroomDto) {
    return this.core.linkVirtualClassroom(id, dto);
  }

  @Post('sessions/bulk-cancel')
  @ApiOperation({ summary: 'Cancel Sessions in Bulk' })
  @RequirePermission('academic_planning.class_session.update')
  async bulkCancelSessions(@Body() dto: ApBulkIdsDto) {
    return this.core.bulkCancelOrDeleteSessions('cancel', dto);
  }

  @Post('sessions/bulk-delete')
  @ApiOperation({ summary: 'Delete Sessions in Bulk' })
  @RequirePermission('academic_planning.class_session.delete')
  async bulkDeleteSessions(@Body() dto: ApBulkIdsDto) {
    return this.core.bulkCancelOrDeleteSessions('delete', dto);
  }

  @Get('sessions/:id/attendance')
  @ApiOperation({ summary: 'Get Session Attendance Roster (Structured Student Name, Roll/ERP ID & Approved Leave resolution)' })
  @RequirePermission('academic_planning.attendance_record.view')
  async getSessionAttendance(@Param('id') id: string, @Query() query: Record<string, any>) {
    return this.core.getSessionAttendance(id, query);
  }

  @Post('sessions/:id/attendance')
  @ApiOperation({ summary: 'Mark or Update Session Attendance (enforces edit window rule & bulk comma-separated absent IDs)' })
  @RequirePermission('academic_planning.attendance_record.create')
  async markSessionAttendance(
    @Param('id') id: string,
    @Body() dto: ApMarkAttendanceDto,
    @CurrentUser() user: any
  ) {
    return this.core.markSessionAttendance(id, dto, user);
  }

  @Post('attendance/bulk-update')
  @ApiOperation({ summary: 'Update Attendance in Bulk across multiple sessions' })
  @RequirePermission('academic_planning.attendance_record.update')
  async bulkUpdateAttendance(@Body() dto: ApBulkUpdateAttendanceDto, @CurrentUser() user: any) {
    return this.core.bulkUpdateAttendance(dto, user);
  }

  @Get('polls')
  @ApiOperation({ summary: 'List Integrated Student Polls & Direct Session Feedback' })
  @RequirePermission('academic_planning.student_poll.view')
  async listPolls(@Query() query: Record<string, any>) {
    return this.core.listPolls(query);
  }

  @Post('polls')
  @ApiOperation({ summary: 'Create Student Poll in Session or Course Offering' })
  @RequirePermission('academic_planning.student_poll.create')
  async createPoll(@Body() dto: ApCreatePollDto, @CurrentUser() user: any) {
    return this.core.createPoll(dto, user);
  }

  @Post('polls/:id/vote')
  @ApiOperation({ summary: 'Submit Student Poll Response' })
  @RequirePermission('academic_planning.student_poll_response.create')
  async votePoll(@Param('id') id: string, @Body() dto: ApVotePollDto, @CurrentUser() user: any) {
    return this.core.votePoll(id, dto, user);
  }

  @Get('transfer-requests')
  @ApiOperation({ summary: 'List Sent & Received Session Transfer Requests' })
  @RequirePermission('academic_planning.session_transfer_request.view')
  async listTransfers(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.listTransferRequests(query, user);
  }

  @Post('transfer-requests')
  @ApiOperation({ summary: 'Create Single or Multi-Faculty Elective Session Transfer Request' })
  @RequirePermission('academic_planning.session_transfer_request.create')
  async createTransfer(@Body() dto: ApCreateTransferDto, @CurrentUser() user: any) {
    return this.core.createTransferRequests(dto, user);
  }

  @Post('transfer-requests/:id/accept')
  @ApiOperation({ summary: 'Accept Session Transfer Request (moves owner_employee_id on the session)' })
  @RequirePermission('academic_planning.session_transfer_request.update')
  async acceptTransfer(
    @Param('id') id: string,
    @Body() body: { remark?: string },
    @CurrentUser() user: any
  ) {
    return this.core.respondTransferRequest(id, 'accept', body?.remark, user);
  }

  @Post('transfer-requests/:id/decline')
  @ApiOperation({ summary: 'Decline Session Transfer Request' })
  @RequirePermission('academic_planning.session_transfer_request.update')
  async declineTransfer(
    @Param('id') id: string,
    @Body() body: { remark?: string },
    @CurrentUser() user: any
  ) {
    return this.core.respondTransferRequest(id, 'decline', body?.remark, user);
  }

  @Post('transfer-requests/:id/cancel')
  @ApiOperation({ summary: 'Cancel Sent Session Transfer Request' })
  @RequirePermission('academic_planning.session_transfer_request.update')
  async cancelTransfer(@Param('id') id: string, @CurrentUser() user: any) {
    return this.core.respondTransferRequest(id, 'cancel', undefined, user);
  }

  // =========================================================================
  // 4. ACADEMIC CALENDAR, STUDENT LEAVES, BIOMETRIC & NOTIFICATION RULES
  // =========================================================================

  @Get('calendar-events')
  @ApiOperation({ summary: 'List Academic Calendar Events, Holidays & Exams with Dept/Program/Semester & Color Codes' })
  @RequirePermission('academic_planning.academic_calendar_event.view')
  async listCalendarEvents(@Query() query: Record<string, any>) {
    return this.core.listCalendarEvents(query);
  }

  @Post('calendar-events')
  @ApiOperation({ summary: 'Add Academic Calendar Event or Holiday' })
  @RequirePermission('academic_planning.academic_calendar_event.create')
  async createCalendarEvent(@Body() dto: ApUpsertCalendarEventDto, @CurrentUser() user: any) {
    return this.core.upsertCalendarEvent(dto, user);
  }

  @Put('calendar-events/:id')
  @ApiOperation({ summary: 'Edit Academic Calendar Event or toggle Active/Inactive' })
  @RequirePermission('academic_planning.academic_calendar_event.update')
  async updateCalendarEvent(
    @Param('id') id: string,
    @Body() dto: ApUpsertCalendarEventDto,
    @CurrentUser() user: any
  ) {
    return this.core.upsertCalendarEvent(dto, user, id);
  }

  @Delete('calendar-events/:id')
  @ApiOperation({ summary: 'Delete Academic Calendar Event' })
  @RequirePermission('academic_planning.academic_calendar_event.delete')
  async deleteCalendarEvent(@Param('id') id: string) {
    return this.core.deleteCalendarEvent(id);
  }

  @Get('students/search')
  @ApiOperation({ summary: 'Student Search by PRN / University Number / Roll No / ERP ID / Admission No' })
  @RequirePermission('academic_planning.student_leave.view')
  async searchStudents(@Query() query: Record<string, any>) {
    return this.core.searchStudentsByPrnOrRoll(query);
  }

  @Get('student-leaves')
  @ApiOperation({ summary: 'List Student Leaves with PRN/Roll search & advanced filters' })
  @RequirePermission('academic_planning.student_leave.view')
  async listStudentLeaves(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.listStudentLeaves(query, user);
  }

  @Post('student-leaves')
  @ApiOperation({ summary: 'Add or Request Student Leave (Admin, Student Web/App, or Parent App)' })
  @RequirePermission('academic_planning.student_leave.create')
  async createStudentLeave(@Body() dto: ApUpsertStudentLeaveDto, @CurrentUser() user: any) {
    return this.core.upsertStudentLeave(dto, user);
  }

  @Put('student-leaves/:id')
  @ApiOperation({ summary: 'Edit Student Leave or toggle Active/Inactive' })
  @RequirePermission('academic_planning.student_leave.update')
  async updateStudentLeave(
    @Param('id') id: string,
    @Body() dto: ApUpsertStudentLeaveDto,
    @CurrentUser() user: any
  ) {
    return this.core.upsertStudentLeave(dto, user, id);
  }

  @Post('student-leaves/:id/approve')
  @ApiOperation({ summary: 'Approve Student Leave (marks covered sessions as Leave, never Absent)' })
  @RequirePermission('academic_planning.student_leave.approve')
  async approveStudentLeave(@Param('id') id: string, @CurrentUser() user: any) {
    return this.core.decideStudentLeave(id, 'approved', user);
  }

  @Post('student-leaves/:id/reject')
  @ApiOperation({ summary: 'Reject Student Leave' })
  @RequirePermission('academic_planning.student_leave.approve')
  async rejectStudentLeave(@Param('id') id: string, @CurrentUser() user: any) {
    return this.core.decideStudentLeave(id, 'rejected', user);
  }

  @Get('biometric')
  @ApiOperation({ summary: 'List Biometric Devices, Alphanumeric User Mappings & Recent Punches' })
  @RequirePermission('academic_planning.biometric_user_map.view')
  async listBiometric(@Query() query: Record<string, any>) {
    return this.core.listBiometricDevicesAndMappings(query);
  }

  @Post('biometric/devices')
  @ApiOperation({ summary: 'Register or Update Biometric Attendance Device' })
  @RequirePermission('academic_planning.settings.configure')
  async upsertBiometricDevice(@Body() dto: ApUpsertBiometricDeviceDto) {
    return this.core.upsertBiometricDevice(dto);
  }

  @Post('biometric/mappings')
  @ApiOperation({ summary: 'Map Person to Alphanumeric Biometric Device User ID' })
  @RequirePermission('academic_planning.biometric_user_map.create')
  async upsertBiometricMap(@Body() dto: ApUpsertBiometricMapDto) {
    return this.core.upsertBiometricMap(dto);
  }

  @Post('biometric/sync')
  @ApiOperation({ summary: 'Sync Biometric Device Punches (Pull or Push) into Session Attendance Records' })
  @RequirePermission('academic_planning.attendance_record.create')
  async syncBiometric(@Body() dto: ApBiometricSyncDto) {
    return this.core.syncBiometricPunches(dto);
  }

  @Get('biometric/student-course-report')
  @ApiOperation({ summary: 'Student-Wise Biometric Attendance by Course' })
  @RequirePermission('academic_planning.attendance_record.view')
  async getStudentBiometricReport(@Query() query: Record<string, any>) {
    return this.core.getStudentBiometricByCourseReport(query);
  }

  @Get('notification-rules')
  @ApiOperation({ summary: 'List Automatic Attendance & Absent Email Notification Rules' })
  @RequirePermission('academic_planning.attendance_notification_rule.view')
  async listNotificationRules() {
    return this.core.listNotificationRules();
  }

  @Post('notification-rules')
  @ApiOperation({ summary: 'Create Attendance Notification Rule' })
  @RequirePermission('academic_planning.attendance_notification_rule.create')
  async createNotificationRule(@Body() dto: ApUpsertNotificationRuleDto) {
    return this.core.upsertNotificationRule(dto);
  }

  @Put('notification-rules/:id')
  @ApiOperation({ summary: 'Update Attendance Notification Rule' })
  @RequirePermission('academic_planning.attendance_notification_rule.update')
  async updateNotificationRule(@Param('id') id: string, @Body() dto: ApUpsertNotificationRuleDto) {
    return this.core.upsertNotificationRule(dto, id);
  }

  @Delete('notification-rules/:id')
  @ApiOperation({ summary: 'Delete Attendance Notification Rule' })
  @RequirePermission('academic_planning.attendance_notification_rule.delete')
  async deleteNotificationRule(@Param('id') id: string) {
    return this.core.deleteNotificationRule(id);
  }

  @Post('notification-rules/dispatch')
  @ApiOperation({ summary: 'Evaluate active attendance_notification_rule rows and send Resend emails, Push & SMS' })
  @RequirePermission('academic_planning.attendance_notification_rule.create')
  async dispatchNotifications(@Body() dto: ApDispatchNotificationsDto, @CurrentUser() user: any) {
    return this.core.dispatchAttendanceNotifications(dto, user);
  }

  // =========================================================================
  // 5. UNIFIED CSV IMPORT / TEMPLATE / ERROR FILE & V3 REPORTS SUITE
  // =========================================================================

  @Get('imports/:entity/template')
  @ApiOperation({ summary: 'Download CSV Import Template (syllabus, learning_outcomes, co_po_map, course_statements, student_leaves, biometric_mappings, offering_students)' })
  @RequirePermission('academic_planning.class_session.view')
  async downloadImportTemplate(@Param('entity') entity: string, @Res({ passthrough: true }) res: Response) {
    const csv = this.core.getImportTemplate(entity);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="academic_planning_${entity}_template.csv"`);
    return csv;
  }

  @Post('imports/:entity')
  @ApiOperation({ summary: 'Import CSV for Academic Planning Entity with validation error reporting' })
  @RequirePermission('academic_planning.class_session.create')
  async importEntity(@Param('entity') entity: string, @Body() dto: ApImportCsvDto, @CurrentUser() user: any) {
    return this.core.importEntityCsv(entity, dto, user);
  }

  @Get('import-jobs/:id/errors')
  @ApiOperation({ summary: 'Download CSV Validation Errors for an Academic Planning Import Job' })
  @RequirePermission('academic_planning.class_session.view')
  async downloadImportErrors(@Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.core.getImportJobErrorCsv(id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="academic_planning_import_errors_${id}.csv"`);
    return csv;
  }

  @Get('reports/proposed-completion')
  @ApiOperation({ summary: 'Proposed Planning, Completion, Tutorial/Revision, Cancelled & Content Beyond Syllabus Report' })
  @RequirePermission('academic_planning.class_session.view')
  async getProposedCompletionReport(@Query() query: Record<string, any>) {
    return this.reports.getProposedAndCompletionReport(query);
  }

  @Get('reports/:reportKey/export')
  @ApiOperation({ summary: 'Export Academic Planning Report matching on-screen filters as CSV' })
  @RequirePermission('academic_planning.attendance_record.export')
  async exportReport(
    @Param('reportKey') reportKey: string,
    @Query() query: Record<string, any>,
    @CurrentUser() user: any
  ) {
    return this.reports.exportReportCsv(reportKey, query, user);
  }

  @Get('reports/:reportKey')
  @ApiOperation({ summary: 'Run V3 Admin Report (master_attendance, month_wise_attendance, defaulters, semester_absent, study_materials, cbcs_experiential)' })
  @RequirePermission('academic_planning.attendance_record.view')
  async getAdminReport(@Param('reportKey') reportKey: string, @Query() query: Record<string, any>) {
    return this.reports.getAdminReportSuite(reportKey, query);
  }

  // =========================================================================
  // 6. SETTINGS, RULES, LOOKUPS, TEMPLATES, PRINT & MULTI-ROLE PORTALS
  // =========================================================================

  @Get('settings')
  @ApiOperation({ summary: 'Get V3 Settings, Rules, Leave Types, Syllabus Types, Methodologies & Templates' })
  @RequirePermission('academic_planning.class_session.view')
  async getSettings() {
    return this.core.getSettingsBundle();
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update V3 General Settings (V2/V3 WebApp Access, Auto/Manual Syllabus, Biometric Window, SMS Schedule)' })
  @RequirePermission('academic_planning.settings.configure')
  async updateSettings(@Body() dto: ApUpdateSettingsDto, @CurrentUser() user: any) {
    return this.core.updateGeneralSettings(dto, user);
  }

  @Post('settings/rules')
  @ApiOperation({ summary: 'Configure Academic Rule (including attendance_edit_window_hours & backdated_attendance_days)' })
  @RequirePermission('academic_planning.settings.configure')
  async upsertRule(@Body() dto: ApUpsertRuleDto) {
    return this.core.upsertAcademicRule(dto);
  }

  @Post('settings/lookups')
  @ApiOperation({ summary: 'Create Student Leave Type, Teaching Methodology, Custom Syllabus Type or Custom Course Type' })
  @RequirePermission('academic_planning.settings.configure')
  async createLookup(@Body() dto: ApUpsertLookupDto) {
    return this.core.upsertLookupValue(dto);
  }

  @Put('settings/lookups/:id')
  @ApiOperation({ summary: 'Update Master Lookup Value' })
  @RequirePermission('academic_planning.settings.configure')
  async updateLookup(@Param('id') id: string, @Body() dto: ApUpsertLookupDto) {
    return this.core.upsertLookupValue(dto, id);
  }

  @Post('templates')
  @ApiOperation({ summary: 'Configure Editable Report Header, Body & Footer document_template' })
  @RequirePermission('academic_planning.settings.configure')
  async upsertTemplate(@Body() dto: ApUpsertTemplateDto, @CurrentUser() user: any) {
    return this.reports.upsertTemplate(dto, user);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render Academic Planning, Attendance, CO-PO, Objectives/Skills or Calendar to PDF' })
  @RequirePermission('academic_planning.class_session.export')
  async printDossier(@Body() dto: ApPrintDto, @CurrentUser() user: any) {
    return this.reports.printDossier(dto, user);
  }

  // --- Staff Self-Service / Faculty App, Student Web/App & Parent App Portals ---

  @Get('faculty/portal')
  @ApiOperation({ summary: 'Faculty Self-Service & Faculty App: Assigned Courses, My Calendar & Yet-to-Respond Transfers' })
  @RequirePermission('academic_planning.class_session.view')
  async getFacultyPortal(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.reports.getFacultyPortalOverview(query, user);
  }

  @Get('student/portal')
  @ApiOperation({ summary: 'Student Web & Student App: Attendance %, Day-wise Calendar, Stream with Topic/Unit/CO/LO, Polls & Leaves' })
  @RequirePermission('academic_planning.class_session.view')
  async getStudentPortal(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.reports.getStudentPortalDashboard(query, user);
  }

  @Get('parent/portal')
  @ApiOperation({ summary: 'Parent App: Ward Average Attendance %, Day-wise Calendar, Student Classes & Session Details' })
  @RequirePermission('academic_planning.class_session.view')
  async getParentPortal(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.reports.getParentPortalDashboard(query, user);
  }
}
