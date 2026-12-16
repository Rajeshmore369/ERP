'use client';

import React, { useState, useEffect } from 'react';
import { Button, Badge, SideSheet, Dialog, EmptyState } from '@campus-erp/ui';

interface TypeWorkspaceProps {
  mode: 'A' | 'B' | 'C';
  assignments: any[];
  selectedAssignmentId: string;
  onSelectAssignment: (id: string) => void;
  assignmentDetail: any;
  submissions: any[];
  submissionStatusFilter: string;
  onSubmissionStatusFilterChange: (s: string) => void;
  submissionSearch: string;
  onSubmissionSearchChange: (s: string) => void;
  reportsData: any;
  questionBank: any[];
  sections: any[];
  onOpenEditAssignment: (asgn: any) => void;
  onOpenLearnerRules: (offeringId?: string) => void;
  onPrintPdf: (printType: string, assignmentId?: string, includeKey?: boolean) => Promise<void>;
  onCloseOrReopenGrading: (asgn: any) => Promise<void>;
  onDeleteAssignment: (asgn: any) => void;
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  fetchJson: (url: string) => Promise<any>;
  onRefresh: () => Promise<void>;
}

export function TypeAssignmentWorkspaceTab({
  mode,
  assignments,
  selectedAssignmentId,
  onSelectAssignment,
  assignmentDetail,
  submissions,
  submissionStatusFilter,
  onSubmissionStatusFilterChange,
  submissionSearch,
  onSubmissionSearchChange,
  reportsData,
  questionBank,
  sections,
  onOpenEditAssignment,
  onOpenLearnerRules,
  onPrintPdf,
  onCloseOrReopenGrading,
  onDeleteAssignment,
  apiAction,
  fetchJson,
  onRefresh,
}: TypeWorkspaceProps) {
  const typeAssignments = assignments.filter((a) => a.assignment_type === mode);
  const current =
    assignmentDetail && assignmentDetail.assignment_type === mode
      ? assignmentDetail
      : typeAssignments.find((a) => a.id === selectedAssignmentId) || typeAssignments[0] || null;

  // Upload File (Type A)
  const [uploadFileName, setUploadFileName] = useState('unit_problem_statement.pdf');

  // Add Question (Type B / Type C / Type A optional)
  const [qSheetOpen, setQSheetOpen] = useState(false);
  const [qType, setQType] = useState<string>(mode === 'B' ? 'descriptive' : 'mcq_single');
  const [qBody, setQBody] = useState('');
  const [qMarks, setQMarks] = useState(mode === 'B' ? '5.00' : '2.00');
  const [qBloom, setQBloom] = useState('3');
  const [optA, setOptA] = useState('O(log n)');
  const [optB, setOptB] = useState('O(n)');
  const [optC, setOptC] = useState('O(n log n)');
  const [optD, setOptD] = useState('O(1)');
  const [correctKey, setCorrectKey] = useState('A');
  const [bankQuestionId, setBankQuestionId] = useState('');

  // Assign / Unassign Students with Student Search & Status Filter
  const [assignSheetOpen, setAssignSheetOpen] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [eligibleStatusFilter, setEligibleStatusFilter] = useState('all');
  const [eligibleSectionId, setEligibleSectionId] = useState('all');
  const [eligibleStudents, setEligibleStudents] = useState<any[]>([]);
  const [pickedStudentIds, setPickedStudentIds] = useState<string[]>([]);

  // Grading & Request Change SideSheet (supports Save & Previous / Save & Next for Type C)
  const [gradingSheetOpen, setGradingSheetOpen] = useState(false);
  const [activeSubmission, setActiveSubmission] = useState<any>(null);
  const [gradeMarks, setGradeMarks] = useState('');
  const [gradeFeedback, setGradeFeedback] = useState('');
  const [autoScoreTypeC, setAutoScoreTypeC] = useState(mode === 'C');
  const [requestChangeText, setRequestChangeText] = useState('');

  useEffect(() => {
    setQType(mode === 'B' ? 'descriptive' : 'mcq_single');
    setAutoScoreTypeC(mode === 'C');
  }, [mode]);

  useEffect(() => {
    if (!current && typeAssignments[0]) {
      onSelectAssignment(typeAssignments[0].id);
    }
  }, [mode, typeAssignments.length]);

  const loadEligibleStudents = async (asgnId: string, searchVal = studentSearch, statusVal = eligibleStatusFilter, secVal = eligibleSectionId) => {
    const p = new URLSearchParams();
    if (searchVal.trim()) p.set('search', searchVal.trim());
    if (statusVal !== 'all') p.set('status', statusVal);
    if (secVal !== 'all') p.set('section_id', secVal);
    const res = await fetchJson(`/api/v1/assignments/assignments/${asgnId}/eligible-students?${p.toString()}`);
    setEligibleStudents(res.data || []);
  };

  const openAssignDrawer = async () => {
    if (!current) return;
    setPickedStudentIds([]);
    setAssignSheetOpen(true);
    await loadEligibleStudents(current.id, studentSearch, eligibleStatusFilter, eligibleSectionId);
  };

  const handleAttachTypeAFile = async () => {
    if (!current || !uploadFileName.trim()) return;
    const uploaded = await apiAction(
      '/api/v1/assignments/upload-file',
      'POST',
      { file_name: uploadFileName.trim(), mime_type: 'application/pdf', size_bytes: 58400 },
      `Uploaded '${uploadFileName.trim()}'`
    );
    await apiAction(
      `/api/v1/assignments/assignments/${current.id}`,
      'PUT',
      {
        offering_id: current.offering_id,
        parent_id: current.parent_id,
        assignment_type: current.assignment_type,
        title: current.title,
        instructions: current.instructions,
        file_id: uploaded.id,
        max_marks: current.max_marks,
        due_at: current.due_at,
        is_remedial: current.is_remedial,
        status: current.status,
      },
      `Attached '${uploaded.file_name}' to Type A assignment`
    );
    await onRefresh();
  };

  const handleAddQuestion = async () => {
    if (!current) return;
    if (bankQuestionId) {
      await apiAction(
        '/api/v1/assignments/questions',
        'POST',
        {
          assignment_id: current.id,
          question_id: bankQuestionId,
          marks: qMarks,
        },
        'Mapped Question Bank item to assignment'
      );
    } else {
      let options: any = null;
      let answerKey: any = { rubric: 'Structured faculty evaluation rubric' };
      if (qType === 'mcq_single' || qType === 'mcq_multi') {
        options = [
          { key: 'A', text: optA },
          { key: 'B', text: optB },
          { key: 'C', text: optC },
          { key: 'D', text: optD },
        ];
        answerKey =
          qType === 'mcq_single'
            ? { correct: correctKey.trim().toUpperCase() || 'A' }
            : {
                correct: correctKey
                  .split(/[|;,]/)
                  .map((x) => x.trim().toUpperCase())
                  .filter(Boolean),
              };
      } else if (qType === 'true_false') {
        options = [
          { key: 'true', text: 'True' },
          { key: 'false', text: 'False' },
        ];
        answerKey = { correct: ['true', '1', 'yes'].includes(correctKey.trim().toLowerCase()) };
      } else if (qType === 'one_word') {
        answerKey = { text: correctKey.trim() };
      } else if (qType === 'numeric') {
        answerKey = { numeric: Number(correctKey || 0), tolerance: 0 };
      }

      await apiAction(
        '/api/v1/assignments/questions',
        'POST',
        {
          assignment_id: current.id,
          qtype: qType,
          body: qBody,
          options,
          answer_key: answerKey,
          marks: qMarks,
          bloom_level: Number(qBloom) || 2,
        },
        `Added ${qType} question to Type ${mode} assignment`
      );
    }
    setQBody('');
    setBankQuestionId('');
    setQSheetOpen(false);
    await onRefresh();
  };

  const handleRemoveQuestion = async (questionId: string) => {
    if (!current) return;
    await apiAction(
      `/api/v1/assignments/questions/${current.id}/${questionId}`,
      'DELETE',
      undefined,
      'Removed question from assignment'
    );
    await onRefresh();
  };

  const handleAssignSelected = async (assignWholeSection = false) => {
    if (!current) return;
    await apiAction(
      `/api/v1/assignments/assignments/${current.id}/assign-students`,
      'POST',
      assignWholeSection
        ? {
            section_id: eligibleSectionId !== 'all' ? eligibleSectionId : undefined,
            assign_all_section_students: true,
          }
        : { student_ids: pickedStudentIds },
      'Assigned assignment to students'
    );
    await loadEligibleStudents(current.id);
    await onRefresh();
  };

  const handleUnassignSelected = async (studentIds: string[]) => {
    if (!current || studentIds.length === 0) return;
    await apiAction(
      `/api/v1/assignments/assignments/${current.id}/unassign-students`,
      'POST',
      { student_ids: studentIds },
      `Unassigned ${studentIds.length} student(s)`
    );
    if (assignSheetOpen) {
      await loadEligibleStudents(current.id);
    }
    await onRefresh();
  };

  const openGradingDrawer = async (submissionId: string) => {
    const detail = await fetchJson(`/api/v1/assignments/submissions/${submissionId}`);
    setActiveSubmission(detail);
    setGradeMarks(
      detail.marks ?? (detail.assignment_type === 'C' ? detail.auto_suggested_total_marks || '' : '')
    );
    setGradeFeedback(detail.feedback || '');
    setRequestChangeText(detail.feedback || '');
    setAutoScoreTypeC(detail.assignment_type === 'C' && detail.marks === null);
    setGradingSheetOpen(true);
  };

  const handleSaveGrade = async (navigate: 'stay' | 'previous' | 'next') => {
    if (!activeSubmission) return;
    const res = await apiAction(
      `/api/v1/assignments/submissions/${activeSubmission.id}/grade`,
      'POST',
      {
        marks: gradeMarks !== '' ? gradeMarks : undefined,
        auto_score_type_c: mode === 'C' ? autoScoreTypeC : false,
        feedback: gradeFeedback,
        navigate,
      },
      navigate === 'next'
        ? 'Saved grade & loaded next student'
        : navigate === 'previous'
        ? 'Saved grade & loaded previous student'
        : `Graded ${activeSubmission.student_name}`
    );
    await onRefresh();
    if (navigate !== 'stay' && res.navigate_to_submission_id && res.navigate_to_submission_id !== activeSubmission.id) {
      await openGradingDrawer(res.navigate_to_submission_id);
    } else {
      setActiveSubmission(res);
      setGradeMarks(res.marks || '');
    }
  };

  const handleRequestChange = async () => {
    if (!activeSubmission) return;
    const msg =
      requestChangeText.trim() ||
      gradeFeedback.trim() ||
      'Please revise and re-upload your submission addressing faculty remarks.';
    const res = await apiAction(
      `/api/v1/assignments/submissions/${activeSubmission.id}/request-change`,
      'POST',
      { feedback: msg },
      `Change requested for ${activeSubmission.student_name} (submission reopened)`
    );
    setActiveSubmission(res);
    await onRefresh();
  };

  const typeLabel =
    mode === 'A'
      ? 'Type A — File Upload Assignment'
      : mode === 'B'
      ? 'Type B — Descriptive Questions Assignment'
      : 'Type C — Objective Internal Test';

  const typeSummaryRow = (reportsData?.by_type_summary || []).find((r: any) => r.assignment_type === mode);

  return (
    <div
      data-testid={`assignments-type-${mode.toLowerCase()}-panel`}
      className="space-y-5"
    >
      {/* Selector & Quick Action Bar */}
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-[260px] flex-1">
          <label className="block text-xs font-semibold text-[#5D676E] mb-1">
            Select {typeLabel}
          </label>
          <select
            aria-label={`Select Type ${mode} assignment`}
            value={current?.id || ''}
            onChange={(e) => onSelectAssignment(e.target.value)}
            className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm text-[#22272B] bg-white"
          >
            {typeAssignments.length === 0 && <option value="">No Type {mode} assignments yet</option>}
            {typeAssignments.map((a) => (
              <option key={a.id} value={a.id}>
                [{a.course_code}] {a.title} ({a.max_marks}M · {a.grading_closed ? 'Grading Closed' : a.status})
              </option>
            ))}
          </select>
        </div>

        {current && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => onOpenEditAssignment(current)}>
              Edit assignment
            </Button>
            <Button variant="secondary" onClick={openAssignDrawer} disabled={current.grading_closed}>
              Assign / unassign students
            </Button>
            <Button variant="secondary" onClick={() => onOpenLearnerRules(current.offering_id)}>
              Configure advance / slow learner rules
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                onPrintPdf(mode === 'A' ? 'type_a' : mode === 'B' ? 'type_b' : 'type_c', current.id, true)
              }
            >
              Print Type {mode} PDF
            </Button>
            <Button variant="secondary" onClick={() => onCloseOrReopenGrading(current)}>
              {current.grading_closed ? 'Reopen grading' : 'Close grading'}
            </Button>
            <Button
              variant="quiet"
              onClick={() => onDeleteAssignment(current)}
              disabled={current.grading_closed}
            >
              Delete Type {mode}
            </Button>
          </div>
        )}
      </div>

      {!current ? (
        <EmptyState
          title={`No ${typeLabel} found`}
          description={`Create a Type ${mode} assignment from the top action button to manage files, questions, student assignments, and grading.`}
        />
      ) : (
        <>
          {/* Assignment Metadata & Type-Specific Authoring Card */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="info">Type {current.assignment_type}</Badge>
                    <Badge variant={current.grading_closed ? 'danger' : 'success'}>
                      {current.grading_closed ? 'Grading Closed (Marks Locked)' : `Status: ${current.status}`}
                    </Badge>
                    {current.is_remedial && <Badge variant="attention">Remedial</Badge>}
                  </div>
                  <h2 className="text-lg font-semibold text-[#22272B] mt-1">
                    {current.course_code} — {current.title}
                  </h2>
                  <p className="text-xs text-[#5D676E]">
                    Max marks: <strong>{current.max_marks}</strong> · Due: <strong>{current.due_at_ist || 'No due date'}</strong> · Term: {current.term_name}
                  </p>
                </div>
              </div>

              {current.instructions && (
                <p className="text-sm text-[#22272B] bg-[#F4F6F3] p-3 rounded border border-[#D5DBD7]">
                  {current.instructions}
                </p>
              )}

              {/* Type A: Upload File / Questions */}
              {mode === 'A' && (
                <div className="border-t border-[#D5DBD7] pt-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#5D676E]">
                      Type A Problem Sheet / File Attachment
                    </span>
                    {current.file_name ? (
                      <Badge variant="success">Attached: {current.file_name}</Badge>
                    ) : (
                      <Badge variant="neutral">No reference file attached</Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      aria-label="Type A attachment file name"
                      value={uploadFileName}
                      onChange={(e) => setUploadFileName(e.target.value)}
                      placeholder="e.g. unit1_avl_lab_sheet.pdf"
                      className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm flex-1 min-w-[200px]"
                      disabled={current.grading_closed}
                    />
                    <Button
                      variant="primary"
                      onClick={handleAttachTypeAFile}
                      disabled={current.grading_closed}
                    >
                      Upload file / brief
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => setQSheetOpen(true)}
                      disabled={current.grading_closed}
                    >
                      Add optional prompt question
                    </Button>
                  </div>
                </div>
              )}

              {/* Questions list for Type B, Type C (and optional prompts on Type A) */}
              <div className="border-t border-[#D5DBD7] pt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#22272B]">
                    Mapped Questions ({(assignmentDetail?.questions || []).length})
                  </h3>
                  {mode !== 'A' && (
                    <Button
                      variant="primary"
                      onClick={() => setQSheetOpen(true)}
                      disabled={current.grading_closed}
                    >
                      Add Type {mode} question
                    </Button>
                  )}
                </div>

                {(assignmentDetail?.questions || []).length === 0 ? (
                  <p className="text-xs text-[#5D676E]">
                    {mode === 'A'
                      ? 'Students upload PDF/document solutions directly against the attached problem brief.'
                      : `No questions added yet. Click "Add Type ${mode} question" to author or pull from Question Bank.`}
                  </p>
                ) : (
                  <div className="divide-y divide-[#D5DBD7] border border-[#D5DBD7] rounded">
                    {(assignmentDetail?.questions || []).map((q: any) => (
                      <div key={q.question_id} className="p-3 flex items-start justify-between gap-3 text-sm">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#1E3A5F]">Q{q.seq}.</span>
                            <Badge variant="neutral">{q.qtype}</Badge>
                            <Badge variant="info">{q.marks} Marks</Badge>
                            {q.bloom_level && <Badge variant="neutral">Bloom L{q.bloom_level}</Badge>}
                          </div>
                          <p className="text-[#22272B]">{q.body}</p>
                          {Array.isArray(q.options) && q.options.length > 0 && (
                            <div className="flex flex-wrap gap-2 text-xs text-[#5D676E]">
                              {q.options.map((o: any) => (
                                <span key={o.key} className="bg-[#F4F6F3] px-2 py-0.5 rounded">
                                  <strong>{o.key}:</strong> {o.text}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <Button
                          variant="quiet"
                          onClick={() => handleRemoveQuestion(q.question_id)}
                          disabled={current.grading_closed}
                        >
                          Remove
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Type-Specific Report Summary Card */}
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-semibold text-[#22272B]">
                Type {mode} Reports &amp; Learner Distribution
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-[#F4F6F3] p-2.5 rounded">
                  <div className="text-[#5D676E]">Assigned Students</div>
                  <div className="text-base font-bold text-[#22272B]">
                    {assignmentDetail?.submission_counts?.assigned ?? 0} pending /{' '}
                    {assignmentDetail?.submission_counts?.total_rows ?? 0} total
                  </div>
                </div>
                <div className="bg-[#F4F6F3] p-2.5 rounded">
                  <div className="text-[#5D676E]">Submitted / Graded</div>
                  <div className="text-base font-bold text-[#1F7A4D]">
                    {assignmentDetail?.submission_counts?.submitted ?? 0} /{' '}
                    {assignmentDetail?.submission_counts?.graded ?? 0}
                  </div>
                </div>
                <div className="bg-[#FBF1DA] p-2.5 rounded">
                  <div className="text-[#5D676E]">Change Requested</div>
                  <div className="text-base font-bold text-[#22272B]">
                    {assignmentDetail?.submission_counts?.change_requested ?? 0}
                  </div>
                </div>
                <div className="bg-[#E6ECF3] p-2.5 rounded">
                  <div className="text-[#5D676E]">Type {mode} Mean Marks</div>
                  <div className="text-base font-bold text-[#1E3A5F]">
                    {typeSummaryRow?.average_marks || '0.00'}
                  </div>
                </div>
              </div>

              <div className="border-t border-[#D5DBD7] pt-2 space-y-1.5">
                <div className="text-xs font-semibold text-[#5D676E]">
                  Active Multi-Level Learner Rules ({(assignmentDetail?.learner_level_rule?.levels || []).length} bands)
                </div>
                {(assignmentDetail?.learner_level_rule?.levels || []).map((lv: any, idx: number) => (
                  <div key={idx} className="flex items-center justify-between text-xs bg-[#F4F6F3] px-2.5 py-1 rounded">
                    <span className="font-medium text-[#22272B]">
                      {lv.label} ({lv.grade})
                    </span>
                    <span className="text-[#5D676E]">
                      {lv.min_pct}%–{lv.max_pct}% {lv.needs_remedial ? '· Remedial' : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Submissions & Grading Workbench with Status-based Student Filtering */}
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#22272B]">
                  Student Submissions &amp; Type {mode} Grading
                </h3>
                <p className="text-xs text-[#5D676E]">
                  Filter students by submission status, grade submissions, unassign, or trigger Request Change.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  aria-label={`Search Type ${mode} student submissions`}
                  value={submissionSearch}
                  onChange={(e) => onSubmissionSearchChange(e.target.value)}
                  placeholder="Search student, ERP ID, PRN..."
                  className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
                />
                <select
                  aria-label={`Filter Type ${mode} submissions by status`}
                  value={submissionStatusFilter}
                  onChange={(e) => onSubmissionStatusFilterChange(e.target.value)}
                  className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm bg-white"
                >
                  <option value="all">All statuses</option>
                  <option value="assigned">Assigned (Pending)</option>
                  <option value="submitted">Submitted</option>
                  <option value="change_requested">Change Requested</option>
                  <option value="graded">Graded</option>
                  <option value="unassigned">Unassigned</option>
                </select>
                <a
                  href={`/api/v1/assignments/submissions/export?assignment_id=${current.id}&status=${submissionStatusFilter}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-[#1E3A5F] underline px-2 py-1"
                >
                  Export submissions CSV
                </a>
              </div>
            </div>

            {submissions.length === 0 ? (
              <EmptyState
                title="No student submissions match the current filter"
                description="Assign students or switch the status filter to view all assigned learners."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px] leading-[18px]">
                  <thead>
                    <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[#5D676E]">
                      <th className="py-2.5 px-3 font-semibold">Student (ERP ID / PRN)</th>
                      <th className="py-2.5 px-3 font-semibold">Submitted Evidence</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 px-3 font-semibold">Marks &amp; Grade</th>
                      <th className="py-2.5 px-3 font-semibold">Learner Level &amp; Remarks</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DBD7]">
                    {submissions.map((sub: any) => (
                      <tr key={sub.id} className="hover:bg-[#F4F6F3]/60">
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-[#22272B]">{sub.student_name}</div>
                          <div className="text-xs text-[#5D676E]">
                            {sub.erp_id} · {sub.prn} {sub.roll_no ? `· Roll ${sub.roll_no}` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[#22272B]">
                          {Array.isArray(sub.file_names) && sub.file_names.length > 0 && (
                            <div>Files: {sub.file_names.join(', ')}</div>
                          )}
                          {sub.answers && (
                            <div className="text-[#5D676E] truncate max-w-[220px]">
                              Responses recorded ({sub.submitted_at_ist || 'Draft'})
                            </div>
                          )}
                          {(!sub.file_names || sub.file_names.length === 0) && !sub.answers && (
                            <span className="text-[#5D676E]">Awaiting student upload</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge
                            variant={
                              sub.status === 'graded'
                                ? 'success'
                                : sub.status === 'change_requested'
                                ? 'attention'
                                : sub.status === 'submitted'
                                ? 'info'
                                : 'neutral'
                            }
                          >
                            {sub.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#22272B]">
                          {sub.marks !== null ? `${sub.marks} / ${sub.max_marks}` : `— / ${sub.max_marks}`}
                          {sub.grade ? ` (${sub.grade})` : ''}
                        </td>
                        <td className="py-2.5 px-3 text-xs">
                          {sub.learner_level && <div className="font-semibold text-[#1E3A5F]">{sub.learner_level}</div>}
                          {sub.feedback && <div className="text-[#5D676E] truncate max-w-[220px]">{sub.feedback}</div>}
                        </td>
                        <td className="py-2.5 px-3 text-right space-x-1.5">
                          <Button
                            variant="primary"
                            onClick={() => openGradingDrawer(sub.id)}
                          >
                            {mode === 'C' ? 'Grade (Prev/Next)' : 'Grade / Request change'}
                          </Button>
                          {sub.status !== 'unassigned' && (
                            <Button
                              variant="quiet"
                              onClick={() => handleUnassignSelected([sub.student_id])}
                              disabled={current.grading_closed}
                            >
                              Unassign
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* SideSheet: Add Question to Type B / Type C */}
      <SideSheet
        isOpen={qSheetOpen}
        onClose={() => setQSheetOpen(false)}
        title={`Add Question to Type ${mode} Assignment`}
        subtitle="Author a new descriptive/objective question or select an item from the Question Bank."
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">
              Option 1: Pick Existing Question Bank Item (Optional)
            </label>
            <select
              value={bankQuestionId}
              onChange={(e) => setBankQuestionId(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Author a brand-new question below --</option>
              {questionBank.map((qb: any) => (
                <option key={qb.id} value={qb.id}>
                  [{qb.course_code} · {qb.qtype}] {String(qb.body).slice(0, 75)} ({qb.default_marks}M)
                </option>
              ))}
            </select>
          </div>

          {!bankQuestionId && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5D676E] mb-1">Question Type</label>
                  <select
                    value={qType}
                    onChange={(e) => setQType(e.target.value)}
                    className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm bg-white"
                  >
                    {mode === 'B' ? (
                      <option value="descriptive">Descriptive (Long / Structured)</option>
                    ) : (
                      <>
                        <option value="mcq_single">Single Correct MCQ</option>
                        <option value="mcq_multi">Multiple Correct MCQ</option>
                        <option value="true_false">True / False</option>
                        <option value="one_word">One Word</option>
                        <option value="numeric">Numeric</option>
                      </>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5D676E] mb-1">Bloom&apos;s Level (1–6)</label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={qBloom}
                    onChange={(e) => setQBloom(e.target.value)}
                    className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#5D676E] mb-1">Question Statement</label>
                <textarea
                  rows={3}
                  value={qBody}
                  onChange={(e) => setQBody(e.target.value)}
                  placeholder="Write the exact question prompt..."
                  className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
                />
              </div>

              {(qType === 'mcq_single' || qType === 'mcq_multi') && (
                <div className="grid grid-cols-2 gap-2">
                  <input value={optA} onChange={(e) => setOptA(e.target.value)} placeholder="Option A" className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm" />
                  <input value={optB} onChange={(e) => setOptB(e.target.value)} placeholder="Option B" className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm" />
                  <input value={optC} onChange={(e) => setOptC(e.target.value)} placeholder="Option C" className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm" />
                  <input value={optD} onChange={(e) => setOptD(e.target.value)} placeholder="Option D" className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm" />
                </div>
              )}

              {mode === 'C' && (
                <div>
                  <label className="block text-xs font-semibold text-[#5D676E] mb-1">
                    Correct Answer Key (e.g. A, A|C, true, or exact word/number)
                  </label>
                  <input
                    value={correctKey}
                    onChange={(e) => setCorrectKey(e.target.value)}
                    className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
                  />
                </div>
              )}
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Marks</label>
            <input
              value={qMarks}
              onChange={(e) => setQMarks(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setQSheetOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleAddQuestion}>
              Save question
            </Button>
          </div>
        </div>
      </SideSheet>

      {/* SideSheet: Assign / Unassign Students with Student Search & Status Filter */}
      <SideSheet
        isOpen={assignSheetOpen}
        onClose={() => setAssignSheetOpen(false)}
        title="Assign / Unassign Students"
        subtitle="Search students by Name, ERP ID, PRN, or Roll No and filter by assignment status."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="search"
              aria-label="Search students in Assign to Students"
              value={studentSearch}
              onChange={async (e) => {
                const v = e.target.value;
                setStudentSearch(v);
                if (current) await loadEligibleStudents(current.id, v, eligibleStatusFilter, eligibleSectionId);
              }}
              placeholder="Search Name, ERP ID, PRN..."
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm sm:col-span-1"
            />
            <select
              aria-label="Filter eligible students by status"
              value={eligibleStatusFilter}
              onChange={async (e) => {
                const v = e.target.value;
                setEligibleStatusFilter(v);
                if (current) await loadEligibleStudents(current.id, studentSearch, v, eligibleSectionId);
              }}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
            >
              <option value="all">All student statuses</option>
              <option value="not_assigned">Not Assigned</option>
              <option value="assigned">Assigned</option>
              <option value="submitted">Submitted</option>
              <option value="change_requested">Change Requested</option>
              <option value="graded">Graded</option>
              <option value="unassigned">Unassigned</option>
            </select>
            <select
              aria-label="Filter eligible students by section"
              value={eligibleSectionId}
              onChange={async (e) => {
                const v = e.target.value;
                setEligibleSectionId(v);
                if (current) await loadEligibleStudents(current.id, studentSearch, eligibleStatusFilter, v);
              }}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
            >
              <option value="all">Default / All sections</option>
              {sections.map((sec: any) => (
                <option key={sec.id} value={sec.id}>
                  Section {sec.name} ({sec.student_count} students)
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              onClick={() => handleAssignSelected(false)}
              disabled={pickedStudentIds.length === 0}
            >
              Assign selected ({pickedStudentIds.length})
            </Button>
            <Button variant="secondary" onClick={() => handleAssignSelected(true)}>
              Assign entire section
            </Button>
            <Button
              variant="quiet"
              onClick={() => handleUnassignSelected(pickedStudentIds)}
              disabled={pickedStudentIds.length === 0}
            >
              Unassign selected
            </Button>
          </div>

          <div className="max-h-[380px] overflow-y-auto border border-[#D5DBD7] rounded divide-y divide-[#D5DBD7]">
            {eligibleStudents.map((stu: any) => {
              const checked = pickedStudentIds.includes(stu.student_id);
              return (
                <label
                  key={stu.student_id}
                  className="flex items-center justify-between p-2.5 text-xs hover:bg-[#F4F6F3] cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        setPickedStudentIds((prev) =>
                          e.target.checked ? [...prev, stu.student_id] : prev.filter((id) => id !== stu.student_id)
                        );
                      }}
                    />
                    <div>
                      <div className="font-semibold text-[#22272B]">{stu.student_name}</div>
                      <div className="text-[#5D676E]">
                        {stu.erp_id} · {stu.prn} {stu.section_name ? `· Sec ${stu.section_name}` : ''}
                      </div>
                    </div>
                  </div>
                  <Badge variant={stu.submission_status === 'graded' ? 'success' : 'neutral'}>
                    {stu.submission_status}
                  </Badge>
                </label>
              );
            })}
          </div>
        </div>
      </SideSheet>

      {/* SideSheet: Grade Submission, Request Change & Type-C Save & Prev / Save & Next */}
      <SideSheet
        isOpen={gradingSheetOpen}
        onClose={() => setGradingSheetOpen(false)}
        title={
          activeSubmission
            ? `Grade ${activeSubmission.student_name} (${activeSubmission.position_index || 1} of ${
                activeSubmission.total_siblings || 1
              })`
            : 'Grade Submission'
        }
        subtitle={
          activeSubmission
            ? `${activeSubmission.assignment_title} · ${activeSubmission.erp_id} · Max ${activeSubmission.max_marks}M`
            : ''
        }
      >
        {activeSubmission && (
          <div className="space-y-4">
            {activeSubmission.grading_closed && (
              <div className="bg-[#FCE9E7] border border-[#B42318] text-[#B42318] p-3 rounded text-xs font-medium">
                Grading is closed for this assignment. Marks and submission status are locked.
              </div>
            )}

            <div className="bg-[#F4F6F3] p-3 rounded border border-[#D5DBD7] text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#22272B]">Current Status: {activeSubmission.status}</span>
                {activeSubmission.learner_level && (
                  <Badge variant="info">
                    {activeSubmission.learner_level} ({activeSubmission.grade})
                  </Badge>
                )}
              </div>
              {Array.isArray(activeSubmission.files) && activeSubmission.files.length > 0 && (
                <div>
                  <strong>Uploaded Files:</strong>{' '}
                  {activeSubmission.files.map((f: any) => f.file_name).join(', ')}
                </div>
              )}
              {activeSubmission.assignment_type === 'C' && (
                <div className="text-[#1F7A4D] font-semibold">
                  Objective Auto-Suggested Score: {activeSubmission.auto_suggested_total_marks} /{' '}
                  {activeSubmission.max_marks}
                </div>
              )}
            </div>

            {Array.isArray(activeSubmission.question_breakdown) &&
              activeSubmission.question_breakdown.length > 0 && (
                <div className="space-y-2 max-h-[200px] overflow-y-auto border border-[#D5DBD7] rounded p-2.5">
                  <div className="text-xs font-semibold text-[#5D676E]">Question-wise Student Responses</div>
                  {activeSubmission.question_breakdown.map((qb: any) => (
                    <div key={qb.question_id} className="text-xs border-b border-[#D5DBD7] pb-1.5 last:border-b-0">
                      <div className="font-medium text-[#22272B]">
                        Q{qb.seq}. {qb.body} ({qb.max_marks}M)
                      </div>
                      <div className="text-[#1E3A5F]">
                        Student Answer:{' '}
                        <strong>
                          {qb.student_answer !== null && qb.student_answer !== undefined
                            ? JSON.stringify(qb.student_answer)
                            : 'No answer'}
                        </strong>
                        {activeSubmission.assignment_type === 'C' && (
                          <span className="ml-2 text-[#1F7A4D]">(Auto: {qb.auto_suggested_marks}M)</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

            {activeSubmission.assignment_type === 'C' && (
              <label className="flex items-center gap-2 text-xs text-[#22272B]">
                <input
                  type="checkbox"
                  checked={autoScoreTypeC}
                  onChange={(e) => setAutoScoreTypeC(e.target.checked)}
                  disabled={activeSubmission.grading_closed}
                />
                Auto-compute objective marks from answer keys
              </label>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">
                Marks Awarded (out of {activeSubmission.max_marks})
              </label>
              <input
                aria-label="Marks awarded"
                value={gradeMarks}
                onChange={(e) => {
                  setGradeMarks(e.target.value);
                  setAutoScoreTypeC(false);
                }}
                disabled={activeSubmission.grading_closed}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">
                Faculty Remarks / Feedback (Visible on Student Web &amp; Mobile App)
              </label>
              <textarea
                rows={3}
                aria-label="Faculty remarks and feedback"
                value={gradeFeedback}
                onChange={(e) => {
                  setGradeFeedback(e.target.value);
                  setRequestChangeText(e.target.value);
                }}
                disabled={activeSubmission.grading_closed}
                placeholder="Write constructive remarks or revision instructions..."
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
              />
            </div>

            {/* Save & Previous / Save & Next Navigation for Type-C Assignment Grading (and Type A/B) */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#D5DBD7] pt-3">
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  onClick={() => handleSaveGrade('previous')}
                  disabled={activeSubmission.grading_closed || !activeSubmission.prev_submission_id}
                >
                  Save &amp; Previous
                </Button>
                <Button
                  variant="primary"
                  onClick={() => handleSaveGrade('stay')}
                  disabled={activeSubmission.grading_closed}
                >
                  Save grade
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => handleSaveGrade('next')}
                  disabled={activeSubmission.grading_closed || !activeSubmission.next_submission_id}
                >
                  Save &amp; Next
                </Button>
              </div>

              <Button
                variant="secondary"
                onClick={handleRequestChange}
                disabled={activeSubmission.grading_closed}
              >
                Request change (reopen)
              </Button>
            </div>
          </div>
        )}
      </SideSheet>
    </div>
  );
}

interface SetsTabProps {
  parentAssignments: any[];
  reportsData: any;
  onCreateSubAssignment: (parentId: string, payload: any) => Promise<void>;
  onPrintSetsReport: () => Promise<void>;
}

export function AssignmentSetsAndReportsTab({
  parentAssignments,
  reportsData,
  onCreateSubAssignment,
  onPrintSetsReport,
}: SetsTabProps) {
  const [selectedParentId, setSelectedParentId] = useState(parentAssignments[0]?.id || '');
  const [subTitle, setSubTitle] = useState('');
  const [subType, setSubType] = useState<'A' | 'B' | 'C'>('A');
  const [subMaxMarks, setSubMaxMarks] = useState('10.00');
  const [subInstructions, setSubInstructions] = useState('');
  const [subIsRemedial, setSubIsRemedial] = useState(false);

  useEffect(() => {
    if (!selectedParentId && parentAssignments[0]) {
      setSelectedParentId(parentAssignments[0].id);
    }
  }, [parentAssignments]);

  const handleAddSub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedParentId || !subTitle.trim()) return;
    await onCreateSubAssignment(selectedParentId, {
      title: subTitle.trim(),
      assignment_type: subType,
      max_marks: subMaxMarks,
      instructions: subInstructions || undefined,
      is_remedial: subIsRemedial,
    });
    setSubTitle('');
    setSubInstructions('');
  };

  return (
    <div data-testid="assignments-sets-panel" className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Add Sub Assignment */}
        <form
          onSubmit={handleAddSub}
          className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3"
        >
          <h2 className="text-base font-semibold text-[#22272B]">
            Add Sub-Assignment (Assignment Set Variant)
          </h2>
          <p className="text-xs text-[#5D676E]">
            Create parallel sets (Set A, Set B) or targeted remedial sub-assignments under a parent assignment.
          </p>

          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Parent Assignment</label>
            <select
              aria-label="Select parent assignment for sub-assignment"
              value={selectedParentId}
              onChange={(e) => setSelectedParentId(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm bg-white"
            >
              {parentAssignments.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.course_code} · Type {p.assignment_type}] {p.title}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">Sub-Assignment Title</label>
              <input
                required
                aria-label="Sub-assignment title"
                value={subTitle}
                onChange={(e) => setSubTitle(e.target.value)}
                placeholder="e.g. Set B — Red-Black Tree Rotations"
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-[#5D676E] mb-1">Type</label>
                <select
                  value={subType}
                  onChange={(e) => setSubType(e.target.value as 'A' | 'B' | 'C')}
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-2 text-sm bg-white"
                >
                  <option value="A">Type A</option>
                  <option value="B">Type B</option>
                  <option value="C">Type C</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5D676E] mb-1">Max Marks</label>
                <input
                  value={subMaxMarks}
                  onChange={(e) => setSubMaxMarks(e.target.value)}
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Instructions</label>
            <textarea
              rows={2}
              value={subInstructions}
              onChange={(e) => setSubInstructions(e.target.value)}
              placeholder="Specific instructions for this sub-assignment set..."
              className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-[#22272B]">
            <input
              type="checkbox"
              checked={subIsRemedial}
              onChange={(e) => setSubIsRemedial(e.target.checked)}
            />
            Tag as Remedial Sub-Assignment for Slow Learners
          </label>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={!selectedParentId}>
              Add sub-assignment
            </Button>
          </div>
        </form>

        {/* Assignment Sets Reports */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#22272B]">
                Assignment Sets &amp; Multi-Type Reports
              </h2>
              <p className="text-xs text-[#5D676E]">
                Consolidated breakdown across parent sets, sub-assignments, and learner performance tiers.
              </p>
            </div>
            <Button variant="secondary" onClick={onPrintSetsReport}>
              Print sets report PDF
            </Button>
          </div>

          {(reportsData?.assignment_sets_report || []).length === 0 ? (
            <EmptyState
              title="No sub-assignment sets created yet"
              description="Add a sub-assignment on the left to track set-wise completion and average marks."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px] leading-[18px]">
                <thead>
                  <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[#5D676E]">
                    <th className="py-2 px-3 font-semibold">Parent Assignment</th>
                    <th className="py-2 px-3 font-semibold">Sub-Sets</th>
                    <th className="py-2 px-3 font-semibold">Assigned / Graded</th>
                    <th className="py-2 px-3 font-semibold">Avg Marks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {(reportsData?.assignment_sets_report || []).map((r: any) => (
                    <tr key={r.parent_id}>
                      <td className="py-2 px-3">
                        <div className="font-medium text-[#22272B]">{r.parent_title}</div>
                        <div className="text-xs text-[#5D676E]">
                          {r.course_code} · Type {r.parent_type}
                        </div>
                      </td>
                      <td className="py-2 px-3 font-semibold">{r.sub_sets_count}</td>
                      <td className="py-2 px-3">
                        {r.sub_assigned_students} / {r.sub_graded_students}
                      </td>
                      <td className="py-2 px-3 font-semibold text-[#1E3A5F]">{r.sub_average_marks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
