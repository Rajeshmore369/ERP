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
  Min,
} from 'class-validator';

// ============================================================================
// 1. SETTINGS: HEAD GROUPS, FEE/FINE/CONCESSION/SCHOLARSHIP HEADS, BANKS, SERIES
// ============================================================================

export class CreateFeeHeadGroupDto {
  @ApiProperty({ enum: ['parent_head', 'head_group'] })
  @IsIn(['parent_head', 'head_group'])
  kind!: 'parent_head' | 'head_group';

  @ApiProperty({ example: 'Academic Tuition Group' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateFeeHeadGroupDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateFeeHeadDto {
  @ApiProperty({ example: 'Tuition Fee' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ enum: ['fee', 'fine', 'concession', 'scholarship'], default: 'fee' })
  @IsOptional()
  @IsIn(['fee', 'fine', 'concession', 'scholarship'])
  head_type?: string;

  @ApiPropertyOptional({ enum: ['academic', 'transport', 'hostel', 'other'], default: 'academic' })
  @IsOptional()
  @IsIn(['academic', 'transport', 'hostel', 'other'])
  facility?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_refundable?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_optional?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  parent_head_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  head_group_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  bank_account_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  ledger_account_id?: string | number | null;

  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @IsNumber()
  sort_order?: number;

  @ApiPropertyOptional({ example: 'TUITION_CORE' })
  @IsOptional()
  @IsString()
  custom_tag?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateFeeHeadDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: ['fee', 'fine', 'concession', 'scholarship'] })
  @IsOptional()
  @IsIn(['fee', 'fine', 'concession', 'scholarship'])
  head_type?: string;

  @ApiPropertyOptional({ enum: ['academic', 'transport', 'hostel', 'other'] })
  @IsOptional()
  @IsIn(['academic', 'transport', 'hostel', 'other'])
  facility?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_refundable?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_optional?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  parent_head_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  head_group_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  bank_account_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  sort_order?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  custom_tag?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertFeesLookupValueDto {
  @ApiProperty({ enum: ['bank_name', 'payment_mode', 'receipt_purpose'] })
  @IsIn(['bank_name', 'payment_mode', 'receipt_purpose'])
  list_code!: 'bank_name' | 'payment_mode' | 'receipt_purpose';

  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  code?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  label!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  meta?: Record<string, any>;
}

export class CreateBankAccountDto {
  @ApiPropertyOptional()
  @IsOptional()
  bank_name_id?: string | number;

  @ApiProperty({ example: 'Principal Fee Collection Account' })
  @IsString()
  @IsNotEmpty()
  account_name!: string;

  @ApiProperty({ example: '309811223344' })
  @IsString()
  @IsNotEmpty()
  account_no!: string;

  @ApiProperty({ example: 'SBIN0004321' })
  @IsString()
  @IsNotEmpty()
  ifsc!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  branch?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  purpose?: string[];

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateBankAccountDto {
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
  @IsBoolean()
  is_active?: boolean;
}

export class CreateFeesNumberSeriesDto {
  @ApiProperty({ enum: ['fee_receipt', 'general_receipt', 'challan', 'other'] })
  @IsIn(['fee_receipt', 'general_receipt', 'challan', 'other'])
  purpose!: string;

  @ApiProperty({ example: 'Academic Fee Receipt Series 2026' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ example: 'ACA-26-' })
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
  academic_year_id?: string | number;

  @ApiPropertyOptional({ description: 'Optional facility bind: academic, transport, hostel, other, general, admission_form' })
  @IsOptional()
  @IsString()
  facility_bind?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateFeesNumberSeriesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  prefix?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  suffix?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  pad_to?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  facility_bind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

// ============================================================================
// 2. FEE STRUCTURES & STRUCTURE ITEMS
// ============================================================================

export class CreateFeeStructureDto {
  @ApiProperty()
  @IsNotEmpty()
  academic_year_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number;

  @ApiProperty({ example: 'B.Tech First Year General Merit 2026-27' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ example: 'general' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ default: 'INR' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  department_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  section_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  default_receipt_series_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  items?: Array<{
    fee_head_id: string | number;
    amount: string | number;
    due_on?: string;
    installment_no?: number;
  }>;
}

export class UpdateFeeStructureDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  academic_year_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  default_receipt_series_id?: string | number | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  department_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  section_ids?: Array<string | number>;
}

export class ConfigureFeeStructureItemsDto {
  @ApiProperty({ type: [Object] })
  @IsArray()
  items!: Array<{
    fee_head_id: string | number;
    amount: string | number;
    due_on?: string;
    installment_no?: number;
  }>;
}

export class AssignFeeStructureDto {
  @ApiPropertyOptional()
  @IsOptional()
  student_id?: string | number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  student_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  due_on?: string;
}

export class YearlyFeeIncreaseDto {
  @ApiProperty()
  @IsNotEmpty()
  target_academic_year_id!: string | number;

  @ApiProperty({ example: '10.00', description: 'Exact decimal percentage increase' })
  @IsNotEmpty()
  increase_pct!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  new_name?: string;
}

export class ImportFeeCsvDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional()
  @IsOptional()
  academic_year_id?: string | number;
}

// ============================================================================
// 3. QUICK COLLECT, PAYMENTS, CONCESSIONS, SCHOLARSHIPS, REFUNDS & CHALLANS
// ============================================================================

export class CreateConcessionDto {
  @ApiProperty()
  @IsNotEmpty()
  student_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  academic_year_id!: string | number;

  @ApiProperty({ enum: ['government', 'institution', 'other'] })
  @IsIn(['government', 'institution', 'other'])
  source!: 'government' | 'institution' | 'other';

  @ApiProperty({ example: 'Merit Tuition Waiver' })
  @IsString()
  @IsNotEmpty()
  scheme_name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  fee_head_id?: string | number;

  @ApiProperty({ example: '15000.00' })
  @IsNotEmpty()
  amount!: string | number;
}

export class CreateScholarshipAwardDto {
  @ApiProperty()
  @IsNotEmpty()
  student_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  scholarship_head_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  academic_year_id!: string | number;

  @ApiProperty({ example: '25000.00' })
  @IsNotEmpty()
  sanctioned_amount!: string | number;

  @ApiPropertyOptional({ example: '0.00' })
  @IsOptional()
  received_amount?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiPropertyOptional({ enum: ['applied', 'sanctioned', 'received', 'rejected'], default: 'sanctioned' })
  @IsOptional()
  @IsIn(['applied', 'sanctioned', 'received', 'rejected'])
  status?: string;
}

export class UpdateScholarshipAwardDto {
  @ApiPropertyOptional()
  @IsOptional()
  sanctioned_amount?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  received_amount?: string | number;

  @ApiPropertyOptional({ enum: ['applied', 'sanctioned', 'received', 'rejected'] })
  @IsOptional()
  @IsIn(['applied', 'sanctioned', 'received', 'rejected'])
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reference?: string;
}

export class CollectFeePaymentDto {
  @ApiProperty()
  @IsNotEmpty()
  student_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  invoice_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  installment_id?: string | number;

  @ApiProperty({ example: '40000.00' })
  @IsNotEmpty()
  amount!: string | number;

  @ApiProperty({ enum: ['cash', 'cheque', 'dd', 'card', 'upi', 'netbanking', 'emi', 'bank_transfer'] })
  @IsIn(['cash', 'cheque', 'dd', 'card', 'upi', 'netbanking', 'emi', 'bank_transfer'])
  mode!: string;

  @ApiPropertyOptional({ enum: ['academic', 'transport', 'hostel', 'other'], default: 'academic' })
  @IsOptional()
  @IsIn(['academic', 'transport', 'hostel', 'other'])
  facility?: string;

  @ApiPropertyOptional()
  @IsOptional()
  receipt_series_id?: string | number;

  @ApiPropertyOptional({ description: 'Custom receipt number (blocked for staff when restricted in General Configuration)' })
  @IsOptional()
  @IsString()
  receipt_no?: string;

  @ApiPropertyOptional({ description: 'Custom receipt date YYYY-MM-DD (blocked for staff when restricted)' })
  @IsOptional()
  @IsString()
  receipt_date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  payment_mode_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  bank_account_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  instrument_no?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  instrument_date?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  use_previous_excess?: boolean;

  @ApiPropertyOptional({ type: [Object], description: 'Cash denominations [{ face_value, count }]' })
  @IsOptional()
  @IsArray()
  denominations?: Array<{ face_value: string | number; count: number }>;
}

export class RefundFeePaymentDto {
  @ApiProperty()
  @IsNotEmpty()
  student_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  refund_of_id?: string | number;

  @ApiProperty({ example: '5000.00' })
  @IsNotEmpty()
  amount!: string | number;

  @ApiPropertyOptional({ enum: ['bank_transfer', 'cheque', 'dd', 'cash', 'upi'], default: 'bank_transfer' })
  @IsOptional()
  @IsIn(['bank_transfer', 'cheque', 'dd', 'cash', 'upi'])
  mode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  from_excess_wallet?: boolean;
}

export class CancelFeeReceiptDto {
  @ApiProperty({ example: 'Cheque dishonoured / duplicate entry' })
  @IsString()
  @IsNotEmpty()
  cancel_reason!: string;
}

export class UpdateFeeReceiptDto {
  @ApiPropertyOptional({ enum: ['cash', 'cheque', 'dd', 'card', 'upi', 'netbanking', 'emi', 'bank_transfer'] })
  @IsOptional()
  @IsIn(['cash', 'cheque', 'dd', 'card', 'upi', 'netbanking', 'emi', 'bank_transfer'])
  mode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  payment_mode_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  bank_account_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  instrument_no?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  instrument_date?: string;
}

export class ModifyStudentInvoiceDto {
  @ApiProperty({ type: [Object] })
  @IsArray()
  lines!: Array<{
    fee_head_id: string | number;
    amount: string | number;
    concession?: string | number;
  }>;
}

export class ModifyStudentGroupDto {
  @ApiProperty()
  @IsNotEmpty()
  section_id!: string | number;
}

export class CreateChallanDto {
  @ApiProperty()
  @IsNotEmpty()
  student_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  series_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  bank_account_id?: string | number;

  @ApiProperty({ example: '30000.00' })
  @IsNotEmpty()
  amount!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  lines?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  invoice_id?: string | number;
}

export class UpdateChallanDto {
  @ApiPropertyOptional()
  @IsOptional()
  bank_account_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bank_txn_ref?: string;

  @ApiPropertyOptional({ enum: ['generated', 'paid', 'verified', 'cancelled'] })
  @IsOptional()
  @IsIn(['generated', 'paid', 'verified', 'cancelled'])
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  paid_on?: string;
}

export class VerifyFeeChallanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bank_txn_ref?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  paid_on?: string;

  @ApiPropertyOptional({ enum: ['bank_transfer', 'dd', 'cheque', 'cash'], default: 'bank_transfer' })
  @IsOptional()
  @IsIn(['bank_transfer', 'dd', 'cheque', 'cash'])
  mode?: string;
}

// ============================================================================
// 4. INSTALMENTS, FINE RULES, GENERAL RECEIPTS, GATEWAY, REQUESTS, BALANCES, CATEGORY CHANGE
// ============================================================================

export class CreateInstallmentTemplateDto {
  @ApiProperty()
  @IsNotEmpty()
  academic_year_id!: string | number;

  @ApiProperty({ example: 'Two-Semester Academic Instalment Plan' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ enum: ['academic', 'transport', 'hostel', 'other'], default: 'academic' })
  @IsOptional()
  @IsIn(['academic', 'transport', 'hostel', 'other'])
  facility?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_headwise?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  lines?: Array<{
    seq: number;
    due_date: string;
    amount?: string | number;
    percent?: string | number;
    fee_head_id?: string | number;
  }>;
}

export class UpdateInstallmentTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: ['academic', 'transport', 'hostel', 'other'] })
  @IsOptional()
  @IsIn(['academic', 'transport', 'hostel', 'other'])
  facility?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_headwise?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  lines?: Array<{
    seq: number;
    due_date: string;
    amount?: string | number;
    percent?: string | number;
    fee_head_id?: string | number;
  }>;
}

export class BulkToggleTemplatesDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  template_ids!: Array<string | number>;

  @ApiProperty()
  @IsBoolean()
  is_active!: boolean;
}

export class AssignStudentInstallmentsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  student_ids!: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  invoice_id?: string | number;

  @ApiPropertyOptional({ enum: ['academic', 'transport', 'hostel', 'other'], default: 'academic' })
  @IsOptional()
  @IsIn(['academic', 'transport', 'hostel', 'other'])
  facility?: string;

  @ApiPropertyOptional({ enum: ['amount', 'percentage', 'semester', 'template'], default: 'template' })
  @IsOptional()
  @IsIn(['amount', 'percentage', 'semester', 'template'])
  mode?: 'amount' | 'percentage' | 'semester' | 'template';

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  round_off?: boolean;

  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  schedule?: Array<{
    seq: number;
    due_date: string;
    amount?: string | number;
    percent?: string | number;
    fee_head_id?: string | number;
  }>;
}

export class UpdateStudentInstallmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  due_date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  amount?: string | number;

  @ApiPropertyOptional({ enum: ['due', 'partly_paid', 'paid', 'waived'] })
  @IsOptional()
  @IsIn(['due', 'partly_paid', 'paid', 'waived'])
  status?: string;
}

export class BulkUpdateInstallmentDateDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  installment_ids!: Array<string | number>;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  due_date!: string;
}

export class CreateFineRuleDto {
  @ApiProperty()
  @IsNotEmpty()
  fine_head_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;

  @ApiProperty({ enum: ['flat', 'per_day', 'slab', 'date_range'] })
  @IsIn(['flat', 'per_day', 'slab', 'date_range'])
  kind!: 'flat' | 'per_day' | 'slab' | 'date_range';

  @ApiProperty()
  @IsObject()
  config!: Record<string, any>;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateFineRuleDto {
  @ApiPropertyOptional({ enum: ['flat', 'per_day', 'slab', 'date_range'] })
  @IsOptional()
  @IsIn(['flat', 'per_day', 'slab', 'date_range'])
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class AssignDateRangeStudentFineDto {
  @ApiProperty()
  @IsNotEmpty()
  student_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  fine_head_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  amount!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  from_date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  to_date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class SendInstallmentRemindersDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  installment_ids!: Array<string | number>;

  @ApiProperty({ enum: ['email', 'sms', 'app_notification'] })
  @IsIn(['email', 'sms', 'app_notification'])
  channel!: 'email' | 'sms' | 'app_notification';
}

export class CreateGeneralReceiptDto {
  @ApiPropertyOptional()
  @IsOptional()
  series_id?: string | number;

  @ApiProperty({ enum: ['student', 'employee', 'other'] })
  @IsIn(['student', 'employee', 'other'])
  payer_kind!: 'student' | 'employee' | 'other';

  @ApiPropertyOptional()
  @IsOptional()
  payer_person_id?: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  payer_name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  purpose_id?: string | number;

  @ApiProperty({ example: '500.00' })
  @IsNotEmpty()
  amount!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  payment_mode_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  received_on?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class UpdateGeneralReceiptDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  payer_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  purpose_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  amount?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  payment_mode_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  received_on?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class CreateRazorpayOrderDto {
  @ApiPropertyOptional()
  @IsOptional()
  student_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  invoice_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  installment_id?: string | number;

  @ApiPropertyOptional({ enum: ['academic', 'transport', 'hostel', 'other'], default: 'academic' })
  @IsOptional()
  @IsIn(['academic', 'transport', 'hostel', 'other'])
  facility?: string;

  @ApiPropertyOptional()
  @IsOptional()
  amount?: string | number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  use_previous_excess?: boolean;
}

export class VerifyRazorpayReturnDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  razorpay_order_id!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  razorpay_payment_id!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  razorpay_signature!: string;
}

export class CreatePaymentRequestDto {
  @ApiPropertyOptional()
  @IsOptional()
  student_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  installment_id?: string | number;

  @ApiProperty()
  @IsNotEmpty()
  amount!: string | number;

  @ApiProperty({ enum: ['neft', 'rtgs', 'dd', 'cheque', 'upi_offline'] })
  @IsIn(['neft', 'rtgs', 'dd', 'cheque', 'upi_offline'])
  mode!: 'neft' | 'rtgs' | 'dd' | 'cheque' | 'upi_offline';

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  reference_no!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  paid_on!: string;

  @ApiPropertyOptional()
  @IsOptional()
  file_id?: string | number;
}

export class DecidePaymentRequestDto {
  @ApiProperty({ enum: ['verified', 'rejected'] })
  @IsIn(['verified', 'rejected'])
  decision!: 'verified' | 'rejected';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remark?: string;
}

export class CreateOpeningBalanceDto {
  @ApiProperty()
  @IsNotEmpty()
  student_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  academic_year_id!: string | number;

  @ApiProperty({ enum: ['due', 'excess'] })
  @IsIn(['due', 'excess'])
  kind!: 'due' | 'excess';

  @ApiProperty()
  @IsNotEmpty()
  amount!: string | number;
}

export class CreateOptionalFeeOfferDto {
  @ApiProperty()
  @IsNotEmpty()
  academic_year_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  fee_head_id!: string | number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  program_ids?: Array<string | number>;

  @ApiProperty()
  @IsNotEmpty()
  amount!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  opens_on?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  closes_on?: string;
}

export class CreateFeeCategoryChangeDto {
  @ApiProperty()
  @IsNotEmpty()
  student_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  from_structure_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  to_structure_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class MigrateFeeCategoryChangeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remark?: string;
}

// ============================================================================
// 5. GENERAL CONFIGURATION, GATEWAYS, EMAIL RECIPIENTS, SCREEN GRANTS & PRINTS
// ============================================================================

export class UpdateFeesGeneralConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  display_fees_in_student_account?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enable_payment_gateway_in_student_account?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  display_general_receipt_in_student_account?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enable_neft_dd_in_student_account?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enable_student_modify_fee_amount?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  restrict_faculty_modify_receipt_no?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  restrict_faculty_modify_payment_date?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  display_excess_fee_in_student_account?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  display_cancelled_receipts_default?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  allowed_student_facilities?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allow_non_installment_student_payment?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enforce_sequential_installments?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  razorpay_webhook_secret_ref?: string;
}

export class UpdateGatewayConfigsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  default_gateway?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  gateways?: Record<string, any>;
}

export class UpdateFeeEmailRecipientsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  send_to_students?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  send_to_employees?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  subject_parameters?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  content_parameters?: string[];
}

export class UpsertFeesScreenGrantDto {
  @ApiPropertyOptional()
  @IsOptional()
  user_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  role_id?: string | number;

  @ApiProperty({ example: 'fees.quick_collect' })
  @IsString()
  @IsNotEmpty()
  screen!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  can_view?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  can_add?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  can_edit?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  can_delete?: boolean;
}

export class UpsertFeesDocumentTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty({ enum: ['fee_receipt', 'challan', 'general_receipt', 'other'] })
  @IsIn(['fee_receipt', 'challan', 'general_receipt', 'other'])
  kind!: 'fee_receipt' | 'challan' | 'general_receipt' | 'other';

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
  @IsString()
  custom_css?: string;

  @ApiPropertyOptional({ description: 'student | employee | external | fee_statement' })
  @IsOptional()
  @IsString()
  sub_kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_default?: boolean;
}

export class PrintFeesDocumentDto {
  @ApiProperty({
    enum: ['fee_receipt', 'bulk_fee_receipts', 'challan', 'general_receipt', 'fee_statement', 'fee_report'],
  })
  @IsIn(['fee_receipt', 'bulk_fee_receipts', 'challan', 'general_receipt', 'fee_statement', 'fee_report'])
  print_kind!: 'fee_receipt' | 'bulk_fee_receipts' | 'challan' | 'general_receipt' | 'fee_statement' | 'fee_report';

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  payment_id?: string | number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  payment_ids?: Array<string | number>;

  @ApiPropertyOptional({ enum: ['student', 'employee'], default: 'student' })
  @IsOptional()
  @IsIn(['student', 'employee'])
  copy_for?: 'student' | 'employee';

  @ApiPropertyOptional()
  @IsOptional()
  challan_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  general_receipt_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  student_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  report_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;
}
