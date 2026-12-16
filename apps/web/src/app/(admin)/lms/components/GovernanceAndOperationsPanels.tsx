'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Button, Badge, SideSheet, EmptyState } from '@campus-erp/ui';

interface SharedPanelProps {
  lookups: any;
  reportCatalog?: any[];
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  fetchJson: (url: string) => Promise<any>;
  triggerCsvDownload: (csv: string, filename: string) => void;
  onOpenCourse?: (courseId: string) => Promise<void>;
  onPrintPreview: (doc: any) => void;
}

// =========================================================================
// 1. COURSE UNIT APPROVAL & MANAGE APPROVER PANEL
// =========================================================================
export function ApprovalsAndApproversPanel({
  lookups,
  apiAction,
  fetchJson,
}: SharedPanelProps) {
  const [queueTab, setQueueTab] = useState<'pending' | 'approved' | 'change_requested'>('pending');
  const [units, setUnits] = useState<any[]>([]);
  const [previewItem, setPreviewItem] = useState<any>(null);
  const [reviewRemarks, setReviewRemarks] = useState('');

  // Manage Approver state
  const [approvers, setApprovers] = useState<any[]>([]);
  const [approverSearch, setApproverSearch] = useState('');
  const [approverLevelFilter, setApproverLevelFilter] = useState('all');
  const [newApproverUserId, setNewApproverUserId] = useState('');
  const [newApproverRoleId, setNewApproverRoleId] = useState('');
  const [newApproverLevel, setNewApproverLevel] = useState('1');

  useEffect(() => {
    if (lookups?.users?.[0]) setNewApproverUserId((p) => p || lookups.users[0].id);
  }, [lookups]);

  const loadApprovals = useCallback(async () => {
    const params = new URLSearchParams({ approval_status: queueTab, limit: '100' });
    const aParams = new URLSearchParams();
    if (approverSearch.trim()) aParams.set('search', approverSearch.trim());
    if (approverLevelFilter !== 'all') aParams.set('level', approverLevelFilter);

    const [cntRes, appRes] = await Promise.all([
      fetchJson(`/api/v1/lms/contents?${params.toString()}`),
      fetchJson(`/api/v1/lms/approvers?${aParams.toString()}`),
    ]);
    setUnits(cntRes?.data || []);
    setApprovers(appRes?.data || []);
  }, [queueTab, approverSearch, approverLevelFilter, fetchJson]);

  useEffect(() => {
    loadApprovals().catch(() => {});
  }, [loadApprovals]);

  const openUnitPreview = async (id: string) => {
    const detail = await fetchJson(`/api/v1/lms/contents/${id}`);
    setPreviewItem(detail);
    setReviewRemarks('');
  };

  return (
    <div className="space-y-6" data-testid="lms-approvals-tab">
      {/* Course Unit Approval */}
      <section className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#22272B]">Course unit approval</h2>
            <p className="text-xs text-[#5D676E]">
              Content goes live to learners only after approval when the college has active LMS approvers.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'pending', label: 'Pending for approval units' },
                { id: 'approved', label: 'Approval units' },
                { id: 'change_requested', label: 'Request for change units' },
              ] as const
            ).map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setQueueTab(q.id)}
                className={`px-3 py-1.5 rounded text-xs font-semibold ${
                  queueTab === q.id ? 'bg-[#1E3A5F] text-white' : 'bg-[#F4F6F3] text-[#22272B]'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>

        {units.length === 0 ? (
          <EmptyState
            title={`No ${queueTab.replace('_', ' ')} units`}
            description="Switch approval status tabs above or submit unit content for approval from Created Courses."
          />
        ) : (
          <div className="border border-[#D5DBD7] rounded overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  <th className="p-2.5">Course &amp; unit</th>
                  <th className="p-2.5">Material</th>
                  <th className="p-2.5">Author</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {units.map((u: any) => (
                  <tr key={u.id}>
                    <td className="p-2.5">
                      <div className="font-semibold text-[#22272B]">{u.course_title}</div>
                      <div className="text-[#5D676E]">
                        Unit {u.module_seq}: {u.module_title}
                      </div>
                    </td>
                    <td className="p-2.5">
                      <Badge variant="info">{(u.display_kind || u.kind).toUpperCase()}</Badge>{' '}
                      <span className="font-medium">{u.title}</span>
                    </td>
                    <td className="p-2.5">{u.owner_name}</td>
                    <td className="p-2.5">
                      <Badge
                        variant={
                          u.approval_status === 'approved'
                            ? 'success'
                            : u.approval_status === 'change_requested'
                            ? 'danger'
                            : 'attention'
                        }
                      >
                        {u.approval_status.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="p-2.5">
                      <Button variant="primary" size="sm" onClick={() => openUnitPreview(u.id)}>
                        Preview &amp; approve unit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Manage Approver (settings) */}
      <section className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-4" data-testid="lms-manage-approver-section">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#22272B]">Manage LMS approvers</h2>
            <p className="text-xs text-[#5D676E]">
              Assign or unassign LMS content approvers by user or role and filter approval levels.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => loadApprovals()}>
            Refresh list
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="Filter approvers"
              placeholder="Filter approver name or role..."
              value={approverSearch}
              onChange={(e) => setApproverSearch(e.target.value)}
              className="flex-1 px-3 py-2 border border-[#D5DBD7] rounded"
            />
            <select
              aria-label="Filter approver level"
              value={approverLevelFilter}
              onChange={(e) => setApproverLevelFilter(e.target.value)}
              className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="all">All levels</option>
              <option value="1">Level 1</option>
              <option value="2">Level 2</option>
            </select>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiAction(
                '/api/v1/lms/approvers',
                'POST',
                {
                  approver_user_id: newApproverUserId || null,
                  approver_role_id: newApproverRoleId || null,
                  level: Number(newApproverLevel || 1),
                  subject_type: 'lms_content',
                },
                'Assigned LMS approver'
              );
              await loadApprovals();
            }}
            className="flex flex-wrap gap-2"
          >
            <select
              aria-label="Select approver user"
              value={newApproverUserId}
              onChange={(e) => setNewApproverUserId(e.target.value)}
              className="flex-1 px-2 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="">Select user...</option>
              {(lookups?.users || []).map((u: any) => (
                <option key={u.id} value={u.id}>
                  {u.full_name} ({u.username})
                </option>
              ))}
            </select>
            <select
              aria-label="Select approver role"
              value={newApproverRoleId}
              onChange={(e) => setNewApproverRoleId(e.target.value)}
              className="px-2 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="">Or role...</option>
              {(lookups?.roles || []).map((r: any) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Approval level"
              value={newApproverLevel}
              onChange={(e) => setNewApproverLevel(e.target.value)}
              className="px-2 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="1">L1</option>
              <option value="2">L2</option>
            </select>
            <Button type="submit" variant="primary" size="sm">
              Assign LMS approver
            </Button>
          </form>
        </div>

        <div className="border border-[#D5DBD7] rounded overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F6F3] text-[#5D676E]">
              <tr>
                <th className="p-2.5">Level</th>
                <th className="p-2.5">Assigned approver user / role</th>
                <th className="p-2.5">Subject</th>
                <th className="p-2.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {approvers.map((ap: any) => (
                <tr key={ap.id}>
                  <td className="p-2.5 font-semibold">Level {ap.level}</td>
                  <td className="p-2.5">
                    {ap.approver_user_name || ap.approver_role_name || `Approver #${ap.id}`}
                  </td>
                  <td className="p-2.5">{ap.subject_type}</td>
                  <td className="p-2.5">
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={async () => {
                        await apiAction(
                          `/api/v1/lms/approvers/${ap.id}`,
                          'DELETE',
                          undefined,
                          'Unassigned LMS approver'
                        );
                        await loadApprovals();
                      }}
                    >
                      Unassign LMS approver
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Preview & Approve SideSheet */}
      <SideSheet
        isOpen={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={`Preview & review: ${previewItem?.title || ''}`}
        subtitle={`${previewItem?.course_title || ''} · Unit ${previewItem?.module_seq || ''}: ${previewItem?.module_title || ''}`}
      >
        {previewItem && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-[#F4F6F3] rounded border border-[#D5DBD7] space-y-1.5">
              <div>
                Content type: <strong>{(previewItem.display_kind || previewItem.kind).toUpperCase()}</strong>
              </div>
              {previewItem.file_name && <div>Attached file: {previewItem.file_name}</div>}
              {previewItem.url && <div>External URL: {previewItem.url}</div>}
              {previewItem.test_paper && (
                <div>
                  LMS Test paper: {previewItem.test_paper.questions?.length || 0} questions · Max{' '}
                  {previewItem.test_paper.max_marks} marks
                </div>
              )}
              <div>
                Current status: <strong>{previewItem.approval_status}</strong>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Reviewer remarks</label>
              <textarea
                rows={3}
                aria-label="Reviewer remarks"
                value={reviewRemarks}
                onChange={(e) => setReviewRemarks(e.target.value)}
                placeholder="Add pedagogical or quality feedback..."
                className="w-full p-2 border border-[#D5DBD7] rounded"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="md"
                onClick={async () => {
                  await apiAction(
                    `/api/v1/lms/contents/${previewItem.id}/review`,
                    'POST',
                    { decision: 'approved', remarks: reviewRemarks || 'Approved for learners' },
                    'Approved unit content — content is now live'
                  );
                  setPreviewItem(null);
                  await loadApprovals();
                }}
              >
                Approve unit
              </Button>
              <Button
                variant="danger"
                size="md"
                onClick={async () => {
                  await apiAction(
                    `/api/v1/lms/contents/${previewItem.id}/review`,
                    'POST',
                    {
                      decision: 'change_requested',
                      remarks: reviewRemarks || 'Please revise and re-submit',
                    },
                    'Requested changes on unit content'
                  );
                  setPreviewItem(null);
                  await loadApprovals();
                }}
              >
                Request for change
              </Button>
            </div>

            {previewItem.reviews?.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-[#D5DBD7]">
                <div className="font-bold text-[#22272B]">Review history</div>
                {previewItem.reviews.map((rv: any) => (
                  <div key={rv.id} className="p-2 bg-[#F4F6F3] rounded">
                    <strong>{rv.decision}</strong> by {rv.reviewer_name} on {rv.decided_on_display}
                    {rv.remarks && <div className="text-[#5D676E]">{rv.remarks}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </SideSheet>
    </div>
  );
}

// =========================================================================
// 2. INSTITUTE COLLABORATION PANEL (Sender & Receiver x Pending/Approved/Declined)
// =========================================================================
export function InstituteCollaborationPanel({
  apiAction,
  fetchJson,
  triggerCsvDownload,
}: SharedPanelProps) {
  const [direction, setDirection] = useState<'sender' | 'receiver'>('receiver');
  const [statusTab, setStatusTab] = useState<'pending' | 'approved' | 'declined'>('pending');
  const [requests, setRequests] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>({});

  const loadRequests = useCallback(async () => {
    const res = await fetchJson(
      `/api/v1/lms/collaboration-requests?direction=${direction}&status=${statusTab}`
    );
    setRequests(res?.data || []);
    setSummary(res?.summary || {});
  }, [direction, statusTab, fetchJson]);

  useEffect(() => {
    loadRequests().catch(() => {});
  }, [loadRequests]);

  return (
    <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-4" data-testid="lms-collaboration-tab">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#22272B]">Institute collaboration</h2>
          <p className="text-xs text-[#5D676E]">
            Manage cross-college LMS course collaboration requests (only collaboration request rows are shared across the two colleges).
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={async () => {
            const exp = await fetchJson('/api/v1/lms/collaboration-requests/export');
            triggerCsvDownload(exp.csv, exp.file_name || 'collaboration_requests.csv');
          }}
        >
          Export collaboration CSV
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setDirection('sender')}
            className={`px-3 py-1.5 rounded text-xs font-semibold ${
              direction === 'sender' ? 'bg-[#23362F] text-white' : 'bg-[#F4F6F3] text-[#22272B]'
            }`}
          >
            Sender requests
          </button>
          <button
            type="button"
            onClick={() => setDirection('receiver')}
            className={`px-3 py-1.5 rounded text-xs font-semibold ${
              direction === 'receiver' ? 'bg-[#23362F] text-white' : 'bg-[#F4F6F3] text-[#22272B]'
            }`}
          >
            Receiver requests
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['pending', 'approved', 'declined'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusTab(st)}
              className={`px-3 py-1.5 rounded text-xs font-medium capitalize ${
                statusTab === st ? 'bg-[#1E3A5F] text-white' : 'bg-[#F4F6F3] text-[#22272B]'
              }`}
            >
              {st === 'pending' ? 'Pending for approval' : st} (
              {summary[`${direction}_${st}`] ?? 0})
            </button>
          ))}
        </div>
      </div>

      {requests.length === 0 ? (
        <EmptyState
          title={`No ${direction} ${statusTab} requests`}
          description="Send a collaboration request from any Created Course workspace or switch status filters above."
        />
      ) : (
        <div className="border border-[#D5DBD7] rounded overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F6F3] text-[#5D676E]">
              <tr>
                <th className="p-2.5">Sender college</th>
                <th className="p-2.5">Receiver college</th>
                <th className="p-2.5">Course</th>
                <th className="p-2.5">Status</th>
                <th className="p-2.5">Requested / decided</th>
                <th className="p-2.5">Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {requests.map((cr: any) => (
                <tr key={cr.id}>
                  <td className="p-2.5 font-medium">{cr.sender_institution_name}</td>
                  <td className="p-2.5 font-medium">{cr.receiver_institution_name}</td>
                  <td className="p-2.5">{cr.course_title}</td>
                  <td className="p-2.5">
                    <Badge
                      variant={
                        cr.status === 'approved'
                          ? 'success'
                          : cr.status === 'declined'
                          ? 'danger'
                          : 'attention'
                      }
                    >
                      {cr.status}
                    </Badge>
                  </td>
                  <td className="p-2.5 text-[#5D676E]">
                    {cr.created_on_display}
                    {cr.decided_on_display ? ` · Decided ${cr.decided_on_display}` : ''}
                  </td>
                  <td className="p-2.5 flex flex-wrap gap-1.5">
                    {cr.status !== 'approved' && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={async () => {
                          await apiAction(
                            `/api/v1/lms/collaboration-requests/${cr.id}/decide`,
                            'POST',
                            { decision: 'approved' },
                            'Approved collaboration request'
                          );
                          await loadRequests();
                        }}
                      >
                        Approve
                      </Button>
                    )}
                    {cr.status !== 'declined' && (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={async () => {
                          await apiAction(
                            `/api/v1/lms/collaboration-requests/${cr.id}/decide`,
                            'POST',
                            { decision: 'declined' },
                            'Declined collaboration request'
                          );
                          await loadRequests();
                        }}
                      >
                        Decline
                      </Button>
                    )}
                  </td>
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
// 3. EMPLOYEE'S LEARNINGS PANEL (Assignments, Platform Product Training, 3 Attempts)
// =========================================================================
export function EmployeeLearningsPanel({
  lookups,
  apiAction,
  fetchJson,
  triggerCsvDownload,
  onOpenCourse,
}: SharedPanelProps) {
  const [rows, setRows] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [trainingFilter, setTrainingFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Assign form
  const [assignCourseId, setAssignCourseId] = useState('');
  const [assignPersonId, setAssignPersonId] = useState('');
  const [assignInstructorId, setAssignInstructorId] = useState('');
  const [assignDueOn, setAssignDueOn] = useState('2027-01-31');

  // Assessment attempts SideSheet
  const [attemptDetail, setAttemptDetail] = useState<any>(null);

  const loadData = useCallback(async () => {
    const params = new URLSearchParams({ limit: '100' });
    if (deptFilter !== 'all') params.set('department_id', deptFilter);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (trainingFilter !== 'all') params.set('training_type', trainingFilter);
    if (search.trim()) params.set('search', search.trim());

    const [elRes, crRes] = await Promise.all([
      fetchJson(`/api/v1/lms/employee-learnings?${params.toString()}`),
      fetchJson('/api/v1/lms/courses?limit=100'),
    ]);
    setRows(elRes?.data || []);
    const cList = crRes?.data || [];
    setCourses(cList);
    if (cList[0]) setAssignCourseId((p) => p || cList[0].id);
    if (lookups?.employees?.[0]) {
      setAssignPersonId((p) => p || lookups.employees[0].person_id);
      setAssignInstructorId((p) => p || lookups.employees[0].id);
    }
  }, [deptFilter, statusFilter, trainingFilter, search, fetchJson, lookups]);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  return (
    <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-5" data-testid="lms-employee-learnings-tab">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#22272B]">Employee&apos;s learnings &amp; performance analysis</h2>
          <p className="text-xs text-[#5D676E]">
            Assign courses and Campus ERP platform product training to employees, assign mentors, send reminders, and inspect First, Second, and Third assessment attempts.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={async () => {
            const exp = await fetchJson('/api/v1/lms/employee-learnings/export');
            triggerCsvDownload(exp.csv, exp.file_name || 'employee_learnings.csv');
          }}
        >
          Export performance CSV
        </Button>
      </div>

      {/* Assign Course to Employee */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!assignCourseId || !assignPersonId) return;
          await apiAction(
            '/api/v1/lms/employee-learnings',
            'POST',
            {
              lms_course_id: assignCourseId,
              person_id: assignPersonId,
              instructor_id: assignInstructorId || null,
              due_on: assignDueOn || null,
            },
            'Assigned course to employee'
          );
          await loadData();
        }}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 p-3.5 bg-[#F4F6F3] rounded border border-[#D5DBD7] text-xs"
      >
        <select
          aria-label="Course to assign"
          value={assignCourseId}
          onChange={(e) => setAssignCourseId(e.target.value)}
          className="px-2.5 py-2 border border-[#D5DBD7] rounded bg-white"
        >
          {courses.map((c: any) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
        <select
          aria-label="Employee learner"
          value={assignPersonId}
          onChange={(e) => setAssignPersonId(e.target.value)}
          className="px-2.5 py-2 border border-[#D5DBD7] rounded bg-white"
        >
          {(lookups?.employees || []).map((emp: any) => (
            <option key={emp.person_id} value={emp.person_id}>
              {emp.full_name} ({emp.employee_code})
            </option>
          ))}
        </select>
        <select
          aria-label="Assigned mentor instructor"
          value={assignInstructorId}
          onChange={(e) => setAssignInstructorId(e.target.value)}
          className="px-2.5 py-2 border border-[#D5DBD7] rounded bg-white"
        >
          <option value="">Assign instructor (optional)</option>
          {(lookups?.employees || []).map((emp: any) => (
            <option key={emp.id} value={emp.id}>
              Mentor: {emp.full_name}
            </option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Due date"
          value={assignDueOn}
          onChange={(e) => setAssignDueOn(e.target.value)}
          className="px-2.5 py-2 border border-[#D5DBD7] rounded bg-white"
        />
        <Button type="submit" variant="primary" size="sm">
          Assign course to employee
        </Button>
      </form>

      {/* Performance Analysis Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
        <input
          type="text"
          aria-label="Search employee learnings"
          placeholder="Search employee or course..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="px-3 py-2 border border-[#D5DBD7] rounded"
        />
        <select
          aria-label="Filter department"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
        >
          <option value="all">All departments</option>
          {(lookups?.departments || []).map((d: any) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter completion status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
        >
          <option value="all">All statuses</option>
          <option value="completed">Completed</option>
          <option value="in_progress">In progress</option>
          <option value="not_started">Not started</option>
          <option value="overdue">Overdue</option>
        </select>
        <select
          aria-label="Filter training type"
          value={trainingFilter}
          onChange={(e) => setTrainingFilter(e.target.value)}
          className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
        >
          <option value="all">All employee courses</option>
          <option value="platform_training">Campus ERP platform product training</option>
          <option value="academic">Academic &amp; FDP courses</option>
        </select>
      </div>

      {/* Table */}
      <div className="border border-[#D5DBD7] rounded overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F4F6F3] text-[#5D676E]">
            <tr>
              <th className="p-2.5">Employee</th>
              <th className="p-2.5">Course</th>
              <th className="p-2.5">Instructor &amp; due</th>
              <th className="p-2.5">Progress</th>
              <th className="p-2.5">1st / 2nd / 3rd attempt</th>
              <th className="p-2.5">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D5DBD7]">
            {rows.map((r: any) => (
              <tr key={r.id}>
                <td className="p-2.5">
                  <div className="font-semibold text-[#22272B]">{r.employee_name}</div>
                  <div className="text-[#5D676E]">
                    {r.employee_code} · {r.department_name}
                  </div>
                </td>
                <td className="p-2.5">
                  <div className="font-medium text-[#22272B]">{r.course_title}</div>
                  {r.is_platform_product_training && (
                    <Badge variant="info">Platform product training</Badge>
                  )}
                </td>
                <td className="p-2.5">
                  <div>{r.instructor_name || 'Unassigned'}</div>
                  <div className="text-[#5D676E]">
                    Due: {r.due_on_display || '—'}
                    {r.last_reminded_display ? ` · Reminded ${r.last_reminded_display}` : ''}
                  </div>
                </td>
                <td className="p-2.5 font-bold">{r.progress_pct}%</td>
                <td className="p-2.5 font-mono">
                  {r.first_attempt_score ?? '—'} / {r.second_attempt_score ?? '—'} /{' '}
                  {r.third_attempt_score ?? '—'}
                </td>
                <td className="p-2.5 flex flex-wrap gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      await apiAction(
                        `/api/v1/lms/employee-learnings/${r.id}/remind`,
                        'POST',
                        {},
                        `Sent reminder to ${r.employee_name}`
                      );
                      await loadData();
                    }}
                  >
                    Send reminder
                  </Button>
                  {r.enrollment_id && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        const det = await fetchJson(
                          `/api/v1/lms/enrollments/${r.enrollment_id}/assessments`
                        );
                        setAttemptDetail(det);
                      }}
                    >
                      View assessment
                    </Button>
                  )}
                  {onOpenCourse && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onOpenCourse(r.lms_course_id)}
                    >
                      View detailed course
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* View Learner's Assessment (1st, 2nd, 3rd Attempt) */}
      <SideSheet
        isOpen={Boolean(attemptDetail)}
        onClose={() => setAttemptDetail(null)}
        title={`Learner assessment: ${attemptDetail?.enrollment?.learner_name || ''}`}
        subtitle={`Course: ${attemptDetail?.enrollment?.course_title || ''} · Progress ${attemptDetail?.enrollment?.progress_pct || '0'}%`}
      >
        {attemptDetail && (
          <div className="space-y-3 text-xs" data-testid="learner-attempts-drawer">
            {(attemptDetail.assessments || []).length === 0 ? (
              <p className="text-[#5D676E]">No LMS test assessments configured in this course.</p>
            ) : (
              attemptDetail.assessments.map((a: any) => (
                <div key={a.content_id} className="p-3 border border-[#D5DBD7] rounded space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#22272B]">{a.test_title}</span>
                    <Badge variant={a.passed ? 'success' : 'attention'}>
                      Best: {a.best_score ?? '—'} / {a.max_marks}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center bg-[#F4F6F3] p-2 rounded">
                    <div>
                      <div className="text-[#5D676E]">First attempt</div>
                      <div className="font-bold">{a.first_attempt?.score ?? 'Not taken'}</div>
                    </div>
                    <div>
                      <div className="text-[#5D676E]">Second attempt</div>
                      <div className="font-bold">{a.second_attempt?.score ?? 'Not taken'}</div>
                    </div>
                    <div>
                      <div className="text-[#5D676E]">Third attempt</div>
                      <div className="font-bold">{a.third_attempt?.score ?? 'Not taken'}</div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </SideSheet>
    </div>
  );
}

// =========================================================================
// 4. CERTIFICATES AND DESIGNS PANEL (document_template)
// =========================================================================
export function CertificatesAndDesignsPanel({
  apiAction,
  fetchJson,
}: SharedPanelProps) {
  const [certs, setCerts] = useState<any[]>([]);
  const [overview, setOverview] = useState<any>({});
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingCert, setEditingCert] = useState<any>(null);
  const [form, setForm] = useState({
    name: '',
    orientation: 'landscape',
    header_html:
      '<header style="text-align:center;border-bottom:3px double #23362F;padding-bottom:10px;"><h1>{{institute_name}}</h1><h2>Certificate of Excellence</h2><p>Certificate No: {{certificate_no}}</p></header>',
    body_html:
      '<div style="padding:18px;text-align:center;"><p>Awarded to <strong>{{learner_name}}</strong> for completing <strong>{{course_title}}</strong> on {{completion_date}}.</p></div>',
    footer_html:
      '<footer style="margin-top:20px;border-top:1px solid #D5DBD7;padding-top:8px;display:flex;justify-content:space-between;font-size:11px;"><span>Instructor: {{instructor_name}}</span><span>Principal</span></footer>',
    is_default: false,
  });

  const loadCerts = useCallback(async () => {
    const res = await fetchJson('/api/v1/lms/certificates');
    setCerts(res?.data || []);
    setOverview(res?.overview || {});
  }, [fetchJson]);

  useEffect(() => {
    loadCerts().catch(() => {});
  }, [loadCerts]);

  return (
    <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-4" data-testid="lms-certificates-tab">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#22272B]">Certificates and designs</h2>
          <p className="text-xs text-[#5D676E]">
            Design editable HTML/PDF course completion certificates in document_template ({overview.active_designs ?? 0} active · {overview.inactive_designs ?? 0} inactive).
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            setEditingCert(null);
            setForm((prev) => ({ ...prev, name: '' }));
            setSheetOpen(true);
          }}
        >
          Add certificate
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {certs.map((c: any) => (
          <div key={c.id} className="border border-[#D5DBD7] rounded-md p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-sm text-[#22272B]">{c.name}</span>
              <div className="flex items-center gap-1.5">
                {c.is_default && <Badge variant="info">Default</Badge>}
                <Badge variant={c.is_active ? 'success' : 'neutral'}>
                  {c.is_active ? 'Active' : 'Inactive'}
                </Badge>
              </div>
            </div>
            <div className="text-[#5D676E]">
              {c.page_size || 'A4'} · {c.orientation || 'landscape'} · Linked courses:{' '}
              {c.linked_courses_count || 0} · Issued: {c.issued_certificates_count || 0}
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditingCert(c);
                  setForm({
                    name: c.name,
                    orientation: c.orientation || 'landscape',
                    header_html: c.layout?.header_html || '',
                    body_html: c.body_html || '',
                    footer_html: c.layout?.footer_html || '',
                    is_default: Boolean(c.is_default),
                  });
                  setSheetOpen(true);
                }}
              >
                Edit certificate
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  await apiAction(
                    `/api/v1/lms/certificates/${c.id}/toggle-status`,
                    'POST',
                    {},
                    'Updated certificate active/inactive status'
                  );
                  await loadCerts();
                }}
              >
                {c.is_active ? 'Mark inactive' : 'Mark active'}
              </Button>
            </div>
          </div>
        ))}
      </div>

      <SideSheet
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingCert ? 'Edit certificate design' : 'Add certificate design'}
        subtitle="Merge parameters: {{institute_name}}, {{certificate_no}}, {{learner_name}}, {{course_title}}, {{instructor_name}}, {{completion_date}}"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const payload = {
              name: form.name,
              orientation: form.orientation,
              layout: { header_html: form.header_html, footer_html: form.footer_html },
              body_html: form.body_html,
              is_default: form.is_default,
            };
            if (editingCert) {
              await apiAction(`/api/v1/lms/certificates/${editingCert.id}`, 'PUT', payload, 'Updated certificate design');
            } else {
              await apiAction('/api/v1/lms/certificates', 'POST', payload, 'Created certificate design');
            }
            setSheetOpen(false);
            await loadCerts();
          }}
          className="space-y-3 text-xs"
        >
          <div>
            <label className="block font-semibold mb-1">Certificate name</label>
            <input
              type="text"
              required
              aria-label="Certificate design name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Orientation</label>
            <select
              value={form.orientation}
              onChange={(e) => setForm({ ...form, orientation: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="landscape">Landscape</option>
              <option value="portrait">Portrait</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Header HTML</label>
            <textarea
              rows={3}
              value={form.header_html}
              onChange={(e) => setForm({ ...form, header_html: e.target.value })}
              className="w-full p-2 border border-[#D5DBD7] rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Body HTML</label>
            <textarea
              rows={4}
              value={form.body_html}
              onChange={(e) => setForm({ ...form, body_html: e.target.value })}
              className="w-full p-2 border border-[#D5DBD7] rounded font-mono"
            />
          </div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.is_default}
              onChange={(e) => setForm({ ...form, is_default: e.target.checked })}
            />
            <span>Set as default LMS certificate template</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="md" onClick={() => setSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md">
              Save certificate
            </Button>
          </div>
        </form>
      </SideSheet>
    </div>
  );
}

// =========================================================================
// 5. ANALYTICAL REPORTS PANEL (All 16 Reports)
// =========================================================================
export function LmsReportsPanel({
  lookups,
  reportCatalog = [],
  apiAction,
  fetchJson,
  triggerCsvDownload,
  onPrintPreview,
}: SharedPanelProps) {
  const [selectedCode, setSelectedCode] = useState(
    reportCatalog[0]?.code || 'academic_year_course_count'
  );
  const [courseId, setCourseId] = useState('all');
  const [deptId, setDeptId] = useState('all');
  const [search, setSearch] = useState('');
  const [courses, setCourses] = useState<any[]>([]);
  const [reportData, setReportData] = useState<any>(null);

  const loadReport = useCallback(async () => {
    const params = new URLSearchParams();
    if (courseId !== 'all') params.set('lms_course_id', courseId);
    if (deptId !== 'all') params.set('department_id', deptId);
    if (search.trim()) params.set('search', search.trim());

    const [rep, cr] = await Promise.all([
      fetchJson(`/api/v1/lms/reports/${selectedCode}?${params.toString()}`),
      courses.length ? Promise.resolve({ data: courses }) : fetchJson('/api/v1/lms/courses?limit=100'),
    ]);
    setReportData(rep);
    if (!courses.length) setCourses(cr?.data || []);
  }, [selectedCode, courseId, deptId, search, fetchJson, courses]);

  useEffect(() => {
    loadReport().catch(() => {});
  }, [loadReport]);

  return (
    <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-4" data-testid="lms-reports-tab">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#22272B]">LMS analytical reports (16 reports)</h2>
          <p className="text-xs text-[#5D676E]">
            {reportData?.description || 'Select any of the 16 live LMS reports, apply filters, export CSV, or render PDF.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              const params = new URLSearchParams();
              if (courseId !== 'all') params.set('lms_course_id', courseId);
              if (deptId !== 'all') params.set('department_id', deptId);
              if (search.trim()) params.set('search', search.trim());
              const exp = await fetchJson(
                `/api/v1/lms/reports/${selectedCode}/export?${params.toString()}`
              );
              triggerCsvDownload(exp.csv, exp.file_name || `${selectedCode}.csv`);
            }}
          >
            Export report CSV
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={async () => {
              const doc = await apiAction(
                '/api/v1/lms/print',
                'POST',
                {
                  kind: 'report',
                  report_code: selectedCode,
                  filters: { lms_course_id: courseId, department_id: deptId, search },
                },
                'Rendered report PDF'
              );
              onPrintPreview(doc);
            }}
          >
            Print report PDF
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
        <select
          aria-label="Select LMS report"
          value={selectedCode}
          onChange={(e) => setSelectedCode(e.target.value)}
          className="md:col-span-2 px-3 py-2 border border-[#D5DBD7] rounded bg-white font-medium"
        >
          {reportCatalog.map((r: any) => (
            <option key={r.code} value={r.code}>
              {r.title}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter report by course"
          value={courseId}
          onChange={(e) => setCourseId(e.target.value)}
          className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
        >
          <option value="all">All courses</option>
          {courses.map((c: any) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter report by department"
          value={deptId}
          onChange={(e) => setDeptId(e.target.value)}
          className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
        >
          <option value="all">All departments</option>
          {(lookups?.departments || []).map((d: any) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      <div className="border border-[#D5DBD7] rounded overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F4F6F3] text-[#5D676E]">
            <tr>
              {(reportData?.columns || []).map((col: string) => (
                <th key={col} className="p-2.5 capitalize">
                  {col.replace(/_/g, ' ')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D5DBD7]">
            {(reportData?.rows || []).length === 0 ? (
              <tr>
                <td
                  colSpan={(reportData?.columns || ['_']).length}
                  className="p-4 text-center text-[#5D676E]"
                >
                  No rows match the selected filters.
                </td>
              </tr>
            ) : (
              (reportData?.rows || []).map((row: any, idx: number) => (
                <tr key={idx}>
                  {(reportData?.columns || []).map((col: string) => (
                    <td key={col} className="p-2.5">
                      {String(row[col] ?? '')}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
