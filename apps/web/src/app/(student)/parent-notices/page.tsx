'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Badge, SideSheet } from '@campus-erp/ui';

export default function ParentAppNoticesPhonePage() {
  const [feed, setFeed] = useState<any>({ overview: {}, categories: [], data: [] });
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [selectedNotice, setSelectedNotice] = useState<any | null>(null);

  const loadParentNotices = useCallback(async () => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (categoryId !== 'all') qs.set('category_id', categoryId);

    const res = await fetch(`/api/v1/notice-board/my-notices?${qs.toString()}`);
    if (res.ok) setFeed(await res.json());
  }, [search, categoryId]);

  useEffect(() => {
    loadParentNotices();
  }, [loadParentNotices]);

  const openNotice = async (id: string) => {
    const res = await fetch(`/api/v1/notice-board/notices/${id}/read`, { method: 'POST' });
    if (res.ok) {
      setSelectedNotice(await res.json());
      await loadParentNotices();
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-4" data-testid="parent-app-notices-page">
      <PageHeader
        title="Notice board (parent app)"
        purpose="Circulars, academic schedules, hostel updates and transport alerts for your ward."
        breadcrumbs={[{ label: 'Parent App' }, { label: 'Notice board' }]}
      />

      <div className="p-3 bg-white rounded-md border border-[#D5DBD7] flex items-center justify-between text-xs">
        <span className="text-[#5D676E]">
          Total circulars: <strong>{feed.overview?.total_notices ?? 0}</strong>
        </span>
        <Badge variant="attention">{feed.overview?.unread_notices ?? 0} unread</Badge>
      </div>

      {/* Filters for Notices */}
      <div className="p-3 bg-white rounded-md border border-[#D5DBD7] space-y-2">
        <input
          type="search"
          aria-label="Search parent notices"
          placeholder="Search circulars for your ward..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded"
        />
        <select
          aria-label="Filter parent notices by category"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="w-full px-3 py-2 text-xs border border-[#D5DBD7] rounded bg-white"
        >
          <option value="all">All circular categories</option>
          {(feed.categories || []).map((c: any) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {/* Parent Notice Cards */}
      <div className="space-y-2.5">
        {(feed.data || []).map((n: any) => (
          <button
            key={n.id}
            type="button"
            onClick={() => openNotice(String(n.id))}
            className="w-full p-3.5 bg-white rounded-md border border-[#D5DBD7] text-left space-y-1.5"
            data-testid={`parent-app-notice-card-${n.id}`}
          >
            <div className="flex items-center justify-between">
              <Badge variant="info">{n.category_label}</Badge>
              <Badge variant={n.is_read ? 'success' : 'attention'}>
                {n.is_read ? 'Read' : 'New'}
              </Badge>
            </div>
            <div className="font-bold text-sm text-[#22272B]">{n.title}</div>
            <div className="text-xs text-[#5D676E]">{n.published_at_ist || 'Today'}</div>
          </button>
        ))}
      </div>

      <SideSheet
        isOpen={Boolean(selectedNotice)}
        onClose={() => setSelectedNotice(null)}
        title={selectedNotice?.title || 'Circular details'}
        subtitle={selectedNotice?.category_label || ''}
      >
        {selectedNotice && (
          <div className="space-y-3 text-sm" data-testid="parent-app-detail-sheet">
            <Badge variant="success">Parent read receipt recorded</Badge>
            <p className="whitespace-pre-wrap text-[#22272B]">{selectedNotice.body}</p>
          </div>
        )}
      </SideSheet>
    </div>
  );
}
