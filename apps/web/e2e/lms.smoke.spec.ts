import { test, expect } from '@playwright/test';

async function attachLmsMocks(page: any, collegeLabel: 'Autonomous' | 'Affiliated') {
  const tag = collegeLabel === 'Autonomous' ? 'DAIT' : 'DAASC';
  const partnerTag = collegeLabel === 'Autonomous' ? 'DAASC' : 'DAIT';
  const deptCode = collegeLabel === 'Autonomous' ? 'CSE' : 'IT';

  await page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Dean Academics (${collegeLabel})`,
        roles: ['College admin'],
      }),
    });
  });

  await page.route('**/api/v1/me/navigation', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        suites: [
          {
            suite: 'academics',
            label: 'Academics & Learning',
            modules: [
              { code: 'lms', name: 'Learning management', path: '/lms' },
            ],
          },
        ],
      }),
    });
  });

  const sampleCourse = {
    id: '101',
    offering_id: '5',
    title: `${tag} Cloud Native Microservices & Distributed Systems`,
    description: 'Sequenced OBE digital course with audio, video, notes PDF, URL, and auto-graded tests.',
    owner_id: '7',
    owner_name: 'Prof. Meera Nair',
    department_name: `Department of ${deptCode}`,
    academic_course_code: `${deptCode}-502`,
    academic_course_title: 'Distributed Systems',
    is_published: true,
    visibility: 'public',
    public_slug: `${tag.toLowerCase()}-cloud-native`,
    public_url: `/public/courses/${tag.toLowerCase()}-cloud-native`,
    qr_svg: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#FFFFFF"/><rect x="12" y="12" width="24" height="24" fill="#22272B"/></svg>',
    self_enrol: true,
    certificate_template_id: '1',
    has_active_approvers: true,
    units_count: 2,
    contents_count: 5,
    linked_syllabus_units_count: 2,
    learners_count: 18,
    avg_rating: '4.90',
    config: {
      sequential_unlock: true,
      disable_download: true,
      watermark_enabled: true,
      max_attempts: 3,
      is_addon_certificate_program: true,
      is_platform_product_training: true,
    },
    modules: [
      {
        id: '201',
        lms_course_id: '101',
        seq: 1,
        title: 'Distributed Consensus & Raft',
        syllabus_links: [{ lms_module_id: '201', syllabus_unit_id: '1', syllabus_unit_title: 'Raft Consensus' }],
        contents: [
          {
            id: '301',
            module_id: '201',
            seq: 1,
            kind: 'audio',
            display_kind: 'audio',
            title: 'Podcast 01: Raft Leader Election Audio',
            file_name: 'raft_podcast.mp3',
            approval_status: 'approved',
            is_live_for_learners: true,
          },
          {
            id: '302',
            module_id: '201',
            seq: 2,
            kind: 'document',
            display_kind: 'file',
            title: 'Unit 1 Study Notes Reference PDF',
            file_name: 'distributed_notes.pdf',
            approval_status: 'approved',
            is_live_for_learners: true,
          },
          {
            id: '303',
            module_id: '201',
            seq: 3,
            kind: 'quiz',
            display_kind: 'test',
            title: 'Unit 1 Mastery Test',
            questions_count: 2,
            max_marks: '10.00',
            approval_status: 'approved',
            is_live_for_learners: true,
          },
        ],
      },
    ],
    linked_syllabus_units: [
      {
        lms_module_id: '201',
        lms_module_title: 'Distributed Consensus & Raft',
        course_code: `${deptCode}-502`,
        syllabus_unit_id: '1',
        syllabus_unit_seq: 1,
        syllabus_unit_title: 'Raft Consensus',
      },
    ],
    collaborators: [],
    ratings_summary: { ratings_count: 6, avg_rating: '4.90' },
    inactive_learners: [],
  };

  await page.route('**/api/v1/lms/dashboard*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          total_courses: 3,
          published_courses: 3,
          total_units: 4,
          total_contents: 8,
          pending_approvals_count: 1,
          approved_contents_count: 7,
          total_enrollments: 24,
          completed_enrollments: 15,
          certificates_issued: 12,
          badges_awarded: 15,
          avg_rating: '4.90',
          approved_collaborations: 1,
        },
        sections: {
          public_courses: [sampleCourse],
          my_courses: [sampleCourse],
          my_learnings: [
            {
              enrollment_id: '501',
              lms_course_id: '101',
              title: sampleCourse.title,
              progress_pct: '100.00',
              points: 60,
            },
          ],
          global_courses: [sampleCourse],
          institute_courses: [sampleCourse],
        },
        security_compliance: {
          student_side: {
            status: 'enforced',
            controls: ['Dynamic student identity watermark overlay on Notes PDF & video player'],
          },
          faculty_side: {
            status: 'enforced',
            controls: ['Mandatory unit approval workflow gate when LMS approvers are assigned'],
          },
        },
        tutorial_steps: [
          {
            step: 1,
            title: 'Create Course & Link Multiple Academic Syllabus Units',
            detail: 'Build Institute, Public QR, and Global courses.',
          },
        ],
        supported_formats: {
          audio: { maxLabel: '50 MB' },
          video: { maxLabel: '250 MB' },
          file: { maxLabel: '25 MB' },
        },
        page_numbering_notice:
          'Automatic continuous page numbering is not supported for Course File Template Export; section-wise unit indexing is generated instead.',
        report_catalog: [
          {
            code: 'academic_year_course_count',
            title: 'Academic year-wise / date-wise Course Count Report',
            description: 'Course counts by academic year and visibility.',
            columns: ['academic_year', 'visibility', 'total_courses', 'published_courses'],
          },
          {
            code: 'learners_by_course_id',
            title: 'Get Learners List by Course Id',
            description: 'Complete learner roster by course ID.',
            columns: ['enrollment_id', 'learner_name', 'progress_pct'],
          },
        ],
        lookups: {
          departments: [{ id: '1', code: deptCode, name: `Department of ${deptCode}` }],
          employees: [{ id: '7', person_id: '17', employee_code: 'FAC-01', full_name: 'Prof. Meera Nair' }],
          students: [{ id: '11', person_id: '21', admission_no: `${tag}-001`, full_name: 'Riya Sharma' }],
          offerings: [{ id: '5', course_code: `${deptCode}-502`, course_title: 'Distributed Systems', term_name: 'Semester 5' }],
          syllabus_units: [{ id: '1', course_code: `${deptCode}-502`, seq: 1, title: 'Raft Consensus' }],
          users: [{ id: '1', username: 'dean@college.edu', full_name: 'Dr. Vikram Dean' }],
          roles: [{ id: '1', name: 'College admin' }],
          certificate_templates: [{ id: '1', name: 'Official LMS Completion Certificate' }],
          partner_institutions: [{ id: '2', code: partnerTag, name: `Partner College ${partnerTag}` }],
        },
      }),
    });
  });

  await page.route('**/api/v1/lms/courses/101/preview', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        course_id: '101',
        title: sampleCourse.title,
        hidden_unapproved_contents_count: 0,
        restrictions: {
          sequential_unlock: true,
          disable_download: true,
          watermark_text: `Dean Academics (${tag})`,
        },
        modules: [
          {
            id: '201',
            seq: 1,
            title: 'Distributed Consensus & Raft',
            contents: [
              {
                id: '302',
                kind: 'document',
                display_kind: 'file',
                title: 'Unit 1 Study Notes Reference PDF',
                file_name: 'distributed_notes.pdf',
                mobile_pdf_viewer: {
                  enabled: true,
                  watermark_text: `Dean Academics (${tag})`,
                },
              },
            ],
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/lms/courses/101', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(sampleCourse),
    });
  });

  await page.route('**/api/v1/lms/courses*', async (route: any) => {
    if (route.request().url().includes('/courses/101')) return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [sampleCourse], total: 1 }),
    });
  });

  await page.route('**/api/v1/lms/contents*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '309',
            course_title: sampleCourse.title,
            module_seq: 2,
            module_title: 'Service Mesh & Chaos Testing',
            kind: 'link',
            display_kind: 'url',
            title: 'Chaos Engineering Guide',
            owner_name: 'Prof. Meera Nair',
            approval_status: 'pending',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/lms/approvers*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [{ id: '1', level: 1, approver_user_name: 'Dr. Vikram Dean', subject_type: 'lms_content' }],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/lms/collaboration-requests*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '701',
            direction: 'receiver',
            sender_institution_name: `Partner College ${partnerTag}`,
            receiver_institution_name: `${tag} College`,
            course_title: `${partnerTag} Shared Quantum Computing Course`,
            status: 'pending',
            created_on_display: '15/12/2026',
          },
        ],
        summary: { receiver_pending: 1, sender_approved: 1 },
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/lms/employee-learnings*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '801',
            lms_course_id: '101',
            course_title: 'Campus ERP Digital Pedagogy & OBE Faculty Mastery Training',
            is_platform_product_training: true,
            employee_name: 'Prof. Arjun Kulkarni',
            employee_code: 'FAC-02',
            department_name: `Department of ${deptCode}`,
            instructor_name: 'Prof. Meera Nair',
            due_on_display: '31/01/2027',
            enrollment_id: '501',
            progress_pct: '100.00',
            first_attempt_score: '5.00',
            second_attempt_score: '7.50',
            third_attempt_score: '10.00',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/lms/enrollments/501/assessments', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        enrollment: {
          id: '501',
          learner_name: 'Prof. Arjun Kulkarni',
          course_title: 'Campus ERP Digital Pedagogy & OBE Faculty Mastery Training',
          progress_pct: '100.00',
        },
        assessments: [
          {
            content_id: '303',
            test_title: 'OBE Certification Mastery Assessment',
            max_marks: '10.00',
            best_score: '10.00',
            passed: true,
            first_attempt: { score: '5.00' },
            second_attempt: { score: '7.50' },
            third_attempt: { score: '10.00' },
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/lms/certificates*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        overview: { total_designs: 1, active_designs: 1, inactive_designs: 0 },
        data: [
          {
            id: '1',
            name: `${tag} Official LMS Course Completion Certificate`,
            page_size: 'A4',
            orientation: 'landscape',
            is_default: true,
            is_active: true,
            linked_courses_count: 3,
            issued_certificates_count: 12,
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/lms/reports/*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        report_code: 'academic_year_course_count',
        title: 'Academic year-wise / date-wise Course Count Report',
        description: 'Course counts by academic year.',
        columns: ['academic_year', 'visibility', 'total_courses', 'published_courses'],
        rows: [{ academic_year: '2026-27', visibility: 'public', total_courses: 3, published_courses: 3 }],
      }),
    });
  });

  await page.route('**/api/v1/lms/self-service/courses*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: { enrolled_count: 1, completed_count: 1, available_to_enroll_count: 1, badges_count: 2 },
        badges: [{ id: '1', badge_code: 'CAMPUS_ERP_CERTIFIED_EDUCATOR' }],
        courses: [
          {
            id: '101',
            title: sampleCourse.title,
            description: sampleCourse.description,
            instructor_name: 'Prof. Meera Nair',
            units_count: 2,
            live_contents_count: 5,
            is_enrolled: true,
            enrollment_id: '501',
            progress_pct: '100.00',
            points: 60,
            can_download_certificate: true,
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/lms/self-service/enrollments/501/certificate', async (route: any) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        certificate_no: 'LMSC-00001',
        rendered_html: `<div><h2>Certificate of Course Completion</h2><p>Certificate No: LMSC-00001 — ${sampleCourse.title}</p></div>`,
        pdf_base64: Buffer.from('%PDF-1.4 cert', 'utf8').toString('base64'),
      }),
    });
  });
}

for (const collegeType of ['Autonomous', 'Affiliated'] as const) {
  test.describe(`Prompt 29: Learning management smoke suite (${collegeType} college)`, () => {
    test(`opens Admin LMS screens (Dashboard QR, Course Workspace & Mobile PDF, Approvals, Collaboration, Employee Learnings 3-attempts, Certificates, Reports) and Staff My Learning for ${collegeType} college`, async ({
      page,
    }) => {
      await attachLmsMocks(page, collegeType);
      const tag = collegeType === 'Autonomous' ? 'DAIT' : 'DAASC';

      // 1. Admin Dashboard (QR Code, Tutorial, Security & Compliance)
      await page.goto('/lms');
      await expect(page.getByRole('heading', { name: 'Learning management' })).toBeVisible();
      await expect(page.getByTestId('lms-dashboard-tab')).toBeVisible();
      await expect(page.getByTestId('public-courses-qr-gallery')).toContainText(
        `${tag} Cloud Native Microservices`
      );
      await expect(page.getByTestId('lms-security-compliance-cards')).toContainText(
        'Student side – security and compliance enhancement'
      );

      // View Tutorial drawer
      await page.getByRole('button', { name: 'View tutorial' }).click();
      await expect(page.getByTestId('lms-tutorial-drawer')).toContainText('Step 1');
      await page.getByRole('button', { name: 'Close' }).click();

      // 2. Created Courses & Course Workspace + Mobile Notes PDF Viewer
      await page.getByRole('tab', { name: 'Created courses' }).click();
      await expect(page.getByTestId('lms-page-numbering-notice')).toContainText('page numbering');
      await page.getByRole('button', { name: 'Open course workspace' }).first().click();
      await expect(page.getByTestId('lms-course-workspace')).toBeVisible();
      await page.getByRole('tab', { name: 'Course preview & mobile PDF' }).click();
      await expect(page.getByTestId('mobile-notes-pdf-viewer')).toContainText('distributed_notes.pdf');

      // 3. Course Unit Approval & Manage Approver
      await page.getByRole('tab', { name: 'Course unit approval & approvers' }).click();
      await expect(page.getByTestId('lms-approvals-tab')).toContainText('Chaos Engineering Guide');
      await expect(page.getByTestId('lms-manage-approver-section')).toContainText('Dr. Vikram Dean');

      // 4. Institute Collaboration
      await page.getByRole('tab', { name: 'Institute collaboration' }).click();
      await expect(page.getByTestId('lms-collaboration-tab')).toContainText('Shared Quantum Computing Course');

      // 5. Employee's Learnings & First / Second / Third Attempt Drawer
      await page.getByRole('tab', { name: "Employee's learnings" }).click();
      await expect(page.getByTestId('lms-employee-learnings-tab')).toContainText('Prof. Arjun Kulkarni');
      await page.getByRole('button', { name: 'View assessment' }).first().click();
      await expect(page.getByTestId('learner-attempts-drawer')).toContainText('First attempt');
      await expect(page.getByTestId('learner-attempts-drawer')).toContainText('10.00');
      await page.getByRole('button', { name: 'Close' }).click();

      // 6. Certificates & Designs + Reports (at 360px phone width)
      await page.setViewportSize({ width: 360, height: 780 });
      await page.getByRole('tab', { name: 'Certificates & designs' }).click();
      await expect(page.getByTestId('lms-certificates-tab')).toContainText('Official LMS Course Completion Certificate');

      await page.getByRole('tab', { name: 'Reports (16)' }).click();
      await expect(page.getByTestId('lms-reports-tab')).toContainText('2026-27');

      // 7. Staff Self-Service Web: My Learning (/my-learning)
      await page.goto('/my-learning');
      await expect(page.getByTestId('staff-my-learning-page')).toBeVisible();
      await expect(page.getByText(`${tag} Cloud Native Microservices`)).toBeVisible();
      await page.getByRole('button', { name: 'Download completion certificate' }).click();
      await expect(page.getByTestId('my-learning-certificate-modal')).toContainText('LMSC-00001');
    });
  });
}
