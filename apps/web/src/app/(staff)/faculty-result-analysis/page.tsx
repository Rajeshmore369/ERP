'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, EmptyState } from '@campus-erp/ui';

type FacultyViewTab = 'courses' | 'paper' | 'question_wise' | 'performance' | 'result_sheet';

export default function FacultyResultAnalysisAppPage() {
  const [tab, setTab] = useState<FacultyViewTab>('courses');
  const [expanded, setExpanded] = useState(false);
  const [courseSearch, setCourseSearch] = useState('');
  const [portal, setPortal] = useState<any>(null);
  const [selectedExamId, setSelectedExamId] = useState('');
  const [examDetail, setExamDetail] = useState<any>(null);
  const [analysis, setAnalysis] = useState<any>(null);
  const [selectedSheetId, setSelectedSheetId] = useState('');
  const [sheetDetail, setSheetDetail] = useState<any>(null);
  const [outcomes, setOutcomes] = useState<any>(null);

  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create / Edit Exam Sheet
  const [createOpen, setCreateOpen] = useState(false);
  const [formOfferingId, setFormOfferingId] = useState('');
  const [formExamName, setFormExamName] = useState('Unit Test 1 — Internal Assessment');
  const [formKind, setFormKind] = useState<'theory' | 'practical'>('theory');
  const [formMaxMarks, setFormMaxMarks] = useState('20.00');

  // Request Result Update
  const [updateReason, setUpdateReason] = useState('');

  // Inline Score Entry
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});

  const loadExam = useCallback(async (id: string) => {
    if (!id) return;
    const [exRes, qaRes] = await Promise.all([
      fetch(`/api/v1/result-analysis/exams/${id}`, { credentials: 'include' }),
      fetch(`/api/v1/result-analysis/exams/${id}/question-wise-analysis`, { credentials: 'include' }),
    ]);
    if (exRes.ok) setExamDetail(await exRes.json());
    if (qaRes.ok) setAnalysis(await qaRes.json());
  }, []);

  const loadSheet = useCallback(async (id: string) => {
    if (!id) return;
    const shRes = await fetch(`/api/v1/result-analysis/result-sheets/${id}`, { credentials: 'include' });
    if (shRes.ok) {
      const sh = await shRes.json();
      setSheetDetail(sh);
      if (sh?.offering_id) {
        const oRes = await fetch(`/api/v1/result-analysis/outcomes?offering_id=${sh.offering_id}`, {
          credentials: 'include',
        });
        if (oRes.ok) setOutcomes(await oRes.json());
      }
    }
  }, []);

  const loadPortal = useCallback(async () => {
    try {
      setError(null);
      const qs = courseSearch.trim() ? `?search=${encodeURIComponent(courseSearch.trim())}` : '';
      const res = await fetch(`/api/v1/result-analysis/faculty/portal${qs}`, { credentials: 'include' });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.detail || b.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      setPortal(data);
      const exId = selectedExamId || data?.exams?.[0]?.id || '';
      if (exId) {
        setSelectedExamId(exId);
        await loadExam(exId);
      }
      const shId = selectedSheetId || data?.result_sheets?.[0]?.id || '';
      if (shId) {
        setSelectedSheetId(shId);
        await loadSheet(shId);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load Faculty Result Analysis portal.');
    }
  }, [courseSearch, selectedExamId, selectedSheetId, loadExam, loadSheet]);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const apiCall = async (url: string, method: string, body?: any, okText?: string) => {
    setError(null);
    setMsg(null);
    const res = await fetch(url, {
      method,
      credentials: 'include',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.detail || json.message || `HTTP ${res.status}`);
      return null;
    }
    if (okText) setMsg(okText);
    return json;
  };

  return (
    <div
      data-testid="faculty-result-analysis-panel"
      className={expanded ? 'fixed inset-0 z-50 overflow-y-auto bg-[#F4F6F3] p-4 space-y-5' : 'space-y-5'}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <PageHeader
          title="Exam management & result analysis (Faculty)"
          purpose={`Phone-friendly Faculty App${
            portal?.faculty?.full_name ? ` — ${portal.faculty.full_name}` : ''
          }: manage internal exams, question papers, question-wise marks, CO final attainment %, slow/advanced learners, and result sheets.`}
        />
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Collapse view' : 'Expand'}
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setFormOfferingId(portal?.courses?.[0]?.offering_id || '');
              setCreateOpen(true);
            }}
          >
            Create exam
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded border border-[#B42318] bg-[#FCE9E7] px-3.5 py-2 text-xs text-[#B42318]">
          {error}
        </div>
      )}
      {msg && (
        <div role="status" className="rounded border border-[#1F7A4D] bg-[#E5F3EB] px-3.5 py-2 text-xs text-[#1F7A4D]">
          {msg}
        </div>
      )}

      {/* Filter & Search by Course Code and Course Name */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm flex flex-wrap items-center gap-2 text-xs">
        <input
          type="search"
          aria-label="Filter and search by course code and course name"
          placeholder="Search by course code or course name..."
          value={courseSearch}
          onChange={(e) => setCourseSearch(e.target.value)}
          className="flex-1 min-w-[200px] rounded border border-[#D5DBD7] px-3 py-1.5"
        />
        <select
          aria-label="Select active exam"
          value={selectedExamId}
          onChange={async (e) => {
            setSelectedExamId(e.target.value);
            await loadExam(e.target.value);
          }}
          className="rounded border border-[#D5DBD7] px-2.5 py-1.5 font-medium"
        >
          {(portal?.exams || []).map((ex: any) => (
            <option key={ex.id} value={ex.id}>
              {ex.course_code} — {ex.name}
            </option>
          ))}
        </select>
      </section>

      {/* Mobile-friendly Sub-Navigation */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'courses', label: 'Subject & Exam Activities' },
          { id: 'paper', label: 'Question Paper' },
          { id: 'question_wise', label: 'Question-wise & CO %' },
          { id: 'performance', label: 'Student Performance' },
          { id: 'result_sheet', label: 'Result Sheet & Outcomes' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as FacultyViewTab)}
            className={`rounded px-3 py-1.5 text-xs font-semibold ${
              tab === t.id
                ? 'bg-[#1E3A5F] text-white'
                : 'bg-white text-[#22272B] border border-[#D5DBD7]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. Subject Dashboard, Course List & Activities of Created Exam */}
      {tab === 'courses' && (
        <section className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(portal?.courses || []).map((c: any) => (
              <div key={c.offering_id} className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1E3A5F]">{c.course_code}</span>
                  <Badge variant="info">{c.term_name}</Badge>
                </div>
                <div className="text-sm font-semibold text-[#22272B]">{c.course_title}</div>
                <div className="text-xs text-[#5D676E]">
                  {c.exams_count} exams · {c.published_sheets_count} published sheets
                </div>
              </div>
            ))}
          </div>

          {examDetail && (
            <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#1E3A5F]">
                    Activities of created exam — {examDetail.name}
                  </h3>
                  <p className="text-xs text-[#5D676E]">
                    Supportive attachments: {(examDetail.attachments || []).map((a: any) => a.file_name).join(', ') || 'None'}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      await apiCall(`/api/v1/result-analysis/exams/${examDetail.id}/toggle-active`, 'POST', {}, 'Updated exam active status.');
                      await loadPortal();
                    }}
                  >
                    {examDetail.is_active === false ? 'Activate exam' : 'Inactive exam'}
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
                {(examDetail.activities || []).map((act: any) => (
                  <div key={act.step} className="rounded border border-[#D5DBD7] p-2.5 bg-[#F4F6F3]/60">
                    <Badge variant={act.completed ? 'success' : 'attention'}>
                      {act.completed ? 'Done' : 'Pending'}
                    </Badge>
                    <div className="mt-1 font-medium text-[#22272B]">{act.step}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 2. Question Paper Overview */}
      {tab === 'paper' && examDetail && (
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#1E3A5F]">
              Question paper — {examDetail.name} ({examDetail.questions?.length || 0} Qs)
            </h3>
            <div className="flex flex-wrap gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  await apiCall(`/api/v1/result-analysis/exams/${examDetail.id}/copy`, 'POST', {}, 'Copied question paper & exam.');
                  await loadPortal();
                }}
              >
                Copy question paper
              </Button>
              <a
                href="/api/v1/result-analysis/paper-questions/import/template"
                className="inline-flex items-center rounded border border-[#D5DBD7] px-2.5 py-1 text-xs font-medium"
              >
                Excel/CSV template
              </a>
            </div>
          </div>
          <ol className="space-y-2 list-decimal pl-5 text-xs">
            {(examDetail.questions || []).map((q: any) => (
              <li key={q.question_id} className="rounded border border-[#D5DBD7] p-2.5">
                <div className="font-medium text-[#22272B]">{q.body}</div>
                <div className="text-[#5D676E] mt-0.5">
                  {q.qtype} · {q.marks} Marks · {q.co_code || 'CO'} · L{q.bloom_level || 2}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* 3. Question-wise Analysis, CO Final Attainment Percentage & Request Result Update */}
      {tab === 'question_wise' && analysis && (
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#1E3A5F]">
              Question-wise analysis & CO final attainment percentage
            </h3>
            <div className="flex flex-wrap gap-1.5">
              <a
                href={`/api/v1/result-analysis/question-scores/export?exam_id=${analysis.exam.id}`}
                className="inline-flex items-center rounded border border-[#D5DBD7] px-2.5 py-1 text-xs font-medium"
              >
                Export CSV
              </a>
            </div>
          </div>

          {/* CO Final Attainment Percentage Cards */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
            {(analysis.short_attainment_report || []).map((co: any) => (
              <div key={co.co_code} className="rounded border border-[#D5DBD7] bg-[#E5F3EB]/40 p-3 flex items-center justify-between">
                <div>
                  <div className="font-bold text-[#1E3A5F]">{co.co_code}</div>
                  <div className="text-[#5D676E]">Direct: {co.direct_attainment_pct}%</div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold text-[#1F7A4D]">
                    CO Final: {co.co_final_attainment_pct}%
                  </div>
                  <Badge variant="success">Level {co.attainment_level}</Badge>
                </div>
              </div>
            ))}
          </div>

          {/* Request Result Update (when published) */}
          {sheetDetail && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-[#D5DBD7] text-xs">
              <input
                type="text"
                aria-label="Faculty result update request reason"
                placeholder="Request result update reason..."
                value={updateReason}
                onChange={(e) => setUpdateReason(e.target.value)}
                className="flex-1 min-w-[180px] rounded border border-[#D5DBD7] px-2.5 py-1.5"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  if (!updateReason.trim()) return;
                  await apiCall(
                    '/api/v1/result-analysis/result-update-requests',
                    'POST',
                    { result_sheet_id: sheetDetail.id, reason: updateReason.trim() },
                    'Submitted result update request.'
                  );
                  setUpdateReason('');
                }}
              >
                Request result update
              </Button>
            </div>
          )}
        </section>
      )}

      {/* 4. Student Performance & Slow/Advanced Learners */}
      {tab === 'performance' && analysis && (
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#1E3A5F]">
              Student performance (Slow: {analysis.kpis.slow_learners_count} · Advanced: {analysis.kpis.advanced_learners_count})
            </h3>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                const entries = (analysis.students || []).map((s: any) => ({
                  student_id: s.student_id,
                  status: s.status === 'absent' ? 'absent' : 'graded',
                  total_marks: scoreDrafts[s.student_id] ?? s.total_marks,
                }));
                await apiCall(
                  '/api/v1/result-analysis/student-performance',
                  'POST',
                  { exam_id: analysis.exam.id, publish: true, entries },
                  'Updated scores and published student performance.'
                );
                await loadExam(analysis.exam.id);
              }}
            >
              Update score & publish
            </Button>
          </div>
          <div className="space-y-2">
            {(analysis.students || []).map((stu: any) => (
              <div
                key={stu.student_id}
                className="rounded border border-[#D5DBD7] p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-[#22272B]">{stu.student_name}</div>
                  <div className="text-[#5D676E]">
                    {stu.roll_no} · {stu.erp_id} · {stu.learner_level}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label={`Score for ${stu.student_name}`}
                    value={scoreDrafts[stu.student_id] ?? stu.total_marks ?? ''}
                    onChange={(e) => setScoreDrafts({ ...scoreDrafts, [stu.student_id]: e.target.value })}
                    className="w-16 rounded border border-[#D5DBD7] px-2 py-1 text-right"
                  />
                  <span>/ {analysis.exam.max_marks}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5. Course/Subject Result Analysis Sheet & Outcome Overview */}
      {tab === 'result_sheet' && (
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
          {!sheetDetail ? (
            <EmptyState
              title="No result sheet configured yet"
              description="Result sheets aggregate internal tests with Summation, Average, Highest, Second Highest, Attendance, and Score Out Of."
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#1E3A5F]">{sheetDetail.title}</h3>
                  <p className="text-xs text-[#5D676E]">
                    Score Out Of: {sheetDetail.score_out_of} · Round Off: {sheetDetail.round_off ?? 'None'} · Avg PO Attainment:{' '}
                    {outcomes?.overall_average_po_attainment || '0.00'}
                  </p>
                </div>
                <a
                  href={`/api/v1/result-analysis/result-sheets/${sheetDetail.id}/export`}
                  className="inline-flex items-center rounded border border-[#D5DBD7] px-2.5 py-1 text-xs font-medium"
                >
                  Export overall performance
                </a>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-[#D5DBD7] text-xs">
                  <thead className="bg-[#F4F6F3] text-left font-semibold text-[#5D676E]">
                    <tr>
                      <th className="px-2.5 py-2">Student</th>
                      <th className="px-2.5 py-2">Sum</th>
                      <th className="px-2.5 py-2">Avg</th>
                      <th className="px-2.5 py-2">Highest</th>
                      <th className="px-2.5 py-2">2nd High</th>
                      <th className="px-2.5 py-2">Att %</th>
                      <th className="px-2.5 py-2">Out Of</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DBD7]">
                    {(sheetDetail.students || []).map((s: any) => (
                      <tr key={s.student_id}>
                        <td className="px-2.5 py-2 font-medium">{s.student_name}</td>
                        <td className="px-2.5 py-2">{s.summation}</td>
                        <td className="px-2.5 py-2">{s.average}</td>
                        <td className="px-2.5 py-2">{s.highest}</td>
                        <td className="px-2.5 py-2">{s.second_highest}</td>
                        <td className="px-2.5 py-2">{s.attendance_pct}%</td>
                        <td className="px-2.5 py-2 font-bold text-[#1E3A5F]">{s.score_out_of_value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* Create Exam SideSheet */}
      <SideSheet isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Create internal exam">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const created = await apiCall(
              '/api/v1/result-analysis/exams',
              'POST',
              {
                offering_id: formOfferingId,
                name: formExamName,
                subject_kind: formKind,
                max_marks: formMaxMarks,
                status: 'published',
                show_result_to_students: true,
              },
              'Created internal exam.'
            );
            setCreateOpen(false);
            if (created?.id) {
              setSelectedExamId(created.id);
              await loadPortal();
            }
          }}
          className="space-y-3 text-xs"
        >
          <div>
            <label className="block font-semibold mb-1">Course</label>
            <select
              required
              value={formOfferingId}
              onChange={(e) => setFormOfferingId(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            >
              {(portal?.courses || []).map((c: any) => (
                <option key={c.offering_id} value={c.offering_id}>
                  {c.course_code} — {c.course_title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Exam title</label>
            <input
              type="text"
              required
              value={formExamName}
              onChange={(e) => setFormExamName(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={formKind}
              onChange={(e) => setFormKind(e.target.value as any)}
              className="rounded border border-[#D5DBD7] px-2.5 py-2"
            >
              <option value="theory">Theory</option>
              <option value="practical">Practical</option>
            </select>
            <input
              type="text"
              value={formMaxMarks}
              onChange={(e) => setFormMaxMarks(e.target.value)}
              className="rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>
          <Button type="submit" variant="primary">
            Save exam
          </Button>
        </form>
      </SideSheet>
    </div>
  );
}
