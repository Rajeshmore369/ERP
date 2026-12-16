'use client';

import React, { useState } from 'react';
import { Button, Badge } from '@campus-erp/ui';

interface Props {
  activeTab: string;
  settings: any;
  structuresData: { data: any[] };
  installmentsData: { data: any[]; templates: any[]; fineRules: any[]; fines: any[]; notifications: any };
  challansData: { data: any[] };
  receiptsData: { data: any[] };
  generalReceiptsData: { data: any[] };
  onlineTxData: { data: any[] };
  paymentRequestsData: { data: any[] };
  openingBalancesData: { data: any[] };
  categoryChangesData: { data: any[] };
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  downloadCsv: (url: string, filename: string) => Promise<void>;
  printPdf: (payload: Record<string, any>) => Promise<void>;
  refreshAll: () => Promise<void>;
}

export function InstalmentsReceiptsAndOpsTabs({
  activeTab,
  settings,
  structuresData,
  installmentsData,
  challansData,
  receiptsData,
  generalReceiptsData,
  onlineTxData,
  paymentRequestsData,
  openingBalancesData,
  categoryChangesData,
  apiAction,
  downloadCsv,
  printPdf,
  refreshAll,
}: Props) {
  // Instalments state
  const [instFacility, setInstFacility] = useState<'academic' | 'transport' | 'hostel' | 'other'>('academic');
  const [instSearch, setInstSearch] = useState('');
  const [selectedInstIds, setSelectedInstIds] = useState<string[]>([]);
  const [targetStudentId, setTargetStudentId] = useState('');
  const [instAssignMode, setInstAssignMode] = useState<'amount' | 'percentage' | 'semester'>('percentage');
  const [instVal1, setInstVal1] = useState('50');
  const [instDue1, setInstDue1] = useState('2026-08-15');
  const [instVal2, setInstVal2] = useState('50');
  const [instDue2, setInstDue2] = useState('2026-12-15');
  const [bulkDueDate, setBulkDueDate] = useState('2026-11-30');
  const [showNotifHistory, setShowNotifHistory] = useState(false);

  // Fine rule & date-range fine state
  const [fineHeadId, setFineHeadId] = useState('');
  const [fineKind, setFineKind] = useState<'flat' | 'per_day' | 'slab' | 'date_range'>('per_day');
  const [fineAmount, setFineAmount] = useState('50.00');
  const [dateRangeFineReason, setDateRangeFineReason] = useState('Late semester registration fine');

  // Headwise template state
  const [tmplSearch, setTmplSearch] = useState('');
  const [newTmplName, setNewTmplName] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');

  // Challan & Receipt filters/imports
  const [filterText, setFilterText] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showEntries, setShowEntries] = useState(25);
  const [csvImportInput, setCsvImportInput] = useState('');
  const [selectedReceiptIds, setSelectedReceiptIds] = useState<string[]>([]);
  const [showInactiveGeneral, setShowInactiveGeneral] = useState(false);

  // General receipt form
  const [genPayerKind, setGenPayerKind] = useState<'student' | 'employee' | 'other'>('student');
  const [genPayerName, setGenPayerName] = useState('');
  const [genPurposeName, setGenPurposeName] = useState('');
  const [genPurposeId, setGenPurposeId] = useState('');
  const [genAmount, setGenAmount] = useState('500.00');
  const [genDate, setGenDate] = useState('');

  // Opening balance & Category change state
  const [obKind, setObKind] = useState<'due' | 'excess'>('due');
  const [obAmount, setObAmount] = useState('10000.00');
  const [fromStructId, setFromStructId] = useState('');
  const [toStructId, setToStructId] = useState('');
  const [catReason, setCatReason] = useState('Merit to Scholarship Category Upgrade');

  // =========================================================================
  // TAB 4: FEES INSTALMENTS V1 & V2 (Academic / Transport / Hostel / Other)
  // =========================================================================
  if (activeTab === 'instalments') {
    const rows = (installmentsData.data || [])
      .filter((r) => r.facility === instFacility)
      .filter((r) =>
        instSearch.trim()
          ? (r.student_name || '').toLowerCase().includes(instSearch.toLowerCase()) ||
            (r.admission_no || '').toLowerCase().includes(instSearch.toLowerCase())
          : true
      )
      .slice(0, showEntries);

    const distinctStudentIds = Array.from(
      new Set(
        rows
          .filter((r) => selectedInstIds.includes(r.id))
          .map((r) => String(r.student_id))
      )
    );

    return (
      <div className="space-y-6">
        {/* Facility Sub-Tabs */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(['academic', 'transport', 'hostel', 'other'] as const).map((fac) => (
                <button
                  key={fac}
                  type="button"
                  onClick={() => {
                    setInstFacility(fac);
                    setSelectedInstIds([]);
                  }}
                  className={`px-3.5 py-1.5 rounded text-xs font-semibold capitalize transition-colors ${
                    instFacility === fac
                      ? 'bg-[#23362F] text-white'
                      : 'bg-[#F4F6F3] text-[#22272B] hover:bg-[#D5DBD7]'
                  }`}
                >
                  {fac} Instalment
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() =>
                  downloadCsv(
                    `/api/v1/fees/installments/export?facility=${instFacility}&raw=1`,
                    `${instFacility}_instalments.csv`
                  )
                }
              >
                Export {instFacility} Instalments
              </Button>
              <Button variant="quiet" onClick={() => setShowNotifHistory(!showNotifHistory)}>
                {showNotifHistory ? 'Hide Notification History' : 'View Notification History'}
              </Button>
            </div>
          </div>

          {/* Assign Instalments in Amount / Percentage / Semester with Round-Off */}
          <div className="grid grid-cols-1 md:grid-cols-6 gap-2 pt-2 border-t border-[#F4F6F3]">
            <input
              type="text"
              placeholder="Student ID (e.g. 1)"
              value={targetStudentId}
              onChange={(e) => setTargetStudentId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <select
              value={instAssignMode}
              onChange={(e) => setInstAssignMode(e.target.value as any)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="percentage">Add in Percentage (Round-Off)</option>
              <option value="amount">Add in Exact Amount (INR)</option>
              <option value="semester">Add Semester Instalment (50/50)</option>
            </select>
            <input
              type="text"
              placeholder={instAssignMode === 'amount' ? 'Inst 1 INR' : 'Inst 1 %'}
              value={instVal1}
              onChange={(e) => setInstVal1(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <input
              type="date"
              value={instDue1}
              onChange={(e) => setInstDue1(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder={instAssignMode === 'amount' ? 'Inst 2 INR' : 'Inst 2 %'}
              value={instVal2}
              onChange={(e) => setInstVal2(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <Button
              variant="primary"
              onClick={async () => {
                const sids = targetStudentId ? [targetStudentId] : distinctStudentIds;
                if (sids.length === 0) return;
                const schedule =
                  instAssignMode === 'semester'
                    ? undefined
                    : [
                        {
                          seq: 1,
                          due_date: instDue1,
                          ...(instAssignMode === 'amount' ? { amount: instVal1 } : { percent: instVal1 }),
                        },
                        {
                          seq: 2,
                          due_date: instDue2,
                          ...(instAssignMode === 'amount' ? { amount: instVal2 } : { percent: instVal2 }),
                        },
                      ];
                await apiAction(
                  '/api/v1/fees/installments/assign',
                  'POST',
                  {
                    student_ids: sids,
                    facility: instFacility,
                    mode: instAssignMode,
                    round_off: true,
                    schedule,
                  },
                  `Assigned ${instFacility} instalments with round-off`
                );
                await refreshAll();
              }}
            >
              Assign Instalments
            </Button>
          </div>

          {/* Fine Rule & Date-Range Fine Assignment */}
          <div className="bg-[#F4F6F3] p-3 rounded flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[#22272B]">Instalment Fine Rules & Date-Range Fine:</span>
            <select
              value={fineHeadId || settings?.feeHeads?.find((h: any) => h.head_type === 'fine')?.id || ''}
              onChange={(e) => setFineHeadId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2 py-1 bg-white"
            >
              {(settings?.feeHeads || [])
                .filter((h: any) => h.head_type === 'fine')
                .map((h: any) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
            </select>
            <select
              value={fineKind}
              onChange={(e) => setFineKind(e.target.value as any)}
              className="border border-[#D5DBD7] rounded px-2 py-1 bg-white"
            >
              <option value="per_day">Per Day Fine</option>
              <option value="flat">Flat Fine</option>
              <option value="slab">Day Slab Fine</option>
              <option value="date_range">Date Range Fine</option>
            </select>
            <input
              type="text"
              value={fineAmount}
              onChange={(e) => setFineAmount(e.target.value)}
              placeholder="Amount"
              className="w-24 border border-[#D5DBD7] rounded px-2 py-1 bg-white"
            />
            <Button
              variant="secondary"
              onClick={async () => {
                const fh = fineHeadId || settings?.feeHeads?.find((h: any) => h.head_type === 'fine')?.id;
                if (!fh) return;
                await apiAction(
                  '/api/v1/fees/fine-rules',
                  'POST',
                  {
                    fine_head_id: fh,
                    kind: fineKind,
                    config: { amount: fineAmount, per_day_amount: fineAmount, grace_days: 0 },
                  },
                  'Instalment fine rule saved'
                );
                await refreshAll();
              }}
            >
              Add Fine Rule
            </Button>
            {targetStudentId && (
              <Button
                variant="secondary"
                onClick={async () => {
                  const fh = fineHeadId || settings?.feeHeads?.find((h: any) => h.head_type === 'fine')?.id;
                  if (!fh) return;
                  await apiAction(
                    '/api/v1/fees/fines/assign',
                    'POST',
                    {
                      student_id: targetStudentId,
                      fine_head_id: fh,
                      amount: fineAmount,
                      from_date: instDue1,
                      to_date: instDue2,
                      reason: dateRangeFineReason,
                    },
                    'Date-range fine assigned to student'
                  );
                  await refreshAll();
                }}
              >
                Assign Date-Range Fine to Student
              </Button>
            )}
          </div>
        </div>

        {/* Notification History Panel */}
        {showNotifHistory && (
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-2">
            <h3 className="text-sm font-semibold text-[#22272B]">Instalment Reminder & App Notification History</h3>
            <div className="max-h-48 overflow-y-auto text-xs space-y-1">
              {(installmentsData.notifications?.messages || []).map((m: any) => (
                <div key={`m-${m.id}`} className="border-b border-[#F4F6F3] py-1 flex justify-between">
                  <span>
                    <Badge variant="info">{m.channel}</Badge> {m.to_address} — {m.body}
                  </span>
                  <span className="text-[#5D676E]">{m.sent_at_ist}</span>
                </div>
              ))}
              {(installmentsData.notifications?.app_notifications || []).map((n: any) => (
                <div key={`n-${n.id}`} className="border-b border-[#F4F6F3] py-1 flex justify-between">
                  <span>
                    <Badge variant="success">App</Badge> {n.title} — {n.body}
                  </span>
                  <span className="text-[#5D676E]">{n.created_at_ist}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Instalment Table & Bulk Actions */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Search student name or admission no..."
                value={instSearch}
                onChange={(e) => setInstSearch(e.target.value)}
                className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
              />
              <Button variant="quiet" onClick={() => setInstSearch('')}>
                Clear Filters
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={bulkDueDate}
                onChange={(e) => setBulkDueDate(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2 py-1 text-xs"
              />
              <Button
                variant="secondary"
                onClick={async () => {
                  if (selectedInstIds.length === 0) return;
                  await apiAction(
                    '/api/v1/fees/installments/bulk-due-date',
                    'POST',
                    { installment_ids: selectedInstIds, due_date: bulkDueDate },
                    'Updated due date for selected instalments'
                  );
                  await refreshAll();
                }}
              >
                Update Due Date
              </Button>
              <Button
                variant="secondary"
                onClick={async () => {
                  if (distinctStudentIds.length === 0) return;
                  await apiAction(
                    '/api/v1/fees/installments/recalculate',
                    'POST',
                    { student_ids: distinctStudentIds, facility: instFacility },
                    'Recalculated instalment amounts'
                  );
                  await refreshAll();
                }}
              >
                Recalculate
              </Button>
              <Button
                variant="secondary"
                onClick={async () => {
                  if (selectedInstIds.length === 0) return;
                  await apiAction(
                    '/api/v1/fees/installments/reminders',
                    'POST',
                    { installment_ids: selectedInstIds, channel: 'email' },
                    'Email reminders sent'
                  );
                  await refreshAll();
                }}
              >
                Send Email
              </Button>
              <Button
                variant="secondary"
                onClick={async () => {
                  if (selectedInstIds.length === 0) return;
                  await apiAction(
                    '/api/v1/fees/installments/reminders',
                    'POST',
                    { installment_ids: selectedInstIds, channel: 'app_notification' },
                    'App notifications dispatched'
                  );
                  await refreshAll();
                }}
              >
                Send App Notification
              </Button>
              <Button
                variant="quiet"
                onClick={async () => {
                  if (distinctStudentIds.length === 0) return;
                  await apiAction(
                    '/api/v1/fees/installments/delete-all',
                    'POST',
                    { student_ids: distinctStudentIds, facility: instFacility },
                    'Deleted unpaid instalments for selected students'
                  );
                  setSelectedInstIds([]);
                  await refreshAll();
                }}
              >
                Delete All Selected
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  <th className="p-2">
                    <input
                      type="checkbox"
                      onChange={(e) =>
                        setSelectedInstIds(e.target.checked ? rows.map((r) => r.id) : [])
                      }
                    />
                  </th>
                  <th className="p-2">Student</th>
                  <th className="p-2">Seq / Head</th>
                  <th className="p-2">Due Date</th>
                  <th className="p-2">Amount</th>
                  <th className="p-2">Paid</th>
                  <th className="p-2">Balance</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-6 text-center text-[#5D676E]">
                      No {instFacility} instalments assigned yet.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.id} className="border-t border-[#D5DBD7]">
                      <td className="p-2">
                        <input
                          type="checkbox"
                          checked={selectedInstIds.includes(r.id)}
                          onChange={(e) =>
                            setSelectedInstIds(
                              e.target.checked
                                ? [...selectedInstIds, r.id]
                                : selectedInstIds.filter((id) => id !== r.id)
                            )
                          }
                        />
                      </td>
                      <td className="p-2 font-medium">
                        {r.student_name} ({r.admission_no || `#${r.student_id}`})
                      </td>
                      <td className="p-2">
                        #{r.seq} {r.fee_head_name ? `— ${r.fee_head_name}` : ''}
                      </td>
                      <td className="p-2">{r.due_date_ist}</td>
                      <td className="p-2">₹{r.amount}</td>
                      <td className="p-2 text-[#1F7A4D]">₹{r.paid_amount}</td>
                      <td className="p-2 font-semibold text-[#B42318]">₹{r.balance}</td>
                      <td className="p-2">
                        <Badge variant={r.status === 'paid' ? 'success' : 'attention'}>{r.status}</Badge>
                      </td>
                      <td className="p-2">
                        <Button
                          variant="quiet"
                          onClick={async () => {
                            await apiAction(`/api/v1/fees/installments/${r.id}`, 'DELETE', undefined, 'Instalment deleted');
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

  // =========================================================================
  // TAB 5: HEADWISE INSTALMENT V2
  // =========================================================================
  if (activeTab === 'headwise_instalment') {
    const headwiseTemplates = (installmentsData.templates || []).filter((t) =>
      tmplSearch.trim() ? t.name.toLowerCase().includes(tmplSearch.toLowerCase()) : true
    );
    const headwiseRows = (installmentsData.data || []).filter((r) => r.fee_head_id !== null);

    return (
      <div className="space-y-6">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <h2 className="text-base font-semibold text-[#22272B]">Head-wise Instalment Templates & Bulk Assignment</h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="New Head-wise Template Title..."
              value={newTmplName}
              onChange={(e) => setNewTmplName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs w-64"
            />
            <Button
              variant="primary"
              onClick={async () => {
                const ayId = settings?.academicYears?.[0]?.id;
                const fh = settings?.feeHeads?.find((h: any) => h.head_type === 'fee')?.id;
                if (!newTmplName || !ayId) return;
                await apiAction(
                  '/api/v1/fees/installment-templates',
                  'POST',
                  {
                    academic_year_id: ayId,
                    name: newTmplName,
                    facility: 'academic',
                    is_headwise: true,
                    lines: [
                      { seq: 1, due_date: '2026-08-15', percent: '50.000', fee_head_id: fh },
                      { seq: 2, due_date: '2026-12-15', percent: '50.000', fee_head_id: fh },
                    ],
                  },
                  'Head-wise instalment template created'
                );
                setNewTmplName('');
                await refreshAll();
              }}
            >
              Create Head-wise Template
            </Button>

            <input
              type="text"
              placeholder="Search by Template Title..."
              value={tmplSearch}
              onChange={(e) => setTmplSearch(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs ml-auto"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F4F6F3]">
            <select
              value={selectedTemplateId}
              onChange={(e) => setSelectedTemplateId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="">Select Instalment Template...</option>
              {headwiseTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.is_headwise ? 'Head-wise' : t.facility}) — {t.assigned_students_count} students
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Student IDs (comma separated)"
              value={targetStudentId}
              onChange={(e) => setTargetStudentId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <Button
              variant="secondary"
              onClick={async () => {
                if (!selectedTemplateId || !targetStudentId) return;
                const sids = targetStudentId.split(',').map((s) => s.trim()).filter(Boolean);
                await apiAction(
                  '/api/v1/fees/installments/assign',
                  'POST',
                  { student_ids: sids, template_id: selectedTemplateId, mode: 'template' },
                  'Assigned head-wise template to selected students'
                );
                await refreshAll();
              }}
            >
              Bulk Assign Template
            </Button>
          </div>
        </div>

        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
          <h3 className="text-sm font-semibold text-[#22272B] mb-2">Assigned Head-wise Instalments ({headwiseRows.length})</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  <th className="p-2">Student</th>
                  <th className="p-2">Template</th>
                  <th className="p-2">Fee Head</th>
                  <th className="p-2">Due Date</th>
                  <th className="p-2">Amount</th>
                  <th className="p-2">Balance</th>
                  <th className="p-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {headwiseRows.map((r) => (
                  <tr key={r.id} className="border-t border-[#D5DBD7]">
                    <td className="p-2 font-medium">{r.student_name}</td>
                    <td className="p-2">{r.template_name || '-'}</td>
                    <td className="p-2 font-medium text-[#1E3A5F]">{r.fee_head_name}</td>
                    <td className="p-2">{r.due_date_ist}</td>
                    <td className="p-2">₹{r.amount}</td>
                    <td className="p-2 font-semibold text-[#B42318]">₹{r.balance}</td>
                    <td className="p-2">
                      <Badge variant={r.status === 'paid' ? 'success' : 'attention'}>{r.status}</Badge>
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
  // TAB 6: CHALLANS V1 & V2
  // =========================================================================
  if (activeTab === 'challans') {
    const rows = (challansData.data || [])
      .filter((c) => (statusFilter === 'all' ? true : c.status === statusFilter))
      .filter((c) =>
        filterText.trim()
          ? (c.challan_no || '').toLowerCase().includes(filterText.toLowerCase()) ||
            (c.student_name || '').toLowerCase().includes(filterText.toLowerCase()) ||
            (c.bank_txn_ref || '').toLowerCase().includes(filterText.toLowerCase())
          : true
      )
      .slice(0, showEntries);

    return (
      <div className="space-y-6">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#22272B]">Bank Fee Challans & Bulk Sheet Import</h2>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => downloadCsv('/api/v1/fees/challans/import/template', 'fees_challan_template.csv')}
              >
                Download Challan Template
              </Button>
              <Button
                variant="secondary"
                onClick={() => downloadCsv('/api/v1/fees/challans/export?raw=1', 'challans_export.csv')}
              >
                Export Challans
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Paste Challan CSV (reflects bank_txn_ref / Transaction ID)..."
              value={csvImportInput}
              onChange={(e) => setCsvImportInput(e.target.value)}
              className="flex-1 border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
            />
            <Button
              variant="primary"
              onClick={async () => {
                if (!csvImportInput.trim()) return;
                await apiAction('/api/v1/fees/challans/import', 'POST', { csv: csvImportInput }, 'Challans imported with Transaction ID reflected');
                setCsvImportInput('');
                await refreshAll();
              }}
            >
              Import Challan Sheet
            </Button>
          </div>
        </div>

        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Filter by Challan No, Student or Transaction ID..."
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs w-72"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="generated">Generated</option>
              <option value="paid">Paid</option>
              <option value="verified">Verified</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  <th className="p-2.5">Challan No</th>
                  <th className="p-2.5">Student</th>
                  <th className="p-2.5">Amount</th>
                  <th className="p-2.5">Bank Transaction ID</th>
                  <th className="p-2.5">Receipt No</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="border-t border-[#D5DBD7]">
                    <td className="p-2.5 font-semibold">{c.challan_no}</td>
                    <td className="p-2.5">
                      {c.student_name} ({c.admission_no})
                    </td>
                    <td className="p-2.5 font-semibold">₹{c.amount}</td>
                    <td className="p-2.5 font-mono">{c.bank_txn_ref || '-'}</td>
                    <td className="p-2.5">{c.payment_receipt_no || '-'}</td>
                    <td className="p-2.5">
                      <Badge variant={c.status === 'verified' ? 'success' : 'attention'}>{c.status}</Badge>
                    </td>
                    <td className="p-2.5 flex gap-1">
                      <Button variant="quiet" onClick={() => printPdf({ print_kind: 'challan', challan_id: c.id })}>
                        Print
                      </Button>
                      {c.status !== 'verified' && (
                        <Button
                          variant="secondary"
                          onClick={async () => {
                            await apiAction(
                              `/api/v1/fees/challans/${c.id}/verify`,
                              'POST',
                              { bank_txn_ref: c.bank_txn_ref || `UTR-${c.challan_no}` },
                              'Challan verified and official receipt issued'
                            );
                            await refreshAll();
                          }}
                        >
                          Verify Challan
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
  // TAB 7: FEE RECEIPTS V1 & V2 (Bulk Print Student & Employee Copy)
  // =========================================================================
  if (activeTab === 'fee_receipts') {
    const rows = (receiptsData.data || [])
      .filter((r) =>
        filterText.trim()
          ? (r.receipt_no || '').toLowerCase().includes(filterText.toLowerCase()) ||
            (r.student_name || '').toLowerCase().includes(filterText.toLowerCase())
          : true
      )
      .slice(0, showEntries);

    return (
      <div className="space-y-6">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#22272B]">Fee Receipts — Bulk Print, Import & Audit</h2>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => downloadCsv('/api/v1/fees/receipts/import/template', 'fees_receipt_template.csv')}
              >
                Download Import Template
              </Button>
              <Button
                variant="secondary"
                onClick={() => downloadCsv('/api/v1/fees/receipts/export?raw=1', 'fee_receipts_export.csv')}
              >
                Export Receipts
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  const ids = selectedReceiptIds.length > 0 ? selectedReceiptIds : rows.slice(0, 3).map((r) => r.id);
                  if (ids.length > 0) printPdf({ print_kind: 'bulk_fee_receipts', payment_ids: ids, copy_for: 'student' });
                }}
              >
                Bulk Print (Student Copy)
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  const ids = selectedReceiptIds.length > 0 ? selectedReceiptIds : rows.slice(0, 3).map((r) => r.id);
                  if (ids.length > 0) printPdf({ print_kind: 'bulk_fee_receipts', payment_ids: ids, copy_for: 'employee' });
                }}
              >
                Bulk Print (Employee Copy)
              </Button>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Filter by Receipt No or Student Name..."
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs w-72"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  <th className="p-2">
                    <input
                      type="checkbox"
                      onChange={(e) => setSelectedReceiptIds(e.target.checked ? rows.map((r) => r.id) : [])}
                    />
                  </th>
                  <th className="p-2">Receipt No</th>
                  <th className="p-2">Receipt Date & Time</th>
                  <th className="p-2">Student</th>
                  <th className="p-2">Facility / Mode</th>
                  <th className="p-2">Amount</th>
                  <th className="p-2">Print Count</th>
                  <th className="p-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-[#D5DBD7]">
                    <td className="p-2">
                      <input
                        type="checkbox"
                        checked={selectedReceiptIds.includes(r.id)}
                        onChange={(e) =>
                          setSelectedReceiptIds(
                            e.target.checked
                              ? [...selectedReceiptIds, r.id]
                              : selectedReceiptIds.filter((id) => id !== r.id)
                          )
                        }
                      />
                    </td>
                    <td className="p-2 font-semibold">
                      {r.receipt_no} {r.is_cancelled && <Badge variant="danger">Cancelled</Badge>}
                    </td>
                    <td className="p-2">{r.receipt_datetime_ist}</td>
                    <td className="p-2">
                      {r.student_name || '-'} ({r.admission_no || '-'})
                    </td>
                    <td className="p-2 uppercase">
                      {r.facility} / {r.mode}
                    </td>
                    <td className="p-2 font-semibold">₹{r.amount}</td>
                    <td className="p-2">{r.print_count || 0}</td>
                    <td className="p-2 flex gap-1">
                      <Button variant="quiet" onClick={() => printPdf({ print_kind: 'fee_receipt', payment_id: r.id })}>
                        Print
                      </Button>
                      {!r.is_cancelled && (
                        <Button
                          variant="quiet"
                          onClick={async () => {
                            await apiAction(
                              `/api/v1/fees/receipts/${r.id}/cancel`,
                              'POST',
                              { cancel_reason: 'Cancelled from Fee Receipts register' },
                              `Receipt ${r.receipt_no} cancelled (number retained)`
                            );
                            await refreshAll();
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
      </div>
    );
  }

  // =========================================================================
  // TAB 8: GENERAL RECEIPTS V1 & V2 (Student, Employee, External + Inactive)
  // =========================================================================
  if (activeTab === 'general_receipts') {
    const rows = (generalReceiptsData.data || []).filter((r) =>
      showInactiveGeneral ? true : r.is_active !== false
    );

    return (
      <div className="space-y-6">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#22272B]">
              General Receipts (Student, Employee & External) — DD/MM/YYYY
            </h2>
            <Button
              variant="secondary"
              onClick={() => downloadCsv('/api/v1/fees/general-receipts/export?raw=1', 'general_receipts_excel.csv')}
            >
              Excel / CSV Export
            </Button>
          </div>

          {/* Manage Purpose + Create General Receipt */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="New Purpose (e.g. Bonafide / Transcript Fee)"
              value={genPurposeName}
              onChange={(e) => setGenPurposeName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs w-60"
            />
            <Button
              variant="secondary"
              onClick={async () => {
                if (!genPurposeName.trim()) return;
                await apiAction(
                  '/api/v1/fees/settings/lookups',
                  'POST',
                  { list_code: 'receipt_purpose', label: genPurposeName },
                  'Receipt purpose saved'
                );
                setGenPurposeName('');
                await refreshAll();
              }}
            >
              Add Purpose
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 pt-2 border-t border-[#F4F6F3]">
            <select
              value={genPayerKind}
              onChange={(e) => setGenPayerKind(e.target.value as any)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="student">Student</option>
              <option value="employee">Employee (Renamed from Faculty)</option>
              <option value="other">External</option>
            </select>
            <input
              type="text"
              placeholder="Payer Full Name"
              value={genPayerName}
              onChange={(e) => setGenPayerName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <select
              value={genPurposeId || settings?.receiptPurposes?.[0]?.id || ''}
              onChange={(e) => setGenPurposeId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="">General Purpose</option>
              {(settings?.receiptPurposes || []).map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Amount (INR)"
              value={genAmount}
              onChange={(e) => setGenAmount(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <input
              type="date"
              value={genDate}
              onChange={(e) => setGenDate(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <Button
              variant="primary"
              onClick={async () => {
                if (!genPayerName.trim()) return;
                await apiAction(
                  '/api/v1/fees/general-receipts',
                  'POST',
                  {
                    payer_kind: genPayerKind,
                    payer_name: genPayerName,
                    purpose_id: genPurposeId || settings?.receiptPurposes?.[0]?.id || undefined,
                    amount: genAmount,
                    received_on: genDate || undefined,
                  },
                  'General receipt created'
                );
                setGenPayerName('');
                await refreshAll();
              }}
            >
              Add General Receipt
            </Button>
          </div>
        </div>

        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <label className="flex items-center gap-2 text-xs font-medium text-[#22272B]">
            <input
              type="checkbox"
              checked={showInactiveGeneral}
              onChange={(e) => setShowInactiveGeneral(e.target.checked)}
            />
            Include Inactive / Deleted General Fee Receipts
          </label>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  <th className="p-2">Receipt No</th>
                  <th className="p-2">Payment Date (DD/MM/YYYY)</th>
                  <th className="p-2">Payer Type</th>
                  <th className="p-2">Payer Name</th>
                  <th className="p-2">Purpose</th>
                  <th className="p-2">Amount</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-[#D5DBD7]">
                    <td className="p-2 font-semibold">{r.receipt_no}</td>
                    <td className="p-2">{r.received_on_ist}</td>
                    <td className="p-2 capitalize">{r.payer_kind}</td>
                    <td className="p-2 font-medium">{r.payer_name}</td>
                    <td className="p-2">{r.purpose_label || 'General'}</td>
                    <td className="p-2 font-semibold">₹{r.amount}</td>
                    <td className="p-2">
                      <Badge variant={r.is_active !== false ? 'success' : 'danger'}>
                        {r.is_active !== false ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="p-2 flex gap-1">
                      <Button variant="quiet" onClick={() => printPdf({ print_kind: 'general_receipt', general_receipt_id: r.id })}>
                        Print
                      </Button>
                      {r.is_active !== false && (
                        <Button
                          variant="quiet"
                          onClick={async () => {
                            await apiAction(`/api/v1/fees/general-receipts/${r.id}`, 'DELETE', undefined, 'Moved to Inactive Receipts');
                            await refreshAll();
                          }}
                        >
                          Delete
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
  // TAB 9: ONLINE TRANSACTION LOGS & PAY ACADEMIC FEES
  // =========================================================================
  if (activeTab === 'online_transactions') {
    return (
      <div className="space-y-6">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">Online Transaction Logs & Pay Academic Fees</h2>
            <p className="text-xs text-[#5D676E]">
              Razorpay order creation, HMAC-SHA256 return signature check, and idempotent webhook settlement audit.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => downloadCsv('/api/v1/fees/online-transactions/export?raw=1', 'online_transaction_logs.csv')}
          >
            Export Transaction Logs
          </Button>
        </div>

        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F6F3] text-[#5D676E]">
              <tr>
                <th className="p-2.5">Order ID</th>
                <th className="p-2.5">Payment ID</th>
                <th className="p-2.5">Student</th>
                <th className="p-2.5">Amount</th>
                <th className="p-2.5">Reconciliation Checklist</th>
                <th className="p-2.5">Status</th>
                <th className="p-2.5">Receipt</th>
                <th className="p-2.5">Action</th>
              </tr>
            </thead>
            <tbody>
              {(onlineTxData.data || []).map((tx) => (
                <tr key={tx.id} className="border-t border-[#D5DBD7]">
                  <td className="p-2.5 font-mono">{tx.provider_order_id}</td>
                  <td className="p-2.5 font-mono">{tx.provider_payment_id || '-'}</td>
                  <td className="p-2.5">
                    {tx.student_name || '-'} ({tx.admission_no || '-'})
                  </td>
                  <td className="p-2.5 font-semibold">₹{tx.amount}</td>
                  <td className="p-2.5">
                    <span className="inline-flex flex-wrap gap-1">
                      <Badge variant="info">Order</Badge>
                      <Badge variant={tx.checklist?.signature_verified ? 'success' : 'neutral'}>Sig</Badge>
                      <Badge variant={tx.checklist?.webhook_reconciled ? 'success' : 'attention'}>Webhook</Badge>
                      <Badge variant={tx.checklist?.receipt_generated ? 'success' : 'neutral'}>Receipt</Badge>
                    </span>
                  </td>
                  <td className="p-2.5">
                    <Badge variant={tx.status === 'paid' ? 'success' : tx.status === 'failed' ? 'danger' : 'attention'}>
                      {tx.status}
                    </Badge>
                  </td>
                  <td className="p-2.5">{tx.receipt_no || '-'}</td>
                  <td className="p-2.5">
                    <Button
                      variant="quiet"
                      onClick={() => apiAction(`/api/v1/fees/online-transactions/${tx.id}/status`, 'GET', undefined, `Status: ${tx.status}`)}
                    >
                      Check Status
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 10: PAYMENT REQUESTS V1 & V2
  // =========================================================================
  if (activeTab === 'payment_requests') {
    return (
      <div className="space-y-6">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">NEFT / RTGS / DD / Cheque Payment Requests</h2>
            <p className="text-xs text-[#5D676E]">Verify student UTR / DD reference details and generate official fee receipts.</p>
          </div>
          <Button
            variant="secondary"
            onClick={() => downloadCsv('/api/v1/fees/payment-requests/export?raw=1', 'payment_requests.csv')}
          >
            Export Payment Requests
          </Button>
        </div>

        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F6F3] text-[#5D676E]">
              <tr>
                <th className="p-2.5">Student</th>
                <th className="p-2.5">Mode & Reference</th>
                <th className="p-2.5">Paid On</th>
                <th className="p-2.5">Amount</th>
                <th className="p-2.5">Status</th>
                <th className="p-2.5">Receipt</th>
                <th className="p-2.5">Verify Action</th>
              </tr>
            </thead>
            <tbody>
              {(paymentRequestsData.data || []).map((pr) => (
                <tr key={pr.id} className="border-t border-[#D5DBD7]">
                  <td className="p-2.5 font-medium">
                    {pr.student_name} ({pr.admission_no})
                  </td>
                  <td className="p-2.5 uppercase">
                    {pr.mode} — <span className="font-mono">{pr.reference_no}</span>
                  </td>
                  <td className="p-2.5">{pr.paid_on_ist}</td>
                  <td className="p-2.5 font-semibold">₹{pr.amount}</td>
                  <td className="p-2.5">
                    <Badge variant={pr.status === 'verified' ? 'success' : pr.status === 'rejected' ? 'danger' : 'attention'}>
                      {pr.status}
                    </Badge>
                  </td>
                  <td className="p-2.5">{pr.receipt_no || '-'}</td>
                  <td className="p-2.5 flex gap-1">
                    {pr.status === 'submitted' && (
                      <>
                        <Button
                          variant="primary"
                          onClick={async () => {
                            await apiAction(
                              `/api/v1/fees/payment-requests/${pr.id}/decide`,
                              'POST',
                              { decision: 'verified' },
                              'Payment request verified & receipt issued'
                            );
                            await refreshAll();
                          }}
                        >
                          Verify & Issue Receipt
                        </Button>
                        <Button
                          variant="quiet"
                          onClick={async () => {
                            await apiAction(
                              `/api/v1/fees/payment-requests/${pr.id}/decide`,
                              'POST',
                              { decision: 'rejected' },
                              'Payment request rejected'
                            );
                            await refreshAll();
                          }}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 11: OPENING BALANCE V1 & V2
  // =========================================================================
  if (activeTab === 'opening_balance') {
    return (
      <div className="space-y-6">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#22272B]">Student Opening Balance (Due & Excess)</h2>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() =>
                  downloadCsv('/api/v1/fees/opening-balances/import/template', 'opening_balance_prerequisite.csv')
                }
              >
                Download Prerequisite CSV
              </Button>
              <Button
                variant="secondary"
                onClick={() => downloadCsv('/api/v1/fees/opening-balances/export?raw=1', 'opening_balances.csv')}
              >
                Export Opening Balance
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Student ID"
              value={targetStudentId}
              onChange={(e) => setTargetStudentId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs w-32"
            />
            <select
              value={obKind}
              onChange={(e) => setObKind(e.target.value as any)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="due">Opening Due (Arrears)</option>
              <option value="excess">Opening Excess (Wallet Credit)</option>
            </select>
            <input
              type="text"
              placeholder="Amount (INR)"
              value={obAmount}
              onChange={(e) => setObAmount(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs w-36"
            />
            <Button
              variant="primary"
              onClick={async () => {
                const ayId = settings?.academicYears?.[0]?.id;
                if (!targetStudentId || !ayId) return;
                await apiAction(
                  '/api/v1/fees/opening-balances',
                  'POST',
                  { student_id: targetStudentId, academic_year_id: ayId, kind: obKind, amount: obAmount },
                  'Opening balance recorded'
                );
                await refreshAll();
              }}
            >
              Save Opening Balance
            </Button>
          </div>

          <div className="flex gap-2 pt-2 border-t border-[#F4F6F3]">
            <input
              type="text"
              placeholder="Paste Opening Balance CSV..."
              value={csvImportInput}
              onChange={(e) => setCsvImportInput(e.target.value)}
              className="flex-1 border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
            />
            <Button
              variant="secondary"
              onClick={async () => {
                if (!csvImportInput.trim()) return;
                await apiAction('/api/v1/fees/opening-balances/import', 'POST', { csv: csvImportInput }, 'Opening balances imported');
                setCsvImportInput('');
                await refreshAll();
              }}
            >
              Import Opening Balance CSV
            </Button>
          </div>
        </div>

        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F6F3] text-[#5D676E]">
              <tr>
                <th className="p-2.5">Student</th>
                <th className="p-2.5">Academic Year</th>
                <th className="p-2.5">Balance Kind</th>
                <th className="p-2.5">Amount</th>
              </tr>
            </thead>
            <tbody>
              {(openingBalancesData.data || []).map((ob) => (
                <tr key={ob.id} className="border-t border-[#D5DBD7]">
                  <td className="p-2.5 font-medium">
                    {ob.student_name} ({ob.admission_no})
                  </td>
                  <td className="p-2.5">{ob.academic_year_label}</td>
                  <td className="p-2.5">
                    <Badge variant={ob.kind === 'excess' ? 'success' : 'danger'}>{ob.kind}</Badge>
                  </td>
                  <td className="p-2.5 font-semibold">₹{ob.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 12: PAYMENT CATEGORY CHANGE REQUESTS V1 & V2
  // =========================================================================
  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
        <h2 className="text-base font-semibold text-[#22272B]">
          Payment Category Change Requests & Assigned Fee Structure Migration
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input
            type="text"
            placeholder="Student ID"
            value={targetStudentId}
            onChange={(e) => setTargetStudentId(e.target.value)}
            className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
          />
          <select
            value={fromStructId}
            onChange={(e) => setFromStructId(e.target.value)}
            className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
          >
            <option value="">From Fee Structure...</option>
            {structuresData.data.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.category})
              </option>
            ))}
          </select>
          <select
            value={toStructId}
            onChange={(e) => setToStructId(e.target.value)}
            className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
          >
            <option value="">To Target Structure...</option>
            {structuresData.data.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.category})
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Reason"
            value={catReason}
            onChange={(e) => setCatReason(e.target.value)}
            className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
          />
          <Button
            variant="primary"
            onClick={async () => {
              if (!targetStudentId || !fromStructId || !toStructId) return;
              await apiAction(
                '/api/v1/fees/category-changes',
                'POST',
                {
                  student_id: targetStudentId,
                  from_structure_id: fromStructId,
                  to_structure_id: toStructId,
                  reason: catReason,
                },
                'Payment category change request created'
              );
              await refreshAll();
            }}
          >
            Create Request
          </Button>
        </div>
      </div>

      <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F4F6F3] text-[#5D676E]">
            <tr>
              <th className="p-2.5">Student</th>
              <th className="p-2.5">From Structure</th>
              <th className="p-2.5">To Structure</th>
              <th className="p-2.5">Reason</th>
              <th className="p-2.5">Status</th>
              <th className="p-2.5">Migration Action</th>
            </tr>
          </thead>
          <tbody>
            {(categoryChangesData.data || []).map((cc) => (
              <tr key={cc.id} className="border-t border-[#D5DBD7]">
                <td className="p-2.5 font-medium">
                  {cc.student_name} ({cc.admission_no})
                </td>
                <td className="p-2.5">
                  {cc.from_structure_name} ({cc.from_category})
                </td>
                <td className="p-2.5 font-semibold text-[#1E3A5F]">
                  {cc.to_structure_name} ({cc.to_category})
                </td>
                <td className="p-2.5">{cc.reason}</td>
                <td className="p-2.5">
                  <Badge variant={cc.applied_at ? 'success' : 'attention'}>
                    {cc.applied_at ? `Migrated (${cc.applied_at_ist})` : 'Pending Migration'}
                  </Badge>
                </td>
                <td className="p-2.5">
                  {!cc.applied_at && (
                    <Button
                      variant="primary"
                      onClick={async () => {
                        await apiAction(
                          `/api/v1/fees/category-changes/${cc.id}/migrate`,
                          'POST',
                          { remark: 'Approved & migrated assigned fee heads' },
                          'Fee structure heads migrated for student'
                        );
                        await refreshAll();
                      }}
                    >
                      Migrate Assigned Fee Heads
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
