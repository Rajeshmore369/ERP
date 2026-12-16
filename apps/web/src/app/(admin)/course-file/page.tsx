'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, Dialog, EmptyState } from '@campus-erp/ui';
import { CourseFileWorkspacePanel } from './components/CourseFileWorkspacePanel';
import { TemplateManagementPanel } from './components/TemplateManagementPanel';

type CourseFileTab = 'course_files' | 'template_management';

export default function CourseFileAdminPage() {
  const [activeTab, setActiveTab] = useState<CourseFileTab>('course_files');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Loaded datasets
  const [overview, setOverview] = useState<any>(null);
  const [courseFiles, setCourseFiles] = useState<any[]>([]);
  const [courseFilesTotal, setCourseFilesTotal] = useState(0);
  const [templatesList, setTemplatesList] = useState<any[]>([]);
  const [activeTemplateDetail, setActiveTemplateDetail] = useState<any>(null);
  const [activeDossier, setActiveDossier] = useState<any>(null);
  const [settingsBundle, setSettingsBundle] = useState<any>(null);

  // Filters & column chooser
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [termFilter, setTermFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [templateFilter, setTemplateFilter] = useState('all');
  const [showCols, setShowCols] = useState(false);
  const [cols, setCols] = useState<Record<string, boolean>>({
    course: true,
    template: true,
    in_charge: true,
    progress: true,
    status: true,
    certificate: true,
  });

  // SideSheet: Create Course File
  const [createSheetOpen, setCreateSheetOpen] = useState(false);
  const [newOfferingId, setNewOfferingId] = useState('');
  const [newTemplateId, setNewTemplateId] = useState('');
  const [newInChargeId, setNewInChargeId] = useState('');

  // SideSheet: CSV Import
  const [importKind, setImportKind] = useState<'files' | 'templates' | null>(null);
  const [importCsvText, setImportCsvText] = useState('');
  const [importResult, setImportResult] = useState<any>(null);

  // Destructive Confirmation Dialog
  const [fileToDelete, setFileToDelete] = useState<any>(null);

  // Print & Certificate PDF Preview Modal
  const [printedDoc, setPrintedDoc] = useState<any>(null);

  const fetchJson = async (url: string) => {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || body.message || `Request failed (${res.status})`);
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
        throw new Error(json.detail || json.message || `Operation failed (${res.status})`);
      }
      if (okMsg) setSuccessMsg(okMsg);
      return json;
    } catch (err: any) {
      setError(err.message || 'Operation failed');
      throw err;
    }
  };

  const triggerCsvDownload = (csv: string, filename: string) => {
    if (typeof window === 'undefined') return;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const loadWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const cfParams = new URLSearchParams({ page: '1', limit: '50' });
      if (deptFilter !== 'all') cfParams.set('department_id', deptFilter);
      if (termFilter !== 'all') cfParams.set('term_id', termFilter);
      if (statusFilter !== 'all') cfParams.set('status', statusFilter);
      if (templateFilter !== 'all') cfParams.set('template_id', templateFilter);
      if (searchQuery.trim()) cfParams.set('search', searchQuery.trim());

      const [ov, filesRes, tmplsRes, setsRes] = await Promise.all([
        fetchJson('/api/v1/course-file/overview'),
        fetchJson(`/api/v1/course-file/files?${cfParams.toString()}`),
        fetchJson('/api/v1/course-file/templates'),
        fetchJson('/api/v1/course-file/settings'),
      ]);

      setOverview(ov);
      setCourseFiles(filesRes?.data || []);
      setCourseFilesTotal(filesRes?.total || 0);
      setTemplatesList(tmplsRes?.data || []);
      setSettingsBundle(setsRes);

      if (ov?.lookups?.offerings?.[0]) {
        setNewOfferingId((prev) => prev || ov.lookups.offerings[0].id);
      }
      if (ov?.lookups?.templates?.[0]) {
        setNewTemplateId((prev) => prev || ov.lookups.templates[0].id);
      }
      if (ov?.lookups?.faculty?.[0]) {
        setNewInChargeId((prev) => prev || ov.lookups.faculty[0].id);
      }

      if (tmplsRes?.data?.[0] && !activeTemplateDetail) {
        const firstTmpl = await fetchJson(`/api/v1/course-file/templates/${tmplsRes.data[0].id}`);
        setActiveTemplateDetail(firstTmpl);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load Course file workspace');
    } finally {
      setLoading(false);
    }
  }, [deptFilter, termFilter, statusFilter, templateFilter, searchQuery]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const openCourseFileDossier = async (id: string) => {
    const detail = await fetchJson(`/api/v1/course-file/files/${id}`);
    setActiveDossier(detail);
    setActiveTab('course_files');
  };

  const refreshActiveTemplate = async (templateId: string) => {
    const detail = await fetchJson(`/api/v1/course-file/templates/${templateId}`);
    setActiveTemplateDetail(detail);
  };

  const kpis = overview?.kpis || {};
  const lookups = overview?.lookups || {};
  const terminology = overview?.terminology || {};

  return (
    <div className="max-w-7xl mx-auto">
      <PageHeader
        title="Course file"
        purpose="Configure course file templates with generated OBE reports and uploads, track faculty checklists, and issue completion certificates."
        breadcrumbs={[
          { label: 'Academics & Learning', href: '/dashboard' },
          { label: 'Course file' },
        ]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setActiveTab('template_management')}
            >
              Manage templates
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => setCreateSheetOpen(true)}
            >
              Create course file
            </Button>
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="mb-4 p-3.5 rounded-lg border border-[#F7BCB6] bg-[#FCE9E7] text-[#B42318] text-sm flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          className="mb-4 p-3.5 rounded-lg border border-[#B7DFC9] bg-[#E5F3EB] text-[#1F7A4D] text-sm flex items-center justify-between gap-3"
        >
          <span>{successMsg}</span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Sub-Module Tabs */}
      <div
        role="tablist"
        aria-label="Course file sections"
        className="flex flex-wrap gap-1.5 border-b border-[#D5DBD7] mb-6 pb-2"
      >
        <button
          role="tab"
          aria-selected={activeTab === 'course_files'}
          type="button"
          onClick={() => setActiveTab('course_files')}
          className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
            activeTab === 'course_files'
              ? 'bg-[#23362F] text-[#E9EFEA]'
              : 'bg-white text-[#22272B] border border-[#D5DBD7] hover:bg-[#E6ECF3]'
          }`}
        >
          Course files ({courseFilesTotal})
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'template_management'}
          type="button"
          onClick={() => setActiveTab('template_management')}
          className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
            activeTab === 'template_management'
              ? 'bg-[#23362F] text-[#E9EFEA]'
              : 'bg-white text-[#22272B] border border-[#D5DBD7] hover:bg-[#E6ECF3]'
          }`}
        >
          Template management &amp; settings ({templatesList.length})
        </button>
      </div>

      {loading && !overview ? (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-8 text-center text-sm text-[#5D676E]">
          Loading course files, templates, and generated report catalog...
        </div>
      ) : activeTab === 'course_files' ? (
        <div data-testid="course-file-overview-tab" className="space-y-6">
          {/* Module Overview KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
              <p className="text-xs font-medium text-[#5D676E]">Total course files</p>
              <p className="text-2xl font-bold text-[#22272B] mt-1">
                {kpis.total_course_files ?? 0}
              </p>
              <p className="text-xs text-[#5D676E] mt-1">
                {kpis.in_progress_count ?? 0} in progress · {kpis.submitted_count ?? 0} submitted
              </p>
            </div>

            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
              <p className="text-xs font-medium text-[#5D676E]">Verified &amp; certified</p>
              <p className="text-2xl font-bold text-[#1F7A4D] mt-1">
                {kpis.certificates_issued_count ?? 0}
              </p>
              <p className="text-xs text-[#5D676E] mt-1">
                {kpis.verified_count ?? 0} HOD/IQAC verified
              </p>
            </div>

            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
              <p className="text-xs font-medium text-[#5D676E]">Active templates</p>
              <p className="text-2xl font-bold text-[#1E3A5F] mt-1">
                {kpis.active_templates_count ?? 0}
              </p>
              <p className="text-xs text-[#5D676E] mt-1">
                {kpis.total_template_items ?? 0} configured checklist items
              </p>
            </div>

            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
              <p className="text-xs font-medium text-[#5D676E]">Completion rate</p>
              <p className="text-2xl font-bold text-[#22272B] mt-1">
                {kpis.completion_rate_pct ?? '0.00'}%
              </p>
              <p className="text-xs text-[#5D676E] mt-1">
                In-Charge display: {overview?.general_settings?.in_charge_display_mode}
              </p>
            </div>
          </div>

          {/* Interactive Course File Checklist & Live Reports Workspace */}
          {activeDossier && (
            <CourseFileWorkspacePanel
              dossier={activeDossier}
              onGenerateReport={(cfId, itemId, params) => {
                const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
                return fetchJson(`/api/v1/course-file/files/${cfId}/items/${itemId}/report${qs}`);
              }}
              onSaveEntry={async (payload) => {
                const updated = await apiAction(
                  '/api/v1/course-file/entries',
                  'POST',
                  payload,
                  'Saved checklist item attachment and notes.'
                );
                setActiveDossier(updated);
                await loadWorkspace();
              }}
              onCompleteCourseFile={async (cfId) => {
                const res = await apiAction(
                  `/api/v1/course-file/files/${cfId}/complete`,
                  'POST',
                  {},
                  'Completed course file and issued Course Work File Completion Certificate!'
                );
                setActiveDossier(res.course_file);
                if (res.certificate) setPrintedDoc(res.certificate);
                await loadWorkspace();
              }}
              onVerifyCourseFile={async (cfId, decision) => {
                const res = await apiAction(
                  `/api/v1/course-file/files/${cfId}/verify`,
                  'POST',
                  { decision },
                  'Verified course file.'
                );
                setActiveDossier(res.course_file);
                await loadWorkspace();
              }}
              onPrint={async (payload) => {
                const doc = await apiAction(
                  '/api/v1/course-file/print',
                  'POST',
                  payload,
                  'Generated printable PDF.'
                );
                setPrintedDoc(doc);
              }}
              onClose={() => setActiveDossier(null)}
            />
          )}

          {/* Filter & Action Toolbar */}
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <input
                  type="text"
                  aria-label="Search course files"
                  placeholder="Search course code, title, faculty in-charge, or template..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full sm:w-64 px-3 py-1.5 text-xs border border-[#D5DBD7] rounded"
                />
                <select
                  aria-label="Filter by department"
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="all">All departments</option>
                  {(lookups.departments || []).map((d: any) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by term"
                  value={termFilter}
                  onChange={(e) => setTermFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="all">All terms</option>
                  {(lookups.terms || []).map((t: any) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.academic_year_label})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="all">All statuses</option>
                  <option value="in_progress">In progress</option>
                  <option value="submitted">Submitted</option>
                  <option value="verified">Verified</option>
                </select>
                <select
                  aria-label="Filter by template"
                  value={templateFilter}
                  onChange={(e) => setTemplateFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="all">All templates</option>
                  {(lookups.templates || []).map((t: any) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button variant="quiet" size="sm" onClick={() => setShowCols((v) => !v)}>
                  Columns
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setImportKind('files');
                    setImportCsvText('');
                    setImportResult(null);
                  }}
                >
                  Import CSV
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const p = new URLSearchParams();
                    if (deptFilter !== 'all') p.set('department_id', deptFilter);
                    if (termFilter !== 'all') p.set('term_id', termFilter);
                    if (statusFilter !== 'all') p.set('status', statusFilter);
                    if (templateFilter !== 'all') p.set('template_id', templateFilter);
                    if (searchQuery.trim()) p.set('search', searchQuery.trim());
                    const exp = await fetchJson(`/api/v1/course-file/files/export?${p.toString()}`);
                    triggerCsvDownload(exp.csv || '', 'course_files_export.csv');
                    setSuccessMsg(`Exported ${exp.total} course files to CSV.`);
                  }}
                >
                  Export CSV
                </Button>
              </div>
            </div>

            {showCols && (
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#D5DBD7] text-xs">
                {Object.keys(cols).map((ck) => (
                  <label key={ck} className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cols[ck]}
                      onChange={(e) => setCols((prev) => ({ ...prev, [ck]: e.target.checked }))}
                    />
                    <span>{ck.replace('_', ' ')}</span>
                  </label>
                ))}
                <Button
                  variant="quiet"
                  size="sm"
                  onClick={() =>
                    apiAction(
                      '/api/v1/course-file/screen-preferences',
                      'PUT',
                      {
                        screen: 'course_file.register',
                        columns: Object.keys(cols).filter((k) => cols[k]),
                        filters: { status: statusFilter },
                      },
                      'Saved view preferences.'
                    )
                  }
                >
                  Save preference
                </Button>
              </div>
            )}
          </div>

          {/* Course Files Data Table */}
          {courseFiles.length === 0 ? (
            <EmptyState
              title="No course files assigned yet"
              description="Assign a course file template to a course offering so the faculty in-charge can review generated reports and upload evidence."
              actionLabel="Create course file"
              onAction={() => setCreateSheetOpen(true)}
            />
          ) : (
            <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-x-auto">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left">
                    {cols.course && (
                      <th className="p-3 font-semibold text-[#22272B]">
                        {terminology.course_label || 'Course'} &amp; term
                      </th>
                    )}
                    {cols.template && (
                      <th className="p-3 font-semibold text-[#22272B]">Template</th>
                    )}
                    {cols.in_charge && (
                      <th className="p-3 font-semibold text-[#22272B]">
                        {terminology.in_charge_label || 'Course In-Charge'}
                      </th>
                    )}
                    {cols.progress && (
                      <th className="p-3 font-semibold text-[#22272B]">Checklist progress</th>
                    )}
                    {cols.status && <th className="p-3 font-semibold text-[#22272B]">Status</th>}
                    {cols.certificate && (
                      <th className="p-3 font-semibold text-[#22272B]">Completion certificate</th>
                    )}
                    <th className="p-3 font-semibold text-[#22272B]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {courseFiles.map((cf) => (
                    <tr key={cf.id} className="hover:bg-[#F4F6F3]/60">
                      {cols.course && (
                        <td className="p-3 align-top">
                          <div className="font-bold text-[#1E3A5F]">
                            {cf.course_code} — {cf.course_title}
                          </div>
                          <div className="text-xs text-[#5D676E]">
                            {cf.department_code} · {cf.term_name} ({cf.academic_year_label})
                          </div>
                        </td>
                      )}
                      {cols.template && (
                        <td className="p-3 align-top text-xs font-medium text-[#22272B]">
                          {cf.template_name}
                        </td>
                      )}
                      {cols.in_charge && (
                        <td className="p-3 align-top text-xs">
                          <div className="font-semibold text-[#22272B]">
                            {cf.in_charge_name || 'Unassigned'}
                          </div>
                          {cf.in_charge_designation && (
                            <div className="text-[#5D676E]">{cf.in_charge_designation}</div>
                          )}
                        </td>
                      )}
                      {cols.progress && (
                        <td className="p-3 align-top text-xs">
                          <span className="font-bold text-[#22272B]">
                            {cf.satisfied_items_count} / {cf.total_items_count}
                          </span>{' '}
                          <span className="text-[#5D676E]">({cf.completion_pct}%)</span>
                        </td>
                      )}
                      {cols.status && (
                        <td className="p-3 align-top">
                          <Badge
                            variant={
                              cf.status === 'verified'
                                ? 'success'
                                : cf.status === 'submitted'
                                ? 'info'
                                : 'attention'
                            }
                          >
                            {cf.status}
                          </Badge>
                        </td>
                      )}
                      {cols.certificate && (
                        <td className="p-3 align-top text-xs">
                          {cf.certificate_file_id ? (
                            <Badge variant="success">
                              Issued ({cf.completed_on_display || 'Done'})
                            </Badge>
                          ) : (
                            <span className="text-[#5D676E]">Pending completion</span>
                          )}
                        </td>
                      )}
                      <td className="p-3 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => openCourseFileDossier(String(cf.id))}
                          >
                            Open course file
                          </Button>
                          <Button
                            variant="quiet"
                            size="sm"
                            onClick={() => setFileToDelete(cf)}
                          >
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
        </div>
      ) : (
        <TemplateManagementPanel
          templates={templatesList}
          activeTemplate={activeTemplateDetail}
          reportCatalog={overview?.report_catalog || []}
          settingsBundle={settingsBundle}
          onSelectTemplate={refreshActiveTemplate}
          onCreateTemplate={async (name) => {
            const created = await apiAction(
              '/api/v1/course-file/templates',
              'POST',
              { name, is_active: true },
              `Created template '${name}'.`
            );
            setActiveTemplateDetail(created);
            await loadWorkspace();
          }}
          onToggleTemplateActive={async (tmpl) => {
            const updated = await apiAction(
              `/api/v1/course-file/templates/${tmpl.id}`,
              'PUT',
              { name: tmpl.name, is_active: !tmpl.is_active },
              'Updated template status.'
            );
            if (String(activeTemplateDetail?.id) === String(tmpl.id)) {
              setActiveTemplateDetail(updated);
            }
            await loadWorkspace();
          }}
          onAddTemplateItem={async (payload) => {
            await apiAction(
              '/api/v1/course-file/template-items',
              'POST',
              payload,
              'Added item to template.'
            );
            await refreshActiveTemplate(String(payload.template_id));
            await loadWorkspace();
          }}
          onUpdateTemplateItem={async (itemId, payload) => {
            await apiAction(
              `/api/v1/course-file/template-items/${itemId}`,
              'PUT',
              payload,
              'Updated configurable report columns.'
            );
            await refreshActiveTemplate(String(payload.template_id));
          }}
          onSaveStudentListToggles={async (itemId, toggles) => {
            await apiAction(
              `/api/v1/course-file/template-items/${itemId}/student-list-toggles`,
              'PUT',
              { toggles },
              'Updated Student List column toggles.'
            );
            if (activeTemplateDetail?.id) {
              await refreshActiveTemplate(String(activeTemplateDetail.id));
            }
          }}
          onSwitchAttainmentMode={async (itemId, payload) => {
            await apiAction(
              `/api/v1/course-file/template-items/${itemId}/attainment-mode`,
              'PUT',
              payload,
              'Switched attainment report mode.'
            );
            if (activeTemplateDetail?.id) {
              await refreshActiveTemplate(String(activeTemplateDetail.id));
            }
          }}
          onDeleteTemplateItem={async (itemId) => {
            await apiAction(
              `/api/v1/course-file/template-items/${itemId}`,
              'DELETE',
              undefined,
              'Removed item from template.'
            );
            if (activeTemplateDetail?.id) {
              await refreshActiveTemplate(String(activeTemplateDetail.id));
            }
            await loadWorkspace();
          }}
          onSaveSettings={async (payload) => {
            await apiAction(
              '/api/v1/course-file/settings',
              'PUT',
              payload,
              'Saved Course In-Charge display and terminology settings.'
            );
            await loadWorkspace();
          }}
          onSaveDocTemplate={async (payload) => {
            await apiAction(
              '/api/v1/course-file/doc-templates',
              'POST',
              payload,
              'Saved printable document template.'
            );
            await loadWorkspace();
          }}
        />
      )}

      {/* SideSheet: Create Course File */}
      <SideSheet
        isOpen={createSheetOpen}
        onClose={() => setCreateSheetOpen(false)}
        title="Create course file"
        subtitle="Assign a template and faculty course in-charge to a course offering."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="md" onClick={() => setCreateSheetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={!newOfferingId || !newTemplateId}
              onClick={async () => {
                const created = await apiAction(
                  '/api/v1/course-file/files',
                  'POST',
                  {
                    offering_id: newOfferingId,
                    template_id: newTemplateId,
                    in_charge_id: newInChargeId || null,
                  },
                  'Created course file.'
                );
                setCreateSheetOpen(false);
                setActiveDossier(created);
                await loadWorkspace();
              }}
            >
              Create course file
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="new-cf-offering" className="block text-xs font-semibold text-[#22272B] mb-1">
              Course offering
            </label>
            <select
              id="new-cf-offering"
              value={newOfferingId}
              onChange={(e) => setNewOfferingId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
            >
              {(lookups.offerings || []).map((o: any) => (
                <option key={o.id} value={o.id}>
                  {o.course_code} — {o.course_title} ({o.term_name})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="new-cf-template" className="block text-xs font-semibold text-[#22272B] mb-1">
              Course file template
            </label>
            <select
              id="new-cf-template"
              value={newTemplateId}
              onChange={(e) => setNewTemplateId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
            >
              {(lookups.templates || [])
                .filter((t: any) => t.is_active)
                .map((t: any) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.items_count} items)
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label htmlFor="new-cf-incharge" className="block text-xs font-semibold text-[#22272B] mb-1">
              Faculty course in-charge
            </label>
            <select
              id="new-cf-incharge"
              value={newInChargeId}
              onChange={(e) => setNewInChargeId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
            >
              <option value="">Resolve from offering faculty</option>
              {(lookups.faculty || []).map((f: any) => (
                <option key={f.id} value={f.id}>
                  {f.full_name} ({f.employee_code})
                </option>
              ))}
            </select>
          </div>
        </div>
      </SideSheet>

      {/* SideSheet: CSV Import */}
      <SideSheet
        isOpen={importKind !== null}
        onClose={() => setImportKind(null)}
        title={importKind === 'templates' ? 'Import templates CSV' : 'Import course files CSV'}
        subtitle="Download the CSV template, paste rows, and review validation outcomes."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="md" onClick={() => setImportKind(null)}>
              Close
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={!importCsvText.trim()}
              onClick={async () => {
                const url =
                  importKind === 'templates'
                    ? '/api/v1/course-file/templates/import'
                    : '/api/v1/course-file/files/import';
                const res = await apiAction(url, 'POST', { csv: importCsvText }, 'CSV import processed.');
                setImportResult(res);
                await loadWorkspace();
              }}
            >
              Run CSV import
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7] text-xs flex items-center justify-between">
            <span>Download CSV import template</span>
            <a
              href={
                importKind === 'templates'
                  ? '/api/v1/course-file/templates/import/template'
                  : '/api/v1/course-file/files/import/template'
              }
              className="font-semibold text-[#1E3A5F] underline"
            >
              Download template
            </a>
          </div>
          <textarea
            rows={7}
            aria-label="Course file CSV content"
            value={importCsvText}
            onChange={(e) => setImportCsvText(e.target.value)}
            placeholder="Paste CSV rows including header..."
            className="w-full p-3 text-xs font-mono border border-[#D5DBD7] rounded"
          />
          {importResult && (
            <div className="p-3 rounded border border-[#D5DBD7] text-xs">
              <div>
                Imported {importResult.ok_rows} / {importResult.total_rows} rows (
                {importResult.error_rows} errors).
              </div>
              {importResult.error_rows > 0 && importResult.import_job_id && (
                <a
                  href={`/api/v1/course-file/import-jobs/${importResult.import_job_id}/errors`}
                  className="text-[#B42318] font-semibold underline mt-1 inline-block"
                >
                  Download error CSV
                </a>
              )}
            </div>
          )}
        </div>
      </SideSheet>

      {/* Destructive Confirmation Dialog */}
      <Dialog
        isOpen={Boolean(fileToDelete)}
        onClose={() => setFileToDelete(null)}
        title="Delete course file"
        description={`Delete course file for "${fileToDelete?.course_code} — ${fileToDelete?.course_title}" (${fileToDelete?.template_name})? Uploaded checklist links on this course file will be removed.`}
        confirmLabel="Delete course file"
        variant="danger"
        onConfirm={async () => {
          if (!fileToDelete) return;
          const id = String(fileToDelete.id);
          setFileToDelete(null);
          await apiAction(`/api/v1/course-file/files/${id}`, 'DELETE', undefined, 'Deleted course file.');
          if (String(activeDossier?.id) === id) setActiveDossier(null);
          await loadWorkspace();
        }}
      />

      {/* Print / Certificate PDF Preview Modal */}
      {printedDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Course file print preview"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-lg shadow-2xl border border-[#D5DBD7] w-full max-w-4xl max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-[#D5DBD7] flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#22272B]">
                  {printedDoc.certificate_no
                    ? `Completion Certificate (${printedDoc.certificate_no})`
                    : `Course File Print Output — ${printedDoc.template_name || 'Dossier'}`}
                </h3>
                <p className="text-xs text-[#5D676E]">
                  Export Job #{printedDoc.export_job_id}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {printedDoc.pdf_base64 && (
                  <a
                    href={`data:application/pdf;base64,${printedDoc.pdf_base64}`}
                    download={
                      printedDoc.certificate_file_name ||
                      `course_file_${printedDoc.export_job_id}.pdf`
                    }
                    className="px-3 py-1.5 rounded text-xs font-semibold bg-[#1E3A5F] text-white hover:bg-[#162d4b]"
                  >
                    Download PDF
                  </a>
                )}
                <Button variant="secondary" size="sm" onClick={() => setPrintedDoc(null)}>
                  Close preview
                </Button>
              </div>
            </div>
            <div
              data-testid="course-file-printed-preview"
              className="flex-1 overflow-y-auto p-6 text-xs"
              dangerouslySetInnerHTML={{ __html: printedDoc.rendered_html || '' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
