'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, Dialog, EmptyState } from '@campus-erp/ui';
import { RubricBuilderPanel } from './components/RubricBuilderPanel';
import { ProjectDetailsDashboard } from './components/ProjectDetailsDashboard';
import {
  ProjectListReportTab,
  RubricsSettingsTab,
} from './components/ProjectListReportAndSettings';

type MainTab = 'overview' | 'rubrics' | 'projects' | 'reports' | 'settings';

export default function RubricsAdminPage() {
  const [activeTab, setActiveTab] = useState<MainTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Core loaded state
  const [overview, setOverview] = useState<any>(null);
  const [rubricsList, setRubricsList] = useState<any[]>([]);
  const [rubricsTotal, setRubricsTotal] = useState(0);
  const [projectsList, setProjectsList] = useState<any[]>([]);
  const [projectsTotal, setProjectsTotal] = useState(0);
  const [reportData, setReportData] = useState<any>(null);
  const [settingsBundle, setSettingsBundle] = useState<any>(null);

  // Selected interactive workspaces
  const [activeRubricDetail, setActiveRubricDetail] = useState<any>(null);
  const [activeProjectDetail, setActiveProjectDetail] = useState<any>(null);

  // Rubrics list filters, pagination & column chooser
  const [rubSearch, setRubSearch] = useState('');
  const [rubAppliesFilter, setRubAppliesFilter] = useState('all');
  const [rubHasPiFilter, setRubHasPiFilter] = useState('all');
  const [rubPage, setRubPage] = useState(1);
  const [showRubCols, setShowRubCols] = useState(false);
  const [rubCols, setRubCols] = useState<Record<string, boolean>>({
    code: true,
    title: true,
    applies_to: true,
    levels_criteria: true,
    max_score: true,
    usage: true,
  });

  // Projects list filters, pagination & column chooser
  const [projSearch, setProjSearch] = useState('');
  const [projKindFilter, setProjKindFilter] = useState('all');
  const [projTypeFilter, setProjTypeFilter] = useState('all');
  const [projOfferingFilter, setProjOfferingFilter] = useState('all');
  const [projGuideFilter, setProjGuideFilter] = useState('all');
  const [projPage, setProjPage] = useState(1);
  const [showProjCols, setShowProjCols] = useState(false);
  const [projCols, setProjCols] = useState<Record<string, boolean>>({
    title: true,
    kind_type: true,
    course_guide: true,
    duration: true,
    rubrics: true,
    evaluation: true,
  });

  // Project List Report filters
  const [reportFilters, setReportFilters] = useState({
    department_id: 'all',
    offering_id: 'all',
    kind: 'all',
    project_type_id: 'all',
    guide_id: 'all',
    rubric_id: 'all',
    evaluation_status: 'all',
    search: '',
  });

  // SideSheet: Add / Edit Rubric (with 500-char limit counter)
  const [rubricSheetOpen, setRubricSheetOpen] = useState(false);
  const [editingRubricId, setEditingRubricId] = useState<string | null>(null);
  const [rubFormCode, setRubFormCode] = useState('');
  const [rubFormTitle, setRubFormTitle] = useState('');
  const [rubFormAppliesTo, setRubFormAppliesTo] = useState<'project' | 'seminar' | 'internship' | 'assignment'>('project');

  // SideSheet: Add / Edit Project
  const [projectSheetOpen, setProjectSheetOpen] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [projFormKind, setProjFormKind] = useState<'project' | 'seminar' | 'internship'>('project');
  const [projFormTitle, setProjFormTitle] = useState('');
  const [projFormTypeId, setProjFormTypeId] = useState('');
  const [projFormOfferingId, setProjFormOfferingId] = useState('');
  const [projFormGuideId, setProjFormGuideId] = useState('');
  const [projFormOrg, setProjFormOrg] = useState('');
  const [projFormFromDate, setProjFormFromDate] = useState('2026-07-15');
  const [projFormToDate, setProjFormToDate] = useState('2026-11-30');
  const [projFormRubricId, setProjFormRubricId] = useState('');

  // SideSheet: CSV Import (Rubrics, Projects, or Student Performance)
  const [importEntity, setImportEntity] = useState<'rubrics' | 'projects' | 'scores' | null>(null);
  const [importCsvText, setImportCsvText] = useState('');
  const [importResult, setImportResult] = useState<any>(null);

  // Destructive Confirmation Dialogs (ONLY for destructive actions)
  const [rubricToDelete, setRubricToDelete] = useState<any>(null);
  const [projectToDelete, setProjectToDelete] = useState<any>(null);

  // Print PDF output modal preview
  const [printedDoc, setPrintedDoc] = useState<any>(null);

  const fetchJson = async (url: string) => {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || body.message || `Request failed (${res.status})`);
    }
    return res.json();
  };

  const apiAction = async (url: string, method: string, body?: any, okMsg?: string) => {
    try {
      setError(null);
      setSuccessMsg(null);
      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.detail || json.message || `Operation failed (${res.status})`);
      }
      if (okMsg) setSuccessMsg(okMsg);
      return json;
    } catch (err: any) {
      setError(err.message || 'Operation failed');
      throw err;
    }
  };

  const triggerCsvDownload = (csvContent: string, filename: string) => {
    if (typeof window === 'undefined') return;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const loadWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const rubParams = new URLSearchParams({ page: String(rubPage), limit: '25' });
      if (rubAppliesFilter !== 'all') rubParams.set('applies_to', rubAppliesFilter);
      if (rubHasPiFilter !== 'all') rubParams.set('has_pi', rubHasPiFilter);
      if (rubSearch.trim()) rubParams.set('search', rubSearch.trim());

      const projParams = new URLSearchParams({ page: String(projPage), limit: '25' });
      if (projKindFilter !== 'all') projParams.set('kind', projKindFilter);
      if (projTypeFilter !== 'all') projParams.set('project_type_id', projTypeFilter);
      if (projOfferingFilter !== 'all') projParams.set('offering_id', projOfferingFilter);
      if (projGuideFilter !== 'all') projParams.set('guide_id', projGuideFilter);
      if (projSearch.trim()) projParams.set('search', projSearch.trim());

      const repParams = new URLSearchParams();
      Object.entries(reportFilters).forEach(([k, v]) => {
        if (v && v !== 'all') repParams.set(k, v);
      });

      const [ov, rubs, projs, rep, sets] = await Promise.all([
        fetchJson('/api/v1/rubrics/overview'),
        fetchJson(`/api/v1/rubrics/rubrics?${rubParams.toString()}`),
        fetchJson(`/api/v1/rubrics/projects?${projParams.toString()}`),
        fetchJson(`/api/v1/rubrics/reports/project-list?${repParams.toString()}`),
        fetchJson('/api/v1/rubrics/settings'),
      ]);

      setOverview(ov);
      setRubricsList(rubs?.data || []);
      setRubricsTotal(rubs?.total || 0);
      setProjectsList(projs?.data || []);
      setProjectsTotal(projs?.total || 0);
      setReportData(rep);
      setSettingsBundle(sets);
    } catch (err: any) {
      setError(err.message || 'Failed to load Rubrics and projects workspace');
    } finally {
      setLoading(false);
    }
  }, [
    rubPage,
    rubAppliesFilter,
    rubHasPiFilter,
    rubSearch,
    projPage,
    projKindFilter,
    projTypeFilter,
    projOfferingFilter,
    projGuideFilter,
    projSearch,
    reportFilters,
  ]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const openRubricBuilder = async (rubricId: string) => {
    const detail = await fetchJson(`/api/v1/rubrics/rubrics/${rubricId}`);
    setActiveRubricDetail(detail);
    setActiveTab('rubrics');
  };

  const openProjectDashboard = async (projectId: string) => {
    const detail = await fetchJson(`/api/v1/rubrics/projects/${projectId}`);
    setActiveProjectDetail(detail);
    setActiveTab('projects');
  };

  const openCreateRubricSheet = () => {
    setEditingRubricId(null);
    setRubFormCode('');
    setRubFormTitle('');
    setRubFormAppliesTo('project');
    setRubricSheetOpen(true);
  };

  const openEditRubricSheet = (rub: any) => {
    setEditingRubricId(String(rub.id));
    setRubFormCode(rub.code || '');
    setRubFormTitle(rub.title || '');
    setRubFormAppliesTo(rub.applies_to || 'project');
    setRubricSheetOpen(true);
  };

  const handleSaveRubricSheet = async () => {
    const url = editingRubricId
      ? `/api/v1/rubrics/rubrics/${editingRubricId}`
      : '/api/v1/rubrics/rubrics';
    const method = editingRubricId ? 'PUT' : 'POST';
    const saved = await apiAction(
      url,
      method,
      {
        code: rubFormCode,
        title: rubFormTitle,
        applies_to: rubFormAppliesTo,
      },
      editingRubricId ? 'Rubric updated.' : 'Rubric created.'
    );
    setRubricSheetOpen(false);
    setActiveRubricDetail(saved);
    await loadWorkspace();
  };

  const openCreateProjectSheet = () => {
    setEditingProjectId(null);
    setProjFormKind('project');
    setProjFormTitle('');
    setProjFormTypeId(overview?.lookups?.project_types?.[0]?.id || '');
    setProjFormOfferingId(overview?.lookups?.offerings?.[0]?.id || '');
    setProjFormGuideId(overview?.lookups?.faculty_guides?.[0]?.id || '');
    setProjFormOrg('');
    setProjFormFromDate('2026-07-15');
    setProjFormToDate('2026-11-30');
    setProjFormRubricId(overview?.lookups?.rubrics?.[0]?.id || '');
    setProjectSheetOpen(true);
  };

  const openEditProjectSheet = (proj: any) => {
    setEditingProjectId(String(proj.id));
    setProjFormKind(proj.kind || 'project');
    setProjFormTitle(proj.title || '');
    setProjFormTypeId(proj.project_type_id || '');
    setProjFormOfferingId(proj.offering_id || '');
    setProjFormGuideId(proj.guide_id || '');
    setProjFormOrg(proj.organisation || '');
    setProjFormFromDate(proj.from_date || '');
    setProjFormToDate(proj.to_date || '');
    const firstRub = proj.rubric_weightage?.rubrics?.[0]?.rubric_id || '';
    setProjFormRubricId(String(firstRub));
    setProjectSheetOpen(true);
  };

  const handleSaveProjectSheet = async () => {
    const url = editingProjectId
      ? `/api/v1/rubrics/projects/${editingProjectId}`
      : '/api/v1/rubrics/projects';
    const method = editingProjectId ? 'PUT' : 'POST';
    const payload: Record<string, any> = {
      kind: projFormKind,
      title: projFormTitle,
      project_type_id: projFormTypeId || null,
      offering_id: projFormOfferingId || null,
      guide_id: projFormGuideId || null,
      organisation: projFormOrg || null,
      from_date: projFormFromDate || null,
      to_date: projFormToDate || null,
    };
    if (!editingProjectId && projFormRubricId) {
      payload.rubric_weightage = {
        rubrics: [{ rubric_id: projFormRubricId, weight_pct: 100 }],
      };
    }
    const saved = await apiAction(
      url,
      method,
      payload,
      editingProjectId ? 'Project updated.' : 'Project added.'
    );
    setProjectSheetOpen(false);
    setActiveProjectDetail(saved);
    await loadWorkspace();
  };

  const handlePrint = async (payload: Record<string, any>) => {
    const doc = await apiAction('/api/v1/rubrics/print', 'POST', payload, 'Generated printable PDF document.');
    setPrintedDoc(doc);
  };

  const kpis = overview?.kpis || {};
  const lookups = overview?.lookups || {};

  return (
    <div className="max-w-7xl mx-auto">
      <PageHeader
        title="Rubrics and projects"
        purpose="Design OBE rubrics with levels, performance indicators and custom categories, and evaluate student projects, seminars and internships."
        breadcrumbs={[
          { label: 'Academics & Learning', href: '/dashboard' },
          { label: 'Rubrics and projects' },
        ]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setActiveTab('rubrics');
                openCreateRubricSheet();
              }}
            >
              Add rubric
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setActiveTab('projects');
                openCreateProjectSheet();
              }}
            >
              Add project
            </Button>
          </div>
        }
      />

      {/* Feedback banners */}
      {error && (
        <div
          role="alert"
          className="mb-4 p-3.5 rounded-lg border border-[#F7BCB6] bg-[#FCE9E7] text-[#B42318] text-sm flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          className="mb-4 p-3.5 rounded-lg border border-[#B7DFC9] bg-[#E5F3EB] text-[#1F7A4D] text-sm flex items-center justify-between gap-3"
        >
          <span>{successMsg}</span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Module Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Rubrics and projects sections"
        className="flex flex-wrap gap-1.5 border-b border-[#D5DBD7] mb-6 pb-2"
      >
        {[
          { key: 'overview', label: 'Rubrics overview' },
          { key: 'rubrics', label: `Rubrics (${rubricsTotal})` },
          { key: 'projects', label: `Projects (${projectsTotal})` },
          { key: 'reports', label: 'Project list report' },
          { key: 'settings', label: 'Settings & project types' },
        ].map((tab) => (
          <button
            key={tab.key}
            role="tab"
            aria-selected={activeTab === tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key as MainTab)}
            className={`px-3.5 py-2 rounded-md text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
              activeTab === tab.key
                ? 'bg-[#23362F] text-[#E9EFEA]'
                : 'bg-white text-[#22272B] border border-[#D5DBD7] hover:bg-[#E6ECF3]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading && !overview ? (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-8 text-center text-sm text-[#5D676E]">
          Loading rubrics, performance indicators, and evaluated student projects...
        </div>
      ) : (
        <>
          {/* ================================================================= */}
          {/* TAB 1: RUBRICS OVERVIEW DASHBOARD                                 */}
          {/* ================================================================= */}
          {activeTab === 'overview' && (
            <div data-testid="rubrics-overview-tab" className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
                  <p className="text-xs font-medium text-[#5D676E]">Total rubrics</p>
                  <p className="text-2xl font-bold text-[#22272B] mt-1">{kpis.total_rubrics ?? 0}</p>
                  <p className="text-xs text-[#5D676E] mt-1">
                    {kpis.total_levels ?? 0} levels · {kpis.total_criteria ?? 0} criteria
                  </p>
                </div>

                <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
                  <p className="text-xs font-medium text-[#5D676E]">PI-linked vs custom criteria</p>
                  <p className="text-2xl font-bold text-[#1E3A5F] mt-1">
                    {kpis.pi_linked_criteria_count ?? 0} PI / {kpis.custom_criteria_count ?? 0} custom
                  </p>
                  <p className="text-xs text-[#5D676E] mt-1">
                    Mapped to OBE performance indicators
                  </p>
                </div>

                <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
                  <p className="text-xs font-medium text-[#5D676E]">Active projects &amp; works</p>
                  <p className="text-2xl font-bold text-[#22272B] mt-1">{kpis.total_projects ?? 0}</p>
                  <p className="text-xs text-[#5D676E] mt-1">
                    {kpis.projects_kind_count ?? 0} projects · {kpis.seminars_kind_count ?? 0} seminars ·{' '}
                    {kpis.internships_kind_count ?? 0} internships
                  </p>
                </div>

                <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
                  <p className="text-xs font-medium text-[#5D676E]">Student evaluation progress</p>
                  <p className="text-2xl font-bold text-[#1F7A4D] mt-1">
                    {kpis.evaluated_attendees ?? 0} / {kpis.total_attendees ?? 0}
                  </p>
                  <p className="text-xs text-[#5D676E] mt-1">
                    Average score: <strong>{kpis.average_score_pct ?? '0.00'}%</strong>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Project Types Distribution */}
                <div className="bg-white border border-[#D5DBD7] rounded-lg p-5">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h2 className="text-base font-bold text-[#22272B]">
                        Projects by project type options
                      </h2>
                      <p className="text-xs text-[#5D676E]">
                        {kpis.total_project_types ?? 0} active project type options configured
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setActiveTab('settings')}
                    >
                      Manage project types
                    </Button>
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {(overview?.projects_by_type || []).map((pt: any) => (
                      <div
                        key={pt.project_type_id}
                        className="flex items-center justify-between p-2.5 rounded bg-[#F4F6F3] text-xs"
                      >
                        <span className="font-medium text-[#22272B]">{pt.label}</span>
                        <Badge variant={pt.projects_count > 0 ? 'info' : 'neutral'}>
                          {pt.projects_count} projects
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recent Student Rubric Evaluations */}
                <div className="bg-white border border-[#D5DBD7] rounded-lg p-5">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h2 className="text-base font-bold text-[#22272B]">
                        Recent student rubric evaluations
                      </h2>
                      <p className="text-xs text-[#5D676E]">
                        Latest criterion-wise evaluations across student works
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setActiveTab('reports')}
                    >
                      Open project list report
                    </Button>
                  </div>

                  {(overview?.recent_evaluations || []).length === 0 ? (
                    <p className="text-xs text-[#5D676E] py-6 text-center">
                      No evaluations recorded yet. Open a project to evaluate student performance.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#D5DBD7]">
                      {(overview?.recent_evaluations || []).map((ev: any, idx: number) => (
                        <div
                          key={`${ev.work_id}-${ev.student_id}-${idx}`}
                          className="py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-[#22272B] truncate">
                              {ev.student_name} ({ev.admission_no})
                            </div>
                            <div className="text-[#5D676E] truncate">
                              {ev.project_title} · {ev.criteria_evaluated} criteria scored
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <Badge variant="success">{ev.score_pct}%</Badge>
                            {ev.assessor_name && (
                              <div className="text-[11px] text-[#5D676E] mt-0.5">
                                {ev.assessor_name}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: RUBRICS MANAGEMENT OVERVIEW & RUBRIC BUILDER               */}
          {/* ================================================================= */}
          {activeTab === 'rubrics' && (
            <div data-testid="rubrics-management-tab" className="space-y-5">
              {activeRubricDetail && (
                <RubricBuilderPanel
                  rubric={activeRubricDetail}
                  performanceIndicators={lookups.performance_indicators || []}
                  programs={lookups.programs || []}
                  onSaveFull={async (rubricId, payload) => {
                    const updated = await apiAction(
                      `/api/v1/rubrics/rubrics/${rubricId}/full`,
                      'PUT',
                      payload,
                      'Updated rubric levels, categories, and scale descriptors.'
                    );
                    setActiveRubricDetail(updated);
                    await loadWorkspace();
                  }}
                  onSelectFromPi={async (rubricId, piIds) => {
                    const res = await apiAction(
                      '/api/v1/rubrics/criteria/from-pi',
                      'POST',
                      { rubric_id: rubricId, pi_ids: piIds },
                      `Added ${piIds.length} performance-indicator criteria.`
                    );
                    setActiveRubricDetail(res.rubric);
                    await loadWorkspace();
                  }}
                  onAddCustomCategory={async (rubricId, catTitle, scale) => {
                    await apiAction(
                      '/api/v1/rubrics/criteria/custom',
                      'POST',
                      { rubric_id: rubricId, title: catTitle, scale },
                      'Added custom category to rubric.'
                    );
                    const refreshed = await fetchJson(`/api/v1/rubrics/rubrics/${rubricId}`);
                    setActiveRubricDetail(refreshed);
                    await loadWorkspace();
                  }}
                  onAddLevelAndCategory={async (rubricId, payload) => {
                    const updated = await apiAction(
                      `/api/v1/rubrics/rubrics/${rubricId}/levels-and-categories`,
                      'POST',
                      payload,
                      'Added rubric level.'
                    );
                    setActiveRubricDetail(updated);
                    await loadWorkspace();
                  }}
                  onPrintFullRubric={async (rubricId) => {
                    await handlePrint({ print_type: 'rubric_full', rubric_id: rubricId });
                  }}
                  onClose={() => setActiveRubricDetail(null)}
                />
              )}

              {/* Filter & Action Toolbar */}
              <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 flex-1">
                    <input
                      type="text"
                      aria-label="Search rubrics"
                      placeholder="Search rubric code, title, criterion, or PI..."
                      value={rubSearch}
                      onChange={(e) => {
                        setRubSearch(e.target.value);
                        setRubPage(1);
                      }}
                      className="w-full sm:w-72 px-3 py-1.5 text-xs border border-[#D5DBD7] rounded"
                    />
                    <select
                      aria-label="Filter rubrics by applies to"
                      value={rubAppliesFilter}
                      onChange={(e) => {
                        setRubAppliesFilter(e.target.value);
                        setRubPage(1);
                      }}
                      className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
                    >
                      <option value="all">All target types</option>
                      <option value="project">Project</option>
                      <option value="seminar">Seminar</option>
                      <option value="internship">Internship</option>
                      <option value="assignment">Assignment</option>
                    </select>
                    <select
                      aria-label="Filter rubrics by PI mapping"
                      value={rubHasPiFilter}
                      onChange={(e) => {
                        setRubHasPiFilter(e.target.value);
                        setRubPage(1);
                      }}
                      className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
                    >
                      <option value="all">All criteria kinds</option>
                      <option value="true">Has PI-linked criteria</option>
                      <option value="false">Custom categories only</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="quiet"
                      size="sm"
                      onClick={() => setShowRubCols((v) => !v)}
                    >
                      Columns
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setImportEntity('rubrics');
                        setImportCsvText('');
                        setImportResult(null);
                      }}
                    >
                      Import CSV
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        const p = new URLSearchParams();
                        if (rubAppliesFilter !== 'all') p.set('applies_to', rubAppliesFilter);
                        if (rubHasPiFilter !== 'all') p.set('has_pi', rubHasPiFilter);
                        if (rubSearch.trim()) p.set('search', rubSearch.trim());
                        const exp = await fetchJson(`/api/v1/rubrics/rubrics/export?${p.toString()}`);
                        triggerCsvDownload(exp.csv || '', 'rubrics_export.csv');
                        setSuccessMsg(`Exported ${exp.total} rubrics to CSV.`);
                      }}
                    >
                      Export CSV
                    </Button>
                    <Button variant="primary" size="sm" onClick={openCreateRubricSheet}>
                      Add rubric
                    </Button>
                  </div>
                </div>

                {showRubCols && (
                  <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#D5DBD7] text-xs">
                    {Object.keys(rubCols).map((colKey) => (
                      <label key={colKey} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rubCols[colKey]}
                          onChange={(e) =>
                            setRubCols((prev) => ({ ...prev, [colKey]: e.target.checked }))
                          }
                        />
                        <span>{colKey.replace('_', ' ')}</span>
                      </label>
                    ))}
                    <Button
                      variant="quiet"
                      size="sm"
                      onClick={() =>
                        apiAction(
                          '/api/v1/rubrics/screen-preferences',
                          'PUT',
                          {
                            screen: 'rubrics.management',
                            columns: Object.keys(rubCols).filter((k) => rubCols[k]),
                            filters: { applies_to: rubAppliesFilter, has_pi: rubHasPiFilter },
                          },
                          'Saved column & filter preferences.'
                        )
                      }
                    >
                      Save view preference
                    </Button>
                  </div>
                )}
              </div>

              {/* Rubrics Data Table */}
              {rubricsList.length === 0 ? (
                <EmptyState
                  title="No rubrics found"
                  description="Create your first rubric with levels, performance indicators, or custom categories."
                  actionLabel="Add rubric"
                  onAction={openCreateRubricSheet}
                />
              ) : (
                <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-x-auto">
                  <table className="w-full text-[13px] border-collapse">
                    <thead>
                      <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left">
                        {rubCols.code && <th className="p-3 font-semibold text-[#22272B]">Code</th>}
                        {rubCols.title && (
                          <th className="p-3 font-semibold text-[#22272B]">Rubric title</th>
                        )}
                        {rubCols.applies_to && (
                          <th className="p-3 font-semibold text-[#22272B]">Applies to</th>
                        )}
                        {rubCols.levels_criteria && (
                          <th className="p-3 font-semibold text-[#22272B]">Levels &amp; categories</th>
                        )}
                        {rubCols.max_score && (
                          <th className="p-3 font-semibold text-[#22272B]">Max score</th>
                        )}
                        {rubCols.usage && (
                          <th className="p-3 font-semibold text-[#22272B]">Projects &amp; evals</th>
                        )}
                        <th className="p-3 font-semibold text-[#22272B]">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D5DBD7]">
                      {rubricsList.map((r) => (
                        <tr key={r.id} className="hover:bg-[#F4F6F3]/60">
                          {rubCols.code && (
                            <td className="p-3 align-top font-bold text-[#1E3A5F] whitespace-nowrap">
                              {r.code}
                            </td>
                          )}
                          {rubCols.title && (
                            <td className="p-3 align-top max-w-md">
                              <div className="font-semibold text-[#22272B] whitespace-pre-wrap break-words">
                                {r.title}
                              </div>
                              <div className="text-[11px] text-[#5D676E] mt-0.5">
                                {r.title_length || String(r.title || '').length} / 500 chars
                              </div>
                            </td>
                          )}
                          {rubCols.applies_to && (
                            <td className="p-3 align-top">
                              <Badge variant="info">{r.applies_to}</Badge>
                            </td>
                          )}
                          {rubCols.levels_criteria && (
                            <td className="p-3 align-top text-xs">
                              <div className="font-medium text-[#22272B]">
                                {r.levels_count} levels · {r.criteria_count} criteria
                              </div>
                              <div className="text-[#5D676E]">
                                {r.pi_criteria_count} PI-linked · {r.custom_criteria_count} custom
                              </div>
                            </td>
                          )}
                          {rubCols.max_score && (
                            <td className="p-3 align-top font-semibold text-[#22272B]">
                              {r.max_total_score} pts
                            </td>
                          )}
                          {rubCols.usage && (
                            <td className="p-3 align-top text-xs text-[#5D676E]">
                              {r.linked_projects_count} projects · {r.evaluations_count} scores
                            </td>
                          )}
                          <td className="p-3 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => openRubricBuilder(String(r.id))}
                              >
                                Manage levels &amp; criteria
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => openEditRubricSheet(r)}
                              >
                                Edit
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  handlePrint({ print_type: 'rubric_full', rubric_id: r.id })
                                }
                              >
                                Print PDF
                              </Button>
                              <Button
                                variant="quiet"
                                size="sm"
                                onClick={() => setRubricToDelete(r)}
                              >
                                Delete
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 3: PROJECTS OVERVIEW & PROJECT DETAILS DASHBOARD              */}
          {/* ================================================================= */}
          {activeTab === 'projects' && (
            <div data-testid="projects-overview-tab" className="space-y-5">
              {activeProjectDetail && (
                <ProjectDetailsDashboard
                  project={activeProjectDetail}
                  lookups={lookups}
                  onSaveBasicDetails={async (projectId, payload) => {
                    const updated = await apiAction(
                      `/api/v1/rubrics/projects/${projectId}/basic-details`,
                      'PUT',
                      payload,
                      'Saved project basic details.'
                    );
                    setActiveProjectDetail(updated);
                    await loadWorkspace();
                  }}
                  onAddMembers={async (projectId, studentIds) => {
                    const updated = await apiAction(
                      `/api/v1/rubrics/projects/${projectId}/members`,
                      'POST',
                      { student_ids: studentIds },
                      `Enrolled ${studentIds.length} attendee(s) to project.`
                    );
                    setActiveProjectDetail(updated);
                    await loadWorkspace();
                  }}
                  onRemoveMember={async (projectId, studentId) => {
                    const updated = await apiAction(
                      `/api/v1/rubrics/projects/${projectId}/members/${studentId}`,
                      'DELETE',
                      undefined,
                      'Removed attendee from project.'
                    );
                    setActiveProjectDetail(updated);
                    await loadWorkspace();
                  }}
                  onManageRubrics={async (projectId, rubrics, notes) => {
                    const updated = await apiAction(
                      `/api/v1/rubrics/projects/${projectId}/rubrics`,
                      'PUT',
                      { rubrics, notes },
                      'Updated attached evaluation rubrics.'
                    );
                    setActiveProjectDetail(updated);
                    await loadWorkspace();
                  }}
                  onSaveTypeAndWeightage={async (projectId, payload) => {
                    const updated = await apiAction(
                      `/api/v1/rubrics/projects/${projectId}/type-weightage`,
                      'PUT',
                      payload,
                      'Saved project type and rubric weightage.'
                    );
                    setActiveProjectDetail(updated);
                    await loadWorkspace();
                  }}
                  onCreateProjectTypeOption={async (label, defaultKind) => {
                    await apiAction(
                      '/api/v1/rubrics/project-types',
                      'POST',
                      { label, default_kind: defaultKind, is_active: true },
                      `Added new project type option '${label}'.`
                    );
                    await loadWorkspace();
                  }}
                  onEvaluateStudent={async (projectId, payload) => {
                    const res = await apiAction(
                      `/api/v1/rubrics/projects/${projectId}/evaluate`,
                      'POST',
                      payload,
                      'Recorded student rubric performance evaluation.'
                    );
                    setActiveProjectDetail(res.project);
                    await loadWorkspace();
                    return res;
                  }}
                  onImportPerformanceCsv={async (projectId, csv) => {
                    const res = await apiAction(
                      '/api/v1/rubrics/scores/import',
                      'POST',
                      { work_id: projectId, csv },
                      'Processed student performance CSV import.'
                    );
                    const refreshed = await fetchJson(`/api/v1/rubrics/projects/${projectId}`);
                    setActiveProjectDetail(refreshed);
                    await loadWorkspace();
                    return res;
                  }}
                  onExportPerformanceCsv={async (projectId) => {
                    const exp = await fetchJson(
                      `/api/v1/rubrics/scores/export?work_id=${projectId}`
                    );
                    triggerCsvDownload(
                      exp.csv || '',
                      `project_${projectId}_student_performance.csv`
                    );
                    setSuccessMsg(`Exported ${exp.total} performance score rows to CSV.`);
                  }}
                  onPrintProjectDossier={async (projectId) => {
                    await handlePrint({
                      print_type: 'project_evaluation',
                      work_id: projectId,
                    });
                  }}
                  onClose={() => setActiveProjectDetail(null)}
                />
              )}

              {/* Projects Filter & Action Bar */}
              <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 flex-1">
                    <input
                      type="text"
                      aria-label="Search projects"
                      placeholder="Search project title, guide, course, or organisation..."
                      value={projSearch}
                      onChange={(e) => {
                        setProjSearch(e.target.value);
                        setProjPage(1);
                      }}
                      className="w-full sm:w-64 px-3 py-1.5 text-xs border border-[#D5DBD7] rounded"
                    />
                    <select
                      aria-label="Filter projects by work kind"
                      value={projKindFilter}
                      onChange={(e) => {
                        setProjKindFilter(e.target.value);
                        setProjPage(1);
                      }}
                      className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
                    >
                      <option value="all">All kinds</option>
                      <option value="project">Project</option>
                      <option value="seminar">Seminar</option>
                      <option value="internship">Internship</option>
                    </select>
                    <select
                      aria-label="Filter projects by project type"
                      value={projTypeFilter}
                      onChange={(e) => {
                        setProjTypeFilter(e.target.value);
                        setProjPage(1);
                      }}
                      className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
                    >
                      <option value="all">All project types</option>
                      {(lookups.project_types || []).map((pt: any) => (
                        <option key={pt.id} value={pt.id}>
                          {pt.label}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter projects by offering"
                      value={projOfferingFilter}
                      onChange={(e) => {
                        setProjOfferingFilter(e.target.value);
                        setProjPage(1);
                      }}
                      className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
                    >
                      <option value="all">All offerings</option>
                      {(lookups.offerings || []).map((o: any) => (
                        <option key={o.id} value={o.id}>
                          {o.course_code} ({o.term_name})
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter projects by guide"
                      value={projGuideFilter}
                      onChange={(e) => {
                        setProjGuideFilter(e.target.value);
                        setProjPage(1);
                      }}
                      className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
                    >
                      <option value="all">All guides</option>
                      {(lookups.faculty_guides || []).map((g: any) => (
                        <option key={g.id} value={g.id}>
                          {g.full_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="quiet"
                      size="sm"
                      onClick={() => setShowProjCols((v) => !v)}
                    >
                      Columns
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setImportEntity('projects');
                        setImportCsvText('');
                        setImportResult(null);
                      }}
                    >
                      Import projects
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setImportEntity('scores');
                        setImportCsvText('');
                        setImportResult(null);
                      }}
                    >
                      Import scores
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        const p = new URLSearchParams();
                        if (projKindFilter !== 'all') p.set('kind', projKindFilter);
                        if (projTypeFilter !== 'all') p.set('project_type_id', projTypeFilter);
                        if (projOfferingFilter !== 'all') p.set('offering_id', projOfferingFilter);
                        if (projGuideFilter !== 'all') p.set('guide_id', projGuideFilter);
                        if (projSearch.trim()) p.set('search', projSearch.trim());
                        const exp = await fetchJson(`/api/v1/rubrics/projects/export?${p.toString()}`);
                        triggerCsvDownload(exp.csv || '', 'projects_export.csv');
                        setSuccessMsg(`Exported ${exp.total} projects to CSV.`);
                      }}
                    >
                      Export CSV
                    </Button>
                    <Button variant="primary" size="sm" onClick={openCreateProjectSheet}>
                      Add project
                    </Button>
                  </div>
                </div>

                {showProjCols && (
                  <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#D5DBD7] text-xs">
                    {Object.keys(projCols).map((colKey) => (
                      <label key={colKey} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={projCols[colKey]}
                          onChange={(e) =>
                            setProjCols((prev) => ({ ...prev, [colKey]: e.target.checked }))
                          }
                        />
                        <span>{colKey.replace('_', ' ')}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* Projects Data Table */}
              {projectsList.length === 0 ? (
                <EmptyState
                  title="No projects found"
                  description="Add a student project, seminar, or internship and attach rubrics to evaluate performance."
                  actionLabel="Add project"
                  onAction={openCreateProjectSheet}
                />
              ) : (
                <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-x-auto">
                  <table className="w-full text-[13px] border-collapse">
                    <thead>
                      <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left">
                        {projCols.title && (
                          <th className="p-3 font-semibold text-[#22272B]">Project title</th>
                        )}
                        {projCols.kind_type && (
                          <th className="p-3 font-semibold text-[#22272B]">Kind &amp; type</th>
                        )}
                        {projCols.course_guide && (
                          <th className="p-3 font-semibold text-[#22272B]">Course &amp; guide</th>
                        )}
                        {projCols.duration && (
                          <th className="p-3 font-semibold text-[#22272B]">Duration</th>
                        )}
                        {projCols.rubrics && (
                          <th className="p-3 font-semibold text-[#22272B]">Rubrics</th>
                        )}
                        {projCols.evaluation && (
                          <th className="p-3 font-semibold text-[#22272B]">Attendees &amp; score</th>
                        )}
                        <th className="p-3 font-semibold text-[#22272B]">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D5DBD7]">
                      {projectsList.map((p) => (
                        <tr key={p.id} className="hover:bg-[#F4F6F3]/60">
                          {projCols.title && (
                            <td className="p-3 align-top max-w-sm">
                              <div className="font-semibold text-[#22272B]">{p.title}</div>
                              {p.organisation && (
                                <div className="text-xs text-[#5D676E] mt-0.5">{p.organisation}</div>
                              )}
                            </td>
                          )}
                          {projCols.kind_type && (
                            <td className="p-3 align-top">
                              <div className="flex flex-col gap-1 items-start">
                                <Badge variant="info">{p.kind}</Badge>
                                <span className="text-xs text-[#5D676E]">
                                  {p.project_type_label || 'General'}
                                </span>
                              </div>
                            </td>
                          )}
                          {projCols.course_guide && (
                            <td className="p-3 align-top text-xs">
                              <div className="font-medium text-[#22272B]">
                                {p.course_code || 'Independent'}
                              </div>
                              <div className="text-[#5D676E]">
                                Guide: {p.guide_name || 'Unassigned'}
                              </div>
                            </td>
                          )}
                          {projCols.duration && (
                            <td className="p-3 align-top text-xs text-[#5D676E] whitespace-nowrap">
                              {p.from_date_display || '—'} to {p.to_date_display || '—'}
                            </td>
                          )}
                          {projCols.rubrics && (
                            <td className="p-3 align-top text-xs">
                              <Badge variant="neutral">
                                {p.attached_rubrics_count} rubric(s)
                              </Badge>
                            </td>
                          )}
                          {projCols.evaluation && (
                            <td className="p-3 align-top text-xs">
                              <div className="flex items-center gap-1.5">
                                <Badge
                                  variant={
                                    p.evaluation_status === 'evaluated'
                                      ? 'success'
                                      : p.evaluation_status === 'partial'
                                      ? 'attention'
                                      : 'neutral'
                                  }
                                >
                                  {p.evaluated_students_count} / {p.attendees_count} evaluated
                                </Badge>
                              </div>
                              <div className="font-bold text-[#1E3A5F] mt-1">
                                Avg: {p.average_score_pct}%
                              </div>
                            </td>
                          )}
                          <td className="p-3 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => openProjectDashboard(String(p.id))}
                              >
                                Evaluate students
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => openEditProjectSheet(p)}
                              >
                                Edit
                              </Button>
                              <Button
                                variant="quiet"
                                size="sm"
                                onClick={() => setProjectToDelete(p)}
                              >
                                Delete
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 4: PROJECT LIST REPORT                                        */}
          {/* ================================================================= */}
          {activeTab === 'reports' && (
            <ProjectListReportTab
              report={reportData}
              lookups={lookups}
              filters={reportFilters}
              onFilterChange={(patch) => setReportFilters((prev) => ({ ...prev, ...patch }))}
              onExportCsv={async () => {
                const p = new URLSearchParams();
                Object.entries(reportFilters).forEach(([k, v]) => {
                  if (v && v !== 'all') p.set(k, v);
                });
                const exp = await fetchJson(
                  `/api/v1/rubrics/reports/project-list/export?${p.toString()}`
                );
                triggerCsvDownload(exp.csv || '', 'project_list_report.csv');
                setSuccessMsg(`Exported ${exp.total} rows from Project List Report.`);
              }}
              onPrintPdf={async () => {
                await handlePrint({
                  print_type: 'project_list_report',
                  filters: reportFilters,
                });
              }}
              onOpenProject={(workId) => openProjectDashboard(workId)}
            />
          )}

          {/* ================================================================= */}
          {/* TAB 5: SETTINGS, PROJECT TYPES & PRINT TEMPLATES                  */}
          {/* ================================================================= */}
          {activeTab === 'settings' && (
            <RubricsSettingsTab
              settingsBundle={settingsBundle}
              onSaveSettings={async (payload) => {
                await apiAction('/api/v1/rubrics/settings', 'PUT', payload, 'Updated general settings.');
                await loadWorkspace();
              }}
              onUpsertProjectType={async (payload, id) => {
                await apiAction(
                  id ? `/api/v1/rubrics/project-types/${id}` : '/api/v1/rubrics/project-types',
                  id ? 'PUT' : 'POST',
                  payload,
                  id ? 'Updated project type option.' : 'Added project type option.'
                );
                await loadWorkspace();
              }}
              onDeleteProjectType={async (id) => {
                await apiAction(
                  `/api/v1/rubrics/project-types/${id}`,
                  'DELETE',
                  undefined,
                  'Removed project type option.'
                );
                await loadWorkspace();
              }}
              onSaveTemplate={async (payload) => {
                await apiAction(
                  '/api/v1/rubrics/templates',
                  'POST',
                  payload,
                  'Saved editable document template.'
                );
                await loadWorkspace();
              }}
            />
          )}
        </>
      )}

      {/* ===================================================================== */}
      {/* SIDE SHEET: ADD / EDIT RUBRIC (500 CHARACTER TITLE LIMIT)             */}
      {/* ===================================================================== */}
      <SideSheet
        isOpen={rubricSheetOpen}
        onClose={() => setRubricSheetOpen(false)}
        title={editingRubricId ? 'Edit rubric' : 'Add rubric'}
        subtitle="Define rubric code, target work type, and descriptive title (up to 500 characters)."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="md" onClick={() => setRubricSheetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={!rubFormCode.trim() || !rubFormTitle.trim() || rubFormTitle.length > 500}
              onClick={handleSaveRubricSheet}
            >
              {editingRubricId ? 'Save rubric changes' : 'Create rubric'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="sheet-rubric-code" className="block text-xs font-semibold text-[#22272B] mb-1">
              Rubric code
            </label>
            <input
              id="sheet-rubric-code"
              type="text"
              placeholder="e.g. RUB-CAP-2026"
              value={rubFormCode}
              onChange={(e) => setRubFormCode(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded"
            />
          </div>

          <div>
            <label htmlFor="sheet-rubric-applies" className="block text-xs font-semibold text-[#22272B] mb-1">
              Applies to
            </label>
            <select
              id="sheet-rubric-applies"
              value={rubFormAppliesTo}
              onChange={(e) => setRubFormAppliesTo(e.target.value as any)}
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
            >
              <option value="project">Project</option>
              <option value="seminar">Seminar</option>
              <option value="internship">Internship</option>
              <option value="assignment">Assignment</option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="sheet-rubric-title" className="block text-xs font-semibold text-[#22272B]">
                Rubric title
              </label>
              <span
                data-testid="sheet-rubric-title-counter"
                className={`text-xs font-semibold ${
                  rubFormTitle.length > 500 ? 'text-[#B42318]' : 'text-[#5D676E]'
                }`}
              >
                {rubFormTitle.length} / 500 characters
              </span>
            </div>
            <textarea
              id="sheet-rubric-title"
              rows={4}
              maxLength={500}
              placeholder="Enter descriptive rubric title (supports up to 500 characters)..."
              value={rubFormTitle}
              onChange={(e) => setRubFormTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded"
            />
          </div>
        </div>
      </SideSheet>

      {/* ===================================================================== */}
      {/* SIDE SHEET: ADD / EDIT PROJECT                                        */}
      {/* ===================================================================== */}
      <SideSheet
        isOpen={projectSheetOpen}
        onClose={() => setProjectSheetOpen(false)}
        title={editingProjectId ? 'Edit project' : 'Add project'}
        subtitle="Configure project kind, project type option, course offering, faculty guide, and schedule."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="md" onClick={() => setProjectSheetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={!projFormTitle.trim()}
              onClick={handleSaveProjectSheet}
            >
              {editingProjectId ? 'Save project changes' : 'Create project'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="sheet-proj-title" className="block text-xs font-semibold text-[#22272B] mb-1">
              Project title
            </label>
            <input
              id="sheet-proj-title"
              type="text"
              placeholder="Enter project, seminar, or internship title..."
              value={projFormTitle}
              onChange={(e) => setProjFormTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sheet-proj-kind" className="block text-xs font-semibold text-[#22272B] mb-1">
                Work kind
              </label>
              <select
                id="sheet-proj-kind"
                value={projFormKind}
                onChange={(e) => setProjFormKind(e.target.value as any)}
                className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
              >
                <option value="project">Project</option>
                <option value="seminar">Seminar</option>
                <option value="internship">Internship</option>
              </select>
            </div>

            <div>
              <label htmlFor="sheet-proj-type" className="block text-xs font-semibold text-[#22272B] mb-1">
                Project type
              </label>
              <select
                id="sheet-proj-type"
                value={projFormTypeId}
                onChange={(e) => setProjFormTypeId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
              >
                <option value="">Select project type</option>
                {(lookups.project_types || [])
                  .filter((pt: any) => pt.is_active)
                  .map((pt: any) => (
                    <option key={pt.id} value={pt.id}>
                      {pt.label}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="sheet-proj-offering" className="block text-xs font-semibold text-[#22272B] mb-1">
              Course offering
            </label>
            <select
              id="sheet-proj-offering"
              value={projFormOfferingId}
              onChange={(e) => setProjFormOfferingId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
            >
              <option value="">Independent / Unlinked</option>
              {(lookups.offerings || []).map((o: any) => (
                <option key={o.id} value={o.id}>
                  {o.course_code} — {o.course_title} ({o.term_name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sheet-proj-guide" className="block text-xs font-semibold text-[#22272B] mb-1">
              Faculty guide
            </label>
            <select
              id="sheet-proj-guide"
              value={projFormGuideId}
              onChange={(e) => setProjFormGuideId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
            >
              <option value="">Select faculty guide</option>
              {(lookups.faculty_guides || []).map((g: any) => (
                <option key={g.id} value={g.id}>
                  {g.full_name} ({g.employee_code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sheet-proj-org" className="block text-xs font-semibold text-[#22272B] mb-1">
              Partner organisation / laboratory
            </label>
            <input
              id="sheet-proj-org"
              type="text"
              placeholder="e.g. In-House Systems Lab or Industry Partner"
              value={projFormOrg}
              onChange={(e) => setProjFormOrg(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sheet-proj-from" className="block text-xs font-semibold text-[#22272B] mb-1">
                From date
              </label>
              <input
                id="sheet-proj-from"
                type="date"
                value={projFormFromDate}
                onChange={(e) => setProjFormFromDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded"
              />
            </div>
            <div>
              <label htmlFor="sheet-proj-to" className="block text-xs font-semibold text-[#22272B] mb-1">
                To date
              </label>
              <input
                id="sheet-proj-to"
                type="date"
                value={projFormToDate}
                onChange={(e) => setProjFormToDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded"
              />
            </div>
          </div>

          {!editingProjectId && (
            <div>
              <label htmlFor="sheet-proj-rubric" className="block text-xs font-semibold text-[#22272B] mb-1">
                Initial evaluation rubric (100% weightage)
              </label>
              <select
                id="sheet-proj-rubric"
                value={projFormRubricId}
                onChange={(e) => setProjFormRubricId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
              >
                <option value="">Attach later in Manage rubric</option>
                {(lookups.rubrics || []).map((r: any) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.title.slice(0, 60)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </SideSheet>

      {/* ===================================================================== */}
      {/* SIDE SHEET: UNIFIED CSV IMPORT (RUBRICS, PROJECTS, PERFORMANCE)       */}
      {/* ===================================================================== */}
      <SideSheet
        isOpen={importEntity !== null}
        onClose={() => setImportEntity(null)}
        title={
          importEntity === 'rubrics'
            ? 'Import rubrics CSV'
            : importEntity === 'projects'
            ? 'Import projects CSV'
            : 'Import student performance scores CSV'
        }
        subtitle="Download the CSV template, paste or upload rows, and inspect row-level validation results."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="md" onClick={() => setImportEntity(null)}>
              Close
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={!importCsvText.trim()}
              onClick={async () => {
                const endpoint =
                  importEntity === 'rubrics'
                    ? '/api/v1/rubrics/rubrics/import'
                    : importEntity === 'projects'
                    ? '/api/v1/rubrics/projects/import'
                    : '/api/v1/rubrics/scores/import';
                const res = await apiAction(endpoint, 'POST', { csv: importCsvText }, 'CSV import processed.');
                setImportResult(res);
                await loadWorkspace();
              }}
            >
              Run CSV import
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7] text-xs flex items-center justify-between">
            <span>Download template CSV with sample headers</span>
            <a
              href={
                importEntity === 'rubrics'
                  ? '/api/v1/rubrics/rubrics/import/template'
                  : importEntity === 'projects'
                  ? '/api/v1/rubrics/projects/import/template'
                  : '/api/v1/rubrics/scores/import/template'
              }
              className="font-semibold text-[#1E3A5F] underline"
            >
              Download template
            </a>
          </div>

          <textarea
            rows={8}
            aria-label="CSV content to import"
            value={importCsvText}
            onChange={(e) => setImportCsvText(e.target.value)}
            placeholder="Paste CSV content including header row..."
            className="w-full p-3 text-xs font-mono border border-[#D5DBD7] rounded"
          />

          {importResult && (
            <div className="p-3 rounded border border-[#D5DBD7] bg-white text-xs space-y-2">
              <div className="font-bold text-[#22272B]">
                Total rows: {importResult.total_rows} · Imported: {importResult.ok_rows} · Errors:{' '}
                {importResult.error_rows}
              </div>
              {importResult.error_rows > 0 && importResult.import_job_id && (
                <a
                  href={`/api/v1/rubrics/import-jobs/${importResult.import_job_id}/errors`}
                  className="inline-block text-[#B42318] font-semibold underline"
                >
                  Download validation error CSV
                </a>
              )}
            </div>
          )}
        </div>
      </SideSheet>

      {/* ===================================================================== */}
      {/* DESTRUCTIVE CONFIRMATION DIALOGS                                      */}
      {/* ===================================================================== */}
      <Dialog
        isOpen={Boolean(rubricToDelete)}
        onClose={() => setRubricToDelete(null)}
        title="Delete rubric"
        description={`Delete rubric "${rubricToDelete?.code} — ${rubricToDelete?.title}"? All levels and un-evaluated criteria under this rubric will be permanently removed.`}
        confirmLabel="Delete rubric"
        variant="danger"
        onConfirm={async () => {
          if (!rubricToDelete) return;
          const id = String(rubricToDelete.id);
          setRubricToDelete(null);
          await apiAction(`/api/v1/rubrics/rubrics/${id}`, 'DELETE', undefined, 'Deleted rubric.');
          if (activeRubricDetail?.id === id) setActiveRubricDetail(null);
          await loadWorkspace();
        }}
      />

      <Dialog
        isOpen={Boolean(projectToDelete)}
        onClose={() => setProjectToDelete(null)}
        title="Delete project"
        description={`Delete project "${projectToDelete?.title}"? Enrolled attendee memberships and recorded rubric scores on this project will be permanently removed.`}
        confirmLabel="Delete project"
        variant="danger"
        onConfirm={async () => {
          if (!projectToDelete) return;
          const id = String(projectToDelete.id);
          setProjectToDelete(null);
          await apiAction(`/api/v1/rubrics/projects/${id}`, 'DELETE', undefined, 'Deleted project.');
          if (activeProjectDetail?.id === id) setActiveProjectDetail(null);
          await loadWorkspace();
        }}
      />

      {/* ===================================================================== */}
      {/* FULL-CONTENT PRINT PREVIEW & PDF DOWNLOAD MODAL                       */}
      {/* ===================================================================== */}
      {printedDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full content print preview"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-lg shadow-2xl border border-[#D5DBD7] w-full max-w-4xl max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-[#D5DBD7] flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#22272B]">
                  Full-content print output — {printedDoc.template_name}
                </h3>
                <p className="text-xs text-[#5D676E]">
                  Orientation: {printedDoc.orientation} · Export Job #{printedDoc.export_job_id}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {printedDoc.pdf_base64 && (
                  <a
                    href={`data:application/pdf;base64,${printedDoc.pdf_base64}`}
                    download={`rubrics_${printedDoc.print_type}_${printedDoc.export_job_id}.pdf`}
                    className="px-3 py-1.5 rounded text-xs font-semibold bg-[#1E3A5F] text-white hover:bg-[#162d4b]"
                  >
                    Download PDF
                  </a>
                )}
                <Button variant="secondary" size="sm" onClick={() => setPrintedDoc(null)}>
                  Close preview
                </Button>
              </div>
            </div>
            <div
              data-testid="printed-html-preview"
              className="flex-1 overflow-y-auto p-6 text-xs"
              dangerouslySetInnerHTML={{ __html: printedDoc.rendered_html || '' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
