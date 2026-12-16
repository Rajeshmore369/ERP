'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';

type StudentFeeTab =
  | 'dashboard_pay'
  | 'headwise_instalments'
  | 'optional_fees'
  | 'receipts'
  | 'transactions'
  | 'statement';

export default function StudentFeesWebPage() {
  const [activeTab, setActiveTab] = useState<StudentFeeTab>('dashboard_pay');
  const [selectedAyId, setSelectedAyId] = useState<string>('all');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [portal, setPortal] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Payment options
  const [selectedFacility, setSelectedFacility] = useState<string>('academic');
  const [usePreviousExcess, setUsePreviousExcess] = useState<boolean>(false);
  const [offlineMode, setOfflineMode] = useState<'neft' | 'rtgs' | 'dd' | 'cheque'>('neft');
  const [offlineRefNo, setOfflineRefNo] = useState<string>('');
  const [offlinePaidOn, setOfflinePaidOn] = useState<string>('2026-08-15');
  const [receiptFilter, setReceiptFilter] = useState<string>('');
  const [txStatusFilter, setTxStatusFilter] = useState<string>('all');

  const loadPortal = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params: Record<string, string> = {};
      if (selectedAyId !== 'all') params.academic_year_id = selectedAyId;
      if (selectedStudentId) params.student_id = selectedStudentId;
      const qs = new URLSearchParams(params).toString();
      const res = await fetch(`/api/v1/fees/student/dashboard${qs ? `?${qs}` : ''}`, { credentials: 'include' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.detail || json.message || `Failed to load student fees (${res.status})`);
      }
      setPortal(json);
    } catch (err: any) {
      setError(err.message || 'Unable to load Student Fees portal');
    } finally {
      setLoading(false);
    }
  }, [selectedAyId, selectedStudentId]);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const initiateOnlineOrder = async (payload: Record<string, any>) => {
    try {
      setError(null);
      setStatusMsg(null);
      const res = await fetch('/api/v1/fees/student/online-orders', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          student_id: portal?.student?.id,
          use_previous_excess: usePreviousExcess,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.detail || json.message || 'Online order failed');
      setStatusMsg(
        `Razorpay Order ${json.checkout?.order_id} created for ₹${json.gateway_order?.amount}. Settlement completes automatically upon webhook confirmation.`
      );
      await loadPortal();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const submitOfflineRequest = async (installmentId: string, amount: string) => {
    try {
      setError(null);
      setStatusMsg(null);
      if (!offlineRefNo.trim()) {
        setError('Please enter your UTR / DD / Cheque reference number.');
        return;
      }
      const res = await fetch('/api/v1/fees/student/payment-requests', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: portal?.student?.id,
          installment_id: installmentId,
          amount,
          mode: offlineMode,
          reference_no: offlineRefNo,
          paid_on: offlinePaidOn,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.detail || json.message || 'Payment request submission failed');
      setOfflineRefNo('');
      setStatusMsg(`Submitted ${offlineMode.toUpperCase()} instalment payment request (${json.reference_no}) for verification.`);
      await loadPortal();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const downloadPdf = async (payload: Record<string, any>, filename: string) => {
    try {
      const res = await fetch('/api/v1/fees/student/print', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, student_id: portal?.student?.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.detail || json.message || 'PDF generation failed');
      if (json.pdf_base64) {
        const bin = atob(json.pdf_base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        setStatusMsg(`Downloaded ${filename}`);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading && !portal) {
    return <div className="p-8 text-center text-sm text-[#5D676E]">Loading Student Fees Dashboard...</div>;
  }

  if (portal?.fees_hidden_by_config) {
    return (
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-8 text-center">
        <h2 className="text-lg font-semibold text-[#22272B]">Fee Details Unavailable</h2>
        <p className="text-sm text-[#5D676E] mt-1">
          The college accounts office has temporarily disabled online fee viewing in the student portal.
        </p>
      </div>
    );
  }

  const activeFacObj =
    (portal?.facility_overview || []).find((f: any) => f.facility === selectedFacility) ||
    portal?.facility_overview?.[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Fees & Online Payment"
        purpose={
          portal?.student
            ? `${portal.student.full_name} (${portal.student.admission_no || 'Student'}) — Pay academic, transport, hostel & optional fees, download receipts and print statements.`
            : 'View fee structures, pay instalments online or via NEFT/DD, and download receipts.'
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            {(portal?.wards || []).length > 1 && (
              <select
                aria-label="Select child ward"
                value={selectedStudentId || portal?.student?.id || ''}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
              >
                {portal.wards.map((w: any) => (
                  <option key={w.id} value={w.id}>
                    {w.full_name} ({w.admission_no})
                  </option>
                ))}
              </select>
            )}
            <select
              aria-label="Academic year filter"
              value={selectedAyId}
              onChange={(e) => setSelectedAyId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs bg-white"
            >
              <option value="all">All Academic Years</option>
              {(portal?.academic_years || []).map((ay: any) => (
                <option key={ay.id} value={ay.id}>
                  {ay.label}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {error && (
        <div role="alert" className="bg-[#FCE9E7] border border-[#B42318] text-[#B42318] px-4 py-3 rounded text-sm">
          {error}
        </div>
      )}
      {statusMsg && (
        <div role="status" className="bg-[#E5F3EB] border border-[#1F7A4D] text-[#1F7A4D] px-4 py-3 rounded text-sm">
          {statusMsg}
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
          <div className="text-xs text-[#5D676E]">Total Assigned</div>
          <div className="text-lg font-bold text-[#22272B]">₹{portal?.totals?.total_assigned || '0.00'}</div>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
          <div className="text-xs text-[#5D676E]">Total Paid</div>
          <div className="text-lg font-bold text-[#1F7A4D]">₹{portal?.totals?.total_paid || '0.00'}</div>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
          <div className="text-xs text-[#5D676E]">Pending Balance</div>
          <div className="text-lg font-bold text-[#B42318]">₹{portal?.totals?.total_balance || '0.00'}</div>
        </div>
        <div className="bg-[#FBF1DA] border border-[#E3A21A] rounded-lg p-4">
          <div className="text-xs text-[#22272B]">Previous Excess Amount</div>
          <div className="text-lg font-bold text-[#1E3A5F]">₹{portal?.totals?.total_excess_wallet || '0.00'}</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <nav aria-label="Student fee sections" className="bg-white border border-[#D5DBD7] rounded-lg p-2 flex flex-wrap gap-1.5">
        {(
          [
            { id: 'dashboard_pay', label: 'Fees & Instalments (Academic / Transport / Hostel / Other)' },
            { id: 'headwise_instalments', label: 'Head-wise Instalments' },
            { id: 'optional_fees', label: 'Optional Fees' },
            { id: 'receipts', label: 'Receipts' },
            { id: 'transactions', label: 'Transaction History' },
            { id: 'statement', label: 'Fees Statement' },
          ] as Array<{ id: StudentFeeTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3 py-1.5 rounded text-xs font-medium ${
              activeTab === t.id ? 'bg-[#23362F] text-white font-semibold' : 'text-[#22272B] hover:bg-[#F4F6F3]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* 1. Dashboard & Facility Fee Payment (Academic, Transport, Hostel, Other) */}
      {activeTab === 'dashboard_pay' && (
        <div className="space-y-4">
          {/* Pending Fees Overview by Academic Year */}
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <h2 className="text-sm font-semibold text-[#22272B] mb-2">Pending Fees Overview by Academic Year</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {(portal?.year_wise_summary || []).map((y: any) => (
                <div key={y.academic_year_id} className="border border-[#D5DBD7] rounded p-3">
                  <div className="font-semibold text-[#1E3A5F]">{y.academic_year_label}</div>
                  <div className="mt-1 flex justify-between">
                    <span>Paid: ₹{y.paid_amount}</span>
                    <span className="font-bold text-[#B42318]">Due: ₹{y.balance_amount}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Facility Selector Pills */}
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {(portal?.facility_overview || []).map((f: any) => (
                  <button
                    key={f.facility}
                    type="button"
                    onClick={() => setSelectedFacility(f.facility)}
                    className={`px-3.5 py-1.5 rounded text-xs font-semibold capitalize ${
                      selectedFacility === f.facility
                        ? 'bg-[#1E3A5F] text-white'
                        : 'bg-[#F4F6F3] text-[#22272B]'
                    }`}
                  >
                    {f.facility} Fees (Due ₹{f.balance_amount})
                  </button>
                ))}
              </div>

              {portal?.general_config?.display_excess_fee_in_student_account && (
                <label className="flex items-center gap-2 text-xs font-medium text-[#22272B]">
                  <input
                    type="checkbox"
                    checked={usePreviousExcess}
                    onChange={(e) => setUsePreviousExcess(e.target.checked)}
                  />
                  Use Previous Excess Amount (₹{portal?.totals?.total_excess_wallet || '0.00'})
                </label>
              )}
            </div>

            {activeFacObj && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between bg-[#F4F6F3] p-3 rounded text-xs">
                  <div>
                    <span className="capitalize font-semibold">{activeFacObj.facility} Total Assigned:</span> ₹
                    {activeFacObj.assigned_amount} | Paid: ₹{activeFacObj.paid_amount} |{' '}
                    <strong className="text-[#B42318]">Balance: ₹{activeFacObj.balance_amount}</strong>
                  </div>
                  {activeFacObj.payment_allowed &&
                    portal?.general_config?.enable_payment_gateway_in_student_account &&
                    portal?.general_config?.allow_non_installment_student_payment &&
                    activeFacObj.balance_amount !== '0.00' && (
                      <Button
                        variant="primary"
                        onClick={() =>
                          initiateOnlineOrder({
                            facility: activeFacObj.facility,
                            amount: activeFacObj.balance_amount,
                          })
                        }
                      >
                        Pay Total {activeFacObj.facility} Amount Online (₹{activeFacObj.balance_amount})
                      </Button>
                    )}
                </div>

                {/* Instalments Table with Online Payment + NEFT/RTGS + DD/Cheque */}
                <h3 className="text-xs font-semibold text-[#22272B] uppercase tracking-wide">
                  {activeFacObj.facility} Instalments (Online / NEFT / RTGS / DD / Cheque)
                </h3>
                {(activeFacObj.installments || []).length === 0 ? (
                  <p className="text-xs text-[#5D676E]">No instalments scheduled for {activeFacObj.facility}.</p>
                ) : (
                  <div className="space-y-2">
                    {activeFacObj.installments.map((inst: any) => (
                      <div key={inst.id} className="border border-[#D5DBD7] rounded p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-semibold text-[#22272B]">
                            Instalment #{inst.seq} {inst.fee_head_name ? `(${inst.fee_head_name})` : ''} — Due{' '}
                            {inst.due_date_ist}
                          </div>
                          <div className="text-[#5D676E]">
                            Amount: ₹{inst.amount} | Paid: ₹{inst.paid_amount} |{' '}
                            <strong className="text-[#B42318]">Payable: ₹{inst.balance}</strong>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={inst.status === 'paid' ? 'success' : 'attention'}>{inst.status}</Badge>
                          {inst.status !== 'paid' && activeFacObj.payment_allowed && (
                            <>
                              {portal?.general_config?.enable_payment_gateway_in_student_account && (
                                <Button
                                  variant="primary"
                                  onClick={() =>
                                    initiateOnlineOrder({
                                      installment_id: inst.id,
                                      facility: inst.facility,
                                    })
                                  }
                                >
                                  Pay Online
                                </Button>
                              )}
                              {portal?.general_config?.enable_neft_dd_in_student_account && (
                                <div className="flex flex-wrap items-center gap-1">
                                  <select
                                    value={offlineMode}
                                    onChange={(e) => setOfflineMode(e.target.value as any)}
                                    className="border border-[#D5DBD7] rounded px-2 py-1 bg-white"
                                  >
                                    <option value="neft">NEFT</option>
                                    <option value="rtgs">RTGS</option>
                                    <option value="dd">DD</option>
                                    <option value="cheque">Cheque</option>
                                  </select>
                                  <input
                                    type="text"
                                    placeholder="UTR / DD No"
                                    value={offlineRefNo}
                                    onChange={(e) => setOfflineRefNo(e.target.value)}
                                    className="border border-[#D5DBD7] rounded px-2 py-1 w-28"
                                  />
                                  <input
                                    type="date"
                                    value={offlinePaidOn}
                                    onChange={(e) => setOfflinePaidOn(e.target.value)}
                                    className="border border-[#D5DBD7] rounded px-2 py-1"
                                  />
                                  <Button
                                    variant="secondary"
                                    onClick={() => submitOfflineRequest(inst.id, inst.balance)}
                                  >
                                    Submit {offlineMode.toUpperCase()}
                                  </Button>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Head-wise Instalments */}
      {activeTab === 'headwise_instalments' && (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#22272B]">Head-wise Instalment Payment & Fine Preview</h2>
            {portal?.totals?.pending_computed_fine !== '0.00' && (
              <Badge variant="danger">Overdue Fine Applicable: ₹{portal?.totals?.pending_computed_fine}</Badge>
            )}
          </div>
          {(portal?.headwise_installments || []).length === 0 ? (
            <p className="text-xs text-[#5D676E]">No head-wise instalments assigned for this academic year.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  <th className="p-2">Fee Head</th>
                  <th className="p-2">Due Date</th>
                  <th className="p-2">Amount to Pay</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {portal.headwise_installments.map((hi: any) => (
                  <tr key={hi.id} className="border-t border-[#D5DBD7]">
                    <td className="p-2 font-semibold">{hi.fee_head_name}</td>
                    <td className="p-2">{hi.due_date_ist}</td>
                    <td className="p-2 font-bold text-[#B42318]">₹{hi.balance}</td>
                    <td className="p-2">
                      <Badge variant={hi.status === 'paid' ? 'success' : 'attention'}>{hi.status}</Badge>
                    </td>
                    <td className="p-2">
                      {hi.status !== 'paid' && (
                        <Button
                          variant="primary"
                          onClick={() => initiateOnlineOrder({ installment_id: hi.id, facility: hi.facility })}
                        >
                          Pay Head Instalment + Fine
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* 3. Optional Fees */}
      {activeTab === 'optional_fees' && (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <h2 className="text-sm font-semibold text-[#22272B]">Pay Optional Fees</h2>
          {(portal?.optional_fee_offers || []).length === 0 ? (
            <p className="text-xs text-[#5D676E]">No optional fee offers open right now.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {portal.optional_fee_offers.map((o: any) => (
                <div key={o.id} className="border border-[#D5DBD7] rounded-lg p-3 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-[#22272B]">{o.fee_head_name}</div>
                    <div className="text-xs text-[#5D676E]">
                      {o.academic_year_label} • Facility: {o.facility}
                    </div>
                  </div>
                  <Button
                    variant="primary"
                    onClick={async () => {
                      const res = await fetch(`/api/v1/fees/student/optional-fees/${o.id}/pay`, {
                        method: 'POST',
                        credentials: 'include',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ student_id: portal?.student?.id }),
                      });
                      const json = await res.json().catch(() => ({}));
                      if (!res.ok) {
                        setError(json.detail || json.message || 'Optional fee order failed');
                        return;
                      }
                      setStatusMsg(`Created optional fee order ${json.checkout?.order_id} for ₹${o.amount}`);
                      await loadPortal();
                    }}
                  >
                    Pay ₹{o.amount}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Receipts */}
      {activeTab === 'receipts' && (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#22272B]">Download & Print Fee Receipts</h2>
            <input
              type="text"
              placeholder="Filter receipt number..."
              value={receiptFilter}
              onChange={(e) => setReceiptFilter(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1 text-xs"
            />
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F6F3] text-[#5D676E]">
              <tr>
                <th className="p-2">Receipt No</th>
                <th className="p-2">Date</th>
                <th className="p-2">Mode</th>
                <th className="p-2">Amount</th>
                <th className="p-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {(portal?.receipts || [])
                .filter((r: any) =>
                  receiptFilter.trim() ? r.receipt_no.toLowerCase().includes(receiptFilter.toLowerCase()) : true
                )
                .map((r: any) => (
                  <tr key={r.id} className="border-t border-[#D5DBD7]">
                    <td className="p-2 font-semibold">{r.receipt_no}</td>
                    <td className="p-2">{r.receipt_datetime_ist}</td>
                    <td className="p-2 uppercase">{r.mode}</td>
                    <td className="p-2 font-semibold">₹{r.amount}</td>
                    <td className="p-2">
                      <Button
                        variant="secondary"
                        onClick={() => downloadPdf({ print_kind: 'fee_receipt', payment_id: r.id }, `${r.receipt_no}.pdf`)}
                      >
                        Download Receipt PDF
                      </Button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 5. Transaction History */}
      {activeTab === 'transactions' && (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#22272B]">Online Transaction Logs & Check Status</h2>
            <select
              value={txStatusFilter}
              onChange={(e) => setTxStatusFilter(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1 text-xs bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="paid">Paid</option>
              <option value="created">Created</option>
              <option value="attempted">Attempted</option>
              <option value="failed">Failed</option>
            </select>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F6F3] text-[#5D676E]">
              <tr>
                <th className="p-2">Order ID</th>
                <th className="p-2">Date</th>
                <th className="p-2">Amount</th>
                <th className="p-2">Status</th>
                <th className="p-2">Receipt</th>
                <th className="p-2">Check</th>
              </tr>
            </thead>
            <tbody>
              {(portal?.transaction_logs || [])
                .filter((tx: any) => (txStatusFilter === 'all' ? true : tx.status === txStatusFilter))
                .map((tx: any) => (
                  <tr key={tx.id} className="border-t border-[#D5DBD7]">
                    <td className="p-2 font-mono">{tx.provider_order_id}</td>
                    <td className="p-2">{tx.created_at_ist}</td>
                    <td className="p-2 font-semibold">₹{tx.amount}</td>
                    <td className="p-2">
                      <Badge variant={tx.status === 'paid' ? 'success' : 'attention'}>{tx.status}</Badge>
                    </td>
                    <td className="p-2">{tx.receipt_no || '-'}</td>
                    <td className="p-2">
                      <Button
                        variant="quiet"
                        onClick={async () => {
                          const res = await fetch(`/api/v1/fees/online-transactions/${tx.id}/status`, { credentials: 'include' });
                          const json = await res.json().catch(() => ({}));
                          if (res.ok) setStatusMsg(`Order ${json.provider_order_id} status: ${json.status}`);
                        }}
                      >
                        Check Status
                      </Button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 6. Fees Statement */}
      {activeTab === 'statement' && (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#22272B]">Student Fee Statement</h2>
              <p className="text-xs text-[#5D676E]">Complete head-wise distribution and payment history statement.</p>
            </div>
            <Button
              variant="primary"
              onClick={() => downloadPdf({ print_kind: 'fee_statement' }, 'student_fee_statement.pdf')}
            >
              Print Fees Statement PDF
            </Button>
          </div>

          {(portal?.invoices || []).map((inv: any) => (
            <div key={inv.id} className="border border-[#D5DBD7] rounded p-3 text-xs space-y-2">
              <div className="font-semibold text-[#1E3A5F]">
                {inv.invoice_no} — {inv.academic_year_label} (Balance: ₹{inv.balance})
              </div>
              <table className="w-full text-left">
                <thead className="bg-[#F4F6F3] text-[#5D676E]">
                  <tr>
                    <th className="p-1.5">Head</th>
                    <th className="p-1.5">Facility</th>
                    <th className="p-1.5">Net Payable</th>
                    <th className="p-1.5">Paid</th>
                    <th className="p-1.5">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {inv.lines.map((l: any) => (
                    <tr key={l.id} className="border-t border-[#F4F6F3]">
                      <td className="p-1.5">{l.fee_head_name}</td>
                      <td className="p-1.5 capitalize">{l.facility}</td>
                      <td className="p-1.5">₹{l.net_payable}</td>
                      <td className="p-1.5 text-[#1F7A4D]">₹{l.paid_amount}</td>
                      <td className="p-1.5 font-semibold text-[#B42318]">₹{l.balance}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
