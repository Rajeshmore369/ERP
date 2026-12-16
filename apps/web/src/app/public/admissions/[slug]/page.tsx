'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { Button, Badge } from '@campus-erp/ui';

export default function PublicAdmissionFormPage() {
  const params = useParams();
  const slug = String(params?.slug || '');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formMeta, setFormMeta] = useState<any>(null);
  const [answers, setAnswers] = useState<Record<string, any>>({});

  // Mobile OTP & Aadhaar KYC OTP verification state
  const [mobileChallengeId, setMobileChallengeId] = useState('');
  const [mobileOtpCode, setMobileOtpCode] = useState('');
  const [mobileVerified, setMobileVerified] = useState(false);

  const [aadhaarChallengeId, setAadhaarChallengeId] = useState('');
  const [aadhaarOtpCode, setAadhaarOtpCode] = useState('');
  const [aadhaarVerified, setAadhaarVerified] = useState(false);

  const [gatewayOrderId, setGatewayOrderId] = useState('');
  const [submittedResult, setSubmittedResult] = useState<any>(null);

  useEffect(() => {
    if (!slug) return;
    fetch(`/api/v1/admissions/public/forms/${slug}`)
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.message || 'Public form unavailable');
        setFormMeta(body);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [slug]);

  const handleSendOtp = async (purpose: 'enquiry_form' | 'aadhaar_kyc') => {
    setError(null);
    const target =
      purpose === 'enquiry_form'
        ? answers.phone || '+919845012345'
        : answers.aadhaar_last4 || 'XXXX-XXXX-4321';
    try {
      const res = await fetch(`/api/v1/admissions/public/forms/${slug}/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purpose, target }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Failed to send OTP');
      if (purpose === 'enquiry_form') {
        setMobileChallengeId(body.challenge_id);
        if (body.dev_otp_code) setMobileOtpCode(body.dev_otp_code);
      } else {
        setAadhaarChallengeId(body.challenge_id);
        if (body.dev_otp_code) setAadhaarOtpCode(body.dev_otp_code);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleVerifyOtp = async (purpose: 'enquiry_form' | 'aadhaar_kyc') => {
    setError(null);
    const challenge_id = purpose === 'enquiry_form' ? mobileChallengeId : aadhaarChallengeId;
    const code = purpose === 'enquiry_form' ? mobileOtpCode : aadhaarOtpCode;
    try {
      const res = await fetch(`/api/v1/admissions/public/forms/${slug}/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challenge_id, code }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'OTP verification failed');
      if (purpose === 'enquiry_form') setMobileVerified(true);
      else setAadhaarVerified(true);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateFeeOrder = async () => {
    const res = await fetch(`/api/v1/admissions/public/forms/${slug}/razorpay/order`, {
      method: 'POST',
    });
    if (res.ok) {
      const ord = await res.json();
      setGatewayOrderId(ord.gateway_order_id);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch(`/api/v1/admissions/public/forms/${slug}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answers,
          mobile_otp_challenge_id: mobileChallengeId || undefined,
          aadhaar_otp_challenge_id: aadhaarChallengeId || undefined,
          gateway_order_id: gatewayOrderId || undefined,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || 'Application submission failed');
      setSubmittedResult(body);
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F6F3] flex items-center justify-center p-4 text-sm text-[#5D676E]">
        Loading online admission form...
      </div>
    );
  }

  if (submittedResult) {
    return (
      <div className="min-h-screen bg-[#F4F6F3] flex items-center justify-center p-4">
        <div className="bg-white border border-[#D5DBD7] rounded-lg max-w-lg w-full p-6 text-center space-y-3 shadow-sm">
          <Badge variant="success">Application Received</Badge>
          <h1 className="text-xl font-bold text-[#1F7A4D]">
            {submittedResult.confirmation_message || 'Registration Completed Successfully'}
          </h1>
          <p className="text-sm text-[#5D676E]">
            Application Reference ID: <strong>#{submittedResult.id}</strong>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F3] py-6 px-3 sm:px-6">
      <div className="max-w-2xl mx-auto bg-white border border-[#D5DBD7] rounded-lg overflow-hidden shadow-sm">
        <div className="bg-[#23362F] text-[#E9EFEA] px-6 py-5">
          <div className="text-xs uppercase tracking-wider text-[#E3A21A] font-semibold">
            {formMeta?.institution?.institute_name || 'Campus ERP Online Admissions'}
          </div>
          <h1 className="text-xl font-bold mt-1">{formMeta?.title || 'Online Enquiry & Admission Form'}</h1>
          {formMeta?.fee_amount && formMeta.fee_amount !== '0.00' && (
            <p className="text-xs text-[#9DB3A7] mt-1">Application Fee: INR {formMeta.fee_amount}</p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 text-sm">
          {error && (
            <div role="alert" className="bg-[#FCE9E7] border border-[#F7BCB6] text-[#B42318] p-3 rounded text-xs">
              {error}
            </div>
          )}

          {/* Programme Selector */}
          {(formMeta?.programs || []).length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-[#22272B] mb-1">Programme applying for *</label>
              <select
                required
                value={answers.program_id || ''}
                onChange={(e) => setAnswers((p) => ({ ...p, program_id: e.target.value }))}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 bg-white"
              >
                <option value="">Choose programme...</option>
                {formMeta.programs.map((pr: any) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.code} — {pr.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Dynamic Fields */}
          {(formMeta?.fields || []).map((f: any) => {
            if (f.conditional_on) {
              const depVal = answers[f.conditional_on.field];
              if (!depVal || depVal === f.conditional_on.not_equals) return null;
            }
            return (
              <div key={f.key}>
                <label className="block text-xs font-semibold text-[#22272B] mb-1">
                  {f.label} {f.is_required && '*'}
                </label>
                {f.field_type === 'select' ? (
                  <select
                    required={Boolean(f.is_required)}
                    value={answers[f.key] || ''}
                    onChange={(e) => setAnswers((p) => ({ ...p, [f.key]: e.target.value }))}
                    className="w-full border border-[#D5DBD7] rounded px-3 py-2 bg-white"
                  >
                    <option value="">Select...</option>
                    {(f.options || []).map((opt: string) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : f.field_type === 'textarea' ? (
                  <textarea
                    rows={2}
                    maxLength={f.max_length || 400}
                    required={Boolean(f.is_required)}
                    value={answers[f.key] || ''}
                    onChange={(e) => setAnswers((p) => ({ ...p, [f.key]: e.target.value }))}
                    className="w-full border border-[#D5DBD7] rounded px-3 py-2"
                  />
                ) : (
                  <input
                    type={f.field_type === 'email' ? 'email' : f.field_type === 'date' ? 'date' : 'text'}
                    maxLength={f.max_length || 250}
                    required={Boolean(f.is_required)}
                    value={answers[f.key] || ''}
                    onChange={(e) => setAnswers((p) => ({ ...p, [f.key]: e.target.value }))}
                    className="w-full border border-[#D5DBD7] rounded px-3 py-2"
                  />
                )}
              </div>
            );
          })}

          {/* Mobile OTP Verification */}
          {formMeta?.require_mobile_otp && (
            <div className="bg-[#F4F6F3] border border-[#D5DBD7] rounded p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#22272B]">Mobile OTP verification (Twilio)</span>
                {mobileVerified ? (
                  <Badge variant="success">Mobile Verified</Badge>
                ) : (
                  <Button type="button" variant="secondary" size="sm" onClick={() => handleSendOtp('enquiry_form')}>
                    Send mobile OTP
                  </Button>
                )}
              </div>
              {mobileChallengeId && !mobileVerified && (
                <div className="flex gap-2">
                  <input
                    placeholder="Enter 6-digit OTP"
                    value={mobileOtpCode}
                    onChange={(e) => setMobileOtpCode(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-2.5 py-1.5 flex-1 bg-white"
                  />
                  <Button type="button" variant="primary" size="sm" onClick={() => handleVerifyOtp('enquiry_form')}>
                    Verify OTP
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Optional Aadhaar KYC OTP Verification */}
          {formMeta?.require_aadhaar_otp && (
            <div className="bg-[#FBF1DA] border border-[#EED7A2] rounded p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#22272B]">Aadhaar OTP e-KYC verification</span>
                {aadhaarVerified ? (
                  <Badge variant="success">Aadhaar Verified</Badge>
                ) : (
                  <Button type="button" variant="secondary" size="sm" onClick={() => handleSendOtp('aadhaar_kyc')}>
                    Send Aadhaar OTP
                  </Button>
                )}
              </div>
              {aadhaarChallengeId && !aadhaarVerified && (
                <div className="flex gap-2">
                  <input
                    placeholder="Enter Aadhaar OTP"
                    value={aadhaarOtpCode}
                    onChange={(e) => setAadhaarOtpCode(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-2.5 py-1.5 flex-1 bg-white"
                  />
                  <Button type="button" variant="primary" size="sm" onClick={() => handleVerifyOtp('aadhaar_kyc')}>
                    Verify Aadhaar OTP
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Razorpay Application Fee */}
          {formMeta?.fee_amount && formMeta.fee_amount !== '0.00' && (
            <div className="border border-[#D5DBD7] rounded p-3 flex items-center justify-between text-xs">
              <span>Application Fee: <strong>INR {formMeta.fee_amount}</strong> (Razorpay)</span>
              {gatewayOrderId ? (
                <Badge variant="info">Order #{gatewayOrderId} ready</Badge>
              ) : (
                <Button type="button" variant="secondary" size="sm" onClick={handleCreateFeeOrder}>
                  Initiate Razorpay payment
                </Button>
              )}
            </div>
          )}

          <div className="pt-2">
            <Button type="submit" variant="primary" className="w-full">
              Submit admission application
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
