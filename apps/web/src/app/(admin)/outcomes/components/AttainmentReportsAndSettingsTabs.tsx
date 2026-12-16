'use client';

import React, { useState } from 'react';
import { Button, Badge } from '@campus-erp/ui';

export const OBE_REPORTS_CATALOG: Array<{ key: string; label: string; category: string }> = [
  { key: 'course_outcomes', label: 'Course Outcome Report', category: 'Desired Mapping' },
  { key: 'desired_co_po', label: 'Desired CO-PO Mapping Report', category: 'Desired Mapping' },
  {
    key: 'desired_co_po_justification',
    label: 'Desired CO-PO Mapping With Justification Report',
    category: 'Desired Mapping',
  },
  { key: 'course_po_matrix', label: 'Course-PO Matrix Report', category: 'Attainment' },
  { key: 'co_attainment', label: 'CO Attainment Report', category: 'Attainment' },
  {
    key: 'course_code_co_attainment',
    label: 'Course-wise CO Attainment Report (Based on Course Code)',
    category: 'Attainment',
  },
  { key: 'course_co_po_attainment', label: 'Course-wise CO-PO Attainment Report', category: 'Attainment' },
  { key: 'co_attainment_gap', label: 'Course Outcome Attainment Gap Report', category: 'Attainment' },
  { key: 'direct_attainment', label: 'Direct Attainment Report', category: 'Attainment' },
  {
    key: 'instructor_direct_attainment',
    label: 'Instructor-wise Direct Attainment Report',
    category: 'Attainment',
  },
  { key: 'indirect_attainment', label: 'Indirect Attainment Report', category: 'Attainment' },
  {
    key: 'combined_direct_indirect',
    label: 'Combined Direct Indirect Outcome Report',
    category: 'Outcome',
  },
  { key: 'batch_wise_outcome', label: 'Batch-wise Outcome Report', category: 'Outcome' },
];

// ============================================================================
// TAB 4: OUTCOME ATTAINMENT SECTION (NEW VERSION) & CO-PO MATRIX
// ============================================================================

export function OutcomeAttainmentTab({
  offerings,
  courses,
  programs,
  posList,
  cosList,
  coPoMaps,
  attainmentRows,
  lastComputedResult,
  onSaveCo,
  onSaveCoPoMap,
  onComputeAttainment,
  onOpenImportSheet,
}: {
  offerings: any[];
  courses: any[];
  programs: any[];
  posList: any[];
  cosList: any[];
  coPoMaps: any[];
  attainmentRows: any[];
  lastComputedResult: any;
  onSaveCo: (payload: any) => Promise<void>;
  onSaveCoPoMap: (payload: any) => Promise<void>;
  onComputeAttainment: (payload: any) => Promise<void>;
  onOpenImportSheet: (entity: string) => void;
}) {
  const [selectedOfferingId, setSelectedOfferingId] = useState(offerings?.[0]?.id || '');

  const [coCourseId, setCoCourseId] = useState(courses?.[0]?.id || '');
  const [coCode, setCoCode] = useState('CO1');
  const [coStatement, setCoStatement] = useState('');
  const [coTargetPct, setCoTargetPct] = useState('60');

  const [mapCoId, setMapCoId] = useState('');
  const [mapPoId, setMapPoId] = useState('');
  const [mapStrength, setMapStrength] = useState('3');
  const [mapDesired, setMapDesired] = useState('3');
  const [mapJustification, setMapJustification] = useState('');

  return (
    <div data-testid="outcomes-attainment-panel" className="space-y-6">
      {/* 1. Compute CO & PO/PSO Attainment Engine */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DBD7] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Outcome Attainment Section (Direct + Indirect CO &amp; Strength-Weighted PO/PSO)
            </h2>
            <p className="text-xs text-[#5D676E]">
              Combines direct exam questions tagged to COs and indirect feedback surveys using programme/year attainment range bands and CO-PO mapping strength.
            </p>
          </div>
          <Button variant="secondary" onClick={() => onOpenImportSheet('co_po_maps')}>
            Import CO-PO CSV
          </Button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const offId = selectedOfferingId || offerings?.[0]?.id;
            if (!offId) return;
            await onComputeAttainment({ offering_id: offId });
          }}
          className="mt-4 flex flex-wrap items-end gap-3"
        >
          <div className="min-w-[260px] flex-1">
            <label className="mb-1 block text-xs font-medium text-[#5D676E]">Course Offering</label>
            <select
              aria-label="Select course offering for attainment computation"
              value={selectedOfferingId || offerings?.[0]?.id || ''}
              onChange={(e) => setSelectedOfferingId(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] bg-white px-3 py-2 text-sm"
            >
              {(offerings || []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.course_code} — {o.course_title} ({o.academic_year_label} · {o.term_name}
                  {o.section_name ? ` · ${o.section_name}` : ''})
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" variant="primary">
            Compute CO &amp; PO attainment
          </Button>
        </form>

        {lastComputedResult && (
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3.5 text-xs">
              <div className="font-semibold text-[#22272B]">Computed CO Attainment (Direct + Indirect = Final)</div>
              <div className="mt-2 space-y-1.5">
                {(lastComputedResult.co_attainment || []).map((c: any) => (
                  <div key={c.co_id} className="flex items-center justify-between rounded bg-white px-2.5 py-1.5">
                    <span className="font-semibold text-[#1E3A5F]">{c.co_code}</span>
                    <span>
                      Direct: <strong>{c.direct_value}</strong> ({c.direct_pct_students}%) · Indirect:{' '}
                      <strong>{c.indirect_value}</strong> · Final: <strong className="text-[#1F7A4D]">{c.final_value}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3.5 text-xs">
              <div className="font-semibold text-[#22272B]">Computed PO / PSO Attainment (Weighted by CO-PO Strength)</div>
              <div className="mt-2 space-y-1.5">
                {(lastComputedResult.po_attainment || []).map((p: any) => (
                  <div key={p.po_id} className="flex items-center justify-between rounded bg-white px-2.5 py-1.5">
                    <span className="font-semibold text-[#1E3A5F]">
                      [{p.outcome_type}] {p.po_code}
                    </span>
                    <span>
                      Direct: <strong>{p.direct_value}</strong> · Indirect: <strong>{p.indirect_value}</strong> · Final:{' '}
                      <strong className="text-[#1F7A4D]">{p.final_value}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
            <thead>
              <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                <th className="px-3 py-2">Course</th>
                <th className="px-3 py-2">Outcome</th>
                <th className="px-3 py-2">Method</th>
                <th className="px-3 py-2 text-center">% Students</th>
                <th className="px-3 py-2 text-center">Attainment Score</th>
                <th className="px-3 py-2 text-center">Band Level</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {(attainmentRows || []).slice(0, 30).map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2 font-medium text-[#1E3A5F]">{r.course_code || '—'}</td>
                  <td className="px-3 py-2">
                    <Badge variant={r.outcome_type === 'CO' ? 'info' : 'success'}>
                      {r.outcome_type}: {r.outcome_code}
                    </Badge>
                  </td>
                  <td className="px-3 py-2 capitalize">{r.method}</td>
                  <td className="px-3 py-2 text-center">{r.pct_students ?? '—'}</td>
                  <td className="px-3 py-2 text-center font-bold text-[#22272B]">{r.value}</td>
                  <td className="px-3 py-2 text-center">L{r.attainment_level ?? 0}</td>
                </tr>
              ))}
              {(!attainmentRows || attainmentRows.length === 0) && (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-xs text-[#5D676E]">
                    No attainment snapshots computed yet. Select a course offering above and click &ldquo;Compute CO &amp; PO attainment&rdquo;.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Course Outcomes & Desired CO-PO Mapping with Justification */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-semibold text-[#22272B]">Add / Update Course Outcome (`course_outcome`)</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const cid = coCourseId || courses?.[0]?.id;
              if (!cid || !coStatement.trim()) return;
              await onSaveCo({
                course_id: cid,
                code: coCode,
                statement: coStatement.trim(),
                target_pct: Number(coTargetPct) || 60,
              });
              setCoStatement('');
            }}
            className="space-y-2.5"
          >
            <select
              value={coCourseId || courses?.[0]?.id || ''}
              onChange={(e) => setCoCourseId(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
            >
              {(courses || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.title}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                type="text"
                value={coCode}
                onChange={(e) => setCoCode(e.target.value)}
                placeholder="CO1"
                className="w-24 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                value={coTargetPct}
                onChange={(e) => setCoTargetPct(e.target.value)}
                placeholder="Target % (60)"
                className="w-28 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                required
                value={coStatement}
                onChange={(e) => setCoStatement(e.target.value)}
                placeholder="Course outcome statement..."
                className="flex-1 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
              />
            </div>
            <Button type="submit" variant="secondary">
              Save Course Outcome
            </Button>
          </form>
        </div>

        <div className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-semibold text-[#22272B]">
            CO-PO Mapping with Desired Strength &amp; Justification (`co_po_map`)
          </h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const cid = mapCoId || cosList?.[0]?.id;
              const pid = mapPoId || posList?.[0]?.id;
              if (!cid || !pid) return;
              await onSaveCoPoMap({
                co_id: cid,
                po_id: pid,
                strength: Number(mapStrength),
                desired_strength: Number(mapDesired),
                justification: mapJustification,
              });
              setMapJustification('');
            }}
            className="space-y-2.5"
          >
            <div className="grid grid-cols-2 gap-2">
              <select
                value={mapCoId || cosList?.[0]?.id || ''}
                onChange={(e) => setMapCoId(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
              >
                {(cosList || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.course_code} · {c.code}
                  </option>
                ))}
              </select>
              <select
                value={mapPoId || posList?.[0]?.id || ''}
                onChange={(e) => setMapPoId(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
              >
                {(posList || []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.program_code} · [{p.kind}] {p.code}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                value={mapStrength}
                onChange={(e) => setMapStrength(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
              >
                <option value="1">Strength 1 (Low)</option>
                <option value="2">Strength 2 (Medium)</option>
                <option value="3">Strength 3 (High)</option>
              </select>
              <select
                value={mapDesired}
                onChange={(e) => setMapDesired(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
              >
                <option value="1">Desired: 1</option>
                <option value="2">Desired: 2</option>
                <option value="3">Desired: 3</option>
              </select>
              <input
                type="text"
                value={mapJustification}
                onChange={(e) => setMapJustification(e.target.value)}
                placeholder="Mapping justification..."
                className="flex-1 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
              />
            </div>
            <Button type="submit" variant="primary">
              Save CO-PO mapping
            </Button>
          </form>
          <div className="text-xs text-[#5D676E]">Total CO-PO Mappings Configured: {(coPoMaps || []).length}</div>
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// TAB 5 & TAB 6: REPORTS SECTION (13 REPORTS) & SETTINGS SECTION (NEW VERSION)
// ============================================================================

export function OutcomesReportsAndSettingsTab({
  mode,
  selectedReportKey,
  onSelectReportKey,
  courseCodeSearch,
  onChangeCourseCodeSearch,
  reportData,
  onExportReportCsv,
  onPrintReport,
  onJumpToSettings,
  programs,
  academicYears,
  settingsBundle,
  onSaveSetting,
  onExportSettingsCsv,
  onSaveTemplate,
}: {
  mode: 'reports' | 'settings';
  selectedReportKey: string;
  onSelectReportKey: (key: string) => void;
  courseCodeSearch: string;
  onChangeCourseCodeSearch: (val: string) => void;
  reportData: any;
  onExportReportCsv: (key: string) => void;
  onPrintReport: (key: string, extra?: any) => void;
  onJumpToSettings: () => void;
  programs: any[];
  academicYears: any[];
  settingsBundle: any;
  onSaveSetting: (payload: any) => Promise<void>;
  onExportSettingsCsv: () => void;
  onSaveTemplate: (payload: any) => Promise<void>;
}) {
  const [setProgId, setSetProgId] = useState(programs?.[0]?.id || '');
  const [setAyId, setSetAyId] = useState(academicYears?.[0]?.id || '');

  // 1. Attainment Range bands
  const [l3Min, setL3Min] = useState('70');
  const [l2Min, setL2Min] = useState('60');
  const [l1Min, setL1Min] = useState('50');

  // 2. Desired Outcome Attainment Range
  const [desiredTarget, setDesiredTarget] = useState('2.50');

  // 3. Exam Weightage (Internal + External = 100)
  const [internalExamW, setInternalExamW] = useState('40');
  const [externalExamW, setExternalExamW] = useState('60');

  // 4. Direct / Indirect CO Attainment Weightage (Direct + Indirect = 100)
  const [directCoW, setDirectCoW] = useState('80');
  const [indirectCoW, setIndirectCoW] = useState('20');

  // Editable PDF Template
  const [tmplHeader, setTmplHeader] = useState('');
  const [tmplFooter, setTmplFooter] = useState('');

  if (mode === 'reports') {
    const rows: any[] = reportData?.rows || [];
    const cols = rows.length > 0 ? Object.keys(rows[0]) : [];

    return (
      <div data-testid="outcomes-reports-panel" className="space-y-6">
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DBD7] pb-3">
            <div>
              <h2 className="text-base font-semibold text-[#22272B]">
                Reports Section (Desired Mapping, Attainment &amp; Batch-wise Outcome Categories)
              </h2>
              <p className="text-xs text-[#5D676E]">
                Select any of the 13 NBA / NAAC OBE accreditation reports, filter by course code or programme, export CSV, or print PDF.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="quiet" onClick={onJumpToSettings}>
                + Add Attainment Range (Setting)
              </Button>
              <Button variant="secondary" onClick={() => onExportReportCsv(selectedReportKey)}>
                Export CSV
              </Button>
              <Button variant="primary" onClick={() => onPrintReport(selectedReportKey)}>
                Print PDF
              </Button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {OBE_REPORTS_CATALOG.map((rep) => (
              <button
                key={rep.key}
                type="button"
                onClick={() => onSelectReportKey(rep.key)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition ${
                  selectedReportKey === rep.key
                    ? 'bg-[#1E3A5F] text-white'
                    : 'border border-[#D5DBD7] bg-[#F4F6F3] text-[#22272B] hover:bg-[#E6ECF3]'
                }`}
              >
                <span className="opacity-75">[{rep.category}]</span> {rep.label}
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={courseCodeSearch}
              onChange={(e) => onChangeCourseCodeSearch(e.target.value)}
              placeholder="Filter by course code (e.g. CSE-101)..."
              aria-label="Filter report by course code"
              className="w-64 rounded border border-[#D5DBD7] px-3 py-1.5 text-xs"
            />
            {reportData?.desired_target_level && (
              <Badge variant="info">Desired Target Level: {reportData.desired_target_level}</Badge>
            )}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
              <thead>
                <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                  {cols.map((c) => (
                    <th key={c} className="px-3 py-2">
                      {c.replace(/_/g, ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {rows.map((r, idx) => (
                  <tr key={idx}>
                    {cols.map((c) => (
                      <td key={c} className="px-3 py-2">
                        {String(r[c] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={Math.max(1, cols.length)} className="px-3 py-6 text-center text-xs text-[#5D676E]">
                      No rows match the selected filters for this OBE report.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div data-testid="outcomes-settings-panel" className="space-y-6">
      {/* Scope Selector & Export/Print Bar */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DBD7] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              OBE Settings — Attainment Ranges, Desired Thresholds &amp; Exam / Direct-Indirect Weightages
            </h2>
            <p className="text-xs text-[#5D676E]">
              Configure programme-wise and academic-year-wise bands (`obe_setting`, `attainment_rule`).
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onExportSettingsCsv}>
              Export Settings CSV
            </Button>
            <Button variant="primary" onClick={() => onPrintReport('settings')}>
              Print Settings PDF
            </Button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5D676E]">Target Programme</label>
            <select
              aria-label="Target programme for OBE settings"
              value={setProgId}
              onChange={(e) => setSetProgId(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            >
              <option value="">All Programmes (Institution Default)</option>
              {(programs || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5D676E]">Target Academic Year</label>
            <select
              aria-label="Target academic year for OBE settings"
              value={setAyId}
              onChange={(e) => setSetAyId(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            >
              <option value="">All Academic Years</option>
              {(academicYears || []).map((ay) => (
                <option key={ay.id} value={ay.id}>
                  {ay.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* 1. Attainment Range */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveSetting({
                program_id: setProgId || null,
                academic_year_id: setAyId || null,
                kind: 'attainment_range',
                config: {
                  levels: [
                    { level: 3, min: Number(l3Min), max: 100 },
                    { level: 2, min: Number(l2Min), max: Number(l3Min) - 0.01 },
                    { level: 1, min: Number(l1Min), max: Number(l2Min) - 0.01 },
                  ],
                },
              });
            }}
            className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-4 space-y-2.5 text-xs"
          >
            <div className="font-semibold text-[#22272B]">1. Attainment Range (% of Students Attaining Target)</div>
            <div className="grid grid-cols-3 gap-2">
              <label>
                Level 3 Min %
                <input
                  type="number"
                  value={l3Min}
                  onChange={(e) => setL3Min(e.target.value)}
                  className="mt-1 w-full rounded border border-[#D5DBD7] bg-white px-2 py-1"
                />
              </label>
              <label>
                Level 2 Min %
                <input
                  type="number"
                  value={l2Min}
                  onChange={(e) => setL2Min(e.target.value)}
                  className="mt-1 w-full rounded border border-[#D5DBD7] bg-white px-2 py-1"
                />
              </label>
              <label>
                Level 1 Min %
                <input
                  type="number"
                  value={l1Min}
                  onChange={(e) => setL1Min(e.target.value)}
                  className="mt-1 w-full rounded border border-[#D5DBD7] bg-white px-2 py-1"
                />
              </label>
            </div>
            <Button type="submit" variant="primary">
              Save Attainment Range
            </Button>
          </form>

          {/* 2. Desired Outcome Attainment Range */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveSetting({
                program_id: setProgId || null,
                academic_year_id: setAyId || null,
                kind: 'desired_attainment_range',
                config: {
                  target_level: Number(desiredTarget),
                  desired_level: Number(desiredTarget),
                },
              });
            }}
            className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-4 space-y-2.5 text-xs"
          >
            <div className="font-semibold text-[#22272B]">2. Desired Outcome Attainment Range (Gap Benchmark)</div>
            <label className="block">
              Desired Target Level (0.00 – 3.00)
              <input
                type="number"
                step="0.1"
                min="0"
                max="3"
                value={desiredTarget}
                onChange={(e) => setDesiredTarget(e.target.value)}
                className="mt-1 w-40 rounded border border-[#D5DBD7] bg-white px-2.5 py-1"
              />
            </label>
            <Button type="submit" variant="primary">
              Save Desired Range
            </Button>
          </form>

          {/* 3. Exam Weightage */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveSetting({
                program_id: setProgId || null,
                academic_year_id: setAyId || null,
                kind: 'exam_weightage',
                config: {
                  internal: Number(internalExamW),
                  external: Number(externalExamW),
                },
              });
            }}
            className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-4 space-y-2.5 text-xs"
          >
            <div className="font-semibold text-[#22272B]">3. Internal &amp; External Exam Weightage (Sum = 100%)</div>
            <div className="grid grid-cols-2 gap-2">
              <label>
                Internal Exam %
                <input
                  type="number"
                  value={internalExamW}
                  onChange={(e) => setInternalExamW(e.target.value)}
                  className="mt-1 w-full rounded border border-[#D5DBD7] bg-white px-2 py-1"
                />
              </label>
              <label>
                External End-Term %
                <input
                  type="number"
                  value={externalExamW}
                  onChange={(e) => setExternalExamW(e.target.value)}
                  className="mt-1 w-full rounded border border-[#D5DBD7] bg-white px-2 py-1"
                />
              </label>
            </div>
            <Button type="submit" variant="primary">
              Save Exam Weightage
            </Button>
          </form>

          {/* 4. Direct / Indirect CO Attainment Weightage */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveSetting({
                program_id: setProgId || null,
                academic_year_id: setAyId || null,
                kind: 'direct_indirect_weightage',
                config: {
                  direct: Number(directCoW),
                  indirect: Number(indirectCoW),
                },
              });
            }}
            className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-4 space-y-2.5 text-xs"
          >
            <div className="font-semibold text-[#22272B]">
              4. Direct / Indirect CO Attainment Weightage (Sum = 100%)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label>
                Direct Exam %
                <input
                  type="number"
                  value={directCoW}
                  onChange={(e) => setDirectCoW(e.target.value)}
                  className="mt-1 w-full rounded border border-[#D5DBD7] bg-white px-2 py-1"
                />
              </label>
              <label>
                Indirect Feedback %
                <input
                  type="number"
                  value={indirectCoW}
                  onChange={(e) => setIndirectCoW(e.target.value)}
                  className="mt-1 w-full rounded border border-[#D5DBD7] bg-white px-2 py-1"
                />
              </label>
            </div>
            <Button type="submit" variant="primary">
              Save Direct/Indirect Weightage
            </Button>
          </form>
        </div>

        {/* Active Settings Table */}
        <div className="mt-5 overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
            <thead>
              <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                <th className="px-3 py-2">Setting Kind</th>
                <th className="px-3 py-2">Programme</th>
                <th className="px-3 py-2">Academic Year</th>
                <th className="px-3 py-2">Configuration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {(settingsBundle?.settings || []).map((s: any) => (
                <tr key={s.id}>
                  <td className="px-3 py-2 font-mono text-xs font-semibold text-[#1E3A5F]">{s.kind}</td>
                  <td className="px-3 py-2">{s.program_code || 'All Programmes'}</td>
                  <td className="px-3 py-2">{s.academic_year_label || 'All Years'}</td>
                  <td className="px-3 py-2 font-mono text-xs">{JSON.stringify(s.config)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Editable PDF Print Template */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm space-y-3">
        <h3 className="text-sm font-semibold text-[#22272B]">
          Customize OBE Report Print Header &amp; Footer (`document_template`)
        </h3>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onSaveTemplate({
              name: 'Official NBA / NAAC Outcome-Based Education Attainment Register',
              orientation: 'landscape',
              header_html: tmplHeader || undefined,
              footer_html: tmplFooter || undefined,
              is_default: true,
            });
          }}
          className="space-y-2.5"
        >
          <textarea
            rows={2}
            value={tmplHeader}
            onChange={(e) => setTmplHeader(e.target.value)}
            placeholder="Custom header HTML ({{institute_name}}, {{report_title}})..."
            className="w-full rounded border border-[#D5DBD7] p-2 font-mono text-xs"
          />
          <textarea
            rows={2}
            value={tmplFooter}
            onChange={(e) => setTmplFooter(e.target.value)}
            placeholder="Custom footer HTML ({{printed_timestamp}})..."
            className="w-full rounded border border-[#D5DBD7] p-2 font-mono text-xs"
          />
          <Button type="submit" variant="secondary">
            Save Print Template
          </Button>
        </form>
      </section>
    </div>
  );
}
