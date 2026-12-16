'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Button, Badge } from '@campus-erp/ui';

export default function PublicAutonomousResultPage() {
  const params = useParams();
  const slug = String(params?.slug || '');

  const [meta, setMeta] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [prn, setPrn] = useState('');
  const [dob, setDob] = useState('');
  const [studentResult, setStudentResult] = useState<any | null>(null);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    fetch(`/api/v1/autonomous-exam/public/results/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(body.message || 'Published result link not found');
        setMeta(body);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [slug]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStudentResult(null);
    try {
      const res = await fetch(`/api/v1/autonomous-exam/public/results/${encodeURIComponent(slug)}/lookup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prn, dob: dob || undefined }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.message || 'Could not retrieve student result');
      setStudentResult(body);
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div data-testid="public-autonomous-result-page" className="min-h-screen bg-[#F4F6F3] p-4 sm:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="bg-[#23362F] text-white rounded-md p-6">
          <div className="text-xs uppercase tracking-wider text-[#E3A21A] font-semibold">
            Office of the Controller of Examinations — Public Result Portal
          </div>
          <h1 className="text-xl sm:text-2xl font-bold mt-1">
            {meta?.institution_name || 'Campus ERP Autonomous Institution'}
          </h1>
          {meta && (
            <p className="text-xs sm:text-sm text-[#E9EFEA] mt-1">
              {meta.title} • Session: {meta.exam_session_title} • Published: {meta.published_at_ddmmyyyy || '--'}
            </p>
          )}
        </header>

        {loading ? (
          <div className="bg-white border border-[#D5DBD7] rounded-md p-8 text-center text-sm text-[#5D676E]">
            Loading published examination result portal...
          </div>
        ) : (
          <>
            <form onSubmit={handleLookup} className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
              <h2 className="text-base font-semibold text-[#22272B]">
                Check Examination Result (PRN & Date of Birth Authentication)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-xs font-medium text-[#22272B]">
                  PRN / Admission Number *
                  <input
                    type="text"
                    required
                    placeholder="e.g. PRN000001"
                    value={prn}
                    onChange={(e) => setPrn(e.target.value)}
                    className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm mt-1 focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#22272B]">
                  Date of Birth (DD/MM/YYYY or YYYY-MM-DD)
                  <input
                    type="text"
                    placeholder="15/05/2006"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm mt-1 focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
                  />
                </label>
              </div>
              <Button type="submit" variant="primary" size="sm">
                View result
              </Button>
            </form>

            {error && (
              <div role="alert" className="bg-[#FCE9E7] border border-[#F7BCB6] text-[#B42318] px-4 py-3 rounded text-sm">
                {error}
              </div>
            )}

            {studentResult && (
              <section
                data-testid="public-result-statement"
                className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4"
              >
                <div className="flex flex-wrap justify-between items-start gap-2 border-b border-[#D5DBD7] pb-3">
                  <div>
                    <h3 className="text-lg font-bold text-[#22272B]">{studentResult.student?.student_name}</h3>
                    <p className="text-xs text-[#5D676E]">
                      PRN: {studentResult.student?.prn} • Admission No: {studentResult.student?.admission_no}
                    </p>
                  </div>
                  <div className="flex gap-3 text-xs">
                    <div className="bg-[#E6ECF3] text-[#1E3A5F] px-3 py-1.5 rounded font-semibold">
                      SGPA: {studentResult.summary?.sgpa}
                    </div>
                    <div className="bg-[#E5F3EB] text-[#1F7A4D] px-3 py-1.5 rounded font-semibold">
                      CGPA: {studentResult.summary?.cgpa}
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead className="bg-[#F4F6F3] text-[#5D676E] text-xs uppercase">
                      <tr>
                        <th className="py-2 px-3">Course</th>
                        <th className="py-2 px-3">Credits</th>
                        <th className="py-2 px-3">CIE</th>
                        <th className="py-2 px-3">ESE</th>
                        <th className="py-2 px-3">Raw Total</th>
                        <th className="py-2 px-3">Grace</th>
                        <th className="py-2 px-3">Grade</th>
                        <th className="py-2 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D5DBD7]">
                      {(studentResult.courses || []).map((c: any) => (
                        <tr key={c.course_code}>
                          <td className="py-2 px-3 font-medium">
                            {c.course_code} — {c.course_title}
                          </td>
                          <td className="py-2 px-3">{c.credits}</td>
                          <td className="py-2 px-3">{c.internal_marks}</td>
                          <td className="py-2 px-3">{c.external_marks}</td>
                          <td className="py-2 px-3">{c.total_marks}</td>
                          <td className="py-2 px-3">{c.grace_marks}</td>
                          <td className="py-2 px-3 font-bold">{c.grade}</td>
                          <td className="py-2 px-3">
                            <Badge variant={c.result === 'pass' ? 'success' : 'danger'}>
                              {c.result === 'pass' ? 'PASS' : 'FAIL'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
