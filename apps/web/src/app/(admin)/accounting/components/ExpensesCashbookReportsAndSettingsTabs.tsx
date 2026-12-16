'use client';

import React, { useState, useEffect } from 'react';
import { Button, Badge } from '@campus-erp/ui';

interface Props {
  activeTab: string;
  settings: any;
  vendorsData: { data: any[] };
  expensesData: { data: any[]; estimation_summary: any };
  cashbookData: { data: any[]; balance_summary: any };
  journalData: { data: any[] };
  reportsCatalog: Array<{ code: string; title: string; description: string }>;
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  downloadCsv: (url: string, filename: string) => Promise<void>;
  printPdf: (payload: Record<string, any>) => Promise<void>;
  refreshAll: () => Promise<void>;
}

type AccountSettingsSubTab =
  | 'banks'
  | 'po_series_approvers'
  | 'po_templates'
  | 'categories_receipts';

export function ExpensesCashbookReportsAndSettingsTabs({
  activeTab,
  settings,
  vendorsData,
  expensesData,
  cashbookData,
  journalData,
  reportsCatalog,
  apiAction,
  downloadCsv,
  printPdf,
  refreshAll,
}: Props) {
  // Expenses & Bills state
  const [expTitle, setExpTitle] = useState('');
  const [expDeptId, setExpDeptId] = useState('');
  const [expEstAmount, setExpEstAmount] = useState('50000.00');
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [selectedExpIds, setSelectedExpIds] = useState<string[]>([]);
  const [activeBillExpenseId, setActiveBillExpenseId] = useState<string>('');
  const [billPayeeName, setBillPayeeName] = useState('');
  const [billVendorId, setBillVendorId] = useState('');
  const [billCategoryId, setBillCategoryId] = useState('');
  const [billNo, setBillNo] = useState('');
  const [billDate, setBillDate] = useState('2026-08-20');
  const [billAmount, setBillAmount] = useState('12500.00');
  const [billAttachmentName, setBillAttachmentName] = useState('invoice_scan.pdf');
  const [billImportCsv, setBillImportCsv] = useState('');
  const [attachmentPreview, setAttachmentPreview] = useState<string | null>(null);
  const [showJournalLedger, setShowJournalLedger] = useState(false);

  // Cashbook state
  const [cbDirection, setCbDirection] = useState<'in' | 'out'>('in');
  const [cbDate, setCbDate] = useState('2026-08-20');
  const [cbDeptId, setCbDeptId] = useState('');
  const [cbCatId, setCbCatId] = useState('');
  const [cbParty, setCbParty] = useState('');
  const [cbAmount, setCbAmount] = useState('15000.00');
  const [cbRemarks, setCbRemarks] = useState('');
  const [cbAttachmentName, setCbAttachmentName] = useState('voucher.pdf');
  const [editingCbId, setEditingCbId] = useState<string | null>(null);

  const [cbSearch, setCbSearch] = useState('');
  const [cbFilterDir, setCbFilterDir] = useState('all');
  const [cbFilterDept, setCbFilterDept] = useState('all');
  const [cbFromDate, setCbFromDate] = useState('');
  const [cbToDate, setCbToDate] = useState('');
  const [cbSortDir, setCbSortDir] = useState<'desc' | 'asc'>('desc');
  const [cbShowInactive, setCbShowInactive] = useState(false);

  // Reports state
  const [selectedReportCode, setSelectedReportCode] = useState('vendor_list');
  const [reportResult, setReportResult] = useState<any>(null);

  // Account Settings state
  const [settingsSubTab, setSettingsSubTab] = useState<AccountSettingsSubTab>('banks');
  const [selectedBankIds, setSelectedBankIds] = useState<string[]>([]);
  const [bankAccName, setBankAccName] = useState('');
  const [bankAccNo, setBankAccNo] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [bankBranch, setBankBranch] = useState('');

  const [poSeriesName, setPoSeriesName] = useState('');
  const [poSeriesPrefix, setPoSeriesPrefix] = useState('PO-26-');
  const [approverLevel, setApproverLevel] = useState(1);
  const [approverUserId, setApproverUserId] = useState('');

  const [poTmplId, setPoTmplId] = useState('');
  const [poTmplName, setPoTmplName] = useState('');
  const [poTmplBody, setPoTmplBody] = useState('');

  const [lookupKind, setLookupKind] = useState<'vendor_type' | 'bill_category' | 'cash_out_category'>('vendor_type');
  const [lookupLabel, setLookupLabel] = useState('');
  const [rcptSeriesName, setRcptSeriesName] = useState('');
  const [rcptSeriesPrefix, setRcptSeriesPrefix] = useState('CB-26-');

  const loadReport = async (code: string) => {
    const res = await fetch(`/api/v1/accounting/reports/${code}`, { credentials: 'include' });
    if (res.ok) setReportResult(await res.json());
  };

  useEffect(() => {
    if (activeTab === 'reports') {
      loadReport(selectedReportCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, selectedReportCode]);

  // =========================================================================
  // TAB 5: EXPENSES, EXPENSE BILLS & DOUBLE-ENTRY JOURNAL LEDGER
  // =========================================================================
  if (activeTab === 'expenses') {
    const sum = expensesData.estimation_summary || {};
    return (
      <div className="space-y-6" data-testid="accounting-expenses-panel">
        {/* Estimation vs Bills Subtotal Summary Banner */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <div className="text-xs text-[#5D676E]">Total Estimated Expenses</div>
            <div className="text-lg font-bold text-[#22272B]">₹{sum.total_estimated || '0.00'}</div>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <div className="text-xs text-[#5D676E]">Expenses & Bills Subtotal (Posted to Ledger)</div>
            <div className="text-lg font-bold text-[#1E3A5F]">₹{sum.total_bills_subtotal || '0.00'}</div>
          </div>
          <div className="bg-[#FBF1DA] border border-[#E3A21A] rounded-lg p-4">
            <div className="text-xs text-[#22272B]">Estimation Variance Remaining</div>
            <div className="text-lg font-bold text-[#1F7A4D]">₹{sum.net_variance || '0.00'}</div>
          </div>
        </div>

        {/* Add / Edit Expense + Bulk Import Expense Bills */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#22272B]">
              {editingExpenseId ? 'Edit Expense Details' : 'Add Expense & Bulk Import Bills'}
            </h2>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() =>
                  downloadCsv('/api/v1/accounting/expense-bills/import/template', 'expense_bills_template.csv')
                }
              >
                Download Bills Import Template
              </Button>
              <Button
                variant="secondary"
                onClick={() => downloadCsv('/api/v1/accounting/expenses/export?raw=1', 'expenses_bulk_export.csv')}
              >
                Export Expenses (In Bulk)
              </Button>
              <Button variant="quiet" onClick={() => setShowJournalLedger(!showJournalLedger)}>
                {showJournalLedger ? 'Hide Ledger Entries' : `View Posted Journal Entries (${journalData.data?.length || 0})`}
              </Button>
              {selectedExpIds.length > 0 && (
                <Button
                  variant="quiet"
                  onClick={async () => {
                    await apiAction(
                      '/api/v1/accounting/expenses/bulk-delete',
                      'POST',
                      { ids: selectedExpIds },
                      `Deleted ${selectedExpIds.length} expense(s)`
                    );
                    setSelectedExpIds([]);
                    await refreshAll();
                  }}
                >
                  Delete Selected ({selectedExpIds.length})
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="text"
              placeholder="Expense Title *"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
            />
            <select
              value={expDeptId}
              onChange={(e) => setExpDeptId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="">All / Central Department</option>
              {(settings?.departments || []).map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Estimated Amount (INR)"
              value={expEstAmount}
              onChange={(e) => setExpEstAmount(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
            />
            <Button
              variant="primary"
              onClick={async () => {
                if (!expTitle.trim()) return;
                const payload = {
                  title: expTitle,
                  department_id: expDeptId || null,
                  estimated_amount: expEstAmount,
                };
                if (editingExpenseId) {
                  await apiAction(`/api/v1/accounting/expenses/${editingExpenseId}`, 'PUT', payload, 'Expense updated');
                } else {
                  await apiAction('/api/v1/accounting/expenses', 'POST', payload, 'Expense created');
                }
                setEditingExpenseId(null);
                setExpTitle('');
                await refreshAll();
              }}
            >
              {editingExpenseId ? 'Save Expense' : 'Add Expense'}
            </Button>
          </div>

          {/* Bulk CSV/Excel Import Expense Bills */}
          <div className="pt-2 border-t border-[#F4F6F3] flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Paste CSV / Excel rows to bulk import Expense Bills (auto-posts Journal Entries)..."
              value={billImportCsv}
              onChange={(e) => setBillImportCsv(e.target.value)}
              className="flex-1 border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
            />
            <Button
              variant="secondary"
              onClick={async () => {
                if (!billImportCsv.trim()) return;
                await apiAction(
                  '/api/v1/accounting/expense-bills/import',
                  'POST',
                  { csv: billImportCsv },
                  'Expense bills imported & posted to double-entry ledger'
                );
                setBillImportCsv('');
                await refreshAll();
              }}
            >
              Import Expense Bills
            </Button>
          </div>
        </div>

        {/* Add Bill with Payee Details */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <h3 className="text-sm font-semibold text-[#22272B]">
            Add Bill with Payee Details (Posts Balanced Double-Entry Journal Entry to Ledger)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            <select
              value={activeBillExpenseId || expensesData.data?.[0]?.id || ''}
              onChange={(e) => setActiveBillExpenseId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs bg-white"
            >
              {(expensesData.data || []).map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Payee Name *"
              value={billPayeeName}
              onChange={(e) => setBillPayeeName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <select
              value={billVendorId}
              onChange={(e) => {
                setBillVendorId(e.target.value);
                const mv = vendorsData.data.find((v) => v.id === e.target.value);
                if (mv && !billPayeeName) setBillPayeeName(mv.name);
              }}
              className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs bg-white"
            >
              <option value="">Link Payee Vendor (Optional)</option>
              {vendorsData.data.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
            <select
              value={billCategoryId}
              onChange={(e) => setBillCategoryId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs bg-white"
            >
              <option value="">Bill Category</option>
              {(settings?.billCategories || []).map((bc: any) => (
                <option key={bc.id} value={bc.id}>
                  {bc.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Bill No"
              value={billNo}
              onChange={(e) => setBillNo(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <input
              type="date"
              value={billDate}
              onChange={(e) => setBillDate(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs"
            />
            <div className="flex gap-1">
              <input
                type="text"
                placeholder="Amount"
                value={billAmount}
                onChange={(e) => setBillAmount(e.target.value)}
                className="w-24 border border-[#D5DBD7] rounded px-2 py-1.5 text-xs"
              />
              <Button
                variant="primary"
                onClick={async () => {
                  const eid = activeBillExpenseId || expensesData.data?.[0]?.id;
                  if (!eid || !billPayeeName.trim()) return;
                  await apiAction(
                    `/api/v1/accounting/expenses/${eid}/bills`,
                    'POST',
                    {
                      payee_name: billPayeeName,
                      payee_vendor_id: billVendorId || null,
                      bill_category_id: billCategoryId || null,
                      bill_no: billNo || undefined,
                      bill_date: billDate,
                      amount: billAmount,
                      attachment_name: billAttachmentName || 'bill_attachment.pdf',
                    },
                    'Bill added & posted to double-entry ledger'
                  );
                  setBillPayeeName('');
                  setBillNo('');
                  await refreshAll();
                }}
              >
                Add Bill
              </Button>
            </div>
          </div>
        </div>

        {attachmentPreview && (
          <div className="bg-[#E6ECF3] border border-[#1E3A5F] rounded p-3 flex items-center justify-between text-xs">
            <span>{attachmentPreview}</span>
            <Button variant="quiet" onClick={() => setAttachmentPreview(null)}>
              Close Attachment
            </Button>
          </div>
        )}

        {/* Double-Entry Journal Entries Panel */}
        {showJournalLedger && (
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-2">
            <h3 className="text-sm font-semibold text-[#1E3A5F]">Double-Entry Ledger Journal Postings</h3>
            <div className="max-h-56 overflow-y-auto text-xs space-y-2">
              {(journalData.data || []).map((je: any) => (
                <div key={je.id} className="border border-[#D5DBD7] rounded p-2.5">
                  <div className="flex justify-between font-semibold">
                    <span>
                      JE #{je.id} — {je.narration} ({je.source_type})
                    </span>
                    <span className="text-[#5D676E]">{je.entry_date_ist}</span>
                  </div>
                  <div className="mt-1 text-[#5D676E]">
                    {(je.lines || [])
                      .map((l: any) => `${l.account_code} ${l.account_name}: Dr ₹${l.debit} / Cr ₹${l.credit}`)
                      .join(' • ')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Expenses List with Bills Subtotal */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          {(expensesData.data || []).map((ex) => (
            <div key={ex.id} className="border border-[#D5DBD7] rounded-lg p-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedExpIds.includes(ex.id)}
                    onChange={(e) =>
                      setSelectedExpIds(
                        e.target.checked
                          ? [...selectedExpIds, ex.id]
                          : selectedExpIds.filter((id) => id !== ex.id)
                      )
                    }
                  />
                  <span className="text-sm font-bold text-[#22272B]">{ex.title}</span>
                  <Badge variant="neutral">{ex.department_name || 'Central'}</Badge>
                  <Badge variant={ex.status === 'approved' ? 'success' : 'info'}>{ex.status}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span>
                    Estimated: <strong>₹{ex.estimated_amount}</strong> • Bills Subtotal:{' '}
                    <strong className="text-[#1E3A5F]">₹{ex.bills_subtotal}</strong> • Variance:{' '}
                    <strong className="text-[#1F7A4D]">₹{ex.estimation_variance}</strong>
                  </span>
                  <Button
                    variant="quiet"
                    onClick={() => {
                      setEditingExpenseId(ex.id);
                      setExpTitle(ex.title);
                      setExpDeptId(ex.department_id || '');
                      setExpEstAmount(ex.estimated_amount);
                    }}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="quiet"
                    onClick={async () => {
                      await apiAction(`/api/v1/accounting/expenses/${ex.id}`, 'DELETE', undefined, 'Expense deleted');
                      await refreshAll();
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </div>

              {(ex.bills || []).length > 0 && (
                <table className="w-full text-left border-t border-[#F4F6F3]">
                  <thead className="bg-[#F4F6F3] text-[#5D676E]">
                    <tr>
                      <th className="p-1.5">Bill No</th>
                      <th className="p-1.5">Date</th>
                      <th className="p-1.5">Payee Details</th>
                      <th className="p-1.5">Category</th>
                      <th className="p-1.5">Amount</th>
                      <th className="p-1.5">Journal Entry</th>
                      <th className="p-1.5">Attachment</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ex.bills.map((b: any) => (
                      <tr key={b.id} className="border-t border-[#F4F6F3]">
                        <td className="p-1.5 font-mono">{b.bill_no || '-'}</td>
                        <td className="p-1.5">{b.bill_date_ist}</td>
                        <td className="p-1.5 font-medium">
                          {b.payee_name} {b.vendor_name ? `(${b.vendor_name})` : ''}
                        </td>
                        <td className="p-1.5">{b.bill_category_label || '-'}</td>
                        <td className="p-1.5 font-semibold">₹{b.amount}</td>
                        <td className="p-1.5">
                          <Badge variant="success">JE #{b.journal_entry_id}</Badge>
                        </td>
                        <td className="p-1.5">
                          <Button
                            variant="quiet"
                            onClick={() =>
                              setAttachmentPreview(
                                `Bill Attachment: ${b.attachment_file_name || 'bill_attachment.pdf'} (Payee: ${b.payee_name}, ₹${b.amount})`
                              )
                            }
                          >
                            Open Attachment
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 6: CASHBOOK (Cash In/Out, Date Range & Dept Filters, Sort, Inactivate)
  // =========================================================================
  if (activeTab === 'cashbook') {
    const filteredCb = [...(cashbookData.data || [])]
      .filter((c) => (cbShowInactive ? true : c.is_active !== false))
      .filter((c) => (cbFilterDir === 'all' ? true : c.direction === cbFilterDir))
      .filter((c) => (cbFilterDept === 'all' ? true : String(c.department_id) === cbFilterDept))
      .filter((c) => (cbFromDate ? String(c.entry_date).slice(0, 10) >= cbFromDate : true))
      .filter((c) => (cbToDate ? String(c.entry_date).slice(0, 10) <= cbToDate : true))
      .filter((c) =>
        cbSearch.trim()
          ? (c.party || '').toLowerCase().includes(cbSearch.toLowerCase()) ||
            (c.receipt_no || '').toLowerCase().includes(cbSearch.toLowerCase()) ||
            (c.remarks || '').toLowerCase().includes(cbSearch.toLowerCase())
          : true
      )
      .sort((a, b) => {
        const cmp = String(a.entry_date).localeCompare(String(b.entry_date));
        return cbSortDir === 'asc' ? cmp : -cmp;
      });

    const bal = cashbookData.balance_summary || {};

    return (
      <div className="space-y-6" data-testid="accounting-cashbook-panel">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <div className="text-xs text-[#5D676E]">Active Cash In</div>
            <div className="text-lg font-bold text-[#1F7A4D]">₹{bal.total_cash_in || '0.00'}</div>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <div className="text-xs text-[#5D676E]">Active Cash Out</div>
            <div className="text-lg font-bold text-[#B42318]">₹{bal.total_cash_out || '0.00'}</div>
          </div>
          <div className="bg-[#FBF1DA] border border-[#E3A21A] rounded-lg p-4">
            <div className="text-xs text-[#22272B]">Net Cashbook Balance</div>
            <div className="text-lg font-bold text-[#1E3A5F]">₹{bal.net_balance || '0.00'}</div>
          </div>
        </div>

        {/* Add / Edit Cash In or Cash Out */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#22272B]">
              {editingCbId ? 'Edit Cash In / Cash Out Data' : 'Add Cash In / Add Cash Out'}
            </h2>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => downloadCsv('/api/v1/accounting/cashbook/export?raw=1', 'cashbook_register.csv')}
              >
                Export Cashbook Data
              </Button>
              <Button variant="primary" onClick={() => printPdf({ print_kind: 'cashbook_register' })}>
                Print Cashbook Data
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-7 gap-2">
            <select
              value={cbDirection}
              onChange={(e) => setCbDirection(e.target.value as any)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white font-semibold"
            >
              <option value="in">Add Cash In (+)</option>
              <option value="out">Add Cash Out (-)</option>
            </select>
            <input
              type="date"
              value={cbDate}
              onChange={(e) => setCbDate(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <select
              value={cbDeptId}
              onChange={(e) => setCbDeptId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="">Department (All)</option>
              {(settings?.departments || []).map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              value={cbCatId}
              onChange={(e) => setCbCatId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="">Cash-Out Category</option>
              {(settings?.cashOutCategories || []).map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Party / Payee Name"
              value={cbParty}
              onChange={(e) => setCbParty(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Amount (INR)"
              value={cbAmount}
              onChange={(e) => setCbAmount(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <Button
              variant="primary"
              onClick={async () => {
                const payload = {
                  direction: cbDirection,
                  entry_date: cbDate,
                  department_id: cbDeptId || null,
                  category_id: cbCatId || null,
                  party: cbParty || 'General Cash Desk',
                  amount: cbAmount,
                  remarks: cbRemarks || undefined,
                  attachment_name: cbAttachmentName || 'cash_voucher.pdf',
                };
                if (editingCbId) {
                  await apiAction(`/api/v1/accounting/cashbook/${editingCbId}`, 'PUT', payload, 'Cashbook entry updated');
                } else {
                  await apiAction('/api/v1/accounting/cashbook', 'POST', payload, `Recorded Cash ${cbDirection.toUpperCase()}`);
                }
                setEditingCbId(null);
                setCbParty('');
                setCbRemarks('');
                await refreshAll();
              }}
            >
              {editingCbId ? 'Update Entry' : cbDirection === 'in' ? 'Save Cash In' : 'Save Cash Out'}
            </Button>
          </div>
        </div>

        {/* Date Range, Department, Search & Date Sort Filters */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <input
              type="text"
              placeholder="Search Cash In/Out party, receipt, remarks..."
              value={cbSearch}
              onChange={(e) => setCbSearch(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <select
              value={cbFilterDir}
              onChange={(e) => setCbFilterDir(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">Cash In & Cash Out</option>
              <option value="in">Cash In Only</option>
              <option value="out">Cash Out Only</option>
            </select>
            <select
              value={cbFilterDept}
              onChange={(e) => setCbFilterDept(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">All Departments</option>
              {(settings?.departments || []).map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              title="From Date"
              value={cbFromDate}
              onChange={(e) => setCbFromDate(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <input
              type="date"
              title="To Date"
              value={cbToDate}
              onChange={(e) => setCbToDate(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <Button
              variant="secondary"
              onClick={() => setCbSortDir(cbSortDir === 'desc' ? 'asc' : 'desc')}
            >
              Sort Date: {cbSortDir === 'desc' ? 'Newest First' : 'Oldest First'}
            </Button>
          </div>

          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={cbShowInactive}
              onChange={(e) => setCbShowInactive(e.target.checked)}
            />
            Include Inactivated Cashbook Entries
          </label>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  <th className="p-2">Receipt No</th>
                  <th className="p-2">Date</th>
                  <th className="p-2">Type</th>
                  <th className="p-2">Department / Category</th>
                  <th className="p-2">Party</th>
                  <th className="p-2">Amount</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCb.map((c) => (
                  <tr key={c.id} className="border-t border-[#D5DBD7]">
                    <td className="p-2 font-semibold">{c.receipt_no}</td>
                    <td className="p-2">{c.entry_date_ist}</td>
                    <td className="p-2">
                      <Badge variant={c.direction === 'in' ? 'success' : 'danger'}>
                        {c.direction === 'in' ? 'Cash In' : 'Cash Out'}
                      </Badge>
                    </td>
                    <td className="p-2">
                      {c.department_name || 'Central'} {c.category_label ? `• ${c.category_label}` : ''}
                    </td>
                    <td className="p-2 font-medium">{c.party || '-'}</td>
                    <td className="p-2 font-semibold">₹{c.amount}</td>
                    <td className="p-2">
                      <Badge variant={c.is_active ? 'info' : 'neutral'}>
                        {c.is_active ? 'Active' : `Inactive (${c.inactivated_reason || ''})`}
                      </Badge>
                    </td>
                    <td className="p-2 flex flex-wrap gap-1">
                      <Button
                        variant="quiet"
                        onClick={() => printPdf({ print_kind: 'cashbook_receipt', cashbook_id: c.id })}
                      >
                        View Receipt
                      </Button>
                      <Button
                        variant="quiet"
                        onClick={() =>
                          setAttachmentPreview(
                            `Cashbook Attachment: ${c.attachment_file_name || 'voucher.pdf'} (${c.receipt_no})`
                          )
                        }
                      >
                        View Attachment
                      </Button>
                      <Button
                        variant="quiet"
                        onClick={() => {
                          setEditingCbId(c.id);
                          setCbDirection(c.direction);
                          setCbParty(c.party || '');
                          setCbAmount(c.amount);
                        }}
                      >
                        Edit
                      </Button>
                      {c.is_active && (
                        <Button
                          variant="quiet"
                          onClick={async () => {
                            await apiAction(
                              `/api/v1/accounting/cashbook/${c.id}/inactivate`,
                              'POST',
                              { inactivated_reason: 'Inactivated by accounts officer' },
                              'Cashbook entry inactivated'
                            );
                            await refreshAll();
                          }}
                        >
                          Inactivate
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 7: REPORTS (5 ACCOUNTING REPORTS)
  // =========================================================================
  if (activeTab === 'reports') {
    return (
      <div className="space-y-6" data-testid="accounting-reports-panel">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select Accounting Report"
              value={selectedReportCode}
              onChange={(e) => setSelectedReportCode(e.target.value)}
              className="border-2 border-[#1E3A5F] rounded px-3 py-1.5 text-xs font-semibold bg-white"
            >
              {reportsCatalog.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={() =>
                downloadCsv(
                  `/api/v1/accounting/reports/${selectedReportCode}/export?raw=1`,
                  `${selectedReportCode}.csv`
                )
              }
            >
              Export Report CSV
            </Button>
            <Button
              variant="primary"
              onClick={() =>
                printPdf({ print_kind: 'accounting_report', report_code: selectedReportCode })
              }
            >
              Print Report PDF
            </Button>
          </div>
        </div>

        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <h3 className="text-sm font-semibold text-[#22272B]">
            {reportResult?.report?.title} ({reportResult?.total_rows || 0} rows)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  {(reportResult?.columns || []).map((col: string) => (
                    <th key={col} className="p-2.5 capitalize">
                      {col.replace(/_/g, ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(reportResult?.rows || []).map((row: any, idx: number) => (
                  <tr key={idx} className="border-t border-[#D5DBD7]">
                    {(reportResult?.columns || []).map((col: string) => (
                      <td key={col} className="p-2.5">
                        {String(row[col] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 8: ACCOUNT SETTING & SETTING
  // =========================================================================
  return (
    <div className="space-y-6" data-testid="accounting-settings-panel">
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-3 flex flex-wrap gap-1.5">
        {(
          [
            { id: 'banks', label: 'Bank Accounts & Fees Bank Sync' },
            { id: 'po_series_approvers', label: 'PO Series & Multi-Level PO Approvers' },
            { id: 'po_templates', label: 'PO Templates & Parameters' },
            { id: 'categories_receipts', label: 'Vendor Types, Bill/Cash-Out Categories & Receipt Series' },
          ] as Array<{ id: AccountSettingsSubTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSettingsSubTab(t.id)}
            className={`px-3 py-1.5 rounded text-xs font-medium ${
              settingsSubTab === t.id ? 'bg-[#1E3A5F] text-white' : 'bg-[#F4F6F3] text-[#22272B]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. Bank Accounts + Update with Fees Bank Account Details + Bulk Delete */}
      {settingsSubTab === 'banks' && (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#22272B]">Accounting Bank Account Details</h3>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={async () => {
                  await apiAction(
                    '/api/v1/accounting/settings/bank-accounts/sync-from-fees',
                    'POST',
                    {},
                    'Synced bank accounts from Fees module'
                  );
                  await refreshAll();
                }}
              >
                Update with Fees Bank Account Details
              </Button>
              {selectedBankIds.length > 0 && (
                <Button
                  variant="quiet"
                  onClick={async () => {
                    await apiAction(
                      '/api/v1/accounting/settings/bank-accounts/bulk-delete',
                      'POST',
                      { ids: selectedBankIds },
                      'Deactivated selected bank accounts'
                    );
                    setSelectedBankIds([]);
                    await refreshAll();
                  }}
                >
                  Delete Bank Accounts (In Bulk)
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input
              type="text"
              placeholder="Account Holder Name *"
              value={bankAccName}
              onChange={(e) => setBankAccName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Account Number *"
              value={bankAccNo}
              onChange={(e) => setBankAccNo(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="IFSC Code *"
              value={bankIfsc}
              onChange={(e) => setBankIfsc(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Branch"
              value={bankBranch}
              onChange={(e) => setBankBranch(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <Button
              variant="primary"
              onClick={async () => {
                if (!bankAccName || !bankAccNo || !bankIfsc) return;
                await apiAction(
                  '/api/v1/accounting/settings/bank-accounts',
                  'POST',
                  { account_name: bankAccName, account_no: bankAccNo, ifsc: bankIfsc, branch: bankBranch },
                  'Bank account added'
                );
                setBankAccName('');
                setBankAccNo('');
                setBankIfsc('');
                await refreshAll();
              }}
            >
              Add Bank Account
            </Button>
          </div>

          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F6F3] text-[#5D676E]">
              <tr>
                <th className="p-2">
                  <input
                    type="checkbox"
                    onChange={(e) =>
                      setSelectedBankIds(
                        e.target.checked ? (settings?.bankAccounts || []).map((b: any) => b.id) : []
                      )
                    }
                  />
                </th>
                <th className="p-2">Account Name</th>
                <th className="p-2">Account No / IFSC</th>
                <th className="p-2">Purpose</th>
                <th className="p-2">Status</th>
                <th className="p-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {(settings?.bankAccounts || []).map((b: any) => (
                <tr key={b.id} className="border-t border-[#D5DBD7]">
                  <td className="p-2">
                    <input
                      type="checkbox"
                      checked={selectedBankIds.includes(b.id)}
                      onChange={(e) =>
                        setSelectedBankIds(
                          e.target.checked
                            ? [...selectedBankIds, b.id]
                            : selectedBankIds.filter((id) => id !== b.id)
                        )
                      }
                    />
                  </td>
                  <td className="p-2 font-semibold">{b.account_name}</td>
                  <td className="p-2 font-mono">
                    {b.account_no} ({b.ifsc})
                  </td>
                  <td className="p-2">{(b.purpose || []).join(', ')}</td>
                  <td className="p-2">
                    <Badge variant={b.is_active ? 'success' : 'neutral'}>{b.is_active ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  <td className="p-2">
                    <Button
                      variant="quiet"
                      onClick={async () => {
                        await apiAction(`/api/v1/accounting/settings/bank-accounts/${b.id}`, 'DELETE', undefined, 'Bank account deactivated');
                        await refreshAll();
                      }}
                    >
                      Delete
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 2. PO Series & Multi-Level PO Approvers */}
      {settingsSubTab === 'po_series_approvers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#22272B]">Purchase Order Series</h3>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="PO Series Name"
                value={poSeriesName}
                onChange={(e) => setPoSeriesName(e.target.value)}
                className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="Prefix (e.g. PO-26-)"
                value={poSeriesPrefix}
                onChange={(e) => setPoSeriesPrefix(e.target.value)}
                className="w-32 border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <Button
                variant="primary"
                onClick={async () => {
                  if (!poSeriesName.trim()) return;
                  await apiAction(
                    '/api/v1/accounting/settings/series',
                    'POST',
                    { purpose: 'purchase_order', name: poSeriesName, prefix: poSeriesPrefix },
                    'PO series saved'
                  );
                  setPoSeriesName('');
                  await refreshAll();
                }}
              >
                Add PO Series
              </Button>
            </div>
            {(settings?.poSeries || []).map((s: any) => (
              <div key={s.id} className="flex items-center justify-between border-b border-[#F4F6F3] py-1.5 text-xs">
                <span>
                  <strong>{s.name}</strong> ({s.prefix}#{s.next_number})
                </span>
                <Button
                  variant="quiet"
                  onClick={async () => {
                    await apiAction(`/api/v1/accounting/settings/series/${s.id}`, 'DELETE', undefined, 'PO series deactivated');
                    await refreshAll();
                  }}
                >
                  Delete
                </Button>
              </div>
            ))}
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#22272B]">
              Multi-Level Purchase Order Approvers (Every Level Required Before PO Send)
            </h3>
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                value={approverLevel}
                onChange={(e) => setApproverLevel(Number(e.target.value) || 1)}
                className="w-20 border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <select
                value={approverUserId || settings?.staffUsers?.[0]?.id || ''}
                onChange={(e) => setApproverUserId(e.target.value)}
                className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
              >
                {(settings?.staffUsers || []).map((u: any) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} ({u.username})
                  </option>
                ))}
              </select>
              <Button
                variant="primary"
                onClick={async () => {
                  const uid = approverUserId || settings?.staffUsers?.[0]?.id;
                  if (!uid) return;
                  await apiAction(
                    '/api/v1/accounting/settings/po-approvers',
                    'POST',
                    { level: approverLevel, approver_user_id: uid },
                    `Added Level ${approverLevel} PO Approver`
                  );
                  await refreshAll();
                }}
              >
                Add Approver
              </Button>
            </div>
            {(settings?.poApprovers || []).map((a: any) => (
              <div key={a.id} className="flex items-center justify-between border-b border-[#F4F6F3] py-1.5 text-xs">
                <span>
                  <Badge variant="info">Level {a.level}</Badge> {a.approver_name || a.approver_role_name}
                </span>
                <Button
                  variant="quiet"
                  onClick={async () => {
                    await apiAction(`/api/v1/accounting/settings/po-approvers/${a.id}`, 'DELETE', undefined, 'Approver removed');
                    await refreshAll();
                  }}
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Purchase Order Templates & New Parameters */}
      {settingsSubTab === 'po_templates' && (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <h3 className="text-sm font-semibold text-[#22272B]">
            Purchase Order (PO) Template Designer & New Parameters
          </h3>
          <div className="flex flex-wrap gap-1.5 text-[11px] text-[#1E3A5F]">
            {[
              '{{po_no}}',
              '{{ordered_on}}',
              '{{vendor_name}}',
              '{{vendor_gstin}}',
              '{{vendor_pan}}',
              '{{vendor_contact}}',
              '{{department_name}}',
              '{{request_no}}',
              '{{lines_table_html}}',
              '{{grand_total}}',
              '{{installment_payment_terms_html}}',
              '{{approval_chain_html}}',
            ].map((p) => (
              <span key={p} className="bg-[#E6ECF3] px-2 py-0.5 rounded font-mono">
                {p}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={poTmplId}
              onChange={(e) => {
                setPoTmplId(e.target.value);
                const found = (settings?.documentTemplates || []).find((t: any) => t.id === e.target.value);
                if (found) {
                  setPoTmplName(found.name);
                  setPoTmplBody(found.body_html || '');
                }
              }}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="">+ Add New Purchase Order Template</option>
              {(settings?.documentTemplates || []).map((t: any) => (
                <option key={t.id} value={t.id}>
                  [{t.kind}] {t.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="PO Template Name"
              value={poTmplName}
              onChange={(e) => setPoTmplName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
          </div>
          <textarea
            rows={4}
            placeholder="PO HTML Template including {{installment_payment_terms_html}}..."
            value={poTmplBody}
            onChange={(e) => setPoTmplBody(e.target.value)}
            className="w-full border border-[#D5DBD7] rounded p-2 text-xs font-mono"
          />
          <Button
            variant="primary"
            onClick={async () => {
              if (!poTmplName.trim()) return;
              await apiAction(
                '/api/v1/accounting/settings/templates',
                'POST',
                { id: poTmplId || undefined, kind: 'purchase_order', name: poTmplName, body_html: poTmplBody },
                'PO template saved'
              );
              await refreshAll();
            }}
          >
            Save PO Template
          </Button>
        </div>
      )}

      {/* 4. Vendor Types, Bill Categories, Cash-Out Categories & Receipt Series */}
      {settingsSubTab === 'categories_receipts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#22272B]">
                Vendor Types, Bill Categories & Cash-Out Categories
              </h3>
              <div className="flex gap-1">
                <Button
                  variant="secondary"
                  onClick={() =>
                    downloadCsv('/api/v1/accounting/settings/cash-out-categories/export?raw=1', 'cash_out_categories.csv')
                  }
                >
                  Export Cash-Out
                </Button>
                <Button variant="quiet" onClick={() => printPdf({ print_kind: 'cash_out_categories' })}>
                  Print Cash-Out
                </Button>
              </div>
            </div>

            <div className="flex gap-2">
              <select
                value={lookupKind}
                onChange={(e) => setLookupKind(e.target.value as any)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="vendor_type">Vendor Type</option>
                <option value="bill_category">Bill Category</option>
                <option value="cash_out_category">Cash Out Category</option>
              </select>
              <input
                type="text"
                placeholder="Category Label..."
                value={lookupLabel}
                onChange={(e) => setLookupLabel(e.target.value)}
                className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <Button
                variant="primary"
                onClick={async () => {
                  if (!lookupLabel.trim()) return;
                  await apiAction(
                    '/api/v1/accounting/settings/lookups',
                    'POST',
                    { list_code: lookupKind, label: lookupLabel },
                    'Category added'
                  );
                  setLookupLabel('');
                  await refreshAll();
                }}
              >
                Add
              </Button>
            </div>

            <div className="space-y-1 text-xs max-h-56 overflow-y-auto">
              {[
                ...(settings?.vendorTypes || []),
                ...(settings?.billCategories || []),
                ...(settings?.cashOutCategories || []),
              ].map((lv: any) => (
                <div key={lv.id} className="flex items-center justify-between border-b border-[#F4F6F3] py-1">
                  <span>
                    <Badge variant="neutral">{lv.list_code}</Badge> {lv.label}
                  </span>
                  <Button
                    variant="quiet"
                    onClick={async () => {
                      await apiAction(`/api/v1/accounting/settings/lookups/${lv.id}`, 'DELETE', undefined, 'Category deleted');
                      await refreshAll();
                    }}
                  >
                    Delete
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#22272B]">Accounting Receipt Series & Receipt Design</h3>
              <div className="flex gap-1">
                <Button
                  variant="secondary"
                  onClick={() =>
                    downloadCsv('/api/v1/accounting/settings/receipt-series/export?raw=1', 'receipt_series.csv')
                  }
                >
                  Export Series
                </Button>
                <Button variant="quiet" onClick={() => printPdf({ print_kind: 'receipt_series_list' })}>
                  Print Series
                </Button>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Receipt Series Name"
                value={rcptSeriesName}
                onChange={(e) => setRcptSeriesName(e.target.value)}
                className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="Prefix (CB-26-)"
                value={rcptSeriesPrefix}
                onChange={(e) => setRcptSeriesPrefix(e.target.value)}
                className="w-28 border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <Button
                variant="primary"
                onClick={async () => {
                  if (!rcptSeriesName.trim()) return;
                  await apiAction(
                    '/api/v1/accounting/settings/series',
                    'POST',
                    { purpose: 'accounting_receipt', name: rcptSeriesName, prefix: rcptSeriesPrefix },
                    'Receipt series saved'
                  );
                  setRcptSeriesName('');
                  await refreshAll();
                }}
              >
                Add Series
              </Button>
            </div>

            <div className="space-y-1 text-xs">
              {(settings?.receiptSeries || []).map((s: any) => (
                <div key={s.id} className="flex items-center justify-between border-b border-[#F4F6F3] py-1.5">
                  <span>
                    <strong>{s.name}</strong> — {s.prefix}#{s.next_number}
                  </span>
                  <Badge variant={s.is_active ? 'success' : 'neutral'}>{s.is_active ? 'Active' : 'Inactive'}</Badge>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
