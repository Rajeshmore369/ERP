'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  PageHeader,
  Button,
  Badge,
  SideSheet,
  Dialog,
  DataTable,
  FilterBar,
  Column,
} from '@campus-erp/ui';

type TabKey = 'profile' | 'password' | 'signature' | 'directory';

function formatIstDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export default function PersonalisePage() {
  const [activeTab, setActiveTab] = useState<TabKey>('profile');
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // 1. Contact & Preferences form
  const [contactForm, setContactForm] = useState({
    email: '',
    phone: '',
    alternate_phone: '',
    emergency_contact: '',
    line1: '',
    city: '',
    state: '',
    pincode: '',
    language: 'en',
    theme: 'system' as 'system' | 'light' | 'dark',
    notify_email: true,
    notify_push: true,
  });

  // 2. Date of Birth & Personal Identity form
  const [dobForm, setDobForm] = useState({
    first_name: '',
    last_name: '',
    date_of_birth: '',
    gender: '',
  });

  // 3. Photo & Signature upload state
  const [photoInputName, setPhotoInputName] = useState('my_profile_photo.png');
  const [sigInputName, setSigInputName] = useState('official_digital_signature.png');
  const [confirmRemovePhoto, setConfirmRemovePhoto] = useState(false);
  const [confirmRemoveSig, setConfirmRemoveSig] = useState(false);

  // 4. Change Password form
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  // 5. Signed Certificate / Letter template & PDF preview
  const [docKind, setDocKind] = useState<'certificate' | 'letter'>('certificate');
  const [docPreview, setDocPreview] = useState<any>(null);
  const [templateBodyHtml, setTemplateBodyHtml] = useState('');
  const [signForm, setSignForm] = useState({
    recipientName: 'Rohan Deshmukh (ADM-DEMO_AUTO-202601)',
    documentBody: 'Certified bonafide student in good academic standing for Academic Year 2026-27.',
  });
  const [signedPdfResult, setSignedPdfResult] = useState<any>(null);

  // 6. Admin User Preferences Directory
  const [prefsList, setPrefsList] = useState<any[]>([]);
  const [prefsTotal, setPrefsTotal] = useState(0);
  const [prefSearch, setPrefSearch] = useState('');
  const [prefTheme, setPrefTheme] = useState('all');
  const [prefHasSig, setPrefHasSig] = useState('all');
  const [prefPage, setPrefPage] = useState(1);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState(
    '[{"username": "faculty1@demo_auto.edu", "language": "en", "theme": "light", "phone": "+91 9888800001", "date_of_birth": "1990-05-15"}]'
  );
  const [importResult, setImportResult] = useState<any>(null);

  const flashSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
    setTimeout(() => setSuccessMsg(null), 4500);
  };

  const hydrateForms = (data: any) => {
    setProfile(data);
    const p = data?.person || {};
    const pref = data?.preferences || {};
    const addr = p.address || {};
    const extra = p.extra || {};

    setContactForm({
      email: p.email || '',
      phone: p.phone || '',
      alternate_phone: extra.alternate_phone || '',
      emergency_contact: extra.emergency_contact || '',
      line1: addr.line1 || '',
      city: addr.city || '',
      state: addr.state || '',
      pincode: addr.pincode || '',
      language: pref.language || 'en',
      theme: pref.theme || 'system',
      notify_email: pref.notify_email ?? true,
      notify_push: pref.notify_push ?? true,
    });

    setDobForm({
      first_name: p.first_name || '',
      last_name: p.last_name || '',
      date_of_birth: p.date_of_birth || '',
      gender: p.gender || '',
    });
  };

  const loadMyProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/personalise/me');
      if (res.ok) {
        const data = await res.json();
        hydrateForms(data);
      }
    } catch {
      // ignore offline mock gaps
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSignedTemplate = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/v1/personalise/templates/signed-document?kind=${docKind}&recipient_name=${encodeURIComponent(
          signForm.recipientName
        )}`
      );
      if (res.ok) {
        const data = await res.json();
        setDocPreview(data);
        setTemplateBodyHtml(data.template?.body_html || '');
      }
    } catch {
      // ignore
    }
  }, [docKind, signForm.recipientName]);

  const loadPreferencesDirectory = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (prefSearch) qs.set('search', prefSearch);
      if (prefTheme !== 'all') qs.set('theme', prefTheme);
      if (prefHasSig !== 'all') qs.set('has_signature', prefHasSig);
      qs.set('page', String(prefPage));
      qs.set('limit', '20');
      const res = await fetch(`/api/v1/personalise/preferences?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setPrefsList(data.data || []);
        setPrefsTotal(data.total || 0);
      }
    } catch {
      // ignore
    }
  }, [prefSearch, prefTheme, prefHasSig, prefPage]);

  useEffect(() => {
    loadMyProfile();
  }, [loadMyProfile]);

  useEffect(() => {
    if (activeTab === 'signature') loadSignedTemplate();
    if (activeTab === 'directory') loadPreferencesDirectory();
  }, [activeTab, loadSignedTemplate, loadPreferencesDirectory]);

  // --- Photo Upload / Remove ---
  const handleUploadPhoto = async (file?: File) => {
    setError(null);
    try {
      const payload = file
        ? { fileName: file.name, mimeType: file.type || 'image/png', sizeBytes: file.size }
        : { fileName: photoInputName || 'portrait.png', mimeType: 'image/png', sizeBytes: 128000 };

      const res = await fetch('/api/v1/personalise/me/photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not upload profile picture');
      hydrateForms(data);
      flashSuccess('Profile picture updated.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleRemovePhoto = async () => {
    setError(null);
    try {
      const res = await fetch('/api/v1/personalise/me/photo', { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not remove profile picture');
      hydrateForms(data);
      setConfirmRemovePhoto(false);
      flashSuccess('Profile picture removed.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  // --- Contact Details & Preferences Save ---
  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const contactRes = await fetch('/api/v1/personalise/me/contact', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: contactForm.email || undefined,
          phone: contactForm.phone || undefined,
          alternate_phone: contactForm.alternate_phone || undefined,
          emergency_contact: contactForm.emergency_contact || undefined,
          address: {
            line1: contactForm.line1,
            city: contactForm.city,
            state: contactForm.state,
            pincode: contactForm.pincode,
            country: 'India',
          },
          notify_email: contactForm.notify_email,
          notify_push: contactForm.notify_push,
        }),
      });
      const cData = await contactRes.json();
      if (!contactRes.ok) throw new Error(cData.message || 'Could not update contact details');

      const prefRes = await fetch('/api/v1/personalise/me', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: contactForm.language,
          theme: contactForm.theme,
          notify_email: contactForm.notify_email,
          notify_push: contactForm.notify_push,
        }),
      });
      const pData = await prefRes.json();
      if (prefRes.ok) hydrateForms(pData);
      else hydrateForms(cData);

      flashSuccess('Contact details and display preferences updated.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  // --- Date of Birth Save ---
  const handleSaveDob = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const dobRes = await fetch('/api/v1/personalise/me/dob', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date_of_birth: dobForm.date_of_birth,
          gender: dobForm.gender || undefined,
        }),
      });
      const dobData = await dobRes.json();
      if (!dobRes.ok) throw new Error(dobData.message || 'Could not update date of birth');

      if (dobForm.first_name) {
        const nameRes = await fetch('/api/v1/personalise/me', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            first_name: dobForm.first_name,
            last_name: dobForm.last_name,
          }),
        });
        if (nameRes.ok) hydrateForms(await nameRes.json());
        else hydrateForms(dobData);
      } else {
        hydrateForms(dobData);
      }

      flashSuccess('Date of birth and personal details saved.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  // --- Change Password ---
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setError('New password and confirmation password do not match.');
      return;
    }
    try {
      const res = await fetch('/api/v1/personalise/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: pwForm.currentPassword,
          newPassword: pwForm.newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not change password');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      flashSuccess(data.message || 'Password updated and other active sessions signed out.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  // --- Digital Signature Upload / Remove / Sign Document ---
  const handleUploadSignature = async (file?: File) => {
    setError(null);
    try {
      const payload = file
        ? { fileName: file.name, mimeType: file.type || 'image/png', sizeBytes: file.size }
        : {
            fileName: sigInputName || 'digital_signature.png',
            mimeType: 'image/png',
            sizeBytes: 38000,
          };

      const res = await fetch('/api/v1/personalise/me/signature', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not upload digital signature');
      hydrateForms(data);
      loadSignedTemplate();
      flashSuccess('Digital signature uploaded and linked to certificates and official letters.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleRemoveSignature = async () => {
    setError(null);
    try {
      const res = await fetch('/api/v1/personalise/me/signature', { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not remove digital signature');
      hydrateForms(data);
      setConfirmRemoveSig(false);
      loadSignedTemplate();
      flashSuccess('Digital signature removed.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSaveSignedTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/v1/personalise/templates/signed-document', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: docKind,
          body_html: templateBodyHtml,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not update document template');
      setDocPreview(data);
      flashSuccess(`Editable ${docKind} print template updated.`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSignDocumentPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/v1/personalise/sign-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: docKind,
          recipientName: signForm.recipientName,
          documentBody: signForm.documentBody,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not sign document');
      setSignedPdfResult(data);
      flashSuccess(
        `Signed ${docKind} queued for PDF rendering with signature "${data.signatureFile.file_name}".`
      );
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleImportPreferences = async () => {
    setError(null);
    try {
      const parsed = JSON.parse(importJsonText);
      const res = await fetch('/api/v1/personalise/preferences/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: parsed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Import failed');
      setImportResult(data);
      loadPreferencesDirectory();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const prefColumns: Column<any>[] = [
    {
      key: 'full_name',
      header: 'User',
      render: (r) => (
        <div>
          <div className="font-semibold text-[#22272B]">{r.full_name}</div>
          <div className="text-xs font-mono text-[#5D676E]">{r.username}</div>
        </div>
      ),
    },
    { key: 'phone', header: 'Phone', render: (r) => <span>{r.phone || '—'}</span> },
    {
      key: 'date_of_birth',
      header: 'Date of Birth',
      render: (r) => <span>{formatIstDate(r.date_of_birth)}</span>,
    },
    { key: 'language', header: 'Language', render: (r) => <Badge variant="neutral">{r.language}</Badge> },
    { key: 'theme', header: 'Theme', render: (r) => <Badge variant="info">{r.theme}</Badge> },
    {
      key: 'assets',
      header: 'Photo / Signature',
      render: (r) => (
        <div className="flex gap-1.5">
          <Badge variant={r.photo_file_id ? 'success' : 'neutral'}>
            {r.photo_file_id ? 'Photo' : 'No photo'}
          </Badge>
          <Badge variant={r.signature_file_id ? 'success' : 'neutral'}>
            {r.signature_file_id ? 'Signed' : 'No sig'}
          </Badge>
        </div>
      ),
    },
  ];

  const pwChecks = {
    len: pwForm.newPassword.length >= 8,
    caseMix: /[A-Z]/.test(pwForm.newPassword) && /[a-z]/.test(pwForm.newPassword),
    numOrSym: /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pwForm.newPassword),
  };

  const initials = `${(profile?.person?.first_name || 'U')[0] || 'U'}${
    (profile?.person?.last_name || '')[0] || ''
  }`.toUpperCase();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Personalise"
        purpose="Manage your profile picture, contact details, date of birth, password security, and digital signature for certificates and letters"
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.location.href = '/personalise/security-testing';
                }
              }}
            >
              Student & Faculty Security
            </Button>
            <Button variant="primary" size="md" onClick={() => setActiveTab('password')}>
              Change password
            </Button>
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="p-3.5 bg-[#FCE9E7] border border-[#B42318] text-[#B42318] rounded-md text-sm flex justify-between items-center"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs underline font-semibold ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="p-3.5 bg-[#E5F3EB] border border-[#1F7A4D] text-[#1F7A4D] rounded-md text-sm"
        >
          {successMsg}
        </div>
      )}

      {/* New User Profile Interface Hero Card */}
      <section
        aria-label="New User Profile Interface"
        data-testid="personalise-profile-hero"
        className="bg-white border border-[#D5DBD7] rounded-md p-6 shadow-sm"
      >
        {loading && !profile ? (
          <div className="text-sm text-[#5D676E]">Loading your profile...</div>
        ) : (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              {/* Avatar / Profile Picture */}
              <div className="w-20 h-20 rounded-full bg-[#23362F] text-[#E3A21A] flex items-center justify-center text-2xl font-bold shrink-0 border-2 border-[#E3A21A]">
                {initials}
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold text-[#22272B]">
                    {profile?.person?.first_name} {profile?.person?.last_name || ''}
                  </h2>
                  {profile?.roleContext?.designation && (
                    <Badge variant="info">{profile.roleContext.designation}</Badge>
                  )}
                  {profile?.roleContext?.department_name && (
                    <Badge variant="neutral">{profile.roleContext.department_name}</Badge>
                  )}
                  {profile?.preferences?.signature_file_id && (
                    <Badge variant="success">Digital Signature Ready</Badge>
                  )}
                </div>
                <div className="text-xs text-[#5D676E]">
                  Username: <span className="font-mono">{profile?.user?.username}</span> • DOB:{' '}
                  <span>{profile?.person?.dob_formatted || 'Not set'}</span> • Theme:{' '}
                  <span className="capitalize">{profile?.preferences?.theme || 'system'}</span>
                </div>

                {/* Add/ Update Profile Picture controls */}
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <label className="cursor-pointer inline-flex items-center px-3 py-1.5 rounded text-xs font-semibold bg-[#E6ECF3] text-[#1E3A5F] hover:bg-[#d5e0ee] focus-within:ring-2 focus-within:ring-[#1E3A5F]">
                    <span>Upload profile picture</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadPhoto(f);
                      }}
                    />
                  </label>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleUploadPhoto()}
                  >
                    Update picture ({profile?.preferences?.photo_file_name || 'PNG'})
                  </Button>
                  {profile?.preferences?.photo_file_id && (
                    <Button
                      variant="quiet"
                      size="sm"
                      onClick={() => setConfirmRemovePhoto(true)}
                    >
                      Remove picture
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* Completion Score */}
            <div className="min-w-[200px] bg-[#F4F6F3] border border-[#D5DBD7] rounded-md p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-[#5D676E] uppercase">
                <span>Profile Readiness</span>
                <span className="text-[#1F7A4D] text-sm font-bold">
                  {profile?.completion?.percentage ?? 0}%
                </span>
              </div>
              <div className="w-full bg-white h-2 rounded-full overflow-hidden border border-[#D5DBD7] mt-2">
                <div
                  className="bg-[#1F7A4D] h-full transition-all"
                  style={{ width: `${profile?.completion?.percentage ?? 0}%` }}
                />
              </div>
              {(profile?.completion?.missingFields || []).length > 0 && (
                <div className="text-[11px] text-[#5D676E] mt-2">
                  Missing: {profile.completion.missingFields.join(', ')}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Section Tabs */}
      <div
        role="tablist"
        aria-label="Personalise sections"
        className="flex flex-wrap gap-1 border-b border-[#D5DBD7] pb-2"
      >
        {[
          { key: 'profile', label: 'Contact Details & Date of Birth' },
          { key: 'password', label: 'Change Password' },
          { key: 'signature', label: 'Digital Signature & Signed Documents' },
          { key: 'directory', label: 'User Preferences Directory' },
        ].map((tab) => (
          <button
            key={tab.key}
            role="tab"
            aria-selected={activeTab === tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key as TabKey)}
            className={`px-3.5 py-2 rounded-md text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
              activeTab === tab.key
                ? 'bg-[#23362F] text-[#E9EFEA] border-b-2 border-[#E3A21A]'
                : 'text-[#5D676E] hover:bg-white hover:text-[#22272B]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: CONTACT DETAILS & DATE OF BIRTH                              */}
      {/* =================================================================== */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Add/update Contact Details */}
          <form
            onSubmit={handleSaveContact}
            data-testid="personalise-contact-card"
            className="lg:col-span-7 bg-white border border-[#D5DBD7] rounded-md p-6 space-y-4"
          >
            <div className="border-b border-[#D5DBD7] pb-3">
              <h3 className="text-base font-bold text-[#22272B]">Contact Details & Preferences</h3>
              <p className="text-xs text-[#5D676E]">
                Keep your email, mobile number, address, theme, and notification preferences up to date
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={contactForm.email}
                  onChange={(e) => setContactForm((p) => ({ ...p, email: e.target.value }))}
                  className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  Mobile Number
                </label>
                <input
                  type="text"
                  value={contactForm.phone}
                  onChange={(e) => setContactForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+91 9876543210"
                  className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  Alternate Phone
                </label>
                <input
                  type="text"
                  value={contactForm.alternate_phone}
                  onChange={(e) =>
                    setContactForm((p) => ({ ...p, alternate_phone: e.target.value }))
                  }
                  className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  Emergency Contact
                </label>
                <input
                  type="text"
                  value={contactForm.emergency_contact}
                  onChange={(e) =>
                    setContactForm((p) => ({ ...p, emergency_contact: e.target.value }))
                  }
                  className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  Street Address
                </label>
                <input
                  type="text"
                  value={contactForm.line1}
                  onChange={(e) => setContactForm((p) => ({ ...p, line1: e.target.value }))}
                  className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  City
                </label>
                <input
                  type="text"
                  value={contactForm.city}
                  onChange={(e) => setContactForm((p) => ({ ...p, city: e.target.value }))}
                  className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  State & Pincode
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="State"
                    value={contactForm.state}
                    onChange={(e) => setContactForm((p) => ({ ...p, state: e.target.value }))}
                    className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                  />
                  <input
                    type="text"
                    placeholder="Pincode"
                    value={contactForm.pincode}
                    onChange={(e) => setContactForm((p) => ({ ...p, pincode: e.target.value }))}
                    className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  Language
                </label>
                <select
                  value={contactForm.language}
                  onChange={(e) => setContactForm((p) => ({ ...p, language: e.target.value }))}
                  className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                >
                  <option value="en">English (en)</option>
                  <option value="hi">Hindi (hi)</option>
                  <option value="kn">Kannada (kn)</option>
                  <option value="mr">Marathi (mr)</option>
                  <option value="ta">Tamil (ta)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  Display Theme
                </label>
                <select
                  value={contactForm.theme}
                  onChange={(e) =>
                    setContactForm((p) => ({ ...p, theme: e.target.value as any }))
                  }
                  className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                >
                  <option value="system">System default</option>
                  <option value="light">Light paper</option>
                  <option value="dark">Dark slate</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-6 pt-2">
              <label className="inline-flex items-center gap-2 text-sm text-[#22272B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={contactForm.notify_email}
                  onChange={(e) =>
                    setContactForm((p) => ({ ...p, notify_email: e.target.checked }))
                  }
                />
                <span>Receive email alerts</span>
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-[#22272B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={contactForm.notify_push}
                  onChange={(e) =>
                    setContactForm((p) => ({ ...p, notify_push: e.target.checked }))
                  }
                />
                <span>Receive mobile & push notifications</span>
              </label>
            </div>

            <Button type="submit" variant="primary" size="md">
              Save contact details
            </Button>
          </form>

          {/* Add/update Date of Birth */}
          <form
            onSubmit={handleSaveDob}
            data-testid="personalise-dob-card"
            className="lg:col-span-5 bg-white border border-[#D5DBD7] rounded-md p-6 space-y-4 h-fit"
          >
            <div className="border-b border-[#D5DBD7] pb-3">
              <h3 className="text-base font-bold text-[#22272B]">Date of Birth & Personal Identity</h3>
              <p className="text-xs text-[#5D676E]">
                Used for official records and campus birthday celebrations (displayed as DD/MM/YYYY)
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                First Name
              </label>
              <input
                type="text"
                required
                value={dobForm.first_name}
                onChange={(e) => setDobForm((p) => ({ ...p, first_name: e.target.value }))}
                className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                Last Name
              </label>
              <input
                type="text"
                value={dobForm.last_name}
                onChange={(e) => setDobForm((p) => ({ ...p, last_name: e.target.value }))}
                className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
              />
            </div>

            <div>
              <label
                htmlFor="dobInput"
                className="block text-xs font-semibold uppercase text-[#22272B] mb-1"
              >
                Date of Birth
              </label>
              <input
                id="dobInput"
                type="date"
                required
                value={dobForm.date_of_birth}
                onChange={(e) => setDobForm((p) => ({ ...p, date_of_birth: e.target.value }))}
                className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                Gender
              </label>
              <select
                value={dobForm.gender}
                onChange={(e) => setDobForm((p) => ({ ...p, gender: e.target.value }))}
                className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
              >
                <option value="">Select gender...</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </div>

            <Button type="submit" variant="primary" size="md">
              Save date of birth
            </Button>
          </form>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: CHANGE PASSWORD                                              */}
      {/* =================================================================== */}
      {activeTab === 'password' && (
        <div
          data-testid="personalise-password-card"
          className="max-w-xl bg-white border border-[#D5DBD7] rounded-md p-6 space-y-4"
        >
          <div className="border-b border-[#D5DBD7] pb-3">
            <h3 className="text-base font-bold text-[#22272B]">Change Account Password</h3>
            <p className="text-xs text-[#5D676E]">
              Requires your current password and immediately signs out all other active devices and browser sessions
            </p>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                Current Password
              </label>
              <input
                type="password"
                required
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
                className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                New Password
              </label>
              <input
                type="password"
                required
                value={pwForm.newPassword}
                onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
                className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
              />
            </div>

            <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7] text-xs space-y-1">
              <div className="font-semibold text-[#22272B]">Password Strength Requirements:</div>
              <div className={pwChecks.len ? 'text-[#1F7A4D]' : 'text-[#5D676E]'}>
                • At least 8 characters
              </div>
              <div className={pwChecks.caseMix ? 'text-[#1F7A4D]' : 'text-[#5D676E]'}>
                • Uppercase and lowercase letters
              </div>
              <div className={pwChecks.numOrSym ? 'text-[#1F7A4D]' : 'text-[#5D676E]'}>
                • At least one number or special character
              </div>
            </div>

            <Button type="submit" variant="primary" size="md">
              Update password & sign out other sessions
            </Button>
          </form>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: DIGITAL SIGNATURE & SIGNED CERTIFICATES / LETTERS            */}
      {/* =================================================================== */}
      {activeTab === 'signature' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div
            data-testid="personalise-signature-card"
            className="lg:col-span-5 bg-white border border-[#D5DBD7] rounded-md p-6 space-y-4 h-fit"
          >
            <div className="border-b border-[#D5DBD7] pb-3">
              <h3 className="text-base font-bold text-[#22272B]">Digital Signature</h3>
              <p className="text-xs text-[#5D676E]">
                Embedded automatically onto certificates and official letters that you sign
              </p>
            </div>

            {profile?.roleContext?.isStudent ? (
              <div className="p-3.5 rounded bg-[#FBF1DA] border border-[#E3A21A] text-xs text-[#22272B]">
                Institutional digital signatures for official certificates and correspondence are available only to authorized faculty and administrative signatories.
              </div>
            ) : (
              <>
                <div className="p-4 rounded border border-dashed border-[#D5DBD7] bg-[#F4F6F3] text-center space-y-2">
                  {profile?.preferences?.signature_file_id ? (
                    <>
                      <Badge variant="success">Active Signature File</Badge>
                      <div className="text-sm font-bold text-[#22272B]">
                        {profile.preferences.signature_file_name}
                      </div>
                      <div className="text-[11px] font-mono text-[#5D676E] break-all">
                        {profile.preferences.signature_storage_key}
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-[#5D676E]">
                      No digital signature uploaded yet. Upload a transparent PNG or JPEG (max 2 MB).
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <label className="cursor-pointer inline-flex items-center px-3 py-2 rounded text-xs font-semibold bg-[#1E3A5F] text-white hover:bg-[#162c49]">
                    <span>Upload signature image</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadSignature(f);
                      }}
                    />
                  </label>
                  <Button variant="secondary" size="sm" onClick={() => handleUploadSignature()}>
                    Apply sample signature
                  </Button>
                  {profile?.preferences?.signature_file_id && (
                    <Button
                      variant="quiet"
                      size="sm"
                      onClick={() => setConfirmRemoveSig(true)}
                    >
                      Remove signature
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Signed Certificate & Official Letter Preview + Editable document_template */}
          <div className="lg:col-span-7 bg-white border border-[#D5DBD7] rounded-md p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#22272B]">
                  Sign Certificates & Official Letters (`document_template`)
                </h3>
                <p className="text-xs text-[#5D676E]">
                  Preview and render PDF certificates or correspondence stamped with your digital signature
                </p>
              </div>
              <div className="flex gap-1">
                <Button
                  variant={docKind === 'certificate' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setDocKind('certificate')}
                >
                  Certificate
                </Button>
                <Button
                  variant={docKind === 'letter' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setDocKind('letter')}
                >
                  Official Letter
                </Button>
              </div>
            </div>

            <form onSubmit={handleSignDocumentPdf} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  Recipient
                </label>
                <input
                  type="text"
                  required
                  value={signForm.recipientName}
                  onChange={(e) => setSignForm((p) => ({ ...p, recipientName: e.target.value }))}
                  className="w-full text-sm px-3 py-1.5 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#22272B] mb-1">
                  Citation / Letter Body
                </label>
                <textarea
                  rows={2}
                  value={signForm.documentBody}
                  onChange={(e) => setSignForm((p) => ({ ...p, documentBody: e.target.value }))}
                  className="w-full text-sm px-3 py-1.5 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
                />
              </div>
              <Button type="submit" variant="primary" size="sm">
                Sign & render {docKind} PDF
              </Button>
            </form>

            {signedPdfResult && (
              <div className="p-3 rounded bg-[#E5F3EB] border border-[#1F7A4D] text-xs text-[#1F7A4D]">
                Queued Job <strong>{signedPdfResult.jobId}</strong> using signature{' '}
                <strong>{signedPdfResult.signatureFile?.file_name}</strong>.
              </div>
            )}

            <form onSubmit={handleSaveSignedTemplate} className="space-y-2 pt-2 border-t border-[#D5DBD7]">
              <label className="block text-xs font-semibold uppercase text-[#22272B]">
                Editable Print Template HTML (`{'{{signer_signature}}'}`)
              </label>
              <textarea
                rows={3}
                value={templateBodyHtml}
                onChange={(e) => setTemplateBodyHtml(e.target.value)}
                className="w-full text-xs font-mono px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
              />
              <Button type="submit" variant="secondary" size="sm">
                Save {docKind} template
              </Button>
            </form>

            {docPreview?.renderedHtml && (
              <div className="border border-[#D5DBD7] rounded p-3 bg-[#F4F6F3] max-h-64 overflow-y-auto">
                <div
                  className="bg-white p-4 rounded border border-[#D5DBD7] text-xs"
                  dangerouslySetInnerHTML={{ __html: docPreview.renderedHtml }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: USER PREFERENCES DIRECTORY (IMPORT & EXPORT)                 */}
      {/* =================================================================== */}
      {activeTab === 'directory' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#D5DBD7] rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#22272B]">User Preferences Directory</h3>
              <p className="text-xs text-[#5D676E]">
                Search, filter, import, or export user personalisation records (non-admins view only their own record)
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  window.location.href = '/api/v1/personalise/preferences/import/template';
                }}
              >
                Download CSV template
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setImportResult(null);
                  setIsImportOpen(true);
                }}
              >
                Import preferences
              </Button>
            </div>
          </div>

          <FilterBar
            search={prefSearch}
            onSearchChange={(val) => {
              setPrefSearch(val);
              setPrefPage(1);
            }}
            searchPlaceholder="Search by username, name, or email..."
            hasActiveFilters={Boolean(prefSearch) || prefTheme !== 'all' || prefHasSig !== 'all'}
            onClear={() => {
              setPrefSearch('');
              setPrefTheme('all');
              setPrefHasSig('all');
            }}
          >
            <select
              aria-label="Filter by theme"
              value={prefTheme}
              onChange={(e) => setPrefTheme(e.target.value)}
              className="text-xs border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white text-[#22272B]"
            >
              <option value="all">All themes</option>
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
            <select
              aria-label="Filter by signature status"
              value={prefHasSig}
              onChange={(e) => setPrefHasSig(e.target.value)}
              className="text-xs border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white text-[#22272B]"
            >
              <option value="all">All signature states</option>
              <option value="true">Has digital signature</option>
              <option value="false">No signature</option>
            </select>
          </FilterBar>

          <DataTable
            columns={prefColumns}
            data={prefsList}
            keyExtractor={(r) => r.user_id}
            totalCount={prefsTotal}
            page={prefPage}
            pageSize={20}
            onPageChange={setPrefPage}
            onExport={() => {
              const qs = new URLSearchParams();
              if (prefSearch) qs.set('search', prefSearch);
              if (prefTheme !== 'all') qs.set('theme', prefTheme);
              window.location.href = `/api/v1/personalise/preferences/export?${qs.toString()}`;
            }}
          />
        </div>
      )}

      {/* Import Preferences SideSheet */}
      <SideSheet
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        title="Import User Preferences"
      >
        <div className="space-y-4">
          <p className="text-xs text-[#5D676E]">
            Paste rows matching the CSV template (`username`, `language`, `theme`, `phone`, `date_of_birth`).
          </p>
          <textarea
            rows={5}
            value={importJsonText}
            onChange={(e) => setImportJsonText(e.target.value)}
            className="w-full text-xs font-mono p-2.5 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
          />
          <Button variant="primary" size="sm" onClick={handleImportPreferences}>
            Validate & import
          </Button>
          {importResult && (
            <div className="p-3 rounded border border-[#D5DBD7] bg-[#F4F6F3] text-xs space-y-2">
              <div className="font-bold text-[#22272B]">
                Imported: {importResult.imported} / {importResult.totalRows}
              </div>
              {importResult.errors?.length > 0 && (
                <div className="space-y-1 text-[#B42318]">
                  {importResult.errors.map((err: any, idx: number) => (
                    <div key={idx}>
                      Row {err.row}: {err.error}
                    </div>
                  ))}
                  <a
                    href={`/api/v1/personalise/preferences/import/${importResult.jobId}/errors`}
                    className="inline-block underline font-semibold mt-1"
                  >
                    Download error file (CSV)
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      </SideSheet>

      {/* Confirmations */}
      <Dialog
        isOpen={confirmRemovePhoto}
        onClose={() => setConfirmRemovePhoto(false)}
        title="Remove Profile Picture"
        description="Remove your current profile picture and revert to initials?"
        confirmLabel="Remove picture"
        variant="danger"
        onConfirm={handleRemovePhoto}
      />

      <Dialog
        isOpen={confirmRemoveSig}
        onClose={() => setConfirmRemoveSig(false)}
        title="Remove Digital Signature"
        description="Remove your digital signature? You will need to upload a signature before signing certificates or official letters."
        confirmLabel="Remove signature"
        variant="danger"
        onConfirm={handleRemoveSignature}
      />
    </div>
  );
}
