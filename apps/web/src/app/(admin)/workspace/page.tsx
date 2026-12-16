'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  PageHeader,
  Button,
  Badge,
  SideSheet,
  Dialog,
  DataTable,
  FilterBar,
  EmptyState,
  Column,
} from '@campus-erp/ui';

type TabKey = 'dashboard' | 'bookmarks' | 'recognitions' | 'announcements' | 'settings';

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

export default function WorkspacePage() {
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // 1. Dashboard state
  const [dashboard, setDashboard] = useState<any>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);

  // 2. Bookmarks tab state
  const [bookmarks, setBookmarks] = useState<any[]>([]);
  const [bookmarksTotal, setBookmarksTotal] = useState(0);
  const [bookmarkLimit, setBookmarkLimit] = useState(20);
  const [bookmarkCount, setBookmarkCount] = useState(0);
  const [bookmarkSearch, setBookmarkSearch] = useState('');
  const [bookmarkSortBy, setBookmarkSortBy] = useState('sort_order');
  const [bookmarkSortDir, setBookmarkSortDir] = useState<'asc' | 'desc'>('asc');
  const [bookmarkPage, setBookmarkPage] = useState(1);
  const [bookmarkCols, setBookmarkCols] = useState<Record<string, boolean>>({
    sort_order: true,
    title: true,
    target: true,
    actions: true,
  });
  const [isBookmarkSheetOpen, setIsBookmarkSheetOpen] = useState(false);
  const [editingBookmark, setEditingBookmark] = useState<any | null>(null);
  const [bookmarkForm, setBookmarkForm] = useState({ title: '', target: '/institute-settings', sort_order: 1 });
  const [deletingBookmark, setDeletingBookmark] = useState<any | null>(null);
  const [isBookmarkImportOpen, setIsBookmarkImportOpen] = useState(false);
  const [bookmarkImportJson, setBookmarkImportJson] = useState(
    '[{"title": "Student Details", "target": "/student-details", "sort_order": 5}]'
  );
  const [bookmarkImportResult, setBookmarkImportResult] = useState<any | null>(null);

  // 3. Recognition Posts tab state
  const [recognitions, setRecognitions] = useState<any[]>([]);
  const [recognitionsTotal, setRecognitionsTotal] = useState(0);
  const [recSearch, setRecSearch] = useState('');
  const [recPersonType, setRecPersonType] = useState<'all' | 'employee' | 'student'>('all');
  const [recKind, setRecKind] = useState('all');
  const [recStatus, setRecStatus] = useState('all');
  const [recSortBy, setRecSortBy] = useState('posted_at');
  const [recSortDir, setRecSortDir] = useState<'asc' | 'desc'>('desc');
  const [recPage, setRecPage] = useState(1);
  const [recCols, setRecCols] = useState<Record<string, boolean>>({
    person_name: true,
    person_type: true,
    kind: true,
    title: true,
    status: true,
    posted_at: true,
    actions: true,
  });
  const [peopleList, setPeopleList] = useState<any[]>([]);
  const [isRecSheetOpen, setIsRecSheetOpen] = useState(false);
  const [editingRec, setEditingRec] = useState<any | null>(null);
  const [recForm, setRecForm] = useState({
    person_id: '',
    kind: 'award' as 'award' | 'appreciation' | 'birthday' | 'work_anniversary',
    title: '',
    body: '',
  });
  const [deletingRec, setDeletingRec] = useState<any | null>(null);
  const [isRecImportOpen, setIsRecImportOpen] = useState(false);
  const [recImportJson, setRecImportJson] = useState(
    '[{"person_email": "faculty1@demo_auto.edu", "kind": "appreciation", "title": "Curriculum Innovation Lead", "body": "Designed NEP 2020 multidisciplinary electives"}]'
  );
  const [recImportResult, setRecImportResult] = useState<any | null>(null);

  // 4. Platform Announcements tab state
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [announcementsTotal, setAnnouncementsTotal] = useState(0);
  const [annSearch, setAnnSearch] = useState('');
  const [annAudience, setAnnAudience] = useState('');
  const [annActiveOnly, setAnnActiveOnly] = useState(false);
  const [annPage, setAnnPage] = useState(1);
  const [annCols, setAnnCols] = useState<Record<string, boolean>>({
    title: true,
    audience: true,
    starts_at: true,
    ends_at: true,
    link: true,
  });

  // 5. Settings & Print Digest state
  const [settingsForm, setSettingsForm] = useState({
    bookmarkLimit: 20,
    celebrationLookaheadDays: 7,
    showAnnouncements: true,
    showEmployeeCelebrations: true,
    showStudentCelebrations: true,
    showQuickLinks: true,
  });
  const [digestData, setDigestData] = useState<any>(null);
  const [templateForm, setTemplateForm] = useState({
    name: 'Campus Celebrations & Announcements Digest',
    orientation: 'portrait' as 'portrait' | 'landscape',
    body_html: '',
  });
  const [pdfJobNotice, setPdfJobNotice] = useState<string | null>(null);

  const flashSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true);
    try {
      const res = await fetch('/api/v1/workspace/dashboard');
      if (res.ok) {
        const data = await res.json();
        setDashboard(data);
        if (data.settings) {
          setSettingsForm(data.settings);
          setBookmarkLimit(data.settings.bookmarkLimit ?? 20);
        }
        if (data.bookmarkMeta) {
          setBookmarkCount(data.bookmarkMeta.count ?? 0);
        }
      }
    } catch {
      // ignore offline mock gaps
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  const loadBookmarks = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (bookmarkSearch) qs.set('search', bookmarkSearch);
      qs.set('sort_by', bookmarkSortBy);
      qs.set('sort_dir', bookmarkSortDir);
      qs.set('page', String(bookmarkPage));
      qs.set('limit', '20');
      const res = await fetch(`/api/v1/workspace/bookmarks?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setBookmarks(data.data || []);
        setBookmarksTotal(data.total || 0);
        if (data.bookmarkLimit) setBookmarkLimit(data.bookmarkLimit);
        if (data.bookmarkCount !== undefined) setBookmarkCount(data.bookmarkCount);
      }
    } catch {
      // ignore
    }
  }, [bookmarkSearch, bookmarkSortBy, bookmarkSortDir, bookmarkPage]);

  const loadRecognitions = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (recSearch) qs.set('search', recSearch);
      if (recPersonType !== 'all') qs.set('person_type', recPersonType);
      if (recKind !== 'all') qs.set('kind', recKind);
      if (recStatus !== 'all') qs.set('status', recStatus);
      qs.set('sort_by', recSortBy);
      qs.set('sort_dir', recSortDir);
      qs.set('page', String(recPage));
      qs.set('limit', '20');

      const [recRes, pplRes] = await Promise.all([
        fetch(`/api/v1/workspace/recognition-posts?${qs.toString()}`),
        fetch('/api/v1/workspace/people'),
      ]);
      if (recRes.ok) {
        const data = await recRes.json();
        setRecognitions(data.data || []);
        setRecognitionsTotal(data.total || 0);
      }
      if (pplRes.ok) {
        setPeopleList(await pplRes.json());
      }
    } catch {
      // ignore
    }
  }, [recSearch, recPersonType, recKind, recStatus, recSortBy, recSortDir, recPage]);

  const loadAnnouncements = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (annSearch) qs.set('search', annSearch);
      if (annAudience) qs.set('audience', annAudience);
      if (annActiveOnly) qs.set('active_only', 'true');
      qs.set('page', String(annPage));
      qs.set('limit', '20');
      const res = await fetch(`/api/v1/workspace/announcements?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setAnnouncements(data.data || []);
        setAnnouncementsTotal(data.total || 0);
      }
    } catch {
      // ignore
    }
  }, [annSearch, annAudience, annActiveOnly, annPage]);

  const loadSettingsAndDigest = useCallback(async () => {
    try {
      const [sRes, dRes] = await Promise.all([
        fetch('/api/v1/workspace/settings'),
        fetch('/api/v1/workspace/templates/digest'),
      ]);
      if (sRes.ok) {
        const s = await sRes.json();
        setSettingsForm(s);
        setBookmarkLimit(s.bookmarkLimit ?? 20);
      }
      if (dRes.ok) {
        const d = await dRes.json();
        setDigestData(d);
        if (d.template) {
          setTemplateForm({
            name: d.template.name || 'Campus Celebrations & Announcements Digest',
            orientation: d.template.orientation || 'portrait',
            body_html: d.template.body_html || '',
          });
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (activeTab === 'bookmarks') loadBookmarks();
    if (activeTab === 'recognitions') loadRecognitions();
    if (activeTab === 'announcements') loadAnnouncements();
    if (activeTab === 'settings') loadSettingsAndDigest();
  }, [activeTab, loadBookmarks, loadRecognitions, loadAnnouncements, loadSettingsAndDigest]);

  // --- Bookmark Actions ---
  const handleOpenCreateBookmark = (preset?: { title: string; target: string }) => {
    setEditingBookmark(null);
    setBookmarkForm({
      title: preset?.title || '',
      target: preset?.target || '/institute-settings',
      sort_order: bookmarkCount + 1,
    });
    setIsBookmarkSheetOpen(true);
  };

  const handleSaveBookmark = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const url = editingBookmark
        ? `/api/v1/workspace/bookmarks/${editingBookmark.id}`
        : '/api/v1/workspace/bookmarks';
      const method = editingBookmark ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: bookmarkForm.title,
          target: bookmarkForm.target,
          sort_order: Number(bookmarkForm.sort_order),
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.message || body.detail || body.title || 'Could not save bookmark');
      }
      setIsBookmarkSheetOpen(false);
      flashSuccess(editingBookmark ? 'Bookmark updated.' : 'Bookmark pinned to My Workspace.');
      loadDashboard();
      loadBookmarks();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeleteBookmark = async () => {
    if (!deletingBookmark) return;
    try {
      const res = await fetch(`/api/v1/workspace/bookmarks/${deletingBookmark.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Could not remove bookmark');
      setDeletingBookmark(null);
      flashSuccess('Bookmark removed.');
      loadDashboard();
      loadBookmarks();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleMoveBookmark = async (items: any[], idx: number, direction: -1 | 1) => {
    const swapIdx = idx + direction;
    if (swapIdx < 0 || swapIdx >= items.length) return;
    const reordered = [...items];
    const tmp = reordered[idx];
    reordered[idx] = reordered[swapIdx];
    reordered[swapIdx] = tmp;
    await fetch('/api/v1/workspace/bookmarks/reorder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderedIds: reordered.map((b) => b.id) }),
    });
    loadDashboard();
    loadBookmarks();
  };

  const handleImportBookmarks = async () => {
    setError(null);
    try {
      const parsed = JSON.parse(bookmarkImportJson);
      const res = await fetch('/api/v1/workspace/bookmarks/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: parsed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Import failed');
      setBookmarkImportResult(data);
      loadBookmarks();
      loadDashboard();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // --- Recognition Post Actions ---
  const handleSaveRecognition = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const url = editingRec
        ? `/api/v1/workspace/recognition-posts/${editingRec.id}`
        : '/api/v1/workspace/recognition-posts';
      const method = editingRec ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(recForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not save recognition post');
      setIsRecSheetOpen(false);
      flashSuccess(
        editingRec
          ? 'Recognition post updated.'
          : 'Recognition post submitted to workflow for approval.'
      );
      loadRecognitions();
      loadDashboard();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleReviewRecognition = async (id: string, action: 'approve' | 'decline' | 'deactivate') => {
    setError(null);
    try {
      const res = await fetch(`/api/v1/workspace/recognition-posts/${id}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ remark: `Action: ${action} from My Workspace` }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || `Could not ${action} recognition post`);
      flashSuccess(`Recognition post ${action}d.`);
      loadRecognitions();
      loadDashboard();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeleteRecognition = async () => {
    if (!deletingRec) return;
    try {
      const res = await fetch(`/api/v1/workspace/recognition-posts/${deletingRec.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Could not delete recognition post');
      setDeletingRec(null);
      flashSuccess('Recognition post deleted.');
      loadRecognitions();
      loadDashboard();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleImportRecognitions = async () => {
    setError(null);
    try {
      const parsed = JSON.parse(recImportJson);
      const res = await fetch('/api/v1/workspace/recognition-posts/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: parsed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Import failed');
      setRecImportResult(data);
      loadRecognitions();
      loadDashboard();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // --- Notification Actions ---
  const handleMarkNotificationRead = async (id: string) => {
    await fetch(`/api/v1/workspace/notifications/${id}/read`, { method: 'POST' });
    loadDashboard();
  };

  const handleMarkAllNotificationsRead = async () => {
    await fetch('/api/v1/workspace/notifications/read-all', { method: 'POST' });
    flashSuccess('All workspace notifications marked as read.');
    loadDashboard();
  };

  // --- Settings & Print Digest Actions ---
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/v1/workspace/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...settingsForm,
          bookmarkLimit: Number(settingsForm.bookmarkLimit),
          celebrationLookaheadDays: Number(settingsForm.celebrationLookaheadDays),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not update workspace settings');
      setSettingsForm(data);
      setBookmarkLimit(data.bookmarkLimit);
      flashSuccess(`Workspace settings saved. Bookmark limit is now ${data.bookmarkLimit}.`);
      loadDashboard();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/v1/workspace/templates/digest', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(templateForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not update digest template');
      setDigestData(data);
      flashSuccess('Workspace print digest template updated.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleRenderPdf = async () => {
    setError(null);
    try {
      const res = await fetch('/api/v1/workspace/templates/render-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: templateForm.name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not queue PDF');
      setPdfJobNotice(
        `Queued PDF render job ${data.jobId} using template "${data.templateName}" (${data.generatedAt}).`
      );
    } catch (err: any) {
      setError(err.message);
    }
  };

  // --- Table Column Definitions ---
  const allBookmarkColumns: Column<any>[] = [
    { key: 'sort_order', header: 'Order' },
    {
      key: 'title',
      header: 'Bookmark Title',
      render: (r) => <span className="font-semibold text-[#22272B]">{r.title}</span>,
    },
    {
      key: 'target',
      header: 'Target Link',
      render: (r) => (
        <a
          href={r.target}
          className="text-[#1E3A5F] font-mono text-xs underline hover:text-[#23362F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] rounded"
        >
          {r.target}
        </a>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setEditingBookmark(r);
              setBookmarkForm({ title: r.title, target: r.target, sort_order: r.sort_order });
              setIsBookmarkSheetOpen(true);
            }}
          >
            Edit
          </Button>
          <Button variant="quiet" size="sm" onClick={() => setDeletingBookmark(r)}>
            Remove
          </Button>
        </div>
      ),
    },
  ];

  const allRecognitionColumns: Column<any>[] = [
    {
      key: 'person_name',
      header: 'Person',
      render: (r) => (
        <div>
          <div className="font-semibold text-[#22272B]">{r.person_name}</div>
          <div className="text-xs text-[#5D676E]">
            {r.employee_code || r.admission_no || r.person_email || ''}
          </div>
        </div>
      ),
    },
    {
      key: 'person_type',
      header: 'Category',
      render: (r) => (
        <Badge variant={r.person_type === 'employee' ? 'info' : 'attention'}>
          {r.person_type === 'employee' ? 'Employee' : 'Student'}
        </Badge>
      ),
    },
    {
      key: 'kind',
      header: 'Kind',
      render: (r) => <span className="capitalize">{String(r.kind).replace('_', ' ')}</span>,
    },
    {
      key: 'title',
      header: 'Celebration / Achievement',
      render: (r) => (
        <div>
          <div className="font-medium text-[#22272B]">{r.title}</div>
          {r.body && <div className="text-xs text-[#5D676E] line-clamp-1">{r.body}</div>}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => {
        const variant =
          r.status === 'approved'
            ? 'success'
            : r.status === 'pending'
            ? 'attention'
            : r.status === 'declined'
            ? 'danger'
            : 'neutral';
        return <Badge variant={variant}>{r.status}</Badge>;
      },
    },
    {
      key: 'posted_at',
      header: 'Posted On',
      render: (r) => <span>{formatIstDate(r.posted_at)}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          {r.status === 'pending' && (
            <>
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleReviewRecognition(r.id, 'approve')}
              >
                Approve
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleReviewRecognition(r.id, 'decline')}
              >
                Decline
              </Button>
            </>
          )}
          {r.status === 'approved' && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleReviewRecognition(r.id, 'deactivate')}
            >
              Deactivate
            </Button>
          )}
          <Button
            variant="quiet"
            size="sm"
            onClick={() => {
              setEditingRec(r);
              setRecForm({
                person_id: String(r.person_id),
                kind: r.kind,
                title: r.title,
                body: r.body || '',
              });
              setIsRecSheetOpen(true);
            }}
          >
            Edit
          </Button>
          <Button variant="quiet" size="sm" onClick={() => setDeletingRec(r)}>
            Delete
          </Button>
        </div>
      ),
    },
  ];

  const allAnnouncementColumns: Column<any>[] = [
    {
      key: 'title',
      header: 'Announcement',
      render: (r) => (
        <div>
          {r.link ? (
            <a
              href={r.link}
              className="font-semibold text-[#1E3A5F] underline hover:text-[#23362F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] rounded"
            >
              {r.title} &rarr;
            </a>
          ) : (
            <span className="font-semibold text-[#22272B]">{r.title}</span>
          )}
          {r.body && <p className="text-xs text-[#5D676E] mt-0.5">{r.body}</p>}
        </div>
      ),
    },
    {
      key: 'audience',
      header: 'Audience',
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          {(r.audience || []).map((aud: string) => (
            <Badge key={aud} variant="neutral">
              {aud}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: 'starts_at',
      header: 'Starts',
      render: (r) => <span>{formatIstDate(r.starts_at)}</span>,
    },
    {
      key: 'ends_at',
      header: 'Ends',
      render: (r) => <span>{r.ends_at ? formatIstDate(r.ends_at) : 'Ongoing'}</span>,
    },
    {
      key: 'link',
      header: 'Action Link',
      render: (r) =>
        r.link ? (
          <a
            href={r.link}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A5F] bg-[#E6ECF3] px-2.5 py-1 rounded hover:bg-[#d5e0ec] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
          >
            Open link
          </a>
        ) : (
          <span className="text-xs text-[#5D676E]">Info only</span>
        ),
    },
  ];

  const empCelebrations = dashboard?.employeeCelebrations || {
    birthdays: [],
    workAnniversaries: [],
    recognitions: [],
    totalCount: 0,
  };
  const studCelebrations = dashboard?.studentCelebrations || {
    birthdays: [],
    recognitions: [],
    totalCount: 0,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Workspace"
        purpose="Your signed-in home page: clickable latest announcements, pinned bookmarks, separate employee and student celebrations, and quick module links"
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.location.href = '/workspace/summary';
                }
              }}
            >
              Summary Page
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.location.href = '/workspace/security-testing';
                }
              }}
            >
              Security & Compliance
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setEditingRec(null);
                setRecForm({
                  person_id: peopleList[0]?.person_id ? String(peopleList[0].person_id) : '',
                  kind: 'award',
                  title: '',
                  body: '',
                });
                if (peopleList.length === 0) loadRecognitions();
                setIsRecSheetOpen(true);
              }}
            >
              Submit recognition
            </Button>
            <Button variant="primary" size="md" onClick={() => handleOpenCreateBookmark()}>
              Pin bookmark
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

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Workspace sections"
        className="flex flex-wrap gap-1 border-b border-[#D5DBD7] pb-2"
      >
        {[
          { key: 'dashboard', label: 'Workspace Dashboard' },
          { key: 'bookmarks', label: `Bookmarks (${bookmarkCount}/${bookmarkLimit})` },
          { key: 'recognitions', label: 'Celebrations & Recognition' },
          { key: 'announcements', label: 'Latest Announcements' },
          { key: 'settings', label: 'Settings & Print Digest' },
        ].map((tab) => (
          <button
            key={tab.key}
            role="tab"
            aria-selected={activeTab === tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key as TabKey)}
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
      {/* TAB 1: WORKSPACE DASHBOARD                                          */}
      {/* =================================================================== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {dashboardLoading && !dashboard ? (
            <div className="bg-white border border-[#D5DBD7] rounded-md p-10 text-center text-sm text-[#5D676E]">
              Loading your workspace...
            </div>
          ) : (
            <>
              {/* Summary Strip (My Workspace – Dashboard Enhancement) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="bg-white border border-[#D5DBD7] rounded-md p-4">
                  <div className="text-xs font-semibold text-[#5D676E] uppercase">Active Students</div>
                  <div className="text-2xl font-bold text-[#22272B] mt-1">
                    {dashboard?.summary?.activeStudents ?? 0}
                  </div>
                </div>
                <div className="bg-white border border-[#D5DBD7] rounded-md p-4">
                  <div className="text-xs font-semibold text-[#5D676E] uppercase">Active Staff</div>
                  <div className="text-2xl font-bold text-[#22272B] mt-1">
                    {dashboard?.summary?.totalStaff ?? 0}
                  </div>
                </div>
                <div className="bg-white border border-[#D5DBD7] rounded-md p-4">
                  <div className="text-xs font-semibold text-[#5D676E] uppercase">Departments & Programs</div>
                  <div className="text-2xl font-bold text-[#22272B] mt-1">
                    {dashboard?.summary?.activeDepartments ?? 0} / {dashboard?.summary?.activePrograms ?? 0}
                  </div>
                </div>
                <div className="bg-white border border-[#D5DBD7] rounded-md p-4">
                  <div className="text-xs font-semibold text-[#5D676E] uppercase">Bookmark Capacity</div>
                  <div className="text-2xl font-bold text-[#1E3A5F] mt-1">
                    {dashboard?.bookmarkMeta?.count ?? 0} / {dashboard?.bookmarkMeta?.limit ?? 20}
                  </div>
                </div>
                <div className="bg-white border border-[#D5DBD7] rounded-md p-4 col-span-2 sm:col-span-1">
                  <div className="text-xs font-semibold text-[#5D676E] uppercase">Academic Year</div>
                  <div className="text-lg font-bold text-[#22272B] mt-1">
                    {dashboard?.summary?.currentAcademicYear?.label || '2026-27'}
                  </div>
                  {(dashboard?.summary?.pendingRecognitions ?? 0) > 0 && (
                    <Badge variant="attention">
                      {dashboard.summary.pendingRecognitions} pending approval
                    </Badge>
                  )}
                </div>
              </div>

              {/* Row 1: Clickable Latest Announcements + My Pinned Bookmarks */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Clickable Latest Announcements */}
                <section
                  aria-label="Latest Announcements"
                  className="lg:col-span-7 bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
                    <div>
                      <h2 className="text-base font-bold text-[#22272B]">
                        Latest Announcements
                      </h2>
                      <p className="text-xs text-[#5D676E]">
                        Click any announcement title or action link to open the target screen
                      </p>
                    </div>
                    <Badge variant="info">Platform broadcast</Badge>
                  </div>

                  {(dashboard?.announcements || []).length === 0 ? (
                    <EmptyState
                      title="No active announcements"
                      description="Platform-wide updates and academic readiness notices will appear here when published."
                    />
                  ) : (
                    <ul className="divide-y divide-[#D5DBD7]">
                      {(dashboard?.announcements || []).map((ann: any) => (
                        <li key={ann.id} className="py-3 first:pt-0 last:pb-0">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                            <div className="space-y-1">
                              {ann.link ? (
                                <a
                                  href={ann.link}
                                  className="text-sm font-bold text-[#1E3A5F] hover:underline focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] rounded inline-flex items-center gap-1"
                                >
                                  <span>{ann.title}</span>
                                  <span aria-hidden="true">&rarr;</span>
                                </a>
                              ) : (
                                <h3 className="text-sm font-bold text-[#22272B]">{ann.title}</h3>
                              )}
                              {ann.body && <p className="text-xs text-[#5D676E]">{ann.body}</p>}
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <span className="text-[11px] text-[#5D676E]">
                                  Published {formatIstDate(ann.starts_at)}
                                </span>
                                {(ann.audience || []).map((a: string) => (
                                  <Badge key={a} variant="neutral">
                                    {a}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                            {ann.link && (
                              <a
                                href={ann.link}
                                className="shrink-0 text-xs font-semibold text-[#1E3A5F] bg-[#E6ECF3] px-3 py-1.5 rounded hover:bg-[#d6e1ee] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
                              >
                                Open
                              </a>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* My Pinned Bookmarks (Increased Bookmark Limit) */}
                <section
                  aria-label="Pinned Bookmarks"
                  className="lg:col-span-5 bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
                    <div>
                      <h2 className="text-base font-bold text-[#22272B]">My Bookmarks</h2>
                      <p className="text-xs text-[#5D676E]">
                        {dashboard?.bookmarkMeta?.count ?? 0} of {dashboard?.bookmarkMeta?.limit ?? 20} slots used (
                        {dashboard?.bookmarkMeta?.remaining ?? 20} remaining)
                      </p>
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => handleOpenCreateBookmark()}>
                      Pin bookmark
                    </Button>
                  </div>

                  {(dashboard?.bookmarks || []).length === 0 ? (
                    <EmptyState
                      title="No bookmarks pinned yet"
                      description="Pin your frequently visited screens for one-click access from My Workspace."
                      actionLabel="Pin first bookmark"
                      onAction={() => handleOpenCreateBookmark()}
                    />
                  ) : (
                    <ul className="space-y-2">
                      {(dashboard?.bookmarks || []).map((bm: any, idx: number, arr: any[]) => (
                        <li
                          key={bm.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded border border-[#D5DBD7] bg-[#F4F6F3]/60 hover:bg-[#F4F6F3]"
                        >
                          <a
                            href={bm.target}
                            className="flex-1 min-w-0 focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] rounded"
                          >
                            <div className="text-sm font-semibold text-[#1E3A5F] truncate hover:underline">
                              {bm.title}
                            </div>
                            <div className="text-[11px] font-mono text-[#5D676E] truncate">
                              {bm.target}
                            </div>
                          </a>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label={`Move ${bm.title} up`}
                              disabled={idx === 0}
                              onClick={() => handleMoveBookmark(arr, idx, -1)}
                              className="px-1.5 py-1 text-xs border border-[#D5DBD7] rounded bg-white disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
                            >
                              &uarr;
                            </button>
                            <button
                              type="button"
                              aria-label={`Move ${bm.title} down`}
                              disabled={idx === arr.length - 1}
                              onClick={() => handleMoveBookmark(arr, idx, 1)}
                              className="px-1.5 py-1 text-xs border border-[#D5DBD7] rounded bg-white disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
                            >
                              &darr;
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove ${bm.title}`}
                              onClick={() => setDeletingBookmark(bm)}
                              className="px-2 py-1 text-xs text-[#B42318] hover:bg-[#FCE9E7] rounded focus:outline-none focus:ring-2 focus:ring-[#B42318]"
                            >
                              Remove
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              {/* Row 2: Separate Employee and Student Celebration Widgets */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Widget A: Employee Celebrations Widget */}
                <section
                  aria-label="Employee Celebrations Widget"
                  data-testid="employee-celebrations-widget"
                  className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
                    <div>
                      <h2 className="text-base font-bold text-[#22272B]">
                        Employee Celebrations
                      </h2>
                      <p className="text-xs text-[#5D676E]">
                        Faculty and staff birthdays, work anniversaries, and peer awards
                      </p>
                    </div>
                    <Badge variant="success">{empCelebrations.totalCount} active</Badge>
                  </div>

                  {empCelebrations.totalCount === 0 ? (
                    <EmptyState
                      title="No employee celebrations this week"
                      description="Submit an award or appreciation post to celebrate a colleague."
                    />
                  ) : (
                    <div className="space-y-3">
                      {empCelebrations.birthdays.map((b: any) => (
                        <div
                          key={`emp-bday-${b.person_id}`}
                          className="p-3 rounded border border-[#D5DBD7] bg-[#FBF1DA]/50 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="text-sm font-bold text-[#22272B]">{b.full_name}</div>
                            <div className="text-xs text-[#5D676E]">
                              {b.designation} {b.department_name ? `• ${b.department_name}` : ''}
                            </div>
                          </div>
                          <Badge variant="attention">
                            {b.is_today ? 'Birthday today' : `Birthday in ${b.days_away}d`}
                          </Badge>
                        </div>
                      ))}

                      {empCelebrations.workAnniversaries.map((w: any) => (
                        <div
                          key={`emp-anniv-${w.person_id}`}
                          className="p-3 rounded border border-[#D5DBD7] bg-[#E5F3EB]/60 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="text-sm font-bold text-[#22272B]">{w.full_name}</div>
                            <div className="text-xs text-[#5D676E]">
                              {w.designation} {w.department_name ? `• ${w.department_name}` : ''}
                            </div>
                          </div>
                          <Badge variant="success">
                            {w.years_completed} yr{w.years_completed === 1 ? '' : 's'} service
                          </Badge>
                        </div>
                      ))}

                      {empCelebrations.recognitions.map((r: any) => (
                        <div
                          key={`emp-rec-${r.id}`}
                          className="p-3 rounded border border-[#D5DBD7] bg-white space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[#22272B]">{r.title}</span>
                            <Badge variant="info">{String(r.kind).replace('_', ' ')}</Badge>
                          </div>
                          <div className="text-xs font-medium text-[#1E3A5F]">
                            {r.full_name} {r.department_name ? `(${r.department_name})` : ''}
                          </div>
                          {r.body && <p className="text-xs text-[#5D676E]">{r.body}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Widget B: Student Celebrations Widget */}
                <section
                  aria-label="Student Celebrations Widget"
                  data-testid="student-celebrations-widget"
                  className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
                    <div>
                      <h2 className="text-base font-bold text-[#22272B]">
                        Student Celebrations
                      </h2>
                      <p className="text-xs text-[#5D676E]">
                        Student birthdays, academic honors, hackathon wins, and campus achievements
                      </p>
                    </div>
                    <Badge variant="attention">{studCelebrations.totalCount} active</Badge>
                  </div>

                  {studCelebrations.totalCount === 0 ? (
                    <EmptyState
                      title="No student celebrations this week"
                      description="Submit a student achievement or appreciation post to feature it here."
                    />
                  ) : (
                    <div className="space-y-3">
                      {studCelebrations.birthdays.map((b: any) => (
                        <div
                          key={`stud-bday-${b.person_id}`}
                          className="p-3 rounded border border-[#D5DBD7] bg-[#FBF1DA]/50 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="text-sm font-bold text-[#22272B]">{b.full_name}</div>
                            <div className="text-xs text-[#5D676E]">
                              {b.admission_no} {b.program_name ? `• ${b.program_name}` : ''}
                            </div>
                          </div>
                          <Badge variant="attention">
                            {b.is_today ? 'Birthday today' : `Birthday in ${b.days_away}d`}
                          </Badge>
                        </div>
                      ))}

                      {studCelebrations.recognitions.map((r: any) => (
                        <div
                          key={`stud-rec-${r.id}`}
                          className="p-3 rounded border border-[#D5DBD7] bg-white space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[#22272B]">{r.title}</span>
                            <Badge variant="info">{String(r.kind).replace('_', ' ')}</Badge>
                          </div>
                          <div className="text-xs font-medium text-[#1E3A5F]">
                            {r.full_name} ({r.admission_no})
                          </div>
                          {r.body && <p className="text-xs text-[#5D676E]">{r.body}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Row 3: Quick Links into Modules + Workspace Notifications */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Quick Links into Modules */}
                <section
                  aria-label="Quick Links into Modules"
                  className="lg:col-span-7 bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4"
                >
                  <div className="border-b border-[#D5DBD7] pb-3">
                    <h2 className="text-base font-bold text-[#22272B]">Quick Links into Modules</h2>
                    <p className="text-xs text-[#5D676E]">
                      Modules switched on for your college that your account is permitted to open
                    </p>
                  </div>

                  {(dashboard?.quickLinks || []).length === 0 ? (
                    <EmptyState
                      title="No module quick links available"
                      description="Contact your college administrator to request module access."
                    />
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(dashboard?.quickLinks || []).map((ql: any) => (
                        <div
                          key={ql.code}
                          className="p-3 rounded border border-[#D5DBD7] flex items-center justify-between gap-2 hover:border-[#1E3A5F] transition-colors"
                        >
                          <a
                            href={ql.path}
                            className="min-w-0 flex-1 focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] rounded"
                          >
                            <div className="text-sm font-semibold text-[#1E3A5F] truncate hover:underline">
                              {ql.name}
                            </div>
                            <div className="text-[11px] uppercase tracking-wider text-[#5D676E]">
                              {ql.suite}
                            </div>
                          </a>
                          {!ql.isBookmarked ? (
                            <Button
                              variant="quiet"
                              size="sm"
                              onClick={() =>
                                handleOpenCreateBookmark({ title: ql.name, target: ql.path })
                              }
                            >
                              Pin
                            </Button>
                          ) : (
                            <Badge variant="neutral">Pinned</Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Notifications */}
                <section
                  aria-label="Recent Notifications"
                  className="lg:col-span-5 bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-[#22272B]">Notifications</h2>
                      <Badge
                        variant={
                          (dashboard?.notifications?.unreadCount ?? 0) > 0 ? 'attention' : 'neutral'
                        }
                      >
                        {dashboard?.notifications?.unreadCount ?? 0} unread
                      </Badge>
                    </div>
                    {(dashboard?.notifications?.unreadCount ?? 0) > 0 && (
                      <Button variant="quiet" size="sm" onClick={handleMarkAllNotificationsRead}>
                        Mark all read
                      </Button>
                    )}
                  </div>

                  {(dashboard?.notifications?.items || []).length === 0 ? (
                    <EmptyState
                      title="You are all caught up"
                      description="Approval alerts and module notifications will appear here."
                    />
                  ) : (
                    <ul className="divide-y divide-[#D5DBD7]">
                      {(dashboard?.notifications?.items || []).map((n: any) => (
                        <li
                          key={n.id}
                          className={`py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2 ${
                            !n.is_read ? 'bg-[#E6ECF3]/30 -mx-2 px-2 rounded' : ''
                          }`}
                        >
                          <div className="space-y-0.5">
                            {n.link ? (
                              <a
                                href={n.link}
                                className="text-xs font-bold text-[#1E3A5F] hover:underline"
                              >
                                {n.title}
                              </a>
                            ) : (
                              <div className="text-xs font-bold text-[#22272B]">{n.title}</div>
                            )}
                            {n.body && <p className="text-xs text-[#5D676E]">{n.body}</p>}
                            <span className="text-[11px] text-[#5D676E]">
                              {formatIstDate(n.sent_at)}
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
              </div>
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: BOOKMARKS MANAGEMENT                                         */}
      {/* =================================================================== */}
      {activeTab === 'bookmarks' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#D5DBD7] rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-[#22272B]">
                Bookmark Capacity: {bookmarkCount} / {bookmarkLimit} used
              </div>
              <p className="text-xs text-[#5D676E]">
                Configured via Workspace module settings (default 20; increase anytime under Settings & Print Digest).
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  window.location.href = '/api/v1/workspace/bookmarks/import/template';
                }}
              >
                Download template
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setBookmarkImportResult(null);
                  setIsBookmarkImportOpen(true);
                }}
              >
                Import bookmarks
              </Button>
              <Button variant="primary" size="sm" onClick={() => handleOpenCreateBookmark()}>
                Pin bookmark
              </Button>
            </div>
          </div>

          <FilterBar
            search={bookmarkSearch}
            onSearchChange={(val) => {
              setBookmarkSearch(val);
              setBookmarkPage(1);
            }}
            searchPlaceholder="Search bookmarks by title or path..."
            hasActiveFilters={Boolean(bookmarkSearch)}
            onClear={() => setBookmarkSearch('')}
          >
            <select
              aria-label="Sort bookmarks by"
              value={bookmarkSortBy}
              onChange={(e) => setBookmarkSortBy(e.target.value)}
              className="text-xs border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white text-[#22272B]"
            >
              <option value="sort_order">Sort: Display order</option>
              <option value="title">Sort: Title</option>
            </select>
            <select
              aria-label="Sort direction"
              value={bookmarkSortDir}
              onChange={(e) => setBookmarkSortDir(e.target.value as 'asc' | 'desc')}
              className="text-xs border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white text-[#22272B]"
            >
              <option value="asc">Ascending</option>
              <option value="desc">Descending</option>
            </select>
            <div className="flex items-center gap-2 text-xs text-[#5D676E]">
              <span>Columns:</span>
              {['sort_order', 'title', 'target'].map((col) => (
                <label key={col} className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bookmarkCols[col]}
                    onChange={(e) =>
                      setBookmarkCols((prev) => ({ ...prev, [col]: e.target.checked }))
                    }
                  />
                  <span>{col}</span>
                </label>
              ))}
            </div>
          </FilterBar>

          <DataTable
            columns={allBookmarkColumns.filter((c) => bookmarkCols[c.key] !== false)}
            data={bookmarks}
            keyExtractor={(r) => r.id}
            emptyMessage="No bookmarks match your filter. Click 'Pin bookmark' to add one."
            totalCount={bookmarksTotal}
            page={bookmarkPage}
            pageSize={20}
            onPageChange={setBookmarkPage}
            onExport={() => {
              const qs = new URLSearchParams();
              if (bookmarkSearch) qs.set('search', bookmarkSearch);
              window.location.href = `/api/v1/workspace/bookmarks/export?${qs.toString()}`;
            }}
          />
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: CELEBRATIONS & RECOGNITION POSTS                             */}
      {/* =================================================================== */}
      {activeTab === 'recognitions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2 bg-white border border-[#D5DBD7] rounded-md p-4">
            <div>
              <h2 className="text-sm font-bold text-[#22272B]">
                Employee & Student Recognition Posts
              </h2>
              <p className="text-xs text-[#5D676E]">
                Manage awards, appreciations, birthdays, and work anniversaries routed through the approval workflow
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  window.location.href = '/api/v1/workspace/recognition-posts/import/template';
                }}
              >
                Download template
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setRecImportResult(null);
                  setIsRecImportOpen(true);
                }}
              >
                Import posts
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setEditingRec(null);
                  setRecForm({
                    person_id: peopleList[0]?.person_id ? String(peopleList[0].person_id) : '',
                    kind: 'award',
                    title: '',
                    body: '',
                  });
                  setIsRecSheetOpen(true);
                }}
              >
                Submit recognition
              </Button>
            </div>
          </div>

          <FilterBar
            search={recSearch}
            onSearchChange={(val) => {
              setRecSearch(val);
              setRecPage(1);
            }}
            searchPlaceholder="Search by person name, award title, or citation..."
            hasActiveFilters={
              Boolean(recSearch) ||
              recPersonType !== 'all' ||
              recKind !== 'all' ||
              recStatus !== 'all'
            }
            onClear={() => {
              setRecSearch('');
              setRecPersonType('all');
              setRecKind('all');
              setRecStatus('all');
            }}
          >
            <select
              aria-label="Filter by person category"
              value={recPersonType}
              onChange={(e) => setRecPersonType(e.target.value as any)}
              className="text-xs border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white text-[#22272B]"
            >
              <option value="all">All people</option>
              <option value="employee">Employees only</option>
              <option value="student">Students only</option>
            </select>
            <select
              aria-label="Filter by kind"
              value={recKind}
              onChange={(e) => setRecKind(e.target.value)}
              className="text-xs border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white text-[#22272B]"
            >
              <option value="all">All kinds</option>
              <option value="award">Award</option>
              <option value="appreciation">Appreciation</option>
              <option value="birthday">Birthday</option>
              <option value="work_anniversary">Work anniversary</option>
            </select>
            <select
              aria-label="Filter by status"
              value={recStatus}
              onChange={(e) => setRecStatus(e.target.value)}
              className="text-xs border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white text-[#22272B]"
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending approval</option>
              <option value="approved">Approved</option>
              <option value="declined">Declined</option>
              <option value="inactive">Inactive</option>
            </select>
            <select
              aria-label="Sort recognition posts"
              value={recSortBy}
              onChange={(e) => setRecSortBy(e.target.value)}
              className="text-xs border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white text-[#22272B]"
            >
              <option value="posted_at">Sort: Posted date</option>
              <option value="title">Sort: Title</option>
              <option value="status">Sort: Status</option>
            </select>
          </FilterBar>

          <DataTable
            columns={allRecognitionColumns.filter((c) => recCols[c.key] !== false)}
            data={recognitions}
            keyExtractor={(r) => r.id}
            emptyMessage="No recognition posts match your filters. Click 'Submit recognition' to create one."
            totalCount={recognitionsTotal}
            page={recPage}
            pageSize={20}
            onPageChange={setRecPage}
            onExport={() => {
              const qs = new URLSearchParams();
              if (recSearch) qs.set('search', recSearch);
              if (recPersonType !== 'all') qs.set('person_type', recPersonType);
              if (recKind !== 'all') qs.set('kind', recKind);
              if (recStatus !== 'all') qs.set('status', recStatus);
              window.location.href = `/api/v1/workspace/recognition-posts/export?${qs.toString()}`;
            }}
          />
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: PLATFORM ANNOUNCEMENTS                                       */}
      {/* =================================================================== */}
      {activeTab === 'announcements' && (
        <div className="space-y-4">
          <div className="bg-[#E6ECF3] border border-[#1E3A5F]/20 rounded-md p-3.5 text-xs text-[#1E3A5F]">
            <strong>Platform Broadcasts:</strong> Announcements are published by the Campus ERP platform team and are read-only for colleges. Click any announcement title to navigate directly to its linked feature.
          </div>

          <FilterBar
            search={annSearch}
            onSearchChange={(val) => {
              setAnnSearch(val);
              setAnnPage(1);
            }}
            searchPlaceholder="Search announcements..."
            hasActiveFilters={Boolean(annSearch) || Boolean(annAudience) || annActiveOnly}
            onClear={() => {
              setAnnSearch('');
              setAnnAudience('');
              setAnnActiveOnly(false);
            }}
          >
            <select
              aria-label="Filter by audience"
              value={annAudience}
              onChange={(e) => setAnnAudience(e.target.value)}
              className="text-xs border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white text-[#22272B]"
            >
              <option value="">All audiences</option>
              <option value="admin">Admin</option>
              <option value="faculty">Faculty</option>
              <option value="student">Student</option>
            </select>
            <label className="inline-flex items-center gap-1.5 text-xs text-[#22272B] cursor-pointer">
              <input
                type="checkbox"
                checked={annActiveOnly}
                onChange={(e) => setAnnActiveOnly(e.target.checked)}
              />
              <span>Active window only</span>
            </label>
          </FilterBar>

          <DataTable
            columns={allAnnouncementColumns.filter((c) => annCols[c.key] !== false)}
            data={announcements}
            keyExtractor={(r) => r.id}
            emptyMessage="No announcements match your search."
            totalCount={announcementsTotal}
            page={annPage}
            pageSize={20}
            onPageChange={setAnnPage}
            onExport={() => {
              const qs = new URLSearchParams();
              if (annSearch) qs.set('search', annSearch);
              if (annAudience) qs.set('audience', annAudience);
              if (annActiveOnly) qs.set('active_only', 'true');
              window.location.href = `/api/v1/workspace/announcements/export?${qs.toString()}`;
            }}
          />
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 5: SETTINGS & PRINT DIGEST                                      */}
      {/* =================================================================== */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Workspace Module Settings */}
          <form
            onSubmit={handleSaveSettings}
            className="bg-white border border-[#D5DBD7] rounded-md p-6 space-y-4"
          >
            <div className="border-b border-[#D5DBD7] pb-3">
              <h2 className="text-base font-bold text-[#22272B]">
                Workspace Configuration (`module_setting`)
              </h2>
              <p className="text-xs text-[#5D676E]">
                Configure the per-user bookmark limit (default 20, up to 100) and dashboard celebration widgets
              </p>
            </div>

            <div>
              <label
                htmlFor="bookmarkLimitInput"
                className="block text-xs font-semibold text-[#22272B] uppercase mb-1"
              >
                Maximum Bookmarks Per User (Default 20)
              </label>
              <input
                id="bookmarkLimitInput"
                type="number"
                min={1}
                max={100}
                value={settingsForm.bookmarkLimit}
                onChange={(e) =>
                  setSettingsForm((prev) => ({
                    ...prev,
                    bookmarkLimit: Number(e.target.value),
                  }))
                }
                className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
              />
            </div>

            <div>
              <label
                htmlFor="lookaheadInput"
                className="block text-xs font-semibold text-[#22272B] uppercase mb-1"
              >
                Celebrations Lookahead Window (Days)
              </label>
              <input
                id="lookaheadInput"
                type="number"
                min={1}
                max={60}
                value={settingsForm.celebrationLookaheadDays}
                onChange={(e) =>
                  setSettingsForm((prev) => ({
                    ...prev,
                    celebrationLookaheadDays: Number(e.target.value),
                  }))
                }
                className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
              />
            </div>

            <div className="space-y-2 pt-2">
              {[
                { key: 'showAnnouncements', label: 'Show Clickable Latest Announcements widget' },
                {
                  key: 'showEmployeeCelebrations',
                  label: 'Show Employee Celebrations widget (birthdays, anniversaries, awards)',
                },
                {
                  key: 'showStudentCelebrations',
                  label: 'Show Student Celebrations widget (birthdays, student honors)',
                },
                { key: 'showQuickLinks', label: 'Show Quick Links into Modules widget' },
              ].map((toggle) => (
                <label
                  key={toggle.key}
                  className="flex items-center gap-2.5 text-sm text-[#22272B] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean((settingsForm as any)[toggle.key])}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({
                        ...prev,
                        [toggle.key]: e.target.checked,
                      }))
                    }
                  />
                  <span>{toggle.label}</span>
                </label>
              ))}
            </div>

            <div className="pt-2">
              <Button type="submit" variant="primary" size="md">
                Save workspace settings
              </Button>
            </div>
          </form>

          {/* Editable Workspace Print Digest Template */}
          <div className="bg-white border border-[#D5DBD7] rounded-md p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#22272B]">
                  Printable Workspace Digest (`document_template`)
                </h2>
                <p className="text-xs text-[#5D676E]">
                  Editable college bulletin template rendered to PDF in the background worker
                </p>
              </div>
              <Button variant="primary" size="sm" onClick={handleRenderPdf}>
                Print digest PDF
              </Button>
            </div>

            {pdfJobNotice && (
              <div className="p-3 rounded bg-[#E5F3EB] border border-[#1F7A4D] text-xs text-[#1F7A4D]">
                {pdfJobNotice}
              </div>
            )}

            <form onSubmit={handleSaveTemplate} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                  Template Name
                </label>
                <input
                  type="text"
                  value={templateForm.name}
                  onChange={(e) => setTemplateForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full text-sm px-3 py-1.5 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                  Body HTML (`{'{{generated_at}}'}`, `{'{{digest_html}}'}`)
                </label>
                <textarea
                  rows={4}
                  value={templateForm.body_html}
                  onChange={(e) => setTemplateForm((p) => ({ ...p, body_html: e.target.value }))}
                  className="w-full text-xs font-mono px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                />
              </div>

              <Button type="submit" variant="secondary" size="sm">
                Save print template
              </Button>
            </form>

            {digestData?.renderedHtml && (
              <div className="border border-[#D5DBD7] rounded p-3 bg-[#F4F6F3] max-h-64 overflow-y-auto">
                <div className="text-[11px] font-semibold uppercase text-[#5D676E] mb-2">
                  Live Merged Preview
                </div>
                <div
                  className="bg-white p-3 rounded border border-[#D5DBD7] text-xs"
                  dangerouslySetInnerHTML={{ __html: digestData.renderedHtml }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SIDE SHEETS & CONFIRMATION DIALOGS                                  */}
      {/* =================================================================== */}

      {/* Pin / Edit Bookmark SideSheet */}
      <SideSheet
        isOpen={isBookmarkSheetOpen}
        onClose={() => setIsBookmarkSheetOpen(false)}
        title={editingBookmark ? 'Edit Bookmark' : 'Pin Bookmark to My Workspace'}
      >
        <form onSubmit={handleSaveBookmark} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Bookmark Title
            </label>
            <input
              type="text"
              required
              value={bookmarkForm.title}
              onChange={(e) => setBookmarkForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. Fee Collection Summary"
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Target Path or URL
            </label>
            <input
              type="text"
              required
              value={bookmarkForm.target}
              onChange={(e) => setBookmarkForm((p) => ({ ...p, target: e.target.value }))}
              placeholder="/institute-settings"
              className="w-full text-sm font-mono px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Display Order
            </label>
            <input
              type="number"
              value={bookmarkForm.sort_order}
              onChange={(e) =>
                setBookmarkForm((p) => ({ ...p, sort_order: Number(e.target.value) }))
              }
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsBookmarkSheetOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {editingBookmark ? 'Save bookmark' : 'Pin bookmark'}
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* Submit / Edit Recognition Post SideSheet */}
      <SideSheet
        isOpen={isRecSheetOpen}
        onClose={() => setIsRecSheetOpen(false)}
        title={editingRec ? 'Edit Recognition Post' : 'Submit Recognition Post'}
      >
        <form onSubmit={handleSaveRecognition} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Employee or Student
            </label>
            <select
              required
              value={recForm.person_id}
              onChange={(e) => setRecForm((p) => ({ ...p, person_id: e.target.value }))}
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            >
              <option value="">Select person...</option>
              {peopleList.map((p) => (
                <option key={p.person_id} value={p.person_id}>
                  {p.full_name} ({p.person_type} {p.identifier_code ? `• ${p.identifier_code}` : ''})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Celebration Kind
            </label>
            <select
              value={recForm.kind}
              onChange={(e) => setRecForm((p) => ({ ...p, kind: e.target.value as any }))}
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            >
              <option value="award">Award</option>
              <option value="appreciation">Appreciation</option>
              <option value="birthday">Birthday</option>
              <option value="work_anniversary">Work anniversary</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Headline / Award Title
            </label>
            <input
              type="text"
              required
              value={recForm.title}
              onChange={(e) => setRecForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. Best Research Mentor Award"
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Citation / Message
            </label>
            <textarea
              rows={3}
              value={recForm.body}
              onChange={(e) => setRecForm((p) => ({ ...p, body: e.target.value }))}
              placeholder="Share details about this achievement..."
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="secondary" onClick={() => setIsRecSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {editingRec ? 'Save changes' : 'Submit for approval'}
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* Import Bookmarks SideSheet */}
      <SideSheet
        isOpen={isBookmarkImportOpen}
        onClose={() => setIsBookmarkImportOpen(false)}
        title="Import Bookmarks"
      >
        <div className="space-y-4">
          <p className="text-xs text-[#5D676E]">
            Paste rows matching the template (`title`, `target`, `sort_order`). Bookmark limit from `module_setting` is enforced automatically.
          </p>
          <textarea
            rows={5}
            value={bookmarkImportJson}
            onChange={(e) => setBookmarkImportJson(e.target.value)}
            className="w-full text-xs font-mono p-2.5 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
          />
          <Button variant="primary" size="sm" onClick={handleImportBookmarks}>
            Validate & import bookmarks
          </Button>
          {bookmarkImportResult && (
            <div className="p-3 rounded border border-[#D5DBD7] bg-[#F4F6F3] text-xs space-y-2">
              <div className="font-bold text-[#22272B]">
                Imported: {bookmarkImportResult.imported} / {bookmarkImportResult.totalRows}
              </div>
              {bookmarkImportResult.errors?.length > 0 && (
                <div className="space-y-1 text-[#B42318]">
                  {bookmarkImportResult.errors.map((err: any, i: number) => (
                    <div key={i}>
                      Row {err.row}: {err.error}
                    </div>
                  ))}
                  <a
                    href={`/api/v1/workspace/bookmarks/import/${bookmarkImportResult.jobId}/errors`}
                    className="inline-block underline font-semibold mt-1"
                  >
                    Download error file (CSV)
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      </SideSheet>

      {/* Import Recognition Posts SideSheet */}
      <SideSheet
        isOpen={isRecImportOpen}
        onClose={() => setIsRecImportOpen(false)}
        title="Import Recognition Posts"
      >
        <div className="space-y-4">
          <p className="text-xs text-[#5D676E]">
            Paste rows matching the template (`person_email`, `kind`, `title`, `body`).
          </p>
          <textarea
            rows={5}
            value={recImportJson}
            onChange={(e) => setRecImportJson(e.target.value)}
            className="w-full text-xs font-mono p-2.5 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
          />
          <Button variant="primary" size="sm" onClick={handleImportRecognitions}>
            Validate & import posts
          </Button>
          {recImportResult && (
            <div className="p-3 rounded border border-[#D5DBD7] bg-[#F4F6F3] text-xs space-y-2">
              <div className="font-bold text-[#22272B]">
                Imported: {recImportResult.imported} / {recImportResult.totalRows}
              </div>
              {recImportResult.errors?.length > 0 && (
                <div className="space-y-1 text-[#B42318]">
                  {recImportResult.errors.map((err: any, i: number) => (
                    <div key={i}>
                      Row {err.row}: {err.error}
                    </div>
                  ))}
                  <a
                    href={`/api/v1/workspace/recognition-posts/import/${recImportResult.jobId}/errors`}
                    className="inline-block underline font-semibold mt-1"
                  >
                    Download error file (CSV)
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      </SideSheet>

      {/* Destructive Delete Confirmations */}
      <Dialog
        isOpen={Boolean(deletingBookmark)}
        onClose={() => setDeletingBookmark(null)}
        title="Remove Bookmark"
        description={`Remove "${deletingBookmark?.title || ''}" from your pinned bookmarks?`}
        confirmLabel="Remove bookmark"
        variant="danger"
        onConfirm={handleDeleteBookmark}
      />

      <Dialog
        isOpen={Boolean(deletingRec)}
        onClose={() => setDeletingRec(null)}
        title="Delete Recognition Post"
        description={`Permanently delete "${deletingRec?.title || ''}"? This cannot be undone.`}
        confirmLabel="Delete post"
        variant="danger"
        onConfirm={handleDeleteRecognition}
      />
    </div>
  );
}
