'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, Dialog } from '@campus-erp/ui';

type FacultyMobileTab = 'feed' | 'post' | 'categories';

export default function FacultyAppNoticeBoardPhonePage() {
  const [tab, setTab] = useState<FacultyMobileTab>('feed');
  const [overview, setOverview] = useState<any>(null);
  const [audienceOpts, setAudienceOpts] = useState<any>({ postableCategories: [], sections: [], subgroups: [], users: [] });
  const [notices, setNotices] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [grants, setGrants] = useState<any[]>([]);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // View / Edit Notice / Edit Assignee / Delete
  const [viewingNotice, setViewingNotice] = useState<any | null>(null);
  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);
  const [postForm, setPostForm] = useState({
    category_id: '',
    title: '',
    body: '',
    section_id: '',
    subgroup_id: '',
  });
  const [assigneeSheetNotice, setAssigneeSheetNotice] = useState<any | null>(null);
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [deleteNoticeId, setDeleteNoticeId] = useState<string | null>(null);

  // Category & Grant Access (Faculty App)
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catRequiresApproval, setCatRequiresApproval] = useState(false);
  const [grantUserId, setGrantUserId] = useState('');
  const [grantCatId, setGrantCatId] = useState('*');

  const flash = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const loadFacultyMobile = useCallback(async () => {
    const qs = new URLSearchParams({ limit: '30' });
    if (search.trim()) qs.set('search', search.trim());
    if (categoryFilter !== 'all') qs.set('category_id', categoryFilter);

    const [ovRes, optRes, nRes, catRes, grRes] = await Promise.all([
      fetch('/api/v1/notice-board/overview'),
      fetch('/api/v1/notice-board/audience-options'),
      fetch(`/api/v1/notice-board/notices?${qs.toString()}`),
      fetch('/api/v1/notice-board/categories'),
      fetch('/api/v1/notice-board/grants').catch(() => null),
    ]);

    if (ovRes.ok) setOverview(await ovRes.json());
    if (optRes.ok) {
      const opts = await optRes.json();
      setAudienceOpts(opts);
      if (!postForm.category_id && opts.postableCategories?.[0]?.id) {
        setPostForm((prev) => ({ ...prev, category_id: String(opts.postableCategories[0].id) }));
      }
    }
    if (nRes.ok) setNotices((await nRes.json()).data || []);
    if (catRes.ok) setCategories((await catRes.json()).data || []);
    if (grRes && grRes.ok) setGrants((await grRes.json()).data || []);
  }, [search, categoryFilter, postForm.category_id]);

  useEffect(() => {
    loadFacultyMobile();
  }, [loadFacultyMobile]);

  const handleSubmitNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    const audience: Record<string, any> = {};
    if (postForm.section_id) audience.section_ids = [Number(postForm.section_id)];
    if (postForm.subgroup_id) audience.subgroup_ids = [Number(postForm.subgroup_id)];
    if (!postForm.section_id && !postForm.subgroup_id) audience.all = true;

    const url = editingNoticeId
      ? `/api/v1/notice-board/notices/${editingNoticeId}`
      : '/api/v1/notice-board/notices';
    const res = await fetch(url, {
      method: editingNoticeId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category_id: postForm.category_id,
        title: postForm.title,
        body: postForm.body,
        audience,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body?.message || 'Unable to save notice');
      return;
    }
    setEditingNoticeId(null);
    setPostForm((prev) => ({ ...prev, title: '', body: '' }));
    setTab('feed');
    flash(editingNoticeId ? 'Updated notice details' : 'Posted notice');
    await loadFacultyMobile();
  };

  return (
    <div className="max-w-xl mx-auto space-y-4" data-testid="faculty-app-notice-board-page">
      <PageHeader
        title="Notice board (faculty mobile)"
        purpose="Post notices to sections or practical subgroups, manage granted categories, edit assignees and track read analytics."
        breadcrumbs={[{ label: 'Faculty App' }, { label: 'Notice board' }]}
      />

      {error && (
        <div role="alert" className="p-2.5 rounded border border-[#B42318] bg-[#FCE9E7] text-[#B42318] text-xs">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="p-2.5 rounded border border-[#1F7A4D] bg-[#E5F3EB] text-[#1F7A4D] text-xs">
          {successMsg}
        </div>
      )}

      {/* Mobile Overview 2x2 */}
      <div className="grid grid-cols-2 gap-2.5" data-testid="faculty-notice-overview">
        <div className="p-3 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-[11px] text-[#5D676E]">Published notices</div>
          <div className="text-lg font-bold text-[#1F7A4D]">{overview?.metrics?.published_notices ?? 0}</div>
        </div>
        <div className="p-3 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-[11px] text-[#5D676E]">Granted categories</div>
          <div className="text-lg font-bold text-[#1E3A5F]">{overview?.capabilities?.canPostInCount ?? 0}</div>
        </div>
      </div>

      {/* Mobile Segmented Tabs */}
      <div role="tablist" className="grid grid-cols-3 gap-1 bg-white p-1 rounded-md border border-[#D5DBD7] text-xs">
        <button
          role="tab"
          aria-selected={tab === 'feed'}
          onClick={() => setTab('feed')}
          className={`py-2 rounded font-medium ${tab === 'feed' ? 'bg-[#23362F] text-white' : 'text-[#5D676E]'}`}
        >
          Notices feed
        </button>
        <button
          role="tab"
          aria-selected={tab === 'post'}
          onClick={() => setTab('post')}
          className={`py-2 rounded font-medium ${tab === 'post' ? 'bg-[#23362F] text-white' : 'text-[#5D676E]'}`}
        >
          {editingNoticeId ? 'Edit notice' : 'Post notice'}
        </button>
        <button
          role="tab"
          aria-selected={tab === 'categories'}
          onClick={() => setTab('categories')}
          className={`py-2 rounded font-medium ${tab === 'categories' ? 'bg-[#23362F] text-white' : 'text-[#5D676E]'}`}
        >
          Categories & access
        </button>
      </div>

      {tab === 'feed' && (
        <section className="space-y-3" data-testid="faculty-notice-feed-section">
          <div className="p-3 bg-white rounded-md border border-[#D5DBD7] grid grid-cols-2 gap-2 text-xs">
            <input
              type="search"
              placeholder="Search notices..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="px-2.5 py-2 border border-[#D5DBD7] rounded"
            />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="all">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          {notices.map((n) => (
            <article key={n.id} className="p-3.5 bg-white rounded-md border border-[#D5DBD7] space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <Badge variant="info">{n.category_label}</Badge>
                <Badge variant={n.status === 'published' ? 'success' : 'attention'}>{n.status}</Badge>
              </div>
              <div className="font-bold text-sm text-[#22272B]">{n.title}</div>
              <div className="text-[#5D676E] line-clamp-2">{n.body}</div>
              <div className="pt-2 border-t border-[#D5DBD7] flex flex-wrap items-center justify-between gap-1">
                <span className="text-[#5D676E]">
                  Reads: {n.read_count}/{n.recipient_count}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={async () => {
                      const r = await fetch(`/api/v1/notice-board/notices/${n.id}/read`, { method: 'POST' });
                      if (r.ok) setViewingNotice(await r.json());
                    }}
                  >
                    View
                  </Button>
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={() => {
                      setEditingNoticeId(String(n.id));
                      setPostForm({
                        category_id: n.category_id ? String(n.category_id) : '',
                        title: n.title || '',
                        body: n.body || '',
                        section_id: '',
                        subgroup_id: '',
                      });
                      setTab('post');
                    }}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={async () => {
                      setAssigneeSheetNotice(n);
                      const r = await fetch(`/api/v1/notice-board/notices/${n.id}/assignees`);
                      if (r.ok) {
                        const b = await r.json();
                        setAssigneeIds((b.data || []).map((x: any) => String(x.user_id)));
                      }
                    }}
                  >
                    Edit assignee
                  </Button>
                  <Button variant="quiet" size="sm" onClick={() => setDeleteNoticeId(String(n.id))}>
                    Delete
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      {tab === 'post' && (
        <form onSubmit={handleSubmitNotice} className="p-4 bg-white rounded-md border border-[#D5DBD7] space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-[#5D676E] mb-1">Category</label>
            <select
              required
              value={postForm.category_id}
              onChange={(e) => setPostForm({ ...postForm, category_id: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="">Select granted category...</option>
              {(audienceOpts.postableCategories || []).map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#5D676E] mb-1">Notice title</label>
            <input
              required
              value={postForm.title}
              onChange={(e) => setPostForm({ ...postForm, title: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#5D676E] mb-1">Details</label>
            <textarea
              rows={3}
              value={postForm.body}
              onChange={(e) => setPostForm({ ...postForm, body: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold text-[#5D676E] mb-1">Section (optional)</label>
              <select
                value={postForm.section_id}
                onChange={(e) => setPostForm({ ...postForm, section_id: e.target.value })}
                className="w-full px-2.5 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="">All campus</option>
                {(audienceOpts.sections || []).map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#5D676E] mb-1">Practical subgroup</label>
              <select
                value={postForm.subgroup_id}
                onChange={(e) => setPostForm({ ...postForm, subgroup_id: e.target.value })}
                className="w-full px-2.5 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="">Optional batch...</option>
                {(audienceOpts.subgroups || []).map((sg: any) => (
                  <option key={sg.id} value={sg.id}>
                    {sg.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Button type="submit" variant="primary" size="sm" className="w-full">
            {editingNoticeId ? 'Save notice changes' : 'Publish notice'}
          </Button>
        </form>
      )}

      {tab === 'categories' && (
        <section className="space-y-4 text-xs" data-testid="faculty-categories-access-section">
          {/* Category Add / Edit & Delete */}
          <div className="p-4 bg-white rounded-md border border-[#D5DBD7] space-y-3">
            <div className="font-bold text-sm text-[#22272B]">Categories</div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!catName.trim()) return;
                const url = editingCatId
                  ? `/api/v1/notice-board/categories/${editingCatId}`
                  : '/api/v1/notice-board/categories';
                const res = await fetch(url, {
                  method: editingCatId ? 'PUT' : 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ label: catName, requires_approval: catRequiresApproval }),
                });
                if (res.ok) {
                  setCatName('');
                  setEditingCatId(null);
                  flash('Saved category');
                  await loadFacultyMobile();
                } else {
                  setError('Requires settings.configure permission');
                }
              }}
              className="space-y-2"
            >
              <input
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="New category label..."
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
              />
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={catRequiresApproval}
                  onChange={(e) => setCatRequiresApproval(e.target.checked)}
                />
                <span>Requires approval</span>
              </label>
              <Button type="submit" variant="secondary" size="sm">
                {editingCatId ? 'Update category' : '+ Add category'}
              </Button>
            </form>

            <div className="divide-y divide-[#D5DBD7]">
              {categories.map((c) => (
                <div key={c.id} className="py-2 flex items-center justify-between">
                  <span>{c.label}</span>
                  <div className="space-x-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCatId(String(c.id));
                        setCatName(c.label);
                        setCatRequiresApproval(Boolean(c.requires_approval));
                      }}
                      className="text-[#1E3A5F] hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/v1/notice-board/categories/${c.id}`, { method: 'DELETE' });
                        await loadFacultyMobile();
                      }}
                      className="text-[#B42318] hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Grant Access & Users */}
          <div className="p-4 bg-white rounded-md border border-[#D5DBD7] space-y-3">
            <div className="font-bold text-sm text-[#22272B]">Grant access & users</div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!grantUserId) return;
                const res = await fetch('/api/v1/notice-board/grants', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ user_id: grantUserId, category_id: grantCatId, can_add: true }),
                });
                if (res.ok) {
                  flash('Granted category access');
                  await loadFacultyMobile();
                }
              }}
              className="grid grid-cols-2 gap-2"
            >
              <select
                value={grantUserId}
                onChange={(e) => setGrantUserId(e.target.value)}
                className="px-2 py-1.5 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="">Select user...</option>
                {(audienceOpts.users || []).map((u: any) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </select>
              <select
                value={grantCatId}
                onChange={(e) => setGrantCatId(e.target.value)}
                className="px-2 py-1.5 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="*">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="primary" size="sm" className="col-span-2">
                Grant access
              </Button>
            </form>

            {grants.map((g) => (
              <div key={g.id} className="flex justify-between py-1 border-b border-[#D5DBD7]">
                <span>
                  {g.user_name || g.username} ({g.category_label})
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* View Notice Details Sheet */}
      <SideSheet
        isOpen={Boolean(viewingNotice)}
        onClose={() => setViewingNotice(null)}
        title={viewingNotice?.title || 'Notice details'}
      >
        {viewingNotice && <p className="text-sm whitespace-pre-wrap">{viewingNotice.body}</p>}
      </SideSheet>

      {/* Edit Assignee Sheet */}
      <SideSheet
        isOpen={Boolean(assigneeSheetNotice)}
        onClose={() => setAssigneeSheetNotice(null)}
        title="Edit assignees"
        footer={
          assigneeSheetNotice && (
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                const res = await fetch(`/api/v1/notice-board/notices/${assigneeSheetNotice.id}/assignees`, {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ user_ids: assigneeIds }),
                });
                if (res.ok) {
                  setAssigneeSheetNotice(null);
                  flash('Updated notice assignees');
                  await loadFacultyMobile();
                }
              }}
            >
              Save assignees
            </Button>
          )
        }
      >
        <div className="space-y-1.5 text-xs">
          {(audienceOpts.users || []).map((u: any) => (
            <label key={u.id} className="flex items-center gap-2 py-1">
              <input
                type="checkbox"
                checked={assigneeIds.includes(String(u.id))}
                onChange={(e) =>
                  setAssigneeIds(
                    e.target.checked
                      ? [...assigneeIds, String(u.id)]
                      : assigneeIds.filter((id) => id !== String(u.id))
                  )
                }
              />
              <span>{u.full_name}</span>
            </label>
          ))}
        </div>
      </SideSheet>

      <Dialog
        isOpen={Boolean(deleteNoticeId)}
        onClose={() => setDeleteNoticeId(null)}
        title="Delete notice?"
        description="Remove this notice permanently."
        confirmLabel="Delete"
        variant="danger"
        onConfirm={async () => {
          if (!deleteNoticeId) return;
          await fetch(`/api/v1/notice-board/notices/${deleteNoticeId}`, { method: 'DELETE' });
          setDeleteNoticeId(null);
          flash('Deleted notice');
          await loadFacultyMobile();
        }}
      />
    </div>
  );
}
