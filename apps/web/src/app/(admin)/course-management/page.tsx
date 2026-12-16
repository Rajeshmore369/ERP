'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';
import { ElectivesAndBatchesTab } from './components/ElectivesAndBatchesTab';
import {
  FacultyAssignmentAndImportTab,
  CourseReportsAndTemplatesTab,
} from './components/FacultyAndReportsTabs';

type CourseManagementTab = 'overview_courses' | 'electives_batches' | 'faculty_import' | 'reports';
type CourseSheetPreset = 'theory_regular' | 'theory_elective' | 'practical' | null;

export default function CourseManagementAdminPage() {
  const [activeTab, setActiveTab] = useState<CourseManagementTab>('overview_courses');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [overview, setOverview] = useState<any>(null);
  const [offeringsData, setOfferingsData] = useState<{ data: any[]; total: number }>({ data: [], total: 0 });
  const [coursesData, setCoursesData] = useState<{ data: any[]; total: number }>({ data: [], total: 0 });

  // Filters, sort, pagination & column chooser for Group / Semester Courses list
  const [search, setSearch] = useState('');
  const [ayFilter, setAyFilter] = useState('all');
  const [termFilter, setTermFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState('all');
  const [electiveFilter, setElectiveFilter] = useState('all');
  const [experientialFilter, setExperientialFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'code' | 'title' | 'credits'>('code');
  const [page, setPage] = useState(1);

  // Column chooser toggles
  const [showCreditsCol, setShowCreditsCol] = useState(true);
  const [showExperientialCol, setShowExperientialCol] = useState(true);
  const [showFacultyCol, setShowFacultyCol] = useState(true);
  const [showEnrollmentCol, setShowEnrollmentCol] = useState(true);

  // Side Sheet: Add Theory (Regular), Add Theory (Elective), Add Practical Subject / Course
  const [courseSheetPreset, setCourseSheetPreset] = useState<CourseSheetPreset>(null);
  const [formDeptId, setFormDeptId] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formCredits, setFormCredits] = useState('3.0');
  const [formCourseKind, setFormCourseKind] = useState<'theory' | 'practical'>('theory');
  const [formIsElective, setFormIsElective] = useState(false);
  const [formIsExperiential, setFormIsExperiential] = useState(false);
  const [formCustomTypeId, setFormCustomTypeId] = useState('');
  const [formProgramId, setFormProgramId] = useState('');
  const [formTermNo, setFormTermNo] = useState('1');
  const [formTermId, setFormTermId] = useState('');
  const [formSectionId, setFormSectionId] = useState('');
  const [formFacultyId, setFormFacultyId] = useState('');
  const [formSkillIds, setFormSkillIds] = useState<string[]>([]);

  // Side Sheet: Get Subjects / Courses from Previous Academic Year
  const [showCopySheet, setShowCopySheet] = useState(false);
  const [copySourceAyId, setCopySourceAyId] = useState('');
  const [copyTargetAyId, setCopyTargetAyId] = useState('');
  const [copyTargetTermId, setCopyTargetTermId] = useState('');
  const [copyPreview, setCopyPreview] = useState<any>(null);

  // Confirmation Dialog: Remove Theory Subject / Course from Group / Semester
  const [confirmRemoveOffering, setConfirmRemoveOffering] = useState<any>(null);

  const fetchJson = async (url: string) => {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || body.message || `HTTP ${res.status}`);
    }
    return res.json();
  };

  const buildOfferingsQuery = useCallback(() => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (ayFilter !== 'all') qs.set('academic_year_id', ayFilter);
    if (termFilter !== 'all') qs.set('term_id', termFilter);
    if (sectionFilter !== 'all') qs.set('section_id', sectionFilter);
    if (deptFilter !== 'all') qs.set('department_id', deptFilter);
    if (kindFilter !== 'all') qs.set('course_kind', kindFilter);
    if (electiveFilter !== 'all') qs.set('is_elective', electiveFilter);
    if (experientialFilter !== 'all') qs.set('is_experiential', experientialFilter);
    qs.set('sort_by', sortBy);
    qs.set('sort_dir', 'asc');
    qs.set('page', String(page));
    qs.set('limit', '50');
    return qs.toString();
  }, [
    search,
    ayFilter,
    termFilter,
    sectionFilter,
    deptFilter,
    kindFilter,
    electiveFilter,
    experientialFilter,
    sortBy,
    page,
  ]);

  const refreshAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const oQs = buildOfferingsQuery();
      const [ov, oList, cList] = await Promise.all([
        fetchJson('/api/v1/course-management/overview'),
        fetchJson(`/api/v1/course-management/offerings?${oQs}`),
        fetchJson('/api/v1/course-management/courses?limit=150'),
      ]);

      setOverview(ov);
      setOfferingsData({ data: oList.data || [], total: oList.total || 0 });
      setCoursesData({ data: cList.data || [], total: cList.total || 0 });
    } catch (err: any) {
      setError(err.message || 'Failed to load Courses workspace.');
    } finally {
      setLoading(false);
    }
  }, [buildOfferingsQuery]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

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

  const openAddCourseSheet = (preset: Exclude<CourseSheetPreset, null>) => {
    const depts = overview?.lookups?.departments || [];
    const progs = overview?.lookups?.programs || [];
    const terms = overview?.lookups?.terms || [];
    const secs = overview?.lookups?.sections || [];

    setCourseSheetPreset(preset);
    setFormDeptId(depts[0]?.id || '');
    setFormProgramId(progs[0]?.id || '');
    setFormTermId(terms[0]?.id || '');
    setFormSectionId(secs[0]?.id || '');
    setFormCode('');
    setFormTitle('');
    setFormCustomTypeId('');
    setFormFacultyId('');
    setFormSkillIds([]);

    if (preset === 'theory_regular') {
      setFormCourseKind('theory');
      setFormIsElective(false);
      setFormCredits('3.5');
      setFormIsExperiential(false);
    } else if (preset === 'theory_elective') {
      setFormCourseKind('theory');
      setFormIsElective(true);
      setFormCredits('3.0');
      setFormIsExperiential(false);
    } else {
      setFormCourseKind('practical');
      setFormIsElective(false);
      setFormCredits('1.5');
      setFormIsExperiential(true);
    }
  };

  const handleCreateCourseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiAction(
      '/api/v1/course-management/courses',
      'POST',
      {
        department_id: formDeptId,
        code: formCode.trim(),
        title: formTitle.trim(),
        credits: formCredits,
        course_kind: formCourseKind,
        course_type:
          formCourseKind === 'practical' ? 'practical' : formIsElective ? 'elective' : 'theory',
        is_elective: formIsElective,
        is_experiential: formIsExperiential,
        custom_type_id: formCustomTypeId || null,
        program_id: formProgramId || null,
        term_no: Number(formTermNo) || 1,
        term_id: formTermId || null,
        section_id: formSectionId || null,
        faculty_employee_id: formFacultyId || null,
        faculty_role: formCourseKind === 'practical' ? 'lab' : 'primary',
        skill_ids: formSkillIds,
      },
      `Added ${formCourseKind} (${formIsElective ? 'elective' : 'regular'}) course '${formCode.trim()}'.`
    );
    setCourseSheetPreset(null);
    await refreshAll();
  };

  const handleToggleExperientialTag = async (courseId: string, currentVal: boolean, code: string) => {
    await apiAction(
      `/api/v1/course-management/courses/${courseId}/experiential-tag`,
      'POST',
      { is_experiential: !currentVal },
      `${!currentVal ? 'Added' : 'Removed'} experiential learning tag on ${code}.`
    );
    await refreshAll();
  };

  const handleConfirmRemoveOffering = async () => {
    if (!confirmRemoveOffering) return;
    await apiAction(
      `/api/v1/course-management/offerings/${confirmRemoveOffering.id}/remove-from-group`,
      'POST',
      {},
      `Removed '${confirmRemoveOffering.course_code}' from ${confirmRemoveOffering.term_name}.`
    );
    setConfirmRemoveOffering(null);
    await refreshAll();
  };

  const openCopyPreviousYearSheet = () => {
    const ays = overview?.lookups?.academic_years || [];
    const currentAy = ays.find((a: any) => a.is_current) || ays[0];
    const prevAy = ays.find((a: any) => !a.is_current && a.id !== currentAy?.id) || ays[1] || ays[0];
    const terms = overview?.lookups?.terms || [];
    const targetTerms = terms.filter((t: any) => t.academic_year_id === currentAy?.id);

    setCopySourceAyId(prevAy?.id || '');
    setCopyTargetAyId(currentAy?.id || '');
    setCopyTargetTermId(targetTerms[0]?.id || '');
    setCopyPreview(null);
    setShowCopySheet(true);
  };

  const handlePreviewCopy = async () => {
    if (!copySourceAyId) return;
    try {
      const prev = await fetchJson(
        `/api/v1/course-management/copy-from-previous-year/preview?source_academic_year_id=${copySourceAyId}`
      );
      setCopyPreview(prev);
    } catch (err: any) {
      setError(err.message || 'Could not preview previous academic year courses.');
    }
  };

  const handleExecuteCopyPreviousYear = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiAction(
      '/api/v1/course-management/copy-from-previous-year',
      'POST',
      {
        source_academic_year_id: copySourceAyId,
        target_academic_year_id: copyTargetAyId || undefined,
        target_term_id: copyTargetTermId || undefined,
      },
      `Copied courses, faculty, and syllabus from previous academic year (0 students copied).`
    );
    if (res) {
      setShowCopySheet(false);
      await refreshAll();
    }
  };

  const kpis = overview?.kpis || {};
  const lookups = overview?.lookups || {};

  return (
    <div className="space-y-6">
      {/* PAGE HEADER */}
      <PageHeader
        title="Courses"
        purpose="Plan theory and practical courses per group and semester, manage electives and practical batches, copy from previous academic year, and generate CBCS and experiential-learning reports."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" onClick={() => openAddCourseSheet('theory_regular')}>
              + Add theory (regular)
            </Button>
            <Button variant="secondary" size="sm" onClick={() => openAddCourseSheet('theory_elective')}>
              + Add theory (elective)
            </Button>
            <Button variant="secondary" size="sm" onClick={() => openAddCourseSheet('practical')}>
              + Add practical course
            </Button>
            <Button variant="secondary" size="sm" onClick={openCopyPreviousYearSheet}>
              Get from previous year
            </Button>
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
      <nav aria-label="Courses sections" className="flex flex-wrap gap-2 border-b border-[#D5DBD7] pb-2">
        {[
          { id: 'overview_courses', label: 'Course Management Overview' },
          { id: 'electives_batches', label: 'Electives & Practical Batches' },
          { id: 'faculty_import', label: 'Faculty Assignment & Bulk Import' },
          { id: 'reports', label: 'CBCS & Experiential Reports' },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as CourseManagementTab)}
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

      {/* TAB 1: OVERVIEW & SEMESTER / GROUP COURSES */}
      {activeTab === 'overview_courses' && (
        <div data-testid="courses-overview-panel" className="space-y-6">
          {/* OVERVIEW KPI STRIP */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
              <div className="text-xs text-[#5D676E]">Active courses</div>
              <div className="mt-1 text-xl font-bold text-[#22272B]">{kpis.active_courses ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
              <div className="text-xs text-[#5D676E]">Theory (regular)</div>
              <div className="mt-1 text-xl font-bold text-[#1E3A5F]">{kpis.theory_regular_courses ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
              <div className="text-xs text-[#5D676E]">Theory (elective)</div>
              <div className="mt-1 text-xl font-bold text-[#1E3A5F]">{kpis.theory_elective_courses ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
              <div className="text-xs text-[#5D676E]">Practical courses</div>
              <div className="mt-1 text-xl font-bold text-[#22272B]">
                {(kpis.practical_regular_courses ?? 0) + (kpis.practical_elective_courses ?? 0)}
              </div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
              <div className="text-xs text-[#5D676E]">Experiential tagged</div>
              <div className="mt-1 text-xl font-bold text-[#1F7A4D]">{kpis.experiential_courses ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
              <div className="text-xs text-[#5D676E]">Faculty assigned</div>
              <div className="mt-1 text-xl font-bold text-[#22272B]">
                {kpis.offerings_with_faculty ?? 0} / {kpis.total_offerings ?? 0}
              </div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
              <div className="text-xs text-[#5D676E]">Practical batches</div>
              <div className="mt-1 text-xl font-bold text-[#22272B]">{kpis.practical_batches_count ?? 0}</div>
            </div>
          </div>

          {/* FILTER BAR & COLUMN CHOOSER */}
          <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7">
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search code or course title..."
                aria-label="Search semester courses"
                className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B]"
              />
              <select
                aria-label="Filter by academic year"
                value={ayFilter}
                onChange={(e) => setAyFilter(e.target.value)}
                className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="all">All academic years</option>
                {(lookups.academic_years || []).map((ay: any) => (
                  <option key={ay.id} value={ay.id}>
                    {ay.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by semester"
                value={termFilter}
                onChange={(e) => setTermFilter(e.target.value)}
                className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="all">All semesters</option>
                {(lookups.terms || []).map((t: any) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.academic_year_label})
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by group or division"
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
                className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="all">All groups / sections</option>
                {(lookups.sections || []).map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.program_code})
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by course kind"
                value={kindFilter}
                onChange={(e) => setKindFilter(e.target.value)}
                className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="all">Theory &amp; Practical</option>
                <option value="theory">Theory only</option>
                <option value="practical">Practical only</option>
              </select>
              <select
                aria-label="Filter by regular or elective"
                value={electiveFilter}
                onChange={(e) => setElectiveFilter(e.target.value)}
                className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="all">Regular &amp; Elective</option>
                <option value="false">Regular only</option>
                <option value="true">Elective only</option>
              </select>
              <select
                aria-label="Filter by experiential tag"
                value={experientialFilter}
                onChange={(e) => setExperientialFilter(e.target.value)}
                className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="all">All experiential states</option>
                <option value="true">Experiential tagged</option>
                <option value="false">Non-experiential</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D5DBD7] pt-3 text-xs text-[#5D676E]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-medium text-[#22272B]">Columns:</span>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showCreditsCol}
                    onChange={(e) => setShowCreditsCol(e.target.checked)}
                  />
                  Credits
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showExperientialCol}
                    onChange={(e) => setShowExperientialCol(e.target.checked)}
                  />
                  Experiential tag
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showFacultyCol}
                    onChange={(e) => setShowFacultyCol(e.target.checked)}
                  />
                  Assigned faculty
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showEnrollmentCol}
                    onChange={(e) => setShowEnrollmentCol(e.target.checked)}
                  />
                  Students &amp; batches
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label>
                  Sort:
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="ml-1.5 rounded border border-[#D5DBD7] bg-white px-2 py-1 text-xs text-[#22272B]"
                  >
                    <option value="code">Course code</option>
                    <option value="title">Course title</option>
                    <option value="credits">Credits</option>
                  </select>
                </label>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    downloadCsv(
                      `/api/v1/course-management/offerings/export?${buildOfferingsQuery()}`,
                      'semester_course_offerings.csv'
                    )
                  }
                >
                  Export CSV
                </Button>
              </div>
            </div>
          </div>

          {/* GROUP / SEMESTER COURSE OFFERINGS TABLE */}
          <div className="overflow-x-auto rounded-lg border border-[#D5DBD7] bg-white">
            {loading ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">Loading courses and semester offerings...</div>
            ) : offeringsData.data.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm font-medium text-[#22272B]">No courses planned for the selected semester and group.</p>
                <p className="text-xs text-[#5D676E]">
                  Add a theory regular, theory elective, or practical course above, or copy courses from the previous academic year.
                </p>
              </div>
            ) : (
              <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
                <thead className="bg-[#F4F6F3] text-left font-semibold text-[#22272B]">
                  <tr>
                    <th className="px-4 py-2.5">Code &amp; Course Title</th>
                    <th className="px-4 py-2.5">Kind &amp; Category</th>
                    {showCreditsCol && <th className="px-4 py-2.5">Credits</th>}
                    <th className="px-4 py-2.5">Semester &amp; Group</th>
                    {showExperientialCol && <th className="px-4 py-2.5">Experiential Learning</th>}
                    {showFacultyCol && <th className="px-4 py-2.5">Assigned Faculty</th>}
                    {showEnrollmentCol && <th className="px-4 py-2.5">Students / Batches</th>}
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7] bg-white">
                  {offeringsData.data.map((off) => (
                    <tr key={off.id} className="hover:bg-[#F4F6F3]/60">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#22272B]">
                          {off.course_code} — {off.course_title}
                        </div>
                        <div className="text-xs text-[#5D676E]">{off.department_name}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={off.course_kind === 'practical' ? 'attention' : 'info'}>
                          {off.course_kind === 'practical' ? 'Practical' : 'Theory'} (
                          {off.is_elective ? 'Elective' : 'Regular'})
                        </Badge>
                      </td>
                      {showCreditsCol && (
                        <td className="px-4 py-3 font-semibold text-[#22272B]">{off.credits}</td>
                      )}
                      <td className="px-4 py-3 text-[#22272B]">
                        <div>{off.term_name}</div>
                        <div className="text-xs text-[#5D676E]">
                          {off.academic_year_label} · {off.section_name || 'All groups'}
                        </div>
                      </td>
                      {showExperientialCol && (
                        <td className="px-4 py-3">
                          <div className="flex flex-col items-start gap-1">
                            {off.is_experiential ? (
                              <Badge variant="success">Experiential</Badge>
                            ) : (
                              <Badge variant="neutral">Standard</Badge>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                handleToggleExperientialTag(
                                  off.course_id,
                                  Boolean(off.is_experiential),
                                  off.course_code
                                )
                              }
                              className="text-xs font-medium text-[#1E3A5F] hover:underline"
                            >
                              {off.is_experiential ? 'Remove experiential tag' : 'Add experiential tag'}
                            </button>
                          </div>
                        </td>
                      )}
                      {showFacultyCol && (
                        <td className="px-4 py-3">
                          {Array.isArray(off.faculty) && off.faculty.length > 0 ? (
                            <div className="space-y-0.5">
                              {off.faculty.map((f: any) => (
                                <div key={`${f.employee_id}-${f.from_date}`} className="text-xs text-[#22272B]">
                                  <span className="font-medium">{f.full_name}</span>{' '}
                                  <span className="text-[#5D676E]">({f.role})</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-[#5D676E]">Unassigned</span>
                          )}
                          <button
                            type="button"
                            onClick={() => setActiveTab('faculty_import')}
                            className="mt-1 block text-xs font-medium text-[#1E3A5F] hover:underline"
                          >
                            Assign faculty
                          </button>
                        </td>
                      )}
                      {showEnrollmentCol && (
                        <td className="px-4 py-3 text-xs text-[#22272B]">
                          <div>{off.registered_students_count ?? 0} students</div>
                          {off.course_kind === 'practical' && (
                            <div className="text-[#5D676E]">
                              {Array.isArray(off.batches) ? off.batches.length : 0} batches
                            </div>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveOffering(off)}
                          className="text-xs font-medium text-[#B42318] hover:underline focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] rounded px-1"
                        >
                          Remove from group
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ELECTIVES & PRACTICAL BATCHES */}
      {activeTab === 'electives_batches' && (
        <ElectivesAndBatchesTab
          offerings={offeringsData.data}
          courses={coursesData.data}
          lookups={lookups}
          apiAction={apiAction}
          downloadCsv={downloadCsv}
          onRefreshParent={refreshAll}
        />
      )}

      {/* TAB 3: FACULTY ASSIGNMENT & BULK IMPORT */}
      {activeTab === 'faculty_import' && (
        <FacultyAssignmentAndImportTab
          offerings={offeringsData.data}
          lookups={lookups}
          apiAction={apiAction}
          downloadCsv={downloadCsv}
          onRefreshParent={refreshAll}
        />
      )}

      {/* TAB 4: CBCS & EXPERIENTIAL LEARNING REPORTS */}
      {activeTab === 'reports' && (
        <CourseReportsAndTemplatesTab
          lookups={lookups}
          templates={overview?.templates || []}
          apiAction={apiAction}
          downloadCsv={downloadCsv}
        />
      )}

      {/* SIDE SHEET: ADD THEORY (REGULAR), THEORY (ELECTIVE), OR PRACTICAL COURSE */}
      {courseSheetPreset && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add course side sheet"
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
        >
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#D5DBD7] pb-3">
              <h2 className="text-lg font-semibold text-[#22272B]">
                {courseSheetPreset === 'theory_regular' && 'Add Theory (Regular) Subject / Course'}
                {courseSheetPreset === 'theory_elective' && 'Add Theory (Elective) Subject / Course'}
                {courseSheetPreset === 'practical' && 'Add Practical Subject / Course'}
              </h2>
              <button
                type="button"
                onClick={() => setCourseSheetPreset(null)}
                className="text-sm font-medium text-[#5D676E] hover:text-[#22272B]"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleCreateCourseSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="c-code" className="block text-xs font-medium text-[#5D676E] mb-1">
                    Course code
                  </label>
                  <input
                    id="c-code"
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="e.g. CSE-304"
                    className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="c-credits" className="block text-xs font-medium text-[#5D676E] mb-1">
                    Credits (allows 1 decimal, e.g. 1.5)
                  </label>
                  <input
                    id="c-credits"
                    type="number"
                    step="0.1"
                    min="0"
                    max="999.9"
                    required
                    value={formCredits}
                    onChange={(e) => setFormCredits(e.target.value)}
                    className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="c-title" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Course title
                </label>
                <input
                  id="c-title"
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Compiler Design & Systems Studio"
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="c-dept" className="block text-xs font-medium text-[#5D676E] mb-1">
                    Department
                  </label>
                  <select
                    id="c-dept"
                    required
                    value={formDeptId}
                    onChange={(e) => setFormDeptId(e.target.value)}
                    className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                  >
                    {(lookups.departments || []).map((d: any) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="c-custom-type" className="block text-xs font-medium text-[#5D676E] mb-1">
                    Custom course type
                  </label>
                  <select
                    id="c-custom-type"
                    value={formCustomTypeId}
                    onChange={(e) => setFormCustomTypeId(e.target.value)}
                    className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="">Default</option>
                    {(lookups.custom_course_types || []).map((ct: any) => (
                      <option key={ct.id} value={ct.id}>
                        {ct.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                {courseSheetPreset === 'practical' && (
                  <label className="flex items-center gap-2 text-xs text-[#22272B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formIsElective}
                      onChange={(e) => setFormIsElective(e.target.checked)}
                    />
                    Elective practical course
                  </label>
                )}
                <label className="flex items-center gap-2 text-xs text-[#22272B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formIsExperiential}
                    onChange={(e) => setFormIsExperiential(e.target.checked)}
                  />
                  Tag as experiential learning (project / field work / internship)
                </label>
              </div>

              <div className="border-t border-[#D5DBD7] pt-3 space-y-3">
                <span className="block text-xs font-semibold text-[#22272B]">
                  Programme curriculum &amp; group/semester offering
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="c-prog" className="block text-xs font-medium text-[#5D676E] mb-1">
                      Programme
                    </label>
                    <select
                      id="c-prog"
                      value={formProgramId}
                      onChange={(e) => setFormProgramId(e.target.value)}
                      className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                    >
                      <option value="">None</option>
                      {(lookups.programs || []).map((p: any) => (
                        <option key={p.id} value={p.id}>
                          {p.code} — {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="c-term-no" className="block text-xs font-medium text-[#5D676E] mb-1">
                      Curriculum term no.
                    </label>
                    <input
                      id="c-term-no"
                      type="number"
                      min={1}
                      max={12}
                      value={formTermNo}
                      onChange={(e) => setFormTermNo(e.target.value)}
                      className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="c-term" className="block text-xs font-medium text-[#5D676E] mb-1">
                      Semester / term
                    </label>
                    <select
                      id="c-term"
                      value={formTermId}
                      onChange={(e) => setFormTermId(e.target.value)}
                      className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                    >
                      <option value="">Catalog only (do not schedule yet)</option>
                      {(lookups.terms || []).map((t: any) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.academic_year_label})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="c-section" className="block text-xs font-medium text-[#5D676E] mb-1">
                      Group / division
                    </label>
                    <select
                      id="c-section"
                      value={formSectionId}
                      onChange={(e) => setFormSectionId(e.target.value)}
                      className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                    >
                      <option value="">All groups</option>
                      {(lookups.sections || []).map((s: any) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.program_code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="c-fac" className="block text-xs font-medium text-[#5D676E] mb-1">
                    Assign faculty (optional)
                  </label>
                  <select
                    id="c-fac"
                    value={formFacultyId}
                    onChange={(e) => setFormFacultyId(e.target.value)}
                    className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="">Assign later</option>
                    {(lookups.employees || []).map((emp: any) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.full_name} ({emp.employee_code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#D5DBD7] pt-4">
                <Button type="button" variant="secondary" size="sm" onClick={() => setCourseSheetPreset(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Save course
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SIDE SHEET: GET SUBJECTS / COURSES FROM PREVIOUS ACADEMIC YEAR */}
      {showCopySheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Get subjects and courses from previous academic year"
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
        >
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#D5DBD7] pb-3">
              <h2 className="text-lg font-semibold text-[#22272B]">
                Get Subjects / Courses from Previous Academic Year
              </h2>
              <button
                type="button"
                onClick={() => setShowCopySheet(false)}
                className="text-sm font-medium text-[#5D676E] hover:text-[#22272B]"
              >
                Close
              </button>
            </div>

            <div className="rounded border border-[#E3A21A] bg-[#FBF1DA] p-3 text-xs text-[#22272B]">
              Copies courses, faculty assignments, practical batch shells, and syllabus structure into the target academic year. Student enrolments are never copied.
            </div>

            <form onSubmit={handleExecuteCopyPreviousYear} className="space-y-3">
              <div>
                <label htmlFor="copy-src-ay" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Source (previous) academic year
                </label>
                <select
                  id="copy-src-ay"
                  required
                  value={copySourceAyId}
                  onChange={(e) => setCopySourceAyId(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="">Select source academic year</option>
                  {(lookups.academic_years || []).map((ay: any) => (
                    <option key={ay.id} value={ay.id}>
                      {ay.label} {ay.is_current ? '(Current)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="copy-tgt-ay" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Target academic year
                </label>
                <select
                  id="copy-tgt-ay"
                  required
                  value={copyTargetAyId}
                  onChange={(e) => setCopyTargetAyId(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="">Select target academic year</option>
                  {(lookups.academic_years || []).map((ay: any) => (
                    <option key={ay.id} value={ay.id}>
                      {ay.label} {ay.is_current ? '(Current)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="copy-tgt-term" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Target semester (optional override)
                </label>
                <select
                  id="copy-tgt-term"
                  value={copyTargetTermId}
                  onChange={(e) => setCopyTargetTermId(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="">Match semester sequence automatically</option>
                  {(lookups.terms || [])
                    .filter((t: any) => !copyTargetAyId || t.academic_year_id === copyTargetAyId)
                    .map((t: any) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.academic_year_label})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <Button type="button" variant="secondary" size="sm" onClick={handlePreviewCopy}>
                  Preview courses to copy
                </Button>
              </div>

              {copyPreview && (
                <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 text-xs space-y-2">
                  <div className="font-semibold text-[#22272B]">
                    {copyPreview.total_offerings} offering(s) found · Students copied: 0
                  </div>
                  <ul className="max-h-40 overflow-y-auto space-y-1 text-[#5D676E]">
                    {(copyPreview.items || []).map((it: any) => (
                      <li key={it.source_offering_id}>
                        <strong className="text-[#22272B]">{it.course_code}</strong> — {it.course_title} (
                        {it.faculty_count} faculty, {it.syllabus_units_count} syllabus units,{' '}
                        {it.excluded_students_count} students excluded)
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-[#D5DBD7] pt-4">
                <Button type="button" variant="secondary" size="sm" onClick={() => setShowCopySheet(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={!copySourceAyId || !copyTargetAyId}>
                  Copy courses from previous year
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRMATION DIALOG: REMOVE SUBJECT / COURSE FROM GROUP / SEMESTER */}
      {confirmRemoveOffering && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm remove course from group"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-[#22272B]">
              Remove {confirmRemoveOffering.course_code} from {confirmRemoveOffering.term_name}?
            </h3>
            <p className="text-sm text-[#5D676E]">
              This removes <strong>{confirmRemoveOffering.course_title}</strong> from{' '}
              {confirmRemoveOffering.section_name || 'this semester group'} while keeping the master course in the department catalog.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setConfirmRemoveOffering(null)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleConfirmRemoveOffering}>
                Remove from group
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
