'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, EmptyState } from '@campus-erp/ui';
import {
  ExamModulesAndPaperTab,
  QuestionWiseAndPerformanceTab,
} from './components/QuestionPaperAndAnalysisTabs';
import {
  ResultSheetsAndOutcomesTab,
  MonitoringAndSettingsTab,
  ReportsTab,
} from './components/ResultSheetsTemplatesAndReportsTabs';

type ResultAnalysisTab =
  | 'overview'
  | 'modules_paper'
  | 'question_wise'
  | 'result_sheets'
  | 'monitoring_settings'
  | 'reports';

const COURSE_LIST_COLS = [
  { key: 'course', label: 'Course Code & Title' },
  { key: 'kind', label: 'Kind & Credits' },
  { key: 'term_group', label: 'Semester & Group' },
  { key: 'faculty', label: 'Faculty' },
  { key: 'exams', label: 'Internal Exams' },
  { key: 'sheets', label: 'Result Sheets & Last Updated' },
  { key: 'actions', label: 'Actions' },
];

export default function ResultAnalysisAdminPage() {
  const [activeTab, setActiveTab] = useState<ResultAnalysisTab>('overview');
  const [fullScreenMode, setFullScreenMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters
  const [deptFilter, setDeptFilter] = useState('all');
  const [termFilter, setTermFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCourseCols, setVisibleCourseCols] = useState<string[]>(COURSE_LIST_COLS.map((c) => c.key));

  // Datasets
  const [overview, setOverview] = useState<any>(null);
  const [exams, setExams] = useState<any[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [examDetail, setExamDetail] = useState<any>(null);
  const [paperQuality, setPaperQuality] = useState<any>(null);
  const [questionWise, setQuestionWise] = useState<any>(null);

  const [sheets, setSheets] = useState<any[]>([]);
  const [selectedSheetId, setSelectedSheetId] = useState<string>('');
  const [sheetDetail, setSheetDetail] = useState<any>(null);
  const [updateRequests, setUpdateRequests] = useState<any[]>([]);
  const [outcomes, setOutcomes] = useState<any>(null);
  const [monitoring, setMonitoring] = useState<any>(null);
  const [settingsBundle, setSettingsBundle] = useState<any>(null);
  const [reports, setReports] = useState<any>(null);
  const [reportSectionId, setReportSectionId] = useState<string>('');

  // Print Preview SideSheet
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

  const loadExamBundle = useCallback(async (examId: string) => {
    if (!examId) return;
    const [det, qual, qwa] = await Promise.all([
      fetchJson(`/api/v1/result-analysis/exams/${examId}`),
      fetchJson(`/api/v1/result-analysis/exams/${examId}/paper-quality`),
      fetchJson(`/api/v1/result-analysis/exams/${examId}/question-wise-analysis`),
    ]);
    setExamDetail(det);
    setPaperQuality(qual);
    setQuestionWise(qwa);
  }, []);

  const loadSheetDetail = useCallback(async (sheetId: string, sortBy = 'roll_no', sortDir = 'asc') => {
    if (!sheetId) return;
    const det = await fetchJson(
      `/api/v1/result-analysis/result-sheets/${sheetId}?sort_by=${sortBy}&sort_dir=${sortDir}`
    );
    setSheetDetail(det);
    if (det?.offering_id) {
      const out = await fetchJson(`/api/v1/result-analysis/outcomes?offering_id=${det.offering_id}`);
      setOutcomes(out);
    }
  }, []);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const p = new URLSearchParams();
      if (deptFilter !== 'all') p.set('department_id', deptFilter);
      if (termFilter !== 'all') p.set('term_id', termFilter);
      if (sectionFilter !== 'all') p.set('section_id', sectionFilter);
      if (searchQuery.trim()) p.set('search', searchQuery.trim());
      const qs = p.toString();

      const [ov, exList, shList, reqList, mon, setB, rep] = await Promise.all([
        fetchJson(`/api/v1/result-analysis/overview${qs ? `?${qs}` : ''}`),
        fetchJson(`/api/v1/result-analysis/exams${qs ? `?${qs}&limit=100` : '?limit=100'}`),
        fetchJson(`/api/v1/result-analysis/result-sheets${qs ? `?${qs}` : ''}`),
        fetchJson('/api/v1/result-analysis/result-update-requests'),
        fetchJson('/api/v1/result-analysis/exam-monitoring'),
        fetchJson('/api/v1/result-analysis/settings'),
        fetchJson(
          `/api/v1/result-analysis/reports${reportSectionId ? `?section_id=${reportSectionId}` : ''}`
        ),
      ]);

      setOverview(ov);
      setExams(exList.data || []);
      setSheets(shList.data || []);
      setUpdateRequests(reqList.data || []);
      setMonitoring(mon);
      setSettingsBundle(setB);
      setReports(rep);
      if (!reportSectionId && ov?.lookups?.sections?.[0]?.id) {
        setReportSectionId(ov.lookups.sections[0].id);
      }

      const targetExam = selectedExamId || exList.data?.[0]?.id || '';
      if (targetExam) {
        setSelectedExamId(targetExam);
        await loadExamBundle(targetExam);
      }

      const targetSheet = selectedSheetId || shList.data?.[0]?.id || '';
      if (targetSheet) {
        setSelectedSheetId(targetSheet);
        await loadSheetDetail(targetSheet);
      } else if (ov?.course_list?.[0]?.offering_id) {
        const out = await fetchJson(`/api/v1/result-analysis/outcomes?offering_id=${ov.course_list[0].offering_id}`);
        setOutcomes(out);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load Result Analysis workspace.');
    } finally {
      setLoading(false);
    }
  }, [
    deptFilter,
    termFilter,
    sectionFilter,
    searchQuery,
    reportSectionId,
    selectedExamId,
    selectedSheetId,
    loadExamBundle,
    loadSheetDetail,
  ]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handlePrint = async (payload: Record<string, any>) => {
    const printed = await apiAction('/api/v1/result-analysis/print', 'POST', payload, 'Generated PDF via editable document template.');
    if (printed?.rendered_html) {
      setPrintPreviewHtml(printed.rendered_html);
    }
  };

  const kpis = overview?.kpis || {};
  const topRanks = overview?.top_rank_holders || [];
  const groupList = overview?.group_list || [];
  const courseList = overview?.course_list || [];
  const lookups = overview?.lookups || {};

  return (
    <div
      data-testid="result-analysis-admin-root"
      className={
        fullScreenMode
          ? 'fixed inset-0 z-50 overflow-y-auto bg-[#F4F6F3] p-4 sm:p-6 space-y-5'
          : 'space-y-5'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader
          title="Result analysis"
          purpose="Internal exam modules per course, question papers, marks entry, question-wise analysis, CO/PO attainment, result sheets, monitoring and reports."
        />
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setFullScreenMode((v) => !v)}
          >
            {fullScreenMode ? 'Exit full screen' : 'Full screen view'}
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded border border-[#B42318] bg-[#FCE9E7] px-4 py-2.5 text-xs text-[#B42318]">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="rounded border border-[#1F7A4D] bg-[#E5F3EB] px-4 py-2.5 text-xs text-[#1F7A4D]">
          {successMsg}
        </div>
      )}

      {/* Global Filter Bar */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm flex flex-wrap items-center gap-3 text-xs">
        <input
          type="search"
          aria-label="Search courses and exams"
          placeholder="Search course code or title..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="rounded border border-[#D5DBD7] px-3 py-1.5 w-56"
        />
        <select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
        >
          <option value="all">All departments</option>
          {(lookups.departments || []).map((d: any) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by semester"
          value={termFilter}
          onChange={(e) => setTermFilter(e.target.value)}
          className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
        >
          <option value="all">All semesters</option>
          {(lookups.terms || []).map((t: any) => (
            <option key={t.id} value={t.id}>
              {t.name} ({t.academic_year_label})
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by group"
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
        >
          <option value="all">All groups / sections</option>
          {(lookups.sections || []).map((s: any) => (
            <option key={s.id} value={s.id}>
              {s.program_code} — {s.name}
            </option>
          ))}
        </select>
      </section>

      {/* Main Navigation Tabs */}
      <div role="tablist" aria-label="Result analysis sections" className="flex flex-wrap gap-1.5 border-b border-[#D5DBD7] pb-2">
        {[
          { id: 'overview', label: 'Dashboard, groups & courses' },
          { id: 'modules_paper', label: 'Exam modules & question paper' },
          { id: 'question_wise', label: 'Question-wise & performance' },
          { id: 'result_sheets', label: 'Result sheets & outcomes' },
          { id: 'monitoring_settings', label: 'Exam monitoring & settings' },
          { id: 'reports', label: 'Reports' },
        ].map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={activeTab === t.id}
            onClick={() => setActiveTab(t.id as ResultAnalysisTab)}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
              activeTab === t.id
                ? 'bg-[#1E3A5F] text-white shadow-sm'
                : 'bg-white text-[#22272B] border border-[#D5DBD7] hover:bg-[#E6ECF3]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && !overview ? (
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-8 text-center text-sm text-[#5D676E]">
          Loading Result Analysis workspace...
        </div>
      ) : (
        <>
          {/* TAB 1: DASHBOARD OVERVIEW, TOP 3 RANK HOLDERS, GROUP LIST & COURSE LIST */}
          {activeTab === 'overview' && (
            <div data-testid="ra-overview-panel" className="space-y-6">
              {/* KPIs */}
              <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Course offerings</div>
                  <div className="mt-1 text-2xl font-bold text-[#1E3A5F]">{kpis.total_offerings ?? 0}</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Internal exams</div>
                  <div className="mt-1 text-2xl font-bold text-[#1E3A5F]">{kpis.total_exams ?? 0}</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Published sheets</div>
                  <div className="mt-1 text-2xl font-bold text-[#1F7A4D]">{kpis.published_result_sheets ?? 0}</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Pending unpublish requests</div>
                  <div className="mt-1 text-2xl font-bold text-[#E3A21A]">{kpis.pending_update_requests ?? 0}</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Overall pass %</div>
                  <div className="mt-1 text-2xl font-bold text-[#1F7A4D]">{kpis.overall_pass_percentage ?? '0.00'}%</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Avg CO attainment</div>
                  <div className="mt-1 text-2xl font-bold text-[#1E3A5F]">{kpis.avg_co_attainment ?? '0.00'}</div>
                </div>
              </section>

              {/* Admin Dashboard Top 3 Rank Holders */}
              <section
                data-testid="ra-top-rank-holders"
                className="rounded-lg border border-[#E3A21A] bg-[#FBF1DA]/50 p-4 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#22272B]">
                    Admin dashboard — Top 3 rank holders
                  </h2>
                  <Badge variant="attention">Merit Podium</Badge>
                </div>
                {topRanks.length === 0 ? (
                  <p className="text-xs text-[#5D676E]">Graded internal exam attempts will populate Top 3 rank holders.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {topRanks.map((rk: any) => (
                      <div key={rk.student_id} className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#E3A21A]">Rank #{rk.rank}</span>
                          <Badge variant="success">{rk.percentage}%</Badge>
                        </div>
                        <div className="mt-1 text-sm font-bold text-[#1E3A5F]">{rk.student_name}</div>
                        <div className="text-xs text-[#5D676E]">
                          {rk.erp_id} · {rk.program_code} ({rk.section_name})
                        </div>
                        <div className="mt-1 text-xs font-medium text-[#22272B]">
                          Score: {rk.obtained_marks} / {rk.max_marks} ({rk.exams_appeared} exams)
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Group List */}
              <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
                <h2 className="text-base font-semibold text-[#22272B]">Group list — Result analysis overview</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {groupList.map((g: any) => (
                    <div key={g.section_id} className="rounded-lg border border-[#D5DBD7] bg-[#F4F6F3]/60 p-3.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#1E3A5F]">
                          {g.program_code} · {g.section_name}
                        </span>
                        <Badge variant="info">{g.term_name}</Badge>
                      </div>
                      <div className="text-xs text-[#5D676E]">{g.department_name}</div>
                      <div className="text-xs text-[#22272B] pt-1">
                        {g.student_count} students · {g.offerings_count} courses · {g.exams_count} exams ·{' '}
                        {g.published_result_sheets} published sheets
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Course List */}
              <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-[#22272B]">Course list — Exam management overview</h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {COURSE_LIST_COLS.map((c) => (
                      <label key={c.key} className="inline-flex items-center gap-1 text-[#5D676E]">
                        <input
                          type="checkbox"
                          checked={visibleCourseCols.includes(c.key)}
                          onChange={(e) => {
                            if (e.target.checked) setVisibleCourseCols([...visibleCourseCols, c.key]);
                            else if (visibleCourseCols.length > 2)
                              setVisibleCourseCols(visibleCourseCols.filter((k) => k !== c.key));
                          }}
                        />
                        {c.label}
                      </label>
                    ))}
                  </div>
                </div>

                {courseList.length === 0 ? (
                  <EmptyState
                    title="No courses match current filters"
                    description="Clear filters or add course offerings in Courses to begin internal result analysis."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
                      <thead className="bg-[#F4F6F3] text-left text-xs font-semibold text-[#5D676E]">
                        <tr>
                          {visibleCourseCols.includes('course') && <th className="px-3 py-2">Course</th>}
                          {visibleCourseCols.includes('kind') && <th className="px-3 py-2">Kind & Credits</th>}
                          {visibleCourseCols.includes('term_group') && <th className="px-3 py-2">Semester & Group</th>}
                          {visibleCourseCols.includes('faculty') && <th className="px-3 py-2">Faculty</th>}
                          {visibleCourseCols.includes('exams') && <th className="px-3 py-2">Internal Exams</th>}
                          {visibleCourseCols.includes('sheets') && <th className="px-3 py-2">Sheets & Last Updated</th>}
                          {visibleCourseCols.includes('actions') && <th className="px-3 py-2">Actions</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D5DBD7]">
                        {courseList.map((c: any) => (
                          <tr key={c.offering_id} className="hover:bg-[#F4F6F3]/40">
                            {visibleCourseCols.includes('course') && (
                              <td className="px-3 py-2.5">
                                <div className="font-bold text-[#1E3A5F]">{c.course_code}</div>
                                <div className="text-xs text-[#22272B]">{c.course_title}</div>
                              </td>
                            )}
                            {visibleCourseCols.includes('kind') && (
                              <td className="px-3 py-2.5">
                                <Badge variant="neutral">{c.course_kind}</Badge> · {c.credits} Cr
                              </td>
                            )}
                            {visibleCourseCols.includes('term_group') && (
                              <td className="px-3 py-2.5 text-xs">
                                {c.term_name} · {c.section_name || 'All'}
                              </td>
                            )}
                            {visibleCourseCols.includes('faculty') && (
                              <td className="px-3 py-2.5 text-xs">{c.faculty_names}</td>
                            )}
                            {visibleCourseCols.includes('exams') && (
                              <td className="px-3 py-2.5">
                                {c.exams_count} modules ({c.published_exams_count} published)
                              </td>
                            )}
                            {visibleCourseCols.includes('sheets') && (
                              <td className="px-3 py-2.5 text-xs">
                                <div>{c.published_sheets_count} published sheets</div>
                                {c.last_marks_update_at_ist && (
                                  <div className="text-[#5D676E]">Updated: {c.last_marks_update_at_ist}</div>
                                )}
                              </td>
                            )}
                            {visibleCourseCols.includes('actions') && (
                              <td className="px-3 py-2.5">
                                <div className="flex flex-wrap gap-1.5">
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => setActiveTab('modules_paper')}
                                  >
                                    Modules
                                  </Button>
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => setActiveTab('question_wise')}
                                  >
                                    Marks
                                  </Button>
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => setActiveTab('result_sheets')}
                                  >
                                    Result sheet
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

          {activeTab === 'modules_paper' && (
            <ExamModulesAndPaperTab
              exams={exams}
              examDetail={examDetail}
              paperQuality={paperQuality}
              selectedExamId={selectedExamId}
              onSelectExam={async (id) => {
                setSelectedExamId(id);
                await loadExamBundle(id);
              }}
              lookups={lookups}
              apiAction={apiAction}
              onReload={loadAll}
              onPrint={handlePrint}
            />
          )}

          {activeTab === 'question_wise' && (
            <QuestionWiseAndPerformanceTab
              analysis={questionWise}
              selectedExamId={selectedExamId}
              exams={exams}
              onSelectExam={async (id) => {
                setSelectedExamId(id);
                await loadExamBundle(id);
              }}
              apiAction={apiAction}
              onReload={loadAll}
              onPrint={handlePrint}
            />
          )}

          {activeTab === 'result_sheets' && (
            <ResultSheetsAndOutcomesTab
              sheets={sheets}
              sheetDetail={sheetDetail}
              selectedSheetId={selectedSheetId}
              onSelectSheet={async (id, sb, sd) => {
                setSelectedSheetId(id);
                await loadSheetDetail(id, sb, sd);
              }}
              updateRequests={updateRequests}
              outcomes={outcomes}
              lookups={lookups}
              apiAction={apiAction}
              onReload={loadAll}
              onPrint={handlePrint}
            />
          )}

          {activeTab === 'monitoring_settings' && (
            <MonitoringAndSettingsTab
              monitoring={monitoring}
              settingsBundle={settingsBundle}
              lookups={lookups}
              apiAction={apiAction}
              onReload={loadAll}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsTab
              reports={reports}
              lookups={lookups}
              selectedGroupSectionId={reportSectionId}
              onSelectGroupSection={async (secId) => {
                setReportSectionId(secId);
                const rep = await fetchJson(`/api/v1/result-analysis/reports?section_id=${secId}`);
                setReports(rep);
              }}
              onPrint={handlePrint}
            />
          )}
        </>
      )}

      {/* Printable Document Template HTML/PDF Preview Drawer */}
      <SideSheet
        isOpen={Boolean(printPreviewHtml)}
        onClose={() => setPrintPreviewHtml(null)}
        title="Rendered document_template PDF preview"
      >
        <div
          data-testid="ra-print-preview-content"
          className="rounded border border-[#D5DBD7] bg-white p-4 text-xs prose max-w-none"
          dangerouslySetInnerHTML={{ __html: printPreviewHtml || '' }}
        />
      </SideSheet>
    </div>
  );
}
