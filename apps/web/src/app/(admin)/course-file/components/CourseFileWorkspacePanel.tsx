'use client';

import React, { useState, useEffect } from 'react';
import { Button, Badge } from '@campus-erp/ui';

interface CourseFileWorkspacePanelProps {
  dossier: any;
  onGenerateReport: (
    courseFileId: string,
    itemId: string,
    params?: Record<string, string>
  ) => Promise<any>;
  onSaveEntry: (payload: Record<string, any>) => Promise<void>;
  onCompleteCourseFile: (courseFileId: string) => Promise<void>;
  onVerifyCourseFile: (courseFileId: string, decision: 'verified' | 'in_progress') => Promise<void>;
  onPrint: (payload: Record<string, any>) => Promise<void>;
  onClose: () => void;
}

export function CourseFileWorkspacePanel({
  dossier,
  onGenerateReport,
  onSaveEntry,
  onCompleteCourseFile,
  onVerifyCourseFile,
  onPrint,
  onClose,
}: CourseFileWorkspacePanelProps) {
  const items: any[] = Array.isArray(dossier.checklist_items) ? dossier.checklist_items : [];
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [liveReport, setLiveReport] = useState<any>(null);
  const [loadingReport, setLoadingReport] = useState(false);

  // Interactive report parameter overrides
  const [apParameter, setApParameter] = useState<string>('A_P');
  const [attainmentMethod, setAttainmentMethod] = useState<string>('all');
  const [showJustification, setShowJustification] = useState<boolean>(true);

  // Entry upload & notes state
  const [uploadFileName, setUploadFileName] = useState<string>('');
  const [entryNotes, setEntryNotes] = useState<string>('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (items.length > 0) {
      setSelectedItemId((prev) =>
        items.some((i) => String(i.item_id) === prev) ? prev : String(items[0].item_id)
      );
    } else {
      setSelectedItemId('');
    }
  }, [dossier.id, items.length]);

  const activeItem = items.find((i) => String(i.item_id) === selectedItemId) || null;

  useEffect(() => {
    if (!activeItem) {
      setLiveReport(null);
      return;
    }
    setEntryNotes(activeItem.notes || '');
    setUploadFileName('');

    if (activeItem.report_code) {
      let cancelled = false;
      setLoadingReport(true);
      const q: Record<string, string> = {};
      if (activeItem.report_code === 'attendance_register') {
        q.ap_parameter = apParameter;
      }
      if (activeItem.report_code === 'co_attainment') {
        q.attainment_method = attainmentMethod;
      }
      if (activeItem.report_code === 'co_po_mapping') {
        q.show_justification = String(showJustification);
      }
      onGenerateReport(String(dossier.id), String(activeItem.item_id), q)
        .then((rep) => {
          if (!cancelled) setLiveReport(rep);
        })
        .catch(() => {
          if (!cancelled) setLiveReport(null);
        })
        .finally(() => {
          if (!cancelled) setLoadingReport(false);
        });
      return () => {
        cancelled = true;
      };
    } else {
      setLiveReport(null);
    }
  }, [
    dossier.id,
    activeItem?.item_id,
    activeItem?.report_code,
    apParameter,
    attainmentMethod,
    showJustification,
  ]);

  const terminology = dossier.terminology || {};

  return (
    <div
      data-testid="course-file-workspace"
      className="bg-white border border-[#D5DBD7] rounded-lg p-5 mb-6 shadow-sm space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-4 border-b border-[#D5DBD7]">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <Badge variant="info">
              {dossier.course_code} · {dossier.term_name} ({dossier.academic_year_label})
            </Badge>
            <Badge
              variant={
                dossier.status === 'verified'
                  ? 'success'
                  : dossier.status === 'submitted'
                  ? 'info'
                  : 'attention'
              }
            >
              Status: {dossier.status}
            </Badge>
            <Badge variant={dossier.ready_to_complete ? 'success' : 'attention'}>
              Checklist: {dossier.satisfied_items_count} / {dossier.total_items_count} (
              {dossier.completion_pct}%)
            </Badge>
          </div>
          <h2 className="text-lg font-bold text-[#22272B]">
            {terminology.course_label || 'Course'} file — {dossier.course_code}{' '}
            {dossier.course_title}
          </h2>
          <p
            data-testid="course-in-charge-header"
            className="text-xs font-semibold text-[#1E3A5F] mt-1"
          >
            {dossier.in_charge_display?.formatted_header_line || 'Course In-Charge: Unassigned'}
          </p>
          <p className="text-xs text-[#5D676E] mt-0.5">
            Template: {dossier.template_name}{' '}
            {dossier.certificate_file_name &&
              `· Issued Certificate: ${dossier.certificate_file_name}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              onPrint({
                print_type: 'consolidated_dossier',
                course_file_id: dossier.id,
              })
            }
          >
            Print consolidated dossier
          </Button>
          {dossier.ready_to_complete && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                onPrint({
                  print_type: 'completion_certificate',
                  course_file_id: dossier.id,
                })
              }
            >
              Print completion certificate
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            disabled={!dossier.ready_to_complete || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onCompleteCourseFile(String(dossier.id));
              } finally {
                setBusy(false);
              }
            }}
          >
            Complete &amp; issue certificate
          </Button>
          {dossier.status !== 'verified' && dossier.ready_to_complete && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onVerifyCourseFile(String(dossier.id), 'verified')}
            >
              Verify course file
            </Button>
          )}
          <Button variant="quiet" size="sm" onClick={onClose}>
            Close workspace
          </Button>
        </div>
      </div>

      {/* Technical Limitation Notice: Automatic Page Numbering */}
      <div
        data-testid="page-numbering-notice"
        className="p-3 rounded bg-[#FBF1DA] border border-[#EED7A2] text-xs text-[#22272B]"
      >
        <strong>Pagination &amp; section indexing note:</strong>{' '}
        {dossier.page_numbering_notice ||
          'Continuous automatic cross-document page numbering is not applied because Course File dossiers combine generated HTML reports with externally uploaded multi-page PDF attachments; section-wise checklist indexing is generated instead.'}
      </div>

      {/* Checklist Sidebar + Active Section Report / Upload Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Checklist Items */}
        <div className="lg:col-span-4 border border-[#D5DBD7] rounded-lg divide-y divide-[#D5DBD7] max-h-[520px] overflow-y-auto">
          {items.map((item) => {
            const selected = String(item.item_id) === selectedItemId;
            return (
              <button
                key={item.item_id}
                type="button"
                onClick={() => setSelectedItemId(String(item.item_id))}
                className={`w-full text-left p-3 text-xs transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
                  selected ? 'bg-[#E6ECF3]' : 'bg-white hover:bg-[#F4F6F3]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-bold text-[#1E3A5F]">Section {item.seq}</span>
                  <Badge
                    variant={
                      item.is_satisfied
                        ? 'success'
                        : item.needs_upload
                        ? 'danger'
                        : 'attention'
                    }
                  >
                    {item.satisfaction_mode === 'uploaded_file'
                      ? 'Uploaded'
                      : item.satisfaction_mode === 'generated_report'
                      ? 'Report ready'
                      : 'Upload required'}
                  </Badge>
                </div>
                <div className="font-semibold text-[#22272B]">{item.title}</div>
                {item.file_name && (
                  <div className="text-[11px] text-[#1F7A4D] mt-0.5 truncate">
                    File: {item.file_name}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Right: Generated Report Viewer & Evidence Upload */}
        <div className="lg:col-span-8 space-y-4">
          {activeItem && (
            <>
              <div className="p-4 rounded-lg border border-[#D5DBD7] bg-[#F4F6F3]/60 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#22272B]">
                      Section {activeItem.seq}: {activeItem.title}
                    </h3>
                    <p className="text-xs text-[#5D676E]">
                      {activeItem.report_code
                        ? `System-generated report (${activeItem.report_code})`
                        : 'Required faculty document upload'}
                    </p>
                  </div>
                  {activeItem.report_code && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        onPrint({
                          print_type: 'single_item_report',
                          course_file_id: dossier.id,
                          item_id: activeItem.item_id,
                        })
                      }
                    >
                      Print section PDF
                    </Button>
                  )}
                </div>

                {/* Report-specific interactive parameter controls */}
                {activeItem.report_code === 'attendance_register' && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <label htmlFor="cf-ap-param" className="font-semibold text-[#22272B]">
                      Attendance A/P display parameter:
                    </label>
                    <select
                      id="cf-ap-param"
                      value={apParameter}
                      onChange={(e) => setApParameter(e.target.value)}
                      className="px-2.5 py-1 border border-[#D5DBD7] rounded bg-white"
                    >
                      <option value="A_P">Show A and P (Present &amp; Absent)</option>
                      <option value="P_ONLY">Show P only</option>
                      <option value="A_ONLY">Show A (Absences) only</option>
                      <option value="NUMERIC_SUMMARY">Numeric summary only</option>
                    </select>
                  </div>
                )}

                {activeItem.report_code === 'co_attainment' && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="info">
                      Course-wise CO Attainment (Alternative to Outcome Attainment)
                    </Badge>
                    <label htmlFor="cf-co-method" className="font-semibold text-[#22272B]">
                      Attainment parameter:
                    </label>
                    <select
                      id="cf-co-method"
                      value={attainmentMethod}
                      onChange={(e) => setAttainmentMethod(e.target.value)}
                      className="px-2.5 py-1 border border-[#D5DBD7] rounded bg-white"
                    >
                      <option value="all">All (Direct + Indirect + Final)</option>
                      <option value="direct">Direct attainment only</option>
                      <option value="indirect">Indirect attainment only</option>
                      <option value="final">Final weighted attainment only</option>
                    </select>
                  </div>
                )}

                {activeItem.report_code === 'co_po_mapping' && (
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <Badge variant="success">Natural PO sequence: PO1..PO12, PSO1..</Badge>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={showJustification}
                        onChange={(e) => setShowJustification(e.target.checked)}
                      />
                      <span>Display CO–PO mapping justifications</span>
                    </label>
                  </div>
                )}

                {/* Upload Evidence & Notes Form */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#D5DBD7]">
                  <input
                    type="text"
                    aria-label="Evidence document file name"
                    placeholder={
                      activeItem.file_name
                        ? `Replace ${activeItem.file_name}...`
                        : 'Document filename (e.g. signed_syllabus.pdf)'
                    }
                    value={uploadFileName}
                    onChange={(e) => setUploadFileName(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
                  />
                  <input
                    type="text"
                    aria-label="Checklist item notes"
                    placeholder="Faculty remarks / verification notes..."
                    value={entryNotes}
                    onChange={(e) => setEntryNotes(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      onSaveEntry({
                        course_file_id: dossier.id,
                        item_id: activeItem.item_id,
                        file_name: uploadFileName.trim() || undefined,
                        notes: entryNotes,
                      })
                    }
                  >
                    {activeItem.needs_upload ? 'Upload required document' : 'Save notes / attachment'}
                  </Button>
                </div>
              </div>

              {/* Rendered Live Report Output */}
              {activeItem.report_code && (
                <div
                  data-testid="live-generated-report"
                  className="border border-[#D5DBD7] rounded-lg p-4 bg-white space-y-3"
                >
                  {loadingReport ? (
                    <p className="text-xs text-[#5D676E] py-4 text-center">
                      Generating live section report...
                    </p>
                  ) : liveReport ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#D5DBD7]">
                        <div>
                          <h4 className="text-xs font-bold text-[#22272B]">{liveReport.title}</h4>
                          <p className="text-[11px] text-[#1E3A5F]">
                            {liveReport.in_charge?.formatted_header_line}
                          </p>
                        </div>
                        {liveReport.report_code === 'syllabus_coverage' && liveReport.summary && (
                          <div className="flex flex-wrap gap-1.5">
                            <Badge variant="info">
                              {liveReport.summary.proposed_sessions_label}:{' '}
                              {liveReport.summary.total_proposed_sessions}
                            </Badge>
                            <Badge variant="success">
                              {liveReport.summary.completed_sessions_label}:{' '}
                              {liveReport.summary.total_completed_sessions}
                            </Badge>
                          </div>
                        )}
                        {liveReport.report_code === 'mentoring_meetings' && (
                          <Badge variant="info">Only assigned faculty meetings shown</Badge>
                        )}
                      </div>

                      {/* Main Rows Table */}
                      {(liveReport.rows || []).length === 0 ? (
                        <p className="text-xs text-[#5D676E] py-3">
                          No rows recorded yet for this offering.
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs border-collapse">
                            <thead>
                              <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-left">
                                {(liveReport.enabled_columns || Object.keys(liveReport.rows[0])).map(
                                  (col: string) => (
                                    <th key={col} className="p-2 font-semibold text-[#22272B]">
                                      {col.replace(/_/g, ' ')}
                                    </th>
                                  )
                                )}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#D5DBD7]">
                              {liveReport.rows.slice(0, 15).map((r: any, idx: number) => (
                                <tr key={idx}>
                                  {(liveReport.enabled_columns || Object.keys(r)).map(
                                    (col: string) => {
                                      let val = r[col];
                                      if (col === 'po_matrix') val = r.po_values;
                                      const text =
                                        typeof val === 'object' && val !== null
                                          ? Object.entries(val)
                                              .filter(([, v]) => v !== null && v !== '')
                                              .map(([k, v]) => `${k}:${v}`)
                                              .join(', ')
                                          : String(val ?? '');
                                      return (
                                        <td key={col} className="p-2 text-[#22272B] align-top">
                                          {text || '—'}
                                        </td>
                                      );
                                    }
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {/* CO-PO Justifications Sub-table */}
                      {liveReport.report_code === 'co_po_mapping' &&
                        Array.isArray(liveReport.justifications) &&
                        liveReport.justifications.length > 0 && (
                          <div className="pt-3 border-t border-[#D5DBD7]">
                            <h5 className="text-xs font-bold text-[#22272B] mb-1.5">
                              CO–PO Mapping Justifications ({liveReport.justifications.length})
                            </h5>
                            <div className="space-y-1 text-xs">
                              {liveReport.justifications.map((j: any, jIdx: number) => (
                                <div key={jIdx} className="p-2 rounded bg-[#F4F6F3]">
                                  <strong>
                                    {j.co_code} → {j.po_code} (Strength {j.strength}):
                                  </strong>{' '}
                                  {j.justification}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                      {/* Result Analysis Question-Wise Performance & Attainment Sub-table */}
                      {liveReport.report_code === 'result_analysis' &&
                        Array.isArray(liveReport.question_wise_attainment) &&
                        liveReport.question_wise_attainment.length > 0 && (
                          <div className="pt-3 border-t border-[#D5DBD7]">
                            <h5 className="text-xs font-bold text-[#22272B] mb-1.5">
                              Question-Wise Performance &amp; CO Attainment (
                              {liveReport.question_wise_attainment.length} questions)
                            </h5>
                            <div className="overflow-x-auto">
                              <table className="w-full text-xs border-collapse">
                                <thead>
                                  <tr className="bg-[#F4F6F3] text-left">
                                    <th className="p-1.5">Exam</th>
                                    <th className="p-1.5">Q#</th>
                                    <th className="p-1.5">CO</th>
                                    <th className="p-1.5">Max</th>
                                    <th className="p-1.5">Avg</th>
                                    <th className="p-1.5">Attainment %</th>
                                    <th className="p-1.5">Level</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#D5DBD7]">
                                  {liveReport.question_wise_attainment.map((qw: any, qi: number) => (
                                    <tr key={qi}>
                                      <td className="p-1.5">{qw.exam_name}</td>
                                      <td className="p-1.5">Q{qw.seq}</td>
                                      <td className="p-1.5">{qw.co_code}</td>
                                      <td className="p-1.5">{qw.max_marks}</td>
                                      <td className="p-1.5">{qw.avg_marks}</td>
                                      <td className="p-1.5 font-semibold">{qw.attainment_pct}%</td>
                                      <td className="p-1.5">Level {qw.attainment_level}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                    </>
                  ) : null}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
