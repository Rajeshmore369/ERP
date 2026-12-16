'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';

export default function FacultyAcademicPlanningPage() {
  const [portal, setPortal] = useState<any>(null);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<any[]>([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [scheduleMode, setScheduleMode] = useState<'day' | 'week' | 'class_wise'>('week');
  const [attendanceSessionId, setAttendanceSessionId] = useState('');
  const [attendanceRoster, setAttendanceRoster] = useState<any>(null);
  const [presentAbsentFilter, setPresentAbsentFilter] = useState<'all' | 'P' | 'A' | 'L'>('all');
  const [bulkAbsentCsv, setBulkAbsentCsv] = useState('');
  const [transferBox, setTransferBox] = useState<'received' | 'sent'>('received');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadFacultyPortal = useCallback(async () => {
    try {
      setErrorMsg(null);
      const qs = selectedDate ? `?date=${encodeURIComponent(selectedDate)}` : '';
      const [pRes, tRes, cRes] = await Promise.all([
        fetch(`/api/v1/academic-planning/faculty/portal${qs}`, { credentials: 'include' }).then((r) => r.json()),
        fetch(`/api/v1/academic-planning/transfer-requests?box=${transferBox}`, { credentials: 'include' }).then((r) => r.json()),
        fetch('/api/v1/academic-planning/calendar-events', { credentials: 'include' }).then((r) => r.json()),
      ]);
      setPortal(pRes);
      setTransfers(tRes?.data || []);
      setCalendarEvents(cRes?.data || []);
      if (!attendanceSessionId && pRes?.schedule?.[0]?.id) {
        setAttendanceSessionId(pRes.schedule[0].id);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to load faculty academic planning portal.');
    }
  }, [selectedDate, transferBox, attendanceSessionId]);

  const loadRoster = useCallback(async () => {
    if (!attendanceSessionId) return;
    const qs = presentAbsentFilter !== 'all' ? `?status=${presentAbsentFilter}` : '';
    const r = await fetch(`/api/v1/academic-planning/sessions/${attendanceSessionId}/attendance${qs}`, {
      credentials: 'include',
    });
    if (r.ok) {
      setAttendanceRoster(await r.json());
    }
  }, [attendanceSessionId, presentAbsentFilter]);

  useEffect(() => {
    loadFacultyPortal();
  }, [loadFacultyPortal]);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  const handleAction = async (url: string, body: any, msg: string) => {
    setErrorMsg(null);
    const res = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErrorMsg(json.detail || json.message || 'Action failed');
      return;
    }
    setStatusMsg(msg);
    await loadFacultyPortal();
    await loadRoster();
  };

  return (
    <div data-testid="faculty-academic-planning-panel" className="space-y-6">
      <PageHeader
        title="Assigned courses, My Calendar & Faculty App"
        purpose="Faculty self-service & phone-friendly academic planning: assigned courses, day/week schedule, Zoom linking, attendance with Roll No. & ERP ID, and session transfers."
      />

      {errorMsg && (
        <div role="alert" className="rounded border border-[#B42318] bg-[#FCE9E7] px-4 py-2.5 text-xs text-[#B42318]">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div role="status" className="rounded border border-[#1F7A4D] bg-[#E5F3EB] px-4 py-2.5 text-xs text-[#1F7A4D]">
          {statusMsg}
        </div>
      )}

      {/* 1. Assigned Courses Overview (V3 User View) */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 sm:p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
          <h2 className="text-base font-semibold text-[#22272B]">Assigned Courses Overview (V3)</h2>
          <Badge variant="info">Mode: {portal?.faculty_webapp_version || 'v2_and_v3'}</Badge>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(portal?.assigned_courses || []).map((c: any) => (
            <div key={c.offering_id} className="rounded-md border border-[#D5DBD7] bg-[#F4F6F3] p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#1E3A5F]">{c.course_code}</span>
                <Badge variant={c.syllabus_edit_open ? 'success' : 'neutral'}>
                  {c.credits} Cr
                </Badge>
              </div>
              <div className="mt-1 font-medium text-[#22272B]">{c.course_title}</div>
              <div className="mt-1 text-[#5D676E]">
                {c.term_name} {c.section_name ? `· ${c.section_name}` : ''} · {c.completed_sessions}/{c.total_sessions} sessions
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. My Calendar & Schedule (Day-wise, Week-wise, Class-wise, Yet-to-Respond + Zoom Link) */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
          <h2 className="text-base font-semibold text-[#22272B]">
            My Calendar &amp; Day-Wise Sessions
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Change schedule date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded border border-[#D5DBD7] px-2.5 py-1 text-xs"
            />
            {selectedDate && (
              <Button variant="quiet" onClick={() => setSelectedDate('')}>
                Show all dates
              </Button>
            )}
            {(['day', 'week', 'class_wise'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setScheduleMode(m)}
                className={`rounded px-2.5 py-1 text-xs font-semibold capitalize ${
                  scheduleMode === m ? 'bg-[#1E3A5F] text-white' : 'bg-[#F4F6F3] text-[#22272B]'
                }`}
              >
                {m.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {(portal?.yet_to_respond_transfers || []).length > 0 && (
          <div className="rounded-md border border-[#E3A21A] bg-[#FBF1DA] p-3 text-xs">
            <div className="font-semibold text-[#22272B]">
              Yet to Respond — Incoming Session Transfer Requests ({portal.yet_to_respond_transfers.length})
            </div>
            <div className="mt-2 space-y-1.5">
              {portal.yet_to_respond_transfers.map((tr: any) => (
                <div key={tr.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {tr.held_on_ddmmyyyy} · <strong>{tr.course_code}</strong> from {tr.from_faculty_name}
                  </span>
                  <Button
                    variant="primary"
                    onClick={() =>
                      handleAction(
                        `/api/v1/academic-planning/transfer-requests/${tr.id}/accept`,
                        {},
                        'Accepted session transfer (moved session ownership).'
                      )
                    }
                  >
                    Accept request
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          {(portal?.schedule || []).map((s: any) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#D5DBD7] p-3 text-xs"
            >
              <div>
                <div className="font-semibold text-[#22272B]">
                  {s.held_on_ddmmyyyy} ({s.starts_at || 'Flexible'}–{s.ends_at || ''}) ·{' '}
                  <span className="text-[#1E3A5F]">{s.course_code}</span> — {s.course_title}
                </div>
                <div className="mt-0.5 text-[#5D676E]">
                  Topics: {(s.topic_names || []).join(', ') || 'Pending topic selection'} ·{' '}
                  <span className="text-[#1F7A4D]">{s.present_count}P</span> /{' '}
                  <span className="text-[#B42318]">{s.absent_count}A</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  variant="secondary"
                  onClick={() =>
                    handleAction(
                      `/api/v1/academic-planning/sessions/${s.id}/virtual-classroom`,
                      { provider: 'zoom' },
                      'Linked session with Zoom.'
                    )
                  }
                >
                  {s.virtual_provider === 'zoom' ? 'Zoom Linked' : 'Link Zoom'}
                </Button>
                <Button variant="primary" onClick={() => setAttendanceSessionId(s.id)}>
                  Open attendance
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Day-wise Session Attendance with Roll No. & ERP ID + Present/Absent Filter */}
      {attendanceRoster && (
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
            <div>
              <h2 className="text-base font-semibold text-[#22272B]">
                Session Attendance View (Roll No., ERP ID &amp; Admin-Added Leave Display)
              </h2>
              <p className="text-xs text-[#5D676E]">
                {attendanceRoster.course_code} · {attendanceRoster.held_on_ddmmyyyy}
              </p>
            </div>
            <select
              aria-label="Filter attendance by Present or Absent"
              value={presentAbsentFilter}
              onChange={(e) => setPresentAbsentFilter(e.target.value as any)}
              className="rounded border border-[#D5DBD7] px-2.5 py-1 text-xs"
            >
              <option value="all">All Students</option>
              <option value="P">Present (P)</option>
              <option value="A">Absent (A)</option>
              <option value="L">Approved Leave (L)</option>
            </select>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAction(
                `/api/v1/academic-planning/sessions/${attendanceSessionId}/attendance`,
                { absent_identifiers_csv: bulkAbsentCsv, default_status: 'P' },
                'Updated attendance roster.'
              );
            }}
            className="flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={bulkAbsentCsv}
              onChange={(e) => setBulkAbsentCsv(e.target.value)}
              placeholder="Comma-separated absent Roll Nos / ERP IDs..."
              className="flex-1 rounded border border-[#D5DBD7] px-3 py-1.5 text-xs"
            />
            <Button type="submit" variant="primary">
              Mark attendance
            </Button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
              <thead>
                <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                  <th className="px-3 py-2">Roll No.</th>
                  <th className="px-3 py-2">ERP ID / PRN</th>
                  <th className="px-3 py-2">Student Name</th>
                  <th className="px-3 py-2">Effective Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(attendanceRoster.students || []).map((st: any) => (
                  <tr key={st.student_id}>
                    <td className="px-3 py-2 font-semibold">{st.roll_no || st.admission_no}</td>
                    <td className="px-3 py-2 font-mono text-xs text-[#5D676E]">
                      {st.erp_id || st.prn || '—'}
                    </td>
                    <td className="px-3 py-2">{st.structured_name}</td>
                    <td className="px-3 py-2">
                      <Badge
                        variant={
                          st.effective_status === 'P'
                            ? 'success'
                            : st.effective_status === 'L'
                            ? 'info'
                            : st.effective_status === 'A'
                            ? 'danger'
                            : 'neutral'
                        }
                      >
                        {st.effective_status === 'L'
                          ? 'Leave (Admin/Approved)'
                          : st.effective_status || 'Blank'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 4. Transfer Requests (Received vs Sent) & Academic Calendar Events */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-[#D5DBD7] pb-2">
            <h3 className="text-sm font-semibold text-[#22272B]">Transfer Requests</h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setTransferBox('received')}
                className={`rounded px-2.5 py-1 text-xs font-semibold ${
                  transferBox === 'received' ? 'bg-[#1E3A5F] text-white' : 'bg-[#F4F6F3]'
                }`}
              >
                Received
              </button>
              <button
                type="button"
                onClick={() => setTransferBox('sent')}
                className={`rounded px-2.5 py-1 text-xs font-semibold ${
                  transferBox === 'sent' ? 'bg-[#1E3A5F] text-white' : 'bg-[#F4F6F3]'
                }`}
              >
                Sent
              </button>
            </div>
          </div>
          <div className="mt-3 space-y-2 text-xs">
            {transfers.length === 0 ? (
              <p className="text-[#5D676E]">No {transferBox} transfer requests.</p>
            ) : (
              transfers.map((tr) => (
                <div key={tr.id} className="flex items-center justify-between rounded border border-[#D5DBD7] p-2">
                  <span>
                    {tr.held_on_ddmmyyyy} · <strong>{tr.course_code}</strong> ({tr.status})
                  </span>
                  {tr.status === 'pending' && transferBox === 'sent' && (
                    <Button
                      variant="quiet"
                      onClick={() =>
                        handleAction(
                          `/api/v1/academic-planning/transfer-requests/${tr.id}/cancel`,
                          {},
                          'Cancelled sent transfer request.'
                        )
                      }
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
          <h3 className="border-b border-[#D5DBD7] pb-2 text-sm font-semibold text-[#22272B]">
            Academic Calendar (Dept / Program / Semester)
          </h3>
          <div className="mt-3 space-y-2 text-xs">
            {calendarEvents.slice(0, 6).map((ev) => (
              <div key={ev.id} className="flex items-center justify-between rounded border border-[#D5DBD7] p-2">
                <div>
                  <div className="font-semibold text-[#22272B]">{ev.title}</div>
                  <div className="text-[11px] text-[#5D676E]">
                    {ev.starts_on_ddmmyyyy} · {ev.department_code || 'All Depts'}
                    {ev.semester_no ? ` · Sem ${ev.semester_no}` : ''}
                  </div>
                </div>
                <Badge variant={ev.kind === 'holiday' ? 'danger' : 'info'}>{ev.kind}</Badge>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
