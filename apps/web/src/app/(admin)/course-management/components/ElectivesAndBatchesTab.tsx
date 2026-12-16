'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Button, Badge } from '@campus-erp/ui';

interface ElectivesAndBatchesTabProps {
  offerings: any[];
  courses: any[];
  lookups: any;
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  downloadCsv: (url: string, filename: string) => Promise<void>;
  onRefreshParent: () => Promise<void>;
}

export function ElectivesAndBatchesTab({
  offerings,
  courses,
  lookups,
  apiAction,
  downloadCsv,
  onRefreshParent,
}: ElectivesAndBatchesTabProps) {
  const theoryElectiveOfferings = offerings.filter((o) => o.course_kind === 'theory' && o.is_elective);
  const practicalOfferings = offerings.filter((o) => o.course_kind === 'practical');

  const [selectedElectiveOfferingId, setSelectedElectiveOfferingId] = useState<string>('');
  const [electiveSearch, setElectiveSearch] = useState('');
  const [electiveRegistrations, setElectiveRegistrations] = useState<any[]>([]);
  const [selectedStudentIdsForElective, setSelectedStudentIdsForElective] = useState<string[]>([]);
  const [attemptType, setAttemptType] = useState<'regular' | 'backlog' | 'improvement'>('regular');

  // Elective Course Groups (CBCS Baskets)
  const [courseGroups, setCourseGroups] = useState<any[]>([]);
  const [groupName, setGroupName] = useState('');
  const [groupTermId, setGroupTermId] = useState('');
  const [groupSectionId, setGroupSectionId] = useState('');
  const [groupMinSelect, setGroupMinSelect] = useState('1');
  const [groupMaxSelect, setGroupMaxSelect] = useState('1');
  const [groupCourseIds, setGroupCourseIds] = useState<string[]>([]);

  // Practical Batches (Elective & Regular Practical Courses)
  const [selectedPracticalOfferingId, setSelectedPracticalOfferingId] = useState<string>('');
  const [practicalBatches, setPracticalBatches] = useState<any[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [batchMembers, setBatchMembers] = useState<any[]>([]);
  const [newBatchName, setNewBatchName] = useState('');
  const [newBatchFacultyId, setNewBatchFacultyId] = useState('');
  const [selectedStudentIdsForBatch, setSelectedStudentIdsForBatch] = useState<string[]>([]);

  useEffect(() => {
    if (!selectedElectiveOfferingId && theoryElectiveOfferings[0]?.id) {
      setSelectedElectiveOfferingId(theoryElectiveOfferings[0].id);
    }
  }, [theoryElectiveOfferings, selectedElectiveOfferingId]);

  useEffect(() => {
    const elecPracticals = practicalOfferings.filter((o) => o.is_elective);
    const preferred = elecPracticals[0] || practicalOfferings[0];
    if (!selectedPracticalOfferingId && preferred?.id) {
      setSelectedPracticalOfferingId(preferred.id);
    }
  }, [practicalOfferings, selectedPracticalOfferingId]);

  const loadElectiveStudents = useCallback(async () => {
    if (!selectedElectiveOfferingId) {
      setElectiveRegistrations([]);
      return;
    }
    const qs = new URLSearchParams({ offering_id: selectedElectiveOfferingId });
    if (electiveSearch.trim()) qs.set('search', electiveSearch.trim());
    const res = await fetch(`/api/v1/course-management/course-registrations?${qs.toString()}`, {
      credentials: 'include',
    });
    if (res.ok) {
      const json = await res.json();
      setElectiveRegistrations(json.data || []);
    }
  }, [selectedElectiveOfferingId, electiveSearch]);

  const loadCourseGroups = useCallback(async () => {
    const res = await fetch('/api/v1/course-management/course-groups', { credentials: 'include' });
    if (res.ok) {
      const json = await res.json();
      setCourseGroups(json.data || []);
    }
  }, []);

  const loadPracticalBatches = useCallback(async () => {
    if (!selectedPracticalOfferingId) {
      setPracticalBatches([]);
      return;
    }
    const res = await fetch(
      `/api/v1/course-management/offering-batches?offering_id=${encodeURIComponent(selectedPracticalOfferingId)}`,
      { credentials: 'include' }
    );
    if (res.ok) {
      const json = await res.json();
      const rows = json.data || [];
      setPracticalBatches(rows);
      if (rows.length > 0 && !rows.some((b: any) => b.id === selectedBatchId)) {
        setSelectedBatchId(rows[0].id);
      } else if (rows.length === 0) {
        setSelectedBatchId('');
      }
    }
  }, [selectedPracticalOfferingId, selectedBatchId]);

  const loadBatchMembers = useCallback(async () => {
    if (!selectedBatchId) {
      setBatchMembers([]);
      return;
    }
    const res = await fetch(
      `/api/v1/course-management/offering-batch-members?batch_id=${encodeURIComponent(selectedBatchId)}`,
      { credentials: 'include' }
    );
    if (res.ok) {
      const json = await res.json();
      setBatchMembers(json.data || []);
    }
  }, [selectedBatchId]);

  useEffect(() => {
    loadElectiveStudents();
  }, [loadElectiveStudents]);

  useEffect(() => {
    loadCourseGroups();
  }, [loadCourseGroups]);

  useEffect(() => {
    loadPracticalBatches();
  }, [loadPracticalBatches]);

  useEffect(() => {
    loadBatchMembers();
  }, [loadBatchMembers]);

  const handleAddStudentsToTheoryElective = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedElectiveOfferingId || selectedStudentIdsForElective.length === 0) return;
    await apiAction(
      '/api/v1/course-management/course-registrations',
      'POST',
      {
        offering_id: selectedElectiveOfferingId,
        student_ids: selectedStudentIdsForElective,
        attempt_type: attemptType,
      },
      `Enrolled ${selectedStudentIdsForElective.length} student(s) into theory elective course.`
    );
    setSelectedStudentIdsForElective([]);
    await loadElectiveStudents();
    await onRefreshParent();
  };

  const handleRemoveElectiveRegistration = async (regId: string) => {
    await apiAction(
      `/api/v1/course-management/course-registrations/${regId}`,
      'DELETE',
      undefined,
      'Removed student from theory elective course.'
    );
    await loadElectiveStudents();
    await onRefreshParent();
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPracticalOfferingId || !newBatchName.trim()) return;
    const created = await apiAction(
      '/api/v1/course-management/offering-batches',
      'POST',
      {
        offering_id: selectedPracticalOfferingId,
        name: newBatchName.trim(),
        employee_id: newBatchFacultyId || null,
      },
      `Created practical batch '${newBatchName.trim()}'.`
    );
    setNewBatchName('');
    setNewBatchFacultyId('');
    await loadPracticalBatches();
    if (created?.id) setSelectedBatchId(created.id);
    await onRefreshParent();
  };

  const handleAddStudentsToPracticalBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId || selectedStudentIdsForBatch.length === 0) return;
    await apiAction(
      '/api/v1/course-management/offering-batch-members',
      'POST',
      {
        batch_id: selectedBatchId,
        student_ids: selectedStudentIdsForBatch,
      },
      `Added ${selectedStudentIdsForBatch.length} student(s) to elective practical batch.`
    );
    setSelectedStudentIdsForBatch([]);
    await loadPracticalBatches();
    await loadBatchMembers();
    await onRefreshParent();
  };

  const handleRemoveBatchMember = async (batchId: string, studentId: string) => {
    await apiAction(
      `/api/v1/course-management/offering-batch-members/${batchId}/${studentId}`,
      'DELETE',
      undefined,
      'Removed student from practical batch.'
    );
    await loadPracticalBatches();
    await loadBatchMembers();
  };

  const handleCreateCourseGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    await apiAction(
      '/api/v1/course-management/course-groups',
      'POST',
      {
        name: groupName.trim(),
        term_id: groupTermId || null,
        section_id: groupSectionId || null,
        min_select: Number(groupMinSelect) || 1,
        max_select: Number(groupMaxSelect) || 1,
        course_ids: groupCourseIds,
      },
      `Created CBCS elective basket '${groupName.trim()}'.`
    );
    setGroupName('');
    setGroupCourseIds([]);
    await loadCourseGroups();
    await onRefreshParent();
  };

  const studentsList: any[] = lookups?.students || [];
  const employeesList: any[] = lookups?.employees || [];
  const termsList: any[] = lookups?.terms || [];
  const sectionsList: any[] = lookups?.sections || [];

  return (
    <div data-testid="courses-electives-batches-panel" className="space-y-6">
      {/* SECTION A: THEORY ELECTIVE STUDENTS */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-b border-[#D5DBD7] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Theory Elective Course Students (View &amp; Add Students)
            </h2>
            <p className="text-xs text-[#5D676E]">
              View enrolled students of any theory elective subject and enroll students individually or in bulk.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="theory-elective-select" className="text-xs font-medium text-[#5D676E]">
              Theory elective:
            </label>
            <select
              id="theory-elective-select"
              value={selectedElectiveOfferingId}
              onChange={(e) => setSelectedElectiveOfferingId(e.target.value)}
              className="rounded border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm text-[#22272B] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
            >
              {theoryElectiveOfferings.length === 0 && <option value="">No theory elective offerings yet</option>}
              {theoryElectiveOfferings.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.course_code} — {o.course_title} ({o.term_name}
                  {o.section_name ? ` · ${o.section_name}` : ''})
                </option>
              ))}
            </select>
            {selectedElectiveOfferingId && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  downloadCsv(
                    `/api/v1/course-management/course-registrations/export?offering_id=${selectedElectiveOfferingId}`,
                    'theory_elective_students.csv'
                  )
                }
              >
                Export students CSV
              </Button>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Add Students to Theory Elective Form */}
          <form onSubmit={handleAddStudentsToTheoryElective} className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#22272B]">Add students to theory elective</h3>
            <div>
              <label htmlFor="elective-attempt-type" className="block text-xs font-medium text-[#5D676E] mb-1">
                Attempt type
              </label>
              <select
                id="elective-attempt-type"
                value={attemptType}
                onChange={(e) => setAttemptType(e.target.value as any)}
                className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm text-[#22272B]"
              >
                <option value="regular">Regular</option>
                <option value="backlog">Backlog</option>
                <option value="improvement">Improvement</option>
              </select>
            </div>
            <div>
              <span className="block text-xs font-medium text-[#5D676E] mb-1">
                Select students ({selectedStudentIdsForElective.length} chosen)
              </span>
              <div className="max-h-44 overflow-y-auto rounded border border-[#D5DBD7] bg-white p-2 space-y-1.5">
                {studentsList.length === 0 ? (
                  <p className="text-xs text-[#5D676E]">No active students found.</p>
                ) : (
                  studentsList.map((st) => {
                    const checked = selectedStudentIdsForElective.includes(st.id);
                    return (
                      <label key={st.id} className="flex items-center gap-2 text-xs text-[#22272B] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedStudentIdsForElective((prev) => [...prev, st.id]);
                            } else {
                              setSelectedStudentIdsForElective((prev) => prev.filter((id) => id !== st.id));
                            }
                          }}
                        />
                        <span>
                          {st.roll_no ? `${st.roll_no} · ` : ''}
                          {st.full_name} ({st.admission_no})
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={!selectedElectiveOfferingId || selectedStudentIdsForElective.length === 0}
            >
              Add students to theory elective
            </Button>
          </form>

          {/* View Students of Theory Elective Table */}
          <div className="lg:col-span-2 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="search"
                value={electiveSearch}
                onChange={(e) => setElectiveSearch(e.target.value)}
                placeholder="Search student name, roll no, or admission no..."
                aria-label="Search theory elective students"
                className="w-full sm:w-72 rounded border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B]"
              />
              <Badge variant="info">{electiveRegistrations.length} enrolled</Badge>
            </div>

            <div className="overflow-x-auto rounded border border-[#D5DBD7]">
              <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
                <thead className="bg-[#F4F6F3] text-left font-semibold text-[#22272B]">
                  <tr>
                    <th className="px-3 py-2">Roll / Admission No</th>
                    <th className="px-3 py-2">Student Name</th>
                    <th className="px-3 py-2">Attempt</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7] bg-white">
                  {electiveRegistrations.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-6 text-center text-[#5D676E]">
                        No students enrolled in this theory elective yet. Select students on the left to enroll them.
                      </td>
                    </tr>
                  ) : (
                    electiveRegistrations.map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2 font-medium text-[#22272B]">
                          {r.roll_no ? `${r.roll_no} / ` : ''}
                          {r.admission_no}
                        </td>
                        <td className="px-3 py-2 text-[#22272B]">{r.student_name}</td>
                        <td className="px-3 py-2">
                          <Badge variant="neutral">{r.attempt_type}</Badge>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveElectiveRegistration(r.id)}
                            className="text-xs font-medium text-[#B42318] hover:underline focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] rounded px-1"
                          >
                            Remove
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

      {/* SECTION B: ELECTIVE PRACTICAL COURSE BATCHES & BATCH MEMBERS */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-b border-[#D5DBD7] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Elective Practical Course Batches &amp; Batch Students
            </h2>
            <p className="text-xs text-[#5D676E]">
              Create lab batches for elective and regular practical courses, assign lab faculty, and allocate students to batches.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="practical-offering-select" className="text-xs font-medium text-[#5D676E]">
              Practical course:
            </label>
            <select
              id="practical-offering-select"
              value={selectedPracticalOfferingId}
              onChange={(e) => setSelectedPracticalOfferingId(e.target.value)}
              className="rounded border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm text-[#22272B]"
            >
              {practicalOfferings.length === 0 && <option value="">No practical offerings yet</option>}
              {practicalOfferings.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.course_code} — {o.course_title} ({o.is_elective ? 'Elective Practical' : 'Regular Practical'})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Add Batch for Elective Practical Course */}
          <div className="space-y-4">
            <form onSubmit={handleCreateBatch} className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-4 space-y-3">
              <h3 className="text-sm font-semibold text-[#22272B]">Add batch for elective practical course</h3>
              <div>
                <label htmlFor="new-batch-name" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Batch name
                </label>
                <input
                  id="new-batch-name"
                  type="text"
                  required
                  value={newBatchName}
                  onChange={(e) => setNewBatchName(e.target.value)}
                  placeholder="e.g. Elective Lab Batch P3"
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm text-[#22272B]"
                />
              </div>
              <div>
                <label htmlFor="new-batch-faculty" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Lab faculty (optional)
                </label>
                <select
                  id="new-batch-faculty"
                  value={newBatchFacultyId}
                  onChange={(e) => setNewBatchFacultyId(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm text-[#22272B]"
                >
                  <option value="">Unassigned</option>
                  {employeesList.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.full_name} ({emp.employee_code})
                    </option>
                  ))}
                </select>
              </div>
              <Button type="submit" variant="primary" size="sm" disabled={!selectedPracticalOfferingId || !newBatchName.trim()}>
                Create practical batch
              </Button>
            </form>

            {/* Add Students to Selected Practical Batch */}
            <form
              onSubmit={handleAddStudentsToPracticalBatch}
              className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-4 space-y-3"
            >
              <h3 className="text-sm font-semibold text-[#22272B]">Add students to practical batch</h3>
              <div>
                <label htmlFor="target-batch-select" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Target batch
                </label>
                <select
                  id="target-batch-select"
                  value={selectedBatchId}
                  onChange={(e) => setSelectedBatchId(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm text-[#22272B]"
                >
                  {practicalBatches.length === 0 && <option value="">Create a batch first</option>}
                  {practicalBatches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.member_count ?? 0} students)
                    </option>
                  ))}
                </select>
              </div>
              <div className="max-h-40 overflow-y-auto rounded border border-[#D5DBD7] bg-white p-2 space-y-1.5">
                {studentsList.map((st) => {
                  const checked = selectedStudentIdsForBatch.includes(st.id);
                  return (
                    <label key={st.id} className="flex items-center gap-2 text-xs text-[#22272B] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedStudentIdsForBatch((prev) => [...prev, st.id]);
                          } else {
                            setSelectedStudentIdsForBatch((prev) => prev.filter((id) => id !== st.id));
                          }
                        }}
                      />
                      <span>
                        {st.roll_no ? `${st.roll_no} · ` : ''}
                        {st.full_name} ({st.admission_no})
                      </span>
                    </label>
                  );
                })}
              </div>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!selectedBatchId || selectedStudentIdsForBatch.length === 0}
              >
                Add students to batch
              </Button>
            </form>
          </div>

          {/* Batches & Members Display */}
          <div className="lg:col-span-2 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {practicalBatches.length === 0 ? (
                <div className="col-span-2 rounded border border-dashed border-[#D5DBD7] p-6 text-center text-sm text-[#5D676E]">
                  No practical batches created for this course yet. Use the form on the left to add a batch.
                </div>
              ) : (
                practicalBatches.map((b) => {
                  const isSel = b.id === selectedBatchId;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedBatchId(b.id)}
                      className={`text-left rounded-lg border p-3.5 transition ${
                        isSel
                          ? 'border-[#1E3A5F] bg-[#E6ECF3]/60 ring-1 ring-[#1E3A5F]'
                          : 'border-[#D5DBD7] bg-white hover:bg-[#F4F6F3]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-[#22272B]">{b.name}</span>
                        <Badge variant="info">{b.member_count ?? 0} students</Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#5D676E]">
                        Lab faculty: {b.faculty_name || 'Not assigned'}
                      </p>
                    </button>
                  );
                })
              )}
            </div>

            <div className="overflow-x-auto rounded border border-[#D5DBD7]">
              <div className="flex items-center justify-between bg-[#F4F6F3] px-3 py-2 border-b border-[#D5DBD7]">
                <span className="text-xs font-semibold text-[#22272B]">
                  Batch students ({batchMembers.length})
                </span>
                {selectedBatchId && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        `/api/v1/course-management/offering-batch-members/export?batch_id=${selectedBatchId}`,
                        'practical_batch_students.csv'
                      )
                    }
                    className="text-xs font-medium text-[#1E3A5F] hover:underline"
                  >
                    Export batch CSV
                  </button>
                )}
              </div>
              <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
                <thead className="bg-[#F4F6F3] text-left font-semibold text-[#22272B]">
                  <tr>
                    <th className="px-3 py-2">Batch</th>
                    <th className="px-3 py-2">Admission / Roll No</th>
                    <th className="px-3 py-2">Student Name</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7] bg-white">
                  {batchMembers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-5 text-center text-[#5D676E]">
                        No students assigned to this practical batch yet.
                      </td>
                    </tr>
                  ) : (
                    batchMembers.map((m) => (
                      <tr key={`${m.batch_id}-${m.student_id}`}>
                        <td className="px-3 py-2 font-medium text-[#22272B]">{m.batch_name}</td>
                        <td className="px-3 py-2 text-[#5D676E]">
                          {m.roll_no ? `${m.roll_no} / ` : ''}
                          {m.admission_no}
                        </td>
                        <td className="px-3 py-2 text-[#22272B]">{m.student_name}</td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveBatchMember(m.batch_id, m.student_id)}
                            className="text-xs font-medium text-[#B42318] hover:underline"
                          >
                            Remove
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

      {/* SECTION C: CBCS ELECTIVE COURSE GROUPS (course_group & course_group_item) */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5">
        <h2 className="text-base font-semibold text-[#22272B]">CBCS Elective Course Groups (Baskets)</h2>
        <p className="text-xs text-[#5D676E] mb-4">
          Group elective courses into semester/division baskets with minimum and maximum selection rules.
        </p>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form onSubmit={handleCreateCourseGroup} className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#22272B]">Create elective course group</h3>
            <div>
              <label htmlFor="cg-name" className="block text-xs font-medium text-[#5D676E] mb-1">
                Basket / group name
              </label>
              <input
                id="cg-name"
                type="text"
                required
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="e.g. Open Elective Basket II"
                className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="cg-term" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Semester
                </label>
                <select
                  id="cg-term"
                  value={groupTermId}
                  onChange={(e) => setGroupTermId(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">Any</option>
                  {termsList.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.academic_year_label})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cg-sec" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Group / section
                </label>
                <select
                  id="cg-sec"
                  value={groupSectionId}
                  onChange={(e) => setGroupSectionId(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">All sections</option>
                  {sectionsList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.program_code})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="cg-min" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Min select
                </label>
                <input
                  id="cg-min"
                  type="number"
                  min={0}
                  value={groupMinSelect}
                  onChange={(e) => setGroupMinSelect(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="cg-max" className="block text-xs font-medium text-[#5D676E] mb-1">
                  Max select
                </label>
                <input
                  id="cg-max"
                  type="number"
                  min={1}
                  value={groupMaxSelect}
                  onChange={(e) => setGroupMaxSelect(e.target.value)}
                  className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>
            <div>
              <span className="block text-xs font-medium text-[#5D676E] mb-1">Elective courses in basket</span>
              <div className="max-h-32 overflow-y-auto rounded border border-[#D5DBD7] bg-white p-2 space-y-1">
                {courses
                  .filter((c) => c.is_elective)
                  .map((c) => (
                    <label key={c.id} className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={groupCourseIds.includes(c.id)}
                        onChange={(e) => {
                          if (e.target.checked) setGroupCourseIds((prev) => [...prev, c.id]);
                          else setGroupCourseIds((prev) => prev.filter((id) => id !== c.id));
                        }}
                      />
                      <span>
                        {c.code} — {c.title}
                      </span>
                    </label>
                  ))}
              </div>
            </div>
            <Button type="submit" variant="primary" size="sm">
              Save elective group
            </Button>
          </form>

          <div className="lg:col-span-2 overflow-x-auto rounded border border-[#D5DBD7]">
            <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-left font-semibold text-[#22272B]">
                <tr>
                  <th className="px-3 py-2">Elective Basket</th>
                  <th className="px-3 py-2">Semester / Group</th>
                  <th className="px-3 py-2">Selection Rule</th>
                  <th className="px-3 py-2">Included Courses</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7] bg-white">
                {courseGroups.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-[#5D676E]">
                      No elective course baskets configured yet.
                    </td>
                  </tr>
                ) : (
                  courseGroups.map((cg) => (
                    <tr key={cg.id}>
                      <td className="px-3 py-2 font-medium text-[#22272B]">{cg.name}</td>
                      <td className="px-3 py-2 text-[#5D676E]">
                        {cg.term_name || 'All'} {cg.section_name ? `· ${cg.section_name}` : ''}
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant="neutral">
                          Choose {cg.min_select} to {cg.max_select}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-xs text-[#22272B]">
                        {Array.isArray(cg.courses) && cg.courses.length > 0
                          ? cg.courses.map((c: any) => `${c.code} (${c.credits} cr)`).join(', ')
                          : 'None'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
