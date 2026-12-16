'use client';

import React, { useState, useEffect } from 'react';
import { Button, Badge } from '@campus-erp/ui';

const STUDENT_LIST_TOGGLE_COLUMNS = [
  { key: 'roll_no', label: 'Roll No' },
  { key: 'admission_no', label: 'Admission No' },
  { key: 'erp_id', label: 'ERP ID' },
  { key: 'prn', label: 'PRN' },
  { key: 'student_name', label: 'Student Name' },
  { key: 'gender', label: 'Gender' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'section_name', label: 'Section' },
  { key: 'mentor_name', label: 'Assigned Mentor' },
  { key: 'enrollment_status', label: 'Enrollment Status' },
];

interface TemplateManagementPanelProps {
  templates: any[];
  activeTemplate: any;
  reportCatalog: any[];
  settingsBundle: any;
  onSelectTemplate: (templateId: string) => Promise<void>;
  onCreateTemplate: (name: string) => Promise<void>;
  onToggleTemplateActive: (template: any) => Promise<void>;
  onAddTemplateItem: (payload: Record<string, any>) => Promise<void>;
  onUpdateTemplateItem: (itemId: string, payload: Record<string, any>) => Promise<void>;
  onSaveStudentListToggles: (itemId: string, toggles: Record<string, boolean>) => Promise<void>;
  onSwitchAttainmentMode: (itemId: string, payload: Record<string, any>) => Promise<void>;
  onDeleteTemplateItem: (itemId: string) => Promise<void>;
  onSaveSettings: (payload: Record<string, any>) => Promise<void>;
  onSaveDocTemplate: (payload: Record<string, any>) => Promise<void>;
}

export function TemplateManagementPanel({
  templates,
  activeTemplate,
  reportCatalog,
  settingsBundle,
  onSelectTemplate,
  onCreateTemplate,
  onToggleTemplateActive,
  onAddTemplateItem,
  onUpdateTemplateItem,
  onSaveStudentListToggles,
  onSwitchAttainmentMode,
  onDeleteTemplateItem,
  onSaveSettings,
  onSaveDocTemplate,
}: TemplateManagementPanelProps) {
  const [newTmplName, setNewTmplName] = useState('');

  // Add item form
  const [newItemTitle, setNewItemTitle] = useState('');
  const [newItemMode, setNewItemMode] = useState<'report' | 'upload'>('report');
  const [newItemReportCode, setNewItemReportCode] = useState('student_list');

  // Course In-Charge Display Settings & Terminology Update state
  const gs = settingsBundle?.general_settings || {};
  const term = settingsBundle?.terminology || {};
  const [inChargeMode, setInChargeMode] = useState(
    gs.in_charge_display_mode || 'in_charge_with_designation'
  );
  const [showEmpCode, setShowEmpCode] = useState(gs.show_in_charge_employee_code ?? true);
  const [showDept, setShowDept] = useState(gs.show_in_charge_department ?? true);
  const [defaultApParam, setDefaultApParam] = useState(gs.default_ap_parameter || 'A_P');

  const [courseLabel, setCourseLabel] = useState(term.course_label || 'Course');
  const [inChargeLabel, setInChargeLabel] = useState(term.in_charge_label || 'Course In-Charge');
  const [proposedLabel, setProposedLabel] = useState(
    term.proposed_sessions_label || 'Proposed Sessions'
  );
  const [completedLabel, setCompletedLabel] = useState(
    term.completed_sessions_label || 'Completed Sessions'
  );
  const [slowLabel, setSlowLabel] = useState(term.slow_learner_label || 'Slow Learners');
  const [advLabel, setAdvLabel] = useState(term.advance_learner_label || 'Advanced Learners');
  const [certLabel, setCertLabel] = useState(
    term.completion_certificate_label || 'Course Work File Completion Certificate'
  );

  // Document Template editor (Dossier vs Completion Certificate)
  const docTemplates: any[] = settingsBundle?.doc_templates || [];
  const [selectedDocTmplId, setSelectedDocTmplId] = useState<string>('');
  const [docTmplName, setDocTmplName] = useState('');
  const [docTmplKind, setDocTmplKind] = useState<'course_file' | 'certificate'>('course_file');
  const [docTmplHeader, setDocTmplHeader] = useState('');
  const [docTmplBody, setDocTmplBody] = useState('');
  const [docTmplFooter, setDocTmplFooter] = useState('');

  useEffect(() => {
    setInChargeMode(gs.in_charge_display_mode || 'in_charge_with_designation');
    setShowEmpCode(gs.show_in_charge_employee_code ?? true);
    setShowDept(gs.show_in_charge_department ?? true);
    setDefaultApParam(gs.default_ap_parameter || 'A_P');
    setCourseLabel(term.course_label || 'Course');
    setInChargeLabel(term.in_charge_label || 'Course In-Charge');
    setProposedLabel(term.proposed_sessions_label || 'Proposed Sessions');
    setCompletedLabel(term.completed_sessions_label || 'Completed Sessions');
    setSlowLabel(term.slow_learner_label || 'Slow Learners');
    setAdvLabel(term.advance_learner_label || 'Advanced Learners');
    setCertLabel(term.completion_certificate_label || 'Course Work File Completion Certificate');
  }, [settingsBundle]);

  useEffect(() => {
    if (docTemplates.length > 0) {
      const target =
        docTemplates.find((d) => String(d.id) === selectedDocTmplId) || docTemplates[0];
      setSelectedDocTmplId(String(target.id));
      setDocTmplName(target.name || '');
      setDocTmplKind(target.kind === 'certificate' ? 'certificate' : 'course_file');
      setDocTmplHeader(target.layout?.header_html || '');
      setDocTmplBody(target.body_html || '');
      setDocTmplFooter(target.layout?.footer_html || '');
    }
  }, [docTemplates.length, selectedDocTmplId]);

  const items: any[] = Array.isArray(activeTemplate?.items) ? activeTemplate.items : [];

  return (
    <div data-testid="template-management-tab" className="space-y-6">
      {/* 1. Course File Templates & Checklist Items Designer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Templates List */}
        <div className="lg:col-span-4 bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <h2 className="text-base font-bold text-[#22272B]">Course file templates</h2>
          <div className="flex items-center gap-2">
            <input
              type="text"
              aria-label="New course file template name"
              placeholder="New template name..."
              value={newTmplName}
              onChange={(e) => setNewTmplName(e.target.value)}
              className="flex-1 px-2.5 py-1.5 text-xs border border-[#D5DBD7] rounded"
            />
            <Button
              variant="primary"
              size="sm"
              disabled={!newTmplName.trim()}
              onClick={async () => {
                await onCreateTemplate(newTmplName.trim());
                setNewTmplName('');
              }}
            >
              Add template
            </Button>
          </div>

          <div className="divide-y divide-[#D5DBD7] border border-[#D5DBD7] rounded">
            {templates.map((t) => {
              const selected = String(activeTemplate?.id) === String(t.id);
              return (
                <div
                  key={t.id}
                  className={`p-3 text-xs flex items-start justify-between gap-2 ${
                    selected ? 'bg-[#E6ECF3]' : 'bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTemplate(String(t.id))}
                    className="text-left flex-1 min-w-0"
                  >
                    <div className="font-bold text-[#22272B] break-words">{t.name}</div>
                    <div className="text-[#5D676E] mt-0.5">
                      {t.items_count} items ({t.generated_reports_count} reports ·{' '}
                      {t.required_uploads_count} uploads)
                    </div>
                  </button>
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={() => onToggleTemplateActive(t)}
                  >
                    {t.is_active ? 'Active' : 'Inactive'}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Active Template Items, Configurable Columns & Student List Toggles */}
        <div className="lg:col-span-8 bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-4">
          {!activeTemplate ? (
            <p className="text-sm text-[#5D676E]">
              Select a template on the left to add, modify, or delete reports and configure columns.
            </p>
          ) : (
            <>
              <div className="pb-3 border-b border-[#D5DBD7]">
                <h3 className="text-base font-bold text-[#22272B]">
                  Template items &amp; configurable report columns — {activeTemplate.name}
                </h3>
                <p className="text-xs text-[#5D676E]">
                  Add generated system reports or required faculty uploads, toggle Student List columns, or configure Course-wise CO Attainment as an alternative to Outcome Attainment.
                </p>
              </div>

              {/* Add Report / Upload Item Form */}
              <div className="p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7] grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                <select
                  aria-label="Template item kind"
                  value={newItemMode}
                  onChange={(e) => setNewItemMode(e.target.value as any)}
                  className="px-2.5 py-1.5 border border-[#D5DBD7] rounded bg-white"
                >
                  <option value="report">Generated system report</option>
                  <option value="upload">Required file upload</option>
                </select>

                {newItemMode === 'report' ? (
                  <select
                    aria-label="Select generated report code"
                    value={newItemReportCode}
                    onChange={(e) => setNewItemReportCode(e.target.value)}
                    className="px-2.5 py-1.5 border border-[#D5DBD7] rounded bg-white"
                  >
                    {reportCatalog.map((rc: any) => (
                      <option key={rc.code} value={rc.code}>
                        {rc.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="px-2.5 py-1.5 text-[#5D676E] bg-white border border-[#D5DBD7] rounded">
                    Faculty PDF / scan upload
                  </div>
                )}

                <input
                  type="text"
                  aria-label="Template item title"
                  placeholder="Section title..."
                  value={newItemTitle}
                  onChange={(e) => setNewItemTitle(e.target.value)}
                  className="px-2.5 py-1.5 border border-[#D5DBD7] rounded bg-white"
                />

                <Button
                  variant="primary"
                  size="sm"
                  onClick={async () => {
                    const cat = reportCatalog.find((c: any) => c.code === newItemReportCode);
                    const title =
                      newItemTitle.trim() ||
                      (newItemMode === 'report' ? cat?.name : 'Required Document Upload');
                    await onAddTemplateItem({
                      template_id: activeTemplate.id,
                      title,
                      report_code: newItemMode === 'report' ? newItemReportCode : null,
                      needs_upload: newItemMode === 'upload',
                    });
                    setNewItemTitle('');
                  }}
                >
                  Add item to template
                </Button>
              </div>

              {/* Items List with Configurable Report Columns */}
              <div className="space-y-3 max-h-[540px] overflow-y-auto">
                {items.map((item) => {
                  const cat = reportCatalog.find((c: any) => c.code === item.report_code);
                  const allAvailableCols: string[] = cat?.default_columns || [];
                  const enabledCols: string[] = Array.isArray(item.columns?.enabled_columns)
                    ? item.columns.enabled_columns
                    : allAvailableCols;

                  return (
                    <div
                      key={item.id}
                      className="p-3.5 border border-[#D5DBD7] rounded-lg space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="info">Section {item.seq}</Badge>
                          <span className="font-bold text-[#22272B]">{item.title}</span>
                          {item.report_code ? (
                            <Badge variant="success">Report: {item.report_code}</Badge>
                          ) : (
                            <Badge variant="attention">Upload required</Badge>
                          )}
                        </div>
                        <Button
                          variant="quiet"
                          size="sm"
                          onClick={() => onDeleteTemplateItem(String(item.id))}
                        >
                          Remove item
                        </Button>
                      </div>

                      {/* Student List Report – Toggle-Based Column Control */}
                      {item.report_code === 'student_list' && (
                        <div
                          data-testid="student-list-column-toggles"
                          className="p-2.5 rounded bg-[#F4F6F3] border border-[#D5DBD7]"
                        >
                          <div className="font-semibold text-[#1E3A5F] mb-1.5">
                            Student list report — toggle-based column control
                          </div>
                          <div className="flex flex-wrap gap-3">
                            {STUDENT_LIST_TOGGLE_COLUMNS.map((col) => {
                              const currentToggles =
                                item.columns?.toggles ||
                                Object.fromEntries(enabledCols.map((c: string) => [c, true]));
                              const checked = Boolean(currentToggles[col.key]);
                              return (
                                <label
                                  key={col.key}
                                  className="inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      const next = {
                                        ...currentToggles,
                                        [col.key]: e.target.checked,
                                      };
                                      onSaveStudentListToggles(String(item.id), next);
                                    }}
                                  />
                                  <span>{col.label}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* CO Attainment as Alternative to Outcome Attainment Switcher */}
                      {(item.report_code === 'co_attainment' ||
                        item.report_code === 'outcome_attainment') && (
                        <div className="p-2.5 rounded bg-[#E6ECF3]/60 border border-[#C3D4E7] flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[#1E3A5F]">
                            Attainment report mode:{' '}
                            {item.report_code === 'co_attainment'
                              ? 'Course-wise CO Attainment (Alternative)'
                              : 'Full Outcome Attainment (CO + PO + PSO)'}
                          </span>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              onSwitchAttainmentMode(String(item.id), {
                                report_code:
                                  item.report_code === 'co_attainment'
                                    ? 'outcome_attainment'
                                    : 'co_attainment',
                                attainment_method: 'all',
                                target_level_threshold: 2.0,
                              })
                            }
                          >
                            Switch to{' '}
                            {item.report_code === 'co_attainment'
                              ? 'Full Outcome Attainment'
                              : 'Course-wise CO Attainment'}
                          </Button>
                        </div>
                      )}

                      {/* Generic Configurable Report Columns for non-student_list generated reports */}
                      {item.report_code &&
                        item.report_code !== 'student_list' &&
                        allAvailableCols.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2.5 pt-1">
                            <span className="text-[11px] font-semibold text-[#5D676E]">
                              Configurable columns:
                            </span>
                            {allAvailableCols.map((colKey) => {
                              const on = enabledCols.includes(colKey);
                              return (
                                <label
                                  key={colKey}
                                  className="inline-flex items-center gap-1 cursor-pointer text-[11px]"
                                >
                                  <input
                                    type="checkbox"
                                    checked={on}
                                    onChange={(e) => {
                                      const nextEnabled = e.target.checked
                                        ? [...enabledCols, colKey]
                                        : enabledCols.filter((c) => c !== colKey);
                                      if (nextEnabled.length === 0) return;
                                      onUpdateTemplateItem(String(item.id), {
                                        template_id: activeTemplate.id,
                                        seq: item.seq,
                                        title: item.title,
                                        report_code: item.report_code,
                                        needs_upload: item.needs_upload,
                                        columns: {
                                          ...(item.columns || {}),
                                          enabled_columns: nextEnabled,
                                        },
                                      });
                                    }}
                                  />
                                  <span>{colKey.replace(/_/g, ' ')}</span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* 2. Course In-Charge Display Settings & Terminology Update */}
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#22272B]">
            Course In-Charge display settings &amp; report terminology update
          </h2>
          <p className="text-xs text-[#5D676E]">
            Configure how Course In-Charge names and OBE / NEP terminology print across all Course File reports and completion certificates.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div>
            <label htmlFor="cf-incharge-mode" className="block font-semibold text-[#22272B] mb-1">
              Course In-Charge display format
            </label>
            <select
              id="cf-incharge-mode"
              value={inChargeMode}
              onChange={(e) => setInChargeMode(e.target.value)}
              className="w-full px-3 py-1.5 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="in_charge_with_designation">
                Name + Designation (+ Code / Dept)
              </option>
              <option value="in_charge_only">Name only</option>
              <option value="in_charge_and_co_faculty">
                In-Charge + Co-Teaching Faculty
              </option>
              <option value="salutation_name_code">Salutation + Name + [Employee Code]</option>
            </select>
          </div>

          <div>
            <label htmlFor="cf-default-ap" className="block font-semibold text-[#22272B] mb-1">
              Default Attendance A/P parameter
            </label>
            <select
              id="cf-default-ap"
              value={defaultApParam}
              onChange={(e) => setDefaultApParam(e.target.value)}
              className="w-full px-3 py-1.5 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="A_P">A and P (Present &amp; Absent)</option>
              <option value="P_ONLY">P only</option>
              <option value="A_ONLY">A only</option>
              <option value="NUMERIC_SUMMARY">Numeric summary</option>
            </select>
          </div>

          <label className="flex items-center gap-2 pt-5 cursor-pointer">
            <input
              type="checkbox"
              checked={showEmpCode}
              onChange={(e) => setShowEmpCode(e.target.checked)}
            />
            <span className="font-medium text-[#22272B]">Show employee code in header</span>
          </label>

          <label className="flex items-center gap-2 pt-5 cursor-pointer">
            <input
              type="checkbox"
              checked={showDept}
              onChange={(e) => setShowDept(e.target.checked)}
            />
            <span className="font-medium text-[#22272B]">Show department code in header</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-[#D5DBD7] text-xs">
          <div>
            <label htmlFor="term-course" className="block font-semibold text-[#22272B] mb-1">
              Course terminology label
            </label>
            <input
              id="term-course"
              type="text"
              value={courseLabel}
              onChange={(e) => setCourseLabel(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-[#D5DBD7] rounded"
            />
          </div>
          <div>
            <label htmlFor="term-incharge" className="block font-semibold text-[#22272B] mb-1">
              In-Charge terminology label
            </label>
            <input
              id="term-incharge"
              type="text"
              value={inChargeLabel}
              onChange={(e) => setInChargeLabel(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-[#D5DBD7] rounded"
            />
          </div>
          <div>
            <label htmlFor="term-proposed" className="block font-semibold text-[#22272B] mb-1">
              Proposed sessions label
            </label>
            <input
              id="term-proposed"
              type="text"
              value={proposedLabel}
              onChange={(e) => setProposedLabel(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-[#D5DBD7] rounded"
            />
          </div>
          <div>
            <label htmlFor="term-completed" className="block font-semibold text-[#22272B] mb-1">
              Completed sessions label
            </label>
            <input
              id="term-completed"
              type="text"
              value={completedLabel}
              onChange={(e) => setCompletedLabel(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-[#D5DBD7] rounded"
            />
          </div>
          <div>
            <label htmlFor="term-slow" className="block font-semibold text-[#22272B] mb-1">
              Slow learner label
            </label>
            <input
              id="term-slow"
              type="text"
              value={slowLabel}
              onChange={(e) => setSlowLabel(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-[#D5DBD7] rounded"
            />
          </div>
          <div>
            <label htmlFor="term-adv" className="block font-semibold text-[#22272B] mb-1">
              Advanced learner label
            </label>
            <input
              id="term-adv"
              type="text"
              value={advLabel}
              onChange={(e) => setAdvLabel(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-[#D5DBD7] rounded"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="term-cert" className="block font-semibold text-[#22272B] mb-1">
              Completion certificate title
            </label>
            <input
              id="term-cert"
              type="text"
              value={certLabel}
              onChange={(e) => setCertLabel(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-[#D5DBD7] rounded"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            variant="primary"
            size="sm"
            onClick={() =>
              onSaveSettings({
                in_charge_display_mode: inChargeMode,
                show_in_charge_employee_code: showEmpCode,
                show_in_charge_department: showDept,
                default_ap_parameter: defaultApParam,
                terminology: {
                  course_label: courseLabel,
                  in_charge_label: inChargeLabel,
                  proposed_sessions_label: proposedLabel,
                  completed_sessions_label: completedLabel,
                  slow_learner_label: slowLabel,
                  advance_learner_label: advLabel,
                  completion_certificate_label: certLabel,
                },
              })
            }
          >
            Save display &amp; terminology settings
          </Button>
        </div>
      </div>

      {/* 3. Editable Dossier & Completion Certificate Document Templates */}
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#22272B]">
              Course File &amp; Completion Certificate print designs (document_template)
            </h2>
            <p className="text-xs text-[#5D676E]">
              Edit the Consolidated Course File Dossier template and the Course Work File Completion Certificate template.
            </p>
          </div>
          {docTemplates.length > 0 && (
            <select
              aria-label="Select print template to edit"
              value={selectedDocTmplId}
              onChange={(e) => setSelectedDocTmplId(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
            >
              {docTemplates.map((dt) => (
                <option key={dt.id} value={dt.id}>
                  {dt.name} ({dt.kind})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="md:col-span-2">
            <label htmlFor="cf-doc-name" className="block font-semibold text-[#22272B] mb-1">
              Print design name
            </label>
            <input
              id="cf-doc-name"
              type="text"
              value={docTmplName}
              onChange={(e) => setDocTmplName(e.target.value)}
              className="w-full px-3 py-1.5 border border-[#D5DBD7] rounded"
            />
          </div>
          <div>
            <label htmlFor="cf-doc-kind" className="block font-semibold text-[#22272B] mb-1">
              Design purpose
            </label>
            <select
              id="cf-doc-kind"
              value={docTmplKind}
              onChange={(e) => setDocTmplKind(e.target.value as any)}
              className="w-full px-3 py-1.5 border border-[#D5DBD7] rounded bg-white"
            >
              <option value="course_file">Consolidated Course File Dossier</option>
              <option value="certificate">Course Work File Completion Certificate</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <label htmlFor="cf-doc-header" className="block font-semibold text-[#22272B] mb-1">
              Header HTML
            </label>
            <textarea
              id="cf-doc-header"
              rows={2}
              value={docTmplHeader}
              onChange={(e) => setDocTmplHeader(e.target.value)}
              className="w-full p-2 font-mono border border-[#D5DBD7] rounded"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="cf-doc-body" className="block font-semibold text-[#22272B] mb-1">
              Body HTML
            </label>
            <textarea
              id="cf-doc-body"
              rows={2}
              value={docTmplBody}
              onChange={(e) => setDocTmplBody(e.target.value)}
              className="w-full p-2 font-mono border border-[#D5DBD7] rounded"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="cf-doc-footer" className="block font-semibold text-[#22272B] mb-1">
              Footer HTML
            </label>
            <textarea
              id="cf-doc-footer"
              rows={2}
              value={docTmplFooter}
              onChange={(e) => setDocTmplFooter(e.target.value)}
              className="w-full p-2 font-mono border border-[#D5DBD7] rounded"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            variant="primary"
            size="sm"
            onClick={() =>
              onSaveDocTemplate({
                id: selectedDocTmplId || undefined,
                name: docTmplName,
                kind: docTmplKind,
                orientation: docTmplKind === 'certificate' ? 'landscape' : 'portrait',
                header_html: docTmplHeader,
                body_html: docTmplBody,
                footer_html: docTmplFooter,
              })
            }
          >
            Save print design
          </Button>
        </div>
      </div>
    </div>
  );
}
