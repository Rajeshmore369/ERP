'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';
import {
  CourseSessionsAndTeachingHoursTab,
  SessionRulesAndMethodologiesTab,
  SessionRequestsAndAttendanceTab,
} from './components/RulesRequestsAndReportsTabs';

type TimetableTab =
  | 'manage_sessions'
  | 'courses_and_hours'
  | 'session_rules'
  | 'requests_and_attendance';

export default function TimetableAdminPage() {
  const [activeTab, setActiveTab] = useState<TimetableTab>('manage_sessions');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Core state
  const [overview, setOverview] = useState<any>(null);
  const [calendarData, setCalendarData] = useState<any>(null);
  const [slots, setSlots] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [courseSummaries, setCourseSummaries] = useState<any[]>([]);
  const [teachingHoursReport, setTeachingHoursReport] = useState<any>(null);
  const [rulesCatalog, setRulesCatalog] = useState<any[]>([]);
  const [sessionRequests, setSessionRequests] = useState<any[]>([]);
  const [transferRequests, setTransferRequests] = useState<any[]>([]);
  const [enhancedAttendance, setEnhancedAttendance] = useState<any>(null);

  // Filters & Calendar controls
  const [deptFilter, setDeptFilter] = useState('all');
  const [termFilter, setTermFilter] = useState('all');
  const [offeringFilter, setOfferingFilter] = useState('all');
  const [sessionTypeFilter, setSessionTypeFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [calendarView, setCalendarView] = useState<'month' | 'week' | 'day'>('week');
  const [anchorDate, setAnchorDate] = useState<string>('');
  const [selectedCourseOfferingId, setSelectedCourseOfferingId] = useState<string>('');
  const [selectedRuleProgramId, setSelectedRuleProgramId] = useState<string>('institution');

  // Column chooser for sessions list
  const [showRoomCol, setShowRoomCol] = useState(true);
  const [showMethodCol, setShowMethodCol] = useState(true);
  const [showV3Cols, setShowV3Cols] = useState(true);

  // Side Sheet 1: Add / Edit Subject-wise Session / Tutorial / Revision
  const [showSessionSheet, setShowSessionSheet] = useState(false);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [sessOfferingId, setSessOfferingId] = useState('');
  const [sessEmployeeId, setSessEmployeeId] = useState('');
  const [sessType, setSessType] = useState<'lecture' | 'tutorial' | 'revision' | 'practical' | 'extra'>('lecture');
  const [sessHeldOn, setSessHeldOn] = useState('2026-08-17');
  const [sessStartsAt, setSessStartsAt] = useState('09:00');
  const [sessEndsAt, setSessEndsAt] = useState('10:00');
  const [sessRoom, setSessRoom] = useState('LH-101');
  const [sessMethod, setSessMethod] = useState('Interactive Lecture & Chalk-and-Talk');
  const [sessBatchId, setSessBatchId] = useState('');
  const [sessOnlineLink, setSessOnlineLink] = useState('');
  const [sessRemarks, setSessRemarks] = useState('');

  // Side Sheet 2: Add Weekly Timetable Slot & Generate Term Sessions
  const [showSlotSheet, setShowSlotSheet] = useState(false);
  const [slotOfferingId, setSlotOfferingId] = useState('');
  const [slotWeekday, setSlotWeekday] = useState('1');
  const [slotStartsAt, setSlotStartsAt] = useState('09:00');
  const [slotEndsAt, setSlotEndsAt] = useState('10:00');
  const [slotRoom, setSlotRoom] = useState('LH-101');
  const [slotEmployeeId, setSlotEmployeeId] = useState('');

  const [showGenerateSheet, setShowGenerateSheet] = useState(false);
  const [genOfferingId, setGenOfferingId] = useState('');
  const [genFromDate, setGenFromDate] = useState('2026-08-01');
  const [genToDate, setGenToDate] = useState('2026-08-31');

  // Side Sheet 3: V3 Faculty Topic Selection for Admin-Created Sessions
  const [showTopicsSheet, setShowTopicsSheet] = useState(false);
  const [topicsSession, setTopicsSession] = useState<any>(null);
  const [availableUnits, setAvailableUnits] = useState<any[]>([]);
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [markTopicsCovered, setMarkTopicsCovered] = useState(true);

  // Side Sheet 4: V3 Study Material Attachment in Assigned Courses
  const [showMaterialsSheet, setShowMaterialsSheet] = useState(false);
  const [materialsSession, setMaterialsSession] = useState<any>(null);
  const [sessionMaterialsList, setSessionMaterialsList] = useState<any[]>([]);
  const [matTitle, setMatTitle] = useState('');
  const [matFileName, setMatFileName] = useState('');
  const [matUrl, setMatUrl] = useState('');

  // Side Sheet 5: Session Import Feature (Alternative to Predefined Period Timings)
  const [showImportSheet, setShowImportSheet] = useState(false);
  const [importCsvText, setImportCsvText] = useState('');
  const [importMode, setImportMode] = useState<'insert' | 'upsert'>('insert');
  const [importResult, setImportResult] = useState<any>(null);

  // Side Sheet 6: Raise Session Request / Faculty Transfer Request
  const [showRequestSheet, setShowRequestSheet] = useState(false);
  const [reqOfferingId, setReqOfferingId] = useState('');
  const [reqKind, setReqKind] = useState('revision_session');
  const [reqHeldOn, setReqHeldOn] = useState('2026-08-25');
  const [reqStartsAt, setReqStartsAt] = useState('15:00');
  const [reqEndsAt, setReqEndsAt] = useState('16:00');
  const [reqRoom, setReqRoom] = useState('LH-103');
  const [reqReason, setReqReason] = useState('');

  const [showTransferSheet, setShowTransferSheet] = useState(false);
  const [trSessionId, setTrSessionId] = useState('');
  const [trToEmployeeId, setTrToEmployeeId] = useState('');
  const [trReason, setTrReason] = useState('');

  // Side Sheet 7: Editable Print Template (document_template)
  const [showTemplateSheet, setShowTemplateSheet] = useState(false);
  const [tmplId, setTmplId] = useState('');
  const [tmplName, setTmplName] = useState('');
  const [tmplOrientation, setTmplOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [tmplBodyHtml, setTmplBodyHtml] = useState('');

  // Destructive Confirmation Dialog
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'slot' | 'session';
    id: string;
    label: string;
  } | null>(null);

  const fetchJson = async (url: string) => {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || body.message || `HTTP ${res.status}`);
    }
    return res.json();
  };

  const apiAction = async (url: string, method: string, body?: any, okMsg?: string) => {
    try {
      setError(null);
      setSuccessMsg(null);
      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.detail || json.message || `Action failed (${res.status})`);
      }
      if (okMsg) setSuccessMsg(okMsg);
      return json;
    } catch (err: any) {
      setError(err.message || 'Operation failed');
      throw err;
    }
  };

  const buildFilterQs = useCallback(() => {
    const p = new URLSearchParams();
    if (deptFilter !== 'all') p.set('department_id', deptFilter);
    if (termFilter !== 'all') p.set('term_id', termFilter);
    if (offeringFilter !== 'all') p.set('offering_id', offeringFilter);
    if (sessionTypeFilter !== 'all') p.set('session_type', sessionTypeFilter);
    if (searchQuery.trim()) p.set('search', searchQuery.trim());
    return p.toString();
  }, [deptFilter, termFilter, offeringFilter, sessionTypeFilter, searchQuery]);

  const loadWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const baseQs = buildFilterQs();
      const calParams = new URLSearchParams(baseQs);
      calParams.set('view', calendarView);
      if (anchorDate) calParams.set('anchor_date', anchorDate);

      const ruleQs =
        selectedRuleProgramId && selectedRuleProgramId !== 'institution'
          ? `?program_id=${encodeURIComponent(selectedRuleProgramId)}`
          : '';

      const [ov, cal, slotRes, sessRes, courseSumRes, teachHrs, rulesRes, reqRes, trRes, attRes] =
        await Promise.all([
          fetchJson(`/api/v1/timetable/overview${baseQs ? `?${baseQs}` : ''}`),
          fetchJson(`/api/v1/timetable/calendar?${calParams.toString()}`),
          fetchJson(`/api/v1/timetable/slots${baseQs ? `?${baseQs}` : ''}`),
          fetchJson(`/api/v1/timetable/sessions${baseQs ? `?${baseQs}` : ''}`),
          fetchJson(`/api/v1/timetable/courses/sessions-summary${baseQs ? `?${baseQs}` : ''}`),
          fetchJson(`/api/v1/timetable/reports/faculty-teaching-hours${baseQs ? `?${baseQs}` : ''}`),
          fetchJson(`/api/v1/timetable/rules${ruleQs}`),
          fetchJson('/api/v1/timetable/session-requests'),
          fetchJson('/api/v1/timetable/transfer-requests'),
          fetchJson(`/api/v1/timetable/reports/enhanced-attendance${baseQs ? `?${baseQs}` : ''}`),
        ]);

      setOverview(ov);
      setCalendarData(cal);
      if (!anchorDate && cal?.anchor_date) {
        setAnchorDate(cal.anchor_date);
      }
      setSlots(slotRes?.data || []);
      setSessions(sessRes?.data || []);
      setCourseSummaries(courseSumRes?.data || []);
      setTeachingHoursReport(teachHrs);
      setRulesCatalog(rulesRes?.catalog || ov?.effective_rules || []);
      setSessionRequests(reqRes?.data || []);
      setTransferRequests(trRes?.data || []);
      setEnhancedAttendance(attRes);

      const firstOff = ov?.lookups?.offerings?.[0];
      if (firstOff) {
        setSessOfferingId((prev) => prev || firstOff.id);
        setSlotOfferingId((prev) => prev || firstOff.id);
        setGenOfferingId((prev) => prev || firstOff.id);
        setReqOfferingId((prev) => prev || firstOff.id);
      }
      if (ov?.templates?.[0]) {
        const t = ov.templates[0];
        setTmplId(t.id);
        setTmplName(t.name);
        setTmplOrientation(t.orientation || 'landscape');
        setTmplBodyHtml(t.body_html || '');
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load Timetable and sessions workspace.');
    } finally {
      setLoading(false);
    }
  }, [buildFilterQs, calendarView, anchorDate, selectedRuleProgramId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const shiftCalendarAnchor = (direction: -1 | 0 | 1) => {
    if (direction === 0) {
      setAnchorDate(new Date().toISOString().slice(0, 10));
      return;
    }
    const base = anchorDate || calendarData?.anchor_date || new Date().toISOString().slice(0, 10);
    const [y, m, d] = base.split('-').map(Number);
    const next =
      calendarView === 'day'
        ? new Date(Date.UTC(y, m - 1, d + direction))
        : calendarView === 'week'
        ? new Date(Date.UTC(y, m - 1, d + direction * 7))
        : new Date(Date.UTC(y, m - 1 + direction, 1));
    setAnchorDate(next.toISOString().slice(0, 10));
  };

  const downloadCsvFromEndpoint = async (url: string, filename: string) => {
    try {
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      const ct = res.headers.get('content-type') || '';
      const csvText = ct.includes('application/json') ? (await res.json()).csv || '' : await res.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(objUrl);
      setSuccessMsg(`Exported ${filename}`);
    } catch (err: any) {
      setError(err.message || 'Export failed');
    }
  };

  // --- Handlers: Session CRUD, Complete, V3 Topics, V3 Materials, Import, Print ---

  const openAddSessionSheet = (presetType: 'lecture' | 'tutorial' | 'revision' = 'lecture') => {
    setEditingSessionId(null);
    setSessType(presetType);
    const firstOff = overview?.lookups?.offerings?.[0];
    if (firstOff) {
      setSessOfferingId(firstOff.id);
      setSessEmployeeId(firstOff.primary_employee_id || overview?.lookups?.employees?.[0]?.id || '');
    }
    setSessRemarks('');
    setSessOnlineLink('');
    setShowSessionSheet(true);
  };

  const openEditSessionSheet = (s: any) => {
    setEditingSessionId(s.id);
    setSessOfferingId(s.offering_id);
    setSessEmployeeId(s.employee_id || '');
    setSessType(s.session_type || 'lecture');
    setSessHeldOn(s.held_on || '2026-08-17');
    setSessStartsAt(s.starts_at || '09:00');
    setSessEndsAt(s.ends_at || '10:00');
    setSessRoom(s.room || '');
    setSessMethod(s.teaching_method || '');
    setSessBatchId(s.offering_batch_id || '');
    setSessOnlineLink(s.online_link || '');
    setSessRemarks(s.remarks || '');
    setShowSessionSheet(true);
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      offering_id: sessOfferingId,
      employee_id: sessEmployeeId || undefined,
      session_type: sessType,
      kind: sessType,
      held_on: sessHeldOn,
      starts_at: sessStartsAt || null,
      ends_at: sessEndsAt || null,
      room: sessRoom || null,
      teaching_method: sessMethod || null,
      offering_batch_id: sessBatchId || null,
      online_link: sessOnlineLink || null,
      remarks: sessRemarks || null,
    };
    if (editingSessionId) {
      await apiAction(
        `/api/v1/timetable/sessions/${editingSessionId}`,
        'PUT',
        payload,
        'Updated session details.'
      );
    } else {
      await apiAction(
        '/api/v1/timetable/sessions',
        'POST',
        payload,
        `Scheduled ${sessType} session on ${sessHeldOn}.`
      );
    }
    setShowSessionSheet(false);
    await loadWorkspace();
  };

  const handleMarkComplete = async (s: any) => {
    await apiAction(
      `/api/v1/timetable/sessions/${s.id}/complete`,
      'POST',
      {},
      `Marked ${s.course_code} session on ${s.held_on_ddmmyyyy} as complete.`
    );
    await loadWorkspace();
  };

  const handleCreateSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiAction(
      '/api/v1/timetable/slots',
      'POST',
      {
        offering_id: slotOfferingId,
        weekday: Number(slotWeekday),
        starts_at: slotStartsAt,
        ends_at: slotEndsAt,
        room: slotRoom || null,
        employee_id: slotEmployeeId || null,
      },
      'Added weekly timetable slot.'
    );
    setShowSlotSheet(false);
    await loadWorkspace();
  };

  const handleGenerateTermSessions = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiAction(
      '/api/v1/timetable/slots/generate-sessions',
      'POST',
      {
        offering_id: genOfferingId || undefined,
        from_date: genFromDate || undefined,
        to_date: genToDate || undefined,
      }
    );
    setSuccessMsg(
      `Generated ${res.generated_count} term session(s) (${res.skipped_existing_count} existing skipped, ${res.skipped_holiday_count} holidays skipped).`
    );
    setShowGenerateSheet(false);
    await loadWorkspace();
  };

  const openTopicsSheet = async (session: any) => {
    setTopicsSession(session);
    setShowTopicsSheet(true);
    try {
      const avail = await fetchJson(`/api/v1/timetable/sessions/${session.id}/available-topics`);
      setAvailableUnits(avail?.units || []);
      setSelectedTopicIds(avail?.selected_topic_ids || []);
    } catch (err: any) {
      setError(err.message || 'Could not load course syllabus topics.');
    }
  };

  const handleSaveSessionTopics = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicsSession) return;
    await apiAction(
      `/api/v1/timetable/sessions/${topicsSession.id}/topics`,
      'POST',
      {
        topic_ids: selectedTopicIds,
        mark_covered: markTopicsCovered,
      },
      `Saved ${selectedTopicIds.length} syllabus topic(s) for ${topicsSession.course_code}.`
    );
    setShowTopicsSheet(false);
    await loadWorkspace();
  };

  const openMaterialsSheet = async (session: any) => {
    setMaterialsSession(session);
    setMatTitle('');
    setMatFileName('');
    setMatUrl('');
    setShowMaterialsSheet(true);
    try {
      const detail = await fetchJson(`/api/v1/timetable/sessions/${session.id}`);
      setSessionMaterialsList(detail?.materials || []);
    } catch (err: any) {
      setError(err.message || 'Could not load session study materials.');
    }
  };

  const handleAttachMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!materialsSession || !matTitle.trim()) return;
    await apiAction(
      `/api/v1/timetable/sessions/${materialsSession.id}/materials`,
      'POST',
      {
        title: matTitle.trim(),
        file_name: matFileName.trim() || undefined,
        url: matUrl.trim() || undefined,
      },
      `Attached study material "${matTitle.trim()}".`
    );
    const detail = await fetchJson(`/api/v1/timetable/sessions/${materialsSession.id}`);
    setSessionMaterialsList(detail?.materials || []);
    setMatTitle('');
    setMatFileName('');
    setMatUrl('');
    await loadWorkspace();
  };

  const handleDeleteMaterial = async (materialId: string) => {
    await apiAction(`/api/v1/timetable/materials/${materialId}`, 'DELETE', undefined, 'Removed study material.');
    if (materialsSession) {
      const detail = await fetchJson(`/api/v1/timetable/sessions/${materialsSession.id}`);
      setSessionMaterialsList(detail?.materials || []);
    }
    await loadWorkspace();
  };

  const handleImportSessions = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiAction('/api/v1/timetable/sessions/import', 'POST', {
      csv: importCsvText,
      mode: importMode,
    });
    setImportResult(res);
    setSuccessMsg(`Imported ${res.ok_rows} of ${res.total_rows} custom-timing session row(s).`);
    await loadWorkspace();
  };

  const handleConfirmUpdateResolved = async () => {
    await apiAction(
      '/api/v1/timetable/diagnostics/confirm-update',
      'POST',
      {
        confirmed_resolved: true,
        notes: 'Checked and confirmed technical issue resolved after recent V3 timetable & session rules update.',
      },
      'Confirmed V3 update verification check resolved.'
    );
    await loadWorkspace();
  };

  const handleConfirmDestructiveDelete = async () => {
    if (!confirmDelete) return;
    if (confirmDelete.kind === 'slot') {
      await apiAction(`/api/v1/timetable/slots/${confirmDelete.id}`, 'DELETE', undefined, 'Deleted timetable slot.');
    } else {
      await apiAction(`/api/v1/timetable/sessions/${confirmDelete.id}`, 'DELETE', undefined, 'Deleted class session.');
    }
    setConfirmDelete(null);
    await loadWorkspace();
  };

  const handlePrintReport = async (
    reportType: 'semester_schedule' | 'faculty_teaching_hours' | 'enhanced_attendance'
  ) => {
    const res = await apiAction(
      '/api/v1/timetable/print',
      'POST',
      {
        report_type: reportType,
        department_id: deptFilter !== 'all' ? deptFilter : undefined,
        term_id: termFilter !== 'all' ? termFilter : undefined,
        offering_id: offeringFilter !== 'all' ? offeringFilter : undefined,
      },
      `Rendered ${reportType.replace(/_/g, ' ')} PDF via editable document template.`
    );
    if (res?.pdf_base64) {
      const bytes = Uint8Array.from(atob(res.pdf_base64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `timetable_${reportType}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const kpis = overview?.kpis || {};
  const offerings = overview?.lookups?.offerings || [];
  const employees = overview?.lookups?.employees || [];
  const methodologies = overview?.lookups?.teaching_methodologies || [];
  const selectedOfferingObj = offerings.find((o: any) => o.id === sessOfferingId);

  const selectedCourseSessions = selectedCourseOfferingId
    ? sessions.filter((s) => s.offering_id === selectedCourseOfferingId)
    : [];

  return (
    <div className="min-h-screen bg-[#F4F6F3] p-4 sm:p-6">
      <PageHeader
        title="Timetable and sessions"
        purpose="Semester session calendar, weekly timetable slots, tutorials & revisions, V3 topic & study material mapping, session rules, and request approvals."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => setShowTemplateSheet(true)}>
              Print template
            </Button>
            <Button variant="secondary" onClick={() => setShowImportSheet(true)}>
              Import sessions
            </Button>
            <Button variant="secondary" onClick={() => openAddSessionSheet('tutorial')}>
              + Add tutorial / revision
            </Button>
            <Button variant="primary" onClick={() => openAddSessionSheet('lecture')}>
              Schedule session
            </Button>
          </div>
        }
      />

      {/* Feedback banners */}
      {error && (
        <div
          role="alert"
          className="mt-4 flex items-center justify-between rounded-md border border-[#B42318] bg-[#FCE9E7] px-4 py-3 text-sm text-[#B42318]"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="font-semibold underline">
            Dismiss
          </button>
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          className="mt-4 flex items-center justify-between rounded-md border border-[#1F7A4D] bg-[#E5F3EB] px-4 py-3 text-sm text-[#1F7A4D]"
        >
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Sub-module Navigation Tabs */}
      <nav
        aria-label="Timetable sections"
        className="mt-5 flex flex-wrap gap-2 border-b border-[#D5DBD7] pb-3"
      >
        {(
          [
            ['manage_sessions', 'Manage Sessions & Calendar'],
            ['courses_and_hours', 'Course-wise Sessions & Teaching Hours'],
            ['session_rules', 'Session Rules & Methodologies'],
            ['requests_and_attendance', 'Session Requests & Enhanced Attendance'],
          ] as Array<[TimetableTab, string]>
        ).map(([tabKey, label]) => {
          const active = activeTab === tabKey;
          return (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`rounded-md px-3.5 py-2 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] ${
                active
                  ? 'border-b-2 border-[#E3A21A] bg-[#23362F] text-[#E9EFEA]'
                  : 'bg-white text-[#22272B] hover:bg-[#E6ECF3]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </nav>

      {/* Global Filter Bar */}
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
        <select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm text-[#22272B]"
        >
          <option value="all">All Departments</option>
          {(overview?.lookups?.departments || []).map((d: any) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by term"
          value={termFilter}
          onChange={(e) => setTermFilter(e.target.value)}
          className="rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm text-[#22272B]"
        >
          <option value="all">All Semester Terms</option>
          {(overview?.lookups?.terms || []).map((t: any) => (
            <option key={t.id} value={t.id}>
              {t.academic_year_label} · {t.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by course offering"
          value={offeringFilter}
          onChange={(e) => setOfferingFilter(e.target.value)}
          className="rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm text-[#22272B]"
        >
          <option value="all">All Course Offerings</option>
          {offerings.map((o: any) => (
            <option key={o.id} value={o.id}>
              {o.course_code} — {o.course_title}
              {o.section_name ? ` (${o.section_name})` : ''}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by session type"
          value={sessionTypeFilter}
          onChange={(e) => setSessionTypeFilter(e.target.value)}
          className="rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm text-[#22272B]"
        >
          <option value="all">All Session Types</option>
          <option value="lecture">Lectures</option>
          <option value="tutorial">Tutorials</option>
          <option value="revision">Revisions</option>
          <option value="practical">Practicals</option>
          <option value="extra">Extra Sessions</option>
        </select>

        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search course, room, faculty, method..."
          aria-label="Search sessions"
          className="min-w-[200px] flex-1 rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm text-[#22272B]"
        />
      </div>

      {loading && !overview ? (
        <div className="mt-6 rounded-lg border border-[#D5DBD7] bg-white p-8 text-center text-sm text-[#5D676E]">
          Loading Timetable and sessions workspace...
        </div>
      ) : (
        <div className="mt-5">
          {activeTab === 'manage_sessions' && (
            <div data-testid="timetable-manage-sessions-panel" className="space-y-6">
              {/* 1. Manage Sessions Overview KPIs */}
              <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Weekly Slots</div>
                  <div className="mt-1 text-xl font-bold text-[#22272B]">{kpis.total_slots ?? 0}</div>
                  <div className="mt-0.5 text-[11px] text-[#5D676E]">{kpis.enabled_rules_count ?? 0} active rules</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Total Sessions</div>
                  <div className="mt-1 text-xl font-bold text-[#1E3A5F]">{kpis.total_sessions ?? 0}</div>
                  <div className="mt-0.5 text-[11px] text-[#1F7A4D]">
                    {kpis.completed_sessions ?? 0} completed · {kpis.scheduled_sessions ?? 0} scheduled
                  </div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Lectures / Practicals</div>
                  <div className="mt-1 text-xl font-bold text-[#22272B]">
                    {kpis.lecture_sessions ?? 0} / {kpis.practical_sessions ?? 0}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#5D676E]">Core sessions</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Tutorials / Revisions</div>
                  <div className="mt-1 text-xl font-bold text-[#22272B]">
                    {kpis.tutorial_sessions ?? 0} / {kpis.revision_sessions ?? 0}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#5D676E]">Remedial &amp; tutorials</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">V3 Topics &amp; Materials</div>
                  <div className="mt-1 text-xl font-bold text-[#1F7A4D]">
                    {kpis.sessions_with_topics ?? 0} · {kpis.total_study_materials ?? 0}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#5D676E]">Topics mapped · files</div>
                </div>
                <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-[#5D676E]">Teaching Hours</div>
                  <div className="mt-1 text-xl font-bold text-[#1E3A5F]">
                    {kpis.total_completed_hours ?? '0.00'} / {kpis.total_scheduled_hours ?? '0.00'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#5D676E]">
                    {(kpis.pending_session_requests || 0) + (kpis.pending_transfer_requests || 0)} pending requests
                  </div>
                </div>
              </section>

              {/* 2. Recent Update Technical Health Check & Resolution Confirmation */}
              <section
                data-testid="timetable-update-verification-card"
                className="rounded-lg border border-[#D5DBD7] bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-[#22272B]">
                        Recent Update Technical Check &amp; Resolution Confirmation
                      </h2>
                      <Badge
                        variant={
                          overview?.update_verification?.confirmed_resolved ? 'success' : 'attention'
                        }
                      >
                        {overview?.update_verification?.confirmed_resolved
                          ? 'Confirmed Resolved'
                          : 'Awaiting Confirmation'}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-[#5D676E]">
                      Kindly check and confirm if the technical issue has been resolved according to the recent update.
                    </p>
                  </div>
                  <Button variant="secondary" onClick={handleConfirmUpdateResolved}>
                    {overview?.update_verification?.confirmed_resolved
                      ? 'Re-verify & confirm resolved'
                      : 'Confirm issue resolved'}
                  </Button>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {(overview?.update_verification?.checks || []).map((chk: any) => (
                    <div
                      key={chk.code}
                      className="rounded border border-[#D5DBD7] bg-[#F4F6F3] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between font-medium text-[#22272B]">
                        <span>{chk.label}</span>
                        <span className={chk.passed ? 'text-[#1F7A4D]' : 'text-[#B42318]'}>
                          {chk.passed ? 'OK' : 'Alert'}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#5D676E]">{chk.detail}</div>
                    </div>
                  ))}
                </div>
              </section>

              {/* 3. Semester Session Calendar View (Month / Week / Day) */}
              <section
                data-testid="timetable-semester-calendar"
                className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DBD7] pb-4">
                  <div>
                    <h2 className="text-base font-semibold text-[#22272B]">
                      Semester Session Calendar View ({calendarView.toUpperCase()})
                    </h2>
                    <p className="text-xs text-[#5D676E]">
                      Window: {calendarData?.window_start_ddmmyyyy || '—'} to{' '}
                      {calendarData?.window_end_ddmmyyyy || '—'} ({calendarData?.total_sessions ?? 0}{' '}
                      sessions)
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      role="group"
                      aria-label="Calendar view mode"
                      className="inline-flex rounded-md border border-[#D5DBD7] bg-[#F4F6F3] p-0.5"
                    >
                      {(['month', 'week', 'day'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setCalendarView(mode)}
                          className={`rounded px-3 py-1 text-xs font-semibold capitalize ${
                            calendarView === mode
                              ? 'bg-[#1E3A5F] text-white'
                              : 'text-[#22272B] hover:bg-white'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>

                    <Button variant="secondary" onClick={() => shiftCalendarAnchor(-1)}>
                      Previous
                    </Button>
                    <Button variant="quiet" onClick={() => shiftCalendarAnchor(0)}>
                      Today
                    </Button>
                    <Button variant="secondary" onClick={() => shiftCalendarAnchor(1)}>
                      Next
                    </Button>
                    <Button variant="secondary" onClick={() => handlePrintReport('semester_schedule')}>
                      Print schedule PDF
                    </Button>
                  </div>
                </div>

                <div
                  className={`mt-4 grid gap-3 ${
                    calendarView === 'day'
                      ? 'grid-cols-1'
                      : calendarView === 'week'
                      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-7'
                      : 'grid-cols-1 sm:grid-cols-3 lg:grid-cols-7'
                  }`}
                >
                  {(calendarData?.days || [])
                    .filter((day: any) =>
                      calendarView === 'month'
                        ? day.sessions.length > 0 || day.events.length > 0 || day.date.endsWith('-01') || day.weekday === 1
                        : true
                    )
                    .map((day: any) => (
                      <div
                        key={day.date}
                        className="flex flex-col rounded-md border border-[#D5DBD7] bg-[#F4F6F3]/60 p-2.5"
                      >
                        <div className="flex items-center justify-between border-b border-[#D5DBD7] pb-1.5">
                          <span className="text-xs font-semibold text-[#22272B]">
                            {day.weekday_label.slice(0, 3)} · {day.date_ddmmyyyy}
                          </span>
                          <span className="text-[11px] font-medium text-[#5D676E]">
                            {day.sessions.length}
                          </span>
                        </div>

                        {day.events?.map((ev: any) => (
                          <div
                            key={ev.id}
                            className="mt-1.5 rounded bg-[#FBF1DA] px-2 py-1 text-[11px] font-medium text-[#22272B]"
                          >
                            {ev.kind.toUpperCase()}: {ev.title}
                          </div>
                        ))}

                        <div className="mt-2 space-y-2">
                          {day.sessions.length === 0 ? (
                            <div className="py-2 text-[11px] text-[#5D676E]">No sessions</div>
                          ) : (
                            day.sessions.map((s: any) => (
                              <div
                                key={s.id}
                                className="rounded border border-[#D5DBD7] bg-white p-2 text-xs shadow-sm"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-semibold text-[#1E3A5F]">{s.course_code}</span>
                                  <Badge
                                    variant={
                                      s.session_type === 'revision'
                                        ? 'attention'
                                        : s.session_type === 'tutorial'
                                        ? 'info'
                                        : s.status === 'completed'
                                        ? 'success'
                                        : 'neutral'
                                    }
                                  >
                                    {s.session_type}
                                  </Badge>
                                </div>
                                <div className="mt-0.5 text-[11px] text-[#22272B]">
                                  {s.starts_at && s.ends_at ? `${s.starts_at}–${s.ends_at}` : 'Custom'}
                                  {s.room ? ` · ${s.room}` : ''}
                                </div>
                                <div className="text-[11px] text-[#5D676E]">{s.faculty_name}</div>
                                <div className="mt-1.5 flex flex-wrap gap-1.5 border-t border-[#D5DBD7]/60 pt-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openTopicsSheet(s)}
                                    className="text-[11px] font-medium text-[#1E3A5F] underline"
                                  >
                                    Topics ({s.topics?.length || 0})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openMaterialsSheet(s)}
                                    className="text-[11px] font-medium text-[#1E3A5F] underline"
                                  >
                                    Materials ({s.materials_count || 0})
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </section>

              {/* 4. Weekly Timetable Slots & Term Session Generator */}
              <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DBD7] pb-4">
                  <div>
                    <h2 className="text-base font-semibold text-[#22272B]">
                      Weekly Timetable Slots &amp; Semester Session Generator (`timetable_slot`)
                    </h2>
                    <p className="text-xs text-[#5D676E]">
                      Define recurring weekly class periods and generate `class_session` rows across the term.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      onClick={() =>
                        downloadCsvFromEndpoint('/api/v1/timetable/slots/export', 'timetable_slots.csv')
                      }
                    >
                      Export slots CSV
                    </Button>
                    <Button variant="secondary" onClick={() => setShowGenerateSheet(true)}>
                      Generate term sessions
                    </Button>
                    <Button variant="primary" onClick={() => setShowSlotSheet(true)}>
                      + Add weekly slot
                    </Button>
                  </div>
                </div>

                {slots.length === 0 ? (
                  <div className="py-6 text-center text-sm text-[#5D676E]">
                    No weekly timetable slots configured yet. Add a weekly slot or use &ldquo;Import sessions&rdquo; for custom non-period timings.
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
                      <thead>
                        <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                          <th className="px-3 py-2">Weekday</th>
                          <th className="px-3 py-2">Time</th>
                          <th className="px-3 py-2">Course &amp; Section</th>
                          <th className="px-3 py-2">Room</th>
                          <th className="px-3 py-2">Faculty</th>
                          <th className="px-3 py-2 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D5DBD7]">
                        {slots.map((sl) => (
                          <tr key={sl.id} className="hover:bg-[#F4F6F3]/60">
                            <td className="px-3 py-2 font-medium text-[#22272B]">{sl.weekday_label}</td>
                            <td className="px-3 py-2">
                              {sl.starts_at}–{sl.ends_at}
                            </td>
                            <td className="px-3 py-2">
                              <span className="font-medium text-[#22272B]">{sl.course_code}</span> —{' '}
                              {sl.course_title}
                              {sl.section_name ? ` (${sl.section_name})` : ''}
                            </td>
                            <td className="px-3 py-2">{sl.room || '—'}</td>
                            <td className="px-3 py-2 text-[#5D676E]">{sl.faculty_name || 'Unassigned'}</td>
                            <td className="px-3 py-2 text-right">
                              <Button
                                variant="quiet"
                                onClick={() =>
                                  setConfirmDelete({
                                    kind: 'slot',
                                    id: sl.id,
                                    label: `${sl.weekday_label} ${sl.starts_at} ${sl.course_code}`,
                                  })
                                }
                              >
                                Delete
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* 5. Master Sessions, Tutorials & Revisions Register */}
              <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DBD7] pb-4">
                  <div>
                    <h2 className="text-base font-semibold text-[#22272B]">
                      Scheduled &amp; Conducted Sessions, Tutorials &amp; Revisions (`class_session`)
                    </h2>
                    <p className="text-xs text-[#5D676E]">
                      Manage subject-wise sessions, select V3 syllabus topics on admin-created sessions, and attach study materials.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-1 text-xs text-[#5D676E]">
                      <input
                        type="checkbox"
                        checked={showRoomCol}
                        onChange={(e) => setShowRoomCol(e.target.checked)}
                      />
                      Room
                    </label>
                    <label className="flex items-center gap-1 text-xs text-[#5D676E]">
                      <input
                        type="checkbox"
                        checked={showMethodCol}
                        onChange={(e) => setShowMethodCol(e.target.checked)}
                      />
                      Methodology
                    </label>
                    <label className="flex items-center gap-1 text-xs text-[#5D676E]">
                      <input
                        type="checkbox"
                        checked={showV3Cols}
                        onChange={(e) => setShowV3Cols(e.target.checked)}
                      />
                      V3 Topics &amp; Materials
                    </label>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        downloadCsvFromEndpoint(
                          `/api/v1/timetable/sessions/export?${buildFilterQs()}`,
                          'class_sessions.csv'
                        )
                      }
                    >
                      Export sessions CSV
                    </Button>
                  </div>
                </div>

                {sessions.length === 0 ? (
                  <div className="py-8 text-center text-sm text-[#5D676E]">
                    No sessions match the current filters. Schedule a session, generate from weekly slots, or import a custom-timing CSV.
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
                      <thead>
                        <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                          <th className="px-3 py-2.5">Date &amp; Time</th>
                          <th className="px-3 py-2.5">Course &amp; Section</th>
                          <th className="px-3 py-2.5">Type</th>
                          <th className="px-3 py-2.5">Faculty</th>
                          {showRoomCol && <th className="px-3 py-2.5">Room</th>}
                          {showMethodCol && <th className="px-3 py-2.5">Teaching Methodology</th>}
                          {showV3Cols && <th className="px-3 py-2.5">Topics &amp; Materials (V3)</th>}
                          <th className="px-3 py-2.5">Status</th>
                          <th className="px-3 py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D5DBD7]">
                        {sessions.map((s) => (
                          <tr key={s.id} className="hover:bg-[#F4F6F3]/60">
                            <td className="px-3 py-2.5">
                              <div className="font-medium text-[#22272B]">{s.held_on_ddmmyyyy}</div>
                              <div className="text-xs text-[#5D676E]">
                                {s.starts_at && s.ends_at
                                  ? `${s.starts_at}–${s.ends_at} (${s.duration_hours}h)`
                                  : 'Flexible'}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-medium text-[#22272B]">{s.course_code}</div>
                              <div className="text-xs text-[#5D676E]">
                                {s.course_title}
                                {s.section_name ? ` · ${s.section_name}` : ''}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 capitalize">{s.session_type}</td>
                            <td className="px-3 py-2.5 text-[#22272B]">
                              <div>{s.faculty_name}</div>
                              {s.owner_faculty_name && s.owner_employee_id !== s.employee_id && (
                                <div className="text-[11px] text-[#5D676E]">
                                  Swapped from {s.owner_faculty_name}
                                </div>
                              )}
                            </td>
                            {showRoomCol && <td className="px-3 py-2.5">{s.room || '—'}</td>}
                            {showMethodCol && (
                              <td className="px-3 py-2.5 text-xs text-[#5D676E]">
                                {s.teaching_method || '—'}
                              </td>
                            )}
                            {showV3Cols && (
                              <td className="px-3 py-2.5">
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openTopicsSheet(s)}
                                    className="rounded bg-[#E6ECF3] px-2 py-1 text-xs font-medium text-[#1E3A5F] hover:bg-[#1E3A5F] hover:text-white"
                                  >
                                    Select topics ({s.topics?.length || 0})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openMaterialsSheet(s)}
                                    className="rounded bg-[#F4F6F3] px-2 py-1 text-xs font-medium text-[#22272B] hover:bg-[#D5DBD7]"
                                  >
                                    Study material ({s.materials_count || 0})
                                  </button>
                                </div>
                              </td>
                            )}
                            <td className="px-3 py-2.5">
                              <Badge
                                variant={
                                  s.status === 'completed'
                                    ? 'success'
                                    : s.status === 'cancelled'
                                    ? 'danger'
                                    : 'info'
                                }
                              >
                                {s.status}
                              </Badge>
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                {s.status === 'scheduled' && (
                                  <Button variant="secondary" onClick={() => handleMarkComplete(s)}>
                                    Mark complete
                                  </Button>
                                )}
                                <Button variant="quiet" onClick={() => openEditSessionSheet(s)}>
                                  Edit
                                </Button>
                                <Button
                                  variant="quiet"
                                  onClick={() =>
                                    setConfirmDelete({
                                      kind: 'session',
                                      id: s.id,
                                      label: `${s.course_code} on ${s.held_on_ddmmyyyy}`,
                                    })
                                  }
                                >
                                  Delete
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'courses_and_hours' && (
            <CourseSessionsAndTeachingHoursTab
              courseSummaries={courseSummaries}
              teachingHoursReport={teachingHoursReport}
              selectedOfferingSessions={selectedCourseSessions}
              selectedCourseOfferingId={selectedCourseOfferingId}
              onSelectCourseOffering={(offId) => setSelectedCourseOfferingId(offId)}
              onOpenTopicsSheet={openTopicsSheet}
              onOpenMaterialsSheet={openMaterialsSheet}
              onExportSessionsCsv={(offId) =>
                downloadCsvFromEndpoint(
                  `/api/v1/timetable/sessions/export${offId ? `?offering_id=${offId}` : ''}`,
                  'course_sessions.csv'
                )
              }
              onExportTeachingHoursCsv={() =>
                downloadCsvFromEndpoint(
                  `/api/v1/timetable/reports/faculty-teaching-hours/export?${buildFilterQs()}`,
                  'consolidated_faculty_teaching_hours.csv'
                )
              }
              onPrintReport={handlePrintReport}
            />
          )}

          {activeTab === 'session_rules' && (
            <SessionRulesAndMethodologiesTab
              rulesCatalog={rulesCatalog}
              programs={overview?.lookups?.programs || []}
              selectedRuleProgramId={selectedRuleProgramId}
              onChangeRuleProgramScope={(progId) => setSelectedRuleProgramId(progId)}
              onToggleRule={async (ruleCode, nextEnabled) => {
                setRulesCatalog((prev) =>
                  prev.map((r) => (r.rule_code === ruleCode ? { ...r, is_enabled: nextEnabled } : r))
                );
                await apiAction(
                  '/api/v1/timetable/rules',
                  'POST',
                  {
                    rule_code: ruleCode,
                    is_enabled: nextEnabled,
                    program_id:
                      selectedRuleProgramId !== 'institution' ? selectedRuleProgramId : null,
                  },
                  `Updated rule "${ruleCode}" to ${nextEnabled ? 'enabled' : 'disabled'}.`
                );
                await loadWorkspace();
              }}
              onSaveAllRules={async (draftRules) => {
                await apiAction(
                  '/api/v1/timetable/rules/bulk',
                  'PUT',
                  {
                    program_id:
                      selectedRuleProgramId !== 'institution' ? selectedRuleProgramId : null,
                    rules: draftRules,
                  },
                  'Saved all session rules.'
                );
                await loadWorkspace();
              }}
              onExportRulesCsv={() =>
                downloadCsvFromEndpoint('/api/v1/timetable/rules/export', 'session_rules.csv')
              }
              methodologies={methodologies}
              onSaveMethodology={async ({ id, code, label, sort_order }) => {
                if (id) {
                  await apiAction(
                    `/api/v1/timetable/teaching-methodologies/${id}`,
                    'PUT',
                    { code, label, sort_order },
                    `Modified teaching methodology "${label}".`
                  );
                } else {
                  await apiAction(
                    '/api/v1/timetable/teaching-methodologies',
                    'POST',
                    { code, label, sort_order },
                    `Added teaching methodology "${label}".`
                  );
                }
                await loadWorkspace();
              }}
              onDeactivateMethodology={async (id) => {
                await apiAction(
                  `/api/v1/timetable/teaching-methodologies/${id}`,
                  'DELETE',
                  undefined,
                  'Deactivated teaching methodology.'
                );
                await loadWorkspace();
              }}
            />
          )}

          {activeTab === 'requests_and_attendance' && (
            <SessionRequestsAndAttendanceTab
              sessionRequests={sessionRequests}
              transferRequests={transferRequests}
              enhancedAttendance={enhancedAttendance}
              onOpenNewRequestSheet={() => setShowRequestSheet(true)}
              onOpenNewTransferSheet={() => {
                if (sessions[0]) setTrSessionId(sessions[0].id);
                if (employees[1] || employees[0]) {
                  setTrToEmployeeId((employees[1] || employees[0]).id);
                }
                setShowTransferSheet(true);
              }}
              onApproveSessionRequest={async (id) => {
                await apiAction(
                  `/api/v1/timetable/session-requests/${id}/approve`,
                  'POST',
                  { remark: 'Approved via Timetable Approval Panel', create_session: true },
                  'Approved session request and scheduled session.'
                );
                await loadWorkspace();
              }}
              onDeclineSessionRequest={async (id) => {
                await apiAction(
                  `/api/v1/timetable/session-requests/${id}/decline`,
                  'POST',
                  { remark: 'Declined via Timetable Approval Panel' },
                  'Declined session request.'
                );
                await loadWorkspace();
              }}
              onAcceptTransferRequest={async (id) => {
                await apiAction(
                  `/api/v1/timetable/transfer-requests/${id}/accept`,
                  'POST',
                  { remark: 'Swap accepted and substitute faculty assigned' },
                  'Accepted faculty session swap.'
                );
                await loadWorkspace();
              }}
              onDeclineTransferRequest={async (id) => {
                await apiAction(
                  `/api/v1/timetable/transfer-requests/${id}/decline`,
                  'POST',
                  { remark: 'Declined faculty swap' },
                  'Declined faculty session swap.'
                );
                await loadWorkspace();
              }}
              onExportRequestsCsv={() =>
                downloadCsvFromEndpoint(
                  '/api/v1/timetable/session-requests/export',
                  'session_requests.csv'
                )
              }
              onExportEnhancedAttendanceCsv={() =>
                downloadCsvFromEndpoint(
                  `/api/v1/timetable/reports/enhanced-attendance/export?${buildFilterQs()}`,
                  'enhanced_attendance_academic_planning.csv'
                )
              }
              onPrintReport={handlePrintReport}
            />
          )}
        </div>
      )}

      {/* =====================================================================
          SIDE SHEET 1: ADD / EDIT SUBJECT-WISE SESSION / TUTORIAL / REVISION
         ===================================================================== */}
      {showSessionSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Schedule Subject-wise Session, Tutorial or Revision"
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
        >
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#22272B]">
              {editingSessionId
                ? 'Edit Scheduled Session'
                : 'Add Subject-wise Session / Tutorial / Revision'}
            </h2>
            <p className="mt-1 text-xs text-[#5D676E]">
              Server-enforced session rules and classroom/faculty overlap checks apply automatically.
            </p>

            <form onSubmit={handleSaveSession} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Course Offering</label>
                <select
                  required
                  value={sessOfferingId}
                  onChange={(e) => setSessOfferingId(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B]"
                >
                  {offerings.map((o: any) => (
                    <option key={o.id} value={o.id}>
                      {o.course_code} — {o.course_title}
                      {o.section_name ? ` (${o.section_name})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5D676E]">Session Type</label>
                  <select
                    value={sessType}
                    onChange={(e) => setSessType(e.target.value as any)}
                    className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B]"
                  >
                    <option value="lecture">Lecture Session</option>
                    <option value="tutorial">Tutorial Session</option>
                    <option value="revision">Revision Session</option>
                    <option value="practical">Practical / Lab</option>
                    <option value="extra">Extra Session</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5D676E]">Conducting Faculty</label>
                  <select
                    value={sessEmployeeId}
                    onChange={(e) => setSessEmployeeId(e.target.value)}
                    className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B]"
                  >
                    <option value="">Offering Primary Faculty</option>
                    {employees.map((emp: any) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.employee_code} — {emp.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5D676E]">Date</label>
                  <input
                    type="date"
                    required
                    value={sessHeldOn}
                    onChange={(e) => setSessHeldOn(e.target.value)}
                    className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5D676E]">Starts At</label>
                  <input
                    type="time"
                    value={sessStartsAt}
                    onChange={(e) => setSessStartsAt(e.target.value)}
                    className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5D676E]">Ends At</label>
                  <input
                    type="time"
                    value={sessEndsAt}
                    onChange={(e) => setSessEndsAt(e.target.value)}
                    className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5D676E]">Classroom / Lab</label>
                  <input
                    type="text"
                    value={sessRoom}
                    onChange={(e) => setSessRoom(e.target.value)}
                    placeholder="e.g. LH-101"
                    className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5D676E]">Practical / Tutorial Batch</label>
                  <select
                    value={sessBatchId}
                    onChange={(e) => setSessBatchId(e.target.value)}
                    className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B]"
                  >
                    <option value="">Entire Section / Division</option>
                    {(selectedOfferingObj?.batches || []).map((b: any) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Teaching Methodology</label>
                <select
                  value={sessMethod}
                  onChange={(e) => setSessMethod(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B]"
                >
                  <option value="">Select methodology...</option>
                  {methodologies.map((m: any) => (
                    <option key={m.id} value={m.label}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Online Link (optional)</label>
                <input
                  type="url"
                  value={sessOnlineLink}
                  onChange={(e) => setSessOnlineLink(e.target.value)}
                  placeholder="https://meet.campus-erp.edu.in/..."
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Remarks</label>
                <textarea
                  rows={2}
                  value={sessRemarks}
                  onChange={(e) => setSessRemarks(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm text-[#22272B]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <Button type="button" variant="quiet" onClick={() => setShowSessionSheet(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  {editingSessionId ? 'Save session changes' : 'Save scheduled session'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          SIDE SHEET 2A & 2B: WEEKLY SLOT & GENERATE TERM SESSIONS
         ===================================================================== */}
      {showSlotSheet && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#22272B]">Add Weekly Timetable Slot</h2>
            <form onSubmit={handleCreateSlot} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Course Offering</label>
                <select
                  required
                  value={slotOfferingId}
                  onChange={(e) => setSlotOfferingId(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm"
                >
                  {offerings.map((o: any) => (
                    <option key={o.id} value={o.id}>
                      {o.course_code} — {o.course_title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Weekday</label>
                <select
                  value={slotWeekday}
                  onChange={(e) => setSlotWeekday(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm"
                >
                  <option value="1">Monday</option>
                  <option value="2">Tuesday</option>
                  <option value="3">Wednesday</option>
                  <option value="4">Thursday</option>
                  <option value="5">Friday</option>
                  <option value="6">Saturday</option>
                  <option value="7">Sunday</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5D676E]">Starts At</label>
                  <input
                    type="time"
                    required
                    value={slotStartsAt}
                    onChange={(e) => setSlotStartsAt(e.target.value)}
                    className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5D676E]">Ends At</label>
                  <input
                    type="time"
                    required
                    value={slotEndsAt}
                    onChange={(e) => setSlotEndsAt(e.target.value)}
                    className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Room</label>
                <input
                  type="text"
                  value={slotRoom}
                  onChange={(e) => setSlotRoom(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Faculty</label>
                <select
                  value={slotEmployeeId}
                  onChange={(e) => setSlotEmployeeId(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm"
                >
                  <option value="">Offering Primary Faculty</option>
                  {employees.map((emp: any) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.employee_code} — {emp.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <Button type="button" variant="quiet" onClick={() => setShowSlotSheet(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Save weekly slot
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showGenerateSheet && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#22272B]">Generate Term Sessions from Weekly Slots</h2>
            <p className="mt-1 text-xs text-[#5D676E]">
              Expands weekly `timetable_slot` rows into dated `class_session` rows across the selected date window, skipping holidays and duplicates.
            </p>
            <form onSubmit={handleGenerateTermSessions} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Course Offering</label>
                <select
                  value={genOfferingId}
                  onChange={(e) => setGenOfferingId(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm"
                >
                  {offerings.map((o: any) => (
                    <option key={o.id} value={o.id}>
                      {o.course_code} — {o.course_title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5D676E]">From Date</label>
                  <input
                    type="date"
                    value={genFromDate}
                    onChange={(e) => setGenFromDate(e.target.value)}
                    className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5D676E]">To Date</label>
                  <input
                    type="date"
                    value={genToDate}
                    onChange={(e) => setGenToDate(e.target.value)}
                    className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <Button type="button" variant="quiet" onClick={() => setShowGenerateSheet(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Run session generator
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          SIDE SHEET 3: V3 FACULTY TOPIC SELECTION FOR ADMIN-CREATED SESSIONS
         ===================================================================== */}
      {showTopicsSheet && topicsSession && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#22272B]">
              Faculty Topic Selection for Admin-Created Sessions – V3
            </h2>
            <p className="mt-1 text-xs text-[#5D676E]">
              {topicsSession.course_code} — {topicsSession.course_title} · {topicsSession.held_on_ddmmyyyy}
            </p>

            <form onSubmit={handleSaveSessionTopics} className="mt-4 space-y-4">
              {availableUnits.length === 0 ? (
                <div className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-4 text-xs text-[#5D676E]">
                  No syllabus units/topics found for this course yet. Add syllabus topics in the Syllabus module first.
                </div>
              ) : (
                <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
                  {availableUnits.map((u) => (
                    <div key={u.id} className="rounded-md border border-[#D5DBD7] p-3">
                      <div className="text-xs font-semibold text-[#22272B]">
                        Unit {u.seq}: {u.title}
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {(u.topics || []).map((t: any) => {
                          const checked = selectedTopicIds.includes(t.id);
                          return (
                            <label
                              key={t.id}
                              className="flex cursor-pointer items-start gap-2 text-xs text-[#22272B]"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setSelectedTopicIds((prev) =>
                                    e.target.checked ? [...prev, t.id] : prev.filter((x) => x !== t.id)
                                  );
                                }}
                                className="mt-0.5"
                              />
                              <span>
                                {t.parent_topic_id ? '↳ ' : ''}
                                {t.seq}. {t.title}
                                {t.is_covered && (
                                  <span className="ml-1.5 text-[10px] font-semibold text-[#1F7A4D]">
                                    (Covered)
                                  </span>
                                )}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <label className="flex items-center gap-2 text-xs font-medium text-[#22272B]">
                <input
                  type="checkbox"
                  checked={markTopicsCovered}
                  onChange={(e) => setMarkTopicsCovered(e.target.checked)}
                />
                Mark selected syllabus topics as covered
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="quiet" onClick={() => setShowTopicsSheet(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Save selected topics
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          SIDE SHEET 4: V3 STUDY MATERIAL ATTACHMENT IN ASSIGNED COURSES
         ===================================================================== */}
      {showMaterialsSheet && materialsSession && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#22272B]">
              Study Material Attachment in Assigned Courses – V3
            </h2>
            <p className="mt-1 text-xs text-[#5D676E]">
              {materialsSession.course_code} · {materialsSession.held_on_ddmmyyyy}
            </p>

            <form onSubmit={handleAttachMaterial} className="mt-4 space-y-3 rounded-md border border-[#D5DBD7] bg-[#F4F6F3] p-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Material Title</label>
                <input
                  type="text"
                  required
                  value={matTitle}
                  onChange={(e) => setMatTitle(e.target.value)}
                  placeholder="e.g. Lecture Handout — AVL Tree Rotations (PDF)"
                  className="w-full rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5D676E]">File Name (`stored_file`)</label>
                  <input
                    type="text"
                    value={matFileName}
                    onChange={(e) => setMatFileName(e.target.value)}
                    placeholder="avl_rotations_notes.pdf"
                    className="w-full rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5D676E]">Reference URL (optional)</label>
                  <input
                    type="url"
                    value={matUrl}
                    onChange={(e) => setMatUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="primary">
                  Attach study material
                </Button>
              </div>
            </form>

            <div className="mt-4 space-y-2">
              <h3 className="text-xs font-semibold uppercase text-[#5D676E]">
                Attached Materials ({sessionMaterialsList.length})
              </h3>
              {sessionMaterialsList.length === 0 ? (
                <p className="text-xs text-[#5D676E]">No study materials attached to this session yet.</p>
              ) : (
                sessionMaterialsList.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded border border-[#D5DBD7] p-2.5 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#22272B]">{m.title}</div>
                      <div className="text-[11px] text-[#5D676E]">
                        {m.file_name || m.url || 'Stored file'} · {m.uploaded_at_ist}
                      </div>
                    </div>
                    <Button variant="quiet" onClick={() => handleDeleteMaterial(m.id)}>
                      Remove
                    </Button>
                  </div>
                ))
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <Button variant="secondary" onClick={() => setShowMaterialsSheet(false)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SIDE SHEET 5: CUSTOM-TIMING CSV SESSION IMPORT
         ===================================================================== */}
      {showImportSheet && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#22272B]">
              Import Sessions (Alternative to Predefined Period Timings)
            </h2>
            <p className="mt-1 text-xs text-[#5D676E]">
              Bulk import lectures, tutorials, and revisions with custom `starts_at` and `ends_at` timings per row.
            </p>

            <div className="mt-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  downloadCsvFromEndpoint(
                    '/api/v1/timetable/sessions/import/template',
                    'session_import_template.csv'
                  )
                }
              >
                Download CSV template
              </Button>
            </div>

            <form onSubmit={handleImportSessions} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Import Mode</label>
                <select
                  value={importMode}
                  onChange={(e) => setImportMode(e.target.value as any)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
                >
                  <option value="insert">Insert new sessions</option>
                  <option value="upsert">Upsert matching date &amp; start time</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">CSV Content</label>
                <textarea
                  rows={7}
                  required
                  value={importCsvText}
                  onChange={(e) => setImportCsvText(e.target.value)}
                  placeholder="course_code,section_name,term_name,employee_code,held_on,starts_at,ends_at,session_type,kind,room,teaching_method,topic_title,remarks"
                  className="w-full rounded-md border border-[#D5DBD7] p-2.5 font-mono text-xs"
                />
              </div>

              {importResult && (
                <div className="rounded-md border border-[#D5DBD7] bg-[#F4F6F3] p-3 text-xs">
                  <div className="font-semibold text-[#22272B]">
                    Job #{importResult.import_job_id}: {importResult.ok_rows} succeeded,{' '}
                    {importResult.error_rows} failed
                  </div>
                  {importResult.error_rows > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsvFromEndpoint(
                          `/api/v1/timetable/import-jobs/${importResult.import_job_id}/errors`,
                          `session_import_errors_${importResult.import_job_id}.csv`
                        )
                      }
                      className="mt-1.5 font-semibold text-[#B42318] underline"
                    >
                      Download validation error CSV
                    </button>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="quiet" onClick={() => setShowImportSheet(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Run session import
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          SIDE SHEET 6A & 6B: RAISE SESSION REQUEST & FACULTY SWAP REQUEST
         ===================================================================== */}
      {showRequestSheet && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#22272B]">Raise Session Request</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiAction(
                  '/api/v1/timetable/session-requests',
                  'POST',
                  {
                    offering_id: reqOfferingId,
                    kind: reqKind,
                    details: {
                      held_on: reqHeldOn,
                      starts_at: reqStartsAt,
                      ends_at: reqEndsAt,
                      session_type: reqKind.includes('tutorial')
                        ? 'tutorial'
                        : reqKind.includes('revision')
                        ? 'revision'
                        : 'extra',
                      room: reqRoom,
                      reason: reqReason,
                    },
                  },
                  'Submitted session request for approval.'
                );
                setShowRequestSheet(false);
                await loadWorkspace();
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Course Offering</label>
                <select
                  value={reqOfferingId}
                  onChange={(e) => setReqOfferingId(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm"
                >
                  {offerings.map((o: any) => (
                    <option key={o.id} value={o.id}>
                      {o.course_code} — {o.course_title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Request Kind</label>
                <select
                  value={reqKind}
                  onChange={(e) => setReqKind(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm"
                >
                  <option value="revision_session">Revision Session Request</option>
                  <option value="tutorial_session">Tutorial Session Request</option>
                  <option value="extra_session">Extra Lecture Request</option>
                  <option value="backdated_session">Backdated Session Request</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="date"
                  required
                  value={reqHeldOn}
                  onChange={(e) => setReqHeldOn(e.target.value)}
                  className="rounded border border-[#D5DBD7] px-2 py-1.5 text-xs"
                />
                <input
                  type="time"
                  required
                  value={reqStartsAt}
                  onChange={(e) => setReqStartsAt(e.target.value)}
                  className="rounded border border-[#D5DBD7] px-2 py-1.5 text-xs"
                />
                <input
                  type="time"
                  required
                  value={reqEndsAt}
                  onChange={(e) => setReqEndsAt(e.target.value)}
                  className="rounded border border-[#D5DBD7] px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Requested Room</label>
                <input
                  type="text"
                  value={reqRoom}
                  onChange={(e) => setReqRoom(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Academic Reason</label>
                <textarea
                  rows={2}
                  required
                  value={reqReason}
                  onChange={(e) => setReqReason(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="quiet" onClick={() => setShowRequestSheet(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Submit request
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showTransferSheet && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#22272B]">Request Faculty Session Swap</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiAction(
                  '/api/v1/timetable/transfer-requests',
                  'POST',
                  {
                    session_id: trSessionId,
                    to_employee_id: trToEmployeeId,
                    reason: trReason,
                  },
                  'Created faculty session transfer request.'
                );
                setShowTransferSheet(false);
                await loadWorkspace();
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Scheduled Session</label>
                <select
                  value={trSessionId}
                  onChange={(e) => setTrSessionId(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.held_on_ddmmyyyy} · {s.course_code} ({s.faculty_name})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Substitute Faculty</label>
                <select
                  value={trToEmployeeId}
                  onChange={(e) => setTrToEmployeeId(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-2 text-sm"
                >
                  {employees.map((emp: any) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.employee_code} — {emp.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Reason</label>
                <textarea
                  rows={2}
                  value={trReason}
                  onChange={(e) => setTrReason(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="quiet" onClick={() => setShowTransferSheet(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Request swap
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          SIDE SHEET 7: EDITABLE DOCUMENT_TEMPLATE
         ===================================================================== */}
      {showTemplateSheet && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#22272B]">
              Editable Timetable &amp; Reports Print Template (`document_template`)
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiAction(
                  '/api/v1/timetable/templates',
                  'POST',
                  {
                    id: tmplId || undefined,
                    name: tmplName,
                    orientation: tmplOrientation,
                    body_html: tmplBodyHtml,
                    is_default: true,
                  },
                  'Saved editable timetable print template.'
                );
                setShowTemplateSheet(false);
                await loadWorkspace();
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Template Name</label>
                <input
                  type="text"
                  required
                  value={tmplName}
                  onChange={(e) => setTmplName(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">Page Orientation</label>
                <select
                  value={tmplOrientation}
                  onChange={(e) => setTmplOrientation(e.target.value as any)}
                  className="w-full rounded-md border border-[#D5DBD7] px-3 py-1.5 text-sm"
                >
                  <option value="landscape">Landscape (A4)</option>
                  <option value="portrait">Portrait (A4)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5D676E]">
                  Body HTML (`{'{{summary_html}}'}`, `{'{{table_html}}'}`)
                </label>
                <textarea
                  rows={5}
                  value={tmplBodyHtml}
                  onChange={(e) => setTmplBodyHtml(e.target.value)}
                  className="w-full rounded-md border border-[#D5DBD7] p-2 font-mono text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="quiet" onClick={() => setShowTemplateSheet(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Save print template
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          DESTRUCTIVE ACTION CONFIRMATION DIALOG
         ===================================================================== */}
      {confirmDelete && (
        <div role="alertdialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-xl">
            <h3 className="text-base font-bold text-[#22272B]">Confirm Deletion</h3>
            <p className="mt-1.5 text-xs text-[#5D676E]">
              Are you sure you want to permanently delete {confirmDelete.kind}{' '}
              <strong>{confirmDelete.label}</strong>?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="quiet" onClick={() => setConfirmDelete(null)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={handleConfirmDestructiveDelete}>
                Delete permanently
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
