'use client';

import React, { useState } from 'react';
import { Button, Badge, SideSheet } from '@campus-erp/ui';

export interface FormsAndApplicationsProps {
  mode: 'enquiry' | 'applications';
  options: any;
  categories: any[];
  forms: any[];
  responses: any[];
  meritLists: any[];
  assignments: any[];
  messageTemplates: any[];
  onRefresh: () => void;
  notify: (msg: string) => void;
  setError: (err: string | null) => void;
}

export function FormsAndApplicationsTabs({
  mode,
  options,
  categories,
  forms,
  responses,
  meritLists,
  assignments,
  messageTemplates,
  onRefresh,
  notify,
  setError,
}: FormsAndApplicationsProps) {
  const isEnquiry = mode === 'enquiry';

  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [categoryName, setCategoryName] = useState('');

  const [formSheetOpen, setFormSheetOpen] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [templateCode, setTemplateCode] = useState<'template_1' | 'template_2' | 'template_3'>('template_3');
  const [feeAmount, setFeeAmount] = useState(isEnquiry ? '500.00' : '0.00');
  const [requireMobileOtp, setRequireMobileOtp] = useState(true);
  const [requireAadhaarOtp, setRequireAadhaarOtp] = useState(false);
  const [confirmMsg, setConfirmMsg] = useState('Registration Completed Successfully');

  const [designerForm, setDesignerForm] = useState<any | null>(null);
  const [selectedFieldKeys, setSelectedFieldKeys] = useState<string[]>([]);
  const [qrModalData, setQrModalData] = useState<any | null>(null);

  const [meritSheetOpen, setMeritSheetOpen] = useState(false);
  const [activeMeritDetail, setActiveMeritDetail] = useState<any | null>(null);
  const [meritRound, setMeritRound] = useState(1);
  const [meritCategory, setMeritCategory] = useState('Open Merit');

  const [selectedResponse, setSelectedResponse] = useState<any | null>(null);
  const [registerAdmTypeId, setRegisterAdmTypeId] = useState('');
  const [mailTemplateId, setMailTemplateId] = useState('');
  const [mailBody, setMailBody] = useState('Dear Applicant, your document verification is scheduled at the Admissions Office.');
  const [analysisData, setAnalysisData] = useState<any | null>(null);

  const [assignSheetOpen, setAssignSheetOpen] = useState(false);
  const [assignFormId, setAssignFormId] = useState('');
  const [assignSectionId, setAssignSectionId] = useState('');
  const [assignDueOn, setAssignDueOn] = useState('2027-01-31');

  const [photoMethod, setPhotoMethod] = useState<'upload' | 'webcam' | 'bulk_url'>('upload');

  const [respColChooserOpen, setRespColChooserOpen] = useState(false);
  const [respCols, setRespCols] = useState({
    parent_group: true,
    score: true,
    amount: true,
    registration: true,
    active: true,
    submitted: true,
  });

  const filteredForms = forms.filter((f: any) =>
    isEnquiry ? f.purpose === 'admission_enquiry' : f.purpose === 'generic'
  );
  const filteredResponses = responses.filter((r: any) =>
    isEnquiry ? r.form_purpose === 'admission_enquiry' : r.form_purpose === 'generic'
  );
  const admissionTypes = (options?.lookups || []).filter((l: any) => l.list_code === 'admission_type');

  const downloadCsv = (filename: string, csv: string) => {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/v1/admissions/form-categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: categoryName, audience: isEnquiry ? 'public' : 'learner' }),
    });
    if (res.ok) {
      notify(`Created form category "${categoryName}"`);
      setCategoryName('');
      setCategorySheetOpen(false);
      onRefresh();
    }
  };

  const handleCreateForm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/admissions/forms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose: isEnquiry ? 'admission_enquiry' : 'generic',
          audience: isEnquiry ? 'public' : 'students',
          title: formTitle,
          template_code: templateCode,
          fee_amount: isEnquiry ? feeAmount : undefined,
          require_otp: isEnquiry ? requireMobileOtp : false,
          require_aadhaar_otp: isEnquiry ? requireAadhaarOtp : false,
          confirmation_message: confirmMsg,
          program_ids: options?.programs?.[0]?.id ? [String(options.programs[0].id)] : undefined,
          academic_year_id: options?.academicYears?.[0]?.id ? String(options.academicYears[0].id) : undefined,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Failed to create form');
      notify(`Created ${isEnquiry ? 'Enquiry/Admission' : 'Application'} form "${body.title}"`);
      setFormTitle('');
      setFormSheetOpen(false);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleToggleFormActive = async (f: any) => {
    const res = await fetch(`/api/v1/admissions/forms/${f.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        purpose: f.purpose,
        title: f.title,
        is_active: !f.is_active,
        status: !f.is_active ? 'open' : 'closed',
      }),
    });
    if (res.ok) {
      notify(`Marked "${f.title}" as ${!f.is_active ? 'Active' : 'Inactive'}`);
      onRefresh();
    }
  };

  const handleCopyForm = async (formId: string) => {
    const res = await fetch(`/api/v1/admissions/forms/${formId}/copy`, { method: 'POST' });
    if (res.ok) {
      notify('Copied form definition and status workflow');
      onRefresh();
    }
  };

  const handleOpenPublicQr = async (formId: string) => {
    const res = await fetch(`/api/v1/admissions/forms/${formId}/public-link`);
    if (res.ok) {
      setQrModalData(await res.json());
    }
  };

  const handleBulkToggleFields = async (makeActive: boolean) => {
    if (!designerForm || selectedFieldKeys.length === 0) return;
    const res = await fetch(`/api/v1/admissions/forms/${designerForm.id}/fields/bulk-toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ field_keys: selectedFieldKeys, is_active: makeActive }),
    });
    if (res.ok) {
      const d = await res.json();
      setDesignerForm((prev: any) => ({ ...prev, schema: d.schema }));
      setSelectedFieldKeys([]);
      notify(`Updated ${d.updated_fields} form field(s)`);
      onRefresh();
    }
  };

  const handleOpenResponseDetail = async (id: string) => {
    const res = await fetch(`/api/v1/admissions/responses/${id}`);
    if (res.ok) {
      setSelectedResponse(await res.json());
    }
  };

  const handleRegisterResponseAsStudent = async () => {
    if (!selectedResponse) return;
    try {
      const res = await fetch(`/api/v1/admissions/responses/${selectedResponse.id}/register-student`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          admission_type_id: registerAdmTypeId || undefined,
          section_id: options?.sections?.[0]?.id ? String(options.sections[0].id) : undefined,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Registration failed');
      notify(`Registered as student! Admission No: ${body.admission_no}, GRN: ${body.grn_no}`);
      await handleOpenResponseDetail(selectedResponse.id);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleGenerateAdmissionLetter = async (respId: string) => {
    const res = await fetch(`/api/v1/admissions/responses/${respId}/admission-letter`, { method: 'POST' });
    if (res.ok) {
      const d = await res.json();
      notify(`Generated Admission Letter PDF (${d.templateName}, Export Job #${d.exportJobId})`);
    }
  };

  const handleLoadAnalysis = async () => {
    const res = await fetch('/api/v1/admissions/responses/analysis');
    if (res.ok) setAnalysisData(await res.json());
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-bold text-[#22272B]">
            {isEnquiry
              ? 'Enquiry & admission forms (Public links, OTP, Merit lists & Admission letters)'
              : 'Student applications (Form assignments, status edit control & document verification)'}
          </h3>
          <p className="text-xs text-[#5D676E]">
            {filteredForms.length} forms • {filteredResponses.length} responses • {categories.length} categories
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setCategorySheetOpen(true)}>
            Add form category
          </Button>
          {isEnquiry && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setMeritSheetOpen(true)}>
                Open merit lists ({meritLists.length})
              </Button>
              <Button variant="secondary" size="sm" onClick={handleLoadAnalysis}>
                View analysis
              </Button>
            </>
          )}
          {!isEnquiry && (
            <Button variant="secondary" size="sm" onClick={() => setAssignSheetOpen(true)}>
              Assign forms to students
            </Button>
          )}
          <Button variant="primary" size="sm" onClick={() => setFormSheetOpen(true)}>
            {isEnquiry ? 'Add admission form' : 'Add application'}
          </Button>
        </div>
      </div>

      {/* Analysis Banner */}
      {isEnquiry && analysisData && (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs space-y-1">
            <div className="font-bold text-sm text-[#1E3A5F]">Form Conversion & District Analysis</div>
            <div>
              Total Responses: <strong>{analysisData.total_responses}</strong> • Registered Students:{' '}
              <strong>{analysisData.registered_students}</strong> ({analysisData.conversion_rate_pct}%) • Avg Score:{' '}
              <strong>{analysisData.avg_evaluated_score}</strong>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              const r = await fetch('/api/v1/admissions/responses/analysis/print', { method: 'POST' });
              if (r.ok) notify('Rendered Form Analysis PDF via worker');
            }}
          >
            Print analysis PDF
          </Button>
        </div>
      )}

      {/* Forms List */}
      <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-x-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E] font-semibold">
              <th className="py-2.5 px-3">Form Title</th>
              <th className="py-2.5 px-3">Category</th>
              {isEnquiry && <th className="py-2.5 px-3">Application Fee</th>}
              {isEnquiry && <th className="py-2.5 px-3">OTP Security</th>}
              <th className="py-2.5 px-3">Responses</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D5DBD7]">
            {filteredForms.map((f: any) => (
              <tr key={f.id}>
                <td className="py-2.5 px-3 font-medium text-[#22272B]">
                  <div>{f.title}</div>
                  {f.public_slug && (
                    <div className="text-xs text-[#1E3A5F]">/public/admissions/{f.public_slug}</div>
                  )}
                </td>
                <td className="py-2.5 px-3">{f.category_name || f.category || 'General'}</td>
                {isEnquiry && <td className="py-2.5 px-3">INR {f.fee_amount || '0.00'}</td>}
                {isEnquiry && (
                  <td className="py-2.5 px-3 space-x-1">
                    {f.require_otp && <Badge variant="info">Mobile OTP</Badge>}
                    {f.schema?.require_aadhaar_otp && <Badge variant="attention">Aadhaar KYC</Badge>}
                    {!f.require_otp && !f.schema?.require_aadhaar_otp && <span>Optional</span>}
                  </td>
                )}
                <td className="py-2.5 px-3">{f.total_responses || 0}</td>
                <td className="py-2.5 px-3">
                  <Badge variant={f.is_active ? 'success' : 'neutral'}>
                    {f.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                </td>
                <td className="py-2.5 px-3 text-right space-x-1">
                  <Button variant="quiet" size="sm" onClick={() => setDesignerForm(f)}>
                    Design fields
                  </Button>
                  {isEnquiry && (
                    <Button variant="quiet" size="sm" onClick={() => handleOpenPublicQr(f.id)}>
                      Public link & QR
                    </Button>
                  )}
                  <Button variant="quiet" size="sm" onClick={() => handleCopyForm(f.id)}>
                    Copy
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => handleToggleFormActive(f)}>
                    {f.is_active ? 'Mark inactive' : 'Mark active'}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Responses Table */}
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-bold text-sm text-[#22272B]">
            {isEnquiry ? 'Online enquiry & admission responses' : 'Student application responses'}
          </h4>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setRespColChooserOpen((v) => !v)}>
              Dynamic columns
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                const purpose = isEnquiry ? 'admission_enquiry' : 'generic';
                const res = await fetch(`/api/v1/admissions/responses/export?purpose=${purpose}`);
                if (res.ok) {
                  const d = await res.json();
                  downloadCsv(`${mode}_responses.csv`, d.csv);
                }
              }}
            >
              Export responses CSV
            </Button>
          </div>
        </div>

        {respColChooserOpen && (
          <div className="flex flex-wrap gap-3 py-2 border-y border-[#D5DBD7] text-xs">
            {Object.entries(respCols).map(([k, v]) => (
              <label key={k} className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={v}
                  onChange={(e) => setRespCols((p) => ({ ...p, [k]: e.target.checked }))}
                />
                <span>{k.replace('_', ' ')}</span>
              </label>
            ))}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E] font-semibold">
                <th className="py-2.5 px-3">Applicant / Student</th>
                <th className="py-2.5 px-3">Form</th>
                {respCols.parent_group && <th className="py-2.5 px-3">Parent Group</th>}
                <th className="py-2.5 px-3">Workflow Status</th>
                {respCols.score && <th className="py-2.5 px-3">Evaluated Score</th>}
                {respCols.amount && <th className="py-2.5 px-3">Fee Due</th>}
                {respCols.registration && <th className="py-2.5 px-3">Registration</th>}
                {respCols.active && <th className="py-2.5 px-3">Response State</th>}
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {filteredResponses.map((r: any) => (
                <tr key={r.id}>
                  <td className="py-2.5 px-3 font-medium text-[#22272B]">
                    <div>{r.applicant_display_name}</div>
                    <div className="text-xs text-[#5D676E]">{r.answers?.district || r.answers?.phone || ''}</div>
                  </td>
                  <td className="py-2.5 px-3">{r.form_title}</td>
                  {respCols.parent_group && (
                    <td className="py-2.5 px-3">{r.parent_group_code || r.parent_group_name || 'Applicant'}</td>
                  )}
                  <td className="py-2.5 px-3">
                    <Badge variant="info">{r.status}</Badge>
                  </td>
                  {respCols.score && <td className="py-2.5 px-3">{r.evaluated_score ?? '—'}</td>}
                  {respCols.amount && <td className="py-2.5 px-3">INR {r.amount_due || '0.00'}</td>}
                  {respCols.registration && (
                    <td className="py-2.5 px-3">
                      <Badge variant={r.student_id ? 'success' : 'attention'}>
                        {r.student_id ? `Registered (${r.admission_no || r.student_id})` : 'Pending'}
                      </Badge>
                    </td>
                  )}
                  {respCols.active && (
                    <td className="py-2.5 px-3">
                      <Badge variant={r.is_active ? 'success' : 'neutral'}>
                        {r.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                  )}
                  <td className="py-2.5 px-3 text-right space-x-1">
                    <Button variant="quiet" size="sm" onClick={() => handleOpenResponseDetail(r.id)}>
                      Open response
                    </Button>
                    {isEnquiry && (
                      <Button variant="quiet" size="sm" onClick={() => handleGenerateAdmissionLetter(r.id)}>
                        Admission letter
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assigned Applications List (Applications tab) */}
      {!isEnquiry && assignments.length > 0 && (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-2">
          <h4 className="font-bold text-sm text-[#22272B]">Assigned forms to students & groups</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {assignments.map((a: any) => (
              <div key={a.id} className="border border-[#D5DBD7] rounded p-2.5 flex justify-between items-center">
                <div>
                  <div className="font-semibold text-[#22272B]">{a.form_title}</div>
                  <div className="text-[#5D676E]">
                    Target: {a.section_name || a.student_name || 'Section'} • Due: {a.due_on_ist || 'No due date'}
                  </div>
                </div>
                <Badge variant="info">Assigned</Badge>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SideSheet: Add Form Category */}
      <SideSheet
        isOpen={categorySheetOpen}
        onClose={() => setCategorySheetOpen(false)}
        title="Add form category"
      >
        <form onSubmit={handleCreateCategory} className="space-y-3 text-sm">
          <input
            required
            placeholder="Category name (e.g. PG Merit Applications)"
            value={categoryName}
            onChange={(e) => setCategoryName(e.target.value)}
            className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
          />
          <Button type="submit" variant="primary">
            Save category
          </Button>
        </form>
      </SideSheet>

      {/* SideSheet: Create Form (with Template-1 / Template-2 / Template-3) */}
      <SideSheet
        isOpen={formSheetOpen}
        onClose={() => setFormSheetOpen(false)}
        title={isEnquiry ? 'Add enquiry / admission form' : 'Add student application form'}
        subtitle="Includes pre-configured field mappings, 250-char Name support, District field, and Template-3"
      >
        <form onSubmit={handleCreateForm} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium text-[#5D676E] mb-1">Form title *</label>
            <input
              required
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="e.g. B.Tech Admission Form 2026-27"
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5D676E] mb-1">Sample form template</label>
            <select
              value={templateCode}
              onChange={(e) => setTemplateCode(e.target.value as any)}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
            >
              <option value="template_1">Template 1 — Quick Admission Enquiry</option>
              <option value="template_2">Template 2 — Standard UG/PG Admission</option>
              <option value="template_3">Template 3 — Comprehensive NEP + Aadhaar KYC & Fee Form</option>
            </select>
          </div>
          {isEnquiry && (
            <>
              <div>
                <label className="block text-xs font-medium text-[#5D676E] mb-1">Application fee (INR)</label>
                <input
                  value={feeAmount}
                  onChange={(e) => setFeeAmount(e.target.value)}
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
                />
              </div>
              <div className="space-y-1.5 text-xs">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={requireMobileOtp}
                    onChange={(e) => setRequireMobileOtp(e.target.checked)}
                  />
                  <span>Require Mobile OTP verification (Twilio) before submit</span>
                </label>
                <br />
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={requireAadhaarOtp}
                    onChange={(e) => setRequireAadhaarOtp(e.target.checked)}
                  />
                  <span>Require Aadhaar OTP e-KYC verification before submit</span>
                </label>
              </div>
            </>
          )}
          <div>
            <label className="block text-xs font-medium text-[#5D676E] mb-1">Confirmation message</label>
            <input
              value={confirmMsg}
              onChange={(e) => setConfirmMsg(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
            />
          </div>
          <Button type="submit" variant="primary">
            Create form
          </Button>
        </form>
      </SideSheet>

      {/* SideSheet: Form Fields Designer & Multiple Field Inactive at Same Time */}
      <SideSheet
        isOpen={Boolean(designerForm)}
        onClose={() => setDesignerForm(null)}
        title={designerForm ? `Form designer — ${designerForm.title}` : 'Form designer'}
        subtitle="Select multiple fields to mark inactive at the same time, toggle auto-capitalization, or print preview"
      >
        {designerForm && (
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={selectedFieldKeys.length === 0}
                onClick={() => handleBulkToggleFields(false)}
              >
                Mark selected fields inactive ({selectedFieldKeys.length})
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={selectedFieldKeys.length === 0}
                onClick={() => handleBulkToggleFields(true)}
              >
                Mark selected active
              </Button>
              <Button
                variant="quiet"
                size="sm"
                onClick={async () => {
                  const res = await fetch(`/api/v1/admissions/forms/${designerForm.id}/print-preview`, {
                    method: 'POST',
                  });
                  if (res.ok) notify('Rendered Form Preview PDF via editable header template');
                }}
              >
                Print form preview
              </Button>
            </div>
            <div className="space-y-2">
              {(designerForm.schema?.fields || []).map((f: any) => (
                <div
                  key={f.key}
                  className="border border-[#D5DBD7] rounded p-2.5 flex items-center justify-between text-xs"
                >
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedFieldKeys.includes(f.key)}
                      onChange={(e) =>
                        setSelectedFieldKeys((prev) =>
                          e.target.checked ? [...prev, f.key] : prev.filter((k) => k !== f.key)
                        )
                      }
                    />
                    <div>
                      <div className="font-semibold text-[#22272B]">
                        {f.label} {f.max_length ? `(max ${f.max_length})` : ''}
                      </div>
                      <div className="text-[#5D676E]">
                        {f.key} • {f.field_type} {f.auto_capitalize ? '• Auto-Capitalize' : ''}{' '}
                        {f.mapping ? `• Maps to ${f.mapping}` : ''}
                      </div>
                    </div>
                  </label>
                  <Badge variant={f.is_active !== false ? 'success' : 'neutral'}>
                    {f.is_active !== false ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </SideSheet>

      {/* SideSheet: Public Link & Printable QR */}
      <SideSheet
        isOpen={Boolean(qrModalData)}
        onClose={() => setQrModalData(null)}
        title="Public form link & QR code"
      >
        {qrModalData && (
          <div className="space-y-4 text-sm">
            <div className="p-4 border border-[#D5DBD7] rounded flex flex-col items-center gap-3 bg-[#F4F6F3]">
              <div dangerouslySetInnerHTML={{ __html: qrModalData.qr_svg }} />
              <a
                href={`/public/admissions/${qrModalData.public_slug}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-medium text-[#1E3A5F] underline break-all"
              >
                {qrModalData.public_url}
              </a>
            </div>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  navigator.clipboard?.writeText(qrModalData.public_url);
                  notify('Copied public admission form URL');
                }}
              >
                Copy public link
              </Button>
              <Button variant="primary" size="sm" onClick={() => window.print()}>
                Print QR sheet
              </Button>
            </div>
          </div>
        )}
      </SideSheet>

      {/* SideSheet: Merit Lists */}
      <SideSheet
        isOpen={meritSheetOpen}
        onClose={() => setMeritSheetOpen(false)}
        title="Merit lists & short-listed applicants"
      >
        <div className="space-y-4 text-sm">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch('/api/v1/admissions/merit-lists', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  program_id: String(options?.programs?.[0]?.id || ''),
                  academic_year_id: String(options?.academicYears?.[0]?.id || ''),
                  round: meritRound,
                  category: meritCategory,
                  status: 'published',
                }),
              });
              if (res.ok) {
                notify('Created merit list');
                onRefresh();
              }
            }}
            className="border border-[#D5DBD7] rounded p-3 space-y-2"
          >
            <div className="font-semibold text-xs">Add merit list round</div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                value={meritRound}
                onChange={(e) => setMeritRound(Number(e.target.value))}
                className="border border-[#D5DBD7] rounded px-2 py-1.5"
              />
              <input
                value={meritCategory}
                onChange={(e) => setMeritCategory(e.target.value)}
                placeholder="Quota / Category"
                className="border border-[#D5DBD7] rounded px-2 py-1.5"
              />
            </div>
            <Button type="submit" size="sm" variant="primary">
              Create merit list
            </Button>
          </form>

          {meritLists.map((ml: any) => (
            <div key={ml.id} className="border border-[#D5DBD7] rounded p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-bold text-[#22272B]">
                    {ml.program_code} — Round {ml.round} ({ml.category})
                  </div>
                  <div className="text-[#5D676E]">
                    {ml.entry_count} shortlisted • Status: {ml.status}
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={async () => {
                      const r = await fetch(`/api/v1/admissions/merit-lists/${ml.id}`);
                      if (r.ok) setActiveMeritDetail(await r.json());
                    }}
                  >
                    View shortlist
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      const r = await fetch(`/api/v1/admissions/merit-lists/${ml.id}/entries/export`);
                      if (r.ok) {
                        const d = await r.json();
                        downloadCsv(`merit_list_${ml.id}.csv`, d.csv);
                      }
                    }}
                  >
                    Export
                  </Button>
                </div>
              </div>
            </div>
          ))}

          {activeMeritDetail && (
            <div className="border-t border-[#D5DBD7] pt-3 space-y-2 text-xs">
              <div className="font-bold text-[#1E3A5F]">
                Shortlisted Entries — Round {activeMeritDetail.round}
              </div>
              {(activeMeritDetail.entries || []).map((e: any) => (
                <div key={e.enquiry_id} className="flex justify-between border border-[#D5DBD7] rounded p-2">
                  <span>
                    Rank #{e.rank}: <strong>{e.applicant_name}</strong> (Score: {e.score})
                  </span>
                  <Badge variant={e.decision === 'offered' ? 'success' : 'attention'}>{e.decision}</Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      </SideSheet>

      {/* SideSheet: Response Slider (Document Verification, Register as Student, Email, Print, Photo, Approval History) */}
      <SideSheet
        isOpen={Boolean(selectedResponse)}
        onClose={() => setSelectedResponse(null)}
        title={selectedResponse ? `Response #${selectedResponse.id}` : 'Form response'}
        subtitle={selectedResponse?.form_title || ''}
      >
        {selectedResponse && (
          <div className="space-y-4 text-sm">
            {/* Registration Status & Register as Student (with Admission Type Selection) */}
            <div className="bg-[#F4F6F3] border border-[#D5DBD7] rounded p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold">
                  Registration status:{' '}
                  {selectedResponse.registration_status?.is_registered
                    ? `Admitted (${selectedResponse.registration_status.admission_no})`
                    : 'Not yet registered'}
                </span>
                <Button
                  variant="quiet"
                  size="sm"
                  onClick={async () => {
                    await fetch(`/api/v1/admissions/responses/${selectedResponse.id}`, {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ is_active: !selectedResponse.is_active }),
                    });
                    notify('Toggled online response active state (independent of student record)');
                    await handleOpenResponseDetail(selectedResponse.id);
                    onRefresh();
                  }}
                >
                  {selectedResponse.is_active ? 'Mark response inactive' : 'Mark response active'}
                </Button>
              </div>

              {!selectedResponse.registration_status?.is_registered && isEnquiry && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#D5DBD7]">
                  <select
                    aria-label="Select student admission type"
                    value={registerAdmTypeId}
                    onChange={(e) => setRegisterAdmTypeId(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-2 py-1.5 bg-white flex-1"
                  >
                    <option value="">Select Admission Type</option>
                    {admissionTypes.map((at: any) => (
                      <option key={at.id} value={at.id}>
                        {at.label}
                      </option>
                    ))}
                  </select>
                  <Button variant="primary" size="sm" onClick={handleRegisterResponseAsStudent}>
                    Register as student
                  </Button>
                </div>
              )}

              {selectedResponse.registration_status?.is_registered && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#D5DBD7]">
                  <select
                    value={photoMethod}
                    onChange={(e) => setPhotoMethod(e.target.value as any)}
                    className="border border-[#D5DBD7] rounded px-2 py-1 bg-white"
                  >
                    <option value="upload">Photo: File upload</option>
                    <option value="webcam">Photo: Live webcam capture</option>
                    <option value="bulk_url">Photo: Verified URL</option>
                  </select>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      await fetch(
                        `/api/v1/admissions/students/${selectedResponse.registration_status.student_id}/photo`,
                        {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            method: photoMethod,
                            file_name: `profile_${selectedResponse.id}.jpg`,
                          }),
                        }
                      );
                      notify(`Uploaded student profile picture via ${photoMethod}`);
                    }}
                  >
                    Save student photo
                  </Button>
                </div>
              )}
            </div>

            {/* Answers */}
            <div className="border border-[#D5DBD7] rounded p-3 space-y-1 text-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-[#22272B]">Submitted fields</span>
                <div className="space-x-1">
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={async () => {
                      await fetch(`/api/v1/admissions/responses/${selectedResponse.id}/reevaluate`, {
                        method: 'POST',
                      });
                      notify('Re-evaluated applicant score');
                      handleOpenResponseDetail(selectedResponse.id);
                      onRefresh();
                    }}
                  >
                    Re-evaluate score
                  </Button>
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={async () => {
                      await fetch(`/api/v1/admissions/responses/${selectedResponse.id}/print`, {
                        method: 'POST',
                      });
                      notify('Printed response PDF via worker');
                    }}
                  >
                    Print PDF
                  </Button>
                </div>
              </div>
              {Object.entries(selectedResponse.answers || {}).map(([k, v]) => (
                <div key={k} className="flex justify-between py-0.5 border-b border-[#F4F6F3]">
                  <span className="text-[#5D676E]">{k}:</span>
                  <span className="font-medium text-[#22272B]">{String(v ?? '')}</span>
                </div>
              ))}
            </div>

            {/* Attachments & Document Verification */}
            <div className="border border-[#D5DBD7] rounded p-3 space-y-2 text-xs">
              <div className="font-semibold text-[#22272B]">Attachments & document verification</div>
              {(selectedResponse.documents || []).length === 0 ? (
                <p className="text-[#5D676E]">No documents attached to this response yet.</p>
              ) : (
                selectedResponse.documents.map((doc: any) => (
                  <div key={doc.id} className="flex items-center justify-between border border-[#D5DBD7] rounded p-2">
                    <div>
                      <div className="font-medium">{doc.title}</div>
                      <div className="text-[#5D676E]">{doc.status}</div>
                    </div>
                    <div className="flex gap-1.5 items-center">
                      <a
                        href={`/api/v1/admissions/documents/${doc.id}/download`}
                        className="text-[#1E3A5F] underline"
                      >
                        Download
                      </a>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          await fetch(`/api/v1/admissions/documents/${doc.id}/verify`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ status: 'verified', remarks: 'Verified in response slider' }),
                          });
                          notify('Verified attachment');
                          handleOpenResponseDetail(selectedResponse.id);
                        }}
                      >
                        Verify
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Email Communication with Email Template Name Visibility */}
            <div className="border border-[#D5DBD7] rounded p-3 space-y-2 text-xs">
              <div className="font-semibold text-[#22272B]">Send email / communication</div>
              <select
                value={mailTemplateId}
                onChange={(e) => {
                  const id = e.target.value;
                  setMailTemplateId(id);
                  const found = messageTemplates.find((m: any) => String(m.id) === id);
                  if (found) setMailBody(found.body);
                }}
                className="w-full border border-[#D5DBD7] rounded px-2 py-1.5 bg-white"
              >
                <option value="">Select email template (Template name visible in history)</option>
                {messageTemplates.map((mt: any) => (
                  <option key={mt.id} value={mt.id}>
                    [{mt.channel}] {mt.name}
                  </option>
                ))}
              </select>
              <textarea
                rows={2}
                value={mailBody}
                onChange={(e) => setMailBody(e.target.value)}
                className="w-full border border-[#D5DBD7] rounded p-2"
              />
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  await fetch(`/api/v1/admissions/responses/${selectedResponse.id}/send-mail`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      template_id: mailTemplateId || undefined,
                      subject: 'Admissions Office Update',
                      body: mailBody,
                      channel: 'email',
                    }),
                  });
                  notify('Sent email communication via Resend');
                  handleOpenResponseDetail(selectedResponse.id);
                }}
              >
                Send email
              </Button>

              {(selectedResponse.communications || []).length > 0 && (
                <div className="pt-2 space-y-1">
                  <div className="font-semibold text-[#5D676E]">Email history</div>
                  {selectedResponse.communications.slice(0, 4).map((m: any) => (
                    <div key={m.id} className="bg-[#F4F6F3] rounded p-1.5">
                      <div className="font-medium">
                        {m.template_name ? `Template: ${m.template_name}` : 'Custom Email'} ({m.status})
                      </div>
                      <div className="text-[#5D676E] truncate">{m.body}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SideSheet>

      {/* SideSheet: Assign Application Form to Students/Sections */}
      <SideSheet
        isOpen={assignSheetOpen}
        onClose={() => setAssignSheetOpen(false)}
        title="Assign application form to students"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await fetch('/api/v1/admissions/form-assignments', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                form_id: assignFormId || String(filteredForms[0]?.id || ''),
                section_id: assignSectionId || String(options?.sections?.[0]?.id || ''),
                due_on: assignDueOn,
              }),
            });
            if (res.ok) {
              notify('Assigned application form to student group');
              setAssignSheetOpen(false);
              onRefresh();
            }
          }}
          className="space-y-3 text-sm"
        >
          <select
            value={assignFormId}
            onChange={(e) => setAssignFormId(e.target.value)}
            className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
          >
            {filteredForms.map((f: any) => (
              <option key={f.id} value={f.id}>
                {f.title}
              </option>
            ))}
          </select>
          <select
            value={assignSectionId}
            onChange={(e) => setAssignSectionId(e.target.value)}
            className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
          >
            {(options?.sections || []).map((s: any) => (
              <option key={s.id} value={s.id}>
                {s.program_code} — {s.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={assignDueOn}
            onChange={(e) => setAssignDueOn(e.target.value)}
            className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
          />
          <Button type="submit" variant="primary">
            Assign application form
          </Button>
        </form>
      </SideSheet>
    </div>
  );
}
