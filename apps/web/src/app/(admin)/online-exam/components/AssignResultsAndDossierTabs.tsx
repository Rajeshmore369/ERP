'use client';

import React, { useState, useEffect } from 'react';
import { Button, Badge, EmptyState } from '@campus-erp/ui';

export interface AssignTabProps {
  exams: any[];
  selectedExamId: string;
  onSelectExam: (id: string) => void;
  assignDashboard: any;
  proctorEvents: any[];
  lookups: any;
  onAssignExam: (payload: any) => Promise<void>;
  onSearchDashboard: (search: string, status: string, sectionId: string) => Promise<void>;
  onToggleProctoring: (examId: string, enabled: boolean, config?: any) => Promise<void>;
  onOpenPreview: (examId: string) => Promise<void>;
  onOpenAssignmentImport: () => void;
  onExportAssignments: () => void;
  onExportProctorEvents: () => void;
}

export function AssignExamAndProctoringTab({
  exams,
  selectedExamId,
  onSelectExam,
  assignDashboard,
  proctorEvents,
  lookups,
  onAssignExam,
  onSearchDashboard,
  onToggleProctoring,
  onOpenPreview,
  onOpenAssignmentImport,
  onExportAssignments,
  onExportProctorEvents,
}: AssignTabProps) {
  const [targetSectionId, setTargetSectionId] = useState('');
  const [targetStudentId, setTargetStudentId] = useState('');
  const [opensAt, setOpensAt] = useState('2026-12-14T09:00');
  const [closesAt, setClosesAt] = useState('2026-12-31T18:00');
  const [dashSearch, setDashSearch] = useState('');
  const [dashStatus, setDashStatus] = useState('all');
  const [dashSection, setDashSection] = useState('all');
  const [snapshotSec, setSnapshotSec] = useState(
    String(assignDashboard?.proctoring_config?.snapshot_interval_sec ?? 120)
  );
  const [warnTabSwitch, setWarnTabSwitch] = useState(
    assignDashboard?.proctoring_config?.warn_on_tab_switch !== false
  );
  const [warnFullscreen, setWarnFullscreen] = useState(
    assignDashboard?.proctoring_config?.warn_on_fullscreen_exit !== false
  );

  const summary = assignDashboard?.student_summary || {};
  const students = assignDashboard?.students || [];

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExamId) return;
    await onAssignExam({
      exam_id: selectedExamId,
      section_id: targetSectionId || undefined,
      student_id: targetStudentId || undefined,
      opens_at: opensAt ? new Date(opensAt).toISOString() : null,
      closes_at: closesAt ? new Date(closesAt).toISOString() : null,
    });
    setTargetSectionId('');
    setTargetStudentId('');
  };

  return (
    <div data-testid="online-exam-assign-panel" className="space-y-6">
      {/* Exam Chooser & Preview Bar */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm flex flex-wrap items-end justify-between gap-3">
        <div className="flex-1 min-w-[240px]">
          <label htmlFor="oe-assign-exam-select" className="block text-xs font-medium text-[#5D676E] mb-1">
            Online exam to assign &amp; monitor
          </label>
          <select
            id="oe-assign-exam-select"
            value={selectedExamId}
            onChange={(e) => onSelectExam(e.target.value)}
            className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B]"
          >
            {exams.map((ex: any) => (
              <option key={ex.id} value={ex.id}>
                {ex.course_code ? `${ex.course_code} — ` : ''}
                {ex.name} ({ex.status})
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          {selectedExamId && (
            <Button variant="secondary" onClick={() => onOpenPreview(selectedExamId)}>
              Preview question paper
            </Button>
          )}
          <Button variant="secondary" onClick={onOpenAssignmentImport}>
            Import assignments CSV
          </Button>
          <Button variant="quiet" onClick={onExportAssignments}>
            Export assignments CSV
          </Button>
        </div>
      </section>

      {/* Assign Exam Form */}
      <form
        onSubmit={handleAssignSubmit}
        className="rounded-lg border border-[#D5DBD7] bg-white p-4 sm:p-5 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-2.5">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">Assign online exam to section or student</h2>
            <p className="text-xs text-[#5D676E]">
              Schedule availability windows by division/section or individual student ERP ID &amp; PRN.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="oe-assign-sec" className="block text-xs font-medium text-[#5D676E] mb-1">
              Assign to section / division
            </label>
            <select
              id="oe-assign-sec"
              value={targetSectionId}
              onChange={(e) => setTargetSectionId(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2 text-xs"
            >
              <option value="">-- Optional section --</option>
              {(lookups?.sections || []).map((s: any) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.term_name} · {s.student_count} students)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="oe-assign-stu" className="block text-xs font-medium text-[#5D676E] mb-1">
              Or assign to individual student (ERP ID / PRN)
            </label>
            <select
              id="oe-assign-stu"
              value={targetStudentId}
              onChange={(e) => setTargetStudentId(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2 text-xs"
            >
              <option value="">-- Optional student --</option>
              {(lookups?.students || []).map((st: any) => (
                <option key={st.id} value={st.id}>
                  {st.full_name} ({st.erp_id} · {st.prn})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="oe-assign-opens" className="block text-xs font-medium text-[#5D676E] mb-1">
              Opens at
            </label>
            <input
              id="oe-assign-opens"
              type="datetime-local"
              value={opensAt}
              onChange={(e) => setOpensAt(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2 text-xs"
            />
          </div>
          <div>
            <label htmlFor="oe-assign-closes" className="block text-xs font-medium text-[#5D676E] mb-1">
              Closes at
            </label>
            <input
              id="oe-assign-closes"
              type="datetime-local"
              value={closesAt}
              onChange={(e) => setClosesAt(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2 text-xs"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <Button type="submit" disabled={!selectedExamId || (!targetSectionId && !targetStudentId)}>
            Assign exam
          </Button>
        </div>
      </form>

      {/* Proctoring Configuration & Non-Auto-Fail Guarantee */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">Proctoring configuration &amp; live event monitor</h2>
            <p className="text-xs text-[#1F7A4D] font-medium">
              Policy: Proctoring events (tab switch, fullscreen exit, face alerts, snapshots) are logged for review and never auto-fail a student.
            </p>
          </div>
          <Badge variant={assignDashboard?.proctoring_enabled ? 'success' : 'neutral'}>
            {assignDashboard?.proctoring_enabled ? 'Proctoring active' : 'Proctoring off'}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#22272B]">
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={warnTabSwitch}
              onChange={(e) => setWarnTabSwitch(e.target.checked)}
            />
            Log tab switch (`tab_switch`)
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={warnFullscreen}
              onChange={(e) => setWarnFullscreen(e.target.checked)}
            />
            Log fullscreen exit (`fullscreen_exit`)
          </label>
          <div className="inline-flex items-center gap-1.5">
            <span>Snapshot interval (sec):</span>
            <input
              type="number"
              min={15}
              max={3600}
              aria-label="Snapshot interval seconds"
              value={snapshotSec}
              onChange={(e) => setSnapshotSec(e.target.value)}
              className="w-20 rounded border border-[#D5DBD7] px-2 py-1 text-xs"
            />
          </div>
          {selectedExamId && (
            <Button
              variant="secondary"
              onClick={() =>
                onToggleProctoring(selectedExamId, !assignDashboard?.proctoring_enabled, {
                  warn_on_tab_switch: warnTabSwitch,
                  warn_on_fullscreen_exit: warnFullscreen,
                  warn_on_copy_paste: true,
                  snapshot_interval_sec: Number(snapshotSec) || 120,
                })
              }
            >
              {assignDashboard?.proctoring_enabled ? 'Disable proctoring' : 'Enable proctoring'}
            </Button>
          )}
          <Button variant="quiet" onClick={onExportProctorEvents}>
            Export proctor logs CSV
          </Button>
        </div>
      </section>

      {/* Enhanced Assign Exam Dashboard with Student Summary, Search, ERP ID & PRN Visibility */}
      <section className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-lg border border-[#D5DBD7] bg-white p-3 shadow-sm">
            <div className="text-xs text-[#5D676E]">Assigned students</div>
            <div className="mt-1 text-xl font-bold text-[#1E3A5F]">{summary.total_assigned_students ?? 0}</div>
          </div>
          <div className="rounded-lg border border-[#D5DBD7] bg-white p-3 shadow-sm">
            <div className="text-xs text-[#5D676E]">Yet to start</div>
            <div className="mt-1 text-xl font-bold text-[#22272B]">{summary.not_started_count ?? 0}</div>
          </div>
          <div className="rounded-lg border border-[#D5DBD7] bg-white p-3 shadow-sm">
            <div className="text-xs text-[#5D676E]">In progress</div>
            <div className="mt-1 text-xl font-bold text-[#E3A21A]">{summary.in_progress_count ?? 0}</div>
          </div>
          <div className="rounded-lg border border-[#D5DBD7] bg-white p-3 shadow-sm">
            <div className="text-xs text-[#5D676E]">Submitted / Graded</div>
            <div className="mt-1 text-xl font-bold text-[#1F7A4D]">{summary.submitted_or_graded_count ?? 0}</div>
          </div>
          <div className="rounded-lg border border-[#D5DBD7] bg-white p-3 shadow-sm">
            <div className="text-xs text-[#5D676E]">Proctor-logged students</div>
            <div className="mt-1 text-xl font-bold text-[#B42318]">{summary.proctor_flagged_students ?? 0}</div>
          </div>
          <div className="rounded-lg border border-[#D5DBD7] bg-white p-3 shadow-sm">
            <div className="text-xs text-[#5D676E]">Total proctor events</div>
            <div className="mt-1 text-xl font-bold text-[#1E3A5F]">{summary.total_proctor_events ?? 0}</div>
          </div>
        </div>

        <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#22272B]">
              Assigned exam student roster (ERP ID &amp; PRN visibility)
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                aria-label="Search assigned students by name, ERP ID, or PRN"
                placeholder="Search student, ERP ID, PRN, roll no..."
                value={dashSearch}
                onChange={(e) => setDashSearch(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs w-56"
              />
              <select
                aria-label="Filter assigned students by section"
                value={dashSection}
                onChange={(e) => setDashSection(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
              >
                <option value="all">All sections</option>
                {(lookups?.sections || []).map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter assigned students by attempt status"
                value={dashStatus}
                onChange={(e) => setDashStatus(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
              >
                <option value="all">All statuses</option>
                <option value="not_started">Not started</option>
                <option value="in_progress">In progress</option>
                <option value="submitted">Submitted</option>
                <option value="graded">Graded</option>
              </select>
              <Button
                variant="secondary"
                onClick={() => onSearchDashboard(dashSearch, dashStatus, dashSection)}
              >
                Filter roster
              </Button>
            </div>
          </div>

          {students.length === 0 ? (
            <EmptyState
              title="No students assigned yet"
              description="Assign this online exam to a division/section or individual student above to track live ERP ID & PRN attempts."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px] leading-[18px]">
                <thead className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                  <tr>
                    <th className="px-3 py-2">Student &amp; Roll No</th>
                    <th className="px-3 py-2">ERP ID</th>
                    <th className="px-3 py-2">PRN</th>
                    <th className="px-3 py-2">Section</th>
                    <th className="px-3 py-2">Attempt Status</th>
                    <th className="px-3 py-2">Score</th>
                    <th className="px-3 py-2">Proctoring Logs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {students.map((st: any) => (
                    <tr key={st.student_id} className="hover:bg-[#F4F6F3]/60">
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-[#22272B]">{st.student_name}</div>
                        <div className="text-xs text-[#5D676E]">
                          Roll: {st.roll_no || '—'} · Adm: {st.admission_no}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs font-semibold text-[#1E3A5F]">{st.erp_id}</td>
                      <td className="px-3 py-2.5 font-mono text-xs font-semibold text-[#22272B]">{st.prn}</td>
                      <td className="px-3 py-2.5 text-xs">{st.section_name || st.assign_via}</td>
                      <td className="px-3 py-2.5">
                        <Badge
                          variant={
                            st.attempt_status === 'graded' || st.attempt_status === 'submitted'
                              ? 'success'
                              : st.attempt_status === 'in_progress'
                              ? 'attention'
                              : 'neutral'
                          }
                        >
                          {st.attempt_status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-[#22272B]">
                        {st.total_marks !== null && st.total_marks !== undefined ? `${st.total_marks} M` : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        {st.proctor_events_count > 0 ? (
                          <span className="text-[#B42318] font-medium">
                            {st.proctor_events_count} logged (Tab: {st.tab_switches}, FS: {st.fullscreen_exits}, Cam:{' '}
                            {st.face_alerts + st.snapshots}) — Not auto-failed
                          </span>
                        ) : (
                          <span className="text-[#1F7A4D]">Clean (0 events)</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Proctoring Event Feed */}
        {proctorEvents.length > 0 && (
          <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-2">
            <h3 className="text-sm font-semibold text-[#22272B]">Recent proctoring events log</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[#5D676E]">
                  <tr>
                    <th className="px-3 py-2">Timestamp (IST)</th>
                    <th className="px-3 py-2">Student (ERP ID · PRN)</th>
                    <th className="px-3 py-2">Exam</th>
                    <th className="px-3 py-2">Event Kind</th>
                    <th className="px-3 py-2">Attempt Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {proctorEvents.slice(0, 10).map((ev: any) => (
                    <tr key={ev.id}>
                      <td className="px-3 py-2">{ev.at_ist}</td>
                      <td className="px-3 py-2">
                        {ev.student_name} ({ev.erp_id} · {ev.prn})
                      </td>
                      <td className="px-3 py-2">{ev.exam_name}</td>
                      <td className="px-3 py-2">
                        <Badge variant="attention">{ev.kind}</Badge>
                      </td>
                      <td className="px-3 py-2 text-[#1F7A4D]">
                        Logged only ({ev.attempt_status}) — Never auto-fails
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export interface ResultAnalysisTabProps {
  exams: any[];
  selectedExamId: string;
  onSelectExam: (id: string) => void;
  resultAnalysis: any;
  onSaveLearnerRule: (payload: any, ruleId?: string) => Promise<void>;
  onAssignRemedialToSlow: (sourceExamId: string) => Promise<void>;
  onExportAttempts: () => void;
  onPrintResultPdf: (examId: string) => Promise<void>;
}

export function ResultAnalysisTab({
  exams,
  selectedExamId,
  onSelectExam,
  resultAnalysis,
  onSaveLearnerRule,
  onAssignRemedialToSlow,
  onExportAttempts,
  onPrintResultPdf,
}: ResultAnalysisTabProps) {
  const kpis = resultAnalysis?.kpis || {};
  const rule = resultAnalysis?.rule || {};
  const slowBand = (rule.levels || []).find((l: any) => l.name === 'slow') || { max_pct: 40 };
  const advBand = (rule.levels || []).find((l: any) => l.name === 'advanced') || { min_pct: 75 };

  const [slowMaxPct, setSlowMaxPct] = useState(String(slowBand.max_pct ?? 40));
  const [advMinPct, setAdvMinPct] = useState(String(advBand.min_pct ?? 75));
  const [remedialEnabled, setRemedialEnabled] = useState(rule.remedial_assignment !== false);

  useEffect(() => {
    const sb = (resultAnalysis?.rule?.levels || []).find((l: any) => l.name === 'slow');
    const ab = (resultAnalysis?.rule?.levels || []).find((l: any) => l.name === 'advanced');
    if (sb?.max_pct !== undefined) setSlowMaxPct(String(sb.max_pct));
    if (ab?.min_pct !== undefined) setAdvMinPct(String(ab.min_pct));
    if (resultAnalysis?.rule?.remedial_assignment !== undefined) {
      setRemedialEnabled(Boolean(resultAnalysis.rule.remedial_assignment));
    }
  }, [resultAnalysis]);

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const sMax = Number(slowMaxPct) || 40;
    const aMin = Number(advMinPct) || 75;
    await onSaveLearnerRule(
      {
        offering_id: resultAnalysis?.exam?.offering_id || null,
        remedial_assignment: remedialEnabled,
        levels: [
          { name: 'slow', label: 'Slow Learner', min_pct: 0, max_pct: sMax },
          { name: 'average', label: 'Average Learner', min_pct: Number((sMax + 0.01).toFixed(2)), max_pct: Number((aMin - 0.01).toFixed(2)) },
          { name: 'advanced', label: 'Advanced Learner', min_pct: aMin, max_pct: 100 },
        ],
      },
      rule?.id || undefined
    );
  };

  return (
    <div data-testid="online-exam-results-panel" className="space-y-6">
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm flex flex-wrap items-end justify-between gap-3">
        <div className="flex-1 min-w-[240px]">
          <label htmlFor="oe-results-exam-select" className="block text-xs font-medium text-[#5D676E] mb-1">
            Select online exam for result &amp; learner analysis
          </label>
          <select
            id="oe-results-exam-select"
            value={selectedExamId}
            onChange={(e) => onSelectExam(e.target.value)}
            className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B]"
          >
            {exams.map((ex: any) => (
              <option key={ex.id} value={ex.id}>
                {ex.course_code ? `${ex.course_code} — ` : ''}
                {ex.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onExportAttempts}>
            Export student scores CSV
          </Button>
          {selectedExamId && (
            <Button onClick={() => onPrintResultPdf(selectedExamId)}>Print result analysis PDF</Button>
          )}
        </div>
      </section>

      {/* KPIs */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Completed attempts</div>
          <div className="mt-1 text-xl font-bold text-[#1E3A5F]">{kpis.completed_attempts ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Average score</div>
          <div className="mt-1 text-xl font-bold text-[#22272B]">
            {kpis.average_score ?? '0.00'} ({kpis.average_percentage ?? '0.00'}%)
          </div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Pass rate</div>
          <div className="mt-1 text-xl font-bold text-[#1F7A4D]">{kpis.pass_percentage ?? '0.00'}%</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Slow learners</div>
          <div className="mt-1 text-xl font-bold text-[#B42318]">{kpis.slow_learners_count ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Average learners</div>
          <div className="mt-1 text-xl font-bold text-[#22272B]">{kpis.average_learners_count ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
          <div className="text-xs text-[#5D676E]">Advanced learners</div>
          <div className="mt-1 text-xl font-bold text-[#1F7A4D]">{kpis.advanced_learners_count ?? 0}</div>
        </div>
      </section>

      {/* 1. View Student Performance */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
        <h2 className="text-base font-semibold text-[#22272B]">View student performance</h2>
        {(resultAnalysis?.student_performance || []).length === 0 ? (
          <EmptyState
            title="No student attempts recorded yet"
            description="Once students submit their online exam, auto-scored marks, percentages, and learner level classifications appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px] leading-[18px]">
              <thead className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                <tr>
                  <th className="px-3 py-2">Student</th>
                  <th className="px-3 py-2">ERP ID &amp; PRN</th>
                  <th className="px-3 py-2">Set</th>
                  <th className="px-3 py-2">Score / Max</th>
                  <th className="px-3 py-2">Percentage</th>
                  <th className="px-3 py-2">Result</th>
                  <th className="px-3 py-2">Learner Level</th>
                  <th className="px-3 py-2">Proctoring</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(resultAnalysis?.student_performance || []).map((sp: any) => (
                  <tr key={sp.attempt_id}>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-[#22272B]">{sp.student_name}</div>
                      <div className="text-xs text-[#5D676E]">{sp.section_name || `Roll ${sp.roll_no || '—'}`}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs">
                      <span className="font-semibold text-[#1E3A5F]">{sp.erp_id}</span> · {sp.prn}
                    </td>
                    <td className="px-3 py-2.5 text-xs">{sp.set_label || 'A'}</td>
                    <td className="px-3 py-2.5 font-semibold">
                      {sp.obtained_marks} / {sp.max_marks}
                    </td>
                    <td className="px-3 py-2.5">{sp.percentage}%</td>
                    <td className="px-3 py-2.5">
                      <Badge variant={sp.is_pass ? 'success' : 'danger'}>{sp.result_label}</Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge
                        variant={
                          sp.learner_level === 'advanced'
                            ? 'success'
                            : sp.learner_level === 'slow'
                            ? 'danger'
                            : 'info'
                        }
                      >
                        {sp.learner_level_label}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-xs">{sp.proctor_events_count} events</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 2. View Question wise Analysis */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
        <h2 className="text-base font-semibold text-[#22272B]">View question-wise analysis</h2>
        {(resultAnalysis?.question_wise_analysis || []).length === 0 ? (
          <EmptyState
            title="No questions in selected exam"
            description="Add objective questions in the Exam questions tab to compute facility and accuracy statistics."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px] leading-[18px]">
              <thead className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                <tr>
                  <th className="px-3 py-2">Q#</th>
                  <th className="px-3 py-2">Question &amp; Type</th>
                  <th className="px-3 py-2">OBE (CO · PI · Bloom)</th>
                  <th className="px-3 py-2">Marks</th>
                  <th className="px-3 py-2">Correct / Attempted</th>
                  <th className="px-3 py-2">Accuracy %</th>
                  <th className="px-3 py-2">Avg Marks</th>
                  <th className="px-3 py-2">Insight</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(resultAnalysis?.question_wise_analysis || []).map((qa: any) => (
                  <tr key={qa.question_id}>
                    <td className="px-3 py-2.5 font-semibold">Q{qa.seq}</td>
                    <td className="px-3 py-2.5 max-w-md">
                      <div className="text-[#22272B] line-clamp-2">{qa.body}</div>
                      <div className="text-xs text-[#5D676E]">{qa.qtype}</div>
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      {qa.co_code || 'CO—'} · {qa.pi_code ? `PI ${qa.pi_code} · ` : ''}
                      {qa.bloom_label || 'Bloom—'}
                    </td>
                    <td className="px-3 py-2.5">{qa.max_marks}</td>
                    <td className="px-3 py-2.5 text-xs">
                      {qa.correct_count} correct / {qa.attempted_count} attempted ({qa.unattempted_count} skipped)
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-[#1E3A5F]">{qa.accuracy_pct}%</td>
                    <td className="px-3 py-2.5">{qa.average_marks}</td>
                    <td className="px-3 py-2.5">
                      <Badge
                        variant={
                          Number(qa.accuracy_pct) >= 75
                            ? 'success'
                            : Number(qa.accuracy_pct) >= 45
                            ? 'info'
                            : 'attention'
                        }
                      >
                        {qa.difficulty_insight}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 3. Advanced / Slow Learner Performance Analysis & Rule Config */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Advanced / slow learner performance analysis
            </h2>
            <p className="text-xs text-[#5D676E]">
              Configure `learner_level_rule` percentage thresholds and trigger remedial online assignments for slow learners.
            </p>
          </div>
          {selectedExamId && (resultAnalysis?.learner_groups?.slow || []).length > 0 && (
            <Button onClick={() => onAssignRemedialToSlow(selectedExamId)}>
              Assign remedial exam to slow learners ({resultAnalysis.learner_groups.slow.length})
            </Button>
          )}
        </div>

        <form onSubmit={handleSaveRule} className="flex flex-wrap items-end gap-3 text-xs">
          <div>
            <label htmlFor="oe-slow-max" className="block font-medium text-[#5D676E] mb-1">
              Slow learner max %
            </label>
            <input
              id="oe-slow-max"
              type="number"
              min={5}
              max={70}
              value={slowMaxPct}
              onChange={(e) => setSlowMaxPct(e.target.value)}
              className="w-28 rounded border border-[#D5DBD7] px-2.5 py-1.5"
            />
          </div>
          <div>
            <label htmlFor="oe-adv-min" className="block font-medium text-[#5D676E] mb-1">
              Advanced learner min %
            </label>
            <input
              id="oe-adv-min"
              type="number"
              min={50}
              max={99}
              value={advMinPct}
              onChange={(e) => setAdvMinPct(e.target.value)}
              className="w-28 rounded border border-[#D5DBD7] px-2.5 py-1.5"
            />
          </div>
          <label className="inline-flex items-center gap-1.5 pb-1.5">
            <input
              type="checkbox"
              checked={remedialEnabled}
              onChange={(e) => setRemedialEnabled(e.target.checked)}
            />
            Auto-flag slow learners for remedial assignment
          </label>
          <Button type="submit" variant="secondary">
            Save learner level rule
          </Button>
        </form>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded border border-[#FCE9E7] bg-[#FCE9E7]/40 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#B42318]">
                Slow learners (&le; {slowMaxPct}%) — Remedial cohort
              </span>
              <Badge variant="danger">{(resultAnalysis?.learner_groups?.slow || []).length}</Badge>
            </div>
            {(resultAnalysis?.learner_groups?.slow || []).length === 0 ? (
              <p className="text-xs text-[#5D676E]">No students currently fall in the slow learner band.</p>
            ) : (
              <ul className="space-y-1 text-xs">
                {(resultAnalysis?.learner_groups?.slow || []).map((s: any) => (
                  <li key={s.student_id} className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded border border-[#D5DBD7]">
                    <span>
                      <strong>{s.student_name}</strong> ({s.erp_id} · {s.prn})
                    </span>
                    <span className="font-semibold text-[#B42318]">{s.percentage}%</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded border border-[#E5F3EB] bg-[#E5F3EB]/50 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#1F7A4D]">
                Advanced learners (&ge; {advMinPct}%) — Peer mentors &amp; enrichment
              </span>
              <Badge variant="success">{(resultAnalysis?.learner_groups?.advanced || []).length}</Badge>
            </div>
            {(resultAnalysis?.learner_groups?.advanced || []).length === 0 ? (
              <p className="text-xs text-[#5D676E]">No students currently fall in the advanced learner band.</p>
            ) : (
              <ul className="space-y-1 text-xs">
                {(resultAnalysis?.learner_groups?.advanced || []).map((s: any) => (
                  <li key={s.student_id} className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded border border-[#D5DBD7]">
                    <span>
                      <strong>{s.student_name}</strong> ({s.erp_id} · {s.prn})
                    </span>
                    <span className="font-semibold text-[#1F7A4D]">{s.percentage}%</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

export interface AssignmentsAndRemedialTabProps {
  exams: any[];
  assignments: any[];
  lookups: any;
  onAddAssignment: (payload: any) => Promise<void>;
  onCreateRemedial: (payload: any) => Promise<void>;
  onDeleteAssignment: (id: string) => Promise<void>;
  onExportAssignments: () => void;
}

export function AssignmentsAndRemedialTab({
  exams,
  assignments,
  lookups,
  onAddAssignment,
  onCreateRemedial,
  onDeleteAssignment,
  onExportAssignments,
}: AssignmentsAndRemedialTabProps) {
  const [assignExamId, setAssignExamId] = useState(exams[0]?.id || '');
  const [assignSectionId, setAssignSectionId] = useState('');
  const [assignStudentId, setAssignStudentId] = useState('');
  const [opensAt, setOpensAt] = useState('2026-12-14T09:00');
  const [closesAt, setClosesAt] = useState('2026-12-31T23:00');

  const [sourceExamId, setSourceExamId] = useState(exams[0]?.id || '');
  const [remedialTitle, setRemedialTitle] = useState('Remedial Online Assignment — Concept Mastery Recovery');
  const [maxPctOverride, setMaxPctOverride] = useState('40');

  useEffect(() => {
    if (!assignExamId && exams[0]?.id) setAssignExamId(exams[0].id);
    if (!sourceExamId && exams[0]?.id) setSourceExamId(exams[0].id);
  }, [exams, assignExamId, sourceExamId]);

  const submitAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await onAddAssignment({
      exam_id: assignExamId,
      section_id: assignSectionId || undefined,
      student_id: assignStudentId || undefined,
      opens_at: opensAt ? new Date(opensAt).toISOString() : null,
      closes_at: closesAt ? new Date(closesAt).toISOString() : null,
    });
    setAssignSectionId('');
    setAssignStudentId('');
  };

  const submitRemedial = async (e: React.FormEvent) => {
    e.preventDefault();
    await onCreateRemedial({
      source_exam_id: sourceExamId,
      remedial_title: remedialTitle,
      max_pct_override: Number(maxPctOverride) || 40,
      opens_at: new Date().toISOString(),
      closes_at: new Date(Date.now() + 14 * 86400000).toISOString(),
    });
  };

  return (
    <div data-testid="online-exam-assignments-panel" className="space-y-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Add Assignment */}
        <form onSubmit={submitAdd} className="rounded-lg border border-[#D5DBD7] bg-white p-4 sm:p-5 shadow-sm space-y-3">
          <h2 className="text-base font-semibold text-[#22272B]">Add online exam / practice assignment</h2>
          <div className="space-y-2.5 text-xs">
            <div>
              <label htmlFor="oe-add-asgn-exam" className="block font-medium text-[#5D676E] mb-1">
                Online exam or assignment paper
              </label>
              <select
                id="oe-add-asgn-exam"
                value={assignExamId}
                onChange={(e) => setAssignExamId(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
              >
                {exams.map((ex: any) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.category})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label htmlFor="oe-add-asgn-sec" className="block font-medium text-[#5D676E] mb-1">
                  Target section
                </label>
                <select
                  id="oe-add-asgn-sec"
                  value={assignSectionId}
                  onChange={(e) => setAssignSectionId(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
                >
                  <option value="">-- Optional section --</option>
                  {(lookups?.sections || []).map((s: any) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="oe-add-asgn-stu" className="block font-medium text-[#5D676E] mb-1">
                  Target student (ERP ID / PRN)
                </label>
                <select
                  id="oe-add-asgn-stu"
                  value={assignStudentId}
                  onChange={(e) => setAssignStudentId(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
                >
                  <option value="">-- Optional student --</option>
                  {(lookups?.students || []).map((st: any) => (
                    <option key={st.id} value={st.id}>
                      {st.full_name} ({st.erp_id})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label htmlFor="oe-asgn-open" className="block font-medium text-[#5D676E] mb-1">
                  Opens at
                </label>
                <input
                  id="oe-asgn-open"
                  type="datetime-local"
                  value={opensAt}
                  onChange={(e) => setOpensAt(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label htmlFor="oe-asgn-close" className="block font-medium text-[#5D676E] mb-1">
                  Closes at
                </label>
                <input
                  id="oe-asgn-close"
                  type="datetime-local"
                  value={closesAt}
                  onChange={(e) => setClosesAt(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
                />
              </div>
            </div>
          </div>
          <Button type="submit" disabled={!assignExamId || (!assignSectionId && !assignStudentId)}>
            Add assignment
          </Button>
        </form>

        {/* Assignment-Based Remedial Learning */}
        <form
          onSubmit={submitRemedial}
          className="rounded-lg border border-[#E3A21A] bg-[#FBF1DA]/35 p-4 sm:p-5 shadow-sm space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#22272B]">
              Assignment-based remedial learning (Slow learners)
            </h2>
            <Badge variant="attention">OBE Remedial Loop</Badge>
          </div>
          <p className="text-xs text-[#5D676E]">
            Automatically detects slow learners from a completed online exam and assigns them a targeted remedial objective assignment.
          </p>
          <div className="space-y-2.5 text-xs">
            <div>
              <label htmlFor="oe-rem-src" className="block font-medium text-[#5D676E] mb-1">
                Source online exam
              </label>
              <select
                id="oe-rem-src"
                value={sourceExamId}
                onChange={(e) => setSourceExamId(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-2"
              >
                {exams.map((ex: any) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="oe-rem-title" className="block font-medium text-[#5D676E] mb-1">
                Remedial online assignment title
              </label>
              <input
                id="oe-rem-title"
                type="text"
                value={remedialTitle}
                onChange={(e) => setRemedialTitle(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-2"
              />
            </div>
            <div>
              <label htmlFor="oe-rem-pct" className="block font-medium text-[#5D676E] mb-1">
                Slow learner cutoff percentage (&le; %)
              </label>
              <input
                id="oe-rem-pct"
                type="number"
                min={5}
                max={80}
                value={maxPctOverride}
                onChange={(e) => setMaxPctOverride(e.target.value)}
                className="w-32 rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5"
              />
            </div>
          </div>
          <Button type="submit" disabled={!sourceExamId}>
            Generate &amp; assign remedial learning
          </Button>
        </form>
      </div>

      {/* Assignments List */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#22272B]">
            Scheduled online exam &amp; remedial assignments ({assignments.length})
          </h3>
          <Button variant="quiet" onClick={onExportAssignments}>
            Export CSV
          </Button>
        </div>
        {assignments.length === 0 ? (
          <EmptyState
            title="No exam assignments scheduled"
            description="Use Add assignment or Remedial learning above to assign online assessments."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px] leading-[18px]">
              <thead className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                <tr>
                  <th className="px-3 py-2">Exam / Assignment</th>
                  <th className="px-3 py-2">Kind</th>
                  <th className="px-3 py-2">Assigned Target (Section or ERP ID / PRN)</th>
                  <th className="px-3 py-2">Opens At (IST)</th>
                  <th className="px-3 py-2">Closes At (IST)</th>
                  <th className="px-3 py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {assignments.map((a: any) => (
                  <tr key={a.id}>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-[#22272B]">{a.exam_name}</div>
                      <div className="text-xs text-[#5D676E]">{a.course_code}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant={a.is_remedial ? 'attention' : 'info'}>
                        {a.is_remedial ? 'Remedial Assignment' : 'Online Exam'}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      {a.student_id ? (
                        <span>
                          <strong>{a.student_name}</strong> ({a.erp_id} · {a.prn})
                        </span>
                      ) : (
                        <span>Section: <strong>{a.section_name}</strong></span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs">{a.opens_at_ist || 'Immediate'}</td>
                    <td className="px-3 py-2.5 text-xs">{a.closes_at_ist || 'No expiry'}</td>
                    <td className="px-3 py-2.5">
                      <Button variant="quiet" onClick={() => onDeleteAssignment(a.id)}>
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export interface EditDetailsAndDossierTabProps {
  exams: any[];
  selectedExamId: string;
  onSelectExam: (id: string) => void;
  examDossier: any;
  lookups: any;
  settingsBundle: any;
  onUpdateExamDetails: (examId: string, payload: any) => Promise<void>;
  onSaveTemplate: (payload: any) => Promise<void>;
  onPrintDossier: (examId: string) => Promise<void>;
}

export function EditDetailsAndDossierTab({
  exams,
  selectedExamId,
  onSelectExam,
  examDossier,
  lookups,
  settingsBundle,
  onUpdateExamDetails,
  onSaveTemplate,
  onPrintDossier,
}: EditDetailsAndDossierTabProps) {
  const currentExam = exams.find((e) => String(e.id) === String(selectedExamId)) || exams[0] || null;

  const [name, setName] = useState('');
  const [offeringId, setOfferingId] = useState('');
  const [category, setCategory] = useState('quiz');
  const [scheme, setScheme] = useState('regular');
  const [status, setStatus] = useState('published');
  const [durationMin, setDurationMin] = useState('45');
  const [maxMarks, setMaxMarks] = useState('20.00');
  const [passMarks, setPassMarks] = useState('8.00');
  const [showResult, setShowResult] = useState(true);
  const [proctoring, setProctoring] = useState(true);
  const [requiresModelAnswer, setRequiresModelAnswer] = useState(false);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleAnswers, setShuffleAnswers] = useState(true);
  const [instructions, setInstructions] = useState('');

  const defaultTmpl = settingsBundle?.templates?.[0] || {};
  const [tmplName, setTmplName] = useState(
    defaultTmpl.name || 'Official Online Exam Question Paper & Result Analysis Dossier'
  );
  const [tmplOrientation, setTmplOrientation] = useState<'portrait' | 'landscape'>(
    defaultTmpl.orientation || 'portrait'
  );

  useEffect(() => {
    if (currentExam) {
      setName(currentExam.name || '');
      setOfferingId(currentExam.offering_id || '');
      setCategory(currentExam.category || 'quiz');
      setScheme(currentExam.scheme || 'regular');
      setStatus(currentExam.status || 'draft');
      setDurationMin(String(currentExam.duration_min ?? 45));
      setMaxMarks(String(currentExam.max_marks ?? '20.00'));
      setPassMarks(String(currentExam.pass_marks ?? '8.00'));
      setShowResult(Boolean(currentExam.show_result_to_students));
      setProctoring(Boolean(currentExam.proctoring));
      setRequiresModelAnswer(Boolean(currentExam.requires_model_answer));
      setShuffleQuestions(currentExam.paper_settings?.shuffle_questions !== false);
      setShuffleAnswers(currentExam.paper_settings?.shuffle_answers !== false);
      setInstructions(
        currentExam.paper_settings?.instructions ||
          'Answer all objective questions carefully. Objective answers are auto-scored upon submission.'
      );
    }
  }, [currentExam]);

  useEffect(() => {
    if (settingsBundle?.templates?.[0]) {
      setTmplName(settingsBundle.templates[0].name);
      setTmplOrientation(settingsBundle.templates[0].orientation || 'portrait');
    }
  }, [settingsBundle]);

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentExam) return;
    await onUpdateExamDetails(currentExam.id, {
      name,
      offering_id: offeringId || lookups?.offerings?.[0]?.id,
      category,
      scheme,
      mode: 'online',
      status,
      duration_min: Number(durationMin) || 45,
      max_marks: maxMarks,
      pass_marks: passMarks,
      show_result_to_students: showResult,
      proctoring,
      requires_model_answer: requiresModelAnswer,
      settings: {
        shuffle_questions: shuffleQuestions,
        shuffle_answers: shuffleAnswers,
        instructions,
      },
    });
  };

  const bp = examDossier?.paper_blueprint || {};
  const ap = examDossier?.assignment_and_proctoring || {};
  const ra = examDossier?.result_and_learner_analysis || {};

  return (
    <div data-testid="online-exam-details-panel" className="space-y-6">
      {/* Selector */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm flex flex-wrap items-end justify-between gap-3">
        <div className="flex-1 min-w-[240px]">
          <label htmlFor="oe-details-exam-select" className="block text-xs font-medium text-[#5D676E] mb-1">
            Selected online exam for Edit Details &amp; 360° Details Page
          </label>
          <select
            id="oe-details-exam-select"
            value={selectedExamId}
            onChange={(e) => onSelectExam(e.target.value)}
            className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B]"
          >
            {exams.map((ex: any) => (
              <option key={ex.id} value={ex.id}>
                {ex.course_code ? `${ex.course_code} — ` : ''}
                {ex.name}
              </option>
            ))}
          </select>
        </div>
        {selectedExamId && (
          <Button onClick={() => onPrintDossier(selectedExamId)}>Print exam dossier PDF</Button>
        )}
      </section>

      {/* Sub-module 6: Exam - Edit Details */}
      <form
        data-testid="online-exam-edit-details-section"
        onSubmit={handleSaveDetails}
        className="rounded-lg border border-[#D5DBD7] bg-white p-4 sm:p-5 shadow-sm space-y-4"
      >
        <div className="border-b border-[#D5DBD7] pb-2.5">
          <h2 className="text-base font-semibold text-[#22272B]">Exam — Edit details</h2>
          <p className="text-xs text-[#5D676E]">
            Modify online exam metadata, marks, duration, shuffle flags, proctoring, and candidate instructions.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="sm:col-span-2">
            <label htmlFor="oe-edit-name" className="block font-medium text-[#5D676E] mb-1">
              Online exam title
            </label>
            <input
              id="oe-edit-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>
          <div>
            <label htmlFor="oe-edit-off" className="block font-medium text-[#5D676E] mb-1">
              Course offering
            </label>
            <select
              id="oe-edit-off"
              value={offeringId}
              onChange={(e) => setOfferingId(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            >
              {(lookups?.offerings || []).map((o: any) => (
                <option key={o.id} value={o.id}>
                  {o.course_code} — {o.course_title} ({o.term_name})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="oe-edit-status" className="block font-medium text-[#5D676E] mb-1">
              Exam status
            </label>
            <select
              id="oe-edit-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            >
              <option value="draft">Draft</option>
              <option value="scheduled">Scheduled</option>
              <option value="live">Live</option>
              <option value="published">Published</option>
              <option value="locked">Locked</option>
            </select>
          </div>
          <div>
            <label htmlFor="oe-edit-cat" className="block font-medium text-[#5D676E] mb-1">
              Category
            </label>
            <select
              id="oe-edit-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            >
              <option value="quiz">Quiz</option>
              <option value="internal">Internal</option>
              <option value="end_term">End term</option>
              <option value="assignment">Assignment / Remedial</option>
              <option value="practical">Practical</option>
            </select>
          </div>
          <div>
            <label htmlFor="oe-edit-dur" className="block font-medium text-[#5D676E] mb-1">
              Duration (minutes)
            </label>
            <input
              id="oe-edit-dur"
              type="number"
              min={5}
              max={600}
              value={durationMin}
              onChange={(e) => setDurationMin(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>
          <div>
            <label htmlFor="oe-edit-max" className="block font-medium text-[#5D676E] mb-1">
              Max marks
            </label>
            <input
              id="oe-edit-max"
              type="text"
              value={maxMarks}
              onChange={(e) => setMaxMarks(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>
          <div>
            <label htmlFor="oe-edit-pass" className="block font-medium text-[#5D676E] mb-1">
              Pass marks
            </label>
            <input
              id="oe-edit-pass"
              type="text"
              value={passMarks}
              onChange={(e) => setPassMarks(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-5 text-xs text-[#22272B]">
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={showResult} onChange={(e) => setShowResult(e.target.checked)} />
            Show auto-scored result to students
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={proctoring} onChange={(e) => setProctoring(e.target.checked)} />
            Enable proctoring logging
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={requiresModelAnswer}
              onChange={(e) => setRequiresModelAnswer(e.target.checked)}
            />
            Show model answer / explanation
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={shuffleQuestions}
              onChange={(e) => setShuffleQuestions(e.target.checked)}
            />
            Shuffle questions order
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={shuffleAnswers} onChange={(e) => setShuffleAnswers(e.target.checked)} />
            Shuffle answer options
          </label>
        </div>

        <div>
          <label htmlFor="oe-edit-inst" className="block text-xs font-medium text-[#5D676E] mb-1">
            Candidate instructions
          </label>
          <textarea
            id="oe-edit-inst"
            rows={2}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            className="w-full rounded border border-[#D5DBD7] px-2.5 py-2 text-xs"
          />
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={!currentExam}>
            Save exam details
          </Button>
        </div>
      </form>

      {/* Sub-module 7: Consolidated 360-degree Details Page */}
      <section
        data-testid="online-exam-dossier-section"
        className="rounded-lg border border-[#D5DBD7] bg-white p-4 sm:p-5 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-2.5">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">Online exam details page (360° dossier)</h2>
            <p className="text-xs text-[#5D676E]">
              Consolidated overview of blueprint, question sets, assigned students (ERP ID &amp; PRN), proctoring, and learner outcomes.
            </p>
          </div>
          <Badge variant="info">{examDossier?.exam?.course_code || currentExam?.course_code || 'Online Exam'}</Badge>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
          <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3.5 space-y-1.5">
            <div className="font-semibold text-[#1E3A5F]">Question paper &amp; OBE blueprint</div>
            <div>Questions: <strong>{bp.question_count ?? 0}</strong> | Allocated: <strong>{bp.allocated_marks ?? '0.00'} M</strong></div>
            <div>Sets: {(bp.available_sets || []).map((s: any) => `Set ${s.label}`).join(', ') || 'Set A'}</div>
            <div>
              CO distribution:{' '}
              {(bp.co_marks_breakdown || []).map((c: any) => `${c.co_code}: ${c.marks}M`).join(' · ') || 'N/A'}
            </div>
            <div>
              Bloom distribution:{' '}
              {(bp.bloom_marks_breakdown || []).map((b: any) => `${b.bloom_label}: ${b.marks}M`).join(' · ') || 'N/A'}
            </div>
          </div>

          <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3.5 space-y-1.5">
            <div className="font-semibold text-[#1E3A5F]">Assignments &amp; proctoring coverage</div>
            <div>Assigned students: <strong>{ap.student_summary?.total_assigned_students ?? 0}</strong></div>
            <div>Submitted / Graded: <strong>{ap.student_summary?.submitted_or_graded_count ?? 0}</strong></div>
            <div>Proctoring enabled: <strong>{ap.proctoring_enabled ? 'Yes' : 'No'}</strong></div>
            <div>Logged proctoring events: <strong>{ap.student_summary?.total_proctor_events ?? 0}</strong> (0 auto-failed)</div>
          </div>

          <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3.5 space-y-1.5">
            <div className="font-semibold text-[#1E3A5F]">Result &amp; learner classification</div>
            <div>Average score: <strong>{ra.kpis?.average_score ?? '0.00'} ({ra.kpis?.average_percentage ?? '0.00'}%)</strong></div>
            <div>Pass rate: <strong>{ra.kpis?.pass_percentage ?? '0.00'}%</strong></div>
            <div>
              Slow: <strong className="text-[#B42318]">{ra.kpis?.slow_learners_count ?? 0}</strong> · Average:{' '}
              <strong>{ra.kpis?.average_learners_count ?? 0}</strong> · Advanced:{' '}
              <strong className="text-[#1F7A4D]">{ra.kpis?.advanced_learners_count ?? 0}</strong>
            </div>
            <div>Remedial assignments linked: <strong>{(ra.remedial_assignments || []).length}</strong></div>
          </div>
        </div>
      </section>

      {/* Editable Print Document Template */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 sm:p-5 shadow-sm space-y-3">
        <h3 className="text-sm font-semibold text-[#22272B]">Editable print `document_template`</h3>
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <div className="flex-1 min-w-[240px]">
            <label htmlFor="oe-tmpl-name" className="block font-medium text-[#5D676E] mb-1">
              Template name
            </label>
            <input
              id="oe-tmpl-name"
              type="text"
              value={tmplName}
              onChange={(e) => setTmplName(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
            />
          </div>
          <div>
            <label htmlFor="oe-tmpl-orient" className="block font-medium text-[#5D676E] mb-1">
              Page orientation
            </label>
            <select
              id="oe-tmpl-orient"
              value={tmplOrientation}
              onChange={(e) => setTmplOrientation(e.target.value as 'portrait' | 'landscape')}
              className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
            >
              <option value="portrait">Portrait (A4)</option>
              <option value="landscape">Landscape (A4)</option>
            </select>
          </div>
          <Button
            variant="secondary"
            onClick={() =>
              onSaveTemplate({
                id: defaultTmpl.id || undefined,
                name: tmplName,
                orientation: tmplOrientation,
                is_default: true,
              })
            }
          >
            Save print template
          </Button>
        </div>
      </section>
    </div>
  );
}
