'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';
import { QuickCollectAndStructuresTabs } from './components/QuickCollectAndStructuresTabs';
import { InstalmentsReceiptsAndOpsTabs } from './components/InstalmentsReceiptsAndOpsTabs';
import { ReportsAndSettingsTabs } from './components/ReportsAndSettingsTabs';

export type FeesAdminTab =
  | 'dashboard'
  | 'quick_collect'
  | 'fee_structure'
  | 'instalments'
  | 'headwise_instalment'
  | 'challans'
  | 'fee_receipts'
  | 'general_receipts'
  | 'online_transactions'
  | 'payment_requests'
  | 'opening_balance'
  | 'category_changes'
  | 'reports'
  | 'settings';

const FEES_TABS: Array<{ id: FeesAdminTab; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'quick_collect', label: 'Quick Collect' },
  { id: 'fee_structure', label: 'Fee Structure' },
  { id: 'instalments', label: 'Fees Instalment' },
  { id: 'headwise_instalment', label: 'Headwise Instalment' },
  { id: 'challans', label: 'Challan' },
  { id: 'fee_receipts', label: 'Fee Receipt' },
  { id: 'general_receipts', label: 'General Receipt' },
  { id: 'online_transactions', label: 'Online Transaction Logs' },
  { id: 'payment_requests', label: 'Payment Request' },
  { id: 'opening_balance', label: 'Opening Balance' },
  { id: 'category_changes', label: 'Payment Category Change' },
  { id: 'reports', label: 'Reports' },
  { id: 'settings', label: 'Settings' },
];

export default function FeesAdminPage() {
  const [activeTab, setActiveTab] = useState<FeesAdminTab>('dashboard');
  const [selectedAyId, setSelectedAyId] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<any>(null);
  const [settings, setSettings] = useState<any>(null);
  const [structuresData, setStructuresData] = useState<{ data: any[]; total: number }>({ data: [], total: 0 });
  const [installmentsData, setInstallmentsData] = useState<{
    data: any[];
    templates: any[];
    fineRules: any[];
    fines: any[];
    notifications: any;
  }>({ data: [], templates: [], fineRules: [], fines: [], notifications: {} });
  const [challansData, setChallansData] = useState<{ data: any[] }>({ data: [] });
  const [receiptsData, setReceiptsData] = useState<{ data: any[] }>({ data: [] });
  const [generalReceiptsData, setGeneralReceiptsData] = useState<{ data: any[] }>({ data: [] });
  const [onlineTxData, setOnlineTxData] = useState<{ data: any[] }>({ data: [] });
  const [paymentRequestsData, setPaymentRequestsData] = useState<{ data: any[] }>({ data: [] });
  const [openingBalancesData, setOpeningBalancesData] = useState<{ data: any[] }>({ data: [] });
  const [categoryChangesData, setCategoryChangesData] = useState<{ data: any[] }>({ data: [] });
  const [reportsCatalog, setReportsCatalog] = useState<any[]>([]);
  const [optionalOffers, setOptionalOffers] = useState<any[]>([]);

  const fetchJson = async (url: string) => {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const err: any = new Error(body.detail || body.message || `HTTP ${res.status}`);
      err.code = body.code;
      err.status = res.status;
      throw err;
    }
    return res.json();
  };

  const refreshAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const ayQs = selectedAyId !== 'all' ? `?academic_year_id=${encodeURIComponent(selectedAyId)}` : '';
      const [
        dash,
        sett,
        structs,
        instList,
        instTmpls,
        fRules,
        fines,
        notifs,
        challans,
        receipts,
        genReceipts,
        onlineTx,
        payReqs,
        openBals,
        catChanges,
        repCat,
        optOffs,
      ] = await Promise.all([
        fetchJson(`/api/v1/fees/dashboard${ayQs}`),
        fetchJson('/api/v1/fees/settings'),
        fetchJson('/api/v1/fees/structures'),
        fetchJson('/api/v1/fees/installments'),
        fetchJson('/api/v1/fees/installment-templates'),
        fetchJson('/api/v1/fees/fine-rules'),
        fetchJson('/api/v1/fees/fines'),
        fetchJson('/api/v1/fees/installments/notifications'),
        fetchJson('/api/v1/fees/challans'),
        fetchJson('/api/v1/fees/receipts?include_cancelled=true'),
        fetchJson('/api/v1/fees/general-receipts?include_inactive=true'),
        fetchJson('/api/v1/fees/online-transactions'),
        fetchJson('/api/v1/fees/payment-requests'),
        fetchJson('/api/v1/fees/opening-balances'),
        fetchJson('/api/v1/fees/category-changes'),
        fetchJson('/api/v1/fees/reports/catalog'),
        fetchJson('/api/v1/fees/optional-fees'),
      ]);

      setDashboard(dash);
      setSettings(sett);
      setStructuresData({ data: structs.data || [], total: structs.total || 0 });
      setInstallmentsData({
        data: instList.data || [],
        templates: instTmpls.data || [],
        fineRules: fRules.data || [],
        fines: fines.data || [],
        notifications: notifs || {},
      });
      setChallansData({ data: challans.data || [] });
      setReceiptsData({ data: receipts.data || [] });
      setGeneralReceiptsData({ data: genReceipts.data || [] });
      setOnlineTxData({ data: onlineTx.data || [] });
      setPaymentRequestsData({ data: payReqs.data || [] });
      setOpeningBalancesData({ data: openBals.data || [] });
      setCategoryChangesData({ data: catChanges.data || [] });
      setReportsCatalog(repCat.reports || []);
      setOptionalOffers(optOffs.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load Fees & Online Payment module.');
    } finally {
      setLoading(false);
    }
  }, [selectedAyId]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const apiAction = async (url: string, method: string, body?: any, okMsg?: string) => {
    try {
      setError(null);
      setSuccessMsg(null);
      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.detail || json.message || `Action failed (${res.status})`);
      }
      if (okMsg) setSuccessMsg(okMsg);
      return json;
    } catch (err: any) {
      setError(err.message || 'Operation failed');
      throw err;
    }
  };

  const downloadCsv = async (url: string, filename: string) => {
    try {
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const contentType = res.headers.get('content-type') || '';
      let csvText = '';
      if (contentType.includes('application/json')) {
        const json = await res.json();
        csvText = json.csv || '';
      } else {
        csvText = await res.text();
      }
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(objUrl);
      setSuccessMsg(`Downloaded ${filename}`);
    } catch (err: any) {
      setError(err.message || 'Download failed');
    }
  };

  const printPdf = async (payload: Record<string, any>) => {
    const json = await apiAction('/api/v1/fees/print', 'POST', payload, 'Rendered PDF document');
    if (json?.pdf_base64 && typeof window !== 'undefined') {
      const bin = atob(json.pdf_base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `${payload.print_kind || 'fee_document'}.pdf`;
      a.click();
      URL.revokeObjectURL(objUrl);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fees and online payment"
        purpose="Fee structures, quick collect, instalments, concessions, scholarships, challans, Razorpay online payments, and Tally-ready fee reports."
        action={
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={() => setActiveTab('quick_collect')}>
              Quick Collect
            </Button>
            <Button variant="primary" onClick={refreshAll}>
              Refresh Data
            </Button>
          </div>
        }
      />

      {error && (
        <div role="alert" className="bg-[#FCE9E7] border border-[#B42318] text-[#B42318] px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="bg-[#E5F3EB] border border-[#1F7A4D] text-[#1F7A4D] px-4 py-2.5 rounded-lg text-sm flex items-center justify-between">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Unified V2 Module Navigation Tabs */}
      <nav aria-label="Fees module sections" className="bg-white border border-[#D5DBD7] rounded-lg p-2 flex flex-wrap gap-1.5">
        {FEES_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
              activeTab === tab.id
                ? 'bg-[#23362F] text-white font-semibold'
                : 'text-[#22272B] hover:bg-[#F4F6F3]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {loading && !dashboard ? (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-8 text-center text-sm text-[#5D676E]">
          Loading Fees & Online Payment ledger...
        </div>
      ) : (
        <>
          {['dashboard', 'quick_collect', 'fee_structure'].includes(activeTab) && (
            <QuickCollectAndStructuresTabs
              activeTab={activeTab}
              dashboard={dashboard}
              settings={settings}
              structuresData={structuresData}
              selectedAyId={selectedAyId}
              setSelectedAyId={setSelectedAyId}
              apiAction={apiAction}
              downloadCsv={downloadCsv}
              printPdf={printPdf}
              refreshAll={refreshAll}
            />
          )}

          {[
            'instalments',
            'headwise_instalment',
            'challans',
            'fee_receipts',
            'general_receipts',
            'online_transactions',
            'payment_requests',
            'opening_balance',
            'category_changes',
          ].includes(activeTab) && (
            <InstalmentsReceiptsAndOpsTabs
              activeTab={activeTab}
              settings={settings}
              structuresData={structuresData}
              installmentsData={installmentsData}
              challansData={challansData}
              receiptsData={receiptsData}
              generalReceiptsData={generalReceiptsData}
              onlineTxData={onlineTxData}
              paymentRequestsData={paymentRequestsData}
              openingBalancesData={openingBalancesData}
              categoryChangesData={categoryChangesData}
              apiAction={apiAction}
              downloadCsv={downloadCsv}
              printPdf={printPdf}
              refreshAll={refreshAll}
            />
          )}

          {['reports', 'settings'].includes(activeTab) && (
            <ReportsAndSettingsTabs
              activeTab={activeTab}
              settings={settings}
              reportsCatalog={reportsCatalog}
              optionalOffers={optionalOffers}
              apiAction={apiAction}
              downloadCsv={downloadCsv}
              printPdf={printPdf}
              refreshAll={refreshAll}
            />
          )}
        </>
      )}
    </div>
  );
}
