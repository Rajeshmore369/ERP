'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, Dialog, EmptyState } from '@campus-erp/ui';
import {
  AssignExamAndProctoringTab,
  ResultAnalysisTab,
  AssignmentsAndRemedialTab,
  EditDetailsAndDossierTab,
} from './components/AssignResultsAndDossierTabs';

type OnlineExamTab = 'list' | 'questions' | 'assign' | 'results' | 'assignments' | 'details';

const ALL_EXAM_COLUMNS = [
  { key: 'exam', label: 'Online Exam & Course' },
  { key: 'category', label: 'Category & Scheme' },
  { key: 'paper', label: 'Duration & Marks' },
  { key: 'questions', label: 'Questions & Sets' },
  { key: 'activity', label: 'Assigned & Attempts' },
  { key: 'proctoring', label: 'Proctoring & Results' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: 'Actions' },
];

export default function OnlineExamAdminPage() {
  const [activeTab, setActiveTab] = useState<OnlineExamTab>('list');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Core Datasets
  const [overview, setOverview] = useState<any>(null);
  const [examsRes, setExamsRes] = useState<any>({ data: [], total: 0, page: 1, totalPages: 1 });
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [selectedSetId, setSelectedSetId] = useState<string>('');
  const [selectedExamDetail, setSelectedExamDetail] = useState<any>(null);
  const [paperQuestions, setPaperQuestions] = useState<any[]>([]);
  const [questionBankItems, setQuestionBankItems] = useState<any[]>([]);
  const [assignDashboard, setAssignDashboard] = useState<any>(null);
  const [proctorEvents, setProctorEvents] = useState<any[]>([]);
  const [resultAnalysis, setResultAnalysis] = useState<any>(null);
  const [assignmentsList, setAssignmentsList] = useState<any[]>([]);
  const [examDossier, setExamDossier] = useState<any>(null);
  const [settingsBundle, setSettingsBundle] = useState<any>(null);

  // Exam List Filters, Sort, Pagination & Column Chooser
  const [deptFilter, setDeptFilter] = useState('all');
  const [termFilter, setTermFilter] = useState('all');
  const [courseFilter, setCourseFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [proctoringFilter, setProctoringFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('id');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [visibleCols, setVisibleCols] = useState<string[]>(ALL_EXAM_COLUMNS.map((c) => c.key));
  const [showColChooser, setShowColChooser] = useState(false);

  // Create Exam SideSheet
  const [createSheetOpen, setCreateSheetOpen] = useState(false);
  const [newExamName, setNewExamName] = useState('');
  const [newOfferingId, setNewOfferingId] = useState('');
  const [newCategory, setNewCategory] = useState('quiz');
  const [newScheme, setNewScheme] = useState('regular');
  const [newDuration, setNewDuration] = useState('45');
  const [newMaxMarks, setNewMaxMarks] = useState('20.00');
  const [newPassMarks, setNewPassMarks] = useState('8.00');
  const [newProctoring, setNewProctoring] = useState(true);
  const [newShowResult, setNewShowResult] = useState(true);

  // Delete Exam Confirmation Dialog
  const [deleteExamTarget, setDeleteExamTarget] = useState<any>(null);

  // Create / Edit Objective Question SideSheet
  const [questionSheetOpen, setQuestionSheetOpen] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qType, setQType] = useState<'mcq_single' | 'mcq_multi' | 'true_false' | 'one_word'>('mcq_single');
  const [qBody, setQBody] = useState('');
  const [qOptA, setQOptA] = useState('');
  const [qOptB, setQOptB] = useState('');
  const [qOptC, setQOptC] = useState('');
  const [qOptD, setQOptD] = useState('');
  const [qSingleCorrect, setQSingleCorrect] = useState('A');
  const [qMultiCorrect, setQMultiCorrect] = useState<string[]>(['A', 'B']);
  const [qTfCorrect, setQTfCorrect] = useState<'true' | 'false'>('true');
  const [qOneWordAnswer, setQOneWordAnswer] = useState('');
  const [qMarks, setQMarks] = useState('2.00');
  const [qCoId, setQCoId] = useState('');
  const [qPiId, setQPiId] = useState('');
  const [qBloom, setQBloom] = useState('2');
  const [qShuffleAnswers, setQShuffleAnswers] = useState(true);
  const [qExplanation, setQExplanation] = useState('');

  // Bulk Question Update Controls
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [bulkMarks, setBulkMarks] = useState('');
  const [bulkCoId, setBulkCoId] = useState('');
  const [bulkBloom, setBulkBloom] = useState('');
  const [bulkPiId, setBulkPiId] = useState('');
  const [bulkTargetSetId, setBulkTargetSetId] = useState('');
  const [newSetLabel, setNewSetLabel] = useState('');

  // Question Bank Picker, Paper Preview, Bloom's Master, and CSV Import SideSheets
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const [bankSearch, setBankSearch] = useState('');
  const [bankPickedIds, setBankPickedIds] = useState<string[]>([]);
  const [previewData, setPreviewData] = useState<any>(null);
  const [previewShowAnswers, setPreviewShowAnswers] = useState(true);
  const [bloomSheetOpen, setBloomSheetOpen] = useState(false);
  const [bloomEditCode, setBloomEditCode] = useState('1');
  const [bloomEditLabel, setBloomEditLabel] = useState('L1: Remember');
  const [bloomEditActive, setBloomEditActive] = useState(true);

  const [importMode, setImportMode] = useState<'questions' | 'assignments' | null>(null);
  const [importCsvText, setImportCsvText] = useState('');
  const [importResult, setImportResult] = useState<any>(null);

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
    if (categoryFilter !== 'all') p.set('category', categoryFilter);
    if (statusFilter !== 'all') p.set('status', statusFilter);
    if (proctoringFilter !== 'all') p.set('proctoring', proctoringFilter);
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
    categoryFilter,
    statusFilter,
    proctoringFilter,
    searchQuery,
    sortBy,
    sortDir,
    page,
  ]);

  const loadSelectedExamContext = useCallback(async (examId: string, preferredSetId?: string) => {
    if (!examId) return;
    const [detail, dash, ra, dossier] = await Promise.all([
      fetchJson(`/api/v1/online-exam/exams/${examId}`),
      fetchJson(`/api/v1/online-exam/exams/${examId}/assign-dashboard`),
      fetchJson(`/api/v1/online-exam/result-analysis?exam_id=${examId}`),
      fetchJson(`/api/v1/online-exam/exams/${examId}/details`),
    ]);
    setSelectedExamDetail(detail);
    setAssignDashboard(dash);
    setResultAnalysis(ra);
    setExamDossier(dossier);

    const activeSet =
      (preferredSetId && (detail.paper_sets || []).find((s: any) => String(s.id) === String(preferredSetId))?.id) ||
      detail.paper_sets?.[0]?.id ||
      '';
    setSelectedSetId(activeSet);

    if (activeSet) {
      const pq = await fetchJson(`/api/v1/online-exam/paper-questions?set_id=${activeSet}&limit=100`);
      setPaperQuestions(pq?.data || []);
    } else {
      setPaperQuestions([]);
    }
  }, []);

  const loadWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const qs = buildFilterQs();

      const [ov, exList, qbList, asgnList, procList, setsInfo] = await Promise.all([
        fetchJson(`/api/v1/online-exam/overview?${qs}`),
        fetchJson(`/api/v1/online-exam/exams?${qs}`),
        fetchJson(`/api/v1/online-exam/questions?limit=50`),
        fetchJson(`/api/v1/online-exam/exam-assignments?limit=50`),
        fetchJson(`/api/v1/online-exam/proctor-events?limit=25`),
        fetchJson('/api/v1/online-exam/settings'),
      ]);

      setOverview(ov);
      setExamsRes(exList || { data: [], total: 0, page: 1, totalPages: 1 });
      setQuestionBankItems(qbList?.data || []);
      setAssignmentsList(asgnList?.data || []);
      setProctorEvents(procList?.data || []);
      setSettingsBundle(setsInfo);

      if (!newOfferingId && ov?.lookups?.offerings?.[0]?.id) {
        setNewOfferingId(ov.lookups.offerings[0].id);
      }

      const targetExamId =
        (selectedExamId && (exList?.data || []).some((e: any) => String(e.id) === String(selectedExamId))
          ? selectedExamId
          : exList?.data?.[0]?.id) || '';
      if (targetExamId) {
        setSelectedExamId(targetExamId);
        await loadSelectedExamContext(targetExamId, selectedSetId || undefined);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load Online Exams workspace.');
    } finally {
      setLoading(false);
    }
  }, [buildFilterQs, newOfferingId, selectedExamId, selectedSetId, loadSelectedExamContext]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleSelectExam = async (examId: string) => {
    setSelectedExamId(examId);
    setSelectedQuestionIds([]);
    try {
      await loadSelectedExamContext(examId);
    } catch (err: any) {
      setError(err.message || 'Failed to load exam details');
    }
  };

  const handleSelectSet = async (setId: string) => {
    setSelectedSetId(setId);
    setSelectedQuestionIds([]);
    try {
      const pq = await fetchJson(`/api/v1/online-exam/paper-questions?set_id=${setId}&limit=100`);
      setPaperQuestions(pq?.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load question set');
    }
  };

  const downloadCsvFromEndpoint = async (url: string, filename: string) => {
    try {
      const res = await fetchJson(url);
      if (res?.csv && typeof window !== 'undefined') {
        const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        link.click();
        setSuccessMsg(`Exported ${res.total ?? 0} rows to ${filename}.`);
      }
    } catch (err: any) {
      setError(err.message || 'CSV export failed');
    }
  };

  const handlePrintPdf = async (printType: 'question_paper' | 'result_analysis' | 'exam_details', examId?: string) => {
    const res = await apiAction(
      '/api/v1/online-exam/print',
      'POST',
      {
        print_type: printType,
        exam_id: examId || selectedExamId || undefined,
        set_id: selectedSetId || undefined,
        include_answer_key: previewShowAnswers,
        include_obe_tags: true,
      },
      `Generated ${printType.replace(/_/g, ' ')} PDF from editable document_template.`
    );
    if (res?.pdf_base64 && typeof window !== 'undefined') {
      const bin = atob(res.pdf_base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `online_exam_${printType}_${examId || selectedExamId || 'report'}.pdf`;
      link.click();
    }
  };

  const openAddQuestionSheet = (presetType: 'mcq_single' | 'mcq_multi' | 'true_false' | 'one_word') => {
    setEditingQuestionId(null);
    setQType(presetType);
    setQBody('');
    setQOptA('');
    setQOptB('');
    setQOptC('');
    setQOptD('');
    setQSingleCorrect('A');
    setQMultiCorrect(['A', 'B']);
    setQTfCorrect('true');
    setQOneWordAnswer('');
    setQMarks('2.00');
    setQCoId(overview?.lookups?.course_outcomes?.[0]?.id || '');
    setQPiId(overview?.lookups?.performance_indicators?.[0]?.id || '');
    setQBloom('2');
    setQShuffleAnswers(true);
    setQExplanation('');
    setQuestionSheetOpen(true);
  };

  const openEditQuestionSheet = (q: any) => {
    setEditingQuestionId(q.question_id || q.id);
    const t = (['mcq_single', 'mcq_multi', 'true_false', 'one_word'].includes(q.qtype)
      ? q.qtype
      : 'mcq_single') as 'mcq_single' | 'mcq_multi' | 'true_false' | 'one_word';
    setQType(t);
    setQBody(q.body || '');
    const opts = Array.isArray(q.options) ? q.options : [];
    setQOptA(opts[0]?.text || '');
    setQOptB(opts[1]?.text || '');
    setQOptC(opts[2]?.text || '');
    setQOptD(opts[3]?.text || '');
    if (t === 'mcq_single') setQSingleCorrect(String(q.answer_key?.correct || 'A'));
    if (t === 'mcq_multi') {
      setQMultiCorrect(Array.isArray(q.answer_key?.correct) ? q.answer_key.correct : ['A', 'B']);
    }
    if (t === 'true_false') setQTfCorrect(q.answer_key?.correct === false ? 'false' : 'true');
    if (t === 'one_word') setQOneWordAnswer(String(q.answer_key?.text || q.answer_key?.correct || ''));
    setQMarks(String(q.marks || q.default_marks || '2.00'));
    setQCoId(q.co_id || '');
    setQPiId(q.pi_id || '');
    setQBloom(String(q.bloom_level || '2'));
    setQShuffleAnswers(Boolean(q.shuffle_answers));
    setQExplanation(q.explanation || '');
    setQuestionSheetOpen(true);
  };

  const submitQuestionForm = async (e: React.FormEvent) => {
    e.preventDefault();
    let options: any = null;
    let answer_key: any = { shuffle_answers: qShuffleAnswers };

    if (qType === 'mcq_single' || qType === 'mcq_multi') {
      options = [
        { key: 'A', text: qOptA },
        { key: 'B', text: qOptB },
        ...(qOptC.trim() ? [{ key: 'C', text: qOptC }] : []),
        ...(qOptD.trim() ? [{ key: 'D', text: qOptD }] : []),
      ];
      answer_key.correct = qType === 'mcq_single' ? qSingleCorrect : qMultiCorrect;
    } else if (qType === 'true_false') {
      options = [
        { key: 'true', text: 'True' },
        { key: 'false', text: 'False' },
      ];
      answer_key.correct = qTfCorrect === 'true';
    } else if (qType === 'one_word') {
      answer_key.text = qOneWordAnswer.trim();
    }

    const payload = {
      exam_id: selectedExamId || undefined,
      set_id: selectedSetId || undefined,
      course_id: selectedExamDetail?.course_id || overview?.lookups?.courses?.[0]?.id,
      qtype: qType,
      body: qBody,
      options,
      answer_key,
      shuffle_answers: qShuffleAnswers,
      default_marks: qMarks,
      paper_marks: qMarks,
      co_id: qCoId || null,
      pi_id: qPiId || null,
      bloom_level: qBloom ? Number(qBloom) : null,
      explanation: qExplanation || null,
    };

    if (editingQuestionId) {
      await apiAction(`/api/v1/online-exam/questions/${editingQuestionId}`, 'PUT', payload, 'Updated question.');
      if (selectedSetId) {
        await apiAction(
          `/api/v1/online-exam/paper-questions/${selectedSetId}/${editingQuestionId}`,
          'PUT',
          { marks: qMarks }
        );
      }
    } else {
      await apiAction('/api/v1/online-exam/questions', 'POST', payload, 'Added objective question to online exam.');
    }
    setQuestionSheetOpen(false);
    await loadWorkspace();
  };

  const activeBloomOptions = (overview?.bloom_master || []).filter((b: any) => b.is_active !== false);
  const kpis = overview?.kpis || {};
  const lookups = overview?.lookups || {};

  return (
    <div className="space-y-6">
      <PageHeader
        title="Online exams"
        purpose="Create, copy, and assign objective online exams with live proctoring logs, auto-scored submissions, question-wise & learner-level analysis, and remedial assignments."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setImportResult(null);
                setImportCsvText('');
                setImportMode('questions');
              }}
            >
              Bulk import questions
            </Button>
            <Button onClick={() => setCreateSheetOpen(true)}>Create online exam</Button>
          </div>
        }
      />

      {error && (
        <div role="alert" className="rounded-md border border-[#B42318] bg-[#FCE9E7] px-4 py-3 text-xs text-[#B42318]">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="rounded-md border border-[#1F7A4D] bg-[#E5F3EB] px-4 py-3 text-xs text-[#1F7A4D]">
          {successMsg}
        </div>
      )}

      {/* Sub-module Navigation Tabs */}
      <nav aria-label="Online exam workspaces" className="flex flex-wrap gap-2 border-b border-[#D5DBD7] pb-2">
        {[
          { id: 'list', label: 'Exam list & overview' },
          { id: 'questions', label: 'Exam questions & sets' },
          { id: 'assign', label: 'Assign exam & proctoring' },
          { id: 'results', label: 'Result analysis' },
          { id: 'assignments', label: 'Assignments & remedial' },
          { id: 'details', label: 'Edit details & dossier' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as OnlineExamTab)}
            className={`rounded-md px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
              activeTab === tab.id
                ? 'bg-[#1E3A5F] text-white'
                : 'bg-white text-[#22272B] border border-[#D5DBD7] hover:bg-[#E6ECF3]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* ===================================================================== */}
      {/* TAB 1: EXAM LIST & OVERVIEW                                           */}
      {/* ===================================================================== */}
      {activeTab === 'list' && (
        <div data-testid="online-exam-list-panel" className="space-y-6">
          {/* Online Exam Overview KPIs */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
              <div className="text-xs text-[#5D676E]">Total online exams</div>
              <div className="mt-1 text-2xl font-bold text-[#1E3A5F]">{kpis.total_online_exams ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
              <div className="text-xs text-[#5D676E]">Live / Published</div>
              <div className="mt-1 text-2xl font-bold text-[#1F7A4D]">{kpis.active_published_exams ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
              <div className="text-xs text-[#5D676E]">Proctored exams</div>
              <div className="mt-1 text-2xl font-bold text-[#22272B]">{kpis.proctored_exams ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
              <div className="text-xs text-[#5D676E]">Assignments</div>
              <div className="mt-1 text-2xl font-bold text-[#1E3A5F]">{kpis.total_assignments ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
              <div className="text-xs text-[#5D676E]">Completed attempts</div>
              <div className="mt-1 text-2xl font-bold text-[#1F7A4D]">{kpis.completed_attempts ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
              <div className="text-xs text-[#5D676E]">Proctor logs</div>
              <div className="mt-1 text-2xl font-bold text-[#E3A21A]">{kpis.total_proctor_events ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
              <div className="text-xs text-[#5D676E]">Pass rate</div>
              <div className="mt-1 text-2xl font-bold text-[#1F7A4D]">{kpis.pass_rate_pct ?? '0.00'}%</div>
            </div>
          </section>

          {/* Online Exam Filter Bar */}
          <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-7 text-xs">
              <input
                type="search"
                aria-label="Search online exams"
                placeholder="Search exam, course code..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                className="rounded border border-[#D5DBD7] px-2.5 py-2 sm:col-span-2"
              />
              <select
                aria-label="Filter by department"
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2 py-2"
              >
                <option value="all">All departments</option>
                {(lookups.departments || []).map((d: any) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by term"
                value={termFilter}
                onChange={(e) => setTermFilter(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2 py-2"
              >
                <option value="all">All semesters</option>
                {(lookups.terms || []).map((t: any) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.academic_year_label})
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2 py-2"
              >
                <option value="all">All categories</option>
                <option value="quiz">Quiz</option>
                <option value="internal">Internal</option>
                <option value="end_term">End term</option>
                <option value="assignment">Assignment / Remedial</option>
                <option value="practical">Practical</option>
              </select>
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2 py-2"
              >
                <option value="all">All statuses</option>
                <option value="draft">Draft</option>
                <option value="scheduled">Scheduled</option>
                <option value="live">Live</option>
                <option value="published">Published</option>
                <option value="locked">Locked</option>
              </select>
              <select
                aria-label="Filter by proctoring"
                value={proctoringFilter}
                onChange={(e) => setProctoringFilter(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2 py-2"
              >
                <option value="all">All proctoring</option>
                <option value="true">Proctored only</option>
                <option value="false">Non-proctored</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="quiet" onClick={() => setShowColChooser((s) => !s)}>
                  Columns ({visibleCols.length})
                </Button>
                <Button
                  variant="quiet"
                  onClick={() =>
                    apiAction(
                      '/api/v1/online-exam/screen-preferences',
                      'PUT',
                      {
                        screen: 'online_exam.exams',
                        columns: visibleCols,
                        filters: { deptFilter, termFilter, categoryFilter, statusFilter },
                      },
                      'Saved filter & column preferences.'
                    )
                  }
                >
                  Save filters
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() =>
                    downloadCsvFromEndpoint(
                      `/api/v1/online-exam/exams/export?${buildFilterQs()}`,
                      'online_exams_register.csv'
                    )
                  }
                >
                  Export CSV
                </Button>
                <Button variant="secondary" onClick={() => handlePrintPdf('question_paper')}>
                  Print question paper PDF
                </Button>
              </div>
            </div>

            {showColChooser && (
              <div className="flex flex-wrap gap-3 rounded border border-[#D5DBD7] bg-[#F4F6F3] p-2.5 text-xs">
                {ALL_EXAM_COLUMNS.map((col) => (
                  <label key={col.key} className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={visibleCols.includes(col.key)}
                      onChange={(e) =>
                        setVisibleCols((prev) =>
                          e.target.checked ? [...prev, col.key] : prev.filter((k) => k !== col.key)
                        )
                      }
                    />
                    {col.label}
                  </label>
                ))}
              </div>
            )}
          </section>

          {/* Online Exams Data Table */}
          <section className="rounded-lg border border-[#D5DBD7] bg-white shadow-sm overflow-hidden">
            {loading && examsRes.data.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">Loading online exams...</div>
            ) : examsRes.data.length === 0 ? (
              <EmptyState
                title="No online exams match your filters"
                description="Create a new online exam or adjust the filter bar above to get started."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] leading-[18px]">
                  <thead className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                    <tr>
                      {visibleCols.includes('exam') && <th className="px-4 py-3">Online Exam &amp; Course</th>}
                      {visibleCols.includes('category') && <th className="px-3 py-3">Category</th>}
                      {visibleCols.includes('paper') && <th className="px-3 py-3">Duration &amp; Marks</th>}
                      {visibleCols.includes('questions') && <th className="px-3 py-3">Questions &amp; Sets</th>}
                      {visibleCols.includes('activity') && <th className="px-3 py-3">Assigned / Completed</th>}
                      {visibleCols.includes('proctoring') && <th className="px-3 py-3">Proctoring</th>}
                      {visibleCols.includes('status') && <th className="px-3 py-3">Status</th>}
                      {visibleCols.includes('actions') && <th className="px-4 py-3">Manage Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DBD7]">
                    {examsRes.data.map((ex: any) => (
                      <tr key={ex.id} className="hover:bg-[#F4F6F3]/60">
                        {visibleCols.includes('exam') && (
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#22272B]">{ex.name}</div>
                            <div className="text-xs text-[#5D676E]">
                              {ex.course_code ? `${ex.course_code} — ${ex.course_title}` : 'Unlinked course'} ·{' '}
                              {ex.term_name}
                            </div>
                          </td>
                        )}
                        {visibleCols.includes('category') && (
                          <td className="px-3 py-3 text-xs capitalize">
                            {ex.category} · {ex.scheme}
                          </td>
                        )}
                        {visibleCols.includes('paper') && (
                          <td className="px-3 py-3 text-xs">
                            <div>{ex.duration_min ?? 45} mins</div>
                            <div className="text-[#5D676E]">
                              Max {ex.max_marks ?? '0.00'} (Pass {ex.pass_marks ?? '—'})
                            </div>
                          </td>
                        )}
                        {visibleCols.includes('questions') && (
                          <td className="px-3 py-3 text-xs">
                            <div>
                              <strong>{ex.question_count ?? 0}</strong> questions ({ex.allocated_marks ?? '0.00'}M)
                            </div>
                            <div className="text-[#5D676E]">{ex.sets_count ?? 1} set(s)</div>
                          </td>
                        )}
                        {visibleCols.includes('activity') && (
                          <td className="px-3 py-3 text-xs">
                            <div>{ex.assignments_count ?? 0} assignment rules</div>
                            <div className="text-[#1F7A4D]">
                              {ex.completed_attempts_count ?? 0} / {ex.attempts_count ?? 0} completed
                            </div>
                          </td>
                        )}
                        {visibleCols.includes('proctoring') && (
                          <td className="px-3 py-3 text-xs">
                            <Badge variant={ex.proctoring ? 'info' : 'neutral'}>
                              {ex.proctoring ? `Proctored (${ex.proctor_events_count ?? 0})` : 'Off'}
                            </Badge>
                          </td>
                        )}
                        {visibleCols.includes('status') && (
                          <td className="px-3 py-3">
                            <Badge
                              variant={
                                ex.status === 'published' || ex.status === 'live'
                                  ? 'success'
                                  : ex.status === 'draft'
                                  ? 'attention'
                                  : 'neutral'
                              }
                            >
                              {ex.status}
                            </Badge>
                          </td>
                        )}
                        {visibleCols.includes('actions') && (
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              <Button
                                variant="secondary"
                                onClick={async () => {
                                  await handleSelectExam(ex.id);
                                  setActiveTab('questions');
                                }}
                              >
                                Questions
                              </Button>
                              <Button
                                variant="secondary"
                                onClick={async () => {
                                  await handleSelectExam(ex.id);
                                  setActiveTab('assign');
                                }}
                              >
                                Assign
                              </Button>
                              <Button
                                variant="quiet"
                                onClick={async () => {
                                  await handleSelectExam(ex.id);
                                  setActiveTab('results');
                                }}
                              >
                                Analysis
                              </Button>
                              <Button
                                variant="quiet"
                                onClick={async () => {
                                  await apiAction(
                                    `/api/v1/online-exam/exams/${ex.id}/copy`,
                                    'POST',
                                    {},
                                    `Copied '${ex.name}' into a new draft online exam.`
                                  );
                                  await loadWorkspace();
                                }}
                              >
                                Copy
                              </Button>
                              {ex.status === 'draft' && (ex.question_count ?? 0) > 0 && (
                                <Button
                                  variant="quiet"
                                  onClick={async () => {
                                    await apiAction(
                                      `/api/v1/online-exam/exams/${ex.id}/status`,
                                      'POST',
                                      { status: 'published' },
                                      `Published '${ex.name}'.`
                                    );
                                    await loadWorkspace();
                                  }}
                                >
                                  Publish
                                </Button>
                              )}
                              <Button variant="quiet" onClick={() => setDeleteExamTarget(ex)}>
                                Delete
                              </Button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: EXAM - QUESTIONS & QUESTION SETS (All 18 Feature Points)       */}
      {/* ===================================================================== */}
      {activeTab === 'questions' && (
        <div data-testid="online-exam-questions-panel" className="space-y-5">
          {/* Exam & Question Set Header + Quick Add Objective Questions */}
          <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[240px]">
                  <label htmlFor="oe-q-exam-select" className="block text-xs font-medium text-[#5D676E] mb-1">
                    Online exam
                  </label>
                  <select
                    id="oe-q-exam-select"
                    value={selectedExamId}
                    onChange={(e) => handleSelectExam(e.target.value)}
                    className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                  >
                    {examsRes.data.map((ex: any) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.course_code ? `${ex.course_code} — ` : ''}
                        {ex.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="oe-q-set-select" className="block text-xs font-medium text-[#5D676E] mb-1">
                    Question set
                  </label>
                  <select
                    id="oe-q-set-select"
                    value={selectedSetId}
                    onChange={(e) => handleSelectSet(e.target.value)}
                    className="rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                  >
                    {(selectedExamDetail?.paper_sets || []).map((ps: any) => (
                      <option key={ps.id} value={ps.id}>
                        Set {ps.label} ({ps.question_count} Qs · {ps.allocated_marks ?? '0.00'}M)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    aria-label="New question set label"
                    placeholder="Set B / C"
                    value={newSetLabel}
                    onChange={(e) => setNewSetLabel(e.target.value)}
                    className="w-24 rounded border border-[#D5DBD7] px-2.5 py-2 text-xs"
                  />
                  <Button
                    variant="secondary"
                    disabled={!selectedExamId || !newSetLabel.trim()}
                    onClick={async () => {
                      await apiAction(
                        `/api/v1/online-exam/exams/${selectedExamId}/sets`,
                        'POST',
                        {
                          label: newSetLabel.trim(),
                          source_set_id: selectedSetId || undefined,
                          shuffle_from_source: true,
                        },
                        `Created Set ${newSetLabel.trim()}.`
                      );
                      setNewSetLabel('');
                      await loadWorkspace();
                    }}
                  >
                    Add set
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => setBloomSheetOpen(true)}>
                  Bloom&apos;s level master
                </Button>
                <Button variant="secondary" onClick={() => setBankPickerOpen(true)}>
                  Pick from Question Bank
                </Button>
                <Button
                  variant="secondary"
                  disabled={!selectedExamId}
                  onClick={async () => {
                    const prev = await fetchJson(
                      `/api/v1/online-exam/exams/${selectedExamId}/preview${
                        selectedSetId ? `?set_id=${selectedSetId}` : ''
                      }`
                    );
                    setPreviewData(prev);
                  }}
                >
                  Preview question paper
                </Button>
              </div>
            </div>

            {/* 4 Objective Question Creation Buttons + Import */}
            <div className="flex flex-wrap items-center gap-2 border-t border-[#D5DBD7] pt-3">
              <Button onClick={() => openAddQuestionSheet('mcq_single')}>+ Single correct question</Button>
              <Button variant="secondary" onClick={() => openAddQuestionSheet('mcq_multi')}>
                + Multiple correct question
              </Button>
              <Button variant="secondary" onClick={() => openAddQuestionSheet('true_false')}>
                + True / False question
              </Button>
              <Button variant="secondary" onClick={() => openAddQuestionSheet('one_word')}>
                + One word question
              </Button>
              <Button
                variant="quiet"
                onClick={() => {
                  setImportResult(null);
                  setImportCsvText('');
                  setImportMode('questions');
                }}
              >
                Import questions CSV
              </Button>
            </div>
          </section>

          {/* Bulk OBE, Marks, Shuffle Answers, Set Transfer & Bulk Delete Bar */}
          {selectedQuestionIds.length > 0 && (
            <section className="rounded-lg border border-[#1E3A5F] bg-[#E6ECF3] p-3.5 text-xs space-y-2.5">
              <div className="font-semibold text-[#1E3A5F]">
                Bulk update {selectedQuestionIds.length} selected question(s): Marks, CO, Bloom&apos;s Level, PI, Set, Shuffle, or Delete
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  aria-label="Bulk update marks"
                  placeholder="Marks (e.g. 2.50)"
                  value={bulkMarks}
                  onChange={(e) => setBulkMarks(e.target.value)}
                  className="w-28 rounded border border-[#D5DBD7] bg-white px-2 py-1.5"
                />
                <select
                  aria-label="Bulk update Course Outcome"
                  value={bulkCoId}
                  onChange={(e) => setBulkCoId(e.target.value)}
                  className="rounded border border-[#D5DBD7] bg-white px-2 py-1.5"
                >
                  <option value="">-- Update CO --</option>
                  {(lookups.course_outcomes || []).map((co: any) => (
                    <option key={co.id} value={co.id}>
                      {co.code}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Bulk update Bloom's Level"
                  value={bulkBloom}
                  onChange={(e) => setBulkBloom(e.target.value)}
                  className="rounded border border-[#D5DBD7] bg-white px-2 py-1.5"
                >
                  <option value="">-- Update Bloom&apos;s --</option>
                  {activeBloomOptions.map((b: any) => (
                    <option key={b.code} value={b.level}>
                      {b.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Bulk update Performance Indicator"
                  value={bulkPiId}
                  onChange={(e) => setBulkPiId(e.target.value)}
                  className="rounded border border-[#D5DBD7] bg-white px-2 py-1.5"
                >
                  <option value="">-- Update PI --</option>
                  {(lookups.performance_indicators || []).map((pi: any) => (
                    <option key={pi.id} value={pi.id}>
                      PI {pi.code}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Move to question set"
                  value={bulkTargetSetId}
                  onChange={(e) => setBulkTargetSetId(e.target.value)}
                  className="rounded border border-[#D5DBD7] bg-white px-2 py-1.5"
                >
                  <option value="">-- Move to Set --</option>
                  {(selectedExamDetail?.paper_sets || []).map((ps: any) => (
                    <option key={ps.id} value={ps.id}>
                      Set {ps.label}
                    </option>
                  ))}
                </select>
                <Button
                  onClick={async () => {
                    await apiAction(
                      '/api/v1/online-exam/questions/bulk-update',
                      'POST',
                      {
                        question_ids: selectedQuestionIds,
                        set_id: selectedSetId || undefined,
                        ...(bulkMarks ? { marks: bulkMarks } : {}),
                        ...(bulkCoId ? { co_id: bulkCoId } : {}),
                        ...(bulkBloom ? { bloom_level: Number(bulkBloom) } : {}),
                        ...(bulkPiId ? { pi_id: bulkPiId } : {}),
                        ...(bulkTargetSetId ? { target_set_id: bulkTargetSetId } : {}),
                      },
                      `Updated ${selectedQuestionIds.length} question(s).`
                    );
                    setSelectedQuestionIds([]);
                    await loadWorkspace();
                  }}
                >
                  Apply updates
                </Button>
                <Button
                  variant="secondary"
                  onClick={async () => {
                    await apiAction(
                      '/api/v1/online-exam/questions/bulk-update',
                      'POST',
                      { question_ids: selectedQuestionIds, shuffle_answers: true },
                      'Enabled answer shuffling on selected questions.'
                    );
                    await loadWorkspace();
                  }}
                >
                  Enable shuffle answers
                </Button>
                <Button
                  variant="quiet"
                  onClick={async () => {
                    if (!selectedSetId) return;
                    await apiAction(
                      '/api/v1/online-exam/paper-questions/bulk-delete',
                      'POST',
                      { set_id: selectedSetId, question_ids: selectedQuestionIds },
                      `Removed ${selectedQuestionIds.length} question(s) from set.`
                    );
                    setSelectedQuestionIds([]);
                    await loadWorkspace();
                  }}
                >
                  Bulk remove from set
                </Button>
              </div>
            </section>
          )}

          {/* Paper Questions Table */}
          <section className="rounded-lg border border-[#D5DBD7] bg-white shadow-sm overflow-hidden">
            {paperQuestions.length === 0 ? (
              <EmptyState
                title="No questions in this set yet"
                description="Add Single Correct, Multiple Correct, True/False, or One Word questions, import via CSV, or pick from the Question Bank."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] leading-[18px]">
                  <thead className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                    <tr>
                      <th className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          aria-label="Select all exam questions"
                          checked={
                            paperQuestions.length > 0 && selectedQuestionIds.length === paperQuestions.length
                          }
                          onChange={(e) =>
                            setSelectedQuestionIds(
                              e.target.checked ? paperQuestions.map((q: any) => String(q.question_id)) : []
                            )
                          }
                        />
                      </th>
                      <th className="px-3 py-2.5">Q#</th>
                      <th className="px-3 py-2.5">Question &amp; Type</th>
                      <th className="px-3 py-2.5">OBE Tags (CO · PI · Bloom)</th>
                      <th className="px-3 py-2.5">Marks</th>
                      <th className="px-3 py-2.5">Shuffle Answers</th>
                      <th className="px-3 py-2.5">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DBD7]">
                    {paperQuestions.map((pq: any) => (
                      <tr key={pq.question_id} className="hover:bg-[#F4F6F3]/60">
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            aria-label={`Select Q${pq.seq}`}
                            checked={selectedQuestionIds.includes(String(pq.question_id))}
                            onChange={(e) =>
                              setSelectedQuestionIds((prev) =>
                                e.target.checked
                                  ? [...prev, String(pq.question_id)]
                                  : prev.filter((id) => id !== String(pq.question_id))
                              )
                            }
                          />
                        </td>
                        <td className="px-3 py-2.5 font-semibold">Q{pq.seq}</td>
                        <td className="px-3 py-2.5 max-w-md">
                          <div className="font-medium text-[#22272B]">{pq.body}</div>
                          <div className="mt-0.5 text-xs text-[#5D676E]">{pq.qtype}</div>
                        </td>
                        <td className="px-3 py-2.5 text-xs">
                          <div className="flex flex-wrap gap-1">
                            <Badge variant="info">{pq.co_code || 'No CO'}</Badge>
                            {pq.pi_code && <Badge variant="neutral">PI {pq.pi_code}</Badge>}
                            <Badge variant="neutral">{pq.bloom_label || 'No Bloom'}</Badge>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-[#1E3A5F]">{pq.marks} M</td>
                        <td className="px-3 py-2.5 text-xs">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiAction(
                                '/api/v1/online-exam/questions/bulk-update',
                                'POST',
                                {
                                  question_ids: [pq.question_id],
                                  shuffle_answers: !pq.shuffle_answers,
                                },
                                `Toggled answer shuffling for Q${pq.seq}.`
                              );
                              await loadWorkspace();
                            }}
                            className="underline text-[#1E3A5F]"
                          >
                            {pq.shuffle_answers ? 'Shuffled (On)' : 'Fixed (Off)'}
                          </button>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            <Button variant="quiet" onClick={() => openEditQuestionSheet(pq)}>
                              Edit
                            </Button>
                            <Button
                              variant="quiet"
                              onClick={async () => {
                                await apiAction(
                                  `/api/v1/online-exam/questions/${pq.question_id}/copy`,
                                  'POST',
                                  { attach_to_set_id: selectedSetId || undefined, marks: pq.marks },
                                  `Copied Q${pq.seq} into set.`
                                );
                                await loadWorkspace();
                              }}
                            >
                              Copy
                            </Button>
                            <Button
                              variant="quiet"
                              onClick={async () => {
                                await apiAction(
                                  `/api/v1/online-exam/paper-questions/${pq.set_id}/${pq.question_id}`,
                                  'DELETE',
                                  undefined,
                                  `Removed Q${pq.seq} from set.`
                                );
                                await loadWorkspace();
                              }}
                            >
                              Remove
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: ASSIGN EXAM & PROCTORING                                       */}
      {/* ===================================================================== */}
      {activeTab === 'assign' && (
        <AssignExamAndProctoringTab
          exams={examsRes.data}
          selectedExamId={selectedExamId}
          onSelectExam={handleSelectExam}
          assignDashboard={assignDashboard}
          proctorEvents={proctorEvents}
          lookups={lookups}
          onAssignExam={async (payload) => {
            await apiAction('/api/v1/online-exam/exam-assignments', 'POST', payload, 'Assigned online exam.');
            await loadWorkspace();
          }}
          onSearchDashboard={async (search, status, sectionId) => {
            if (!selectedExamId) return;
            const p = new URLSearchParams();
            if (search.trim()) p.set('search', search.trim());
            if (status !== 'all') p.set('attempt_status', status);
            if (sectionId !== 'all') p.set('section_id', sectionId);
            const dash = await fetchJson(`/api/v1/online-exam/exams/${selectedExamId}/assign-dashboard?${p.toString()}`);
            setAssignDashboard(dash);
          }}
          onToggleProctoring={async (examId, enabled, config) => {
            const cur = examsRes.data.find((e: any) => String(e.id) === String(examId));
            await apiAction(
              `/api/v1/online-exam/exams/${examId}`,
              'PUT',
              {
                name: cur?.name || 'Online Exam',
                offering_id: cur?.offering_id || lookups?.offerings?.[0]?.id,
                proctoring: enabled,
                settings: { proctoring_config: config },
              },
              `Updated proctoring settings (${enabled ? 'Enabled' : 'Disabled'}).`
            );
            await loadWorkspace();
          }}
          onOpenPreview={async (examId) => {
            const prev = await fetchJson(`/api/v1/online-exam/exams/${examId}/preview`);
            setPreviewData(prev);
          }}
          onOpenAssignmentImport={() => {
            setImportResult(null);
            setImportCsvText('');
            setImportMode('assignments');
          }}
          onExportAssignments={() =>
            downloadCsvFromEndpoint('/api/v1/online-exam/exam-assignments/export', 'online_exam_assignments.csv')
          }
          onExportProctorEvents={() =>
            downloadCsvFromEndpoint('/api/v1/online-exam/proctor-events/export', 'online_exam_proctor_events.csv')
          }
        />
      )}

      {/* ===================================================================== */}
      {/* TAB 4: RESULT ANALYSIS                                                */}
      {/* ===================================================================== */}
      {activeTab === 'results' && (
        <ResultAnalysisTab
          exams={examsRes.data}
          selectedExamId={selectedExamId}
          onSelectExam={handleSelectExam}
          resultAnalysis={resultAnalysis}
          onSaveLearnerRule={async (payload, ruleId) => {
            await apiAction(
              ruleId
                ? `/api/v1/online-exam/learner-level-rules/${ruleId}`
                : '/api/v1/online-exam/learner-level-rules',
              ruleId ? 'PUT' : 'POST',
              payload,
              'Saved Advanced / Slow Learner thresholds.'
            );
            await loadWorkspace();
          }}
          onAssignRemedialToSlow={async (sourceExamId) => {
            await apiAction(
              '/api/v1/online-exam/exam-assignments/remedial',
              'POST',
              { source_exam_id: sourceExamId },
              'Generated & assigned remedial online exam to slow learners.'
            );
            await loadWorkspace();
          }}
          onExportAttempts={() =>
            downloadCsvFromEndpoint(
              `/api/v1/online-exam/exam-attempts/export?exam_id=${selectedExamId}`,
              'online_exam_student_performance.csv'
            )
          }
          onPrintResultPdf={(examId) => handlePrintPdf('result_analysis', examId)}
        />
      )}

      {/* ===================================================================== */}
      {/* TAB 5: ASSIGNMENTS & REMEDIAL LEARNING                                */}
      {/* ===================================================================== */}
      {activeTab === 'assignments' && (
        <AssignmentsAndRemedialTab
          exams={examsRes.data}
          assignments={assignmentsList}
          lookups={lookups}
          onAddAssignment={async (payload) => {
            await apiAction('/api/v1/online-exam/exam-assignments', 'POST', payload, 'Added exam assignment.');
            await loadWorkspace();
          }}
          onCreateRemedial={async (payload) => {
            await apiAction(
              '/api/v1/online-exam/exam-assignments/remedial',
              'POST',
              payload,
              'Assigned remedial learning online exam to slow learners.'
            );
            await loadWorkspace();
          }}
          onDeleteAssignment={async (id) => {
            await apiAction(`/api/v1/online-exam/exam-assignments/${id}`, 'DELETE', undefined, 'Removed assignment.');
            await loadWorkspace();
          }}
          onExportAssignments={() =>
            downloadCsvFromEndpoint('/api/v1/online-exam/exam-assignments/export', 'online_exam_assignments.csv')
          }
        />
      )}

      {/* ===================================================================== */}
      {/* TAB 6: EDIT DETAILS & 360° DETAILS PAGE                               */}
      {/* ===================================================================== */}
      {activeTab === 'details' && (
        <EditDetailsAndDossierTab
          exams={examsRes.data}
          selectedExamId={selectedExamId}
          onSelectExam={handleSelectExam}
          examDossier={examDossier}
          lookups={lookups}
          settingsBundle={settingsBundle}
          onUpdateExamDetails={async (examId, payload) => {
            await apiAction(`/api/v1/online-exam/exams/${examId}`, 'PUT', payload, 'Saved online exam details.');
            await loadWorkspace();
          }}
          onSaveTemplate={async (payload) => {
            await apiAction('/api/v1/online-exam/templates', 'POST', payload, 'Saved editable print template.');
            await loadWorkspace();
          }}
          onPrintDossier={(examId) => handlePrintPdf('exam_details', examId)}
        />
      )}

      {/* ===================================================================== */}
      {/* SIDESHEETS & DIALOGS                                                  */}
      {/* ===================================================================== */}

      {/* 1. Create Online Exam SideSheet */}
      <SideSheet isOpen={createSheetOpen} onClose={() => setCreateSheetOpen(false)} title="Create online exam">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const created = await apiAction(
              '/api/v1/online-exam/exams',
              'POST',
              {
                name: newExamName,
                offering_id: newOfferingId || lookups?.offerings?.[0]?.id,
                category: newCategory,
                scheme: newScheme,
                mode: 'online',
                status: 'draft',
                duration_min: Number(newDuration) || 45,
                max_marks: newMaxMarks,
                pass_marks: newPassMarks,
                proctoring: newProctoring,
                show_result_to_students: newShowResult,
              },
              `Created online exam '${newExamName}'.`
            );
            setCreateSheetOpen(false);
            setNewExamName('');
            if (created?.id) setSelectedExamId(created.id);
            await loadWorkspace();
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label htmlFor="oe-new-name" className="block font-medium text-[#5D676E] mb-1">
              Exam name
            </label>
            <input
              id="oe-new-name"
              type="text"
              required
              placeholder="e.g. Unit 2 Objective Online Quiz"
              value={newExamName}
              onChange={(e) => setNewExamName(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="oe-new-off" className="block font-medium text-[#5D676E] mb-1">
              Course offering
            </label>
            <select
              id="oe-new-off"
              value={newOfferingId}
              onChange={(e) => setNewOfferingId(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-3 py-2"
            >
              {(lookups.offerings || []).map((o: any) => (
                <option key={o.id} value={o.id}>
                  {o.course_code} — {o.course_title} ({o.term_name})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="oe-new-cat" className="block font-medium text-[#5D676E] mb-1">
                Category
              </label>
              <select
                id="oe-new-cat"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
              >
                <option value="quiz">Quiz</option>
                <option value="internal">Internal</option>
                <option value="end_term">End term</option>
                <option value="assignment">Assignment / Remedial</option>
              </select>
            </div>
            <div>
              <label htmlFor="oe-new-dur" className="block font-medium text-[#5D676E] mb-1">
                Duration (mins)
              </label>
              <input
                id="oe-new-dur"
                type="number"
                min={5}
                max={600}
                value={newDuration}
                onChange={(e) => setNewDuration(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="oe-new-max" className="block font-medium text-[#5D676E] mb-1">
                Max marks
              </label>
              <input
                id="oe-new-max"
                type="text"
                value={newMaxMarks}
                onChange={(e) => setNewMaxMarks(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
              />
            </div>
            <div>
              <label htmlFor="oe-new-pass" className="block font-medium text-[#5D676E] mb-1">
                Pass marks
              </label>
              <input
                id="oe-new-pass"
                type="text"
                value={newPassMarks}
                onChange={(e) => setNewPassMarks(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={newProctoring} onChange={(e) => setNewProctoring(e.target.checked)} />
              Enable proctoring event logging (never auto-fails student)
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={newShowResult} onChange={(e) => setNewShowResult(e.target.checked)} />
              Show auto-scored result to students upon submit
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create online exam</Button>
          </div>
        </form>
      </SideSheet>

      {/* 2. Add / Edit Objective Question SideSheet */}
      <SideSheet
        isOpen={questionSheetOpen}
        onClose={() => setQuestionSheetOpen(false)}
        title={editingQuestionId ? 'Edit exam question' : 'Add objective question'}
      >
        <form onSubmit={submitQuestionForm} className="space-y-3.5 text-xs">
          <div>
            <label htmlFor="oe-q-type" className="block font-medium text-[#5D676E] mb-1">
              Question type
            </label>
            <select
              id="oe-q-type"
              value={qType}
              onChange={(e) => setQType(e.target.value as any)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            >
              <option value="mcq_single">Single correct MCQ (mcq_single)</option>
              <option value="mcq_multi">Multiple correct MCQ (mcq_multi)</option>
              <option value="true_false">True / False (true_false)</option>
              <option value="one_word">One word / exact phrase (one_word)</option>
            </select>
          </div>
          <div>
            <label htmlFor="oe-q-body" className="block font-medium text-[#5D676E] mb-1">
              Question prompt
            </label>
            <textarea
              id="oe-q-body"
              rows={3}
              required
              value={qBody}
              onChange={(e) => setQBody(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>

          {(qType === 'mcq_single' || qType === 'mcq_multi') && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Option A"
                  value={qOptA}
                  onChange={(e) => setQOptA(e.target.value)}
                  className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
                />
                <input
                  type="text"
                  required
                  placeholder="Option B"
                  value={qOptB}
                  onChange={(e) => setQOptB(e.target.value)}
                  className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
                />
                <input
                  type="text"
                  placeholder="Option C"
                  value={qOptC}
                  onChange={(e) => setQOptC(e.target.value)}
                  className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
                />
                <input
                  type="text"
                  placeholder="Option D"
                  value={qOptD}
                  onChange={(e) => setQOptD(e.target.value)}
                  className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
                />
              </div>
              {qType === 'mcq_single' ? (
                <div>
                  <label htmlFor="oe-q-single-ans" className="block font-medium text-[#5D676E] mb-1">
                    Correct option
                  </label>
                  <select
                    id="oe-q-single-ans"
                    value={qSingleCorrect}
                    onChange={(e) => setQSingleCorrect(e.target.value)}
                    className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
                  >
                    <option value="A">Option A</option>
                    <option value="B">Option B</option>
                    <option value="C">Option C</option>
                    <option value="D">Option D</option>
                  </select>
                </div>
              ) : (
                <div>
                  <span className="block font-medium text-[#5D676E] mb-1">Correct options (select all that apply)</span>
                  <div className="flex gap-3">
                    {['A', 'B', 'C', 'D'].map((k) => (
                      <label key={k} className="inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={qMultiCorrect.includes(k)}
                          onChange={(e) =>
                            setQMultiCorrect((prev) =>
                              e.target.checked ? [...prev, k] : prev.filter((x) => x !== k)
                            )
                          }
                        />
                        {k}
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {qType === 'true_false' && (
            <div>
              <label htmlFor="oe-q-tf-ans" className="block font-medium text-[#5D676E] mb-1">
                Correct answer
              </label>
              <select
                id="oe-q-tf-ans"
                value={qTfCorrect}
                onChange={(e) => setQTfCorrect(e.target.value as 'true' | 'false')}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
              >
                <option value="true">True</option>
                <option value="false">False</option>
              </select>
            </div>
          )}

          {qType === 'one_word' && (
            <div>
              <label htmlFor="oe-q-ow-ans" className="block font-medium text-[#5D676E] mb-1">
                Expected one-word / exact answer
              </label>
              <input
                id="oe-q-ow-ans"
                type="text"
                required
                placeholder="e.g. Bellman-Ford"
                value={qOneWordAnswer}
                onChange={(e) => setQOneWordAnswer(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="oe-q-marks" className="block font-medium text-[#5D676E] mb-1">
                Marks
              </label>
              <input
                id="oe-q-marks"
                type="text"
                value={qMarks}
                onChange={(e) => setQMarks(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
              />
            </div>
            <div>
              <label htmlFor="oe-q-bloom" className="block font-medium text-[#5D676E] mb-1">
                Bloom&apos;s level (master)
              </label>
              <select
                id="oe-q-bloom"
                value={qBloom}
                onChange={(e) => setQBloom(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
              >
                {activeBloomOptions.map((b: any) => (
                  <option key={b.code} value={b.level}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="oe-q-co" className="block font-medium text-[#5D676E] mb-1">
                Course Outcome (CO)
              </label>
              <select
                id="oe-q-co"
                value={qCoId}
                onChange={(e) => setQCoId(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
              >
                <option value="">-- Optional CO --</option>
                {(lookups.course_outcomes || []).map((co: any) => (
                  <option key={co.id} value={co.id}>
                    {co.code}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="oe-q-pi" className="block font-medium text-[#5D676E] mb-1">
                Performance Indicator (PI)
              </label>
              <select
                id="oe-q-pi"
                value={qPiId}
                onChange={(e) => setQPiId(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
              >
                <option value="">-- Optional PI --</option>
                {(lookups.performance_indicators || []).map((pi: any) => (
                  <option key={pi.id} value={pi.id}>
                    PI {pi.code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={qShuffleAnswers}
              onChange={(e) => setQShuffleAnswers(e.target.checked)}
            />
            Shuffle answer choices for this question
          </label>

          <div>
            <label htmlFor="oe-q-exp" className="block font-medium text-[#5D676E] mb-1">
              Model explanation / solution note
            </label>
            <textarea
              id="oe-q-exp"
              rows={2}
              value={qExplanation}
              onChange={(e) => setQExplanation(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setQuestionSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingQuestionId ? 'Save question' : 'Add question'}</Button>
          </div>
        </form>
      </SideSheet>

      {/* 3. Pick from Question Bank SideSheet */}
      <SideSheet
        isOpen={bankPickerOpen}
        onClose={() => setBankPickerOpen(false)}
        title="Pick questions from shared Question Bank"
      >
        <div className="space-y-3 text-xs">
          <input
            type="search"
            aria-label="Filter Question Bank items"
            placeholder="Search Question Bank by topic, CO, type..."
            value={bankSearch}
            onChange={(e) => setBankSearch(e.target.value)}
            className="w-full rounded border border-[#D5DBD7] px-3 py-2"
          />
          <div className="max-h-96 overflow-y-auto space-y-2">
            {questionBankItems
              .filter(
                (q) =>
                  !bankSearch.trim() ||
                  q.body?.toLowerCase().includes(bankSearch.toLowerCase()) ||
                  q.qtype?.toLowerCase().includes(bankSearch.toLowerCase())
              )
              .map((q) => (
                <label
                  key={q.id}
                  className="flex items-start gap-2 rounded border border-[#D5DBD7] p-2.5 hover:bg-[#F4F6F3]"
                >
                  <input
                    type="checkbox"
                    checked={bankPickedIds.includes(String(q.id))}
                    onChange={(e) =>
                      setBankPickedIds((prev) =>
                        e.target.checked ? [...prev, String(q.id)] : prev.filter((x) => x !== String(q.id))
                      )
                    }
                  />
                  <div>
                    <div className="font-medium text-[#22272B]">{q.body}</div>
                    <div className="text-[#5D676E]">
                      {q.course_code} · {q.qtype} · {q.default_marks}M · {q.co_code || 'CO—'} ·{' '}
                      {q.bloom_label || 'Bloom—'}
                    </div>
                  </div>
                </label>
              ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setBankPickerOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!selectedSetId || bankPickedIds.length === 0}
              onClick={async () => {
                await apiAction(
                  '/api/v1/online-exam/paper-questions',
                  'POST',
                  { set_id: selectedSetId, question_ids: bankPickedIds },
                  `Added ${bankPickedIds.length} Question Bank question(s) to exam set.`
                );
                setBankPickedIds([]);
                setBankPickerOpen(false);
                await loadWorkspace();
              }}
            >
              Add selected ({bankPickedIds.length})
            </Button>
          </div>
        </div>
      </SideSheet>

      {/* 4. Online Exam – Bloom's Level Master Selection SideSheet */}
      <SideSheet
        isOpen={bloomSheetOpen}
        onClose={() => setBloomSheetOpen(false)}
        title="Online Exam — Bloom’s Level Master Selection"
      >
        <div className="space-y-4 text-xs">
          <p className="text-[#5D676E]">
            Configure institutional Bloom&apos;s taxonomy level labels and active selection options stored in shared `lookup_value` (`list_code = &apos;bloom_level&apos;`).
          </p>
          <div className="space-y-1.5">
            {(overview?.bloom_master || []).map((b: any) => (
              <div
                key={b.code}
                className="flex items-center justify-between rounded border border-[#D5DBD7] bg-[#F4F6F3] px-3 py-2"
              >
                <div>
                  <span className="font-semibold text-[#1E3A5F]">{b.label}</span>
                  <span className="ml-2 text-[#5D676E]">(Code {b.code})</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={b.is_active ? 'success' : 'neutral'}>
                    {b.is_active ? 'Active' : 'Hidden'}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => {
                      setBloomEditCode(String(b.code));
                      setBloomEditLabel(b.label);
                      setBloomEditActive(Boolean(b.is_active));
                    }}
                    className="underline text-[#1E3A5F]"
                  >
                    Edit
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiAction(
                '/api/v1/online-exam/bloom-levels',
                'POST',
                {
                  code: bloomEditCode,
                  label: bloomEditLabel,
                  sort_order: Number(bloomEditCode),
                  is_active: bloomEditActive,
                },
                `Updated Bloom's level L${bloomEditCode} master selection.`
              );
              await loadWorkspace();
            }}
            className="space-y-3 border-t border-[#D5DBD7] pt-3"
          >
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="oe-bl-code" className="block font-medium text-[#5D676E] mb-1">
                  Level (1–6)
                </label>
                <select
                  id="oe-bl-code"
                  value={bloomEditCode}
                  onChange={(e) => setBloomEditCode(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] px-2 py-1.5"
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={String(n)}>
                      Level {n}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label htmlFor="oe-bl-label" className="block font-medium text-[#5D676E] mb-1">
                  Master label
                </label>
                <input
                  id="oe-bl-label"
                  type="text"
                  required
                  value={bloomEditLabel}
                  onChange={(e) => setBloomEditLabel(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={bloomEditActive}
                onChange={(e) => setBloomEditActive(e.target.checked)}
              />
              Enable in Online Exam Bloom&apos;s dropdowns
            </label>
            <div className="flex justify-end">
              <Button type="submit">Save Bloom&apos;s master</Button>
            </div>
          </form>
        </div>
      </SideSheet>

      {/* 5. Preview Question Paper SideSheet */}
      <SideSheet
        isOpen={Boolean(previewData)}
        onClose={() => setPreviewData(null)}
        title="Question paper preview"
      >
        {previewData && (
          <div className="space-y-4 text-xs">
            <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 space-y-1">
              <div className="text-sm font-bold text-[#1E3A5F]">
                {previewData.course_code} — {previewData.exam_name} (Set {previewData.selected_set?.label || 'A'})
              </div>
              <div className="text-[#5D676E]">
                Duration: {previewData.paper?.duration_min ?? 45} mins · Max: {previewData.paper?.max_marks} M ·
                Allocated: {previewData.allocated_marks} M
              </div>
              <div>
                CO Blueprint:{' '}
                {(previewData.co_marks_breakdown || []).map((c: any) => `${c.co_code}: ${c.marks}M`).join(' | ') ||
                  'N/A'}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={previewShowAnswers}
                  onChange={(e) => setPreviewShowAnswers(e.target.checked)}
                />
                Reveal answer keys &amp; explanations
              </label>
              <Button onClick={() => handlePrintPdf('question_paper', previewData.exam_id)}>
                Print PDF
              </Button>
            </div>

            <div className="max-h-96 overflow-y-auto space-y-3">
              {(previewData.questions || []).map((q: any) => (
                <div key={q.question_id} className="rounded border border-[#D5DBD7] p-3 space-y-1.5">
                  <div className="flex justify-between gap-2 font-semibold text-[#22272B]">
                    <span>
                      Q{q.seq}. {q.body}
                    </span>
                    <span className="shrink-0 text-[#1E3A5F]">{q.marks} M</span>
                  </div>
                  <div className="text-[11px] text-[#5D676E]">
                    [{q.qtype} · {q.co_code || 'CO—'} · {q.bloom_label || 'Bloom—'}
                    {q.shuffle_answers ? ' · Shuffle options' : ''}]
                  </div>
                  {Array.isArray(q.options) && (
                    <ul className="pl-4 list-disc space-y-0.5">
                      {q.options.map((o: any, idx: number) => (
                        <li key={idx}>
                          <strong>{o.key}:</strong> {o.text}
                        </li>
                      ))}
                    </ul>
                  )}
                  {previewShowAnswers && (
                    <div className="rounded bg-[#E5F3EB] px-2.5 py-1.5 text-[#1F7A4D]">
                      <strong>Answer key:</strong> {JSON.stringify(q.answer_key)}
                      {q.explanation ? ` — ${q.explanation}` : ''}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </SideSheet>

      {/* 6. Bulk CSV Import SideSheet (Questions or Exam Assignments) */}
      <SideSheet
        isOpen={Boolean(importMode)}
        onClose={() => setImportMode(null)}
        title={
          importMode === 'assignments'
            ? 'Import online exam assignments CSV'
            : 'Online exam bulk question import'
        }
      >
        <div className="space-y-3.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[#5D676E]">Download template, paste or edit CSV rows, and run validated import.</span>
            <a
              href={
                importMode === 'assignments'
                  ? '/api/v1/online-exam/exam-assignments/import/template'
                  : '/api/v1/online-exam/questions/import/template'
              }
              download
              className="font-semibold text-[#1E3A5F] underline"
            >
              Download CSV template
            </a>
          </div>
          <textarea
            rows={7}
            aria-label="CSV payload for online exam import"
            placeholder="Paste CSV content with header row..."
            value={importCsvText}
            onChange={(e) => setImportCsvText(e.target.value)}
            className="w-full rounded border border-[#D5DBD7] p-2.5 font-mono text-xs"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setImportMode(null)}>
              Close
            </Button>
            <Button
              disabled={!importCsvText.trim()}
              onClick={async () => {
                const endpoint =
                  importMode === 'assignments'
                    ? '/api/v1/online-exam/exam-assignments/import'
                    : '/api/v1/online-exam/questions/import';
                const res = await apiAction(
                  endpoint,
                  'POST',
                  {
                    csv: importCsvText,
                    exam_id: selectedExamId || undefined,
                    set_id: selectedSetId || undefined,
                  },
                  'Completed CSV import processing.'
                );
                setImportResult(res);
                await loadWorkspace();
              }}
            >
              Run CSV import
            </Button>
          </div>
          {importResult && (
            <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 space-y-1.5">
              <div>
                Imported <strong>{importResult.imported_rows}</strong> of <strong>{importResult.total_rows}</strong>{' '}
                rows ({importResult.error_count} errors).
              </div>
              {importResult.error_count > 0 && importResult.import_job_id && (
                <a
                  href={`/api/v1/online-exam/import-jobs/${importResult.import_job_id}/errors`}
                  download
                  className="inline-block font-semibold text-[#B42318] underline"
                >
                  Download validation error CSV
                </a>
              )}
            </div>
          )}
        </div>
      </SideSheet>

      {/* 7. Destructive Delete Exam Confirmation Dialog */}
      <Dialog
        isOpen={Boolean(deleteExamTarget)}
        onClose={() => setDeleteExamTarget(null)}
        title="Delete online exam"
        description={`Permanently delete '${deleteExamTarget?.name || ''}' and its question paper sets and assignments?`}
        onConfirm={async () => {
          if (!deleteExamTarget) return;
          await apiAction(
            `/api/v1/online-exam/exams/${deleteExamTarget.id}`,
            'DELETE',
            undefined,
            `Deleted online exam '${deleteExamTarget.name}'.`
          );
          setDeleteExamTarget(null);
          await loadWorkspace();
        }}
        confirmLabel="Delete exam"
        variant="danger"
      />
    </div>
  );
}
