'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Badge, EmptyState } from '@campus-erp/ui';

export default function ParentAppResultAnalysisPage() {
  const [portal, setPortal] = useState<any>(null);
  const [selectedWardId, setSelectedWardId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadPortal = useCallback(async (wardId?: string) => {
    try {
      setError(null);
      const qs = wardId ? `?student_id=${encodeURIComponent(wardId)}` : '';
      const res = await fetch(`/api/v1/result-analysis/parent/portal${qs}`, { credentials: 'include' });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.detail || b.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      setPortal(data);
      if (!wardId && data?.selected_ward?.id) {
        setSelectedWardId(data.selected_ward.id);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load Parent App Result Analysis.');
    }
  }, []);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const ward = portal?.selected_ward || portal?.student;
  const sum = portal?.summary || {};

  return (
    <div data-testid="parent-app-result-analysis-panel" className="max-w-md mx-auto space-y-4">
      <PageHeader
        title="Result analysis (Parent App)"
        purpose={`Ward academic progress${
          ward ? ` — ${ward.full_name} (${ward.erp_id})` : ''
        }: review internal exam scores, consolidated result sheets, and attendance.`}
      />

      {error && (
        <div role="alert" className="rounded border border-[#B42318] bg-[#FCE9E7] px-3 py-2 text-xs text-[#B42318]">
          {error}
        </div>
      )}

      {(portal?.wards || []).length > 1 && (
        <select
          aria-label="Select ward"
          value={selectedWardId}
          onChange={(e) => {
            setSelectedWardId(e.target.value);
            loadPortal(e.target.value);
          }}
          className="w-full rounded border border-[#D5DBD7] bg-white px-3 py-2 text-xs font-semibold"
        >
          {portal.wards.map((w: any) => (
            <option key={w.id} value={w.id}>
              {w.full_name} ({w.erp_id})
            </option>
          ))}
        </select>
      )}

      <section className="rounded-xl border border-[#23362F] bg-[#23362F] text-white p-4 shadow-sm space-y-1">
        <div className="text-xs text-[#9DB3A7]">Ward Overall Internal Performance</div>
        <div className="text-2xl font-bold">{sum.overall_percentage ?? '0.00'}%</div>
        <div className="text-xs text-[#E3A21A]">
          Standing: {sum.learner_level || 'Regular'} · Grade {sum.grade || '-'}
        </div>
      </section>

      {(portal?.published_result_sheets || []).map((sh: any) => (
        <div key={sh.result_sheet_id} className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#1E3A5F]">{sh.course_code}</span>
            <Badge variant="success">
              {sh.student_row?.score_out_of_value} / {sh.score_out_of}
            </Badge>
          </div>
          <div className="text-sm font-semibold text-[#22272B]">{sh.title}</div>
          <div className="text-xs text-[#5D676E]">
            Attendance: {sh.student_row?.attendance_pct}% · Average: {sh.student_row?.average}
          </div>
        </div>
      ))}

      <section className="space-y-2.5">
        <h2 className="text-sm font-bold text-[#22272B]">Published internal tests & practicals</h2>
        {(portal?.exam_results || []).length === 0 ? (
          <EmptyState
            title="No published results for ward yet"
            description="Published internal test and practical scores will appear here."
          />
        ) : (
          (portal?.exam_results || []).map((er: any) => (
            <div key={er.exam_id} className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#1E3A5F]">{er.course_code}</span>
                <Badge variant={er.passed ? 'success' : 'attention'}>
                  {er.total_marks ?? 'AB'} / {er.max_marks} ({er.percentage}%)
                </Badge>
              </div>
              <div className="text-sm font-semibold text-[#22272B]">{er.exam_name}</div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
