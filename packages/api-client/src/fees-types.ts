export interface FeesDashboardResponse {
  kpis: {
    total_invoices: number;
    total_invoiced: string;
    pending_balance: string;
    gross_collected: string;
    total_refunded: string;
    net_collected: string;
    active_receipt_count: number;
    cancelled_receipt_count: number;
    net_excess_wallet: string;
    total_concessions: string;
    scholarship_awards: number;
    scholarship_sanctioned: string;
    scholarship_received: string;
    due_installments: number;
    pending_challans: number;
    pending_payment_requests: number;
    pending_category_changes: number;
    general_receipt_total: string;
    online_gateway_total: string;
  };
  facilityBreakdown: Array<{ facility: string; net_assigned: string }>;
  modeBreakdown: Array<{ mode: string; receipt_count: number; total_collected: string }>;
}

export interface FeeStructureItemRecord {
  id: string;
  structure_id: string;
  fee_head_id: string;
  fee_head_name?: string;
  facility?: string;
  custom_tag?: string | null;
  amount: string;
  due_on?: string | null;
  installment_no?: number | null;
}

export interface FeeStructureRecord {
  id: string;
  academic_year_id: string;
  academic_year_label?: string;
  program_id?: string | null;
  program_code?: string | null;
  program_name?: string | null;
  name: string;
  category?: string | null;
  currency: string;
  items_count: number;
  subtotal: string;
  grand_total: string;
  assigned_students_count: number;
  items: FeeStructureItemRecord[];
}

export interface FeeReceiptRecord {
  id: string;
  receipt_no: string;
  student_id?: string | null;
  admission_no?: string | null;
  student_name?: string | null;
  amount: string;
  mode: string;
  facility: string;
  instrument_no?: string | null;
  instrument_date_ist?: string | null;
  receipt_date_ist?: string | null;
  receipt_datetime_ist?: string | null;
  is_cancelled: boolean;
  cancel_reason?: string | null;
  print_count: number;
}

export interface StudentFeesPortalResponse {
  fees_hidden_by_config: boolean;
  acting_as: 'student' | 'parent' | 'admin_preview';
  wards: Array<{ id: string; full_name: string; admission_no: string }>;
  general_config: Record<string, any>;
  academic_years?: Array<{ id: string; label: string; is_current: boolean }>;
  student?: Record<string, any>;
  totals?: {
    total_assigned: string;
    total_concession: string;
    total_paid: string;
    total_balance: string;
    total_excess_wallet: string;
    pending_computed_fine: string;
  };
  year_wise_summary?: Array<{
    academic_year_id: string;
    academic_year_label: string;
    total_amount: string;
    paid_amount: string;
    balance_amount: string;
  }>;
  facility_overview?: Array<{
    facility: string;
    payment_allowed: boolean;
    assigned_amount: string;
    paid_amount: string;
    balance_amount: string;
    installments: any[];
  }>;
  headwise_installments?: any[];
  invoices?: any[];
  receipts?: any[];
  general_receipts?: any[];
  optional_fee_offers?: any[];
  transaction_logs?: any[];
  payment_requests?: any[];
}
