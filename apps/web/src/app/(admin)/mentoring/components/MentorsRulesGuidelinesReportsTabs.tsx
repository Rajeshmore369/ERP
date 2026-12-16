'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Button, Badge, SideSheet, EmptyState } from '@campus-erp/ui';

// =========================================================================
// 1. MENTORS TAB (MENTORS OVERVIEW, ACTIVE/INACTIVE, TRANSFERS, APPROVALS)
// =========================================================================

export function MentorsManagementTab({
  lookups,
  onOpenMentee360,
  onOpenImport,
  onNotify,
}: {
  lookups: any;
  onOpenMentee360: (studentId: string) => void;
  onOpenImport: () => void;
  onNotify: (msg: string, isErr?: boolean) => void;
}) {
  const [subView, setSubView] = useState<'mentors' | 'active' | 'inactive' | 'requests' | 'history'>('mentors');
  const [mentors, setMentors] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Enhanced Mentor Section Filters & Mentee Request Filters
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [progFilter, setProgFilter] = useState('all');
  const [termFilter, setTermFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [mentorFilter, setMentorFilter] = useState('all');
  const [assignStatusFilter, setAssignStatusFilter] = useState('all');
  const [transferStatusFilter, setTransferStatusFilter] = useState('requested');

  const [selectedAssignmentIds, setSelectedAssignmentIds] = useState<string[]>([]);

  // SideSheets: Add Mentees, Update Duration, Transfer Active Mentee
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    mentor_id: '',
    student_ids: [] as string[],
    from_date: '2026-07-01',
    to_date: '',
  });

  const [durationSheetOpen, setDurationSheetOpen] = useState(false);
  const [durationForm, setDurationForm] = useState({ from_date: '', to_date: '' });

  const [transferSheetOpen, setTransferSheetOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({
    from_mentor_id: '',
    to_mentor_id: '',
    student_ids: [] as string[],
    reason: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const common = new URLSearchParams({ limit: '100' });
      if (search.trim()) common.set('search', search.trim());
      if (deptFilter !== 'all') common.set('department_id', deptFilter);
      if (progFilter !== 'all') common.set('program_id', progFilter);
      if (termFilter !== 'all') common.set('term_id', termFilter);
      if (sectionFilter !== 'all') common.set('section_id', sectionFilter);

      if (subView === 'mentors') {
        if (assignStatusFilter !== 'all') common.set('assignment_status', assignStatusFilter);
        const r = await fetch(`/api/v1/mentoring/mentors?${common.toString()}`, { credentials: 'include' });
        if (r.ok) {
          const j = await r.json();
          setMentors(j.data || []);
        }
      } else if (subView === 'active' || subView === 'inactive') {
        common.set('status', subView);
        if (mentorFilter !== 'all') common.set('mentor_id', mentorFilter);
        const r = await fetch(`/api/v1/mentoring/assignments?${common.toString()}`, { credentials: 'include' });
        if (r.ok) {
          const j = await r.json();
          setAssignments(j.data || []);
        }
      } else {
        const trParams = new URLSearchParams(common);
        if (subView === 'requests' && transferStatusFilter !== 'all') {
          trParams.set('status', transferStatusFilter);
        }
        if (mentorFilter !== 'all') trParams.set('mentor_id', mentorFilter);
        const r = await fetch(`/api/v1/mentoring/transfers?${trParams.toString()}`, { credentials: 'include' });
        if (r.ok) {
          const j = await r.json();
          setTransfers(j.data || []);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [
    subView,
    search,
    deptFilter,
    progFilter,
    termFilter,
    sectionFilter,
    mentorFilter,
    assignStatusFilter,
    transferStatusFilter,
  ]);

  useEffect(() => {
    setSelectedAssignmentIds([]);
    loadData();
  }, [loadData]);

  const exportCsv = async () => {
    const endpoint =
      subView === 'requests' || subView === 'history'
        ? '/api/v1/mentoring/transfers/export'
        : '/api/v1/mentoring/assignments/export';
    const r = await fetch(endpoint, { credentials: 'include' });
    const csv = await r.text();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mentoring_${subView}_export.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddMentees = async () => {
    if (!addForm.mentor_id || addForm.student_ids.length === 0) return;
    const r = await fetch('/api/v1/mentoring/assignments/bulk', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mentor_id: addForm.mentor_id,
        student_ids: addForm.student_ids,
        from_date: addForm.from_date || undefined,
        to_date: addForm.to_date || null,
      }),
    });
    if (!r.ok) {
      onNotify('Failed to assign mentees', true);
      return;
    }
    setAddSheetOpen(false);
    setAddForm({ mentor_id: '', student_ids: [], from_date: '2026-07-01', to_date: '' });
    onNotify('Assigned selected mentees to mentor.');
    loadData();
  };

  const handleBulkUpdateDuration = async () => {
    if (selectedAssignmentIds.length === 0) return;
    const r = await fetch('/api/v1/mentoring/assignments/bulk-duration', {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assignment_ids: selectedAssignmentIds,
        ...(durationForm.from_date ? { from_date: durationForm.from_date } : {}),
        to_date: durationForm.to_date || null,
      }),
    });
    if (!r.ok) {
      onNotify('Failed to update duration', true);
      return;
    }
    setDurationSheetOpen(false);
    setSelectedAssignmentIds([]);
    onNotify('Updated assignment duration.');
    loadData();
  };

  const handleBulkRemoveMentees = async (mode: 'inactivate' | 'delete', ids = selectedAssignmentIds) => {
    if (ids.length === 0) return;
    const r = await fetch('/api/v1/mentoring/assignments/bulk-remove', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assignment_ids: ids, mode }),
    });
    if (!r.ok) {
      onNotify('Failed to remove mentees', true);
      return;
    }
    setSelectedAssignmentIds([]);
    onNotify(mode === 'inactivate' ? 'Removed active mentee(s) (moved to Inactive).' : 'Deleted inactive mentee assignment(s).');
    loadData();
  };

  const handleCreateTransfer = async () => {
    if (!transferForm.from_mentor_id || !transferForm.to_mentor_id || transferForm.student_ids.length === 0) return;
    const r = await fetch('/api/v1/mentoring/transfers/bulk', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(transferForm),
    });
    if (!r.ok) {
      onNotify('Failed to submit mentee transfer request', true);
      return;
    }
    setTransferSheetOpen(false);
    onNotify('Submitted mentee transfer request.');
    setSubView('requests');
  };

  const handleDecideTransfer = async (transferId: string, decision: 'approved' | 'declined') => {
    const r = await fetch(`/api/v1/mentoring/transfers/${transferId}/decide`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, remark: `Coordinator ${decision} mentee transfer` }),
    });
    if (!r.ok) {
      onNotify(`Failed to ${decision} transfer`, true);
      return;
    }
    onNotify(`Transfer request ${decision}.`);
    loadData();
  };

  return (
    <div className="space-y-4" data-testid="mentoring-mentors-tab">
      {/* Sub-navigation inside Mentors */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'mentors', label: 'Mentors Overview' },
            { id: 'active', label: 'Active Mentees' },
            { id: 'inactive', label: 'Inactive Mentees' },
            { id: 'requests', label: 'Transfer Mentees Requests' },
            { id: 'history', label: 'Transfer History' },
          ].map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setSubView(v.id as any)}
              className={`px-3 py-1.5 rounded text-xs font-semibold border ${
                subView === v.id
                  ? 'bg-[#23362F] text-white border-[#23362F]'
                  : 'bg-white text-[#22272B] border-[#D5DBD7] hover:bg-[#F4F6F3]'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={onOpenImport}>
            Import CSV
          </Button>
          <Button variant="secondary" size="sm" onClick={exportCsv}>
            Export CSV
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setAddForm({
                mentor_id: mentorFilter !== 'all' ? mentorFilter : lookups?.mentors?.[0]?.id || '',
                student_ids: [],
                from_date: '2026-07-01',
                to_date: '',
              });
              setAddSheetOpen(true);
            }}
          >
            Add mentees
          </Button>
        </div>
      </div>

      {/* Enhanced Mentor Section Filters & Mentee Request Filters */}
      <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search mentor, mentee, serial or admission no..."
          className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
        />
        <select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
        >
          <option value="all">All departments</option>
          {(lookups?.departments || []).map((d: any) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by program"
          value={progFilter}
          onChange={(e) => setProgFilter(e.target.value)}
          className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
        >
          <option value="all">All programs</option>
          {(lookups?.programs || []).map((p: any) => (
            <option key={p.id} value={p.id}>
              {p.code} — {p.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by semester"
          value={termFilter}
          onChange={(e) => setTermFilter(e.target.value)}
          className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
        >
          <option value="all">All semesters</option>
          {(lookups?.terms || []).map((t: any) => (
            <option key={t.id} value={t.id}>
              {t.name} ({t.academic_year_label})
            </option>
          ))}
        </select>
        <select
          aria-label="Enhanced mentor section filter"
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
        >
          <option value="all">All classes / sections</option>
          {(lookups?.sections || []).map((sec: any) => (
            <option key={sec.id} value={sec.id}>
              {sec.program_code} • {sec.term_name} • {sec.name}
            </option>
          ))}
        </select>

        {subView === 'mentors' ? (
          <select
            aria-label="Filter mentors by assignment status"
            value={assignStatusFilter}
            onChange={(e) => setAssignStatusFilter(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
          >
            <option value="all">All mentors</option>
            <option value="with_active">With active mentees</option>
            <option value="without_active">Zero active mentees</option>
            <option value="pending_requests">With pending requests</option>
          </select>
        ) : subView === 'requests' ? (
          <select
            aria-label="Filter mentee transfer requests"
            value={transferStatusFilter}
            onChange={(e) => setTransferStatusFilter(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
          >
            <option value="requested">Pending approval</option>
            <option value="approved">Approved</option>
            <option value="declined">Declined</option>
            <option value="all">All statuses</option>
          </select>
        ) : (
          <select
            aria-label="Filter by mentor"
            value={mentorFilter}
            onChange={(e) => setMentorFilter(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
          >
            <option value="all">All mentors</option>
            {(lookups?.mentors || []).map((m: any) => (
              <option key={m.id} value={m.id}>
                {m.employee_code} — {m.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Bulk actions bar for Active / Inactive Mentees */}
      {(subView === 'active' || subView === 'inactive') && selectedAssignmentIds.length > 0 && (
        <div className="rounded-lg border border-[#C3D4E7] bg-[#E6ECF3] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#1E3A5F]">
            {selectedAssignmentIds.length} mentee assignment(s) selected
          </span>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setDurationForm({ from_date: '', to_date: '' });
                setDurationSheetOpen(true);
              }}
            >
              Update duration
            </Button>
            {subView === 'active' && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const selRows = assignments.filter((a) => selectedAssignmentIds.includes(String(a.id)));
                    setTransferForm({
                      from_mentor_id: selRows[0]?.mentor_id || '',
                      to_mentor_id: '',
                      student_ids: selRows.map((a) => String(a.student_id)),
                      reason: 'Departmental workload balancing',
                    });
                    setTransferSheetOpen(true);
                  }}
                >
                  Transfer active mentee(s)
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => handleBulkRemoveMentees('inactivate')}
                >
                  Remove active mentee(s)
                </Button>
              </>
            )}
            {subView === 'inactive' && (
              <Button variant="danger" size="sm" onClick={() => handleBulkRemoveMentees('delete')}>
                Remove inactive mentee(s)
              </Button>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-8 text-center text-sm text-[#5D676E]">
          Loading mentoring records...
        </div>
      ) : subView === 'mentors' ? (
        mentors.length === 0 ? (
          <EmptyState title="No mentors match filters" description="Adjust department or section filters." />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#D5DBD7] bg-white">
            <table className="w-full text-left text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-xs font-semibold text-[#5D676E]">
                <tr>
                  <th className="px-4 py-3">Mentor</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Active Mentees</th>
                  <th className="px-4 py-3">Inactive Mentees</th>
                  <th className="px-4 py-3">Meetings</th>
                  <th className="px-4 py-3">Pending Transfers</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {mentors.map((m) => (
                  <tr key={m.mentor_id} className="hover:bg-[#F4F6F3]/60">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#22272B]">{m.mentor_name}</div>
                      <div className="text-xs text-[#5D676E]">
                        {m.employee_code} • {m.designation || 'Faculty'}
                      </div>
                    </td>
                    <td className="px-4 py-3">{m.department_name}</td>
                    <td className="px-4 py-3">
                      <Badge variant="success">{m.active_mentees_count} Active</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="neutral">{m.inactive_mentees_count} Inactive</Badge>
                    </td>
                    <td className="px-4 py-3">{m.meetings_count}</td>
                    <td className="px-4 py-3">
                      {m.pending_transfers_count > 0 ? (
                        <Badge variant="attention">{m.pending_transfers_count} Pending</Badge>
                      ) : (
                        <span className="text-[#5D676E]">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setMentorFilter(String(m.mentor_id));
                          setSubView('active');
                        }}
                      >
                        View active mentees
                      </Button>
                      <Button
                        variant="quiet"
                        size="sm"
                        onClick={() => {
                          setMentorFilter(String(m.mentor_id));
                          setSubView('inactive');
                        }}
                      >
                        Inactive
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : subView === 'active' || subView === 'inactive' ? (
        assignments.length === 0 ? (
          <EmptyState
            title={`No ${subView} mentees found`}
            description="Assign mentees to a mentor or clear current filters."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#D5DBD7] bg-white">
            <table className="w-full text-left text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-xs font-semibold text-[#5D676E]">
                <tr>
                  <th className="px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all assignments"
                      checked={
                        assignments.length > 0 &&
                        selectedAssignmentIds.length === assignments.length
                      }
                      onChange={(e) =>
                        setSelectedAssignmentIds(
                          e.target.checked ? assignments.map((a) => String(a.id)) : []
                        )
                      }
                    />
                  </th>
                  <th className="px-3 py-3">Serial No</th>
                  <th className="px-3 py-3">Mentee</th>
                  <th className="px-3 py-3">Class / Semester</th>
                  <th className="px-3 py-3">Mentor</th>
                  <th className="px-3 py-3">Duration</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {assignments.map((a) => (
                  <tr key={a.id} className="hover:bg-[#F4F6F3]/60">
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        checked={selectedAssignmentIds.includes(String(a.id))}
                        onChange={() =>
                          setSelectedAssignmentIds((prev) =>
                            prev.includes(String(a.id))
                              ? prev.filter((x) => x !== String(a.id))
                              : [...prev, String(a.id)]
                          )
                        }
                      />
                    </td>
                    <td className="px-3 py-3 font-semibold text-[#1E3A5F]">#{a.serial_no ?? '-'}</td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-[#22272B]">{a.student_name}</div>
                      <div className="text-xs text-[#5D676E]">{a.admission_no}</div>
                    </td>
                    <td className="px-3 py-3">
                      {a.program_code || '-'} • {a.term_name || '-'} ({a.section_name || '-'})
                    </td>
                    <td className="px-3 py-3">
                      {a.mentor_name} ({a.mentor_code})
                    </td>
                    <td className="px-3 py-3">
                      {a.from_date_ddmmyyyy} → {a.to_date_ddmmyyyy}
                    </td>
                    <td className="px-3 py-3 text-right space-x-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onOpenMentee360(String(a.student_id))}
                      >
                        360° view
                      </Button>
                      <Button
                        variant="quiet"
                        size="sm"
                        onClick={() => {
                          setSelectedAssignmentIds([String(a.id)]);
                          setDurationForm({
                            from_date: a.from_date || '',
                            to_date: a.to_date || '',
                          });
                          setDurationSheetOpen(true);
                        }}
                      >
                        Duration
                      </Button>
                      {subView === 'active' ? (
                        <Button
                          variant="quiet"
                          size="sm"
                          onClick={() => handleBulkRemoveMentees('inactivate', [String(a.id)])}
                        >
                          Remove
                        </Button>
                      ) : (
                        <Button
                          variant="quiet"
                          size="sm"
                          onClick={() => handleBulkRemoveMentees('delete', [String(a.id)])}
                        >
                          Delete
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : transfers.length === 0 ? (
        <EmptyState
          title="No mentee transfer records"
          description="Transfer requests and completed transfer history appear here."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[#D5DBD7] bg-white">
          <table className="w-full text-left text-[13px] leading-[18px]">
            <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-xs font-semibold text-[#5D676E]">
              <tr>
                <th className="px-4 py-3">Mentee</th>
                <th className="px-4 py-3">From Mentor</th>
                <th className="px-4 py-3">To Mentor</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Requested</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {transfers.map((tr) => (
                <tr key={tr.id} className="hover:bg-[#F4F6F3]/60">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#22272B]">
                      #{tr.serial_no ?? '-'} • {tr.student_name}
                    </div>
                    <div className="text-xs text-[#5D676E]">{tr.admission_no}</div>
                  </td>
                  <td className="px-4 py-3">{tr.from_mentor_name}</td>
                  <td className="px-4 py-3 font-semibold text-[#1E3A5F]">{tr.to_mentor_name}</td>
                  <td className="px-4 py-3 max-w-xs truncate">{tr.reason || '-'}</td>
                  <td className="px-4 py-3">{tr.requested_at_ddmmyyyy}</td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={
                        tr.status === 'approved'
                          ? 'success'
                          : tr.status === 'declined'
                            ? 'danger'
                            : 'attention'
                      }
                    >
                      {tr.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right space-x-1.5">
                    {tr.status === 'requested' ? (
                      <>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleDecideTransfer(String(tr.id), 'approved')}
                        >
                          Approve
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => handleDecideTransfer(String(tr.id), 'declined')}
                        >
                          Decline
                        </Button>
                      </>
                    ) : (
                      <span className="text-xs text-[#5D676E]">{tr.decided_at_ddmmyyyy || 'Decided'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Mentees SideSheet */}
      <SideSheet
        isOpen={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        title="Add mentees to mentor"
        subtitle="Students are displayed in Admission Serial Number order."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setAddSheetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleAddMentees}
              disabled={!addForm.mentor_id || addForm.student_ids.length === 0}
            >
              Assign {addForm.student_ids.length || ''} mentee(s)
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Faculty Mentor</label>
            <select
              value={addForm.mentor_id}
              onChange={(e) => setAddForm({ ...addForm, mentor_id: e.target.value })}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            >
              <option value="">Select mentor...</option>
              {(lookups?.mentors || []).map((m: any) => (
                <option key={m.id} value={m.id}>
                  {m.employee_code} — {m.name} ({m.department_name || 'General'})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold mb-1">From Date</label>
              <input
                type="date"
                value={addForm.from_date}
                onChange={(e) => setAddForm({ ...addForm, from_date: e.target.value })}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">To Date (optional)</label>
              <input
                type="date"
                value={addForm.to_date}
                onChange={(e) => setAddForm({ ...addForm, to_date: e.target.value })}
                className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
              />
            </div>
          </div>
          <div>
            <div className="font-semibold mb-1">Select Mentees (Admission Serial No Order)</div>
            <div className="max-h-72 overflow-y-auto rounded border border-[#D5DBD7] divide-y divide-[#D5DBD7]">
              {(lookups?.students || []).map((s: any) => (
                <label key={s.id} className="flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-[#F4F6F3]">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={addForm.student_ids.includes(String(s.id))}
                      onChange={() =>
                        setAddForm((prev) => ({
                          ...prev,
                          student_ids: prev.student_ids.includes(String(s.id))
                            ? prev.student_ids.filter((x) => x !== String(s.id))
                            : [...prev.student_ids, String(s.id)],
                        }))
                      }
                    />
                    <span>
                      <strong>#{s.serial_no ?? '-'}</strong> • {s.name} ({s.admission_no})
                    </span>
                  </span>
                  <span className="text-[11px] text-[#5D676E]">
                    {s.current_mentor_name ? `Current: ${s.current_mentor_name}` : 'Unassigned'}
                  </span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </SideSheet>

      {/* Update Duration SideSheet */}
      <SideSheet
        isOpen={durationSheetOpen}
        onClose={() => setDurationSheetOpen(false)}
        title="Update mentee assignment duration"
        subtitle="Leave To Date empty to keep or restore as an ongoing Active Mentee."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setDurationSheetOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleBulkUpdateDuration}>
              Save duration
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">From Date</label>
            <input
              type="date"
              value={durationForm.from_date}
              onChange={(e) => setDurationForm({ ...durationForm, from_date: e.target.value })}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">To Date (clear for ongoing active)</label>
            <input
              type="date"
              value={durationForm.to_date}
              onChange={(e) => setDurationForm({ ...durationForm, to_date: e.target.value })}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>
        </div>
      </SideSheet>

      {/* Transfer Active Mentee SideSheet */}
      <SideSheet
        isOpen={transferSheetOpen}
        onClose={() => setTransferSheetOpen(false)}
        title="Transfer active mentee(s)"
        subtitle="Creates a workflow-tracked mentee transfer request."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setTransferSheetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleCreateTransfer}
              disabled={!transferForm.to_mentor_id}
            >
              Submit transfer request
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Target New Mentor</label>
            <select
              value={transferForm.to_mentor_id}
              onChange={(e) => setTransferForm({ ...transferForm, to_mentor_id: e.target.value })}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            >
              <option value="">Select destination mentor...</option>
              {(lookups?.mentors || [])
                .filter((m: any) => String(m.id) !== String(transferForm.from_mentor_id))
                .map((m: any) => (
                  <option key={m.id} value={m.id}>
                    {m.employee_code} — {m.name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Transfer Reason</label>
            <textarea
              rows={3}
              value={transferForm.reason}
              onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
              className="w-full rounded border border-[#D5DBD7] p-2"
            />
          </div>
        </div>
      </SideSheet>
    </div>
  );
}

// =========================================================================
// 2. RULES (settings) & GUIDELINES (feature) TAB
// =========================================================================

export function RulesOrGuidelinesTab({
  kind,
  onOpenImport,
  onNotify,
}: {
  kind: 'rule' | 'guideline';
  onOpenImport?: () => void;
  onNotify: (msg: string, isErr?: boolean) => void;
}) {
  const [items, setItems] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [viewingItem, setViewingItem] = useState<any | null>(null);
  const [form, setForm] = useState({ id: '', title: '', body: '', file_id: '', attachment_name: '' });

  const loadItems = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ kind, limit: '100' });
    if (search.trim()) params.set('search', search.trim());
    const r = await fetch(`/api/v1/mentoring/guidelines?${params.toString()}`, { credentials: 'include' });
    if (r.ok) {
      const j = await r.json();
      setItems(j.data || []);
    }
    setLoading(false);
  }, [kind, search]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const handleSave = async () => {
    if (!form.title.trim()) return;
    let fileId = form.file_id || null;
    if (form.attachment_name.trim()) {
      const up = await fetch('/api/v1/mentoring/files', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_name: form.attachment_name.trim(), mime_type: 'application/pdf' }),
      });
      if (up.ok) {
        const uf = await up.json();
        fileId = uf.id;
      }
    }

    const baseEndpoint = kind === 'rule' ? '/api/v1/mentoring/rules' : '/api/v1/mentoring/guidelines';
    const url = form.id ? `${baseEndpoint}/${form.id}` : baseEndpoint;
    const r = await fetch(url, {
      method: form.id ? 'PUT' : 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, title: form.title, body: form.body, file_id: fileId }),
    });
    if (!r.ok) {
      onNotify(`Failed to save ${kind}`, true);
      return;
    }
    setSheetOpen(false);
    onNotify(`Saved mentoring ${kind}.`);
    loadItems();
  };

  const handleDelete = async (id: string) => {
    const r = await fetch(`/api/v1/mentoring/guidelines/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (r.ok) {
      onNotify(`Deleted mentoring ${kind}.`);
      loadItems();
    }
  };

  const labelCap = kind === 'rule' ? 'Rule' : 'Guideline';

  return (
    <div className="space-y-4" data-testid={`mentoring-${kind}s-tab`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${kind}s...`}
          className="rounded border border-[#D5DBD7] bg-white px-3 py-1.5 text-xs min-w-[240px]"
        />
        <div className="flex gap-2">
          {onOpenImport && (
            <Button variant="secondary" size="sm" onClick={onOpenImport}>
              Import CSV
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setForm({ id: '', title: '', body: '', file_id: '', attachment_name: '' });
              setSheetOpen(true);
            }}
          >
            Add {kind}
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-8 text-center text-sm text-[#5D676E]">
          Loading {kind}s...
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title={`No mentoring ${kind}s configured`}
          description={`Add institutional mentoring ${kind}s for mentors and students.`}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {items.map((it) => (
            <div key={it.id} className="rounded-lg border border-[#D5DBD7] bg-white p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <Badge variant={kind === 'rule' ? 'attention' : 'info'}>{labelCap}</Badge>
                  <h3 className="text-sm font-bold text-[#22272B] mt-1">{it.title}</h3>
                </div>
                <div className="flex gap-1">
                  <Button variant="secondary" size="sm" onClick={() => setViewingItem(it)}>
                    View
                  </Button>
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={() => {
                      setForm({
                        id: String(it.id),
                        title: it.title || '',
                        body: it.body || '',
                        file_id: it.file_id || '',
                        attachment_name: '',
                      });
                      setSheetOpen(true);
                    }}
                  >
                    Edit
                  </Button>
                  <Button variant="quiet" size="sm" onClick={() => handleDelete(String(it.id))}>
                    Delete
                  </Button>
                </div>
              </div>
              <p className="text-xs text-[#5D676E] line-clamp-3 whitespace-pre-wrap">{it.body || '-'}</p>
              {it.file_name && (
                <div className="pt-1 text-xs">
                  <a
                    href={it.download_url || '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#1E3A5F] font-semibold underline"
                  >
                    Attachment: {it.file_name}
                  </a>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* View Guideline / Rule Drawer */}
      <SideSheet
        isOpen={Boolean(viewingItem)}
        onClose={() => setViewingItem(null)}
        title={viewingItem?.title || labelCap}
        subtitle={`Mentoring ${labelCap}`}
        footer={
          <div className="flex justify-end">
            <Button variant="primary" size="sm" onClick={() => setViewingItem(null)}>
              Close
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="whitespace-pre-wrap leading-relaxed text-[#22272B]">
            {viewingItem?.body || 'No details recorded.'}
          </div>
          {viewingItem?.file_name && (
            <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 flex justify-between items-center">
              <span className="font-semibold">{viewingItem.file_name}</span>
              <a
                href={viewingItem.download_url || '#'}
                target="_blank"
                rel="noreferrer"
                className="text-[#1E3A5F] font-semibold underline"
              >
                Download attachment
              </a>
            </div>
          )}
        </div>
      </SideSheet>

      {/* Create / Edit Rule or Guideline SideSheet */}
      <SideSheet
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={form.id ? `Edit ${kind}` : `Add ${kind}`}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setSheetOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleSave} disabled={!form.title.trim()}>
              Save {kind}
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Title</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Description / Policy Body</label>
            <textarea
              rows={6}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              className="w-full rounded border border-[#D5DBD7] p-2.5"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Attachment Filename (optional PDF/Doc)</label>
            <input
              type="text"
              value={form.attachment_name}
              onChange={(e) => setForm({ ...form, attachment_name: e.target.value })}
              placeholder="e.g. mentoring_guideline_handbook.pdf"
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>
        </div>
      </SideSheet>
    </div>
  );
}

// =========================================================================
// 3. REPORTS TAB (4 REPORTS + SEMESTER CLARIFICATION + ADVANCED FILTERS)
// =========================================================================

export function MentoringReportsTab({
  lookups,
  onPrintReport,
  onOpenMentee360,
}: {
  lookups: any;
  onPrintReport: (reportCode: string, filters: Record<string, any>) => void;
  onOpenMentee360: (studentId: string) => void;
}) {
  const [reportCode, setReportCode] = useState<
    'meetings_report' | 'mentor_count_report' | 'mentees_detail_report' | 'class_mapping_report'
  >('meetings_report');
  const [reportData, setReportData] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);

  // Advanced Filters across reports
  const [ayId, setAyId] = useState('all');
  const [termId, setTermId] = useState('all');
  const [deptId, setDeptId] = useState('all');
  const [progId, setProgId] = useState('all');
  const [secId, setSecId] = useState('all');
  const [mentorId, setMentorId] = useState('all');
  const [attendanceFilter, setAttendanceFilter] = useState('all');
  const [visibilityFilter, setVisibilityFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');

  const buildFilterObj = useCallback(() => {
    const f: Record<string, string> = {};
    if (ayId !== 'all') f.academic_year_id = ayId;
    if (termId !== 'all') f.term_id = termId;
    if (deptId !== 'all') f.department_id = deptId;
    if (progId !== 'all') f.program_id = progId;
    if (secId !== 'all') f.section_id = secId;
    if (mentorId !== 'all') f.mentor_id = mentorId;
    if (attendanceFilter !== 'all') f.attendance_status = attendanceFilter;
    if (visibilityFilter !== 'all') f.assignment_visibility = visibilityFilter;
    if (fromDate) f.from_date = fromDate;
    if (toDate) f.to_date = toDate;
    if (search.trim()) f.search = search.trim();
    return f;
  }, [
    ayId,
    termId,
    deptId,
    progId,
    secId,
    mentorId,
    attendanceFilter,
    visibilityFilter,
    fromDate,
    toDate,
    search,
  ]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams(buildFilterObj()).toString();
    const r = await fetch(`/api/v1/mentoring/reports/${reportCode}${qs ? `?${qs}` : ''}`, {
      credentials: 'include',
    });
    if (r.ok) {
      setReportData(await r.json());
    }
    setLoading(false);
  }, [reportCode, buildFilterObj]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const exportCsv = async () => {
    const qs = new URLSearchParams(buildFilterObj()).toString();
    const r = await fetch(`/api/v1/mentoring/reports/${reportCode}/export${qs ? `?${qs}` : ''}`, {
      credentials: 'include',
    });
    const csv = await r.text();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportCode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4" data-testid="mentoring-reports-tab">
      {/* Report Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {[
          { code: 'meetings_report', title: 'Mentoring Meetings Report', sub: 'Recent-to-old, attendance & attachments' },
          { code: 'mentor_count_report', title: 'Mentor Mentee Count Report', sub: 'Active/inactive load & advanced filters' },
          { code: 'mentees_detail_report', title: 'Mentees Detail Report', sub: 'Mentor assignment visibility & serial order' },
          { code: 'class_mapping_report', title: 'Class-wise Mentor Mapping', sub: 'Section coverage & mapped faculty' },
        ].map((rc) => (
          <button
            key={rc.code}
            type="button"
            onClick={() => setReportCode(rc.code as any)}
            className={`text-left rounded-lg border p-3 transition-colors ${
              reportCode === rc.code
                ? 'border-[#1E3A5F] bg-[#E6ECF3]'
                : 'border-[#D5DBD7] bg-white hover:bg-[#F4F6F3]'
            }`}
          >
            <div className="text-xs font-bold text-[#22272B]">{rc.title}</div>
            <div className="text-[11px] text-[#5D676E] mt-0.5">{rc.sub}</div>
          </button>
        ))}
      </div>

      {/* Semester-wise Filtering Clarification Banner */}
      <div className="rounded-lg border border-[#C3D4E7] bg-[#E6ECF3]/60 px-3.5 py-2.5 text-xs text-[#1E3A5F]">
        <strong>Semester-wise Filtering Clarification:</strong>{' '}
        {reportData?.semester_filtering_clarification ||
          'Filtering by Semester scopes meetings by explicit semester tag, semester date window, or enrolled mentee semester; and scopes mentee counts by active semester section enrollment.'}
      </div>

      {/* Advanced Filters Bar */}
      <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[#22272B]">Advanced Report Filters</span>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={exportCsv}>
              Export CSV
            </Button>
            <Button variant="primary" size="sm" onClick={() => onPrintReport(reportCode, buildFilterObj())}>
              Print report PDF
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search agenda, mentor, student..."
            className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
          />
          <select
            aria-label="Academic year filter"
            value={ayId}
            onChange={(e) => setAyId(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
          >
            <option value="all">All academic years</option>
            {(lookups?.academic_years || []).map((ay: any) => (
              <option key={ay.id} value={ay.id}>
                {ay.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Semester filter"
            value={termId}
            onChange={(e) => setTermId(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
          >
            <option value="all">All semesters</option>
            {(lookups?.terms || []).map((t: any) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Department filter"
            value={deptId}
            onChange={(e) => setDeptId(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
          >
            <option value="all">All departments</option>
            {(lookups?.departments || []).map((d: any) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Class section filter"
            value={secId}
            onChange={(e) => setSecId(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
          >
            <option value="all">All classes / sections</option>
            {(lookups?.sections || []).map((s: any) => (
              <option key={s.id} value={s.id}>
                {s.program_code} • {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Mentor filter"
            value={mentorId}
            onChange={(e) => setMentorId(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
          >
            <option value="all">All mentors</option>
            {(lookups?.mentors || []).map((m: any) => (
              <option key={m.id} value={m.id}>
                {m.employee_code} — {m.name}
              </option>
            ))}
          </select>
          {reportCode === 'meetings_report' && (
            <select
              aria-label="Attendance status filter"
              value={attendanceFilter}
              onChange={(e) => setAttendanceFilter(e.target.value)}
              className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
            >
              <option value="all">All attendance statuses</option>
              <option value="attended">Has present mentees</option>
              <option value="absent">Has absent mentees</option>
            </select>
          )}
          {reportCode === 'mentees_detail_report' && (
            <select
              aria-label="Mentor assignment visibility filter"
              value={visibilityFilter}
              onChange={(e) => setVisibilityFilter(e.target.value)}
              className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
            >
              <option value="all">All students (Assigned &amp; Unassigned)</option>
              <option value="assigned">Assigned (Active)</option>
              <option value="unassigned">Unassigned</option>
              <option value="inactive_only">Inactive (Past Mentor Only)</option>
            </select>
          )}
          <input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
          />
          <input
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
          />
        </div>
      </div>

      {/* Report Content */}
      {loading ? (
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-8 text-center text-sm text-[#5D676E]">
          Generating report...
        </div>
      ) : reportCode === 'meetings_report' ? (
        <div className="space-y-3">
          {(reportData?.rows || []).map((m: any) => (
            <div key={m.id} className="rounded-lg border border-[#D5DBD7] bg-white p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap justify-between items-start gap-2">
                <div>
                  <div className="text-sm font-bold text-[#22272B]">{m.agenda}</div>
                  <div className="text-[#5D676E]">
                    {m.held_at_ddmmyyyy} • Mentor: <strong>{m.mentor_name}</strong> ({m.mentor_code}) •{' '}
                    {m.department_name} • Semester: {m.semester_name}
                  </div>
                </div>
                <Badge variant="info">{m.attendance_summary}</Badge>
              </div>

              {/* Mentee Attendance Status Display */}
              <div className="flex flex-wrap gap-1.5">
                {(m.mentee_attendance || []).map((ma: any) => (
                  <Badge key={ma.student_id} variant={ma.attended ? 'success' : 'danger'}>
                    #{ma.serial_no ?? '-'} {ma.student_name}: {ma.attendance_status}
                  </Badge>
                ))}
              </div>

              {/* Attachment View */}
              {(m.attachments || []).length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#22272B]">Attachments:</span>
                  {m.attachments.map((f: any) => (
                    <a
                      key={f.id}
                      href={f.download_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#1E3A5F] font-semibold underline"
                    >
                      {f.file_name}
                    </a>
                  ))}
                </div>
              )}

              {/* Multi-line Mentor Replies */}
              {(m.responses || []).filter((r: any) => r.mentor_reply).length > 0 && (
                <div className="space-y-1 pt-1">
                  {m.responses
                    .filter((r: any) => r.mentor_reply)
                    .map((r: any, idx: number) => (
                      <div key={idx} className="rounded bg-[#F4F6F3] p-2 whitespace-pre-wrap">
                        <strong>{r.student_name} — Mentor Reply:</strong>
                        {'\n'}
                        {r.mentor_reply}
                      </div>
                    ))}
                </div>
              )}
            </div>
          ))}

          {/* Mentor Signature Provision Preview */}
          {reportData?.signature_provision?.show_mentor_signature && (
            <div className="rounded-lg border border-dashed border-[#23362F] bg-white p-4 grid grid-cols-3 gap-4 text-center text-xs font-semibold text-[#22272B]">
              <div className="pt-6 border-t border-[#D5DBD7]">
                {reportData.signature_provision.mentor_signature_label}
              </div>
              <div className="pt-6 border-t border-[#D5DBD7]">
                {reportData.signature_provision.hod_signature_label}
              </div>
              <div className="pt-6 border-t border-[#D5DBD7]">
                {reportData.signature_provision.principal_signature_label}
              </div>
            </div>
          )}
        </div>
      ) : reportCode === 'mentor_count_report' ? (
        <div className="overflow-x-auto rounded-lg border border-[#D5DBD7] bg-white">
          <table className="w-full text-left text-[13px] leading-[18px]">
            <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-xs font-semibold text-[#5D676E]">
              <tr>
                <th className="px-4 py-3">Mentor</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Active Mentees</th>
                <th className="px-4 py-3">Inactive Mentees</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Meetings Held</th>
                <th className="px-4 py-3">Attendance %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {(reportData?.rows || []).map((r: any) => (
                <tr key={r.mentor_id}>
                  <td className="px-4 py-3 font-semibold">
                    {r.mentor_name} ({r.mentor_code})
                  </td>
                  <td className="px-4 py-3">{r.department_name}</td>
                  <td className="px-4 py-3">{r.active_mentees}</td>
                  <td className="px-4 py-3">{r.inactive_mentees}</td>
                  <td className="px-4 py-3 font-bold">{r.total_mentees}</td>
                  <td className="px-4 py-3">{r.meetings_held}</td>
                  <td className="px-4 py-3">{r.attendance_pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : reportCode === 'mentees_detail_report' ? (
        <div className="overflow-x-auto rounded-lg border border-[#D5DBD7] bg-white">
          <table className="w-full text-left text-[13px] leading-[18px]">
            <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-xs font-semibold text-[#5D676E]">
              <tr>
                <th className="px-4 py-3">Serial No</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Class / Semester</th>
                <th className="px-4 py-3">Assignment Visibility</th>
                <th className="px-4 py-3">Assigned Mentor</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3 text-right">360°</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {(reportData?.rows || []).map((r: any) => (
                <tr key={r.student_id}>
                  <td className="px-4 py-3 font-semibold text-[#1E3A5F]">#{r.serial_no ?? '-'}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold">{r.student_name}</div>
                    <div className="text-xs text-[#5D676E]">{r.admission_no}</div>
                  </td>
                  <td className="px-4 py-3">
                    {r.program_code} • {r.semester_name} ({r.section_name})
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={
                        r.assignment_visibility === 'Assigned (Active)'
                          ? 'success'
                          : r.assignment_visibility === 'Unassigned'
                            ? 'danger'
                            : 'neutral'
                      }
                    >
                      {r.assignment_visibility}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">{r.mentor_name}</td>
                  <td className="px-4 py-3">
                    {r.from_date_ddmmyyyy} → {r.to_date_ddmmyyyy}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="secondary" size="sm" onClick={() => onOpenMentee360(String(r.student_id))}>
                      360° view
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[#D5DBD7] bg-white">
          <table className="w-full text-left text-[13px] leading-[18px]">
            <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-xs font-semibold text-[#5D676E]">
              <tr>
                <th className="px-4 py-3">Program &amp; Semester</th>
                <th className="px-4 py-3">Class / Section</th>
                <th className="px-4 py-3">Total Students</th>
                <th className="px-4 py-3">Mapped</th>
                <th className="px-4 py-3">Unmapped</th>
                <th className="px-4 py-3">Coverage %</th>
                <th className="px-4 py-3">Mapped Mentors</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {(reportData?.rows || []).map((r: any) => (
                <tr key={r.class_key}>
                  <td className="px-4 py-3">
                    {r.program_code} • {r.semester_name}
                  </td>
                  <td className="px-4 py-3 font-semibold">{r.section_name}</td>
                  <td className="px-4 py-3">{r.total_students}</td>
                  <td className="px-4 py-3 text-[#1F7A4D] font-semibold">{r.mapped_students}</td>
                  <td className="px-4 py-3 text-[#B42318] font-semibold">{r.unmapped_students}</td>
                  <td className="px-4 py-3">{r.mapping_coverage_pct}%</td>
                  <td className="px-4 py-3 text-xs">{r.mentors_summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// 4. SETTING TAB (CUSTOM HEADER & FOOTER + MENTOR SIGNATURE PROVISION)
// =========================================================================

export function MentoringSettingsTab({
  initialSettings,
  onSaved,
  onTestPrint,
}: {
  initialSettings: any;
  onSaved: (msg: string) => void;
  onTestPrint: () => void;
}) {
  const [form, setForm] = useState({
    custom_header_html: initialSettings?.custom_header_html || '',
    custom_footer_html: initialSettings?.custom_footer_html || '',
    show_mentor_signature: initialSettings?.show_mentor_signature ?? true,
    mentor_signature_label: initialSettings?.mentor_signature_label || 'Signature of Faculty Mentor',
    hod_signature_label: initialSettings?.hod_signature_label || 'Head of Department / Mentoring Coordinator',
    principal_signature_label: initialSettings?.principal_signature_label || 'Dean Academics / Principal',
    order_mentees_by_serial_no: initialSettings?.order_mentees_by_serial_no ?? true,
    show_inactive_mentees_on_dashboard: initialSettings?.show_inactive_mentees_on_dashboard ?? true,
    require_transfer_approval: initialSettings?.require_transfer_approval ?? true,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialSettings) {
      setForm((prev) => ({ ...prev, ...initialSettings }));
    }
  }, [initialSettings]);

  const saveSettings = async () => {
    setSaving(true);
    const r = await fetch('/api/v1/mentoring/settings', {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    setSaving(false);
    if (r.ok) {
      onSaved('Saved custom header, footer, and mentor signature configuration.');
    }
  };

  return (
    <div
      className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4 text-xs"
      data-testid="mentoring-settings-tab"
    >
      <div>
        <h3 className="text-base font-bold text-[#22272B]">
          Custom Header and Footer Configuration for Mentoring Reports
        </h3>
        <p className="text-[#5D676E] mt-0.5">
          Synchronized with the default <code>document_template</code> used by Mentoring PDF prints and reports.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block font-semibold text-[#22272B] mb-1">
            Custom Report Header HTML
          </label>
          <textarea
            rows={4}
            value={form.custom_header_html}
            onChange={(e) => setForm({ ...form, custom_header_html: e.target.value })}
            className="w-full rounded border border-[#D5DBD7] p-2.5 font-mono text-xs"
          />
        </div>
        <div>
          <label className="block font-semibold text-[#22272B] mb-1">
            Custom Report Footer HTML
          </label>
          <textarea
            rows={4}
            value={form.custom_footer_html}
            onChange={(e) => setForm({ ...form, custom_footer_html: e.target.value })}
            className="w-full rounded border border-[#D5DBD7] p-2.5 font-mono text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block font-semibold mb-1">Mentor Signature Label</label>
          <input
            type="text"
            value={form.mentor_signature_label}
            onChange={(e) => setForm({ ...form, mentor_signature_label: e.target.value })}
            className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
          />
        </div>
        <div>
          <label className="block font-semibold mb-1">HoD / Coordinator Signature Label</label>
          <input
            type="text"
            value={form.hod_signature_label}
            onChange={(e) => setForm({ ...form, hod_signature_label: e.target.value })}
            className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
          />
        </div>
        <div>
          <label className="block font-semibold mb-1">Principal / Dean Signature Label</label>
          <input
            type="text"
            value={form.principal_signature_label}
            onChange={(e) => setForm({ ...form, principal_signature_label: e.target.value })}
            className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-5 pt-1">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(form.show_mentor_signature)}
            onChange={(e) => setForm({ ...form, show_mentor_signature: e.target.checked })}
          />
          <span>Show Mentor Signature Provision in Mentoring Meeting Report</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(form.order_mentees_by_serial_no)}
            onChange={(e) => setForm({ ...form, order_mentees_by_serial_no: e.target.checked })}
          />
          <span>Order mentees by Admission Serial Number</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(form.show_inactive_mentees_on_dashboard)}
            onChange={(e) => setForm({ ...form, show_inactive_mentees_on_dashboard: e.target.checked })}
          />
          <span>Show Active &amp; Inactive mentees on Mentor Dashboard</span>
        </label>
      </div>

      <div className="flex justify-end gap-2 pt-2 border-t border-[#D5DBD7]">
        <Button variant="secondary" size="sm" onClick={onTestPrint}>
          Preview report PDF
        </Button>
        <Button variant="primary" size="sm" onClick={saveSettings} loading={saving}>
          Save mentoring settings
        </Button>
      </div>
    </div>
  );
}
