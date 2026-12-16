'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, Dialog, EmptyState } from '@campus-erp/ui';
import {
  PaperSetsAndBlueprintTab,
  InstituteLoginUrlTab,
  ForgotPasswordTab,
  QuestionBankSettingsTab,
} from './components/PortalRecoveryAndSettingsTabs';

type QuestionBankTab =
  | 'overview'
  | 'questions'
  | 'paper_sets'
  | 'login_url'
  | 'forgot_password'
  | 'settings';

type ImportEntity = 'questions' | 'paper_sets' | 'paper_questions';

const ALL_QUESTION_COLUMNS = [
  { key: 'course', label: 'Course & Unit' },
  { key: 'body', label: 'Question & Type' },
  { key: 'obe', label: 'CO / PI / Bloom' },
  { key: 'marks', label: 'Marks & Difficulty' },
  { key: 'usage', label: 'Paper Usage' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: 'Actions' },
];

export default function QuestionBankAdminPage() {
  const [activeTab, setActiveTab] = useState<QuestionBankTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Workspace Datasets
  const [overview, setOverview] = useState<any>(null);
  const [questionsRes, setQuestionsRes] = useState<any>({ data: [], total: 0, page: 1, totalPages: 1 });
  const [paperSetsRes, setPaperSetsRes] = useState<any>({ data: [], total: 0 });
  const [paperQuestionsRes, setPaperQuestionsRes] = useState<any>({ data: [], total: 0 });
  const [selectedSetDetail, setSelectedSetDetail] = useState<any>(null);
  const [loginUrlData, setLoginUrlData] = useState<any>(null);
  const [forgotData, setForgotData] = useState<any>(null);
  const [settingsBundle, setSettingsBundle] = useState<any>(null);

  // Filters, Sort, Pagination & Column Chooser
  const [deptFilter, setDeptFilter] = useState('all');
  const [courseFilter, setCourseFilter] = useState('all');
  const [coFilter, setCoFilter] = useState('all');
  const [bloomFilter, setBloomFilter] = useState('all');
  const [qtypeFilter, setQtypeFilter] = useState('all');
  const [activeFilter, setActiveFilter] = useState<'all' | 'true' | 'false'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('id');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [visibleCols, setVisibleCols] = useState<string[]>(ALL_QUESTION_COLUMNS.map((c) => c.key));
  const [showColChooser, setShowColChooser] = useState(false);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);

  // Create / Edit Question SideSheet
  const [questionSheetOpen, setQuestionSheetOpen] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qCourseId, setQCourseId] = useState('');
  const [qUnitId, setQUnitId] = useState('');
  const [qCoId, setQCoId] = useState('');
  const [qPiId, setQPiId] = useState('');
  const [qBloom, setQBloom] = useState('4');
  const [qType, setQType] = useState('mcq_single');
  const [qBody, setQBody] = useState('');
  const [qOptA, setQOptA] = useState('');
  const [qOptB, setQOptB] = useState('');
  const [qOptC, setQOptC] = useState('');
  const [qOptD, setQOptD] = useState('');
  const [qCorrectAnswer, setQCorrectAnswer] = useState('A');
  const [qMarks, setQMarks] = useState('2.00');
  const [qDifficulty, setQDifficulty] = useState('2');
  const [qExplanation, setQExplanation] = useState('');
  const [qImageFileId, setQImageFileId] = useState('');
  const [qImageFileName, setQImageFileName] = useState('');
  const [qImgWidth, setQImgWidth] = useState('360');
  const [qImgHeight, setQImgHeight] = useState('220');

  // Destructive Delete Confirmation Dialog
  const [deleteTarget, setDeleteTarget] = useState<any>(null);

  // Unified CSV Import SideSheet
  const [importEntity, setImportEntity] = useState<ImportEntity | null>(null);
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
        throw new Error(json.detail || json.message || `Action failed (${res.status})`);
      }
      if (okMsg) setSuccessMsg(okMsg);
      return json;
    } catch (err: any) {
      setError(err.message || 'Operation failed');
      throw err;
    }
  };

  const buildFilterQs = useCallback(() => {
    const p = new URLSearchParams();
    if (deptFilter !== 'all') p.set('department_id', deptFilter);
    if (courseFilter !== 'all') p.set('course_id', courseFilter);
    if (coFilter !== 'all') p.set('co_id', coFilter);
    if (bloomFilter !== 'all') p.set('bloom_level', bloomFilter);
    if (qtypeFilter !== 'all') p.set('qtype', qtypeFilter);
    if (activeFilter !== 'all') p.set('is_active', activeFilter);
    if (searchQuery.trim()) p.set('search', searchQuery.trim());
    p.set('sort_by', sortBy);
    p.set('sort_dir', sortDir);
    p.set('page', String(page));
    p.set('limit', '20');
    return p.toString();
  }, [deptFilter, courseFilter, coFilter, bloomFilter, qtypeFilter, activeFilter, searchQuery, sortBy, sortDir, page]);

  const loadWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const qs = buildFilterQs();

      const [ov, qList, psList, pqList, loginInfo, forgotInfo, setsInfo] = await Promise.all([
        fetchJson(`/api/v1/question-bank/overview?${qs}`),
        fetchJson(`/api/v1/question-bank/questions?${qs}`),
        fetchJson(`/api/v1/question-bank/paper-sets?${qs}`),
        fetchJson(`/api/v1/question-bank/paper-questions?${qs}`),
        fetchJson('/api/v1/question-bank/institute-login-url'),
        fetchJson('/api/v1/question-bank/forgot-password'),
        fetchJson('/api/v1/question-bank/settings'),
      ]);

      setOverview(ov);
      setQuestionsRes(qList || { data: [], total: 0, page: 1, totalPages: 1 });
      setPaperSetsRes(psList || { data: [], total: 0 });
      setPaperQuestionsRes(pqList || { data: [], total: 0 });
      setLoginUrlData(loginInfo);
      setForgotData(forgotInfo);
      setSettingsBundle(setsInfo);

      const savedPref = (setsInfo?.screen_preferences || []).find(
        (p: any) => p.screen === 'question_bank.questions'
      );
      if (Array.isArray(savedPref?.columns) && savedPref.columns.length > 0) {
        setVisibleCols(savedPref.columns);
      }

      const firstCourse = ov?.lookups?.courses?.[0];
      if (firstCourse) {
        setQCourseId((prev) => prev || firstCourse.id);
      }

      if (psList?.data?.[0]) {
        const targetSetId = selectedSetDetail?.id || psList.data[0].id;
        const setDet = await fetchJson(`/api/v1/question-bank/paper-sets/${targetSetId}`).catch(() => null);
        if (setDet) setSelectedSetDetail(setDet);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load Question bank workspace.');
    } finally {
      setLoading(false);
    }
  }, [buildFilterQs]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const downloadCsv = async (url: string, filename: string) => {
    try {
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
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
      setError(err.message || 'Export failed');
    }
  };

  const handlePrint = async (payload: Record<string, any>, filename: string) => {
    const res = await apiAction(
      '/api/v1/question-bank/print',
      'POST',
      payload,
      `Rendered ${filename} from editable document template.`
    );
    if (res?.pdf_base64) {
      const bytes = Uint8Array.from(atob(res.pdf_base64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const openCreateQuestionSheet = () => {
    const courses = overview?.lookups?.courses || [];
    setEditingQuestionId(null);
    setQCourseId(courseFilter !== 'all' ? courseFilter : courses[0]?.id || '');
    setQUnitId('');
    setQCoId('');
    setQPiId('');
    setQBloom('4');
    setQType('mcq_single');
    setQBody('');
    setQOptA('');
    setQOptB('');
    setQOptC('');
    setQOptD('');
    setQCorrectAnswer('A');
    setQMarks(settingsBundle?.general_settings?.default_marks || '2.00');
    setQDifficulty('2');
    setQExplanation('');
    setQImageFileId('');
    setQImageFileName('');
    setQImgWidth(String(settingsBundle?.general_settings?.default_image_width_px ?? 360));
    setQImgHeight(String(settingsBundle?.general_settings?.default_image_height_px ?? 220));
    setQuestionSheetOpen(true);
  };

  const openEditQuestionSheet = (q: any) => {
    setEditingQuestionId(q.id);
    setQCourseId(q.course_id || '');
    setQUnitId(q.unit_id || '');
    setQCoId(q.co_id || '');
    setQPiId(q.pi_id || '');
    setQBloom(q.bloom_level ? String(q.bloom_level) : '');
    setQType(q.qtype || 'mcq_single');
    setQBody(q.body || '');
    const opts = Array.isArray(q.options) ? q.options : [];
    setQOptA(opts[0]?.text || opts[0] || '');
    setQOptB(opts[1]?.text || opts[1] || '');
    setQOptC(opts[2]?.text || opts[2] || '');
    setQOptD(opts[3]?.text || opts[3] || '');
    const ak = q.answer_key || {};
    setQCorrectAnswer(
      Array.isArray(ak.correct)
        ? ak.correct.join(',')
        : String(ak.correct ?? ak.text ?? ak.numeric ?? '')
    );
    setQMarks(q.default_marks || '2.00');
    setQDifficulty(q.difficulty ? String(q.difficulty) : '2');
    setQExplanation(q.explanation || '');
    setQImageFileId(q.image_file_id || '');
    setQImageFileName(q.image_file_name || '');
    setQImgWidth(String(q.image_px?.width ?? 360));
    setQImgHeight(String(q.image_px?.height ?? 220));
    setQuestionSheetOpen(true);
  };

  const handleSaveQuestion = async () => {
    let options: any = undefined;
    let answer_key: any = undefined;

    if (qType === 'mcq_single' || qType === 'mcq_multi') {
      options = [
        { key: 'A', text: qOptA.trim() },
        { key: 'B', text: qOptB.trim() },
        ...(qOptC.trim() ? [{ key: 'C', text: qOptC.trim() }] : []),
        ...(qOptD.trim() ? [{ key: 'D', text: qOptD.trim() }] : []),
      ].filter((o) => o.text.length > 0);
      answer_key =
        qType === 'mcq_multi'
          ? {
              correct: qCorrectAnswer
                .split(',')
                .map((s) => s.trim().toUpperCase())
                .filter(Boolean),
            }
          : { correct: qCorrectAnswer.trim().toUpperCase() || 'A' };
    } else if (qType === 'true_false') {
      options = [
        { key: 'true', text: 'True' },
        { key: 'false', text: 'False' },
      ];
      answer_key = { correct: qCorrectAnswer.trim().toLowerCase() !== 'false' };
    } else if (qType === 'numeric') {
      answer_key = { numeric: Number(qCorrectAnswer) || 0 };
    } else if (qCorrectAnswer.trim()) {
      answer_key = { text: qCorrectAnswer.trim() };
    }

    const payload = {
      course_id: qCourseId,
      unit_id: qUnitId || null,
      co_id: qCoId || null,
      pi_id: qPiId || null,
      bloom_level: qBloom ? Number(qBloom) : null,
      qtype: qType,
      body: qBody.trim(),
      options,
      answer_key,
      default_marks: qMarks,
      difficulty: qDifficulty ? Number(qDifficulty) : 2,
      explanation: qExplanation.trim() || null,
      image_file_id: qImageFileId || null,
      image_px: qImageFileId ? { width: Number(qImgWidth) || 360, height: Number(qImgHeight) || 220 } : null,
    };

    if (editingQuestionId) {
      await apiAction(`/api/v1/question-bank/questions/${editingQuestionId}`, 'PUT', payload, 'Updated question.');
    } else {
      await apiAction('/api/v1/question-bank/questions', 'POST', payload, 'Added question to Question bank.');
    }
    setQuestionSheetOpen(false);
    await loadWorkspace();
  };

  const kpis = overview?.kpis || {};
  const departments = overview?.lookups?.departments || [];
  const courses = overview?.lookups?.courses || [];
  const units = (overview?.lookups?.syllabus_units || []).filter(
    (u: any) => !qCourseId || u.course_id === qCourseId
  );
  const cosForForm = (overview?.lookups?.course_outcomes || []).filter(
    (co: any) => !qCourseId || co.course_id === qCourseId
  );
  const allCos = overview?.lookups?.course_outcomes || [];
  const allPis = overview?.lookups?.performance_indicators || [];
  const questions = questionsRes?.data || [];

  return (
    <div className="min-h-screen bg-[#F4F6F3] p-3 sm:p-6">
      <PageHeader
        title="Question bank"
        purpose="One institutional question bank tagged by course, syllabus unit, CO, Bloom level, and performance indicator for online exams, internal tests, and the exam office."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setImportEntity('questions');
                setImportCsvText('');
                setImportResult(null);
              }}
            >
              Import questions CSV
            </Button>
            <Button variant="primary" onClick={openCreateQuestionSheet}>
              Add question
            </Button>
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-center justify-between rounded-md border border-[#B42318] bg-[#FCE9E7] px-4 py-3 text-sm text-[#B42318]"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="font-semibold underline">
            Dismiss
          </button>
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          className="mt-4 flex items-center justify-between rounded-md border border-[#1F7A4D] bg-[#E5F3EB] px-4 py-3 text-sm text-[#1F7A4D]"
        >
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <nav
        aria-label="Question bank sections"
        className="mt-5 flex flex-wrap gap-2 border-b border-[#D5DBD7] pb-3"
      >
        {(
          [
            ['overview', 'Question bank overview'],
            ['questions', 'Questions repository'],
            ['paper_sets', 'Paper sets & blueprint'],
            ['login_url', 'Institute login URL'],
            ['forgot_password', 'Forgot password'],
            ['settings', 'Settings & print templates'],
          ] as Array<[QuestionBankTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`rounded-md px-3.5 py-2 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
              activeTab === key
                ? 'border-b-2 border-[#E3A21A] bg-[#23362F] text-[#E9EFEA]'
                : 'bg-white text-[#22272B] hover:bg-[#E6ECF3]'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* Shared OBE Filter Bar */}
      <div className="mt-4 flex flex-wrap items-center gap-2.5 rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
        <select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => {
            setDeptFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-md border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
        >
          <option value="all">All departments</option>
          {departments.map((d: any) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by course"
          value={courseFilter}
          onChange={(e) => {
            setCourseFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-md border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
        >
          <option value="all">All courses</option>
          {courses.map((c: any) => (
            <option key={c.id} value={c.id}>
              {c.code} — {c.title}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by course outcome"
          value={coFilter}
          onChange={(e) => {
            setCoFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-md border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
        >
          <option value="all">All COs</option>
          {allCos.map((co: any) => (
            <option key={co.id} value={co.id}>
              {co.course_code} · {co.code}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by Bloom level"
          value={bloomFilter}
          onChange={(e) => {
            setBloomFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-md border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
        >
          <option value="all">All Bloom levels</option>
          <option value="1">L1: Remember</option>
          <option value="2">L2: Understand</option>
          <option value="3">L3: Apply</option>
          <option value="4">L4: Analyze</option>
          <option value="5">L5: Evaluate</option>
          <option value="6">L6: Create</option>
        </select>

        <select
          aria-label="Filter by question type"
          value={qtypeFilter}
          onChange={(e) => {
            setQtypeFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-md border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
        >
          <option value="all">All question types</option>
          <option value="mcq_single">MCQ (single)</option>
          <option value="mcq_multi">MCQ (multi)</option>
          <option value="true_false">True / False</option>
          <option value="one_word">One word</option>
          <option value="numeric">Numeric</option>
          <option value="descriptive">Descriptive</option>
          <option value="file_upload">File upload</option>
        </select>

        <select
          aria-label="Filter by status"
          value={activeFilter}
          onChange={(e) => {
            setActiveFilter(e.target.value as 'all' | 'true' | 'false');
            setPage(1);
          }}
          className="rounded-md border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
        >
          <option value="all">All statuses</option>
          <option value="true">Active only</option>
          <option value="false">Inactive only</option>
        </select>

        <input
          type="search"
          aria-label="Search questions and paper sets"
          placeholder="Search question text, CO, PI, course..."
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setPage(1);
          }}
          className="min-w-[180px] flex-1 rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
        />

        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            apiAction(
              '/api/v1/question-bank/screen-preferences',
              'PUT',
              {
                screen: 'question_bank.questions',
                columns: visibleCols,
                filters: {
                  department_id: deptFilter,
                  course_id: courseFilter,
                  bloom_level: bloomFilter,
                  qtype: qtypeFilter,
                },
                page_size: 20,
              },
              'Saved column layout and filter preset.'
            )
          }
        >
          Save filter preset
        </Button>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div data-testid="question-bank-overview-panel" className="mt-5 space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
              <div className="text-xs text-[#5D676E]">Active questions</div>
              <div className="mt-1 text-2xl font-bold text-[#22272B]">{kpis.active_questions ?? 0}</div>
              <div className="text-[11px] text-[#5D676E]">Total: {kpis.total_questions ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
              <div className="text-xs text-[#5D676E]">CO-tagged</div>
              <div className="mt-1 text-2xl font-bold text-[#1E3A5F]">{kpis.co_tagged_questions ?? 0}</div>
              <div className="text-[11px] text-[#5D676E]">PI-tagged: {kpis.pi_tagged_questions ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
              <div className="text-xs text-[#5D676E]">Bloom-tagged</div>
              <div className="mt-1 text-2xl font-bold text-[#1F7A4D]">{kpis.bloom_tagged_questions ?? 0}</div>
              <div className="text-[11px] text-[#5D676E]">Levels L1–L6</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
              <div className="text-xs text-[#5D676E]">Paper sets</div>
              <div className="mt-1 text-2xl font-bold text-[#22272B]">{kpis.total_paper_sets ?? 0}</div>
              <div className="text-[11px] text-[#5D676E]">
                {kpis.published_paper_sets ?? 0} published · {kpis.draft_paper_sets ?? 0} draft
              </div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
              <div className="text-xs text-[#5D676E]">Paper questions</div>
              <div className="mt-1 text-2xl font-bold text-[#22272B]">{kpis.total_paper_questions ?? 0}</div>
              <div className="text-[11px] text-[#5D676E]">Mapped across sets</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
              <div className="text-xs text-[#5D676E]">Published-locked</div>
              <div className="mt-1 text-2xl font-bold text-[#E3A21A]">{kpis.published_locked_questions ?? 0}</div>
              <div className="text-[11px] text-[#5D676E]">Protected from hard delete</div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
              <h3 className="text-sm font-semibold text-[#22272B]">Bloom&apos;s taxonomy coverage (L1–L6)</h3>
              <div className="mt-3 space-y-2">
                {(overview?.bloom_distribution || []).map((b: any) => (
                  <div key={b.bloom_level} className="flex items-center justify-between text-sm">
                    <span className="font-medium text-[#22272B]">{b.label}</span>
                    <Badge variant="info">{b.count} questions</Badge>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
              <h3 className="text-sm font-semibold text-[#22272B]">Question type distribution</h3>
              <div className="mt-3 space-y-2">
                {(overview?.qtype_distribution || []).map((qt: any) => (
                  <div key={qt.qtype} className="flex items-center justify-between text-sm">
                    <span className="font-medium text-[#22272B]">{qt.qtype}</span>
                    <Badge variant="neutral">{qt.count} questions</Badge>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#22272B]">Recently authored OBE questions</h3>
              <Button variant="secondary" size="sm" onClick={() => setActiveTab('questions')}>
                Open full repository
              </Button>
            </div>
            <div className="mt-3 divide-y divide-[#D5DBD7]">
              {(overview?.recent_questions || []).map((rq: any) => (
                <div key={rq.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <div>
                    <span className="font-semibold text-[#1E3A5F]">{rq.course_code}</span> · {rq.body_preview}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="neutral">{rq.qtype}</Badge>
                    {rq.co_code && <Badge variant="info">{rq.co_code}</Badge>}
                    {rq.bloom_level && <Badge variant="attention">L{rq.bloom_level}</Badge>}
                    <span className="text-xs font-semibold text-[#5D676E]">{rq.default_marks}M</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: QUESTIONS REPOSITORY */}
      {activeTab === 'questions' && (
        <div data-testid="question-bank-questions-panel" className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D5DBD7] bg-white px-4 py-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-medium text-[#5D676E]">Sort by:</label>
              <select
                aria-label="Sort questions by"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2 py-1 text-xs"
              >
                <option value="id">Newest added</option>
                <option value="course_code">Course code</option>
                <option value="bloom_level">Bloom level</option>
                <option value="default_marks">Default marks</option>
                <option value="difficulty">Difficulty</option>
              </select>
              <button
                type="button"
                onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                className="rounded border border-[#D5DBD7] px-2 py-1 text-xs font-medium text-[#22272B]"
              >
                {sortDir === 'asc' ? 'Ascending ↑' : 'Descending ↓'}
              </button>
              <button
                type="button"
                onClick={() => setShowColChooser((s) => !s)}
                className="rounded border border-[#D5DBD7] px-2.5 py-1 text-xs font-medium text-[#1E3A5F]"
              >
                Choose columns ({visibleCols.length})
              </button>
              {selectedQuestionIds.length > 0 && (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      await apiAction(
                        '/api/v1/question-bank/questions/bulk-status',
                        'POST',
                        { ids: selectedQuestionIds, is_active: false },
                        `Deactivated ${selectedQuestionIds.length} questions.`
                      );
                      setSelectedQuestionIds([]);
                      await loadWorkspace();
                    }}
                  >
                    Deactivate selected ({selectedQuestionIds.length})
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      await apiAction(
                        '/api/v1/question-bank/questions/bulk-status',
                        'POST',
                        { ids: selectedQuestionIds, is_active: true },
                        `Activated ${selectedQuestionIds.length} questions.`
                      );
                      setSelectedQuestionIds([]);
                      await loadWorkspace();
                    }}
                  >
                    Activate selected
                  </Button>
                </>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  downloadCsv(
                    `/api/v1/question-bank/questions/export?${buildFilterQs()}`,
                    'question_bank_questions.csv'
                  )
                }
              >
                Export questions CSV
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  handlePrint(
                    {
                      print_type: 'question_register',
                      course_id: courseFilter !== 'all' ? courseFilter : undefined,
                      department_id: deptFilter !== 'all' ? deptFilter : undefined,
                    },
                    'question_bank_register.pdf'
                  )
                }
              >
                Print register PDF
              </Button>
            </div>
          </div>

          {showColChooser && (
            <div className="flex flex-wrap gap-3 rounded-lg border border-[#D5DBD7] bg-white p-3 text-xs">
              {ALL_QUESTION_COLUMNS.map((col) => (
                <label key={col.key} className="flex items-center gap-1.5 font-medium text-[#22272B]">
                  <input
                    type="checkbox"
                    checked={visibleCols.includes(col.key)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setVisibleCols((prev) => [...prev, col.key]);
                      } else if (visibleCols.length > 2) {
                        setVisibleCols((prev) => prev.filter((k) => k !== col.key));
                      }
                    }}
                  />
                  {col.label}
                </label>
              ))}
            </div>
          )}

          {loading ? (
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-10 text-center text-sm text-[#5D676E]">
              Loading questions from institutional bank...
            </div>
          ) : questions.length === 0 ? (
            <EmptyState
              title="No questions match your current filters"
              description="Clear filters, import a CSV question sheet, or add a new OBE-tagged question."
              actionLabel="Add question"
              onAction={openCreateQuestionSheet}
            />
          ) : (
            <div className="overflow-hidden rounded-lg border border-[#D5DBD7] bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] leading-[18px]">
                  <thead className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[11px] font-semibold uppercase text-[#5D676E]">
                    <tr>
                      <th className="w-8 px-3 py-2.5">
                        <input
                          type="checkbox"
                          aria-label="Select all questions on page"
                          checked={selectedQuestionIds.length === questions.length && questions.length > 0}
                          onChange={(e) =>
                            setSelectedQuestionIds(e.target.checked ? questions.map((q: any) => q.id) : [])
                          }
                        />
                      </th>
                      {visibleCols.includes('course') && <th className="px-3 py-2.5">Course & unit</th>}
                      {visibleCols.includes('body') && <th className="px-3 py-2.5">Question & type</th>}
                      {visibleCols.includes('obe') && <th className="px-3 py-2.5">CO / PI / Bloom</th>}
                      {visibleCols.includes('marks') && <th className="px-3 py-2.5">Marks & difficulty</th>}
                      {visibleCols.includes('usage') && <th className="px-3 py-2.5">Paper usage</th>}
                      {visibleCols.includes('status') && <th className="px-3 py-2.5">Status</th>}
                      {visibleCols.includes('actions') && <th className="px-3 py-2.5">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DBD7]">
                    {questions.map((q: any) => (
                      <tr key={q.id} className="hover:bg-[#F4F6F3]/50">
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            aria-label={`Select question ${q.id}`}
                            checked={selectedQuestionIds.includes(q.id)}
                            onChange={(e) =>
                              setSelectedQuestionIds((prev) =>
                                e.target.checked ? [...prev, q.id] : prev.filter((id) => id !== q.id)
                              )
                            }
                          />
                        </td>
                        {visibleCols.includes('course') && (
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-[#1E3A5F]">{q.course_code}</div>
                            <div className="text-xs text-[#5D676E]">
                              {q.unit_seq ? `Unit ${q.unit_seq}` : 'General'}
                            </div>
                          </td>
                        )}
                        {visibleCols.includes('body') && (
                          <td className="max-w-md px-3 py-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="neutral">{q.qtype}</Badge>
                              {q.image_file_name && (
                                <span className="text-[11px] text-[#5D676E]">
                                  [{q.image_file_name} {q.image_px?.width || 360}×{q.image_px?.height || 220}px]
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-[#22272B]">{q.body}</p>
                          </td>
                        )}
                        {visibleCols.includes('obe') && (
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap gap-1">
                              {q.co_code && <Badge variant="info">{q.co_code}</Badge>}
                              {q.pi_code && <Badge variant="neutral">PI {q.pi_code}</Badge>}
                              {q.bloom_label && <Badge variant="attention">{q.bloom_label}</Badge>}
                            </div>
                          </td>
                        )}
                        {visibleCols.includes('marks') && (
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-[#22272B]">{q.default_marks} M</div>
                            <div className="text-xs text-[#5D676E]">Difficulty: {q.difficulty || 2}/5</div>
                          </td>
                        )}
                        {visibleCols.includes('usage') && (
                          <td className="px-3 py-2.5">
                            <div className="text-xs text-[#22272B]">{q.paper_sets_count || 0} sets</div>
                            {q.is_locked_by_published_paper && (
                              <Badge variant="attention">Published lock ({q.published_papers_count})</Badge>
                            )}
                          </td>
                        )}
                        {visibleCols.includes('status') && (
                          <td className="px-3 py-2.5">
                            <Badge variant={q.is_active ? 'success' : 'danger'}>
                              {q.is_active ? 'Active' : 'Inactive'}
                            </Badge>
                          </td>
                        )}
                        {visibleCols.includes('actions') && (
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap gap-1.5">
                              <Button variant="secondary" size="sm" onClick={() => openEditQuestionSheet(q)}>
                                Edit
                              </Button>
                              {q.is_active ? (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={async () => {
                                    await apiAction(
                                      `/api/v1/question-bank/questions/${q.id}/deactivate`,
                                      'POST',
                                      undefined,
                                      'Deactivated question.'
                                    );
                                    await loadWorkspace();
                                  }}
                                >
                                  Deactivate
                                </Button>
                              ) : (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={async () => {
                                    await apiAction(
                                      `/api/v1/question-bank/questions/${q.id}/activate`,
                                      'POST',
                                      undefined,
                                      'Reactivated question.'
                                    );
                                    await loadWorkspace();
                                  }}
                                >
                                  Activate
                                </Button>
                              )}
                              <Button variant="danger" size="sm" onClick={() => setDeleteTarget(q)}>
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

              <div className="flex items-center justify-between border-t border-[#D5DBD7] px-4 py-3 text-xs text-[#5D676E]">
                <span>
                  Page {questionsRes.page || 1} of {questionsRes.totalPages || 1} ({questionsRes.total || 0} questions)
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page >= (questionsRes.totalPages || 1)}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PAPER SETS & BLUEPRINT */}
      {activeTab === 'paper_sets' && (
        <PaperSetsAndBlueprintTab
          overview={overview}
          paperSets={paperSetsRes?.data || []}
          paperQuestions={paperQuestionsRes?.data || []}
          selectedSetDetail={selectedSetDetail}
          questions={questions}
          onSelectSet={async (setId) => {
            const det = await fetchJson(`/api/v1/question-bank/paper-sets/${setId}`);
            setSelectedSetDetail(det);
          }}
          onCreateExamPaper={async (payload) => {
            await apiAction('/api/v1/question-bank/exam-papers', 'POST', payload, 'Created draft examination paper.');
            await loadWorkspace();
          }}
          onPublishExamPaper={async (paperId) => {
            await apiAction(
              `/api/v1/question-bank/exam-papers/${paperId}/publish`,
              'POST',
              undefined,
              'Published examination paper and locked assigned questions against hard deletion.'
            );
            await loadWorkspace();
          }}
          onCreatePaperSet={async (payload) => {
            const created = await apiAction(
              '/api/v1/question-bank/paper-sets',
              'POST',
              payload,
              `Created Set ${payload.label}.`
            );
            setSelectedSetDetail(created);
            await loadWorkspace();
          }}
          onDeletePaperSet={async (setId) => {
            await apiAction(`/api/v1/question-bank/paper-sets/${setId}`, 'DELETE', undefined, 'Deleted draft paper set.');
            if (selectedSetDetail?.id === setId) setSelectedSetDetail(null);
            await loadWorkspace();
          }}
          onAddQuestionToSet={async (payload) => {
            await apiAction('/api/v1/question-bank/paper-questions', 'POST', payload, 'Added question to paper set.');
            const det = await fetchJson(`/api/v1/question-bank/paper-sets/${payload.set_id}`);
            setSelectedSetDetail(det);
            await loadWorkspace();
          }}
          onRemoveQuestionFromSet={async (setId, questionId) => {
            await apiAction(
              `/api/v1/question-bank/paper-questions/${setId}/${questionId}`,
              'DELETE',
              undefined,
              'Removed question from draft paper set.'
            );
            const det = await fetchJson(`/api/v1/question-bank/paper-sets/${setId}`);
            setSelectedSetDetail(det);
            await loadWorkspace();
          }}
          onExportSetsCsv={() =>
            downloadCsv(
              `/api/v1/question-bank/paper-sets/export?${buildFilterQs()}`,
              'question_bank_paper_sets.csv'
            )
          }
          onExportPaperQuestionsCsv={() =>
            downloadCsv(
              `/api/v1/question-bank/paper-questions/export?${buildFilterQs()}`,
              'question_bank_paper_questions.csv'
            )
          }
          onOpenImport={(entity) => {
            setImportEntity(entity);
            setImportCsvText('');
            setImportResult(null);
          }}
          onPrintSet={(setId, includeAnswerKey) =>
            handlePrint(
              {
                print_type: 'paper_set',
                set_id: setId,
                include_answer_key: includeAnswerKey,
                include_obe_tags: true,
              },
              includeAnswerKey ? `paper_set_${setId}_answer_key.pdf` : `paper_set_${setId}_question_paper.pdf`
            )
          }
        />
      )}

      {/* TAB 4: INSTITUTE LOGIN URL */}
      {activeTab === 'login_url' && (
        <InstituteLoginUrlTab
          loginUrlData={loginUrlData}
          onSavePortalSettings={async (payload) => {
            const updated = await apiAction(
              '/api/v1/question-bank/institute-login-url',
              'PUT',
              payload,
              'Saved Institute login URL portal guidance.'
            );
            setLoginUrlData(updated);
          }}
          onPrintAccessSheet={() =>
            handlePrint({ print_type: 'login_access_sheet' }, 'institute_login_url_access_sheet.pdf')
          }
          onCopyText={(label, value) => {
            if (typeof navigator !== 'undefined' && navigator.clipboard) {
              navigator.clipboard.writeText(value).catch(() => undefined);
            }
            setSuccessMsg(`Copied ${label}: ${value}`);
          }}
        />
      )}

      {/* TAB 5: FORGOT PASSWORD */}
      {activeTab === 'forgot_password' && (
        <ForgotPasswordTab
          forgotData={forgotData}
          onInitiateOtp={async (payload) => {
            const res = await apiAction(
              '/api/v1/question-bank/forgot-password/initiate',
              'POST',
              payload,
              'Issued password recovery OTP challenge.'
            );
            await loadWorkspace();
            return res;
          }}
          onResetPassword={async (payload) => {
            await apiAction(
              '/api/v1/question-bank/forgot-password/reset',
              'POST',
              payload,
              'Password reset completed and existing sessions updated.'
            );
            await loadWorkspace();
          }}
          onUpdatePolicy={async (payload) => {
            const updated = await apiAction(
              '/api/v1/question-bank/forgot-password/policy',
              'PUT',
              payload,
              'Saved password recovery policy.'
            );
            setForgotData(updated);
          }}
        />
      )}

      {/* TAB 6: SETTINGS & PRINT TEMPLATES */}
      {activeTab === 'settings' && (
        <QuestionBankSettingsTab
          settingsBundle={settingsBundle}
          onSaveSettings={async (payload) => {
            const updated = await apiAction(
              '/api/v1/question-bank/settings',
              'PUT',
              payload,
              'Saved Question bank general configuration.'
            );
            setSettingsBundle(updated);
          }}
          onSaveTemplate={async (payload) => {
            const saved = await apiAction(
              '/api/v1/question-bank/templates',
              'POST',
              payload,
              'Saved editable Question Paper print template.'
            );
            await loadWorkspace();
            return saved;
          }}
          onPrintRegister={() =>
            handlePrint({ print_type: 'question_register' }, 'question_bank_register.pdf')
          }
        />
      )}

      {/* CREATE / EDIT QUESTION SIDE SHEET */}
      <SideSheet
        isOpen={questionSheetOpen}
        onClose={() => setQuestionSheetOpen(false)}
        title={editingQuestionId ? 'Edit question' : 'Add question to Question bank'}
        subtitle="Tag with course, syllabus unit, CO, PI, and Bloom level for reuse across online exams, internal tests, and the exam office."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setQuestionSheetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!qCourseId || !qBody.trim()}
              onClick={handleSaveQuestion}
            >
              {editingQuestionId ? 'Save question changes' : 'Save question'}
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium text-[#5D676E]">Course *</label>
            <select
              aria-label="Question course"
              value={qCourseId}
              onChange={(e) => {
                setQCourseId(e.target.value);
                setQUnitId('');
                setQCoId('');
              }}
              className="mt-1 w-full rounded-md border border-[#D5DBD7] px-2.5 py-1.5"
            >
              {courses.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#5D676E]">Syllabus unit</label>
              <select
                aria-label="Question syllabus unit"
                value={qUnitId}
                onChange={(e) => setQUnitId(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-2.5 py-1.5"
              >
                <option value="">All / general unit</option>
                {units.map((u: any) => (
                  <option key={u.id} value={u.id}>
                    Unit {u.seq}: {u.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5D676E]">Course outcome (CO)</label>
              <select
                aria-label="Question course outcome"
                value={qCoId}
                onChange={(e) => setQCoId(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-2.5 py-1.5"
              >
                <option value="">Untagged</option>
                {cosForForm.map((co: any) => (
                  <option key={co.id} value={co.id}>
                    {co.code} — {co.statement.slice(0, 45)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5D676E]">Performance indicator (PI)</label>
              <select
                aria-label="Question performance indicator"
                value={qPiId}
                onChange={(e) => setQPiId(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-2.5 py-1.5"
              >
                <option value="">Untagged</option>
                {allPis.map((pi: any) => (
                  <option key={pi.id} value={pi.id}>
                    {pi.po_code} · PI {pi.code}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5D676E]">Bloom taxonomy level</label>
              <select
                aria-label="Question Bloom level"
                value={qBloom}
                onChange={(e) => setQBloom(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-2.5 py-1.5"
              >
                <option value="">Untagged</option>
                <option value="1">L1: Remember</option>
                <option value="2">L2: Understand</option>
                <option value="3">L3: Apply</option>
                <option value="4">L4: Analyze</option>
                <option value="5">L5: Evaluate</option>
                <option value="6">L6: Create</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-[#5D676E]">Question type</label>
              <select
                aria-label="Question type"
                value={qType}
                onChange={(e) => setQType(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-2 py-1.5"
              >
                <option value="mcq_single">MCQ single</option>
                <option value="mcq_multi">MCQ multi</option>
                <option value="true_false">True / False</option>
                <option value="one_word">One word</option>
                <option value="numeric">Numeric</option>
                <option value="descriptive">Descriptive</option>
                <option value="file_upload">File upload</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5D676E]">Default marks</label>
              <input
                type="text"
                value={qMarks}
                onChange={(e) => setQMarks(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5D676E]">Difficulty (1–5)</label>
              <input
                type="number"
                min={1}
                max={5}
                value={qDifficulty}
                onChange={(e) => setQDifficulty(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-2.5 py-1.5"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5D676E]">Question stem / body *</label>
            <textarea
              rows={3}
              placeholder="Write the clear question statement..."
              value={qBody}
              onChange={(e) => setQBody(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5"
            />
          </div>

          {(qType === 'mcq_single' || qType === 'mcq_multi') && (
            <div className="space-y-2 rounded-md bg-[#F4F6F3] p-3">
              <div className="text-xs font-semibold text-[#22272B]">MCQ choices</div>
              <input
                type="text"
                placeholder="Option A *"
                value={qOptA}
                onChange={(e) => setQOptA(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1"
              />
              <input
                type="text"
                placeholder="Option B *"
                value={qOptB}
                onChange={(e) => setQOptB(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1"
              />
              <input
                type="text"
                placeholder="Option C"
                value={qOptC}
                onChange={(e) => setQOptC(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1"
              />
              <input
                type="text"
                placeholder="Option D"
                value={qOptD}
                onChange={(e) => setQOptD(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#5D676E]">
              Answer key (e.g. A, A,B, true, numeric value, or rubric answer)
            </label>
            <input
              type="text"
              value={qCorrectAnswer}
              onChange={(e) => setQCorrectAnswer(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5D676E]">Model answer / explanation</label>
            <textarea
              rows={2}
              value={qExplanation}
              onChange={(e) => setQExplanation(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5"
            />
          </div>

          <div className="rounded-md border border-[#D5DBD7] p-3">
            <div className="text-xs font-semibold text-[#22272B]">Diagram image & paper pixel dimensions</div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="diagram.png"
                value={qImageFileName}
                onChange={(e) => setQImageFileName(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2 py-1 text-xs"
              />
              <input
                type="number"
                placeholder="Width px"
                value={qImgWidth}
                onChange={(e) => setQImgWidth(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2 py-1 text-xs"
              />
              <input
                type="number"
                placeholder="Height px"
                value={qImgHeight}
                onChange={(e) => setQImgHeight(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2 py-1 text-xs"
              />
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xs text-[#5D676E]">
                {qImageFileId ? `Attached file #${qImageFileId}` : 'No diagram attached'}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={!qImageFileName.trim()}
                onClick={async () => {
                  const uploaded = await apiAction(
                    '/api/v1/question-bank/questions/upload-image',
                    'POST',
                    {
                      file_name: qImageFileName.trim(),
                      width_px: Number(qImgWidth) || 360,
                      height_px: Number(qImgHeight) || 220,
                    },
                    'Attached diagram image to stored_file.'
                  );
                  if (uploaded?.file_id) setQImageFileId(uploaded.file_id);
                }}
              >
                Attach diagram
              </Button>
            </div>
          </div>
        </div>
      </SideSheet>

      {/* UNIFIED CSV IMPORT SIDE SHEET */}
      <SideSheet
        isOpen={Boolean(importEntity)}
        onClose={() => setImportEntity(null)}
        title={`Bulk CSV import (${importEntity || 'questions'})`}
        subtitle="Download the official CSV template, paste or upload rows, and download validation error reports if any row fails."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setImportEntity(null)}>
              Close
            </Button>
            <Button
              variant="primary"
              disabled={!importCsvText.trim() || !importEntity}
              onClick={async () => {
                if (!importEntity) return;
                const endpointMap: Record<ImportEntity, string> = {
                  questions: '/api/v1/question-bank/questions/import',
                  paper_sets: '/api/v1/question-bank/paper-sets/import',
                  paper_questions: '/api/v1/question-bank/paper-questions/import',
                };
                const res = await apiAction(
                  endpointMap[importEntity],
                  'POST',
                  { csv: importCsvText },
                  'Processed CSV import job.'
                );
                setImportResult(res);
                await loadWorkspace();
              }}
            >
              Run CSV import
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                const tmplUrl =
                  importEntity === 'paper_sets'
                    ? '/api/v1/question-bank/paper-sets/import/template'
                    : importEntity === 'paper_questions'
                    ? '/api/v1/question-bank/paper-questions/import/template'
                    : '/api/v1/question-bank/questions/import/template';
                downloadCsv(tmplUrl, `question_bank_${importEntity}_template.csv`);
              }}
            >
              Download CSV template
            </Button>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5D676E]">Paste CSV content (including header row)</label>
            <textarea
              rows={9}
              value={importCsvText}
              onChange={(e) => setImportCsvText(e.target.value)}
              placeholder="Paste CSV lines here..."
              className="mt-1 w-full rounded-md border border-[#D5DBD7] p-2.5 font-mono text-xs"
            />
          </div>

          {importResult && (
            <div className="rounded-md border border-[#D5DBD7] bg-[#F4F6F3] p-3 text-xs">
              <div>
                Import job <strong>#{importResult.import_job_id}</strong>: {importResult.ok_rows} imported,{' '}
                {importResult.error_rows} failed.
              </div>
              {importResult.error_rows > 0 && (
                <div className="mt-2">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() =>
                      downloadCsv(
                        `/api/v1/question-bank/import-jobs/${importResult.import_job_id}/errors`,
                        `import_job_${importResult.import_job_id}_errors.csv`
                      )
                    }
                  >
                    Download validation error CSV
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </SideSheet>

      {/* CONFIRM HARD DELETE DIALOG */}
      <Dialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete question from Question bank?"
        description={
          deleteTarget?.is_locked_by_published_paper
            ? 'This question is used in a published examination paper. Questions are never hard-deleted once used in a published paper — attempting hard deletion will be refused; deactivate the question instead.'
            : 'Unused questions not assigned to any paper set will be permanently deleted.'
        }
        confirmLabel="Confirm delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await apiAction(
              `/api/v1/question-bank/questions/${deleteTarget.id}`,
              'DELETE',
              undefined,
              'Hard-deleted unused question.'
            );
            setDeleteTarget(null);
            await loadWorkspace();
          } catch {
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
