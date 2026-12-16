'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, EmptyState } from '@campus-erp/ui';

type MobileAppTab = 'overview' | 'meetings' | 'mentors';

export default function StudentAppMentoringPage() {
  const [tab, setTab] = useState<MobileAppTab>('meetings');
  const [portal, setPortal] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Filters for Meetings (Student App)
  const [meetingFilter, setMeetingFilter] = useState('all');
  const [termFilter, setTermFilter] = useState('all');
  const [search, setSearch] = useState('');

  // View Meeting Details & Solve Questions sheet
  const [activeMeeting, setActiveMeeting] = useState<any | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState('');

  // Mentors (Student App): Assigned Mentors & Requested Mentors
  const [mentorSubTab, setMentorSubTab] = useState<'assigned' | 'requested'>('assigned');
  const [requestMentorId, setRequestMentorId] = useState('');
  const [requestReason, setRequestReason] = useState('');

  const loadPortal = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (meetingFilter !== 'all') params.set('meeting_filter', meetingFilter);
      if (termFilter !== 'all') params.set('term_id', termFilter);
      if (search.trim()) params.set('search', search.trim());
      const qs = params.toString();
      const r = await fetch(`/api/v1/mentoring/student/portal${qs ? `?${qs}` : ''}`, {
        credentials: 'include',
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.detail || j.message || 'Unable to load Student App Mentoring');
      setPortal(j);
    } catch (e: any) {
      setError(e.message || 'Failed to load Student App Mentoring');
    } finally {
      setLoading(false);
    }
  }, [meetingFilter, termFilter, search]);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const openMeetingSheet = (m: any) => {
    const init: Record<string, string> = {};
    for (const q of m.questions || []) {
      init[String(q.question_id)] = q.response || '';
    }
    setAnswers(init);
    setFeedback(m.mentee_feedback || '');
    setActiveMeeting(m);
  };

  const handleSolveQuestions = async () => {
    if (!activeMeeting) return;
    const payload = {
      mentee_feedback: feedback,
      answers: Object.entries(answers).map(([question_id, response]) => ({
        question_id,
        response,
      })),
    };
    const r = await fetch(`/api/v1/mentoring/student/meetings/${activeMeeting.id}/solve`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (r.ok) {
      setActiveMeeting(null);
      setNotice('Saved your answers.');
      loadPortal();
    } else {
      setError('Could not submit answers');
    }
  };

  const handleRequestMentor = async () => {
    if (!requestMentorId) return;
    const r = await fetch('/api/v1/mentoring/student/transfer-requests', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to_mentor_id: requestMentorId, reason: requestReason }),
    });
    if (r.ok) {
      setRequestMentorId('');
      setRequestReason('');
      setNotice('Submitted mentor request.');
      setMentorSubTab('requested');
      loadPortal();
    } else {
      setError('Could not submit mentor request');
    }
  };

  const meetings: any[] = portal?.meetings || [];
  const assignedMentors: any[] = portal?.assigned_mentors || [];
  const requestedMentors: any[] = portal?.requested_mentors || [];
  const kpis = portal?.kpis || {};

  return (
    <div className="max-w-lg mx-auto space-y-4" data-testid="student-app-mentoring-page">
      <PageHeader
        title="Mentoring (Student App)"
        purpose="Phone-friendly mentoring companion: filter meetings, solve questions, and view assigned or requested mentors."
      />

      {error && (
        <div role="alert" className="rounded-lg border border-[#F7BCB6] bg-[#FCE9E7] p-2.5 text-xs text-[#B42318]">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-lg border border-[#B7DFC9] bg-[#E5F3EB] p-2.5 text-xs text-[#1F7A4D]">
          {notice}
        </div>
      )}

      {/* 360px Mobile Tab Bar */}
      <div role="tablist" className="grid grid-cols-3 gap-1 rounded-lg bg-[#23362F] p-1 text-xs">
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'meetings', label: 'Meetings' },
          { id: 'mentors', label: 'Mentors' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id as MobileAppTab)}
            className={`py-2 rounded font-semibold transition-colors ${
              tab === t.id ? 'bg-[#E3A21A] text-[#22272B]' : 'text-[#E9EFEA]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-6 text-center text-xs text-[#5D676E]">
          Loading Student App Mentoring...
        </div>
      ) : tab === 'overview' ? (
        <div className="space-y-3 text-xs" data-testid="student-app-overview-section">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3">
              <div className="text-[#5D676E]">Meetings</div>
              <div className="text-lg font-bold text-[#22272B]">{kpis.total_meetings ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3">
              <div className="text-[#5D676E]">Attendance</div>
              <div className="text-lg font-bold text-[#1F7A4D]">{kpis.attendance_pct ?? '0.00'}%</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3">
              <div className="text-[#5D676E]">Solved Questions</div>
              <div className="text-lg font-bold text-[#1E3A5F]">{kpis.answered_questions ?? 0}</div>
            </div>
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-3">
              <div className="text-[#5D676E]">Pending Questions</div>
              <div className="text-lg font-bold text-[#8C6207]">{kpis.pending_questions ?? 0}</div>
            </div>
          </div>

          <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 space-y-1">
            <div className="text-[#5D676E]">Current Assigned Mentor</div>
            <div className="text-sm font-bold text-[#22272B]">
              {portal?.assigned_mentor?.mentor_name || 'Not assigned yet'}
            </div>
            {portal?.assigned_mentor && (
              <div className="text-[#5D676E]">{portal.assigned_mentor.department_name}</div>
            )}
          </div>
        </div>
      ) : tab === 'meetings' ? (
        <div className="space-y-3 text-xs" data-testid="student-app-meetings-section">
          {/* Filters for Meetings */}
          <div className="rounded-lg border border-[#D5DBD7] bg-white p-3 space-y-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search meetings..."
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Filter meetings"
                value={meetingFilter}
                onChange={(e) => setMeetingFilter(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2 py-1.5"
              >
                <option value="all">All meetings</option>
                <option value="upcoming">Upcoming</option>
                <option value="completed">Completed</option>
                <option value="attended">Attended</option>
                <option value="absent">Absent</option>
                <option value="pending_questions">Pending questions</option>
              </select>
              <select
                aria-label="Filter semester"
                value={termFilter}
                onChange={(e) => setTermFilter(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2 py-1.5"
              >
                <option value="all">All semesters</option>
                {(portal?.terms || []).map((t: any) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {meetings.length === 0 ? (
            <EmptyState title="No meetings match filters" description="Try clearing meeting filters." />
          ) : (
            meetings.map((m) => (
              <div key={m.id} className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 space-y-2">
                <div className="flex justify-between items-start gap-2">
                  <div className="font-bold text-sm text-[#22272B]">{m.agenda}</div>
                  <Badge variant={m.attended ? 'success' : 'info'}>
                    {m.is_upcoming ? 'Upcoming' : m.attended ? 'Present' : 'Absent'}
                  </Badge>
                </div>
                <div className="text-[#5D676E]">
                  {m.held_at_ddmmyyyy} • {m.mentor_name}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button variant="primary" size="sm" onClick={() => openMeetingSheet(m)}>
                    View details &amp; solve questions ({m.answered_questions_count}/{m.questions_count})
                  </Button>
                  {m.meeting_link && (
                    <a
                      href={m.meeting_link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center rounded border border-[#1E3A5F] px-2.5 py-1 font-semibold text-[#1E3A5F]"
                    >
                      Join
                    </a>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-3 text-xs" data-testid="student-app-mentors-section">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setMentorSubTab('assigned')}
              className={`py-2 rounded border font-semibold ${
                mentorSubTab === 'assigned'
                  ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                  : 'bg-white text-[#22272B] border-[#D5DBD7]'
              }`}
            >
              Assigned Mentors ({assignedMentors.length})
            </button>
            <button
              type="button"
              onClick={() => setMentorSubTab('requested')}
              className={`py-2 rounded border font-semibold ${
                mentorSubTab === 'requested'
                  ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                  : 'bg-white text-[#22272B] border-[#D5DBD7]'
              }`}
            >
              Requested Mentors ({requestedMentors.length})
            </button>
          </div>

          {mentorSubTab === 'assigned' ? (
            assignedMentors.length === 0 ? (
              <EmptyState title="No assigned mentors" description="Request a mentor from the Requested Mentors tab." />
            ) : (
              assignedMentors.map((am) => (
                <div key={am.id} className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 space-y-1">
                  <div className="flex justify-between">
                    <span className="font-bold text-[#22272B]">{am.mentor_name}</span>
                    <Badge variant={am.is_active ? 'success' : 'neutral'}>
                      {am.is_active ? 'Current' : 'Past'}
                    </Badge>
                  </div>
                  <div className="text-[#5D676E]">
                    {am.mentor_code} • {am.department_name}
                  </div>
                  <div className="text-[#5D676E]">
                    Duration: {am.from_date_ddmmyyyy} → {am.to_date_ddmmyyyy}
                  </div>
                </div>
              ))
            )
          ) : (
            <div className="space-y-3">
              <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 space-y-2">
                <div className="font-bold text-[#22272B]">Request Mentor Assignment / Transfer</div>
                <select
                  aria-label="Select mentor to request"
                  value={requestMentorId}
                  onChange={(e) => setRequestMentorId(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
                >
                  <option value="">Choose faculty mentor...</option>
                  {(portal?.available_mentors || []).map((fm: any) => (
                    <option key={fm.mentor_id} value={fm.mentor_id}>
                      {fm.employee_code} — {fm.mentor_name} ({fm.department_name})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={requestReason}
                  onChange={(e) => setRequestReason(e.target.value)}
                  placeholder="Reason (e.g. Project specialisation alignment)"
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
                />
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!requestMentorId}
                  onClick={handleRequestMentor}
                >
                  Submit mentor request
                </Button>
              </div>

              {requestedMentors.map((rm) => (
                <div key={rm.id} className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 space-y-1">
                  <div className="flex justify-between">
                    <span className="font-bold text-[#22272B]">Requested: {rm.to_mentor_name}</span>
                    <Badge
                      variant={
                        rm.status === 'approved'
                          ? 'success'
                          : rm.status === 'declined'
                            ? 'danger'
                            : 'attention'
                      }
                    >
                      {rm.status}
                    </Badge>
                  </div>
                  <div className="text-[#5D676E]">
                    Requested on {rm.requested_at_ddmmyyyy} • {rm.reason || '-'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* View Meeting Details & Solve Questions Sheet */}
      <SideSheet
        isOpen={Boolean(activeMeeting)}
        onClose={() => setActiveMeeting(null)}
        title={activeMeeting?.agenda || 'Meeting Details'}
        subtitle={`${activeMeeting?.held_at_ddmmyyyy || ''} • ${activeMeeting?.mentor_name || ''}`}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setActiveMeeting(null)}>
              Close
            </Button>
            <Button variant="primary" size="sm" onClick={handleSolveQuestions}>
              Save answers
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {activeMeeting?.remarks && (
            <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-2.5">
              <strong>Mentor Remarks:</strong> {activeMeeting.remarks}
            </div>
          )}

          {(activeMeeting?.questions || []).map((q: any) => (
            <div key={q.question_id} className="space-y-1.5">
              <label className="block font-semibold text-[#22272B]">{q.body}</label>
              {q.kind === 'choice' && Array.isArray(q.options) ? (
                <select
                  value={answers[String(q.question_id)] || ''}
                  onChange={(e) =>
                    setAnswers({ ...answers, [String(q.question_id)]: e.target.value })
                  }
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
                >
                  <option value="">Choose option...</option>
                  {q.options.map((opt: string) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : q.kind === 'rating' ? (
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() =>
                        setAnswers({ ...answers, [String(q.question_id)]: String(n) })
                      }
                      className={`px-3 py-1.5 rounded border font-bold ${
                        answers[String(q.question_id)] === String(n)
                          ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                          : 'bg-white text-[#22272B] border-[#D5DBD7]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              ) : (
                <textarea
                  rows={3}
                  value={answers[String(q.question_id)] || ''}
                  onChange={(e) =>
                    setAnswers({ ...answers, [String(q.question_id)]: e.target.value })
                  }
                  className="w-full rounded border border-[#D5DBD7] p-2"
                />
              )}
              {q.mentor_reply && (
                <div className="rounded bg-[#F4F6F3] p-2 whitespace-pre-wrap text-[#22272B]">
                  <strong>Mentor Reply:</strong>
                  {'\n'}
                  {q.mentor_reply}
                </div>
              )}
            </div>
          ))}

          <div>
            <label className="block font-semibold mb-1">Meeting Feedback</label>
            <textarea
              rows={2}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] p-2"
            />
          </div>
        </div>
      </SideSheet>
    </div>
  );
}
