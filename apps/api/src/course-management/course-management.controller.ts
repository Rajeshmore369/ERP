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
import { CourseManagementService } from './course-management.service.js';
import {
  CreateCourseDto,
  UpdateCourseDto,
  SetExperientialTagDto,
  CreateCourseOfferingDto,
  UpdateCourseOfferingDto,
  CopyPreviousYearCoursesDto,
  CreateCurriculumCourseDto,
  UpdateCurriculumCourseDto,
  CreateCourseGroupDto,
  UpdateCourseGroupDto,
  CreateCourseGroupItemDto,
  UpdateCourseGroupItemDto,
  CreateOfferingBatchDto,
  UpdateOfferingBatchDto,
  CreateOfferingBatchMemberDto,
  UpdateOfferingBatchMemberDto,
  CreateCourseRegistrationDto,
  UpdateCourseRegistrationDto,
  CreateOfferingFacultyDto,
  UpdateOfferingFacultyDto,
  ImportFacultyAssignmentCsvDto,
  CreateSkillDto,
  UpdateSkillDto,
  CreateCourseSkillDto,
  UpdateCourseSkillDto,
  UpsertCustomCourseTypeDto,
  UpsertCourseManagementTemplateDto,
  PrintCourseManagementReportDto,
} from './dto/course-management.dto.js';

@ApiTags('Courses (Course Management)')
@ApiBearerAuth()
@RequireModule('course_management')
@Controller('course-management')
export class CourseManagementController {
  constructor(private readonly service: CourseManagementService) {}

  // =========================================================================
  // 1. OVERVIEW & CUSTOM COURSE TYPES (lookup_value: course_type)
  // =========================================================================

  @Get('overview')
  @ApiOperation({ summary: 'Course Management Overview KPIs, semester/group breakdown & reference lookups' })
  @RequirePermission('course_management.curriculum_course.view')
  async getOverview(@Query() query: Record<string, any>) {
    return this.service.getOverview(query);
  }

  @Get('custom-course-types')
  @ApiOperation({ summary: 'List custom course types from lookup_value (list course_type)' })
  @RequirePermission('course_management.curriculum_course.view')
  async listCustomCourseTypes() {
    return this.service.listCustomCourseTypes();
  }

  @Post('custom-course-types')
  @ApiOperation({ summary: 'Create a custom course type in lookup_value' })
  @RequirePermission('course_management.settings.configure')
  async createCustomCourseType(@Body() dto: UpsertCustomCourseTypeDto) {
    return this.service.createCustomCourseType(dto);
  }

  @Put('custom-course-types/:id')
  @ApiOperation({ summary: 'Update a custom course type in lookup_value' })
  @RequirePermission('course_management.settings.configure')
  async updateCustomCourseType(@Param('id') id: string, @Body() dto: UpsertCustomCourseTypeDto) {
    return this.service.updateCustomCourseType(id, dto);
  }

  @Delete('custom-course-types/:id')
  @ApiOperation({ summary: 'Deactivate a custom course type in lookup_value' })
  @RequirePermission('course_management.settings.configure')
  async deleteCustomCourseType(@Param('id') id: string) {
    return this.service.deleteCustomCourseType(id);
  }

  // =========================================================================
  // 2. COURSES (Theory Regular, Theory Elective, Practical, Experiential Tag)
  // =========================================================================

  @Get('courses/export')
  @ApiOperation({ summary: 'Export Courses matching on-screen filters as CSV' })
  @RequirePermission('course_management.curriculum_course.export')
  async exportCourses(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportCourses(query, user);
  }

  @Get('courses')
  @ApiOperation({ summary: 'List Theory and Practical Courses with search, filters, sort & pagination' })
  @RequirePermission('course_management.curriculum_course.view')
  async listCourses(@Query() query: Record<string, any>) {
    return this.service.listCourses(query);
  }

  @Get('courses/:id')
  @ApiOperation({ summary: 'Get Course details and mapped skills' })
  @RequirePermission('course_management.curriculum_course.view')
  async getCourse(@Param('id') id: string) {
    return this.service.getCourse(id);
  }

  @Post('courses')
  @ApiOperation({
    summary: 'Add Theory (Regular), Theory (Elective), or Practical Subject / Course (one-decimal credits supported)',
  })
  @RequirePermission('course_management.curriculum_course.create')
  async createCourse(@Body() dto: CreateCourseDto) {
    return this.service.createCourse(dto);
  }

  @Put('courses/:id')
  @ApiOperation({ summary: 'Update Theory or Practical Subject / Course' })
  @RequirePermission('course_management.curriculum_course.update')
  async updateCourse(@Param('id') id: string, @Body() dto: UpdateCourseDto) {
    return this.service.updateCourse(id, dto);
  }

  @Post('courses/:id/experiential-tag')
  @ApiOperation({
    summary: 'Add or remove Experiential Learning tag on Theory or Practical (Regular / Elective) Course',
  })
  @RequirePermission('course_management.curriculum_course.update')
  async setCourseExperientialTag(@Param('id') id: string, @Body() dto: SetExperientialTagDto) {
    return this.service.setCourseExperientialTag(id, dto);
  }

  @Delete('courses/:id')
  @ApiOperation({ summary: 'Delete unused Course or deactivate Course with existing offerings' })
  @RequirePermission('course_management.curriculum_course.delete')
  async deleteCourse(@Param('id') id: string) {
    return this.service.deleteOrDeactivateCourse(id);
  }

  // =========================================================================
  // 3. COURSE OFFERINGS (Group / Semester subjects & Remove from Group)
  // =========================================================================

  @Get('offerings/export')
  @ApiOperation({ summary: 'Export Group / Semester Course Offerings matching filters as CSV' })
  @RequirePermission('course_management.curriculum_course.export')
  async exportOfferings(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportOfferings(query, user);
  }

  @Get('offerings')
  @ApiOperation({ summary: 'List Group / Semester Course Offerings with faculty, batches & student counts' })
  @RequirePermission('course_management.curriculum_course.view')
  async listOfferings(@Query() query: Record<string, any>) {
    return this.service.listOfferings(query);
  }

  @Get('offerings/:id')
  @ApiOperation({ summary: 'Get Course Offering by ID' })
  @RequirePermission('course_management.curriculum_course.view')
  async getOffering(@Param('id') id: string) {
    return this.service.getOffering(id);
  }

  @Post('offerings')
  @ApiOperation({ summary: 'Add Course to a Group / Semester (create course_offering)' })
  @RequirePermission('course_management.curriculum_course.create')
  async createOffering(@Body() dto: CreateCourseOfferingDto) {
    return this.service.createOffering(dto);
  }

  @Put('offerings/:id')
  @ApiOperation({ summary: 'Update Course Offering status, semester or group' })
  @RequirePermission('course_management.curriculum_course.update')
  async updateOffering(@Param('id') id: string, @Body() dto: UpdateCourseOfferingDto) {
    return this.service.updateOffering(id, dto);
  }

  @Post('offerings/:id/remove-from-group')
  @ApiOperation({ summary: 'Remove Theory or Practical Subject / Course from Group / Semester' })
  @RequirePermission('course_management.curriculum_course.delete')
  async removeOfferingFromGroupAction(@Param('id') id: string) {
    return this.service.removeOfferingFromGroup(id);
  }

  @Delete('offerings/:id')
  @ApiOperation({ summary: 'Delete Course Offering from Group / Semester' })
  @RequirePermission('course_management.curriculum_course.delete')
  async deleteOffering(@Param('id') id: string) {
    return this.service.removeOfferingFromGroup(id);
  }

  // =========================================================================
  // 4. GET SUBJECTS / COURSES FROM PREVIOUS ACADEMIC YEAR
  // =========================================================================

  @Get('copy-from-previous-year/preview')
  @ApiOperation({ summary: 'Preview courses, faculty & syllabus to copy from previous academic year (excludes students)' })
  @RequirePermission('course_management.curriculum_course.view')
  async previewCopyFromPreviousYear(@Query() query: Record<string, any>) {
    return this.service.previewCopyFromPreviousYear(query);
  }

  @Post('copy-from-previous-year')
  @ApiOperation({ summary: 'Copy subjects/courses, faculty & syllabus from previous academic year without copying students' })
  @RequirePermission('course_management.curriculum_course.create')
  async copyCoursesFromPreviousYear(@Body() dto: CopyPreviousYearCoursesDto, @CurrentUser() user: any) {
    return this.service.copyCoursesFromPreviousYear(dto, user);
  }

  // =========================================================================
  // 5. CURRICULUM COURSES (curriculum_course)
  // =========================================================================

  @Get('curriculum-courses/export')
  @ApiOperation({ summary: 'Export Curriculum Courses as CSV' })
  @RequirePermission('course_management.curriculum_course.export')
  async exportCurriculumCourses(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportCurriculumCourses(query, user);
  }

  @Get('curriculum-courses')
  @ApiOperation({ summary: 'List Programme Curriculum Courses (curriculum_course)' })
  @RequirePermission('course_management.curriculum_course.view')
  async listCurriculumCourses(@Query() query: Record<string, any>) {
    return this.service.listCurriculumCourses(query);
  }

  @Get('curriculum-courses/:programId/:courseId')
  @ApiOperation({ summary: 'Get Curriculum Course mapping' })
  @RequirePermission('course_management.curriculum_course.view')
  async getCurriculumCourse(@Param('programId') programId: string, @Param('courseId') courseId: string) {
    return this.service.getCurriculumCourse(programId, courseId);
  }

  @Post('curriculum-courses')
  @ApiOperation({ summary: 'Map Course to Programme Semester in curriculum_course' })
  @RequirePermission('course_management.curriculum_course.create')
  async createCurriculumCourse(@Body() dto: CreateCurriculumCourseDto) {
    return this.service.createCurriculumCourse(dto);
  }

  @Put('curriculum-courses/:programId/:courseId')
  @ApiOperation({ summary: 'Update Curriculum Course term_no or is_elective flag' })
  @RequirePermission('course_management.curriculum_course.update')
  async updateCurriculumCourse(
    @Param('programId') programId: string,
    @Param('courseId') courseId: string,
    @Body() dto: UpdateCurriculumCourseDto
  ) {
    return this.service.updateCurriculumCourse(programId, courseId, dto);
  }

  @Delete('curriculum-courses/:programId/:courseId')
  @ApiOperation({ summary: 'Remove Course from Programme Curriculum' })
  @RequirePermission('course_management.curriculum_course.delete')
  async deleteCurriculumCourse(@Param('programId') programId: string, @Param('courseId') courseId: string) {
    return this.service.deleteCurriculumCourse(programId, courseId);
  }

  // =========================================================================
  // 6. COURSE GROUPS & COURSE GROUP ITEMS (course_group, course_group_item)
  // =========================================================================

  @Get('course-groups/export')
  @ApiOperation({ summary: 'Export Elective Course Groups as CSV' })
  @RequirePermission('course_management.course_group.export')
  async exportCourseGroups(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportCourseGroups(query, user);
  }

  @Get('course-groups')
  @ApiOperation({ summary: 'List Elective Course Groups / CBCS Baskets (course_group)' })
  @RequirePermission('course_management.course_group.view')
  async listCourseGroups(@Query() query: Record<string, any>) {
    return this.service.listCourseGroups(query);
  }

  @Get('course-groups/:id')
  @ApiOperation({ summary: 'Get Course Group by ID' })
  @RequirePermission('course_management.course_group.view')
  async getCourseGroup(@Param('id') id: string) {
    return this.service.getCourseGroup(id);
  }

  @Post('course-groups')
  @ApiOperation({ summary: 'Create Elective Course Group / Basket' })
  @RequirePermission('course_management.course_group.create')
  async createCourseGroup(@Body() dto: CreateCourseGroupDto) {
    return this.service.createCourseGroup(dto);
  }

  @Put('course-groups/:id')
  @ApiOperation({ summary: 'Update Elective Course Group / Basket' })
  @RequirePermission('course_management.course_group.update')
  async updateCourseGroup(@Param('id') id: string, @Body() dto: UpdateCourseGroupDto) {
    return this.service.updateCourseGroup(id, dto);
  }

  @Delete('course-groups/:id')
  @ApiOperation({ summary: 'Delete Elective Course Group / Basket' })
  @RequirePermission('course_management.course_group.delete')
  async deleteCourseGroup(@Param('id') id: string) {
    return this.service.deleteCourseGroup(id);
  }

  @Get('course-group-items/export')
  @ApiOperation({ summary: 'Export Course Group Items as CSV' })
  @RequirePermission('course_management.course_group_item.export')
  async exportCourseGroupItems(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportCourseGroupItems(query, user);
  }

  @Get('course-group-items')
  @ApiOperation({ summary: 'List Course Group Items (course_group_item)' })
  @RequirePermission('course_management.course_group_item.view')
  async listCourseGroupItems(@Query() query: Record<string, any>) {
    return this.service.listCourseGroupItems(query);
  }

  @Get('course-group-items/:courseGroupId/:courseId')
  @ApiOperation({ summary: 'Get Course Group Item' })
  @RequirePermission('course_management.course_group_item.view')
  async getCourseGroupItem(@Param('courseGroupId') courseGroupId: string, @Param('courseId') courseId: string) {
    return this.service.getCourseGroupItem(courseGroupId, courseId);
  }

  @Post('course-group-items')
  @ApiOperation({ summary: 'Add Course to Elective Course Group' })
  @RequirePermission('course_management.course_group_item.create')
  async createCourseGroupItem(@Body() dto: CreateCourseGroupItemDto) {
    return this.service.createCourseGroupItem(dto);
  }

  @Put('course-group-items/:courseGroupId/:courseId')
  @ApiOperation({ summary: 'Replace Course in Elective Course Group' })
  @RequirePermission('course_management.course_group_item.update')
  async updateCourseGroupItem(
    @Param('courseGroupId') courseGroupId: string,
    @Param('courseId') courseId: string,
    @Body() dto: UpdateCourseGroupItemDto
  ) {
    return this.service.updateCourseGroupItem(courseGroupId, courseId, dto);
  }

  @Delete('course-group-items/:courseGroupId/:courseId')
  @ApiOperation({ summary: 'Remove Course from Elective Course Group' })
  @RequirePermission('course_management.course_group_item.delete')
  async deleteCourseGroupItem(@Param('courseGroupId') courseGroupId: string, @Param('courseId') courseId: string) {
    return this.service.deleteCourseGroupItem(courseGroupId, courseId);
  }

  // =========================================================================
  // 7. OFFERING BATCHES & MEMBERS (Elective Practical Batches & Students)
  // =========================================================================

  @Get('offering-batches/export')
  @ApiOperation({ summary: 'Export Practical Offering Batches as CSV' })
  @RequirePermission('course_management.offering_batch.export')
  async exportOfferingBatches(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportOfferingBatches(query, user);
  }

  @Get('offering-batches')
  @ApiOperation({ summary: 'List Practical / Elective Course Offering Batches (offering_batch)' })
  @RequirePermission('course_management.offering_batch.view')
  async listOfferingBatches(@Query() query: Record<string, any>) {
    return this.service.listOfferingBatches(query);
  }

  @Get('offering-batches/:id')
  @ApiOperation({ summary: 'Get Practical Offering Batch by ID' })
  @RequirePermission('course_management.offering_batch.view')
  async getOfferingBatch(@Param('id') id: string) {
    return this.service.getOfferingBatch(id);
  }

  @Post('offering-batches')
  @ApiOperation({ summary: 'Add Batch for Elective Practical Course / Subject' })
  @RequirePermission('course_management.offering_batch.create')
  async createOfferingBatch(@Body() dto: CreateOfferingBatchDto) {
    return this.service.createOfferingBatch(dto);
  }

  @Put('offering-batches/:id')
  @ApiOperation({ summary: 'Update Practical Offering Batch name or assigned lab faculty' })
  @RequirePermission('course_management.offering_batch.update')
  async updateOfferingBatch(@Param('id') id: string, @Body() dto: UpdateOfferingBatchDto) {
    return this.service.updateOfferingBatch(id, dto);
  }

  @Delete('offering-batches/:id')
  @ApiOperation({ summary: 'Delete Practical Offering Batch' })
  @RequirePermission('course_management.offering_batch.delete')
  async deleteOfferingBatch(@Param('id') id: string) {
    return this.service.deleteOfferingBatch(id);
  }

  @Get('offering-batch-members/export')
  @ApiOperation({ summary: 'Export Practical Batch Students as CSV' })
  @RequirePermission('course_management.offering_batch_member.export')
  async exportOfferingBatchMembers(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportOfferingBatchMembers(query, user);
  }

  @Get('offering-batch-members')
  @ApiOperation({ summary: 'List Students in Elective Practical Course Batches (offering_batch_member)' })
  @RequirePermission('course_management.offering_batch_member.view')
  async listOfferingBatchMembers(@Query() query: Record<string, any>) {
    return this.service.listOfferingBatchMembers(query);
  }

  @Get('offering-batch-members/:batchId/:studentId')
  @ApiOperation({ summary: 'Get Practical Batch Member' })
  @RequirePermission('course_management.offering_batch_member.view')
  async getOfferingBatchMember(@Param('batchId') batchId: string, @Param('studentId') studentId: string) {
    return this.service.getOfferingBatchMember(batchId, studentId);
  }

  @Post('offering-batch-members')
  @ApiOperation({ summary: 'Add Students to Elective Practical Course / Subject Batch' })
  @RequirePermission('course_management.offering_batch_member.create')
  async addOfferingBatchMembers(@Body() dto: CreateOfferingBatchMemberDto) {
    return this.service.addOfferingBatchMembers(dto);
  }

  @Put('offering-batch-members/:batchId/:studentId')
  @ApiOperation({ summary: 'Move Student to another Practical Course Batch' })
  @RequirePermission('course_management.offering_batch_member.update')
  async updateOfferingBatchMember(
    @Param('batchId') batchId: string,
    @Param('studentId') studentId: string,
    @Body() dto: UpdateOfferingBatchMemberDto
  ) {
    return this.service.updateOfferingBatchMember(batchId, studentId, dto);
  }

  @Delete('offering-batch-members/:batchId/:studentId')
  @ApiOperation({ summary: 'Remove Student from Elective Practical Course Batch' })
  @RequirePermission('course_management.offering_batch_member.delete')
  async removeOfferingBatchMember(@Param('batchId') batchId: string, @Param('studentId') studentId: string) {
    return this.service.removeOfferingBatchMember(batchId, studentId);
  }

  // =========================================================================
  // 8. COURSE REGISTRATIONS (View & Add Students to Theory Elective Course)
  // =========================================================================

  @Get('course-registrations/export')
  @ApiOperation({ summary: 'Export Theory Elective Course Student Registrations as CSV' })
  @RequirePermission('course_management.course_registration.export')
  async exportCourseRegistrations(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportCourseRegistrations(query, user);
  }

  @Get('course-registrations')
  @ApiOperation({ summary: 'View Students of Theory Elective Course / Subject (course_registration)' })
  @RequirePermission('course_management.course_registration.view')
  async listCourseRegistrations(@Query() query: Record<string, any>) {
    return this.service.listCourseRegistrations(query);
  }

  @Get('course-registrations/:id')
  @ApiOperation({ summary: 'Get Course Registration by ID' })
  @RequirePermission('course_management.course_registration.view')
  async getCourseRegistration(@Param('id') id: string) {
    return this.service.getCourseRegistration(id);
  }

  @Post('course-registrations')
  @ApiOperation({ summary: 'Add Students to Theory Elective Course / Subject' })
  @RequirePermission('course_management.course_registration.create')
  async createCourseRegistrations(@Body() dto: CreateCourseRegistrationDto) {
    return this.service.createCourseRegistrations(dto);
  }

  @Put('course-registrations/:id')
  @ApiOperation({ summary: 'Update Student Course Registration attempt_type' })
  @RequirePermission('course_management.course_registration.update')
  async updateCourseRegistration(@Param('id') id: string, @Body() dto: UpdateCourseRegistrationDto) {
    return this.service.updateCourseRegistration(id, dto);
  }

  @Delete('course-registrations/:id')
  @ApiOperation({ summary: 'Remove Student from Theory Elective Course / Subject' })
  @RequirePermission('course_management.course_registration.delete')
  async deleteCourseRegistration(@Param('id') id: string) {
    return this.service.deleteCourseRegistration(id);
  }

  // =========================================================================
  // 9. OFFERING FACULTY & BULK IMPORT (Academic Planning V2 & V3)
  // =========================================================================

  @Get('offering-faculty/import/template')
  @ApiOperation({ summary: 'Download CSV template for Bulk Faculty Import for Subject Assignment (V2 & V3)' })
  @RequirePermission('course_management.offering_faculty.view')
  async downloadFacultyImportTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.service.getFacultyAssignmentImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bulk_faculty_subject_assignment_v2_v3_template.csv"');
    return csv;
  }

  @Post('offering-faculty/import')
  @ApiOperation({ summary: 'Bulk Faculty Import for Subject Assignment (Academic Planning V2 & V3) with error CSV' })
  @RequirePermission('course_management.offering_faculty.create')
  async importFacultyAssignments(@Body() dto: ImportFacultyAssignmentCsvDto, @CurrentUser() user: any) {
    return this.service.importFacultyAssignments(dto, user);
  }

  @Get('offering-faculty/import-jobs/:id/errors')
  @ApiOperation({ summary: 'Download CSV error report for a Bulk Faculty Import job' })
  @RequirePermission('course_management.offering_faculty.view')
  async downloadFacultyImportErrors(@Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.service.getImportJobErrorCsv(id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="faculty_import_errors_${id}.csv"`);
    return csv;
  }

  @Get('offering-faculty/export')
  @ApiOperation({ summary: 'Export Faculty Subject Assignments matching filters as CSV' })
  @RequirePermission('course_management.offering_faculty.export')
  async exportOfferingFaculty(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportOfferingFaculty(query, user);
  }

  @Get('offering-faculty')
  @ApiOperation({ summary: 'List Faculty Assignments for Theory & Practical Courses (offering_faculty)' })
  @RequirePermission('course_management.offering_faculty.view')
  async listOfferingFaculty(@Query() query: Record<string, any>) {
    return this.service.listOfferingFaculty(query);
  }

  @Get('offering-faculty/:offeringId/:employeeId/:fromDate')
  @ApiOperation({ summary: 'Get specific Faculty Assignment' })
  @RequirePermission('course_management.offering_faculty.view')
  async getOfferingFacultyItem(
    @Param('offeringId') offeringId: string,
    @Param('employeeId') employeeId: string,
    @Param('fromDate') fromDate: string
  ) {
    return this.service.getOfferingFacultyItem(offeringId, employeeId, fromDate);
  }

  @Post('offering-faculty')
  @ApiOperation({ summary: 'Assign Faculty to Theory or Practical (Regular / Elective) Subject / Course' })
  @RequirePermission('course_management.offering_faculty.create')
  async assignOfferingFaculty(@Body() dto: CreateOfferingFacultyDto) {
    return this.service.assignOfferingFaculty(dto);
  }

  @Put('offering-faculty/:offeringId/:employeeId/:fromDate')
  @ApiOperation({ summary: 'Update Faculty Subject Assignment role or to_date' })
  @RequirePermission('course_management.offering_faculty.update')
  async updateOfferingFaculty(
    @Param('offeringId') offeringId: string,
    @Param('employeeId') employeeId: string,
    @Param('fromDate') fromDate: string,
    @Body() dto: UpdateOfferingFacultyDto
  ) {
    return this.service.updateOfferingFaculty(offeringId, employeeId, fromDate, dto);
  }

  @Delete('offering-faculty/:offeringId/:employeeId/:fromDate')
  @ApiOperation({ summary: 'Remove Faculty Assignment from Subject / Course' })
  @RequirePermission('course_management.offering_faculty.delete')
  async removeOfferingFaculty(
    @Param('offeringId') offeringId: string,
    @Param('employeeId') employeeId: string,
    @Param('fromDate') fromDate: string
  ) {
    return this.service.removeOfferingFaculty(offeringId, employeeId, fromDate);
  }

  // =========================================================================
  // 10. SKILLS & COURSE SKILLS (skill, course_skill)
  // =========================================================================

  @Get('skills/export')
  @ApiOperation({ summary: 'Export Skills catalog as CSV' })
  @RequirePermission('course_management.skill.export')
  async exportSkills(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportSkills(query, user);
  }

  @Get('skills')
  @ApiOperation({ summary: 'List Skills catalog (skill)' })
  @RequirePermission('course_management.skill.view')
  async listSkills(@Query() query: Record<string, any>) {
    return this.service.listSkills(query);
  }

  @Get('skills/:id')
  @ApiOperation({ summary: 'Get Skill by ID' })
  @RequirePermission('course_management.skill.view')
  async getSkill(@Param('id') id: string) {
    return this.service.getSkill(id);
  }

  @Post('skills')
  @ApiOperation({ summary: 'Create Skill in catalog' })
  @RequirePermission('course_management.skill.create')
  async createSkill(@Body() dto: CreateSkillDto) {
    return this.service.createSkill(dto);
  }

  @Put('skills/:id')
  @ApiOperation({ summary: 'Update Skill name or category' })
  @RequirePermission('course_management.skill.update')
  async updateSkill(@Param('id') id: string, @Body() dto: UpdateSkillDto) {
    return this.service.updateSkill(id, dto);
  }

  @Delete('skills/:id')
  @ApiOperation({ summary: 'Delete Skill' })
  @RequirePermission('course_management.skill.delete')
  async deleteSkill(@Param('id') id: string) {
    return this.service.deleteSkill(id);
  }

  @Get('course-skills/export')
  @ApiOperation({ summary: 'Export Course Skill mappings as CSV' })
  @RequirePermission('course_management.course_skill.export')
  async exportCourseSkills(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportCourseSkills(query, user);
  }

  @Get('course-skills')
  @ApiOperation({ summary: 'List Course Skill mappings (course_skill)' })
  @RequirePermission('course_management.course_skill.view')
  async listCourseSkills(@Query() query: Record<string, any>) {
    return this.service.listCourseSkills(query);
  }

  @Get('course-skills/:courseId/:skillId')
  @ApiOperation({ summary: 'Get Course Skill mapping' })
  @RequirePermission('course_management.course_skill.view')
  async getCourseSkill(@Param('courseId') courseId: string, @Param('skillId') skillId: string) {
    return this.service.getCourseSkill(courseId, skillId);
  }

  @Post('course-skills')
  @ApiOperation({ summary: 'Map Skill to Course' })
  @RequirePermission('course_management.course_skill.create')
  async createCourseSkill(@Body() dto: CreateCourseSkillDto) {
    return this.service.createCourseSkill(dto);
  }

  @Put('course-skills/:courseId/:skillId')
  @ApiOperation({ summary: 'Update Course Skill mapping' })
  @RequirePermission('course_management.course_skill.update')
  async updateCourseSkill(
    @Param('courseId') courseId: string,
    @Param('skillId') skillId: string,
    @Body() dto: UpdateCourseSkillDto
  ) {
    return this.service.updateCourseSkill(courseId, skillId, dto);
  }

  @Delete('course-skills/:courseId/:skillId')
  @ApiOperation({ summary: 'Remove Skill from Course' })
  @RequirePermission('course_management.course_skill.delete')
  async deleteCourseSkill(@Param('courseId') courseId: string, @Param('skillId') skillId: string) {
    return this.service.deleteCourseSkill(courseId, skillId);
  }

  // =========================================================================
  // 11. REPORTS, EDITABLE DOCUMENT_TEMPLATE & PDF PRINT
  // =========================================================================

  @Get('reports/experiential-learning/export')
  @ApiOperation({
    summary: 'Export Average Percentage of Courses that include Experiential Learning Report as CSV',
  })
  @RequirePermission('course_management.curriculum_course.export')
  async exportExperientialLearningReport(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportExperientialLearningReport(query, user);
  }

  @Get('reports/experiential-learning')
  @ApiOperation({
    summary:
      'Average Percentage of Courses that include Experiential Learning through Project work / Field work / Internship Report',
  })
  @RequirePermission('course_management.curriculum_course.view')
  async getExperientialLearningReport(@Query() query: Record<string, any>) {
    return this.service.getExperientialLearningReport(query);
  }

  @Get('reports/cbcs-implementation/export')
  @ApiOperation({
    summary: 'Export Percentage of Programmes Implementing CBCS / Elective Course System Report as CSV',
  })
  @RequirePermission('course_management.curriculum_course.export')
  async exportCbcsImplementationReport(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportCbcsImplementationReport(query, user);
  }

  @Get('reports/cbcs-implementation')
  @ApiOperation({
    summary: 'Percentage of Programmes in which Choice Based Credit System (CBCS) / Elective Course System Implemented Report',
  })
  @RequirePermission('course_management.curriculum_course.view')
  async getCbcsImplementationReport(@Query() query: Record<string, any>) {
    return this.service.getCbcsImplementationReport(query);
  }

  @Get('templates')
  @ApiOperation({ summary: 'List editable document_template designs for Course Management reports' })
  @RequirePermission('course_management.curriculum_course.view')
  async listTemplates() {
    return this.service.listTemplates();
  }

  @Post('templates')
  @ApiOperation({ summary: 'Create or edit Course Management printable report document_template' })
  @RequirePermission('course_management.settings.configure')
  async upsertTemplate(@Body() dto: UpsertCourseManagementTemplateDto, @CurrentUser() user: any) {
    return this.service.upsertTemplate(dto, user);
  }

  @Post('reports/print')
  @ApiOperation({ summary: 'Render Experiential Learning, CBCS or Course Overview Report to PDF using editable document_template' })
  @RequirePermission('course_management.curriculum_course.export')
  async printReport(@Body() dto: PrintCourseManagementReportDto, @CurrentUser() user: any) {
    return this.service.printReport(dto, user);
  }
}
