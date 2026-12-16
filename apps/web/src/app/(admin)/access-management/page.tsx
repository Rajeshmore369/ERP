'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  PageHeader,
  Button,
  Badge,
  SideSheet,
  Dialog,
  DataTable,
  Column,
} from '@campus-erp/ui';

type TabKey = 'module_access' | 'lock_unlock' | 'secret_keys' | 'reports';

export default function AccessManagementPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('module_access');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Shared reference lists
  const [modules, setModules] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);

  // 1. Module Access state
  const [moduleAccessList, setModuleAccessList] = useState<any[]>([]);
  const [moduleFilter, setModuleFilter] = useState('');
  const [moduleSearch, setModuleSearch] = useState('');
  const [isGrantSheetOpen, setIsGrantSheetOpen] = useState(false);
  const [grantForm, setGrantForm] = useState({ userId: '', moduleCode: '' });
  const [removingAccess, setRemovingAccess] = useState<{ userId: string; moduleCode: string; label: string } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState('[{"username": "faculty2@demo_auto.edu", "module_code": "notice_board"}]');
  const [importResult, setImportResult] = useState<{ imported: number; errors: any[] } | null>(null);

  // 2. Lock / Unlock Access state
  const [locks, setLocks] = useState<any[]>([]);
  const [lockStatusFilter, setLockStatusFilter] = useState<'all' | 'active' | 'unlocked'>('all');
  const [lockSearch, setLockSearch] = useState('');
  const [isLockSheetOpen, setIsLockSheetOpen] = useState(false);
  const [lockForm, setLockForm] = useState({ userId: '', moduleCode: '', reason: '' });
  const [studentAccessRows, setStudentAccessRows] = useState<any[]>([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [settings, setSettings] = useState<any>({
    globalLockdownEnabled: false,
    autoLockOnFailedAttempts: true,
    maxFailedAttempts: 5,
    facultyLockingEnabled: true,
    studentDetailsAccessControl: {
      allowProfileEdit: true,
      allowDocumentDownload: true,
      lockDefaultersLogin: false,
      allowParentAccess: true,
      maskSensitiveFields: false,
    },
  });

  // 3. Secret Keys & Allowed Origins state
  const [secretKeys, setSecretKeys] = useState<any[]>([]);
  const [keyStatusFilter, setKeyStatusFilter] = useState<'all' | 'active' | 'revoked'>('all');
  const [isKeySheetOpen, setIsKeySheetOpen] = useState(false);
  const [keyForm, setKeyForm] = useState({ name: '', scopes: 'admission.write, enquiry.read' });
  const [revealedSecretKey, setRevealedSecretKey] = useState<{ name: string; secretKey: string } | null>(null);
  const [deletingKeyId, setDeletingKeyId] = useState<string | null>(null);

  const [allowedOrigins, setAllowedOrigins] = useState<any[]>([]);
  const [isOriginSheetOpen, setIsOriginSheetOpen] = useState(false);
  const [originForm, setOriginForm] = useState({
    integration: 'admission_api',
    kind: 'domain' as 'domain' | 'ip',
    value: '',
  });

  // 4. Report state
  const [reportRows, setReportRows] = useState<any[]>([]);
  const [recentLogins, setRecentLogins] = useState<any[]>([]);
  const [reportModuleFilter, setReportModuleFilter] = useState('');
  const [reportSearch, setReportSearch] = useState('');
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  const loadReferenceData = useCallback(async () => {
    try {
      const [mRes, uRes] = await Promise.all([
        fetch('/api/v1/access-management/modules'),
        fetch('/api/v1/access-management/users'),
      ]);
      if (mRes.ok) setModules(await mRes.json());
      if (uRes.ok) setUsers(await uRes.json());
    } catch {
      // ignore
    }
  }, []);

  const loadModuleAccess = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (moduleFilter) qs.set('module_code', moduleFilter);
      if (moduleSearch) qs.set('search', moduleSearch);
      const res = await fetch(`/api/v1/access-management/module-access?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setModuleAccessList(data.data || []);
      }
    } catch {
      // ignore
    }
  }, [moduleFilter, moduleSearch]);

  const loadLocksAndSettings = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      qs.set('status', lockStatusFilter);
      if (lockSearch) qs.set('search', lockSearch);

      const sqs = new URLSearchParams();
      if (studentSearch) sqs.set('search', studentSearch);

      const [locksRes, settingsRes, studentsRes] = await Promise.all([
        fetch(`/api/v1/access-management/locks?${qs.toString()}`),
        fetch('/api/v1/access-management/settings'),
        fetch(`/api/v1/access-management/student-access?${sqs.toString()}`),
      ]);

      if (locksRes.ok) {
        const lData = await locksRes.json();
        setLocks(lData.data || []);
      }
      if (settingsRes.ok) {
        setSettings(await settingsRes.json());
      }
      if (studentsRes.ok) {
        const sData = await studentsRes.json();
        setStudentAccessRows(sData.data || []);
      }
    } catch {
      // ignore
    }
  }, [lockStatusFilter, lockSearch, studentSearch]);

  const loadSecretKeysAndOrigins = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      qs.set('status', keyStatusFilter);
      const [keysRes, originsRes] = await Promise.all([
        fetch(`/api/v1/access-management/secret-keys?${qs.toString()}`),
        fetch('/api/v1/access-management/allowed-origins'),
      ]);
      if (keysRes.ok) {
        const kData = await keysRes.json();
        setSecretKeys(kData.data || []);
      }
      if (originsRes.ok) {
        const oData = await originsRes.json();
        setAllowedOrigins(oData.data || []);
      }
    } catch {
      // ignore
    }
  }, [keyStatusFilter]);

  const loadReport = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (reportModuleFilter) qs.set('module_code', reportModuleFilter);
      if (reportSearch) qs.set('search', reportSearch);
      const res = await fetch(`/api/v1/access-management/reports/module-user-access?${qs.toString()}`);
      if (res.ok) {
        const rData = await res.json();
        setReportRows(rData.data || []);
        setRecentLogins(rData.recentLogins || []);
      }
    } catch {
      // ignore
    }
  }, [reportModuleFilter, reportSearch]);

  useEffect(() => {
    loadReferenceData();
  }, [loadReferenceData]);

  useEffect(() => {
    if (activeTab === 'module_access') loadModuleAccess();
    else if (activeTab === 'lock_unlock') loadLocksAndSettings();
    else if (activeTab === 'secret_keys') loadSecretKeysAndOrigins();
    else if (activeTab === 'reports') loadReport();
  }, [activeTab, loadModuleAccess, loadLocksAndSettings, loadSecretKeysAndOrigins, loadReport]);

  // Actions: Grant Module Access
  const handleGrantModuleAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch('/api/v1/access-management/module-access/grant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(grantForm),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to grant module access');
      }
      setIsGrantSheetOpen(false);
      setGrantForm({ userId: '', moduleCode: '' });
      setSuccessMsg('Module access granted successfully.');
      loadModuleAccess();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Actions: Remove Module Access
  const handleConfirmRemoveAccess = async () => {
    if (!removingAccess) return;
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/access-management/module-access/${removingAccess.userId}/${removingAccess.moduleCode}`,
        { method: 'DELETE' }
      );
      if (!res.ok) throw new Error('Failed to remove module access');
      setRemovingAccess(null);
      setSuccessMsg('Module access removed.');
      loadModuleAccess();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Actions: Lock User Access
  const handleLockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/v1/access-management/locks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: lockForm.userId,
          moduleCode: lockForm.moduleCode || null,
          reason: lockForm.reason,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to lock user access');
      }
      setIsLockSheetOpen(false);
      setLockForm({ userId: '', moduleCode: '', reason: '' });
      setSuccessMsg('Access locked and active user sessions revoked immediately.');
      loadLocksAndSettings();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Actions: Unlock
  const handleUnlock = async (lockId: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/v1/access-management/locks/${lockId}/unlock`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Failed to unlock access');
      setSuccessMsg('Access unlocked.');
      loadLocksAndSettings();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Actions: Toggle Student Login Lock
  const handleToggleStudentLock = async (studentId: string, locked: boolean) => {
    setError(null);
    try {
      const res = await fetch(`/api/v1/access-management/student-access/${studentId}/toggle-lock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locked }),
      });
      if (!res.ok) throw new Error('Failed to update student login lock');
      setSuccessMsg(`Student login ${locked ? 'locked' : 'unlocked'}.`);
      loadLocksAndSettings();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Actions: Save On/Off Settings
  const handleSaveSettings = async (updated: any) => {
    setError(null);
    try {
      const res = await fetch('/api/v1/access-management/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      });
      if (!res.ok) throw new Error('Failed to save settings');
      const saved = await res.json();
      setSettings(saved);
      setSuccessMsg('Access management on/off settings updated.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Actions: Generate Secret Key
  const handleCreateSecretKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const scopes = keyForm.scopes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('/api/v1/access-management/secret-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: keyForm.name, scopes }),
      });
      if (!res.ok) throw new Error('Failed to generate secret key');
      const created = await res.json();
      setIsKeySheetOpen(false);
      setKeyForm({ name: '', scopes: 'admission.write, enquiry.read' });
      setRevealedSecretKey({ name: created.name, secretKey: created.secretKey });
      loadSecretKeysAndOrigins();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Actions: Regenerate Secret Key
  const handleRegenerateKey = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/v1/access-management/secret-keys/${id}/regenerate`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Failed to regenerate secret key');
      const regenerated = await res.json();
      setRevealedSecretKey({ name: regenerated.name, secretKey: regenerated.secretKey });
      loadSecretKeysAndOrigins();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Actions: Delete Secret Key
  const handleConfirmDeleteKey = async () => {
    if (!deletingKeyId) return;
    setError(null);
    try {
      const res = await fetch(`/api/v1/access-management/secret-keys/${deletingKeyId}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete secret key');
      setDeletingKeyId(null);
      setSuccessMsg('Secret key deleted.');
      loadSecretKeysAndOrigins();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Actions: Allowed Origin
  const handleCreateOrigin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/v1/access-management/allowed-origins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(originForm),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to add allowed origin');
      }
      setIsOriginSheetOpen(false);
      setOriginForm({ integration: 'admission_api', kind: 'domain', value: '' });
      loadSecretKeysAndOrigins();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Actions: Render PDF Report
  const handleRenderReportPdf = async () => {
    setError(null);
    setPdfNotice(null);
    try {
      const res = await fetch('/api/v1/access-management/reports/module-user-access/render-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleCode: reportModuleFilter || undefined, search: reportSearch || undefined }),
      });
      if (!res.ok) throw new Error('Failed to queue PDF generation');
      const data = await res.json();
      setPdfNotice(`PDF Job queued: ${data.jobId} (${data.rowCount} user records included)`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Columns
  const moduleAccessCols: Column<any>[] = [
    {
      key: 'user',
      header: 'User',
      render: (r) => (
        <div>
          <div className="font-semibold text-[#22272B]">{r.user_full_name}</div>
          <div className="text-xs text-[#5D676E]">{r.username}</div>
        </div>
      ),
    },
    {
      key: 'module',
      header: 'Module',
      render: (r) => (
        <div>
          <div className="font-semibold text-[#1E3A5F]">{r.module_name || r.module_code}</div>
          <div className="text-[11px] text-[#5D676E] font-mono">{r.module_code}</div>
        </div>
      ),
    },
    {
      key: 'tenant_status',
      header: 'College Switch',
      render: (r) => (
        <Badge variant={r.module_enabled ? 'success' : 'danger'}>
          {r.module_enabled ? 'Enabled' : 'Disabled'}
        </Badge>
      ),
    },
    {
      key: 'granted_at',
      header: 'Granted On',
      render: (r) => (
        <span className="text-xs text-[#5D676E]">
          {new Date(r.granted_at).toLocaleDateString('en-IN')}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <Button
          variant="danger"
          size="sm"
          onClick={() =>
            setRemovingAccess({
              userId: r.user_id,
              moduleCode: r.module_code,
              label: `${r.user_full_name} (${r.module_code})`,
            })
          }
        >
          Remove Access
        </Button>
      ),
    },
  ];

  const lockCols: Column<any>[] = [
    {
      key: 'user',
      header: 'User',
      render: (r) => (
        <div>
          <div className="font-semibold text-[#22272B]">{r.user_full_name}</div>
          <div className="text-xs text-[#5D676E]">{r.username}</div>
        </div>
      ),
    },
    {
      key: 'scope',
      header: 'Lock Scope',
      render: (r) => (
        <Badge variant={r.module_code ? 'attention' : 'danger'}>
          {r.module_code ? `Module: ${r.module_code}` : 'Full Login Locked'}
        </Badge>
      ),
    },
    { key: 'reason', header: 'Reason', render: (r) => <span className="text-xs">{r.reason || '—'}</span> },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge variant={r.is_locked ? 'danger' : 'success'}>
          {r.is_locked ? 'Locked' : 'Unlocked'}
        </Badge>
      ),
    },
    {
      key: 'locked_at',
      header: 'Locked At',
      render: (r) => <span className="text-xs text-[#5D676E]">{new Date(r.locked_at).toLocaleDateString('en-IN')}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) =>
        r.is_locked ? (
          <Button variant="secondary" size="sm" onClick={() => handleUnlock(r.id)}>
            Unlock Access
          </Button>
        ) : (
          <span className="text-xs text-[#5D676E]">Unlocked</span>
        ),
    },
  ];

  const secretKeyCols: Column<any>[] = [
    { key: 'name', header: 'Key Name', render: (r) => <span className="font-semibold">{r.name}</span> },
    {
      key: 'last4',
      header: 'Secret Suffix',
      render: (r) => <code className="text-xs bg-[#F4F6F3] px-2 py-0.5 rounded">••••{r.last4}</code>,
    },
    {
      key: 'scopes',
      header: 'Scopes',
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          {(r.scopes || []).map((s: string) => (
            <Badge key={s} variant="info">
              {s}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge variant={r.is_active ? 'success' : 'neutral'}>
          {r.is_active ? 'Active' : 'Revoked'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex gap-2">
          {r.is_active && (
            <Button variant="secondary" size="sm" onClick={() => handleRegenerateKey(r.id)}>
              Regenerate Key
            </Button>
          )}
          <Button variant="danger" size="sm" onClick={() => setDeletingKeyId(r.id)}>
            Delete Key
          </Button>
        </div>
      ),
    },
  ];

  const reportCols: Column<any>[] = [
    {
      key: 'user',
      header: 'User',
      render: (r) => (
        <div>
          <div className="font-semibold text-[#22272B]">{r.full_name}</div>
          <div className="text-xs text-[#5D676E]">{r.username}</div>
        </div>
      ),
    },
    {
      key: 'roles',
      header: 'Roles',
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          {(r.roles || []).map((role: string) => (
            <Badge key={role} variant="neutral">
              {role}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: 'modules',
      header: 'Module Access',
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          {(r.module_access || []).length > 0 ? (
            r.module_access.map((m: any) => (
              <Badge key={m.module_code} variant="info">
                {m.module_code}
              </Badge>
            ))
          ) : (
            <span className="text-xs text-[#5D676E]">Role-based only</span>
          )}
        </div>
      ),
    },
    {
      key: 'lock_status',
      header: 'Login Status',
      render: (r) => (
        <Badge variant={r.has_active_lock ? 'danger' : 'success'}>
          {r.has_active_lock ? 'Locked' : 'Active'}
        </Badge>
      ),
    },
    {
      key: 'activity',
      header: 'Last Login / Failures',
      render: (r) => (
        <div className="text-xs text-[#5D676E]">
          <div>
            {r.last_succeeded_login
              ? new Date(r.last_succeeded_login).toLocaleDateString('en-IN')
              : 'Never signed in'}
          </div>
          <div>{r.failed_login_count || 0} failed attempt(s)</div>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Access Management"
        purpose="Manage who can open which module, lock or unlock user logins, configure student portal access, and generate API secret keys"
        action={
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.location.href = '/access-management/security-testing';
                }
              }}
            >
              Security Testing
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                if (activeTab === 'module_access') setIsGrantSheetOpen(true);
                else if (activeTab === 'lock_unlock') setIsLockSheetOpen(true);
                else if (activeTab === 'secret_keys') setIsKeySheetOpen(true);
                else setIsGrantSheetOpen(true);
              }}
            >
              {activeTab === 'lock_unlock'
                ? '+ Lock User Access'
                : activeTab === 'secret_keys'
                ? '+ Generate Secret Key'
                : '+ Grant Module Access'}
            </Button>
          </div>
        }
      />

      {error && (
        <div className="p-4 bg-[#FCE9E7] border border-[#B42318] text-[#B42318] rounded-md text-sm">
          <strong>Error:</strong> {error}
        </div>
      )}
      {successMsg && (
        <div className="p-4 bg-[#E5F3EB] border border-[#1F7A4D] text-[#1F7A4D] rounded-md text-sm">
          {successMsg}
        </div>
      )}

      {/* One-time Secret Key Banner */}
      {revealedSecretKey && (
        <div className="p-5 bg-[#FBF1DA] border border-[#E3A21A] rounded-md space-y-2">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-[#22272B]">
              Copy Your New Secret Key ({revealedSecretKey.name})
            </h3>
            <Button variant="quiet" size="sm" onClick={() => setRevealedSecretKey(null)}>
              Dismiss
            </Button>
          </div>
          <p className="text-xs text-[#5D676E]">
            This secret key is shown once and cannot be retrieved later. Store it securely in your integration secret manager.
          </p>
          <div className="p-3 bg-white border border-[#D5DBD7] rounded font-mono text-xs text-[#1E3A5F] select-all break-all">
            {revealedSecretKey.secretKey}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-[#D5DBD7] flex gap-2 overflow-x-auto text-sm">
        {[
          { key: 'module_access', label: 'Module Access' },
          { key: 'lock_unlock', label: 'Lock / Unlock Access' },
          { key: 'secret_keys', label: 'Secret Key Generation' },
          { key: 'reports', label: 'Module & User Access Report' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key as TabKey)}
            className={`py-2.5 px-4 font-semibold whitespace-nowrap border-b-2 transition-colors ${
              activeTab === t.key
                ? 'border-[#1E3A5F] text-[#1E3A5F]'
                : 'border-transparent text-[#5D676E] hover:text-[#22272B]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: MODULE ACCESS */}
      {activeTab === 'module_access' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="Search user or module..."
                value={moduleSearch}
                onChange={(e) => setModuleSearch(e.target.value)}
                className="text-sm border border-[#D5DBD7] rounded px-3 py-1.5"
              />
              <select
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="text-sm border border-[#D5DBD7] rounded px-3 py-1.5 bg-white"
              >
                <option value="">All Modules</option>
                {modules.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.name} ({m.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  window.location.href = `/api/v1/access-management/module-access/export?module_code=${moduleFilter}`;
                }}
              >
                Export CSV
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
                Import Batch
              </Button>
              <Button variant="primary" size="sm" onClick={() => setIsGrantSheetOpen(true)}>
                + Grant Module Access
              </Button>
            </div>
          </div>

          <DataTable
            columns={moduleAccessCols}
            data={moduleAccessList}
            keyExtractor={(r) => `${r.user_id}_${r.module_code}`}
            emptyMessage="No explicit module access grants found."
          />
        </div>
      )}

      {/* TAB 2: LOCK / UNLOCK ACCESS */}
      {activeTab === 'lock_unlock' && (
        <div className="space-y-6">
          {/* Set On/Off Settings Panel */}
          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
            <div className="flex justify-between items-center border-b border-[#D5DBD7] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#22272B]">On / Off Access Control Settings</h2>
                <p className="text-xs text-[#5D676E]">
                  Configure global access switches and Student Details Access Control policies
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleSaveSettings(settings)}
              >
                Save Settings
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase text-[#5D676E]">General Login Switches</h3>
                <label className="flex items-center justify-between p-3 bg-[#F4F6F3] rounded border border-[#D5DBD7] text-xs">
                  <span className="font-semibold text-[#22272B]">Global Maintenance Lockdown (On/Off)</span>
                  <input
                    type="checkbox"
                    checked={settings.globalLockdownEnabled}
                    onChange={(e) =>
                      setSettings({ ...settings, globalLockdownEnabled: e.target.checked })
                    }
                  />
                </label>
                <label className="flex items-center justify-between p-3 bg-[#F4F6F3] rounded border border-[#D5DBD7] text-xs">
                  <span className="font-semibold text-[#22272B]">Auto-Lock on Failed Attempts</span>
                  <input
                    type="checkbox"
                    checked={settings.autoLockOnFailedAttempts}
                    onChange={(e) =>
                      setSettings({ ...settings, autoLockOnFailedAttempts: e.target.checked })
                    }
                  />
                </label>
                <label className="flex items-center justify-between p-3 bg-[#F4F6F3] rounded border border-[#D5DBD7] text-xs">
                  <span className="font-semibold text-[#22272B]">Enable Faculty Module Locking</span>
                  <input
                    type="checkbox"
                    checked={settings.facultyLockingEnabled}
                    onChange={(e) =>
                      setSettings({ ...settings, facultyLockingEnabled: e.target.checked })
                    }
                  />
                </label>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase text-[#5D676E]">
                  Student Details Access Control
                </h3>
                <label className="flex items-center justify-between p-3 bg-[#F4F6F3] rounded border border-[#D5DBD7] text-xs">
                  <span className="font-semibold text-[#22272B]">Allow Student Profile Self-Edit</span>
                  <input
                    type="checkbox"
                    checked={settings.studentDetailsAccessControl?.allowProfileEdit}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        studentDetailsAccessControl: {
                          ...settings.studentDetailsAccessControl,
                          allowProfileEdit: e.target.checked,
                        },
                      })
                    }
                  />
                </label>
                <label className="flex items-center justify-between p-3 bg-[#F4F6F3] rounded border border-[#D5DBD7] text-xs">
                  <span className="font-semibold text-[#22272B]">Allow Document Downloads</span>
                  <input
                    type="checkbox"
                    checked={settings.studentDetailsAccessControl?.allowDocumentDownload}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        studentDetailsAccessControl: {
                          ...settings.studentDetailsAccessControl,
                          allowDocumentDownload: e.target.checked,
                        },
                      })
                    }
                  />
                </label>
                <label className="flex items-center justify-between p-3 bg-[#F4F6F3] rounded border border-[#D5DBD7] text-xs">
                  <span className="font-semibold text-[#22272B]">Lock Fee Defaulters Login</span>
                  <input
                    type="checkbox"
                    checked={settings.studentDetailsAccessControl?.lockDefaultersLogin}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        studentDetailsAccessControl: {
                          ...settings.studentDetailsAccessControl,
                          lockDefaultersLogin: e.target.checked,
                        },
                      })
                    }
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Active Lock List */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Search locked users..."
                  value={lockSearch}
                  onChange={(e) => setLockSearch(e.target.value)}
                  className="text-sm border border-[#D5DBD7] rounded px-3 py-1.5"
                />
                <select
                  value={lockStatusFilter}
                  onChange={(e) => setLockStatusFilter(e.target.value as any)}
                  className="text-sm border border-[#D5DBD7] rounded px-3 py-1.5 bg-white"
                >
                  <option value="all">All Locks</option>
                  <option value="active">Active Locks</option>
                  <option value="unlocked">Unlocked History</option>
                </select>
              </div>

              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    window.location.href = `/api/v1/access-management/locks/export?status=${lockStatusFilter}`;
                  }}
                >
                  Export CSV
                </Button>
                <Button variant="primary" size="sm" onClick={() => setIsLockSheetOpen(true)}>
                  + Lock User / Module
                </Button>
              </div>
            </div>

            <DataTable
              columns={lockCols}
              data={locks}
              keyExtractor={(r) => r.id}
              emptyMessage="No lock records found."
            />
          </div>

          {/* Student Details Access Control Quick Table */}
          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-3">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#22272B]">Student Login Access Control</h3>
                <p className="text-xs text-[#5D676E]">Quickly lock or unlock individual student accounts</p>
              </div>
              <input
                type="text"
                placeholder="Search student or admission no..."
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                className="text-sm border border-[#D5DBD7] rounded px-3 py-1.5"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[11px] uppercase text-[#5D676E]">
                  <tr>
                    <th className="py-2 px-3">Admission No</th>
                    <th className="py-2 px-3">Student Name</th>
                    <th className="py-2 px-3">Username</th>
                    <th className="py-2 px-3">Login Status</th>
                    <th className="py-2 px-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {studentAccessRows.map((s) => (
                    <tr key={s.student_id}>
                      <td className="py-2 px-3 font-mono text-xs">{s.admission_no}</td>
                      <td className="py-2 px-3 font-semibold">{s.student_name}</td>
                      <td className="py-2 px-3 text-xs text-[#5D676E]">{s.username}</td>
                      <td className="py-2 px-3">
                        <Badge variant={s.is_login_locked ? 'danger' : 'success'}>
                          {s.is_login_locked ? 'Locked' : 'Active'}
                        </Badge>
                      </td>
                      <td className="py-2 px-3">
                        <Button
                          variant={s.is_login_locked ? 'secondary' : 'danger'}
                          size="sm"
                          onClick={() => handleToggleStudentLock(s.student_id, !s.is_login_locked)}
                        >
                          {s.is_login_locked ? 'Unlock Login' : 'Lock Login'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SECRET KEY GENERATION & ALLOWED ORIGINS */}
      {activeTab === 'secret_keys' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <select
              value={keyStatusFilter}
              onChange={(e) => setKeyStatusFilter(e.target.value as any)}
              className="text-sm border border-[#D5DBD7] rounded px-3 py-1.5 bg-white"
            >
              <option value="all">All Secret Keys</option>
              <option value="active">Active Only</option>
              <option value="revoked">Revoked Only</option>
            </select>

            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  window.location.href = `/api/v1/access-management/secret-keys/export?status=${keyStatusFilter}`;
                }}
              >
                Export Keys CSV
              </Button>
              <Button variant="primary" size="sm" onClick={() => setIsKeySheetOpen(true)}>
                + Generate Secret Key
              </Button>
            </div>
          </div>

          <DataTable
            columns={secretKeyCols}
            data={secretKeys}
            keyExtractor={(r) => r.id}
            emptyMessage="No API secret keys generated yet."
          />

          {/* Allowed Origins Section */}
          <div className="bg-white border border-[#D5DBD7] rounded-md p-5 space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="text-sm font-bold text-[#22272B]">Allowed Integration Origins (Domains & IPs)</h3>
                <p className="text-xs text-[#5D676E]">Whitelist domains or IP addresses authorized to call integration endpoints</p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setIsOriginSheetOpen(true)}>
                + Add Allowed Origin
              </Button>
            </div>

            <div className="divide-y divide-[#D5DBD7]">
              {allowedOrigins.map((o) => (
                <div key={o.id} className="py-2.5 flex justify-between items-center text-xs">
                  <div className="flex items-center gap-3">
                    <Badge variant="info">{o.integration}</Badge>
                    <Badge variant="neutral">{o.kind.toUpperCase()}</Badge>
                    <span className="font-mono text-[#22272B]">{o.value}</span>
                  </div>
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={async () => {
                      await fetch(`/api/v1/access-management/allowed-origins/${o.id}`, { method: 'DELETE' });
                      loadSecretKeysAndOrigins();
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ))}
              {allowedOrigins.length === 0 && (
                <p className="text-xs text-[#5D676E] italic py-2">No allowed origins configured.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MODULE AND USER WISE ACCESS REPORT */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="Search user..."
                value={reportSearch}
                onChange={(e) => setReportSearch(e.target.value)}
                className="text-sm border border-[#D5DBD7] rounded px-3 py-1.5"
              />
              <select
                value={reportModuleFilter}
                onChange={(e) => setReportModuleFilter(e.target.value)}
                className="text-sm border border-[#D5DBD7] rounded px-3 py-1.5 bg-white"
              >
                <option value="">All Modules</option>
                {modules.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  window.location.href = `/api/v1/access-management/reports/module-user-access/export?module_code=${reportModuleFilter}&search=${reportSearch}`;
                }}
              >
                Export Report CSV
              </Button>
              <Button variant="primary" size="sm" onClick={handleRenderReportPdf}>
                Print Report PDF
              </Button>
            </div>
          </div>

          {pdfNotice && (
            <div className="p-3 bg-[#E5F3EB] border border-[#1F7A4D] text-[#1F7A4D] rounded text-xs font-semibold">
              {pdfNotice}
            </div>
          )}

          <DataTable
            columns={reportCols}
            data={reportRows}
            keyExtractor={(r) => r.user_id}
            emptyMessage="No user access records match the selected filters."
          />

          {/* Recent Login Activity Log */}
          <div className="bg-white border border-[#D5DBD7] rounded-md p-5">
            <h3 className="text-sm font-bold text-[#22272B] mb-3">Recent Login Activity Audit</h3>
            <div className="space-y-2">
              {recentLogins.map((la) => (
                <div key={la.id} className="flex justify-between items-center text-xs p-2 bg-[#F4F6F3] rounded">
                  <div>
                    <span className="font-semibold text-[#22272B]">{la.username}</span>{' '}
                    <span className="text-[#5D676E]">via {la.channel} ({la.ip || 'local'})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={la.succeeded ? 'success' : 'danger'}>
                      {la.succeeded ? 'Succeeded' : 'Failed'}
                    </Badge>
                    <span className="text-[#5D676E]">{new Date(la.at).toLocaleString('en-IN')}</span>
                  </div>
                </div>
              ))}
              {recentLogins.length === 0 && (
                <p className="text-xs text-[#5D676E] italic">No recent login activity recorded.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SIDESHEET: Grant Module Access */}
      <SideSheet
        isOpen={isGrantSheetOpen}
        onClose={() => setIsGrantSheetOpen(false)}
        title="Grant Module Access"
        subtitle="Allow a user to open an enabled module"
      >
        <form onSubmit={handleGrantModuleAccess} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">User *</label>
            <select
              required
              value={grantForm.userId}
              onChange={(e) => setGrantForm({ ...grantForm, userId: e.target.value })}
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 bg-white"
            >
              <option value="">Select User</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.first_name} {u.last_name || ''} ({u.username})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">Module *</label>
            <select
              required
              value={grantForm.moduleCode}
              onChange={(e) => setGrantForm({ ...grantForm, moduleCode: e.target.value })}
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 bg-white"
            >
              <option value="">Select Module</option>
              {modules.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.name} ({m.code})
                </option>
              ))}
            </select>
          </div>
          <div className="pt-4 flex justify-end gap-2 border-t border-[#D5DBD7]">
            <Button type="button" variant="quiet" size="sm" onClick={() => setIsGrantSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Grant Module Access
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* SIDESHEET: Lock User / Module */}
      <SideSheet
        isOpen={isLockSheetOpen}
        onClose={() => setIsLockSheetOpen(false)}
        title="Lock User or Module Access"
        subtitle="Locking a login immediately revokes active sessions"
      >
        <form onSubmit={handleLockSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">User *</label>
            <select
              required
              value={lockForm.userId}
              onChange={(e) => setLockForm({ ...lockForm, userId: e.target.value })}
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 bg-white"
            >
              <option value="">Select User</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.first_name} {u.last_name || ''} ({u.username})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Module Scope (Leave blank to lock entire login)
            </label>
            <select
              value={lockForm.moduleCode}
              onChange={(e) => setLockForm({ ...lockForm, moduleCode: e.target.value })}
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 bg-white"
            >
              <option value="">Entire Login (All Modules)</option>
              {modules.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.name} ({m.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">Reason *</label>
            <input
              type="text"
              required
              value={lockForm.reason}
              onChange={(e) => setLockForm({ ...lockForm, reason: e.target.value })}
              placeholder="e.g. Security audit / Pending clearance"
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>
          <div className="pt-4 flex justify-end gap-2 border-t border-[#D5DBD7]">
            <Button type="button" variant="quiet" size="sm" onClick={() => setIsLockSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" size="sm">
              Lock Access Now
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* SIDESHEET: Generate Secret Key */}
      <SideSheet
        isOpen={isKeySheetOpen}
        onClose={() => setIsKeySheetOpen(false)}
        title="Generate API Secret Key"
        subtitle="Only a SHA-256 hash and last 4 characters are stored"
      >
        <form onSubmit={handleCreateSecretKey} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">Key Name *</label>
            <input
              type="text"
              required
              value={keyForm.name}
              onChange={(e) => setKeyForm({ ...keyForm, name: e.target.value })}
              placeholder="e.g. Admission Portal Webhook"
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Scopes (comma-separated)
            </label>
            <input
              type="text"
              value={keyForm.scopes}
              onChange={(e) => setKeyForm({ ...keyForm, scopes: e.target.value })}
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>
          <div className="pt-4 flex justify-end gap-2 border-t border-[#D5DBD7]">
            <Button type="button" variant="quiet" size="sm" onClick={() => setIsKeySheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Generate Secret Key
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* SIDESHEET: Add Allowed Origin */}
      <SideSheet
        isOpen={isOriginSheetOpen}
        onClose={() => setIsOriginSheetOpen(false)}
        title="Add Allowed Origin"
        subtitle="Allow an integration domain or IP address"
      >
        <form onSubmit={handleCreateOrigin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">Integration *</label>
            <input
              type="text"
              required
              value={originForm.integration}
              onChange={(e) => setOriginForm({ ...originForm, integration: e.target.value })}
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">Kind</label>
            <select
              value={originForm.kind}
              onChange={(e) => setOriginForm({ ...originForm, kind: e.target.value as any })}
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 bg-white"
            >
              <option value="domain">Domain</option>
              <option value="ip">IP Address</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">Value *</label>
            <input
              type="text"
              required
              placeholder="e.g. https://admissions.college.edu"
              value={originForm.value}
              onChange={(e) => setOriginForm({ ...originForm, value: e.target.value })}
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>
          <div className="pt-4 flex justify-end gap-2 border-t border-[#D5DBD7]">
            <Button type="button" variant="quiet" size="sm" onClick={() => setIsOriginSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Add Origin
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* SIDESHEET: Import Batch */}
      {importOpen && (
        <SideSheet
          isOpen={importOpen}
          onClose={() => {
            setImportOpen(false);
            setImportResult(null);
          }}
          title="Import Module Access"
          subtitle="Paste JSON array of { username, module_code } entries"
        >
          <div className="space-y-4">
            <textarea
              rows={6}
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              className="w-full font-mono text-xs border border-[#D5DBD7] rounded p-2"
            />
            {importResult && (
              <div className="p-3 bg-[#F4F6F3] border border-[#D5DBD7] rounded text-xs">
                <p className="font-bold text-[#1F7A4D]">Imported: {importResult.imported}</p>
                {importResult.errors.length > 0 && (
                  <p className="text-[#B42318] mt-1">
                    Errors: {importResult.errors.map((e) => `Row ${e.row}: ${e.error}`).join('; ')}
                  </p>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-3 border-t border-[#D5DBD7]">
              <Button variant="quiet" size="sm" onClick={() => setImportOpen(false)}>
                Close
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  setError(null);
                  try {
                    const parsed = JSON.parse(importJsonText);
                    const res = await fetch('/api/v1/access-management/module-access/import', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ data: Array.isArray(parsed) ? parsed : [parsed] }),
                    });
                    if (!res.ok) throw new Error('Import failed');
                    setImportResult(await res.json());
                    loadModuleAccess();
                  } catch (err: any) {
                    setError(err.message);
                  }
                }}
              >
                Run Import
              </Button>
            </div>
          </div>
        </SideSheet>
      )}

      {/* DIALOG: Remove Module Access */}
      <Dialog
        isOpen={Boolean(removingAccess)}
        onClose={() => setRemovingAccess(null)}
        title="Remove Module Access"
        description={`Remove module access for ${removingAccess?.label}?`}
        confirmLabel="Remove Access"
        variant="danger"
        onConfirm={handleConfirmRemoveAccess}
      />

      {/* DIALOG: Delete Secret Key */}
      <Dialog
        isOpen={Boolean(deletingKeyId)}
        onClose={() => setDeletingKeyId(null)}
        title="Delete API Secret Key"
        description="Are you sure you want to permanently delete this API secret key? Integrations using it will stop working."
        confirmLabel="Delete Secret Key"
        variant="danger"
        onConfirm={handleConfirmDeleteKey}
      />
    </div>
  );
}
