'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';

export default function FacultySyllabusPlanningPage() {
  const [courses, setCourses] = useState<any[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [courseTree, setCourseTree] = useState<any>(null);
  const [orderedCos, setOrderedCos] = useState<any[]>([]);
  const [orderDirty, setOrderDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/syllabus/overview', { credentials: 'include' });
      if (!res.ok) return;
      const body = await res.json();
      const list = body?.lookups?.courses || [];
      setCourses(list);
      if (list.length > 0) {
        setSelectedCourseId((prev) => prev || list[0].id);
      }
    } catch {
      // handled in tree fetch
    }
  }, []);

  const loadTree = useCallback(async () => {
    if (!selectedCourseId) return;
    try {
      setError(null);
      const res = await fetch(`/api/v1/syllabus/courses/${selectedCourseId}/tree`, {
        credentials: 'include',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || body.message || `HTTP ${res.status}`);
      setCourseTree(body);
      setOrderedCos(body.course_outcomes || []);
      setOrderDirty(false);
    } catch (err: any) {
      setError(err.message || 'Could not load course syllabus.');
    }
  }, [selectedCourseId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadTree();
  }, [loadTree]);

  const moveCo = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= orderedCos.length) return;
    const copy = [...orderedCos];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    setOrderedCos(copy.map((c, i) => ({ ...c, seq: i + 1 })));
    setOrderDirty(true);
  };

  const handleSaveFacultyCoOrder = async () => {
    try {
      setError(null);
      setSuccessMsg(null);
      const res = await fetch('/api/v1/syllabus/course-outcomes/reorder', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          course_id: selectedCourseId,
          ordered_co_ids: orderedCos.map((c) => c.id),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || body.message || `HTTP ${res.status}`);
      setSuccessMsg('Updated Course Outcome (CO) ordering for academic planning.');
      setOrderDirty(false);
      await loadTree();
    } catch (err: any) {
      setError(err.message || 'Could not save CO order.');
    }
  };

  return (
    <div data-testid="faculty-syllabus-co-ordering-panel" className="space-y-6">
      <PageHeader
        title="Academic Planning — Syllabus & CO Ordering"
        purpose="Review assigned course syllabus structure and order Course Outcomes (CO) for academic planning and attainment mapping."
      />

      {error && (
        <div role="alert" className="rounded-md border border-[#B42318] bg-[#FCE9E7] px-4 py-3 text-sm text-[#B42318]">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="rounded-md border border-[#1F7A4D] bg-[#E5F3EB] px-4 py-3 text-sm text-[#1F7A4D]">
          {successMsg}
        </div>
      )}

      <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label htmlFor="faculty-course-select" className="text-xs font-medium text-[#5D676E]">
            Assigned course:
          </label>
          <select
            id="faculty-course-select"
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="rounded border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm font-medium"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.title}
              </option>
            ))}
          </select>
        </div>
        {courseTree && (
          <Badge variant={courseTree.edit_access_open ? 'success' : 'danger'}>
            {courseTree.edit_access_open ? 'Syllabus addition open' : 'Syllabus addition closed by admin'}
          </Badge>
        )}
      </div>

      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
          <h2 className="text-base font-semibold text-[#22272B]">
            Course Outcome (CO) Ordering (Faculty Access)
          </h2>
          <Button variant="primary" size="sm" disabled={!orderDirty} onClick={handleSaveFacultyCoOrder}>
            Save CO order
          </Button>
        </div>

        <ul className="space-y-2">
          {orderedCos.map((co, idx) => (
            <li
              key={co.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 text-sm"
            >
              <div>
                <span className="font-semibold text-[#5D676E] mr-2">#{idx + 1}</span>
                <span className="font-semibold text-[#1E3A5F] mr-2">{co.code}</span>
                <span className="text-[#22272B]">{co.statement}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveCo(idx, -1)}
                  className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1 text-xs font-medium disabled:opacity-40"
                >
                  Move up
                </button>
                <button
                  type="button"
                  disabled={idx === orderedCos.length - 1}
                  onClick={() => moveCo(idx, 1)}
                  className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1 text-xs font-medium disabled:opacity-40"
                >
                  Move down
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
