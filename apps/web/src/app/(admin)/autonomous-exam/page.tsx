'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { PageHeader, Button, Badge, SideSheet, EmptyState } from '@campus-erp/ui';
import { AutonomousExamSettingsTab } from './components/AutonomousExamSettingsTab';
import {
  ExamFormsAndTranscriptsPanel,
  ResultsAndRevaluationPanel,
  LedgersGradeCardsReportsPanel,
} from './components/ResultsLedgersGradeCardsTab';

type AdminAutonomousTab =
  | 'dashboard'
  | 'assessments_exams'
  | 'hall_tickets_seating'
  | 'barcodes_dvs'
  | 'forms_transcripts'
  | 'results_reval'
  | 'ledgers_gradecards'
  | 'settings';

export default function AutonomousExamAdminPage() {
  const [activeTab, setActiveTab] = useState<AdminAutonomousTab>('dashboard');
  const [rolePerspective, setRolePerspective] = useState<'coe' | 'faculty' | 'moderator'>('coe');
  const [loading, setLoading] = useState(true);
  const [moduleDisabledMsg, setModuleDisabledMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Loaded data
  const [overview, setOverview] = useState<any | null>(null);
  const [settings, setSettings] = useState<any | null>(null);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [exams, setExams] = useState<any[]>([]);
  const [hallTickets, setHallTickets] = useState<any[]>([]);
  const [seatingRows, setSeatingRows] = useState<any[]>([]);
  const [packets, setPackets] = useState<any[]>([]);
  const [blindBooklets, setBlindBooklets] = useState<any[]>([]);
  const [moderators, setModerators] = useState<any[]>([]);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [examForms, setExamForms] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [revaluations, setRevaluations] = useState<any[]>([]);
  const [ledgers, setLedgers] = useState<any[]>([]);
  const [gradeCards, setGradeCards] = useState<{ structures: any[]; issues: any[] }>({ structures: [], issues: [] });
  const [transcripts, setTranscripts] = useState<any[]>([]);

  // Dashboard filters
  const [monthFilter, setMonthFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Quick Create / Action state
  const [newAssessmentTitle, setNewAssessmentTitle] = useState('');
  const [newAssessmentFeeRestrict, setNewAssessmentFeeRestrict] = useState(true);
  const [newAssessmentFacultyAdd, setNewAssessmentFacultyAdd] = useState(true);

  const [newExamName, setNewExamName] = useState('');
  const [selectedExamDetail, setSelectedExamDetail] = useState<any | null>(null);

  const [alternativeSeating, setAlternativeSeating] = useState(true);
  const [withoutSeatNumber, setWithoutSeatNumber] = useState(false);

  const [packetNo, setPacketNo] = useState('');
  const [scanBarcode, setScanBarcode] = useState('');
  const [selectedDvsBooklet, setSelectedDvsBooklet] = useState<any | null>(null);
  const [dvsPage, setDvsPage] = useState(1);
  const [dvsLevel, setDvsLevel] = useState(1);
  const [dvsMarks, setDvsMarks] = useState('48');

  const [modFirstName, setModFirstName] = useState('');
  const [modEmail, setModEmail] = useState('');
  const [modOrg, setModOrg] = useState('State Technological University');
  const [modExternal, setModExternal] = useState(true);

  // CSV Import & PDF Print Drawers
  const [csvImportState, setCsvImportState] = useState<{
    kind: 'course_wise' | 'performance' | 'result_grades';
    targetId?: string;
  } | null>(null);
  const [csvContent, setCsvContent] = useState('');
  const [lastImportResult, setLastImportResult] = useState<any | null>(null);
  const [printedPdf, setPrintedPdf] = useState<any | null>(null);

  const notify = useCallback((msg: string, isErr = false) => {
    if (isErr) {
      setError(msg);
      setNotice(null);
    } else {
      setNotice(msg);
      setError(null);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setModuleDisabledMsg(null);
    try {
      const qs = new URLSearchParams();
      if (monthFilter) qs.set('month', monthFilter);
      if (fromDate) qs.set('from_date', fromDate);
      if (toDate) qs.set('to_date', toDate);

      const ovRes = await fetch(`/api/v1/autonomous-exam/overview?${qs.toString()}`);
      if (ovRes.status === 403) {
        const body = await ovRes.json().catch(() => ({}));
        if (body.code === 'MODULE_DISABLED') {
          setModuleDisabledMsg(
            body.message ||
              'Exam Office (Autonomous) is switched off or unavailable for this college type (only Autonomous Colleges and Universities can enable autonomous_exam).'
          );
          setLoading(false);
          return;
        }
      }
      if (!ovRes.ok) {
        const body = await ovRes.json().catch(() => ({}));
        throw new Error(body.message || 'Unable to load Exam Office dashboard');
      }
      const ovBody = await ovRes.json();
      setOverview(ovBody);

      const [
        setRes,
        assRes,
        exRes,
        htRes,
        seatRes,
        pktRes,
        bkRes,
        modRes,
        sugRes,
        efRes,
        resRes,
        revRes,
        ledRes,
        gcRes,
        trRes,
      ] = await Promise.all([
        fetch('/api/v1/autonomous-exam/settings').then((r) => (r.ok ? r.json() : null)),
        fetch('/api/v1/autonomous-exam/assessments').then((r) => (r.ok ? r.json() : { data: [] })),
        fetch('/api/v1/autonomous-exam/exams').then((r) => (r.ok ? r.json() : { data: [] })),
        fetch('/api/v1/autonomous-exam/hall-tickets').then((r) => (r.ok ? r.json() : { data: [] })),
        fetch('/api/v1/autonomous-exam/seating').then((r) => (r.ok ? r.json() : { data: [] })),
        fetch('/api/v1/autonomous-exam/packets').then((r) => (r.ok ? r.json() : { data: [] })),
        fetch('/api/v1/autonomous-exam/moderator/booklets').then((r) => (r.ok ? r.json() : { data: [] })),
        fetch('/api/v1/autonomous-exam/moderators').then((r) => (r.ok ? r.json() : { data: [] })),
        fetch('/api/v1/autonomous-exam/moderator-suggestions').then((r) => (r.ok ? r.json() : { data: [] })),
        fetch('/api/v1/autonomous-exam/exam-forms').then((r) => (r.ok ? r.json() : { data: [] })),
        fetch('/api/v1/autonomous-exam/results').then((r) => (r.ok ? r.json() : { data: [] })),
        fetch('/api/v1/autonomous-exam/revaluations').then((r) => (r.ok ? r.json() : { data: [] })),
        fetch('/api/v1/autonomous-exam/ledgers').then((r) => (r.ok ? r.json() : { data: [] })),
        fetch('/api/v1/autonomous-exam/grade-cards').then((r) => (r.ok ? r.json() : { structures: [], issues: [] })),
        fetch('/api/v1/autonomous-exam/transcripts').then((r) => (r.ok ? r.json() : { data: [] })),
      ]);

      setSettings(setRes);
      setAssessments(assRes.data || []);
      setExams(exRes.data || []);
      setHallTickets(htRes.data || []);
      setSeatingRows(seatRes.data || []);
      setPackets(pktRes.data || []);
      setBlindBooklets(bkRes.data || []);
      setModerators(modRes.data || []);
      setSuggestions(sugRes.data || []);
      setExamForms(efRes.data || []);
      setResults(resRes.data || []);
      setRevaluations(revRes.data || []);
      setLedgers(ledRes.data || []);
      setGradeCards(gcRes || { structures: [], issues: [] });
      setTranscripts(trRes.data || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [monthFilter, fromDate, toDate]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handlePrint = async (document_kind: string, entity_id?: string) => {
    try {
      const res = await fetch('/api/v1/autonomous-exam/print', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document_kind, entity_id }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Print failed');
      setPrintedPdf(body);
    } catch (err: any) {
      notify(err.message, true);
    }
  };

  if (moduleDisabledMsg) {
    return (
      <div data-testid="autonomous-exam-module-disabled" className="max-w-3xl mx-auto py-12">
        <PageHeader
          title="Exam office (autonomous)"
          purpose="Controller of Examinations console for autonomous colleges and universities."
        />
        <div className="bg-white border border-[#D5DBD7] rounded-md p-8 text-center space-y-3">
          <Badge variant="danger">MODULE_DISABLED (403)</Badge>
          <h2 className="text-lg font-bold text-[#22272B]">Exam Office (Autonomous) is not active for this college</h2>
          <p className="text-sm text-[#5D676E]">{moduleDisabledMsg}</p>
        </div>
      </div>
    );
  }

  const kpis = overview?.kpis || {};
  const lookups = overview?.lookups || {};

  return (
    <div data-testid="autonomous-exam-admin-page" className="space-y-6">
      <PageHeader
        title="Exam office (autonomous)"
        purpose="Controller of Examinations: sessions, assessments, exam forms, hall tickets, seating, barcodes, blind DVS evaluation, moderation, results, ledgers, grade cards and transcripts."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Role View Perspective"
              value={rolePerspective}
              onChange={(e) => setRolePerspective(e.target.value as any)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs font-medium bg-white text-[#22272B]"
            >
              <option value="coe">COE Console View</option>
              <option value="faculty">Faculty Assessment View</option>
              <option value="moderator">Moderator Blind DVS View</option>
            </select>
            <Button variant="secondary" size="sm" onClick={() => handlePrint('hall_ticket')}>
              Print hall tickets
            </Button>
          </div>
        }
      />

      {error && (
        <div role="alert" className="bg-[#FCE9E7] border border-[#F7BCB6] text-[#B42318] px-4 py-3 rounded text-sm">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="bg-[#E5F3EB] border border-[#B7DFC9] text-[#1F7A4D] px-4 py-3 rounded text-sm">
          {notice}
        </div>
      )}

      {/* Primary Module Tabs */}
      <div role="tablist" aria-label="Exam Office sections" className="flex flex-wrap gap-1.5 border-b border-[#D5DBD7] pb-2">
        {[
          { id: 'dashboard', label: 'Assessment Dashboard' },
          { id: 'assessments_exams', label: 'Assessments & Exams' },
          { id: 'hall_tickets_seating', label: 'Hall Tickets & Seating' },
          { id: 'barcodes_dvs', label: 'Barcodes, Packets & Blind DVS' },
          { id: 'forms_transcripts', label: 'Exam Forms & Transcripts' },
          { id: 'results_reval', label: 'Results & Re-Evaluation' },
          { id: 'ledgers_gradecards', label: 'Ledgers, Grade Cards & Reports' },
          { id: 'settings', label: 'Settings (24)' },
        ].map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id as AdminAutonomousTab)}
            className={`px-3.5 py-2 rounded-t text-xs sm:text-sm font-medium transition-colors ${
              activeTab === tab.id
                ? 'bg-[#23362F] text-white border-b-2 border-[#E3A21A]'
                : 'bg-white text-[#22272B] border border-[#D5DBD7] hover:bg-[#F4F6F3]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white border border-[#D5DBD7] rounded-md p-12 text-center text-sm text-[#5D676E]">
          Loading Exam Office (Autonomous) data...
        </div>
      ) : (
        <>
          {/* TAB 1: ASSESSMENT DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div data-testid="autonomous-exam-dashboard-tab" className="space-y-6">
              <div className="bg-white border border-[#D5DBD7] rounded-md p-4 flex flex-wrap items-end gap-3">
                <label className="text-xs text-[#5D676E]">
                  Month Filter
                  <input
                    type="month"
                    value={monthFilter}
                    onChange={(e) => setMonthFilter(e.target.value)}
                    className="block border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm text-[#22272B] mt-1"
                  />
                </label>
                <label className="text-xs text-[#5D676E]">
                  From Date
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="block border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm text-[#22272B] mt-1"
                  />
                </label>
                <label className="text-xs text-[#5D676E]">
                  To Date
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="block border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm text-[#22272B] mt-1"
                  />
                </label>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setMonthFilter('');
                    setFromDate('');
                    setToDate('');
                  }}
                >
                  Clear filters
                </Button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {[
                  { label: 'Active Sessions', value: kpis.active_sessions ?? 0 },
                  { label: 'Assessments', value: kpis.total_assessments ?? 0 },
                  { label: 'Autonomous Exams', value: kpis.autonomous_exams ?? 0 },
                  { label: 'Eligible Hall Tickets', value: kpis.eligible_hall_tickets ?? 0 },
                  { label: 'Fee-Blocked Tickets', value: kpis.blocked_hall_tickets ?? 0 },
                  { label: 'Published Results', value: kpis.published_results ?? 0 },
                ].map((card) => (
                  <div key={card.label} className="bg-white border border-[#D5DBD7] rounded-md p-4">
                    <div className="text-xs text-[#5D676E]">{card.label}</div>
                    <div className="text-2xl font-bold text-[#22272B] mt-1">{card.value}</div>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
                <h3 className="text-base font-semibold text-[#22272B]">
                  Question Paper Setter & Answer Sheet Evaluator Matrix
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs uppercase">
                      <tr>
                        <th className="py-2 px-3">Course</th>
                        <th className="py-2 px-3">Exam</th>
                        <th className="py-2 px-3">Question Paper Setter</th>
                        <th className="py-2 px-3">Assigned Answer Sheet Evaluators</th>
                        <th className="py-2 px-3">Booklets</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D5DBD7]">
                      {(overview?.exam_setter_evaluator_matrix || []).map((row: any) => (
                        <tr key={row.exam_id}>
                          <td className="py-2 px-3 font-medium">
                            {row.course_code} — {row.course_title}
                          </td>
                          <td className="py-2 px-3">{row.exam_name}</td>
                          <td className="py-2 px-3">{row.paper_setter_name || 'Unassigned'}</td>
                          <td className="py-2 px-3">{row.evaluator_names || 'Pending assignment'}</td>
                          <td className="py-2 px-3">{row.booklets_count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ASSESSMENTS & EXAMS (COE + FACULTY) */}
          {activeTab === 'assessments_exams' && (
            <div data-testid="autonomous-exam-assessments-tab" className="space-y-6">
              <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
                <h3 className="text-base font-semibold text-[#22272B]">
                  Assessments ({rolePerspective === 'faculty' ? 'Faculty View' : 'COE View'})
                </h3>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    placeholder="New assessment title..."
                    value={newAssessmentTitle}
                    onChange={(e) => setNewAssessmentTitle(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm flex-1 min-w-[220px]"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={newAssessmentFacultyAdd}
                      onChange={(e) => setNewAssessmentFacultyAdd(e.target.checked)}
                    />
                    Faculty can add exams
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={newAssessmentFeeRestrict}
                      onChange={(e) => setNewAssessmentFeeRestrict(e.target.checked)}
                    />
                    Block hall ticket on unpaid fees
                  </label>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      try {
                        const res = await fetch('/api/v1/autonomous-exam/assessments', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            exam_session_id: lookups.exam_sessions?.[0]?.id,
                            assessment_type_id: lookups.assessment_types?.[0]?.id,
                            program_id: lookups.programs?.[0]?.id || null,
                            semester_no: 1,
                            title: newAssessmentTitle,
                            faculty_can_add_exams: newAssessmentFacultyAdd,
                            hall_ticket_fee_restriction: newAssessmentFeeRestrict,
                          }),
                        });
                        const body = await res.json();
                        if (!res.ok) throw new Error(body.message || 'Failed to add assessment');
                        setNewAssessmentTitle('');
                        notify('Assessment created');
                        await loadAll();
                      } catch (err: any) {
                        notify(err.message, true);
                      }
                    }}
                  >
                    Add assessment
                  </Button>
                </div>

                <table className="w-full text-left text-[13px] border-t border-[#D5DBD7]">
                  <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs uppercase">
                    <tr>
                      <th className="py-2 px-3">Assessment Title</th>
                      <th className="py-2 px-3">Session / Sem</th>
                      <th className="py-2 px-3">Fee Restriction</th>
                      <th className="py-2 px-3">Marks Entry Validity</th>
                      <th className="py-2 px-3">Answer Sheet View Validity</th>
                      <th className="py-2 px-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DBD7]">
                    {assessments.map((a: any) => (
                      <tr key={a.id}>
                        <td className="py-2 px-3 font-medium">{a.title}</td>
                        <td className="py-2 px-3">
                          {a.exam_session_title} (Sem {a.semester_no || 1})
                        </td>
                        <td className="py-2 px-3">
                          <Badge variant={a.hall_ticket_fee_restriction ? 'attention' : 'neutral'}>
                            {a.hall_ticket_fee_restriction ? 'Fee Restricted' : 'Open'}
                          </Badge>
                        </td>
                        <td className="py-2 px-3">{a.marks_entry_until_ddmmyyyy || 'Open'}</td>
                        <td className="py-2 px-3">{a.answer_sheet_view_until_ddmmyyyy || 'Open'}</td>
                        <td className="py-2 px-3 flex flex-wrap gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={async () => {
                              const res = await fetch(`/api/v1/autonomous-exam/assessments/${a.id}/generate-hall-tickets`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({}),
                              });
                              const body = await res.json();
                              notify(`Generated ${body.issued_count} eligible & ${body.blocked_count} fee-blocked hall tickets`);
                              await loadAll();
                            }}
                          >
                            Generate hall tickets
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Exams Table */}
              <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-[#22272B]">
                    Autonomous Exams, Question Sets, Performance & CO Attainment
                  </h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="New exam title..."
                      value={newExamName}
                      onChange={(e) => setNewExamName(e.target.value)}
                      className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={async () => {
                        try {
                          const res = await fetch('/api/v1/autonomous-exam/exams', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              assessment_id: assessments[0]?.id,
                              term_id: lookups.terms?.[0]?.id,
                              offering_id: lookups.offerings?.[0]?.id,
                              name: newExamName,
                              max_marks: 60,
                              pass_marks: 24,
                              requires_model_answer: true,
                              set_labels: ['Set A', 'Set B'],
                            }),
                          });
                          const body = await res.json();
                          if (!res.ok) throw new Error(body.message || 'Failed to create exam');
                          setNewExamName('');
                          notify('Exam created with question sets');
                          await loadAll();
                        } catch (err: any) {
                          notify(err.message, true);
                        }
                      }}
                    >
                      Create exam
                    </Button>
                  </div>
                </div>

                <table className="w-full text-left text-[13px] border-t border-[#D5DBD7]">
                  <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs uppercase">
                    <tr>
                      <th className="py-2 px-3">Exam Title</th>
                      <th className="py-2 px-3">Course</th>
                      <th className="py-2 px-3">Sets / Students / Barcodes</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DBD7]">
                    {exams.map((ex: any) => (
                      <tr key={ex.id}>
                        <td className="py-2 px-3 font-medium">{ex.name}</td>
                        <td className="py-2 px-3">
                          {ex.course_code} — {ex.course_title}
                        </td>
                        <td className="py-2 px-3">
                          {ex.sets_count} Sets • {ex.registered_students_count} Students • {ex.barcodes_count} Barcodes
                        </td>
                        <td className="py-2 px-3">
                          <Badge variant={ex.status === 'locked' ? 'attention' : 'info'}>{ex.status}</Badge>
                        </td>
                        <td className="py-2 px-3 flex flex-wrap gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={async () => {
                              const res = await fetch(`/api/v1/autonomous-exam/exams/${ex.id}`);
                              setSelectedExamDetail(await res.json());
                            }}
                          >
                            Exam details & sets
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setCsvImportState({ kind: 'performance', targetId: ex.id })}
                          >
                            Import marks CSV
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => handlePrint('question_paper', ex.id)}>
                            Print QP PDF
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: HALL TICKETS & SEATING ARRANGEMENTS */}
          {activeTab === 'hall_tickets_seating' && (
            <div data-testid="autonomous-exam-seating-tab" className="space-y-6">
              <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
                <h3 className="text-base font-semibold text-[#22272B]">
                  Hall Tickets Register (Fee Restriction & Detention Remarks)
                </h3>
                <table className="w-full text-left text-[13px] border-t border-[#D5DBD7]">
                  <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs uppercase">
                    <tr>
                      <th className="py-2 px-3">PRN</th>
                      <th className="py-2 px-3">Student Name</th>
                      <th className="py-2 px-3">Exam / Semester</th>
                      <th className="py-2 px-3">Eligibility</th>
                      <th className="py-2 px-3">Block / Detention Remark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DBD7]">
                    {hallTickets.map((ht: any) => (
                      <tr key={ht.id}>
                        <td className="py-2 px-3 font-mono">{ht.prn}</td>
                        <td className="py-2 px-3 font-medium">{ht.student_name}</td>
                        <td className="py-2 px-3">
                          {ht.exam_name} (Sem {ht.semester_no || 1})
                        </td>
                        <td className="py-2 px-3">
                          <Badge variant={ht.eligible ? 'success' : 'danger'}>
                            {ht.eligible ? 'Eligible' : 'Blocked'}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-[#5D676E]">
                          {ht.block_reason || ht.detention_remark || 'Cleared'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-[#22272B]">
                      Seating Arrangements (Standard, Unnumbered & Alternative Multi-Program)
                    </h3>
                    <p className="text-xs text-[#5D676E]">
                      Centralized student count retrieval across selected exams with subject-interleaved alternative seating.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        checked={alternativeSeating}
                        onChange={(e) => setAlternativeSeating(e.target.checked)}
                      />
                      Alternative multi-subject seating
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        checked={withoutSeatNumber}
                        onChange={(e) => setWithoutSeatNumber(e.target.checked)}
                      />
                      Without seat number
                    </label>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={async () => {
                        const hallIds = (lookups.exam_halls || []).map((h: any) => h.id);
                        const res = await fetch('/api/v1/autonomous-exam/seating/generate', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            assessment_id: assessments[0]?.id,
                            hall_ids: hallIds,
                            alternative_seating: alternativeSeating,
                            without_seat_number: withoutSeatNumber,
                          }),
                        });
                        const body = await res.json();
                        if (!res.ok) return notify(body.message || 'Seating failed', true);
                        notify(`Assigned ${body.assigned_count} seats (centralized count: ${body.centralized_student_count})`);
                        await loadAll();
                      }}
                    >
                      Generate seating
                    </Button>
                    <a
                      href="/api/v1/autonomous-exam/seating/export"
                      className="px-3 py-1.5 rounded border border-[#D5DBD7] bg-white text-xs font-medium text-[#22272B]"
                    >
                      Export seating CSV
                    </a>
                  </div>
                </div>

                <table className="w-full text-left text-[13px] border-t border-[#D5DBD7]">
                  <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs uppercase">
                    <tr>
                      <th className="py-2 px-3">Building / Hall</th>
                      <th className="py-2 px-3">Seat</th>
                      <th className="py-2 px-3">PRN</th>
                      <th className="py-2 px-3">Student</th>
                      <th className="py-2 px-3">Course / Exam</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DBD7]">
                    {seatingRows.map((s: any) => (
                      <tr key={s.attempt_id}>
                        <td className="py-2 px-3">
                          {s.building_name || 'Campus'} — {s.hall_name}
                        </td>
                        <td className="py-2 px-3 font-mono font-semibold">{s.seat_number}</td>
                        <td className="py-2 px-3">{s.prn}</td>
                        <td className="py-2 px-3">{s.student_name}</td>
                        <td className="py-2 px-3">
                          {s.course_code} — {s.exam_name}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: BARCODES, ANSWER SHEET PACKETS & BLIND DVS MODERATION */}
          {activeTab === 'barcodes_dvs' && (
            <div data-testid="autonomous-exam-dvs-tab" className="space-y-6">
              {/* Blind DVS Booklets Table */}
              <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-[#22272B]">
                      Blind Answer Booklet Evaluation & VTU Multi-Level Moderation (L1 / L2 / L3)
                    </h3>
                    <p className="text-xs text-[#5D676E]">
                      Evaluators inspect scripts strictly by Barcode & Dummy Number — student identity is masked throughout evaluation.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {exams[0] && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          const res = await fetch(`/api/v1/autonomous-exam/exams/${exams[0].id}/barcodes`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({}),
                          });
                          const body = await res.json();
                          notify(`Generated ${body.count} blind barcodes & dummy numbers`);
                          await loadAll();
                        }}
                      >
                        Generate answer sheet barcodes
                      </Button>
                    )}
                    <Button variant="secondary" size="sm" onClick={() => handlePrint('barcode')}>
                      Print barcode stickers
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    placeholder="Enter barcode to upload scanned answer booklet..."
                    value={scanBarcode}
                    onChange={(e) => setScanBarcode(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm flex-1"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      try {
                        const res = await fetch('/api/v1/autonomous-exam/booklets/upload-scan', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ barcode: scanBarcode, pages: 16 }),
                        });
                        const body = await res.json();
                        if (!res.ok) throw new Error(body.message || 'Scan upload failed');
                        setScanBarcode('');
                        notify(`Uploaded scanned PDF for barcode ${body.barcode}`);
                        await loadAll();
                      } catch (err: any) {
                        notify(err.message, true);
                      }
                    }}
                  >
                    Upload answer sheet scan
                  </Button>
                </div>

                <table className="w-full text-left text-[13px] border-t border-[#D5DBD7]">
                  <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs uppercase">
                    <tr>
                      <th className="py-2 px-3">Barcode</th>
                      <th className="py-2 px-3">Dummy Number</th>
                      <th className="py-2 px-3">Packet</th>
                      <th className="py-2 px-3">Course / Max Marks</th>
                      <th className="py-2 px-3">L1 / L2 / Confirmed Marks</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Blind DVS Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DBD7]">
                    {blindBooklets.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-[#5D676E]">
                          No coded answer booklets yet. Generate barcodes above to start blind evaluation.
                        </td>
                      </tr>
                    ) : (
                      blindBooklets.map((bk: any) => (
                        <tr key={bk.booklet_id}>
                          <td className="py-2 px-3 font-mono font-semibold">{bk.barcode}</td>
                          <td className="py-2 px-3 font-mono">{bk.dummy_no}</td>
                          <td className="py-2 px-3">{bk.packet_no || 'Unpacked'}</td>
                          <td className="py-2 px-3">
                            {bk.course_code} ({bk.max_marks}M)
                          </td>
                          <td className="py-2 px-3">
                            L1: {bk.annotations?.l1_marks ?? '--'} | L2: {bk.annotations?.l2_marks ?? '--'} | Final:{' '}
                            <strong>{bk.evaluated_marks ?? '--'}</strong>
                          </td>
                          <td className="py-2 px-3">
                            <Badge variant={bk.status === 'moderated' || bk.status === 'decoded' ? 'success' : 'info'}>
                              {bk.status}
                            </Badge>
                          </td>
                          <td className="py-2 px-3">
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                setSelectedDvsBooklet(bk);
                                setDvsPage(1);
                                setDvsMarks(String(bk.evaluated_marks || '48'));
                              }}
                            >
                              Open DVS preview
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Answer Sheet Packets & Moderators */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
                  <h3 className="text-base font-semibold text-[#22272B]">Answer Sheet Packets</h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Packet No (e.g. PKT-CS-02)"
                      value={packetNo}
                      onChange={(e) => setPacketNo(e.target.value)}
                      className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm flex-1"
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={async () => {
                        try {
                          const res = await fetch('/api/v1/autonomous-exam/packets', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              exam_id: exams[0]?.id,
                              packet_no: packetNo,
                              moderator_id: moderators[0]?.id || null,
                            }),
                          });
                          const body = await res.json();
                          if (!res.ok) throw new Error(body.message || 'Packet failed');
                          setPacketNo('');
                          notify('Answer sheet packet created');
                          await loadAll();
                        } catch (err: any) {
                          notify(err.message, true);
                        }
                      }}
                    >
                      Add packet
                    </Button>
                  </div>
                  <ul className="divide-y divide-[#D5DBD7] text-xs">
                    {packets.map((p: any) => (
                      <li key={p.id} className="py-2 flex items-center justify-between">
                        <span>
                          <strong>{p.packet_no}</strong> — {p.course_code} ({p.sheet_count} sheets) •{' '}
                          {p.moderator_name || 'Unassigned'}
                        </span>
                        <Badge variant={p.is_locked ? 'attention' : 'success'}>
                          {p.is_locked ? 'Locked' : 'Open'}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
                  <h3 className="text-base font-semibold text-[#22272B]">
                    Moderator Management & Resend Credentials ({suggestions.length} Suggestions)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Moderator name"
                      value={modFirstName}
                      onChange={(e) => setModFirstName(e.target.value)}
                      className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
                    />
                    <input
                      type="email"
                      placeholder="Email"
                      value={modEmail}
                      onChange={(e) => setModEmail(e.target.value)}
                      className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
                    />
                    <input
                      type="text"
                      placeholder="University / Org"
                      value={modOrg}
                      onChange={(e) => setModOrg(e.target.value)}
                      className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-1.5 text-xs">
                      <input type="checkbox" checked={modExternal} onChange={(e) => setModExternal(e.target.checked)} />
                      External Moderator
                    </label>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={async () => {
                        try {
                          const res = await fetch('/api/v1/autonomous-exam/moderators', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              first_name: modFirstName,
                              email: modEmail,
                              organisation: modOrg,
                              is_external: modExternal,
                            }),
                          });
                          const body = await res.json();
                          if (!res.ok) throw new Error(body.message || 'Failed to add moderator');
                          setModFirstName('');
                          setModEmail('');
                          notify('Moderator registered');
                          await loadAll();
                        } catch (err: any) {
                          notify(err.message, true);
                        }
                      }}
                    >
                      Add moderator
                    </Button>
                  </div>

                  <ul className="divide-y divide-[#D5DBD7] text-xs">
                    {moderators.map((m: any) => (
                      <li key={m.id} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-medium">
                            {m.full_name} ({m.is_external ? 'External' : 'Internal'})
                          </div>
                          <div className="text-[#5D676E]">
                            {m.organisation || 'Campus Faculty'} • {m.email}
                          </div>
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={async () => {
                            await fetch('/api/v1/autonomous-exam/emails/send', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ purpose: 'moderator_credentials', moderator_id: m.id }),
                            });
                            notify(`Sent Resend login credentials to ${m.full_name}`);
                            await loadAll();
                          }}
                        >
                          Send credentials
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: EXAM FORMS & TRANSCRIPTS */}
          {activeTab === 'forms_transcripts' && (
            <ExamFormsAndTranscriptsPanel
              examForms={examForms}
              transcripts={transcripts}
              sessions={lookups.exam_sessions || []}
              onRefresh={loadAll}
              onPrint={handlePrint}
              notify={notify}
            />
          )}

          {/* TAB 6: RESULTS & RE-EVALUATION */}
          {activeTab === 'results_reval' && (
            <ResultsAndRevaluationPanel
              results={results}
              revaluations={revaluations}
              sessions={lookups.exam_sessions || []}
              assessments={assessments}
              moderators={moderators}
              onRefresh={loadAll}
              onPrint={handlePrint}
              onOpenCsvImport={(kind, targetId) => setCsvImportState({ kind, targetId })}
              notify={notify}
            />
          )}

          {/* TAB 7: LEDGERS, GRADE CARDS & REPORTS */}
          {activeTab === 'ledgers_gradecards' && (
            <LedgersGradeCardsReportsPanel
              ledgers={ledgers}
              gradeCards={gradeCards}
              results={results}
              settings={settings}
              onRefresh={loadAll}
              onPrint={handlePrint}
              notify={notify}
            />
          )}

          {/* TAB 8: SETTINGS (24 SUB-MODULES) */}
          {activeTab === 'settings' && (
            <AutonomousExamSettingsTab
              settings={settings}
              onRefresh={loadAll}
              notify={notify}
              onOpenCsvImport={(kind) => setCsvImportState({ kind })}
            />
          )}
        </>
      )}

      {/* Blind DVS Answer Sheet Preview Navigation Drawer */}
      <SideSheet
        isOpen={Boolean(selectedDvsBooklet)}
        onClose={() => setSelectedDvsBooklet(null)}
        title={
          selectedDvsBooklet
            ? `Blind DVS Evaluation — ${selectedDvsBooklet.barcode} (${selectedDvsBooklet.dummy_no})`
            : 'Blind DVS Evaluation'
        }
        subtitle="Student identity masked • Navigate scanned booklet pages and record L1/L2/L3 evaluation marks"
      >
        {selectedDvsBooklet && (
          <div data-testid="blind-dvs-preview-drawer" className="space-y-4 text-xs">
            <div className="bg-[#F4F6F3] border border-[#D5DBD7] rounded p-3 flex items-center justify-between">
              <span>
                Page <strong>{dvsPage}</strong> of {selectedDvsBooklet.annotations?.pages || 16}
              </span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={dvsPage <= 1} onClick={() => setDvsPage((p) => p - 1)}>
                  Previous page
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={dvsPage >= (selectedDvsBooklet.annotations?.pages || 16)}
                  onClick={() => setDvsPage((p) => p + 1)}
                >
                  Next page
                </Button>
              </div>
            </div>

            <div className="border border-[#D5DBD7] rounded p-6 bg-white text-center text-[#5D676E]">
              Scanned Answer Script Canvas — Page {dvsPage} ({selectedDvsBooklet.course_code}, Max{' '}
              {selectedDvsBooklet.max_marks} Marks)
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                Valuation Level
                <select
                  value={dvsLevel}
                  onChange={(e) => setDvsLevel(Number(e.target.value))}
                  className="w-full border border-[#D5DBD7] rounded px-2 py-1.5 mt-1"
                >
                  <option value={1}>Level 1 (First Valuation)</option>
                  <option value={2}>Level 2 (Second Moderation)</option>
                  <option value={3}>Level 3 (Third Tie-Break Valuation)</option>
                </select>
              </label>
              <label className="block">
                Awarded Marks
                <input
                  type="number"
                  value={dvsMarks}
                  onChange={(e) => setDvsMarks(e.target.value)}
                  className="w-full border border-[#D5DBD7] rounded px-2 py-1.5 mt-1"
                />
              </label>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  const res = await fetch(
                    `/api/v1/autonomous-exam/moderator/booklets/${encodeURIComponent(selectedDvsBooklet.barcode)}/evaluate`,
                    {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        level: dvsLevel,
                        marks: Number(dvsMarks),
                        moderator_id: moderators[0]?.id || null,
                      }),
                    }
                  );
                  const body = await res.json();
                  if (!res.ok) throw new Error(body.message || 'Evaluation failed');
                  notify(
                    `Saved L${dvsLevel} blind marks (${body.evaluated_marks})${
                      body.requires_l3_valuation ? ' — L3 third valuation triggered!' : ''
                    }`
                  );
                  setSelectedDvsBooklet(null);
                  await loadAll();
                } catch (err: any) {
                  notify(err.message, true);
                }
              }}
            >
              Confirm blind evaluation marks
            </Button>
          </div>
        )}
      </SideSheet>

      {/* Exam Details & Sets Drawer */}
      <SideSheet
        isOpen={Boolean(selectedExamDetail)}
        onClose={() => setSelectedExamDetail(null)}
        title={selectedExamDetail ? selectedExamDetail.name : 'Exam Details'}
        subtitle="Question Sets, Auto QP Generation, Secure Approver Review, Registered Students & CO Attainment"
      >
        {selectedExamDetail && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  await fetch(`/api/v1/autonomous-exam/exams/${selectedExamDetail.id}/register-students`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ from_academic_planning: true }),
                  });
                  const refreshed = await fetch(`/api/v1/autonomous-exam/exams/${selectedExamDetail.id}`).then((r) => r.json());
                  setSelectedExamDetail(refreshed);
                  notify('Registered students from Academic Planning');
                  await loadAll();
                }}
              >
                Register students from Academic Planning
              </Button>
              {selectedExamDetail.sets?.[0] && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    await fetch(
                      `/api/v1/autonomous-exam/exams/${selectedExamDetail.id}/sets/${selectedExamDetail.sets[0].id}/auto-generate`,
                      {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({}),
                      }
                    );
                    const refreshed = await fetch(`/api/v1/autonomous-exam/exams/${selectedExamDetail.id}`).then((r) =>
                      r.json()
                    );
                    setSelectedExamDetail(refreshed);
                    notify('Auto-generated questions from Question Bank');
                  }}
                >
                  Auto-generate QP from Question Bank
                </Button>
              )}
            </div>

            <div>
              <h4 className="font-semibold text-[#22272B] mb-1">Question Paper Sets & Approver Status</h4>
              {(selectedExamDetail.sets || []).map((s: any) => (
                <div key={s.id} className="border border-[#D5DBD7] rounded p-2 mb-2">
                  <div className="flex justify-between items-center">
                    <strong>
                      {s.label} ({s.questions?.length || 0} questions)
                    </strong>
                    <Badge variant={s.review_status === 'approved' ? 'success' : 'attention'}>
                      {s.review_status || 'pending review'}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>

            <div>
              <h4 className="font-semibold text-[#22272B] mb-1">Registered Students ({selectedExamDetail.registered_students?.length || 0})</h4>
              <ul className="divide-y divide-[#D5DBD7]">
                {(selectedExamDetail.registered_students || []).map((st: any) => (
                  <li key={st.attempt_id} className="py-1.5 flex justify-between">
                    <span>
                      {st.prn} — {st.student_name}
                    </span>
                    <span>
                      {st.status} • Marks: <strong>{st.total_marks ?? '--'}</strong>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </SideSheet>

      {/* CSV Import Drawer with Template Download & Error Report */}
      <SideSheet
        isOpen={Boolean(csvImportState)}
        onClose={() => {
          setCsvImportState(null);
          setLastImportResult(null);
          setCsvContent('');
        }}
        title="CSV Bulk Import"
        subtitle="Download CSV template, upload rows, and download validation error report if any row fails"
      >
        {csvImportState && (
          <div className="space-y-4 text-xs">
            <a
              href={
                csvImportState.kind === 'course_wise'
                  ? '/api/v1/autonomous-exam/settings/course-wise/import/template'
                  : csvImportState.kind === 'result_grades'
                  ? '/api/v1/autonomous-exam/results/import/template'
                  : `/api/v1/autonomous-exam/exams/${csvImportState.targetId || '1'}/performance/import/template`
              }
              className="inline-block px-3 py-1.5 rounded border border-[#D5DBD7] bg-[#F4F6F3] font-medium text-[#1E3A5F]"
            >
              Download CSV template
            </a>
            <textarea
              rows={6}
              placeholder="Paste CSV content here..."
              value={csvContent}
              onChange={(e) => setCsvContent(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded p-2 font-mono text-xs"
            />
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                const url =
                  csvImportState.kind === 'course_wise'
                    ? '/api/v1/autonomous-exam/settings/course-wise/import'
                    : csvImportState.kind === 'result_grades'
                    ? `/api/v1/autonomous-exam/results/${csvImportState.targetId}/import`
                    : `/api/v1/autonomous-exam/exams/${csvImportState.targetId}/performance/import`;
                const res = await fetch(url, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ csv: csvContent }),
                });
                const body = await res.json();
                if (!res.ok) return notify(body.message || 'Import failed', true);
                setLastImportResult(body);
                notify(`Imported ${body.ok_rows} rows (${body.error_rows} errors)`);
                await loadAll();
              }}
            >
              Run CSV import
            </Button>

            {lastImportResult && lastImportResult.error_rows > 0 && (
              <div className="border border-[#F7BCB6] bg-[#FCE9E7] p-3 rounded space-y-2">
                <div className="font-semibold text-[#B42318]">
                  {lastImportResult.error_rows} validation error(s) detected
                </div>
                <a
                  href={`/api/v1/autonomous-exam/import-jobs/${lastImportResult.import_job_id}/errors`}
                  className="underline font-medium text-[#B42318]"
                >
                  Download error CSV report
                </a>
              </div>
            )}
          </div>
        )}
      </SideSheet>

      {/* Rendered PDF Preview Drawer */}
      <SideSheet
        isOpen={Boolean(printedPdf)}
        onClose={() => setPrintedPdf(null)}
        title={printedPdf ? `Rendered PDF — ${printedPdf.document_kind}` : 'Rendered PDF'}
        subtitle="Generated from editable document_template via PDF worker"
      >
        {printedPdf && (
          <div className="space-y-3 text-xs">
            <div className="flex justify-between items-center bg-[#F4F6F3] p-2.5 rounded border border-[#D5DBD7]">
              <span>{printedPdf.file_name}</span>
              <Badge variant="success">{printedPdf.byte_length} bytes</Badge>
            </div>
            <div
              className="border border-[#D5DBD7] rounded p-4 bg-white"
              dangerouslySetInnerHTML={{ __html: printedPdf.rendered_html || '' }}
            />
          </div>
        )}
      </SideSheet>
    </div>
  );
}
