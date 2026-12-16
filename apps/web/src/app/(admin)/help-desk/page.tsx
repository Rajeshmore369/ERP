'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, Dialog } from '@campus-erp/ui';

type HelpDeskTab =
  | 'dashboard'
  | 'service-requests'
  | 'training'
  | 'coordinators'
  | 'logbook'
  | 'rewards'
  | 'onboarding'
  | 'certification';

export default function HelpDeskAdminPage() {
  const [activeTab, setActiveTab] = useState<HelpDeskTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Dashboard & Options
  const [dashboard, setDashboard] = useState<any>(null);
  const [coordOptions, setCoordOptions] = useState<{
    employees: any[];
    modules: any[];
    users: any[];
  }>({ employees: [], modules: [], users: [] });

  // Service Requests & Logbook
  const [tickets, setTickets] = useState<any[]>([]);
  const [ticketsTotal, setTicketsTotal] = useState(0);
  const [ticketFilters, setTicketFilters] = useState({
    search: '',
    module: 'all',
    kind: 'all',
    status: 'all',
    scope: 'all',
  });
  const [visibleTicketCols, setVisibleTicketCols] = useState({
    module: true,
    kind: true,
    status: true,
    coordinator: true,
    created_at_ist: true,
    resolved_at_ist: true,
  });
  const [colChooserOpen, setColChooserOpen] = useState(false);

  const [ticketSheetOpen, setTicketSheetOpen] = useState(false);
  const [ticketForm, setTicketForm] = useState({
    module: '',
    kind: 'issue',
    subject: '',
    body: '',
  });
  const [viewingTicket, setViewingTicket] = useState<any | null>(null);
  const [deleteTicketId, setDeleteTicketId] = useState<string | null>(null);
  const [importTicketOpen, setImportTicketOpen] = useState(false);
  const [importCsvText, setImportCsvText] = useState('');

  // Library Module – Automatic Scan-Out Time Configuration
  const [libScanSetting, setLibScanSetting] = useState({
    enabled: true,
    scan_out_time: '20:00',
    grace_minutes: 15,
    notify_members: true,
    weekend_scan_out_time: '18:00',
    raise_support_ticket: false,
  });

  // Module Training
  const [trainings, setTrainings] = useState<any[]>([]);
  const [trainingFilters, setTrainingFilters] = useState({
    search: '',
    module_code: 'all',
    mode: 'all',
    status: 'all',
  });
  const [trainingSheetOpen, setTrainingSheetOpen] = useState(false);
  const [editingTrainingId, setEditingTrainingId] = useState<string | null>(null);
  const [trainingForm, setTrainingForm] = useState({
    module_code: '',
    scheduled_at: '2027-01-15T10:30',
    mode: 'online',
    meeting_link: 'https://meet.campus-erp.in/module-training',
    status: 'scheduled',
  });
  const [cancelTrainingTarget, setCancelTrainingTarget] = useState<any | null>(null);

  // Co-ordinators
  const [coordinators, setCoordinators] = useState<any[]>([]);
  const [coordSearch, setCoordSearch] = useState('');
  const [coordModuleFilter, setCoordModuleFilter] = useState('all');
  const [coordSheetOpen, setCoordSheetOpen] = useState(false);
  const [coordForm, setCoordForm] = useState<{ employee_id: string; modules: string[] }>({
    employee_id: '',
    modules: [],
  });
  const [deleteCoordTarget, setDeleteCoordTarget] = useState<any | null>(null);

  // Earn Rewards (Referrals)
  const [referrals, setReferrals] = useState<any[]>([]);
  const [referralSummary, setReferralSummary] = useState<any>({
    total_referrals: 0,
    converted_count: 0,
    total_reward_points: 0,
  });
  const [referralFilters, setReferralFilters] = useState({ search: '', status: 'all' });
  const [referralSheetOpen, setReferralSheetOpen] = useState(false);
  const [editingReferralId, setEditingReferralId] = useState<string | null>(null);
  const [referralForm, setReferralForm] = useState({
    referred_name: '',
    contact_name: '',
    contact_phone: '',
    contact_email: '',
    status: 'submitted',
  });

  // Onboarding & Certification & Templates
  const [onboardingData, setOnboardingData] = useState<any>({ summary: {}, rows: [] });
  const [certificationsData, setCertificationsData] = useState<any>({ summary: {}, data: [] });
  const [templates, setTemplates] = useState<any[]>([]);
  const [editingTemplate, setEditingTemplate] = useState<any | null>(null);

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
  };

  const loadCoreData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qsTickets = new URLSearchParams();
      if (ticketFilters.search) qsTickets.set('search', ticketFilters.search);
      if (ticketFilters.module !== 'all') qsTickets.set('module', ticketFilters.module);
      if (ticketFilters.kind !== 'all') qsTickets.set('kind', ticketFilters.kind);
      if (ticketFilters.status !== 'all') qsTickets.set('status', ticketFilters.status);
      if (ticketFilters.scope !== 'all') qsTickets.set('scope', ticketFilters.scope);

      const qsTrainings = new URLSearchParams();
      if (trainingFilters.search) qsTrainings.set('search', trainingFilters.search);
      if (trainingFilters.module_code !== 'all') qsTrainings.set('module_code', trainingFilters.module_code);
      if (trainingFilters.mode !== 'all') qsTrainings.set('mode', trainingFilters.mode);
      if (trainingFilters.status !== 'all') qsTrainings.set('status', trainingFilters.status);

      const qsCoords = new URLSearchParams();
      if (coordSearch) qsCoords.set('search', coordSearch);
      if (coordModuleFilter !== 'all') qsCoords.set('module', coordModuleFilter);

      const qsReferrals = new URLSearchParams();
      if (referralFilters.search) qsReferrals.set('search', referralFilters.search);
      if (referralFilters.status !== 'all') qsReferrals.set('status', referralFilters.status);

      const [
        dashRes,
        optsRes,
        ticketsRes,
        libRes,
        trainingsRes,
        coordsRes,
        refsRes,
        onboardRes,
        certsRes,
        tmplsRes,
      ] = await Promise.all([
        fetch('/api/v1/help-desk/dashboard'),
        fetch('/api/v1/help-desk/coordinators/options'),
        fetch(`/api/v1/help-desk/tickets?${qsTickets.toString()}`),
        fetch('/api/v1/help-desk/settings/library-scan-out'),
        fetch(`/api/v1/help-desk/trainings?${qsTrainings.toString()}`),
        fetch(`/api/v1/help-desk/coordinators?${qsCoords.toString()}`),
        fetch(`/api/v1/help-desk/referrals?${qsReferrals.toString()}`),
        fetch('/api/v1/help-desk/onboarding'),
        fetch('/api/v1/help-desk/certifications'),
        fetch('/api/v1/help-desk/templates'),
      ]);

      if (dashRes.ok) {
        const d = await dashRes.json();
        setDashboard(d);
      }
      if (optsRes.ok) {
        setCoordOptions(await optsRes.json());
      }
      if (ticketsRes.ok) {
        const t = await ticketsRes.json();
        setTickets(t.data || []);
        setTicketsTotal(t.total || 0);
      }
      if (libRes.ok) {
        const ls = await libRes.json();
        setLibScanSetting((prev) => ({
          ...prev,
          enabled: ls.enabled !== false,
          scan_out_time: ls.scan_out_time || '20:00',
          grace_minutes: ls.grace_minutes ?? 15,
          notify_members: ls.notify_members !== false,
          weekend_scan_out_time: ls.weekend_scan_out_time || '18:00',
        }));
      }
      if (trainingsRes.ok) {
        const tr = await trainingsRes.json();
        setTrainings(tr.data || []);
      }
      if (coordsRes.ok) {
        const c = await coordsRes.json();
        setCoordinators(c.data || []);
      }
      if (refsRes.ok) {
        const rf = await refsRes.json();
        setReferrals(rf.data || []);
        if (rf.summary) setReferralSummary(rf.summary);
      }
      if (onboardRes.ok) {
        setOnboardingData(await onboardRes.json());
      }
      if (certsRes.ok) {
        setCertificationsData(await certsRes.json());
      }
      if (tmplsRes.ok) {
        const tm = await tmplsRes.json();
        setTemplates(tm.data || []);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load Help Desk data.');
    } finally {
      setLoading(false);
    }
  }, [ticketFilters, trainingFilters, coordSearch, coordModuleFilter, referralFilters]);

  useEffect(() => {
    loadCoreData();
  }, [loadCoreData]);

  // Handlers
  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/v1/help-desk/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ticketForm),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.message || 'Could not raise service request.');
      return;
    }
    setTicketSheetOpen(false);
    setTicketForm({ module: '', kind: 'issue', subject: '', body: '' });
    notify(`Service request #${body.id} raised for ${body.module_name || body.module}.`);
    loadCoreData();
  };

  const handleUpdateTicketStatus = async (id: string, status: string) => {
    const res = await fetch(`/api/v1/help-desk/tickets/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.message || 'Could not update ticket status.');
      return;
    }
    setViewingTicket(body);
    notify(`Ticket #${id} marked as ${status.replace('_', ' ')}.`);
    loadCoreData();
  };

  const handleDeleteTicket = async () => {
    if (!deleteTicketId) return;
    const res = await fetch(`/api/v1/help-desk/tickets/${deleteTicketId}`, { method: 'DELETE' });
    if (res.ok) {
      notify(`Service request #${deleteTicketId} deleted.`);
      setDeleteTicketId(null);
      setViewingTicket(null);
      loadCoreData();
    }
  };

  const handleSaveLibraryScanOut = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/v1/help-desk/settings/library-scan-out', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(libScanSetting),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.message || 'Could not save Library automatic scan-out time.');
      return;
    }
    notify(`Library automatic scan-out time saved (${body.setting?.scan_out_time || libScanSetting.scan_out_time} IST).`);
    setLibScanSetting((p) => ({ ...p, raise_support_ticket: false }));
    loadCoreData();
  };

  const handleExportTicketsCsv = async () => {
    const qs = new URLSearchParams();
    if (ticketFilters.search) qs.set('search', ticketFilters.search);
    if (ticketFilters.module !== 'all') qs.set('module', ticketFilters.module);
    if (ticketFilters.kind !== 'all') qs.set('kind', ticketFilters.kind);
    if (ticketFilters.status !== 'all') qs.set('status', ticketFilters.status);
    if (ticketFilters.scope !== 'all') qs.set('scope', ticketFilters.scope);
    const res = await fetch(`/api/v1/help-desk/tickets/export?${qs.toString()}`);
    if (res.ok) {
      const body = await res.json();
      notify(`Exported ${body.rowCount} service request(s) to CSV (Job #${body.jobId}).`);
    }
  };

  const handleImportTickets = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/v1/help-desk/tickets/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csvContent: importCsvText }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.message || 'CSV import failed.');
      return;
    }
    setImportTicketOpen(false);
    setImportCsvText('');
    notify(`Imported ${body.okRows}/${body.totalRows} tickets (${body.errorRows} errors).`);
    loadCoreData();
  };

  const handleSaveTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    const isoDate = trainingForm.scheduled_at.includes('Z')
      ? trainingForm.scheduled_at
      : new Date(trainingForm.scheduled_at).toISOString();
    const url = editingTrainingId
      ? `/api/v1/help-desk/trainings/${editingTrainingId}`
      : '/api/v1/help-desk/trainings';
    const method = editingTrainingId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        module_code: trainingForm.module_code,
        scheduled_at: isoDate,
        mode: trainingForm.mode,
        meeting_link: trainingForm.meeting_link,
        ...(editingTrainingId ? { status: trainingForm.status } : {}),
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.message || 'Could not save training session.');
      return;
    }
    setTrainingSheetOpen(false);
    setEditingTrainingId(null);
    notify(editingTrainingId ? 'Module training updated.' : 'Module training scheduled.');
    loadCoreData();
  };

  const handleCancelDemo = async () => {
    if (!cancelTrainingTarget) return;
    const res = await fetch(`/api/v1/help-desk/trainings/${cancelTrainingTarget.id}/cancel`, {
      method: 'POST',
    });
    if (res.ok) {
      notify(`Cancelled demo/training for ${cancelTrainingTarget.module_name}.`);
      setCancelTrainingTarget(null);
      loadCoreData();
    }
  };

  const handleSaveCoordinator = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/v1/help-desk/coordinators', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(coordForm),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.message || 'Could not save co-ordinator.');
      return;
    }
    setCoordSheetOpen(false);
    notify(`Assigned ${body.employee_name} as Help Desk co-ordinator (${body.modules.length} module(s)).`);
    loadCoreData();
  };

  const handleDeleteCoordinator = async () => {
    if (!deleteCoordTarget) return;
    const res = await fetch(`/api/v1/help-desk/coordinators/${deleteCoordTarget.employee_id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      notify(`Removed ${deleteCoordTarget.employee_name} from Help Desk co-ordinators.`);
      setDeleteCoordTarget(null);
      loadCoreData();
    }
  };

  const handleSaveReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingReferralId
      ? `/api/v1/help-desk/referrals/${editingReferralId}`
      : '/api/v1/help-desk/referrals';
    const method = editingReferralId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(referralForm),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.message || 'Could not save institute referral.');
      return;
    }
    setReferralSheetOpen(false);
    setEditingReferralId(null);
    notify(
      editingReferralId
        ? `Updated institute reference details for ${body.referred_name}.`
        : `Submitted referral for ${body.referred_name} (+${body.reward_points} reward points).`
    );
    loadCoreData();
  };

  const handleUpdateOnboardingStage = async (moduleCode: string, stage: string, dataMigrated: boolean) => {
    const res = await fetch(`/api/v1/help-desk/onboarding/${moduleCode}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage, data_migrated: dataMigrated }),
    });
    if (res.ok) {
      const updated = await res.json();
      setOnboardingData(updated);
      notify(`Updated onboarding stage for ${moduleCode} to ${stage.replace(/_/g, ' ')}.`);
    }
  };

  const handlePrintPdf = async (
    reportCode: 'logbook' | 'single_ticket' | 'training_schedule' | 'certificate',
    extra?: Record<string, any>
  ) => {
    const res = await fetch('/api/v1/help-desk/print', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        report_code: reportCode,
        filters: ticketFilters,
        ...(extra || {}),
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      notify(`Generated ${reportCode.replace(/_/g, ' ')} PDF using "${body.templateName}" (Job #${body.jobId}).`);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTemplate) return;
    const res = await fetch(`/api/v1/help-desk/templates/${editingTemplate.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: editingTemplate.name,
        orientation: editingTemplate.orientation,
        body_html: editingTemplate.body_html,
        header_html: editingTemplate.layout?.header_html || '',
        footer_html: editingTemplate.layout?.footer_html || '',
      }),
    });
    if (res.ok) {
      setEditingTemplate(null);
      notify('Saved editable Help Desk document template.');
      loadCoreData();
    }
  };

  const statusBadgeVariant = (st: string): 'info' | 'attention' | 'success' | 'danger' | 'neutral' => {
    if (st === 'resolved' || st === 'done' || st === 'converted' || st === 'completed') return 'success';
    if (st === 'in_progress' || st === 'scheduled' || st === 'contacted' || st === 'ready_for_go_live')
      return 'attention';
    if (st === 'cancelled' || st === 'rejected') return 'danger';
    if (st === 'open' || st === 'submitted') return 'info';
    return 'neutral';
  };

  const tabs: Array<{ id: HelpDeskTab; label: string }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'service-requests', label: 'Service Request (Query)' },
    { id: 'training', label: 'Module Training' },
    { id: 'coordinators', label: 'Co-ordinators' },
    { id: 'logbook', label: 'Service Request Logbook' },
    { id: 'rewards', label: 'Earn Rewards' },
    { id: 'onboarding', label: 'Onboarding' },
    { id: 'certification', label: 'Certification' },
  ];

  const kpis = dashboard?.kpis || {};
  const myCoord = dashboard?.moduleOverview?.myCoordinatorProfile || {
    isCoordinator: false,
    modules: [],
  };
  const allModulesList: any[] =
    coordOptions.modules?.length > 0
      ? coordOptions.modules
      : dashboard?.moduleOverview?.enabledModules || [
          { code: 'library', name: 'Library' },
          { code: 'student_details', name: 'Student details' },
          { code: 'notice_board', name: 'Notice board' },
          { code: 'help_desk', name: 'Help desk' },
        ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Help desk"
        purpose="Raise module service requests to the platform team, schedule training demos, manage college co-ordinators, review the query logbook, and earn referral rewards."
        breadcrumbs={[{ label: 'Core & Setup' }, { label: 'Help desk' }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/faculty-help-desk"
              className="px-3 py-2 rounded text-xs font-medium bg-white border border-[#D5DBD7] text-[#22272B] hover:bg-[#F4F6F3]"
            >
              Faculty app view →
            </a>
            <Button
              variant="secondary"
              onClick={() => handlePrintPdf('logbook')}
              data-testid="helpdesk-print-logbook-btn"
            >
              Print logbook PDF
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setTicketForm({
                  module: myCoord.modules?.[0] === '*' ? 'library' : myCoord.modules?.[0] || 'library',
                  kind: 'issue',
                  subject: '',
                  body: '',
                });
                setTicketSheetOpen(true);
              }}
              data-testid="open-raise-ticket-btn"
            >
              Add service request
            </Button>
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="rounded-md border border-[#B42318] bg-[#FCE9E7] px-4 py-3 text-sm text-[#B42318]"
          data-testid="helpdesk-error-banner"
        >
          {error}
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          className="rounded-md border border-[#1F7A4D] bg-[#E5F3EB] px-4 py-3 text-sm text-[#1F7A4D]"
          data-testid="helpdesk-success-banner"
        >
          {successMsg}
        </div>
      )}

      {/* Sub-module Navigation Bar */}
      <div
        role="tablist"
        aria-label="Help Desk sections"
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
      {/* 1. DASHBOARD (Module Overview + Overview of Dashboard)                */}
      {/* ===================================================================== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6" data-testid="helpdesk-dashboard-panel">
          {/* Module Overview Card */}
          <section className="bg-white border border-[#D5DBD7] rounded-lg p-5 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold text-[#22272B]">Module overview</h2>
                  <Badge variant={myCoord.isCoordinator ? 'success' : 'neutral'}>
                    {myCoord.isCoordinator
                      ? `Co-ordinator (${myCoord.modules.join(', ')})`
                      : 'Viewer / Admin'}
                  </Badge>
                </div>
                <p className="text-sm text-[#5D676E] mt-1">
                  Assigned module co-ordinators raise tickets directly to the Campus ERP platform team, book online or
                  onsite training sessions, track onboarding readiness across{' '}
                  <strong>{dashboard?.moduleOverview?.enabledModulesCount || allModulesList.length}</strong> active
                  modules, and earn referral rewards.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => setActiveTab('coordinators')}>
                  Manage co-ordinators
                </Button>
                <Button variant="secondary" onClick={() => setActiveTab('training')}>
                  Schedule training
                </Button>
                <Button variant="secondary" onClick={() => setActiveTab('rewards')}>
                  Refer an institute
                </Button>
              </div>
            </div>
          </section>

          {/* Overview of Dashboard KPI Grid */}
          <section aria-label="Overview of Dashboard KPIs" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
              <div className="text-xs font-medium text-[#5D676E] uppercase">Active Service Requests</div>
              <div className="text-2xl font-bold text-[#1E3A5F] mt-1" data-testid="kpi-active-tickets">
                {(kpis.open_tickets || 0) + (kpis.in_progress_tickets || 0)}
              </div>
              <div className="text-xs text-[#5D676E] mt-1">
                {kpis.open_tickets || 0} open • {kpis.in_progress_tickets || 0} in progress
              </div>
            </div>
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
              <div className="text-xs font-medium text-[#5D676E] uppercase">Resolved & Closed</div>
              <div className="text-2xl font-bold text-[#1F7A4D] mt-1">
                {(kpis.resolved_tickets || 0) + (kpis.closed_tickets || 0)}
              </div>
              <div className="text-xs text-[#5D676E] mt-1">Out of {kpis.total_tickets || 0} total queries</div>
            </div>
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
              <div className="text-xs font-medium text-[#5D676E] uppercase">Module Trainings & Demos</div>
              <div className="text-2xl font-bold text-[#22272B] mt-1">{kpis.scheduled_trainings || 0}</div>
              <div className="text-xs text-[#5D676E] mt-1">{kpis.completed_trainings || 0} completed sessions</div>
            </div>
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
              <div className="text-xs font-medium text-[#5D676E] uppercase">Module Co-ordinators</div>
              <div className="text-2xl font-bold text-[#22272B] mt-1">{kpis.coordinators_count || 0}</div>
              <div className="text-xs text-[#5D676E] mt-1">
                Covering {kpis.covered_modules_count || 0} product module(s)
              </div>
            </div>
            <div className="bg-[#FBF1DA] border border-[#E3A21A] rounded-lg p-4">
              <div className="text-xs font-semibold text-[#22272B] uppercase">Referral Reward Points</div>
              <div className="text-2xl font-bold text-[#1E3A5F] mt-1" data-testid="kpi-reward-points">
                {kpis.total_reward_points || 0} pts
              </div>
              <div className="text-xs text-[#5D676E] mt-1">
                {kpis.converted_referrals || 0} converted of {kpis.total_referrals || 0} referred
              </div>
            </div>
          </section>

          {/* Module Breakdown & Recent Updates */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-[#D5DBD7] rounded-lg p-5">
              <h3 className="text-base font-semibold text-[#22272B] mb-3">Module support & training coverage</h3>
              {!dashboard?.moduleBreakdown?.length ? (
                <p className="text-sm text-[#5D676E]">No module coverage rows yet. Assign a co-ordinator to start.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px] leading-[18px]">
                    <thead>
                      <tr className="border-b border-[#D5DBD7] text-left text-[#5D676E]">
                        <th className="py-2 pr-3">Module</th>
                        <th className="py-2 pr-3">Co-ordinator</th>
                        <th className="py-2 pr-3">Open Tickets</th>
                        <th className="py-2">Trainings</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dashboard.moduleBreakdown.slice(0, 8).map((m: any) => (
                        <tr key={m.module_code} className="border-b border-[#D5DBD7]/60">
                          <td className="py-2 pr-3 font-medium text-[#22272B]">{m.module_name}</td>
                          <td className="py-2 pr-3">
                            <Badge variant={m.has_coordinator ? 'success' : 'attention'}>
                              {m.has_coordinator ? 'Assigned' : 'Unassigned'}
                            </Badge>
                          </td>
                          <td className="py-2 pr-3">{m.open_ticket_count}</td>
                          <td className="py-2">{m.training_count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="bg-white border border-[#D5DBD7] rounded-lg p-5">
              <h3 className="text-base font-semibold text-[#22272B] mb-3">Recent updates across tickets & demos</h3>
              {!dashboard?.recentUpdates?.length ? (
                <p className="text-sm text-[#5D676E]">No service requests or training bookings recorded yet.</p>
              ) : (
                <ul className="divide-y divide-[#D5DBD7]/70">
                  {dashboard.recentUpdates.slice(0, 6).map((item: any) => (
                    <li key={`${item.item_type}-${item.id}`} className="py-2.5 flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium text-[#22272B]">{item.title}</div>
                        <div className="text-xs text-[#5D676E]">
                          {item.module_name} • {item.subtitle} • {item.timestamp_ist}
                        </div>
                      </div>
                      <Badge variant={statusBadgeVariant(item.status)}>{item.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2. SERVICE REQUEST (QUERY) + LIBRARY AUTO SCAN-OUT TIME CONFIG        */}
      {/* ===================================================================== */}
      {activeTab === 'service-requests' && (
        <div className="space-y-6" data-testid="service-requests-panel">
          {/* Understand Overview of Service Request */}
          <section className="bg-white border border-[#D5DBD7] rounded-lg p-5">
            <h2 className="text-base font-semibold text-[#22272B]">Overview of service requests</h2>
            <p className="text-sm text-[#5D676E] mt-1">
              Designated module co-ordinators raise issues, product questions, and enhancement queries to the Campus ERP
              platform team. Every ticket raised by your college is simultaneously visible in your college logbook and
              in the central platform operator console until resolved.
            </p>
          </section>

          {/* Library Module – Automatic Scan-Out Time Configuration */}
          <section
            className="bg-white border border-[#D5DBD7] rounded-lg p-5"
            data-testid="library-auto-scanout-card"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
              <div>
                <h3 className="text-base font-semibold text-[#22272B]">
                  Library module — Automatic scan-out time configuration
                </h3>
                <p className="text-xs text-[#5D676E]">
                  Configure daily automatic scan-out closing time for library reading room visitors and optionally notify
                  platform support.
                </p>
              </div>
              <Badge variant={libScanSetting.enabled ? 'success' : 'neutral'}>
                {libScanSetting.enabled ? `Active @ ${libScanSetting.scan_out_time} IST` : 'Disabled'}
              </Badge>
            </div>
            <form onSubmit={handleSaveLibraryScanOut} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <label className="block text-xs font-medium text-[#22272B]">
                Daily scan-out time (IST)
                <input
                  type="time"
                  value={libScanSetting.scan_out_time}
                  onChange={(e) => setLibScanSetting({ ...libScanSetting, scan_out_time: e.target.value })}
                  className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
                  data-testid="library-scanout-time-input"
                />
              </label>
              <label className="block text-xs font-medium text-[#22272B]">
                Weekend scan-out time
                <input
                  type="time"
                  value={libScanSetting.weekend_scan_out_time}
                  onChange={(e) => setLibScanSetting({ ...libScanSetting, weekend_scan_out_time: e.target.value })}
                  className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
                />
              </label>
              <label className="block text-xs font-medium text-[#22272B]">
                Grace window (minutes)
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={libScanSetting.grace_minutes}
                  onChange={(e) => setLibScanSetting({ ...libScanSetting, grace_minutes: Number(e.target.value) })}
                  className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
                />
              </label>
              <div className="space-y-1.5 text-xs text-[#22272B]">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={libScanSetting.enabled}
                    onChange={(e) => setLibScanSetting({ ...libScanSetting, enabled: e.target.checked })}
                  />
                  Enable automatic scan-out
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={libScanSetting.raise_support_ticket}
                    onChange={(e) => setLibScanSetting({ ...libScanSetting, raise_support_ticket: e.target.checked })}
                  />
                  Also log Library query
                </label>
              </div>
              <div>
                <Button type="submit" variant="primary" data-testid="save-library-scanout-btn">
                  Save scan-out time
                </Button>
              </div>
            </form>
          </section>

          {/* Filter & Action Bar */}
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                aria-label="Search service requests"
                placeholder="Search subject, description or module..."
                value={ticketFilters.search}
                onChange={(e) => setTicketFilters({ ...ticketFilters, search: e.target.value })}
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm w-60"
              />
              <select
                aria-label="Filter by module"
                value={ticketFilters.module}
                onChange={(e) => setTicketFilters({ ...ticketFilters, module: e.target.value })}
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              >
                <option value="all">All modules</option>
                {allModulesList.map((m: any) => (
                  <option key={m.code} value={m.code}>
                    {m.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by kind"
                value={ticketFilters.kind}
                onChange={(e) => setTicketFilters({ ...ticketFilters, kind: e.target.value })}
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              >
                <option value="all">All kinds</option>
                <option value="issue">Issue</option>
                <option value="question">Question</option>
                <option value="enhancement">Enhancement</option>
              </select>
              <select
                aria-label="Filter by status"
                value={ticketFilters.status}
                onChange={(e) => setTicketFilters({ ...ticketFilters, status: e.target.value })}
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              >
                <option value="all">All statuses</option>
                <option value="open">Open</option>
                <option value="in_progress">In progress</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="quiet" onClick={() => setColChooserOpen((v) => !v)}>
                Columns
              </Button>
              <Button variant="secondary" onClick={() => setImportTicketOpen(true)}>
                Import CSV
              </Button>
              <Button variant="secondary" onClick={handleExportTicketsCsv}>
                Export CSV
              </Button>
            </div>
          </div>

          {colChooserOpen && (
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-3 flex flex-wrap gap-4 text-xs">
              {Object.entries(visibleTicketCols).map(([k, val]) => (
                <label key={k} className="flex items-center gap-1.5 capitalize">
                  <input
                    type="checkbox"
                    checked={val}
                    onChange={(e) => setVisibleTicketCols({ ...visibleTicketCols, [k]: e.target.checked })}
                  />
                  {k.replace(/_/g, ' ')}
                </label>
              ))}
            </div>
          )}

          {/* Tickets Data Table */}
          <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">Loading service requests...</div>
            ) : tickets.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">
                No service requests match the current filters. Assign a module co-ordinator and click &ldquo;Add service
                request&rdquo; to raise one.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[13px] leading-[18px]" data-testid="service-requests-table">
                  <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left text-[#5D676E]">
                    <tr>
                      <th className="py-2.5 px-4">Ticket</th>
                      {visibleTicketCols.module && <th className="py-2.5 px-3">Module</th>}
                      {visibleTicketCols.kind && <th className="py-2.5 px-3">Kind</th>}
                      {visibleTicketCols.status && <th className="py-2.5 px-3">Status</th>}
                      {visibleTicketCols.coordinator && <th className="py-2.5 px-3">Co-ordinator</th>}
                      {visibleTicketCols.created_at_ist && <th className="py-2.5 px-3">Raised (IST)</th>}
                      {visibleTicketCols.resolved_at_ist && <th className="py-2.5 px-3">Resolved (IST)</th>}
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DBD7]">
                    {tickets.map((t) => (
                      <tr key={t.id} className="hover:bg-[#F4F6F3]/50">
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#22272B]">
                            #{t.id} — {t.subject}
                          </div>
                          <div className="text-xs text-[#5D676E] line-clamp-1">{t.body}</div>
                        </td>
                        {visibleTicketCols.module && <td className="py-3 px-3">{t.module_name}</td>}
                        {visibleTicketCols.kind && (
                          <td className="py-3 px-3 capitalize">{t.kind || 'issue'}</td>
                        )}
                        {visibleTicketCols.status && (
                          <td className="py-3 px-3">
                            <Badge variant={statusBadgeVariant(t.status)}>{t.status}</Badge>
                          </td>
                        )}
                        {visibleTicketCols.coordinator && (
                          <td className="py-3 px-3">{t.coordinator_name || '—'}</td>
                        )}
                        {visibleTicketCols.created_at_ist && (
                          <td className="py-3 px-3">{t.created_at_ist || '—'}</td>
                        )}
                        {visibleTicketCols.resolved_at_ist && (
                          <td className="py-3 px-3">{t.resolved_at_ist || '—'}</td>
                        )}
                        <td className="py-3 px-4 text-right">
                          <Button
                            variant="secondary"
                            onClick={() => setViewingTicket(t)}
                            data-testid={`view-ticket-${t.id}`}
                          >
                            View query
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="px-4 py-2.5 bg-[#F4F6F3] border-t border-[#D5DBD7] text-xs text-[#5D676E]">
              Showing {tickets.length} of {ticketsTotal} service request(s)
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 3. MODULE TRAINING (Schedule Training, Update Training, Cancel Demo)  */}
      {/* ===================================================================== */}
      {activeTab === 'training' && (
        <div className="space-y-4" data-testid="module-training-panel">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                aria-label="Search trainings"
                placeholder="Search module or meeting link..."
                value={trainingFilters.search}
                onChange={(e) => setTrainingFilters({ ...trainingFilters, search: e.target.value })}
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm w-56"
              />
              <select
                aria-label="Filter training status"
                value={trainingFilters.status}
                onChange={(e) => setTrainingFilters({ ...trainingFilters, status: e.target.value })}
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              >
                <option value="all">All statuses</option>
                <option value="scheduled">Scheduled</option>
                <option value="done">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => handlePrintPdf('training_schedule')}>
                Print schedule
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setEditingTrainingId(null);
                  setTrainingForm({
                    module_code: allModulesList[0]?.code || 'student_details',
                    scheduled_at: '2027-01-20T10:30',
                    mode: 'online',
                    meeting_link: 'https://meet.campus-erp.in/live-training',
                    status: 'scheduled',
                  });
                  setTrainingSheetOpen(true);
                }}
                data-testid="schedule-training-btn"
              >
                Schedule training
              </Button>
            </div>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
            {trainings.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">
                No module training or demo sessions scheduled yet. Click &ldquo;Schedule training&rdquo; to book a live
                walkthrough.
              </div>
            ) : (
              <table className="w-full text-[13px] leading-[18px]" data-testid="trainings-table">
                <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left text-[#5D676E]">
                  <tr>
                    <th className="py-2.5 px-4">Module</th>
                    <th className="py-2.5 px-3">Scheduled (IST)</th>
                    <th className="py-2.5 px-3">Mode</th>
                    <th className="py-2.5 px-3">Meeting Link</th>
                    <th className="py-2.5 px-3">Attendees</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {trainings.map((tr) => (
                    <tr key={tr.id}>
                      <td className="py-3 px-4 font-medium text-[#22272B]">{tr.module_name}</td>
                      <td className="py-3 px-3">{tr.scheduled_datetime_ist}</td>
                      <td className="py-3 px-3 capitalize">{tr.mode}</td>
                      <td className="py-3 px-3 text-xs text-[#1E3A5F]">{tr.meeting_link || 'Onsite'}</td>
                      <td className="py-3 px-3">{tr.attendee_count || 0}</td>
                      <td className="py-3 px-3">
                        <Badge variant={statusBadgeVariant(tr.status)}>{tr.status}</Badge>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setEditingTrainingId(String(tr.id));
                            setTrainingForm({
                              module_code: tr.module_code,
                              scheduled_at: tr.scheduled_at ? String(tr.scheduled_at).slice(0, 16) : '2027-01-20T10:30',
                              mode: tr.mode || 'online',
                              meeting_link: tr.meeting_link || '',
                              status: tr.status || 'scheduled',
                            });
                            setTrainingSheetOpen(true);
                          }}
                        >
                          Update training
                        </Button>
                        {tr.status === 'scheduled' && (
                          <Button
                            variant="quiet"
                            onClick={() => setCancelTrainingTarget(tr)}
                            data-testid={`cancel-demo-${tr.id}`}
                          >
                            Cancel demo
                          </Button>
                        )}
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
      {/* 4. CO-ORDINATORS (Add / Delete Co-ordinator)                          */}
      {/* ===================================================================== */}
      {activeTab === 'coordinators' && (
        <div className="space-y-4" data-testid="coordinators-panel">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                aria-label="Search co-ordinators"
                placeholder="Search employee name, code or department..."
                value={coordSearch}
                onChange={(e) => setCoordSearch(e.target.value)}
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm w-64"
              />
              <select
                aria-label="Filter co-ordinators by module"
                value={coordModuleFilter}
                onChange={(e) => setCoordModuleFilter(e.target.value)}
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              >
                <option value="all">All modules</option>
                {allModulesList.map((m: any) => (
                  <option key={m.code} value={m.code}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <Button
              variant="primary"
              onClick={() => {
                setCoordForm({
                  employee_id: coordOptions.employees[0]?.employee_id
                    ? String(coordOptions.employees[0].employee_id)
                    : '',
                  modules: ['library'],
                });
                setCoordSheetOpen(true);
              }}
              data-testid="add-coordinator-btn"
            >
              Add co-ordinator
            </Button>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
            {coordinators.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">
                No module co-ordinators assigned yet. Click &ldquo;Add co-ordinator&rdquo; so designated staff can raise
                tickets for their modules.
              </div>
            ) : (
              <table className="w-full text-[13px] leading-[18px]" data-testid="coordinators-table">
                <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left text-[#5D676E]">
                  <tr>
                    <th className="py-2.5 px-4">Employee</th>
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-3">Assigned Modules</th>
                    <th className="py-2.5 px-3">Active / Total Tickets</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {coordinators.map((c) => (
                    <tr key={c.employee_id}>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#22272B]">{c.employee_name}</div>
                        <div className="text-xs text-[#5D676E]">
                          {c.employee_code} • {c.designation || 'Staff'}
                        </div>
                      </td>
                      <td className="py-3 px-3">{c.department_name || '—'}</td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1">
                          {(c.modules || []).map((mod: string) => (
                            <Badge key={mod} variant="info">
                              {mod === '*' ? 'All Modules' : mod}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        {c.open_tickets || 0} open / {c.total_tickets || 0} total
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setCoordForm({
                              employee_id: String(c.employee_id),
                              modules: Array.isArray(c.modules) ? c.modules : [],
                            });
                            setCoordSheetOpen(true);
                          }}
                        >
                          Edit modules
                        </Button>
                        <Button
                          variant="quiet"
                          onClick={() => setDeleteCoordTarget(c)}
                          data-testid={`delete-coordinator-${c.employee_id}`}
                        >
                          Remove co-ordinator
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
      {/* 5. SERVICE REQUEST LOGBOOK (QUERY LOGBOOK)                            */}
      {/* ===================================================================== */}
      {activeTab === 'logbook' && (
        <div className="space-y-4" data-testid="logbook-panel">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant={ticketFilters.scope === 'all' ? 'primary' : 'secondary'}
                onClick={() => setTicketFilters({ ...ticketFilters, scope: 'all' })}
                data-testid="logbook-scope-all"
              >
                View all service requests
              </Button>
              <Button
                variant={ticketFilters.scope === 'my_raised' ? 'primary' : 'secondary'}
                onClick={() => setTicketFilters({ ...ticketFilters, scope: 'my_raised' })}
                data-testid="logbook-scope-raised"
              >
                View my raised tickets
              </Button>
              <Button
                variant={ticketFilters.scope === 'my_coordinated' ? 'primary' : 'secondary'}
                onClick={() => setTicketFilters({ ...ticketFilters, scope: 'my_coordinated' })}
              >
                Co-ordinated by me
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={handleExportTicketsCsv}>
                Export logbook CSV
              </Button>
              <Button variant="secondary" onClick={() => handlePrintPdf('logbook')}>
                Print logbook PDF
              </Button>
            </div>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
            {tickets.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">
                No logbook entries found for the selected scope.
              </div>
            ) : (
              <table className="w-full text-[13px] leading-[18px]" data-testid="logbook-table">
                <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left text-[#5D676E]">
                  <tr>
                    <th className="py-2.5 px-4">Log ID & Subject</th>
                    <th className="py-2.5 px-3">Module</th>
                    <th className="py-2.5 px-3">Raised By</th>
                    <th className="py-2.5 px-3">Co-ordinator</th>
                    <th className="py-2.5 px-3">Logged On (IST)</th>
                    <th className="py-2.5 px-3">Status & Turnaround</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {tickets.map((t) => (
                    <tr key={t.id}>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => setViewingTicket(t)}
                          className="text-left font-medium text-[#1E3A5F] hover:underline"
                        >
                          #{t.id} — {t.subject}
                        </button>
                      </td>
                      <td className="py-3 px-3">{t.module_name}</td>
                      <td className="py-3 px-3">{t.raised_by_name || '—'}</td>
                      <td className="py-3 px-3">{t.coordinator_name || '—'}</td>
                      <td className="py-3 px-3">{t.created_datetime_ist || t.created_at_ist}</td>
                      <td className="py-3 px-3">
                        <Badge variant={statusBadgeVariant(t.status)}>{t.status}</Badge>
                        {t.turnaround_hours !== null && t.turnaround_hours !== undefined && (
                          <span className="ml-2 text-xs text-[#5D676E]">({t.turnaround_hours}h)</span>
                        )}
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
      {/* 6. EARN REWARDS (Educate Others and Earn Rewards! + Edit Reference)   */}
      {/* ===================================================================== */}
      {activeTab === 'rewards' && (
        <div className="space-y-5" data-testid="earn-rewards-panel">
          <section className="bg-[#23362F] text-[#E9EFEA] rounded-lg p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <span className="inline-block text-xs font-semibold uppercase tracking-wide text-[#E3A21A]">
                Campus ERP Ambassador Programme
              </span>
              <h2 className="text-xl font-bold mt-1">Educate others and earn rewards!</h2>
              <p className="text-sm text-[#9DB3A7] mt-1">
                Refer peer autonomous colleges, affiliated colleges, and universities to Campus ERP. Earn 50 points on
                verified submission and 500 bonus points when an institute onboards.
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div className="bg-[#34503F] rounded-lg px-4 py-3 text-center">
                <div className="text-xs text-[#9DB3A7]">Total Points</div>
                <div className="text-2xl font-bold text-[#E3A21A]">{referralSummary.total_reward_points || 0}</div>
              </div>
              <Button
                variant="primary"
                onClick={() => {
                  setEditingReferralId(null);
                  setReferralForm({
                    referred_name: '',
                    contact_name: '',
                    contact_phone: '',
                    contact_email: '',
                    status: 'submitted',
                  });
                  setReferralSheetOpen(true);
                }}
                data-testid="add-referral-btn"
              >
                Refer an institute
              </Button>
            </div>
          </section>

          <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
            {referrals.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">
                No institute referrals submitted yet. Click &ldquo;Refer an institute&rdquo; to invite a peer college.
              </div>
            ) : (
              <table className="w-full text-[13px] leading-[18px]" data-testid="referrals-table">
                <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left text-[#5D676E]">
                  <tr>
                    <th className="py-2.5 px-4">Referred Institute</th>
                    <th className="py-2.5 px-3">Contact Person</th>
                    <th className="py-2.5 px-3">Phone & Email</th>
                    <th className="py-2.5 px-3">Submitted (IST)</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Reward Points</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {referrals.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3 px-4 font-medium text-[#22272B]">{r.referred_name}</td>
                      <td className="py-3 px-3">{r.contact_name || '—'}</td>
                      <td className="py-3 px-3 text-xs">
                        <div>{r.contact_phone || '—'}</div>
                        <div className="text-[#5D676E]">{r.contact_email || ''}</div>
                      </td>
                      <td className="py-3 px-3">{r.created_at_ist || '—'}</td>
                      <td className="py-3 px-3">
                        <Badge variant={statusBadgeVariant(r.status)}>{r.status}</Badge>
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#1E3A5F]">{r.reward_points} pts</td>
                      <td className="py-3 px-4 text-right">
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setEditingReferralId(String(r.id));
                            setReferralForm({
                              referred_name: r.referred_name || '',
                              contact_name: r.contact_name || '',
                              contact_phone: r.contact_phone || '',
                              contact_email: r.contact_email || '',
                              status: r.status || 'submitted',
                            });
                            setReferralSheetOpen(true);
                          }}
                          data-testid={`edit-referral-${r.id}`}
                        >
                          Edit reference details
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
      {/* 7. ONBOARDING                                                         */}
      {/* ===================================================================== */}
      {activeTab === 'onboarding' && (
        <div className="space-y-4" data-testid="onboarding-panel">
          <section className="bg-white border border-[#D5DBD7] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#22272B]">College module onboarding tracker</h2>
              <p className="text-sm text-[#5D676E]">
                Track co-ordinator assignment, staff training completion, data migration sign-off, and open blocker
                tickets for every enabled module.
              </p>
            </div>
            <div className="text-right">
              <div className="text-xs text-[#5D676E]">Overall Readiness</div>
              <div className="text-2xl font-bold text-[#1F7A4D]">
                {onboardingData.summary?.overall_progress_pct ?? 0}%
              </div>
            </div>
          </section>

          <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
            <table className="w-full text-[13px] leading-[18px]" data-testid="onboarding-table">
              <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left text-[#5D676E]">
                <tr>
                  <th className="py-2.5 px-4">Module</th>
                  <th className="py-2.5 px-3">Co-ordinator</th>
                  <th className="py-2.5 px-3">Trainings</th>
                  <th className="py-2.5 px-3">Open Blockers</th>
                  <th className="py-2.5 px-3">Readiness</th>
                  <th className="py-2.5 px-4">Onboarding Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(onboardingData.rows || []).map((row: any) => (
                  <tr key={row.module_code}>
                    <td className="py-3 px-4 font-medium text-[#22272B]">{row.module_name}</td>
                    <td className="py-3 px-3">
                      <Badge variant={row.has_coordinator ? 'success' : 'attention'}>
                        {row.has_coordinator ? 'Assigned' : 'Pending'}
                      </Badge>
                    </td>
                    <td className="py-3 px-3">
                      {row.completed_trainings} done / {row.scheduled_trainings} scheduled
                    </td>
                    <td className="py-3 px-3">{row.open_blocker_tickets}</td>
                    <td className="py-3 px-3 font-semibold">{row.readiness_score}%</td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Onboarding stage for ${row.module_name}`}
                        value={row.stage}
                        onChange={(e) =>
                          handleUpdateOnboardingStage(row.module_code, e.target.value, row.data_migrated)
                        }
                        className="rounded border border-[#D5DBD7] px-2.5 py-1 text-xs"
                      >
                        <option value="not_started">Not started</option>
                        <option value="in_progress">In progress</option>
                        <option value="ready_for_go_live">Ready for go-live</option>
                        <option value="completed">Completed</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 8. CERTIFICATION & EDITABLE DOCUMENT TEMPLATES                        */}
      {/* ===================================================================== */}
      {activeTab === 'certification' && (
        <div className="space-y-6" data-testid="certification-panel">
          <section className="bg-white border border-[#D5DBD7] rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#22272B]">Module training certifications</h2>
              <p className="text-sm text-[#5D676E]">
                Staff and module co-ordinators who complete official training sessions receive printable proficiency
                certificates rendered from your college&rsquo;s editable template.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="success">
                {certificationsData.summary?.total_certificates_issued || 0} certificates issued
              </Badge>
              {templates.map((tmpl) => (
                <Button key={tmpl.id} variant="secondary" onClick={() => setEditingTemplate(tmpl)}>
                  Edit {tmpl.kind === 'certificate' ? 'certificate' : 'logbook'} template
                </Button>
              ))}
            </div>
          </section>

          <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
            {!certificationsData.data?.length ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">
                No completed training sessions yet. Mark a Module Training session as &ldquo;done&rdquo; to issue
                staff certificates.
              </div>
            ) : (
              <table className="w-full text-[13px] leading-[18px]" data-testid="certifications-table">
                <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left text-[#5D676E]">
                  <tr>
                    <th className="py-2.5 px-4">Certificate No</th>
                    <th className="py-2.5 px-3">Participant</th>
                    <th className="py-2.5 px-3">Module</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3">Completed (IST)</th>
                    <th className="py-2.5 px-4 text-right">Certificate PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {certificationsData.data.map((c: any) => (
                    <tr key={c.certificate_no}>
                      <td className="py-3 px-4 font-mono text-xs">{c.certificate_no}</td>
                      <td className="py-3 px-3 font-medium text-[#22272B]">{c.participant_name}</td>
                      <td className="py-3 px-3">{c.module_name}</td>
                      <td className="py-3 px-3">
                        <Badge variant={c.is_module_coordinator ? 'info' : 'neutral'}>
                          {c.is_module_coordinator ? 'Module Co-ordinator' : 'Trained Staff'}
                        </Badge>
                      </td>
                      <td className="py-3 px-3">{c.completed_at_ist}</td>
                      <td className="py-3 px-4 text-right">
                        <Button
                          variant="secondary"
                          onClick={() =>
                            handlePrintPdf('certificate', {
                              training_session_id: String(c.training_session_id),
                              user_id: String(c.user_id),
                            })
                          }
                          data-testid={`print-cert-${c.certificate_no}`}
                        >
                          Download certificate PDF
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
      {/* SIDE SHEETS & DIALOGS                                                 */}
      {/* ===================================================================== */}

      {/* Add Service Request SideSheet */}
      <SideSheet
        isOpen={ticketSheetOpen}
        onClose={() => setTicketSheetOpen(false)}
        title="Add service request"
        subtitle="Only assigned co-ordinators for the chosen module can submit a support ticket."
      >
        <form onSubmit={handleCreateTicket} className="space-y-4">
          <label className="block text-sm font-medium text-[#22272B]">
            Module
            <select
              required
              value={ticketForm.module}
              onChange={(e) => setTicketForm({ ...ticketForm, module: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              data-testid="ticket-module-select"
            >
              <option value="">Select module...</option>
              {allModulesList.map((m: any) => (
                <option key={m.code} value={m.code}>
                  {m.name} ({m.code})
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-[#22272B]">
            Query kind
            <select
              value={ticketForm.kind}
              onChange={(e) => setTicketForm({ ...ticketForm, kind: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            >
              <option value="issue">Issue / Defect</option>
              <option value="question">Product Question</option>
              <option value="enhancement">Enhancement Request</option>
            </select>
          </label>
          <label className="block text-sm font-medium text-[#22272B]">
            Subject
            <input
              type="text"
              required
              value={ticketForm.subject}
              onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
              placeholder="Brief summary of the issue or query"
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              data-testid="ticket-subject-input"
            />
          </label>
          <label className="block text-sm font-medium text-[#22272B]">
            Detailed description
            <textarea
              required
              rows={4}
              value={ticketForm.body}
              onChange={(e) => setTicketForm({ ...ticketForm, body: e.target.value })}
              placeholder="Steps to reproduce, affected screen, or configuration details..."
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              data-testid="ticket-body-input"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setTicketSheetOpen(false)}>
              Close
            </Button>
            <Button type="submit" variant="primary" data-testid="submit-ticket-btn">
              Raise service request
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* View Service Request Details SideSheet */}
      <SideSheet
        isOpen={Boolean(viewingTicket)}
        onClose={() => setViewingTicket(null)}
        title={viewingTicket ? `Service Request #${viewingTicket.id}` : 'Service Request'}
        subtitle={viewingTicket?.module_name || ''}
      >
        {viewingTicket && (
          <div className="space-y-4 text-sm" data-testid="ticket-detail-drawer">
            <div className="flex items-center gap-2">
              <Badge variant={statusBadgeVariant(viewingTicket.status)}>{viewingTicket.status}</Badge>
              <Badge variant="neutral">{viewingTicket.kind || 'issue'}</Badge>
            </div>
            <h3 className="text-base font-semibold text-[#22272B]">{viewingTicket.subject}</h3>
            <p className="whitespace-pre-wrap text-[#22272B] bg-[#F4F6F3] p-3 rounded border border-[#D5DBD7]">
              {viewingTicket.body}
            </p>
            <dl className="grid grid-cols-2 gap-2 text-xs text-[#5D676E]">
              <div>
                <dt className="font-semibold text-[#22272B]">Raised by</dt>
                <dd>{viewingTicket.raised_by_name || 'Staff'}</dd>
              </div>
              <div>
                <dt className="font-semibold text-[#22272B]">Module co-ordinator</dt>
                <dd>{viewingTicket.coordinator_name || '—'}</dd>
              </div>
              <div>
                <dt className="font-semibold text-[#22272B]">Created (IST)</dt>
                <dd>{viewingTicket.created_datetime_ist || viewingTicket.created_at_ist}</dd>
              </div>
              <div>
                <dt className="font-semibold text-[#22272B]">Resolved (IST)</dt>
                <dd>{viewingTicket.resolved_datetime_ist || viewingTicket.resolved_at_ist || 'Pending'}</dd>
              </div>
            </dl>
            <div className="border-t border-[#D5DBD7] pt-3 space-y-2">
              <div className="text-xs font-semibold text-[#5D676E] uppercase">Update status</div>
              <div className="flex flex-wrap gap-2">
                {(['open', 'in_progress', 'resolved', 'closed'] as const).map((st) => (
                  <Button
                    key={st}
                    variant={viewingTicket.status === st ? 'primary' : 'secondary'}
                    onClick={() => handleUpdateTicketStatus(String(viewingTicket.id), st)}
                  >
                    Mark {st.replace('_', ' ')}
                  </Button>
                ))}
              </div>
            </div>
            <div className="flex justify-between border-t border-[#D5DBD7] pt-3">
              <Button
                variant="secondary"
                onClick={() => handlePrintPdf('single_ticket', { ticket_id: String(viewingTicket.id) })}
              >
                Print ticket PDF
              </Button>
              <Button variant="quiet" onClick={() => setDeleteTicketId(String(viewingTicket.id))}>
                Delete request
              </Button>
            </div>
          </div>
        )}
      </SideSheet>

      {/* Import Tickets SideSheet */}
      <SideSheet
        isOpen={importTicketOpen}
        onClose={() => setImportTicketOpen(false)}
        title="Import service requests from CSV"
        subtitle="Columns: module,kind,subject,body"
      >
        <form onSubmit={handleImportTickets} className="space-y-4">
          <a
            href="/api/v1/help-desk/tickets/import/template"
            className="inline-block text-xs font-medium text-[#1E3A5F] underline"
          >
            Download CSV template
          </a>
          <textarea
            rows={6}
            required
            value={importCsvText}
            onChange={(e) => setImportCsvText(e.target.value)}
            placeholder={'module,kind,subject,body\nlibrary,question,Evening Scan-Out Check,Verify 20:00 IST job'}
            className="w-full rounded border border-[#D5DBD7] p-2.5 font-mono text-xs"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setImportTicketOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Run CSV import
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* Schedule / Update Training SideSheet */}
      <SideSheet
        isOpen={trainingSheetOpen}
        onClose={() => setTrainingSheetOpen(false)}
        title={editingTrainingId ? 'Update module training' : 'Schedule module training'}
        subtitle="Book an online, onsite, or hybrid walkthrough with the platform training team."
      >
        <form onSubmit={handleSaveTraining} className="space-y-4">
          <label className="block text-sm font-medium text-[#22272B]">
            Module
            <select
              required
              value={trainingForm.module_code}
              onChange={(e) => setTrainingForm({ ...trainingForm, module_code: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            >
              {allModulesList.map((m: any) => (
                <option key={m.code} value={m.code}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-[#22272B]">
            Scheduled date & time
            <input
              type="datetime-local"
              required
              value={trainingForm.scheduled_at}
              onChange={(e) => setTrainingForm({ ...trainingForm, scheduled_at: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm font-medium text-[#22272B]">
            Delivery mode
            <select
              value={trainingForm.mode}
              onChange={(e) => setTrainingForm({ ...trainingForm, mode: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            >
              <option value="online">Online</option>
              <option value="onsite">Onsite</option>
              <option value="hybrid">Hybrid</option>
            </select>
          </label>
          <label className="block text-sm font-medium text-[#22272B]">
            Meeting link
            <input
              type="text"
              value={trainingForm.meeting_link}
              onChange={(e) => setTrainingForm({ ...trainingForm, meeting_link: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            />
          </label>
          {editingTrainingId && (
            <label className="block text-sm font-medium text-[#22272B]">
              Session status
              <select
                value={trainingForm.status}
                onChange={(e) => setTrainingForm({ ...trainingForm, status: e.target.value })}
                className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              >
                <option value="scheduled">Scheduled</option>
                <option value="done">Completed (issue certificates)</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setTrainingSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" data-testid="save-training-btn">
              {editingTrainingId ? 'Save training changes' : 'Confirm training booking'}
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* Add / Edit Co-ordinator SideSheet */}
      <SideSheet
        isOpen={coordSheetOpen}
        onClose={() => setCoordSheetOpen(false)}
        title="Assign Help Desk co-ordinator"
        subtitle="Co-ordinators are authorized to raise platform support tickets for their assigned modules."
      >
        <form onSubmit={handleSaveCoordinator} className="space-y-4">
          <label className="block text-sm font-medium text-[#22272B]">
            Employee
            <select
              required
              value={coordForm.employee_id}
              onChange={(e) => setCoordForm({ ...coordForm, employee_id: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              data-testid="coordinator-employee-select"
            >
              <option value="">Select employee...</option>
              {coordOptions.employees.map((emp: any) => (
                <option key={emp.employee_id} value={String(emp.employee_id)}>
                  {emp.full_name} ({emp.employee_code})
                </option>
              ))}
            </select>
          </label>
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm font-medium text-[#22272B]">Modules</span>
              <button
                type="button"
                onClick={() => setCoordForm({ ...coordForm, modules: ['*'] })}
                className="text-xs text-[#1E3A5F] underline"
              >
                Grant all modules (*)
              </button>
            </div>
            <div className="max-h-56 overflow-y-auto border border-[#D5DBD7] rounded p-2.5 space-y-1.5">
              {allModulesList.map((m: any) => {
                const checked = coordForm.modules.includes('*') || coordForm.modules.includes(m.code);
                return (
                  <label key={m.code} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const base = coordForm.modules.filter((x) => x !== '*');
                        const next = e.target.checked
                          ? [...base, m.code]
                          : base.filter((x) => x !== m.code);
                        setCoordForm({ ...coordForm, modules: next });
                      }}
                    />
                    <span>
                      {m.name} <span className="text-[#5D676E]">({m.code})</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCoordSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" data-testid="save-coordinator-btn">
              Save co-ordinator
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* Add / Edit Institute Referral SideSheet */}
      <SideSheet
        isOpen={referralSheetOpen}
        onClose={() => setReferralSheetOpen(false)}
        title={editingReferralId ? 'Edit institute reference details' : 'Refer an institute'}
        subtitle="Share contact details of a peer college or university interested in Campus ERP."
      >
        <form onSubmit={handleSaveReferral} className="space-y-4">
          <label className="block text-sm font-medium text-[#22272B]">
            Referred institute name
            <input
              type="text"
              required
              value={referralForm.referred_name}
              onChange={(e) => setReferralForm({ ...referralForm, referred_name: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              data-testid="referral-name-input"
            />
          </label>
          <label className="block text-sm font-medium text-[#22272B]">
            Contact person name
            <input
              type="text"
              value={referralForm.contact_name}
              onChange={(e) => setReferralForm({ ...referralForm, contact_name: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm font-medium text-[#22272B]">
            Contact phone
            <input
              type="text"
              value={referralForm.contact_phone}
              onChange={(e) => setReferralForm({ ...referralForm, contact_phone: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm font-medium text-[#22272B]">
            Contact email
            <input
              type="email"
              value={referralForm.contact_email}
              onChange={(e) => setReferralForm({ ...referralForm, contact_email: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setReferralSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" data-testid="save-referral-btn">
              {editingReferralId ? 'Update reference details' : 'Submit referral'}
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* Edit Document Template SideSheet */}
      <SideSheet
        isOpen={Boolean(editingTemplate)}
        onClose={() => setEditingTemplate(null)}
        title="Edit printable template"
        subtitle="Customize header, body HTML and merge fields for Help Desk PDF exports."
      >
        {editingTemplate && (
          <form onSubmit={handleSaveTemplate} className="space-y-3">
            <label className="block text-sm font-medium text-[#22272B]">
              Template name
              <input
                type="text"
                value={editingTemplate.name || ''}
                onChange={(e) => setEditingTemplate({ ...editingTemplate, name: e.target.value })}
                className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm font-medium text-[#22272B]">
              Body HTML
              <textarea
                rows={6}
                value={editingTemplate.body_html || ''}
                onChange={(e) => setEditingTemplate({ ...editingTemplate, body_html: e.target.value })}
                className="mt-1 w-full rounded border border-[#D5DBD7] p-2 font-mono text-xs"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditingTemplate(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save template
              </Button>
            </div>
          </form>
        )}
      </SideSheet>

      {/* Confirmation Dialogs (Destructive actions only) */}
      <Dialog
        isOpen={Boolean(cancelTrainingTarget)}
        onClose={() => setCancelTrainingTarget(null)}
        title="Cancel scheduled demo?"
        description={
          cancelTrainingTarget
            ? `Cancel the ${cancelTrainingTarget.module_name} session scheduled for ${cancelTrainingTarget.scheduled_datetime_ist}?`
            : ''
        }
        confirmLabel="Cancel demo"
        variant="danger"
        onConfirm={handleCancelDemo}
      />

      <Dialog
        isOpen={Boolean(deleteCoordTarget)}
        onClose={() => setDeleteCoordTarget(null)}
        title="Remove Help Desk co-ordinator?"
        description={
          deleteCoordTarget
            ? `${deleteCoordTarget.employee_name} will no longer be able to raise support tickets for their modules.`
            : ''
        }
        confirmLabel="Remove co-ordinator"
        variant="danger"
        onConfirm={handleDeleteCoordinator}
      />

      <Dialog
        isOpen={Boolean(deleteTicketId)}
        onClose={() => setDeleteTicketId(null)}
        title="Delete service request?"
        description="This permanently removes the service request from the college logbook."
        confirmLabel="Delete service request"
        variant="danger"
        onConfirm={handleDeleteTicket}
      />
    </div>
  );
}
