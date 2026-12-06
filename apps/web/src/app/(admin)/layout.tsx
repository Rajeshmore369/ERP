'use client';

import React, { useEffect, useState } from 'react';
import { Sidebar, TopBar, NavSuite } from '@campus-erp/ui';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [suites, setSuites] = useState<NavSuite[]>([]);
  const [user, setUser] = useState<any>(null);
  const [collegeName, setCollegeName] = useState('Campus ERP');

  useEffect(() => {
    // Fetch current user and navigation
    async function init() {
      try {
        const userRes = await fetch('/api/v1/me');
        if (userRes.ok) {
          const userData = await userRes.json();
          setUser(userData);
        }

        const navRes = await fetch('/api/v1/me/navigation');
        if (navRes.ok) {
          const navData = await navRes.json();
          setSuites(navData.suites || []);
        }
      } catch (err) {
        console.error('Failed to load navigation:', err);
      }
    }
    init();
  }, []);

  const handleLogout = async () => {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#F4F6F3]">
      <Sidebar
        suites={suites}
        currentPath={typeof window !== 'undefined' ? window.location.pathname : ''}
        onNavigate={(path) => {
          if (typeof window !== 'undefined') window.location.href = path;
        }}
        collegeName={collegeName}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <TopBar
          userName={user?.displayName || 'College Administrator'}
          userRole={user?.roles?.[0] || 'Staff'}
          collegeName={collegeName}
          onLogout={handleLogout}
        />
        <main className="flex-1 overflow-y-auto p-6 md:p-8">{children}</main>
      </div>
    </div>
  );
}
