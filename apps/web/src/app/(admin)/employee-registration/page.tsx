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

type AdminTab =
  | 'overview'
  | 'employees'
  | 'lifecycle'
  | 'settings'
  | 'governance'
  | 'requisitions'
  | 'reports';

const STAFF_TYPE_LABELS: Record<string, string> = {
  teaching: 'Teaching',
  non_teaching: 'Non-Teaching',
  technical: 'Technical',
  supporting: 'Supporting',
};

function renderOrganogramTree(nodes: any[], depth = 0): React.ReactNode {
  if (!nodes || nodes.length === 0) return null;
  return (
    <ul className={depth > 0 ? 'ml-5 mt-2 border-l-2 border-[#D5DBD7] pl-4 space-y-2' : 'space-y-3'}>
      {nodes.map((node) => (
        <li key={node.id}>
          <div className="p-3 rounded-md border border-[#D5DBD7] bg-white flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-[#22272B] text-sm flex items-center gap-2">
                <span>{node.full_name}</span>
                <span className="text-xs font-mono text-[#5D676E]">({node.employee_code})</span>
                {node.is_key_person && <Badge variant="attention">Key Person</Badge>}
              </div>
              <div className="text-xs text-[#5D676E]">
                {node.designation} · {STAFF_TYPE_LABELS[node.staff_type] || node.staff_type} ·{' '}
                {node.department_name}
              </div>
            </div>
            {node.children?.length > 0 && (
              <Badge variant="neutral">{node.children.length} direct report(s)</Badge>
            )}
          </div>
          {node.children?.length > 0 && renderOrganogramTree(node.children, depth + 1)}
        </li>
      ))}
    </ul>
  );
}

export default function EmployeeRegistrationAdminPage() {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Core data states
  const [dashboard, setDashboard] = useState<any>(null);
  const [organogram, setOrganogram] = useState<any>(null);
  const [settings, setSettings] = useState<any>({
    designations: [],
    salutations: [],
    employeeRoles: [],
    appointmentTypes: [],
    departments: [],
    customFields: [],
    onboardingTemplates: [],
    offboardingTemplates: [],
    academicYears: [],
  });
  const [sisterInstitutions, setSisterInstitutions] = useState<any[]>([]);

  // Employee directory & filters
  const [employees, setEmployees] = useState<any[]>([]);
  const [empTotal, setEmpTotal] = useState(0);
  const [empPage, setEmpPage] = useState(1);
  const [empFilters, setEmpFilters] = useState({
    search: '',
    staff_type: 'all',
    department_id: 'all',
    status: 'all',
    is_key_person: 'all',
    custom_field_key: '',
    custom_field_value: '',
  });
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);
  const [onlineRegLink, setOnlineRegLink] = useState<any>(null);

  // Add / Edit Employee SideSheet
  const [empSheetOpen, setEmpSheetOpen] = useState(false);
  const [editingEmpId, setEditingEmpId] = useState<string | null>(null);
  const [empForm, setEmpForm] = useState({
    employee_code: '',
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    staff_type: 'teaching',
    designation: 'Assistant Professor',
    department_id: '',
    salutation_id: '',
    employee_role_id: '',
    reports_to_employee_id: '',
    alt_otp_email: '',
    district: 'Bengaluru Urban',
    taluka: 'Bengaluru North',
    city: 'Bengaluru',
    specialization: '',
    blood_group: 'O+',
  });

  // Import & Bulk Activity Modal/SideSheet
  const [importOpen, setImportOpen] = useState(false);
  const [importCsv, setImportCsv] = useState(
    'employee_code,first_name,last_name,email,phone,gender,date_of_birth,staff_type,designation,department_code,employment_type,joined_on,district,taluka,city,alt_otp_email,specialization,blood_group\n,Meera,Nair,meera.nair@demo.edu,+91 9845011122,female,1991-03-10,technical,Laboratory Instructor,CSE,permanent,2026-06-15,Mysuru,Mysuru,Saraswathipuram,,Embedded Systems,A+'
  );
  const [importResult, setImportResult] = useState<any>(null);
  const [bulkActionOpen, setBulkActionOpen] = useState(false);
  const [bulkActionForm, setBulkActionForm] = useState({
    mode: 'alt_email' as 'alt_email' | 'department' | 'link_institute' | 'transfer_institute' | 'default_branch',
    alt_otp_email: '',
    department_id: '',
    linked_institution_id: '',
  });
  const [confirmLockOpen, setConfirmLockOpen] = useState(false);

  // Lifecycle & Form 16 states
  const [lifecycleTasks, setLifecycleTasks] = useState<any[]>([]);
  const [docRequests, setDocRequests] = useState<any[]>([]);
  const [assignTaskForm, setAssignTaskForm] = useState({ employee_id: '', checklist_id: '' });
  const [newDocReqForm, setNewDocReqForm] = useState({ employee_id: '', doc_type: 'form16', financial_year: '2025-26' });

  // Settings builder states
  const [newLookup, setNewLookup] = useState({ list_code: 'designation', label: '', is_key_person_role: false });
  const [newDept, setNewDept] = useState({ code: '', name: '', kind: 'academic' });
  const [newCustomField, setNewCustomField] = useState({ section: 'Academic', key: '', label: '', field_type: 'text' });
  const [checklistStep, setChecklistStep] = useState<1 | 2>(1);
  const [editingChecklistId, setEditingChecklistId] = useState<string | null>(null);
  const [checklistForm, setChecklistForm] = useState({
    kind: 'onboarding' as 'onboarding' | 'offboarding',
    name: '',
    role_code: 'faculty',
    role_label: 'Teaching Faculty',
    section_count: 2,
    header_html: '<header><h3>Staff Verification Sheet</h3></header>',
    footer_html: '<footer><small>Establishment & HR Section</small></footer>',
    is_active: true,
    sections: [
      { title: 'Section 1: HR & Document Verification', steps: [{ key: 'verify_docs', label: 'Verify original certificates' }] },
      { title: 'Section 2: Department & IT Handover', steps: [{ key: 'activate_erp', label: 'Activate Campus ERP login' }] },
    ],
  });

  // Governance: Policies, Incidents, Disciplinary Cases, Health Checkups
  const [policies, setPolicies] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [disciplinaryCases, setDisciplinaryCases] = useState<any[]>([]);
  const [healthCheckups, setHealthCheckups] = useState<any[]>([]);
  const [policyForm, setPolicyForm] = useState({ title: '', version: 1, effective_from: '2026-08-01' });
  const [incidentForm, setIncidentForm] = useState({
    against_employee_id: '',
    occurred_on: '2026-07-10',
    category: 'code_of_conduct',
    description: '',
  });
  const [healthForm, setHealthForm] = useState({
    person_id: '',
    checked_on: '2026-07-01',
    kind: 'annual_medical',
    fitness: 'fit',
    findings: 'Fit for academic and laboratory duties',
  });

  // Requisitions & Budgets
  const [recruitments, setRecruitments] = useState<any[]>([]);
  const [budgets, setBudgets] = useState<any>({ totals: {}, data: [] });
  const [recForm, setRecForm] = useState({
    kind: 'recruitment' as 'recruitment' | 'staff_requisition',
    department_id: '',
    positions: 1,
    qualification: '',
    justification: '',
    needed_by: '2026-09-01',
  });
  const [budgetForm, setBudgetForm] = useState({
    title: '',
    head: 'equipment',
    department_id: '',
    amount_requested: '150000.00',
    purpose: '',
  });

  // Reports & Activity Logs
  const [reportSubView, setReportSubView] = useState<'location' | 'registered' | 'joined_relieved' | 'activity_logs'>('location');
  const [locationFilters, setLocationFilters] = useState({ district: 'all', taluka: 'all', city: 'all' });
  const [locationReport, setLocationReport] = useState<any>(null);
  const [joinedRelievedReport, setJoinedRelievedReport] = useState<any>(null);
  const [activityLogScope, setActivityLogScope] = useState<'all' | 'employee' | 'student'>('all');
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [printTemplate, setPrintTemplate] = useState<any>(null);
  const [pdfRenderJob, setPdfRenderJob] = useState<any>(null);

  const flash = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
    setTimeout(() => setSuccessMsg(null), 4500);
  };

  const loadCoreData = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, orgRes, setRes, sisRes] = await Promise.all([
        fetch('/api/v1/employee-registration/dashboard'),
        fetch('/api/v1/employee-registration/organogram'),
        fetch('/api/v1/employee-registration/settings'),
        fetch('/api/v1/employee-registration/sister-institutions'),
      ]);
      if (dashRes.ok) setDashboard(await dashRes.json());
      if (orgRes.ok) setOrganogram(await orgRes.json());
      if (setRes.ok) setSettings(await setRes.json());
      if (sisRes.ok) setSisterInstitutions(await sisRes.json());
    } catch (err: any) {
      setError(err?.message || 'Failed to load Employee Registration module');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadEmployees = useCallback(async () => {
    const qs = new URLSearchParams({ page: String(empPage), limit: '20' });
    Object.entries(empFilters).forEach(([k, v]) => {
      if (v && v !== 'all') qs.set(k, v);
    });
    const res = await fetch(`/api/v1/employee-registration/employees?${qs.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setEmployees(data.data || []);
      setEmpTotal(data.total || 0);
    }
  }, [empPage, empFilters]);

  const loadTabDetails = useCallback(async () => {
    if (activeTab === 'employees') {
      await loadEmployees();
      const linkRes = await fetch('/api/v1/employee-registration/online-registration/link');
      if (linkRes.ok) setOnlineRegLink(await linkRes.json());
    } else if (activeTab === 'lifecycle') {
      const [tRes, dRes] = await Promise.all([
        fetch('/api/v1/employee-registration/lifecycle-tasks'),
        fetch('/api/v1/employee-registration/document-requests'),
      ]);
      if (tRes.ok) setLifecycleTasks((await tRes.json()).data || []);
      if (dRes.ok) setDocRequests((await dRes.json()).data || []);
    } else if (activeTab === 'governance') {
      const [pRes, iRes, cRes, hRes] = await Promise.all([
        fetch('/api/v1/employee-registration/hr-policies'),
        fetch('/api/v1/employee-registration/incident-reports'),
        fetch('/api/v1/employee-registration/disciplinary-cases'),
        fetch('/api/v1/employee-registration/health-checkups'),
      ]);
      if (pRes.ok) setPolicies((await pRes.json()).data || []);
      if (iRes.ok) setIncidents((await iRes.json()).data || []);
      if (cRes.ok) setDisciplinaryCases((await cRes.json()).data || []);
      if (hRes.ok) setHealthCheckups((await hRes.json()).data || []);
    } else if (activeTab === 'requisitions') {
      const [rRes, bRes] = await Promise.all([
        fetch('/api/v1/employee-registration/recruitment-requests'),
        fetch('/api/v1/employee-registration/budget-requests'),
      ]);
      if (rRes.ok) setRecruitments((await rRes.json()).data || []);
      if (bRes.ok) setBudgets(await bRes.json());
    } else if (activeTab === 'reports') {
      const locQs = new URLSearchParams();
      if (locationFilters.district !== 'all') locQs.set('district', locationFilters.district);
      if (locationFilters.taluka !== 'all') locQs.set('taluka', locationFilters.taluka);
      if (locationFilters.city !== 'all') locQs.set('city', locationFilters.city);
      const [locRes, jrRes, logRes, tmplRes] = await Promise.all([
        fetch(`/api/v1/employee-registration/reports/location?${locQs.toString()}`),
        fetch('/api/v1/employee-registration/reports/joined-relieved'),
        fetch(`/api/v1/employee-registration/activity-logs?log_scope=${activityLogScope}`),
        fetch('/api/v1/employee-registration/templates/print'),
      ]);
      if (locRes.ok) setLocationReport(await locRes.json());
      if (jrRes.ok) setJoinedRelievedReport(await jrRes.json());
      if (logRes.ok) setActivityLogs((await logRes.json()).data || []);
      if (tmplRes.ok) setPrintTemplate(await tmplRes.json());
    }
  }, [activeTab, loadEmployees, locationFilters, activityLogScope]);

  useEffect(() => {
    loadCoreData();
    loadEmployees();
  }, [loadCoreData, loadEmployees]);

  useEffect(() => {
    loadTabDetails();
  }, [loadTabDetails]);

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const payload: Record<string, any> = {
      first_name: empForm.first_name,
      last_name: empForm.last_name || undefined,
      email: empForm.email,
      phone: empForm.phone || undefined,
      staff_type: empForm.staff_type,
      designation: empForm.designation,
      department_id: empForm.department_id ? Number(empForm.department_id) : null,
      salutation_id: empForm.salutation_id ? Number(empForm.salutation_id) : null,
      employee_role_id: empForm.employee_role_id ? Number(empForm.employee_role_id) : null,
      reports_to_employee_id: empForm.reports_to_employee_id ? Number(empForm.reports_to_employee_id) : null,
      alt_otp_email: empForm.alt_otp_email || null,
      address: {
        district: empForm.district,
        taluka: empForm.taluka,
        city: empForm.city,
      },
      custom_fields: {
        specialization: empForm.specialization,
        blood_group: empForm.blood_group,
      },
    };
    if (!editingEmpId && empForm.employee_code.trim()) {
      payload.employee_code = empForm.employee_code.trim();
    }

    const url = editingEmpId
      ? `/api/v1/employee-registration/employees/${editingEmpId}`
      : '/api/v1/employee-registration/employees';
    const res = await fetch(url, {
      method: editingEmpId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await res.json();
    if (!res.ok) {
      setError(body?.message || 'Unable to save employee record');
      return;
    }
    setEmpSheetOpen(false);
    setEditingEmpId(null);
    flash(`Saved employee ${body.full_name} (${body.employee_code})`);
    await loadCoreData();
    await loadEmployees();
  };

  const downloadCsvBlob = (csv: string, filename: string) => {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportEmployees = async () => {
    const qs = new URLSearchParams();
    Object.entries(empFilters).forEach(([k, v]) => {
      if (v && v !== 'all') qs.set(k, v);
    });
    const res = await fetch(`/api/v1/employee-registration/employees/export?${qs.toString()}`);
    if (res.ok) {
      const body = await res.json();
      downloadCsvBlob(body.csv, `employees_export_job_${body.jobId}.csv`);
      flash(`Exported ${body.rowCount} employee record(s) via export_job #${body.jobId}`);
    }
  };

  const handleBulkSendLoginEmail = async (ids: string[]) => {
    if (ids.length === 0) return;
    const res = await fetch('/api/v1/employee-registration/employees/activity/send-login-emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employee_ids: ids }),
    });
    if (res.ok) {
      const data = await res.json();
      flash(`Sent ${data.count} one-time set-password link(s) via Resend (no password emailed)`);
    }
  };

  const handleBulkLockToggle = async (lock: boolean) => {
    if (selectedEmpIds.length === 0) return;
    const endpoint = lock ? 'bulk-lock' : 'bulk-unlock';
    const res = await fetch(`/api/v1/employee-registration/employees/activity/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employee_ids: selectedEmpIds, reason: 'Admin bulk selection action' }),
    });
    if (res.ok) {
      setConfirmLockOpen(false);
      flash(lock ? 'Locked selected employee logins' : 'Unlocked selected employee logins');
      await loadEmployees();
      await loadCoreData();
    }
  };

  const handleBulkActivitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedEmpIds.length === 0) return;
    if (bulkActionForm.mode === 'alt_email') {
      await fetch('/api/v1/employee-registration/employees/activity/update-alt-otp-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ employee_ids: selectedEmpIds, alt_otp_email: bulkActionForm.alt_otp_email }),
      });
      flash('Updated alternative OTP email for selected employees');
    } else if (bulkActionForm.mode === 'department') {
      await fetch('/api/v1/employee-registration/employees/activity/update-department', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_ids: selectedEmpIds,
          department_id: bulkActionForm.department_id ? Number(bulkActionForm.department_id) : null,
        }),
      });
      flash('Updated default institute department for selected employees');
    } else {
      await fetch('/api/v1/employee-registration/employees/activity/institution-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_ids: selectedEmpIds,
          linked_institution_id: Number(bulkActionForm.linked_institution_id),
          kind: bulkActionForm.mode === 'transfer_institute' ? 'transfer' : 'link',
          is_default_branch: bulkActionForm.mode === 'default_branch',
        }),
      });
      flash('Updated sister institute link / transfer / default branch');
    }
    setBulkActionOpen(false);
    await loadEmployees();
    await loadCoreData();
  };

  const handleSaveChecklistTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingChecklistId
      ? `/api/v1/employee-registration/lifecycle-checklists/${editingChecklistId}`
      : '/api/v1/employee-registration/lifecycle-checklists';
    const res = await fetch(url, {
      method: editingChecklistId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(checklistForm),
    });
    if (res.ok) {
      flash(`Saved ${checklistForm.kind} template "${checklistForm.name}"`);
      setEditingChecklistId(null);
      setChecklistStep(1);
      await loadCoreData();
    }
  };

  const empColumns: Column<any>[] = [
    {
      key: 'select',
      header: 'Select',
      render: (row) => (
        <input
          type="checkbox"
          aria-label={`Select ${row.full_name}`}
          checked={selectedEmpIds.includes(String(row.id))}
          onChange={(ev) => {
            const idStr = String(row.id);
            setSelectedEmpIds((prev) =>
              ev.target.checked ? [...prev, idStr] : prev.filter((x) => x !== idStr)
            );
          }}
        />
      ),
    },
    {
      key: 'employee_code',
      header: 'Code & Name',
      render: (row) => (
        <div>
          <div className="font-semibold text-[#22272B]">{row.full_name}</div>
          <div className="text-xs font-mono text-[#5D676E]">{row.employee_code}</div>
        </div>
      ),
    },
    {
      key: 'staff_type',
      header: 'Staff Type & Role',
      render: (row) => (
        <div className="space-y-0.5">
          <Badge variant="info">{STAFF_TYPE_LABELS[row.staff_type] || row.staff_type}</Badge>
          <div className="text-xs text-[#5D676E]">{row.designation}</div>
        </div>
      ),
    },
    {
      key: 'department_name',
      header: 'Branch / Dept',
      render: (row) => (
        <span className="text-xs text-[#22272B]">
          {row.department_name || 'Optional / Non-Academic'}
        </span>
      ),
    },
    {
      key: 'location',
      header: 'District / City',
      render: (row) => (
        <span className="text-xs text-[#5D676E]">
          {row.address?.district || '—'} {row.address?.city ? `· ${row.address.city}` : ''}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Access',
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.left_on ? (
            <Badge variant="neutral">Relieved</Badge>
          ) : row.is_locked ? (
            <Badge variant="danger">Locked</Badge>
          ) : (
            <Badge variant="success">Active</Badge>
          )}
          {row.is_key_person && <Badge variant="attention">Key Person</Badge>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex flex-wrap gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setEditingEmpId(String(row.id));
              setEmpForm({
                employee_code: row.employee_code || '',
                first_name: row.first_name || '',
                last_name: row.last_name || '',
                email: row.email || '',
                phone: row.phone || '',
                staff_type: row.staff_type || 'teaching',
                designation: row.designation || '',
                department_id: row.department_id ? String(row.department_id) : '',
                salutation_id: row.salutation_id ? String(row.salutation_id) : '',
                employee_role_id: row.employee_role_id ? String(row.employee_role_id) : '',
                reports_to_employee_id: row.reports_to_employee_id ? String(row.reports_to_employee_id) : '',
                alt_otp_email: row.alt_otp_email || '',
                district: row.address?.district || '',
                taluka: row.address?.taluka || '',
                city: row.address?.city || '',
                specialization: row.custom_fields?.specialization || '',
                blood_group: row.custom_fields?.blood_group || '',
              });
              setEmpSheetOpen(true);
            }}
          >
            Edit
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              const action = row.is_locked ? 'unlock' : 'lock';
              await fetch(`/api/v1/employee-registration/employees/${row.id}/${action}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ reason: 'Admin row action' }),
              });
              flash(`${row.is_locked ? 'Unlocked' : 'Locked'} access for ${row.full_name}`);
              await loadEmployees();
            }}
          >
            {row.is_locked ? 'Unlock' : 'Lock'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleBulkSendLoginEmail([String(row.id)])}
          >
            Send login link
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              const res = await fetch(`/api/v1/employee-registration/employees/${row.id}/reset-password`, {
                method: 'POST',
              });
              if (res.ok) flash(`Emailed one-time password reset link to ${row.email}`);
            }}
          >
            Reset password
          </Button>
        </div>
      ),
    },
  ];

  const tabs: Array<{ key: AdminTab; label: string }> = [
    { key: 'overview', label: 'Dashboard & Organogram' },
    { key: 'employees', label: 'Employees & Activity' },
    { key: 'lifecycle', label: 'On/Off-Boarding & Form 16' },
    { key: 'settings', label: 'Settings & Templates' },
    { key: 'governance', label: 'Policies, Complaints & Health' },
    { key: 'requisitions', label: 'Recruitment & Budgets' },
    { key: 'reports', label: 'Reports & Activity Logs' },
  ];

  const m = dashboard?.metrics || {};

  return (
    <div className="space-y-6" data-testid="employee-registration-page">
      <PageHeader
        title="Employee Records"
        purpose="Register and manage teaching, non-teaching, technical, and supporting staff, logins, organogram, lifecycle templates, HR policies, requisitions, and Form 16 self-service."
        breadcrumbs={[
          { label: 'Core & Setup', href: '/dashboard' },
          { label: 'Employee Records' },
        ]}
        action={
          <div className="flex flex-wrap gap-2">
            <a
              href="/employee-self-service"
              className="px-3 py-1.5 text-xs font-medium rounded border border-[#D5DBD7] bg-white text-[#23362F] hover:bg-[#F4F6F3]"
            >
              Staff Self-Service View
            </a>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setEditingEmpId(null);
                setEmpForm({
                  employee_code: '',
                  first_name: '',
                  last_name: '',
                  email: '',
                  phone: '',
                  staff_type: 'teaching',
                  designation: 'Assistant Professor',
                  department_id: '',
                  salutation_id: '',
                  employee_role_id: '',
                  reports_to_employee_id: '',
                  alt_otp_email: '',
                  district: 'Bengaluru Urban',
                  taluka: 'Bengaluru North',
                  city: 'Bengaluru',
                  specialization: '',
                  blood_group: 'O+',
                });
                setEmpSheetOpen(true);
              }}
            >
              Add employee
            </Button>
          </div>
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

      {/* Accessible Tab Bar */}
      <div
        role="tablist"
        aria-label="Employee Registration sections"
        className="flex flex-wrap gap-1 border-b border-[#D5DBD7] pb-2"
      >
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={activeTab === t.key}
            onClick={() => setActiveTab(t.key)}
            className={`px-3.5 py-2 rounded-md text-xs sm:text-sm font-medium transition-colors ${
              activeTab === t.key
                ? 'bg-[#23362F] text-white'
                : 'text-[#5D676E] hover:text-[#22272B] hover:bg-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: DYNAMIC DASHBOARD, OVERVIEW & ORGANOGRAM */}
      {activeTab === 'overview' && (
        <div className="space-y-6" data-testid="employee-dashboard-overview">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <div className="p-4 bg-white rounded-md border border-[#D5DBD7]">
              <div className="text-xs text-[#5D676E]">Active Staff</div>
              <div className="text-2xl font-bold text-[#23362F] mt-1">{m.active_employees ?? 0}</div>
              <div className="text-xs text-[#5D676E] mt-1">Total registered: {m.total_employees ?? 0}</div>
            </div>
            <div className="p-4 bg-white rounded-md border border-[#D5DBD7]">
              <div className="text-xs text-[#5D676E]">Teaching Staff</div>
              <div className="text-2xl font-bold text-[#1E3A5F] mt-1">{m.teaching_count ?? 0}</div>
              <div className="text-xs text-[#5D676E] mt-1">Key persons: {m.key_persons_count ?? 0}</div>
            </div>
            <div className="p-4 bg-white rounded-md border border-[#D5DBD7]">
              <div className="text-xs text-[#5D676E]">Technical & Supporting</div>
              <div className="text-2xl font-bold text-[#34503F] mt-1">
                {(m.technical_count ?? 0) + (m.supporting_count ?? 0)}
              </div>
              <div className="text-xs text-[#5D676E] mt-1">
                Tech: {m.technical_count ?? 0} · Support: {m.supporting_count ?? 0}
              </div>
            </div>
            <div className="p-4 bg-white rounded-md border border-[#D5DBD7]">
              <div className="text-xs text-[#5D676E]">Non-Teaching Staff</div>
              <div className="text-2xl font-bold text-[#22272B] mt-1">{m.non_teaching_count ?? 0}</div>
              <div className="text-xs text-[#5D676E] mt-1">Linked institutes: {m.linked_institutes_count ?? 0}</div>
            </div>
            <div className="p-4 bg-white rounded-md border border-[#D5DBD7]">
              <div className="text-xs text-[#5D676E]">Locked / Relieved</div>
              <div className="text-2xl font-bold text-[#B42318] mt-1">
                {m.locked_accounts_count ?? 0} / {m.relieved_employees ?? 0}
              </div>
              <div className="text-xs text-[#5D676E] mt-1">Access governance</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="p-5 bg-white rounded-md border border-[#D5DBD7]">
              <h2 className="text-base font-bold text-[#22272B] mb-3">
                Department Distribution & Pending Action Queues
              </h2>
              <div className="flex flex-wrap gap-2 mb-4">
                <Badge variant="attention">
                  Pending Form 16: {dashboard?.pendingQueues?.pendingForm16Requests ?? 0}
                </Badge>
                <Badge variant="info">
                  Policy Approvals: {dashboard?.pendingQueues?.pendingPolicyApprovals ?? 0}
                </Badge>
                <Badge variant="neutral">
                  Recruitment / Requisitions: {dashboard?.pendingQueues?.pendingRecruitmentRequests ?? 0}
                </Badge>
                <Badge variant="attention">
                  Budget Requests: {dashboard?.pendingQueues?.pendingBudgetRequests ?? 0}
                </Badge>
              </div>
              <div className="divide-y divide-[#D5DBD7] text-sm">
                {(dashboard?.departmentBreakdown || []).map((d: any) => (
                  <div key={d.department_id} className="py-2 flex items-center justify-between">
                    <div>
                      <span className="font-medium text-[#22272B]">{d.department_name}</span>{' '}
                      <span className="text-xs text-[#5D676E]">({d.department_code})</span>
                    </div>
                    <span className="text-xs font-medium text-[#5D676E]">
                      {d.employee_count} staff ({d.teaching_count} teaching)
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="p-5 bg-white rounded-md border border-[#D5DBD7]" data-testid="employee-organogram-card">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-base font-bold text-[#22272B]">Institution Organogram</h2>
                  <p className="text-xs text-[#5D676E]">
                    Reporting hierarchy across Principal, Key Persons, HODs, and departmental staff
                  </p>
                </div>
                <Badge variant="success">{organogram?.totalActive ?? 0} Active Nodes</Badge>
              </div>
              {loading ? (
                <p className="text-sm text-[#5D676E]">Loading organogram...</p>
              ) : (
                renderOrganogramTree(organogram?.roots || [])
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: EMPLOYEES DIRECTORY, ADVANCED FILTERS & BULK ACTIVITIES */}
      {activeTab === 'employees' && (
        <div className="space-y-4" data-testid="employee-directory-section">
          {onlineRegLink && (
            <div className="p-4 bg-white rounded-md border border-[#D5DBD7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold uppercase text-[#34503F]">
                  Online Faculty Registration Link
                </div>
                <div className="text-xs font-mono text-[#5D676E] break-all mt-0.5">
                  {onlineRegLink.registrationUrl}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
                  Import CSV
                </Button>
                <Button variant="secondary" size="sm" onClick={handleExportEmployees}>
                  Bulk export CSV
                </Button>
              </div>
            </div>
          )}

          {/* Advanced Filter Bar including Custom Field Filters */}
          <div className="p-4 bg-white rounded-md border border-[#D5DBD7] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <input
              type="text"
              placeholder="Search code, name, email..."
              aria-label="Search employees"
              value={empFilters.search}
              onChange={(e) => setEmpFilters({ ...empFilters, search: e.target.value })}
              className="px-3 py-2 text-sm border border-[#D5DBD7] rounded-md"
            />
            <select
              aria-label="Filter by staff type"
              value={empFilters.staff_type}
              onChange={(e) => setEmpFilters({ ...empFilters, staff_type: e.target.value })}
              className="px-3 py-2 text-sm border border-[#D5DBD7] rounded-md bg-white"
            >
              <option value="all">All staff types (4)</option>
              <option value="teaching">Teaching</option>
              <option value="non_teaching">Non-Teaching</option>
              <option value="technical">Technical</option>
              <option value="supporting">Supporting</option>
            </select>
            <select
              aria-label="Filter by department"
              value={empFilters.department_id}
              onChange={(e) => setEmpFilters({ ...empFilters, department_id: e.target.value })}
              className="px-3 py-2 text-sm border border-[#D5DBD7] rounded-md bg-white"
            >
              <option value="all">All departments</option>
              <option value="unassigned">Optional / Non-Academic</option>
              {(settings.departments || []).map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by status"
              value={empFilters.status}
              onChange={(e) => setEmpFilters({ ...empFilters, status: e.target.value })}
              className="px-3 py-2 text-sm border border-[#D5DBD7] rounded-md bg-white"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="locked">Locked access</option>
              <option value="relieved">Relieved</option>
            </select>
            <select
              aria-label="Filter by custom field"
              value={empFilters.custom_field_key}
              onChange={(e) => setEmpFilters({ ...empFilters, custom_field_key: e.target.value })}
              className="px-3 py-2 text-sm border border-[#D5DBD7] rounded-md bg-white"
            >
              <option value="">Custom field filter...</option>
              {(settings.customFields || []).map((cf: any) => (
                <option key={cf.id} value={cf.key}>
                  {cf.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Custom field value..."
              aria-label="Custom field filter value"
              value={empFilters.custom_field_value}
              onChange={(e) => setEmpFilters({ ...empFilters, custom_field_value: e.target.value })}
              className="px-3 py-2 text-sm border border-[#D5DBD7] rounded-md"
            />
          </div>

          {/* Bulk Activity Toolbar */}
          <div className="p-3 bg-[#F4F6F3] border border-[#D5DBD7] rounded-md flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#22272B]">
              Activity menu ({selectedEmpIds.length} selected)
            </span>
            <div className="flex flex-wrap gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                disabled={selectedEmpIds.length === 0}
                onClick={() => handleBulkSendLoginEmail(selectedEmpIds)}
              >
                Send login email
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={selectedEmpIds.length === 0}
                onClick={() => setConfirmLockOpen(true)}
              >
                Lock access (bulk)
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={selectedEmpIds.length === 0}
                onClick={() => handleBulkLockToggle(false)}
              >
                Unlock access (bulk)
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={selectedEmpIds.length === 0}
                onClick={() => {
                  setBulkActionForm({ ...bulkActionForm, mode: 'alt_email' });
                  setBulkActionOpen(true);
                }}
              >
                Alt OTP email
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={selectedEmpIds.length === 0}
                onClick={() => {
                  setBulkActionForm({ ...bulkActionForm, mode: 'department' });
                  setBulkActionOpen(true);
                }}
              >
                Update department
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={selectedEmpIds.length === 0}
                onClick={() => {
                  setBulkActionForm({
                    ...bulkActionForm,
                    mode: 'link_institute',
                    linked_institution_id: sisterInstitutions[0]?.id ? String(sisterInstitutions[0].id) : '',
                  });
                  setBulkActionOpen(true);
                }}
              >
                Link / transfer institute
              </Button>
            </div>
          </div>

          <DataTable
            columns={empColumns}
            data={employees}
            keyExtractor={(item) => item.id}
            totalCount={empTotal}
            page={empPage}
            pageSize={20}
            onPageChange={setEmpPage}
            onExport={handleExportEmployees}
          />
        </div>
      )}

      {/* TAB 3: ON-BOARDING / OFF-BOARDING TASKS & FORM 16 (TDS) / SELF-SERVICE ADMIN */}
      {activeTab === 'lifecycle' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6" data-testid="employee-lifecycle-form16-section">
          <section className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-4">
            <h2 className="text-base font-bold text-[#22272B]">
              Employee On-Boarding & Off-Boarding Tasks
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!assignTaskForm.employee_id || !assignTaskForm.checklist_id) return;
                const res = await fetch('/api/v1/employee-registration/lifecycle-tasks', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(assignTaskForm),
                });
                if (res.ok) {
                  flash('Assigned lifecycle checklist tasks to employee');
                  await loadTabDetails();
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2"
            >
              <select
                required
                value={assignTaskForm.employee_id}
                onChange={(e) => setAssignTaskForm({ ...assignTaskForm, employee_id: e.target.value })}
                className="px-3 py-2 text-xs border border-[#D5DBD7] rounded bg-white"
              >
                <option value="">Select employee...</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name} ({emp.employee_code})
                  </option>
                ))}
              </select>
              <select
                required
                value={assignTaskForm.checklist_id}
                onChange={(e) => setAssignTaskForm({ ...assignTaskForm, checklist_id: e.target.value })}
                className="px-3 py-2 text-xs border border-[#D5DBD7] rounded bg-white"
              >
                <option value="">Select template...</option>
                {[...(settings.onboardingTemplates || []), ...(settings.offboardingTemplates || [])].map((cl: any) => (
                  <option key={cl.id} value={cl.id}>
                    [{cl.kind}] {cl.name}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="primary" size="sm">
                Assign checklist
              </Button>
            </form>

            <div className="divide-y divide-[#D5DBD7] text-xs">
              {lifecycleTasks.map((t) => (
                <div key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#22272B]">
                      {t.employee_name} · <span className="font-mono">{t.item_key}</span>
                    </div>
                    <div className="text-[#5D676E]">
                      {t.checklist_kind} — {t.checklist_name}
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      await fetch(`/api/v1/employee-registration/lifecycle-tasks/${t.id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ done: !t.is_done }),
                      });
                      await loadTabDetails();
                    }}
                  >
                    {t.is_done ? 'Completed ✓' : 'Mark done'}
                  </Button>
                </div>
              ))}
            </div>
          </section>

          <section className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-4">
            <h2 className="text-base font-bold text-[#22272B]">
              Payroll Form 16 (TDS) & Employee Self-Service Document Requests
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch('/api/v1/employee-registration/document-requests', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    employee_id: newDocReqForm.employee_id ? Number(newDocReqForm.employee_id) : undefined,
                    doc_type: newDocReqForm.doc_type,
                    financial_year: newDocReqForm.financial_year,
                  }),
                });
                if (res.ok) {
                  flash('Created Form 16 / document request');
                  await loadTabDetails();
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2"
            >
              <select
                value={newDocReqForm.employee_id}
                onChange={(e) => setNewDocReqForm({ ...newDocReqForm, employee_id: e.target.value })}
                className="px-2 py-2 text-xs border border-[#D5DBD7] rounded bg-white"
              >
                <option value="">Signed-in staff / choose...</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name}
                  </option>
                ))}
              </select>
              <select
                value={newDocReqForm.doc_type}
                onChange={(e) => setNewDocReqForm({ ...newDocReqForm, doc_type: e.target.value })}
                className="px-2 py-2 text-xs border border-[#D5DBD7] rounded bg-white"
              >
                <option value="form16">Form 16 (TDS)</option>
                <option value="salary_certificate">Salary Certificate</option>
                <option value="experience">Experience Certificate</option>
              </select>
              <input
                type="text"
                value={newDocReqForm.financial_year}
                onChange={(e) => setNewDocReqForm({ ...newDocReqForm, financial_year: e.target.value })}
                className="px-2 py-2 text-xs border border-[#D5DBD7] rounded"
                placeholder="2025-26"
              />
              <Button type="submit" variant="primary" size="sm">
                Request
              </Button>
            </form>

            <div className="divide-y divide-[#D5DBD7] text-xs">
              {docRequests.map((dr) => (
                <div key={dr.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#22272B]">
                      {dr.employee_name} ({dr.employee_code}) — {dr.doc_type.toUpperCase()} ({dr.financial_year})
                    </div>
                    <div className="text-[#5D676E]">
                      Status: {dr.status} {dr.file_name ? `· ${dr.file_name}` : ''}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        await fetch(`/api/v1/employee-registration/document-requests/${dr.id}/upload`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            file_name: `Form16_${dr.financial_year || '2025-26'}_${dr.employee_code}.pdf`,
                            mime_type: 'application/pdf',
                          }),
                        });
                        flash(`Uploaded Form 16 PDF for ${dr.employee_name}`);
                        await loadTabDetails();
                      }}
                    >
                      Upload Form 16
                    </Button>
                    {dr.status === 'uploaded' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          const r = await fetch(`/api/v1/employee-registration/document-requests/${dr.id}/download`);
                          if (r.ok) {
                            const info = await r.json();
                            flash(`Verified download ready: ${info.fileName}`);
                          }
                        }}
                      >
                        Download
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: SETTINGS (Designations, Salutations, Roles + Key Person, Depts, Custom Fields, 2-Step Templates) */}
      {activeTab === 'settings' && (
        <div className="space-y-6" data-testid="employee-settings-section">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Master Lookups: Designation, Salutation, Employee Role + Key Person */}
            <section className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-3">
              <h2 className="text-base font-bold text-[#22272B]">
                Designations, Salutations & Employee Roles
              </h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/v1/employee-registration/settings/lookups', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(newLookup),
                  });
                  if (res.ok) {
                    setNewLookup({ ...newLookup, label: '' });
                    flash('Added lookup value');
                    await loadCoreData();
                  }
                }}
                className="space-y-2"
              >
                <select
                  value={newLookup.list_code}
                  onChange={(e) => setNewLookup({ ...newLookup, list_code: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="designation">Designation</option>
                  <option value="salutation">Salutation</option>
                  <option value="employee_role">Employee Role</option>
                  <option value="appointment_type">Appointment Type</option>
                </select>
                <input
                  required
                  type="text"
                  placeholder="Enter label (e.g. Dean R&D)"
                  value={newLookup.label}
                  onChange={(e) => setNewLookup({ ...newLookup, label: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#D5DBD7] rounded"
                />
                {newLookup.list_code === 'employee_role' && (
                  <label className="flex items-center gap-2 text-xs text-[#22272B]">
                    <input
                      type="checkbox"
                      checked={newLookup.is_key_person_role}
                      onChange={(e) => setNewLookup({ ...newLookup, is_key_person_role: e.target.checked })}
                    />
                    Set as Key Person Role
                  </label>
                )}
                <Button type="submit" variant="primary" size="sm">
                  Add setting
                </Button>
              </form>

              <div className="divide-y divide-[#D5DBD7] text-xs max-h-64 overflow-y-auto">
                {[...(settings.employeeRoles || []), ...(settings.designations || []), ...(settings.salutations || [])].map(
                  (lv: any) => (
                    <div key={lv.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-medium text-[#22272B]">{lv.label}</span>{' '}
                        <span className="text-[#5D676E]">({lv.list_code})</span>
                        {lv.meta?.is_key_person_role && (
                          <span className="ml-1 text-[#E3A21A] font-semibold">★ Key Person</span>
                        )}
                      </div>
                      <div className="flex gap-1">
                        {lv.list_code === 'employee_role' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/v1/employee-registration/settings/employee-roles/${lv.id}/key-person`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ is_key_person_role: !lv.meta?.is_key_person_role }),
                              });
                              flash('Updated Key Person Role');
                              await loadCoreData();
                            }}
                            className="text-xs px-2 py-0.5 rounded border border-[#D5DBD7] hover:bg-[#F4F6F3]"
                          >
                            Key role
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/v1/employee-registration/settings/lookups/${lv.id}`, { method: 'DELETE' });
                            await loadCoreData();
                          }}
                          className="text-xs text-[#B42318] px-1.5"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )
                )}
              </div>
            </section>

            {/* Institute Departments & Custom Field Advanced Filters */}
            <section className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-4">
              <h2 className="text-base font-bold text-[#22272B]">Institute Departments & Custom Fields</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/v1/employee-registration/settings/departments', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(newDept),
                  });
                  if (res.ok) {
                    setNewDept({ code: '', name: '', kind: 'academic' });
                    flash('Added institute department');
                    await loadCoreData();
                  }
                }}
                className="grid grid-cols-3 gap-2"
              >
                <input
                  required
                  type="text"
                  placeholder="Code"
                  value={newDept.code}
                  onChange={(e) => setNewDept({ ...newDept, code: e.target.value })}
                  className="px-2 py-1.5 text-xs border border-[#D5DBD7] rounded"
                />
                <input
                  required
                  type="text"
                  placeholder="Department name"
                  value={newDept.name}
                  onChange={(e) => setNewDept({ ...newDept, name: e.target.value })}
                  className="px-2 py-1.5 text-xs border border-[#D5DBD7] rounded"
                />
                <Button type="submit" variant="primary" size="sm">
                  Add dept
                </Button>
              </form>

              <div className="divide-y divide-[#D5DBD7] text-xs max-h-36 overflow-y-auto">
                {(settings.departments || []).map((d: any) => (
                  <div key={d.id} className="py-1.5 flex items-center justify-between">
                    <span>
                      <strong>{d.code}</strong> — {d.name} ({d.active_employees_count} staff)
                    </span>
                    {d.active_employees_count === 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/v1/employee-registration/settings/departments/${d.id}`, { method: 'DELETE' });
                          await loadCoreData();
                        }}
                        className="text-[#B42318]"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-[#D5DBD7]">
                <div className="text-xs font-semibold text-[#22272B] mb-2">
                  Custom Field Filters Configuration
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await fetch('/api/v1/employee-registration/settings/custom-fields', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(newCustomField),
                    });
                    if (res.ok) {
                      setNewCustomField({ section: 'Academic', key: '', label: '', field_type: 'text' });
                      flash('Saved custom field filter definition');
                      await loadCoreData();
                    }
                  }}
                  className="grid grid-cols-3 gap-2"
                >
                  <input
                    required
                    type="text"
                    placeholder="field_key"
                    value={newCustomField.key}
                    onChange={(e) => setNewCustomField({ ...newCustomField, key: e.target.value })}
                    className="px-2 py-1.5 text-xs border border-[#D5DBD7] rounded"
                  />
                  <input
                    required
                    type="text"
                    placeholder="Field Label"
                    value={newCustomField.label}
                    onChange={(e) => setNewCustomField({ ...newCustomField, label: e.target.value })}
                    className="px-2 py-1.5 text-xs border border-[#D5DBD7] rounded"
                  />
                  <Button type="submit" variant="secondary" size="sm">
                    Add field
                  </Button>
                </form>
              </div>
            </section>

            {/* 2-Step On-Boarding & Off-Boarding Template Builder */}
            <section className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#22272B]">
                  On-Boarding & Off-Boarding Templates
                </h2>
                <Badge variant="info">Step {checklistStep} of 2</Badge>
              </div>
              <form onSubmit={handleSaveChecklistTemplate} className="space-y-2.5 text-xs">
                {checklistStep === 1 ? (
                  <>
                    <div className="font-semibold text-[#34503F]">Step 1: Configure Role & Header/Footer</div>
                    <select
                      value={checklistForm.kind}
                      onChange={(e) =>
                        setChecklistForm({ ...checklistForm, kind: e.target.value as 'onboarding' | 'offboarding' })
                      }
                      className="w-full px-2.5 py-2 border border-[#D5DBD7] rounded bg-white"
                    >
                      <option value="onboarding">On-Boarding Template</option>
                      <option value="offboarding">Off-Boarding Template</option>
                    </select>
                    <input
                      required
                      type="text"
                      placeholder="Template Name"
                      value={checklistForm.name}
                      onChange={(e) => setChecklistForm({ ...checklistForm, name: e.target.value })}
                      className="w-full px-2.5 py-2 border border-[#D5DBD7] rounded"
                    />
                    <input
                      type="text"
                      placeholder="Target Employee Role (e.g. Teaching Faculty)"
                      value={checklistForm.role_label}
                      onChange={(e) => setChecklistForm({ ...checklistForm, role_label: e.target.value })}
                      className="w-full px-2.5 py-2 border border-[#D5DBD7] rounded"
                    />
                    <input
                      type="text"
                      placeholder="Header HTML"
                      value={checklistForm.header_html}
                      onChange={(e) => setChecklistForm({ ...checklistForm, header_html: e.target.value })}
                      className="w-full px-2.5 py-2 border border-[#D5DBD7] rounded"
                    />
                    <input
                      type="text"
                      placeholder="Footer HTML"
                      value={checklistForm.footer_html}
                      onChange={(e) => setChecklistForm({ ...checklistForm, footer_html: e.target.value })}
                      className="w-full px-2.5 py-2 border border-[#D5DBD7] rounded"
                    />
                    <Button type="button" variant="secondary" size="sm" onClick={() => setChecklistStep(2)}>
                      Next: Step 2 Configure Sections →
                    </Button>
                  </>
                ) : (
                  <>
                    <div className="font-semibold text-[#34503F]">Step 2: Configure Number of Sections</div>
                    <label className="block">
                      Number of sections:
                      <input
                        type="number"
                        min={1}
                        max={8}
                        value={checklistForm.section_count}
                        onChange={(e) => {
                          const count = Math.max(1, Number(e.target.value || 1));
                          const nextSecs = [...checklistForm.sections];
                          while (nextSecs.length < count) {
                            nextSecs.push({
                              title: `Section ${nextSecs.length + 1}`,
                              steps: [{ key: `step_${nextSecs.length + 1}`, label: 'Verification item' }],
                            });
                          }
                          setChecklistForm({
                            ...checklistForm,
                            section_count: count,
                            sections: nextSecs.slice(0, count),
                          });
                        }}
                        className="ml-2 w-20 px-2 py-1 border border-[#D5DBD7] rounded"
                      />
                    </label>
                    {checklistForm.sections.map((sec, idx) => (
                      <input
                        key={idx}
                        type="text"
                        value={sec.title}
                        onChange={(e) => {
                          const copy = [...checklistForm.sections];
                          copy[idx] = { ...copy[idx], title: e.target.value };
                          setChecklistForm({ ...checklistForm, sections: copy });
                        }}
                        className="w-full px-2 py-1.5 border border-[#D5DBD7] rounded"
                      />
                    ))}
                    <div className="flex gap-2">
                      <Button type="button" variant="secondary" size="sm" onClick={() => setChecklistStep(1)}>
                        ← Back
                      </Button>
                      <Button type="submit" variant="primary" size="sm">
                        Save template
                      </Button>
                    </div>
                  </>
                )}
              </form>

              <div className="divide-y divide-[#D5DBD7] text-xs pt-2">
                {[...(settings.onboardingTemplates || []), ...(settings.offboardingTemplates || [])].map((cl: any) => {
                  const active = cl.items?.is_active !== false;
                  return (
                    <div key={cl.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-medium text-[#22272B]">
                          [{cl.kind}] {cl.name}
                        </div>
                        <div className="text-[#5D676E]">
                          Sections: {cl.items?.section_count ?? 1} · {active ? 'Active' : 'Inactive'}
                        </div>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          await fetch(`/api/v1/employee-registration/lifecycle-checklists/${cl.id}`, {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ is_active: !active }),
                          });
                          flash(`Marked template ${!active ? 'Active' : 'Inactive'}`);
                          await loadCoreData();
                        }}
                      >
                        {active ? 'Set inactive' : 'Activate'}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 5: GOVERNANCE (HR Policies & Policy Approval, Complaints & Disciplinary Cases, Health Checkups) */}
      {activeTab === 'governance' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6" data-testid="employee-governance-section">
          {/* HR Policies & Policy Approval */}
          <section className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-3">
            <h2 className="text-base font-bold text-[#22272B]">HR Policy Management & Approval</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch('/api/v1/employee-registration/hr-policies', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(policyForm),
                });
                if (res.ok) {
                  setPolicyForm({ title: '', version: 1, effective_from: '2026-08-01' });
                  flash('Submitted HR policy for approval');
                  await loadTabDetails();
                }
              }}
              className="space-y-2 text-xs"
            >
              <input
                required
                type="text"
                placeholder="Policy Title"
                value={policyForm.title}
                onChange={(e) => setPolicyForm({ ...policyForm, title: e.target.value })}
                className="w-full px-2.5 py-2 border border-[#D5DBD7] rounded"
              />
              <div className="flex gap-2">
                <input
                  type="date"
                  value={policyForm.effective_from}
                  onChange={(e) => setPolicyForm({ ...policyForm, effective_from: e.target.value })}
                  className="flex-1 px-2.5 py-1.5 border border-[#D5DBD7] rounded"
                />
                <Button type="submit" variant="primary" size="sm">
                  Create policy
                </Button>
              </div>
            </form>

            <div className="divide-y divide-[#D5DBD7] text-xs">
              {policies.map((p) => (
                <div key={p.id} className="py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#22272B]">
                      {p.title} (v{p.version})
                    </span>
                    <Badge variant={p.status === 'approved' ? 'success' : 'attention'}>{p.status}</Badge>
                  </div>
                  <div className="text-[#5D676E]">
                    Effective: {p.effective_from_ist} · Acknowledged: {p.acknowledgement_count}/
                    {p.total_active_employees}
                  </div>
                  <div className="flex gap-1.5">
                    {p.status !== 'approved' && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={async () => {
                          await fetch(`/api/v1/employee-registration/hr-policies/${p.id}/review`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ decision: 'approved', remark: 'Approved via Policy Approval' }),
                          });
                          flash(`Approved policy "${p.title}"`);
                          await loadTabDetails();
                        }}
                      >
                        Approve policy
                      </Button>
                    )}
                    {p.status === 'approved' && !p.acknowledged_by_me && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          await fetch(`/api/v1/employee-registration/hr-policies/${p.id}/acknowledge`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({}),
                          });
                          flash('Recorded policy acknowledgement');
                          await loadTabDetails();
                        }}
                      >
                        Acknowledge
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Complaints & Actions / Disciplinary Records */}
          <section className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-3">
            <h2 className="text-base font-bold text-[#22272B]">Complaints & Disciplinary Actions</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!incidentForm.against_employee_id) return;
                const res = await fetch('/api/v1/employee-registration/incident-reports', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(incidentForm),
                });
                if (res.ok) {
                  setIncidentForm({ ...incidentForm, description: '' });
                  flash('Logged incident / complaint');
                  await loadTabDetails();
                }
              }}
              className="space-y-2 text-xs"
            >
              <select
                required
                value={incidentForm.against_employee_id}
                onChange={(e) => setIncidentForm({ ...incidentForm, against_employee_id: e.target.value })}
                className="w-full px-2.5 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="">Against employee...</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name} ({emp.employee_code})
                  </option>
                ))}
              </select>
              <input
                required
                type="text"
                placeholder="Incident summary / complaint details"
                value={incidentForm.description}
                onChange={(e) => setIncidentForm({ ...incidentForm, description: e.target.value })}
                className="w-full px-2.5 py-2 border border-[#D5DBD7] rounded"
              />
              <Button type="submit" variant="primary" size="sm">
                Log complaint
              </Button>
            </form>

            <div className="divide-y divide-[#D5DBD7] text-xs">
              {incidents.map((inc) => (
                <div key={inc.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#22272B]">
                      {inc.employee_name} — {inc.category}
                    </div>
                    <div className="text-[#5D676E]">{inc.description}</div>
                  </div>
                  {!inc.disciplinary_case_id ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        await fetch(`/api/v1/employee-registration/incident-reports/${inc.id}/escalate`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ summary: inc.description }),
                        });
                        flash('Opened disciplinary case');
                        await loadTabDetails();
                      }}
                    >
                      Escalate
                    </Button>
                  ) : (
                    <Badge variant="danger">Case #{inc.disciplinary_case_id}</Badge>
                  )}
                </div>
              ))}
              {disciplinaryCases.map((dc) => (
                <div key={`dc-${dc.id}`} className="py-2 text-xs bg-[#F4F6F3]/60 px-2 rounded mt-1">
                  <strong>Disciplinary Case #{dc.id}:</strong> {dc.subject_name} — {dc.status} ({dc.summary})
                </div>
              ))}
            </div>
          </section>

          {/* Health Checkup Records */}
          <section className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-3">
            <h2 className="text-base font-bold text-[#22272B]">Health Checkup / Medical Examination</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!healthForm.person_id) return;
                const res = await fetch('/api/v1/employee-registration/health-checkups', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(healthForm),
                });
                if (res.ok) {
                  flash('Recorded medical examination');
                  await loadTabDetails();
                }
              }}
              className="space-y-2 text-xs"
            >
              <select
                required
                value={healthForm.person_id}
                onChange={(e) => setHealthForm({ ...healthForm, person_id: e.target.value })}
                className="w-full px-2.5 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="">Select staff member...</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.person_id}>
                    {emp.full_name} ({emp.employee_code})
                  </option>
                ))}
              </select>
              <select
                value={healthForm.fitness}
                onChange={(e) => setHealthForm({ ...healthForm, fitness: e.target.value })}
                className="w-full px-2.5 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="fit">Fit for duty</option>
                <option value="fit_with_restrictions">Fit with restrictions</option>
                <option value="unfit">Unfit</option>
              </select>
              <input
                type="text"
                placeholder="Medical findings"
                value={healthForm.findings}
                onChange={(e) => setHealthForm({ ...healthForm, findings: e.target.value })}
                className="w-full px-2.5 py-2 border border-[#D5DBD7] rounded"
              />
              <Button type="submit" variant="primary" size="sm">
                Save medical record
              </Button>
            </form>

            <div className="divide-y divide-[#D5DBD7] text-xs">
              {healthCheckups.map((hc) => (
                <div key={hc.id} className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[#22272B]">{hc.person_name}</div>
                    <div className="text-[#5D676E]">
                      {hc.checked_on_ist} · {hc.findings}
                    </div>
                  </div>
                  <Badge variant={hc.fitness === 'fit' ? 'success' : 'attention'}>{hc.fitness}</Badge>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 6: RECRUITMENT REQUESTS, STAFF REQUISITIONS & BUDGET REQUESTS */}
      {activeTab === 'requisitions' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6" data-testid="employee-requisitions-budgets-section">
          <section className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-3">
            <h2 className="text-base font-bold text-[#22272B]">
              Employee Recruitment Request & Staff Requisition
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch('/api/v1/employee-registration/recruitment-requests', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    ...recForm,
                    department_id: recForm.department_id ? Number(recForm.department_id) : null,
                  }),
                });
                if (res.ok) {
                  setRecForm({ ...recForm, qualification: '', justification: '' });
                  flash('Submitted recruitment / staff requisition');
                  await loadTabDetails();
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
            >
              <select
                value={recForm.kind}
                onChange={(e) => setRecForm({ ...recForm, kind: e.target.value as any })}
                className="px-2.5 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="recruitment">Employee Recruitment Request</option>
                <option value="staff_requisition">Staff Requisition</option>
              </select>
              <input
                type="number"
                min={1}
                value={recForm.positions}
                onChange={(e) => setRecForm({ ...recForm, positions: Number(e.target.value || 1) })}
                className="px-2.5 py-2 border border-[#D5DBD7] rounded"
                placeholder="Positions"
              />
              <input
                required
                type="text"
                placeholder="Qualification (e.g. Ph.D CSE / Lab Tech)"
                value={recForm.qualification}
                onChange={(e) => setRecForm({ ...recForm, qualification: e.target.value })}
                className="sm:col-span-2 px-2.5 py-2 border border-[#D5DBD7] rounded"
              />
              <Button type="submit" variant="primary" size="sm">
                Submit requisition
              </Button>
            </form>

            <div className="divide-y divide-[#D5DBD7] text-xs">
              {recruitments.map((rr) => (
                <div key={rr.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#22272B]">
                      [{rr.kind === 'staff_requisition' ? 'Staff Requisition' : 'Recruitment'}] {rr.positions} post(s) —{' '}
                      {rr.department_name}
                    </div>
                    <div className="text-[#5D676E]">{rr.qualification}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={rr.status === 'approved' ? 'success' : 'neutral'}>{rr.status}</Badge>
                    {rr.status === 'submitted' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          await fetch(`/api/v1/employee-registration/recruitment-requests/${rr.id}/review`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ decision: 'approved' }),
                          });
                          flash('Approved requisition');
                          await loadTabDetails();
                        }}
                      >
                        Approve
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#22272B]">Department Budget Requests (INR)</h2>
              <a href="/budget-requests" className="text-xs text-[#1E3A5F] hover:underline">
                Open Staff User View →
              </a>
            </div>
            <div className="text-xs text-[#5D676E]">
              Requested: ₹{budgets?.totals?.total_requested || '0.00'} · Approved: ₹
              {budgets?.totals?.total_approved || '0.00'}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch('/api/v1/employee-registration/budget-requests', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(budgetForm),
                });
                if (res.ok) {
                  setBudgetForm({ ...budgetForm, title: '', purpose: '' });
                  flash('Submitted budget request');
                  await loadTabDetails();
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
            >
              <input
                required
                type="text"
                placeholder="Budget Title"
                value={budgetForm.title}
                onChange={(e) => setBudgetForm({ ...budgetForm, title: e.target.value })}
                className="px-2.5 py-2 border border-[#D5DBD7] rounded"
              />
              <input
                required
                type="text"
                placeholder="Amount (e.g. 150000.00)"
                value={budgetForm.amount_requested}
                onChange={(e) => setBudgetForm({ ...budgetForm, amount_requested: e.target.value })}
                className="px-2.5 py-2 border border-[#D5DBD7] rounded"
              />
              <Button type="submit" variant="primary" size="sm">
                Create budget
              </Button>
            </form>

            <div className="divide-y divide-[#D5DBD7] text-xs">
              {(budgets?.data || []).map((br: any) => (
                <div key={br.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#22272B]">
                      {br.title} ({br.head})
                    </div>
                    <div className="text-[#5D676E]">
                      Req: ₹{br.amount_requested} · Appr: ₹{br.amount_approved || '0.00'} · {br.department_name}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={br.status === 'approved' ? 'success' : 'attention'}>{br.status}</Badge>
                    {br.status === 'submitted' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          await fetch(`/api/v1/employee-registration/budget-requests/${br.id}/review`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ decision: 'approved', amount_approved: br.amount_requested }),
                          });
                          flash('Approved budget request');
                          await loadTabDetails();
                        }}
                      >
                        Approve
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 7: REPORTS (Registered, Joined/Relieved, Location District/Taluka/City) & ACTIVITY LOGS */}
      {activeTab === 'reports' && (
        <div className="space-y-4" data-testid="employee-reports-logs-section">
          <div className="flex flex-wrap gap-2">
            <Button
              variant={reportSubView === 'location' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setReportSubView('location')}
            >
              Registered Employee Location Report
            </Button>
            <Button
              variant={reportSubView === 'joined_relieved' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setReportSubView('joined_relieved')}
            >
              Joined / Relieved Analysis Report
            </Button>
            <Button
              variant={reportSubView === 'activity_logs' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setReportSubView('activity_logs')}
            >
              Activity Logs & Student Logs
            </Button>
          </div>

          {reportSubView === 'location' && (
            <section className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#22272B]">
                  Registered Employee Location Report (District, Taluka & City/Village Filters)
                </h2>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const qs = new URLSearchParams();
                    if (locationFilters.district !== 'all') qs.set('district', locationFilters.district);
                    if (locationFilters.taluka !== 'all') qs.set('taluka', locationFilters.taluka);
                    if (locationFilters.city !== 'all') qs.set('city', locationFilters.city);
                    const res = await fetch(`/api/v1/employee-registration/reports/location/export?${qs.toString()}`);
                    if (res.ok) {
                      const b = await res.json();
                      downloadCsvBlob(b.csv, 'registered_employee_location_report.csv');
                    }
                  }}
                >
                  Export Location CSV
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  aria-label="District-wise filter"
                  value={locationFilters.district}
                  onChange={(e) => setLocationFilters({ ...locationFilters, district: e.target.value })}
                  className="px-3 py-2 text-xs border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="all">All Districts</option>
                  {(locationReport?.filterOptions?.districts || []).map((d: string) => (
                    <option key={d} value={d}>
                      District: {d}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Taluka-wise filter"
                  value={locationFilters.taluka}
                  onChange={(e) => setLocationFilters({ ...locationFilters, taluka: e.target.value })}
                  className="px-3 py-2 text-xs border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="all">All Talukas</option>
                  {(locationReport?.filterOptions?.talukas || []).map((t: string) => (
                    <option key={t} value={t}>
                      Taluka: {t}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="City or Village-wise filter"
                  value={locationFilters.city}
                  onChange={(e) => setLocationFilters({ ...locationFilters, city: e.target.value })}
                  className="px-3 py-2 text-xs border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="all">All Cities / Villages</option>
                  {(locationReport?.filterOptions?.cities || []).map((c: string) => (
                    <option key={c} value={c}>
                      City / Village: {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="divide-y divide-[#D5DBD7] text-xs">
                {(locationReport?.rows || []).map((r: any) => (
                  <div key={r.id} className="py-2 flex flex-wrap justify-between gap-2">
                    <span>
                      <strong>{r.full_name}</strong> ({r.employee_code}) · {r.designation}
                    </span>
                    <span className="text-[#5D676E]">
                      District: {r.district} · Taluka: {r.taluka} · City/Village: {r.city}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {reportSubView === 'joined_relieved' && (
            <section className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-3">
              <h2 className="text-base font-bold text-[#22272B]">Joined / Relieved Employee Analysis Report</h2>
              <div className="flex gap-3 text-xs">
                <Badge variant="success">Joined: {joinedRelievedReport?.summary?.joinedCount ?? 0}</Badge>
                <Badge variant="neutral">Relieved: {joinedRelievedReport?.summary?.relievedCount ?? 0}</Badge>
                <Badge variant="info">Active Retained: {joinedRelievedReport?.summary?.activeRetainedCount ?? 0}</Badge>
              </div>
              <div className="divide-y divide-[#D5DBD7] text-xs">
                {(joinedRelievedReport?.rows || []).map((r: any) => (
                  <div key={r.id} className="py-2 flex justify-between">
                    <span>
                      <strong>{r.full_name}</strong> ({r.employee_code}) — {r.department_name}
                    </span>
                    <span>
                      Joined: {r.joined_on_ist || '—'} · Relieved: {r.left_on_ist || 'Active'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {reportSubView === 'activity_logs' && (
            <section className="p-5 bg-white rounded-md border border-[#D5DBD7] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-[#22272B]">Activity Logs</h2>
                  <select
                    aria-label="Activity log scope"
                    value={activityLogScope}
                    onChange={(e) => setActivityLogScope(e.target.value as any)}
                    className="px-2.5 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
                  >
                    <option value="all">All Logs</option>
                    <option value="employee">Employee Logs</option>
                    <option value="student">Student Logs</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      const res = await fetch(
                        `/api/v1/employee-registration/activity-logs/export?log_scope=${activityLogScope}`
                      );
                      if (res.ok) {
                        const b = await res.json();
                        downloadCsvBlob(b.csv, `activity_logs_${activityLogScope}.csv`);
                      }
                    }}
                  >
                    Export Activity Logs
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      const res = await fetch('/api/v1/employee-registration/templates/render-pdf', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          report_code: 'activity_logs',
                          filters: { log_scope: activityLogScope },
                        }),
                      });
                      if (res.ok) {
                        const job = await res.json();
                        setPdfRenderJob(job);
                        flash(`Queued PDF print job #${job.jobId} from editable document_template`);
                      }
                    }}
                  >
                    Print Activity Logs PDF
                  </Button>
                </div>
              </div>

              {printTemplate && (
                <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7] text-xs space-y-2">
                  <div className="font-semibold text-[#22272B]">
                    Editable Print Template: {printTemplate.name}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={printTemplate.layout?.header_html || ''}
                      onChange={(e) =>
                        setPrintTemplate({
                          ...printTemplate,
                          layout: { ...(printTemplate.layout || {}), header_html: e.target.value },
                        })
                      }
                      className="flex-1 px-2 py-1 border border-[#D5DBD7] rounded bg-white"
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        await fetch('/api/v1/employee-registration/templates/print', {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ header_html: printTemplate.layout?.header_html }),
                        });
                        flash('Updated print document_template');
                      }}
                    >
                      Save template
                    </Button>
                  </div>
                </div>
              )}

              {pdfRenderJob && (
                <div className="p-3 rounded border border-[#1F7A4D] bg-[#1F7A4D]/5 text-xs">
                  PDF Print Job #{pdfRenderJob.jobId} ({pdfRenderJob.status}) ready for download.
                </div>
              )}

              <div className="divide-y divide-[#D5DBD7] text-xs">
                {activityLogs.map((log) => (
                  <div key={log.id} className="py-2 flex flex-wrap justify-between gap-2">
                    <span>
                      <strong>{log.actor_name}</strong> ({log.actor_category}) · <Badge variant="neutral">{log.action}</Badge>{' '}
                      {log.entity}
                    </span>
                    <span className="text-[#5D676E]">{log.at_ist}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* SideSheet: Add / Edit Employee */}
      <SideSheet
        isOpen={empSheetOpen}
        onClose={() => setEmpSheetOpen(false)}
        title={editingEmpId ? 'Edit Employee Record' : 'Register New Employee'}
        subtitle="Employee code auto-generates from number_series unless typed. Academic branch is optional for non-teaching staff."
      >
        <form onSubmit={handleSaveEmployee} className="space-y-3 text-sm">
          {!editingEmpId && (
            <div>
              <label className="block text-xs font-medium text-[#5D676E] mb-1">
                Employee Code (leave blank for number_series)
              </label>
              <input
                type="text"
                value={empForm.employee_code}
                onChange={(e) => setEmpForm({ ...empForm, employee_code: e.target.value })}
                placeholder="Auto from number_series"
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
              />
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-[#5D676E] mb-1">First Name *</label>
              <input
                required
                type="text"
                value={empForm.first_name}
                onChange={(e) => setEmpForm({ ...empForm, first_name: e.target.value })}
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5D676E] mb-1">Last Name</label>
              <input
                type="text"
                value={empForm.last_name}
                onChange={(e) => setEmpForm({ ...empForm, last_name: e.target.value })}
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5D676E] mb-1">Official Email *</label>
            <input
              required
              type="email"
              value={empForm.email}
              onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-[#5D676E] mb-1">Staff Type *</label>
              <select
                value={empForm.staff_type}
                onChange={(e) => setEmpForm({ ...empForm, staff_type: e.target.value })}
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
              >
                <option value="teaching">Teaching</option>
                <option value="non_teaching">Non-Teaching</option>
                <option value="technical">Technical</option>
                <option value="supporting">Supporting</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5D676E] mb-1">Designation *</label>
              <input
                required
                type="text"
                value={empForm.designation}
                onChange={(e) => setEmpForm({ ...empForm, designation: e.target.value })}
                className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5D676E] mb-1">
              Academic Branch / Department {empForm.staff_type !== 'teaching' && '(Optional)'}
            </label>
            <select
              value={empForm.department_id}
              onChange={(e) => setEmpForm({ ...empForm, department_id: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="">None / General Administration</option>
              {(settings.departments || []).map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="District"
              value={empForm.district}
              onChange={(e) => setEmpForm({ ...empForm, district: e.target.value })}
              className="px-2.5 py-2 border border-[#D5DBD7] rounded text-xs"
            />
            <input
              type="text"
              placeholder="Taluka"
              value={empForm.taluka}
              onChange={(e) => setEmpForm({ ...empForm, taluka: e.target.value })}
              className="px-2.5 py-2 border border-[#D5DBD7] rounded text-xs"
            />
            <input
              type="text"
              placeholder="City / Village"
              value={empForm.city}
              onChange={(e) => setEmpForm({ ...empForm, city: e.target.value })}
              className="px-2.5 py-2 border border-[#D5DBD7] rounded text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5D676E] mb-1">Alternative Email ID for OTP</label>
            <input
              type="email"
              value={empForm.alt_otp_email}
              onChange={(e) => setEmpForm({ ...empForm, alt_otp_email: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEmpSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {editingEmpId ? 'Update employee' : 'Register employee'}
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* SideSheet: Bulk Import Employees via import_job */}
      <SideSheet
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Employee Registration Details"
        subtitle="Bulk CSV import through import_job with downloadable error report."
      >
        <div className="space-y-4 text-xs">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              window.open('/api/v1/employee-registration/employees/import/template', '_blank');
            }}
          >
            Download CSV template
          </Button>
          <textarea
            rows={8}
            value={importCsv}
            onChange={(e) => setImportCsv(e.target.value)}
            className="w-full p-2.5 font-mono text-xs border border-[#D5DBD7] rounded"
          />
          <Button
            variant="primary"
            size="sm"
            onClick={async () => {
              const res = await fetch('/api/v1/employee-registration/employees/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ csvContent: importCsv }),
              });
              if (res.ok) {
                const data = await res.json();
                setImportResult(data);
                await loadEmployees();
                await loadCoreData();
              }
            }}
          >
            Run import job
          </Button>
          {importResult && (
            <div className="p-3 rounded border border-[#D5DBD7] bg-[#F4F6F3] space-y-2">
              <div>
                Import Job #{importResult.jobId}: <strong>{importResult.okRows}</strong> imported,{' '}
                <strong>{importResult.errorRows}</strong> error(s).
              </div>
              {importResult.errorRows > 0 && (
                <a
                  href={importResult.errorDownloadPath}
                  className="inline-block text-[#B42318] font-semibold underline"
                >
                  Download CSV Error File
                </a>
              )}
            </div>
          )}
        </div>
      </SideSheet>

      {/* SideSheet: Bulk Activity Operations */}
      <SideSheet
        isOpen={bulkActionOpen}
        onClose={() => setBulkActionOpen(false)}
        title="Bulk Employee Activity"
        subtitle={`Applying to ${selectedEmpIds.length} selected employee(s)`}
      >
        <form onSubmit={handleBulkActivitySubmit} className="space-y-4 text-sm">
          <select
            value={bulkActionForm.mode}
            onChange={(e) => setBulkActionForm({ ...bulkActionForm, mode: e.target.value as any })}
            className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
          >
            <option value="alt_email">Update Alternative Email ID for OTP</option>
            <option value="department">Update Default Institute Department</option>
            <option value="link_institute">Link Institute</option>
            <option value="transfer_institute">Transfer to Other Institute</option>
            <option value="default_branch">Update Default Branch</option>
          </select>

          {bulkActionForm.mode === 'alt_email' && (
            <input
              required
              type="email"
              placeholder="Alternative OTP email"
              value={bulkActionForm.alt_otp_email}
              onChange={(e) => setBulkActionForm({ ...bulkActionForm, alt_otp_email: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded"
            />
          )}

          {bulkActionForm.mode === 'department' && (
            <select
              value={bulkActionForm.department_id}
              onChange={(e) => setBulkActionForm({ ...bulkActionForm, department_id: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="">None / General Administration</option>
              {(settings.departments || []).map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}

          {['link_institute', 'transfer_institute', 'default_branch'].includes(bulkActionForm.mode) && (
            <select
              required
              value={bulkActionForm.linked_institution_id}
              onChange={(e) => setBulkActionForm({ ...bulkActionForm, linked_institution_id: e.target.value })}
              className="w-full px-3 py-2 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="">Select sister institute...</option>
              {sisterInstitutions.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.name} ({inst.code})
                </option>
              ))}
            </select>
          )}

          <Button type="submit" variant="primary">
            Apply bulk activity
          </Button>
        </form>
      </SideSheet>

      {/* Confirmation Dialog for Bulk Lock */}
      <Dialog
        isOpen={confirmLockOpen}
        onClose={() => setConfirmLockOpen(false)}
        title="Lock selected employee logins?"
        description={`This immediately revokes active sessions and blocks sign-in for ${selectedEmpIds.length} selected employee(s).`}
        confirmLabel="Lock access"
        variant="danger"
        onConfirm={() => handleBulkLockToggle(true)}
      />
    </div>
  );
}
