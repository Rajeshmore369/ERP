'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, Dialog, EmptyState } from '@campus-erp/ui';
import { CourseWorkspacePanel } from './components/CourseWorkspacePanel';
import {
  ApprovalsAndApproversPanel,
  InstituteCollaborationPanel,
  EmployeeLearningsPanel,
  CertificatesAndDesignsPanel,
  LmsReportsPanel,
} from './components/GovernanceAndOperationsPanels';

type LmsAdminTab =
  | 'dashboard'
  | 'courses'
  | 'approvals'
  | 'collaboration'
  | 'employee_learnings'
  | 'certificates'
  | 'reports';

export default function LmsAdminPage() {
  const [activeTab, setActiveTab] = useState<LmsAdminTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<any>(null);
  const [courses, setCourses] = useState<any[]>([]);
  const [coursesTotal, setCoursesTotal] = useState(0);
  const [activeCourse, setActiveCourse] = useState<any>(null);

  // Dashboard sub-shelf switcher
  const [dashShelf, setDashShelf] = useState<
    'public_qr' | 'my_courses' | 'my_learnings' | 'global_courses' | 'institute_courses'
  >('public_qr');
  const [tutorialOpen, setTutorialOpen] = useState(false);

  // Created Courses Filters & Column Chooser
  const [searchQuery, setSearchQuery] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState('all');
  const [publishedFilter, setPublishedFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [showCols, setShowCols] = useState(false);
  const [cols, setCols] = useState<Record<string, boolean>>({
    course: true,
    visibility: true,
    owner: true,
    units: true,
    learners: true,
    rating: true,
  });

  // Create Course SideSheet
  const [createSheetOpen, setCreateSheetOpen] = useState(false);
  const [courseForm, setCourseForm] = useState({
    title: '',
    description: '',
    offering_id: '',
    owner_id: '',
    visibility: 'institute',
    self_enrol: true,
    is_published: false,
    certificate_template_id: '',
    syllabus_unit_ids: [] as string[],
    is_addon_certificate_program: false,
    is_platform_product_training: false,
  });

  const [courseToDelete, setCourseToDelete] = useState<any>(null);
  const [printedDoc, setPrintedDoc] = useState<any>(null);

  const fetchJson = useCallback(async (url: string) => {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || body.message || `Request failed (${res.status})`);
    }
    return res.json();
  }, []);

  const apiAction = useCallback(
    async (url: string, method: string, body?: any, okMsg?: string) => {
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
    },
    []
  );

  const triggerCsvDownload = useCallback((csv: string, filename: string) => {
    if (typeof window === 'undefined') return;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, []);

  const loadWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const cParams = new URLSearchParams({ page: '1', limit: '50' });
      if (searchQuery.trim()) cParams.set('search', searchQuery.trim());
      if (visibilityFilter !== 'all') cParams.set('visibility', visibilityFilter);
      if (publishedFilter !== 'all') cParams.set('is_published', publishedFilter);
      if (deptFilter !== 'all') cParams.set('department_id', deptFilter);

      const [dashRes, coursesRes] = await Promise.all([
        fetchJson('/api/v1/lms/dashboard'),
        fetchJson(`/api/v1/lms/courses?${cParams.toString()}`),
      ]);

      setDashboard(dashRes);
      setCourses(coursesRes?.data || []);
      setCoursesTotal(coursesRes?.total || 0);

      if (dashRes?.lookups?.employees?.[0]) {
        setCourseForm((prev) => ({
          ...prev,
          owner_id: prev.owner_id || dashRes.lookups.employees[0].id,
        }));
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load Learning management workspace');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, visibilityFilter, publishedFilter, deptFilter, fetchJson]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const openCourseWorkspace = async (courseId: string) => {
    const detail = await fetchJson(`/api/v1/lms/courses/${courseId}`);
    setActiveCourse(detail);
    setActiveTab('courses');
  };

  const kpis = dashboard?.kpis || {};
  const lookups = dashboard?.lookups || {};

  const topTabs: Array<{ id: LmsAdminTab; label: string }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'courses', label: 'Created courses' },
    { id: 'approvals', label: 'Course unit approval & approvers' },
    { id: 'collaboration', label: 'Institute collaboration' },
    { id: 'employee_learnings', label: "Employee's learnings" },
    { id: 'certificates', label: 'Certificates & designs' },
    { id: 'reports', label: 'Reports (16)' },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <PageHeader
        title="Learning management"
        purpose="Build sequenced courses with audio, video, notes, URLs and auto-graded tests, approve units, collaborate across partner colleges, manage employee learnings, and issue completion certificates."
        breadcrumbs={[
          { label: 'Academics & Learning', href: '/dashboard' },
          { label: 'Learning management' },
        ]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="md" onClick={() => setTutorialOpen(true)}>
              View tutorial
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setCreateSheetOpen(true);
              }}
            >
              Create course
            </Button>
          </div>
        }
      />

      {error && (
        <div role="alert" className="p-3 rounded border border-[#B42318] bg-[#FCE9E7] text-[#B42318] text-sm">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="p-3 rounded border border-[#1F7A4D] bg-[#E5F3EB] text-[#1F7A4D] text-sm">
          {successMsg}
        </div>
      )}

      {/* Primary Module Tabs */}
      <div
        role="tablist"
        aria-label="Learning management sections"
        className="flex flex-wrap gap-1.5 bg-white p-2 rounded-lg border border-[#D5DBD7]"
      >
        {topTabs.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={activeTab === tab.id}
            onClick={() => {
              setActiveTab(tab.id);
              if (tab.id !== 'courses') setActiveCourse(null);
            }}
            className={`px-3.5 py-2 rounded text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === tab.id
                ? 'bg-[#23362F] text-white'
                : 'text-[#22272B] hover:bg-[#F4F6F3]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: DASHBOARD                                                    */}
      {/* =================================================================== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6" data-testid="lms-dashboard-tab">
          {/* KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Total courses', val: kpis.total_courses ?? 0, sub: `${kpis.published_courses ?? 0} published` },
              { label: 'Units & materials', val: kpis.total_contents ?? 0, sub: `${kpis.total_units ?? 0} units` },
              { label: 'Pending approvals', val: kpis.pending_approvals_count ?? 0, sub: `${kpis.approved_contents_count ?? 0} approved` },
              { label: 'Active learners', val: kpis.total_enrollments ?? 0, sub: `${kpis.completed_enrollments ?? 0} completed` },
              { label: 'Certificates issued', val: kpis.certificates_issued ?? 0, sub: `${kpis.badges_awarded ?? 0} badges` },
              { label: 'Avg course rating', val: `${kpis.avg_rating ?? '0.00'} ★`, sub: `${kpis.approved_collaborations ?? 0} collaborations` },
            ].map((card) => (
              <div key={card.label} className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
                <div className="text-xs text-[#5D676E]">{card.label}</div>
                <div className="text-xl font-bold text-[#22272B] mt-1">{loading ? '…' : card.val}</div>
                <div className="text-[11px] text-[#5D676E] mt-0.5">{card.sub}</div>
              </div>
            ))}
          </div>

          {/* Dashboard Shelves: Public Courses with QR, My Courses, My Learnings, Global, Institute */}
          <section className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap gap-1.5 border-b border-[#D5DBD7] pb-3">
              {(
                [
                  { id: 'public_qr', label: `Public courses with QR code (${dashboard?.sections?.public_courses?.length || 0})` },
                  { id: 'my_courses', label: `My courses (${dashboard?.sections?.my_courses?.length || 0})` },
                  { id: 'my_learnings', label: `My learnings (${dashboard?.sections?.my_learnings?.length || 0})` },
                  { id: 'global_courses', label: `Global courses (${dashboard?.sections?.global_courses?.length || 0})` },
                  { id: 'institute_courses', label: `Institute courses (${dashboard?.sections?.institute_courses?.length || 0})` },
                ] as const
              ).map((sh) => (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => setDashShelf(sh.id)}
                  className={`px-3 py-1.5 rounded text-xs font-semibold ${
                    dashShelf === sh.id ? 'bg-[#1E3A5F] text-white' : 'bg-[#F4F6F3] text-[#22272B]'
                  }`}
                >
                  {sh.label}
                </button>
              ))}
            </div>

            {dashShelf === 'public_qr' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="public-courses-qr-gallery">
                {(dashboard?.sections?.public_courses || []).length === 0 ? (
                  <p className="text-xs text-[#5D676E]">
                    No public or global courses yet. Set course visibility to Public or Global to generate QR codes.
                  </p>
                ) : (
                  (dashboard?.sections?.public_courses || []).map((pc: any) => (
                    <div
                      key={pc.id}
                      className="border border-[#D5DBD7] rounded-md p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-[#22272B]">{pc.title}</span>
                          <Badge variant="info">{pc.visibility}</Badge>
                        </div>
                        <div className="text-[#5D676E]">Instructor: {pc.owner_name}</div>
                        <div className="font-mono text-[11px] text-[#1E3A5F]">{pc.public_url}</div>
                        <div className="flex gap-2 pt-1">
                          <Button variant="secondary" size="sm" onClick={() => openCourseWorkspace(pc.id)}>
                            Open workspace
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={async () => {
                              const doc = await apiAction(
                                '/api/v1/lms/print',
                                'POST',
                                { kind: 'qr_poster', lms_course_id: pc.id },
                                'Rendered Public Course QR Poster PDF'
                              );
                              setPrintedDoc(doc);
                            }}
                          >
                            Print QR poster
                          </Button>
                        </div>
                      </div>
                      {pc.qr_svg && (
                        <div
                          className="shrink-0 w-28"
                          data-testid="public-course-qr-svg"
                          dangerouslySetInnerHTML={{ __html: pc.qr_svg }}
                        />
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {dashShelf === 'my_learnings' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {(dashboard?.sections?.my_learnings || []).length === 0 ? (
                  <p className="text-[#5D676E]">No active personal enrollments yet. Visit Staff My Learning (/my-learning) to enroll.</p>
                ) : (
                  (dashboard?.sections?.my_learnings || []).map((ml: any) => (
                    <div key={ml.enrollment_id} className="p-3 border border-[#D5DBD7] rounded flex items-center justify-between">
                      <div>
                        <div className="font-bold text-[#22272B]">{ml.title}</div>
                        <div className="text-[#5D676E]">
                          Progress: {ml.progress_pct}% · {ml.points} points
                        </div>
                      </div>
                      <a
                        href="/my-learning"
                        className="px-3 py-1.5 rounded bg-[#1E3A5F] text-white font-medium"
                      >
                        Continue learning
                      </a>
                    </div>
                  ))
                )}
              </div>
            )}

            {['my_courses', 'global_courses', 'institute_courses'].includes(dashShelf) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {(dashboard?.sections?.[dashShelf] || []).map((c: any) => (
                  <div key={c.id} className="p-3.5 border border-[#D5DBD7] rounded flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-[#22272B]">{c.title}</div>
                      <div className="text-[#5D676E]">
                        {c.owner_name} · {c.units_count || 0} units · {c.learners_count || 0} learners
                      </div>
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => openCourseWorkspace(c.id)}>
                      Open course
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Student Side & Faculty Side Security and Compliance Enhancements */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="lms-security-compliance-cards">
            <section className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-[#22272B]">
                  Student side – security and compliance enhancement
                </h3>
                <Badge variant="success">Enforced</Badge>
              </div>
              <ul className="list-disc pl-4 space-y-1 text-[#5D676E]">
                {(dashboard?.security_compliance?.student_side?.controls || []).map((item: string, i: number) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </section>

            <section className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-[#22272B]">
                  Faculty side – security and compliance enhancement
                </h3>
                <Badge variant="success">Enforced</Badge>
              </div>
              <ul className="list-disc pl-4 space-y-1 text-[#5D676E]">
                {(dashboard?.security_compliance?.faculty_side?.controls || []).map((item: string, i: number) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: CREATED COURSES & COURSE WORKSPACE                           */}
      {/* =================================================================== */}
      {activeTab === 'courses' && (
        <div className="space-y-4" data-testid="lms-courses-tab">
          {/* Page numbering & Assessment sync banner */}
          <div
            className="p-3.5 rounded-lg border border-[#C3D4E7] bg-[#E6ECF3]/60 text-xs text-[#1E3A5F] space-y-1"
            data-testid="lms-page-numbering-notice"
          >
            <div>
              <strong>Course file template export notice:</strong>{' '}
              {dashboard?.page_numbering_notice ||
                'Automatic cross-attachment page numbering is not supported; section-wise unit indexing is generated.'}
            </div>
            <div>
              <strong>Assessment &amp; immediate marks display:</strong> LMS Test papers auto-publish on approval and synchronize student scores across <code>lms_progress</code> and <code>exam_attempt</code> immediately.
            </div>
          </div>

          {activeCourse ? (
            <CourseWorkspacePanel
              course={activeCourse}
              lookups={lookups}
              supportedFormats={dashboard?.supported_formats}
              onRefreshCourse={openCourseWorkspace}
              onCloseWorkspace={() => {
                setActiveCourse(null);
                loadWorkspace();
              }}
              apiAction={apiAction}
              fetchJson={fetchJson}
              triggerCsvDownload={triggerCsvDownload}
              onPrintPreview={(doc) => setPrintedDoc(doc)}
            />
          ) : (
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-4">
              {/* Filter Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs">
                <input
                  type="text"
                  aria-label="Search courses"
                  placeholder="Search course title or description..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="px-3 py-2 border border-[#D5DBD7] rounded"
                />
                <select
                  aria-label="Filter visibility"
                  value={visibilityFilter}
                  onChange={(e) => setVisibilityFilter(e.target.value)}
                  className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="all">All visibilities</option>
                  <option value="institute">Institute</option>
                  <option value="public">Public (QR)</option>
                  <option value="global">Global</option>
                </select>
                <select
                  aria-label="Filter publish state"
                  value={publishedFilter}
                  onChange={(e) => setPublishedFilter(e.target.value)}
                  className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="all">Published &amp; Draft</option>
                  <option value="true">Published</option>
                  <option value="false">Draft</option>
                </select>
                <select
                  aria-label="Filter department"
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="all">All departments</option>
                  {(lookups?.departments || []).map((d: any) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setShowCols(!showCols)}>
                    Columns
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      const params = new URLSearchParams();
                      if (searchQuery.trim()) params.set('search', searchQuery.trim());
                      if (visibilityFilter !== 'all') params.set('visibility', visibilityFilter);
                      if (publishedFilter !== 'all') params.set('is_published', publishedFilter);
                      const exp = await fetchJson(`/api/v1/lms/courses/export?${params.toString()}`);
                      triggerCsvDownload(exp.csv, exp.file_name || 'lms_courses.csv');
                    }}
                  >
                    Export CSV
                  </Button>
                </div>
              </div>

              {showCols && (
                <div className="flex flex-wrap gap-3 p-2.5 bg-[#F4F6F3] rounded text-xs">
                  {Object.keys(cols).map((k) => (
                    <label key={k} className="flex items-center gap-1.5 capitalize">
                      <input
                        type="checkbox"
                        checked={cols[k]}
                        onChange={(e) => setCols({ ...cols, [k]: e.target.checked })}
                      />
                      <span>{k}</span>
                    </label>
                  ))}
                </div>
              )}

              {courses.length === 0 ? (
                <EmptyState
                  title="No LMS courses found"
                  description="Create a new course or adjust your search and visibility filters."
                  actionLabel="Create course"
                  onAction={() => setCreateSheetOpen(true)}
                />
              ) : (
                <div className="border border-[#D5DBD7] rounded overflow-x-auto">
                  <table className="w-full text-left text-[13px] leading-[18px]">
                    <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs">
                      <tr>
                        {cols.course && <th className="p-3">Course</th>}
                        {cols.visibility && <th className="p-3">Visibility &amp; status</th>}
                        {cols.owner && <th className="p-3">Instructor</th>}
                        {cols.units && <th className="p-3">Units / syllabus</th>}
                        {cols.learners && <th className="p-3">Learners</th>}
                        {cols.rating && <th className="p-3">Rating</th>}
                        <th className="p-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D5DBD7]">
                      {courses.map((c: any) => (
                        <tr key={c.id} className="hover:bg-[#F4F6F3]/50">
                          {cols.course && (
                            <td className="p-3">
                              <div className="font-semibold text-[#22272B]">{c.title}</div>
                              {c.academic_course_code && (
                                <div className="text-xs text-[#5D676E]">
                                  Offering: {c.academic_course_code} — {c.academic_course_title}
                                </div>
                              )}
                            </td>
                          )}
                          {cols.visibility && (
                            <td className="p-3 space-x-1">
                              <Badge variant="info">{c.visibility}</Badge>
                              <Badge variant={c.is_published ? 'success' : 'neutral'}>
                                {c.is_published ? 'Published' : 'Draft'}
                              </Badge>
                            </td>
                          )}
                          {cols.owner && (
                            <td className="p-3">
                              <div>{c.owner_name}</div>
                              <div className="text-xs text-[#5D676E]">{c.department_name}</div>
                            </td>
                          )}
                          {cols.units && (
                            <td className="p-3 text-xs">
                              {c.units_count || 0} units · {c.contents_count || 0} items ·{' '}
                              {c.linked_syllabus_units_count || 0} syllabus links
                            </td>
                          )}
                          {cols.learners && <td className="p-3 font-semibold">{c.learners_count || 0}</td>}
                          {cols.rating && <td className="p-3">{c.avg_rating || '0.00'} ★</td>}
                          <td className="p-3 flex flex-wrap gap-1.5">
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => openCourseWorkspace(c.id)}
                            >
                              Open course workspace
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => setCourseToDelete(c)}
                            >
                              Delete
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="text-xs text-[#5D676E]">Showing {courses.length} of {coursesTotal} courses</div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TABS 3–7: GOVERNANCE, COLLABORATION, EMPLOYEES, CERTIFICATES, REPORTS */}
      {/* =================================================================== */}
      {activeTab === 'approvals' && (
        <ApprovalsAndApproversPanel
          lookups={lookups}
          apiAction={apiAction}
          fetchJson={fetchJson}
          triggerCsvDownload={triggerCsvDownload}
          onPrintPreview={(doc) => setPrintedDoc(doc)}
        />
      )}

      {activeTab === 'collaboration' && (
        <InstituteCollaborationPanel
          lookups={lookups}
          apiAction={apiAction}
          fetchJson={fetchJson}
          triggerCsvDownload={triggerCsvDownload}
          onPrintPreview={(doc) => setPrintedDoc(doc)}
        />
      )}

      {activeTab === 'employee_learnings' && (
        <EmployeeLearningsPanel
          lookups={lookups}
          apiAction={apiAction}
          fetchJson={fetchJson}
          triggerCsvDownload={triggerCsvDownload}
          onOpenCourse={openCourseWorkspace}
          onPrintPreview={(doc) => setPrintedDoc(doc)}
        />
      )}

      {activeTab === 'certificates' && (
        <CertificatesAndDesignsPanel
          lookups={lookups}
          apiAction={apiAction}
          fetchJson={fetchJson}
          triggerCsvDownload={triggerCsvDownload}
          onPrintPreview={(doc) => setPrintedDoc(doc)}
        />
      )}

      {activeTab === 'reports' && (
        <LmsReportsPanel
          lookups={lookups}
          reportCatalog={dashboard?.report_catalog || []}
          apiAction={apiAction}
          fetchJson={fetchJson}
          triggerCsvDownload={triggerCsvDownload}
          onPrintPreview={(doc) => setPrintedDoc(doc)}
        />
      )}

      {/* SideSheet: View Tutorial */}
      <SideSheet
        isOpen={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        title="Learning management tutorial"
        subtitle="End-to-end guide to Campus ERP Learning Management"
      >
        <div className="space-y-3 text-xs" data-testid="lms-tutorial-drawer">
          {(dashboard?.tutorial_steps || []).map((st: any) => (
            <div key={st.step} className="p-3 rounded border border-[#D5DBD7] bg-[#F4F6F3] space-y-1">
              <div className="font-bold text-[#1E3A5F]">
                Step {st.step}: {st.title}
              </div>
              <p className="text-[#22272B]">{st.detail}</p>
            </div>
          ))}
        </div>
      </SideSheet>

      {/* SideSheet: Create Course (with Multi-Syllabus Unit Linking) */}
      <SideSheet
        isOpen={createSheetOpen}
        onClose={() => setCreateSheetOpen(false)}
        title="Create LMS course"
        subtitle="Configure visibility, owner, certificate template, and optional multi-unit academic syllabus linking."
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const created = await apiAction(
              '/api/v1/lms/courses',
              'POST',
              {
                title: courseForm.title,
                description: courseForm.description,
                offering_id: courseForm.offering_id || null,
                owner_id: courseForm.owner_id || null,
                visibility: courseForm.visibility,
                self_enrol: courseForm.self_enrol,
                is_published: courseForm.is_published,
                certificate_template_id: courseForm.certificate_template_id || null,
                syllabus_unit_ids: courseForm.syllabus_unit_ids,
                config: {
                  is_addon_certificate_program: courseForm.is_addon_certificate_program,
                  is_platform_product_training: courseForm.is_platform_product_training,
                },
              },
              'Created LMS course'
            );
            setCreateSheetOpen(false);
            setCourseForm((prev) => ({ ...prev, title: '', description: '', syllabus_unit_ids: [] }));
            await loadWorkspace();
            if (created?.id) {
              await openCourseWorkspace(created.id);
            }
          }}
          className="space-y-3.5 text-xs"
        >
          <div>
            <label className="block font-semibold mb-1">Course title</label>
            <input
              type="text"
              required
              aria-label="New course title"
              value={courseForm.title}
              onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
              placeholder="e.g. Cloud Native Distributed Systems"
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Description</label>
            <textarea
              rows={2}
              aria-label="Course description"
              value={courseForm.description}
              onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
              className="w-full p-2 border border-[#D5DBD7] rounded"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold mb-1">Visibility</label>
              <select
                aria-label="New course visibility"
                value={courseForm.visibility}
                onChange={(e) => setCourseForm({ ...courseForm, visibility: e.target.value })}
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="institute">Institute</option>
                <option value="public">Public (with QR Code)</option>
                <option value="global">Global</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Owner instructor</label>
              <select
                aria-label="Owner instructor"
                value={courseForm.owner_id}
                onChange={(e) => setCourseForm({ ...courseForm, owner_id: e.target.value })}
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                {(lookups?.employees || []).map((emp: any) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name} ({emp.employee_code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">Academic course offering (optional)</label>
            <select
              aria-label="Academic course offering"
              value={courseForm.offering_id}
              onChange={(e) => setCourseForm({ ...courseForm, offering_id: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="">Standalone training / non-offering course</option>
              {(lookups?.offerings || []).map((o: any) => (
                <option key={o.id} value={o.id}>
                  {o.course_code} — {o.course_title} ({o.term_name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Link course to multiple syllabus units</label>
            <div className="max-h-32 overflow-y-auto border border-[#D5DBD7] rounded p-2 space-y-1">
              {(lookups?.syllabus_units || []).map((su: any) => {
                const checked = courseForm.syllabus_unit_ids.includes(String(su.id));
                return (
                  <label key={su.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...courseForm.syllabus_unit_ids, String(su.id)]
                          : courseForm.syllabus_unit_ids.filter((x) => x !== String(su.id));
                        setCourseForm({ ...courseForm, syllabus_unit_ids: next });
                      }}
                    />
                    <span>
                      [{su.course_code}] Unit {su.seq}: {su.title}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={courseForm.self_enrol}
                onChange={(e) => setCourseForm({ ...courseForm, self_enrol: e.target.checked })}
              />
              <span>Enable learner self-enrollment</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={courseForm.is_addon_certificate_program}
                onChange={(e) =>
                  setCourseForm({ ...courseForm, is_addon_certificate_program: e.target.checked })
                }
              />
              <span>Tag as Add-on / Certificate Program</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={courseForm.is_platform_product_training}
                onChange={(e) =>
                  setCourseForm({ ...courseForm, is_platform_product_training: e.target.checked })
                }
              />
              <span>Tag as Campus ERP Platform Product Training</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="md" onClick={() => setCreateSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md">
              Create course
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* Delete Course Dialog */}
      <Dialog
        isOpen={Boolean(courseToDelete)}
        onClose={() => setCourseToDelete(null)}
        title="Delete LMS course"
        description={`Delete or archive "${courseToDelete?.title}"?`}
        confirmLabel="Confirm delete"
        onConfirm={async () => {
          if (!courseToDelete) return;
          await apiAction(`/api/v1/lms/courses/${courseToDelete.id}`, 'DELETE', undefined, 'Removed LMS course');
          setCourseToDelete(null);
          await loadWorkspace();
        }}
      />

      {/* Printed PDF / Document Preview Modal */}
      {printedDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Rendered PDF Document Preview"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          data-testid="lms-printed-pdf-preview"
        >
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4 border border-[#D5DBD7]">
            <div className="flex items-center justify-between border-b border-[#D5DBD7] pb-3">
              <h3 className="font-bold text-base text-[#22272B]">
                Rendered PDF Document ({printedDoc.file_name || printedDoc.certificate_file_name || 'LMS PDF'})
              </h3>
              <Button variant="secondary" size="sm" onClick={() => setPrintedDoc(null)}>
                Close preview
              </Button>
            </div>
            <div
              className="prose prose-sm max-w-none border border-[#D5DBD7] rounded p-4 bg-[#F4F6F3]"
              dangerouslySetInnerHTML={{ __html: printedDoc.rendered_html || '' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
