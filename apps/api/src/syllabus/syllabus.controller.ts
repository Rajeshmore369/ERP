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
import { SyllabusService } from './syllabus.service.js';
import {
  CreateSyllabusUnitDto,
  UpdateSyllabusUnitDto,
  CreateSyllabusTopicDto,
  UpdateSyllabusTopicDto,
  AssignTopicInstructorDto,
  BulkAssignTopicInstructorDto,
  UpsertSyllabusEditAccessDto,
  ToggleSyllabusEditAccessDto,
  BulkToggleSyllabusEditAccessDto,
  CreateCourseOutcomeDto,
  UpdateCourseOutcomeDto,
  ReorderCourseOutcomesDto,
  CreateLearningOutcomeDto,
  UpdateLearningOutcomeDto,
  ImportSyllabusCsvDto,
  UpdateStudentOutcomeVisibilityDto,
  UpsertCustomSyllabusTypeDto,
  UpsertSyllabusTemplateDto,
  PrintSyllabusDto,
} from './dto/syllabus.dto.js';

@ApiTags('Syllabus (Syllabus Management)')
@ApiBearerAuth()
@RequireModule('syllabus')
@Controller('syllabus')
export class SyllabusController {
  constructor(private readonly service: SyllabusService) {}

  // =========================================================================
  // 1. OVERVIEW, COURSE SYLLABUS TREE & CUSTOM SYLLABUS TYPES
  // =========================================================================

  @Get('overview')
  @ApiOperation({ summary: 'Syllabus Management Overview KPIs, course matrix, outcome visibility & lookups' })
  @RequirePermission('syllabus.syllabus_unit.view')
  async getOverview(@Query() query: Record<string, any>) {
    return this.service.getOverview(query);
  }

  @Get('courses/:courseId/tree')
  @ApiOperation({
    summary: 'Get complete hierarchical Units -> Topics -> Subtopics, Assigned Instructors, COs & LOs for a Course',
  })
  @RequirePermission('syllabus.syllabus_unit.view')
  async getCourseSyllabusTree(@Param('courseId') courseId: string) {
    return this.service.getCourseSyllabusTree(courseId);
  }

  @Get('custom-syllabus-types')
  @ApiOperation({ summary: 'List custom syllabus types from lookup_value (list syllabus_type)' })
  @RequirePermission('syllabus.syllabus_unit.view')
  async listCustomSyllabusTypes() {
    return this.service.listCustomSyllabusTypes();
  }

  @Post('custom-syllabus-types')
  @ApiOperation({ summary: 'Create a custom syllabus type in lookup_value' })
  @RequirePermission('syllabus.settings.configure')
  async createCustomSyllabusType(@Body() dto: UpsertCustomSyllabusTypeDto) {
    return this.service.createCustomSyllabusType(dto);
  }

  @Put('custom-syllabus-types/:id')
  @ApiOperation({ summary: 'Update a custom syllabus type in lookup_value' })
  @RequirePermission('syllabus.settings.configure')
  async updateCustomSyllabusType(@Param('id') id: string, @Body() dto: UpsertCustomSyllabusTypeDto) {
    return this.service.updateCustomSyllabusType(id, dto);
  }

  @Delete('custom-syllabus-types/:id')
  @ApiOperation({ summary: 'Deactivate a custom syllabus type in lookup_value' })
  @RequirePermission('syllabus.settings.configure')
  async deleteCustomSyllabusType(@Param('id') id: string) {
    return this.service.deleteCustomSyllabusType(id);
  }

  // =========================================================================
  // 2. IMPORT SYLLABUS (CSV Template, Import & Error CSV Download)
  // =========================================================================

  @Get('import/template')
  @ApiOperation({ summary: 'Download CSV template for Bulk Syllabus Import (units, topics, subtopics & instructors)' })
  @RequirePermission('syllabus.syllabus_unit.view')
  async downloadSyllabusImportTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.service.getSyllabusImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="syllabus_import_template.csv"');
    return csv;
  }

  @Post('import')
  @ApiOperation({ summary: 'Import Syllabus units, topics, subtopics & instructors via CSV with validation error report' })
  @RequirePermission('syllabus.syllabus_unit.create')
  async importSyllabus(@Body() dto: ImportSyllabusCsvDto, @CurrentUser() user: any) {
    return this.service.importSyllabus(dto, user);
  }

  @Get('import-jobs/:id/errors')
  @ApiOperation({ summary: 'Download CSV validation errors for a Syllabus Import job' })
  @RequirePermission('syllabus.syllabus_unit.view')
  async downloadImportJobErrors(@Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.service.getImportJobErrorCsv(id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="syllabus_import_errors_${id}.csv"`);
    return csv;
  }

  // =========================================================================
  // 3. SYLLABUS UNITS (syllabus_unit)
  // =========================================================================

  @Get('units/export')
  @ApiOperation({ summary: 'Export Syllabus Units matching filters as CSV' })
  @RequirePermission('syllabus.syllabus_unit.export')
  async exportUnits(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportUnits(query, user);
  }

  @Get('units')
  @ApiOperation({ summary: 'List Syllabus Units with search, filters, sort & pagination' })
  @RequirePermission('syllabus.syllabus_unit.view')
  async listUnits(@Query() query: Record<string, any>) {
    return this.service.listUnits(query);
  }

  @Get('units/:id')
  @ApiOperation({ summary: 'Get Syllabus Unit by ID' })
  @RequirePermission('syllabus.syllabus_unit.view')
  async getUnit(@Param('id') id: string) {
    return this.service.getUnit(id);
  }

  @Post('units')
  @ApiOperation({ summary: 'Create Syllabus Unit (enforces syllabus_edit_access for non-admins)' })
  @RequirePermission('syllabus.syllabus_unit.create')
  async createUnit(@Body() dto: CreateSyllabusUnitDto, @CurrentUser() user: any) {
    return this.service.createUnit(dto, user);
  }

  @Put('units/:id')
  @ApiOperation({ summary: 'Update Syllabus Unit (enforces syllabus_edit_access for non-admins)' })
  @RequirePermission('syllabus.syllabus_unit.update')
  async updateUnit(@Param('id') id: string, @Body() dto: UpdateSyllabusUnitDto, @CurrentUser() user: any) {
    return this.service.updateUnit(id, dto, user);
  }

  @Delete('units/:id')
  @ApiOperation({ summary: 'Delete Syllabus Unit (enforces syllabus_edit_access for non-admins)' })
  @RequirePermission('syllabus.syllabus_unit.delete')
  async deleteUnit(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deleteUnit(id, user);
  }

  // =========================================================================
  // 4. SYLLABUS TOPICS, SUBTOPIC ADDITION & ASSIGN INSTRUCTOR (syllabus_topic)
  // =========================================================================

  @Get('topics/export')
  @ApiOperation({ summary: 'Export Syllabus Topics & Subtopics matching filters as CSV' })
  @RequirePermission('syllabus.syllabus_topic.export')
  async exportTopics(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportTopics(query, user);
  }

  @Post('topics/bulk-assign-instructor')
  @ApiOperation({ summary: 'Assign Instructor to multiple Syllabus Topics / Subtopics in bulk' })
  @RequirePermission('syllabus.syllabus_topic.update')
  async bulkAssignTopicInstructor(@Body() dto: BulkAssignTopicInstructorDto, @CurrentUser() user: any) {
    return this.service.bulkAssignTopicInstructor(dto, user);
  }

  @Get('topics')
  @ApiOperation({ summary: 'List Syllabus Topics & Subtopics with search, filters, sort & pagination' })
  @RequirePermission('syllabus.syllabus_topic.view')
  async listTopics(@Query() query: Record<string, any>) {
    return this.service.listTopics(query);
  }

  @Get('topics/:id')
  @ApiOperation({ summary: 'Get Syllabus Topic or Subtopic by ID' })
  @RequirePermission('syllabus.syllabus_topic.view')
  async getTopic(@Param('id') id: string) {
    return this.service.getTopic(id);
  }

  @Post('topics')
  @ApiOperation({ summary: 'Add Topic or Subtopic (enforces syllabus_edit_access for non-admins)' })
  @RequirePermission('syllabus.syllabus_topic.create')
  async createTopic(@Body() dto: CreateSyllabusTopicDto, @CurrentUser() user: any) {
    return this.service.createTopic(dto, user);
  }

  @Post('topics/:parentTopicId/subtopics')
  @ApiOperation({ summary: 'Subtopic Addition under a Parent Topic (enforces syllabus_edit_access for non-admins)' })
  @RequirePermission('syllabus.syllabus_topic.create')
  async addSubtopic(
    @Param('parentTopicId') parentTopicId: string,
    @Body() dto: CreateSyllabusTopicDto,
    @CurrentUser() user: any
  ) {
    return this.service.addSubtopic(parentTopicId, dto, user);
  }

  @Post('topics/:id/assign-instructor')
  @ApiOperation({ summary: 'Assign Instructor to Syllabus Topic or Subtopic' })
  @RequirePermission('syllabus.syllabus_topic.update')
  async assignTopicInstructor(
    @Param('id') id: string,
    @Body() dto: AssignTopicInstructorDto,
    @CurrentUser() user: any
  ) {
    return this.service.assignTopicInstructor(id, dto, user);
  }

  @Put('topics/:id')
  @ApiOperation({ summary: 'Update Syllabus Topic or Subtopic (enforces syllabus_edit_access for non-admins)' })
  @RequirePermission('syllabus.syllabus_topic.update')
  async updateTopic(@Param('id') id: string, @Body() dto: UpdateSyllabusTopicDto, @CurrentUser() user: any) {
    return this.service.updateTopic(id, dto, user);
  }

  @Delete('topics/:id')
  @ApiOperation({ summary: 'Delete Syllabus Topic or Subtopic (enforces syllabus_edit_access for non-admins)' })
  @RequirePermission('syllabus.syllabus_topic.delete')
  async deleteTopic(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deleteTopic(id, user);
  }

  // =========================================================================
  // 5. TOGGLE SYLLABUS ADDITION ACCESS (syllabus_edit_access)
  // =========================================================================

  @Get('edit-access/export')
  @ApiOperation({ summary: 'Export Syllabus Addition Access statuses as CSV' })
  @RequirePermission('syllabus.syllabus_edit_access.export')
  async exportEditAccess(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportEditAccess(query, user);
  }

  @Post('edit-access/bulk-toggle')
  @ApiOperation({ summary: 'Bulk open or close Syllabus Addition Access across course offerings' })
  @RequirePermission('syllabus.syllabus_edit_access.update')
  async bulkToggleEditAccess(@Body() dto: BulkToggleSyllabusEditAccessDto, @CurrentUser() user: any) {
    return this.service.bulkToggleEditAccess(dto, user);
  }

  @Get('edit-access')
  @ApiOperation({ summary: 'List Course Offerings and their Syllabus Addition Access (open / closed)' })
  @RequirePermission('syllabus.syllabus_edit_access.view')
  async listEditAccess(@Query() query: Record<string, any>) {
    return this.service.listEditAccess(query);
  }

  @Get('edit-access/:offeringId')
  @ApiOperation({ summary: 'Get Syllabus Addition Access state for a Course Offering' })
  @RequirePermission('syllabus.syllabus_edit_access.view')
  async getEditAccess(@Param('offeringId') offeringId: string) {
    return this.service.getEditAccess(offeringId);
  }

  @Post('edit-access')
  @ApiOperation({ summary: 'Create or set Syllabus Addition Access for a Course Offering' })
  @RequirePermission('syllabus.syllabus_edit_access.create')
  async createEditAccess(@Body() dto: UpsertSyllabusEditAccessDto, @CurrentUser() user: any) {
    return this.service.upsertEditAccess(dto, user);
  }

  @Put('edit-access/:offeringId')
  @ApiOperation({ summary: 'Update Syllabus Addition Access for a Course Offering' })
  @RequirePermission('syllabus.syllabus_edit_access.update')
  async updateEditAccess(
    @Param('offeringId') offeringId: string,
    @Body() dto: ToggleSyllabusEditAccessDto,
    @CurrentUser() user: any
  ) {
    return this.service.toggleEditAccess(offeringId, dto, user);
  }

  @Post('edit-access/:offeringId/toggle')
  @ApiOperation({ summary: 'Toggle Syllabus Addition Access open or closed for a Course Offering' })
  @RequirePermission('syllabus.syllabus_edit_access.update')
  async toggleEditAccess(
    @Param('offeringId') offeringId: string,
    @Body() dto: ToggleSyllabusEditAccessDto,
    @CurrentUser() user: any
  ) {
    return this.service.toggleEditAccess(offeringId, dto, user);
  }

  @Delete('edit-access/:offeringId')
  @ApiOperation({ summary: 'Reset Syllabus Addition Access to default open state' })
  @RequirePermission('syllabus.syllabus_edit_access.delete')
  async deleteEditAccess(@Param('offeringId') offeringId: string) {
    return this.service.deleteEditAccess(offeringId);
  }

  // =========================================================================
  // 6. COURSE OUTCOMES & CO ORDERING FOR FACULTY (course_outcome)
  // =========================================================================

  @Get('course-outcomes/export')
  @ApiOperation({ summary: 'Export Course Outcomes (CO) as CSV' })
  @RequirePermission('syllabus.course_outcome.export')
  async exportCourseOutcomes(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportCourseOutcomes(query, user);
  }

  @Post('course-outcomes/reorder')
  @ApiOperation({ summary: 'Academic Planning – CO Ordering Feature (Faculty & Admin Access)' })
  @RequirePermission('syllabus.course_outcome.update')
  async reorderCourseOutcomes(@Body() dto: ReorderCourseOutcomesDto) {
    return this.service.reorderCourseOutcomes(dto);
  }

  @Get('course-outcomes')
  @ApiOperation({ summary: 'View Course Outcomes (CO) ordered by display sequence' })
  @RequirePermission('syllabus.course_outcome.view')
  async listCourseOutcomes(@Query() query: Record<string, any>) {
    return this.service.listCourseOutcomes(query);
  }

  @Get('course-outcomes/:id')
  @ApiOperation({ summary: 'Get Course Outcome by ID' })
  @RequirePermission('syllabus.course_outcome.view')
  async getCourseOutcome(@Param('id') id: string) {
    return this.service.getCourseOutcome(id);
  }

  @Post('course-outcomes')
  @ApiOperation({ summary: 'Create Course Outcome (CO)' })
  @RequirePermission('syllabus.course_outcome.create')
  async createCourseOutcome(@Body() dto: CreateCourseOutcomeDto) {
    return this.service.createCourseOutcome(dto);
  }

  @Put('course-outcomes/:id')
  @ApiOperation({ summary: 'Update Course Outcome (CO)' })
  @RequirePermission('syllabus.course_outcome.update')
  async updateCourseOutcome(@Param('id') id: string, @Body() dto: UpdateCourseOutcomeDto) {
    return this.service.updateCourseOutcome(id, dto);
  }

  @Delete('course-outcomes/:id')
  @ApiOperation({ summary: 'Delete Course Outcome (CO)' })
  @RequirePermission('syllabus.course_outcome.delete')
  async deleteCourseOutcome(@Param('id') id: string) {
    return this.service.deleteCourseOutcome(id);
  }

  // =========================================================================
  // 7. LEARNING OUTCOMES (learning_outcome)
  // =========================================================================

  @Get('learning-outcomes/export')
  @ApiOperation({ summary: 'Export Learning Outcomes (LO) as CSV' })
  @RequirePermission('syllabus.learning_outcome.export')
  async exportLearningOutcomes(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportLearningOutcomes(query, user);
  }

  @Get('learning-outcomes')
  @ApiOperation({ summary: 'View Learning Outcomes (LO) linked to Syllabus Units and Course Outcomes' })
  @RequirePermission('syllabus.learning_outcome.view')
  async listLearningOutcomes(@Query() query: Record<string, any>) {
    return this.service.listLearningOutcomes(query);
  }

  @Get('learning-outcomes/:id')
  @ApiOperation({ summary: 'Get Learning Outcome by ID' })
  @RequirePermission('syllabus.learning_outcome.view')
  async getLearningOutcome(@Param('id') id: string) {
    return this.service.getLearningOutcome(id);
  }

  @Post('learning-outcomes')
  @ApiOperation({ summary: 'Create Learning Outcome (LO)' })
  @RequirePermission('syllabus.learning_outcome.create')
  async createLearningOutcome(@Body() dto: CreateLearningOutcomeDto) {
    return this.service.createLearningOutcome(dto);
  }

  @Put('learning-outcomes/:id')
  @ApiOperation({ summary: 'Update Learning Outcome (LO)' })
  @RequirePermission('syllabus.learning_outcome.update')
  async updateLearningOutcome(@Param('id') id: string, @Body() dto: UpdateLearningOutcomeDto) {
    return this.service.updateLearningOutcome(id, dto);
  }

  @Delete('learning-outcomes/:id')
  @ApiOperation({ summary: 'Delete Learning Outcome (LO)' })
  @RequirePermission('syllabus.learning_outcome.delete')
  async deleteLearningOutcome(@Param('id') id: string) {
    return this.service.deleteLearningOutcome(id);
  }

  // =========================================================================
  // 8. STUDENT WEB APP – CO & LO OUTCOME VISIBILITY
  // =========================================================================

  @Get('settings/outcome-visibility')
  @ApiOperation({ summary: 'Get Student Web App CO & LO Outcome Visibility configuration' })
  @RequirePermission('syllabus.course_outcome.view')
  async getOutcomeVisibilitySettings() {
    return this.service.getOutcomeVisibilitySettings();
  }

  @Put('settings/outcome-visibility')
  @ApiOperation({ summary: 'Configure Student Web App CO & LO Outcome Visibility' })
  @RequirePermission('syllabus.settings.configure')
  async updateOutcomeVisibilitySettings(
    @Body() dto: UpdateStudentOutcomeVisibilityDto,
    @CurrentUser() user: any
  ) {
    return this.service.updateOutcomeVisibilitySettings(dto, user);
  }

  @Get('student/courses')
  @ApiOperation({ summary: 'Student Web App: list enrolled courses with CO & LO visibility indicators' })
  @RequirePermission('syllabus.syllabus_unit.view')
  async listStudentCourses(@CurrentUser() user: any) {
    return this.service.listStudentCourses(user);
  }

  @Get('student/courses/:courseId')
  @ApiOperation({
    summary: 'Student Web App: view Course Syllabus Units, Topics, Subtopics & server-filtered CO/LO Outcomes',
  })
  @RequirePermission('syllabus.syllabus_unit.view')
  async getStudentCourseSyllabus(@Param('courseId') courseId: string) {
    return this.service.getStudentCourseSyllabus(courseId);
  }

  // =========================================================================
  // 9. EDITABLE DOCUMENT_TEMPLATE & WORKER PDF PRINT
  // =========================================================================

  @Get('templates')
  @ApiOperation({ summary: 'List editable document_template layouts for Syllabus printing' })
  @RequirePermission('syllabus.syllabus_unit.view')
  async listTemplates() {
    return this.service.listTemplates();
  }

  @Post('templates')
  @ApiOperation({ summary: 'Create or edit printable Course Syllabus document_template' })
  @RequirePermission('syllabus.settings.configure')
  async upsertTemplate(@Body() dto: UpsertSyllabusTemplateDto, @CurrentUser() user: any) {
    return this.service.upsertTemplate(dto, user);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render Course Syllabus, Topics, Subtopics & CO-LO Dossier to PDF' })
  @RequirePermission('syllabus.syllabus_unit.export')
  async printSyllabus(@Body() dto: PrintSyllabusDto, @CurrentUser() user: any) {
    return this.service.printSyllabus(dto, user);
  }
}
