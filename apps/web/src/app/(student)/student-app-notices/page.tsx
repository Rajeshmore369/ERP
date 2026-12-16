'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Badge, SideSheet } from '@campus-erp/ui';

export default function StudentAppNoticesPhonePage() {
  const [feed, setFeed] = useState<any>({ overview: {}, categories: [], data: [] });
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [selectedNotice, setSelectedNotice] = useState<any | null>(null);

  const loadMobileNotices = useCallback(async () => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (categoryId !== 'all') qs.set('category_id', categoryId);
    if (unreadOnly) qs.set('read_status', 'unread');

    const res = await fetch(`/api/v1/notice-board/my-notices?${qs.toString()}`);
    if (res.ok) setFeed(await res.json());
  }, [search, categoryId, unreadOnly]);

  useEffect(() => {
    loadMobileNotices();
  }, [loadMobileNotices]);

  const openDetails = async (id: string) => {
    const res = await fetch(`/api/v1/notice-board/notices/${id}/read`, { method: 'POST' });
    if (res.ok) {
      setSelectedNotice(await res.json());
      await loadMobileNotices();
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-4" data-testid="student-app-notices-page">
      <PageHeader
        title="Notice board (student app)"
        purpose="Phone-friendly student bulletin feed with instant read receipts."
        breadcrumbs={[{ label: 'Student App' }, { label: 'Notice board' }]}
      />

      {/* Mobile Overview */}
      <div className="grid grid-cols-2 gap-2.5" data-testid="student-app-overview">
        <div className="p-3 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-[11px] text-[#5D676E]">Total notices</div>
          <div className="text-lg font-bold text-[#22272B]">{feed.overview?.total_notices ?? 0}</div>
        </div>
        <div className="p-3 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-[11px] text-[#5D676E]">Unread</div>
          <div className="text-lg font-bold text-[#E3A21A]">{feed.overview?.unread_notices ?? 0}</div>
        </div>
      </div>

      {/* Filters for Notices */}
      <div className="p-3 bg-white rounded-md border border-[#D5DBD7] space-y-2.5">
        <input
          type="search"
          aria-label="Search student app notices"
          placeholder="Search notices..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded"
        />
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryId('all')}
            className={`px-2.5 py-1 rounded-full text-xs border ${
              categoryId === 'all' ? 'bg-[#23362F] text-white border-[#23362F]' : 'bg-white text-[#5D676E] border-[#D5DBD7]'
            }`}
          >
            All
          </button>
          {(feed.categories || []).map((c: any) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryId(String(c.id))}
              className={`px-2.5 py-1 rounded-full text-xs border ${
                categoryId === String(c.id)
                  ? 'bg-[#23362F] text-white border-[#23362F]'
                  : 'bg-white text-[#5D676E] border-[#D5DBD7]'
              }`}
            >
              {c.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setUnreadOnly(!unreadOnly)}
            className={`px-2.5 py-1 rounded-full text-xs border ${
              unreadOnly ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]' : 'bg-white text-[#5D676E] border-[#D5DBD7]'
            }`}
          >
            Unread only
          </button>
        </div>
      </div>

      {/* Mobile Cards */}
      <div className="space-y-2.5">
        {(feed.data || []).map((n: any) => (
          <button
            key={n.id}
            type="button"
            onClick={() => openDetails(String(n.id))}
            className="w-full p-3.5 bg-white rounded-md border border-[#D5DBD7] text-left space-y-1.5"
            data-testid={`student-app-notice-card-${n.id}`}
          >
            <div className="flex items-center justify-between">
              <Badge variant="info">{n.category_label}</Badge>
              <span className="text-[11px] text-[#5D676E]">{n.published_at_ist || 'Today'}</span>
            </div>
            <div className="font-bold text-sm text-[#22272B]">{n.title}</div>
            <div className="text-xs text-[#5D676E] line-clamp-2">{n.body}</div>
          </button>
        ))}
      </div>

      <SideSheet
        isOpen={Boolean(selectedNotice)}
        onClose={() => setSelectedNotice(null)}
        title={selectedNotice?.title || 'Notice details'}
        subtitle={selectedNotice?.category_label || ''}
      >
        {selectedNotice && (
          <div className="space-y-3 text-sm" data-testid="student-app-detail-sheet">
            <Badge variant="success">Read receipt recorded</Badge>
            <p className="whitespace-pre-wrap text-[#22272B]">{selectedNotice.body}</p>
          </div>
        )}
      </SideSheet>
    </div>
  );
}
