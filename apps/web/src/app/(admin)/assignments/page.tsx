'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, Dialog, EmptyState } from '@campus-erp/ui';
import {
  TypeAssignmentWorkspaceTab,
  AssignmentSetsAndReportsTab,
} from './components/TypeWorkspacesAndGradingTabs';

type AssignmentsTab = 'subject_list' | 'dashboard' | 'sets' | 'type_a' | 'type_b' | 'type_c';

const ALL_DASHBOARD_COLUMNS = [
  { key: 'title', label: 'Assignment & Parent Set' },
  { key: 'type', label: 'Type' },
  { key: 'course', label: 'Course & Term' },
  { key: 'marks', label: 'Marks & Due Date' },
  { key: 'activity', label: 'Assigned / Submitted / Graded' },
  { key: 'status', label: 'Status & Grading Lock' },
  { key: 'actions', label: 'Actions' },
];

const DEFAULT_5_BANDS = [
  { name: 'slow', label: 'Slow Learner', min_pct: 0, max_pct: 39.99, grade: 'D', needs_remedial: true },
  { name: 'developing', label: 'Developing Learner', min_pct: 40, max_pct: 59.99, grade: 'C', needs_remedial: false },
  { name: 'proficient', label: 'Proficient Learner', min_pct: 60, max_pct: 74.99, grade: 'B', needs_remedial: false },
  { name: 'advanced', label: 'Advanced Learner', min_pct: 75, max_pct: 89.99, grade: 'A', needs_remedial: false },
  { name: 'exemplary', label: 'Exemplary / Honours Learner', min_pct: 90, max_pct: 100, grade: 'O', needs_remedial: false },
];

export default function AssignmentsAdminPage() {
  const [activeTab, setActiveTab] = useState<AssignmentsTab>('subject_list');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Core Datasets
  const [overview, setOverview] = useState<any>(null);
  const [assignmentsRes, setAssignmentsRes] = useState<any>({ data: [], total: 0, page: 1, totalPages: 1 });
  const [allAssignments, setAllAssignments] = useState<any[]>([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>('');
  const [assignmentDetail, setAssignmentDetail] = useState<any>(null);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [courseFileView, setCourseFileView] = useState<any>({ assignments: [], submitted_evidence: [] });
  const [reportsData, setReportsData] = useState<any>(null);
  const [settingsBundle, setSettingsBundle] = useState<any>(null);

  // Filters, Sort, Pagination & Column Chooser
  const [deptFilter, setDeptFilter] = useState('all');
  const [termFilter, setTermFilter] = useState('all');
  const [courseFilter, setCourseFilter] = useState('all');
  const [offeringFilter, setOfferingFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [gradingClosedFilter, setGradingClosedFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('id');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [visibleCols, setVisibleCols] = useState<string[]>(ALL_DASHBOARD_COLUMNS.map((c) => c.key));
  const [showColChooser, setShowColChooser] = useState(false);

  // Submissions Status-based Student Filtering & Search
  const [submissionStatusFilter, setSubmissionStatusFilter] = useState('all');
  const [submissionSearch, setSubmissionSearch] = useState('');

  // Course File Inspector toggle on Dashboard
  const [showCourseFilePanel, setShowCourseFilePanel] = useState(false);

  // Create / Edit Assignment SideSheet
  const [upsertSheetOpen, setUpsertSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOfferingId, setFormOfferingId] = useState('');
  const [formType, setFormType] = useState<'A' | 'B' | 'C'>('A');
  const [formTitle, setFormTitle] = useState('');
  const [formInstructions, setFormInstructions] = useState('');
  const [formFileName, setFormFileName] = useState('assignment_brief.pdf');
  const [formMaxMarks, setFormMaxMarks] = useState('20.00');
  const [formDueAt, setFormDueAt] = useState('2026-12-30T18:00');
  const [formIsRemedial, setFormIsRemedial] = useState(false);
  const [formStatus, setFormStatus] = useState<'draft' | 'assigned' | 'closed'>('draft');

  // Destructive Delete Confirmation Dialog
  const [deleteTarget, setDeleteTarget] = useState<any>(null);

  // Enhanced Multi-Level Learner Status Configuration SideSheet
  const [rulesSheetOpen, setRulesSheetOpen] = useState(false);
  const [ruleOfferingId, setRuleOfferingId] = useState('');
  const [ruleRemedial, setRuleRemedial] = useState(true);
  const [ruleLevels, setRuleLevels] = useState<any[]>(DEFAULT_5_BANDS);

  // CSV Import SideSheet (Assignments / Questions / Submission Grades)
  const [importEntity, setImportEntity] = useState<'assignments' | 'questions' | 'submissions' | null>(null);
  const [importCsvText, setImportCsvText] = useState('');
  const [importResult, setImportResult] = useState<any>(null);

  // Document Template & Settings SideSheet
  const [templateSheetOpen, setTemplateSheetOpen] = useState(false);
  const [tmplName, setTmplName] = useState('Official Assignment & Internal Test Assessment Dossier');
  const [tmplHeader, setTmplHeader] = useState(
    '<header><h2>{{institute_name}} ({{institute_code}}) — {{report_title}}</h2><p>{{report_meta}}</p></header>'
  );
  const [tmplBody, setTmplBody] = useState('<div>{{summary_html}}{{content_html}}</div>');
  const [printPreviewHtml, setPrintPreviewHtml] = useState<string | null>(null);

  const fetchJson = async (url: string) => {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || body.message || `HTTP ${res.status}`);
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
      setError(err.message || 'Action failed');
      throw err;
    }
  };

  const buildFilterQs = useCallback(() => {
    const p = new URLSearchParams();
    if (deptFilter !== 'all') p.set('department_id', deptFilter);
    if (termFilter !== 'all') p.set('term_id', termFilter);
    if (courseFilter !== 'all') p.set('course_id', courseFilter);
    if (offeringFilter !== 'all') p.set('offering_id', offeringFilter);
    if (typeFilter !== 'all') p.set('assignment_type', typeFilter);
    if (statusFilter !== 'all') p.set('status', statusFilter);
    if (gradingClosedFilter !== 'all') p.set('grading_closed', gradingClosedFilter);
    if (searchQuery.trim()) p.set('search', searchQuery.trim());
    p.set('sort_by', sortBy);
    p.set('sort_dir', sortDir);
    p.set('page', String(page));
    p.set('limit', '20');
    return p.toString();
  }, [
    deptFilter,
    termFilter,
    courseFilter,
    offeringFilter,
    typeFilter,
    statusFilter,
    gradingClosedFilter,
    searchQuery,
    sortBy,
    sortDir,
    page,
  ]);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const ovQs = new URLSearchParams();
      if (deptFilter !== 'all') ovQs.set('department_id', deptFilter);
      if (termFilter !== 'all') ovQs.set('term_id', termFilter);
      if (courseFilter !== 'all') ovQs.set('course_id', courseFilter);

      const [ov, listFiltered, listAll, cf, rep, setB] = await Promise.all([
        fetchJson(`/api/v1/assignments/overview?${ovQs.toString()}`),
        fetchJson(`/api/v1/assignments/assignments?${buildFilterQs()}`),
        fetchJson(`/api/v1/assignments/assignments?limit=200`),
        fetchJson(
          `/api/v1/assignments/course-file${offeringFilter !== 'all' ? `?offering_id=${offeringFilter}` : ''}`
        ),
        fetchJson(
          `/api/v1/assignments/reports${offeringFilter !== 'all' ? `?offering_id=${offeringFilter}` : ''}`
        ),
        fetchJson('/api/v1/assignments/settings'),
      ]);

      setOverview(ov);
      setAssignmentsRes(listFiltered);
      setAllAssignments(listAll.data || []);
      setCourseFileView(cf);
      setReportsData(rep);
      setSettingsBundle(setB);

      if (!formOfferingId && ov.lookups?.offerings?.[0]) {
        setFormOfferingId(ov.lookups.offerings[0].id);
      }

      const pref = (setB?.screen_preferences || []).find((p: any) => p.screen === 'assignments.dashboard');
      if (pref?.columns && Array.isArray(pref.columns) && pref.columns.length > 0) {
        setVisibleCols(pref.columns);
      }

      const targetId = selectedAssignmentId || listAll.data?.[0]?.id || '';
      if (targetId) {
        if (!selectedAssignmentId) setSelectedAssignmentId(targetId);
        const subQs = new URLSearchParams({ assignment_id: targetId, limit: '150' });
        if (submissionStatusFilter !== 'all') subQs.set('status', submissionStatusFilter);
        if (submissionSearch.trim()) subQs.set('search', submissionSearch.trim());

        const [det, subs] = await Promise.all([
          fetchJson(`/api/v1/assignments/assignments/${targetId}`).catch(() => null),
          fetchJson(`/api/v1/assignments/submissions?${subQs.toString()}`).catch(() => ({ data: [] })),
        ]);
        setAssignmentDetail(det);
        setSubmissions(subs.data || []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load Assignments & Internal Tests module');
    } finally {
      setLoading(false);
    }
  }, [
    deptFilter,
    termFilter,
    courseFilter,
    offeringFilter,
    buildFilterQs,
    selectedAssignmentId,
    submissionStatusFilter,
    submissionSearch,
    formOfferingId,
  ]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreateSheet = (presetType?: 'A' | 'B' | 'C', presetOfferingId?: string) => {
    setEditingId(null);
    setFormType(presetType || 'A');
    setFormOfferingId(presetOfferingId || overview?.lookups?.offerings?.[0]?.id || '');
    setFormTitle('');
    setFormInstructions('');
    setFormFileName('assignment_problem_brief.pdf');
    setFormMaxMarks('20.00');
    setFormDueAt('2026-12-30T18:00');
    setFormIsRemedial(false);
    setFormStatus('draft');
    setUpsertSheetOpen(true);
  };

  const openEditSheet = (asgn: any) => {
    setEditingId(asgn.id);
    setFormOfferingId(asgn.offering_id);
    setFormType(asgn.assignment_type);
    setFormTitle(asgn.title);
    setFormInstructions(asgn.instructions || '');
    setFormFileName(asgn.file_name || '');
    setFormMaxMarks(asgn.max_marks || '20.00');
    setFormDueAt(asgn.due_at ? new Date(asgn.due_at).toISOString().slice(0, 16) : '2026-12-30T18:00');
    setFormIsRemedial(Boolean(asgn.is_remedial));
    setFormStatus(asgn.status || 'draft');
    setUpsertSheetOpen(true);
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      offering_id: formOfferingId,
      assignment_type: formType,
      title: formTitle,
      instructions: formInstructions || null,
      file_name: formType === 'A' && formFileName.trim() ? formFileName.trim() : undefined,
      max_marks: formMaxMarks,
      due_at: formDueAt ? new Date(formDueAt).toISOString() : null,
      is_remedial: formIsRemedial,
      status: formStatus,
    };
    const saved = editingId
      ? await apiAction(
          `/api/v1/assignments/assignments/${editingId}`,
          'PUT',
          payload,
          `Updated Type ${formType} assignment`
        )
      : await apiAction(
          '/api/v1/assignments/assignments',
          'POST',
          payload,
          `Created Type ${formType} assignment`
        );
    setUpsertSheetOpen(false);
    setSelectedAssignmentId(saved.id);
    await loadAll();
  };

  const handleCopyAssignment = async (asgn: any) => {
    const copied = await apiAction(
      `/api/v1/assignments/assignments/${asgn.id}/copy`,
      'POST',
      {},
      `Copied '${asgn.title}'`
    );
    setSelectedAssignmentId(copied.id);
    await loadAll();
  };

  const handleCloseOrReopenGrading = async (asgn: any) => {
    if (asgn.grading_closed) {
      await apiAction(
        `/api/v1/assignments/assignments/${asgn.id}/reopen-grading`,
        'POST',
        {},
        'Reopened grading for assignment'
      );
    } else {
      await apiAction(
        `/api/v1/assignments/assignments/${asgn.id}/close-grading`,
        'POST',
        {},
        'Grading closed — marks are now locked'
      );
    }
    await loadAll();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const deletedId = deleteTarget.id;
    await apiAction(
      `/api/v1/assignments/assignments/${deletedId}`,
      'DELETE',
      undefined,
      `Deleted '${deleteTarget.title}'`
    );
    setDeleteTarget(null);
    if (selectedAssignmentId === deletedId) {
      setSelectedAssignmentId('');
    }
    await loadAll();
  };

  const handleSaveColumnPreferences = async (nextCols: string[]) => {
    setVisibleCols(nextCols);
    await apiAction(
      '/api/v1/assignments/screen-preferences',
      'PUT',
      { screen: 'assignments.dashboard', columns: nextCols },
      'Saved column preferences'
    );
  };

  const openLearnerRulesDrawer = (offId?: string) => {
    const existing =
      (overview?.lookups?.learner_level_rules || []).find(
        (r: any) => String(r.offering_id || '') === String(offId || '')
      ) || overview?.lookups?.learner_level_rules?.[0];

    setRuleOfferingId(offId || existing?.offering_id || '');
    setRuleRemedial(existing?.remedial_assignment ?? true);
    setRuleLevels(
      Array.isArray(existing?.levels) && existing.levels.length > 0 ? existing.levels : DEFAULT_5_BANDS
    );
    setRulesSheetOpen(true);
  };

  const handleSaveLearnerRule = async () => {
    await apiAction(
      '/api/v1/assignments/learner-level-rules',
      'POST',
      {
        offering_id: ruleOfferingId || null,
        levels: ruleLevels,
        remedial_assignment: ruleRemedial,
      },
      'Saved Enhanced Multi-Level Learner Status Configuration'
    );
    setRulesSheetOpen(false);
    await loadAll();
  };

  const handleAddRuleBand = () => {
    setRuleLevels((prev) => [
      ...prev,
      {
        name: `tier_${prev.length + 1}`,
        label: `Custom Tier ${prev.length + 1}`,
        min_pct: 0,
        max_pct: 100,
        grade: 'B+',
        needs_remedial: false,
      },
    ]);
  };

  const handlePrintPdf = async (printType: string, assignmentId?: string, includeKey = false) => {
    const res = await apiAction(
      '/api/v1/assignments/print',
      'POST',
      {
        print_type: printType,
        assignment_id: assignmentId,
        offering_id: offeringFilter !== 'all' ? offeringFilter : undefined,
        include_answer_key: includeKey,
      },
      `Generated ${printType} PDF document`
    );
    setPrintPreviewHtml(res.rendered_html);
  };

  const handleRunCsvImport = async () => {
    if (!importEntity || !importCsvText.trim()) return;
    const url =
      importEntity === 'assignments'
        ? '/api/v1/assignments/assignments/import'
        : importEntity === 'questions'
        ? '/api/v1/assignments/questions/import'
        : '/api/v1/assignments/submissions/import';
    const res = await apiAction(
      url,
      'POST',
      {
        csv: importCsvText,
        assignment_id: selectedAssignmentId || undefined,
        offering_id: formOfferingId || undefined,
      },
      `Processed CSV import (${importEntity})`
    );
    setImportResult(res);
    await loadAll();
  };

  const handleSaveTemplate = async () => {
    await apiAction(
      '/api/v1/assignments/templates',
      'POST',
      {
        id: settingsBundle?.templates?.[0]?.id,
        name: tmplName,
        header_html: tmplHeader,
        body_html: tmplBody,
        is_default: true,
      },
      'Saved editable PDF document template'
    );
    setTemplateSheetOpen(false);
    await loadAll();
  };

  const jumpToManageAssignment = (asgn: any) => {
    setSelectedAssignmentId(asgn.id);
    if (asgn.assignment_type === 'A') setActiveTab('type_a');
    else if (asgn.assignment_type === 'B') setActiveTab('type_b');
    else setActiveTab('type_c');
  };

  const kpis = overview?.kpis || {};
  const parentAssignments = allAssignments.filter((a) => !a.parent_id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assignments and internal tests"
        purpose="Manage Type A (file upload), Type B (descriptive), and Type C (objective) assignments, sub-assignment sets, grading locks, change requests, Course File audits, and multi-level learner rules."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => openLearnerRulesDrawer()}>
              Multi-level learner rules
            </Button>
            <Button variant="secondary" onClick={() => setTemplateSheetOpen(true)}>
              Print template &amp; settings
            </Button>
            <Button variant="primary" onClick={() => openCreateSheet()}>
              Create assignment
            </Button>
          </div>
        }
      />

      {error && (
        <div role="alert" className="bg-[#FCE9E7] border border-[#B42318] text-[#B42318] px-4 py-3 rounded text-sm">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="bg-[#E5F3EB] border border-[#1F7A4D] text-[#1F7A4D] px-4 py-3 rounded text-sm">
          {successMsg}
        </div>
      )}

      {/* Sub-module Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Assignments and internal tests sections"
        className="flex flex-wrap gap-1.5 border-b border-[#D5DBD7] pb-2"
      >
        {[
          { id: 'subject_list', label: 'Subject list & overview' },
          { id: 'dashboard', label: 'Assignment dashboard & Course File' },
          { id: 'sets', label: 'Assignment sets (sub-assignments)' },
          { id: 'type_a', label: 'Type A (file upload)' },
          { id: 'type_b', label: 'Type B (descriptive)' },
          { id: 'type_c', label: 'Type C (objective)' },
        ].map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={activeTab === t.id}
            onClick={() => setActiveTab(t.id as AssignmentsTab)}
            className={`px-3.5 py-2 rounded-t text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
              activeTab === t.id
                ? 'bg-[#1E3A5F] text-white'
                : 'bg-white text-[#22272B] border border-[#D5DBD7] hover:bg-[#E6ECF3]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Global Academic Context Filter Bar */}
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#5D676E] mb-1">Department</label>
          <select
            aria-label="Filter by department"
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setPage(1);
            }}
            className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
          >
            <option value="all">All departments</option>
            {(overview?.lookups?.departments || []).map((d: any) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5D676E] mb-1">Academic Term</label>
          <select
            aria-label="Filter by term"
            value={termFilter}
            onChange={(e) => {
              setTermFilter(e.target.value);
              setPage(1);
            }}
            className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
          >
            <option value="all">All terms</option>
            {(overview?.lookups?.terms || []).map((t: any) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.academic_year_label})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5D676E] mb-1">Course / Subject</label>
          <select
            aria-label="Filter by course"
            value={courseFilter}
            onChange={(e) => {
              setCourseFilter(e.target.value);
              setPage(1);
            }}
            className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
          >
            <option value="all">All subjects</option>
            {(overview?.lookups?.courses || []).map((c: any) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5D676E] mb-1">Assignment Type</label>
          <select
            aria-label="Filter by assignment type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
          >
            <option value="all">All types (A, B, C)</option>
            <option value="A">Type A — File Upload</option>
            <option value="B">Type B — Descriptive</option>
            <option value="C">Type C — Objective</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5D676E] mb-1">Search</label>
          <input
            type="search"
            aria-label="Search assignments"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Title, course code, instructions..."
            className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm"
          />
        </div>
      </div>

      {/* TAB 1: SUBJECT LIST & ASSIGNMENT OVERVIEW */}
      {activeTab === 'subject_list' && (
        <div data-testid="assignments-subject-list-panel" className="space-y-5">
          {/* Overview KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
              <div className="text-xs text-[#5D676E]">Total Assignments</div>
              <div className="text-xl font-bold text-[#22272B] mt-1">{kpis.total_assignments ?? 0}</div>
            </div>
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
              <div className="text-xs text-[#5D676E]">Type A (File)</div>
              <div className="text-xl font-bold text-[#1E3A5F] mt-1">{kpis.type_a_count ?? 0}</div>
            </div>
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
              <div className="text-xs text-[#5D676E]">Type B (Descriptive)</div>
              <div className="text-xl font-bold text-[#1E3A5F] mt-1">{kpis.type_b_count ?? 0}</div>
            </div>
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
              <div className="text-xs text-[#5D676E]">Type C (Objective)</div>
              <div className="text-xl font-bold text-[#1E3A5F] mt-1">{kpis.type_c_count ?? 0}</div>
            </div>
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
              <div className="text-xs text-[#5D676E]">Sub-Assignments</div>
              <div className="text-xl font-bold text-[#22272B] mt-1">{kpis.sub_assignments_count ?? 0}</div>
            </div>
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
              <div className="text-xs text-[#5D676E]">Graded Submissions</div>
              <div className="text-xl font-bold text-[#1F7A4D] mt-1">{kpis.graded_count ?? 0}</div>
            </div>
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
              <div className="text-xs text-[#5D676E]">Change Requested</div>
              <div className="text-xl font-bold text-[#E3A21A] mt-1">{kpis.change_requested_count ?? 0}</div>
            </div>
          </div>

          {/* Subject List Table */}
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#22272B]">
                  Subject List — Assignment Overview by Course Offering
                </h2>
                <p className="text-xs text-[#5D676E]">
                  Inspect Type A, Type B, Type C, and Sub-assignment activity per subject offering.
                </p>
              </div>
            </div>

            {loading ? (
              <p className="text-sm text-[#5D676E] py-6 text-center">Loading subject list...</p>
            ) : (overview?.subject_list || []).length === 0 ? (
              <EmptyState
                title="No course offerings found"
                description="Create a course offering in Courses (Prompt 18) to author assignments and internal tests."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px] leading-[18px]">
                  <thead>
                    <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[#5D676E]">
                      <th className="py-2.5 px-3 font-semibold">Subject / Course</th>
                      <th className="py-2.5 px-3 font-semibold">Department &amp; Term</th>
                      <th className="py-2.5 px-3 font-semibold">Type A / B / C</th>
                      <th className="py-2.5 px-3 font-semibold">Sub-Sets</th>
                      <th className="py-2.5 px-3 font-semibold">Received / Graded</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DBD7]">
                    {(overview?.subject_list || []).map((subj: any) => (
                      <tr key={subj.offering_id} className="hover:bg-[#F4F6F3]/60">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-[#22272B]">
                            {subj.course_code} — {subj.course_title}
                          </div>
                          <div className="text-xs text-[#5D676E]">
                            {subj.credits} credits · {subj.section_name ? `Section ${subj.section_name}` : 'All sections'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[#22272B]">
                          <div>{subj.department_code}</div>
                          <div className="text-[#5D676E]">
                            {subj.term_name} ({subj.academic_year_label})
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1.5">
                            <Badge variant="info">A: {subj.type_a_count}</Badge>
                            <Badge variant="info">B: {subj.type_b_count}</Badge>
                            <Badge variant="info">C: {subj.type_c_count}</Badge>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-medium">{subj.sub_assignments_count}</td>
                        <td className="py-2.5 px-3 font-medium text-[#1F7A4D]">
                          {subj.received_submissions} / {subj.graded_submissions}
                        </td>
                        <td className="py-2.5 px-3 text-right space-x-1.5">
                          <Button
                            variant="secondary"
                            onClick={() => {
                              setOfferingFilter(subj.offering_id);
                              setActiveTab('dashboard');
                            }}
                          >
                            Manage subject
                          </Button>
                          <Button
                            variant="secondary"
                            onClick={() => {
                              setOfferingFilter(subj.offering_id);
                              setShowCourseFilePanel(true);
                              setActiveTab('dashboard');
                            }}
                          >
                            Course File view
                          </Button>
                          <Button
                            variant="primary"
                            onClick={() => openCreateSheet('A', subj.offering_id)}
                          >
                            New assignment
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ASSIGNMENT (INTERNAL TEST) DASHBOARD & COURSE FILE ADMIN VIEW */}
      {activeTab === 'dashboard' && (
        <div data-testid="assignments-dashboard-panel" className="space-y-5">
          {/* Toolbar: Status/Lock filters, CSV Import/Export, Column Chooser & Course File View Toggle */}
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
              >
                <option value="all">All statuses</option>
                <option value="draft">Draft</option>
                <option value="assigned">Assigned</option>
                <option value="closed">Closed</option>
              </select>

              <select
                aria-label="Filter by grading lock"
                value={gradingClosedFilter}
                onChange={(e) => setGradingClosedFilter(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
              >
                <option value="all">Grading Open &amp; Closed</option>
                <option value="false">Grading Open</option>
                <option value="true">Grading Closed (Locked)</option>
              </select>

              <Button
                variant={showCourseFilePanel ? 'primary' : 'secondary'}
                onClick={() => setShowCourseFilePanel((v) => !v)}
              >
                {showCourseFilePanel ? 'Hide Course File view' : 'View Submitted via Course File'}
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={() => setImportEntity('assignments')}>
                Import CSV
              </Button>
              <a
                href={`/api/v1/assignments/assignments/export?${buildFilterQs()}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded border border-[#D5DBD7] text-xs font-semibold text-[#1E3A5F] hover:bg-[#E6ECF3]"
              >
                Export CSV
              </a>
              <div className="relative">
                <Button variant="quiet" onClick={() => setShowColChooser((v) => !v)}>
                  Columns ({visibleCols.length})
                </Button>
                {showColChooser && (
                  <div className="absolute right-0 mt-1 w-56 bg-white border border-[#D5DBD7] rounded shadow-lg p-3 z-20 space-y-1.5">
                    {ALL_DASHBOARD_COLUMNS.map((col) => (
                      <label key={col.key} className="flex items-center gap-2 text-xs text-[#22272B]">
                        <input
                          type="checkbox"
                          checked={visibleCols.includes(col.key)}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...visibleCols, col.key]
                              : visibleCols.filter((k) => k !== col.key);
                            if (next.length > 0) handleSaveColumnPreferences(next);
                          }}
                        />
                        {col.label}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Admin Access to View Submitted Assignments via Course File */}
          {showCourseFilePanel && (
            <div
              data-testid="course-file-submissions-panel"
              className="bg-white border-2 border-[#1E3A5F] rounded-lg p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#1E3A5F]">
                    Course File — Admin Access to View Submitted Assignments
                  </h2>
                  <p className="text-xs text-[#5D676E]">
                    Direct audit access to submitted student files, answers, marks, learner performance tiers, and faculty remarks.
                  </p>
                </div>
                <Button variant="secondary" onClick={() => handlePrintPdf('course_file_register')}>
                  Print Course File PDF
                </Button>
              </div>

              {(courseFileView?.submitted_evidence || []).length === 0 ? (
                <EmptyState
                  title="No submitted assignments recorded in this Course File yet"
                  description="Once students submit Type A, B, or C assignments, all evidence appears here for accreditation and admin audit."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13px] leading-[18px]">
                    <thead>
                      <tr className="border-b border-[#D5DBD7] bg-[#E6ECF3] text-[#1E3A5F]">
                        <th className="py-2 px-3 font-semibold">Course</th>
                        <th className="py-2 px-3 font-semibold">Assignment (Type)</th>
                        <th className="py-2 px-3 font-semibold">Student (ERP ID / PRN)</th>
                        <th className="py-2 px-3 font-semibold">Evidence / Files</th>
                        <th className="py-2 px-3 font-semibold">Status &amp; Marks</th>
                        <th className="py-2 px-3 font-semibold">Learner Tier &amp; Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D5DBD7]">
                      {(courseFileView?.submitted_evidence || []).map((ev: any) => (
                        <tr key={ev.submission_id}>
                          <td className="py-2 px-3 font-medium">{ev.course_code}</td>
                          <td className="py-2 px-3">
                            {ev.assignment_title} <Badge variant="info">Type {ev.assignment_type}</Badge>
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-medium">{ev.student_name}</div>
                            <div className="text-xs text-[#5D676E]">
                              {ev.erp_id} · {ev.prn}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-xs">
                            {(ev.submitted_file_names || []).length > 0
                              ? ev.submitted_file_names.join(', ')
                              : 'Structured online response'}
                          </td>
                          <td className="py-2 px-3">
                            <Badge variant={ev.status === 'graded' ? 'success' : 'info'}>{ev.status}</Badge>{' '}
                            <span className="font-semibold ml-1">
                              {ev.marks ?? '—'}/{ev.max_marks}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-xs">
                            <div className="font-semibold text-[#1E3A5F]">{ev.learner_level || 'Pending'}</div>
                            {ev.feedback && <div className="text-[#5D676E]">{ev.feedback}</div>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Main Assignments & Internal Tests Register */}
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
            {assignmentsRes.data?.length === 0 ? (
              <EmptyState
                title="No assignments match the selected filters"
                description="Click 'Create assignment' to create a Type A, Type B, or Type C internal assessment."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px] leading-[18px]">
                  <thead>
                    <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[#5D676E]">
                      {visibleCols.includes('title') && (
                        <th
                          className="py-2.5 px-3 font-semibold cursor-pointer"
                          onClick={() => {
                            setSortBy('title');
                            setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                          }}
                        >
                          Assignment &amp; Set
                        </th>
                      )}
                      {visibleCols.includes('type') && <th className="py-2.5 px-3 font-semibold">Type</th>}
                      {visibleCols.includes('course') && <th className="py-2.5 px-3 font-semibold">Course &amp; Term</th>}
                      {visibleCols.includes('marks') && <th className="py-2.5 px-3 font-semibold">Marks &amp; Due</th>}
                      {visibleCols.includes('activity') && (
                        <th className="py-2.5 px-3 font-semibold">Assigned / Sub / Graded</th>
                      )}
                      {visibleCols.includes('status') && <th className="py-2.5 px-3 font-semibold">Status &amp; Lock</th>}
                      {visibleCols.includes('actions') && (
                        <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DBD7]">
                    {assignmentsRes.data.map((a: any) => (
                      <tr key={a.id} className="hover:bg-[#F4F6F3]/60">
                        {visibleCols.includes('title') && (
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-[#22272B]">{a.title}</div>
                            {a.parent_title && (
                              <div className="text-xs text-[#1E3A5F]">Sub-assignment of: {a.parent_title}</div>
                            )}
                            {a.file_name && (
                              <div className="text-xs text-[#5D676E]">Attachment: {a.file_name}</div>
                            )}
                          </td>
                        )}
                        {visibleCols.includes('type') && (
                          <td className="py-2.5 px-3">
                            <Badge variant="info">Type {a.assignment_type}</Badge>
                            {a.is_remedial && (
                              <div className="mt-1">
                                <Badge variant="attention">Remedial</Badge>
                              </div>
                            )}
                          </td>
                        )}
                        {visibleCols.includes('course') && (
                          <td className="py-2.5 px-3 text-xs">
                            <div className="font-medium text-[#22272B]">{a.course_code}</div>
                            <div className="text-[#5D676E]">{a.term_name}</div>
                          </td>
                        )}
                        {visibleCols.includes('marks') && (
                          <td className="py-2.5 px-3 text-xs">
                            <div className="font-semibold text-[#22272B]">{a.max_marks} Marks</div>
                            <div className="text-[#5D676E]">{a.due_at_ist || 'No due date'}</div>
                          </td>
                        )}
                        {visibleCols.includes('activity') && (
                          <td className="py-2.5 px-3 text-xs">
                            <div>
                              {a.assigned_students_count} assigned · {a.submitted_count} received ·{' '}
                              <strong className="text-[#1F7A4D]">{a.graded_count} graded</strong>
                            </div>
                            {Number(a.change_requested_count) > 0 && (
                              <div className="text-[#E3A21A] font-medium">
                                {a.change_requested_count} change requested
                              </div>
                            )}
                          </td>
                        )}
                        {visibleCols.includes('status') && (
                          <td className="py-2.5 px-3">
                            <div className="flex flex-col gap-1 items-start">
                              <Badge variant={a.status === 'assigned' ? 'success' : 'neutral'}>{a.status}</Badge>
                              {a.grading_closed && <Badge variant="danger">Grading Closed</Badge>}
                            </div>
                          </td>
                        )}
                        {visibleCols.includes('actions') && (
                          <td className="py-2.5 px-3 text-right space-x-1">
                            <Button variant="primary" onClick={() => jumpToManageAssignment(a)}>
                              Manage
                            </Button>
                            <Button variant="secondary" onClick={() => openEditSheet(a)}>
                              Edit
                            </Button>
                            <Button variant="secondary" onClick={() => handleCopyAssignment(a)}>
                              Copy
                            </Button>
                            <Button variant="secondary" onClick={() => handleCloseOrReopenGrading(a)}>
                              {a.grading_closed ? 'Reopen grading' : 'Close grading'}
                            </Button>
                            <Button
                              variant="quiet"
                              onClick={() => setDeleteTarget(a)}
                              disabled={a.grading_closed}
                            >
                              Delete
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            <div className="flex items-center justify-between pt-2 text-xs text-[#5D676E]">
              <span>
                Showing page {assignmentsRes.page} of {assignmentsRes.totalPages} ({assignmentsRes.total} total)
              </span>
              <div className="space-x-2">
                <Button
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  disabled={page >= (assignmentsRes.totalPages || 1)}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ASSIGNMENT SETS (SUB-ASSIGNMENTS) */}
      {activeTab === 'sets' && (
        <AssignmentSetsAndReportsTab
          parentAssignments={parentAssignments}
          reportsData={reportsData}
          onCreateSubAssignment={async (parentId, payload) => {
            await apiAction(
              `/api/v1/assignments/assignments/${parentId}/sub-assignments`,
              'POST',
              payload,
              'Created sub-assignment set'
            );
            await loadAll();
          }}
          onPrintSetsReport={() => handlePrintPdf('sub_assignments_report')}
        />
      )}

      {/* TAB 4, 5, 6: TYPE A, TYPE B, TYPE C WORKSPACES */}
      {(activeTab === 'type_a' || activeTab === 'type_b' || activeTab === 'type_c') && (
        <TypeAssignmentWorkspaceTab
          mode={activeTab === 'type_a' ? 'A' : activeTab === 'type_b' ? 'B' : 'C'}
          assignments={allAssignments}
          selectedAssignmentId={selectedAssignmentId}
          onSelectAssignment={(id) => setSelectedAssignmentId(id)}
          assignmentDetail={assignmentDetail}
          submissions={submissions}
          submissionStatusFilter={submissionStatusFilter}
          onSubmissionStatusFilterChange={setSubmissionStatusFilter}
          submissionSearch={submissionSearch}
          onSubmissionSearchChange={setSubmissionSearch}
          reportsData={reportsData}
          questionBank={overview?.lookups?.questions || []}
          sections={overview?.lookups?.sections || []}
          onOpenEditAssignment={openEditSheet}
          onOpenLearnerRules={openLearnerRulesDrawer}
          onPrintPdf={handlePrintPdf}
          onCloseOrReopenGrading={handleCloseOrReopenGrading}
          onDeleteAssignment={(a) => setDeleteTarget(a)}
          apiAction={apiAction}
          fetchJson={fetchJson}
          onRefresh={loadAll}
        />
      )}

      {/* SideSheet: Create / Edit Assignment */}
      <SideSheet
        isOpen={upsertSheetOpen}
        onClose={() => setUpsertSheetOpen(false)}
        title={editingId ? 'Edit Assignment' : 'Create Assignment (Internal Test)'}
        subtitle="Configure Type A (file upload), Type B (descriptive), or Type C (objective) assessment parameters."
      >
        <form onSubmit={handleSaveAssignment} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Course Offering</label>
            <select
              required
              aria-label="Course offering"
              value={formOfferingId}
              onChange={(e) => setFormOfferingId(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm bg-white"
            >
              {(overview?.lookups?.offerings || []).map((o: any) => (
                <option key={o.id} value={o.id}>
                  {o.course_code} — {o.course_title} ({o.term_name})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">Assignment Type</label>
              <select
                aria-label="Assignment type"
                value={formType}
                onChange={(e) => setFormType(e.target.value as 'A' | 'B' | 'C')}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm bg-white"
              >
                <option value="A">Type A — File Upload</option>
                <option value="B">Type B — Descriptive Questions</option>
                <option value="C">Type C — Objective Internal Test</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">Maximum Marks</label>
              <input
                required
                aria-label="Maximum marks"
                value={formMaxMarks}
                onChange={(e) => setFormMaxMarks(e.target.value)}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Assignment Title</label>
            <input
              required
              aria-label="Assignment title"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="e.g. Internal Test 1 — Balanced Search Trees"
              className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Instructions</label>
            <textarea
              rows={3}
              aria-label="Assignment instructions"
              value={formInstructions}
              onChange={(e) => setFormInstructions(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
            />
          </div>

          {formType === 'A' && (
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">
                Reference Handout / File Attachment Name
              </label>
              <input
                aria-label="Reference file name"
                value={formFileName}
                onChange={(e) => setFormFileName(e.target.value)}
                placeholder="problem_sheet.pdf"
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">Due Date &amp; Time</label>
              <input
                type="datetime-local"
                aria-label="Due date and time"
                value={formDueAt}
                onChange={(e) => setFormDueAt(e.target.value)}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">Initial Status</label>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as any)}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm bg-white"
              >
                <option value="draft">Draft</option>
                <option value="assigned">Assigned</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#22272B]">
            <input
              type="checkbox"
              checked={formIsRemedial}
              onChange={(e) => setFormIsRemedial(e.target.checked)}
            />
            Remedial Assignment for Slow Learners
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setUpsertSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {editingId ? 'Save changes' : 'Create assignment'}
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* SideSheet: Enhanced Learner Status Configuration with Multiple Performance Levels */}
      <SideSheet
        isOpen={rulesSheetOpen}
        onClose={() => setRulesSheetOpen(false)}
        title="Enhanced Multi-Level Learner Status Configuration"
        subtitle="Configure 2 to 6+ performance bands (Slow, Developing, Proficient, Advanced, Exemplary) for automatic grading classification."
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">
              Scope (Course Offering or Institution Default)
            </label>
            <select
              value={ruleOfferingId}
              onChange={(e) => setRuleOfferingId(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm bg-white"
            >
              <option value="">Institution-wide Default (All Courses)</option>
              {(overview?.lookups?.offerings || []).map((o: any) => (
                <option key={o.id} value={o.id}>
                  {o.course_code} — {o.course_title} ({o.term_name})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#22272B]">
                Performance Levels ({ruleLevels.length} bands)
              </span>
              <Button variant="secondary" onClick={handleAddRuleBand}>
                Add performance band
              </Button>
            </div>

            {ruleLevels.map((lv, idx) => (
              <div key={idx} className="border border-[#D5DBD7] rounded p-2.5 bg-[#F4F6F3] space-y-2 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <input
                    aria-label={`Band ${idx + 1} label`}
                    value={lv.label}
                    onChange={(e) => {
                      const next = [...ruleLevels];
                      next[idx] = { ...next[idx], label: e.target.value };
                      setRuleLevels(next);
                    }}
                    placeholder="Label"
                    className="border border-[#D5DBD7] rounded px-2 py-1 bg-white col-span-2"
                  />
                  <input
                    aria-label={`Band ${idx + 1} grade`}
                    value={lv.grade}
                    onChange={(e) => {
                      const next = [...ruleLevels];
                      next[idx] = { ...next[idx], grade: e.target.value };
                      setRuleLevels(next);
                    }}
                    placeholder="Grade"
                    className="border border-[#D5DBD7] rounded px-2 py-1 bg-white"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 items-center">
                  <input
                    type="number"
                    value={lv.min_pct}
                    onChange={(e) => {
                      const next = [...ruleLevels];
                      next[idx] = { ...next[idx], min_pct: Number(e.target.value) };
                      setRuleLevels(next);
                    }}
                    placeholder="Min %"
                    className="border border-[#D5DBD7] rounded px-2 py-1 bg-white"
                  />
                  <input
                    type="number"
                    value={lv.max_pct}
                    onChange={(e) => {
                      const next = [...ruleLevels];
                      next[idx] = { ...next[idx], max_pct: Number(e.target.value) };
                      setRuleLevels(next);
                    }}
                    placeholder="Max %"
                    className="border border-[#D5DBD7] rounded px-2 py-1 bg-white"
                  />
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={Boolean(lv.needs_remedial)}
                      onChange={(e) => {
                        const next = [...ruleLevels];
                        next[idx] = { ...next[idx], needs_remedial: e.target.checked };
                        setRuleLevels(next);
                      }}
                    />
                    Remedial
                  </label>
                </div>
              </div>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs text-[#22272B]">
            <input
              type="checkbox"
              checked={ruleRemedial}
              onChange={(e) => setRuleRemedial(e.target.checked)}
            />
            Flag Slow Learner band for Remedial Sub-Assignments
          </label>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRulesSheetOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSaveLearnerRule}>
              Save multi-level rules
            </Button>
          </div>
        </div>
      </SideSheet>

      {/* SideSheet: CSV Bulk Import */}
      <SideSheet
        isOpen={Boolean(importEntity)}
        onClose={() => {
          setImportEntity(null);
          setImportResult(null);
        }}
        title="Bulk CSV Import"
        subtitle="Download the CSV template, paste rows, and inspect validation errors."
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            {(['assignments', 'questions', 'submissions'] as const).map((ent) => (
              <Button
                key={ent}
                variant={importEntity === ent ? 'primary' : 'secondary'}
                onClick={() => {
                  setImportEntity(ent);
                  setImportResult(null);
                }}
              >
                {ent}
              </Button>
            ))}
          </div>

          {importEntity && (
            <a
              href={`/api/v1/assignments/${importEntity}/import/template`}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs font-semibold text-[#1E3A5F] underline"
            >
              Download {importEntity} CSV template
            </a>
          )}

          <textarea
            rows={6}
            aria-label="CSV content"
            value={importCsvText}
            onChange={(e) => setImportCsvText(e.target.value)}
            placeholder="Paste CSV rows including header..."
            className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-xs font-mono"
          />

          {importResult && (
            <div className="bg-[#F4F6F3] p-3 rounded border border-[#D5DBD7] text-xs space-y-1">
              <div>
                Imported: <strong>{importResult.ok_rows}</strong> of {importResult.total_rows} rows · Errors:{' '}
                <strong>{importResult.error_rows}</strong>
              </div>
              {importResult.error_rows > 0 && (
                <a
                  href={`/api/v1/assignments/import-jobs/${importResult.import_job_id}/errors`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#B42318] underline font-semibold"
                >
                  Download validation error CSV
                </a>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setImportEntity(null)}>
              Close
            </Button>
            <Button variant="primary" onClick={handleRunCsvImport}>
              Run import
            </Button>
          </div>
        </div>
      </SideSheet>

      {/* SideSheet: Editable Document Template & Print Preview */}
      <SideSheet
        isOpen={templateSheetOpen || Boolean(printPreviewHtml)}
        onClose={() => {
          setTemplateSheetOpen(false);
          setPrintPreviewHtml(null);
        }}
        title={printPreviewHtml ? 'Rendered PDF Document Preview' : 'Editable Print Document Template'}
        subtitle="Customize header and body HTML for Type A, Type B, Type C, and Course File PDF exports."
      >
        {printPreviewHtml ? (
          <div className="space-y-3">
            <div
              className="border border-[#D5DBD7] rounded p-3 bg-white text-xs overflow-auto max-h-[460px]"
              dangerouslySetInnerHTML={{ __html: printPreviewHtml }}
            />
            <div className="flex justify-end">
              <Button variant="primary" onClick={() => setPrintPreviewHtml(null)}>
                Close preview
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">Template Name</label>
              <input
                value={tmplName}
                onChange={(e) => setTmplName(e.target.value)}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">Header HTML</label>
              <textarea
                rows={3}
                value={tmplHeader}
                onChange={(e) => setTmplHeader(e.target.value)}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">Body HTML</label>
              <textarea
                rows={3}
                value={tmplBody}
                onChange={(e) => setTmplBody(e.target.value)}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setTemplateSheetOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={handleSaveTemplate}>
                Save template
              </Button>
            </div>
          </div>
        )}
      </SideSheet>

      {/* Destructive Delete Confirmation Dialog */}
      <Dialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete assignment"
        description={
          deleteTarget
            ? `Permanently delete '${deleteTarget.title}' and its sub-assignments? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete assignment"
        variant="danger"
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
