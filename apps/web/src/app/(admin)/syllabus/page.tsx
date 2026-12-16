'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';
import {
  SyllabusOutcomesTab,
  SyllabusAccessAndSettingsTab,
} from './components/OutcomesAndAccessTabs';

type SyllabusTab = 'overview_topics' | 'outcomes' | 'access_visibility';

export default function SyllabusAdminPage() {
  const [activeTab, setActiveTab] = useState<SyllabusTab>('overview_topics');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [overview, setOverview] = useState<any>(null);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [courseTree, setCourseTree] = useState<any>(null);

  // Filters & column chooser
  const [deptFilter, setDeptFilter] = useState('all');
  const [topicSearch, setTopicSearch] = useState('');
  const [showPlannedHoursCol, setShowPlannedHoursCol] = useState(true);
  const [showInstructorCol, setShowInstructorCol] = useState(true);
  const [showCoverageCol, setShowCoverageCol] = useState(true);

  // Side Sheet: Add Unit
  const [showAddUnitSheet, setShowAddUnitSheet] = useState(false);
  const [unitSeq, setUnitSeq] = useState('1');
  const [unitTitle, setUnitTitle] = useState('');
  const [unitHours, setUnitHours] = useState('12.0');
  const [unitTypeId, setUnitTypeId] = useState('');

  // Side Sheet: Add Topic or Subtopic
  const [showAddTopicSheet, setShowAddTopicSheet] = useState(false);
  const [topicUnitId, setTopicUnitId] = useState('');
  const [topicParentId, setTopicParentId] = useState<string>('');
  const [topicParentTitle, setTopicParentTitle] = useState<string>('');
  const [topicSeq, setTopicSeq] = useState('1');
  const [topicTitle, setTopicTitle] = useState('');
  const [topicHours, setTopicHours] = useState('2.0');
  const [topicInstructorId, setTopicInstructorId] = useState('');

  // Side Sheet: Import Syllabus CSV
  const [showImportSheet, setShowImportSheet] = useState(false);
  const [importCsv, setImportCsv] = useState('');
  const [importResult, setImportResult] = useState<any>(null);

  // Destructive confirmation dialog
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<{
    kind: 'unit' | 'topic';
    id: string;
    title: string;
  } | null>(null);

  const fetchJson = async (url: string) => {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || body.message || `HTTP ${res.status}`);
    }
    return res.json();
  };

  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const qs = deptFilter !== 'all' ? `?department_id=${encodeURIComponent(deptFilter)}` : '';
      const ov = await fetchJson(`/api/v1/syllabus/overview${qs}`);
      setOverview(ov);

      const courses = ov?.lookups?.courses || [];
      if (courses.length > 0) {
        setSelectedCourseId((prev) => (prev && courses.some((c: any) => c.id === prev) ? prev : courses[0].id));
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load Syllabus workspace.');
    } finally {
      setLoading(false);
    }
  }, [deptFilter]);

  const loadCourseTree = useCallback(async () => {
    if (!selectedCourseId) {
      setCourseTree(null);
      return;
    }
    try {
      const tree = await fetchJson(`/api/v1/syllabus/courses/${selectedCourseId}/tree`);
      setCourseTree(tree);
    } catch (err: any) {
      setError(err.message || 'Could not load course syllabus structure.');
    }
  }, [selectedCourseId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadCourseTree();
  }, [loadCourseTree]);

  const refreshAll = async () => {
    await loadOverview();
    await loadCourseTree();
  };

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
      setError(err.message || 'Download failed');
    }
  };

  const openAddUnit = () => {
    const nextSeq = (courseTree?.units?.length || 0) + 1;
    setUnitSeq(String(nextSeq));
    setUnitTitle('');
    setUnitHours('12.0');
    setUnitTypeId('');
    setShowAddUnitSheet(true);
  };

  const handleCreateUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !unitTitle.trim()) return;
    await apiAction(
      '/api/v1/syllabus/units',
      'POST',
      {
        course_id: selectedCourseId,
        seq: Number(unitSeq) || 1,
        title: unitTitle.trim(),
        planned_hours: unitHours || null,
        syllabus_type_id: unitTypeId || null,
      },
      `Added syllabus unit '${unitTitle.trim()}'.`
    );
    setShowAddUnitSheet(false);
    await refreshAll();
  };

  const openAddTopic = (unitId?: string, parentTopic?: { id: string; title: string }) => {
    const defaultUnitId = unitId || courseTree?.units?.[0]?.id || '';
    setTopicUnitId(defaultUnitId);
    setTopicParentId(parentTopic?.id || '');
    setTopicParentTitle(parentTopic?.title || '');
    setTopicSeq('1');
    setTopicTitle('');
    setTopicHours('2.0');
    setTopicInstructorId('');
    setShowAddTopicSheet(true);
  };

  const handleCreateTopicOrSubtopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicTitle.trim()) return;

    if (topicParentId) {
      await apiAction(
        `/api/v1/syllabus/topics/${topicParentId}/subtopics`,
        'POST',
        {
          seq: Number(topicSeq) || 1,
          title: topicTitle.trim(),
          planned_hours: topicHours || null,
          instructor_employee_id: topicInstructorId || null,
        },
        `Added subtopic '${topicTitle.trim()}'.`
      );
    } else {
      await apiAction(
        '/api/v1/syllabus/topics',
        'POST',
        {
          unit_id: topicUnitId,
          seq: Number(topicSeq) || 1,
          title: topicTitle.trim(),
          planned_hours: topicHours || null,
          instructor_employee_id: topicInstructorId || null,
        },
        `Added topic '${topicTitle.trim()}'.`
      );
    }
    setShowAddTopicSheet(false);
    await refreshAll();
  };

  const handleAssignInstructorInline = async (topicId: string, employeeId: string) => {
    await apiAction(
      `/api/v1/syllabus/topics/${topicId}/assign-instructor`,
      'POST',
      { instructor_employee_id: employeeId || null },
      'Updated topic instructor assignment.'
    );
    await loadCourseTree();
    await loadOverview();
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteItem) return;
    if (confirmDeleteItem.kind === 'unit') {
      await apiAction(`/api/v1/syllabus/units/${confirmDeleteItem.id}`, 'DELETE', undefined, 'Deleted syllabus unit.');
    } else {
      await apiAction(`/api/v1/syllabus/topics/${confirmDeleteItem.id}`, 'DELETE', undefined, 'Deleted topic.');
    }
    setConfirmDeleteItem(null);
    await refreshAll();
  };

  const handleImportSyllabus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importCsv.trim()) return;
    const res = await apiAction(
      '/api/v1/syllabus/import',
      'POST',
      { csv: importCsv, mode: 'upsert' },
      'Processed syllabus CSV import.'
    );
    setImportResult(res);
    await refreshAll();
  };

  const handleImportFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImportCsv(reader.result);
    };
    reader.readAsText(f);
  };

  const downloadImportErrorCsv = () => {
    if (!importResult?.error_csv) return;
    const blob = new Blob([importResult.error_csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `syllabus_import_errors_${importResult.import_job_id || 'report'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const kpis = overview?.kpis || {};
  const lookups = overview?.lookups || {};
  const employees: any[] = lookups?.employees || [];

  const filteredUnits = (courseTree?.units || []).map((u: any) => {
    if (!topicSearch.trim()) return u;
    const q = topicSearch.trim().toLowerCase();
    const matchedTopics = (u.topics || []).filter(
      (t: any) =>
        t.title.toLowerCase().includes(q) ||
        u.title.toLowerCase().includes(q) ||
        (t.subtopics || []).some((st: any) => st.title.toLowerCase().includes(q))
    );
    return { ...u, topics: matchedTopics };
  });

  return (
    <div className="space-y-6">
      {/* PAGE HEADER */}
      <PageHeader
        title="Syllabus"
        purpose="Manage syllabus units, topics and sub-topics, import syllabus structures, assign topic instructors, configure CO and LO visibility, and control syllabus edit access."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" onClick={openAddUnit} disabled={!selectedCourseId}>
              + Add unit
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openAddTopic()}
              disabled={!courseTree?.units?.length}
            >
              + Add topic
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setShowImportSheet(true)}>
              Import syllabus
            </Button>
            {selectedCourseId && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  apiAction(
                    '/api/v1/syllabus/print',
                    'POST',
                    { course_id: selectedCourseId },
                    'Rendered official course syllabus PDF.'
                  )
                }
              >
                Print PDF
              </Button>
            )}
          </div>
        }
      />

      {/* FEEDBACK BANNERS */}
      {error && (
        <div role="alert" className="rounded-md border border-[#B42318] bg-[#FCE9E7] px-4 py-3 text-sm text-[#B42318]">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="rounded-md border border-[#1F7A4D] bg-[#E5F3EB] px-4 py-3 text-sm text-[#1F7A4D]">
          {successMsg}
        </div>
      )}

      {/* SECTION TABS */}
      <nav aria-label="Syllabus sections" className="flex flex-wrap gap-2 border-b border-[#D5DBD7] pb-2">
        {[
          { id: 'overview_topics', label: 'Syllabus Overview & Topics' },
          { id: 'outcomes', label: 'Course & Learning Outcomes (CO & LO)' },
          { id: 'access_visibility', label: 'Syllabus Edit Access & Student Visibility' },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as SyllabusTab)}
              className={`rounded-t px-3.5 py-2 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
                active
                  ? 'border-b-2 border-[#E3A21A] bg-white text-[#1E3A5F] font-semibold'
                  : 'text-[#5D676E] hover:text-[#22272B]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: SYLLABUS MANAGEMENT OVERVIEW, UNITS, TOPICS, SUBTOPICS & TOPIC INSTRUCTOR ASSIGNMENT */}
      {activeTab === 'overview_topics' && (
        <div data-testid="syllabus-overview-topics-panel" className="space-y-6">
          {/* OVERVIEW KPI STRIP */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
              <div className="text-xs text-[#5D676E]">Courses with syllabus</div>
              <div className="mt-1 text-xl font-bold text-[#22272B]">{kpis.courses_with_syllabus ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
              <div className="text-xs text-[#5D676E]">Syllabus units</div>
              <div className="mt-1 text-xl font-bold text-[#1E3A5F]">{kpis.total_units ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
              <div className="text-xs text-[#5D676E]">Topics</div>
              <div className="mt-1 text-xl font-bold text-[#1E3A5F]">{kpis.total_topics ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
              <div className="text-xs text-[#5D676E]">Sub-topics</div>
              <div className="mt-1 text-xl font-bold text-[#22272B]">{kpis.total_subtopics ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
              <div className="text-xs text-[#5D676E]">Topics with instructor</div>
              <div className="mt-1 text-xl font-bold text-[#1F7A4D]">{kpis.topics_with_instructor ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
              <div className="text-xs text-[#5D676E]">COs / LOs</div>
              <div className="mt-1 text-xl font-bold text-[#22272B]">
                {kpis.total_course_outcomes ?? 0} / {kpis.total_learning_outcomes ?? 0}
              </div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
              <div className="text-xs text-[#5D676E]">Edit access open</div>
              <div className="mt-1 text-xl font-bold text-[#22272B]">
                {kpis.open_offerings_count ?? 0} open · {kpis.closed_offerings_count ?? 0} closed
              </div>
            </div>
          </div>

          {/* FILTER BAR & COLUMN CHOOSER */}
          <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <select
                aria-label="Filter syllabus by department"
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="rounded border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm"
              >
                <option value="all">All departments</option>
                {(lookups.departments || []).map((d: any) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Select course syllabus"
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="rounded border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm font-medium text-[#22272B]"
              >
                {(lookups.courses || []).length === 0 && <option value="">No active courses</option>}
                {(lookups.courses || []).map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.title} ({c.credits} cr)
                  </option>
                ))}
              </select>

              <input
                type="search"
                value={topicSearch}
                onChange={(e) => setTopicSearch(e.target.value)}
                placeholder="Search units, topics or sub-topics..."
                aria-label="Search units, topics or sub-topics"
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D5DBD7] pt-3 text-xs text-[#5D676E]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-medium text-[#22272B]">Columns:</span>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPlannedHoursCol}
                    onChange={(e) => setShowPlannedHoursCol(e.target.checked)}
                  />
                  Planned hours
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showInstructorCol}
                    onChange={(e) => setShowInstructorCol(e.target.checked)}
                  />
                  Topic instructor
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showCoverageCol}
                    onChange={(e) => setShowCoverageCol(e.target.checked)}
                  />
                  Coverage status
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedCourseId && (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        downloadCsv(
                          `/api/v1/syllabus/units/export?course_id=${selectedCourseId}`,
                          'syllabus_units.csv'
                        )
                      }
                    >
                      Export units CSV
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        downloadCsv(
                          `/api/v1/syllabus/topics/export?course_id=${selectedCourseId}`,
                          'syllabus_topics.csv'
                        )
                      }
                    >
                      Export topics CSV
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* COURSE EDIT ACCESS BANNER */}
          {courseTree && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D5DBD7] bg-white px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[#22272B]">
                  {courseTree.course.code} — {courseTree.course.title}
                </span>
                {courseTree.edit_access_open ? (
                  <Badge variant="success">Syllabus edit access: Open</Badge>
                ) : (
                  <Badge variant="danger">Syllabus edit access: Closed (Admins only)</Badge>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('access_visibility')}
                className="text-xs font-medium text-[#1E3A5F] hover:underline"
              >
                Manage edit access &amp; student CO/LO visibility →
              </button>
            </div>
          )}

          {/* HIERARCHICAL UNITS -> TOPICS -> SUBTOPICS */}
          {loading ? (
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-8 text-center text-sm text-[#5D676E]">
              Loading syllabus units, topics, and sub-topics...
            </div>
          ) : filteredUnits.length === 0 ? (
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-8 text-center space-y-2">
              <p className="text-sm font-medium text-[#22272B]">No syllabus units added for this course yet.</p>
              <p className="text-xs text-[#5D676E]">
                Click &ldquo;+ Add unit&rdquo; or &ldquo;Import syllabus&rdquo; above to populate units, topics, and sub-topics.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredUnits.map((unit: any) => (
                <section key={unit.id} className="rounded-lg border border-[#D5DBD7] bg-white overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F4F6F3] px-4 py-3 border-b border-[#D5DBD7]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#23362F]">
                        Unit {unit.seq}: {unit.title}
                      </span>
                      {unit.syllabus_type_label && <Badge variant="info">{unit.syllabus_type_label}</Badge>}
                      {showPlannedHoursCol && unit.planned_hours && (
                        <Badge variant="neutral">{unit.planned_hours} hrs</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="secondary" size="sm" onClick={() => openAddTopic(unit.id)}>
                        + Add topic
                      </Button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteItem({ kind: 'unit', id: unit.id, title: `Unit ${unit.seq}: ${unit.title}` })
                        }
                        className="text-xs font-medium text-[#B42318] hover:underline px-1"
                      >
                        Delete unit
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
                      <thead className="bg-white text-left font-semibold text-[#5D676E]">
                        <tr>
                          <th className="px-4 py-2">Topic / Sub-topic</th>
                          {showPlannedHoursCol && <th className="px-4 py-2">Planned Hours</th>}
                          {showInstructorCol && <th className="px-4 py-2">Assigned Instructor</th>}
                          {showCoverageCol && <th className="px-4 py-2">Status</th>}
                          <th className="px-4 py-2 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D5DBD7] bg-white">
                        {(unit.topics || []).length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-4 text-center text-xs text-[#5D676E]">
                              No topics in this unit yet. Click &ldquo;+ Add topic&rdquo; to add one.
                            </td>
                          </tr>
                        ) : (
                          (unit.topics || []).map((tp: any) => (
                            <React.Fragment key={tp.id}>
                              {/* Parent Topic Row */}
                              <tr className="hover:bg-[#F4F6F3]/50">
                                <td className="px-4 py-2.5 font-medium text-[#22272B]">
                                  {unit.seq}.{tp.seq} {tp.title}
                                </td>
                                {showPlannedHoursCol && (
                                  <td className="px-4 py-2.5 text-[#5D676E]">{tp.planned_hours || '-'} hrs</td>
                                )}
                                {showInstructorCol && (
                                  <td className="px-4 py-2.5">
                                    <select
                                      aria-label={`Assign instructor to ${tp.title}`}
                                      value={tp.instructor_employee_id || ''}
                                      onChange={(e) => handleAssignInstructorInline(tp.id, e.target.value)}
                                      className="rounded border border-[#D5DBD7] bg-white px-2 py-1 text-xs text-[#22272B]"
                                    >
                                      <option value="">Unassigned</option>
                                      {employees.map((emp) => (
                                        <option key={emp.id} value={emp.id}>
                                          {emp.full_name} ({emp.employee_code})
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                )}
                                {showCoverageCol && (
                                  <td className="px-4 py-2.5">
                                    {tp.is_covered ? (
                                      <Badge variant="success">Covered</Badge>
                                    ) : (
                                      <Badge variant="neutral">Planned</Badge>
                                    )}
                                  </td>
                                )}
                                <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-2">
                                  <button
                                    type="button"
                                    onClick={() => openAddTopic(unit.id, { id: tp.id, title: tp.title })}
                                    className="text-xs font-medium text-[#1E3A5F] hover:underline"
                                  >
                                    + Add subtopic
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmDeleteItem({ kind: 'topic', id: tp.id, title: tp.title })
                                    }
                                    className="text-xs font-medium text-[#B42318] hover:underline"
                                  >
                                    Delete
                                  </button>
                                </td>
                              </tr>

                              {/* Nested Subtopic Rows */}
                              {(tp.subtopics || []).map((sub: any) => (
                                <tr key={sub.id} className="bg-[#F4F6F3]/40">
                                  <td className="pl-10 pr-4 py-2 text-[#22272B]">
                                    <span className="text-xs font-semibold text-[#5D676E] mr-1.5">
                                      ↳ {unit.seq}.{tp.seq}.{sub.seq}
                                    </span>
                                    {sub.title}
                                  </td>
                                  {showPlannedHoursCol && (
                                    <td className="px-4 py-2 text-xs text-[#5D676E]">
                                      {sub.planned_hours || '-'} hrs
                                    </td>
                                  )}
                                  {showInstructorCol && (
                                    <td className="px-4 py-2">
                                      <select
                                        aria-label={`Assign instructor to subtopic ${sub.title}`}
                                        value={sub.instructor_employee_id || ''}
                                        onChange={(e) => handleAssignInstructorInline(sub.id, e.target.value)}
                                        className="rounded border border-[#D5DBD7] bg-white px-2 py-1 text-xs text-[#22272B]"
                                      >
                                        <option value="">Unassigned</option>
                                        {employees.map((emp) => (
                                          <option key={emp.id} value={emp.id}>
                                            {emp.full_name} ({emp.employee_code})
                                          </option>
                                        ))}
                                      </select>
                                    </td>
                                  )}
                                  {showCoverageCol && (
                                    <td className="px-4 py-2">
                                      {sub.is_covered ? (
                                        <Badge variant="success">Covered</Badge>
                                      ) : (
                                        <Badge variant="neutral">Sub-topic</Badge>
                                      )}
                                    </td>
                                  )}
                                  <td className="px-4 py-2 text-right">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmDeleteItem({ kind: 'topic', id: sub.id, title: sub.title })
                                      }
                                      className="text-xs font-medium text-[#B42318] hover:underline"
                                    >
                                      Delete
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </React.Fragment>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: VIEW COURSE OUTCOME & LEARNING OUTCOME + CO ORDERING */}
      {activeTab === 'outcomes' && (
        <SyllabusOutcomesTab
          selectedCourseId={selectedCourseId}
          setSelectedCourseId={setSelectedCourseId}
          courseTree={courseTree}
          lookups={lookups}
          apiAction={apiAction}
          downloadCsv={downloadCsv}
          onRefreshTree={loadCourseTree}
        />
      )}

      {/* TAB 3: TOGGLE SYLLABUS EDIT ACCESS & STUDENT WEB APP CO/LO VISIBILITY */}
      {activeTab === 'access_visibility' && (
        <SyllabusAccessAndSettingsTab
          outcomeVisibility={overview?.outcome_visibility}
          templates={overview?.templates || []}
          lookups={lookups}
          selectedCourseId={selectedCourseId}
          apiAction={apiAction}
          downloadCsv={downloadCsv}
          onRefreshParent={refreshAll}
        />
      )}

      {/* SIDE SHEET: ADD SYLLABUS UNIT */}
      {showAddUnitSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add syllabus unit"
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
        >
          <div className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#D5DBD7] pb-3">
              <h2 className="text-lg font-semibold text-[#22272B]">Add Syllabus Unit</h2>
              <button
                type="button"
                onClick={() => setShowAddUnitSheet(false)}
                className="text-sm text-[#5D676E] hover:text-[#22272B]"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleCreateUnit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="su-seq" className="block text-xs font-medium text-[#5D676E] mb-1">
                    Unit sequence
                  </label>
                  <input
                    id="su-seq"
                    type="number"
                    min={1}
                    required
                    value={unitSeq}
                    onChange={(e) => setUnitSeq(e.target.value)}
                    className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="su-hours" className="block text-xs font-medium text-[#5D676E] mb-1">
                    Planned hours
                  </label>
                  <input
                    id="su-hours"
                    type="number"
                    step="0.5"
                    min={0}
                    value={unitHours}
                    onChange={(e) => setUnitHours(e.target.value)}
                    className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="su-title" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Unit title
                </label>
                <input
                  id="su-title"
                  type="text"
                  required
                  value={unitTitle}
                  onChange={(e) => setUnitTitle(e.target.value)}
                  placeholder="e.g. Unit 3: Concurrency & Transaction Recovery"
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="su-type" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Custom syllabus type
                </label>
                <select
                  id="su-type"
                  value={unitTypeId}
                  onChange={(e) => setUnitTypeId(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="">Default</option>
                  {(lookups.custom_syllabus_types || []).map((st: any) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 border-t border-[#D5DBD7] pt-4">
                <Button type="button" variant="secondary" size="sm" onClick={() => setShowAddUnitSheet(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Save unit
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SIDE SHEET: ADD TOPIC OR SUBTOPIC */}
      {showAddTopicSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add topic or subtopic"
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
        >
          <div className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#D5DBD7] pb-3">
              <h2 className="text-lg font-semibold text-[#22272B]">
                {topicParentId ? 'Add Sub-topic' : 'Add Syllabus Topic'}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddTopicSheet(false)}
                className="text-sm text-[#5D676E] hover:text-[#22272B]"
              >
                Close
              </button>
            </div>

            {topicParentId && (
              <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-2.5 text-xs text-[#22272B]">
                Parent topic: <strong>{topicParentTitle}</strong>
              </div>
            )}

            <form onSubmit={handleCreateTopicOrSubtopic} className="space-y-3">
              {!topicParentId && (
                <div>
                  <label htmlFor="tp-unit" className="block text-xs font-medium text-[#5D676E] mb-1">
                    Syllabus unit
                  </label>
                  <select
                    id="tp-unit"
                    required
                    value={topicUnitId}
                    onChange={(e) => setTopicUnitId(e.target.value)}
                    className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                  >
                    {(courseTree?.units || []).map((u: any) => (
                      <option key={u.id} value={u.id}>
                        Unit {u.seq}: {u.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tp-seq" className="block text-xs font-medium text-[#5D676E] mb-1">
                    Sequence no.
                  </label>
                  <input
                    id="tp-seq"
                    type="number"
                    min={1}
                    value={topicSeq}
                    onChange={(e) => setTopicSeq(e.target.value)}
                    className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="tp-hours" className="block text-xs font-medium text-[#5D676E] mb-1">
                    Planned hours
                  </label>
                  <input
                    id="tp-hours"
                    type="number"
                    step="0.5"
                    min={0}
                    value={topicHours}
                    onChange={(e) => setTopicHours(e.target.value)}
                    className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="tp-title" className="block text-xs font-medium text-[#5D676E] mb-1">
                  {topicParentId ? 'Sub-topic title' : 'Topic title'}
                </label>
                <input
                  id="tp-title"
                  type="text"
                  required
                  value={topicTitle}
                  onChange={(e) => setTopicTitle(e.target.value)}
                  placeholder="Enter topic title..."
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="tp-inst" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Assign instructor (optional)
                </label>
                <select
                  id="tp-inst"
                  value={topicInstructorId}
                  onChange={(e) => setTopicInstructorId(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="">Unassigned</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.full_name} ({emp.employee_code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#D5DBD7] pt-4">
                <Button type="button" variant="secondary" size="sm" onClick={() => setShowAddTopicSheet(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  {topicParentId ? 'Save sub-topic' : 'Save topic'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SIDE SHEET: IMPORT SYLLABUS CSV */}
      {showImportSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Import syllabus CSV"
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
        >
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#D5DBD7] pb-3">
              <h2 className="text-lg font-semibold text-[#22272B]">Import Syllabus (CSV)</h2>
              <button
                type="button"
                onClick={() => setShowImportSheet(false)}
                className="text-sm text-[#5D676E] hover:text-[#22272B]"
              >
                Close
              </button>
            </div>

            <div className="flex items-center justify-between rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 text-xs">
              <span>Download the syllabus CSV template (units, topics, sub-topics &amp; instructors):</span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  downloadCsv('/api/v1/syllabus/import/template', 'syllabus_import_template.csv')
                }
              >
                Download CSV template
              </Button>
            </div>

            <form onSubmit={handleImportSyllabus} className="space-y-3">
              <label className="block text-xs font-medium text-[#5D676E]">
                Choose CSV file:
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleImportFileUpload}
                  className="ml-2 text-xs text-[#22272B]"
                />
              </label>
              <textarea
                rows={5}
                value={importCsv}
                onChange={(e) => setImportCsv(e.target.value)}
                placeholder="course_code,unit_seq,unit_title,unit_planned_hours,syllabus_type_code,topic_seq,topic_title,subtopic_seq,subtopic_title,planned_hours,instructor_employee_code"
                aria-label="Syllabus CSV content"
                className="w-full rounded border border-[#D5DBD7] p-3 font-mono text-xs"
              />

              {importResult && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge variant="success">{importResult.ok_rows} imported</Badge>
                  {importResult.error_rows > 0 && (
                    <>
                      <Badge variant="danger">{importResult.error_rows} errors</Badge>
                      <button
                        type="button"
                        onClick={downloadImportErrorCsv}
                        className="font-medium text-[#B42318] underline"
                      >
                        Download error CSV
                      </button>
                    </>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-[#D5DBD7] pt-4">
                <Button type="button" variant="secondary" size="sm" onClick={() => setShowImportSheet(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={!importCsv.trim()}>
                  Import syllabus
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRMATION DIALOG FOR DESTRUCTIVE DELETE */}
      {confirmDeleteItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm syllabus deletion"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-[#22272B]">Delete {confirmDeleteItem.title}?</h3>
            <p className="text-sm text-[#5D676E]">
              {confirmDeleteItem.kind === 'unit'
                ? 'Deleting this unit also removes all topics and sub-topics inside it.'
                : 'Deleting this topic removes it and any nested sub-topics.'}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setConfirmDeleteItem(null)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleConfirmDelete}>
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
