'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';

export default function EmployeeSelfServiceUserPage() {
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [docReqForm, setDocReqForm] = useState({
    doc_type: 'form16',
    financial_year: '2025-26',
  });

  const [uploadDocForm, setUploadDocForm] = useState({
    title: '',
    file_name: 'degree_certificate.pdf',
    remarks: '',
  });

  const flash = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
    setTimeout(() => setSuccessMsg(null), 4500);
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/employee-registration/self-service/overview');
      const body = await res.json();
      if (!res.ok) {
        setError(body?.message || 'Unable to load Employee Self-Service profile');
      } else {
        setOverview(body);
        setError(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Network error loading self-service portal');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const emp = overview?.employee || {};

  return (
    <div className="space-y-6" data-testid="staff-ess-portal-page">
      <PageHeader
        title="Employee Self-Service Portal"
        purpose="View your official staff record, request and download Form 16 (TDS) & HR certificates, upload verified personal documents, and acknowledge HR policies."
        breadcrumbs={[
          { label: 'Staff Self-Service' },
          { label: 'Employee Self-Service Portal' },
        ]}
        action={
          <a
            href="/budget-requests"
            className="px-3.5 py-2 rounded-md text-xs font-medium bg-[#23362F] text-white hover:bg-[#34503F]"
          >
            My Budget Requests →
          </a>
        }
      />

      {error && (
        <div role="alert" className="p-3 rounded border border-[#B42318] bg-[#B42318]/10 text-[#B42318] text-sm">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="p-3 rounded border border-[#1F7A4D] bg-[#1F7A4D]/10 text-[#1F7A4D] text-sm">
          {successMsg}
        </div>
      )}

      {/* Employee Identity Hero Card */}
      <section
        className="p-5 bg-white rounded-md border border-[#D5DBD7] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        data-testid="ess-employee-profile-card"
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-[#22272B]">
              {loading ? 'Loading profile...' : emp.full_name || 'Staff Member'}
            </h2>
            {emp.employee_code && <Badge variant="info">{emp.employee_code}</Badge>}
            {emp.staff_type && <Badge variant="success">{emp.staff_type.replace('_', ' ')}</Badge>}
          </div>
          <p className="text-sm text-[#5D676E] mt-1">
            {emp.designation || 'Faculty'} · {emp.department_name || 'General / Non-Academic'}
          </p>
          <p className="text-xs text-[#5D676E] mt-1">
            Email: {emp.email || '—'} · Joined: {emp.joined_on_ist || '—'}
          </p>
        </div>
        <div className="text-xs text-[#5D676E] space-y-1">
          <div>
            District / City: <strong>{emp.address?.district || '—'}</strong>{' '}
            {emp.address?.city ? `/ ${emp.address.city}` : ''}
          </div>
          <div>
            Alt OTP Email: <strong>{emp.alt_otp_email || 'Not configured'}</strong>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Form 16 (TDS) & Certificate Requests */}
        <section
          className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-4"
          data-testid="ess-form16-card"
        >
          <div>
            <h2 className="text-base font-bold text-[#22272B]">
              Form 16 (TDS) & HR Certificate Requests
            </h2>
            <p className="text-xs text-[#5D676E]">
              Request Form 16 for any financial year or official HR letters and download once uploaded.
            </p>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch('/api/v1/employee-registration/self-service/document-requests', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(docReqForm),
              });
              if (res.ok) {
                flash(`Submitted ${docReqForm.doc_type.toUpperCase()} request for FY ${docReqForm.financial_year}`);
                await loadOverview();
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
          >
            <select
              aria-label="Document type"
              value={docReqForm.doc_type}
              onChange={(e) => setDocReqForm({ ...docReqForm, doc_type: e.target.value })}
              className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="form16">Form 16 (TDS)</option>
              <option value="salary_certificate">Salary Certificate</option>
              <option value="experience">Experience Certificate</option>
              <option value="noc">No Objection Certificate</option>
            </select>
            <input
              type="text"
              aria-label="Financial year"
              value={docReqForm.financial_year}
              onChange={(e) => setDocReqForm({ ...docReqForm, financial_year: e.target.value })}
              placeholder="2025-26"
              className="px-3 py-2 border border-[#D5DBD7] rounded"
            />
            <Button type="submit" variant="primary" size="sm">
              Submit request
            </Button>
          </form>

          <div className="divide-y divide-[#D5DBD7] text-xs">
            {(overview?.documentRequests || []).length === 0 ? (
              <p className="py-4 text-[#5D676E]">No Form 16 or certificate requests yet.</p>
            ) : (
              (overview?.documentRequests || []).map((req: any) => (
                <div key={req.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#22272B]">
                      {req.doc_type.toUpperCase()} — FY {req.financial_year || '—'}
                    </div>
                    <div className="text-[#5D676E]">
                      Requested: {req.created_at_ist || '—'} {req.file_name ? `· ${req.file_name}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={req.status === 'uploaded' ? 'success' : 'attention'}>{req.status}</Badge>
                    {req.status === 'uploaded' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          const r = await fetch(`/api/v1/employee-registration/document-requests/${req.id}/download`);
                          if (r.ok) {
                            const d = await r.json();
                            flash(`Downloading ${d.fileName}`);
                          }
                        }}
                      >
                        Download PDF
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Personal & Qualification Documents (person_document) */}
        <section
          className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-4"
          data-testid="ess-documents-card"
        >
          <div>
            <h2 className="text-base font-bold text-[#22272B]">My Uploaded Documents</h2>
            <p className="text-xs text-[#5D676E]">
              Upload qualification degrees, PAN/KYC proofs, and service certificates for HR verification.
            </p>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch('/api/v1/employee-registration/self-service/documents', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(uploadDocForm),
              });
              if (res.ok) {
                setUploadDocForm({ title: '', file_name: 'qualification_proof.pdf', remarks: '' });
                flash('Uploaded document to your employee dossier');
                await loadOverview();
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
          >
            <input
              required
              type="text"
              placeholder="Document Title (e.g. Ph.D Certificate)"
              value={uploadDocForm.title}
              onChange={(e) => setUploadDocForm({ ...uploadDocForm, title: e.target.value })}
              className="px-3 py-2 border border-[#D5DBD7] rounded"
            />
            <input
              required
              type="text"
              placeholder="File name"
              value={uploadDocForm.file_name}
              onChange={(e) => setUploadDocForm({ ...uploadDocForm, file_name: e.target.value })}
              className="px-3 py-2 border border-[#D5DBD7] rounded"
            />
            <Button type="submit" variant="primary" size="sm">
              Upload document
            </Button>
          </form>

          <div className="divide-y divide-[#D5DBD7] text-xs">
            {(overview?.uploadedDocuments || []).length === 0 ? (
              <p className="py-4 text-[#5D676E]">No personal documents uploaded yet.</p>
            ) : (
              (overview?.uploadedDocuments || []).map((doc: any) => (
                <div key={doc.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#22272B]">{doc.title}</div>
                    <div className="text-[#5D676E]">
                      {doc.file_name} · {doc.created_at_ist || '—'}
                    </div>
                  </div>
                  <Badge variant={doc.status === 'verified' ? 'success' : 'info'}>{doc.status}</Badge>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* HR Policy Acknowledgements & Lifecycle Checklist Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-3">
          <h2 className="text-base font-bold text-[#22272B]">Institutional HR Policies</h2>
          <div className="divide-y divide-[#D5DBD7] text-xs">
            {(overview?.policies || []).map((pol: any) => (
              <div key={pol.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#22272B]">
                    {pol.title} (v{pol.version})
                  </div>
                  <div className="text-[#5D676E]">Effective: {pol.effective_from_ist}</div>
                </div>
                {pol.is_acknowledged ? (
                  <Badge variant="success">Acknowledged</Badge>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      const r = await fetch(`/api/v1/employee-registration/hr-policies/${pol.id}/acknowledge`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({}),
                      });
                      if (r.ok) {
                        flash(`Acknowledged "${pol.title}"`);
                        await loadOverview();
                      }
                    }}
                  >
                    Acknowledge
                  </Button>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-3">
          <h2 className="text-base font-bold text-[#22272B]">My On-Boarding & Off-Boarding Checklist</h2>
          <div className="divide-y divide-[#D5DBD7] text-xs">
            {(overview?.lifecycleTasks || []).length === 0 ? (
              <p className="py-3 text-[#5D676E]">All assigned onboarding steps are up to date.</p>
            ) : (
              (overview?.lifecycleTasks || []).map((task: any) => (
                <div key={task.id} className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-medium text-[#22272B]">{task.item_key}</div>
                    <div className="text-[#5D676E]">{task.checklist_name}</div>
                  </div>
                  <Badge variant={task.is_done ? 'success' : 'attention'}>
                    {task.is_done ? 'Completed' : 'Pending'}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
