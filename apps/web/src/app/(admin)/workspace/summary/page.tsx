'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  PageHeader,
  Button,
  Badge,
  SideSheet,
  DataTable,
  FilterBar,
  EmptyState,
  Column,
} from '@campus-erp/ui';

type SummaryTabKey = 'summary' | 'update_profile' | 'notices_events' | 'operations';

function formatIstDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export default function SummaryPage() {
  const [activeTab, setActiveTab] = useState<SummaryTabKey>('summary');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [collectionDate, setCollectionDate] = useState('');
  const [summaryData, setSummaryData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Selected Notice detail sheet
  const [selectedNotice, setSelectedNotice] = useState<any | null>(null);

  // Contact Us ticket SideSheet
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [supportForm, setSupportForm] = useState({
    module: 'workspace',
    kind: 'question' as 'issue' | 'question' | 'enhancement',
    subject: '',
    body: '',
  });
  const [docSearch, setDocSearch] = useState('');

  // Update Profile Tab state
  const [profileData, setProfileData] = useState<any>(null);
  const [profileForm, setProfileForm] = useState({
    first_name: '',
    last_name: '',
    gender: '',
    date_of_birth: '',
    phone: '',
    city: '',
    state: '',
  });

  // Notices & Events management state
  const [notices, setNotices] = useState<any[]>([]);
  const [noticeSearch, setNoticeSearch] = useState('');
  const [isNoticeSheetOpen, setIsNoticeSheetOpen] = useState(false);
  const [noticeForm, setNoticeForm] = useState({ category: 'Academic', title: '', body: '' });

  const [events, setEvents] = useState<any[]>([]);
  const [eventSearch, setEventSearch] = useState('');
  const [isEventSheetOpen, setIsEventSheetOpen] = useState(false);
  const [eventForm, setEventForm] = useState({
    category: 'workshop',
    title: '',
    venue: 'Main Seminar Hall',
    starts_at: '2026-12-12T09:30:00Z',
    ends_at: '2026-12-12T16:30:00Z',
    fee_amount: '0.00',
  });

  // Lectures, Leave & Leaderboard management state
  const [lookups, setLookups] = useState<{ offerings: any[]; employees: any[]; leaveTypes: any[] }>({
    offerings: [],
    employees: [],
    leaveTypes: [],
  });
  const [sessions, setSessions] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [isLeaveSheetOpen, setIsLeaveSheetOpen] = useState(false);
  const [leaveForm, setLeaveForm] = useState({
    employee_id: '',
    leave_type_id: '',
    from_date: '',
    to_date: '',
    responsible_employee_id: '',
    reason: '',
  });
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  const flashSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (moduleFilter && moduleFilter !== 'all') qs.set('module_code', moduleFilter);
      if (collectionDate) qs.set('collection_date', collectionDate);
      const res = await fetch(`/api/v1/workspace/summary?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setSummaryData(data);
        if (data.widgets?.profileCompletion) {
          setProfileData(data.widgets.profileCompletion);
          const p = data.widgets.profileCompletion.person || {};
          setProfileForm({
            first_name: p.first_name || '',
            last_name: p.last_name || '',
            gender: p.gender || '',
            date_of_birth: p.date_of_birth ? String(p.date_of_birth).slice(0, 10) : '',
            phone: p.phone || '',
            city: p.address?.city || '',
            state: p.address?.state || '',
          });
        }
      }
    } catch {
      // ignore offline mock gaps
    } finally {
      setLoading(false);
    }
  }, [moduleFilter, collectionDate]);

  const loadProfileTab = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/workspace/my-profile');
      if (res.ok) {
        const data = await res.json();
        setProfileData(data);
        const p = data.person || {};
        setProfileForm({
          first_name: p.first_name || '',
          last_name: p.last_name || '',
          gender: p.gender || '',
          date_of_birth: p.date_of_birth ? String(p.date_of_birth).slice(0, 10) : '',
          phone: p.phone || '',
          city: p.address?.city || '',
          state: p.address?.state || '',
        });
      }
    } catch {
      // ignore
    }
  }, []);

  const loadNoticesAndEvents = useCallback(async () => {
    try {
      const nQs = new URLSearchParams();
      if (noticeSearch) nQs.set('search', noticeSearch);
      const eQs = new URLSearchParams();
      if (eventSearch) eQs.set('search', eventSearch);

      const [nRes, eRes] = await Promise.all([
        fetch(`/api/v1/workspace/notices?${nQs.toString()}`),
        fetch(`/api/v1/workspace/events?${eQs.toString()}`),
      ]);
      if (nRes.ok) setNotices((await nRes.json()).data || []);
      if (eRes.ok) setEvents((await eRes.json()).data || []);
    } catch {
      // ignore
    }
  }, [noticeSearch, eventSearch]);

  const loadOperationsTab = useCallback(async () => {
    try {
      const [lkRes, sRes, lRes] = await Promise.all([
        fetch('/api/v1/workspace/summary/lookups'),
        fetch('/api/v1/workspace/class-sessions'),
        fetch('/api/v1/workspace/leave-requests'),
      ]);
      if (lkRes.ok) setLookups(await lkRes.json());
      if (sRes.ok) setSessions((await sRes.json()).data || []);
      if (lRes.ok) setLeaves((await lRes.json()).data || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    if (activeTab === 'update_profile') loadProfileTab();
    if (activeTab === 'notices_events') loadNoticesAndEvents();
    if (activeTab === 'operations') loadOperationsTab();
  }, [activeTab, loadProfileTab, loadNoticesAndEvents, loadOperationsTab]);

  // --- Handlers ---
  const handleMarkNotificationRead = async (id: string) => {
    await fetch(`/api/v1/workspace/notifications/${id}/read`, { method: 'POST' });
    loadSummary();
  };

  const handleMarkAllRead = async () => {
    await fetch('/api/v1/workspace/notifications/read-all', { method: 'POST' });
    flashSuccess('All notifications marked as read.');
    loadSummary();
  };

  const handleCompleteLecture = async (id: string) => {
    const res = await fetch(`/api/v1/workspace/class-sessions/${id}/complete`, { method: 'POST' });
    if (res.ok) {
      flashSuccess('Lecture marked as completed.');
      loadSummary();
      loadOperationsTab();
    }
  };

  const handleRespondAlternate = async (leaveId: string, decision: 'accepted' | 'declined') => {
    const res = await fetch(`/api/v1/workspace/leave-requests/${leaveId}/respond-alternate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      flashSuccess(`Alternate responsibility ${decision}.`);
      loadSummary();
      loadOperationsTab();
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/v1/workspace/my-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: profileForm.first_name,
          last_name: profileForm.last_name,
          gender: profileForm.gender || undefined,
          date_of_birth: profileForm.date_of_birth || undefined,
          phone: profileForm.phone || undefined,
          address:
            profileForm.city || profileForm.state
              ? { city: profileForm.city, state: profileForm.state, country: 'India' }
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not update profile');
      setProfileData(data);
      flashSuccess(`Profile updated (${data.completionPercentage}% complete).`);
      loadSummary();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSubmitSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/v1/workspace/contact-support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(supportForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not submit inquiry');
      setIsSupportOpen(false);
      setSupportForm({ module: 'workspace', kind: 'question', subject: '', body: '' });
      flashSuccess('Support request submitted to the campus helpdesk.');
      loadSummary();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/workspace/notices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(noticeForm),
      });
      if (!res.ok) throw new Error('Could not publish notice');
      setIsNoticeSheetOpen(false);
      setNoticeForm({ category: 'Academic', title: '', body: '' });
      flashSuccess('Campus notice published.');
      loadNoticesAndEvents();
      loadSummary();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/workspace/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(eventForm),
      });
      if (!res.ok) throw new Error('Could not schedule event');
      setIsEventSheetOpen(false);
      flashSuccess('Campus event scheduled.');
      loadNoticesAndEvents();
      loadSummary();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/workspace/leave-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...leaveForm,
          responsible_employee_id: leaveForm.responsible_employee_id || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not submit leave request');
      setIsLeaveSheetOpen(false);
      flashSuccess('Leave request with alternate responsible submitted for workflow approval.');
      loadOperationsTab();
      loadSummary();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handlePrintSummaryPdf = async () => {
    try {
      const res = await fetch('/api/v1/workspace/templates/summary-report/render-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ on_date: collectionDate || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not render PDF');
      setPdfNotice(`Queued PDF job ${data.jobId} using "${data.templateName}" (${data.reportDate}).`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const vis = summaryData?.visibleWidgets || {};
  const widgets = summaryData?.widgets || {};
  const overview = summaryData?.overview || {};
  const weeklyCeleb = widgets.weeklyCelebrations || {
    employeeCelebrations: { birthdays: [], workAnniversaries: [], recognitions: [] },
    studentCelebrations: { birthdays: [], recognitions: [] },
  };
  const docsFiltered = (widgets.productDocumentation || []).filter(
    (d: any) =>
      !docSearch ||
      d.title.toLowerCase().includes(docSearch.toLowerCase()) ||
      d.summary.toLowerCase().includes(docSearch.toLowerCase())
  );

  const noticeColumns: Column<any>[] = [
    { key: 'category', header: 'Category' },
    {
      key: 'title',
      header: 'Notice Title',
      render: (r) => <span className="font-semibold text-[#22272B]">{r.title}</span>,
    },
    { key: 'status', header: 'Status', render: (r) => <Badge variant="success">{r.status}</Badge> },
    {
      key: 'published_at',
      header: 'Published',
      render: (r) => <span>{formatIstDate(r.published_at)}</span>,
    },
  ];

  const eventColumns: Column<any>[] = [
    { key: 'category', header: 'Category' },
    {
      key: 'title',
      header: 'Event Title',
      render: (r) => <span className="font-semibold text-[#22272B]">{r.title}</span>,
    },
    { key: 'venue', header: 'Venue' },
    {
      key: 'starts_at',
      header: 'Starts',
      render: (r) => <span>{formatIstDate(r.starts_at)}</span>,
    },
    {
      key: 'fee_amount',
      header: 'Fee (INR)',
      render: (r) => <span>₹ {r.fee_amount}</span>,
    },
  ];

  const leaveColumns: Column<any>[] = [
    {
      key: 'employee_name',
      header: 'Employee',
      render: (r) => (
        <div>
          <div className="font-semibold text-[#22272B]">{r.employee_name}</div>
          <div className="text-xs text-[#5D676E]">{r.employee_code}</div>
        </div>
      ),
    },
    { key: 'leave_type_code', header: 'Leave Type' },
    {
      key: 'dates',
      header: 'Period',
      render: (r) => (
        <span>
          {formatIstDate(r.from_date)} – {formatIstDate(r.to_date)}
        </span>
      ),
    },
    {
      key: 'responsible',
      header: 'Alternate Responsible',
      render: (r) =>
        r.responsible_employee_name ? (
          <div>
            <div className="font-medium text-[#1E3A5F]">{r.responsible_employee_name}</div>
            <Badge variant={r.responsible_status === 'accepted' ? 'success' : 'attention'}>
              {r.responsible_status || 'pending'}
            </Badge>
          </div>
        ) : (
          <span className="text-xs text-[#5D676E]">None assigned</span>
        ),
    },
    {
      key: 'status',
      header: 'Approval',
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <Badge variant={r.status === 'approved' ? 'success' : 'attention'}>{r.status}</Badge>
          {r.status === 'pending' && (
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                await fetch(`/api/v1/workspace/leave-requests/${r.id}/approve`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ remark: 'Approved from Summary Page' }),
                });
                loadOperationsTab();
                loadSummary();
              }}
            >
              Approve
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Summary Page"
        purpose="Daily campus briefing: notifications, profile completion, leaderboard, weekly celebrations, notices, events, today’s lectures, staff on leave with alternate responsible, vision & mission, and help"
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                if (typeof window !== 'undefined') window.location.href = '/workspace';
              }}
            >
              My Workspace
            </Button>
            <Button variant="secondary" size="md" onClick={handlePrintSummaryPdf}>
              Print summary PDF
            </Button>
            <Button variant="primary" size="md" onClick={() => setIsSupportOpen(true)}>
              Contact us
            </Button>
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="p-3.5 bg-[#FCE9E7] border border-[#B42318] text-[#B42318] rounded-md text-sm flex justify-between items-center"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs underline font-semibold ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="p-3.5 bg-[#E5F3EB] border border-[#1F7A4D] text-[#1F7A4D] rounded-md text-sm"
        >
          {successMsg}
        </div>
      )}

      {pdfNotice && (
        <div className="p-3 bg-[#E6ECF3] border border-[#1E3A5F] text-[#1E3A5F] rounded-md text-xs">
          {pdfNotice}
        </div>
      )}

      {/* Summary Page Tabs */}
      <div
        role="tablist"
        aria-label="Summary Page tabs"
        className="flex flex-wrap gap-1 border-b border-[#D5DBD7] pb-2"
      >
        {[
          { key: 'summary', label: 'Daily Summary' },
          {
            key: 'update_profile',
            label: `Update Profile (${overview.counts?.profileCompletionPct ?? 0}%)`,
          },
          { key: 'notices_events', label: 'Manage Notices & Events' },
          { key: 'operations', label: 'Manage Lectures & Staff Leave' },
        ].map((tab) => (
          <button
            key={tab.key}
            role="tab"
            aria-selected={activeTab === tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key as SummaryTabKey)}
            className={`px-3.5 py-2 rounded-md text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
              activeTab === tab.key
                ? 'bg-[#23362F] text-[#E9EFEA] border-b-2 border-[#E3A21A]'
                : 'text-[#5D676E] hover:bg-white hover:text-[#22272B]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: DAILY SUMMARY DASHBOARD                                      */}
      {/* =================================================================== */}
      {activeTab === 'summary' && (
        <div className="space-y-6">
          {loading && !summaryData ? (
            <div className="bg-white border border-[#D5DBD7] rounded-md p-10 text-center text-sm text-[#5D676E]">
              Loading your daily summary...
            </div>
          ) : (
            <>
              {/* 1. Overview of section */}
              <section
                aria-label="Overview of section"
                data-testid="summary-overview-section"
                className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
                  <div>
                    <h2 className="text-base font-bold text-[#22272B]">
                      {overview.institutionName || 'Campus Overview'}
                    </h2>
                    <p className="text-xs text-[#5D676E]">
                      Academic Year {overview.academicYearLabel || '2026-27'} •{' '}
                      {overview.activeTermName || 'Semester 1'} • Today:{' '}
                      {overview.todayIst || '—'}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setActiveTab('update_profile')}
                  >
                    Complete profile ({overview.counts?.profileCompletionPct ?? 0}%)
                  </Button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7]">
                    <div className="text-[11px] font-semibold uppercase text-[#5D676E]">
                      Unread Alerts
                    </div>
                    <div className="text-xl font-bold text-[#22272B] mt-0.5">
                      {overview.counts?.unreadNotifications ?? 0}
                    </div>
                  </div>
                  <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7]">
                    <div className="text-[11px] font-semibold uppercase text-[#5D676E]">
                      Profile Score
                    </div>
                    <div className="text-xl font-bold text-[#1F7A4D] mt-0.5">
                      {overview.counts?.profileCompletionPct ?? 0}%
                    </div>
                  </div>
                  <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7]">
                    <div className="text-[11px] font-semibold uppercase text-[#5D676E]">
                      Active Notices
                    </div>
                    <div className="text-xl font-bold text-[#22272B] mt-0.5">
                      {overview.counts?.activeNotices ?? 0}
                    </div>
                  </div>
                  <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7]">
                    <div className="text-[11px] font-semibold uppercase text-[#5D676E]">
                      Upcoming Events
                    </div>
                    <div className="text-xl font-bold text-[#22272B] mt-0.5">
                      {overview.counts?.upcomingEvents ?? 0}
                    </div>
                  </div>
                  <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7]">
                    <div className="text-[11px] font-semibold uppercase text-[#5D676E]">
                      My Lectures Today
                    </div>
                    <div className="text-xl font-bold text-[#1E3A5F] mt-0.5">
                      {overview.counts?.todaysLectures ?? 0}
                    </div>
                  </div>
                  <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7]">
                    <div className="text-[11px] font-semibold uppercase text-[#5D676E]">
                      Staff on Leave
                    </div>
                    <div className="text-xl font-bold text-[#E3A21A] mt-0.5">
                      {overview.counts?.staffOnLeaveToday ?? 0}
                    </div>
                  </div>
                </div>
              </section>

              {/* 2. Modules - Filters */}
              <section
                aria-label="Modules Filters"
                data-testid="summary-modules-filter"
                className="bg-white border border-[#D5DBD7] rounded-md px-4 py-3 flex flex-wrap items-center gap-2"
              >
                <span className="text-xs font-bold uppercase tracking-wider text-[#5D676E] mr-1">
                  Module Filter:
                </span>
                {(
                  summaryData?.availableModuleFilters || [
                    { code: 'all', label: 'All Accessible Modules' },
                  ]
                ).map((mf: any) => (
                  <button
                    key={mf.code}
                    type="button"
                    onClick={() => setModuleFilter(mf.code)}
                    className={`px-3 py-1 rounded text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
                      moduleFilter === mf.code
                        ? 'bg-[#1E3A5F] text-white'
                        : 'bg-[#F4F6F3] text-[#22272B] hover:bg-[#E6ECF3]'
                    }`}
                  >
                    {mf.label}
                  </button>
                ))}
              </section>

              {/* Row A: Notifications + Recent Updates */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {vis.notifications && (
                  <section
                    data-testid="summary-notifications-widget"
                    className="lg:col-span-6 bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-[#D5DBD7] pb-2.5">
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-[#22272B]">Notifications</h2>
                        <Badge variant="attention">
                          {widgets.notifications?.unreadCount ?? 0} unread
                        </Badge>
                      </div>
                      {(widgets.notifications?.unreadCount ?? 0) > 0 && (
                        <Button variant="quiet" size="sm" onClick={handleMarkAllRead}>
                          Mark all read
                        </Button>
                      )}
                    </div>

                    {(widgets.notifications?.items || []).length === 0 ? (
                      <EmptyState
                        title="No notifications"
                        description="Alerts for the selected module filter will show up here."
                      />
                    ) : (
                      <ul className="divide-y divide-[#D5DBD7]">
                        {(widgets.notifications?.items || []).map((n: any) => (
                          <li key={n.id} className="py-2.5 flex items-start justify-between gap-2">
                            <div>
                              <div className="text-sm font-semibold text-[#22272B]">{n.title}</div>
                              {n.body && <p className="text-xs text-[#5D676E]">{n.body}</p>}
                              <span className="text-[11px] text-[#5D676E]">
                                {n.module_code || 'workspace'} • {formatIstDate(n.sent_at)}
                              </span>
                            </div>
                            {!n.is_read && (
                              <Button
                                variant="quiet"
                                size="sm"
                                onClick={() => handleMarkNotificationRead(n.id)}
                              >
                                Mark read
                              </Button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}

                <section
                  data-testid="summary-recent-updates-widget"
                  className="lg:col-span-6 bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3"
                >
                  <div className="border-b border-[#D5DBD7] pb-2.5">
                    <h2 className="text-base font-bold text-[#22272B]">Recent Updates</h2>
                    <p className="text-xs text-[#5D676E]">
                      Latest notices, events, and recognitions across accessible modules
                    </p>
                  </div>

                  {(widgets.recentUpdates || []).length === 0 ? (
                    <EmptyState
                      title="No recent updates"
                      description="Updates from modules you can open will appear chronologically here."
                    />
                  ) : (
                    <ul className="divide-y divide-[#D5DBD7]">
                      {(widgets.recentUpdates || []).map((u: any) => (
                        <li key={u.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <Badge variant="info">{u.kind}</Badge>
                              <span className="text-sm font-semibold text-[#22272B]">
                                {u.title}
                              </span>
                            </div>
                            <div className="text-xs text-[#5D676E] mt-0.5">
                              {u.subtitle} • {formatIstDate(u.occurred_at)}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              {/* Row B: Today's Lectures + Employee on Leave Today (With Alternate Responsible) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {vis.todaysLectures && (
                  <section
                    data-testid="summary-todays-lectures-widget"
                    className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-[#D5DBD7] pb-2.5">
                      <div>
                        <h2 className="text-base font-bold text-[#22272B]">Today’s Lectures</h2>
                        <p className="text-xs text-[#5D676E]">
                          Scheduled class sessions assigned to your faculty profile today
                        </p>
                      </div>
                      <Badge variant="info">{(widgets.todaysLectures || []).length} session(s)</Badge>
                    </div>

                    {(widgets.todaysLectures || []).length === 0 ? (
                      <EmptyState
                        title="No lectures scheduled for you today"
                        description="Your assigned class sessions for today’s date appear automatically here."
                      />
                    ) : (
                      <div className="space-y-2.5">
                        {(widgets.todaysLectures || []).map((cs: any) => (
                          <div
                            key={cs.id}
                            className="p-3 rounded border border-[#D5DBD7] bg-[#F4F6F3]/60 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <div className="text-sm font-bold text-[#22272B]">
                                {cs.course_code}: {cs.course_title}
                              </div>
                              <div className="text-xs text-[#5D676E]">
                                {cs.starts_at?.slice(0, 5) || '—'} –{' '}
                                {cs.ends_at?.slice(0, 5) || '—'} •{' '}
                                {cs.section_name || 'All Sections'} • {cs.session_type}
                              </div>
                              {cs.remarks && (
                                <div className="text-xs text-[#1E3A5F] mt-0.5">
                                  Topic: {cs.remarks}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge
                                variant={cs.status === 'completed' ? 'success' : 'attention'}
                              >
                                {cs.status}
                              </Badge>
                              {cs.status === 'scheduled' && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => handleCompleteLecture(cs.id)}
                                >
                                  Mark completed
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {vis.employeesOnLeaveToday && (
                  <section
                    data-testid="summary-employees-on-leave-widget"
                    className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-[#D5DBD7] pb-2.5">
                      <div>
                        <h2 className="text-base font-bold text-[#22272B]">
                          Employees on Leave Today (With Alternate Responsible)
                        </h2>
                        <p className="text-xs text-[#5D676E]">
                          Approved staff leaves for today and designated workload handover faculty
                        </p>
                      </div>
                      <Badge variant="attention">
                        {(widgets.employeesOnLeaveToday || []).length} on leave
                      </Badge>
                    </div>

                    {(widgets.employeesOnLeaveToday || []).length === 0 ? (
                      <EmptyState
                        title="Full staff attendance today"
                        description="No approved employee leave requests overlap with today’s date."
                      />
                    ) : (
                      <div className="space-y-2.5">
                        {(widgets.employeesOnLeaveToday || []).map((lr: any) => (
                          <div
                            key={lr.id}
                            className="p-3 rounded border border-[#D5DBD7] space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <span className="text-sm font-bold text-[#22272B]">
                                  {lr.employee_name}
                                </span>
                                <span className="text-xs text-[#5D676E] ml-2">
                                  ({lr.designation || lr.employee_code})
                                </span>
                              </div>
                              <Badge variant="info">
                                {lr.leave_type_code} {lr.half_day ? '• Half day' : ''}
                              </Badge>
                            </div>
                            <div className="text-xs text-[#5D676E]">
                              Period: {formatIstDate(lr.from_date)} to {formatIstDate(lr.to_date)}
                            </div>
                            <div className="p-2 rounded bg-[#E6ECF3]/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div>
                                <span className="font-semibold text-[#1E3A5F]">
                                  Alternate Responsible:{' '}
                                </span>
                                <span className="text-[#22272B] font-medium">
                                  {lr.responsible_employee_name ||
                                    lr.handover_employee_name ||
                                    'Unassigned'}
                                </span>
                              </div>
                              {lr.responsible_employee_id && (
                                <div className="flex items-center gap-1.5">
                                  <Badge
                                    variant={
                                      lr.responsible_status === 'accepted'
                                        ? 'success'
                                        : 'attention'
                                    }
                                  >
                                    {lr.responsible_status || 'pending'}
                                  </Badge>
                                  {lr.responsible_status === 'pending' && (
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      onClick={() =>
                                        handleRespondAlternate(lr.id, 'accepted')
                                      }
                                    >
                                      Accept handover
                                    </Button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </div>

              {/* Row C: View Notice + View Event */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {vis.notices && (
                  <section
                    data-testid="summary-notices-widget"
                    className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-[#D5DBD7] pb-2.5">
                      <h2 className="text-base font-bold text-[#22272B]">Campus Notices</h2>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setIsNoticeSheetOpen(true)}
                      >
                        Post notice
                      </Button>
                    </div>

                    {(widgets.notices || []).length === 0 ? (
                      <EmptyState
                        title="No active notices"
                        description="Published campus notices will be listed here."
                      />
                    ) : (
                      <ul className="divide-y divide-[#D5DBD7]">
                        {(widgets.notices || []).map((n: any) => (
                          <li key={n.id} className="py-2.5 flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <Badge variant="neutral">{n.category || 'General'}</Badge>
                                <button
                                  type="button"
                                  onClick={() => setSelectedNotice(n)}
                                  className="text-sm font-bold text-[#1E3A5F] hover:underline text-left"
                                >
                                  {n.title}
                                </button>
                              </div>
                              {n.body && (
                                <p className="text-xs text-[#5D676E] mt-1 line-clamp-2">
                                  {n.body}
                                </p>
                              )}
                            </div>
                            <span className="text-[11px] text-[#5D676E] shrink-0">
                              {formatIstDate(n.published_at)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}

                {vis.events && (
                  <section
                    data-testid="summary-events-widget"
                    className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-[#D5DBD7] pb-2.5">
                      <h2 className="text-base font-bold text-[#22272B]">Upcoming Events</h2>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setIsEventSheetOpen(true)}
                      >
                        Schedule event
                      </Button>
                    </div>

                    {(widgets.events || []).length === 0 ? (
                      <EmptyState
                        title="No upcoming events"
                        description="Workshops, seminars, and cultural events appear here."
                      />
                    ) : (
                      <ul className="divide-y divide-[#D5DBD7]">
                        {(widgets.events || []).map((ev: any) => (
                          <li key={ev.id} className="py-2.5 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-[#22272B]">{ev.title}</span>
                              <Badge variant="info">
                                {ev.fee_amount && ev.fee_amount !== '0.00'
                                  ? `₹ ${ev.fee_amount}`
                                  : 'Free'}
                              </Badge>
                            </div>
                            <div className="text-xs text-[#5D676E]">
                              {formatIstDate(ev.starts_at)} • {ev.venue || 'Campus Venue'} •{' '}
                              <span className="capitalize">{ev.category}</span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}
              </div>

              {/* Row D: Leaderboard + Birthdays & Work Anniversaries of the Week! */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {vis.leaderboard && (
                  <section
                    data-testid="summary-leaderboard-widget"
                    className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3"
                  >
                    <div className="border-b border-[#D5DBD7] pb-2.5">
                      <h2 className="text-base font-bold text-[#22272B]">Leaderboard</h2>
                      <p className="text-xs text-[#5D676E]">
                        Top campus contributors ranked by earned activity points
                      </p>
                    </div>

                    {(widgets.leaderboard || []).length === 0 ? (
                      <EmptyState
                        title="No activity points earned yet"
                        description="Quiz completions, event participation, and peer learning points appear here."
                      />
                    ) : (
                      <ul className="divide-y divide-[#D5DBD7]">
                        {(widgets.leaderboard || []).map((row: any) => (
                          <li
                            key={row.person_id}
                            className="py-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-3">
                              <span className="w-6 h-6 rounded-full bg-[#23362F] text-[#E3A21A] text-xs font-bold flex items-center justify-center">
                                {row.rank}
                              </span>
                              <div>
                                <div className="text-sm font-bold text-[#22272B]">
                                  {row.full_name}
                                </div>
                                <div className="text-xs text-[#5D676E]">
                                  {row.person_type} • {row.activities_count} activities
                                </div>
                              </div>
                            </div>
                            <Badge variant="success">{row.total_points} pts</Badge>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}

                {vis.weeklyCelebrations && (
                  <section
                    data-testid="summary-weekly-celebrations-widget"
                    className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3"
                  >
                    <div className="border-b border-[#D5DBD7] pb-2.5">
                      <h2 className="text-base font-bold text-[#22272B]">
                        Birthdays & Work Anniversaries of the Week
                      </h2>
                      <p className="text-xs text-[#5D676E]">
                        Upcoming birthdays and service milestones over the next 7 days
                      </p>
                    </div>

                    <div className="space-y-2">
                      {(weeklyCeleb.employeeCelebrations?.birthdays || []).map((b: any) => (
                        <div
                          key={`wb-emp-${b.person_id}`}
                          className="p-2.5 rounded bg-[#FBF1DA]/60 border border-[#D5DBD7] flex items-center justify-between text-xs"
                        >
                          <span className="font-semibold text-[#22272B]">
                            {b.full_name} ({b.designation})
                          </span>
                          <Badge variant="attention">
                            {b.is_today ? 'Birthday today!' : `In ${b.days_away}d`}
                          </Badge>
                        </div>
                      ))}
                      {(weeklyCeleb.employeeCelebrations?.workAnniversaries || []).map((w: any) => (
                        <div
                          key={`wa-emp-${w.person_id}`}
                          className="p-2.5 rounded bg-[#E5F3EB]/60 border border-[#D5DBD7] flex items-center justify-between text-xs"
                        >
                          <span className="font-semibold text-[#22272B]">
                            {w.full_name} ({w.designation})
                          </span>
                          <Badge variant="success">{w.years_completed} yr anniversary</Badge>
                        </div>
                      ))}
                      {(weeklyCeleb.studentCelebrations?.birthdays || []).map((s: any) => (
                        <div
                          key={`wb-stud-${s.person_id}`}
                          className="p-2.5 rounded bg-[#F4F6F3] border border-[#D5DBD7] flex items-center justify-between text-xs"
                        >
                          <span className="font-semibold text-[#22272B]">
                            {s.full_name} (Student • {s.admission_no})
                          </span>
                          <Badge variant="info">
                            {s.is_today ? 'Birthday today!' : `In ${s.days_away}d`}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>

              {/* Row E: Daily Collection Report – Fees Module (only if user can access fees!) */}
              {vis.dailyCollectionReport && widgets.dailyCollectionReport && (
                <section
                  data-testid="summary-daily-collection-widget"
                  className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DBD7] pb-3">
                    <div>
                      <h2 className="text-base font-bold text-[#22272B]">
                        Daily Collection Report – Fees Module
                      </h2>
                      <p className="text-xs text-[#5D676E]">
                        Exact INR collections and mode-wise breakdown for{' '}
                        {widgets.dailyCollectionReport.reportDate}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="date"
                        aria-label="Collection date"
                        value={collectionDate}
                        onChange={(e) => setCollectionDate(e.target.value)}
                        className="text-xs border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-[#F4F6F3]"
                      />
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          const qs = collectionDate ? `?on_date=${collectionDate}` : '';
                          window.location.href = `/api/v1/workspace/daily-collection/export${qs}`;
                        }}
                      >
                        Export collection CSV
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded border border-[#D5DBD7] bg-[#E5F3EB]/50">
                      <div className="text-xs font-semibold text-[#5D676E] uppercase">
                        Gross Collected
                      </div>
                      <div className="text-xl font-bold text-[#1F7A4D] mt-1">
                        ₹ {widgets.dailyCollectionReport.grossCollected}
                      </div>
                    </div>
                    <div className="p-3.5 rounded border border-[#D5DBD7] bg-[#FCE9E7]/40">
                      <div className="text-xs font-semibold text-[#5D676E] uppercase">
                        Refunds
                      </div>
                      <div className="text-xl font-bold text-[#B42318] mt-1">
                        ₹ {widgets.dailyCollectionReport.refundsTotal}
                      </div>
                    </div>
                    <div className="p-3.5 rounded border border-[#D5DBD7] bg-[#E6ECF3]/60">
                      <div className="text-xs font-semibold text-[#5D676E] uppercase">
                        Net Collection
                      </div>
                      <div className="text-xl font-bold text-[#1E3A5F] mt-1">
                        ₹ {widgets.dailyCollectionReport.netCollected}
                      </div>
                    </div>
                    <div className="p-3.5 rounded border border-[#D5DBD7] bg-[#F4F6F3]">
                      <div className="text-xs font-semibold text-[#5D676E] uppercase">
                        Receipts Issued
                      </div>
                      <div className="text-xl font-bold text-[#22272B] mt-1">
                        {widgets.dailyCollectionReport.receiptCount}
                      </div>
                    </div>
                  </div>

                  {(widgets.dailyCollectionReport.byMode || []).length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {widgets.dailyCollectionReport.byMode.map((m: any) => (
                        <Badge key={m.mode} variant="neutral">
                          {String(m.mode).toUpperCase()}: ₹ {m.total_amount} ({m.count})
                        </Badge>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Row F: Vision & Mission + Product Documentation + Contact Us */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {vis.visionAndMission && widgets.visionAndMission && (
                  <section
                    data-testid="summary-vision-mission-widget"
                    className="lg:col-span-5 bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3"
                  >
                    <div className="border-b border-[#D5DBD7] pb-2.5">
                      <h2 className="text-base font-bold text-[#22272B]">Vision and Mission</h2>
                      <p className="text-xs text-[#5D676E]">
                        {widgets.visionAndMission.institution_name} (Est.{' '}
                        {widgets.visionAndMission.established_year || '—'})
                      </p>
                    </div>
                    <div className="space-y-3 text-sm">
                      <div className="p-3 rounded bg-[#F4F6F3] border-l-4 border-[#23362F]">
                        <div className="text-xs font-bold uppercase text-[#23362F] mb-1">
                          Our Vision
                        </div>
                        <p className="text-xs text-[#22272B] leading-relaxed">
                          {widgets.visionAndMission.vision ||
                            'Configure institutional vision in Institute Settings.'}
                        </p>
                      </div>
                      <div className="p-3 rounded bg-[#F4F6F3] border-l-4 border-[#E3A21A]">
                        <div className="text-xs font-bold uppercase text-[#22272B] mb-1">
                          Our Mission
                        </div>
                        <p className="text-xs text-[#22272B] leading-relaxed">
                          {widgets.visionAndMission.mission ||
                            'Configure institutional mission in Institute Settings.'}
                        </p>
                      </div>
                    </div>
                  </section>
                )}

                {vis.productDocumentation && (
                  <section
                    data-testid="summary-product-docs-widget"
                    className="lg:col-span-4 bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3"
                  >
                    <div className="border-b border-[#D5DBD7] pb-2.5">
                      <h2 className="text-base font-bold text-[#22272B]">Product Documentation</h2>
                      <p className="text-xs text-[#5D676E]">
                        Quick-start guides for modules enabled on your account
                      </p>
                    </div>
                    <input
                      type="text"
                      value={docSearch}
                      onChange={(e) => setDocSearch(e.target.value)}
                      placeholder="Filter help topics..."
                      className="w-full text-xs px-3 py-1.5 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                    />
                    <ul className="divide-y divide-[#D5DBD7]">
                      {docsFiltered.map((doc: any) => (
                        <li key={doc.id} className="py-2">
                          <a
                            href={doc.link}
                            className="text-xs font-bold text-[#1E3A5F] hover:underline"
                          >
                            {doc.title} &rarr;
                          </a>
                          <p className="text-xs text-[#5D676E] mt-0.5">{doc.summary}</p>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {vis.contactUs && widgets.contactUs && (
                  <section
                    data-testid="summary-contact-us-widget"
                    className="lg:col-span-3 bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3"
                  >
                    <div className="border-b border-[#D5DBD7] pb-2.5">
                      <h2 className="text-base font-bold text-[#22272B]">Contact Us</h2>
                      <p className="text-xs text-[#5D676E]">Campus ERP Helpdesk & Support</p>
                    </div>
                    <div className="space-y-2 text-xs text-[#22272B]">
                      <div>
                        <span className="font-semibold text-[#5D676E]">Email: </span>
                        {widgets.contactUs.helpdeskEmail}
                      </div>
                      <div>
                        <span className="font-semibold text-[#5D676E]">Phone: </span>
                        {widgets.contactUs.helpdeskPhone}
                      </div>
                      <div>
                        <span className="font-semibold text-[#5D676E]">Hours: </span>
                        {widgets.contactUs.supportHours}
                      </div>
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setIsSupportOpen(true)}
                      className="w-full"
                    >
                      Raise support request
                    </Button>
                  </section>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: UPDATE PROFILE TAB                                           */}
      {/* =================================================================== */}
      {activeTab === 'update_profile' && (
        <div
          data-testid="update-profile-tab"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6"
        >
          <div className="lg:col-span-4 bg-white border border-[#D5DBD7] rounded-md p-6 space-y-4">
            <h2 className="text-base font-bold text-[#22272B]">Profile Completion</h2>
            <div className="text-3xl font-bold text-[#1F7A4D]">
              {profileData?.completionPercentage ?? 0}%
            </div>
            <div className="w-full bg-[#F4F6F3] h-2.5 rounded-full overflow-hidden border border-[#D5DBD7]">
              <div
                className="bg-[#1F7A4D] h-full transition-all"
                style={{ width: `${profileData?.completionPercentage ?? 0}%` }}
              />
            </div>
            {(profileData?.missingFields || []).length > 0 ? (
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[#5D676E] uppercase">
                  Remaining Fields
                </div>
                <ul className="list-disc list-inside text-xs text-[#B42318]">
                  {profileData.missingFields.map((f: string) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <Badge variant="success">All profile fields complete</Badge>
            )}
          </div>

          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-8 bg-white border border-[#D5DBD7] rounded-md p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-[#22272B] border-b border-[#D5DBD7] pb-3">
              Update Personal Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  First Name
                </label>
                <input
                  type="text"
                  required
                  value={profileForm.first_name}
                  onChange={(e) => setProfileForm((p) => ({ ...p, first_name: e.target.value }))}
                  className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  Last Name
                </label>
                <input
                  type="text"
                  value={profileForm.last_name}
                  onChange={(e) => setProfileForm((p) => ({ ...p, last_name: e.target.value }))}
                  className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  Gender
                </label>
                <select
                  value={profileForm.gender}
                  onChange={(e) => setProfileForm((p) => ({ ...p, gender: e.target.value }))}
                  className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                >
                  <option value="">Select gender...</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  Date of Birth
                </label>
                <input
                  type="date"
                  value={profileForm.date_of_birth}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, date_of_birth: e.target.value }))
                  }
                  className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  Mobile Number
                </label>
                <input
                  type="text"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  City
                </label>
                <input
                  type="text"
                  value={profileForm.city}
                  onChange={(e) => setProfileForm((p) => ({ ...p, city: e.target.value }))}
                  className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                />
              </div>
            </div>
            <Button type="submit" variant="primary" size="md">
              Save profile changes
            </Button>
          </form>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: MANAGE NOTICES & EVENTS                                      */}
      {/* =================================================================== */}
      {activeTab === 'notices_events' && (
        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#22272B]">Campus Notices</h2>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    window.location.href = '/api/v1/workspace/notices/import/template';
                  }}
                >
                  Notice CSV template
                </Button>
                <Button variant="primary" size="sm" onClick={() => setIsNoticeSheetOpen(true)}>
                  Post notice
                </Button>
              </div>
            </div>
            <FilterBar
              search={noticeSearch}
              onSearchChange={setNoticeSearch}
              searchPlaceholder="Search notices..."
            />
            <DataTable
              columns={noticeColumns}
              data={notices}
              keyExtractor={(r) => r.id}
              onExport={() => {
                const qs = noticeSearch ? `?search=${encodeURIComponent(noticeSearch)}` : '';
                window.location.href = `/api/v1/workspace/notices/export${qs}`;
              }}
            />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#22272B]">Campus Events</h2>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    window.location.href = '/api/v1/workspace/events/import/template';
                  }}
                >
                  Event CSV template
                </Button>
                <Button variant="primary" size="sm" onClick={() => setIsEventSheetOpen(true)}>
                  Schedule event
                </Button>
              </div>
            </div>
            <FilterBar
              search={eventSearch}
              onSearchChange={setEventSearch}
              searchPlaceholder="Search events..."
            />
            <DataTable
              columns={eventColumns}
              data={events}
              keyExtractor={(r) => r.id}
              onExport={() => {
                const qs = eventSearch ? `?search=${encodeURIComponent(eventSearch)}` : '';
                window.location.href = `/api/v1/workspace/events/export${qs}`;
              }}
            />
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: MANAGE LECTURES & STAFF LEAVE                                */}
      {/* =================================================================== */}
      {activeTab === 'operations' && (
        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#22272B]">
                Staff Leave Requests (With Alternate Responsible)
              </h2>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    window.location.href = '/api/v1/workspace/leave-requests/import/template';
                  }}
                >
                  Leave CSV template
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setLeaveForm({
                      employee_id: lookups.employees[0]?.id ? String(lookups.employees[0].id) : '',
                      leave_type_id: lookups.leaveTypes[0]?.id
                        ? String(lookups.leaveTypes[0].id)
                        : '',
                      from_date: new Date().toISOString().slice(0, 10),
                      to_date: new Date().toISOString().slice(0, 10),
                      responsible_employee_id: lookups.employees[1]?.id
                        ? String(lookups.employees[1].id)
                        : '',
                      reason: '',
                    });
                    setIsLeaveSheetOpen(true);
                  }}
                >
                  Record staff leave
                </Button>
              </div>
            </div>
            <DataTable
              columns={leaveColumns}
              data={leaves}
              keyExtractor={(r) => r.id}
              onExport={() => {
                window.location.href = '/api/v1/workspace/leave-requests/export';
              }}
            />
          </div>

          <div className="space-y-3">
            <h2 className="text-base font-bold text-[#22272B]">Scheduled Class Sessions</h2>
            <DataTable
              columns={[
                { key: 'course_code', header: 'Course' },
                { key: 'course_title', header: 'Title' },
                { key: 'faculty_name', header: 'Faculty' },
                { key: 'session_type', header: 'Type' },
                {
                  key: 'held_on',
                  header: 'Date',
                  render: (r) => <span>{formatIstDate(r.held_on)}</span>,
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (r) => <Badge variant="info">{r.status}</Badge>,
                },
              ]}
              data={sessions}
              keyExtractor={(r) => r.id}
              onExport={() => {
                window.location.href = '/api/v1/workspace/class-sessions/export';
              }}
            />
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SIDE SHEETS                                                         */}
      {/* =================================================================== */}

      {/* Notice Detail Reader */}
      <SideSheet
        isOpen={Boolean(selectedNotice)}
        onClose={() => setSelectedNotice(null)}
        title={selectedNotice?.title || 'Notice Details'}
        subtitle={selectedNotice?.category || 'Campus Notice'}
      >
        <div className="space-y-3 text-sm text-[#22272B]">
          <div className="text-xs text-[#5D676E]">
            Published on {formatIstDate(selectedNotice?.published_at)}
          </div>
          <p className="leading-relaxed whitespace-pre-wrap">{selectedNotice?.body}</p>
        </div>
      </SideSheet>

      {/* Contact Us Support Sheet */}
      <SideSheet
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
        title="Contact Us – Campus ERP Support"
      >
        <form onSubmit={handleSubmitSupport} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
              Inquiry Type
            </label>
            <select
              value={supportForm.kind}
              onChange={(e) => setSupportForm((p) => ({ ...p, kind: e.target.value as any }))}
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            >
              <option value="question">Question</option>
              <option value="issue">Technical issue</option>
              <option value="enhancement">Feature request</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
              Subject
            </label>
            <input
              type="text"
              required
              value={supportForm.subject}
              onChange={(e) => setSupportForm((p) => ({ ...p, subject: e.target.value }))}
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
              Details
            </label>
            <textarea
              rows={4}
              required
              value={supportForm.body}
              onChange={(e) => setSupportForm((p) => ({ ...p, body: e.target.value }))}
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>
          <Button type="submit" variant="primary">
            Send support message
          </Button>
        </form>
      </SideSheet>

      {/* Post Notice Sheet */}
      <SideSheet
        isOpen={isNoticeSheetOpen}
        onClose={() => setIsNoticeSheetOpen(false)}
        title="Publish Campus Notice"
      >
        <form onSubmit={handleCreateNotice} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
              Category
            </label>
            <input
              type="text"
              value={noticeForm.category}
              onChange={(e) => setNoticeForm((p) => ({ ...p, category: e.target.value }))}
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
              Title
            </label>
            <input
              type="text"
              required
              value={noticeForm.title}
              onChange={(e) => setNoticeForm((p) => ({ ...p, title: e.target.value }))}
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
              Body
            </label>
            <textarea
              rows={4}
              value={noticeForm.body}
              onChange={(e) => setNoticeForm((p) => ({ ...p, body: e.target.value }))}
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>
          <Button type="submit" variant="primary">
            Publish notice
          </Button>
        </form>
      </SideSheet>

      {/* Schedule Event Sheet */}
      <SideSheet
        isOpen={isEventSheetOpen}
        onClose={() => setIsEventSheetOpen(false)}
        title="Schedule Campus Event"
      >
        <form onSubmit={handleCreateEvent} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
              Event Title
            </label>
            <input
              type="text"
              required
              value={eventForm.title}
              onChange={(e) => setEventForm((p) => ({ ...p, title: e.target.value }))}
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
              Venue
            </label>
            <input
              type="text"
              value={eventForm.venue}
              onChange={(e) => setEventForm((p) => ({ ...p, venue: e.target.value }))}
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
              Registration Fee (INR)
            </label>
            <input
              type="text"
              value={eventForm.fee_amount}
              onChange={(e) => setEventForm((p) => ({ ...p, fee_amount: e.target.value }))}
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>
          <Button type="submit" variant="primary">
            Schedule event
          </Button>
        </form>
      </SideSheet>

      {/* Record Leave Request Sheet */}
      <SideSheet
        isOpen={isLeaveSheetOpen}
        onClose={() => setIsLeaveSheetOpen(false)}
        title="Submit Leave Request (With Alternate Responsible)"
      >
        <form onSubmit={handleCreateLeave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
              Employee on Leave
            </label>
            <select
              required
              value={leaveForm.employee_id}
              onChange={(e) => setLeaveForm((p) => ({ ...p, employee_id: e.target.value }))}
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            >
              {lookups.employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name} ({emp.employee_code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
              Leave Type
            </label>
            <select
              required
              value={leaveForm.leave_type_id}
              onChange={(e) => setLeaveForm((p) => ({ ...p, leave_type_id: e.target.value }))}
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            >
              {lookups.leaveTypes.map((lt) => (
                <option key={lt.id} value={lt.id}>
                  {lt.name} ({lt.code})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                From Date
              </label>
              <input
                type="date"
                required
                value={leaveForm.from_date}
                onChange={(e) => setLeaveForm((p) => ({ ...p, from_date: e.target.value }))}
                className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                To Date
              </label>
              <input
                type="date"
                required
                value={leaveForm.to_date}
                onChange={(e) => setLeaveForm((p) => ({ ...p, to_date: e.target.value }))}
                className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
              Alternate Responsible Faculty
            </label>
            <select
              value={leaveForm.responsible_employee_id}
              onChange={(e) =>
                setLeaveForm((p) => ({ ...p, responsible_employee_id: e.target.value }))
              }
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            >
              <option value="">None</option>
              {lookups.employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name} ({emp.employee_code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
              Reason
            </label>
            <textarea
              rows={2}
              value={leaveForm.reason}
              onChange={(e) => setLeaveForm((p) => ({ ...p, reason: e.target.value }))}
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>
          <Button type="submit" variant="primary">
            Submit leave request
          </Button>
        </form>
      </SideSheet>
    </div>
  );
}
