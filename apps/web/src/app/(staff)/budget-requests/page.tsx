'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, DataTable, Column } from '@campus-erp/ui';

export default function StaffBudgetRequestsUserPage() {
  const [budgets, setBudgets] = useState<any>({
    totals: { total_requested: '0.00', total_approved: '0.00', total_utilised: '0.00' },
    data: [],
    total: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    head: 'equipment',
    amount_requested: '125000.00',
    purpose: '',
  });

  const flash = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
    setTimeout(() => setSuccessMsg(null), 4500);
  };

  const loadMyBudgets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/employee-registration/self-service/budget-requests');
      const body = await res.json();
      if (!res.ok) {
        setError(body?.message || 'Unable to load your budget requests');
      } else {
        setBudgets(body);
        setError(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Network error loading budget requests');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMyBudgets();
  }, [loadMyBudgets]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/v1/employee-registration/self-service/budget-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const body = await res.json();
    if (!res.ok) {
      setError(body?.message || 'Failed to submit budget request');
      return;
    }
    setForm({ title: '', head: 'equipment', amount_requested: '125000.00', purpose: '' });
    flash(`Submitted budget request "${body.title}" for ₹${body.amount_requested}`);
    await loadMyBudgets();
  };

  const columns: Column<any>[] = [
    {
      key: 'title',
      header: 'Request & Head',
      render: (row) => (
        <div>
          <div className="font-semibold text-[#22272B]">{row.title}</div>
          <div className="text-xs text-[#5D676E]">
            {row.head} · {row.department_name || 'Department'} · AY {row.academic_year_code}
          </div>
        </div>
      ),
    },
    {
      key: 'amount_requested',
      header: 'Requested (INR)',
      render: (row) => <span className="font-mono font-medium">₹{row.amount_requested}</span>,
    },
    {
      key: 'amount_approved',
      header: 'Approved (INR)',
      render: (row) => <span className="font-mono text-[#1F7A4D]">₹{row.amount_approved || '0.00'}</span>,
    },
    {
      key: 'amount_utilised',
      header: 'Utilised / Balance',
      render: (row) => (
        <span className="font-mono text-xs text-[#5D676E]">
          ₹{row.amount_utilised} / Bal: ₹{row.balance_available || '0.00'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Workflow Status',
      render: (row) => (
        <Badge
          variant={
            row.status === 'approved'
              ? 'success'
              : row.status === 'rejected'
              ? 'danger'
              : row.status === 'partially_approved'
              ? 'info'
              : 'attention'
          }
        >
          {row.status}
        </Badge>
      ),
    },
    {
      key: 'created_at_ist',
      header: 'Submitted On',
    },
  ];

  return (
    <div className="space-y-6" data-testid="staff-budget-requests-page">
      <PageHeader
        title="Budget Requests"
        purpose="Submit departmental equipment, recurring, and academic event budget proposals and track approval and INR utilisation."
        breadcrumbs={[
          { label: 'Staff Self-Service', href: '/employee-self-service' },
          { label: 'Budget Requests' },
        ]}
        action={
          <a
            href="/employee-self-service"
            className="px-3.5 py-2 rounded-md text-xs font-medium border border-[#D5DBD7] bg-white text-[#23362F] hover:bg-[#F4F6F3]"
          >
            ← Back to Self-Service Portal
          </a>
        }
      />

      {error && (
        <div role="alert" className="p-3 rounded border border-[#B42318] bg-[#B42318]/10 text-[#B42318] text-sm">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="p-3 rounded border border-[#1F7A4D] bg-[#1F7A4D]/10 text-[#1F7A4D] text-sm">
          {successMsg}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" data-testid="staff-budget-totals">
        <div className="p-4 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Total Requested (INR)</div>
          <div className="text-xl font-bold font-mono text-[#22272B] mt-1">
            ₹{budgets?.totals?.total_requested || '0.00'}
          </div>
        </div>
        <div className="p-4 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Total Approved (INR)</div>
          <div className="text-xl font-bold font-mono text-[#1F7A4D] mt-1">
            ₹{budgets?.totals?.total_approved || '0.00'}
          </div>
        </div>
        <div className="p-4 bg-white rounded-md border border-[#D5DBD7]">
          <div className="text-xs text-[#5D676E]">Total Utilised (INR)</div>
          <div className="text-xl font-bold font-mono text-[#1E3A5F] mt-1">
            ₹{budgets?.totals?.total_utilised || '0.00'}
          </div>
        </div>
      </div>

      {/* New Budget Request Form */}
      <section className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-3" data-testid="staff-budget-form">
        <h2 className="text-base font-bold text-[#22272B]">Raise New Budget Request</h2>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <input
            required
            type="text"
            aria-label="Budget request title"
            placeholder="Proposal title (e.g. IoT Sensor Kits)"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="px-3 py-2 border border-[#D5DBD7] rounded"
          />
          <select
            aria-label="Budget head"
            value={form.head}
            onChange={(e) => setForm({ ...form, head: e.target.value })}
            className="px-3 py-2 border border-[#D5DBD7] rounded bg-white"
          >
            <option value="equipment">Equipment & Lab Capital</option>
            <option value="event">Workshop / FDP / Seminar</option>
            <option value="recurring">Recurring Consumables</option>
            <option value="non-recurring">Non-Recurring Infrastructure</option>
          </select>
          <input
            required
            type="text"
            aria-label="Requested amount in INR"
            placeholder="Amount in INR (e.g. 125000.00)"
            value={form.amount_requested}
            onChange={(e) => setForm({ ...form, amount_requested: e.target.value })}
            className="px-3 py-2 border border-[#D5DBD7] rounded font-mono"
          />
          <input
            type="text"
            aria-label="Academic justification"
            placeholder="Purpose / justification"
            value={form.purpose}
            onChange={(e) => setForm({ ...form, purpose: e.target.value })}
            className="px-3 py-2 border border-[#D5DBD7] rounded"
          />
          <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
            <Button type="submit" variant="primary" size="md">
              Submit budget request
            </Button>
          </div>
        </form>
      </section>

      {/* My Budget Requests Table */}
      <DataTable
        columns={columns}
        data={budgets?.data || []}
        loading={loading}
        emptyMessage="You have not submitted any budget requests yet."
        keyExtractor={(row) => row.id}
      />
    </div>
  );
}
