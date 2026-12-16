'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, EmptyState } from '@campus-erp/ui';
import {
  Mentee360ViewDrawer,
  MeetingDetailsWorkspaceDrawer,
  MentoringPdfPreviewSheet,
} from '../../(admin)/mentoring/components/MentoringSharedDrawers';

type MyMenteesTab = 'active' | 'inactive' | 'faculty_app_meetings';

export default function StaffMyMenteesPage() {
  const [tab, setTab] = useState<MyMenteesTab>('active');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<any | null>(null);
  const [overview, setOverview] = useState<any | null>(null);
  const [search, setSearch] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);

  // 360 Mentee View & Meeting Details
  const [mentee360StudentId, setMentee360StudentId] = useState<string | null>(null);
  const [activeMeetingDetail, setActiveMeetingDetail] = useState<any | null>(null);
  const [printedDoc, setPrintedDoc] = useState<any | null>(null);

  // Personalized Email Communication with Dynamic Parameters & Attachment
  const [emailSheetOpen, setEmailSheetOpen] = useState(false);
  const [emailForm, setEmailForm] = useState({
    subject: 'Mentoring Check-in for {{student_name}} ({{admission_no}})',
    body_template:
      'Dear {{student_name}},\n\nAs your faculty mentor ({{mentor_name}}) in {{program_name}} ({{section_name}}), please review the attached study plan before our next session.\n\nWarm regards,\n{{mentor_name}}',
    attachment_name: '',
    file_ids: [] as string[],
  });
  const [emailPreview, setEmailPreview] = useState<any | null>(null);
  const [sendingEmail, setSendingEmail] = useState(false);

  // Faculty App Mobile Meeting Questions quick picker
  const [mobileAddQByMeeting, setMobileAddQByMeeting] = useState<Record<string, string>>({});

  const loadMyMentees = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const [myRes, ovRes] = await Promise.all([
        fetch(`/api/v1/mentoring/my-mentees${qs}`, { credentials: 'include' }),
        fetch('/api/v1/mentoring/overview', { credentials: 'include' }),
      ]);
      const myJson = await myRes.json().catch(() => ({}));
      if (!myRes.ok) throw new Error(myJson.detail || myJson.message || 'Unable to load My Mentees');
      setDashboard(myJson);
      if (ovRes.ok) {
        setOverview(await ovRes.json());
      }
    } catch (e: any) {
      setError(e.message || 'Failed to load My Mentees');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadMyMentees();
  }, [loadMyMentees]);

  const activeMentees: any[] = dashboard?.active_mentees || [];
  const inactiveMentees: any[] = dashboard?.inactive_mentees || [];
  const meetings: any[] = dashboard?.meetings || [];
  const allQuestions: any[] = overview?.lookups?.questions || [];
  const displayedMentees = tab === 'inactive' ? inactiveMentees : activeMentees;

  const exportMenteesCsv = async () => {
    const status = tab === 'inactive' ? 'inactive' : 'active';
    const mentorQs = dashboard?.mentor?.mentor_id ? `&mentor_id=${dashboard.mentor.mentor_id}` : '';
    const r = await fetch(`/api/v1/mentoring/assignments/export?status=${status}${mentorQs}`, {
      credentials: 'include',
    });
    const csv = await r.text();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my_${status}_mentees.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = async (payload: Record<string, any>) => {
    const r = await fetch('/api/v1/mentoring/print', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (r.ok) {
      setPrintedDoc(await r.json());
    }
  };

  const insertEmailToken = (token: string) => {
    setEmailForm((prev) => ({
      ...prev,
      body_template: `${prev.body_template} ${token}`,
    }));
  };

  const handlePreviewOrSendEmail = async (previewOnly: boolean) => {
    const targets =
      selectedStudentIds.length > 0
        ? selectedStudentIds
        : activeMentees.map((m) => String(m.student_id));
    if (targets.length === 0) return;

    setSendingEmail(true);
    let fileIds = [...emailForm.file_ids];
    if (emailForm.attachment_name.trim()) {
      const up = await fetch('/api/v1/mentoring/files', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_name: emailForm.attachment_name.trim(), mime_type: 'application/pdf' }),
      });
      if (up.ok) {
        const uf = await up.json();
        fileIds = Array.from(new Set([...fileIds, String(uf.id)]));
        setEmailForm((prev) => ({ ...prev, file_ids: fileIds, attachment_name: '' }));
      }
    }

    const r = await fetch('/api/v1/mentoring/my-mentees/email', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_ids: targets,
        subject: emailForm.subject,
        body_template: emailForm.body_template,
        file_ids: fileIds,
        preview_only: previewOnly,
      }),
    });
    setSendingEmail(false);

    if (r.ok) {
      const resJson = await r.json();
      setEmailPreview(resJson);
      if (!previewOnly) {
        setNotice(`Sent personalized email to ${resJson.sent_count} mentee(s).`);
        setEmailSheetOpen(false);
      }
    } else {
      setError('Failed to send personalized mentee email');
    }
  };

  const handleMobileAddQuestion = async (meetingId: string) => {
    const qId = mobileAddQByMeeting[meetingId];
    if (!qId) return;
    const r = await fetch(`/api/v1/mentoring/meetings/${meetingId}/questions`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question_id: qId }),
    });
    if (r.ok) {
      setMobileAddQByMeeting((prev) => ({ ...prev, [meetingId]: '' }));
      setNotice('Added question to meeting.');
      loadMyMentees();
    }
  };

  const handleMobileRemoveQuestion = async (meetingId: string, qId: string) => {
    const r = await fetch(`/api/v1/mentoring/meetings/${meetingId}/questions/${qId}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (r.ok) {
      setNotice('Removed question from meeting.');
      loadMyMentees();
    }
  };

  return (
    <div className="space-y-6" data-testid="staff-my-mentees-page">
      <PageHeader
        title="My Mentees"
        purpose="Review your active and inactive mentees in Admission Serial Number order, inspect their 360-degree academic & wellbeing dossier, send personalized emails with attachments, and manage meeting questions on mobile."
        breadcrumbs={[
          { label: 'Staff Self-Service', href: '/employee-self-service' },
          { label: 'My Mentees' },
        ]}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                handlePrint({
                  kind: 'my_mentees_roster',
                  mentor_id: dashboard?.mentor?.mentor_id,
                })
              }
            >
              Print mentees
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                setEmailPreview(null);
                setEmailSheetOpen(true);
              }}
            >
              Personalized email
            </Button>
          </div>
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

      {/* Active & Inactive Mentees Visibility KPI Summary on Mentor Dashboard */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
          <div className="text-xs text-[#5D676E]">Mentor</div>
          <div className="text-sm font-bold text-[#22272B] truncate">
            {dashboard?.mentor?.mentor_name || dashboard?.actor?.displayName || 'Faculty Mentor'}
          </div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
          <div className="text-xs text-[#5D676E]">Active mentees</div>
          <div className="text-xl font-bold text-[#1F7A4D]">{dashboard?.counts?.active_mentees ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
          <div className="text-xs text-[#5D676E]">Inactive mentees</div>
          <div className="text-xl font-bold text-[#5D676E]">{dashboard?.counts?.inactive_mentees ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
          <div className="text-xs text-[#5D676E]">Meetings conducted</div>
          <div className="text-xl font-bold text-[#1E3A5F]">{dashboard?.counts?.meetings_conducted ?? 0}</div>
        </div>
      </div>

      {/* Tabs: Active Mentees, Inactive Mentees, Faculty App Mobile Meeting Questions */}
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-[#D5DBD7]">
        {[
          { id: 'active', label: `Active Mentees (${activeMentees.length})` },
          { id: 'inactive', label: `Inactive Mentees (${inactiveMentees.length})` },
          { id: 'faculty_app_meetings', label: `Faculty App: Meeting Questions (${meetings.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id as MyMenteesTab)}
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
          Loading My Mentees...
        </div>
      ) : tab === 'faculty_app_meetings' ? (
        /* Faculty App: Add and Remove Meeting Questions in Mobile App Enhancement */
        <div className="space-y-3" data-testid="faculty-app-meeting-questions-panel">
          {meetings.length === 0 ? (
            <EmptyState
              title="No meetings scheduled yet"
              description="Scheduled mentoring meetings appear here for quick mobile question management."
            />
          ) : (
            meetings.map((m) => {
              const attachedIds: string[] = (m.question_ids || []).map(String);
              const attachedQuestions = allQuestions.filter((q) => attachedIds.includes(String(q.id)));
              const unattachedQuestions = allQuestions.filter(
                (q) => q.is_active !== false && !attachedIds.includes(String(q.id))
              );
              return (
                <div key={m.id} className="rounded-lg border border-[#D5DBD7] bg-white p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap justify-between items-start gap-2">
                    <div>
                      <div className="text-sm font-bold text-[#22272B]">{m.agenda}</div>
                      <div className="text-[#5D676E]">{m.held_at_ddmmyyyy}</div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        const res = await fetch(`/api/v1/mentoring/meetings/${m.id}`, {
                          credentials: 'include',
                        });
                        if (res.ok) setActiveMeetingDetail(await res.json());
                      }}
                    >
                      Open full meeting
                    </Button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-semibold text-[#22272B]">
                      Linked Meeting Questions ({attachedQuestions.length})
                    </div>
                    {attachedQuestions.length === 0 ? (
                      <div className="text-[#5D676E]">No questions attached yet.</div>
                    ) : (
                      attachedQuestions.map((q) => (
                        <div
                          key={q.id}
                          className="flex items-center justify-between gap-2 rounded border border-[#D5DBD7] bg-[#F4F6F3] px-2.5 py-1.5"
                        >
                          <span>
                            <Badge variant="info">{q.kind}</Badge> {q.body}
                          </span>
                          <Button
                            variant="quiet"
                            size="sm"
                            onClick={() => handleMobileRemoveQuestion(String(m.id), String(q.id))}
                          >
                            Remove
                          </Button>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <select
                      aria-label={`Add question to ${m.agenda}`}
                      value={mobileAddQByMeeting[m.id] || ''}
                      onChange={(e) =>
                        setMobileAddQByMeeting((prev) => ({ ...prev, [m.id]: e.target.value }))
                      }
                      className="flex-1 min-w-[180px] rounded border border-[#D5DBD7] px-2.5 py-1.5"
                    >
                      <option value="">Add question to meeting...</option>
                      {unattachedQuestions.map((q) => (
                        <option key={q.id} value={q.id}>
                          [{q.kind}] {q.body}
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!mobileAddQByMeeting[m.id]}
                      onClick={() => handleMobileAddQuestion(String(m.id))}
                    >
                      Add question
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search mentees by name, serial no, or admission no..."
              className="rounded border border-[#D5DBD7] px-3 py-1.5 min-w-[240px]"
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={exportMenteesCsv}>
                Export CSV
              </Button>
              {selectedStudentIds.length > 0 && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setEmailPreview(null);
                    setEmailSheetOpen(true);
                  }}
                >
                  Email selected ({selectedStudentIds.length})
                </Button>
              )}
            </div>
          </div>

          {displayedMentees.length === 0 ? (
            <EmptyState
              title={`No ${tab} mentees`}
              description="Mentees assigned to you appear here in Admission Serial Number order."
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[#D5DBD7] bg-white">
              <table className="w-full text-left text-[13px] leading-[18px]">
                <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-xs font-semibold text-[#5D676E]">
                  <tr>
                    <th className="px-3 py-3">
                      <input
                        type="checkbox"
                        aria-label="Select all mentees"
                        checked={
                          displayedMentees.length > 0 &&
                          selectedStudentIds.length === displayedMentees.length
                        }
                        onChange={(e) =>
                          setSelectedStudentIds(
                            e.target.checked
                              ? displayedMentees.map((m) => String(m.student_id))
                              : []
                          )
                        }
                      />
                    </th>
                    <th className="px-3 py-3">Serial No</th>
                    <th className="px-3 py-3">Mentee</th>
                    <th className="px-3 py-3">Program &amp; Class</th>
                    <th className="px-3 py-3">Duration</th>
                    <th className="px-3 py-3">Meetings Attended</th>
                    <th className="px-3 py-3 text-right">Mentee&apos;s Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {displayedMentees.map((m) => (
                    <tr key={m.id} className="hover:bg-[#F4F6F3]/60">
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={selectedStudentIds.includes(String(m.student_id))}
                          onChange={() =>
                            setSelectedStudentIds((prev) =>
                              prev.includes(String(m.student_id))
                                ? prev.filter((x) => x !== String(m.student_id))
                                : [...prev, String(m.student_id)]
                            )
                          }
                        />
                      </td>
                      <td className="px-3 py-3 font-semibold text-[#1E3A5F]">
                        #{m.serial_no ?? '-'}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-[#22272B]">{m.student_name}</div>
                        <div className="text-xs text-[#5D676E]">{m.admission_no}</div>
                      </td>
                      <td className="px-3 py-3">
                        {m.program_code || '-'} • {m.section_name || '-'}
                      </td>
                      <td className="px-3 py-3">
                        {m.from_date_ddmmyyyy} → {m.to_date_ddmmyyyy}
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant="info">
                          {m.attended_meetings_count ?? 0} / {m.meetings_count ?? 0}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setMentee360StudentId(String(m.student_id))}
                        >
                          Mentee&apos;s details (360°)
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Personalized Email Communication with Dynamic Parameters & Attachment SideSheet */}
      <SideSheet
        isOpen={emailSheetOpen}
        onClose={() => setEmailSheetOpen(false)}
        title="Personalized Email Communication — My Mentees"
        subtitle="Merge dynamic student parameters and attach mentoring study files."
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handlePreviewOrSendEmail(true)}
              loading={sendingEmail}
            >
              Preview personalized email
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => handlePreviewOrSendEmail(false)}
              loading={sendingEmail}
            >
              Send email
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-xs" data-testid="mentee-personalized-email-sheet">
          <div>
            <div className="font-semibold mb-1">Insert Dynamic Parameters</div>
            <div className="flex flex-wrap gap-1.5">
              {[
                '{{student_name}}',
                '{{admission_no}}',
                '{{serial_no}}',
                '{{program_name}}',
                '{{section_name}}',
                '{{mentor_name}}',
                '{{date}}',
              ].map((tok) => (
                <button
                  key={tok}
                  type="button"
                  onClick={() => insertEmailToken(tok)}
                  className="rounded border border-[#C3D4E7] bg-[#E6ECF3] px-2 py-1 text-[11px] font-mono text-[#1E3A5F] hover:opacity-90"
                >
                  {tok}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">Subject</label>
            <input
              type="text"
              value={emailForm.subject}
              onChange={(e) => setEmailForm({ ...emailForm, subject: e.target.value })}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Email Body Template</label>
            <textarea
              rows={6}
              value={emailForm.body_template}
              onChange={(e) => setEmailForm({ ...emailForm, body_template: e.target.value })}
              className="w-full rounded border border-[#D5DBD7] p-2.5"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Email Attachment Filename (optional)</label>
            <input
              type="text"
              value={emailForm.attachment_name}
              onChange={(e) => setEmailForm({ ...emailForm, attachment_name: e.target.value })}
              placeholder="e.g. remedial_study_timetable.pdf"
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>

          {emailPreview?.messages?.[0] && (
            <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 space-y-1">
              <div className="font-bold text-[#1E3A5F]">
                Rendered Preview ({emailPreview.messages[0].to_address})
              </div>
              <div className="font-semibold">{emailPreview.messages[0].subject}</div>
              <div className="whitespace-pre-wrap text-[#22272B]">{emailPreview.messages[0].body}</div>
            </div>
          )}
        </div>
      </SideSheet>

      {/* 360-Degree Mentee View Drawer */}
      <Mentee360ViewDrawer
        studentId={mentee360StudentId}
        isOpen={Boolean(mentee360StudentId)}
        onClose={() => setMentee360StudentId(null)}
        onPrintDossier={(sid, kind) => handlePrint({ kind, student_id: sid })}
      />

      {/* Full Meeting Details Drawer */}
      <MeetingDetailsWorkspaceDrawer
        meeting={activeMeetingDetail}
        allStudents={overview?.lookups?.students || []}
        allQuestions={allQuestions}
        isOpen={Boolean(activeMeetingDetail)}
        onClose={() => setActiveMeetingDetail(null)}
        onRefreshMeeting={async (mid) => {
          const r = await fetch(`/api/v1/mentoring/meetings/${mid}`, { credentials: 'include' });
          if (r.ok) setActiveMeetingDetail(await r.json());
          await loadMyMentees();
        }}
        onPrintMeeting={(mid) => handlePrint({ kind: 'meeting_print', meeting_id: mid })}
      />

      {/* Printed PDF Preview */}
      <MentoringPdfPreviewSheet printedDoc={printedDoc} onClose={() => setPrintedDoc(null)} />
    </div>
  );
}
