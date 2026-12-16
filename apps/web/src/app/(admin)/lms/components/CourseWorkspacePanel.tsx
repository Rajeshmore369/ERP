'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Button, Badge, SideSheet, Dialog, EmptyState } from '@campus-erp/ui';

type WorkspaceSubTab =
  | 'content'
  | 'preview'
  | 'learners'
  | 'collaboration'
  | 'syllabus'
  | 'configuration'
  | 'qna';

interface CourseWorkspacePanelProps {
  course: any;
  lookups: any;
  supportedFormats: any;
  onRefreshCourse: (courseId: string) => Promise<void>;
  onCloseWorkspace: () => void;
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  fetchJson: (url: string) => Promise<any>;
  triggerCsvDownload: (csv: string, filename: string) => void;
  onPrintPreview: (doc: any) => void;
}

export function CourseWorkspacePanel({
  course,
  lookups,
  supportedFormats,
  onRefreshCourse,
  onCloseWorkspace,
  apiAction,
  fetchJson,
  triggerCsvDownload,
  onPrintPreview,
}: CourseWorkspacePanelProps) {
  const [subTab, setSubTab] = useState<WorkspaceSubTab>('content');

  // Unit form
  const [unitTitle, setUnitTitle] = useState('');
  const [editingUnit, setEditingUnit] = useState<any>(null);
  const [unitToDelete, setUnitToDelete] = useState<any>(null);

  // Content SideSheet
  const [contentSheetOpen, setContentSheetOpen] = useState(false);
  const [editingContent, setEditingContent] = useState<any>(null);
  const [contentToDelete, setContentToDelete] = useState<any>(null);
  const [contentForm, setContentForm] = useState({
    module_id: '',
    kind: 'video',
    title: '',
    url: '',
    file_name: '',
    size_bytes: '1048576',
    duration_min: '20',
    question_body: 'Which protocol operates at the Transport layer for reliable delivery?',
    option_a: 'UDP',
    option_b: 'TCP',
    option_c: 'ICMP',
    option_d: 'ARP',
    answer_key: 'B',
    marks: '2',
  });

  // Test Detail & Bulk Question Excel/CSV Import
  const [activeTestDetail, setActiveTestDetail] = useState<any>(null);
  const [bulkQuestionsCsv, setBulkQuestionsCsv] = useState('');
  const [bulkImportResult, setBulkImportResult] = useState<any>(null);

  // Preview state
  const [previewData, setPreviewData] = useState<any>(null);
  const [mobilePdfZoom, setMobilePdfZoom] = useState<'fit-width' | '100%' | '125%'>('fit-width');

  // Learners state
  const [learnerView, setLearnerView] = useState<
    'all' | 'self_institute' | 'global' | 'unassigned' | 'inactive'
  >('all');
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [unassigned, setUnassigned] = useState<{
    unassigned_students: any[];
    unassigned_instructors: any[];
  }>({ unassigned_students: [], unassigned_instructors: [] });
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedInstructorId, setSelectedInstructorId] = useState('');
  const [globalLearnerForm, setGlobalLearnerForm] = useState({
    name: '',
    email: '',
    phone: '',
  });

  // Collaboration state
  const [courseCollabs, setCourseCollabs] = useState<any[]>([]);
  const [partnerInstId, setPartnerInstId] = useState('');
  const [collabEmpId, setCollabEmpId] = useState('');

  // Syllabus link state
  const [linkModuleId, setLinkModuleId] = useState('');
  const [selectedSyllabusIds, setSelectedSyllabusIds] = useState<string[]>([]);

  // Configuration state
  const [cfgForm, setCfgForm] = useState({
    visibility: course.visibility || 'institute',
    self_enrol: Boolean(course.self_enrol),
    is_published: Boolean(course.is_published),
    certificate_template_id: course.certificate_template_id || '',
    sequential_unlock: Boolean(course.config?.sequential_unlock),
    disable_download: Boolean(course.config?.disable_download),
    watermark_enabled: course.config?.watermark_enabled !== false,
    min_watch_pct: String(course.config?.min_watch_pct ?? 80),
    max_attempts: String(course.config?.max_attempts ?? 3),
    pass_pct: String(course.config?.pass_pct ?? 40),
    is_addon_certificate_program: Boolean(course.config?.is_addon_certificate_program),
    is_platform_product_training: Boolean(course.config?.is_platform_product_training),
    completion_badge_code: course.config?.completion_badge_code || 'LMS_COURSE_FINISHER',
  });

  // Q & A and Ratings state
  const [ratings, setRatings] = useState<any[]>([]);
  const [discussions, setDiscussions] = useState<any[]>([]);
  const [newQuestionBody, setNewQuestionBody] = useState('');
  const [replyParentId, setReplyParentId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');

  useEffect(() => {
    const firstMod = course.modules?.[0]?.id || '';
    setLinkModuleId((prev) => prev || firstMod);
    setContentForm((prev) => ({ ...prev, module_id: prev.module_id || firstMod }));
    if (lookups?.partner_institutions?.[0]) {
      setPartnerInstId((prev) => prev || lookups.partner_institutions[0].id);
    }
    if (lookups?.employees?.[0]) {
      setCollabEmpId((prev) => prev || lookups.employees[0].id);
      setSelectedInstructorId((prev) => prev || lookups.employees[0].id);
    }
    if (lookups?.students?.[0]) {
      setSelectedStudentId((prev) => prev || lookups.students[0].id);
    }
  }, [course, lookups]);

  const loadSubTabData = useCallback(async () => {
    if (subTab === 'preview') {
      const p = await fetchJson(`/api/v1/lms/courses/${course.id}/preview`);
      setPreviewData(p);
    } else if (subTab === 'learners') {
      const lType =
        learnerView === 'self_institute' || learnerView === 'global' ? `&learner_type=${learnerView}` : '';
      const [enrRes, unRes] = await Promise.all([
        fetchJson(`/api/v1/lms/enrollments?lms_course_id=${course.id}${lType}`),
        fetchJson(`/api/v1/lms/courses/${course.id}/unassigned-learners`),
      ]);
      setEnrollments(enrRes?.data || []);
      setUnassigned(unRes || { unassigned_students: [], unassigned_instructors: [] });
    } else if (subTab === 'collaboration') {
      const cr = await fetchJson(`/api/v1/lms/collaboration-requests?lms_course_id=${course.id}`);
      setCourseCollabs(cr?.data || []);
    } else if (subTab === 'qna') {
      const [rt, ds] = await Promise.all([
        fetchJson(`/api/v1/lms/ratings?lms_course_id=${course.id}`),
        fetchJson(`/api/v1/lms/discussions?lms_course_id=${course.id}`),
      ]);
      setRatings(rt?.data || []);
      setDiscussions(ds?.data || []);
    }
  }, [subTab, course.id, learnerView, fetchJson]);

  useEffect(() => {
    loadSubTabData().catch(() => {});
  }, [loadSubTabData]);

  const moveUnit = async (idx: number, delta: -1 | 1) => {
    const mods = [...(course.modules || [])];
    const target = idx + delta;
    if (target < 0 || target >= mods.length) return;
    const tmp = mods[idx];
    mods[idx] = mods[target];
    mods[target] = tmp;
    await apiAction(
      `/api/v1/lms/courses/${course.id}/modules/reorder`,
      'PUT',
      { ordered_ids: mods.map((m) => m.id) },
      'Updated unit sequence'
    );
    await onRefreshCourse(course.id);
  };

  const moveContent = async (mod: any, idx: number, delta: -1 | 1) => {
    const items = [...(mod.contents || [])];
    const target = idx + delta;
    if (target < 0 || target >= items.length) return;
    const tmp = items[idx];
    items[idx] = items[target];
    items[target] = tmp;
    await apiAction(
      `/api/v1/lms/modules/${mod.id}/contents/reorder`,
      'PUT',
      { ordered_ids: items.map((c) => c.id) },
      'Updated learning material sequence'
    );
    await onRefreshCourse(course.id);
  };

  const openAddContent = (modId: string, kind: string) => {
    const defaultFiles: Record<string, string> = {
      audio: 'unit_audio_lecture.mp3',
      video: 'unit_video_walkthrough.mp4',
      file: 'unit_study_notes.pdf',
    };
    setEditingContent(null);
    setContentForm({
      module_id: modId,
      kind,
      title: '',
      url: kind === 'url' ? 'https://docs.campuserp.edu.in/reference' : '',
      file_name: defaultFiles[kind] || '',
      size_bytes: '1048576',
      duration_min: '20',
      question_body: 'Which layer of the network stack provides end-to-end reliable transport?',
      option_a: 'Network Layer',
      option_b: 'Transport Layer',
      option_c: 'Data Link Layer',
      option_d: 'Physical Layer',
      answer_key: 'B',
      marks: '2',
    });
    setContentSheetOpen(true);
  };

  const handleSaveContent = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, any> = {
      module_id: contentForm.module_id,
      kind: contentForm.kind,
      title: contentForm.title,
    };
    if (contentForm.kind === 'url' || (contentForm.kind === 'video' && contentForm.url)) {
      payload.url = contentForm.url;
    }
    if (['audio', 'video', 'file'].includes(contentForm.kind) && contentForm.file_name) {
      payload.file_name = contentForm.file_name;
      payload.size_bytes = Number(contentForm.size_bytes || 1048576);
      payload.mime_type =
        contentForm.kind === 'audio'
          ? 'audio/mpeg'
          : contentForm.kind === 'video'
          ? 'video/mp4'
          : 'application/pdf';
    }
    if (contentForm.kind === 'test' && !editingContent) {
      payload.test_config = {
        duration_min: Number(contentForm.duration_min || 20),
        questions: [
          {
            body: contentForm.question_body,
            qtype: 'mcq_single',
            options: [
              { key: 'A', text: contentForm.option_a },
              { key: 'B', text: contentForm.option_b },
              { key: 'C', text: contentForm.option_c },
              { key: 'D', text: contentForm.option_d },
            ],
            answer_key: contentForm.answer_key,
            marks: Number(contentForm.marks || 2),
            bloom_level: 2,
          },
        ],
      };
    }

    if (editingContent) {
      await apiAction(`/api/v1/lms/contents/${editingContent.id}`, 'PUT', payload, 'Updated content item');
    } else {
      await apiAction('/api/v1/lms/contents', 'POST', payload, `Added ${contentForm.kind.toUpperCase()} content`);
    }
    setContentSheetOpen(false);
    await onRefreshCourse(course.id);
  };

  const openTestManager = async (contentId: string) => {
    const detail = await fetchJson(`/api/v1/lms/contents/${contentId}`);
    setActiveTestDetail(detail);
    setBulkImportResult(null);
  };

  const approvalVariant = (status: string): 'success' | 'attention' | 'danger' | 'info' | 'neutral' => {
    if (status === 'approved') return 'success';
    if (status === 'pending') return 'attention';
    if (status === 'change_requested') return 'danger';
    if (status === 'in_progress') return 'info';
    return 'neutral';
  };

  const subTabs: Array<{ id: WorkspaceSubTab; label: string }> = [
    { id: 'content', label: 'Course content & tests' },
    { id: 'preview', label: 'Course preview & mobile PDF' },
    { id: 'learners', label: 'Learners' },
    { id: 'collaboration', label: 'Course collaboration' },
    { id: 'syllabus', label: 'Link academic syllabus' },
    { id: 'configuration', label: 'Configuration' },
    { id: 'qna', label: 'Q & A and ratings' },
  ];

  return (
    <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 sm:p-6 space-y-5" data-testid="lms-course-workspace">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D5DBD7] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold text-[#22272B]">{course.title}</h2>
            <Badge variant={course.is_published ? 'success' : 'neutral'}>
              {course.is_published ? 'Published' : 'Draft'}
            </Badge>
            <Badge variant="info">{course.visibility}</Badge>
            {course.has_active_approvers && (
              <Badge variant="attention">Approver gate active</Badge>
            )}
          </div>
          <p className="text-xs text-[#5D676E] mt-1">
            Instructor: {course.owner_name} · {course.modules?.length || 0} units ·{' '}
            {course.linked_syllabus_units?.length || 0} linked syllabus units
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              const doc = await apiAction(
                '/api/v1/lms/print',
                'POST',
                { kind: 'course_summary', lms_course_id: course.id },
                'Rendered Course File Summary PDF'
              );
              onPrintPreview(doc);
            }}
          >
            Export course file PDF
          </Button>
          <Button variant="secondary" size="sm" onClick={onCloseWorkspace}>
            Back to courses
          </Button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div role="tablist" aria-label="Course workspace sections" className="flex flex-wrap gap-1.5 border-b border-[#D5DBD7] pb-2">
        {subTabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={subTab === t.id}
            onClick={() => setSubTab(t.id)}
            className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
              subTab === t.id
                ? 'bg-[#1E3A5F] text-white'
                : 'bg-[#F4F6F3] text-[#22272B] hover:bg-[#E6ECF3]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. COURSE CONTENT & SEQUENCE & TEST MANAGEMENT */}
      {subTab === 'content' && (
        <div className="space-y-5" data-testid="lms-course-content-panel">
          <div className="p-3 rounded bg-[#FBF1DA] border border-[#EED7A2] text-xs text-[#22272B]">
            <strong>Supported file formats &amp; upload limits:</strong>{' '}
            Audio ({supportedFormats?.audio?.maxLabel || '50 MB'}: MP3/WAV/M4A/OGG) ·{' '}
            Video ({supportedFormats?.video?.maxLabel || '250 MB'}: MP4/WEBM) ·{' '}
            File/Notes ({supportedFormats?.file?.maxLabel || '25 MB'}: PDF/DOCX/PPTX/XLSX) ·{' '}
            URL (HTTPS/HTTP) · Test (Auto-graded + Excel/CSV bulk question upload).
          </div>

          {/* Add / Edit Unit bar */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!unitTitle.trim()) return;
              if (editingUnit) {
                await apiAction(
                  `/api/v1/lms/modules/${editingUnit.id}`,
                  'PUT',
                  { lms_course_id: course.id, title: unitTitle },
                  'Updated unit title'
                );
                setEditingUnit(null);
              } else {
                await apiAction(
                  '/api/v1/lms/modules',
                  'POST',
                  { lms_course_id: course.id, title: unitTitle },
                  'Added course unit'
                );
              }
              setUnitTitle('');
              await onRefreshCourse(course.id);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              aria-label="Unit title"
              value={unitTitle}
              onChange={(e) => setUnitTitle(e.target.value)}
              placeholder="Enter unit title (e.g. Unit 1: Process Synchronization & Deadlocks)"
              className="flex-1 px-3 py-2 border border-[#D5DBD7] rounded text-sm"
            />
            <Button type="submit" variant="primary" size="md">
              {editingUnit ? 'Save unit changes' : 'Add unit'}
            </Button>
            {editingUnit && (
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => {
                  setEditingUnit(null);
                  setUnitTitle('');
                }}
              >
                Cancel
              </Button>
            )}
          </form>

          {(!course.modules || course.modules.length === 0) ? (
            <EmptyState
              title="No learning units yet"
              description="Add your first course unit above to attach audio, video, notes files, external URLs, and tests."
            />
          ) : (
            <div className="space-y-4">
              {course.modules.map((mod: any, mIdx: number) => (
                <div key={mod.id} className="border border-[#D5DBD7] rounded-md overflow-hidden">
                  <div className="bg-[#F4F6F3] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-bold text-[#22272B]">
                        Unit {mod.seq}: {mod.title}
                      </span>
                      {mod.syllabus_links?.length > 0 && (
                        <span className="ml-2 text-xs text-[#1F7A4D]">
                          ({mod.syllabus_links.length} academic syllabus unit linked)
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button variant="secondary" size="sm" onClick={() => moveUnit(mIdx, -1)} disabled={mIdx === 0}>
                        ↑ Unit up
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => moveUnit(mIdx, 1)}
                        disabled={mIdx === course.modules.length - 1}
                      >
                        ↓ Unit down
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditingUnit(mod);
                          setUnitTitle(mod.title);
                        }}
                      >
                        Edit unit
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => setUnitToDelete(mod)}>
                        Delete unit
                      </Button>
                    </div>
                  </div>

                  {/* Quick Add Content Type Buttons */}
                  <div className="px-4 py-2.5 bg-white border-b border-[#D5DBD7] flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-[#5D676E]">Add content type:</span>
                    {(['audio', 'video', 'file', 'url', 'test'] as const).map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => openAddContent(mod.id, kind)}
                        className="px-2.5 py-1 rounded border border-[#D5DBD7] bg-[#F4F6F3] hover:bg-[#E6ECF3] text-[#1E3A5F] font-medium capitalize"
                      >
                        + {kind.toUpperCase()}
                      </button>
                    ))}
                  </div>

                  {/* Sequenced Content Items */}
                  <div className="divide-y divide-[#D5DBD7]">
                    {(!mod.contents || mod.contents.length === 0) ? (
                      <div className="p-4 text-xs text-[#5D676E]">
                        No content materials in this unit yet. Click + AUDIO, + VIDEO, + FILE, + URL, or + TEST above.
                      </div>
                    ) : (
                      mod.contents.map((ct: any, cIdx: number) => (
                        <div key={ct.id} className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-mono text-[#5D676E]">#{ct.seq}</span>
                              <Badge variant="info">{(ct.display_kind || ct.kind).toUpperCase()}</Badge>
                              <span className="text-sm font-semibold text-[#22272B]">{ct.title}</span>
                              <Badge variant={approvalVariant(ct.approval_status)}>
                                {ct.approval_status.replace('_', ' ')}
                              </Badge>
                              {ct.is_live_for_learners ? (
                                <Badge variant="success">Live</Badge>
                              ) : (
                                <Badge variant="attention">Hidden until approved</Badge>
                              )}
                            </div>
                            <div className="text-xs text-[#5D676E]">
                              {ct.file_name && <span>File: {ct.file_name} · </span>}
                              {ct.url && <span>URL: {ct.url} · </span>}
                              {['quiz', 'test'].includes(ct.kind) && (
                                <span>
                                  Assessment: {ct.questions_count || 0} questions · Max {ct.max_marks || '10'} marks ·{' '}
                                </span>
                              )}
                              {ct.latest_review?.remarks && (
                                <span className="text-[#8C6207]">Reviewer remark: {ct.latest_review.remarks}</span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => moveContent(mod, cIdx, -1)}
                              disabled={cIdx === 0}
                            >
                              ↑
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => moveContent(mod, cIdx, 1)}
                              disabled={cIdx === mod.contents.length - 1}
                            >
                              ↓
                            </Button>
                            {['quiz', 'test'].includes(ct.kind) && (
                              <Button variant="secondary" size="sm" onClick={() => openTestManager(ct.id)}>
                                Manage test &amp; Excel import
                              </Button>
                            )}
                            {ct.approval_status !== 'in_progress' && ct.approval_status !== 'approved' && (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={async () => {
                                  await apiAction(
                                    `/api/v1/lms/contents/${ct.id}/mark-in-progress`,
                                    'POST',
                                    {},
                                    'Marked content as in progress'
                                  );
                                  await onRefreshCourse(course.id);
                                }}
                              >
                                Mark in progress
                              </Button>
                            )}
                            {ct.approval_status !== 'pending' && ct.approval_status !== 'approved' && (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={async () => {
                                  await apiAction(
                                    `/api/v1/lms/contents/${ct.id}/send-for-approval`,
                                    'POST',
                                    {},
                                    'Sent content for approval'
                                  );
                                  await onRefreshCourse(course.id);
                                }}
                              >
                                Send for approval
                              </Button>
                            )}
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setEditingContent(ct);
                                setContentForm((prev) => ({
                                  ...prev,
                                  module_id: ct.module_id,
                                  kind: ct.display_kind || ct.kind,
                                  title: ct.title,
                                  url: ct.url || '',
                                  file_name: ct.file_name || '',
                                }));
                                setContentSheetOpen(true);
                              }}
                            >
                              Edit
                            </Button>
                            <Button variant="danger" size="sm" onClick={() => setContentToDelete(ct)}>
                              Delete
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. COURSE PREVIEW & MOBILE NOTES PDF VIEWING ENHANCEMENT */}
      {subTab === 'preview' && (
        <div className="space-y-4" data-testid="lms-course-preview-panel">
          <div className="p-4 rounded border border-[#C3D4E7] bg-[#E6ECF3]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[#1E3A5F] space-y-1">
              <div className="font-bold text-sm">Learner Perspective Preview &amp; Mobile Notes PDF Viewer</div>
              <div>
                Sequential lock: <strong>{previewData?.restrictions?.sequential_unlock ? 'Enabled' : 'Free navigation'}</strong> ·{' '}
                Download lock: <strong>{previewData?.restrictions?.disable_download ? 'Protected (No Download)' : 'Allowed'}</strong> ·{' '}
                Watermark: <strong>{previewData?.restrictions?.watermark_text || 'Active'}</strong>
              </div>
              {previewData?.hidden_unapproved_contents_count > 0 && (
                <div className="text-[#8C6207]">
                  Note: {previewData.hidden_unapproved_contents_count} unapproved content item(s) are currently hidden from learners until approved.
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-medium text-[#22272B]">Mobile PDF zoom:</span>
              {(['fit-width', '100%', '125%'] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setMobilePdfZoom(z)}
                  className={`px-2 py-1 rounded border ${
                    mobilePdfZoom === z ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]' : 'bg-white border-[#D5DBD7]'
                  }`}
                >
                  {z}
                </button>
              ))}
            </div>
          </div>

          {(previewData?.modules || []).map((m: any) => (
            <div key={m.id} className="border border-[#D5DBD7] rounded-md p-4 space-y-3">
              <h3 className="font-bold text-sm text-[#22272B]">
                Unit {m.seq}: {m.title}
              </h3>
              {(m.contents || []).length === 0 ? (
                <p className="text-xs text-[#5D676E]">No approved live materials in this unit yet.</p>
              ) : (
                <div className="space-y-2">
                  {m.contents.map((c: any) => (
                    <div key={c.id} className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7] space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="info">{(c.display_kind || c.kind).toUpperCase()}</Badge>
                          <span className="text-sm font-semibold text-[#22272B]">{c.title}</span>
                        </div>
                        {c.sequential_locked_in_learner_mode && (
                          <Badge variant="attention">Unlocks after prior item</Badge>
                        )}
                      </div>
                      {c.mobile_pdf_viewer?.enabled && (
                        <div
                          className="p-3 rounded bg-white border border-[#D5DBD7] text-xs space-y-1"
                          data-testid="mobile-notes-pdf-viewer"
                        >
                          <div className="flex items-center justify-between text-[#5D676E]">
                            <span>Mobile Notes PDF Reader ({mobilePdfZoom} · 360px phone ready)</span>
                            <span>Watermark: {c.mobile_pdf_viewer.watermark_text}</span>
                          </div>
                          <div className="py-3 text-[#22272B] font-medium">
                            Inline protected PDF stream: {c.file_name || `${c.title}.pdf`}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 3. LEARNERS MANAGEMENT */}
      {subTab === 'learners' && (
        <div className="space-y-4" data-testid="lms-course-learners-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All enrolled learners' },
                  { id: 'self_institute', label: 'Self-enrolled institute' },
                  { id: 'global', label: 'Self-enrolled global' },
                  { id: 'unassigned', label: 'Unassigned students & instructors' },
                  { id: 'inactive', label: `Inactive / removed (${course.inactive_learners?.length || 0})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLearnerView(tab.id)}
                  className={`px-3 py-1.5 rounded text-xs font-medium ${
                    learnerView === tab.id ? 'bg-[#23362F] text-white' : 'bg-[#F4F6F3] text-[#22272B]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  const exp = await fetchJson(`/api/v1/lms/enrollments/export?lms_course_id=${course.id}`);
                  triggerCsvDownload(exp.csv, exp.file_name || 'course_learners.csv');
                }}
              >
                Export learners CSV
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  const exp = await fetchJson(`/api/v1/lms/courses/${course.id}/learners-roster/export`);
                  triggerCsvDownload(exp.csv, exp.file_name || 'student_instructor_roster.csv');
                }}
              >
                Export student/instructor list
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  await apiAction(
                    `/api/v1/lms/courses/${course.id}/learners/unassign-previous-batch`,
                    'POST',
                    {},
                    'Unassigned previous batch/term students cleanly'
                  );
                  await loadSubTabData();
                  await onRefreshCourse(course.id);
                }}
              >
                Unassign previous batch students
              </Button>
            </div>
          </div>

          {/* Quick Assign Students, Instructors, or Global Learners */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 bg-[#F4F6F3] rounded border border-[#D5DBD7] text-xs">
            <div className="space-y-2">
              <div className="font-bold text-[#22272B]">Assign institute student</div>
              <div className="flex gap-1.5">
                <select
                  aria-label="Select student to assign"
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="flex-1 px-2 py-1.5 border border-[#D5DBD7] rounded bg-white"
                >
                  {(lookups?.students || []).map((s: any) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.admission_no || s.roll_no || s.id})
                    </option>
                  ))}
                </select>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={async () => {
                    if (!selectedStudentId) return;
                    await apiAction(
                      `/api/v1/lms/courses/${course.id}/learners/assign`,
                      'POST',
                      { student_ids: [selectedStudentId] },
                      'Assigned student learner'
                    );
                    await loadSubTabData();
                    await onRefreshCourse(course.id);
                  }}
                >
                  Assign
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-bold text-[#22272B]">Assign institute instructor</div>
              <div className="flex gap-1.5">
                <select
                  aria-label="Select instructor to assign"
                  value={selectedInstructorId}
                  onChange={(e) => setSelectedInstructorId(e.target.value)}
                  className="flex-1 px-2 py-1.5 border border-[#D5DBD7] rounded bg-white"
                >
                  {(lookups?.employees || []).map((emp: any) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.full_name} ({emp.employee_code})
                    </option>
                  ))}
                </select>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={async () => {
                    if (!selectedInstructorId) return;
                    await apiAction(
                      `/api/v1/lms/courses/${course.id}/learners/assign`,
                      'POST',
                      { employee_ids: [selectedInstructorId] },
                      'Assigned instructor learner'
                    );
                    await loadSubTabData();
                    await onRefreshCourse(course.id);
                  }}
                >
                  Assign
                </Button>
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!globalLearnerForm.name || !globalLearnerForm.email) return;
                await apiAction(
                  `/api/v1/lms/courses/${course.id}/learners/global-enroll`,
                  'POST',
                  globalLearnerForm,
                  'Enrolled global learner'
                );
                setGlobalLearnerForm({ name: '', email: '', phone: '' });
                await loadSubTabData();
                await onRefreshCourse(course.id);
              }}
              className="space-y-2"
            >
              <div className="font-bold text-[#22272B]">Enroll global learner</div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  aria-label="Global learner name"
                  placeholder="Name"
                  value={globalLearnerForm.name}
                  onChange={(e) => setGlobalLearnerForm({ ...globalLearnerForm, name: e.target.value })}
                  className="w-24 px-2 py-1.5 border border-[#D5DBD7] rounded bg-white"
                />
                <input
                  type="email"
                  aria-label="Global learner email"
                  placeholder="Email"
                  value={globalLearnerForm.email}
                  onChange={(e) => setGlobalLearnerForm({ ...globalLearnerForm, email: e.target.value })}
                  className="flex-1 px-2 py-1.5 border border-[#D5DBD7] rounded bg-white"
                />
                <Button type="submit" variant="secondary" size="sm">
                  Enroll
                </Button>
              </div>
            </form>
          </div>

          {learnerView === 'unassigned' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="border border-[#D5DBD7] rounded p-3 space-y-2">
                <div className="font-bold text-[#22272B]">
                  Unassigned students ({unassigned.unassigned_students.length})
                </div>
                {unassigned.unassigned_students.map((s: any) => (
                  <div key={s.student_id} className="flex items-center justify-between py-1 border-b border-[#F4F6F3]">
                    <span>
                      {s.full_name} ({s.admission_no || s.roll_no})
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        await apiAction(
                          `/api/v1/lms/courses/${course.id}/learners/assign`,
                          'POST',
                          { person_ids: [s.person_id] },
                          `Assigned ${s.full_name}`
                        );
                        await loadSubTabData();
                      }}
                    >
                      Assign
                    </Button>
                  </div>
                ))}
              </div>
              <div className="border border-[#D5DBD7] rounded p-3 space-y-2">
                <div className="font-bold text-[#22272B]">
                  Unassigned instructors ({unassigned.unassigned_instructors.length})
                </div>
                {unassigned.unassigned_instructors.map((ins: any) => (
                  <div key={ins.employee_id} className="flex items-center justify-between py-1 border-b border-[#F4F6F3]">
                    <span>
                      {ins.full_name} ({ins.employee_code})
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        await apiAction(
                          `/api/v1/lms/courses/${course.id}/learners/assign`,
                          'POST',
                          { person_ids: [ins.person_id] },
                          `Assigned ${ins.full_name}`
                        );
                        await loadSubTabData();
                      }}
                    >
                      Assign
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          ) : learnerView === 'inactive' ? (
            <div className="border border-[#D5DBD7] rounded overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F6F3] text-[#5D676E]">
                  <tr>
                    <th className="p-2.5">Learner</th>
                    <th className="p-2.5">Saved progress</th>
                    <th className="p-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {(course.inactive_learners || []).map((il: any) => (
                    <tr key={il.person_id}>
                      <td className="p-2.5 font-medium">{il.learner_name || `Person #${il.person_id}`}</td>
                      <td className="p-2.5">{il.progress_pct}% ({il.points} pts)</td>
                      <td className="p-2.5">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={async () => {
                            await apiAction(
                              `/api/v1/lms/courses/${course.id}/learners/restore`,
                              'POST',
                              { person_id: il.person_id },
                              'Restored inactive student with saved progress'
                            );
                            await onRefreshCourse(course.id);
                            await loadSubTabData();
                          }}
                        >
                          Restore inactive student
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="border border-[#D5DBD7] rounded overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F6F3] text-[#5D676E]">
                  <tr>
                    <th className="p-2.5">Learner</th>
                    <th className="p-2.5">Role</th>
                    <th className="p-2.5">Progress</th>
                    <th className="p-2.5">Points</th>
                    <th className="p-2.5">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {enrollments.map((enr: any) => (
                    <tr key={enr.id}>
                      <td className="p-2.5">
                        <div className="font-semibold text-[#22272B]">{enr.learner_name}</div>
                        <div className="text-[#5D676E]">{enr.learner_email}</div>
                      </td>
                      <td className="p-2.5">
                        <Badge variant="info">{enr.learner_kind}</Badge>
                      </td>
                      <td className="p-2.5 font-semibold">{enr.progress_pct}%</td>
                      <td className="p-2.5">{enr.points}</td>
                      <td className="p-2.5 flex flex-wrap gap-1.5">
                        {enr.person_id && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={async () => {
                              await apiAction(
                                `/api/v1/lms/enrollments/${enr.id}/deactivate`,
                                'POST',
                                {},
                                'Deactivated self-enrolled learner (restorable)'
                              );
                              await onRefreshCourse(course.id);
                              await loadSubTabData();
                            }}
                          >
                            Deactivate
                          </Button>
                        )}
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={async () => {
                            await apiAction(
                              `/api/v1/lms/enrollments/${enr.id}`,
                              'DELETE',
                              undefined,
                              'Unassigned learner from course'
                            );
                            await loadSubTabData();
                            await onRefreshCourse(course.id);
                          }}
                        >
                          Unassign
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 4. COURSE COLLABORATION */}
      {subTab === 'collaboration' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs" data-testid="lms-course-collab-panel">
          <div className="border border-[#D5DBD7] rounded p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#22272B]">
              Send &amp; view partner college collaboration requests
            </h3>
            <div className="flex gap-2">
              <select
                aria-label="Partner college"
                value={partnerInstId}
                onChange={(e) => setPartnerInstId(e.target.value)}
                className="flex-1 px-3 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                {(lookups?.partner_institutions || []).map((inst: any) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name} ({inst.code})
                  </option>
                ))}
              </select>
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  if (!partnerInstId) return;
                  await apiAction(
                    '/api/v1/lms/collaboration-requests',
                    'POST',
                    { lms_course_id: course.id, receiver_institution_id: partnerInstId },
                    'Sent collaboration request to partner college'
                  );
                  await loadSubTabData();
                }}
              >
                Send request
              </Button>
            </div>
            <div className="divide-y divide-[#D5DBD7]">
              {courseCollabs.map((cr: any) => (
                <div key={cr.id} className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[#22272B]">
                      {cr.sender_institution_name} → {cr.receiver_institution_name}
                    </div>
                    <div className="text-[#5D676E]">Requested: {cr.created_on_display}</div>
                  </div>
                  <Badge
                    variant={
                      cr.status === 'approved' ? 'success' : cr.status === 'declined' ? 'danger' : 'attention'
                    }
                  >
                    {cr.status}
                  </Badge>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-[#D5DBD7] rounded p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#22272B]">Internal faculty co-instructors</h3>
            <div className="flex gap-2">
              <select
                aria-label="Co-instructor employee"
                value={collabEmpId}
                onChange={(e) => setCollabEmpId(e.target.value)}
                className="flex-1 px-3 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                {(lookups?.employees || []).map((emp: any) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name} ({emp.employee_code})
                  </option>
                ))}
              </select>
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  if (!collabEmpId) return;
                  await apiAction(
                    '/api/v1/lms/collaborators',
                    'POST',
                    { lms_course_id: course.id, employee_id: collabEmpId },
                    'Added co-instructor collaborator'
                  );
                  await onRefreshCourse(course.id);
                }}
              >
                Add collaborator
              </Button>
            </div>
            <div className="divide-y divide-[#D5DBD7]">
              {(course.collaborators || []).map((col: any) => (
                <div key={col.employee_id} className="py-2 flex items-center justify-between">
                  <span>
                    {col.employee_name} ({col.employee_code}) — {col.department_name}
                  </span>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={async () => {
                      await apiAction(
                        `/api/v1/lms/collaborators/${course.id}/${col.employee_id}`,
                        'DELETE',
                        undefined,
                        'Removed collaborator'
                      );
                      await onRefreshCourse(course.id);
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. LINK LMS UNIT TO ACADEMIC SYLLABUS */}
      {subTab === 'syllabus' && (
        <div className="space-y-4 text-xs" data-testid="lms-course-syllabus-panel">
          <div className="p-4 border border-[#D5DBD7] rounded bg-[#F4F6F3] space-y-3">
            <div className="font-bold text-sm text-[#22272B]">
              Link LMS Unit(s) to Multiple Academic Syllabus Units
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Target LMS unit (optional — auto-matches if blank)</label>
                <select
                  aria-label="Target LMS unit"
                  value={linkModuleId}
                  onChange={(e) => setLinkModuleId(e.target.value)}
                  className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="">Auto-create / match LMS units per syllabus unit</option>
                  {(course.modules || []).map((m: any) => (
                    <option key={m.id} value={m.id}>
                      Unit {m.seq}: {m.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Select academic syllabus units (multi-select)</label>
                <div className="max-h-36 overflow-y-auto bg-white border border-[#D5DBD7] rounded p-2 space-y-1">
                  {(lookups?.syllabus_units || []).map((su: any) => {
                    const checked = selectedSyllabusIds.includes(String(su.id));
                    return (
                      <label key={su.id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedSyllabusIds([...selectedSyllabusIds, String(su.id)]);
                            } else {
                              setSelectedSyllabusIds(selectedSyllabusIds.filter((x) => x !== String(su.id)));
                            }
                          }}
                        />
                        <span>
                          [{su.course_code}] Unit {su.seq}: {su.title}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                if (selectedSyllabusIds.length === 0) return;
                if (linkModuleId) {
                  await apiAction(
                    '/api/v1/lms/syllabus-links',
                    'POST',
                    { lms_module_id: linkModuleId, syllabus_unit_ids: selectedSyllabusIds },
                    'Linked LMS unit to selected academic syllabus units'
                  );
                } else {
                  await apiAction(
                    `/api/v1/lms/courses/${course.id}/link-syllabus-units`,
                    'POST',
                    { syllabus_unit_ids: selectedSyllabusIds },
                    'Linked course to multiple syllabus units'
                  );
                }
                setSelectedSyllabusIds([]);
                await onRefreshCourse(course.id);
              }}
            >
              Link selected syllabus units
            </Button>
          </div>

          <div className="border border-[#D5DBD7] rounded overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  <th className="p-2.5">LMS unit</th>
                  <th className="p-2.5">Academic course</th>
                  <th className="p-2.5">Syllabus unit</th>
                  <th className="p-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(course.linked_syllabus_units || []).map((lk: any) => (
                  <tr key={`${lk.lms_module_id}-${lk.syllabus_unit_id}`}>
                    <td className="p-2.5 font-medium">{lk.lms_module_title}</td>
                    <td className="p-2.5">{lk.course_code}</td>
                    <td className="p-2.5">
                      Unit {lk.syllabus_unit_seq}: {lk.syllabus_unit_title}
                    </td>
                    <td className="p-2.5">
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={async () => {
                          await apiAction(
                            `/api/v1/lms/syllabus-links/${lk.lms_module_id}/${lk.syllabus_unit_id}`,
                            'DELETE',
                            undefined,
                            'Unlinked syllabus unit'
                          );
                          await onRefreshCourse(course.id);
                        }}
                      >
                        Unlink
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. COURSE CONFIGURATION */}
      {subTab === 'configuration' && (
        <form
          data-testid="lms-course-config-panel"
          onSubmit={async (e) => {
            e.preventDefault();
            await apiAction(
              `/api/v1/lms/courses/${course.id}/configuration`,
              'PUT',
              {
                visibility: cfgForm.visibility,
                self_enrol: cfgForm.self_enrol,
                is_published: cfgForm.is_published,
                certificate_template_id: cfgForm.certificate_template_id || null,
                sequential_unlock: cfgForm.sequential_unlock,
                disable_download: cfgForm.disable_download,
                watermark_enabled: cfgForm.watermark_enabled,
                min_watch_pct: Number(cfgForm.min_watch_pct || 80),
                max_attempts: Number(cfgForm.max_attempts || 3),
                pass_pct: Number(cfgForm.pass_pct || 40),
                is_addon_certificate_program: cfgForm.is_addon_certificate_program,
                is_platform_product_training: cfgForm.is_platform_product_training,
                completion_badge_code: cfgForm.completion_badge_code,
              },
              'Saved course configuration & content view restrictions'
            );
            await onRefreshCourse(course.id);
          }}
          className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs"
        >
          <div>
            <label className="block font-semibold mb-1">Visibility</label>
            <select
              aria-label="Course visibility"
              value={cfgForm.visibility}
              onChange={(e) => setCfgForm({ ...cfgForm, visibility: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            >
              <option value="institute">Institute only</option>
              <option value="public">Public (QR Code &amp; shareable slug)</option>
              <option value="global">Global (open to external global learners)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Completion certificate template</label>
            <select
              aria-label="Completion certificate template"
              value={cfgForm.certificate_template_id}
              onChange={(e) => setCfgForm({ ...cfgForm, certificate_template_id: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            >
              <option value="">Default LMS certificate template</option>
              {(lookups?.certificate_templates || []).map((dt: any) => (
                <option key={dt.id} value={dt.id}>
                  {dt.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Maximum assessment attempts (1–3+)</label>
            <input
              type="number"
              min={1}
              max={10}
              value={cfgForm.max_attempts}
              onChange={(e) => setCfgForm({ ...cfgForm, max_attempts: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Completion badge code</label>
            <input
              type="text"
              value={cfgForm.completion_badge_code}
              onChange={(e) => setCfgForm({ ...cfgForm, completion_badge_code: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            />
          </div>

          <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 bg-[#F4F6F3] rounded border border-[#D5DBD7]">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={cfgForm.is_published}
                onChange={(e) => setCfgForm({ ...cfgForm, is_published: e.target.checked })}
              />
              <span>Publish course to learners</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={cfgForm.self_enrol}
                onChange={(e) => setCfgForm({ ...cfgForm, self_enrol: e.target.checked })}
              />
              <span>Allow learner self-enrollment</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={cfgForm.sequential_unlock}
                onChange={(e) => setCfgForm({ ...cfgForm, sequential_unlock: e.target.checked })}
              />
              <span>Content view restriction: sequential unit unlock</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={cfgForm.disable_download}
                onChange={(e) => setCfgForm({ ...cfgForm, disable_download: e.target.checked })}
              />
              <span>Student security: disable Notes PDF &amp; media downloads</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={cfgForm.watermark_enabled}
                onChange={(e) => setCfgForm({ ...cfgForm, watermark_enabled: e.target.checked })}
              />
              <span>Student security: dynamic learner identity watermark</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={cfgForm.is_addon_certificate_program}
                onChange={(e) => setCfgForm({ ...cfgForm, is_addon_certificate_program: e.target.checked })}
              />
              <span>Classify as Add-on / Certificate Program</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={cfgForm.is_platform_product_training}
                onChange={(e) => setCfgForm({ ...cfgForm, is_platform_product_training: e.target.checked })}
              />
              <span>Classify as Campus ERP Platform Product Training</span>
            </label>
          </div>

          <div className="md:col-span-2">
            <Button type="submit" variant="primary" size="md">
              Save course configuration
            </Button>
          </div>
        </form>
      )}

      {/* 7. Q & A AND RATINGS */}
      {subTab === 'qna' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs" data-testid="lms-course-qna-panel">
          <div className="border border-[#D5DBD7] rounded p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#22272B]">Course ratings &amp; comments</h3>
              <Badge variant="success">
                Avg {course.ratings_summary?.avg_rating || '0.00'} ★ ({course.ratings_summary?.ratings_count || 0})
              </Badge>
            </div>
            <div className="divide-y divide-[#D5DBD7]">
              {ratings.length === 0 ? (
                <p className="text-[#5D676E]">No learner ratings submitted yet.</p>
              ) : (
                ratings.map((rt: any) => (
                  <div key={rt.id} className="py-2 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#22272B]">{rt.reviewer_name}</span>
                      <span className="text-[#E3A21A] font-bold">{'★'.repeat(Number(rt.rating || 5))}</span>
                    </div>
                    {rt.comment && <p className="text-[#5D676E]">{rt.comment}</p>}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="border border-[#D5DBD7] rounded p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#22272B]">Course Q &amp; A discussion forum</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newQuestionBody.trim()) return;
                await apiAction(
                  '/api/v1/lms/discussions',
                  'POST',
                  { lms_course_id: course.id, body: newQuestionBody },
                  'Posted discussion thread'
                );
                setNewQuestionBody('');
                await loadSubTabData();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                aria-label="New discussion question"
                placeholder="Post an announcement or answer learner questions..."
                value={newQuestionBody}
                onChange={(e) => setNewQuestionBody(e.target.value)}
                className="flex-1 px-3 py-1.5 border border-[#D5DBD7] rounded"
              />
              <Button type="submit" variant="primary" size="sm">
                Post
              </Button>
            </form>
            <div className="divide-y divide-[#D5DBD7]">
              {discussions.map((d: any) => (
                <div key={d.id} className={`py-2 space-y-1 ${d.parent_id ? 'pl-5 bg-[#F4F6F3]/60' : ''}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#22272B]">
                      {d.author_name} {d.parent_id ? '(Reply)' : ''}
                    </span>
                    <span className="text-[#5D676E]">{d.posted_on_display}</span>
                  </div>
                  <p className="text-[#22272B]">{d.body}</p>
                  {!d.parent_id && (
                    <button
                      type="button"
                      onClick={() => setReplyParentId(replyParentId === d.id ? null : d.id)}
                      className="text-[#1E3A5F] underline"
                    >
                      Reply
                    </button>
                  )}
                  {replyParentId === d.id && (
                    <div className="flex gap-1.5 pt-1">
                      <input
                        type="text"
                        value={replyBody}
                        onChange={(e) => setReplyBody(e.target.value)}
                        placeholder="Write reply..."
                        className="flex-1 px-2 py-1 border border-[#D5DBD7] rounded bg-white"
                      />
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          if (!replyBody.trim()) return;
                          await apiAction(
                            '/api/v1/lms/discussions',
                            'POST',
                            { lms_course_id: course.id, parent_id: d.id, body: replyBody },
                            'Posted reply'
                          );
                          setReplyBody('');
                          setReplyParentId(null);
                          await loadSubTabData();
                        }}
                      >
                        Send
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SideSheet: Add / Edit Content (Audio, Video, File, URL, Test) */}
      <SideSheet
        isOpen={contentSheetOpen}
        onClose={() => setContentSheetOpen(false)}
        title={editingContent ? 'Edit learning content' : `Add ${contentForm.kind.toUpperCase()} content`}
        subtitle="Format and size upload limits are validated on save."
      >
        <form onSubmit={handleSaveContent} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold mb-1">Content type</label>
            <select
              aria-label="Content kind"
              value={contentForm.kind}
              onChange={(e) => setContentForm({ ...contentForm, kind: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            >
              <option value="audio">Audio (MP3, WAV, M4A, OGG — max 50 MB)</option>
              <option value="video">Video (MP4, WEBM — max 250 MB or stream URL)</option>
              <option value="file">File / Notes (PDF, DOCX, PPTX, XLSX — max 25 MB)</option>
              <option value="url">External URL (HTTPS / HTTP)</option>
              <option value="test">LMS Test / Assessment Quiz</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Title</label>
            <input
              type="text"
              required
              aria-label="Content title"
              value={contentForm.title}
              onChange={(e) => setContentForm({ ...contentForm, title: e.target.value })}
              placeholder="e.g. Lecture 01 Audio Podcast / Unit 1 Concept Test"
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            />
          </div>

          {['audio', 'video', 'file'].includes(contentForm.kind) && (
            <div>
              <label className="block font-semibold mb-1">Uploaded file name</label>
              <input
                type="text"
                aria-label="Uploaded file name"
                value={contentForm.file_name}
                onChange={(e) => setContentForm({ ...contentForm, file_name: e.target.value })}
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
              />
            </div>
          )}

          {['url', 'video'].includes(contentForm.kind) && (
            <div>
              <label className="block font-semibold mb-1">Resource URL</label>
              <input
                type="url"
                aria-label="Resource URL"
                value={contentForm.url}
                onChange={(e) => setContentForm({ ...contentForm, url: e.target.value })}
                placeholder="https://..."
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
              />
            </div>
          )}

          {contentForm.kind === 'test' && !editingContent && (
            <div className="p-3 bg-[#F4F6F3] rounded border border-[#D5DBD7] space-y-2">
              <div className="font-bold text-[#22272B]">Initial LMS Test configuration (more via Excel/CSV import)</div>
              <input
                type="text"
                aria-label="Initial test question"
                value={contentForm.question_body}
                onChange={(e) => setContentForm({ ...contentForm, question_body: e.target.value })}
                className="w-full px-2 py-1.5 border border-[#D5DBD7] rounded bg-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={contentForm.option_a}
                  onChange={(e) => setContentForm({ ...contentForm, option_a: e.target.value })}
                  placeholder="Option A"
                  className="px-2 py-1 border border-[#D5DBD7] rounded bg-white"
                />
                <input
                  type="text"
                  value={contentForm.option_b}
                  onChange={(e) => setContentForm({ ...contentForm, option_b: e.target.value })}
                  placeholder="Option B"
                  className="px-2 py-1 border border-[#D5DBD7] rounded bg-white"
                />
                <input
                  type="text"
                  value={contentForm.option_c}
                  onChange={(e) => setContentForm({ ...contentForm, option_c: e.target.value })}
                  placeholder="Option C"
                  className="px-2 py-1 border border-[#D5DBD7] rounded bg-white"
                />
                <input
                  type="text"
                  value={contentForm.option_d}
                  onChange={(e) => setContentForm({ ...contentForm, option_d: e.target.value })}
                  placeholder="Option D"
                  className="px-2 py-1 border border-[#D5DBD7] rounded bg-white"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Correct answer option"
                  value={contentForm.answer_key}
                  onChange={(e) => setContentForm({ ...contentForm, answer_key: e.target.value })}
                  placeholder="Correct key (A/B/C/D)"
                  className="flex-1 px-2 py-1 border border-[#D5DBD7] rounded bg-white"
                />
                <input
                  type="number"
                  aria-label="Question marks"
                  value={contentForm.marks}
                  onChange={(e) => setContentForm({ ...contentForm, marks: e.target.value })}
                  className="w-20 px-2 py-1 border border-[#D5DBD7] rounded bg-white"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="md" onClick={() => setContentSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md">
              {editingContent ? 'Save changes' : 'Add content'}
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* SideSheet: LMS Test Question Manager & Bulk Question Upload via Excel/CSV Import */}
      <SideSheet
        isOpen={Boolean(activeTestDetail)}
        onClose={() => setActiveTestDetail(null)}
        title={`Manage LMS Test: ${activeTestDetail?.title || ''}`}
        subtitle="Bulk upload questions via Excel-compatible CSV or delete individual questions."
      >
        {activeTestDetail && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-[#F4F6F3] rounded border border-[#D5DBD7] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#22272B]">Bulk question upload (Excel / CSV)</span>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/v1/lms/contents/questions/import/template', {
                      credentials: 'include',
                    });
                    const txt = await res.text();
                    triggerCsvDownload(txt, 'lms_test_questions_template.csv');
                  }}
                  className="text-[#1E3A5F] underline font-medium"
                >
                  Download Excel/CSV template
                </button>
              </div>
              <textarea
                rows={4}
                aria-label="Bulk questions CSV"
                value={bulkQuestionsCsv}
                onChange={(e) => setBulkQuestionsCsv(e.target.value)}
                placeholder="Paste CSV rows from Excel template..."
                className="w-full p-2 border border-[#D5DBD7] rounded bg-white font-mono"
              />
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  if (!bulkQuestionsCsv.trim()) return;
                  const res = await apiAction(
                    `/api/v1/lms/contents/${activeTestDetail.id}/questions/import`,
                    'POST',
                    { csv: bulkQuestionsCsv },
                    'Processed bulk test question import'
                  );
                  setBulkImportResult(res);
                  const refreshed = await fetchJson(`/api/v1/lms/contents/${activeTestDetail.id}`);
                  setActiveTestDetail(refreshed);
                  await onRefreshCourse(course.id);
                }}
              >
                Import questions
              </Button>
              {bulkImportResult && (
                <div className="p-2 bg-white rounded border border-[#D5DBD7]">
                  Imported: <strong>{bulkImportResult.imported_count}</strong> / {bulkImportResult.total_rows} · Errors:{' '}
                  <strong>{bulkImportResult.error_count}</strong>
                  {bulkImportResult.error_count > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch(`/api/v1/lms/import-jobs/${bulkImportResult.import_job_id}/errors`, {
                          credentials: 'include',
                        });
                        const errCsv = await r.text();
                        triggerCsvDownload(errCsv, `test_import_errors_${bulkImportResult.import_job_id}.csv`);
                      }}
                      className="ml-2 text-[#B42318] underline"
                    >
                      Download error CSV
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="font-bold text-[#22272B]">
                Questions in test ({activeTestDetail.test_paper?.questions?.length || 0})
              </div>
              {(activeTestDetail.test_paper?.questions || []).map((q: any) => (
                <div key={q.id} className="p-2.5 border border-[#D5DBD7] rounded flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#22272B]">
                      Q{q.seq}. {q.body}
                    </div>
                    <div className="text-[#5D676E]">
                      {q.qtype} · {q.marks} marks · Key: {String(q.answer_key)}
                    </div>
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={async () => {
                      await apiAction(
                        `/api/v1/lms/contents/${activeTestDetail.id}/questions/${q.id}`,
                        'DELETE',
                        undefined,
                        'Deleted question from LMS test'
                      );
                      const refreshed = await fetchJson(`/api/v1/lms/contents/${activeTestDetail.id}`);
                      setActiveTestDetail(refreshed);
                      await onRefreshCourse(course.id);
                    }}
                  >
                    Delete
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </SideSheet>

      {/* Destructive Dialogs */}
      <Dialog
        isOpen={Boolean(unitToDelete)}
        onClose={() => setUnitToDelete(null)}
        title="Delete course unit"
        description={`Delete "${unitToDelete?.title}" and all its content items? This action cannot be undone.`}
        confirmLabel="Delete unit"
        onConfirm={async () => {
          if (!unitToDelete) return;
          await apiAction(`/api/v1/lms/modules/${unitToDelete.id}`, 'DELETE', undefined, 'Deleted unit');
          setUnitToDelete(null);
          await onRefreshCourse(course.id);
        }}
      />

      <Dialog
        isOpen={Boolean(contentToDelete)}
        onClose={() => setContentToDelete(null)}
        title="Delete content item"
        description={`Delete "${contentToDelete?.title}" from this unit?`}
        confirmLabel="Delete content"
        onConfirm={async () => {
          if (!contentToDelete) return;
          await apiAction(`/api/v1/lms/contents/${contentToDelete.id}`, 'DELETE', undefined, 'Deleted content item');
          setContentToDelete(null);
          await onRefreshCourse(course.id);
        }}
      />
    </div>
  );
}
