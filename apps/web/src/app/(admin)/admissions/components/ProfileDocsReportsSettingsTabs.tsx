'use client';

import React, { useState, useEffect } from 'react';
import { Button, Badge, SideSheet } from '@campus-erp/ui';

export interface ProfileDocsReportsSettingsProps {
  activeSubTab: 'profile' | 'documents' | 'reports' | 'integration' | 'settings';
  options: any;
  profileTemplates: any[];
  profileRequests: any[];
  documents: any[];
  settingsData: any;
  apiKeys: any[];
  allowedOrigins: any[];
  reportCatalog: any[];
  onRefresh: () => void;
  notify: (msg: string) => void;
  setError: (err: string | null) => void;
}

const LOOKUP_TABS = [
  { code: 'admission_type', label: 'Admission Type' },
  { code: 'admission_batch', label: 'Admission Batch' },
  { code: 'admission_status', label: 'Admission Status' },
  { code: 'caste_category', label: 'Category & Sub-Category' },
  { code: 'payment_category', label: 'Payment Category' },
  { code: 'religion', label: 'Religion' },
  { code: 'student_type', label: 'Student Type' },
];

export function ProfileDocsReportsSettingsTabs({
  activeSubTab,
  options,
  profileTemplates,
  profileRequests,
  documents,
  settingsData,
  apiKeys,
  allowedOrigins,
  reportCatalog,
  onRefresh,
  notify,
  setError,
}: ProfileDocsReportsSettingsProps) {
  // Profile state
  const [templateSheetOpen, setTemplateSheetOpen] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [sectionTitle, setSectionTitle] = useState('Academic & Identity Section');
  const [fieldLabel, setFieldLabel] = useState('Mother Tongue');

  // Documents state
  const [docFilterStatus, setDocFilterStatus] = useState('all');

  // Reports state
  const [selectedReportCode, setSelectedReportCode] = useState('admission_list');
  const [reportFilters, setReportFilters] = useState({
    program_id: 'all',
    section_id: 'all',
    payment_category_id: 'all',
    is_active: 'all',
  });
  const [reportResult, setReportResult] = useState<{ columns: string[]; rows: any[] }>({
    columns: [],
    rows: [],
  });
  const [hiddenReportCols, setHiddenReportCols] = useState<string[]>([]);
  const [lockModalStudent, setLockModalStudent] = useState<any | null>(null);
  const [lockRemarks, setLockRemarks] = useState('');

  // Integration state
  const [newApiKeyName, setNewApiKeyName] = useState('Website Admission Portal Key');
  const [generatedRawKey, setGeneratedRawKey] = useState<string | null>(null);
  const [originKind, setOriginKind] = useState<'domain' | 'ip'>('domain');
  const [originValue, setOriginValue] = useState('');
  const [apiDocs, setApiDocs] = useState<any | null>(null);

  // Settings state
  const [activeLookupCode, setActiveLookupCode] = useState('admission_type');
  const [lookupLabel, setLookupLabel] = useState('');
  const [lookupParentId, setLookupParentId] = useState('');
  const [seriesName, setSeriesName] = useState('');
  const [seriesPrefix, setSeriesPrefix] = useState('ADM-2026-');
  const [seriesPurpose, setSeriesPurpose] = useState<'admission' | 'grn'>('admission');
  const [seriesProgramIds, setSeriesProgramIds] = useState<string[]>([]);
  const [headerName, setHeaderName] = useState('');
  const [headerHtml, setHeaderHtml] = useState('<header><h2>{{institute_name}}</h2><p>QR: {{public_url}}</p></header>');
  const [msgTitle, setMsgTitle] = useState('');
  const [msgChannel, setMsgChannel] = useState<'email' | 'whatsapp'>('email');
  const [msgBody, setMsgBody] = useState('Dear {{applicant_name}}, thank you for your admission enquiry.');

  const downloadCsv = (filename: string, csv: string) => {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (activeSubTab === 'reports') {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(reportFilters)) {
        if (v && v !== 'all') qs.set(k, v);
      }
      fetch(`/api/v1/admissions/reports/${selectedReportCode}?${qs.toString()}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) {
            setReportResult({ columns: d.columns || [], rows: d.rows || [] });
            setHiddenReportCols([]);
          }
        })
        .catch(() => {});
    }
  }, [activeSubTab, selectedReportCode, reportFilters]);

  // =========================================================================
  // 1. PROFILE TAB
  // =========================================================================
  if (activeSubTab === 'profile') {
    return (
      <div className="space-y-5">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-[#22272B]">Student profile templates & change request workflow</h3>
            <p className="text-xs text-[#5D676E]">
              Configure profile sections & fields, assign templates to student cohorts, and approve Student Web profile updates.
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                const r = await fetch('/api/v1/admissions/profile-templates/export-profiles');
                if (r.ok) {
                  const d = await r.json();
                  downloadCsv('student_profiles.csv', d.csv);
                }
              }}
            >
              Export student profiles
            </Button>
            <Button variant="primary" size="sm" onClick={() => setTemplateSheetOpen(true)}>
              Add profile template
            </Button>
          </div>
        </div>

        {/* Templates */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {profileTemplates.map((pt: any) => (
            <div key={pt.id} className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-[#22272B]">{pt.name}</span>
                <Badge variant="info">{pt.assigned_count || 0} students assigned</Badge>
              </div>
              <div className="text-[#5D676E]">
                Sections: {(pt.fields?.sections || []).map((s: any) => s.title).join(', ') || 'General'}
              </div>
              <div className="flex gap-2 pt-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const secId = options?.sections?.[0]?.id;
                    if (!secId) return;
                    const r = await fetch(`/api/v1/admissions/profile-templates/${pt.id}/assign`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ section_id: String(secId) }),
                    });
                    if (r.ok) {
                      notify(`Assigned "${pt.name}" to primary group students`);
                      onRefresh();
                    }
                  }}
                >
                  Assign to group
                </Button>
                <Button
                  variant="quiet"
                  size="sm"
                  onClick={async () => {
                    await fetch(`/api/v1/admissions/profile-templates/${pt.id}/unassign`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({}),
                    });
                    notify('Unassigned template');
                    onRefresh();
                  }}
                >
                  Unassign
                </Button>
              </div>
            </div>
          ))}
        </div>

        {/* Profile Change Requests & Approval Queue */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <h4 className="font-bold text-sm text-[#22272B]">Profile change requests & approval history</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E] font-semibold">
                  <th className="py-2 px-3">Student</th>
                  <th className="py-2 px-3">Requested Changes</th>
                  <th className="py-2 px-3">Submitted At</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-right">Workflow Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {profileRequests.map((req: any) => (
                  <tr key={req.id}>
                    <td className="py-2 px-3 font-medium">
                      {req.person_name} {req.admission_no ? `(${req.admission_no})` : ''}
                    </td>
                    <td className="py-2 px-3 font-mono text-xs">{JSON.stringify(req.changes)}</td>
                    <td className="py-2 px-3">{req.created_at_ist}</td>
                    <td className="py-2 px-3">
                      <Badge
                        variant={
                          req.status === 'approved'
                            ? 'success'
                            : req.status === 'rejected'
                            ? 'danger'
                            : 'attention'
                        }
                      >
                        {req.status}
                      </Badge>
                    </td>
                    <td className="py-2 px-3 text-right space-x-1.5">
                      {req.status === 'pending' && (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={async () => {
                              await fetch(`/api/v1/admissions/profile-requests/${req.id}/review`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  decision: 'approved',
                                  remark: 'Verified and approved by Admissions Admin',
                                }),
                              });
                              notify('Approved profile change request & updated student record');
                              onRefresh();
                            }}
                          >
                            Approve
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={async () => {
                              await fetch(`/api/v1/admissions/profile-requests/${req.id}/review`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  decision: 'rejected',
                                  remark: 'Supporting proof required',
                                }),
                              });
                              notify('Rejected profile change request');
                              onRefresh();
                            }}
                          >
                            Reject
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <SideSheet
          isOpen={templateSheetOpen}
          onClose={() => setTemplateSheetOpen(false)}
          title="Add student profile template"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch('/api/v1/admissions/profile-templates', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  name: templateName,
                  applies_to: 'student',
                  fields: {
                    sections: [
                      {
                        id: 'sec_1',
                        title: sectionTitle,
                        fields: [
                          { key: 'blood_group', label: 'Blood Group', field_type: 'select', source: 'existing' },
                          {
                            key: fieldLabel.toLowerCase().replace(/\s+/g, '_'),
                            label: fieldLabel,
                            field_type: 'text',
                            source: 'new',
                          },
                        ],
                      },
                    ],
                  },
                }),
              });
              if (res.ok) {
                notify('Created student profile template');
                setTemplateName('');
                setTemplateSheetOpen(false);
                onRefresh();
              }
            }}
            className="space-y-3 text-sm"
          >
            <input
              required
              placeholder="Template name"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
            />
            <input
              required
              placeholder="Section title"
              value={sectionTitle}
              onChange={(e) => setSectionTitle(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
            />
            <input
              required
              placeholder="Custom field label"
              value={fieldLabel}
              onChange={(e) => setFieldLabel(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
            />
            <Button type="submit" variant="primary">
              Create profile template
            </Button>
          </form>
        </SideSheet>
      </div>
    );
  }

  // =========================================================================
  // 2. STUDENT DOCUMENTS TAB
  // =========================================================================
  if (activeSubTab === 'documents') {
    const visibleDocs = documents.filter((d: any) =>
      docFilterStatus === 'all' ? true : d.status === docFilterStatus
    );
    return (
      <div className="space-y-4">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <h3 className="font-bold text-[#22272B]">Student documents verification register</h3>
            <select
              value={docFilterStatus}
              onChange={(e) => setDocFilterStatus(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1 text-xs bg-white"
            >
              <option value="all">All statuses</option>
              <option value="uploaded">Uploaded (Pending verification)</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
              <option value="requested">Requested</option>
            </select>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              const r = await fetch('/api/v1/admissions/documents/export');
              if (r.ok) {
                const d = await r.json();
                downloadCsv('student_documents.csv', d.csv);
              }
            }}
          >
            Export documents CSV
          </Button>
        </div>

        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E] font-semibold">
                <th className="py-2.5 px-3">Student / Applicant</th>
                <th className="py-2.5 px-3">Document Title</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Remarks</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {visibleDocs.map((doc: any) => (
                <tr key={doc.id}>
                  <td className="py-2.5 px-3 font-medium">
                    {doc.person_name} {doc.admission_no ? `(${doc.admission_no})` : ''}
                  </td>
                  <td className="py-2.5 px-3">{doc.title}</td>
                  <td className="py-2.5 px-3">{doc.document_type_label || 'Certificate'}</td>
                  <td className="py-2.5 px-3">
                    <Badge
                      variant={
                        doc.status === 'verified'
                          ? 'success'
                          : doc.status === 'rejected'
                          ? 'danger'
                          : 'attention'
                      }
                    >
                      {doc.status}
                    </Badge>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-[#5D676E]">{doc.remarks || '—'}</td>
                  <td className="py-2.5 px-3 text-right space-x-1.5">
                    <a
                      href={`/api/v1/admissions/documents/${doc.id}/download`}
                      className="text-xs text-[#1E3A5F] underline font-medium"
                    >
                      Download
                    </a>
                    {doc.status !== 'verified' && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={async () => {
                          await fetch(`/api/v1/admissions/documents/${doc.id}/verify`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              status: 'verified',
                              remarks: 'Verified original document',
                            }),
                          });
                          notify(`Verified "${doc.title}"`);
                          onRefresh();
                        }}
                      >
                        Verify document
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 3. REPORTS TAB (ALL 20 ADMISSIONS REPORTS + MANDATORY REMARKS LOCK/UNLOCK)
  // =========================================================================
  if (activeSubTab === 'reports') {
    const visibleReportCols = reportResult.columns.filter((c) => !hiddenReportCols.includes(c));
    return (
      <div className="space-y-4">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <select
                aria-label="Select admission report"
                value={selectedReportCode}
                onChange={(e) => setSelectedReportCode(e.target.value)}
                className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm font-medium bg-white max-w-md"
              >
                {reportCatalog.map((rc: any) => (
                  <option key={rc.code} value={rc.code}>
                    {rc.title}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter report by parent group"
                value={reportFilters.program_id}
                onChange={(e) => setReportFilters((f) => ({ ...f, program_id: e.target.value }))}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="all">All parent groups</option>
                {(options?.programs || []).map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter report by group section"
                value={reportFilters.section_id}
                onChange={(e) => setReportFilters((f) => ({ ...f, section_id: e.target.value }))}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="all">All groups / sections</option>
                {(options?.sections || []).map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {s.program_code} — {s.name}
                  </option>
                ))}
              </select>

              {selectedReportCode === 'form_response' && (
                <select
                  value={reportFilters.is_active}
                  onChange={(e) => setReportFilters((f) => ({ ...f, is_active: e.target.value }))}
                  className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="all">Active & Inactive responses</option>
                  <option value="true">Active responses only</option>
                  <option value="false">Inactive responses only</option>
                </select>
              )}
            </div>

            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  const qs = new URLSearchParams();
                  for (const [k, v] of Object.entries(reportFilters)) {
                    if (v !== 'all') qs.set(k, v);
                  }
                  if (visibleReportCols.length > 0) qs.set('columns', visibleReportCols.join(','));
                  const r = await fetch(`/api/v1/admissions/reports/${selectedReportCode}/export?${qs.toString()}`);
                  if (r.ok) {
                    const d = await r.json();
                    downloadCsv(`${selectedReportCode}.csv`, d.csv);
                  }
                }}
              >
                Export report CSV
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  const r = await fetch(`/api/v1/admissions/reports/${selectedReportCode}/print`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(reportFilters),
                  });
                  if (r.ok) notify('Rendered Admissions Report PDF via worker');
                }}
              >
                Print report PDF
              </Button>
            </div>
          </div>

          {/* Configurable Columns Bar */}
          {reportResult.columns.length > 0 && (
            <div className="flex flex-wrap gap-2.5 pt-2 border-t border-[#D5DBD7] text-xs">
              <span className="font-semibold text-[#5D676E]">Configurable columns:</span>
              {reportResult.columns.map((c) => (
                <label key={c} className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!hiddenReportCols.includes(c)}
                    onChange={(e) =>
                      setHiddenReportCols((prev) =>
                        e.target.checked ? prev.filter((x) => x !== c) : [...prev, c]
                      )
                    }
                  />
                  <span>{c}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E] font-semibold">
                {visibleReportCols.map((c) => (
                  <th key={c} className="py-2.5 px-3">
                    {c.replace(/_/g, ' ')}
                  </th>
                ))}
                {selectedReportCode === 'locked_unlocked' && (
                  <th className="py-2.5 px-3 text-right">Access Control</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {reportResult.rows.map((row: any, idx: number) => (
                <tr key={idx}>
                  {visibleReportCols.map((c) => (
                    <td key={c} className="py-2.5 px-3">
                      {String(row[c] ?? '—')}
                    </td>
                  ))}
                  {selectedReportCode === 'locked_unlocked' && (
                    <td className="py-2.5 px-3 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setLockModalStudent(row);
                          setLockRemarks('');
                        }}
                      >
                        {row.is_login_locked ? 'Unlock access' : 'Lock access'}
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mandatory Remarks Lock/Unlock SideSheet */}
        <SideSheet
          isOpen={Boolean(lockModalStudent)}
          onClose={() => setLockModalStudent(null)}
          title="Lock / unlock student access (Mandatory remarks)"
        >
          {lockModalStudent && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const res = await fetch(
                    `/api/v1/admissions/students/${lockModalStudent.student_id}/lock-access`,
                    {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        locked: !lockModalStudent.is_login_locked,
                        remarks: lockRemarks,
                      }),
                    }
                  );
                  const b = await res.json();
                  if (!res.ok) throw new Error(b.message || 'Failed to update student lock');
                  notify('Updated student login lock with mandatory remarks');
                  setLockModalStudent(null);
                  setReportFilters((f) => ({ ...f }));
                } catch (err: any) {
                  setError(err.message);
                }
              }}
              className="space-y-3 text-sm"
            >
              <p className="text-xs text-[#5D676E]">
                Student: <strong>{lockModalStudent.student_name}</strong> ({lockModalStudent.admission_no})
              </p>
              <textarea
                required
                rows={3}
                placeholder="Enter mandatory remarks..."
                value={lockRemarks}
                onChange={(e) => setLockRemarks(e.target.value)}
                className="w-full border border-[#D5DBD7] rounded p-2.5"
              />
              <Button type="submit" variant="primary">
                {lockModalStudent.is_login_locked ? 'Unlock student access' : 'Lock student access'}
              </Button>
            </form>
          )}
        </SideSheet>
      </div>
    );
  }

  // =========================================================================
  // 4. INTEGRATION TAB (api_secret_key, api_allowed_origin, MAPPING & DOCS)
  // =========================================================================
  if (activeSubTab === 'integration') {
    return (
      <div className="space-y-5">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-[#22272B]">Admission integration API & security settings</h3>
            <p className="text-xs text-[#5D676E]">
              Manage hashed API secret keys, allowed domains and IP addresses, download field mapping CSV, and view endpoint documentation.
            </p>
          </div>
          <div className="flex gap-2">
            <a
              href="/api/v1/admissions/integration/mapping-file"
              className="inline-flex items-center px-3 py-1.5 rounded border border-[#D5DBD7] text-xs font-medium text-[#1E3A5F] bg-white hover:bg-[#F4F6F3]"
            >
              Download mapping file
            </a>
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                const r = await fetch('/api/v1/admissions/integration/documentation');
                if (r.ok) setApiDocs(await r.json());
              }}
            >
              View documentation
            </Button>
          </div>
        </div>

        {generatedRawKey && (
          <div className="bg-[#E5F3EB] border border-[#B7DFC9] text-[#1F7A4D] rounded-lg p-4 text-xs space-y-1">
            <div className="font-bold">Copy your new API secret key now (shown once; only hash is stored):</div>
            <code className="block bg-white p-2 rounded border border-[#B7DFC9] font-mono break-all">
              {generatedRawKey}
            </code>
          </div>
        )}

        {apiDocs && (
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 text-xs space-y-2">
            <div className="font-bold text-sm text-[#1E3A5F]">Admission External Lead Push Documentation</div>
            <div>
              <strong>Endpoint:</strong> <code>{apiDocs.method} {apiDocs.endpoint}</code> •{' '}
              <strong>Header:</strong> <code>x-api-key: cerp_adm_...</code>
            </div>
            <pre className="bg-[#F4F6F3] p-3 rounded overflow-x-auto">
              {JSON.stringify(apiDocs.sample_payload, null, 2)}
            </pre>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* API Secret Keys */}
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3 text-sm">
            <h4 className="font-bold text-[#22272B]">API security keys</h4>
            <div className="flex gap-2">
              <input
                value={newApiKeyName}
                onChange={(e) => setNewApiKeyName(e.target.value)}
                placeholder="Key name"
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 flex-1 text-xs"
              />
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  const r = await fetch('/api/v1/admissions/integration/api-keys', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: newApiKeyName, scopes: ['admission.write', 'admission.read'] }),
                  });
                  if (r.ok) {
                    const d = await r.json();
                    setGeneratedRawKey(d.raw_secret_key_once);
                    notify('Generated new Admission API key');
                    onRefresh();
                  }
                }}
              >
                Generate key
              </Button>
            </div>
            <div className="space-y-2 text-xs">
              {apiKeys.map((k: any) => (
                <div key={k.id} className="flex items-center justify-between border border-[#D5DBD7] rounded p-2.5">
                  <div>
                    <div className="font-semibold">{k.name} (••••{k.last4})</div>
                    <div className="text-[#5D676E]">Scopes: {(k.scopes || []).join(', ')}</div>
                  </div>
                  {k.is_active ? (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={async () => {
                        await fetch(`/api/v1/admissions/integration/api-keys/${k.id}/revoke`, { method: 'POST' });
                        notify('Revoked API key');
                        onRefresh();
                      }}
                    >
                      Revoke
                    </Button>
                  ) : (
                    <Badge variant="danger">Revoked</Badge>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Allowed Domains & IPs */}
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3 text-sm">
            <h4 className="font-bold text-[#22272B]">Allowed domains & IP addresses</h4>
            <div className="flex gap-2">
              <select
                value={originKind}
                onChange={(e) => setOriginKind(e.target.value as 'domain' | 'ip')}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs bg-white"
              >
                <option value="domain">Domain</option>
                <option value="ip">IP Address</option>
              </select>
              <input
                value={originValue}
                onChange={(e) => setOriginValue(e.target.value)}
                placeholder={originKind === 'domain' ? 'admissions.college.edu.in' : '203.0.113.25'}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 flex-1 text-xs"
              />
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  if (!originValue.trim()) return;
                  const r = await fetch('/api/v1/admissions/integration/allowed-origins', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ kind: originKind, value: originValue }),
                  });
                  if (r.ok) {
                    setOriginValue('');
                    notify(`Whitelisted ${originKind}`);
                    onRefresh();
                  }
                }}
              >
                Add origin
              </Button>
            </div>
            <div className="space-y-2 text-xs">
              {allowedOrigins.map((o: any) => (
                <div key={o.id} className="flex items-center justify-between border border-[#D5DBD7] rounded p-2.5">
                  <div>
                    <Badge variant="info">{o.kind.toUpperCase()}</Badge>{' '}
                    <span className="font-mono ml-1.5">{o.value}</span>
                  </div>
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={async () => {
                      await fetch(`/api/v1/admissions/integration/allowed-origins/${o.id}`, {
                        method: 'DELETE',
                      });
                      onRefresh();
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 5. SETTINGS TAB (MASTER LISTS, MULTI-PROGRAM SERIES, TEMPLATES & POLICIES)
  // =========================================================================
  const lookupsForActive = (settingsData?.lookups || []).filter(
    (l: any) => l.list_code === activeLookupCode
  );
  const policy = settingsData?.settings || {};

  return (
    <div className="space-y-5">
      {/* Master Lists (Admission Type, Batch, Status, Category & Sub-Category, Payment Category, Religion, Student Type) */}
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
        <h3 className="font-bold text-[#22272B]">Admissions master lists</h3>
        <div className="flex flex-wrap gap-1.5">
          {LOOKUP_TABS.map((lt) => (
            <button
              key={lt.code}
              type="button"
              onClick={() => setActiveLookupCode(lt.code)}
              className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${
                activeLookupCode === lt.code
                  ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                  : 'bg-white text-[#22272B] border-[#D5DBD7] hover:bg-[#F4F6F3]'
              }`}
            >
              {lt.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await fetch('/api/v1/admissions/settings/lookups', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                list_code: activeLookupCode,
                label: lookupLabel,
                parent_id: activeLookupCode === 'caste_category' && lookupParentId ? lookupParentId : undefined,
              }),
            });
            if (r.ok) {
              setLookupLabel('');
              notify('Saved master list entry');
              onRefresh();
            }
          }}
          className="flex flex-wrap gap-2 pt-1"
        >
          <input
            required
            placeholder="New item label..."
            value={lookupLabel}
            onChange={(e) => setLookupLabel(e.target.value)}
            className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs flex-1 min-w-[200px]"
          />
          {activeLookupCode === 'caste_category' && (
            <select
              value={lookupParentId}
              onChange={(e) => setLookupParentId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="">Top-level Category (or choose parent for Sub-Category)</option>
              {lookupsForActive
                .filter((x: any) => !x.parent_id)
                .map((x: any) => (
                  <option key={x.id} value={x.id}>
                    Sub-category of: {x.label}
                  </option>
                ))}
            </select>
          )}
          <Button type="submit" size="sm" variant="primary">
            Add item
          </Button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          {lookupsForActive.map((item: any) => (
            <div
              key={item.id}
              className="border border-[#D5DBD7] rounded px-3 py-2 flex items-center justify-between"
            >
              <span>
                {item.parent_label ? `${item.parent_label} → ` : ''}
                <strong>{item.label}</strong>
              </span>
              <button
                type="button"
                onClick={async () => {
                  await fetch(`/api/v1/admissions/settings/lookups/${item.id}`, { method: 'DELETE' });
                  onRefresh();
                }}
                className="text-[#B42318] hover:underline"
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Single Admission Series for Multiple Programs */}
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
        <h3 className="font-bold text-[#22272B]">Admission & GRN number series (Single series for multiple programmes)</h3>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await fetch('/api/v1/admissions/settings/series', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                purpose: seriesPurpose,
                name: seriesName,
                prefix: seriesPrefix,
                pad_to: 4,
                program_ids: seriesProgramIds,
              }),
            });
            if (r.ok) {
              setSeriesName('');
              notify('Created multi-programme number series');
              onRefresh();
            }
          }}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs"
        >
          <select
            value={seriesPurpose}
            onChange={(e) => setSeriesPurpose(e.target.value as any)}
            className="border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
          >
            <option value="admission">Admission Number Series</option>
            <option value="grn">GRN Series</option>
          </select>
          <input
            required
            placeholder="Series name"
            value={seriesName}
            onChange={(e) => setSeriesName(e.target.value)}
            className="border border-[#D5DBD7] rounded px-2.5 py-1.5"
          />
          <input
            placeholder="Prefix (e.g. ADM-26-)"
            value={seriesPrefix}
            onChange={(e) => setSeriesPrefix(e.target.value)}
            className="border border-[#D5DBD7] rounded px-2.5 py-1.5"
          />
          <Button type="submit" size="sm" variant="primary">
            Add series
          </Button>
        </form>
        <div className="flex flex-wrap gap-3 text-xs">
          {(options?.programs || []).map((p: any) => (
            <label key={p.id} className="inline-flex items-center gap-1">
              <input
                type="checkbox"
                checked={seriesProgramIds.includes(String(p.id))}
                onChange={(e) =>
                  setSeriesProgramIds((prev) =>
                    e.target.checked ? [...prev, String(p.id)] : prev.filter((x) => x !== String(p.id))
                  )
                }
              />
              <span>{p.code}</span>
            </label>
          ))}
        </div>
        <div className="space-y-1.5 text-xs">
          {(settingsData?.numberSeries || []).map((ns: any) => (
            <div key={ns.id} className="border border-[#D5DBD7] rounded px-3 py-2 flex justify-between">
              <span>
                <strong>{ns.name}</strong> ({ns.purpose}) • Prefix: <code>{ns.prefix}</code> • Next: {ns.next_number} •
                Programmes: {(ns.program_ids || []).length || 'All'}
              </span>
              <Badge variant={ns.is_active ? 'success' : 'neutral'}>{ns.is_active ? 'Active' : 'Inactive'}</Badge>
            </div>
          ))}
        </div>
      </div>

      {/* Custom Header & QR Templates + Acknowledgement Email/WhatsApp Templates (250-char title) + Policy Toggles */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3 text-xs">
          <h4 className="font-bold text-sm text-[#22272B]">Custom header, QR, receipt & admission letter templates</h4>
          <input
            placeholder="Template name"
            value={headerName}
            onChange={(e) => setHeaderName(e.target.value)}
            className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
          />
          <textarea
            rows={2}
            value={headerHtml}
            onChange={(e) => setHeaderHtml(e.target.value)}
            className="w-full border border-[#D5DBD7] rounded p-2 font-mono"
          />
          <Button
            size="sm"
            variant="primary"
            onClick={async () => {
              if (!headerName.trim()) return;
              const r = await fetch('/api/v1/admissions/settings/document-templates', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  kind: 'report_header_footer',
                  name: headerName,
                  layout: { header_html: headerHtml },
                }),
              });
              if (r.ok) {
                setHeaderName('');
                notify('Saved custom header & QR template');
                onRefresh();
              }
            }}
          >
            Save custom header template
          </Button>
          <div className="space-y-1 pt-2">
            {(settingsData?.documentTemplates || []).map((dt: any) => (
              <div key={dt.id} className="border border-[#D5DBD7] rounded p-2 flex justify-between">
                <span>{dt.name}</span>
                <Badge variant="info">{dt.kind}</Badge>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3 text-xs">
          <h4 className="font-bold text-sm text-[#22272B]">
            Email & WhatsApp enquiry acknowledgements & policy switches
          </h4>
          <input
            maxLength={250}
            placeholder="Acknowledgement template title (up to 250 chars)"
            value={msgTitle}
            onChange={(e) => setMsgTitle(e.target.value)}
            className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
          />
          <div className="flex gap-2">
            <select
              value={msgChannel}
              onChange={(e) => setMsgChannel(e.target.value as any)}
              className="border border-[#D5DBD7] rounded px-2 py-1.5 bg-white"
            >
              <option value="email">Email (Resend)</option>
              <option value="whatsapp">WhatsApp</option>
            </select>
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                if (!msgTitle.trim()) return;
                const r = await fetch('/api/v1/admissions/settings/message-templates', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ channel: msgChannel, name: msgTitle, body: msgBody }),
                });
                if (r.ok) {
                  setMsgTitle('');
                  notify('Saved acknowledgement template');
                  onRefresh();
                }
              }}
            >
              Add acknowledgement template
            </Button>
          </div>

          <div className="border-t border-[#D5DBD7] pt-3 space-y-2">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(policy.resequence_roll_numbers_on_cancel)}
                onChange={async (e) => {
                  await fetch('/api/v1/admissions/settings', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ resequence_roll_numbers_on_cancel: e.target.checked }),
                  });
                  notify('Updated roll number re-sequencing on cancellation policy');
                  onRefresh();
                }}
              />
              <span>Re-sequence roll & serial numbers automatically after admission cancellation</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(policy.enable_whatsapp_acknowledgment)}
                onChange={async (e) => {
                  await fetch('/api/v1/admissions/settings', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ enable_whatsapp_acknowledgment: e.target.checked }),
                  });
                  notify('Updated WhatsApp acknowledgement setting');
                  onRefresh();
                }}
              />
              <span>Send WhatsApp & Email acknowledgements + automated faculty alerts on enquiry submit</span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
