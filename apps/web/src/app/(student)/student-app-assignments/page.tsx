'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Button, Badge, EmptyState } from '@campus-erp/ui';

type MobileTypeFilter = 'ALL' | 'A' | 'B' | 'C' | 'REMARKS';

export default function StudentAppAssignmentsMobilePage() {
  const [filter, setFilter] = useState<MobileTypeFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [portal, setPortal] = useState<any>(null);

  // Active Mobile Card Runner
  const [activeDetail, setActiveDetail] = useState<any>(null);
  const [fileName, setFileName] = useState('mobile_type_a_upload.pdf');
  const [answers, setAnswers] = useState<Record<string, any>>({});

  const loadMobilePortal = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/v1/assignments/student/portal', { credentials: 'include' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.detail || json.message || `HTTP ${res.status}`);
      setPortal(json);
    } catch (err: any) {
      setError(err.message || 'Could not load mobile assignments');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMobilePortal();
  }, [loadMobilePortal]);

  const openMobileRunner = async (assignmentId: string) => {
    const res = await fetch(`/api/v1/assignments/student/assignments/${assignmentId}`, {
      credentials: 'include',
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      setActiveDetail(json);
      setAnswers(json.submission?.answers || {});
    }
  };

  const handleMobileSubmit = async () => {
    if (!activeDetail?.assignment) return;
    try {
      setError(null);
      const res = await fetch(
        `/api/v1/assignments/student/assignments/${activeDetail.assignment.id}/submit`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uploaded_file_name:
              activeDetail.assignment.assignment_type === 'A' ? fileName : undefined,
            answers,
          }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.detail || json.message || `HTTP ${res.status}`);
      setSuccessMsg('Submitted from Student App view');
      setActiveDetail(null);
      await loadMobilePortal();
    } catch (err: any) {
      setError(err.message || 'Mobile submit failed');
    }
  };

  const items = (portal?.assignments || []).filter((a: any) => {
    if (filter === 'REMARKS') return Boolean(a.has_remarks);
    if (filter === 'ALL') return true;
    return a.assignment_type === filter;
  });

  return (
    <div
      data-testid="student-app-assignments-panel"
      className="max-w-md mx-auto space-y-4 pb-8"
    >
      {/* Mobile App Header */}
      <div className="bg-[#23362F] text-[#E9EFEA] rounded-xl p-4 space-y-2 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase tracking-wider text-[#E3A21A] font-semibold">
            Student App · Assignments
          </span>
          <Badge variant="info">{portal?.student?.erp_id || 'Student'}</Badge>
        </div>
        <h1 className="text-lg font-bold">Assignments &amp; Internal Tests</h1>
        <p className="text-xs text-[#9DB3A7]">
          Phone-friendly Type A, Type B, and Type C submissions with instant Faculty Remarks visibility.
        </p>
      </div>

      {error && (
        <div role="alert" className="bg-[#FCE9E7] border border-[#B42318] text-[#B42318] p-3 rounded-lg text-xs">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="bg-[#E5F3EB] border border-[#1F7A4D] text-[#1F7A4D] p-3 rounded-lg text-xs">
          {successMsg}
        </div>
      )}

      {/* Touch Filter Pills (Type A, Type B, Type C, Remarks Visibility) */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'ALL', label: `All (${portal?.overview?.total_assignments ?? 0})` },
          { id: 'A', label: `Type A (${portal?.overview?.type_a_count ?? 0})` },
          { id: 'B', label: `Type B (${portal?.overview?.type_b_count ?? 0})` },
          { id: 'C', label: `Type C (${portal?.overview?.type_c_count ?? 0})` },
          { id: 'REMARKS', label: `Faculty Remarks (${portal?.overview?.with_remarks_count ?? 0})` },
        ].map((pill) => (
          <button
            key={pill.id}
            onClick={() => setFilter(pill.id as MobileTypeFilter)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              filter === pill.id
                ? 'bg-[#1E3A5F] text-white'
                : 'bg-white text-[#22272B] border border-[#D5DBD7]'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Active Mobile Runner View */}
      {activeDetail ? (
        <div className="bg-white border border-[#D5DBD7] rounded-xl p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <Badge variant="info">Type {activeDetail.assignment.assignment_type}</Badge>
            <Button variant="quiet" onClick={() => setActiveDetail(null)}>
              Back to list
            </Button>
          </div>

          <h2 className="text-base font-bold text-[#22272B]">
            {activeDetail.assignment.course_code} — {activeDetail.assignment.title}
          </h2>

          {/* Assignment Remarks Visibility for Students – Mobile App Enhancement */}
          {activeDetail.submission?.remarks_text && (
            <div
              data-testid="mobile-remarks-banner"
              className="bg-[#FBF1DA] border-l-4 border-[#E3A21A] p-3 rounded text-xs text-[#22272B] space-y-1"
            >
              <div className="font-bold text-[#22272B]">Faculty Remarks &amp; Evaluation Note</div>
              <p>{activeDetail.submission.remarks_text}</p>
              {activeDetail.submission.graded_at_ist && (
                <div className="text-[11px] text-[#5D676E]">
                  Updated: {activeDetail.submission.graded_at_ist}
                </div>
              )}
            </div>
          )}

          {activeDetail.assignment.assignment_type === 'A' && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#5D676E]">
                Type A Solution File
              </label>
              <input
                aria-label="Mobile Type A solution file"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                disabled={!activeDetail.can_submit}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
              />
            </div>
          )}

          {(activeDetail.questions || []).map((q: any) => (
            <div key={q.question_id} className="border border-[#D5DBD7] rounded-lg p-3 space-y-2">
              <div className="text-xs font-semibold text-[#1E3A5F]">
                Q{q.seq}. ({q.marks}M)
              </div>
              <p className="text-sm text-[#22272B]">{q.body}</p>
              {Array.isArray(q.options) && q.options.length > 0 ? (
                <div className="space-y-1">
                  {q.options.map((o: any) => (
                    <label key={o.key} className="flex items-center gap-2 text-xs py-1">
                      <input
                        type="radio"
                        name={`mob_q_${q.question_id}`}
                        disabled={!activeDetail.can_submit}
                        checked={String(answers[q.question_id] || '') === String(o.key)}
                        onChange={() =>
                          setAnswers((prev) => ({ ...prev, [q.question_id]: o.key }))
                        }
                      />
                      <span>
                        <strong>{o.key}:</strong> {o.text}
                      </span>
                    </label>
                  ))}
                </div>
              ) : (
                <textarea
                  rows={2}
                  disabled={!activeDetail.can_submit}
                  value={answers[q.question_id] || ''}
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, [q.question_id]: e.target.value }))
                  }
                  placeholder="Enter your answer..."
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm"
                />
              )}
            </div>
          ))}

          {activeDetail.can_submit && (
            <Button variant="primary" onClick={handleMobileSubmit}>
              Submit Type {activeDetail.assignment.assignment_type}
            </Button>
          )}
        </div>
      ) : loading ? (
        <p className="text-xs text-[#5D676E] text-center py-6">Loading mobile assignments...</p>
      ) : items.length === 0 ? (
        <EmptyState
          title="No assignments in this tab"
          description="Switch filter pills above to inspect Type A, Type B, Type C, or remarked submissions."
        />
      ) : (
        <div className="space-y-3">
          {items.map((a: any) => (
            <div
              key={a.assignment_id}
              className="bg-white border border-[#D5DBD7] rounded-xl p-3.5 space-y-2.5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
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
                </div>
                <span className="text-xs font-bold text-[#1E3A5F]">
                  {a.marks !== null ? `${a.marks}/${a.max_marks}` : `${a.max_marks}M`}
                </span>
              </div>

              <div>
                <h2 className="text-sm font-bold text-[#22272B]">
                  {a.course_code} — {a.title}
                </h2>
                <div className="text-[11px] text-[#5D676E]">Due: {a.due_at_ist || 'Open'}</div>
              </div>

              {/* Assignment Remarks Visibility for Students – Mobile App Enhancement */}
              {a.remarks_text && (
                <div
                  data-testid="mobile-remarks-banner"
                  className="bg-[#FBF1DA] border-l-4 border-[#E3A21A] px-3 py-2 rounded text-xs text-[#22272B]"
                >
                  <span className="font-bold">Faculty Remarks: </span>
                  {a.remarks_text}
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                {a.learner_level ? (
                  <span className="text-[11px] font-semibold text-[#1F7A4D]">{a.learner_level}</span>
                ) : (
                  <span className="text-[11px] text-[#5D676E]">{a.term_name}</span>
                )}
                <Button variant="primary" onClick={() => openMobileRunner(a.assignment_id)}>
                  {a.submission_status === 'change_requested'
                    ? 'Resubmit'
                    : a.can_submit
                    ? 'Open & solve'
                    : 'View details'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
