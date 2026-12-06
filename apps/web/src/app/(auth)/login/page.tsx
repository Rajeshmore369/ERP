'use client';

import React, { useState } from 'react';
import { Button } from '@campus-erp/ui';

export default function LoginPage() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [useOtp, setUseOtp] = useState(false);
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const isEmail = identifier.includes('@');
      const payload: any = {};
      if (isEmail) payload.email = identifier;
      else payload.mobile = identifier;

      if (useOtp) payload.otp = otp;
      else payload.password = password;

      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.detail || data.title || 'Login failed');
      }

      window.location.href = '/dashboard';
    } catch (err: any) {
      setError(err.message || 'An error occurred during sign in');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F4F6F3] p-4">
      <div className="w-full max-w-md bg-white border border-[#D5DBD7] rounded-lg shadow-sm p-8">
        {/* Brand */}
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded bg-[#23362F] text-[#E3A21A] flex items-center justify-center font-bold text-lg">
            C
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#22272B] leading-none">Campus ERP</h1>
            <p className="text-xs text-[#5D676E] mt-1">Sign in to your college account</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded bg-[#FCE9E7] border border-[#F7BCB6] text-xs text-[#B42318]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase tracking-wider mb-1">
              Email or Mobile Number
            </label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="e.g. admin@college.edu or 9876543210"
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E3A5F]"
            />
          </div>

          {!useOtp ? (
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-xs font-semibold text-[#22272B] uppercase tracking-wider">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setUseOtp(true)}
                  className="text-xs text-[#1E3A5F] hover:underline"
                >
                  Sign in with OTP
                </button>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E3A5F]"
              />
            </div>
          ) : (
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-xs font-semibold text-[#22272B] uppercase tracking-wider">
                  OTP Code
                </label>
                <button
                  type="button"
                  onClick={() => setUseOtp(false)}
                  className="text-xs text-[#1E3A5F] hover:underline"
                >
                  Use password instead
                </button>
              </div>
              <input
                type="text"
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="6-digit OTP"
                maxLength={6}
                className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E3A5F]"
              />
            </div>
          )}

          <Button type="submit" variant="primary" size="md" loading={loading} className="w-full mt-2">
            Sign in
          </Button>
        </form>
      </div>
    </div>
  );
}
