'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, Dialog, EmptyState } from '@campus-erp/ui';
import {
  PeerCsvImportSideSheet,
  PeerPrintedPdfSideSheet,
  QuestionDetailsDrawer,
  PeerTutoringSessionsPanel,
  HelpAndSettingsPanel,
  formatPeerDate,
} from './components/PeerLearningModalsAndPanels';

type PeerAdminTab =
  | 'peer_post'
  | 'new_posts'
  | 'global_questions'
  | 'local_questions'
  | 'help';

export default function PeerLearningAdminPage() {
  const [activeTab, setActiveTab] = useState<PeerAdminTab>('peer_post');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [overview, setOverview] = useState<any>(null);
  const [helpData, setHelpData] = useState<any>(null);
  const [sessions, setSessions] = useState<any[]>([]);

  // Global & Local Questions list state
  const [globalPosts, setGlobalPosts] = useState<any[]>([]);
  const [globalTotal, setGlobalTotal] = useState(0);
  const [globalPage, setGlobalPage] = useState(1);
  const [globalTotalPages, setGlobalTotalPages] = useState(1);

  const [localPosts, setLocalPosts] = useState<any[]>([]);
  const [localTotal, setLocalTotal] = useState(0);
  const [localPage, setLocalPage] = useState(1);
  const [localTotalPages, setLocalTotalPages] = useState(1);

  // Shared filters for Global & Local tables
  const [searchQuery, setSearchQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');
  const [answeredFilter, setAnsweredFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [activeFilter, setActiveFilter] = useState('true');
  const [sortOrder, setSortOrder] = useState('newest');
  const [showCols, setShowCols] = useState(false);
  const [cols, setCols] = useState<Record<string, boolean>>({
    question: true,
    course: true,
    author: true,
    answers: true,
    status: true,
    date: true,
  });

  // New Post Composer ("New Posts" sub-module: Faculty App & Student App)
  const [composerPersona, setComposerPersona] = useState<'faculty' | 'student'>('faculty');
  const [newPostForm, setNewPostForm] = useState({
    title: '',
    body: '',
    scope: 'local' as 'local' | 'global',
    course_id: '',
    attachment_name: '',
  });

  // Drawers & Modals
  const [activePostDetail, setActivePostDetail] = useState<any | null>(null);
  const [editingPost, setEditingPost] = useState<any | null>(null);
  const [postToDelete, setPostToDelete] = useState<any | null>(null);
  const [importTarget, setImportTarget] = useState<'posts' | 'answers' | 'sessions' | null>(null);
  const [templateSheetOpen, setTemplateSheetOpen] = useState(false);
  const [templateForm, setTemplateForm] = useState({
    id: '',
    name: 'Peer Learning Q&A Digest & Tutoring Report Template',
    orientation: 'portrait' as 'portrait' | 'landscape',
    header_html: '',
    body_html: '',
    footer_html: '',
  });
  const [printedDoc, setPrintedDoc] = useState<any | null>(null);

  const fetchJson = useCallback(async (url: string) => {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || body.message || `Request failed (${res.status})`);
    }
    return res.json();
  }, []);

  const apiAction = useCallback(async (url: string, method: string, body?: any, okMsg?: string) => {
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
  }, []);

  const triggerCsvDownload = useCallback((csv: string, filename: string) => {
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
  }, []);

  const buildFilterParams = useCallback(
    (scope: 'global' | 'local', page: number) => {
      const params = new URLSearchParams({
        scope,
        page: String(page),
        limit: '20',
        sort: sortOrder,
        is_active: activeFilter,
      });
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (courseFilter !== 'all') params.set('course_id', courseFilter);
      if (answeredFilter !== 'all') params.set('answered_status', answeredFilter);
      if (roleFilter !== 'all') params.set('author_role', roleFilter);
      return params;
    },
    [sortOrder, activeFilter, searchQuery, courseFilter, answeredFilter, roleFilter]
  );

  const loadOverviewAndHelp = useCallback(async () => {
    const [ov, hp, sess] = await Promise.all([
      fetchJson('/api/v1/peer-learning/overview'),
      fetchJson('/api/v1/peer-learning/help'),
      fetchJson('/api/v1/peer-learning/sessions?limit=25'),
    ]);
    setOverview(ov);
    setHelpData(hp);
    setSessions(sess.data || []);
    if (ov?.templates?.[0]) {
      const t = ov.templates[0];
      setTemplateForm({
        id: String(t.id),
        name: t.name || '',
        orientation: t.orientation === 'landscape' ? 'landscape' : 'portrait',
        header_html: t.layout?.header_html || '',
        body_html: t.body_html || '',
        footer_html: t.layout?.footer_html || '',
      });
    }
  }, [fetchJson]);

  const loadPosts = useCallback(async () => {
    const [globRes, locRes] = await Promise.all([
      fetchJson(`/api/v1/peer-learning/posts?${buildFilterParams('global', globalPage).toString()}`),
      fetchJson(`/api/v1/peer-learning/posts?${buildFilterParams('local', localPage).toString()}`),
    ]);
    setGlobalPosts(globRes.data || []);
    setGlobalTotal(globRes.total || 0);
    setGlobalTotalPages(globRes.totalPages || 1);

    setLocalPosts(locRes.data || []);
    setLocalTotal(locRes.total || 0);
    setLocalTotalPages(locRes.totalPages || 1);
  }, [fetchJson, buildFilterParams, globalPage, localPage]);

  const refreshAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      await Promise.all([loadOverviewAndHelp(), loadPosts()]);
    } catch (err: any) {
      setError(err.message || 'Failed to load Peer learning module');
    } finally {
      setLoading(false);
    }
  }, [loadOverviewAndHelp, loadPosts]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const openPostDetail = async (postId: string) => {
    try {
      const full = await fetchJson(`/api/v1/peer-learning/posts/${postId}`);
      setActivePostDetail(full);
    } catch (err: any) {
      setError(err.message || 'Could not load question details');
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, any> = {
      title: newPostForm.title,
      body: newPostForm.body,
      scope: newPostForm.scope,
      course_id: newPostForm.course_id || null,
    };
    if (newPostForm.attachment_name.trim()) {
      payload.attachments = [
        {
          file_name: newPostForm.attachment_name.trim(),
          mime_type: 'application/pdf',
          size_bytes: 128000,
        },
      ];
    }
    const created = await apiAction(
      '/api/v1/peer-learning/posts',
      'POST',
      payload,
      `Posted ${newPostForm.scope} question`
    );
    setNewPostForm({
      title: '',
      body: '',
      scope: newPostForm.scope,
      course_id: '',
      attachment_name: '',
    });
    await Promise.all([loadOverviewAndHelp(), loadPosts()]);
    setActivePostDetail(created);
  };

  const handleExportPosts = async (scope: 'global' | 'local') => {
    const params = buildFilterParams(scope, 1);
    const res = await fetch(`/api/v1/peer-learning/posts/export?${params.toString()}`, {
      credentials: 'include',
    });
    const csv = await res.text();
    triggerCsvDownload(csv, `peer_${scope}_questions_export.csv`);
  };

  const handlePrint = async (payload: {
    print_type: 'question_thread' | 'digest' | 'sessions_report';
    post_id?: string;
    scope?: 'all' | 'local' | 'global';
  }) => {
    const doc = await apiAction(
      '/api/v1/peer-learning/print',
      'POST',
      payload,
      'Rendered PDF from document template'
    );
    setPrintedDoc(doc);
  };

  const renderQuestionsTable = (
    scope: 'global' | 'local',
    rows: any[],
    total: number,
    page: number,
    totalPages: number,
    onPageChange: (p: number) => void
  ) => (
    <section
      className="rounded-lg border border-[#D5DBD7] bg-white overflow-hidden"
      data-testid={`peer-${scope}-questions-section`}
    >
      <div className="p-4 border-b border-[#D5DBD7] flex flex-wrap items-center justify-between gap-3 bg-[#F4F6F3]/60">
        <div>
          <h2 className="text-base font-bold text-[#22272B]">
            {scope === 'global' ? 'Global Questions' : 'Local Questions'} ({total})
          </h2>
          <p className="text-xs text-[#5D676E]">
            {scope === 'global'
              ? 'Interdisciplinary academic questions visible across the global peer feed.'
              : 'Course-specific and college-scoped questions & verified answers.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setImportTarget('posts')}
          >
            Import CSV
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => handleExportPosts(scope)}
          >
            Export CSV
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => handlePrint({ print_type: 'digest', scope })}
          >
            Print digest PDF
          </Button>
          <div className="relative">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowCols((v) => !v)}
            >
              Columns
            </Button>
            {showCols && (
              <div className="absolute right-0 mt-1 w-44 rounded border border-[#D5DBD7] bg-white shadow-lg p-2 z-20 space-y-1 text-xs">
                {Object.keys(cols).map((k) => (
                  <label
                    key={k}
                    className="flex items-center gap-2 px-1 py-0.5 cursor-pointer capitalize"
                  >
                    <input
                      type="checkbox"
                      checked={cols[k]}
                      onChange={(e) => setCols((p) => ({ ...p, [k]: e.target.checked }))}
                    />
                    <span>{k}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              setNewPostForm((p) => ({ ...p, scope }));
              setActiveTab('new_posts');
            }}
          >
            Post {scope} question
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="p-3 border-b border-[#D5DBD7] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-white">
        <input
          type="search"
          aria-label={`Search ${scope} questions`}
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            onPageChange(1);
          }}
          placeholder="Search question title, body, or author..."
          className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B]"
        />
        <select
          aria-label="Filter by course"
          value={courseFilter}
          onChange={(e) => {
            setCourseFilter(e.target.value);
            onPageChange(1);
          }}
          className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B] bg-white"
        >
          <option value="all">All courses</option>
          {(overview?.lookups?.courses || []).map((c: any) => (
            <option key={c.id} value={c.id}>
              {c.code} — {c.title}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by answer state"
          value={answeredFilter}
          onChange={(e) => {
            setAnsweredFilter(e.target.value);
            onPageChange(1);
          }}
          className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B] bg-white"
        >
          <option value="all">All answer states</option>
          <option value="unanswered">Unanswered</option>
          <option value="answered">Has answers</option>
          <option value="accepted">Resolved (accepted solution)</option>
        </select>
        <select
          aria-label="Filter by author role"
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            onPageChange(1);
          }}
          className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B] bg-white"
        >
          <option value="all">Faculty & student authors</option>
          <option value="faculty">Faculty posts</option>
          <option value="student">Student posts</option>
        </select>
        <select
          aria-label="Sort questions"
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value)}
          className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B] bg-white"
        >
          <option value="newest">Newest first</option>
          <option value="most_answers">Most answered</option>
          <option value="unanswered_first">Unanswered first</option>
          <option value="title">Title (A–Z)</option>
        </select>
      </div>

      {rows.length === 0 ? (
        <div className="p-6">
          <EmptyState
            title={`No ${scope} questions found`}
            description="Post a new question or clear active filters to view peer discussions."
            actionLabel={`Post ${scope} question`}
            onAction={() => {
              setNewPostForm((p) => ({ ...p, scope }));
              setActiveTab('new_posts');
            }}
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px] leading-[18px]">
            <thead>
              <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[#5D676E] font-semibold">
                {cols.question && <th className="py-2.5 px-4">Question</th>}
                {cols.course && <th className="py-2.5 px-4">Course</th>}
                {cols.author && <th className="py-2.5 px-4">Asked by</th>}
                {cols.answers && <th className="py-2.5 px-4">Answers & upvotes</th>}
                {cols.status && <th className="py-2.5 px-4">Resolution</th>}
                {cols.date && <th className="py-2.5 px-4">Date</th>}
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {rows.map((post: any) => (
                <tr key={post.id} className="hover:bg-[#F4F6F3]/50">
                  {cols.question && (
                    <td className="py-3 px-4 max-w-md">
                      <button
                        type="button"
                        onClick={() => openPostDetail(post.id)}
                        className="font-semibold text-[#1E3A5F] hover:underline text-left"
                      >
                        {post.title}
                      </button>
                      <div className="text-xs text-[#5D676E] line-clamp-1 mt-0.5">{post.body}</div>
                    </td>
                  )}
                  {cols.course && (
                    <td className="py-3 px-4 text-[#5D676E]">
                      {post.course_code ? `${post.course_code} — ${post.course_title}` : 'General'}
                    </td>
                  )}
                  {cols.author && (
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#22272B]">{post.author_name}</div>
                      <Badge variant={post.author_role === 'faculty' ? 'success' : 'neutral'}>
                        {post.author_role}
                      </Badge>
                    </td>
                  )}
                  {cols.answers && (
                    <td className="py-3 px-4">
                      <span className="font-semibold text-[#22272B]">{post.answers_count || 0}</span>{' '}
                      <span className="text-xs text-[#5D676E]">
                        answers ({post.total_upvotes || 0} ▲)
                      </span>
                    </td>
                  )}
                  {cols.status && (
                    <td className="py-3 px-4">
                      {!post.is_active ? (
                        <Badge variant="danger">Closed</Badge>
                      ) : post.has_accepted_answer ? (
                        <Badge variant="success">Solved</Badge>
                      ) : (post.answers_count || 0) > 0 ? (
                        <Badge variant="info">In discussion</Badge>
                      ) : (
                        <Badge variant="attention">Needs answer</Badge>
                      )}
                    </td>
                  )}
                  {cols.date && (
                    <td className="py-3 px-4 text-[#5D676E]">{formatPeerDate(post.created_at)}</td>
                  )}
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      <Button
                        type="button"
                        variant="quiet"
                        size="sm"
                        onClick={() => openPostDetail(post.id)}
                      >
                        View & answer
                      </Button>
                      <Button
                        type="button"
                        variant="quiet"
                        size="sm"
                        onClick={() =>
                          setEditingPost({
                            id: post.id,
                            title: post.title,
                            body: post.body,
                            scope: post.scope,
                            course_id: post.course_id || '',
                            is_active: post.is_active,
                          })
                        }
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="quiet"
                        size="sm"
                        className="text-[#B42318]"
                        onClick={() => setPostToDelete(post)}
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

      {totalPages > 1 && (
        <div className="px-4 py-3 border-t border-[#D5DBD7] flex items-center justify-between text-xs text-[#5D676E]">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              Previous
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </section>
  );

  const kpis = overview?.kpis || {};

  return (
    <div className="space-y-6">
      <PageHeader
        title="Peer learning"
        purpose="Collaborate on local course questions and global academic discussions, accept verified answers, and run student-led peer tutoring sessions."
        breadcrumbs={[
          { label: 'Academics & Learning', href: '/dashboard' },
          { label: 'Peer learning' },
        ]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/my-peer-posts"
              className="inline-flex items-center justify-center rounded border border-[#D5DBD7] bg-white px-3 py-2 text-xs font-medium text-[#22272B] hover:bg-[#F4F6F3]"
            >
              Staff My Posts
            </a>
            <a
              href="/student-peer-learning"
              className="inline-flex items-center justify-center rounded border border-[#D5DBD7] bg-white px-3 py-2 text-xs font-medium text-[#22272B] hover:bg-[#F4F6F3]"
            >
              Student App View
            </a>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => handlePrint({ print_type: 'digest', scope: 'all' })}
            >
              Print Q&A digest
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => setActiveTab('new_posts')}
            >
              Post question
            </Button>
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-[#F7BCB6] bg-[#FCE9E7] px-4 py-3 text-sm text-[#B42318] flex items-center justify-between"
        >
          <span>{error}</span>
          <Button type="button" variant="secondary" size="sm" onClick={refreshAll}>
            Retry
          </Button>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="rounded-lg border border-[#B7DFC9] bg-[#E5F3EB] px-4 py-3 text-sm text-[#1F7A4D] flex items-center justify-between"
        >
          <span>{successMsg}</span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-xs underline focus:outline-none"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 5 Admin Sub-module Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Peer learning sections"
        className="flex flex-wrap gap-1 border-b border-[#D5DBD7]"
      >
        {(
          [
            { id: 'peer_post', label: 'Peer Post' },
            { id: 'new_posts', label: 'New Posts' },
            { id: 'global_questions', label: 'Global Questions' },
            { id: 'local_questions', label: 'Local Questions' },
            { id: 'help', label: 'Help' },
          ] as { id: PeerAdminTab; label: string }[]
        ).map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
                selected
                  ? 'border-[#E3A21A] text-[#1E3A5F] bg-white rounded-t'
                  : 'border-transparent text-[#5D676E] hover:text-[#22272B]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading && !overview ? (
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-10 text-center text-sm text-[#5D676E]">
          Loading Peer learning overview, questions, answers, and tutoring sessions...
        </div>
      ) : (
        <>
          {/* ===================== TAB 1: PEER POST (MODULE OVERVIEW & FEED) ===================== */}
          {activeTab === 'peer_post' && (
            <div className="space-y-6" data-testid="peer-post-overview-tab">
              {/* Module Overview KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-4">
                  <div className="text-xs font-medium text-[#5D676E]">Active peer questions</div>
                  <div className="mt-1 text-2xl font-bold text-[#22272B]">
                    {kpis.active_posts ?? 0}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge variant="info">{kpis.local_posts ?? 0} local</Badge>
                    <Badge variant="attention">{kpis.global_posts ?? 0} global</Badge>
                  </div>
                </div>

                <div className="rounded-lg border border-[#D5DBD7] bg-white p-4">
                  <div className="text-xs font-medium text-[#5D676E]">Answers & solutions</div>
                  <div className="mt-1 text-2xl font-bold text-[#1F7A4D]">
                    {kpis.total_answers ?? 0}{' '}
                    <span className="text-sm font-normal text-[#5D676E]">answers</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge variant="success">{kpis.accepted_answers ?? 0} accepted</Badge>
                    <Badge variant="neutral">{kpis.total_upvotes ?? 0} upvotes</Badge>
                  </div>
                </div>

                <div className="rounded-lg border border-[#D5DBD7] bg-white p-4">
                  <div className="text-xs font-medium text-[#5D676E]">Unanswered queue</div>
                  <div className="mt-1 text-2xl font-bold text-[#B42318]">
                    {kpis.unanswered_posts ?? 0}
                  </div>
                  <div className="mt-2 text-xs text-[#5D676E]">
                    Resolved questions: <strong>{kpis.resolved_posts ?? 0}</strong>
                  </div>
                </div>

                <div className="rounded-lg border border-[#D5DBD7] bg-white p-4">
                  <div className="text-xs font-medium text-[#5D676E]">Peer tutoring sessions</div>
                  <div className="mt-1 text-2xl font-bold text-[#1E3A5F]">
                    {kpis.approved_sessions ?? 0}{' '}
                    <span className="text-sm font-normal text-[#5D676E]">
                      / {kpis.total_sessions ?? 0} approved
                    </span>
                  </div>
                  <div className="mt-2 text-xs text-[#5D676E]">
                    {kpis.total_attendees ?? 0} attendees • ★ {kpis.avg_session_rating ?? '0'}
                  </div>
                </div>
              </div>

              {/* Global & Local Quick Feed Cards (View Global Posts + View Question Details + Post Answers) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-bold text-[#22272B]">
                        Global posts feed ({globalTotal})
                      </h2>
                      <p className="text-xs text-[#5D676E]">
                        Open global questions for Faculty App and Student App.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="quiet"
                      size="sm"
                      onClick={() => setActiveTab('global_questions')}
                    >
                      All Global Questions →
                    </Button>
                  </div>

                  {globalPosts.length === 0 ? (
                    <p className="text-xs text-[#5D676E]">No global questions posted yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {globalPosts.slice(0, 4).map((gp: any) => (
                        <div
                          key={gp.id}
                          className="rounded border border-[#D5DBD7] p-3 hover:border-[#1E3A5F] transition-colors space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => openPostDetail(gp.id)}
                              className="text-sm font-bold text-[#1E3A5F] hover:underline text-left"
                            >
                              {gp.title}
                            </button>
                            <Badge variant={gp.has_accepted_answer ? 'success' : 'attention'}>
                              {gp.answers_count || 0} answers
                            </Badge>
                          </div>
                          <p className="text-xs text-[#5D676E] line-clamp-2">{gp.body}</p>
                          <div className="flex items-center justify-between text-[11px] text-[#5D676E]">
                            <span>
                              {gp.author_name} ({gp.author_role})
                            </span>
                            <Button
                              type="button"
                              variant="quiet"
                              size="sm"
                              onClick={() => openPostDetail(gp.id)}
                            >
                              View details & answer
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-bold text-[#22272B]">
                        Local college questions ({localTotal})
                      </h2>
                      <p className="text-xs text-[#5D676E]">
                        Course-scoped discussions across your college departments.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="quiet"
                      size="sm"
                      onClick={() => setActiveTab('local_questions')}
                    >
                      All Local Questions →
                    </Button>
                  </div>

                  {localPosts.length === 0 ? (
                    <p className="text-xs text-[#5D676E]">No local course questions posted yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {localPosts.slice(0, 4).map((lp: any) => (
                        <div
                          key={lp.id}
                          className="rounded border border-[#D5DBD7] p-3 hover:border-[#1E3A5F] transition-colors space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => openPostDetail(lp.id)}
                              className="text-sm font-bold text-[#1E3A5F] hover:underline text-left"
                            >
                              {lp.title}
                            </button>
                            <Badge variant={lp.has_accepted_answer ? 'success' : 'info'}>
                              {lp.answers_count || 0} answers
                            </Badge>
                          </div>
                          <p className="text-xs text-[#5D676E] line-clamp-2">{lp.body}</p>
                          <div className="flex items-center justify-between text-[11px] text-[#5D676E]">
                            <span>
                              {lp.author_name} ({lp.author_role}){' '}
                              {lp.course_code ? `• ${lp.course_code}` : ''}
                            </span>
                            <Button
                              type="button"
                              variant="quiet"
                              size="sm"
                              onClick={() => openPostDetail(lp.id)}
                            >
                              View details & answer
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Student-Led Peer Tutoring Sessions */}
              <PeerTutoringSessionsPanel
                sessions={sessions}
                students={overview?.lookups?.students || []}
                offerings={overview?.lookups?.offerings || []}
                canApprove
                onCreateSession={async (payload) => {
                  await apiAction(
                    '/api/v1/peer-learning/sessions',
                    'POST',
                    payload,
                    'Scheduled peer tutoring session'
                  );
                  await loadOverviewAndHelp();
                }}
                onApproveSession={async (id, decision) => {
                  await apiAction(
                    `/api/v1/peer-learning/sessions/${id}/approve`,
                    'POST',
                    { decision },
                    'Approved peer tutoring session via workflow'
                  );
                  await loadOverviewAndHelp();
                }}
                onRegisterAttendee={async (payload) => {
                  await apiAction(
                    '/api/v1/peer-learning/attendees',
                    'POST',
                    payload,
                    'Recorded attendee & session rating'
                  );
                  await loadOverviewAndHelp();
                }}
                onDeleteSession={async (id) => {
                  await apiAction(
                    `/api/v1/peer-learning/sessions/${id}`,
                    'DELETE',
                    undefined,
                    'Removed peer tutoring session'
                  );
                  await loadOverviewAndHelp();
                }}
                onExportSessions={async () => {
                  const res = await fetch('/api/v1/peer-learning/sessions/export', {
                    credentials: 'include',
                  });
                  const csv = await res.text();
                  triggerCsvDownload(csv, 'peer_sessions_export.csv');
                }}
                onOpenImportSessions={() => setImportTarget('sessions')}
                onPrintSessionsReport={() => handlePrint({ print_type: 'sessions_report' })}
              />
            </div>
          )}

          {/* ===================== TAB 2: NEW POSTS (FACULTY APP & STUDENT APP) ===================== */}
          {activeTab === 'new_posts' && (
            <section
              className="max-w-3xl rounded-lg border border-[#D5DBD7] bg-white p-6 space-y-5"
              data-testid="peer-new-posts-tab"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#22272B]">
                    Post a new peer question ({composerPersona === 'faculty' ? 'Faculty App' : 'Student App'})
                  </h2>
                  <p className="text-xs text-[#5D676E]">
                    Ask a course-scoped local question or open a global academic question with optional study material attachments.
                  </p>
                </div>
                <div className="inline-flex rounded border border-[#D5DBD7] bg-[#F4F6F3] p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setComposerPersona('faculty')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded ${
                      composerPersona === 'faculty' ? 'bg-[#1E3A5F] text-white' : 'text-[#22272B]'
                    }`}
                  >
                    Post Question (Faculty App)
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposerPersona('student')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded ${
                      composerPersona === 'student' ? 'bg-[#1E3A5F] text-white' : 'text-[#22272B]'
                    }`}
                  >
                    Post Question (Student App)
                  </button>
                </div>
              </div>

              <form onSubmit={handleCreatePost} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      className="block text-xs font-semibold text-[#22272B] mb-1"
                      htmlFor="new-post-scope"
                    >
                      Question scope *
                    </label>
                    <select
                      id="new-post-scope"
                      value={newPostForm.scope}
                      onChange={(e) =>
                        setNewPostForm((p) => ({
                          ...p,
                          scope: e.target.value as 'local' | 'global',
                        }))
                      }
                      className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
                    >
                      <option value="local">Local (college & course community)</option>
                      <option value="global">Global (open interdisciplinary feed)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      className="block text-xs font-semibold text-[#22272B] mb-1"
                      htmlFor="new-post-course"
                    >
                      Linked academic course (optional)
                    </label>
                    <select
                      id="new-post-course"
                      value={newPostForm.course_id}
                      onChange={(e) => setNewPostForm((p) => ({ ...p, course_id: e.target.value }))}
                      className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
                    >
                      <option value="">General / cross-course question</option>
                      {(overview?.lookups?.courses || []).map((c: any) => (
                        <option key={c.id} value={c.id}>
                          {c.code} — {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    className="block text-xs font-semibold text-[#22272B] mb-1"
                    htmlFor="new-post-title"
                  >
                    Question title *
                  </label>
                  <input
                    id="new-post-title"
                    type="text"
                    required
                    value={newPostForm.title}
                    onChange={(e) => setNewPostForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="e.g. How do we derive amortized O(1) insertion for dynamic hash tables?"
                    className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label
                    className="block text-xs font-semibold text-[#22272B] mb-1"
                    htmlFor="new-post-body"
                  >
                    Question details & context *
                  </label>
                  <textarea
                    id="new-post-body"
                    rows={5}
                    required
                    value={newPostForm.body}
                    onChange={(e) => setNewPostForm((p) => ({ ...p, body: e.target.value }))}
                    placeholder="Share your working steps, assumptions, or problem statement..."
                    className="w-full rounded border border-[#D5DBD7] p-3 text-sm"
                  />
                </div>

                <div>
                  <label
                    className="block text-xs font-semibold text-[#22272B] mb-1"
                    htmlFor="new-post-att"
                  >
                    Attachment file name (optional PDF or diagram note)
                  </label>
                  <input
                    id="new-post-att"
                    type="text"
                    value={newPostForm.attachment_name}
                    onChange={(e) =>
                      setNewPostForm((p) => ({ ...p, attachment_name: e.target.value }))
                    }
                    placeholder="e.g. derivation_notes.pdf"
                    className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setActiveTab('peer_post')}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary">
                    Publish question
                  </Button>
                </div>
              </form>
            </section>
          )}

          {/* ===================== TAB 3: GLOBAL QUESTIONS ===================== */}
          {activeTab === 'global_questions' &&
            renderQuestionsTable(
              'global',
              globalPosts,
              globalTotal,
              globalPage,
              globalTotalPages,
              setGlobalPage
            )}

          {/* ===================== TAB 4: LOCAL QUESTIONS ===================== */}
          {activeTab === 'local_questions' &&
            renderQuestionsTable(
              'local',
              localPosts,
              localTotal,
              localPage,
              localTotalPages,
              setLocalPage
            )}

          {/* ===================== TAB 5: HELP & SETTINGS ===================== */}
          {activeTab === 'help' && (
            <HelpAndSettingsPanel
              helpData={helpData}
              settings={overview?.settings}
              canConfigure
              onSaveSettings={async (payload) => {
                await apiAction(
                  '/api/v1/peer-learning/settings',
                  'PUT',
                  payload,
                  'Saved peer learning settings'
                );
                await loadOverviewAndHelp();
              }}
              onOpenTemplateEditor={() => setTemplateSheetOpen(true)}
            />
          )}
        </>
      )}

      {/* View Question Details & Post Answers Drawer */}
      <QuestionDetailsDrawer
        post={activePostDetail}
        onClose={() => setActivePostDetail(null)}
        onPostAnswer={async (postId, body) => {
          await apiAction(
            `/api/v1/peer-learning/posts/${postId}/answers`,
            'POST',
            { body },
            'Posted peer answer'
          );
          await openPostDetail(postId);
          await Promise.all([loadOverviewAndHelp(), loadPosts()]);
        }}
        onUpvoteAnswer={async (answerId) => {
          await apiAction(
            `/api/v1/peer-learning/answers/${answerId}/upvote`,
            'POST',
            {},
            'Upvoted answer'
          );
          if (activePostDetail?.id) await openPostDetail(activePostDetail.id);
          await Promise.all([loadOverviewAndHelp(), loadPosts()]);
        }}
        onAcceptAnswer={async (answerId) => {
          await apiAction(
            `/api/v1/peer-learning/answers/${answerId}/accept`,
            'POST',
            {},
            'Accepted verified answer and awarded activity points'
          );
          if (activePostDetail?.id) await openPostDetail(activePostDetail.id);
          await Promise.all([loadOverviewAndHelp(), loadPosts()]);
        }}
        onUpdateAnswer={async (answerId, body) => {
          await apiAction(
            `/api/v1/peer-learning/answers/${answerId}`,
            'PUT',
            { body },
            'Updated answer'
          );
          if (activePostDetail?.id) await openPostDetail(activePostDetail.id);
        }}
        onDeleteAnswer={async (answerId) => {
          await apiAction(
            `/api/v1/peer-learning/answers/${answerId}`,
            'DELETE',
            undefined,
            'Deleted answer'
          );
          if (activePostDetail?.id) await openPostDetail(activePostDetail.id);
          await Promise.all([loadOverviewAndHelp(), loadPosts()]);
        }}
        onPrintThread={async (postId) => {
          await handlePrint({ print_type: 'question_thread', post_id: postId });
        }}
      />

      {/* Edit Question SideSheet */}
      <SideSheet
        isOpen={Boolean(editingPost)}
        onClose={() => setEditingPost(null)}
        title="Edit peer question"
      >
        {editingPost && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiAction(
                `/api/v1/peer-learning/posts/${editingPost.id}`,
                'PUT',
                {
                  title: editingPost.title,
                  body: editingPost.body,
                  scope: editingPost.scope,
                  course_id: editingPost.course_id || null,
                  is_active: editingPost.is_active,
                },
                'Updated peer question'
              );
              setEditingPost(null);
              await Promise.all([loadOverviewAndHelp(), loadPosts()]);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">Question title *</label>
              <input
                type="text"
                required
                value={editingPost.title}
                onChange={(e) => setEditingPost((p: any) => ({ ...p, title: e.target.value }))}
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Details *</label>
              <textarea
                rows={4}
                required
                value={editingPost.body}
                onChange={(e) => setEditingPost((p: any) => ({ ...p, body: e.target.value }))}
                className="w-full rounded border border-[#D5DBD7] p-3 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Scope</label>
                <select
                  value={editingPost.scope}
                  onChange={(e) => setEditingPost((p: any) => ({ ...p, scope: e.target.value }))}
                  className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
                >
                  <option value="local">Local</option>
                  <option value="global">Global</option>
                </select>
              </div>
              <label className="flex items-center gap-2 pt-5 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingPost.is_active}
                  onChange={(e) =>
                    setEditingPost((p: any) => ({ ...p, is_active: e.target.checked }))
                  }
                />
                <span>Open for answers</span>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditingPost(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save changes
              </Button>
            </div>
          </form>
        )}
      </SideSheet>

      {/* Editable Document Template Designer */}
      <SideSheet
        isOpen={templateSheetOpen}
        onClose={() => setTemplateSheetOpen(false)}
        title="Edit Peer Learning PDF template"
        subtitle="Customize header, body, and footer merge fields for Q&A threads and tutoring digests."
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiAction(
              '/api/v1/peer-learning/templates',
              'POST',
              {
                id: templateForm.id || undefined,
                name: templateForm.name,
                orientation: templateForm.orientation,
                header_html: templateForm.header_html,
                body_html: templateForm.body_html,
                footer_html: templateForm.footer_html,
                is_default: true,
              },
              'Saved editable PDF template'
            );
            setTemplateSheetOpen(false);
            await loadOverviewAndHelp();
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Template name</label>
            <input
              type="text"
              required
              value={templateForm.name}
              onChange={(e) => setTemplateForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Body HTML</label>
            <textarea
              rows={5}
              value={templateForm.body_html}
              onChange={(e) => setTemplateForm((p) => ({ ...p, body_html: e.target.value }))}
              className="w-full rounded border border-[#D5DBD7] p-2 font-mono text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setTemplateSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save template
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* CSV Import SideSheets */}
      {importTarget === 'posts' && (
        <PeerCsvImportSideSheet
          isOpen
          onClose={() => setImportTarget(null)}
          title="Import peer questions"
          templateEndpoint="/api/v1/peer-learning/posts/import/template"
          importEndpoint="/api/v1/peer-learning/posts/import"
          sampleHint="Columns: title, body, scope (local|global), course_code, is_active"
          onImported={refreshAll}
          triggerCsvDownload={triggerCsvDownload}
        />
      )}
      {importTarget === 'sessions' && (
        <PeerCsvImportSideSheet
          isOpen
          onClose={() => setImportTarget(null)}
          title="Import peer tutoring sessions"
          templateEndpoint="/api/v1/peer-learning/sessions/import/template"
          importEndpoint="/api/v1/peer-learning/sessions/import"
          sampleHint="Columns: tutor_admission_no, topic, held_at, offering_id"
          onImported={loadOverviewAndHelp}
          triggerCsvDownload={triggerCsvDownload}
        />
      )}

      {/* Delete Question Dialog */}
      <Dialog
        isOpen={Boolean(postToDelete)}
        onClose={() => setPostToDelete(null)}
        title="Delete peer question"
        description={
          postToDelete
            ? `Permanently delete "${postToDelete.title}" and all answers attached to it?`
            : ''
        }
        confirmLabel="Delete question"
        variant="danger"
        onConfirm={async () => {
          if (!postToDelete) return;
          await apiAction(
            `/api/v1/peer-learning/posts/${postToDelete.id}`,
            'DELETE',
            undefined,
            'Deleted peer question'
          );
          setPostToDelete(null);
          await Promise.all([loadOverviewAndHelp(), loadPosts()]);
        }}
      />

      <PeerPrintedPdfSideSheet doc={printedDoc} onClose={() => setPrintedDoc(null)} />
    </div>
  );
}
