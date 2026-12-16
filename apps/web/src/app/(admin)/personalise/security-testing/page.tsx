'use client';

import React, { useState, useEffect } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';

export default function PersonaliseSecurityTestingPage() {
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const runProbe = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/personalise/security-testing/compliance');
      if (!res.ok) {
        throw new Error('Failed to run Student & Faculty security and compliance probes');
      }
      setReport(await res.json());
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runProbe();
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Personalise – Student & Faculty Security & Compliance Testing"
        purpose="Student Side and Faculty Side Security and Compliance Enhancement: verify self-service boundaries, student digital signature restrictions, bcrypt hashing, session revocation, upload MIME guards, and PostgreSQL RLS"
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.location.href = '/personalise';
                }
              }}
            >
              &larr; Back to Personalise
            </Button>
            <Button variant="primary" size="md" onClick={runProbe} disabled={loading}>
              {loading ? 'Running Probes...' : 'Re-run Compliance Probes'}
            </Button>
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="p-4 bg-[#FCE9E7] border border-[#B42318] text-[#B42318] rounded-md text-sm"
        >
          <strong>Error:</strong> {error}
        </div>
      )}

      {report && (
        <div className="bg-white border border-[#D5DBD7] rounded-md p-6 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b border-[#D5DBD7] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-[#22272B]">Compliance Verdict</h2>
                <Badge variant={report.overallStatus === 'COMPLIANT' ? 'success' : 'danger'}>
                  {report.overallStatus}
                </Badge>
              </div>
              <p className="text-xs text-[#5D676E] mt-1">
                Audited at:{' '}
                {new Date(report.timestamp).toLocaleString('en-GB', {
                  timeZone: 'Asia/Kolkata',
                })}
              </p>
            </div>
          </div>

          <div className="divide-y divide-[#D5DBD7]">
            {(report.checks || []).map((chk: any) => (
              <div key={chk.id} className="py-4 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#22272B]">{chk.title}</span>
                  <Badge variant={chk.status === 'PASS' ? 'success' : 'danger'}>{chk.status}</Badge>
                </div>
                <p className="text-xs text-[#5D676E]">{chk.description}</p>
                <p className="text-xs font-mono text-[#1E3A5F]">{chk.details}</p>
              </div>
            ))}
          </div>

          {report.roleMatrix && report.roleMatrix.length > 0 && (
            <div className="border-t border-[#D5DBD7] pt-4">
              <h3 className="text-sm font-bold text-[#22272B] mb-2">
                Personalise Role & Permission Matrix
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {report.roleMatrix.map((rm: any) => (
                  <div
                    key={rm.code}
                    className="p-3 bg-[#F4F6F3] border border-[#D5DBD7] rounded text-xs"
                  >
                    <div className="font-bold text-[#22272B]">{rm.name}</div>
                    <div className="text-[#5D676E] font-mono">{rm.code}</div>
                    <div className="mt-1 text-[#1E3A5F] font-semibold">
                      {rm.personalise_permission_count} personalise permission(s)
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
