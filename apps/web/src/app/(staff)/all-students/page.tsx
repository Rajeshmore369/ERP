'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, Dialog } from '@campus-erp/ui';

type StaffAllStudentsTab = 'directory' | 'diary';

export default function AllStudentsStaffPage() {
  const [activeTab, setActiveTab] = useState<StaffAllStudentsTab>('directory');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Overview & filter options
  const [overview, setOverview] = useState<any>(null);
  const [filterOptions, setFilterOptions] = useState<any>({
    departments: [],
    programs: [],
    sections: [],
    subgroups: [],
    customFields: [],
  });

  // Students list & filters
  const [students, setStudents] = useState<any[]>([]);
  const [totalStudents, setTotalStudents] = useState(0);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    search: '',
    department_id: 'all',
    program_id: 'all',
    section_id: 'all',
    subgroup_id: 'all',
    status: 'all',
    category: 'all',
    is_login_locked: 'all',
    custom_field_key: '',
    custom_field_value: '',
  });

  // Customize columns (global user_screen_preference)
  const [visibleColumns, setVisibleColumns] = useState<string[]>([
    'photo',
    'admission_no',
    'roll_no',
    'full_name',
    'department_name',
    'section_name',
    'subgroups',
    'category',
    'phone',
    'fee_balance',
    'status',
  ]);
  const [availableColumns, setAvailableColumns] = useState<Array<{ key: string; label: string }>>([]);
  const [columnsSheetOpen, setColumnsSheetOpen] = useState(false);

  // Student Profile & Enlarged Photo Lightbox
  const [selectedProfile, setSelectedProfile] = useState<any | null>(null);
  const [enlargedPhoto, setEnlargedPhoto] = useState<any | null>(null);

  // Student Diary state
  const [diaryEntries, setDiaryEntries] = useState<any[]>([]);
  const [diaryKindFilter, setDiaryKindFilter] = useState('all');
  const [diarySheetOpen, setDiarySheetOpen] = useState(false);
  const [diaryForm, setDiaryForm] = useState({
    student_id: '',
    section_id: '',
    kind: 'note',
    body: '',
  });
  const [deleteDiaryId, setDeleteDiaryId] = useState<string | null>(null);

  const flash = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: '20' });
      for (const [k, v] of Object.entries(filters)) {
        if (v && v !== 'all') qs.set(k, v);
      }

      const [ovRes, foRes, colRes, stRes, dyRes] = await Promise.all([
        fetch('/api/v1/student-details/overview'),
        fetch('/api/v1/student-details/filter-options'),
        fetch('/api/v1/student-details/column-preferences'),
        fetch(`/api/v1/student-details/students?${qs.toString()}`),
        fetch(
          `/api/v1/student-details/diary-entries?${
            diaryKindFilter !== 'all' ? `kind=${encodeURIComponent(diaryKindFilter)}` : ''
          }`
        ),
      ]);

      if (ovRes.ok) setOverview(await ovRes.json());
      if (foRes.ok) setFilterOptions(await foRes.json());
      if (colRes.ok) {
        const cb = await colRes.json();
        if (Array.isArray(cb.columns) && cb.columns.length > 0) setVisibleColumns(cb.columns);
        if (Array.isArray(cb.availableColumns)) setAvailableColumns(cb.availableColumns);
      }
      if (stRes.ok) {
        const sb = await stRes.json();
        setStudents(sb.data || []);
        setTotalStudents(sb.total || 0);
        setError(null);
      } else {
        const errB = await stRes.json().catch(() => ({}));
        setError(errB?.message || 'Unable to load student records');
      }
      if (dyRes.ok) {
        const db = await dyRes.json();
        setDiaryEntries(db.data || []);
      }
    } catch (err: any) {
      setError(err?.message || 'Network error loading All Students');
    } finally {
      setLoading(false);
    }
  }, [page, filters, diaryKindFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openStudentProfile = async (studentId: string) => {
    const res = await fetch(`/api/v1/student-details/students/${studentId}`);
    if (res.ok) {
      setSelectedProfile(await res.json());
    } else {
      const b = await res.json().catch(() => ({}));
      setError(b?.message || 'Cannot open student profile');
    }
  };

  const openEnlargedPhoto = async (student: any) => {
    const res = await fetch(`/api/v1/student-details/students/${student.id}/photo`);
    if (res.ok) {
      setEnlargedPhoto(await res.json());
    } else {
      setEnlargedPhoto({
        student_id: student.id,
        full_name: student.full_name,
        admission_no: student.admission_no,
        roll_no: student.roll_no,
        section_name: student.section_name,
        program_name: student.program_name,
        enlarged_url: student.photo_preview_url,
      });
    }
  };

  const handleSaveColumns = async () => {
    const res = await fetch('/api/v1/student-details/column-preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ columns: visibleColumns }),
    });
    if (res.ok) {
      setColumnsSheetOpen(false);
      flash('Saved customized column layout for All Students');
    }
  };

  const handleCreateDiaryEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/v1/student-details/diary-entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: diaryForm.student_id || null,
        section_id: diaryForm.section_id || null,
        kind: diaryForm.kind,
        body: diaryForm.body,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body?.message || 'Unable to post diary entry');
      return;
    }
    setDiarySheetOpen(false);
    setDiaryForm({ student_id: '', section_id: '', kind: 'note', body: '' });
    flash('Posted student diary entry (visible to target student and parents)');
    await loadData();
  };

  const metrics = overview?.metrics || {};
  const scopeInfo = overview?.scope || {};
  const policy = scopeInfo.policy || {};

  return (
    <div className="space-y-6" data-testid="staff-all-students-page">
      <PageHeader
        title="All students"
        purpose="View student profiles, fee visibility, customized column layouts, faculty security scope, and academic student diary communication."
        breadcrumbs={[{ label: 'Staff Self-Service' }, { label: 'All students' }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setColumnsSheetOpen(true)} data-testid="customize-columns-btn">
              Customize columns
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setActiveTab('diary');
                setDiarySheetOpen(true);
              }}
              data-testid="new-diary-entry-btn"
            >
              + Add diary entry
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

      {/* Faculty Side — Security, Access Control & Compliance Banner */}
      <section
        className="p-4 bg-white rounded-md border border-[#D5DBD7] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        data-testid="faculty-security-compliance-banner"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-[#23362F]">
              Faculty Security & Access Control
            </span>
            <Badge variant={scopeInfo.hasWiderGrant || scopeInfo.isAdmin ? 'success' : 'info'}>
              {scopeInfo.scopeLabel || 'Taught & Mentored Sections'}
            </Badge>
            {policy.maskSensitiveFields && <Badge variant="attention">Sensitive fields masked</Badge>}
            {policy.showFeeInformationToFaculty !== false ? (
              <Badge variant="info">Fee visibility enabled</Badge>
            ) : (
              <Badge variant="neutral">Fee visibility hidden</Badge>
            )}
          </div>
          <p className="text-xs text-[#5D676E]">
            Access controlled by Access Management policy · Profile edit:{' '}
            <strong>{policy.allowProfileEdit !== false ? 'Allowed' : 'Read-only'}</strong> · Parent diary access:{' '}
            <strong>{policy.allowParentAccess !== false ? 'Enabled' : 'Disabled'}</strong>
          </p>
        </div>
        <a
          href="/department-students"
          className="text-xs font-semibold text-[#1E3A5F] hover:underline whitespace-nowrap"
        >
          Department-wise view & subgroups →
        </a>
      </section>

      {/* Student Details Overview KPI Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3" data-testid="student-overview-kpis">
        <div className="p-3.5 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Total students</div>
          <div className="text-xl font-bold text-[#22272B] mt-1">{metrics.total_students ?? 0}</div>
        </div>
        <div className="p-3.5 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Active students</div>
          <div className="text-xl font-bold text-[#1F7A4D] mt-1">{metrics.active_students ?? 0}</div>
        </div>
        <div className="p-3.5 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Gender (M / F)</div>
          <div className="text-xl font-bold text-[#1E3A5F] mt-1">
            {metrics.male_count ?? 0} / {metrics.female_count ?? 0}
          </div>
        </div>
        <div className="p-3.5 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Practical batches</div>
          <div className="text-xl font-bold text-[#22272B] mt-1">{metrics.active_subgroups_count ?? 0}</div>
        </div>
        <div className="p-3.5 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Student diary notes</div>
          <div className="text-xl font-bold text-[#E3A21A] mt-1">{metrics.diary_entries_count ?? 0}</div>
        </div>
        <div className="p-3.5 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Locked logins</div>
          <div className="text-xl font-bold text-[#B42318] mt-1">{metrics.locked_logins_count ?? 0}</div>
        </div>
      </section>

      {/* Tabs: Directory vs Student Diary */}
      <div role="tablist" aria-label="All students views" className="flex flex-wrap gap-2 border-b border-[#D5DBD7] pb-2">
        <button
          role="tab"
          aria-selected={activeTab === 'directory'}
          onClick={() => setActiveTab('directory')}
          className={`px-4 py-2 rounded-t text-sm font-medium ${
            activeTab === 'directory'
              ? 'bg-[#23362F] text-white'
              : 'bg-white text-[#5D676E] border border-[#D5DBD7]'
          }`}
        >
          Student directory ({totalStudents})
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'diary'}
          onClick={() => setActiveTab('diary')}
          className={`px-4 py-2 rounded-t text-sm font-medium ${
            activeTab === 'diary'
              ? 'bg-[#23362F] text-white'
              : 'bg-white text-[#5D676E] border border-[#D5DBD7]'
          }`}
        >
          Student diary ({diaryEntries.length})
        </button>
      </div>

      {activeTab === 'directory' && (
        <section className="space-y-4" data-testid="all-students-directory-section">
          {/* Filters for Student Details */}
          <div className="p-4 bg-white rounded-md border border-[#D5DBD7] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-sm">
            <input
              type="search"
              aria-label="Search students"
              placeholder="Search name, admission no, roll, PRN..."
              value={filters.search}
              onChange={(e) => {
                setPage(1);
                setFilters({ ...filters, search: e.target.value });
              }}
              className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            />
            <select
              aria-label="Filter by department"
              value={filters.department_id}
              onChange={(e) => {
                setPage(1);
                setFilters({ ...filters, department_id: e.target.value });
              }}
              className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="all">All accessible departments</option>
              {(filterOptions.departments || []).map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by section"
              value={filters.section_id}
              onChange={(e) => {
                setPage(1);
                setFilters({ ...filters, section_id: e.target.value });
              }}
              className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="all">All accessible sections</option>
              {(filterOptions.sections || []).map((s: any) => (
                <option key={s.id} value={s.id}>
                  {s.program_code} — {s.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by practical subgroup"
              value={filters.subgroup_id}
              onChange={(e) => {
                setPage(1);
                setFilters({ ...filters, subgroup_id: e.target.value });
              }}
              className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="all">All practical subgroups</option>
              {(filterOptions.subgroups || []).map((sg: any) => (
                <option key={sg.id} value={sg.id}>
                  {sg.name} ({sg.section_name})
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by academic status"
              value={filters.status}
              onChange={(e) => {
                setPage(1);
                setFilters({ ...filters, status: e.target.value });
              }}
              className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="on_hold">On hold</option>
              <option value="passed_out">Passed out</option>
              <option value="dropped">Dropped</option>
            </select>
          </div>

          {/* Customizable Student Data Table */}
          <div className="bg-white rounded-md border border-[#D5DBD7] overflow-x-auto">
            {loading ? (
              <div className="p-8 text-center text-sm text-[#5D676E]">Loading student records...</div>
            ) : students.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <div className="text-sm font-semibold text-[#22272B]">No students matched your filters</div>
                <p className="text-xs text-[#5D676E]">
                  Reset your search or check that you are assigned to teach or mentor the target section.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E]">
                    {visibleColumns.includes('photo') && <th className="p-3 font-semibold">Photo</th>}
                    {visibleColumns.includes('admission_no') && <th className="p-3 font-semibold">Admission no</th>}
                    {visibleColumns.includes('roll_no') && <th className="p-3 font-semibold">Roll no</th>}
                    {visibleColumns.includes('full_name') && <th className="p-3 font-semibold">Student name</th>}
                    {visibleColumns.includes('erp_id') && <th className="p-3 font-semibold">ERP ID</th>}
                    {visibleColumns.includes('prn') && <th className="p-3 font-semibold">PRN</th>}
                    {visibleColumns.includes('abc_id') && <th className="p-3 font-semibold">ABC ID</th>}
                    {visibleColumns.includes('department_name') && <th className="p-3 font-semibold">Department</th>}
                    {visibleColumns.includes('program_name') && <th className="p-3 font-semibold">Program</th>}
                    {visibleColumns.includes('section_name') && <th className="p-3 font-semibold">Section</th>}
                    {visibleColumns.includes('subgroups') && <th className="p-3 font-semibold">Subgroups</th>}
                    {visibleColumns.includes('category') && <th className="p-3 font-semibold">Category</th>}
                    {visibleColumns.includes('email') && <th className="p-3 font-semibold">Email</th>}
                    {visibleColumns.includes('phone') && <th className="p-3 font-semibold">Phone</th>}
                    {visibleColumns.includes('guardian_name') && <th className="p-3 font-semibold">Guardian</th>}
                    {visibleColumns.includes('fee_balance') && <th className="p-3 font-semibold">Fee information</th>}
                    {visibleColumns.includes('latest_cgpa') && <th className="p-3 font-semibold">CGPA</th>}
                    {visibleColumns.includes('status') && <th className="p-3 font-semibold">Status</th>}
                    {visibleColumns
                      .filter((c) => c.startsWith('custom:'))
                      .map((ck) => (
                        <th key={ck} className="p-3 font-semibold">
                          {ck.replace('custom:', '')}
                        </th>
                      ))}
                    <th className="p-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {students.map((st) => (
                    <tr key={st.id} className="hover:bg-[#F4F6F3]/60">
                      {visibleColumns.includes('photo') && (
                        <td className="p-3">
                          <button
                            type="button"
                            aria-label={`Enlarge photo of ${st.full_name}`}
                            onClick={() => openEnlargedPhoto(st)}
                            className="h-9 w-9 rounded-full overflow-hidden border border-[#23362F] focus:ring-2 focus:ring-[#1E3A5F]"
                            data-testid={`enlarge-photo-btn-${st.id}`}
                          >
                            <img
                              src={st.photo_preview_url}
                              alt={st.full_name}
                              className="h-full w-full object-cover"
                            />
                          </button>
                        </td>
                      )}
                      {visibleColumns.includes('admission_no') && (
                        <td className="p-3 font-mono text-xs text-[#22272B]">{st.admission_no}</td>
                      )}
                      {visibleColumns.includes('roll_no') && (
                        <td className="p-3 font-mono text-xs">{st.roll_no || '—'}</td>
                      )}
                      {visibleColumns.includes('full_name') && (
                        <td className="p-3">
                          <div className="font-semibold text-[#22272B]">{st.full_name}</div>
                          {st.is_login_locked && <Badge variant="danger">Login locked</Badge>}
                        </td>
                      )}
                      {visibleColumns.includes('erp_id') && <td className="p-3 font-mono text-xs">{st.erp_id || '—'}</td>}
                      {visibleColumns.includes('prn') && <td className="p-3 font-mono text-xs">{st.prn || '—'}</td>}
                      {visibleColumns.includes('abc_id') && <td className="p-3 font-mono text-xs">{st.abc_id || '—'}</td>}
                      {visibleColumns.includes('department_name') && <td className="p-3">{st.department_name || '—'}</td>}
                      {visibleColumns.includes('program_name') && <td className="p-3">{st.program_name || '—'}</td>}
                      {visibleColumns.includes('section_name') && <td className="p-3">{st.section_name || '—'}</td>}
                      {visibleColumns.includes('subgroups') && (
                        <td className="p-3">
                          <div className="flex flex-wrap gap-1">
                            {(st.subgroups || []).length === 0 ? (
                              <span className="text-xs text-[#5D676E]">—</span>
                            ) : (
                              (st.subgroups || []).map((sg: any) => (
                                <Badge key={sg.id} variant={sg.is_active ? 'info' : 'neutral'}>
                                  {sg.name}
                                </Badge>
                              ))
                            )}
                          </div>
                        </td>
                      )}
                      {visibleColumns.includes('category') && (
                        <td className="p-3 uppercase text-xs">{st.category || 'general'}</td>
                      )}
                      {visibleColumns.includes('email') && <td className="p-3 text-xs">{st.email || '—'}</td>}
                      {visibleColumns.includes('phone') && <td className="p-3 text-xs">{st.phone || '—'}</td>}
                      {visibleColumns.includes('guardian_name') && (
                        <td className="p-3 text-xs">{st.guardian_name || '—'}</td>
                      )}
                      {visibleColumns.includes('fee_balance') && (
                        <td className="p-3" data-testid={`fee-cell-${st.id}`}>
                          {st.fee_summary?.visible ? (
                            <div className="space-y-0.5">
                              <div className="font-mono text-xs font-semibold text-[#22272B]">
                                ₹{st.fee_summary.pending_balance} due
                              </div>
                              <Badge
                                variant={
                                  st.fee_summary.fee_status === 'paid'
                                    ? 'success'
                                    : st.fee_summary.fee_status === 'partially_paid'
                                    ? 'attention'
                                    : st.fee_summary.fee_status === 'dues_pending'
                                    ? 'danger'
                                    : 'neutral'
                                }
                              >
                                {String(st.fee_summary.fee_status || '').replace('_', ' ')}
                              </Badge>
                            </div>
                          ) : (
                            <span className="text-xs text-[#5D676E]">Restricted</span>
                          )}
                        </td>
                      )}
                      {visibleColumns.includes('latest_cgpa') && (
                        <td className="p-3 font-semibold text-[#1E3A5F]">{st.latest_cgpa || '—'}</td>
                      )}
                      {visibleColumns.includes('status') && (
                        <td className="p-3">
                          <Badge variant={st.status === 'active' ? 'success' : 'attention'}>{st.status}</Badge>
                        </td>
                      )}
                      {visibleColumns
                        .filter((c) => c.startsWith('custom:'))
                        .map((ck) => {
                          const rawKey = ck.replace('custom:', '');
                          return (
                            <td key={ck} className="p-3 text-xs">
                              {st.custom_fields?.[rawKey] ?? '—'}
                            </td>
                          );
                        })}
                      <td className="p-3 text-right whitespace-nowrap">
                        <Button
                          variant="quiet"
                          size="sm"
                          onClick={() => openStudentProfile(String(st.id))}
                          data-testid={`view-student-btn-${st.id}`}
                        >
                          View details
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

      {activeTab === 'diary' && (
        <section className="space-y-4" data-testid="student-diary-section">
          <div className="p-4 bg-white rounded-md border border-[#D5DBD7] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-[#5D676E]">Filter diary kind:</label>
              <select
                aria-label="Filter diary kind"
                value={diaryKindFilter}
                onChange={(e) => setDiaryKindFilter(e.target.value)}
                className="px-3 py-1.5 text-sm border border-[#D5DBD7] rounded bg-white"
              >
                <option value="all">All kinds</option>
                <option value="note">Academic note</option>
                <option value="homework">Homework / lab task</option>
                <option value="remark">Mentor remark</option>
                <option value="circular">Class circular</option>
              </select>
            </div>
            <Button variant="primary" size="sm" onClick={() => setDiarySheetOpen(true)}>
              + Post diary communication
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {diaryEntries.length === 0 ? (
              <div className="col-span-2 p-8 bg-white rounded-md border border-[#D5DBD7] text-center text-sm text-[#5D676E]">
                No student diary entries posted yet. Click &ldquo;Post diary communication&rdquo; to share academic notes or homework with students and parents.
              </div>
            ) : (
              diaryEntries.map((d) => (
                <article key={d.id} className="p-4 bg-white rounded-md border border-[#D5DBD7] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="info">{d.kind}</Badge>
                      <span className="text-xs text-[#5D676E]">{d.entry_date_ist || d.entry_date}</span>
                    </div>
                    <Badge variant={d.is_acknowledged ? 'success' : 'attention'}>
                      {d.is_acknowledged ? `Acknowledged ${d.acknowledged_at_ist || ''}` : 'Pending acknowledgement'}
                    </Badge>
                  </div>
                  <p className="text-sm text-[#22272B]">{d.body}</p>
                  <div className="flex items-center justify-between text-xs text-[#5D676E] pt-2 border-t border-[#D5DBD7]">
                    <span>
                      Target: <strong>{d.student_name || `All students in ${d.section_name || 'Section'}`}</strong> · By{' '}
                      {d.author_name || 'Faculty'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDeleteDiaryId(String(d.id))}
                      className="text-[#B42318] hover:underline font-medium"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      )}

      {/* Customize Columns SideSheet */}
      <SideSheet
        isOpen={columnsSheetOpen}
        onClose={() => setColumnsSheetOpen(false)}
        title="Customize student columns"
        subtitle="Choose which columns appear in your All Students directory view."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setColumnsSheetOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleSaveColumns}>
              Save column layout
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
                { key: 'erp_id', label: 'ERP ID' },
                { key: 'prn', label: 'PRN' },
                { key: 'abc_id', label: 'ABC ID' },
                { key: 'department_name', label: 'Department' },
                { key: 'program_name', label: 'Program' },
                { key: 'section_name', label: 'Section' },
                { key: 'subgroups', label: 'Practical Subgroup' },
                { key: 'category', label: 'Category' },
                { key: 'phone', label: 'Phone' },
                { key: 'fee_balance', label: 'Fee Pending (INR)' },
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
                checked={visibleColumns.includes(col.key)}
                onChange={(e) => {
                  if (e.target.checked) {
                    setVisibleColumns([...visibleColumns, col.key]);
                  } else {
                    setVisibleColumns(visibleColumns.filter((k) => k !== col.key));
                  }
                }}
              />
            </label>
          ))}
        </div>
      </SideSheet>

      {/* Post Student Diary SideSheet */}
      <SideSheet
        isOpen={diarySheetOpen}
        onClose={() => setDiarySheetOpen(false)}
        title="Post student diary communication"
        subtitle="Diary entries are immediately visible to the target student(s) and their parents."
      >
        <form onSubmit={handleCreateDiaryEntry} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Section (for class-wide homework/circular)</label>
            <select
              aria-label="Diary section"
              value={diaryForm.section_id}
              onChange={(e) => setDiaryForm({ ...diaryForm, section_id: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="">Optional section...</option>
              {(filterOptions.sections || []).map((s: any) => (
                <option key={s.id} value={s.id}>
                  {s.program_code} — {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Individual student (optional)</label>
            <select
              aria-label="Diary student"
              value={diaryForm.student_id}
              onChange={(e) => setDiaryForm({ ...diaryForm, student_id: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="">All students in selected section</option>
              {students.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.full_name} ({st.admission_no})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Communication kind</label>
            <select
              aria-label="Diary kind"
              value={diaryForm.kind}
              onChange={(e) => setDiaryForm({ ...diaryForm, kind: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="note">Note</option>
              <option value="homework">Homework</option>
              <option value="remark">Mentor remark</option>
              <option value="circular">Circular</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5D676E] mb-1">Message body</label>
            <textarea
              required
              rows={4}
              value={diaryForm.body}
              onChange={(e) => setDiaryForm({ ...diaryForm, body: e.target.value })}
              placeholder="Write academic instruction, assignment reminder, or parent mentoring note..."
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            />
          </div>
          <Button type="submit" variant="primary" className="w-full">
            Publish to student & parent diary
          </Button>
        </form>
      </SideSheet>

      {/* View Student Details Profile SideSheet */}
      <SideSheet
        isOpen={Boolean(selectedProfile)}
        onClose={() => setSelectedProfile(null)}
        title={selectedProfile ? selectedProfile.full_name : 'Student details'}
        subtitle={
          selectedProfile
            ? `${selectedProfile.admission_no} · Roll ${selectedProfile.roll_no || selectedProfile.enrollments?.[0]?.roll_no || '—'}`
            : ''
        }
      >
        {selectedProfile && (
          <div className="space-y-5 text-sm" data-testid="student-profile-drawer">
            <div className="flex items-center gap-4 p-3 rounded border border-[#D5DBD7] bg-[#F4F6F3]">
              <button
                type="button"
                onClick={() =>
                  setEnlargedPhoto({
                    student_id: selectedProfile.id,
                    full_name: selectedProfile.full_name,
                    admission_no: selectedProfile.admission_no,
                    roll_no: selectedProfile.roll_no,
                    section_name: selectedProfile.enrollments?.[0]?.section_name,
                    program_name: selectedProfile.enrollments?.[0]?.program_name,
                    enlarged_url: selectedProfile.photo?.enlarged_url,
                  })
                }
                className="h-16 w-16 rounded-lg overflow-hidden border-2 border-[#23362F] shrink-0"
              >
                <img
                  src={selectedProfile.photo?.enlarged_url}
                  alt={selectedProfile.full_name}
                  className="h-full w-full object-cover"
                />
              </button>
              <div className="text-xs space-y-1">
                <div className="font-bold text-base text-[#22272B]">{selectedProfile.full_name}</div>
                <div className="text-[#5D676E]">
                  ERP ID: <strong>{selectedProfile.erp_id || '—'}</strong> · PRN:{' '}
                  <strong>{selectedProfile.prn || '—'}</strong> · ABC ID:{' '}
                  <strong>{selectedProfile.abc_id || '—'}</strong>
                </div>
                <div className="text-[#5D676E]">
                  Email: {selectedProfile.email || '—'} · Mobile: {selectedProfile.phone || '—'}
                </div>
              </div>
            </div>

            {/* Fee Information Visibility */}
            <div className="p-3.5 rounded border border-[#D5DBD7] space-y-2">
              <div className="font-bold text-xs uppercase text-[#23362F]">Fee information visibility</div>
              {selectedProfile.fee_summary?.visible ? (
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2 rounded bg-[#F4F6F3]">
                    <div className="text-[#5D676E]">Invoiced</div>
                    <div className="font-bold text-[#22272B]">₹{selectedProfile.fee_summary.total_invoiced}</div>
                  </div>
                  <div className="p-2 rounded bg-[#E5F3EB]">
                    <div className="text-[#1F7A4D]">Paid</div>
                    <div className="font-bold text-[#1F7A4D]">₹{selectedProfile.fee_summary.total_paid}</div>
                  </div>
                  <div className="p-2 rounded bg-[#FCE9E7]">
                    <div className="text-[#B42318]">Pending</div>
                    <div className="font-bold text-[#B42318]">₹{selectedProfile.fee_summary.pending_balance}</div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#5D676E]">Fee balances are hidden by college access policy.</p>
              )}
            </div>

            {/* Assessment Results */}
            <div className="p-3.5 rounded border border-[#D5DBD7] space-y-2">
              <div className="font-bold text-xs uppercase text-[#23362F]">Assessment results</div>
              {(selectedProfile.assessment_results?.term_results || []).length === 0 ? (
                <p className="text-xs text-[#5D676E]">No published semester results yet.</p>
              ) : (
                <div className="space-y-1 text-xs">
                  {selectedProfile.assessment_results.term_results.map((tr: any) => (
                    <div key={tr.id} className="flex justify-between py-1 border-b border-[#D5DBD7]">
                      <span>{tr.term_name}</span>
                      <span className="font-semibold text-[#1E3A5F]">
                        SGPA {tr.sgpa} · CGPA {tr.cgpa} ({tr.credits_earned} cr)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Guardians */}
            <div className="p-3.5 rounded border border-[#D5DBD7] space-y-2">
              <div className="font-bold text-xs uppercase text-[#23362F]">Parents & guardians</div>
              {(selectedProfile.guardians || []).length === 0 ? (
                <p className="text-xs text-[#5D676E]">No guardian records linked.</p>
              ) : (
                selectedProfile.guardians.map((g: any) => (
                  <div key={g.id} className="text-xs py-1 border-b border-[#D5DBD7] last:border-b-0">
                    <div className="font-semibold text-[#22272B]">
                      {g.full_name} ({g.relation})
                    </div>
                    <div className="text-[#5D676E]">
                      {g.email || '—'} · {g.phone || '—'} {g.annual_income ? `· Income: ₹${g.annual_income}` : ''}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Subgroups & Enrollments */}
            <div className="p-3.5 rounded border border-[#D5DBD7] space-y-2">
              <div className="font-bold text-xs uppercase text-[#23362F]">Sections & practical batches</div>
              <div className="flex flex-wrap gap-1.5">
                {(selectedProfile.enrollments || []).map((enr: any) => (
                  <Badge key={enr.id} variant="success">
                    {enr.program_code} · {enr.section_name} (Roll {enr.roll_no || '—'})
                  </Badge>
                ))}
                {(selectedProfile.subgroups || []).map((sg: any) => (
                  <Badge key={sg.id} variant="info">
                    {sg.name} ({sg.kind})
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        )}
      </SideSheet>

      {/* Enlarged Student Photo Lightbox Modal */}
      {enlargedPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Enlarged photo of ${enlargedPhoto.full_name}`}
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          data-testid="enlarged-student-photo-modal"
        >
          <div className="bg-white rounded-lg max-w-sm w-full p-5 space-y-4 shadow-2xl border border-[#D5DBD7]">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#22272B]">{enlargedPhoto.full_name}</h3>
                <p className="text-xs text-[#5D676E]">
                  {enlargedPhoto.admission_no} {enlargedPhoto.roll_no ? `· Roll ${enlargedPhoto.roll_no}` : ''}
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setEnlargedPhoto(null)}>
                Close
              </Button>
            </div>
            <img
              src={enlargedPhoto.enlarged_url}
              alt={enlargedPhoto.full_name}
              className="w-full h-72 object-contain rounded-md bg-[#23362F]"
            />
            <div className="text-xs text-[#5D676E] text-center">
              {enlargedPhoto.program_name || 'Campus ERP Student'} · {enlargedPhoto.section_name || ''}
            </div>
          </div>
        </div>
      )}

      {/* Delete Diary Confirmation */}
      <Dialog
        isOpen={Boolean(deleteDiaryId)}
        onClose={() => setDeleteDiaryId(null)}
        title="Delete student diary entry?"
        description="This academic diary communication will be removed from faculty, student, and parent views."
        confirmLabel="Delete diary entry"
        variant="danger"
        onConfirm={async () => {
          if (!deleteDiaryId) return;
          const res = await fetch(`/api/v1/student-details/diary-entries/${deleteDiaryId}`, { method: 'DELETE' });
          setDeleteDiaryId(null);
          if (res.ok) {
            flash('Deleted student diary entry');
            await loadData();
          }
        }}
      />
    </div>
  );
}
