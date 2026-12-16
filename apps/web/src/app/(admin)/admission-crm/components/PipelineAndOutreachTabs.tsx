'use client';

import React, { useState } from 'react';
import { Button, Badge, SideSheet, Dialog, EmptyState } from '@campus-erp/ui';

interface PipelineTabsProps {
  activeTab: string;
  dashboard: any;
  options: any;
  selectedAyIds: string[];
  onToggleAyId: (id: string) => void;
  roleView: string;
  onChangeRoleView: (role: string) => void;
  drillStage: string;
  onChangeDrillStage: (stage: string) => void;
  leadsData: { data: any[]; total: number; page?: number; totalPages?: number };
  leadFilters: Record<string, string>;
  setLeadFilters: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  rawLeadsData: { data: any[]; importJobs: any[]; total: number };
  sequencesData: { data: any[]; enrollments: any[] };
  publishersData: { overview: any; data: any[] };
  applicationsData: { data: any[]; total: number };
  commHubData: any;
  onJumpToTab: (tab: any) => void;
  onRefresh: () => Promise<void>;
  notify: (msg: string) => void;
  reportError: (msg: string) => void;
}

export function PipelineAndOutreachTabs({
  activeTab,
  dashboard,
  options,
  selectedAyIds,
  onToggleAyId,
  roleView,
  onChangeRoleView,
  drillStage,
  onChangeDrillStage,
  leadsData,
  leadFilters,
  setLeadFilters,
  rawLeadsData,
  sequencesData,
  publishersData,
  applicationsData,
  commHubData,
  onJumpToTab,
  onRefresh,
  notify,
  reportError,
}: PipelineTabsProps) {
  // Lead side-sheet & timeline modal state
  const [createLeadOpen, setCreateLeadOpen] = useState(false);
  const [leadForm, setLeadForm] = useState({
    applicant_name: '',
    phone: '',
    country_code: '+91',
    email: '',
    source: 'website',
    program_id: '',
    lead_source_id: '',
    publisher_id: '',
    stage: 'lead',
  });
  const [selectedTimelineLead, setSelectedTimelineLead] = useState<any | null>(null);
  const [activityKind, setActivityKind] = useState('call_out');
  const [activityBody, setActivityBody] = useState('');
  const [followupChannel, setFollowupChannel] = useState('call');
  const [followupNote, setFollowupNote] = useState('');
  const [followupDate, setFollowupDate] = useState('2026-12-20');
  const [deleteTarget, setDeleteTarget] = useState<{ kind: string; id: string; label: string } | null>(null);

  // Column chooser for Leads table
  const [leadCols, setLeadCols] = useState({
    contact: true,
    programme: true,
    source: true,
    stage: true,
    counsellor: true,
    duplicate: true,
  });

  // Raw leads bulk selection & import state
  const [selectedRawIds, setSelectedRawIds] = useState<string[]>([]);
  const [rawCsvText, setRawCsvText] = useState('');
  const [dupHandlingMode, setDupHandlingMode] = useState<'flag' | 'skip' | 'update_payload'>('flag');
  const [lastRawImportResult, setLastRawImportResult] = useState<any | null>(null);

  // Drip sequence creation
  const [seqName, setSeqName] = useState('');
  const [seqStage, setSeqStage] = useState('lead');
  const [stepSeqId, setStepSeqId] = useState('');
  const [stepOrder, setStepOrder] = useState('1');
  const [stepDelay, setStepDelay] = useState('24');
  const [stepTemplateId, setStepTemplateId] = useState('');

  // Publisher creation
  const [pubName, setPubName] = useState('');
  const [pubKind, setPubKind] = useState('publisher');
  const [pubCode, setPubCode] = useState('');
  const [pubCpl, setPubCpl] = useState('120.00');

  // Multi-program application form
  const [appApplicantName, setAppApplicantName] = useState('');
  const [appEmail, setAppEmail] = useState('');
  const [appPhone, setAppPhone] = useState('');
  const [appProgramIds, setAppProgramIds] = useState<string[]>([]);

  // Communication hub dispatch
  const [commChannel, setCommChannel] = useState<'email' | 'sms' | 'whatsapp'>('email');
  const [commTemplateId, setCommTemplateId] = useState('');
  const [commStage, setCommStage] = useState('lead');
  const [commSubject, setCommSubject] = useState('Campus ERP Admission Counselling Update');
  const [commBody, setCommBody] = useState('Dear {{applicant_name}}, thank you for your interest in {{program_name}}.');

  const openLeadTimeline = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/admission-crm/leads/${id}`);
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.message || 'Unable to load lead timeline');
      }
      setSelectedTimelineLead(await res.json());
    } catch (e: any) {
      reportError(e.message);
    }
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/admission-crm/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...leadForm,
          program_id: leadForm.program_id || undefined,
          lead_source_id: leadForm.lead_source_id || undefined,
          publisher_id: leadForm.publisher_id || undefined,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Failed to create lead');
      setCreateLeadOpen(false);
      setLeadForm({
        applicant_name: '',
        phone: '',
        country_code: '+91',
        email: '',
        source: 'website',
        program_id: '',
        lead_source_id: '',
        publisher_id: '',
        stage: 'lead',
      });
      notify(
        body.duplicate_of_id
          ? `Lead created and linked as duplicate of #${body.duplicate_of_id} (owner notified).`
          : 'Lead created with country code auto-applied and counsellor assigned.'
      );
      await onRefresh();
    } catch (err: any) {
      reportError(err.message);
    }
  };

  const handleLogActivity = async () => {
    if (!selectedTimelineLead) return;
    try {
      const res = await fetch('/api/v1/admission-crm/activities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enquiry_id: selectedTimelineLead.id,
          kind: activityKind,
          outcome: 'completed',
          body: activityBody || `Logged ${activityKind} interaction`,
        }),
      });
      const b = await res.json();
      if (!res.ok) throw new Error(b.message || 'Failed to log activity');
      setActivityBody('');
      notify('Communication activity recorded on lead timeline.');
      await openLeadTimeline(selectedTimelineLead.id);
      await onRefresh();
    } catch (err: any) {
      reportError(err.message);
    }
  };

  const handleScheduleFollowup = async () => {
    if (!selectedTimelineLead) return;
    try {
      const res = await fetch('/api/v1/admission-crm/followups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enquiry_id: selectedTimelineLead.id,
          channel: followupChannel,
          note: followupNote || 'Scheduled counselling follow-up',
          next_on: followupDate,
        }),
      });
      const b = await res.json();
      if (!res.ok) throw new Error(b.message || 'Failed to schedule follow-up');
      setFollowupNote('');
      notify('Follow-up scheduled.');
      await openLeadTimeline(selectedTimelineLead.id);
      await onRefresh();
    } catch (err: any) {
      reportError(err.message);
    }
  };

  const handleExportCsv = async (endpoint: string, filename: string) => {
    try {
      const res = await fetch(endpoint);
      const b = await res.json();
      if (!res.ok) throw new Error(b.message || 'Export failed');
      const blob = new Blob([b.csv || ''], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      notify(`Exported ${b.rowCount ?? 0} rows to ${filename}.`);
    } catch (err: any) {
      reportError(err.message);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const url =
        deleteTarget.kind === 'lead'
          ? `/api/v1/admission-crm/leads/${deleteTarget.id}`
          : deleteTarget.kind === 'raw_lead'
          ? `/api/v1/admission-crm/raw-leads/${deleteTarget.id}`
          : `/api/v1/admission-crm/publishers/${deleteTarget.id}`;
      const res = await fetch(url, { method: 'DELETE' });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.message || 'Delete failed');
      }
      setDeleteTarget(null);
      notify('Record deleted.');
      await onRefresh();
    } catch (err: any) {
      reportError(err.message);
    }
  };

  // =========================================================================
  // TAB 1: DASHBOARD
  // =========================================================================
  if (activeTab === 'dashboard') {
    const kpis = dashboard?.kpis || {};
    const funnel = dashboard?.funnel || [];
    const sources = dashboard?.sourceBreakdown || [];
    const summary = dashboard?.featureEnhancementSummary || [];
    const drillRows = dashboard?.interactiveDrilldown || [];
    const academicYears = options?.academicYears || [];

    return (
      <div className="space-y-6" data-testid="crm-dashboard-panel">
        {/* Multi-Select Academic Year Filter & Role-Wise Dashboard Switcher */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#5D676E] mb-2">
              Multi-select academic year filter
            </p>
            <div className="flex flex-wrap gap-2">
              {academicYears.map((ay: any) => {
                const selected = selectedAyIds.includes(String(ay.id));
                return (
                  <button
                    key={ay.id}
                    type="button"
                    onClick={() => onToggleAyId(String(ay.id))}
                    className={`px-3 py-1 rounded text-xs font-semibold border transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
                      selected
                        ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                        : 'bg-[#F4F6F3] text-[#22272B] border-[#D5DBD7] hover:bg-[#E6ECF3]'
                    }`}
                  >
                    {ay.label} {ay.is_current ? '(Current)' : ''}
                  </button>
                );
              })}
              {selectedAyIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => onToggleAyId('CLEAR_ALL')}
                  className="text-xs text-[#1E3A5F] underline px-2 py-1"
                >
                  Show all years
                </button>
              )}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#5D676E] mb-2">
              Role-wise dashboard view
            </p>
            <div className="inline-flex rounded border border-[#D5DBD7] bg-[#F4F6F3] p-0.5">
              {[
                { id: 'admin', label: 'CRM Admin' },
                { id: 'team_lead', label: 'Team Lead' },
                { id: 'counsellor', label: 'Counsellor' },
              ].map((rv) => (
                <button
                  key={rv.id}
                  type="button"
                  onClick={() => onChangeRoleView(rv.id)}
                  className={`px-3 py-1 text-xs font-semibold rounded transition-colors ${
                    (dashboard?.activeRoleView || roleView) === rv.id
                      ? 'bg-[#23362F] text-white'
                      : 'text-[#5D676E] hover:text-[#22272B]'
                  }`}
                >
                  {rv.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E] font-medium">Total leads in scope</p>
            <p className="text-2xl font-bold text-[#22272B] mt-1">{kpis.total_leads ?? 0}</p>
            <p className="text-xs text-[#1F7A4D] mt-1">
              {kpis.verified_leads ?? 0} verified ({kpis.verified_leads_pct ?? 0}%)
            </p>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E] font-medium">Admitted & conversion rate</p>
            <p className="text-2xl font-bold text-[#1F7A4D] mt-1">{kpis.conversion_rate_pct ?? 0}%</p>
            <p className="text-xs text-[#5D676E] mt-1">
              {kpis.admitted_leads ?? 0} admitted · {kpis.offered_leads ?? 0} offered
            </p>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E] font-medium">Raw leads & duplicate alerts</p>
            <p className="text-2xl font-bold text-[#1E3A5F] mt-1">{kpis.pending_raw_leads ?? 0}</p>
            <p className="text-xs text-[#8C6207] mt-1">
              {kpis.duplicate_leads ?? 0} duplicate enquiries linked
            </p>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E] font-medium">Campaign budget & outreach</p>
            <p className="text-2xl font-bold text-[#22272B] mt-1">₹{kpis.total_campaign_budget ?? '0.00'}</p>
            <p className="text-xs text-[#5D676E] mt-1">
              {kpis.active_sequences ?? 0} drip sequences · {kpis.total_calls ?? 0} IVR calls
            </p>
          </div>
        </div>

        {/* Interactive Conversion Funnel & Source Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-[#D5DBD7] rounded-lg p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-[#22272B]">
                  Interactive conversion funnel (click a stage to drill down)
                </h3>
                <p className="text-xs text-[#5D676E]">
                  Configured stages filter the live lead preview table below.
                </p>
              </div>
              {drillStage !== 'all' && (
                <Button variant="quiet" size="sm" onClick={() => onChangeDrillStage('all')}>
                  Reset stage filter
                </Button>
              )}
            </div>
            <div className="space-y-3">
              {funnel.map((st: any) => (
                <button
                  key={st.stage}
                  type="button"
                  onClick={() => onChangeDrillStage(drillStage === st.stage ? 'all' : st.stage)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    drillStage === st.stage
                      ? 'border-[#1E3A5F] bg-[#E6ECF3]'
                      : 'border-[#D5DBD7] hover:bg-[#F4F6F3]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-[#22272B] mb-1">
                    <span>{st.label}</span>
                    <span>
                      {st.count} leads ({st.percentage}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-[#E9EFEA] rounded overflow-hidden">
                    <div
                      className="h-full rounded"
                      style={{
                        width: `${Math.max(4, Math.min(100, st.percentage || 0))}%`,
                        backgroundColor: st.colour || '#1E3A5F',
                      }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg p-5">
            <h3 className="text-base font-bold text-[#22272B] mb-1">Admission CRM feature summary</h3>
            <p className="text-xs text-[#5D676E] mb-4">Live operational status across CRM sub-modules</p>
            <div className="space-y-2.5">
              {summary.map((item: any) => (
                <div key={item.key} className="p-2.5 rounded border border-[#D5DBD7] bg-[#F4F6F3]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#22272B]">{item.title}</span>
                    <Badge variant="success">Active</Badge>
                  </div>
                  <p className="text-xs text-[#5D676E] mt-1">{item.metric}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Interactive Drill-Down Leads Preview & Source Matrix */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#D5DBD7] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#22272B]">
                Interactive role-wise lead drill-down {drillStage !== 'all' ? `(Stage: ${drillStage})` : ''}
              </h3>
              <Button variant="quiet" size="sm" onClick={() => onJumpToTab('leads')}>
                Open full leads workspace
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] leading-[18px]">
                <thead className="bg-[#F4F6F3] text-[#5D676E] border-b border-[#D5DBD7]">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">Applicant</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Phone</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Programme</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Stage</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Counsellor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {drillRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-[#5D676E]">
                        No leads match the selected academic year and stage filter.
                      </td>
                    </tr>
                  ) : (
                    drillRows.map((r: any) => (
                      <tr key={r.id} className="hover:bg-[#F4F6F3]">
                        <td className="px-4 py-2.5 font-medium text-[#22272B]">
                          {r.applicant_name}{' '}
                          {r.duplicate_of_id && <Badge variant="attention">Duplicate</Badge>}
                        </td>
                        <td className="px-4 py-2.5 text-[#5D676E]">{r.phone || '—'}</td>
                        <td className="px-4 py-2.5">{r.program_code || '—'}</td>
                        <td className="px-4 py-2.5">
                          <Badge variant="info">{r.stage}</Badge>
                        </td>
                        <td className="px-4 py-2.5 text-[#5D676E]">{r.counsellor_name || 'Unassigned'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg p-5">
            <h3 className="text-sm font-bold text-[#22272B] mb-3">Lead source conversion</h3>
            <div className="space-y-2">
              {sources.map((s: any) => (
                <div key={s.source} className="flex items-center justify-between text-xs py-1.5 border-b border-[#F4F6F3]">
                  <span className="font-medium text-[#22272B]">{s.source}</span>
                  <span className="text-[#5D676E]">
                    {s.total} leads · <strong className="text-[#1F7A4D]">{s.conversion_pct}%</strong>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 2: LEADS (admission_enquiry, enquiry_followup, crm_activity)
  // =========================================================================
  if (activeTab === 'leads') {
    const duplicateCount = leadsData.data.filter((l) => l.duplicate_of_id).length;

    return (
      <div className="space-y-5" data-testid="crm-leads-panel">
        {duplicateCount > 0 && (
          <div className="bg-[#FBF1DA] border border-[#EED7A2] text-[#8C6207] px-4 py-3 rounded-lg text-xs flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Duplicate lead notification:</strong> {duplicateCount} lead(s) in this view matched an existing phone or email and automatically notified the lead owner.
            </span>
            <button
              type="button"
              onClick={() =>
                setLeadFilters((prev) => ({
                  ...prev,
                  duplicates_only: prev.duplicates_only === 'true' ? '' : 'true',
                }))
              }
              className="underline font-semibold"
            >
              {leadFilters.duplicates_only === 'true' ? 'Show all leads' : 'Filter duplicate leads'}
            </button>
          </div>
        )}

        {/* Filter Bar + Column Chooser + Primary Actions */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <input
                type="search"
                aria-label="Search leads"
                placeholder="Search name, phone, email..."
                value={leadFilters.search || ''}
                onChange={(e) => setLeadFilters((p) => ({ ...p, search: e.target.value }))}
                className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm w-60 focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
              />
              <select
                aria-label="Filter stage"
                value={leadFilters.stage || 'all'}
                onChange={(e) => setLeadFilters((p) => ({ ...p, stage: e.target.value }))}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
              >
                <option value="all">All funnel stages</option>
                <option value="lead">New lead</option>
                <option value="qualified">Qualified</option>
                <option value="applied">Applied</option>
                <option value="offered">Offered</option>
                <option value="admitted">Admitted</option>
                <option value="dropped">Dropped</option>
              </select>
              <select
                aria-label="Filter programme"
                value={leadFilters.program_id || 'all'}
                onChange={(e) => setLeadFilters((p) => ({ ...p, program_id: e.target.value }))}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
              >
                <option value="all">All programmes</option>
                {(options?.programs || []).map((pr: any) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.code} — {pr.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleExportCsv('/api/v1/admission-crm/leads/export', 'crm_leads_export.csv')}
              >
                Export CSV
              </Button>
              <Button variant="primary" size="sm" onClick={() => setCreateLeadOpen(true)}>
                Create lead
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[#5D676E] pt-1 border-t border-[#F4F6F3]">
            <span className="font-semibold">Columns:</span>
            {Object.entries(leadCols).map(([key, checked]) => (
              <label key={key} className="inline-flex items-center gap-1 cursor-pointer capitalize">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => setLeadCols((c) => ({ ...c, [key]: !checked }))}
                />
                {key}
              </label>
            ))}
          </div>
        </div>

        {/* Leads Data Table */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
          {leadsData.data.length === 0 ? (
            <EmptyState
              title="No admission leads found"
              description="Create a new lead, import raw leads, or connect your college web widget to capture enquiries."
              actionLabel="Create lead"
              onAction={() => setCreateLeadOpen(true)}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] leading-[18px]">
                <thead className="bg-[#F4F6F3] text-[#5D676E] border-b border-[#D5DBD7]">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">Applicant</th>
                    {leadCols.contact && <th className="text-left px-4 py-3 font-semibold">Country code & contact</th>}
                    {leadCols.programme && <th className="text-left px-4 py-3 font-semibold">Programme</th>}
                    {leadCols.source && <th className="text-left px-4 py-3 font-semibold">Source / Publisher</th>}
                    {leadCols.stage && <th className="text-left px-4 py-3 font-semibold">Stage & score</th>}
                    {leadCols.counsellor && <th className="text-left px-4 py-3 font-semibold">Counsellor</th>}
                    {leadCols.duplicate && <th className="text-left px-4 py-3 font-semibold">De-dup status</th>}
                    <th className="text-right px-4 py-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {leadsData.data.map((lead: any) => (
                    <tr key={lead.id} className="hover:bg-[#F4F6F3]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#22272B]">{lead.applicant_name}</div>
                        <div className="text-xs text-[#5D676E]">{lead.created_at_ist || ''}</div>
                      </td>
                      {leadCols.contact && (
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#22272B]">
                            <Badge variant="neutral" className="mr-1">
                              {lead.country_code || '+91'}
                            </Badge>
                            {lead.phone || '—'}
                          </div>
                          <div className="text-xs text-[#5D676E]">{lead.email || '—'}</div>
                        </td>
                      )}
                      {leadCols.programme && (
                        <td className="px-4 py-3">{lead.program_code || 'General'}</td>
                      )}
                      {leadCols.source && (
                        <td className="px-4 py-3">
                          <div>{lead.lead_source_label || lead.source || 'Direct'}</div>
                          {lead.publisher_name && (
                            <div className="text-xs text-[#5D676E]">{lead.publisher_name}</div>
                          )}
                        </td>
                      )}
                      {leadCols.stage && (
                        <td className="px-4 py-3">
                          <Badge variant={lead.stage === 'admitted' ? 'success' : 'info'}>{lead.stage}</Badge>
                          {lead.score != null && (
                            <span className="ml-1.5 text-xs font-semibold text-[#5D676E]">
                              Score: {lead.score}
                            </span>
                          )}
                        </td>
                      )}
                      {leadCols.counsellor && (
                        <td className="px-4 py-3 text-[#22272B]">{lead.counsellor_name || 'Auto-queue'}</td>
                      )}
                      {leadCols.duplicate && (
                        <td className="px-4 py-3">
                          {lead.duplicate_of_id ? (
                            <Badge variant="attention">Dup of #{lead.duplicate_of_id}</Badge>
                          ) : lead.is_verified ? (
                            <Badge variant="success">Verified</Badge>
                          ) : (
                            <Badge variant="neutral">Unique</Badge>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right space-x-2">
                        <Button variant="quiet" size="sm" onClick={() => openLeadTimeline(lead.id)}>
                          Timeline ({Number(lead.activity_count || 0) + Number(lead.followup_count || 0)})
                        </Button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({ kind: 'lead', id: lead.id, label: lead.applicant_name })
                          }
                          className="text-xs text-[#B42318] hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Create Lead SideSheet */}
        <SideSheet
          isOpen={createLeadOpen}
          onClose={() => setCreateLeadOpen(false)}
          title="Create admission lead"
          subtitle="Country code auto-applies (+91 default), duplicate check runs on phone/email, and priority assignment rules assign a counsellor."
        >
          <form onSubmit={handleCreateLead} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">Applicant full name *</label>
              <input
                required
                type="text"
                value={leadForm.applicant_name}
                onChange={(e) => setLeadForm((p) => ({ ...p, applicant_name: e.target.value }))}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-semibold text-[#22272B] mb-1">Country code</label>
                <select
                  value={leadForm.country_code}
                  onChange={(e) => setLeadForm((p) => ({ ...p, country_code: e.target.value }))}
                  className="w-full border border-[#D5DBD7] rounded px-2 py-2 text-sm bg-white"
                >
                  <option value="+91">+91 (India)</option>
                  <option value="+971">+971 (UAE)</option>
                  <option value="+977">+977 (Nepal)</option>
                  <option value="+1">+1 (US/CA)</option>
                  <option value="+44">+44 (UK)</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-[#22272B] mb-1">Mobile phone</label>
                <input
                  type="tel"
                  placeholder="9845012345"
                  value={leadForm.phone}
                  onChange={(e) => setLeadForm((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">Email address</label>
              <input
                type="email"
                value={leadForm.email}
                onChange={(e) => setLeadForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#22272B] mb-1">Programme</label>
                <select
                  value={leadForm.program_id}
                  onChange={(e) => setLeadForm((p) => ({ ...p, program_id: e.target.value }))}
                  className="w-full border border-[#D5DBD7] rounded px-2 py-2 text-sm bg-white"
                >
                  <option value="">Select programme</option>
                  {(options?.programs || []).map((pr: any) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#22272B] mb-1">Lead source</label>
                <select
                  value={leadForm.lead_source_id}
                  onChange={(e) => setLeadForm((p) => ({ ...p, lead_source_id: e.target.value }))}
                  className="w-full border border-[#D5DBD7] rounded px-2 py-2 text-sm bg-white"
                >
                  <option value="">Default source</option>
                  {(options?.leadSources || []).map((ls: any) => (
                    <option key={ls.id} value={ls.id}>
                      {ls.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setCreateLeadOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save lead
              </Button>
            </div>
          </form>
        </SideSheet>

        {/* Lead Communication & Activity History SideSheet */}
        <SideSheet
          isOpen={Boolean(selectedTimelineLead)}
          onClose={() => setSelectedTimelineLead(null)}
          title={selectedTimelineLead ? `${selectedTimelineLead.applicant_name} — Activity history` : 'Timeline'}
          subtitle="Lead communication, calls, WhatsApp, follow-ups and duplicate owner notifications."
        >
          {selectedTimelineLead && (
            <div className="space-y-5">
              <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7] text-xs space-y-1">
                <div>
                  <strong>Phone:</strong> {selectedTimelineLead.country_code || '+91'}{' '}
                  {selectedTimelineLead.phone || '—'} · <strong>Email:</strong>{' '}
                  {selectedTimelineLead.email || '—'}
                </div>
                <div>
                  <strong>Counsellor:</strong> {selectedTimelineLead.counsellor_name || 'Unassigned'} ·{' '}
                  <strong>Stage:</strong> {selectedTimelineLead.stage}
                </div>
              </div>

              <div className="border border-[#D5DBD7] rounded p-3 space-y-2">
                <p className="text-xs font-bold text-[#22272B]">Log counselling communication</p>
                <div className="flex gap-2">
                  <select
                    value={activityKind}
                    onChange={(e) => setActivityKind(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs bg-white"
                  >
                    <option value="call_out">Outbound call</option>
                    <option value="call_in">Inbound call</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="email">Email</option>
                    <option value="sms">SMS</option>
                    <option value="visit">Campus visit</option>
                    <option value="note">Counsellor note</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Summary or outcome..."
                    value={activityBody}
                    onChange={(e) => setActivityBody(e.target.value)}
                    className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
                  />
                  <Button size="sm" onClick={handleLogActivity}>
                    Log activity
                  </Button>
                </div>
              </div>

              <div className="border border-[#D5DBD7] rounded p-3 space-y-2">
                <p className="text-xs font-bold text-[#22272B]">Schedule next follow-up</p>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={followupChannel}
                    onChange={(e) => setFollowupChannel(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs bg-white"
                  >
                    <option value="call">Call</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="email">Email</option>
                    <option value="visit">Visit</option>
                  </select>
                  <input
                    type="date"
                    value={followupDate}
                    onChange={(e) => setFollowupDate(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs"
                  />
                  <Button size="sm" variant="secondary" onClick={handleScheduleFollowup}>
                    Schedule
                  </Button>
                </div>
                <input
                  type="text"
                  placeholder="Follow-up note..."
                  value={followupNote}
                  onChange={(e) => setFollowupNote(e.target.value)}
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
                />
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase text-[#5D676E] mb-2">
                  Chronological communication & activity history
                </h4>
                <div className="space-y-2">
                  {(selectedTimelineLead.activities || []).map((act: any) => (
                    <div key={act.id} className="p-2.5 border border-[#D5DBD7] rounded text-xs">
                      <div className="flex justify-between font-semibold">
                        <span className="uppercase text-[#1E3A5F]">{act.kind}</span>
                        <span className="text-[#5D676E]">{act.occurred_at_ist}</span>
                      </div>
                      <p className="text-[#22272B] mt-1">{act.body || act.outcome || 'Interaction logged'}</p>
                    </div>
                  ))}
                  {(selectedTimelineLead.followups || []).map((f: any) => (
                    <div key={`fol-${f.id}`} className="p-2.5 border border-[#EED7A2] bg-[#FBF1DA] rounded text-xs">
                      <div className="flex justify-between font-semibold text-[#8C6207]">
                        <span>Follow-up ({f.channel})</span>
                        <span>Next on: {f.next_on_ist || '—'}</span>
                      </div>
                      <p className="mt-1 text-[#22272B]">{f.note}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </SideSheet>

        <Dialog
          isOpen={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          title="Confirm deletion"
          description={`Delete '${deleteTarget?.label || ''}' permanently? This action is recorded in the audit log.`}
          confirmLabel="Delete record"
          onConfirm={handleConfirmDelete}
        />
      </div>
    );
  }

  // =========================================================================
  // TAB 3: RAW LEADS (crm_raw_lead, import_job, Facebook Webhook)
  // =========================================================================
  if (activeTab === 'raw_leads') {
    const handleBulkImportRaw = async () => {
      try {
        const res = await fetch('/api/v1/admission-crm/raw-leads/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            csv: rawCsvText,
            duplicate_handling: dupHandlingMode,
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Raw lead import failed');
        setLastRawImportResult(b);
        setRawCsvText('');
        notify(`Imported ${b.ok_rows} raw lead(s) (${b.duplicate_rows} duplicates, ${b.error_rows} errors).`);
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const handleBulkConvert = async () => {
      const targetIds =
        selectedRawIds.length > 0
          ? selectedRawIds
          : rawLeadsData.data.filter((r) => r.status === 'new').map((r) => r.id);
      if (targetIds.length === 0) {
        reportError('Select at least one unconverted raw lead to convert.');
        return;
      }
      try {
        const res = await fetch('/api/v1/admission-crm/raw-leads/bulk-convert', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            raw_lead_ids: targetIds,
            include_duplicates: true,
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Bulk conversion failed');
        setSelectedRawIds([]);
        notify(`Converted ${b.converted_count} raw lead(s) into assigned CRM leads.`);
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-raw-leads-panel">
        {/* Bulk Lead Import & Facebook Webhook Auto-Sync Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#22272B]">Raw leads — Bulk CSV lead import</h3>
              <a
                href="/api/v1/admission-crm/raw-leads/import/template"
                className="text-xs font-semibold text-[#1E3A5F] underline"
              >
                Download CSV template
              </a>
            </div>
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-[#5D676E]">Duplicate handling during import:</label>
              <select
                aria-label="Duplicate handling mode"
                value={dupHandlingMode}
                onChange={(e) => setDupHandlingMode(e.target.value as any)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1 text-xs bg-white"
              >
                <option value="flag">Flag as duplicate & link to existing lead</option>
                <option value="skip">Skip duplicate rows & log in error file</option>
                <option value="update_payload">Merge UTM/payload into existing raw lead</option>
              </select>
            </div>
            <textarea
              rows={3}
              placeholder="applicant_name,phone,email,source,city,program_code&#10;Raghavendra Rao,9845110099,raghav@example.in,fair,Mysuru,BTECH-CSE"
              value={rawCsvText}
              onChange={(e) => setRawCsvText(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded p-2.5 text-xs font-mono"
            />
            <div className="flex items-center justify-between">
              <Button size="sm" onClick={handleBulkImportRaw} disabled={!rawCsvText.trim()}>
                Import raw leads CSV
              </Button>
              {lastRawImportResult?.error_csv && (
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([lastRawImportResult.error_csv], { type: 'text/csv' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'raw_leads_import_errors.csv';
                    a.click();
                  }}
                  className="text-xs text-[#B42318] underline font-semibold"
                >
                  Download import error file ({lastRawImportResult.error_rows} errors)
                </button>
              )}
            </div>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#22272B]">Facebook Lead Auto-Sync via Webhook</h3>
              <Badge variant="success">HMAC-SHA256 Verified</Badge>
            </div>
            <p className="text-xs text-[#5D676E]">
              Meta Lead Ads push leads directly into <code>crm_raw_lead</code> via signature-verified webhook with idempotency and duplicate lead identification.
            </p>
            <div className="p-3 bg-[#F4F6F3] border border-[#D5DBD7] rounded text-xs font-mono break-all">
              POST /api/v1/admission-crm/webhooks/meta-lead-ads
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button size="sm" variant="primary" onClick={handleBulkConvert}>
                Convert selected raw leads to leads ({selectedRawIds.length || 'All new'})
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => handleExportCsv('/api/v1/admission-crm/raw-leads/export', 'crm_raw_leads.csv')}
              >
                Export raw leads
              </Button>
            </div>
          </div>
        </div>

        {/* Raw Leads Table */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-[#5D676E] border-b border-[#D5DBD7]">
                <tr>
                  <th className="px-4 py-3 text-left w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all raw leads"
                      checked={selectedRawIds.length > 0 && selectedRawIds.length === rawLeadsData.data.length}
                      onChange={(e) =>
                        setSelectedRawIds(e.target.checked ? rawLeadsData.data.map((r) => r.id) : [])
                      }
                    />
                  </th>
                  <th className="text-left px-4 py-3 font-semibold">Prospect</th>
                  <th className="text-left px-4 py-3 font-semibold">Source</th>
                  <th className="text-left px-4 py-3 font-semibold">Phone & Email</th>
                  <th className="text-left px-4 py-3 font-semibold">Duplicate / Conversion identification</th>
                  <th className="text-left px-4 py-3 font-semibold">Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {rawLeadsData.data.map((rl: any) => (
                  <tr key={rl.id} className="hover:bg-[#F4F6F3]">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedRawIds.includes(rl.id)}
                        onChange={(e) =>
                          setSelectedRawIds((prev) =>
                            e.target.checked ? [...prev, rl.id] : prev.filter((x) => x !== rl.id)
                          )
                        }
                      />
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#22272B]">{rl.applicant_name}</td>
                    <td className="px-4 py-3">
                      <Badge variant="info">{rl.source}</Badge>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div>{rl.phone || '—'}</div>
                      <div className="text-[#5D676E]">{rl.email || '—'}</div>
                    </td>
                    <td className="px-4 py-3">
                      {rl.status === 'duplicate' ? (
                        <Badge variant="attention">
                          Duplicate {rl.duplicate_of_enquiry_id ? `of Lead #${rl.duplicate_of_enquiry_id}` : ''}
                        </Badge>
                      ) : rl.status === 'converted' ? (
                        <Badge variant="success">Converted → Lead #{rl.converted_enquiry_id}</Badge>
                      ) : (
                        <Badge variant="neutral">{rl.status}</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#5D676E]">{rl.received_at_ist}</td>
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
  // TAB 4: DRIP LEAD MARKETING (crm_sequence, crm_sequence_step, crm_sequence_enrollment)
  // =========================================================================
  if (activeTab === 'drip_marketing') {
    const createSeq = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/sequences', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: seqName, trigger_stage: seqStage, is_active: true }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Failed to create sequence');
        setSeqName('');
        notify('Drip marketing sequence created.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const addStep = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/sequence-steps', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sequence_id: stepSeqId,
            seq: Number(stepOrder),
            delay_hours: Number(stepDelay),
            template_id: stepTemplateId,
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Failed to add sequence step');
        notify('Drip sequence step saved.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const runDue = async () => {
      try {
        const res = await fetch('/api/v1/admission-crm/sequences/run-due', { method: 'POST' });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Failed to execute drip steps');
        notify(`Processed ${b.processed} due enrollment(s) and dispatched ${b.dispatched} message(s).`);
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-drip-panel">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form onSubmit={createSeq} className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#22272B]">Create automated drip sequence</h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                type="text"
                placeholder="Sequence name (e.g. CET Welcome Series)"
                value={seqName}
                onChange={(e) => setSeqName(e.target.value)}
                className="border border-[#D5DBD7] rounded px-3 py-2 text-xs"
              />
              <select
                value={seqStage}
                onChange={(e) => setSeqStage(e.target.value)}
                className="border border-[#D5DBD7] rounded px-3 py-2 text-xs bg-white"
              >
                <option value="lead">Trigger on: New lead</option>
                <option value="qualified">Trigger on: Qualified</option>
                <option value="applied">Trigger on: Applied</option>
                <option value="offered">Trigger on: Offered</option>
              </select>
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm">
                Create sequence
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={runDue}>
                Run due drip messages
              </Button>
            </div>
          </form>

          <form onSubmit={addStep} className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#22272B]">Add timed message step to sequence</h3>
            <div className="grid grid-cols-2 gap-2">
              <select
                required
                value={stepSeqId}
                onChange={(e) => setStepSeqId(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2 py-2 text-xs bg-white"
              >
                <option value="">Select sequence</option>
                {sequencesData.data.map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                required
                value={stepTemplateId}
                onChange={(e) => setStepTemplateId(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2 py-2 text-xs bg-white"
              >
                <option value="">Select message template</option>
                {(options?.messageTemplates || []).map((t: any) => (
                  <option key={t.id} value={t.id}>
                    [{t.channel}] {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min={1}
                value={stepOrder}
                onChange={(e) => setStepOrder(e.target.value)}
                placeholder="Step #"
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                min={0}
                value={stepDelay}
                onChange={(e) => setStepDelay(e.target.value)}
                placeholder="Delay hours"
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <Button type="submit" size="sm" variant="secondary">
                Save step
              </Button>
            </div>
          </form>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sequencesData.data.map((seq: any) => (
            <div key={seq.id} className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm text-[#22272B]">{seq.name}</h4>
                  <p className="text-xs text-[#5D676E]">
                    Auto-enrolls stage: <strong>{seq.trigger_stage}</strong> · {seq.active_enrollments} active leads
                  </p>
                </div>
                <Badge variant={seq.is_active ? 'success' : 'neutral'}>
                  {seq.is_active ? 'Active' : 'Paused'}
                </Badge>
              </div>
              <div className="space-y-1 pt-2 border-t border-[#F4F6F3]">
                {(seq.steps || []).map((st: any) => (
                  <div key={st.id} className="text-xs flex justify-between text-[#5D676E]">
                    <span>
                      Step {st.seq}: {st.template_name || `Template #${st.template_id}`} ({st.template_channel})
                    </span>
                    <span>+{st.delay_hours}h</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 5: PUBLISHERS (crm_publisher — Verified Leads % & Conversion Analysis)
  // =========================================================================
  if (activeTab === 'publishers') {
    const ov = publishersData.overview || {};
    const nonConsultancy = (publishersData.data || []).filter((p: any) => p.kind !== 'consultancy');

    const handleAddPublisher = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/publishers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: pubName,
            kind: pubKind,
            tracking_code: pubCode || undefined,
            cost_per_lead: pubCpl,
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Failed to add publisher');
        setPubName('');
        setPubCode('');
        notify('Publisher added.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-publishers-panel">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">Active publishers</p>
            <p className="text-2xl font-bold text-[#22272B] mt-1">{ov.publisher_count ?? 0}</p>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">Publisher attributed leads</p>
            <p className="text-2xl font-bold text-[#22272B] mt-1">{ov.total_leads ?? 0}</p>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">Verified leads percentage</p>
            <p className="text-2xl font-bold text-[#1F7A4D] mt-1">{ov.verified_leads_pct ?? 0}%</p>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">Lead-to-admission conversion</p>
            <p className="text-2xl font-bold text-[#1E3A5F] mt-1">{ov.overall_conversion_pct ?? 0}%</p>
          </div>
        </div>

        <form onSubmit={handleAddPublisher} className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Publisher name *</label>
            <input
              required
              type="text"
              placeholder="e.g. CollegeDekho / Careers360"
              value={pubName}
              onChange={(e) => setPubName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs w-52"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Channel kind</label>
            <select
              value={pubKind}
              onChange={(e) => setPubKind(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="publisher">Publisher portal</option>
              <option value="ad_network">Ad network</option>
              <option value="agent">Field agent</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Cost per lead (₹)</label>
            <input
              type="text"
              value={pubCpl}
              onChange={(e) => setPubCpl(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs w-28"
            />
          </div>
          <Button type="submit" size="sm">
            Add publisher
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => handleExportCsv('/api/v1/admission-crm/publishers/export', 'crm_publishers_quality.csv')}
          >
            Export quality analysis
          </Button>
        </form>

        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-[#D5DBD7] font-bold text-sm text-[#22272B]">
            Publisher — Lead quality & conversion analysis
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-[#5D676E] border-b border-[#D5DBD7]">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Publisher</th>
                  <th className="text-left px-4 py-3 font-semibold">Tracking code</th>
                  <th className="text-right px-4 py-3 font-semibold">Leads</th>
                  <th className="text-right px-4 py-3 font-semibold">Verified %</th>
                  <th className="text-right px-4 py-3 font-semibold">Admitted</th>
                  <th className="text-right px-4 py-3 font-semibold">Conversion %</th>
                  <th className="text-right px-4 py-3 font-semibold">CPL (₹)</th>
                  <th className="text-right px-4 py-3 font-semibold">Est. spend (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {nonConsultancy.map((p: any) => (
                  <tr key={p.id} className="hover:bg-[#F4F6F3]">
                    <td className="px-4 py-3 font-semibold text-[#22272B]">{p.name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#5D676E]">{p.tracking_code}</td>
                    <td className="px-4 py-3 text-right">{p.total_leads}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#1F7A4D]">{p.verified_leads_pct}%</td>
                    <td className="px-4 py-3 text-right">{p.admitted_leads}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#1E3A5F]">{p.conversion_pct}%</td>
                    <td className="px-4 py-3 text-right">₹{p.cost_per_lead || '0.00'}</td>
                    <td className="px-4 py-3 text-right">₹{p.estimated_cpl_spend}</td>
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
  // TAB 6: APPLICATIONS (form_response, multi-program selection)
  // =========================================================================
  if (activeTab === 'applications') {
    const toggleProg = (pid: string) => {
      setAppProgramIds((prev) => (prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid]));
    };

    const submitApp = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/applications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            applicant_name: appApplicantName,
            email: appEmail || undefined,
            phone: appPhone || undefined,
            program_ids: appProgramIds,
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Application submission failed');
        setAppApplicantName('');
        setAppEmail('');
        setAppPhone('');
        setAppProgramIds([]);
        notify(`Application recorded with ${b.selected_program_ids?.length || 1} programme preference(s).`);
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-applications-panel">
        <form onSubmit={submitApp} className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#22272B]">
              Capture CRM application (supports multiple programme preferences in a single form)
            </h3>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => handleExportCsv('/api/v1/admission-crm/applications/export', 'crm_applications.csv')}
            >
              Export applications
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              required
              type="text"
              placeholder="Applicant full name *"
              value={appApplicantName}
              onChange={(e) => setAppApplicantName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-2 text-xs"
            />
            <input
              type="email"
              placeholder="Applicant email"
              value={appEmail}
              onChange={(e) => setAppEmail(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-2 text-xs"
            />
            <input
              type="tel"
              placeholder="Mobile phone"
              value={appPhone}
              onChange={(e) => setAppPhone(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-2 text-xs"
            />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#5D676E] mb-1.5">
              Select programme preference(s) (Multi-programme selection):
            </p>
            <div className="flex flex-wrap gap-2">
              {(options?.programs || []).map((pr: any) => {
                const active = appProgramIds.includes(String(pr.id));
                return (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => toggleProg(String(pr.id))}
                    className={`px-2.5 py-1 rounded text-xs border font-medium ${
                      active
                        ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                        : 'bg-[#F4F6F3] text-[#22272B] border-[#D5DBD7]'
                    }`}
                  >
                    {pr.code} — {pr.name}
                  </button>
                );
              })}
            </div>
          </div>
          <Button type="submit" size="sm">
            Record application
          </Button>
        </form>

        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-[#5D676E] border-b border-[#D5DBD7]">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Applicant</th>
                  <th className="text-left px-4 py-3 font-semibold">Form</th>
                  <th className="text-left px-4 py-3 font-semibold">Selected programmes</th>
                  <th className="text-left px-4 py-3 font-semibold">Evaluated score</th>
                  <th className="text-left px-4 py-3 font-semibold">Status</th>
                  <th className="text-left px-4 py-3 font-semibold">Offer status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(applicationsData.data || []).map((app: any) => (
                  <tr key={app.id} className="hover:bg-[#F4F6F3]">
                    <td className="px-4 py-3 font-semibold text-[#22272B]">{app.applicant_name}</td>
                    <td className="px-4 py-3 text-xs text-[#5D676E]">{app.form_title}</td>
                    <td className="px-4 py-3 text-xs">
                      {(app.selected_program_ids || []).length > 0
                        ? `${app.selected_program_ids.length} preference(s) (${app.program_code || 'Primary'})`
                        : app.program_code || '—'}
                    </td>
                    <td className="px-4 py-3 font-semibold">{app.evaluated_score ?? 'Pending'}</td>
                    <td className="px-4 py-3">
                      <Badge variant="info">{app.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      {app.offer_status ? (
                        <Badge variant="success">{app.offer_status}</Badge>
                      ) : (
                        <span className="text-xs text-[#5D676E]">Not issued</span>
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
  // TAB 7: COMMUNICATION HUB (message, message_template, integration_account)
  // =========================================================================
  if (activeTab === 'communication_hub') {
    const sendOutreach = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/communication-hub/dispatch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel: commChannel,
            template_id: commTemplateId || undefined,
            target_stage: commStage,
            subject: commSubject,
            body: commBody,
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Outreach dispatch failed');
        notify(`Dispatched ${b.sent_count} ${b.channel} message(s) via ${b.provider}.`);
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-comm-hub-panel">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form onSubmit={sendOutreach} className="lg:col-span-2 bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#22272B]">
              Communication Hub — Stage-targeted Email (Resend), DLT SMS (Twilio) & WhatsApp outreach
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={commChannel}
                onChange={(e) => setCommChannel(e.target.value as any)}
                className="border border-[#D5DBD7] rounded px-2.5 py-2 text-xs bg-white"
              >
                <option value="email">Email (Resend)</option>
                <option value="whatsapp">WhatsApp Business</option>
                <option value="sms">SMS (Twilio DLT)</option>
              </select>
              <select
                value={commStage}
                onChange={(e) => setCommStage(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-2 text-xs bg-white"
              >
                <option value="all">All visible stages</option>
                <option value="lead">New leads</option>
                <option value="qualified">Qualified leads</option>
                <option value="applied">Applicants</option>
                <option value="offered">Offered candidates</option>
              </select>
              <select
                value={commTemplateId}
                onChange={(e) => setCommTemplateId(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-2 text-xs bg-white"
              >
                <option value="">Custom / Select template</option>
                {(commHubData?.templates || [])
                  .filter((t: any) => t.channel === commChannel)
                  .map((t: any) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </select>
            </div>
            {commChannel === 'email' && (
              <input
                type="text"
                value={commSubject}
                onChange={(e) => setCommSubject(e.target.value)}
                placeholder="Email subject"
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-xs"
              />
            )}
            <textarea
              rows={3}
              value={commBody}
              onChange={(e) => setCommBody(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded p-2.5 text-xs"
            />
            <Button type="submit" size="sm">
              Dispatch outreach
            </Button>
          </form>

          <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-2.5">
            <h3 className="text-sm font-bold text-[#22272B]">Connected messaging providers</h3>
            {(commHubData?.integrations || []).map((acc: any) => (
              <div key={acc.id} className="p-2.5 border border-[#D5DBD7] rounded bg-[#F4F6F3] text-xs">
                <div className="flex justify-between font-semibold">
                  <span className="uppercase">{acc.kind} — {acc.provider}</span>
                  <Badge variant={acc.is_active ? 'success' : 'neutral'}>
                    {acc.is_active ? 'Active' : 'Off'}
                  </Badge>
                </div>
                <div className="text-[#5D676E] mt-1">Secret ref: {acc.secret_ref}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-[#D5DBD7] font-bold text-sm">Recent outreach delivery log</div>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-[#5D676E] border-b border-[#D5DBD7]">
                <tr>
                  <th className="text-left px-4 py-2.5 font-semibold">Channel</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Recipient</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Provider</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Status</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Sent (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(commHubData?.messages || []).slice(0, 20).map((m: any) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 uppercase font-semibold text-xs">{m.channel}</td>
                    <td className="px-4 py-2.5">{m.to_address}</td>
                    <td className="px-4 py-2.5 text-xs text-[#5D676E]">{m.provider_ref}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={m.status === 'failed' ? 'danger' : 'success'}>{m.status}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#5D676E]">{m.sent_at_ist}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
