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
import { AccountingCoreService } from './accounting-core.service.js';
import { AccountingProcurementOpsService } from './accounting-procurement-ops.service.js';
import {
  CreateVendorDto,
  UpdateVendorDto,
  BulkDeleteAccountingIdsDto,
  CreateAccountingItemDto,
  CreatePurchaseRequestDto,
  UpdatePurchaseRequestDto,
  ShareRequirementWithVendorsDto,
  CreateQuotationDto,
  GeneratePurchaseOrderDto,
  DecidePurchaseOrderDto,
  CreateExpenseDto,
  UpdateExpenseDto,
  CreateExpenseBillDto,
  ImportAccountingCsvDto,
  CreateVendorBillDto,
  CreateVendorPaymentDto,
  CreateCashbookEntryDto,
  UpdateCashbookEntryDto,
  InactivateCashbookEntryDto,
  CreateLedgerAccountDto,
  CreateAccountingBankAccountDto,
  UpdateAccountingBankAccountDto,
  UpsertAccountingSeriesDto,
  UpsertPoApproverDto,
  UpsertAccountingLookupDto,
  UpsertAccountingTemplateDto,
  PrintAccountingDocumentDto,
} from './dto/accounting.dto.js';

@ApiTags('Accounting')
@ApiBearerAuth()
@RequireModule('accounting')
@Controller('accounting')
export class AccountingController {
  constructor(
    private readonly coreService: AccountingCoreService,
    private readonly opsService: AccountingProcurementOpsService
  ) {}

  // =========================================================================
  // 1. DASHBOARD & SETTINGS BUNDLE
  // =========================================================================

  @Get('dashboard')
  @ApiOperation({ summary: 'Accounting & Purchasing Module Overview Dashboard KPIs' })
  @RequirePermission('accounting.vendor.view')
  async getDashboard() {
    return this.coreService.getDashboard();
  }

  @Get('settings')
  @ApiOperation({ summary: 'Account Setting & Setting bundle (banks, PO/receipt series, approvers, categories, PO templates, ledger)' })
  @RequirePermission('accounting.vendor.view')
  async getSettingsBundle() {
    return this.coreService.getSettingsBundle();
  }

  // =========================================================================
  // 2. VENDOR MANAGEMENT (vendor)
  // =========================================================================

  @Get('vendors/export')
  @ApiOperation({ summary: 'Export Vendor Details in bulk matching on-screen filters as CSV' })
  @RequirePermission('accounting.vendor.export')
  async exportVendors(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.coreService.exportVendors(query, user);
  }

  @Post('vendors/bulk-delete')
  @ApiOperation({ summary: 'Delete or deactivate Vendor Details in bulk' })
  @RequirePermission('accounting.vendor.delete')
  async bulkDeleteVendors(@Body() dto: BulkDeleteAccountingIdsDto) {
    return this.coreService.bulkDeleteVendors(dto.ids || []);
  }

  @Get('vendors')
  @ApiOperation({ summary: 'List Vendors with enhanced search, filters, sort and pagination' })
  @RequirePermission('accounting.vendor.view')
  async listVendors(@Query() query: Record<string, any>) {
    return this.coreService.listVendors(query);
  }

  @Get('vendors/:id')
  @ApiOperation({ summary: 'View Vendor Details by ID' })
  @RequirePermission('accounting.vendor.view')
  async getVendor(@Param('id') id: string) {
    return this.coreService.getVendor(id);
  }

  @Post('vendors')
  @ApiOperation({ summary: 'Add Vendor (enforces unique vendor email per college)' })
  @RequirePermission('accounting.vendor.create')
  async createVendor(@Body() dto: CreateVendorDto) {
    return this.coreService.createVendor(dto);
  }

  @Put('vendors/:id')
  @ApiOperation({ summary: 'Edit Vendor Details' })
  @RequirePermission('accounting.vendor.update')
  async updateVendor(@Param('id') id: string, @Body() dto: UpdateVendorDto) {
    return this.coreService.updateVendor(id, dto);
  }

  @Delete('vendors/:id')
  @ApiOperation({ summary: 'Delete or deactivate Vendor Details' })
  @RequirePermission('accounting.vendor.delete')
  async deleteVendor(@Param('id') id: string) {
    return this.coreService.deleteVendor(id);
  }

  // =========================================================================
  // 3. ITEMS, PURCHASE REQUESTS & QUOTATIONS
  // =========================================================================

  @Get('items')
  @ApiOperation({ summary: 'List procurement catalogue items' })
  @RequirePermission('accounting.purchase_request.view')
  async listItems() {
    return this.opsService.listItems();
  }

  @Post('items')
  @ApiOperation({ summary: 'Add procurement item' })
  @RequirePermission('accounting.purchase_request.create')
  async createItem(@Body() dto: CreateAccountingItemDto) {
    return this.opsService.createItem(dto);
  }

  @Get('purchase-requests/export')
  @ApiOperation({ summary: 'Export Purchase Requests matching filters as CSV' })
  @RequirePermission('accounting.purchase_request.export')
  async exportPurchaseRequests(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportPurchaseRequests(query, user);
  }

  @Get('purchase-requests')
  @ApiOperation({ summary: 'List Purchase Requests with department & status filters' })
  @RequirePermission('accounting.purchase_request.view')
  async listPurchaseRequests(@Query() query: Record<string, any>) {
    return this.opsService.listPurchaseRequests(query);
  }

  @Get('purchase-requests/:id')
  @ApiOperation({ summary: 'View Purchase Request Details, lines and quotations' })
  @RequirePermission('accounting.purchase_request.view')
  async getPurchaseRequest(@Param('id') id: string) {
    return this.opsService.getPurchaseRequest(id);
  }

  @Get('purchase-requests/:id/compare-quotations')
  @ApiOperation({ summary: 'Compare Vendor Quotations for a Purchase Request (ranks L1..Ln)' })
  @RequirePermission('accounting.quotation.view')
  async compareQuotations(@Param('id') id: string) {
    return this.opsService.compareQuotations(id);
  }

  @Post('purchase-requests')
  @ApiOperation({ summary: 'Create Purchase Request (with PO template selection)' })
  @RequirePermission('accounting.purchase_request.create')
  async createPurchaseRequest(@Body() dto: CreatePurchaseRequestDto, @CurrentUser() user: any) {
    return this.opsService.createPurchaseRequest(dto, user);
  }

  @Put('purchase-requests/:id')
  @ApiOperation({ summary: 'Update Purchase Request & template selection' })
  @RequirePermission('accounting.purchase_request.update')
  async updatePurchaseRequest(@Param('id') id: string, @Body() dto: UpdatePurchaseRequestDto) {
    return this.opsService.updatePurchaseRequest(id, dto);
  }

  @Post('purchase-requests/:id/share-vendors')
  @ApiOperation({ summary: 'Share Requirement with Selected Vendors via email' })
  @RequirePermission('accounting.purchase_request.update')
  async shareRequirementWithVendors(@Param('id') id: string, @Body() dto: ShareRequirementWithVendorsDto) {
    return this.opsService.shareRequirementWithVendors(id, dto);
  }

  @Delete('purchase-requests/:id')
  @ApiOperation({ summary: 'Cancel Purchase Request' })
  @RequirePermission('accounting.purchase_request.delete')
  async deletePurchaseRequest(@Param('id') id: string) {
    return this.opsService.deletePurchaseRequest(id);
  }

  // Quotations (quotation)
  @Get('quotations')
  @ApiOperation({ summary: 'List Vendor Quotations' })
  @RequirePermission('accounting.quotation.view')
  async listQuotations(@Query('request_id') requestId?: string) {
    return this.opsService.listQuotations(requestId);
  }

  @Post('quotations')
  @ApiOperation({ summary: 'Add Vendor Quotation for a Purchase Request' })
  @RequirePermission('accounting.quotation.create')
  async createQuotation(@Body() dto: CreateQuotationDto) {
    return this.opsService.createQuotation(dto);
  }

  @Delete('quotations/:id')
  @ApiOperation({ summary: 'Delete Vendor Quotation' })
  @RequirePermission('accounting.quotation.delete')
  async deleteQuotation(@Param('id') id: string) {
    return this.opsService.deleteQuotation(id);
  }

  // =========================================================================
  // 4. PURCHASE ORDERS & MULTI-LEVEL APPROVAL (purchase_order)
  // =========================================================================

  @Get('purchase-orders/export')
  @ApiOperation({ summary: 'Export Purchase Orders matching filters as CSV' })
  @RequirePermission('accounting.purchase_order.export')
  async exportPurchaseOrders(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportPurchaseOrders(query, user);
  }

  @Get('purchase-orders')
  @ApiOperation({ summary: 'List Purchase Orders with filters' })
  @RequirePermission('accounting.purchase_order.view')
  async listPurchaseOrders(@Query() query: Record<string, any>) {
    return this.opsService.listPurchaseOrders(query);
  }

  @Get('purchase-orders/:id')
  @ApiOperation({ summary: 'View & Preview Purchase Order with lines, payment terms and approval history' })
  @RequirePermission('accounting.purchase_order.view')
  async getPurchaseOrder(@Param('id') id: string) {
    return this.opsService.getPurchaseOrder(id);
  }

  @Post('purchase-orders')
  @ApiOperation({ summary: 'Generate Purchase Order (from Quotation/PR or direct, with installment payment terms)' })
  @RequirePermission('accounting.purchase_order.create')
  async generatePurchaseOrder(@Body() dto: GeneratePurchaseOrderDto) {
    return this.opsService.generatePurchaseOrder(dto);
  }

  @Post('purchase-orders/:id/decide')
  @ApiOperation({ summary: 'Approve or Reject Purchase Order at current approval level' })
  @RequirePermission('accounting.purchase_order.approve')
  async decidePurchaseOrder(
    @Param('id') id: string,
    @Body() dto: DecidePurchaseOrderDto,
    @CurrentUser() user: any
  ) {
    return this.opsService.decidePurchaseOrder(id, dto, user);
  }

  @Post('purchase-orders/:id/send')
  @ApiOperation({ summary: 'Send Purchase Order to Vendor (requires every approval level to be completed)' })
  @RequirePermission('accounting.purchase_order.update')
  async sendPurchaseOrder(@Param('id') id: string) {
    return this.opsService.sendPurchaseOrder(id);
  }

  // =========================================================================
  // 5. EXPENSES, EXPENSE BILLS, VENDOR BILLS & VENDOR PAYMENTS
  // =========================================================================

  @Get('expense-bills/import/template')
  @ApiOperation({ summary: 'Download CSV / Excel-compatible import template for Expense Bills' })
  @RequirePermission('accounting.expense_bill.view')
  async downloadExpenseBillTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.opsService.getExpenseBillImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="accounting_expense_bills_template.csv"');
    return csv;
  }

  @Post('expense-bills/import')
  @ApiOperation({ summary: 'Bulk import Expense Bills via CSV/Excel and post journal entries to ledger' })
  @RequirePermission('accounting.expense_bill.create')
  async importExpenseBills(@Body() dto: ImportAccountingCsvDto, @CurrentUser() user: any) {
    return this.opsService.importExpenseBills(dto, user);
  }

  @Get('expense-bills/:billId/attachment')
  @ApiOperation({ summary: 'Open Expense Bill Attachment details' })
  @RequirePermission('accounting.expense_bill.view')
  async getExpenseBillAttachment(@Param('billId') billId: string) {
    return this.opsService.getExpenseBillAttachment(billId);
  }

  @Get('expenses/export')
  @ApiOperation({ summary: 'Export Expenses in bulk matching filters as CSV' })
  @RequirePermission('accounting.expense.export')
  async exportExpenses(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportExpenses(query, user);
  }

  @Post('expenses/bulk-delete')
  @ApiOperation({ summary: 'Delete / deactivate Expenses in bulk' })
  @RequirePermission('accounting.expense.delete')
  async bulkDeleteExpenses(@Body() dto: BulkDeleteAccountingIdsDto) {
    return this.opsService.bulkDeleteExpenses(dto.ids || []);
  }

  @Get('expenses')
  @ApiOperation({ summary: 'List Expenses with Bills Subtotal & Estimation Variance' })
  @RequirePermission('accounting.expense.view')
  async listExpenses(@Query() query: Record<string, any>) {
    return this.opsService.listExpenses(query);
  }

  @Get('expenses/:id')
  @ApiOperation({ summary: 'View Expense Details and attached bills' })
  @RequirePermission('accounting.expense.view')
  async getExpense(@Param('id') id: string) {
    return this.opsService.getExpense(id);
  }

  @Post('expenses')
  @ApiOperation({ summary: 'Add Expense (posts ledger provision when created in approved status)' })
  @RequirePermission('accounting.expense.create')
  async createExpense(@Body() dto: CreateExpenseDto, @CurrentUser() user: any) {
    return this.opsService.createExpense(dto, user);
  }

  @Put('expenses/:id')
  @ApiOperation({ summary: 'Edit Expense Details or approve expense' })
  @RequirePermission('accounting.expense.update')
  async updateExpense(@Param('id') id: string, @Body() dto: UpdateExpenseDto) {
    return this.opsService.updateExpense(id, dto);
  }

  @Delete('expenses/:id')
  @ApiOperation({ summary: 'Delete / deactivate Expense Details' })
  @RequirePermission('accounting.expense.delete')
  async deleteExpense(@Param('id') id: string) {
    return this.opsService.deleteExpense(id);
  }

  @Post('expenses/:id/bills')
  @ApiOperation({ summary: 'Add Bill with Payee Details to Expense and post balanced Journal Entry to ledger' })
  @RequirePermission('accounting.expense_bill.create')
  async createExpenseBill(
    @Param('id') id: string,
    @Body() dto: CreateExpenseBillDto,
    @CurrentUser() user: any
  ) {
    return this.opsService.createExpenseBill(id, dto, user);
  }

  // Vendor Bills & Vendor Payments
  @Get('vendor-bills')
  @ApiOperation({ summary: 'List Vendor Bills against POs or general expenses' })
  @RequirePermission('accounting.vendor_bill.view')
  async listVendorBills() {
    return this.opsService.listVendorBills();
  }

  @Post('vendor-bills')
  @ApiOperation({ summary: 'Record Vendor Bill and post balanced Journal Entry to ledger' })
  @RequirePermission('accounting.vendor_bill.create')
  async createVendorBill(@Body() dto: CreateVendorBillDto) {
    return this.opsService.createVendorBill(dto);
  }

  @Post('vendor-bills/:id/payments')
  @ApiOperation({ summary: 'Record Vendor Payment against Vendor Bill and post balanced Journal Entry' })
  @RequirePermission('accounting.vendor_payment.create')
  async createVendorPayment(@Param('id') id: string, @Body() dto: CreateVendorPaymentDto) {
    return this.opsService.createVendorPayment(id, dto);
  }

  // =========================================================================
  // 6. CASHBOOK, LEDGER ACCOUNTS & JOURNAL ENTRIES
  // =========================================================================

  @Get('cashbook/export')
  @ApiOperation({ summary: 'Export Cashbook data matching date range, department & search filters' })
  @RequirePermission('accounting.cashbook_entry.export')
  async exportCashbook(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportCashbookEntries(query, user);
  }

  @Get('cashbook')
  @ApiOperation({ summary: 'List Cashbook Entries (Cash In / Cash Out, date sort, date range & department filters)' })
  @RequirePermission('accounting.cashbook_entry.view')
  async listCashbook(@Query() query: Record<string, any>) {
    return this.opsService.listCashbookEntries(query);
  }

  @Post('cashbook')
  @ApiOperation({ summary: 'Add Cash In or Cash Out Cashbook Entry' })
  @RequirePermission('accounting.cashbook_entry.create')
  async createCashbookEntry(@Body() dto: CreateCashbookEntryDto, @CurrentUser() user: any) {
    return this.opsService.createCashbookEntry(dto, user);
  }

  @Put('cashbook/:id')
  @ApiOperation({ summary: 'Edit Cash In / Cash Out data' })
  @RequirePermission('accounting.cashbook_entry.update')
  async updateCashbookEntry(@Param('id') id: string, @Body() dto: UpdateCashbookEntryDto) {
    return this.opsService.updateCashbookEntry(id, dto);
  }

  @Post('cashbook/:id/inactivate')
  @ApiOperation({ summary: 'Inactivate Cashbook Entry with audit reason' })
  @RequirePermission('accounting.cashbook_entry.delete')
  async inactivateCashbookEntry(@Param('id') id: string, @Body() dto: InactivateCashbookEntryDto) {
    return this.opsService.inactivateCashbookEntry(id, dto);
  }

  @Get('ledger-accounts')
  @ApiOperation({ summary: 'List Chart of Ledger Accounts with debit/credit totals' })
  @RequirePermission('accounting.ledger_account.view')
  async listLedgerAccounts() {
    return this.coreService.listLedgerAccounts();
  }

  @Post('ledger-accounts')
  @ApiOperation({ summary: 'Create Ledger Account' })
  @RequirePermission('accounting.ledger_account.create')
  async createLedgerAccount(@Body() dto: CreateLedgerAccountDto) {
    return this.coreService.createLedgerAccount(dto);
  }

  @Get('journal-entries')
  @ApiOperation({ summary: 'List Double-Entry Journal Entries & Lines' })
  @RequirePermission('accounting.journal_entry.view')
  async listJournalEntries(@Query() query: Record<string, any>) {
    return this.coreService.listJournalEntries(query);
  }

  // =========================================================================
  // 7. ACCOUNT SETTING & SETTING (BANKS, SERIES, APPROVERS, CATEGORIES, TEMPLATES)
  // =========================================================================

  @Post('settings/bank-accounts/sync-from-fees')
  @ApiOperation({ summary: 'Update Accounting Bank Accounts with Fees Bank Account Details' })
  @RequirePermission('accounting.settings.configure')
  async syncBankAccountsFromFees() {
    return this.coreService.syncBankAccountsFromFees();
  }

  @Post('settings/bank-accounts/bulk-delete')
  @ApiOperation({ summary: 'Delete Bank Accounts in bulk' })
  @RequirePermission('accounting.settings.configure')
  async bulkDeleteBankAccounts(@Body() dto: BulkDeleteAccountingIdsDto) {
    return this.coreService.bulkDeleteBankAccounts(dto.ids || []);
  }

  @Get('settings/bank-accounts')
  @ApiOperation({ summary: 'List Accounting Bank Accounts' })
  @RequirePermission('accounting.bank_account.view')
  async listBankAccounts() {
    return this.coreService.listBankAccounts();
  }

  @Post('settings/bank-accounts')
  @ApiOperation({ summary: 'Add Bank Account Details' })
  @RequirePermission('accounting.settings.configure')
  async createBankAccount(@Body() dto: CreateAccountingBankAccountDto) {
    return this.coreService.createBankAccount(dto);
  }

  @Put('settings/bank-accounts/:id')
  @ApiOperation({ summary: 'Edit Bank Account Details' })
  @RequirePermission('accounting.settings.configure')
  async updateBankAccount(@Param('id') id: string, @Body() dto: UpdateAccountingBankAccountDto) {
    return this.coreService.updateBankAccount(id, dto);
  }

  @Delete('settings/bank-accounts/:id')
  @ApiOperation({ summary: 'Delete Bank Account Details' })
  @RequirePermission('accounting.settings.configure')
  async deleteBankAccount(@Param('id') id: string) {
    return this.coreService.deleteBankAccount(id);
  }

  @Get('settings/receipt-series/export')
  @ApiOperation({ summary: 'Export Accounting Receipt Series as CSV' })
  @RequirePermission('accounting.settings.configure')
  async exportReceiptSeries(@CurrentUser() user: any) {
    return this.coreService.exportReceiptSeries(user);
  }

  @Post('settings/series')
  @ApiOperation({ summary: 'Add or Edit Purchase Order Series or Accounting Receipt Series' })
  @RequirePermission('accounting.settings.configure')
  async upsertNumberSeries(@Body() dto: UpsertAccountingSeriesDto) {
    return this.coreService.upsertNumberSeries(dto);
  }

  @Delete('settings/series/:id')
  @ApiOperation({ summary: 'Delete Purchase Order Series or Receipt Series' })
  @RequirePermission('accounting.settings.configure')
  async deleteNumberSeries(@Param('id') id: string) {
    return this.coreService.deleteNumberSeries(id);
  }

  @Post('settings/po-approvers')
  @ApiOperation({ summary: 'Add or Edit Purchase Order Approver level' })
  @RequirePermission('accounting.settings.configure')
  async upsertPoApprover(@Body() dto: UpsertPoApproverDto) {
    return this.coreService.upsertPoApprover(dto);
  }

  @Delete('settings/po-approvers/:id')
  @ApiOperation({ summary: 'Delete Purchase Order Approver assignment' })
  @RequirePermission('accounting.settings.configure')
  async deletePoApprover(@Param('id') id: string) {
    return this.coreService.deletePoApprover(id);
  }

  @Get('settings/cash-out-categories/export')
  @ApiOperation({ summary: 'Export Cash-Out Categories as CSV' })
  @RequirePermission('accounting.settings.configure')
  async exportCashOutCategories(@CurrentUser() user: any) {
    return this.coreService.exportCashOutCategories(user);
  }

  @Post('settings/lookups')
  @ApiOperation({ summary: 'Add or Edit Vendor Type, Bill Category, or Cash-Out Category' })
  @RequirePermission('accounting.settings.configure')
  async upsertLookupValue(@Body() dto: UpsertAccountingLookupDto) {
    return this.coreService.upsertLookupValue(dto);
  }

  @Delete('settings/lookups/:id')
  @ApiOperation({ summary: 'Delete Vendor Type, Bill Category, or Cash-Out Category' })
  @RequirePermission('accounting.settings.configure')
  async deleteLookupValue(@Param('id') id: string) {
    return this.coreService.deleteLookupValue(id);
  }

  @Post('settings/templates')
  @ApiOperation({ summary: 'Add or Edit Purchase Order Template or Receipt Design' })
  @RequirePermission('accounting.settings.configure')
  async upsertDocumentTemplate(@Body() dto: UpsertAccountingTemplateDto, @CurrentUser() user: any) {
    return this.coreService.upsertDocumentTemplate(dto, user);
  }

  // =========================================================================
  // 8. REPORTS & EDITABLE DOCUMENT_TEMPLATE PDF PRINT
  // =========================================================================

  @Get('reports/catalog')
  @ApiOperation({ summary: 'List all 5 Accounting & Purchasing Reports' })
  @RequirePermission('accounting.vendor.view')
  async getReportsCatalog() {
    return this.opsService.getReportsCatalog();
  }

  @Get('reports/:reportCode/export')
  @ApiOperation({ summary: 'Export Accounting Report matching filters as CSV' })
  @RequirePermission('accounting.vendor.export')
  async exportReport(
    @Param('reportCode') reportCode: string,
    @Query() query: Record<string, any>,
    @CurrentUser() user: any
  ) {
    return this.opsService.exportReportCsv(reportCode, query, user);
  }

  @Get('reports/:reportCode')
  @ApiOperation({ summary: 'Run Accounting Report (Vendor List, Purchase Request, Purchase Order, Expense List, Cashbook Balance)' })
  @RequirePermission('accounting.vendor.view')
  async runReport(@Param('reportCode') reportCode: string, @Query() query: Record<string, any>) {
    return this.opsService.runReport(reportCode, query);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render Purchase Order, Cashbook Receipt, Cashbook Data, Receipt Series, Cash-Out Categories or Report to PDF' })
  @RequirePermission('accounting.vendor.view')
  async printDocument(@Body() dto: PrintAccountingDocumentDto, @CurrentUser() user: any) {
    return this.opsService.printDocument(dto, user);
  }
}
