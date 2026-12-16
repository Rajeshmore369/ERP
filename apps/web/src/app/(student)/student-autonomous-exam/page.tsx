'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { PageHeader, Button, Badge, SideSheet } from '@campus-erp/ui';

export default function StudentAutonomousExamDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [moduleDisabled, setModuleDisabled] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<any | null>(null);
  const [answerSheetPreview, setAnswerSheetPreview] = useState<any | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setModuleDisabled(null);
    try {
      const res = await fetch('/api/v1/autonomous-exam/student/dashboard');
      if (res.status === 403) {
        const body = await res.json().catch(() => ({}));
        if (body.code === 'MODULE_DISABLED') {
          setModuleDisabled(body.message || 'Exam Office (Autonomous) is not enabled for this college.');
          setLoading(false);
          return;
        }
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || 'Could not load Student Exam Dashboard');
      }
      setDashboard(await res.json());
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (moduleDisabled) {
    return (
      <div data-testid="student-autonomous-exam-disabled" className="bg-white border border-[#D5DBD7] rounded-md p-8 text-center space-y-2">
        <Badge variant="danger">MODULE_DISABLED</Badge>
        <p className="text-sm text-[#5D676E]">{moduleDisabled}</p>
      </div>
    );
  }

  return (
    <div data-testid="student-autonomous-exam-page" className="space-y-6">
      <PageHeader
        title="Autonomous Examination Portal"
        purpose="Student self-service dashboard: exam forms, hall tickets, seating, answer-sheet viewing, semester results, grade cards, re-evaluation and official transcripts."
        action={
          <Button
            variant="primary"
            size="sm"
            onClick={async () => {
              const res = await fetch('/api/v1/autonomous-exam/transcripts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ kind: 'transcript', copies: 1 }),
              });
              const body = await res.json();
              if (!res.ok) {
                setError(body.message || 'Could not request transcript');
              } else {
                setNotice('Official transcript request submitted for COE approval');
                await loadDashboard();
              }
            }}
          >
            Request official transcript
          </Button>
        }
      />

      {error && (
        <div role="alert" className="bg-[#FCE9E7] border border-[#F7BCB6] text-[#B42318] px-4 py-3 rounded text-sm">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="bg-[#E5F3EB] border border-[#B7DFC9] text-[#1F7A4D] px-4 py-3 rounded text-sm">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-[#D5DBD7] rounded-md p-10 text-center text-sm text-[#5D676E]">
          Loading your examination records...
        </div>
      ) : (
        <>
          {dashboard?.student && (
            <div className="bg-white border border-[#D5DBD7] rounded-md p-4 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-bold text-[#22272B]">{dashboard.student.student_name}</div>
                <div className="text-xs text-[#5D676E]">
                  PRN: {dashboard.student.prn || '--'} • Admission No: {dashboard.student.admission_no}
                </div>
              </div>
              <div className="flex gap-2 text-xs">
                <Badge variant="info">{dashboard.hall_tickets?.length || 0} Hall Tickets</Badge>
                <Badge variant="success">{dashboard.published_results?.length || 0} Published Results</Badge>
              </div>
            </div>
          )}

          {/* Examination Forms */}
          <section className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
            <h2 className="text-base font-semibold text-[#22272B]">Examination Forms</h2>
            <div className="space-y-2">
              {(dashboard?.exam_forms || []).map((ef: any) => (
                <div
                  key={ef.id}
                  className="border border-[#D5DBD7] rounded p-3 flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <div className="font-medium text-[#22272B]">{ef.title}</div>
                    <div className="text-xs text-[#5D676E]">
                      Semester: {ef.semester_type || 'all'} • Fee: INR {ef.fee_amount || '1500.00'}
                    </div>
                  </div>
                  {ef.application_id ? (
                    <Badge variant="success">Submitted ({ef.application_status})</Badge>
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={async () => {
                        const res = await fetch(`/api/v1/autonomous-exam/exam-forms/${ef.id}/applications`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({}),
                        });
                        const body = await res.json();
                        if (!res.ok) return setError(body.message || 'Submission failed');
                        setNotice('Examination form submitted');
                        await loadDashboard();
                      }}
                    >
                      Apply for exam form
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Hall Tickets & Evaluated Answer Sheet Viewing */}
          <section className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
            <h2 className="text-base font-semibold text-[#22272B]">Hall Tickets, Seating & Evaluated Answer Sheets</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs uppercase">
                  <tr>
                    <th className="py-2 px-3">Course / Exam</th>
                    <th className="py-2 px-3">Hall & Seat</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {(dashboard?.hall_tickets || []).map((ht: any) => (
                    <tr key={ht.id}>
                      <td className="py-2 px-3 font-medium">
                        {ht.course_code} — {ht.exam_name}
                      </td>
                      <td className="py-2 px-3">
                        {ht.hall_name ? `${ht.hall_name} (R${ht.seat_row}-C${ht.seat_col})` : 'Pending seating'}
                      </td>
                      <td className="py-2 px-3">
                        <Badge variant={ht.eligible ? 'success' : 'danger'}>
                          {ht.eligible ? 'Eligible' : ht.block_reason || 'Blocked'}
                        </Badge>
                      </td>
                      <td className="py-2 px-3 flex flex-wrap gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={async () => {
                            setError(null);
                            const res = await fetch(`/api/v1/autonomous-exam/student/exams/${ht.exam_id}/answer-sheet`);
                            const body = await res.json();
                            if (!res.ok) return setError(body.message || 'Answer sheet window closed');
                            setAnswerSheetPreview(body);
                          }}
                        >
                          View answer sheet
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Published Results & Grade Cards */}
          <section className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
            <h2 className="text-base font-semibold text-[#22272B]">Published Semester Results & Course Grades</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(dashboard?.published_results || []).map((tr: any) => (
                <div key={tr.id} className="border border-[#D5DBD7] rounded p-3 bg-[#F4F6F3]">
                  <div className="font-semibold text-[#22272B]">{tr.result_title || tr.term_name}</div>
                  <div className="text-xs text-[#5D676E] mt-1">
                    SGPA: <strong>{tr.sgpa}</strong> • CGPA: <strong>{tr.cgpa}</strong> • Credits Earned:{' '}
                    {tr.credits_earned}
                  </div>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs uppercase">
                  <tr>
                    <th className="py-2 px-3">Course</th>
                    <th className="py-2 px-3">Raw Marks</th>
                    <th className="py-2 px-3">Grace Marks</th>
                    <th className="py-2 px-3">Grade</th>
                    <th className="py-2 px-3">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {(dashboard?.course_results || []).map((cr: any) => (
                    <tr key={cr.id}>
                      <td className="py-2 px-3 font-medium">
                        {cr.course_code} — {cr.course_title}
                      </td>
                      <td className="py-2 px-3">{cr.total_marks}</td>
                      <td className="py-2 px-3">{cr.grace_marks}</td>
                      <td className="py-2 px-3 font-bold">{cr.grade}</td>
                      <td className="py-2 px-3">
                        <Badge variant={cr.result === 'pass' ? 'success' : 'danger'}>{cr.result}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Detention / Malpractice Notices & Transcript Requests */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-2">
              <h2 className="text-base font-semibold text-[#22272B]">Issued Grade Cards & Transcript Requests</h2>
              <ul className="divide-y divide-[#D5DBD7] text-xs">
                {(dashboard?.grade_cards || []).map((gc: any) => (
                  <li key={gc.id} className="py-2 flex justify-between">
                    <span>Grade Card Serial: {gc.serial_no}</span>
                    <Badge variant="success">Issued</Badge>
                  </li>
                ))}
                {(dashboard?.transcript_requests || []).map((t: any) => (
                  <li key={t.id} className="py-2 flex justify-between">
                    <span>
                      {t.kind} ({t.copies} copies)
                    </span>
                    <Badge variant="info">{t.status}</Badge>
                  </li>
                ))}
              </ul>
            </section>

            <section className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-2">
              <h2 className="text-base font-semibold text-[#22272B]">Detention, Condonation & Malpractice Notices</h2>
              {(dashboard?.detention_records || []).length === 0 &&
              (dashboard?.malpractice_cases || []).length === 0 ? (
                <p className="text-xs text-[#1F7A4D]">Good standing — zero detention or malpractice notices.</p>
              ) : (
                <ul className="divide-y divide-[#D5DBD7] text-xs">
                  {(dashboard?.detention_records || []).map((d: any) => (
                    <li key={d.id} className="py-2">
                      <strong>{d.kind}</strong>: {d.assessment_title} — {d.reason}
                    </li>
                  ))}
                  {(dashboard?.malpractice_cases || []).map((m: any) => (
                    <li key={m.id} className="py-2 text-[#B42318]">
                      <strong>Malpractice ({m.rule_code})</strong>: {m.exam_name} — {m.status}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      <SideSheet
        isOpen={Boolean(answerSheetPreview)}
        onClose={() => setAnswerSheetPreview(null)}
        title={answerSheetPreview ? `Evaluated Answer Sheet — ${answerSheetPreview.exam_name}` : 'Answer Sheet'}
        subtitle="Available during the COE answer-sheet viewing validity window"
      >
        {answerSheetPreview && (
          <div className="space-y-3 text-xs">
            <div className="bg-[#F4F6F3] p-3 rounded border border-[#D5DBD7]">
              Evaluated Marks: <strong>{answerSheetPreview.total_marks}</strong> • Window Open Until:{' '}
              {answerSheetPreview.view_open_until_ddmmyyyy || 'Active'}
            </div>
            <pre className="bg-white border border-[#D5DBD7] rounded p-3 overflow-x-auto">
              {JSON.stringify(answerSheetPreview.annotations || {}, null, 2)}
            </pre>
          </div>
        )}
      </SideSheet>
    </div>
  );
}
