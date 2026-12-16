'use client';

import React, { useState, useEffect } from 'react';
import { Button, Badge, SideSheet, EmptyState } from '@campus-erp/ui';

export function formatDdMmYyyy(val?: string | null): string {
  if (!val) return '-';
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

// =========================================================================
// 1. CSV IMPORT & VALIDATION ERROR REPORT SIDE SHEET
// =========================================================================

export function MentoringCsvImportSheet({
  entity,
  isOpen,
  onClose,
  onImported,
}: {
  entity: 'assignments' | 'meetings' | 'questions' | 'guidelines' | null;
  isOpen: boolean;
  onClose: () => void;
  onImported: () => void;
}) {
  const [csvText, setCsvText] = useState('');
  const [mode, setMode] = useState<'insert' | 'upsert'>('upsert');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setCsvText('');
    setResult(null);
    setErr(null);
  }, [entity, isOpen]);

  if (!entity) return null;

  const downloadTemplate = async () => {
    const res = await fetch(`/api/v1/mentoring/${entity}/import/template`, { credentials: 'include' });
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mentoring_${entity}_template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadErrors = async (jobId: string) => {
    const res = await fetch(`/api/v1/mentoring/import-jobs/${jobId}/errors`, { credentials: 'include' });
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mentoring_import_errors_${jobId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runImport = async () => {
    try {
      setBusy(true);
      setErr(null);
      const res = await fetch(`/api/v1/mentoring/${entity}/import`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv: csvText, mode }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.detail || json.message || 'Import failed');
      setResult(json);
      onImported();
    } catch (e: any) {
      setErr(e.message || 'Import failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title={`Import ${entity}`}
      subtitle="Download the CSV template, paste or upload rows, and download row-level validation errors if any."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" size="sm" onClick={runImport} loading={busy} disabled={!csvText.trim()}>
            Import CSV
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={downloadTemplate}>
            Download CSV template
          </Button>
          <select
            aria-label="Import mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as 'insert' | 'upsert')}
            className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs text-[#22272B]"
          >
            <option value="upsert">Upsert (update existing or insert)</option>
            <option value="insert">Insert only</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#22272B] mb-1">
            Upload CSV file or paste CSV rows below
          </label>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              f.text().then((txt) => setCsvText(txt));
            }}
            className="block w-full text-xs text-[#5D676E] mb-2"
          />
          <textarea
            rows={8}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="Paste CSV with header row..."
            className="w-full rounded border border-[#D5DBD7] p-2.5 text-xs font-mono text-[#22272B]"
          />
        </div>

        {err && (
          <div role="alert" className="rounded border border-[#F7BCB6] bg-[#FCE9E7] p-2.5 text-xs text-[#B42318]">
            {err}
          </div>
        )}

        {result && (
          <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 space-y-2 text-xs">
            <div className="font-semibold text-[#22272B]">
              Job #{result.job_id}: {result.ok_rows} imported, {result.error_rows} errors (of {result.total_rows} rows)
            </div>
            {result.error_rows > 0 && (
              <Button type="button" variant="secondary" size="sm" onClick={() => downloadErrors(result.job_id)}>
                Download error file
              </Button>
            )}
          </div>
        )}
      </div>
    </SideSheet>
  );
}

// =========================================================================
// 2. PRINTED PDF PREVIEW SIDE SHEET
// =========================================================================

export function MentoringPdfPreviewSheet({
  printedDoc,
  onClose,
}: {
  printedDoc: any | null;
  onClose: () => void;
}) {
  if (!printedDoc) return null;

  const downloadPdf = () => {
    if (!printedDoc.pdf_base64) return;
    const bin = atob(printedDoc.pdf_base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = printedDoc.file_name || 'mentoring_document.pdf';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <SideSheet
      isOpen={Boolean(printedDoc)}
      onClose={onClose}
      title={printedDoc.report_title || 'Printed Mentoring PDF'}
      subtitle={`Rendered via editable document_template (${printedDoc.byte_length || 0} bytes)`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" size="sm" onClick={downloadPdf}>
            Download PDF
          </Button>
        </div>
      }
    >
      <div
        data-testid="mentoring-pdf-preview-sheet"
        className="rounded border border-[#D5DBD7] bg-white p-4 text-xs overflow-x-auto"
        dangerouslySetInnerHTML={{ __html: printedDoc.rendered_html || '' }}
      />
    </SideSheet>
  );
}

// =========================================================================
// 3. MEETING DETAILS, ROSTER (STEP 3), ATTENDANCE, QUESTIONS & RESPONSES
// =========================================================================

export function MeetingDetailsWorkspaceDrawer({
  meeting,
  allStudents,
  allQuestions,
  isOpen,
  onClose,
  onRefreshMeeting,
  onPrintMeeting,
}: {
  meeting: any | null;
  allStudents: any[];
  allQuestions: any[];
  isOpen: boolean;
  onClose: () => void;
  onRefreshMeeting: (meetingId: string) => Promise<void>;
  onPrintMeeting?: (meetingId: string, studentId?: string) => Promise<void>;
}) {
  const [subTab, setSubTab] = useState<'details' | 'mentees' | 'questions'>('details');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [addStudentId, setAddStudentId] = useState('');
  const [selectedQuestionId, setSelectedQuestionId] = useState('');
  const [bulkQuestionId, setBulkQuestionId] = useState('');
  const [bulkResponseText, setBulkResponseText] = useState('');
  const [bulkMentorReplyText, setBulkMentorReplyText] = useState('');
  const [newAttachmentName, setNewAttachmentName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (meeting?.questions?.[0]?.id) {
      setBulkQuestionId(String(meeting.questions[0].id));
    }
    setSelectedStudentIds([]);
    setMsg(null);
  }, [meeting?.id]);

  if (!meeting) return null;

  const participants: any[] = meeting.participants || [];
  const questions: any[] = meeting.questions || [];
  const responses: any[] = meeting.responses || [];
  const participantIds = new Set(participants.map((p) => String(p.student_id)));
  const attachedQIds = new Set(questions.map((q) => String(q.id)));

  const toggleSelectMentee = (sid: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(sid) ? prev.filter((x) => x !== sid) : [...prev, sid]
    );
  };

  const handleAddMentee = async () => {
    if (!addStudentId) return;
    setBusy(true);
    await fetch(`/api/v1/mentoring/meetings/${meeting.id}/participants`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ add_student_ids: [addStudentId] }),
    });
    setAddStudentId('');
    await onRefreshMeeting(meeting.id);
    setBusy(false);
    setMsg('Mentee added to meeting.');
  };

  const handleRemoveSelectedMentees = async (idsToRemove: string[]) => {
    if (idsToRemove.length === 0) return;
    setBusy(true);
    await fetch(`/api/v1/mentoring/meetings/${meeting.id}/participants`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ remove_student_ids: idsToRemove }),
    });
    setSelectedStudentIds((prev) => prev.filter((id) => !idsToRemove.includes(id)));
    await onRefreshMeeting(meeting.id);
    setBusy(false);
    setMsg('Removed selected mentee(s) from meeting.');
  };

  const handleToggleAttendance = async (studentId: string, attended: boolean, feedback?: string | null) => {
    setBusy(true);
    await fetch(`/api/v1/mentoring/meetings/${meeting.id}/participants`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        updates: [{ student_id: studentId, attended, mentee_feedback: feedback }],
      }),
    });
    await onRefreshMeeting(meeting.id);
    setBusy(false);
  };

  const handleAddQuestionToMeeting = async (qId: string) => {
    if (!qId) return;
    setBusy(true);
    await fetch(`/api/v1/mentoring/meetings/${meeting.id}/questions`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question_id: qId }),
    });
    setSelectedQuestionId('');
    await onRefreshMeeting(meeting.id);
    setBusy(false);
    setMsg('Question linked to meeting.');
  };

  const handleRemoveQuestionFromMeeting = async (qId: string) => {
    setBusy(true);
    await fetch(`/api/v1/mentoring/meetings/${meeting.id}/questions/${qId}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    await onRefreshMeeting(meeting.id);
    setBusy(false);
    setMsg('Question removed from meeting.');
  };

  const handleBulkSaveSelectedResponses = async () => {
    const targets = selectedStudentIds.length > 0 ? selectedStudentIds : participants.map((p) => String(p.student_id));
    if (targets.length === 0 || !bulkQuestionId) return;
    setBusy(true);
    await fetch(`/api/v1/mentoring/meetings/${meeting.id}/responses/bulk`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_ids: targets,
        items: [
          {
            question_id: bulkQuestionId,
            ...(bulkResponseText.trim() ? { response: bulkResponseText } : {}),
            ...(bulkMentorReplyText.trim() ? { mentor_reply: bulkMentorReplyText } : {}),
          },
        ],
      }),
    });
    setBulkResponseText('');
    setBulkMentorReplyText('');
    await onRefreshMeeting(meeting.id);
    setBusy(false);
    setMsg(`Updated questionnaire response / multi-line mentor reply for ${targets.length} mentee(s).`);
  };

  const handleUploadMeetingAttachment = async () => {
    if (!newAttachmentName.trim()) return;
    setBusy(true);
    const up = await fetch('/api/v1/mentoring/files', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file_name: newAttachmentName.trim(), mime_type: 'application/pdf' }),
    });
    if (up.ok) {
      const file = await up.json();
      const nextIds = [...(meeting.file_ids || []), file.id];
      await fetch(`/api/v1/mentoring/meetings/${meeting.id}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_ids: nextIds }),
      });
      setNewAttachmentName('');
      await onRefreshMeeting(meeting.id);
      setMsg('Attachment uploaded and linked to meeting.');
    }
    setBusy(false);
  };

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title={meeting.agenda}
      subtitle={`Held on ${meeting.held_at_ddmmyyyy || formatDdMmYyyy(meeting.held_at)} • Mentor: ${meeting.mentor_name || '-'}`}
      footer={
        <div className="flex flex-wrap justify-between items-center gap-2">
          {onPrintMeeting && (
            <Button variant="secondary" size="sm" onClick={() => onPrintMeeting(meeting.id)}>
              Print meeting record
            </Button>
          )}
          <Button variant="primary" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <div className="space-y-4" data-testid="mentoring-meeting-details-drawer">
        {msg && (
          <div className="rounded border border-[#B7DFC9] bg-[#E5F3EB] p-2 text-xs text-[#1F7A4D]">
            {msg}
          </div>
        )}

        <div role="tablist" className="flex flex-wrap gap-1 border-b border-[#D5DBD7]">
          {[
            { id: 'details', label: 'Details & Attachments' },
            { id: 'mentees', label: `Manage Mentees (${participants.length})` },
            { id: 'questions', label: `Questions & Responses (${questions.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={subTab === t.id}
              onClick={() => setSubTab(t.id as any)}
              className={`px-3 py-2 text-xs font-semibold border-b-2 ${
                subTab === t.id
                  ? 'border-[#E3A21A] text-[#1E3A5F]'
                  : 'border-transparent text-[#5D676E]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {subTab === 'details' && (
          <div className="space-y-4 text-xs">
            <div className="rounded-lg border border-[#D5DBD7] bg-[#F4F6F3] p-3 space-y-1.5">
              <div>
                <span className="font-semibold text-[#22272B]">Date &amp; Time:</span>{' '}
                {meeting.held_at_ist || meeting.held_at_ddmmyyyy}
              </div>
              <div>
                <span className="font-semibold text-[#22272B]">Semester:</span>{' '}
                {meeting.term_name || 'General'}
              </div>
              <div>
                <span className="font-semibold text-[#22272B]">Attendance Summary:</span>{' '}
                <Badge variant="success">{meeting.attended_count ?? 0} Present</Badge>{' '}
                <Badge variant="danger">{meeting.absent_count ?? 0} Absent</Badge>
              </div>
              {meeting.meeting_link && (
                <div className="pt-1">
                  <a
                    href={meeting.meeting_link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded bg-[#1E3A5F] px-3 py-1.5 text-white font-semibold hover:opacity-95"
                  >
                    Join meeting link
                  </a>
                </div>
              )}
            </div>

            <div>
              <div className="font-semibold text-[#22272B] mb-1">Discussion Remarks</div>
              <div className="rounded border border-[#D5DBD7] bg-white p-2.5 whitespace-pre-wrap text-[#22272B]">
                {meeting.remarks || 'No remarks recorded yet.'}
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-[#22272B]">Attachments ({meeting.attachments?.length || 0})</div>
              {(meeting.attachments || []).length === 0 ? (
                <div className="text-[#5D676E]">No files attached to this meeting.</div>
              ) : (
                <ul className="space-y-1">
                  {meeting.attachments.map((f: any) => (
                    <li
                      key={f.id}
                      className="flex items-center justify-between rounded border border-[#D5DBD7] bg-white px-3 py-1.5"
                    >
                      <span className="font-medium text-[#22272B]">{f.file_name}</span>
                      <a
                        href={f.download_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#1E3A5F] font-semibold underline"
                      >
                        View attachment
                      </a>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newAttachmentName}
                  onChange={(e) => setNewAttachmentName(e.target.value)}
                  placeholder="Attachment filename (e.g. session_notes.pdf)"
                  className="flex-1 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleUploadMeetingAttachment}
                  disabled={busy || !newAttachmentName.trim()}
                >
                  Attach file
                </Button>
              </div>
            </div>
          </div>
        )}

        {subTab === 'mentees' && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap gap-2 items-center">
              <select
                aria-label="Add mentee to meeting"
                value={addStudentId}
                onChange={(e) => setAddStudentId(e.target.value)}
                className="flex-1 min-w-[180px] rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
              >
                <option value="">Select student (ordered by Serial No)...</option>
                {allStudents
                  .filter((s) => !participantIds.has(String(s.id)))
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      #{s.serial_no ?? '-'} • {s.admission_no} — {s.name}
                    </option>
                  ))}
              </select>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleAddMentee}
                disabled={busy || !addStudentId}
              >
                Add mentee
              </Button>
              {selectedStudentIds.length > 0 && (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => handleRemoveSelectedMentees(selectedStudentIds)}
                  disabled={busy}
                >
                  Remove selected ({selectedStudentIds.length})
                </Button>
              )}
            </div>

            {participants.length === 0 ? (
              <EmptyState
                title="No mentees in this meeting"
                description="Select a student above to add mentees to this mentoring meeting."
              />
            ) : (
              <div className="space-y-2">
                {participants.map((p) => (
                  <div
                    key={p.student_id}
                    className="rounded border border-[#D5DBD7] bg-white p-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedStudentIds.includes(String(p.student_id))}
                        onChange={() => toggleSelectMentee(String(p.student_id))}
                      />
                      <div>
                        <div className="font-semibold text-[#22272B]">
                          #{p.serial_no ?? '-'} • {p.student_name}{' '}
                          <span className="text-[#5D676E]">({p.admission_no})</span>
                        </div>
                        {p.mentee_feedback && (
                          <div className="text-[11px] text-[#5D676E]">Feedback: {p.mentee_feedback}</div>
                        )}
                      </div>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={p.attended ? 'success' : 'danger'}>
                        {p.attended ? 'Present' : 'Absent'}
                      </Badge>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleToggleAttendance(String(p.student_id), !p.attended)}
                        disabled={busy}
                      >
                        Mark {p.attended ? 'absent' : 'present'}
                      </Button>
                      <Button
                        type="button"
                        variant="quiet"
                        size="sm"
                        onClick={() => handleRemoveSelectedMentees([String(p.student_id)])}
                        disabled={busy}
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {subTab === 'questions' && (
          <div className="space-y-4 text-xs">
            {/* Add / Remove Questions (Web & Mobile Faculty App Enhancement) */}
            <div className="rounded-lg border border-[#D5DBD7] bg-[#F4F6F3] p-3 space-y-2">
              <div className="font-semibold text-[#22272B]">
                Add or remove meeting questions
              </div>
              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Select question to add"
                  value={selectedQuestionId}
                  onChange={(e) => setSelectedQuestionId(e.target.value)}
                  className="flex-1 min-w-[180px] rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">Choose active question...</option>
                  {allQuestions
                    .filter((q) => q.is_active !== false && !attachedQIds.has(String(q.id)))
                    .map((q) => (
                      <option key={q.id} value={q.id}>
                        [{q.kind}] {q.body}
                      </option>
                    ))}
                </select>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => handleAddQuestionToMeeting(selectedQuestionId)}
                  disabled={busy || !selectedQuestionId}
                >
                  Add question
                </Button>
              </div>

              {questions.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {questions.map((q) => (
                    <div
                      key={q.id}
                      className="flex items-center justify-between gap-2 rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5"
                    >
                      <div>
                        <Badge variant="info">{q.kind}</Badge>{' '}
                        <span className="font-medium text-[#22272B]">{q.body}</span>
                      </div>
                      <Button
                        type="button"
                        variant="quiet"
                        size="sm"
                        onClick={() => handleRemoveQuestionFromMeeting(String(q.id))}
                        disabled={busy}
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Update Response for selected mentees */}
            {questions.length > 0 && participants.length > 0 && (
              <div className="rounded-lg border border-[#D5DBD7] bg-white p-3 space-y-2.5">
                <div className="font-semibold text-[#22272B]">
                  Update response &amp; multi-line mentor reply for selected mentees (
                  {selectedStudentIds.length > 0
                    ? `${selectedStudentIds.length} selected`
                    : `all ${participants.length} participants`}
                  )
                </div>
                <select
                  aria-label="Target question for response update"
                  value={bulkQuestionId}
                  onChange={(e) => setBulkQuestionId(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
                >
                  {questions.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.body}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={bulkResponseText}
                  onChange={(e) => setBulkResponseText(e.target.value)}
                  placeholder="Mentee response (leave blank to keep existing student response)"
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
                />
                <textarea
                  rows={3}
                  value={bulkMentorReplyText}
                  onChange={(e) => setBulkMentorReplyText(e.target.value)}
                  placeholder="Multi-line mentor reply / action plan (supports multiple lines for print)"
                  className="w-full rounded border border-[#D5DBD7] p-2 text-xs"
                />
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleBulkSaveSelectedResponses}
                  disabled={busy || (!bulkResponseText.trim() && !bulkMentorReplyText.trim())}
                >
                  Save response for selected mentees
                </Button>
              </div>
            )}

            {/* Existing Questionnaire Responses */}
            <div className="space-y-2">
              <div className="font-semibold text-[#22272B]">Recorded Responses ({responses.length})</div>
              {responses.length === 0 ? (
                <div className="text-[#5D676E]">No questionnaire responses submitted yet.</div>
              ) : (
                responses.map((r, idx) => (
                  <div
                    key={`${r.student_id}-${r.question_id}-${idx}`}
                    className="rounded border border-[#D5DBD7] bg-white p-2.5 space-y-1"
                  >
                    <div className="font-semibold text-[#1E3A5F]">
                      {r.student_name} ({r.admission_no}) — {r.question_body}
                    </div>
                    <div>
                      <span className="font-semibold">Mentee Response:</span> {r.response || '-'}
                    </div>
                    {r.mentor_reply && (
                      <div className="rounded bg-[#F4F6F3] p-2 whitespace-pre-wrap text-[#22272B]">
                        <span className="font-semibold">Mentor Reply:</span>
                        {'\n'}
                        {r.mentor_reply}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </SideSheet>
  );
}

// =========================================================================
// 4. 360-DEGREE MENTEE VIEW DRAWER (RESPECTS EVERY MODULE SWITCH)
// =========================================================================

type Mentee360Tab =
  | 'profile'
  | 'interview'
  | 'consent'
  | 'mentoring'
  | 'previous_mentors'
  | 'attendance'
  | 'exam'
  | 'results'
  | 'assignments'
  | 'library'
  | 'lms'
  | 'events'
  | 'feedback'
  | 'fees';

export function Mentee360ViewDrawer({
  studentId,
  isOpen,
  onClose,
  onPrintDossier,
}: {
  studentId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onPrintDossier?: (studentId: string, kind: 'mentee_360_dossier' | 'consent_declaration') => void;
}) {
  const [tab, setTab] = useState<Mentee360Tab>('profile');
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !studentId) return;
    setLoading(true);
    setErr(null);
    fetch(`/api/v1/mentoring/mentees/${studentId}/360`, { credentials: 'include' })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.detail || j.message || 'Failed to load 360° mentee view');
        setData(j);
      })
      .catch((e) => setErr(e.message || 'Failed to load 360° mentee view'))
      .finally(() => setLoading(false));
  }, [isOpen, studentId]);

  const renderSwitchRespectingSection = (section: any, renderEnabled: (d: any) => React.ReactNode) => {
    if (!section) return null;
    if (!section.enabled) {
      return (
        <div
          data-testid={`module-disabled-${section.module_code}`}
          className="rounded-lg border border-[#EED7A2] bg-[#FBF1DA] p-4 text-xs text-[#8C6207] space-y-1"
        >
          <div className="font-bold">Module switched off ({section.code || 'MODULE_DISABLED'})</div>
          <div>{section.message || `Module '${section.module_code}' is disabled for this college.`}</div>
        </div>
      );
    }
    return renderEnabled(section.data);
  };

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title={data?.profile ? `${data.profile.full_name} — 360° Mentee View` : '360° Mentee View'}
      subtitle={
        data?.profile
          ? `Serial #${data.profile.serial_no ?? '-'} • ${data.profile.admission_no} • ${data.profile.program_code || '-'} (${data.profile.section_name || '-'})`
          : 'Holistic academic, financial, library, LMS, events, and wellbeing profile'
      }
      footer={
        <div className="flex flex-wrap justify-between gap-2">
          <div className="flex gap-2">
            {studentId && onPrintDossier && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onPrintDossier(studentId, 'mentee_360_dossier')}
                >
                  Print 360° dossier
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onPrintDossier(studentId, 'consent_declaration')}
                >
                  Print consent form
                </Button>
              </>
            )}
          </div>
          <Button variant="primary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      <div className="space-y-4 text-xs" data-testid="mentee-360-view-drawer">
        {loading && <div className="p-6 text-center text-[#5D676E]">Loading 360° mentee profile...</div>}
        {err && (
          <div role="alert" className="rounded border border-[#F7BCB6] bg-[#FCE9E7] p-3 text-[#B42318]">
            {err}
          </div>
        )}

        {!loading && data && (
          <>
            <div role="tablist" className="flex flex-wrap gap-1 border-b border-[#D5DBD7] pb-1">
              {(
                [
                  { id: 'profile', label: 'Profile Details' },
                  { id: 'interview', label: 'Interview Details' },
                  { id: 'consent', label: 'Consent / Declaration' },
                  { id: 'mentoring', label: 'Mentoring' },
                  { id: 'previous_mentors', label: 'Previous Mentors' },
                  { id: 'attendance', label: 'Attendance' },
                  { id: 'exam', label: 'Exam' },
                  { id: 'results', label: 'Result Analysis' },
                  { id: 'assignments', label: 'Assignment' },
                  { id: 'library', label: 'Library' },
                  { id: 'lms', label: 'LMS' },
                  { id: 'events', label: 'Institute Events' },
                  { id: 'feedback', label: 'Feedback' },
                  { id: 'fees', label: 'Fees' },
                ] as Array<{ id: Mentee360Tab; label: string }>
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={`px-2.5 py-1.5 rounded text-xs font-semibold ${
                    tab === t.id
                      ? 'bg-[#1E3A5F] text-white'
                      : 'bg-[#F4F6F3] text-[#5D676E] hover:text-[#22272B]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'profile' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3">
                  <div><span className="text-[#5D676E]">Full Name:</span> <strong>{data.profile.full_name}</strong></div>
                  <div><span className="text-[#5D676E]">Serial No:</span> <strong>#{data.profile.serial_no ?? '-'}</strong></div>
                  <div><span className="text-[#5D676E]">Admission No:</span> <strong>{data.profile.admission_no}</strong></div>
                  <div><span className="text-[#5D676E]">Roll / PRN:</span> <strong>{data.profile.roll_no || data.profile.prn || '-'}</strong></div>
                  <div><span className="text-[#5D676E]">Program:</span> <strong>{data.profile.program_name || '-'}</strong></div>
                  <div><span className="text-[#5D676E]">Semester / Class:</span> <strong>{data.profile.term_name || '-'} / {data.profile.section_name || '-'}</strong></div>
                  <div><span className="text-[#5D676E]">Email:</span> <strong>{data.profile.email || '-'}</strong></div>
                  <div><span className="text-[#5D676E]">Phone:</span> <strong>{data.profile.phone || '-'}</strong></div>
                  <div><span className="text-[#5D676E]">DOB:</span> <strong>{data.profile.date_of_birth_ddmmyyyy || '-'}</strong></div>
                  <div><span className="text-[#5D676E]">Admitted On:</span> <strong>{data.profile.admitted_on_ddmmyyyy || '-'}</strong></div>
                </div>
                <div>
                  <div className="font-semibold mb-1">Guardians ({data.profile.guardians?.length || 0})</div>
                  {(data.profile.guardians || []).length === 0 ? (
                    <div className="text-[#5D676E]">No guardian records linked.</div>
                  ) : (
                    (data.profile.guardians || []).map((g: any, idx: number) => (
                      <div key={idx} className="rounded border border-[#D5DBD7] p-2 mb-1">
                        <strong>{g.name || `${g.first_name || ''} ${g.last_name || ''}`}</strong> ({g.relation}) • {g.phone || g.email || '-'}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {tab === 'interview' &&
              renderSwitchRespectingSection(data.interview_details, (d) => (
                <div className="space-y-2">
                  <div className="font-semibold">Admission Enquiries &amp; Interview Evaluation Rounds</div>
                  {(d?.evaluation_rounds || []).length === 0 && (d?.enquiries || []).length === 0 ? (
                    <div className="text-[#5D676E]">No admission interview rounds recorded for this student.</div>
                  ) : (
                    <>
                      {(d?.enquiries || []).map((e: any) => (
                        <div key={e.id} className="rounded border border-[#D5DBD7] p-2.5">
                          <div><strong>Application Stage:</strong> {e.stage} ({e.status}) • Source: {e.source || 'Direct'}</div>
                          <div>Lead Score: {e.score ?? '-'} • Date: {e.created_at_ddmmyyyy}</div>
                        </div>
                      ))}
                      {(d?.evaluation_rounds || []).map((r: any, i: number) => (
                        <div key={i} className="rounded border border-[#D5DBD7] p-2.5">
                          <div><strong>{r.round_name}:</strong> {r.score} / {r.max_score}</div>
                          <div>Evaluator: {r.evaluator_name || '-'} • {r.remarks || ''}</div>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              ))}

            {tab === 'consent' &&
              renderSwitchRespectingSection(data.consent_declaration, (d) => (
                <div className="space-y-3">
                  <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#22272B]">Student Consent / Declaration Form (Admission Module)</span>
                      <Badge variant={d?.declaration_acknowledged ? 'success' : 'attention'}>
                        {d?.declaration_acknowledged ? 'Acknowledged' : 'Pending Signature'}
                      </Badge>
                    </div>
                    <p className="text-[#5D676E] leading-relaxed">{d?.declaration_statement}</p>
                  </div>
                  {(d?.supporting_documents || []).map((doc: any) => (
                    <div key={doc.id} className="rounded border border-[#D5DBD7] p-2 flex justify-between">
                      <span>{doc.document_type}: {doc.file_name || '-'}</span>
                      <Badge variant="info">{doc.verification_status || 'submitted'}</Badge>
                    </div>
                  ))}
                </div>
              ))}

            {tab === 'mentoring' && (
              <div className="space-y-3">
                <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3">
                  <div><strong>Current Mentor:</strong> {data.mentoring.current_mentor?.mentor_name || 'Unassigned'}</div>
                  <div>
                    <strong>Meetings Attended:</strong> {data.mentoring.summary.attended_meetings} / {data.mentoring.summary.total_meetings} •{' '}
                    <strong>Questionnaire Answers:</strong> {data.mentoring.summary.responses_submitted}
                  </div>
                </div>
                {(data.mentoring.meetings || []).map((m: any) => (
                  <div key={m.id} className="rounded border border-[#D5DBD7] p-2.5 space-y-1">
                    <div className="flex justify-between">
                      <strong>{m.agenda}</strong>
                      <Badge variant={m.attended ? 'success' : 'danger'}>{m.attended ? 'Present' : 'Absent'}</Badge>
                    </div>
                    <div className="text-[#5D676E]">{m.held_at_ddmmyyyy} • Mentor: {m.mentor_name}</div>
                    {m.mentee_feedback && <div>Feedback: {m.mentee_feedback}</div>}
                  </div>
                ))}
                {(data.mentoring.responses || []).map((r: any, i: number) => (
                  <div key={i} className="rounded border border-[#D5DBD7] p-2.5 space-y-1">
                    <div className="font-semibold">{r.question_body}</div>
                    <div>Response: {r.response || '-'}</div>
                    {r.mentor_reply && (
                      <div className="rounded bg-[#F4F6F3] p-2 whitespace-pre-wrap">Mentor Reply:{'\n'}{r.mentor_reply}</div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {tab === 'previous_mentors' && (
              <div className="space-y-2">
                <div className="font-semibold">History of Mentors ({data.mentoring.all_mentor_assignments?.length || 0})</div>
                {(data.mentoring.all_mentor_assignments || []).map((ma: any) => (
                  <div key={ma.id} className="rounded border border-[#D5DBD7] p-2.5 flex justify-between items-center">
                    <div>
                      <div className="font-semibold">{ma.mentor_name} ({ma.mentor_code})</div>
                      <div className="text-[#5D676E]">
                        {ma.department_name} • {ma.from_date_ddmmyyyy} to {ma.to_date_ddmmyyyy}
                      </div>
                    </div>
                    <Badge variant={ma.is_active ? 'success' : 'neutral'}>
                      {ma.is_active ? 'Current Active' : 'Previous Mentor'}
                    </Badge>
                  </div>
                ))}
                {(data.mentoring.transfer_history || []).length > 0 && (
                  <div className="pt-2 space-y-1">
                    <div className="font-semibold">Transfer Log</div>
                    {data.mentoring.transfer_history.map((tr: any) => (
                      <div key={tr.id} className="rounded border border-[#D5DBD7] p-2 text-[#5D676E]">
                        {tr.from_mentor_name} → {tr.to_mentor_name} ({tr.status}) on {tr.requested_at_ddmmyyyy}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'attendance' &&
              renderSwitchRespectingSection(data.attendance, (d) => (
                <div className="space-y-2">
                  <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3">
                    <strong>Overall Attendance:</strong> {d?.summary?.overall_percentage ?? d?.overall_percentage ?? '0.00'}% •{' '}
                    Conducted: {d?.summary?.total_conducted ?? d?.sessions?.length ?? 0}
                  </div>
                </div>
              ))}

            {tab === 'exam' &&
              renderSwitchRespectingSection(data.exam, (d) => (
                <div className="space-y-2">
                  <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3">
                    <strong>Online Exams Scheduled / Attempted:</strong> {(d?.exams || []).length}
                  </div>
                  {(d?.exams || []).slice(0, 6).map((ex: any) => (
                    <div key={ex.exam_id} className="rounded border border-[#D5DBD7] p-2 flex justify-between">
                      <span>{ex.course_code} — {ex.exam_name}</span>
                      <Badge variant="info">{ex.attempt_status}</Badge>
                    </div>
                  ))}
                </div>
              ))}

            {tab === 'results' &&
              renderSwitchRespectingSection(data.results, (d) => (
                <div className="space-y-2">
                  <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3">
                    <strong>Overall Percentage:</strong> {d?.summary?.overall_percentage ?? '0.00'}% •{' '}
                    <strong>Learner Level:</strong> {d?.summary?.learner_level ?? 'Regular'}
                  </div>
                  {(d?.exam_results || []).slice(0, 6).map((er: any, i: number) => (
                    <div key={i} className="rounded border border-[#D5DBD7] p-2 flex justify-between">
                      <span>{er.course_code} — {er.exam_name}</span>
                      <strong>{er.total_marks ?? '-'} / {er.max_marks}</strong>
                    </div>
                  ))}
                </div>
              ))}

            {tab === 'assignments' &&
              renderSwitchRespectingSection(data.assignments, (d) => (
                <div className="space-y-2">
                  <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3">
                    <strong>Total Assignments:</strong> {(d?.assignments || []).length}
                  </div>
                  {(d?.assignments || []).slice(0, 6).map((a: any) => (
                    <div key={a.assignment_id} className="rounded border border-[#D5DBD7] p-2 flex justify-between">
                      <span>{a.course_code} — {a.title}</span>
                      <Badge variant={a.submission_status === 'graded' ? 'success' : 'info'}>
                        {a.submission_status} {a.marks ? `(${a.marks}/${a.max_marks})` : ''}
                      </Badge>
                    </div>
                  ))}
                </div>
              ))}

            {tab === 'library' &&
              renderSwitchRespectingSection(data.library, (d) => (
                <div className="space-y-2">
                  <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3">
                    <strong>Active Loans:</strong> {d?.summary?.active_loans ?? 0} •{' '}
                    <strong>Overdue:</strong> {d?.summary?.overdue_loans ?? 0} •{' '}
                    <strong>Fines:</strong> INR {d?.summary?.total_fines_inr ?? '0.00'}
                  </div>
                  {(d?.loans || []).map((l: any) => (
                    <div key={l.id} className="rounded border border-[#D5DBD7] p-2">
                      <strong>{l.title}</strong> ({l.accession_no}) • Due: {l.due_on_ddmmyyyy}
                    </div>
                  ))}
                </div>
              ))}

            {tab === 'lms' &&
              renderSwitchRespectingSection(data.lms, (d) => (
                <div className="space-y-2">
                  <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3">
                    <strong>Enrolled LMS Courses:</strong> {d?.summary?.enrolled_courses ?? 0} •{' '}
                    <strong>Completed:</strong> {d?.summary?.completed_courses ?? 0}
                  </div>
                  {(d?.courses || []).map((c: any, idx: number) => (
                    <div key={idx} className="rounded border border-[#D5DBD7] p-2 flex justify-between">
                      <span>{c.title || c.course_title}</span>
                      <Badge variant="info">{c.progress_pct ?? 0}%</Badge>
                    </div>
                  ))}
                </div>
              ))}

            {tab === 'events' &&
              renderSwitchRespectingSection(data.events, (d) => (
                <div className="space-y-2">
                  <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3">
                    <strong>Registered Events:</strong> {d?.summary?.registered_events ?? 0} •{' '}
                    <strong>Attended:</strong> {d?.summary?.attended_events ?? 0}
                  </div>
                  {(d?.events || []).map((ev: any) => (
                    <div key={ev.event_id} className="rounded border border-[#D5DBD7] p-2 flex justify-between">
                      <span>{ev.title} ({ev.starts_at_ddmmyyyy})</span>
                      <Badge variant="info">{ev.role}</Badge>
                    </div>
                  ))}
                </div>
              ))}

            {tab === 'feedback' &&
              renderSwitchRespectingSection(data.feedback, (d) => (
                <div className="space-y-2">
                  <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3">
                    <strong>Feedback Surveys Submitted:</strong> {d?.summary?.submitted_surveys_count ?? 0}
                  </div>
                  {(d?.submissions || []).map((fb: any) => (
                    <div key={fb.id} className="rounded border border-[#D5DBD7] p-2">
                      {fb.survey_title} ({fb.feedback_type}) • {fb.submitted_at_ddmmyyyy}
                    </div>
                  ))}
                </div>
              ))}

            {tab === 'fees' &&
              renderSwitchRespectingSection(data.fees, (d) => (
                <div className="space-y-2">
                  <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3">
                    <strong>Total Fee Demand:</strong> INR {d?.summary?.total_invoiced ?? d?.total_invoiced ?? '0.00'} •{' '}
                    <strong>Pending Balance:</strong> INR {d?.summary?.total_balance ?? d?.total_balance ?? '0.00'}
                  </div>
                  {(d?.invoices || []).slice(0, 6).map((inv: any) => (
                    <div key={inv.id} className="rounded border border-[#D5DBD7] p-2 flex justify-between">
                      <span>Invoice {inv.invoice_no}</span>
                      <Badge variant={inv.status === 'paid' ? 'success' : 'attention'}>
                        {inv.status} (Bal: INR {inv.balance})
                      </Badge>
                    </div>
                  ))}
                </div>
              ))}
          </>
        )}
      </div>
    </SideSheet>
  );
}
