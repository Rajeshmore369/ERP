'use client';

import React, { useEffect, useState } from 'react';
import { TopBar } from '@campus-erp/ui';

export default function StudentAndParentLayout({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const [pathname, setPathname] = useState('');
  const [admissionsEnabled, setAdmissionsEnabled] = useState(true);
  const [formsEnabled, setFormsEnabled] = useState(true);
  const [feesEnabled, setFeesEnabled] = useState(true);
  const [syllabusEnabled, setSyllabusEnabled] = useState(true);
  const [academicPlanningEnabled, setAcademicPlanningEnabled] = useState(true);
  const [onlineExamEnabled, setOnlineExamEnabled] = useState(true);
  const [assignmentsEnabled, setAssignmentsEnabled] = useState(true);
  const [resultAnalysisEnabled, setResultAnalysisEnabled] = useState(true);
  const [peerLearningEnabled, setPeerLearningEnabled] = useState(false);
  const [mentoringEnabled, setMentoringEnabled] = useState(false);
  const [autonomousExamEnabled, setAutonomousExamEnabled] = useState(false);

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
          setAdmissionsEnabled(allCodes.includes('admissions'));
          setFormsEnabled(allCodes.includes('forms'));
          setFeesEnabled(allCodes.includes('fees'));
          setSyllabusEnabled(allCodes.includes('syllabus'));
          setAcademicPlanningEnabled(allCodes.includes('academic_planning'));
          setOnlineExamEnabled(allCodes.includes('online_exam'));
          setAssignmentsEnabled(allCodes.includes('assignments'));
          setResultAnalysisEnabled(allCodes.includes('result_analysis'));
          setPeerLearningEnabled(allCodes.includes('peer_learning'));
          setMentoringEnabled(allCodes.includes('mentoring'));
          setAutonomousExamEnabled(allCodes.includes('autonomous_exam'));
        }
      })
      .catch(() => {});
  }, []);

  const handleLogout = async () => {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  };

  const navLinks = [
    ...(admissionsEnabled ? [{ href: '/student-profile', label: 'My Profile (Student Web)' }] : []),
    ...(feesEnabled
      ? [
          { href: '/student-fees', label: 'Fees & Online Payment' },
          { href: '/student-app-fees', label: 'Student & Parent App Fees' },
        ]
      : []),
    ...(formsEnabled ? [{ href: '/learner-forms', label: 'Learner Forms' }] : []),
    ...(syllabusEnabled ? [{ href: '/student-syllabus', label: 'Syllabus & CO/LO' }] : []),
    ...(academicPlanningEnabled
      ? [
          { href: '/student-academic-planning', label: 'Attendance & Academic Planning' },
          { href: '/parent-academic-planning', label: 'Parent Attendance View' },
        ]
      : []),
    ...(onlineExamEnabled
      ? [
          { href: '/student-online-exam', label: 'Online Exams (Student Web)' },
          { href: '/student-app-online-exam', label: 'Online Exams (Student App)' },
        ]
      : []),
    ...(assignmentsEnabled
      ? [
          { href: '/student-assignments', label: 'Assignments (Student Web)' },
          { href: '/student-app-assignments', label: 'Assignments (Student App)' },
        ]
      : []),
    ...(resultAnalysisEnabled
      ? [
          { href: '/student-results', label: 'Results (Student Web)' },
          { href: '/student-app-result-analysis', label: 'Result Analysis (Student App)' },
          { href: '/parent-result-analysis', label: 'Result Analysis (Parent App)' },
        ]
      : []),
    ...(peerLearningEnabled
      ? [{ href: '/student-peer-learning', label: 'Peer Learning (Student App)' }]
      : []),
    ...(mentoringEnabled
      ? [
          { href: '/student-mentoring', label: 'Mentoring (Student Web)' },
          { href: '/student-app-mentoring', label: 'Mentoring (Student App)' },
        ]
      : []),
    ...(autonomousExamEnabled
      ? [{ href: '/student-autonomous-exam', label: 'Exam Office (Student Web)' }]
      : []),
    { href: '/student-notices', label: 'Notice Board (Student Web)' },
    { href: '/student-app-notices', label: 'Student App View' },
    { href: '/parent-notices', label: 'Parent App View' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F3]">
      <TopBar
        userName={user?.displayName || 'Student & Parent Portal'}
        userRole={user?.roles?.[0] || 'Student'}
        collegeName="Campus ERP"
        onLogout={handleLogout}
      />
      <nav
        aria-label="Student and parent portal navigation"
        className="bg-[#23362F] text-white px-4 sm:px-8 py-2.5 flex flex-wrap items-center gap-2 text-xs sm:text-sm"
      >
        <span className="font-semibold text-[#E3A21A] mr-2">Student & Parent Portal</span>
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
