'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, Dialog } from '@campus-erp/ui';

type AdminNoticeTab = 'notices' | 'post-manage' | 'grant-access' | 'reports';
type NoticeViewMode = 'cards' | 'table';
type ReportViewKind = 'department_count' | 'department_list' | 'notices_list';

export default function NoticeBoardAdminPage() {
  const [activeTab, setActiveTab] = useState<AdminNoticeTab>('notices');
  const [viewType, setViewType] = useState<NoticeViewMode>('cards');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Core overview, options & notices
  const [overview, setOverview] = useState<any>(null);
  const [audienceOpts, setAudienceOpts] = useState<any>({
    postableCategories: [],
    departments: [],
    programs: [],
    sections: [],
    subgroups: [],
    roles: [],
    hostels: [],
    routes: [],
    users: [],
  });
  const [notices, setNotices] = useState<any[]>([]);
  const [noticesTotal, setNoticesTotal] = useState(0);
  const [filters, setFilters] = useState({
    search: '',
    category_id: 'all',
    status: 'all',
    audience_source: 'all',
    department_id: 'all',
  });

  // Notice View, Analytics, Assignees, Delete Dialog
  const [viewingNotice, setViewingNotice] = useState<any | null>(null);
  const [analyticsData, setAnalyticsData] = useState<any | null>(null);
  const [assigneesNotice, setAssigneesNotice] = useState<any | null>(null);
  const [assigneesList, setAssigneesList] = useState<any[]>([]);
  const [newAssigneeUserId, setNewAssigneeUserId] = useState('');
  const [deleteNoticeId, setDeleteNoticeId] = useState<string | null>(null);

  // Post / Update Notice Composer SideSheet
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);
  const [noticeForm, setNoticeForm] = useState({
    category_id: '',
    title: '',
    body: '',
    expires_at: '',
    send_push: true,
    send_email_digest: true,
    all: false,
    select_all_departments: false,
    select_all_programs: false,
    department_ids: [] as number[],
    program_ids: [] as number[],
    section_ids: [] as number[],
    subgroup_ids: [] as number[],
    role_codes: [] as string[],
    hostel_ids: [] as number[],
    route_ids: [] as number[],
    include_parents: true,
  });

  // Import CSV & PDF Print Preview
  const [importOpen, setImportOpen] = useState(false);
  const [importCsv, setImportCsv] = useState(
    'category,title,body,expires_at,audience_all\nAcademic,End-Semester Practical Viva Schedule,Check departmental practical batch schedules on Campus ERP.,2027-04-30,true'
  );
  const [importResult, setImportResult] = useState<any | null>(null);
  const [pdfPreview, setPdfPreview] = useState<any | null>(null);

  // Grant Access Settings state
  const [grantOverview, setGrantOverview] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [catFilters, setCatFilters] = useState({ search: '', requires_approval: 'all' });
  const [catSheetOpen, setCatSheetOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catForm, setCatForm] = useState({
    label: '',
    requires_approval: false,
    color: '#1E3A5F',
    description: '',
  });
  const [deleteCatId, setDeleteCatId] = useState<string | null>(null);

  const [grants, setGrants] = useState<any[]>([]);
  const [userGrantFilters, setUserGrantFilters] = useState({ search: '', category_id: 'all' });
  const [grantForm, setGrantForm] = useState({
    category_id: '*',
    user_id: '',
    can_view: true,
    can_add: true,
    can_edit: true,
    can_delete: false,
  });
  const [deleteGrantId, setDeleteGrantId] = useState<string | null>(null);

  const [approvers, setApprovers] = useState<any[]>([]);
  const [approverForm, setApproverForm] = useState({ category_id: 'all', approver_user_id: '' });

  // Reports state
  const [reportKind, setReportKind] = useState<ReportViewKind>('department_count');
  const [deptCountRows, setDeptCountRows] = useState<any[]>([]);
  const [deptListRows, setDeptListRows] = useState<any[]>([]);

  const flash = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const loadCoreData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: '50' });
      for (const [k, v] of Object.entries(filters)) {
        if (v && v !== 'all') qs.set(k, v);
      }

      const catQs = new URLSearchParams();
      if (catFilters.search.trim()) catQs.set('search', catFilters.search.trim());
      if (catFilters.requires_approval !== 'all') catQs.set('requires_approval', catFilters.requires_approval);

      const [ovRes, optRes, nRes, catRes] = await Promise.all([
        fetch('/api/v1/notice-board/overview'),
        fetch('/api/v1/notice-board/audience-options'),
        fetch(`/api/v1/notice-board/notices?${qs.toString()}`),
        fetch(`/api/v1/notice-board/categories?${catQs.toString()}`),
      ]);

      if (ovRes.ok) setOverview(await ovRes.json());
      if (optRes.ok) setAudienceOpts(await optRes.json());
      if (nRes.ok) {
        const nb = await nRes.json();
        setNotices(nb.data || []);
        setNoticesTotal(nb.total || 0);
      }
      if (catRes.ok) {
        const cb = await catRes.json();
        setCategories(cb.data || []);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load Notice Board');
    } finally {
      setLoading(false);
    }
  }, [filters, catFilters]);

  const loadGrantAndReportData = useCallback(async () => {
    try {
      const gQs = new URLSearchParams();
      if (userGrantFilters.search.trim()) gQs.set('search', userGrantFilters.search.trim());
      if (userGrantFilters.category_id !== 'all') gQs.set('category_id', userGrantFilters.category_id);

      const [goRes, grRes, apRes, dcRes, dlRes] = await Promise.all([
        fetch('/api/v1/notice-board/grant-access/overview'),
        fetch(`/api/v1/notice-board/grants?${gQs.toString()}`),
        fetch('/api/v1/notice-board/approvers'),
        fetch('/api/v1/notice-board/reports/department-count'),
        fetch('/api/v1/notice-board/reports/department-list'),
      ]);

      if (goRes.ok) setGrantOverview(await goRes.json());
      if (grRes.ok) setGrants((await grRes.json()).data || []);
      if (apRes.ok) setApprovers((await apRes.json()).data || []);
      if (dcRes.ok) setDeptCountRows((await dcRes.json()).rows || []);
      if (dlRes.ok) setDeptListRows((await dlRes.json()).rows || []);
    } catch {
      // Non-admin users may skip settings endpoints
    }
  }, [userGrantFilters]);

  useEffect(() => {
    loadCoreData();
    loadGrantAndReportData();
  }, [loadCoreData, loadGrantAndReportData]);

  const openNoticeReader = async (id: string) => {
    const res = await fetch(`/api/v1/notice-board/notices/${id}?markRead=true`);
    if (res.ok) {
      setViewingNotice(await res.json());
      await loadCoreData();
    }
  };

  const openAnalytics = async (id: string) => {
    const res = await fetch(`/api/v1/notice-board/notices/${id}/analytics`);
    if (res.ok) setAnalyticsData(await res.json());
  };

  const openAssignees = async (notice: any) => {
    setAssigneesNotice(notice);
    const res = await fetch(`/api/v1/notice-board/notices/${notice.id}/assignees`);
    if (res.ok) {
      setAssigneesList((await res.json()).data || []);
    }
  };

  const openPostComposer = (noticeToEdit?: any) => {
    if (noticeToEdit) {
      setEditingNoticeId(String(noticeToEdit.id));
      const aud = noticeToEdit.audience || {};
      setNoticeForm({
        category_id: noticeToEdit.category_id ? String(noticeToEdit.category_id) : '',
        title: noticeToEdit.title || '',
        body: noticeToEdit.body || '',
        expires_at: noticeToEdit.expires_at ? String(noticeToEdit.expires_at).slice(0, 10) : '',
        send_push: true,
        send_email_digest: true,
        all: Boolean(aud.all),
        select_all_departments: Boolean(aud.select_all_departments),
        select_all_programs: Boolean(aud.select_all_programs),
        department_ids: aud.department_ids || [],
        program_ids: aud.program_ids || [],
        section_ids: aud.section_ids || [],
        subgroup_ids: aud.subgroup_ids || [],
        role_codes: aud.role_codes || [],
        hostel_ids: aud.hostel_ids || [],
        route_ids: aud.route_ids || [],
        include_parents: aud.include_parents !== false,
      });
    } else {
      setEditingNoticeId(null);
      setNoticeForm({
        category_id: audienceOpts.postableCategories?.[0]?.id
          ? String(audienceOpts.postableCategories[0].id)
          : '',
        title: '',
        body: '',
        expires_at: '',
        send_push: true,
        send_email_digest: true,
        all: true,
        select_all_departments: false,
        select_all_programs: false,
        department_ids: [],
        program_ids: [],
        section_ids: [],
        subgroup_ids: [],
        role_codes: [],
        hostel_ids: [],
        route_ids: [],
        include_parents: true,
      });
    }
    setComposerOpen(true);
  };

  const toggleIdInArray = (arr: number[], id: number) =>
    arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id];

  const handleSaveNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      category_id: noticeForm.category_id,
      title: noticeForm.title,
      body: noticeForm.body,
      expires_at: noticeForm.expires_at || null,
      send_push: noticeForm.send_push,
      send_email_digest: noticeForm.send_email_digest,
      audience: {
        all: noticeForm.all,
        select_all_departments: noticeForm.select_all_departments,
        select_all_programs: noticeForm.select_all_programs,
        department_ids: noticeForm.department_ids,
        program_ids: noticeForm.program_ids,
        section_ids: noticeForm.section_ids,
        subgroup_ids: noticeForm.subgroup_ids,
        role_codes: noticeForm.role_codes,
        hostel_ids: noticeForm.hostel_ids,
        route_ids: noticeForm.route_ids,
        include_parents: noticeForm.include_parents,
      },
    };

    const url = editingNoticeId
      ? `/api/v1/notice-board/notices/${editingNoticeId}`
      : '/api/v1/notice-board/notices';
    const res = await fetch(url, {
      method: editingNoticeId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body?.message || 'Unable to post notice');
      return;
    }
    setComposerOpen(false);
    flash(
      body.status === 'pending_approval'
        ? `Submitted notice "${body.title}" for category approval workflow`
        : editingNoticeId
        ? `Updated notice "${body.title}"`
        : `Published notice "${body.title}" to ${body.recipient_count} recipient(s)`
    );
    await loadCoreData();
    await loadGrantAndReportData();
  };

  const handleApprovalDecision = async (noticeId: string, decision: 'approved' | 'declined') => {
    const res = await fetch(`/api/v1/notice-board/notices/${noticeId}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision,
        remark: decision === 'approved' ? 'Approved for campus circulation' : 'Declined by Notice Approver',
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body?.message || 'Approval action failed');
      return;
    }
    flash(`Notice "${body.title}" marked as ${body.status}`);
    await loadCoreData();
  };

  const handlePrintPdf = async (reportCode: string, noticeId?: string) => {
    const res = await fetch('/api/v1/notice-board/print', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ report_code: reportCode, notice_id: noticeId, filters }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      setPdfPreview(body);
      flash(`Rendered Notice Board PDF in worker (Job #${body.jobId})`);
    }
  };

  const handleExportCsv = async () => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) {
      if (v && v !== 'all') qs.set(k, v);
    }
    const res = await fetch(`/api/v1/notice-board/notices/export?${qs.toString()}`);
    if (res.ok) {
      const body = await res.json();
      const blob = new Blob([body.csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'campus_notices_register.csv';
      a.click();
      URL.revokeObjectURL(url);
      flash(`Exported ${body.rowCount} notice(s) to CSV`);
    }
  };

  const metrics = overview?.metrics || {};

  return (
    <div className="space-y-6" data-testid="notice-board-admin-page">
      <PageHeader
        title="Notice board"
        purpose="Publish targeted campus notices across departments, sections, practical subgroups, hostels and transport routes with category-based posting rights, approval workflows and read receipt analytics."
        breadcrumbs={[{ label: 'Core & Setup' }, { label: 'Notice board' }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/student-notices"
              className="px-3 py-2 rounded text-xs font-medium bg-white border border-[#D5DBD7] text-[#22272B] hover:bg-[#F4F6F3]"
            >
              Student web →
            </a>
            <a
              href="/faculty-notices"
              className="px-3 py-2 rounded text-xs font-medium bg-white border border-[#D5DBD7] text-[#22272B] hover:bg-[#F4F6F3]"
            >
              Faculty app view
            </a>
            <Button variant="primary" size="sm" onClick={() => openPostComposer()} data-testid="post-notice-primary-btn">
              + Post notice
            </Button>
          </div>
        }
      />

      {error && (
        <div role="alert" className="p-3 rounded border border-[#B42318] bg-[#FCE9E7] text-[#B42318] text-sm">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="p-3 rounded border border-[#1F7A4D] bg-[#E5F3EB] text-[#1F7A4D] text-sm">
          {successMsg}
        </div>
      )}

      {/* Notice Board Overview KPIs */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3" data-testid="notice-board-overview-kpis">
        <div className="p-3.5 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Total notices</div>
          <div className="text-xl font-bold text-[#22272B] mt-1">{metrics.total_notices ?? 0}</div>
        </div>
        <div className="p-3.5 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Published live</div>
          <div className="text-xl font-bold text-[#1F7A4D] mt-1">{metrics.published_notices ?? 0}</div>
        </div>
        <div className="p-3.5 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Pending approval</div>
          <div className="text-xl font-bold text-[#E3A21A] mt-1">{metrics.pending_approval_notices ?? 0}</div>
        </div>
        <div className="p-3.5 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Declined</div>
          <div className="text-xl font-bold text-[#B42318] mt-1">{metrics.declined_notices ?? 0}</div>
        </div>
        <div className="p-3.5 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Read receipts</div>
          <div className="text-xl font-bold text-[#1E3A5F] mt-1">
            {metrics.total_reads ?? 0} / {metrics.total_recipient_deliveries ?? 0}
          </div>
        </div>
        <div className="p-3.5 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Overall read rate</div>
          <div className="text-xl font-bold text-[#1F7A4D] mt-1">{metrics.overall_read_rate_pct ?? 0}%</div>
        </div>
      </section>

      {/* Main Sub-module Tabs */}
      <div role="tablist" aria-label="Notice Board sections" className="flex flex-wrap gap-2 border-b border-[#D5DBD7] pb-2">
        {[
          { key: 'notices', label: `Notices (${noticesTotal})` },
          { key: 'post-manage', label: 'Post Notice & Approvals' },
          { key: 'grant-access', label: 'Grant Access & Categories' },
          { key: 'reports', label: 'Reports' },
        ].map((tab) => (
          <button
            key={tab.key}
            role="tab"
            aria-selected={activeTab === tab.key}
            onClick={() => setActiveTab(tab.key as AdminNoticeTab)}
            className={`px-4 py-2 rounded-t text-sm font-medium ${
              activeTab === tab.key
                ? 'bg-[#23362F] text-white'
                : 'bg-white text-[#5D676E] border border-[#D5DBD7] hover:text-[#22272B]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* =================================================================== */}
      {/* TAB 1 & TAB 2: NOTICES & POST NOTICE / APPROVALS / ANALYTICS        */}
      {/* =================================================================== */}
      {(activeTab === 'notices' || activeTab === 'post-manage') && (
        <section className="space-y-4" data-testid="admin-notices-section">
          {activeTab === 'post-manage' && (
            <div className="p-4 bg-white rounded-md border border-[#D5DBD7] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#5D676E]">
                Postable categories granted: <strong>{overview?.capabilities?.canPostInCount ?? 0}</strong> · Approval authority:{' '}
                <strong>{overview?.capabilities?.canApproveNotices ? 'Authorized Approver' : 'Standard Poster'}</strong>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
                  Import CSV
                </Button>
                <Button variant="secondary" size="sm" onClick={handleExportCsv}>
                  Export CSV
                </Button>
                <Button variant="secondary" size="sm" onClick={() => handlePrintPdf('notices_list')}>
                  Print PDF register
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const res = await fetch('/api/v1/notice-board/notices/send-digest', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({}),
                    });
                    if (res.ok) {
                      const b = await res.json();
                      flash(`Dispatched Resend email digest to ${b.sentCount} recipient(s)`);
                    }
                  }}
                >
                  Send Resend digest
                </Button>
                <Button variant="primary" size="sm" onClick={() => openPostComposer()}>
                  + Post notice
                </Button>
              </div>
            </div>
          )}

          {/* Filters & View Type Toggle */}
          <div className="p-4 bg-white rounded-md border border-[#D5DBD7] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 flex-1 text-sm">
              <input
                type="search"
                aria-label="Search notices"
                placeholder="Search notice title or content..."
                value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
              />
              <select
                aria-label="Filter by category"
                value={filters.category_id}
                onChange={(e) => setFilters({ ...filters, category_id: e.target.value })}
                className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="all">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by status"
                value={filters.status}
                onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="all">All statuses</option>
                <option value="published">Published</option>
                <option value="pending_approval">Pending approval</option>
                <option value="declined">Declined</option>
              </select>
              <select
                aria-label="Filter by audience target"
                value={filters.audience_source}
                onChange={(e) => setFilters({ ...filters, audience_source: e.target.value })}
                className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="all">All audience types</option>
                <option value="department">Departments</option>
                <option value="section">Sections</option>
                <option value="subgroup">Practical Subgroups</option>
                <option value="hostel">Hostels</option>
                <option value="route">Transport Routes</option>
                <option value="role">Roles</option>
              </select>
            </div>

            {/* View Type Switcher */}
            <div className="flex items-center gap-1 bg-[#F4F6F3] p-1 rounded border border-[#D5DBD7]" data-testid="notice-view-type-toggle">
              <button
                type="button"
                onClick={() => setViewType('cards')}
                className={`px-3 py-1 rounded text-xs font-medium ${
                  viewType === 'cards' ? 'bg-[#23362F] text-white' : 'text-[#5D676E]'
                }`}
              >
                Bulletin cards
              </button>
              <button
                type="button"
                onClick={() => setViewType('table')}
                className={`px-3 py-1 rounded text-xs font-medium ${
                  viewType === 'table' ? 'bg-[#23362F] text-white' : 'text-[#5D676E]'
                }`}
              >
                Table list
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-8 bg-white rounded-md border border-[#D5DBD7] text-center text-sm text-[#5D676E]">
              Loading campus notices...
            </div>
          ) : notices.length === 0 ? (
            <div className="p-8 bg-white rounded-md border border-[#D5DBD7] text-center space-y-2">
              <div className="text-sm font-semibold text-[#22272B]">No notices matched your filters</div>
              <p className="text-xs text-[#5D676E]">Click &ldquo;Post notice&rdquo; to publish a new notice.</p>
            </div>
          ) : viewType === 'cards' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="notices-cards-grid">
              {notices.map((n) => (
                <article key={n.id} className="p-5 bg-white rounded-md border border-[#D5DBD7] flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="info">{n.category_label}</Badge>
                        <Badge
                          variant={
                            n.status === 'published'
                              ? 'success'
                              : n.status === 'pending_approval'
                              ? 'attention'
                              : 'danger'
                          }
                        >
                          {n.status.replace('_', ' ')}
                        </Badge>
                      </div>
                      <span className="text-xs text-[#5D676E]">{n.published_at_ist || 'Awaiting approval'}</span>
                    </div>
                    <h3 className="text-base font-bold text-[#22272B]">{n.title}</h3>
                    <p className="text-xs text-[#5D676E] line-clamp-2">{n.body || 'No body text'}</p>
                  </div>

                  <div className="pt-3 border-t border-[#D5DBD7] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#5D676E]">
                      Reads: <strong>{n.read_count}</strong> / {n.recipient_count} ({n.read_percentage}%)
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {n.status === 'pending_approval' && overview?.capabilities?.canApproveNotices && (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleApprovalDecision(String(n.id), 'approved')}
                          >
                            Approve
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => handleApprovalDecision(String(n.id), 'declined')}
                          >
                            Decline
                          </Button>
                        </>
                      )}
                      <Button variant="quiet" size="sm" onClick={() => openNoticeReader(String(n.id))}>
                        View
                      </Button>
                      <Button variant="quiet" size="sm" onClick={() => openAnalytics(String(n.id))}>
                        Analytics
                      </Button>
                      <Button variant="quiet" size="sm" onClick={() => openAssignees(n)}>
                        Assigned to
                      </Button>
                      <Button variant="quiet" size="sm" onClick={() => openPostComposer(n)}>
                        Edit
                      </Button>
                      <Button variant="quiet" size="sm" onClick={() => setDeleteNoticeId(String(n.id))}>
                        Delete
                      </Button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-md border border-[#D5DBD7] overflow-x-auto" data-testid="notices-table-view">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E]">
                    <th className="p-3 font-semibold">Date (IST)</th>
                    <th className="p-3 font-semibold">Category</th>
                    <th className="p-3 font-semibold">Title</th>
                    <th className="p-3 font-semibold">Status</th>
                    <th className="p-3 font-semibold">Read analytics</th>
                    <th className="p-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {notices.map((n) => (
                    <tr key={n.id} className="hover:bg-[#F4F6F3]/60">
                      <td className="p-3 whitespace-nowrap">{n.published_at_ist || 'Pending'}</td>
                      <td className="p-3">
                        <Badge variant="info">{n.category_label}</Badge>
                      </td>
                      <td className="p-3 font-semibold text-[#22272B]">{n.title}</td>
                      <td className="p-3">
                        <Badge variant={n.status === 'published' ? 'success' : n.status === 'pending_approval' ? 'attention' : 'danger'}>
                          {n.status}
                        </Badge>
                      </td>
                      <td className="p-3">
                        {n.read_count} / {n.recipient_count} ({n.read_percentage}%)
                      </td>
                      <td className="p-3 text-right whitespace-nowrap space-x-1">
                        <Button variant="quiet" size="sm" onClick={() => openNoticeReader(String(n.id))}>
                          View
                        </Button>
                        <Button variant="quiet" size="sm" onClick={() => openAnalytics(String(n.id))}>
                          Analytics
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* =================================================================== */}
      {/* TAB 3: GRANT ACCESS (CATEGORIES, USER POSTING GRANTS & APPROVERS)   */}
      {/* =================================================================== */}
      {activeTab === 'grant-access' && (
        <section className="space-y-6" data-testid="grant-access-section">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 bg-white rounded-md border border-[#D5DBD7]">
              <div className="text-xs text-[#5D676E]">Active categories</div>
              <div className="text-xl font-bold text-[#22272B]">{grantOverview?.active_categories ?? categories.length}</div>
            </div>
            <div className="p-3.5 bg-white rounded-md border border-[#D5DBD7]">
              <div className="text-xs text-[#5D676E]">Approval-gated categories</div>
              <div className="text-xl font-bold text-[#E3A21A]">{grantOverview?.approval_required_categories ?? 0}</div>
            </div>
            <div className="p-3.5 bg-white rounded-md border border-[#D5DBD7]">
              <div className="text-xs text-[#5D676E]">Users granted access</div>
              <div className="text-xl font-bold text-[#1E3A5F]">{grantOverview?.granted_users_count ?? grants.length}</div>
            </div>
            <div className="p-3.5 bg-white rounded-md border border-[#D5DBD7]">
              <div className="text-xs text-[#5D676E]">Assigned approvers</div>
              <div className="text-xl font-bold text-[#1F7A4D]">{grantOverview?.active_approvers_count ?? approvers.length}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Categories Panel */}
            <div className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-[#22272B]">Notice categories</h2>
                  <p className="text-xs text-[#5D676E]">Configure posting categories and whether approval is required.</p>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setEditingCatId(null);
                    setCatForm({ label: '', requires_approval: false, color: '#1E3A5F', description: '' });
                    setCatSheetOpen(true);
                  }}
                >
                  + Add category
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <input
                  type="search"
                  placeholder="Filter categories..."
                  value={catFilters.search}
                  onChange={(e) => setCatFilters({ ...catFilters, search: e.target.value })}
                  className="px-3 py-2 border border-[#D5DBD7] rounded"
                />
                <select
                  value={catFilters.requires_approval}
                  onChange={(e) => setCatFilters({ ...catFilters, requires_approval: e.target.value })}
                  className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="all">All approval modes</option>
                  <option value="true">Requires approval</option>
                  <option value="false">Direct publish</option>
                </select>
              </div>

              <div className="divide-y divide-[#D5DBD7]">
                {categories.map((cat) => (
                  <div key={cat.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold text-[#22272B] flex items-center gap-2">
                        <span>{cat.label}</span>
                        {cat.requires_approval ? (
                          <Badge variant="attention">Requires approval</Badge>
                        ) : (
                          <Badge variant="success">Instant publish</Badge>
                        )}
                      </div>
                      <div className="text-[#5D676E]">
                        {cat.notice_count ?? 0} notice(s) · {cat.grant_count ?? 0} user grant(s)
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditingCatId(String(cat.id));
                          setCatForm({
                            label: cat.label,
                            requires_approval: Boolean(cat.requires_approval),
                            color: cat.color || '#1E3A5F',
                            description: cat.description || '',
                          });
                          setCatSheetOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => setDeleteCatId(String(cat.id))}>
                        Delete
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Assign Posting Access & Approvers Panel */}
            <div className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#22272B]">Assign category posting & approval access</h2>
                <p className="text-xs text-[#5D676E]">Users can post only in categories granted to them below.</p>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/v1/notice-board/grants', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(grantForm),
                  });
                  if (res.ok) {
                    flash('Assigned category posting access');
                    await loadGrantAndReportData();
                  }
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
              >
                <select
                  aria-label="User for posting grant"
                  value={grantForm.user_id}
                  onChange={(e) => setGrantForm({ ...grantForm, user_id: e.target.value })}
                  className="px-2.5 py-2 border border-[#D5DBD7] rounded bg-white"
                  required
                >
                  <option value="">Select staff user...</option>
                  {(audienceOpts.users || []).map((u: any) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name} ({u.username})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Category for posting grant"
                  value={grantForm.category_id}
                  onChange={(e) => setGrantForm({ ...grantForm, category_id: e.target.value })}
                  className="px-2.5 py-2 border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="*">All categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <Button type="submit" variant="primary" size="sm">
                  Assign posting access
                </Button>
              </form>

              {/* Filters for Users */}
              <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-[#D5DBD7]">
                <input
                  type="search"
                  placeholder="Filter granted users..."
                  value={userGrantFilters.search}
                  onChange={(e) => setUserGrantFilters({ ...userGrantFilters, search: e.target.value })}
                  className="px-2.5 py-1.5 border border-[#D5DBD7] rounded"
                />
                <select
                  value={userGrantFilters.category_id}
                  onChange={(e) => setUserGrantFilters({ ...userGrantFilters, category_id: e.target.value })}
                  className="px-2.5 py-1.5 border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="all">All granted categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="divide-y divide-[#D5DBD7] max-h-48 overflow-y-auto">
                {grants.map((g) => (
                  <div key={g.id} className="py-2 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-[#22272B]">{g.user_name || g.role_name || g.username}</div>
                      <div className="text-[#5D676E]">Category: {g.category_label}</div>
                    </div>
                    <Button variant="danger" size="sm" onClick={() => setDeleteGrantId(String(g.id))}>
                      Remove user
                    </Button>
                  </div>
                ))}
              </div>

              {/* Notice Approval Access Enhancement */}
              <div className="pt-3 border-t border-[#D5DBD7] space-y-2">
                <div className="text-xs font-bold uppercase text-[#23362F]">
                  Notice approval access enhancement (approver assignments)
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!approverForm.approver_user_id) return;
                    const res = await fetch('/api/v1/notice-board/approvers', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(approverForm),
                    });
                    if (res.ok) {
                      flash('Assigned notice category approver');
                      await loadGrantAndReportData();
                    }
                  }}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
                >
                  <select
                    value={approverForm.approver_user_id}
                    onChange={(e) => setApproverForm({ ...approverForm, approver_user_id: e.target.value })}
                    className="px-2.5 py-1.5 border border-[#D5DBD7] rounded bg-white"
                  >
                    <option value="">Select approver...</option>
                    {(audienceOpts.users || []).map((u: any) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={approverForm.category_id}
                    onChange={(e) => setApproverForm({ ...approverForm, category_id: e.target.value })}
                    className="px-2.5 py-1.5 border border-[#D5DBD7] rounded bg-white"
                  >
                    <option value="all">All categories</option>
                    {categories
                      .filter((c) => c.requires_approval)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                  </select>
                  <Button type="submit" variant="secondary" size="sm">
                    + Add approver
                  </Button>
                </form>
                {approvers.map((ap) => (
                  <div key={ap.id} className="flex items-center justify-between text-xs py-1">
                    <span>
                      <strong>{ap.approver_user_name || ap.approver_role_name}</strong> · {ap.category_label}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/v1/notice-board/approvers/${ap.id}`, { method: 'DELETE' });
                        await loadGrantAndReportData();
                      }}
                      className="text-[#B42318] hover:underline"
                    >
                      Revoke
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* TAB 4: REPORTS (OVERVIEW, DEPT COUNT, DEPT LIST, NOTICES LIST)      */}
      {/* =================================================================== */}
      {activeTab === 'reports' && (
        <section className="space-y-4" data-testid="notice-reports-section">
          <div className="p-4 bg-white rounded-md border border-[#D5DBD7] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { key: 'department_count', label: 'Department-wise Notice Count Report' },
                { key: 'department_list', label: 'Department-wise Notice List Report' },
                { key: 'notices_list', label: 'Notices List Report' },
              ].map((rep) => (
                <button
                  key={rep.key}
                  type="button"
                  onClick={() => setReportKind(rep.key as ReportViewKind)}
                  className={`px-3 py-1.5 rounded text-xs font-medium border ${
                    reportKind === rep.key
                      ? 'bg-[#23362F] text-white border-[#23362F]'
                      : 'bg-white text-[#5D676E] border-[#D5DBD7]'
                  }`}
                >
                  {rep.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={handleExportCsv}>
                Export CSV
              </Button>
              <Button variant="primary" size="sm" onClick={() => handlePrintPdf(reportKind)}>
                Print PDF report
              </Button>
            </div>
          </div>

          <div className="bg-white rounded-md border border-[#D5DBD7] overflow-x-auto">
            {reportKind === 'department_count' && (
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E]">
                    <th className="p-3 font-semibold">Department</th>
                    <th className="p-3 font-semibold">Total notices</th>
                    <th className="p-3 font-semibold">Published</th>
                    <th className="p-3 font-semibold">Pending approval</th>
                    <th className="p-3 font-semibold">Recipient deliveries</th>
                    <th className="p-3 font-semibold">Reads (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {deptCountRows.map((r) => (
                    <tr key={r.department_id}>
                      <td className="p-3 font-semibold text-[#22272B]">
                        {r.department_name} ({r.department_code})
                      </td>
                      <td className="p-3">{r.total_notices}</td>
                      <td className="p-3">{r.published_count}</td>
                      <td className="p-3">{r.pending_count}</td>
                      <td className="p-3">{r.recipient_deliveries}</td>
                      <td className="p-3">
                        {r.read_count} ({r.read_percentage}%)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {reportKind === 'department_list' && (
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E]">
                    <th className="p-3 font-semibold">Department</th>
                    <th className="p-3 font-semibold">Notice title</th>
                    <th className="p-3 font-semibold">Category</th>
                    <th className="p-3 font-semibold">Published (IST)</th>
                    <th className="p-3 font-semibold">Reads</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {deptListRows.map((r, idx) => (
                    <tr key={`${r.department_id}-${r.notice_id}-${idx}`}>
                      <td className="p-3">{r.department_name}</td>
                      <td className="p-3 font-semibold text-[#22272B]">{r.title}</td>
                      <td className="p-3">{r.category_label}</td>
                      <td className="p-3">{r.published_at_ist || '—'}</td>
                      <td className="p-3">
                        {r.read_count}/{r.recipient_count} ({r.read_percentage}%)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {reportKind === 'notices_list' && (
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E]">
                    <th className="p-3 font-semibold">Date (IST)</th>
                    <th className="p-3 font-semibold">Category</th>
                    <th className="p-3 font-semibold">Title</th>
                    <th className="p-3 font-semibold">Status</th>
                    <th className="p-3 font-semibold">Posted by</th>
                    <th className="p-3 font-semibold">Read rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {notices.map((n) => (
                    <tr key={n.id}>
                      <td className="p-3">{n.published_at_ist || 'Pending'}</td>
                      <td className="p-3">{n.category_label}</td>
                      <td className="p-3 font-semibold text-[#22272B]">{n.title}</td>
                      <td className="p-3">{n.status}</td>
                      <td className="p-3">{n.posted_by_name || '—'}</td>
                      <td className="p-3">{n.read_percentage}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* POST / EDIT NOTICE COMPOSER SIDESHEET (ALL AUDIENCE ENHANCEMENTS)   */}
      {/* =================================================================== */}
      <SideSheet
        isOpen={composerOpen}
        onClose={() => setComposerOpen(false)}
        title={editingNoticeId ? 'Update notice' : 'Post campus notice'}
        subtitle="Target departments, programs, sections, practical subgroups, roles, hostels or transport routes."
      >
        <form onSubmit={handleSaveNotice} className="space-y-4 text-xs" data-testid="post-notice-composer-form">
          <div>
            <label className="block font-semibold text-[#5D676E] mb-1">Category (granted categories)</label>
            <select
              required
              aria-label="Notice category"
              value={noticeForm.category_id}
              onChange={(e) => setNoticeForm({ ...noticeForm, category_id: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white text-sm"
            >
              <option value="">Select category...</option>
              {(audienceOpts.postableCategories || []).map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.label} {c.requires_approval ? '(Requires approval)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[#5D676E] mb-1">Notice title</label>
            <input
              required
              value={noticeForm.title}
              onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
              placeholder="e.g. Semester Practical Batch & Transport Bus Schedule"
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded text-sm"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#5D676E] mb-1">Notice content</label>
            <textarea
              rows={4}
              value={noticeForm.body}
              onChange={(e) => setNoticeForm({ ...noticeForm, body: e.target.value })}
              placeholder="Write clear instructions, dates and venue details..."
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded text-sm"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#5D676E] mb-1">Expires on (optional)</label>
            <input
              type="date"
              value={noticeForm.expires_at}
              onChange={(e) => setNoticeForm({ ...noticeForm, expires_at: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            />
          </div>

          {/* Multi-dimension Audience Selector */}
          <div className="p-3 rounded border border-[#D5DBD7] bg-[#F4F6F3] space-y-3">
            <div className="font-bold uppercase text-[#23362F]">Target audience selection</div>

            <label className="flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={noticeForm.all}
                onChange={(e) => setNoticeForm({ ...noticeForm, all: e.target.checked })}
              />
              <span>Entire institution (all students, faculty & staff)</span>
            </label>

            {!noticeForm.all && (
              <div className="space-y-3 pt-1">
                {/* Select All Option for Institute Departments */}
                <div className="p-2 bg-white rounded border border-[#D5DBD7] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#22272B]">Institute departments</span>
                    <label className="flex items-center gap-1 text-[#1E3A5F] font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={noticeForm.select_all_departments}
                        onChange={(e) =>
                          setNoticeForm({ ...noticeForm, select_all_departments: e.target.checked })
                        }
                      />
                      <span>Select all departments</span>
                    </label>
                  </div>
                  {!noticeForm.select_all_departments && (
                    <div className="flex flex-wrap gap-2">
                      {(audienceOpts.departments || []).map((d: any) => (
                        <label key={d.id} className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={noticeForm.department_ids.includes(Number(d.id))}
                            onChange={() =>
                              setNoticeForm({
                                ...noticeForm,
                                department_ids: toggleIdInArray(noticeForm.department_ids, Number(d.id)),
                              })
                            }
                          />
                          <span>{d.code}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* Select All Option for Academic Programs */}
                <div className="p-2 bg-white rounded border border-[#D5DBD7] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#22272B]">Academic programs</span>
                    <label className="flex items-center gap-1 text-[#1E3A5F] font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={noticeForm.select_all_programs}
                        onChange={(e) => setNoticeForm({ ...noticeForm, select_all_programs: e.target.checked })}
                      />
                      <span>Select all programs</span>
                    </label>
                  </div>
                  {!noticeForm.select_all_programs && (
                    <div className="flex flex-wrap gap-2">
                      {(audienceOpts.programs || []).map((p: any) => (
                        <label key={p.id} className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={noticeForm.program_ids.includes(Number(p.id))}
                            onChange={() =>
                              setNoticeForm({
                                ...noticeForm,
                                program_ids: toggleIdInArray(noticeForm.program_ids, Number(p.id)),
                              })
                            }
                          />
                          <span>{p.code}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* Sections & Practical Subgroups */}
                <div className="p-2 bg-white rounded border border-[#D5DBD7] space-y-1.5">
                  <div className="font-semibold text-[#22272B]">Sections & practical batch subgroups</div>
                  <div className="flex flex-wrap gap-2">
                    {(audienceOpts.sections || []).map((s: any) => (
                      <label key={s.id} className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={noticeForm.section_ids.includes(Number(s.id))}
                          onChange={() =>
                            setNoticeForm({
                              ...noticeForm,
                              section_ids: toggleIdInArray(noticeForm.section_ids, Number(s.id)),
                            })
                          }
                        />
                        <span>{s.name}</span>
                      </label>
                    ))}
                    {(audienceOpts.subgroups || []).map((sg: any) => (
                      <label key={sg.id} className="flex items-center gap-1 text-[#1E3A5F]">
                        <input
                          type="checkbox"
                          checked={noticeForm.subgroup_ids.includes(Number(sg.id))}
                          onChange={() =>
                            setNoticeForm({
                              ...noticeForm,
                              subgroup_ids: toggleIdInArray(noticeForm.subgroup_ids, Number(sg.id)),
                            })
                          }
                        />
                        <span>{sg.name}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Hostel & Transport Route Recipient Selection Enhancement */}
                <div className="p-2 bg-white rounded border border-[#D5DBD7] space-y-1.5">
                  <div className="font-semibold text-[#22272B]">Hostels & transport routes</div>
                  <div className="flex flex-wrap gap-2">
                    {(audienceOpts.hostels || []).map((h: any) => (
                      <label key={h.id} className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={noticeForm.hostel_ids.includes(Number(h.id))}
                          onChange={() =>
                            setNoticeForm({
                              ...noticeForm,
                              hostel_ids: toggleIdInArray(noticeForm.hostel_ids, Number(h.id)),
                            })
                          }
                        />
                        <span>Hostel: {h.name}</span>
                      </label>
                    ))}
                    {(audienceOpts.routes || []).map((rt: any) => (
                      <label key={rt.id} className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={noticeForm.route_ids.includes(Number(rt.id))}
                          onChange={() =>
                            setNoticeForm({
                              ...noticeForm,
                              route_ids: toggleIdInArray(noticeForm.route_ids, Number(rt.id)),
                            })
                          }
                        />
                        <span>Route: {rt.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-4 pt-2 border-t border-[#D5DBD7]">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={noticeForm.send_push}
                  onChange={(e) => setNoticeForm({ ...noticeForm, send_push: e.target.checked })}
                />
                <span>Push notification to mobile apps</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={noticeForm.send_email_digest}
                  onChange={(e) => setNoticeForm({ ...noticeForm, send_email_digest: e.target.checked })}
                />
                <span>Send Resend email digest</span>
              </label>
            </div>
          </div>

          <Button type="submit" variant="primary" className="w-full">
            {editingNoticeId ? 'Save notice updates' : 'Submit / publish notice'}
          </Button>
        </form>
      </SideSheet>

      {/* Notice Reader SideSheet */}
      <SideSheet
        isOpen={Boolean(viewingNotice)}
        onClose={() => setViewingNotice(null)}
        title={viewingNotice?.title || 'Notice view'}
        subtitle={viewingNotice ? `${viewingNotice.category_label} · ${viewingNotice.published_at_ist || 'Pending'}` : ''}
        footer={
          viewingNotice && (
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handlePrintPdf('single_notice', String(viewingNotice.id))}
              >
                Print notice PDF
              </Button>
              <Button variant="primary" size="sm" onClick={() => setViewingNotice(null)}>
                Close
              </Button>
            </div>
          )
        }
      >
        {viewingNotice && (
          <div className="space-y-4 text-sm" data-testid="notice-reader-drawer">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info">{viewingNotice.category_label}</Badge>
              <Badge variant={viewingNotice.status === 'published' ? 'success' : 'attention'}>
                {viewingNotice.status}
              </Badge>
              {viewingNotice.is_read_by_me && <Badge variant="success">Read receipt recorded</Badge>}
            </div>
            <p className="whitespace-pre-wrap text-[#22272B] leading-relaxed">{viewingNotice.body}</p>
            <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7] text-xs text-[#5D676E]">
              Posted by: <strong>{viewingNotice.posted_by_name || 'Office'}</strong> · Read by{' '}
              <strong>{viewingNotice.read_count}</strong> of {viewingNotice.recipient_count} recipients (
              {viewingNotice.read_percentage}%)
            </div>
          </div>
        )}
      </SideSheet>

      {/* Per-Notice Read Receipt Analytics SideSheet */}
      <SideSheet
        isOpen={Boolean(analyticsData)}
        onClose={() => setAnalyticsData(null)}
        title="Notice read receipt analytics"
        subtitle={analyticsData?.notice?.title || ''}
      >
        {analyticsData && (
          <div className="space-y-4 text-xs" data-testid="notice-analytics-drawer">
            <div className="grid grid-cols-3 gap-2">
              <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7]">
                <div className="text-[#5D676E]">Recipients</div>
                <div className="text-lg font-bold text-[#22272B]">{analyticsData.summary.totalRecipients}</div>
              </div>
              <div className="p-3 rounded bg-[#E5F3EB] border border-[#B7DFC9]">
                <div className="text-[#1F7A4D]">Read</div>
                <div className="text-lg font-bold text-[#1F7A4D]">{analyticsData.summary.readCount}</div>
              </div>
              <div className="p-3 rounded bg-[#E6ECF3] border border-[#C3D4E7]">
                <div className="text-[#1E3A5F]">Read rate</div>
                <div className="text-lg font-bold text-[#1E3A5F]">{analyticsData.summary.readPercentage}%</div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="font-bold uppercase text-[#23362F]">Breakdown by audience source</div>
              {(analyticsData.breakdownBySource || []).map((b: any) => (
                <div key={b.source} className="flex justify-between py-1 border-b border-[#D5DBD7]">
                  <span className="capitalize">{b.source}</span>
                  <span>
                    {b.read}/{b.total} ({b.readPercentage}%)
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <div className="font-bold uppercase text-[#23362F]">Recipient read receipts</div>
              {(analyticsData.recipients || []).map((rec: any) => (
                <div key={rec.id} className="flex items-center justify-between py-1.5 border-b border-[#D5DBD7]">
                  <div>
                    <div className="font-semibold text-[#22272B]">{rec.full_name}</div>
                    <div className="text-[#5D676E]">{rec.recipient_role}</div>
                  </div>
                  <Badge variant={rec.is_read ? 'success' : 'neutral'}>
                    {rec.is_read ? `Read ${rec.read_at_ist || ''}` : 'Unread'}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </SideSheet>

      {/* Assigned To (Add / Remove Assignee) SideSheet */}
      <SideSheet
        isOpen={Boolean(assigneesNotice)}
        onClose={() => setAssigneesNotice(null)}
        title="Assigned recipients"
        subtitle={assigneesNotice?.title || ''}
      >
        {assigneesNotice && (
          <div className="space-y-4 text-xs">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newAssigneeUserId) return;
                const res = await fetch(`/api/v1/notice-board/notices/${assigneesNotice.id}/assignees`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ user_ids: [newAssigneeUserId] }),
                });
                if (res.ok) {
                  setAssigneesList((await res.json()).data || []);
                  setNewAssigneeUserId('');
                  flash('Added assignee to notice');
                }
              }}
              className="flex gap-2"
            >
              <select
                value={newAssigneeUserId}
                onChange={(e) => setNewAssigneeUserId(e.target.value)}
                className="flex-1 px-2.5 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="">Select user to add...</option>
                {(audienceOpts.users || []).map((u: any) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} ({u.username})
                  </option>
                ))}
              </select>
              <Button type="submit" variant="primary" size="sm">
                Add assignee
              </Button>
            </form>

            <div className="divide-y divide-[#D5DBD7]">
              {assigneesList.map((a) => (
                <div key={a.id} className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[#22272B]">{a.full_name}</div>
                    <div className="text-[#5D676E]">
                      Scope: {a.scope?.source || 'all'} · {a.is_read ? `Read ${a.read_at_ist}` : 'Unread'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch(
                        `/api/v1/notice-board/notices/${assigneesNotice.id}/assignees/${a.user_id}`,
                        { method: 'DELETE' }
                      );
                      if (r.ok) {
                        setAssigneesList((prev) => prev.filter((x) => x.user_id !== a.user_id));
                        flash('Removed assignee');
                      }
                    }}
                    className="text-[#B42318] hover:underline font-medium"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </SideSheet>

      {/* Add / Edit Category SideSheet */}
      <SideSheet
        isOpen={catSheetOpen}
        onClose={() => setCatSheetOpen(false)}
        title={editingCatId ? 'Update notice category' : 'Add notice category'}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const url = editingCatId
              ? `/api/v1/notice-board/categories/${editingCatId}`
              : '/api/v1/notice-board/categories';
            const res = await fetch(url, {
              method: editingCatId ? 'PUT' : 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(catForm),
            });
            if (res.ok) {
              setCatSheetOpen(false);
              flash(editingCatId ? 'Updated category' : 'Created notice category');
              await loadCoreData();
              await loadGrantAndReportData();
            }
          }}
          className="space-y-4 text-sm"
        >
          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Category name</label>
            <input
              required
              value={catForm.label}
              onChange={(e) => setCatForm({ ...catForm, label: e.target.value })}
              placeholder="e.g. Examination & Evaluation"
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            />
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={catForm.requires_approval}
              onChange={(e) => setCatForm({ ...catForm, requires_approval: e.target.checked })}
            />
            <span>Require workflow approval before publishing notices in this category</span>
          </label>
          <Button type="submit" variant="primary" className="w-full">
            Save category
          </Button>
        </form>
      </SideSheet>

      {/* Import Notices CSV SideSheet */}
      <SideSheet
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import notices (CSV)"
        subtitle="Download the CSV template, paste rows, and inspect validation error reports."
      >
        <div className="space-y-3 text-xs">
          <a
            href="/api/v1/notice-board/notices/import/template"
            className="text-[#1E3A5F] font-semibold hover:underline inline-block"
          >
            Download notice CSV template →
          </a>
          <textarea
            rows={6}
            value={importCsv}
            onChange={(e) => setImportCsv(e.target.value)}
            className="w-full p-2 font-mono border border-[#D5DBD7] rounded"
          />
          <Button
            variant="primary"
            size="sm"
            onClick={async () => {
              const res = await fetch('/api/v1/notice-board/notices/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ csvContent: importCsv }),
              });
              const b = await res.json();
              if (res.ok) {
                setImportResult(b);
                flash(`Imported ${b.okRows} notice(s) (${b.errorRows} error(s))`);
                await loadCoreData();
              }
            }}
          >
            Run notice import
          </Button>
          {importResult?.errorRows > 0 && (
            <a href={importResult.errorDownloadPath} className="text-[#B42318] font-semibold block">
              Download failed rows CSV →
            </a>
          )}
        </div>
      </SideSheet>

      {/* Worker PDF Preview SideSheet */}
      <SideSheet
        isOpen={Boolean(pdfPreview)}
        onClose={() => setPdfPreview(null)}
        title="Notice board rendered PDF"
        subtitle={pdfPreview ? `Template: ${pdfPreview.templateName} · Job #${pdfPreview.jobId}` : ''}
      >
        {pdfPreview && (
          <div className="space-y-3">
            <Badge variant="success">Worker PDF Rendered ({pdfPreview.byteLength} bytes)</Badge>
            <div
              className="p-3 border border-[#D5DBD7] rounded bg-white text-xs overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: pdfPreview.renderedHtml }}
            />
          </div>
        )}
      </SideSheet>

      {/* Destructive Confirmation Dialogs */}
      <Dialog
        isOpen={Boolean(deleteNoticeId)}
        onClose={() => setDeleteNoticeId(null)}
        title="Delete notice?"
        description="This notice and its recipient read analytics will be permanently removed."
        confirmLabel="Delete notice"
        variant="danger"
        onConfirm={async () => {
          if (!deleteNoticeId) return;
          await fetch(`/api/v1/notice-board/notices/${deleteNoticeId}`, { method: 'DELETE' });
          setDeleteNoticeId(null);
          flash('Deleted notice');
          await loadCoreData();
        }}
      />

      <Dialog
        isOpen={Boolean(deleteCatId)}
        onClose={() => setDeleteCatId(null)}
        title="Delete notice category?"
        description="Categories unused by existing notices are deleted; categories with historical notices are marked inactive."
        confirmLabel="Delete category"
        variant="danger"
        onConfirm={async () => {
          if (!deleteCatId) return;
          await fetch(`/api/v1/notice-board/categories/${deleteCatId}`, { method: 'DELETE' });
          setDeleteCatId(null);
          flash('Removed notice category');
          await loadCoreData();
          await loadGrantAndReportData();
        }}
      />

      <Dialog
        isOpen={Boolean(deleteGrantId)}
        onClose={() => setDeleteGrantId(null)}
        title="Remove user posting access?"
        description="This staff member will no longer be able to post notices in the granted category."
        confirmLabel="Remove user access"
        variant="danger"
        onConfirm={async () => {
          if (!deleteGrantId) return;
          await fetch(`/api/v1/notice-board/grants/${deleteGrantId}`, { method: 'DELETE' });
          setDeleteGrantId(null);
          flash('Removed user category grant');
          await loadGrantAndReportData();
        }}
      />
    </div>
  );
}
