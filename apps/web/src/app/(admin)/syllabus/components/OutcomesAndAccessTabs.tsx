'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Button, Badge } from '@campus-erp/ui';

interface OutcomesTabProps {
  selectedCourseId: string;
  setSelectedCourseId: (id: string) => void;
  courseTree: any;
  lookups: any;
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  downloadCsv: (url: string, filename: string) => Promise<void>;
  onRefreshTree: () => Promise<void>;
}

export function SyllabusOutcomesTab({
  selectedCourseId,
  setSelectedCourseId,
  courseTree,
  lookups,
  apiAction,
  downloadCsv,
  onRefreshTree,
}: OutcomesTabProps) {
  const [orderedCos, setOrderedCos] = useState<any[]>([]);
  const [orderDirty, setOrderDirty] = useState(false);

  // Add Course Outcome (CO) state
  const [coCode, setCoCode] = useState('');
  const [coStatement, setCoStatement] = useState('');
  const [coBloom, setCoBloom] = useState('4');
  const [coTargetPct, setCoTargetPct] = useState('65');

  // Add Learning Outcome (LO) state
  const [loCode, setLoCode] = useState('');
  const [loStatement, setLoStatement] = useState('');
  const [loUnitId, setLoUnitId] = useState('');
  const [loCoId, setLoCoId] = useState('');
  const [loBloom, setLoBloom] = useState('Apply (L3)');

  useEffect(() => {
    setOrderedCos(courseTree?.course_outcomes || []);
    setOrderDirty(false);
  }, [courseTree]);

  const moveCo = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= orderedCos.length) return;
    const copy = [...orderedCos];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    setOrderedCos(copy.map((item, idx) => ({ ...item, seq: idx + 1 })));
    setOrderDirty(true);
  };

  const handleSaveCoOrder = async () => {
    if (!selectedCourseId || orderedCos.length === 0) return;
    await apiAction(
      '/api/v1/syllabus/course-outcomes/reorder',
      'POST',
      {
        course_id: selectedCourseId,
        ordered_co_ids: orderedCos.map((c) => c.id),
      },
      'Saved Course Outcome (CO) display order.'
    );
    setOrderDirty(false);
    await onRefreshTree();
  };

  const handleCreateCo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !coCode.trim() || !coStatement.trim()) return;
    await apiAction(
      '/api/v1/syllabus/course-outcomes',
      'POST',
      {
        course_id: selectedCourseId,
        code: coCode.trim(),
        statement: coStatement.trim(),
        bloom_level: Number(coBloom) || 4,
        target_pct: Number(coTargetPct) || 60,
      },
      `Added Course Outcome ${coCode.trim()}.`
    );
    setCoCode('');
    setCoStatement('');
    await onRefreshTree();
  };

  const handleDeleteCo = async (id: string) => {
    await apiAction(`/api/v1/syllabus/course-outcomes/${id}`, 'DELETE', undefined, 'Deleted Course Outcome.');
    await onRefreshTree();
  };

  const handleCreateLo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !loCode.trim() || !loStatement.trim()) return;
    await apiAction(
      '/api/v1/syllabus/learning-outcomes',
      'POST',
      {
        course_id: selectedCourseId,
        unit_id: loUnitId || null,
        co_id: loCoId || null,
        code: loCode.trim(),
        statement: loStatement.trim(),
        bloom_level: loBloom.trim() || null,
      },
      `Added Learning Outcome ${loCode.trim()}.`
    );
    setLoCode('');
    setLoStatement('');
    await onRefreshTree();
  };

  const handleDeleteLo = async (id: string) => {
    await apiAction(`/api/v1/syllabus/learning-outcomes/${id}`, 'DELETE', undefined, 'Deleted Learning Outcome.');
    await onRefreshTree();
  };

  const coursesList: any[] = lookups?.courses || [];
  const unitsList: any[] = courseTree?.units || [];
  const losList: any[] = courseTree?.learning_outcomes || [];

  return (
    <div data-testid="syllabus-outcomes-panel" className="space-y-6">
      {/* Course selector bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#D5DBD7] bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="outcomes-course-select" className="text-xs font-medium text-[#5D676E]">
            Course:
          </label>
          <select
            id="outcomes-course-select"
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="rounded border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm text-[#22272B]"
          >
            {coursesList.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.title} ({c.credits} cr)
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              downloadCsv(
                `/api/v1/syllabus/course-outcomes/export?course_id=${selectedCourseId}`,
                'course_outcomes.csv'
              )
            }
          >
            Export COs CSV
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              downloadCsv(
                `/api/v1/syllabus/learning-outcomes/export?course_id=${selectedCourseId}`,
                'learning_outcomes.csv'
              )
            }
          >
            Export LOs CSV
          </Button>
        </div>
      </div>

      {/* SECTION A: COURSE OUTCOMES (CO) + CO ORDERING FEATURE (FACULTY ACCESS) */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#D5DBD7] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Course Outcomes (CO) &amp; Academic Planning CO Ordering (Faculty Access)
            </h2>
            <p className="text-xs text-[#5D676E]">
              View course outcomes and reorder CO sequence for syllabus dossiers, academic planning, and the Student Web App.
            </p>
          </div>
          {orderedCos.length > 1 && (
            <Button
              variant="primary"
              size="sm"
              disabled={!orderDirty}
              onClick={handleSaveCoOrder}
            >
              Save CO order
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form onSubmit={handleCreateCo} className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#22272B]">Add Course Outcome (CO)</h3>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="co-code" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Code
                </label>
                <input
                  id="co-code"
                  type="text"
                  required
                  value={coCode}
                  onChange={(e) => setCoCode(e.target.value)}
                  placeholder="CO4"
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="co-bloom" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Bloom (1-6)
                </label>
                <select
                  id="co-bloom"
                  value={coBloom}
                  onChange={(e) => setCoBloom(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-sm"
                >
                  {[1, 2, 3, 4, 5, 6].map((lv) => (
                    <option key={lv} value={lv}>
                      L{lv}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="co-target" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Target %
                </label>
                <input
                  id="co-target"
                  type="number"
                  min={0}
                  max={100}
                  value={coTargetPct}
                  onChange={(e) => setCoTargetPct(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>
            <div>
              <label htmlFor="co-stmt" className="block text-xs font-medium text-[#5D676E] mb-1">
                Outcome statement
              </label>
              <textarea
                id="co-stmt"
                rows={3}
                required
                value={coStatement}
                onChange={(e) => setCoStatement(e.target.value)}
                placeholder="Describe what learners will be able to demonstrate..."
                className="w-full rounded border border-[#D5DBD7] bg-white p-2.5 text-sm"
              />
            </div>
            <Button type="submit" variant="primary" size="sm" disabled={!selectedCourseId}>
              Add CO
            </Button>
          </form>

          <div className="lg:col-span-2 overflow-x-auto rounded border border-[#D5DBD7]">
            <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-left font-semibold text-[#22272B]">
                <tr>
                  <th className="px-3 py-2">Order</th>
                  <th className="px-3 py-2">CO Code</th>
                  <th className="px-3 py-2">Outcome Statement</th>
                  <th className="px-3 py-2">Bloom &amp; Target</th>
                  <th className="px-3 py-2 text-right">Reorder / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7] bg-white">
                {orderedCos.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-[#5D676E]">
                      No Course Outcomes defined for this course yet.
                    </td>
                  </tr>
                ) : (
                  orderedCos.map((co, idx) => (
                    <tr key={co.id}>
                      <td className="px-3 py-2 font-semibold text-[#5D676E]">#{co.seq || idx + 1}</td>
                      <td className="px-3 py-2 font-semibold text-[#1E3A5F]">{co.code}</td>
                      <td className="px-3 py-2 text-[#22272B]">{co.statement}</td>
                      <td className="px-3 py-2">
                        <Badge variant="info">
                          L{co.bloom_level ?? '-'} · {co.target_pct ?? '60'}%
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          aria-label={`Move ${co.code} up`}
                          disabled={idx === 0}
                          onClick={() => moveCo(idx, -1)}
                          className="rounded border border-[#D5DBD7] px-2 py-0.5 text-xs font-medium text-[#22272B] disabled:opacity-40 hover:bg-[#F4F6F3]"
                        >
                          Move up
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${co.code} down`}
                          disabled={idx === orderedCos.length - 1}
                          onClick={() => moveCo(idx, 1)}
                          className="rounded border border-[#D5DBD7] px-2 py-0.5 text-xs font-medium text-[#22272B] disabled:opacity-40 hover:bg-[#F4F6F3]"
                        >
                          Move down
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCo(co.id)}
                          className="text-xs font-medium text-[#B42318] hover:underline ml-1"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* SECTION B: LEARNING OUTCOMES (LO) */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
        <div className="border-b border-[#D5DBD7] pb-3">
          <h2 className="text-base font-semibold text-[#22272B]">
            Unit &amp; Course Learning Outcomes (LO)
          </h2>
          <p className="text-xs text-[#5D676E]">
            Map granular learning outcomes to syllabus units and parent course outcomes.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form onSubmit={handleCreateLo} className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#22272B]">Add Learning Outcome (LO)</h3>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="lo-code" className="block text-xs font-medium text-[#5D676E] mb-1">
                  LO code
                </label>
                <input
                  id="lo-code"
                  type="text"
                  required
                  value={loCode}
                  onChange={(e) => setLoCode(e.target.value)}
                  placeholder="LO1.3"
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="lo-bloom" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Bloom descriptor
                </label>
                <input
                  id="lo-bloom"
                  type="text"
                  value={loBloom}
                  onChange={(e) => setLoBloom(e.target.value)}
                  placeholder="Analyze (L4)"
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="lo-unit" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Syllabus unit
                </label>
                <select
                  id="lo-unit"
                  value={loUnitId}
                  onChange={(e) => setLoUnitId(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">General / course-wide</option>
                  {unitsList.map((u) => (
                    <option key={u.id} value={u.id}>
                      Unit {u.seq}: {u.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="lo-co" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Linked CO
                </label>
                <select
                  id="lo-co"
                  value={loCoId}
                  onChange={(e) => setLoCoId(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">Unmapped</option>
                  {orderedCos.map((co) => (
                    <option key={co.id} value={co.id}>
                      {co.code}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="lo-stmt" className="block text-xs font-medium text-[#5D676E] mb-1">
                Learning outcome statement
              </label>
              <textarea
                id="lo-stmt"
                rows={2}
                required
                value={loStatement}
                onChange={(e) => setLoStatement(e.target.value)}
                placeholder="Specific measurable competency..."
                className="w-full rounded border border-[#D5DBD7] bg-white p-2.5 text-sm"
              />
            </div>
            <Button type="submit" variant="primary" size="sm" disabled={!selectedCourseId}>
              Add LO
            </Button>
          </form>

          <div className="lg:col-span-2 overflow-x-auto rounded border border-[#D5DBD7]">
            <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-left font-semibold text-[#22272B]">
                <tr>
                  <th className="px-3 py-2">LO Code</th>
                  <th className="px-3 py-2">Unit &amp; Mapped CO</th>
                  <th className="px-3 py-2">Statement</th>
                  <th className="px-3 py-2">Bloom Level</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7] bg-white">
                {losList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-[#5D676E]">
                      No Learning Outcomes defined for this course yet.
                    </td>
                  </tr>
                ) : (
                  losList.map((lo) => (
                    <tr key={lo.id}>
                      <td className="px-3 py-2 font-semibold text-[#22272B]">{lo.code}</td>
                      <td className="px-3 py-2 text-xs text-[#5D676E]">
                        <div>{lo.unit_title || 'Course-wide'}</div>
                        {lo.co_code && <Badge variant="neutral">Maps to {lo.co_code}</Badge>}
                      </td>
                      <td className="px-3 py-2 text-[#22272B]">{lo.statement}</td>
                      <td className="px-3 py-2 text-xs text-[#5D676E]">{lo.bloom_level || '-'}</td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteLo(lo.id)}
                          className="text-xs font-medium text-[#B42318] hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

interface EditAccessTabProps {
  outcomeVisibility: any;
  templates: any[];
  lookups: any;
  selectedCourseId: string;
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  downloadCsv: (url: string, filename: string) => Promise<void>;
  onRefreshParent: () => Promise<void>;
}

export function SyllabusAccessAndSettingsTab({
  outcomeVisibility,
  templates,
  lookups,
  selectedCourseId,
  apiAction,
  downloadCsv,
  onRefreshParent,
}: EditAccessTabProps) {
  const [accessRows, setAccessRows] = useState<any[]>([]);
  const [accessFilter, setAccessFilter] = useState('all');
  const [accessSearch, setAccessSearch] = useState('');

  // Student Web App CO & LO Outcome Visibility
  const [showCo, setShowCo] = useState(true);
  const [showLo, setShowLo] = useState(true);

  // Editable document_template
  const [tmplId, setTmplId] = useState('');
  const [tmplName, setTmplName] = useState('Official Course Syllabus, Topic Schedule & CO-LO Mapping Dossier');
  const [tmplOrientation, setTmplOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [tmplBody, setTmplBody] = useState(
    '<div><h3>Course Outcomes (CO) &amp; Learning Outcomes (LO)</h3>{{outcomes_html}}<h3>Syllabus Units, Topics, Sub-topics &amp; Assigned Instructors</h3>{{units_topics_html}}</div>'
  );
  const [newSylTypeCode, setNewSylTypeCode] = useState('');
  const [newSylTypeLabel, setNewSylTypeLabel] = useState('');

  useEffect(() => {
    if (outcomeVisibility) {
      setShowCo(Boolean(outcomeVisibility.show_co_to_students));
      setShowLo(Boolean(outcomeVisibility.show_lo_to_students));
    }
  }, [outcomeVisibility]);

  useEffect(() => {
    if (templates?.[0] && !tmplId) {
      setTmplId(templates[0].id);
      setTmplName(templates[0].name);
      if (templates[0].orientation) setTmplOrientation(templates[0].orientation);
      if (templates[0].body_html) setTmplBody(templates[0].body_html);
    }
  }, [templates, tmplId]);

  const loadEditAccess = useCallback(async () => {
    const qs = new URLSearchParams();
    if (accessFilter !== 'all') qs.set('is_open', accessFilter);
    if (accessSearch.trim()) qs.set('search', accessSearch.trim());
    const res = await fetch(`/api/v1/syllabus/edit-access?${qs.toString()}`, { credentials: 'include' });
    if (res.ok) {
      const json = await res.json();
      setAccessRows(json.data || []);
    }
  }, [accessFilter, accessSearch]);

  useEffect(() => {
    loadEditAccess();
  }, [loadEditAccess]);

  const handleToggleOfferingAccess = async (offeringId: string, currentOpen: boolean, code: string) => {
    await apiAction(
      `/api/v1/syllabus/edit-access/${offeringId}/toggle`,
      'POST',
      { is_open: !currentOpen },
      `${!currentOpen ? 'Opened' : 'Closed'} syllabus addition access for ${code}.`
    );
    await loadEditAccess();
    await onRefreshParent();
  };

  const handleBulkSetAll = async (isOpen: boolean) => {
    const ids = accessRows.map((r) => r.offering_id);
    if (ids.length === 0) return;
    await apiAction(
      '/api/v1/syllabus/edit-access/bulk-toggle',
      'POST',
      { offering_ids: ids, is_open: isOpen },
      `${isOpen ? 'Opened' : 'Closed'} syllabus addition access for ${ids.length} offering(s).`
    );
    await loadEditAccess();
    await onRefreshParent();
  };

  const handleSaveVisibility = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiAction(
      '/api/v1/syllabus/settings/outcome-visibility',
      'PUT',
      {
        show_co_to_students: showCo,
        show_lo_to_students: showLo,
        hidden_course_ids: outcomeVisibility?.hidden_course_ids || [],
      },
      'Updated Student Web App CO & LO outcome visibility.'
    );
    await onRefreshParent();
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = await apiAction(
      '/api/v1/syllabus/templates',
      'POST',
      {
        id: tmplId || undefined,
        name: tmplName,
        orientation: tmplOrientation,
        body_html: tmplBody,
        is_default: true,
      },
      'Saved printable syllabus template.'
    );
    if (saved?.id) setTmplId(saved.id);
  };

  const handleCreateCustomSyllabusType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSylTypeLabel.trim()) return;
    await apiAction(
      '/api/v1/syllabus/custom-syllabus-types',
      'POST',
      { code: newSylTypeCode.trim() || undefined, label: newSylTypeLabel.trim() },
      `Added custom syllabus type '${newSylTypeLabel.trim()}'.`
    );
    setNewSylTypeCode('');
    setNewSylTypeLabel('');
    await onRefreshParent();
  };

  return (
    <div data-testid="syllabus-access-visibility-panel" className="space-y-6">
      {/* SECTION A: TOGGLE SYLLABUS ADDITION ACCESS */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-b border-[#D5DBD7] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Toggle Syllabus Addition Access (`syllabus_edit_access`)
            </h2>
            <p className="text-xs text-[#5D676E]">
              When syllabus edit access is closed for a course offering, only college admins can add, edit, or delete units and topics.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => handleBulkSetAll(true)}>
              Open all listed
            </Button>
            <Button variant="secondary" size="sm" onClick={() => handleBulkSetAll(false)}>
              Close all listed
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => downloadCsv('/api/v1/syllabus/edit-access/export', 'syllabus_edit_access.csv')}
            >
              Export CSV
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={accessSearch}
            onChange={(e) => setAccessSearch(e.target.value)}
            placeholder="Search course code or title..."
            aria-label="Search syllabus edit access offerings"
            className="w-full sm:w-64 rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
          />
          <select
            aria-label="Filter by edit access status"
            value={accessFilter}
            onChange={(e) => setAccessFilter(e.target.value)}
            className="rounded border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm"
          >
            <option value="all">All offerings</option>
            <option value="true">Open for faculty editing</option>
            <option value="false">Closed (admins only)</option>
          </select>
        </div>

        <div className="overflow-x-auto rounded border border-[#D5DBD7]">
          <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
            <thead className="bg-[#F4F6F3] text-left font-semibold text-[#22272B]">
              <tr>
                <th className="px-4 py-2.5">Course</th>
                <th className="px-4 py-2.5">Semester &amp; Group</th>
                <th className="px-4 py-2.5">Edit Access Status</th>
                <th className="px-4 py-2.5">Last Updated (IST)</th>
                <th className="px-4 py-2.5 text-right">Toggle Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7] bg-white">
              {accessRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-[#5D676E]">
                    No course offerings match the selected filter.
                  </td>
                </tr>
              ) : (
                accessRows.map((row) => (
                  <tr key={row.offering_id}>
                    <td className="px-4 py-2.5 font-medium text-[#22272B]">
                      {row.course_code} — {row.course_title}
                    </td>
                    <td className="px-4 py-2.5 text-[#5D676E]">
                      {row.term_name} ({row.academic_year_label}) {row.section_name ? `· ${row.section_name}` : ''}
                    </td>
                    <td className="px-4 py-2.5">
                      {row.is_open ? (
                        <Badge variant="success">Open (Faculty &amp; Admin)</Badge>
                      ) : (
                        <Badge variant="danger">Closed (Admin only)</Badge>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#5D676E]">{row.changed_at_ist || 'Default'}</td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleToggleOfferingAccess(row.offering_id, Boolean(row.is_open), row.course_code)}
                      >
                        {row.is_open ? 'Close edit access' : 'Open edit access'}
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION B: STUDENT WEB APP – CO & LO OUTCOME VISIBILITY + CUSTOM SYLLABUS TYPES */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Student Web App – CO &amp; LO Outcome Visibility
            </h2>
            <p className="text-xs text-[#5D676E]">
              Control whether Course Outcomes (CO) and Learning Outcomes (LO) are displayed to students and parents on the Student Web App.
            </p>
          </div>

          <form onSubmit={handleSaveVisibility} className="space-y-3">
            <label className="flex items-center gap-2.5 text-sm text-[#22272B] cursor-pointer">
              <input
                type="checkbox"
                checked={showCo}
                onChange={(e) => setShowCo(e.target.checked)}
              />
              <span>Show Course Outcomes (CO) to students on Student Web App</span>
            </label>
            <label className="flex items-center gap-2.5 text-sm text-[#22272B] cursor-pointer">
              <input
                type="checkbox"
                checked={showLo}
                onChange={(e) => setShowLo(e.target.checked)}
              />
              <span>Show Learning Outcomes (LO) to students on Student Web App</span>
            </label>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button type="submit" variant="primary" size="sm">
                Save outcome visibility
              </Button>
              <a
                href="/student-syllabus"
                className="text-xs font-medium text-[#1E3A5F] hover:underline"
              >
                Open Student Web App syllabus view →
              </a>
            </div>
          </form>
        </section>

        <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3">
          <h3 className="text-base font-semibold text-[#22272B]">Custom Syllabus Types (`lookup_value`)</h3>
          <p className="text-xs text-[#5D676E]">
            Define custom unit categories such as Theory Lecture Unit, Practical Experiments, or Studio Case Studies.
          </p>
          <form onSubmit={handleCreateCustomSyllabusType} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newSylTypeCode}
              onChange={(e) => setNewSylTypeCode(e.target.value)}
              placeholder="Code (e.g. STUDIO)"
              aria-label="Custom syllabus type code"
              className="w-32 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
            />
            <input
              type="text"
              value={newSylTypeLabel}
              onChange={(e) => setNewSylTypeLabel(e.target.value)}
              placeholder="Label (e.g. Design Studio Unit)"
              aria-label="Custom syllabus type label"
              className="flex-1 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
            />
            <Button type="submit" variant="secondary" size="sm">
              Add syllabus type
            </Button>
          </form>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {(lookups?.custom_syllabus_types || []).map((st: any) => (
              <Badge key={st.id} variant="info">
                {st.code ? `${st.code}: ` : ''}
                {st.label}
              </Badge>
            ))}
          </div>
        </section>
      </div>

      {/* SECTION C: EDITABLE PRINTABLE SYLLABUS TEMPLATE */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#22272B]">
              Editable Printable Syllabus Template (`document_template`)
            </h3>
            <p className="text-xs text-[#5D676E]">
              Customise the HTML print layout used when exporting official Course Syllabus PDFs.
            </p>
          </div>
          {selectedCourseId && (
            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                apiAction(
                  '/api/v1/syllabus/print',
                  'POST',
                  { course_id: selectedCourseId, template_id: tmplId || undefined },
                  'Rendered course syllabus PDF dossier.'
                )
              }
            >
              Print selected course syllabus PDF
            </Button>
          )}
        </div>

        <form onSubmit={handleSaveTemplate} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="md:col-span-2">
              <label htmlFor="syl-tmpl-name" className="block text-xs font-medium text-[#5D676E] mb-1">
                Template name
              </label>
              <input
                id="syl-tmpl-name"
                type="text"
                value={tmplName}
                onChange={(e) => setTmplName(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="syl-tmpl-orient" className="block text-xs font-medium text-[#5D676E] mb-1">
                Orientation
              </label>
              <select
                id="syl-tmpl-orient"
                value={tmplOrientation}
                onChange={(e) => setTmplOrientation(e.target.value as any)}
                className="w-full rounded border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm"
              >
                <option value="portrait">Portrait (A4)</option>
                <option value="landscape">Landscape (A4)</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="syl-tmpl-body" className="block text-xs font-medium text-[#5D676E] mb-1">
              HTML template body ({'{{course_code}}'}, {'{{course_title}}'}, {'{{outcomes_html}}'},{' '}
              {'{{units_topics_html}}'})
            </label>
            <textarea
              id="syl-tmpl-body"
              rows={3}
              value={tmplBody}
              onChange={(e) => setTmplBody(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] p-2.5 font-mono text-xs"
            />
          </div>
          <Button type="submit" variant="secondary" size="sm">
            Save syllabus template
          </Button>
        </form>
      </section>
    </div>
  );
}
