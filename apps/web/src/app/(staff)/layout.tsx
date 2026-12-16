'use client';

import React, { useEffect, useState } from 'react';
import { TopBar } from '@campus-erp/ui';

export default function StaffSelfServiceLayout({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const [pathname, setPathname] = useState('');
  const [academicPlanningEnabled, setAcademicPlanningEnabled] = useState(true);
  const [onlineExamEnabled, setOnlineExamEnabled] = useState(true);
  const [resultAnalysisEnabled, setResultAnalysisEnabled] = useState(true);
  const [lmsEnabled, setLmsEnabled] = useState(false);
  const [peerLearningEnabled, setPeerLearningEnabled] = useState(false);
  const [mentoringEnabled, setMentoringEnabled] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setPathname(window.location.pathname);
    }
    fetch('/api/v1/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((u) => {
        if (u) setUser(u);
      })
      .catch(() => {});
    fetch('/api/v1/me/navigation')
      .then((r) => (r.ok ? r.json() : null))
      .then((nav) => {
        if (nav?.suites) {
          const allCodes = nav.suites.flatMap((s: any) => (s.modules || []).map((m: any) => m.code));
          setAcademicPlanningEnabled(allCodes.includes('academic_planning'));
          setOnlineExamEnabled(allCodes.includes('online_exam'));
          setResultAnalysisEnabled(allCodes.includes('result_analysis'));
          setLmsEnabled(allCodes.includes('lms'));
          setPeerLearningEnabled(allCodes.includes('peer_learning'));
          setMentoringEnabled(allCodes.includes('mentoring'));
        }
      })
      .catch(() => {});
  }, []);

  const handleLogout = async () => {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  };

  const navLinks = [
    ...(academicPlanningEnabled
      ? [{ href: '/faculty-academic-planning', label: 'Academic Planning & Attendance' }]
      : []),
    ...(onlineExamEnabled
      ? [{ href: '/faculty-online-exam', label: 'Online Exams (Faculty App)' }]
      : []),
    ...(resultAnalysisEnabled
      ? [{ href: '/faculty-result-analysis', label: 'Result Analysis (Faculty)' }]
      : []),
    ...(lmsEnabled ? [{ href: '/my-learning', label: 'My Learning' }] : []),
    ...(peerLearningEnabled ? [{ href: '/my-peer-posts', label: 'My Peer Posts' }] : []),
    ...(mentoringEnabled ? [{ href: '/my-mentees', label: 'My Mentees' }] : []),
    { href: '/all-students', label: 'All Students' },
    { href: '/department-students', label: 'Department Students' },
    { href: '/student-details-settings', label: 'Student Settings' },
    { href: '/faculty-students', label: 'Faculty App View' },
    { href: '/faculty-syllabus', label: 'Syllabus & CO Ordering' },
    { href: '/faculty-notices', label: 'Notice Board (Faculty)' },
    { href: '/faculty-help-desk', label: 'Help Desk (Faculty)' },
    { href: '/employee-self-service', label: 'Employee Self-Service' },
    { href: '/budget-requests', label: 'My Budget Requests' },
    { href: '/personalise', label: 'Personalise' },
    { href: '/student-details', label: 'Student Details (Admin)' },
    { href: '/notice-board', label: 'Notice Board (Admin)' },
    { href: '/help-desk', label: 'Help Desk (Admin)' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F3]">
      <TopBar
        userName={user?.displayName || 'Faculty & Staff Portal'}
        userRole={user?.roles?.[0] || 'Staff Self-Service'}
        collegeName="Campus ERP"
        onLogout={handleLogout}
      />
      <nav
        aria-label="Staff self-service navigation"
        className="bg-[#23362F] text-white px-4 sm:px-8 py-2.5 flex flex-wrap items-center gap-2 text-xs sm:text-sm"
      >
        <span className="font-semibold text-[#E3A21A] mr-2">Staff Portal</span>
        {navLinks.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className={`px-3 py-1.5 rounded transition-colors ${
              pathname === link.href
                ? 'bg-[#34503F] text-white font-medium'
                : 'text-white/85 hover:bg-[#34503F]/60 hover:text-white'
            }`}
          >
            {link.label}
          </a>
        ))}
      </nav>
      <main className="flex-1 w-full max-w-6xl mx-auto p-4 sm:p-6 md:p-8">{children}</main>
    </div>
  );
}
