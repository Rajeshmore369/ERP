'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Badge, EmptyState } from '@campus-erp/ui';

export default function StudentAppResultAnalysisPage() {
  const [portal, setPortal] = useState<any>(null);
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
      setError(err.message || 'Unable to load Student App Result Analysis.');
    }
  }, []);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const stu = portal?.student;
  const sum = portal?.summary || {};

  return (
    <div data-testid="student-app-result-analysis-panel" className="max-w-md mx-auto space-y-4">
      <PageHeader
        title="Result analysis (Student App)"
        purpose={`Mobile dashboard${stu ? ` — ${stu.full_name} (${stu.erp_id})` : ''}: track subject-wise internal scores and outcome attainment.`}
      />

      {error && (
        <div role="alert" className="rounded border border-[#B42318] bg-[#FCE9E7] px-3 py-2 text-xs text-[#B42318]">
          {error}
        </div>
      )}

      <section className="rounded-xl border border-[#1E3A5F] bg-[#1E3A5F] text-white p-4 shadow-sm space-y-1">
        <div className="text-xs text-white/80">Overall CIE Standing</div>
        <div className="text-2xl font-bold">{sum.overall_percentage ?? '0.00'}%</div>
        <div className="text-xs text-[#FBF1DA]">
          {sum.learner_level || 'Regular'} · Grade {sum.grade || '-'} · {sum.published_exams_count ?? 0} exams
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-sm font-bold text-[#22272B]">Subject internal exam performance</h2>
        {(portal?.exam_results || []).length === 0 ? (
          <EmptyState
            title="No published results yet"
            description="Internal exam scores will appear here once published by faculty."
          />
        ) : (
          (portal?.exam_results || []).map((er: any) => (
            <div key={er.exam_id} className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#1E3A5F]">{er.course_code}</span>
                <Badge variant={er.passed ? 'success' : 'attention'}>
                  {er.total_marks ?? 'AB'} / {er.max_marks}
                </Badge>
              </div>
              <div className="text-sm font-semibold text-[#22272B]">{er.exam_name}</div>
              <div className="w-full h-1.5 rounded-full bg-[#E6ECF3] overflow-hidden">
                <div
                  className="h-full bg-[#1F7A4D]"
                  style={{ width: `${Math.min(100, Math.max(0, Number(er.percentage) || 0))}%` }}
                />
              </div>
              <div className="text-xs text-[#5D676E]">
                Accuracy: {er.percentage}% · Standing: {er.learner_level}
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
