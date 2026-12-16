'use client';

import React, { useState } from 'react';
import { Button, Badge } from '@campus-erp/ui';

interface Props {
  activeTab: string;
  dashboard: any;
  settings: any;
  structuresData: { data: any[]; total: number };
  selectedAyId: string;
  setSelectedAyId: (v: string) => void;
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  downloadCsv: (url: string, filename: string) => Promise<void>;
  printPdf: (payload: Record<string, any>) => Promise<void>;
  refreshAll: () => Promise<void>;
}

export function QuickCollectAndStructuresTabs({
  activeTab,
  dashboard,
  settings,
  structuresData,
  selectedAyId,
  setSelectedAyId,
  apiAction,
  downloadCsv,
  printPdf,
  refreshAll,
}: Props) {
  // Quick Collect state
  const [searchBy, setSearchBy] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<any>(null);
  const [collectFacility, setCollectFacility] = useState('academic');
  const [collectAmount, setCollectAmount] = useState('');
  const [collectMode, setCollectMode] = useState('upi');
  const [instrumentNo, setInstrumentNo] = useState('');
  const [instrumentDate, setInstrumentDate] = useState('');
  const [receiptDate, setReceiptDate] = useState('');
  const [usePreviousExcess, setUsePreviousExcess] = useState(false);
  const [denom500, setDenom500] = useState(0);
  const [denom200, setDenom200] = useState(0);
  const [denom100, setDenom100] = useState(0);

  // Quick Collect side actions
  const [assignStructId, setAssignStructId] = useState('');
  const [concessionScheme, setConcessionScheme] = useState('');
  const [concessionSource, setConcessionSource] = useState<'institution' | 'government' | 'other'>('institution');
  const [concessionAmount, setConcessionAmount] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [challanAmount, setChallanAmount] = useState('');
  const [newSectionId, setNewSectionId] = useState('');
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [betaLines, setBetaLines] = useState<Array<{ fee_head_id: string; fee_head_name: string; amount: string; concession: string }>>([]);

  // Fee Structure state
  const [structSearch, setStructSearch] = useState('');
  const [structCategoryFilter, setStructCategoryFilter] = useState('all');
  const [showEntries, setShowEntries] = useState(25);
  const [newStructName, setNewStructName] = useState('');
  const [newStructAyId, setNewStructAyId] = useState('');
  const [newStructProgramId, setNewStructProgramId] = useState('');
  const [newStructCategory, setNewStructCategory] = useState('general');
  const [newStructCurrency, setNewStructCurrency] = useState('INR');
  const [newStructHeadId, setNewStructHeadId] = useState('');
  const [newStructAmount, setNewStructAmount] = useState('45000.00');
  const [importCsvText, setImportCsvText] = useState('');
  const [increasePct, setIncreasePct] = useState('10.00');

  const runStudentSearch = async () => {
    const qs = new URLSearchParams({ search: searchQuery, search_by: searchBy }).toString();
    const res = await fetch(`/api/v1/fees/quick-collect/students?${qs}`, { credentials: 'include' });
    if (res.ok) {
      const json = await res.json();
      setSearchResults(json.data || []);
    }
  };

  const loadStudentProfile = async (studentId: string) => {
    const res = await fetch(`/api/v1/fees/quick-collect/students/${studentId}`, { credentials: 'include' });
    if (res.ok) {
      const profile = await res.json();
      setSelectedProfile(profile);
      setCollectAmount(profile.totals?.total_balance !== '0.00' ? profile.totals.total_balance : '5000.00');
      setChallanAmount(profile.totals?.total_balance !== '0.00' ? profile.totals.total_balance : '5000.00');
    }
  };

  // =========================================================================
  // TAB 1: DASHBOARD (V1 + V2)
  // =========================================================================
  if (activeTab === 'dashboard') {
    const k = dashboard?.kpis || {};
    return (
      <div className="space-y-6">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">Fees & Online Payment Overview</h2>
            <p className="text-xs text-[#5D676E]">
              Live demand, priority-allocated collections, excess wallet balances, concessions, scholarships and gateway settlements.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="fees-dash-ay" className="text-xs font-medium text-[#5D676E]">
              Academic Year
            </label>
            <select
              id="fees-dash-ay"
              value={selectedAyId}
              onChange={(e) => setSelectedAyId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm bg-white text-[#22272B]"
            >
              <option value="all">All Academic Years</option>
              {(settings?.academicYears || []).map((ay: any) => (
                <option key={ay.id} value={ay.id}>
                  {ay.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <div className="text-xs text-[#5D676E]">Total Fee Demand ({k.total_invoices || 0} Invoices)</div>
            <div className="text-xl font-bold text-[#22272B] mt-1">₹{k.total_invoiced || '0.00'}</div>
            <div className="text-xs text-[#5D676E] mt-1">Concessions: ₹{k.total_concessions || '0.00'}</div>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <div className="text-xs text-[#5D676E]">Net Collected ({k.active_receipt_count || 0} Active Receipts)</div>
            <div className="text-xl font-bold text-[#1F7A4D] mt-1">₹{k.net_collected || '0.00'}</div>
            <div className="text-xs text-[#5D676E] mt-1">
              Online Gateway: ₹{k.online_gateway_total || '0.00'} | Refunds: ₹{k.total_refunded || '0.00'}
            </div>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <div className="text-xs text-[#5D676E]">Pending Receivable Balance</div>
            <div className="text-xl font-bold text-[#B42318] mt-1">₹{k.pending_balance || '0.00'}</div>
            <div className="text-xs text-[#5D676E] mt-1">Due Instalments: {k.due_installments || 0}</div>
          </div>
          <div className="bg-[#FBF1DA] border border-[#E3A21A] rounded-lg p-4">
            <div className="text-xs font-medium text-[#22272B]">Student Excess Wallet & General Receipts</div>
            <div className="text-xl font-bold text-[#1E3A5F] mt-1">₹{k.net_excess_wallet || '0.00'}</div>
            <div className="text-xs text-[#5D676E] mt-1">General Receipts: ₹{k.general_receipt_total || '0.00'}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <h3 className="text-sm font-semibold text-[#22272B] mb-3">Facility-Wise Demand</h3>
            <div className="space-y-2">
              {(dashboard?.facilityBreakdown || []).length === 0 ? (
                <p className="text-xs text-[#5D676E]">No facility fee lines assigned yet.</p>
              ) : (
                (dashboard?.facilityBreakdown || []).map((f: any) => (
                  <div key={f.facility} className="flex items-center justify-between text-sm border-b border-[#F4F6F3] pb-1.5">
                    <span className="capitalize font-medium text-[#22272B]">{f.facility}</span>
                    <span className="font-semibold text-[#1E3A5F]">₹{f.net_assigned}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <h3 className="text-sm font-semibold text-[#22272B] mb-3">Payment Mode Distribution</h3>
            <div className="space-y-2">
              {(dashboard?.modeBreakdown || []).length === 0 ? (
                <p className="text-xs text-[#5D676E]">No payments collected yet.</p>
              ) : (
                (dashboard?.modeBreakdown || []).map((m: any) => (
                  <div key={m.mode} className="flex items-center justify-between text-sm border-b border-[#F4F6F3] pb-1.5">
                    <span className="uppercase text-xs font-semibold text-[#5D676E]">
                      {m.mode} ({m.receipt_count})
                    </span>
                    <span className="font-semibold text-[#1F7A4D]">₹{m.total_collected}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <h3 className="text-sm font-semibold text-[#22272B] mb-3">Action Queue & Scholarships</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#5D676E]">Pending Bank Challans</span>
                <Badge variant="attention">{k.pending_challans || 0}</Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5D676E]">Pending NEFT/DD Requests</span>
                <Badge variant="info">{k.pending_payment_requests || 0}</Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5D676E]">Category Migration Requests</span>
                <Badge variant="attention">{k.pending_category_changes || 0}</Badge>
              </div>
              <div className="flex justify-between pt-1 border-t border-[#D5DBD7]">
                <span className="text-[#5D676E]">Sanctioned Scholarships ({k.scholarship_awards || 0})</span>
                <span className="font-semibold text-[#1E3A5F]">₹{k.scholarship_sanctioned || '0.00'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 2: QUICK COLLECT & COLLECT (V1 + V2)
  // =========================================================================
  if (activeTab === 'quick_collect') {
    const cashDenomTotal = denom500 * 500 + denom200 * 200 + denom100 * 100;
    return (
      <div className="space-y-6">
        {/* Multi-Criteria Student Search */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <h2 className="text-base font-semibold text-[#22272B]">Quick Collect — Search Student</h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              aria-label="Search student by criteria"
              value={searchBy}
              onChange={(e) => setSearchBy(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-2 text-sm bg-white"
            >
              <option value="all">All Identifiers & Name</option>
              <option value="erp_id">Student ERP ID</option>
              <option value="admission_no">Admission Series & Number</option>
              <option value="grn">GRN Series & GRN Number</option>
              <option value="prn">PRN / University Number</option>
              <option value="first_name">Student First Name</option>
              <option value="last_name">Student Last Name</option>
              <option value="email">Student Email</option>
              <option value="phone">Student Contact Number</option>
            </select>
            <input
              type="text"
              placeholder="Enter ERP ID, Admission No, GRN, PRN, Name, Email or Mobile..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runStudentSearch()}
              className="sm:col-span-2 border border-[#D5DBD7] rounded px-3 py-2 text-sm"
            />
            <Button variant="primary" onClick={runStudentSearch}>
              Search Student
            </Button>
          </div>

          {searchResults.length > 0 && (
            <div className="overflow-x-auto border border-[#D5DBD7] rounded mt-3">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F6F3] text-[#5D676E]">
                  <tr>
                    <th className="p-2.5">Student</th>
                    <th className="p-2.5">Admission / ERP / GRN / PRN</th>
                    <th className="p-2.5">Programme & Group</th>
                    <th className="p-2.5">Paid / Total</th>
                    <th className="p-2.5">Balance</th>
                    <th className="p-2.5">Excess</th>
                    <th className="p-2.5">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {searchResults.map((stu) => (
                    <tr key={stu.id} className="border-t border-[#D5DBD7] hover:bg-[#F4F6F3]/60">
                      <td className="p-2.5 font-medium text-[#22272B]">
                        {stu.full_name}
                        <div className="text-[11px] text-[#5D676E]">{stu.phone || stu.email || ''}</div>
                      </td>
                      <td className="p-2.5">
                        {stu.admission_no || '-'} | ERP: {stu.erp_id || '-'} | GRN: {stu.grn_no || '-'} | PRN: {stu.prn || '-'}
                      </td>
                      <td className="p-2.5">
                        {stu.program_code || '-'} {stu.section_name ? `(${stu.section_name})` : ''}
                      </td>
                      <td className="p-2.5">
                        ₹{stu.total_paid} / ₹{stu.total_invoiced}
                      </td>
                      <td className="p-2.5 font-semibold text-[#B42318]">₹{stu.total_balance}</td>
                      <td className="p-2.5 font-semibold text-[#1F7A4D]">₹{stu.excess_wallet}</td>
                      <td className="p-2.5">
                        <Button variant="secondary" onClick={() => loadStudentProfile(stu.id)}>
                          Open Fee Entry
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Selected Student Fee Dashboard */}
        {selectedProfile && (
          <div className="space-y-4">
            {/* Updated V2 Highlight Banner for Total Balance & Excess */}
            <div className="bg-white border-2 border-[#1E3A5F] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-[#22272B]">{selectedProfile.student.full_name}</h3>
                  <Badge variant="info">{selectedProfile.student.admission_no || 'Registered'}</Badge>
                  {selectedProfile.student.payment_category_label && (
                    <Badge variant="neutral">{selectedProfile.student.payment_category_label}</Badge>
                  )}
                </div>
                <p className="text-xs text-[#5D676E] mt-0.5">
                  Programme: {selectedProfile.student.program_name || '-'} | Group: {selectedProfile.student.section_name || '-'} | GRN:{' '}
                  {selectedProfile.student.grn_no || '-'} | DOB: {selectedProfile.student.dob_ist || '-'}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <div className="bg-[#E6ECF3] px-3 py-2 rounded">
                  <div className="text-[11px] text-[#5D676E]">Paid / Assigned</div>
                  <div className="text-sm font-bold text-[#1E3A5F]">
                    ₹{selectedProfile.totals.total_paid} / ₹{selectedProfile.totals.total_assigned}
                  </div>
                </div>
                <div className="bg-[#FBF1DA] border border-[#E3A21A] px-3 py-2 rounded">
                  <div className="text-[11px] font-medium text-[#22272B]">Total Payable Balance</div>
                  <div className="text-base font-bold text-[#B42318]">₹{selectedProfile.totals.total_balance}</div>
                </div>
                <div className="bg-[#E5F3EB] px-3 py-2 rounded">
                  <div className="text-[11px] text-[#1F7A4D]">Total Excess Wallet</div>
                  <div className="text-base font-bold text-[#1F7A4D]">₹{selectedProfile.totals.total_excess_wallet}</div>
                </div>
              </div>
            </div>

            {/* Year-wise Summary + Quick Modify Actions */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
                <h4 className="text-sm font-semibold text-[#22272B]">Assign Structure / Modify Group</h4>
                <div className="flex gap-2">
                  <select
                    value={assignStructId}
                    onChange={(e) => setAssignStructId(e.target.value)}
                    className="flex-1 border border-[#D5DBD7] rounded px-2 py-1.5 text-xs bg-white"
                  >
                    <option value="">Select Fee Structure...</option>
                    {structuresData.data.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name} (₹{st.grand_total})
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      if (!assignStructId) return;
                      await apiAction(
                        `/api/v1/fees/structures/${assignStructId}/assign`,
                        'POST',
                        { student_id: selectedProfile.student.id },
                        'Fee structure assigned to student'
                      );
                      await loadStudentProfile(selectedProfile.student.id);
                    }}
                  >
                    Assign
                  </Button>
                </div>
                <div className="flex gap-2">
                  <select
                    value={newSectionId}
                    onChange={(e) => setNewSectionId(e.target.value)}
                    className="flex-1 border border-[#D5DBD7] rounded px-2 py-1.5 text-xs bg-white"
                  >
                    <option value="">Update Semester / Group...</option>
                    {(settings?.sections || []).map((sec: any) => (
                      <option key={sec.id} value={sec.id}>
                        {sec.program_code} - {sec.term_name} ({sec.name})
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      if (!newSectionId) return;
                      await apiAction(
                        `/api/v1/fees/quick-collect/students/${selectedProfile.student.id}/group`,
                        'PUT',
                        { section_id: newSectionId },
                        'Student admission group updated'
                      );
                      await loadStudentProfile(selectedProfile.student.id);
                    }}
                  >
                    Update Group
                  </Button>
                </div>
              </div>

              <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-2">
                <h4 className="text-sm font-semibold text-[#22272B]">Add Concession</h4>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={concessionSource}
                    onChange={(e) => setConcessionSource(e.target.value as any)}
                    className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs bg-white"
                  >
                    <option value="institution">Institution</option>
                    <option value="government">Government</option>
                    <option value="other">Other</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Amount (e.g. 5000.00)"
                    value={concessionAmount}
                    onChange={(e) => setConcessionAmount(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Scheme name (e.g. Merit Waiver)"
                    value={concessionScheme}
                    onChange={(e) => setConcessionScheme(e.target.value)}
                    className="flex-1 border border-[#D5DBD7] rounded px-2 py-1.5 text-xs"
                  />
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      const ayId = selectedProfile.invoices?.[0]?.academic_year_id || settings?.academicYears?.[0]?.id;
                      if (!ayId || !concessionAmount || !concessionScheme) return;
                      await apiAction(
                        '/api/v1/fees/concessions',
                        'POST',
                        {
                          student_id: selectedProfile.student.id,
                          academic_year_id: ayId,
                          source: concessionSource,
                          scheme_name: concessionScheme,
                          amount: concessionAmount,
                        },
                        'Concession applied to student fee account'
                      );
                      setConcessionAmount('');
                      setConcessionScheme('');
                      await loadStudentProfile(selectedProfile.student.id);
                    }}
                  >
                    Add Concession
                  </Button>
                </div>
              </div>

              <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-2">
                <h4 className="text-sm font-semibold text-[#22272B]">Generate Challan or Refund Excess</h4>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Challan Amount"
                    value={challanAmount}
                    onChange={(e) => setChallanAmount(e.target.value)}
                    className="flex-1 border border-[#D5DBD7] rounded px-2 py-1.5 text-xs"
                  />
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      if (!challanAmount) return;
                      await apiAction(
                        '/api/v1/fees/challans',
                        'POST',
                        {
                          student_id: selectedProfile.student.id,
                          amount: challanAmount,
                          bank_account_id: settings?.bankAccounts?.[0]?.id,
                        },
                        'Bank fee challan generated'
                      );
                      await loadStudentProfile(selectedProfile.student.id);
                    }}
                  >
                    Generate Challan
                  </Button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Refund Amount"
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                    className="flex-1 border border-[#D5DBD7] rounded px-2 py-1.5 text-xs"
                  />
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      if (!refundAmount) return;
                      await apiAction(
                        '/api/v1/fees/refund',
                        'POST',
                        { student_id: selectedProfile.student.id, amount: refundAmount, mode: 'bank_transfer' },
                        'Refund processed'
                      );
                      setRefundAmount('');
                      await loadStudentProfile(selectedProfile.student.id);
                    }}
                  >
                    Refund Payment
                  </Button>
                </div>
              </div>
            </div>

            {/* Collect Payment Form (with Scroll Lock Enhancement & Cash Denomination) */}
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-[#22272B]">
                  Fee Collect Entry (Head Priority Allocation + Overdue Fine Auto-Assessment)
                </h4>
                {selectedProfile.totals.pending_computed_fine !== '0.00' && (
                  <Badge variant="danger">Overdue Fine Due: ₹{selectedProfile.totals.pending_computed_fine}</Badge>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div>
                  <label className="block text-xs text-[#5D676E] mb-1">Facility</label>
                  <select
                    value={collectFacility}
                    onChange={(e) => setCollectFacility(e.target.value)}
                    className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
                  >
                    <option value="academic">Academic</option>
                    <option value="transport">Transport</option>
                    <option value="hostel">Hostel</option>
                    <option value="other">Other / All</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#5D676E] mb-1">Amount (INR) — Scroll Locked</label>
                  <input
                    type="number"
                    step="0.01"
                    value={collectAmount}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => setCollectAmount(e.target.value)}
                    className="w-full border-2 border-[#E3A21A] bg-[#FBF1DA]/40 font-semibold rounded px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5D676E] mb-1">Payment Mode</label>
                  <select
                    value={collectMode}
                    onChange={(e) => setCollectMode(e.target.value)}
                    className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
                  >
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">NEFT / RTGS / Transfer</option>
                    <option value="cheque">Cheque</option>
                    <option value="dd">Demand Draft (DD)</option>
                    <option value="card">Card</option>
                    <option value="netbanking">Netbanking</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#5D676E] mb-1">Receipt Date</label>
                  <input
                    type="date"
                    value={receiptDate}
                    onChange={(e) => setReceiptDate(e.target.value)}
                    className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5D676E] mb-1">Txn / Cheque / DD No (120 chars)</label>
                  <input
                    type="text"
                    maxLength={120}
                    placeholder="UTR / Cheque / DD No"
                    value={instrumentNo}
                    onChange={(e) => setInstrumentNo(e.target.value)}
                    className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5D676E] mb-1">Instrument Date</label>
                  <input
                    type="date"
                    value={instrumentDate}
                    onChange={(e) => setInstrumentDate(e.target.value)}
                    className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>

              {collectMode === 'cash' && (
                <div className="bg-[#F4F6F3] p-3 rounded border border-[#D5DBD7] flex flex-wrap items-center gap-4 text-xs">
                  <span className="font-semibold text-[#22272B]">Cash Denomination Entry:</span>
                  <label className="flex items-center gap-1">
                    ₹500 ×
                    <input
                      type="number"
                      min={0}
                      value={denom500}
                      onChange={(e) => setDenom500(Number(e.target.value) || 0)}
                      className="w-16 border border-[#D5DBD7] rounded px-1.5 py-1 bg-white"
                    />
                  </label>
                  <label className="flex items-center gap-1">
                    ₹200 ×
                    <input
                      type="number"
                      min={0}
                      value={denom200}
                      onChange={(e) => setDenom200(Number(e.target.value) || 0)}
                      className="w-16 border border-[#D5DBD7] rounded px-1.5 py-1 bg-white"
                    />
                  </label>
                  <label className="flex items-center gap-1">
                    ₹100 ×
                    <input
                      type="number"
                      min={0}
                      value={denom100}
                      onChange={(e) => setDenom100(Number(e.target.value) || 0)}
                      className="w-16 border border-[#D5DBD7] rounded px-1.5 py-1 bg-white"
                    />
                  </label>
                  <span className="font-semibold text-[#1E3A5F]">Denomination Total: ₹{cashDenomTotal}.00</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4">
                <label className="flex items-center gap-2 text-xs font-medium text-[#22272B]">
                  <input
                    type="checkbox"
                    checked={usePreviousExcess}
                    onChange={(e) => setUsePreviousExcess(e.target.checked)}
                  />
                  Use Previous Excess Wallet Balance (₹{selectedProfile.totals.total_excess_wallet})
                </label>
                <Button
                  variant="primary"
                  onClick={async () => {
                    const denominations =
                      collectMode === 'cash'
                        ? [
                            ...(denom500 > 0 ? [{ face_value: '500.00', count: denom500 }] : []),
                            ...(denom200 > 0 ? [{ face_value: '200.00', count: denom200 }] : []),
                            ...(denom100 > 0 ? [{ face_value: '100.00', count: denom100 }] : []),
                          ]
                        : undefined;
                    await apiAction(
                      '/api/v1/fees/collect',
                      'POST',
                      {
                        student_id: selectedProfile.student.id,
                        amount: collectAmount || '0.00',
                        mode: collectMode,
                        facility: collectFacility,
                        receipt_date: receiptDate || undefined,
                        instrument_no: instrumentNo || undefined,
                        instrument_date: instrumentDate || undefined,
                        use_previous_excess: usePreviousExcess,
                        denominations,
                      },
                      'Fee payment collected and receipt generated'
                    );
                    await loadStudentProfile(selectedProfile.student.id);
                    await refreshAll();
                  }}
                >
                  Collect Payment
                </Button>
              </div>
            </div>

            {/* Assigned Fee Invoices & Beta Modify Assigned Structure */}
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
              <h4 className="text-sm font-semibold text-[#22272B]">Assigned Fee Invoices & Head-Wise Priority Breakdown</h4>
              {(selectedProfile.invoices || []).length === 0 ? (
                <p className="text-xs text-[#5D676E]">No fee invoices assigned yet. Assign a fee structure above.</p>
              ) : (
                selectedProfile.invoices.map((inv: any) => (
                  <div key={inv.id} className="border border-[#D5DBD7] rounded p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-[#22272B]">{inv.invoice_no}</span> —{' '}
                        <span>{inv.structure_name || 'Assigned Fee Invoice'}</span> ({inv.academic_year_label})
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={inv.status === 'paid' ? 'success' : 'attention'}>{inv.status}</Badge>
                        <Button
                          variant="quiet"
                          onClick={() => {
                            setEditingInvoiceId(inv.id);
                            setBetaLines(
                              inv.lines.map((l: any) => ({
                                fee_head_id: l.fee_head_id,
                                fee_head_name: l.fee_head_name,
                                amount: l.amount,
                                concession: l.concession,
                              }))
                            );
                          }}
                        >
                          Modify Assigned Structure
                        </Button>
                      </div>
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F4F6F3] text-[#5D676E]">
                        <tr>
                          <th className="p-2">Priority</th>
                          <th className="p-2">Fee Head</th>
                          <th className="p-2">Facility</th>
                          <th className="p-2">Assigned</th>
                          <th className="p-2">Concession</th>
                          <th className="p-2">Paid</th>
                          <th className="p-2">Balance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inv.lines.map((l: any) => (
                          <tr key={l.id} className="border-t border-[#F4F6F3]">
                            <td className="p-2">{l.sort_order}</td>
                            <td className="p-2 font-medium">{l.fee_head_name}</td>
                            <td className="p-2 capitalize">{l.facility}</td>
                            <td className="p-2">₹{l.amount}</td>
                            <td className="p-2">₹{l.concession}</td>
                            <td className="p-2 text-[#1F7A4D]">₹{l.paid_amount}</td>
                            <td className="p-2 font-semibold text-[#B42318]">₹{l.balance}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {editingInvoiceId === inv.id && (
                      <div className="bg-[#F4F6F3] p-3 rounded space-y-2">
                        <div className="text-xs font-semibold text-[#1E3A5F]">Modify Assigned Fee Structure Lines</div>
                        {betaLines.map((bl, idx) => (
                          <div key={bl.fee_head_id + idx} className="flex items-center gap-2 text-xs">
                            <span className="w-44 font-medium">{bl.fee_head_name}</span>
                            <input
                              type="text"
                              value={bl.amount}
                              onChange={(e) => {
                                const copy = [...betaLines];
                                copy[idx].amount = e.target.value;
                                setBetaLines(copy);
                              }}
                              className="border border-[#D5DBD7] rounded px-2 py-1 bg-white w-28"
                            />
                          </div>
                        ))}
                        <div className="flex gap-2">
                          <Button
                            variant="primary"
                            onClick={async () => {
                              await apiAction(
                                `/api/v1/fees/quick-collect/invoices/${inv.id}/lines`,
                                'PUT',
                                { lines: betaLines },
                                'Assigned fee structure modified'
                              );
                              setEditingInvoiceId(null);
                              await loadStudentProfile(selectedProfile.student.id);
                            }}
                          >
                            Save Structure Lines
                          </Button>
                          <Button variant="quiet" onClick={() => setEditingInvoiceId(null)}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Fee Collect Receipts & Challan Tables */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
                <h4 className="text-sm font-semibold text-[#22272B] mb-2">Student Fee Receipts & Print History</h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F4F6F3] text-[#5D676E]">
                      <tr>
                        <th className="p-2">Receipt No</th>
                        <th className="p-2">Receipt Date & Time</th>
                        <th className="p-2">Amount</th>
                        <th className="p-2">Prints</th>
                        <th className="p-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(selectedProfile.receipts || []).map((r: any) => (
                        <tr key={r.id} className="border-t border-[#F4F6F3]">
                          <td className="p-2 font-medium">
                            {r.receipt_no} {r.is_cancelled && <Badge variant="danger">Cancelled</Badge>}
                          </td>
                          <td className="p-2">{r.receipt_datetime_ist}</td>
                          <td className="p-2 font-semibold">₹{r.amount}</td>
                          <td className="p-2">{r.print_count || 0}</td>
                          <td className="p-2 flex gap-1">
                            <Button
                              variant="quiet"
                              onClick={async () => {
                                await printPdf({ print_kind: 'fee_receipt', payment_id: r.id });
                                await loadStudentProfile(selectedProfile.student.id);
                              }}
                            >
                              Print
                            </Button>
                            {!r.is_cancelled && (
                              <Button
                                variant="quiet"
                                onClick={async () => {
                                  await apiAction(
                                    `/api/v1/fees/receipts/${r.id}/cancel`,
                                    'POST',
                                    { cancel_reason: 'Cancelled from Quick Collect' },
                                    `Cancelled receipt ${r.receipt_no} (number preserved)`
                                  );
                                  await loadStudentProfile(selectedProfile.student.id);
                                }}
                              >
                                Cancel
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
                <h4 className="text-sm font-semibold text-[#22272B] mb-2">Student Bank Challans</h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F4F6F3] text-[#5D676E]">
                      <tr>
                        <th className="p-2">Challan No</th>
                        <th className="p-2">Amount</th>
                        <th className="p-2">Status</th>
                        <th className="p-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(selectedProfile.challans || []).map((ch: any) => (
                        <tr key={ch.id} className="border-t border-[#F4F6F3]">
                          <td className="p-2 font-medium">{ch.challan_no}</td>
                          <td className="p-2">₹{ch.amount}</td>
                          <td className="p-2">
                            <Badge variant={ch.status === 'verified' ? 'success' : 'attention'}>{ch.status}</Badge>
                          </td>
                          <td className="p-2 flex gap-1">
                            <Button variant="quiet" onClick={() => printPdf({ print_kind: 'challan', challan_id: ch.id })}>
                              Print
                            </Button>
                            {ch.status !== 'verified' && (
                              <Button
                                variant="secondary"
                                onClick={async () => {
                                  await apiAction(
                                    `/api/v1/fees/challans/${ch.id}/verify`,
                                    'POST',
                                    { bank_txn_ref: `VERIFY-${ch.challan_no}` },
                                    'Challan verified and receipt generated'
                                  );
                                  await loadStudentProfile(selectedProfile.student.id);
                                }}
                              >
                                Verify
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
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // TAB 3: FEE STRUCTURE V1 & V2
  // =========================================================================
  const filteredStructures = structuresData.data
    .filter((s) => (structCategoryFilter === 'all' ? true : s.category === structCategoryFilter))
    .filter((s) => (structSearch.trim() ? s.name.toLowerCase().includes(structSearch.toLowerCase()) : true))
    .slice(0, showEntries);

  return (
    <div className="space-y-6">
      {/* Create Fee Structure */}
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#22272B]">Add & Import Fee Structures</h2>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => downloadCsv('/api/v1/fees/structures/import/template', 'fees_structure_template.csv')}
            >
              Download Import Template
            </Button>
            <Button
              variant="secondary"
              onClick={() => downloadCsv('/api/v1/fees/structures/export?raw=1', 'fee_structures_export.csv')}
            >
              Export Structures
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          <input
            type="text"
            placeholder="Structure Title (e.g. B.Tech Sem 1 Merit)"
            value={newStructName}
            onChange={(e) => setNewStructName(e.target.value)}
            className="sm:col-span-2 border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
          />
          <select
            value={newStructAyId || settings?.academicYears?.[0]?.id || ''}
            onChange={(e) => setNewStructAyId(e.target.value)}
            className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
          >
            {(settings?.academicYears || []).map((ay: any) => (
              <option key={ay.id} value={ay.id}>
                {ay.label}
              </option>
            ))}
          </select>
          <select
            value={newStructProgramId}
            onChange={(e) => setNewStructProgramId(e.target.value)}
            className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
          >
            <option value="">All Programmes / Multi-Group</option>
            {(settings?.programs || []).map((p: any) => (
              <option key={p.id} value={p.id}>
                {p.code} - {p.name}
              </option>
            ))}
          </select>
          <select
            value={newStructCurrency}
            onChange={(e) => setNewStructCurrency(e.target.value)}
            className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
          >
            <option value="INR">INR (₹)</option>
            <option value="USD">USD ($)</option>
          </select>
          <input
            type="text"
            placeholder="Category (general / management)"
            value={newStructCategory}
            onChange={(e) => setNewStructCategory(e.target.value)}
            className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={newStructHeadId || settings?.feeHeads?.[0]?.id || ''}
            onChange={(e) => setNewStructHeadId(e.target.value)}
            className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
          >
            {(settings?.feeHeads || [])
              .filter((h: any) => h.head_type === 'fee')
              .map((h: any) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.facility})
                </option>
              ))}
          </select>
          <input
            type="text"
            placeholder="Initial Head Amount"
            value={newStructAmount}
            onChange={(e) => setNewStructAmount(e.target.value)}
            className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm w-36"
          />
          <Button
            variant="primary"
            onClick={async () => {
              const ayId = newStructAyId || settings?.academicYears?.[0]?.id;
              const headId = newStructHeadId || settings?.feeHeads?.find((h: any) => h.head_type === 'fee')?.id;
              if (!newStructName || !ayId) return;
              await apiAction(
                '/api/v1/fees/structures',
                'POST',
                {
                  name: newStructName,
                  academic_year_id: ayId,
                  program_id: newStructProgramId || undefined,
                  category: newStructCategory,
                  currency: newStructCurrency,
                  items: headId ? [{ fee_head_id: headId, amount: newStructAmount }] : [],
                },
                'Fee structure created'
              );
              setNewStructName('');
              await refreshAll();
            }}
          >
            Add Fee Structure
          </Button>
        </div>

        <div className="pt-2 border-t border-[#F4F6F3] flex flex-wrap items-center gap-2">
          <input
            type="text"
            placeholder="Paste CSV rows to import Fee Structures..."
            value={importCsvText}
            onChange={(e) => setImportCsvText(e.target.value)}
            className="flex-1 border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
          />
          <Button
            variant="secondary"
            onClick={async () => {
              if (!importCsvText.trim()) return;
              await apiAction('/api/v1/fees/structures/import', 'POST', { csv: importCsvText }, 'Fee structures imported');
              setImportCsvText('');
              await refreshAll();
            }}
          >
            Import Fee Structure CSV
          </Button>
        </div>
      </div>

      {/* Fee Structures Table with Subtotal, Grand Total & Action Suite */}
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Title-wise search..."
              value={structSearch}
              onChange={(e) => setStructSearch(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
            />
            <select
              value={structCategoryFilter}
              onChange={(e) => setStructCategoryFilter(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
            >
              <option value="all">All Categories</option>
              <option value="general">General</option>
              <option value="management">Management</option>
              <option value="scholarship">Scholarship</option>
            </select>
            <select
              aria-label="Show entries"
              value={showEntries}
              onChange={(e) => setShowEntries(Number(e.target.value))}
              className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs bg-white"
            >
              <option value={10}>Show 10</option>
              <option value={25}>Show 25</option>
              <option value={50}>Show 50</option>
            </select>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span>Yearly Increase %:</span>
            <input
              type="text"
              value={increasePct}
              onChange={(e) => setIncreasePct(e.target.value)}
              className="w-16 border border-[#D5DBD7] rounded px-2 py-1"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F6F3] text-[#5D676E]">
              <tr>
                <th className="p-2.5">Fee Structure Title</th>
                <th className="p-2.5">Academic Year</th>
                <th className="p-2.5">Programme / Category</th>
                <th className="p-2.5">Currency</th>
                <th className="p-2.5">Subtotal</th>
                <th className="p-2.5">Grand Total</th>
                <th className="p-2.5">Assigned</th>
                <th className="p-2.5">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredStructures.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-[#5D676E]">
                    No fee structures found. Add a fee structure above or import from CSV.
                  </td>
                </tr>
              ) : (
                filteredStructures.map((st) => (
                  <tr key={st.id} className="border-t border-[#D5DBD7]">
                    <td className="p-2.5 font-semibold text-[#1E3A5F]">
                      {st.name}
                      <div className="text-[11px] text-[#5D676E] font-normal">
                        {(st.items || []).map((i: any) => `${i.fee_head_name}: ₹${i.amount}`).join(' • ')}
                      </div>
                    </td>
                    <td className="p-2.5">{st.academic_year_label}</td>
                    <td className="p-2.5">
                      {st.program_code || 'Multi-Dept'} / <Badge variant="neutral">{st.category || 'general'}</Badge>
                    </td>
                    <td className="p-2.5">{st.currency || 'INR'}</td>
                    <td className="p-2.5">₹{st.subtotal}</td>
                    <td className="p-2.5 font-bold text-[#22272B]">₹{st.grand_total}</td>
                    <td className="p-2.5">{st.assigned_students_count} students</td>
                    <td className="p-2.5 flex flex-wrap gap-1">
                      <Button
                        variant="secondary"
                        onClick={async () => {
                          await apiAction(
                            `/api/v1/fees/structures/${st.id}/assign-matching`,
                            'POST',
                            {},
                            `Assigned '${st.name}' to matching active students`
                          );
                          await refreshAll();
                        }}
                      >
                        Assign Matching
                      </Button>
                      <Button
                        variant="quiet"
                        onClick={async () => {
                          await apiAction(
                            `/api/v1/fees/structures/${st.id}/yearly-increase`,
                            'POST',
                            { target_academic_year_id: st.academic_year_id, increase_pct: increasePct },
                            `Cloned structure with +${increasePct}% yearly increase`
                          );
                          await refreshAll();
                        }}
                      >
                        +{increasePct}% Year Clone
                      </Button>
                      <Button
                        variant="quiet"
                        onClick={async () => {
                          await apiAction(`/api/v1/fees/structures/${st.id}/remove-assigned`, 'POST', {}, 'Removed unpaid assignments');
                          await refreshAll();
                        }}
                      >
                        Remove Assigned
                      </Button>
                      <Button
                        variant="quiet"
                        onClick={async () => {
                          await apiAction(`/api/v1/fees/structures/${st.id}`, 'DELETE', undefined, 'Fee structure deleted');
                          await refreshAll();
                        }}
                      >
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
