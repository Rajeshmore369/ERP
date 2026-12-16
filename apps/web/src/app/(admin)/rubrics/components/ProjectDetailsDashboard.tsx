'use client';

import React, { useState, useEffect } from 'react';
import { Button, Badge } from '@campus-erp/ui';

type ProjectSubTab =
  | 'evaluate_students'
  | 'basic_details'
  | 'manage_attendees'
  | 'manage_rubric'
  | 'type_weightage';

interface ProjectDetailsDashboardProps {
  project: any;
  lookups: any;
  onSaveBasicDetails: (projectId: string, payload: Record<string, any>) => Promise<void>;
  onAddMembers: (projectId: string, studentIds: string[]) => Promise<void>;
  onRemoveMember: (projectId: string, studentId: string) => Promise<void>;
  onManageRubrics: (
    projectId: string,
    rubrics: Array<{ rubric_id: string; weight_pct?: number }>,
    notes?: string
  ) => Promise<void>;
  onSaveTypeAndWeightage: (projectId: string, payload: Record<string, any>) => Promise<void>;
  onCreateProjectTypeOption: (label: string, defaultKind: string) => Promise<void>;
  onEvaluateStudent: (
    projectId: string,
    payload: {
      student_id: string;
      scores: Array<{ criterion_id: string; score: number }>;
      navigate?: 'stay' | 'previous' | 'next';
    }
  ) => Promise<any>;
  onImportPerformanceCsv: (projectId: string, csv: string) => Promise<any>;
  onExportPerformanceCsv: (projectId: string) => Promise<void>;
  onPrintProjectDossier: (projectId: string) => Promise<void>;
  onClose: () => void;
}

export function ProjectDetailsDashboard({
  project,
  lookups,
  onSaveBasicDetails,
  onAddMembers,
  onRemoveMember,
  onManageRubrics,
  onSaveTypeAndWeightage,
  onCreateProjectTypeOption,
  onEvaluateStudent,
  onImportPerformanceCsv,
  onExportPerformanceCsv,
  onPrintProjectDossier,
  onClose,
}: ProjectDetailsDashboardProps) {
  const [subTab, setSubTab] = useState<ProjectSubTab>('evaluate_students');
  const [busy, setBusy] = useState(false);

  // 1. Basic Details state
  const [kind, setKind] = useState(project.kind || 'project');
  const [title, setTitle] = useState(project.title || '');
  const [offeringId, setOfferingId] = useState(project.offering_id || '');
  const [guideId, setGuideId] = useState(project.guide_id || '');
  const [organisation, setOrganisation] = useState(project.organisation || '');
  const [fromDate, setFromDate] = useState(project.from_date || '');
  const [toDate, setToDate] = useState(project.to_date || '');

  // 2. Manage Attendees state
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);

  // 3. Manage Rubric & Edit Type & Weightage state
  const [selectedRubricIds, setSelectedRubricIds] = useState<string[]>([]);
  const [projectTypeId, setProjectTypeId] = useState(project.project_type_id || '');
  const [weightRows, setWeightRows] = useState<Array<{ rubric_id: string; weight_pct: string }>>([]);
  const [weightNotes, setWeightNotes] = useState('');
  const [newProjectTypeLabel, setNewProjectTypeLabel] = useState('');

  // 4. Evaluate Student Performance state
  const [activeStudentId, setActiveStudentId] = useState<string>('');
  const [draftScores, setDraftScores] = useState<Record<string, number>>({});

  // 5. Performance Import & Export Enhancement state
  const [showPerfImport, setShowPerfImport] = useState(false);
  const [perfCsvText, setPerfCsvText] = useState('');
  const [perfImportResult, setPerfImportResult] = useState<any>(null);

  useEffect(() => {
    setKind(project.kind || 'project');
    setTitle(project.title || '');
    setOfferingId(project.offering_id || '');
    setGuideId(project.guide_id || '');
    setOrganisation(project.organisation || '');
    setFromDate(project.from_date || '');
    setToDate(project.to_date || '');
    setProjectTypeId(project.project_type_id || '');

    const attached = Array.isArray(project.attached_rubrics) ? project.attached_rubrics : [];
    setSelectedRubricIds(attached.map((r: any) => String(r.id)));
    setWeightRows(
      attached.map((r: any) => ({
        rubric_id: String(r.id),
        weight_pct: String(r.weight_pct || '100.00'),
      }))
    );
    setWeightNotes(project.rubric_weightage?.notes || '');

    const attendees = Array.isArray(project.attendees) ? project.attendees : [];
    if (attendees.length > 0) {
      setActiveStudentId((prev) =>
        attendees.some((a: any) => String(a.student_id) === prev)
          ? prev
          : String(attendees[0].student_id)
      );
    } else {
      setActiveStudentId('');
    }
  }, [project]);

  const attendees: any[] = Array.isArray(project.attendees) ? project.attendees : [];
  const attachedRubrics: any[] = Array.isArray(project.attached_rubrics)
    ? project.attached_rubrics
    : [];
  const activeAttendee = attendees.find((a) => String(a.student_id) === activeStudentId) || null;

  useEffect(() => {
    if (!activeAttendee) {
      setDraftScores({});
      return;
    }
    const nextDraft: Record<string, number> = {};
    for (const rb of activeAttendee.rubric_breakdowns || []) {
      for (const cs of rb.criteria_scores || []) {
        if (cs.score !== null && cs.score !== undefined) {
          nextDraft[String(cs.criterion_id)] = Number(cs.score);
        }
      }
    }
    setDraftScores(nextDraft);
  }, [activeAttendee?.student_id, project]);

  const enrolledSet = new Set(attendees.map((a) => String(a.student_id)));
  const availableStudents = (lookups?.students || []).filter((st: any) => {
    if (enrolledSet.has(String(st.id))) return false;
    if (!studentSearch.trim()) return true;
    const q = studentSearch.trim().toLowerCase();
    return (
      String(st.full_name || '').toLowerCase().includes(q) ||
      String(st.admission_no || '').toLowerCase().includes(q) ||
      String(st.roll_no || '').toLowerCase().includes(q) ||
      String(st.erp_id || '').toLowerCase().includes(q)
    );
  });

  const weightSum = weightRows.reduce((sum, r) => sum + (Number(r.weight_pct) || 0), 0);

  const handleSaveStudentScores = async (navigate: 'stay' | 'previous' | 'next') => {
    if (!activeAttendee) return;
    const scoreEntries = Object.entries(draftScores).map(([criterion_id, score]) => ({
      criterion_id,
      score: Number(score),
    }));
    if (scoreEntries.length === 0) return;

    setBusy(true);
    try {
      const res = await onEvaluateStudent(project.id, {
        student_id: String(activeAttendee.student_id),
        scores: scoreEntries,
        navigate,
      });
      if (res?.navigate_to_student_id) {
        setActiveStudentId(String(res.navigate_to_student_id));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="project-details-dashboard"
      className="bg-white border border-[#D5DBD7] rounded-lg p-5 mb-6 shadow-sm"
    >
      {/* Dashboard Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-[#D5DBD7]">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <Badge variant="info">{project.kind}</Badge>
            <Badge variant="attention">{project.project_type_label || 'General project'}</Badge>
            {project.course_code && (
              <Badge variant="neutral">
                {project.course_code} · {project.term_name}
              </Badge>
            )}
            <Badge variant="success">
              Avg score: {project.dashboard_kpis?.average_weighted_pct || '0.00'}%
            </Badge>
          </div>
          <h2 className="text-lg font-bold text-[#22272B]">
            Project details dashboard — {project.title}
          </h2>
          <p className="text-xs text-[#5D676E] mt-0.5">
            Guide: {project.guide_name || 'Unassigned'} | Organisation:{' '}
            {project.organisation || 'In-house'} | Duration:{' '}
            {project.from_date_display || '—'} to {project.to_date_display || '—'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onPrintProjectDossier(project.id)}
          >
            Print evaluation PDF
          </Button>
          <Button variant="quiet" size="sm" onClick={onClose}>
            Close project dashboard
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-4">
        <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7]">
          <p className="text-[11px] text-[#5D676E]">Enrolled attendees</p>
          <p className="text-lg font-bold text-[#22272B]">
            {project.dashboard_kpis?.attendees_count ?? attendees.length}
          </p>
        </div>
        <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7]">
          <p className="text-[11px] text-[#5D676E]">Attached rubrics</p>
          <p className="text-lg font-bold text-[#1E3A5F]">
            {project.dashboard_kpis?.attached_rubrics_count ?? attachedRubrics.length}
          </p>
        </div>
        <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7]">
          <p className="text-[11px] text-[#5D676E]">Total rubric weightage</p>
          <p className="text-lg font-bold text-[#22272B]">
            {project.dashboard_kpis?.total_weight_pct || '0.00'}%
          </p>
        </div>
        <div className="p-3 rounded bg-[#E5F3EB] border border-[#B7DFC9]">
          <p className="text-[11px] text-[#1F7A4D]">Evaluated students</p>
          <p className="text-lg font-bold text-[#1F7A4D]">
            {project.dashboard_kpis?.evaluated_students_count ?? 0} /{' '}
            {project.dashboard_kpis?.attendees_count ?? attendees.length}
          </p>
        </div>
        <div className="p-3 rounded bg-[#E6ECF3] border border-[#C3D4E7]">
          <p className="text-[11px] text-[#1E3A5F]">Team weighted average</p>
          <p className="text-lg font-bold text-[#1E3A5F]">
            {project.dashboard_kpis?.average_weighted_pct || '0.00'}%
          </p>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#D5DBD7] mt-5 pb-2">
        {[
          { key: 'evaluate_students', label: 'Evaluate students' },
          { key: 'basic_details', label: 'Basic details' },
          { key: 'manage_attendees', label: `Manage attendees (${attendees.length})` },
          { key: 'manage_rubric', label: `Manage rubric (${attachedRubrics.length})` },
          { key: 'type_weightage', label: 'Edit type & weightage' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setSubTab(tab.key as ProjectSubTab)}
            className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
              subTab === tab.key
                ? 'bg-[#23362F] text-[#E9EFEA]'
                : 'bg-[#F4F6F3] text-[#22272B] hover:bg-[#E6ECF3]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: EVALUATE STUDENTS & PERFORMANCE IMPORT/EXPORT ENHANCEMENT */}
      {subTab === 'evaluate_students' && (
        <div className="mt-4 space-y-5">
          {/* Performance Import & Export Enhancement Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7]">
            <div>
              <h3 className="text-xs font-bold text-[#22272B]">
                Student rubric performance evaluation &amp; bulk CSV import/export
              </h3>
              <p className="text-[11px] text-[#5D676E]">
                Select any attendee below to evaluate criterion-by-criterion, or use the pre-filled CSV template for bulk performance upload.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`/api/v1/rubrics/scores/import/template?work_id=${project.id}`}
                className="inline-flex items-center px-2.5 py-1.5 rounded text-xs font-medium bg-white border border-[#D5DBD7] text-[#1E3A5F] hover:bg-[#E6ECF3]"
              >
                Download performance template
              </a>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowPerfImport((v) => !v)}
              >
                {showPerfImport ? 'Hide performance import' : 'Import performance CSV'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onExportPerformanceCsv(project.id)}
              >
                Export performance CSV
              </Button>
            </div>
          </div>

          {showPerfImport && (
            <div className="p-4 rounded border border-[#C3D4E7] bg-[#E6ECF3]/40 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-[#1E3A5F]">
                  Bulk import student performance scores (CSV)
                </h4>
                <span className="text-[11px] text-[#5D676E]">
                  Columns: work_id, admission_no, student_id, rubric_code, criterion_id, score
                </span>
              </div>
              <textarea
                rows={4}
                aria-label="Performance scores CSV input"
                placeholder="work_id,admission_no,student_id,rubric_code,criterion_id,score"
                value={perfCsvText}
                onChange={(e) => setPerfCsvText(e.target.value)}
                className="w-full p-2.5 text-xs font-mono border border-[#D5DBD7] rounded bg-white"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!perfCsvText.trim()}
                  onClick={async () => {
                    const res = await onImportPerformanceCsv(project.id, perfCsvText);
                    setPerfImportResult(res);
                  }}
                >
                  Import student scores
                </Button>
                {perfImportResult && (
                  <span className="text-xs text-[#22272B]">
                    Imported {perfImportResult.ok_rows} / {perfImportResult.total_rows} rows (
                    {perfImportResult.error_rows} errors).
                    {perfImportResult.error_rows > 0 && perfImportResult.import_job_id && (
                      <a
                        href={`/api/v1/rubrics/import-jobs/${perfImportResult.import_job_id}/errors`}
                        className="ml-2 text-[#B42318] underline font-semibold"
                      >
                        Download error CSV
                      </a>
                    )}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Attendees Roster Table */}
          {attendees.length === 0 ? (
            <div className="p-6 text-center border border-dashed border-[#D5DBD7] rounded">
              <p className="text-sm font-semibold text-[#22272B]">No attendees enrolled on this project</p>
              <p className="text-xs text-[#5D676E] mt-1 mb-3">
                Enroll students in the Manage attendees tab before evaluating performance.
              </p>
              <Button variant="primary" size="sm" onClick={() => setSubTab('manage_attendees')}>
                Manage attendees
              </Button>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto border border-[#D5DBD7] rounded">
                <table className="w-full text-[13px] border-collapse">
                  <thead>
                    <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left">
                      <th className="p-2.5 font-semibold text-[#22272B]">Admission no</th>
                      <th className="p-2.5 font-semibold text-[#22272B]">Student name</th>
                      <th className="p-2.5 font-semibold text-[#22272B]">Criteria scored</th>
                      <th className="p-2.5 font-semibold text-[#22272B]">Raw score</th>
                      <th className="p-2.5 font-semibold text-[#22272B]">Weighted score</th>
                      <th className="p-2.5 font-semibold text-[#22272B]">Status</th>
                      <th className="p-2.5 font-semibold text-[#22272B]">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DBD7]">
                    {attendees.map((att) => {
                      const isSelected = String(att.student_id) === activeStudentId;
                      return (
                        <tr
                          key={att.student_id}
                          className={isSelected ? 'bg-[#FBF1DA]/60' : 'hover:bg-[#F4F6F3]/50'}
                        >
                          <td className="p-2.5 font-medium text-[#22272B]">{att.admission_no}</td>
                          <td className="p-2.5 text-[#22272B]">{att.student_name}</td>
                          <td className="p-2.5 text-[#5D676E]">
                            {att.criteria_evaluated} / {att.criteria_required}
                          </td>
                          <td className="p-2.5 text-[#5D676E]">
                            {att.raw_obtained_score} / {att.raw_max_score}
                          </td>
                          <td className="p-2.5 font-bold text-[#1E3A5F]">
                            {att.weighted_percentage}%
                          </td>
                          <td className="p-2.5">
                            <Badge
                              variant={
                                att.evaluation_status === 'evaluated'
                                  ? 'success'
                                  : att.evaluation_status === 'partial'
                                  ? 'attention'
                                  : 'neutral'
                              }
                            >
                              {att.evaluation_status}
                            </Badge>
                          </td>
                          <td className="p-2.5">
                            <Button
                              variant={isSelected ? 'primary' : 'secondary'}
                              size="sm"
                              onClick={() => setActiveStudentId(String(att.student_id))}
                            >
                              Evaluate performance
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Interactive Criterion-by-Criterion Rubric Evaluator for Active Attendee */}
              {activeAttendee && (
                <div
                  data-testid="evaluate-student-performance-panel"
                  className="p-4 rounded-lg border border-[#1E3A5F]/30 bg-[#F4F6F3]/50 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#D5DBD7]">
                    <div>
                      <h4 className="text-sm font-bold text-[#22272B]">
                        Evaluate student performance — {activeAttendee.student_name} (
                        {activeAttendee.admission_no})
                      </h4>
                      <p className="text-xs text-[#5D676E]">
                        Attendee {activeAttendee.position_index} of {attendees.length} · Current weighted total:{' '}
                        <strong className="text-[#1E3A5F]">{activeAttendee.weighted_percentage}%</strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={!activeAttendee.prev_student_id || busy}
                        onClick={() => handleSaveStudentScores('previous')}
                      >
                        Save &amp; previous
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        loading={busy}
                        onClick={() => handleSaveStudentScores('stay')}
                      >
                        Save evaluation
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={!activeAttendee.next_student_id || busy}
                        onClick={() => handleSaveStudentScores('next')}
                      >
                        Save &amp; next
                      </Button>
                    </div>
                  </div>

                  {attachedRubrics.length === 0 ? (
                    <div className="p-4 text-center text-xs text-[#5D676E] bg-white rounded border border-[#D5DBD7]">
                      No rubrics attached to this project yet. Attach one or more rubrics in the{' '}
                      <button
                        type="button"
                        onClick={() => setSubTab('manage_rubric')}
                        className="text-[#1E3A5F] font-semibold underline"
                      >
                        Manage rubric
                      </button>{' '}
                      tab.
                    </div>
                  ) : (
                    attachedRubrics.map((rub: any) => (
                      <div
                        key={rub.id}
                        className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="text-xs font-bold text-[#1E3A5F]">{rub.code}</span>
                            <span className="text-xs font-semibold text-[#22272B] ml-2">
                              {rub.title}
                            </span>
                          </div>
                          <Badge variant="info">Weightage: {rub.weight_pct}%</Badge>
                        </div>

                        <div className="space-y-3">
                          {(rub.criteria || []).map((crit: any, cIdx: number) => {
                            const selectedScore = draftScores[String(crit.id)];
                            const scaleCells = Array.isArray(crit.scale) ? crit.scale : [];
                            return (
                              <div
                                key={crit.id}
                                className="p-3 rounded border border-[#D5DBD7] bg-[#F4F6F3]/30"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                  <div className="text-xs font-semibold text-[#22272B]">
                                    {cIdx + 1}. {crit.title}
                                    {crit.pi_code && (
                                      <span className="ml-2 text-[11px] text-[#1E3A5F]">
                                        (PI {crit.pi_code})
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[11px] text-[#5D676E]">Score:</span>
                                    <input
                                      type="number"
                                      aria-label={`Score for ${crit.title}`}
                                      min={0}
                                      max={Math.round(Number(rub.max_level_score || 10))}
                                      value={selectedScore ?? ''}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setDraftScores((prev) => {
                                          const copy = { ...prev };
                                          if (val === '') delete copy[String(crit.id)];
                                          else copy[String(crit.id)] = Number(val);
                                          return copy;
                                        });
                                      }}
                                      className="w-16 px-2 py-1 text-xs font-bold border border-[#D5DBD7] rounded bg-white"
                                    />
                                  </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                                  {scaleCells.map((cell: any, sIdx: number) => {
                                    const active = Number(selectedScore) === Number(cell.score);
                                    return (
                                      <button
                                        key={sIdx}
                                        type="button"
                                        onClick={() =>
                                          setDraftScores((prev) => ({
                                            ...prev,
                                            [String(crit.id)]: Number(cell.score),
                                          }))
                                        }
                                        className={`text-left p-2.5 rounded border text-xs transition-all focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
                                          active
                                            ? 'border-[#1E3A5F] bg-[#E6ECF3] ring-1 ring-[#1E3A5F]'
                                            : 'border-[#D5DBD7] bg-white hover:bg-[#F4F6F3]'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between font-bold text-[#22272B] mb-1">
                                          <span>{cell.label}</span>
                                          <span>{cell.score} pts</span>
                                        </div>
                                        <p className="text-[11px] text-[#5D676E] whitespace-pre-wrap break-words">
                                          {cell.desc}
                                        </p>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SUB-TAB 2: BASIC DETAILS */}
      {subTab === 'basic_details' && (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="proj-basic-title" className="block text-xs font-semibold text-[#22272B] mb-1">
              Project / work title
            </label>
            <input
              id="proj-basic-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded"
            />
          </div>
          <div>
            <label htmlFor="proj-basic-kind" className="block text-xs font-semibold text-[#22272B] mb-1">
              Work kind
            </label>
            <select
              id="proj-basic-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
            >
              <option value="project">Project</option>
              <option value="seminar">Seminar</option>
              <option value="internship">Internship</option>
            </select>
          </div>
          <div>
            <label htmlFor="proj-basic-offering" className="block text-xs font-semibold text-[#22272B] mb-1">
              Course offering
            </label>
            <select
              id="proj-basic-offering"
              value={offeringId}
              onChange={(e) => setOfferingId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
            >
              <option value="">Unlinked / Independent work</option>
              {(lookups?.offerings || []).map((o: any) => (
                <option key={o.id} value={o.id}>
                  {o.course_code} — {o.course_title} ({o.term_name})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="proj-basic-guide" className="block text-xs font-semibold text-[#22272B] mb-1">
              Faculty guide
            </label>
            <select
              id="proj-basic-guide"
              value={guideId}
              onChange={(e) => setGuideId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
            >
              <option value="">Select faculty guide</option>
              {(lookups?.faculty_guides || []).map((g: any) => (
                <option key={g.id} value={g.id}>
                  {g.full_name} ({g.employee_code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="proj-basic-org" className="block text-xs font-semibold text-[#22272B] mb-1">
              Partner organisation / lab
            </label>
            <input
              id="proj-basic-org"
              type="text"
              value={organisation}
              onChange={(e) => setOrganisation(e.target.value)}
              placeholder="e.g. In-House AI Lab or Industry Sponsor"
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded"
            />
          </div>
          <div>
            <label htmlFor="proj-basic-from" className="block text-xs font-semibold text-[#22272B] mb-1">
              From date
            </label>
            <input
              id="proj-basic-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded"
            />
          </div>
          <div>
            <label htmlFor="proj-basic-to" className="block text-xs font-semibold text-[#22272B] mb-1">
              To date
            </label>
            <input
              id="proj-basic-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded"
            />
          </div>
          <div className="md:col-span-2 flex justify-end">
            <Button
              variant="primary"
              size="md"
              onClick={() =>
                onSaveBasicDetails(project.id, {
                  kind,
                  title,
                  offering_id: offeringId || null,
                  guide_id: guideId || null,
                  organisation: organisation || null,
                  from_date: fromDate || null,
                  to_date: toDate || null,
                })
              }
            >
              Save basic details
            </Button>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: MANAGE ATTENDEES */}
      {subTab === 'manage_attendees' && (
        <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div>
            <h3 className="text-sm font-bold text-[#22272B] mb-2">
              Current project attendees ({attendees.length})
            </h3>
            {attendees.length === 0 ? (
              <p className="text-xs text-[#5D676E] p-4 border border-dashed border-[#D5DBD7] rounded">
                No students assigned yet. Select students from the right panel to add attendees.
              </p>
            ) : (
              <div className="border border-[#D5DBD7] rounded divide-y divide-[#D5DBD7]">
                {attendees.map((att) => (
                  <div
                    key={att.student_id}
                    className="p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#22272B]">{att.student_name}</div>
                      <div className="text-[#5D676E]">
                        {att.admission_no} {att.roll_no ? `· Roll ${att.roll_no}` : ''}
                      </div>
                    </div>
                    <Button
                      variant="quiet"
                      size="sm"
                      onClick={() => onRemoveMember(project.id, String(att.student_id))}
                    >
                      Remove attendee
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-sm font-bold text-[#22272B]">Add students to project</h3>
              <Button
                variant="primary"
                size="sm"
                disabled={selectedStudentIds.length === 0}
                onClick={async () => {
                  await onAddMembers(project.id, selectedStudentIds);
                  setSelectedStudentIds([]);
                }}
              >
                Add selected ({selectedStudentIds.length})
              </Button>
            </div>
            <input
              type="text"
              aria-label="Search eligible students"
              placeholder="Search by student name, admission no, roll no, or ERP ID..."
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-[#D5DBD7] rounded mb-2"
            />
            <div className="max-h-60 overflow-y-auto border border-[#D5DBD7] rounded divide-y divide-[#D5DBD7]">
              {availableStudents.length === 0 ? (
                <p className="p-3 text-xs text-[#5D676E]">No additional matching students found.</p>
              ) : (
                availableStudents.map((st: any) => {
                  const checked = selectedStudentIds.includes(String(st.id));
                  return (
                    <label
                      key={st.id}
                      className="flex items-center gap-2.5 p-2.5 text-xs hover:bg-[#F4F6F3] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedStudentIds((prev) => [...prev, String(st.id)]);
                          } else {
                            setSelectedStudentIds((prev) =>
                              prev.filter((x) => x !== String(st.id))
                            );
                          }
                        }}
                      />
                      <div>
                        <span className="font-semibold text-[#22272B]">{st.full_name}</span>
                        <span className="text-[#5D676E] ml-2">({st.admission_no})</span>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: MANAGE RUBRIC */}
      {subTab === 'manage_rubric' && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#22272B]">
                Attach evaluation rubrics to this project
              </h3>
              <p className="text-xs text-[#5D676E]">
                Choose one or more rubrics. Weightages are automatically balanced to 100% and can be fine-tuned in Edit type &amp; weightage.
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                onManageRubrics(
                  project.id,
                  selectedRubricIds.map((rid) => ({ rubric_id: rid })),
                  weightNotes
                )
              }
            >
              Save attached rubrics
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(lookups?.rubrics || []).map((r: any) => {
              const checked = selectedRubricIds.includes(String(r.id));
              return (
                <label
                  key={r.id}
                  className={`flex items-start gap-3 p-3 rounded border cursor-pointer text-xs ${
                    checked
                      ? 'border-[#1E3A5F] bg-[#E6ECF3]/60'
                      : 'border-[#D5DBD7] bg-white hover:bg-[#F4F6F3]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedRubricIds((prev) => [...prev, String(r.id)]);
                      } else {
                        setSelectedRubricIds((prev) => prev.filter((x) => x !== String(r.id)));
                      }
                    }}
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 font-bold text-[#22272B]">
                      <span>{r.code}</span>
                      <Badge variant="neutral">{r.applies_to}</Badge>
                      <Badge variant="info">{r.criteria_count} criteria</Badge>
                    </div>
                    <p className="text-[#5D676E] mt-1 break-words">{r.title}</p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-TAB 5: EDIT TYPE & WEIGHTAGE (WITH NEW PROJECT TYPE OPTIONS) */}
      {subTab === 'type_weightage' && (
        <div className="mt-4 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="proj-type-select" className="block text-xs font-semibold text-[#22272B] mb-1">
                Project type option
              </label>
              <select
                id="proj-type-select"
                value={projectTypeId}
                onChange={(e) => setProjectTypeId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
              >
                <option value="">Select project type</option>
                {(lookups?.project_types || [])
                  .filter((pt: any) => pt.is_active || String(pt.id) === String(projectTypeId))
                  .map((pt: any) => (
                    <option key={pt.id} value={pt.id}>
                      {pt.label}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#22272B] mb-1">
                Add new project type option
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label="New project type option label"
                  placeholder="e.g. Patent & Start-up Incubation Project"
                  value={newProjectTypeLabel}
                  onChange={(e) => setNewProjectTypeLabel(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm border border-[#D5DBD7] rounded"
                />
                <Button
                  variant="secondary"
                  size="md"
                  disabled={!newProjectTypeLabel.trim()}
                  onClick={async () => {
                    await onCreateProjectTypeOption(newProjectTypeLabel.trim(), kind);
                    setNewProjectTypeLabel('');
                  }}
                >
                  Add option
                </Button>
              </div>
            </div>
          </div>

          <div className="p-4 rounded border border-[#D5DBD7] bg-[#F4F6F3]/60 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-[#22272B]">
                Rubric weightage distribution (must total 100%)
              </h4>
              <Badge variant={Math.abs(weightSum - 100) < 0.01 || weightRows.length === 0 ? 'success' : 'danger'}>
                Total: {weightSum.toFixed(2)}%
              </Badge>
            </div>

            {weightRows.length === 0 ? (
              <p className="text-xs text-[#5D676E]">
                No rubrics attached yet. Attach rubrics in Manage rubric to assign percentage weightages.
              </p>
            ) : (
              <div className="space-y-2">
                {weightRows.map((wr, idx) => {
                  const rubInfo =
                    attachedRubrics.find((r) => String(r.id) === wr.rubric_id) ||
                    (lookups?.rubrics || []).find((r: any) => String(r.id) === wr.rubric_id);
                  return (
                    <div
                      key={wr.rubric_id}
                      className="flex items-center justify-between gap-3 bg-white p-2.5 rounded border border-[#D5DBD7] text-xs"
                    >
                      <div className="font-medium text-[#22272B] min-w-0 flex-1 break-words">
                        <strong>{rubInfo?.code || `Rubric #${wr.rubric_id}`}</strong> —{' '}
                        {rubInfo?.title || ''}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          type="number"
                          aria-label={`Weight percentage for ${rubInfo?.code || wr.rubric_id}`}
                          step="0.01"
                          min={0}
                          max={100}
                          value={wr.weight_pct}
                          onChange={(e) =>
                            setWeightRows((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, weight_pct: e.target.value } : x
                              )
                            )
                          }
                          className="w-24 px-2 py-1 text-xs font-bold border border-[#D5DBD7] rounded"
                        />
                        <span className="font-semibold text-[#5D676E]">%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div>
              <label htmlFor="proj-weight-notes" className="block text-xs font-semibold text-[#22272B] mb-1">
                Evaluation scheme notes
              </label>
              <input
                id="proj-weight-notes"
                type="text"
                value={weightNotes}
                onChange={(e) => setWeightNotes(e.target.value)}
                placeholder="e.g. Review 1 & 2 Guide Assessment (70%) + External Viva Panel (30%)"
                className="w-full px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
              />
            </div>

            <div className="flex justify-end">
              <Button
                variant="primary"
                size="md"
                onClick={() =>
                  onSaveTypeAndWeightage(project.id, {
                    kind,
                    project_type_id: projectTypeId || null,
                    rubrics:
                      weightRows.length > 0
                        ? weightRows.map((w) => ({
                            rubric_id: w.rubric_id,
                            weight_pct: Number(w.weight_pct),
                          }))
                        : undefined,
                    notes: weightNotes,
                  })
                }
              >
                Save type &amp; weightage
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
