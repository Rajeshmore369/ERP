import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsArray,
  IsObject,
  IsIn,
  IsNotEmpty,
  MaxLength,
} from 'class-validator';

// ============================================================================
// 1. VENDOR MANAGEMENT (vendor)
// ============================================================================

export class CreateVendorDto {
  @ApiProperty({ example: 'Apex Lab Instruments Pvt Ltd' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ example: '29AABCA1234D1Z5' })
  @IsOptional()
  @IsString()
  gstin?: string;

  @ApiPropertyOptional({ example: 'sales@apexlab.in' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({ example: '+91 9845012345' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'AABCA1234D' })
  @IsOptional()
  @IsString()
  pan?: string;

  @ApiPropertyOptional()
  @IsOptional()
  vendor_type_id?: string | number | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_supplier?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_manufacturer?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  contact?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  bank_details?: Record<string, any>;
}

export class UpdateVendorDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gstin?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pan?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  vendor_type_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_supplier?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_manufacturer?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  contact?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  bank_details?: Record<string, any>;
}

export class BulkDeleteAccountingIdsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  ids!: Array<string | number>;
}

// ============================================================================
// 2. ITEMS, PURCHASE REQUESTS, QUOTATIONS & PURCHASE ORDERS
// ============================================================================

export class CreateAccountingItemDto {
  @ApiProperty({ example: 'Digital Oscilloscope 100MHz' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ example: 'Laboratory Equipment' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ default: 'nos' })
  @IsOptional()
  @IsString()
  unit?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_asset?: boolean;
}

export class CreatePurchaseRequestDto {
  @ApiPropertyOptional()
  @IsOptional()
  requested_by?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  department_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Selected PO document_template ID in Purchase Request' })
  @IsOptional()
  template_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ type: [Object] })
  @IsArray()
  lines!: Array<{
    item_id?: string | number;
    item_name?: string;
    unit?: string;
    qty: string | number;
  }>;
}

export class UpdatePurchaseRequestDto {
  @ApiPropertyOptional()
  @IsOptional()
  department_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ enum: ['draft', 'sent_for_quote', 'quoted', 'converted', 'cancelled'] })
  @IsOptional()
  @IsIn(['draft', 'sent_for_quote', 'quoted', 'converted', 'cancelled'])
  status?: string;

  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  lines?: Array<{
    item_id?: string | number;
    item_name?: string;
    unit?: string;
    qty: string | number;
  }>;
}

export class ShareRequirementWithVendorsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  vendor_ids!: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  message_note?: string;
}

export class CreateQuotationDto {
  @ApiProperty()
  @IsNotEmpty()
  request_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  vendor_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  received_on?: string;

  @ApiProperty({ type: [Object], description: '[{ item_id, item_name?, qty?, unit_price, tax_pct? }]' })
  @IsArray()
  lines!: Array<{
    item_id?: string | number;
    item_name?: string;
    qty?: string | number;
    unit_price: string | number;
    tax_pct?: string | number;
  }>;
}

export class GeneratePurchaseOrderDto {
  @ApiProperty()
  @IsNotEmpty()
  vendor_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  request_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  quotation_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  series_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ordered_on?: string;

  @ApiPropertyOptional({ description: 'Instalment payment terms JSON array or object' })
  @IsOptional()
  payment_terms?: any;

  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  lines?: Array<{
    item_id?: string | number;
    item_name?: string;
    qty: string | number;
    unit_price: string | number;
    tax_pct?: string | number;
  }>;
}

export class DecidePurchaseOrderDto {
  @ApiProperty({ enum: ['approved', 'rejected'] })
  @IsIn(['approved', 'rejected'])
  decision!: 'approved' | 'rejected';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remark?: string;
}

// ============================================================================
// 3. EXPENSES, EXPENSE BILLS, VENDOR BILLS & VENDOR PAYMENTS
// ============================================================================

export class CreateExpenseDto {
  @ApiPropertyOptional()
  @IsOptional()
  department_id?: string | number | null;

  @ApiProperty({ example: 'Annual Robotics Workshop Consumables & Logistics' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional({ example: '75000.00' })
  @IsOptional()
  estimated_amount?: string | number;

  @ApiPropertyOptional({ enum: ['open', 'approved', 'closed', 'inactive'], default: 'open' })
  @IsOptional()
  @IsIn(['open', 'approved', 'closed', 'inactive'])
  status?: string;
}

export class UpdateExpenseDto {
  @ApiPropertyOptional()
  @IsOptional()
  department_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  estimated_amount?: string | number;

  @ApiPropertyOptional({ enum: ['open', 'approved', 'closed', 'inactive'] })
  @IsOptional()
  @IsIn(['open', 'approved', 'closed', 'inactive'])
  status?: string;
}

export class CreateExpenseBillDto {
  @ApiPropertyOptional()
  @IsOptional()
  bill_category_id?: string | number | null;

  @ApiProperty({ example: 'Metro Electricals & Hardware' })
  @IsString()
  @IsNotEmpty()
  payee_name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  payee_vendor_id?: string | number | null;

  @ApiPropertyOptional({ example: 'INV-ME-2026-881' })
  @IsOptional()
  @IsString()
  bill_no?: string;

  @ApiProperty({ example: '2026-08-18' })
  @IsString()
  @IsNotEmpty()
  bill_date!: string;

  @ApiProperty({ example: '18500.00' })
  @IsNotEmpty()
  amount!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  file_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  attachment_name?: string;

  @ApiPropertyOptional({ description: 'Optional specific expense ledger_account_id' })
  @IsOptional()
  expense_account_id?: string | number | null;
}

export class ImportAccountingCsvDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional()
  @IsOptional()
  default_expense_id?: string | number;
}

export class CreateVendorBillDto {
  @ApiPropertyOptional()
  @IsOptional()
  vendor_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  po_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bill_no?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  bill_date!: string;

  @ApiProperty()
  @IsNotEmpty()
  amount!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  expense_account_id?: string | number | null;
}

export class CreateVendorPaymentDto {
  @ApiProperty()
  @IsNotEmpty()
  amount!: string | number;

  @ApiProperty({ example: 'neft' })
  @IsString()
  @IsNotEmpty()
  mode!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  paid_on!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reference?: string;
}

// ============================================================================
// 4. CASHBOOK, LEDGER ACCOUNTS & JOURNAL ENTRIES
// ============================================================================

export class CreateCashbookEntryDto {
  @ApiProperty({ enum: ['in', 'out'] })
  @IsIn(['in', 'out'])
  direction!: 'in' | 'out';

  @ApiProperty({ example: '2026-08-20' })
  @IsString()
  @IsNotEmpty()
  entry_date!: string;

  @ApiPropertyOptional()
  @IsOptional()
  department_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  category_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  series_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  party?: string;

  @ApiProperty({ example: '12000.00' })
  @IsNotEmpty()
  amount!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional()
  @IsOptional()
  file_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  attachment_name?: string;
}

export class UpdateCashbookEntryDto {
  @ApiPropertyOptional({ enum: ['in', 'out'] })
  @IsOptional()
  @IsIn(['in', 'out'])
  direction?: 'in' | 'out';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  entry_date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  department_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  category_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  party?: string;

  @ApiPropertyOptional()
  @IsOptional()
  amount?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class InactivateCashbookEntryDto {
  @ApiProperty({ example: 'Voucher superseded by corrected entry' })
  @IsString()
  @IsNotEmpty()
  inactivated_reason!: string;
}

export class CreateLedgerAccountDto {
  @ApiProperty({ example: '5105' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Laboratory Consumables Expense' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ enum: ['asset', 'liability', 'income', 'expense', 'equity'] })
  @IsIn(['asset', 'liability', 'income', 'expense', 'equity'])
  kind!: 'asset' | 'liability' | 'income' | 'expense' | 'equity';

  @ApiPropertyOptional()
  @IsOptional()
  parent_id?: string | number | null;
}

// ============================================================================
// 5. ACCOUNT SETTINGS & PRINT TEMPLATES
// ============================================================================

export class CreateAccountingBankAccountDto {
  @ApiPropertyOptional()
  @IsOptional()
  bank_name_id?: string | number | null;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  account_name!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  account_no!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  ifsc!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  branch?: string;

  @ApiPropertyOptional()
  @IsOptional()
  ledger_account_id?: string | number | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateAccountingBankAccountDto {
  @ApiPropertyOptional()
  @IsOptional()
  bank_name_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  account_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  account_no?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ifsc?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  branch?: string;

  @ApiPropertyOptional()
  @IsOptional()
  ledger_account_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertAccountingSeriesDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty({ enum: ['purchase_order', 'accounting_receipt'] })
  @IsIn(['purchase_order', 'accounting_receipt'])
  purpose!: 'purchase_order' | 'accounting_receipt';

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  prefix?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  suffix?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  next_number?: number;

  @ApiPropertyOptional({ default: 4 })
  @IsOptional()
  @IsNumber()
  pad_to?: number;

  @ApiPropertyOptional()
  @IsOptional()
  academic_year_id?: string | number | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertPoApproverDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty({ example: 1 })
  @IsNumber()
  level!: number;

  @ApiPropertyOptional()
  @IsOptional()
  approver_user_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  approver_role_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  department_id?: string | number | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertAccountingLookupDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty({ enum: ['vendor_type', 'bill_category', 'cash_out_category', 'bank_name'] })
  @IsIn(['vendor_type', 'bill_category', 'cash_out_category', 'bank_name'])
  list_code!: 'vendor_type' | 'bill_category' | 'cash_out_category' | 'bank_name';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  code?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  label!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertAccountingTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty({ enum: ['purchase_order', 'general_receipt', 'other'] })
  @IsIn(['purchase_order', 'general_receipt', 'other'])
  kind!: 'purchase_order' | 'general_receipt' | 'other';

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ enum: ['portrait', 'landscape'] })
  @IsOptional()
  @IsIn(['portrait', 'landscape'])
  orientation?: 'portrait' | 'landscape';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  header_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  footer_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_default?: boolean;
}

export class PrintAccountingDocumentDto {
  @ApiProperty({
    enum: [
      'purchase_order',
      'cashbook_receipt',
      'cashbook_register',
      'receipt_series_list',
      'cash_out_categories',
      'accounting_report',
    ],
  })
  @IsIn([
    'purchase_order',
    'cashbook_receipt',
    'cashbook_register',
    'receipt_series_list',
    'cash_out_categories',
    'accounting_report',
  ])
  print_kind!:
    | 'purchase_order'
    | 'cashbook_receipt'
    | 'cashbook_register'
    | 'receipt_series_list'
    | 'cash_out_categories'
    | 'accounting_report';

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  po_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  cashbook_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  report_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;
}
