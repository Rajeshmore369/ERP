'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';
import { WidgetLiveRenderer } from '../../../components/website-widgets/WidgetLiveRenderer';

type WebsiteIntegrationTab = 'integration_links' | 'allowed_origins' | 'preview_handover';

const WIDGET_KIND_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'grievance_portal', label: 'Grievance Redressal Portal' },
  { value: 'lms_login', label: 'Institute Learning Management System Login' },
  { value: 'alumni_portal', label: 'Alumni Portal Integration' },
  { value: 'news_events', label: 'Latest News & Events of Institute' },
  { value: 'feedback_analysis', label: 'Teaching Learning Feedback and Analysis' },
  { value: 'online_courses', label: 'Institute Online Courses' },
  { value: 'faculty_profile', label: 'Latest Faculty Profile' },
  { value: 'committee_meetings', label: 'Committee & Meetings Management' },
  { value: 'caste_discrimination_portal', label: 'Caste Based Discrimination Portal' },
  { value: 'library_opac', label: 'Library OPAC (Open Public Access Catalog)' },
  { value: 'online_admission', label: 'Online Admission Portal' },
  { value: 'enquiry_form', label: 'Admission Enquiry Form' },
  { value: 'placement_openings', label: 'Placement & Career Openings' },
  { value: 'notices', label: 'Public Notice Board' },
  { value: 'results', label: 'Published Examination Results' },
];

export default function WebsiteIntegrationAdminPage() {
  const [activeTab, setActiveTab] = useState<WebsiteIntegrationTab>('integration_links');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [overview, setOverview] = useState<any>(null);
  const [widgetsData, setWidgetsData] = useState<{ data: any[]; total: number }>({ data: [], total: 0 });
  const [originsData, setOriginsData] = useState<{ data: any[]; total: number }>({ data: [], total: 0 });

  // Filters, sort, pagination & column chooser for widgets list
  const [widgetSearch, setWidgetSearch] = useState('');
  const [widgetKindFilter, setWidgetKindFilter] = useState('all');
  const [widgetStatusFilter, setWidgetStatusFilter] = useState('all');
  const [widgetSortBy, setWidgetSortBy] = useState<'id' | 'title' | 'kind'>('id');
  const [showTokenCol, setShowTokenCol] = useState(true);
  const [showEmbedUrlCol, setShowEmbedUrlCol] = useState(true);
  const [selectedWidgetIds, setSelectedWidgetIds] = useState<string[]>([]);

  // Create / Edit Widget state
  const [editingWidgetId, setEditingWidgetId] = useState<string | null>(null);
  const [formKind, setFormKind] = useState('news_events');
  const [formTitle, setFormTitle] = useState('');
  const [formThemeColor, setFormThemeColor] = useState('#1E3A5F');
  const [formMaxItems, setFormMaxItems] = useState('12');
  const [formCtaLabel, setFormCtaLabel] = useState('');
  const [formIsActive, setFormIsActive] = useState(true);

  // Embed snippet modal / drawer
  const [snippetWidget, setSnippetWidget] = useState<any>(null);

  // CSV Imports
  const [widgetImportCsv, setWidgetImportCsv] = useState('');
  const [originImportCsv, setOriginImportCsv] = useState('');

  // Allowed Origins state
  const [originSearch, setOriginSearch] = useState('');
  const [originKindFilter, setOriginKindFilter] = useState('all');
  const [newOriginKind, setNewOriginKind] = useState<'domain' | 'ip'>('domain');
  const [newOriginValue, setNewOriginValue] = useState('');
  const [editingOriginId, setEditingOriginId] = useState<string | null>(null);

  // Live Preview & Print Template state
  const [previewWidgetId, setPreviewWidgetId] = useState<string>('');
  const [previewFeed, setPreviewFeed] = useState<any>(null);
  const [tmplId, setTmplId] = useState('');
  const [tmplName, setTmplName] = useState('Website Integration & Embed Snippets Guide');
  const [tmplBody, setTmplBody] = useState(
    '<div><h3>Whitelisted Website Domains & IPs</h3>{{allowed_domains_html}}<h3>Active Website Widgets & Embed Tokens</h3>{{widgets_table_html}}</div>'
  );

  const fetchJson = async (url: string) => {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || body.message || `HTTP ${res.status}`);
    }
    return res.json();
  };

  const buildWidgetsQuery = useCallback(() => {
    const qs = new URLSearchParams();
    if (widgetSearch.trim()) qs.set('search', widgetSearch.trim());
    if (widgetKindFilter !== 'all') qs.set('kind', widgetKindFilter);
    if (widgetStatusFilter !== 'all') qs.set('is_active', widgetStatusFilter);
    qs.set('sort_by', widgetSortBy);
    qs.set('sort_dir', widgetSortBy === 'id' ? 'desc' : 'asc');
    return qs.toString();
  }, [widgetSearch, widgetKindFilter, widgetStatusFilter, widgetSortBy]);

  const buildOriginsQuery = useCallback(() => {
    const qs = new URLSearchParams();
    if (originSearch.trim()) qs.set('search', originSearch.trim());
    if (originKindFilter !== 'all') qs.set('kind', originKindFilter);
    return qs.toString();
  }, [originSearch, originKindFilter]);

  const refreshAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const wQs = buildWidgetsQuery();
      const oQs = buildOriginsQuery();
      const [ov, wList, oList] = await Promise.all([
        fetchJson('/api/v1/website-integration/overview'),
        fetchJson(`/api/v1/website-integration/widgets${wQs ? `?${wQs}` : ''}`),
        fetchJson(`/api/v1/website-integration/allowed-origins${oQs ? `?${oQs}` : ''}`),
      ]);

      setOverview(ov);
      setWidgetsData({ data: wList.data || [], total: wList.total || 0 });
      setOriginsData({ data: oList.data || [], total: oList.total || 0 });

      if (ov?.templates?.[0] && !tmplId) {
        setTmplId(ov.templates[0].id);
        setTmplName(ov.templates[0].name);
        if (ov.templates[0].body_html) setTmplBody(ov.templates[0].body_html);
      }

      if (!previewWidgetId && wList.data?.[0]?.id) {
        setPreviewWidgetId(wList.data[0].id);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load Website integration workspace.');
    } finally {
      setLoading(false);
    }
  }, [buildWidgetsQuery, buildOriginsQuery, previewWidgetId, tmplId]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const loadWidgetPreview = useCallback(
    async (targetId: string, filters: Record<string, string> = {}) => {
      if (!targetId) return;
      try {
        const qs = Object.keys(filters).length > 0 ? `?${new URLSearchParams(filters).toString()}` : '';
        const feed = await fetchJson(`/api/v1/website-integration/widgets/${targetId}/preview${qs}`);
        setPreviewFeed(feed);
      } catch (err: any) {
        setError(err.message || 'Could not load widget preview.');
      }
    },
    []
  );

  useEffect(() => {
    if (activeTab === 'preview_handover' && previewWidgetId) {
      loadWidgetPreview(previewWidgetId);
    }
  }, [activeTab, previewWidgetId, loadWidgetPreview]);

  const apiAction = async (url: string, method: string, body?: any, okMsg?: string) => {
    try {
      setError(null);
      setSuccessMsg(null);
      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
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
      setError(err.message || 'Download failed');
    }
  };

  const handleSaveWidget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    const payload = {
      kind: formKind,
      title: formTitle.trim(),
      is_active: formIsActive,
      config: {
        theme_color: formThemeColor || '#1E3A5F',
        max_items: Number(formMaxItems) || 12,
        ...(formCtaLabel.trim() ? { cta_label: formCtaLabel.trim() } : {}),
      },
    };
    if (editingWidgetId) {
      await apiAction(`/api/v1/website-integration/widgets/${editingWidgetId}`, 'PUT', payload, 'Integration widget updated');
    } else {
      await apiAction('/api/v1/website-integration/widgets', 'POST', payload, 'Integration widget created');
    }
    setEditingWidgetId(null);
    setFormTitle('');
    setFormCtaLabel('');
    await refreshAll();
  };

  const handleSaveOrigin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOriginValue.trim()) return;
    if (editingOriginId) {
      await apiAction(
        `/api/v1/website-integration/allowed-origins/${editingOriginId}`,
        'PUT',
        { kind: newOriginKind, value: newOriginValue.trim(), integration: 'website_widget' },
        'Allowed origin updated'
      );
    } else {
      await apiAction(
        '/api/v1/website-integration/allowed-origins',
        'POST',
        { kind: newOriginKind, value: newOriginValue.trim(), integration: 'website_widget' },
        'Allowed domain/IP whitelisted'
      );
    }
    setEditingOriginId(null);
    setNewOriginValue('');
    await refreshAll();
  };

  const handlePrintHandoverPdf = async () => {
    const json = await apiAction(
      '/api/v1/website-integration/print',
      'POST',
      { template_id: tmplId || undefined },
      'Rendered Website Integration Handover PDF'
    );
    if (json?.pdf_base64 && typeof window !== 'undefined') {
      const bin = atob(json.pdf_base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = 'website_integration_handover_guide.pdf';
      a.click();
      URL.revokeObjectURL(objUrl);
    }
  };

  const k = overview?.kpis || {};

  return (
    <div className="space-y-6">
      <PageHeader
        title="Website integration"
        purpose="Embeddable integration links, iframe & script widgets, and strict domain whitelisting for the institute website."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={handlePrintHandoverPdf}
            >
              Print Webmaster Guide PDF
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                await apiAction(
                  '/api/v1/website-integration/provision-defaults',
                  'POST',
                  {},
                  'Provisioned all 10 standard institute website integrations'
                );
                await refreshAll();
              }}
            >
              Provision All 10 Standard Portals
            </Button>
          </div>
        }
      />

      {error && (
        <div role="alert" className="bg-[#FCE9E7] border border-[#B42318] text-[#B42318] px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          className="bg-[#E5F3EB] border border-[#1F7A4D] text-[#1F7A4D] px-4 py-2.5 rounded-lg text-sm flex items-center justify-between"
        >
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <nav
        aria-label="Website integration sections"
        className="bg-white border border-[#D5DBD7] rounded-lg p-2 flex flex-wrap gap-1.5"
      >
        {[
          { id: 'integration_links', label: 'Integration Links' },
          { id: 'allowed_origins', label: 'Allowed Website Domains & IPs' },
          { id: 'preview_handover', label: 'Live Widget Preview & Print Template' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as WebsiteIntegrationTab)}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
              activeTab === tab.id
                ? 'bg-[#23362F] text-white font-semibold'
                : 'text-[#22272B] hover:bg-[#F4F6F3]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {loading && !overview ? (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-8 text-center text-sm text-[#5D676E]">
          Loading Website integration workspace...
        </div>
      ) : (
        <>
          {/* =============================================================== */}
          {/* TAB 1: INTEGRATION LINKS (OVERVIEW + 10 PORTALS + WIDGET TABLE) */}
          {/* =============================================================== */}
          {activeTab === 'integration_links' && (
            <div className="space-y-6" data-testid="website-integration-links-panel">
              {/* Website Integration Overview KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
                  <div className="text-xs text-[#5D676E]">Website Integration Overview</div>
                  <div className="text-xl font-bold text-[#22272B] mt-1">
                    {k.active_widgets || 0}{' '}
                    <span className="text-xs font-normal text-[#5D676E]">
                      active / {k.total_widgets || 0} widgets
                    </span>
                  </div>
                  <div className="text-xs text-[#5D676E] mt-1">Public token &amp; CSP protected</div>
                </div>

                <div className="bg-[#FBF1DA] border border-[#E3A21A] rounded-lg p-4">
                  <div className="text-xs font-medium text-[#22272B]">Whitelisted Website Domains</div>
                  <div className="text-xl font-bold text-[#1E3A5F] mt-1">
                    {k.allowed_domains_count || 0} domains
                  </div>
                  <div className="text-xs text-[#5D676E] mt-1">
                    Allowed IPs: {k.allowed_ips_count || 0}
                  </div>
                </div>

                <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
                  <div className="text-xs text-[#5D676E]">Published News, Events &amp; Committees</div>
                  <div className="text-xl font-bold text-[#1F7A4D] mt-1">
                    {(k.published_notices_count || 0) + (k.approved_events_count || 0)} feeds
                  </div>
                  <div className="text-xs text-[#5D676E] mt-1">
                    Public Committees: {k.public_committees_count || 0} • Feedback: {k.public_feedback_surveys_count || 0}
                  </div>
                </div>

                <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
                  <div className="text-xs text-[#5D676E]">Academic &amp; Library Public Catalogs</div>
                  <div className="text-xl font-bold text-[#22272B] mt-1">
                    {k.opac_titles_count || 0} OPAC titles
                  </div>
                  <div className="text-xs text-[#5D676E] mt-1">
                    Online Courses: {k.public_online_courses_count || 0} • Faculty: {k.active_faculty_count || 0}
                  </div>
                </div>
              </div>

              {/* All 10 Standard Institute Website Integration Portals Matrix */}
              <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[#22272B]">
                      Standard Institute Website Integration Portals
                    </h2>
                    <p className="text-xs text-[#5D676E]">
                      Every embeddable portal reads strictly published, public records and renders only on whitelisted domains.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(overview?.integrationCatalog || []).map((bp: any) => (
                    <div
                      key={bp.kind}
                      className="border border-[#D5DBD7] rounded-lg p-3.5 flex flex-col justify-between gap-2.5 bg-[#F4F6F3]/40"
                    >
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-xs font-semibold text-[#22272B]">{bp.feature_point}</h3>
                          <Badge variant={bp.active ? 'success' : bp.provisioned ? 'attention' : 'neutral'}>
                            {bp.active ? 'Active' : bp.provisioned ? 'Paused' : 'Not Provisioned'}
                          </Badge>
                        </div>
                        <p className="text-xs text-[#5D676E]">{bp.description}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {bp.widget_id ? (
                          <>
                            <Button
                              variant="secondary"
                              onClick={() => {
                                const match = widgetsData.data.find((w) => w.id === bp.widget_id);
                                if (match) setSnippetWidget(match);
                              }}
                            >
                              Get Embed Link &amp; Code
                            </Button>
                            <Button
                              variant="quiet"
                              onClick={() => {
                                setPreviewWidgetId(bp.widget_id);
                                setActiveTab('preview_handover');
                              }}
                            >
                              Live Preview
                            </Button>
                          </>
                        ) : (
                          <Button
                            variant="primary"
                            onClick={async () => {
                              await apiAction(
                                '/api/v1/website-integration/widgets',
                                'POST',
                                { kind: bp.kind, title: bp.default_title, config: bp.default_config, is_active: true },
                                `Enabled ${bp.default_title}`
                              );
                              await refreshAll();
                            }}
                          >
                            Enable Integration Link
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Snippet Modal / Banner */}
              {snippetWidget && (
                <div className="bg-white border-2 border-[#1E3A5F] rounded-lg p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#1E3A5F]">
                      Embed Snippets — {snippetWidget.title} ({snippetWidget.kind})
                    </h3>
                    <Button variant="quiet" onClick={() => setSnippetWidget(null)}>
                      Close
                    </Button>
                  </div>
                  <div className="space-y-2">
                    <div>
                      <div className="font-semibold text-[#22272B]">Direct Public Integration Link</div>
                      <input
                        type="text"
                        readOnly
                        value={snippetWidget.public_url}
                        className="w-full mt-1 border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-[#F4F6F3] font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <div className="font-semibold text-[#22272B]">HTML Iframe Embed Code</div>
                      <textarea
                        readOnly
                        rows={2}
                        value={snippetWidget.iframe_snippet}
                        className="w-full mt-1 border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-[#F4F6F3] font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <div className="font-semibold text-[#22272B]">JavaScript Auto-Loader Widget Snippet</div>
                      <textarea
                        readOnly
                        rows={2}
                        value={snippetWidget.script_snippet}
                        className="w-full mt-1 border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-[#F4F6F3] font-mono text-[11px]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Create / Edit Custom Integration Widget */}
              <form
                onSubmit={handleSaveWidget}
                className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3"
              >
                <h2 className="text-sm font-semibold text-[#22272B]">
                  {editingWidgetId ? 'Edit Website Integration Widget' : 'Create Website Integration Widget'}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
                  <select
                    aria-label="Widget integration kind"
                    value={formKind}
                    onChange={(e) => setFormKind(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
                  >
                    {WIDGET_KIND_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="Widget Display Title *"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-2.5 py-1.5 lg:col-span-2"
                  />
                  <input
                    type="text"
                    placeholder="Theme Hex (#1E3A5F)"
                    value={formThemeColor}
                    onChange={(e) => setFormThemeColor(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-2.5 py-1.5"
                  />
                  <input
                    type="number"
                    min={1}
                    max={100}
                    placeholder="Max Items"
                    value={formMaxItems}
                    onChange={(e) => setFormMaxItems(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-2.5 py-1.5"
                  />
                  <div className="flex items-center gap-2">
                    <Button type="submit" variant="primary">
                      {editingWidgetId ? 'Save Widget' : 'Create Widget'}
                    </Button>
                    {editingWidgetId && (
                      <Button
                        type="button"
                        variant="quiet"
                        onClick={() => {
                          setEditingWidgetId(null);
                          setFormTitle('');
                        }}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>
              </form>

              {/* Widgets List Filter Bar, Column Chooser, Bulk Actions, Export & CSV Import */}
              <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <input
                      type="text"
                      placeholder="Search title, kind or token..."
                      value={widgetSearch}
                      onChange={(e) => setWidgetSearch(e.target.value)}
                      className="border border-[#D5DBD7] rounded px-2.5 py-1.5"
                    />
                    <select
                      aria-label="Filter widgets by kind"
                      value={widgetKindFilter}
                      onChange={(e) => setWidgetKindFilter(e.target.value)}
                      className="border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
                    >
                      <option value="all">All Integration Kinds</option>
                      {WIDGET_KIND_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter widgets by status"
                      value={widgetStatusFilter}
                      onChange={(e) => setWidgetStatusFilter(e.target.value)}
                      className="border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
                    >
                      <option value="all">All Statuses</option>
                      <option value="true">Active Only</option>
                      <option value="false">Paused Only</option>
                    </select>
                    <select
                      aria-label="Sort widgets"
                      value={widgetSortBy}
                      onChange={(e) => setWidgetSortBy(e.target.value as any)}
                      className="border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
                    >
                      <option value="id">Sort: Newest First</option>
                      <option value="title">Sort: Title (A–Z)</option>
                      <option value="kind">Sort: Kind (A–Z)</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <label className="inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={showTokenCol}
                        onChange={(e) => setShowTokenCol(e.target.checked)}
                      />
                      Token Column
                    </label>
                    <label className="inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={showEmbedUrlCol}
                        onChange={(e) => setShowEmbedUrlCol(e.target.checked)}
                      />
                      Embed URL Column
                    </label>
                    {selectedWidgetIds.length > 0 && (
                      <Button
                        variant="secondary"
                        onClick={async () => {
                          await apiAction(
                            '/api/v1/website-integration/widgets/bulk-delete',
                            'POST',
                            { ids: selectedWidgetIds },
                            `Deleted ${selectedWidgetIds.length} widget(s)`
                          );
                          setSelectedWidgetIds([]);
                          await refreshAll();
                        }}
                      >
                        Delete Selected ({selectedWidgetIds.length})
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      onClick={() => {
                        const qs = buildWidgetsQuery();
                        downloadCsv(
                          `/api/v1/website-integration/widgets/export${qs ? `?${qs}` : ''}`,
                          'website_widgets.csv'
                        );
                      }}
                    >
                      Export Widgets CSV
                    </Button>
                  </div>
                </div>

                {/* Widgets Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F4F6F3] text-[#5D676E]">
                      <tr>
                        <th className="p-2.5 w-8">
                          <input
                            type="checkbox"
                            aria-label="Select all widgets"
                            checked={
                              widgetsData.data.length > 0 &&
                              selectedWidgetIds.length === widgetsData.data.length
                            }
                            onChange={(e) =>
                              setSelectedWidgetIds(
                                e.target.checked ? widgetsData.data.map((w) => w.id) : []
                              )
                            }
                          />
                        </th>
                        <th className="p-2.5">Integration Title</th>
                        <th className="p-2.5">Kind</th>
                        {showTokenCol && <th className="p-2.5">Public Token</th>}
                        {showEmbedUrlCol && <th className="p-2.5">Public Integration URL</th>}
                        <th className="p-2.5">Status</th>
                        <th className="p-2.5">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {widgetsData.data.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-6 text-center text-[#5D676E]">
                            No website integration widgets found. Click &ldquo;Provision All 10 Standard Portals&rdquo; above to create them.
                          </td>
                        </tr>
                      ) : (
                        widgetsData.data.map((w) => (
                          <tr key={w.id} className="border-t border-[#D5DBD7]">
                            <td className="p-2.5">
                              <input
                                type="checkbox"
                                checked={selectedWidgetIds.includes(w.id)}
                                onChange={(e) =>
                                  setSelectedWidgetIds((prev) =>
                                    e.target.checked ? [...prev, w.id] : prev.filter((x) => x !== w.id)
                                  )
                                }
                              />
                            </td>
                            <td className="p-2.5 font-semibold text-[#22272B]">{w.title}</td>
                            <td className="p-2.5">
                              <Badge variant="info">{w.kind}</Badge>
                            </td>
                            {showTokenCol && (
                              <td className="p-2.5 font-mono text-[11px] text-[#5D676E]">
                                {w.public_token}
                              </td>
                            )}
                            {showEmbedUrlCol && (
                              <td className="p-2.5 font-mono text-[11px] text-[#1E3A5F] max-w-xs truncate">
                                {w.public_url}
                              </td>
                            )}
                            <td className="p-2.5">
                              <Badge variant={w.is_active ? 'success' : 'neutral'}>
                                {w.is_active ? 'Active' : 'Inactive'}
                              </Badge>
                            </td>
                            <td className="p-2.5">
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSnippetWidget(w)}
                                  className="text-[#1E3A5F] font-medium hover:underline"
                                >
                                  Embed Code
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewWidgetId(w.id);
                                    setActiveTab('preview_handover');
                                  }}
                                  className="text-[#1F7A4D] font-medium hover:underline"
                                >
                                  Preview
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingWidgetId(w.id);
                                    setFormKind(w.kind);
                                    setFormTitle(w.title);
                                    setFormThemeColor(w.config?.theme_color || '#1E3A5F');
                                    setFormMaxItems(String(w.config?.max_items || 12));
                                    setFormIsActive(Boolean(w.is_active));
                                  }}
                                  className="text-[#22272B] hover:underline"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiAction(
                                      `/api/v1/website-integration/widgets/${w.id}/regenerate-token`,
                                      'POST',
                                      {},
                                      'Public token rotated'
                                    );
                                    await refreshAll();
                                  }}
                                  className="text-[#E3A21A] font-medium hover:underline"
                                >
                                  Rotate Token
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiAction(
                                      `/api/v1/website-integration/widgets/${w.id}`,
                                      'PUT',
                                      { is_active: !w.is_active },
                                      w.is_active ? 'Widget paused' : 'Widget activated'
                                    );
                                    await refreshAll();
                                  }}
                                  className="text-[#5D676E] hover:underline"
                                >
                                  {w.is_active ? 'Pause' : 'Activate'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Bulk CSV Import for Website Widgets */}
                <div className="border-t border-[#D5DBD7] pt-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#22272B]">Bulk Import Website Widgets (CSV)</span>
                    <Button
                      variant="quiet"
                      onClick={() =>
                        downloadCsv(
                          '/api/v1/website-integration/widgets/import/template',
                          'website_widgets_template.csv'
                        )
                      }
                    >
                      Download CSV Template
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <textarea
                      rows={2}
                      placeholder="Paste CSV rows (kind,title,theme_color,max_items,is_active)..."
                      value={widgetImportCsv}
                      onChange={(e) => setWidgetImportCsv(e.target.value)}
                      className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1.5 font-mono text-[11px]"
                    />
                    <Button
                      variant="secondary"
                      onClick={async () => {
                        if (!widgetImportCsv.trim()) return;
                        const out = await apiAction(
                          '/api/v1/website-integration/widgets/import',
                          'POST',
                          { csv: widgetImportCsv },
                          'Processed widgets CSV import'
                        );
                        if (out?.error_rows > 0) {
                          setError(`Imported ${out.ok_rows} rows; ${out.error_rows} failed validation.`);
                        }
                        setWidgetImportCsv('');
                        await refreshAll();
                      }}
                    >
                      Import Widgets CSV
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2: ALLOWED WEBSITE DOMAINS & IPS (api_allowed_origin)       */}
          {/* =============================================================== */}
          {activeTab === 'allowed_origins' && (
            <div className="space-y-6" data-testid="website-allowed-origins-panel">
              <div className="bg-[#FBF1DA] border border-[#E3A21A] rounded-lg p-4 text-xs text-[#22272B]">
                <strong>Domain Whitelist Enforcement:</strong> Public website widgets validate the embedding website&apos;s{' '}
                <code>Origin</code> / <code>Referer</code> header and set <code>Content-Security-Policy: frame-ancestors</code>{' '}
                so widgets render exclusively on domains whitelisted below (supports exact domains such as{' '}
                <code>www.college.edu.in</code> and subdomain wildcards such as <code>*.college.edu.in</code>).
              </div>

              <form
                onSubmit={handleSaveOrigin}
                className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3 text-xs"
              >
                <h2 className="text-sm font-semibold text-[#22272B]">
                  {editingOriginId ? 'Edit Allowed Website Domain / IP' : 'Whitelist Allowed Website Domain or IP'}
                </h2>
                <div className="flex flex-wrap gap-2.5">
                  <select
                    aria-label="Allowed origin kind"
                    value={newOriginKind}
                    onChange={(e) => setNewOriginKind(e.target.value as 'domain' | 'ip')}
                    className="border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
                  >
                    <option value="domain">Website Domain (exact or *.subdomain)</option>
                    <option value="ip">Server IP Address</option>
                  </select>
                  <input
                    type="text"
                    required
                    placeholder={
                      newOriginKind === 'domain'
                        ? 'e.g. www.dait.edu.in or *.dait.edu.in'
                        : 'e.g. 203.0.113.42'
                    }
                    value={newOriginValue}
                    onChange={(e) => setNewOriginValue(e.target.value)}
                    className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1.5"
                  />
                  <Button type="submit" variant="primary">
                    {editingOriginId ? 'Update Allowed Origin' : 'Whitelist Domain / IP'}
                  </Button>
                  {editingOriginId && (
                    <Button
                      type="button"
                      variant="quiet"
                      onClick={() => {
                        setEditingOriginId(null);
                        setNewOriginValue('');
                      }}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </form>

              <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      placeholder="Search whitelisted domain or IP..."
                      value={originSearch}
                      onChange={(e) => setOriginSearch(e.target.value)}
                      className="border border-[#D5DBD7] rounded px-2.5 py-1.5"
                    />
                    <select
                      aria-label="Filter allowed origins by kind"
                      value={originKindFilter}
                      onChange={(e) => setOriginKindFilter(e.target.value)}
                      className="border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
                    >
                      <option value="all">All Kinds</option>
                      <option value="domain">Domains Only</option>
                      <option value="ip">IPs Only</option>
                    </select>
                  </div>

                  <Button
                    variant="secondary"
                    onClick={() => {
                      const qs = buildOriginsQuery();
                      downloadCsv(
                        `/api/v1/website-integration/allowed-origins/export${qs ? `?${qs}` : ''}`,
                        'website_allowed_origins.csv'
                      );
                    }}
                  >
                    Export Allowed Domains CSV
                  </Button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F4F6F3] text-[#5D676E]">
                      <tr>
                        <th className="p-2.5">Kind</th>
                        <th className="p-2.5">Whitelisted Domain / IP</th>
                        <th className="p-2.5">Integration Scope</th>
                        <th className="p-2.5">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {originsData.data.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-6 text-center text-[#5D676E]">
                            No website domains are whitelisted yet. Add your institute website domain above so public widgets can render.
                          </td>
                        </tr>
                      ) : (
                        originsData.data.map((o) => (
                          <tr key={o.id} className="border-t border-[#D5DBD7]">
                            <td className="p-2.5 uppercase">
                              <Badge variant={o.kind === 'domain' ? 'info' : 'neutral'}>{o.kind}</Badge>
                            </td>
                            <td className="p-2.5 font-mono font-semibold text-[#22272B]">{o.value}</td>
                            <td className="p-2.5 text-[#5D676E]">{o.integration}</td>
                            <td className="p-2.5 space-x-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingOriginId(o.id);
                                  setNewOriginKind(o.kind);
                                  setNewOriginValue(o.value);
                                }}
                                className="text-[#1E3A5F] font-medium hover:underline"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiAction(
                                    `/api/v1/website-integration/allowed-origins/${o.id}`,
                                    'DELETE',
                                    undefined,
                                    'Removed allowed origin'
                                  );
                                  await refreshAll();
                                }}
                                className="text-[#B42318] font-medium hover:underline"
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Bulk CSV Import for Allowed Origins */}
                <div className="border-t border-[#D5DBD7] pt-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#22272B]">Bulk Import Allowed Domains &amp; IPs (CSV)</span>
                    <Button
                      variant="quiet"
                      onClick={() =>
                        downloadCsv(
                          '/api/v1/website-integration/allowed-origins/import/template',
                          'website_allowed_origins_template.csv'
                        )
                      }
                    >
                      Download CSV Template
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <textarea
                      rows={2}
                      placeholder="Paste CSV rows (kind,value,integration)..."
                      value={originImportCsv}
                      onChange={(e) => setOriginImportCsv(e.target.value)}
                      className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1.5 font-mono text-[11px]"
                    />
                    <Button
                      variant="secondary"
                      onClick={async () => {
                        if (!originImportCsv.trim()) return;
                        await apiAction(
                          '/api/v1/website-integration/allowed-origins/import',
                          'POST',
                          { csv: originImportCsv },
                          'Imported allowed website domains'
                        );
                        setOriginImportCsv('');
                        await refreshAll();
                      }}
                    >
                      Import Domains CSV
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: LIVE WIDGET PREVIEW & EDITABLE PRINT TEMPLATE            */}
          {/* =============================================================== */}
          {activeTab === 'preview_handover' && (
            <div className="space-y-6" data-testid="website-preview-template-panel">
              <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[#22272B]">
                      Interactive Live Widget Preview (Published Public Data Only)
                    </h2>
                    <p className="text-xs text-[#5D676E]">
                      Verify exactly what external website visitors see when embedding each Campus ERP portal.
                    </p>
                  </div>
                  <select
                    aria-label="Select widget to preview"
                    value={previewWidgetId}
                    onChange={(e) => setPreviewWidgetId(e.target.value)}
                    className="border-2 border-[#1E3A5F] rounded px-3 py-1.5 text-xs font-semibold bg-white"
                  >
                    {widgetsData.data.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.title} ({w.kind})
                      </option>
                    ))}
                  </select>
                </div>

                {previewFeed ? (
                  <WidgetLiveRenderer
                    feed={previewFeed}
                    publicToken={previewFeed?.widget?.public_token}
                    onFilterChange={(f) => loadWidgetPreview(previewWidgetId, f)}
                  />
                ) : (
                  <div className="p-6 bg-[#F4F6F3] rounded text-center text-xs text-[#5D676E]">
                    Select an integration widget above to preview its live published public feed.
                  </div>
                )}
              </div>

              {/* Editable document_template for Webmaster Handover PDF */}
              <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[#22272B]">
                      Editable Webmaster Handover Print Template (document_template)
                    </h2>
                    <p className="text-[#5D676E]">
                      Merge fields: <code>{'{{institute_name}}'}</code>, <code>{'{{institute_code}}'}</code>,{' '}
                      <code>{'{{allowed_domains_html}}'}</code>, <code>{'{{widgets_table_html}}'}</code>,{' '}
                      <code>{'{{printed_timestamp}}'}</code>
                    </p>
                  </div>
                  <Button variant="primary" onClick={handlePrintHandoverPdf}>
                    Print Handover PDF
                  </Button>
                </div>

                <input
                  type="text"
                  value={tmplName}
                  onChange={(e) => setTmplName(e.target.value)}
                  placeholder="Template Name"
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
                />
                <textarea
                  rows={4}
                  value={tmplBody}
                  onChange={(e) => setTmplBody(e.target.value)}
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 font-mono text-[11px]"
                />
                <Button
                  variant="secondary"
                  onClick={async () => {
                    const saved = await apiAction(
                      '/api/v1/website-integration/templates',
                      'POST',
                      {
                        id: tmplId || undefined,
                        name: tmplName,
                        body_html: tmplBody,
                        is_default: true,
                      },
                      'Saved Website Integration print template'
                    );
                    if (saved?.id) setTmplId(saved.id);
                  }}
                >
                  Save Print Template
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
