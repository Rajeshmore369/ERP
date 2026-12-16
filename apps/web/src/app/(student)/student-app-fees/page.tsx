'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Button, Badge } from '@campus-erp/ui';

export default function StudentAndParentMobileAppFeesPage() {
  const [appMode, setAppMode] = useState<'student_app' | 'parent_app'>('student_app');
  const [selectedAyId, setSelectedAyId] = useState<string>('all');
  const [portal, setPortal] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAppPortal = useCallback(async () => {
    const qs = selectedAyId !== 'all' ? `?academic_year_id=${encodeURIComponent(selectedAyId)}` : '';
    const res = await fetch(`/api/v1/fees/student/dashboard${qs}`, { credentials: 'include' });
    if (res.ok) {
      setPortal(await res.json());
    }
  }, [selectedAyId]);

  useEffect(() => {
    loadAppPortal();
  }, [loadAppPortal]);

  const quickPayFacility = async (facility: string, amount: string) => {
    setError(null);
    setMsg(null);
    const res = await fetch('/api/v1/fees/student/online-orders', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student_id: portal?.student?.id, facility, amount }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.detail || json.message || 'Payment initiation failed');
      return;
    }
    setMsg(`Order ${json.checkout?.order_id} created for ${facility} fees (₹${amount})`);
    await loadAppPortal();
  };

  const downloadMobilePdf = async (payload: Record<string, any>, name: string) => {
    const res = await fetch('/api/v1/fees/student/print', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, student_id: portal?.student?.id }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.pdf_base64) {
      const bin = atob(json.pdf_base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
      setMsg(`Downloaded ${name}`);
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-4">
      {/* Mobile Header Switcher (360px friendly) */}
      <div className="bg-[#23362F] text-white rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs text-[#E3A21A] font-semibold">
              {appMode === 'student_app' ? 'Campus ERP Student App' : 'Campus ERP Parent App (Android & iOS)'}
            </div>
            <h1 className="text-lg font-bold">{portal?.student?.full_name || 'Student Fees'}</h1>
          </div>
          <div className="flex rounded bg-[#34503F] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setAppMode('student_app')}
              className={`px-2.5 py-1 rounded ${appMode === 'student_app' ? 'bg-[#E3A21A] text-[#22272B] font-semibold' : ''}`}
            >
              Student
            </button>
            <button
              type="button"
              onClick={() => setAppMode('parent_app')}
              className={`px-2.5 py-1 rounded ${appMode === 'parent_app' ? 'bg-[#E3A21A] text-[#22272B] font-semibold' : ''}`}
            >
              Parent
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs pt-2 border-t border-white/15">
          <span>Pending Dues: ₹{portal?.totals?.total_balance || '0.00'}</span>
          <select
            aria-label="Mobile Academic Year Filter"
            value={selectedAyId}
            onChange={(e) => setSelectedAyId(e.target.value)}
            className="bg-[#34503F] text-white rounded px-2 py-1 text-xs border border-white/20"
          >
            <option value="all">All Years</option>
            {(portal?.academic_years || []).map((ay: any) => (
              <option key={ay.id} value={ay.id}>
                {ay.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <div className="bg-[#FCE9E7] border border-[#B42318] text-[#B42318] p-3 rounded-lg text-xs">{error}</div>}
      {msg && <div className="bg-[#E5F3EB] border border-[#1F7A4D] text-[#1F7A4D] p-3 rounded-lg text-xs">{msg}</div>}

      {/* Academic, Hostel, Transport & Other Facility Cards */}
      <div className="bg-white border border-[#D5DBD7] rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#22272B]">Pay Facility & Head-wise Instalments</h2>
          <Button
            variant="secondary"
            onClick={() => downloadMobilePdf({ print_kind: 'fee_statement' }, 'mobile_fee_statement.pdf')}
          >
            Download Statement
          </Button>
        </div>
        {(portal?.facility_overview || []).map((f: any) => (
          <div key={f.facility} className="border border-[#D5DBD7] rounded-lg p-3 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold capitalize text-[#22272B]">{f.facility} Fees</div>
              <div className="text-[11px] text-[#5D676E]">
                Paid ₹{f.paid_amount} • Due <strong className="text-[#B42318]">₹{f.balance_amount}</strong>
              </div>
            </div>
            {f.balance_amount !== '0.00' && f.payment_allowed ? (
              <Button variant="primary" onClick={() => quickPayFacility(f.facility, f.balance_amount)}>
                Pay ₹{f.balance_amount}
              </Button>
            ) : (
              <Badge variant="success">Settled</Badge>
            )}
          </div>
        ))}
      </div>

      {/* Optional Fees */}
      {(portal?.optional_fee_offers || []).length > 0 && (
        <div className="bg-white border border-[#D5DBD7] rounded-xl p-4 space-y-2">
          <h2 className="text-sm font-semibold text-[#22272B]">Optional Fees</h2>
          {portal.optional_fee_offers.map((o: any) => (
            <div key={o.id} className="flex items-center justify-between text-xs border-t border-[#F4F6F3] pt-2">
              <span>{o.fee_head_name}</span>
              <Button
                variant="secondary"
                onClick={async () => {
                  const res = await fetch(`/api/v1/fees/student/optional-fees/${o.id}/pay`, {
                    method: 'POST',
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ student_id: portal?.student?.id }),
                  });
                  if (res.ok) {
                    setMsg(`Initiated payment for ${o.fee_head_name}`);
                    await loadAppPortal();
                  }
                }}
              >
                Pay ₹{o.amount}
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Download Fee Receipts & View Transaction Logs */}
      <div className="bg-white border border-[#D5DBD7] rounded-xl p-4 space-y-2">
        <h2 className="text-sm font-semibold text-[#22272B]">Fee Receipts & Transaction Logs</h2>
        {(portal?.receipts || []).map((r: any) => (
          <div key={r.id} className="flex items-center justify-between text-xs border-t border-[#F4F6F3] pt-2">
            <div>
              <div className="font-semibold">{r.receipt_no}</div>
              <div className="text-[11px] text-[#5D676E]">₹{r.amount} • {r.receipt_date_ist}</div>
            </div>
            <Button
              variant="quiet"
              onClick={() => downloadMobilePdf({ print_kind: 'fee_receipt', payment_id: r.id }, `${r.receipt_no}.pdf`)}
            >
              Download
            </Button>
          </div>
        ))}
        {(portal?.transaction_logs || []).slice(0, 3).map((tx: any) => (
          <div key={tx.id} className="flex items-center justify-between text-xs border-t border-[#F4F6F3] pt-2">
            <span className="font-mono text-[11px]">{tx.provider_order_id}</span>
            <Badge variant={tx.status === 'paid' ? 'success' : 'attention'}>
              {tx.status} • ₹{tx.amount}
            </Badge>
          </div>
        ))}
      </div>
    </div>
  );
}
