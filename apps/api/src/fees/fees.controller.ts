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
  Headers,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { Public } from '../common/decorators/public-route.decorator.js';
import { FeesCoreService } from './fees-core.service.js';
import { FeesStructuresCollectService } from './fees-structures-collect.service.js';
import { FeesInstalmentsOperationsService } from './fees-instalments-operations.service.js';
import { FeesReportsStudentService } from './fees-reports-student.service.js';
import {
  CreateFeeHeadGroupDto,
  UpdateFeeHeadGroupDto,
  CreateFeeHeadDto,
  UpdateFeeHeadDto,
  UpsertFeesLookupValueDto,
  CreateBankAccountDto,
  UpdateBankAccountDto,
  CreateFeesNumberSeriesDto,
  UpdateFeesNumberSeriesDto,
  CreateFeeStructureDto,
  UpdateFeeStructureDto,
  ConfigureFeeStructureItemsDto,
  AssignFeeStructureDto,
  YearlyFeeIncreaseDto,
  ImportFeeCsvDto,
  CreateConcessionDto,
  CreateScholarshipAwardDto,
  UpdateScholarshipAwardDto,
  CollectFeePaymentDto,
  RefundFeePaymentDto,
  CancelFeeReceiptDto,
  UpdateFeeReceiptDto,
  ModifyStudentInvoiceDto,
  ModifyStudentGroupDto,
  CreateChallanDto,
  UpdateChallanDto,
  VerifyFeeChallanDto,
  CreateInstallmentTemplateDto,
  UpdateInstallmentTemplateDto,
  BulkToggleTemplatesDto,
  AssignStudentInstallmentsDto,
  UpdateStudentInstallmentDto,
  BulkUpdateInstallmentDateDto,
  CreateFineRuleDto,
  UpdateFineRuleDto,
  AssignDateRangeStudentFineDto,
  SendInstallmentRemindersDto,
  CreateGeneralReceiptDto,
  UpdateGeneralReceiptDto,
  CreateRazorpayOrderDto,
  VerifyRazorpayReturnDto,
  CreatePaymentRequestDto,
  DecidePaymentRequestDto,
  CreateOpeningBalanceDto,
  CreateOptionalFeeOfferDto,
  CreateFeeCategoryChangeDto,
  MigrateFeeCategoryChangeDto,
  UpdateFeesGeneralConfigDto,
  UpdateGatewayConfigsDto,
  UpdateFeeEmailRecipientsDto,
  UpsertFeesScreenGrantDto,
  UpsertFeesDocumentTemplateDto,
  PrintFeesDocumentDto,
} from './dto/fees.dto.js';

@ApiTags('Fees')
@ApiBearerAuth()
@RequireModule('fees')
@Controller('fees')
export class FeesController {
  constructor(
    private readonly coreService: FeesCoreService,
    private readonly structuresCollectService: FeesStructuresCollectService,
    private readonly opsService: FeesInstalmentsOperationsService,
    private readonly reportsStudentService: FeesReportsStudentService
  ) {}

  // =========================================================================
  // 1. ADMIN DASHBOARD & SETTINGS (V1 + V2)
  // =========================================================================

  @Get('dashboard')
  @ApiOperation({ summary: 'Fees & Online Payment Dashboard KPIs, Facility & Mode Breakdown' })
  @RequirePermission('fees.fee_invoice.view')
  async getDashboard(@Query('academic_year_id') academicYearId?: string) {
    return this.coreService.getDashboard(academicYearId);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Complete Fees Settings V2 bundle (heads, groups, series, banks, gateways, templates, config)' })
  @RequirePermission('fees.fee_head.view')
  async getSettingsBundle() {
    return this.coreService.getSettingsBundle();
  }

  @Put('settings/general-config')
  @ApiOperation({ summary: 'Update General Configuration (student portal options, receipt edit locks, allowed facilities)' })
  @RequirePermission('fees.settings.configure')
  async updateGeneralConfig(@Body() dto: UpdateFeesGeneralConfigDto, @CurrentUser() user: any) {
    return this.coreService.updateGeneralConfig(dto, user);
  }

  @Put('settings/gateways')
  @ApiOperation({ summary: 'Update Payment Gateway configurations (Razorpay, PayU, Eazypay ICICI, Orange)' })
  @RequirePermission('fees.settings.configure')
  async updateGatewayConfigs(@Body() dto: UpdateGatewayConfigsDto, @CurrentUser() user: any) {
    return this.coreService.updateGatewayConfigs(dto, user);
  }

  @Put('settings/email-recipients')
  @ApiOperation({ summary: 'Update Fee Receipt Email Recipients & Subject/Content parameters' })
  @RequirePermission('fees.settings.configure')
  async updateEmailRecipients(@Body() dto: UpdateFeeEmailRecipientsDto, @CurrentUser() user: any) {
    return this.coreService.updateEmailRecipients(dto, user);
  }

  @Post('settings/lookups')
  @ApiOperation({ summary: 'Create or update Bank Name, Payment Mode, or Receipt Purpose lookup value' })
  @RequirePermission('fees.settings.configure')
  async upsertLookupValue(@Body() dto: UpsertFeesLookupValueDto) {
    return this.coreService.upsertLookupValue(dto);
  }

  @Post('settings/series')
  @ApiOperation({ summary: 'Create Receipt or Challan Number Series with optional facility binding' })
  @RequirePermission('fees.settings.configure')
  async createNumberSeries(@Body() dto: CreateFeesNumberSeriesDto, @CurrentUser() user: any) {
    return this.coreService.createNumberSeries(dto, user);
  }

  @Put('settings/series/:id')
  @ApiOperation({ summary: 'Update Receipt or Challan Number Series' })
  @RequirePermission('fees.settings.configure')
  async updateNumberSeries(@Param('id') id: string, @Body() dto: UpdateFeesNumberSeriesDto, @CurrentUser() user: any) {
    return this.coreService.updateNumberSeries(id, dto, user);
  }

  @Post('settings/screen-grants')
  @ApiOperation({ summary: 'Grant per-screen Fees module access (access_grant)' })
  @RequirePermission('fees.settings.configure')
  async upsertScreenGrant(@Body() dto: UpsertFeesScreenGrantDto, @CurrentUser() user: any) {
    return this.coreService.upsertScreenGrant(dto, user);
  }

  @Delete('settings/screen-grants/:id')
  @ApiOperation({ summary: 'Delete per-screen Fees access grant' })
  @RequirePermission('fees.settings.configure')
  async deleteScreenGrant(@Param('id') id: string) {
    return this.coreService.deleteScreenGrant(id);
  }

  @Post('settings/document-templates')
  @ApiOperation({ summary: 'Create or update editable Fee Receipt, Challan, General Receipt or Fee Statement template' })
  @RequirePermission('fees.settings.configure')
  async upsertDocumentTemplate(@Body() dto: UpsertFeesDocumentTemplateDto, @CurrentUser() user: any) {
    return this.coreService.upsertDocumentTemplate(dto, user);
  }

  // Head Groups & Parent Heads (fee_head_group)
  @Get('head-groups')
  @ApiOperation({ summary: 'List Parent Heads and Head Groups with linked heads count' })
  @RequirePermission('fees.fee_head_group.view')
  async listHeadGroups(@Query() query: Record<string, any>) {
    return this.coreService.listHeadGroups(query);
  }

  @Post('head-groups')
  @ApiOperation({ summary: 'Create Parent Head or Head Group' })
  @RequirePermission('fees.fee_head_group.create')
  async createHeadGroup(@Body() dto: CreateFeeHeadGroupDto) {
    return this.coreService.createHeadGroup(dto);
  }

  @Put('head-groups/:id')
  @ApiOperation({ summary: 'Update or activate/deactivate Parent Head or Head Group' })
  @RequirePermission('fees.fee_head_group.update')
  async updateHeadGroup(@Param('id') id: string, @Body() dto: UpdateFeeHeadGroupDto) {
    return this.coreService.updateHeadGroup(id, dto);
  }

  @Delete('head-groups/:id')
  @ApiOperation({ summary: 'Delete Parent Head or Head Group' })
  @RequirePermission('fees.fee_head_group.delete')
  async deleteHeadGroup(@Param('id') id: string) {
    return this.coreService.deleteHeadGroup(id);
  }

  // Fee Heads / Fine Heads / Concession Heads / Scholarship Heads (fee_head)
  @Get('heads')
  @ApiOperation({ summary: 'List Fee, Fine, Concession, and Scholarship Heads' })
  @RequirePermission('fees.fee_head.view')
  async listFeeHeads(@Query() query: Record<string, any>) {
    return this.coreService.listFeeHeads(query);
  }

  @Get('heads/:id')
  @ApiOperation({ summary: 'Get Fee Head by ID' })
  @RequirePermission('fees.fee_head.view')
  async getFeeHead(@Param('id') id: string) {
    return this.coreService.getFeeHead(id);
  }

  @Post('heads')
  @ApiOperation({ summary: 'Create Fee, Fine, Concession, or Scholarship Head with priority sort order & custom tag' })
  @RequirePermission('fees.fee_head.create')
  async createFeeHead(@Body() dto: CreateFeeHeadDto) {
    return this.coreService.createFeeHead(dto);
  }

  @Put('heads/:id')
  @ApiOperation({ summary: 'Update Fee Head or toggle Active/Inactive' })
  @RequirePermission('fees.fee_head.update')
  async updateFeeHead(@Param('id') id: string, @Body() dto: UpdateFeeHeadDto) {
    return this.coreService.updateFeeHead(id, dto);
  }

  @Delete('heads/:id')
  @ApiOperation({ summary: 'Delete or deactivate Fee Head' })
  @RequirePermission('fees.fee_head.delete')
  async deleteFeeHead(@Param('id') id: string) {
    return this.coreService.deleteFeeHead(id);
  }

  // Bank Accounts (bank_account)
  @Get('bank-accounts')
  @ApiOperation({ summary: 'List College Bank Accounts' })
  @RequirePermission('fees.bank_account.view')
  async listBankAccounts(@Query() query: Record<string, any>) {
    return this.coreService.listBankAccounts(query);
  }

  @Post('bank-accounts')
  @ApiOperation({ summary: 'Add College Bank Account' })
  @RequirePermission('fees.bank_account.create')
  async createBankAccount(@Body() dto: CreateBankAccountDto) {
    return this.coreService.createBankAccount(dto);
  }

  @Put('bank-accounts/:id')
  @ApiOperation({ summary: 'Update College Bank Account or toggle Active/Inactive' })
  @RequirePermission('fees.bank_account.update')
  async updateBankAccount(@Param('id') id: string, @Body() dto: UpdateBankAccountDto) {
    return this.coreService.updateBankAccount(id, dto);
  }

  @Delete('bank-accounts/:id')
  @ApiOperation({ summary: 'Deactivate College Bank Account' })
  @RequirePermission('fees.bank_account.delete')
  async deleteBankAccount(@Param('id') id: string) {
    return this.coreService.deleteBankAccount(id);
  }

  // =========================================================================
  // 2. FEE STRUCTURES V1 & V2 (fee_structure, fee_structure_item)
  // =========================================================================

  @Get('structures/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Fee Structures' })
  @RequirePermission('fees.fee_structure.view')
  async downloadFeeStructureTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.structuresCollectService.getFeeStructureImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="fees_structure_import_template.csv"');
    return csv;
  }

  @Post('structures/import')
  @ApiOperation({ summary: 'Bulk import Fee Structures from CSV' })
  @RequirePermission('fees.fee_structure.create')
  async importFeeStructures(@Body() dto: ImportFeeCsvDto, @CurrentUser() user: any) {
    return this.structuresCollectService.importFeeStructures(dto, user);
  }

  @Get('structures/export')
  @ApiOperation({ summary: 'Export Fee Structures matching filters as CSV' })
  @RequirePermission('fees.fee_structure.export')
  async exportFeeStructures(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.structuresCollectService.exportFeeStructures(query, user);
  }

  @Get('structures')
  @ApiOperation({ summary: 'List Fee Structures with Subtotal & Grand Total' })
  @RequirePermission('fees.fee_structure.view')
  async listFeeStructures(@Query() query: Record<string, any>) {
    return this.structuresCollectService.listFeeStructures(query);
  }

  @Get('structures/:id')
  @ApiOperation({ summary: 'Get Fee Structure details and head items' })
  @RequirePermission('fees.fee_structure.view')
  async getFeeStructure(@Param('id') id: string) {
    return this.structuresCollectService.getFeeStructure(id);
  }

  @Post('structures')
  @ApiOperation({ summary: 'Create Fee Structure (supports currency, multiple departments & groups)' })
  @RequirePermission('fees.fee_structure.create')
  async createFeeStructure(@Body() dto: CreateFeeStructureDto) {
    return this.structuresCollectService.createFeeStructure(dto);
  }

  @Put('structures/:id')
  @ApiOperation({ summary: 'Update Fee Structure (title, payment category, admission year, default receipt series)' })
  @RequirePermission('fees.fee_structure.update')
  async updateFeeStructure(@Param('id') id: string, @Body() dto: UpdateFeeStructureDto) {
    return this.structuresCollectService.updateFeeStructure(id, dto);
  }

  @Put('structures/:id/items')
  @ApiOperation({ summary: 'Configure Fee Structure head items and due dates' })
  @RequirePermission('fees.fee_structure_item.update')
  async configureFeeStructureItems(@Param('id') id: string, @Body() dto: ConfigureFeeStructureItemsDto) {
    return this.structuresCollectService.configureFeeStructureItems(id, dto);
  }

  @Post('structures/:id/yearly-increase')
  @ApiOperation({ summary: 'Clone Fee Structure into target Academic Year with percentage fee increase' })
  @RequirePermission('fees.fee_structure.create')
  async yearlyFeeIncrease(@Param('id') id: string, @Body() dto: YearlyFeeIncreaseDto) {
    return this.structuresCollectService.yearlyFeeIncrease(id, dto);
  }

  @Post('structures/:id/assign')
  @ApiOperation({ summary: 'Assign Fee Structure to selected student(s)' })
  @RequirePermission('fees.fee_invoice.create')
  async assignFeeStructure(@Param('id') id: string, @Body() dto: AssignFeeStructureDto) {
    return this.structuresCollectService.assignFeeStructure(id, dto);
  }

  @Post('structures/:id/assign-matching')
  @ApiOperation({ summary: 'Assign Fee Structure to all matching active students' })
  @RequirePermission('fees.fee_invoice.create')
  async assignFeeStructureToMatchingStudents(@Param('id') id: string) {
    return this.structuresCollectService.assignFeeStructureToMatchingStudents(id);
  }

  @Post('structures/:id/remove-assigned')
  @ApiOperation({ summary: 'Remove unpaid assigned Fee Structure from students' })
  @RequirePermission('fees.fee_invoice.delete')
  async removeAssignedFeeStructure(@Param('id') id: string, @Body('student_id') studentId?: string) {
    return this.structuresCollectService.removeAssignedFeeStructure(id, studentId);
  }

  @Delete('structures/:id')
  @ApiOperation({ summary: 'Delete Fee Structure' })
  @RequirePermission('fees.fee_structure.delete')
  async deleteFeeStructure(@Param('id') id: string) {
    return this.structuresCollectService.deleteFeeStructure(id);
  }

  // =========================================================================
  // 3. QUICK COLLECT, CONCESSIONS, SCHOLARSHIPS, RECEIPTS & CHALLANS
  // =========================================================================

  @Get('quick-collect/students')
  @ApiOperation({ summary: 'Quick Collect multi-criteria student search (ERP ID, Name, Email, Phone, GRN, Admission No, PRN)' })
  @RequirePermission('fees.fee_invoice.view')
  async searchQuickCollectStudents(@Query() query: Record<string, any>) {
    return this.structuresCollectService.searchStudentsForQuickCollect(query);
  }

  @Get('quick-collect/students/:studentId')
  @ApiOperation({ summary: 'Load full Student Fee Dashboard (year-wise summary, invoices, head lines, instalments, excess wallet, receipts, challans)' })
  @RequirePermission('fees.fee_invoice.view')
  async getStudentFeeProfile(@Param('studentId') studentId: string, @Query('collection_date') collectionDate?: string) {
    return this.structuresCollectService.getStudentFeeProfile(studentId, collectionDate);
  }

  @Put('quick-collect/students/:studentId/group')
  @ApiOperation({ summary: 'Modify student department/semester group after semester migration' })
  @RequirePermission('fees.fee_invoice.update')
  async modifyStudentGroup(@Param('studentId') studentId: string, @Body() dto: ModifyStudentGroupDto) {
    return this.structuresCollectService.modifyStudentGroup(studentId, dto);
  }

  @Put('quick-collect/invoices/:invoiceId/lines')
  @ApiOperation({ summary: 'Modify assigned fee structure head amounts on student invoice' })
  @RequirePermission('fees.fee_invoice.update')
  async modifyStudentInvoiceLines(@Param('invoiceId') invoiceId: string, @Body() dto: ModifyStudentInvoiceDto) {
    return this.structuresCollectService.modifyStudentInvoiceLines(invoiceId, dto);
  }

  @Post('collect')
  @ApiOperation({ summary: 'Collect Fee Payment (priority head allocation, excess wallet routing, facility receipt series, fine computation, cash denominations)' })
  @RequirePermission('fees.payment.create')
  async collectPayment(@Body() dto: CollectFeePaymentDto, @CurrentUser() user: any) {
    return this.structuresCollectService.collectPayment(dto, user);
  }

  @Post('refund')
  @ApiOperation({ summary: 'Refund excess or fee payment amount to student' })
  @RequirePermission('fees.payment.create')
  async refundPayment(@Body() dto: RefundFeePaymentDto, @CurrentUser() user: any) {
    return this.structuresCollectService.refundPayment(dto, user);
  }

  // Concessions & Scholarships
  @Get('concessions')
  @ApiOperation({ summary: 'List student concessions' })
  @RequirePermission('fees.concession.view')
  async listConcessions(@Query() query: Record<string, any>) {
    return this.structuresCollectService.listConcessions(query);
  }

  @Post('concessions')
  @ApiOperation({ summary: 'Grant student concession and reduce open invoice balance' })
  @RequirePermission('fees.concession.create')
  async createConcession(@Body() dto: CreateConcessionDto) {
    return this.structuresCollectService.createConcession(dto);
  }

  @Delete('concessions/:id')
  @ApiOperation({ summary: 'Delete concession record' })
  @RequirePermission('fees.concession.delete')
  async deleteConcession(@Param('id') id: string) {
    return this.structuresCollectService.deleteConcession(id);
  }

  @Get('scholarships')
  @ApiOperation({ summary: 'List Government and Institution Scholarship Awards' })
  @RequirePermission('fees.scholarship_award.view')
  async listScholarships(@Query() query: Record<string, any>) {
    return this.structuresCollectService.listScholarships(query);
  }

  @Post('scholarships')
  @ApiOperation({ summary: 'Create Scholarship Award' })
  @RequirePermission('fees.scholarship_award.create')
  async createScholarshipAward(@Body() dto: CreateScholarshipAwardDto) {
    return this.structuresCollectService.createScholarshipAward(dto);
  }

  @Put('scholarships/:id')
  @ApiOperation({ summary: 'Update Scholarship Award sanctioned/received amounts or status' })
  @RequirePermission('fees.scholarship_award.update')
  async updateScholarshipAward(@Param('id') id: string, @Body() dto: UpdateScholarshipAwardDto) {
    return this.structuresCollectService.updateScholarshipAward(id, dto);
  }

  // Fee Receipts (payment)
  @Get('receipts/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Fee Receipts' })
  @RequirePermission('fees.payment.view')
  async downloadReceiptImportTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.structuresCollectService.getReceiptImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="fees_receipt_import_template.csv"');
    return csv;
  }

  @Post('receipts/import')
  @ApiOperation({ summary: 'Bulk import Fee Receipts from CSV' })
  @RequirePermission('fees.payment.create')
  async importReceipts(@Body() dto: ImportFeeCsvDto, @CurrentUser() user: any) {
    return this.structuresCollectService.importReceipts(dto, user);
  }

  @Get('receipts/export')
  @ApiOperation({ summary: 'Export Fee Receipts matching filters as CSV' })
  @RequirePermission('fees.payment.export')
  async exportReceipts(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.structuresCollectService.exportReceipts(query, user);
  }

  @Get('receipts')
  @ApiOperation({ summary: 'List Fee Receipts with filters and pagination' })
  @RequirePermission('fees.payment.view')
  async listReceipts(@Query() query: Record<string, any>) {
    return this.structuresCollectService.listReceipts(query);
  }

  @Get('receipts/:id')
  @ApiOperation({ summary: 'Get Fee Receipt details, allocations and denominations' })
  @RequirePermission('fees.payment.view')
  async getReceipt(@Param('id') id: string) {
    return this.structuresCollectService.getReceipt(id);
  }

  @Put('receipts/:id')
  @ApiOperation({ summary: 'Edit Fee Receipt payment mode, bank account or instrument details' })
  @RequirePermission('fees.payment.update')
  async updateReceipt(@Param('id') id: string, @Body() dto: UpdateFeeReceiptDto) {
    return this.structuresCollectService.updateReceipt(id, dto);
  }

  @Post('receipts/:id/cancel')
  @ApiOperation({ summary: 'Cancel Fee Receipt (retains receipt number and reverses invoice/wallet balances)' })
  @RequirePermission('fees.payment.delete')
  async cancelReceipt(@Param('id') id: string, @Body() dto: CancelFeeReceiptDto) {
    return this.structuresCollectService.cancelReceipt(id, dto);
  }

  // Challans (challan)
  @Get('challans/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Bank Challans' })
  @RequirePermission('fees.challan.view')
  async downloadChallanImportTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.structuresCollectService.getChallanImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="fees_challan_import_template.csv"');
    return csv;
  }

  @Post('challans/import')
  @ApiOperation({ summary: 'Bulk import Bank Challans (reflects bank_txn_ref / Transaction ID)' })
  @RequirePermission('fees.challan.create')
  async importChallans(@Body() dto: ImportFeeCsvDto, @CurrentUser() user: any) {
    return this.structuresCollectService.importChallans(dto, user);
  }

  @Get('challans/export')
  @ApiOperation({ summary: 'Export Bank Challans matching filters as CSV' })
  @RequirePermission('fees.challan.export')
  async exportChallans(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.structuresCollectService.exportChallans(query, user);
  }

  @Get('challans')
  @ApiOperation({ summary: 'List Bank Challans' })
  @RequirePermission('fees.challan.view')
  async listChallans(@Query() query: Record<string, any>) {
    return this.structuresCollectService.listChallans(query);
  }

  @Post('challans')
  @ApiOperation({ summary: 'Generate Bank Challan' })
  @RequirePermission('fees.challan.create')
  async createChallan(@Body() dto: CreateChallanDto) {
    return this.structuresCollectService.createChallan(dto);
  }

  @Put('challans/:id')
  @ApiOperation({ summary: 'Update Bank Challan status or transaction reference' })
  @RequirePermission('fees.challan.update')
  async updateChallan(@Param('id') id: string, @Body() dto: UpdateChallanDto) {
    return this.structuresCollectService.updateChallan(id, dto);
  }

  @Post('challans/:id/verify')
  @ApiOperation({ summary: 'Verify Bank Challan and generate official Fee Receipt' })
  @RequirePermission('fees.challan.update')
  async verifyChallan(@Param('id') id: string, @Body() dto: VerifyFeeChallanDto, @CurrentUser() user: any) {
    return this.structuresCollectService.verifyChallan(id, dto, user);
  }

  // =========================================================================
  // 4. INSTALMENTS, HEADWISE INSTALMENTS, FINE RULES & GENERAL RECEIPTS
  // =========================================================================

  @Get('installment-templates')
  @ApiOperation({ summary: 'List Instalment & Headwise Instalment Templates' })
  @RequirePermission('fees.installment_template.view')
  async listInstallmentTemplates(@Query() query: Record<string, any>) {
    return this.opsService.listInstallmentTemplates(query);
  }

  @Post('installment-templates')
  @ApiOperation({ summary: 'Create Instalment or Headwise Instalment Template' })
  @RequirePermission('fees.installment_template.create')
  async createInstallmentTemplate(@Body() dto: CreateInstallmentTemplateDto) {
    return this.opsService.createInstallmentTemplate(dto);
  }

  @Post('installment-templates/bulk-toggle')
  @ApiOperation({ summary: 'Bulk activate or deactivate Instalment Templates' })
  @RequirePermission('fees.installment_template.update')
  async bulkToggleInstallmentTemplates(@Body() dto: BulkToggleTemplatesDto) {
    return this.opsService.bulkToggleInstallmentTemplates(dto);
  }

  @Put('installment-templates/:id')
  @ApiOperation({ summary: 'Update Instalment Template and schedule lines' })
  @RequirePermission('fees.installment_template.update')
  async updateInstallmentTemplate(@Param('id') id: string, @Body() dto: UpdateInstallmentTemplateDto) {
    return this.opsService.updateInstallmentTemplate(id, dto);
  }

  @Delete('installment-templates/:id')
  @ApiOperation({ summary: 'Delete Instalment Template' })
  @RequirePermission('fees.installment_template.delete')
  async deleteInstallmentTemplate(@Param('id') id: string) {
    return this.opsService.deleteInstallmentTemplate(id);
  }

  @Get('installments/export')
  @ApiOperation({ summary: 'Export Student Instalments matching facility and filters' })
  @RequirePermission('fees.student_installment.export')
  async exportStudentInstallments(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportStudentInstallments(query, user);
  }

  @Get('installments/notifications')
  @ApiOperation({ summary: 'View Instalment Reminder & App Notification history' })
  @RequirePermission('fees.student_installment.view')
  async listInstallmentNotifications() {
    return this.opsService.listInstallmentNotifications();
  }

  @Post('installments/reminders')
  @ApiOperation({ summary: 'Send Email, SMS, or App Notification reminders for selected instalments' })
  @RequirePermission('fees.student_installment.update')
  async sendInstallmentReminders(@Body() dto: SendInstallmentRemindersDto) {
    return this.opsService.sendInstallmentReminders(dto);
  }

  @Post('installments/bulk-due-date')
  @ApiOperation({ summary: 'Bulk update due date on selected Student Instalments' })
  @RequirePermission('fees.student_installment.update')
  async bulkUpdateInstallmentDueDate(@Body() dto: BulkUpdateInstallmentDateDto) {
    return this.opsService.bulkUpdateInstallmentDueDate(dto);
  }

  @Post('installments/recalculate')
  @ApiOperation({ summary: 'Recalculate unpaid instalment amounts for selected students' })
  @RequirePermission('fees.student_installment.update')
  async recalculateStudentInstallments(@Body() body: { student_ids: Array<string | number>; facility?: string }) {
    return this.opsService.recalculateStudentInstallments(body.student_ids || [], body.facility);
  }

  @Post('installments/delete-all')
  @ApiOperation({ summary: 'Delete all unpaid instalments of selected students' })
  @RequirePermission('fees.student_installment.delete')
  async deleteAllStudentInstallments(@Body() body: { student_ids: Array<string | number>; facility?: string }) {
    return this.opsService.deleteAllStudentInstallments(body.student_ids || [], body.facility);
  }

  @Get('installments')
  @ApiOperation({ summary: 'List Student Instalments across Academic, Transport, Hostel, Other & Headwise' })
  @RequirePermission('fees.student_installment.view')
  async listStudentInstallments(@Query() query: Record<string, any>) {
    return this.opsService.listStudentInstallments(query);
  }

  @Post('installments/assign')
  @ApiOperation({ summary: 'Assign Instalments (Amount, Percentage, Semester, or Template with round-off) to selected students' })
  @RequirePermission('fees.student_installment.create')
  async assignStudentInstallments(@Body() dto: AssignStudentInstallmentsDto) {
    return this.opsService.assignStudentInstallments(dto);
  }

  @Put('installments/:id')
  @ApiOperation({ summary: 'Update individual Student Instalment' })
  @RequirePermission('fees.student_installment.update')
  async updateStudentInstallment(@Param('id') id: string, @Body() dto: UpdateStudentInstallmentDto) {
    return this.opsService.updateStudentInstallment(id, dto);
  }

  @Delete('installments/:id')
  @ApiOperation({ summary: 'Delete individual Student Instalment' })
  @RequirePermission('fees.student_installment.delete')
  async deleteStudentInstallment(@Param('id') id: string) {
    return this.opsService.deleteStudentInstallment(id);
  }

  // Fine Rules & Student Fines
  @Get('fine-rules')
  @ApiOperation({ summary: 'List Instalment Fine Rules (flat, per_day, slab, date_range)' })
  @RequirePermission('fees.fine_rule.view')
  async listFineRules() {
    return this.opsService.listFineRules();
  }

  @Post('fine-rules')
  @ApiOperation({ summary: 'Create Instalment Fine Rule' })
  @RequirePermission('fees.fine_rule.create')
  async createFineRule(@Body() dto: CreateFineRuleDto) {
    return this.opsService.createFineRule(dto);
  }

  @Put('fine-rules/:id')
  @ApiOperation({ summary: 'Update Instalment Fine Rule' })
  @RequirePermission('fees.fine_rule.update')
  async updateFineRule(@Param('id') id: string, @Body() dto: UpdateFineRuleDto) {
    return this.opsService.updateFineRule(id, dto);
  }

  @Delete('fine-rules/:id')
  @ApiOperation({ summary: 'Delete Instalment Fine Rule' })
  @RequirePermission('fees.fine_rule.delete')
  async deleteFineRule(@Param('id') id: string) {
    return this.opsService.deleteFineRule(id);
  }

  @Get('fines')
  @ApiOperation({ summary: 'List Assessed Student Fines' })
  @RequirePermission('fees.student_fine.view')
  async listStudentFines(@Query() query: Record<string, any>) {
    return this.opsService.listStudentFines(query);
  }

  @Post('fines/assign')
  @ApiOperation({ summary: 'Assign date-range fine to student' })
  @RequirePermission('fees.student_fine.create')
  async assignDateRangeStudentFine(@Body() dto: AssignDateRangeStudentFineDto) {
    return this.opsService.assignDateRangeStudentFine(dto);
  }

  @Post('fines/:id/waive')
  @ApiOperation({ summary: 'Waive Student Fine' })
  @RequirePermission('fees.student_fine.update')
  async waiveStudentFine(@Param('id') id: string) {
    return this.opsService.waiveStudentFine(id);
  }

  // General Receipts (general_receipt)
  @Get('general-receipts/export')
  @ApiOperation({ summary: 'Excel/CSV export of General Fee Receipts matching filters' })
  @RequirePermission('fees.general_receipt.export')
  async exportGeneralReceipts(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportGeneralReceipts(query, user);
  }

  @Get('general-receipts')
  @ApiOperation({ summary: 'List General Receipts (Student, Employee, External + Inactive Receipt filter)' })
  @RequirePermission('fees.general_receipt.view')
  async listGeneralReceipts(@Query() query: Record<string, any>) {
    return this.opsService.listGeneralReceipts(query);
  }

  @Post('general-receipts')
  @ApiOperation({ summary: 'Create General Receipt' })
  @RequirePermission('fees.general_receipt.create')
  async createGeneralReceipt(@Body() dto: CreateGeneralReceiptDto, @CurrentUser() user: any) {
    return this.opsService.createGeneralReceipt(dto, user);
  }

  @Put('general-receipts/:id')
  @ApiOperation({ summary: 'Update General Receipt' })
  @RequirePermission('fees.general_receipt.update')
  async updateGeneralReceipt(@Param('id') id: string, @Body() dto: UpdateGeneralReceiptDto) {
    return this.opsService.updateGeneralReceipt(id, dto);
  }

  @Delete('general-receipts/:id')
  @ApiOperation({ summary: 'Deactivate General Receipt (retained in Inactive Receipt Management)' })
  @RequirePermission('fees.general_receipt.delete')
  async deleteGeneralReceipt(@Param('id') id: string) {
    return this.opsService.deleteGeneralReceipt(id);
  }

  // =========================================================================
  // 5. RAZORPAY ONLINE ORDERS, WEBHOOKS & TRANSACTION LOGS
  // =========================================================================

  @Post('online-orders')
  @ApiOperation({ summary: 'Create Razorpay Order (gateway_order) for online fee payment' })
  @RequirePermission('fees.payment.create')
  async createRazorpayOrder(@Body() dto: CreateRazorpayOrderDto) {
    return this.opsService.createRazorpayOrder(dto);
  }

  @Post('online-orders/verify-return')
  @ApiOperation({ summary: 'Verify Razorpay HMAC-SHA256 return signature (marks attempted; webhook settles)' })
  @RequirePermission('fees.fee_invoice.view')
  async verifyRazorpayReturn(@Body() dto: VerifyRazorpayReturnDto) {
    return this.opsService.verifyRazorpayReturnSignature(dto);
  }

  @Public()
  @Post('webhooks/razorpay')
  @ApiOperation({ summary: 'Razorpay Webhook (HMAC-SHA256 verified, idempotent source of truth for online payments)' })
  async handleRazorpayWebhook(
    @Body() payload: Record<string, any>,
    @Headers('x-razorpay-signature') signature?: string
  ) {
    return this.opsService.handleRazorpayWebhook(payload, signature);
  }

  @Get('online-transactions/export')
  @ApiOperation({ summary: 'Export Online Transaction Logs matching filters' })
  @RequirePermission('fees.payment.export')
  async exportOnlineTransactionLogs(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportOnlineTransactionLogs(query, user);
  }

  @Get('online-transactions')
  @ApiOperation({ summary: 'List Online Transaction Logs with reconciliation checklist' })
  @RequirePermission('fees.payment.view')
  async listOnlineTransactionLogs(@Query() query: Record<string, any>) {
    return this.opsService.listOnlineTransactionLogs(query);
  }

  @Get('online-transactions/:id/status')
  @ApiOperation({ summary: 'Check live settlement status of a Gateway Order' })
  @RequirePermission('fees.fee_invoice.view')
  async checkGatewayOrderStatus(@Param('id') id: string) {
    return this.opsService.checkGatewayOrderStatus(id);
  }

  // =========================================================================
  // 6. PAYMENT REQUESTS, OPENING BALANCES, OPTIONAL FEES & CATEGORY CHANGE
  // =========================================================================

  @Get('payment-requests/export')
  @ApiOperation({ summary: 'Export Payment Requests as CSV' })
  @RequirePermission('fees.payment_request.export')
  async exportPaymentRequests(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportPaymentRequests(query, user);
  }

  @Get('payment-requests')
  @ApiOperation({ summary: 'List NEFT/RTGS/DD/Cheque Payment Requests' })
  @RequirePermission('fees.payment_request.view')
  async listPaymentRequests(@Query() query: Record<string, any>) {
    return this.opsService.listPaymentRequests(query);
  }

  @Post('payment-requests')
  @ApiOperation({ summary: 'Submit NEFT/RTGS/DD/Cheque Payment Request' })
  @RequirePermission('fees.payment_request.create')
  async createPaymentRequest(@Body() dto: CreatePaymentRequestDto) {
    return this.opsService.createPaymentRequest(dto);
  }

  @Post('payment-requests/:id/decide')
  @ApiOperation({ summary: 'Verify or Reject Payment Request (books official Fee Receipt on verify)' })
  @RequirePermission('fees.payment_request.approve')
  async decidePaymentRequest(@Param('id') id: string, @Body() dto: DecidePaymentRequestDto, @CurrentUser() user: any) {
    return this.opsService.decidePaymentRequest(id, dto, user);
  }

  // Opening Balances
  @Get('opening-balances/import/template')
  @ApiOperation({ summary: 'Download Prerequisite CSV file for Opening Balance import' })
  @RequirePermission('fees.opening_balance.view')
  async downloadOpeningBalanceTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.opsService.getOpeningBalanceImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="fees_opening_balance_template.csv"');
    return csv;
  }

  @Post('opening-balances/import')
  @ApiOperation({ summary: 'Import Opening Balances (due & excess) from CSV' })
  @RequirePermission('fees.opening_balance.create')
  async importOpeningBalances(@Body() dto: ImportFeeCsvDto, @CurrentUser() user: any) {
    return this.opsService.importOpeningBalances(dto, user);
  }

  @Get('opening-balances/export')
  @ApiOperation({ summary: 'Export Opening Balances as CSV' })
  @RequirePermission('fees.opening_balance.export')
  async exportOpeningBalances(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportOpeningBalances(query, user);
  }

  @Get('opening-balances')
  @ApiOperation({ summary: 'List Student Opening Balances' })
  @RequirePermission('fees.opening_balance.view')
  async listOpeningBalances(@Query() query: Record<string, any>) {
    return this.opsService.listOpeningBalances(query);
  }

  @Post('opening-balances')
  @ApiOperation({ summary: 'Upsert Student Opening Balance (due or excess)' })
  @RequirePermission('fees.opening_balance.create')
  async createOpeningBalance(@Body() dto: CreateOpeningBalanceDto) {
    return this.opsService.createOpeningBalance(dto);
  }

  // Optional Fee Offers
  @Get('optional-fees')
  @ApiOperation({ summary: 'List Optional Fee Offers' })
  @RequirePermission('fees.optional_fee_offer.view')
  async listOptionalFeeOffers(@Query() query: Record<string, any>) {
    return this.opsService.listOptionalFeeOffers(query);
  }

  @Post('optional-fees')
  @ApiOperation({ summary: 'Create Optional Fee Offer' })
  @RequirePermission('fees.optional_fee_offer.create')
  async createOptionalFeeOffer(@Body() dto: CreateOptionalFeeOfferDto) {
    return this.opsService.createOptionalFeeOffer(dto);
  }

  @Delete('optional-fees/:id')
  @ApiOperation({ summary: 'Delete Optional Fee Offer' })
  @RequirePermission('fees.optional_fee_offer.delete')
  async deleteOptionalFeeOffer(@Param('id') id: string) {
    return this.opsService.deleteOptionalFeeOffer(id);
  }

  // Payment Category Change Requests
  @Get('category-changes')
  @ApiOperation({ summary: 'List Payment Category Change Requests' })
  @RequirePermission('fees.fee_category_change.view')
  async listCategoryChanges(@Query() query: Record<string, any>) {
    return this.opsService.listCategoryChanges(query);
  }

  @Post('category-changes')
  @ApiOperation({ summary: 'Submit Payment Category Change Request via shared Workflow Engine' })
  @RequirePermission('fees.fee_category_change.create')
  async createCategoryChange(@Body() dto: CreateFeeCategoryChangeDto, @CurrentUser() user: any) {
    return this.opsService.createCategoryChange(dto, user);
  }

  @Post('category-changes/:id/migrate')
  @ApiOperation({ summary: 'Approve & migrate assigned Fee Heads from source structure to target structure' })
  @RequirePermission('fees.fee_category_change.approve')
  async migrateCategoryChange(
    @Param('id') id: string,
    @Body() dto: MigrateFeeCategoryChangeDto,
    @CurrentUser() user: any
  ) {
    return this.opsService.migrateCategoryChange(id, dto, user);
  }

  // =========================================================================
  // 7. REPORTS V2 & EDITABLE DOCUMENT_TEMPLATE PDF PRINTING
  // =========================================================================

  @Get('reports/catalog')
  @ApiOperation({ summary: 'List all 33 Fees V1 & V2 Report Definitions' })
  @RequirePermission('fees.fee_invoice.view')
  async getReportsCatalog() {
    return this.reportsStudentService.getReportsCatalog();
  }

  @Get('reports/:reportCode/export')
  @ApiOperation({ summary: 'Export any Fees Report matching on-screen filters & customized columns as CSV' })
  @RequirePermission('fees.fee_invoice.export')
  async exportReport(
    @Param('reportCode') reportCode: string,
    @Query() query: Record<string, any>,
    @CurrentUser() user: any
  ) {
    return this.reportsStudentService.exportReportCsv(reportCode, query, user);
  }

  @Get('reports/:reportCode')
  @ApiOperation({ summary: 'Run Fees Report with filters and customized columns' })
  @RequirePermission('fees.fee_invoice.view')
  async runReport(@Param('reportCode') reportCode: string, @Query() query: Record<string, any>) {
    return this.reportsStudentService.runReport(reportCode, query);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render Fee Receipt, Bulk Receipts, Challan, General Receipt, Fee Statement, or Report to PDF' })
  @RequirePermission('fees.payment.view')
  async printDocument(@Body() dto: PrintFeesDocumentDto, @CurrentUser() user: any) {
    return this.reportsStudentService.printDocument(dto, user);
  }

  // =========================================================================
  // 8. STUDENT WEB & STUDENT / PARENT APP PORTAL ENDPOINTS
  // =========================================================================

  @Get('student/dashboard')
  @ApiOperation({ summary: 'Student & Parent Fees Dashboard (Academic, Transport, Hostel, Other, Headwise Instalments, Receipts, Optional Fees, Statement)' })
  @RequirePermission('fees.fee_invoice.view')
  async getStudentDashboard(@CurrentUser() user: any, @Query() query: Record<string, any>) {
    return this.reportsStudentService.getStudentPortalDashboard(user, query);
  }

  @Post('student/online-orders')
  @ApiOperation({ summary: 'Student & Parent Online Payment Order (enforces General Configuration facility & instalment rules)' })
  @RequirePermission('fees.fee_invoice.view')
  async createStudentOnlineOrder(@Body() dto: CreateRazorpayOrderDto, @CurrentUser() user: any) {
    return this.reportsStudentService.createStudentOnlineOrder(dto, user);
  }

  @Post('student/payment-requests')
  @ApiOperation({ summary: 'Student & Parent NEFT/RTGS/DD/Cheque Instalment Payment Request' })
  @RequirePermission('fees.payment_request.create')
  async submitStudentPaymentRequest(@Body() dto: CreatePaymentRequestDto, @CurrentUser() user: any) {
    return this.reportsStudentService.submitStudentPaymentRequest(dto, user);
  }

  @Post('student/optional-fees/:offerId/pay')
  @ApiOperation({ summary: 'Subscribe to Optional Fee Offer and initiate online payment order' })
  @RequirePermission('fees.optional_fee_offer.view')
  async payStudentOptionalFee(
    @Param('offerId') offerId: string,
    @CurrentUser() user: any,
    @Body('student_id') studentId?: string
  ) {
    return this.reportsStudentService.subscribeAndCreateOptionalFeeOrder(offerId, user, studentId);
  }

  @Post('student/print')
  @ApiOperation({ summary: 'Download Student Fee Receipt or Fee Statement PDF' })
  @RequirePermission('fees.fee_invoice.view')
  async printStudentDocument(@Body() dto: PrintFeesDocumentDto, @CurrentUser() user: any) {
    return this.reportsStudentService.printForStudentPortal(dto, user);
  }
}
