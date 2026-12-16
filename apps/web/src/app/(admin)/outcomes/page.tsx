'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';
import {
  OutcomeAttainmentTab,
  OutcomesReportsAndSettingsTab,
} from './components/AttainmentReportsAndSettingsTabs';

type OutcomesTab =
  | 'dashboard'
  | 'po_pso_cl_pi'
  | 'peo_mission'
  | 'attainment'
  | 'reports'
  | 'settings';

export default function OutcomesAdminPage() {
  const [activeTab, setActiveTab] = useState<OutcomesTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Loaded datasets
  const [overview, setOverview] = useState<any>(null);
  const [poList, setPoList] = useState<any[]>([]);
  const [poGuide, setPoGuide] = useState<any>(null);
  const [peoList, setPeoList] = useState<any[]>([]);
  const [missionList, setMissionList] = useState<any[]>([]);
  const [peoMissionMaps, setPeoMissionMaps] = useState<any[]>([]);
  const [coList, setCoList] = useState<any[]>([]);
  const [coPoMaps, setCoPoMaps] = useState<any[]>([]);
  const [attainmentList, setAttainmentList] = useState<any[]>([]);
  const [lastComputedResult, setLastComputedResult] = useState<any>(null);
  const [selectedReportKey, setSelectedReportKey] = useState('combined_direct_indirect');
  const [courseCodeSearch, setCourseCodeSearch] = useState('');
  const [reportData, setReportData] = useState<any>(null);
  const [settingsBundle, setSettingsBundle] = useState<any>(null);

  // Global filters
  const [deptFilter, setDeptFilter] = useState('all');
  const [progFilter, setProgFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState<'all' | 'PO' | 'PSO'>('all');
  const [activeFilter, setActiveFilter] = useState<'all' | 'true' | 'false'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Quick Add PO / PSO form
  const [newPoProgId, setNewPoProgId] = useState('');
  const [newPoKind, setNewPoKind] = useState<'PO' | 'PSO'>('PO');
  const [newPoCode, setNewPoCode] = useState('PO1');
  const [newPoStatement, setNewPoStatement] = useState('');

  // Inline Competency Level & Performance Indicator quick-add
  const [targetPoForComp, setTargetPoForComp] = useState<string>('');
  const [compCode, setCompCode] = useState('CL1.1');
  const [compStatement, setCompStatement] = useState('');

  const [targetPoForPi, setTargetPoForPi] = useState<string>('');
  const [targetCompForPi, setTargetCompForPi] = useState<string>('');
  const [piCode, setPiCode] = useState('1.1.1');
  const [piStatement, setPiStatement] = useState('');

  // Add PEO, Mission & PEO-Mission Map forms
  const [peoProgId, setPeoProgId] = useState('');
  const [peoCode, setPeoCode] = useState('PEO1');
  const [peoStatement, setPeoStatement] = useState('');

  const [misDeptId, setMisDeptId] = useState('');
  const [misKind, setMisKind] = useState<'mission' | 'vision'>('mission');
  const [misCode, setMisCode] = useState('M1');
  const [misStatement, setMisStatement] = useState('');

  const [pmPeoId, setPmPeoId] = useState('');
  const [pmMissionId, setPmMissionId] = useState('');
  const [pmStrength, setPmStrength] = useState('3');
  const [pmJustification, setPmJustification] = useState('');

  // Unified CSV Import Side Sheet
  const [importEntity, setImportEntity] = useState<string | null>(null);
  const [importCsvText, setImportCsvText] = useState('');
  const [importResult, setImportResult] = useState<any>(null);

  const fetchJson = async (url: string) => {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || body.message || `HTTP ${res.status}`);
    }
    return res.json();
  };

  const apiAction = async (url: string, method: string, body?: any, okMsg?: string) => {
    try {
      setError(null);
      setSuccessMsg(null);
      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.detail || json.message || `Action failed (${res.status})`);
      }
      if (okMsg) setSuccessMsg(okMsg);
      return json;
    } catch (err: any) {
      setError(err.message || 'Operation failed');
      throw err;
    }
  };

  const buildFilterQs = useCallback(() => {
    const p = new URLSearchParams();
    if (deptFilter !== 'all') p.set('department_id', deptFilter);
    if (progFilter !== 'all') p.set('program_id', progFilter);
    if (kindFilter !== 'all') p.set('kind', kindFilter);
    if (activeFilter !== 'all') p.set('is_active', activeFilter);
    if (searchQuery.trim()) p.set('search', searchQuery.trim());
    if (courseCodeSearch.trim()) p.set('course_code', courseCodeSearch.trim());
    return p.toString();
  }, [deptFilter, progFilter, kindFilter, activeFilter, searchQuery, courseCodeSearch]);

  const loadWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const qs = buildFilterQs();

      const [ov, pos, peos, missions, pmMaps, cos, cpMaps, att, rep, sets] = await Promise.all([
        fetchJson(`/api/v1/outcomes/overview?${qs}`),
        fetchJson(`/api/v1/outcomes/program-outcomes?${qs}`),
        fetchJson(`/api/v1/outcomes/peos?${qs}`),
        fetchJson(`/api/v1/outcomes/missions?${qs}`),
        fetchJson(`/api/v1/outcomes/peo-mission-maps?${qs}`),
        fetchJson('/api/v1/outcomes/course-outcomes'),
        fetchJson('/api/v1/outcomes/co-po-maps'),
        fetchJson('/api/v1/outcomes/attainment'),
        fetchJson(`/api/v1/outcomes/reports/${selectedReportKey}?${qs}`),
        fetchJson(`/api/v1/outcomes/settings?${qs}`),
      ]);

      setOverview(ov);
      setPoList(pos?.data || []);
      setPoGuide(pos?.po_vs_pso_guide || null);
      setPeoList(peos?.data || []);
      setMissionList(missions?.data || []);
      setPeoMissionMaps(pmMaps?.data || []);
      setCoList(cos?.data || []);
      setCoPoMaps(cpMaps?.data || []);
      setAttainmentList(att?.data || []);
      setReportData(rep);
      setSettingsBundle(sets);

      const progs = ov?.lookups?.programs || [];
      const depts = ov?.lookups?.departments || [];
      if (progs[0]) {
        setNewPoProgId((prev) => prev || progs[0].id);
        setPeoProgId((prev) => prev || progs[0].id);
      }
      if (depts[0]) {
        setMisDeptId((prev) => prev || depts[0].id);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load Outcome-based education workspace.');
    } finally {
      setLoading(false);
    }
  }, [buildFilterQs, selectedReportKey]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const downloadCsv = async (url: string, filename: string) => {
    try {
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      const ct = res.headers.get('content-type') || '';
      const csvText = ct.includes('application/json') ? (await res.json()).csv || '' : await res.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(objUrl);
      setSuccessMsg(`Downloaded ${filename}`);
    } catch (err: any) {
      setError(err.message || 'Export failed');
    }
  };

  const handlePrint = async (reportType: string, extra: any = {}) => {
    const res = await apiAction(
      '/api/v1/outcomes/print',
      'POST',
      {
        report_type: reportType,
        department_id: deptFilter !== 'all' ? deptFilter : undefined,
        program_id: progFilter !== 'all' ? progFilter : undefined,
        ...extra,
      },
      `Rendered ${reportType.replace(/_/g, ' ')} PDF from editable document template.`
    );
    if (res?.pdf_base64) {
      const bytes = Uint8Array.from(atob(res.pdf_base64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `outcomes_${reportType}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const kpis = overview?.kpis || {};
  const programs = overview?.lookups?.programs || [];
  const departments = overview?.lookups?.departments || [];

  return (
    <div className="min-h-screen bg-[#F4F6F3] p-4 sm:p-6">
      <PageHeader
        title="Outcome-based education"
        purpose="Manage POs, PSOs, PEOs, department vision & mission, competencies, performance indicators, CO-PO justifications, programme/year attainment ranges, and NBA/NAAC attainment reports."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => setImportEntity('program_outcomes')}>
              Import CSV
            </Button>
            <Button variant="primary" onClick={() => setActiveTab('attainment')}>
              Compute attainment
            </Button>
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-center justify-between rounded-md border border-[#B42318] bg-[#FCE9E7] px-4 py-3 text-sm text-[#B42318]"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="font-semibold underline">
            Dismiss
          </button>
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          className="mt-4 flex items-center justify-between rounded-md border border-[#1F7A4D] bg-[#E5F3EB] px-4 py-3 text-sm text-[#1F7A4D]"
        >
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Workspace Tabs */}
      <nav
        aria-label="Outcome-based education sections"
        className="mt-5 flex flex-wrap gap-2 border-b border-[#D5DBD7] pb-3"
      >
        {(
          [
            ['dashboard', 'Outcome Overview'],
            ['po_pso_cl_pi', 'PO / PSO, Competencies & PIs'],
            ['peo_mission', 'PEO & Department Mission'],
            ['attainment', 'Outcome Attainment & CO-PO'],
            ['reports', 'Reports Section (13 Reports)'],
            ['settings', 'Settings & Attainment Ranges'],
          ] as Array<[OutcomesTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`rounded-md px-3.5 py-2 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
              activeTab === key
                ? 'border-b-2 border-[#E3A21A] bg-[#23362F] text-[#E9EFEA]'
                : 'bg-white text-[#22272B] hover:bg-[#E6ECF3]'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* Filter Bar */}
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
        <select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm"
        >
          <option value="all">All Departments</option>
          {departments.map((d: any) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by programme"
          value={progFilter}
          onChange={(e) => setProgFilter(e.target.value)}
          className="rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm"
        >
          <option value="all">All Programmes</option>
          {programs.map((p: any) => (
            <option key={p.id} value={p.id}>
              {p.code} — {p.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by outcome kind"
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as any)}
          className="rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm"
        >
          <option value="all">All Kinds (PO &amp; PSO)</option>
          <option value="PO">Program Outcome (PO)</option>
          <option value="PSO">Program Specific Outcome (PSO)</option>
        </select>

        <select
          aria-label="Filter by active status"
          value={activeFilter}
          onChange={(e) => setActiveFilter(e.target.value as any)}
          className="rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm"
        >
          <option value="all">Active &amp; Inactive</option>
          <option value="true">Active Only</option>
          <option value="false">Inactive Only</option>
        </select>

        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search PO, PSO, PEO, code or statement..."
          aria-label="Search outcomes"
          className="min-w-[200px] flex-1 rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
        />
      </div>

      {loading && !overview ? (
        <div className="mt-6 rounded-lg border border-[#D5DBD7] bg-white p-8 text-center text-sm text-[#5D676E]">
          Loading Outcome-based education workspace...
        </div>
      ) : (
        <div className="mt-5">
          {/* TAB 1: OUTCOME OVERVIEW DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div data-testid="outcomes-dashboard-panel" className="space-y-6">
              <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Program Outcomes (PO)</div>
                  <div className="mt-1 text-xl font-bold text-[#1E3A5F]">{kpis.total_pos ?? 0}</div>
                  <div className="text-[11px] text-[#5D676E]">{kpis.total_psos ?? 0} PSOs</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">PEOs &amp; Missions</div>
                  <div className="mt-1 text-xl font-bold text-[#22272B]">
                    {kpis.total_peos ?? 0} / {kpis.total_missions ?? 0}
                  </div>
                  <div className="text-[11px] text-[#5D676E]">{kpis.total_peo_mission_mappings ?? 0} mapped</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Competencies &amp; PIs</div>
                  <div className="mt-1 text-xl font-bold text-[#22272B]">
                    {kpis.total_competencies ?? 0} / {kpis.total_performance_indicators ?? 0}
                  </div>
                  <div className="text-[11px] text-[#5D676E]">CL / PI indicators</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Course Outcomes</div>
                  <div className="mt-1 text-xl font-bold text-[#22272B]">{kpis.total_course_outcomes ?? 0}</div>
                  <div className="text-[11px] text-[#5D676E]">{kpis.total_co_po_mappings ?? 0} CO-PO links</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Avg CO Attainment</div>
                  <div className="mt-1 text-xl font-bold text-[#1F7A4D]">{kpis.avg_co_attainment ?? '0.00'}</div>
                  <div className="text-[11px] text-[#5D676E]">Scale 0.00 – 3.00</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Avg PO/PSO Attainment</div>
                  <div className="mt-1 text-xl font-bold text-[#1E3A5F]">{kpis.avg_po_attainment ?? '0.00'}</div>
                  <div className="text-[11px] text-[#5D676E]">Strength-weighted</div>
                </div>
              </section>

              {/* Difference Between PO and PSO Guide Card */}
              <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
                <h2 className="text-base font-semibold text-[#22272B]">Difference Between PO and PSO</h2>
                <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
                  <div className="rounded border border-[#D5DBD7] bg-[#E6ECF3] p-3.5">
                    <div className="font-bold text-[#1E3A5F]">Program Outcome (PO)</div>
                    <p className="mt-1 text-[#22272B]">
                      {poGuide?.PO ||
                        'Broad engineering and graduate attributes (PO1–PO12) applicable across all degree programmes (problem analysis, ethics, communication, lifelong learning).'}
                    </p>
                  </div>
                  <div className="rounded border border-[#D5DBD7] bg-[#FBF1DA] p-3.5">
                    <div className="font-bold text-[#22272B]">Program Specific Outcome (PSO)</div>
                    <p className="mt-1 text-[#22272B]">
                      {poGuide?.PSO ||
                        'Discipline-specific technical competencies (PSO1–PSO4) defined by a department for a particular programme.'}
                    </p>
                  </div>
                </div>
              </section>

              {/* Recent Final Attainment Snapshots */}
              <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
                <h2 className="text-base font-semibold text-[#22272B]">Recent Final Attainment Snapshots</h2>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
                    <thead>
                      <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                        <th className="px-3 py-2">Course</th>
                        <th className="px-3 py-2">Outcome</th>
                        <th className="px-3 py-2 text-center">Final Attainment</th>
                        <th className="px-3 py-2 text-center">Level</th>
                        <th className="px-3 py-2">Computed (IST)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D5DBD7]">
                      {(overview?.recent_attainment || []).map((r: any) => (
                        <tr key={r.id}>
                          <td className="px-3 py-2 font-medium text-[#1E3A5F]">
                            {r.course_code} — {r.course_title}
                          </td>
                          <td className="px-3 py-2">
                            <Badge variant={r.outcome_type === 'CO' ? 'info' : 'success'}>
                              {r.outcome_type}: {r.outcome_code}
                            </Badge>
                          </td>
                          <td className="px-3 py-2 text-center font-bold">{r.value}</td>
                          <td className="px-3 py-2 text-center">L{r.attainment_level ?? 0}</td>
                          <td className="px-3 py-2 text-xs text-[#5D676E]">{r.computed_at_ist}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: PO / PSO, COMPETENCY LEVELS & PERFORMANCE INDICATORS */}
          {activeTab === 'po_pso_cl_pi' && (
            <div data-testid="outcomes-po-pso-panel" className="space-y-6">
              <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#22272B]">
                      Program Outcomes (PO / PSO), Competency Levels (CL) &amp; Performance Indicators (PI)
                    </h2>
                    <p className="text-xs text-[#5D676E]">
                      Add/edit PO &amp; PSO statements, toggle Active/Inactive, and attach hierarchical Competency Levels and Performance Indicators.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="quiet" onClick={() => setImportEntity('competencies_pis')}>
                      Import CL/PI CSV
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        downloadCsv(
                          `/api/v1/outcomes/program-outcomes/export?${buildFilterQs()}`,
                          'outcomes_po_pso_cl_pi.csv'
                        )
                      }
                    >
                      Export PO/PSO/CL &amp; PI
                    </Button>
                    <Button variant="primary" onClick={() => handlePrint('po_pso')}>
                      Print PO/PSO/CL &amp; PI
                    </Button>
                  </div>
                </div>

                {/* Add PO / PSO Form */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const pid = newPoProgId || programs?.[0]?.id;
                    if (!pid || !newPoStatement.trim()) return;
                    await apiAction(
                      '/api/v1/outcomes/program-outcomes',
                      'POST',
                      {
                        program_id: pid,
                        kind: newPoKind,
                        code: newPoCode,
                        statement: newPoStatement.trim(),
                        is_active: true,
                      },
                      `Saved ${newPoKind} ${newPoCode}.`
                    );
                    setNewPoStatement('');
                    await loadWorkspace();
                  }}
                  className="flex flex-wrap gap-2 rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3"
                >
                  <select
                    value={newPoProgId || programs?.[0]?.id || ''}
                    onChange={(e) => setNewPoProgId(e.target.value)}
                    className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
                  >
                    {programs.map((p: any) => (
                      <option key={p.id} value={p.id}>
                        {p.code}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newPoKind}
                    onChange={(e) => setNewPoKind(e.target.value as any)}
                    className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="PO">PO (Program Outcome)</option>
                    <option value="PSO">PSO (Program Specific Outcome)</option>
                  </select>
                  <input
                    type="text"
                    value={newPoCode}
                    onChange={(e) => setNewPoCode(e.target.value)}
                    placeholder="PO1 / PSO1"
                    className="w-28 rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={newPoStatement}
                    onChange={(e) => setNewPoStatement(e.target.value)}
                    placeholder="Enter PO or PSO statement..."
                    className="min-w-[220px] flex-1 rounded border border-[#D5DBD7] bg-white px-3 py-1.5 text-xs"
                  />
                  <Button type="submit" variant="primary">
                    + Add PO / PSO
                  </Button>
                </form>

                {/* Add Competency Level & Performance Indicator Quick Bar */}
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const pid = targetPoForComp || poList?.[0]?.id;
                      if (!pid || !compStatement.trim()) return;
                      await apiAction(
                        '/api/v1/outcomes/competencies',
                        'POST',
                        { po_id: pid, code: compCode, statement: compStatement.trim() },
                        `Added Competency Level ${compCode}.`
                      );
                      setCompStatement('');
                      await loadWorkspace();
                    }}
                    className="flex flex-wrap gap-2 rounded border border-[#D5DBD7] p-3 text-xs"
                  >
                    <select
                      value={targetPoForComp || poList?.[0]?.id || ''}
                      onChange={(e) => setTargetPoForComp(e.target.value)}
                      className="rounded border border-[#D5DBD7] px-2 py-1"
                    >
                      {poList.map((po) => (
                        <option key={po.id} value={po.id}>
                          {po.program_code} · {po.code}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={compCode}
                      onChange={(e) => setCompCode(e.target.value)}
                      placeholder="CL1.1"
                      className="w-20 rounded border border-[#D5DBD7] px-2 py-1"
                    />
                    <input
                      type="text"
                      required
                      value={compStatement}
                      onChange={(e) => setCompStatement(e.target.value)}
                      placeholder="Competency level statement..."
                      className="flex-1 rounded border border-[#D5DBD7] px-2 py-1"
                    />
                    <Button type="submit" variant="secondary">
                      + Competency
                    </Button>
                  </form>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const pid = targetPoForPi || poList?.[0]?.id;
                      if (!pid || !piStatement.trim()) return;
                      await apiAction(
                        '/api/v1/outcomes/performance-indicators',
                        'POST',
                        {
                          po_id: pid,
                          competency_id: targetCompForPi || null,
                          code: piCode,
                          statement: piStatement.trim(),
                        },
                        `Added Performance Indicator ${piCode}.`
                      );
                      setPiStatement('');
                      await loadWorkspace();
                    }}
                    className="flex flex-wrap gap-2 rounded border border-[#D5DBD7] p-3 text-xs"
                  >
                    <select
                      value={targetPoForPi || poList?.[0]?.id || ''}
                      onChange={(e) => setTargetPoForPi(e.target.value)}
                      className="rounded border border-[#D5DBD7] px-2 py-1"
                    >
                      {poList.map((po) => (
                        <option key={po.id} value={po.id}>
                          {po.program_code} · {po.code}
                        </option>
                      ))}
                    </select>
                    <select
                      value={targetCompForPi}
                      onChange={(e) => setTargetCompForPi(e.target.value)}
                      className="rounded border border-[#D5DBD7] px-2 py-1"
                    >
                      <option value="">Optional CL</option>
                      {poList
                        .flatMap((po) => po.competencies || [])
                        .map((c: any) => (
                          <option key={c.id} value={c.id}>
                            {c.code}
                          </option>
                        ))}
                    </select>
                    <input
                      type="text"
                      value={piCode}
                      onChange={(e) => setPiCode(e.target.value)}
                      placeholder="1.1.1"
                      className="w-20 rounded border border-[#D5DBD7] px-2 py-1"
                    />
                    <input
                      type="text"
                      required
                      value={piStatement}
                      onChange={(e) => setPiStatement(e.target.value)}
                      placeholder="Performance indicator..."
                      className="flex-1 rounded border border-[#D5DBD7] px-2 py-1"
                    />
                    <Button type="submit" variant="secondary">
                      + Add PI
                    </Button>
                  </form>
                </div>

                {/* PO / PSO Hierarchy Cards */}
                <div className="space-y-3">
                  {poList.map((po) => (
                    <div key={po.id} className="rounded-md border border-[#D5DBD7] p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Badge variant={po.kind === 'PO' ? 'info' : 'attention'}>{po.kind}</Badge>
                            <span className="font-bold text-[#1E3A5F]">
                              {po.program_code} · {po.code}
                            </span>
                            <Badge variant={po.is_active ? 'success' : 'neutral'}>
                              {po.is_active ? 'Active' : 'Inactive'}
                            </Badge>
                          </div>
                          <p className="text-sm text-[#22272B]">{po.statement}</p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            variant="quiet"
                            onClick={async () => {
                              await apiAction(
                                `/api/v1/outcomes/program-outcomes/${po.id}`,
                                'PUT',
                                {
                                  program_id: po.program_id,
                                  code: po.code,
                                  kind: po.kind,
                                  statement: po.statement,
                                  is_active: !po.is_active,
                                },
                                `Toggled ${po.code} ${!po.is_active ? 'Active' : 'Inactive'}.`
                              );
                              await loadWorkspace();
                            }}
                          >
                            {po.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                          <Button
                            variant="quiet"
                            onClick={async () => {
                              await apiAction(`/api/v1/outcomes/program-outcomes/${po.id}`, 'DELETE', undefined, `Deleted ${po.code}.`);
                              await loadWorkspace();
                            }}
                          >
                            Delete
                          </Button>
                        </div>
                      </div>

                      {(po.competencies || []).length > 0 && (
                        <div className="mt-3 space-y-2 border-t border-[#D5DBD7] pt-3 pl-3 text-xs">
                          {(po.competencies || []).map((cl: any) => (
                            <div key={cl.id} className="rounded bg-[#F4F6F3] p-2.5">
                              <div className="flex items-center justify-between">
                                <span>
                                  <strong className="text-[#1E3A5F]">{cl.code}:</strong> {cl.statement}
                                </span>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiAction(`/api/v1/outcomes/competencies/${cl.id}`, 'DELETE', undefined, `Deleted ${cl.code}.`);
                                    await loadWorkspace();
                                  }}
                                  className="text-[#B42318] underline"
                                >
                                  Remove CL
                                </button>
                              </div>
                              {(cl.performance_indicators || []).length > 0 && (
                                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[#5D676E]">
                                  {(cl.performance_indicators || []).map((pi: any) => (
                                    <li key={pi.id} className="flex items-center justify-between">
                                      <span>
                                        <strong>PI {pi.code}:</strong> {pi.statement}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await apiAction(
                                            `/api/v1/outcomes/performance-indicators/${pi.id}`,
                                            'DELETE',
                                            undefined,
                                            `Deleted PI ${pi.code}.`
                                          );
                                          await loadWorkspace();
                                        }}
                                        className="text-[#B42318] underline"
                                      >
                                        Delete PI
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* TAB 3: PEO, DEPARTMENT MISSION & PEO-MISSION CORRELATION MATRIX */}
          {activeTab === 'peo_mission' && (
            <div data-testid="outcomes-peo-mission-panel" className="space-y-6">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* PEO Section */}
                <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
                    <h2 className="text-base font-semibold text-[#22272B]">
                      Program Educational Objectives (PEO)
                    </h2>
                    <div className="flex gap-1.5">
                      <Button
                        variant="secondary"
                        onClick={() => downloadCsv(`/api/v1/outcomes/peos/export?${buildFilterQs()}`, 'outcomes_peos.csv')}
                      >
                        Export PEO
                      </Button>
                      <Button variant="primary" onClick={() => handlePrint('peo')}>
                        Print PEO
                      </Button>
                    </div>
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const pid = peoProgId || programs?.[0]?.id;
                      if (!pid || !peoStatement.trim()) return;
                      await apiAction(
                        '/api/v1/outcomes/peos',
                        'POST',
                        { program_id: pid, code: peoCode, statement: peoStatement.trim(), is_active: true },
                        `Saved ${peoCode}.`
                      );
                      setPeoStatement('');
                      await loadWorkspace();
                    }}
                    className="flex flex-wrap gap-2"
                  >
                    <select
                      value={peoProgId || programs?.[0]?.id || ''}
                      onChange={(e) => setPeoProgId(e.target.value)}
                      className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
                    >
                      {programs.map((p: any) => (
                        <option key={p.id} value={p.id}>
                          {p.code}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={peoCode}
                      onChange={(e) => setPeoCode(e.target.value)}
                      placeholder="PEO1"
                      className="w-24 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      required
                      value={peoStatement}
                      onChange={(e) => setPeoStatement(e.target.value)}
                      placeholder="PEO statement..."
                      className="flex-1 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
                    />
                    <Button type="submit" variant="primary">
                      + Add PEO
                    </Button>
                  </form>

                  <div className="space-y-2">
                    {peoList.map((peo) => (
                      <div key={peo.id} className="flex items-start justify-between gap-2 rounded border border-[#D5DBD7] p-3 text-xs">
                        <div>
                          <div className="font-semibold text-[#1E3A5F]">
                            {peo.program_code} · {peo.code}{' '}
                            <Badge variant={peo.is_active ? 'success' : 'neutral'}>
                              {peo.is_active ? 'Active' : 'Inactive'}
                            </Badge>
                          </div>
                          <div className="mt-1 text-[#22272B]">{peo.statement}</div>
                        </div>
                        <Button
                          variant="quiet"
                          onClick={async () => {
                            await apiAction(
                              `/api/v1/outcomes/peos/${peo.id}`,
                              'PUT',
                              {
                                program_id: peo.program_id,
                                code: peo.code,
                                statement: peo.statement,
                                is_active: !peo.is_active,
                              },
                              `Updated ${peo.code}.`
                            );
                            await loadWorkspace();
                          }}
                        >
                          {peo.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Department Wise Mission Section */}
                <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
                    <h2 className="text-base font-semibold text-[#22272B]">Department-Wise Vision &amp; Mission</h2>
                    <div className="flex gap-1.5">
                      <Button
                        variant="secondary"
                        onClick={() =>
                          downloadCsv(`/api/v1/outcomes/missions/export?${buildFilterQs()}`, 'outcomes_missions.csv')
                        }
                      >
                        Export Mission
                      </Button>
                      <Button variant="primary" onClick={() => handlePrint('mission')}>
                        Print Mission
                      </Button>
                    </div>
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const did = misDeptId || departments?.[0]?.id;
                      if (!did || !misStatement.trim()) return;
                      await apiAction(
                        '/api/v1/outcomes/missions',
                        'POST',
                        {
                          department_id: did,
                          kind: misKind,
                          code: misCode,
                          statement: misStatement.trim(),
                          is_active: true,
                        },
                        `Saved ${misKind} ${misCode}.`
                      );
                      setMisStatement('');
                      await loadWorkspace();
                    }}
                    className="flex flex-wrap gap-2"
                  >
                    <select
                      value={misDeptId || departments?.[0]?.id || ''}
                      onChange={(e) => setMisDeptId(e.target.value)}
                      className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
                    >
                      {departments.map((d: any) => (
                        <option key={d.id} value={d.id}>
                          {d.code}
                        </option>
                      ))}
                    </select>
                    <select
                      value={misKind}
                      onChange={(e) => setMisKind(e.target.value as any)}
                      className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
                    >
                      <option value="mission">Mission</option>
                      <option value="vision">Vision</option>
                    </select>
                    <input
                      type="text"
                      value={misCode}
                      onChange={(e) => setMisCode(e.target.value)}
                      placeholder="M1 / V1"
                      className="w-20 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      required
                      value={misStatement}
                      onChange={(e) => setMisStatement(e.target.value)}
                      placeholder="Department mission or vision statement..."
                      className="flex-1 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
                    />
                    <Button type="submit" variant="primary">
                      + Add Mission
                    </Button>
                  </form>

                  <div className="space-y-2">
                    {missionList.map((m) => (
                      <div key={m.id} className="flex items-start justify-between gap-2 rounded border border-[#D5DBD7] p-3 text-xs">
                        <div>
                          <div className="font-semibold text-[#1E3A5F]">
                            {m.department_code} · [{m.kind}] {m.code}{' '}
                            <Badge variant={m.is_active ? 'success' : 'neutral'}>
                              {m.is_active ? 'Active' : 'Inactive'}
                            </Badge>
                          </div>
                          <div className="mt-1 text-[#22272B]">{m.statement}</div>
                        </div>
                        <Button
                          variant="quiet"
                          onClick={async () => {
                            await apiAction(
                              `/api/v1/outcomes/missions/${m.id}`,
                              'PUT',
                              {
                                department_id: m.department_id,
                                kind: m.kind,
                                code: m.code,
                                statement: m.statement,
                                is_active: !m.is_active,
                              },
                              `Updated ${m.code}.`
                            );
                            await loadWorkspace();
                          }}
                        >
                          {m.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* PEO and Mission Correlation Matrix with Justification */}
              <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#22272B]">
                      PEO and Department Mission Correlation Matrix &amp; Justifications
                    </h2>
                    <p className="text-xs text-[#5D676E]">
                      Establish correlation strength (1 Low, 2 Medium, 3 High) and justification between PEOs and Department Missions.
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      downloadCsv(
                        `/api/v1/outcomes/peo-mission-maps/export?${buildFilterQs()}`,
                        'outcomes_peo_mission_mapping.csv'
                      )
                    }
                  >
                    Export PEO &amp; Mission Mapping
                  </Button>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const pid = pmPeoId || peoList?.[0]?.id;
                    const mid = pmMissionId || missionList?.[0]?.id;
                    if (!pid || !mid) return;
                    await apiAction(
                      '/api/v1/outcomes/peo-mission-maps',
                      'POST',
                      {
                        peo_id: pid,
                        mission_id: mid,
                        strength: Number(pmStrength),
                        justification: pmJustification,
                      },
                      'Saved PEO-Mission correlation mapping.'
                    );
                    setPmJustification('');
                    await loadWorkspace();
                  }}
                  className="flex flex-wrap gap-2"
                >
                  <select
                    value={pmPeoId || peoList?.[0]?.id || ''}
                    onChange={(e) => setPmPeoId(e.target.value)}
                    className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
                  >
                    {peoList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.program_code} · {p.code}
                      </option>
                    ))}
                  </select>
                  <select
                    value={pmMissionId || missionList?.[0]?.id || ''}
                    onChange={(e) => setPmMissionId(e.target.value)}
                    className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
                  >
                    {missionList.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.department_code} · {m.code}
                      </option>
                    ))}
                  </select>
                  <select
                    value={pmStrength}
                    onChange={(e) => setPmStrength(e.target.value)}
                    className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
                  >
                    <option value="1">1 — Low</option>
                    <option value="2">2 — Medium</option>
                    <option value="3">3 — High</option>
                  </select>
                  <input
                    type="text"
                    value={pmJustification}
                    onChange={(e) => setPmJustification(e.target.value)}
                    placeholder="Justification for mapping PEO with Mission..."
                    className="min-w-[220px] flex-1 rounded border border-[#D5DBD7] px-3 py-1.5 text-xs"
                  />
                  <Button type="submit" variant="primary">
                    Map PEO &amp; Mission
                  </Button>
                </form>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
                    <thead>
                      <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                        <th className="px-3 py-2">Programme · PEO</th>
                        <th className="px-3 py-2">Department · Mission</th>
                        <th className="px-3 py-2 text-center">Strength</th>
                        <th className="px-3 py-2">Justification</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D5DBD7]">
                      {peoMissionMaps.map((pm) => (
                        <tr key={`${pm.peo_id}-${pm.mission_id}`}>
                          <td className="px-3 py-2 font-semibold text-[#1E3A5F]">
                            {pm.program_code} · {pm.peo_code}
                          </td>
                          <td className="px-3 py-2 font-medium">
                            {pm.department_code} · {pm.mission_code}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <Badge variant="info">{pm.strength}</Badge>
                          </td>
                          <td className="px-3 py-2 text-xs text-[#5D676E]">{pm.justification || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB 4: OUTCOME ATTAINMENT ENGINE & CO-PO MATRIX */}
          {activeTab === 'attainment' && (
            <OutcomeAttainmentTab
              offerings={overview?.lookups?.offerings || []}
              courses={overview?.lookups?.courses || []}
              programs={programs}
              posList={poList}
              cosList={coList}
              coPoMaps={coPoMaps}
              attainmentRows={attainmentList}
              lastComputedResult={lastComputedResult}
              onSaveCo={async (payload) => {
                await apiAction('/api/v1/outcomes/course-outcomes', 'POST', payload, 'Saved Course Outcome.');
                await loadWorkspace();
              }}
              onSaveCoPoMap={async (payload) => {
                await apiAction('/api/v1/outcomes/co-po-maps', 'POST', payload, 'Saved CO-PO mapping.');
                await loadWorkspace();
              }}
              onComputeAttainment={async (payload) => {
                const res = await apiAction(
                  '/api/v1/outcomes/attainment/compute',
                  'POST',
                  payload,
                  'Computed Direct, Indirect & Final CO and strength-weighted PO/PSO attainment.'
                );
                setLastComputedResult(res);
                await loadWorkspace();
              }}
              onOpenImportSheet={(ent) => {
                setImportResult(null);
                setImportEntity(ent);
              }}
            />
          )}

          {/* TAB 5 & TAB 6: REPORTS SECTION (13 REPORTS) & SETTINGS SECTION */}
          {(activeTab === 'reports' || activeTab === 'settings') && (
            <OutcomesReportsAndSettingsTab
              mode={activeTab === 'reports' ? 'reports' : 'settings'}
              selectedReportKey={selectedReportKey}
              onSelectReportKey={(k) => setSelectedReportKey(k)}
              courseCodeSearch={courseCodeSearch}
              onChangeCourseCodeSearch={(val) => setCourseCodeSearch(val)}
              reportData={reportData}
              onExportReportCsv={(k) =>
                downloadCsv(`/api/v1/outcomes/reports/${k}/export?${buildFilterQs()}`, `outcomes_${k}.csv`)
              }
              onPrintReport={(k, extra) => handlePrint(k, extra)}
              onJumpToSettings={() => setActiveTab('settings')}
              programs={programs}
              academicYears={overview?.lookups?.academic_years || []}
              settingsBundle={settingsBundle}
              onSaveSetting={async (payload) => {
                await apiAction('/api/v1/outcomes/settings', 'POST', payload, `Saved ${payload.kind} setting.`);
                await loadWorkspace();
              }}
              onExportSettingsCsv={() =>
                downloadCsv(`/api/v1/outcomes/settings/export?${buildFilterQs()}`, 'outcomes_obe_settings.csv')
              }
              onSaveTemplate={async (payload) => {
                await apiAction('/api/v1/outcomes/templates', 'POST', payload, 'Saved custom OBE print header and footer.');
                await loadWorkspace();
              }}
            />
          )}
        </div>
      )}

      {/* UNIFIED CSV IMPORT SIDE SHEET */}
      {importEntity && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#D5DBD7] pb-3">
              <h2 className="text-lg font-bold text-[#22272B]">Import OBE CSV ({importEntity})</h2>
              <button type="button" onClick={() => setImportEntity(null)} className="text-sm underline">
                Close
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {(['program_outcomes', 'peos', 'missions', 'competencies_pis', 'co_po_maps', 'peo_mission_maps'] as const).map(
                (ent) => (
                  <button
                    key={ent}
                    type="button"
                    onClick={() => {
                      setImportEntity(ent);
                      setImportResult(null);
                    }}
                    className={`rounded px-2.5 py-1 text-xs ${
                      importEntity === ent ? 'bg-[#1E3A5F] text-white' : 'bg-[#F4F6F3] text-[#22272B]'
                    }`}
                  >
                    {ent}
                  </button>
                )
              )}
            </div>

            <Button
              variant="secondary"
              onClick={() =>
                downloadCsv(`/api/v1/outcomes/imports/${importEntity}/template`, `outcomes_${importEntity}_template.csv`)
              }
            >
              Download {importEntity} CSV template
            </Button>

            <textarea
              rows={7}
              value={importCsvText}
              onChange={(e) => setImportCsvText(e.target.value)}
              placeholder="Paste CSV header and rows here..."
              className="w-full rounded border border-[#D5DBD7] p-3 font-mono text-xs"
            />

            <div className="flex justify-end gap-2">
              <Button variant="quiet" onClick={() => setImportEntity(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={async () => {
                  const res = await apiAction(
                    `/api/v1/outcomes/imports/${importEntity}`,
                    'POST',
                    { csv: importCsvText, mode: 'upsert' },
                    `Processed ${importEntity} CSV import.`
                  );
                  setImportResult(res);
                  await loadWorkspace();
                }}
              >
                Run CSV import
              </Button>
            </div>

            {importResult && (
              <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 text-xs space-y-2">
                <div>
                  Imported: <strong>{importResult.ok_rows}</strong> / {importResult.total_rows} · Errors:{' '}
                  <strong className="text-[#B42318]">{importResult.error_rows}</strong>
                </div>
                {importResult.error_rows > 0 && (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      downloadCsv(
                        `/api/v1/outcomes/import-jobs/${importResult.import_job_id}/errors`,
                        `outcomes_import_errors_${importResult.import_job_id}.csv`
                      )
                    }
                  >
                    Download validation error CSV
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
