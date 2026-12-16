'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Badge } from '@campus-erp/ui';

export default function StudentSyllabusWebAppPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [courses, setCourses] = useState<any[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [courseSyllabus, setCourseSyllabus] = useState<any>(null);

  const loadCourses = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/v1/syllabus/student/courses', { credentials: 'include' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.detail || body.message || `HTTP ${res.status}`);
      }
      const list = body.courses || [];
      setCourses(list);
      if (list.length > 0) {
        setSelectedCourseId((prev) => prev || list[0].id);
      }
    } catch (err: any) {
      setError(err.message || 'Could not load student course syllabus.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSelectedSyllabus = useCallback(async () => {
    if (!selectedCourseId) return;
    try {
      const res = await fetch(`/api/v1/syllabus/student/courses/${selectedCourseId}`, {
        credentials: 'include',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.detail || body.message || `HTTP ${res.status}`);
      }
      setCourseSyllabus(body);
    } catch (err: any) {
      setError(err.message || 'Could not load syllabus details.');
    }
  }, [selectedCourseId]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    loadSelectedSyllabus();
  }, [loadSelectedSyllabus]);

  return (
    <div data-testid="student-syllabus-webapp-panel" className="space-y-6">
      <PageHeader
        title="Course Syllabus & Outcomes"
        purpose="View syllabus units, topics, sub-topics, and published Course Outcomes (CO) and Learning Outcomes (LO) for your enrolled subjects."
      />

      {error && (
        <div role="alert" className="rounded-md border border-[#B42318] bg-[#FCE9E7] px-4 py-3 text-sm text-[#B42318]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-6 text-sm text-[#5D676E]">
          Loading enrolled course syllabi...
        </div>
      ) : (
        <>
          <div className="rounded-lg border border-[#D5DBD7] bg-white p-4 flex flex-wrap items-center gap-3">
            <label htmlFor="student-course-select" className="text-xs font-medium text-[#5D676E]">
              Select subject:
            </label>
            <select
              id="student-course-select"
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="rounded border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm font-medium text-[#22272B]"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.title} ({c.credits} cr)
                </option>
              ))}
            </select>
          </div>

          {courseSyllabus && (
            <div className="space-y-6">
              {/* COURSE OUTCOMES (CO) — shown only when co_visible is true */}
              {courseSyllabus.co_visible && (
                <section
                  data-testid="student-co-section"
                  className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-[#22272B]">Course Outcomes (CO)</h2>
                    <Badge variant="info">{(courseSyllabus.course_outcomes || []).length} outcomes</Badge>
                  </div>
                  <ul className="space-y-2 text-sm text-[#22272B]">
                    {(courseSyllabus.course_outcomes || []).map((co: any) => (
                      <li key={co.id} className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3">
                        <span className="font-semibold text-[#1E3A5F] mr-2">{co.code}</span>
                        <span>{co.statement}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* LEARNING OUTCOMES (LO) — shown only when lo_visible is true */}
              {courseSyllabus.lo_visible && (courseSyllabus.learning_outcomes || []).length > 0 && (
                <section
                  data-testid="student-lo-section"
                  className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3"
                >
                  <h2 className="text-base font-semibold text-[#22272B]">Learning Outcomes (LO)</h2>
                  <ul className="space-y-2 text-sm text-[#22272B]">
                    {(courseSyllabus.learning_outcomes || []).map((lo: any) => (
                      <li key={lo.id} className="rounded border border-[#D5DBD7] p-3">
                        <span className="font-semibold text-[#23362F] mr-2">{lo.code}</span>
                        {lo.co_code && <Badge variant="neutral">{lo.co_code}</Badge>}
                        <p className="mt-1 text-sm text-[#22272B]">{lo.statement}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* UNITS, TOPICS & SUBTOPICS */}
              <section className="space-y-4">
                {(courseSyllabus.units || []).map((u: any) => (
                  <div key={u.id} className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-2">
                      <h3 className="text-sm font-bold text-[#23362F]">
                        Unit {u.seq}: {u.title}
                      </h3>
                      {u.planned_hours && <Badge variant="neutral">{u.planned_hours} hrs</Badge>}
                    </div>
                    <ul className="space-y-2 text-sm text-[#22272B]">
                      {(u.topics || []).map((t: any) => (
                        <li key={t.id} className="space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-medium">
                              {u.seq}.{t.seq} {t.title}
                            </span>
                            {t.instructor_name && (
                              <span className="text-xs text-[#5D676E]">Instructor: {t.instructor_name}</span>
                            )}
                          </div>
                          {(t.subtopics || []).length > 0 && (
                            <ul className="pl-5 space-y-1 text-xs text-[#5D676E]">
                              {t.subtopics.map((st: any) => (
                                <li key={st.id}>
                                  ↳ {u.seq}.{t.seq}.{st.seq} {st.title}
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
