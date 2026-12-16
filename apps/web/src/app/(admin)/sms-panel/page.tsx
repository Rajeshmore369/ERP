'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, Dialog } from '@campus-erp/ui';

type SmsPanelTab =
  | 'dashboard'
  | 'users'
  | 'senders'
  | 'templates'
  | 'send'
  | 'reports'
  | 'settings';

export default function SmsPanelAdminPage() {
  const [activeTab, setActiveTab] = useState<SmsPanelTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Dashboard & Options
  const [dashboard, setDashboard] = useState<any>(null);
  const [options, setOptions] = useState<{
    users: any[];
    roles: any[];
    departments: any[];
    sections: any[];
  }>({ users: [], roles: [], departments: [], sections: [] });

  // User Registration (access_grant)
  const [registeredUsers, setRegisteredUsers] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userSheetOpen, setUserSheetOpen] = useState(false);
  const [userForm, setUserForm] = useState({
    user_id: '',
    channels: ['sms', 'email', 'whatsapp'],
    daily_limit: 500,
  });
  const [deleteGrantTarget, setDeleteGrantTarget] = useState<any | null>(null);

  // Sender IDs (sms_sender_id)
  const [senders, setSenders] = useState<any[]>([]);
  const [senderFilters, setSenderFilters] = useState({ search: '', status: 'all' });
  const [senderSheetOpen, setSenderSheetOpen] = useState(false);
  const [editingSenderId, setEditingSenderId] = useState<string | null>(null);
  const [senderForm, setSenderForm] = useState({
    sender_id: '',
    dlt_entity_id: '',
    status: 'approved',
  });
  const [deleteSenderTarget, setDeleteSenderTarget] = useState<any | null>(null);
  const [importSenderOpen, setImportSenderOpen] = useState(false);
  const [importSenderCsv, setImportSenderCsv] = useState('');

  // SMS, Email & WhatsApp Templates (message_template)
  const [templates, setTemplates] = useState<any[]>([]);
  const [templateFilters, setTemplateFilters] = useState({
    search: '',
    channel: 'all',
    is_approved: 'all',
  });
  const [templateSheetOpen, setTemplateSheetOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [templateForm, setTemplateForm] = useState({
    channel: 'sms',
    name: '',
    body: 'Dear {{student_name}}, your semester fee due date is {{due_date}}. - Campus ERP',
    dlt_template_id: '',
    sender_id: '',
    is_approved: true,
  });
  const [deleteTemplateTarget, setDeleteTemplateTarget] = useState<any | null>(null);

  // Send SMS / Email / WhatsApp
  const [sendForm, setSendForm] = useState({
    channel: 'sms' as 'sms' | 'email' | 'whatsapp',
    sender_id: '',
    template_id: '',
    to_addresses_text: '+919845012345',
    department_id: 'all',
    section_id: 'all',
    use_bulk_audience: false,
    target_group: 'students' as 'students' | 'staff' | 'all',
    subject: 'Campus ERP Official Notification',
    custom_body: '',
    student_name_var: 'Aarav Deshmukh',
    due_date_var: '31/12/2026',
  });

  // Delivery Reports (message)
  const [reports, setReports] = useState<any[]>([]);
  const [reportsTotal, setReportsTotal] = useState(0);
  const [reportFilters, setReportFilters] = useState({
    search: '',
    channel: 'all',
    status: 'all',
    provider_ref: 'all',
  });
  const [reportCols, setReportCols] = useState({
    channel: true,
    provider: true,
    sid: true,
    status: true,
    credits: true,
    sent_at: true,
    delivered_at: true,
  });
  const [colChooserOpen, setColChooserOpen] = useState(false);

  // SMS Settings (integration_account + module_setting) & Print Templates
  const [settingsData, setSettingsData] = useState<any>({
    integrations: [],
    settings: {
      default_sender_id: '',
      dlt_principal_entity_id: '',
      daily_sms_cap: 10000,
      credit_low_threshold: 500,
      unicode_sms_enabled: true,
      enable_whatsapp_fallback: false,
      default_reply_to_email: 'noreply@campus-erp.in',
    },
    webhooks: {},
  });
  const [printTemplates, setPrintTemplates] = useState<any[]>([]);
  const [editingPrintTemplate, setEditingPrintTemplate] = useState<any | null>(null);

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qsUsers = new URLSearchParams();
      if (userSearch) qsUsers.set('search', userSearch);

      const qsSenders = new URLSearchParams();
      if (senderFilters.search) qsSenders.set('search', senderFilters.search);
      if (senderFilters.status !== 'all') qsSenders.set('status', senderFilters.status);

      const qsTemplates = new URLSearchParams();
      if (templateFilters.search) qsTemplates.set('search', templateFilters.search);
      if (templateFilters.channel !== 'all') qsTemplates.set('channel', templateFilters.channel);
      if (templateFilters.is_approved !== 'all') qsTemplates.set('is_approved', templateFilters.is_approved);

      const qsReports = new URLSearchParams();
      if (reportFilters.search) qsReports.set('search', reportFilters.search);
      if (reportFilters.channel !== 'all') qsReports.set('channel', reportFilters.channel);
      if (reportFilters.status !== 'all') qsReports.set('status', reportFilters.status);
      if (reportFilters.provider_ref !== 'all') qsReports.set('provider_ref', reportFilters.provider_ref);

      const [dashRes, optsRes, usersRes, sendersRes, tmplsRes, repRes, setRes, prTmplRes] = await Promise.all([
        fetch('/api/v1/sms-panel/dashboard'),
        fetch('/api/v1/sms-panel/users/options'),
        fetch(`/api/v1/sms-panel/users?${qsUsers.toString()}`),
        fetch(`/api/v1/sms-panel/senders?${qsSenders.toString()}`),
        fetch(`/api/v1/sms-panel/templates?${qsTemplates.toString()}`),
        fetch(`/api/v1/sms-panel/delivery-reports?${qsReports.toString()}`),
        fetch('/api/v1/sms-panel/settings'),
        fetch('/api/v1/sms-panel/print-templates'),
      ]);

      if (!dashRes.ok) {
        const errBody = await dashRes.json().catch(() => ({}));
        setError(errBody.message || 'SMS, Email and WhatsApp module is disabled or inaccessible.');
        setLoading(false);
        return;
      }

      setDashboard(await dashRes.json());
      if (optsRes.ok) setOptions(await optsRes.json());
      if (usersRes.ok) {
        const u = await usersRes.json();
        setRegisteredUsers(u.data || []);
      }
      if (sendersRes.ok) {
        const s = await sendersRes.json();
        setSenders(s.data || []);
      }
      if (tmplsRes.ok) {
        const t = await tmplsRes.json();
        setTemplates(t.data || []);
      }
      if (repRes.ok) {
        const r = await repRes.json();
        setReports(r.data || []);
        setReportsTotal(r.total || 0);
      }
      if (setRes.ok) {
        setSettingsData(await setRes.json());
      }
      if (prTmplRes.ok) {
        const pt = await prTmplRes.json();
        setPrintTemplates(pt.data || []);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load SMS, Email and WhatsApp Panel.');
    } finally {
      setLoading(false);
    }
  }, [userSearch, senderFilters, templateFilters, reportFilters]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handlers
  const handleRegisterUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/v1/sms-panel/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(userForm),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.message || 'Could not register user.');
      return;
    }
    setUserSheetOpen(false);
    notify('Registered staff user for SMS, Email and WhatsApp dispatch.');
    loadData();
  };

  const handleDeleteGrant = async () => {
    if (!deleteGrantTarget) return;
    const res = await fetch(`/api/v1/sms-panel/users/${deleteGrantTarget.id}`, { method: 'DELETE' });
    if (res.ok) {
      setDeleteGrantTarget(null);
      notify('Removed user dispatch registration.');
      loadData();
    }
  };

  const handleSaveSender = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingSenderId ? `/api/v1/sms-panel/senders/${editingSenderId}` : '/api/v1/sms-panel/senders';
    const method = editingSenderId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(senderForm),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.message || 'Could not save DLT Sender ID.');
      return;
    }
    setSenderSheetOpen(false);
    setEditingSenderId(null);
    notify(`Saved DLT Sender ID "${body.sender_id}" (${body.status}).`);
    loadData();
  };

  const handleDeleteSender = async () => {
    if (!deleteSenderTarget) return;
    const res = await fetch(`/api/v1/sms-panel/senders/${deleteSenderTarget.id}`, { method: 'DELETE' });
    if (res.ok) {
      setDeleteSenderTarget(null);
      notify('Deleted DLT Sender ID.');
      loadData();
    }
  };

  const handleImportSenders = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/v1/sms-panel/senders/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csvContent: importSenderCsv }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.message || 'Sender CSV import failed.');
      return;
    }
    setImportSenderOpen(false);
    setImportSenderCsv('');
    notify(`Imported ${body.okRows}/${body.totalRows} Sender IDs (${body.errorRows} errors).`);
    loadData();
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingTemplateId
      ? `/api/v1/sms-panel/templates/${editingTemplateId}`
      : '/api/v1/sms-panel/templates';
    const method = editingTemplateId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...templateForm,
        sender_id: templateForm.sender_id || null,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.message || 'Could not save message template.');
      return;
    }
    setTemplateSheetOpen(false);
    setEditingTemplateId(null);
    notify(`Saved ${body.channel.toUpperCase()} template "${body.name}".`);
    loadData();
  };

  const handleDeleteTemplate = async () => {
    if (!deleteTemplateTarget) return;
    const res = await fetch(`/api/v1/sms-panel/templates/${deleteTemplateTarget.id}`, { method: 'DELETE' });
    if (res.ok) {
      setDeleteTemplateTarget(null);
      notify('Deleted message template.');
      loadData();
    }
  };

  const handleSendMessages = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const addresses = sendForm.to_addresses_text
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: Record<string, any> = {
      channel: sendForm.channel,
      template_id: sendForm.template_id || undefined,
      sender_id: sendForm.sender_id || undefined,
      to_addresses: addresses,
      subject: sendForm.channel === 'email' ? sendForm.subject : undefined,
      body: !sendForm.template_id ? sendForm.custom_body : undefined,
      variables: {
        student_name: sendForm.student_name_var,
        due_date: sendForm.due_date_var,
      },
    };

    if (sendForm.use_bulk_audience) {
      payload.audience = {
        target_group: sendForm.target_group,
        department_ids: sendForm.department_id !== 'all' ? [Number(sendForm.department_id)] : [],
        section_ids: sendForm.section_id !== 'all' ? [Number(sendForm.section_id)] : [],
      };
    }

    const res = await fetch('/api/v1/sms-panel/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.message || 'Message dispatch failed.');
      return;
    }
    notify(
      `Dispatched ${body.sentCount} ${body.channel.toUpperCase()} message(s) via ${body.provider} (${body.totalCreditsUsed} credit(s)).`
    );
    loadData();
  };

  const handleExportReportsCsv = async () => {
    const qs = new URLSearchParams();
    if (reportFilters.search) qs.set('search', reportFilters.search);
    if (reportFilters.channel !== 'all') qs.set('channel', reportFilters.channel);
    if (reportFilters.status !== 'all') qs.set('status', reportFilters.status);
    if (reportFilters.provider_ref !== 'all') qs.set('provider_ref', reportFilters.provider_ref);
    const res = await fetch(`/api/v1/sms-panel/delivery-reports/export?${qs.toString()}`);
    if (res.ok) {
      const body = await res.json();
      notify(`Exported ${body.rowCount} delivery report row(s) to CSV (Job #${body.jobId}).`);
    }
  };

  const handlePrintPdf = async (reportCode: 'delivery_report' | 'senders_register') => {
    const res = await fetch('/api/v1/sms-panel/print', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ report_code: reportCode, filters: reportFilters }),
    });
    if (res.ok) {
      const body = await res.json();
      notify(`Rendered PDF using "${body.templateName}" (Job #${body.jobId}).`);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/v1/sms-panel/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settingsData.settings),
    });
    if (res.ok) {
      setSettingsData(await res.json());
      notify('Saved SMS, Email and WhatsApp settings.');
    }
  };

  const handleSavePrintTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPrintTemplate) return;
    const res = await fetch(`/api/v1/sms-panel/print-templates/${editingPrintTemplate.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: editingPrintTemplate.name,
        orientation: editingPrintTemplate.orientation,
        body_html: editingPrintTemplate.body_html,
      }),
    });
    if (res.ok) {
      setEditingPrintTemplate(null);
      notify('Updated printable Delivery Report template.');
      loadData();
    }
  };

  const statusBadge = (st: string): 'success' | 'attention' | 'danger' | 'info' | 'neutral' => {
    if (st === 'approved' || st === 'delivered') return 'success';
    if (st === 'pending' || st === 'queued') return 'attention';
    if (st === 'rejected' || st === 'failed') return 'danger';
    if (st === 'sent') return 'info';
    return 'neutral';
  };

  const tabs: Array<{ id: SmsPanelTab; label: string }> = [
    { id: 'dashboard', label: 'SMS Dashboard' },
    { id: 'users', label: 'User Registration' },
    { id: 'senders', label: 'Sender ID' },
    { id: 'templates', label: 'SMS Template(s)' },
    { id: 'send', label: 'Send SMS, Email & WhatsApp' },
    { id: 'reports', label: 'SMS Delivery Reports' },
    { id: 'settings', label: 'SMS Settings' },
  ];

  const kpis = dashboard?.kpis || {};
  const approvedSenders = senders.filter((s) => s.status === 'approved');
  const channelTemplates = templates.filter(
    (t) => t.channel === sendForm.channel && (sendForm.channel === 'email' || t.is_approved)
  );

  return (
    <div className="space-y-6" data-testid="sms-panel-admin-page">
      <PageHeader
        title="SMS, email and WhatsApp"
        purpose="Register India TRAI DLT Sender IDs, manage approved SMS, Resend email and WhatsApp templates, authorize staff senders, dispatch messages, and audit real-time delivery reports."
        breadcrumbs={[{ label: 'Student & Campus Life' }, { label: 'SMS, email and WhatsApp' }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => handlePrintPdf('delivery_report')}
              data-testid="sms-print-report-btn"
            >
              Print delivery report PDF
            </Button>
            <Button
              variant="primary"
              onClick={() => setActiveTab('send')}
              data-testid="goto-send-sms-btn"
            >
              Compose & send message
            </Button>
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="rounded-md border border-[#B42318] bg-[#FCE9E7] px-4 py-3 text-sm text-[#B42318]"
        >
          {error}
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          className="rounded-md border border-[#1F7A4D] bg-[#E5F3EB] px-4 py-3 text-sm text-[#1F7A4D]"
        >
          {successMsg}
        </div>
      )}

      {/* Sub-module Tabs */}
      <div
        role="tablist"
        aria-label="SMS, Email and WhatsApp sub-modules"
        className="flex flex-wrap gap-1.5 border-b border-[#D5DBD7] pb-2"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={activeTab === t.id}
            data-testid={`tab-${t.id}`}
            onClick={() => setActiveTab(t.id)}
            className={`px-3.5 py-2 rounded-md text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
              activeTab === t.id
                ? 'bg-[#1E3A5F] text-white'
                : 'bg-white text-[#22272B] border border-[#D5DBD7] hover:bg-[#E6ECF3]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ===================================================================== */}
      {/* 1. SMS DASHBOARD (Overview)                                           */}
      {/* ===================================================================== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6" data-testid="sms-dashboard-panel">
          <section aria-label="SMS Dashboard KPIs" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
              <div className="text-xs font-medium text-[#5D676E] uppercase">Approved DLT Sender IDs</div>
              <div className="text-2xl font-bold text-[#1E3A5F] mt-1" data-testid="kpi-approved-senders">
                {kpis.approved_senders ?? 0}
              </div>
              <div className="text-xs text-[#5D676E] mt-1">
                {kpis.pending_senders ?? 0} pending of {kpis.total_senders ?? 0} headers
              </div>
            </div>
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
              <div className="text-xs font-medium text-[#5D676E] uppercase">Approved DLT Templates</div>
              <div className="text-2xl font-bold text-[#22272B] mt-1" data-testid="kpi-approved-templates">
                {kpis.approved_sms_templates ?? 0}
              </div>
              <div className="text-xs text-[#5D676E] mt-1">
                {kpis.email_templates ?? 0} email • {kpis.whatsapp_templates ?? 0} WhatsApp
              </div>
            </div>
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
              <div className="text-xs font-medium text-[#5D676E] uppercase">Messages Dispatched</div>
              <div className="text-2xl font-bold text-[#22272B] mt-1" data-testid="kpi-total-messages">
                {kpis.total_messages ?? 0}
              </div>
              <div className="text-xs text-[#5D676E] mt-1">
                {kpis.delivered_messages ?? 0} delivered • {kpis.failed_messages ?? 0} failed
              </div>
            </div>
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
              <div className="text-xs font-medium text-[#5D676E] uppercase">Delivery Rate</div>
              <div className="text-2xl font-bold text-[#1F7A4D] mt-1">{kpis.delivery_rate_pct ?? 0}%</div>
              <div className="text-xs text-[#5D676E] mt-1">Verified via Twilio & Resend callbacks</div>
            </div>
            <div className="bg-[#FBF1DA] border border-[#E3A21A] rounded-lg p-4">
              <div className="text-xs font-semibold text-[#22272B] uppercase">SMS Credits Used</div>
              <div className="text-2xl font-bold text-[#1E3A5F] mt-1" data-testid="kpi-credits-used">
                {kpis.total_credits_used ?? 0}
              </div>
              <div className="text-xs text-[#5D676E] mt-1">
                {kpis.registered_users_count ?? 0} registered staff sender(s)
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-[#D5DBD7] rounded-lg p-5">
              <h2 className="text-base font-semibold text-[#22272B] mb-3">Connected gateway accounts</h2>
              {!dashboard?.integrations?.length ? (
                <p className="text-sm text-[#5D676E]">
                  Twilio SMS and Resend Email gateways route automatically using your college&rsquo;s platform
                  integration accounts.
                </p>
              ) : (
                <ul className="divide-y divide-[#D5DBD7]">
                  {dashboard.integrations.map((acc: any) => (
                    <li key={acc.id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium text-[#22272B] uppercase">
                          {acc.kind} — {acc.provider}
                        </div>
                        <div className="text-xs text-[#5D676E]">Secret ref: {acc.secret_ref_masked}</div>
                      </div>
                      <Badge variant={acc.is_active ? 'success' : 'neutral'}>
                        {acc.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="bg-white border border-[#D5DBD7] rounded-lg p-5">
              <h2 className="text-base font-semibold text-[#22272B] mb-3">Recent message deliveries</h2>
              {!dashboard?.recentMessages?.length ? (
                <p className="text-sm text-[#5D676E]">No messages dispatched yet.</p>
              ) : (
                <ul className="divide-y divide-[#D5DBD7]">
                  {dashboard.recentMessages.slice(0, 6).map((m: any) => (
                    <li key={m.id} className="py-2.5 flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-medium text-[#22272B]">
                          [{m.channel.toUpperCase()}] {m.to_address}
                        </div>
                        <div className="text-xs text-[#5D676E] line-clamp-1">
                          {m.provider_ref} • {m.sent_at_ist || 'Queued'}
                        </div>
                      </div>
                      <Badge variant={statusBadge(m.status)}>{m.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2. USER REGISTRATION (Understand Overview + Add User)                 */}
      {/* ===================================================================== */}
      {activeTab === 'users' && (
        <div className="space-y-4" data-testid="user-registration-panel">
          <section className="bg-white border border-[#D5DBD7] rounded-lg p-5">
            <h2 className="text-base font-semibold text-[#22272B]">Overview of user registration</h2>
            <p className="text-sm text-[#5D676E] mt-1">
              Authorize designated administrative and faculty staff members to send transactional DLT SMS, Resend emails,
              and WhatsApp notifications on behalf of the college, with per-user channel controls and daily dispatch
              quotas stored in shared access grants.
            </p>
          </section>

          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              aria-label="Search registered users"
              placeholder="Search user name or email..."
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm w-64"
            />
            <Button
              variant="primary"
              onClick={() => {
                setUserForm({
                  user_id: options.users[0]?.id ? String(options.users[0].id) : '',
                  channels: ['sms', 'email', 'whatsapp'],
                  daily_limit: 500,
                });
                setUserSheetOpen(true);
              }}
              data-testid="add-registered-user-btn"
            >
              Add user
            </Button>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
            {registeredUsers.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">
                No non-admin staff registered yet. Click &ldquo;Add user&rdquo; to authorize a staff sender.
              </div>
            ) : (
              <table className="w-full text-[13px] leading-[18px]" data-testid="registered-users-table">
                <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left text-[#5D676E]">
                  <tr>
                    <th className="py-2.5 px-4">User / Role</th>
                    <th className="py-2.5 px-3">Allowed Channels</th>
                    <th className="py-2.5 px-3">Daily Limit</th>
                    <th className="py-2.5 px-3">Granted On (IST)</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {registeredUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#22272B]">{u.user_name || u.role_name || u.username}</div>
                        <div className="text-xs text-[#5D676E]">{u.username || u.role_code}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1">
                          {(u.channels || []).map((ch: string) => (
                            <Badge key={ch} variant="info">
                              {ch.toUpperCase()}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3">{u.daily_limit} / day</td>
                      <td className="py-3 px-3">{u.granted_at_ist || '—'}</td>
                      <td className="py-3 px-4 text-right">
                        <Button variant="quiet" onClick={() => setDeleteGrantTarget(u)}>
                          Remove user
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 3. SENDER ID (Understand Overview of Sender ID Screen + CRUD)         */}
      {/* ===================================================================== */}
      {activeTab === 'senders' && (
        <div className="space-y-4" data-testid="sender-id-panel">
          <section className="bg-white border border-[#D5DBD7] rounded-lg p-5">
            <h2 className="text-base font-semibold text-[#22272B]">Overview of DLT Sender ID headers</h2>
            <p className="text-sm text-[#5D676E] mt-1">
              In compliance with TRAI India Distributed Ledger Technology (DLT) regulations, every transactional SMS
              must carry an approved 6-character Sender ID header linked to your institution&rsquo;s Principal Entity ID.
            </p>
          </section>

          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                aria-label="Search Sender IDs"
                placeholder="Search header or DLT Entity ID..."
                value={senderFilters.search}
                onChange={(e) => setSenderFilters({ ...senderFilters, search: e.target.value })}
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm w-60"
              />
              <select
                aria-label="Filter Sender ID status"
                value={senderFilters.status}
                onChange={(e) => setSenderFilters({ ...senderFilters, status: e.target.value })}
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              >
                <option value="all">All statuses</option>
                <option value="approved">Approved</option>
                <option value="pending">Pending</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => setImportSenderOpen(true)}>
                Import CSV
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setEditingSenderId(null);
                  setSenderForm({ sender_id: '', dlt_entity_id: '', status: 'approved' });
                  setSenderSheetOpen(true);
                }}
                data-testid="add-sender-id-btn"
              >
                Register Sender ID
              </Button>
            </div>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
            {senders.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">
                No DLT Sender IDs registered yet. Click &ldquo;Register Sender ID&rdquo; to add your 6-character header.
              </div>
            ) : (
              <table className="w-full text-[13px] leading-[18px]" data-testid="senders-table">
                <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left text-[#5D676E]">
                  <tr>
                    <th className="py-2.5 px-4">Sender Header</th>
                    <th className="py-2.5 px-3">DLT Principal Entity ID</th>
                    <th className="py-2.5 px-3">Gateway</th>
                    <th className="py-2.5 px-3">Linked Templates</th>
                    <th className="py-2.5 px-3">DLT Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {senders.map((s) => (
                    <tr key={s.id}>
                      <td className="py-3 px-4 font-mono font-bold text-[#1E3A5F]">{s.sender_id}</td>
                      <td className="py-3 px-3 font-mono text-xs">{s.dlt_entity_id || '—'}</td>
                      <td className="py-3 px-3 uppercase">{s.account_provider || 'twilio'}</td>
                      <td className="py-3 px-3">{s.template_count ?? 0}</td>
                      <td className="py-3 px-3">
                        <Badge variant={statusBadge(s.status)}>{s.status}</Badge>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setEditingSenderId(String(s.id));
                            setSenderForm({
                              sender_id: s.sender_id,
                              dlt_entity_id: s.dlt_entity_id || '',
                              status: s.status,
                            });
                            setSenderSheetOpen(true);
                          }}
                        >
                          Edit
                        </Button>
                        <Button variant="quiet" onClick={() => setDeleteSenderTarget(s)}>
                          Delete
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 4. SMS TEMPLATE(S) (Overview, Add, Edit, Delete Template)             */}
      {/* ===================================================================== */}
      {activeTab === 'templates' && (
        <div className="space-y-4" data-testid="sms-templates-panel">
          <section className="bg-white border border-[#D5DBD7] rounded-lg p-5">
            <h2 className="text-base font-semibold text-[#22272B]">Overview of SMS, email and WhatsApp templates</h2>
            <p className="text-sm text-[#5D676E] mt-1">
              Manage DLT-registered SMS templates (compatible with Twilio and Indian DLT operator portals), Resend HTML
              email templates, and approved WhatsApp notification templates with merge variables.
            </p>
          </section>

          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                aria-label="Search templates"
                placeholder="Search template name, DLT ID or content..."
                value={templateFilters.search}
                onChange={(e) => setTemplateFilters({ ...templateFilters, search: e.target.value })}
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm w-64"
              />
              <select
                aria-label="Filter template channel"
                value={templateFilters.channel}
                onChange={(e) => setTemplateFilters({ ...templateFilters, channel: e.target.value })}
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              >
                <option value="all">All channels</option>
                <option value="sms">SMS (DLT)</option>
                <option value="email">Email (Resend)</option>
                <option value="whatsapp">WhatsApp</option>
              </select>
            </div>
            <Button
              variant="primary"
              onClick={() => {
                setEditingTemplateId(null);
                setTemplateForm({
                  channel: 'sms',
                  name: '',
                  body: 'Dear {{student_name}}, your fee due date is {{due_date}}. - Campus ERP',
                  dlt_template_id: '',
                  sender_id: approvedSenders[0]?.id ? String(approvedSenders[0].id) : '',
                  is_approved: true,
                });
                setTemplateSheetOpen(true);
              }}
              data-testid="add-sms-template-btn"
            >
              Add template
            </Button>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
            {templates.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">
                No templates configured yet. Click &ldquo;Add template&rdquo; to register a DLT SMS, Resend Email, or
                WhatsApp template.
              </div>
            ) : (
              <table className="w-full text-[13px] leading-[18px]" data-testid="templates-table">
                <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left text-[#5D676E]">
                  <tr>
                    <th className="py-2.5 px-4">Template Name & Content</th>
                    <th className="py-2.5 px-3">Channel</th>
                    <th className="py-2.5 px-3">DLT Template ID</th>
                    <th className="py-2.5 px-3">Sender Header</th>
                    <th className="py-2.5 px-3">Approval</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {templates.map((t) => (
                    <tr key={t.id}>
                      <td className="py-3 px-4 max-w-md">
                        <div className="font-medium text-[#22272B]">{t.name}</div>
                        <div className="text-xs text-[#5D676E] line-clamp-2 mt-0.5">{t.body}</div>
                      </td>
                      <td className="py-3 px-3 uppercase font-medium">{t.channel}</td>
                      <td className="py-3 px-3 font-mono text-xs">{t.dlt_template_id || '—'}</td>
                      <td className="py-3 px-3 font-mono">{t.sender_header || '—'}</td>
                      <td className="py-3 px-3">
                        <Badge variant={t.is_approved ? 'success' : 'attention'}>
                          {t.is_approved ? 'Approved' : 'Pending'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setEditingTemplateId(String(t.id));
                            setTemplateForm({
                              channel: t.channel,
                              name: t.name,
                              body: t.body,
                              dlt_template_id: t.dlt_template_id || '',
                              sender_id: t.sender_id ? String(t.sender_id) : '',
                              is_approved: Boolean(t.is_approved),
                            });
                            setTemplateSheetOpen(true);
                          }}
                        >
                          Edit
                        </Button>
                        <Button variant="quiet" onClick={() => setDeleteTemplateTarget(t)}>
                          Delete
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 5. SEND SMS, EMAIL & WHATSAPP (Understand Overview of Send SMS)       */}
      {/* ===================================================================== */}
      {activeTab === 'send' && (
        <div className="space-y-5" data-testid="send-sms-panel">
          <section className="bg-white border border-[#D5DBD7] rounded-lg p-5">
            <h2 className="text-base font-semibold text-[#22272B]">Overview of message dispatch</h2>
            <p className="text-sm text-[#5D676E] mt-1">
              SMS dispatches strictly through <strong>Twilio</strong> using an approved India DLT Sender ID and DLT
              Template ID. Email dispatches strictly through <strong>Resend</strong>. Every recipient dispatch writes an
              auditable row in <code>message</code> and updates automatically on delivery callbacks.
            </p>
          </section>

          <form
            onSubmit={handleSendMessages}
            className="bg-white border border-[#D5DBD7] rounded-lg p-6 space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="block text-sm font-medium text-[#22272B]">
                Channel
                <select
                  value={sendForm.channel}
                  onChange={(e) =>
                    setSendForm({
                      ...sendForm,
                      channel: e.target.value as any,
                      template_id: '',
                    })
                  }
                  className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                  data-testid="send-channel-select"
                >
                  <option value="sms">SMS (Twilio + India DLT)</option>
                  <option value="email">Email (Resend)</option>
                  <option value="whatsapp">WhatsApp</option>
                </select>
              </label>

              {sendForm.channel === 'sms' && (
                <label className="block text-sm font-medium text-[#22272B]">
                  Approved DLT Sender ID
                  <select
                    required
                    value={sendForm.sender_id}
                    onChange={(e) => setSendForm({ ...sendForm, sender_id: e.target.value })}
                    className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                    data-testid="send-sender-select"
                  >
                    <option value="">Select approved Sender ID...</option>
                    {approvedSenders.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.sender_id} (DLT Entity: {s.dlt_entity_id})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="block text-sm font-medium text-[#22272B]">
                {sendForm.channel === 'sms' ? 'Approved DLT SMS Template' : 'Approved Template'}
                <select
                  required={sendForm.channel !== 'email'}
                  value={sendForm.template_id}
                  onChange={(e) => setSendForm({ ...sendForm, template_id: e.target.value })}
                  className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                  data-testid="send-template-select"
                >
                  <option value="">
                    {sendForm.channel === 'email' ? 'Custom email body or choose template...' : 'Select approved template...'}
                  </option>
                  {channelTemplates.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.name} {t.dlt_template_id ? `(DLT: ${t.dlt_template_id})` : ''}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {sendForm.channel === 'email' && (
              <label className="block text-sm font-medium text-[#22272B]">
                Email subject
                <input
                  type="text"
                  value={sendForm.subject}
                  onChange={(e) => setSendForm({ ...sendForm, subject: e.target.value })}
                  className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                />
              </label>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block text-sm font-medium text-[#22272B]">
                Recipient addresses (comma or newline separated)
                <textarea
                  rows={3}
                  value={sendForm.to_addresses_text}
                  onChange={(e) => setSendForm({ ...sendForm, to_addresses_text: e.target.value })}
                  placeholder={sendForm.channel === 'email' ? 'student@demo.edu' : '+919845012345'}
                  className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm font-mono"
                />
              </label>

              <div className="bg-[#F4F6F3] border border-[#D5DBD7] rounded p-3 space-y-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#22272B]">
                  <input
                    type="checkbox"
                    checked={sendForm.use_bulk_audience}
                    onChange={(e) => setSendForm({ ...sendForm, use_bulk_audience: e.target.checked })}
                  />
                  Include bulk college audience (Department / Section)
                </label>
                {sendForm.use_bulk_audience && (
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      aria-label="Target group"
                      value={sendForm.target_group}
                      onChange={(e) => setSendForm({ ...sendForm, target_group: e.target.value as any })}
                      className="rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                    >
                      <option value="students">Students</option>
                      <option value="staff">Staff</option>
                      <option value="all">Both</option>
                    </select>
                    <select
                      aria-label="Filter department"
                      value={sendForm.department_id}
                      onChange={(e) => setSendForm({ ...sendForm, department_id: e.target.value })}
                      className="rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                    >
                      <option value="all">All depts</option>
                      {options.departments.map((d: any) => (
                        <option key={d.id} value={String(d.id)}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter section"
                      value={sendForm.section_id}
                      onChange={(e) => setSendForm({ ...sendForm, section_id: e.target.value })}
                      className="rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                    >
                      <option value="all">All sections</option>
                      {options.sections.map((s: any) => (
                        <option key={s.id} value={String(s.id)}>
                          {s.program_code} - {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <label className="text-xs text-[#22272B]">
                    Variable: student_name
                    <input
                      type="text"
                      value={sendForm.student_name_var}
                      onChange={(e) => setSendForm({ ...sendForm, student_name_var: e.target.value })}
                      className="mt-0.5 w-full rounded border border-[#D5DBD7] bg-white px-2 py-1 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[#22272B]">
                    Variable: due_date
                    <input
                      type="text"
                      value={sendForm.due_date_var}
                      onChange={(e) => setSendForm({ ...sendForm, due_date_var: e.target.value })}
                      className="mt-0.5 w-full rounded border border-[#D5DBD7] bg-white px-2 py-1 text-xs"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[#D5DBD7] pt-4">
              <div className="text-xs text-[#5D676E]">
                Routing gateway:{' '}
                <strong>
                  {sendForm.channel === 'sms'
                    ? 'Twilio SMS (DLT Enforced)'
                    : sendForm.channel === 'email'
                    ? 'Resend Email'
                    : 'WhatsApp Business Gateway'}
                </strong>
              </div>
              <Button type="submit" variant="primary" data-testid="dispatch-message-btn">
                Send {sendForm.channel.toUpperCase()} message
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 6. SMS DELIVERY REPORTS (Report)                                      */}
      {/* ===================================================================== */}
      {activeTab === 'reports' && (
        <div className="space-y-4" data-testid="delivery-reports-panel">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                aria-label="Search delivery reports"
                placeholder="Search recipient, SID or error..."
                value={reportFilters.search}
                onChange={(e) => setReportFilters({ ...reportFilters, search: e.target.value })}
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm w-60"
              />
              <select
                aria-label="Filter report channel"
                value={reportFilters.channel}
                onChange={(e) => setReportFilters({ ...reportFilters, channel: e.target.value })}
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              >
                <option value="all">All channels</option>
                <option value="sms">SMS</option>
                <option value="email">Email</option>
                <option value="whatsapp">WhatsApp</option>
              </select>
              <select
                aria-label="Filter delivery status"
                value={reportFilters.status}
                onChange={(e) => setReportFilters({ ...reportFilters, status: e.target.value })}
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              >
                <option value="all">All statuses</option>
                <option value="queued">Queued</option>
                <option value="sent">Sent</option>
                <option value="delivered">Delivered</option>
                <option value="failed">Failed</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="quiet" onClick={() => setColChooserOpen((v) => !v)}>
                Columns
              </Button>
              <Button variant="secondary" onClick={handleExportReportsCsv}>
                Export CSV
              </Button>
              <Button variant="secondary" onClick={() => handlePrintPdf('delivery_report')}>
                Print PDF
              </Button>
            </div>
          </div>

          {colChooserOpen && (
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-3 flex flex-wrap gap-4 text-xs">
              {Object.entries(reportCols).map(([k, val]) => (
                <label key={k} className="flex items-center gap-1.5 capitalize">
                  <input
                    type="checkbox"
                    checked={val}
                    onChange={(e) => setReportCols({ ...reportCols, [k]: e.target.checked })}
                  />
                  {k.replace(/_/g, ' ')}
                </label>
              ))}
            </div>
          )}

          <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">Loading delivery reports...</div>
            ) : reports.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">
                No message delivery logs match the selected filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[13px] leading-[18px]" data-testid="delivery-reports-table">
                  <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left text-[#5D676E]">
                    <tr>
                      <th className="py-2.5 px-4">Recipient & Message</th>
                      {reportCols.channel && <th className="py-2.5 px-3">Channel</th>}
                      {reportCols.provider && <th className="py-2.5 px-3">Provider</th>}
                      {reportCols.sid && <th className="py-2.5 px-3">Provider Message ID</th>}
                      {reportCols.status && <th className="py-2.5 px-3">Status</th>}
                      {reportCols.credits && <th className="py-2.5 px-3">Credits</th>}
                      {reportCols.sent_at && <th className="py-2.5 px-3">Sent (IST)</th>}
                      {reportCols.delivered_at && <th className="py-2.5 px-3">Delivered / Error</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DBD7]">
                    {reports.map((r) => (
                      <tr key={r.id}>
                        <td className="py-3 px-4 max-w-sm">
                          <div className="font-medium text-[#22272B]">{r.to_address}</div>
                          <div className="text-xs text-[#5D676E] line-clamp-1">{r.body}</div>
                        </td>
                        {reportCols.channel && <td className="py-3 px-3 uppercase">{r.channel}</td>}
                        {reportCols.provider && <td className="py-3 px-3 uppercase">{r.provider_ref || '—'}</td>}
                        {reportCols.sid && (
                          <td className="py-3 px-3 font-mono text-xs">{r.provider_message_id || '—'}</td>
                        )}
                        {reportCols.status && (
                          <td className="py-3 px-3">
                            <Badge variant={statusBadge(r.status)}>{r.status}</Badge>
                          </td>
                        )}
                        {reportCols.credits && <td className="py-3 px-3">{r.credits_used ?? 1}</td>}
                        {reportCols.sent_at && <td className="py-3 px-3">{r.sent_at_ist || '—'}</td>}
                        {reportCols.delivered_at && (
                          <td className="py-3 px-3 text-xs">
                            {r.error ? (
                              <span className="text-[#B42318]">{r.error}</span>
                            ) : (
                              r.delivered_at_ist || 'Awaiting callback'
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="px-4 py-2.5 bg-[#F4F6F3] border-t border-[#D5DBD7] text-xs text-[#5D676E]">
              Showing {reports.length} of {reportsTotal} delivery record(s)
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 7. SMS SETTINGS (Understand SMS Setting Screen)                       */}
      {/* ===================================================================== */}
      {activeTab === 'settings' && (
        <div className="space-y-6" data-testid="sms-settings-panel">
          <section className="bg-white border border-[#D5DBD7] rounded-lg p-5">
            <h2 className="text-base font-semibold text-[#22272B]">Overview of SMS, email and WhatsApp settings</h2>
            <p className="text-sm text-[#5D676E] mt-1">
              Review your college&rsquo;s platform-provisioned Twilio SMS, Resend Email, and WhatsApp integration
              accounts (secrets are stored solely as secret-store pointers, never in plain text), webhook callback URLs,
              DLT Principal Entity defaults, and daily credit caps.
            </p>
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-[#F4F6F3] p-3 rounded border border-[#D5DBD7]">
              <div>
                <strong>Twilio Status Callback URL:</strong>{' '}
                <code>{settingsData.webhooks?.twilio_status_callback_path}</code>
              </div>
              <div>
                <strong>Resend Webhook URL:</strong> <code>{settingsData.webhooks?.resend_webhook_path}</code>
              </div>
            </div>
          </section>

          <form
            onSubmit={handleSaveSettings}
            className="bg-white border border-[#D5DBD7] rounded-lg p-6 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className="block text-sm font-medium text-[#22272B]">
                Default TRAI DLT Principal Entity ID
                <input
                  type="text"
                  value={settingsData.settings?.dlt_principal_entity_id || ''}
                  onChange={(e) =>
                    setSettingsData({
                      ...settingsData,
                      settings: { ...settingsData.settings, dlt_principal_entity_id: e.target.value },
                    })
                  }
                  className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm font-mono"
                />
              </label>
              <label className="block text-sm font-medium text-[#22272B]">
                Daily SMS dispatch cap
                <input
                  type="number"
                  value={settingsData.settings?.daily_sms_cap ?? 10000}
                  onChange={(e) =>
                    setSettingsData({
                      ...settingsData,
                      settings: { ...settingsData.settings, daily_sms_cap: Number(e.target.value) },
                    })
                  }
                  className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-sm font-medium text-[#22272B]">
                Low credit alert threshold
                <input
                  type="number"
                  value={settingsData.settings?.credit_low_threshold ?? 500}
                  onChange={(e) =>
                    setSettingsData({
                      ...settingsData,
                      settings: { ...settingsData.settings, credit_low_threshold: Number(e.target.value) },
                    })
                  }
                  className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-sm font-medium text-[#22272B]">
                Default Resend reply-to email
                <input
                  type="email"
                  value={settingsData.settings?.default_reply_to_email || ''}
                  onChange={(e) =>
                    setSettingsData({
                      ...settingsData,
                      settings: { ...settingsData.settings, default_reply_to_email: e.target.value },
                    })
                  }
                  className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-[#22272B] pt-6">
                <input
                  type="checkbox"
                  checked={Boolean(settingsData.settings?.unicode_sms_enabled)}
                  onChange={(e) =>
                    setSettingsData({
                      ...settingsData,
                      settings: { ...settingsData.settings, unicode_sms_enabled: e.target.checked },
                    })
                  }
                />
                Allow regional Unicode SMS (70 chars / credit)
              </label>
              <label className="flex items-center gap-2 text-sm text-[#22272B] pt-6">
                <input
                  type="checkbox"
                  checked={Boolean(settingsData.settings?.enable_whatsapp_fallback)}
                  onChange={(e) =>
                    setSettingsData({
                      ...settingsData,
                      settings: { ...settingsData.settings, enable_whatsapp_fallback: e.target.checked },
                    })
                  }
                />
                Enable WhatsApp notification fallback
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between border-t border-[#D5DBD7] pt-4 gap-2">
              <div className="flex gap-2">
                {printTemplates.map((pt) => (
                  <Button key={pt.id} type="button" variant="secondary" onClick={() => setEditingPrintTemplate(pt)}>
                    Edit delivery report PDF template
                  </Button>
                ))}
              </div>
              <Button type="submit" variant="primary" data-testid="save-sms-settings-btn">
                Save messaging settings
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SIDE SHEETS & CONFIRMATION DIALOGS                                    */}
      {/* ===================================================================== */}

      {/* Add User Registration SideSheet */}
      <SideSheet
        isOpen={userSheetOpen}
        onClose={() => setUserSheetOpen(false)}
        title="Add registered user"
        subtitle="Authorize a staff user to dispatch messages from the SMS, Email and WhatsApp panel."
      >
        <form onSubmit={handleRegisterUser} className="space-y-4">
          <label className="block text-sm font-medium text-[#22272B]">
            Staff user
            <select
              required
              value={userForm.user_id}
              onChange={(e) => setUserForm({ ...userForm, user_id: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            >
              <option value="">Select user...</option>
              {options.users.map((u: any) => (
                <option key={u.id} value={String(u.id)}>
                  {u.full_name} ({u.username})
                </option>
              ))}
            </select>
          </label>
          <div className="space-y-1.5 text-sm">
            <span className="font-medium text-[#22272B]">Permitted channels</span>
            <div className="flex gap-4">
              {(['sms', 'email', 'whatsapp'] as const).map((ch) => (
                <label key={ch} className="flex items-center gap-1.5 uppercase text-xs">
                  <input
                    type="checkbox"
                    checked={userForm.channels.includes(ch)}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...userForm.channels, ch]
                        : userForm.channels.filter((x) => x !== ch);
                      setUserForm({ ...userForm, channels: next });
                    }}
                  />
                  {ch}
                </label>
              ))}
            </div>
          </div>
          <label className="block text-sm font-medium text-[#22272B]">
            Daily message quota
            <input
              type="number"
              min={10}
              value={userForm.daily_limit}
              onChange={(e) => setUserForm({ ...userForm, daily_limit: Number(e.target.value) })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setUserSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Register user
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* Add / Edit Sender ID SideSheet */}
      <SideSheet
        isOpen={senderSheetOpen}
        onClose={() => setSenderSheetOpen(false)}
        title={editingSenderId ? 'Edit DLT Sender ID' : 'Register DLT Sender ID'}
        subtitle="6-character alphanumeric header registered on your TRAI DLT operator portal."
      >
        <form onSubmit={handleSaveSender} className="space-y-4">
          <label className="block text-sm font-medium text-[#22272B]">
            Sender ID header (e.g. CMPERP)
            <input
              type="text"
              required
              maxLength={11}
              value={senderForm.sender_id}
              onChange={(e) => setSenderForm({ ...senderForm, sender_id: e.target.value.toUpperCase() })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm font-mono uppercase"
            />
          </label>
          <label className="block text-sm font-medium text-[#22272B]">
            TRAI DLT Principal Entity ID
            <input
              type="text"
              value={senderForm.dlt_entity_id}
              onChange={(e) => setSenderForm({ ...senderForm, dlt_entity_id: e.target.value })}
              placeholder="1201159000001234567"
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm font-mono"
            />
          </label>
          <label className="block text-sm font-medium text-[#22272B]">
            Approval status
            <select
              value={senderForm.status}
              onChange={(e) => setSenderForm({ ...senderForm, status: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            >
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="rejected">Rejected</option>
            </select>
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setSenderSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Sender ID
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* Import Sender IDs SideSheet */}
      <SideSheet
        isOpen={importSenderOpen}
        onClose={() => setImportSenderOpen(false)}
        title="Import DLT Sender IDs from CSV"
        subtitle="Columns: sender_id,dlt_entity_id,status"
      >
        <form onSubmit={handleImportSenders} className="space-y-4">
          <a
            href="/api/v1/sms-panel/senders/import/template"
            className="text-xs font-medium text-[#1E3A5F] underline inline-block"
          >
            Download CSV template
          </a>
          <textarea
            rows={5}
            required
            value={importSenderCsv}
            onChange={(e) => setImportSenderCsv(e.target.value)}
            placeholder={'sender_id,dlt_entity_id,status\nCMPERP,1201159000001234567,approved'}
            className="w-full rounded border border-[#D5DBD7] p-2 font-mono text-xs"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setImportSenderOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Run import
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* Add / Edit SMS / Email / WhatsApp Template SideSheet */}
      <SideSheet
        isOpen={templateSheetOpen}
        onClose={() => setTemplateSheetOpen(false)}
        title={editingTemplateId ? 'Edit message template' : 'Add message template'}
        subtitle="Compatible with Twilio DLT SMS, other DLT SMS operator headers, Resend Email, and WhatsApp."
      >
        <form onSubmit={handleSaveTemplate} className="space-y-4">
          <label className="block text-sm font-medium text-[#22272B]">
            Channel
            <select
              value={templateForm.channel}
              onChange={(e) => setTemplateForm({ ...templateForm, channel: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            >
              <option value="sms">SMS (DLT)</option>
              <option value="email">Email (Resend)</option>
              <option value="whatsapp">WhatsApp</option>
            </select>
          </label>
          <label className="block text-sm font-medium text-[#22272B]">
            Template name
            <input
              type="text"
              required
              value={templateForm.name}
              onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            />
          </label>
          {templateForm.channel === 'sms' && (
            <>
              <label className="block text-sm font-medium text-[#22272B]">
                TRAI DLT Template ID
                <input
                  type="text"
                  value={templateForm.dlt_template_id}
                  onChange={(e) => setTemplateForm({ ...templateForm, dlt_template_id: e.target.value })}
                  placeholder="1207161000009876543"
                  className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm font-mono"
                />
              </label>
              <label className="block text-sm font-medium text-[#22272B]">
                Linked DLT Sender ID
                <select
                  value={templateForm.sender_id}
                  onChange={(e) => setTemplateForm({ ...templateForm, sender_id: e.target.value })}
                  className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                >
                  <option value="">Any approved Sender ID</option>
                  {senders.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.sender_id} ({s.status})
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label className="block text-sm font-medium text-[#22272B]">
            Template content
            <textarea
              rows={4}
              required
              value={templateForm.body}
              onChange={(e) => setTemplateForm({ ...templateForm, body: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-[#22272B]">
            <input
              type="checkbox"
              checked={templateForm.is_approved}
              onChange={(e) => setTemplateForm({ ...templateForm, is_approved: e.target.checked })}
            />
            Mark template as DLT / operator approved
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setTemplateSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save template
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* Edit Printable PDF Template SideSheet */}
      <SideSheet
        isOpen={Boolean(editingPrintTemplate)}
        onClose={() => setEditingPrintTemplate(null)}
        title="Edit delivery report PDF template"
        subtitle="Customize printable layout for SMS, Email and WhatsApp audit registers."
      >
        {editingPrintTemplate && (
          <form onSubmit={handleSavePrintTemplate} className="space-y-4">
            <label className="block text-sm font-medium text-[#22272B]">
              Template name
              <input
                type="text"
                value={editingPrintTemplate.name || ''}
                onChange={(e) => setEditingPrintTemplate({ ...editingPrintTemplate, name: e.target.value })}
                className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm font-medium text-[#22272B]">
              Body HTML
              <textarea
                rows={6}
                value={editingPrintTemplate.body_html || ''}
                onChange={(e) => setEditingPrintTemplate({ ...editingPrintTemplate, body_html: e.target.value })}
                className="mt-1 w-full rounded border border-[#D5DBD7] p-2 font-mono text-xs"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditingPrintTemplate(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save template
              </Button>
            </div>
          </form>
        )}
      </SideSheet>

      {/* Destructive Confirmation Dialogs */}
      <Dialog
        isOpen={Boolean(deleteGrantTarget)}
        onClose={() => setDeleteGrantTarget(null)}
        title="Remove registered sender?"
        description="This user will no longer be permitted to dispatch messages from the SMS, Email and WhatsApp panel."
        confirmLabel="Remove user"
        variant="danger"
        onConfirm={handleDeleteGrant}
      />

      <Dialog
        isOpen={Boolean(deleteSenderTarget)}
        onClose={() => setDeleteSenderTarget(null)}
        title="Delete DLT Sender ID?"
        description={
          deleteSenderTarget ? `Permanently delete Sender ID header "${deleteSenderTarget.sender_id}"?` : ''
        }
        confirmLabel="Delete Sender ID"
        variant="danger"
        onConfirm={handleDeleteSender}
      />

      <Dialog
        isOpen={Boolean(deleteTemplateTarget)}
        onClose={() => setDeleteTemplateTarget(null)}
        title="Delete message template?"
        description={
          deleteTemplateTarget ? `Permanently delete template "${deleteTemplateTarget.name}"?` : ''
        }
        confirmLabel="Delete template"
        variant="danger"
        onConfirm={handleDeleteTemplate}
      />
    </div>
  );
}
