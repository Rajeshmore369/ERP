'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';
import { FormSchemaBuilderModal } from './components/FormSchemaBuilderModal';

type FormsAdminTab = 'public_form' | 'learner_form' | 'category_management';

const ADMIN_TABS: Array<{ id: FormsAdminTab; label: string }> = [
  { id: 'public_form', label: 'Public Form' },
  { id: 'learner_form', label: 'Learner Form' },
  { id: 'category_management', label: 'Category Management' },
];

export default function FormsAdminPage() {
  const [activeTab, setActiveTab] = useState<FormsAdminTab>('public_form');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [overview, setOverview] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [publicForms, setPublicForms] = useState<any[]>([]);
  const [learnerForms, setLearnerForms] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [responses, setResponses] = useState<any[]>([]);
  const [printTemplates, setPrintTemplates] = useState<any[]>([]);

  // Filters & search
  const [publicSearch, setPublicSearch] = useState('');
  const [publicStatus, setPublicStatus] = useState('all');
  const [publicCatId, setPublicCatId] = useState('all');

  const [learnerSearch, setLearnerSearch] = useState('');
  const [learnerStatus, setLearnerStatus] = useState('all');
  const [learnerCatId, setLearnerCatId] = useState('all');

  const [catSearch, setCatSearch] = useState('');
  const [catAudience, setCatAudience] = useState('all');
  const [catActive, setCatActive] = useState('all');

  // Column visibility customization
  const [visibleCols, setVisibleCols] = useState({
    category: true,
    slug_or_auth: true,
    sections: true,
    responses: true,
    status: true,
  });

  // Builder & QR modals
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderMode, setBuilderMode] = useState<'public' | 'students'>('public');
  const [editingForm, setEditingForm] = useState<any | null>(null);
  const [qrModalForm, setQrModalForm] = useState<any | null>(null);
  const [viewingResponse, setViewingResponse] = useState<any | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'form' | 'category' | 'assignment';
    id: string;
    label: string;
  } | null>(null);

  // Category create/edit form
  const [editingCat, setEditingCat] = useState<any | null>(null);
  const [catName, setCatName] = useState('');
  const [catAudInput, setCatAudInput] = useState<'public' | 'learner' | 'employee' | 'any'>('public');
  const [catIsActive, setCatIsActive] = useState(true);
  const [catCsvInput, setCatCsvInput] = useState('');
  const [lastImportJob, setLastImportJob] = useState<any | null>(null);

  // Assignment create & CSV import
  const [assignFormId, setAssignFormId] = useState('');
  const [assignTargetKind, setAssignTargetKind] = useState<'section' | 'student'>('section');
  const [assignSectionId, setAssignSectionId] = useState('');
  const [assignStudentId, setAssignStudentId] = useState('');
  const [assignDueOn, setAssignDueOn] = useState('2027-01-31');
  const [assignCsvInput, setAssignCsvInput] = useState('');

  // Editable document_template state
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [tmplName, setTmplName] = useState('');
  const [tmplOrientation, setTmplOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [tmplHeader, setTmplHeader] = useState('');
  const [tmplBody, setTmplBody] = useState('');
  const [tmplFooter, setTmplFooter] = useState('');

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const pubQs = new URLSearchParams({ audience: 'public' });
      if (publicSearch.trim()) pubQs.set('search', publicSearch.trim());
      if (publicStatus !== 'all') pubQs.set('status', publicStatus);
      if (publicCatId !== 'all') pubQs.set('category_id', publicCatId);

      const lrnQs = new URLSearchParams({ audience: 'students' });
      if (learnerSearch.trim()) lrnQs.set('search', learnerSearch.trim());
      if (learnerStatus !== 'all') lrnQs.set('status', learnerStatus);
      if (learnerCatId !== 'all') lrnQs.set('category_id', learnerCatId);

      const catQs = new URLSearchParams();
      if (catSearch.trim()) catQs.set('search', catSearch.trim());
      if (catAudience !== 'all') catQs.set('audience', catAudience);
      if (catActive !== 'all') catQs.set('is_active', catActive);

      const [ovRes, catRes, pubRes, lrnRes, asgnRes, rspRes, tmplRes] = await Promise.all([
        fetch('/api/v1/forms/overview'),
        fetch(`/api/v1/forms/categories?${catQs.toString()}`),
        fetch(`/api/v1/forms/definitions?${pubQs.toString()}`),
        fetch(`/api/v1/forms/definitions?${lrnQs.toString()}`),
        fetch('/api/v1/forms/assignments'),
        fetch('/api/v1/forms/responses'),
        fetch('/api/v1/forms/print-templates'),
      ]);

      if (!ovRes.ok) {
        const errBody = await ovRes.json().catch(() => ({}));
        throw new Error(errBody.message || errBody.detail || `Failed to load Forms (${ovRes.status})`);
      }

      const [ov, cats, pubs, lrns, asgns, rsps, tmpls] = await Promise.all([
        ovRes.json(),
        catRes.ok ? catRes.json() : { data: [] },
        pubRes.ok ? pubRes.json() : { data: [] },
        lrnRes.ok ? lrnRes.json() : { data: [] },
        asgnRes.ok ? asgnRes.json() : { data: [] },
        rspRes.ok ? rspRes.json() : { data: [] },
        tmplRes.ok ? tmplRes.json() : [],
      ]);

      setOverview(ov);
      setCategories(cats.data || []);
      setPublicForms(pubs.data || []);
      setLearnerForms(lrns.data || []);
      setAssignments(asgns.data || []);
      setResponses(rsps.data || []);
      setPrintTemplates(Array.isArray(tmpls) ? tmpls : []);

      if (lrns.data?.length && !assignFormId) {
        setAssignFormId(String(lrns.data[0].id));
      }
      if (ov?.options?.sections?.length && !assignSectionId) {
        setAssignSectionId(String(ov.options.sections[0].id));
      }
      if (ov?.options?.students?.length && !assignStudentId) {
        setAssignStudentId(String(ov.options.students[0].id));
      }
      if (Array.isArray(tmpls) && tmpls.length > 0 && !selectedTemplateId) {
        const first = tmpls[0];
        setSelectedTemplateId(String(first.id));
        setTmplName(first.name || '');
        setTmplOrientation(first.orientation === 'landscape' ? 'landscape' : 'portrait');
        setTmplHeader(first.layout?.header_html || '');
        setTmplBody(first.body_html || '');
        setTmplFooter(first.layout?.footer_html || '');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [
    publicSearch,
    publicStatus,
    publicCatId,
    learnerSearch,
    learnerStatus,
    learnerCatId,
    catSearch,
    catAudience,
    catActive,
    assignFormId,
    assignSectionId,
    assignStudentId,
    selectedTemplateId,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const triggerDownloadText = (filename: string, text: string, mime = 'text/csv;charset=utf-8') => {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExport = async (path: string, filename: string) => {
    try {
      const res = await fetch(path);
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Export failed');
      triggerDownloadText(filename, body.csv || '');
      notify(`Exported ${body.total ?? 0} row(s) to ${filename}`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handlePrintPdf = async (path: string, filename: string) => {
    try {
      const res = await fetch(path, { method: 'POST' });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'PDF generation failed');
      if (body.pdfBase64) {
        const bin = atob(body.pdfBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
      }
      notify(`Generated PDF using template "${body.templateName}"`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const url = editingCat
        ? `/api/v1/forms/categories/${editingCat.id}`
        : '/api/v1/forms/categories';
      const method = editingCat ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: catName.trim(),
          audience: catAudInput,
          is_active: catIsActive,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Could not save category');
      setEditingCat(null);
      setCatName('');
      notify(editingCat ? 'Updated category' : 'Created category');
      await loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleImportCsv = async (kind: 'categories' | 'assignments', csvContent: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/v1/forms/${kind}/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvContent }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'CSV import failed');
      setLastImportJob(body);
      notify(`Import complete: ${body.ok_rows}/${body.total_rows} row(s) imported`);
      await loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const payload: Record<string, any> = {
        form_id: assignFormId,
        due_on: assignDueOn || undefined,
      };
      if (assignTargetKind === 'section') payload.section_id = assignSectionId;
      else payload.student_id = assignStudentId;

      const res = await fetch('/api/v1/forms/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Could not assign learner form');
      notify('Assigned learner form');
      await loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleReviewResponse = async (id: string, status: 'approved' | 'rejected') => {
    setError(null);
    try {
      const res = await fetch(`/api/v1/forms/responses/${id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, remark: `Marked ${status} from Forms console` }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Review failed');
      notify(`Response #${id} marked ${status}`);
      await loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setError(null);
    try {
      const path =
        confirmDelete.kind === 'form'
          ? `/api/v1/forms/definitions/${confirmDelete.id}`
          : confirmDelete.kind === 'category'
          ? `/api/v1/forms/categories/${confirmDelete.id}`
          : `/api/v1/forms/assignments/${confirmDelete.id}`;
      const res = await fetch(path, { method: 'DELETE' });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Delete failed');
      setConfirmDelete(null);
      notify(body.deactivated ? 'Deactivated record with linked history' : 'Deleted record');
      await loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSavePrintTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTemplateId) return;
    setError(null);
    try {
      const res = await fetch(`/api/v1/forms/print-templates/${selectedTemplateId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: tmplName,
          orientation: tmplOrientation,
          header_html: tmplHeader,
          body_html: tmplBody,
          footer_html: tmplFooter,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Could not update print template');
      notify('Updated Forms PDF print layout');
      await loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const kpis = overview?.kpis || {};
  const publicResponses = responses.filter((r) => r.form_audience === 'public');
  const learnerResponses = responses.filter((r) => r.form_audience === 'students');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Forms"
        purpose="General form builder for public forms with QR links and signed-in learner forms organised by category."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'public_form' && (
              <Button
                variant="primary"
                onClick={() => {
                  setEditingForm(null);
                  setBuilderMode('public');
                  setBuilderOpen(true);
                }}
              >
                Create public form
              </Button>
            )}
            {activeTab === 'learner_form' && (
              <Button
                variant="primary"
                onClick={() => {
                  setEditingForm(null);
                  setBuilderMode('students');
                  setBuilderOpen(true);
                }}
              >
                Create learner form
              </Button>
            )}
          </div>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
          <p className="text-xs text-[#5D676E]">Public forms</p>
          <p className="text-xl font-semibold text-[#22272B]">{kpis.public_forms ?? 0}</p>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
          <p className="text-xs text-[#5D676E]">Learner forms</p>
          <p className="text-xl font-semibold text-[#22272B]">{kpis.learner_forms ?? 0}</p>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
          <p className="text-xs text-[#5D676E]">Active categories</p>
          <p className="text-xl font-semibold text-[#22272B]">{kpis.active_categories ?? 0}</p>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
          <p className="text-xs text-[#5D676E]">Learner assignments</p>
          <p className="text-xl font-semibold text-[#22272B]">{kpis.total_assignments ?? 0}</p>
        </div>
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-3.5">
          <p className="text-xs text-[#5D676E]">Total responses</p>
          <p className="text-xl font-semibold text-[#1F7A4D]">{kpis.total_responses ?? 0}</p>
        </div>
      </div>

      {/* Sub-module Tabs */}
      <div
        role="tablist"
        aria-label="Forms sub-modules"
        className="flex flex-wrap gap-1.5 border-b border-[#D5DBD7] pb-2"
      >
        {ADMIN_TABS.map((t) => {
          const selected = activeTab === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-2 rounded-md text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
                selected
                  ? 'bg-[#23362F] text-[#E9EFEA] border-b-2 border-[#E3A21A]'
                  : 'bg-white text-[#22272B] border border-[#D5DBD7] hover:bg-[#E6ECF3]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-lg border border-[#B42318] bg-[#FCE9E7] text-[#B42318] text-sm flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <Button variant="secondary" onClick={loadData}>
            Retry
          </Button>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="p-3 rounded-lg border border-[#1F7A4D] bg-[#E5F3EB] text-[#1F7A4D] text-sm flex items-center justify-between"
        >
          <span>{successMsg}</span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-xs underline ml-3"
          >
            Dismiss
          </button>
        </div>
      )}

      {loading && !overview ? (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-8 text-center text-sm text-[#5D676E]">
          Loading Forms workspace...
        </div>
      ) : null}

      {/* =================================================================== */}
      {/* TAB 1: PUBLIC FORM                                                  */}
      {/* =================================================================== */}
      {activeTab === 'public_form' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <input
                  type="search"
                  aria-label="Search public forms"
                  value={publicSearch}
                  onChange={(e) => setPublicSearch(e.target.value)}
                  placeholder="Search public forms or slug..."
                  className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm min-w-[200px]"
                />
                <select
                  aria-label="Filter public forms by category"
                  value={publicCatId}
                  onChange={(e) => setPublicCatId(e.target.value)}
                  className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
                >
                  <option value="all">All categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter public forms by status"
                  value={publicStatus}
                  onChange={(e) => setPublicStatus(e.target.value)}
                  className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
                >
                  <option value="all">All statuses</option>
                  <option value="open">Open</option>
                  <option value="draft">Draft</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() =>
                    handleExport(
                      `/api/v1/forms/definitions/export?audience=public&status=${publicStatus}`,
                      'public_forms.csv'
                    )
                  }
                >
                  Export public forms
                </Button>
              </div>
            </div>

            {/* Column Chooser */}
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#5D676E]">
              <span className="font-medium">Columns:</span>
              {(['category', 'slug_or_auth', 'sections', 'responses', 'status'] as const).map(
                (col) => (
                  <label key={col} className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={visibleCols[col]}
                      onChange={(e) =>
                        setVisibleCols({ ...visibleCols, [col]: e.target.checked })
                      }
                    />
                    {col.replace(/_/g, ' ')}
                  </label>
                )
              )}
            </div>

            {publicForms.length === 0 ? (
              <div className="p-8 text-center border border-dashed border-[#D5DBD7] rounded-lg space-y-2">
                <p className="text-sm font-medium text-[#22272B]">No public forms match your filter</p>
                <p className="text-xs text-[#5D676E]">
                  Create a public form to generate a shareable slug URL and printable QR code.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[#5D676E]">
                      <th className="py-2.5 px-3 font-semibold">Form title</th>
                      {visibleCols.category && <th className="py-2.5 px-3 font-semibold">Category</th>}
                      {visibleCols.slug_or_auth && (
                        <th className="py-2.5 px-3 font-semibold">Public slug & OTP</th>
                      )}
                      {visibleCols.sections && <th className="py-2.5 px-3 font-semibold">Sections</th>}
                      {visibleCols.responses && (
                        <th className="py-2.5 px-3 font-semibold">Responses</th>
                      )}
                      {visibleCols.status && <th className="py-2.5 px-3 font-semibold">Status</th>}
                      <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {publicForms.map((f) => (
                      <tr key={f.id} className="border-b border-[#D5DBD7] hover:bg-[#F4F6F3]/50">
                        <td className="py-2.5 px-3 font-medium text-[#22272B]">{f.title}</td>
                        {visibleCols.category && (
                          <td className="py-2.5 px-3 text-[#5D676E]">
                            {f.category_name || 'General'}
                          </td>
                        )}
                        {visibleCols.slug_or_auth && (
                          <td className="py-2.5 px-3">
                            <code className="text-xs bg-[#E6ECF3] text-[#1E3A5F] px-1.5 py-0.5 rounded">
                              /public/forms/{f.public_slug}
                            </code>
                            {f.require_otp && (
                              <span className="ml-1.5">
                                <Badge variant="attention">OTP</Badge>
                              </span>
                            )}
                          </td>
                        )}
                        {visibleCols.sections && (
                          <td className="py-2.5 px-3">{f.section_count} section(s)</td>
                        )}
                        {visibleCols.responses && (
                          <td className="py-2.5 px-3 font-medium">{f.response_count}</td>
                        )}
                        {visibleCols.status && (
                          <td className="py-2.5 px-3">
                            <Badge
                              variant={
                                f.status === 'open'
                                  ? 'success'
                                  : f.status === 'draft'
                                  ? 'attention'
                                  : 'neutral'
                              }
                            >
                              {f.status}
                            </Badge>
                          </td>
                        )}
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setQrModalForm(f)}
                              className="px-2 py-1 rounded text-xs bg-[#FBF1DA] text-[#22272B] border border-[#E3A21A] hover:bg-[#E3A21A]/20"
                            >
                              QR & public link
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingForm(f);
                                setBuilderMode('public');
                                setBuilderOpen(true);
                              }}
                              className="px-2 py-1 rounded text-xs bg-[#E6ECF3] text-[#1E3A5F] hover:underline"
                            >
                              Edit schema
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handlePrintPdf(
                                  `/api/v1/forms/definitions/${f.id}/print`,
                                  `public_form_${f.id}.pdf`
                                )
                              }
                              className="px-2 py-1 rounded text-xs border border-[#D5DBD7] text-[#22272B]"
                            >
                              Print PDF
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({ kind: 'form', id: f.id, label: f.title })
                              }
                              className="px-2 py-1 rounded text-xs text-[#B42318] hover:underline"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Public Form Responses */}
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#22272B]">
                Public form submissions ({publicResponses.length})
              </h2>
              <Button
                variant="secondary"
                onClick={() =>
                  handleExport(
                    '/api/v1/forms/responses/export?audience=public',
                    'public_form_responses.csv'
                  )
                }
              >
                Export public responses
              </Button>
            </div>
            {publicResponses.length === 0 ? (
              <p className="text-xs text-[#5D676E]">No public form submissions recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[#5D676E]">
                      <th className="py-2 px-3">ID</th>
                      <th className="py-2 px-3">Form</th>
                      <th className="py-2 px-3">Submitted (IST)</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {publicResponses.map((r) => (
                      <tr key={r.id} className="border-b border-[#D5DBD7]">
                        <td className="py-2 px-3">#{r.id}</td>
                        <td className="py-2 px-3 font-medium">{r.form_title}</td>
                        <td className="py-2 px-3 text-[#5D676E]">{r.submitted_at_ist}</td>
                        <td className="py-2 px-3">
                          <Badge
                            variant={
                              r.status === 'approved'
                                ? 'success'
                                : r.status === 'rejected'
                                ? 'danger'
                                : 'info'
                            }
                          >
                            {r.status}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-right space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingResponse(r)}
                            className="text-xs text-[#1E3A5F] hover:underline"
                          >
                            View answers
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewResponse(r.id, 'approved')}
                            className="text-xs text-[#1F7A4D] hover:underline"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handlePrintPdf(
                                `/api/v1/forms/responses/${r.id}/print`,
                                `response_${r.id}.pdf`
                              )
                            }
                            className="text-xs text-[#5D676E] hover:underline"
                          >
                            Print PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: LEARNER FORM                                                 */}
      {/* =================================================================== */}
      {activeTab === 'learner_form' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <input
                  type="search"
                  aria-label="Search learner forms"
                  value={learnerSearch}
                  onChange={(e) => setLearnerSearch(e.target.value)}
                  placeholder="Search learner forms..."
                  className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm min-w-[200px]"
                />
                <select
                  aria-label="Filter learner forms by category"
                  value={learnerCatId}
                  onChange={(e) => setLearnerCatId(e.target.value)}
                  className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
                >
                  <option value="all">All categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter learner forms by status"
                  value={learnerStatus}
                  onChange={(e) => setLearnerStatus(e.target.value)}
                  className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
                >
                  <option value="all">All statuses</option>
                  <option value="open">Open</option>
                  <option value="draft">Draft</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
              <Button
                variant="secondary"
                onClick={() =>
                  handleExport(
                    `/api/v1/forms/definitions/export?audience=students&status=${learnerStatus}`,
                    'learner_forms.csv'
                  )
                }
              >
                Export learner forms
              </Button>
            </div>

            {learnerForms.length === 0 ? (
              <div className="p-8 text-center border border-dashed border-[#D5DBD7] rounded-lg space-y-2">
                <p className="text-sm font-medium text-[#22272B]">No learner forms found</p>
                <p className="text-xs text-[#5D676E]">
                  Create a learner form and assign it to sections or individual students.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[#5D676E]">
                      <th className="py-2.5 px-3 font-semibold">Learner form title</th>
                      <th className="py-2.5 px-3 font-semibold">Category</th>
                      <th className="py-2.5 px-3 font-semibold">Access rule</th>
                      <th className="py-2.5 px-3 font-semibold">Sections</th>
                      <th className="py-2.5 px-3 font-semibold">Assignments</th>
                      <th className="py-2.5 px-3 font-semibold">Responses</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {learnerForms.map((f) => (
                      <tr key={f.id} className="border-b border-[#D5DBD7] hover:bg-[#F4F6F3]/50">
                        <td className="py-2.5 px-3 font-medium text-[#22272B]">{f.title}</td>
                        <td className="py-2.5 px-3 text-[#5D676E]">
                          {f.category_name || 'Learner'}
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge variant="info">Sign-in required</Badge>
                        </td>
                        <td className="py-2.5 px-3">{f.section_count} section(s)</td>
                        <td className="py-2.5 px-3">{f.assignment_count}</td>
                        <td className="py-2.5 px-3 font-medium">{f.response_count}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant={f.status === 'open' ? 'success' : 'neutral'}>
                            {f.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingForm(f);
                                setBuilderMode('students');
                                setBuilderOpen(true);
                              }}
                              className="px-2 py-1 rounded text-xs bg-[#E6ECF3] text-[#1E3A5F] hover:underline"
                            >
                              Edit schema
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handlePrintPdf(
                                  `/api/v1/forms/definitions/${f.id}/print`,
                                  `learner_form_${f.id}.pdf`
                                )
                              }
                              className="px-2 py-1 rounded text-xs border border-[#D5DBD7]"
                            >
                              Print PDF
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({ kind: 'form', id: f.id, label: f.title })
                              }
                              className="px-2 py-1 rounded text-xs text-[#B42318] hover:underline"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Learner Form Assignments & CSV Import/Export */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={handleCreateAssignment}
              className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3"
            >
              <h2 className="text-base font-semibold text-[#22272B]">Assign learner form</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#22272B] mb-1">
                    Learner form
                  </label>
                  <select
                    value={assignFormId}
                    onChange={(e) => setAssignFormId(e.target.value)}
                    className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
                  >
                    {learnerForms.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#22272B] mb-1">Assign to</label>
                  <select
                    value={assignTargetKind}
                    onChange={(e) => setAssignTargetKind(e.target.value as any)}
                    className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
                  >
                    <option value="section">Class section</option>
                    <option value="student">Individual student</option>
                  </select>
                </div>
                {assignTargetKind === 'section' ? (
                  <div>
                    <label className="block text-xs font-medium text-[#22272B] mb-1">Section</label>
                    <select
                      value={assignSectionId}
                      onChange={(e) => setAssignSectionId(e.target.value)}
                      className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
                    >
                      {(overview?.options?.sections || []).map((s: any) => (
                        <option key={s.id} value={s.id}>
                          {s.program_code} — {s.name} ({s.term_name})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-[#22272B] mb-1">Student</label>
                    <select
                      value={assignStudentId}
                      onChange={(e) => setAssignStudentId(e.target.value)}
                      className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
                    >
                      {(overview?.options?.students || []).map((st: any) => (
                        <option key={st.id} value={st.id}>
                          {st.admission_no} — {st.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-[#22272B] mb-1">Due date</label>
                  <input
                    type="date"
                    value={assignDueOn}
                    onChange={(e) => setAssignDueOn(e.target.value)}
                    className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
              <Button type="submit" variant="primary" disabled={learnerForms.length === 0}>
                Assign learner form
              </Button>
            </form>

            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#22272B]">
                  Bulk import assignments (CSV)
                </h2>
                <a
                  href="/api/v1/forms/assignments/import/template"
                  className="text-xs text-[#1E3A5F] underline"
                >
                  Download CSV template
                </a>
              </div>
              <textarea
                rows={3}
                value={assignCsvInput}
                onChange={(e) => setAssignCsvInput(e.target.value)}
                placeholder={'form_id,admission_no,section_name,due_on\n1,,Division A,2027-01-31'}
                className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs font-mono"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => handleImportCsv('assignments', assignCsvInput)}
                  disabled={!assignCsvInput.trim()}
                >
                  Import assignments CSV
                </Button>
                {lastImportJob && lastImportJob.error_rows > 0 && (
                  <a
                    href={`/api/v1/forms/imports/${lastImportJob.job_id}/errors`}
                    className="text-xs text-[#B42318] underline"
                  >
                    Download error CSV ({lastImportJob.error_rows} failed)
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Assignments table */}
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#22272B]">
                Active learner assignments ({assignments.length})
              </h2>
              <Button
                variant="secondary"
                onClick={() =>
                  handleExport('/api/v1/forms/assignments/export', 'learner_form_assignments.csv')
                }
              >
                Export assignments
              </Button>
            </div>
            {assignments.length === 0 ? (
              <p className="text-xs text-[#5D676E]">No learner form assignments configured yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[#5D676E]">
                      <th className="py-2 px-3">Learner form</th>
                      <th className="py-2 px-3">Target learner / section</th>
                      <th className="py-2 px-3">Due on</th>
                      <th className="py-2 px-3">Assigned at</th>
                      <th className="py-2 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignments.map((a) => (
                      <tr key={a.id} className="border-b border-[#D5DBD7]">
                        <td className="py-2 px-3 font-medium">{a.form_title}</td>
                        <td className="py-2 px-3">
                          {a.admission_no
                            ? `${a.admission_no} — ${a.student_name}`
                            : `Section: ${a.section_name || a.section_id}`}
                        </td>
                        <td className="py-2 px-3">{a.due_on_ist || 'No due date'}</td>
                        <td className="py-2 px-3 text-[#5D676E]">{a.assigned_at_ist}</td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({
                                kind: 'assignment',
                                id: a.id,
                                label: a.form_title,
                              })
                            }
                            className="text-xs text-[#B42318] hover:underline"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Learner Responses */}
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#22272B]">
                Learner form responses ({learnerResponses.length})
              </h2>
              <Button
                variant="secondary"
                onClick={() =>
                  handleExport(
                    '/api/v1/forms/responses/export?audience=students',
                    'learner_form_responses.csv'
                  )
                }
              >
                Export learner responses
              </Button>
            </div>
            {learnerResponses.length === 0 ? (
              <p className="text-xs text-[#5D676E]">No learner form submissions recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[#5D676E]">
                      <th className="py-2 px-3">ID</th>
                      <th className="py-2 px-3">Learner form</th>
                      <th className="py-2 px-3">Learner</th>
                      <th className="py-2 px-3">Submitted (IST)</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {learnerResponses.map((r) => (
                      <tr key={r.id} className="border-b border-[#D5DBD7]">
                        <td className="py-2 px-3">#{r.id}</td>
                        <td className="py-2 px-3 font-medium">{r.form_title}</td>
                        <td className="py-2 px-3">
                          {r.respondent_name?.trim() || 'Learner'}{' '}
                          {r.admission_no ? `(${r.admission_no})` : ''}
                        </td>
                        <td className="py-2 px-3 text-[#5D676E]">{r.submitted_at_ist}</td>
                        <td className="py-2 px-3">
                          <Badge
                            variant={
                              r.status === 'approved'
                                ? 'success'
                                : r.status === 'rejected'
                                ? 'danger'
                                : 'info'
                            }
                          >
                            {r.status}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-right space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingResponse(r)}
                            className="text-xs text-[#1E3A5F] hover:underline"
                          >
                            View answers
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewResponse(r.id, 'approved')}
                            className="text-xs text-[#1F7A4D] hover:underline"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewResponse(r.id, 'rejected')}
                            className="text-xs text-[#B42318] hover:underline"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handlePrintPdf(
                                `/api/v1/forms/responses/${r.id}/print`,
                                `learner_response_${r.id}.pdf`
                              )
                            }
                            className="text-xs text-[#5D676E] hover:underline"
                          >
                            Print PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: CATEGORY MANAGEMENT & PRINT TEMPLATES                        */}
      {/* =================================================================== */}
      {activeTab === 'category_management' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={handleSaveCategory}
              className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3"
            >
              <h2 className="text-base font-semibold text-[#22272B]">
                {editingCat ? 'Edit form category' : 'Add form category'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#22272B] mb-1">
                    Category name *
                  </label>
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="e.g., Campus Event Surveys"
                    className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#22272B] mb-1">Audience</label>
                  <select
                    value={catAudInput}
                    onChange={(e) => setCatAudInput(e.target.value as any)}
                    className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-sm bg-white"
                  >
                    <option value="public">Public</option>
                    <option value="learner">Learner</option>
                    <option value="employee">Employee</option>
                    <option value="any">Any audience</option>
                  </select>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[#22272B]">
                <input
                  type="checkbox"
                  checked={catIsActive}
                  onChange={(e) => setCatIsActive(e.target.checked)}
                />
                Category active
              </label>
              <div className="flex items-center gap-2">
                <Button type="submit" variant="primary">
                  {editingCat ? 'Save category' : 'Add category'}
                </Button>
                {editingCat && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setEditingCat(null);
                      setCatName('');
                    }}
                  >
                    Cancel edit
                  </Button>
                )}
              </div>
            </form>

            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#22272B]">
                  Bulk import categories (CSV)
                </h2>
                <a
                  href="/api/v1/forms/categories/import/template"
                  className="text-xs text-[#1E3A5F] underline"
                >
                  Download CSV template
                </a>
              </div>
              <textarea
                rows={3}
                value={catCsvInput}
                onChange={(e) => setCatCsvInput(e.target.value)}
                placeholder={'name,audience,is_active\nIndustry Feedback Forms,public,true'}
                className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs font-mono"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => handleImportCsv('categories', catCsvInput)}
                  disabled={!catCsvInput.trim()}
                >
                  Import categories CSV
                </Button>
                {lastImportJob && lastImportJob.error_rows > 0 && (
                  <a
                    href={`/api/v1/forms/imports/${lastImportJob.job_id}/errors`}
                    className="text-xs text-[#B42318] underline"
                  >
                    Download error CSV ({lastImportJob.error_rows} failed)
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Categories List */}
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  aria-label="Search categories"
                  value={catSearch}
                  onChange={(e) => setCatSearch(e.target.value)}
                  placeholder="Search categories..."
                  className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
                />
                <select
                  aria-label="Filter categories by audience"
                  value={catAudience}
                  onChange={(e) => setCatAudience(e.target.value)}
                  className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
                >
                  <option value="all">All audiences</option>
                  <option value="public">Public</option>
                  <option value="learner">Learner</option>
                  <option value="employee">Employee</option>
                  <option value="any">Any</option>
                </select>
                <select
                  aria-label="Filter categories by active state"
                  value={catActive}
                  onChange={(e) => setCatActive(e.target.value)}
                  className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
                >
                  <option value="all">All states</option>
                  <option value="true">Active only</option>
                  <option value="false">Inactive only</option>
                </select>
              </div>
              <Button
                variant="secondary"
                onClick={() =>
                  handleExport(
                    `/api/v1/forms/categories/export?audience=${catAudience}&is_active=${catActive}`,
                    'form_categories.csv'
                  )
                }
              >
                Export categories
              </Button>
            </div>

            {categories.length === 0 ? (
              <p className="text-sm text-[#5D676E] p-4 text-center">No categories found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[#5D676E]">
                      <th className="py-2.5 px-3 font-semibold">Category name</th>
                      <th className="py-2.5 px-3 font-semibold">Audience</th>
                      <th className="py-2.5 px-3 font-semibold">Forms</th>
                      <th className="py-2.5 px-3 font-semibold">Responses</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((c) => (
                      <tr key={c.id} className="border-b border-[#D5DBD7]">
                        <td className="py-2.5 px-3 font-medium text-[#22272B]">{c.name}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant="info">{c.audience}</Badge>
                        </td>
                        <td className="py-2.5 px-3">{c.form_count}</td>
                        <td className="py-2.5 px-3">{c.response_count}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant={c.is_active ? 'success' : 'neutral'}>
                            {c.is_active ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCat(c);
                              setCatName(c.name);
                              setCatAudInput(c.audience);
                              setCatIsActive(Boolean(c.is_active));
                            }}
                            className="text-xs text-[#1E3A5F] hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({ kind: 'category', id: c.id, label: c.name })
                            }
                            className="text-xs text-[#B42318] hover:underline"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Editable Print Template (document_template) */}
          {printTemplates.length > 0 && (
            <form
              onSubmit={handleSavePrintTemplate}
              className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3"
            >
              <h2 className="text-base font-semibold text-[#22272B]">
                Editable PDF print template (document_template)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#22272B] mb-1">
                    Template name
                  </label>
                  <input
                    type="text"
                    value={tmplName}
                    onChange={(e) => setTmplName(e.target.value)}
                    className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#22272B] mb-1">
                    Page orientation
                  </label>
                  <select
                    value={tmplOrientation}
                    onChange={(e) => setTmplOrientation(e.target.value as any)}
                    className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-sm bg-white"
                  >
                    <option value="portrait">Portrait (A4)</option>
                    <option value="landscape">Landscape (A4)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#22272B] mb-1">Header HTML</label>
                <input
                  type="text"
                  value={tmplHeader}
                  onChange={(e) => setTmplHeader(e.target.value)}
                  className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#22272B] mb-1">Body HTML</label>
                <textarea
                  rows={2}
                  value={tmplBody}
                  onChange={(e) => setTmplBody(e.target.value)}
                  className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-xs font-mono"
                />
              </div>
              <Button type="submit" variant="secondary">
                Save print template
              </Button>
            </form>
          )}
        </div>
      )}

      {/* Form Builder Side-Sheet Modal */}
      <FormSchemaBuilderModal
        open={builderOpen}
        mode={builderMode}
        initialForm={editingForm}
        categories={categories}
        printTemplates={printTemplates}
        onClose={() => setBuilderOpen(false)}
        onSaved={async () => {
          setBuilderOpen(false);
          notify('Saved form definition and JSON schema');
          await loadData();
        }}
      />

      {/* Public Link & QR Code Modal */}
      {qrModalForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Public form link and QR code"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-lg border border-[#D5DBD7] max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#22272B]">{qrModalForm.title}</h3>
              <button
                type="button"
                onClick={() => setQrModalForm(null)}
                className="text-xs text-[#5D676E] hover:underline"
              >
                Close
              </button>
            </div>
            {qrModalForm.qr_svg && (
              <div
                className="flex justify-center p-3 bg-[#F4F6F3] rounded border border-[#D5DBD7]"
                dangerouslySetInnerHTML={{ __html: qrModalForm.qr_svg }}
              />
            )}
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#5D676E]">Shareable public URL</p>
              <code className="block p-2 rounded bg-[#F4F6F3] text-xs break-all text-[#1E3A5F]">
                {qrModalForm.public_url || `/public/forms/${qrModalForm.public_slug}`}
              </code>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <a
                href={`/public/forms/${qrModalForm.public_slug}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded text-xs bg-[#1E3A5F] text-white"
              >
                Open live public form
              </a>
              <Button variant="secondary" onClick={() => setQrModalForm(null)}>
                Done
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* View Response Answers Modal */}
      {viewingResponse && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Submitted form response"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-lg border border-[#D5DBD7] max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#22272B]">
                Submission #{viewingResponse.id} — {viewingResponse.form_title}
              </h3>
              <button
                type="button"
                onClick={() => setViewingResponse(null)}
                className="text-xs text-[#5D676E] hover:underline"
              >
                Close
              </button>
            </div>
            <dl className="divide-y divide-[#D5DBD7] text-sm">
              {Object.entries(viewingResponse.answers || {}).map(([k, v]) => (
                <div key={k} className="py-2 flex justify-between gap-4">
                  <dt className="font-medium text-[#5D676E]">{k}</dt>
                  <dd className="text-[#22272B] text-right">
                    {Array.isArray(v) ? v.join(', ') : String(v ?? '')}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setViewingResponse(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Destructive Action Confirmation Dialog */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm deletion"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-lg border border-[#D5DBD7] max-w-sm w-full p-5 space-y-4">
            <h3 className="text-base font-semibold text-[#22272B]">Confirm action</h3>
            <p className="text-sm text-[#5D676E]">
              Remove <strong>{confirmDelete.label}</strong>? Records with linked submissions will be
              safely deactivated.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirmDelete(null)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={handleConfirmDelete}>
                Confirm remove
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
