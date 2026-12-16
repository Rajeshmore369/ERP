'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  PageHeader,
  Button,
  Badge,
  SideSheet,
  Dialog,
  EmptyState,
  DataTable,
  Column,
} from '@campus-erp/ui';

type TabKey =
  | 'profile'
  | 'departments'
  | 'programs'
  | 'buildings'
  | 'academic_years'
  | 'access_mgmt'
  | 'letterhead';

export default function InstituteSettingsDashboard() {
  const [activeTab, setActiveTab] = useState<TabKey>('profile');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Summary header data
  const [summaryData, setSummaryData] = useState<any>(null);

  // Profile Form state
  const [profile, setProfile] = useState<any>(null);
  const [profileForm, setProfileForm] = useState({
    name: '',
    short_name: '',
    institute_code: '',
    vision: '',
    mission: '',
    phone: '',
    email: '',
    website: '',
    established_year: 2000,
    address: {
      line1: '',
      line2: '',
      city: '',
      state: '',
      pincode: '',
      country: 'India',
    },
  });

  // Departments state
  const [departments, setDepartments] = useState<any[]>([]);
  const [deptStatusFilter, setDeptStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [deptSearch, setDeptSearch] = useState('');
  const [isDeptSheetOpen, setIsDeptSheetOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<any | null>(null);
  const [deptForm, setDeptForm] = useState({
    code: '',
    name: '',
    kind: 'academic' as 'academic' | 'administrative',
    is_active: true,
  });

  // Programs state
  const [programs, setPrograms] = useState<any[]>([]);
  const [progStatusFilter, setProgStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [progSearch, setProgSearch] = useState('');
  const [isProgSheetOpen, setIsProgSheetOpen] = useState(false);
  const [editingProg, setEditingProg] = useState<any | null>(null);
  const [progForm, setProgForm] = useState({
    department_id: '',
    code: '',
    name: '',
    level: 'ug' as 'ug' | 'pg' | 'diploma' | 'phd' | 'school' | 'certificate',
    duration_terms: 8,
    sanctioned_intake: 60,
    is_active: true,
  });

  // Buildings state
  const [buildings, setBuildings] = useState<any[]>([]);
  const [buildingSearch, setBuildingSearch] = useState('');
  const [isBuildingSheetOpen, setIsBuildingSheetOpen] = useState(false);
  const [editingBuilding, setEditingBuilding] = useState<any | null>(null);
  const [buildingForm, setBuildingForm] = useState({ name: '', floors: 1 });
  const [deletingBuildingId, setDeletingBuildingId] = useState<string | null>(null);

  // Academic Years state
  const [academicYears, setAcademicYears] = useState<any[]>([]);
  const [isAySheetOpen, setIsAySheetOpen] = useState(false);
  const [ayForm, setAyForm] = useState({
    label: '',
    starts_on: '',
    ends_on: '',
    is_current: false,
  });
  const [selectedAyForTerm, setSelectedAyForTerm] = useState<string | null>(null);
  const [termForm, setTermForm] = useState({
    name: '',
    seq: 1,
    starts_on: '',
    ends_on: '',
  });

  // Access Management state (MBBS & Departmental Faculty)
  const [accessData, setAccessData] = useState<{ accessGrants: any[]; scopedRoles: any[] }>({
    accessGrants: [],
    scopedRoles: [],
  });
  const [isAccessSheetOpen, setIsAccessSheetOpen] = useState(false);
  const [accessForm, setAccessForm] = useState({
    userId: '',
    module_code: 'institute_settings',
    screen: 'department_program_access',
    department_id: '',
    faculty_category: 'MBBS_FACULTY',
    can_view: true,
    can_add: false,
    can_edit: false,
    can_delete: false,
  });

  // Letterhead state
  const [letterheadData, setLetterheadData] = useState<any>(null);
  const [pdfRenderMsg, setPdfRenderMsg] = useState<string | null>(null);

  // CSV Import State
  const [importType, setImportType] = useState<'departments' | 'programs' | 'buildings' | null>(null);
  const [importJsonText, setImportJsonText] = useState('');
  const [importResult, setImportResult] = useState<{ imported: number; errors: any[] } | null>(null);

  // Fetch summary header
  const loadSummaryHeader = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/institute-settings/summary-header');
      if (res.ok) {
        const data = await res.json();
        setSummaryData(data);
      }
    } catch {
      // ignore
    }
  }, []);

  // Fetch profile
  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/institute-settings/profile');
      if (res.ok) {
        const data = await res.json();
        setProfile(data);
        setProfileForm({
          name: data.name || '',
          short_name: data.short_name || '',
          institute_code: data.institute_code || '',
          vision: data.vision || '',
          mission: data.mission || '',
          phone: data.phone || '',
          email: data.email || '',
          website: data.website || '',
          established_year: data.established_year || 2000,
          address: {
            line1: data.address?.line1 || '',
            line2: data.address?.line2 || '',
            city: data.address?.city || '',
            state: data.address?.state || '',
            pincode: data.address?.pincode || '',
            country: data.address?.country || 'India',
          },
        });
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load institute profile');
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch departments
  const loadDepartments = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (deptSearch) qs.set('search', deptSearch);
      if (deptStatusFilter !== 'all') qs.set('status', deptStatusFilter);
      const res = await fetch(`/api/v1/institute-settings/departments?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setDepartments(data.data || []);
      }
    } catch {
      // ignore
    }
  }, [deptSearch, deptStatusFilter]);

  // Fetch programs
  const loadPrograms = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (progSearch) qs.set('search', progSearch);
      if (progStatusFilter !== 'all') qs.set('status', progStatusFilter);
      const res = await fetch(`/api/v1/institute-settings/programs?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setPrograms(data.data || []);
      }
    } catch {
      // ignore
    }
  }, [progSearch, progStatusFilter]);

  // Fetch buildings
  const loadBuildings = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (buildingSearch) qs.set('search', buildingSearch);
      const res = await fetch(`/api/v1/institute-settings/buildings?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setBuildings(data.data || []);
      }
    } catch {
      // ignore
    }
  }, [buildingSearch]);

  // Fetch academic years
  const loadAcademicYears = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/institute-settings/academic-years');
      if (res.ok) {
        const data = await res.json();
        setAcademicYears(data || []);
      }
    } catch {
      // ignore
    }
  }, []);

  // Fetch access management
  const loadAccessManagement = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/institute-settings/access-management');
      if (res.ok) {
        const data = await res.json();
        setAccessData(data);
      }
    } catch {
      // ignore
    }
  }, []);

  // Fetch letterhead preview
  const loadLetterhead = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/institute-settings/templates/letterhead');
      if (res.ok) {
        const data = await res.json();
        setLetterheadData(data);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadSummaryHeader();
  }, [loadSummaryHeader]);

  useEffect(() => {
    if (activeTab === 'profile') loadProfile();
    else if (activeTab === 'departments') loadDepartments();
    else if (activeTab === 'programs') {
      loadDepartments();
      loadPrograms();
    } else if (activeTab === 'buildings') loadBuildings();
    else if (activeTab === 'academic_years') loadAcademicYears();
    else if (activeTab === 'access_mgmt') {
      loadDepartments();
      loadAccessManagement();
    } else if (activeTab === 'letterhead') loadLetterhead();
  }, [
    activeTab,
    loadProfile,
    loadDepartments,
    loadPrograms,
    loadBuildings,
    loadAcademicYears,
    loadAccessManagement,
    loadLetterhead,
  ]);

  // Handle Save Profile
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch('/api/v1/institute-settings/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profileForm),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to update profile');
      }
      setSuccessMsg('Institute profile saved successfully');
      loadProfile();
      loadSummaryHeader();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Handle Asset Upload (Logo, Banner, Secondary Logo)
  const handleUploadAsset = async (target: 'logo' | 'banner' | 'secondary-logo') => {
    setError(null);
    try {
      const fileName = `${target}_sample_${Date.now()}.png`;
      const res = await fetch(`/api/v1/institute-settings/profile/${target}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName,
          mimeType: 'image/png',
          fileSize: 2048,
        }),
      });
      if (!res.ok) throw new Error(`Failed to upload ${target}`);
      setSuccessMsg(`${target.replace('-', ' ')} attached successfully as stored_file`);
      loadProfile();
      loadSummaryHeader();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Handle Department Submit
  const handleDeptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const method = editingDept ? 'PUT' : 'POST';
      const url = editingDept
        ? `/api/v1/institute-settings/departments/${editingDept.id}`
        : '/api/v1/institute-settings/departments';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(deptForm),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to save department');
      }

      setIsDeptSheetOpen(false);
      setEditingDept(null);
      setDeptForm({ code: '', name: '', kind: 'academic', is_active: true });
      loadDepartments();
      loadSummaryHeader();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Toggle Department Active
  const handleToggleDeptActive = async (dept: any) => {
    setError(null);
    try {
      const action = dept.is_active ? 'deactivate' : 'activate';
      const res = await fetch(`/api/v1/institute-settings/departments/${dept.id}/${action}`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error(`Failed to ${action} department`);
      loadDepartments();
      loadSummaryHeader();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Handle Program Submit
  const handleProgSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const method = editingProg ? 'PUT' : 'POST';
      const url = editingProg
        ? `/api/v1/institute-settings/programs/${editingProg.id}`
        : '/api/v1/institute-settings/programs';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(progForm),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to save program');
      }

      setIsProgSheetOpen(false);
      setEditingProg(null);
      setProgForm({
        department_id: '',
        code: '',
        name: '',
        level: 'ug',
        duration_terms: 8,
        sanctioned_intake: 60,
        is_active: true,
      });
      loadPrograms();
      loadSummaryHeader();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Toggle Program Active
  const handleToggleProgActive = async (prog: any) => {
    setError(null);
    try {
      const action = prog.is_active ? 'deactivate' : 'activate';
      const res = await fetch(`/api/v1/institute-settings/programs/${prog.id}/${action}`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error(`Failed to ${action} program`);
      loadPrograms();
      loadSummaryHeader();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Handle Building Submit
  const handleBuildingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const method = editingBuilding ? 'PUT' : 'POST';
      const url = editingBuilding
        ? `/api/v1/institute-settings/buildings/${editingBuilding.id}`
        : '/api/v1/institute-settings/buildings';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildingForm),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to save campus building');
      }

      setIsBuildingSheetOpen(false);
      setEditingBuilding(null);
      setBuildingForm({ name: '', floors: 1 });
      loadBuildings();
      loadSummaryHeader();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Delete Building
  const handleDeleteBuilding = async () => {
    if (!deletingBuildingId) return;
    setError(null);
    try {
      const res = await fetch(`/api/v1/institute-settings/buildings/${deletingBuildingId}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete building');
      setDeletingBuildingId(null);
      loadBuildings();
      loadSummaryHeader();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Set Current Academic Year (Enforcing Business Rule 3)
  const handleSetCurrentAcademicYear = async (ayId: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/v1/institute-settings/academic-years/${ayId}/set-current`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Failed to set current academic year');
      loadAcademicYears();
      loadSummaryHeader();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Handle Create Term
  const handleCreateTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAyForTerm) return;
    setError(null);
    try {
      const res = await fetch(`/api/v1/institute-settings/academic-years/${selectedAyForTerm}/terms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(termForm),
      });
      if (!res.ok) throw new Error('Failed to add term');
      setSelectedAyForTerm(null);
      setTermForm({ name: '', seq: 1, starts_on: '', ends_on: '' });
      loadAcademicYears();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Handle Grant Access Submit (MBBS / Departmental Faculty)
  const handleGrantAccessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const payload = {
        userId: accessForm.userId,
        module_code: accessForm.module_code,
        screen: accessForm.screen,
        scope: {
          department_id: accessForm.department_id ? Number(accessForm.department_id) : undefined,
          faculty_category: accessForm.faculty_category,
        },
        can_view: accessForm.can_view,
        can_add: accessForm.can_add,
        can_edit: accessForm.can_edit,
        can_delete: accessForm.can_delete,
      };

      const res = await fetch('/api/v1/institute-settings/access-management/grant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error('Failed to grant scoped access');
      setIsAccessSheetOpen(false);
      loadAccessManagement();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Handle PDF Render
  const handleRenderPdf = async () => {
    setError(null);
    setPdfRenderMsg(null);
    try {
      const res = await fetch('/api/v1/institute-settings/templates/render-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Official College Letterhead',
          content: 'This document was rendered using document_template and BullMQ PDF worker queue.',
        }),
      });
      if (!res.ok) throw new Error('Failed to dispatch PDF render job');
      const data = await res.json();
      setPdfRenderMsg(`PDF Job enqueued: ${data.jobId}. Ready for download.`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Process JSON Import
  const handleProcessImport = async () => {
    if (!importType) return;
    setError(null);
    setImportResult(null);
    try {
      const parsed = JSON.parse(importJsonText);
      const rows = Array.isArray(parsed) ? parsed : [parsed];

      const res = await fetch(`/api/v1/institute-settings/${importType}/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: rows }),
      });

      if (!res.ok) throw new Error('Failed to process import');
      const result = await res.json();
      setImportResult(result);

      if (importType === 'departments') loadDepartments();
      else if (importType === 'programs') loadPrograms();
      else if (importType === 'buildings') loadBuildings();
      loadSummaryHeader();
    } catch (err: any) {
      setError(err.message || 'Invalid JSON format');
    }
  };

  // Department columns
  const deptColumns: Column<any>[] = [
    { key: 'code', header: 'Dept Code', render: (row) => <span className="font-semibold">{row.code}</span> },
    { key: 'name', header: 'Department Name' },
    {
      key: 'kind',
      header: 'Kind',
      render: (row) => (
        <Badge variant={row.kind === 'academic' ? 'info' : 'neutral'}>
          {row.kind}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge variant={row.is_active ? 'success' : 'attention'}>
          {row.is_active ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'programs',
      header: 'Programs',
      render: (row) => <span className="text-xs text-[#5D676E]">{row.program_count || 0}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex gap-2">
          <Button
            variant="quiet"
            size="sm"
            onClick={() => {
              setEditingDept(row);
              setDeptForm({
                code: row.code,
                name: row.name,
                kind: row.kind,
                is_active: row.is_active,
              });
              setIsDeptSheetOpen(true);
            }}
          >
            Edit
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleToggleDeptActive(row)}
          >
            {row.is_active ? 'Mark Inactive' : 'Activate'}
          </Button>
        </div>
      ),
    },
  ];

  // Program columns
  const progColumns: Column<any>[] = [
    { key: 'code', header: 'Program Code', render: (row) => <span className="font-semibold">{row.code}</span> },
    { key: 'name', header: 'Program Name' },
    { key: 'department', header: 'Department', render: (row) => row.department_name || row.department_code },
    {
      key: 'level',
      header: 'Level',
      render: (row) => <Badge variant="info">{row.level.toUpperCase()}</Badge>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge variant={row.is_active ? 'success' : 'attention'}>
          {row.is_active ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex gap-2">
          <Button
            variant="quiet"
            size="sm"
            onClick={() => {
              setEditingProg(row);
              setProgForm({
                department_id: row.department_id,
                code: row.code,
                name: row.name,
                level: row.level,
                duration_terms: row.duration_terms,
                sanctioned_intake: row.sanctioned_intake || 0,
                is_active: row.is_active,
              });
              setIsProgSheetOpen(true);
            }}
          >
            Edit
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleToggleProgActive(row)}
          >
            {row.is_active ? 'Mark Inactive' : 'Activate'}
          </Button>
        </div>
      ),
    },
  ];

  // Building columns
  const buildingColumns: Column<any>[] = [
    { key: 'name', header: 'Building Name', render: (row) => <span className="font-semibold">{row.name}</span> },
    { key: 'floors', header: 'Total Floors', render: (row) => `${row.floors} Floors` },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex gap-2">
          <Button
            variant="quiet"
            size="sm"
            onClick={() => {
              setEditingBuilding(row);
              setBuildingForm({ name: row.name, floors: row.floors });
              setIsBuildingSheetOpen(true);
            }}
          >
            Edit
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => setDeletingBuildingId(row.id)}
          >
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1. Page Header */}
      <PageHeader
        title="Institute Settings"
        purpose="College profile, vision & mission, departments, academic years, campus buildings, and letterheads"
        action={
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.location.href = '/institute-settings/security-testing';
                }
              }}
            >
              Security Testing
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                if (activeTab === 'departments') {
                  setEditingDept(null);
                  setDeptForm({ code: '', name: '', kind: 'academic', is_active: true });
                  setIsDeptSheetOpen(true);
                } else if (activeTab === 'programs') {
                  setEditingProg(null);
                  setProgForm({
                    department_id: departments[0]?.id || '',
                    code: '',
                    name: '',
                    level: 'ug',
                    duration_terms: 8,
                    sanctioned_intake: 60,
                    is_active: true,
                  });
                  setIsProgSheetOpen(true);
                } else if (activeTab === 'buildings') {
                  setEditingBuilding(null);
                  setBuildingForm({ name: '', floors: 1 });
                  setIsBuildingSheetOpen(true);
                } else if (activeTab === 'academic_years') {
                  setIsAySheetOpen(true);
                } else if (activeTab === 'access_mgmt') {
                  setIsAccessSheetOpen(true);
                } else {
                  setActiveTab('departments');
                  setIsDeptSheetOpen(true);
                }
              }}
            >
              + Add New
            </Button>
          </div>
        }
      />

      {/* 2. Summary Header – Quick Access Enhancement */}
      {summaryData && (
        <div className="bg-white border border-[#D5DBD7] rounded-md p-5 shadow-sm">
          <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-4 border-b border-[#D5DBD7] pb-4 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-[#22272B]">
                  {summaryData.institute?.name}
                </h2>
                <Badge variant="success">{summaryData.institute?.status?.toUpperCase() || 'ACTIVE'}</Badge>
              </div>
              <p className="text-xs text-[#5D676E] mt-1">
                Code: <strong className="text-[#22272B]">{summaryData.institute?.institute_code || summaryData.institute?.code}</strong>
                {' '}&bull; Type: <strong>{summaryData.institute?.type?.replace('_', ' ')}</strong>
                {summaryData.institute?.short_name && ` • Short Name: ${summaryData.institute.short_name}`}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {summaryData.academicYear && (
                <div className="bg-[#E6ECF3] text-[#1E3A5F] px-3 py-1.5 rounded-md text-xs font-semibold">
                  AY: {summaryData.academicYear.label} ({summaryData.academicYear.active_term || 'Term 1'})
                </div>
              )}
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-3 bg-[#F4F6F3] rounded border border-[#D5DBD7]">
              <div className="text-[11px] font-semibold text-[#5D676E] uppercase">Departments</div>
              <div className="text-lg font-bold text-[#22272B] mt-0.5">
                {summaryData.counts.activeDepartments}{' '}
                <span className="text-xs font-normal text-[#5D676E]">
                  active ({summaryData.counts.inactiveDepartments} inactive)
                </span>
              </div>
            </div>
            <div className="p-3 bg-[#F4F6F3] rounded border border-[#D5DBD7]">
              <div className="text-[11px] font-semibold text-[#5D676E] uppercase">Programs</div>
              <div className="text-lg font-bold text-[#22272B] mt-0.5">
                {summaryData.counts.activePrograms}{' '}
                <span className="text-xs font-normal text-[#5D676E]">
                  active ({summaryData.counts.inactivePrograms} inactive)
                </span>
              </div>
            </div>
            <div className="p-3 bg-[#F4F6F3] rounded border border-[#D5DBD7]">
              <div className="text-[11px] font-semibold text-[#5D676E] uppercase">Campus Buildings</div>
              <div className="text-lg font-bold text-[#22272B] mt-0.5">
                {summaryData.counts.totalBuildings} Facilities
              </div>
            </div>
            <div className="p-3 bg-[#F4F6F3] rounded border border-[#D5DBD7]">
              <div className="text-[11px] font-semibold text-[#5D676E] uppercase">Quick Jump</div>
              <div className="flex gap-1.5 mt-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('departments')}
                  className="text-xs font-semibold text-[#1E3A5F] hover:underline"
                >
                  Departments &rarr;
                </button>
                <span className="text-[#D5DBD7]">|</span>
                <button
                  type="button"
                  onClick={() => setActiveTab('programs')}
                  className="text-xs font-semibold text-[#1E3A5F] hover:underline"
                >
                  Programs &rarr;
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Notifications */}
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

      {/* Tabs Bar */}
      <div className="border-b border-[#D5DBD7] flex gap-2 overflow-x-auto text-sm">
        {[
          { key: 'profile', label: 'Institute Profile' },
          { key: 'departments', label: 'Departments' },
          { key: 'programs', label: 'Programs' },
          { key: 'buildings', label: 'Campus Buildings' },
          { key: 'academic_years', label: 'Academic Years & Terms' },
          { key: 'access_mgmt', label: 'Access Management (MBBS)' },
          { key: 'letterhead', label: 'Letterhead & Report Headers' },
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

      {/* TAB 1: INSTITUTE PROFILE */}
      {activeTab === 'profile' && (
        <div className="bg-white border border-[#D5DBD7] rounded-md p-6">
          <form onSubmit={handleSaveProfile} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                  Institute Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 text-[#22272B] focus:border-[#1E3A5F]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                  Institute Short Name
                </label>
                <input
                  type="text"
                  value={profileForm.short_name}
                  onChange={(e) => setProfileForm({ ...profileForm, short_name: e.target.value })}
                  placeholder="e.g. DAIT"
                  className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 text-[#22272B] focus:border-[#1E3A5F]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                  Institute / AISHE Code
                </label>
                <input
                  type="text"
                  value={profileForm.institute_code}
                  onChange={(e) => setProfileForm({ ...profileForm, institute_code: e.target.value })}
                  placeholder="e.g. AISHE-C-10294"
                  className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 text-[#22272B] focus:border-[#1E3A5F]"
                />
              </div>
            </div>

            {/* Vision and Mission Statement */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                  Vision Statement
                </label>
                <textarea
                  rows={3}
                  value={profileForm.vision}
                  onChange={(e) => setProfileForm({ ...profileForm, vision: e.target.value })}
                  className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 text-[#22272B] focus:border-[#1E3A5F]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                  Mission Statement
                </label>
                <textarea
                  rows={3}
                  value={profileForm.mission}
                  onChange={(e) => setProfileForm({ ...profileForm, mission: e.target.value })}
                  className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 text-[#22272B] focus:border-[#1E3A5F]"
                />
              </div>
            </div>

            {/* Address */}
            <div>
              <h3 className="text-sm font-bold text-[#22272B] mb-2">Institute Address</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <input
                  type="text"
                  placeholder="Address Line 1"
                  value={profileForm.address.line1}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      address: { ...profileForm.address, line1: e.target.value },
                    })
                  }
                  className="text-sm border border-[#D5DBD7] rounded px-3 py-2 text-[#22272B]"
                />
                <input
                  type="text"
                  placeholder="City"
                  value={profileForm.address.city}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      address: { ...profileForm.address, city: e.target.value },
                    })
                  }
                  className="text-sm border border-[#D5DBD7] rounded px-3 py-2 text-[#22272B]"
                />
                <input
                  type="text"
                  placeholder="State"
                  value={profileForm.address.state}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      address: { ...profileForm.address, state: e.target.value },
                    })
                  }
                  className="text-sm border border-[#D5DBD7] rounded px-3 py-2 text-[#22272B]"
                />
                <input
                  type="text"
                  placeholder="Pincode"
                  value={profileForm.address.pincode}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      address: { ...profileForm.address, pincode: e.target.value },
                    })
                  }
                  className="text-sm border border-[#D5DBD7] rounded px-3 py-2 text-[#22272B]"
                />
                <input
                  type="text"
                  placeholder="Country"
                  value={profileForm.address.country}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      address: { ...profileForm.address, country: e.target.value },
                    })
                  }
                  className="text-sm border border-[#D5DBD7] rounded px-3 py-2 text-[#22272B]"
                />
              </div>
            </div>

            {/* Contact & Website */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                  Contact Phone
                </label>
                <input
                  type="text"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  placeholder="+91 9876543210"
                  className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 text-[#22272B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                  Official Email
                </label>
                <input
                  type="email"
                  value={profileForm.email}
                  onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                  placeholder="admin@college.edu"
                  className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 text-[#22272B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                  Institute Website
                </label>
                <input
                  type="text"
                  value={profileForm.website}
                  onChange={(e) => setProfileForm({ ...profileForm, website: e.target.value })}
                  placeholder="https://college.edu"
                  className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 text-[#22272B]"
                />
              </div>
            </div>

            {/* Visual Assets (Logo, Banner, Secondary Logo) */}
            <div className="border-t border-[#D5DBD7] pt-6">
              <h3 className="text-sm font-bold text-[#22272B] mb-2">
                Stored Files & Logos (Reused by document_template)
              </h3>
              <p className="text-xs text-[#5D676E] mb-4">
                Primary and secondary logos are stored as verified stored_file records and automatically injected into official letterheads, receipts, and report headers.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 border border-[#D5DBD7] rounded bg-[#F4F6F3]">
                  <div className="text-xs font-bold text-[#22272B] mb-1">Primary Institute Logo</div>
                  <p className="text-[11px] text-[#5D676E] mb-3">
                    {profile?.logo_file_id ? `Attached (File ID: ${profile.logo_file_id})` : 'Not uploaded'}
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleUploadAsset('logo')}
                  >
                    Attach / Update Logo
                  </Button>
                </div>

                <div className="p-4 border border-[#D5DBD7] rounded bg-[#F4F6F3]">
                  <div className="text-xs font-bold text-[#22272B] mb-1">Banner Image</div>
                  <p className="text-[11px] text-[#5D676E] mb-3">
                    {profile?.banner_file_id ? `Attached (File ID: ${profile.banner_file_id})` : 'Not uploaded'}
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleUploadAsset('banner')}
                  >
                    Attach / Update Banner
                  </Button>
                </div>

                <div className="p-4 border border-[#D5DBD7] rounded bg-[#F4F6F3]">
                  <div className="text-xs font-bold text-[#22272B] mb-1">
                    Secondary Logo (Report Headers)
                  </div>
                  <p className="text-[11px] text-[#5D676E] mb-3">
                    {profile?.secondary_logo_file_id || profile?.extra?.secondary_logo_file_id
                      ? 'Attached for headers'
                      : 'Not uploaded'}
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleUploadAsset('secondary-logo')}
                  >
                    Attach Secondary Logo
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t border-[#D5DBD7]">
              <Button type="submit" variant="primary" size="md">
                Save Institute Profile
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: DEPARTMENTS */}
      {activeTab === 'departments' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Search departments..."
                value={deptSearch}
                onChange={(e) => setDeptSearch(e.target.value)}
                className="text-sm border border-[#D5DBD7] rounded px-3 py-1.5"
              />
              <select
                value={deptStatusFilter}
                onChange={(e) => setDeptStatusFilter(e.target.value as any)}
                className="text-sm border border-[#D5DBD7] rounded px-3 py-1.5 bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive Only</option>
              </select>
            </div>

            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  window.location.href = `/api/v1/institute-settings/departments/export?status=${deptStatusFilter}`;
                }}
              >
                Export CSV
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setImportType('departments');
                  setImportJsonText('[{"code": "CIVIL", "name": "Civil Engineering", "kind": "academic", "is_active": true}]');
                }}
              >
                Import CSV / JSON
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setEditingDept(null);
                  setDeptForm({ code: '', name: '', kind: 'academic', is_active: true });
                  setIsDeptSheetOpen(true);
                }}
              >
                + Add Department
              </Button>
            </div>
          </div>

          <DataTable
            columns={deptColumns}
            data={departments}
            keyExtractor={(item) => item.id}
            emptyMessage="No departments found for the selected filter."
          />
        </div>
      )}

      {/* TAB 3: PROGRAMS */}
      {activeTab === 'programs' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Search programs..."
                value={progSearch}
                onChange={(e) => setProgSearch(e.target.value)}
                className="text-sm border border-[#D5DBD7] rounded px-3 py-1.5"
              />
              <select
                value={progStatusFilter}
                onChange={(e) => setProgStatusFilter(e.target.value as any)}
                className="text-sm border border-[#D5DBD7] rounded px-3 py-1.5 bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive Only</option>
              </select>
            </div>

            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  window.location.href = `/api/v1/institute-settings/programs/export?status=${progStatusFilter}`;
                }}
              >
                Export CSV
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setImportType('programs');
                  setImportJsonText('[{"code": "BTECH-AI", "name": "B.Tech in Artificial Intelligence", "department_code": "CSE", "level": "ug", "duration_terms": 8, "sanctioned_intake": 60, "is_active": true}]');
                }}
              >
                Import CSV / JSON
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setEditingProg(null);
                  setProgForm({
                    department_id: departments[0]?.id || '',
                    code: '',
                    name: '',
                    level: 'ug',
                    duration_terms: 8,
                    sanctioned_intake: 60,
                    is_active: true,
                  });
                  setIsProgSheetOpen(true);
                }}
              >
                + Add Program
              </Button>
            </div>
          </div>

          <DataTable
            columns={progColumns}
            data={programs}
            keyExtractor={(item) => item.id}
            emptyMessage="No programs found for the selected filter."
          />
        </div>
      )}

      {/* TAB 4: CAMPUS BUILDINGS */}
      {activeTab === 'buildings' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <input
              type="text"
              placeholder="Search buildings..."
              value={buildingSearch}
              onChange={(e) => setBuildingSearch(e.target.value)}
              className="text-sm border border-[#D5DBD7] rounded px-3 py-1.5"
            />

            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  window.location.href = '/api/v1/institute-settings/buildings/export';
                }}
              >
                Export CSV
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setImportType('buildings');
                  setImportJsonText('[{"name": "Sports Complex", "floors": 2}]');
                }}
              >
                Import CSV / JSON
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setEditingBuilding(null);
                  setBuildingForm({ name: '', floors: 1 });
                  setIsBuildingSheetOpen(true);
                }}
              >
                + Add Building
              </Button>
            </div>
          </div>

          <DataTable
            columns={buildingColumns}
            data={buildings}
            keyExtractor={(item) => item.id}
            emptyMessage="No campus buildings registered yet."
          />
        </div>
      )}

      {/* TAB 5: ACADEMIC YEARS & TERMS */}
      {activeTab === 'academic_years' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-base font-bold text-[#22272B]">Academic Years & Terms</h2>
              <p className="text-xs text-[#5D676E]">
                Business Rule: Exactly one academic year is active/current at any time.
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsAySheetOpen(true)}
            >
              + Add Academic Year
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {academicYears.map((ay) => (
              <div
                key={ay.id}
                className={`bg-white border rounded-md p-5 ${
                  ay.is_current ? 'border-[#1E3A5F] ring-1 ring-[#1E3A5F]' : 'border-[#D5DBD7]'
                }`}
              >
                <div className="flex justify-between items-center mb-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-[#22272B]">{ay.label}</h3>
                    {ay.is_current ? (
                      <Badge variant="success">Current Academic Year</Badge>
                    ) : (
                      <Button
                        variant="quiet"
                        size="sm"
                        onClick={() => handleSetCurrentAcademicYear(ay.id)}
                      >
                        Set as Current
                      </Button>
                    )}
                  </div>
                  <span className="text-xs text-[#5D676E]">
                    {ay.starts_on} &rarr; {ay.ends_on}
                  </span>
                </div>

                {/* Terms list */}
                <div className="border-t border-[#D5DBD7] pt-3 mt-3">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs font-bold text-[#22272B] uppercase">Terms / Semesters</span>
                    <Button
                      variant="quiet"
                      size="sm"
                      onClick={() => {
                        setSelectedAyForTerm(ay.id);
                        setTermForm({
                          name: `Semester ${(ay.terms?.length || 0) + 1}`,
                          seq: (ay.terms?.length || 0) + 1,
                          starts_on: ay.starts_on,
                          ends_on: ay.ends_on,
                        });
                      }}
                    >
                      + Add Term
                    </Button>
                  </div>

                  <div className="space-y-1.5">
                    {ay.terms && ay.terms.length > 0 ? (
                      ay.terms.map((t: any) => (
                        <div
                          key={t.id}
                          className="flex justify-between items-center p-2 rounded bg-[#F4F6F3] text-xs"
                        >
                          <span className="font-semibold text-[#22272B]">
                            {t.seq}. {t.name}
                          </span>
                          <span className="text-[#5D676E]">
                            {t.starts_on} to {t.ends_on}
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-[#5D676E] italic">No terms added yet.</p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: ACCESS MANAGEMENT (MBBS FACULTY & SCOPING) */}
      {activeTab === 'access_mgmt' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-base font-bold text-[#22272B]">
                Department and Program-Level Access Management – MBBS Faculty
              </h2>
              <p className="text-xs text-[#5D676E]">
                Assign granular department or program-scoped roles to faculty and clinical educators.
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsAccessSheetOpen(true)}
            >
              + Grant Scoped Access
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-[#D5DBD7] rounded-md p-5">
              <h3 className="text-sm font-bold text-[#22272B] mb-3">Active Department Scopes</h3>
              <div className="space-y-2">
                {accessData.scopedRoles.length > 0 ? (
                  accessData.scopedRoles.map((r: any) => (
                    <div key={r.id} className="p-3 border border-[#D5DBD7] rounded bg-[#F4F6F3] text-xs">
                      <div className="flex justify-between font-bold text-[#22272B]">
                        <span>{r.user_full_name} ({r.username})</span>
                        <Badge variant="info">{r.role_name}</Badge>
                      </div>
                      <div className="text-[#5D676E] mt-1">
                        Scope: <strong>{r.department_name || r.department_code}</strong> ({r.scope_type})
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-[#5D676E] italic">No department-scoped roles assigned.</p>
                )}
              </div>
            </div>

            <div className="bg-white border border-[#D5DBD7] rounded-md p-5">
              <h3 className="text-sm font-bold text-[#22272B] mb-3">Screen Access Grants</h3>
              <div className="space-y-2">
                {accessData.accessGrants.length > 0 ? (
                  accessData.accessGrants.map((g: any) => (
                    <div key={g.id} className="p-3 border border-[#D5DBD7] rounded bg-[#F4F6F3] text-xs">
                      <div className="flex justify-between font-bold text-[#22272B]">
                        <span>{g.user_full_name || g.username || 'Role Grant'}</span>
                        <Badge variant="success">{g.screen}</Badge>
                      </div>
                      <div className="text-[#5D676E] mt-1">
                        Scope: {JSON.stringify(g.scope)}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-[#5D676E] italic">No screen access grants found.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: OFFICIAL LETTERHEAD & PDF PREVIEW */}
      {activeTab === 'letterhead' && (
        <div className="bg-white border border-[#D5DBD7] rounded-md p-6 space-y-6">
          <div className="flex justify-between items-center border-b border-[#D5DBD7] pb-4">
            <div>
              <h2 className="text-base font-bold text-[#22272B]">Official Letterhead & Report Headers</h2>
              <p className="text-xs text-[#5D676E]">
                Rendered from editable document_template. Reuses primary logo, secondary logo, and banner.
              </p>
            </div>
            <Button variant="primary" size="md" onClick={handleRenderPdf}>
              Render to PDF (Worker Queue)
            </Button>
          </div>

          {pdfRenderMsg && (
            <div className="p-3 bg-[#E5F3EB] border border-[#1F7A4D] text-[#1F7A4D] rounded text-xs font-semibold">
              {pdfRenderMsg}
            </div>
          )}

          {letterheadData ? (
            <div
              className="border border-[#D5DBD7] rounded shadow-sm bg-white p-6 max-w-3xl mx-auto"
              dangerouslySetInnerHTML={{ __html: letterheadData.sampleLetter }}
            />
          ) : (
            <p className="text-xs text-[#5D676E] italic">Loading letterhead preview...</p>
          )}
        </div>
      )}

      {/* MODAL: Department SideSheet */}
      <SideSheet
        isOpen={isDeptSheetOpen}
        onClose={() => setIsDeptSheetOpen(false)}
        title={editingDept ? 'Edit Department' : 'Add Department'}
        subtitle="Configure department codes and academic or administrative kind"
      >
        <form onSubmit={handleDeptSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Department Code *
            </label>
            <input
              type="text"
              required
              value={deptForm.code}
              onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value.toUpperCase() })}
              placeholder="e.g. CSE"
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Department Name *
            </label>
            <input
              type="text"
              required
              value={deptForm.name}
              onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
              placeholder="e.g. Computer Science and Engineering"
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Kind
            </label>
            <select
              value={deptForm.kind}
              onChange={(e) => setDeptForm({ ...deptForm, kind: e.target.value as any })}
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 bg-white"
            >
              <option value="academic">Academic</option>
              <option value="administrative">Administrative</option>
            </select>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="dept_active"
              checked={deptForm.is_active}
              onChange={(e) => setDeptForm({ ...deptForm, is_active: e.target.checked })}
              className="rounded border-[#D5DBD7]"
            />
            <label htmlFor="dept_active" className="text-xs font-semibold text-[#22272B]">
              Active Status
            </label>
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-[#D5DBD7]">
            <Button type="button" variant="quiet" size="sm" onClick={() => setIsDeptSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              {editingDept ? 'Update Department' : 'Create Department'}
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* MODAL: Program SideSheet */}
      <SideSheet
        isOpen={isProgSheetOpen}
        onClose={() => setIsProgSheetOpen(false)}
        title={editingProg ? 'Edit Program' : 'Add Program'}
        subtitle="Manage program details, duration, and intake"
      >
        <form onSubmit={handleProgSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Department *
            </label>
            <select
              required
              value={progForm.department_id}
              onChange={(e) => setProgForm({ ...progForm, department_id: e.target.value })}
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 bg-white"
            >
              <option value="">Select Department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Program Code *
            </label>
            <input
              type="text"
              required
              value={progForm.code}
              onChange={(e) => setProgForm({ ...progForm, code: e.target.value.toUpperCase() })}
              placeholder="e.g. BTECH-CSE"
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Program Name *
            </label>
            <input
              type="text"
              required
              value={progForm.name}
              onChange={(e) => setProgForm({ ...progForm, name: e.target.value })}
              placeholder="e.g. Bachelor of Technology in Computer Science"
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                Level
              </label>
              <select
                value={progForm.level}
                onChange={(e) => setProgForm({ ...progForm, level: e.target.value as any })}
                className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 bg-white"
              >
                <option value="ug">UG</option>
                <option value="pg">PG</option>
                <option value="diploma">Diploma</option>
                <option value="phd">PhD</option>
                <option value="certificate">Certificate</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                Terms
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={progForm.duration_terms}
                onChange={(e) => setProgForm({ ...progForm, duration_terms: Number(e.target.value) })}
                className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Sanctioned Intake
            </label>
            <input
              type="number"
              min={0}
              value={progForm.sanctioned_intake}
              onChange={(e) => setProgForm({ ...progForm, sanctioned_intake: Number(e.target.value) })}
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="prog_active"
              checked={progForm.is_active}
              onChange={(e) => setProgForm({ ...progForm, is_active: e.target.checked })}
              className="rounded border-[#D5DBD7]"
            />
            <label htmlFor="prog_active" className="text-xs font-semibold text-[#22272B]">
              Active Status
            </label>
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-[#D5DBD7]">
            <Button type="button" variant="quiet" size="sm" onClick={() => setIsProgSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              {editingProg ? 'Update Program' : 'Create Program'}
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* MODAL: Building SideSheet */}
      <SideSheet
        isOpen={isBuildingSheetOpen}
        onClose={() => setIsBuildingSheetOpen(false)}
        title={editingBuilding ? 'Edit Building' : 'Add Campus Building'}
        subtitle="Facility records shared with exams, hostels, and asset inventory"
      >
        <form onSubmit={handleBuildingSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Building Name *
            </label>
            <input
              type="text"
              required
              value={buildingForm.name}
              onChange={(e) => setBuildingForm({ ...buildingForm, name: e.target.value })}
              placeholder="e.g. Science & Engineering Block"
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Number of Floors
            </label>
            <input
              type="number"
              min={1}
              max={50}
              value={buildingForm.floors}
              onChange={(e) => setBuildingForm({ ...buildingForm, floors: Number(e.target.value) })}
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-[#D5DBD7]">
            <Button type="button" variant="quiet" size="sm" onClick={() => setIsBuildingSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              {editingBuilding ? 'Update Building' : 'Create Building'}
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* MODAL: Academic Year SideSheet */}
      <SideSheet
        isOpen={isAySheetOpen}
        onClose={() => setIsAySheetOpen(false)}
        title="Add Academic Year"
        subtitle="Configure institution calendar cycles"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            try {
              const res = await fetch('/api/v1/institute-settings/academic-years', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(ayForm),
              });
              if (!res.ok) throw new Error('Failed to create academic year');
              setIsAySheetOpen(false);
              loadAcademicYears();
              loadSummaryHeader();
            } catch (err: any) {
              setError(err.message);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Academic Year Label *
            </label>
            <input
              type="text"
              required
              value={ayForm.label}
              onChange={(e) => setAyForm({ ...ayForm, label: e.target.value })}
              placeholder="e.g. 2026-27"
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                Starts On *
              </label>
              <input
                type="date"
                required
                value={ayForm.starts_on}
                onChange={(e) => setAyForm({ ...ayForm, starts_on: e.target.value })}
                className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                Ends On *
              </label>
              <input
                type="date"
                required
                value={ayForm.ends_on}
                onChange={(e) => setAyForm({ ...ayForm, ends_on: e.target.value })}
                className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="ay_current"
              checked={ayForm.is_current}
              onChange={(e) => setAyForm({ ...ayForm, is_current: e.target.checked })}
              className="rounded border-[#D5DBD7]"
            />
            <label htmlFor="ay_current" className="text-xs font-semibold text-[#22272B]">
              Set as Current Active Year
            </label>
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-[#D5DBD7]">
            <Button type="button" variant="quiet" size="sm" onClick={() => setIsAySheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Create Year
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* MODAL: Term SideSheet */}
      {selectedAyForTerm && (
        <SideSheet
          isOpen={Boolean(selectedAyForTerm)}
          onClose={() => setSelectedAyForTerm(null)}
          title="Add Term / Semester"
          subtitle="Add term period to academic year"
        >
          <form onSubmit={handleCreateTerm} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                Term Name *
              </label>
              <input
                type="text"
                required
                value={termForm.name}
                onChange={(e) => setTermForm({ ...termForm, name: e.target.value })}
                placeholder="e.g. Semester 1"
                className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                Sequence Order *
              </label>
              <input
                type="number"
                min={1}
                required
                value={termForm.seq}
                onChange={(e) => setTermForm({ ...termForm, seq: Number(e.target.value) })}
                className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                  Starts On *
                </label>
                <input
                  type="date"
                  required
                  value={termForm.starts_on}
                  onChange={(e) => setTermForm({ ...termForm, starts_on: e.target.value })}
                  className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
                  Ends On *
                </label>
                <input
                  type="date"
                  required
                  value={termForm.ends_on}
                  onChange={(e) => setTermForm({ ...termForm, ends_on: e.target.value })}
                  className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
                />
              </div>
            </div>

            <div className="pt-4 flex justify-end gap-2 border-t border-[#D5DBD7]">
              <Button type="button" variant="quiet" size="sm" onClick={() => setSelectedAyForTerm(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Add Term
              </Button>
            </div>
          </form>
        </SideSheet>
      )}

      {/* MODAL: Access Grant SideSheet (MBBS Faculty) */}
      <SideSheet
        isOpen={isAccessSheetOpen}
        onClose={() => setIsAccessSheetOpen(false)}
        title="Grant Scoped Access (MBBS Faculty)"
        subtitle="Scope access strictly by department or clinical program"
      >
        <form onSubmit={handleGrantAccessSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              User ID *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. User ID"
              value={accessForm.userId}
              onChange={(e) => setAccessForm({ ...accessForm, userId: e.target.value })}
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Department Scope
            </label>
            <select
              value={accessForm.department_id}
              onChange={(e) => setAccessForm({ ...accessForm, department_id: e.target.value })}
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2 bg-white"
            >
              <option value="">Select Department Scope</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#22272B] uppercase mb-1">
              Faculty Category
            </label>
            <input
              type="text"
              value={accessForm.faculty_category}
              onChange={(e) => setAccessForm({ ...accessForm, faculty_category: e.target.value })}
              className="w-full text-sm border border-[#D5DBD7] rounded px-3 py-2"
            />
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-[#D5DBD7]">
            <Button type="button" variant="quiet" size="sm" onClick={() => setIsAccessSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Grant Access
            </Button>
          </div>
        </form>
      </SideSheet>

      {/* DIALOG: Delete Building Confirmation */}
      <Dialog
        isOpen={Boolean(deletingBuildingId)}
        onClose={() => setDeletingBuildingId(null)}
        title="Delete Campus Building"
        description="Are you sure you want to delete this campus building? This action will remove the building record permanently."
        confirmLabel="Delete Building"
        variant="danger"
        onConfirm={handleDeleteBuilding}
      />

      {/* SIDESHEET: JSON/CSV Import */}
      {importType && (
        <SideSheet
          isOpen={Boolean(importType)}
          onClose={() => {
            setImportType(null);
            setImportResult(null);
          }}
          title={`Import ${importType.toUpperCase()}`}
          subtitle="Paste JSON or CSV array of records to import"
        >
          <div className="space-y-4">
            <p className="text-xs text-[#5D676E]">
              Paste JSON array of records to import into {importType}:
            </p>
            <textarea
              rows={8}
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              className="w-full font-mono text-xs border border-[#D5DBD7] rounded p-2"
            />
            {importResult && (
              <div className="p-3 bg-[#F4F6F3] border border-[#D5DBD7] rounded text-xs">
                <p className="font-bold text-[#1F7A4D]">
                  Successfully imported: {importResult.imported} records
                </p>
                {importResult.errors.length > 0 && (
                  <p className="text-[#B42318] mt-1">
                    Errors: {importResult.errors.map((err) => `Row ${err.row}: ${err.error}`).join('; ')}
                  </p>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-4 border-t border-[#D5DBD7]">
              <Button
                type="button"
                variant="quiet"
                size="sm"
                onClick={() => {
                  setImportType(null);
                  setImportResult(null);
                }}
              >
                Cancel
              </Button>
              <Button type="button" variant="primary" size="sm" onClick={handleProcessImport}>
                Process Import
              </Button>
            </div>
          </div>
        </SideSheet>
      )}
    </div>
  );
}
