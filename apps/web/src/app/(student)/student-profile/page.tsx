'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';

export default function StudentWebProfilePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [profileData, setProfileData] = useState<any>(null);
  const [formChanges, setFormChanges] = useState<Record<string, string>>({});

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/admissions/student-web/profile');
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Unable to load student profile');
      setProfileData(body);
      const st = body.student || {};
      setFormChanges({
        phone: st.phone || '',
        email: st.email || '',
        regional_name: st.extra?.regional_name || '',
        blood_group: st.extra?.blood_group || 'A+',
        abc_id: st.abc_id || '',
        district: st.address?.district || '',
        emergency_phone: st.extra?.emergency_phone || '',
      });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleSubmitProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/v1/admissions/student-web/profile/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ changes: formChanges }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Failed to submit profile update request');
      setSuccessMsg(`Profile update request #${body.id} submitted for Admissions Office approval.`);
      loadProfile();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-8 text-center text-sm text-[#5D676E]">
        Loading your student profile...
      </div>
    );
  }

  const student = profileData?.student;
  const template = profileData?.template;
  const sections: any[] = template?.fields?.sections || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Student Profile"
        purpose="View your official admission record, complete assigned profile template sections, and request profile updates."
      />

      {error && (
        <div role="alert" className="bg-[#FCE9E7] border border-[#F7BCB6] text-[#B42318] p-3 rounded-lg text-sm">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="bg-[#E5F3EB] border border-[#B7DFC9] text-[#1F7A4D] p-3 rounded-lg text-sm">
          {successMsg}
        </div>
      )}

      {/* Official Admission Summary */}
      {student && (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div>
            <div className="text-xs text-[#5D676E]">Student Name</div>
            <div className="font-bold text-[#22272B]">
              {student.first_name} {student.last_name || ''}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#5D676E]">Admission No / GRN</div>
            <div className="font-semibold text-[#1E3A5F]">
              {student.admission_no} • {student.grn_no || '—'}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#5D676E]">PRN / ABC ID</div>
            <div className="font-medium text-[#22272B]">
              {student.prn || '—'} • {student.abc_id || '—'}
            </div>
          </div>
        </div>
      )}

      {/* Configurable Profile Flow Form */}
      <form
        onSubmit={handleSubmitProfileUpdate}
        className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-5 text-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
          <div>
            <h2 className="font-bold text-base text-[#22272B]">
              {template?.name || 'Student Profile Details'}
            </h2>
            <p className="text-xs text-[#5D676E]">
              Changes are routed through the Admissions approval workflow before updating permanent records.
            </p>
          </div>
          <Badge variant="info">Student Web Profile Flow</Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#5D676E] mb-1">Mobile Number</label>
            <input
              value={formChanges.phone || ''}
              onChange={(e) => setFormChanges((p) => ({ ...p, phone: e.target.value }))}
              className="w-full border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5D676E] mb-1">Email Address</label>
            <input
              type="email"
              value={formChanges.email || ''}
              onChange={(e) => setFormChanges((p) => ({ ...p, email: e.target.value }))}
              className="w-full border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>
        </div>

        {sections.map((sec: any) => (
          <div key={sec.id} className="space-y-3 pt-2 border-t border-[#F4F6F3]">
            <h3 className="font-semibold text-xs uppercase tracking-wide text-[#1E3A5F]">{sec.title}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(sec.fields || []).map((f: any) => (
                <div key={f.key}>
                  <label className="block text-xs font-medium text-[#5D676E] mb-1">{f.label}</label>
                  {f.field_type === 'select' ? (
                    <select
                      value={formChanges[f.key] || ''}
                      onChange={(e) => setFormChanges((p) => ({ ...p, [f.key]: e.target.value }))}
                      className="w-full border border-[#D5DBD7] rounded px-3 py-2 bg-white"
                    >
                      {(f.options || ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-']).map((opt: string) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      value={formChanges[f.key] || ''}
                      onChange={(e) => setFormChanges((p) => ({ ...p, [f.key]: e.target.value }))}
                      className="w-full border border-[#D5DBD7] rounded px-3 py-2"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}

        <div className="flex justify-end pt-2">
          <Button type="submit" variant="primary">
            Request profile update
          </Button>
        </div>
      </form>

      {/* Change Request Approval History */}
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
        <h3 className="font-bold text-sm text-[#22272B]">Profile change approval history</h3>
        {(profileData?.change_requests || []).length === 0 ? (
          <p className="text-xs text-[#5D676E]">No profile update requests submitted yet.</p>
        ) : (
          <div className="space-y-2 text-xs">
            {profileData.change_requests.map((cr: any) => (
              <div key={cr.id} className="border border-[#D5DBD7] rounded p-3 flex flex-wrap justify-between gap-2">
                <div>
                  <div className="font-medium text-[#22272B]">Request #{cr.id} • {cr.created_at_ist}</div>
                  <div className="text-[#5D676E] font-mono mt-0.5">{JSON.stringify(cr.changes)}</div>
                </div>
                <Badge
                  variant={
                    cr.status === 'approved' ? 'success' : cr.status === 'rejected' ? 'danger' : 'attention'
                  }
                >
                  {cr.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Assigned Student Applications */}
      {(profileData?.assigned_applications || []).length > 0 && (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
          <h3 className="font-bold text-sm text-[#22272B]">Assigned student applications</h3>
          <div className="space-y-2 text-xs">
            {profileData.assigned_applications.map((app: any) => (
              <div
                key={app.assignment_id}
                className="border border-[#D5DBD7] rounded p-3 flex items-center justify-between"
              >
                <div>
                  <div className="font-semibold text-[#22272B]">{app.title}</div>
                  <div className="text-[#5D676E]">Due on: {app.due_on_ist || 'Open'}</div>
                </div>
                <Badge variant={app.submission_status ? 'success' : 'attention'}>
                  {app.submission_status || 'Assigned'}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
