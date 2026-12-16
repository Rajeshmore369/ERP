'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, EmptyState } from '@campus-erp/ui';

type StudentTypeTab = 'overview' | 'A' | 'B' | 'C';

export default function StudentAssignmentsWebPage() {
  const [activeTab, setActiveTab] = useState<StudentTypeTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [portal, setPortal] = useState<any>(null);

  // Active Solver / Submission Drawer
  const [solverOpen, setSolverOpen] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [uploadFileName, setUploadFileName] = useState('student_type_a_solution.pdf');
  const [notesText, setNotesText] = useState('');
  const [questionAnswers, setQuestionAnswers] = useState<Record<string, any>>({});

  const fetchPortal = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/v1/assignments/student/portal', { credentials: 'include' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.detail || json.message || `HTTP ${res.status}`);
      }
      setPortal(json);
    } catch (err: any) {
      setError(err.message || 'Failed to load student assignments');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPortal();
  }, [fetchPortal]);

  const openAssignmentRunner = async (assignmentId: string) => {
    try {
      setError(null);
      setSuccessMsg(null);
      const res = await fetch(`/api/v1/assignments/student/assignments/${assignmentId}`, {
        credentials: 'include',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.detail || json.message || `HTTP ${res.status}`);
      setDetail(json);
      const existingAns = json.submission?.answers || {};
      const initMap: Record<string, any> = {};
      if (Array.isArray(existingAns.items)) {
        for (const it of existingAns.items) {
          initMap[String(it.question_id)] = it.answer;
        }
      } else if (typeof existingAns === 'object') {
        Object.assign(initMap, existingAns);
      }
      setQuestionAnswers(initMap);
      setNotesText(existingAns.note || '');
      setSolverOpen(true);
    } catch (err: any) {
      setError(err.message || 'Could not load assignment details');
    }
  };

  const handleSubmitWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail?.assignment) return;
    try {
      setError(null);
      const items = Object.entries(questionAnswers).map(([qid, ans]) => ({
        question_id: qid,
        answer: ans,
      }));
      const payload: Record<string, any> = {
        uploaded_file_name:
          detail.assignment.assignment_type === 'A' ? uploadFileName.trim() || 'solution.pdf' : undefined,
        answers: {
          note: notesText,
          items,
          ...questionAnswers,
        },
      };
      const res = await fetch(`/api/v1/assignments/student/assignments/${detail.assignment.id}/submit`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.detail || json.message || `Submit failed (${res.status})`);
      setSuccessMsg(`Submitted '${detail.assignment.title}' successfully.`);
      setSolverOpen(false);
      await fetchPortal();
    } catch (err: any) {
      setError(err.message || 'Submission failed');
    }
  };

  const ov = portal?.overview || {};
  const visibleList =
    activeTab === 'overview'
      ? portal?.assignments || []
      : (portal?.assignments || []).filter((a: any) => a.assignment_type === activeTab);

  return (
    <div data-testid="student-assignments-panel" className="space-y-6">
      <PageHeader
        title="Assignments & Internal Tests (Student Web)"
        purpose="View Assignment Overview, download Type A files, answer Type B descriptive questions, solve Type C objective tests, and respond to faculty change requests."
      />

      {error && (
        <div role="alert" className="bg-[#FCE9E7] border border-[#B42318] text-[#B42318] px-4 py-3 rounded text-sm">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="bg-[#E5F3EB] border border-[#1F7A4D] text-[#1F7A4D] px-4 py-3 rounded text-sm">
          {successMsg}
        </div>
      )}

      {/* Assignment Overview KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
          <div className="text-xs text-[#5D676E]">Total Assigned</div>
          <div className="text-xl font-bold text-[#22272B] mt-1">{ov.total_assignments ?? 0}</div>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
          <div className="text-xs text-[#5D676E]">Type A (File Upload)</div>
          <div className="text-xl font-bold text-[#1E3A5F] mt-1">{ov.type_a_count ?? 0}</div>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
          <div className="text-xs text-[#5D676E]">Type B (Descriptive)</div>
          <div className="text-xl font-bold text-[#1E3A5F] mt-1">{ov.type_b_count ?? 0}</div>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
          <div className="text-xs text-[#5D676E]">Type C (Objective)</div>
          <div className="text-xl font-bold text-[#1E3A5F] mt-1">{ov.type_c_count ?? 0}</div>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
          <div className="text-xs text-[#5D676E]">Change Requested</div>
          <div className="text-xl font-bold text-[#E3A21A] mt-1">{ov.change_requested_count ?? 0}</div>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
          <div className="text-xs text-[#5D676E]">Graded</div>
          <div className="text-xl font-bold text-[#1F7A4D] mt-1">{ov.graded_count ?? 0}</div>
        </div>
      </div>

      {/* Sub-navigation Tabs: Overview, Type A, Type B, Type C */}
      <div role="tablist" aria-label="Student assignment types" className="flex flex-wrap gap-2 border-b border-[#D5DBD7] pb-2">
        {[
          { id: 'overview', label: 'Assignment Overview (All)' },
          { id: 'A', label: 'Type A Assignment (File Upload)' },
          { id: 'B', label: 'Type B Assignment (Descriptive)' },
          { id: 'C', label: 'Type C Assignment (Objective)' },
        ].map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={activeTab === t.id}
            onClick={() => setActiveTab(t.id as StudentTypeTab)}
            className={`px-3.5 py-2 rounded-t text-sm font-medium ${
              activeTab === t.id
                ? 'bg-[#1E3A5F] text-white'
                : 'bg-white text-[#22272B] border border-[#D5DBD7] hover:bg-[#E6ECF3]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Assignment Cards */}
      {loading ? (
        <p className="text-sm text-[#5D676E] py-8 text-center">Loading assignments...</p>
      ) : visibleList.length === 0 ? (
        <EmptyState
          title="No assignments in this view"
          description="Assigned Type A, Type B, and Type C internal assessments will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleList.map((a: any) => (
            <div key={a.assignment_id} className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="info">Type {a.assignment_type}</Badge>
                  <Badge
                    variant={
                      a.submission_status === 'graded'
                        ? 'success'
                        : a.submission_status === 'change_requested'
                        ? 'attention'
                        : 'neutral'
                    }
                  >
                    {a.submission_status}
                  </Badge>
                  {a.is_remedial && <Badge variant="attention">Remedial</Badge>}
                </div>
                <span className="text-xs font-semibold text-[#1E3A5F]">{a.max_marks} Marks</span>
              </div>

              <div>
                <h2 className="text-base font-semibold text-[#22272B]">
                  {a.course_code} — {a.title}
                </h2>
                <p className="text-xs text-[#5D676E]">
                  {a.term_name} · Due: {a.due_at_ist || 'Open'}
                </p>
              </div>

              {a.reference_file_name && (
                <div className="text-xs bg-[#F4F6F3] px-3 py-1.5 rounded border border-[#D5DBD7]">
                  Reference Brief: <strong>{a.reference_file_name}</strong>
                </div>
              )}

              {a.submission_status === 'graded' && (
                <div className="bg-[#E5F3EB] border border-[#1F7A4D]/40 p-2.5 rounded text-xs text-[#22272B]">
                  Score: <strong>{a.marks} / {a.max_marks}</strong> ({a.grade}) ·{' '}
                  <strong>{a.learner_level}</strong>
                </div>
              )}

              {a.remarks_text && (
                <div className="bg-[#FBF1DA] border border-[#E3A21A] p-2.5 rounded text-xs text-[#22272B]">
                  <strong>Faculty Remarks:</strong> {a.remarks_text}
                </div>
              )}

              <div className="flex justify-end">
                <Button variant="primary" onClick={() => openAssignmentRunner(a.assignment_id)}>
                  {a.submission_status === 'change_requested'
                    ? 'Revise & resubmit'
                    : a.can_submit
                    ? `Solve Type ${a.assignment_type}`
                    : 'View submission & remarks'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SideSheet: Solve / Submit Type A, Type B, or Type C Assignment */}
      <SideSheet
        isOpen={solverOpen}
        onClose={() => setSolverOpen(false)}
        title={detail ? `${detail.assignment.course_code} — ${detail.assignment.title}` : 'Assignment'}
        subtitle={
          detail
            ? `Type ${detail.assignment.assignment_type} · Max ${detail.assignment.max_marks} Marks · Due ${
                detail.assignment.due_at_ist || 'Open'
              }`
            : ''
        }
      >
        {detail && (
          <form onSubmit={handleSubmitWork} className="space-y-4">
            {detail.assignment.instructions && (
              <div className="bg-[#F4F6F3] p-3 rounded border border-[#D5DBD7] text-xs text-[#22272B]">
                {detail.assignment.instructions}
              </div>
            )}

            {detail.submission?.remarks_text && (
              <div className="bg-[#FBF1DA] border border-[#E3A21A] p-3 rounded text-xs text-[#22272B]">
                <strong>Faculty Remarks:</strong> {detail.submission.remarks_text}
              </div>
            )}

            {detail.assignment.assignment_type === 'A' && (
              <div className="space-y-2">
                {detail.assignment.file_name && (
                  <div className="text-xs text-[#1E3A5F] font-medium">
                    Attached Problem Sheet: {detail.assignment.file_name}
                  </div>
                )}
                <label className="block text-xs font-semibold text-[#5D676E]">
                  Upload Solution File (PDF / Document)
                </label>
                <input
                  aria-label="Solution file name"
                  value={uploadFileName}
                  onChange={(e) => setUploadFileName(e.target.value)}
                  disabled={!detail.can_submit}
                  className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
                />
                <textarea
                  rows={2}
                  value={notesText}
                  onChange={(e) => setNotesText(e.target.value)}
                  disabled={!detail.can_submit}
                  placeholder="Optional submission note..."
                  className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
                />
              </div>
            )}

            {(detail.questions || []).map((q: any) => (
              <div key={q.question_id} className="border border-[#D5DBD7] rounded p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#1E3A5F]">Question {q.seq}</span>
                  <Badge variant="neutral">{q.marks} Marks</Badge>
                </div>
                <p className="text-sm text-[#22272B]">{q.body}</p>

                {q.qtype === 'descriptive' ? (
                  <textarea
                    rows={3}
                    aria-label={`Answer for question ${q.seq}`}
                    value={questionAnswers[q.question_id] || ''}
                    onChange={(e) =>
                      setQuestionAnswers((prev) => ({ ...prev, [q.question_id]: e.target.value }))
                    }
                    disabled={!detail.can_submit}
                    placeholder="Write your descriptive answer..."
                    className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
                  />
                ) : Array.isArray(q.options) && q.options.length > 0 ? (
                  <div className="space-y-1.5">
                    {q.options.map((opt: any) => (
                      <label key={opt.key} className="flex items-center gap-2 text-sm text-[#22272B]">
                        <input
                          type={q.qtype === 'mcq_multi' ? 'checkbox' : 'radio'}
                          name={`q_${q.question_id}`}
                          disabled={!detail.can_submit}
                          checked={
                            q.qtype === 'mcq_multi'
                              ? Array.isArray(questionAnswers[q.question_id]) &&
                                questionAnswers[q.question_id].includes(opt.key)
                              : String(questionAnswers[q.question_id] || '') === String(opt.key)
                          }
                          onChange={(e) => {
                            if (q.qtype === 'mcq_multi') {
                              const cur = Array.isArray(questionAnswers[q.question_id])
                                ? questionAnswers[q.question_id]
                                : [];
                              const next = e.target.checked
                                ? [...cur, opt.key]
                                : cur.filter((k: string) => k !== opt.key);
                              setQuestionAnswers((prev) => ({ ...prev, [q.question_id]: next }));
                            } else {
                              setQuestionAnswers((prev) => ({ ...prev, [q.question_id]: opt.key }));
                            }
                          }}
                        />
                        <span>
                          <strong>{opt.key}.</strong> {opt.text}
                        </span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <input
                    aria-label={`Answer for question ${q.seq}`}
                    value={questionAnswers[q.question_id] || ''}
                    onChange={(e) =>
                      setQuestionAnswers((prev) => ({ ...prev, [q.question_id]: e.target.value }))
                    }
                    disabled={!detail.can_submit}
                    placeholder="Type exact answer..."
                    className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
                  />
                )}
              </div>
            ))}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setSolverOpen(false)}>
                Close
              </Button>
              {detail.can_submit && (
                <Button type="submit" variant="primary">
                  Submit assignment
                </Button>
              )}
            </div>
          </form>
        )}
      </SideSheet>
    </div>
  );
}
