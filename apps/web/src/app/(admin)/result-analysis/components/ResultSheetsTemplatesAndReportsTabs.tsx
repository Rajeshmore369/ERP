'use client';

import React, { useState, useEffect } from 'react';
import { Button, Badge, SideSheet, EmptyState } from '@campus-erp/ui';

export function ResultSheetsAndOutcomesTab({
  sheets,
  sheetDetail,
  selectedSheetId,
  onSelectSheet,
  updateRequests,
  outcomes,
  lookups,
  apiAction,
  onReload,
  onPrint,
}: {
  sheets: any[];
  sheetDetail: any;
  selectedSheetId: string;
  onSelectSheet: (id: string, sortBy?: string, sortDir?: string) => void;
  updateRequests: any[];
  outcomes: any;
  lookups: any;
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  onReload: () => Promise<void>;
  onPrint: (payload: Record<string, any>) => Promise<void>;
}) {
  const [titleInput, setTitleInput] = useState('');
  const [templateIdInput, setTemplateIdInput] = useState('');
  const [roundOffInput, setRoundOffInput] = useState<string>('0');
  const [scoreOutOfInput, setScoreOutOfInput] = useState('25.00');
  const [sortBy, setSortBy] = useState('roll_no');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [consideredMap, setConsideredMap] = useState<Record<string, boolean>>({});
  const [derivedCols, setDerivedCols] = useState({
    summation: true,
    average: true,
    highest: true,
    second_highest: true,
    attendance: true,
    score_out_of: true,
  });
  const [weightEnabled, setWeightEnabled] = useState(false);
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [unpublishReason, setUnpublishReason] = useState('');

  // Create New Result Sheet Overview SideSheet
  const [newSheetOpen, setNewSheetOpen] = useState(false);
  const [newOfferingId, setNewOfferingId] = useState('');
  const [newSheetTitle, setNewSheetTitle] = useState('Semester CIE Consolidated Overview');
  const [newTemplateId, setNewTemplateId] = useState('');

  useEffect(() => {
    if (!sheetDetail) return;
    setTitleInput(sheetDetail.title || '');
    setTemplateIdInput(sheetDetail.template_id || '');
    setRoundOffInput(sheetDetail.round_off !== null && sheetDetail.round_off !== undefined ? String(sheetDetail.round_off) : 'none');
    setScoreOutOfInput(sheetDetail.score_out_of || '25.00');
    const cm: Record<string, boolean> = {};
    const wm: Record<string, number> = {};
    for (const ec of sheetDetail.exam_columns || []) {
      cm[ec.exam_id] = ec.considered !== false;
      wm[ec.exam_id] = Number(sheetDetail.custom_weightage?.weights?.[ec.exam_id] ?? 50);
    }
    setConsideredMap(cm);
    if (sheetDetail.derived_columns) {
      setDerivedCols({
        summation: sheetDetail.derived_columns.summation !== false,
        average: sheetDetail.derived_columns.average !== false,
        highest: sheetDetail.derived_columns.highest !== false,
        second_highest: sheetDetail.derived_columns.second_highest !== false,
        attendance: sheetDetail.derived_columns.attendance !== false,
        score_out_of: sheetDetail.derived_columns.score_out_of !== false,
      });
    }
    setWeightEnabled(Boolean(sheetDetail.custom_weightage?.enabled));
    setWeights(wm);
  }, [sheetDetail]);

  const handleUpdateExistingSheet = async () => {
    if (!sheetDetail) return;
    const examsArr = (sheetDetail.exam_columns || []).map((ec: any) => ({
      exam_id: ec.exam_id,
      name: ec.name,
      max_marks: Number(ec.max_marks),
      considered: consideredMap[ec.exam_id] !== false,
    }));
    await apiAction(
      `/api/v1/result-analysis/result-sheets/${sheetDetail.id}`,
      'PUT',
      {
        offering_id: sheetDetail.offering_id,
        template_id: templateIdInput || null,
        title: titleInput,
        round_off: roundOffInput === 'none' ? null : Number(roundOffInput),
        score_out_of: scoreOutOfInput,
        columns: {
          title: titleInput,
          exams: examsArr,
          derived_columns: derivedCols,
        },
        custom_weightage: {
          enabled: weightEnabled,
          weights,
        },
      },
      'Updated result analysis overview, columns, round-off, and custom weightage.'
    );
    await onReload();
  };

  return (
    <div data-testid="ra-result-sheets-panel" className="space-y-6">
      {/* Result Sheet Selector & New Overview Action */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-semibold text-[#22272B]">Result analysis overview:</label>
            <select
              aria-label="Select result analysis overview sheet"
              value={selectedSheetId}
              onChange={(e) => onSelectSheet(e.target.value, sortBy, sortDir)}
              className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs font-medium"
            >
              {sheets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.course_code} — {s.title} ({s.is_published ? 'Published' : 'Draft'})
                </option>
              ))}
            </select>
            {sheetDetail && (
              <Badge variant={sheetDetail.is_published ? 'success' : 'attention'}>
                {sheetDetail.is_published ? `Published (${sheetDetail.published_at_ist})` : 'Unpublished Draft'}
              </Badge>
            )}
            {sheetDetail?.last_marks_update_at_ist && (
              <Badge variant="info">Last updated marks: {sheetDetail.last_marks_update_at_ist}</Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setNewOfferingId(lookups?.offerings?.[0]?.id || '');
                setNewTemplateId(lookups?.templates?.[0]?.id || '');
                setNewSheetOpen(true);
              }}
            >
              Save a new overview
            </Button>
            {sheetDetail && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    onPrint({
                      print_type: 'result_sheet',
                      result_sheet_id: sheetDetail.id,
                      round_off: roundOffInput === 'none' ? null : Number(roundOffInput),
                    })
                  }
                >
                  Print result analysis PDF
                </Button>
                <a
                  href={`/api/v1/result-analysis/result-sheets/${sheetDetail.id}/export`}
                  className="inline-flex items-center rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#22272B]"
                >
                  Export overall performance CSV
                </a>
              </>
            )}
          </div>
        </div>

        {/* Sheet Configuration: Template, Title, Round Off, Score Out Of, Consider/De-consider, Derived Columns & Custom Weightage */}
        {sheetDetail && (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 bg-[#F4F6F3] p-3.5 rounded-lg border border-[#D5DBD7] text-xs">
            <div className="space-y-2">
              <div className="font-semibold text-[#1E3A5F]">Template, title, round off & score out of</div>
              <input
                type="text"
                aria-label="Update template or overview title"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5"
              />
              <select
                aria-label="Select exam module template"
                value={templateIdInput}
                onChange={(e) => setTemplateIdInput(e.target.value)}
                className="w-full rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5"
              >
                <option value="">No linked template</option>
                {(lookups?.templates || []).map((t: any) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-[#5D676E]">Round off marks</label>
                  <select
                    aria-label="Round off marks"
                    value={roundOffInput}
                    onChange={(e) => setRoundOffInput(e.target.value)}
                    className="w-full rounded border border-[#D5DBD7] bg-white px-2 py-1"
                  >
                    <option value="none">No rounding (2 dec)</option>
                    <option value="0">Nearest integer (0 dec)</option>
                    <option value="1">1 decimal place</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#5D676E]">Score out of</label>
                  <input
                    type="text"
                    aria-label="Result sheet score out of"
                    value={scoreOutOfInput}
                    onChange={(e) => setScoreOutOfInput(e.target.value)}
                    className="w-full rounded border border-[#D5DBD7] bg-white px-2 py-1"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-[#1E3A5F]">
                Consider / de-consider columns & custom weightage
              </div>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={weightEnabled}
                  onChange={(e) => setWeightEnabled(e.target.checked)}
                />
                Enable custom examination weightage (%)
              </label>
              <div className="space-y-1">
                {(sheetDetail.exam_columns || []).map((ec: any) => (
                  <div key={ec.exam_id} className="flex items-center justify-between gap-2 bg-white px-2 py-1 rounded border border-[#D5DBD7]">
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={consideredMap[ec.exam_id] !== false}
                        onChange={(e) => setConsideredMap({ ...consideredMap, [ec.exam_id]: e.target.checked })}
                      />
                      <span>
                        {ec.name} ({ec.max_marks}M)
                      </span>
                    </label>
                    {weightEnabled && (
                      <input
                        type="number"
                        aria-label={`Weightage for ${ec.name}`}
                        value={weights[ec.exam_id] ?? 50}
                        onChange={(e) => setWeights({ ...weights, [ec.exam_id]: Number(e.target.value) })}
                        className="w-16 rounded border border-[#D5DBD7] px-1.5 py-0.5 text-right"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-[#1E3A5F]">Derived columns, attendance & sorting</div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { k: 'summation', label: 'Summation' },
                  { k: 'average', label: 'Average' },
                  { k: 'highest', label: 'Highest' },
                  { k: 'second_highest', label: 'Second Highest' },
                  { k: 'attendance', label: 'Manage Attendance' },
                  { k: 'score_out_of', label: 'Score Out Of' },
                ].map((item) => (
                  <label key={item.k} className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={(derivedCols as any)[item.k]}
                      onChange={(e) => setDerivedCols({ ...derivedCols, [item.k]: e.target.checked })}
                    />
                    {item.label}
                  </label>
                ))}
              </div>
              <div className="flex gap-1.5 pt-1">
                <select
                  aria-label="Sort result sheet rows"
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value);
                    onSelectSheet(sheetDetail.id, e.target.value, sortDir);
                  }}
                  className="flex-1 rounded border border-[#D5DBD7] bg-white px-2 py-1"
                >
                  <option value="roll_no">Sort: Roll No</option>
                  <option value="student_name">Sort: Student Name</option>
                  <option value="summation">Sort: Summation</option>
                  <option value="score_out_of">Sort: Score Out Of</option>
                  <option value="attendance">Sort: Attendance %</option>
                </select>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const nextDir = sortDir === 'asc' ? 'desc' : 'asc';
                    setSortDir(nextDir);
                    onSelectSheet(sheetDetail.id, sortBy, nextDir);
                  }}
                >
                  {sortDir.toUpperCase()}
                </Button>
              </div>
              <div className="pt-1">
                <Button variant="primary" size="sm" onClick={handleUpdateExistingSheet}>
                  Update existing overview
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Result Sheet Matrix */}
        {!sheetDetail ? (
          <EmptyState
            title="No result analysis sheet selected"
            description="Create or select a per-offering result sheet to configure exam columns, custom weightage, and attendance."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#D5DBD7] text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-left text-xs font-semibold text-[#5D676E]">
                <tr>
                  <th className="px-2.5 py-2">Roll / ERP ID</th>
                  <th className="px-2.5 py-2">Student</th>
                  {(sheetDetail.exam_columns || []).map((ec: any) => (
                    <th key={ec.exam_id} className="px-2.5 py-2">
                      {ec.name} ({ec.max_marks}M)
                      {!consideredMap[ec.exam_id] && (
                        <span className="block text-[10px] text-[#B42318]">De-considered</span>
                      )}
                    </th>
                  ))}
                  {derivedCols.summation && <th className="px-2.5 py-2">Summation</th>}
                  {derivedCols.average && <th className="px-2.5 py-2">Average</th>}
                  {derivedCols.highest && <th className="px-2.5 py-2">Highest</th>}
                  {derivedCols.second_highest && <th className="px-2.5 py-2">2nd Highest</th>}
                  {derivedCols.attendance && <th className="px-2.5 py-2">Attendance %</th>}
                  {derivedCols.score_out_of && (
                    <th className="px-2.5 py-2">Out Of ({sheetDetail.score_out_of || '25'})</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(sheetDetail.students || []).map((stu: any) => (
                  <tr key={stu.student_id}>
                    <td className="px-2.5 py-2 font-mono text-xs">
                      {stu.roll_no || '-'} · {stu.erp_id}
                    </td>
                    <td className="px-2.5 py-2 font-medium text-[#22272B]">{stu.student_name}</td>
                    {(sheetDetail.exam_columns || []).map((ec: any) => (
                      <td key={ec.exam_id} className="px-2.5 py-2">
                        {stu.exam_scores?.[ec.exam_id]?.display ?? '-'}
                      </td>
                    ))}
                    {derivedCols.summation && <td className="px-2.5 py-2 font-semibold">{stu.summation}</td>}
                    {derivedCols.average && <td className="px-2.5 py-2">{stu.average}</td>}
                    {derivedCols.highest && <td className="px-2.5 py-2">{stu.highest}</td>}
                    {derivedCols.second_highest && <td className="px-2.5 py-2">{stu.second_highest}</td>}
                    {derivedCols.attendance && <td className="px-2.5 py-2">{stu.attendance_pct}%</td>}
                    {derivedCols.score_out_of && (
                      <td className="px-2.5 py-2 font-bold text-[#1E3A5F]">{stu.score_out_of_value}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Student Result Details — Publish & Result Update Request (Business Rule 2) */}
      {sheetDetail && (
        <section
          data-testid="ra-unpublish-requests-panel"
          className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#22272B]">
                Student result details & result update request (for unpublish)
              </h3>
              <p className="text-xs text-[#5D676E]">
                Business rule: unpublishing a published result requires an approved result update request.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!sheetDetail.is_published ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={async () => {
                    await apiAction(
                      `/api/v1/result-analysis/result-sheets/${sheetDetail.id}/publish`,
                      'POST',
                      {},
                      'Published result sheet to students.'
                    );
                    await onReload();
                  }}
                >
                  Publish result sheet
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    await apiAction(
                      `/api/v1/result-analysis/result-sheets/${sheetDetail.id}/unpublish`,
                      'POST',
                      {},
                      'Unpublished result sheet using approved update request.'
                    );
                    await onReload();
                  }}
                >
                  Unpublish result sheet
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              aria-label="Reason for result update request"
              placeholder="Enter reason to request unpublishing (e.g. re-evaluation / medical re-exam entry)..."
              value={unpublishReason}
              onChange={(e) => setUnpublishReason(e.target.value)}
              className="flex-1 min-w-[240px] rounded border border-[#D5DBD7] px-3 py-1.5 text-xs"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                if (!unpublishReason.trim()) return;
                await apiAction(
                  '/api/v1/result-analysis/result-update-requests',
                  'POST',
                  { result_sheet_id: sheetDetail.id, reason: unpublishReason.trim() },
                  'Submitted result update request for approval.'
                );
                setUnpublishReason('');
                await onReload();
              }}
            >
              Request result update
            </Button>
          </div>

          {updateRequests.length > 0 && (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#D5DBD7] text-xs">
                <thead className="bg-[#F4F6F3] text-left font-semibold text-[#5D676E]">
                  <tr>
                    <th className="px-3 py-2">Course & Sheet</th>
                    <th className="px-3 py-2">Requested By</th>
                    <th className="px-3 py-2">Reason</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Approval Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {updateRequests.map((req) => (
                    <tr key={req.id}>
                      <td className="px-3 py-2 font-medium">
                        {req.course_code} — {req.result_sheet_title}
                      </td>
                      <td className="px-3 py-2">{req.requested_by_name}</td>
                      <td className="px-3 py-2">{req.reason}</td>
                      <td className="px-3 py-2">
                        <Badge
                          variant={
                            req.status === 'approved'
                              ? 'success'
                              : req.status === 'declined'
                              ? 'danger'
                              : 'attention'
                          }
                        >
                          {req.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2">
                        {req.status === 'pending' ? (
                          <div className="flex gap-1.5">
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={async () => {
                                await apiAction(
                                  `/api/v1/result-analysis/result-update-requests/${req.id}/decide`,
                                  'POST',
                                  { status: 'approved', remark: 'Approved for marks correction' },
                                  'Approved result update request.'
                                );
                                await onReload();
                              }}
                            >
                              Approve request
                            </Button>
                            <Button
                              variant="quiet"
                              size="sm"
                              onClick={async () => {
                                await apiAction(
                                  `/api/v1/result-analysis/result-update-requests/${req.id}/decide`,
                                  'POST',
                                  { status: 'declined', remark: 'Declined' },
                                  'Declined result update request.'
                                );
                                await onReload();
                              }}
                            >
                              Decline
                            </Button>
                          </div>
                        ) : (
                          <span className="text-[#5D676E]">{req.decided_at_ist || 'Decided'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Outcome Attainment & "Average PO Attainment Calculation" Column */}
      <section
        data-testid="ra-outcome-matrix-panel"
        className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#1E3A5F]">
              Outcome attainment & CO–PO matrix ({outcomes?.course_code || 'Course'})
            </h3>
            <p className="text-xs text-[#5D676E]">
              Includes direct/indirect/final CO attainment and the Average PO Attainment Calculation column.
            </p>
          </div>
          <Badge variant="success">
            Overall Average PO Attainment: {outcomes?.overall_average_po_attainment || '0.00'} / 3.00
          </Badge>
        </div>

        {(outcomes?.co_po_attainment_matrix || []).length === 0 ? (
          <EmptyState
            title="No CO-PO attainment calculated yet"
            description="Click Calculate attainment on the Question-wise Analysis tab to generate CO and PO attainment."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#D5DBD7] text-xs">
              <thead className="bg-[#F4F6F3] text-left font-semibold text-[#5D676E]">
                <tr>
                  <th className="px-2.5 py-2">CO</th>
                  <th className="px-2.5 py-2">Final CO (0–3)</th>
                  <th className="px-2.5 py-2">Final CO %</th>
                  {(outcomes.po_columns || []).map((po: any) => (
                    <th key={po.id} className="px-2.5 py-2">
                      {po.code}
                    </th>
                  ))}
                  <th className="px-2.5 py-2 bg-[#E6ECF3] text-[#1E3A5F]">
                    Average PO Attainment Calculation
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {outcomes.co_po_attainment_matrix.map((row: any) => (
                  <tr key={row.co_id}>
                    <td className="px-2.5 py-2 font-bold text-[#1E3A5F]">{row.co_code}</td>
                    <td className="px-2.5 py-2 font-semibold">{row.co_final_value}</td>
                    <td className="px-2.5 py-2">{row.co_final_pct}%</td>
                    {(outcomes.po_columns || []).map((po: any) => (
                      <td key={po.id} className="px-2.5 py-2">
                        {row.po_cells?.[po.code]?.attainment ?? '-'}
                      </td>
                    ))}
                    <td className="px-2.5 py-2 font-bold bg-[#E6ECF3]/50 text-[#1E3A5F]">
                      {row.average_po_attainment}
                    </td>
                  </tr>
                ))}
                <tr className="bg-[#FBF1DA]/60 font-bold">
                  <td className="px-2.5 py-2" colSpan={3}>
                    Average PO Attainment Calculation (Per PO)
                  </td>
                  {(outcomes.po_columns || []).map((po: any) => (
                    <td key={po.id} className="px-2.5 py-2 text-[#1E3A5F]">
                      {outcomes.average_po_attainment?.[po.code] ?? '-'}
                    </td>
                  ))}
                  <td className="px-2.5 py-2 text-[#1F7A4D]">
                    {outcomes.overall_average_po_attainment}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create New Result Sheet Overview SideSheet */}
      <SideSheet
        isOpen={newSheetOpen}
        onClose={() => setNewSheetOpen(false)}
        title="Add column & save a new result analysis overview"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const created = await apiAction(
              '/api/v1/result-analysis/result-sheets',
              'POST',
              {
                offering_id: newOfferingId,
                template_id: newTemplateId || null,
                title: newSheetTitle,
                round_off: 0,
                score_out_of: '25.00',
              },
              'Saved new result analysis overview.'
            );
            setNewSheetOpen(false);
            await onReload();
            if (created?.id) onSelectSheet(created.id);
          }}
          className="space-y-3 text-xs"
        >
          <div>
            <label className="block font-semibold mb-1">Course offering</label>
            <select
              required
              value={newOfferingId}
              onChange={(e) => setNewOfferingId(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            >
              {(lookups?.offerings || []).map((o: any) => (
                <option key={o.id} value={o.id}>
                  {o.course_code} — {o.course_title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Overview title</label>
            <input
              type="text"
              required
              value={newSheetTitle}
              onChange={(e) => setNewSheetTitle(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Exam module template</label>
            <select
              value={newTemplateId}
              onChange={(e) => setNewTemplateId(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-2"
            >
              <option value="">None</option>
              {(lookups?.templates || []).map((t: any) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" variant="primary">
            Create result overview
          </Button>
        </form>
      </SideSheet>
    </div>
  );
}

export function MonitoringAndSettingsTab({
  monitoring,
  settingsBundle,
  lookups,
  apiAction,
  onReload,
}: {
  monitoring: any;
  settingsBundle: any;
  lookups: any;
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  onReload: () => Promise<void>;
}) {
  const [tmplName, setTmplName] = useState('');
  const [modName, setModName] = useState('Unit Test 1');
  const [modMax, setModMax] = useState(20);
  const [modKind, setModKind] = useState<'theory' | 'practical'>('theory');
  const [viewedTemplate, setViewedTemplate] = useState<any>(null);
  const [assignUserId, setAssignUserId] = useState('');

  // Add/Edit Module inside Viewed Template
  const [subModName, setSubModName] = useState('');
  const [subModMax, setSubModMax] = useState(15);
  const [subModKind, setSubModKind] = useState<'theory' | 'practical'>('theory');

  // Column Type state
  const [newColLabel, setNewColLabel] = useState('');
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [editingColTitle, setEditingColTitle] = useState('');

  // Header/Footer Document Template state
  const [docName, setDocName] = useState('Generalized Question Paper & Result Header/Footer');
  const [docKind, setDocKind] = useState<'question_paper' | 'result_report' | 'report_header_footer'>('question_paper');
  const [docHeader, setDocHeader] = useState(
    '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3><p>{{report_meta}}</p></header>'
  );
  const [docFooter, setDocFooter] = useState(
    '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Result Analysis | Printed {{printed_timestamp}}</footer>'
  );

  const templates = monitoring?.templates || [];
  const monitoringRows = monitoring?.monitoring_rows || [];
  const columnTypes = settingsBundle?.column_types || lookups?.column_types || [];

  return (
    <div data-testid="ra-monitoring-settings-panel" className="space-y-6">
      {/* 1. Exam Monitoring & Manage Examination Overview */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
        <h2 className="text-base font-semibold text-[#22272B]">
          Exam monitoring & manage examination overview
        </h2>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#D5DBD7] text-xs">
            <thead className="bg-[#F4F6F3] text-left font-semibold text-[#5D676E]">
              <tr>
                <th className="px-3 py-2">Course</th>
                <th className="px-3 py-2">Faculty</th>
                <th className="px-3 py-2">Assigned Template</th>
                <th className="px-3 py-2">Modules Created / Expected</th>
                <th className="px-3 py-2">Marks Entered</th>
                <th className="px-3 py-2">Completion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {monitoringRows.map((r: any) => (
                <tr key={r.offering_id}>
                  <td className="px-3 py-2 font-semibold text-[#1E3A5F]">
                    {r.course_code} — {r.course_title}
                  </td>
                  <td className="px-3 py-2">{r.faculty_names}</td>
                  <td className="px-3 py-2">{r.template_name || 'Standard CIE'}</td>
                  <td className="px-3 py-2">
                    {r.created_exams} / {r.expected_modules_count || r.created_exams}
                  </td>
                  <td className="px-3 py-2">{r.marks_entered_exams} exams graded</td>
                  <td className="px-3 py-2">
                    <Badge variant={r.completion_pct >= 80 ? 'success' : 'attention'}>
                      {r.completion_pct}%
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Exam Module Templates & User Assignment + Eye Icon View/Inactive */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#22272B]">
            Exam module templates & user assignments
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="text"
              aria-label="New exam module template name"
              placeholder="New template name..."
              value={tmplName}
              onChange={(e) => setTmplName(e.target.value)}
              className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
            />
            <input
              type="text"
              aria-label="Initial module title"
              placeholder="Module title"
              value={modName}
              onChange={(e) => setModName(e.target.value)}
              className="w-32 rounded border border-[#D5DBD7] px-2 py-1.5"
            />
            <input
              type="number"
              aria-label="Initial module max marks"
              value={modMax}
              onChange={(e) => setModMax(Number(e.target.value))}
              className="w-16 rounded border border-[#D5DBD7] px-2 py-1.5"
            />
            <select
              aria-label="Initial module kind"
              value={modKind}
              onChange={(e) => setModKind(e.target.value as any)}
              className="rounded border border-[#D5DBD7] px-2 py-1.5"
            >
              <option value="theory">Theory</option>
              <option value="practical">Practical</option>
            </select>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                if (!tmplName.trim()) return;
                await apiAction(
                  '/api/v1/result-analysis/templates',
                  'POST',
                  {
                    name: tmplName.trim(),
                    modules: [{ name: modName, max: modMax, kind: modKind, is_active: true }],
                    is_active: true,
                  },
                  'Created exam module template.'
                );
                setTmplName('');
                await onReload();
              }}
            >
              Add template
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {templates.map((t: any) => (
            <div key={t.id} className="rounded-lg border border-[#D5DBD7] p-3.5 space-y-2.5 bg-[#F4F6F3]/40">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#1E3A5F]">{t.name}</div>
                  <div className="text-xs text-[#5D676E]">
                    {(t.modules || []).length} modules · {t.assigned_users_count || 0} assigned users
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge variant={t.is_active ? 'success' : 'danger'}>
                    {t.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                  <button
                    type="button"
                    aria-label={`View template ${t.name}`}
                    title="View template & toggle active/inactive"
                    onClick={() => setViewedTemplate(t)}
                    className="rounded border border-[#D5DBD7] bg-white px-2 py-1 text-xs font-semibold text-[#1E3A5F] hover:bg-[#E6ECF3]"
                  >
                    👁 View
                  </button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      await apiAction(
                        `/api/v1/result-analysis/templates/${t.id}/toggle-active`,
                        'POST',
                        {},
                        'Toggled template active status.'
                      );
                      await onReload();
                    }}
                  >
                    {t.is_active ? 'Set inactive' : 'Set active'}
                  </Button>
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={async () => {
                      await apiAction(
                        `/api/v1/result-analysis/templates/${t.id}`,
                        'DELETE',
                        undefined,
                        'Deleted exam module template.'
                      );
                      await onReload();
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(t.modules || []).map((m: any) => (
                  <Badge key={m.id || m.name} variant={m.is_active === false ? 'neutral' : 'info'}>
                    {m.name} ({m.max}M · {m.kind || 'theory'})
                  </Badge>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1 text-xs">
                <select
                  aria-label={`Assign user to ${t.name}`}
                  value={assignUserId}
                  onChange={(e) => setAssignUserId(e.target.value)}
                  className="flex-1 rounded border border-[#D5DBD7] bg-white px-2 py-1"
                >
                  <option value="">Assign template to user...</option>
                  {(lookups?.users || []).map((u: any) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name} ({u.username})
                    </option>
                  ))}
                </select>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    if (!assignUserId) return;
                    await apiAction(
                      '/api/v1/result-analysis/template-users',
                      'POST',
                      { template_id: t.id, user_ids: [assignUserId] },
                      'Assigned template to user.'
                    );
                    await onReload();
                  }}
                >
                  Assign user
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Column Type Overview & Header/Footer Configuration */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-[#22272B]">
            Column type overview (Add column type, update title & active/inactive)
          </h3>
          <div className="flex gap-2 text-xs">
            <input
              type="text"
              aria-label="New column type title"
              placeholder="e.g. Best 2 of 3 Internal Average"
              value={newColLabel}
              onChange={(e) => setNewColLabel(e.target.value)}
              className="flex-1 rounded border border-[#D5DBD7] px-2.5 py-1.5"
            />
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                if (!newColLabel.trim()) return;
                await apiAction(
                  '/api/v1/result-analysis/column-types',
                  'POST',
                  { label: newColLabel.trim(), is_active: true },
                  'Added column type.'
                );
                setNewColLabel('');
                await onReload();
              }}
            >
              Add column type
            </Button>
          </div>
          <div className="divide-y divide-[#D5DBD7] text-xs">
            {columnTypes.map((ct: any) => (
              <div key={ct.id} className="flex items-center justify-between gap-2 py-2">
                {editingColId === ct.id ? (
                  <div className="flex flex-1 gap-1.5">
                    <input
                      type="text"
                      value={editingColTitle}
                      onChange={(e) => setEditingColTitle(e.target.value)}
                      className="flex-1 rounded border border-[#D5DBD7] px-2 py-1"
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={async () => {
                        await apiAction(
                          `/api/v1/result-analysis/column-types/${ct.id}`,
                          'PUT',
                          { label: editingColTitle },
                          'Updated column title.'
                        );
                        setEditingColId(null);
                        await onReload();
                      }}
                    >
                      Save title
                    </Button>
                  </div>
                ) : (
                  <div>
                    <span className="font-semibold text-[#22272B]">{ct.label}</span>{' '}
                    <span className="text-[#5D676E]">({ct.code})</span>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <Badge variant={ct.is_active ? 'success' : 'neutral'}>
                    {ct.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setEditingColId(ct.id);
                      setEditingColTitle(ct.label);
                    }}
                  >
                    Rename
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      await apiAction(
                        `/api/v1/result-analysis/column-types/${ct.id}`,
                        'PUT',
                        { label: ct.label, is_active: !ct.is_active },
                        'Toggled column type status.'
                      );
                      await onReload();
                    }}
                  >
                    {ct.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3 text-xs">
          <h3 className="text-sm font-bold text-[#22272B]">
            Header / footer & generalized question paper template configuration
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={docName}
              onChange={(e) => setDocName(e.target.value)}
              placeholder="Template name"
              className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
            />
            <select
              value={docKind}
              onChange={(e) => setDocKind(e.target.value as any)}
              className="rounded border border-[#D5DBD7] px-2.5 py-1.5"
            >
              <option value="question_paper">Question paper template</option>
              <option value="result_report">Result analysis report template</option>
              <option value="report_header_footer">Header / footer template</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Header HTML</label>
            <textarea
              rows={2}
              value={docHeader}
              onChange={(e) => setDocHeader(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] p-2 font-mono text-[11px]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Footer HTML</label>
            <textarea
              rows={2}
              value={docFooter}
              onChange={(e) => setDocFooter(e.target.value)}
              className="w-full rounded border border-[#D5DBD7] p-2 font-mono text-[11px]"
            />
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={async () => {
              await apiAction(
                '/api/v1/result-analysis/settings/templates',
                'POST',
                {
                  name: docName,
                  kind: docKind,
                  header_html: docHeader,
                  footer_html: docFooter,
                  is_default: true,
                },
                'Saved header/footer & print template configuration.'
              );
              await onReload();
            }}
          >
            Save header / footer template
          </Button>
        </section>
      </div>

      {/* Eye Icon Template Inspector SideSheet */}
      <SideSheet
        isOpen={Boolean(viewedTemplate)}
        onClose={() => setViewedTemplate(null)}
        title={`Template inspector — ${viewedTemplate?.name || ''}`}
      >
        {viewedTemplate && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <Badge variant={viewedTemplate.is_active ? 'success' : 'danger'}>
                {viewedTemplate.is_active ? 'Active template' : 'Inactive template'}
              </Badge>
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  const updated = await apiAction(
                    `/api/v1/result-analysis/templates/${viewedTemplate.id}/toggle-active`,
                    'POST',
                    {},
                    'Toggled template active status.'
                  );
                  setViewedTemplate(updated);
                  await onReload();
                }}
              >
                {viewedTemplate.is_active ? 'Mark template inactive' : 'Mark template active'}
              </Button>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-[#22272B]">Configured modules in template</div>
              {(viewedTemplate.modules || []).map((m: any) => (
                <div key={m.id} className="flex items-center justify-between rounded border border-[#D5DBD7] p-2">
                  <span>
                    <strong>{m.name}</strong> ({m.max}M · {m.kind || 'theory'})
                  </span>
                  <div className="flex gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        const updated = await apiAction(
                          `/api/v1/result-analysis/templates/${viewedTemplate.id}/modules`,
                          'POST',
                          {
                            module_id: m.id,
                            name: m.name,
                            max: m.max,
                            kind: m.kind,
                            is_active: m.is_active === false,
                          },
                          'Toggled module active state.'
                        );
                        setViewedTemplate(updated);
                        await onReload();
                      }}
                    >
                      {m.is_active === false ? 'Activate' : 'Deactivate'}
                    </Button>
                    <Button
                      variant="quiet"
                      size="sm"
                      onClick={async () => {
                        const updated = await apiAction(
                          `/api/v1/result-analysis/templates/${viewedTemplate.id}/modules/${m.id}`,
                          'DELETE',
                          undefined,
                          'Removed module from template.'
                        );
                        setViewedTemplate(updated);
                        await onReload();
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-2.5 space-y-2">
              <div className="font-semibold">Add module to template</div>
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  type="text"
                  placeholder="Module name"
                  value={subModName}
                  onChange={(e) => setSubModName(e.target.value)}
                  className="rounded border border-[#D5DBD7] bg-white px-2 py-1"
                />
                <input
                  type="number"
                  value={subModMax}
                  onChange={(e) => setSubModMax(Number(e.target.value))}
                  className="rounded border border-[#D5DBD7] bg-white px-2 py-1"
                />
                <select
                  value={subModKind}
                  onChange={(e) => setSubModKind(e.target.value as any)}
                  className="rounded border border-[#D5DBD7] bg-white px-2 py-1"
                >
                  <option value="theory">Theory</option>
                  <option value="practical">Practical</option>
                </select>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  if (!subModName.trim()) return;
                  const updated = await apiAction(
                    `/api/v1/result-analysis/templates/${viewedTemplate.id}/modules`,
                    'POST',
                    { name: subModName.trim(), max: subModMax, kind: subModKind, is_active: true },
                    'Added module to template.'
                  );
                  setSubModName('');
                  setViewedTemplate(updated);
                  await onReload();
                }}
              >
                Add module
              </Button>
            </div>
          </div>
        )}
      </SideSheet>
    </div>
  );
}

export function ReportsTab({
  reports,
  lookups,
  selectedGroupSectionId,
  onSelectGroupSection,
  onPrint,
}: {
  reports: any;
  lookups: any;
  selectedGroupSectionId: string;
  onSelectGroupSection: (sectionId: string) => void;
  onPrint: (payload: Record<string, any>) => Promise<void>;
}) {
  const facRows = reports?.faculty_wise_report || [];
  const semRows = reports?.semester_wise_report || [];
  const cons = reports?.consolidated_group_report || { group: null, courses: [], students: [] };

  return (
    <div data-testid="ra-reports-panel" className="space-y-6">
      {/* 1. Faculty-wise Result Analysis Report */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#1E3A5F]">Faculty-wise result analysis report overview</h3>
          <Button variant="secondary" size="sm" onClick={() => onPrint({ print_type: 'faculty_report' })}>
            Print faculty report PDF
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#D5DBD7] text-xs">
            <thead className="bg-[#F4F6F3] text-left font-semibold text-[#5D676E]">
              <tr>
                <th className="px-3 py-2">Faculty</th>
                <th className="px-3 py-2">Department</th>
                <th className="px-3 py-2">Courses</th>
                <th className="px-3 py-2">Internal Exams</th>
                <th className="px-3 py-2">Evaluated</th>
                <th className="px-3 py-2">Pass %</th>
                <th className="px-3 py-2">Average Score %</th>
                <th className="px-3 py-2">Avg CO Attainment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {facRows.map((f: any) => (
                <tr key={f.employee_id}>
                  <td className="px-3 py-2 font-semibold">{f.faculty_name}</td>
                  <td className="px-3 py-2">{f.department_code}</td>
                  <td className="px-3 py-2">{f.offerings_count}</td>
                  <td className="px-3 py-2">{f.exams_count}</td>
                  <td className="px-3 py-2">{f.evaluated_attempts}</td>
                  <td className="px-3 py-2 font-semibold text-[#1F7A4D]">{f.pass_percentage}%</td>
                  <td className="px-3 py-2">{f.average_score_pct}%</td>
                  <td className="px-3 py-2 font-bold text-[#1E3A5F]">{f.avg_co_attainment}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Semester-wise Result Analysis Report */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#1E3A5F]">Semester-wise result analysis report overview</h3>
          <Button variant="secondary" size="sm" onClick={() => onPrint({ print_type: 'semester_report' })}>
            Print semester report PDF
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#D5DBD7] text-xs">
            <thead className="bg-[#F4F6F3] text-left font-semibold text-[#5D676E]">
              <tr>
                <th className="px-3 py-2">Semester / Term</th>
                <th className="px-3 py-2">Academic Year</th>
                <th className="px-3 py-2">Courses</th>
                <th className="px-3 py-2">Exams</th>
                <th className="px-3 py-2">Published Sheets</th>
                <th className="px-3 py-2">Pass %</th>
                <th className="px-3 py-2">Advanced (≥75%)</th>
                <th className="px-3 py-2">Slow (&lt;40%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {semRows.map((s: any) => (
                <tr key={s.term_id}>
                  <td className="px-3 py-2 font-semibold">{s.term_name}</td>
                  <td className="px-3 py-2">{s.academic_year_label}</td>
                  <td className="px-3 py-2">{s.courses_count}</td>
                  <td className="px-3 py-2">{s.exams_count}</td>
                  <td className="px-3 py-2">{s.published_sheets_count}</td>
                  <td className="px-3 py-2 font-semibold text-[#1F7A4D]">{s.pass_percentage}%</td>
                  <td className="px-3 py-2">{s.distinction_or_advanced_count}</td>
                  <td className="px-3 py-2">{s.slow_learner_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Consolidated Result Analysis Group-wise Report */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-[#1E3A5F]">Consolidated result analysis group-wise report</h3>
            <select
              aria-label="Select group for consolidated report"
              value={selectedGroupSectionId}
              onChange={(e) => onSelectGroupSection(e.target.value)}
              className="rounded border border-[#D5DBD7] px-2.5 py-1 text-xs"
            >
              {(lookups?.sections || []).map((sec: any) => (
                <option key={sec.id} value={sec.id}>
                  {sec.program_code} — {sec.term_name} ({sec.name})
                </option>
              ))}
            </select>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onPrint({ print_type: 'consolidated_group_report', section_id: selectedGroupSectionId })}
          >
            Print consolidated group report PDF
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#D5DBD7] text-xs">
            <thead className="bg-[#F4F6F3] text-left font-semibold text-[#5D676E]">
              <tr>
                <th className="px-3 py-2">Rank</th>
                <th className="px-3 py-2">Roll / ERP ID</th>
                <th className="px-3 py-2">Student</th>
                {(cons.courses || []).map((c: any) => (
                  <th key={c.offering_id} className="px-3 py-2">
                    {c.course_code}
                  </th>
                ))}
                <th className="px-3 py-2">Grand Total</th>
                <th className="px-3 py-2">Overall %</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {(cons.students || []).map((st: any) => (
                <tr key={st.student_id}>
                  <td className="px-3 py-2 font-bold text-[#1E3A5F]">#{st.rank}</td>
                  <td className="px-3 py-2 font-mono">
                    {st.roll_no} · {st.erp_id}
                  </td>
                  <td className="px-3 py-2 font-medium">{st.student_name}</td>
                  {(cons.courses || []).map((c: any) => (
                    <td key={c.offering_id} className="px-3 py-2">
                      {st.course_scores?.[c.offering_id]?.obtained ?? '-'} /{' '}
                      {st.course_scores?.[c.offering_id]?.max ?? '-'}
                    </td>
                  ))}
                  <td className="px-3 py-2 font-semibold">
                    {st.grand_obtained} / {st.grand_max}
                  </td>
                  <td className="px-3 py-2 font-bold">{st.overall_percentage}%</td>
                  <td className="px-3 py-2">
                    <Badge variant={st.result_status === 'PASS' ? 'success' : 'attention'}>
                      {st.result_status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
