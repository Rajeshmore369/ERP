'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, EmptyState } from '@campus-erp/ui';

type StudentWebTab = 'overview' | 'dashboard' | 'questions' | 'guidelines';

export default function StudentMentoringWebPage() {
  const [tab, setTab] = useState<StudentWebTab>('overview');
  const [portal, setPortal] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [solvingMeeting, setSolvingMeeting] = useState<any | null>(null);
  const [answerMap, setAnswerMap] = useState<Record<string, string>>({});
  const [feedbackText, setFeedbackText] = useState('');
  const [saving, setSaving] = useState(false);

  const loadPortal = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const r = await fetch('/api/v1/mentoring/student/portal', { credentials: 'include' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.detail || j.message || 'Unable to load Mentoring');
      setPortal(j);
    } catch (e: any) {
      setError(e.message || 'Unable to load Mentoring');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const openSolveSheet = (m: any) => {
    const initial: Record<string, string> = {};
    for (const q of m.questions || []) {
      initial[String(q.question_id)] = q.response || '';
    }
    setAnswerMap(initial);
    setFeedbackText(m.mentee_feedback || '');
    setSolvingMeeting(m);
  };

  const handleSubmitAnswers = async () => {
    if (!solvingMeeting) return;
    setSaving(true);
    const answers = Object.entries(answerMap).map(([question_id, response]) => ({
      question_id,
      response,
    }));
    const r = await fetch(`/api/v1/mentoring/student/meetings/${solvingMeeting.id}/solve`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mentee_feedback: feedbackText, answers }),
    });
    setSaving(false);
    if (r.ok) {
      setSolvingMeeting(null);
      setNotice('Submitted questionnaire responses.');
      loadPortal();
    } else {
      setError('Failed to save questionnaire responses');
    }
  };

  const kpis = portal?.kpis || {};
  const mentor = portal?.assigned_mentor;
  const meetings: any[] = portal?.meetings || [];

  return (
    <div className="space-y-6" data-testid="student-mentoring-web-page">
      <PageHeader
        title="Mentoring (Student Web)"
        purpose="Connect with your assigned faculty mentor, join online mentoring sessions, answer meeting questionnaires, and review multi-line mentor guidance."
        action={
          <a
            href="/student-app-mentoring"
            className="inline-flex items-center rounded bg-[#1E3A5F] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95"
          >
            Open mobile app view
          </a>
        }
      />

      {error && (
        <div role="alert" className="rounded-lg border border-[#F7BCB6] bg-[#FCE9E7] p-3 text-sm text-[#B42318]">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-lg border border-[#B7DFC9] bg-[#E5F3EB] p-3 text-sm text-[#1F7A4D]">
          {notice}
        </div>
      )}

      {/* Revamped Assigned Mentor Banner Card */}
      <div className="rounded-xl border border-[#D5DBD7] bg-white p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-[#5D676E]">
            Assigned Faculty Mentor
          </div>
          <div className="text-lg font-bold text-[#22272B] mt-0.5">
            {mentor ? `${mentor.mentor_name} (${mentor.mentor_code})` : 'Mentor assignment pending'}
          </div>
          {mentor && (
            <div className="text-xs text-[#5D676E] mt-0.5">
              {mentor.designation || 'Faculty'} • {mentor.department_name} • Assigned since{' '}
              {mentor.from_date_ddmmyyyy}
            </div>
          )}
        </div>
        {mentor && (
          <div className="flex flex-wrap gap-2 text-xs">
            {mentor.mentor_email && <Badge variant="info">{mentor.mentor_email}</Badge>}
            <Badge variant="success">Active Mentor</Badge>
          </div>
        )}
      </div>

      {/* Tabs: Mentoring Overview, Dashboard, View Questions, Rules & Guidelines */}
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-[#D5DBD7]">
        {[
          { id: 'overview', label: 'Mentoring Overview' },
          { id: 'dashboard', label: 'Dashboard' },
          { id: 'questions', label: 'View Questions' },
          { id: 'guidelines', label: 'Rules & Guidelines' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id as StudentWebTab)}
            className={`px-3.5 py-2 text-xs sm:text-sm font-semibold border-b-2 ${
              tab === t.id
                ? 'border-[#E3A21A] text-[#1E3A5F] bg-white rounded-t'
                : 'border-transparent text-[#5D676E]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-8 text-center text-sm text-[#5D676E]">
          Loading your mentoring workspace...
        </div>
      ) : (
        <>
          {(tab === 'overview' || tab === 'dashboard') && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
                  <div className="text-xs text-[#5D676E]">Meetings</div>
                  <div className="text-xl font-bold text-[#22272B]">{kpis.total_meetings ?? 0}</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
                  <div className="text-xs text-[#5D676E]">Attendance</div>
                  <div className="text-xl font-bold text-[#1F7A4D]">{kpis.attendance_pct ?? '0.00'}%</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
                  <div className="text-xs text-[#5D676E]">Answered questions</div>
                  <div className="text-xl font-bold text-[#1E3A5F]">{kpis.answered_questions ?? 0}</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
                  <div className="text-xs text-[#5D676E]">Pending questions</div>
                  <div className="text-xl font-bold text-[#8C6207]">{kpis.pending_questions ?? 0}</div>
                </div>
              </div>

              {meetings.length === 0 ? (
                <EmptyState
                  title="No mentoring meetings scheduled yet"
                  description="Your upcoming and completed sessions will appear here."
                />
              ) : (
                <div className="space-y-3">
                  {meetings.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-lg border border-[#D5DBD7] bg-white p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[#22272B]">{m.agenda}</span>
                          <Badge variant={m.attended ? 'success' : m.is_upcoming ? 'info' : 'neutral'}>
                            {m.is_upcoming ? 'Upcoming' : m.attended ? 'Attended' : 'Absent'}
                          </Badge>
                        </div>
                        <div className="text-[#5D676E]">
                          {m.held_at_ddmmyyyy} • Mentor: {m.mentor_name} • Questions:{' '}
                          {m.answered_questions_count}/{m.questions_count} answered
                        </div>
                        {m.remarks && <div className="text-[#22272B]">{m.remarks}</div>}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {m.meeting_link && (
                          <a
                            href={m.meeting_link}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center rounded bg-[#1F7A4D] px-3 py-1.5 font-semibold text-white hover:opacity-95"
                          >
                            Join meeting
                          </a>
                        )}
                        <Button variant="secondary" size="sm" onClick={() => openSolveSheet(m)}>
                          View &amp; answer questions
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'questions' && (
            <div className="space-y-3" data-testid="student-web-questions-tab">
              {meetings.map((m) => (
                <div key={m.id} className="rounded-lg border border-[#D5DBD7] bg-white p-4 space-y-2.5 text-xs">
                  <div className="flex justify-between items-center">
                    <div className="font-bold text-sm text-[#22272B]">
                      {m.agenda} ({m.held_at_ddmmyyyy})
                    </div>
                    <Button variant="primary" size="sm" onClick={() => openSolveSheet(m)}>
                      Answer questions
                    </Button>
                  </div>
                  {(m.questions || []).map((q: any) => (
                    <div key={q.question_id} className="rounded border border-[#D5DBD7] p-3 space-y-1">
                      <div className="font-semibold text-[#1E3A5F]">{q.body}</div>
                      <div>
                        <strong>Your Response:</strong> {q.response || <em>Pending</em>}
                      </div>
                      {q.mentor_reply && (
                        <div className="rounded bg-[#F4F6F3] p-2 whitespace-pre-wrap">
                          <strong>Mentor Reply:</strong>
                          {'\n'}
                          {q.mentor_reply}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {tab === 'guidelines' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {[...(portal?.rules || []), ...(portal?.guidelines || [])].map((g: any) => (
                <div key={g.id} className="rounded-lg border border-[#D5DBD7] bg-white p-4 space-y-1.5">
                  <Badge variant={g.kind === 'rule' ? 'attention' : 'info'}>{g.kind}</Badge>
                  <div className="text-sm font-bold text-[#22272B]">{g.title}</div>
                  <p className="text-[#5D676E] whitespace-pre-wrap">{g.body}</p>
                  {g.file_name && (
                    <a
                      href={g.download_url || '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block pt-1 text-[#1E3A5F] font-semibold underline"
                    >
                      Download {g.file_name}
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Answer Questions SideSheet */}
      <SideSheet
        isOpen={Boolean(solvingMeeting)}
        onClose={() => setSolvingMeeting(null)}
        title={solvingMeeting?.agenda || 'Meeting Questionnaire'}
        subtitle={`Mentor: ${solvingMeeting?.mentor_name || '-'}`}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setSolvingMeeting(null)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleSubmitAnswers} loading={saving}>
              Submit responses
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {(solvingMeeting?.questions || []).map((q: any) => (
            <div key={q.question_id} className="space-y-1.5">
              <label className="block font-semibold text-[#22272B]">{q.body}</label>
              {q.kind === 'choice' && Array.isArray(q.options) ? (
                <select
                  value={answerMap[String(q.question_id)] || ''}
                  onChange={(e) =>
                    setAnswerMap({ ...answerMap, [String(q.question_id)]: e.target.value })
                  }
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
                >
                  <option value="">Select an option...</option>
                  {q.options.map((opt: string) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : q.kind === 'rating' ? (
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() =>
                        setAnswerMap({ ...answerMap, [String(q.question_id)]: String(num) })
                      }
                      className={`px-3 py-1.5 rounded border font-bold ${
                        answerMap[String(q.question_id)] === String(num)
                          ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                          : 'bg-white text-[#22272B] border-[#D5DBD7]'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              ) : (
                <textarea
                  rows={3}
                  value={answerMap[String(q.question_id)] || ''}
                  onChange={(e) =>
                    setAnswerMap({ ...answerMap, [String(q.question_id)]: e.target.value })
                  }
                  className="w-full rounded border border-[#D5DBD7] p-2"
                />
              )}
              {q.mentor_reply && (
                <div className="rounded bg-[#F4F6F3] p-2 whitespace-pre-wrap text-[#5D676E]">
                  Mentor Reply: {q.mentor_reply}
                </div>
              )}
            </div>
          ))}

          <div>
            <label className="block font-semibold text-[#22272B] mb-1">
              Your Meeting Feedback (optional)
            </label>
            <textarea
              rows={2}
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] p-2"
            />
          </div>
        </div>
      </SideSheet>
    </div>
  );
}
