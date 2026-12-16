'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, Dialog, EmptyState } from '@campus-erp/ui';
import {
  CsvImportSideSheet,
  PrintedPdfModal,
  SignupTabPanel,
  LoginTabPanel,
  formatDdMmYyyy,
} from './components/SignupAndLoginPanels';

type OnlineCoursesTab = 'dashboard' | 'create_courses' | 'signup' | 'login';

export default function OnlineCoursesAdminPage() {
  const [activeTab, setActiveTab] = useState<OnlineCoursesTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<any>(null);

  // Courses list state ("Create Courses")
  const [courses, setCourses] = useState<any[]>([]);
  const [coursesTotal, setCoursesTotal] = useState(0);
  const [coursesPage, setCoursesPage] = useState(1);
  const [coursesTotalPages, setCoursesTotalPages] = useState(1);
  const [courseSearch, setCourseSearch] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState('all');
  const [publishedFilter, setPublishedFilter] = useState('all');
  const [selfEnrolFilter, setSelfEnrolFilter] = useState('all');
  const [courseSort, setCourseSort] = useState('newest');
  const [showCourseCols, setShowCourseCols] = useState(false);
  const [courseCols, setCourseCols] = useState<Record<string, boolean>>({
    course: true,
    visibility: true,
    instructor: true,
    curriculum: true,
    learners: true,
    status: true,
  });

  // External enrollments state
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [enrollmentsTotal, setEnrollmentsTotal] = useState(0);
  const [enrollmentCourseFilter, setEnrollmentCourseFilter] = useState('all');
  const [enrollmentStatusFilter, setEnrollmentStatusFilter] = useState('all');
  const [enrollmentSearch, setEnrollmentSearch] = useState('');

  // External learners state ("Signup")
  const [learners, setLearners] = useState<any[]>([]);
  const [learnersTotal, setLearnersTotal] = useState(0);
  const [learnerPage, setLearnerPage] = useState(1);
  const [learnerTotalPages, setLearnerTotalPages] = useState(1);
  const [learnerSearch, setLearnerSearch] = useState('');
  const [learnerStatusFilter, setLearnerStatusFilter] = useState('all');
  const [learnerSort, setLearnerSort] = useState('newest');

  // SideSheets & Dialogs
  const [courseSheetOpen, setCourseSheetOpen] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseForm, setCourseForm] = useState({
    title: '',
    description: '',
    visibility: 'public' as 'public' | 'global',
    public_slug: '',
    owner_id: '',
    offering_id: '',
    certificate_template_id: '',
    promote_from_course_id: '',
    self_enrol: true,
    is_published: true,
    category: 'Technology',
    level: 'Beginner',
    duration_hours: '16',
    starter_unit_title: 'Unit 1: Core Foundations',
    starter_lesson_title: 'Overview & Self-Paced Study Guide',
    starter_lesson_url: 'https://campus-erp.edu.in/open-learning/guide',
  });

  const [qrCourse, setQrCourse] = useState<any | null>(null);
  const [courseToDelete, setCourseToDelete] = useState<any | null>(null);
  const [enrollmentToDelete, setEnrollmentToDelete] = useState<any | null>(null);
  const [templateSheetOpen, setTemplateSheetOpen] = useState(false);
  const [templateForm, setTemplateForm] = useState({
    id: '',
    kind: 'certificate' as 'certificate' | 'other',
    name: 'Public Online Course Completion Certificate',
    orientation: 'landscape' as 'landscape' | 'portrait',
    header_html: '',
    body_html: '',
    footer_html: '',
  });

  const [importTarget, setImportTarget] = useState<'courses' | 'learners' | 'enrollments' | null>(
    null
  );
  const [printedDoc, setPrintedDoc] = useState<any | null>(null);

  const fetchJson = useCallback(async (url: string) => {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || body.message || `Request failed (${res.status})`);
    }
    return res.json();
  }, []);

  const apiAction = useCallback(async (url: string, method: string, body?: any, okMsg?: string) => {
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
  }, []);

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

  const loadDashboard = useCallback(async () => {
    const data = await fetchJson('/api/v1/online-courses/dashboard');
    setDashboard(data);
    if (data?.templates?.[0]) {
      const t = data.templates[0];
      setTemplateForm({
        id: String(t.id),
        kind: t.kind === 'other' ? 'other' : 'certificate',
        name: t.name || '',
        orientation: t.orientation === 'portrait' ? 'portrait' : 'landscape',
        header_html: t.layout?.header_html || '',
        body_html: t.body_html || '',
        footer_html: t.layout?.footer_html || '',
      });
    }
  }, [fetchJson]);

  const loadCourses = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(coursesPage),
      limit: '20',
      sort: courseSort,
    });
    if (courseSearch.trim()) params.set('search', courseSearch.trim());
    if (visibilityFilter !== 'all') params.set('visibility', visibilityFilter);
    if (publishedFilter !== 'all') params.set('is_published', publishedFilter);
    if (selfEnrolFilter !== 'all') params.set('self_enrol', selfEnrolFilter);

    const res = await fetchJson(`/api/v1/online-courses/courses?${params.toString()}`);
    setCourses(res.data || []);
    setCoursesTotal(res.total || 0);
    setCoursesTotalPages(res.totalPages || 1);
  }, [
    coursesPage,
    courseSort,
    courseSearch,
    visibilityFilter,
    publishedFilter,
    selfEnrolFilter,
    fetchJson,
  ]);

  const loadEnrollments = useCallback(async () => {
    const params = new URLSearchParams({ limit: '25' });
    if (enrollmentCourseFilter !== 'all') params.set('lms_course_id', enrollmentCourseFilter);
    if (enrollmentStatusFilter !== 'all') params.set('status', enrollmentStatusFilter);
    if (enrollmentSearch.trim()) params.set('search', enrollmentSearch.trim());

    const res = await fetchJson(`/api/v1/online-courses/enrollments?${params.toString()}`);
    setEnrollments(res.data || []);
    setEnrollmentsTotal(res.total || 0);
  }, [enrollmentCourseFilter, enrollmentStatusFilter, enrollmentSearch, fetchJson]);

  const loadLearners = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(learnerPage),
      limit: '20',
      sort: learnerSort,
    });
    if (learnerSearch.trim()) params.set('search', learnerSearch.trim());
    if (learnerStatusFilter !== 'all') params.set('enrollment_status', learnerStatusFilter);

    const res = await fetchJson(`/api/v1/online-courses/learners?${params.toString()}`);
    setLearners(res.data || []);
    setLearnersTotal(res.total || 0);
    setLearnerTotalPages(res.totalPages || 1);
  }, [learnerPage, learnerSort, learnerSearch, learnerStatusFilter, fetchJson]);

  const refreshAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      await Promise.all([loadDashboard(), loadCourses(), loadEnrollments(), loadLearners()]);
    } catch (err: any) {
      setError(err.message || 'Failed to load Online courses module');
    } finally {
      setLoading(false);
    }
  }, [loadDashboard, loadCourses, loadEnrollments, loadLearners]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const openCreateCourseSheet = () => {
    setEditingCourseId(null);
    setCourseForm({
      title: '',
      description: '',
      visibility: 'public',
      public_slug: '',
      owner_id: dashboard?.lookups?.employees?.[0]?.id || '',
      offering_id: '',
      certificate_template_id: dashboard?.lookups?.certificate_templates?.[0]?.id || '',
      promote_from_course_id: '',
      self_enrol: true,
      is_published: true,
      category: 'Technology',
      level: 'Beginner',
      duration_hours: '16',
      starter_unit_title: 'Unit 1: Core Foundations',
      starter_lesson_title: 'Overview & Self-Paced Study Guide',
      starter_lesson_url: 'https://campus-erp.edu.in/open-learning/guide',
    });
    setCourseSheetOpen(true);
  };

  const openEditCourseSheet = (c: any) => {
    setEditingCourseId(c.id);
    setCourseForm({
      title: c.title || '',
      description: c.description || '',
      visibility: c.visibility === 'global' ? 'global' : 'public',
      public_slug: c.public_slug || '',
      owner_id: c.owner_id || '',
      offering_id: c.offering_id || '',
      certificate_template_id: c.certificate_template_id || '',
      promote_from_course_id: '',
      self_enrol: Boolean(c.self_enrol),
      is_published: Boolean(c.is_published),
      category: c.config?.category || 'Technology',
      level: c.config?.level || 'Beginner',
      duration_hours: String(c.config?.duration_hours || '16'),
      starter_unit_title: '',
      starter_lesson_title: '',
      starter_lesson_url: '',
    });
    setCourseSheetOpen(true);
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, any> = {
      title: courseForm.title,
      description: courseForm.description || null,
      visibility: courseForm.visibility,
      public_slug: courseForm.public_slug || undefined,
      owner_id: courseForm.owner_id || undefined,
      offering_id: courseForm.offering_id || null,
      certificate_template_id: courseForm.certificate_template_id || null,
      promote_from_course_id: !editingCourseId && courseForm.promote_from_course_id
        ? courseForm.promote_from_course_id
        : undefined,
      self_enrol: courseForm.self_enrol,
      is_published: courseForm.is_published,
      config: {
        category: courseForm.category,
        level: courseForm.level,
        duration_hours: Number(courseForm.duration_hours) || 12,
      },
    };

    if (!editingCourseId && !courseForm.promote_from_course_id && courseForm.starter_unit_title.trim()) {
      payload.starter_units = [
        {
          title: courseForm.starter_unit_title.trim(),
          lessons: courseForm.starter_lesson_title.trim()
            ? [
                {
                  title: courseForm.starter_lesson_title.trim(),
                  kind: 'url',
                  url:
                    courseForm.starter_lesson_url.trim() ||
                    'https://campus-erp.edu.in/open-learning/guide',
                },
              ]
            : [],
        },
      ];
    }

    if (editingCourseId) {
      await apiAction(
        `/api/v1/online-courses/courses/${editingCourseId}`,
        'PUT',
        payload,
        'Updated online course'
      );
    } else {
      await apiAction('/api/v1/online-courses/courses', 'POST', payload, 'Created public online course');
    }
    setCourseSheetOpen(false);
    await Promise.all([loadDashboard(), loadCourses()]);
  };

  const handleTogglePublish = async (c: any) => {
    await apiAction(
      `/api/v1/online-courses/courses/${c.id}/publish`,
      'POST',
      { is_published: !c.is_published },
      !c.is_published ? 'Published online course to public catalogue' : 'Unpublished online course'
    );
    await Promise.all([loadDashboard(), loadCourses()]);
  };

  const handleExportCourses = async () => {
    const params = new URLSearchParams();
    if (courseSearch.trim()) params.set('search', courseSearch.trim());
    if (visibilityFilter !== 'all') params.set('visibility', visibilityFilter);
    if (publishedFilter !== 'all') params.set('is_published', publishedFilter);
    if (selfEnrolFilter !== 'all') params.set('self_enrol', selfEnrolFilter);
    const res = await fetch(`/api/v1/online-courses/courses/export?${params.toString()}`, {
      credentials: 'include',
    });
    const csv = await res.text();
    triggerCsvDownload(csv, 'online_courses_export.csv');
  };

  const handleExportEnrollments = async () => {
    const params = new URLSearchParams();
    if (enrollmentCourseFilter !== 'all') params.set('lms_course_id', enrollmentCourseFilter);
    if (enrollmentStatusFilter !== 'all') params.set('status', enrollmentStatusFilter);
    if (enrollmentSearch.trim()) params.set('search', enrollmentSearch.trim());
    const res = await fetch(`/api/v1/online-courses/enrollments/export?${params.toString()}`, {
      credentials: 'include',
    });
    const csv = await res.text();
    triggerCsvDownload(csv, 'external_enrollments_export.csv');
  };

  const handleExportLearners = async () => {
    const params = new URLSearchParams();
    if (learnerSearch.trim()) params.set('search', learnerSearch.trim());
    if (learnerStatusFilter !== 'all') params.set('enrollment_status', learnerStatusFilter);
    const res = await fetch(`/api/v1/online-courses/learners/export?${params.toString()}`, {
      credentials: 'include',
    });
    const csv = await res.text();
    triggerCsvDownload(csv, 'external_learners_export.csv');
  };

  const handlePrint = async (payload: {
    print_type: 'certificate' | 'catalogue' | 'course_poster';
    enrollment_id?: string;
    lms_course_id?: string;
  }) => {
    const doc = await apiAction(
      '/api/v1/online-courses/print',
      'POST',
      payload,
      'Rendered PDF from document template'
    );
    setPrintedDoc(doc);
    await Promise.all([loadDashboard(), loadEnrollments()]);
  };

  const kpis = dashboard?.kpis || {};

  return (
    <div className="space-y-6">
      <PageHeader
        title="Online courses (public)"
        purpose="Publish self-paced public and global online courses, manage external learner sign-up and sign-in, and issue completion certificates."
        breadcrumbs={[
          { label: 'Academics & Learning', href: '/dashboard' },
          { label: 'Online courses (public)' },
        ]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/public/online-courses"
              className="inline-flex items-center justify-center rounded border border-[#D5DBD7] bg-white px-3 py-2 text-xs font-medium text-[#22272B] hover:bg-[#F4F6F3] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
            >
              Open public catalogue
            </a>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => handlePrint({ print_type: 'catalogue' })}
            >
              Print catalogue PDF
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => {
                setActiveTab('create_courses');
                openCreateCourseSheet();
              }}
            >
              Create online course
            </Button>
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-[#F7BCB6] bg-[#FCE9E7] px-4 py-3 text-sm text-[#B42318] flex items-center justify-between"
        >
          <span>{error}</span>
          <Button type="button" variant="secondary" size="sm" onClick={refreshAll}>
            Retry
          </Button>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="rounded-lg border border-[#B7DFC9] bg-[#E5F3EB] px-4 py-3 text-sm text-[#1F7A4D] flex items-center justify-between"
        >
          <span>{successMsg}</span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-xs underline focus:outline-none"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4 Documented Sub-module Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Online courses sections"
        className="flex flex-wrap gap-1 border-b border-[#D5DBD7]"
      >
        {(
          [
            { id: 'dashboard', label: 'Dashboard' },
            { id: 'create_courses', label: 'Create Courses' },
            { id: 'signup', label: 'Signup' },
            { id: 'login', label: 'Log in' },
          ] as { id: OnlineCoursesTab; label: string }[]
        ).map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
                selected
                  ? 'border-[#E3A21A] text-[#1E3A5F] bg-white rounded-t'
                  : 'border-transparent text-[#5D676E] hover:text-[#22272B]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading && !dashboard ? (
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-10 text-center text-sm text-[#5D676E]">
          Loading public course catalogue, external learners, and enrollments...
        </div>
      ) : (
        <>
          {/* ===================== TAB 1: DASHBOARD ===================== */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* KPI Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-4">
                  <div className="text-xs font-medium text-[#5D676E]">Public & global courses</div>
                  <div className="mt-1 text-2xl font-bold text-[#22272B]">
                    {kpis.published_courses ?? 0}{' '}
                    <span className="text-sm font-normal text-[#5D676E]">
                      / {kpis.total_courses ?? 0} published
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge variant="success">{kpis.self_enrol_courses ?? 0} self-enrol open</Badge>
                    <Badge variant="attention">{kpis.global_courses ?? 0} global</Badge>
                  </div>
                </div>

                <div className="rounded-lg border border-[#D5DBD7] bg-white p-4">
                  <div className="text-xs font-medium text-[#5D676E]">External learners</div>
                  <div className="mt-1 text-2xl font-bold text-[#22272B]">
                    {kpis.total_external_learners ?? 0}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge variant="info">{kpis.active_external_learners ?? 0} enrolled</Badge>
                    <Badge variant="neutral">+{kpis.new_learners_30d ?? 0} in 30d</Badge>
                  </div>
                </div>

                <div className="rounded-lg border border-[#D5DBD7] bg-white p-4">
                  <div className="text-xs font-medium text-[#5D676E]">Course completions</div>
                  <div className="mt-1 text-2xl font-bold text-[#1F7A4D]">
                    {kpis.completed_enrollments ?? 0}{' '}
                    <span className="text-sm font-normal text-[#5D676E]">
                      / {kpis.total_external_enrollments ?? 0} enrollments
                    </span>
                  </div>
                  <div className="mt-2 text-xs text-[#5D676E]">
                    Average progress: <strong>{kpis.avg_progress_pct ?? '0.00'}%</strong>
                  </div>
                </div>

                <div className="rounded-lg border border-[#D5DBD7] bg-white p-4">
                  <div className="text-xs font-medium text-[#5D676E]">
                    Certificates & learner rating
                  </div>
                  <div className="mt-1 text-2xl font-bold text-[#1E3A5F]">
                    {kpis.certificates_issued ?? 0}{' '}
                    <span className="text-sm font-normal text-[#5D676E]">certificates</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-xs text-[#5D676E]">
                    <span>{kpis.total_points_awarded ?? 0} pts</span>
                    <span>•</span>
                    <span>★ {kpis.avg_rating ?? '0'}</span>
                  </div>
                </div>
              </div>

              {/* Featured Public Courses with QR Codes */}
              <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#22272B]">
                      Featured public course catalogue
                    </h2>
                    <p className="text-xs text-[#5D676E]">
                      Shareable course URLs and QR codes for external learners.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setActiveTab('create_courses')}
                  >
                    Manage all courses
                  </Button>
                </div>

                {(dashboard?.featured_courses || []).length === 0 ? (
                  <EmptyState
                    title="No public courses published yet"
                    description="Create a public or global online course to open external learner sign-ups."
                    actionLabel="Create online course"
                    onAction={() => {
                      setActiveTab('create_courses');
                      openCreateCourseSheet();
                    }}
                  />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(dashboard?.featured_courses || []).map((fc: any) => (
                      <div
                        key={fc.id}
                        className="rounded-lg border border-[#D5DBD7] p-4 flex items-start justify-between gap-4 hover:border-[#1E3A5F] transition-colors"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={fc.is_published ? 'success' : 'neutral'}>
                              {fc.is_published ? 'Published' : 'Draft'}
                            </Badge>
                            <Badge variant={fc.visibility === 'global' ? 'attention' : 'info'}>
                              {fc.visibility}
                            </Badge>
                            {fc.self_enrol && <Badge variant="neutral">Self-enrol</Badge>}
                          </div>
                          <h3 className="text-sm font-bold text-[#22272B] truncate">{fc.title}</h3>
                          <p className="text-xs text-[#5D676E]">
                            Instructor: {fc.owner_name} • {fc.units_count || 0} units •{' '}
                            {fc.external_learners_count || 0} external learners (
                            {fc.completed_count || 0} completed)
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <a
                              href={fc.public_url}
                              className="text-xs font-medium text-[#1E3A5F] hover:underline"
                            >
                              {fc.public_url}
                            </a>
                            <Button
                              type="button"
                              variant="quiet"
                              size="sm"
                              onClick={() =>
                                handlePrint({ print_type: 'course_poster', lms_course_id: fc.id })
                              }
                            >
                              Print poster
                            </Button>
                          </div>
                        </div>
                        {fc.qr_svg && (
                          <div
                            className="shrink-0"
                            dangerouslySetInnerHTML={{ __html: fc.qr_svg }}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Recent Signups & Recent External Enrollments */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#22272B]">
                      Recent external learner sign-ups
                    </h2>
                    <Button
                      type="button"
                      variant="quiet"
                      size="sm"
                      onClick={() => setActiveTab('signup')}
                    >
                      Open Signup →
                    </Button>
                  </div>
                  {(dashboard?.recent_learners || []).length === 0 ? (
                    <p className="text-xs text-[#5D676E]">No external learners registered yet.</p>
                  ) : (
                    <ul className="divide-y divide-[#D5DBD7] text-sm">
                      {(dashboard?.recent_learners || []).map((rl: any) => (
                        <li key={rl.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-[#22272B]">{rl.name}</div>
                            <div className="text-xs text-[#5D676E]">{rl.email}</div>
                          </div>
                          <div className="text-right">
                            <Badge variant="info">{rl.enrollments_count || 0} courses</Badge>
                            <div className="text-[11px] text-[#5D676E] mt-0.5">
                              {formatDdMmYyyy(rl.created_at)}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#22272B]">
                      Recent external course enrollments
                    </h2>
                    <Button
                      type="button"
                      variant="quiet"
                      size="sm"
                      onClick={() => setActiveTab('create_courses')}
                    >
                      Manage enrollments →
                    </Button>
                  </div>
                  {(dashboard?.recent_enrollments || []).length === 0 ? (
                    <p className="text-xs text-[#5D676E]">No external course enrollments yet.</p>
                  ) : (
                    <ul className="divide-y divide-[#D5DBD7] text-sm">
                      {(dashboard?.recent_enrollments || []).map((re: any) => {
                        const isDone = Number(re.progress_pct) >= 100 || Boolean(re.completed_at);
                        return (
                          <li
                            key={re.id}
                            className="py-2.5 flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="font-semibold text-[#22272B]">{re.learner_name}</div>
                              <div className="text-xs text-[#5D676E]">{re.course_title}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant={isDone ? 'success' : 'info'}>
                                {re.progress_pct}%
                              </Badge>
                              {isDone && (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    handlePrint({
                                      print_type: 'certificate',
                                      enrollment_id: re.id,
                                    })
                                  }
                                >
                                  Certificate
                                </Button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* ===================== TAB 2: CREATE COURSES ===================== */}
          {activeTab === 'create_courses' && (
            <div className="space-y-6">
              {/* Public & Global Courses Data Table */}
              <section className="rounded-lg border border-[#D5DBD7] bg-white overflow-hidden">
                <div className="p-4 border-b border-[#D5DBD7] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#F4F6F3]/60">
                  <div>
                    <h2 className="text-base font-bold text-[#22272B]">
                      Public & global online courses ({coursesTotal})
                    </h2>
                    <p className="text-xs text-[#5D676E]">
                      Create standalone public courses, promote LMS courses, and manage public slugs and certificates.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setTemplateSheetOpen(true)}
                    >
                      Certificate template
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setImportTarget('courses')}
                    >
                      Import CSV
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleExportCourses}
                    >
                      Export CSV
                    </Button>
                    <div className="relative">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setShowCourseCols((v) => !v)}
                      >
                        Columns
                      </Button>
                      {showCourseCols && (
                        <div className="absolute right-0 mt-1 w-44 rounded border border-[#D5DBD7] bg-white shadow-lg p-2 z-20 space-y-1 text-xs">
                          {Object.keys(courseCols).map((k) => (
                            <label
                              key={k}
                              className="flex items-center gap-2 px-1 py-0.5 cursor-pointer capitalize"
                            >
                              <input
                                type="checkbox"
                                checked={courseCols[k]}
                                onChange={(e) =>
                                  setCourseCols((p) => ({ ...p, [k]: e.target.checked }))
                                }
                              />
                              <span>{k}</span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={openCreateCourseSheet}
                    >
                      Create online course
                    </Button>
                  </div>
                </div>

                {/* Course Filter Bar */}
                <div className="p-3 border-b border-[#D5DBD7] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-white">
                  <input
                    type="search"
                    aria-label="Search online courses"
                    value={courseSearch}
                    onChange={(e) => {
                      setCourseSearch(e.target.value);
                      setCoursesPage(1);
                    }}
                    placeholder="Search title, slug, or instructor..."
                    className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B]"
                  />
                  <select
                    aria-label="Filter by visibility"
                    value={visibilityFilter}
                    onChange={(e) => {
                      setVisibilityFilter(e.target.value);
                      setCoursesPage(1);
                    }}
                    className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B] bg-white"
                  >
                    <option value="all">All public visibilities</option>
                    <option value="public">Public (college catalogue)</option>
                    <option value="global">Global (open network)</option>
                  </select>
                  <select
                    aria-label="Filter by publication status"
                    value={publishedFilter}
                    onChange={(e) => {
                      setPublishedFilter(e.target.value);
                      setCoursesPage(1);
                    }}
                    className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B] bg-white"
                  >
                    <option value="all">Published & draft</option>
                    <option value="true">Published only</option>
                    <option value="false">Drafts only</option>
                  </select>
                  <select
                    aria-label="Filter by self-enrolment"
                    value={selfEnrolFilter}
                    onChange={(e) => {
                      setSelfEnrolFilter(e.target.value);
                      setCoursesPage(1);
                    }}
                    className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B] bg-white"
                  >
                    <option value="all">All enrolment modes</option>
                    <option value="true">Self-enrolment open</option>
                    <option value="false">Invite / coordinator only</option>
                  </select>
                  <select
                    aria-label="Sort courses"
                    value={courseSort}
                    onChange={(e) => setCourseSort(e.target.value)}
                    className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B] bg-white"
                  >
                    <option value="newest">Newest courses first</option>
                    <option value="title">Title (A–Z)</option>
                    <option value="learners_count">Most external learners</option>
                    <option value="completed_count">Most completions</option>
                    <option value="rating">Highest rated</option>
                  </select>
                </div>

                {courses.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      title="No online courses match these filters"
                      description="Create a new public or global online course or adjust your search filters."
                      actionLabel="Create online course"
                      onAction={openCreateCourseSheet}
                    />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[13px] leading-[18px]">
                      <thead>
                        <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[#5D676E] font-semibold">
                          {courseCols.course && <th className="py-2.5 px-4">Course & public slug</th>}
                          {courseCols.visibility && <th className="py-2.5 px-4">Visibility</th>}
                          {courseCols.instructor && <th className="py-2.5 px-4">Instructor</th>}
                          {courseCols.curriculum && <th className="py-2.5 px-4">Curriculum</th>}
                          {courseCols.learners && <th className="py-2.5 px-4">External learners</th>}
                          {courseCols.status && <th className="py-2.5 px-4">Catalogue status</th>}
                          <th className="py-2.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D5DBD7]">
                        {courses.map((c: any) => (
                          <tr key={c.id} className="hover:bg-[#F4F6F3]/50">
                            {courseCols.course && (
                              <td className="py-3 px-4">
                                <div className="font-semibold text-[#22272B]">{c.title}</div>
                                <div className="text-xs text-[#5D676E] flex flex-wrap items-center gap-2 mt-0.5">
                                  <a
                                    href={c.public_url}
                                    className="text-[#1E3A5F] hover:underline"
                                  >
                                    {c.public_slug || 'no-slug'}
                                  </a>
                                  {c.config?.category && <span>• {c.config.category}</span>}
                                  {c.config?.level && <span>• {c.config.level}</span>}
                                </div>
                              </td>
                            )}
                            {courseCols.visibility && (
                              <td className="py-3 px-4">
                                <div className="flex flex-col items-start gap-1">
                                  <Badge
                                    variant={c.visibility === 'global' ? 'attention' : 'info'}
                                  >
                                    {c.visibility}
                                  </Badge>
                                  <span className="text-[11px] text-[#5D676E]">
                                    {c.self_enrol ? 'Self-enrol open' : 'Invite only'}
                                  </span>
                                </div>
                              </td>
                            )}
                            {courseCols.instructor && (
                              <td className="py-3 px-4">
                                <div className="text-[#22272B] font-medium">{c.owner_name}</div>
                                <div className="text-xs text-[#5D676E]">
                                  {c.department_name || 'Standalone'}
                                </div>
                              </td>
                            )}
                            {courseCols.curriculum && (
                              <td className="py-3 px-4 text-[#5D676E]">
                                {c.units_count || 0} units • {c.contents_count || 0} lessons
                              </td>
                            )}
                            {courseCols.learners && (
                              <td className="py-3 px-4">
                                <span className="font-semibold text-[#22272B]">
                                  {c.external_learners_count || 0}
                                </span>{' '}
                                <span className="text-xs text-[#5D676E]">
                                  ({c.completed_count || 0} completed • ★ {c.avg_rating || '0'})
                                </span>
                              </td>
                            )}
                            {courseCols.status && (
                              <td className="py-3 px-4">
                                <Badge variant={c.is_published ? 'success' : 'neutral'}>
                                  {c.is_published ? 'Published' : 'Draft'}
                                </Badge>
                              </td>
                            )}
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                <Button
                                  type="button"
                                  variant="quiet"
                                  size="sm"
                                  onClick={() => setQrCourse(c)}
                                >
                                  QR & link
                                </Button>
                                <Button
                                  type="button"
                                  variant="quiet"
                                  size="sm"
                                  onClick={() => handleTogglePublish(c)}
                                >
                                  {c.is_published ? 'Unpublish' : 'Publish'}
                                </Button>
                                <Button
                                  type="button"
                                  variant="quiet"
                                  size="sm"
                                  onClick={() => openEditCourseSheet(c)}
                                >
                                  Edit
                                </Button>
                                <Button
                                  type="button"
                                  variant="quiet"
                                  size="sm"
                                  className="text-[#B42318]"
                                  onClick={() => setCourseToDelete(c)}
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

                {coursesTotalPages > 1 && (
                  <div className="px-4 py-3 border-t border-[#D5DBD7] flex items-center justify-between text-xs text-[#5D676E]">
                    <span>
                      Page {coursesPage} of {coursesTotalPages}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={coursesPage <= 1}
                        onClick={() => setCoursesPage((p) => p - 1)}
                      >
                        Previous
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={coursesPage >= coursesTotalPages}
                        onClick={() => setCoursesPage((p) => p + 1)}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                )}
              </section>

              {/* External Enrollments & Certificates Table (lms_enrollment) */}
              <section className="rounded-lg border border-[#D5DBD7] bg-white overflow-hidden">
                <div className="p-4 border-b border-[#D5DBD7] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#F4F6F3]/60">
                  <div>
                    <h2 className="text-base font-bold text-[#22272B]">
                      External learner enrollments & certificates ({enrollmentsTotal})
                    </h2>
                    <p className="text-xs text-[#5D676E]">
                      Track external learner progress, mark completion, and issue numbered PDF certificates.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setImportTarget('enrollments')}
                    >
                      Import enrollments CSV
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleExportEnrollments}
                    >
                      Export enrollments CSV
                    </Button>
                  </div>
                </div>

                <div className="p-3 border-b border-[#D5DBD7] grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white">
                  <input
                    type="search"
                    aria-label="Search external enrollments"
                    value={enrollmentSearch}
                    onChange={(e) => setEnrollmentSearch(e.target.value)}
                    placeholder="Search learner or course..."
                    className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B]"
                  />
                  <select
                    aria-label="Filter enrollments by course"
                    value={enrollmentCourseFilter}
                    onChange={(e) => setEnrollmentCourseFilter(e.target.value)}
                    className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B] bg-white"
                  >
                    <option value="all">All public courses</option>
                    {courses.map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter enrollments by completion status"
                    value={enrollmentStatusFilter}
                    onChange={(e) => setEnrollmentStatusFilter(e.target.value)}
                    className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B] bg-white"
                  >
                    <option value="all">All progress states</option>
                    <option value="in_progress">In progress</option>
                    <option value="completed">Completed (100%)</option>
                    <option value="certified">Certificate issued</option>
                  </select>
                </div>

                {enrollments.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      title="No external enrollments found"
                      description="Enrol an external learner from the Signup tab or let external learners self-enrol on the public catalogue."
                    />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[13px] leading-[18px]">
                      <thead>
                        <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[#5D676E] font-semibold">
                          <th className="py-2.5 px-4">External learner</th>
                          <th className="py-2.5 px-4">Course</th>
                          <th className="py-2.5 px-4">Progress & points</th>
                          <th className="py-2.5 px-4">Certificate</th>
                          <th className="py-2.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D5DBD7]">
                        {enrollments.map((enr: any) => {
                          const done =
                            Number(enr.progress_pct) >= 100 || Boolean(enr.completed_at);
                          return (
                            <tr key={enr.id} className="hover:bg-[#F4F6F3]/50">
                              <td className="py-3 px-4">
                                <div className="font-semibold text-[#22272B]">
                                  {enr.learner_name}
                                </div>
                                <div className="text-xs text-[#5D676E]">{enr.learner_email}</div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-medium text-[#22272B]">{enr.course_title}</div>
                                <div className="text-xs text-[#5D676E]">{enr.public_slug}</div>
                              </td>
                              <td className="py-3 px-4">
                                <Badge variant={done ? 'success' : 'info'}>
                                  {enr.progress_pct}%
                                </Badge>
                                <span className="text-xs text-[#5D676E] ml-2">
                                  {enr.points} pts
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                {enr.certificate_file_id ? (
                                  <Badge variant="success">Issued</Badge>
                                ) : (
                                  <Badge variant="neutral">Pending</Badge>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex flex-wrap justify-end gap-1.5">
                                  {!done && (
                                    <Button
                                      type="button"
                                      variant="quiet"
                                      size="sm"
                                      onClick={async () => {
                                        await apiAction(
                                          `/api/v1/online-courses/enrollments/${enr.id}`,
                                          'PUT',
                                          { mark_completed: true },
                                          'Marked enrollment 100% completed'
                                        );
                                        await Promise.all([loadDashboard(), loadEnrollments()]);
                                      }}
                                    >
                                      Mark completed
                                    </Button>
                                  )}
                                  {done && (
                                    <Button
                                      type="button"
                                      variant="quiet"
                                      size="sm"
                                      onClick={() =>
                                        handlePrint({
                                          print_type: 'certificate',
                                          enrollment_id: enr.id,
                                        })
                                      }
                                    >
                                      Issue certificate PDF
                                    </Button>
                                  )}
                                  <Button
                                    type="button"
                                    variant="quiet"
                                    size="sm"
                                    className="text-[#B42318]"
                                    onClick={() => setEnrollmentToDelete(enr)}
                                  >
                                    Remove
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ===================== TAB 3: SIGNUP ===================== */}
          {activeTab === 'signup' && (
            <SignupTabPanel
              settings={dashboard?.portal_settings}
              courses={courses}
              learners={learners}
              learnersTotal={learnersTotal}
              learnerPage={learnerPage}
              learnerTotalPages={learnerTotalPages}
              onLearnerPageChange={setLearnerPage}
              learnerSearch={learnerSearch}
              onLearnerSearchChange={(v) => {
                setLearnerSearch(v);
                setLearnerPage(1);
              }}
              learnerStatusFilter={learnerStatusFilter}
              onLearnerStatusFilterChange={(v) => {
                setLearnerStatusFilter(v);
                setLearnerPage(1);
              }}
              learnerSort={learnerSort}
              onLearnerSortChange={setLearnerSort}
              onSaveSettings={async (payload) => {
                await apiAction(
                  '/api/v1/online-courses/settings',
                  'PUT',
                  payload,
                  'Saved public sign-up configuration'
                );
                await loadDashboard();
              }}
              onSaveLearner={async (payload, editId) => {
                if (editId) {
                  await apiAction(
                    `/api/v1/online-courses/learners/${editId}`,
                    'PUT',
                    payload,
                    'Updated external learner profile'
                  );
                } else {
                  await apiAction(
                    '/api/v1/online-courses/learners',
                    'POST',
                    payload,
                    'Registered external learner account'
                  );
                }
                await Promise.all([loadDashboard(), loadLearners(), loadEnrollments()]);
              }}
              onResetLearnerPassword={async (id, pw) => {
                await apiAction(
                  `/api/v1/online-courses/learners/${id}/reset-password`,
                  'POST',
                  { new_password: pw },
                  'Reset external learner password'
                );
                await loadLearners();
              }}
              onDeleteLearner={async (id) => {
                await apiAction(
                  `/api/v1/online-courses/learners/${id}`,
                  'DELETE',
                  undefined,
                  'Deleted external learner'
                );
                await Promise.all([loadDashboard(), loadLearners(), loadEnrollments()]);
              }}
              onQuickEnrollLearner={async (learnerId, courseId) => {
                await apiAction(
                  '/api/v1/online-courses/enrollments',
                  'POST',
                  { external_learner_id: learnerId, lms_course_id: courseId },
                  'Enrolled external learner in course'
                );
                await Promise.all([loadDashboard(), loadLearners(), loadEnrollments()]);
              }}
              onExportLearners={handleExportLearners}
              onOpenImportLearners={() => setImportTarget('learners')}
            />
          )}

          {/* ===================== TAB 4: LOG IN ===================== */}
          {activeTab === 'login' && (
            <LoginTabPanel onShowCertificateDoc={(doc) => setPrintedDoc(doc)} />
          )}
        </>
      )}

      {/* Create / Edit Online Course SideSheet */}
      <SideSheet
        isOpen={courseSheetOpen}
        onClose={() => setCourseSheetOpen(false)}
        title={editingCourseId ? 'Edit online course' : 'Create public online course'}
        subtitle="Publish a standalone public certificate course or promote an existing institute LMS course."
      >
        <form onSubmit={handleSaveCourse} className="space-y-4">
          {!editingCourseId && (dashboard?.lookups?.institute_courses || []).length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">
                Promote existing institute LMS course (optional)
              </label>
              <select
                value={courseForm.promote_from_course_id}
                onChange={(e) => {
                  const pickedId = e.target.value;
                  const found = (dashboard?.lookups?.institute_courses || []).find(
                    (ic: any) => ic.id === pickedId
                  );
                  setCourseForm((p) => ({
                    ...p,
                    promote_from_course_id: pickedId,
                    title: found ? found.title : p.title,
                  }));
                }}
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
              >
                <option value="">Create brand-new standalone public course</option>
                {(dashboard?.lookups?.institute_courses || []).map((ic: any) => (
                  <option key={ic.id} value={ic.id}>
                    Promote: {ic.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1" htmlFor="oc-title">
              Course title *
            </label>
            <input
              id="oc-title"
              type="text"
              required
              value={courseForm.title}
              onChange={(e) => setCourseForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. Applied AI & Data Analytics for Public Learners"
              className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1" htmlFor="oc-desc">
              Course description
            </label>
            <textarea
              id="oc-desc"
              rows={3}
              value={courseForm.description}
              onChange={(e) => setCourseForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Summary shown on the public course catalogue..."
              className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1" htmlFor="oc-vis">
                Catalogue visibility *
              </label>
              <select
                id="oc-vis"
                value={courseForm.visibility}
                onChange={(e) =>
                  setCourseForm((p) => ({
                    ...p,
                    visibility: e.target.value as 'public' | 'global',
                  }))
                }
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
              >
                <option value="public">Public (college catalogue & QR)</option>
                <option value="global">Global (open external learners)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1" htmlFor="oc-slug">
                Public URL slug
              </label>
              <input
                id="oc-slug"
                type="text"
                value={courseForm.public_slug}
                onChange={(e) => setCourseForm((p) => ({ ...p, public_slug: e.target.value }))}
                placeholder="Auto-generated if blank"
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">
                Course instructor (owner)
              </label>
              <select
                value={courseForm.owner_id}
                onChange={(e) => setCourseForm((p) => ({ ...p, owner_id: e.target.value }))}
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
              >
                <option value="">Auto-assign faculty coordinator</option>
                {(dashboard?.lookups?.employees || []).map((emp: any) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.employee_code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">
                Certificate template
              </label>
              <select
                value={courseForm.certificate_template_id}
                onChange={(e) =>
                  setCourseForm((p) => ({ ...p, certificate_template_id: e.target.value }))
                }
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
              >
                <option value="">Default completion certificate</option>
                {(dashboard?.lookups?.certificate_templates || []).map((dt: any) => (
                  <option key={dt.id} value={dt.id}>
                    {dt.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">Category</label>
              <input
                type="text"
                value={courseForm.category}
                onChange={(e) => setCourseForm((p) => ({ ...p, category: e.target.value }))}
                className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">Level</label>
              <select
                value={courseForm.level}
                onChange={(e) => setCourseForm((p) => ({ ...p, level: e.target.value }))}
                className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm bg-white"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">Hours</label>
              <input
                type="number"
                min={1}
                value={courseForm.duration_hours}
                onChange={(e) => setCourseForm((p) => ({ ...p, duration_hours: e.target.value }))}
                className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          {!editingCourseId && !courseForm.promote_from_course_id && (
            <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 space-y-2">
              <div className="text-xs font-bold text-[#22272B]">
                Starter unit & lesson (optional)
              </div>
              <input
                type="text"
                value={courseForm.starter_unit_title}
                onChange={(e) =>
                  setCourseForm((p) => ({ ...p, starter_unit_title: e.target.value }))
                }
                placeholder="Starter unit title"
                className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-xs bg-white"
              />
              <input
                type="text"
                value={courseForm.starter_lesson_title}
                onChange={(e) =>
                  setCourseForm((p) => ({ ...p, starter_lesson_title: e.target.value }))
                }
                placeholder="Starter lesson title"
                className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-xs bg-white"
              />
            </div>
          )}

          <div className="flex flex-wrap gap-4 pt-1 text-sm">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={courseForm.self_enrol}
                onChange={(e) => setCourseForm((p) => ({ ...p, self_enrol: e.target.checked }))}
              />
              <span>Open for external self-enrolment</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={courseForm.is_published}
                onChange={(e) => setCourseForm((p) => ({ ...p, is_published: e.target.checked }))}
              />
              <span>Publish immediately in public catalogue</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCourseSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {editingCourseId ? 'Save course changes' : 'Save online course'}
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* QR Code & Shareable Link SideSheet */}
      <SideSheet
        isOpen={Boolean(qrCourse)}
        onClose={() => setQrCourse(null)}
        title="Share public online course"
        subtitle={qrCourse?.title || ''}
      >
        {qrCourse && (
          <div className="space-y-4 text-center">
            {qrCourse.qr_svg && (
              <div
                className="inline-block p-4 rounded-lg border border-[#D5DBD7] bg-white"
                dangerouslySetInnerHTML={{ __html: qrCourse.qr_svg }}
              />
            )}
            <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 text-xs break-all">
              <div className="font-semibold text-[#22272B] mb-1">Public landing page URL</div>
              <a href={qrCourse.public_url} className="text-[#1E3A5F] hover:underline">
                {qrCourse.public_url}
              </a>
            </div>
            <div className="flex justify-center gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  handlePrint({ print_type: 'course_poster', lms_course_id: qrCourse.id });
                  setQrCourse(null);
                }}
              >
                Print course poster PDF
              </Button>
              <Button type="button" variant="primary" onClick={() => setQrCourse(null)}>
                Done
              </Button>
            </div>
          </div>
        )}
      </SideSheet>

      {/* Editable Document Template Designer SideSheet */}
      <SideSheet
        isOpen={templateSheetOpen}
        onClose={() => setTemplateSheetOpen(false)}
        title="Edit online courses document template"
        subtitle="Customize HTML merge templates for completion certificates and public catalogue PDFs."
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiAction(
              '/api/v1/online-courses/templates',
              'POST',
              {
                id: templateForm.id || undefined,
                kind: templateForm.kind,
                name: templateForm.name,
                orientation: templateForm.orientation,
                header_html: templateForm.header_html,
                body_html: templateForm.body_html,
                footer_html: templateForm.footer_html,
                is_default: true,
              },
              'Saved editable document template'
            );
            setTemplateSheetOpen(false);
            await loadDashboard();
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Select template</label>
            <select
              value={templateForm.id}
              onChange={(e) => {
                const picked = (dashboard?.templates || []).find(
                  (t: any) => String(t.id) === e.target.value
                );
                if (picked) {
                  setTemplateForm({
                    id: String(picked.id),
                    kind: picked.kind === 'other' ? 'other' : 'certificate',
                    name: picked.name || '',
                    orientation: picked.orientation === 'portrait' ? 'portrait' : 'landscape',
                    header_html: picked.layout?.header_html || '',
                    body_html: picked.body_html || '',
                    footer_html: picked.layout?.footer_html || '',
                  });
                }
              }}
              className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
            >
              {(dashboard?.templates || []).map((t: any) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.kind})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Template name</label>
            <input
              type="text"
              required
              value={templateForm.name}
              onChange={(e) => setTemplateForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Body HTML</label>
            <textarea
              rows={5}
              value={templateForm.body_html}
              onChange={(e) => setTemplateForm((p) => ({ ...p, body_html: e.target.value }))}
              className="w-full rounded border border-[#D5DBD7] p-2 font-mono text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setTemplateSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save template
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* CSV Import SideSheets */}
      {importTarget === 'courses' && (
        <CsvImportSideSheet
          isOpen
          onClose={() => setImportTarget(null)}
          title="Import public online courses"
          templateEndpoint="/api/v1/online-courses/courses/import/template"
          importEndpoint="/api/v1/online-courses/courses/import"
          sampleHint="Columns: title, description, visibility, public_slug, self_enrol, is_published, owner_email, category, level, duration_hours"
          onImported={async () => {
            await Promise.all([loadDashboard(), loadCourses()]);
          }}
          triggerCsvDownload={triggerCsvDownload}
        />
      )}
      {importTarget === 'learners' && (
        <CsvImportSideSheet
          isOpen
          onClose={() => setImportTarget(null)}
          title="Import external learners"
          templateEndpoint="/api/v1/online-courses/learners/import/template"
          importEndpoint="/api/v1/online-courses/learners/import"
          sampleHint="Columns: name, email, phone, password, course_slug"
          onImported={async () => {
            await Promise.all([loadDashboard(), loadLearners(), loadEnrollments()]);
          }}
          triggerCsvDownload={triggerCsvDownload}
        />
      )}
      {importTarget === 'enrollments' && (
        <CsvImportSideSheet
          isOpen
          onClose={() => setImportTarget(null)}
          title="Import external enrollments"
          templateEndpoint="/api/v1/online-courses/enrollments/import/template"
          importEndpoint="/api/v1/online-courses/enrollments/import"
          sampleHint="Columns: learner_email, course_slug, progress_pct, points"
          onImported={async () => {
            await Promise.all([loadDashboard(), loadEnrollments(), loadLearners()]);
          }}
          triggerCsvDownload={triggerCsvDownload}
        />
      )}

      {/* Destructive Confirmation Dialogs */}
      <Dialog
        isOpen={Boolean(courseToDelete)}
        onClose={() => setCourseToDelete(null)}
        title="Delete online course"
        description={
          courseToDelete
            ? `Remove "${courseToDelete.title}"? If external learners are already enrolled, the course will be safely unpublished instead of hard-deleted.`
            : ''
        }
        confirmLabel="Confirm remove"
        variant="danger"
        onConfirm={async () => {
          if (!courseToDelete) return;
          await apiAction(
            `/api/v1/online-courses/courses/${courseToDelete.id}`,
            'DELETE',
            undefined,
            'Removed online course'
          );
          setCourseToDelete(null);
          await Promise.all([loadDashboard(), loadCourses()]);
        }}
      />

      <Dialog
        isOpen={Boolean(enrollmentToDelete)}
        onClose={() => setEnrollmentToDelete(null)}
        title="Remove external enrollment"
        description={
          enrollmentToDelete
            ? `Unenrol "${enrollmentToDelete.learner_name}" from "${enrollmentToDelete.course_title}"?`
            : ''
        }
        confirmLabel="Unenrol learner"
        variant="danger"
        onConfirm={async () => {
          if (!enrollmentToDelete) return;
          await apiAction(
            `/api/v1/online-courses/enrollments/${enrollmentToDelete.id}`,
            'DELETE',
            undefined,
            'Removed external enrollment'
          );
          setEnrollmentToDelete(null);
          await Promise.all([loadDashboard(), loadEnrollments(), loadLearners()]);
        }}
      />

      {/* Printed PDF Preview Modal */}
      <PrintedPdfModal doc={printedDoc} onClose={() => setPrintedDoc(null)} />
    </div>
  );
}
