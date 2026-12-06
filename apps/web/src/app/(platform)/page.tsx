'use client';

import React, { useState, useEffect } from 'react';
import { PageHeader, Button, Badge, DataTable, SideSheet } from '@campus-erp/ui';

export default function PlatformDashboardPage() {
  const [colleges, setColleges] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOnboardOpen, setIsOnboardOpen] = useState(false);
  const [selectedCollege, setSelectedCollege] = useState<any | null>(null);
  const [modules, setModules] = useState<any[]>([]);

  // Form state
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState('autonomous_college');
  const [hostname, setHostname] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminFirstName, setAdminFirstName] = useState('');
  const [adminLastName, setAdminLastName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchColleges = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/v1/platform/colleges');
      if (res.ok) {
        const data = await res.json();
        setColleges(data || []);
      }
    } catch (err) {
      console.error('Failed to fetch colleges:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchColleges();
  }, []);

  const handleOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/v1/platform/colleges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          name,
          type,
          hostname,
          adminEmail,
          adminFirstName,
          adminLastName,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || err.title || 'Onboarding failed');
      }

      setIsOnboardOpen(false);
      setCode('');
      setName('');
      setHostname('');
      setAdminEmail('');
      setAdminFirstName('');
      setAdminLastName('');
      await fetchColleges();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const openSwitchboard = async (college: any) => {
    setSelectedCollege(college);
    try {
      const res = await fetch(`/api/v1/platform/colleges/${college.id}/modules`);
      if (res.ok) {
        const data = await res.json();
        setModules(data || []);
      }
    } catch (err) {
      console.error('Failed to load college modules:', err);
    }
  };

  const toggleModule = async (moduleCode: string, currentEnabled: boolean) => {
    if (!selectedCollege) return;
    try {
      const res = await fetch(`/api/v1/platform/colleges/${selectedCollege.id}/modules`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          moduleCode,
          enabled: !currentEnabled,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || err.title || 'Failed to toggle module');
      }

      // Refresh modules list
      const updated = await fetch(`/api/v1/platform/colleges/${selectedCollege.id}/modules`).then((r) => r.json());
      setModules(updated || []);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const columns = [
    { key: 'code', header: 'Code' },
    { key: 'name', header: 'College Name' },
    {
      key: 'type',
      header: 'Institution Type',
      render: (r: any) => <span className="capitalize">{r.type.replace('_', ' ')}</span>,
    },
    { key: 'hostname', header: 'Tenant Host' },
    {
      key: 'status',
      header: 'Status',
      render: (r: any) => (
        <Badge variant={r.status === 'active' ? 'success' : 'danger'}>
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r: any) => (
        <Button variant="secondary" size="sm" onClick={() => openSwitchboard(r)}>
          Modules Switchboard
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="College Tenants & Subscriptions"
        purpose="Onboard institutions, allocate tenant domains, and configure module switchboards"
        action={
          <Button variant="primary" size="md" onClick={() => setIsOnboardOpen(true)}>
            Onboard College
          </Button>
        }
      />

      <DataTable
        columns={columns}
        data={colleges}
        loading={loading}
        keyExtractor={(item) => item.id}
      />

      {/* Onboard Drawer */}
      <SideSheet
        isOpen={isOnboardOpen}
        onClose={() => setIsOnboardOpen(false)}
        title="Onboard New College"
        subtitle="Provision tenant domain, admin user, and database schema context"
      >
        <form onSubmit={handleOnboard} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase tracking-wider mb-1">
              College Code
            </label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. gce-pune"
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase tracking-wider mb-1">
              College Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Government College of Engineering"
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase tracking-wider mb-1">
              Institution Type
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            >
              <option value="autonomous_college">Autonomous College</option>
              <option value="affiliated_college">Affiliated College</option>
              <option value="university">University</option>
              <option value="institute">Institute / Polytechnic</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase tracking-wider mb-1">
              Tenant Domain (Hostname)
            </label>
            <input
              type="text"
              required
              value={hostname}
              onChange={(e) => setHostname(e.target.value)}
              placeholder="e.g. gce.localhost or erp.gce.ac.in"
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase tracking-wider mb-1">
              Admin First Name
            </label>
            <input
              type="text"
              required
              value={adminFirstName}
              onChange={(e) => setAdminFirstName(e.target.value)}
              placeholder="e.g. Rajesh"
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase tracking-wider mb-1">
              Admin Last Name
            </label>
            <input
              type="text"
              value={adminLastName}
              onChange={(e) => setAdminLastName(e.target.value)}
              placeholder="e.g. More"
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase tracking-wider mb-1">
              Admin Email
            </label>
            <input
              type="email"
              required
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              placeholder="admin@college.edu"
              className="w-full text-sm px-3 py-2 border border-[#D5DBD7] rounded bg-[#F4F6F3]"
            />
          </div>

          <div className="pt-4">
            <Button type="submit" variant="primary" size="md" loading={isSubmitting} className="w-full">
              Complete Onboarding
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* Switchboard Drawer */}
      <SideSheet
        isOpen={!!selectedCollege}
        onClose={() => setSelectedCollege(null)}
        title={`Module Switchboard: ${selectedCollege?.name || ''}`}
        subtitle={`Type: ${selectedCollege?.type || ''} • Host: ${selectedCollege?.hostname || ''}`}
      >
        <div className="space-y-3">
          <p className="text-xs text-[#5D676E] mb-2">
            Switch product modules on or off. Core modules cannot be disabled. Dependency and institution type checks are enforced automatically.
          </p>

          <div className="divide-y divide-[#D5DBD7] border border-[#D5DBD7] rounded-md bg-white">
            {modules.map((m) => (
              <div key={m.code} className="p-3 flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-[#22272B] flex items-center gap-2">
                    {m.name}
                    {m.is_core && <Badge variant="neutral">Core</Badge>}
                  </div>
                  <div className="text-xs text-[#5D676E] mt-0.5">
                    Suite: <span className="capitalize">{m.suite}</span>
                    {m.requires && m.requires.length > 0 && (
                      <span> • Requires: {m.requires.join(', ')}</span>
                    )}
                  </div>
                </div>

                <Button
                  variant={m.enabled ? 'danger' : 'primary'}
                  size="sm"
                  disabled={m.is_core}
                  onClick={() => toggleModule(m.code, m.enabled)}
                >
                  {m.is_core ? 'Active' : m.enabled ? 'Turn Off' : 'Switch On'}
                </Button>
              </div>
            ))}
          </div>
        </div>
      </SideSheet>
    </div>
  );
}
