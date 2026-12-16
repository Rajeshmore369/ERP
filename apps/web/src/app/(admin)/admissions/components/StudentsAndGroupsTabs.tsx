'use client';

import React, { useState } from 'react';
import { Button, Badge, SideSheet, Dialog } from '@campus-erp/ui';

export interface StudentsAndGroupsProps {
  activeSubTab: 'students' | 'groups' | 'intake';
  options: any;
  studentsData: { data: any[]; total: number; displayFormat?: string };
  studentFilters: Record<string, string>;
  setStudentFilters: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  groupsData: { parentGroups: any[]; batches: any[]; semesterGroups: any[] };
  subgroups: any[];
  intakeList: any[];
  customFields: any[];
  importJobs: any[];
  onRefresh: () => void;
  notify: (msg: string) => void;
  setError: (err: string | null) => void;
}

export function StudentsAndGroupsTabs({
  activeSubTab,
  options,
  studentsData,
  studentFilters,
  setStudentFilters,
  groupsData,
  subgroups,
  intakeList,
  customFields,
  importJobs,
  onRefresh,
  notify,
  setError,
}: StudentsAndGroupsProps) {
  // Registered Students state
  const [registerOpen, setRegisterOpen] = useState(false);
  const [customizeFieldsOpen, setCustomizeFieldsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [prereqInfo, setPrereqInfo] = useState<any | null>(null);
  const [colChooserOpen, setColChooserOpen] = useState(false);
  const [historyStudent, setHistoryStudent] = useState<any | null>(null);
  const [cancelTarget, setCancelTarget] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState('Withdrew admission prior to semester start');

  const [visibleCols, setVisibleCols] = useState({
    grn_no: true,
    prn: true,
    regional_name: true,
    blood_group: true,
    program: true,
    category: true,
    parent_app: true,
    status: true,
  });

  const [studentForm, setStudentForm] = useState({
    first_name: '',
    last_name: '',
    regional_name: '',
    gender: 'female',
    date_of_birth: '2008-06-15',
    email: '',
    phone: '',
    blood_group: 'A+',
    nationality: 'Indian',
    address_line: '',
    district: 'Bengaluru Urban',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560001',
    category: 'general',
    is_differently_abled: false,
    is_lateral_entry: false,
    program_id: '',
    academic_year_id: '',
    section_id: '',
    admission_type_id: '',
    student_type_id: '',
    payment_category_id: '',
    religion_id: '',
    caste_category_id: '',
    guardian_first_name: '',
    guardian_relation: 'Father',
    guardian_phone: '',
    guardian_annual_income: '600000.00',
    disability_cert_ref: '',
  });

  const [newFieldForm, setNewFieldForm] = useState({
    section: 'Academic',
    key: '',
    label: '',
    field_type: 'text',
    is_required: false,
  });

  const [importCsvText, setImportCsvText] = useState('');
  const [importMode, setImportMode] = useState<'insert' | 'update'>('insert');

  // Groups state
  const [selectedGroupStudentIds, setSelectedGroupStudentIds] = useState<string[]>([]);
  const [parentGroupSheetOpen, setParentGroupSheetOpen] = useState(false);
  const [batchSheetOpen, setBatchSheetOpen] = useState(false);
  const [semesterSheetOpen, setSemesterSheetOpen] = useState(false);
  const [subgroupSheetOpen, setSubgroupSheetOpen] = useState(false);
  const [transferSheetOpen, setTransferSheetOpen] = useState(false);
  const [prnSheetOpen, setPrnSheetOpen] = useState(false);
  const [lastPasswordCsv, setLastPasswordCsv] = useState<string | null>(null);

  const [parentGroupForm, setParentGroupForm] = useState({
    department_id: '',
    code: '',
    name: '',
    level: 'ug',
    duration_terms: 8,
    sanctioned_intake: 60,
  });
  const [batchForm, setBatchForm] = useState({ program_id: '', start_year: 2026, end_year: 2030 });
  const [semesterForm, setSemesterForm] = useState({
    batch_id: '',
    term_name: 'Semester 1',
    term_seq: 1,
    section_name: 'Division C',
  });
  const [subgroupForm, setSubgroupForm] = useState({ section_id: '', name: 'Practical Batch P1', kind: 'practical' });
  const [transferForm, setTransferForm] = useState({
    target_section_id: '',
    target_program_id: '',
    target_institution_code: '',
    student_type_id: '',
    reason: 'Academic progression / department transfer',
  });
  const [prnBulkText, setPrnBulkText] = useState('');

  // Year-wise Intake state
  const [intakeSheetOpen, setIntakeSheetOpen] = useState(false);
  const [editingIntakeId, setEditingIntakeId] = useState<string | null>(null);
  const [intakeForm, setIntakeForm] = useState({
    academic_year_id: '',
    program_id: '',
    category_id: '',
    seats: 60,
    allow_override: false,
  });

  const lookupsByList = (code: string) =>
    (options?.lookups || []).filter((l: any) => l.list_code === code && l.is_active !== false);

  const downloadTextFile = (filename: string, content: string, mime = 'text/csv;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  // --- Handlers: Registered Students ---
  const handleRegisterStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/admissions/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: studentForm.first_name,
          last_name: studentForm.last_name || undefined,
          regional_name: studentForm.regional_name || undefined,
          gender: studentForm.gender,
          date_of_birth: studentForm.date_of_birth || undefined,
          email: studentForm.email || undefined,
          phone: studentForm.phone || undefined,
          blood_group: studentForm.blood_group,
          nationality: studentForm.nationality,
          address_line: studentForm.address_line || undefined,
          district: studentForm.district || undefined,
          city: studentForm.city || undefined,
          state: studentForm.state || undefined,
          domicile_state: studentForm.state || undefined,
          pincode: studentForm.pincode || undefined,
          category: studentForm.category,
          is_differently_abled: studentForm.is_differently_abled,
          is_lateral_entry: studentForm.is_lateral_entry,
          program_id: studentForm.program_id || options?.programs?.[0]?.id,
          academic_year_id: studentForm.academic_year_id || options?.academicYears?.[0]?.id,
          section_id: studentForm.section_id || undefined,
          admission_type_id: studentForm.admission_type_id || undefined,
          student_type_id: studentForm.student_type_id || undefined,
          payment_category_id: studentForm.payment_category_id || undefined,
          religion_id: studentForm.religion_id || undefined,
          caste_category_id: studentForm.caste_category_id || undefined,
          custom_fields: studentForm.disability_cert_ref
            ? { disability_certificate_ref: studentForm.disability_cert_ref }
            : undefined,
          guardian: studentForm.guardian_first_name
            ? {
                first_name: studentForm.guardian_first_name,
                relation: studentForm.guardian_relation,
                phone: studentForm.guardian_phone || undefined,
                annual_income: studentForm.guardian_annual_income || undefined,
              }
            : undefined,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Failed to register student');
      notify(`Registered student ${body.student?.admission_no} (GRN: ${body.student?.grn_no})`);
      setRegisterOpen(false);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleOpenStudentHistory = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/admissions/students/${id}`);
      if (res.ok) {
        setHistoryStudent(await res.json());
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleConfirmCancelAdmission = async () => {
    if (!cancelTarget) return;
    try {
      const res = await fetch(`/api/v1/admissions/students/${cancelTarget.id}/cancel-admission`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: cancelReason }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Failed to cancel admission');
      notify(
        `Cancelled admission for ${cancelTarget.display_name}${
          body.resequence_applied ? ` (${body.resequenced_students} roll numbers re-sequenced)` : ''
        }`
      );
      setCancelTarget(null);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleExportStudents = async () => {
    const qs = new URLSearchParams(studentFilters);
    const res = await fetch(`/api/v1/admissions/students/export?${qs.toString()}`);
    if (res.ok) {
      const data = await res.json();
      downloadTextFile('registered_students_export.csv', data.csv);
      notify(`Exported ${data.total} student records`);
    }
  };

  const handleLoadPrerequisites = async () => {
    const res = await fetch('/api/v1/admissions/students/import/prerequisites');
    if (res.ok) setPrereqInfo(await res.json());
  };

  const handleRunImport = async () => {
    try {
      const res = await fetch('/api/v1/admissions/students/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          csvContent: importCsvText,
          mode: importMode,
          program_id: options?.programs?.[0]?.id ? String(options.programs[0].id) : undefined,
          academic_year_id: options?.academicYears?.[0]?.id ? String(options.academicYears[0].id) : undefined,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Import failed');
      notify(`Import job #${body.job_id}: ${body.ok_rows} succeeded, ${body.error_rows} errors`);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAddCustomField = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/admissions/students/custom-fields', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newFieldForm),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Failed to add custom field');
      notify(`Added registration field "${body.label}"`);
      setNewFieldForm({ section: 'Academic', key: '', label: '', field_type: 'text', is_required: false });
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleMoveCustomField = async (index: number, delta: number) => {
    const next = [...customFields];
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= next.length) return;
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    await fetch('/api/v1/admissions/students/custom-fields/reorder', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderedIds: next.map((f: any) => String(f.id)) }),
    });
    onRefresh();
  };

  // --- Handlers: Groups ---
  const toggleSelectGroupStudent = (id: string) => {
    setSelectedGroupStudentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleGroupBulkAction = async (endpoint: string, extraBody: Record<string, any> = {}, label: string) => {
    if (selectedGroupStudentIds.length === 0) {
      setError('Select at least one student from the group table first.');
      return;
    }
    try {
      const res = await fetch(`/api/v1/admissions/groups/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_ids: selectedGroupStudentIds, ...extraBody }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || `${label} failed`);
      if (body.password_csv) {
        setLastPasswordCsv(body.password_csv);
      }
      notify(`${label} completed for ${selectedGroupStudentIds.length} student(s)`);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleToggleSemesterActive = async (secId: string, currentActive: boolean) => {
    const res = await fetch(`/api/v1/admissions/groups/semesters/${secId}/active`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: !currentActive }),
    });
    if (res.ok) {
      notify(`Semester group marked ${!currentActive ? 'Active' : 'Inactive'}`);
      onRefresh();
    }
  };

  const handleSaveIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const url = editingIntakeId
        ? `/api/v1/admissions/intake/${editingIntakeId}`
        : '/api/v1/admissions/intake';
      const method = editingIntakeId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          academic_year_id: intakeForm.academic_year_id || String(options?.academicYears?.[0]?.id || ''),
          program_id: intakeForm.program_id || String(options?.programs?.[0]?.id || ''),
          category_id: intakeForm.category_id || undefined,
          seats: Number(intakeForm.seats),
          allow_override: intakeForm.allow_override,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Failed to save intake capacity');
      notify('Saved year-wise intake capacity');
      setIntakeSheetOpen(false);
      setEditingIntakeId(null);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // =========================================================================
  // RENDER: REGISTERED STUDENTS
  // =========================================================================
  if (activeSubTab === 'students') {
    const bloodGroups = lookupsByList('blood_group');
    const nationalities = lookupsByList('nationality');

    return (
      <div className="space-y-4">
        {/* Filter & Action Toolbar */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <input
                type="search"
                aria-label="Multi-identifier student search"
                placeholder="Search Admission No, GRN, PRN, ERP ID, ABC ID, Name, Mobile..."
                value={studentFilters.search || ''}
                onChange={(e) => setStudentFilters((f) => ({ ...f, search: e.target.value }))}
                className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm w-full sm:w-80 focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
              />
              <select
                aria-label="Filter by programme"
                value={studentFilters.program_id || 'all'}
                onChange={(e) => setStudentFilters((f) => ({ ...f, program_id: e.target.value }))}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
              >
                <option value="all">All programmes</option>
                {(options?.programs || []).map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by admission year"
                value={studentFilters.admission_year || 'all'}
                onChange={(e) => setStudentFilters((f) => ({ ...f, admission_year: e.target.value }))}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
              >
                <option value="all">All admission years</option>
                <option value="2026">2026</option>
                <option value="2025">2025</option>
              </select>
              <select
                aria-label="Filter by Parent App status"
                value={studentFilters.parent_app_downloaded || 'all'}
                onChange={(e) => setStudentFilters((f) => ({ ...f, parent_app_downloaded: e.target.value }))}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
              >
                <option value="all">Parent app: All</option>
                <option value="true">Parent app downloaded</option>
                <option value="false">Parent app not installed</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setColChooserOpen((v) => !v)}>
                Customize columns
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setCustomizeFieldsOpen(true)}>
                Customize form fields
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setImportOpen(true);
                  handleLoadPrerequisites();
                }}
              >
                Bulk import CSV / Excel
              </Button>
              <Button variant="secondary" size="sm" onClick={handleExportStudents}>
                Export CSV
              </Button>
              <Button variant="primary" size="sm" onClick={() => setRegisterOpen(true)}>
                Register new student
              </Button>
            </div>
          </div>

          {colChooserOpen && (
            <div className="flex flex-wrap gap-3 pt-2 border-t border-[#D5DBD7] text-xs text-[#22272B]">
              {Object.entries(visibleCols).map(([k, val]) => (
                <label key={k} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={val}
                    onChange={(e) => setVisibleCols((prev) => ({ ...prev, [k]: e.target.checked }))}
                  />
                  <span>{k.replace(/_/g, ' ')}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        {/* Registered Students Table */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-x-auto">
          {studentsData.data.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#5D676E]">
              No registered students match the current filters. Click <strong>Register new student</strong> or{' '}
              <strong>Bulk import CSV / Excel</strong> to add students.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-[13px] leading-[18px]">
              <thead>
                <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E] font-semibold">
                  <th className="py-2.5 px-3">Admission No</th>
                  {visibleCols.grn_no && <th className="py-2.5 px-3">GRN</th>}
                  {visibleCols.prn && <th className="py-2.5 px-3">PRN</th>}
                  <th className="py-2.5 px-3">Student Name</th>
                  {visibleCols.regional_name && <th className="py-2.5 px-3">Regional Name</th>}
                  {visibleCols.blood_group && <th className="py-2.5 px-3">Blood</th>}
                  {visibleCols.program && <th className="py-2.5 px-3">Programme / Group</th>}
                  {visibleCols.category && <th className="py-2.5 px-3">Category</th>}
                  {visibleCols.parent_app && <th className="py-2.5 px-3">Parent App</th>}
                  {visibleCols.status && <th className="py-2.5 px-3">Status</th>}
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {studentsData.data.map((st: any) => (
                  <tr key={st.id} className="hover:bg-[#F4F6F3]/60">
                    <td className="py-2.5 px-3 font-medium text-[#1E3A5F]">{st.admission_no}</td>
                    {visibleCols.grn_no && <td className="py-2.5 px-3">{st.grn_no || '—'}</td>}
                    {visibleCols.prn && <td className="py-2.5 px-3">{st.prn || '—'}</td>}
                    <td className="py-2.5 px-3 font-medium text-[#22272B]">
                      <div>{st.display_name}</div>
                      <div className="text-xs text-[#5D676E]">{st.phone || st.email || ''}</div>
                    </td>
                    {visibleCols.regional_name && <td className="py-2.5 px-3">{st.regional_name || '—'}</td>}
                    {visibleCols.blood_group && <td className="py-2.5 px-3">{st.blood_group || '—'}</td>}
                    {visibleCols.program && (
                      <td className="py-2.5 px-3">
                        <div>{st.program_code || 'Unassigned'}</div>
                        <div className="text-xs text-[#5D676E]">
                          {st.section_name || ''} {st.roll_no ? `(${st.roll_no})` : ''}
                        </div>
                      </td>
                    )}
                    {visibleCols.category && (
                      <td className="py-2.5 px-3">{st.caste_category_label || st.category || 'General'}</td>
                    )}
                    {visibleCols.parent_app && (
                      <td className="py-2.5 px-3">
                        <Badge variant={st.parent_app_downloaded ? 'success' : 'neutral'}>
                          {st.parent_app_downloaded ? 'Installed' : 'Pending'}
                        </Badge>
                      </td>
                    )}
                    {visibleCols.status && (
                      <td className="py-2.5 px-3">
                        <Badge
                          variant={
                            st.status === 'active' ? 'success' : st.status === 'dropped' ? 'danger' : 'attention'
                          }
                        >
                          {st.status}
                        </Badge>
                      </td>
                    )}
                    <td className="py-2.5 px-3 text-right space-x-1.5">
                      <Button variant="quiet" size="sm" onClick={() => handleOpenStudentHistory(st.id)}>
                        View history
                      </Button>
                      {st.status === 'active' && (
                        <Button variant="secondary" size="sm" onClick={() => setCancelTarget(st)}>
                          Cancel admission
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* SideSheet: Register New Student */}
        <SideSheet
          isOpen={registerOpen}
          onClose={() => setRegisterOpen(false)}
          title="Register new student"
          subtitle="Allocates Admission No & GRN from number series and validates year-wise intake"
        >
          <form onSubmit={handleRegisterStudent} className="space-y-3 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5D676E] mb-1">First name *</label>
                <input
                  required
                  maxLength={250}
                  value={studentForm.first_name}
                  onChange={(e) => setStudentForm((p) => ({ ...p, first_name: e.target.value }))}
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5D676E] mb-1">
                  Last name (special chars allowed)
                </label>
                <input
                  maxLength={250}
                  placeholder="e.g. D'Souza-Patil"
                  value={studentForm.last_name}
                  onChange={(e) => setStudentForm((p) => ({ ...p, last_name: e.target.value }))}
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5D676E] mb-1">
                  Name in regional language
                </label>
                <input
                  placeholder="e.g. अनन्या देशमुख / ಅನನ್ಯಾ"
                  value={studentForm.regional_name}
                  onChange={(e) => setStudentForm((p) => ({ ...p, regional_name: e.target.value }))}
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5D676E] mb-1">Blood group</label>
                <select
                  value={studentForm.blood_group}
                  onChange={(e) => setStudentForm((p) => ({ ...p, blood_group: e.target.value }))}
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
                >
                  {(bloodGroups.length > 0
                    ? bloodGroups.map((b: any) => b.label)
                    : ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-']
                  ).map((bg: string) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5D676E] mb-1">Nationality</label>
                <select
                  value={studentForm.nationality}
                  onChange={(e) => setStudentForm((p) => ({ ...p, nationality: e.target.value }))}
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
                >
                  {(nationalities.length > 0
                    ? nationalities.map((n: any) => n.label)
                    : ['Indian', 'Non-Resident Indian (NRI)', 'Overseas Citizen of India (OCI)']
                  ).map((nat: string) => (
                    <option key={nat} value={nat}>
                      {nat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5D676E] mb-1">Programme</label>
                <select
                  value={studentForm.program_id}
                  onChange={(e) => setStudentForm((p) => ({ ...p, program_id: e.target.value }))}
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
                >
                  <option value="">Default primary programme</option>
                  {(options?.programs || []).map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5D676E] mb-1">Email</label>
                <input
                  type="email"
                  value={studentForm.email}
                  onChange={(e) => setStudentForm((p) => ({ ...p, email: e.target.value }))}
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5D676E] mb-1">Mobile phone</label>
                <input
                  value={studentForm.phone}
                  onChange={(e) => setStudentForm((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5D676E] mb-1">
                Permanent address (up to 400 characters)
              </label>
              <textarea
                rows={2}
                maxLength={400}
                value={studentForm.address_line}
                onChange={(e) => setStudentForm((p) => ({ ...p, address_line: e.target.value }))}
                className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                placeholder="District"
                value={studentForm.district}
                onChange={(e) => setStudentForm((p) => ({ ...p, district: e.target.value }))}
                className="border border-[#D5DBD7] rounded px-2 py-1.5"
              />
              <input
                placeholder="City"
                value={studentForm.city}
                onChange={(e) => setStudentForm((p) => ({ ...p, city: e.target.value }))}
                className="border border-[#D5DBD7] rounded px-2 py-1.5"
              />
              <input
                placeholder="State"
                value={studentForm.state}
                onChange={(e) => setStudentForm((p) => ({ ...p, state: e.target.value }))}
                className="border border-[#D5DBD7] rounded px-2 py-1.5"
              />
            </div>

            {/* Conditional Document / Info Collection */}
            <div className="bg-[#F4F6F3] p-3 rounded border border-[#D5DBD7] space-y-2">
              <div className="flex items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={studentForm.is_differently_abled}
                    onChange={(e) =>
                      setStudentForm((p) => ({ ...p, is_differently_abled: e.target.checked }))
                    }
                  />
                  <span>Differently-abled candidate</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={studentForm.is_lateral_entry}
                    onChange={(e) => setStudentForm((p) => ({ ...p, is_lateral_entry: e.target.checked }))}
                  />
                  <span>Lateral entry (Direct 2nd Year)</span>
                </label>
              </div>
              {studentForm.is_differently_abled && (
                <div>
                  <label className="block text-xs font-medium text-[#1E3A5F] mb-1">
                    UDID / Medical Board Disability Certificate No. (Conditional requirement)
                  </label>
                  <input
                    required
                    value={studentForm.disability_cert_ref}
                    onChange={(e) => setStudentForm((p) => ({ ...p, disability_cert_ref: e.target.value }))}
                    className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
                  />
                </div>
              )}
            </div>

            {/* Guardian Details */}
            <div className="border-t border-[#D5DBD7] pt-3 space-y-2">
              <h4 className="font-semibold text-xs text-[#22272B] uppercase">Parent / Guardian details</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  placeholder="Guardian first name"
                  value={studentForm.guardian_first_name}
                  onChange={(e) => setStudentForm((p) => ({ ...p, guardian_first_name: e.target.value }))}
                  className="border border-[#D5DBD7] rounded px-2.5 py-1.5"
                />
                <input
                  placeholder="Guardian mobile"
                  value={studentForm.guardian_phone}
                  onChange={(e) => setStudentForm((p) => ({ ...p, guardian_phone: e.target.value }))}
                  className="border border-[#D5DBD7] rounded px-2.5 py-1.5"
                />
              </div>
            </div>

            <div className="pt-3 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setRegisterOpen(false)}>
                Close
              </Button>
              <Button type="submit" variant="primary">
                Register student
              </Button>
            </div>
          </form>
        </SideSheet>

        {/* SideSheet: Customize Registration Form Fields */}
        <SideSheet
          isOpen={customizeFieldsOpen}
          onClose={() => setCustomizeFieldsOpen(false)}
          title="Customize registration form fields"
          subtitle="Configure and reorder custom student fields; file attachments are customized via Enquiry Form only"
        >
          <div className="space-y-4 text-sm">
            <div className="bg-[#FBF1DA] border border-[#EED7A2] text-[#8C6207] rounded p-3 text-xs">
              Note: As per Admission policy, document file attachment customization is managed exclusively in{' '}
              <strong>Enquiry / Admission Form</strong> designer.
            </div>
            <form onSubmit={handleAddCustomField} className="space-y-2 border border-[#D5DBD7] rounded p-3">
              <div className="font-semibold text-xs text-[#22272B]">Add new registration field</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="Field key (e.g. mother_tongue)"
                  value={newFieldForm.key}
                  onChange={(e) => setNewFieldForm((p) => ({ ...p, key: e.target.value }))}
                  className="border border-[#D5DBD7] rounded px-2 py-1.5"
                />
                <input
                  required
                  placeholder="Display label"
                  value={newFieldForm.label}
                  onChange={(e) => setNewFieldForm((p) => ({ ...p, label: e.target.value }))}
                  className="border border-[#D5DBD7] rounded px-2 py-1.5"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <select
                  value={newFieldForm.field_type}
                  onChange={(e) => setNewFieldForm((p) => ({ ...p, field_type: e.target.value }))}
                  className="border border-[#D5DBD7] rounded px-2 py-1.5 bg-white"
                >
                  <option value="text">Text</option>
                  <option value="select">Dropdown</option>
                  <option value="date">Date</option>
                  <option value="number">Number</option>
                </select>
                <Button type="submit" size="sm" variant="primary">
                  Add field
                </Button>
              </div>
            </form>

            <div className="space-y-2">
              <div className="font-semibold text-xs text-[#5D676E]">Configured fields (Reorder)</div>
              {customFields.map((cf: any, idx: number) => (
                <div
                  key={cf.id}
                  className="flex items-center justify-between border border-[#D5DBD7] rounded px-3 py-2 bg-white"
                >
                  <div>
                    <div className="font-medium text-[#22272B]">{cf.label}</div>
                    <div className="text-xs text-[#5D676E]">
                      {cf.key} • {cf.field_type}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="quiet" size="sm" onClick={() => handleMoveCustomField(idx, -1)}>
                      ↑
                    </Button>
                    <Button variant="quiet" size="sm" onClick={() => handleMoveCustomField(idx, 1)}>
                      ↓
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </SideSheet>

        {/* SideSheet: Bulk Import CSV / Excel */}
        <SideSheet
          isOpen={importOpen}
          onClose={() => setImportOpen(false)}
          title="Bulk student registration & Excel/CSV import"
          subtitle="Supports 400-char addresses, special characters in last names, and prerequisite City/State checks"
        >
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2">
              <a
                href="/api/v1/admissions/students/import/template"
                className="inline-flex items-center px-3 py-1.5 rounded border border-[#D5DBD7] text-xs font-medium text-[#1E3A5F] bg-white hover:bg-[#F4F6F3]"
              >
                Download CSV template
              </a>
              <select
                value={importMode}
                onChange={(e) => setImportMode(e.target.value as 'insert' | 'update')}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="insert">Mode: Register new students</option>
                <option value="update">Mode: Bulk update existing students (by admission_no)</option>
              </select>
            </div>

            {prereqInfo && (
              <div className="bg-[#E6ECF3] text-[#1E3A5F] rounded p-3 text-xs space-y-1">
                <div className="font-semibold">CSV / Excel prerequisite details (City, State & limits):</div>
                <div>• Max Name: {prereqInfo.max_name_length} chars | Max Address: {prereqInfo.max_address_length} chars</div>
                <div>• Blood Groups: {(prereqInfo.supported_blood_groups || []).join(', ')}</div>
                <div>• Sample States & Cities: Karnataka (Bengaluru, Mysuru), Maharashtra (Mumbai, Pune)</div>
              </div>
            )}

            <textarea
              rows={6}
              placeholder="Paste CSV or Excel tab-separated rows including header row..."
              value={importCsvText}
              onChange={(e) => setImportCsvText(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded p-2.5 font-mono text-xs"
            />
            <Button variant="primary" size="sm" onClick={handleRunImport}>
              Run student import
            </Button>

            {importJobs.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-[#D5DBD7]">
                <div className="font-semibold text-xs text-[#5D676E]">Recent import jobs</div>
                {importJobs.slice(0, 5).map((j: any) => (
                  <div key={j.id} className="flex items-center justify-between text-xs border border-[#D5DBD7] rounded p-2">
                    <span>
                      Job #{j.id} ({j.mode}): {j.ok_rows}/{j.total_rows} ok, {j.error_rows} errors
                    </span>
                    {j.error_rows > 0 && (
                      <a
                        href={`/api/v1/admissions/imports/${j.id}/errors`}
                        className="text-[#B42318] underline font-medium"
                      >
                        Download error CSV
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </SideSheet>

        {/* SideSheet: Overall Student History */}
        <SideSheet
          isOpen={Boolean(historyStudent)}
          onClose={() => setHistoryStudent(null)}
          title={historyStudent ? `${historyStudent.first_name} — Overall history` : 'Student history'}
          subtitle={historyStudent?.admission_no || ''}
        >
          {historyStudent && (
            <div className="space-y-4 text-sm">
              <div className="bg-[#F4F6F3] rounded p-3 text-xs space-y-1">
                <div><strong>GRN:</strong> {historyStudent.grn_no || '—'} | <strong>PRN:</strong> {historyStudent.prn || '—'}</div>
                <div><strong>Status:</strong> {historyStudent.status} | <strong>Admitted:</strong> {historyStudent.admitted_on_ist || '—'}</div>
              </div>
              <div>
                <h4 className="font-semibold text-xs text-[#5D676E] uppercase mb-2">Status & Transfer History</h4>
                {(historyStudent.status_history || []).length === 0 ? (
                  <p className="text-xs text-[#5D676E]">No status changes recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {historyStudent.status_history.map((h: any) => (
                      <div key={h.id} className="border border-[#D5DBD7] rounded p-2.5 text-xs">
                        <div className="font-semibold text-[#22272B]">{h.change_kind}</div>
                        <div className="text-[#5D676E]">{h.reason || '—'}</div>
                        <div className="text-[11px] text-[#5D676E] mt-1">{h.changed_at_ist}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </SideSheet>

        {/* Confirmation Dialog: Cancel Admission */}
        <Dialog
          isOpen={Boolean(cancelTarget)}
          onClose={() => setCancelTarget(null)}
          title="Cancel student admission"
          description={`Cancel admission for ${cancelTarget?.display_name || ''} (${cancelTarget?.admission_no || ''})? This records student_status_history and re-sequences roll numbers if enabled in Settings.`}
          confirmLabel="Cancel admission"
          variant="danger"
          onConfirm={handleConfirmCancelAdmission}
        />
      </div>
    );
  }

  // =========================================================================
  // RENDER: GROUPS
  // =========================================================================
  if (activeSubTab === 'groups') {
    return (
      <div className="space-y-5">
        {/* Structure Summary & Actions */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-[#22272B]">Academic groups, batches, semesters & practical subgroups</h3>
            <p className="text-xs text-[#5D676E]">
              {groupsData.parentGroups.length} parent groups • {groupsData.batches.length} batches •{' '}
              {groupsData.semesterGroups.length} semester groups • {subgroups.length} subgroups
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setParentGroupSheetOpen(true)}>
              Add parent group
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setBatchSheetOpen(true)}>
              Add batch
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setSemesterSheetOpen(true)}>
              Add semester group
            </Button>
            <Button variant="primary" size="sm" onClick={() => setSubgroupSheetOpen(true)}>
              Add subgroup
            </Button>
          </div>
        </div>

        {/* Semester / Program Groups Table */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E] font-semibold">
                <th className="py-2.5 px-3">Parent Group (Programme)</th>
                <th className="py-2.5 px-3">Batch</th>
                <th className="py-2.5 px-3">Semester</th>
                <th className="py-2.5 px-3">Division / Group</th>
                <th className="py-2.5 px-3">Students</th>
                <th className="py-2.5 px-3">Subgroups</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {groupsData.semesterGroups.map((sg: any) => (
                <tr key={sg.id}>
                  <td className="py-2.5 px-3 font-medium text-[#22272B]">
                    {sg.program_code} — {sg.program_name}
                  </td>
                  <td className="py-2.5 px-3">
                    {sg.start_year}–{sg.end_year}
                  </td>
                  <td className="py-2.5 px-3">{sg.term_name}</td>
                  <td className="py-2.5 px-3 font-medium text-[#1E3A5F]">{sg.section_name}</td>
                  <td className="py-2.5 px-3">{sg.student_count}</td>
                  <td className="py-2.5 px-3">{sg.subgroup_count}</td>
                  <td className="py-2.5 px-3">
                    <Badge variant={sg.is_active ? 'success' : 'neutral'}>
                      {sg.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <Button
                      variant="quiet"
                      size="sm"
                      onClick={() => handleToggleSemesterActive(String(sg.id), Boolean(sg.is_active))}
                    >
                      {sg.is_active ? 'Inactivate group' : 'Mark as active'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Bulk Operations on Students Assigned to Group */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-bold text-sm text-[#22272B]">
                Students assigned to group ({selectedGroupStudentIds.length} selected)
              </h4>
              <p className="text-xs text-[#5D676E]">
                Send credentials, transfer across programmes/institutes, update PRNs, migrate to alumni, or remove from group.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleGroupBulkAction('send-student-credentials', {}, 'Send student login details')}
              >
                Send student logins
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleGroupBulkAction('send-parent-credentials', {}, 'Send parent login details')}
              >
                Send parent logins
              </Button>
              {lastPasswordCsv && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => downloadTextFile('portal_passwords.csv', lastPasswordCsv)}
                >
                  Download password CSV
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={() => setTransferSheetOpen(true)}>
                Transfer / Promote / Type
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setPrnSheetOpen(true)}>
                Bulk update PRN
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleGroupBulkAction('migrate-alumni', {}, 'Migrate to alumni')}
              >
                Migrate to alumni
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => handleGroupBulkAction('remove-students', {}, 'Remove from group')}
              >
                Remove from group
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E] font-semibold">
                  <th className="py-2 px-3 w-8">
                    <input
                      type="checkbox"
                      aria-label="Select all students in group"
                      checked={
                        studentsData.data.length > 0 &&
                        selectedGroupStudentIds.length === studentsData.data.length
                      }
                      onChange={(e) =>
                        setSelectedGroupStudentIds(
                          e.target.checked ? studentsData.data.map((s: any) => s.id) : []
                        )
                      }
                    />
                  </th>
                  <th className="py-2 px-3">Roll / Serial</th>
                  <th className="py-2 px-3">Admission No</th>
                  <th className="py-2 px-3">Student Name</th>
                  <th className="py-2 px-3">PRN</th>
                  <th className="py-2 px-3">Group</th>
                  <th className="py-2 px-3">Fee Assigned</th>
                  <th className="py-2 px-3">Parent App</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {studentsData.data.map((st: any) => (
                  <tr key={st.id}>
                    <td className="py-2 px-3">
                      <input
                        type="checkbox"
                        checked={selectedGroupStudentIds.includes(st.id)}
                        onChange={() => toggleSelectGroupStudent(st.id)}
                      />
                    </td>
                    <td className="py-2 px-3">
                      {st.roll_no || '—'} (#{st.serial_no ?? '—'})
                    </td>
                    <td className="py-2 px-3 font-medium text-[#1E3A5F]">{st.admission_no}</td>
                    <td className="py-2 px-3">{st.display_name}</td>
                    <td className="py-2 px-3">{st.prn || '—'}</td>
                    <td className="py-2 px-3">{st.section_name || 'Unassigned'}</td>
                    <td className="py-2 px-3">
                      <Badge variant={st.has_fee_structure ? 'info' : 'neutral'}>
                        {st.has_fee_structure ? 'Fee assigned' : 'None'}
                      </Badge>
                    </td>
                    <td className="py-2 px-3">
                      <Badge variant={st.parent_app_downloaded ? 'success' : 'neutral'}>
                        {st.parent_app_downloaded ? 'Downloaded' : 'Not installed'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* SideSheets for Group Creation & Transfers */}
        <SideSheet
          isOpen={parentGroupSheetOpen}
          onClose={() => setParentGroupSheetOpen(false)}
          title="Add parent group (Programme)"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch('/api/v1/admissions/groups/parent-groups', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  ...parentGroupForm,
                  department_id: parentGroupForm.department_id || String(options?.departments?.[0]?.id || ''),
                }),
              });
              if (res.ok) {
                notify('Added parent group');
                setParentGroupSheetOpen(false);
                onRefresh();
              }
            }}
            className="space-y-3 text-sm"
          >
            <input
              required
              placeholder="Programme code (e.g. BTECH-AI)"
              value={parentGroupForm.code}
              onChange={(e) => setParentGroupForm((p) => ({ ...p, code: e.target.value }))}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
            />
            <input
              required
              placeholder="Programme title"
              value={parentGroupForm.name}
              onChange={(e) => setParentGroupForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
            />
            <Button type="submit" variant="primary">
              Save parent group
            </Button>
          </form>
        </SideSheet>

        <SideSheet isOpen={batchSheetOpen} onClose={() => setBatchSheetOpen(false)} title="Add batch">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch('/api/v1/admissions/groups/batches', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  ...batchForm,
                  program_id: batchForm.program_id || String(options?.programs?.[0]?.id || ''),
                }),
              });
              if (res.ok) {
                notify('Saved academic batch');
                setBatchSheetOpen(false);
                onRefresh();
              }
            }}
            className="space-y-3 text-sm"
          >
            <input
              type="number"
              value={batchForm.start_year}
              onChange={(e) => setBatchForm((p) => ({ ...p, start_year: Number(e.target.value) }))}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
            />
            <input
              type="number"
              value={batchForm.end_year}
              onChange={(e) => setBatchForm((p) => ({ ...p, end_year: Number(e.target.value) }))}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
            />
            <Button type="submit" variant="primary">
              Save batch
            </Button>
          </form>
        </SideSheet>

        <SideSheet
          isOpen={semesterSheetOpen}
          onClose={() => setSemesterSheetOpen(false)}
          title="Add semester group"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch('/api/v1/admissions/groups/semesters', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  ...semesterForm,
                  batch_id: semesterForm.batch_id || String(options?.batches?.[0]?.id || ''),
                }),
              });
              if (res.ok) {
                notify('Created semester division group');
                setSemesterSheetOpen(false);
                onRefresh();
              }
            }}
            className="space-y-3 text-sm"
          >
            <input
              required
              placeholder="Semester name (e.g. Semester 2)"
              value={semesterForm.term_name}
              onChange={(e) => setSemesterForm((p) => ({ ...p, term_name: e.target.value }))}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
            />
            <input
              required
              placeholder="Division / Group name (e.g. Division C)"
              value={semesterForm.section_name}
              onChange={(e) => setSemesterForm((p) => ({ ...p, section_name: e.target.value }))}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
            />
            <Button type="submit" variant="primary">
              Create semester group
            </Button>
          </form>
        </SideSheet>

        <SideSheet isOpen={subgroupSheetOpen} onClose={() => setSubgroupSheetOpen(false)} title="Add subgroup">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch('/api/v1/admissions/subgroups', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  ...subgroupForm,
                  section_id: subgroupForm.section_id || String(options?.sections?.[0]?.id || ''),
                }),
              });
              if (res.ok) {
                const sg = await res.json();
                if (selectedGroupStudentIds.length > 0) {
                  await fetch(`/api/v1/admissions/subgroups/${sg.id}/members`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ student_ids: selectedGroupStudentIds }),
                  });
                }
                notify('Created practical subgroup');
                setSubgroupSheetOpen(false);
                onRefresh();
              }
            }}
            className="space-y-3 text-sm"
          >
            <input
              required
              placeholder="Subgroup name (e.g. Practical Batch P1)"
              value={subgroupForm.name}
              onChange={(e) => setSubgroupForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
            />
            <Button type="submit" variant="primary">
              Save subgroup
            </Button>
          </form>
        </SideSheet>

        <SideSheet
          isOpen={transferSheetOpen}
          onClose={() => setTransferSheetOpen(false)}
          title="Group promotion, programme transfer & student type update"
        >
          <div className="space-y-3 text-sm">
            <select
              value={transferForm.target_section_id}
              onChange={(e) => setTransferForm((p) => ({ ...p, target_section_id: e.target.value }))}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
            >
              <option value="">Target semester group (optional)</option>
              {(options?.sections || []).map((s: any) => (
                <option key={s.id} value={s.id}>
                  {s.program_code} — {s.term_name} — {s.name}
                </option>
              ))}
            </select>
            <select
              value={transferForm.target_program_id}
              onChange={(e) => setTransferForm((p) => ({ ...p, target_program_id: e.target.value }))}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
            >
              <option value="">Target programme for transfer (optional)</option>
              {(options?.programs || []).map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
            <input
              placeholder="Sister institute code for inter-institute migration (optional)"
              value={transferForm.target_institution_code}
              onChange={(e) => setTransferForm((p) => ({ ...p, target_institution_code: e.target.value }))}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
            />
            <Button
              variant="primary"
              onClick={() => {
                handleGroupBulkAction('transfer-or-promote', transferForm, 'Group/programme transfer');
                setTransferSheetOpen(false);
              }}
            >
              Apply transfer / promotion
            </Button>
          </div>
        </SideSheet>

        <SideSheet
          isOpen={prnSheetOpen}
          onClose={() => setPrnSheetOpen(false)}
          title="Bulk PRN / University Number update"
        >
          <div className="space-y-3 text-sm">
            <p className="text-xs text-[#5D676E]">Enter one line per student: <code>student_id,PRN_NUMBER</code></p>
            <textarea
              rows={5}
              value={prnBulkText}
              onChange={(e) => setPrnBulkText(e.target.value)}
              placeholder="1,UNI2026PRN0001"
              className="w-full border border-[#D5DBD7] rounded p-2 font-mono text-xs"
            />
            <Button
              variant="primary"
              onClick={async () => {
                const updates = prnBulkText
                  .split(/\r?\n/)
                  .map((l) => l.trim())
                  .filter(Boolean)
                  .map((line) => {
                    const [student_id, prn] = line.split(',');
                    return { student_id: student_id.trim(), prn: (prn || '').trim() };
                  });
                const res = await fetch('/api/v1/admissions/groups/update-prn', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ updates }),
                });
                if (res.ok) {
                  notify('Updated PRN numbers');
                  setPrnSheetOpen(false);
                  onRefresh();
                }
              }}
            >
              Update PRN numbers
            </Button>
          </div>
        </SideSheet>
      </div>
    );
  }

  // =========================================================================
  // RENDER: YEAR-WISE INTAKE
  // =========================================================================
  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-bold text-[#22272B]">Year-wise intake seat limits & override policy</h3>
          <p className="text-xs text-[#5D676E]">
            Blocks admissions past sanctioned seat limits unless override is enabled and the officer holds override permission.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              const res = await fetch('/api/v1/admissions/intake/export');
              if (res.ok) {
                const d = await res.json();
                downloadTextFile('year_wise_intake.csv', d.csv);
              }
            }}
          >
            Export intake CSV
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditingIntakeId(null);
              setIntakeSheetOpen(true);
            }}
          >
            Add year-wise intake
          </Button>
        </div>
      </div>

      <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-x-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E] font-semibold">
              <th className="py-2.5 px-3">Academic Year</th>
              <th className="py-2.5 px-3">Programme</th>
              <th className="py-2.5 px-3">Category Quota</th>
              <th className="py-2.5 px-3">Sanctioned Seats</th>
              <th className="py-2.5 px-3">Admitted</th>
              <th className="py-2.5 px-3">Remaining</th>
              <th className="py-2.5 px-3">Fill %</th>
              <th className="py-2.5 px-3">Override Allowed</th>
              <th className="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D5DBD7]">
            {intakeList.map((ic: any) => (
              <tr key={ic.id}>
                <td className="py-2.5 px-3 font-medium">{ic.academic_year_label}</td>
                <td className="py-2.5 px-3">
                  {ic.program_code} — {ic.program_name}
                </td>
                <td className="py-2.5 px-3">{ic.category_label || 'Overall Programme Intake'}</td>
                <td className="py-2.5 px-3 font-semibold">{ic.seats}</td>
                <td className="py-2.5 px-3">{ic.admitted_count}</td>
                <td className="py-2.5 px-3">{ic.remaining_seats}</td>
                <td className="py-2.5 px-3">{ic.fill_pct}%</td>
                <td className="py-2.5 px-3">
                  <Badge variant={ic.allow_override ? 'attention' : 'neutral'}>
                    {ic.allow_override ? 'Override permitted' : 'Strict block'}
                  </Badge>
                </td>
                <td className="py-2.5 px-3 text-right">
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={() => {
                      setEditingIntakeId(String(ic.id));
                      setIntakeForm({
                        academic_year_id: String(ic.academic_year_id),
                        program_id: String(ic.program_id),
                        category_id: ic.category_id ? String(ic.category_id) : '',
                        seats: Number(ic.seats),
                        allow_override: Boolean(ic.allow_override),
                      });
                      setIntakeSheetOpen(true);
                    }}
                  >
                    Edit intake
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SideSheet
        isOpen={intakeSheetOpen}
        onClose={() => setIntakeSheetOpen(false)}
        title={editingIntakeId ? 'Edit year-wise intake' : 'Add year-wise intake'}
      >
        <form onSubmit={handleSaveIntake} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium text-[#5D676E] mb-1">Academic year</label>
            <select
              value={intakeForm.academic_year_id}
              onChange={(e) => setIntakeForm((p) => ({ ...p, academic_year_id: e.target.value }))}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
            >
              {(options?.academicYears || []).map((ay: any) => (
                <option key={ay.id} value={ay.id}>
                  {ay.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5D676E] mb-1">Programme</label>
            <select
              value={intakeForm.program_id}
              onChange={(e) => setIntakeForm((p) => ({ ...p, program_id: e.target.value }))}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
            >
              {(options?.programs || []).map((pr: any) => (
                <option key={pr.id} value={pr.id}>
                  {pr.code} — {pr.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5D676E] mb-1">Category quota (optional)</label>
            <select
              value={intakeForm.category_id}
              onChange={(e) => setIntakeForm((p) => ({ ...p, category_id: e.target.value }))}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
            >
              <option value="">Overall Programme Intake</option>
              {lookupsByList('caste_category').map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5D676E] mb-1">Seats *</label>
            <input
              type="number"
              min={0}
              required
              value={intakeForm.seats}
              onChange={(e) => setIntakeForm((p) => ({ ...p, seats: Number(e.target.value) }))}
              className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={intakeForm.allow_override}
              onChange={(e) => setIntakeForm((p) => ({ ...p, allow_override: e.target.checked }))}
            />
            <span>Allow override when user has override permission</span>
          </label>
          <div className="pt-2">
            <Button type="submit" variant="primary">
              Save intake limit
            </Button>
          </div>
        </form>
      </SideSheet>
    </div>
  );
}
