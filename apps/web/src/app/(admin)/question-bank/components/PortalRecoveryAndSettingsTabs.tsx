'use client';

import React, { useState } from 'react';
import { Badge, Button, EmptyState } from '@campus-erp/ui';

interface PaperSetsTabProps {
  overview: any;
  paperSets: any[];
  paperQuestions: any[];
  selectedSetDetail: any;
  questions: any[];
  onSelectSet: (setId: string) => Promise<void>;
  onCreateExamPaper: (payload: any) => Promise<void>;
  onPublishExamPaper: (paperId: string) => Promise<void>;
  onCreatePaperSet: (payload: any) => Promise<void>;
  onDeletePaperSet: (setId: string) => Promise<void>;
  onAddQuestionToSet: (payload: any) => Promise<void>;
  onRemoveQuestionFromSet: (setId: string, questionId: string) => Promise<void>;
  onExportSetsCsv: () => Promise<void>;
  onExportPaperQuestionsCsv: () => Promise<void>;
  onOpenImport: (entity: 'paper_sets' | 'paper_questions') => void;
  onPrintSet: (setId: string, includeAnswerKey: boolean) => Promise<void>;
}

export function PaperSetsAndBlueprintTab({
  overview,
  paperSets,
  selectedSetDetail,
  questions,
  onSelectSet,
  onCreateExamPaper,
  onPublishExamPaper,
  onCreatePaperSet,
  onDeletePaperSet,
  onAddQuestionToSet,
  onRemoveQuestionFromSet,
  onExportSetsCsv,
  onExportPaperQuestionsCsv,
  onOpenImport,
  onPrintSet,
}: PaperSetsTabProps) {
  const offerings = overview?.lookups?.offerings || [];
  const examPapers = overview?.lookups?.exam_papers || [];

  const [newExamOfferingId, setNewExamOfferingId] = useState(offerings[0]?.id || '');
  const [newExamName, setNewExamName] = useState('');
  const [newExamCategory, setNewExamCategory] = useState('internal');
  const [newExamMode, setNewExamMode] = useState('offline');
  const [newExamMaxMarks, setNewExamMaxMarks] = useState('20.00');
  const [newExamDuration, setNewExamDuration] = useState('90');

  const [setPaperId, setSetPaperId] = useState(examPapers[0]?.id || '');
  const [setLabel, setSetLabel] = useState('B');
  const [sourceSetId, setSourceSetId] = useState('');
  const [shuffleSource, setShuffleSource] = useState(true);

  const [addQuestionId, setAddQuestionId] = useState('');
  const [addMarks, setAddMarks] = useState('');
  const [addSeq, setAddSeq] = useState('');

  const activePaperId = setPaperId || examPapers[0]?.id || '';
  const activeOfferingId = newExamOfferingId || offerings[0]?.id || '';
  const activeQuestions = (questions || []).filter((q: any) => q.is_active);

  return (
    <div data-testid="question-bank-paper-sets-panel" className="mt-5 space-y-6">
      {/* Top Action Cards: Create Exam Paper Container & Create / Clone Paper Set */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
          <h3 className="text-base font-semibold text-[#22272B]">Create examination paper container</h3>
          <p className="mt-0.5 text-xs text-[#5D676E]">
            Create a draft internal test, quiz, or end-semester paper container before assembling sets A, B, and C.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#5D676E]">Course offering</label>
              <select
                aria-label="Exam paper course offering"
                value={activeOfferingId}
                onChange={(e) => setNewExamOfferingId(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
              >
                {offerings.map((o: any) => (
                  <option key={o.id} value={o.id}>
                    {o.course_code} — {o.term_name} ({o.academic_year_label})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5D676E]">Paper title</label>
              <input
                type="text"
                placeholder="e.g. Unit Test 2 (CIA-2)"
                value={newExamName}
                onChange={(e) => setNewExamName(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5D676E]">Category & mode</label>
              <div className="mt-1 flex gap-2">
                <select
                  aria-label="Exam category"
                  value={newExamCategory}
                  onChange={(e) => setNewExamCategory(e.target.value)}
                  className="w-1/2 rounded-md border border-[#D5DBD7] px-2 py-1.5 text-sm"
                >
                  <option value="internal">Internal</option>
                  <option value="quiz">Quiz</option>
                  <option value="end_term">End term</option>
                  <option value="practical">Practical</option>
                </select>
                <select
                  aria-label="Exam mode"
                  value={newExamMode}
                  onChange={(e) => setNewExamMode(e.target.value)}
                  className="w-1/2 rounded-md border border-[#D5DBD7] px-2 py-1.5 text-sm"
                >
                  <option value="offline">Offline</option>
                  <option value="online">Online</option>
                </select>
              </div>
            </div>
            <div className="flex gap-2">
              <div className="w-1/2">
                <label className="block text-xs font-medium text-[#5D676E]">Max marks</label>
                <input
                  type="text"
                  value={newExamMaxMarks}
                  onChange={(e) => setNewExamMaxMarks(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
                />
              </div>
              <div className="w-1/2">
                <label className="block text-xs font-medium text-[#5D676E]">Duration (min)</label>
                <input
                  type="number"
                  value={newExamDuration}
                  onChange={(e) => setNewExamDuration(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Button
              variant="primary"
              size="sm"
              disabled={!activeOfferingId || !newExamName.trim()}
              onClick={async () => {
                await onCreateExamPaper({
                  offering_id: activeOfferingId,
                  exam_name: newExamName.trim(),
                  category: newExamCategory,
                  mode: newExamMode,
                  max_marks: newExamMaxMarks,
                  duration_min: Number(newExamDuration) || 90,
                });
                setNewExamName('');
              }}
            >
              Create draft paper
            </Button>
          </div>
        </section>

        <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
          <h3 className="text-base font-semibold text-[#22272B]">Create or clone paper set</h3>
          <p className="mt-0.5 text-xs text-[#5D676E]">
            Add Set A, B, or C to a draft paper, or clone and shuffle questions from an existing set.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#5D676E]">Target draft paper</label>
              <select
                aria-label="Target exam paper"
                value={activePaperId}
                onChange={(e) => setSetPaperId(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
              >
                {examPapers.map((ep: any) => (
                  <option key={ep.id} value={ep.id}>
                    {ep.course_code} — {ep.exam_name} [{ep.exam_status}]
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5D676E]">Set label</label>
              <input
                type="text"
                placeholder="A, B, C..."
                value={setLabel}
                onChange={(e) => setSetLabel(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5D676E]">Copy questions from set (optional)</label>
              <select
                aria-label="Clone from existing set"
                value={sourceSetId}
                onChange={(e) => setSourceSetId(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
              >
                <option value="">Empty set (pick manually)</option>
                {paperSets.map((ps: any) => (
                  <option key={ps.id} value={ps.id}>
                    Set {ps.label} — {ps.exam_name} ({ps.question_count} Qs)
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 text-xs text-[#22272B]">
                <input
                  type="checkbox"
                  checked={shuffleSource}
                  onChange={(e) => setShuffleSource(e.target.checked)}
                />
                Shuffle copied question order
              </label>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => onOpenImport('paper_sets')}>
              Import sets CSV
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!activePaperId || !setLabel.trim()}
              onClick={() =>
                onCreatePaperSet({
                  paper_id: activePaperId,
                  label: setLabel.trim(),
                  source_set_id: sourceSetId || undefined,
                  shuffle_from_source: shuffleSource,
                })
              }
            >
              Create paper set
            </Button>
          </div>
        </section>
      </div>

      {/* Paper Sets Table */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] bg-[#F4F6F3] px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-[#22272B]">Paper sets ({paperSets.length})</h3>
            <p className="text-xs text-[#5D676E]">
              Select any set to inspect its OBE CO/Bloom blueprint, assemble questions, or print PDF.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => onOpenImport('paper_questions')}>
              Import set questions CSV
            </Button>
            <Button variant="secondary" size="sm" onClick={onExportSetsCsv}>
              Export sets CSV
            </Button>
            <Button variant="secondary" size="sm" onClick={onExportPaperQuestionsCsv}>
              Export paper questions CSV
            </Button>
          </div>
        </div>

        {paperSets.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No paper sets created yet"
              description="Create a draft examination paper above and add Set A to start assembling questions."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px] leading-[18px]">
              <thead className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[11px] font-semibold uppercase text-[#5D676E]">
                <tr>
                  <th className="px-4 py-2.5">Set</th>
                  <th className="px-4 py-2.5">Course</th>
                  <th className="px-4 py-2.5">Examination paper</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Questions</th>
                  <th className="px-4 py-2.5">Marks (Allocated / Max)</th>
                  <th className="px-4 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {paperSets.map((ps: any) => {
                  const isSelected = selectedSetDetail?.id === ps.id;
                  return (
                    <tr
                      key={ps.id}
                      className={isSelected ? 'bg-[#FBF1DA]/60' : 'hover:bg-[#F4F6F3]/60'}
                    >
                      <td className="px-4 py-2.5 font-semibold text-[#22272B]">Set {ps.label}</td>
                      <td className="px-4 py-2.5">
                        <span className="font-medium text-[#1E3A5F]">{ps.course_code}</span>
                        <div className="text-xs text-[#5D676E]">{ps.term_name}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-[#22272B]">{ps.exam_name}</div>
                        <div className="text-xs text-[#5D676E]">
                          {ps.exam_category} · {ps.exam_mode} · {ps.duration_min || 90} min
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant={ps.exam_status === 'published' ? 'success' : 'attention'}>
                          {ps.exam_status}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5">{ps.question_count}</td>
                      <td className="px-4 py-2.5 font-medium">
                        {ps.allocated_marks} / {ps.max_marks}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          <Button variant="secondary" size="sm" onClick={() => onSelectSet(ps.id)}>
                            {isSelected ? 'Inspecting' : 'Inspect & assemble'}
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => onPrintSet(ps.id, false)}>
                            Print paper
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => onPrintSet(ps.id, true)}>
                            Print answer key
                          </Button>
                          {ps.exam_status !== 'published' && (
                            <>
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => onPublishExamPaper(ps.paper_id)}
                              >
                                Publish paper
                              </Button>
                              <Button variant="danger" size="sm" onClick={() => onDeletePaperSet(ps.id)}>
                                Delete set
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Selected Set Blueprint & Question Assembly Inspector */}
      {selectedSetDetail && (
        <section className="rounded-lg border border-[#1E3A5F]/30 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DBD7] pb-3">
            <div>
              <h4 className="text-base font-semibold text-[#22272B]">
                {selectedSetDetail.course_code} — {selectedSetDetail.exam_name} · Set {selectedSetDetail.label}
              </h4>
              <p className="text-xs text-[#5D676E]">
                Allocated marks: <strong>{selectedSetDetail.allocated_marks}</strong> / {selectedSetDetail.max_marks} ·{' '}
                {selectedSetDetail.is_published
                  ? 'Published paper — questions in this paper are locked against hard-deletion.'
                  : 'Draft paper — add, reorder, or remove questions before publishing.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(selectedSetDetail.co_marks_breakdown || []).map((c: any) => (
                <Badge key={c.co_code} variant="info">
                  {c.co_code}: {c.marks}M
                </Badge>
              ))}
              {(selectedSetDetail.bloom_marks_breakdown || []).map((b: any) => (
                <Badge key={b.bloom_label} variant="neutral">
                  {b.bloom_label}: {b.marks}M
                </Badge>
              ))}
            </div>
          </div>

          {!selectedSetDetail.is_published && (
            <div className="mt-3 flex flex-wrap items-end gap-2 rounded-md bg-[#F4F6F3] p-3">
              <div className="min-w-[240px] flex-1">
                <label className="block text-xs font-medium text-[#5D676E]">Add active question from bank</label>
                <select
                  aria-label="Select question to add to paper set"
                  value={addQuestionId}
                  onChange={(e) => setAddQuestionId(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="">Choose an active question...</option>
                  {activeQuestions.map((q: any) => (
                    <option key={q.id} value={q.id}>
                      [{q.course_code} · {q.qtype} · {q.co_code || 'No CO'} · {q.default_marks}M] {q.body.slice(0, 85)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-24">
                <label className="block text-xs font-medium text-[#5D676E]">Seq #</label>
                <input
                  type="number"
                  placeholder="Auto"
                  value={addSeq}
                  onChange={(e) => setAddSeq(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D5DBD7] bg-white px-2 py-1.5 text-sm"
                />
              </div>
              <div className="w-28">
                <label className="block text-xs font-medium text-[#5D676E]">Marks</label>
                <input
                  type="text"
                  placeholder="Default"
                  value={addMarks}
                  onChange={(e) => setAddMarks(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D5DBD7] bg-white px-2 py-1.5 text-sm"
                />
              </div>
              <Button
                variant="primary"
                size="sm"
                disabled={!addQuestionId}
                onClick={async () => {
                  await onAddQuestionToSet({
                    set_id: selectedSetDetail.id,
                    question_id: addQuestionId,
                    seq: addSeq ? Number(addSeq) : undefined,
                    marks: addMarks || undefined,
                  });
                  setAddQuestionId('');
                  setAddSeq('');
                  setAddMarks('');
                }}
              >
                Add to set
              </Button>
            </div>
          )}

          <div className="mt-3 space-y-2">
            {(selectedSetDetail.questions || []).length === 0 ? (
              <p className="py-4 text-center text-sm text-[#5D676E]">
                No questions assigned to this set yet. Pick an active question above to add it.
              </p>
            ) : (
              (selectedSetDetail.questions || []).map((pq: any) => (
                <div
                  key={pq.question_id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-[#D5DBD7] p-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#1E3A5F]">Q{pq.seq}.</span>
                      <Badge variant="neutral">{pq.qtype}</Badge>
                      {pq.co_code && <Badge variant="info">{pq.co_code}</Badge>}
                      {pq.bloom_label && <Badge variant="attention">{pq.bloom_label}</Badge>}
                      {pq.pi_code && <Badge variant="neutral">PI {pq.pi_code}</Badge>}
                      <span className="text-xs font-semibold text-[#22272B]">{pq.marks} marks</span>
                    </div>
                    <p className="text-sm text-[#22272B]">{pq.body}</p>
                    {pq.image_file_name && (
                      <p className="text-xs text-[#5D676E]">
                        Diagram: {pq.image_file_name} ({pq.image_px?.width || 360}×{pq.image_px?.height || 220} px)
                      </p>
                    )}
                  </div>
                  {!selectedSetDetail.is_published && (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => onRemoveQuestionFromSet(selectedSetDetail.id, pq.question_id)}
                    >
                      Remove from set
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}

interface LoginUrlTabProps {
  loginUrlData: any;
  onSavePortalSettings: (payload: any) => Promise<void>;
  onPrintAccessSheet: () => Promise<void>;
  onCopyText: (label: string, value: string) => void;
}

export function InstituteLoginUrlTab({
  loginUrlData,
  onSavePortalSettings,
  onPrintAccessSheet,
  onCopyText,
}: LoginUrlTabProps) {
  const ps = loginUrlData?.portal_settings || {};
  const [bannerTitle, setBannerTitle] = useState(ps.login_banner_title || '');
  const [instructions, setInstructions] = useState(ps.login_instructions || '');
  const [setterNotice, setSetterNotice] = useState(ps.paper_setter_notice || '');
  const [supportEmail, setSupportEmail] = useState(ps.support_email || '');
  const [supportPhone, setSupportPhone] = useState(ps.support_phone || '');
  const [showMobileCode, setShowMobileCode] = useState(ps.show_mobile_institution_code !== false);

  const urls = loginUrlData?.urls || {};
  const summary = loginUrlData?.bank_summary || {};
  const readiness = loginUrlData?.course_readiness || [];

  return (
    <div data-testid="question-bank-login-url-panel" className="mt-5 space-y-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase text-[#5D676E]">Institute login URL</div>
          <div className="mt-1 break-all text-sm font-semibold text-[#1E3A5F]">
            {urls.institute_login_url || '—'}
          </div>
          <p className="mt-1 text-xs text-[#5D676E]">
            Official tenant sign-in endpoint resolved from hostname{' '}
            <strong>{loginUrlData?.primary_hostname || 'localhost'}</strong>.
          </p>
          <div className="mt-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onCopyText('Institute login URL', urls.institute_login_url || '')}
            >
              Copy login URL
            </Button>
          </div>
        </div>

        <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase text-[#5D676E]">Question bank faculty URL</div>
          <div className="mt-1 break-all text-sm font-semibold text-[#1E3A5F]">
            {urls.question_bank_portal_url || '—'}
          </div>
          <p className="mt-1 text-xs text-[#5D676E]">
            Direct portal link for paper setters, internal exam coordinators, and COE moderators.
          </p>
          <div className="mt-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onCopyText('Question bank portal URL', urls.question_bank_portal_url || '')}
            >
              Copy portal URL
            </Button>
          </div>
        </div>

        <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase text-[#5D676E]">Mobile college code & recovery URL</div>
          <div className="mt-1 text-base font-bold text-[#22272B]">
            Code: {loginUrlData?.mobile_institution_code || '—'}
          </div>
          <div className="mt-1 break-all text-xs text-[#5D676E]">{urls.forgot_password_portal_url}</div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={onPrintAccessSheet}>
              Print access sheet PDF
            </Button>
          </div>
        </div>
      </div>

      {/* Question Bank Readiness across question, paper_set, paper_question */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
          <div>
            <h3 className="text-base font-semibold text-[#22272B]">
              Portal readiness across questions, paper sets & paper questions
            </h3>
            <p className="text-xs text-[#5D676E]">
              Active questions: <strong>{summary.active_questions ?? 0}</strong> · Courses covered:{' '}
              <strong>{summary.courses_covered ?? 0}</strong> · Paper sets:{' '}
              <strong>{summary.total_paper_sets ?? 0}</strong> ({summary.published_paper_sets ?? 0} published) · Mapped
              paper questions: <strong>{summary.total_paper_questions ?? 0}</strong>
            </p>
          </div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-[13px] leading-[18px]">
            <thead className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[11px] font-semibold uppercase text-[#5D676E]">
              <tr>
                <th className="px-3 py-2">Course</th>
                <th className="px-3 py-2">Department</th>
                <th className="px-3 py-2">Active questions</th>
                <th className="px-3 py-2">Paper sets</th>
                <th className="px-3 py-2">Paper questions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {readiness.map((c: any) => (
                <tr key={c.course_id}>
                  <td className="px-3 py-2 font-medium text-[#22272B]">
                    {c.course_code} — {c.course_title}
                  </td>
                  <td className="px-3 py-2">{c.department_code}</td>
                  <td className="px-3 py-2">{c.active_questions}</td>
                  <td className="px-3 py-2">{c.paper_sets_count}</td>
                  <td className="px-3 py-2">{c.paper_questions_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Editable Portal Instructions */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
        <h3 className="text-base font-semibold text-[#22272B]">Configure login portal guidance & paper-setter notice</h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#5D676E]">Portal banner title</label>
            <input
              type="text"
              value={bannerTitle}
              onChange={(e) => setBannerTitle(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
            />
          </div>
          <div className="flex gap-2">
            <div className="w-1/2">
              <label className="block text-xs font-medium text-[#5D676E]">Support email</label>
              <input
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
              />
            </div>
            <div className="w-1/2">
              <label className="block text-xs font-medium text-[#5D676E]">Support phone</label>
              <input
                type="text"
                value={supportPhone}
                onChange={(e) => setSupportPhone(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5D676E]">Institute login instructions</label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5D676E]">Paper-setter OBE tagging notice</label>
            <textarea
              rows={2}
              value={setterNotice}
              onChange={(e) => setSetterNotice(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs text-[#22272B]">
            <input
              type="checkbox"
              checked={showMobileCode}
              onChange={(e) => setShowMobileCode(e.target.checked)}
            />
            Show mobile app college code on access sheet
          </label>
          <Button
            variant="primary"
            size="sm"
            onClick={() =>
              onSavePortalSettings({
                login_banner_title: bannerTitle,
                login_instructions: instructions,
                paper_setter_notice: setterNotice,
                support_email: supportEmail,
                support_phone: supportPhone,
                show_mobile_institution_code: showMobileCode,
              })
            }
          >
            Save login portal guidance
          </Button>
        </div>
      </section>
    </div>
  );
}

interface ForgotPasswordTabProps {
  forgotData: any;
  onInitiateOtp: (payload: { identifier: string; channel: 'email' | 'sms' }) => Promise<any>;
  onResetPassword: (payload: {
    challenge_id: string;
    identifier: string;
    otp: string;
    new_password: string;
  }) => Promise<void>;
  onUpdatePolicy: (payload: any) => Promise<void>;
}

export function ForgotPasswordTab({
  forgotData,
  onInitiateOtp,
  onResetPassword,
  onUpdatePolicy,
}: ForgotPasswordTabProps) {
  const pol = forgotData?.policy || {};
  const setters = forgotData?.paper_setters || [];
  const challenges = forgotData?.recent_challenges || [];

  const [identifier, setIdentifier] = useState('');
  const [channel, setChannel] = useState<'email' | 'sms'>('email');
  const [activeChallenge, setActiveChallenge] = useState<any>(null);
  const [otpInput, setOtpInput] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [expiryMinutes, setExpiryMinutes] = useState(String(pol.otp_expiry_minutes ?? 15));
  const [maxAttempts, setMaxAttempts] = useState(String(pol.max_attempts ?? 5));
  const [revokeSessions, setRevokeSessions] = useState(pol.revoke_active_sessions_on_reset !== false);

  return (
    <div data-testid="question-bank-forgot-password-panel" className="mt-5 space-y-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Step 1 & 2 OTP Password Recovery Card */}
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
          <h3 className="text-base font-semibold text-[#22272B]">Forgot password & paper-setter account recovery</h3>
          <p className="mt-0.5 text-xs text-[#5D676E]">
            Issue a time-bound OTP challenge and reset credentials while revoking stale browser sessions.
          </p>

          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#5D676E]">
                Email, username, mobile, or employee code
              </label>
              <input
                type="text"
                placeholder="e.g. faculty1@demo-auto.localhost"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5D676E]">Delivery channel</label>
              <select
                aria-label="OTP delivery channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value as 'email' | 'sms')}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
              >
                <option value="email">Email OTP</option>
                <option value="sms">SMS OTP</option>
              </select>
            </div>
          </div>

          <div className="mt-3 flex justify-end">
            <Button
              variant="primary"
              size="sm"
              disabled={!identifier.trim()}
              onClick={async () => {
                const res = await onInitiateOtp({ identifier: identifier.trim(), channel });
                setActiveChallenge(res);
                if (res?.dev_otp) setOtpInput(res.dev_otp);
              }}
            >
              Send recovery OTP
            </Button>
          </div>

          {activeChallenge && (
            <div className="mt-4 rounded-md border border-[#1E3A5F]/30 bg-[#E6ECF3]/60 p-3">
              <div className="text-xs text-[#22272B]">
                Challenge <strong>#{activeChallenge.challenge_id}</strong> sent to{' '}
                <strong>{activeChallenge.target_masked}</strong> (expires {activeChallenge.expires_at_ist}).
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#5D676E]">6-digit OTP code</label>
                  <input
                    type="text"
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5D676E]">New password (min 8 chars)</label>
                  <input
                    type="password"
                    placeholder="Enter new password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
              <div className="mt-3 flex justify-end">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!otpInput.trim() || newPassword.length < 8}
                  onClick={async () => {
                    await onResetPassword({
                      challenge_id: activeChallenge.challenge_id,
                      identifier: identifier.trim(),
                      otp: otpInput.trim(),
                      new_password: newPassword,
                    });
                    setActiveChallenge(null);
                    setOtpInput('');
                    setNewPassword('');
                  }}
                >
                  Verify OTP & reset password
                </Button>
              </div>
            </div>
          )}
        </section>

        {/* OTP Policy Configuration Card */}
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
          <h3 className="text-base font-semibold text-[#22272B]">Password recovery security policy</h3>
          <p className="mt-0.5 text-xs text-[#5D676E]">
            Protect confidential question banks and unpublished examination sets during credential resets.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#5D676E]">OTP validity (minutes)</label>
              <input
                type="number"
                value={expiryMinutes}
                onChange={(e) => setExpiryMinutes(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5D676E]">Max verification attempts</label>
              <input
                type="number"
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
              />
            </div>
          </div>
          <label className="mt-3 flex items-center gap-2 text-xs text-[#22272B]">
            <input
              type="checkbox"
              checked={revokeSessions}
              onChange={(e) => setRevokeSessions(e.target.checked)}
            />
            Immediately revoke all existing signed-in sessions after password reset
          </label>
          <div className="mt-4 flex justify-end">
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                onUpdatePolicy({
                  otp_expiry_minutes: Number(expiryMinutes) || 15,
                  max_attempts: Number(maxAttempts) || 5,
                  revoke_active_sessions_on_reset: revokeSessions,
                })
              }
            >
              Save recovery policy
            </Button>
          </div>
        </section>
      </div>

      {/* Paper Setters & Question Authors Table */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
        <h3 className="text-sm font-semibold text-[#22272B]">
          Question bank authors & paper setters ({setters.length})
        </h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-[13px] leading-[18px]">
            <thead className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[11px] font-semibold uppercase text-[#5D676E]">
              <tr>
                <th className="px-3 py-2">Faculty / Paper setter</th>
                <th className="px-3 py-2">Username / Email</th>
                <th className="px-3 py-2">Questions authored</th>
                <th className="px-3 py-2">Paper sets</th>
                <th className="px-3 py-2">Paper questions</th>
                <th className="px-3 py-2">Quick recovery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {setters.map((s: any) => (
                <tr key={s.user_id}>
                  <td className="px-3 py-2">
                    <div className="font-medium text-[#22272B]">{s.full_name}</div>
                    <div className="text-xs text-[#5D676E]">
                      {s.employee_code} · {s.designation}
                    </div>
                  </td>
                  <td className="px-3 py-2">{s.email || s.username}</td>
                  <td className="px-3 py-2 font-medium">{s.questions_authored}</td>
                  <td className="px-3 py-2">{s.paper_sets_contributed}</td>
                  <td className="px-3 py-2">{s.paper_questions_contributed}</td>
                  <td className="px-3 py-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setIdentifier(s.email || s.username)}
                    >
                      Select for OTP reset
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent OTP Challenges Log */}
      {challenges.length > 0 && (
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
          <h3 className="text-sm font-semibold text-[#22272B]">Recent password reset OTP challenges</h3>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-[13px] leading-[18px]">
              <thead className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[11px] font-semibold uppercase text-[#5D676E]">
                <tr>
                  <th className="px-3 py-2">Challenge</th>
                  <th className="px-3 py-2">Masked target</th>
                  <th className="px-3 py-2">Attempts</th>
                  <th className="px-3 py-2">Expires (IST)</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {challenges.map((ch: any) => (
                  <tr key={ch.id}>
                    <td className="px-3 py-2">#{ch.id}</td>
                    <td className="px-3 py-2">{ch.target_masked}</td>
                    <td className="px-3 py-2">{ch.attempts}</td>
                    <td className="px-3 py-2">{ch.expires_at_ist}</td>
                    <td className="px-3 py-2">
                      <Badge
                        variant={
                          ch.status === 'verified' ? 'success' : ch.status === 'expired' ? 'danger' : 'attention'
                        }
                      >
                        {ch.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

interface SettingsTabProps {
  settingsBundle: any;
  onSaveSettings: (payload: any) => Promise<void>;
  onSaveTemplate: (payload: any) => Promise<void>;
  onPrintRegister: () => Promise<void>;
}

export function QuestionBankSettingsTab({
  settingsBundle,
  onSaveSettings,
  onSaveTemplate,
  onPrintRegister,
}: SettingsTabProps) {
  const gen = settingsBundle?.general_settings || {};
  const templates = settingsBundle?.templates || [];
  const primaryTmpl = templates[0] || {};

  const [defaultMarks, setDefaultMarks] = useState(gen.default_marks || '2.00');
  const [requireCo, setRequireCo] = useState(Boolean(gen.require_co_tag));
  const [requireBloom, setRequireBloom] = useState(Boolean(gen.require_bloom_level));
  const [imgWidth, setImgWidth] = useState(String(gen.default_image_width_px ?? 360));
  const [imgHeight, setImgHeight] = useState(String(gen.default_image_height_px ?? 220));

  const [tmplId, setTmplId] = useState(primaryTmpl.id || '');
  const [tmplName, setTmplName] = useState(
    primaryTmpl.name || 'Official Examination Question Paper & OBE Blueprint'
  );
  const [tmplOrientation, setTmplOrientation] = useState<'portrait' | 'landscape'>(
    primaryTmpl.orientation || 'portrait'
  );
  const [headerHtml, setHeaderHtml] = useState(primaryTmpl.layout?.header_html || '');
  const [bodyHtml, setBodyHtml] = useState(primaryTmpl.body_html || '');
  const [footerHtml, setFooterHtml] = useState(primaryTmpl.layout?.footer_html || '');

  return (
    <div data-testid="question-bank-settings-panel" className="mt-5 space-y-6">
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
        <h3 className="text-base font-semibold text-[#22272B]">Question bank general configuration</h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-[#5D676E]">Default marks per question</label>
            <input
              type="text"
              value={defaultMarks}
              onChange={(e) => setDefaultMarks(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5D676E]">Default diagram width (px)</label>
            <input
              type="number"
              value={imgWidth}
              onChange={(e) => setImgWidth(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5D676E]">Default diagram height (px)</label>
            <input
              type="number"
              value={imgHeight}
              onChange={(e) => setImgHeight(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-xs text-[#22272B]">
            <input type="checkbox" checked={requireCo} onChange={(e) => setRequireCo(e.target.checked)} />
            Recommend Course Outcome (CO) tag on every new question
          </label>
          <label className="flex items-center gap-2 text-xs text-[#22272B]">
            <input type="checkbox" checked={requireBloom} onChange={(e) => setRequireBloom(e.target.checked)} />
            Recommend Bloom Taxonomy level (L1–L6) on every new question
          </label>
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            variant="primary"
            size="sm"
            onClick={() =>
              onSaveSettings({
                default_marks: defaultMarks,
                require_co_tag: requireCo,
                require_bloom_level: requireBloom,
                default_image_width_px: Number(imgWidth) || 360,
                default_image_height_px: Number(imgHeight) || 220,
              })
            }
          >
            Save general settings
          </Button>
        </div>
      </section>

      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#22272B]">
              Editable question paper & register print template (document_template)
            </h3>
            <p className="text-xs text-[#5D676E]">
              Merge fields: {'{{institute_name}}'}, {'{{institute_code}}'}, {'{{paper_title}}'}, {'{{paper_meta}}'},{' '}
              {'{{blueprint_html}}'}, {'{{questions_html}}'}, {'{{printed_timestamp}}'}.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={onPrintRegister}>
            Print question register PDF
          </Button>
        </div>

        {templates.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {templates.map((t: any) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTmplId(t.id);
                  setTmplName(t.name);
                  setTmplOrientation(t.orientation || 'portrait');
                  setHeaderHtml(t.layout?.header_html || '');
                  setBodyHtml(t.body_html || '');
                  setFooterHtml(t.layout?.footer_html || '');
                }}
                className="flex items-center gap-1.5 rounded-md border border-[#D5DBD7] bg-[#F4F6F3] px-2.5 py-1 text-xs font-medium text-[#22272B] hover:bg-[#E6ECF3]"
              >
                <span>{t.name}</span>
                {t.is_default && <Badge variant="success">Default</Badge>}
              </button>
            ))}
          </div>
        )}

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#5D676E]">Template name</label>
            <input
              type="text"
              value={tmplName}
              onChange={(e) => setTmplName(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5D676E]">Page orientation</label>
            <select
              aria-label="Template orientation"
              value={tmplOrientation}
              onChange={(e) => setTmplOrientation(e.target.value as 'portrait' | 'landscape')}
              className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
            >
              <option value="portrait">Portrait (A4 Question Paper)</option>
              <option value="landscape">Landscape (A4 OBE Blueprint Register)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#5D676E]">Header HTML</label>
            <textarea
              rows={2}
              value={headerHtml}
              onChange={(e) => setHeaderHtml(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 font-mono text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#5D676E]">Body HTML</label>
            <textarea
              rows={3}
              value={bodyHtml}
              onChange={(e) => setBodyHtml(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 font-mono text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#5D676E]">Footer HTML</label>
            <textarea
              rows={2}
              value={footerHtml}
              onChange={(e) => setFooterHtml(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 font-mono text-xs"
            />
          </div>
        </div>

        <div className="mt-3 flex justify-end">
          <Button
            variant="primary"
            size="sm"
            onClick={async () => {
              const saved: any = await onSaveTemplate({
                id: tmplId || undefined,
                name: tmplName,
                orientation: tmplOrientation,
                header_html: headerHtml || undefined,
                body_html: bodyHtml || undefined,
                footer_html: footerHtml || undefined,
                is_default: true,
              });
              if (saved?.id) setTmplId(saved.id);
            }}
          >
            Save print template
          </Button>
        </div>
      </section>
    </div>
  );
}
