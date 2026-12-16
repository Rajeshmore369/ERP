'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';
import {
  CourseDashboardObeTab,
  SessionsAttendanceAndTransfersTab,
} from './components/CourseDashboardAndAttendanceTabs';
import {
  CalendarLeavesAndBiometricTab,
  ReportsAndSettingsTabs,
} from './components/LeavesBiometricReportsSettingsTabs';

type ApAdminTab =
  | 'dashboard_courses'
  | 'course_dashboard'
  | 'sessions_attendance'
  | 'calendar_leaves_biometric'
  | 'reports_v3'
  | 'settings_v3';

export default function AcademicPlanningAdminPage() {
  const [activeTab, setActiveTab] = useState<ApAdminTab>('dashboard_courses');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Core loaded datasets
  const [overview, setOverview] = useState<any>(null);
  const [coursesList, setCoursesList] = useState<any[]>([]);
  const [workloadData, setWorkloadData] = useState<any>(null);
  const [selectedOfferingId, setSelectedOfferingId] = useState<string>('');
  const [courseDashboard, setCourseDashboard] = useState<any>(null);
  const [attendanceMatrix, setAttendanceMatrix] = useState<any>(null);
  const [sessionsList, setSessionsList] = useState<any[]>([]);
  const [transfersList, setTransfersList] = useState<any[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<any[]>([]);
  const [studentLeaves, setStudentLeaves] = useState<any[]>([]);
  const [biometricData, setBiometricData] = useState<any>(null);
  const [biometricCourseReport, setBiometricCourseReport] = useState<any[]>([]);
  const [selectedReportKey, setSelectedReportKey] = useState('master_attendance');
  const [reportData, setReportData] = useState<any>(null);
  const [proposedCompletion, setProposedCompletion] = useState<any>(null);
  const [settingsBundle, setSettingsBundle] = useState<any>(null);

  // Filters & Pagination (Entries per page 10..250)
  const [deptFilter, setDeptFilter] = useState('all');
  const [termFilter, setTermFilter] = useState('all');
  const [pageSize, setPageSize] = useState('25');
  const [courseSearch, setCourseSearch] = useState('');

  // Side Sheet: Add Course (supports decimal credits e.g. 1.5)
  const [showAddCourseSheet, setShowAddCourseSheet] = useState(false);
  const [newCourseDeptId, setNewCourseDeptId] = useState('');
  const [newCourseCode, setNewCourseCode] = useState('');
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseCredits, setNewCourseCredits] = useState('1.5');
  const [newCourseKind, setNewCourseKind] = useState<'theory' | 'practical'>('theory');
  const [newCourseElective, setNewCourseElective] = useState(false);
  const [newCourseExperiential, setNewCourseExperiential] = useState(false);

  // Side Sheet: Add Session / Tutorial / Revision / Recess
  const [showSessionSheet, setShowSessionSheet] = useState(false);
  const [sessType, setSessType] = useState<string>('lecture');
  const [sessHeldOn, setSessHeldOn] = useState('2026-08-19');
  const [sessStarts, setSessStarts] = useState('09:00');
  const [sessEnds, setSessEnds] = useState('10:00');
  const [sessRoom, setSessRoom] = useState('LH-101');
  const [sessBeyond, setSessBeyond] = useState(false);

  // Side Sheet: Unified CSV Import (with template & error CSV download)
  const [importEntity, setImportEntity] = useState<string | null>(null);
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
    if (termFilter !== 'all') p.set('term_id', termFilter);
    if (courseSearch.trim()) p.set('search', courseSearch.trim());
    p.set('limit', pageSize);
    return p.toString();
  }, [deptFilter, termFilter, courseSearch, pageSize]);

  const loadWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const qs = buildFilterQs();

      const [ov, cList, wData, sList, trList, calRes, lvRes, bioRes, bioRep, repRes, propRes, setRes] =
        await Promise.all([
          fetchJson(`/api/v1/academic-planning/overview?${qs}`),
          fetchJson(`/api/v1/academic-planning/courses?${qs}`),
          fetchJson(`/api/v1/academic-planning/workload?${qs}`),
          fetchJson(`/api/v1/academic-planning/sessions?${qs}`),
          fetchJson('/api/v1/academic-planning/transfer-requests'),
          fetchJson('/api/v1/academic-planning/calendar-events'),
          fetchJson('/api/v1/academic-planning/student-leaves'),
          fetchJson('/api/v1/academic-planning/biometric'),
          fetchJson('/api/v1/academic-planning/biometric/student-course-report'),
          fetchJson(`/api/v1/academic-planning/reports/${selectedReportKey}?${qs}`),
          fetchJson(`/api/v1/academic-planning/reports/proposed-completion?${qs}`),
          fetchJson('/api/v1/academic-planning/settings'),
        ]);

      setOverview(ov);
      setCoursesList(cList?.data || []);
      setWorkloadData(wData);
      setSessionsList(sList?.data || []);
      setTransfersList(trList?.data || []);
      setCalendarEvents(calRes?.data || []);
      setStudentLeaves(lvRes?.data || []);
      setBiometricData(bioRes);
      setBiometricCourseReport(bioRep?.data || []);
      setReportData(repRes);
      setProposedCompletion(propRes);
      setSettingsBundle(setRes);

      const offs = ov?.lookups?.offerings || [];
      if (offs.length > 0) {
        setSelectedOfferingId((prev) => (prev && offs.some((o: any) => o.id === prev) ? prev : offs[0].id));
      }
      if (ov?.lookups?.departments?.[0]) {
        setNewCourseDeptId((prev) => prev || ov.lookups.departments[0].id);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load Academic planning workspace.');
    } finally {
      setLoading(false);
    }
  }, [buildFilterQs, selectedReportKey]);

  const loadOfferingDetails = useCallback(async () => {
    if (!selectedOfferingId) return;
    try {
      const [dash, mat] = await Promise.all([
        fetchJson(`/api/v1/academic-planning/offerings/${selectedOfferingId}/dashboard`),
        fetchJson(`/api/v1/academic-planning/offerings/${selectedOfferingId}/attendance-matrix`),
      ]);
      setCourseDashboard(dash);
      setAttendanceMatrix(mat);
    } catch (err: any) {
      setError(err.message || 'Could not load course offering dashboard.');
    }
  }, [selectedOfferingId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    loadOfferingDetails();
  }, [loadOfferingDetails]);

  const refreshAll = async () => {
    await loadWorkspace();
    await loadOfferingDetails();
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

  const handlePrint = async (reportType: string, extra: any = {}) => {
    const res = await apiAction(
      '/api/v1/academic-planning/print',
      'POST',
      {
        report_type: reportType,
        department_id: deptFilter !== 'all' ? deptFilter : undefined,
        term_id: termFilter !== 'all' ? termFilter : undefined,
        ...extra,
      },
      `Generated ${reportType.replace(/_/g, ' ')} PDF via editable document template.`
    );
    if (res?.pdf_base64) {
      const bytes = Uint8Array.from(atob(res.pdf_base64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `academic_planning_${reportType}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const kpis = overview?.kpis || {};
  const offerings = overview?.lookups?.offerings || [];

  return (
    <div className="min-h-screen bg-[#F4F6F3] p-4 sm:p-6">
      <PageHeader
        title="Academic planning and attendance"
        purpose="Faculty course dashboards, OBE outcomes & skills, session registers, leave-adjusted attendance (A/P & 0/1), transfers, calendars, biometric sync, and V3 alerts."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => setImportEntity('syllabus')}>
              Import CSV
            </Button>
            <Button variant="secondary" onClick={() => setShowAddCourseSheet(true)}>
              + Add course
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setSessType('lecture');
                setShowSessionSheet(true);
              }}
            >
              Schedule session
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

      {/* Primary Workspace Tabs */}
      <nav
        aria-label="Academic planning sections"
        className="mt-5 flex flex-wrap gap-2 border-b border-[#D5DBD7] pb-3"
      >
        {(
          [
            ['dashboard_courses', 'Planning Dashboard & Courses'],
            ['course_dashboard', 'Course Dashboard (OBE & Skills)'],
            ['sessions_attendance', 'Sessions, Attendance & Transfers'],
            ['calendar_leaves_biometric', 'Calendars, Leaves & Biometric'],
            ['reports_v3', 'Reports Hub (V3)'],
            ['settings_v3', 'Settings & Auto Alerts (V3)'],
          ] as Array<[ApAdminTab, string]>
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

      {/* Filter Bar */}
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
        <select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm"
        >
          <option value="all">All Departments</option>
          {(overview?.lookups?.departments || []).map((d: any) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by term"
          value={termFilter}
          onChange={(e) => setTermFilter(e.target.value)}
          className="rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm"
        >
          <option value="all">All Semester Terms</option>
          {(overview?.lookups?.terms || []).map((t: any) => (
            <option key={t.id} value={t.id}>
              {t.academic_year_label} · {t.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Entries per page"
          value={pageSize}
          onChange={(e) => setPageSize(e.target.value)}
          className="rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm"
        >
          <option value="10">10 entries / page</option>
          <option value="25">25 entries / page</option>
          <option value="50">50 entries / page</option>
          <option value="100">100 entries / page</option>
          <option value="250">250 entries / page</option>
        </select>

        <input
          type="search"
          value={courseSearch}
          onChange={(e) => setCourseSearch(e.target.value)}
          placeholder="Search subject code, title, department..."
          aria-label="Search courses"
          className="min-w-[200px] flex-1 rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
        />
      </div>

      {loading && !overview ? (
        <div className="mt-6 rounded-lg border border-[#D5DBD7] bg-white p-8 text-center text-sm text-[#5D676E]">
          Loading Academic planning and attendance workspace...
        </div>
      ) : (
        <div className="mt-5">
          {/* TAB 1: PLANNING DASHBOARD, COURSE LIST (WITH SESSION OWNER) & WORKLOAD */}
          {activeTab === 'dashboard_courses' && (
            <div data-testid="ap-planning-dashboard-panel" className="space-y-6">
              <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Active Courses</div>
                  <div className="mt-1 text-xl font-bold text-[#22272B]">{kpis.active_courses ?? 0}</div>
                  <div className="text-[11px] text-[#5D676E]">{kpis.total_offerings ?? 0} offerings</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Sessions</div>
                  <div className="mt-1 text-xl font-bold text-[#1E3A5F]">
                    {kpis.completed_sessions ?? 0} / {kpis.total_sessions ?? 0}
                  </div>
                  <div className="text-[11px] text-[#1F7A4D]">Completed / Planned</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Overall Attendance</div>
                  <div className="mt-1 text-xl font-bold text-[#1F7A4D]">
                    {kpis.overall_attendance_pct ?? '0.00'}%
                  </div>
                  <div className="text-[11px] text-[#5D676E]">Leave-adjusted</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Student Leaves</div>
                  <div className="mt-1 text-xl font-bold text-[#1E3A5F]">
                    {kpis.approved_student_leaves ?? 0}
                  </div>
                  <div className="text-[11px] text-[#5D676E]">{kpis.pending_student_leaves ?? 0} pending</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Biometric Punches</div>
                  <div className="mt-1 text-xl font-bold text-[#22272B]">
                    {kpis.processed_biometric_punches ?? 0}
                  </div>
                  <div className="text-[11px] text-[#5D676E]">Synced to sessions</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Beyond Syllabus</div>
                  <div className="mt-1 text-xl font-bold text-[#22272B]">
                    {kpis.beyond_syllabus_topics ?? 0}
                  </div>
                  <div className="text-[11px] text-[#5D676E]">Curriculum gap topics</div>
                </div>
              </section>

              {/* Course List & Manage Courses (with Session Owner column & Decimal Credits) */}
              <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#22272B]">
                      Course List &amp; Assigned Offerings (Session Owner &amp; Decimal Credits)
                    </h2>
                    <p className="text-xs text-[#5D676E]">
                      Click any course offering to open its full OBE Course Dashboard or toggle active status.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => setImportEntity('offering_students')}>
                      Import specialization students
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={async () => {
                        await apiAction(
                          '/api/v1/academic-planning/syllabus/edit-access/bulk-toggle',
                          'POST',
                          {
                            offering_ids: coursesList.map((c) => c.offering_id),
                            is_open: true,
                          },
                          'Opened syllabus addition access across listed offerings.'
                        );
                        await refreshAll();
                      }}
                    >
                      Bulk open syllabus access
                    </Button>
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
                    <thead>
                      <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                        <th className="px-3 py-2">Active</th>
                        <th className="px-3 py-2">Course Code &amp; Title</th>
                        <th className="px-3 py-2">Credits</th>
                        <th className="px-3 py-2">Term &amp; Group</th>
                        <th className="px-3 py-2">Session Owner</th>
                        <th className="px-3 py-2 text-center">Sessions</th>
                        <th className="px-3 py-2 text-right">Dashboard</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D5DBD7]">
                      {coursesList.map((c) => (
                        <tr key={c.offering_id} className="hover:bg-[#F4F6F3]/60">
                          <td className="px-3 py-2">
                            <input
                              type="checkbox"
                              checked={c.is_active !== false}
                              aria-label={`Toggle active status for ${c.course_code}`}
                              onChange={async (e) => {
                                await apiAction(
                                  `/api/v1/academic-planning/courses/${c.course_id}`,
                                  'PUT',
                                  { is_active: e.target.checked },
                                  `Updated ${c.course_code} active state.`
                                );
                                await refreshAll();
                              }}
                            />
                          </td>
                          <td className="px-3 py-2 font-medium text-[#22272B]">
                            <div>
                              {c.course_code} — {c.course_title}
                            </div>
                            <div className="mt-0.5 flex gap-1.5 text-[11px] text-[#5D676E]">
                              <span className="capitalize">{c.course_kind}</span>
                              {c.is_elective && <Badge variant="info">CBCS Elective</Badge>}
                              {c.is_experiential && <Badge variant="success">Experiential</Badge>}
                            </div>
                          </td>
                          <td className="px-3 py-2 font-mono">{c.credits}</td>
                          <td className="px-3 py-2">
                            {c.term_name} {c.section_name ? `· ${c.section_name}` : ''}
                          </td>
                          <td className="px-3 py-2 font-semibold text-[#1E3A5F]">
                            {c.session_owner_names}
                          </td>
                          <td className="px-3 py-2 text-center">
                            {c.completed_sessions} / {c.total_sessions}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <Button
                              variant="secondary"
                              onClick={() => {
                                setSelectedOfferingId(c.offering_id);
                                setActiveTab('course_dashboard');
                              }}
                            >
                              Open dashboard
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Workload Distribution */}
              <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
                <h2 className="text-base font-semibold text-[#22272B]">
                  Workload Distribution Report (Faculty Teaching Hours &amp; Assigned Courses)
                </h2>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
                    <thead>
                      <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                        <th className="px-3 py-2">Faculty</th>
                        <th className="px-3 py-2">Dept</th>
                        <th className="px-3 py-2 text-center">Assigned Subjects</th>
                        <th className="px-3 py-2 text-center">Lectures / Tutorials / Revisions</th>
                        <th className="px-3 py-2 text-right">Total Teaching Hours</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D5DBD7]">
                      {(workloadData?.workload || []).map((w: any) => (
                        <tr key={w.employee_id}>
                          <td className="px-3 py-2 font-medium">
                            {w.faculty_name}{' '}
                            <span className="text-xs text-[#5D676E]">({w.employee_code})</span>
                          </td>
                          <td className="px-3 py-2">{w.department_code || 'GEN'}</td>
                          <td className="px-3 py-2 text-center">{w.assigned_courses_count}</td>
                          <td className="px-3 py-2 text-center">
                            {w.lecture_sessions}L · {w.tutorial_sessions}T · {w.revision_sessions}R
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-[#1E3A5F]">
                            {w.total_teaching_hours} hrs
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: COURSE DASHBOARD */}
          {activeTab === 'course_dashboard' && (
            <CourseDashboardObeTab
              offerings={offerings}
              courses={overview?.lookups?.courses || []}
              selectedOfferingId={selectedOfferingId}
              onSelectOffering={(id) => setSelectedOfferingId(id)}
              dashboard={courseDashboard}
              onUpdateCourseMeta={async (cid, payload) => {
                await apiAction(
                  `/api/v1/academic-planning/courses/${cid}`,
                  'PUT',
                  payload,
                  'Updated course code and decimal credits.'
                );
                await refreshAll();
              }}
              onAddUnit={async (payload) => {
                await apiAction('/api/v1/academic-planning/syllabus/units', 'POST', payload, 'Added syllabus unit.');
                await refreshAll();
              }}
              onAddTopic={async (payload) => {
                await apiAction('/api/v1/academic-planning/syllabus/topics', 'POST', payload, 'Added syllabus topic.');
                await refreshAll();
              }}
              onCopySyllabus={async (targetCid, sourceCid, linkUnits) => {
                await apiAction(
                  `/api/v1/academic-planning/courses/${targetCid}/copy-syllabus`,
                  'POST',
                  { source_course_id: sourceCid, link_units: linkUnits },
                  linkUnits ? 'Linked syllabus from selected course.' : 'Copied syllabus from selected course.'
                );
                await refreshAll();
              }}
              onAddCo={async (payload) => {
                await apiAction('/api/v1/academic-planning/course-outcomes', 'POST', payload, 'Added course outcome.');
                await refreshAll();
              }}
              onSaveCoPo={async (payload) => {
                await apiAction('/api/v1/academic-planning/co-po-mappings', 'POST', payload, 'Saved CO-PO correlation.');
                await refreshAll();
              }}
              onPublishCoPo={async (cid, pub) => {
                await apiAction(
                  '/api/v1/academic-planning/co-po-mappings/publish',
                  'POST',
                  { course_id: cid, is_published: pub },
                  'Published CO-PO mapping.'
                );
                await refreshAll();
              }}
              onAddLo={async (payload) => {
                await apiAction('/api/v1/academic-planning/learning-outcomes', 'POST', payload, 'Added learning outcome.');
                await refreshAll();
              }}
              onAddStatement={async (payload) => {
                await apiAction(
                  '/api/v1/academic-planning/course-statements',
                  'POST',
                  payload,
                  'Added course objective / skill statement.'
                );
                await refreshAll();
              }}
              onCopyItems={async (targetCid, entity, sourceCid) => {
                await apiAction(
                  `/api/v1/academic-planning/courses/${targetCid}/copy-items/${entity}`,
                  'POST',
                  { source_course_id: sourceCid },
                  `Copied ${entity} entries from selected course.`
                );
                await refreshAll();
              }}
              onOpenImportSheet={(ent) => {
                setImportResult(null);
                setImportEntity(ent);
              }}
              onPrintReport={handlePrint}
            />
          )}

          {/* TAB 3: SESSIONS, ATTENDANCE & TRANSFERS */}
          {activeTab === 'sessions_attendance' && (
            <SessionsAttendanceAndTransfersTab
              sessions={sessionsList}
              attendanceMatrix={attendanceMatrix}
              transfers={transfersList}
              employees={overview?.lookups?.employees || []}
              onOpenNewSessionSheet={(preset) => {
                setSessType(preset || 'lecture');
                setShowSessionSheet(true);
              }}
              onMarkCommaSeparatedAbsent={async (sid, csvIds, markComplete) => {
                await apiAction(
                  `/api/v1/academic-planning/sessions/${sid}/attendance`,
                  'POST',
                  {
                    absent_identifiers_csv: csvIds,
                    default_status: 'P',
                    mark_session_complete: markComplete,
                  },
                  'Saved session attendance.'
                );
                await refreshAll();
              }}
              onLinkVirtualClassroom={async (sid, provider) => {
                await apiAction(
                  `/api/v1/academic-planning/sessions/${sid}/virtual-classroom`,
                  'POST',
                  { provider },
                  `Linked ${provider.replace('_', ' ')} virtual classroom.`
                );
                await refreshAll();
              }}
              onCreatePoll={async (sid, question) => {
                await apiAction(
                  '/api/v1/academic-planning/polls',
                  'POST',
                  {
                    session_id: sid,
                    question,
                    options: ['Clear — Ready for next topic', 'Need one worked example', 'Need tutorial recap'],
                  },
                  'Launched live student poll.'
                );
                await refreshAll();
              }}
              onCreateTransfer={async (sid, toEmpIds, reason) => {
                await apiAction(
                  '/api/v1/academic-planning/transfer-requests',
                  'POST',
                  { session_id: sid, to_employee_ids: toEmpIds, reason },
                  'Sent session transfer request.'
                );
                await refreshAll();
              }}
              onRespondTransfer={async (id, action) => {
                await apiAction(
                  `/api/v1/academic-planning/transfer-requests/${id}/${action}`,
                  'POST',
                  {},
                  `Transfer request ${action}ed.`
                );
                await refreshAll();
              }}
            />
          )}

          {/* TAB 4: CALENDARS, STUDENT LEAVES & BIOMETRIC */}
          {activeTab === 'calendar_leaves_biometric' && (
            <CalendarLeavesAndBiometricTab
              calendarEvents={calendarEvents}
              studentLeaves={studentLeaves}
              leaveTypes={overview?.lookups?.leave_types || []}
              students={overview?.lookups?.students || []}
              biometricData={biometricData}
              biometricCourseReport={biometricCourseReport}
              departments={overview?.lookups?.departments || []}
              programs={overview?.lookups?.programs || []}
              onAddCalendarEvent={async (payload) => {
                await apiAction('/api/v1/academic-planning/calendar-events', 'POST', payload, 'Added calendar event.');
                await refreshAll();
              }}
              onAddStudentLeave={async (payload) => {
                await apiAction('/api/v1/academic-planning/student-leaves', 'POST', payload, 'Added student leave.');
                await refreshAll();
              }}
              onDecideStudentLeave={async (id, decision) => {
                await apiAction(
                  `/api/v1/academic-planning/student-leaves/${id}/${decision === 'approved' ? 'approve' : 'reject'}`,
                  'POST',
                  {},
                  `Student leave ${decision}.`
                );
                await refreshAll();
              }}
              onAddBiometricMapping={async (payload) => {
                await apiAction('/api/v1/academic-planning/biometric/mappings', 'POST', payload, 'Saved biometric mapping.');
                await refreshAll();
              }}
              onSyncBiometric={async () => {
                const res = await apiAction(
                  '/api/v1/academic-planning/biometric/sync',
                  'POST',
                  {},
                  'Synced biometric punches.'
                );
                setSuccessMsg(
                  `Processed ${res.punches_processed} biometric punch(es) -> ${res.attendance_records_marked} attendance marks.`
                );
                await refreshAll();
              }}
              onOpenImportSheet={(ent) => {
                setImportResult(null);
                setImportEntity(ent);
              }}
              onPrintReport={handlePrint}
            />
          )}

          {/* TAB 5 & TAB 6: REPORTS HUB & V3 SETTINGS */}
          {(activeTab === 'reports_v3' || activeTab === 'settings_v3') && (
            <ReportsAndSettingsTabs
              mode={activeTab === 'reports_v3' ? 'reports' : 'settings'}
              selectedReportKey={selectedReportKey}
              onChangeReportKey={(k) => setSelectedReportKey(k)}
              reportData={reportData}
              proposedCompletion={proposedCompletion}
              onExportReportCsv={(k) =>
                downloadCsv(
                  `/api/v1/academic-planning/reports/${k}/export?${buildFilterQs()}`,
                  `academic_planning_${k}.csv`
                )
              }
              onPrintReport={(k) => handlePrint(k)}
              settingsBundle={settingsBundle}
              onSaveGeneralSettings={async (payload) => {
                await apiAction('/api/v1/academic-planning/settings', 'PUT', payload, 'Updated Academic Planning V3 settings.');
                await refreshAll();
              }}
              onSaveRule={async (payload) => {
                await apiAction('/api/v1/academic-planning/settings/rules', 'POST', payload, 'Updated academic rule.');
                await refreshAll();
              }}
              onSaveNotificationRule={async (payload) => {
                await apiAction('/api/v1/academic-planning/notification-rules', 'POST', payload, 'Added notification rule.');
                await refreshAll();
              }}
              onDispatchNotifications={async () => {
                const res = await apiAction('/api/v1/academic-planning/notification-rules/dispatch', 'POST', {});
                setSuccessMsg(
                  `Evaluated ${res.rules_evaluated} rule(s): sent ${res.emails_sent} Resend email(s) & ${res.push_notifications_sent} push alert(s).`
                );
                await refreshAll();
              }}
              onSaveLookup={async (payload) => {
                await apiAction('/api/v1/academic-planning/settings/lookups', 'POST', payload, 'Added master lookup entry.');
                await refreshAll();
              }}
              onSaveTemplate={async (payload) => {
                await apiAction('/api/v1/academic-planning/templates', 'POST', payload, 'Saved custom report header and footer.');
                await refreshAll();
              }}
            />
          )}
        </div>
      )}

      {/* SIDE SHEET: ADD COURSE (SUPPORTS DECIMAL CREDITS e.g. 1.5) */}
      {showAddCourseSheet && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#22272B]">Add Subject / Course (Decimal Credits Supported)</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiAction(
                  '/api/v1/academic-planning/courses',
                  'POST',
                  {
                    department_id: newCourseDeptId,
                    code: newCourseCode,
                    title: newCourseTitle,
                    credits: Number(newCourseCredits),
                    course_kind: newCourseKind,
                    is_elective: newCourseElective,
                    is_experiential: newCourseExperiential,
                  },
                  `Created course ${newCourseCode} (${newCourseCredits} credits).`
                );
                setShowAddCourseSheet(false);
                setNewCourseCode('');
                setNewCourseTitle('');
                await refreshAll();
              }}
              className="mt-4 space-y-3"
            >
              <select
                value={newCourseDeptId}
                onChange={(e) => setNewCourseDeptId(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              >
                {(overview?.lookups?.departments || []).map((d: any) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={newCourseCode}
                onChange={(e) => setNewCourseCode(e.target.value)}
                placeholder="Subject code (e.g. CSE-309L)"
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={newCourseTitle}
                onChange={(e) => setNewCourseTitle(e.target.value)}
                placeholder="Subject title"
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.5"
                  value={newCourseCredits}
                  onChange={(e) => setNewCourseCredits(e.target.value)}
                  placeholder="Credits (e.g. 1.5)"
                  className="rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                />
                <select
                  value={newCourseKind}
                  onChange={(e) => setNewCourseKind(e.target.value as any)}
                  className="rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                >
                  <option value="theory">Theory</option>
                  <option value="practical">Practical</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={newCourseElective}
                  onChange={(e) => setNewCourseElective(e.target.checked)}
                />
                CBCS / Elective Subject
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={newCourseExperiential}
                  onChange={(e) => setNewCourseExperiential(e.target.checked)}
                />
                Experiential Learning (Project / Field Work / Internship)
              </label>
              <div className="flex justify-end gap-2 pt-3">
                <Button type="button" variant="quiet" onClick={() => setShowAddCourseSheet(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Save course
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SIDE SHEET: SCHEDULE SESSION / TUTORIAL / REVISION / RECESS */}
      {showSessionSheet && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#22272B]">
              Schedule Session / Tutorial / Revision / Recess
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiAction(
                  '/api/v1/academic-planning/sessions',
                  'POST',
                  {
                    offering_id: selectedOfferingId || offerings?.[0]?.id,
                    session_type: sessType,
                    kind: sessType,
                    held_on: sessHeldOn,
                    starts_at: sessStarts,
                    ends_at: sessEnds,
                    room: sessRoom,
                    is_beyond_syllabus: sessBeyond,
                  },
                  `Scheduled ${sessType} on ${sessHeldOn}.`
                );
                setShowSessionSheet(false);
                await refreshAll();
              }}
              className="mt-4 space-y-3"
            >
              <select
                value={selectedOfferingId}
                onChange={(e) => setSelectedOfferingId(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              >
                {offerings.map((o: any) => (
                  <option key={o.id} value={o.id}>
                    {o.course_code} — {o.course_title}
                  </option>
                ))}
              </select>
              <select
                value={sessType}
                onChange={(e) => setSessType(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              >
                <option value="lecture">Lecture Session</option>
                <option value="tutorial">Tutorial Session</option>
                <option value="revision">Revision Session</option>
                <option value="practical">Practical / Lab</option>
                <option value="recess">Recess Break</option>
              </select>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="date"
                  required
                  value={sessHeldOn}
                  onChange={(e) => setSessHeldOn(e.target.value)}
                  className="rounded border border-[#D5DBD7] px-2 py-1.5 text-xs"
                />
                <input
                  type="time"
                  value={sessStarts}
                  onChange={(e) => setSessStarts(e.target.value)}
                  className="rounded border border-[#D5DBD7] px-2 py-1.5 text-xs"
                />
                <input
                  type="time"
                  value={sessEnds}
                  onChange={(e) => setSessEnds(e.target.value)}
                  className="rounded border border-[#D5DBD7] px-2 py-1.5 text-xs"
                />
              </div>
              <input
                type="text"
                value={sessRoom}
                onChange={(e) => setSessRoom(e.target.value)}
                placeholder="Room"
                className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              />
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={sessBeyond}
                  onChange={(e) => setSessBeyond(e.target.checked)}
                />
                Content Beyond Syllabus session
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="quiet" onClick={() => setShowSessionSheet(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Save session
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SIDE SHEET: UNIFIED CSV IMPORT */}
      {importEntity && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#22272B]">
              Import CSV ({importEntity.replace(/_/g, ' ')})
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <select
                value={importEntity}
                onChange={(e) => {
                  setImportEntity(e.target.value);
                  setImportResult(null);
                }}
                className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
              >
                <option value="syllabus">Syllabus (with Pedagogy &amp; Book Reference)</option>
                <option value="learning_outcomes">Unit / Learning Outcomes (LO)</option>
                <option value="co_po_map">CO-PO Mapping Matrix</option>
                <option value="course_statements">Objectives &amp; Intellectual/Motor Skills</option>
                <option value="student_leaves">Student Leaves</option>
                <option value="biometric_mappings">Biometric Alphanumeric Mappings</option>
                <option value="offering_students">Specialization Subject Students</option>
              </select>
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  downloadCsv(
                    `/api/v1/academic-planning/imports/${importEntity}/template`,
                    `academic_planning_${importEntity}_template.csv`
                  )
                }
              >
                Download template
              </Button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await apiAction(
                  `/api/v1/academic-planning/imports/${importEntity}`,
                  'POST',
                  { csv: importCsvText }
                );
                setImportResult(res);
                setSuccessMsg(`Imported ${res.ok_rows} of ${res.total_rows} row(s).`);
                await refreshAll();
              }}
              className="mt-4 space-y-3"
            >
              <textarea
                rows={7}
                required
                value={importCsvText}
                onChange={(e) => setImportCsvText(e.target.value)}
                placeholder="Paste CSV content with header row..."
                className="w-full rounded border border-[#D5DBD7] p-2.5 font-mono text-xs"
              />

              {importResult && (
                <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 text-xs space-y-1">
                  <div className="font-semibold">
                    Job #{importResult.import_job_id}: {importResult.ok_rows} ok ·{' '}
                    {importResult.error_rows} errors
                  </div>
                  {importResult.unsupported_fields?.length > 0 && (
                    <div className="text-[#5D676E]">
                      Unsupported columns ignored: {importResult.unsupported_fields.join(', ')}
                    </div>
                  )}
                  {importResult.error_rows > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsv(
                          `/api/v1/academic-planning/import-jobs/${importResult.import_job_id}/errors`,
                          `import_errors_${importResult.import_job_id}.csv`
                        )
                      }
                      className="font-semibold text-[#B42318] underline"
                    >
                      Download validation error CSV
                    </button>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="quiet" onClick={() => setImportEntity(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Run import
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
