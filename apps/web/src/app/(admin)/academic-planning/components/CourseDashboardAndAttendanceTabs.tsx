'use client';

import React, { useState } from 'react';
import { Button, Badge } from '@campus-erp/ui';

// ============================================================================
// TAB 2: COURSE DASHBOARD — UNITS, CO/CO-PO, LO, OBJECTIVES & SKILLS
// ============================================================================

export function CourseDashboardObeTab({
  offerings,
  courses,
  selectedOfferingId,
  onSelectOffering,
  dashboard,
  onUpdateCourseMeta,
  onAddUnit,
  onAddTopic,
  onCopySyllabus,
  onAddCo,
  onSaveCoPo,
  onPublishCoPo,
  onAddLo,
  onAddStatement,
  onCopyItems,
  onOpenImportSheet,
  onPrintReport,
}: {
  offerings: any[];
  courses: any[];
  selectedOfferingId: string;
  onSelectOffering: (id: string) => void;
  dashboard: any;
  onUpdateCourseMeta: (courseId: string, payload: any) => Promise<void>;
  onAddUnit: (payload: any) => Promise<void>;
  onAddTopic: (payload: any) => Promise<void>;
  onCopySyllabus: (targetCourseId: string, sourceCourseId: string, linkUnits: boolean) => Promise<void>;
  onAddCo: (payload: any) => Promise<void>;
  onSaveCoPo: (payload: any) => Promise<void>;
  onPublishCoPo: (courseId: string, publish: boolean) => Promise<void>;
  onAddLo: (payload: any) => Promise<void>;
  onAddStatement: (payload: any) => Promise<void>;
  onCopyItems: (targetCourseId: string, entity: string, sourceCourseId: string) => Promise<void>;
  onOpenImportSheet: (entity: string) => void;
  onPrintReport: (reportType: string, extra?: any) => void;
}) {
  const [subTab, setSubTab] = useState<'units' | 'co_po' | 'lo' | 'objectives_skills' | 'students'>('units');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [copySourceCourseId, setCopySourceCourseId] = useState('');

  // Quick forms
  const [editCode, setEditCode] = useState('');
  const [editCredits, setEditCredits] = useState('');

  const [unitTitle, setUnitTitle] = useState('');
  const [unitHours, setUnitHours] = useState('10');

  const [topicUnitId, setTopicUnitId] = useState('');
  const [topicTitle, setTopicTitle] = useState('');
  const [topicMethod, setTopicMethod] = useState('Interactive Lecture');
  const [topicBookRef, setTopicBookRef] = useState('');
  const [topicBeyond, setTopicBeyond] = useState(false);

  const [coCode, setCoCode] = useState('CO4');
  const [coStatement, setCoStatement] = useState('');
  const [coType, setCoType] = useState('Cognitive');

  const [mapCoId, setMapCoId] = useState('');
  const [mapPoId, setMapPoId] = useState('');
  const [mapStrength, setMapStrength] = useState('3');
  const [mapJustification, setMapJustification] = useState('');

  const [loCode, setLoCode] = useState('LO1.3');
  const [loStatement, setLoStatement] = useState('');
  const [showLoBloomCol, setShowLoBloomCol] = useState(true);

  const [stmtKind, setStmtKind] = useState<
    'course_objective' | 'learning_objective' | 'intellectual_skill' | 'motor_skill'
  >('course_objective');
  const [stmtCode, setStmtCode] = useState('OBJ-1');
  const [stmtText, setStmtText] = useState('');

  const off = dashboard?.offering;
  const courseId = off?.course_id || '';

  const filterActive = (items: any[]) =>
    (items || []).filter((it) =>
      activeFilter === 'all' ? true : activeFilter === 'active' ? it.is_active !== false : it.is_active === false
    );

  return (
    <div data-testid="ap-course-dashboard-panel" className="space-y-5">
      {/* Offering switcher & Course Code / Decimal Credits quick editor */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-[240px] flex-1">
            <label className="mb-1 block text-xs font-semibold text-[#5D676E]">
              Course Dashboard — Select Offering
            </label>
            <select
              aria-label="Select course offering for dashboard"
              value={selectedOfferingId}
              onChange={(e) => onSelectOffering(e.target.value)}
              className="w-full rounded-md border border-[#D5DBD7] bg-white px-3 py-2 text-sm text-[#22272B]"
            >
              {(offerings || []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.course_code} — {o.course_title} ({o.credits} Cr · {o.term_name}
                  {o.section_name ? ` · ${o.section_name}` : ''})
                </option>
              ))}
            </select>
          </div>

          {off && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onUpdateCourseMeta(off.course_id, {
                  code: editCode.trim() || off.course_code,
                  credits: editCredits.trim() || off.credits,
                });
                setEditCode('');
                setEditCredits('');
              }}
              className="flex flex-wrap items-end gap-2"
            >
              <div>
                <label className="mb-1 block text-[11px] text-[#5D676E]">Subject Code</label>
                <input
                  type="text"
                  placeholder={off.course_code}
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                  className="w-28 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#5D676E]">Decimal Credits</label>
                <input
                  type="number"
                  step="0.5"
                  placeholder={off.credits}
                  value={editCredits}
                  onChange={(e) => setEditCredits(e.target.value)}
                  className="w-24 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
                />
              </div>
              <Button type="submit" variant="secondary">
                Update code &amp; credits
              </Button>
            </form>
          )}
        </div>

        {/* Sub-navigation inside Course Dashboard */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#D5DBD7] pt-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['units', 'Units, Topics & Beyond Syllabus'],
                ['co_po', 'Course Outcomes & CO-PO Mapping'],
                ['lo', 'Unit / Learning Outcomes (LO)'],
                ['objectives_skills', 'Objectives & Intellectual / Motor Skills'],
                ['students', `Enrolled Students (${dashboard?.students?.length || 0})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setSubTab(k)}
                className={`rounded px-3 py-1.5 text-xs font-semibold ${
                  subTab === k ? 'bg-[#1E3A5F] text-white' : 'bg-[#F4F6F3] text-[#22272B] hover:bg-[#E6ECF3]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter active or inactive items"
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value as any)}
              className="rounded border border-[#D5DBD7] px-2.5 py-1 text-xs"
            >
              <option value="all">All (Active &amp; Inactive)</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>
          </div>
        </div>
      </section>

      {/* SUB-TAB 1: UNITS, TOPICS & CONTENT BEYOND SYLLABUS */}
      {subTab === 'units' && (
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
            <div>
              <h3 className="text-base font-semibold text-[#22272B]">
                Course Syllabus Units, Topics, Subtopics &amp; Content Beyond Syllabus
              </h3>
              <p className="text-xs text-[#5D676E]">
                Syllabus Edit Access:{' '}
                <strong>{off?.syllabus_edit_open !== false ? 'Open' : 'Locked (Admin Only)'}</strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={copySourceCourseId}
                onChange={(e) => setCopySourceCourseId(e.target.value)}
                className="rounded border border-[#D5DBD7] px-2.5 py-1 text-xs"
              >
                <option value="">Copy/Link from course...</option>
                {(courses || [])
                  .filter((c) => c.id !== courseId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.title}
                    </option>
                  ))}
              </select>
              {copySourceCourseId && (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => onCopySyllabus(courseId, copySourceCourseId, false)}
                  >
                    Get syllabus
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => onCopySyllabus(courseId, copySourceCourseId, true)}
                  >
                    Link syllabus
                  </Button>
                </>
              )}
              <Button variant="secondary" onClick={() => onOpenImportSheet('syllabus')}>
                Import syllabus (V3)
              </Button>
              <Button
                variant="secondary"
                onClick={() => onPrintReport('syllabus_dossier', { course_id: courseId })}
              >
                Print syllabus
              </Button>
            </div>
          </div>

          {/* Add Unit & Add Topic forms */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!courseId || !unitTitle.trim()) return;
                await onAddUnit({ course_id: courseId, title: unitTitle.trim(), planned_hours: unitHours });
                setUnitTitle('');
              }}
              className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 space-y-2"
            >
              <div className="text-xs font-semibold text-[#22272B]">Add Syllabus Unit</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={unitTitle}
                  onChange={(e) => setUnitTitle(e.target.value)}
                  placeholder="Unit title..."
                  className="flex-1 rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  step="0.5"
                  value={unitHours}
                  onChange={(e) => setUnitHours(e.target.value)}
                  className="w-20 rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                />
                <Button type="submit" variant="primary">
                  Add unit
                </Button>
              </div>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const targetUid = topicUnitId || dashboard?.units?.[0]?.id;
                if (!targetUid || !topicTitle.trim()) return;
                await onAddTopic({
                  unit_id: targetUid,
                  title: topicTitle.trim(),
                  teaching_method: topicMethod || null,
                  book_reference: topicBookRef || null,
                  is_beyond_syllabus: topicBeyond,
                });
                setTopicTitle('');
                setTopicBookRef('');
                setTopicBeyond(false);
              }}
              className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 space-y-2"
            >
              <div className="text-xs font-semibold text-[#22272B]">
                Add Topic / Content Beyond Syllabus (with Pedagogy &amp; Book Reference)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={topicUnitId || dashboard?.units?.[0]?.id || ''}
                  onChange={(e) => setTopicUnitId(e.target.value)}
                  className="rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                >
                  {(dashboard?.units || []).map((u: any) => (
                    <option key={u.id} value={u.id}>
                      Unit {u.seq}: {u.title}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={topicTitle}
                  onChange={(e) => setTopicTitle(e.target.value)}
                  placeholder="Topic title..."
                  className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={topicMethod}
                  onChange={(e) => setTopicMethod(e.target.value)}
                  placeholder="Teaching methodology..."
                  className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={topicBookRef}
                  onChange={(e) => setTopicBookRef(e.target.value)}
                  placeholder="Book / textbook reference..."
                  className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-1.5 text-xs text-[#22272B]">
                  <input
                    type="checkbox"
                    checked={topicBeyond}
                    onChange={(e) => setTopicBeyond(e.target.checked)}
                  />
                  Content Beyond Syllabus (curriculum gap topic)
                </label>
                <Button type="submit" variant="primary">
                  Add topic
                </Button>
              </div>
            </form>
          </div>

          {/* Units & Topics Tree */}
          <div className="space-y-3">
            {filterActive(dashboard?.units || []).map((u: any) => (
              <div key={u.id} className="rounded-md border border-[#D5DBD7] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-sm text-[#22272B]">
                    Unit {u.seq}: {u.title}{' '}
                    <span className="text-xs font-normal text-[#5D676E]">({u.planned_hours || '0'} hrs)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {u.linked_from_unit_id && <Badge variant="info">Linked Unit</Badge>}
                    <Badge variant={u.is_active !== false ? 'success' : 'neutral'}>
                      {u.is_active !== false ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                </div>
                <div className="mt-2 divide-y divide-[#D5DBD7]/60">
                  {filterActive(u.topics || []).map((t: any) => (
                    <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                      <div>
                        <span className="font-medium text-[#22272B]">
                          {t.parent_topic_id ? '↳ ' : ''}
                          {t.seq}. {t.title}
                        </span>
                        {t.teaching_method && (
                          <span className="ml-2 text-[#5D676E]">· Pedagogy: {t.teaching_method}</span>
                        )}
                        {t.book_reference && (
                          <span className="ml-2 text-[#1E3A5F]">· Ref: {t.book_reference}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {t.is_beyond_syllabus && <Badge variant="attention">Content Beyond Syllabus</Badge>}
                        <Badge variant={t.is_covered ? 'success' : 'neutral'}>
                          {t.is_covered ? 'Covered' : 'Pending'}
                        </Badge>
                        <span className="text-[11px] text-[#5D676E]">
                          {t.linked_sessions_count || 0} session(s)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SUB-TAB 2: COURSE OUTCOMES & CO-PO MAPPING */}
      {subTab === 'co_po' && (
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
            <div>
              <h3 className="text-base font-semibold text-[#22272B]">
                Course Outcomes (CO) &amp; CO-PO Correlation Matrix
              </h3>
              <p className="text-xs text-[#5D676E]">
                Average Course Outcome Correlation: <strong>{dashboard?.co_po_average_strength || '0.00'} / 3.00</strong>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => onOpenImportSheet('co_po_map')}>
                Import CO-PO CSV
              </Button>
              <Button
                variant="secondary"
                onClick={() => onPrintReport('co_po_mapping', { course_id: courseId })}
              >
                Print CO-PO PDF
              </Button>
              <Button variant="primary" onClick={() => onPublishCoPo(courseId, true)}>
                Publish CO-PO mapping
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!courseId || !coStatement.trim()) return;
                await onAddCo({
                  course_id: courseId,
                  code: coCode,
                  statement: coStatement.trim(),
                  outcome_type: coType,
                });
                setCoStatement('');
              }}
              className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 space-y-2"
            >
              <div className="text-xs font-semibold text-[#22272B]">Add Course Outcome (CO)</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={coCode}
                  onChange={(e) => setCoCode(e.target.value)}
                  className="w-20 rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={coType}
                  onChange={(e) => setCoType(e.target.value)}
                  placeholder="Outcome Type"
                  className="w-28 rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                />
                <input
                  type="text"
                  required
                  value={coStatement}
                  onChange={(e) => setCoStatement(e.target.value)}
                  placeholder="CO statement..."
                  className="flex-1 rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
                />
                <Button type="submit" variant="primary">
                  Add CO
                </Button>
              </div>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const cid = mapCoId || dashboard?.course_outcomes?.[0]?.id;
                const pid = mapPoId || dashboard?.program_outcomes?.[0]?.id;
                if (!cid || !pid) return;
                await onSaveCoPo({
                  co_id: cid,
                  po_id: pid,
                  strength: Number(mapStrength),
                  justification: mapJustification,
                });
                setMapJustification('');
              }}
              className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 space-y-2"
            >
              <div className="text-xs font-semibold text-[#22272B]">Map CO to PO with Strength (1–3) &amp; Justification</div>
              <div className="flex flex-wrap gap-2">
                <select
                  value={mapCoId || dashboard?.course_outcomes?.[0]?.id || ''}
                  onChange={(e) => setMapCoId(e.target.value)}
                  className="rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                >
                  {(dashboard?.course_outcomes || []).map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.code}
                    </option>
                  ))}
                </select>
                <select
                  value={mapPoId || dashboard?.program_outcomes?.[0]?.id || ''}
                  onChange={(e) => setMapPoId(e.target.value)}
                  className="rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                >
                  {(dashboard?.program_outcomes || []).map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {p.code}
                    </option>
                  ))}
                </select>
                <select
                  value={mapStrength}
                  onChange={(e) => setMapStrength(e.target.value)}
                  className="rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                >
                  <option value="1">1 (Low)</option>
                  <option value="2">2 (Medium)</option>
                  <option value="3">3 (High)</option>
                </select>
                <input
                  type="text"
                  value={mapJustification}
                  onChange={(e) => setMapJustification(e.target.value)}
                  placeholder="Justification..."
                  className="flex-1 rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
                />
                <Button type="submit" variant="primary">
                  Save map
                </Button>
              </div>
            </form>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
              <thead>
                <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                  <th className="px-3 py-2">CO Code</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Statement</th>
                  <th className="px-3 py-2">Target %</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {filterActive(dashboard?.course_outcomes || []).map((co: any) => (
                  <tr key={co.id}>
                    <td className="px-3 py-2 font-semibold text-[#1E3A5F]">{co.code}</td>
                    <td className="px-3 py-2 text-xs text-[#5D676E]">{co.outcome_type || 'Cognitive'}</td>
                    <td className="px-3 py-2">{co.statement}</td>
                    <td className="px-3 py-2">{co.target_pct}%</td>
                    <td className="px-3 py-2">
                      <Badge variant={co.is_active !== false ? 'success' : 'neutral'}>
                        {co.is_active !== false ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SUB-TAB 3: LEARNING OUTCOMES (LO) */}
      {subTab === 'lo' && (
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
            <h3 className="text-base font-semibold text-[#22272B]">Unit / Learning Outcomes (LO)</h3>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1 text-xs text-[#5D676E]">
                <input
                  type="checkbox"
                  checked={showLoBloomCol}
                  onChange={(e) => setShowLoBloomCol(e.target.checked)}
                />
                Show Bloom Column
              </label>
              <Button variant="secondary" onClick={() => onOpenImportSheet('learning_outcomes')}>
                Import LO CSV
              </Button>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!courseId || !loStatement.trim()) return;
              await onAddLo({
                course_id: courseId,
                unit_id: dashboard?.units?.[0]?.id || null,
                code: loCode,
                statement: loStatement.trim(),
                bloom_level: 'Apply (L3)',
              });
              setLoStatement('');
            }}
            className="flex flex-wrap gap-2"
          >
            <input
              type="text"
              required
              value={loCode}
              onChange={(e) => setLoCode(e.target.value)}
              className="w-24 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              required
              value={loStatement}
              onChange={(e) => setLoStatement(e.target.value)}
              placeholder="Unit / learning outcome statement..."
              className="flex-1 rounded border border-[#D5DBD7] px-3 py-1.5 text-xs"
            />
            <Button type="submit" variant="primary">
              Add learning outcome
            </Button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
              <thead>
                <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                  <th className="px-3 py-2">LO Code</th>
                  <th className="px-3 py-2">Statement</th>
                  <th className="px-3 py-2">Unit / CO</th>
                  {showLoBloomCol && <th className="px-3 py-2">Bloom Level</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {filterActive(dashboard?.learning_outcomes || []).map((lo: any) => (
                  <tr key={lo.id}>
                    <td className="px-3 py-2 font-semibold">{lo.code}</td>
                    <td className="px-3 py-2">{lo.statement}</td>
                    <td className="px-3 py-2 text-xs text-[#5D676E]">
                      {lo.unit_title || 'General'} {lo.co_code ? `· ${lo.co_code}` : ''}
                    </td>
                    {showLoBloomCol && <td className="px-3 py-2 text-xs">{lo.bloom_level || '—'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SUB-TAB 4: COURSE OBJECTIVES, LEARNING OBJECTIVES, INTELLECTUAL & MOTOR SKILLS */}
      {subTab === 'objectives_skills' && (
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
            <h3 className="text-base font-semibold text-[#22272B]">
              Course Objectives, Learning Objectives, Intellectual Skills &amp; Motor Skills (`course_statement`)
            </h3>
            <div className="flex flex-wrap gap-2">
              {copySourceCourseId && (
                <Button
                  variant="secondary"
                  onClick={() => onCopyItems(courseId, stmtKind, copySourceCourseId)}
                >
                  Copy {stmtKind.replace('_', ' ')} from selected course
                </Button>
              )}
              <Button variant="secondary" onClick={() => onOpenImportSheet('course_statements')}>
                Import objectives/skills CSV
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  onPrintReport('course_statements', { course_id: courseId, statement_kind: stmtKind })
                }
              >
                Print PDF
              </Button>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!courseId || !stmtText.trim()) return;
              await onAddStatement({
                course_id: courseId,
                kind: stmtKind,
                code: stmtCode,
                statement: stmtText.trim(),
              });
              setStmtText('');
            }}
            className="flex flex-wrap gap-2"
          >
            <select
              value={stmtKind}
              onChange={(e) => setStmtKind(e.target.value as any)}
              className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
            >
              <option value="course_objective">Course Objective</option>
              <option value="learning_objective">Learning Objective</option>
              <option value="intellectual_skill">Intellectual Skill</option>
              <option value="motor_skill">Motor Skill</option>
            </select>
            <input
              type="text"
              value={stmtCode}
              onChange={(e) => setStmtCode(e.target.value)}
              placeholder="Code"
              className="w-24 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              required
              value={stmtText}
              onChange={(e) => setStmtText(e.target.value)}
              placeholder="Enter objective or skill statement..."
              className="flex-1 rounded border border-[#D5DBD7] px-3 py-1.5 text-xs"
            />
            <Button type="submit" variant="primary">
              Add entry
            </Button>
          </form>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              ['Course Objectives', dashboard?.course_objectives || []],
              ['Learning Objectives', dashboard?.learning_objectives || []],
              ['Intellectual Skills', dashboard?.intellectual_skills || []],
              ['Motor Skills', dashboard?.motor_skills || []],
            ].map(([title, list]: any) => (
              <div key={title} className="rounded border border-[#D5DBD7] p-3">
                <div className="text-xs font-semibold uppercase text-[#5D676E]">
                  {title} ({filterActive(list).length})
                </div>
                <ul className="mt-2 space-y-1.5 text-xs">
                  {filterActive(list).length === 0 ? (
                    <li className="text-[#5D676E]">No entries added yet.</li>
                  ) : (
                    filterActive(list).map((item: any) => (
                      <li key={item.id} className="flex justify-between gap-2">
                        <span>
                          <strong>{item.code || '•'}:</strong> {item.statement}
                        </span>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SUB-TAB 5: ENROLLED STUDENTS */}
      {subTab === 'students' && (
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
          <h3 className="text-base font-semibold text-[#22272B]">
            Course Enrolled Students (Structured Name, Roll No., ERP ID &amp; PRN)
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
              <thead>
                <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                  <th className="px-3 py-2">Roll No.</th>
                  <th className="px-3 py-2">Structured Student Name</th>
                  <th className="px-3 py-2">Admission / ERP / PRN</th>
                  <th className="px-3 py-2 text-center">Present</th>
                  <th className="px-3 py-2 text-center">Approved Leave (L)</th>
                  <th className="px-3 py-2 text-center">Absent</th>
                  <th className="px-3 py-2 text-right">Attendance %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(dashboard?.students || []).map((st: any) => (
                  <tr key={st.student_id}>
                    <td className="px-3 py-2 font-medium">{st.roll_no || '—'}</td>
                    <td className="px-3 py-2 font-semibold text-[#22272B]">{st.structured_name}</td>
                    <td className="px-3 py-2 text-xs text-[#5D676E]">
                      {st.admission_no} {st.erp_id ? `· ERP: ${st.erp_id}` : ''} {st.prn ? `· PRN: ${st.prn}` : ''}
                    </td>
                    <td className="px-3 py-2 text-center text-[#1F7A4D] font-semibold">{st.present_count}</td>
                    <td className="px-3 py-2 text-center text-[#1E3A5F] font-semibold">
                      {st.approved_leave_count}
                    </td>
                    <td className="px-3 py-2 text-center text-[#B42318] font-semibold">{st.absent_count}</td>
                    <td className="px-3 py-2 text-right font-bold">{st.attendance_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

// ============================================================================
// TAB 3: SESSIONS, VIRTUAL CLASSROOM, ATTENDANCE (A/P & 0/1) & TRANSFERS
// ============================================================================

export function SessionsAttendanceAndTransfersTab({
  sessions,
  attendanceMatrix,
  transfers,
  employees,
  onOpenNewSessionSheet,
  onMarkCommaSeparatedAbsent,
  onLinkVirtualClassroom,
  onCreatePoll,
  onCreateTransfer,
  onRespondTransfer,
}: {
  sessions: any[];
  attendanceMatrix: any;
  transfers: any[];
  employees: any[];
  onOpenNewSessionSheet: (preset?: string) => void;
  onMarkCommaSeparatedAbsent: (sessionId: string, csvIds: string, markComplete: boolean) => Promise<void>;
  onLinkVirtualClassroom: (sessionId: string, provider: 'google_meet' | 'zoom') => Promise<void>;
  onCreatePoll: (sessionId: string, question: string) => Promise<void>;
  onCreateTransfer: (sessionId: string, toEmpIds: string[], reason: string) => Promise<void>;
  onRespondTransfer: (id: string, action: 'accept' | 'decline' | 'cancel') => Promise<void>;
}) {
  const [matrixMode, setMatrixMode] = useState<'ap' | 'binary'>('ap');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [absentCsvInput, setAbsentCsvInput] = useState('');
  const [completeOnSave, setCompleteOnSave] = useState(true);
  const [pollQuestion, setPollQuestion] = useState('');

  const [trSessionId, setTrSessionId] = useState('');
  const [trTargetEmpId, setTrTargetEmpId] = useState('');
  const [trReason, setTrReason] = useState('');

  const activeSessId = selectedSessionId || sessions?.[0]?.id || '';

  return (
    <div data-testid="ap-sessions-attendance-panel" className="space-y-6">
      {/* 1. Session List & Virtual Classroom / Recess / Polls */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Session Register, Virtual Classrooms (Google Meet / Zoom) &amp; Live Polls
            </h2>
            <p className="text-xs text-[#5D676E]">
              Includes Session Owner tracking, Tutorial/Revision/Recess scheduling, and completion indicators.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => onOpenNewSessionSheet('tutorial')}>
              + Tutorial
            </Button>
            <Button variant="secondary" onClick={() => onOpenNewSessionSheet('revision')}>
              + Revision
            </Button>
            <Button variant="secondary" onClick={() => onOpenNewSessionSheet('recess')}>
              + Add recess
            </Button>
            <Button variant="primary" onClick={() => onOpenNewSessionSheet('lecture')}>
              + Add session
            </Button>
          </div>
        </div>

        {/* Quick Bulk Absent Marking via Comma-Separated Student IDs + Live Poll */}
        {activeSessId && (
          <div className="mt-4 grid grid-cols-1 gap-4 rounded-md border border-[#D5DBD7] bg-[#F4F6F3] p-3.5 lg:grid-cols-2">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onMarkCommaSeparatedAbsent(activeSessId, absentCsvInput, completeOnSave);
                setAbsentCsvInput('');
              }}
              className="space-y-2"
            >
              <div className="text-xs font-semibold text-[#22272B]">
                Bulk Absent Marking via Comma-Separated Roll Nos / Student IDs (Enforces Edit Window Rule)
              </div>
              <div className="flex flex-wrap gap-2">
                <select
                  value={activeSessId}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                  className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
                >
                  {(sessions || []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.held_on_ddmmyyyy} · {s.course_code} ({s.session_type})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={absentCsvInput}
                  onChange={(e) => setAbsentCsvInput(e.target.value)}
                  placeholder="e.g. CSE-04, CSE-09 (leave empty for all Present)"
                  className="flex-1 rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
                />
                <Button type="submit" variant="primary">
                  Save attendance
                </Button>
              </div>
              <label className="flex items-center gap-1.5 text-[11px] text-[#5D676E]">
                <input
                  type="checkbox"
                  checked={completeOnSave}
                  onChange={(e) => setCompleteOnSave(e.target.checked)}
                />
                Also mark session as completed
              </label>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!pollQuestion.trim()) return;
                await onCreatePoll(activeSessId, pollQuestion.trim());
                setPollQuestion('');
              }}
              className="space-y-2"
            >
              <div className="text-xs font-semibold text-[#22272B]">
                Integrated Student Poll &amp; Direct Session Feedback
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  placeholder="Ask live concept check question..."
                  className="flex-1 rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
                />
                <Button type="submit" variant="secondary">
                  Launch poll
                </Button>
              </div>
            </form>
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
            <thead>
              <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                <th className="px-3 py-2">Date (DD/MM/YYYY)</th>
                <th className="px-3 py-2">Course</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Session Owner</th>
                <th className="px-3 py-2">Topics Covered</th>
                <th className="px-3 py-2">Virtual Classroom</th>
                <th className="px-3 py-2">Completion Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {(sessions || []).map((s) => (
                <tr key={s.id} className="hover:bg-[#F4F6F3]/60">
                  <td className="px-3 py-2 font-medium">
                    <div>{s.held_on_ddmmyyyy}</div>
                    <div className="text-xs text-[#5D676E]">
                      {s.starts_at && s.ends_at ? `${s.starts_at}–${s.ends_at}` : ''}
                    </div>
                  </td>
                  <td className="px-3 py-2 font-medium">{s.course_code}</td>
                  <td className="px-3 py-2 capitalize">{s.session_type}</td>
                  <td className="px-3 py-2 text-[#1E3A5F] font-medium">{s.session_owner_name}</td>
                  <td className="px-3 py-2 text-xs text-[#5D676E]">
                    {(s.topics || []).map((t: any) => t.title).join(', ') || '—'}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => onLinkVirtualClassroom(s.id, 'google_meet')}
                        className="rounded bg-[#E6ECF3] px-2 py-0.5 text-[11px] font-medium text-[#1E3A5F]"
                      >
                        {s.virtual_provider === 'google_meet' ? 'Meet Linked' : 'Link Meet'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onLinkVirtualClassroom(s.id, 'zoom')}
                        className="rounded bg-[#F4F6F3] px-2 py-0.5 text-[11px] font-medium text-[#22272B]"
                      >
                        {s.virtual_provider === 'zoom' ? 'Zoom Linked' : 'Link Zoom'}
                      </button>
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant={s.status === 'completed' ? 'success' : 'info'}>
                      {s.completion_indicator || s.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Course Attendance Matrix: A/P vs 0/1 & Leave Impact on Completed Sessions */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Course Attendance Matrix ({matrixMode === 'ap' ? 'A / P / L Format' : '0 / 1 Binary Format'})
            </h2>
            <p className="text-xs text-[#5D676E]">{attendanceMatrix?.configuration_remarks}</p>
          </div>
          <div className="inline-flex rounded-md border border-[#D5DBD7] bg-[#F4F6F3] p-0.5">
            <button
              type="button"
              onClick={() => setMatrixMode('ap')}
              className={`rounded px-3 py-1 text-xs font-semibold ${
                matrixMode === 'ap' ? 'bg-[#1E3A5F] text-white' : 'text-[#22272B]'
              }`}
            >
              Attendance Report (A/P)
            </button>
            <button
              type="button"
              onClick={() => setMatrixMode('binary')}
              className={`rounded px-3 py-1 text-xs font-semibold ${
                matrixMode === 'binary' ? 'bg-[#1E3A5F] text-white' : 'text-[#22272B]'
              }`}
            >
              Attendance Report (0/1)
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
            <thead>
              <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                <th className="px-3 py-2">Roll / ERP ID</th>
                <th className="px-3 py-2">Structured Name</th>
                {(attendanceMatrix?.sessions || []).slice(0, 8).map((sess: any) => (
                  <th key={sess.id} className="px-2 py-2 text-center">
                    {sess.held_on_ddmmyyyy?.slice(0, 5)}
                  </th>
                ))}
                <th className="px-3 py-2 text-center">P / L / A</th>
                <th className="px-3 py-2 text-right">Completed % (+Leave Impact)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {(attendanceMatrix?.students || []).map((st: any) => (
                <tr key={st.student_id}>
                  <td className="px-3 py-2 text-xs">
                    <div className="font-semibold text-[#22272B]">{st.roll_no || st.admission_no}</div>
                    {st.erp_id && <div className="text-[#5D676E]">{st.erp_id}</div>}
                  </td>
                  <td className="px-3 py-2 font-medium text-[#22272B]">{st.structured_name}</td>
                  {(st.cells || []).slice(0, 8).map((cell: any) => (
                    <td key={cell.session_id} className="px-2 py-2 text-center font-mono text-xs">
                      {matrixMode === 'ap' ? (
                        <span
                          className={
                            cell.ap_value === 'P'
                              ? 'font-bold text-[#1F7A4D]'
                              : cell.ap_value === 'L'
                              ? 'font-bold text-[#1E3A5F]'
                              : cell.ap_value === 'A'
                              ? 'font-bold text-[#B42318]'
                              : 'text-[#5D676E]'
                          }
                        >
                          {cell.ap_value}
                        </span>
                      ) : cell.binary_value === null ? (
                        '-'
                      ) : (
                        cell.binary_value
                      )}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-center text-xs">
                    <span className="text-[#1F7A4D] font-semibold">{st.present_count}P</span> ·{' '}
                    <span className="text-[#1E3A5F] font-semibold">{st.leave_count}L</span> ·{' '}
                    <span className="text-[#B42318] font-semibold">{st.absent_count}A</span>
                  </td>
                  <td className="px-3 py-2 text-right font-semibold">
                    {st.completed_sessions_pct}%{' '}
                    <span className="text-xs font-normal text-[#1E3A5F]">
                      (+{st.leave_impact_pct}% leave)
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Session Transfer Requests (Moves owner_employee_id on Accept!) */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-[#22272B]">
          Session Transfer Requests — Sent &amp; Received (Accepting Moves `owner_employee_id`)
        </h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const sid = trSessionId || sessions?.[0]?.id;
            const tid = trTargetEmpId || employees?.[1]?.id || employees?.[0]?.id;
            if (!sid || !tid) return;
            await onCreateTransfer(sid, [tid], trReason || 'Elective / Academic duty transfer');
            setTrReason('');
          }}
          className="mt-3 flex flex-wrap gap-2"
        >
          <select
            value={trSessionId || sessions?.[0]?.id || ''}
            onChange={(e) => setTrSessionId(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
          >
            {(sessions || []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.held_on_ddmmyyyy} · {s.course_code} (Owner: {s.session_owner_name})
              </option>
            ))}
          </select>
          <select
            value={trTargetEmpId || employees?.[1]?.id || ''}
            onChange={(e) => setTrTargetEmpId(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
          >
            {(employees || []).map((emp) => (
              <option key={emp.id} value={emp.id}>
                To: {emp.employee_code} — {emp.full_name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={trReason}
            onChange={(e) => setTrReason(e.target.value)}
            placeholder="Transfer reason..."
            className="flex-1 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
          />
          <Button type="submit" variant="primary">
            Transfer session
          </Button>
        </form>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
            <thead>
              <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Course</th>
                <th className="px-3 py-2">From Faculty</th>
                <th className="px-3 py-2">To Faculty</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {(transfers || []).map((tr) => (
                <tr key={tr.id}>
                  <td className="px-3 py-2">{tr.held_on_ddmmyyyy}</td>
                  <td className="px-3 py-2 font-medium">{tr.course_code}</td>
                  <td className="px-3 py-2">{tr.from_faculty_name}</td>
                  <td className="px-3 py-2 font-semibold text-[#1E3A5F]">{tr.to_faculty_name}</td>
                  <td className="px-3 py-2">
                    <Badge
                      variant={
                        tr.status === 'accepted'
                          ? 'success'
                          : tr.status === 'declined'
                          ? 'danger'
                          : 'attention'
                      }
                    >
                      {tr.status}
                    </Badge>
                  </td>
                  <td className="px-3 py-2 text-right">
                    {tr.status === 'pending' && (
                      <div className="inline-flex gap-1.5">
                        <Button variant="primary" onClick={() => onRespondTransfer(tr.id, 'accept')}>
                          Accept
                        </Button>
                        <Button variant="secondary" onClick={() => onRespondTransfer(tr.id, 'decline')}>
                          Decline
                        </Button>
                        <Button variant="quiet" onClick={() => onRespondTransfer(tr.id, 'cancel')}>
                          Cancel
                        </Button>
                      </div>
                    )}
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
