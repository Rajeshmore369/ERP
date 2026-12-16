'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, Dialog, EmptyState } from '@campus-erp/ui';
import {
  MentoringCsvImportSheet,
  MentoringPdfPreviewSheet,
  MeetingDetailsWorkspaceDrawer,
  Mentee360ViewDrawer,
} from './components/MentoringSharedDrawers';
import {
  MentorsManagementTab,
  RulesOrGuidelinesTab,
  MentoringReportsTab,
  MentoringSettingsTab,
} from './components/MentorsRulesGuidelinesReportsTabs';

type AdminMentoringTab =
  | 'dashboard'
  | 'meetings'
  | 'questions'
  | 'mentors'
  | 'rules'
  | 'guidelines'
  | 'reports'
  | 'setting';

export default function MentoringAdminPage() {
  const [activeTab, setActiveTab] = useState<AdminMentoringTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [overview, setOverview] = useState<any | null>(null);

  // Meetings list & filters
  const [meetings, setMeetings] = useState<any[]>([]);
  const [meetingsTotal, setMeetingsTotal] = useState(0);
  const [meetingsPage, setMeetingsPage] = useState(1);
  const [meetingsTotalPages, setMeetingsTotalPages] = useState(1);
  const [meetingSearch, setMeetingSearch] = useState('');
  const [meetingMentorFilter, setMeetingMentorFilter] = useState('all');
  const [meetingTermFilter, setMeetingTermFilter] = useState('all');
  const [showMeetingCols, setShowMeetingCols] = useState(false);
  const [meetingCols, setMeetingCols] = useState({
    agenda: true,
    mentor: true,
    date: true,
    attendance: true,
    questions: true,
    attachments: true,
  });

  // 3-step Meeting Create/Edit SideSheet ("Manage mentee(s) for Meeting 3")
  const [meetingSheetOpen, setMeetingSheetOpen] = useState(false);
  const [meetingWizardStep, setMeetingWizardStep] = useState<1 | 2 | 3>(1);
  const [meetingForm, setMeetingForm] = useState({
    id: '',
    mentor_id: '',
    agenda: '',
    held_at: '2026-12-16T10:30',
    term_id: '',
    meeting_link: '',
    remarks: '',
    attachment_name: '',
    file_ids: [] as string[],
    question_ids: [] as string[],
    student_ids: [] as string[],
  });

  const [activeMeetingDetail, setActiveMeetingDetail] = useState<any | null>(null);
  const [meetingToDelete, setMeetingToDelete] = useState<any | null>(null);

  // Questions list & filters
  const [questions, setQuestions] = useState<any[]>([]);
  const [qSearch, setQSearch] = useState('');
  const [qKindFilter, setQKindFilter] = useState('all');
  const [qActiveFilter, setQActiveFilter] = useState('all');
  const [questionSheetOpen, setQuestionSheetOpen] = useState(false);
  const [questionForm, setQuestionForm] = useState({
    id: '',
    body: '',
    kind: 'text' as 'text' | 'choice' | 'rating',
    options_text: 'Well Prepared|On Track|Need Extra Practice',
    is_active: true,
  });

  // Shared Drawers
  const [mentee360StudentId, setMentee360StudentId] = useState<string | null>(null);
  const [importEntity, setImportEntity] = useState<
    'assignments' | 'meetings' | 'questions' | 'guidelines' | null
  >(null);
  const [printedDoc, setPrintedDoc] = useState<any | null>(null);

  const notify = useCallback((msg: string, isErr = false) => {
    if (isErr) {
      setError(msg);
      setNotice(null);
    } else {
      setNotice(msg);
      setError(null);
    }
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/v1/mentoring/overview', { credentials: 'include' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.detail || json.message || 'Failed to load Mentoring overview');
      setOverview(json);
    } catch (e: any) {
      setError(e.message || 'Failed to load Mentoring overview');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMeetings = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(meetingsPage),
      limit: '20',
    });
    if (meetingSearch.trim()) params.set('search', meetingSearch.trim());
    if (meetingMentorFilter !== 'all') params.set('mentor_id', meetingMentorFilter);
    if (meetingTermFilter !== 'all') params.set('term_id', meetingTermFilter);

    const res = await fetch(`/api/v1/mentoring/meetings?${params.toString()}`, {
      credentials: 'include',
    });
    if (res.ok) {
      const json = await res.json();
      setMeetings(json.data || []);
      setMeetingsTotal(json.total || 0);
      setMeetingsTotalPages(json.totalPages || 1);
    }
  }, [meetingsPage, meetingSearch, meetingMentorFilter, meetingTermFilter]);

  const loadQuestions = useCallback(async () => {
    const params = new URLSearchParams({ limit: '100' });
    if (qSearch.trim()) params.set('search', qSearch.trim());
    if (qKindFilter !== 'all') params.set('kind', qKindFilter);
    if (qActiveFilter !== 'all') params.set('is_active', qActiveFilter);
    const res = await fetch(`/api/v1/mentoring/questions?${params.toString()}`, {
      credentials: 'include',
    });
    if (res.ok) {
      const json = await res.json();
      setQuestions(json.data || []);
    }
  }, [qSearch, qKindFilter, qActiveFilter]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (activeTab === 'meetings' || activeTab === 'dashboard') {
      loadMeetings();
    }
  }, [activeTab, loadMeetings]);

  useEffect(() => {
    if (activeTab === 'questions') {
      loadQuestions();
    }
  }, [activeTab, loadQuestions]);

  const openMeetingDetail = async (id: string) => {
    const res = await fetch(`/api/v1/mentoring/meetings/${id}`, { credentials: 'include' });
    if (res.ok) {
      setActiveMeetingDetail(await res.json());
    }
  };

  const handleSaveMeeting = async () => {
    if (!meetingForm.agenda.trim()) return;
    let fileIds = [...meetingForm.file_ids];
    if (meetingForm.attachment_name.trim()) {
      const up = await fetch('/api/v1/mentoring/files', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_name: meetingForm.attachment_name.trim(), mime_type: 'application/pdf' }),
      });
      if (up.ok) {
        const uf = await up.json();
        fileIds.push(String(uf.id));
      }
    }

    const payload = {
      mentor_id: meetingForm.mentor_id || undefined,
      agenda: meetingForm.agenda,
      held_at: new Date(meetingForm.held_at).toISOString(),
      term_id: meetingForm.term_id || null,
      meeting_link: meetingForm.meeting_link || null,
      remarks: meetingForm.remarks || null,
      file_ids: fileIds,
      question_ids: meetingForm.question_ids,
      student_ids: meetingForm.student_ids,
    };

    const url = meetingForm.id
      ? `/api/v1/mentoring/meetings/${meetingForm.id}`
      : '/api/v1/mentoring/meetings';
    const res = await fetch(url, {
      method: meetingForm.id ? 'PUT' : 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      notify('Failed to save meeting', true);
      return;
    }

    const saved = await res.json();
    if (meetingForm.id && meetingForm.student_ids.length > 0) {
      await fetch(`/api/v1/mentoring/meetings/${saved.id}/participants`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ add_student_ids: meetingForm.student_ids }),
      });
    }

    setMeetingSheetOpen(false);
    notify(meetingForm.id ? 'Updated mentoring meeting.' : 'Scheduled mentoring meeting.');
    loadMeetings();
    loadOverview();
  };

  const handleDeleteMeeting = async () => {
    if (!meetingToDelete) return;
    const res = await fetch(`/api/v1/mentoring/meetings/${meetingToDelete.id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    setMeetingToDelete(null);
    if (res.ok) {
      notify('Deleted mentoring meeting.');
      loadMeetings();
      loadOverview();
    }
  };

  const handleSaveQuestion = async () => {
    if (!questionForm.body.trim()) return;
    const options =
      questionForm.kind === 'choice'
        ? questionForm.options_text
            .split('|')
            .map((x) => x.trim())
            .filter(Boolean)
        : questionForm.kind === 'rating'
          ? { min: 1, max: 5 }
          : null;

    const url = questionForm.id
      ? `/api/v1/mentoring/questions/${questionForm.id}`
      : '/api/v1/mentoring/questions';
    const res = await fetch(url, {
      method: questionForm.id ? 'PUT' : 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        body: questionForm.body,
        kind: questionForm.kind,
        options,
        is_active: questionForm.is_active,
      }),
    });
    if (res.ok) {
      setQuestionSheetOpen(false);
      notify('Saved mentoring question.');
      loadQuestions();
      loadOverview();
    } else {
      notify('Failed to save question', true);
    }
  };

  const handlePrint = async (payload: Record<string, any>) => {
    const res = await fetch('/api/v1/mentoring/print', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setPrintedDoc(await res.json());
    } else {
      notify('Failed to render PDF print', true);
    }
  };

  const exportCsvEndpoint = async (url: string, filename: string) => {
    const res = await fetch(url, { credentials: 'include' });
    const csv = await res.text();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = link;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(link);
  };

  const kpis = overview?.kpis || {};
  const lookups = overview?.lookups || {};

  return (
    <div className="space-y-6" data-testid="mentoring-admin-page">
      <PageHeader
        title="Mentoring"
        purpose="Mentor-mentee mapping, 360-degree mentee academic & wellbeing view, structured meetings with questionnaires, rules, guidelines, transfers, and reports."
        action={
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => {
              setMeetingWizardStep(1);
              setMeetingForm({
                id: '',
                mentor_id: lookups?.mentors?.[0]?.id || '',
                agenda: '',
                held_at: '2026-12-16T10:30',
                term_id: lookups?.terms?.[0]?.id || '',
                meeting_link: '',
                remarks: '',
                attachment_name: '',
                file_ids: [],
                question_ids: [],
                student_ids: [],
              });
              setMeetingSheetOpen(true);
            }}
          >
            Schedule meeting
          </Button>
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

      {/* Primary Module Tabs */}
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-[#D5DBD7]">
        {(
          [
            { id: 'dashboard', label: 'Dashboard' },
            { id: 'meetings', label: 'Meetings' },
            { id: 'questions', label: 'Questions' },
            { id: 'mentors', label: 'Mentors' },
            { id: 'rules', label: 'Rules' },
            { id: 'guidelines', label: 'Guidelines' },
            { id: 'reports', label: 'Reports' },
            { id: 'setting', label: 'Setting' },
          ] as Array<{ id: AdminMentoringTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            onClick={() => setActiveTab(t.id)}
            className={`px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors ${
              activeTab === t.id
                ? 'border-[#E3A21A] text-[#1E3A5F] bg-white rounded-t'
                : 'border-transparent text-[#5D676E] hover:text-[#22272B]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-10 text-center text-sm text-[#5D676E]">
          Loading Mentoring dashboard...
        </div>
      ) : (
        <>
          {/* 1. DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6" data-testid="mentoring-dashboard-tab">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
                  <div className="text-xs text-[#5D676E]">Active mentors</div>
                  <div className="text-xl font-bold text-[#22272B]">{kpis.active_mentors ?? 0}</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
                  <div className="text-xs text-[#5D676E]">Active mentees</div>
                  <div className="text-xl font-bold text-[#1F7A4D]">{kpis.active_mentees ?? 0}</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
                  <div className="text-xs text-[#5D676E]">Unassigned students</div>
                  <div className="text-xl font-bold text-[#B42318]">{kpis.unassigned_students ?? 0}</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
                  <div className="text-xs text-[#5D676E]">Meetings held</div>
                  <div className="text-xl font-bold text-[#1E3A5F]">{kpis.total_meetings ?? 0}</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
                  <div className="text-xs text-[#5D676E]">Attendance rate</div>
                  <div className="text-xl font-bold text-[#22272B]">{kpis.attendance_rate_pct ?? '0.00'}%</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
                  <div className="text-xs text-[#5D676E]">Pending transfers</div>
                  <div className="text-xl font-bold text-[#8C6207]">{kpis.pending_transfers ?? 0}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 space-y-3">
                  <div className="flex justify-between items-center">
                    <h2 className="text-sm font-bold text-[#22272B]">Recent Mentoring Meetings</h2>
                    <Button variant="quiet" size="sm" onClick={() => setActiveTab('meetings')}>
                      View all meetings
                    </Button>
                  </div>
                  {(overview?.recent_meetings || []).length === 0 ? (
                    <div className="text-xs text-[#5D676E]">No meetings recorded yet.</div>
                  ) : (
                    <div className="space-y-2">
                      {(overview?.recent_meetings || []).map((m: any) => (
                        <div
                          key={m.id}
                          className="rounded border border-[#D5DBD7] p-3 flex flex-wrap justify-between items-center gap-2 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-[#22272B]">{m.agenda}</div>
                            <div className="text-[#5D676E]">
                              {m.held_at_ddmmyyyy} • Mentor: {m.mentor_name}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant="info">
                              {m.attended_count}/{m.participants_count} Present
                            </Badge>
                            <Button variant="secondary" size="sm" onClick={() => openMeetingDetail(String(m.id))}>
                              Details
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 space-y-3">
                  <h2 className="text-sm font-bold text-[#22272B]">Department-wise Mentoring Coverage</h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#D5DBD7] text-[#5D676E]">
                        <tr>
                          <th className="py-2">Department</th>
                          <th className="py-2">Active Mentors</th>
                          <th className="py-2">Active Mentees</th>
                          <th className="py-2">Meetings</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D5DBD7]">
                        {(overview?.department_summary || []).map((d: any) => (
                          <tr key={d.department_id}>
                            <td className="py-2 font-medium text-[#22272B]">
                              {d.department_code} — {d.department_name}
                            </td>
                            <td className="py-2">{d.active_mentors}</td>
                            <td className="py-2">{d.active_mentees}</td>
                            <td className="py-2">{d.meetings_held}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. MEETINGS */}
          {activeTab === 'meetings' && (
            <div className="space-y-4" data-testid="mentoring-meetings-tab">
              <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap gap-2 flex-1">
                  <input
                    type="search"
                    value={meetingSearch}
                    onChange={(e) => {
                      setMeetingsPage(1);
                      setMeetingSearch(e.target.value);
                    }}
                    placeholder="Search meetings, discussions, mentors, mentees..."
                    className="rounded border border-[#D5DBD7] px-3 py-1.5 min-w-[230px]"
                  />
                  <select
                    aria-label="Filter meetings by mentor"
                    value={meetingMentorFilter}
                    onChange={(e) => {
                      setMeetingsPage(1);
                      setMeetingMentorFilter(e.target.value);
                    }}
                    className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
                  >
                    <option value="all">All mentors</option>
                    {(lookups?.mentors || []).map((m: any) => (
                      <option key={m.id} value={m.id}>
                        {m.employee_code} — {m.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter meetings by semester"
                    value={meetingTermFilter}
                    onChange={(e) => {
                      setMeetingsPage(1);
                      setMeetingTermFilter(e.target.value);
                    }}
                    className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
                  >
                    <option value="all">All semesters</option>
                    {(lookups?.terms || []).map((t: any) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowMeetingCols((v) => !v)}
                  >
                    Columns
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setImportEntity('meetings')}
                  >
                    Import CSV
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      exportCsvEndpoint('/api/v1/mentoring/meetings/export', 'mentoring_meetings.csv')
                    }
                  >
                    Export CSV
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setMeetingWizardStep(1);
                      setMeetingForm({
                        id: '',
                        mentor_id: lookups?.mentors?.[0]?.id || '',
                        agenda: '',
                        held_at: '2026-12-16T10:30',
                        term_id: lookups?.terms?.[0]?.id || '',
                        meeting_link: '',
                        remarks: '',
                        attachment_name: '',
                        file_ids: [],
                        question_ids: [],
                        student_ids: [],
                      });
                      setMeetingSheetOpen(true);
                    }}
                  >
                    Add meeting / discussion
                  </Button>
                </div>
              </div>

              {showMeetingCols && (
                <div className="rounded border border-[#D5DBD7] bg-white p-3 flex flex-wrap gap-4 text-xs">
                  {Object.entries(meetingCols).map(([k, v]) => (
                    <label key={k} className="flex items-center gap-1.5 cursor-pointer capitalize">
                      <input
                        type="checkbox"
                        checked={v}
                        onChange={(e) =>
                          setMeetingCols({ ...meetingCols, [k]: e.target.checked })
                        }
                      />
                      {k}
                    </label>
                  ))}
                </div>
              )}

              {meetings.length === 0 ? (
                <EmptyState
                  title="No mentoring meetings found"
                  description="Schedule a new meeting or clear search filters."
                />
              ) : (
                <div className="overflow-x-auto rounded-lg border border-[#D5DBD7] bg-white">
                  <table className="w-full text-left text-[13px] leading-[18px]">
                    <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-xs font-semibold text-[#5D676E]">
                      <tr>
                        {meetingCols.agenda && <th className="px-4 py-3">Agenda &amp; Link</th>}
                        {meetingCols.mentor && <th className="px-4 py-3">Mentor</th>}
                        {meetingCols.date && <th className="px-4 py-3">Held Date</th>}
                        {meetingCols.attendance && <th className="px-4 py-3">Attendance</th>}
                        {meetingCols.questions && <th className="px-4 py-3">Questions</th>}
                        {meetingCols.attachments && <th className="px-4 py-3">Attachments</th>}
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D5DBD7]">
                      {meetings.map((m) => (
                        <tr key={m.id} className="hover:bg-[#F4F6F3]/60">
                          {meetingCols.agenda && (
                            <td className="px-4 py-3">
                              <div className="font-semibold text-[#22272B]">{m.agenda}</div>
                              {m.meeting_link && (
                                <a
                                  href={m.meeting_link}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs text-[#1E3A5F] underline"
                                >
                                  Meeting link
                                </a>
                              )}
                            </td>
                          )}
                          {meetingCols.mentor && (
                            <td className="px-4 py-3">
                              <div>{m.mentor_name}</div>
                              <div className="text-xs text-[#5D676E]">{m.department_name}</div>
                            </td>
                          )}
                          {meetingCols.date && <td className="px-4 py-3">{m.held_at_ddmmyyyy}</td>}
                          {meetingCols.attendance && (
                            <td className="px-4 py-3">
                              <Badge variant="success">{m.attended_count} Present</Badge>{' '}
                              <Badge variant="neutral">{m.absent_count} Absent</Badge>
                            </td>
                          )}
                          {meetingCols.questions && (
                            <td className="px-4 py-3">{m.questions_count ?? 0} linked</td>
                          )}
                          {meetingCols.attachments && (
                            <td className="px-4 py-3">{m.attachments_count ?? 0} file(s)</td>
                          )}
                          <td className="px-4 py-3 text-right space-x-1">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openMeetingDetail(String(m.id))}
                            >
                              View details
                            </Button>
                            <Button
                              variant="quiet"
                              size="sm"
                              onClick={() => {
                                setMeetingWizardStep(1);
                                setMeetingForm({
                                  id: String(m.id),
                                  mentor_id: String(m.mentor_id),
                                  agenda: m.agenda || '',
                                  held_at: m.held_at
                                    ? new Date(m.held_at).toISOString().slice(0, 16)
                                    : '2026-12-16T10:30',
                                  term_id: m.term_id ? String(m.term_id) : '',
                                  meeting_link: m.meeting_link || '',
                                  remarks: m.remarks || '',
                                  attachment_name: '',
                                  file_ids: m.file_ids || [],
                                  question_ids: m.question_ids || [],
                                  student_ids: [],
                                });
                                setMeetingSheetOpen(true);
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="quiet"
                              size="sm"
                              onClick={() => handlePrint({ kind: 'meeting_print', meeting_id: m.id })}
                            >
                              Print
                            </Button>
                            <Button
                              variant="quiet"
                              size="sm"
                              onClick={() => setMeetingToDelete(m)}
                            >
                              Delete
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="px-4 py-2.5 border-t border-[#D5DBD7] bg-[#F4F6F3] flex items-center justify-between text-xs text-[#5D676E]">
                    <span>
                      Showing page {meetingsPage} of {meetingsTotalPages} ({meetingsTotal} meetings)
                    </span>
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={meetingsPage <= 1}
                        onClick={() => setMeetingsPage((p) => Math.max(1, p - 1))}
                      >
                        Previous
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={meetingsPage >= meetingsTotalPages}
                        onClick={() => setMeetingsPage((p) => p + 1)}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. QUESTIONS */}
          {activeTab === 'questions' && (
            <div className="space-y-4" data-testid="mentoring-questions-tab">
              <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="search"
                    value={qSearch}
                    onChange={(e) => setQSearch(e.target.value)}
                    placeholder="Search questionnaire bank..."
                    className="rounded border border-[#D5DBD7] px-3 py-1.5 min-w-[220px]"
                  />
                  <select
                    aria-label="Filter question kind"
                    value={qKindFilter}
                    onChange={(e) => setQKindFilter(e.target.value)}
                    className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
                  >
                    <option value="all">All question kinds</option>
                    <option value="text">Text</option>
                    <option value="choice">Choice</option>
                    <option value="rating">Rating (1-5)</option>
                  </select>
                  <select
                    aria-label="Filter question status"
                    value={qActiveFilter}
                    onChange={(e) => setQActiveFilter(e.target.value)}
                    className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
                  >
                    <option value="all">All statuses</option>
                    <option value="true">Active</option>
                    <option value="false">Inactive</option>
                  </select>
                </div>

                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setImportEntity('questions')}>
                    Import CSV
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      exportCsvEndpoint('/api/v1/mentoring/questions/export', 'mentoring_questions.csv')
                    }
                  >
                    Export CSV
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setQuestionForm({
                        id: '',
                        body: '',
                        kind: 'text',
                        options_text: 'Well Prepared|On Track|Need Extra Practice',
                        is_active: true,
                      });
                      setQuestionSheetOpen(true);
                    }}
                  >
                    Add question
                  </Button>
                </div>
              </div>

              {questions.length === 0 ? (
                <EmptyState
                  title="No mentoring questions configured"
                  description="Add questionnaire prompts to attach to mentoring meetings."
                />
              ) : (
                <div className="overflow-x-auto rounded-lg border border-[#D5DBD7] bg-white">
                  <table className="w-full text-left text-[13px] leading-[18px]">
                    <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-xs font-semibold text-[#5D676E]">
                      <tr>
                        <th className="px-4 py-3">Question Prompt</th>
                        <th className="px-4 py-3">Kind</th>
                        <th className="px-4 py-3">Options / Scale</th>
                        <th className="px-4 py-3">Meetings</th>
                        <th className="px-4 py-3">Responses</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D5DBD7]">
                      {questions.map((q) => (
                        <tr key={q.id}>
                          <td className="px-4 py-3 font-medium text-[#22272B]">{q.body}</td>
                          <td className="px-4 py-3">
                            <Badge variant="info">{q.kind}</Badge>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#5D676E]">
                            {Array.isArray(q.options)
                              ? q.options.join(', ')
                              : q.kind === 'rating'
                                ? '1 to 5 Rating'
                                : 'Free text'}
                          </td>
                          <td className="px-4 py-3">{q.meetings_count ?? 0}</td>
                          <td className="px-4 py-3">{q.responses_count ?? 0}</td>
                          <td className="px-4 py-3">
                            <Badge variant={q.is_active ? 'success' : 'neutral'}>
                              {q.is_active ? 'Active' : 'Inactive'}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right space-x-1">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setQuestionForm({
                                  id: String(q.id),
                                  body: q.body || '',
                                  kind: q.kind || 'text',
                                  options_text: Array.isArray(q.options)
                                    ? q.options.join('|')
                                    : 'Option 1|Option 2',
                                  is_active: Boolean(q.is_active),
                                });
                                setQuestionSheetOpen(true);
                              }}
                            >
                              Edit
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

          {/* 4. MENTORS */}
          {activeTab === 'mentors' && (
            <MentorsManagementTab
              lookups={lookups}
              onOpenMentee360={(sid) => setMentee360StudentId(sid)}
              onOpenImport={() => setImportEntity('assignments')}
              onNotify={notify}
            />
          )}

          {/* 5. RULES */}
          {activeTab === 'rules' && <RulesOrGuidelinesTab kind="rule" onNotify={notify} />}

          {/* 6. GUIDELINES */}
          {activeTab === 'guidelines' && (
            <RulesOrGuidelinesTab
              kind="guideline"
              onOpenImport={() => setImportEntity('guidelines')}
              onNotify={notify}
            />
          )}

          {/* 7. REPORTS */}
          {activeTab === 'reports' && (
            <MentoringReportsTab
              lookups={lookups}
              onOpenMentee360={(sid) => setMentee360StudentId(sid)}
              onPrintReport={(rc, filters) => handlePrint({ kind: rc, filters })}
            />
          )}

          {/* 8. SETTING */}
          {activeTab === 'setting' && (
            <MentoringSettingsTab
              initialSettings={overview?.settings}
              onSaved={(msg) => {
                notify(msg);
                loadOverview();
              }}
              onTestPrint={() => handlePrint({ kind: 'meetings_report', filters: {} })}
            />
          )}
        </>
      )}

      {/* 3-Step Add / Edit Meeting SideSheet ("Manage mentee(s) for Meeting 3") */}
      <SideSheet
        isOpen={meetingSheetOpen}
        onClose={() => setMeetingSheetOpen(false)}
        title={meetingForm.id ? 'Edit Meeting / Discussion' : 'Add Meeting / Discussion'}
        subtitle={`Step ${meetingWizardStep} of 3 — ${
          meetingWizardStep === 1
            ? 'Agenda, Date & Online Link'
            : meetingWizardStep === 2
              ? 'Questions & Attachments'
              : 'Manage Mentee(s) for Meeting'
        }`}
        footer={
          <div className="flex justify-between gap-2">
            <div>
              {meetingWizardStep > 1 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setMeetingWizardStep((s) => (s - 1) as 1 | 2 | 3)}
                >
                  Back
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setMeetingSheetOpen(false)}>
                Cancel
              </Button>
              {meetingWizardStep < 3 ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setMeetingWizardStep((s) => (s + 1) as 1 | 2 | 3)}
                  disabled={!meetingForm.agenda.trim()}
                >
                  Next step
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleSaveMeeting}
                  disabled={!meetingForm.agenda.trim()}
                >
                  Save meeting
                </Button>
              )}
            </div>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {/* Step switcher pills */}
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { step: 1, label: '1. Details & Link' },
              { step: 2, label: '2. Questions & Files' },
              { step: 3, label: '3. Manage Mentees' },
            ].map((st) => (
              <button
                key={st.step}
                type="button"
                onClick={() => setMeetingWizardStep(st.step as 1 | 2 | 3)}
                className={`py-1.5 px-2 rounded font-semibold border ${
                  meetingWizardStep === st.step
                    ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                    : 'bg-[#F4F6F3] text-[#5D676E] border-[#D5DBD7]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {meetingWizardStep === 1 && (
            <div className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Faculty Mentor</label>
                <select
                  value={meetingForm.mentor_id}
                  onChange={(e) => setMeetingForm({ ...meetingForm, mentor_id: e.target.value })}
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
                >
                  {(lookups?.mentors || []).map((m: any) => (
                    <option key={m.id} value={m.id}>
                      {m.employee_code} — {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Meeting / Discussion Agenda</label>
                <input
                  type="text"
                  value={meetingForm.agenda}
                  onChange={(e) => setMeetingForm({ ...meetingForm, agenda: e.target.value })}
                  placeholder="e.g. Mid-Semester Progress & Attendance Review"
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    value={meetingForm.held_at}
                    onChange={(e) => setMeetingForm({ ...meetingForm, held_at: e.target.value })}
                    className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Semester</label>
                  <select
                    value={meetingForm.term_id}
                    onChange={(e) => setMeetingForm({ ...meetingForm, term_id: e.target.value })}
                    className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
                  >
                    <option value="">General</option>
                    {(lookups?.terms || []).map((t: any) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Online Meeting Link (optional)</label>
                <input
                  type="url"
                  value={meetingForm.meeting_link}
                  onChange={(e) => setMeetingForm({ ...meetingForm, meeting_link: e.target.value })}
                  placeholder="https://meet.campus-erp.edu.in/..."
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Discussion Remarks</label>
                <textarea
                  rows={3}
                  value={meetingForm.remarks}
                  onChange={(e) => setMeetingForm({ ...meetingForm, remarks: e.target.value })}
                  className="w-full rounded border border-[#D5DBD7] p-2"
                />
              </div>
            </div>
          )}

          {meetingWizardStep === 2 && (
            <div className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Attach File Name (optional)</label>
                <input
                  type="text"
                  value={meetingForm.attachment_name}
                  onChange={(e) =>
                    setMeetingForm({ ...meetingForm, attachment_name: e.target.value })
                  }
                  placeholder="e.g. mentoring_agenda_handout.pdf"
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
                />
              </div>
              <div>
                <div className="font-semibold mb-1">Select Questionnaire Prompts for Meeting</div>
                <div className="max-h-64 overflow-y-auto rounded border border-[#D5DBD7] divide-y divide-[#D5DBD7]">
                  {(lookups?.questions || [])
                    .filter((q: any) => q.is_active !== false)
                    .map((q: any) => (
                      <label
                        key={q.id}
                        className="flex items-start gap-2 px-3 py-2 cursor-pointer hover:bg-[#F4F6F3]"
                      >
                        <input
                          type="checkbox"
                          checked={meetingForm.question_ids.includes(String(q.id))}
                          onChange={() =>
                            setMeetingForm((prev) => ({
                              ...prev,
                              question_ids: prev.question_ids.includes(String(q.id))
                                ? prev.question_ids.filter((x) => x !== String(q.id))
                                : [...prev.question_ids, String(q.id)],
                            }))
                          }
                        />
                        <span>
                          <Badge variant="info">{q.kind}</Badge> {q.body}
                        </span>
                      </label>
                    ))}
                </div>
              </div>
            </div>
          )}

          {meetingWizardStep === 3 && (
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="font-semibold">
                  Manage mentee(s) for Meeting (Admission Serial Number order)
                </span>
                <Button
                  variant="quiet"
                  size="sm"
                  onClick={() => {
                    const mentorMentees = (lookups?.students || [])
                      .filter((s: any) => String(s.current_mentor_id) === String(meetingForm.mentor_id))
                      .map((s: any) => String(s.id));
                    setMeetingForm((prev) => ({
                      ...prev,
                      student_ids:
                        mentorMentees.length > 0
                          ? mentorMentees
                          : (lookups?.students || []).map((s: any) => String(s.id)),
                    }));
                  }}
                >
                  Select mentor&apos;s active mentees
                </Button>
              </div>
              <div className="max-h-72 overflow-y-auto rounded border border-[#D5DBD7] divide-y divide-[#D5DBD7]">
                {(lookups?.students || []).map((s: any) => (
                  <label
                    key={s.id}
                    className="flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-[#F4F6F3]"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={meetingForm.student_ids.includes(String(s.id))}
                        onChange={() =>
                          setMeetingForm((prev) => ({
                            ...prev,
                            student_ids: prev.student_ids.includes(String(s.id))
                              ? prev.student_ids.filter((x) => x !== String(s.id))
                              : [...prev.student_ids, String(s.id)],
                          }))
                        }
                      />
                      <span>
                        <strong>#{s.serial_no ?? '-'}</strong> • {s.name} ({s.admission_no})
                      </span>
                    </span>
                    <span className="text-[11px] text-[#5D676E]">{s.section_name || '-'}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      </SideSheet>

      {/* Add / Edit Question SideSheet */}
      <SideSheet
        isOpen={questionSheetOpen}
        onClose={() => setQuestionSheetOpen(false)}
        title={questionForm.id ? 'Edit Question' : 'Add Question'}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setQuestionSheetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSaveQuestion}
              disabled={!questionForm.body.trim()}
            >
              Save question
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Question Prompt</label>
            <textarea
              rows={3}
              value={questionForm.body}
              onChange={(e) => setQuestionForm({ ...questionForm, body: e.target.value })}
              className="w-full rounded border border-[#D5DBD7] p-2.5"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Response Kind</label>
            <select
              value={questionForm.kind}
              onChange={(e) => setQuestionForm({ ...questionForm, kind: e.target.value as any })}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            >
              <option value="text">Free Text</option>
              <option value="choice">Multiple Choice</option>
              <option value="rating">1 to 5 Rating</option>
            </select>
          </div>
          {questionForm.kind === 'choice' && (
            <div>
              <label className="block font-semibold mb-1">Choice Options (separated by |)</label>
              <input
                type="text"
                value={questionForm.options_text}
                onChange={(e) => setQuestionForm({ ...questionForm, options_text: e.target.value })}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
              />
            </div>
          )}
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={questionForm.is_active}
              onChange={(e) => setQuestionForm({ ...questionForm, is_active: e.target.checked })}
            />
            <span>Question is active</span>
          </label>
        </div>
      </SideSheet>

      {/* Delete Meeting Confirmation Dialog */}
      <Dialog
        isOpen={Boolean(meetingToDelete)}
        onClose={() => setMeetingToDelete(null)}
        title="Delete mentoring meeting?"
        description={`This permanently deletes "${meetingToDelete?.agenda || ''}" and its participant attendance and questionnaire responses.`}
        confirmLabel="Delete meeting"
        variant="danger"
        onConfirm={handleDeleteMeeting}
      />

      {/* Meeting Details Workspace Drawer */}
      <MeetingDetailsWorkspaceDrawer
        meeting={activeMeetingDetail}
        allStudents={lookups?.students || []}
        allQuestions={lookups?.questions || []}
        isOpen={Boolean(activeMeetingDetail)}
        onClose={() => setActiveMeetingDetail(null)}
        onRefreshMeeting={async (mid) => {
          await openMeetingDetail(mid);
          await loadMeetings();
        }}
        onPrintMeeting={async (mid, sid) =>
          handlePrint({ kind: 'meeting_print', meeting_id: mid, student_id: sid })
        }
      />

      {/* 360-Degree Mentee View Drawer */}
      <Mentee360ViewDrawer
        studentId={mentee360StudentId}
        isOpen={Boolean(mentee360StudentId)}
        onClose={() => setMentee360StudentId(null)}
        onPrintDossier={(sid, kind) => handlePrint({ kind, student_id: sid })}
      />

      {/* CSV Import SideSheet */}
      <MentoringCsvImportSheet
        entity={importEntity}
        isOpen={Boolean(importEntity)}
        onClose={() => setImportEntity(null)}
        onImported={() => {
          loadOverview();
          loadMeetings();
          loadQuestions();
        }}
      />

      {/* Printed PDF Preview SideSheet */}
      <MentoringPdfPreviewSheet printedDoc={printedDoc} onClose={() => setPrintedDoc(null)} />
    </div>
  );
}
