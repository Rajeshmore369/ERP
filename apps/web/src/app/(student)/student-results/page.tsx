'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, EmptyState } from '@campus-erp/ui';

export default function StudentResultsWebPage() {
  const [portal, setPortal] = useState<any>(null);
  const [courseFilter, setCourseFilter] = useState('all');
  const [printHtml, setPrintHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPortal = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch('/api/v1/result-analysis/student/portal', { credentials: 'include' });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.detail || b.message || `HTTP ${res.status}`);
      }
      setPortal(await res.json());
    } catch (err: any) {
      setError(err.message || 'Unable to load Student Results.');
    }
  }, []);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const handlePrintResultCard = async () => {
    const res = await fetch('/api/v1/result-analysis/print', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        print_type: 'student_result_card',
        student_id: portal?.student?.id,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setPrintHtml(data.rendered_html);
    }
  };

  const stu = portal?.student;
  const sum = portal?.summary || {};
  const exams = (portal?.exam_results || []).filter(
    (er: any) => courseFilter === 'all' || er.course_code === courseFilter
  );
  const sheets = (portal?.published_result_sheets || []).filter(
    (sh: any) => courseFilter === 'all' || sh.course_code === courseFilter
  );
  const courseCodes: string[] = Array.from(
    new Set((portal?.exam_results || []).map((e: any) => String(e.course_code)))
  );

  return (
    <div data-testid="student-results-web-panel" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader
          title="Internal results & outcome analysis"
          purpose={`Student Web Result Module${
            stu ? ` — ${stu.full_name} (${stu.erp_id} · PRN: ${stu.prn})` : ''
          }: view published internal exam scores, question-wise breakdown, course result sheets, and CO attainment.`}
        />
        <Button variant="primary" size="sm" onClick={handlePrintResultCard}>
          Download result card PDF
        </Button>
      </div>

      {error && (
        <div role="alert" className="rounded border border-[#B42318] bg-[#FCE9E7] px-4 py-2.5 text-xs text-[#B42318]">
          {error}
        </div>
      )}

      {/* Enhanced UI Summary Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Overall percentage</div>
          <div className="mt-1 text-2xl font-bold text-[#1E3A5F]">{sum.overall_percentage ?? '0.00'}%</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Learner standing</div>
          <div className="mt-1 text-lg font-bold text-[#1F7A4D]">{sum.learner_level || 'Regular'}</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Published exams</div>
          <div className="mt-1 text-2xl font-bold text-[#1E3A5F]">{sum.published_exams_count ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Published result sheets</div>
          <div className="mt-1 text-2xl font-bold text-[#1F7A4D]">{sum.published_sheets_count ?? 0}</div>
        </div>
      </section>

      {/* Course Filter Pills */}
      {courseCodes.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant={courseFilter === 'all' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setCourseFilter('all')}
          >
            All courses
          </Button>
          {courseCodes.map((cc) => (
            <Button
              key={cc}
              variant={courseFilter === cc ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setCourseFilter(cc)}
            >
              {cc}
            </Button>
          ))}
        </div>
      )}

      {/* Published Consolidated Result Sheets */}
      {sheets.length > 0 && (
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
          <h2 className="text-base font-semibold text-[#22272B]">Published course result sheets</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sheets.map((sh: any) => (
              <div key={sh.result_sheet_id} className="rounded-lg border border-[#D5DBD7] bg-[#F4F6F3]/60 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1E3A5F]">{sh.course_code}</span>
                  <Badge variant="success">
                    {sh.student_row?.score_out_of_value} / {sh.score_out_of}
                  </Badge>
                </div>
                <div className="text-sm font-semibold text-[#22272B]">{sh.title}</div>
                <div className="text-xs text-[#5D676E]">
                  Summation: {sh.student_row?.summation} · Average: {sh.student_row?.average} · Highest:{' '}
                  {sh.student_row?.highest} · Attendance: {sh.student_row?.attendance_pct}%
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Exam-wise & Question-wise Results */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-4">
        <h2 className="text-base font-semibold text-[#22272B]">Internal exam results & question-wise breakdown</h2>
        {exams.length === 0 ? (
          <EmptyState
            title="No published internal exam results yet"
            description="Your published internal tests and practical evaluations will appear here."
          />
        ) : (
          <div className="space-y-4">
            {exams.map((er: any) => (
              <div key={er.exam_id} className="rounded-lg border border-[#D5DBD7] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#1E3A5F]">
                      {er.course_code} — {er.course_title} ({er.term_name})
                    </div>
                    <div className="text-sm font-bold text-[#22272B]">{er.exam_name}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={er.passed ? 'success' : er.attempt_status === 'absent' ? 'danger' : 'attention'}>
                      {er.attempt_status === 'absent'
                        ? 'Absent'
                        : `${er.total_marks ?? '-'} / ${er.max_marks} (${er.percentage}%)`}
                    </Badge>
                    <Badge variant="info">Grade {er.grade}</Badge>
                  </div>
                </div>

                {/* Visual Progress Bar (Student Web UI Enhancement) */}
                <div className="w-full h-2 rounded-full bg-[#E6ECF3] overflow-hidden">
                  <div
                    className="h-full bg-[#1F7A4D]"
                    style={{ width: `${Math.min(100, Math.max(0, Number(er.percentage) || 0))}%` }}
                  />
                </div>

                {(er.question_breakdown || []).length > 0 && (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 text-xs">
                    {er.question_breakdown.map((qb: any) => (
                      <div key={qb.seq} className="rounded border border-[#D5DBD7] bg-[#F4F6F3]/50 p-2">
                        <div className="font-semibold text-[#1E3A5F]">
                          Q{qb.seq} {qb.co_code ? `(${qb.co_code})` : ''}
                        </div>
                        <div className="text-[#22272B]">
                          {qb.obtained_marks ?? '-'} / {qb.max_marks} M
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <SideSheet isOpen={Boolean(printHtml)} onClose={() => setPrintHtml(null)} title="Student internal result card PDF">
        <div
          className="rounded border border-[#D5DBD7] bg-white p-4 text-xs"
          dangerouslySetInnerHTML={{ __html: printHtml || '' }}
        />
      </SideSheet>
    </div>
  );
}
