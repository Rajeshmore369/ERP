'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, EmptyState } from '@campus-erp/ui';

export default function FacultyOnlineExamAppPage() {
  const [portal, setPortal] = useState<any>(null);
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [examDetails, setExamDetails] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadFacultyExamDetails = useCallback(async (examId: string) => {
    if (!examId) return;
    const res = await fetch(`/api/v1/online-exam/faculty/exams/${examId}`, { credentials: 'include' });
    if (res.ok) {
      setExamDetails(await res.json());
    }
  }, []);

  const loadPortal = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch('/api/v1/online-exam/faculty/portal', { credentials: 'include' });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.detail || b.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      setPortal(data);
      const firstId = selectedExamId || data?.exams?.[0]?.id || '';
      if (firstId) {
        setSelectedExamId(firstId);
        await loadFacultyExamDetails(firstId);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load Faculty App Online Exam portal.');
    }
  }, [selectedExamId, loadFacultyExamDetails]);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const toggleResultVisibility = async (examId: string, nextVal: boolean) => {
    const res = await fetch(`/api/v1/online-exam/exams/${examId}/status`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ show_result_to_students: nextVal }),
    });
    if (res.ok) {
      setMsg(nextVal ? 'Published auto-scored results to students.' : 'Hidden student result scores.');
      await loadPortal();
      await loadFacultyExamDetails(examId);
    }
  };

  const sum = portal?.summary || {};
  const ap = examDetails?.assignment_and_proctoring || {};
  const ra = examDetails?.result_and_learner_analysis || {};

  return (
    <div data-testid="faculty-online-exam-panel" className="space-y-6">
      <PageHeader
        title="Online Exam Details for Faculty (Mobile App)"
        purpose={`Phone-friendly Faculty App enhancement${
          portal?.faculty?.full_name ? ` — ${portal.faculty.full_name}` : ''
        }: monitor live online exam attempts, student ERP ID & PRN statuses, proctoring logs, question accuracy, and slow/advanced learners.`}
      />

      {error && (
        <div role="alert" className="rounded border border-[#B42318] bg-[#FCE9E7] px-4 py-2.5 text-xs text-[#B42318]">
          {error}
        </div>
      )}
      {msg && (
        <div role="status" className="rounded border border-[#1F7A4D] bg-[#E5F3EB] px-4 py-2.5 text-xs text-[#1F7A4D]">
          {msg}
        </div>
      )}

      {/* Summary KPIs */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Online exams</div>
          <div className="mt-1 text-2xl font-bold text-[#1E3A5F]">{sum.total_online_exams ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Live / Published</div>
          <div className="mt-1 text-2xl font-bold text-[#1F7A4D]">{sum.live_or_published ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Completed attempts</div>
          <div className="mt-1 text-2xl font-bold text-[#1F7A4D]">{sum.total_completed_attempts ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Proctor logs</div>
          <div className="mt-1 text-2xl font-bold text-[#E3A21A]">{sum.total_proctor_events ?? 0}</div>
        </div>
      </section>

      {/* Course Online Exams Cards */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
        <h2 className="text-base font-semibold text-[#22272B]">Course online exams</h2>
        {(portal?.exams || []).length === 0 ? (
          <EmptyState
            title="No online exams scheduled"
            description="Online quizzes and assessments created for your courses will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(portal?.exams || []).map((ex: any) => (
              <button
                key={ex.id}
                type="button"
                onClick={async () => {
                  setSelectedExamId(ex.id);
                  await loadFacultyExamDetails(ex.id);
                }}
                className={`text-left rounded-lg border p-3.5 transition-colors ${
                  String(selectedExamId) === String(ex.id)
                    ? 'border-[#1E3A5F] bg-[#E6ECF3]'
                    : 'border-[#D5DBD7] bg-[#F4F6F3]/60 hover:bg-[#F4F6F3]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1E3A5F]">{ex.course_code}</span>
                  <Badge variant={ex.status === 'published' || ex.status === 'live' ? 'success' : 'neutral'}>
                    {ex.status}
                  </Badge>
                </div>
                <div className="mt-1 text-sm font-semibold text-[#22272B]">{ex.name}</div>
                <div className="mt-1 text-xs text-[#5D676E]">
                  {ex.question_count} Qs · {ex.completed_attempts}/{ex.total_attempts} completed ·{' '}
                  {ex.proctor_events_count} proctor logs
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Mobile Exam Details Drilldown */}
      {examDetails?.exam && (
        <section
          data-testid="faculty-mobile-exam-details"
          className="rounded-lg border border-[#D5DBD7] bg-white p-4 sm:p-5 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
            <div>
              <h3 className="text-base font-bold text-[#1E3A5F]">
                {examDetails.exam.course_code} — {examDetails.exam.name}
              </h3>
              <p className="text-xs text-[#5D676E]">
                Max {examDetails.exam.max_marks} M · Avg {ra.kpis?.average_score ?? '0.00'} (
                {ra.kpis?.average_percentage ?? '0.00'}%) · Slow learners: {ra.kpis?.slow_learners_count ?? 0} ·
                Advanced: {ra.kpis?.advanced_learners_count ?? 0}
              </p>
            </div>
            <Button
              variant="secondary"
              onClick={() =>
                toggleResultVisibility(examDetails.exam.id, !examDetails.exam.show_result_to_students)
              }
            >
              {examDetails.exam.show_result_to_students ? 'Hide results from students' : 'Release results to students'}
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
            <div className="space-y-2">
              <div className="font-semibold text-[#22272B]">
                Student roster (ERP ID &amp; PRN) &amp; proctoring status
              </div>
              {(ap.students_preview || []).length === 0 ? (
                <p className="text-[#5D676E]">No assigned students yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {(ap.students_preview || []).slice(0, 8).map((s: any) => (
                    <div
                      key={s.student_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#D5DBD7] bg-[#F4F6F3]/60 px-3 py-2"
                    >
                      <div>
                        <div className="font-medium text-[#22272B]">{s.student_name}</div>
                        <div className="font-mono text-[11px] text-[#5D676E]">
                          {s.erp_id} · {s.prn}
                        </div>
                      </div>
                      <div className="text-right">
                        <Badge
                          variant={
                            s.attempt_status === 'graded' || s.attempt_status === 'submitted'
                              ? 'success'
                              : 'neutral'
                          }
                        >
                          {s.attempt_status} {s.total_marks ? `(${s.total_marks}M)` : ''}
                        </Badge>
                        {s.proctor_events_count > 0 && (
                          <div className="text-[11px] text-[#B42318]">
                            {s.proctor_events_count} proctor event(s) logged
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-[#22272B]">Question-wise facility snapshot</div>
              {(ra.question_wise_analysis || []).length === 0 ? (
                <p className="text-[#5D676E]">No questions analyzed yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {(ra.question_wise_analysis || []).map((q: any) => (
                    <div
                      key={q.question_id}
                      className="flex items-center justify-between gap-2 rounded border border-[#D5DBD7] bg-[#F4F6F3]/60 px-3 py-2"
                    >
                      <span className="line-clamp-1">
                        <strong>Q{q.seq}.</strong> {q.body}
                      </span>
                      <span className="shrink-0 font-semibold text-[#1E3A5F]">{q.accuracy_pct}% correct</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
