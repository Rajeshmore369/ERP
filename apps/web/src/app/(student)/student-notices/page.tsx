'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet } from '@campus-erp/ui';

export default function StudentWebNoticeBoardPage() {
  const [feed, setFeed] = useState<any>({ overview: {}, categories: [], data: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [viewType, setViewType] = useState<'cards' | 'list'>('cards');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [readStatus, setReadStatus] = useState('all');
  const [activeNotice, setActiveNotice] = useState<any | null>(null);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (categoryId !== 'all') qs.set('category_id', categoryId);
      if (readStatus !== 'all') qs.set('read_status', readStatus);

      const res = await fetch(`/api/v1/notice-board/my-notices?${qs.toString()}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message || 'Unable to load Student Notice Board');
      } else {
        setFeed(body);
        setError(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Network error loading notices');
    } finally {
      setLoading(false);
    }
  }, [search, categoryId, readStatus]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const handleOpenNotice = async (noticeId: string) => {
    const res = await fetch(`/api/v1/notice-board/notices/${noticeId}/read`, { method: 'POST' });
    if (res.ok) {
      setActiveNotice(await res.json());
      await loadFeed();
    }
  };

  const ov = feed.overview || {};

  return (
    <div className="space-y-6" data-testid="student-web-notice-board-page">
      <PageHeader
        title="Notice board"
        purpose="Read official campus, department, practical batch, hostel and transport notices targeted to you."
        breadcrumbs={[{ label: 'Student Portal' }, { label: 'Notice board' }]}
      />

      {error && (
        <div role="alert" className="p-3 rounded border border-[#B42318] bg-[#FCE9E7] text-[#B42318] text-sm">
          {error}
        </div>
      )}

      {/* Notice Board Overview */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4" data-testid="student-notice-overview">
        <div className="p-4 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Notices for me</div>
          <div className="text-2xl font-bold text-[#22272B] mt-1">{ov.total_notices ?? 0}</div>
        </div>
        <div className="p-4 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Unread notices</div>
          <div className="text-2xl font-bold text-[#E3A21A] mt-1">{ov.unread_notices ?? 0}</div>
        </div>
        <div className="p-4 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Read & acknowledged</div>
          <div className="text-2xl font-bold text-[#1F7A4D] mt-1">{ov.read_notices ?? 0}</div>
        </div>
      </section>

      {/* Filters & View Type Toggle */}
      <div className="p-4 bg-white rounded-md border border-[#D5DBD7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 text-sm">
          <input
            type="search"
            aria-label="Search student notices"
            placeholder="Search notice title or topic..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="px-3 py-2 border border-[#D5DBD7] rounded"
          />
          <select
            aria-label="Filter by notice category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
          >
            <option value="all">All categories</option>
            {(feed.categories || []).map((c: any) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by read status"
            value={readStatus}
            onChange={(e) => setReadStatus(e.target.value)}
            className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
          >
            <option value="all">All notices</option>
            <option value="unread">Unread only</option>
            <option value="read">Read notices</option>
          </select>
        </div>

        <div className="flex items-center gap-1 bg-[#F4F6F3] p-1 rounded border border-[#D5DBD7]" data-testid="student-view-type-toggle">
          <button
            type="button"
            onClick={() => setViewType('cards')}
            className={`px-3 py-1 rounded text-xs font-medium ${
              viewType === 'cards' ? 'bg-[#23362F] text-white' : 'text-[#5D676E]'
            }`}
          >
            Cards
          </button>
          <button
            type="button"
            onClick={() => setViewType('list')}
            className={`px-3 py-1 rounded text-xs font-medium ${
              viewType === 'list' ? 'bg-[#23362F] text-white' : 'text-[#5D676E]'
            }`}
          >
            Compact list
          </button>
        </div>
      </div>

      {/* Notices Feed */}
      {loading ? (
        <div className="p-8 bg-white rounded-md border border-[#D5DBD7] text-center text-sm text-[#5D676E]">
          Loading your notices...
        </div>
      ) : (feed.data || []).length === 0 ? (
        <div className="p-8 bg-white rounded-md border border-[#D5DBD7] text-center text-sm text-[#5D676E]">
          No published notices match your current filter.
        </div>
      ) : viewType === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="student-notices-cards">
          {feed.data.map((n: any) => (
            <article key={n.id} className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="info">{n.category_label}</Badge>
                <Badge variant={n.is_read ? 'success' : 'attention'}>
                  {n.is_read ? `Read ${n.read_at_ist || ''}` : 'New / Unread'}
                </Badge>
              </div>
              <h3 className="text-base font-bold text-[#22272B]">{n.title}</h3>
              <p className="text-xs text-[#5D676E] line-clamp-2">{n.body}</p>
              <div className="pt-2 border-t border-[#D5DBD7] flex items-center justify-between text-xs text-[#5D676E]">
                <span>{n.published_at_ist || 'Today'}</span>
                <Button variant="quiet" size="sm" onClick={() => handleOpenNotice(String(n.id))}>
                  Read notice →
                </Button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-md border border-[#D5DBD7] divide-y divide-[#D5DBD7]" data-testid="student-notices-list">
          {feed.data.map((n: any) => (
            <div key={n.id} className="p-3.5 flex items-center justify-between gap-3 text-sm">
              <div>
                <div className="font-semibold text-[#22272B] flex items-center gap-2">
                  <span>{n.title}</span>
                  {!n.is_read && <Badge variant="attention">Unread</Badge>}
                </div>
                <div className="text-xs text-[#5D676E]">
                  {n.category_label} · {n.published_at_ist || 'Today'}
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => handleOpenNotice(String(n.id))}>
                Open
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Notice View Drawer */}
      <SideSheet
        isOpen={Boolean(activeNotice)}
        onClose={() => setActiveNotice(null)}
        title={activeNotice?.title || 'Notice details'}
        subtitle={activeNotice ? `${activeNotice.category_label} · ${activeNotice.published_at_ist || ''}` : ''}
      >
        {activeNotice && (
          <div className="space-y-4 text-sm" data-testid="student-notice-view-sheet">
            <Badge variant="success">Read receipt saved</Badge>
            <p className="whitespace-pre-wrap text-[#22272B] leading-relaxed">{activeNotice.body}</p>
            <div className="text-xs text-[#5D676E] pt-3 border-t border-[#D5DBD7]">
              Posted by {activeNotice.posted_by_name || 'Campus Office'}
              {activeNotice.expires_at_ist ? ` · Valid until ${activeNotice.expires_at_ist}` : ''}
            </div>
          </div>
        )}
      </SideSheet>
    </div>
  );
}
