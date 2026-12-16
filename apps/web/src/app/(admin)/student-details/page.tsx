'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, Dialog } from '@campus-erp/ui';

type AdminTab = 'communications' | 'access-control';

export default function StudentDetailsAdminPage() {
  const [activeTab, setActiveTab] = useState<AdminTab>('communications');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Communication history state
  const [communications, setCommunications] = useState<any[]>([]);
  const [commTotal, setCommTotal] = useState(0);
  const [commPage, setCommPage] = useState(1);
  const [commFilters, setCommFilters] = useState({
    search: '',
    channel: 'all',
    recipient_kind: 'all',
    status: 'all',
  });
  const [selectedMsgIds, setSelectedMsgIds] = useState<string[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [bulkPrintPreview, setBulkPrintPreview] = useState<any | null>(null);

  // Access control state
  const [accessControl, setAccessControl] = useState<any>({
    policy: {
      allowProfileEdit: true,
      allowDocumentDownload: true,
      lockDefaultersLogin: false,
      allowParentAccess: true,
      maskSensitiveFields: false,
      showFeeInformationToFaculty: true,
    },
    grants: [],
    staffUsers: [],
    roles: [],
  });
  const [grantForm, setGrantForm] = useState({
    user_id: '',
    scope_type: 'all' as 'all' | 'department' | 'section',
    department_id: '',
    section_id: '',
    can_edit: false,
  });
  const [filterOpts, setFilterOpts] = useState<any>({ departments: [], sections: [] });
  const [revokeGrantId, setRevokeGrantId] = useState<string | null>(null);

  const flash = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const loadCommunications = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(commPage),
        limit: '25',
      });
      if (commFilters.search.trim()) qs.set('search', commFilters.search.trim());
      if (commFilters.channel !== 'all') qs.set('channel', commFilters.channel);
      if (commFilters.recipient_kind !== 'all') qs.set('recipient_kind', commFilters.recipient_kind);
      if (commFilters.status !== 'all') qs.set('status', commFilters.status);

      const [commRes, tmplRes, foRes] = await Promise.all([
        fetch(`/api/v1/student-details/communications?${qs.toString()}`),
        fetch('/api/v1/student-details/templates'),
        fetch('/api/v1/student-details/filter-options'),
      ]);

      if (commRes.ok) {
        const body = await commRes.json();
        setCommunications(body.data || []);
        setCommTotal(body.total || 0);
      } else {
        const errBody = await commRes.json().catch(() => ({}));
        setError(errBody?.message || 'Unable to load email communication history');
      }

      if (tmplRes.ok) {
        const tb = await tmplRes.json();
        setTemplates(tb.data || []);
      }
      if (foRes.ok) {
        setFilterOpts(await foRes.json());
      }
    } catch (err: any) {
      setError(err?.message || 'Network error loading student communication history');
    } finally {
      setLoading(false);
    }
  }, [commPage, commFilters]);

  const loadAccessControl = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/student-details/access-control');
      if (res.ok) {
        setAccessControl(await res.json());
      }
    } catch {
      // ignore if user lacks configure permission
    }
  }, []);

  useEffect(() => {
    loadCommunications();
    loadAccessControl();
  }, [loadCommunications, loadAccessControl]);

  const toggleSelectAll = () => {
    if (selectedMsgIds.length === communications.length) {
      setSelectedMsgIds([]);
    } else {
      setSelectedMsgIds(communications.map((c) => String(c.id)));
    }
  };

  const toggleRow = (id: string) => {
    setSelectedMsgIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkPrint = async () => {
    try {
      const res = await fetch('/api/v1/student-details/communications/bulk-print', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message_ids: selectedMsgIds.length > 0 ? selectedMsgIds : undefined,
          template_id: selectedTemplateId || undefined,
          filters: commFilters,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body?.message || 'Bulk print failed');
        return;
      }
      setBulkPrintPreview(body);
      flash(`Generated bulk print PDF for ${body.printedCount} communication record(s) (Job #${body.jobId})`);
    } catch (err: any) {
      setError(err?.message || 'Network error generating bulk print PDF');
    }
  };

  const handleExportCsv = async () => {
    const qs = new URLSearchParams();
    if (commFilters.search.trim()) qs.set('search', commFilters.search.trim());
    if (commFilters.channel !== 'all') qs.set('channel', commFilters.channel);
    if (commFilters.recipient_kind !== 'all') qs.set('recipient_kind', commFilters.recipient_kind);
    if (commFilters.status !== 'all') qs.set('status', commFilters.status);

    const res = await fetch(`/api/v1/student-details/communications/export?${qs.toString()}`);
    if (res.ok) {
      const body = await res.json();
      const blob = new Blob([body.csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'student_email_communication_history.csv';
      a.click();
      URL.revokeObjectURL(url);
      flash(`Exported ${body.rowCount} communication history record(s) to CSV`);
    }
  };

  const handleTogglePolicy = async (key: string, nextVal: boolean) => {
    const res = await fetch('/api/v1/student-details/access-control/policy', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [key]: nextVal }),
    });
    if (res.ok) {
      const body = await res.json();
      setAccessControl((prev: any) => ({ ...prev, policy: body.policy }));
      flash('Updated Student Details Access Control policy');
    }
  };

  const handleCreateGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantForm.user_id) {
      setError('Select a staff member to grant wider section access');
      return;
    }
    const scope =
      grantForm.scope_type === 'department' && grantForm.department_id
        ? { department_ids: [grantForm.department_id] }
        : grantForm.scope_type === 'section' && grantForm.section_id
        ? { section_ids: [grantForm.section_id] }
        : { all: true };

    const res = await fetch('/api/v1/student-details/access-control/grants', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: grantForm.user_id,
        screen: 'student_details.all_sections',
        scope,
        can_view: true,
        can_edit: grantForm.can_edit,
      }),
    });
    if (res.ok) {
      flash('Granted wider Student Details access to faculty member');
      setGrantForm({ user_id: '', scope_type: 'all', department_id: '', section_id: '', can_edit: false });
      await loadAccessControl();
    } else {
      const b = await res.json().catch(() => ({}));
      setError(b?.message || 'Unable to save access grant');
    }
  };

  return (
    <div className="space-y-6" data-testid="student-details-admin-page">
      <PageHeader
        title="Student details — communication & access console"
        purpose="Review and bulk-print student & parent email communication history, manage faculty wider section grants, and open staff student directories."
        breadcrumbs={[{ label: 'Core & Setup' }, { label: 'Student details' }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/all-students"
              className="px-3 py-2 rounded text-xs font-medium bg-[#1E3A5F] text-white hover:bg-[#152842]"
            >
              Open all students →
            </a>
            <a
              href="/department-students"
              className="px-3 py-2 rounded text-xs font-medium bg-white border border-[#D5DBD7] text-[#22272B] hover:bg-[#F4F6F3]"
            >
              Department students
            </a>
            <a
              href="/student-details-settings"
              className="px-3 py-2 rounded text-xs font-medium bg-white border border-[#D5DBD7] text-[#22272B] hover:bg-[#F4F6F3]"
            >
              Report templates
            </a>
          </div>
        }
      />

      {error && (
        <div role="alert" className="p-3 rounded border border-[#B42318] bg-[#FCE9E7] text-[#B42318] text-sm">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="p-3 rounded border border-[#1F7A4D] bg-[#E5F3EB] text-[#1F7A4D] text-sm">
          {successMsg}
        </div>
      )}

      {/* Navigation Tabs */}
      <div role="tablist" aria-label="Student details admin sections" className="flex flex-wrap gap-2 border-b border-[#D5DBD7] pb-2">
        <button
          role="tab"
          aria-selected={activeTab === 'communications'}
          onClick={() => setActiveTab('communications')}
          className={`px-4 py-2 rounded-t text-sm font-medium transition-colors ${
            activeTab === 'communications'
              ? 'bg-[#23362F] text-white'
              : 'bg-white text-[#5D676E] border border-[#D5DBD7] hover:text-[#22272B]'
          }`}
        >
          Email communication history
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'access-control'}
          onClick={() => setActiveTab('access-control')}
          className={`px-4 py-2 rounded-t text-sm font-medium transition-colors ${
            activeTab === 'access-control'
              ? 'bg-[#23362F] text-white'
              : 'bg-white text-[#5D676E] border border-[#D5DBD7] hover:text-[#22272B]'
          }`}
        >
          Access control & wider faculty grants
        </button>
      </div>

      {activeTab === 'communications' && (
        <section className="space-y-4" data-testid="admin-comm-history-section">
          {/* Summary KPI strip */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="p-4 bg-white rounded-md border border-[#D5DBD7]">
              <div className="text-xs text-[#5D676E]">Total communications</div>
              <div className="text-2xl font-bold text-[#22272B] mt-1">{commTotal}</div>
            </div>
            <div className="p-4 bg-white rounded-md border border-[#D5DBD7]">
              <div className="text-xs text-[#5D676E]">Student emails on page</div>
              <div className="text-2xl font-bold text-[#1E3A5F] mt-1">
                {communications.filter((c) => c.recipient_kind === 'student').length}
              </div>
            </div>
            <div className="p-4 bg-white rounded-md border border-[#D5DBD7]">
              <div className="text-xs text-[#5D676E]">Parent emails on page</div>
              <div className="text-2xl font-bold text-[#1F7A4D] mt-1">
                {communications.filter((c) => c.recipient_kind === 'parent').length}
              </div>
            </div>
            <div className="p-4 bg-white rounded-md border border-[#D5DBD7]">
              <div className="text-xs text-[#5D676E]">Selected for bulk print</div>
              <div className="text-2xl font-bold text-[#E3A21A] mt-1">
                {selectedMsgIds.length > 0 ? selectedMsgIds.length : 'All filtered'}
              </div>
            </div>
          </div>

          {/* Filter & Bulk Print Bar */}
          <div className="p-4 bg-white rounded-md border border-[#D5DBD7] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 flex-1">
              <input
                type="search"
                aria-label="Search communication history"
                placeholder="Search recipient, email, admission no..."
                value={commFilters.search}
                onChange={(e) => {
                  setCommPage(1);
                  setCommFilters({ ...commFilters, search: e.target.value });
                }}
                className="px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
              />
              <select
                aria-label="Filter by recipient kind"
                value={commFilters.recipient_kind}
                onChange={(e) => {
                  setCommPage(1);
                  setCommFilters({ ...commFilters, recipient_kind: e.target.value });
                }}
                className="px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
              >
                <option value="all">All recipients (Students & Parents)</option>
                <option value="student">Students only</option>
                <option value="parent">Parents / Guardians only</option>
              </select>
              <select
                aria-label="Filter by channel"
                value={commFilters.channel}
                onChange={(e) => {
                  setCommPage(1);
                  setCommFilters({ ...commFilters, channel: e.target.value });
                }}
                className="px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
              >
                <option value="all">All channels</option>
                <option value="email">Email (Resend)</option>
                <option value="sms">SMS (Twilio DLT)</option>
              </select>
              <select
                aria-label="Filter by delivery status"
                value={commFilters.status}
                onChange={(e) => {
                  setCommPage(1);
                  setCommFilters({ ...commFilters, status: e.target.value });
                }}
                className="px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white"
              >
                <option value="all">All statuses</option>
                <option value="sent">Sent</option>
                <option value="delivered">Delivered</option>
                <option value="queued">Queued</option>
                <option value="failed">Failed</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select print template"
                value={selectedTemplateId}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="px-2.5 py-2 text-xs border border-[#D5DBD7] rounded bg-white"
              >
                <option value="">Default communication print template</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <Button
                variant="primary"
                size="sm"
                onClick={handleBulkPrint}
                disabled={communications.length === 0}
                data-testid="bulk-print-comm-btn"
              >
                Bulk print communication history ({selectedMsgIds.length || communications.length})
              </Button>
              <Button variant="secondary" size="sm" onClick={handleExportCsv}>
                Export CSV
              </Button>
            </div>
          </div>

          {/* Communication History Table */}
          <div className="bg-white rounded-md border border-[#D5DBD7] overflow-x-auto">
            {loading ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">
                Loading email communication history...
              </div>
            ) : communications.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <div className="text-sm font-semibold text-[#22272B]">No communication records matched</div>
                <p className="text-xs text-[#5D676E]">
                  Clear filters or send login details / emails from Department Students to populate communication logs.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E]">
                    <th className="p-3 w-10">
                      <input
                        type="checkbox"
                        aria-label="Select all communications on page"
                        checked={communications.length > 0 && selectedMsgIds.length === communications.length}
                        onChange={toggleSelectAll}
                      />
                    </th>
                    <th className="p-3 font-semibold">Date (IST)</th>
                    <th className="p-3 font-semibold">Recipient</th>
                    <th className="p-3 font-semibold">Student</th>
                    <th className="p-3 font-semibold">Subject & excerpt</th>
                    <th className="p-3 font-semibold">Channel</th>
                    <th className="p-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {communications.map((row) => (
                    <tr key={row.id} className="hover:bg-[#F4F6F3]/60">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          aria-label={`Select message ${row.id}`}
                          checked={selectedMsgIds.includes(String(row.id))}
                          onChange={() => toggleRow(String(row.id))}
                        />
                      </td>
                      <td className="p-3 whitespace-nowrap text-[#22272B]">{row.sent_at_ist || '—'}</td>
                      <td className="p-3">
                        <div className="font-medium text-[#22272B]">{row.recipient_name || 'Recipient'}</div>
                        <div className="text-xs text-[#5D676E]">{row.to_address}</div>
                        <Badge variant={row.recipient_kind === 'parent' ? 'attention' : 'info'}>
                          {row.recipient_kind || 'student'}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <div className="font-medium text-[#22272B]">{row.student_name || '—'}</div>
                        <div className="text-xs font-mono text-[#5D676E]">{row.admission_no || ''}</div>
                      </td>
                      <td className="p-3 max-w-md">
                        <div className="font-medium text-[#22272B] truncate">{row.subject}</div>
                        <div className="text-xs text-[#5D676E] line-clamp-2">{row.body}</div>
                      </td>
                      <td className="p-3 uppercase text-xs font-semibold text-[#1E3A5F]">{row.channel}</td>
                      <td className="p-3">
                        <Badge variant={row.status === 'failed' ? 'danger' : 'success'}>{row.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {activeTab === 'access-control' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6" data-testid="admin-student-access-control-section">
          {/* Compliance Policy Switches */}
          <div className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#22272B]">
                Student details access control & compliance policy
              </h2>
              <p className="text-xs text-[#5D676E] mt-0.5">
                Configure faculty compliance masking, fee visibility, profile edit rules, and parent portal access.
              </p>
            </div>

            {[
              {
                key: 'allowProfileEdit',
                label: 'Allow authorized faculty to edit student profile records',
              },
              {
                key: 'allowDocumentDownload',
                label: 'Allow student profile & progress report PDF generation',
              },
              {
                key: 'showFeeInformationToFaculty',
                label: 'Show fee invoice & pending balance visibility on student details',
              },
              {
                key: 'maskSensitiveFields',
                label: 'Mask sensitive contact, ABC ID & guardian income fields for non-admin faculty',
              },
              {
                key: 'allowParentAccess',
                label: 'Allow parents/guardians to view student diary & ward communications',
              },
              {
                key: 'lockDefaultersLogin',
                label: 'Automatically flag fee defaulters for login restriction review',
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between gap-3 p-3 rounded border border-[#D5DBD7] bg-[#F4F6F3]/50 cursor-pointer"
              >
                <span className="text-sm text-[#22272B]">{item.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(accessControl.policy?.[item.key])}
                  onChange={(e) => handleTogglePolicy(item.key, e.target.checked)}
                  className="h-4 w-4"
                />
              </label>
            ))}
          </div>

          {/* Wider Faculty Section Grants (access_grant) */}
          <div className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#22272B]">Wider faculty section access grants</h2>
              <p className="text-xs text-[#5D676E] mt-0.5">
                By default, faculty see only sections they teach or mentor. Grant wider department or institution access here.
              </p>
            </div>

            <form onSubmit={handleCreateGrant} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-[#5D676E] mb-1">Staff member</label>
                <select
                  aria-label="Staff member for access grant"
                  value={grantForm.user_id}
                  onChange={(e) => setGrantForm({ ...grantForm, user_id: e.target.value })}
                  className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="">Select faculty / staff...</option>
                  {(accessControl.staffUsers || []).map((u: any) => (
                    <option key={u.user_id} value={u.user_id}>
                      {u.full_name} ({u.employee_code} — {u.designation})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#5D676E] mb-1">Grant scope</label>
                  <select
                    aria-label="Grant scope"
                    value={grantForm.scope_type}
                    onChange={(e) => setGrantForm({ ...grantForm, scope_type: e.target.value as any })}
                    className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
                  >
                    <option value="all">All departments & sections</option>
                    <option value="department">Specific department</option>
                    <option value="section">Specific section</option>
                  </select>
                </div>

                {grantForm.scope_type === 'department' && (
                  <div>
                    <label className="block text-xs font-medium text-[#5D676E] mb-1">Department</label>
                    <select
                      value={grantForm.department_id}
                      onChange={(e) => setGrantForm({ ...grantForm, department_id: e.target.value })}
                      className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
                    >
                      <option value="">Choose department...</option>
                      {(filterOpts.departments || []).map((d: any) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {grantForm.scope_type === 'section' && (
                  <div>
                    <label className="block text-xs font-medium text-[#5D676E] mb-1">Section</label>
                    <select
                      value={grantForm.section_id}
                      onChange={(e) => setGrantForm({ ...grantForm, section_id: e.target.value })}
                      className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
                    >
                      <option value="">Choose section...</option>
                      {(filterOpts.sections || []).map((s: any) => (
                        <option key={s.id} value={s.id}>
                          {s.program_code} — {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <Button type="submit" variant="primary" size="sm">
                Grant wider student access
              </Button>
            </form>

            <div className="divide-y divide-[#D5DBD7] border-t border-[#D5DBD7] pt-3">
              {(accessControl.grants || []).length === 0 ? (
                <p className="text-xs text-[#5D676E] py-2">
                  No wider grants configured — all faculty are scoped strictly to taught and mentored sections.
                </p>
              ) : (
                (accessControl.grants || []).map((g: any) => (
                  <div key={g.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold text-[#22272B]">
                        {g.user_name || g.role_name || g.username}
                      </div>
                      <div className="text-[#5D676E]">
                        Scope: {JSON.stringify(g.scope)} · Granted {g.granted_at_ist || 'today'}
                      </div>
                    </div>
                    <Button variant="danger" size="sm" onClick={() => setRevokeGrantId(String(g.id))}>
                      Revoke
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      )}

      {/* Bulk Print Preview SideSheet */}
      <SideSheet
        isOpen={Boolean(bulkPrintPreview)}
        onClose={() => setBulkPrintPreview(null)}
        title="Bulk print communication history PDF"
        subtitle={
          bulkPrintPreview
            ? `Template: ${bulkPrintPreview.templateName} · ${bulkPrintPreview.printedCount} record(s) · Export Job #${bulkPrintPreview.jobId}`
            : ''
        }
        footer={
          bulkPrintPreview && (
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const bin = atob(bulkPrintPreview.pdfBase64);
                  const bytes = new Uint8Array(bin.length);
                  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                  const blob = new Blob([bytes], { type: 'application/pdf' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `communication_history_job_${bulkPrintPreview.jobId}.pdf`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                Download rendered PDF
              </Button>
              <Button variant="primary" size="sm" onClick={() => setBulkPrintPreview(null)}>
                Done
              </Button>
            </div>
          )
        }
      >
        {bulkPrintPreview && (
          <div className="space-y-3">
            <Badge variant="success">Worker PDF Rendered ({bulkPrintPreview.byteLength} bytes)</Badge>
            <div
              className="p-4 border border-[#D5DBD7] rounded bg-white text-xs overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: bulkPrintPreview.renderedHtml }}
            />
          </div>
        )}
      </SideSheet>

      {/* Destructive Revoke Grant Confirmation Dialog */}
      <Dialog
        isOpen={Boolean(revokeGrantId)}
        onClose={() => setRevokeGrantId(null)}
        title="Revoke wider faculty access grant?"
        description="This faculty member will immediately revert to seeing only the sections they directly teach or mentor."
        confirmLabel="Revoke grant"
        variant="danger"
        onConfirm={async () => {
          if (!revokeGrantId) return;
          const res = await fetch(`/api/v1/student-details/access-control/grants/${revokeGrantId}`, {
            method: 'DELETE',
          });
          setRevokeGrantId(null);
          if (res.ok) {
            flash('Revoked wider access grant');
            await loadAccessControl();
          }
        }}
      />
    </div>
  );
}
