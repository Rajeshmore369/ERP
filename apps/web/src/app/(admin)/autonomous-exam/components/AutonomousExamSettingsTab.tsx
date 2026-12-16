'use client';

import React, { useState } from 'react';
import { Button, Badge, SideSheet } from '@campus-erp/ui';

const RESULT_TEMPLATE_OPERATIONS = [
  { value: 'obtained_score', label: 'Obtained Score' },
  { value: 'sum', label: 'Sum' },
  { value: 'average', label: 'Average' },
  { value: 'percentage_of', label: 'Percentage Of' },
  { value: 'total_exam_marks', label: 'Total Exam Marks' },
  { value: 'exam_marks', label: 'Exam Marks' },
  { value: 'marks_out_of', label: 'Marks Out Of' },
  { value: 'percentage', label: 'Percentage' },
  { value: 'highest', label: 'Highest' },
  { value: 'second_highest', label: 'Second Highest' },
  { value: 'lowest', label: 'Lowest' },
  { value: 'conditional', label: 'Conditional Column Value' },
  { value: 'latest_value', label: 'Latest Value From Selected Columns' },
  { value: 'division', label: 'Division' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'multiply_columns', label: 'Multiply Columns' },
  { value: 'pass', label: 'Pass' },
  { value: 'pass_with_grace', label: 'Pass/Fail Status With Grace Marks' },
  { value: 'grade', label: 'Grade' },
  { value: 'course_credits', label: 'Course Credits' },
  { value: 'obtained_credits', label: 'Obtained Credits' },
  { value: 'obtained_credits_custom', label: 'Obtained Credits With Custom Exam Type' },
  { value: 'grade_point', label: 'Grade Points' },
  { value: 'credits_earned', label: 'Credits Earned' },
  { value: 'combined_pass', label: 'Combined Pass' },
  { value: 'combined_pass_custom', label: 'Combined Pass With Custom Exam Type' },
  { value: 'applied_grace_marks', label: 'Applied Grace Marks' },
  { value: 'applied_grace_symbol', label: 'Applied Grace Symbol' },
  { value: 'template_pass', label: 'Template Configuration (Pass)' },
  { value: 'template_cgpa', label: 'Template Configuration (CGPA)' },
];

type SettingsSection =
  | 'sessions'
  | 'types_lookups'
  | 'seating_locations'
  | 'fees_grace_passing'
  | 'grading_templates'
  | 'course_wise'
  | 'qp_moderation_approvers'
  | 'doc_templates_access';

export function AutonomousExamSettingsTab({
  settings,
  onRefresh,
  notify,
  onOpenCsvImport,
}: {
  settings: any;
  onRefresh: () => Promise<void>;
  notify: (msg: string, isErr?: boolean) => void;
  onOpenCsvImport: (kind: 'course_wise' | 'performance' | 'result_grades') => void;
}) {
  const [section, setSection] = useState<SettingsSection>('sessions');

  // Forms state
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionMonthYear, setSessionMonthYear] = useState('2027-05-01');
  const [sessionAyId, setSessionAyId] = useState('');

  const [atName, setAtName] = useState('');
  const [atExternal, setAtExternal] = useState(true);

  const [lookupList, setLookupList] = useState<'result_type' | 'grade_card_remark' | 'assessment_exam_type'>('result_type');
  const [lookupLabel, setLookupLabel] = useState('');

  const [bldgName, setBldgName] = useState('');
  const [bldgFloors, setBldgFloors] = useState(3);
  const [hallName, setHallName] = useState('');
  const [hallRows, setHallRows] = useState(6);
  const [hallCols, setHallCols] = useState(5);
  const [hallBldgId, setHallBldgId] = useState('');

  const [feeKind, setFeeKind] = useState<'exam' | 'revaluation' | 'photocopy' | 'transcript' | 'late_fee'>('exam');
  const [feeName, setFeeName] = useState('');
  const [feeAmount, setFeeAmount] = useState('500.00');
  const [feePer, setFeePer] = useState<'form' | 'course' | 'credit' | 'page'>('form');

  const [graceType, setGraceType] = useState('passing');
  const [graceMaxCourse, setGraceMaxCourse] = useState(5);
  const [graceMaxTerm, setGraceMaxTerm] = useState(10);

  const [passTitle, setPassTitle] = useState('');
  const [passYearNo, setPassYearNo] = useState(1);
  const [passMinPct, setPassMinPct] = useState(40);

  const [gpName, setGpName] = useState('');
  const [gpKind, setGpKind] = useState<'absolute' | 'relative'>('relative');
  const [gpFormula, setGpFormula] = useState<'mean_sd' | 'm_based' | 'median_mad' | 'box_cox'>('mean_sd');

  const [penaltyName, setPenaltyName] = useState('');
  const [penaltyMaxGrade, setPenaltyMaxGrade] = useState('B+');
  const [penaltyMaxGp, setPenaltyMaxGp] = useState('7.0');

  const [rtName, setRtName] = useState('');
  const [rtColName, setRtColName] = useState('Weighted Total');
  const [rtColOp, setRtColOp] = useState('sum');

  const [cesCourseId, setCesCourseId] = useState('');
  const [cesAtId, setCesAtId] = useState('');
  const [cesSgpa, setCesSgpa] = useState(true);
  const [cesExcludeCreditSgpa, setCesExcludeCreditSgpa] = useState(false);
  const [cesRegFee, setCesRegFee] = useState('350.00');
  const [cesBackFee, setCesBackFee] = useState('500.00');
  const [cesCredits, setCesCredits] = useState('4.0');

  const [qppName, setQppName] = useState('');
  const [qppTotalMarks, setQppTotalMarks] = useState('60');

  const [mcName, setMcName] = useState('');
  const [mcDiffPct, setMcDiffPct] = useState(15);

  const [tmplKind, setTmplKind] = useState('hall_ticket');
  const [tmplName, setTmplName] = useState('');
  const [tmplBody, setTmplBody] = useState('<div><h3>{{institute_name}}</h3>{{content_html}}</div>');
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);

  const [grantScreen, setGrantScreen] = useState('autonomous_exam.moderator_suggestion');
  const [grantUserId, setGrantUserId] = useState('');

  const [approverSubject, setApproverSubject] = useState<'exam_result' | 'question_paper' | 'transcript_request'>('exam_result');
  const [approverUserId, setApproverUserId] = useState('');

  const apiPost = async (path: string, body: any, method = 'POST') => {
    const res = await fetch(`/api/v1/autonomous-exam${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Action failed');
    return data;
  };

  const general = settings?.general_settings || {};
  const ref = settings?.reference_data || {};

  return (
    <div data-testid="autonomous-exam-settings-tab" className="space-y-6">
      {/* General Toggles Bar */}
      <div className="bg-white border border-[#D5DBD7] rounded-md p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-[#22272B]">Controller of Examinations Master Switches</h3>
          <p className="text-xs text-[#5D676E]">
            Configure grace ordinance activation, DVS answer-sheet download/print permissions, barcode delegation, and PRN+DOB authentication.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-xs">
          {[
            { key: 'grace_marks_enabled', label: 'Grace Marks Ordinance' },
            { key: 'allow_evaluated_sheet_download', label: 'Evaluated Sheet Download' },
            { key: 'allow_evaluated_sheet_print', label: 'Evaluated Sheet Print' },
            { key: 'delegate_barcode_generation', label: 'Delegate Barcode Generation' },
            { key: 'prn_dob_public_result_auth', label: 'PRN & DOB Public Auth' },
          ].map((sw) => (
            <label key={sw.key} className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-[#D5DBD7] bg-[#F4F6F3] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(general[sw.key])}
                onChange={async (e) => {
                  try {
                    await apiPost('/settings/general', { [sw.key]: e.target.checked }, 'PUT');
                    notify(`Updated ${sw.label}`);
                    await onRefresh();
                  } catch (err: any) {
                    notify(err.message, true);
                  }
                }}
              />
              <span className="font-medium text-[#22272B]">{sw.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Sub-navigation across all 24 Settings sub-modules */}
      <div className="flex flex-wrap gap-2 border-b border-[#D5DBD7] pb-3">
        {[
          { id: 'sessions', label: 'Examination Sessions' },
          { id: 'types_lookups', label: 'Assessment, Exam & Result Types + Remarks' },
          { id: 'seating_locations', label: 'Seating Locations (Buildings & Halls)' },
          { id: 'fees_grace_passing', label: 'Fee Heads, Grace Marks & Passing Rules' },
          { id: 'grading_templates', label: 'Grade Patterns, Penalties & Result Templates' },
          { id: 'course_wise', label: 'Course-Wise Exam Settings' },
          { id: 'qp_moderation_approvers', label: 'QP Patterns, Moderation Criteria & Approvers' },
          { id: 'doc_templates_access', label: 'Hall Ticket, Barcode, Receipt Templates & Grant Access' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id as SettingsSection)}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
              section === tab.id
                ? 'bg-[#1E3A5F] text-white'
                : 'bg-white text-[#22272B] border border-[#D5DBD7] hover:bg-[#F4F6F3]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 1. Examination Sessions */}
      {section === 'sessions' && (
        <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
          <h3 className="text-base font-semibold text-[#22272B]">Setting — Examination Session</h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              aria-label="Academic Year"
              value={sessionAyId || ref.academic_years?.[0]?.id || ''}
              onChange={(e) => setSessionAyId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-2 text-sm"
            >
              {(ref.academic_years || []).map((ay: any) => (
                <option key={ay.id} value={ay.id}>
                  {ay.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Session title (e.g. Apr-May 2027 Even Sem)"
              value={sessionTitle}
              onChange={(e) => setSessionTitle(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-2 text-sm sm:col-span-2"
            />
            <div className="flex gap-2">
              <input
                type="date"
                aria-label="Session Month Year"
                value={sessionMonthYear}
                onChange={(e) => setSessionMonthYear(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2 py-2 text-sm flex-1"
              />
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  try {
                    await apiPost('/sessions', {
                      academic_year_id: sessionAyId || ref.academic_years?.[0]?.id,
                      title: sessionTitle,
                      month_year: sessionMonthYear,
                    });
                    setSessionTitle('');
                    notify('Examination session created');
                    await onRefresh();
                  } catch (err: any) {
                    notify(err.message, true);
                  }
                }}
              >
                Add session
              </Button>
            </div>
          </div>

          <table className="w-full text-left text-[13px] border-t border-[#D5DBD7]">
            <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs uppercase">
              <tr>
                <th className="py-2 px-3">Title</th>
                <th className="py-2 px-3">Academic Year</th>
                <th className="py-2 px-3">Month / Year</th>
                <th className="py-2 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {(settings?.exam_sessions || []).map((s: any) => (
                <tr key={s.id}>
                  <td className="py-2 px-3 font-medium">{s.title}</td>
                  <td className="py-2 px-3">{s.academic_year_label}</td>
                  <td className="py-2 px-3">{s.month_year || '--'}</td>
                  <td className="py-2 px-3">
                    <Badge variant={s.is_active ? 'success' : 'neutral'}>{s.is_active ? 'Active' : 'Inactive'}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 2. Assessment Types, Assessment Exam Types, Result Types & Grade Card Remarks */}
      {section === 'types_lookups' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
            <h3 className="text-base font-semibold text-[#22272B]">Setting — Assessment Type</h3>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="Assessment type name"
                value={atName}
                onChange={(e) => setAtName(e.target.value)}
                className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm flex-1"
              />
              <label className="inline-flex items-center gap-1.5 text-xs">
                <input type="checkbox" checked={atExternal} onChange={(e) => setAtExternal(e.target.checked)} />
                External
              </label>
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  try {
                    await apiPost('/assessment-types', { name: atName, is_external: atExternal });
                    setAtName('');
                    notify('Assessment type saved');
                    await onRefresh();
                  } catch (err: any) {
                    notify(err.message, true);
                  }
                }}
              >
                Add type
              </Button>
            </div>
            <ul className="divide-y divide-[#D5DBD7] text-sm">
              {(settings?.assessment_types || []).map((at: any) => (
                <li key={at.id} className="py-2 flex items-center justify-between">
                  <span>{at.name}</span>
                  <Badge variant={at.is_external ? 'info' : 'neutral'}>{at.is_external ? 'External' : 'Internal'}</Badge>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
            <h3 className="text-base font-semibold text-[#22272B]">
              Result Types, Assessment Exam Types & Grade Card Remark Library
            </h3>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Master list selector"
                value={lookupList}
                onChange={(e) => setLookupList(e.target.value as any)}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
              >
                <option value="result_type">Result Types</option>
                <option value="grade_card_remark">Grade Card Remark Library</option>
                <option value="assessment_exam_type">Assessment Exam Types</option>
              </select>
              <input
                type="text"
                placeholder="Add label..."
                value={lookupLabel}
                onChange={(e) => setLookupLabel(e.target.value)}
                className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm flex-1"
              />
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  try {
                    await apiPost('/lookups', { list_code: lookupList, label: lookupLabel });
                    setLookupLabel('');
                    notify('Master item added');
                    await onRefresh();
                  } catch (err: any) {
                    notify(err.message, true);
                  }
                }}
              >
                Add item
              </Button>
            </div>
            <ul className="divide-y divide-[#D5DBD7] text-sm">
              {(settings?.lookups || [])
                .filter((l: any) => l.list_code === lookupList)
                .map((l: any) => (
                  <li key={l.id} className="py-2 flex items-center justify-between">
                    <span>{l.label}</span>
                    <Badge variant="neutral">{l.code}</Badge>
                  </li>
                ))}
            </ul>
          </div>
        </div>
      )}

      {/* 3. Seating Locations */}
      {section === 'seating_locations' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
            <h3 className="text-base font-semibold text-[#22272B]">Campus Buildings & Floors</h3>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Building name"
                value={bldgName}
                onChange={(e) => setBldgName(e.target.value)}
                className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm flex-1"
              />
              <input
                type="number"
                aria-label="Floors"
                value={bldgFloors}
                onChange={(e) => setBldgFloors(Number(e.target.value))}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm w-20"
              />
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  try {
                    await apiPost('/settings/buildings', { name: bldgName, floors: bldgFloors });
                    setBldgName('');
                    notify('Building added');
                    await onRefresh();
                  } catch (err: any) {
                    notify(err.message, true);
                  }
                }}
              >
                Add building
              </Button>
            </div>
            <ul className="divide-y divide-[#D5DBD7] text-sm">
              {(settings?.buildings || []).map((b: any) => (
                <li key={b.id} className="py-2 flex justify-between">
                  <span>{b.name}</span>
                  <span className="text-[#5D676E]">{b.floors} floors</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
            <h3 className="text-base font-semibold text-[#22272B]">Exam Halls / Classrooms</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <input
                type="text"
                placeholder="Hall name"
                value={hallName}
                onChange={(e) => setHallName(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm col-span-2"
              />
              <input
                type="number"
                aria-label="Rows"
                value={hallRows}
                onChange={(e) => setHallRows(Number(e.target.value))}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
              />
              <input
                type="number"
                aria-label="Columns"
                value={hallCols}
                onChange={(e) => setHallCols(Number(e.target.value))}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
              />
            </div>
            <div className="flex gap-2">
              <select
                aria-label="Building"
                value={hallBldgId || settings?.buildings?.[0]?.id || ''}
                onChange={(e) => setHallBldgId(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm flex-1"
              >
                {(settings?.buildings || []).map((b: any) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  try {
                    await apiPost('/settings/exam-halls', {
                      name: hallName,
                      rows_count: hallRows,
                      cols_count: hallCols,
                      building_id: hallBldgId || settings?.buildings?.[0]?.id || null,
                    });
                    setHallName('');
                    notify('Exam hall added');
                    await onRefresh();
                  } catch (err: any) {
                    notify(err.message, true);
                  }
                }}
              >
                Add classroom
              </Button>
            </div>
            <ul className="divide-y divide-[#D5DBD7] text-sm">
              {(settings?.exam_halls || []).map((h: any) => (
                <li key={h.id} className="py-2 flex justify-between">
                  <span>
                    {h.name} ({h.building_name || 'Campus'})
                  </span>
                  <Badge variant="info">
                    {h.rows_count}x{h.cols_count} ({h.capacity} seats)
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* 4. Exam Fee Heads, Re-evaluation Fee Heads, Grace Marks & Year-wise Passing Rules */}
      {section === 'fees_grace_passing' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#22272B]">Exam & Re-evaluation Fee Heads</h3>
            <select
              aria-label="Fee head kind"
              value={feeKind}
              onChange={(e) => setFeeKind(e.target.value as any)}
              className="w-full border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
            >
              <option value="exam">Exam Fee Head</option>
              <option value="revaluation">Re-evaluation Fee Head</option>
              <option value="photocopy">Photocopy Fee Head</option>
              <option value="transcript">Transcript Fee Head</option>
              <option value="late_fee">Late Fee Head</option>
            </select>
            <input
              type="text"
              placeholder="Fee head name"
              value={feeName}
              onChange={(e) => setFeeName(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
            />
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Amount (INR)"
                value={feeAmount}
                onChange={(e) => setFeeAmount(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm flex-1"
              />
              <select
                aria-label="Charge per"
                value={feePer}
                onChange={(e) => setFeePer(e.target.value as any)}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
              >
                <option value="form">Per Form</option>
                <option value="course">Per Course</option>
                <option value="credit">Per Credit</option>
                <option value="page">Per Page</option>
              </select>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  await apiPost('/settings/fee-heads', { kind: feeKind, name: feeName, amount: feeAmount, per: feePer });
                  setFeeName('');
                  notify('Fee head saved');
                  await onRefresh();
                } catch (err: any) {
                  notify(err.message, true);
                }
              }}
            >
              Save fee head
            </Button>
            <ul className="divide-y divide-[#D5DBD7] text-xs pt-2">
              {(settings?.exam_fee_heads || []).map((f: any) => (
                <li key={f.id} className="py-1.5 flex justify-between">
                  <span>
                    {f.name} ({f.kind})
                  </span>
                  <span className="font-semibold">
                    INR {f.amount} / {f.per}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#22272B]">Grace Marks Rules</h3>
            <input
              type="text"
              placeholder="Grace type (passing, distinction, sports...)"
              value={graceType}
              onChange={(e) => setGraceType(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-[#5D676E]">
                Max per course
                <input
                  type="number"
                  value={graceMaxCourse}
                  onChange={(e) => setGraceMaxCourse(Number(e.target.value))}
                  className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-sm mt-1"
                />
              </label>
              <label className="text-xs text-[#5D676E]">
                Max per term
                <input
                  type="number"
                  value={graceMaxTerm}
                  onChange={(e) => setGraceMaxTerm(Number(e.target.value))}
                  className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-sm mt-1"
                />
              </label>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  await apiPost('/settings/grace-rules', {
                    grace_type: graceType,
                    rule: { max_per_course: graceMaxCourse, max_per_term: graceMaxTerm, symbol: '*' },
                  });
                  notify('Grace mark rule added');
                  await onRefresh();
                } catch (err: any) {
                  notify(err.message, true);
                }
              }}
            >
              Add grace rule
            </Button>
            <ul className="divide-y divide-[#D5DBD7] text-xs pt-2">
              {(settings?.grace_mark_rules || []).map((g: any) => (
                <li key={g.id} className="py-1.5 flex justify-between">
                  <span className="font-medium">{g.grace_type}</span>
                  <span>
                    Course cap: {g.rule?.max_per_course} | Term cap: {g.rule?.max_per_term}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#22272B]">Year-Wise Passing Rules</h3>
            <input
              type="text"
              placeholder="Rule title"
              value={passTitle}
              onChange={(e) => setPassTitle(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-[#5D676E]">
                Year No
                <input
                  type="number"
                  value={passYearNo}
                  onChange={(e) => setPassYearNo(Number(e.target.value))}
                  className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-sm mt-1"
                />
              </label>
              <label className="text-xs text-[#5D676E]">
                Min Pass %
                <input
                  type="number"
                  value={passMinPct}
                  onChange={(e) => setPassMinPct(Number(e.target.value))}
                  className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-sm mt-1"
                />
              </label>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  await apiPost('/settings/passing-rules', {
                    title: passTitle,
                    year_no: passYearNo,
                    rule: { min_total_pct: passMinPct, min_external_pct: passMinPct },
                  });
                  setPassTitle('');
                  notify('Year-wise passing rule saved');
                  await onRefresh();
                } catch (err: any) {
                  notify(err.message, true);
                }
              }}
            >
              Add passing rule
            </Button>
            <ul className="divide-y divide-[#D5DBD7] text-xs pt-2">
              {(settings?.passing_rules || []).map((pr: any) => (
                <li key={pr.id} className="py-1.5 flex justify-between">
                  <span>{pr.title}</span>
                  <span>Year {pr.year_no || 'All'}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* 5. Grade Patterns (Absolute & Relative Formulas), Grade Penalties & Result Templates */}
      {section === 'grading_templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#22272B]">Grade Patterns (Absolute & Relative)</h3>
            <input
              type="text"
              placeholder="Pattern name"
              value={gpName}
              onChange={(e) => setGpName(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
            />
            <div className="flex gap-2">
              <select
                aria-label="Grading kind"
                value={gpKind}
                onChange={(e) => setGpKind(e.target.value as any)}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm flex-1"
              >
                <option value="absolute">Absolute Grading</option>
                <option value="relative">Relative Grading</option>
              </select>
              {gpKind === 'relative' && (
                <select
                  aria-label="Relative formula"
                  value={gpFormula}
                  onChange={(e) => setGpFormula(e.target.value as any)}
                  className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm flex-1"
                >
                  <option value="mean_sd">Mean ± SD Cutoff</option>
                  <option value="m_based">M-Based Formula</option>
                  <option value="median_mad">Median ± MAD</option>
                  <option value="box_cox">Box-Cox Transformation</option>
                </select>
              )}
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  await apiPost('/settings/grade-patterns', {
                    name: gpName,
                    kind: gpKind,
                    applies_to: 'all',
                    relative_method: gpKind === 'relative' ? { formula: gpFormula, min_pass_marks: 40 } : null,
                  });
                  setGpName('');
                  notify('Grade pattern created');
                  await onRefresh();
                } catch (err: any) {
                  notify(err.message, true);
                }
              }}
            >
              Add grade pattern
            </Button>
            <ul className="divide-y divide-[#D5DBD7] text-xs pt-2">
              {(settings?.grade_patterns || []).map((gp: any) => (
                <li key={gp.id} className="py-1.5 flex items-center justify-between gap-2">
                  <span>
                    {gp.name} ({gp.kind})
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      await apiPost(`/settings/grade-patterns/${gp.id}/copy`, {});
                      notify('Copied grade pattern');
                      await onRefresh();
                    }}
                  >
                    Copy
                  </Button>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#22272B]">Grade Penalty (Backlog Caps)</h3>
            <input
              type="text"
              placeholder="Penalty template name"
              value={penaltyName}
              onChange={(e) => setPenaltyName(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Max Grade (e.g. B+)"
                value={penaltyMaxGrade}
                onChange={(e) => setPenaltyMaxGrade(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
              />
              <input
                type="text"
                placeholder="Max GP (e.g. 7.0)"
                value={penaltyMaxGp}
                onChange={(e) => setPenaltyMaxGp(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
              />
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  await apiPost('/settings/grade-penalties', {
                    name: penaltyName,
                    config: { max_grade: penaltyMaxGrade, max_grade_point: Number(penaltyMaxGp) },
                  });
                  setPenaltyName('');
                  notify('Grade penalty saved');
                  await onRefresh();
                } catch (err: any) {
                  notify(err.message, true);
                }
              }}
            >
              Add grade penalty
            </Button>
            <ul className="divide-y divide-[#D5DBD7] text-xs pt-2">
              {(settings?.grade_penalties || []).map((gp: any) => (
                <li key={gp.id} className="py-1.5 flex justify-between">
                  <span>{gp.name}</span>
                  <span>Cap: {gp.config?.max_grade}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#22272B]">Result Templates (30 Operations)</h3>
            <input
              type="text"
              placeholder="Result template name"
              value={rtName}
              onChange={(e) => setRtName(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
            />
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Column name"
                value={rtColName}
                onChange={(e) => setRtColName(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs flex-1"
              />
              <select
                aria-label="Column operation mode"
                value={rtColOp}
                onChange={(e) => setRtColOp(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs flex-1"
              >
                {RESULT_TEMPLATE_OPERATIONS.map((op) => (
                  <option key={op.value} value={op.value}>
                    {op.label}
                  </option>
                ))}
              </select>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  await apiPost('/settings/result-templates', {
                    name: rtName,
                    columns: [{ seq: 1, name: rtColName, operation: rtColOp, operands: [] }],
                  });
                  setRtName('');
                  notify('Result template saved');
                  await onRefresh();
                } catch (err: any) {
                  notify(err.message, true);
                }
              }}
            >
              Add result template
            </Button>
            <ul className="divide-y divide-[#D5DBD7] text-xs pt-2">
              {(settings?.result_templates || []).map((rt: any) => (
                <li key={rt.id} className="py-1.5">
                  <div className="font-medium">{rt.name}</div>
                  <div className="text-[#5D676E]">
                    {(rt.columns || []).map((c: any) => `${c.name} (${c.operation})`).join(', ')}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* 6. Course-Wise Setting */}
      {section === 'course_wise' && (
        <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#22272B]">Setting — Course-Wise Exam Settings</h3>
              <p className="text-xs text-[#5D676E]">
                Configure passing rule, grade pattern, SGPA inclusion/exclusion for credit-based courses, applicable credits, and regular/backlog fees.
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => onOpenCsvImport('course_wise')}>
              Import course settings CSV
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
            <select
              aria-label="Course"
              value={cesCourseId || ref.courses?.[0]?.id || ''}
              onChange={(e) => setCesCourseId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
            >
              {(ref.courses || []).map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.title}
                </option>
              ))}
            </select>
            <select
              aria-label="Assessment Type"
              value={cesAtId || settings?.assessment_types?.[0]?.id || ''}
              onChange={(e) => setCesAtId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
            >
              {(settings?.assessment_types || []).map((at: any) => (
                <option key={at.id} value={at.id}>
                  {at.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Regular Fee"
              value={cesRegFee}
              onChange={(e) => setCesRegFee(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
            />
            <input
              type="text"
              placeholder="Backlog Fee"
              value={cesBackFee}
              onChange={(e) => setCesBackFee(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
            />
            <input
              type="text"
              placeholder="Credits"
              value={cesCredits}
              onChange={(e) => setCesCredits(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
            />
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  await apiPost('/settings/course-wise', {
                    course_id: cesCourseId || ref.courses?.[0]?.id,
                    assessment_type_id: cesAtId || settings?.assessment_types?.[0]?.id,
                    consider_for_sgpa: cesSgpa,
                    exclude_credit_based_sgpa: cesExcludeCreditSgpa,
                    regular_fee: cesRegFee,
                    backlog_fee: cesBackFee,
                    applicable_credits: cesCredits,
                  });
                  notify('Course-wise exam setting saved');
                  await onRefresh();
                } catch (err: any) {
                  notify(err.message, true);
                }
              }}
            >
              Save setting
            </Button>
          </div>
          <div className="flex gap-4 text-xs">
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={cesSgpa} onChange={(e) => setCesSgpa(e.target.checked)} />
              Consider for SGPA/CGPA
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={cesExcludeCreditSgpa}
                onChange={(e) => setCesExcludeCreditSgpa(e.target.checked)}
              />
              Exclude credit-based subject from SGPA/CGPA calculation
            </label>
          </div>

          <table className="w-full text-left text-[13px] border-t border-[#D5DBD7]">
            <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs uppercase">
              <tr>
                <th className="py-2 px-3">Course</th>
                <th className="py-2 px-3">Assessment Type</th>
                <th className="py-2 px-3">Credits</th>
                <th className="py-2 px-3">SGPA Included</th>
                <th className="py-2 px-3">Regular / Backlog Fee</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {(settings?.course_exam_settings || []).map((row: any) => (
                <tr key={row.id}>
                  <td className="py-2 px-3 font-medium">
                    {row.course_code} — {row.course_title}
                  </td>
                  <td className="py-2 px-3">{row.assessment_type_name}</td>
                  <td className="py-2 px-3">{row.applicable_credits || row.course_credits}</td>
                  <td className="py-2 px-3">
                    <Badge variant={row.consider_for_sgpa && !row.exclude_credit_based_sgpa ? 'success' : 'attention'}>
                      {row.consider_for_sgpa && !row.exclude_credit_based_sgpa ? 'Included' : 'Excluded'}
                    </Badge>
                  </td>
                  <td className="py-2 px-3">
                    INR {row.regular_fee || '0.00'} / INR {row.backlog_fee || '0.00'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 7. Question Paper Patterns, Moderation Criteria & Approvers */}
      {section === 'qp_moderation_approvers' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#22272B]">Question Paper Patterns</h3>
            <input
              type="text"
              placeholder="Pattern name"
              value={qppName}
              onChange={(e) => setQppName(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
            />
            <input
              type="number"
              placeholder="Total marks"
              value={qppTotalMarks}
              onChange={(e) => setQppTotalMarks(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
            />
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  await apiPost('/settings/question-paper-patterns', {
                    name: qppName,
                    total_marks: Number(qppTotalMarks),
                    sections: [
                      { name: 'Section A', questions: 5, marks_each: 2, bloom_levels: [1, 2] },
                      { name: 'Section B', questions: 5, marks_each: 10, bloom_levels: [3, 4, 5] },
                    ],
                  });
                  setQppName('');
                  notify('Question paper pattern saved');
                  await onRefresh();
                } catch (err: any) {
                  notify(err.message, true);
                }
              }}
            >
              Save pattern
            </Button>
            <ul className="divide-y divide-[#D5DBD7] text-xs pt-2">
              {(settings?.question_paper_patterns || []).map((p: any) => (
                <li key={p.id} className="py-1.5 flex justify-between">
                  <span>{p.name}</span>
                  <span>{p.total_marks} marks</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#22272B]">Moderation Criteria (VTU L1/L2/L3)</h3>
            <input
              type="text"
              placeholder="Criteria title"
              value={mcName}
              onChange={(e) => setMcName(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
            />
            <label className="block text-xs text-[#5D676E]">
              L3 Trigger Difference Threshold (%)
              <input
                type="number"
                value={mcDiffPct}
                onChange={(e) => setMcDiffPct(Number(e.target.value))}
                className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-sm mt-1"
              />
            </label>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  await apiPost('/settings/moderation-criteria', {
                    name: mcName,
                    config: { diff_pct_threshold: mcDiffPct, levels: [1, 2, 3], final_rule: 'nearest_two_average' },
                  });
                  setMcName('');
                  notify('Moderation criteria saved');
                  await onRefresh();
                } catch (err: any) {
                  notify(err.message, true);
                }
              }}
            >
              Add criteria
            </Button>
            <ul className="divide-y divide-[#D5DBD7] text-xs pt-2">
              {(settings?.moderation_criteria || []).map((mc: any) => (
                <li key={mc.id} className="py-1.5 flex justify-between">
                  <span>{mc.name}</span>
                  <span>Diff &ge; {mc.config?.diff_pct_threshold}%</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#22272B]">Result & Question Paper Approvers</h3>
            <select
              aria-label="Approver workflow subject"
              value={approverSubject}
              onChange={(e) => setApproverSubject(e.target.value as any)}
              className="w-full border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
            >
              <option value="exam_result">Manage Result Approver</option>
              <option value="question_paper">Question Paper Approver</option>
              <option value="transcript_request">Transcript Approver</option>
            </select>
            <select
              aria-label="Approver employee"
              value={approverUserId || ref.employees?.[0]?.user_id || ''}
              onChange={(e) => setApproverUserId(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
            >
              {(ref.employees || [])
                .filter((e: any) => e.user_id)
                .map((e: any) => (
                  <option key={e.id} value={e.user_id}>
                    {e.full_name} ({e.employee_code})
                  </option>
                ))}
            </select>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  await apiPost('/settings/approvers', {
                    subject_type: approverSubject,
                    approver_user_id: approverUserId || ref.employees?.[0]?.user_id,
                    level: 1,
                  });
                  notify('Approver assigned');
                  await onRefresh();
                } catch (err: any) {
                  notify(err.message, true);
                }
              }}
            >
              Assign approver
            </Button>
            <ul className="divide-y divide-[#D5DBD7] text-xs pt-2">
              {(settings?.approvers || []).map((a: any) => (
                <li key={a.id} className="py-1.5 flex justify-between">
                  <span>{a.subject_type}</span>
                  <span>
                    L{a.level}: {a.approver_name || a.role_name}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* 8. Editable Document Templates & Role-Based Grant Access */}
      {section === 'doc_templates_access' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#22272B]">
              Hall Ticket, Barcode, Exam Fee Receipt & Custom Design Templates
            </h3>
            <div className="flex gap-2">
              <select
                aria-label="Template kind"
                value={tmplKind}
                onChange={(e) => setTmplKind(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
              >
                <option value="hall_ticket">Hall Ticket Template</option>
                <option value="barcode">Barcode Template</option>
                <option value="exam_fee_receipt">Exam Fee Receipt</option>
                <option value="question_paper">Question Paper</option>
                <option value="grade_card">Grade Card</option>
                <option value="transcript">Transcript</option>
                <option value="result_report">Result Ledger / Report</option>
                <option value="email">Setter / Moderator Email</option>
              </select>
              <input
                type="text"
                placeholder="Template name"
                value={tmplName}
                onChange={(e) => setTmplName(e.target.value)}
                className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm flex-1"
              />
            </div>
            <textarea
              rows={3}
              aria-label="Template HTML body"
              value={tmplBody}
              onChange={(e) => setTmplBody(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded p-2 text-xs font-mono"
            />
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  await apiPost('/templates', {
                    kind: tmplKind,
                    name: tmplName,
                    body_html: tmplBody,
                    parameters: ['institute_name', 'exam_session', 'semester_no', 'student_name', 'prn', 'detention_remark', 'barcode', 'dummy_no'],
                  });
                  setTmplName('');
                  notify('Document template saved');
                  await onRefresh();
                } catch (err: any) {
                  notify(err.message, true);
                }
              }}
            >
              Save template
            </Button>

            <ul className="divide-y divide-[#D5DBD7] text-xs pt-2">
              {(settings?.document_templates || []).map((dt: any) => (
                <li key={dt.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-[#22272B]">{dt.name}</div>
                    <div className="text-[#5D676E]">
                      {dt.kind} • {dt.page_size || 'A4'}
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      const res = await fetch(`/api/v1/autonomous-exam/templates/${dt.id}/preview`);
                      const body = await res.json();
                      setPreviewHtml(body.rendered_html || '<p>Preview</p>');
                    }}
                  >
                    Preview
                  </Button>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#22272B]">
              Role-Based Grant Access & Moderator Suggestion Access
            </h3>
            <select
              aria-label="Screen grant target"
              value={grantScreen}
              onChange={(e) => setGrantScreen(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
            >
              <option value="autonomous_exam.coe_console">Controller of Examination Full Console</option>
              <option value="autonomous_exam.faculty_assessment">Faculty Assessment & Question Sets</option>
              <option value="autonomous_exam.moderator_dvs">Moderator DVS Evaluation</option>
              <option value="autonomous_exam.moderator_suggestion">Faculty Moderator Suggestion Access</option>
              <option value="barcode_generation">Delegated Answer Sheet Barcode Generation</option>
            </select>
            <select
              aria-label="Faculty user"
              value={grantUserId || ref.employees?.[0]?.user_id || ''}
              onChange={(e) => setGrantUserId(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-2 py-1.5 text-sm"
            >
              {(ref.employees || [])
                .filter((e: any) => e.user_id)
                .map((e: any) => (
                  <option key={e.id} value={e.user_id}>
                    {e.full_name} ({e.employee_code})
                  </option>
                ))}
            </select>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  await apiPost('/settings/access-grants', {
                    screen: grantScreen,
                    user_id: grantUserId || ref.employees?.[0]?.user_id,
                    can_view: true,
                    can_add: true,
                    can_edit: true,
                  });
                  notify('Screen access granted');
                  await onRefresh();
                } catch (err: any) {
                  notify(err.message, true);
                }
              }}
            >
              Grant access
            </Button>
            <ul className="divide-y divide-[#D5DBD7] text-xs pt-2">
              {(settings?.access_grants || []).map((ag: any) => (
                <li key={ag.id} className="py-1.5 flex justify-between">
                  <span>{ag.screen}</span>
                  <span>{ag.user_name || ag.role_name}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <SideSheet
        isOpen={Boolean(previewHtml)}
        onClose={() => setPreviewHtml(null)}
        title="Document Template Live Preview"
        subtitle="Rendered merge parameters preview"
      >
        <div
          className="border border-[#D5DBD7] rounded p-4 bg-[#F4F6F3] text-sm"
          dangerouslySetInnerHTML={{ __html: previewHtml || '' }}
        />
      </SideSheet>
    </div>
  );
}
