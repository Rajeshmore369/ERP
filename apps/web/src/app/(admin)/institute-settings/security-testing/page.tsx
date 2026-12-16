'use client';

import React, { useState, useEffect } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';

export default function SecurityTestingPage() {
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const runComplianceCheck = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/institute-settings/security-testing/faculty-compliance');
      if (!res.ok) {
        throw new Error('Failed to run security and compliance testing');
      }
      const data = await res.json();
      setReport(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runComplianceCheck();
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security & Compliance Testing"
        purpose="Faculty Side – Security and Compliance Enhancement: verify privilege separation, department scope isolation, and RLS enforcement"
        action={
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.location.href = '/institute-settings';
                }
              }}
            >
              &larr; Back to Settings
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={runComplianceCheck}
              disabled={loading}
            >
              {loading ? 'Running Probes...' : 'Re-run Compliance Probes'}
            </Button>
          </div>
        }
      />

      {error && (
        <div className="p-4 bg-[#FCE9E7] border border-[#B42318] text-[#B42318] rounded-md text-sm">
          <strong>Error:</strong> {error}
        </div>
      )}

      {report && (
        <div className="bg-white border border-[#D5DBD7] rounded-md p-6 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b border-[#D5DBD7] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-[#22272B]">
                  Compliance Verdict
                </h2>
                <Badge variant={report.overallStatus === 'COMPLIANT' ? 'success' : 'danger'}>
                  {report.overallStatus}
                </Badge>
              </div>
              <p className="text-xs text-[#5D676E] mt-1">
                Audited at: {new Date(report.timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
              </p>
            </div>
          </div>

          <div className="divide-y divide-[#D5DBD7]">
            {report.checks.map((chk: any) => (
              <div key={chk.id} className="py-4 flex flex-col md:flex-row justify-between md:items-center gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#22272B]">{chk.title}</span>
                    <Badge variant={chk.status === 'PASS' ? 'success' : 'danger'}>
                      {chk.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-[#5D676E]">{chk.description}</p>
                  <p className="text-xs font-mono text-[#1E3A5F]">{chk.details}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 bg-[#F4F6F3] rounded border border-[#D5DBD7] text-xs text-[#5D676E]">
            <strong>Security Architecture Guarantee:</strong>
            <p className="mt-1">
              Campus ERP enforces PostgreSQL Row-Level Security via <code className="text-[#1E3A5F]">set_config(&apos;app.institution_id&apos;, ...)</code> per transaction. Faculty and non-admin roles are restricted to their scoped department and cannot modify tenant profiles or platform-guarded fields.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
