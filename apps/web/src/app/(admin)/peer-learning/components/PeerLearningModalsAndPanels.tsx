'use client';

import React, { useState } from 'react';
import { Button, Badge, SideSheet, Dialog, EmptyState } from '@campus-erp/ui';

export function formatPeerDate(val?: string | null): string {
  if (!val) return '—';
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function PeerCsvImportSideSheet({
  isOpen,
  onClose,
  title,
  templateEndpoint,
  importEndpoint,
  sampleHint,
  onImported,
  triggerCsvDownload,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  templateEndpoint: string;
  importEndpoint: string;
  sampleHint: string;
  onImported: () => Promise<void> | void;
  triggerCsvDownload: (csv: string, filename: string) => void;
}) {
  const [csvText, setCsvText] = useState('');
  const [mode, setMode] = useState<'upsert' | 'insert'>('upsert');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleDownloadTemplate = async () => {
    const res = await fetch(templateEndpoint, { credentials: 'include' });
    const txt = await res.text();
    triggerCsvDownload(txt, `${title.toLowerCase().replace(/\s+/g, '_')}_template.csv`);
  };

  const handleDownloadErrors = async (jobId: string) => {
    const res = await fetch(`/api/v1/peer-learning/import-jobs/${jobId}/errors`, {
      credentials: 'include',
    });
    const txt = await res.text();
    triggerCsvDownload(txt, `peer_learning_import_errors_${jobId}.csv`);
  };

  const handleRunImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSubmitting(true);
    try {
      const res = await fetch(importEndpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv: csvText, mode }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.detail || json.message || 'CSV import failed');
      setResult(json);
      await onImported();
    } catch (e: any) {
      setErr(e.message || 'CSV import failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle="Download the CSV template, paste rows, and inspect row-level validation errors."
    >
      <form onSubmit={handleRunImport} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded border border-[#D5DBD7] bg-[#F4F6F3]">
          <span className="text-xs text-[#5D676E]">{sampleHint}</span>
          <Button type="button" variant="secondary" size="sm" onClick={handleDownloadTemplate}>
            Download CSV template
          </Button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#22272B] mb-1" htmlFor="pl-imp-mode">
            Import mode
          </label>
          <select
            id="pl-imp-mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as 'upsert' | 'insert')}
            className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
          >
            <option value="upsert">Upsert</option>
            <option value="insert">Insert only</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#22272B] mb-1" htmlFor="pl-imp-csv">
            CSV content *
          </label>
          <textarea
            id="pl-imp-csv"
            rows={7}
            required
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="Paste CSV rows including the header line..."
            className="w-full rounded border border-[#D5DBD7] p-3 font-mono text-xs"
          />
        </div>

        {err && (
          <div role="alert" className="rounded border border-[#F7BCB6] bg-[#FCE9E7] p-3 text-xs text-[#B42318]">
            {err}
          </div>
        )}

        {result && (
          <div className="rounded border border-[#D5DBD7] bg-white p-3 space-y-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={result.error_rows === 0 ? 'success' : 'attention'}>
                Job #{result.import_job_id}
              </Badge>
              <span>
                Imported <strong>{result.ok_rows}</strong> / <strong>{result.total_rows}</strong> rows
              </span>
              {result.error_rows > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleDownloadErrors(String(result.import_job_id))}
                >
                  Download error CSV ({result.error_rows})
                </Button>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button type="submit" variant="primary" loading={submitting}>
            Run CSV import
          </Button>
        </div>
      </form>
    </SideSheet>
  );
}

export function PeerPrintedPdfSideSheet({
  doc,
  onClose,
}: {
  doc: any | null;
  onClose: () => void;
}) {
  if (!doc) return null;

  const handleDownloadPdf = () => {
    if (!doc.pdf_base64 || typeof window === 'undefined') return;
    const bin = atob(doc.pdf_base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `peer_learning_${doc.print_type || 'digest'}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <SideSheet
      isOpen={Boolean(doc)}
      onClose={onClose}
      title="Rendered Peer Learning PDF"
      subtitle={`Template: ${doc.template_name || 'Standard'} (${doc.page_size || 'A4'} ${doc.orientation || ''})`}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded bg-[#E5F3EB] border border-[#B7DFC9] text-xs text-[#1F7A4D]">
          <span>PDF rendered from editable document template (Export job #{doc.export_job_id})</span>
          {doc.pdf_base64 && (
            <Button type="button" variant="primary" size="sm" onClick={handleDownloadPdf}>
              Download PDF
            </Button>
          )}
        </div>
        <div
          className="rounded border border-[#D5DBD7] bg-white p-4 text-sm text-[#22272B]"
          dangerouslySetInnerHTML={{ __html: doc.rendered_html || '' }}
        />
      </div>
    </SideSheet>
  );
}

export function QuestionDetailsDrawer({
  post,
  onClose,
  onPostAnswer,
  onUpvoteAnswer,
  onAcceptAnswer,
  onUpdateAnswer,
  onDeleteAnswer,
  onPrintThread,
}: {
  post: any | null;
  onClose: () => void;
  onPostAnswer: (postId: string, body: string) => Promise<void>;
  onUpvoteAnswer: (answerId: string) => Promise<void>;
  onAcceptAnswer: (answerId: string) => Promise<void>;
  onUpdateAnswer?: (answerId: string, body: string) => Promise<void>;
  onDeleteAnswer?: (answerId: string) => Promise<void>;
  onPrintThread?: (postId: string) => Promise<void>;
}) {
  const [answerBody, setAnswerBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [editingAnswerId, setEditingAnswerId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState('');

  if (!post) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answerBody.trim()) return;
    setSubmitting(true);
    try {
      await onPostAnswer(post.id, answerBody.trim());
      setAnswerBody('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SideSheet
      isOpen={Boolean(post)}
      onClose={onClose}
      title="Question details & peer answers"
      subtitle={`${post.scope === 'global' ? 'Global question' : 'Local college question'} • Asked by ${
        post.author_name
      } (${post.author_role})`}
    >
      <div className="space-y-5" data-testid="peer-question-details-drawer">
        {/* Question Card */}
        <article className="rounded-lg border border-[#D5DBD7] bg-[#F4F6F3]/60 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={post.scope === 'global' ? 'attention' : 'info'}>
                {post.scope === 'global' ? 'Global' : 'Local'}
              </Badge>
              <Badge variant={post.author_role === 'faculty' ? 'success' : 'neutral'}>
                {post.author_role}
              </Badge>
              {post.course_code && <Badge variant="neutral">{post.course_code}</Badge>}
              {!post.is_active && <Badge variant="danger">Closed</Badge>}
            </div>
            {onPrintThread && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onPrintThread(post.id)}
              >
                Print thread PDF
              </Button>
            )}
          </div>

          <h3 className="text-base font-bold text-[#22272B]">{post.title}</h3>
          <p className="text-sm text-[#22272B] whitespace-pre-wrap leading-relaxed">{post.body}</p>

          {Array.isArray(post.attachments) && post.attachments.length > 0 && (
            <div className="pt-2 border-t border-[#D5DBD7] flex flex-wrap gap-2">
              {post.attachments.map((att: any) => (
                <span
                  key={att.id}
                  className="inline-flex items-center gap-1 rounded border border-[#D5DBD7] bg-white px-2.5 py-1 text-xs text-[#1E3A5F]"
                >
                  📎 {att.file_name}
                </span>
              ))}
            </div>
          )}

          <div className="text-[11px] text-[#5D676E]">
            Posted on {formatPeerDate(post.created_at)}
          </div>
        </article>

        {/* Answers List */}
        <section className="space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#5D676E]">
            Answers ({(post.answers || []).length})
          </h4>
          {(post.answers || []).length === 0 ? (
            <p className="text-xs text-[#5D676E]">
              No answers yet. Be the first to post a clear, step-by-step explanation below.
            </p>
          ) : (
            <div className="space-y-3">
              {(post.answers || []).map((ans: any) => (
                <div
                  key={ans.id}
                  className={`rounded-lg border p-3.5 space-y-2 ${
                    ans.is_accepted
                      ? 'border-[#1F7A4D] bg-[#E5F3EB]/40'
                      : 'border-[#D5DBD7] bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[#22272B]">{ans.author_name}</span>
                      <Badge variant={ans.author_role === 'faculty' ? 'success' : 'neutral'}>
                        {ans.author_role}
                      </Badge>
                      {ans.is_accepted && <Badge variant="success">Accepted solution</Badge>}
                    </div>
                    <span className="text-[#5D676E]">{formatPeerDate(ans.created_at)}</span>
                  </div>

                  {editingAnswerId === ans.id ? (
                    <div className="space-y-2">
                      <textarea
                        rows={3}
                        value={editingBody}
                        onChange={(e) => setEditingBody(e.target.value)}
                        className="w-full rounded border border-[#D5DBD7] p-2 text-sm"
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setEditingAnswerId(null)}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={async () => {
                            if (onUpdateAnswer) {
                              await onUpdateAnswer(ans.id, editingBody);
                            }
                            setEditingAnswerId(null);
                          }}
                        >
                          Save answer
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-[#22272B] whitespace-pre-wrap leading-relaxed">
                      {ans.body}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={Boolean(ans.is_mine)}
                        onClick={() => onUpvoteAnswer(ans.id)}
                      >
                        ▲ Upvote ({ans.upvotes || 0})
                      </Button>
                      {post.can_accept_answers && !ans.is_accepted && (
                        <Button
                          type="button"
                          variant="quiet"
                          size="sm"
                          onClick={() => onAcceptAnswer(ans.id)}
                        >
                          Accept solution
                        </Button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {ans.is_mine && onUpdateAnswer && editingAnswerId !== ans.id && (
                        <Button
                          type="button"
                          variant="quiet"
                          size="sm"
                          onClick={() => {
                            setEditingAnswerId(ans.id);
                            setEditingBody(ans.body);
                          }}
                        >
                          Edit
                        </Button>
                      )}
                      {ans.is_mine && onDeleteAnswer && (
                        <Button
                          type="button"
                          variant="quiet"
                          size="sm"
                          className="text-[#B42318]"
                          onClick={() => onDeleteAnswer(ans.id)}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Post Answer Form */}
        {post.is_active ? (
          <form onSubmit={handleSubmit} className="space-y-2.5 pt-2 border-t border-[#D5DBD7]">
            <label
              className="block text-xs font-bold text-[#22272B]"
              htmlFor="peer-post-answer-input"
            >
              Post your answer *
            </label>
            <textarea
              id="peer-post-answer-input"
              rows={4}
              required
              value={answerBody}
              onChange={(e) => setAnswerBody(e.target.value)}
              placeholder="Write a clear explanation, derivation, or code walkthrough..."
              className="w-full rounded border border-[#D5DBD7] p-3 text-sm text-[#22272B] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
            />
            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="sm" loading={submitting}>
                Post answer
              </Button>
            </div>
          </form>
        ) : (
          <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 text-xs text-[#5D676E]">
            This question is closed to new answers.
          </div>
        )}
      </div>
    </SideSheet>
  );
}

export function PeerTutoringSessionsPanel({
  sessions,
  students,
  offerings,
  canApprove,
  onCreateSession,
  onApproveSession,
  onRegisterAttendee,
  onDeleteSession,
  onExportSessions,
  onOpenImportSessions,
  onPrintSessionsReport,
}: {
  sessions: any[];
  students: any[];
  offerings: any[];
  canApprove: boolean;
  onCreateSession: (payload: any) => Promise<void>;
  onApproveSession: (id: string, decision: 'approved' | 'rejected') => Promise<void>;
  onRegisterAttendee: (payload: { session_id: string; student_id: string; rating: number }) => Promise<void>;
  onDeleteSession?: (id: string) => Promise<void>;
  onExportSessions?: () => Promise<void>;
  onOpenImportSessions?: () => void;
  onPrintSessionsReport?: () => Promise<void>;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    topic: '',
    tutor_student_id: students[0]?.id || '',
    offering_id: '',
    held_at: '2026-12-20T11:00',
  });
  const [attendeeTarget, setAttendeeTarget] = useState<any | null>(null);
  const [attendeeStudentId, setAttendeeStudentId] = useState('');
  const [attendeeRating, setAttendeeRating] = useState(5);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  return (
    <section className="rounded-lg border border-[#D5DBD7] bg-white overflow-hidden">
      <div className="p-4 border-b border-[#D5DBD7] flex flex-wrap items-center justify-between gap-3 bg-[#F4F6F3]/60">
        <div>
          <h2 className="text-base font-bold text-[#22272B]">
            Student-led peer tutoring sessions ({sessions.length})
          </h2>
          <p className="text-xs text-[#5D676E]">
            Peer study circles hosted by student tutors, approved via workflow, and rated by attendees.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenImportSessions && (
            <Button type="button" variant="secondary" size="sm" onClick={onOpenImportSessions}>
              Import sessions CSV
            </Button>
          )}
          {onExportSessions && (
            <Button type="button" variant="secondary" size="sm" onClick={onExportSessions}>
              Export sessions CSV
            </Button>
          )}
          {onPrintSessionsReport && (
            <Button type="button" variant="secondary" size="sm" onClick={onPrintSessionsReport}>
              Print sessions PDF
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              setForm((p) => ({ ...p, tutor_student_id: p.tutor_student_id || students[0]?.id || '' }));
              setCreateOpen(true);
            }}
          >
            Schedule peer session
          </Button>
        </div>
      </div>

      {sessions.length === 0 ? (
        <div className="p-6">
          <EmptyState
            title="No peer tutoring sessions scheduled"
            description="Schedule a student-led peer study group so classmates can attend and rate the session."
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px] leading-[18px]">
            <thead>
              <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[#5D676E] font-semibold">
                <th className="py-2.5 px-4">Session topic & course</th>
                <th className="py-2.5 px-4">Student tutor</th>
                <th className="py-2.5 px-4">Held on</th>
                <th className="py-2.5 px-4">Workflow approval</th>
                <th className="py-2.5 px-4">Attendees & rating</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {sessions.map((s: any) => (
                <tr key={s.id} className="hover:bg-[#F4F6F3]/50">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#22272B]">{s.topic}</div>
                    <div className="text-xs text-[#5D676E]">
                      {s.course_code ? `${s.course_code} — ${s.course_title}` : 'General Peer Study Circle'}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-[#22272B]">{s.tutor_name}</div>
                    <div className="text-xs text-[#5D676E]">{s.tutor_admission_no}</div>
                  </td>
                  <td className="py-3 px-4 text-[#5D676E]">{formatPeerDate(s.held_at)}</td>
                  <td className="py-3 px-4">
                    {s.approved_by ? (
                      <div>
                        <Badge variant="success">Approved</Badge>
                        {s.approved_by_name && (
                          <div className="text-[11px] text-[#5D676E] mt-0.5">
                            by {s.approved_by_name}
                          </div>
                        )}
                      </div>
                    ) : (
                      <Badge variant="attention">Pending approval</Badge>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-semibold text-[#22272B]">{s.attendees_count || 0}</span>{' '}
                    <span className="text-xs text-[#5D676E]">(★ {s.avg_rating || '0'})</span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      {canApprove && !s.approved_by && (
                        <Button
                          type="button"
                          variant="quiet"
                          size="sm"
                          onClick={() => onApproveSession(s.id, 'approved')}
                        >
                          Approve
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="quiet"
                        size="sm"
                        onClick={() => {
                          setAttendeeTarget(s);
                          const nonTutor = students.find(
                            (st: any) => String(st.id) !== String(s.tutor_student_id)
                          );
                          setAttendeeStudentId(nonTutor?.id || '');
                          setAttendeeRating(5);
                        }}
                      >
                        Add attendee & rate
                      </Button>
                      {onDeleteSession && (
                        <Button
                          type="button"
                          variant="quiet"
                          size="sm"
                          className="text-[#B42318]"
                          onClick={() => setDeleteTarget(s)}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Schedule Session SideSheet */}
      <SideSheet
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Schedule student-led peer tutoring session"
        subtitle="Creates a peer_session record and routes it for faculty workflow approval."
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onCreateSession({
              topic: form.topic,
              tutor_student_id: form.tutor_student_id || undefined,
              offering_id: form.offering_id || null,
              held_at: new Date(form.held_at).toISOString(),
            });
            setCreateOpen(false);
            setForm((p) => ({ ...p, topic: '' }));
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Session topic *</label>
            <input
              type="text"
              required
              value={form.topic}
              onChange={(e) => setForm((p) => ({ ...p, topic: e.target.value }))}
              placeholder="e.g. Dynamic Programming & Graph Shortest Paths Workshop"
              className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            />
          </div>
          {students.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">Tutor student *</label>
              <select
                required
                value={form.tutor_student_id}
                onChange={(e) => setForm((p) => ({ ...p, tutor_student_id: e.target.value }))}
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
              >
                <option value="">Select student tutor...</option>
                {students.map((st: any) => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.admission_no})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">
              Course offering (optional)
            </label>
            <select
              value={form.offering_id}
              onChange={(e) => setForm((p) => ({ ...p, offering_id: e.target.value }))}
              className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
            >
              <option value="">Standalone / cross-section session</option>
              {offerings.map((off: any) => (
                <option key={off.id} value={off.id}>
                  {off.course_code} — {off.course_title} ({off.term_name || 'Term'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Date & time *</label>
            <input
              type="datetime-local"
              required
              value={form.held_at}
              onChange={(e) => setForm((p) => ({ ...p, held_at: e.target.value }))}
              className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save peer session
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* Register Attendee & Rating SideSheet */}
      <SideSheet
        isOpen={Boolean(attendeeTarget)}
        onClose={() => setAttendeeTarget(null)}
        title="Register peer session attendee & rating"
        subtitle={attendeeTarget?.topic || ''}
      >
        {attendeeTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onRegisterAttendee({
                session_id: attendeeTarget.id,
                student_id: attendeeStudentId,
                rating: attendeeRating,
              });
              setAttendeeTarget(null);
            }}
            className="space-y-4"
          >
            {students.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-[#22272B] mb-1">
                  Attendee student *
                </label>
                <select
                  required
                  value={attendeeStudentId}
                  onChange={(e) => setAttendeeStudentId(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
                >
                  <option value="">Select attendee student...</option>
                  {students
                    .filter((st: any) => String(st.id) !== String(attendeeTarget.tutor_student_id))
                    .map((st: any) => (
                      <option key={st.id} value={st.id}>
                        {st.name} ({st.admission_no})
                      </option>
                    ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">
                Session rating (1–5 stars) *
              </label>
              <select
                value={attendeeRating}
                onChange={(e) => setAttendeeRating(Number(e.target.value))}
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
              >
                {[5, 4, 3, 2, 1].map((r) => (
                  <option key={r} value={r}>
                    {r} ★
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setAttendeeTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save attendee rating
              </Button>
            </div>
          </form>
        )}
      </SideSheet>

      {onDeleteSession && (
        <Dialog
          isOpen={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          title="Delete peer tutoring session"
          description={
            deleteTarget ? `Remove peer tutoring session "${deleteTarget.topic}"?` : ''
          }
          confirmLabel="Delete session"
          variant="danger"
          onConfirm={async () => {
            if (!deleteTarget) return;
            await onDeleteSession(deleteTarget.id);
            setDeleteTarget(null);
          }}
        />
      )}
    </section>
  );
}

export function HelpAndSettingsPanel({
  helpData,
  settings,
  canConfigure,
  onSaveSettings,
  onOpenTemplateEditor,
}: {
  helpData: any;
  settings: any;
  canConfigure: boolean;
  onSaveSettings?: (payload: any) => Promise<void>;
  onOpenTemplateEditor?: () => void;
}) {
  const [audience, setAudience] = useState<'faculty' | 'student'>('faculty');
  const [form, setForm] = useState({
    allow_global_posts: settings?.allow_global_posts ?? true,
    allow_student_file_attachments: settings?.allow_student_file_attachments ?? true,
    accepted_answer_points: settings?.accepted_answer_points ?? 10,
    approved_session_points: settings?.approved_session_points ?? 20,
  });

  const activeGuide =
    audience === 'faculty' ? helpData?.faculty_app_help : helpData?.student_app_help;

  return (
    <div className="space-y-6" data-testid="peer-learning-help-panel">
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#22272B]">
              {activeGuide?.headline || 'Peer Learning Help & Community Guide'}
            </h2>
            <p className="text-xs text-[#5D676E] mt-0.5">{activeGuide?.summary}</p>
          </div>
          <div className="inline-flex rounded border border-[#D5DBD7] bg-[#F4F6F3] p-1 gap-1">
            <button
              type="button"
              onClick={() => setAudience('faculty')}
              className={`px-3 py-1.5 text-xs font-semibold rounded ${
                audience === 'faculty' ? 'bg-[#1E3A5F] text-white' : 'text-[#22272B]'
              }`}
            >
              Faculty App Help
            </button>
            <button
              type="button"
              onClick={() => setAudience('student')}
              className={`px-3 py-1.5 text-xs font-semibold rounded ${
                audience === 'student' ? 'bg-[#1E3A5F] text-white' : 'text-[#22272B]'
              }`}
            >
              Student App Help
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(activeGuide?.sections || []).map((sec: any, idx: number) => (
            <div key={idx} className="rounded-lg border border-[#D5DBD7] bg-[#F4F6F3]/50 p-4 space-y-1.5">
              <h3 className="text-sm font-bold text-[#22272B]">{sec.title}</h3>
              <p className="text-xs text-[#5D676E] leading-relaxed">{sec.body}</p>
            </div>
          ))}
        </div>
      </section>

      {canConfigure && onSaveSettings && (
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#22272B]">
                Peer learning community rules & activity points
              </h2>
              <p className="text-xs text-[#5D676E]">
                Configure global question access, attachments, and leaderboard points.
              </p>
            </div>
            {onOpenTemplateEditor && (
              <Button type="button" variant="secondary" size="sm" onClick={onOpenTemplateEditor}>
                Edit PDF print template
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.allow_global_posts}
                onChange={(e) => setForm((p) => ({ ...p, allow_global_posts: e.target.checked }))}
              />
              <span>Allow students and faculty to post Global Questions</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.allow_student_file_attachments}
                onChange={(e) =>
                  setForm((p) => ({ ...p, allow_student_file_attachments: e.target.checked }))
                }
              />
              <span>Allow file attachments on student questions</span>
            </label>

            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">
                Points awarded for accepted answer
              </label>
              <input
                type="number"
                min={0}
                value={form.accepted_answer_points}
                onChange={(e) =>
                  setForm((p) => ({ ...p, accepted_answer_points: Number(e.target.value) || 0 }))
                }
                className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">
                Points awarded for approved tutoring session
              </label>
              <input
                type="number"
                min={0}
                value={form.approved_session_points}
                onChange={(e) =>
                  setForm((p) => ({ ...p, approved_session_points: Number(e.target.value) || 0 }))
                }
                className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="button" variant="primary" size="sm" onClick={() => onSaveSettings(form)}>
              Save peer learning settings
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
