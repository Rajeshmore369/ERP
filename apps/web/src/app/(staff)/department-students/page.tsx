'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, Dialog } from '@campus-erp/ui';

type DeptTab = 'students' | 'subgroups' | 'communications';

export default function DepartmentStudentsStaffPage() {
  const [activeTab, setActiveTab] = useState<DeptTab>('students');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Department cards & filter options
  const [deptCards, setDeptCards] = useState<any[]>([]);
  const [filterOpts, setFilterOpts] = useState<any>({
    departments: [],
    programs: [],
    sections: [],
    subgroups: [],
    customFields: [],
  });

  // Filters & Student List
  const [filters, setFilters] = useState({
    search: '',
    department_id: 'all',
    program_id: 'all',
    section_id: 'all',
    subgroup_id: 'all',
    status: 'all',
  });
  const [students, setStudents] = useState<any[]>([]);
  const [totalStudents, setTotalStudents] = useState(0);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);

  // Program-wise Customize Columns
  const [programColumns, setProgramColumns] = useState<string[]>([
    'photo',
    'admission_no',
    'roll_no',
    'full_name',
    'program_name',
    'section_name',
    'subgroups',
    'latest_cgpa',
    'status',
  ]);
  const [availableColumns, setAvailableColumns] = useState<Array<{ key: string; label: string }>>([]);
  const [progColsSheetOpen, setProgColsSheetOpen] = useState(false);

  // Subgroups / Practical Batches
  const [subgroups, setSubgroups] = useState<any[]>([]);
  const [subgroupSheetOpen, setSubgroupSheetOpen] = useState(false);
  const [editingSubgroupId, setEditingSubgroupId] = useState<string | null>(null);
  const [subgroupForm, setSubgroupForm] = useState({
    section_id: '',
    name: '',
    kind: 'practical',
    is_active: true,
    student_ids: [] as string[],
  });
  const [deleteSubgroupId, setDeleteSubgroupId] = useState<string | null>(null);

  // Department Communication History
  const [communications, setCommunications] = useState<any[]>([]);

  // Student Profile (with Assessment Results), Edit Student, Enlarged Photo
  const [profileDrawer, setProfileDrawer] = useState<any | null>(null);
  const [enlargedPhoto, setEnlargedPhoto] = useState<any | null>(null);
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [editStudentForm, setEditStudentForm] = useState<any>({
    id: '',
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    roll_no: '',
    erp_id: '',
    prn: '',
    abc_id: '',
    category: 'general',
    status: 'active',
    section_id: '',
  });

  // Import CSV Modal
  const [importSheetOpen, setImportSheetOpen] = useState(false);
  const [importCsv, setImportCsv] = useState(
    'admission_no,first_name,last_name,email,phone,gender,date_of_birth,roll_no,erp_id,prn,abc_id,category,status,section_name,guardian_name,guardian_relation,guardian_email,guardian_phone\nADM-2026-951,Ananya,Deshpande,ananya.deshpande@student.edu,+91 9845112233,female,2006-08-19,R-251,ERP-951,PRN-951,ABC951000111222,general,active,Division A,Vivek Deshpande,father,vivek.deshpande@parent.edu,+91 9845112234'
  );
  const [importResult, setImportResult] = useState<any | null>(null);

  // Compose Mail SideSheet
  const [mailSheetOpen, setMailSheetOpen] = useState(false);
  const [mailForm, setMailForm] = useState({
    recipient_type: 'student' as 'student' | 'parent' | 'both',
    subject: 'Academic Progress & Practical Batch Update',
    body: 'Please review the updated practical batch schedule and mid-semester assessment marks on Campus ERP.',
  });

  // PDF Report Preview SideSheet
  const [pdfPreview, setPdfPreview] = useState<any | null>(null);

  const flash = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: '1', limit: '50' });
      for (const [k, v] of Object.entries(filters)) {
        if (v && v !== 'all') qs.set(k, v);
      }

      const sgQs = new URLSearchParams();
      if (filters.department_id !== 'all') sgQs.set('department_id', filters.department_id);
      if (filters.program_id !== 'all') sgQs.set('program_id', filters.program_id);
      if (filters.section_id !== 'all') sgQs.set('section_id', filters.section_id);

      const commQs = new URLSearchParams({ limit: '40' });
      if (filters.department_id !== 'all') commQs.set('department_id', filters.department_id);
      if (filters.section_id !== 'all') commQs.set('section_id', filters.section_id);

      const colQs =
        filters.program_id !== 'all' ? `?program_id=${encodeURIComponent(filters.program_id)}` : '';

      const [deptRes, foRes, colRes, stRes, sgRes, commRes] = await Promise.all([
        fetch('/api/v1/student-details/departments'),
        fetch('/api/v1/student-details/filter-options'),
        fetch(`/api/v1/student-details/column-preferences${colQs}`),
        fetch(`/api/v1/student-details/students?${qs.toString()}`),
        fetch(`/api/v1/student-details/subgroups?${sgQs.toString()}`),
        fetch(`/api/v1/student-details/communications?${commQs.toString()}`),
      ]);

      if (deptRes.ok) {
        const db = await deptRes.json();
        setDeptCards(db.departments || []);
      }
      if (foRes.ok) setFilterOpts(await foRes.json());
      if (colRes.ok) {
        const cb = await colRes.json();
        if (Array.isArray(cb.columns) && cb.columns.length > 0) setProgramColumns(cb.columns);
        if (Array.isArray(cb.availableColumns)) setAvailableColumns(cb.availableColumns);
      }
      if (stRes.ok) {
        const sb = await stRes.json();
        setStudents(sb.data || []);
        setTotalStudents(sb.total || 0);
        setError(null);
      }
      if (sgRes.ok) {
        const sgb = await sgRes.json();
        setSubgroups(sgb.data || []);
      }
      if (commRes.ok) {
        const cmb = await commRes.json();
        setCommunications(cmb.data || []);
      }
    } catch (err: any) {
      setError(err?.message || 'Network error loading Department Student Details');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const targetIdsOrAllVisible = () =>
    selectedStudentIds.length > 0 ? selectedStudentIds : students.map((s) => String(s.id));

  const handleSendLoginDetails = async (kind: 'student' | 'parent') => {
    const ids = targetIdsOrAllVisible();
    if (ids.length === 0) {
      setError('Select at least one student first');
      return;
    }
    const endpoint =
      kind === 'student'
        ? '/api/v1/student-details/students/send-login-details'
        : '/api/v1/student-details/students/send-parent-login-details';

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student_ids: ids }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body?.message || 'Failed to send login details');
      return;
    }
    flash(
      `Sent ${kind} login activation emails: ${body.sentCount} sent, ${body.skippedCount || 0} skipped`
    );
    await loadAll();
  };

  const handleSendMail = async (e: React.FormEvent) => {
    e.preventDefault();
    const ids = targetIdsOrAllVisible();
    const res = await fetch('/api/v1/student-details/students/send-mail', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_ids: ids,
        recipient_type: mailForm.recipient_type,
        subject: mailForm.subject,
        body: mailForm.body,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body?.message || 'Failed to dispatch email');
      return;
    }
    setMailSheetOpen(false);
    flash(`Dispatched ${body.sentCount} email(s) to ${mailForm.recipient_type} recipient(s)`);
    await loadAll();
  };

  const handleGenerateProfileReport = async (singleStudentId?: string) => {
    const payload = singleStudentId
      ? { student_id: singleStudentId }
      : {
          student_ids: selectedStudentIds.length > 0 ? selectedStudentIds : undefined,
          filters,
        };
    const res = await fetch('/api/v1/student-details/reports/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body?.message || 'Failed to generate student profile report');
      return;
    }
    setPdfPreview({ ...body, title: 'Student profile details report' });
    flash(`Generated Student Profile Report PDF (${body.studentCount} student(s), Job #${body.jobId})`);
  };

  const handleGenerateProgressReport = async (studentId: string) => {
    const res = await fetch('/api/v1/student-details/reports/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student_id: studentId }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body?.message || 'Failed to generate academic progress report');
      return;
    }
    setPdfPreview({ ...body, title: `Academic progress report — ${body.studentName}` });
    flash(`Generated Academic Progress Report PDF for ${body.studentName} (Job #${body.jobId})`);
  };

  const handleExportStudents = async () => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) {
      if (v && v !== 'all') qs.set(k, v);
    }
    const res = await fetch(`/api/v1/student-details/students/export?${qs.toString()}`);
    if (res.ok) {
      const body = await res.json();
      const blob = new Blob([body.csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'department_student_details.csv';
      a.click();
      URL.revokeObjectURL(url);
      flash(`Exported ${body.rowCount} student record(s) matching active filters`);
    }
  };

  const handleSaveProgramColumns = async () => {
    const res = await fetch('/api/v1/student-details/column-preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        program_id: filters.program_id !== 'all' ? filters.program_id : undefined,
        columns: programColumns,
      }),
    });
    if (res.ok) {
      setProgColsSheetOpen(false);
      flash(
        filters.program_id !== 'all'
          ? 'Saved program-wise column configuration'
          : 'Saved default department student column configuration'
      );
    }
  };

  const openEditStudent = (st: any) => {
    setEditStudentForm({
      id: String(st.id),
      first_name: st.first_name || '',
      last_name: st.last_name || '',
      email: st.masked_by_compliance ? '' : st.email || '',
      phone: st.masked_by_compliance ? '' : st.phone || '',
      roll_no: st.roll_no || '',
      erp_id: st.erp_id || '',
      prn: st.prn || '',
      abc_id: st.masked_by_compliance ? '' : st.abc_id || '',
      category: st.category || 'general',
      status: st.status || 'active',
      section_id: st.section_id ? String(st.section_id) : '',
    });
    setEditSheetOpen(true);
  };

  const handleUpdateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const { id, ...rest } = editStudentForm;
    const payload: Record<string, any> = { ...rest };
    if (!payload.email) delete payload.email;
    if (!payload.phone) delete payload.phone;
    if (!payload.abc_id) delete payload.abc_id;

    const res = await fetch(`/api/v1/student-details/students/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body?.message || 'Unable to update student details');
      return;
    }
    setEditSheetOpen(false);
    flash(`Updated student profile for ${body.full_name}`);
    await loadAll();
  };

  const openAddSubgroup = () => {
    setEditingSubgroupId(null);
    setSubgroupForm({
      section_id: filterOpts.sections?.[0]?.id ? String(filterOpts.sections[0].id) : '',
      name: '',
      kind: 'practical',
      is_active: true,
      student_ids: [],
    });
    setSubgroupSheetOpen(true);
  };

  const openEditSubgroup = async (sg: any) => {
    const res = await fetch(`/api/v1/student-details/subgroups/${sg.id}`);
    const full = res.ok ? await res.json() : sg;
    setEditingSubgroupId(String(sg.id));
    setSubgroupForm({
      section_id: String(full.section_id),
      name: full.name || '',
      kind: full.kind || 'practical',
      is_active: full.is_active !== false,
      student_ids: (full.members || []).map((m: any) => String(m.student_id)),
    });
    setSubgroupSheetOpen(true);
  };

  const handleSaveSubgroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingSubgroupId
      ? `/api/v1/student-details/subgroups/${editingSubgroupId}`
      : '/api/v1/student-details/subgroups';
    const method = editingSubgroupId ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(subgroupForm),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body?.message || 'Failed to save subgroup');
      return;
    }
    setSubgroupSheetOpen(false);
    flash(editingSubgroupId ? `Updated subgroup ${body.name}` : `Created practical subgroup ${body.name}`);
    await loadAll();
  };

  const handleToggleSubgroupActive = async (sg: any) => {
    const res = await fetch(`/api/v1/student-details/subgroups/${sg.id}/toggle-active`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: !sg.is_active }),
    });
    if (res.ok) {
      flash(`Marked subgroup "${sg.name}" as ${!sg.is_active ? 'active' : 'inactive'}`);
      await loadAll();
    }
  };

  return (
    <div className="space-y-6" data-testid="department-students-page">
      <PageHeader
        title="Department-wise student details"
        purpose="Manage departmental student lists, practical subgroups, CSV imports & exports, student/parent login dispatches, assessment progress reports, and program-wise column layouts."
        breadcrumbs={[{ label: 'Staff Self-Service' }, { label: 'Department-wise student details' }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setImportSheetOpen(true)} data-testid="import-students-btn">
              Import CSV
            </Button>
            <Button variant="secondary" size="sm" onClick={handleExportStudents} data-testid="export-students-btn">
              Export CSV
            </Button>
            <Button variant="primary" size="sm" onClick={() => handleGenerateProfileReport()} data-testid="generate-profile-report-btn">
              Generate report
            </Button>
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

      {/* Department-wise Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3" data-testid="department-cards-grid">
        {deptCards.map((d) => {
          const isSelected = String(filters.department_id) === String(d.department_id);
          return (
            <button
              key={d.department_id}
              type="button"
              onClick={() =>
                setFilters({
                  ...filters,
                  department_id: isSelected ? 'all' : String(d.department_id),
                })
              }
              className={`p-4 rounded-md border text-left transition-colors ${
                isSelected
                  ? 'bg-[#23362F] text-white border-[#23362F]'
                  : 'bg-white text-[#22272B] border-[#D5DBD7] hover:border-[#1E3A5F]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase opacity-80">{d.department_code}</span>
                <Badge variant={isSelected ? 'attention' : 'info'}>{d.student_count} students</Badge>
              </div>
              <div className="font-bold text-sm mt-1">{d.department_name}</div>
              <div className={`text-xs mt-1.5 ${isSelected ? 'text-[#9DB3A7]' : 'text-[#5D676E]'}`}>
                {d.program_count} program(s) · {d.section_count} section(s) · {d.active_subgroup_count} active subgroup(s)
              </div>
            </button>
          );
        })}
      </section>

      {/* Tabs: Students List, Subgroups / Practical Batches, Communication History */}
      <div role="tablist" aria-label="Department student views" className="flex flex-wrap gap-2 border-b border-[#D5DBD7] pb-2">
        <button
          role="tab"
          aria-selected={activeTab === 'students'}
          onClick={() => setActiveTab('students')}
          className={`px-4 py-2 rounded-t text-sm font-medium ${
            activeTab === 'students' ? 'bg-[#23362F] text-white' : 'bg-white text-[#5D676E] border border-[#D5DBD7]'
          }`}
        >
          Student details (list view) ({totalStudents})
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'subgroups'}
          onClick={() => setActiveTab('subgroups')}
          className={`px-4 py-2 rounded-t text-sm font-medium ${
            activeTab === 'subgroups' ? 'bg-[#23362F] text-white' : 'bg-white text-[#5D676E] border border-[#D5DBD7]'
          }`}
        >
          Subgroup / practical batch details ({subgroups.length})
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'communications'}
          onClick={() => setActiveTab('communications')}
          className={`px-4 py-2 rounded-t text-sm font-medium ${
            activeTab === 'communications'
              ? 'bg-[#23362F] text-white'
              : 'bg-white text-[#5D676E] border border-[#D5DBD7]'
          }`}
        >
          Communication history ({communications.length})
        </button>
      </div>

      {activeTab === 'students' && (
        <section className="space-y-4" data-testid="dept-students-list-section">
          {/* Filters + Program-wise Customize Columns + Bulk Communication Toolbar */}
          <div className="p-4 bg-white rounded-md border border-[#D5DBD7] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-sm">
              <input
                type="search"
                aria-label="Search department students"
                placeholder="Search student, roll, PRN..."
                value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
              />
              <select
                aria-label="Select program"
                value={filters.program_id}
                onChange={(e) => setFilters({ ...filters, program_id: e.target.value })}
                className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="all">All programs</option>
                {(filterOpts.programs || []).map((pr: any) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.code} — {pr.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Select section"
                value={filters.section_id}
                onChange={(e) => setFilters({ ...filters, section_id: e.target.value })}
                className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="all">All sections</option>
                {(filterOpts.sections || []).map((sec: any) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.program_code} — {sec.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Select subgroup"
                value={filters.subgroup_id}
                onChange={(e) => setFilters({ ...filters, subgroup_id: e.target.value })}
                className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="all">All practical batches</option>
                {(filterOpts.subgroups || []).map((sg: any) => (
                  <option key={sg.id} value={sg.id}>
                    {sg.name}
                  </option>
                ))}
              </select>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setProgColsSheetOpen(true)}
                data-testid="program-customize-columns-btn"
              >
                Customize columns (program-wise)
              </Button>
            </div>

            {/* Bulk Login & Mail Action Bar */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#D5DBD7]">
              <span className="text-xs text-[#5D676E] mr-1">
                {selectedStudentIds.length > 0
                  ? `${selectedStudentIds.length} student(s) selected:`
                  : 'Actions for visible students:'}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleSendLoginDetails('student')}
                data-testid="send-student-login-btn"
              >
                Send student login details
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleSendLoginDetails('parent')}
                data-testid="send-parent-login-btn"
              >
                Send parent login details
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setMailForm({ ...mailForm, recipient_type: 'student' });
                  setMailSheetOpen(true);
                }}
                data-testid="send-mail-student-btn"
              >
                Send mail to student
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setMailForm({ ...mailForm, recipient_type: 'parent' });
                  setMailSheetOpen(true);
                }}
                data-testid="send-mail-parents-btn"
              >
                Send mail to parents
              </Button>
            </div>
          </div>

          {/* Student List Table */}
          <div className="bg-white rounded-md border border-[#D5DBD7] overflow-x-auto">
            {loading ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">Loading department student list...</div>
            ) : students.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">No students found for selected department/program filters.</div>
            ) : (
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E]">
                    <th className="p-3 w-10">
                      <input
                        type="checkbox"
                        aria-label="Select all students"
                        checked={students.length > 0 && selectedStudentIds.length === students.length}
                        onChange={() =>
                          setSelectedStudentIds(
                            selectedStudentIds.length === students.length
                              ? []
                              : students.map((s) => String(s.id))
                          )
                        }
                      />
                    </th>
                    {programColumns.includes('photo') && <th className="p-3 font-semibold">Photo</th>}
                    {programColumns.includes('admission_no') && <th className="p-3 font-semibold">Admission no</th>}
                    {programColumns.includes('roll_no') && <th className="p-3 font-semibold">Roll no</th>}
                    {programColumns.includes('full_name') && <th className="p-3 font-semibold">Student name</th>}
                    {programColumns.includes('program_name') && <th className="p-3 font-semibold">Program</th>}
                    {programColumns.includes('section_name') && <th className="p-3 font-semibold">Section</th>}
                    {programColumns.includes('subgroups') && <th className="p-3 font-semibold">Practical batch</th>}
                    {programColumns.includes('latest_cgpa') && <th className="p-3 font-semibold">Assessment CGPA</th>}
                    {programColumns.includes('status') && <th className="p-3 font-semibold">Status</th>}
                    <th className="p-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {students.map((st) => (
                    <tr key={st.id} className="hover:bg-[#F4F6F3]/60">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${st.full_name}`}
                          checked={selectedStudentIds.includes(String(st.id))}
                          onChange={() =>
                            setSelectedStudentIds((prev) =>
                              prev.includes(String(st.id))
                                ? prev.filter((x) => x !== String(st.id))
                                : [...prev, String(st.id)]
                            )
                          }
                        />
                      </td>
                      {programColumns.includes('photo') && (
                        <td className="p-3">
                          <button
                            type="button"
                            aria-label={`Enlarge photo for ${st.full_name}`}
                            onClick={() =>
                              setEnlargedPhoto({
                                student_id: st.id,
                                full_name: st.full_name,
                                admission_no: st.admission_no,
                                roll_no: st.roll_no,
                                section_name: st.section_name,
                                program_name: st.program_name,
                                enlarged_url: st.photo_preview_url,
                              })
                            }
                            className="h-9 w-9 rounded-full overflow-hidden border border-[#23362F]"
                          >
                            <img src={st.photo_preview_url} alt={st.full_name} className="h-full w-full object-cover" />
                          </button>
                        </td>
                      )}
                      {programColumns.includes('admission_no') && (
                        <td className="p-3 font-mono text-xs">{st.admission_no}</td>
                      )}
                      {programColumns.includes('roll_no') && (
                        <td className="p-3 font-mono text-xs">{st.roll_no || '—'}</td>
                      )}
                      {programColumns.includes('full_name') && (
                        <td className="p-3">
                          <div className="font-semibold text-[#22272B]">{st.full_name}</div>
                          <div className="text-xs text-[#5D676E]">{st.email || ''}</div>
                        </td>
                      )}
                      {programColumns.includes('program_name') && <td className="p-3 text-xs">{st.program_name || '—'}</td>}
                      {programColumns.includes('section_name') && <td className="p-3 text-xs">{st.section_name || '—'}</td>}
                      {programColumns.includes('subgroups') && (
                        <td className="p-3">
                          <div className="flex flex-wrap gap-1">
                            {(st.subgroups || []).map((sg: any) => (
                              <Badge key={sg.id} variant={sg.is_active ? 'info' : 'neutral'}>
                                {sg.name}
                              </Badge>
                            ))}
                          </div>
                        </td>
                      )}
                      {programColumns.includes('latest_cgpa') && (
                        <td className="p-3 font-semibold text-[#1E3A5F]">
                          {st.latest_cgpa ? `${st.latest_cgpa} (SGPA ${st.latest_sgpa || st.latest_cgpa})` : '—'}
                        </td>
                      )}
                      {programColumns.includes('status') && (
                        <td className="p-3">
                          <Badge variant={st.status === 'active' ? 'success' : 'attention'}>{st.status}</Badge>
                        </td>
                      )}
                      <td className="p-3 text-right whitespace-nowrap space-x-1">
                        <Button
                          variant="quiet"
                          size="sm"
                          onClick={async () => {
                            const r = await fetch(`/api/v1/student-details/students/${st.id}`);
                            if (r.ok) setProfileDrawer(await r.json());
                          }}
                        >
                          Profile & results
                        </Button>
                        <Button variant="quiet" size="sm" onClick={() => openEditStudent(st)}>
                          Edit
                        </Button>
                        <Button
                          variant="quiet"
                          size="sm"
                          onClick={() => handleGenerateProgressReport(String(st.id))}
                        >
                          Progress report
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {activeTab === 'subgroups' && (
        <section className="space-y-4" data-testid="dept-subgroups-section">
          <div className="p-4 bg-white rounded-md border border-[#D5DBD7] flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#22272B]">Subgroup & practical batch management</h2>
              <p className="text-xs text-[#5D676E]">
                Create practical, tutorial, or elective sub-batches inside sections, update member lists, and mark batches active or inactive.
              </p>
            </div>
            <Button variant="primary" size="sm" onClick={openAddSubgroup} data-testid="add-subgroup-btn">
              + Add subgroup
            </Button>
          </div>

          <div className="bg-white rounded-md border border-[#D5DBD7] overflow-x-auto">
            {subgroups.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">
                No subgroups configured yet. Click &ldquo;Add subgroup&rdquo; to create your first practical batch.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E]">
                    <th className="p-3 font-semibold">Subgroup / batch name</th>
                    <th className="p-3 font-semibold">Kind</th>
                    <th className="p-3 font-semibold">Section & program</th>
                    <th className="p-3 font-semibold">Members</th>
                    <th className="p-3 font-semibold">Status</th>
                    <th className="p-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {subgroups.map((sg) => (
                    <tr key={sg.id} className="hover:bg-[#F4F6F3]/60">
                      <td className="p-3 font-semibold text-[#22272B]">{sg.name}</td>
                      <td className="p-3 capitalize">{sg.kind}</td>
                      <td className="p-3 text-xs">
                        {sg.section_name} · {sg.program_name}
                      </td>
                      <td className="p-3">
                        <Badge variant="info">{sg.member_count ?? 0} student(s)</Badge>
                      </td>
                      <td className="p-3">
                        <Badge variant={sg.is_active ? 'success' : 'neutral'}>
                          {sg.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="p-3 text-right whitespace-nowrap space-x-1">
                        <Button variant="quiet" size="sm" onClick={() => openEditSubgroup(sg)}>
                          Update subgroup
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => handleToggleSubgroupActive(sg)}>
                          Mark {sg.is_active ? 'inactive' : 'active'}
                        </Button>
                        <Button variant="danger" size="sm" onClick={() => setDeleteSubgroupId(String(sg.id))}>
                          Delete
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {activeTab === 'communications' && (
        <section className="bg-white rounded-md border border-[#D5DBD7] overflow-x-auto" data-testid="dept-comm-history-section">
          {communications.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#5D676E]">
              No emails or login messages recorded for this department yet.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E]">
                  <th className="p-3 font-semibold">Date (IST)</th>
                  <th className="p-3 font-semibold">Recipient</th>
                  <th className="p-3 font-semibold">Student</th>
                  <th className="p-3 font-semibold">Subject</th>
                  <th className="p-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {communications.map((m) => (
                  <tr key={m.id}>
                    <td className="p-3">{m.sent_at_ist || '—'}</td>
                    <td className="p-3">
                      <div className="font-medium text-[#22272B]">{m.recipient_name}</div>
                      <div className="text-xs text-[#5D676E]">{m.to_address}</div>
                    </td>
                    <td className="p-3">
                      {m.student_name} ({m.admission_no})
                    </td>
                    <td className="p-3">{m.subject}</td>
                    <td className="p-3">
                      <Badge variant="success">{m.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {/* Program-wise Customize Columns SideSheet */}
      <SideSheet
        isOpen={progColsSheetOpen}
        onClose={() => setProgColsSheetOpen(false)}
        title="Customize columns (program-wise)"
        subtitle={
          filters.program_id !== 'all'
            ? `Saving column preference specifically for selected program #${filters.program_id}`
            : 'Select a program filter to save a program-specific layout, or save default columns.'
        }
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setProgColsSheetOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleSaveProgramColumns}>
              Save program columns
            </Button>
          </div>
        }
      >
        <div className="space-y-2">
          {(availableColumns.length > 0
            ? availableColumns
            : [
                { key: 'photo', label: 'Photo' },
                { key: 'admission_no', label: 'Admission No' },
                { key: 'roll_no', label: 'Roll No' },
                { key: 'full_name', label: 'Student Name' },
                { key: 'program_name', label: 'Program' },
                { key: 'section_name', label: 'Section' },
                { key: 'subgroups', label: 'Practical Subgroup' },
                { key: 'latest_cgpa', label: 'Latest CGPA' },
                { key: 'status', label: 'Status' },
              ]
          ).map((col) => (
            <label
              key={col.key}
              className="flex items-center justify-between p-2.5 rounded border border-[#D5DBD7] cursor-pointer text-sm"
            >
              <span>{col.label}</span>
              <input
                type="checkbox"
                checked={programColumns.includes(col.key)}
                onChange={(e) =>
                  setProgramColumns(
                    e.target.checked
                      ? [...programColumns, col.key]
                      : programColumns.filter((k) => k !== col.key)
                  )
                }
              />
            </label>
          ))}
        </div>
      </SideSheet>

      {/* Add / Update Subgroup SideSheet */}
      <SideSheet
        isOpen={subgroupSheetOpen}
        onClose={() => setSubgroupSheetOpen(false)}
        title={editingSubgroupId ? 'Update subgroup / practical batch' : 'Add subgroup / practical batch'}
        subtitle="Assign students inside a section to practical, tutorial, or elective sub-batches."
      >
        <form onSubmit={handleSaveSubgroup} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Section</label>
            <select
              required
              value={subgroupForm.section_id}
              onChange={(e) => setSubgroupForm({ ...subgroupForm, section_id: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="">Select section...</option>
              {(filterOpts.sections || []).map((s: any) => (
                <option key={s.id} value={s.id}>
                  {s.program_code} — {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Subgroup / batch name</label>
            <input
              required
              type="text"
              value={subgroupForm.name}
              onChange={(e) => setSubgroupForm({ ...subgroupForm, name: e.target.value })}
              placeholder="e.g. Batch A1 — AI Lab"
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Kind</label>
            <select
              value={subgroupForm.kind}
              onChange={(e) => setSubgroupForm({ ...subgroupForm, kind: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="practical">Practical</option>
              <option value="tutorial">Tutorial</option>
              <option value="elective">Elective</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Member students</label>
            <div className="max-h-44 overflow-y-auto border border-[#D5DBD7] rounded p-2 space-y-1">
              {students.map((st) => (
                <label key={st.id} className="flex items-center gap-2 text-xs py-1">
                  <input
                    type="checkbox"
                    checked={subgroupForm.student_ids.includes(String(st.id))}
                    onChange={(e) =>
                      setSubgroupForm({
                        ...subgroupForm,
                        student_ids: e.target.checked
                          ? [...subgroupForm.student_ids, String(st.id)]
                          : subgroupForm.student_ids.filter((id) => id !== String(st.id)),
                      })
                    }
                  />
                  <span>
                    {st.full_name} ({st.roll_no || st.admission_no})
                  </span>
                </label>
              ))}
            </div>
          </div>
          <Button type="submit" variant="primary" className="w-full">
            {editingSubgroupId ? 'Save subgroup updates' : 'Create subgroup'}
          </Button>
        </form>
      </SideSheet>

      {/* Update Student Details SideSheet */}
      <SideSheet
        isOpen={editSheetOpen}
        onClose={() => setEditSheetOpen(false)}
        title="Update student details"
        subtitle="Edit student academic identifiers, contact info, roll number, and section assignment."
      >
        <form onSubmit={handleUpdateStudent} className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">First name</label>
              <input
                required
                value={editStudentForm.first_name}
                onChange={(e) => setEditStudentForm({ ...editStudentForm, first_name: e.target.value })}
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">Last name</label>
              <input
                value={editStudentForm.last_name}
                onChange={(e) => setEditStudentForm({ ...editStudentForm, last_name: e.target.value })}
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">Roll number</label>
              <input
                value={editStudentForm.roll_no}
                onChange={(e) => setEditStudentForm({ ...editStudentForm, roll_no: e.target.value })}
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">PRN / Univ no</label>
              <input
                value={editStudentForm.prn}
                onChange={(e) => setEditStudentForm({ ...editStudentForm, prn: e.target.value })}
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">ERP ID</label>
              <input
                value={editStudentForm.erp_id}
                onChange={(e) => setEditStudentForm({ ...editStudentForm, erp_id: e.target.value })}
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">ABC ID</label>
              <input
                value={editStudentForm.abc_id}
                onChange={(e) => setEditStudentForm({ ...editStudentForm, abc_id: e.target.value })}
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">Category</label>
              <input
                value={editStudentForm.category}
                onChange={(e) => setEditStudentForm({ ...editStudentForm, category: e.target.value })}
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D676E] mb-1">Status</label>
              <select
                value={editStudentForm.status}
                onChange={(e) => setEditStudentForm({ ...editStudentForm, status: e.target.value })}
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="active">Active</option>
                <option value="on_hold">On hold</option>
                <option value="passed_out">Passed out</option>
                <option value="dropped">Dropped</option>
                <option value="rusticated">Rusticated</option>
              </select>
            </div>
          </div>
          <Button type="submit" variant="primary" className="w-full">
            Save student updates
          </Button>
        </form>
      </SideSheet>

      {/* Import Student Details SideSheet */}
      <SideSheet
        isOpen={importSheetOpen}
        onClose={() => setImportSheetOpen(false)}
        title="Import student details (CSV)"
        subtitle="Download the standard CSV template, paste or upload rows, and download validation error reports if any row fails."
      >
        <div className="space-y-4 text-sm">
          <a
            href="/api/v1/student-details/students/import/template"
            className="inline-block text-xs font-semibold text-[#1E3A5F] hover:underline"
          >
            Download student CSV template →
          </a>
          <textarea
            rows={7}
            value={importCsv}
            onChange={(e) => setImportCsv(e.target.value)}
            className="w-full p-2.5 font-mono text-xs border border-[#D5DBD7] rounded"
          />
          <Button
            variant="primary"
            size="sm"
            onClick={async () => {
              const res = await fetch('/api/v1/student-details/students/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ csvContent: importCsv, mode: 'upsert' }),
              });
              const body = await res.json();
              if (res.ok) {
                setImportResult(body);
                flash(`Import Job #${body.jobId}: ${body.okRows} imported, ${body.errorRows} error(s)`);
                await loadAll();
              } else {
                setError(body?.message || 'Import failed');
              }
            }}
          >
            Run student CSV import
          </Button>

          {importResult && (
            <div className="p-3 rounded border border-[#D5DBD7] bg-[#F4F6F3] text-xs space-y-1.5">
              <div className="font-bold">
                Job #{importResult.jobId}: {importResult.okRows} succeeded · {importResult.errorRows} failed
              </div>
              {importResult.errorRows > 0 && (
                <a
                  href={importResult.errorDownloadPath}
                  className="text-[#B42318] font-semibold hover:underline inline-block"
                >
                  Download failed rows CSV error report →
                </a>
              )}
            </div>
          )}
        </div>
      </SideSheet>

      {/* Send Mail to Student / Parents SideSheet */}
      <SideSheet
        isOpen={mailSheetOpen}
        onClose={() => setMailSheetOpen(false)}
        title="Send email to students or parents"
        subtitle="Emails are logged in Communication History and dispatched via Resend."
      >
        <form onSubmit={handleSendMail} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Recipient group</label>
            <select
              value={mailForm.recipient_type}
              onChange={(e) => setMailForm({ ...mailForm, recipient_type: e.target.value as any })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="student">Send mail to student(s)</option>
              <option value="parent">Send mail to parents / guardians</option>
              <option value="both">Both students and parents</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Subject</label>
            <input
              required
              value={mailForm.subject}
              onChange={(e) => setMailForm({ ...mailForm, subject: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Message body</label>
            <textarea
              required
              rows={5}
              value={mailForm.body}
              onChange={(e) => setMailForm({ ...mailForm, body: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            />
          </div>
          <Button type="submit" variant="primary" className="w-full">
            Dispatch email
          </Button>
        </form>
      </SideSheet>

      {/* Student Profile Drawer (Assessment Results Visible + Generate Progress Report) */}
      <SideSheet
        isOpen={Boolean(profileDrawer)}
        onClose={() => setProfileDrawer(null)}
        title={profileDrawer ? profileDrawer.full_name : 'Student profile'}
        subtitle={profileDrawer ? `${profileDrawer.admission_no} · Assessment results & academic record` : ''}
        footer={
          profileDrawer && (
            <div className="flex justify-between gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleGenerateProfileReport(String(profileDrawer.id))}
              >
                Generate profile report
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleGenerateProgressReport(String(profileDrawer.id))}
              >
                Generate progress report
              </Button>
            </div>
          )
        }
      >
        {profileDrawer && (
          <div className="space-y-4 text-xs" data-testid="dept-student-assessment-profile">
            <div className="p-3 rounded border border-[#D5DBD7] bg-[#F4F6F3] flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setEnlargedPhoto({
                    student_id: profileDrawer.id,
                    full_name: profileDrawer.full_name,
                    admission_no: profileDrawer.admission_no,
                    roll_no: profileDrawer.roll_no,
                    section_name: profileDrawer.enrollments?.[0]?.section_name,
                    program_name: profileDrawer.enrollments?.[0]?.program_name,
                    enlarged_url: profileDrawer.photo?.enlarged_url,
                  })
                }
                className="h-14 w-14 rounded overflow-hidden border border-[#23362F]"
              >
                <img src={profileDrawer.photo?.enlarged_url} alt={profileDrawer.full_name} className="h-full w-full" />
              </button>
              <div>
                <div className="font-bold text-sm text-[#22272B]">{profileDrawer.full_name}</div>
                <div className="text-[#5D676E]">
                  PRN: {profileDrawer.prn || '—'} · ABC ID: {profileDrawer.abc_id || '—'}
                </div>
              </div>
            </div>

            {/* Assessment Results Now Visible in Student Profile */}
            <div className="p-3 rounded border border-[#D5DBD7] space-y-2">
              <div className="font-bold uppercase text-[#23362F]">Assessment results (semester & course marks)</div>
              {(profileDrawer.assessment_results?.term_results || []).map((tr: any) => (
                <div key={tr.id} className="flex justify-between p-2 rounded bg-[#E6ECF3] text-[#1E3A5F] font-semibold">
                  <span>{tr.term_name}</span>
                  <span>
                    SGPA: {tr.sgpa} · CGPA: {tr.cgpa} · Credits: {tr.credits_earned}
                  </span>
                </div>
              ))}
              {(profileDrawer.assessment_results?.course_results || []).length > 0 && (
                <table className="w-full border-collapse border border-[#D5DBD7] mt-2">
                  <thead>
                    <tr className="bg-[#F4F6F3]">
                      <th className="p-1.5 border border-[#D5DBD7] text-left">Course</th>
                      <th className="p-1.5 border border-[#D5DBD7]">Int</th>
                      <th className="p-1.5 border border-[#D5DBD7]">Ext</th>
                      <th className="p-1.5 border border-[#D5DBD7]">Total</th>
                      <th className="p-1.5 border border-[#D5DBD7]">Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {profileDrawer.assessment_results.course_results.map((cr: any) => (
                      <tr key={cr.id}>
                        <td className="p-1.5 border border-[#D5DBD7]">
                          {cr.course_code} — {cr.course_title}
                        </td>
                        <td className="p-1.5 border border-[#D5DBD7] text-center">{cr.internal_marks}</td>
                        <td className="p-1.5 border border-[#D5DBD7] text-center">{cr.external_marks}</td>
                        <td className="p-1.5 border border-[#D5DBD7] text-center font-semibold">{cr.total_marks}</td>
                        <td className="p-1.5 border border-[#D5DBD7] text-center font-bold">{cr.grade}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </SideSheet>

      {/* Rendered PDF Preview SideSheet */}
      <SideSheet
        isOpen={Boolean(pdfPreview)}
        onClose={() => setPdfPreview(null)}
        title={pdfPreview?.title || 'Generated student report'}
        subtitle={pdfPreview ? `Template: ${pdfPreview.templateName} · Export Job #${pdfPreview.jobId}` : ''}
      >
        {pdfPreview && (
          <div className="space-y-3">
            <Badge variant="success">Worker PDF Rendered ({pdfPreview.byteLength} bytes)</Badge>
            <div
              className="p-3 border border-[#D5DBD7] rounded bg-white text-xs overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: pdfPreview.renderedHtml }}
            />
          </div>
        )}
      </SideSheet>

      {/* Enlarged Photo Lightbox */}
      {enlargedPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          data-testid="dept-enlarged-photo-modal"
        >
          <div className="bg-white rounded-lg max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[#22272B]">{enlargedPhoto.full_name}</h3>
                <p className="text-xs text-[#5D676E]">{enlargedPhoto.admission_no}</p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setEnlargedPhoto(null)}>
                Close
              </Button>
            </div>
            <img src={enlargedPhoto.enlarged_url} alt={enlargedPhoto.full_name} className="w-full h-72 rounded bg-[#23362F]" />
          </div>
        </div>
      )}

      {/* Delete Subgroup Confirmation */}
      <Dialog
        isOpen={Boolean(deleteSubgroupId)}
        onClose={() => setDeleteSubgroupId(null)}
        title="Delete practical subgroup?"
        description="Removing this subgroup will unassign its member students from this batch."
        confirmLabel="Delete subgroup"
        variant="danger"
        onConfirm={async () => {
          if (!deleteSubgroupId) return;
          const res = await fetch(`/api/v1/student-details/subgroups/${deleteSubgroupId}`, { method: 'DELETE' });
          setDeleteSubgroupId(null);
          if (res.ok) {
            flash('Deleted subgroup');
            await loadAll();
          }
        }}
      />
    </div>
  );
}
