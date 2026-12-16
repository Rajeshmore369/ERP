'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, EmptyState } from '@campus-erp/ui';

export default function StudentAppOnlineExamPage() {
  const [portal, setPortal] = useState<any>(null);
  const [selectedTermId, setSelectedTermId] = useState<string>('all');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('all');
  const [selectedExamDetails, setSelectedExamDetails] = useState<any>(null);
  const [activeAttempt, setActiveAttempt] = useState<any>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAppPortal = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch('/api/v1/online-exam/student/portal', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setPortal(data);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load Student App Online Exam view.');
    }
  }, []);

  useEffect(() => {
    loadAppPortal();
  }, [loadAppPortal]);

  const viewDetails = async (examId: string) => {
    const res = await fetch(`/api/v1/online-exam/student/exams/${examId}`, { credentials: 'include' });
    if (res.ok) {
      setActiveAttempt(null);
      setSelectedExamDetails(await res.json());
    }
  };

  const startMobileExam = async (examId: string) => {
    setError(null);
    const res = await fetch(`/api/v1/online-exam/student/exams/${examId}/start`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_mobile: true, client_info: { surface: 'student_app_mobile_web' } }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.detail || json.message || 'Cannot launch exam on mobile');
      return;
    }
    const init: Record<string, any> = {};
    for (const q of json.questions || []) {
      if (q.saved_response?.answer !== undefined) init[q.question_id] = q.saved_response.answer;
    }
    setAnswers(init);
    setStepIdx(0);
    setSelectedExamDetails(null);
    setActiveAttempt(json);
  };

  const submitMobileExam = async () => {
    if (!activeAttempt) return;
    const payloadAnswers = Object.entries(answers).map(([question_id, val]) => ({
      question_id,
      response: { answer: val },
    }));
    const res = await fetch(`/api/v1/online-exam/student/attempts/${activeAttempt.attempt_id}/submit`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers: payloadAnswers, client_info: { submitted_from: 'student_app' } }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      const exId = activeAttempt.exam_id;
      setActiveAttempt(null);
      setMsg(
        json.total_marks !== null
          ? `Auto-scored: ${json.total_marks}/${json.max_marks} (${json.percentage}%).`
          : 'Submitted online exam!'
      );
      await loadAppPortal();
      await viewDetails(exId);
    }
  };

  const semesters = portal?.semesters || [];
  const filteredAssessments = (portal?.assessments || []).filter((a: any) => {
    if (selectedTermId !== 'all' && String(a.term_id) !== selectedTermId) return false;
    if (selectedCourseId !== 'all' && String(a.course_id) !== selectedCourseId) return false;
    return true;
  });

  const curQ = activeAttempt?.questions?.[stepIdx] || null;

  return (
    <div data-testid="student-app-online-exam-panel" className="max-w-xl mx-auto space-y-5">
      <PageHeader
        title="Online Exam (Student App)"
        purpose="Phone-friendly Student App view: browse semesters and courses, view exam details, and solve mobile-enabled online assessments."
      />

      {error && (
        <div role="alert" className="rounded border border-[#B42318] bg-[#FCE9E7] px-3.5 py-2.5 text-xs text-[#B42318]">
          {error}
        </div>
      )}
      {msg && (
        <div role="status" className="rounded border border-[#1F7A4D] bg-[#E5F3EB] px-3.5 py-2.5 text-xs text-[#1F7A4D]">
          {msg}
        </div>
      )}

      {/* 1. View Semesters and Courses */}
      <section className="rounded-xl border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#22272B]">Semesters &amp; courses</h2>
          {selectedCourseId !== 'all' && (
            <button
              type="button"
              onClick={() => {
                setSelectedTermId('all');
                setSelectedCourseId('all');
              }}
              className="text-xs font-medium text-[#1E3A5F] underline"
            >
              Show all courses
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSelectedTermId('all');
              setSelectedCourseId('all');
            }}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              selectedTermId === 'all' ? 'bg-[#23362F] text-white' : 'bg-[#F4F6F3] text-[#22272B]'
            }`}
          >
            All semesters
          </button>
          {semesters.map((sem: any) => (
            <button
              key={sem.term_id}
              type="button"
              onClick={() => {
                setSelectedTermId(String(sem.term_id));
                setSelectedCourseId('all');
              }}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                selectedTermId === String(sem.term_id) ? 'bg-[#23362F] text-white' : 'bg-[#F4F6F3] text-[#22272B]'
              }`}
            >
              {sem.term_name} ({sem.academic_year_label})
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {semesters
            .filter((s: any) => selectedTermId === 'all' || String(s.term_id) === selectedTermId)
            .flatMap((s: any) => s.courses || [])
            .map((crs: any) => (
              <button
                key={crs.course_id}
                type="button"
                onClick={() => setSelectedCourseId(String(crs.course_id))}
                className={`text-left rounded-lg border p-3 transition-colors ${
                  selectedCourseId === String(crs.course_id)
                    ? 'border-[#1E3A5F] bg-[#E6ECF3]'
                    : 'border-[#D5DBD7] bg-[#F4F6F3]/60 hover:bg-[#F4F6F3]'
                }`}
              >
                <div className="text-xs font-bold text-[#1E3A5F]">{crs.course_code}</div>
                <div className="text-xs font-medium text-[#22272B] line-clamp-1">{crs.course_title}</div>
                <div className="mt-1 text-[11px] text-[#5D676E]">
                  {crs.pending_exams} active · {crs.completed_exams} completed
                </div>
              </button>
            ))}
        </div>
      </section>

      {/* 2. Mobile Solve Exam Runner */}
      {activeAttempt && curQ && (
        <section className="rounded-xl border-2 border-[#1E3A5F] bg-white p-4 shadow-md space-y-4">
          <div className="flex items-center justify-between border-b border-[#D5DBD7] pb-2.5">
            <div className="text-sm font-bold text-[#1E3A5F]">{activeAttempt.exam_name}</div>
            <Badge variant="info">
              {stepIdx + 1} / {activeAttempt.questions.length}
            </Badge>
          </div>
          <div className="text-sm font-medium text-[#22272B]">
            Q{stepIdx + 1}. {curQ.body} ({curQ.marks}M)
          </div>

          {curQ.qtype === 'mcq_single' && Array.isArray(curQ.options) && (
            <div className="space-y-2">
              {curQ.options.map((o: any) => (
                <label
                  key={o.key}
                  className="flex items-center gap-2 rounded-lg border border-[#D5DBD7] p-3 text-xs cursor-pointer"
                >
                  <input
                    type="radio"
                    name={`mob_q_${curQ.question_id}`}
                    checked={answers[curQ.question_id] === o.key}
                    onChange={() => setAnswers((p) => ({ ...p, [curQ.question_id]: o.key }))}
                  />
                  <span>
                    <strong>{o.key}.</strong> {o.text}
                  </span>
                </label>
              ))}
            </div>
          )}

          {curQ.qtype === 'mcq_multi' && Array.isArray(curQ.options) && (
            <div className="space-y-2">
              {curQ.options.map((o: any) => {
                const cur: string[] = Array.isArray(answers[curQ.question_id]) ? answers[curQ.question_id] : [];
                return (
                  <label
                    key={o.key}
                    className="flex items-center gap-2 rounded-lg border border-[#D5DBD7] p-3 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={cur.includes(o.key)}
                      onChange={(e) =>
                        setAnswers((p) => ({
                          ...p,
                          [curQ.question_id]: e.target.checked
                            ? [...cur, o.key]
                            : cur.filter((x) => x !== o.key),
                        }))
                      }
                    />
                    <span>
                      <strong>{o.key}.</strong> {o.text}
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {curQ.qtype === 'true_false' && (
            <div className="grid grid-cols-2 gap-2">
              {[
                { val: true, label: 'True' },
                { val: false, label: 'False' },
              ].map((opt) => (
                <button
                  key={String(opt.val)}
                  type="button"
                  onClick={() => setAnswers((p) => ({ ...p, [curQ.question_id]: opt.val }))}
                  className={`rounded-lg border py-2.5 text-xs font-semibold ${
                    String(answers[curQ.question_id]) === String(opt.val)
                      ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                      : 'border-[#D5DBD7] bg-[#F4F6F3] text-[#22272B]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {(curQ.qtype === 'one_word' || curQ.qtype === 'numeric' || curQ.qtype === 'descriptive') && (
            <input
              type="text"
              aria-label="Mobile answer input"
              placeholder="Type your answer..."
              value={answers[curQ.question_id] ?? ''}
              onChange={(e) => setAnswers((p) => ({ ...p, [curQ.question_id]: e.target.value }))}
              className="w-full rounded-lg border border-[#D5DBD7] px-3 py-2.5 text-sm"
            />
          )}

          <div className="flex items-center justify-between pt-2">
            <Button
              variant="secondary"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            >
              Back
            </Button>
            {stepIdx < activeAttempt.questions.length - 1 ? (
              <Button onClick={() => setStepIdx((i) => i + 1)}>Next question</Button>
            ) : (
              <Button onClick={submitMobileExam}>Submit exam</Button>
            )}
          </div>
        </section>
      )}

      {/* 3. Mobile View Exam Details */}
      {selectedExamDetails && !activeAttempt && (
        <section className="rounded-xl border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#1E3A5F]">{selectedExamDetails.exam.name}</span>
            <Button variant="quiet" onClick={() => setSelectedExamDetails(null)}>
              Close
            </Button>
          </div>
          <div className="text-[#5D676E]">
            {selectedExamDetails.exam.course_code} · {selectedExamDetails.exam.duration_min} mins · Max{' '}
            {selectedExamDetails.exam.max_marks}M
          </div>
          <p className="text-[#22272B]">{selectedExamDetails.exam.instructions}</p>
          {selectedExamDetails.attempt?.total_marks !== null && selectedExamDetails.attempt?.total_marks !== undefined && (
            <div className="rounded bg-[#E5F3EB] px-3 py-2 font-semibold text-[#1F7A4D]">
              Score: {selectedExamDetails.attempt.total_marks} / {selectedExamDetails.exam.max_marks} (
              {selectedExamDetails.attempt.percentage}%)
            </div>
          )}
        </section>
      )}

      {/* 4. Mobile Assessments Cards */}
      <section className="space-y-2.5">
        {filteredAssessments.length === 0 ? (
          <EmptyState
            title="No online exams for this selection"
            description="Switch semester or course above to view assigned online assessments."
          />
        ) : (
          filteredAssessments.map((a: any) => (
            <div key={a.exam_id} className="rounded-xl border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#1E3A5F]">{a.course_code}</span>
                <Badge variant={a.can_solve ? 'attention' : 'success'}>{a.attempt_status}</Badge>
              </div>
              <div className="text-sm font-semibold text-[#22272B]">{a.exam_name}</div>
              <div className="text-xs text-[#5D676E]">
                {a.duration_min ?? 45} mins · {a.max_marks} Marks
                {a.percentage !== null && ` · Scored ${a.percentage}%`}
              </div>
              <div className="flex gap-2 pt-1">
                <Button variant="secondary" onClick={() => viewDetails(a.exam_id)}>
                  View details
                </Button>
                {a.can_solve && <Button onClick={() => startMobileExam(a.exam_id)}>Solve exam</Button>}
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
