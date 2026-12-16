'use client';

import React, { useState, useEffect } from 'react';
import { Button, Badge } from '@campus-erp/ui';

interface Props {
  activeTab: string;
  settings: any;
  reportsCatalog: Array<{ code: string; category: string; title: string; description: string }>;
  optionalOffers: any[];
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  downloadCsv: (url: string, filename: string) => Promise<void>;
  printPdf: (payload: Record<string, any>) => Promise<void>;
  refreshAll: () => Promise<void>;
}

type SettingsSubTab =
  | 'heads'
  | 'groups'
  | 'series_modes'
  | 'banks_gateways'
  | 'config_email'
  | 'templates'
  | 'screen_access';

export function ReportsAndSettingsTabs({
  activeTab,
  settings,
  reportsCatalog,
  optionalOffers,
  apiAction,
  downloadCsv,
  printPdf,
  refreshAll,
}: Props) {
  // Reports state
  const [selectedReportCode, setSelectedReportCode] = useState('daily_collection');
  const [repAyId, setRepAyId] = useState('all');
  const [repDeptId, setRepDeptId] = useState('all');
  const [repStudentStatus, setRepStudentStatus] = useState('all');
  const [repStudentTypeId, setRepStudentTypeId] = useState('all');
  const [repBankNameId, setRepBankNameId] = useState('all');
  const [repFromDate, setRepFromDate] = useState('');
  const [repToDate, setRepToDate] = useState('');
  const [repHeadSearch, setRepHeadSearch] = useState('');
  const [includeCancelled, setIncludeCancelled] = useState(false);
  const [reportOutput, setReportOutput] = useState<any>(null);
  const [hiddenCols, setHiddenCols] = useState<string[]>([]);

  // Settings sub-tab state
  const [subTab, setSubTab] = useState<SettingsSubTab>('heads');
  const [headTypeFilter, setHeadTypeFilter] = useState('all');
  const [headName, setHeadName] = useState('');
  const [headType, setHeadType] = useState('fee');
  const [headFacility, setHeadFacility] = useState('academic');
  const [headSortOrder, setHeadSortOrder] = useState(10);
  const [headCustomTag, setHeadCustomTag] = useState('');
  const [headParentId, setHeadParentId] = useState('');

  const [groupKind, setGroupKind] = useState<'parent_head' | 'head_group'>('parent_head');
  const [groupName, setGroupName] = useState('');

  const [seriesPurpose, setSeriesPurpose] = useState('fee_receipt');
  const [seriesName, setSeriesName] = useState('');
  const [seriesPrefix, setSeriesPrefix] = useState('ACA-26-');
  const [seriesFacilityBind, setSeriesFacilityBind] = useState('academic');
  const [newModeLabel, setNewModeLabel] = useState('');

  const [newBankLabel, setNewBankLabel] = useState('');
  const [bankNameId, setBankNameId] = useState('');
  const [accName, setAccName] = useState('');
  const [accNo, setAccNo] = useState('');
  const [accIfsc, setAccIfsc] = useState('');

  const [optHeadId, setOptHeadId] = useState('');
  const [optAmount, setOptAmount] = useState('3500.00');

  // Template designer state
  const [selectedTmplId, setSelectedTmplId] = useState('');
  const [tmplName, setTmplName] = useState('');
  const [tmplKind, setTmplKind] = useState<'fee_receipt' | 'challan' | 'general_receipt' | 'other'>('fee_receipt');
  const [tmplSubKind, setTmplSubKind] = useState('student');
  const [tmplBodyHtml, setTmplBodyHtml] = useState('');
  const [tmplCustomCss, setTmplCustomCss] = useState('');
  const [tmplIsDefault, setTmplIsDefault] = useState(true);

  // Screen access state
  const [grantScreen, setGrantScreen] = useState('fees.quick_collect');
  const [grantRoleId, setGrantRoleId] = useState('');

  const executeReport = async (code = selectedReportCode) => {
    const params: Record<string, string> = {
      include_cancelled: String(includeCancelled),
    };
    if (repAyId !== 'all') params.academic_year_id = repAyId;
    if (repDeptId !== 'all') params.department_id = repDeptId;
    if (repStudentStatus !== 'all') params.student_status = repStudentStatus;
    if (repStudentTypeId !== 'all') params.student_type_id = repStudentTypeId;
    if (repBankNameId !== 'all') params.bank_name_id = repBankNameId;
    if (repFromDate) params.from_date = repFromDate;
    if (repToDate) params.to_date = repToDate;
    if (repHeadSearch) params.head_search = repHeadSearch;

    const qs = new URLSearchParams(params).toString();
    const res = await fetch(`/api/v1/fees/reports/${code}?${qs}`, { credentials: 'include' });
    if (res.ok) {
      const json = await res.json();
      setReportOutput(json);
      setHiddenCols([]);
    }
  };

  useEffect(() => {
    if (activeTab === 'reports') {
      executeReport(selectedReportCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, selectedReportCode]);

  // =========================================================================
  // TAB 13: REPORTS V1 & V2 (33 REPORT DEFINITIONS + TALLY + COLUMN CHOOSER)
  // =========================================================================
  if (activeTab === 'reports') {
    const visibleCols = (reportOutput?.columns || []).filter((c: string) => !hiddenCols.includes(c));
    return (
      <div className="space-y-6">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#22272B]">
                Fees Analytics & Tally Integration Reports ({reportsCatalog.length} Reports)
              </h2>
              <p className="text-xs text-[#5D676E]">
                {reportOutput?.report?.description || 'Select any Fees report, customize columns, export CSV, or print PDF.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  const colsParam = visibleCols.length > 0 ? `&columns=${encodeURIComponent(visibleCols.join(','))}` : '';
                  downloadCsv(
                    `/api/v1/fees/reports/${selectedReportCode}/export?include_cancelled=${includeCancelled}${colsParam}&raw=1`,
                    `${selectedReportCode}.csv`
                  );
                }}
              >
                Export Filtered CSV
              </Button>
              <Button
                variant="primary"
                onClick={() =>
                  printPdf({
                    print_kind: 'fee_report',
                    report_code: selectedReportCode,
                    filters: {
                      academic_year_id: repAyId,
                      include_cancelled: includeCancelled,
                    },
                  })
                }
              >
                Print Report PDF
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <select
              aria-label="Select Fees Report"
              value={selectedReportCode}
              onChange={(e) => setSelectedReportCode(e.target.value)}
              className="sm:col-span-2 border-2 border-[#1E3A5F] rounded px-3 py-1.5 text-xs font-semibold bg-white text-[#22272B]"
            >
              {reportsCatalog.map((r) => (
                <option key={r.code} value={r.code}>
                  [{r.category}] {r.title}
                </option>
              ))}
            </select>

            <select
              value={repAyId}
              onChange={(e) => setRepAyId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">All Academic Years</option>
              {(settings?.academicYears || []).map((ay: any) => (
                <option key={ay.id} value={ay.id}>
                  {ay.label}
                </option>
              ))}
            </select>

            <select
              value={repDeptId}
              onChange={(e) => setRepDeptId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">All Departments</option>
              {(settings?.departments || []).map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              placeholder="From Date (YYYY-MM-DD)"
              value={repFromDate}
              onChange={(e) => setRepFromDate(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="To Date (YYYY-MM-DD)"
              value={repToDate}
              onChange={(e) => setRepToDate(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <select
              value={repStudentStatus}
              onChange={(e) => setRepStudentStatus(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">Active & Inactive Students</option>
              <option value="active">Active Students Only</option>
              <option value="inactive">Inactive / Alumni</option>
            </select>
            <select
              value={repStudentTypeId}
              onChange={(e) => setRepStudentTypeId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">All Student Types</option>
              {(settings?.studentTypes || []).map((st: any) => (
                <option key={st.id} value={st.id}>
                  {st.label}
                </option>
              ))}
            </select>
            <select
              value={repBankNameId}
              onChange={(e) => setRepBankNameId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">All Banks (Tally Filter)</option>
              {(settings?.bankNames || []).map((b: any) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Smart Search Fee / Fine Head..."
              value={repHeadSearch}
              onChange={(e) => setRepHeadSearch(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <label className="flex items-center gap-2 text-xs text-[#22272B]">
              <input
                type="checkbox"
                checked={includeCancelled}
                onChange={(e) => setIncludeCancelled(e.target.checked)}
              />
              Display Cancelled Receipts
            </label>
            <Button variant="primary" onClick={() => executeReport(selectedReportCode)}>
              Apply Report Filters
            </Button>
          </div>

          {/* Column Customization Bar */}
          {(reportOutput?.columns || []).length > 0 && (
            <div className="pt-2 border-t border-[#F4F6F3] flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[#5D676E]">Customize Columns:</span>
              {reportOutput.columns.map((col: string) => {
                const checked = !hiddenCols.includes(col);
                return (
                  <label key={col} className="inline-flex items-center gap-1 bg-[#F4F6F3] px-2 py-0.5 rounded">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setHiddenCols(checked ? [...hiddenCols, col] : hiddenCols.filter((c) => c !== col))
                      }
                    />
                    <span>{col}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#22272B]">
              {reportOutput?.report?.title} ({reportOutput?.total_rows || 0} rows)
            </span>
            {reportOutput?.summary?.total_net_collection && (
              <Badge variant="success">Net Collection: ₹{reportOutput.summary.total_net_collection}</Badge>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  {visibleCols.map((c: string) => (
                    <th key={c} className="p-2.5 capitalize">
                      {c.replace(/_/g, ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(reportOutput?.rows || []).length === 0 ? (
                  <tr>
                    <td colSpan={Math.max(1, visibleCols.length)} className="p-6 text-center text-[#5D676E]">
                      No report rows match the selected filters.
                    </td>
                  </tr>
                ) : (
                  (reportOutput?.rows || []).map((row: any, idx: number) => (
                    <tr key={idx} className="border-t border-[#D5DBD7]">
                      {visibleCols.map((c: string) => (
                        <td key={c} className="p-2.5">
                          {String(row[c] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 14: SETTINGS V1 & V2
  // =========================================================================
  const cfg = settings?.generalConfig || {};

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-3 flex flex-wrap gap-1.5">
        {(
          [
            { id: 'heads', label: 'Fee, Fine, Concession & Scholarship Heads' },
            { id: 'groups', label: 'Parent Heads & Head Groups' },
            { id: 'series_modes', label: 'Receipt Series & Payment Modes' },
            { id: 'banks_gateways', label: 'Banks & Payment Gateways' },
            { id: 'config_email', label: 'General Config, Email & Optional Fees' },
            { id: 'templates', label: 'Receipt, Challan & Statement Designs' },
            { id: 'screen_access', label: 'Screen Access Grants' },
          ] as Array<{ id: SettingsSubTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
              subTab === t.id ? 'bg-[#1E3A5F] text-white' : 'bg-[#F4F6F3] text-[#22272B] hover:bg-[#D5DBD7]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. Fee / Fine / Concession / Scholarship Heads */}
      {subTab === 'heads' && (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-4">
          <h3 className="text-sm font-semibold text-[#22272B]">
            Manage Fee, Fine, Concession & Scholarship Heads (with Custom Tag & Priority Order)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
            <input
              type="text"
              placeholder="Head Name (e.g. Tuition Fee)"
              value={headName}
              onChange={(e) => setHeadName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <select
              value={headType}
              onChange={(e) => setHeadType(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="fee">Fee Head</option>
              <option value="fine">Fine Head</option>
              <option value="concession">Concession Head</option>
              <option value="scholarship">Scholarship Head</option>
            </select>
            <select
              value={headFacility}
              onChange={(e) => setHeadFacility(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="academic">Academic</option>
              <option value="transport">Transport</option>
              <option value="hostel">Hostel</option>
              <option value="other">Other</option>
            </select>
            <select
              value={headParentId}
              onChange={(e) => setHeadParentId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="">Parent Head (Optional)</option>
              {(settings?.headGroups || [])
                .filter((g: any) => g.kind === 'parent_head')
                .map((g: any) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
            </select>
            <input
              type="text"
              placeholder="Custom Tag (e.g. CORE_TUITION)"
              value={headCustomTag}
              onChange={(e) => setHeadCustomTag(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <div className="flex gap-1">
              <input
                type="number"
                title="Allocation Priority Sort Order"
                value={headSortOrder}
                onChange={(e) => setHeadSortOrder(Number(e.target.value) || 10)}
                className="w-16 border border-[#D5DBD7] rounded px-2 py-1.5 text-xs"
              />
              <Button
                variant="primary"
                onClick={async () => {
                  if (!headName.trim()) return;
                  await apiAction(
                    '/api/v1/fees/heads',
                    'POST',
                    {
                      name: headName,
                      head_type: headType,
                      facility: headFacility,
                      parent_head_id: headParentId || undefined,
                      custom_tag: headCustomTag || undefined,
                      sort_order: headSortOrder,
                    },
                    'Fee head added'
                  );
                  setHeadName('');
                  setHeadCustomTag('');
                  await refreshAll();
                }}
              >
                Add
              </Button>
            </div>
          </div>

          <div className="flex gap-2">
            {['all', 'fee', 'fine', 'concession', 'scholarship'].map((ht) => (
              <button
                key={ht}
                type="button"
                onClick={() => setHeadTypeFilter(ht)}
                className={`px-2.5 py-1 rounded text-xs capitalize ${
                  headTypeFilter === ht ? 'bg-[#23362F] text-white' : 'bg-[#F4F6F3]'
                }`}
              >
                {ht}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  <th className="p-2">Priority</th>
                  <th className="p-2">Head Name</th>
                  <th className="p-2">Type</th>
                  <th className="p-2">Facility</th>
                  <th className="p-2">Parent Head</th>
                  <th className="p-2">Custom Tag</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Toggle</th>
                </tr>
              </thead>
              <tbody>
                {(settings?.feeHeads || [])
                  .filter((h: any) => (headTypeFilter === 'all' ? true : h.head_type === headTypeFilter))
                  .map((h: any) => (
                    <tr key={h.id} className="border-t border-[#D5DBD7]">
                      <td className="p-2 font-mono">{h.sort_order}</td>
                      <td className="p-2 font-semibold">{h.name}</td>
                      <td className="p-2 capitalize">{h.head_type}</td>
                      <td className="p-2 capitalize">{h.facility}</td>
                      <td className="p-2">{h.parent_head_name || '-'}</td>
                      <td className="p-2 font-mono">{h.custom_tag || '-'}</td>
                      <td className="p-2">
                        <Badge variant={h.is_active ? 'success' : 'neutral'}>{h.is_active ? 'Active' : 'Inactive'}</Badge>
                      </td>
                      <td className="p-2">
                        <Button
                          variant="quiet"
                          onClick={async () => {
                            await apiAction(
                              `/api/v1/fees/heads/${h.id}`,
                              'PUT',
                              { is_active: !h.is_active },
                              `Updated ${h.name} status`
                            );
                            await refreshAll();
                          }}
                        >
                          {h.is_active ? 'Make Inactive' : 'Make Active'}
                        </Button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. Parent Heads & Head Groups (Active/Inactive only + Linked Heads Count) */}
      {subTab === 'groups' && (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <h3 className="text-sm font-semibold text-[#22272B]">Parent Heads & Head Groups (with Linked Heads Count)</h3>
          <div className="flex flex-wrap gap-2">
            <select
              value={groupKind}
              onChange={(e) => setGroupKind(e.target.value as any)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="parent_head">Parent Head</option>
              <option value="head_group">Head Group</option>
            </select>
            <input
              type="text"
              placeholder="Group / Parent Head Name"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs w-64"
            />
            <Button
              variant="primary"
              onClick={async () => {
                if (!groupName.trim()) return;
                await apiAction('/api/v1/fees/head-groups', 'POST', { kind: groupKind, name: groupName }, 'Head group saved');
                setGroupName('');
                await refreshAll();
              }}
            >
              Add Group
            </Button>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F6F3] text-[#5D676E]">
              <tr>
                <th className="p-2">Kind</th>
                <th className="p-2">Name</th>
                <th className="p-2">Linked Heads Count</th>
                <th className="p-2">Active / Inactive Status</th>
                <th className="p-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {(settings?.headGroups || []).map((g: any) => (
                <tr key={g.id} className="border-t border-[#D5DBD7]">
                  <td className="p-2 capitalize">{g.kind.replace('_', ' ')}</td>
                  <td className="p-2 font-semibold">{g.name}</td>
                  <td className="p-2">
                    <Badge variant="info">{g.linked_heads_count} Linked Heads</Badge>
                  </td>
                  <td className="p-2">
                    <Badge variant={g.is_active ? 'success' : 'neutral'}>{g.is_active ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  <td className="p-2">
                    <Button
                      variant="quiet"
                      onClick={async () => {
                        await apiAction(`/api/v1/fees/head-groups/${g.id}`, 'PUT', { is_active: !g.is_active }, 'Status toggled');
                        await refreshAll();
                      }}
                    >
                      {g.is_active ? 'Make Inactive' : 'Make Active'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 3. Separate Receipt Series & Payment Modes */}
      {subTab === 'series_modes' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#22272B]">
              Separate Receipt & Challan Series (Academic, Transport, Hostel, General, Admission Form)
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={seriesPurpose}
                onChange={(e) => setSeriesPurpose(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs bg-white"
              >
                <option value="fee_receipt">Academic / Facility Fee Receipt</option>
                <option value="general_receipt">General Fee Receipt</option>
                <option value="challan">Challan Series</option>
                <option value="other">Admission Form Receipt</option>
              </select>
              <select
                value={seriesFacilityBind}
                onChange={(e) => setSeriesFacilityBind(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs bg-white"
              >
                <option value="academic">Bind: Academic</option>
                <option value="transport">Bind: Transport</option>
                <option value="hostel">Bind: Hostel</option>
                <option value="general">Bind: General Fee</option>
                <option value="admission_form">Bind: Admission Form</option>
                <option value="challan">Bind: Challan</option>
              </select>
              <input
                type="text"
                placeholder="Series Name"
                value={seriesName}
                onChange={(e) => setSeriesName(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <div className="flex gap-1">
                <input
                  type="text"
                  placeholder="Prefix (e.g. ACA-26-)"
                  value={seriesPrefix}
                  onChange={(e) => setSeriesPrefix(e.target.value)}
                  className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
                />
                <Button
                  variant="primary"
                  onClick={async () => {
                    if (!seriesName.trim()) return;
                    await apiAction(
                      '/api/v1/fees/settings/series',
                      'POST',
                      {
                        purpose: seriesPurpose,
                        name: seriesName,
                        prefix: seriesPrefix,
                        facility_bind: seriesFacilityBind,
                      },
                      'Receipt series created'
                    );
                    setSeriesName('');
                    await refreshAll();
                  }}
                >
                  Add
                </Button>
              </div>
            </div>

            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">Purpose</th>
                  <th className="p-2">Prefix / Next</th>
                  <th className="p-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {(settings?.numberSeries || []).map((s: any) => (
                  <tr key={s.id} className="border-t border-[#D5DBD7]">
                    <td className="p-2 font-medium">{s.name}</td>
                    <td className="p-2">{s.purpose}</td>
                    <td className="p-2 font-mono">
                      {s.prefix}#{s.next_number}
                    </td>
                    <td className="p-2">
                      <Badge variant={s.is_active ? 'success' : 'neutral'}>{s.is_active ? 'Active' : 'Inactive'}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#22272B]">Custom Payment Modes</h3>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Payment Mode Label (e.g. POS Card / BharatQR)"
                value={newModeLabel}
                onChange={(e) => setNewModeLabel(e.target.value)}
                className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <Button
                variant="primary"
                onClick={async () => {
                  if (!newModeLabel.trim()) return;
                  await apiAction(
                    '/api/v1/fees/settings/lookups',
                    'POST',
                    { list_code: 'payment_mode', label: newModeLabel },
                    'Payment mode saved'
                  );
                  setNewModeLabel('');
                  await refreshAll();
                }}
              >
                Add Mode
              </Button>
            </div>
            <div className="space-y-1 text-xs">
              {(settings?.paymentModes || []).map((pm: any) => (
                <div key={pm.id} className="flex items-center justify-between border-b border-[#F4F6F3] py-1.5">
                  <span className="font-medium">{pm.label}</span>
                  <Button
                    variant="quiet"
                    onClick={async () => {
                      await apiAction(
                        '/api/v1/fees/settings/lookups',
                        'POST',
                        { id: pm.id, list_code: 'payment_mode', label: pm.label, is_active: !pm.is_active },
                        'Payment mode status updated'
                      );
                      await refreshAll();
                    }}
                  >
                    {pm.is_active ? 'Active (Disable)' : 'Inactive (Enable)'}
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. Banks & Payment Gateways (Razorpay, PayU Activation Copy, Eazypay ICICI, Orange) */}
      {subTab === 'banks_gateways' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#22272B]">Bank Names & College Bank Accounts</h3>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Add Bank Name (e.g. State Bank of India)"
                value={newBankLabel}
                onChange={(e) => setNewBankLabel(e.target.value)}
                className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <Button
                variant="secondary"
                onClick={async () => {
                  if (!newBankLabel.trim()) return;
                  await apiAction(
                    '/api/v1/fees/settings/lookups',
                    'POST',
                    { list_code: 'bank_name', label: newBankLabel },
                    'Bank name added'
                  );
                  setNewBankLabel('');
                  await refreshAll();
                }}
              >
                Add Bank Name
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#F4F6F3]">
              <select
                value={bankNameId || settings?.bankNames?.[0]?.id || ''}
                onChange={(e) => setBankNameId(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs bg-white"
              >
                <option value="">Select Bank Name...</option>
                {(settings?.bankNames || []).map((b: any) => (
                  <option key={b.id} value={b.id}>
                    {b.label} ({b.is_active ? 'Active' : 'Inactive'})
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Account Holder Name"
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="Account Number"
                value={accNo}
                onChange={(e) => setAccNo(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <div className="flex gap-1">
                <input
                  type="text"
                  placeholder="IFSC Code"
                  value={accIfsc}
                  onChange={(e) => setAccIfsc(e.target.value)}
                  className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
                />
                <Button
                  variant="primary"
                  onClick={async () => {
                    if (!accName || !accNo || !accIfsc) return;
                    await apiAction(
                      '/api/v1/fees/bank-accounts',
                      'POST',
                      {
                        bank_name_id: bankNameId || settings?.bankNames?.[0]?.id,
                        account_name: accName,
                        account_no: accNo,
                        ifsc: accIfsc,
                      },
                      'Bank account saved'
                    );
                    setAccName('');
                    setAccNo('');
                    setAccIfsc('');
                    await refreshAll();
                  }}
                >
                  Save
                </Button>
              </div>
            </div>

            <div className="space-y-1 text-xs">
              {(settings?.bankAccounts || []).map((ba: any) => (
                <div key={ba.id} className="flex items-center justify-between border-b border-[#F4F6F3] py-1.5">
                  <span>
                    <strong>{ba.account_name}</strong> — {ba.account_no} ({ba.ifsc})
                  </span>
                  <Badge variant={ba.is_active ? 'success' : 'neutral'}>{ba.is_active ? 'Active' : 'Inactive'}</Badge>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#22272B]">
              Online Payment Gateways (Razorpay Primary + PayU, Eazypay ICICI & Orange Config)
            </h3>
            <div className="bg-[#FBF1DA] border border-[#E3A21A] rounded p-2.5 flex items-center justify-between text-xs">
              <span>PayU Merchant Activation Onboarding URL</span>
              <Button
                variant="secondary"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    navigator.clipboard.writeText(settings?.gatewayConfigs?.payu_activation_url || '');
                  }
                }}
              >
                Copy Activation Link
              </Button>
            </div>

            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  <th className="p-2">Gateway</th>
                  <th className="p-2">Default</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(settings?.gatewayConfigs?.gateways || {}).map(([key, gw]: [string, any]) => {
                  const isDefault = settings?.gatewayConfigs?.default_gateway === key;
                  return (
                    <tr key={key} className="border-t border-[#D5DBD7]">
                      <td className="p-2 font-semibold">{gw.label}</td>
                      <td className="p-2">{isDefault ? <Badge variant="success">Default</Badge> : '-'}</td>
                      <td className="p-2">
                        <Badge variant={gw.enabled ? 'info' : 'neutral'}>{gw.enabled ? 'Active' : 'Inactive'}</Badge>
                      </td>
                      <td className="p-2 flex gap-1">
                        <Button
                          variant="quiet"
                          onClick={async () => {
                            await apiAction(
                              '/api/v1/fees/settings/gateways',
                              'PUT',
                              {
                                default_gateway: key,
                                gateways: { [key]: { ...gw, enabled: true, is_default: true } },
                              },
                              `${gw.label} set as active default`
                            );
                            await refreshAll();
                          }}
                        >
                          Set Default
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. General Configuration, Email Recipients & Optional Fee Offers */}
      {subTab === 'config_email' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-2.5 text-xs">
            <h3 className="text-sm font-semibold text-[#22272B]">Rules & General Configuration</h3>
            {[
              { key: 'display_fees_in_student_account', label: 'Display Fees Details in Student Account' },
              { key: 'enable_payment_gateway_in_student_account', label: 'Enable Payment Gateway Option in Student Account' },
              { key: 'display_general_receipt_in_student_account', label: 'Display General Receipt in Student Account' },
              { key: 'enable_neft_dd_in_student_account', label: 'Enable NEFT/DD Option in Student Account (Instalments only)' },
              { key: 'enable_student_modify_fee_amount', label: 'Enable Students to Modify Payable Fee Amount' },
              { key: 'restrict_faculty_modify_receipt_no', label: 'Restrict Non-Admin Staff from Modifying Receipt Number' },
              { key: 'restrict_faculty_modify_payment_date', label: 'Restrict Non-Admin Staff from Modifying Receipt Date' },
              { key: 'display_excess_fee_in_student_account', label: 'Display Excess Fee Amount in Student Account' },
              { key: 'enforce_sequential_installments', label: 'Enforce Sequential Instalment Payment Order' },
            ].map((item) => (
              <label key={item.key} className="flex items-center justify-between border-b border-[#F4F6F3] py-1.5">
                <span className="text-[#22272B]">{item.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(cfg[item.key])}
                  onChange={async (e) => {
                    await apiAction(
                      '/api/v1/fees/settings/general-config',
                      'PUT',
                      { [item.key]: e.target.checked },
                      'General configuration updated'
                    );
                    await refreshAll();
                  }}
                />
              </label>
            ))}
          </div>

          <div className="space-y-4">
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-2 text-xs">
              <h3 className="text-sm font-semibold text-[#22272B]">Fee Receipt Email Recipients</h3>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(settings?.emailRecipients?.send_to_students)}
                  onChange={async (e) => {
                    await apiAction(
                      '/api/v1/fees/settings/email-recipients',
                      'PUT',
                      { send_to_students: e.target.checked },
                      'Email recipients updated'
                    );
                    await refreshAll();
                  }}
                />
                Send Automated Receipt Email to Students
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(settings?.emailRecipients?.send_to_employees)}
                  onChange={async (e) => {
                    await apiAction(
                      '/api/v1/fees/settings/email-recipients',
                      'PUT',
                      { send_to_employees: e.target.checked },
                      'Email recipients updated'
                    );
                    await refreshAll();
                  }}
                />
                Send Automated Receipt Email to Employees / Accounts
              </label>
            </div>

            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-2 text-xs">
              <h3 className="text-sm font-semibold text-[#22272B]">Optional Fee Offers (Student Portal)</h3>
              <div className="flex gap-2">
                <select
                  value={optHeadId || settings?.feeHeads?.[0]?.id || ''}
                  onChange={(e) => setOptHeadId(e.target.value)}
                  className="flex-1 border border-[#D5DBD7] rounded px-2 py-1.5 bg-white"
                >
                  {(settings?.feeHeads || []).map((h: any) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.facility})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={optAmount}
                  onChange={(e) => setOptAmount(e.target.value)}
                  className="w-28 border border-[#D5DBD7] rounded px-2 py-1.5"
                />
                <Button
                  variant="primary"
                  onClick={async () => {
                    const ayId = settings?.academicYears?.[0]?.id;
                    const fh = optHeadId || settings?.feeHeads?.[0]?.id;
                    if (!ayId || !fh) return;
                    await apiAction(
                      '/api/v1/fees/optional-fees',
                      'POST',
                      { academic_year_id: ayId, fee_head_id: fh, amount: optAmount },
                      'Optional fee offer published'
                    );
                    await refreshAll();
                  }}
                >
                  Publish Offer
                </Button>
              </div>
              {optionalOffers.map((o) => (
                <div key={o.id} className="flex justify-between border-t border-[#F4F6F3] pt-1.5">
                  <span>
                    {o.fee_head_name} ({o.academic_year_label}) — <strong>₹{o.amount}</strong>
                  </span>
                  <Button
                    variant="quiet"
                    onClick={async () => {
                      await apiAction(`/api/v1/fees/optional-fees/${o.id}`, 'DELETE', undefined, 'Offer deleted');
                      await refreshAll();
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

      {/* 6. Editable Receipt, Challan, General Receipt & Fee Statement Templates */}
      {subTab === 'templates' && (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <h3 className="text-sm font-semibold text-[#22272B]">
            Customizable Receipt, Challan, General Receipt & Student Fee Statement Designs
          </h3>
          <div className="flex flex-wrap gap-1.5 text-[11px] text-[#1E3A5F]">
            {[
              '{{receipt_no}}',
              '{{receipt_datetime}}',
              '{{dob}}',
              '{{scholarship_balance}}',
              '{{installment_summary}}',
              '{{amount_in_words}}',
              '{{instrument_date}}',
              '{{bank_name}}',
              '{{bank_account_name}}',
              '{{generated_by_id}}',
              '{{signature_html}}',
              '{{printed_timestamp}}',
              '{{student_type}}',
              '{{photo_html}}',
              '{{head_distribution_html}}',
              '{{payment_history_html}}',
            ].map((p) => (
              <span key={p} className="bg-[#E6ECF3] px-2 py-0.5 rounded font-mono">
                {p}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <select
              value={selectedTmplId}
              onChange={(e) => {
                const tid = e.target.value;
                setSelectedTmplId(tid);
                const found = (settings?.documentTemplates || []).find((t: any) => t.id === tid);
                if (found) {
                  setTmplName(found.name);
                  setTmplKind(found.kind);
                  setTmplSubKind(found.layout?.sub_kind || 'student');
                  setTmplBodyHtml(found.body_html || '');
                  setTmplCustomCss(found.layout?.custom_css || '');
                  setTmplIsDefault(Boolean(found.is_default));
                }
              }}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="">+ Add New Receipt / Statement Design</option>
              {(settings?.documentTemplates || []).map((t: any) => (
                <option key={t.id} value={t.id}>
                  [{t.kind}] {t.name} {t.is_default ? '(Default)' : ''}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Design Name"
              value={tmplName}
              onChange={(e) => setTmplName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <select
              value={tmplKind}
              onChange={(e) => setTmplKind(e.target.value as any)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="fee_receipt">Fee Receipt</option>
              <option value="challan">Challan Receipt</option>
              <option value="general_receipt">General Receipt</option>
              <option value="other">Fee Statement Template</option>
            </select>
            <select
              value={tmplSubKind}
              onChange={(e) => setTmplSubKind(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="student">Student Copy / General (Student)</option>
              <option value="employee">Employee Copy / General (Employee)</option>
              <option value="external">General Receipt (External)</option>
              <option value="fee_statement">Student Fee Statement</option>
            </select>
          </div>

          <textarea
            rows={4}
            placeholder="HTML Body Template..."
            value={tmplBodyHtml}
            onChange={(e) => setTmplBodyHtml(e.target.value)}
            className="w-full border border-[#D5DBD7] rounded p-2 text-xs font-mono"
          />
          <input
            type="text"
            placeholder="Custom CSS..."
            value={tmplCustomCss}
            onChange={(e) => setTmplCustomCss(e.target.value)}
            className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs font-mono"
          />
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={tmplIsDefault}
                onChange={(e) => setTmplIsDefault(e.target.checked)}
              />
              Set as Default Design for this Kind
            </label>
            <Button
              variant="primary"
              onClick={async () => {
                if (!tmplName.trim()) return;
                await apiAction(
                  '/api/v1/fees/settings/document-templates',
                  'POST',
                  {
                    id: selectedTmplId || undefined,
                    kind: tmplKind,
                    name: tmplName,
                    sub_kind: tmplSubKind,
                    body_html: tmplBodyHtml,
                    custom_css: tmplCustomCss,
                    is_default: tmplIsDefault,
                  },
                  'Document design saved'
                );
                await refreshAll();
              }}
            >
              Design & Save Template
            </Button>
          </div>
        </div>
      )}

      {/* 7. Screen Access Grants */}
      {subTab === 'screen_access' && (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <h3 className="text-sm font-semibold text-[#22272B]">Screen Access — Grant New Access</h3>
          <div className="flex flex-wrap gap-2">
            <select
              value={grantScreen}
              onChange={(e) => setGrantScreen(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="fees.quick_collect">Quick Collect</option>
              <option value="fees.fee_structure">Fee Structure</option>
              <option value="fees.instalments">Instalments</option>
              <option value="fees.reports">Reports V2</option>
              <option value="fees.settings">Settings V2</option>
            </select>
            <select
              value={grantRoleId || settings?.roles?.[0]?.id || ''}
              onChange={(e) => setGrantRoleId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              {(settings?.roles || []).map((r: any) => (
                <option key={r.id} value={r.id}>
                  Role: {r.name}
                </option>
              ))}
            </select>
            <Button
              variant="primary"
              onClick={async () => {
                const rid = grantRoleId || settings?.roles?.[0]?.id;
                if (!rid) return;
                await apiAction(
                  '/api/v1/fees/settings/screen-grants',
                  'POST',
                  { screen: grantScreen, role_id: rid, can_view: true, can_add: true, can_edit: true },
                  'Screen access granted'
                );
                await refreshAll();
              }}
            >
              Grant Screen Access
            </Button>
          </div>
          <div className="space-y-1 text-xs">
            {(settings?.screenGrants || []).map((g: any) => (
              <div key={g.id} className="flex items-center justify-between border-b border-[#F4F6F3] py-1.5">
                <span>
                  <strong>{g.screen}</strong> → {g.role_name || g.user_name || g.username}
                </span>
                <Button
                  variant="quiet"
                  onClick={async () => {
                    await apiAction(`/api/v1/fees/settings/screen-grants/${g.id}`, 'DELETE', undefined, 'Grant removed');
                    await refreshAll();
                  }}
                >
                  Delete
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
