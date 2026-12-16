'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { Button, Badge } from '@campus-erp/ui';

const LEARNER_TOKEN_STORAGE_KEY = 'campus_erp_external_learner_token';

export default function PublicCourseSlugLandingPage() {
  const params = useParams();
  const slug = String(params?.slug || '');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [course, setCourse] = useState<any | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup');
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [certHtml, setCertHtml] = useState<string | null>(null);

  const loadCourse = useCallback(
    async (activeToken?: string | null) => {
      if (!slug) return;
      try {
        setLoading(true);
        setError(null);
        const headers: Record<string, string> = {};
        if (activeToken) headers.Authorization = `Bearer ${activeToken}`;
        const res = await fetch(`/api/v1/online-courses/public/courses/${slug}`, { headers });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.detail || body.message || 'Course unavailable');
        setCourse(body);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [slug]
  );

  useEffect(() => {
    const saved =
      typeof window !== 'undefined' ? window.localStorage.getItem(LEARNER_TOKEN_STORAGE_KEY) : null;
    if (saved) setToken(saved);
    loadCourse(saved);
  }, [loadCourse]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const endpoint =
        authMode === 'signup'
          ? '/api/v1/online-courses/public/signup'
          : '/api/v1/online-courses/public/login';
      const payload =
        authMode === 'signup'
          ? { ...form, course_slug: slug }
          : { email: form.email, password: form.password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.detail || json.message || 'Authentication failed');
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(LEARNER_TOKEN_STORAGE_KEY, json.token);
      }
      setToken(json.token);
      await loadCourse(json.token);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleEnroll = async () => {
    if (!token) return;
    setError(null);
    const res = await fetch(`/api/v1/online-courses/public/courses/${slug}/enroll`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.detail || json.message || 'Could not enrol');
      return;
    }
    await loadCourse(token);
  };

  const handleCompleteAndCert = async () => {
    if (!token || !course?.my_enrollment?.id) return;
    await fetch(
      `/api/v1/online-courses/public/enrollments/${course.my_enrollment.id}/progress`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mark_completed: true }),
      }
    );
    const cRes = await fetch(
      `/api/v1/online-courses/public/enrollments/${course.my_enrollment.id}/certificate`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }
    );
    if (cRes.ok) {
      const cJson = await cRes.json();
      setCertHtml(cJson.rendered_html);
    }
    await loadCourse(token);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F6F3] flex items-center justify-center p-4 text-sm text-[#5D676E]">
        Loading public course details...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F3] text-[#22272B]">
      <header className="bg-[#23362F] text-[#E9EFEA] py-5 px-4">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <a href="/public/online-courses" className="text-xs text-[#9DB3A7] hover:underline">
              ← Back to {course?.institution?.name || 'Campus ERP'} public catalogue
            </a>
            <h1 className="text-2xl font-bold mt-1">{course?.title || 'Online Course'}</h1>
          </div>
          {course?.visibility && (
            <Badge variant={course.visibility === 'global' ? 'attention' : 'info'}>
              {course.visibility}
            </Badge>
          )}
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {error && (
            <div role="alert" className="rounded border border-[#F7BCB6] bg-[#FCE9E7] p-3 text-sm text-[#B42318]">
              {error}
            </div>
          )}

          {course && (
            <>
              <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3">
                <h2 className="text-base font-bold">About this online course</h2>
                <p className="text-sm text-[#5D676E] leading-relaxed">{course.description}</p>
                <div className="text-xs text-[#5D676E] flex flex-wrap gap-3 pt-2">
                  <span>Instructor: {course.instructor_name}</span>
                  {course.department_name && <span>• {course.department_name}</span>}
                  <span>• {course.learners_count || 0} learners</span>
                  <span>• ★ {course.avg_rating || '0'}</span>
                </div>
              </section>

              <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3">
                <h2 className="text-base font-bold">Course syllabus outline</h2>
                {(course.syllabus_outline || []).length === 0 ? (
                  <p className="text-xs text-[#5D676E]">Self-paced reading & assessment track.</p>
                ) : (
                  <div className="space-y-3">
                    {(course.syllabus_outline || []).map((mod: any) => (
                      <div key={mod.id} className="rounded border border-[#D5DBD7] p-3">
                        <div className="font-semibold text-sm">
                          Unit {mod.seq}: {mod.title}
                        </div>
                        <ul className="mt-1.5 space-y-1 text-xs text-[#5D676E]">
                          {(mod.lessons || []).map((l: any) => (
                            <li key={l.id}>
                              {l.seq}. {l.title} ({l.kind})
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {certHtml && (
                <section className="rounded-lg border border-[#B7DFC9] bg-white p-5 space-y-2">
                  <h2 className="text-base font-bold text-[#1F7A4D]">Completion certificate</h2>
                  <div dangerouslySetInnerHTML={{ __html: certHtml }} />
                </section>
              )}
            </>
          )}
        </div>

        <aside className="space-y-4">
          <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
            {course?.is_enrolled ? (
              <div className="space-y-3">
                <Badge variant="success">
                  Enrolled ({course.my_enrollment?.progress_pct || '0'}%)
                </Badge>
                <p className="text-xs text-[#5D676E]">
                  You are enrolled in this course. Complete lessons to earn your certificate.
                </p>
                <Button
                  type="button"
                  variant="primary"
                  className="w-full"
                  onClick={handleCompleteAndCert}
                >
                  Complete course & get certificate
                </Button>
              </div>
            ) : token ? (
              <div className="space-y-3">
                <h2 className="text-base font-bold">Ready to start learning?</h2>
                <Button
                  type="button"
                  variant="primary"
                  className="w-full"
                  disabled={!course?.self_enrol}
                  onClick={handleEnroll}
                >
                  {course?.self_enrol ? 'Enrol in course' : 'Self-enrolment closed'}
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex gap-2 border-b border-[#D5DBD7] pb-2">
                  <button
                    type="button"
                    onClick={() => setAuthMode('signup')}
                    className={`text-xs font-bold px-2 py-1 rounded ${
                      authMode === 'signup' ? 'bg-[#1E3A5F] text-white' : 'text-[#5D676E]'
                    }`}
                  >
                    Sign up & enrol
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className={`text-xs font-bold px-2 py-1 rounded ${
                      authMode === 'login' ? 'bg-[#1E3A5F] text-white' : 'text-[#5D676E]'
                    }`}
                  >
                    Log in
                  </button>
                </div>

                <form onSubmit={handleAuthSubmit} className="space-y-2.5">
                  {authMode === 'signup' && (
                    <input
                      type="text"
                      required
                      placeholder="Full name *"
                      value={form.name}
                      onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                      className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                    />
                  )}
                  <input
                    type="email"
                    required
                    placeholder="Email address *"
                    value={form.email}
                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                    className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                  />
                  {authMode === 'signup' && (
                    <input
                      type="text"
                      placeholder="Mobile phone"
                      value={form.phone}
                      onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                      className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                    />
                  )}
                  <input
                    type="password"
                    required
                    placeholder="Password *"
                    value={form.password}
                    onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                    className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                  />
                  <Button type="submit" variant="primary" className="w-full">
                    {authMode === 'signup' ? 'Sign up & enrol' : 'Log in'}
                  </Button>
                </form>
              </div>
            )}
          </section>
        </aside>
      </main>
    </div>
  );
}
