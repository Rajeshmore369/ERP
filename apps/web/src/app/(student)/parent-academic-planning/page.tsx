'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';

export default function ParentAcademicPlanningPage() {
  const [data, setData] = useState<any>(null);
  const [selectedDate, setSelectedDate] = useState('');

  const loadParentPortal = useCallback(async () => {
    const qs = selectedDate ? `?date=${encodeURIComponent(selectedDate)}` : '';
    const res = await fetch(`/api/v1/academic-planning/parent/portal${qs}`, { credentials: 'include' });
    if (res.ok) {
      setData(await res.json());
    }
  }, [selectedDate]);

  useEffect(() => {
    loadParentPortal();
  }, [loadParentPortal]);

  return (
    <div data-testid="parent-academic-planning-panel" className="space-y-6">
      <PageHeader
        title="Ward Attendance & Classes (Parent App)"
        purpose="Parent overview of ward cumulative attendance percentage, date-wise classes, covered syllabus topics, and approved leaves."
      />

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
          <div className="text-xs text-[#5D676E]">Average Attendance of Student</div>
          <div data-testid="parent-average-attendance-pct" className="mt-1 text-2xl font-bold text-[#1E3A5F]">
            {data?.average_attendance_percentage ?? '0.00'}%
          </div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
          <div className="text-xs text-[#5D676E]">Present / Approved Leave</div>
          <div className="mt-1 text-xl font-bold text-[#1F7A4D]">
            {data?.attendance_summary?.present_sessions ?? 0} P ·{' '}
            <span className="text-[#1E3A5F]">{data?.attendance_summary?.leave_sessions ?? 0} L</span>
          </div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
          <div className="text-xs text-[#5D676E]">Change Date Filter</div>
          <div className="mt-1 flex items-center gap-2">
            <input
              type="date"
              aria-label="Filter ward classes by date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded border border-[#D5DBD7] px-2.5 py-1 text-xs"
            />
            {selectedDate && (
              <Button variant="quiet" onClick={() => setSelectedDate('')}>
                All
              </Button>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 sm:p-5 shadow-sm space-y-3">
        <h2 className="text-base font-semibold text-[#22272B]">Student Classes &amp; Session Details</h2>
        {(data?.student_classes || []).map((s: any) => (
          <div
            key={s.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#D5DBD7] p-3 text-xs"
          >
            <div>
              <div className="font-semibold text-[#22272B]">
                {s.held_on_ddmmyyyy} ({s.starts_at || ''}–{s.ends_at || ''}) ·{' '}
                <span className="text-[#1E3A5F]">{s.course_code}</span> — {s.course_title}
              </div>
              <div className="mt-0.5 text-[#5D676E]">
                Faculty: {s.faculty_name} ·{' '}
                {(s.topics_and_units || []).map((t: any) => t.topic_title).join(', ') || 'General session'}
              </div>
            </div>
            <Badge
              variant={
                s.attendance_status === 'P'
                  ? 'success'
                  : s.attendance_status === 'L'
                  ? 'info'
                  : s.attendance_status === 'A'
                  ? 'danger'
                  : 'neutral'
              }
            >
              {s.attendance_status === 'L' ? 'Leave (L)' : s.attendance_status || 'Scheduled'}
            </Badge>
          </div>
        ))}
      </section>
    </div>
  );
}
