'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Button, Badge } from '@campus-erp/ui';

function evaluateVisibilityRule(rule: any, answers: Record<string, any>): boolean {
  if (!rule || !rule.depends_on) return true;
  const actual = answers[rule.depends_on];
  switch (rule.operator) {
    case 'equals':
      return String(actual ?? '') === String(rule.value ?? '');
    case 'not_equals':
      return String(actual ?? '') !== String(rule.value ?? '');
    case 'in':
      return Array.isArray(rule.value)
        ? rule.value.map((x: any) => String(x)).includes(String(actual ?? ''))
        : false;
    case 'not_empty':
      return actual !== undefined && actual !== null && String(actual).trim().length > 0;
    case 'greater_than': {
      const aNum = Number(actual);
      const tNum = Number(rule.value);
      return Number.isFinite(aNum) && Number.isFinite(tNum) && aNum > tNum;
    }
    default:
      return true;
  }
}

export default function PublicFormRespondentPage() {
  const params = useParams();
  const slug = String(params?.slug || '');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formMeta, setFormMeta] = useState<any>(null);
  const [answers, setAnswers] = useState<Record<string, any>>({});

  // Optional OTP state
  const [otpTarget, setOtpTarget] = useState('');
  const [otpChallengeId, setOtpChallengeId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<any>(null);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    fetch(`/api/v1/forms/public/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.message || body.detail || 'Public form unavailable');
        setFormMeta(body);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [slug]);

  const setFieldValue = (key: string, value: any) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
  };

  const handleSendOtp = async () => {
    setError(null);
    try {
      const res = await fetch(`/api/v1/forms/public/${encodeURIComponent(slug)}/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: otpTarget || '+919845012345' }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Could not send OTP');
      setOtpChallengeId(body.challenge_id);
      if (body.dev_otp_code) setOtpCode(body.dev_otp_code);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleVerifyOtp = async () => {
    setError(null);
    try {
      const res = await fetch(`/api/v1/forms/public/${encodeURIComponent(slug)}/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challenge_id: otpChallengeId, code: otpCode }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'OTP verification failed');
      setOtpVerified(true);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/forms/public/${encodeURIComponent(slug)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answers,
          otp_challenge_id: otpChallengeId || undefined,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || body.detail || 'Validation failed');
      setSubmittedResult(body);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F6F3] flex items-center justify-center p-4">
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-6 text-sm text-[#5D676E]">
          Loading public form...
        </div>
      </div>
    );
  }

  if (!formMeta) {
    return (
      <div className="min-h-screen bg-[#F4F6F3] flex items-center justify-center p-4">
        <div
          role="alert"
          className="max-w-md w-full bg-white border border-[#B42318] rounded-lg p-6 space-y-2"
        >
          <h1 className="text-lg font-semibold text-[#B42318]">Public form unavailable</h1>
          <p className="text-sm text-[#5D676E]">
            {error || 'Check the public form link or contact the college office.'}
          </p>
        </div>
      </div>
    );
  }

  if (submittedResult) {
    return (
      <div className="min-h-screen bg-[#F4F6F3] flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white border border-[#D5DBD7] rounded-lg p-6 space-y-4 shadow-sm">
          <Badge variant="success">Response recorded</Badge>
          <h1 className="text-xl font-semibold text-[#22272B]">{formMeta.title}</h1>
          <p className="text-sm text-[#1F7A4D] bg-[#E5F3EB] p-3 rounded">
            {submittedResult.confirmation_message}
          </p>
          <p className="text-xs text-[#5D676E]">Reference ID: #{submittedResult.id}</p>
        </div>
      </div>
    );
  }

  const sections: any[] = Array.isArray(formMeta.schema?.sections) ? formMeta.schema.sections : [];

  return (
    <div className="min-h-screen bg-[#F4F6F3] py-6 px-3 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-4">
        <header className="bg-[#23362F] text-[#E9EFEA] rounded-lg p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
            <span className="text-xs font-medium text-[#E3A21A]">
              {formMeta.institute_name || 'Campus ERP'}
            </span>
            {formMeta.category_name && <Badge variant="info">{formMeta.category_name}</Badge>}
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold">{formMeta.title}</h1>
          {formMeta.schema?.description && (
            <p className="text-xs sm:text-sm text-[#9DB3A7] mt-1">{formMeta.schema.description}</p>
          )}
        </header>

        {error && (
          <div
            role="alert"
            className="p-3 rounded border border-[#B42318] bg-[#FCE9E7] text-[#B42318] text-sm"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {sections.map((sec) => {
            if (!evaluateVisibilityRule(sec.conditional_visibility, answers)) return null;
            return (
              <section
                key={sec.id}
                className="bg-white border border-[#D5DBD7] rounded-lg p-4 sm:p-5 space-y-4"
              >
                <div>
                  <h2 className="text-base font-semibold text-[#22272B]">{sec.title}</h2>
                  {sec.description && (
                    <p className="text-xs text-[#5D676E] mt-0.5">{sec.description}</p>
                  )}
                </div>

                <div className="space-y-3.5">
                  {(sec.fields || []).map((field: any) => {
                    if (field.is_active === false) return null;
                    if (!evaluateVisibilityRule(field.conditional_visibility, answers)) return null;

                    const val = answers[field.key] ?? '';

                    return (
                      <div key={field.key}>
                        <label
                          htmlFor={`field-${field.key}`}
                          className="block text-sm font-medium text-[#22272B] mb-1"
                        >
                          {field.label}
                          {field.is_required && <span className="text-[#B42318] ml-1">*</span>}
                        </label>

                        {field.field_type === 'textarea' ? (
                          <textarea
                            id={`field-${field.key}`}
                            rows={3}
                            required={Boolean(field.is_required)}
                            value={val}
                            onChange={(e) => setFieldValue(field.key, e.target.value)}
                            className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
                          />
                        ) : field.field_type === 'select' ? (
                          <select
                            id={`field-${field.key}`}
                            required={Boolean(field.is_required)}
                            value={val}
                            onChange={(e) => setFieldValue(field.key, e.target.value)}
                            className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
                          >
                            <option value="">Select an option</option>
                            {(field.options || []).map((opt: string) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : field.field_type === 'radio' ? (
                          <div className="flex flex-wrap gap-3 pt-1">
                            {(field.options || []).map((opt: string) => (
                              <label
                                key={opt}
                                className="inline-flex items-center gap-1.5 text-sm text-[#22272B]"
                              >
                                <input
                                  type="radio"
                                  name={field.key}
                                  value={opt}
                                  checked={val === opt}
                                  onChange={() => setFieldValue(field.key, opt)}
                                />
                                {opt}
                              </label>
                            ))}
                          </div>
                        ) : field.field_type === 'multiselect' ? (
                          <div className="flex flex-wrap gap-3 pt-1">
                            {(field.options || []).map((opt: string) => {
                              const selectedArr: string[] = Array.isArray(val) ? val : [];
                              const checked = selectedArr.includes(opt);
                              return (
                                <label
                                  key={opt}
                                  className="inline-flex items-center gap-1.5 text-sm text-[#22272B]"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      const next = e.target.checked
                                        ? [...selectedArr, opt]
                                        : selectedArr.filter((x) => x !== opt);
                                      setFieldValue(field.key, next);
                                    }}
                                  />
                                  {opt}
                                </label>
                              );
                            })}
                          </div>
                        ) : field.field_type === 'checkbox' ? (
                          <label className="inline-flex items-center gap-2 text-sm text-[#22272B]">
                            <input
                              id={`field-${field.key}`}
                              type="checkbox"
                              checked={Boolean(val)}
                              onChange={(e) => setFieldValue(field.key, e.target.checked)}
                            />
                            Confirm
                          </label>
                        ) : (
                          <input
                            id={`field-${field.key}`}
                            type={
                              field.field_type === 'email'
                                ? 'email'
                                : field.field_type === 'date'
                                ? 'date'
                                : field.field_type === 'datetime'
                                ? 'datetime-local'
                                : field.field_type === 'number' || field.field_type === 'decimal'
                                ? 'number'
                                : field.field_type === 'url'
                                ? 'url'
                                : 'text'
                            }
                            step={field.field_type === 'decimal' ? '0.01' : undefined}
                            required={Boolean(field.is_required)}
                            value={val}
                            placeholder={field.placeholder || ''}
                            onChange={(e) => setFieldValue(field.key, e.target.value)}
                            className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
                          />
                        )}
                        {field.help_text && (
                          <p className="text-xs text-[#5D676E] mt-1">{field.help_text}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {formMeta.require_otp && (
            <section className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
              <h2 className="text-sm font-semibold text-[#22272B]">Mobile OTP verification</h2>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={otpTarget}
                  onChange={(e) => setOtpTarget(e.target.value)}
                  placeholder="+919845012345"
                  className="flex-1 min-w-[160px] border border-[#D5DBD7] rounded px-3 py-1.5 text-sm"
                />
                <Button type="button" variant="secondary" onClick={handleSendOtp}>
                  Send OTP
                </Button>
              </div>
              {otpChallengeId && !otpVerified && (
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="6-digit OTP"
                    className="border border-[#D5DBD7] rounded px-3 py-1.5 text-sm w-40"
                  />
                  <Button type="button" variant="secondary" onClick={handleVerifyOtp}>
                    Verify OTP
                  </Button>
                </div>
              )}
              {otpVerified && <Badge variant="success">OTP verified</Badge>}
            </section>
          )}

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              disabled={submitting || (formMeta.require_otp && !otpVerified)}
            >
              {submitting ? 'Submitting response...' : 'Submit response'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
