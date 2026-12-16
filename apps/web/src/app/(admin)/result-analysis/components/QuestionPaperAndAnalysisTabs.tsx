'use client';

import React, { useState } from 'react';
import { Button, Badge, SideSheet, Dialog, EmptyState } from '@campus-erp/ui';

export function ExamModulesAndPaperTab({
  exams,
  examDetail,
  paperQuality,
  selectedExamId,
  onSelectExam,
  lookups,
  apiAction,
  onReload,
  onPrint,
}: {
  exams: any[];
  examDetail: any;
  paperQuality: any;
  selectedExamId: string;
  onSelectExam: (id: string) => void;
  lookups: any;
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  onReload: () => Promise<void>;
  onPrint: (payload: Record<string, any>) => Promise<void>;
}) {
  const [kindFilter, setKindFilter] = useState<'all' | 'theory' | 'practical'>('all');
  const [moduleSearch, setModuleSearch] = useState('');

  // Create / Edit Exam Module SideSheet
  const [moduleSheetOpen, setModuleSheetOpen] = useState(false);
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [formOfferingId, setFormOfferingId] = useState('');
  const [formName, setFormName] = useState('');
  const [formSubjectKind, setFormSubjectKind] = useState<'theory' | 'practical'>('theory');
  const [formCategory, setFormCategory] = useState<'internal' | 'practical' | 'quiz' | 'assignment' | 'end_term'>('internal');
  const [formMaxMarks, setFormMaxMarks] = useState('20.00');
  const [formPassMarks, setFormPassMarks] = useState('8.00');
  const [formDuration, setFormDuration] = useState(60);
  const [formStatus, setFormStatus] = useState<'draft' | 'published'>('published');
  const [formShowResult, setFormShowResult] = useState(true);
  const [formNoDecimal, setFormNoDecimal] = useState(true);

  // Delete Exam Confirmation Dialog
  const [deleteTarget, setDeleteTarget] = useState<any>(null);

  // Copy Questions / Add Attachment state
  const [copySourceExamId, setCopySourceExamId] = useState('');
  const [attachmentFileName, setAttachmentFileName] = useState('internal_rubric_reference.pdf');

  // Question Paper Config (Instructions, Section, Header Customization, Show Marks Without Decimal)
  const [paperInstructions, setPaperInstructions] = useState('');
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [headerSubtitle, setHeaderSubtitle] = useState('Continuous Internal Evaluation');
  const [qpViewMode, setQpViewMode] = useState<'list' | 'grid'>('grid');
  const [showQualityPanel, setShowQualityPanel] = useState(false);

  // Customized Grid View Columns
  const ALL_QP_COLS = [
    { key: 'seq', label: 'Q.No' },
    { key: 'qtype', label: 'Question Type' },
    { key: 'body', label: 'Question Statement & Diagram' },
    { key: 'co_code', label: 'CO' },
    { key: 'pi_code', label: 'PI' },
    { key: 'bloom_level', label: 'Bloom Level' },
    { key: 'unit_title', label: 'Unit' },
    { key: 'difficulty', label: 'Difficulty' },
    { key: 'marks', label: 'Marks' },
  ];
  const [qpVisibleCols, setQpVisibleCols] = useState<string[]>([
    'seq',
    'qtype',
    'body',
    'co_code',
    'bloom_level',
    'difficulty',
    'marks',
  ]);

  // Add / Edit Question SideSheet (Supports all 5 types + Question Bank + Image Custom Pixel Dimensions)
  const [qSheetOpen, setQSheetOpen] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qType, setQType] = useState<'mcq_single' | 'mcq_multi' | 'true_false' | 'one_word' | 'descriptive'>('mcq_single');
  const [qBody, setQBody] = useState('');
  const [qMarks, setQMarks] = useState('2.00');
  const [qCoId, setQCoId] = useState('');
  const [qBloom, setQBloom] = useState(2);
  const [qOptA, setQOptA] = useState('Option A');
  const [qOptB, setQOptB] = useState('Option B');
  const [qOptC, setQOptC] = useState('Option C');
  const [qOptD, setQOptD] = useState('Option D');
  const [qAnswer, setQAnswer] = useState('A');
  const [qImageName, setQImageName] = useState('');
  const [qImgWidth, setQImgWidth] = useState(360);
  const [qImgHeight, setQImgHeight] = useState(180);

  // Question Bank Picker & Question Paper Excel/CSV Import
  const [bankQuestions, setBankQuestions] = useState<any[]>([]);
  const [showBankPicker, setShowBankPicker] = useState(false);
  const [qpImportOpen, setQpImportOpen] = useState(false);
  const [qpImportCsv, setQpImportCsv] = useState('');
  const [qpImportResult, setQpImportResult] = useState<any>(null);

  const filteredExams = exams.filter((ex) => {
    if (kindFilter !== 'all' && ex.subject_kind !== kindFilter) return false;
    if (
      moduleSearch.trim() &&
      !`${ex.name} ${ex.course_code} ${ex.course_title}`.toLowerCase().includes(moduleSearch.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const openCreateModule = (kind: 'theory' | 'practical') => {
    setEditingExamId(null);
    setFormOfferingId(examDetail?.offering_id || lookups?.offerings?.[0]?.id || '');
    setFormSubjectKind(kind);
    setFormCategory(kind === 'practical' ? 'practical' : 'internal');
    setFormName(kind === 'practical' ? 'Internal Practical Lab Viva 2' : 'Internal Unit Test 2 (Theory)');
    setFormMaxMarks(kind === 'practical' ? '10.00' : '20.00');
    setFormPassMarks(kind === 'practical' ? '4.00' : '8.00');
    setFormDuration(kind === 'practical' ? 90 : 60);
    setFormStatus('published');
    setFormShowResult(true);
    setFormNoDecimal(true);
    setModuleSheetOpen(true);
  };

  const openEditModule = (ex: any) => {
    setEditingExamId(ex.id);
    setFormOfferingId(ex.offering_id || '');
    setFormSubjectKind(ex.subject_kind === 'practical' ? 'practical' : 'theory');
    setFormCategory(ex.category || 'internal');
    setFormName(ex.name || '');
    setFormMaxMarks(ex.max_marks || '20.00');
    setFormPassMarks(ex.pass_marks || '8.00');
    setFormDuration(ex.duration_min || 60);
    setFormStatus(ex.status === 'published' ? 'published' : 'draft');
    setFormShowResult(Boolean(ex.show_result_to_students));
    setFormNoDecimal(Boolean(ex.settings?.show_marks_without_decimal ?? true));
    setModuleSheetOpen(true);
  };

  const handleSaveModule = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      offering_id: formOfferingId,
      name: formName,
      subject_kind: formSubjectKind,
      category: formCategory,
      max_marks: formMaxMarks,
      pass_marks: formPassMarks,
      duration_min: Number(formDuration),
      status: formStatus,
      show_result_to_students: formShowResult,
      show_marks_without_decimal: formNoDecimal,
    };
    const saved = editingExamId
      ? await apiAction(`/api/v1/result-analysis/exams/${editingExamId}`, 'PUT', payload, 'Updated internal exam module.')
      : await apiAction('/api/v1/result-analysis/exams', 'POST', payload, 'Created internal exam module.');
    setModuleSheetOpen(false);
    await onReload();
    if (saved?.id) onSelectExam(saved.id);
  };

  const openAddQuestion = (presetType: 'mcq_single' | 'mcq_multi' | 'true_false' | 'one_word' | 'descriptive') => {
    setEditingQuestionId(null);
    setQType(presetType);
    setQBody('');
    setQMarks(presetType === 'descriptive' ? '5.00' : '2.00');
    const courseCos = (lookups?.course_outcomes || []).filter(
      (c: any) => String(c.course_id) === String(examDetail?.course_id)
    );
    setQCoId(courseCos[0]?.id || '');
    setQBloom(presetType === 'descriptive' ? 4 : 2);
    setQAnswer(presetType === 'true_false' ? 'true' : presetType === 'mcq_multi' ? 'A,B' : 'A');
    setQImageName('');
    setQImgWidth(360);
    setQImgHeight(180);
    setQSheetOpen(true);
  };

  const openEditQuestion = (q: any) => {
    setEditingQuestionId(q.question_id);
    setQType(q.qtype || 'descriptive');
    setQBody(q.body || '');
    setQMarks(q.marks || q.default_marks || '2.00');
    setQCoId(q.co_id || '');
    setQBloom(q.bloom_level || 2);
    setQImageName(q.image_file_name || '');
    setQImgWidth(q.image_px?.width || 360);
    setQImgHeight(q.image_px?.height || 180);
    setQSheetOpen(true);
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examDetail) return;
    const primarySetId = examDetail.paper_sets?.[0]?.id;
    const options =
      qType === 'mcq_single' || qType === 'mcq_multi'
        ? [
            { key: 'A', text: qOptA },
            { key: 'B', text: qOptB },
            { key: 'C', text: qOptC },
            { key: 'D', text: qOptD },
          ]
        : undefined;
    const answerKey =
      qType === 'mcq_multi'
        ? { answer: qAnswer.split(',').map((s) => s.trim()) }
        : qType === 'true_false'
        ? { answer: qAnswer === 'true' }
        : { answer: qAnswer };

    const payload: Record<string, any> = {
      course_id: examDetail.course_id,
      co_id: qCoId || null,
      bloom_level: Number(qBloom),
      qtype: qType,
      body: qBody,
      options,
      answer_key: answerKey,
      default_marks: qMarks,
      marks: qMarks,
      set_id: primarySetId,
      ...(qImageName.trim()
        ? {
            image_file_name: qImageName.trim(),
            image_px: { width: Number(qImgWidth) || 320, height: Number(qImgHeight) || 180 },
          }
        : {}),
    };

    if (editingQuestionId) {
      await apiAction(
        `/api/v1/result-analysis/questions/${editingQuestionId}`,
        'PUT',
        payload,
        'Updated question in exam paper.'
      );
    } else {
      await apiAction('/api/v1/result-analysis/questions', 'POST', payload, 'Added question to question paper.');
    }
    setQSheetOpen(false);
    await onReload();
  };

  const loadQuestionBankForCourse = async () => {
    if (!examDetail?.course_id) return;
    const res = await fetch(`/api/v1/result-analysis/questions?course_id=${examDetail.course_id}&limit=50`, {
      credentials: 'include',
    });
    if (res.ok) {
      const data = await res.json();
      setBankQuestions(data.data || []);
      setShowBankPicker(true);
    }
  };

  const withoutDecimal = Boolean(examDetail?.show_marks_without_decimal);

  return (
    <div data-testid="ra-modules-paper-panel" className="space-y-6">
      {/* Module List Section */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">Internal exam modules (Theory & Practical)</h2>
            <p className="text-xs text-[#5D676E]">
              Create theory or practical subject exam modules, copy exams or questions, attach rubrics, and generate question papers.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" onClick={() => openCreateModule('theory')}>
              Add theory module
            </Button>
            <Button variant="secondary" size="sm" onClick={() => openCreateModule('practical')}>
              Add practical module
            </Button>
            <a
              href="/api/v1/result-analysis/exams/export"
              className="inline-flex items-center rounded border border-[#D5DBD7] bg-white px-3 py-1.5 text-xs font-medium text-[#22272B] hover:bg-[#F4F6F3]"
            >
              Export modules CSV
            </a>
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            aria-label="Search internal exam modules"
            placeholder="Search by exam name or course..."
            value={moduleSearch}
            onChange={(e) => setModuleSearch(e.target.value)}
            className="rounded border border-[#D5DBD7] px-3 py-1.5 text-xs text-[#22272B] w-64"
          />
          <select
            aria-label="Filter by subject kind"
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as any)}
            className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs text-[#22272B]"
          >
            <option value="all">All kinds (Theory & Practical)</option>
            <option value="theory">Theory modules</option>
            <option value="practical">Practical modules</option>
          </select>
        </div>

        {filteredExams.length === 0 ? (
          <EmptyState
            title="No internal exam modules found"
            description="Add a theory or practical internal exam module to build question papers and enter scores."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-left text-xs font-semibold text-[#5D676E]">
                <tr>
                  <th className="px-3 py-2">Course</th>
                  <th className="px-3 py-2">Exam module</th>
                  <th className="px-3 py-2">Kind</th>
                  <th className="px-3 py-2">Max / Pass</th>
                  <th className="px-3 py-2">Questions</th>
                  <th className="px-3 py-2">Graded</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {filteredExams.map((ex) => (
                  <tr
                    key={ex.id}
                    className={String(selectedExamId) === String(ex.id) ? 'bg-[#E6ECF3]/60' : 'hover:bg-[#F4F6F3]/50'}
                  >
                    <td className="px-3 py-2.5 font-medium text-[#1E3A5F]">
                      {ex.course_code}
                      <div className="text-xs font-normal text-[#5D676E]">{ex.term_name}</div>
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-[#22272B]">
                      <button
                        type="button"
                        onClick={() => onSelectExam(ex.id)}
                        className="text-left hover:underline focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
                      >
                        {ex.name}
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant={ex.subject_kind === 'practical' ? 'attention' : 'info'}>
                        {ex.subject_kind}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      {ex.max_marks} M / {ex.pass_marks ?? '8.00'} M
                    </td>
                    <td className="px-3 py-2.5">{ex.question_count ?? 0} Qs</td>
                    <td className="px-3 py-2.5">{ex.graded_count ?? 0}</td>
                    <td className="px-3 py-2.5">
                      <Badge variant={ex.is_active === false ? 'danger' : ex.status === 'published' ? 'success' : 'neutral'}>
                        {ex.is_active === false ? 'inactive' : ex.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        <Button variant="secondary" size="sm" onClick={() => onSelectExam(ex.id)}>
                          Paper
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => openEditModule(ex)}>
                          Edit
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={async () => {
                            await apiAction(`/api/v1/result-analysis/exams/${ex.id}/copy`, 'POST', {}, 'Copied exam module.');
                            await onReload();
                          }}
                        >
                          Copy exam
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={async () => {
                            await apiAction(
                              `/api/v1/result-analysis/exams/${ex.id}/toggle-active`,
                              'POST',
                              {},
                              'Toggled module active state.'
                            );
                            await onReload();
                          }}
                        >
                          {ex.is_active === false ? 'Activate' : 'Deactivate'}
                        </Button>
                        <Button variant="quiet" size="sm" onClick={() => setDeleteTarget(ex)}>
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Generate Question Paper Workspace */}
      {examDetail && (
        <section
          data-testid="ra-question-paper-builder"
          className="rounded-lg border border-[#D5DBD7] bg-white p-4 sm:p-5 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DBD7] pb-3">
            <div>
              <h3 className="text-base font-bold text-[#1E3A5F]">
                Generate question paper — {examDetail.course_code}: {examDetail.name}
              </h3>
              <p className="text-xs text-[#5D676E]">
                Max Marks: {withoutDecimal ? Math.round(Number(examDetail.max_marks)) : examDetail.max_marks} · Sets:{' '}
                {(examDetail.paper_sets || []).map((s: any) => `Set ${s.label}`).join(', ')} ·{' '}
                {withoutDecimal ? 'Marks printed without decimals' : 'Marks printed with 2 decimals'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setShowQualityPanel((v) => !v)}>
                {showQualityPanel ? 'Hide quality report' : 'View paper quality report'}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setQpImportOpen(true)}>
                Import question paper (Excel/CSV)
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  onPrint({
                    print_type: 'question_paper',
                    exam_id: examDetail.id,
                    view_mode: qpViewMode,
                    custom_columns: qpVisibleCols,
                    show_marks_without_decimal: withoutDecimal,
                    custom_header: { exam_subtitle: headerSubtitle },
                  })
                }
              >
                Print question paper PDF
              </Button>
              <a
                href={`/api/v1/result-analysis/paper-questions/export?exam_id=${examDetail.id}&columns=${qpVisibleCols.join(
                  ','
                )}&show_marks_without_decimal=${withoutDecimal}`}
                className="inline-flex items-center rounded border border-[#1E3A5F] bg-[#E6ECF3] px-3 py-1.5 text-xs font-semibold text-[#1E3A5F]"
              >
                Download question paper ({qpViewMode} view)
              </a>
            </div>
          </div>

          {/* Paper Configuration: Instructions, Sections, Header, Copy Questions, Attachments & Marks Without Decimal */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 bg-[#F4F6F3] p-3.5 rounded-lg border border-[#D5DBD7]">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#22272B]">
                Instructions & print header subtitle
              </label>
              <input
                type="text"
                placeholder="Instructions for candidates..."
                value={paperInstructions || examDetail.instructions || ''}
                onChange={(e) => setPaperInstructions(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="Custom print header subtitle..."
                value={headerSubtitle}
                onChange={(e) => setHeaderSubtitle(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
              />
              <label className="inline-flex items-center gap-2 text-xs text-[#22272B]">
                <input
                  type="checkbox"
                  checked={withoutDecimal}
                  onChange={async (e) => {
                    await apiAction(
                      `/api/v1/result-analysis/exams/${examDetail.id}/paper-config`,
                      'POST',
                      {
                        instructions: paperInstructions || examDetail.instructions,
                        header_config: { exam_subtitle: headerSubtitle },
                        show_marks_without_decimal: e.target.checked,
                      },
                      'Updated question paper print configuration.'
                    );
                    await onReload();
                  }}
                />
                Show marks without decimal in print
              </label>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#22272B]">
                Paper sections ({(examDetail.sections || []).length})
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  placeholder="e.g. Section C — Case Study"
                  value={newSectionTitle}
                  onChange={(e) => setNewSectionTitle(e.target.value)}
                  className="flex-1 rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    if (!newSectionTitle.trim()) return;
                    const nextSecs = [
                      ...(examDetail.sections || []),
                      { id: `sec_${Date.now()}`, title: newSectionTitle.trim() },
                    ];
                    await apiAction(
                      `/api/v1/result-analysis/exams/${examDetail.id}/paper-config`,
                      'POST',
                      {
                        instructions: paperInstructions || examDetail.instructions,
                        sections: nextSecs,
                        header_config: { exam_subtitle: headerSubtitle },
                      },
                      'Added paper section and saved instructions.'
                    );
                    setNewSectionTitle('');
                    await onReload();
                  }}
                >
                  Add section
                </Button>
              </div>
              <div className="flex flex-wrap gap-1">
                {(examDetail.sections || []).map((s: any) => (
                  <Badge key={s.id} variant="neutral">
                    {s.title}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#22272B]">
                Copy exam questions & supportive attachments
              </label>
              <div className="flex gap-1.5">
                <select
                  aria-label="Select source exam to copy questions"
                  value={copySourceExamId}
                  onChange={(e) => setCopySourceExamId(e.target.value)}
                  className="flex-1 rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">Copy questions from exam...</option>
                  {exams
                    .filter((x) => String(x.id) !== String(examDetail.id))
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.course_code} — {x.name}
                      </option>
                    ))}
                </select>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    if (!copySourceExamId) return;
                    await apiAction(
                      `/api/v1/result-analysis/exams/${examDetail.id}/copy-questions`,
                      'POST',
                      { source_exam_id: copySourceExamId },
                      'Copied exam questions into current paper.'
                    );
                    await onReload();
                  }}
                >
                  Copy questions
                </Button>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  aria-label="Attachment file name"
                  value={attachmentFileName}
                  onChange={(e) => setAttachmentFileName(e.target.value)}
                  className="flex-1 rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    if (!attachmentFileName.trim()) return;
                    await apiAction(
                      `/api/v1/result-analysis/exams/${examDetail.id}/attachments`,
                      'POST',
                      { file_name: attachmentFileName.trim() },
                      'Added supportive attachment.'
                    );
                    await onReload();
                  }}
                >
                  Add attachment
                </Button>
              </div>
              {(examDetail.attachments || []).length > 0 && (
                <div className="text-[11px] text-[#1F7A4D]">
                  Attached: {(examDetail.attachments || []).map((a: any) => a.file_name).join(', ')}
                </div>
              )}
            </div>
          </div>

          {/* Add Question Toolbar (All 5 Question Types + Question Bank) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button variant="primary" size="sm" onClick={() => openAddQuestion('mcq_single')}>
                + Single choice
              </Button>
              <Button variant="secondary" size="sm" onClick={() => openAddQuestion('mcq_multi')}>
                + Multiple choice
              </Button>
              <Button variant="secondary" size="sm" onClick={() => openAddQuestion('true_false')}>
                + True or false
              </Button>
              <Button variant="secondary" size="sm" onClick={() => openAddQuestion('one_word')}>
                + One word
              </Button>
              <Button variant="secondary" size="sm" onClick={() => openAddQuestion('descriptive')}>
                + Descriptive / Diagram
              </Button>
              <Button variant="secondary" size="sm" onClick={loadQuestionBankForCourse}>
                + From question bank
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant={qpViewMode === 'grid' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setQpViewMode('grid')}
              >
                Grid view
              </Button>
              <Button
                variant={qpViewMode === 'list' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setQpViewMode('list')}
              >
                List view
              </Button>
            </div>
          </div>

          {/* Customized Column Chooser for Grid View */}
          {qpViewMode === 'grid' && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#5D676E]">
              <span className="font-semibold text-[#22272B]">Customize grid columns:</span>
              {ALL_QP_COLS.map((col) => (
                <label key={col.key} className="inline-flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={qpVisibleCols.includes(col.key)}
                    onChange={(e) => {
                      if (e.target.checked) setQpVisibleCols([...qpVisibleCols, col.key]);
                      else if (qpVisibleCols.length > 2) setQpVisibleCols(qpVisibleCols.filter((k) => k !== col.key));
                    }}
                  />
                  {col.label}
                </label>
              ))}
            </div>
          )}

          {/* Quality of Question Paper Report */}
          {showQualityPanel && paperQuality && (
            <div
              data-testid="ra-paper-quality-report"
              className="rounded-lg border border-[#E3A21A] bg-[#FBF1DA]/60 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-[#22272B]">
                  Quality of question paper report — {paperQuality.quality_index_label}
                </h4>
                <Badge variant="info">
                  Higher-order thinking (L3–L6): {paperQuality.higher_order_thinking_pct}%
                </Badge>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded bg-white p-2.5 border border-[#D5DBD7]">
                  <div className="font-semibold text-[#1E3A5F] mb-1">Bloom taxonomy distribution</div>
                  {(paperQuality.bloom_distribution || []).map((b: any) => (
                    <div key={b.level} className="flex justify-between py-0.5">
                      <span>{b.label}</span>
                      <span className="font-medium">
                        {b.question_count} Qs · {b.percentage}%
                      </span>
                    </div>
                  ))}
                </div>
                <div className="rounded bg-white p-2.5 border border-[#D5DBD7]">
                  <div className="font-semibold text-[#1E3A5F] mb-1">Course outcome (CO) coverage</div>
                  {(paperQuality.co_coverage || []).map((c: any) => (
                    <div key={c.co_code} className="flex justify-between py-0.5">
                      <span>{c.co_code}</span>
                      <span className="font-medium">
                        {c.marks} M ({c.percentage}%)
                      </span>
                    </div>
                  ))}
                </div>
                <div className="rounded bg-white p-2.5 border border-[#D5DBD7]">
                  <div className="font-semibold text-[#1E3A5F] mb-1">Difficulty & question type mix</div>
                  {(paperQuality.difficulty_balance || []).map((d: any) => (
                    <div key={d.band} className="flex justify-between py-0.5">
                      <span>{d.band}</span>
                      <span className="font-medium">{d.percentage}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Question Paper Items (Grid View or List View) */}
          {(examDetail.questions || []).length === 0 ? (
            <EmptyState
              title="No questions added to this paper yet"
              description="Add Single Choice, Multiple Choice, True/False, One Word, or Descriptive questions, pick from Question Bank, or import via Excel/CSV."
            />
          ) : qpViewMode === 'grid' ? (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
                <thead className="bg-[#F4F6F3] text-left text-xs font-semibold text-[#5D676E]">
                  <tr>
                    {ALL_QP_COLS.filter((c) => qpVisibleCols.includes(c.key)).map((c) => (
                      <th key={c.key} className="px-3 py-2">
                        {c.label}
                      </th>
                    ))}
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {examDetail.questions.map((q: any) => (
                    <tr key={`${q.set_id}-${q.question_id}`}>
                      {qpVisibleCols.includes('seq') && <td className="px-3 py-2 font-semibold">Q{q.seq}</td>}
                      {qpVisibleCols.includes('qtype') && (
                        <td className="px-3 py-2">
                          <Badge variant="neutral">{q.qtype}</Badge>
                        </td>
                      )}
                      {qpVisibleCols.includes('body') && (
                        <td className="px-3 py-2">
                          <div>{q.body}</div>
                          {q.image_px && (
                            <div className="mt-1 text-[11px] text-[#1E3A5F] font-medium">
                              Image: {q.image_file_name || 'Attached figure'} ({q.image_px.width}px × {q.image_px.height}px)
                            </div>
                          )}
                        </td>
                      )}
                      {qpVisibleCols.includes('co_code') && <td className="px-3 py-2">{q.co_code || '-'}</td>}
                      {qpVisibleCols.includes('pi_code') && <td className="px-3 py-2">{q.pi_code || '-'}</td>}
                      {qpVisibleCols.includes('bloom_level') && (
                        <td className="px-3 py-2">{q.bloom_level ? `L${q.bloom_level}` : '-'}</td>
                      )}
                      {qpVisibleCols.includes('unit_title') && <td className="px-3 py-2">{q.unit_title || '-'}</td>}
                      {qpVisibleCols.includes('difficulty') && <td className="px-3 py-2">{q.difficulty || '-'}</td>}
                      {qpVisibleCols.includes('marks') && (
                        <td className="px-3 py-2 font-semibold">
                          {withoutDecimal ? q.marks_without_decimal : q.marks}
                        </td>
                      )}
                      <td className="px-3 py-2">
                        <div className="flex gap-1.5">
                          <Button variant="secondary" size="sm" onClick={() => openEditQuestion(q)}>
                            Edit
                          </Button>
                          <Button
                            variant="quiet"
                            size="sm"
                            onClick={async () => {
                              await apiAction(
                                `/api/v1/result-analysis/paper-questions/${q.set_id}/${q.question_id}`,
                                'DELETE',
                                undefined,
                                'Removed question from paper.'
                              );
                              await onReload();
                            }}
                          >
                            Remove
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <ol className="space-y-2.5 list-decimal pl-5 text-sm text-[#22272B]">
              {examDetail.questions.map((q: any) => (
                <li key={`${q.set_id}-${q.question_id}`} className="rounded border border-[#D5DBD7] p-3 bg-[#F4F6F3]/40">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-medium">{q.body}</span>
                      {q.image_px && (
                        <div className="mt-1 inline-block rounded border border-[#1E3A5F]/40 bg-white px-2.5 py-1 text-xs text-[#1E3A5F]">
                          Diagram [{q.image_file_name || 'Figure'}] rendered at {q.image_px.width}px × {q.image_px.height}px
                        </div>
                      )}
                    </div>
                    <span className="text-xs font-bold text-[#1E3A5F] whitespace-nowrap">
                      [{withoutDecimal ? q.marks_without_decimal : q.marks} Marks · {q.co_code || 'CO'}]
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {/* Question Bank Picker Drawer */}
      <SideSheet
        isOpen={showBankPicker}
        onClose={() => setShowBankPicker(false)}
        title="Add questions from Question Bank"
      >
        <div className="space-y-3">
          {bankQuestions.length === 0 ? (
            <p className="text-xs text-[#5D676E]">No questions in bank for this course yet.</p>
          ) : (
            bankQuestions.map((bq) => (
              <div key={bq.id} className="rounded border border-[#D5DBD7] p-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <Badge variant="info">{bq.qtype}</Badge>
                  <span className="font-semibold">
                    {bq.co_code || 'CO'} · L{bq.bloom_level || 2} · {bq.default_marks} M
                  </span>
                </div>
                <p className="text-xs text-[#22272B]">{bq.body}</p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const setId = examDetail?.paper_sets?.[0]?.id;
                    if (!setId) return;
                    await apiAction(
                      '/api/v1/result-analysis/paper-questions',
                      'POST',
                      { set_id: setId, question_id: bq.id, marks: bq.default_marks || '2.00' },
                      'Added question from bank.'
                    );
                    await onReload();
                  }}
                >
                  Add to paper
                </Button>
              </div>
            ))
          )}
        </div>
      </SideSheet>

      {/* Create / Edit Exam Module SideSheet */}
      <SideSheet
        isOpen={moduleSheetOpen}
        onClose={() => setModuleSheetOpen(false)}
        title={editingExamId ? 'Edit internal exam module' : `Add ${formSubjectKind} subject exam module`}
      >
        <form onSubmit={handleSaveModule} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-[#22272B] mb-1">Course offering</label>
            <select
              required
              value={formOfferingId}
              onChange={(e) => setFormOfferingId(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            >
              <option value="">Select course offering...</option>
              {(lookups?.offerings || []).map((o: any) => (
                <option key={o.id} value={o.id}>
                  {o.course_code} — {o.course_title} ({o.term_name})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#22272B] mb-1">Module name</label>
            <input
              type="text"
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold text-[#22272B] mb-1">Subject kind</label>
              <select
                value={formSubjectKind}
                onChange={(e) => setFormSubjectKind(e.target.value as any)}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
              >
                <option value="theory">Theory subject</option>
                <option value="practical">Practical subject</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#22272B] mb-1">Category</label>
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value as any)}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
              >
                <option value="internal">Internal</option>
                <option value="practical">Practical</option>
                <option value="quiz">Quiz</option>
                <option value="assignment">Assignment</option>
                <option value="end_term">End term</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-semibold text-[#22272B] mb-1">Max marks</label>
              <input
                type="text"
                required
                value={formMaxMarks}
                onChange={(e) => setFormMaxMarks(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#22272B] mb-1">Pass marks</label>
              <input
                type="text"
                value={formPassMarks}
                onChange={(e) => setFormPassMarks(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#22272B] mb-1">Duration (min)</label>
              <input
                type="number"
                value={formDuration}
                onChange={(e) => setFormDuration(Number(e.target.value))}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={formShowResult} onChange={(e) => setFormShowResult(e.target.checked)} />
            Publish & show result to students
          </label>
          <div className="pt-2">
            <Button type="submit" variant="primary">
              {editingExamId ? 'Save module changes' : 'Create exam module'}
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* Add / Edit Question SideSheet (with Custom Pixel Dimensions for Image) */}
      <SideSheet
        isOpen={qSheetOpen}
        onClose={() => setQSheetOpen(false)}
        title={editingQuestionId ? 'Edit question in paper' : `Add ${qType} question`}
      >
        <form onSubmit={handleSaveQuestion} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-[#22272B] mb-1">Question type</label>
            <select
              value={qType}
              onChange={(e) => setQType(e.target.value as any)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            >
              <option value="mcq_single">Single choice question</option>
              <option value="mcq_multi">Multiple choice question</option>
              <option value="true_false">True or false question</option>
              <option value="one_word">One word question</option>
              <option value="descriptive">Descriptive question</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#22272B] mb-1">Question statement</label>
            <textarea
              required
              rows={3}
              value={qBody}
              onChange={(e) => setQBody(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-semibold text-[#22272B] mb-1">Marks</label>
              <input
                type="text"
                required
                value={qMarks}
                onChange={(e) => setQMarks(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#22272B] mb-1">Course outcome</label>
              <select
                value={qCoId}
                onChange={(e) => setQCoId(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
              >
                <option value="">Unmapped</option>
                {(lookups?.course_outcomes || [])
                  .filter((c: any) => !examDetail?.course_id || String(c.course_id) === String(examDetail.course_id))
                  .map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.code}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#22272B] mb-1">Bloom level</label>
              <select
                value={qBloom}
                onChange={(e) => setQBloom(Number(e.target.value))}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
              >
                {[1, 2, 3, 4, 5, 6].map((lv) => (
                  <option key={lv} value={lv}>
                    L{lv}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(qType === 'mcq_single' || qType === 'mcq_multi') && (
            <div className="grid grid-cols-2 gap-2">
              <input value={qOptA} onChange={(e) => setQOptA(e.target.value)} placeholder="Option A" className="rounded border border-[#D5DBD7] px-2 py-1.5" />
              <input value={qOptB} onChange={(e) => setQOptB(e.target.value)} placeholder="Option B" className="rounded border border-[#D5DBD7] px-2 py-1.5" />
              <input value={qOptC} onChange={(e) => setQOptC(e.target.value)} placeholder="Option C" className="rounded border border-[#D5DBD7] px-2 py-1.5" />
              <input value={qOptD} onChange={(e) => setQOptD(e.target.value)} placeholder="Option D" className="rounded border border-[#D5DBD7] px-2 py-1.5" />
            </div>
          )}

          <div>
            <label className="block font-semibold text-[#22272B] mb-1">Answer key / rubric</label>
            <input
              type="text"
              value={qAnswer}
              onChange={(e) => setQAnswer(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>

          <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-2.5 space-y-2">
            <div className="font-semibold text-[#22272B]">Image attachment with custom pixel dimensions (optional)</div>
            <input
              type="text"
              placeholder="Image file name (e.g. circuit_diagram.png)"
              value={qImageName}
              onChange={(e) => setQImageName(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5"
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-[#5D676E]">Width (px)</label>
                <input
                  type="number"
                  value={qImgWidth}
                  onChange={(e) => setQImgWidth(Number(e.target.value))}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2 py-1"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#5D676E]">Height (px)</label>
                <input
                  type="number"
                  value={qImgHeight}
                  onChange={(e) => setQImgHeight(Number(e.target.value))}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2 py-1"
                />
              </div>
            </div>
          </div>

          <Button type="submit" variant="primary">
            {editingQuestionId ? 'Save question changes' : 'Add question to paper'}
          </Button>
        </form>
      </SideSheet>

      {/* Question Paper Excel/CSV Import SideSheet */}
      <SideSheet
        isOpen={qpImportOpen}
        onClose={() => setQpImportOpen(false)}
        title="Question paper import using Excel / CSV"
      >
        <div className="space-y-3 text-xs">
          <a
            href="/api/v1/result-analysis/paper-questions/import/template"
            className="inline-block font-semibold text-[#1E3A5F] underline"
          >
            Download question paper import template
          </a>
          <textarea
            rows={6}
            placeholder="Paste CSV rows matching template..."
            value={qpImportCsv}
            onChange={(e) => setQpImportCsv(e.target.value)}
            className="w-full rounded border border-[#D5DBD7] p-2 font-mono text-xs"
          />
          <Button
            variant="primary"
            onClick={async () => {
              if (!examDetail?.id || !qpImportCsv.trim()) return;
              const res = await apiAction(
                '/api/v1/result-analysis/paper-questions/import',
                'POST',
                { exam_id: examDetail.id, csv: qpImportCsv },
                'Processed question paper import.'
              );
              setQpImportResult(res);
              await onReload();
            }}
          >
            Import question paper
          </Button>
          {qpImportResult && (
            <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-2.5">
              Imported {qpImportResult.ok_rows}/{qpImportResult.total_rows} rows ({qpImportResult.error_rows} errors).
            </div>
          )}
        </div>
      </SideSheet>

      {/* Delete Exam Module Confirmation Dialog */}
      <Dialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete internal exam module"
        description={`Permanently delete ${deleteTarget?.name || 'this module'} and its question paper & entered scores?`}
        confirmLabel="Confirm delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          await apiAction(
            `/api/v1/result-analysis/exams/${deleteTarget.id}`,
            'DELETE',
            undefined,
            'Deleted internal exam module.'
          );
          setDeleteTarget(null);
          await onReload();
        }}
      />
    </div>
  );
}

export function QuestionWiseAndPerformanceTab({
  analysis,
  selectedExamId,
  exams,
  onSelectExam,
  apiAction,
  onReload,
  onPrint,
}: {
  analysis: any;
  selectedExamId: string;
  exams: any[];
  onSelectExam: (id: string) => void;
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  onReload: () => Promise<void>;
  onPrint: (payload: Record<string, any>) => Promise<void>;
}) {
  const [subView, setSubView] = useState<'question_wise' | 'student_performance' | 'attainment'>('question_wise');
  const [learnerFilter, setLearnerFilter] = useState<'all' | 'slow' | 'advanced'>('all');
  const [scoreOutOfInput, setScoreOutOfInput] = useState('20');
  const [draftScores, setDraftScores] = useState<Record<string, string>>({});
  const [draftTotals, setDraftTotals] = useState<Record<string, string>>({});
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  // Import CSV Drawer (Question Scores OR CCE Mark Sheet)
  const [importMode, setImportMode] = useState<'question_scores' | 'cce_mark_sheet' | null>(null);
  const [importCsvText, setImportCsvText] = useState('');
  const [importResult, setImportResult] = useState<any>(null);

  const questions = analysis?.questions || [];
  const students = (analysis?.students || []).filter((s: any) => {
    if (learnerFilter === 'slow') return s.learner_category === 'slow';
    if (learnerFilter === 'advanced') return s.learner_category === 'advanced' || s.learner_category === 'exemplary';
    return true;
  });

  const handleSaveStudentQuestionRow = async (stu: any, nextStatus?: 'absent' | 'graded') => {
    if (!analysis?.exam?.id) return;
    const status = nextStatus || (stu.status === 'absent' ? 'absent' : 'graded');
    const scores = questions.map((q: any) => {
      const key = `${stu.student_id}:${q.question_id}`;
      const val = draftScores[key] !== undefined ? draftScores[key] : stu.question_scores?.[q.question_id];
      return {
        question_id: q.question_id,
        marks: val === '' || val === null || val === undefined ? null : val,
      };
    });
    await apiAction(
      '/api/v1/result-analysis/question-scores',
      'POST',
      {
        exam_id: analysis.exam.id,
        student_id: stu.student_id,
        status,
        scores,
      },
      `Saved question-wise scores for ${stu.student_name}.`
    );
    await onReload();
  };

  return (
    <div data-testid="ra-question-wise-panel" className="space-y-5">
      {/* Top Toolbar */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-semibold text-[#22272B]">Exam module:</label>
            <select
              aria-label="Select exam for question-wise analysis"
              value={selectedExamId}
              onChange={(e) => onSelectExam(e.target.value)}
              className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs font-medium text-[#22272B]"
            >
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.course_code} — {ex.name} ({ex.max_marks}M)
                </option>
              ))}
            </select>
            {analysis?.exam?.last_marks_update_at_ist && (
              <Badge variant="info">Last marks updated: {analysis.exam.last_marks_update_at_ist}</Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={subView === 'question_wise' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setSubView('question_wise')}
            >
              Question-wise analysis
            </Button>
            <Button
              variant={subView === 'student_performance' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setSubView('student_performance')}
            >
              Students performance & slow/advanced
            </Button>
            <Button
              variant={subView === 'attainment' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setSubView('attainment')}
            >
              Short & detailed CO attainment
            </Button>
          </div>
        </div>

        {/* Action buttons */}
        {analysis?.exam && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#D5DBD7]">
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                await apiAction(
                  '/api/v1/result-analysis/attainment/calculate',
                  'POST',
                  { offering_id: analysis.exam.offering_id, exam_id: analysis.exam.id },
                  'Calculated CO, PO & PSO attainment snapshots.'
                );
                await onReload();
              }}
            >
              Calculate attainment
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setImportMode('question_scores')}>
              Import CSV (student scores)
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setImportMode('cce_mark_sheet')}>
              Import CCE / mark sheet
            </Button>
            <a
              href={`/api/v1/result-analysis/question-scores/export?exam_id=${analysis.exam.id}`}
              className="inline-flex items-center rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#22272B]"
            >
              Export student scores CSV
            </a>
            <a
              href={`/api/v1/result-analysis/outcome-analysis/export?exam_id=${analysis.exam.id}&basis=question`}
              className="inline-flex items-center rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#22272B]"
            >
              Export outcome (question-based)
            </a>
            <a
              href={`/api/v1/result-analysis/outcome-analysis/export?exam_id=${analysis.exam.id}&basis=number`}
              className="inline-flex items-center rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#22272B]"
            >
              Export outcome (number-based)
            </a>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onPrint({ print_type: 'mark_sheet', exam_id: analysis.exam.id })}
            >
              Print mark sheet PDF
            </Button>
            <Button variant="quiet" size="sm" onClick={() => setConfirmClearOpen(true)}>
              Clear scores
            </Button>
          </div>
        )}
      </section>

      {/* Sub-view 1: Question-wise Matrix */}
      {subView === 'question_wise' && analysis && (
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-[#22272B]">
            Question-wise marks entry & accuracy matrix ({students.length} students × {questions.length} questions)
          </h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-left text-xs font-semibold text-[#5D676E]">
                <tr>
                  <th className="px-2.5 py-2">Roll / ERP ID</th>
                  <th className="px-2.5 py-2">Student</th>
                  <th className="px-2.5 py-2">Attendance</th>
                  {questions.map((q: any) => (
                    <th key={q.question_id} className="px-2.5 py-2">
                      Q{q.seq} ({q.max_marks}M)
                      <div className="text-[10px] font-normal text-[#1E3A5F]">{q.co_code}</div>
                    </th>
                  ))}
                  <th className="px-2.5 py-2">Total</th>
                  <th className="px-2.5 py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {students.map((stu: any) => (
                  <tr key={stu.student_id}>
                    <td className="px-2.5 py-2 font-mono text-xs">
                      {stu.roll_no || '-'} · {stu.erp_id}
                    </td>
                    <td className="px-2.5 py-2 font-medium text-[#22272B]">{stu.student_name}</td>
                    <td className="px-2.5 py-2">
                      <Badge variant={stu.status === 'absent' ? 'danger' : stu.status === 'graded' ? 'success' : 'neutral'}>
                        {stu.status}
                      </Badge>
                    </td>
                    {questions.map((q: any) => {
                      const key = `${stu.student_id}:${q.question_id}`;
                      const curVal =
                        draftScores[key] !== undefined ? draftScores[key] : stu.question_scores?.[q.question_id] ?? '';
                      return (
                        <td key={q.question_id} className="px-2 py-1.5">
                          <input
                            type="text"
                            aria-label={`Marks for ${stu.student_name} Q${q.seq}`}
                            disabled={stu.status === 'absent'}
                            value={curVal}
                            onChange={(e) => setDraftScores({ ...draftScores, [key]: e.target.value })}
                            className="w-14 rounded border border-[#D5DBD7] px-1.5 py-1 text-xs text-right disabled:bg-[#F4F6F3]"
                          />
                        </td>
                      );
                    })}
                    <td className="px-2.5 py-2 font-bold text-[#1E3A5F]">
                      {stu.status === 'absent' ? 'AB' : `${stu.total_marks ?? '0.00'} / ${analysis.exam.max_marks}`}
                    </td>
                    <td className="px-2.5 py-2">
                      <div className="flex gap-1">
                        <Button variant="primary" size="sm" onClick={() => handleSaveStudentQuestionRow(stu, 'graded')}>
                          Save
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            handleSaveStudentQuestionRow(stu, stu.status === 'absent' ? 'graded' : 'absent')
                          }
                        >
                          {stu.status === 'absent' ? 'Mark present' : 'Mark absent'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Sub-view 2: Student Performance & Slow/Advanced Learners */}
      {subView === 'student_performance' && analysis && (
        <section
          data-testid="ra-student-performance-panel"
          className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant={learnerFilter === 'all' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setLearnerFilter('all')}
              >
                All learners ({analysis.kpis.total_students})
              </Button>
              <Button
                variant={learnerFilter === 'slow' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setLearnerFilter('slow')}
              >
                Slow learners ({analysis.kpis.slow_learners_count})
              </Button>
              <Button
                variant={learnerFilter === 'advanced' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setLearnerFilter('advanced')}
              >
                Advanced learners ({analysis.kpis.advanced_learners_count})
              </Button>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <label className="font-semibold text-[#22272B]">Set score out of:</label>
              <input
                type="text"
                aria-label="Set score out of value"
                value={scoreOutOfInput}
                onChange={(e) => setScoreOutOfInput(e.target.value)}
                className="w-20 rounded border border-[#D5DBD7] px-2 py-1"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  const entries = (analysis.students || []).map((s: any) => ({
                    student_id: s.student_id,
                    status: s.status === 'absent' ? 'absent' : 'graded',
                    total_marks: draftTotals[s.student_id] !== undefined ? draftTotals[s.student_id] : s.total_marks,
                  }));
                  await apiAction(
                    '/api/v1/result-analysis/student-performance',
                    'POST',
                    {
                      exam_id: analysis.exam.id,
                      score_out_of: scoreOutOfInput,
                      publish: true,
                      entries,
                    },
                    'Updated student performance scores, scaled out-of value, and published.'
                  );
                  await onReload();
                }}
              >
                Save & publish performance
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-left text-xs font-semibold text-[#5D676E]">
                <tr>
                  <th className="px-3 py-2">Roll / ERP ID / PRN</th>
                  <th className="px-3 py-2">Student</th>
                  <th className="px-3 py-2">Raw Score ({analysis.exam.max_marks}M)</th>
                  <th className="px-3 py-2">Scaled Out Of ({analysis.exam.score_out_of})</th>
                  <th className="px-3 py-2">Percentage</th>
                  <th className="px-3 py-2">Slow / Advanced Classification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {students.map((stu: any) => (
                  <tr key={stu.student_id}>
                    <td className="px-3 py-2 text-xs font-mono">
                      {stu.roll_no} · {stu.erp_id} · {stu.prn}
                    </td>
                    <td className="px-3 py-2 font-medium">{stu.student_name}</td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        aria-label={`Exam score for ${stu.student_name}`}
                        disabled={stu.status === 'absent'}
                        value={draftTotals[stu.student_id] ?? stu.total_marks ?? ''}
                        onChange={(e) => setDraftTotals({ ...draftTotals, [stu.student_id]: e.target.value })}
                        className="w-20 rounded border border-[#D5DBD7] px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-3 py-2 font-semibold text-[#1E3A5F]">{stu.scaled_score ?? 'AB'}</td>
                    <td className="px-3 py-2">{stu.percentage}%</td>
                    <td className="px-3 py-2">
                      <Badge
                        variant={
                          stu.learner_category === 'slow'
                            ? 'danger'
                            : stu.learner_category === 'advanced'
                            ? 'success'
                            : 'info'
                        }
                      >
                        {stu.learner_level}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Sub-view 3: Short & Detailed CO Attainment Report + CO Final Attainment Percentage */}
      {subView === 'attainment' && analysis && (
        <section
          data-testid="ra-co-attainment-panel"
          className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-4"
        >
          <h3 className="text-sm font-bold text-[#1E3A5F]">
            Short attainment report & CO final attainment percentage (Target threshold ≥ {analysis.kpis.target_threshold_pct}%)
          </h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-left text-xs font-semibold text-[#5D676E]">
                <tr>
                  <th className="px-3 py-2">CO Code</th>
                  <th className="px-3 py-2">Statement</th>
                  <th className="px-3 py-2">Questions & Marks</th>
                  <th className="px-3 py-2">Students ≥ Target</th>
                  <th className="px-3 py-2">Direct Attainment %</th>
                  <th className="px-3 py-2">CO Final Attainment %</th>
                  <th className="px-3 py-2">Level</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(analysis.short_attainment_report || []).map((co: any) => (
                  <tr key={co.co_code}>
                    <td className="px-3 py-2 font-bold text-[#1E3A5F]">{co.co_code}</td>
                    <td className="px-3 py-2 text-xs">{co.co_statement || 'Mapped Course Outcome'}</td>
                    <td className="px-3 py-2">
                      {co.question_count} Qs · {co.total_co_marks} M
                    </td>
                    <td className="px-3 py-2">
                      {co.students_meeting_target} / {co.evaluated_students}
                    </td>
                    <td className="px-3 py-2">{co.direct_attainment_pct}%</td>
                    <td className="px-3 py-2 font-bold text-[#1F7A4D]">{co.co_final_attainment_pct}%</td>
                    <td className="px-3 py-2">
                      <Badge variant={co.attainment_level >= 2 ? 'success' : 'attention'}>
                        Level {co.attainment_level}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h4 className="text-sm font-bold text-[#22272B] pt-2">Detailed question-by-question attainment breakdown</h4>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#D5DBD7] text-xs">
              <thead className="bg-[#F4F6F3] text-left font-semibold text-[#5D676E]">
                <tr>
                  <th className="px-3 py-2">Question</th>
                  <th className="px-3 py-2">CO / Bloom</th>
                  <th className="px-3 py-2">Max Marks</th>
                  <th className="px-3 py-2">Average Marks</th>
                  <th className="px-3 py-2">Above Target</th>
                  <th className="px-3 py-2">Attainment %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {questions.map((q: any) => (
                  <tr key={q.question_id}>
                    <td className="px-3 py-2">
                      Q{q.seq}: {q.body}
                    </td>
                    <td className="px-3 py-2">
                      {q.co_code} · L{q.bloom_level || 2}
                    </td>
                    <td className="px-3 py-2">{q.max_marks}</td>
                    <td className="px-3 py-2">{q.average_marks}</td>
                    <td className="px-3 py-2">
                      {q.students_above_target} / {q.attempted_students}
                    </td>
                    <td className="px-3 py-2 font-semibold">{q.attainment_percentage}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Import Scores / CCE Mark Sheet SideSheet */}
      <SideSheet
        isOpen={Boolean(importMode)}
        onClose={() => {
          setImportMode(null);
          setImportResult(null);
        }}
        title={
          importMode === 'question_scores'
            ? 'Import question-wise student scores CSV (validates max marks per question)'
            : 'Import mark sheet / CCE Excel-CSV marks'
        }
      >
        <div className="space-y-3 text-xs">
          <a
            href={
              importMode === 'question_scores'
                ? `/api/v1/result-analysis/question-scores/import/template?exam_id=${selectedExamId}`
                : '/api/v1/result-analysis/mark-sheet/import/template'
            }
            className="inline-block font-semibold text-[#1E3A5F] underline"
          >
            Download CSV template
          </a>
          <textarea
            rows={7}
            placeholder="Paste CSV rows..."
            value={importCsvText}
            onChange={(e) => setImportCsvText(e.target.value)}
            className="w-full rounded border border-[#D5DBD7] p-2 font-mono text-xs"
          />
          <Button
            variant="primary"
            onClick={async () => {
              if (!analysis?.exam?.id || !importCsvText.trim()) return;
              const url =
                importMode === 'question_scores'
                  ? '/api/v1/result-analysis/question-scores/import'
                  : '/api/v1/result-analysis/mark-sheet/import';
              const res = await apiAction(
                url,
                'POST',
                { exam_id: analysis.exam.id, offering_id: analysis.exam.offering_id, csv: importCsvText },
                'Processed marks import.'
              );
              setImportResult(res);
              await onReload();
            }}
          >
            Validate & import marks
          </Button>
          {importResult && (
            <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 space-y-1.5">
              <div className="font-semibold">
                Status: {importResult.status} — OK rows: {importResult.ok_rows} / {importResult.total_rows} · Errors:{' '}
                {importResult.error_rows}
              </div>
              {(importResult.errors || []).map((err: any, idx: number) => (
                <div key={idx} className="text-[#B42318]">
                  Row {err.row} ({err.field}): {err.message}
                </div>
              ))}
            </div>
          )}
        </div>
      </SideSheet>

      {/* Clear Scores Confirmation Dialog */}
      <Dialog
        isOpen={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        title="Clear exam scores"
        description="Clear all entered student question scores and attempt marks for this internal exam?"
        confirmLabel="Confirm clear scores"
        onConfirm={async () => {
          if (!analysis?.exam?.id) return;
          await apiAction(
            '/api/v1/result-analysis/question-scores/clear',
            'POST',
            { exam_id: analysis.exam.id },
            'Cleared exam scores.'
          );
          setConfirmClearOpen(false);
          await onReload();
        }}
      />
    </div>
  );
}
