'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';
import { StudentsAndGroupsTabs } from './components/StudentsAndGroupsTabs';
import { FormsAndApplicationsTabs } from './components/FormsAndApplicationsTabs';
import { ProfileDocsReportsSettingsTabs } from './components/ProfileDocsReportsSettingsTabs';

type AdmissionsAdminTab =
  | 'dashboard'
  | 'students'
  | 'groups'
  | 'intake'
  | 'enquiry'
  | 'profile'
  | 'applications'
  | 'documents'
  | 'reports'
  | 'integration'
  | 'settings';

const ADMIN_TABS: Array<{ id: AdmissionsAdminTab; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'students', label: 'Registered Students' },
  { id: 'groups', label: 'Groups' },
  { id: 'intake', label: 'Year-wise intake' },
  { id: 'enquiry', label: 'Enquiry/Admission Form' },
  { id: 'profile', label: 'Profile' },
  { id: 'applications', label: 'Applications' },
  { id: 'documents', label: 'Student Documents' },
  { id: 'reports', label: 'Reports' },
  { id: 'integration', label: 'Integration' },
  { id: 'settings', label: 'Settings' },
];

export default function AdmissionsAdminPage() {
  const [activeTab, setActiveTab] = useState<AdmissionsAdminTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<any>(null);
  const [options, setOptions] = useState<any>(null);
  const [studentsData, setStudentsData] = useState<{ data: any[]; total: number }>({ data: [], total: 0 });
  const [studentFilters, setStudentFilters] = useState<Record<string, string>>({});
  const [customFields, setCustomFields] = useState<any[]>([]);
  const [importJobs, setImportJobs] = useState<any[]>([]);
  const [groupsData, setGroupsData] = useState<{
    parentGroups: any[];
    batches: any[];
    semesterGroups: any[];
  }>({ parentGroups: [], batches: [], semesterGroups: [] });
  const [subgroups, setSubgroups] = useState<any[]>([]);
  const [intakeList, setIntakeList] = useState<any[]>([]);
  const [formCategories, setFormCategories] = useState<any[]>([]);
  const [formsList, setFormsList] = useState<any[]>([]);
  const [responsesList, setResponsesList] = useState<any[]>([]);
  const [meritLists, setMeritLists] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [profileTemplates, setProfileTemplates] = useState<any[]>([]);
  const [profileRequests, setProfileRequests] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [settingsData, setSettingsData] = useState<any>(null);
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [allowedOrigins, setAllowedOrigins] = useState<any[]>([]);
  const [reportCatalog, setReportCatalog] = useState<any[]>([]);

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    setError(null);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qsStudents = new URLSearchParams();
      for (const [k, v] of Object.entries(studentFilters)) {
        if (v && v !== 'all') qsStudents.set(k, v);
      }

      const [
        dashRes,
        optRes,
        studRes,
        cfRes,
        impRes,
        grpRes,
        sgRes,
        intRes,
        catRes,
        frmRes,
        rspRes,
        mlRes,
        asgnRes,
        ptRes,
        prRes,
        docRes,
        setRes,
        keyRes,
        orgRes,
        repCatRes,
      ] = await Promise.all([
        fetch('/api/v1/admissions/dashboard'),
        fetch('/api/v1/admissions/filter-options'),
        fetch(`/api/v1/admissions/students?${qsStudents.toString()}`),
        fetch('/api/v1/admissions/students/custom-fields'),
        fetch('/api/v1/admissions/imports'),
        fetch('/api/v1/admissions/groups'),
        fetch('/api/v1/admissions/subgroups'),
        fetch('/api/v1/admissions/intake'),
        fetch('/api/v1/admissions/form-categories'),
        fetch('/api/v1/admissions/forms'),
        fetch('/api/v1/admissions/responses'),
        fetch('/api/v1/admissions/merit-lists'),
        fetch('/api/v1/admissions/form-assignments'),
        fetch('/api/v1/admissions/profile-templates'),
        fetch('/api/v1/admissions/profile-requests'),
        fetch('/api/v1/admissions/documents'),
        fetch('/api/v1/admissions/settings'),
        fetch('/api/v1/admissions/integration/api-keys'),
        fetch('/api/v1/admissions/integration/allowed-origins'),
        fetch('/api/v1/admissions/reports/catalog'),
      ]);

      if (dashRes.status === 403) {
        const errBody = await dashRes.json().catch(() => ({}));
        throw new Error(errBody.message || 'Admissions module is disabled or access is denied for this institution.');
      }

      if (dashRes.ok) setDashboard(await dashRes.json());
      if (optRes.ok) setOptions(await optRes.json());
      if (studRes.ok) setStudentsData(await studRes.json());
      if (cfRes.ok) {
        const cfd = await cfRes.json();
        setCustomFields(cfd.fields || []);
      }
      if (impRes.ok) setImportJobs(await impRes.json());
      if (grpRes.ok) setGroupsData(await grpRes.json());
      if (sgRes.ok) setSubgroups(await sgRes.json());
      if (intRes.ok) setIntakeList(await intRes.json());
      if (catRes.ok) setFormCategories(await catRes.json());
      if (frmRes.ok) setFormsList(await frmRes.json());
      if (rspRes.ok) {
        const rd = await rspRes.json();
        setResponsesList(rd.data || []);
      }
      if (mlRes.ok) setMeritLists(await mlRes.json());
      if (asgnRes.ok) setAssignments(await asgnRes.json());
      if (ptRes.ok) setProfileTemplates(await ptRes.json());
      if (prRes.ok) setProfileRequests(await prRes.json());
      if (docRes.ok) setDocuments(await docRes.json());
      if (setRes.ok) setSettingsData(await setRes.json());
      if (keyRes.ok) setApiKeys(await keyRes.json());
      if (orgRes.ok) setAllowedOrigins(await orgRes.json());
      if (repCatRes.ok) setReportCatalog(await repCatRes.json());
    } catch (err: any) {
      setError(err.message || 'Failed to load Admissions workspace');
    } finally {
      setLoading(false);
    }
  }, [studentFilters]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const kpis = dashboard?.kpis || {};

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admissions"
        purpose="Student registration, groups and subgroups, year-wise intake, online enquiry and admission forms, merit lists, document verification, and admission reports."
        action={
          <Button variant="secondary" size="sm" onClick={loadData}>
            Refresh data
          </Button>
        }
      />

      {error && (
        <div
          role="alert"
          className="bg-[#FCE9E7] border border-[#F7BCB6] text-[#B42318] px-4 py-3 rounded-lg text-sm flex items-center justify-between"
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
          className="bg-[#E5F3EB] border border-[#B7DFC9] text-[#1F7A4D] px-4 py-3 rounded-lg text-sm flex items-center justify-between"
        >
          <span>{successMsg}</span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-xs underline font-semibold ml-4"
          >
            Close
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Admissions sub-modules"
        className="flex flex-wrap gap-1.5 border-b border-[#D5DBD7] pb-2"
      >
        {ADMIN_TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={activeTab === t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3 py-1.5 rounded text-xs sm:text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
              activeTab === t.id
                ? 'bg-[#1E3A5F] text-white'
                : 'bg-white text-[#22272B] border border-[#D5DBD7] hover:bg-[#F4F6F3]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && !dashboard ? (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-8 text-center text-sm text-[#5D676E]">
          Loading Admissions workspace...
        </div>
      ) : activeTab === 'dashboard' ? (
        <div className="space-y-6">
          {/* KPI Summary Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
              <div className="text-xs font-medium text-[#5D676E]">Active Registered Students</div>
              <div className="text-2xl font-bold text-[#22272B] mt-1">{kpis.active_students ?? 0}</div>
              <div className="text-xs text-[#1F7A4D] mt-1">
                {kpis.seat_fill_pct ?? 0}% of {kpis.total_intake_seats ?? 0} sanctioned seats
              </div>
            </div>
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
              <div className="text-xs font-medium text-[#5D676E]">Online Enquiries & Responses</div>
              <div className="text-2xl font-bold text-[#1E3A5F] mt-1">{kpis.enquiry_responses ?? 0}</div>
              <div className="text-xs text-[#5D676E] mt-1">
                {kpis.converted_students ?? 0} converted to registered students
              </div>
            </div>
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
              <div className="text-xs font-medium text-[#5D676E]">Merit Lists & Shortlisted</div>
              <div className="text-2xl font-bold text-[#22272B] mt-1">{kpis.shortlisted_entries ?? 0}</div>
              <div className="text-xs text-[#5D676E] mt-1">Across {kpis.merit_lists ?? 0} active merit rounds</div>
            </div>
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
              <div className="text-xs font-medium text-[#5D676E]">Document & Profile Queue</div>
              <div className="text-2xl font-bold text-[#22272B] mt-1">
                {(kpis.pending_docs ?? 0) + (kpis.pending_profile_requests ?? 0)}
              </div>
              <div className="text-xs text-[#5D676E] mt-1">
                {kpis.verified_docs ?? 0} documents verified • {kpis.pending_profile_requests ?? 0} profile approvals
              </div>
            </div>
          </div>

          {/* Year-wise Programme Intake Fill Progress */}
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-[#22272B]">Programme-wise year intake vs admitted</h3>
              <Button variant="quiet" size="sm" onClick={() => setActiveTab('intake')}>
                Manage year-wise intake →
              </Button>
            </div>
            {(dashboard?.programBreakdown || []).length === 0 ? (
              <p className="text-xs text-[#5D676E]">
                No year-wise intake configured yet. Open <strong>Year-wise intake</strong> to add programme seats.
              </p>
            ) : (
              <div className="space-y-3">
                {dashboard.programBreakdown.map((pb: any) => (
                  <div key={pb.id} className="space-y-1">
                    <div className="flex flex-wrap justify-between text-xs">
                      <span className="font-medium text-[#22272B]">
                        {pb.program_code} — {pb.program_name} ({pb.academic_year_label})
                      </span>
                      <span className="text-[#5D676E]">
                        {pb.admitted} / {pb.seats} seats ({pb.fill_pct}%) •{' '}
                        <Badge variant={pb.allow_override ? 'attention' : 'neutral'}>
                          {pb.allow_override ? 'Override on' : 'Strict cap'}
                        </Badge>
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#F4F6F3] rounded overflow-hidden">
                      <div
                        className="h-full bg-[#1E3A5F]"
                        style={{ width: `${Math.min(100, pb.fill_pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Category & Gender Distribution */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-2">
              <h4 className="font-bold text-sm text-[#22272B]">Category-wise admitted distribution</h4>
              {(dashboard?.categoryBreakdown || []).map((c: any) => (
                <div key={c.category} className="flex justify-between text-xs py-1 border-b border-[#F4F6F3]">
                  <span>{c.category}</span>
                  <span className="font-semibold">{c.count}</span>
                </div>
              ))}
            </div>
            <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-2">
              <h4 className="font-bold text-sm text-[#22272B]">Gender distribution</h4>
              {(dashboard?.genderBreakdown || []).map((g: any) => (
                <div key={g.gender} className="flex justify-between text-xs py-1 border-b border-[#F4F6F3]">
                  <span className="capitalize">{g.gender}</span>
                  <span className="font-semibold">{g.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : activeTab === 'students' || activeTab === 'groups' || activeTab === 'intake' ? (
        <StudentsAndGroupsTabs
          activeSubTab={activeTab}
          options={options}
          studentsData={studentsData}
          studentFilters={studentFilters}
          setStudentFilters={setStudentFilters}
          groupsData={groupsData}
          subgroups={subgroups}
          intakeList={intakeList}
          customFields={customFields}
          importJobs={importJobs}
          onRefresh={loadData}
          notify={notify}
          setError={setError}
        />
      ) : activeTab === 'enquiry' || activeTab === 'applications' ? (
        <FormsAndApplicationsTabs
          mode={activeTab}
          options={options}
          categories={formCategories}
          forms={formsList}
          responses={responsesList}
          meritLists={meritLists}
          assignments={assignments}
          messageTemplates={settingsData?.messageTemplates || []}
          onRefresh={loadData}
          notify={notify}
          setError={setError}
        />
      ) : (
        <ProfileDocsReportsSettingsTabs
          activeSubTab={activeTab}
          options={options}
          profileTemplates={profileTemplates}
          profileRequests={profileRequests}
          documents={documents}
          settingsData={settingsData}
          apiKeys={apiKeys}
          allowedOrigins={allowedOrigins}
          reportCatalog={reportCatalog}
          onRefresh={loadData}
          notify={notify}
          setError={setError}
        />
      )}
    </div>
  );
}
