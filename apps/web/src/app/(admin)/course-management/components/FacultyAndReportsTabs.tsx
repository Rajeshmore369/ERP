'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Button, Badge } from '@campus-erp/ui';

interface FacultyImportTabProps {
  offerings: any[];
  lookups: any;
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  downloadCsv: (url: string, filename: string) => Promise<void>;
  onRefreshParent: () => Promise<void>;
}

export function FacultyAssignmentAndImportTab({
  offerings,
  lookups,
  apiAction,
  downloadCsv,
  onRefreshParent,
}: FacultyImportTabProps) {
  const [assignments, setAssignments] = useState<any[]>([]);
  const [kindFilter, setKindFilter] = useState('all');
  const [facultySearch, setFacultySearch] = useState('');

  // Assign faculty form
  const [selOfferingId, setSelOfferingId] = useState('');
  const [selEmployeeId, setSelEmployeeId] = useState('');
  const [selRole, setSelRole] = useState<'primary' | 'co_teacher' | 'lab'>('primary');
  const [fromDate, setFromDate] = useState('');

  // Bulk Faculty Import (Academic Planning V2 & V3)
  const [importCsv, setImportCsv] = useState('');
  const [importResult, setImportResult] = useState<any>(null);

  // Skills & Custom Course Types quick management
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState('technical');
  const [newCourseTypeCode, setNewCourseTypeCode] = useState('');
  const [newCourseTypeLabel, setNewCourseTypeLabel] = useState('');

  useEffect(() => {
    if (!selOfferingId && offerings[0]?.id) {
      setSelOfferingId(offerings[0].id);
      setSelRole(offerings[0].course_kind === 'practical' ? 'lab' : 'primary');
    }
  }, [offerings, selOfferingId]);

  const loadAssignments = useCallback(async () => {
    const qs = new URLSearchParams();
    if (kindFilter !== 'all') qs.set('course_kind', kindFilter);
    if (facultySearch.trim()) qs.set('search', facultySearch.trim());
    const res = await fetch(`/api/v1/course-management/offering-faculty?${qs.toString()}`, {
      credentials: 'include',
    });
    if (res.ok) {
      const json = await res.json();
      setAssignments(json.data || []);
    }
  }, [kindFilter, facultySearch]);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  const handleAssignFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selOfferingId || !selEmployeeId) return;
    await apiAction(
      '/api/v1/course-management/offering-faculty',
      'POST',
      {
        offering_id: selOfferingId,
        employee_id: selEmployeeId,
        role: selRole,
        from_date: fromDate || undefined,
      },
      'Assigned faculty to subject / course.'
    );
    await loadAssignments();
    await onRefreshParent();
  };

  const handleRemoveAssignment = async (offeringId: string, employeeId: string, fDate: string) => {
    await apiAction(
      `/api/v1/course-management/offering-faculty/${offeringId}/${employeeId}/${fDate}`,
      'DELETE',
      undefined,
      'Removed faculty assignment.'
    );
    await loadAssignments();
    await onRefreshParent();
  };

  const handleBulkFacultyImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importCsv.trim()) return;
    const res = await apiAction(
      '/api/v1/course-management/offering-faculty/import',
      'POST',
      { csv: importCsv, mode: 'upsert' },
      'Processed bulk faculty subject assignment import.'
    );
    setImportResult(res);
    await loadAssignments();
    await onRefreshParent();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportCsv(reader.result);
      }
    };
    reader.readAsText(f);
  };

  const downloadErrorCsv = () => {
    if (!importResult?.error_csv) return;
    const blob = new Blob([importResult.error_csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bulk_faculty_import_errors_${importResult.import_job_id || 'report'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSkillName.trim()) return;
    await apiAction(
      '/api/v1/course-management/skills',
      'POST',
      { name: newSkillName.trim(), category: newSkillCategory },
      `Added skill '${newSkillName.trim()}'.`
    );
    setNewSkillName('');
    await onRefreshParent();
  };

  const handleCreateCustomType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseTypeLabel.trim()) return;
    await apiAction(
      '/api/v1/course-management/custom-course-types',
      'POST',
      { code: newCourseTypeCode.trim() || undefined, label: newCourseTypeLabel.trim() },
      `Added custom course type '${newCourseTypeLabel.trim()}'.`
    );
    setNewCourseTypeCode('');
    setNewCourseTypeLabel('');
    await onRefreshParent();
  };

  const employeesList: any[] = lookups?.employees || [];

  return (
    <div data-testid="courses-faculty-import-panel" className="space-y-6">
      {/* SECTION A: ASSIGN FACULTY TO THEORY & PRACTICAL SUBJECTS */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-b border-[#D5DBD7] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Assign Faculty to Theory &amp; Practical (Regular / Elective) Subjects
            </h2>
            <p className="text-xs text-[#5D676E]">
              Allocate primary instructors, co-teachers, and laboratory faculty across theory and practical course offerings.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              downloadCsv(
                `/api/v1/course-management/offering-faculty/export${kindFilter !== 'all' ? `?course_kind=${kindFilter}` : ''}`,
                'faculty_subject_assignments.csv'
              )
            }
          >
            Export assignments CSV
          </Button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form onSubmit={handleAssignFaculty} className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#22272B]">Assign faculty to subject</h3>
            <div>
              <label htmlFor="fa-offering" className="block text-xs font-medium text-[#5D676E] mb-1">
                Theory / practical subject offering
              </label>
              <select
                id="fa-offering"
                required
                value={selOfferingId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelOfferingId(id);
                  const found = offerings.find((o) => o.id === id);
                  if (found) {
                    setSelRole(found.course_kind === 'practical' ? 'lab' : 'primary');
                  }
                }}
                className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm text-[#22272B]"
              >
                <option value="">Select subject offering</option>
                {offerings.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.course_code} — {o.course_title} ({o.course_kind === 'practical' ? 'Practical' : 'Theory'}{' '}
                    {o.is_elective ? 'Elective' : 'Regular'} · {o.term_name})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="fa-employee" className="block text-xs font-medium text-[#5D676E] mb-1">
                Faculty member
              </label>
              <select
                id="fa-employee"
                required
                value={selEmployeeId}
                onChange={(e) => setSelEmployeeId(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm text-[#22272B]"
              >
                <option value="">Select faculty</option>
                {employeesList.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name} ({emp.employee_code} · {emp.designation})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="fa-role" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Role
                </label>
                <select
                  id="fa-role"
                  value={selRole}
                  onChange={(e) => setSelRole(e.target.value as any)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm text-[#22272B]"
                >
                  <option value="primary">Primary</option>
                  <option value="co_teacher">Co-teacher</option>
                  <option value="lab">Lab faculty</option>
                </select>
              </div>
              <div>
                <label htmlFor="fa-from-date" className="block text-xs font-medium text-[#5D676E] mb-1">
                  From date
                </label>
                <input
                  id="fa-from-date"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm text-[#22272B]"
                />
              </div>
            </div>
            <Button type="submit" variant="primary" size="sm" disabled={!selOfferingId || !selEmployeeId}>
              Assign faculty
            </Button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={facultySearch}
                onChange={(e) => setFacultySearch(e.target.value)}
                placeholder="Search faculty or course code..."
                aria-label="Search faculty assignments"
                className="w-full sm:w-64 rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              />
              <select
                aria-label="Filter assignments by course kind"
                value={kindFilter}
                onChange={(e) => setKindFilter(e.target.value)}
                className="rounded border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm"
              >
                <option value="all">All course kinds</option>
                <option value="theory">Theory (Regular &amp; Elective)</option>
                <option value="practical">Practical (Regular &amp; Elective)</option>
              </select>
            </div>

            <div className="overflow-x-auto rounded border border-[#D5DBD7]">
              <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
                <thead className="bg-[#F4F6F3] text-left font-semibold text-[#22272B]">
                  <tr>
                    <th className="px-3 py-2">Subject / Course</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Faculty</th>
                    <th className="px-3 py-2">Role &amp; Effective Date</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7] bg-white">
                  {assignments.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-[#5D676E]">
                        No faculty assignments match the selected filter.
                      </td>
                    </tr>
                  ) : (
                    assignments.map((a) => (
                      <tr key={`${a.offering_id}-${a.employee_id}-${a.from_date}`}>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-[#22272B]">
                            {a.course_code} — {a.course_title}
                          </div>
                          <div className="text-xs text-[#5D676E]">
                            {a.term_name} {a.section_name ? `· ${a.section_name}` : ''}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant={a.course_kind === 'practical' ? 'attention' : 'info'}>
                            {a.course_kind === 'practical' ? 'Practical' : 'Theory'} (
                            {a.is_elective ? 'Elective' : 'Regular'})
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-[#22272B]">
                          <div className="font-medium">{a.faculty_name}</div>
                          <div className="text-xs text-[#5D676E]">{a.employee_code}</div>
                        </td>
                        <td className="px-3 py-2 text-xs text-[#5D676E]">
                          <span className="font-medium text-[#22272B] uppercase">{a.role}</span> · From{' '}
                          {a.from_date_ist || a.from_date}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveAssignment(a.offering_id, a.employee_id, a.from_date)}
                            className="text-xs font-medium text-[#B42318] hover:underline"
                          >
                            Unassign
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION B: BULK FACULTY IMPORT FOR SUBJECT ASSIGNMENT (ACADEMIC PLANNING V2 & V3) */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-b border-[#D5DBD7] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Bulk Faculty Import for Subject Assignment (Academic Planning V2 &amp; V3)
            </h2>
            <p className="text-xs text-[#5D676E]">
              Upload or paste CSV rows to bulk-assign faculty to theory/practical subjects (V2) and practical lab batches (V3).
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              downloadCsv(
                '/api/v1/course-management/offering-faculty/import/template',
                'bulk_faculty_subject_assignment_v2_v3_template.csv'
              )
            }
          >
            Download V2 &amp; V3 CSV template
          </Button>
        </div>

        <form onSubmit={handleBulkFacultyImport} className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-medium text-[#5D676E]">
              Choose CSV file:
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileUpload}
                className="ml-2 text-xs text-[#22272B]"
              />
            </label>
          </div>
          <textarea
            rows={4}
            value={importCsv}
            onChange={(e) => setImportCsv(e.target.value)}
            placeholder={'course_code,term_name,section_name,employee_code,role,from_date,to_date,batch_name\nCSE-201,Semester 1,Division A,EMP-001,primary,2026-06-01,,'}
            aria-label="Bulk faculty assignment CSV rows"
            className="w-full rounded border border-[#D5DBD7] p-3 font-mono text-xs text-[#22272B]"
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" size="sm" disabled={!importCsv.trim()}>
              Import faculty assignments
            </Button>
            {importResult && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="success">{importResult.ok_rows} imported</Badge>
                {importResult.error_rows > 0 && (
                  <>
                    <Badge variant="danger">{importResult.error_rows} errors</Badge>
                    <button
                      type="button"
                      onClick={downloadErrorCsv}
                      className="font-medium text-[#B42318] underline"
                    >
                      Download error CSV
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </form>
      </section>

      {/* SECTION C: SKILLS & CUSTOM COURSE TYPES */}
      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#22272B]">Employability &amp; Technical Skills Catalog</h3>
          <form onSubmit={handleCreateSkill} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newSkillName}
              onChange={(e) => setNewSkillName(e.target.value)}
              placeholder="New skill name..."
              aria-label="New skill name"
              className="flex-1 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
            />
            <select
              aria-label="New skill category"
              value={newSkillCategory}
              onChange={(e) => setNewSkillCategory(e.target.value)}
              className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
            >
              <option value="technical">Technical</option>
              <option value="employability">Employability</option>
              <option value="soft">Soft skill</option>
            </select>
            <Button type="submit" variant="secondary" size="sm">
              Add skill
            </Button>
          </form>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {(lookups?.skills || []).map((sk: any) => (
              <Badge key={sk.id} variant="neutral">
                {sk.name} {sk.category ? `(${sk.category})` : ''}
              </Badge>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#22272B]">Custom Course Types (Master List)</h3>
          <form onSubmit={handleCreateCustomType} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newCourseTypeCode}
              onChange={(e) => setNewCourseTypeCode(e.target.value)}
              placeholder="Code (e.g. OEC)"
              aria-label="Custom course type code"
              className="w-28 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
            />
            <input
              type="text"
              value={newCourseTypeLabel}
              onChange={(e) => setNewCourseTypeLabel(e.target.value)}
              placeholder="Label (e.g. Open Elective Course)"
              aria-label="Custom course type label"
              className="flex-1 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-sm"
            />
            <Button type="submit" variant="secondary" size="sm">
              Add type
            </Button>
          </form>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {(lookups?.custom_course_types || []).map((ct: any) => (
              <Badge key={ct.id} variant="info">
                {ct.code ? `${ct.code}: ` : ''}
                {ct.label}
              </Badge>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

interface ReportsTabProps {
  lookups: any;
  templates: any[];
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  downloadCsv: (url: string, filename: string) => Promise<void>;
}

export function CourseReportsAndTemplatesTab({
  lookups,
  templates,
  apiAction,
  downloadCsv,
}: ReportsTabProps) {
  const [reportAyId, setReportAyId] = useState('all');
  const [reportDeptId, setReportDeptId] = useState('all');

  const [expReport, setExpReport] = useState<any>(null);
  const [cbcsReport, setCbcsReport] = useState<any>(null);

  // Editable document_template state
  const [tmplId, setTmplId] = useState('');
  const [tmplName, setTmplName] = useState('Official Academic Course Planning, CBCS & Experiential Learning Report');
  const [tmplOrientation, setTmplOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [tmplBody, setTmplBody] = useState(
    '<div><h3>Summary Indicators</h3>{{summary_kpis_html}}<h3>Detailed Academic Breakdown</h3>{{report_table_html}}</div>'
  );
  const [lastPdfInfo, setLastPdfInfo] = useState<any>(null);

  useEffect(() => {
    if (templates?.[0] && !tmplId) {
      setTmplId(templates[0].id);
      setTmplName(templates[0].name);
      if (templates[0].orientation) setTmplOrientation(templates[0].orientation);
      if (templates[0].body_html) setTmplBody(templates[0].body_html);
    }
  }, [templates, tmplId]);

  const loadReports = useCallback(async () => {
    const qs = new URLSearchParams();
    if (reportAyId !== 'all') qs.set('academic_year_id', reportAyId);
    if (reportDeptId !== 'all') qs.set('department_id', reportDeptId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';

    const [r1, r2] = await Promise.all([
      fetch(`/api/v1/course-management/reports/experiential-learning${suffix}`, { credentials: 'include' }),
      fetch(`/api/v1/course-management/reports/cbcs-implementation${suffix}`, { credentials: 'include' }),
    ]);

    if (r1.ok) setExpReport(await r1.json());
    if (r2.ok) setCbcsReport(await r2.json());
  }, [reportAyId, reportDeptId]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handlePrintPdf = async (reportType: 'experiential_learning' | 'cbcs_implementation') => {
    const out = await apiAction(
      '/api/v1/course-management/reports/print',
      'POST',
      {
        report_type: reportType,
        template_id: tmplId || undefined,
        academic_year_id: reportAyId !== 'all' ? reportAyId : undefined,
        department_id: reportDeptId !== 'all' ? reportDeptId : undefined,
      },
      `Generated printable PDF report using '${tmplName}'.`
    );
    setLastPdfInfo(out);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = await apiAction(
      '/api/v1/course-management/templates',
      'POST',
      {
        id: tmplId || undefined,
        name: tmplName,
        orientation: tmplOrientation,
        body_html: tmplBody,
        is_default: true,
      },
      'Saved printable report template.'
    );
    if (saved?.id) setTmplId(saved.id);
  };

  const buildFilterQs = () => {
    const qs = new URLSearchParams();
    if (reportAyId !== 'all') qs.set('academic_year_id', reportAyId);
    if (reportDeptId !== 'all') qs.set('department_id', reportDeptId);
    return qs.toString() ? `?${qs.toString()}` : '';
  };

  return (
    <div data-testid="courses-reports-panel" className="space-y-6">
      {/* Shared Report Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#D5DBD7] bg-white p-4">
        <label className="text-xs font-medium text-[#5D676E]">
          Academic year:
          <select
            value={reportAyId}
            onChange={(e) => setReportAyId(e.target.value)}
            className="ml-2 rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm text-[#22272B]"
          >
            <option value="all">All academic years (multi-year average)</option>
            {(lookups?.academic_years || []).map((ay: any) => (
              <option key={ay.id} value={ay.id}>
                {ay.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-[#5D676E]">
          Department:
          <select
            value={reportDeptId}
            onChange={(e) => setReportDeptId(e.target.value)}
            className="ml-2 rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm text-[#22272B]"
          >
            <option value="all">All departments</option>
            {(lookups?.departments || []).map((d: any) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* REPORT 1: EXPERIENTIAL LEARNING */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-b border-[#D5DBD7] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Average Percentage of Courses that include Experiential Learning through Project work / Field work / Internship Report
            </h2>
            <p className="text-xs text-[#5D676E]">
              NAAC / IQAC Criterion 1 report measuring experiential-learning tagged theory and practical courses across academic years.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                downloadCsv(
                  `/api/v1/course-management/reports/experiential-learning/export${buildFilterQs()}`,
                  'experiential_learning_courses_report.csv'
                )
              }
            >
              Export CSV
            </Button>
            <Button variant="primary" size="sm" onClick={() => handlePrintPdf('experiential_learning')}>
              Print PDF
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3.5">
            <div className="text-xs text-[#5D676E]">Average percentage across years</div>
            <div className="mt-1 text-2xl font-bold text-[#1F7A4D]">
              {expReport?.summary?.average_percentage ?? '0.00'}%
            </div>
          </div>
          <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3.5">
            <div className="text-xs text-[#5D676E]">Experiential learning courses</div>
            <div className="mt-1 text-2xl font-bold text-[#22272B]">
              {expReport?.summary?.experiential_courses_count ?? 0}
            </div>
          </div>
          <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3.5">
            <div className="text-xs text-[#5D676E]">Total distinct active courses</div>
            <div className="mt-1 text-2xl font-bold text-[#22272B]">
              {expReport?.summary?.total_distinct_courses ?? 0}
            </div>
          </div>
        </div>

        {Array.isArray(expReport?.year_wise) && expReport.year_wise.length > 0 && (
          <div className="overflow-x-auto rounded border border-[#D5DBD7]">
            <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-left font-semibold text-[#22272B]">
                <tr>
                  <th className="px-3 py-2">Academic Year</th>
                  <th className="px-3 py-2">Experiential Courses</th>
                  <th className="px-3 py-2">Total Offered Courses</th>
                  <th className="px-3 py-2">Percentage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7] bg-white">
                {expReport.year_wise.map((yr: any) => (
                  <tr key={yr.academic_year_id}>
                    <td className="px-3 py-2 font-medium text-[#22272B]">{yr.academic_year_label}</td>
                    <td className="px-3 py-2">{yr.experiential_courses}</td>
                    <td className="px-3 py-2">{yr.total_courses}</td>
                    <td className="px-3 py-2 font-semibold text-[#1F7A4D]">{yr.percentage}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="overflow-x-auto rounded border border-[#D5DBD7]">
          <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
            <thead className="bg-[#F4F6F3] text-left font-semibold text-[#22272B]">
              <tr>
                <th className="px-3 py-2">Code &amp; Title</th>
                <th className="px-3 py-2">Department / Programmes</th>
                <th className="px-3 py-2">Kind &amp; Credits</th>
                <th className="px-3 py-2">Experiential Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7] bg-white">
              {(expReport?.courses || []).map((c: any) => (
                <tr key={c.id}>
                  <td className="px-3 py-2 font-medium text-[#22272B]">
                    {c.code} — {c.title}
                  </td>
                  <td className="px-3 py-2 text-[#5D676E]">
                    {c.department_code} {c.programme_codes ? `(${c.programme_codes})` : ''}
                  </td>
                  <td className="px-3 py-2">
                    {c.course_kind} · {c.credits} cr
                  </td>
                  <td className="px-3 py-2">
                    {c.is_experiential ? (
                      <Badge variant="success">Experiential learning</Badge>
                    ) : (
                      <Badge variant="neutral">Standard</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* REPORT 2: CBCS / ELECTIVE COURSE SYSTEM IMPLEMENTATION */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-b border-[#D5DBD7] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Percentage of Programmes in which Choice Based Credit System(CBCS) / Elective Course System Implemented Report
            </h2>
            <p className="text-xs text-[#5D676E]">
              Evaluates active programmes for credit-bearing curriculum structures, elective courses, and CBCS elective baskets.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                downloadCsv(
                  `/api/v1/course-management/reports/cbcs-implementation/export${buildFilterQs()}`,
                  'cbcs_programmes_implementation_report.csv'
                )
              }
            >
              Export CSV
            </Button>
            <Button variant="primary" size="sm" onClick={() => handlePrintPdf('cbcs_implementation')}>
              Print PDF
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3.5">
            <div className="text-xs text-[#5D676E]">CBCS implementation percentage</div>
            <div className="mt-1 text-2xl font-bold text-[#1E3A5F]">
              {cbcsReport?.summary?.cbcs_percentage ?? '0.00'}%
            </div>
          </div>
          <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3.5">
            <div className="text-xs text-[#5D676E]">Programmes with CBCS / electives</div>
            <div className="mt-1 text-2xl font-bold text-[#1F7A4D]">
              {cbcsReport?.summary?.cbcs_implemented_programmes ?? 0}
            </div>
          </div>
          <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3.5">
            <div className="text-xs text-[#5D676E]">Total active programmes</div>
            <div className="mt-1 text-2xl font-bold text-[#22272B]">
              {cbcsReport?.summary?.total_programmes ?? 0}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded border border-[#D5DBD7]">
          <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
            <thead className="bg-[#F4F6F3] text-left font-semibold text-[#22272B]">
              <tr>
                <th className="px-3 py-2">Programme</th>
                <th className="px-3 py-2">Department</th>
                <th className="px-3 py-2">Courses &amp; Credits</th>
                <th className="px-3 py-2">Elective Courses / Baskets</th>
                <th className="px-3 py-2">Elective Enrolments</th>
                <th className="px-3 py-2">CBCS Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7] bg-white">
              {(cbcsReport?.programmes || []).map((p: any) => (
                <tr key={p.program_id}>
                  <td className="px-3 py-2 font-medium text-[#22272B]">
                    {p.program_code} — {p.program_name}
                  </td>
                  <td className="px-3 py-2 text-[#5D676E]">{p.department_code}</td>
                  <td className="px-3 py-2">
                    {p.curriculum_courses_count} courses · {p.total_curriculum_credits} cr
                  </td>
                  <td className="px-3 py-2">
                    {p.elective_courses_count} electives · {p.elective_groups_count} baskets
                  </td>
                  <td className="px-3 py-2">{p.elective_registrations_count} students</td>
                  <td className="px-3 py-2">
                    {p.cbcs_implemented ? (
                      <Badge variant="success">CBCS implemented</Badge>
                    ) : (
                      <Badge variant="attention">Not yet configured</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 3: EDITABLE DOCUMENT_TEMPLATE FOR REPORT PRINTING */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#22272B]">
              Editable Printable Report Design (`document_template`)
            </h3>
            <p className="text-xs text-[#5D676E]">
              Customise the college print layout used when exporting CBCS and Experiential Learning PDF dossiers.
            </p>
          </div>
          {lastPdfInfo && (
            <Badge variant="success">
              PDF Job #{lastPdfInfo.export_job_id} ready ({lastPdfInfo.orientation})
            </Badge>
          )}
        </div>
        <form onSubmit={handleSaveTemplate} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="md:col-span-2">
              <label htmlFor="cm-tmpl-name" className="block text-xs font-medium text-[#5D676E] mb-1">
                Template name
              </label>
              <input
                id="cm-tmpl-name"
                type="text"
                value={tmplName}
                onChange={(e) => setTmplName(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cm-tmpl-orient" className="block text-xs font-medium text-[#5D676E] mb-1">
                Page orientation
              </label>
              <select
                id="cm-tmpl-orient"
                value={tmplOrientation}
                onChange={(e) => setTmplOrientation(e.target.value as any)}
                className="w-full rounded border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm"
              >
                <option value="portrait">Portrait (A4)</option>
                <option value="landscape">Landscape (A4)</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="cm-tmpl-body" className="block text-xs font-medium text-[#5D676E] mb-1">
              HTML template body (supports {'{{institute_name}}'}, {'{{report_title}}'}, {'{{summary_kpis_html}}'},{' '}
              {'{{report_table_html}}'})
            </label>
            <textarea
              id="cm-tmpl-body"
              rows={3}
              value={tmplBody}
              onChange={(e) => setTmplBody(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] p-2.5 font-mono text-xs"
            />
          </div>
          <Button type="submit" variant="secondary" size="sm">
            Save report template
          </Button>
        </form>
      </section>
    </div>
  );
}
