'use client';

import React, { useState, useEffect } from 'react';
import { Button, Badge, EmptyState } from '@campus-erp/ui';

interface ProjectListReportTabProps {
  report: any;
  lookups: any;
  filters: {
    department_id: string;
    offering_id: string;
    kind: string;
    project_type_id: string;
    guide_id: string;
    rubric_id: string;
    evaluation_status: string;
    search: string;
  };
  onFilterChange: (patch: Partial<ProjectListReportTabProps['filters']>) => void;
  onExportCsv: () => Promise<void>;
  onPrintPdf: () => Promise<void>;
  onOpenProject: (workId: string) => void;
}

export function ProjectListReportTab({
  report,
  lookups,
  filters,
  onFilterChange,
  onExportCsv,
  onPrintPdf,
  onOpenProject,
}: ProjectListReportTabProps) {
  const rows: any[] = report?.data || [];
  const summary = report?.summary || {
    total_projects: 0,
    total_attendees: 0,
    total_evaluated_students: 0,
    overall_average_weighted_pct: '0.00',
  };

  return (
    <div data-testid="project-list-report-tab" className="space-y-5">
      {/* Filter Bar */}
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#22272B]">Project list report</h2>
            <p className="text-xs text-[#5D676E]">
              Consolidated register of student projects, seminars, and internships with rubric weightages and evaluated scores.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onExportCsv}>
              Export report CSV
            </Button>
            <Button variant="primary" size="sm" onClick={onPrintPdf}>
              Print report PDF
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            aria-label="Search project list report"
            placeholder="Search project title, course, guide, or org..."
            value={filters.search}
            onChange={(e) => onFilterChange({ search: e.target.value })}
            className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded"
          />

          <select
            aria-label="Filter report by department"
            value={filters.department_id}
            onChange={(e) => onFilterChange({ department_id: e.target.value })}
            className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
          >
            <option value="all">All departments</option>
            {(lookups?.departments || []).map((d: any) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter report by work kind"
            value={filters.kind}
            onChange={(e) => onFilterChange({ kind: e.target.value })}
            className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
          >
            <option value="all">All work kinds</option>
            <option value="project">Project</option>
            <option value="seminar">Seminar</option>
            <option value="internship">Internship</option>
          </select>

          <select
            aria-label="Filter report by project type"
            value={filters.project_type_id}
            onChange={(e) => onFilterChange({ project_type_id: e.target.value })}
            className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
          >
            <option value="all">All project types</option>
            {(lookups?.project_types || []).map((pt: any) => (
              <option key={pt.id} value={pt.id}>
                {pt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter report by course offering"
            value={filters.offering_id}
            onChange={(e) => onFilterChange({ offering_id: e.target.value })}
            className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
          >
            <option value="all">All course offerings</option>
            {(lookups?.offerings || []).map((o: any) => (
              <option key={o.id} value={o.id}>
                {o.course_code} — {o.term_name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter report by faculty guide"
            value={filters.guide_id}
            onChange={(e) => onFilterChange({ guide_id: e.target.value })}
            className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
          >
            <option value="all">All faculty guides</option>
            {(lookups?.faculty_guides || []).map((g: any) => (
              <option key={g.id} value={g.id}>
                {g.full_name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter report by rubric"
            value={filters.rubric_id}
            onChange={(e) => onFilterChange({ rubric_id: e.target.value })}
            className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
          >
            <option value="all">All rubrics</option>
            {(lookups?.rubrics || []).map((r: any) => (
              <option key={r.id} value={r.id}>
                {r.code} — {r.title.slice(0, 45)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter report by evaluation status"
            value={filters.evaluation_status}
            onChange={(e) => onFilterChange({ evaluation_status: e.target.value })}
            className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
          >
            <option value="all">All evaluation statuses</option>
            <option value="evaluated">Evaluated</option>
            <option value="partial">Partially evaluated</option>
            <option value="pending">Pending evaluation</option>
          </select>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
          <p className="text-xs text-[#5D676E]">Matching projects</p>
          <p className="text-2xl font-bold text-[#22272B] mt-1">{summary.total_projects}</p>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
          <p className="text-xs text-[#5D676E]">Total student attendees</p>
          <p className="text-2xl font-bold text-[#1E3A5F] mt-1">{summary.total_attendees}</p>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
          <p className="text-xs text-[#5D676E]">Fully evaluated attendees</p>
          <p className="text-2xl font-bold text-[#1F7A4D] mt-1">{summary.total_evaluated_students}</p>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
          <p className="text-xs text-[#5D676E]">Overall weighted average</p>
          <p className="text-2xl font-bold text-[#22272B] mt-1">
            {summary.overall_average_weighted_pct}%
          </p>
        </div>
      </div>

      {/* Report Table */}
      {rows.length === 0 ? (
        <EmptyState
          title="No projects match the current report filters"
          description="Adjust the department, project type, or evaluation status filters above to view matching projects."
        />
      ) : (
        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-x-auto">
          <table className="w-full text-[13px] border-collapse">
            <thead>
              <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left">
                <th className="p-3 font-semibold text-[#22272B]">Project title &amp; organisation</th>
                <th className="p-3 font-semibold text-[#22272B]">Kind &amp; type</th>
                <th className="p-3 font-semibold text-[#22272B]">Course &amp; guide</th>
                <th className="p-3 font-semibold text-[#22272B]">Duration (DD/MM/YYYY)</th>
                <th className="p-3 font-semibold text-[#22272B]">Rubrics &amp; weights</th>
                <th className="p-3 font-semibold text-[#22272B]">Attendees</th>
                <th className="p-3 font-semibold text-[#22272B]">Status &amp; avg</th>
                <th className="p-3 font-semibold text-[#22272B]">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {rows.map((r) => (
                <tr key={r.work_id} className="hover:bg-[#F4F6F3]/60">
                  <td className="p-3 align-top">
                    <div className="font-semibold text-[#22272B]">{r.title}</div>
                    {r.organisation && (
                      <div className="text-xs text-[#5D676E] mt-0.5">{r.organisation}</div>
                    )}
                  </td>
                  <td className="p-3 align-top">
                    <div className="flex flex-col gap-1 items-start">
                      <Badge variant="info">{r.kind}</Badge>
                      <span className="text-xs text-[#5D676E]">{r.project_type_label}</span>
                    </div>
                  </td>
                  <td className="p-3 align-top text-xs">
                    <div className="font-medium text-[#22272B]">{r.course_code || '—'}</div>
                    <div className="text-[#5D676E]">Guide: {r.guide_name || 'Unassigned'}</div>
                  </td>
                  <td className="p-3 align-top text-xs text-[#5D676E]">
                    {r.from_date_display || '—'} to {r.to_date_display || '—'}
                  </td>
                  <td className="p-3 align-top text-xs text-[#22272B]">
                    {r.attached_rubrics_summary || 'None attached'}
                  </td>
                  <td className="p-3 align-top text-xs">
                    <div className="font-semibold text-[#22272B]">
                      {r.evaluated_students_count} / {r.attendees_count} evaluated
                    </div>
                    {r.attendees_summary && (
                      <div className="text-[#5D676E] mt-0.5 max-w-[200px] truncate" title={r.attendees_summary}>
                        {r.attendees_summary}
                      </div>
                    )}
                  </td>
                  <td className="p-3 align-top">
                    <div className="flex flex-col gap-1 items-start">
                      <Badge
                        variant={
                          r.evaluation_status === 'evaluated'
                            ? 'success'
                            : r.evaluation_status === 'partial'
                            ? 'attention'
                            : 'neutral'
                        }
                      >
                        {r.evaluation_status}
                      </Badge>
                      <span className="text-xs font-bold text-[#1E3A5F]">
                        {r.average_weighted_pct}%
                      </span>
                    </div>
                  </td>
                  <td className="p-3 align-top">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onOpenProject(String(r.work_id))}
                    >
                      Open dashboard
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface RubricsSettingsTabProps {
  settingsBundle: any;
  onSaveSettings: (payload: Record<string, any>) => Promise<void>;
  onUpsertProjectType: (payload: Record<string, any>, id?: string) => Promise<void>;
  onDeleteProjectType: (id: string) => Promise<void>;
  onSaveTemplate: (payload: Record<string, any>) => Promise<void>;
}

export function RubricsSettingsTab({
  settingsBundle,
  onSaveSettings,
  onUpsertProjectType,
  onDeleteProjectType,
  onSaveTemplate,
}: RubricsSettingsTabProps) {
  const gs = settingsBundle?.general_settings || {};
  const [enforceWeight100, setEnforceWeight100] = useState(gs.enforce_weightage_100_pct ?? true);
  const [defaultLevels, setDefaultLevels] = useState(String(gs.default_scale_levels ?? 4));
  const [fullContentPrint, setFullContentPrint] = useState(
    gs.full_content_print_no_truncate ?? true
  );

  // Project Types Manager
  const [ptLabel, setPtLabel] = useState('');
  const [ptCode, setPtCode] = useState('');
  const [ptKind, setPtKind] = useState('project');

  // Editable Document Template Designer
  const templates: any[] = settingsBundle?.templates || [];
  const firstTmpl = templates[0] || {};
  const [tmplId, setTmplId] = useState(firstTmpl.id || '');
  const [tmplName, setTmplName] = useState(
    firstTmpl.name || 'Official Full-Content Rubric Assessment Matrix Template'
  );
  const [tmplOrientation, setTmplOrientation] = useState<'portrait' | 'landscape'>(
    firstTmpl.orientation || 'landscape'
  );
  const [tmplHeader, setTmplHeader] = useState(firstTmpl.layout?.header_html || '');
  const [tmplBody, setTmplBody] = useState(firstTmpl.body_html || '');
  const [tmplFooter, setTmplFooter] = useState(firstTmpl.layout?.footer_html || '');

  useEffect(() => {
    setEnforceWeight100(gs.enforce_weightage_100_pct ?? true);
    setDefaultLevels(String(gs.default_scale_levels ?? 4));
    setFullContentPrint(gs.full_content_print_no_truncate ?? true);
  }, [settingsBundle]);

  useEffect(() => {
    if (templates[0]) {
      setTmplId(templates[0].id || '');
      setTmplName(templates[0].name || '');
      setTmplOrientation(templates[0].orientation || 'landscape');
      setTmplHeader(templates[0].layout?.header_html || '');
      setTmplBody(templates[0].body_html || '');
      setTmplFooter(templates[0].layout?.footer_html || '');
    }
  }, [settingsBundle?.templates]);

  return (
    <div data-testid="rubrics-settings-tab" className="space-y-6">
      {/* 1. New Project Type Options Manager */}
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#22272B]">
            Project type options (shared lookup list: project_type)
          </h2>
          <p className="text-xs text-[#5D676E]">
            Configure project, capstone, mini-project, research, prototype, seminar, and internship categories available across the college.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7]">
          <input
            type="text"
            aria-label="Project type label"
            placeholder="Option label (e.g. Interdisciplinary Capstone)"
            value={ptLabel}
            onChange={(e) => setPtLabel(e.target.value)}
            className="sm:col-span-2 px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
          />
          <select
            aria-label="Project type default kind"
            value={ptKind}
            onChange={(e) => setPtKind(e.target.value)}
            className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
          >
            <option value="project">Default: Project</option>
            <option value="seminar">Default: Seminar</option>
            <option value="internship">Default: Internship</option>
          </select>
          <Button
            variant="primary"
            size="sm"
            disabled={!ptLabel.trim()}
            onClick={async () => {
              await onUpsertProjectType({
                code: ptCode.trim() || undefined,
                label: ptLabel.trim(),
                default_kind: ptKind,
                is_active: true,
              });
              setPtLabel('');
              setPtCode('');
            }}
          >
            Add project type
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {(settingsBundle?.project_types || []).map((pt: any) => (
            <div
              key={pt.id}
              className="flex items-center justify-between gap-2 p-3 border border-[#D5DBD7] rounded text-xs"
            >
              <div>
                <div className="font-semibold text-[#22272B] flex items-center gap-2">
                  <span>{pt.label}</span>
                  <Badge variant={pt.is_active ? 'success' : 'neutral'}>
                    {pt.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
                <div className="text-[#5D676E] mt-0.5">
                  Code: {pt.code || 'auto'} · Linked projects: {pt.projects_count ?? 0}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    onUpsertProjectType(
                      { label: pt.label, code: pt.code, is_active: !pt.is_active },
                      String(pt.id)
                    )
                  }
                >
                  {pt.is_active ? 'Deactivate' : 'Activate'}
                </Button>
                {(pt.projects_count ?? 0) === 0 && (
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={() => onDeleteProjectType(String(pt.id))}
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. General Module Settings */}
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-4">
        <h2 className="text-base font-bold text-[#22272B]">General rubrics &amp; projects rules</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <label className="flex items-start gap-2.5 p-3 border border-[#D5DBD7] rounded cursor-pointer">
            <input
              type="checkbox"
              checked={enforceWeight100}
              onChange={(e) => setEnforceWeight100(e.target.checked)}
              className="mt-0.5"
            />
            <div>
              <div className="font-semibold text-[#22272B]">Enforce 100% total rubric weightage</div>
              <div className="text-[#5D676E] mt-0.5">
                Require attached rubrics on a project to sum to exactly 100.00%.
              </div>
            </div>
          </label>

          <label className="flex items-start gap-2.5 p-3 border border-[#D5DBD7] rounded cursor-pointer">
            <input
              type="checkbox"
              checked={fullContentPrint}
              onChange={(e) => setFullContentPrint(e.target.checked)}
              className="mt-0.5"
            />
            <div>
              <div className="font-semibold text-[#22272B]">Full-content print output (no truncation)</div>
              <div className="text-[#5D676E] mt-0.5">
                Render full 500-char titles, PI statements, and complete level descriptions in PDF prints.
              </div>
            </div>
          </label>

          <div className="p-3 border border-[#D5DBD7] rounded">
            <label htmlFor="default-scale-levels" className="font-semibold text-[#22272B] block mb-1">
              Default scale levels ({defaultLevels}) · Max title limit: 500 chars
            </label>
            <input
              id="default-scale-levels"
              type="number"
              min={2}
              max={10}
              value={defaultLevels}
              onChange={(e) => setDefaultLevels(e.target.value)}
              className="w-24 px-2 py-1 border border-[#D5DBD7] rounded"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <Button
            variant="primary"
            size="sm"
            onClick={() =>
              onSaveSettings({
                enforce_weightage_100_pct: enforceWeight100,
                default_scale_levels: Number(defaultLevels || 4),
                full_content_print_no_truncate: fullContentPrint,
              })
            }
          >
            Save general settings
          </Button>
        </div>
      </div>

      {/* 3. Editable Print Document Template */}
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#22272B]">
            Editable print template (document_template)
          </h2>
          <p className="text-xs text-[#5D676E]">
            Customize header, body, and footer HTML used when printing full-content rubrics, project evaluations, and the project list report.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="md:col-span-2">
            <label htmlFor="rub-tmpl-name" className="block font-semibold text-[#22272B] mb-1">
              Template name
            </label>
            <input
              id="rub-tmpl-name"
              type="text"
              value={tmplName}
              onChange={(e) => setTmplName(e.target.value)}
              className="w-full px-3 py-1.5 border border-[#D5DBD7] rounded"
            />
          </div>
          <div>
            <label htmlFor="rub-tmpl-orient" className="block font-semibold text-[#22272B] mb-1">
              Page orientation
            </label>
            <select
              id="rub-tmpl-orient"
              value={tmplOrientation}
              onChange={(e) => setTmplOrientation(e.target.value as any)}
              className="w-full px-3 py-1.5 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="landscape">Landscape (A4)</option>
              <option value="portrait">Portrait (A4)</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <label htmlFor="rub-tmpl-header" className="block font-semibold text-[#22272B] mb-1">
              Header HTML
            </label>
            <textarea
              id="rub-tmpl-header"
              rows={2}
              value={tmplHeader}
              onChange={(e) => setTmplHeader(e.target.value)}
              className="w-full p-2 font-mono border border-[#D5DBD7] rounded"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="rub-tmpl-body" className="block font-semibold text-[#22272B] mb-1">
              Body HTML
            </label>
            <textarea
              id="rub-tmpl-body"
              rows={2}
              value={tmplBody}
              onChange={(e) => setTmplBody(e.target.value)}
              className="w-full p-2 font-mono border border-[#D5DBD7] rounded"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="rub-tmpl-footer" className="block font-semibold text-[#22272B] mb-1">
              Footer HTML
            </label>
            <textarea
              id="rub-tmpl-footer"
              rows={2}
              value={tmplFooter}
              onChange={(e) => setTmplFooter(e.target.value)}
              className="w-full p-2 font-mono border border-[#D5DBD7] rounded"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            variant="primary"
            size="sm"
            onClick={() =>
              onSaveTemplate({
                id: tmplId || undefined,
                name: tmplName,
                orientation: tmplOrientation,
                header_html: tmplHeader,
                body_html: tmplBody,
                footer_html: tmplFooter,
                is_default: true,
              })
            }
          >
            Save print template
          </Button>
        </div>
      </div>
    </div>
  );
}
