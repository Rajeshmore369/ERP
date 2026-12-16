'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Button, Badge, SideSheet, EmptyState } from '@campus-erp/ui';

type PortalView = 'catalogue' | 'signup' | 'login' | 'my_courses';

const LEARNER_TOKEN_STORAGE_KEY = 'campus_erp_external_learner_token';

export default function PublicOnlineCoursesCataloguePage() {
  const [view, setView] = useState<PortalView>('catalogue');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [institution, setInstitution] = useState<any>(null);
  const [portalSettings, setPortalSettings] = useState<any>(null);
  const [courses, setCourses] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [visibility, setVisibility] = useState('all');

  const [token, setToken] = useState<string | null>(null);
  const [learner, setLearner] = useState<any | null>(null);
  const [myEnrollments, setMyEnrollments] = useState<any[]>([]);
  const [playerData, setPlayerData] = useState<any | null>(null);
  const [certDoc, setCertDoc] = useState<any | null>(null);

  const [signupForm, setSignupForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    course_slug: '',
  });
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });

  const loadCatalogueAndProfile = useCallback(
    async (activeToken?: string | null) => {
      try {
        setLoading(true);
        setError(null);
        const headers: Record<string, string> = {};
        if (activeToken) headers.Authorization = `Bearer ${activeToken}`;

        const params = new URLSearchParams();
        if (search.trim()) params.set('search', search.trim());
        if (visibility !== 'all') params.set('visibility', visibility);

        const catRes = await fetch(
          `/api/v1/online-courses/public/catalogue?${params.toString()}`,
          { headers }
        );
        const catBody = await catRes.json().catch(() => ({}));
        if (!catRes.ok) {
          throw new Error(catBody.detail || catBody.message || 'Public catalogue unavailable');
        }
        setInstitution(catBody.institution);
        setPortalSettings(catBody.portal_settings);
        setCourses(catBody.data || []);

        if (activeToken) {
          const meRes = await fetch('/api/v1/online-courses/public/me', { headers });
          if (meRes.ok) {
            const meBody = await meRes.json();
            setLearner(meBody.learner);
            setMyEnrollments(meBody.enrollments || []);
          } else {
            setLearner(null);
            setMyEnrollments([]);
          }
        }
      } catch (err: any) {
        setError(err.message || 'Could not load public courses');
      } finally {
        setLoading(false);
      }
    },
    [search, visibility]
  );

  useEffect(() => {
    const saved =
      typeof window !== 'undefined' ? window.localStorage.getItem(LEARNER_TOKEN_STORAGE_KEY) : null;
    if (saved) setToken(saved);
    loadCatalogueAndProfile(saved);
  }, [loadCatalogueAndProfile]);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/v1/online-courses/public/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: signupForm.name,
          email: signupForm.email,
          phone: signupForm.phone || undefined,
          password: signupForm.password,
          course_slug: signupForm.course_slug || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.detail || json.message || 'Sign-up failed');
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(LEARNER_TOKEN_STORAGE_KEY, json.token);
      }
      setToken(json.token);
      setLearner(json.learner);
      setNotice(`Welcome, ${json.learner.name}! Your external learner account is ready.`);
      setView('catalogue');
      await loadCatalogueAndProfile(json.token);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/v1/online-courses/public/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginForm),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.detail || json.message || 'Sign-in failed');
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(LEARNER_TOKEN_STORAGE_KEY, json.token);
      }
      setToken(json.token);
      setLearner(json.learner);
      setNotice(`Signed in as ${json.learner.name}.`);
      setView('my_courses');
      await loadCatalogueAndProfile(json.token);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/v1/online-courses/public/logout', { method: 'POST' }).catch(() => null);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(LEARNER_TOKEN_STORAGE_KEY);
    }
    setToken(null);
    setLearner(null);
    setMyEnrollments([]);
    setView('catalogue');
    await loadCatalogueAndProfile(null);
  };

  const handleEnroll = async (slug: string) => {
    if (!token) {
      setSignupForm((p) => ({ ...p, course_slug: slug }));
      setView('signup');
      return;
    }
    setError(null);
    try {
      const res = await fetch(`/api/v1/online-courses/public/courses/${slug}/enroll`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.detail || json.message || 'Enrolment failed');
      setNotice(`Enrolled in "${json.course?.title || slug}"`);
      await loadCatalogueAndProfile(token);
      setView('my_courses');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const openLessonPlayer = async (slug: string) => {
    if (!token) return;
    const res = await fetch(`/api/v1/online-courses/public/courses/${slug}/learn`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) setPlayerData(json);
    else setError(json.detail || json.message || 'Unable to load course lessons');
  };

  const completeLesson = async (enrollmentId: string, contentId?: string) => {
    if (!token) return;
    const res = await fetch(`/api/v1/online-courses/public/enrollments/${enrollmentId}/progress`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(contentId ? { content_id: contentId } : { mark_completed: true }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      await loadCatalogueAndProfile(token);
      if (playerData?.course?.public_slug) await openLessonPlayer(playerData.course.public_slug);
    }
  };

  const openCertificate = async (enrollmentId: string) => {
    if (!token) return;
    const res = await fetch(
      `/api/v1/online-courses/public/enrollments/${enrollmentId}/certificate`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }
    );
    const json = await res.json().catch(() => ({}));
    if (res.ok) setCertDoc(json);
    else setError(json.detail || json.message || 'Certificate unavailable');
  };

  return (
    <div className="min-h-screen bg-[#F4F6F3] text-[#22272B]">
      {/* Dark Green Campus ERP Header */}
      <header className="bg-[#23362F] text-[#E9EFEA] border-b border-[#34503F]">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-wider text-[#9DB3A7]">
              {institution?.name || 'Campus ERP'} • Online Courses
            </div>
            <h1 className="text-xl sm:text-2xl font-bold">
              {portalSettings?.catalogue_headline || 'Public Online Course Catalogue'}
            </h1>
          </div>
          <nav className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={view === 'catalogue' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setView('catalogue')}
            >
              Course catalogue
            </Button>
            {learner ? (
              <>
                <Button
                  type="button"
                  variant={view === 'my_courses' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setView('my_courses')}
                >
                  My courses ({myEnrollments.length})
                </Button>
                <Button type="button" variant="secondary" size="sm" onClick={handleLogout}>
                  Sign out ({learner.name})
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant={view === 'signup' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setView('signup')}
                >
                  Sign up
                </Button>
                <Button
                  type="button"
                  variant={view === 'login' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setView('login')}
                >
                  Log in
                </Button>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {error && (
          <div role="alert" className="rounded-lg border border-[#F7BCB6] bg-[#FCE9E7] p-3 text-sm text-[#B42318]">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-lg border border-[#B7DFC9] bg-[#E5F3EB] p-3 text-sm text-[#1F7A4D]">
            {notice}
          </div>
        )}

        {view === 'catalogue' && (
          <div className="space-y-4">
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 flex flex-col sm:flex-row gap-3">
              <input
                type="search"
                aria-label="Search public courses"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search public courses by topic, title, or keyword..."
                className="flex-1 rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              />
              <select
                aria-label="Filter public courses by visibility"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value)}
                className="rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
              >
                <option value="all">All public & global courses</option>
                <option value="public">College public courses</option>
                <option value="global">Global network courses</option>
              </select>
            </div>

            {loading ? (
              <div className="rounded-lg border border-[#D5DBD7] bg-white p-8 text-center text-sm text-[#5D676E]">
                Loading published courses...
              </div>
            ) : courses.length === 0 ? (
              <EmptyState
                title="No published public courses found"
                description="Check back soon or clear your search filter."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {courses.map((c: any) => (
                  <article
                    key={c.id}
                    className="rounded-lg border border-[#D5DBD7] bg-white p-5 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={c.visibility === 'global' ? 'attention' : 'info'}>
                          {c.visibility}
                        </Badge>
                        {c.offers_certificate && <Badge variant="success">Certificate</Badge>}
                      </div>
                      <h2 className="text-base font-bold text-[#22272B]">
                        <a href={c.public_url} className="hover:text-[#1E3A5F] hover:underline">
                          {c.title}
                        </a>
                      </h2>
                      <p className="text-xs text-[#5D676E] line-clamp-3">{c.description}</p>
                      <div className="text-xs text-[#5D676E] pt-1">
                        Instructor: <strong>{c.instructor_name}</strong> • {c.units_count || 0}{' '}
                        units • ★ {c.avg_rating || '0'}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-[#D5DBD7]">
                      <a
                        href={c.public_url}
                        className="text-xs font-semibold text-[#1E3A5F] hover:underline"
                      >
                        View syllabus →
                      </a>
                      {c.is_enrolled ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openLessonPlayer(c.public_slug)}
                        >
                          Continue learning
                        </Button>
                      ) : c.self_enrol ? (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => handleEnroll(c.public_slug)}
                        >
                          Enrol now
                        </Button>
                      ) : (
                        <Badge variant="neutral">Closed</Badge>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {view === 'signup' && (
          <section className="max-w-md mx-auto rounded-lg border border-[#D5DBD7] bg-white p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[#22272B]">Create external learner account</h2>
              <p className="text-xs text-[#5D676E]">
                Sign up to enrol in public courses and earn verified completion certificates.
              </p>
            </div>
            <form onSubmit={handleSignup} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1" htmlFor="pub-signup-name">
                  Full name *
                </label>
                <input
                  id="pub-signup-name"
                  type="text"
                  required
                  value={signupForm.name}
                  onChange={(e) => setSignupForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" htmlFor="pub-signup-email">
                  Email address *
                </label>
                <input
                  id="pub-signup-email"
                  type="email"
                  required
                  value={signupForm.email}
                  onChange={(e) => setSignupForm((p) => ({ ...p, email: e.target.value }))}
                  className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" htmlFor="pub-signup-phone">
                  Mobile phone
                </label>
                <input
                  id="pub-signup-phone"
                  type="text"
                  value={signupForm.phone}
                  onChange={(e) => setSignupForm((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" htmlFor="pub-signup-pw">
                  Password *
                </label>
                <input
                  id="pub-signup-pw"
                  type="password"
                  required
                  minLength={8}
                  value={signupForm.password}
                  onChange={(e) => setSignupForm((p) => ({ ...p, password: e.target.value }))}
                  className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                />
              </div>
              <Button type="submit" variant="primary" className="w-full">
                Create learner account
              </Button>
            </form>
          </section>
        )}

        {view === 'login' && (
          <section className="max-w-md mx-auto rounded-lg border border-[#D5DBD7] bg-white p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[#22272B]">External learner log in</h2>
              <p className="text-xs text-[#5D676E]">
                Sign in with your registered email and password to resume your courses.
              </p>
            </div>
            <form onSubmit={handleLogin} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1" htmlFor="pub-login-email">
                  Email address *
                </label>
                <input
                  id="pub-login-email"
                  type="email"
                  required
                  value={loginForm.email}
                  onChange={(e) => setLoginForm((p) => ({ ...p, email: e.target.value }))}
                  className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" htmlFor="pub-login-pw">
                  Password *
                </label>
                <input
                  id="pub-login-pw"
                  type="password"
                  required
                  value={loginForm.password}
                  onChange={(e) => setLoginForm((p) => ({ ...p, password: e.target.value }))}
                  className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                />
              </div>
              <Button type="submit" variant="primary" className="w-full">
                Log in
              </Button>
            </form>
          </section>
        )}

        {view === 'my_courses' && (
          <section className="space-y-4">
            <h2 className="text-lg font-bold text-[#22272B]">
              My enrolled online courses ({myEnrollments.length})
            </h2>
            {myEnrollments.length === 0 ? (
              <EmptyState
                title="You have not enrolled in any courses yet"
                description="Browse the public course catalogue and click Enrol now."
                actionLabel="Browse catalogue"
                onAction={() => setView('catalogue')}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {myEnrollments.map((enr: any) => {
                  const done = Number(enr.progress_pct) >= 100 || Boolean(enr.completed_at);
                  return (
                    <div
                      key={enr.enrollment_id}
                      className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-base text-[#22272B]">{enr.course_title}</h3>
                        <Badge variant={done ? 'success' : 'info'}>{enr.progress_pct}%</Badge>
                      </div>
                      <p className="text-xs text-[#5D676E]">
                        Instructor: {enr.instructor_name} • Points earned: {enr.points}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {enr.public_slug && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => openLessonPlayer(enr.public_slug)}
                          >
                            Open course lessons
                          </Button>
                        )}
                        {!done && (
                          <Button
                            type="button"
                            variant="quiet"
                            size="sm"
                            onClick={() => completeLesson(enr.enrollment_id)}
                          >
                            Complete course
                          </Button>
                        )}
                        {done && (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => openCertificate(enr.enrollment_id)}
                          >
                            View certificate
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      <SideSheet
        isOpen={Boolean(playerData)}
        onClose={() => setPlayerData(null)}
        title={playerData?.course?.title || 'Course player'}
        subtitle={playerData ? `Learner: ${playerData.watermark}` : ''}
      >
        {playerData && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded bg-[#F4F6F3] p-3 border border-[#D5DBD7] text-xs">
              <span>Progress: {playerData.enrollment?.progress_pct}%</span>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => completeLesson(playerData.enrollment.id)}
              >
                Mark all completed
              </Button>
            </div>
            {(playerData.modules || []).map((m: any) => (
              <div key={m.id} className="rounded border border-[#D5DBD7] p-3 space-y-2">
                <div className="font-semibold text-sm">
                  Unit {m.seq}: {m.title}
                </div>
                {(m.lessons || []).map((l: any) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between text-xs p-2 rounded bg-[#F4F6F3]/60"
                  >
                    <span>{l.title}</span>
                    {l.is_completed ? (
                      <Badge variant="success">Done</Badge>
                    ) : (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => completeLesson(playerData.enrollment.id, l.id)}
                      >
                        Complete lesson
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </SideSheet>

      <SideSheet
        isOpen={Boolean(certDoc)}
        onClose={() => setCertDoc(null)}
        title={certDoc?.certificate_no ? `Certificate ${certDoc.certificate_no}` : 'Certificate'}
      >
        {certDoc && (
          <div
            className="rounded border border-[#D5DBD7] bg-white p-4 text-sm"
            dangerouslySetInnerHTML={{ __html: certDoc.rendered_html || '' }}
          />
        )}
      </SideSheet>
    </div>
  );
}
