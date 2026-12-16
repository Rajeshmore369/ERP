'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, EmptyState } from '@campus-erp/ui';

export default function StudentOnlineExamPage() {
  const [portal, setPortal] = useState<any>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'live' | 'completed' | 'remedial'>('all');
  const [detailsView, setDetailsView] = useState<any>(null);
  const [activeAttempt, setActiveAttempt] = useState<any>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answersMap, setAnswersMap] = useState<Record<string, any>>({});
  const [proctorLogCount, setProctorLogCount] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(2700);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPortal = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch('/api/v1/online-exam/student/portal', { credentials: 'include' });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.detail || b.message || `HTTP ${res.status}`);
      }
      setPortal(await res.json());
    } catch (err: any) {
      setError(err.message || 'Unable to load Online Exam student portal.');
    }
  }, []);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  // Countdown timer during active exam attempt
  useEffect(() => {
    if (!activeAttempt) return;
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [activeAttempt]);

  // Automatic tab_switch proctoring logger when exam has proctoring enabled (never auto-fails!)
  useEffect(() => {
    if (!activeAttempt || !activeAttempt.proctoring) return;
    const onVisibility = async () => {
      if (document.visibilityState === 'hidden') {
        try {
          await fetch(`/api/v1/online-exam/student/attempts/${activeAttempt.attempt_id}/proctor-events`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ kind: 'tab_switch' }),
          });
          setProctorLogCount((c) => c + 1);
        } catch {
          // Non-blocking proctor log
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [activeAttempt]);

  const openExamDetails = async (examId: string) => {
    try {
      setError(null);
      const res = await fetch(`/api/v1/online-exam/student/exams/${examId}`, { credentials: 'include' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail || json.message || 'Failed to load exam details');
      setActiveAttempt(null);
      setDetailsView(json);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const startSolvingExam = async (examId: string) => {
    try {
      setError(null);
      setMsg(null);
      const res = await fetch(`/api/v1/online-exam/student/exams/${examId}/start`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_mobile: false, client_info: { surface: 'student_web' } }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail || json.message || 'Cannot start exam');

      const initialAnswers: Record<string, any> = {};
      for (const q of json.questions || []) {
        if (q.saved_response?.answer !== undefined) {
          initialAnswers[q.question_id] = q.saved_response.answer;
        }
      }
      setAnswersMap(initialAnswers);
      setCurrentIdx(0);
      setProctorLogCount(0);
      setRemainingSeconds((Number(json.duration_min) || 45) * 60);
      setDetailsView(null);
      setActiveAttempt(json);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const setQuestionAnswer = (questionId: string, val: any) => {
    setAnswersMap((prev) => ({ ...prev, [questionId]: val }));
  };

  const saveCurrentAnswer = async (questionId: string) => {
    if (!activeAttempt) return;
    await fetch(`/api/v1/online-exam/student/attempts/${activeAttempt.attempt_id}/answer`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question_id: questionId,
        response: { answer: answersMap[questionId] ?? null },
      }),
    });
    setMsg('Saved answer draft.');
  };

  const recordProctorSnapshot = async (kind: 'snapshot' | 'tab_switch') => {
    if (!activeAttempt) return;
    await fetch(`/api/v1/online-exam/student/attempts/${activeAttempt.attempt_id}/proctor-events`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind,
        ...(kind === 'snapshot' ? { snapshot_file_name: `webcam_check_${Date.now()}.jpg` } : {}),
      }),
    });
    setProctorLogCount((c) => c + 1);
    setMsg(`Logged proctoring event (${kind}). Exam continues normally — proctoring never auto-fails.`);
  };

  const submitExam = async () => {
    if (!activeAttempt) return;
    try {
      setError(null);
      const answers = Object.entries(answersMap).map(([question_id, val]) => ({
        question_id,
        response: { answer: val },
      }));
      const res = await fetch(`/api/v1/online-exam/student/attempts/${activeAttempt.attempt_id}/submit`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers, client_info: { submitted_from: 'student_web' } }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail || json.message || 'Submission failed');
      const examId = activeAttempt.exam_id;
      setActiveAttempt(null);
      setMsg(
        json.total_marks !== null
          ? `Submitted & auto-scored! Score: ${json.total_marks} / ${json.max_marks} (${json.percentage}%).`
          : 'Submitted online exam successfully!'
      );
      await loadPortal();
      await openExamDetails(examId);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const ov = portal?.overview || {};
  const assessments = (portal?.assessments || []).filter((a: any) => {
    if (filterMode === 'live') return a.can_solve;
    if (filterMode === 'completed') return a.attempt_status === 'submitted' || a.attempt_status === 'graded';
    if (filterMode === 'remedial') return a.is_remedial;
    return true;
  });

  const currentQuestion = activeAttempt?.questions?.[currentIdx] || null;
  const minsLeft = Math.floor(remainingSeconds / 60);
  const secsLeft = remainingSeconds % 60;

  return (
    <div data-testid="student-online-exam-panel" className="space-y-6">
      <PageHeader
        title="Online exams & remedial assessments"
        purpose={`Student Web Portal${
          portal?.student ? ` — ${portal.student.full_name} (${portal.student.erp_id} · ${portal.student.prn})` : ''
        }: view assigned online exams, instructions, proctoring status, solve objective papers, and review auto-scored results.`}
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

      {/* 1. Modules/ Online Exam Overview */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Assigned exams</div>
          <div className="mt-1 text-2xl font-bold text-[#1E3A5F]">{ov.total_assigned ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Available to solve</div>
          <div className="mt-1 text-2xl font-bold text-[#E3A21A]">{ov.available_to_solve ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Completed</div>
          <div className="mt-1 text-2xl font-bold text-[#1F7A4D]">{ov.completed_count ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Remedial assignments</div>
          <div className="mt-1 text-2xl font-bold text-[#1E3A5F]">{ov.remedial_count ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm col-span-2 sm:col-span-1">
          <div className="text-xs text-[#5D676E]">Average score %</div>
          <div className="mt-1 text-2xl font-bold text-[#1F7A4D]">{ov.average_percentage ?? '0.00'}%</div>
        </div>
      </section>

      {/* 2. Solve Exam Active Runner */}
      {activeAttempt && currentQuestion && (
        <section
          data-testid="student-solve-exam-runner"
          className="rounded-lg border-2 border-[#1E3A5F] bg-white p-4 sm:p-6 shadow-md space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DBD7] pb-3">
            <div>
              <h2 className="text-lg font-bold text-[#1E3A5F]">{activeAttempt.exam_name}</h2>
              <p className="text-xs text-[#5D676E]">
                Question {currentIdx + 1} of {activeAttempt.questions.length} · Max {activeAttempt.max_marks} Marks
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="attention">
                Time left: {String(minsLeft).padStart(2, '0')}:{String(secsLeft).padStart(2, '0')}
              </Badge>
              {activeAttempt.proctoring && (
                <Badge variant="info">Proctoring active ({proctorLogCount} logged · never auto-fails)</Badge>
              )}
              {activeAttempt.proctoring && (
                <Button variant="quiet" onClick={() => recordProctorSnapshot('snapshot')}>
                  Capture proctor check
                </Button>
              )}
            </div>
          </div>

          {/* Question Palette */}
          <div className="flex flex-wrap gap-1.5" aria-label="Question navigator">
            {activeAttempt.questions.map((q: any, idx: number) => {
              const answered =
                answersMap[q.question_id] !== undefined &&
                answersMap[q.question_id] !== '' &&
                (!Array.isArray(answersMap[q.question_id]) || answersMap[q.question_id].length > 0);
              return (
                <button
                  key={q.question_id}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  className={`h-8 w-8 rounded text-xs font-semibold border ${
                    idx === currentIdx
                      ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                      : answered
                      ? 'bg-[#E5F3EB] text-[#1F7A4D] border-[#1F7A4D]'
                      : 'bg-[#F4F6F3] text-[#22272B] border-[#D5DBD7]'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          {/* Current Question Prompt & Objective Answer Control */}
          <div className="rounded-md border border-[#D5DBD7] bg-[#F4F6F3]/60 p-4 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="text-sm font-semibold text-[#22272B]">
                Q{currentIdx + 1}. {currentQuestion.body}
              </div>
              <Badge variant="neutral">{currentQuestion.marks} M</Badge>
            </div>

            {currentQuestion.qtype === 'mcq_single' && Array.isArray(currentQuestion.options) && (
              <div className="space-y-2">
                {currentQuestion.options.map((opt: any) => (
                  <label
                    key={opt.key}
                    className="flex items-center gap-2.5 rounded border border-[#D5DBD7] bg-white px-3 py-2.5 text-sm cursor-pointer hover:bg-[#E6ECF3]"
                  >
                    <input
                      type="radio"
                      name={`q_${currentQuestion.question_id}`}
                      checked={answersMap[currentQuestion.question_id] === opt.key}
                      onChange={() => setQuestionAnswer(currentQuestion.question_id, opt.key)}
                    />
                    <span>
                      <strong>{opt.key}.</strong> {opt.text}
                    </span>
                  </label>
                ))}
              </div>
            )}

            {currentQuestion.qtype === 'mcq_multi' && Array.isArray(currentQuestion.options) && (
              <div className="space-y-2">
                {currentQuestion.options.map((opt: any) => {
                  const curArr: string[] = Array.isArray(answersMap[currentQuestion.question_id])
                    ? answersMap[currentQuestion.question_id]
                    : [];
                  const checked = curArr.includes(opt.key);
                  return (
                    <label
                      key={opt.key}
                      className="flex items-center gap-2.5 rounded border border-[#D5DBD7] bg-white px-3 py-2.5 text-sm cursor-pointer hover:bg-[#E6ECF3]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...curArr, opt.key]
                            : curArr.filter((x) => x !== opt.key);
                          setQuestionAnswer(currentQuestion.question_id, next);
                        }}
                      />
                      <span>
                        <strong>{opt.key}.</strong> {opt.text}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {currentQuestion.qtype === 'true_false' && (
              <div className="flex flex-wrap gap-3">
                {[
                  { key: true, label: 'True' },
                  { key: false, label: 'False' },
                ].map((opt) => (
                  <label
                    key={String(opt.key)}
                    className="flex items-center gap-2 rounded border border-[#D5DBD7] bg-white px-4 py-2.5 text-sm cursor-pointer hover:bg-[#E6ECF3]"
                  >
                    <input
                      type="radio"
                      name={`q_${currentQuestion.question_id}`}
                      checked={String(answersMap[currentQuestion.question_id]) === String(opt.key)}
                      onChange={() => setQuestionAnswer(currentQuestion.question_id, opt.key)}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            )}

            {(currentQuestion.qtype === 'one_word' ||
              currentQuestion.qtype === 'numeric' ||
              currentQuestion.qtype === 'descriptive') && (
              <div>
                <input
                  type={currentQuestion.qtype === 'numeric' ? 'number' : 'text'}
                  aria-label="Enter your answer"
                  placeholder={
                    currentQuestion.qtype === 'numeric'
                      ? 'Enter exact numeric answer...'
                      : 'Enter your one-word / exact answer...'
                  }
                  value={answersMap[currentQuestion.question_id] ?? ''}
                  onChange={(e) => setQuestionAnswer(currentQuestion.question_id, e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-3 py-2.5 text-sm"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <Button
                variant="secondary"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                onClick={() => saveCurrentAnswer(currentQuestion.question_id)}
              >
                Save response
              </Button>
              <Button
                variant="secondary"
                disabled={currentIdx >= activeAttempt.questions.length - 1}
                onClick={() => setCurrentIdx((i) => Math.min(activeAttempt.questions.length - 1, i + 1))}
              >
                Next
              </Button>
            </div>
            <Button onClick={submitExam}>Submit online exam</Button>
          </div>
        </section>
      )}

      {/* 3. View Exam Details & Post-Submit Auto-Scored Review */}
      {detailsView && !activeAttempt && (
        <section
          data-testid="student-exam-details-card"
          className="rounded-lg border border-[#D5DBD7] bg-white p-4 sm:p-5 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#D5DBD7] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#1E3A5F]">
                {detailsView.exam.course_code} — {detailsView.exam.name}
              </h2>
              <p className="text-xs text-[#5D676E]">
                {detailsView.exam.term_name} · Duration: {detailsView.exam.duration_min} mins · Max:{' '}
                {detailsView.exam.max_marks} M (Pass: {detailsView.exam.pass_marks ?? '—'} M)
              </p>
            </div>
            <div className="flex gap-2">
              {(!detailsView.attempt ||
                !['submitted', 'graded'].includes(detailsView.attempt.status)) && (
                <Button onClick={() => startSolvingExam(detailsView.exam.id)}>Solve exam now</Button>
              )}
              <Button variant="quiet" onClick={() => setDetailsView(null)}>
                Close details
              </Button>
            </div>
          </div>

          <p className="text-xs text-[#22272B]">{detailsView.exam.instructions}</p>

          {detailsView.attempt && (
            <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 text-xs flex flex-wrap items-center justify-between gap-2">
              <div>
                Attempt status: <strong>{detailsView.attempt.status}</strong>
                {detailsView.attempt.submitted_at_ist && ` · Submitted ${detailsView.attempt.submitted_at_ist}`}
              </div>
              {detailsView.attempt.total_marks !== null && (
                <div className="font-bold text-[#1F7A4D]">
                  Auto-scored result: {detailsView.attempt.total_marks} / {detailsView.exam.max_marks} (
                  {detailsView.attempt.percentage}%)
                </div>
              )}
            </div>
          )}

          {(detailsView.review_questions || []).length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[#22272B]">Question-wise auto-scored review</h3>
              {detailsView.review_questions.map((rq: any) => (
                <div key={rq.question_id} className="rounded border border-[#D5DBD7] p-3 text-xs space-y-1">
                  <div className="flex justify-between font-medium text-[#22272B]">
                    <span>
                      Q{rq.seq}. {rq.body}
                    </span>
                    <span className="font-bold text-[#1E3A5F]">
                      {rq.awarded_marks} / {rq.max_marks} M
                    </span>
                  </div>
                  <div className="text-[#5D676E]">Your response: {JSON.stringify(rq.response)}</div>
                  {rq.explanation && (
                    <div className="text-[#1F7A4D]">Model explanation: {rq.explanation}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. Assessment List */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#22272B]">Assessment list</h2>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'All' },
              { id: 'live', label: 'Available to solve' },
              { id: 'completed', label: 'Completed' },
              { id: 'remedial', label: 'Remedial assignments' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id as any)}
                className={`rounded px-2.5 py-1 text-xs font-medium ${
                  filterMode === f.id ? 'bg-[#1E3A5F] text-white' : 'bg-[#F4F6F3] text-[#22272B]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {assessments.length === 0 ? (
          <EmptyState
            title="No online assessments in this view"
            description="Assigned online quizzes, internal exams, and remedial assignments will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {assessments.map((a: any) => (
              <div
                key={a.exam_id}
                className="rounded-md border border-[#D5DBD7] bg-[#F4F6F3]/50 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1E3A5F]">
                      {a.course_code} · {a.term_name}
                    </span>
                    <div className="flex gap-1">
                      {a.is_remedial && <Badge variant="attention">Remedial</Badge>}
                      {a.proctoring && <Badge variant="info">Proctored</Badge>}
                      <Badge
                        variant={
                          a.attempt_status === 'graded' || a.attempt_status === 'submitted'
                            ? 'success'
                            : 'neutral'
                        }
                      >
                        {a.attempt_status}
                      </Badge>
                    </div>
                  </div>
                  <div className="text-sm font-semibold text-[#22272B]">{a.exam_name}</div>
                  <div className="text-xs text-[#5D676E]">
                    Duration: {a.duration_min ?? 45} mins · Max: {a.max_marks} M
                    {a.percentage !== null && ` · Score: ${a.obtained_marks}/${a.max_marks} (${a.percentage}%)`}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => openExamDetails(a.exam_id)}>
                    View exam details
                  </Button>
                  {a.can_solve && <Button onClick={() => startSolvingExam(a.exam_id)}>Solve exam</Button>}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
