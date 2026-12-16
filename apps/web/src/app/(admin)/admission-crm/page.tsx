'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';
import { PipelineAndOutreachTabs } from './components/PipelineAndOutreachTabs';
import { EngagementAndOperationsTabs } from './components/EngagementAndOperationsTabs';
import { SettingsTeamsAndConsultancyTabs } from './components/SettingsTeamsAndConsultancyTabs';

export type AdmissionCrmAdminTab =
  | 'dashboard'
  | 'leads'
  | 'raw_leads'
  | 'drip_marketing'
  | 'publishers'
  | 'applications'
  | 'communication_hub'
  | 'ad_campaigns'
  | 'ivr_dashboard'
  | 'workflow'
  | 'query_manager'
  | 'student_crm'
  | 'fees_manager'
  | 'report_builder'
  | 'post_application'
  | 'evaluation'
  | 'settings'
  | 'whatsapp_settings'
  | 'team_lead_dashboard'
  | 'consultancy';

const CRM_TABS: Array<{ id: AdmissionCrmAdminTab; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'leads', label: 'Leads' },
  { id: 'raw_leads', label: 'Raw Leads' },
  { id: 'drip_marketing', label: 'Drip Lead Marketing' },
  { id: 'publishers', label: 'Publishers' },
  { id: 'applications', label: 'Applications' },
  { id: 'communication_hub', label: 'Communication Hub' },
  { id: 'ad_campaigns', label: 'Ad Campaigns' },
  { id: 'ivr_dashboard', label: 'IVR Dashboard' },
  { id: 'workflow', label: 'Workflow' },
  { id: 'query_manager', label: 'Query Manager' },
  { id: 'student_crm', label: 'Student CRM' },
  { id: 'fees_manager', label: 'Fees Manager' },
  { id: 'report_builder', label: 'Report Builder' },
  { id: 'post_application', label: 'Post Application' },
  { id: 'evaluation', label: 'Evaluation' },
  { id: 'settings', label: 'Settings' },
  { id: 'whatsapp_settings', label: 'Settings - WhatsApp Integration' },
  { id: 'team_lead_dashboard', label: 'Team Lead Dashboard' },
  { id: 'consultancy', label: 'Consultancy' },
];

export default function AdmissionCrmAdminPage() {
  const [activeTab, setActiveTab] = useState<AdmissionCrmAdminTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [selectedAyIds, setSelectedAyIds] = useState<string[]>([]);
  const [roleView, setRoleView] = useState<string>('admin');
  const [drillStage, setDrillStage] = useState<string>('all');
  const [leadFilters, setLeadFilters] = useState<Record<string, string>>({});

  const [dashboard, setDashboard] = useState<any>(null);
  const [options, setOptions] = useState<any>(null);
  const [leadsData, setLeadsData] = useState<{ data: any[]; total: number }>({ data: [], total: 0 });
  const [rawLeadsData, setRawLeadsData] = useState<{ data: any[]; importJobs: any[]; total: number }>({
    data: [],
    importJobs: [],
    total: 0,
  });
  const [sequencesData, setSequencesData] = useState<{ data: any[]; enrollments: any[] }>({
    data: [],
    enrollments: [],
  });
  const [publishersData, setPublishersData] = useState<{ overview: any; data: any[] }>({
    overview: {},
    data: [],
  });
  const [consultanciesData, setConsultanciesData] = useState<{ overview: any; data: any[] }>({
    overview: {},
    data: [],
  });
  const [applicationsData, setApplicationsData] = useState<{ data: any[]; total: number }>({
    data: [],
    total: 0,
  });
  const [commHubData, setCommHubData] = useState<any>(null);
  const [campaignsData, setCampaignsData] = useState<{ data: any[] }>({ data: [] });
  const [ivrData, setIvrData] = useState<any>({ kpis: {}, counsellorMetrics: [], data: [] });
  const [workflowsData, setWorkflowsData] = useState<{ data: any[] }>({ data: [] });
  const [queriesData, setQueriesData] = useState<{ data: any[] }>({ data: [] });
  const [studentCrmData, setStudentCrmData] = useState<{ data: any[] }>({ data: [] });
  const [feesData, setFeesData] = useState<any>(null);
  const [reportsData, setReportsData] = useState<{ definitions: any[]; runs: any[] }>({
    definitions: [],
    runs: [],
  });
  const [offersData, setOffersData] = useState<{ data: any[] }>({ data: [] });
  const [evaluationsData, setEvaluationsData] = useState<{ rounds: any[]; scores: any[] }>({
    rounds: [],
    scores: [],
  });
  const [settingsData, setSettingsData] = useState<any>(null);
  const [whatsAppData, setWhatsAppData] = useState<any>(null);
  const [teamLeadData, setTeamLeadData] = useState<any>({
    roleTier: 'admin',
    teams: [],
    counsellorMonitoring: [],
  });
  const [printTemplates, setPrintTemplates] = useState<any[]>([]);

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
  };

  const reportError = (msg: string) => {
    setError(msg);
    setSuccessMsg(null);
  };

  const handleToggleAyId = (id: string) => {
    if (id === 'CLEAR_ALL') {
      setSelectedAyIds([]);
      return;
    }
    setSelectedAyIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const dashQs = new URLSearchParams();
      if (selectedAyIds.length > 0) dashQs.set('academic_year_ids', selectedAyIds.join(','));
      if (roleView) dashQs.set('role_view', roleView);
      if (drillStage !== 'all') dashQs.set('drill_stage', drillStage);

      const leadsQs = new URLSearchParams();
      for (const [k, v] of Object.entries(leadFilters)) {
        if (v && v !== 'all') leadsQs.set(k, v);
      }
      if (selectedAyIds.length > 0) leadsQs.set('academic_year_ids', selectedAyIds.join(','));

      const [
        dashRes,
        optRes,
        leadsRes,
        rawRes,
        seqRes,
        pubRes,
        consRes,
        appRes,
        commRes,
        campRes,
        ivrRes,
        wfRes,
        qryRes,
        scrmRes,
        feesRes,
        repRes,
        offRes,
        evalRes,
        setRes,
        waRes,
        teamRes,
        tmplRes,
      ] = await Promise.all([
        fetch(`/api/v1/admission-crm/dashboard?${dashQs.toString()}`),
        fetch('/api/v1/admission-crm/filter-options'),
        fetch(`/api/v1/admission-crm/leads?${leadsQs.toString()}`),
        fetch('/api/v1/admission-crm/raw-leads'),
        fetch('/api/v1/admission-crm/sequences'),
        fetch('/api/v1/admission-crm/publishers'),
        fetch('/api/v1/admission-crm/consultancies'),
        fetch('/api/v1/admission-crm/applications'),
        fetch('/api/v1/admission-crm/communication-hub'),
        fetch('/api/v1/admission-crm/campaigns'),
        fetch('/api/v1/admission-crm/calls'),
        fetch('/api/v1/admission-crm/workflows'),
        fetch('/api/v1/admission-crm/queries'),
        fetch('/api/v1/admission-crm/student-crm'),
        fetch('/api/v1/admission-crm/fees-manager'),
        fetch('/api/v1/admission-crm/reports'),
        fetch('/api/v1/admission-crm/offers'),
        fetch('/api/v1/admission-crm/evaluations'),
        fetch('/api/v1/admission-crm/settings'),
        fetch('/api/v1/admission-crm/settings/whatsapp'),
        fetch('/api/v1/admission-crm/team-lead-dashboard'),
        fetch('/api/v1/admission-crm/print-templates'),
      ]);

      if (dashRes.status === 403) {
        const errBody = await dashRes.json().catch(() => ({}));
        throw new Error(
          errBody.message || 'Admission CRM module is disabled or access is denied for this institution.'
        );
      }

      if (dashRes.ok) setDashboard(await dashRes.json());
      if (optRes.ok) setOptions(await optRes.json());
      if (leadsRes.ok) setLeadsData(await leadsRes.json());
      if (rawRes.ok) setRawLeadsData(await rawRes.json());
      if (seqRes.ok) setSequencesData(await seqRes.json());
      if (pubRes.ok) setPublishersData(await pubRes.json());
      if (consRes.ok) setConsultanciesData(await consRes.json());
      if (appRes.ok) setApplicationsData(await appRes.json());
      if (commRes.ok) setCommHubData(await commRes.json());
      if (campRes.ok) setCampaignsData(await campRes.json());
      if (ivrRes.ok) setIvrData(await ivrRes.json());
      if (wfRes.ok) setWorkflowsData(await wfRes.json());
      if (qryRes.ok) setQueriesData(await qryRes.json());
      if (scrmRes.ok) setStudentCrmData(await scrmRes.json());
      if (feesRes.ok) setFeesData(await feesRes.json());
      if (repRes.ok) setReportsData(await repRes.json());
      if (offRes.ok) setOffersData(await offRes.json());
      if (evalRes.ok) setEvaluationsData(await evalRes.json());
      if (setRes.ok) setSettingsData(await setRes.json());
      if (waRes.ok) setWhatsAppData(await waRes.json());
      if (teamRes.ok) setTeamLeadData(await teamRes.json());
      if (tmplRes.ok) {
        const td = await tmplRes.json();
        setPrintTemplates(td.data || []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load Admission CRM workspace');
    } finally {
      setLoading(false);
    }
  }, [selectedAyIds, roleView, drillStage, leadFilters]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePrintPdf = async (payload: Record<string, any>) => {
    try {
      const res = await fetch('/api/v1/admission-crm/print', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const b = await res.json();
      if (!res.ok) throw new Error(b.message || 'PDF print generation failed');
      notify(`Rendered '${b.templateName}' to PDF (${b.byteLength} bytes).`);
    } catch (err: any) {
      reportError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admission CRM"
        purpose="Lead capture, de-duplication, publisher & consultancy analytics, priority assignment rules, drip marketing, IVR calling, multi-round applicant evaluation, and fee analytics."
        action={
          <div className="flex items-center gap-2">
            {dashboard?.roleTier && (
              <Badge variant="info">Scope: {dashboard.roleTier.replace('_', ' ')}</Badge>
            )}
            <Button variant="secondary" size="sm" onClick={loadData}>
              Refresh workspace
            </Button>
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="bg-[#FCE9E7] border border-[#F7BCB6] text-[#B42318] px-4 py-3 rounded-lg text-sm flex items-center justify-between"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs underline font-semibold ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="bg-[#E5F3EB] border border-[#B7DFC9] text-[#1F7A4D] px-4 py-3 rounded-lg text-sm flex items-center justify-between"
        >
          <span>{successMsg}</span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-xs underline font-semibold ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 20 Sub-Module Tab Bar */}
      <nav
        aria-label="Admission CRM sections"
        className="bg-white border border-[#D5DBD7] rounded-lg p-1.5 flex flex-wrap gap-1"
      >
        {CRM_TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
                active
                  ? 'bg-[#23362F] text-[#E9EFEA] border-b-2 border-[#E3A21A]'
                  : 'text-[#5D676E] hover:text-[#22272B] hover:bg-[#F4F6F3]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </nav>

      {loading && !dashboard ? (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-12 text-center text-sm text-[#5D676E]">
          Loading Admission CRM workspace...
        </div>
      ) : (
        <>
          <PipelineAndOutreachTabs
            activeTab={activeTab}
            dashboard={dashboard}
            options={options}
            selectedAyIds={selectedAyIds}
            onToggleAyId={handleToggleAyId}
            roleView={roleView}
            onChangeRoleView={setRoleView}
            drillStage={drillStage}
            onChangeDrillStage={setDrillStage}
            leadsData={leadsData}
            leadFilters={leadFilters}
            setLeadFilters={setLeadFilters}
            rawLeadsData={rawLeadsData}
            sequencesData={sequencesData}
            publishersData={publishersData}
            applicationsData={applicationsData}
            commHubData={commHubData}
            onJumpToTab={setActiveTab}
            onRefresh={loadData}
            notify={notify}
            reportError={reportError}
          />

          <EngagementAndOperationsTabs
            activeTab={activeTab}
            options={options}
            leadsList={leadsData.data || []}
            applicationsList={applicationsData.data || []}
            campaignsData={campaignsData}
            ivrData={ivrData}
            workflowsData={workflowsData}
            queriesData={queriesData}
            studentCrmData={studentCrmData}
            feesData={feesData}
            reportsData={reportsData}
            offersData={offersData}
            evaluationsData={evaluationsData}
            onPrintPdf={handlePrintPdf}
            onRefresh={loadData}
            notify={notify}
            reportError={reportError}
          />

          <SettingsTeamsAndConsultancyTabs
            activeTab={activeTab}
            options={options}
            settingsData={settingsData}
            whatsAppData={whatsAppData}
            teamLeadData={teamLeadData}
            consultanciesData={consultanciesData}
            printTemplates={printTemplates}
            onPrintPdf={handlePrintPdf}
            onRefresh={loadData}
            notify={notify}
            reportError={reportError}
          />
        </>
      )}
    </div>
  );
}
