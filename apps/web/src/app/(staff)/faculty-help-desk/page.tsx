'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Button, Badge, SideSheet } from '@campus-erp/ui';

type MobileHelpDeskSection = 'overview' | 'tickets' | 'demos';

export default function FacultyAppHelpDeskPage() {
  const [section, setSection] = useState<MobileHelpDeskSection>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Dashboard & Recent Updates
  const [dashboard, setDashboard] = useState<any>(null);
  const [recentUpdates, setRecentUpdates] = useState<any[]>([]);
  const [updateCategoryFilter, setUpdateCategoryFilter] = useState<'all' | 'tickets' | 'demos' | 'resolved'>('all');
  const [updateSearch, setUpdateSearch] = useState('');

  // Tickets (Filter All Tickets, Add New Tickets, View Ticket Details)
  const [tickets, setTickets] = useState<any[]>([]);
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketStatusFilter, setTicketStatusFilter] = useState('all');
  const [ticketKindFilter, setTicketKindFilter] = useState('all');
  const [selectedTicket, setSelectedTicket] = useState<any | null>(null);
  const [addTicketOpen, setAddTicketOpen] = useState(false);
  const [newTicket, setNewTicket] = useState({
    module: 'library',
    kind: 'issue',
    subject: '',
    body: '',
  });

  // Demos (Filter All Demo, Add Demo, View Demo Details)
  const [demos, setDemos] = useState<any[]>([]);
  const [demoSearch, setDemoSearch] = useState('');
  const [demoStatusFilter, setDemoStatusFilter] = useState('all');
  const [demoModeFilter, setDemoModeFilter] = useState('all');
  const [selectedDemo, setSelectedDemo] = useState<any | null>(null);
  const [addDemoOpen, setAddDemoOpen] = useState(false);
  const [newDemo, setNewDemo] = useState({
    module_code: 'student_details',
    scheduled_at: '2027-01-22T11:00',
    mode: 'online',
    meeting_link: 'https://meet.campus-erp.in/faculty-demo',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qsUpdates = new URLSearchParams();
      qsUpdates.set('category', updateCategoryFilter);
      if (updateSearch) qsUpdates.set('search', updateSearch);

      const qsTickets = new URLSearchParams();
      if (ticketSearch) qsTickets.set('search', ticketSearch);
      if (ticketStatusFilter !== 'all') qsTickets.set('status', ticketStatusFilter);
      if (ticketKindFilter !== 'all') qsTickets.set('kind', ticketKindFilter);

      const qsDemos = new URLSearchParams();
      if (demoSearch) qsDemos.set('search', demoSearch);
      if (demoStatusFilter !== 'all') qsDemos.set('status', demoStatusFilter);
      if (demoModeFilter !== 'all') qsDemos.set('mode', demoModeFilter);

      const [dashRes, updRes, tickRes, demoRes] = await Promise.all([
        fetch('/api/v1/help-desk/dashboard'),
        fetch(`/api/v1/help-desk/recent-updates?${qsUpdates.toString()}`),
        fetch(`/api/v1/help-desk/tickets?${qsTickets.toString()}`),
        fetch(`/api/v1/help-desk/trainings?${qsDemos.toString()}`),
      ]);

      if (dashRes.ok) setDashboard(await dashRes.json());
      if (updRes.ok) {
        const u = await updRes.json();
        setRecentUpdates(u.data || []);
      }
      if (tickRes.ok) {
        const t = await tickRes.json();
        setTickets(t.data || []);
      }
      if (demoRes.ok) {
        const d = await demoRes.json();
        setDemos(d.data || []);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load Faculty Help Desk.');
    } finally {
      setLoading(false);
    }
  }, [
    updateCategoryFilter,
    updateSearch,
    ticketSearch,
    ticketStatusFilter,
    ticketKindFilter,
    demoSearch,
    demoStatusFilter,
    demoModeFilter,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/v1/help-desk/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newTicket),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.message || 'Unable to raise ticket.');
      return;
    }
    setAddTicketOpen(false);
    setNewTicket({ module: 'library', kind: 'issue', subject: '', body: '' });
    setNoticeMsg(`Ticket #${body.id} submitted.`);
    loadData();
  };

  const handleAddDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const iso = newDemo.scheduled_at.includes('Z')
      ? newDemo.scheduled_at
      : new Date(newDemo.scheduled_at).toISOString();
    const res = await fetch('/api/v1/help-desk/trainings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...newDemo, scheduled_at: iso }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.message || 'Unable to request demo.');
      return;
    }
    setAddDemoOpen(false);
    setNoticeMsg(`Demo requested for ${body.module_name || body.module_code}.`);
    loadData();
  };

  const handleCancelDemo = async (id: string) => {
    const res = await fetch(`/api/v1/help-desk/trainings/${id}/cancel`, { method: 'POST' });
    if (res.ok) {
      const updated = await res.json();
      setSelectedDemo(updated);
      setNoticeMsg('Demo cancelled.');
      loadData();
    }
  };

  const kpis = dashboard?.kpis || {};
  const myCoord = dashboard?.moduleOverview?.myCoordinatorProfile || {
    isCoordinator: false,
    modules: [],
  };
  const modulesList: any[] = dashboard?.moduleOverview?.enabledModules || [
    { code: 'library', name: 'Library' },
    { code: 'student_details', name: 'Student details' },
    { code: 'notice_board', name: 'Notice board' },
  ];

  const badgeVariant = (st: string): 'info' | 'attention' | 'success' | 'danger' | 'neutral' => {
    if (st === 'resolved' || st === 'done') return 'success';
    if (st === 'in_progress' || st === 'scheduled') return 'attention';
    if (st === 'cancelled') return 'danger';
    if (st === 'open') return 'info';
    return 'neutral';
  };

  return (
    <div className="max-w-md mx-auto space-y-4 pb-8" data-testid="faculty-helpdesk-app">
      {/* Mobile Header */}
      <header className="bg-[#23362F] text-[#E9EFEA] rounded-xl p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-[#E3A21A] font-semibold">
              Faculty App • Help Desk
            </span>
            <h1 className="text-lg font-bold">Support & Module Demos</h1>
          </div>
          <Badge variant={myCoord.isCoordinator ? 'success' : 'neutral'}>
            {myCoord.isCoordinator ? `${myCoord.modules.length} Mod(s)` : 'Staff'}
          </Badge>
        </div>
        <div className="grid grid-cols-3 gap-2 mt-3 text-center">
          <div className="bg-[#34503F] rounded-lg p-2">
            <div className="text-base font-bold text-white" data-testid="faculty-kpi-open">
              {(kpis.open_tickets || 0) + (kpis.in_progress_tickets || 0)}
            </div>
            <div className="text-[11px] text-[#9DB3A7]">Active Tickets</div>
          </div>
          <div className="bg-[#34503F] rounded-lg p-2">
            <div className="text-base font-bold text-white" data-testid="faculty-kpi-demos">
              {kpis.scheduled_trainings || 0}
            </div>
            <div className="text-[11px] text-[#9DB3A7]">Upcoming Demos</div>
          </div>
          <div className="bg-[#34503F] rounded-lg p-2">
            <div className="text-base font-bold text-[#E3A21A]">{kpis.total_reward_points || 0}</div>
            <div className="text-[11px] text-[#9DB3A7]">Reward Pts</div>
          </div>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-lg border border-[#B42318] bg-[#FCE9E7] p-3 text-xs text-[#B42318]">
          {error}
        </div>
      )}
      {noticeMsg && (
        <div role="status" className="rounded-lg border border-[#1F7A4D] bg-[#E5F3EB] p-3 text-xs text-[#1F7A4D]">
          {noticeMsg}
        </div>
      )}

      {/* Mobile Segmented Tabs */}
      <div role="tablist" aria-label="Faculty Help Desk views" className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-lg border border-[#D5DBD7]">
        <button
          type="button"
          role="tab"
          aria-selected={section === 'overview'}
          data-testid="faculty-tab-overview"
          onClick={() => setSection('overview')}
          className={`py-2 rounded text-xs font-semibold ${
            section === 'overview' ? 'bg-[#1E3A5F] text-white' : 'text-[#22272B]'
          }`}
        >
          Updates
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'tickets'}
          data-testid="faculty-tab-tickets"
          onClick={() => setSection('tickets')}
          className={`py-2 rounded text-xs font-semibold ${
            section === 'tickets' ? 'bg-[#1E3A5F] text-white' : 'text-[#22272B]'
          }`}
        >
          Tickets ({tickets.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'demos'}
          data-testid="faculty-tab-demos"
          onClick={() => setSection('demos')}
          className={`py-2 rounded text-xs font-semibold ${
            section === 'demos' ? 'bg-[#1E3A5F] text-white' : 'text-[#22272B]'
          }`}
        >
          Demos ({demos.length})
        </button>
      </div>

      {/* 1. OVERVIEW OF DASHBOARD & FILTER RECENT UPDATES */}
      {section === 'overview' && (
        <section className="space-y-3" data-testid="faculty-updates-section">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-3 space-y-2">
            <input
              type="search"
              aria-label="Search recent updates"
              placeholder="Search recent updates..."
              value={updateSearch}
              onChange={(e) => setUpdateSearch(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-xs"
            />
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'tickets', 'demos', 'resolved'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  data-testid={`filter-updates-${cat}`}
                  onClick={() => setUpdateCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize ${
                    updateCategoryFilter === cat
                      ? 'bg-[#1E3A5F] text-white'
                      : 'bg-[#F4F6F3] text-[#22272B] border border-[#D5DBD7]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-6 text-center text-xs text-[#5D676E]">
              Loading updates...
            </div>
          ) : recentUpdates.length === 0 ? (
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-6 text-center text-xs text-[#5D676E]">
              No recent updates match this filter.
            </div>
          ) : (
            <div className="space-y-2">
              {recentUpdates.map((u) => (
                <div
                  key={`${u.item_type}-${u.id}`}
                  className="bg-white border border-[#D5DBD7] rounded-lg p-3 flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#1E3A5F] uppercase">{u.module_name}</div>
                    <div className="text-sm font-medium text-[#22272B]">{u.title}</div>
                    <div className="text-[11px] text-[#5D676E] mt-0.5">
                      {u.subtitle} • {u.timestamp_ist}
                    </div>
                  </div>
                  <Badge variant={badgeVariant(u.status)}>{u.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 2. FILTER ALL TICKETS, ADD NEW TICKETS, VIEW TICKET DETAILS */}
      {section === 'tickets' && (
        <section className="space-y-3" data-testid="faculty-tickets-section">
          <div className="flex items-center justify-between gap-2">
            <input
              type="search"
              aria-label="Filter tickets by keyword"
              placeholder="Filter tickets..."
              value={ticketSearch}
              onChange={(e) => setTicketSearch(e.target.value)}
              className="flex-1 rounded border border-[#D5DBD7] bg-white px-3 py-1.5 text-xs"
            />
            <Button
              variant="primary"
              onClick={() => setAddTicketOpen(true)}
              data-testid="faculty-add-ticket-btn"
            >
              Add ticket
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'open', 'in_progress', 'resolved', 'closed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setTicketStatusFilter(st)}
                className={`px-2.5 py-1 rounded-full text-xs capitalize ${
                  ticketStatusFilter === st
                    ? 'bg-[#1E3A5F] text-white'
                    : 'bg-white text-[#22272B] border border-[#D5DBD7]'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
            <select
              aria-label="Filter ticket kind"
              value={ticketKindFilter}
              onChange={(e) => setTicketKindFilter(e.target.value)}
              className="rounded border border-[#D5DBD7] bg-white px-2 py-1 text-xs"
            >
              <option value="all">All kinds</option>
              <option value="issue">Issue</option>
              <option value="question">Question</option>
              <option value="enhancement">Enhancement</option>
            </select>
          </div>

          {tickets.length === 0 ? (
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-6 text-center text-xs text-[#5D676E]">
              No tickets match your filter.
            </div>
          ) : (
            <div className="space-y-2">
              {tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTicket(t)}
                  data-testid={`faculty-ticket-card-${t.id}`}
                  className="w-full text-left bg-white border border-[#D5DBD7] rounded-lg p-3 hover:border-[#1E3A5F]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#1E3A5F]">
                      #{t.id} • {t.module_name}
                    </span>
                    <Badge variant={badgeVariant(t.status)}>{t.status}</Badge>
                  </div>
                  <div className="text-sm font-medium text-[#22272B] mt-1">{t.subject}</div>
                  <div className="text-[11px] text-[#5D676E] mt-1">
                    {t.kind || 'issue'} • {t.created_at_ist}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3. FILTER ALL DEMO, ADD DEMO, VIEW DEMO DETAILS */}
      {section === 'demos' && (
        <section className="space-y-3" data-testid="faculty-demos-section">
          <div className="flex items-center justify-between gap-2">
            <input
              type="search"
              aria-label="Filter demos"
              placeholder="Filter demos..."
              value={demoSearch}
              onChange={(e) => setDemoSearch(e.target.value)}
              className="flex-1 rounded border border-[#D5DBD7] bg-white px-3 py-1.5 text-xs"
            />
            <Button
              variant="primary"
              onClick={() => setAddDemoOpen(true)}
              data-testid="faculty-add-demo-btn"
            >
              Add demo
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'scheduled', 'done', 'cancelled'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setDemoStatusFilter(st)}
                className={`px-2.5 py-1 rounded-full text-xs capitalize ${
                  demoStatusFilter === st
                    ? 'bg-[#1E3A5F] text-white'
                    : 'bg-white text-[#22272B] border border-[#D5DBD7]'
                }`}
              >
                {st}
              </button>
            ))}
            <select
              aria-label="Filter demo mode"
              value={demoModeFilter}
              onChange={(e) => setDemoModeFilter(e.target.value)}
              className="rounded border border-[#D5DBD7] bg-white px-2 py-1 text-xs"
            >
              <option value="all">All modes</option>
              <option value="online">Online</option>
              <option value="onsite">Onsite</option>
              <option value="hybrid">Hybrid</option>
            </select>
          </div>

          {demos.length === 0 ? (
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-6 text-center text-xs text-[#5D676E]">
              No training demos match your filter.
            </div>
          ) : (
            <div className="space-y-2">
              {demos.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDemo(d)}
                  data-testid={`faculty-demo-card-${d.id}`}
                  className="w-full text-left bg-white border border-[#D5DBD7] rounded-lg p-3 hover:border-[#1E3A5F]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#22272B]">{d.module_name}</span>
                    <Badge variant={badgeVariant(d.status)}>{d.status}</Badge>
                  </div>
                  <div className="text-xs text-[#5D676E] mt-1">
                    {d.scheduled_datetime_ist} • {d.mode}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Add New Ticket Mobile Sheet */}
      <SideSheet
        isOpen={addTicketOpen}
        onClose={() => setAddTicketOpen(false)}
        title="Add new ticket"
        subtitle="Raise a support ticket for a module you co-ordinate."
      >
        <form onSubmit={handleAddTicket} className="space-y-3">
          <label className="block text-xs font-medium text-[#22272B]">
            Module
            <select
              value={newTicket.module}
              onChange={(e) => setNewTicket({ ...newTicket, module: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            >
              {modulesList.map((m: any) => (
                <option key={m.code} value={m.code}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-[#22272B]">
            Kind
            <select
              value={newTicket.kind}
              onChange={(e) => setNewTicket({ ...newTicket, kind: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            >
              <option value="issue">Issue</option>
              <option value="question">Question</option>
              <option value="enhancement">Enhancement</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-[#22272B]">
            Subject
            <input
              type="text"
              required
              value={newTicket.subject}
              onChange={(e) => setNewTicket({ ...newTicket, subject: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-[#22272B]">
            Description
            <textarea
              rows={3}
              required
              value={newTicket.body}
              onChange={(e) => setNewTicket({ ...newTicket, body: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            />
          </label>
          <Button type="submit" variant="primary">
            Submit ticket
          </Button>
        </form>
      </SideSheet>

      {/* View Ticket Details Mobile Sheet */}
      <SideSheet
        isOpen={Boolean(selectedTicket)}
        onClose={() => setSelectedTicket(null)}
        title={selectedTicket ? `Ticket #${selectedTicket.id}` : 'Ticket details'}
        subtitle={selectedTicket?.module_name || ''}
      >
        {selectedTicket && (
          <div className="space-y-3 text-xs" data-testid="faculty-ticket-detail">
            <div className="flex items-center gap-2">
              <Badge variant={badgeVariant(selectedTicket.status)}>{selectedTicket.status}</Badge>
              <Badge variant="neutral">{selectedTicket.kind || 'issue'}</Badge>
            </div>
            <h3 className="text-sm font-semibold text-[#22272B]">{selectedTicket.subject}</h3>
            <p className="bg-[#F4F6F3] p-3 rounded border border-[#D5DBD7] whitespace-pre-wrap">
              {selectedTicket.body}
            </p>
            <div className="text-[#5D676E] space-y-1">
              <div>Co-ordinator: {selectedTicket.coordinator_name || '—'}</div>
              <div>Created: {selectedTicket.created_datetime_ist || selectedTicket.created_at_ist}</div>
              <div>Resolved: {selectedTicket.resolved_datetime_ist || selectedTicket.resolved_at_ist || 'Pending'}</div>
            </div>
          </div>
        )}
      </SideSheet>

      {/* Add Demo Mobile Sheet */}
      <SideSheet
        isOpen={addDemoOpen}
        onClose={() => setAddDemoOpen(false)}
        title="Add module demo"
        subtitle="Book a live walkthrough for your department or faculty team."
      >
        <form onSubmit={handleAddDemo} className="space-y-3">
          <label className="block text-xs font-medium text-[#22272B]">
            Module
            <select
              value={newDemo.module_code}
              onChange={(e) => setNewDemo({ ...newDemo, module_code: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            >
              {modulesList.map((m: any) => (
                <option key={m.code} value={m.code}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-[#22272B]">
            Preferred date & time
            <input
              type="datetime-local"
              required
              value={newDemo.scheduled_at}
              onChange={(e) => setNewDemo({ ...newDemo, scheduled_at: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-[#22272B]">
            Mode
            <select
              value={newDemo.mode}
              onChange={(e) => setNewDemo({ ...newDemo, mode: e.target.value })}
              className="mt-1 w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            >
              <option value="online">Online</option>
              <option value="onsite">Onsite</option>
              <option value="hybrid">Hybrid</option>
            </select>
          </label>
          <Button type="submit" variant="primary">
            Book demo
          </Button>
        </form>
      </SideSheet>

      {/* View Demo Details Mobile Sheet */}
      <SideSheet
        isOpen={Boolean(selectedDemo)}
        onClose={() => setSelectedDemo(null)}
        title={selectedDemo ? `${selectedDemo.module_name} Demo` : 'Demo details'}
        subtitle={selectedDemo?.scheduled_datetime_ist || ''}
      >
        {selectedDemo && (
          <div className="space-y-3 text-xs" data-testid="faculty-demo-detail">
            <div className="flex items-center gap-2">
              <Badge variant={badgeVariant(selectedDemo.status)}>{selectedDemo.status}</Badge>
              <Badge variant="neutral">{selectedDemo.mode}</Badge>
            </div>
            <div className="bg-[#F4F6F3] p-3 rounded border border-[#D5DBD7] space-y-1">
              <div>
                <strong>Meeting link:</strong> {selectedDemo.meeting_link || 'Onsite venue'}
              </div>
              <div>
                <strong>Attendees:</strong> {selectedDemo.attendee_count || 1} staff member(s)
              </div>
              <div>
                <strong>Requested by:</strong> {selectedDemo.requested_by_name || 'Faculty'}
              </div>
            </div>
            {selectedDemo.status === 'scheduled' && (
              <Button variant="secondary" onClick={() => handleCancelDemo(String(selectedDemo.id))}>
                Cancel demo
              </Button>
            )}
          </div>
        )}
      </SideSheet>
    </div>
  );
}
