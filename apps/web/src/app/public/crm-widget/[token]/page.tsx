'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Button, Badge } from '@campus-erp/ui';

export default function PublicCrmWidgetPage() {
  const params = useParams();
  const token = String(params?.token || '');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [widgetData, setWidgetData] = useState<any>(null);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    applicant_name: '',
    country_code: '+91',
    phone: '',
    email: '',
    program_id: '',
    city: '',
  });

  useEffect(() => {
    if (!token) return;
    fetch(`/api/v1/admission-crm/public/widgets/${encodeURIComponent(token)}`)
      .then(async (r) => {
        if (!r.ok) {
          const b = await r.json().catch(() => ({}));
          throw new Error(b.message || 'Admission enquiry widget is unavailable.');
        }
        return r.json();
      })
      .then((d) => setWidgetData(d))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch(`/api/v1/admission-crm/public/widgets/${encodeURIComponent(token)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          program_id: form.program_id || undefined,
        }),
      });
      const b = await res.json();
      if (!res.ok) throw new Error(b.message || 'Submission failed');
      setSubmittedMsg(b.confirmation_message || 'Enquiry submitted! Our counsellor will reach out shortly.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F6F3] flex items-center justify-center p-4 text-sm text-[#5D676E]">
        Loading admission enquiry form...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F3] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#D5DBD7] rounded-lg shadow-sm p-6 space-y-4">
        <div className="border-b border-[#D5DBD7] pb-3">
          <Badge variant="info">{widgetData?.institution?.name || 'Campus ERP'}</Badge>
          <h1 className="text-lg font-bold text-[#22272B] mt-2">
            {widgetData?.widget?.title || 'Admission Counselling Enquiry'}
          </h1>
          <p className="text-xs text-[#5D676E]">
            Share your details to connect with an admission counsellor.
          </p>
        </div>

        {error && (
          <div role="alert" className="bg-[#FCE9E7] text-[#B42318] border border-[#F7BCB6] p-3 rounded text-xs">
            {error}
          </div>
        )}

        {submittedMsg ? (
          <div className="bg-[#E5F3EB] text-[#1F7A4D] border border-[#B7DFC9] p-4 rounded text-sm font-medium">
            {submittedMsg}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">Full name *</label>
              <input
                required
                type="text"
                value={form.applicant_name}
                onChange={(e) => setForm((p) => ({ ...p, applicant_name: e.target.value }))}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-semibold text-[#22272B] mb-1">Code</label>
                <select
                  value={form.country_code}
                  onChange={(e) => setForm((p) => ({ ...p, country_code: e.target.value }))}
                  className="w-full border border-[#D5DBD7] rounded px-2 py-2 text-sm bg-white"
                >
                  <option value="+91">+91</option>
                  <option value="+971">+971</option>
                  <option value="+1">+1</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-[#22272B] mb-1">Mobile number *</label>
                <input
                  required
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">Email address</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">Preferred programme</label>
              <select
                value={form.program_id}
                onChange={(e) => setForm((p) => ({ ...p, program_id: e.target.value }))}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm bg-white"
              >
                <option value="">Select programme</option>
                {(widgetData?.programs || []).map((pr: any) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.code} — {pr.name}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" className="w-full">
              {widgetData?.widget?.config?.button_label || 'Request counselling callback'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
