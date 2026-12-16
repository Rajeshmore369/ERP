'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';

export default function StudentAcademicPlanningPage() {
  const [data, setData] = useState<any>(null);
  const [selectedDate, setSelectedDate] = useState('');
  const [leaveFrom, setLeaveFrom] = useState('2026-08-24');
  const [leaveTo, setLeaveTo] = useState('2026-08-25');
  const [leaveReason, setLeaveReason] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const loadStudentPortal = useCallback(async () => {
    const qs = selectedDate ? `?date=${encodeURIComponent(selectedDate)}` : '';
    const res = await fetch(`/api/v1/academic-planning/student/portal${qs}`, { credentials: 'include' });
    if (res.ok) {
      setData(await res.json());
    }
  }, [selectedDate]);

  useEffect(() => {
    loadStudentPortal();
  }, [loadStudentPortal]);

  const submitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/v1/academic-planning/student-leaves', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: data?.student_id || '1',
        from_date: leaveFrom,
        to_date: leaveTo,
        reason: leaveReason,
        source: 'student_app',
      }),
    });
    if (res.ok) {
      setMsg('Submitted leave request for approval.');
      setLeaveReason('');
      await loadStudentPortal();
    }
  };

  const votePoll = async (pollId: string, option: string) => {
    const res = await fetch(`/api/v1/academic-planning/polls/${pollId}/vote`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ choice: option, student_id: data?.student_id || undefined }),
    });
    if (res.ok) {
      setMsg(`Recorded poll response: "${option}".`);
      await loadStudentPortal();
    }
  };

  const sum = data?.summary || {};

  return (
    <div data-testid="student-academic-planning-panel" className="space-y-6">
      <PageHeader
        title="Academic planning, Attendance & Leaves"
        purpose="Student Web & Mobile App view: cumulative attendance %, day-wise attendance calendar, session stream with unit/topic & mapped CO/LO details, polls, and student leaves."
      />

      {msg && (
        <div role="status" className="rounded border border-[#1F7A4D] bg-[#E5F3EB] px-4 py-2.5 text-xs text-[#1F7A4D]">
          {msg}
        </div>
      )}

      {/* 1. Total Percentage & Attendance Summary */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Total Attendance %</div>
          <div data-testid="student-total-attendance-pct" className="mt-1 text-2xl font-bold text-[#1E3A5F]">
            {sum.total_percentage ?? '0.00'}%
          </div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Present Sessions</div>
          <div className="mt-1 text-xl font-bold text-[#1F7A4D]">{sum.present_sessions ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Approved Leaves (L)</div>
          <div className="mt-1 text-xl font-bold text-[#1E3A5F]">{sum.leave_sessions ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Absent Sessions</div>
          <div className="mt-1 text-xl font-bold text-[#B42318]">{sum.absent_sessions ?? 0}</div>
        </div>
      </section>

      {/* 2. Day-wise Attendance Calendar for Students */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
          <h2 className="text-base font-semibold text-[#22272B]">Day-Wise Attendance Calendar</h2>
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Filter stream by date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded border border-[#D5DBD7] px-2.5 py-1 text-xs"
            />
            {selectedDate && (
              <Button variant="quiet" onClick={() => setSelectedDate('')}>
                View all stream
              </Button>
            )}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {(data?.day_wise_calendar || []).map((d: any) => (
            <div key={d.date} className="rounded border border-[#D5DBD7] bg-[#F4F6F3] px-3 py-2 text-xs">
              <div className="font-semibold text-[#22272B]">{d.date_ddmmyyyy}</div>
              <div className="mt-0.5">
                <span className="text-[#1F7A4D] font-semibold">{d.present}P</span> ·{' '}
                <span className="text-[#1E3A5F] font-semibold">{d.leave}L</span> ·{' '}
                <span className="text-[#B42318] font-semibold">{d.absent}A</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. All Stream: Session-Wise Details with Topic/Unit & Mapped COs / LOs */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 sm:p-5 shadow-sm space-y-3">
        <h2 className="text-base font-semibold text-[#22272B]">
          Session Stream — Unit, Topic, Study Materials &amp; Mapped CO / LO Outcomes
        </h2>
        {(data?.sessions_stream || []).map((s: any) => (
          <div key={s.id} className="rounded-md border border-[#D5DBD7] p-3.5 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold text-[#1E3A5F]">{s.course_code}</span> —{' '}
                <span className="font-semibold text-[#22272B]">{s.course_title}</span>
                <span className="ml-2 text-[#5D676E]">
                  ({s.held_on_ddmmyyyy} {s.starts_at ? `· ${s.starts_at}–${s.ends_at}` : ''})
                </span>
              </div>
              <Badge
                variant={
                  s.attendance_status === 'P'
                    ? 'success'
                    : s.attendance_status === 'L'
                    ? 'info'
                    : s.attendance_status === 'A'
                    ? 'danger'
                    : 'neutral'
                }
              >
                {s.attendance_status === 'L' ? 'Leave (L)' : s.attendance_status || 'Scheduled'}
              </Badge>
            </div>

            {/* Topic & Unit details */}
            {(s.topics_and_units || []).length > 0 && (
              <div className="rounded bg-[#F4F6F3] p-2 text-[#22272B]">
                {(s.topics_and_units || []).map((tu: any) => (
                  <div key={tu.topic_id}>
                    <strong>Unit {tu.unit_seq} ({tu.unit_title}):</strong> {tu.topic_title}
                  </div>
                ))}
              </div>
            )}

            {/* Mapped COs & LOs based on selected topic */}
            {((s.mapped_course_outcomes || []).length > 0 || (s.mapped_learning_outcomes || []).length > 0) && (
              <div data-testid="student-session-mapped-outcomes" className="flex flex-wrap gap-1.5">
                {(s.mapped_course_outcomes || []).map((co: any) => (
                  <Badge key={co.id} variant="info">
                    {co.code}: {co.statement}
                  </Badge>
                ))}
                {(s.mapped_learning_outcomes || []).map((lo: any) => (
                  <Badge key={lo.id} variant="neutral">
                    {lo.code}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        ))}
      </section>

      {/* 4. Live Polls & Student Leave Management */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-semibold text-[#22272B]">Live Session Polls</h3>
          {(data?.polls || []).map((p: any) => (
            <div key={p.id} className="rounded border border-[#D5DBD7] p-3 text-xs space-y-2">
              <div className="font-semibold text-[#22272B]">{p.question}</div>
              <div className="flex flex-wrap gap-1.5">
                {(p.options || []).map((opt: string) => (
                  <Button key={opt} variant="secondary" onClick={() => votePoll(p.id, opt)}>
                    {opt}
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-semibold text-[#22272B]">Student Leave Management (Web &amp; Mobile)</h3>
          <form onSubmit={submitLeave} className="space-y-2 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={leaveFrom}
                onChange={(e) => setLeaveFrom(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
              />
              <input
                type="date"
                required
                value={leaveTo}
                onChange={(e) => setLeaveTo(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
              />
            </div>
            <input
              type="text"
              required
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              placeholder="Reason for leave..."
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
            />
            <Button type="submit" variant="primary">
              Apply for leave
            </Button>
          </form>

          <div className="space-y-1.5 pt-2 text-xs">
            {(data?.leaves || []).map((lv: any) => (
              <div key={lv.id} className="flex items-center justify-between rounded border border-[#D5DBD7] p-2">
                <span>
                  {lv.from_date_ddmmyyyy} – {lv.to_date_ddmmyyyy}: {lv.reason || 'Leave'}
                </span>
                <Badge variant={lv.status === 'approved' ? 'success' : 'attention'}>{lv.status}</Badge>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
