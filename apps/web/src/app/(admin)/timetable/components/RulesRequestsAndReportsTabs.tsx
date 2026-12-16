'use client';

import React, { useState } from 'react';
import { Button, Badge } from '@campus-erp/ui';

// ============================================================================
// TAB 2: VIEW COURSE-WISE SESSIONS & CONSOLIDATED FACULTY TEACHING HOURS REPORT
// ============================================================================

export function CourseSessionsAndTeachingHoursTab({
  courseSummaries,
  teachingHoursReport,
  selectedOfferingSessions,
  selectedCourseOfferingId,
  onSelectCourseOffering,
  onOpenTopicsSheet,
  onOpenMaterialsSheet,
  onExportSessionsCsv,
  onExportTeachingHoursCsv,
  onPrintReport,
}: {
  courseSummaries: any[];
  teachingHoursReport: any;
  selectedOfferingSessions: any[];
  selectedCourseOfferingId: string;
  onSelectCourseOffering: (offeringId: string) => void;
  onOpenTopicsSheet: (session: any) => void;
  onOpenMaterialsSheet: (session: any) => void;
  onExportSessionsCsv: (offeringId?: string) => void;
  onExportTeachingHoursCsv: () => void;
  onPrintReport: (reportType: 'semester_schedule' | 'faculty_teaching_hours' | 'enhanced_attendance') => void;
}) {
  const [courseSearch, setCourseSearch] = useState('');
  const [facultySearch, setFacultySearch] = useState('');
  const [showTopicsCol, setShowTopicsCol] = useState(true);
  const [showMaterialsCol, setShowMaterialsCol] = useState(true);
  const [showHoursCol, setShowHoursCol] = useState(true);

  const filteredCourses = (courseSummaries || []).filter((c) => {
    if (!courseSearch.trim()) return true;
    const q = courseSearch.toLowerCase();
    return (
      String(c.course_code || '').toLowerCase().includes(q) ||
      String(c.course_title || '').toLowerCase().includes(q) ||
      String(c.faculty_names || '').toLowerCase().includes(q) ||
      String(c.section_name || '').toLowerCase().includes(q)
    );
  });

  const filteredFaculty = (teachingHoursReport?.faculty || []).filter((f: any) => {
    if (!facultySearch.trim()) return true;
    const q = facultySearch.toLowerCase();
    return (
      String(f.employee_code || '').toLowerCase().includes(q) ||
      String(f.faculty_name || '').toLowerCase().includes(q) ||
      String(f.department_code || '').toLowerCase().includes(q)
    );
  });

  return (
    <div data-testid="timetable-courses-hours-panel" className="space-y-6">
      {/* 1. View Course-wise Sessions */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DBD7] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">View Course-wise Sessions</h2>
            <p className="text-xs text-[#5D676E]">
              Course-level breakdown of lectures, tutorials, revisions, practicals, V3 syllabus topic coverage, and study materials.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={courseSearch}
              onChange={(e) => setCourseSearch(e.target.value)}
              placeholder="Search course, division or faculty..."
              aria-label="Search course-wise sessions"
              className="rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B] focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20"
            />
            <label className="flex items-center gap-1.5 text-xs text-[#5D676E]">
              <input
                type="checkbox"
                checked={showTopicsCol}
                onChange={(e) => setShowTopicsCol(e.target.checked)}
              />
              Topics
            </label>
            <label className="flex items-center gap-1.5 text-xs text-[#5D676E]">
              <input
                type="checkbox"
                checked={showMaterialsCol}
                onChange={(e) => setShowMaterialsCol(e.target.checked)}
              />
              Materials
            </label>
            <label className="flex items-center gap-1.5 text-xs text-[#5D676E]">
              <input
                type="checkbox"
                checked={showHoursCol}
                onChange={(e) => setShowHoursCol(e.target.checked)}
              />
              Hours
            </label>
            <Button variant="secondary" onClick={() => onExportSessionsCsv(selectedCourseOfferingId || undefined)}>
              Export course sessions CSV
            </Button>
          </div>
        </div>

        {filteredCourses.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#5D676E]">
            No courses match your current filter. Clear the search box or schedule sessions for a course offering.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
              <thead>
                <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                  <th className="px-3 py-2.5">Course</th>
                  <th className="px-3 py-2.5">Term &amp; Section</th>
                  <th className="px-3 py-2.5">Assigned Faculty</th>
                  <th className="px-3 py-2.5 text-center">Slots</th>
                  <th className="px-3 py-2.5 text-center">Lectures</th>
                  <th className="px-3 py-2.5 text-center">Tutorials</th>
                  <th className="px-3 py-2.5 text-center">Revisions</th>
                  <th className="px-3 py-2.5 text-center">Completed / Total</th>
                  {showTopicsCol && <th className="px-3 py-2.5 text-center">Topics Covered</th>}
                  {showMaterialsCol && <th className="px-3 py-2.5 text-center">Study Materials</th>}
                  {showHoursCol && <th className="px-3 py-2.5 text-right">Conducted / Planned Hrs</th>}
                  <th className="px-3 py-2.5 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {filteredCourses.map((c) => {
                  const isSelected = selectedCourseOfferingId === c.offering_id;
                  return (
                    <tr
                      key={c.offering_id}
                      className={isSelected ? 'bg-[#FBF1DA]/50' : 'hover:bg-[#F4F6F3]/60'}
                    >
                      <td className="px-3 py-2.5 font-medium text-[#22272B]">
                        <div>{c.course_code}</div>
                        <div className="text-xs font-normal text-[#5D676E]">{c.course_title}</div>
                      </td>
                      <td className="px-3 py-2.5 text-[#22272B]">
                        {c.term_name}
                        {c.section_name ? ` · ${c.section_name}` : ''}
                      </td>
                      <td className="px-3 py-2.5 text-[#5D676E]">{c.faculty_names}</td>
                      <td className="px-3 py-2.5 text-center">{c.weekly_slots_count}</td>
                      <td className="px-3 py-2.5 text-center">{c.lecture_count}</td>
                      <td className="px-3 py-2.5 text-center">{c.tutorial_count}</td>
                      <td className="px-3 py-2.5 text-center">{c.revision_count}</td>
                      <td className="px-3 py-2.5 text-center">
                        <Badge variant={c.completed_count > 0 ? 'success' : 'neutral'}>
                          {c.completed_count} / {c.total_sessions}
                        </Badge>
                      </td>
                      {showTopicsCol && (
                        <td className="px-3 py-2.5 text-center">
                          {c.topics_covered_count} / {c.total_syllabus_topics}
                        </td>
                      )}
                      {showMaterialsCol && <td className="px-3 py-2.5 text-center">{c.materials_count}</td>}
                      {showHoursCol && (
                        <td className="px-3 py-2.5 text-right font-medium text-[#22272B]">
                          {c.completed_hours} / {c.scheduled_hours} hrs
                        </td>
                      )}
                      <td className="px-3 py-2.5 text-right">
                        <Button
                          variant={isSelected ? 'primary' : 'secondary'}
                          onClick={() => onSelectCourseOffering(isSelected ? '' : c.offering_id)}
                        >
                          {isSelected ? 'Showing sessions' : 'View sessions'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Drill-down table of sessions for the selected course offering */}
        {selectedCourseOfferingId && (
          <div className="mt-5 rounded-md border border-[#D5DBD7] bg-[#F4F6F3] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#22272B]">
                Course Session Register ({selectedOfferingSessions.length} sessions)
              </h3>
              <Button variant="quiet" onClick={() => onSelectCourseOffering('')}>
                Clear course selection
              </Button>
            </div>
            {selectedOfferingSessions.length === 0 ? (
              <p className="text-xs text-[#5D676E]">No sessions scheduled for this course offering yet.</p>
            ) : (
              <div className="overflow-x-auto rounded border border-[#D5DBD7] bg-white">
                <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
                  <thead>
                    <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Timing</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Faculty &amp; Room</th>
                      <th className="px-3 py-2">Syllabus Topics (V3)</th>
                      <th className="px-3 py-2">Materials (V3)</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DBD7]">
                    {selectedOfferingSessions.map((s) => (
                      <tr key={s.id}>
                        <td className="px-3 py-2 font-medium">{s.held_on_ddmmyyyy}</td>
                        <td className="px-3 py-2">
                          {s.starts_at && s.ends_at ? `${s.starts_at}–${s.ends_at}` : 'Flexible'}
                        </td>
                        <td className="px-3 py-2 capitalize">{s.session_type}</td>
                        <td className="px-3 py-2">
                          {s.faculty_name}
                          {s.room ? ` · ${s.room}` : ''}
                        </td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => onOpenTopicsSheet(s)}
                            className="text-xs font-medium text-[#1E3A5F] underline hover:text-[#23362F]"
                          >
                            {s.topics?.length ? `${s.topics.length} topic(s)` : 'Select topics'}
                          </button>
                        </td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => onOpenMaterialsSheet(s)}
                            className="text-xs font-medium text-[#1E3A5F] underline hover:text-[#23362F]"
                          >
                            {s.materials_count || 0} attached
                          </button>
                        </td>
                        <td className="px-3 py-2">
                          <Badge
                            variant={
                              s.status === 'completed'
                                ? 'success'
                                : s.status === 'cancelled'
                                ? 'danger'
                                : 'info'
                            }
                          >
                            {s.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. Consolidated Faculty Teaching Hours Report (Admin View) */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DBD7] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Consolidated Faculty Teaching Hours Report (Admin View)
            </h2>
            <p className="text-xs text-[#5D676E]">
              Department-wide faculty teaching workload across lectures, tutorials, revisions, and practical labs.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={facultySearch}
              onChange={(e) => setFacultySearch(e.target.value)}
              placeholder="Search faculty or code..."
              aria-label="Search faculty teaching hours"
              className="rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B] focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20"
            />
            <Button variant="secondary" onClick={onExportTeachingHoursCsv}>
              Export teaching hours CSV
            </Button>
            <Button variant="secondary" onClick={() => onPrintReport('faculty_teaching_hours')}>
              Print teaching hours PDF
            </Button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-md border border-[#D5DBD7] bg-[#F4F6F3] p-3">
            <div className="text-xs text-[#5D676E]">Faculty Evaluated</div>
            <div className="mt-1 text-lg font-bold text-[#22272B]">
              {teachingHoursReport?.summary?.faculty_evaluated ?? 0}
            </div>
          </div>
          <div className="rounded-md border border-[#D5DBD7] bg-[#F4F6F3] p-3">
            <div className="text-xs text-[#5D676E]">Total Sessions</div>
            <div className="mt-1 text-lg font-bold text-[#22272B]">
              {teachingHoursReport?.summary?.total_sessions ?? 0}
            </div>
          </div>
          <div className="rounded-md border border-[#D5DBD7] bg-[#E6ECF3] p-3">
            <div className="text-xs text-[#1E3A5F]">Total Scheduled Hours</div>
            <div className="mt-1 text-lg font-bold text-[#1E3A5F]">
              {teachingHoursReport?.summary?.total_scheduled_hours ?? '0.00'} hrs
            </div>
          </div>
          <div className="rounded-md border border-[#D5DBD7] bg-[#E5F3EB] p-3">
            <div className="text-xs text-[#1F7A4D]">Total Completed Hours</div>
            <div className="mt-1 text-lg font-bold text-[#1F7A4D]">
              {teachingHoursReport?.summary?.total_completed_hours ?? '0.00'} hrs
            </div>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
            <thead>
              <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                <th className="px-3 py-2.5">Faculty</th>
                <th className="px-3 py-2.5">Dept</th>
                <th className="px-3 py-2.5 text-center">Courses</th>
                <th className="px-3 py-2.5 text-right">Lecture Hrs</th>
                <th className="px-3 py-2.5 text-right">Tutorial Hrs</th>
                <th className="px-3 py-2.5 text-right">Revision Hrs</th>
                <th className="px-3 py-2.5 text-right">Practical Hrs</th>
                <th className="px-3 py-2.5 text-right">Scheduled Hrs</th>
                <th className="px-3 py-2.5 text-right">Completed Hrs</th>
                <th className="px-3 py-2.5 text-center">Topics / Materials</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {filteredFaculty.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-3 py-6 text-center text-sm text-[#5D676E]">
                    No faculty teaching hours records found for the selected filters.
                  </td>
                </tr>
              ) : (
                filteredFaculty.map((f: any) => (
                  <tr key={f.employee_id} className="hover:bg-[#F4F6F3]/60">
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-[#22272B]">{f.faculty_name}</div>
                      <div className="text-xs text-[#5D676E]">
                        {f.employee_code}
                        {f.designation ? ` · ${f.designation}` : ''}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[#22272B]">{f.department_code}</td>
                    <td className="px-3 py-2.5 text-center">{f.courses_taught_count}</td>
                    <td className="px-3 py-2.5 text-right">{f.lecture_hours}</td>
                    <td className="px-3 py-2.5 text-right">{f.tutorial_hours}</td>
                    <td className="px-3 py-2.5 text-right">{f.revision_hours}</td>
                    <td className="px-3 py-2.5 text-right">{f.practical_hours}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-[#1E3A5F]">
                      {f.total_scheduled_hours}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-[#1F7A4D]">
                      {f.total_completed_hours}
                    </td>
                    <td className="px-3 py-2.5 text-center text-xs text-[#5D676E]">
                      {f.topics_covered_count} topics · {f.materials_uploaded_count} files
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// TAB 3: SESSION RULES (academic_rule) & TEACHING METHODOLOGY (lookup_value)
// ============================================================================

export function SessionRulesAndMethodologiesTab({
  rulesCatalog,
  programs,
  selectedRuleProgramId,
  onChangeRuleProgramScope,
  onToggleRule,
  onSaveAllRules,
  onExportRulesCsv,
  methodologies,
  onSaveMethodology,
  onDeactivateMethodology,
}: {
  rulesCatalog: any[];
  programs: any[];
  selectedRuleProgramId: string;
  onChangeRuleProgramScope: (programId: string) => void;
  onToggleRule: (ruleCode: string, nextEnabled: boolean) => void;
  onSaveAllRules: (draftRules: Array<{ rule_code: string; is_enabled: boolean }>) => Promise<void>;
  onExportRulesCsv: () => void;
  methodologies: any[];
  onSaveMethodology: (payload: { id?: string; code?: string; label: string; sort_order?: number }) => Promise<void>;
  onDeactivateMethodology: (id: string) => Promise<void>;
}) {
  const [newMethodLabel, setNewMethodLabel] = useState('');
  const [newMethodCode, setNewMethodCode] = useState('');
  const [editingMethodId, setEditingMethodId] = useState<string | null>(null);
  const [editingMethodLabel, setEditingMethodLabel] = useState('');

  const handleAddMethodology = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMethodLabel.trim()) return;
    await onSaveMethodology({
      code: newMethodCode.trim() || undefined,
      label: newMethodLabel.trim(),
    });
    setNewMethodLabel('');
    setNewMethodCode('');
  };

  const handleUpdateMethodology = async (id: string) => {
    if (!editingMethodLabel.trim()) return;
    await onSaveMethodology({ id, label: editingMethodLabel.trim() });
    setEditingMethodId(null);
    setEditingMethodLabel('');
  };

  return (
    <div data-testid="timetable-session-rules-panel" className="space-y-6">
      {/* 1. Session Rules (academic_rule) */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DBD7] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">Session Rules (`academic_rule`)</h2>
            <p className="text-xs text-[#5D676E]">
              Server-enforced session governance rules. Configure institution-wide defaults or programme-specific overrides.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Session rules programme scope"
              value={selectedRuleProgramId}
              onChange={(e) => onChangeRuleProgramScope(e.target.value)}
              className="rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm text-[#22272B] focus:border-[#1E3A5F] focus:outline-none"
            >
              <option value="institution">Institution-wide Default Rules</option>
              {(programs || []).map((p) => (
                <option key={p.id} value={p.id}>
                  Programme Override: {p.code} — {p.name}
                </option>
              ))}
            </select>
            <Button variant="secondary" onClick={onExportRulesCsv}>
              Export rules CSV
            </Button>
            <Button
              variant="primary"
              onClick={() =>
                onSaveAllRules(
                  (rulesCatalog || []).map((r) => ({
                    rule_code: r.rule_code,
                    is_enabled: Boolean(r.is_enabled),
                  }))
                )
              }
            >
              Save session rules
            </Button>
          </div>
        </div>

        <div className="mt-4 divide-y divide-[#D5DBD7]">
          {(rulesCatalog || []).map((rule) => (
            <div
              key={rule.rule_code}
              className="flex flex-wrap items-center justify-between gap-4 py-3.5"
            >
              <div className="max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[#22272B]">{rule.label}</span>
                  <Badge variant={rule.is_enabled ? 'attention' : 'neutral'}>
                    {rule.is_enabled ? 'Enforced' : 'Off'}
                  </Badge>
                  {rule.effective_scope === 'program' && (
                    <Badge variant="info">Programme override</Badge>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-[#5D676E]">{rule.description}</p>
              </div>
              <div className="flex items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#22272B]">
                  <input
                    type="checkbox"
                    checked={Boolean(rule.is_enabled)}
                    onChange={(e) => onToggleRule(rule.rule_code, e.target.checked)}
                    aria-label={rule.label}
                    className="h-4 w-4 rounded border-[#D5DBD7] text-[#1E3A5F] focus:ring-[#1E3A5F]"
                  />
                  <span>{rule.is_enabled ? 'Enabled' : 'Disabled'}</span>
                </label>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Add / Modify Teaching Methodology */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
        <div className="border-b border-[#D5DBD7] pb-4">
          <h2 className="text-base font-semibold text-[#22272B]">Add / Modify Teaching Methodology</h2>
          <p className="text-xs text-[#5D676E]">
            Master list of pedagogical methods (`lookup_value` list `teaching_methodology`) selectable when scheduling or completing sessions.
          </p>
        </div>

        <form onSubmit={handleAddMethodology} className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-[160px]">
            <label className="mb-1 block text-xs font-medium text-[#5D676E]">Code (optional)</label>
            <input
              type="text"
              value={newMethodCode}
              onChange={(e) => setNewMethodCode(e.target.value)}
              placeholder="e.g. CASE_STUDY"
              className="w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B]"
            />
          </div>
          <div className="min-w-[240px] flex-1">
            <label className="mb-1 block text-xs font-medium text-[#5D676E]">Teaching Methodology Name</label>
            <input
              type="text"
              required
              value={newMethodLabel}
              onChange={(e) => setNewMethodLabel(e.target.value)}
              placeholder="e.g. Socratic Seminar & Peer Walkthrough"
              className="w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B]"
            />
          </div>
          <Button type="submit" variant="primary">
            Add teaching methodology
          </Button>
        </form>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
            <thead>
              <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                <th className="px-3 py-2">Code</th>
                <th className="px-3 py-2">Methodology Label</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {(methodologies || []).map((m) => (
                <tr key={m.id}>
                  <td className="px-3 py-2 font-mono text-xs text-[#5D676E]">{m.code || '—'}</td>
                  <td className="px-3 py-2 font-medium text-[#22272B]">
                    {editingMethodId === m.id ? (
                      <input
                        type="text"
                        value={editingMethodLabel}
                        onChange={(e) => setEditingMethodLabel(e.target.value)}
                        aria-label="Edit teaching methodology label"
                        className="w-full rounded border border-[#1E3A5F] px-2 py-1 text-sm"
                      />
                    ) : (
                      m.label
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant={m.is_active !== false ? 'success' : 'neutral'}>
                      {m.is_active !== false ? 'Active' : 'Inactive'}
                    </Badge>
                  </td>
                  <td className="px-3 py-2 text-right">
                    {editingMethodId === m.id ? (
                      <div className="inline-flex gap-2">
                        <Button variant="primary" onClick={() => handleUpdateMethodology(m.id)}>
                          Save
                        </Button>
                        <Button variant="quiet" onClick={() => setEditingMethodId(null)}>
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <div className="inline-flex gap-2">
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setEditingMethodId(m.id);
                            setEditingMethodLabel(m.label);
                          }}
                        >
                          Modify
                        </Button>
                        {m.is_active !== false && (
                          <Button variant="quiet" onClick={() => onDeactivateMethodology(m.id)}>
                            Deactivate
                          </Button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// TAB 4: SESSION REQUEST APPROVAL PANEL & ENHANCED ATTENDANCE REPORT
// ============================================================================

export function SessionRequestsAndAttendanceTab({
  sessionRequests,
  transferRequests,
  enhancedAttendance,
  onOpenNewRequestSheet,
  onOpenNewTransferSheet,
  onApproveSessionRequest,
  onDeclineSessionRequest,
  onAcceptTransferRequest,
  onDeclineTransferRequest,
  onExportRequestsCsv,
  onExportEnhancedAttendanceCsv,
  onPrintReport,
}: {
  sessionRequests: any[];
  transferRequests: any[];
  enhancedAttendance: any;
  onOpenNewRequestSheet: () => void;
  onOpenNewTransferSheet: () => void;
  onApproveSessionRequest: (id: string) => Promise<void>;
  onDeclineSessionRequest: (id: string) => Promise<void>;
  onAcceptTransferRequest: (id: string) => Promise<void>;
  onDeclineTransferRequest: (id: string) => Promise<void>;
  onExportRequestsCsv: () => void;
  onExportEnhancedAttendanceCsv: () => void;
  onPrintReport: (reportType: 'semester_schedule' | 'faculty_teaching_hours' | 'enhanced_attendance') => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'declined'>('all');

  const visibleRequests = (sessionRequests || []).filter(
    (r) => statusFilter === 'all' || r.status === statusFilter
  );

  return (
    <div data-testid="timetable-requests-attendance-panel" className="space-y-6">
      {/* 1. View / Session Request Approval Panel */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DBD7] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              View / Session Request Approval Panel
            </h2>
            <p className="text-xs text-[#5D676E]">
              Workflow-backed approvals for extra, tutorial, revision, and backdated session requests (`session_request`) plus faculty session swaps (`session_transfer_request`).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter session requests by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm text-[#22272B]"
            >
              <option value="all">All request statuses</option>
              <option value="pending">Pending approval</option>
              <option value="approved">Approved</option>
              <option value="declined">Declined</option>
            </select>
            <Button variant="secondary" onClick={onExportRequestsCsv}>
              Export requests CSV
            </Button>
            <Button variant="secondary" onClick={onOpenNewTransferSheet}>
              Request faculty swap
            </Button>
            <Button variant="primary" onClick={onOpenNewRequestSheet}>
              Raise session request
            </Button>
          </div>
        </div>

        {/* Extra / Tutorial / Revision / Backdated Session Requests */}
        <div className="mt-4">
          <h3 className="mb-2 text-sm font-semibold text-[#22272B]">
            Extra, Tutorial, Revision &amp; Backdated Session Requests
          </h3>
          {visibleRequests.length === 0 ? (
            <div className="rounded-md border border-[#D5DBD7] bg-[#F4F6F3] p-6 text-center text-sm text-[#5D676E]">
              No session requests in this view. Use &ldquo;Raise session request&rdquo; to submit an extra, tutorial, or revision slot for approval.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
                <thead>
                  <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                    <th className="px-3 py-2.5">Course &amp; Section</th>
                    <th className="px-3 py-2.5">Requested By</th>
                    <th className="px-3 py-2.5">Request Kind</th>
                    <th className="px-3 py-2.5">Proposed Date &amp; Timing</th>
                    <th className="px-3 py-2.5">Reason / Room</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {visibleRequests.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F4F6F3]/60">
                      <td className="px-3 py-2.5 font-medium text-[#22272B]">
                        <div>{r.course_code}</div>
                        <div className="text-xs font-normal text-[#5D676E]">
                          {r.course_title}
                          {r.section_name ? ` · ${r.section_name}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[#22272B]">{r.requested_by_name}</td>
                      <td className="px-3 py-2.5 capitalize">{String(r.kind).replace(/_/g, ' ')}</td>
                      <td className="px-3 py-2.5">
                        <div>{r.requested_date_ddmmyyyy || '—'}</div>
                        <div className="text-xs text-[#5D676E]">
                          {r.details?.starts_at && r.details?.ends_at
                            ? `${r.details.starts_at}–${r.details.ends_at}`
                            : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[#5D676E]">
                        {r.details?.room ? <span className="font-semibold text-[#22272B]">{r.details.room}: </span> : null}
                        {r.details?.reason || '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge
                          variant={
                            r.status === 'approved'
                              ? 'success'
                              : r.status === 'declined'
                              ? 'danger'
                              : 'attention'
                          }
                        >
                          {r.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {r.status === 'pending' ? (
                          <div className="inline-flex gap-2">
                            <Button variant="primary" onClick={() => onApproveSessionRequest(r.id)}>
                              Approve &amp; schedule
                            </Button>
                            <Button variant="secondary" onClick={() => onDeclineSessionRequest(r.id)}>
                              Decline
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#5D676E]">
                            {r.decided_by_name ? `By ${r.decided_by_name}` : 'Decided'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Faculty Session Transfer / Substitute Requests */}
        <div className="mt-6 border-t border-[#D5DBD7] pt-4">
          <h3 className="mb-2 text-sm font-semibold text-[#22272B]">
            Faculty Session Transfer &amp; Substitute Requests (`session_transfer_request`)
          </h3>
          {(transferRequests || []).length === 0 ? (
            <p className="text-xs text-[#5D676E]">No faculty session transfer requests recorded.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
                <thead>
                  <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                    <th className="px-3 py-2">Session Date &amp; Time</th>
                    <th className="px-3 py-2">Course</th>
                    <th className="px-3 py-2">From Faculty</th>
                    <th className="px-3 py-2">Substitute Faculty</th>
                    <th className="px-3 py-2">Reason</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {(transferRequests || []).map((tr) => (
                    <tr key={tr.id}>
                      <td className="px-3 py-2">
                        {tr.held_on_ddmmyyyy}{' '}
                        <span className="text-xs text-[#5D676E]">
                          {tr.starts_at && tr.ends_at ? `(${tr.starts_at}–${tr.ends_at})` : ''}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-medium">{tr.course_code}</td>
                      <td className="px-3 py-2">{tr.from_faculty_name}</td>
                      <td className="px-3 py-2 font-medium text-[#1E3A5F]">{tr.to_faculty_name}</td>
                      <td className="px-3 py-2 text-xs text-[#5D676E]">{tr.reason || '—'}</td>
                      <td className="px-3 py-2">
                        <Badge
                          variant={
                            tr.status === 'accepted'
                              ? 'success'
                              : tr.status === 'declined'
                              ? 'danger'
                              : 'attention'
                          }
                        >
                          {tr.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-right">
                        {tr.status === 'pending' ? (
                          <div className="inline-flex gap-2">
                            <Button variant="primary" onClick={() => onAcceptTransferRequest(tr.id)}>
                              Accept swap
                            </Button>
                            <Button variant="secondary" onClick={() => onDeclineTransferRequest(tr.id)}>
                              Decline
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#5D676E]">{tr.responded_at_ist || 'Completed'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* 2. Enhanced Attendance Report – Academic Planning */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DBD7] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Enhanced Attendance Report – Academic Planning
            </h2>
            <p className="text-xs text-[#5D676E]">
              Cross-offering session execution vs student attendance completion, P/A/L/E breakdown, and learner attendance rule status.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {enhancedAttendance?.summary?.learner_attendance_blocked && (
              <Badge variant="attention">Learner attendance blocked by rule</Badge>
            )}
            <Button variant="secondary" onClick={onExportEnhancedAttendanceCsv}>
              Export attendance CSV
            </Button>
            <Button variant="secondary" onClick={() => onPrintReport('enhanced_attendance')}>
              Print attendance PDF
            </Button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-md border border-[#D5DBD7] bg-[#F4F6F3] p-3">
            <div className="text-xs text-[#5D676E]">Planned Sessions</div>
            <div className="mt-1 text-lg font-bold text-[#22272B]">
              {enhancedAttendance?.summary?.planned_sessions ?? 0}
            </div>
          </div>
          <div className="rounded-md border border-[#D5DBD7] bg-[#F4F6F3] p-3">
            <div className="text-xs text-[#5D676E]">Attendance Marked</div>
            <div className="mt-1 text-lg font-bold text-[#1E3A5F]">
              {enhancedAttendance?.summary?.attendance_marked_sessions ?? 0}
            </div>
          </div>
          <div className="rounded-md border border-[#D5DBD7] bg-[#FBF1DA] p-3">
            <div className="text-xs text-[#22272B]">Pending Marking</div>
            <div className="mt-1 text-lg font-bold text-[#22272B]">
              {enhancedAttendance?.summary?.pending_attendance_sessions ?? 0}
            </div>
          </div>
          <div className="rounded-md border border-[#D5DBD7] bg-[#E5F3EB] p-3">
            <div className="text-xs text-[#1F7A4D]">Present / Absent</div>
            <div className="mt-1 text-lg font-bold text-[#1F7A4D]">
              {enhancedAttendance?.summary?.present_count ?? 0} P ·{' '}
              <span className="text-[#B42318]">{enhancedAttendance?.summary?.absent_count ?? 0} A</span>
            </div>
          </div>
          <div className="rounded-md border border-[#D5DBD7] bg-[#E6ECF3] p-3">
            <div className="text-xs text-[#1E3A5F]">Overall Attendance %</div>
            <div className="mt-1 text-lg font-bold text-[#1E3A5F]">
              {enhancedAttendance?.summary?.overall_attendance_percentage ?? '0.00'}%
            </div>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
            <thead>
              <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                <th className="px-3 py-2.5">Course &amp; Section</th>
                <th className="px-3 py-2.5">Faculty</th>
                <th className="px-3 py-2.5 text-center">Planned</th>
                <th className="px-3 py-2.5 text-center">Marked</th>
                <th className="px-3 py-2.5 text-center">Pending</th>
                <th className="px-3 py-2.5 text-center">Topics</th>
                <th className="px-3 py-2.5 text-center">P / A / L / E</th>
                <th className="px-3 py-2.5 text-right">Attendance %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {(enhancedAttendance?.offerings || []).length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-sm text-[#5D676E]">
                    No academic planning attendance records available for the selected filters.
                  </td>
                </tr>
              ) : (
                (enhancedAttendance?.offerings || []).map((o: any) => (
                  <tr key={o.offering_id} className="hover:bg-[#F4F6F3]/60">
                    <td className="px-3 py-2.5 font-medium text-[#22272B]">
                      <div>{o.course_code}</div>
                      <div className="text-xs font-normal text-[#5D676E]">
                        {o.course_title}
                        {o.section_name ? ` · ${o.section_name}` : ''}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[#5D676E]">{o.faculty_names}</td>
                    <td className="px-3 py-2.5 text-center">{o.planned_sessions}</td>
                    <td className="px-3 py-2.5 text-center">{o.attendance_marked_sessions}</td>
                    <td className="px-3 py-2.5 text-center">{o.pending_attendance_sessions}</td>
                    <td className="px-3 py-2.5 text-center">{o.topics_covered_count}</td>
                    <td className="px-3 py-2.5 text-center text-xs">
                      <span className="font-semibold text-[#1F7A4D]">{o.present_count}P</span> /{' '}
                      <span className="font-semibold text-[#B42318]">{o.absent_count}A</span> /{' '}
                      <span>{o.leave_count}L</span> / <span>{o.excused_count}E</span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-[#1E3A5F]">
                      {o.attendance_percentage}%
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
