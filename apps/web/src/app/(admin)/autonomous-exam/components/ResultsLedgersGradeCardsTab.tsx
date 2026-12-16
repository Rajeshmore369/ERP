'use client';

import React, { useState } from 'react';
import { Button, Badge, SideSheet } from '@campus-erp/ui';

export function ExamFormsAndTranscriptsPanel({
  examForms,
  transcripts,
  sessions,
  onRefresh,
  onPrint,
  notify,
}: {
  examForms: any[];
  transcripts: any[];
  sessions: any[];
  onRefresh: () => Promise<void>;
  onPrint: (kind: string, entityId?: string) => Promise<void>;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const [formTitle, setFormTitle] = useState('');
  const [formSessionId, setFormSessionId] = useState('');
  const [semesterType, setSemesterType] = useState<'odd' | 'even' | 'all'>('odd');
  const [feeRestriction, setFeeRestriction] = useState(false);
  const [attendanceRestriction, setAttendanceRestriction] = useState(false);
  const [autoSelectSubjects, setAutoSelectSubjects] = useState(true);
  const [lockSubjects, setLockSubjects] = useState(false);

  const [selectedForm, setSelectedForm] = useState<any | null>(null);
  const [applications, setApplications] = useState<any[]>([]);

  const loadApplications = async (form: any) => {
    setSelectedForm(form);
    const res = await fetch(`/api/v1/autonomous-exam/exam-forms/${form.id}/applications`);
    const body = await res.json();
    setApplications(body.data || []);
  };

  return (
    <div data-testid="autonomous-exam-forms-transcripts-tab" className="space-y-6">
      <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#22272B]">Examination Forms & Fee Reconciliation</h3>
            <p className="text-xs text-[#5D676E]">
              Configure regular/backlog examination forms, fee & attendance restrictions, Razorpay gateway orders, offline acknowledgement, and automated receipt cron reconciliation.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              const res = await fetch('/api/v1/autonomous-exam/exam-forms/reconcile-receipts', { method: 'POST' });
              const body = await res.json();
              notify(`Reconciled ${body.reconciled_receipts ?? 0} pending payment receipts`);
              await onRefresh();
            }}
          >
            Run automated receipt reconciliation
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            aria-label="Exam Session"
            value={formSessionId || sessions?.[0]?.id || ''}
            onChange={(e) => setFormSessionId(e.target.value)}
            className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
          >
            {(sessions || []).map((s: any) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Examination form title"
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm sm:col-span-2"
          />
          <div className="flex gap-2">
            <select
              aria-label="Semester Type"
              value={semesterType}
              onChange={(e) => setSemesterType(e.target.value as any)}
              className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm flex-1"
            >
              <option value="odd">Odd Semesters</option>
              <option value="even">Even Semesters</option>
              <option value="all">All Semesters</option>
            </select>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  const res = await fetch('/api/v1/autonomous-exam/exam-forms', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      exam_session_id: formSessionId || sessions?.[0]?.id,
                      title: formTitle,
                      semester_type: semesterType,
                      includes: ['regular', 'backlog'],
                      fee_applicable: true,
                      fee_restriction: feeRestriction,
                      attendance_restriction: attendanceRestriction,
                      auto_select_subjects: autoSelectSubjects,
                      lock_subject_selection: lockSubjects,
                      accepts_responses: true,
                    }),
                  });
                  const body = await res.json();
                  if (!res.ok) throw new Error(body.message || 'Failed to create form');
                  setFormTitle('');
                  notify('Examination form created');
                  await onRefresh();
                } catch (err: any) {
                  notify(err.message, true);
                }
              }}
            >
              Create form
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-4 text-xs text-[#22272B]">
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={feeRestriction} onChange={(e) => setFeeRestriction(e.target.checked)} />
            Enable fees restriction
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={attendanceRestriction}
              onChange={(e) => setAttendanceRestriction(e.target.checked)}
            />
            Enable attendance restriction (&ge; 75%)
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={autoSelectSubjects}
              onChange={(e) => setAutoSelectSubjects(e.target.checked)}
            />
            Auto-select subjects
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={lockSubjects} onChange={(e) => setLockSubjects(e.target.checked)} />
            Lock student subject selection
          </label>
        </div>

        <table className="w-full text-left text-[13px] border-t border-[#D5DBD7]">
          <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs uppercase">
            <tr>
              <th className="py-2 px-3">Form Title</th>
              <th className="py-2 px-3">Session</th>
              <th className="py-2 px-3">Semester Type</th>
              <th className="py-2 px-3">Applications</th>
              <th className="py-2 px-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D5DBD7]">
            {(examForms || []).map((ef: any) => (
              <tr key={ef.id}>
                <td className="py-2 px-3 font-medium">{ef.title}</td>
                <td className="py-2 px-3">{ef.exam_session_title}</td>
                <td className="py-2 px-3 uppercase">{ef.semester_type}</td>
                <td className="py-2 px-3">
                  {ef.applications_count || 0} total ({ef.pending_applications_count || 0} pending)
                </td>
                <td className="py-2 px-3 flex flex-wrap gap-1.5">
                  <Button variant="secondary" size="sm" onClick={() => loadApplications(ef)}>
                    View applications
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      await fetch(`/api/v1/autonomous-exam/exam-forms/${ef.id}/copy`, { method: 'POST' });
                      notify('Copied examination form');
                      await onRefresh();
                    }}
                  >
                    Copy
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Transcripts */}
      <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#22272B]">Official Transcript Requests (COE)</h3>
            <p className="text-xs text-[#5D676E]">
              Approve student transcript requests via workflow engine and print consolidated transcripts using editable transcript templates.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => onPrint('transcript')}>
            Print transcript PDF
          </Button>
        </div>

        <table className="w-full text-left text-[13px] border-t border-[#D5DBD7]">
          <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs uppercase">
            <tr>
              <th className="py-2 px-3">Student</th>
              <th className="py-2 px-3">PRN</th>
              <th className="py-2 px-3">Document Kind</th>
              <th className="py-2 px-3">Copies</th>
              <th className="py-2 px-3">Status</th>
              <th className="py-2 px-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D5DBD7]">
            {(transcripts || []).map((tr: any) => (
              <tr key={tr.id}>
                <td className="py-2 px-3 font-medium">{tr.student_name}</td>
                <td className="py-2 px-3">{tr.prn}</td>
                <td className="py-2 px-3 capitalize">{tr.kind}</td>
                <td className="py-2 px-3">{tr.copies}</td>
                <td className="py-2 px-3">
                  <Badge variant={tr.status === 'issued' || tr.status === 'approved' ? 'success' : 'attention'}>
                    {tr.status}
                  </Badge>
                </td>
                <td className="py-2 px-3 flex gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      await fetch(`/api/v1/autonomous-exam/transcripts/${tr.id}/decide`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ decision: 'issued' }),
                      });
                      notify('Transcript approved and marked issued');
                      await onRefresh();
                    }}
                  >
                    Approve & issue
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => onPrint('transcript', tr.id)}>
                    Print PDF
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Applications Drawer */}
      <SideSheet
        isOpen={Boolean(selectedForm)}
        onClose={() => setSelectedForm(null)}
        title={selectedForm ? `Applications — ${selectedForm.title}` : 'Applications'}
        subtitle="Review responses, acknowledge offline payment, clear response, or print fee receipt"
      >
        <div className="space-y-3 text-xs">
          {applications.length === 0 ? (
            <p className="text-[#5D676E]">No student applications submitted yet.</p>
          ) : (
            applications.map((app: any) => (
              <div key={app.id} className="border border-[#D5DBD7] rounded p-3 space-y-2">
                <div className="flex justify-between items-center">
                  <strong>
                    {app.student_name} ({app.prn})
                  </strong>
                  <Badge variant={app.status === 'approved' ? 'success' : 'attention'}>{app.status}</Badge>
                </div>
                <div>
                  Fee: INR {app.fee_amount || '0.00'} | Offline Ack: {app.acknowledged_offline ? 'Yes' : 'No'} | Receipt:{' '}
                  {app.receipt_no || 'Pending'}
                </div>
                <div className="text-[#5D676E]">
                  Courses: {(app.courses || []).map((c: any) => `${c.course_code} (${c.kind})`).join(', ') || 'Auto'}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      await fetch(`/api/v1/autonomous-exam/exam-form-applications/${app.id}/review`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ status: 'approved', acknowledged_offline: true }),
                      });
                      notify('Application approved with offline acknowledgement');
                      await loadApplications(selectedForm);
                      await onRefresh();
                    }}
                  >
                    Acknowledge offline & approve
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => onPrint('exam_fee_receipt', app.id)}>
                    Print receipt
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      await fetch(`/api/v1/autonomous-exam/exam-form-applications/${app.id}`, { method: 'DELETE' });
                      notify('Cleared application response');
                      await loadApplications(selectedForm);
                      await onRefresh();
                    }}
                  >
                    Clear response
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </SideSheet>
    </div>
  );
}

export function ResultsAndRevaluationPanel({
  results,
  revaluations,
  sessions,
  assessments,
  moderators,
  onRefresh,
  onPrint,
  onOpenCsvImport,
  notify,
}: {
  results: any[];
  revaluations: any[];
  sessions: any[];
  assessments: any[];
  moderators: any[];
  onRefresh: () => Promise<void>;
  onPrint: (kind: string, entityId?: string) => Promise<void>;
  onOpenCsvImport: (kind: 'course_wise' | 'performance' | 'result_grades', targetId?: string) => void;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const [resTitle, setResTitle] = useState('');
  const [resSessionId, setResSessionId] = useState('');
  const [resAssessmentId, setResAssessmentId] = useState('');
  const [backlogOnly, setBacklogOnly] = useState(false);
  const [activeResultDetail, setActiveResultDetail] = useState<any | null>(null);
  const [selectedRevalIds, setSelectedRevalIds] = useState<string[]>([]);

  const openResultDetail = async (id: string) => {
    const res = await fetch(`/api/v1/autonomous-exam/results/${id}`);
    const body = await res.json();
    setActiveResultDetail(body);
  };

  const displayedResults = backlogOnly ? results.filter((r) => Number(r.backlog_count || 0) > 0) : results;

  return (
    <div data-testid="autonomous-exam-results-tab" className="space-y-6">
      <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#22272B]">Result Tabulation & Publication Lifecycle (COE)</h3>
            <p className="text-xs text-[#5D676E]">
              Lifecycle: Draft &rarr; Calculated &rarr; Pending Approval &rarr; Approved &rarr; Published &rarr; Locked (locked results cannot be recalculated).
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium bg-[#F4F6F3] px-3 py-1.5 rounded border border-[#D5DBD7]">
            <input type="checkbox" checked={backlogOnly} onChange={(e) => setBacklogOnly(e.target.checked)} />
            Backlog filter (only results with backlog candidates)
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            aria-label="Result Exam Session"
            value={resSessionId || sessions?.[0]?.id || ''}
            onChange={(e) => setResSessionId(e.target.value)}
            className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
          >
            {(sessions || []).map((s: any) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
          <select
            aria-label="Linked Assessment"
            value={resAssessmentId || assessments?.[0]?.id || ''}
            onChange={(e) => setResAssessmentId(e.target.value)}
            className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
          >
            {(assessments || []).map((a: any) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Result batch title"
            value={resTitle}
            onChange={(e) => setResTitle(e.target.value)}
            className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
          />
          <Button
            variant="primary"
            size="sm"
            onClick={async () => {
              try {
                const res = await fetch('/api/v1/autonomous-exam/results', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    exam_session_id: resSessionId || sessions?.[0]?.id,
                    assessment_id: resAssessmentId || assessments?.[0]?.id || null,
                    title: resTitle,
                    consider_for_sgpa: true,
                    is_external: true,
                  }),
                });
                const body = await res.json();
                if (!res.ok) throw new Error(body.message || 'Failed to add result');
                setResTitle('');
                notify('Draft exam result created');
                await onRefresh();
              } catch (err: any) {
                notify(err.message, true);
              }
            }}
          >
            Add result
          </Button>
        </div>

        <table className="w-full text-left text-[13px] border-t border-[#D5DBD7]">
          <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs uppercase">
            <tr>
              <th className="py-2 px-3">Result Title</th>
              <th className="py-2 px-3">Session</th>
              <th className="py-2 px-3">Status</th>
              <th className="py-2 px-3">Pass / Backlog</th>
              <th className="py-2 px-3">Public Website Link</th>
              <th className="py-2 px-3">Lifecycle & Configure</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D5DBD7]">
            {displayedResults.map((r: any) => (
              <tr key={r.id}>
                <td className="py-2 px-3 font-medium">{r.title}</td>
                <td className="py-2 px-3">{r.exam_session_title}</td>
                <td className="py-2 px-3">
                  <Badge
                    variant={
                      r.status === 'published' || r.status === 'locked'
                        ? 'success'
                        : r.status === 'pending_approval'
                        ? 'attention'
                        : 'info'
                    }
                  >
                    {r.status}
                  </Badge>
                </td>
                <td className="py-2 px-3">
                  {r.pass_count || 0} Pass / {r.backlog_count || 0} Backlog
                </td>
                <td className="py-2 px-3">
                  {r.website_slug && (r.status === 'published' || r.status === 'locked') ? (
                    <a
                      href={`/public/results/${r.website_slug}`}
                      className="text-[#1E3A5F] underline font-medium"
                    >
                      /public/results/{r.website_slug}
                    </a>
                  ) : (
                    <span className="text-[#5D676E]">Unpublished</span>
                  )}
                </td>
                <td className="py-2 px-3 flex flex-wrap gap-1">
                  <Button variant="secondary" size="sm" onClick={() => openResultDetail(r.id)}>
                    Configure & summary
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      const res = await fetch(`/api/v1/autonomous-exam/results/${r.id}/calculate`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ apply_grace_marks: true }),
                      });
                      const body = await res.json();
                      if (!res.ok) return notify(body.message || 'Cannot calculate', true);
                      notify('Calculated grades, grace marks & SGPA/CGPA');
                      await onRefresh();
                    }}
                  >
                    Calculate
                  </Button>
                  {r.status === 'calculated' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        await fetch(`/api/v1/autonomous-exam/results/${r.id}/send-for-approval`, { method: 'POST' });
                        notify('Sent for approval');
                        await onRefresh();
                      }}
                    >
                      Send approval
                    </Button>
                  )}
                  {r.status === 'pending_approval' && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={async () => {
                        await fetch(`/api/v1/autonomous-exam/results/${r.id}/approve`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ decision: 'approved' }),
                        });
                        notify('Result approved');
                        await onRefresh();
                      }}
                    >
                      Approve
                    </Button>
                  )}
                  {r.status === 'approved' && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={async () => {
                        await fetch(`/api/v1/autonomous-exam/results/${r.id}/publish`, { method: 'POST' });
                        notify('Result published');
                        await onRefresh();
                      }}
                    >
                      Publish
                    </Button>
                  )}
                  {r.status === 'published' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        await fetch(`/api/v1/autonomous-exam/results/${r.id}/lock`, { method: 'POST' });
                        notify('Result locked');
                        await onRefresh();
                      }}
                    >
                      Lock
                    </Button>
                  )}
                  <Button variant="secondary" size="sm" onClick={() => onOpenCsvImport('result_grades', r.id)}>
                    Import grades
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Re-evaluation & Backlog Grievance Requests */}
      <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#22272B]">Re-Evaluation & Backlog Grievance Requests</h3>
            <p className="text-xs text-[#5D676E]">
              Assign re-evaluators, confirm revised marks in bulk, link revised results, resolve backlog grievances, and notify students via Resend email.
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={selectedRevalIds.length === 0}
              onClick={async () => {
                await fetch('/api/v1/autonomous-exam/revaluations/bulk', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ request_ids: selectedRevalIds, action: 'confirm' }),
                });
                notify('Confirmed selected re-evaluation marks in bulk');
                setSelectedRevalIds([]);
                await onRefresh();
              }}
            >
              Bulk confirm marks
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={selectedRevalIds.length === 0}
              onClick={async () => {
                await fetch('/api/v1/autonomous-exam/revaluations/bulk', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ request_ids: selectedRevalIds, action: 'approve_pass' }),
                });
                notify('Approved & passed selected grievance requests');
                setSelectedRevalIds([]);
                await onRefresh();
              }}
            >
              Approve & pass grievances
            </Button>
          </div>
        </div>

        <table className="w-full text-left text-[13px] border-t border-[#D5DBD7]">
          <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs uppercase">
            <tr>
              <th className="py-2 px-3">Sel</th>
              <th className="py-2 px-3">Student (PRN)</th>
              <th className="py-2 px-3">Course / Exam</th>
              <th className="py-2 px-3">Kind</th>
              <th className="py-2 px-3">Old / Revised Marks</th>
              <th className="py-2 px-3">Re-evaluator</th>
              <th className="py-2 px-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D5DBD7]">
            {(revaluations || []).map((rv: any) => (
              <tr key={rv.id}>
                <td className="py-2 px-3">
                  <input
                    type="checkbox"
                    aria-label={`Select request ${rv.id}`}
                    checked={selectedRevalIds.includes(rv.id)}
                    onChange={(e) =>
                      setSelectedRevalIds((prev) =>
                        e.target.checked ? [...prev, rv.id] : prev.filter((x) => x !== rv.id)
                      )
                    }
                  />
                </td>
                <td className="py-2 px-3 font-medium">
                  {rv.student_name} ({rv.prn})
                </td>
                <td className="py-2 px-3">
                  {rv.course_code} — {rv.exam_name}
                </td>
                <td className="py-2 px-3">{rv.kind}</td>
                <td className="py-2 px-3">
                  {rv.old_marks} &rarr; <strong>{rv.revised_marks || rv.new_marks || '--'}</strong>
                </td>
                <td className="py-2 px-3">{rv.re_evaluator_name || moderators?.[0]?.full_name || 'Unassigned'}</td>
                <td className="py-2 px-3">
                  <Badge variant={rv.status === 'recheck_confirmed' ? 'success' : 'attention'}>{rv.status}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Result Summary, Statistical SD, Backlog Pass/Fail & Export Drawer */}
      <SideSheet
        isOpen={Boolean(activeResultDetail)}
        onClose={() => setActiveResultDetail(null)}
        title={activeResultDetail ? activeResultDetail.title : 'Result Summary'}
        subtitle="Standard Deviation, Relative Grades, Separate Raw vs Grace Marks, SGPA/CGPA & Backlog Pass/Fail View"
      >
        {activeResultDetail && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => onPrint('result_summary', activeResultDetail.id)}>
                Download PDF
              </Button>
              <a
                href={`/api/v1/autonomous-exam/results/${activeResultDetail.id}/export`}
                className="px-3 py-1.5 rounded border border-[#D5DBD7] bg-white font-medium text-[#22272B]"
              >
                Export students CSV
              </a>
            </div>

            <div>
              <h4 className="font-semibold text-[#22272B] mb-1">Course Statistical Summary (Mean & Standard Deviation)</h4>
              {(activeResultDetail.course_statistics || []).map((cs: any) => (
                <div key={cs.course_id} className="border border-[#D5DBD7] rounded p-2 mb-1 bg-[#F4F6F3]">
                  <strong>{cs.course_code}</strong>: Mean = {cs.mean}, SD = {cs.std_dev}, Median = {cs.median}, MAD ={' '}
                  {cs.mad} (N = {cs.count})
                </div>
              ))}
            </div>

            <div>
              <h4 className="font-semibold text-[#22272B] mb-1">Course Results (Raw Marks vs Separate Grace Marks)</h4>
              <table className="w-full text-left border border-[#D5DBD7]">
                <thead className="bg-[#F4F6F3]">
                  <tr>
                    <th className="p-1.5">PRN</th>
                    <th className="p-1.5">Course</th>
                    <th className="p-1.5">Raw</th>
                    <th className="p-1.5">Grace</th>
                    <th className="p-1.5">Grade</th>
                    <th className="p-1.5">Pass/Fail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {(activeResultDetail.course_results || []).map((cr: any) => (
                    <tr key={cr.course_result_id}>
                      <td className="p-1.5">{cr.prn}</td>
                      <td className="p-1.5">{cr.course_code}</td>
                      <td className="p-1.5">{cr.total_marks}</td>
                      <td className="p-1.5">{cr.grace_marks}</td>
                      <td className="p-1.5 font-semibold">
                        {cr.grade}
                        {cr.applied_grace_symbol}
                      </td>
                      <td className="p-1.5">
                        <Badge variant={cr.result === 'pass' ? 'success' : 'danger'}>{cr.pass_fail_label}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </SideSheet>
    </div>
  );
}

export function LedgersGradeCardsReportsPanel({
  ledgers,
  gradeCards,
  results,
  settings,
  onRefresh,
  onPrint,
  notify,
}: {
  ledgers: any[];
  gradeCards: { structures: any[]; issues: any[] };
  results: any[];
  settings: any;
  onRefresh: () => Promise<void>;
  onPrint: (kind: string, entityId?: string) => Promise<void>;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const [ledgerTitle, setLedgerTitle] = useState('');
  const [ledgerResultId, setLedgerResultId] = useState('');
  const [hideFailedSgpa, setHideFailedSgpa] = useState(true);
  const [ledgerLayout, setLedgerLayout] = useState<'horizontal' | 'vertical'>('horizontal');
  const [ledgerViewData, setLedgerViewData] = useState<any | null>(null);

  const [gcDegreeBasis, setGcDegreeBasis] = useState<'cgpa' | 'average_course_pct' | 'total_obtained_applicable_pct'>('cgpa');
  const [gcTitle, setGcTitle] = useState('CBCS Semester Grade Card Structure');
  const [reportCode, setReportCode] = useState('exam_student_count');
  const [reportData, setReportData] = useState<any | null>(null);

  return (
    <div data-testid="autonomous-exam-ledgers-gradecards-tab" className="space-y-6">
      {/* Result Ledgers */}
      <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
        <h3 className="text-base font-semibold text-[#22272B]">Result Ledgers (COE Horizontal & Vertical Tabulation)</h3>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            placeholder="Ledger title"
            value={ledgerTitle}
            onChange={(e) => setLedgerTitle(e.target.value)}
            className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm flex-1"
          />
          <select
            aria-label="Source Result"
            value={ledgerResultId || results?.[0]?.id || ''}
            onChange={(e) => setLedgerResultId(e.target.value)}
            className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
          >
            {(results || []).map((r: any) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
          <Button
            variant="primary"
            size="sm"
            onClick={async () => {
              try {
                const srcId = ledgerResultId || results?.[0]?.id;
                const res = await fetch('/api/v1/autonomous-exam/ledgers', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    title: ledgerTitle,
                    sources: srcId ? [{ exam_result_id: srcId, consider_backlog: true }] : [],
                  }),
                });
                const body = await res.json();
                if (!res.ok) throw new Error(body.message || 'Failed to create ledger');
                setLedgerTitle('');
                notify('Result ledger created');
                await onRefresh();
              } catch (err: any) {
                notify(err.message, true);
              }
            }}
          >
            Create ledger
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={hideFailedSgpa} onChange={(e) => setHideFailedSgpa(e.target.checked)} />
            Hide SGPA/CGPA of failed students
          </label>
          <select
            aria-label="Ledger orientation view"
            value={ledgerLayout}
            onChange={(e) => setLedgerLayout(e.target.value as any)}
            className="border border-[#D5DBD7] rounded px-2 py-1 text-xs"
          >
            <option value="horizontal">Horizontal Tabulation View</option>
            <option value="vertical">Vertical Course View</option>
          </select>
        </div>

        <ul className="divide-y divide-[#D5DBD7] text-sm">
          {(ledgers || []).map((l: any) => (
            <li key={l.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{l.title}</span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const res = await fetch(
                      `/api/v1/autonomous-exam/ledgers/${l.id}/view?hide_failed_sgpa=${hideFailedSgpa}&layout=${ledgerLayout}`
                    );
                    setLedgerViewData(await res.json());
                  }}
                >
                  View ledger (New version)
                </Button>
                <Button variant="secondary" size="sm" onClick={() => onPrint('result_ledger', l.id)}>
                  Print PDF
                </Button>
              </div>
            </li>
          ))}
        </ul>

        {ledgerViewData && (
          <div className="border border-[#D5DBD7] rounded p-3 bg-[#F4F6F3] text-xs space-y-2">
            <div className="font-semibold">
              {ledgerViewData.title} — Total: {ledgerViewData.analysis?.total_students}, Passed:{' '}
              {ledgerViewData.analysis?.passed_students}, Failed: {ledgerViewData.analysis?.failed_students}
            </div>
            {(ledgerViewData.students || []).map((st: any) => (
              <div key={st.student_id} className="bg-white p-2 rounded border border-[#D5DBD7] flex justify-between">
                <span>
                  {st.prn} — {st.student_name}
                </span>
                <span>
                  SGPA: <strong>{st.sgpa}</strong> | CGPA: <strong>{st.cgpa}</strong> ({st.overall_result})
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Grade Card Generation */}
      <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#22272B]">Grade Card Generation & Serial Series (COE)</h3>
            <p className="text-xs text-[#5D676E]">
              Configure degree grading basis (CGPA, Average Course %, or Total Obtained/Applicable %), generate serial numbers, link remarks, and print PDFs.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => onPrint('grade_card')}>
            Print grade cards PDF
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={gcTitle}
            onChange={(e) => setGcTitle(e.target.value)}
            className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm flex-1"
          />
          <select
            aria-label="Degree Grading Basis"
            value={gcDegreeBasis}
            onChange={(e) => setGcDegreeBasis(e.target.value as any)}
            className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
          >
            <option value="cgpa">Grading on CGPA</option>
            <option value="average_course_pct">Grading on Average of Course Percentage</option>
            <option value="total_obtained_applicable_pct">Grading on (Total Obtained / Total Applicable) * 100</option>
          </select>
          {gradeCards?.structures?.[0] && (
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                const res = await fetch('/api/v1/autonomous-exam/grade-cards/issue', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    structure_id: gradeCards.structures[0].id,
                    exam_result_id: results?.[0]?.id || null,
                  }),
                });
                const body = await res.json();
                notify(`Issued ${body.issued_count || 0} grade cards with sequential serial numbers`);
                await onRefresh();
              }}
            >
              Generate series & issue grade cards
            </Button>
          )}
        </div>

        <table className="w-full text-left text-[13px] border-t border-[#D5DBD7]">
          <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs uppercase">
            <tr>
              <th className="py-2 px-3">Serial No</th>
              <th className="py-2 px-3">PRN</th>
              <th className="py-2 px-3">Student Name</th>
              <th className="py-2 px-3">Result</th>
              <th className="py-2 px-3">Issued On</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D5DBD7]">
            {(gradeCards?.issues || []).map((g: any) => (
              <tr key={g.id}>
                <td className="py-2 px-3 font-mono font-semibold">{g.serial_no}</td>
                <td className="py-2 px-3">{g.prn}</td>
                <td className="py-2 px-3">{g.student_name}</td>
                <td className="py-2 px-3">{g.result_title || 'Published Result'}</td>
                <td className="py-2 px-3">{g.issued_on_ddmmyyyy || g.issued_on}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Reports & IQAC Assessment Reports */}
      <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
        <h3 className="text-base font-semibold text-[#22272B]">COE Statistical Reports & IQAC Assessment Reports</h3>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Select COE or IQAC report"
            value={reportCode}
            onChange={(e) => setReportCode(e.target.value)}
            className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm flex-1"
          >
            <option value="exam_student_count">Assessment Exam Student Count & Answer Sheet Evaluation Report</option>
            <option value="remuneration">Answer Sheet Evaluation Remuneration Count Report</option>
            <option value="malpractice">Malpractice Register Report</option>
            <option value="detention_condonation">Detention & Condonation Report</option>
            <option value="topper">Topper Merit Report</option>
            <option value="result_analysis">Result Analysis Report (Branch-wise, Category-wise, Gender-wise)</option>
            <option value="iqac_assessment">IQAC Comprehensive Autonomous Assessment Report</option>
          </select>
          <Button
            variant="primary"
            size="sm"
            onClick={async () => {
              const res = await fetch(`/api/v1/autonomous-exam/reports/${reportCode}`);
              setReportData(await res.json());
            }}
          >
            Generate report
          </Button>
        </div>

        {reportData && (
          <div className="border border-[#D5DBD7] rounded p-3 bg-[#F4F6F3] text-xs space-y-2">
            <div className="font-semibold text-[#22272B]">
              {reportData.title} ({reportData.rows?.length || 0} rows)
            </div>
            <pre className="bg-white p-2 rounded border border-[#D5DBD7] overflow-x-auto max-h-56">
              {JSON.stringify(reportData.rows || [], null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
