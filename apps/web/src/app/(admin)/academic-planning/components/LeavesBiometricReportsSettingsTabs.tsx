'use client';

import React, { useState } from 'react';
import { Button, Badge } from '@campus-erp/ui';

// ============================================================================
// TAB 4: ACADEMIC CALENDAR, STUDENT LEAVES (PRN SEARCH) & BIOMETRIC ATTENDANCE
// ============================================================================

export function CalendarLeavesAndBiometricTab({
  calendarEvents,
  studentLeaves,
  leaveTypes,
  students,
  biometricData,
  biometricCourseReport,
  departments,
  programs,
  onAddCalendarEvent,
  onAddStudentLeave,
  onDecideStudentLeave,
  onAddBiometricMapping,
  onSyncBiometric,
  onOpenImportSheet,
  onPrintReport,
}: {
  calendarEvents: any[];
  studentLeaves: any[];
  leaveTypes: any[];
  students: any[];
  biometricData: any;
  biometricCourseReport: any[];
  departments: any[];
  programs: any[];
  onAddCalendarEvent: (payload: any) => Promise<void>;
  onAddStudentLeave: (payload: any) => Promise<void>;
  onDecideStudentLeave: (id: string, decision: 'approved' | 'rejected') => Promise<void>;
  onAddBiometricMapping: (payload: any) => Promise<void>;
  onSyncBiometric: () => Promise<void>;
  onOpenImportSheet: (entity: string) => void;
  onPrintReport: (reportType: string) => void;
}) {
  const [evTitle, setEvTitle] = useState('');
  const [evKind, setEvKind] = useState('event');
  const [evStarts, setEvStarts] = useState('2026-09-14');
  const [evEnds, setEvEnds] = useState('2026-09-15');
  const [evDeptId, setEvDeptId] = useState('');
  const [evProgId, setEvProgId] = useState('');
  const [evSemNo, setEvSemNo] = useState('1');

  const [prnSearch, setPrnSearch] = useState('');
  const [lvStudentId, setLvStudentId] = useState('');
  const [lvTypeId, setLvTypeId] = useState('');
  const [lvFrom, setLvFrom] = useState('2026-08-18');
  const [lvTo, setLvTo] = useState('2026-08-19');
  const [lvReason, setLvReason] = useState('');

  const [bioPersonId, setBioPersonId] = useState('');
  const [bioDeviceUserId, setBioDeviceUserId] = useState('EMP-CSE-01A');

  const filteredStudents = (students || []).filter((s) => {
    if (!prnSearch.trim()) return true;
    const q = prnSearch.toLowerCase();
    return (
      String(s.admission_no || '').toLowerCase().includes(q) ||
      String(s.prn || '').toLowerCase().includes(q) ||
      String(s.roll_no || '').toLowerCase().includes(q) ||
      String(s.erp_id || '').toLowerCase().includes(q) ||
      String(s.full_name || '').toLowerCase().includes(q)
    );
  });

  return (
    <div data-testid="ap-calendar-leaves-biometric-panel" className="space-y-6">
      {/* 1. Academic Calendar (Events, Holidays, Exams with Dept/Program/Semester & Color Codes) */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Academic Calendar &amp; Class-wise Events (`academic_calendar_event`)
            </h2>
            <p className="text-xs text-[#5D676E]">
              Color-coded Events, Holidays, and Exams with associated Department, Programme, and Semester No.
            </p>
          </div>
          <Button variant="secondary" onClick={() => onPrintReport('calendar')}>
            Print calendar PDF
          </Button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!evTitle.trim()) return;
            await onAddCalendarEvent({
              title: evTitle.trim(),
              kind: evKind,
              starts_on: evStarts,
              ends_on: evEnds,
              department_id: evDeptId || null,
              program_id: evProgId || null,
              semester_no: evSemNo ? Number(evSemNo) : null,
            });
            setEvTitle('');
          }}
          className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7"
        >
          <input
            type="text"
            required
            value={evTitle}
            onChange={(e) => setEvTitle(e.target.value)}
            placeholder="Event / Holiday title..."
            className="col-span-2 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
          />
          <select
            value={evKind}
            onChange={(e) => setEvKind(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2 py-1.5 text-xs"
          >
            <option value="event">Event</option>
            <option value="holiday">Holiday</option>
            <option value="exam">Exam</option>
            <option value="activity">Activity</option>
          </select>
          <input
            type="date"
            value={evStarts}
            onChange={(e) => setEvStarts(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2 py-1.5 text-xs"
          />
          <input
            type="date"
            value={evEnds}
            onChange={(e) => setEvEnds(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2 py-1.5 text-xs"
          />
          <select
            value={evDeptId}
            onChange={(e) => setEvDeptId(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2 py-1.5 text-xs"
          >
            <option value="">All Depts</option>
            {(departments || []).map((d) => (
              <option key={d.id} value={d.id}>
                {d.code}
              </option>
            ))}
          </select>
          <Button type="submit" variant="primary">
            Add event
          </Button>
        </form>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {(calendarEvents || []).map((ev) => (
            <div
              key={ev.id}
              className="rounded-md border border-[#D5DBD7] bg-[#F4F6F3]/60 p-3 text-xs"
              style={{ borderLeftWidth: '4px', borderLeftColor: ev.color_code || '#1E3A5F' }}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#22272B]">{ev.title}</span>
                <Badge variant={ev.kind === 'holiday' ? 'danger' : ev.kind === 'exam' ? 'attention' : 'info'}>
                  {ev.kind}
                </Badge>
              </div>
              <div className="mt-1 text-[#5D676E]">
                {ev.starts_on_ddmmyyyy} – {ev.ends_on_ddmmyyyy}
              </div>
              <div className="mt-0.5 text-[11px] text-[#1E3A5F]">
                {ev.department_code || 'All Depts'}
                {ev.program_code ? ` · ${ev.program_code}` : ''}
                {ev.semester_no ? ` · Sem ${ev.semester_no}` : ''}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Student Leaves & Approval (PRN / University Number Search + Business Rule 2 Leave Sync) */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Student Leaves &amp; Leave Approval (`student_leave`)
            </h2>
            <p className="text-xs text-[#5D676E]">
              Search by PRN / University Number / Roll No. Approved student leaves automatically display as Leave (L), never Absent (A).
            </p>
          </div>
          <Button variant="secondary" onClick={() => onOpenImportSheet('student_leaves')}>
            Import student leaves CSV
          </Button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const targetStu = lvStudentId || filteredStudents[0]?.id;
            if (!targetStu) return;
            await onAddStudentLeave({
              student_id: targetStu,
              leave_type_id: lvTypeId || leaveTypes?.[0]?.id || null,
              from_date: lvFrom,
              to_date: lvTo,
              reason: lvReason,
              status: 'approved',
            });
            setLvReason('');
          }}
          className="mt-4 grid grid-cols-1 gap-2 rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 sm:grid-cols-6"
        >
          <input
            type="search"
            value={prnSearch}
            onChange={(e) => setPrnSearch(e.target.value)}
            placeholder="Search PRN / Univ No / Roll..."
            aria-label="Search student by PRN or university number"
            className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
          />
          <select
            value={lvStudentId || filteredStudents[0]?.id || ''}
            onChange={(e) => setLvStudentId(e.target.value)}
            className="rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
          >
            {filteredStudents.map((s) => (
              <option key={s.id} value={s.id}>
                {s.roll_no || s.admission_no} {s.prn ? `[PRN: ${s.prn}]` : ''} — {s.full_name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={lvFrom}
            onChange={(e) => setLvFrom(e.target.value)}
            className="rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
          />
          <input
            type="date"
            value={lvTo}
            onChange={(e) => setLvTo(e.target.value)}
            className="rounded border border-[#D5DBD7] bg-white px-2 py-1.5 text-xs"
          />
          <input
            type="text"
            value={lvReason}
            onChange={(e) => setLvReason(e.target.value)}
            placeholder="Leave reason..."
            className="rounded border border-[#D5DBD7] bg-white px-2.5 py-1.5 text-xs"
          />
          <Button type="submit" variant="primary">
            Add approved leave
          </Button>
        </form>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
            <thead>
              <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                <th className="px-3 py-2">Student (Roll / PRN)</th>
                <th className="px-3 py-2">Leave Dates</th>
                <th className="px-3 py-2">Type &amp; Source</th>
                <th className="px-3 py-2">Reason</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Approval</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {(studentLeaves || []).map((lv) => (
                <tr key={lv.id}>
                  <td className="px-3 py-2">
                    <div className="font-semibold text-[#22272B]">{lv.student_name}</div>
                    <div className="text-xs text-[#5D676E]">
                      {lv.roll_no || lv.admission_no} {lv.prn ? `· PRN: ${lv.prn}` : ''}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    {lv.from_date_ddmmyyyy} – {lv.to_date_ddmmyyyy}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {lv.leave_type_label || 'Academic Leave'} ({lv.source})
                  </td>
                  <td className="px-3 py-2 text-xs text-[#5D676E]">{lv.reason || '—'}</td>
                  <td className="px-3 py-2">
                    <Badge
                      variant={
                        lv.status === 'approved'
                          ? 'success'
                          : lv.status === 'rejected'
                          ? 'danger'
                          : 'attention'
                      }
                    >
                      {lv.status}
                    </Badge>
                  </td>
                  <td className="px-3 py-2 text-right">
                    {lv.status === 'pending' && (
                      <div className="inline-flex gap-1.5">
                        <Button variant="primary" onClick={() => onDecideStudentLeave(lv.id, 'approved')}>
                          Approve
                        </Button>
                        <Button variant="secondary" onClick={() => onDecideStudentLeave(lv.id, 'rejected')}>
                          Reject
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

      {/* 3. Biometric Attendance System (Alphanumeric Varchar IDs & Student-wise by Course) */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5DBD7] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Biometric Attendance System &amp; Alphanumeric Device Mapping
            </h2>
            <p className="text-xs text-[#5D676E]">
              Supports Varchar / Alphanumeric Employee &amp; Student IDs (`biometric_user_map`) and syncs `biometric_punch` rows into session attendance.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => onOpenImportSheet('biometric_mappings')}>
              Import biometric CSV
            </Button>
            <Button variant="primary" onClick={onSyncBiometric}>
              Sync biometric punches
            </Button>
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const pid = bioPersonId || students?.[0]?.person_id;
            if (!pid || !bioDeviceUserId.trim()) return;
            await onAddBiometricMapping({
              person_id: pid,
              device_user_id: bioDeviceUserId.trim(),
              context: 'academic',
            });
          }}
          className="mt-4 flex flex-wrap gap-2"
        >
          <select
            value={bioPersonId || students?.[0]?.person_id || ''}
            onChange={(e) => setBioPersonId(e.target.value)}
            className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
          >
            {(students || []).map((s) => (
              <option key={s.id} value={s.person_id}>
                Student: {s.full_name} ({s.admission_no})
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            value={bioDeviceUserId}
            onChange={(e) => setBioDeviceUserId(e.target.value)}
            placeholder="Alphanumeric Device ID (e.g. STU-2026-A01)"
            className="rounded border border-[#D5DBD7] px-3 py-1.5 text-xs"
          />
          <Button type="submit" variant="secondary">
            Save biometric mapping
          </Button>
        </form>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
            <thead>
              <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                <th className="px-3 py-2">Course</th>
                <th className="px-3 py-2">Student</th>
                <th className="px-3 py-2">Alphanumeric Biometric ID</th>
                <th className="px-3 py-2 text-center">Processed Punches</th>
                <th className="px-3 py-2 text-center">Present Sessions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DBD7]">
              {(biometricCourseReport || []).slice(0, 15).map((r, idx) => (
                <tr key={`${r.offering_id}-${r.student_id}-${idx}`}>
                  <td className="px-3 py-2 font-medium">{r.course_code}</td>
                  <td className="px-3 py-2">{r.student_name}</td>
                  <td className="px-3 py-2 font-mono text-xs text-[#1E3A5F]">
                    {r.device_user_id || 'Unmapped'}
                  </td>
                  <td className="px-3 py-2 text-center">{r.biometric_punches_count}</td>
                  <td className="px-3 py-2 text-center font-semibold text-[#1F7A4D]">
                    {r.present_sessions_count}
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

// ============================================================================
// TAB 5 & TAB 6: V3 REPORTS HUB & SETTINGS / NOTIFICATION RULES / TEMPLATES
// ============================================================================

export function ReportsAndSettingsTabs({
  mode,
  selectedReportKey,
  onChangeReportKey,
  reportData,
  proposedCompletion,
  onExportReportCsv,
  onPrintReport,
  settingsBundle,
  onSaveGeneralSettings,
  onSaveRule,
  onSaveNotificationRule,
  onDispatchNotifications,
  onSaveLookup,
  onSaveTemplate,
}: {
  mode: 'reports' | 'settings';
  selectedReportKey: string;
  onChangeReportKey: (key: string) => void;
  reportData: any;
  proposedCompletion: any;
  onExportReportCsv: (key: string) => void;
  onPrintReport: (key: string) => void;
  settingsBundle: any;
  onSaveGeneralSettings: (payload: any) => Promise<void>;
  onSaveRule: (payload: any) => Promise<void>;
  onSaveNotificationRule: (payload: any) => Promise<void>;
  onDispatchNotifications: () => Promise<void>;
  onSaveLookup: (payload: any) => Promise<void>;
  onSaveTemplate: (payload: any) => Promise<void>;
}) {
  const [windowHours, setWindowHours] = useState('48');
  const [notifTrigger, setNotifTrigger] = useState<'absent_today' | 'below_threshold' | 'weekly_summary'>('absent_today');
  const [notifThreshold, setNotifThreshold] = useState('75');
  const [lookupList, setLookupList] = useState<'student_leave_type' | 'syllabus_type' | 'teaching_methodology' | 'course_type'>('student_leave_type');
  const [lookupLabel, setLookupLabel] = useState('');
  const [tmplHeader, setTmplHeader] = useState('');
  const [tmplFooter, setTmplFooter] = useState('');

  if (mode === 'reports') {
    const rows = reportData?.rows || [];
    const cols = rows.length > 0 ? Object.keys(rows[0]).slice(0, 8) : [];

    return (
      <div data-testid="ap-reports-v3-panel" className="space-y-6">
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DBD7] pb-4">
            <div>
              <h2 className="text-base font-semibold text-[#22272B]">
                Academic Planning &amp; Attendance Reports Hub (V3 — Admin View)
              </h2>
              <p className="text-xs text-[#5D676E]">
                {reportData?.calculation_specification || reportData?.remarks}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select academic planning report"
                value={selectedReportKey}
                onChange={(e) => onChangeReportKey(e.target.value)}
                className="rounded-md border border-[#D5DBD7] bg-white px-3 py-1.5 text-sm text-[#22272B]"
              >
                <option value="master_attendance">Master &amp; Department/Group Consolidated Attendance</option>
                <option value="month_wise_attendance">Month-Wise Master Attendance Report</option>
                <option value="defaulters">Defaulter Student Report (with Email History)</option>
                <option value="semester_absent">Semester-Wise Absent Students (Excludes Approved Leave)</option>
                <option value="study_materials">Centralized Study Material Tracking Report</option>
                <option value="cbcs_experiential">CBCS / Elective &amp; Experiential Learning Percentage</option>
              </select>
              <Button variant="secondary" onClick={() => onExportReportCsv(selectedReportKey)}>
                Export CSV
              </Button>
              <Button variant="secondary" onClick={() => onPrintReport(selectedReportKey)}>
                Print PDF
              </Button>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            {rows.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#5D676E]">No rows for selected report filters.</p>
            ) : (
              <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
                <thead>
                  <tr className="border-b border-[#D5DBD7] bg-[#F4F6F3] text-xs font-semibold text-[#5D676E]">
                    {cols.map((c) => (
                      <th key={c} className="px-3 py-2 capitalize">
                        {c.replace(/_/g, ' ')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {rows.map((r: any, idx: number) => (
                    <tr key={idx}>
                      {cols.map((c) => (
                        <td key={c} className="px-3 py-2">
                          {String(r[c] ?? '—')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Proposed vs Completion & Content Beyond Syllabus Report */}
        <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
          <h3 className="text-base font-semibold text-[#22272B]">
            Proposed Planning vs Completion Report &amp; Content Beyond Syllabus
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(proposedCompletion?.by_session_type || []).map((b: any, i: number) => (
              <div key={i} className="rounded border border-[#D5DBD7] bg-[#F4F6F3] p-3 text-xs">
                <div className="font-semibold uppercase text-[#22272B]">{b.session_type}</div>
                <div className="mt-1 text-[#5D676E]">
                  Proposed: <strong>{b.proposed_total}</strong> · Completed:{' '}
                  <strong className="text-[#1F7A4D]">{b.completed_count}</strong> · Cancelled:{' '}
                  <strong className="text-[#B42318]">{b.cancelled_count}</strong>
                </div>
              </div>
            ))}
          </div>
          {(proposedCompletion?.content_beyond_syllabus || []).length > 0 && (
            <div className="mt-4">
              <div className="text-xs font-semibold text-[#1E3A5F]">
                Content Beyond Syllabus Topics ({proposedCompletion.content_beyond_syllabus.length})
              </div>
              <ul className="mt-1.5 space-y-1 text-xs text-[#22272B]">
                {proposedCompletion.content_beyond_syllabus.map((t: any) => (
                  <li key={t.id}>
                    <strong>{t.course_code}:</strong> {t.topic_title}{' '}
                    {t.book_reference ? `(${t.book_reference})` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    );
  }

  const gen = settingsBundle?.general || {};

  return (
    <div data-testid="ap-settings-v3-panel" className="space-y-6">
      {/* 1. V3 Module Access, Auto Syllabus Selection, Name Format, Biometric & SMS Scheduling */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm space-y-4">
        <h2 className="text-base font-semibold text-[#22272B]">
          Settings (V3) — Module Version, Syllabus Selection, Biometric Grace &amp; Attendance Window
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5D676E]">
              Faculty Web App Version Access
            </label>
            <select
              value={gen.faculty_webapp_version || 'v2_and_v3'}
              onChange={(e) => onSaveGeneralSettings({ faculty_webapp_version: e.target.value })}
              className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
            >
              <option value="v2_and_v3">Mandatory V2 + Optional V3 Enabled</option>
              <option value="v2_mandatory">Mandatory V2 Only</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5D676E]">
              Session Creation Syllabus Selection (V3)
            </label>
            <select
              value={gen.syllabus_selection_mode || 'manual'}
              onChange={(e) => onSaveGeneralSettings({ syllabus_selection_mode: e.target.value })}
              className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
            >
              <option value="manual">Manual Topic Selection</option>
              <option value="automatic">Automatic Next Uncovered Topic</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5D676E]">
              Structured Student Name Format
            </label>
            <select
              value={gen.student_name_format || 'last_first_middle'}
              onChange={(e) => onSaveGeneralSettings({ student_name_format: e.target.value })}
              className="w-full rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
            >
              <option value="last_first_middle">SURNAME Firstname Middlename</option>
              <option value="first_last">Firstname Middlename Surname</option>
              <option value="roll_first_last">Roll No — Firstname Surname</option>
            </select>
          </div>
        </div>

        {/* Business Rule 1: Attendance Edit Window Rule */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onSaveRule({
              rule_code: 'attendance_edit_window_hours',
              is_enabled: true,
              value: { hours: Number(windowHours) },
            });
          }}
          className="flex flex-wrap items-end gap-3 border-t border-[#D5DBD7] pt-4"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5D676E]">
              Attendance Edit Window (`academic_rule.attendance_edit_window_hours`)
            </label>
            <input
              type="number"
              min="0"
              value={windowHours}
              onChange={(e) => setWindowHours(e.target.value)}
              className="w-32 rounded border border-[#D5DBD7] px-3 py-1.5 text-sm"
            />
          </div>
          <Button type="submit" variant="primary">
            Enforce edit window (hours)
          </Button>
        </form>
      </section>

      {/* 2. Auto Attendance & Absent Email Notification Rules (Business Rule 3) */}
      <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#22272B]">
              Auto Attendance &amp; Absent Email Notifications (`attendance_notification_rule`)
            </h2>
            <p className="text-xs text-[#5D676E]">
              Dispatches Resend emails, Push notifications, and optional cumulative SMS to students &amp; parents.
            </p>
          </div>
          <Button variant="primary" onClick={onDispatchNotifications}>
            Dispatch attendance alerts now
          </Button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onSaveNotificationRule({
              trigger: notifTrigger,
              threshold_pct: notifTrigger === 'below_threshold' ? Number(notifThreshold) : null,
              recipients: ['student', 'parent'],
              is_active: true,
            });
          }}
          className="flex flex-wrap gap-2"
        >
          <select
            value={notifTrigger}
            onChange={(e) => setNotifTrigger(e.target.value as any)}
            className="rounded border border-[#D5DBD7] px-3 py-1.5 text-xs"
          >
            <option value="absent_today">Absent Today Alert</option>
            <option value="below_threshold">Low Attendance Below Threshold %</option>
            <option value="weekly_summary">Weekly Cumulative Summary</option>
          </select>
          {notifTrigger === 'below_threshold' && (
            <input
              type="number"
              value={notifThreshold}
              onChange={(e) => setNotifThreshold(e.target.value)}
              placeholder="Threshold %"
              className="w-28 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
            />
          )}
          <Button type="submit" variant="secondary">
            Add notification rule
          </Button>
        </form>

        <div className="space-y-1.5">
          {(settingsBundle?.notification_rules || []).map((nr: any) => (
            <div
              key={nr.id}
              className="flex items-center justify-between rounded border border-[#D5DBD7] bg-[#F4F6F3] px-3 py-2 text-xs"
            >
              <span>
                <strong>{nr.trigger}</strong>
                {nr.threshold_pct ? ` (< ${nr.threshold_pct}%)` : ''} · Recipients:{' '}
                {(nr.recipients || []).join(', ')}
              </span>
              <Badge variant={nr.is_active ? 'success' : 'neutral'}>
                {nr.is_active ? 'Active' : 'Disabled'}
              </Badge>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Master Lookups & Editable Report Header / Footer */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-[#22272B]">
            Student Leave Types, Custom Syllabus Types &amp; Teaching Methodologies
          </h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!lookupLabel.trim()) return;
              await onSaveLookup({ list_code: lookupList, label: lookupLabel.trim() });
              setLookupLabel('');
            }}
            className="mt-3 flex flex-wrap gap-2"
          >
            <select
              value={lookupList}
              onChange={(e) => setLookupList(e.target.value as any)}
              className="rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
            >
              <option value="student_leave_type">Student Leave Type</option>
              <option value="syllabus_type">Custom Syllabus Type</option>
              <option value="teaching_methodology">Teaching Methodology</option>
              <option value="course_type">Custom Course Type</option>
            </select>
            <input
              type="text"
              required
              value={lookupLabel}
              onChange={(e) => setLookupLabel(e.target.value)}
              placeholder="New master value..."
              className="flex-1 rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
            />
            <Button type="submit" variant="primary">
              Add
            </Button>
          </form>
        </div>

        <div className="rounded-lg border border-[#D5DBD7] bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-[#22272B]">
            Customize Report Header &amp; Footer (`document_template`)
          </h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveTemplate({
                name: 'Official Academic Planning & Attendance Dossier',
                header_html: tmplHeader || undefined,
                footer_html: tmplFooter || undefined,
              });
            }}
            className="mt-3 space-y-2"
          >
            <input
              type="text"
              value={tmplHeader}
              onChange={(e) => setTmplHeader(e.target.value)}
              placeholder="Custom header HTML ({{institute_name}}, {{report_title}})..."
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={tmplFooter}
              onChange={(e) => setTmplFooter(e.target.value)}
              placeholder="Custom footer HTML ({{printed_timestamp}})..."
              className="w-full rounded border border-[#D5DBD7] px-2.5 py-1.5 text-xs"
            />
            <Button type="submit" variant="secondary">
              Save header &amp; footer
            </Button>
          </form>
        </div>
      </section>
    </div>
  );
}
