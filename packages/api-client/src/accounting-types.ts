export interface AccountingDashboardResponse {
  kpis: {
    active_vendors: number;
    total_vendors: number;
    total_purchase_requests: number;
    open_purchase_requests: number;
    total_purchase_orders: number;
    pending_approval_pos: number;
    approved_pos: number;
    total_po_value: string;
    active_expenses: number;
    total_estimated_expenses: string;
    total_expense_bills: string;
    cash_in_total: string;
    cash_out_total: string;
    net_cash_balance: string;
    journal_entries_count: number;
    total_vendor_bills: string;
  };
  recentPurchaseOrders: Array<{
    id: string;
    po_no: string;
    vendor_name: string;
    total: string;
    status: string;
    ordered_on_ist?: string | null;
  }>;
}

export interface VendorRecord {
  id: string;
  name: string;
  gstin?: string | null;
  email?: string | null;
  phone?: string | null;
  pan?: string | null;
  vendor_type_id?: string | null;
  vendor_type_label?: string | null;
  is_supplier: boolean;
  is_manufacturer: boolean;
  is_active: boolean;
  po_count?: number;
}

export interface PurchaseOrderRecord {
  id: string;
  po_no: string;
  vendor_id: string;
  vendor_name: string;
  request_id?: string | null;
  quotation_id?: string | null;
  total: string;
  status: string;
  ordered_on_ist?: string | null;
  sent_at_ist?: string | null;
  payment_terms?: any;
  required_approval_levels?: number[];
}
