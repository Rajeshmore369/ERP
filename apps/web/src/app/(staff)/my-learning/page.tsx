'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, EmptyState } from '@campus-erp/ui';

export default function StaffMyLearningPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [catalog, setCatalog] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [visibilityFilter, setVisibilityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  // Active course player & certificate preview
  const [playerData, setPlayerData] = useState<any>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [lastAttemptResult, setLastAttemptResult] = useState<any>(null);
  const [certificatePreview, setCertificatePreview] = useState<any>(null);

  const flash = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
  };

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (visibilityFilter !== 'all') params.set('visibility', visibilityFilter);
      if (categoryFilter !== 'all') params.set('category', categoryFilter);

      const res = await fetch(`/api/v1/lms/self-service/courses?${params.toString()}`, {
        credentials: 'include',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.detail || body?.message || 'Unable to load My Learning catalog');
      } else {
        setCatalog(body);
        setError(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Network error loading My Learning');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, visibilityFilter, categoryFilter]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const openCoursePlayer = async (courseId: string) => {
    const res = await fetch(`/api/v1/lms/self-service/courses/${courseId}`, {
      credentials: 'include',
    });
    const body = await res.json();
    if (res.ok) {
      setPlayerData(body);
      setLastAttemptResult(null);
      setQuizAnswers({});
    } else {
      setError(body?.detail || body?.message || 'Unable to open course');
    }
  };

  const handleEnroll = async (courseId: string, title: string) => {
    const res = await fetch('/api/v1/lms/self-service/enroll', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lms_course_id: courseId }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body?.detail || body?.message || 'Unable to enroll');
      return;
    }
    flash(`Enrolled in "${title}"`);
    await loadCatalog();
    await openCoursePlayer(courseId);
  };

  const handleDownloadCertificate = async (enrollmentId: string) => {
    const res = await fetch(`/api/v1/lms/self-service/enrollments/${enrollmentId}/certificate`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body?.detail || body?.message || 'Unable to generate completion certificate');
      return;
    }
    setCertificatePreview(body);
    flash(`Generated completion certificate ${body.certificate_no}`);
    await loadCatalog();
  };

  const kpis = catalog?.kpis || {};
  const courses = catalog?.courses || [];

  return (
    <div className="space-y-6" data-testid="staff-my-learning-page">
      <PageHeader
        title="My learning"
        purpose="Filter self-paced and assigned training courses, enroll in new courses, track unit completion progress, and download completion certificates."
        breadcrumbs={[
          { label: 'Staff Self-Service', href: '/employee-self-service' },
          { label: 'My learning' },
        ]}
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

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-[#D5DBD7] rounded-md p-4">
          <div className="text-xs text-[#5D676E]">Enrolled courses</div>
          <div className="text-xl font-bold text-[#22272B] mt-1">{kpis.enrolled_count ?? 0}</div>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-md p-4">
          <div className="text-xs text-[#5D676E]">Completed courses</div>
          <div className="text-xl font-bold text-[#1F7A4D] mt-1">{kpis.completed_count ?? 0}</div>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-md p-4">
          <div className="text-xs text-[#5D676E]">Available to enroll</div>
          <div className="text-xl font-bold text-[#1E3A5F] mt-1">{kpis.available_to_enroll_count ?? 0}</div>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-md p-4">
          <div className="text-xs text-[#5D676E]">Earned badges</div>
          <div className="text-xl font-bold text-[#E3A21A] mt-1">{kpis.badges_count ?? 0}</div>
        </div>
      </div>

      {/* Filter Courses */}
      <section className="bg-white border border-[#D5DBD7] rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
        <input
          type="text"
          aria-label="Filter courses by keyword"
          placeholder="Search courses..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="px-3 py-2 border border-[#D5DBD7] rounded"
        />
        <select
          aria-label="Filter enrollment status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
        >
          <option value="all">All enrolled &amp; available</option>
          <option value="enrolled">My enrolled courses</option>
          <option value="completed">Completed courses</option>
          <option value="available">Available to self-enroll</option>
        </select>
        <select
          aria-label="Filter visibility"
          value={visibilityFilter}
          onChange={(e) => setVisibilityFilter(e.target.value)}
          className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
        >
          <option value="all">All visibilities</option>
          <option value="institute">Institute</option>
          <option value="public">Public</option>
          <option value="global">Global</option>
        </select>
        <select
          aria-label="Filter category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
        >
          <option value="all">All categories</option>
          <option value="platform_training">Campus ERP platform training</option>
          <option value="certificate_program">Certificate programs</option>
        </select>
      </section>

      {/* Course Cards */}
      {!loading && courses.length === 0 ? (
        <EmptyState
          title="No matching learning courses"
          description="Clear filters above to browse all enrolled and self-enrollable LMS courses."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {courses.map((c: any) => (
            <div
              key={c.id}
              className="bg-white border border-[#D5DBD7] rounded-lg p-5 flex flex-col justify-between gap-4"
              data-testid="my-learning-course-card"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#22272B]">{c.title}</h2>
                  <Badge variant={c.is_enrolled ? 'success' : 'info'}>
                    {c.is_enrolled ? 'Enrolled' : 'Open to enroll'}
                  </Badge>
                </div>
                {c.description && <p className="text-xs text-[#5D676E]">{c.description}</p>}
                <div className="text-xs text-[#5D676E]">
                  Instructor: <strong>{c.instructor_name}</strong> · {c.units_count || 0} units ·{' '}
                  {c.live_contents_count || 0} live materials
                  {c.due_on_display ? ` · Due ${c.due_on_display}` : ''}
                </div>

                {c.is_enrolled && (
                  <div className="space-y-1 pt-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#22272B]">Completion progress</span>
                      <span className="font-bold text-[#1E3A5F]">
                        {c.progress_pct}% ({c.points} pts)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#F4F6F3] overflow-hidden">
                      <div
                        className="h-full bg-[#1F7A4D]"
                        style={{ width: `${Math.min(100, Number(c.progress_pct || 0))}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!c.is_enrolled ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleEnroll(c.id, c.title)}
                  >
                    Enroll to course
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => openCoursePlayer(c.id)}
                  >
                    View progress &amp; learn
                  </Button>
                )}

                {c.is_enrolled && c.can_download_certificate && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleDownloadCertificate(c.enrollment_id)}
                  >
                    Download completion certificate
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Course Progress & Assessment Player SideSheet */}
      <SideSheet
        isOpen={Boolean(playerData)}
        onClose={() => setPlayerData(null)}
        title={playerData?.course?.title || 'Course player'}
        subtitle={`Completion: ${playerData?.enrollment?.progress_pct || '0.00'}% · ${playerData?.enrollment?.points || 0} points`}
      >
        {playerData && (
          <div className="space-y-4 text-xs" data-testid="my-learning-player-drawer">
            {playerData.enrollment?.can_download_certificate && (
              <div className="p-3 rounded bg-[#E5F3EB] border border-[#B7DFC9] flex items-center justify-between">
                <span className="font-bold text-[#1F7A4D]">100% Completed!</span>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleDownloadCertificate(playerData.enrollment.id)}
                >
                  Download certificate PDF
                </Button>
              </div>
            )}

            {lastAttemptResult && (
              <div className="p-3 rounded bg-[#E6ECF3] border border-[#C3D4E7] text-[#1E3A5F]">
                Attempt #{lastAttemptResult.attempt_no} recorded — Score:{' '}
                <strong>
                  {lastAttemptResult.score ?? 'Completed'}
                  {lastAttemptResult.max_marks ? ` / ${lastAttemptResult.max_marks}` : ''}
                </strong>
              </div>
            )}

            {(playerData.modules || []).map((m: any) => (
              <div key={m.id} className="border border-[#D5DBD7] rounded p-3 space-y-2.5">
                <div className="font-bold text-sm text-[#22272B]">
                  Unit {m.seq}: {m.title}
                </div>
                {(m.contents || []).map((ct: any) => (
                  <div key={ct.id} className="p-2.5 bg-[#F4F6F3] rounded space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <Badge variant="info">{(ct.display_kind || ct.kind).toUpperCase()}</Badge>{' '}
                        <span className="font-semibold text-[#22272B]">{ct.title}</span>
                      </div>
                      <Badge variant={ct.is_completed ? 'success' : 'neutral'}>
                        {ct.is_completed ? 'Completed' : 'Pending'}
                      </Badge>
                    </div>

                    {['quiz', 'test'].includes(ct.kind) && ct.test_questions?.length > 0 ? (
                      <div className="space-y-2 bg-white p-2.5 rounded border border-[#D5DBD7]">
                        {ct.test_questions.map((q: any) => (
                          <div key={q.id} className="space-y-1">
                            <div className="font-medium text-[#22272B]">
                              Q{q.seq}. {q.body} ({q.marks} marks)
                            </div>
                            {Array.isArray(q.options) && (
                              <div className="grid grid-cols-2 gap-1">
                                {q.options.map((opt: any) => (
                                  <label key={opt.key} className="flex items-center gap-1.5">
                                    <input
                                      type="radio"
                                      name={`q_${ct.id}_${q.id}`}
                                      checked={quizAnswers[String(q.id)] === opt.key}
                                      onChange={() =>
                                        setQuizAnswers({ ...quizAnswers, [String(q.id)]: opt.key })
                                      }
                                    />
                                    <span>
                                      {opt.key}: {opt.text}
                                    </span>
                                  </label>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={async () => {
                            const res = await fetch('/api/v1/lms/self-service/progress', {
                              method: 'POST',
                              credentials: 'include',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                enrollment_id: playerData.enrollment?.id,
                                content_id: ct.id,
                                responses: quizAnswers,
                              }),
                            });
                            const body = await res.json();
                            if (res.ok) {
                              setLastAttemptResult(body);
                              await openCoursePlayer(playerData.course.id);
                              await loadCatalog();
                            } else {
                              setError(body?.detail || body?.message || 'Unable to submit test attempt');
                            }
                          }}
                        >
                          Submit test attempt
                        </Button>
                      </div>
                    ) : (
                      !ct.is_completed && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={async () => {
                            const res = await fetch('/api/v1/lms/self-service/progress', {
                              method: 'POST',
                              credentials: 'include',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                enrollment_id: playerData.enrollment?.id,
                                content_id: ct.id,
                                completed: true,
                              }),
                            });
                            if (res.ok) {
                              await openCoursePlayer(playerData.course.id);
                              await loadCatalog();
                            }
                          }}
                        >
                          Mark completed
                        </Button>
                      )
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </SideSheet>

      {/* Completion Certificate PDF Preview Modal */}
      {certificatePreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Course Completion Certificate PDF"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          data-testid="my-learning-certificate-modal"
        >
          <div className="bg-white rounded-lg max-w-2xl w-full p-6 space-y-4 border border-[#D5DBD7]">
            <div className="flex items-center justify-between border-b border-[#D5DBD7] pb-3">
              <h3 className="font-bold text-base text-[#22272B]">
                Course Completion Certificate ({certificatePreview.certificate_no})
              </h3>
              <Button variant="secondary" size="sm" onClick={() => setCertificatePreview(null)}>
                Close certificate
              </Button>
            </div>
            <div
              className="border border-[#D5DBD7] rounded p-4 bg-[#F4F6F3]"
              dangerouslySetInnerHTML={{ __html: certificatePreview.rendered_html || '' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
