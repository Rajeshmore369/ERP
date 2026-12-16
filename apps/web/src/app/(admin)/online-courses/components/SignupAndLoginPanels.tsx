'use client';

import React, { useState } from 'react';
import { Button, Badge, SideSheet, Dialog, EmptyState } from '@campus-erp/ui';

export function formatDdMmYyyy(val?: string | null): string {
  if (!val) return '—';
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  templateEndpoint: string;
  importEndpoint: string;
  sampleHint: string;
  onImported: () => Promise<void> | void;
  triggerCsvDownload: (csv: string, filename: string) => void;
}

export function CsvImportSideSheet({
  isOpen,
  onClose,
  title,
  templateEndpoint,
  importEndpoint,
  sampleHint,
  onImported,
  triggerCsvDownload,
}: CsvImportModalProps) {
  const [csvText, setCsvText] = useState('');
  const [mode, setMode] = useState<'upsert' | 'insert'>('upsert');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleDownloadTemplate = async () => {
    const res = await fetch(templateEndpoint, { credentials: 'include' });
    const txt = await res.text();
    triggerCsvDownload(txt, `${title.toLowerCase().replace(/\s+/g, '_')}_template.csv`);
  };

  const handleDownloadErrors = async (jobId: string) => {
    const res = await fetch(`/api/v1/online-courses/import-jobs/${jobId}/errors`, {
      credentials: 'include',
    });
    const txt = await res.text();
    triggerCsvDownload(txt, `online_courses_import_errors_${jobId}.csv`);
  };

  const handleRunImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSubmitting(true);
    try {
      const res = await fetch(importEndpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv: csvText, mode }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.detail || json.message || 'CSV import failed');
      }
      setResult(json);
      await onImported();
    } catch (e: any) {
      setErr(e.message || 'CSV import failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle="Download the CSV template, paste or upload rows, and inspect row-level validation errors."
    >
      <form onSubmit={handleRunImport} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded border border-[#D5DBD7] bg-[#F4F6F3]">
          <span className="text-xs text-[#5D676E]">{sampleHint}</span>
          <Button type="button" variant="secondary" size="sm" onClick={handleDownloadTemplate}>
            Download CSV template
          </Button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#22272B] mb-1" htmlFor="oc-import-mode">
            Import mode
          </label>
          <select
            id="oc-import-mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as 'upsert' | 'insert')}
            className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B] bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
          >
            <option value="upsert">Upsert (create new and update matching records)</option>
            <option value="insert">Insert only (report duplicate records as errors)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#22272B] mb-1" htmlFor="oc-import-csv">
            CSV content
          </label>
          <textarea
            id="oc-import-csv"
            rows={7}
            required
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="Paste CSV rows including the header line..."
            className="w-full rounded border border-[#D5DBD7] p-3 font-mono text-xs text-[#22272B] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
          />
        </div>

        {err && (
          <div role="alert" className="rounded border border-[#F7BCB6] bg-[#FCE9E7] p-3 text-xs text-[#B42318]">
            {err}
          </div>
        )}

        {result && (
          <div className="rounded border border-[#D5DBD7] bg-white p-3 space-y-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={result.error_rows === 0 ? 'success' : 'attention'}>
                Job #{result.import_job_id}
              </Badge>
              <span className="text-[#22272B]">
                Imported <strong>{result.ok_rows}</strong> of <strong>{result.total_rows}</strong> rows
              </span>
              {result.error_rows > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleDownloadErrors(String(result.import_job_id))}
                >
                  Download error CSV ({result.error_rows})
                </Button>
              )}
            </div>
            {Array.isArray(result.errors) && result.errors.length > 0 && (
              <ul className="max-h-32 overflow-y-auto space-y-1 text-[#B42318]">
                {result.errors.map((er: any, idx: number) => (
                  <li key={idx}>
                    Row {er.row} ({er.field || 'row'}): {er.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button type="submit" variant="primary" loading={submitting}>
            Run CSV import
          </Button>
        </div>
      </form>
    </SideSheet>
  );
}

export function PrintedPdfModal({
  doc,
  onClose,
}: {
  doc: any | null;
  onClose: () => void;
}) {
  if (!doc) return null;

  const handleDownloadPdf = () => {
    if (!doc.pdf_base64 || typeof window === 'undefined') return;
    const bin = atob(doc.pdf_base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.certificate_no
      ? `certificate_${doc.certificate_no}.pdf`
      : `online_courses_${doc.print_type || 'document'}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <SideSheet
      isOpen={Boolean(doc)}
      onClose={onClose}
      title={doc.certificate_no ? `Certificate ${doc.certificate_no}` : 'Rendered PDF preview'}
      subtitle={`Template: ${doc.template_name || 'Standard'} (${doc.page_size || 'A4'} ${doc.orientation || ''})`}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded bg-[#E5F3EB] border border-[#B7DFC9] text-xs text-[#1F7A4D]">
          <span>PDF generated from editable document template (Export job #{doc.export_job_id || 'ready'})</span>
          {doc.pdf_base64 && (
            <Button type="button" variant="primary" size="sm" onClick={handleDownloadPdf}>
              Download PDF
            </Button>
          )}
        </div>
        <div
          className="rounded border border-[#D5DBD7] bg-white p-4 text-sm text-[#22272B] prose max-w-none"
          dangerouslySetInnerHTML={{ __html: doc.rendered_html || '' }}
        />
      </div>
    </SideSheet>
  );
}

export function SignupTabPanel({
  settings,
  courses,
  learners,
  learnersTotal,
  learnerPage,
  learnerTotalPages,
  onLearnerPageChange,
  learnerSearch,
  onLearnerSearchChange,
  learnerStatusFilter,
  onLearnerStatusFilterChange,
  learnerSort,
  onLearnerSortChange,
  onSaveSettings,
  onSaveLearner,
  onResetLearnerPassword,
  onDeleteLearner,
  onQuickEnrollLearner,
  onExportLearners,
  onOpenImportLearners,
}: {
  settings: any;
  courses: any[];
  learners: any[];
  learnersTotal: number;
  learnerPage: number;
  learnerTotalPages: number;
  onLearnerPageChange: (p: number) => void;
  learnerSearch: string;
  onLearnerSearchChange: (v: string) => void;
  learnerStatusFilter: string;
  onLearnerStatusFilterChange: (v: string) => void;
  learnerSort: string;
  onLearnerSortChange: (v: string) => void;
  onSaveSettings: (payload: any) => Promise<void>;
  onSaveLearner: (payload: any, editId?: string) => Promise<void>;
  onResetLearnerPassword: (id: string, pw: string) => Promise<void>;
  onDeleteLearner: (id: string) => Promise<void>;
  onQuickEnrollLearner: (learnerId: string, courseId: string) => Promise<void>;
  onExportLearners: () => Promise<void>;
  onOpenImportLearners: () => void;
}) {
  const [settingsForm, setSettingsForm] = useState({
    allow_public_signup: settings?.allow_public_signup ?? true,
    require_phone_on_signup: settings?.require_phone_on_signup ?? false,
    auto_issue_certificate_on_completion: settings?.auto_issue_certificate_on_completion ?? true,
    min_password_length: settings?.min_password_length ?? 8,
    catalogue_headline:
      settings?.catalogue_headline || 'Open Online Courses & Public Certificate Programmes',
    catalogue_subtitle:
      settings?.catalogue_subtitle ||
      'Explore self-paced academic and professional courses published by our faculty for external learners.',
  });

  const [signupForm, setSignupForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    lms_course_id: '',
  });
  const [editingLearner, setEditingLearner] = useState<any | null>(null);
  const [resetTarget, setResetTarget] = useState<any | null>(null);
  const [newPass, setNewPass] = useState('');
  const [enrollTarget, setEnrollTarget] = useState<any | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  const [showCols, setShowCols] = useState(false);
  const [cols, setCols] = useState<Record<string, boolean>>({
    learner: true,
    phone: true,
    auth: true,
    enrollments: true,
    points: true,
    joined: true,
  });

  const handleCreateSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveLearner({
      name: signupForm.name,
      email: signupForm.email,
      phone: signupForm.phone || undefined,
      password: signupForm.password || undefined,
      lms_course_id: signupForm.lms_course_id || undefined,
    });
    setSignupForm({ name: '', email: '', phone: '', password: '', lms_course_id: '' });
  };

  return (
    <div className="space-y-6">
      {/* Top 2-column grid: Public Sign-up Rules + Register External Learner */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#22272B]">Public sign-up configuration</h2>
              <p className="text-xs text-[#5D676E]">
                Control how external learners register on the public course catalogue.
              </p>
            </div>
            <Badge variant={settingsForm.allow_public_signup ? 'success' : 'danger'}>
              {settingsForm.allow_public_signup ? 'Sign-up open' : 'Sign-up closed'}
            </Badge>
          </div>

          <div className="space-y-3 text-sm">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settingsForm.allow_public_signup}
                onChange={(e) =>
                  setSettingsForm((prev) => ({ ...prev, allow_public_signup: e.target.checked }))
                }
                className="rounded border-[#D5DBD7] text-[#1E3A5F] focus:ring-[#1E3A5F]"
              />
              <span className="text-[#22272B]">Allow external learners to sign up publicly</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settingsForm.require_phone_on_signup}
                onChange={(e) =>
                  setSettingsForm((prev) => ({ ...prev, require_phone_on_signup: e.target.checked }))
                }
                className="rounded border-[#D5DBD7] text-[#1E3A5F] focus:ring-[#1E3A5F]"
              />
              <span className="text-[#22272B]">Require mobile phone number during sign-up</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settingsForm.auto_issue_certificate_on_completion}
                onChange={(e) =>
                  setSettingsForm((prev) => ({
                    ...prev,
                    auto_issue_certificate_on_completion: e.target.checked,
                  }))
                }
                className="rounded border-[#D5DBD7] text-[#1E3A5F] focus:ring-[#1E3A5F]"
              />
              <span className="text-[#22272B]">
                Automatically issue completion certificate at 100% progress
              </span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-xs font-medium text-[#5D676E] mb-1" htmlFor="oc-min-pw">
                  Minimum password length
                </label>
                <input
                  id="oc-min-pw"
                  type="number"
                  min={6}
                  max={32}
                  value={settingsForm.min_password_length}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({
                      ...prev,
                      min_password_length: Number(e.target.value) || 8,
                    }))
                  }
                  className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#5D676E] mb-1" htmlFor="oc-headline">
                  Public catalogue headline
                </label>
                <input
                  id="oc-headline"
                  type="text"
                  value={settingsForm.catalogue_headline}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, catalogue_headline: e.target.value }))
                  }
                  className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B]"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => onSaveSettings(settingsForm)}
            >
              Save sign-up settings
            </Button>
          </div>
        </section>

        <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#22272B]">Sign up external learner</h2>
            <p className="text-xs text-[#5D676E]">
              Create an external learner account directly and optionally enrol them in a public course.
            </p>
          </div>

          <form onSubmit={handleCreateSignup} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#22272B] mb-1" htmlFor="signup-name">
                Full name *
              </label>
              <input
                id="signup-name"
                type="text"
                required
                value={signupForm.name}
                onChange={(e) => setSignupForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g.Kavya Subramanian"
                className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#22272B] mb-1" htmlFor="signup-email">
                Email address *
              </label>
              <input
                id="signup-email"
                type="email"
                required
                value={signupForm.email}
                onChange={(e) => setSignupForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="learner@example.in"
                className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#22272B] mb-1" htmlFor="signup-phone">
                Mobile phone
              </label>
              <input
                id="signup-phone"
                type="text"
                value={signupForm.phone}
                onChange={(e) => setSignupForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+919820012345"
                className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#22272B] mb-1" htmlFor="signup-pw">
                Password
              </label>
              <input
                id="signup-pw"
                type="password"
                value={signupForm.password}
                onChange={(e) => setSignupForm((p) => ({ ...p, password: e.target.value }))}
                placeholder="Min 8 characters"
                className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#22272B] mb-1" htmlFor="signup-course">
                Optional immediate course enrolment
              </label>
              <select
                id="signup-course"
                value={signupForm.lms_course_id}
                onChange={(e) => setSignupForm((p) => ({ ...p, lms_course_id: e.target.value }))}
                className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B] bg-white"
              >
                <option value="">Do not enrol yet</option>
                {courses.map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.visibility})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 flex justify-end pt-1">
              <Button type="submit" variant="primary" size="sm">
                Register external learner
              </Button>
            </div>
          </form>
        </section>
      </div>

      {/* External Learners Directory Table */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white overflow-hidden">
        <div className="p-4 border-b border-[#D5DBD7] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#F4F6F3]/60">
          <div>
            <h2 className="text-base font-bold text-[#22272B]">
              Registered external learners ({learnersTotal})
            </h2>
            <p className="text-xs text-[#5D676E]">
              External learners who signed up through the public catalogue or bulk CSV import.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={onOpenImportLearners}>
              Import CSV
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={onExportLearners}>
              Export CSV
            </Button>
            <div className="relative">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowCols((v) => !v)}
              >
                Columns
              </Button>
              {showCols && (
                <div className="absolute right-0 mt-1 w-44 rounded border border-[#D5DBD7] bg-white shadow-lg p-2 z-20 space-y-1 text-xs">
                  {Object.keys(cols).map((k) => (
                    <label key={k} className="flex items-center gap-2 px-1 py-0.5 cursor-pointer capitalize">
                      <input
                        type="checkbox"
                        checked={cols[k]}
                        onChange={(e) => setCols((p) => ({ ...p, [k]: e.target.checked }))}
                      />
                      <span>{k}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Filter bar */}
        <div className="p-3 border-b border-[#D5DBD7] grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white">
          <input
            type="search"
            aria-label="Search external learners"
            value={learnerSearch}
            onChange={(e) => onLearnerSearchChange(e.target.value)}
            placeholder="Search by learner name, email, or phone..."
            className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B]"
          />
          <select
            aria-label="Filter learners by enrolment status"
            value={learnerStatusFilter}
            onChange={(e) => onLearnerStatusFilterChange(e.target.value)}
            className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B] bg-white"
          >
            <option value="all">All enrolment states</option>
            <option value="enrolled">Enrolled in 1+ courses</option>
            <option value="completed">Completed 1+ courses</option>
            <option value="unenrolled">Not yet enrolled</option>
          </select>
          <select
            aria-label="Sort external learners"
            value={learnerSort}
            onChange={(e) => onLearnerSortChange(e.target.value)}
            className="rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B] bg-white"
          >
            <option value="newest">Newest sign-ups first</option>
            <option value="name">Name (A–Z)</option>
            <option value="email">Email (A–Z)</option>
            <option value="enrollments_count">Most courses enrolled</option>
          </select>
        </div>

        {learners.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No external learners found"
              description="Register an external learner above, import a learner CSV, or share the public course catalogue link."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px] leading-[18px]">
              <thead>
                <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-[#5D676E] font-semibold">
                  {cols.learner && <th className="py-2.5 px-4">Learner</th>}
                  {cols.phone && <th className="py-2.5 px-4">Phone</th>}
                  {cols.auth && <th className="py-2.5 px-4">Sign-in status</th>}
                  {cols.enrollments && <th className="py-2.5 px-4">Courses</th>}
                  {cols.points && <th className="py-2.5 px-4">Points & progress</th>}
                  {cols.joined && <th className="py-2.5 px-4">Registered</th>}
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {learners.map((lrn: any) => (
                  <tr key={lrn.id} className="hover:bg-[#F4F6F3]/50">
                    {cols.learner && (
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#22272B]">{lrn.name}</div>
                        <div className="text-xs text-[#5D676E]">{lrn.email}</div>
                      </td>
                    )}
                    {cols.phone && <td className="py-3 px-4 text-[#5D676E]">{lrn.phone || '—'}</td>}
                    {cols.auth && (
                      <td className="py-3 px-4">
                        <Badge variant={lrn.has_password ? 'success' : 'attention'}>
                          {lrn.has_password ? 'Password active' : 'Password unset'}
                        </Badge>
                      </td>
                    )}
                    {cols.enrollments && (
                      <td className="py-3 px-4">
                        <span className="font-semibold text-[#22272B]">{lrn.enrollments_count || 0}</span>{' '}
                        <span className="text-xs text-[#5D676E]">
                          ({lrn.completed_count || 0} completed)
                        </span>
                      </td>
                    )}
                    {cols.points && (
                      <td className="py-3 px-4">
                        <span className="font-medium text-[#1E3A5F]">{lrn.total_points || 0} pts</span>
                        <span className="text-xs text-[#5D676E] ml-1">
                          ({lrn.avg_progress_pct || '0'}%)
                        </span>
                      </td>
                    )}
                    {cols.joined && (
                      <td className="py-3 px-4 text-[#5D676E]">{formatDdMmYyyy(lrn.created_at)}</td>
                    )}
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="quiet"
                          size="sm"
                          onClick={() => {
                            setEnrollTarget(lrn);
                            setSelectedCourseId(courses[0]?.id || '');
                          }}
                        >
                          Enrol
                        </Button>
                        <Button
                          type="button"
                          variant="quiet"
                          size="sm"
                          onClick={() =>
                            setEditingLearner({
                              id: lrn.id,
                              name: lrn.name,
                              email: lrn.email,
                              phone: lrn.phone || '',
                            })
                          }
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="quiet"
                          size="sm"
                          onClick={() => {
                            setResetTarget(lrn);
                            setNewPass('');
                          }}
                        >
                          Reset password
                        </Button>
                        <Button
                          type="button"
                          variant="quiet"
                          size="sm"
                          className="text-[#B42318]"
                          onClick={() => setDeleteTarget(lrn)}
                        >
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {learnerTotalPages > 1 && (
          <div className="px-4 py-3 border-t border-[#D5DBD7] flex items-center justify-between text-xs text-[#5D676E]">
            <span>
              Page {learnerPage} of {learnerTotalPages}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={learnerPage <= 1}
                onClick={() => onLearnerPageChange(learnerPage - 1)}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={learnerPage >= learnerTotalPages}
                onClick={() => onLearnerPageChange(learnerPage + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* Edit External Learner SideSheet */}
      <SideSheet
        isOpen={Boolean(editingLearner)}
        onClose={() => setEditingLearner(null)}
        title="Edit external learner"
        subtitle="Update contact information for this external learner account."
      >
        {editingLearner && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveLearner(
                {
                  name: editingLearner.name,
                  email: editingLearner.email,
                  phone: editingLearner.phone || null,
                },
                editingLearner.id
              );
              setEditingLearner(null);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">Full name *</label>
              <input
                type="text"
                required
                value={editingLearner.name}
                onChange={(e) => setEditingLearner((p: any) => ({ ...p, name: e.target.value }))}
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">Email address *</label>
              <input
                type="email"
                required
                value={editingLearner.email}
                onChange={(e) => setEditingLearner((p: any) => ({ ...p, email: e.target.value }))}
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">Phone</label>
              <input
                type="text"
                value={editingLearner.phone}
                onChange={(e) => setEditingLearner((p: any) => ({ ...p, phone: e.target.value }))}
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setEditingLearner(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save learner changes
              </Button>
            </div>
          </form>
        )}
      </SideSheet>

      {/* Reset Learner Password SideSheet */}
      <SideSheet
        isOpen={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Reset external learner password"
        subtitle={resetTarget ? `${resetTarget.name} (${resetTarget.email})` : ''}
      >
        {resetTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onResetLearnerPassword(resetTarget.id, newPass);
              setResetTarget(null);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">
                New password (minimum 8 characters) *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setResetTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Set new password
              </Button>
            </div>
          </form>
        )}
      </SideSheet>

      {/* Enrol Learner in Course SideSheet */}
      <SideSheet
        isOpen={Boolean(enrollTarget)}
        onClose={() => setEnrollTarget(null)}
        title="Enrol external learner in online course"
        subtitle={enrollTarget ? `${enrollTarget.name} (${enrollTarget.email})` : ''}
      >
        {enrollTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!selectedCourseId) return;
              await onQuickEnrollLearner(enrollTarget.id, selectedCourseId);
              setEnrollTarget(null);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">
                Select public or global course *
              </label>
              <select
                required
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
              >
                <option value="">Choose a course...</option>
                {courses.map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.visibility})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setEnrollTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Enrol learner
              </Button>
            </div>
          </form>
        )}
      </SideSheet>

      {/* Delete Learner Confirmation Dialog */}
      <Dialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete external learner account"
        description={
          deleteTarget
            ? `Permanently remove external learner "${deleteTarget.name}" (${deleteTarget.email}) and their external course enrollments?`
            : ''
        }
        confirmLabel="Delete learner"
        variant="danger"
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onDeleteLearner(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}

export function LoginTabPanel({
  onShowCertificateDoc,
}: {
  onShowCertificateDoc: (doc: any) => void;
}) {
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [learnerToken, setLearnerToken] = useState<string | null>(null);
  const [learnerProfile, setLearnerProfile] = useState<any | null>(null);
  const [myEnrollments, setMyEnrollments] = useState<any[]>([]);
  const [catalogue, setCatalogue] = useState<any[]>([]);
  const [activePlayer, setActivePlayer] = useState<any | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadLearnerPortalData = async (token: string) => {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    const [meRes, catRes] = await Promise.all([
      fetch('/api/v1/online-courses/public/me', { headers }),
      fetch('/api/v1/online-courses/public/catalogue', { headers }),
    ]);
    if (meRes.ok) {
      const meJson = await meRes.json();
      setLearnerProfile(meJson.learner);
      setMyEnrollments(meJson.enrollments || []);
    }
    if (catRes.ok) {
      const catJson = await catRes.json();
      setCatalogue(catJson.data || []);
    }
  };

  const handleLearnerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthInfo(null);
    setBusy(true);
    try {
      const res = await fetch('/api/v1/online-courses/public/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.detail || json.message || 'External learner sign-in failed');
      }
      setLearnerToken(json.token);
      setLearnerProfile(json.learner);
      setAuthInfo(`Signed in as external learner ${json.learner.name}`);
      await loadLearnerPortalData(json.token);
    } catch (err: any) {
      setAuthError(err.message || 'Invalid credentials');
    } finally {
      setBusy(false);
    }
  };

  const handleLearnerLogout = async () => {
    await fetch('/api/v1/online-courses/public/logout', { method: 'POST' }).catch(() => null);
    setLearnerToken(null);
    setLearnerProfile(null);
    setMyEnrollments([]);
    setActivePlayer(null);
    setAuthInfo('Signed out of external learner session.');
  };

  const handleSelfEnroll = async (slug: string) => {
    if (!learnerToken) return;
    setAuthError(null);
    try {
      const res = await fetch(`/api/v1/online-courses/public/courses/${slug}/enroll`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${learnerToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.detail || json.message || 'Could not enrol');
      setAuthInfo(`Enrolled in "${json.course?.title || slug}"`);
      await loadLearnerPortalData(learnerToken);
    } catch (err: any) {
      setAuthError(err.message);
    }
  };

  const handleOpenCoursePlayer = async (slug: string) => {
    if (!learnerToken) return;
    setAuthError(null);
    const res = await fetch(`/api/v1/online-courses/public/courses/${slug}/learn`, {
      headers: { Authorization: `Bearer ${learnerToken}` },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setAuthError(json.detail || json.message || 'Unable to load course player');
      return;
    }
    setActivePlayer(json);
  };

  const handleCompleteLessonOrCourse = async (enrollmentId: string, contentId?: string) => {
    if (!learnerToken) return;
    const res = await fetch(`/api/v1/online-courses/public/enrollments/${enrollmentId}/progress`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${learnerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(contentId ? { content_id: contentId } : { mark_completed: true }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setAuthError(json.detail || json.message || 'Progress update failed');
      return;
    }
    setAuthInfo(`Updated course progress to ${json.enrollment?.progress_pct}%`);
    await loadLearnerPortalData(learnerToken);
    if (activePlayer?.course?.public_slug) {
      await handleOpenCoursePlayer(activePlayer.course.public_slug);
    }
  };

  const handleDownloadCertificate = async (enrollmentId: string) => {
    if (!learnerToken) return;
    const res = await fetch(`/api/v1/online-courses/public/enrollments/${enrollmentId}/certificate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${learnerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setAuthError(json.detail || json.message || 'Certificate generation failed');
      return;
    }
    onShowCertificateDoc(json);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* External Learner Log-in Form */}
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#22272B]">External learner log in</h2>
              <p className="text-xs text-[#5D676E]">
                Sign in with an external learner account to verify portal access, self-enrolment, and certificates.
              </p>
            </div>
            <Badge variant={learnerProfile ? 'success' : 'neutral'}>
              {learnerProfile ? 'Authenticated' : 'Signed out'}
            </Badge>
          </div>

          {authError && (
            <div role="alert" className="rounded border border-[#F7BCB6] bg-[#FCE9E7] p-3 text-xs text-[#B42318]">
              {authError}
            </div>
          )}
          {authInfo && (
            <div className="rounded border border-[#B7DFC9] bg-[#E5F3EB] p-3 text-xs text-[#1F7A4D]">
              {authInfo}
            </div>
          )}

          {!learnerProfile ? (
            <form onSubmit={handleLearnerLogin} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#22272B] mb-1" htmlFor="ext-login-email">
                  Learner email *
                </label>
                <input
                  id="ext-login-email"
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="rohan.learner@demo-auto.example.in"
                  className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#22272B] mb-1" htmlFor="ext-login-password">
                  Password *
                </label>
                <input
                  id="ext-login-password"
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter learner password"
                  className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B]"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <a
                  href="/public/online-courses"
                  className="text-xs font-medium text-[#1E3A5F] hover:underline"
                >
                  Open standalone public portal →
                </a>
                <Button type="submit" variant="primary" size="sm" loading={busy}>
                  Log in as learner
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-3 text-sm">
              <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3">
                <div className="font-bold text-[#22272B]">{learnerProfile.name}</div>
                <div className="text-xs text-[#5D676E]">{learnerProfile.email}</div>
                {learnerProfile.phone && (
                  <div className="text-xs text-[#5D676E] mt-0.5">{learnerProfile.phone}</div>
                )}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#5D676E]">
                  Enrolled courses: <strong>{myEnrollments.length}</strong>
                </span>
                <Button type="button" variant="secondary" size="sm" onClick={handleLearnerLogout}>
                  Sign out learner
                </Button>
              </div>
            </div>
          )}
        </section>

        {/* Active Learner Enrolled Courses & Catalogue */}
        <section className="lg:col-span-2 rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#22272B]">
                Learner enrolled courses & open catalogue
              </h2>
              <p className="text-xs text-[#5D676E]">
                Enrol in published courses, complete sequenced lessons, and download completion certificates.
              </p>
            </div>
          </div>

          {!learnerProfile ? (
            <EmptyState
              title="Sign in as an external learner"
              description="Enter a registered external learner email and password on the left to inspect their enrolled courses, progress, and certificates."
            />
          ) : (
            <div className="space-y-5">
              {/* My Enrollments */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5D676E]">
                  My enrolled courses ({myEnrollments.length})
                </h3>
                {myEnrollments.length === 0 ? (
                  <p className="text-xs text-[#5D676E]">
                    Not enrolled in any public courses yet. Pick a course from the open catalogue below.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {myEnrollments.map((enr: any) => {
                      const done = Number(enr.progress_pct) >= 100 || Boolean(enr.completed_at);
                      return (
                        <div
                          key={enr.enrollment_id}
                          className="rounded border border-[#D5DBD7] p-3 bg-[#F4F6F3]/40 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-semibold text-sm text-[#22272B]">{enr.course_title}</div>
                            <Badge variant={done ? 'success' : 'info'}>{enr.progress_pct}%</Badge>
                          </div>
                          <div className="text-xs text-[#5D676E]">
                            Instructor: {enr.instructor_name} • {enr.points} pts
                          </div>
                          <div className="flex flex-wrap gap-2 pt-1">
                            {enr.public_slug && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => handleOpenCoursePlayer(enr.public_slug)}
                              >
                                Open lessons
                              </Button>
                            )}
                            {!done && (
                              <Button
                                type="button"
                                variant="quiet"
                                size="sm"
                                onClick={() => handleCompleteLessonOrCourse(enr.enrollment_id)}
                              >
                                Complete course
                              </Button>
                            )}
                            {done && (
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={() => handleDownloadCertificate(enr.enrollment_id)}
                              >
                                Certificate PDF
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Open Catalogue */}
              <div className="space-y-2 pt-2 border-t border-[#D5DBD7]">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5D676E]">
                  Available public courses ({catalogue.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {catalogue.map((c: any) => (
                    <div key={c.id} className="rounded border border-[#D5DBD7] p-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-sm text-[#22272B]">{c.title}</div>
                        <Badge variant={c.visibility === 'global' ? 'attention' : 'info'}>
                          {c.visibility}
                        </Badge>
                      </div>
                      <p className="text-xs text-[#5D676E] line-clamp-2">{c.description}</p>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-xs text-[#5D676E]">
                          {c.units_count || 0} units • {c.lessons_count || 0} lessons
                        </span>
                        {c.is_enrolled ? (
                          <Badge variant="success">Enrolled</Badge>
                        ) : c.self_enrol ? (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => handleSelfEnroll(c.public_slug)}
                          >
                            Enrol in course
                          </Button>
                        ) : (
                          <Badge variant="neutral">Coordinator invite</Badge>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Interactive Course Player Drawer */}
      <SideSheet
        isOpen={Boolean(activePlayer)}
        onClose={() => setActivePlayer(null)}
        title={activePlayer?.course?.title || 'Course lessons'}
        subtitle={activePlayer ? `Watermark: ${activePlayer.watermark}` : ''}
      >
        {activePlayer && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded bg-[#F4F6F3] p-3 border border-[#D5DBD7] text-xs">
              <span>
                Progress: <strong>{activePlayer.enrollment?.progress_pct}%</strong> (
                {activePlayer.enrollment?.points} pts)
              </span>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => handleCompleteLessonOrCourse(activePlayer.enrollment.id)}
              >
                Mark all completed
              </Button>
            </div>
            {(activePlayer.modules || []).map((mod: any) => (
              <div key={mod.id} className="rounded border border-[#D5DBD7] p-3 space-y-2">
                <div className="font-semibold text-sm text-[#22272B]">
                  Unit {mod.seq}: {mod.title}
                </div>
                <div className="space-y-1.5">
                  {(mod.lessons || []).map((les: any) => (
                    <div
                      key={les.id}
                      className="flex items-center justify-between gap-2 text-xs p-2 rounded bg-[#F4F6F3]/60"
                    >
                      <div>
                        <span className="font-medium text-[#22272B]">{les.title}</span>
                        <span className="text-[#5D676E] ml-1.5 uppercase">({les.kind})</span>
                      </div>
                      {les.is_completed ? (
                        <Badge variant="success">Completed</Badge>
                      ) : (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={les.is_locked}
                          onClick={() => handleCompleteLessonOrCourse(activePlayer.enrollment.id, les.id)}
                        >
                          {les.is_locked ? 'Locked' : 'Complete lesson'}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </SideSheet>
    </div>
  );
}
