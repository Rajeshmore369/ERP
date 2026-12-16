'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet } from '@campus-erp/ui';

export default function FacultyAppStudentsPhonePage() {
  const [overview, setOverview] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [sectionId, setSectionId] = useState('all');
  const [subgroupId, setSubgroupId] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [selectedStudent, setSelectedStudent] = useState<any | null>(null);
  const [quickDiaryNote, setQuickDiaryNote] = useState('');

  const flash = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const loadMobileView = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: '40' });
      if (search.trim()) qs.set('search', search.trim());
      if (sectionId !== 'all') qs.set('section_id', sectionId);
      if (subgroupId !== 'all') qs.set('subgroup_id', subgroupId);
      if (statusFilter !== 'all') qs.set('status', statusFilter);

      const [ovRes, stRes] = await Promise.all([
        fetch('/api/v1/student-details/faculty-app/overview'),
        fetch(`/api/v1/student-details/students?${qs.toString()}`),
      ]);

      if (ovRes.ok) setOverview(await ovRes.json());
      if (stRes.ok) {
        const sb = await stRes.json();
        setStudents(sb.data || []);
        setError(null);
      } else {
        const eb = await stRes.json().catch(() => ({}));
        setError(eb?.message || 'Unable to load faculty mobile student list');
      }
    } catch (err: any) {
      setError(err?.message || 'Network error loading Faculty App Student Details');
    } finally {
      setLoading(false);
    }
  }, [search, sectionId, subgroupId, statusFilter]);

  useEffect(() => {
    loadMobileView();
  }, [loadMobileView]);

  const openMobileProfile = async (studentId: string) => {
    const res = await fetch(`/api/v1/student-details/students/${studentId}`);
    if (res.ok) {
      setSelectedStudent(await res.json());
    }
  };

  const handleQuickDiarySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent || !quickDiaryNote.trim()) return;
    const res = await fetch('/api/v1/student-details/diary-entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: String(selectedStudent.id),
        section_id: selectedStudent.enrollments?.[0]?.section_id
          ? String(selectedStudent.enrollments[0].section_id)
          : null,
        kind: 'remark',
        body: quickDiaryNote.trim(),
      }),
    });
    if (res.ok) {
      setQuickDiaryNote('');
      flash(`Posted mentor diary remark for ${selectedStudent.full_name}`);
      await openMobileProfile(String(selectedStudent.id));
    }
  };

  const metrics = overview?.metrics || {};
  const sections = overview?.sections || [];
  const subgroups = overview?.subgroups || [];

  return (
    <div className="max-w-xl mx-auto space-y-4" data-testid="faculty-app-student-details-page">
      <PageHeader
        title="Student details (faculty mobile)"
        purpose="Phone-friendly faculty overview, quick section & practical batch filter chips, and tap-to-view student profiles."
        breadcrumbs={[{ label: 'Faculty App' }, { label: 'Student details' }]}
      />

      {error && (
        <div role="alert" className="p-3 rounded border border-[#B42318] bg-[#FCE9E7] text-[#B42318] text-xs">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="p-3 rounded border border-[#1F7A4D] bg-[#E5F3EB] text-[#1F7A4D] text-xs">
          {successMsg}
        </div>
      )}

      {/* Mobile Overview 2x2 Grid */}
      <section className="grid grid-cols-2 gap-2.5" data-testid="faculty-app-overview-cards">
        <div className="p-3 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-[11px] text-[#5D676E]">My active students</div>
          <div className="text-lg font-bold text-[#22272B]">{metrics.active_students ?? 0}</div>
        </div>
        <div className="p-3 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-[11px] text-[#5D676E]">Accessible sections</div>
          <div className="text-lg font-bold text-[#1E3A5F]">{sections.length}</div>
        </div>
        <div className="p-3 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-[11px] text-[#5D676E]">Practical batches</div>
          <div className="text-lg font-bold text-[#1F7A4D]">{metrics.active_subgroups_count ?? 0}</div>
        </div>
        <div className="p-3 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-[11px] text-[#5D676E]">Diary notes</div>
          <div className="text-lg font-bold text-[#E3A21A]">{metrics.diary_entries_count ?? 0}</div>
        </div>
      </section>

      {/* List View and Filter Enhancement */}
      <section className="p-3.5 bg-white rounded-md border border-[#D5DBD7] space-y-3" data-testid="faculty-app-filters-bar">
        <input
          type="search"
          aria-label="Search students in faculty app"
          placeholder="Search name, roll no, admission no..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-[#F4F6F3]/60"
        />

        {/* Quick Section Filter Chips */}
        <div className="flex flex-wrap gap-1.5" aria-label="Section filter chips">
          <button
            type="button"
            onClick={() => setSectionId('all')}
            className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
              sectionId === 'all'
                ? 'bg-[#23362F] text-white border-[#23362F]'
                : 'bg-white text-[#5D676E] border-[#D5DBD7]'
            }`}
          >
            All sections
          </button>
          {sections.map((sec: any) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => setSectionId(String(sec.id))}
              className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
                sectionId === String(sec.id)
                  ? 'bg-[#23362F] text-white border-[#23362F]'
                  : 'bg-white text-[#5D676E] border-[#D5DBD7]'
              }`}
            >
              {sec.name}
            </button>
          ))}
        </div>

        {/* Subgroup & Status Filter Row */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <select
            aria-label="Filter by practical batch"
            value={subgroupId}
            onChange={(e) => setSubgroupId(e.target.value)}
            className="px-2.5 py-1.5 border border-[#D5DBD7] rounded bg-white"
          >
            <option value="all">All batches</option>
            {subgroups.map((sg: any) => (
              <option key={sg.id} value={sg.id}>
                {sg.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by student status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 border border-[#D5DBD7] rounded bg-white"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="on_hold">On hold</option>
          </select>
        </div>
      </section>

      {/* Mobile Student Cards List */}
      <section className="space-y-2.5" data-testid="faculty-app-student-list">
        {loading ? (
          <div className="p-6 bg-white rounded-md border border-[#D5DBD7] text-center text-xs text-[#5D676E]">
            Loading student cards...
          </div>
        ) : students.length === 0 ? (
          <div className="p-6 bg-white rounded-md border border-[#D5DBD7] text-center text-xs text-[#5D676E]">
            No students matched your section or batch filter.
          </div>
        ) : (
          students.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => openMobileProfile(String(st.id))}
              className="w-full p-3.5 bg-white rounded-md border border-[#D5DBD7] hover:border-[#1E3A5F] text-left flex items-center justify-between gap-3 transition-colors"
              data-testid={`faculty-app-student-card-${st.id}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={st.photo_preview_url}
                  alt={st.full_name}
                  className="h-11 w-11 rounded-full border border-[#23362F] shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-bold text-sm text-[#22272B] truncate">{st.full_name}</div>
                  <div className="text-xs text-[#5D676E] truncate">
                    Roll {st.roll_no || '—'} · {st.section_name || 'Unassigned'}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 mt-1">
                    <span className="font-mono text-[11px] text-[#5D676E]">{st.admission_no}</span>
                    {st.latest_cgpa && <Badge variant="info">CGPA {st.latest_cgpa}</Badge>}
                  </div>
                </div>
              </div>
              <span className="text-xs font-semibold text-[#1E3A5F] shrink-0">View →</span>
            </button>
          ))
        )}
      </section>

      {/* Mobile Student Details Drawer */}
      <SideSheet
        isOpen={Boolean(selectedStudent)}
        onClose={() => setSelectedStudent(null)}
        title={selectedStudent ? selectedStudent.full_name : 'Student details'}
        subtitle={selectedStudent ? `${selectedStudent.admission_no} · Roll ${selectedStudent.roll_no || '—'}` : ''}
      >
        {selectedStudent && (
          <div className="space-y-4 text-xs" data-testid="faculty-app-profile-sheet">
            <div className="flex items-center gap-3 p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7]">
              <img
                src={selectedStudent.photo?.enlarged_url}
                alt={selectedStudent.full_name}
                className="h-16 w-16 rounded-md border border-[#23362F]"
              />
              <div className="space-y-1">
                <div className="font-bold text-sm text-[#22272B]">{selectedStudent.full_name}</div>
                <div className="text-[#5D676E]">
                  {selectedStudent.enrollments?.[0]?.program_name || 'Program'} ·{' '}
                  {selectedStudent.enrollments?.[0]?.section_name || ''}
                </div>
                <div className="text-[#5D676E]">{selectedStudent.phone || selectedStudent.email || ''}</div>
              </div>
            </div>

            {selectedStudent.fee_summary?.visible && (
              <div className="p-3 rounded border border-[#D5DBD7] flex items-center justify-between">
                <span className="text-[#5D676E]">Fee pending balance:</span>
                <strong className="text-[#22272B]">₹{selectedStudent.fee_summary.pending_balance}</strong>
              </div>
            )}

            {(selectedStudent.assessment_results?.term_results || []).length > 0 && (
              <div className="p-3 rounded border border-[#D5DBD7] space-y-1">
                <div className="font-bold text-[#23362F]">Assessment results</div>
                {selectedStudent.assessment_results.term_results.map((tr: any) => (
                  <div key={tr.id} className="flex justify-between">
                    <span>{tr.term_name}</span>
                    <span className="font-semibold text-[#1E3A5F]">
                      SGPA {tr.sgpa} · CGPA {tr.cgpa}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleQuickDiarySubmit} className="p-3 rounded border border-[#D5DBD7] space-y-2">
              <div className="font-bold text-[#23362F]">Quick mentor diary note</div>
              <textarea
                rows={2}
                value={quickDiaryNote}
                onChange={(e) => setQuickDiaryNote(e.target.value)}
                placeholder="Send quick remark to student & parent..."
                className="w-full p-2 border border-[#D5DBD7] rounded"
              />
              <Button type="submit" variant="primary" size="sm" className="w-full">
                Post diary remark
              </Button>
            </form>
          </div>
        )}
      </SideSheet>
    </div>
  );
}
