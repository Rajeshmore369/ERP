'use client';

import React from 'react';
import { PageHeader, Badge, Button } from '@campus-erp/ui';

export default function AdminDashboardPage() {
  const stats = [
    { label: 'Active Students', value: '1,420', change: '+12% this term', variant: 'success' as const },
    { label: 'Teaching Faculty', value: '86', change: '4 on leave today', variant: 'neutral' as const },
    { label: 'Today Attendance', value: '92.4%', change: 'Across all batches', variant: 'info' as const },
    { label: 'Pending Fee Dues', value: '₹ 14.8 L', change: '38 challans pending', variant: 'attention' as const },
  ];

  return (
    <div>
      <PageHeader
        title="College Overview"
        purpose="Summary metrics, active terms, and administrative quick actions"
        action={
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                if (typeof window !== 'undefined') window.location.href = '/workspace/summary';
              }}
            >
              Summary Page
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                if (typeof window !== 'undefined') window.location.href = '/workspace';
              }}
            >
              My Workspace
            </Button>
          </div>
        }
      />

      {/* Metric Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map((s, idx) => (
          <div key={idx} className="bg-white border border-[#D5DBD7] rounded-md p-5 shadow-sm">
            <div className="text-xs font-semibold text-[#5D676E] uppercase tracking-wider mb-1">
              {s.label}
            </div>
            <div className="text-2xl font-bold text-[#22272B] tracking-tight">{s.value}</div>
            <div className="mt-2">
              <Badge variant={s.variant}>{s.change}</Badge>
            </div>
          </div>
        ))}
      </div>

      {/* Quick Action Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-[#D5DBD7] rounded-md p-6">
          <h2 className="text-base font-bold text-[#22272B] mb-2">Core Administrative Actions</h2>
          <p className="text-xs text-[#5D676E] mb-4">
            Manage academic years, configure departments, grant role-based permissions, or review audit logs.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm">Institute Settings</Button>
            <Button variant="secondary" size="sm">Access Management</Button>
            <Button variant="secondary" size="sm">Employee Records</Button>
            <Button variant="secondary" size="sm">Student Details</Button>
          </div>
        </div>

        <div className="bg-white border border-[#D5DBD7] rounded-md p-6">
          <h2 className="text-base font-bold text-[#22272B] mb-2">Admissions & Fee Operations</h2>
          <p className="text-xs text-[#5D676E] mb-4">
            Collect fees, generate fee challans, view Razorpay transactions, or release merit lists.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm">Collect Payment</Button>
            <Button variant="secondary" size="sm">Fee Invoices</Button>
            <Button variant="secondary" size="sm">Online Admissions</Button>
            <Button variant="secondary" size="sm">Challan Summary</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
