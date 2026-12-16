'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button } from '@campus-erp/ui';
import { VendorsAndProcurementTabs } from './components/VendorsAndProcurementTabs';
import { ExpensesCashbookReportsAndSettingsTabs } from './components/ExpensesCashbookReportsAndSettingsTabs';

export type AccountingAdminTab =
  | 'dashboard'
  | 'vendors'
  | 'purchase_requests'
  | 'purchase_orders'
  | 'expenses'
  | 'cashbook'
  | 'reports'
  | 'settings';

const ACCOUNTING_TABS: Array<{ id: AccountingAdminTab; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'vendors', label: 'Vendor Management' },
  { id: 'purchase_requests', label: 'Purchase Request' },
  { id: 'purchase_orders', label: 'Purchase Order' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'cashbook', label: 'Cashbook' },
  { id: 'reports', label: 'Report' },
  { id: 'settings', label: 'Account Setting' },
];

export default function AccountingAdminPage() {
  const [activeTab, setActiveTab] = useState<AccountingAdminTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<any>(null);
  const [settings, setSettings] = useState<any>(null);
  const [vendorsData, setVendorsData] = useState<{ data: any[]; total: number }>({ data: [], total: 0 });
  const [purchaseRequestsData, setPurchaseRequestsData] = useState<{ data: any[]; total: number }>({
    data: [],
    total: 0,
  });
  const [purchaseOrdersData, setPurchaseOrdersData] = useState<{ data: any[]; total: number }>({
    data: [],
    total: 0,
  });
  const [expensesData, setExpensesData] = useState<{ data: any[]; estimation_summary: any }>({
    data: [],
    estimation_summary: {},
  });
  const [cashbookData, setCashbookData] = useState<{ data: any[]; balance_summary: any }>({
    data: [],
    balance_summary: {},
  });
  const [journalData, setJournalData] = useState<{ data: any[] }>({ data: [] });
  const [reportsCatalog, setReportsCatalog] = useState<any[]>([]);

  const fetchJson = async (url: string) => {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || body.message || `HTTP ${res.status}`);
    }
    return res.json();
  };

  const refreshAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [dash, sett, vendors, prs, pos, expenses, cashbook, journals, repCat] = await Promise.all([
        fetchJson('/api/v1/accounting/dashboard'),
        fetchJson('/api/v1/accounting/settings'),
        fetchJson('/api/v1/accounting/vendors'),
        fetchJson('/api/v1/accounting/purchase-requests'),
        fetchJson('/api/v1/accounting/purchase-orders'),
        fetchJson('/api/v1/accounting/expenses'),
        fetchJson('/api/v1/accounting/cashbook?include_inactive=true'),
        fetchJson('/api/v1/accounting/journal-entries'),
        fetchJson('/api/v1/accounting/reports/catalog'),
      ]);

      setDashboard(dash);
      setSettings(sett);
      setVendorsData({ data: vendors.data || [], total: vendors.total || 0 });
      setPurchaseRequestsData({ data: prs.data || [], total: prs.total || 0 });
      setPurchaseOrdersData({ data: pos.data || [], total: pos.total || 0 });
      setExpensesData({
        data: expenses.data || [],
        estimation_summary: expenses.estimation_summary || {},
      });
      setCashbookData({
        data: cashbook.data || [],
        balance_summary: cashbook.balance_summary || {},
      });
      setJournalData({ data: journals.data || [] });
      setReportsCatalog(repCat.reports || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load Accounting and purchasing module.');
    } finally {
      setLoading(false);
    }
  }, []);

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
      const ct = res.headers.get('content-type') || '';
      const csvText = ct.includes('application/json') ? (await res.json()).csv || '' : await res.text();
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
    const json = await apiAction('/api/v1/accounting/print', 'POST', payload, 'Rendered PDF document');
    if (json?.pdf_base64 && typeof window !== 'undefined') {
      const bin = atob(json.pdf_base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `${payload.print_kind || 'accounting_document'}.pdf`;
      a.click();
      URL.revokeObjectURL(objUrl);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Accounting and purchasing"
        purpose="Vendors, purchase requests, quotation comparison, multi-level purchase order approvals, expenses & ledger postings, cashbook, and account settings."
        action={
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={() => setActiveTab('purchase_requests')}>
              New Purchase Request
            </Button>
            <Button variant="primary" onClick={refreshAll}>
              Refresh Workspace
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

      <nav
        aria-label="Accounting module sections"
        className="bg-white border border-[#D5DBD7] rounded-lg p-2 flex flex-wrap gap-1.5"
      >
        {ACCOUNTING_TABS.map((tab) => (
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
          Loading Accounting & Purchasing workspace...
        </div>
      ) : (
        <>
          {['dashboard', 'vendors', 'purchase_requests', 'purchase_orders'].includes(activeTab) && (
            <VendorsAndProcurementTabs
              activeTab={activeTab}
              dashboard={dashboard}
              settings={settings}
              vendorsData={vendorsData}
              purchaseRequestsData={purchaseRequestsData}
              purchaseOrdersData={purchaseOrdersData}
              apiAction={apiAction}
              downloadCsv={downloadCsv}
              printPdf={printPdf}
              refreshAll={refreshAll}
            />
          )}

          {['expenses', 'cashbook', 'reports', 'settings'].includes(activeTab) && (
            <ExpensesCashbookReportsAndSettingsTabs
              activeTab={activeTab}
              settings={settings}
              vendorsData={vendorsData}
              expensesData={expensesData}
              cashbookData={cashbookData}
              journalData={journalData}
              reportsCatalog={reportsCatalog}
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
