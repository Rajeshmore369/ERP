import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { ownerPool, closePools } from './connection.js';

export async function seedDemoColleges(): Promise<void> {
  const client = await ownerPool.connect();
  try {
    console.log('Seeding Campus ERP demo platform data...');

    // 1. Seed Platform Operator
    await client.query(`
      INSERT INTO platform_operator (email, full_name, role, is_active)
      VALUES ('operator@platform.local', 'Platform Superadmin', 'owner', true)
      ON CONFLICT (email) DO NOTHING
    `);

    // 1b. Seed Platform Announcements (platform-owned, visible across colleges)
    const platformAnnouncements = [
      {
        title: 'Academic Year 2026-27 NAAC & NIRF Readiness Toolkit Released',
        body: 'Updated IQAC templates, outcome-based attainment calculators, and automated SSR exports are now available for all institutions.',
        link: '/institute-settings',
        audience: ['admin', 'faculty'],
      },
      {
        title: 'Scheduled Platform Maintenance & Security Update',
        body: 'Zero-downtime database security patches and Razorpay webhook v2 support will roll out this Sunday 02:00-03:00 IST.',
        link: '/access-management',
        audience: ['admin', 'faculty', 'student'],
      },
      {
        title: 'NEP 2020 Credit Bank (ABC ID) Integration Guide',
        body: 'Colleges can now validate Academic Bank of Credits (ABC) IDs directly from Student Details and Exam Office screens.',
        link: '/dashboard',
        audience: ['admin', 'faculty', 'student'],
      },
    ];
    for (const ann of platformAnnouncements) {
      const exists = await client.query('SELECT id FROM platform_announcement WHERE title = $1 LIMIT 1', [ann.title]);
      if (exists.rows.length === 0) {
        await client.query(
          `INSERT INTO platform_announcement (title, body, link, audience, starts_at, ends_at)
           VALUES ($1, $2, $3, $4, now() - interval '1 day', now() + interval '90 days')`,
          [ann.title, ann.body, ann.link, ann.audience]
        );
      }
    }

    // 2. Demo College A: Autonomous College
    const colleges = [
      {
        code: 'demo_auto',
        name: 'Demo Autonomous Institute of Technology',
        type: 'autonomous_college',
        affiliation: 'Autonomous - Affiliated to State Technological University',
        host: 'demo-auto.localhost',
        adminEmail: 'admin@demo-auto.edu',
        adminFirst: 'Aarav',
        adminLast: 'Sharma',
        deptCode: 'CSE',
        deptName: 'Computer Science & Engineering',
        progCode: 'BTECH-CSE',
        progName: 'Bachelor of Technology in Computer Science',
      },
      {
        code: 'demo_aff',
        name: 'Demo Affiliated Arts & Science College',
        type: 'affiliated_college',
        affiliation: 'Affiliated to National Central University',
        host: 'demo-aff.localhost',
        adminEmail: 'admin@demo-aff.edu',
        adminFirst: 'Priya',
        adminLast: 'Patel',
        deptCode: 'IT',
        deptName: 'Information Technology',
        progCode: 'BSC-IT',
        progName: 'Bachelor of Science in Information Technology',
      },
    ];

    const defaultPasswordHash = await bcrypt.hash('Password@123', 10);

    for (const c of colleges) {
      console.log(`Seeding college: ${c.name} (${c.host})...`);

      // Institution
      const instRes = await client.query(`
        INSERT INTO institution (code, name, type, affiliation, status)
        VALUES ($1, $2, $3, $4, 'active')
        ON CONFLICT (code) DO UPDATE SET name = $2
        RETURNING id
      `, [c.code, c.name, c.type, c.affiliation]);
      const instId = instRes.rows[0].id;

      // Set current institution context so defaults and foreign keys resolve automatically
      await client.query("SELECT set_config('app.institution_id', $1, false)", [instId.toString()]);

      // Tenant Domain
      await client.query(`
        INSERT INTO tenant_domain (institution_id, hostname, is_primary)
        VALUES ($1, $2, true)
        ON CONFLICT (hostname) DO NOTHING
      `, [instId, c.host]);

      // Update Institution Address
      await client.query(`
        UPDATE institution
        SET address = '{"line1": "Campus Road, Knowledge Park", "city": "Bengaluru", "state": "Karnataka", "pincode": "560001", "country": "India"}'::jsonb
        WHERE id = $1
      `, [instId]);

      // Institution Profile with rich seed
      const shortName = c.code === 'demo_auto' ? 'DAIT' : 'DAASC';
      const aisheCode = c.code === 'demo_auto' ? 'AISHE-C-10294' : 'AISHE-C-20481';
      await client.query(`
        INSERT INTO institution_profile (
          institution_id, short_name, institute_code, vision, mission, phone, email, website, established_year, extra
        )
        VALUES (
          $1, $2, $3,
          'To be a globally recognized center of academic excellence, research and holistic societal development.',
          'Nurturing skilled professionals, ethical leaders, and critical thinkers through value-based higher education.',
          '+91 9876543210', $4, 'https://' || $5, 1998,
          '{"secondary_logo_file_id": null, "accreditation_grade": "A++", "summary_notes": "Premier Autonomous College"}'::jsonb
        )
        ON CONFLICT (institution_id) DO UPDATE SET
          short_name = $2,
          institute_code = $3,
          vision = 'To be a globally recognized center of academic excellence, research and holistic societal development.',
          mission = 'Nurturing skilled professionals, ethical leaders, and critical thinkers through value-based higher education.',
          phone = '+91 9876543210',
          email = $4,
          website = 'https://' || $5,
          established_year = 1998
      `, [instId, shortName, aisheCode, c.adminEmail, c.host]);

      // Campus Buildings
      await client.query(`
        INSERT INTO campus_building (institution_id, name, floors)
        VALUES
          ($1, 'Main Academic Block', 4),
          ($1, 'Science & Engineering Tower', 5),
          ($1, 'Administrative Central Complex', 2)
        ON CONFLICT (institution_id, name) DO NOTHING
      `, [instId]);

      // Academic Year
      const currentYear = new Date().getFullYear();
      const ayRes = await client.query(`
        INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
        VALUES ($1, $2, $3, $4, true)
        ON CONFLICT (institution_id, label) DO UPDATE SET is_current = true
        RETURNING id
      `, [instId, `${currentYear}-${(currentYear + 1).toString().slice(-2)}`, `${currentYear}-06-01`, `${currentYear + 1}-05-31`]);
      const ayId = ayRes.rows[0].id;

      // Term
      const termRes = await client.query(`
        INSERT INTO term (academic_year_id, name, seq, starts_on, ends_on)
        VALUES ($1, 'Semester 1', 1, $2, $3)
        RETURNING id
      `, [ayId, `${currentYear}-06-01`, `${currentYear}-11-30`]);
      const termId = termRes.rows[0].id;

      // Department
      const deptRes = await client.query(`
        INSERT INTO department (institution_id, code, name, kind)
        VALUES ($1, $2, $3, 'academic')
        ON CONFLICT (institution_id, code) DO UPDATE SET name = $3
        RETURNING id
      `, [instId, c.deptCode, c.deptName]);
      const deptId = deptRes.rows[0].id;

      // Additional Departments (active & inactive)
      const mechDeptRes = await client.query(`
        INSERT INTO department (institution_id, code, name, kind, is_active)
        VALUES ($1, 'MECH', 'Mechanical Engineering', 'academic', true)
        ON CONFLICT (institution_id, code) DO UPDATE SET is_active = true
        RETURNING id
      `, [instId]);
      const mechDeptId = mechDeptRes.rows[0].id;

      const adminDeptRes = await client.query(`
        INSERT INTO department (institution_id, code, name, kind, is_active)
        VALUES ($1, 'ADMIN', 'General Administration', 'administrative', true)
        ON CONFLICT (institution_id, code) DO UPDATE SET is_active = true
        RETURNING id
      `, [instId]);

      const inactiveDeptRes = await client.query(`
        INSERT INTO department (institution_id, code, name, kind, is_active)
        VALUES ($1, 'ARCHIVED_MIN', 'Mining Technology (Discontinued)', 'academic', false)
        ON CONFLICT (institution_id, code) DO UPDATE SET is_active = false
        RETURNING id
      `, [instId]);

      // Primary Program
      const progRes = await client.query(`
        INSERT INTO program (department_id, code, name, level, duration_terms, sanctioned_intake, is_active, institution_id)
        VALUES ($1, $2, $3, 'ug', 8, 120, true, $4)
        RETURNING id
      `, [deptId, c.progCode, c.progName, instId]);
      const progId = progRes.rows[0].id;

      // Additional Programs (active & inactive)
      await client.query(`
        INSERT INTO program (department_id, code, name, level, duration_terms, sanctioned_intake, is_active, institution_id)
        VALUES
          ($1, 'MTECH-CSE', 'Master of Technology in Computer Science', 'pg', 4, 30, true, $2),
          ($3, 'BTECH-MECH', 'Bachelor of Technology in Mechanical Engineering', 'ug', 8, 60, true, $2),
          ($1, 'DIP-LEGACY', 'Legacy Certificate in Computing (Discontinued)', 'certificate', 2, 0, false, $2)
        ON CONFLICT DO NOTHING
      `, [deptId, instId, mechDeptId]);

      // Document Template: Letterhead and Report Header/Footer
      await client.query(`
        INSERT INTO document_template (
          institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
        )
        VALUES (
          $1, 'institute_settings', 'report_header_footer', 'Official College Letterhead',
          'A4', 'portrait',
          '<div class="letterhead-body">{{content}}</div>',
          jsonb_build_object(
            'header_html', '<header class="report-header" style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #23362F; padding-bottom:12px;"><div class="logo">{{institute_logo}}</div><div class="title" style="text-align:center;"><h1 style="margin:0; font-size:18px; color:#23362F;">{{institute_name}}</h1><p style="margin:2px 0; font-size:11px; color:#5D676E;">{{institute_code}} | {{institute_address}}</p><p style="margin:0; font-size:10px; color:#1E3A5F;">{{institute_website}} | {{institute_phone}}</p></div><div class="secondary-logo">{{secondary_logo}}</div></header>',
            'footer_html', '<footer class="report-footer" style="text-align:center; border-top:1px solid #D5DBD7; padding-top:6px; font-size:10px; color:#5D676E;"><span>Generated by Campus ERP | Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></footer>'
          ),
          true,
          ARRAY['institute_name', 'institute_code', 'institute_address', 'institute_phone', 'institute_website', 'institute_logo', 'secondary_logo', 'institute_banner', 'content']
        )
        ON CONFLICT DO NOTHING
      `, [instId]);

      // Batch
      const batchRes = await client.query(`
        INSERT INTO batch (program_id, start_year, end_year)
        VALUES ($1, $2, $3)
        RETURNING id
      `, [progId, currentYear, currentYear + 4]);
      const batchId = batchRes.rows[0].id;

      // Section
      const secRes = await client.query(`
        INSERT INTO section (batch_id, term_id, name)
        VALUES ($1, $2, 'Division A')
        RETURNING id
      `, [batchId, termId]);
      const sectionId = secRes.rows[0].id;

      // College Admin Person & User
      let personRes = await client.query('SELECT id FROM person WHERE email = $1 LIMIT 1', [c.adminEmail]);
      let personId = personRes.rows[0]?.id;
      if (!personId) {
        const newPerson = await client.query(`
          INSERT INTO person (first_name, last_name, email, phone)
          VALUES ($1, $2, $3, '+91 9999900001')
          RETURNING id
        `, [c.adminFirst, c.adminLast, c.adminEmail]);
        personId = newPerson.rows[0].id;
      }

      const userRes = await client.query(`
        INSERT INTO app_user (person_id, username, password_hash, status)
        VALUES ($1, $2, $3, 'active')
        ON CONFLICT (username) DO UPDATE SET password_hash = $3, status = 'active'
        RETURNING id
      `, [personId, c.adminEmail, defaultPasswordHash]);
      const userId = userRes.rows[0].id;

      // Roles & Permissions
      const roleRes = await client.query(`
        INSERT INTO role (code, name)
        VALUES ('college_admin', 'College admin')
        ON CONFLICT (institution_id, code) DO UPDATE SET name = 'College admin'
        RETURNING id
      `);
      const roleId = roleRes.rows[0]?.id;
      if (roleId) {
        await client.query(`
          INSERT INTO user_role (user_id, role_id, scope_type)
          VALUES ($1, $2, 'institution')
          ON CONFLICT DO NOTHING
        `, [userId, roleId]);

        // Assign all permissions to College Admin
        const allPerms = await client.query('SELECT id FROM permission');
        for (const p of allPerms.rows) {
          await client.query(`
            INSERT INTO role_permission (role_id, permission_id)
            VALUES ($1, $2)
            ON CONFLICT DO NOTHING
          `, [roleId, p.id]);
        }
      }

      // Faculty Role
      const facRoleRes = await client.query(`
        INSERT INTO role (code, name)
        VALUES ('faculty', 'Faculty Member')
        ON CONFLICT (institution_id, code) DO UPDATE SET name = 'Faculty Member'
        RETURNING id
      `);
      const facRoleId = facRoleRes.rows[0]?.id;
      if (facRoleId) {
        // Faculty gets read-only profile view + basic workspace personal view/bookmark permissions
        const facPermCodes = [
          'institute_settings.institution_profile.view',
          'workspace.platform_announcement.view',
          'workspace.bookmark.view',
          'workspace.bookmark.create',
          'workspace.bookmark.update',
          'workspace.bookmark.delete',
          'workspace.recognition_post.view',
          'workspace.notice.view',
          'workspace.event.view',
          'workspace.class_session.view',
          'workspace.class_session.create',
          'workspace.class_session.update',
          'workspace.leave_request.view',
          'workspace.leave_request.create',
          'workspace.activity_point.view',
          'workspace.institution_profile.view',
          'personalise.user_preference.view',
          'personalise.user_preference.create',
          'personalise.user_preference.update',
          'employee_registration.employee_document_request.view',
          'employee_registration.employee_document_request.create',
          'employee_registration.hr_policy.view',
          'employee_registration.policy_acknowledgement.view',
          'employee_registration.policy_acknowledgement.create',
          'employee_registration.budget_request.view',
          'employee_registration.budget_request.create',
          'employee_registration.recruitment_request.view',
          'employee_registration.recruitment_request.create',
          'student_details.student.view',
          'student_details.student.update',
          'student_details.student.export',
          'student_details.guardian.view',
          'student_details.guardian.create',
          'student_details.guardian.update',
          'student_details.student_subgroup.view',
          'student_details.student_subgroup.create',
          'student_details.student_subgroup.update',
          'student_details.student_subgroup_member.view',
          'student_details.student_subgroup_member.create',
          'student_details.student_subgroup_member.update',
          'student_details.student_subgroup_member.delete',
          'student_details.student_diary_entry.view',
          'student_details.student_diary_entry.create',
          'student_details.student_diary_entry.update',
          'student_details.student_diary_entry.delete',
          'student_details.student_diary_entry.export',
          'student_details.student_enrollment.view',
          'student_details.message.view',
          'student_details.message.create',
          'student_details.message.export',
          'notice_board.notice.view',
          'notice_board.notice.create',
          'notice_board.notice.update',
          'notice_board.notice.export',
          'notice_board.notice_recipient.view',
          'notice_board.notice_recipient.create',
          'notice_board.notice_recipient.update',
          'notice_board.notice_recipient.delete',
          'help_desk.support_ticket.view',
          'help_desk.support_ticket.create',
          'help_desk.support_ticket.export',
          'help_desk.module_training_session.view',
          'help_desk.module_training_session.create',
          'help_desk.module_training_session.update',
          'help_desk.helpdesk_coordinator.view',
          'help_desk.referral.view',
          'help_desk.referral.create',
          'help_desk.referral.update',
          'sms_panel.sms_sender_id.view',
          'sms_panel.sms_sender_id.export',
        ];
        const facPermsRes = await client.query(
          `SELECT id FROM permission WHERE code = ANY($1::text[])`,
          [facPermCodes]
        );
        for (const fp of facPermsRes.rows) {
          await client.query(`
            INSERT INTO role_permission (role_id, permission_id)
            VALUES ($1, $2)
            ON CONFLICT DO NOTHING
          `, [facRoleId, fp.id]);
        }
      }

      // Enable Core Modules
      const coreMods = await client.query('SELECT code FROM module_catalog WHERE is_core = true');
      for (const m of coreMods.rows) {
        await client.query(`
          INSERT INTO tenant_module (module_code, enabled)
          VALUES ($1, true)
          ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true
        `, [m.code]);
      }

      // Seed 5 Faculty
      for (let i = 1; i <= 5; i++) {
        const facEmail = `faculty${i}@${c.code}.edu`;
        let pRes = await client.query('SELECT id FROM person WHERE email = $1 LIMIT 1', [facEmail]);
        let fPersonId = pRes.rows[0]?.id;
        if (!fPersonId) {
          const newP = await client.query(`
            INSERT INTO person (first_name, last_name, email, phone)
            VALUES ('Faculty', 'Member ' || $1, $2, '+91 988880000' || $1)
            RETURNING id
          `, [i, facEmail]);
          fPersonId = newP.rows[0].id;
        }

        await client.query(`
          INSERT INTO employee (person_id, employee_code, department_id, designation, staff_type, joined_on)
          VALUES ($1, $2, $3, 'Assistant Professor', 'teaching', CURRENT_DATE)
          ON CONFLICT (person_id) DO UPDATE SET department_id = $3
        `, [fPersonId, `EMP-${c.code.toUpperCase()}-${100 + i}`, deptId]);

        const facUserRes = await client.query(`
          INSERT INTO app_user (person_id, username, password_hash, status)
          VALUES ($1, $2, $3, 'active')
          ON CONFLICT (username) DO UPDATE SET password_hash = $3, status = 'active'
          RETURNING id
        `, [fPersonId, facEmail, defaultPasswordHash]);
        const facUserId = facUserRes.rows[0].id;

        if (facRoleId) {
          await client.query(`
            INSERT INTO user_role (user_id, role_id, scope_type, scope_id)
            VALUES ($1, $2, 'department', $3)
            ON CONFLICT DO NOTHING
          `, [facUserId, facRoleId, deptId]);
        }
      }

      // Seed 10 Students
      for (let i = 1; i <= 10; i++) {
        const sEmail = `student${i}@${c.code}.edu`;
        let sRes = await client.query('SELECT id FROM person WHERE email = $1 LIMIT 1', [sEmail]);
        let sPersonId = sRes.rows[0]?.id;
        if (!sPersonId) {
          const newP = await client.query(`
            INSERT INTO person (first_name, last_name, email, phone)
            VALUES ('Student', $1::text, $2, '+91 97777000' || LPAD($1::text, 2, '0'))
            RETURNING id
          `, [i, sEmail]);
          sPersonId = newP.rows[0].id;
        }

        const studRes = await client.query(`
          INSERT INTO student (person_id, admission_no, category, status)
          VALUES ($1, $2, 'general', 'active')
          ON CONFLICT DO NOTHING
          RETURNING id
        `, [sPersonId, `ADM-${c.code.toUpperCase()}-${202600 + i}`]);
        const studentId = studRes.rows[0]?.id;

        if (studentId) {
          await client.query(`
            INSERT INTO student_enrollment (student_id, section_id, roll_no, status)
            VALUES ($1, $2, $3, 'active')
            ON CONFLICT DO NOTHING
          `, [studentId, sectionId, `R-${100 + i}`]);
        }

        const studUserRes = await client.query(`
          INSERT INTO app_user (person_id, username, password_hash, status)
          VALUES ($1, $2, $3, 'active')
          ON CONFLICT (username) DO UPDATE SET password_hash = $3, status = 'active'
          RETURNING id
        `, [sPersonId, sEmail, defaultPasswordHash]);

        // Assign Student role with read/bookmark permissions
        const studRoleRes = await client.query(`
          INSERT INTO role (code, name)
          VALUES ('student', 'Student')
          ON CONFLICT (institution_id, code) DO UPDATE SET name = 'Student'
          RETURNING id
        `);
        const studRoleId = studRoleRes.rows[0]?.id;
        if (studRoleId) {
          const studPermCodes = [
            'workspace.platform_announcement.view',
            'workspace.bookmark.view',
            'workspace.bookmark.create',
            'workspace.bookmark.update',
            'workspace.bookmark.delete',
            'workspace.recognition_post.view',
            'personalise.user_preference.view',
            'personalise.user_preference.create',
            'personalise.user_preference.update',
            'student_details.student_diary_entry.view',
            'notice_board.notice.view',
            'admissions.profile_template.view',
            'admissions.profile_change_request.view',
            'admissions.profile_change_request.create',
            'admissions.form_assignment.view',
            'admissions.form_response.view',
            'admissions.form_response.create',
            'admissions.form_response.update',
            'forms.form_assignment.view',
            'forms.form_definition.view',
            'forms.form_response.view',
            'forms.form_response.create',
            'forms.form_response.update',
          ];
          const studPermsRes = await client.query(
            `SELECT id FROM permission WHERE code = ANY($1::text[])`,
            [studPermCodes]
          );
          for (const sp of studPermsRes.rows) {
            await client.query(`
              INSERT INTO role_permission (role_id, permission_id)
              VALUES ($1, $2)
              ON CONFLICT DO NOTHING
            `, [studRoleId, sp.id]);
          }
          await client.query(`
            INSERT INTO user_role (user_id, role_id, scope_type)
            VALUES ($1, $2, 'institution')
            ON CONFLICT DO NOTHING
          `, [studUserRes.rows[0].id, studRoleId]);
        }
      }

      // Seed default lookup_values for this college
      const defaultLookups = [
        { list: 'designation', code: 'asst_prof', label: 'Assistant Professor' },
        { list: 'designation', code: 'assoc_prof', label: 'Associate Professor' },
        { list: 'designation', code: 'prof', label: 'Professor' },
        { list: 'caste_category', code: 'general', label: 'General / Open' },
        { list: 'caste_category', code: 'obc', label: 'Other Backward Class' },
        { list: 'caste_category', code: 'sc', label: 'Scheduled Caste' },
        { list: 'caste_category', code: 'st', label: 'Scheduled Tribe' },
        { list: 'payment_mode', code: 'online_razorpay', label: 'Online Payment (Razorpay)' },
        { list: 'payment_mode', code: 'upi', label: 'UPI / QR' },
        { list: 'payment_mode', code: 'challan_bank', label: 'Bank Challan' },
      ];

      for (const l of defaultLookups) {
        await client.query(`
          INSERT INTO lookup_value (institution_id, list_code, code, label, is_active)
          VALUES ($1, $2, $3, $4, true)
          ON CONFLICT DO NOTHING
        `, [instId, l.list, l.code, l.label]);
      }

      // Seed Access Management settings & sample records
      await client.query(`
        UPDATE tenant_module
        SET settings = $1::jsonb
        WHERE institution_id = $2 AND module_code = 'access_management'
      `, [
        JSON.stringify({
          globalLockdownEnabled: false,
          autoLockOnFailedAttempts: true,
          maxFailedAttempts: 5,
          facultyLockingEnabled: true,
          studentDetailsAccessControl: {
            allowProfileEdit: true,
            allowDocumentDownload: true,
            lockDefaultersLogin: false,
            allowParentAccess: true,
            maskSensitiveFields: false,
          },
        }),
        instId,
      ]);

      // Fetch first two faculty user IDs & last student user ID for realistic access management seeds
      const seededFacUsers = await client.query(
        `SELECT id, username FROM app_user WHERE institution_id = $1 AND username LIKE 'faculty%' ORDER BY id LIMIT 5`,
        [instId]
      );
      const seededStudentUsers = await client.query(
        `SELECT u.id, u.username, s.id AS student_id FROM app_user u
         JOIN student s ON s.person_id = u.person_id
         WHERE u.institution_id = $1 AND u.username LIKE 'student%' ORDER BY u.id LIMIT 10`,
        [instId]
      );

      if (seededFacUsers.rows.length > 0) {
        const fac1Id = seededFacUsers.rows[0].id;
        await client.query(`
          INSERT INTO user_module_access (institution_id, user_id, module_code, granted_by)
          VALUES
            ($1, $2, 'institute_settings', $3),
            ($1, $2, 'notice_board', $3)
          ON CONFLICT DO NOTHING
        `, [instId, fac1Id, userId]);

        await client.query(`
          INSERT INTO login_activity (institution_id, user_id, channel, ip, user_agent, succeeded)
          VALUES
            ($1, $2, 'web', '127.0.0.1'::inet, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', true),
            ($1, $3, 'web', '127.0.0.1'::inet, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', true)
        `, [instId, userId, fac1Id]);
      }

      if (seededStudentUsers.rows.length > 0) {
        const lastStud = seededStudentUsers.rows[seededStudentUsers.rows.length - 1];
        const existingLock = await client.query(
          `SELECT id FROM access_lock WHERE institution_id = $1 AND user_id = $2 AND unlocked_at IS NULL`,
          [instId, lastStud.id]
        );
        if (existingLock.rows.length === 0) {
          await client.query(`
            INSERT INTO access_lock (institution_id, user_id, module_code, reason, locked_by)
            VALUES ($1, $2, NULL, 'Pending document verification with Admission Office', $3)
          `, [instId, lastStud.id, userId]);
          await client.query(`UPDATE student SET is_login_locked = true WHERE id = $1`, [lastStud.student_id]);
        }
      }

      // Sample API secret keys (only SHA-256 hash + last4 stored)
      const sampleKeys = [
        { name: 'Admission Portal Webhook Key', raw: `cerp_sk_demo_${c.code}_adm_9a7b`, scopes: ['admission.write', 'enquiry.read'] },
        { name: 'Website Integration Read Key', raw: `cerp_sk_demo_${c.code}_web_4f2c`, scopes: ['courses.read', 'events.read'] },
      ];
      for (const sk of sampleKeys) {
        const keyHash = crypto.createHash('sha256').update(sk.raw).digest('hex');
        const last4 = sk.raw.slice(-4);
        await client.query(`
          INSERT INTO api_secret_key (institution_id, name, key_hash, last4, scopes, created_by)
          VALUES ($1, $2, $3, $4, $5, $6)
          ON CONFLICT (key_hash) DO NOTHING
        `, [instId, sk.name, keyHash, last4, sk.scopes, userId]);
      }

      // Sample API allowed origins
      await client.query(`
        INSERT INTO api_allowed_origin (institution_id, integration, kind, value)
        VALUES
          ($1, 'admission_api', 'domain', 'https://admissions.' || $2),
          ($1, 'website_widget', 'domain', 'https://' || $2),
          ($1, 'crm_webhook', 'ip', '203.0.113.10')
        ON CONFLICT (institution_id, integration, kind, value) DO NOTHING
      `, [instId, c.host]);

      // Document template for Module and User Wise Access Report
      const existingTmpl = await client.query(
        `SELECT id FROM document_template WHERE institution_id = $1 AND module_code = 'access_management' LIMIT 1`,
        [instId]
      );
      if (existingTmpl.rows.length === 0) {
        await client.query(`
          INSERT INTO document_template (
            institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
          )
          VALUES (
            $1, 'access_management', 'other', 'Module and User Wise Access Report',
            'A4', 'landscape',
            '<div class="access-report-body"><h2>Module and User Wise Access Report</h2><p>Generated on {{generated_at}}</p>{{table_html}}</div>',
            jsonb_build_object(
              'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Access Management Compliance Report</p></header>',
              'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Campus ERP Access Audit</footer>'
            ),
            true,
            ARRAY['institute_name', 'institute_code', 'generated_at', 'table_html']
          )
        `, [instId]);
      }

      // Seed Workspace settings in module_setting (Increased Bookmark Limit = 25; fresh default is 20)
      const workspaceSettingsSeed: Array<{ key: string; val: any }> = [
        { key: 'bookmark_limit', val: 25 },
        { key: 'show_announcements', val: true },
        { key: 'show_employee_celebrations', val: true },
        { key: 'show_student_celebrations', val: true },
        { key: 'show_quick_links', val: true },
        { key: 'celebration_lookahead_days', val: 7 },
      ];
      for (const ws of workspaceSettingsSeed) {
        await client.query(
          `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by)
           VALUES ($1, 'workspace', $2, $3::jsonb, $4)
           ON CONFLICT (institution_id, module_code, key) DO UPDATE SET value = EXCLUDED.value, updated_by = $4, updated_at = now()`,
          [instId, ws.key, JSON.stringify(ws.val), userId]
        );
      }

      // Seed Workflow Definition for Recognition Post approvals
      const existingWfDef = await client.query(
        `SELECT id FROM workflow_definition WHERE institution_id = $1 AND entity = 'recognition_post' LIMIT 1`,
        [instId]
      );
      if (existingWfDef.rows.length === 0) {
        await client.query(
          `INSERT INTO workflow_definition (institution_id, entity, name, steps)
           VALUES ($1, 'recognition_post', 'Recognition Post Approval', '[{"seq": 1, "role_code": "college_admin"}]'::jsonb)`,
          [instId]
        );
      }

      // Seed Bookmarks for College Admin
      const existingBookmarks = await client.query(
        `SELECT COUNT(*) FROM bookmark WHERE institution_id = $1 AND user_id = $2`,
        [instId, userId]
      );
      if (Number(existingBookmarks.rows[0]?.count || 0) === 0) {
        await client.query(`
            INSERT INTO bookmark (institution_id, user_id, title, target, sort_order)
            VALUES
              ($1, $2, 'Institute Profile & Letterhead', '/institute-settings', 1),
              ($1, $2, 'Access Management & Keys', '/access-management', 2),
              ($1, $2, 'Security & Compliance Probe', '/workspace/security-testing', 3),
              ($1, $2, 'College Overview Dashboard', '/dashboard', 4)
        `, [instId, userId]);
      }

      // Set birthday today on first seeded faculty & first seeded student for live celebration widgets
      const firstFacPerson = await client.query(
        `SELECT p.id FROM person p
         JOIN employee e ON e.person_id = p.id
         WHERE p.institution_id = $1 ORDER BY e.id LIMIT 1`,
        [instId]
      );
      const firstStudPerson = await client.query(
        `SELECT p.id FROM person p
         JOIN student s ON s.person_id = p.id
         WHERE p.institution_id = $1 ORDER BY s.id LIMIT 1`,
        [instId]
      );

      const empPersonId = firstFacPerson.rows[0]?.id || personId;
      const studPersonId = firstStudPerson.rows[0]?.id || personId;

      await client.query(
        `UPDATE person SET date_of_birth = (CURRENT_DATE - interval '32 years')::date WHERE id = $1`,
        [empPersonId]
      );
      await client.query(
        `UPDATE employee SET joined_on = (CURRENT_DATE - interval '5 years')::date WHERE person_id = $1`,
        [empPersonId]
      );
      await client.query(
        `UPDATE person SET date_of_birth = (CURRENT_DATE - interval '20 years')::date WHERE id = $1`,
        [studPersonId]
      );

      // Seed Employee & Student Recognition Posts
      const existingRecs = await client.query(
        `SELECT COUNT(*) FROM recognition_post WHERE institution_id = $1`,
        [instId]
      );
      if (Number(existingRecs.rows[0]?.count || 0) === 0) {
        await client.query(`
            INSERT INTO recognition_post (institution_id, kind, person_id, title, body, status, posted_by)
            VALUES
              ($1, 'award', $2, 'Best Research Mentor Award', 'Recognized for guiding undergraduate capstone projects and securing AICTE grant.', 'approved', $4),
              ($1, 'work_anniversary', $2, '5 Years of Academic Excellence', 'Celebrating 5 years of dedicated teaching and curriculum leadership.', 'approved', $4),
              ($1, 'appreciation', $3, 'Smart India Hackathon Finalist', 'Led the campus innovation team to the national finals with an IoT campus energy monitor.', 'approved', $4),
              ($1, 'award', $3, 'Merit Scholarship Honor Roll', 'Top 1% academic standing in Semester 1 evaluations.', 'pending', $4)
        `, [instId, empPersonId, studPersonId, userId]);
      }

      // Seed Notifications
      const existingNotifs = await client.query(
        `SELECT COUNT(*) FROM notification WHERE institution_id = $1 AND user_id = $2`,
        [instId, userId]
      );
      if (Number(existingNotifs.rows[0]?.count || 0) === 0) {
        await client.query(`
            INSERT INTO notification (institution_id, user_id, module_code, title, body, link, channel)
            VALUES
              ($1, $2, 'workspace', 'Welcome to Campus ERP Workspace', 'Pin your most-used modules with up to 25 bookmarks and review today''s celebrations.', '/workspace', 'in_app'),
              ($1, $2, 'access_management', '1 Student Account Locked', 'A student login was locked pending document verification.', '/access-management', 'in_app')
        `, [instId, userId]);
      }

      // Enable Summary Page source modules on demo colleges so widgets display live data
      const demoEnabledModules = [
        'course_management',
        'syllabus',
        'timetable',
        'academic_planning',
        'leave',
        'events',
        'leaderboard',
        'fees',
      ];
      for (const modCode of demoEnabledModules) {
        await client.query(
          `INSERT INTO tenant_module (institution_id, module_code, enabled)
           VALUES ($1, $2, true)
           ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
          [instId, modCode]
        );
      }

      if (seededFacUsers.rows.length > 0) {
        const fac1Id = seededFacUsers.rows[0].id;
        for (const facMod of ['timetable', 'academic_planning', 'leave', 'events', 'leaderboard', 'personalise', 'help_desk']) {
          await client.query(
            `INSERT INTO user_module_access (institution_id, user_id, module_code, granted_by)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT DO NOTHING`,
            [instId, fac1Id, facMod, userId]
          );
        }
      }

      // Ensure College Admin also has an employee record so Today's Lectures works when signed in as Admin or Faculty
      await client.query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, $3, $4, 'Principal & Professor', 'teaching', CURRENT_DATE - interval '8 years')
         ON CONFLICT (person_id) DO NOTHING`,
        [instId, personId, `EMP-${c.code.toUpperCase()}-001`, deptId]
      );

      const empRows = await client.query(
        `SELECT e.id, e.person_id, u.username
         FROM employee e
         LEFT JOIN app_user u ON u.person_id = e.person_id
         WHERE e.institution_id = $1
         ORDER BY e.id ASC LIMIT 4`,
        [instId]
      );
      const primaryEmpId = empRows.rows[0]?.id;
      const secondaryEmpId = empRows.rows[1]?.id || primaryEmpId;
      const tertiaryEmpId = empRows.rows[2]?.id || primaryEmpId;

      // Seed Notices (Summary Page - View Notice)
      const existingNotices = await client.query(
        `SELECT COUNT(*) FROM notice WHERE institution_id = $1`,
        [instId]
      );
      if (Number(existingNotices.rows[0]?.count || 0) === 0) {
        await client.query(
          `INSERT INTO notice (institution_id, category, title, body, audience, published_at, expires_at, posted_by, status)
           VALUES
             ($1, 'Academic', 'Mid-Semester Internal Assessment Schedule Released', 'Internal continuous evaluation tests for Semester 1 begin from the 18th of this month. Check departmental seating plans.', '{"all": true}'::jsonb, now() - interval '2 hours', now() + interval '30 days', $2, 'published'),
             ($1, 'Administration', 'Library Extended Reading Room Hours', 'Central Library reading halls will remain open until 22:00 IST on all working days.', '{"roles": ["faculty", "student"]}'::jsonb, now() - interval '1 day', now() + interval '45 days', $2, 'published')`,
          [instId, userId]
        );
      }

      // Seed Events (Summary Page - View Event)
      const existingEvents = await client.query(
        `SELECT COUNT(*) FROM event WHERE institution_id = $1`,
        [instId]
      );
      if (Number(existingEvents.rows[0]?.count || 0) === 0) {
        await client.query(
          `INSERT INTO event (institution_id, department_id, category, title, description, starts_at, ends_at, venue, status, level, fee_amount, approval_status)
           VALUES
             ($1, $2, 'workshop', 'Outcome-Based Education & Bloom''s Taxonomy Workshop', 'Hands-on faculty development workshop on CO-PO attainment mapping.', now() + interval '2 days', now() + interval '2 days 4 hours', 'Main Seminar Hall', 'planned', 'institute', 0.00, 'approved'),
             ($1, $2, 'seminar', 'National Symposium on Sustainable Computing', 'Keynote talks and student paper presentations with industry panelists.', now() + interval '5 days', now() + interval '6 days', 'Auditorium Block A', 'planned', 'national', 250.00, 'approved')`,
          [instId, deptId]
        );
      }

      // Seed Course, Offering, and Today's Class Sessions (Summary Page - View Todays lecture)
      let courseRes = await client.query(
        `SELECT id FROM course WHERE institution_id = $1 AND code = $2 LIMIT 1`,
        [instId, `${c.deptCode}-101`]
      );
      let courseId = courseRes.rows[0]?.id;
      if (!courseId) {
        const insCourse = await client.query(
          `INSERT INTO course (institution_id, department_id, code, title, course_type, credits)
           VALUES ($1, $2, $3, 'Data Structures & Problem Solving', 'theory', 4.0)
           RETURNING id`,
          [instId, deptId, `${c.deptCode}-101`]
        );
        courseId = insCourse.rows[0].id;
      }

      let offeringRes = await client.query(
        `SELECT id FROM course_offering WHERE institution_id = $1 AND course_id = $2 LIMIT 1`,
        [instId, courseId]
      );
      let offeringId = offeringRes.rows[0]?.id;
      if (!offeringId) {
        const insOff = await client.query(
          `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
           VALUES ($1, $2, $3, $4, 'running')
           RETURNING id`,
          [instId, courseId, termId, sectionId]
        );
        offeringId = insOff.rows[0].id;
      }

      const existingSessions = await client.query(
        `SELECT COUNT(*) FROM class_session
         WHERE institution_id = $1 AND held_on = (now() AT TIME ZONE 'Asia/Kolkata')::date`,
        [instId]
      );
      if (Number(existingSessions.rows[0]?.count || 0) === 0 && primaryEmpId) {
        await client.query(
          `INSERT INTO class_session (institution_id, offering_id, employee_id, session_type, held_on, starts_at, ends_at, teaching_method, remarks, kind, status)
           VALUES
             ($1, $2, $3, 'lecture', (now() AT TIME ZONE 'Asia/Kolkata')::date, '09:30:00', '10:30:00', 'Interactive Problem Solving', 'Trees and Balanced BSTs', 'lecture', 'scheduled'),
             ($1, $2, $4, 'practical', (now() AT TIME ZONE 'Asia/Kolkata')::date, '11:00:00', '13:00:00', 'Lab Demonstration', 'Graph Traversal Lab', 'practical', 'scheduled')`,
          [instId, offeringId, primaryEmpId, secondaryEmpId]
        );
      }

      // Seed Leave Types & Today's Approved Leave with Alternate Responsible (Summary Page - Employee On Leave)
      let clTypeRes = await client.query(
        `SELECT id FROM leave_type WHERE institution_id = $1 AND code = 'CL' LIMIT 1`,
        [instId]
      );
      let clTypeId = clTypeRes.rows[0]?.id;
      if (!clTypeId) {
        const insLt = await client.query(
          `INSERT INTO leave_type (institution_id, code, name, is_paid, needs_responsible_person)
           VALUES
             ($1, 'CL', 'Casual Leave', true, true),
             ($1, 'EL', 'Earned Leave', true, true),
             ($1, 'OD', 'Academic On-Duty', true, true)
           RETURNING id`,
          [instId]
        );
        clTypeId = insLt.rows[0].id;
      }

      const existingLeaves = await client.query(
        `SELECT COUNT(*) FROM leave_request
         WHERE institution_id = $1 AND (now() AT TIME ZONE 'Asia/Kolkata')::date BETWEEN from_date AND to_date`,
        [instId]
      );
      if (Number(existingLeaves.rows[0]?.count || 0) === 0 && secondaryEmpId && tertiaryEmpId) {
        await client.query(
          `INSERT INTO leave_request (
             institution_id, employee_id, leave_type_id, from_date, to_date, half_day,
             reason, handover_to, status, responsible_employee_id, responsible_status
           )
           VALUES (
             $1, $2, $3,
             (now() AT TIME ZONE 'Asia/Kolkata')::date,
             ((now() AT TIME ZONE 'Asia/Kolkata')::date + 1),
             false,
             'Attending University Board of Studies Meeting',
             $4, 'approved', $4, 'accepted'
           )`,
          [instId, secondaryEmpId, clTypeId, tertiaryEmpId]
        );
      }

      // Seed Activity Points for Leaderboard
      const existingPts = await client.query(
        `SELECT COUNT(*) FROM activity_point WHERE institution_id = $1`,
        [instId]
      );
      if (Number(existingPts.rows[0]?.count || 0) === 0) {
        await client.query(
          `INSERT INTO activity_point (institution_id, person_id, source, points)
           VALUES
             ($1, $2, 'event', 120),
             ($1, $2, 'lms_quiz', 45),
             ($1, $3, 'peer_session', 95),
             ($1, $3, 'attendance', 50)`,
          [instId, studPersonId, empPersonId]
        );
      }

      // Seed Today's Payments for Daily Collection Report – Fees Module (exact NUMERIC(12,2))
      const existingPayments = await client.query(
        `SELECT COUNT(*) FROM payment
         WHERE institution_id = $1 AND (paid_at AT TIME ZONE 'Asia/Kolkata')::date = (now() AT TIME ZONE 'Asia/Kolkata')::date`,
        [instId]
      );
      if (Number(existingPayments.rows[0]?.count || 0) === 0) {
        const prefix = c.code.toUpperCase();
        await client.query(
          `INSERT INTO payment (institution_id, receipt_no, payer_person_id, amount, mode, gateway_ref, paid_at, collected_by)
           VALUES
             ($1, $2, $4, 42500.00, 'upi', 'pay_rzp_upi_001', now() - interval '1 hour', $5),
             ($1, $3, $4, 18750.50, 'netbanking', 'pay_rzp_nb_002', now() - interval '30 minutes', $5)
           ON CONFLICT (receipt_no) DO NOTHING`,
          [instId, `RCPT-${prefix}-TDY-01`, `RCPT-${prefix}-TDY-02`, studPersonId, userId]
        );
      }

      // Seed Support Ticket (Contact Us)
      const existingTickets = await client.query(
        `SELECT COUNT(*) FROM support_ticket WHERE institution_id = $1`,
        [instId]
      );
      if (Number(existingTickets.rows[0]?.count || 0) === 0) {
        await client.query(
          `INSERT INTO support_ticket (institution_id, raised_by, module, subject, body, kind, status)
           VALUES ($1, $2, 'workspace', 'Summary Page Daily Collection Export Format', 'Can we schedule automated daily collection PDF emails at 18:00 IST?', 'question', 'open')`,
          [instId, userId]
        );
      }

      // Seed Document Template for Summary Page & Daily Collection Report
      const existingSummaryTmpl = await client.query(
        `SELECT id FROM document_template WHERE institution_id = $1 AND module_code = 'workspace' AND kind = 'other' LIMIT 1`,
        [instId]
      );
      if (existingSummaryTmpl.rows.length === 0) {
        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
           )
           VALUES (
             $1, 'workspace', 'other', 'Daily Campus Summary & Fee Collection Report',
             'A4', 'portrait',
             '<div class="summary-report"><h2>Daily Campus Summary & Fee Collection Report</h2><p>Report Date: {{report_date}}</p>{{summary_html}}</div>',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Daily Operational Summary</p></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Generated by Campus ERP</footer>'
             ),
             false,
             ARRAY['institute_name', 'institute_code', 'report_date', 'summary_html']
           )`,
          [instId]
        );
      }

      // Seed Personalise module: stored_file (photos & digital signatures), user_preference, and certificate/letter templates
      const existingPrefCount = await client.query(
        `SELECT COUNT(*) FROM user_preference WHERE institution_id = $1`,
        [instId]
      );
      if (Number(existingPrefCount.rows[0]?.count || 0) === 0) {
        const adminPhotoRes = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'principal_portrait.png', 'image/png', 148200, $3)
           RETURNING id`,
          [instId, `tenants/${instId}/photos/admin_portrait.png`, userId]
        );
        const adminSigRes = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'principal_digital_signature.png', 'image/png', 42800, $3)
           RETURNING id`,
          [instId, `tenants/${instId}/signatures/principal_sig.png`, userId]
        );

        await client.query(
          `UPDATE person SET photo_file_id = $1, date_of_birth = COALESCE(date_of_birth, '1978-08-15'::date), gender = COALESCE(gender, 'male')
           WHERE id = $2`,
          [adminPhotoRes.rows[0].id, personId]
        );

        await client.query(
          `INSERT INTO user_preference (user_id, institution_id, photo_file_id, signature_file_id, language, theme, notify_email, notify_push)
           VALUES ($1, $2, $3, $4, 'en', 'system', true, true)
           ON CONFLICT (user_id) DO NOTHING`,
          [userId, instId, adminPhotoRes.rows[0].id, adminSigRes.rows[0].id]
        );

        if (seededFacUsers.rows.length > 0) {
          const fac1UserId = seededFacUsers.rows[0].id;
          const facSigRes = await client.query(
            `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
             VALUES ($1, $2, 'hod_signature.png', 'image/png', 36400, $3)
             RETURNING id`,
            [instId, `tenants/${instId}/signatures/fac1_sig.png`, fac1UserId]
          );
          await client.query(
            `INSERT INTO user_preference (user_id, institution_id, signature_file_id, language, theme, notify_email, notify_push)
             VALUES ($1, $2, $3, 'en', 'light', true, true)
             ON CONFLICT (user_id) DO NOTHING`,
            [fac1UserId, instId, facSigRes.rows[0].id]
          );
        }

        if (seededStudentUsers.rows.length > 0) {
          const stud1UserId = seededStudentUsers.rows[0].id;
          await client.query(
            `INSERT INTO user_preference (user_id, institution_id, language, theme, notify_email, notify_push)
             VALUES ($1, $2, 'en', 'system', true, true)
             ON CONFLICT (user_id) DO NOTHING`,
            [stud1UserId, instId]
          );
        }
      }

      const existingPersCertTmpl = await client.query(
        `SELECT id FROM document_template WHERE institution_id = $1 AND module_code = 'personalise' AND kind = 'certificate' LIMIT 1`,
        [instId]
      );
      if (existingPersCertTmpl.rows.length === 0) {
        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
           )
           VALUES
             (
               $1, 'personalise', 'certificate', 'Signed Bonafide & Conduct Certificate',
               'A4', 'portrait',
               '<div class="signed-certificate"><h2>BONAFIDE CERTIFICATE</h2><p>Date: {{issued_date}}</p><p>This is to certify that <strong>{{recipient_name}}</strong> is a bonafide member of {{institute_name}}.</p><p>{{document_body}}</p><div class="signature-block" style="margin-top:32px;text-align:right;">{{signer_signature}}<div><strong>{{signer_name}}</strong></div><div>{{signer_designation}}</div></div></div>',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}}</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Digitally Signed Official Certificate | Campus ERP</footer>'
               ),
               true,
               ARRAY['institute_name', 'institute_code', 'issued_date', 'recipient_name', 'document_body', 'signer_signature', 'signer_name', 'signer_designation']
             ),
             (
               $1, 'personalise', 'letter', 'Signed Official Institutional Letter',
               'A4', 'portrait',
               '<div class="signed-letter"><p>Date: {{issued_date}}</p><p>To: <strong>{{recipient_name}}</strong></p><div style="margin:16px 0;">{{document_body}}</div><div class="signature-block" style="margin-top:32px;">{{signer_signature}}<div><strong>{{signer_name}}</strong></div><div>{{signer_designation}}</div></div></div>',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Official Correspondence</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Digitally Signed Official Letter | Campus ERP</footer>'
               ),
               false,
               ARRAY['institute_name', 'institute_code', 'issued_date', 'recipient_name', 'document_body', 'signer_signature', 'signer_name', 'signer_designation']
             )`,
          [instId]
        );
      }

      // =======================================================================
      // Seed Employee Registration (Prompt 07)
      // =======================================================================

      // 1. Employee Code Number Series
      await client.query(
        `INSERT INTO number_series (institution_id, purpose, name, prefix, suffix, next_number, pad_to, is_active)
         VALUES ($1, 'employee_code', 'Default Employee Code Series', $2, '', 200, 4, true)
         ON CONFLICT (institution_id, purpose, name) DO NOTHING`,
        [instId, `EMP-${c.code === 'demo_auto' ? 'DAIT' : 'DAASC'}-`]
      );

      // 2. Master Lookup Values: Designation, Salutation, Employee Role (with Key Person), Appointment Type
      const empLookups = [
        { list: 'designation', code: 'prof', label: 'Professor', meta: {} },
        { list: 'designation', code: 'assoc_prof', label: 'Associate Professor', meta: {} },
        { list: 'designation', code: 'asst_prof', label: 'Assistant Professor', meta: {} },
        { list: 'designation', code: 'lab_inst', label: 'Laboratory Instructor', meta: {} },
        { list: 'designation', code: 'registrar', label: 'Office Superintendent', meta: {} },
        { list: 'salutation', code: 'dr', label: 'Dr.', meta: {} },
        { list: 'salutation', code: 'prof', label: 'Prof.', meta: {} },
        { list: 'salutation', code: 'mr', label: 'Mr.', meta: {} },
        { list: 'salutation', code: 'ms', label: 'Ms.', meta: {} },
        { list: 'employee_role', code: 'principal', label: 'Principal', meta: { is_key_person_role: true } },
        { list: 'employee_role', code: 'hod', label: 'Head of Department', meta: { is_key_person_role: true } },
        { list: 'employee_role', code: 'faculty', label: 'Teaching Faculty', meta: { is_key_person_role: false } },
        { list: 'employee_role', code: 'lab_tech', label: 'Technical Assistant', meta: { is_key_person_role: false } },
        { list: 'employee_role', code: 'office_sup', label: 'Administrative & Support Staff', meta: { is_key_person_role: false } },
        { list: 'appointment_type', code: 'regular', label: 'Regular / UGC Scale', meta: {} },
        { list: 'appointment_type', code: 'adhoc', label: 'Ad-hoc / Contractual', meta: {} },
      ];
      for (const el of empLookups) {
        await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, is_active, meta)
           VALUES ($1, $2, $3, $4, true, $5::jsonb)
           ON CONFLICT DO NOTHING`,
          [instId, el.list, el.code, el.label, JSON.stringify(el.meta)]
        );
      }

      // 3. Custom Field Definitions for Advanced Filters
      await client.query(
        `INSERT INTO custom_field_def (institution_id, entity, section, key, label, field_type, options, is_required, sort_order, is_active)
         VALUES
           ($1, 'employee', 'Academic', 'specialization', 'Research Specialization', 'text', NULL, false, 1, true),
           ($1, 'employee', 'Personal', 'blood_group', 'Blood Group', 'select', '["A+","A-","B+","B-","O+","O-","AB+","AB-"]'::jsonb, false, 2, true)
         ON CONFLICT (institution_id, entity, key) DO NOTHING`,
        [instId]
      );

      // 4. Enrich seeded employees with staff_type diversity (teaching, non_teaching, technical, supporting), organogram hierarchy, district/taluka/city locations & custom_fields
      const allEmpRes = await client.query(
        `SELECT e.id, e.person_id FROM employee e WHERE e.institution_id = $1 ORDER BY e.id ASC`,
        [instId]
      );
      if (allEmpRes.rows.length >= 4) {
        const principalEmpId = allEmpRes.rows[0].id;
        const staffProfiles = [
          { idx: 0, type: 'teaching', key: true, reportsTo: null, dist: 'Bengaluru Urban', taluka: 'Bengaluru North', city: 'Bengaluru', spec: 'Distributed Systems', bg: 'O+' },
          { idx: 1, type: 'teaching', key: true, reportsTo: principalEmpId, dist: 'Bengaluru Urban', taluka: 'Bengaluru South', city: 'Jayanagar', spec: 'Machine Learning', bg: 'A+' },
          { idx: 2, type: 'technical', key: false, reportsTo: allEmpRes.rows[1].id, dist: 'Mysuru', taluka: 'Mysuru', city: 'Saraswathipuram', spec: 'Embedded Labs', bg: 'B+' },
          { idx: 3, type: 'non_teaching', key: false, reportsTo: principalEmpId, dist: 'Pune', taluka: 'Haveli', city: 'Kothrud', spec: 'Academic Administration', bg: 'AB+' },
        ];
        if (allEmpRes.rows[4]) {
          staffProfiles.push({
            idx: 4,
            type: 'supporting',
            key: false,
            reportsTo: allEmpRes.rows[3].id,
            dist: 'Bengaluru Rural',
            taluka: 'Devanahalli',
            city: 'Devanahalli',
            spec: 'Campus Facilities',
            bg: 'O-',
          });
        }

        for (const sp of staffProfiles) {
          const empRow = allEmpRes.rows[sp.idx];
          await client.query(
            `UPDATE employee
             SET staff_type = $1,
                 is_key_person = $2,
                 reports_to_employee_id = $3,
                 department_id = CASE WHEN $1 IN ('non_teaching', 'supporting') THEN NULL ELSE department_id END,
                 custom_fields = $4::jsonb
             WHERE id = $5`,
            [
              sp.type,
              sp.key,
              sp.reportsTo,
              JSON.stringify({ specialization: sp.spec, blood_group: sp.bg }),
              empRow.id,
            ]
          );
          await client.query(
            `UPDATE person
             SET address = $1::jsonb
             WHERE id = $2`,
            [
              JSON.stringify({
                line1: 'Campus Quarters',
                district: sp.dist,
                taluka: sp.taluka,
                city: sp.city,
                state: sp.dist === 'Pune' ? 'Maharashtra' : 'Karnataka',
                pincode: '560001',
              }),
              empRow.person_id,
            ]
          );
        }
      }

      // 5. Lifecycle Checklists (On-Boarding & Off-Boarding Templates) & Tasks
      const existingChecklists = await client.query(
        `SELECT COUNT(*) FROM lifecycle_checklist WHERE institution_id = $1`,
        [instId]
      );
      if (Number(existingChecklists.rows[0]?.count || 0) === 0 && allEmpRes.rows.length > 0) {
        const onbRes = await client.query(
          `INSERT INTO lifecycle_checklist (institution_id, kind, name, items)
           VALUES ($1, 'onboarding', 'Standard Teaching Faculty On-Boarding Template', $2::jsonb)
           RETURNING id`,
          [
            instId,
            JSON.stringify({
              is_active: true,
              role_code: 'faculty',
              role_label: 'Teaching Faculty',
              section_count: 2,
              header_html: '<header><h3>Faculty On-Boarding Verification Sheet</h3></header>',
              footer_html: '<footer><small>HR & Establishment Section</small></footer>',
              sections: [
                {
                  title: 'Section 1: HR & Document Verification',
                  steps: [
                    { key: 'verify_degrees', label: 'Verify original Ph.D / PG degree certificates', owner_role: 'college_admin' },
                    { key: 'biometric_enroll', label: 'Enroll in campus biometric attendance', owner_role: 'college_admin' },
                  ],
                },
                {
                  title: 'Section 2: IT & Department Handover',
                  steps: [
                    { key: 'erp_login', label: 'Activate Campus ERP & LMS login', owner_role: 'hod' },
                  ],
                },
              ],
            }),
          ]
        );

        await client.query(
          `INSERT INTO lifecycle_checklist (institution_id, kind, name, items)
           VALUES ($1, 'offboarding', 'Standard Staff Relieving & No-Dues Off-Boarding Template', $2::jsonb)`,
          [
            instId,
            JSON.stringify({
              is_active: true,
              role_code: 'faculty',
              role_label: 'All Staff',
              section_count: 2,
              header_html: '<header><h3>No-Dues & Relieving Clearance</h3></header>',
              footer_html: '<footer><small>Principal Office Approval</small></footer>',
              sections: [
                {
                  title: 'Section 1: Library & Lab Clearance',
                  steps: [
                    { key: 'library_nodues', label: 'Return borrowed library books and journals', owner_role: 'librarian' },
                    { key: 'lab_handover', label: 'Hand over laboratory keys and issued assets', owner_role: 'hod' },
                  ],
                },
                {
                  title: 'Section 2: Final Settlement',
                  steps: [
                    { key: 'revoke_erp', label: 'Lock ERP access and issue relieving letter', owner_role: 'college_admin' },
                  ],
                },
              ],
            }),
          ]
        );

        await client.query(
          `INSERT INTO employee_lifecycle_task (institution_id, employee_id, checklist_id, item_key, owner_user_id, done_at)
           VALUES
             ($1, $2, $3, 'verify_degrees', $4, now()),
             ($1, $2, $3, 'biometric_enroll', $4, NULL),
             ($1, $2, $3, 'erp_login', $4, now())
           ON CONFLICT DO NOTHING`,
          [instId, allEmpRes.rows[1]?.id || allEmpRes.rows[0].id, onbRes.rows[0].id, userId]
        );
      }

      // 6. Form 16 (TDS) Document Request, Health Checkup, HR Policy, Incident, Recruitment & Budget Request
      const targetEmp = allEmpRes.rows[1] || allEmpRes.rows[0];
      if (targetEmp) {
        const docReqCount = await client.query(
          `SELECT COUNT(*) FROM employee_document_request WHERE institution_id = $1`,
          [instId]
        );
        if (Number(docReqCount.rows[0]?.count || 0) === 0) {
          await client.query(
            `INSERT INTO employee_document_request (institution_id, employee_id, doc_type, financial_year, status)
             VALUES ($1, $2, 'form16', '2025-26', 'requested')`,
            [instId, targetEmp.id]
          );
        }

        const hcCount = await client.query(
          `SELECT COUNT(*) FROM health_checkup WHERE institution_id = $1`,
          [instId]
        );
        if (Number(hcCount.rows[0]?.count || 0) === 0) {
          await client.query(
            `INSERT INTO health_checkup (institution_id, person_id, checked_on, kind, findings, fitness, next_due_on)
             VALUES ($1, $2, CURRENT_DATE - interval '30 days', 'annual_medical', 'Normal vitals, vision 6/6, fit for academic and lab duties.', 'fit', CURRENT_DATE + interval '335 days')`,
            [instId, targetEmp.person_id]
          );
        }

        const polCount = await client.query(
          `SELECT COUNT(*) FROM hr_policy WHERE institution_id = $1`,
          [instId]
        );
        if (Number(polCount.rows[0]?.count || 0) === 0) {
          const polRes = await client.query(
            `INSERT INTO hr_policy (institution_id, title, version, effective_from, status, approved_by, approved_at)
             VALUES
               ($1, 'Faculty Code of Academic Ethics & Research Integrity', 1, '2026-06-01', 'approved', $2, now()),
               ($1, 'IT Acceptable Use & Data Privacy Policy', 2, '2026-07-01', 'pending_approval', NULL, NULL)
             RETURNING id`,
            [instId, userId]
          );
          await client.query(
            `INSERT INTO policy_acknowledgement (institution_id, policy_id, employee_id)
             VALUES ($1, $2, $3)
             ON CONFLICT DO NOTHING`,
            [instId, polRes.rows[0].id, allEmpRes.rows[0].id]
          );
        }

        const incCount = await client.query(
          `SELECT COUNT(*) FROM incident_report WHERE institution_id = $1`,
          [instId]
        );
        if (Number(incCount.rows[0]?.count || 0) === 0) {
          await client.query(
            `INSERT INTO incident_report (institution_id, reported_by, against_employee_id, occurred_on, category, description, status)
             VALUES ($1, $2, $3, CURRENT_DATE - interval '5 days', 'late_attendance', 'Repeated late arrival for morning invigilation duty.', 'open')`,
            [instId, userId, targetEmp.id]
          );
        }

        const recReqCount = await client.query(
          `SELECT COUNT(*) FROM recruitment_request WHERE institution_id = $1`,
          [instId]
        );
        if (Number(recReqCount.rows[0]?.count || 0) === 0) {
          await client.query(
            `INSERT INTO recruitment_request (institution_id, kind, department_id, positions, qualification, justification, needed_by, status, requested_by)
             VALUES
               ($1, 'recruitment', $2, 2, 'Ph.D in Computer Science (AI/ML)', 'Increased UG intake from 120 to 180 seats.', CURRENT_DATE + interval '45 days', 'submitted', $3),
               ($1, 'staff_requisition', $2, 1, 'Diploma / B.E. Electronics Lab Technician', 'New IoT & Embedded Systems laboratory setup.', CURRENT_DATE + interval '30 days', 'approved', $3)`,
            [instId, deptId, userId]
          );
        }

        const budReqCount = await client.query(
          `SELECT COUNT(*) FROM budget_request WHERE institution_id = $1`,
          [instId]
        );
        if (Number(budReqCount.rows[0]?.count || 0) === 0) {
          await client.query(
            `INSERT INTO budget_request (institution_id, academic_year_id, department_id, title, head, amount_requested, amount_approved, amount_utilised, purpose, status, requested_by)
             VALUES
               ($1, $2, $3, 'GPU Compute Server & AI Lab Upgrade', 'equipment', 450000.00, 400000.00, 125000.00, 'Departmental deep learning practicals and capstone projects.', 'partially_approved', $4),
               ($1, $2, $3, 'Faculty Development Workshop Grant', 'event', 75000.00, NULL, 0.00, 'Two-day OBE & NBA accreditation training seminar.', 'submitted', $4)`,
            [instId, ayId, deptId, seededFacUsers.rows[0]?.id || userId]
          );
        }
      }

      // 7. Editable Document Templates for Employee Registration Prints
      const existingEmpTmpl = await client.query(
        `SELECT COUNT(*) FROM document_template WHERE institution_id = $1 AND module_code = 'employee_registration'`,
        [instId]
      );
      if (Number(existingEmpTmpl.rows[0]?.count || 0) === 0) {
        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
           )
           VALUES
             (
               $1, 'employee_registration', 'other', 'Employee Activity Logs & Directory Report',
               'A4', 'landscape',
               '<div class="emp-report"><h2>{{report_title}}</h2><p>Generated on {{generated_at}}</p>{{table_html}}</div>',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Establishment & HR Section</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Generated by Campus ERP Employee Records</footer>'
               ),
               true,
               ARRAY['institute_name', 'institute_code', 'report_title', 'generated_at', 'table_html']
             )`,
          [instId]
        );
      }

      // Seed Document Template for Workspace Digest
      const existingWsTmpl = await client.query(
        `SELECT id FROM document_template WHERE institution_id = $1 AND module_code = 'workspace' LIMIT 1`,
        [instId]
      );
      if (existingWsTmpl.rows.length === 0) {
        await client.query(`
            INSERT INTO document_template (
              institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
            )
            VALUES (
              $1, 'workspace', 'newsletter', 'Campus Celebrations & Announcements Digest',
              'A4', 'portrait',
              '<div class="workspace-digest"><h2>Campus Celebrations & Announcements Digest</h2><p>Date: {{generated_at}}</p>{{digest_html}}</div>',
              jsonb_build_object(
                'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | My Workspace Bulletin</p></header>',
                'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Campus ERP Workspace Digest</footer>'
              ),
              true,
              ARRAY['institute_name', 'institute_code', 'generated_at', 'digest_html']
            )
        `, [instId]);
      }

      // =======================================================================
      // Seed Student Details (Prompt 08)
      // =======================================================================

      // 1. Student Custom Field Definitions
      await client.query(
        `INSERT INTO custom_field_def (institution_id, entity, section, key, label, field_type, options, is_required, sort_order, is_active)
         VALUES
           ($1, 'student', 'Academic', 'scholar_type', 'Scholar Type', 'select', '["Day Scholar","Hosteller"]'::jsonb, false, 1, true),
           ($1, 'student', 'Personal', 'blood_group', 'Blood Group', 'select', '["A+","A-","B+","B-","O+","O-","AB+","AB-"]'::jsonb, false, 2, true)
         ON CONFLICT (institution_id, entity, key) DO NOTHING`,
        [instId]
      );

      // 2. Ensure second section (Division B) and assign class teachers / offering_faculty / mentor_assignment
      let secBRes = await client.query(
        `SELECT id FROM section WHERE institution_id = $1 AND batch_id = $2 AND name = 'Division B' LIMIT 1`,
        [instId, batchId]
      );
      let sectionBId = secBRes.rows[0]?.id;
      if (!sectionBId) {
        const insSecB = await client.query(
          `INSERT INTO section (institution_id, batch_id, term_id, name, class_teacher_id)
           VALUES ($1, $2, $3, 'Division B', $4)
           RETURNING id`,
          [instId, batchId, termId, tertiaryEmpId || secondaryEmpId]
        );
        sectionBId = insSecB.rows[0].id;
      }

      if (secondaryEmpId) {
        await client.query(`UPDATE section SET class_teacher_id = $1 WHERE id = $2`, [secondaryEmpId, sectionId]);
        if (offeringId) {
          await client.query(
            `INSERT INTO offering_faculty (institution_id, offering_id, employee_id, role, from_date)
             VALUES ($1, $2, $3, 'primary', CURRENT_DATE - interval '60 days')
             ON CONFLICT DO NOTHING`,
            [instId, offeringId, secondaryEmpId]
          );
        }
      }

      // 3. Enrich seeded 10 students with realistic Indian profiles, photos, divisions, guardians, fees, results
      const studentProfilesSeed = [
        { first: 'Aarav', last: 'Deshmukh', gender: 'male', cat: 'general', scholar: 'Hosteller', bg: 'O+', gFirst: 'Rajesh', gRel: 'father', inc: '850000.00', sgpa: '9.10', cgpa: '9.05', feeTotal: '95000.00', feeBal: '0.00' },
        { first: 'Ananya', last: 'Kulkarni', gender: 'female', cat: 'general', scholar: 'Day Scholar', bg: 'A+', gFirst: 'Sunita', gRel: 'mother', inc: '720000.00', sgpa: '9.45', cgpa: '9.38', feeTotal: '95000.00', feeBal: '25000.00' },
        { first: 'Rohan', last: 'Nair', gender: 'male', cat: 'obc', scholar: 'Day Scholar', bg: 'B+', gFirst: 'Mohan', gRel: 'father', inc: '540000.00', sgpa: '8.40', cgpa: '8.32', feeTotal: '82000.00', feeBal: '0.00' },
        { first: 'Sneha', last: 'Reddy', gender: 'female', cat: 'general', scholar: 'Hosteller', bg: 'AB+', gFirst: 'Prakash', gRel: 'father', inc: '960000.00', sgpa: '8.85', cgpa: '8.79', feeTotal: '95000.00', feeBal: '45000.00' },
        { first: 'Karthik', last: 'Subramanian', gender: 'male', cat: 'sc', scholar: 'Hosteller', bg: 'O-', gFirst: 'Subramanian', gRel: 'father', inc: '410000.00', sgpa: '8.15', cgpa: '8.10', feeTotal: '60000.00', feeBal: '0.00' },
        { first: 'Diya', last: 'Joshi', gender: 'female', cat: 'general', scholar: 'Day Scholar', bg: 'A-', gFirst: 'Meenakshi', gRel: 'mother', inc: '680000.00', sgpa: '9.20', cgpa: '9.12', feeTotal: '95000.00', feeBal: '15000.00' },
        { first: 'Siddharth', last: 'Verma', gender: 'male', cat: 'obc', scholar: 'Day Scholar', bg: 'B-', gFirst: 'Anil', gRel: 'father', inc: '590000.00', sgpa: '7.90', cgpa: '7.85', feeTotal: '82000.00', feeBal: '82000.00' },
        { first: 'Kavya', last: 'Menon', gender: 'female', cat: 'general', scholar: 'Hosteller', bg: 'O+', gFirst: 'Suresh', gRel: 'father', inc: '1100000.00', sgpa: '9.60', cgpa: '9.55', feeTotal: '95000.00', feeBal: '0.00' },
        { first: 'Aditya', last: 'Chavan', gender: 'male', cat: 'st', scholar: 'Hosteller', bg: 'A+', gFirst: 'Ganesh', gRel: 'father', inc: '380000.00', sgpa: '8.05', cgpa: '8.00', feeTotal: '60000.00', feeBal: '10000.00' },
        { first: 'Meera', last: 'Iyer', gender: 'female', cat: 'general', scholar: 'Day Scholar', bg: 'B+', gFirst: 'Lakshmi', gRel: 'mother', inc: '790000.00', sgpa: '8.70', cgpa: '8.64', feeTotal: '95000.00', feeBal: '95000.00' },
      ];

      const allStudRows = await client.query(
        `SELECT s.id, s.person_id, s.admission_no
         FROM student s
         WHERE s.institution_id = $1
         ORDER BY s.id ASC LIMIT 10`,
        [instId]
      );

      // Parent role with student diary view permission
      const parentRoleRes = await client.query(
        `INSERT INTO role (institution_id, code, name)
         VALUES ($1, 'parent', 'Parent / Guardian')
         ON CONFLICT (institution_id, code) DO UPDATE SET name = 'Parent / Guardian'
         RETURNING id`,
        [instId]
      );
      const parentRoleId = parentRoleRes.rows[0]?.id;
      if (parentRoleId) {
        const pPerms = await client.query(
          `SELECT id FROM permission WHERE code IN ('student_details.student_diary_entry.view', 'notice_board.notice.view')`
        );
        for (const pp of pPerms.rows) {
          await client.query(
            `INSERT INTO role_permission (institution_id, role_id, permission_id)
             VALUES ($1, $2, $3)
             ON CONFLICT DO NOTHING`,
            [instId, parentRoleId, pp.id]
          );
        }
      }

      const instShort = c.code === 'demo_auto' ? 'DAIT' : 'DAASC';

      for (let idx = 0; idx < allStudRows.rows.length; idx++) {
        const sRow = allStudRows.rows[idx];
        const meta = studentProfilesSeed[idx] || studentProfilesSeed[0];
        const targetSec = idx < 7 ? sectionId : sectionBId;
        const rollStr = `${idx < 7 ? 'A' : 'B'}-${101 + idx}`;

        // Photo file if not already linked
        const photoCheck = await client.query(`SELECT photo_file_id FROM person WHERE id = $1`, [sRow.person_id]);
        let photoId = photoCheck.rows[0]?.photo_file_id;
        if (!photoId) {
          const sfRes = await client.query(
            `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
             VALUES ($1, $2, $3, 'image/png', 84500, $4)
             RETURNING id`,
            [instId, `tenants/${instId}/students/photo_${sRow.id}.png`, `${meta.first.toLowerCase()}_portrait.png`, userId]
          );
          photoId = sfRes.rows[0].id;
        }

        await client.query(
          `UPDATE person
           SET first_name = $1,
               last_name = $2,
               gender = $3,
               photo_file_id = COALESCE(photo_file_id, $4)
           WHERE id = $5`,
          [meta.first, meta.last, meta.gender, photoId, sRow.person_id]
        );

        await client.query(
          `UPDATE student
           SET category = $1,
               erp_id = $2,
               grn_no = $3,
               prn = $4,
               abc_id = $5,
               roll_no = $6,
               serial_no = $7,
               admitted_on = COALESCE(admitted_on, '2026-06-15'::date),
               custom_fields = $8::jsonb
           WHERE id = $9`,
          [
            meta.cat,
            `ERP-${instShort}-26${String(idx + 1).padStart(3, '0')}`,
            `GRN-${instShort}-${2000 + idx + 1}`,
            `PRN2026${instShort}${String(idx + 1).padStart(4, '0')}`,
            `9100202600${String(idx + 1).padStart(2, '0')}`,
            rollStr,
            idx + 1,
            JSON.stringify({ scholar_type: meta.scholar, blood_group: meta.bg }),
            sRow.id,
          ]
        );

        // Place last 3 students into Division B so Division A / B demonstrate faculty scoping
        if (idx >= 7 && sectionBId) {
          await client.query(`DELETE FROM student_enrollment WHERE student_id = $1 AND section_id = $2`, [
            sRow.id,
            sectionId,
          ]);
          await client.query(
            `INSERT INTO student_enrollment (institution_id, student_id, section_id, roll_no, status)
             VALUES ($1, $2, $3, $4, 'active')
             ON CONFLICT (student_id, section_id) DO UPDATE SET roll_no = EXCLUDED.roll_no`,
            [instId, sRow.id, sectionBId, rollStr]
          );
        } else {
          await client.query(
            `UPDATE student_enrollment SET roll_no = $1 WHERE student_id = $2 AND section_id = $3`,
            [rollStr, sRow.id, targetSec]
          );
        }

        // Mentor assignment for first 4 students to faculty1 (secondaryEmpId)
        if (idx < 4 && secondaryEmpId) {
          const maExists = await client.query(
            `SELECT id FROM mentor_assignment WHERE institution_id = $1 AND student_id = $2 LIMIT 1`,
            [instId, sRow.id]
          );
          if (maExists.rows.length === 0) {
            await client.query(
              `INSERT INTO mentor_assignment (institution_id, mentor_id, student_id, from_date)
               VALUES ($1, $2, $3, CURRENT_DATE - interval '45 days')`,
              [instId, secondaryEmpId, sRow.id]
            );
          }
        }

        // Guardian & Parent Portal User
        const existingG = await client.query(`SELECT id FROM guardian WHERE student_id = $1 LIMIT 1`, [sRow.id]);
        if (existingG.rows.length === 0) {
          const parentEmail = `parent${idx + 1}@${c.code}.edu`;
          let gpRes = await client.query(`SELECT id FROM person WHERE institution_id = $1 AND email = $2 LIMIT 1`, [
            instId,
            parentEmail,
          ]);
          let gPersonId = gpRes.rows[0]?.id;
          if (!gPersonId) {
            const insGp = await client.query(
              `INSERT INTO person (institution_id, first_name, last_name, email, phone)
               VALUES ($1, $2, $3, $4, $5)
               RETURNING id`,
              [instId, meta.gFirst, meta.last, parentEmail, `+91 96666000${String(idx + 1).padStart(2, '0')}`]
            );
            gPersonId = insGp.rows[0].id;
          }
          await client.query(
            `INSERT INTO guardian (institution_id, person_id, student_id, relation, occupation, annual_income)
             VALUES ($1, $2, $3, $4, 'Professional / Service', $5::numeric(12,2))`,
            [instId, gPersonId, sRow.id, meta.gRel, meta.inc]
          );
          const pUserRes = await client.query(
            `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
             VALUES ($1, $2, $3, $4, 'active')
             ON CONFLICT (username) DO UPDATE SET password_hash = $4, status = 'active'
             RETURNING id`,
            [instId, gPersonId, parentEmail, defaultPasswordHash]
          );
          if (parentRoleId) {
            await client.query(
              `INSERT INTO user_role (user_id, role_id, scope_type)
               VALUES ($1, $2, 'institution')
               ON CONFLICT DO NOTHING`,
              [pUserRes.rows[0].id, parentRoleId]
            );
          }
        }

        // Fee Invoice for Fee Information Visibility
        const invNo = `INV-${instShort}-26-${String(idx + 1).padStart(3, '0')}`;
        const invStatus =
          meta.feeBal === '0.00'
            ? 'paid'
            : meta.feeBal === meta.feeTotal
            ? 'open'
            : 'partially_paid';
        await client.query(
          `INSERT INTO fee_invoice (institution_id, invoice_no, student_id, academic_year_id, issued_on, due_on, total, balance, status)
           VALUES ($1, $2, $3, $4, CURRENT_DATE - interval '30 days', CURRENT_DATE + interval '15 days', $5::numeric(12,2), $6::numeric(12,2), $7)
           ON CONFLICT (invoice_no) DO NOTHING`,
          [instId, invNo, sRow.id, ayId, meta.feeTotal, meta.feeBal, invStatus]
        );

        // Term Result & Course Result for Assessment Results Visibility & Progress Report
        await client.query(
          `INSERT INTO term_result (institution_id, student_id, term_id, sgpa, cgpa, credits_earned, published_at)
           VALUES ($1, $2, $3, $4::numeric(4,2), $5::numeric(4,2), 22.0, now() - interval '10 days')
           ON CONFLICT (student_id, term_id) DO NOTHING`,
          [instId, sRow.id, termId, meta.sgpa, meta.cgpa]
        );

        if (offeringId) {
          const regRes = await client.query(
            `INSERT INTO course_registration (institution_id, student_id, offering_id, attempt_type)
             VALUES ($1, $2, $3, 'regular')
             ON CONFLICT (student_id, offering_id) DO UPDATE SET attempt_type = 'regular'
             RETURNING id`,
            [instId, sRow.id, offeringId]
          );
          const regId = regRes.rows[0]?.id;
          if (regId) {
            await client.query(
              `INSERT INTO course_result (institution_id, registration_id, internal_marks, external_marks, total_marks, grade, grade_points, result, locked_at)
               VALUES ($1, $2, 36.00, 52.00, 88.00, 'A+', 9.00, 'pass', now() - interval '10 days')
               ON CONFLICT (registration_id) DO NOTHING`,
              [instId, regId]
            );
          }
        }
      }

      // 4. Seed Subgroups / Practical Batches & Members
      const existingSubgroups = await client.query(
        `SELECT COUNT(*) FROM student_subgroup WHERE institution_id = $1`,
        [instId]
      );
      if (Number(existingSubgroups.rows[0]?.count || 0) === 0 && allStudRows.rows.length >= 6) {
        const sg1 = await client.query(
          `INSERT INTO student_subgroup (institution_id, section_id, name, kind, is_active)
           VALUES ($1, $2, 'Batch A1 — Data Structures Lab', 'practical', true)
           RETURNING id`,
          [instId, sectionId]
        );
        const sg2 = await client.query(
          `INSERT INTO student_subgroup (institution_id, section_id, name, kind, is_active)
           VALUES ($1, $2, 'Batch A2 — Systems Programming Lab', 'practical', true)
           RETURNING id`,
          [instId, sectionId]
        );
        await client.query(
          `INSERT INTO student_subgroup (institution_id, section_id, name, kind, is_active)
           VALUES ($1, $2, 'Legacy Remedial Tutorial Group', 'tutorial', false)`,
          [instId, sectionId]
        );

        for (let i = 0; i < 4; i++) {
          await client.query(
            `INSERT INTO student_subgroup_member (institution_id, subgroup_id, student_id)
             VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [instId, sg1.rows[0].id, allStudRows.rows[i].id]
          );
        }
        for (let i = 4; i < 7 && i < allStudRows.rows.length; i++) {
          await client.query(
            `INSERT INTO student_subgroup_member (institution_id, subgroup_id, student_id)
             VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [instId, sg2.rows[0].id, allStudRows.rows[i].id]
          );
        }
      }

      // 5. Seed Student Diary Entries (student-specific + section-wide)
      const existingDiary = await client.query(
        `SELECT COUNT(*) FROM student_diary_entry WHERE institution_id = $1`,
        [instId]
      );
      if (Number(existingDiary.rows[0]?.count || 0) === 0 && allStudRows.rows.length > 0) {
        const diaryAuthorId = seededFacUsers.rows[0]?.id || userId;
        await client.query(
          `INSERT INTO student_diary_entry (institution_id, student_id, section_id, author_user_id, entry_date, kind, body, acknowledged_at)
           VALUES
             ($1, NULL, $2, $4, CURRENT_DATE, 'homework', 'Complete Binary Search Tree & AVL rotation lab journal before Friday practical batch.', NULL),
             ($1, $3, $2, $4, CURRENT_DATE - interval '2 days', 'remark', 'Commendable performance in Mid-Semester Data Structures coding evaluation.', now() - interval '1 day')`,
          [instId, sectionId, allStudRows.rows[0].id, diaryAuthorId]
        );
      }

      // 6. Seed Student & Parent Email Communication History (message)
      const existingStudMsg = await client.query(
        `SELECT COUNT(*) FROM message WHERE institution_id = $1 AND provider_ref LIKE 'seed_stud_details_%'`,
        [instId]
      );
      if (Number(existingStudMsg.rows[0]?.count || 0) === 0 && allStudRows.rows.length > 0) {
        const st1 = allStudRows.rows[0];
        const st1Person = await client.query(`SELECT id, email FROM person WHERE id = $1`, [st1.person_id]);
        const g1Person = await client.query(
          `SELECT gp.id, gp.email FROM guardian g JOIN person gp ON gp.id = g.person_id WHERE g.student_id = $1 LIMIT 1`,
          [st1.id]
        );
        if (st1Person.rows[0]?.email) {
          await client.query(
            `INSERT INTO message (institution_id, channel, to_person_id, to_address, body, status, provider_ref, sent_at)
             VALUES ($1, 'email', $2, $3, $4, 'delivered', 'seed_stud_details_01', now() - interval '3 days')`,
            [
              instId,
              st1Person.rows[0].id,
              st1Person.rows[0].email,
              `Subject: ${c.name} — Welcome & Campus ERP Student Portal Login\n\nDear Student, your Campus ERP academic profile and practical batch allocation are active.`,
            ]
          );
        }
        if (g1Person.rows[0]?.email) {
          await client.query(
            `INSERT INTO message (institution_id, channel, to_person_id, to_address, body, status, provider_ref, sent_at)
             VALUES ($1, 'email', $2, $3, $4, 'sent', 'seed_stud_details_02', now() - interval '1 day')`,
            [
              instId,
              g1Person.rows[0].id,
              g1Person.rows[0].email,
              `Subject: ${c.name} — Monthly Mentor Diary & Semester 1 Progress Update\n\nDear Parent, Semester 1 internal evaluation results and mentor diary notes are available in the Parent Portal.`,
            ]
          );
        }
      }

      // 7. Seed Editable Document Templates for Student Details (Profile Report, Progress Report, Bulk Communication Print)
      const existingStudTmpl = await client.query(
        `SELECT COUNT(*) FROM document_template WHERE institution_id = $1 AND module_code = 'student_details'`,
        [instId]
      );
      if (Number(existingStudTmpl.rows[0]?.count || 0) === 0) {
        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
           )
           VALUES
             (
               $1, 'student_details', 'student_report', 'Comprehensive Student Profile Details Report',
               'A4', 'portrait',
               '<div class="student-profile-report"><h2>{{report_title}}</h2><p>Generated on {{generated_at}}</p>{{content_html}}</div>',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Student Details & Academic Section</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Official Student Profile Dossier | Campus ERP</footer>',
                 'report_parameters', jsonb_build_object(
                   'include_photo', true,
                   'include_guardian_details', true,
                   'include_fee_summary', true,
                   'include_assessment_results', true,
                   'include_subgroup_batches', true,
                   'include_diary_remarks', true,
                   'include_custom_fields', true,
                   'include_communication_log', false
                 )
               ),
               true,
               ARRAY['institute_name', 'institute_code', 'report_title', 'generated_at', 'student_name', 'admission_no', 'roll_no', 'program_name', 'section_name', 'content_html']
             ),
             (
               $1, 'student_details', 'result_report', 'Student Semester Academic Progress Report',
               'A4', 'portrait',
               '<div class="student-progress-report"><h2>{{report_title}}</h2><p>Date: {{generated_at}}</p>{{content_html}}</div>',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Academic Progress & Evaluation Report</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Generated by Campus ERP Student Details</footer>'
               ),
               true,
               ARRAY['institute_name', 'institute_code', 'report_title', 'generated_at', 'student_name', 'admission_no', 'content_html']
             ),
             (
               $1, 'student_details', 'other', 'Communication History Bulk Print Register',
               'A4', 'landscape',
               '<div class="comm-history-register"><h2>{{report_title}}</h2><p>Printed on {{generated_at}} ({{record_count}} message(s))</p>{{table_html}}</div>',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Student & Parent Email Communication Audit</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Official Communication Dispatch Register | Campus ERP</footer>'
               ),
               true,
               ARRAY['institute_name', 'institute_code', 'report_title', 'generated_at', 'record_count', 'table_html']
             )`,
          [instId]
        );
      }

      // =======================================================================
      // Seed Notice Board (Prompt 09)
      // =======================================================================

      // 1. Notice Categories (lookup_value list_code = 'notice_category')
      const noticeCatsSeed = [
        { code: 'academic', label: 'Academic & Curriculum', requires_approval: false, color: '#1E3A5F', seq: 1 },
        { code: 'examination', label: 'Examination & Assessment', requires_approval: true, color: '#E3A21A', seq: 2 },
        { code: 'hostel', label: 'Hostel & Residential Life', requires_approval: false, color: '#1F7A4D', seq: 3 },
        { code: 'transport', label: 'Transport & Campus Bus', requires_approval: false, color: '#23362F', seq: 4 },
      ];
      const catIdByCode: Record<string, number> = {};
      for (const nc of noticeCatsSeed) {
        const ncRes = await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active, meta)
           VALUES ($1, 'notice_category', $2, $3, $4, true, $5::jsonb)
           ON CONFLICT (institution_id, list_code, label, parent_id)
           DO UPDATE SET meta = EXCLUDED.meta, is_active = true
           RETURNING id`,
          [
            instId,
            nc.code,
            nc.label,
            nc.seq,
            JSON.stringify({ requires_approval: nc.requires_approval, color: nc.color }),
          ]
        );
        catIdByCode[nc.code] = Number(ncRes.rows[0].id);
      }

      // 2. Grant Posting Access (access_grant) to Faculty 1 & Approver Assignment (approver_assignment)
      if (seededFacUsers.rows.length > 0 && catIdByCode.academic && catIdByCode.examination) {
        const fac1UserId = seededFacUsers.rows[0].id;
        for (const cid of [catIdByCode.academic, catIdByCode.examination]) {
          const screenKey = `notice_board.category:${cid}`;
          const exGrant = await client.query(
            `SELECT id FROM access_grant WHERE institution_id = $1 AND module_code = 'notice_board' AND screen = $2 AND user_id = $3 LIMIT 1`,
            [instId, screenKey, fac1UserId]
          );
          if (exGrant.rows.length === 0) {
            await client.query(
              `INSERT INTO access_grant (institution_id, module_code, screen, user_id, scope, can_view, can_add, can_edit, can_delete, granted_by)
               VALUES ($1, 'notice_board', $2, $3, '{}'::jsonb, true, true, true, false, $4)`,
              [instId, screenKey, fac1UserId, userId]
            );
          }
        }
      }

      const exApprover = await client.query(
        `SELECT COUNT(*) FROM approver_assignment WHERE institution_id = $1 AND module_code = 'notice_board' AND subject_type = 'notice'`,
        [instId]
      );
      if (Number(exApprover.rows[0]?.count || 0) === 0 && catIdByCode.examination) {
        await client.query(
          `INSERT INTO approver_assignment (institution_id, module_code, subject_type, level, scope, approver_user_id, is_active)
           VALUES ($1, 'notice_board', 'notice', 1, $2::jsonb, $3, true)`,
          [instId, JSON.stringify({ category_id: String(catIdByCode.examination) }), userId]
        );
      }

      // 3. Seed Sample Hostel & Transport Route Allocations for Audience Selection Enhancement
      let hostelRes = await client.query(`SELECT id FROM hostel WHERE institution_id = $1 LIMIT 1`, [instId]);
      let demoHostelId = hostelRes.rows[0]?.id;
      if (!demoHostelId) {
        const insH = await client.query(
          `INSERT INTO hostel (institution_id, name, gender, warden_id)
           VALUES ($1, 'Kaveri Boys Hostel', 'male', $2)
           RETURNING id`,
          [instId, secondaryEmpId || primaryEmpId]
        );
        demoHostelId = insH.rows[0].id;
        const insRoom = await client.query(
          `INSERT INTO hostel_room (institution_id, hostel_id, room_no, room_type, capacity, annual_fee)
           VALUES ($1, $2, 'K-101', 'double', 2, 48000.00)
           RETURNING id`,
          [instId, demoHostelId]
        );
        if (allStudRows.rows.length >= 2) {
          await client.query(
            `INSERT INTO hostel_allocation (institution_id, room_id, student_id, from_date)
             VALUES
               ($1, $2, $3, CURRENT_DATE - interval '30 days'),
               ($1, $2, $4, CURRENT_DATE - interval '30 days')`,
            [instId, insRoom.rows[0].id, allStudRows.rows[0].id, allStudRows.rows[3]?.id || allStudRows.rows[1].id]
          );
        }
      }

      let routeRes = await client.query(`SELECT id FROM route WHERE institution_id = $1 LIMIT 1`, [instId]);
      let demoRouteId = routeRes.rows[0]?.id;
      if (!demoRouteId) {
        const insRt = await client.query(
          `INSERT INTO route (institution_id, name)
           VALUES ($1, 'Route 01 — City Center to Knowledge Park')
           RETURNING id`,
          [instId]
        );
        demoRouteId = insRt.rows[0].id;
        const insStop = await client.query(
          `INSERT INTO route_stop (institution_id, route_id, seq, name, pickup_time, drop_time, fare)
           VALUES ($1, $2, 1, 'Jayanagar Central Stop', '07:45:00', '17:30:00', 12000.00)
           RETURNING id`,
          [instId, demoRouteId]
        );
        if (allStudRows.rows.length >= 3) {
          await client.query(
            `INSERT INTO transport_pass (institution_id, person_id, stop_id, pass_type, valid_from, valid_to)
             VALUES
               ($1, $2, $4, 'annual', CURRENT_DATE - interval '30 days', CURRENT_DATE + interval '300 days'),
               ($1, $3, $4, 'annual', CURRENT_DATE - interval '30 days', CURRENT_DATE + interval '300 days')`,
            [instId, allStudRows.rows[1].person_id, allStudRows.rows[2].person_id, insStop.rows[0].id]
          );
        }
      }

      // 4. Backfill category_id & notice_recipient rows on existing seeded notices + add targeted Hostel/Transport & Pending Approval notices
      if (catIdByCode.academic) {
        await client.query(
          `UPDATE notice SET category_id = $1 WHERE institution_id = $2 AND category_id IS NULL`,
          [catIdByCode.academic, instId]
        );
      }

      const existingTargetedNotice = await client.query(
        `SELECT COUNT(*) FROM notice WHERE institution_id = $1 AND status = 'pending_approval'`,
        [instId]
      );
      if (Number(existingTargetedNotice.rows[0]?.count || 0) === 0 && catIdByCode.examination) {
        const sgFirst = await client.query(
          `SELECT id FROM student_subgroup WHERE institution_id = $1 AND is_active = true ORDER BY id ASC LIMIT 1`,
          [instId]
        );
        const sgFirstId = sgFirst.rows[0]?.id;

        // Published Hostel & Transport Notice
        const htNotice = await client.query(
          `INSERT INTO notice (institution_id, category, category_id, title, body, audience, published_at, expires_at, posted_by, status)
           VALUES ($1, 'Transport & Campus Bus', $2, 'Revised Evening Shuttle & Hostel Gate Timings', 'Route 01 evening bus departs at 17:45 IST during practical lab week. Hostel residents check in by 21:30 IST.', $3::jsonb, now() - interval '4 hours', now() + interval '30 days', $4, 'published')
           RETURNING id`,
          [
            instId,
            catIdByCode.transport,
            JSON.stringify({
              all: false,
              hostel_ids: demoHostelId ? [Number(demoHostelId)] : [],
              route_ids: demoRouteId ? [Number(demoRouteId)] : [],
              subgroup_ids: sgFirstId ? [Number(sgFirstId)] : [],
              include_parents: true,
            }),
            userId,
          ]
        );

        for (let i = 0; i < Math.min(4, seededStudentUsers.rows.length); i++) {
          await client.query(
            `INSERT INTO notice_recipient (institution_id, notice_id, user_id, scope, read_at)
             VALUES ($1, $2, $3, $4::jsonb, $5)`,
            [
              instId,
              htNotice.rows[0].id,
              seededStudentUsers.rows[i].id,
              JSON.stringify({ source: i < 2 ? 'hostel' : 'route' }),
              i < 2 ? new Date() : null,
            ]
          );
        }

        // Pending Approval Examination Notice
        const pendNotice = await client.query(
          `INSERT INTO notice (institution_id, category, category_id, title, body, audience, published_at, expires_at, posted_by, status)
           VALUES ($1, 'Examination & Assessment', $2, 'Provisional Practical Viva-Voce Panel Schedule', 'Awaiting Controller of Examinations approval before release to Division A practical batches.', $3::jsonb, NULL, now() + interval '20 days', $4, 'pending_approval')
           RETURNING id`,
          [
            instId,
            catIdByCode.examination,
            JSON.stringify({ all: false, department_ids: [Number(deptId)] }),
            seededFacUsers.rows[0]?.id || userId,
          ]
        );

        let wfDefRes = await client.query(
          `SELECT id FROM workflow_definition WHERE institution_id = $1 AND entity = 'notice' LIMIT 1`,
          [instId]
        );
        let wfDefId = wfDefRes.rows[0]?.id;
        if (!wfDefId) {
          const insDef = await client.query(
            `INSERT INTO workflow_definition (institution_id, entity, name, steps)
             VALUES ($1, 'notice', 'Notice Board Category Approval Workflow', '[{"seq":1,"role_code":"college_admin"}]'::jsonb)
             RETURNING id`,
            [instId]
          );
          wfDefId = insDef.rows[0].id;
        }
        await client.query(
          `INSERT INTO workflow_instance (institution_id, definition_id, entity_id, current_step, status)
           VALUES ($1, $2, $3, 1, 'pending')`,
          [instId, wfDefId, pendNotice.rows[0].id]
        );
      }

      // 5. Editable Print & Resend Email Digest Document Templates for Notice Board
      const exNbTmpl = await client.query(
        `SELECT COUNT(*) FROM document_template WHERE institution_id = $1 AND module_code = 'notice_board'`,
        [instId]
      );
      if (Number(exNbTmpl.rows[0]?.count || 0) === 0) {
        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
           )
           VALUES
             (
               $1, 'notice_board', 'other', 'Official Notice Board Bulletin & Reports Register',
               'A4', 'portrait',
               '<div class="notice-print"><h2>{{report_title}}</h2><p>Printed on {{generated_at}}</p>{{content_html}}</div>',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Official Campus Notice Board</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Generated by Campus ERP Notice Board</footer>'
               ),
               true,
               ARRAY['institute_name', 'institute_code', 'report_title', 'generated_at', 'content_html']
             ),
             (
               $1, 'notice_board', 'email', 'Official Campus Notice Board Email Digest',
               'A4', 'portrait',
               '<div class="notice-email-digest"><h2>{{institute_name}} — Notice Board Digest</h2><p>Date: {{generated_at}}</p>{{content_html}}</div>',
               '{}'::jsonb,
               true,
               ARRAY['institute_name', 'generated_at', 'notice_title', 'notice_category', 'notice_body', 'content_html']
             )`,
          [instId]
        );
      }

      // =======================================================================
      // Seed Help Desk (Prompt 10)
      // =======================================================================

      if (primaryEmpId) {
        await client.query(
          `INSERT INTO helpdesk_coordinator (institution_id, employee_id, modules)
           VALUES ($1, $2, ARRAY['library', 'institute_settings', 'help_desk']::text[])
           ON CONFLICT (employee_id) DO UPDATE SET modules = EXCLUDED.modules`,
          [instId, primaryEmpId]
        );
      }
      if (secondaryEmpId) {
        await client.query(
          `INSERT INTO helpdesk_coordinator (institution_id, employee_id, modules)
           VALUES ($1, $2, ARRAY['student_details', 'notice_board']::text[])
           ON CONFLICT (employee_id) DO UPDATE SET modules = EXCLUDED.modules`,
          [instId, secondaryEmpId]
        );
      }

      const exHdTickets = await client.query(
        `SELECT COUNT(*) FROM support_ticket WHERE institution_id = $1 AND coordinator_id IS NOT NULL`,
        [instId]
      );
      if (Number(exHdTickets.rows[0]?.count || 0) === 0 && (primaryEmpId || secondaryEmpId)) {
        const facPosterUid = seededFacUsers.rows[0]?.id || userId;
        await client.query(
          `INSERT INTO support_ticket (
             institution_id, raised_by, module, subject, body, kind, status, coordinator_id, created_at, resolved_at
           )
           VALUES
             (
               $1, $2, 'library',
               'Configure Central Library Automatic Evening Scan-Out at 20:00 IST',
               'Please verify automatic evening visitor scan-out schedule and 15-minute reading room grace period.',
               'enhancement', 'open', $3, now() - interval '2 days', NULL
             ),
             (
               $1, $4, 'student_details',
               'Practical Batch Subgroup Bulk CSV Import Column Mapping Query',
               'Need clarification on optional roll_no matching when importing Division A practical subgroup sheets.',
               'question', 'in_progress', $5, now() - interval '3 days', NULL
             ),
             (
               $1, $4, 'notice_board',
               'Examination Category Approval Notification Delivery Verified',
               'Confirmed that approval-gated notices hold push notifications until the assigned HOD approves.',
               'issue', 'resolved', $5, now() - interval '6 days', now() - interval '5 days'
             )`,
          [
            instId,
            userId,
            primaryEmpId || secondaryEmpId,
            facPosterUid,
            secondaryEmpId || primaryEmpId,
          ]
        );
      }

      const exTrainings = await client.query(
        `SELECT COUNT(*) FROM module_training_session WHERE institution_id = $1`,
        [instId]
      );
      if (Number(exTrainings.rows[0]?.count || 0) === 0) {
        const attendeeIds = [userId, ...(seededFacUsers.rows.map((r: any) => Number(r.id)))].slice(0, 3);
        await client.query(
          `INSERT INTO module_training_session (
             institution_id, module_code, scheduled_at, mode, meeting_link, attendee_user_ids, status, requested_by
           )
           VALUES
             (
               $1, 'student_details', now() - interval '7 days', 'online',
               'https://meet.campus-erp.in/completed-student-details', $2::bigint[], 'done', $3
             ),
             (
               $1, 'notice_board', now() + interval '5 days', 'online',
               'https://meet.campus-erp.in/upcoming-notice-board-demo', $2::bigint[], 'scheduled', $3
             ),
             (
               $1, 'library', now() + interval '9 days', 'hybrid',
               'https://meet.campus-erp.in/library-scanout-walkthrough', $2::bigint[], 'scheduled', $3
             )`,
          [instId, attendeeIds, seededFacUsers.rows[0]?.id || userId]
        );
      }

      const exReferrals = await client.query(
        `SELECT COUNT(*) FROM referral WHERE institution_id = $1`,
        [instId]
      );
      if (Number(exReferrals.rows[0]?.count || 0) === 0) {
        await client.query(
          `INSERT INTO referral (
             institution_id, referrer_user_id, referred_name, contact_name, contact_phone, contact_email, status, reward_points
           )
           VALUES
             (
               $1, $2, 'Malnad Autonomous Institute of Engineering',
               'Dr. Raghavendra Rao', '+91 9845123400', 'principal@malnad-engg.edu.in', 'converted', 500
             ),
             (
               $1, $2, 'Cauvery Affiliated College of Arts & Commerce',
               'Prof. Savitha Deshpande', '+91 9880445566', 'registrar@cauvery-college.edu.in', 'submitted', 50
             )`,
          [instId, userId]
        );
      }

      await client.query(
        `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by, updated_at)
         VALUES (
           $1, 'help_desk', 'library_auto_scan_out',
           '{"enabled":true,"scan_out_time":"20:00","grace_minutes":15,"notify_members":true,"weekend_scan_out_time":"18:00"}'::jsonb,
           $2, now()
         )
         ON CONFLICT (institution_id, module_code, key) DO NOTHING`,
        [instId, userId]
      );

      const exHdTmpl = await client.query(
        `SELECT COUNT(*) FROM document_template WHERE institution_id = $1 AND module_code = 'help_desk'`,
        [instId]
      );
      if (Number(exHdTmpl.rows[0]?.count || 0) === 0) {
        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
           )
           VALUES
             (
               $1, 'help_desk', 'other', 'Official Help Desk Service Request Logbook Register',
               'A4', 'portrait',
               '<div class="helpdesk-print"><h2>{{report_title}}</h2><p>Generated on {{generated_at}}</p>{{content_html}}</div>',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Help Desk & Service Request Logbook</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Generated by Campus ERP Help Desk</footer>'
               ),
               true,
               ARRAY['institute_name', 'institute_code', 'report_title', 'generated_at', 'content_html']
             ),
             (
               $1, 'help_desk', 'certificate', 'Campus ERP Module Training Completion Certificate',
               'A4', 'landscape',
               '<div style="border:3px double #1E3A5F;padding:32px;text-align:center;"><h1>Certificate of Module Proficiency</h1><p>This certifies that <strong>{{participant_name}}</strong> of <strong>{{institute_name}}</strong> has completed official training in <strong>{{module_name}}</strong> on {{completed_at}} (Certificate No: {{certificate_no}}).</p></div>',
               jsonb_build_object(
                 'header_html', '<header style="text-align:center;"><h3>{{institute_name}} ({{institute_code}})</h3></header>',
                 'footer_html', '<footer style="text-align:center;font-size:11px;">Verified by Campus ERP Help Desk & Training Academy</footer>'
               ),
               true,
               ARRAY['institute_name', 'institute_code', 'participant_name', 'module_name', 'completed_at', 'certificate_no']
             )`,
          [instId]
        );
      }

      // =======================================================================
      // Seed SMS, Email and WhatsApp Panel (Prompt 11 — module_code = 'sms_panel')
      // =======================================================================

      // 1. Switch on sms_panel for the demo colleges (off by default for new unconfigured colleges)
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'sms_panel', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      // 2. Provision per-college integration_account rows (secret_ref pointers only, never plain text)
      const twilioAccRes = await client.query(
        `INSERT INTO integration_account (institution_id, kind, provider, public_config, secret_ref, is_active)
         VALUES ($1, 'sms', 'twilio', $2::jsonb, $3, true)
         ON CONFLICT (institution_id, kind, provider)
         DO UPDATE SET public_config = EXCLUDED.public_config, is_active = true
         RETURNING id`,
        [
          instId,
          JSON.stringify({ messaging_service_sid: `MG_${c.code}_dlt`, dlt_region: 'IN' }),
          `vault://campus-erp/${c.code}/twilio-auth-token`,
        ]
      );
      const twilioAccId = twilioAccRes.rows[0].id;

      const resendAccRes = await client.query(
        `INSERT INTO integration_account (institution_id, kind, provider, public_config, secret_ref, is_active)
         VALUES ($1, 'email', 'resend', $2::jsonb, $3, true)
         ON CONFLICT (institution_id, kind, provider)
         DO UPDATE SET public_config = EXCLUDED.public_config, is_active = true
         RETURNING id`,
        [
          instId,
          JSON.stringify({ from_domain: `${c.code.replace('_', '-')}.campus-erp.in` }),
          `vault://campus-erp/${c.code}/resend-api-key`,
        ]
      );
      const resendAccId = resendAccRes.rows[0].id;

      await client.query(
        `INSERT INTO integration_account (institution_id, kind, provider, public_config, secret_ref, is_active)
         VALUES ($1, 'whatsapp', 'twilio_whatsapp', $2::jsonb, $3, true)
         ON CONFLICT (institution_id, kind, provider)
         DO UPDATE SET public_config = EXCLUDED.public_config, is_active = true`,
        [
          instId,
          JSON.stringify({ business_number: '+918045670000' }),
          `vault://campus-erp/${c.code}/whatsapp-token`,
        ]
      );

      // 3. Register DLT Sender IDs (sms_sender_id)
      const approvedSenderRes = await client.query(
        `INSERT INTO sms_sender_id (institution_id, integration_account_id, sender_id, dlt_entity_id, status)
         VALUES ($1, $2, 'CMPERP', '1201159000008811223', 'approved')
         ON CONFLICT (institution_id, sender_id)
         DO UPDATE SET status = 'approved', dlt_entity_id = EXCLUDED.dlt_entity_id
         RETURNING id`,
        [instId, twilioAccId]
      );
      const approvedSenderId = approvedSenderRes.rows[0].id;

      await client.query(
        `INSERT INTO sms_sender_id (institution_id, integration_account_id, sender_id, dlt_entity_id, status)
         VALUES ($1, $2, 'CMPEXM', '1201159000008811223', 'pending')
         ON CONFLICT (institution_id, sender_id) DO NOTHING`,
        [instId, twilioAccId]
      );

      // 4. Register User in access_grant for SMS Panel dispatch
      if (seededFacUsers.rows.length > 0) {
        const facSenderUid = seededFacUsers.rows[0].id;
        await client.query(
          `INSERT INTO user_module_access (institution_id, user_id, module_code, granted_by)
           VALUES ($1, $2, 'sms_panel', $3)
           ON CONFLICT DO NOTHING`,
          [instId, facSenderUid, userId]
        );
        const exSmsGrant = await client.query(
          `SELECT id FROM access_grant
           WHERE institution_id = $1 AND module_code = 'sms_panel' AND user_id = $2 LIMIT 1`,
          [instId, facSenderUid]
        );
        if (exSmsGrant.rows.length === 0) {
          await client.query(
            `INSERT INTO access_grant (
               institution_id, module_code, screen, user_id, scope, can_view, can_add, can_edit, can_delete, granted_by
             )
             VALUES (
               $1, 'sms_panel', 'sms_panel.send', $2,
               '{"channels":["sms","email","whatsapp"],"daily_limit":500}'::jsonb,
               true, true, false, false, $3
             )`,
            [instId, facSenderUid, userId]
          );
        }
      }

      // 5. Seed DLT SMS, Resend Email & WhatsApp Templates (message_template) and Delivery Reports (message)
      const exSmsTmpl = await client.query(
        `SELECT COUNT(*) FROM message_template WHERE institution_id = $1 AND dlt_template_id = '1207161000007744110'`,
        [instId]
      );
      if (Number(exSmsTmpl.rows[0]?.count || 0) === 0) {
        const feeSmsTmpl = await client.query(
          `INSERT INTO message_template (institution_id, channel, name, body, dlt_template_id, is_approved, sender_id)
           VALUES (
             $1, 'sms', 'Semester Fee Due Reminder (DLT)',
             'Dear {{student_name}}, your semester fee installment is due on {{due_date}}. Pay online on Campus ERP.',
             '1207161000007744110', true, $2
           )
           RETURNING id`,
          [instId, approvedSenderId]
        );
        await client.query(
          `INSERT INTO message_template (institution_id, channel, name, body, dlt_template_id, is_approved, sender_id)
           VALUES
             (
               $1, 'sms', 'Draft Convocation SMS (Unapproved)',
               'Convocation rehearsal starts at 09:30 IST in Main Auditorium. - Campus ERP',
               NULL, false, $2
             ),
             (
               $1, 'email', 'Academic Term Welcome Email (Resend)',
               '<p>Dear {{student_name}}, welcome to the new semester at Campus ERP.</p>',
               NULL, true, NULL
             ),
             (
               $1, 'whatsapp', 'Practical Exam Schedule Alert (WhatsApp)',
               'Hello {{student_name}}, your practical batch exam timetable is live on Campus ERP.',
               NULL, true, NULL
             )`,
          [instId, approvedSenderId]
        );

        const samplePersonId = allStudRows.rows[0]?.person_id || personId;
        await client.query(
          `INSERT INTO message (
             institution_id, template_id, channel, to_person_id, to_address, body, status,
             provider_ref, credits_used, sent_at, account_id, provider_message_id, delivered_at, error
           )
           VALUES
             (
               $1, $2, 'sms', $3, '+919845011101',
               'Dear Aarav Deshmukh, your semester fee installment is due on 31/12/2026. Pay online on Campus ERP.',
               'delivered', 'twilio', 1, now() - interval '3 hours', $4,
               $6, now() - interval '3 hours' + interval '6 seconds', NULL
             ),
             (
               $1, $2, 'sms', $3, '+919845099999',
               'Dear Student, your semester fee installment is due on 31/12/2026. Pay online on Campus ERP.',
               'failed', 'twilio', 1, now() - interval '2 hours', $4,
               $7, NULL, 'Twilio Error 30005: Unknown destination handset'
             ),
             (
               $1, NULL, 'email', $3, 'student1@demo.campus-erp.in',
               'Subject: Academic Term Welcome\n\nDear Aarav Deshmukh, welcome to the new semester at Campus ERP.',
               'delivered', 'resend', 1, now() - interval '1 hour', $5,
               $8, now() - interval '59 minutes', NULL
             )`,
          [
            instId,
            feeSmsTmpl.rows[0].id,
            samplePersonId,
            twilioAccId,
            resendAccId,
            `SMseed${c.code}0001`,
            `SMseed${c.code}0002`,
            `re_seed_${c.code}_0001`,
          ]
        );
      }

      // 6. SMS Settings (module_setting) & Editable Delivery Report Print Template (document_template)
      await client.query(
        `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by, updated_at)
         VALUES (
           $1, 'sms_panel', 'messaging_settings',
           $2::jsonb,
           $3, now()
         )
         ON CONFLICT (institution_id, module_code, key) DO NOTHING`,
        [
          instId,
          JSON.stringify({
            default_sender_id: String(approvedSenderId),
            dlt_principal_entity_id: '1201159000008811223',
            daily_sms_cap: 15000,
            credit_low_threshold: 500,
            unicode_sms_enabled: true,
            enable_whatsapp_fallback: true,
            default_reply_to_email: c.adminEmail,
          }),
          userId,
        ]
      );

      const exSmsPrintTmpl = await client.query(
        `SELECT COUNT(*) FROM document_template WHERE institution_id = $1 AND module_code = 'sms_panel'`,
        [instId]
      );
      if (Number(exSmsPrintTmpl.rows[0]?.count || 0) === 0) {
        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
           )
           VALUES (
             $1, 'sms_panel', 'other', 'Official SMS, Email & WhatsApp Delivery Audit Register',
             'A4', 'landscape',
             '<div class="sms-delivery-print"><h2>{{report_title}}</h2><p>Generated on {{generated_at}}</p>{{content_html}}</div>',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Messaging & DLT Compliance Register</p></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Generated by Campus ERP SMS, Email and WhatsApp Panel</footer>'
             ),
             true,
             ARRAY['institute_name', 'institute_code', 'report_title', 'generated_at', 'content_html']
           )`,
          [instId]
        );
      }

      // =======================================================================
      // Seed Admissions Module (Prompt 12 — module_code = 'admissions')
      // =======================================================================

      // 1. Switch on admissions for the demo colleges (off by default for new colleges)
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'admissions', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      // 2. Provision Razorpay payment integration_account (secret_ref only, never plain text)
      const razorpayAccRes = await client.query(
        `INSERT INTO integration_account (institution_id, kind, provider, public_config, secret_ref, is_active)
         VALUES ($1, 'payment', 'razorpay', $2::jsonb, $3, true)
         ON CONFLICT (institution_id, kind, provider)
         DO UPDATE SET public_config = EXCLUDED.public_config, is_active = true
         RETURNING id`,
        [
          instId,
          JSON.stringify({ key_id: `rzp_test_${c.code}_01`, currency: 'INR' }),
          `vault://campus-erp/${c.code}/razorpay-key-secret`,
        ]
      );
      const razorpayAccId = razorpayAccRes.rows[0].id;

      // 3. Seed Admissions Master Lists (lookup_value)
      const admissionLookups = [
        { list: 'admission_type', code: 'cap_cet', label: 'CAP / State CET Merit' },
        { list: 'admission_type', code: 'institutional_merit', label: 'Institutional Merit Round' },
        { list: 'admission_type', code: 'management_quota', label: 'Management / Institute Level' },
        { list: 'admission_type', code: 'lateral_dse', label: 'Direct Second Year (Lateral Entry)' },
        { list: 'admission_batch', code: 'ay_2026_monsoon', label: '2026-27 Monsoon Intake' },
        { list: 'admission_batch', code: 'ay_2026_winter', label: '2026-27 Winter Intake' },
        { list: 'admission_status', code: 'provisional', label: 'Provisional Admission' },
        { list: 'admission_status', code: 'confirmed', label: 'Confirmed Admission' },
        { list: 'admission_status', code: 'cancelled', label: 'Admission Cancelled' },
        { list: 'payment_category', code: 'regular_fee', label: 'Regular Full Fee' },
        { list: 'payment_category', code: 'tfws', label: 'Tuition Fee Waiver Scheme (TFWS)' },
        { list: 'payment_category', code: 'scholarship_ebc', label: 'Government Scholarship / EBC' },
        { list: 'religion', code: 'hinduism', label: 'Hinduism' },
        { list: 'religion', code: 'islam', label: 'Islam' },
        { list: 'religion', code: 'christianity', label: 'Christianity' },
        { list: 'religion', code: 'sikhism', label: 'Sikhism' },
        { list: 'religion', code: 'buddhism', label: 'Buddhism' },
        { list: 'religion', code: 'jainism', label: 'Jainism' },
        { list: 'student_type', code: 'regular_day', label: 'Regular Day Scholar' },
        { list: 'student_type', code: 'hosteller', label: 'Campus Hosteller' },
        { list: 'student_type', code: 'lateral_regular', label: 'Lateral Regular' },
        { list: 'document_type', code: 'ssc_marksheet', label: 'Class 10 (SSC) Marksheet' },
        { list: 'document_type', code: 'hsc_marksheet', label: 'Class 12 (HSC / Diploma) Marksheet' },
        { list: 'document_type', code: 'transfer_cert', label: 'School / College Leaving Certificate (TC)' },
        { list: 'document_type', code: 'caste_cert', label: 'Caste / EWS Validity Certificate' },
        { list: 'document_type', code: 'aadhaar_kyc', label: 'Aadhaar Identity Proof' },
        { list: 'blood_group', code: 'A+', label: 'A+' },
        { list: 'blood_group', code: 'A-', label: 'A-' },
        { list: 'blood_group', code: 'B+', label: 'B+' },
        { list: 'blood_group', code: 'B-', label: 'B-' },
        { list: 'blood_group', code: 'O+', label: 'O+' },
        { list: 'blood_group', code: 'O-', label: 'O-' },
        { list: 'blood_group', code: 'AB+', label: 'AB+' },
        { list: 'blood_group', code: 'AB-', label: 'AB-' },
        { list: 'nationality', code: 'indian', label: 'Indian' },
        { list: 'nationality', code: 'nri', label: 'Non-Resident Indian (NRI)' },
        { list: 'nationality', code: 'oci', label: 'Overseas Citizen of India (OCI)' },
      ];
      for (const item of admissionLookups) {
        const exLv = await client.query(
          `SELECT id FROM lookup_value WHERE institution_id = $1 AND list_code = $2 AND label = $3 AND parent_id IS NULL LIMIT 1`,
          [instId, item.list, item.label]
        );
        if (exLv.rows.length === 0) {
          await client.query(
            `INSERT INTO lookup_value (institution_id, list_code, code, label, is_active)
             VALUES ($1, $2, $3, $4, true)`,
            [instId, item.list, item.code, item.label]
          );
        }
      }

      // Hierarchical caste_category sub-category (OBC -> OBC-NCL)
      const obcParentRes = await client.query(
        `SELECT id FROM lookup_value WHERE institution_id = $1 AND list_code = 'caste_category' AND code = 'obc' LIMIT 1`,
        [instId]
      );
      if (obcParentRes.rows[0]?.id) {
        await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, parent_id, is_active)
           VALUES ($1, 'caste_category', 'obc_ncl', 'OBC Non-Creamy Layer (NCL)', $2, true)
           ON CONFLICT DO NOTHING`,
          [instId, obcParentRes.rows[0].id]
        );
      }

      // Fetch lookup IDs to enrich seeded students
      const lvRows = await client.query(
        `SELECT id, list_code, code FROM lookup_value WHERE institution_id = $1`,
        [instId]
      );
      const findLv = (list: string, code: string) =>
        lvRows.rows.find((r: any) => r.list_code === list && r.code === code)?.id || null;

      // 4. Number Series for Admission & GRN (Single Admission Series serving Multiple Programs)
      const allProgRows = await client.query(
        `SELECT id FROM program WHERE institution_id = $1 AND is_active = true ORDER BY id ASC`,
        [instId]
      );
      const activeProgramIds = allProgRows.rows.map((r: any) => Number(r.id));

      const admSeriesRes = await client.query(
        `INSERT INTO number_series (institution_id, purpose, name, prefix, suffix, next_number, pad_to, academic_year_id, program_ids, is_active)
         VALUES ($1, 'admission', 'Unified UG/PG Admission Series', $2, '', 1011, 4, $3, $4::bigint[], true)
         ON CONFLICT (institution_id, purpose, name)
         DO UPDATE SET program_ids = EXCLUDED.program_ids, is_active = true
         RETURNING id`,
        [instId, `ADM-${shortName}-26-`, ayId, activeProgramIds]
      );
      const admSeriesId = admSeriesRes.rows[0].id;

      const grnSeriesRes = await client.query(
        `INSERT INTO number_series (institution_id, purpose, name, prefix, suffix, next_number, pad_to, academic_year_id, program_ids, is_active)
         VALUES ($1, 'grn', 'General Register Number (GRN) Series', $2, '', 2011, 4, $3, $4::bigint[], true)
         ON CONFLICT (institution_id, purpose, name)
         DO UPDATE SET program_ids = EXCLUDED.program_ids, is_active = true
         RETURNING id`,
        [instId, `GRN-${shortName}-`, ayId, activeProgramIds]
      );
      const grnSeriesId = grnSeriesRes.rows[0].id;

      // Link seeded students to admission lookups, series, nationality & domicile_state
      await client.query(
        `UPDATE student
         SET admission_series_id = COALESCE(admission_series_id, $2),
             grn_series_id = COALESCE(grn_series_id, $3),
             admission_type_id = COALESCE(admission_type_id, $4),
             admission_batch_id = COALESCE(admission_batch_id, $5),
             student_type_id = COALESCE(student_type_id, $6),
             payment_category_id = COALESCE(payment_category_id, $7),
             religion_id = COALESCE(religion_id, $8),
             caste_category_id = COALESCE(caste_category_id, $9),
             nationality = COALESCE(nationality, 'Indian'),
             domicile_state = COALESCE(domicile_state, 'Karnataka')
         WHERE institution_id = $1`,
        [
          instId,
          admSeriesId,
          grnSeriesId,
          findLv('admission_type', 'cap_cet'),
          findLv('admission_batch', 'ay_2026_monsoon'),
          findLv('student_type', 'regular_day'),
          findLv('payment_category', 'regular_fee'),
          findLv('religion', 'hinduism'),
          findLv('caste_category', 'general'),
        ]
      );

      // Seed an excess wallet entry on first student so Excess Refund Amount Report has sample data
      if (allStudRows.rows[0]?.id) {
        const exWallet = await client.query(
          `SELECT id FROM student_wallet_entry WHERE institution_id = $1 AND student_id = $2 LIMIT 1`,
          [instId, allStudRows.rows[0].id]
        );
        if (exWallet.rows.length === 0) {
          await client.query(
            `INSERT INTO student_wallet_entry (institution_id, student_id, amount, source, remarks)
             VALUES ($1, $2, 4500.00, 'excess_payment', 'Scholarship adjustment excess refundable balance')`,
            [instId, allStudRows.rows[0].id]
          );
        }
      }

      // 5. Year-wise Intake Capacity (intake_capacity)
      const genCatId = findLv('caste_category', 'general');
      const obcCatId = findLv('caste_category', 'obc');
      const exIntakeOverall = await client.query(
        `SELECT id FROM intake_capacity WHERE institution_id = $1 AND academic_year_id = $2 AND program_id = $3 AND category_id IS NULL LIMIT 1`,
        [instId, ayId, progId]
      );
      if (exIntakeOverall.rows.length === 0) {
        await client.query(
          `INSERT INTO intake_capacity (institution_id, academic_year_id, program_id, category_id, seats, allow_override)
           VALUES ($1, $2, $3, NULL, 120, true)`,
          [instId, ayId, progId]
        );
      }
      if (genCatId) {
        await client.query(
          `INSERT INTO intake_capacity (institution_id, academic_year_id, program_id, category_id, seats, allow_override)
           VALUES ($1, $2, $3, $4, 60, true)
           ON CONFLICT (academic_year_id, program_id, category_id) DO NOTHING`,
          [instId, ayId, progId, genCatId]
        );
      }
      if (obcCatId) {
        await client.query(
          `INSERT INTO intake_capacity (institution_id, academic_year_id, program_id, category_id, seats, allow_override)
           VALUES ($1, $2, $3, $4, 32, false)
           ON CONFLICT (academic_year_id, program_id, category_id) DO NOTHING`,
          [instId, ayId, progId, obcCatId]
        );
      }

      // 6. Editable Document Templates for Admissions (letter, receipt, custom header/QR, report)
      const exAdmDocTmpl = await client.query(
        `SELECT COUNT(*) FROM document_template WHERE institution_id = $1 AND module_code = 'admissions'`,
        [instId]
      );
      if (Number(exAdmDocTmpl.rows[0]?.count || 0) === 0) {
        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
           )
           VALUES
             (
               $1, 'admissions', 'admission_letter', 'Official Provisional Admission Offer Letter',
               'A4', 'portrait',
               '<div style="padding:24px;font-family:sans-serif;"><h2>Provisional Admission Offer Letter</h2><p>Date: {{issued_date}}</p><p>Dear <strong>{{applicant_name}}</strong>,</p><p>Congratulations! You have been provisionally selected for admission to <strong>{{program_name}}</strong> for Academic Year <strong>{{academic_year}}</strong> under <strong>{{admission_type}}</strong> (Admission No: <strong>{{admission_no}}</strong>).</p><p>Please complete document verification and fee payment before the due date.</p></div>',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Office of Admissions</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Official Admission Offer | Generated by Campus ERP</footer>'
               ),
               true,
               ARRAY['institute_name', 'institute_code', 'applicant_name', 'program_name', 'academic_year', 'admission_type', 'admission_no', 'issued_date']
             ),
             (
               $1, 'admissions', 'admission_receipt', 'Application & Registration Fee Receipt',
               'A4', 'portrait',
               '<div style="padding:20px;font-family:sans-serif;"><h2>Application Fee Receipt</h2><p>Receipt Ref: <strong>{{receipt_no}}</strong> | Date: {{paid_date}}</p><p>Received with thanks from <strong>{{applicant_name}}</strong> a sum of <strong>INR {{amount}}</strong> towards Online Application Form <strong>{{form_title}}</strong>.</p></div>',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Admissions Fee Counter</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Computer Generated Receipt | Campus ERP</footer>'
               ),
               true,
               ARRAY['institute_name', 'institute_code', 'receipt_no', 'paid_date', 'applicant_name', 'amount', 'form_title']
             ),
             (
               $1, 'admissions', 'report_header_footer', 'Admissions Custom Header & QR Code Banner',
               'A4', 'portrait',
               '<div class="admissions-qr-header">{{content_html}}<div style="margin-top:16px;font-size:11px;">Scan QR / Public Link: {{public_url}}</div></div>',
               jsonb_build_object(
                 'header_html', '<header style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #23362F;padding-bottom:10px;"><div><h2>{{institute_name}}</h2><p>{{institute_code}} | Admissions Portal</p></div><div>QR: {{public_slug}}</div></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Scan QR to verify online enquiry & application | Campus ERP</footer>'
               ),
               true,
               ARRAY['institute_name', 'institute_code', 'public_slug', 'public_url', 'content_html']
             ),
             (
               $1, 'admissions', 'student_report', 'Admissions Master Report & Response Register',
               'A4', 'landscape',
               '<div class="admissions-report"><h2>{{report_title}}</h2><p>Generated on {{generated_at}}</p>{{content_html}}</div>',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Admissions Statistical Register</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Generated by Campus ERP Admissions Module</footer>'
               ),
               true,
               ARRAY['institute_name', 'institute_code', 'report_title', 'generated_at', 'content_html']
             )`,
          [instId]
        );
      }

      const letterTmplRow = await client.query(
        `SELECT id FROM document_template WHERE institution_id = $1 AND module_code = 'admissions' AND kind = 'admission_letter' LIMIT 1`,
        [instId]
      );
      const receiptTmplRow = await client.query(
        `SELECT id FROM document_template WHERE institution_id = $1 AND module_code = 'admissions' AND kind = 'admission_receipt' LIMIT 1`,
        [instId]
      );
      const headerTmplRow = await client.query(
        `SELECT id FROM document_template WHERE institution_id = $1 AND module_code = 'admissions' AND kind = 'report_header_footer' LIMIT 1`,
        [instId]
      );

      // 7. Form Categories, Public Enquiry/Admission Form, Statuses, Responses & Merit List
      const pubCatRes = await client.query(
        `INSERT INTO form_category (institution_id, name, audience, is_active)
         VALUES ($1, 'UG & PG Online Admission Enquiry', 'public', true)
         ON CONFLICT (institution_id, name) DO UPDATE SET is_active = true
         RETURNING id`,
        [instId]
      );
      const appCatRes = await client.query(
        `INSERT INTO form_category (institution_id, name, audience, is_active)
         VALUES ($1, 'Enrolled Student Academic Applications', 'learner', true)
         ON CONFLICT (institution_id, name) DO UPDATE SET is_active = true
         RETURNING id`,
        [instId]
      );

      const publicSlug = `${c.code.replace('_', '-')}-ug-admission-2026`;
      const enqFormRes = await client.query(
        `SELECT id FROM form_definition WHERE public_slug = $1 LIMIT 1`,
        [publicSlug]
      );
      let enqFormId = enqFormRes.rows[0]?.id;
      if (!enqFormId) {
        const insForm = await client.query(
          `INSERT INTO form_definition (
             institution_id, purpose, category, title, audience, schema, require_otp, public_slug, status,
             category_id, program_ids, academic_year_id, fee_amount, confirmation_message,
             receipt_template_id, letter_template_id, header_template_id, is_active
           )
           VALUES (
             $1, 'admission_enquiry', 'UG Admission', 'UG First Year Online Enquiry & Admission Form 2026-27',
             'public', $2::jsonb, true, $3, 'open',
             $4, $5::bigint[], $6, 500.00, 'Registration Completed Successfully',
             $7, $8, $9, true
           )
           RETURNING id`,
          [
            instId,
            JSON.stringify({
              template_code: 'template_3',
              require_aadhaar_otp: false,
              fields: [
                { key: 'applicant_name', label: 'Full Name (as per 12th Marksheet)', field_type: 'text', is_required: true, max_length: 250, auto_capitalize: true, is_active: true, mapping: 'person.full_name' },
                { key: 'email', label: 'Applicant Email', field_type: 'email', is_required: true, is_active: true, mapping: 'person.email' },
                { key: 'phone', label: 'Mobile Number', field_type: 'phone', is_required: true, is_active: true, mapping: 'person.phone' },
                { key: 'district', label: 'District', field_type: 'text', is_required: true, is_active: true, mapping: 'person.address.district' },
                { key: 'state', label: 'Domicile State', field_type: 'select', options: ['Karnataka', 'Maharashtra', 'Tamil Nadu', 'Delhi', 'Gujarat'], is_required: true, is_active: true, mapping: 'student.domicile_state' },
                { key: 'qualifying_pct', label: '12th / CET Aggregate Percentage', field_type: 'decimal', is_required: true, is_active: true, mapping: 'evaluation.qualifying_pct' },
                { key: 'guardian_name', label: 'Parent / Guardian Full Name', field_type: 'text', is_required: true, is_active: true, mapping: 'guardian.name' },
                { key: 'guardian_phone', label: 'Parent / Guardian Mobile', field_type: 'phone', is_required: true, is_active: true, mapping: 'guardian.phone' },
              ],
            }),
            publicSlug,
            pubCatRes.rows[0].id,
            [progId],
            ayId,
            receiptTmplRow.rows[0]?.id || null,
            letterTmplRow.rows[0]?.id || null,
            headerTmplRow.rows[0]?.id || null,
          ]
        );
        enqFormId = insForm.rows[0].id;

        // Form Status Definitions
        const st1 = await client.query(
          `INSERT INTO form_status_def (institution_id, form_id, name, colour, seq, approver_user_ids, allows_edit, is_final)
           VALUES ($1, $2, 'Submitted', '#1E3A5F', 1, $3::bigint[], true, false) RETURNING id`,
          [instId, enqFormId, [userId]]
        );
        const st2 = await client.query(
          `INSERT INTO form_status_def (institution_id, form_id, name, colour, seq, approver_user_ids, allows_edit, is_final)
           VALUES ($1, $2, 'Shortlisted', '#E3A21A', 2, $3::bigint[], true, false) RETURNING id`,
          [instId, enqFormId, [userId]]
        );
        await client.query(
          `INSERT INTO form_status_def (institution_id, form_id, name, colour, seq, approver_user_ids, allows_edit, is_final)
           VALUES ($1, $2, 'Admitted', '#1F7A4D', 3, $3::bigint[], false, true)`,
          [instId, enqFormId, [userId]]
        );

        // Seed 2 sample online form responses + admission_enquiry + merit_list
        const resp1 = await client.query(
          `INSERT INTO form_response (
             institution_id, form_id, answers, status, status_id, amount_due, is_active, evaluated_score
           )
           VALUES ($1, $2, $3::jsonb, 'Shortlisted', $4, 500.00, true, 94.50)
           RETURNING id`,
          [
            instId,
            enqFormId,
            JSON.stringify({
              applicant_name: 'Meera Krishnan',
              first_name: 'Meera',
              last_name: 'Krishnan',
              gender: 'female',
              email: `meera.applicant@${c.code}.edu`,
              phone: '+919845123401',
              district: 'Bengaluru Urban',
              city: 'Bengaluru',
              state: 'Karnataka',
              qualifying_pct: 94.5,
              program_id: String(progId),
              guardian_name: 'Ramesh Krishnan',
              guardian_relation: 'Father',
              guardian_phone: '+919845123402',
              annual_income: '650000.00',
            }),
            st2.rows[0].id,
          ]
        );
        const enq1 = await client.query(
          `INSERT INTO admission_enquiry (
             institution_id, form_response_id, program_id, academic_year_id, applicant_name, email, phone, source, status, stage, score
           )
           VALUES ($1, $2, $3, $4, 'Meera Krishnan', $5, '+919845123401', 'website', 'approved', 'qualified', 95)
           RETURNING id`,
          [instId, resp1.rows[0].id, progId, ayId, `meera.applicant@${c.code}.edu`]
        );

        const resp2 = await client.query(
          `INSERT INTO form_response (
             institution_id, form_id, answers, status, status_id, amount_due, is_active, evaluated_score
           )
           VALUES ($1, $2, $3::jsonb, 'Submitted', $4, 500.00, true, 88.25)
           RETURNING id`,
          [
            instId,
            enqFormId,
            JSON.stringify({
              applicant_name: "Rohan D'Souza",
              first_name: 'Rohan',
              last_name: "D'Souza",
              gender: 'male',
              email: `rohan.applicant@${c.code}.edu`,
              phone: '+919845123403',
              district: 'Mysuru',
              city: 'Mysuru',
              state: 'Karnataka',
              qualifying_pct: 88.25,
              program_id: String(progId),
              guardian_name: "Agnes D'Souza",
              guardian_relation: 'Mother',
              guardian_phone: '+919845123404',
              annual_income: '540000.00',
            }),
            st1.rows[0].id,
          ]
        );
        const enq2 = await client.query(
          `INSERT INTO admission_enquiry (
             institution_id, form_response_id, program_id, academic_year_id, applicant_name, email, phone, source, status, stage, score
           )
           VALUES ($1, $2, $3, $4, 'Rohan D''Souza', $5, '+919845123403', 'website', 'new', 'applied', 88)
           RETURNING id`,
          [instId, resp2.rows[0].id, progId, ayId, `rohan.applicant@${c.code}.edu`]
        );

        // Merit List & Entries
        const mlRes = await client.query(
          `INSERT INTO merit_list (institution_id, program_id, academic_year_id, round, category, rule, status)
           VALUES ($1, $2, $3, 1, 'Open Merit', '{"weight_qualifying_pct": 100, "tie_breaker": "date_of_birth"}'::jsonb, 'published')
           RETURNING id`,
          [instId, progId, ayId]
        );
        await client.query(
          `INSERT INTO merit_list_entry (institution_id, merit_list_id, enquiry_id, rank, score, decision)
           VALUES
             ($1, $2, $3, 1, 94.500, 'offered'),
             ($1, $2, $4, 2, 88.250, 'pending')`,
          [instId, mlRes.rows[0].id, enq1.rows[0].id, enq2.rows[0].id]
        );
      }

      // 8. Student Application Form (audience = 'students') & Assignment
      const exAppForm = await client.query(
        `SELECT id FROM form_definition WHERE institution_id = $1 AND purpose = 'generic' AND audience = 'students' LIMIT 1`,
        [instId]
      );
      if (exAppForm.rows.length === 0) {
        const appFormIns = await client.query(
          `INSERT INTO form_definition (
             institution_id, purpose, category, title, audience, schema, require_otp, status,
             category_id, program_ids, academic_year_id, confirmation_message, is_active
           )
           VALUES (
             $1, 'generic', 'Scholarship & Bonafide Application', 'Annual Scholarship & Document Verification Application',
             'students', $2::jsonb, false, 'open',
             $3, $4::bigint[], $5, 'Application Submitted for Verification', true
           )
           RETURNING id`,
          [
            instId,
            JSON.stringify({
              fields: [
                { key: 'scholarship_scheme', label: 'Scholarship Scheme Name', field_type: 'text', is_required: true, auto_capitalize: true, is_active: true },
                { key: 'bank_ifsc', label: 'Student Bank IFSC Code', field_type: 'text', is_required: true, auto_capitalize: true, is_active: true },
              ],
            }),
            appCatRes.rows[0].id,
            [progId],
            ayId,
          ]
        );
        const appSt1 = await client.query(
          `INSERT INTO form_status_def (institution_id, form_id, name, colour, seq, approver_user_ids, allows_edit, is_final)
           VALUES ($1, $2, 'Under Verification', '#E3A21A', 1, $3::bigint[], true, false) RETURNING id`,
          [instId, appFormIns.rows[0].id, [userId]]
        );
        await client.query(
          `INSERT INTO form_status_def (institution_id, form_id, name, colour, seq, approver_user_ids, allows_edit, is_final)
           VALUES ($1, $2, 'Verified & Locked', '#1F7A4D', 2, $3::bigint[], false, true)`,
          [instId, appFormIns.rows[0].id, [userId]]
        );
        await client.query(
          `INSERT INTO form_assignment (institution_id, form_id, section_id, due_on, assigned_by)
           VALUES ($1, $2, $3, CURRENT_DATE + interval '30 days', $4)`,
          [instId, appFormIns.rows[0].id, sectionId, userId]
        );
        if (allStudRows.rows[0]?.id) {
          await client.query(
            `INSERT INTO form_response (
               institution_id, form_id, respondent_person_id, student_id, answers, status, status_id, is_active
             )
             VALUES ($1, $2, $3, $4, '{"scholarship_scheme":"POST MATRIC MERIT SCHOLARSHIP","bank_ifsc":"SBIN0001234"}'::jsonb, 'Under Verification', $5, true)`,
            [instId, appFormIns.rows[0].id, allStudRows.rows[0].person_id, allStudRows.rows[0].id, appSt1.rows[0].id]
          );
        }
      }

      // 9. Profile Template & Profile Change Request (Admin + Student Web)
      const exProfTmpl = await client.query(
        `SELECT id FROM profile_template WHERE institution_id = $1 AND applies_to = 'student' LIMIT 1`,
        [instId]
      );
      if (exProfTmpl.rows.length === 0) {
        const ptIns = await client.query(
          `INSERT INTO profile_template (institution_id, applies_to, name, fields)
           VALUES ($1, 'student', 'NEP 2020 Holistic Student Profile Template', $2::jsonb)
           RETURNING id`,
          [
            instId,
            JSON.stringify({
              sections: [
                {
                  id: 'sec_personal',
                  title: 'Personal & Regional Identity',
                  fields: [
                    { key: 'regional_name', label: 'Name in Regional Language', field_type: 'text', is_required: false, source: 'new' },
                    { key: 'blood_group', label: 'Blood Group', field_type: 'select', options: ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'], is_required: true, source: 'existing' },
                    { key: 'abc_id', label: 'Academic Bank of Credits (ABC) ID', field_type: 'text', is_required: false, source: 'existing' },
                  ],
                },
                {
                  id: 'sec_contact',
                  title: 'Permanent & Local Address',
                  fields: [
                    { key: 'district', label: 'Home District', field_type: 'text', is_required: true, source: 'new' },
                    { key: 'emergency_phone', label: 'Emergency Guardian Contact', field_type: 'phone', is_required: true, source: 'new' },
                  ],
                },
              ],
              assigned_student_ids: allStudRows.rows.slice(0, 5).map((s: any) => Number(s.id)),
            }),
          ]
        );
        if (allStudRows.rows[0]?.person_id) {
          await client.query(
            `UPDATE person SET extra = COALESCE(extra, '{}'::jsonb) || jsonb_build_object('profile_template_id', $2::text) WHERE id = $1`,
            [allStudRows.rows[0].person_id, String(ptIns.rows[0].id)]
          );
          await client.query(
            `INSERT INTO profile_change_request (institution_id, person_id, changes, status)
             VALUES ($1, $2, '{"phone":"+91 9777700199","regional_name":"आरव देशमुख","district":"Pune"}'::jsonb, 'pending')`,
            [instId, allStudRows.rows[0].person_id]
          );
        }
      }

      // 10. Student Documents (person_document) & Admission API Allowed Origins + Module Settings
      if (allStudRows.rows[0]?.person_id) {
        const exDoc = await client.query(
          `SELECT id FROM person_document WHERE institution_id = $1 AND person_id = $2 LIMIT 1`,
          [instId, allStudRows.rows[0].person_id]
        );
        if (exDoc.rows.length === 0) {
          const sfRes = await client.query(
            `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
             VALUES ($1, $2, 'hsc_marksheet_verified.pdf', 'application/pdf', 184320, $3)
             RETURNING id`,
            [instId, `admissions/${c.code}/docs/hsc_marksheet_1.pdf`, userId]
          );
          await client.query(
            `INSERT INTO person_document (institution_id, person_id, document_type_id, title, file_id, status, verified_by, verified_at, remarks)
             VALUES ($1, $2, $3, 'Class 12 (HSC) Original Marksheet', $4, 'verified', $5, now(), 'Original verified at admission counter')`,
            [instId, allStudRows.rows[0].person_id, findLv('document_type', 'hsc_marksheet'), sfRes.rows[0].id, userId]
          );
        }
      }

      await client.query(
        `INSERT INTO api_allowed_origin (institution_id, integration, kind, value)
         VALUES
           ($1, 'admission_api', 'domain', $2),
           ($1, 'admission_api', 'ip', '203.0.113.10')
         ON CONFLICT (institution_id, integration, kind, value) DO NOTHING`,
        [instId, `admissions.${c.host}`]
      );

      await client.query(
        `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by, updated_at)
         VALUES ($1, 'admissions', 'admission_settings', $2::jsonb, $3, now())
         ON CONFLICT (institution_id, module_code, key) DO NOTHING`,
        [
          instId,
          JSON.stringify({
            online_confirmation_message: 'Registration Completed Successfully',
            enable_email_acknowledgment: true,
            enable_whatsapp_acknowledgment: true,
            automated_faculty_alert_emails: [c.adminEmail],
            require_mobile_otp_default: true,
            enable_aadhaar_otp_kyc: true,
            resequence_roll_numbers_on_cancel: false,
            attachment_customization_enquiry_only: true,
            student_name_display_format: 'first_last',
            razorpay_account_id: String(razorpayAccId),
            twilio_account_id: String(twilioAccId),
            resend_account_id: String(resendAccId),
          }),
          userId,
        ]
      );

      // =======================================================================
      // Seed Forms Module (Prompt 13 — module_code = 'forms')
      // =======================================================================

      // 1. Switch on forms for the demo colleges (off by default for new colleges)
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'forms', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      // 2. Editable Print & QR Document Template for Forms (document_template)
      const exFormsTmpl = await client.query(
        `SELECT id FROM document_template WHERE institution_id = $1 AND module_code = 'forms' LIMIT 1`,
        [instId]
      );
      let formsHeaderTmplId = exFormsTmpl.rows[0]?.id || null;
      if (!formsHeaderTmplId) {
        const insFormsTmpl = await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
           )
           VALUES (
             $1, 'forms', 'other', 'Official Form Definition, QR Poster & Response Summary',
             'A4', 'portrait',
             '<div class="forms-print"><h2>{{form_title}}</h2><p>Category: {{category_name}} | Audience: {{audience}} | Generated: {{generated_at}}</p>{{content_html}}</div>',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Campus ERP Forms Engine</p></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Generated by Campus ERP Forms Builder</footer>'
             ),
             true,
             ARRAY['institute_name', 'institute_code', 'form_title', 'category_name', 'audience', 'generated_at', 'content_html']
           )
           RETURNING id`,
          [instId]
        );
        formsHeaderTmplId = insFormsTmpl.rows[0].id;
      }

      // 3. Form Categories for Public & Learner Forms (form_category)
      const pubFormCatRes = await client.query(
        `INSERT INTO form_category (institution_id, name, audience, is_active)
         VALUES ($1, 'Public Campus & Industry Survey Forms', 'public', true)
         ON CONFLICT (institution_id, name) DO UPDATE SET is_active = true
         RETURNING id`,
        [instId]
      );
      const learnerFormCatRes = await client.query(
        `INSERT INTO form_category (institution_id, name, audience, is_active)
         VALUES ($1, 'Learner Semester Declarations & Consent Forms', 'learner', true)
         ON CONFLICT (institution_id, name) DO UPDATE SET is_active = true
         RETURNING id`,
        [instId]
      );

      // 4. Seed a Public Form (gets public_slug + QR code, multi-section schema with validation & conditional visibility)
      const pubFormSlug = `${c.code.replace('_', '-')}-industry-workshop-rsvp`;
      const exPubForm = await client.query(
        `SELECT id FROM form_definition WHERE public_slug = $1 LIMIT 1`,
        [pubFormSlug]
      );
      if (exPubForm.rows.length === 0) {
        const pubFormIns = await client.query(
          `INSERT INTO form_definition (
             institution_id, purpose, category, title, audience, schema, require_otp, public_slug, status,
             category_id, academic_year_id, confirmation_message, header_template_id, is_active
           )
           VALUES (
             $1, 'generic', 'Public Survey', 'Annual Industry-Academia Colloquium Public RSVP Form',
             'public', $2::jsonb, false, $3, 'open',
             $4, $5, 'Thank you! Your public form response has been recorded.', $6, true
           )
           RETURNING id`,
          [
            instId,
            JSON.stringify({
              version: 1,
              sections: [
                {
                  id: 'sec_participant',
                  title: 'Participant Profile',
                  description: 'Visitor and delegate details',
                  sort_order: 1,
                  fields: [
                    {
                      key: 'participant_name',
                      label: 'Participant Full Name',
                      field_type: 'text',
                      is_required: true,
                      is_active: true,
                      validation: { min_length: 2, max_length: 150 },
                    },
                    {
                      key: 'participant_email',
                      label: 'Work or Academic Email',
                      field_type: 'email',
                      is_required: true,
                      is_active: true,
                    },
                    {
                      key: 'delegate_type',
                      label: 'Delegate Category',
                      field_type: 'select',
                      options: ['Industry Partner', 'Academic Researcher', 'Alumni Guest'],
                      is_required: true,
                      is_active: true,
                    },
                    {
                      key: 'organisation_name',
                      label: 'Company / Industry Organisation Name',
                      field_type: 'text',
                      is_required: true,
                      is_active: true,
                      validation: { min_length: 2, max_length: 150 },
                      conditional_visibility: {
                        depends_on: 'delegate_type',
                        operator: 'equals',
                        value: 'Industry Partner',
                      },
                    },
                  ],
                },
              ],
            }),
            pubFormSlug,
            pubFormCatRes.rows[0].id,
            ayId,
            formsHeaderTmplId,
          ]
        );
        await client.query(
          `INSERT INTO form_response (institution_id, form_id, answers, status, is_active)
           VALUES ($1, $2, $3::jsonb, 'submitted', true)`,
          [
            instId,
            pubFormIns.rows[0].id,
            JSON.stringify({
              participant_name: 'Dr. Siddharth Kulkarni',
              participant_email: 's.kulkarni@techlabs.example.in',
              delegate_type: 'Industry Partner',
              organisation_name: 'Bharat Semiconductor Labs',
            }),
          ]
        );
      }

      // 5. Seed a Learner Form (requires sign-in, public_slug = NULL, assigned via form_assignment)
      const exLearnerForm = await client.query(
        `SELECT id FROM form_definition
         WHERE institution_id = $1 AND category_id = $2 AND audience = 'students' LIMIT 1`,
        [instId, learnerFormCatRes.rows[0].id]
      );
      if (exLearnerForm.rows.length === 0) {
        const lrnFormIns = await client.query(
          `INSERT INTO form_definition (
             institution_id, purpose, category, title, audience, schema, require_otp, public_slug, status,
             category_id, program_ids, academic_year_id, confirmation_message, header_template_id, is_active
           )
           VALUES (
             $1, 'generic', 'Learner Declaration', 'Semester Internship & Lab Safety Undertaking (Learner Form)',
             'students', $2::jsonb, false, NULL, 'open',
             $3, $4::bigint[], $5, 'Your learner declaration has been submitted.', $6, true
           )
           RETURNING id`,
          [
            instId,
            JSON.stringify({
              version: 1,
              sections: [
                {
                  id: 'sec_declaration',
                  title: 'Lab Safety & Internship Preference',
                  sort_order: 1,
                  fields: [
                    {
                      key: 'safety_acknowledged',
                      label: 'I agree to follow departmental lab safety protocols',
                      field_type: 'select',
                      options: ['Yes', 'No'],
                      is_required: true,
                      is_active: true,
                    },
                    {
                      key: 'opting_external_internship',
                      label: 'Are you opting for an external industry internship?',
                      field_type: 'select',
                      options: ['Yes', 'No'],
                      is_required: true,
                      is_active: true,
                    },
                    {
                      key: 'host_company_city',
                      label: 'Host Company & City',
                      field_type: 'text',
                      is_required: true,
                      is_active: true,
                      validation: { min_length: 3, max_length: 160 },
                      conditional_visibility: {
                        depends_on: 'opting_external_internship',
                        operator: 'equals',
                        value: 'Yes',
                      },
                    },
                  ],
                },
              ],
            }),
            learnerFormCatRes.rows[0].id,
            [progId],
            ayId,
            formsHeaderTmplId,
          ]
        );
        await client.query(
          `INSERT INTO form_assignment (institution_id, form_id, section_id, due_on, assigned_by)
           VALUES ($1, $2, $3, CURRENT_DATE + interval '21 days', $4)`,
          [instId, lrnFormIns.rows[0].id, sectionId, userId]
        );
        if (allStudRows.rows[0]?.id) {
          await client.query(
            `INSERT INTO form_response (
               institution_id, form_id, respondent_person_id, student_id, answers, status, is_active
             )
             VALUES ($1, $2, $3, $4, $5::jsonb, 'submitted', true)`,
            [
              instId,
              lrnFormIns.rows[0].id,
              allStudRows.rows[0].person_id,
              allStudRows.rows[0].id,
              JSON.stringify({
                safety_acknowledged: 'Yes',
                opting_external_internship: 'No',
              }),
            ]
          );
        }
      }

      // =======================================================================
      // Seed Admission CRM Module (Prompt 14 — module_code = 'admission_crm')
      // =======================================================================

      // 1. Switch on admission_crm for demo colleges (requires admissions + sms_panel)
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'admission_crm', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      // 2. Lead Sources & Conversion Funnel Stages (lookup_value)
      const crmLookups = [
        { list: 'lead_source', code: 'website', label: 'College Website Enquiry', order: 1, meta: {} },
        { list: 'lead_source', code: 'state_cet', label: 'State CET Counselling', order: 2, meta: {} },
        { list: 'lead_source', code: 'edu_fair', label: 'Regional Education Fair', order: 3, meta: {} },
        { list: 'crm_funnel_stage', code: 'lead', label: 'New Lead', order: 1, meta: { canonical_stage: 'lead', colour: '#1E3A5F' } },
        { list: 'crm_funnel_stage', code: 'qualified', label: 'Counselled & Qualified', order: 2, meta: { canonical_stage: 'qualified', colour: '#E3A21A' } },
        { list: 'crm_funnel_stage', code: 'applied', label: 'Application Submitted', order: 3, meta: { canonical_stage: 'applied', colour: '#2563EB' } },
        { list: 'crm_funnel_stage', code: 'offered', label: 'Admission Offered', order: 4, meta: { canonical_stage: 'offered', colour: '#7C3AED' } },
        { list: 'crm_funnel_stage', code: 'admitted', label: 'Admitted & Enrolled', order: 5, meta: { canonical_stage: 'admitted', colour: '#1F7A4D' } },
        { list: 'crm_funnel_stage', code: 'dropped', label: 'Dropped / Lost', order: 6, meta: { canonical_stage: 'dropped', colour: '#B42318' } },
      ];
      for (const lv of crmLookups) {
        const exLv = await client.query(
          `SELECT id FROM lookup_value WHERE institution_id = $1 AND list_code = $2 AND label = $3 LIMIT 1`,
          [instId, lv.list, lv.label]
        );
        if (exLv.rows.length === 0) {
          await client.query(
            `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active, meta)
             VALUES ($1, $2, $3, $4, $5, true, $6::jsonb)`,
            [instId, lv.list, lv.code, lv.label, lv.order, JSON.stringify(lv.meta)]
          );
        }
      }

      const webSourceRow = await client.query(
        `SELECT id FROM lookup_value WHERE institution_id = $1 AND list_code = 'lead_source' AND code = 'website' LIMIT 1`,
        [instId]
      );
      const webLeadSourceId = webSourceRow.rows[0]?.id || null;

      // 3. Publishers & Consultancy (crm_publisher)
      const pubCode1 = `PUB-${c.code.toUpperCase()}-PORTAL`;
      const pubCode2 = `CONS-${c.code.toUpperCase()}-VIDYASETU`;
      await client.query(
        `INSERT INTO crm_publisher (institution_id, name, kind, tracking_code, cost_per_lead, commission_pct, is_active)
         VALUES
           ($1, 'HigherEd India Admissions Portal', 'publisher', $2, 120.00, NULL, true),
           ($1, 'VidyaSetu Academic Consultancy', 'consultancy', $3, 0.00, 6.50, true)
         ON CONFLICT (tracking_code) DO NOTHING`,
        [instId, pubCode1, pubCode2]
      );
      const pubRows = await client.query(
        `SELECT id, kind FROM crm_publisher WHERE institution_id = $1 ORDER BY id ASC`,
        [instId]
      );
      const mainPubId = pubRows.rows.find((r: any) => r.kind === 'publisher')?.id || null;
      const mainConsId = pubRows.rows.find((r: any) => r.kind === 'consultancy')?.id || null;

      // 4. Ad Campaigns, Counselling Team, Assignment Rules, Drip Sequences, Leads & Activities
      const exCrmCamp = await client.query(`SELECT id FROM crm_campaign WHERE institution_id = $1 LIMIT 1`, [instId]);
      if (exCrmCamp.rows.length === 0) {
        const campIns = await client.query(
          `INSERT INTO crm_campaign (institution_id, academic_year_id, name, channel, publisher_name, budget, starts_on, ends_on)
           VALUES
             ($1, $2, 'UG Engineering CET Digital Outreach 2026-27', 'social', 'Meta & Search Ads', 225000.00, '2026-04-01', '2026-09-30'),
             ($1, $2, 'South & West India Education Fair Circuit', 'fair', 'HigherEd India Admissions Portal', 140000.00, '2026-05-01', '2026-08-15')
           RETURNING id`,
          [instId, ayId]
        );
        const camp1Id = campIns.rows[0].id;

        // Team & Members
        const counsellorUser1 = seededFacUsers.rows[0]?.id || userId;
        const counsellorUser2 = seededFacUsers.rows[1]?.id || userId;
        const teamIns = await client.query(
          `INSERT INTO crm_team (institution_id, name, lead_user_id)
           VALUES ($1, 'UG Engineering & Sciences Counselling Pod', $2)
           RETURNING id`,
          [instId, userId]
        );
        await client.query(
          `INSERT INTO crm_team_member (institution_id, team_id, user_id)
           VALUES ($1, $2, $3), ($1, $2, $4)
           ON CONFLICT DO NOTHING`,
          [instId, teamIns.rows[0].id, counsellorUser1, counsellorUser2]
        );

        // Priority & Default Assignment Rules
        await client.query(
          `INSERT INTO crm_assignment_rule (
             institution_id, name, lead_source_ids, program_ids, counsellor_user_ids, strategy, is_default, priority, is_active
           )
           VALUES
             ($1, 'B.Tech Website Priority Round-Robin Rule', $2::bigint[], $3::bigint[], $4::bigint[], 'round_robin', false, 10, true),
             ($1, 'Default Campus Counselling Fallback Rule', '{}'::bigint[], '{}'::bigint[], $4::bigint[], 'load_balanced', true, 100, true)`,
          [
            instId,
            webLeadSourceId ? [webLeadSourceId] : [],
            [progId],
            Array.from(new Set([Number(counsellorUser1), Number(counsellorUser2)])),
          ]
        );

        // Enrich existing enquiries & add CRM leads + duplicate lead + raw leads
        const counsellorEmpId = allEmpRes.rows[0]?.id || null;
        const crmEnq1 = await client.query(
          `INSERT INTO admission_enquiry (
             institution_id, program_id, academic_year_id, applicant_name, email, phone, country_code,
             source, status, stage, score, assigned_to, campaign_id, publisher_id, lead_source_id, is_verified
           )
           VALUES ($1, $2, $3, 'Pranav Kulkarni', $4, '+919845770101', '+91', 'publisher', 'interested', 'offered', 91, $5, $6, $7, $8, true)
           RETURNING id`,
          [instId, progId, ayId, `pranav.crm@${c.code}.edu`, counsellorEmpId, camp1Id, mainPubId, webLeadSourceId]
        );
        const crmEnq2 = await client.query(
          `INSERT INTO admission_enquiry (
             institution_id, program_id, academic_year_id, applicant_name, email, phone, country_code,
             source, status, stage, score, assigned_to, campaign_id, publisher_id, is_verified, student_id
           )
           VALUES ($1, $2, $3, 'Shreya Deshpande', $4, '+919845770102', '+91', 'consultancy', 'registered', 'admitted', 94, $5, $6, $7, true, $8)
           RETURNING id`,
          [
            instId,
            progId,
            ayId,
            `shreya.crm@${c.code}.edu`,
            counsellorEmpId,
            camp1Id,
            mainConsId,
            allStudRows.rows[0]?.id || null,
          ]
        );
        // Duplicate enquiry linked to crmEnq1
        await client.query(
          `INSERT INTO admission_enquiry (
             institution_id, program_id, academic_year_id, applicant_name, email, phone, country_code,
             source, status, stage, score, assigned_to, duplicate_of_id, is_verified
           )
           VALUES ($1, $2, $3, 'Pranav R. Kulkarni', $4, '+919845770101', '+91', 'facebook_webhook', 'new', 'lead', 72, $5, $6, false)`,
          [instId, progId, ayId, `pranav.crm@${c.code}.edu`, counsellorEmpId, crmEnq1.rows[0].id]
        );

        // Activities, Follow-ups, IVR Calls, Queries, Offer, Workflows
        await client.query(
          `INSERT INTO crm_activity (institution_id, enquiry_id, kind, by_user_id, duration_s, outcome, body)
           VALUES
             ($1, $2, 'call_out', $4, 240, 'interested', 'Explained autonomous CBCS curriculum and placement statistics.'),
             ($1, $2, 'whatsapp', $4, NULL, 'delivered', 'Shared digital prospectus and fee structure brochure via WhatsApp.'),
             ($1, $3, 'visit', $4, 1800, 'completed', 'Campus lab tour completed with parents; verified original CET scorecard.')`,
          [instId, crmEnq1.rows[0].id, crmEnq2.rows[0].id, userId]
        );
        await client.query(
          `INSERT INTO enquiry_followup (institution_id, enquiry_id, channel, note, next_on, by_user)
           VALUES ($1, $2, 'call', 'Confirm offer acceptance and hostel booking before deadline', CURRENT_DATE + interval '3 days', $3)`,
          [instId, crmEnq1.rows[0].id, userId]
        );
        await client.query(
          `INSERT INTO crm_call (institution_id, enquiry_id, counsellor_user_id, direction, provider_call_id, status, duration_sec, started_at)
           VALUES
             ($1, $2, $4, 'outbound', $5, 'answered', 240, now() - interval '2 hours'),
             ($1, $3, $4, 'inbound', $6, 'missed', 0, now() - interval '45 minutes')`,
          [
            instId,
            crmEnq1.rows[0].id,
            crmEnq2.rows[0].id,
            userId,
            `CA_SEED_${c.code}_1`,
            `CA_SEED_${c.code}_2`,
          ]
        );
        await client.query(
          `INSERT INTO crm_query (institution_id, enquiry_id, question, answer, answered_by, status)
           VALUES
             ($1, $2, 'Can tuition fee be paid in two semester installments?', 'Yes, semester-wise fee payment is permitted as per institute norms.', $3, 'answered'),
             ($1, $2, 'What is the reporting date for first-semester induction?', NULL, NULL, 'open')`,
          [instId, crmEnq1.rows[0].id, userId]
        );
        await client.query(
          `INSERT INTO admission_offer (institution_id, enquiry_id, program_id, identity_verified_at, valid_until, status)
           VALUES ($1, $2, $3, now(), CURRENT_DATE + interval '15 days', 'issued')`,
          [instId, crmEnq1.rows[0].id, progId]
        );
        await client.query(
          `INSERT INTO crm_raw_lead (institution_id, source, publisher_id, payload, phone, email, status)
           VALUES
             ($1, 'facebook_webhook', $2, '{"applicant_name":"Devika Menon","city":"Kochi","campaign_name":"Meta B.Tech 2026"}'::jsonb, '+919845770199', $3, 'new'),
             ($1, 'import', $2, '{"applicant_name":"Harshvardhan Patil","city":"Kolhapur","program_code":"BTECH-CSE"}'::jsonb, '+919845770198', $4, 'new')`,
          [instId, mainPubId, `devika.raw@${c.code}.edu`, `harsh.raw@${c.code}.edu`]
        );
        await client.query(
          `INSERT INTO crm_workflow (institution_id, name, trigger, conditions, actions, is_active)
           VALUES (
             $1,
             'Auto-Schedule 24h Welcome Call on New Website Lead',
             'lead_created',
             '{"source":"website"}'::jsonb,
             '[{"type":"create_followup","channel":"call","delay_days":1,"note":"24-hour SLA welcome counselling call"}]'::jsonb,
             true
           )`,
          [instId]
        );

        // Drip Sequence + Steps + Enrollment
        const waTmplIns = await client.query(
          `INSERT INTO message_template (institution_id, channel, name, body, is_approved)
           VALUES ($1, 'whatsapp', 'CRM Admission Welcome Brochure WhatsApp', 'Hello {{applicant_name}}, thank you for your enquiry for {{program_name}}. Our counselling desk is available to assist you.', true)
           RETURNING id`,
          [instId]
        );
        const seqIns = await client.query(
          `INSERT INTO crm_sequence (institution_id, name, trigger_stage, is_active)
           VALUES ($1, 'UG Prospective Applicant Nurture Drip', 'lead', true)
           RETURNING id`,
          [instId]
        );
        await client.query(
          `INSERT INTO crm_sequence_step (institution_id, sequence_id, seq, delay_hours, template_id)
           VALUES ($1, $2, 1, 2, $3)`,
          [instId, seqIns.rows[0].id, waTmplIns.rows[0].id]
        );
        await client.query(
          `INSERT INTO crm_sequence_enrollment (institution_id, sequence_id, enquiry_id, next_step, next_run_at)
           VALUES ($1, $2, $3, 1, now() + interval '2 hours')
           ON CONFLICT DO NOTHING`,
          [instId, seqIns.rows[0].id, crmEnq1.rows[0].id]
        );

        // Multi-Round Applicant Evaluation
        const r1 = await client.query(
          `INSERT INTO crm_evaluation_round (institution_id, program_id, seq, name, max_score, weightage)
           VALUES ($1, $2, 1, 'Entrance Aptitude Assessment', 100.00, 60.00) RETURNING id`,
          [instId, progId]
        );
        const r2 = await client.query(
          `INSERT INTO crm_evaluation_round (institution_id, program_id, seq, name, max_score, weightage)
           VALUES ($1, $2, 2, 'Faculty Panel Personal Interview', 100.00, 40.00) RETURNING id`,
          [instId, progId]
        );
        const anyFormResp = await client.query(
          `SELECT id FROM form_response WHERE institution_id = $1 ORDER BY id ASC LIMIT 1`,
          [instId]
        );
        if (anyFormResp.rows[0]?.id) {
          await client.query(
            `INSERT INTO crm_evaluation_score (institution_id, round_id, form_response_id, score, result, remarks, evaluator_user_id)
             VALUES
               ($1, $2, $4, 88.00, 'pass', 'Strong analytical reasoning', $5),
               ($1, $3, $4, 92.00, 'pass', 'Clear academic motivation', $5)
             ON CONFLICT DO NOTHING`,
            [instId, r1.rows[0].id, r2.rows[0].id, anyFormResp.rows[0].id, userId]
          );
        }

        // Website Integration Widget, Report Builder Definition, Print Templates & Module Settings
        await client.query(
          `INSERT INTO website_widget (institution_id, kind, title, public_token, config, is_active)
           VALUES ($1, 'crm_web_widget', 'Homepage Admission Counselling Enquiry Widget', $2, '{"theme_color":"#1E3A5F","button_label":"Request Counselling Callback"}'::jsonb, true)
           ON CONFLICT (public_token) DO NOTHING`,
          [instId, `crmw_${c.code}_homepage_2026`]
        );

        const repDefIns = await client.query(
          `INSERT INTO report_definition (institution_id, module_code, code, name, framework, definition, is_template, created_by)
           VALUES ($1, 'admission_crm', 'crm_publisher_conversion_audit', 'Publisher & Funnel Conversion Audit Report', 'custom', '{"data_source":"publishers"}'::jsonb, false, $2)
           RETURNING id`,
          [instId, userId]
        );
        await client.query(
          `INSERT INTO report_run (institution_id, report_definition_id, academic_year_id, status, data, generated_by, generated_at)
           VALUES ($1, $2, $3, 'generated', '{"report_name":"Publisher & Funnel Conversion Audit Report","row_count":2,"columns":["name","kind","total_leads"],"rows":[]}'::jsonb, $4, now())`,
          [instId, repDefIns.rows[0].id, ayId, userId]
        );

        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
           )
           VALUES
             (
               $1, 'admission_crm', 'admission_letter', 'Official Provisional Admission Offer Letter',
               'A4', 'portrait',
               '<div class="crm-offer-letter"><h2>Provisional Admission Offer Letter</h2><p>Date: {{generated_at}}</p><p>Dear <strong>{{applicant_name}}</strong>,</p><p>We are pleased to offer you provisional admission to <strong>{{program_name}}</strong>. Offer valid until <strong>{{valid_until}}</strong>.</p>{{content_html}}</div>',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Admission Counselling Office</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Generated by Campus ERP Admission CRM</footer>'
               ),
               true,
               ARRAY['institute_name', 'institute_code', 'applicant_name', 'program_name', 'valid_until', 'generated_at', 'content_html']
             ),
             (
               $1, 'admission_crm', 'other', 'Admission CRM Leads, Consultancy & Analytics Register',
               'A4', 'landscape',
               '<div class="crm-register"><h2>{{report_title}}</h2><p>Generated on {{generated_at}}</p>{{content_html}}</div>',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Admission CRM Register</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Campus ERP Admission CRM</footer>'
               ),
               true,
               ARRAY['institute_name', 'institute_code', 'report_title', 'generated_at', 'content_html']
             )`,
          [instId]
        );

        await client.query(
          `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by, updated_at)
           VALUES
             ($1, 'admission_crm', 'crm_settings', $2::jsonb, $4, now()),
             ($1, 'admission_crm', 'whatsapp_settings', $3::jsonb, $4, now())
           ON CONFLICT (institution_id, module_code, key) DO NOTHING`,
          [
            instId,
            JSON.stringify({
              default_country_code: '+91',
              allow_multiple_programs_in_application: true,
              max_programs_per_application: 3,
              duplicate_owner_in_app_alert: true,
              meta_verify_token: 'campus_erp_meta_verify_2026',
              meta_app_secret_ref: 'meta_webhook_secret_2026',
              facebook_auto_convert_to_lead: false,
              ivr_enabled: true,
            }),
            JSON.stringify({
              auto_welcome_on_new_lead: true,
              send_offer_letter_alert: true,
              followup_reminder_whatsapp: true,
              welcome_template_id: String(waTmplIns.rows[0].id),
              business_display_number: '+91 80 4090 5500',
            }),
            userId,
          ]
        );
      }

      // =======================================================================
      // Seed Fees & Online Payment (Prompt 15 — module code: fees)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'fees', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      // Ensure College Admin has all newly added fees.* permissions
      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'fees.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      // Grant Student & Parent self-service fees portal permissions
      const portalFeePermCodes = [
        'fees.fee_invoice.view',
        'fees.payment.view',
        'fees.payment_request.create',
        'fees.optional_fee_offer.view',
        'fees.student_installment.view',
      ];
      const portalRolesRes = await client.query(
        `SELECT id FROM role WHERE institution_id = $1 AND code IN ('student', 'parent')`,
        [instId]
      );
      const portalPermsRes = await client.query(
        `SELECT id FROM permission WHERE code = ANY($1::text[])`,
        [portalFeePermCodes]
      );
      for (const rRow of portalRolesRes.rows) {
        for (const pRow of portalPermsRes.rows) {
          await client.query(
            `INSERT INTO role_permission (role_id, permission_id)
             VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [rRow.id, pRow.id]
          );
        }
      }

      const existingFeeStructs = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM fee_structure WHERE institution_id = $1 AND name = 'UG First Year General Merit Structure 2026-27'`,
        [instId]
      );
      if (existingFeeStructs.rows[0].cnt === 0 && allStudRows.rows.length >= 2) {
        const instTag = c.code === 'demo_auto' ? 'DAIT' : 'DAASC';
        const stA = allStudRows.rows[0];
        const stB = allStudRows.rows[1];

        // 1. Parent Heads & Head Groups
        const phAcad = await client.query(
          `INSERT INTO fee_head_group (institution_id, kind, name, is_active)
           VALUES ($1, 'parent_head', 'Academic Core Fees', true)
           ON CONFLICT (institution_id, kind, name) DO UPDATE SET is_active = true
           RETURNING id`,
          [instId]
        );
        const phFac = await client.query(
          `INSERT INTO fee_head_group (institution_id, kind, name, is_active)
           VALUES ($1, 'parent_head', 'Residential & Transport Facilities', true)
           ON CONFLICT (institution_id, kind, name) DO UPDATE SET is_active = true
           RETURNING id`,
          [instId]
        );
        const hgSem = await client.query(
          `INSERT INTO fee_head_group (institution_id, kind, name, is_active)
           VALUES ($1, 'head_group', 'Semester Tuition Group', true)
           ON CONFLICT (institution_id, kind, name) DO UPDATE SET is_active = true
           RETURNING id`,
          [instId]
        );

        // 2. Bank Name, Purposes, Bank Account & Razorpay Integration Account
        const sbiLookup = await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
           VALUES ($1, 'bank_name', 'sbi', 'State Bank of India', 1, true)
           ON CONFLICT (institution_id, list_code, label, parent_id) DO UPDATE SET is_active = true
           RETURNING id`,
          [instId]
        );
        const purpBonafide = await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
           VALUES ($1, 'receipt_purpose', 'bonafide_cert', 'Bonafide & Transcript Certificate Fee', 1, true)
           ON CONFLICT (institution_id, list_code, label, parent_id) DO UPDATE SET is_active = true
           RETURNING id`,
          [instId]
        );
        await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
           VALUES
             ($1, 'payment_category', 'general', 'General Merit', 1, true),
             ($1, 'payment_category', 'scholarship', 'Scholarship Category', 2, true),
             ($1, 'student_type', 'regular', 'Regular Full-Time', 1, true)
           ON CONFLICT (institution_id, list_code, label, parent_id) DO NOTHING`,
          [instId]
        );

        const bankAcc = await client.query(
          `INSERT INTO bank_account (institution_id, bank_name_id, account_name, account_no, ifsc, branch, purpose, is_active)
           VALUES ($1, $2, $3, $4, 'SBIN0004321', 'Knowledge Park Branch', ARRAY['fees','challan'], true)
           ON CONFLICT (institution_id, account_no) DO UPDATE SET is_active = true
           RETURNING id`,
          [instId, sbiLookup.rows[0].id, `${instTag} Principal Fee Collection Account`, `30980011${instId}01`]
        );

        const rzpAcc = await client.query(
          `INSERT INTO integration_account (institution_id, kind, provider, public_config, secret_ref, is_active)
           VALUES ($1, 'payment', 'razorpay', $2::jsonb, 'razorpay_webhook_secret_2026', true)
           ON CONFLICT (institution_id, kind, provider) DO UPDATE SET secret_ref = 'razorpay_webhook_secret_2026', is_active = true
           RETURNING id`,
          [instId, JSON.stringify({ key_id: `rzp_test_${c.code}_2026` })]
        );

        // 3. Separate Receipt & Challan Series
        const acaSeries = await client.query(
          `INSERT INTO number_series (institution_id, purpose, name, prefix, suffix, next_number, pad_to, academic_year_id, is_active)
           VALUES ($1, 'fee_receipt', 'Academic Fee Receipt Series 2026', $2, '', 3, 4, $3, true)
           ON CONFLICT (institution_id, purpose, name) DO UPDATE SET is_active = true
           RETURNING id`,
          [instId, `${instTag}-ACA-26-`, ayId]
        );
        const trnSeries = await client.query(
          `INSERT INTO number_series (institution_id, purpose, name, prefix, suffix, next_number, pad_to, academic_year_id, is_active)
           VALUES ($1, 'fee_receipt', 'Transport Fee Receipt Series 2026', $2, '', 1, 4, $3, true)
           ON CONFLICT (institution_id, purpose, name) DO UPDATE SET is_active = true
           RETURNING id`,
          [instId, `${instTag}-TRN-26-`, ayId]
        );
        const genSeries = await client.query(
          `INSERT INTO number_series (institution_id, purpose, name, prefix, suffix, next_number, pad_to, academic_year_id, is_active)
           VALUES ($1, 'general_receipt', 'General Fee Receipt Series 2026', $2, '', 4, 4, $3, true)
           ON CONFLICT (institution_id, purpose, name) DO UPDATE SET is_active = true
           RETURNING id`,
          [instId, `${instTag}-GEN-26-`, ayId]
        );
        const chlSeries = await client.query(
          `INSERT INTO number_series (institution_id, purpose, name, prefix, suffix, next_number, pad_to, academic_year_id, is_active)
           VALUES ($1, 'challan', 'Bank Fee Challan Series 2026', $2, '', 3, 4, $3, true)
           ON CONFLICT (institution_id, purpose, name) DO UPDATE SET is_active = true
           RETURNING id`,
          [instId, `${instTag}-CHL-26-`, ayId]
        );

        await client.query(
          `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by, updated_at)
           VALUES ($1, 'fees', 'facility_series_map', $2::jsonb, $3, now())
           ON CONFLICT (institution_id, module_code, key) DO UPDATE SET value = EXCLUDED.value`,
          [
            instId,
            JSON.stringify({
              academic: Number(acaSeries.rows[0].id),
              transport: Number(trnSeries.rows[0].id),
              general: Number(genSeries.rows[0].id),
              challan: Number(chlSeries.rows[0].id),
            }),
            userId,
          ]
        );

        // 4. Fee, Fine, Concession & Scholarship Heads
        const fhTuition = await client.query(
          `INSERT INTO fee_head (institution_id, name, head_type, facility, parent_head_id, head_group_id, bank_account_id, sort_order, custom_tag, is_active)
           VALUES ($1, 'Tuition Fee', 'fee', 'academic', $2, $3, $4, 1, 'CORE_TUITION', true) RETURNING id`,
          [instId, phAcad.rows[0].id, hgSem.rows[0].id, bankAcc.rows[0].id]
        );
        const fhLab = await client.query(
          `INSERT INTO fee_head (institution_id, name, head_type, facility, parent_head_id, head_group_id, bank_account_id, sort_order, custom_tag, is_active)
           VALUES ($1, 'Development & Laboratory Fee', 'fee', 'academic', $2, $3, $4, 2, 'LAB_DEV', true) RETURNING id`,
          [instId, phAcad.rows[0].id, hgSem.rows[0].id, bankAcc.rows[0].id]
        );
        const fhTransport = await client.query(
          `INSERT INTO fee_head (institution_id, name, head_type, facility, parent_head_id, bank_account_id, sort_order, custom_tag, is_active)
           VALUES ($1, 'Campus Bus Transport Fee', 'fee', 'transport', $2, $3, 3, 'BUS_FEE', true) RETURNING id`,
          [instId, phFac.rows[0].id, bankAcc.rows[0].id]
        );
        const fhHostel = await client.query(
          `INSERT INTO fee_head (institution_id, name, head_type, facility, parent_head_id, bank_account_id, sort_order, custom_tag, is_active)
           VALUES ($1, 'Hostel Residential Fee', 'fee', 'hostel', $2, $3, 4, 'HOSTEL_FEE', true) RETURNING id`,
          [instId, phFac.rows[0].id, bankAcc.rows[0].id]
        );
        const fhOptCert = await client.query(
          `INSERT INTO fee_head (institution_id, name, head_type, facility, is_optional, sort_order, custom_tag, is_active)
           VALUES ($1, 'Cloud & AI Industry Certification', 'fee', 'other', true, 5, 'OPT_AI_CERT', true) RETURNING id`,
          [instId]
        );
        const fhFine = await client.query(
          `INSERT INTO fee_head (institution_id, name, head_type, facility, sort_order, custom_tag, is_active)
           VALUES ($1, 'Late Instalment Fine', 'fine', 'academic', 6, 'INST_FINE', true) RETURNING id`,
          [instId]
        );
        const fhGovSch = await client.query(
          `INSERT INTO fee_head (institution_id, name, head_type, facility, sort_order, custom_tag, is_active)
           VALUES ($1, 'State Government Post-Matric Scholarship', 'scholarship', 'academic', 7, 'government', true) RETURNING id`,
          [instId]
        );
        const fhInstSch = await client.query(
          `INSERT INTO fee_head (institution_id, name, head_type, facility, sort_order, custom_tag, is_active)
           VALUES ($1, 'Founders Merit Institution Freeship', 'scholarship', 'academic', 8, 'institution', true) RETURNING id`,
          [instId]
        );

        // 5. Fee Structures & Items
        const fsGeneral = await client.query(
          `INSERT INTO fee_structure (institution_id, academic_year_id, program_id, name, category, meta)
           VALUES ($1, $2, $3, 'UG First Year General Merit Structure 2026-27', 'general', '{"currency":"INR"}'::jsonb)
           RETURNING id`,
          [instId, ayId, progId]
        );
        await client.query(
          `INSERT INTO fee_structure_item (institution_id, structure_id, fee_head_id, amount, due_on, installment_no)
           VALUES
             ($1, $2, $3, 60000.00, CURRENT_DATE + interval '15 days', 1),
             ($1, $2, $4, 25000.00, CURRENT_DATE + interval '15 days', 1)`,
          [instId, fsGeneral.rows[0].id, fhTuition.rows[0].id, fhLab.rows[0].id]
        );

        const fsScholarship = await client.query(
          `INSERT INTO fee_structure (institution_id, academic_year_id, program_id, name, category, meta)
           VALUES ($1, $2, $3, 'UG First Year Scholarship Category Structure 2026-27', 'scholarship', '{"currency":"INR"}'::jsonb)
           RETURNING id`,
          [instId, ayId, progId]
        );
        await client.query(
          `INSERT INTO fee_structure_item (institution_id, structure_id, fee_head_id, amount, due_on, installment_no)
           VALUES
             ($1, $2, $3, 40000.00, CURRENT_DATE + interval '15 days', 1),
             ($1, $2, $4, 15000.00, CURRENT_DATE + interval '15 days', 1)`,
          [instId, fsScholarship.rows[0].id, fhTuition.rows[0].id, fhLab.rows[0].id]
        );

        // Attach fee_invoice_line rows to existing seeded student invoices
        const seededInvs = await client.query(
          `SELECT id, student_id, total, balance FROM fee_invoice WHERE institution_id = $1 ORDER BY id ASC LIMIT 5`,
          [instId]
        );
        for (const inv of seededInvs.rows) {
          await client.query(`UPDATE fee_invoice SET structure_id = $1 WHERE id = $2`, [fsGeneral.rows[0].id, inv.id]);
          const hasLines = await client.query(`SELECT 1 FROM fee_invoice_line WHERE invoice_id = $1 LIMIT 1`, [inv.id]);
          if (hasLines.rows.length === 0) {
            await client.query(
              `INSERT INTO fee_invoice_line (institution_id, invoice_id, fee_head_id, amount, concession)
               VALUES
                 ($1, $2, $3, 60000.00, 0.00),
                 ($1, $2, $4, 25000.00, 0.00)`,
              [instId, inv.id, fhTuition.rows[0].id, fhLab.rows[0].id]
            );
          }
        }

        // Also add Transport & Hostel invoice for Student 2 so multi-facility portal is rich
        const facInv = await client.query(
          `INSERT INTO fee_invoice (institution_id, invoice_no, student_id, academic_year_id, issued_on, due_on, total, balance, status)
           VALUES ($1, $2, $3, $4, CURRENT_DATE - interval '10 days', CURRENT_DATE + interval '30 days', 62000.00, 62000.00, 'open')
           RETURNING id`,
          [instId, `INV-${instTag}-FAC-26-002`, stB.id, ayId]
        );
        await client.query(
          `INSERT INTO fee_invoice_line (institution_id, invoice_id, fee_head_id, amount, concession)
           VALUES
             ($1, $2, $3, 14000.00, 0.00),
             ($1, $2, $4, 48000.00, 0.00)`,
          [instId, facInv.rows[0].id, fhTransport.rows[0].id, fhHostel.rows[0].id]
        );

        // 6. Payments, Allocations, Cash Denominations & Gateway Order
        const st1InvId = seededInvs.rows[0]?.id;
        const pay1 = await client.query(
          `INSERT INTO payment (
             institution_id, receipt_no, payer_person_id, amount, mode, paid_at, collected_by,
             receipt_series_id, bank_account_id, facility, print_count
           )
           VALUES ($1, $2, $3, 45000.00, 'cash', now() - interval '5 days', $4, $5, $6, 'academic', 1)
           RETURNING id`,
          [instId, `${instTag}-ACA-26-0001`, stA.person_id, userId, acaSeries.rows[0].id, bankAcc.rows[0].id]
        );
        if (st1InvId) {
          await client.query(
            `INSERT INTO payment_allocation (institution_id, payment_id, invoice_id, amount)
             VALUES ($1, $2, $3, 45000.00)`,
            [instId, pay1.rows[0].id, st1InvId]
          );
        }
        await client.query(
          `INSERT INTO cash_denomination (institution_id, payment_id, face_value, count)
           VALUES ($1, $2, 500.00, 90)`,
          [instId, pay1.rows[0].id]
        );

        const pay2 = await client.query(
          `INSERT INTO payment (
             institution_id, receipt_no, payer_person_id, amount, mode, gateway_ref, paid_at, collected_by,
             receipt_series_id, bank_account_id, instrument_no, facility, print_count
           )
           VALUES ($1, $2, $3, 40000.00, 'upi', $4, now() - interval '2 days', $5, $6, $7, $4, 'academic', 2)
           RETURNING id`,
          [
            instId,
            `${instTag}-ACA-26-0002`,
            stA.person_id,
            `pay_rzp_seed_${c.code}_01`,
            userId,
            acaSeries.rows[0].id,
            bankAcc.rows[0].id,
          ]
        );
        if (st1InvId) {
          await client.query(
            `INSERT INTO payment_allocation (institution_id, payment_id, invoice_id, amount)
             VALUES ($1, $2, $3, 40000.00)`,
            [instId, pay2.rows[0].id, st1InvId]
          );
          await client.query(
            `INSERT INTO gateway_order (
               institution_id, account_id, invoice_id, amount, provider_order_id, provider_payment_id, signature_verified, status, payment_id
             )
             VALUES ($1, $2, $3, 40000.00, $4, $5, true, 'paid', $6)`,
            [
              instId,
              rzpAcc.rows[0].id,
              st1InvId,
              `order_rzp_seed_${c.code}_01`,
              `pay_rzp_seed_${c.code}_01`,
              pay2.rows[0].id,
            ]
          );
        }

        // 7. Concessions, Scholarships, Wallet Excess, Opening Balance & Optional Fee Offer
        await client.query(
          `INSERT INTO concession (institution_id, student_id, academic_year_id, source, scheme_name, fee_head_id, amount)
           VALUES ($1, $2, $3, 'institution', 'Merit Entrance Rank Waiver', $4, 5000.00)`,
          [instId, stB.id, ayId, fhTuition.rows[0].id]
        );
        await client.query(
          `INSERT INTO scholarship_award (institution_id, student_id, scholarship_head_id, academic_year_id, sanctioned_amount, received_amount, reference, status)
           VALUES
             ($1, $2, $4, $6, 25000.00, 15000.00, 'GOV-SCH-2026-101', 'sanctioned'),
             ($1, $3, $5, $6, 12000.00, 12000.00, 'INST-MERIT-2026-22', 'received')`,
          [instId, stA.id, stB.id, fhGovSch.rows[0].id, fhInstSch.rows[0].id, ayId]
        );
        await client.query(
          `INSERT INTO student_wallet_entry (institution_id, student_id, amount, source, remarks)
           VALUES ($1, $2, 2500.00, 'excess_payment', 'Excess credit available for next semester adjustment')`,
          [instId, stA.id]
        );
        await client.query(
          `INSERT INTO opening_balance (institution_id, student_id, academic_year_id, kind, amount)
           VALUES
             ($1, $2, $4, 'excess', 2500.00),
             ($1, $3, $4, 'due', 7500.00)
           ON CONFLICT DO NOTHING`,
          [instId, stA.id, stB.id, ayId]
        );
        await client.query(
          `INSERT INTO optional_fee_offer (institution_id, academic_year_id, fee_head_id, program_ids, amount, opens_on, closes_on)
           VALUES ($1, $2, $3, ARRAY[$4]::bigint[], 3500.00, CURRENT_DATE - interval '15 days', CURRENT_DATE + interval '60 days')`,
          [instId, ayId, fhOptCert.rows[0].id, progId]
        );

        // 8. Instalment Template, Student Instalments, Fine Rule, Challans, General Receipts, Payment Request & Category Change
        const instTmpl = await client.query(
          `INSERT INTO installment_template (institution_id, academic_year_id, name, facility, is_headwise, is_active)
           VALUES ($1, $2, 'Two-Part Academic Semester Plan', 'academic', true, true) RETURNING id`,
          [instId, ayId]
        );
        await client.query(
          `INSERT INTO installment_template_line (institution_id, template_id, seq, due_date, percent, fee_head_id)
           VALUES
             ($1, $2, 1, CURRENT_DATE + interval '10 days', 50.000, $3),
             ($1, $2, 2, CURRENT_DATE + interval '90 days', 50.000, $3)`,
          [instId, instTmpl.rows[0].id, fhTuition.rows[0].id]
        );
        const st2InvId = seededInvs.rows[1]?.id || null;
        const si1 = await client.query(
          `INSERT INTO student_installment (
             institution_id, student_id, invoice_id, template_id, facility, seq, fee_head_id, due_date, amount, paid_amount, status
           )
           VALUES ($1, $2, $3, $4, 'academic', 1, $5, CURRENT_DATE + interval '10 days', 20000.00, 0.00, 'due')
           RETURNING id`,
          [instId, stB.id, st2InvId, instTmpl.rows[0].id, fhTuition.rows[0].id]
        );
        await client.query(
          `INSERT INTO student_installment (
             institution_id, student_id, invoice_id, template_id, facility, seq, fee_head_id, due_date, amount, paid_amount, status
           )
           VALUES
             ($1, $2, $3, $4, 'academic', 2, $5, CURRENT_DATE + interval '90 days', 20000.00, 0.00, 'due'),
             ($1, $2, $6, NULL, 'transport', 1, $7, CURRENT_DATE + interval '20 days', 14000.00, 0.00, 'due'),
             ($1, $2, $6, NULL, 'hostel', 1, $8, CURRENT_DATE + interval '20 days', 48000.00, 0.00, 'due')`,
          [instId, stB.id, st2InvId, instTmpl.rows[0].id, fhTuition.rows[0].id, facInv.rows[0].id, fhTransport.rows[0].id, fhHostel.rows[0].id]
        );

        await client.query(
          `INSERT INTO fine_rule (institution_id, fine_head_id, template_id, kind, config, is_active)
           VALUES ($1, $2, $3, 'per_day', '{"per_day_amount":"50.00","max_amount":"1500.00","grace_days":0}'::jsonb, true)`,
          [instId, fhFine.rows[0].id, instTmpl.rows[0].id]
        );

        await client.query(
          `INSERT INTO challan (institution_id, series_id, challan_no, student_id, bank_account_id, amount, lines, status, bank_txn_ref, paid_on)
           VALUES
             ($1, $2, $3, $4, $5, 20000.00, '[{"description":"Semester 1 Academic Challan","amount":"20000.00"}]'::jsonb, 'generated', NULL, NULL),
             ($1, $2, $6, $7, $5, 15000.00, '[{"description":"Verified Bank Challan","amount":"15000.00"}]'::jsonb, 'verified', 'SBI-NEFT-778899', CURRENT_DATE - interval '3 days')`,
          [instId, chlSeries.rows[0].id, `${instTag}-CHL-26-0001`, stB.id, bankAcc.rows[0].id, `${instTag}-CHL-26-0002`, stA.id]
        );

        await client.query(
          `INSERT INTO general_receipt (institution_id, series_id, receipt_no, payer_kind, payer_person_id, payer_name, purpose_id, amount, received_on, remarks, collected_by, is_active)
           VALUES
             ($1, $2, $3, 'student', $4, 'Aarav Kulkarni', $5, 500.00, CURRENT_DATE - interval '2 days', 'Bonafide certificate fee', $6, true),
             ($1, $2, $7, 'employee', NULL, 'Dr. Meera Krishnan', $5, 300.00, CURRENT_DATE - interval '1 day', 'Duplicate ID & parking pass', $6, true),
             ($1, $2, $8, 'other', NULL, 'TechFest Alumni Sponsor', $5, 5000.00, CURRENT_DATE, 'External hall booking receipt', $6, true)`,
          [
            instId,
            genSeries.rows[0].id,
            `${instTag}-GEN-26-0001`,
            stA.person_id,
            purpBonafide.rows[0].id,
            userId,
            `${instTag}-GEN-26-0002`,
            `${instTag}-GEN-26-0003`,
          ]
        );

        await client.query(
          `INSERT INTO payment_request (institution_id, student_id, installment_id, amount, mode, reference_no, paid_on, status)
           VALUES ($1, $2, $3, 20000.00, 'neft', $4, CURRENT_DATE - interval '1 day', 'submitted')`,
          [instId, stB.id, si1.rows[0].id, `UTR${instTag}99001122`]
        );

        await client.query(
          `INSERT INTO fee_category_change (institution_id, student_id, from_structure_id, to_structure_id, reason)
           VALUES ($1, $2, $3, $4, 'Approved State Scholarship Eligibility — Migrate General to Scholarship Structure')`,
          [instId, stB.id, fsGeneral.rows[0].id, fsScholarship.rows[0].id]
        );
      }

      // =======================================================================
      // Seed Accounting & Purchasing (Prompt 16 — module code: accounting)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'accounting', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'accounting.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      const acctSeedEmail =
        c.code === 'demo_auto' ? 'sales@bharatscientific-auto.co.in' : 'sales@deccanscientific-aff.co.in';
      const existingAcctVendors = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM vendor WHERE institution_id = $1 AND email = $2`,
        [instId, acctSeedEmail]
      );
      if (existingAcctVendors.rows[0].cnt === 0 && allEmpRes.rows.length > 0) {
        const instTag = c.code === 'demo_auto' ? 'DAIT' : 'DAASC';
        const reqEmpId = allEmpRes.rows[0].id;
        const level1ApproverId = seededFacUsers.rows[0]?.id || userId;

        // 1. Lookup values: vendor_type, bill_category, cash_out_category, bank_name
        const vtSci = await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
           VALUES ($1, 'vendor_type', 'scientific_lab', 'Laboratory & Scientific Instruments', 1, true)
           RETURNING id`,
          [instId]
        );
        const vtIt = await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
           VALUES ($1, 'vendor_type', 'it_networking', 'IT Hardware & Campus Networking', 2, true)
           RETURNING id`,
          [instId]
        );
        const bcMaint = await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
           VALUES ($1, 'bill_category', 'lab_calibration', 'Laboratory Calibration & Maintenance', 1, true)
           RETURNING id`,
          [instId]
        );
        await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
           VALUES ($1, 'bill_category', 'campus_utilities', 'Campus Electrical & Civil Repairs', 2, true)`,
          [instId]
        );
        const cocCourier = await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
           VALUES ($1, 'cash_out_category', 'petty_dispatch', 'Petty Cash & Official Dispatch', 1, true)
           RETURNING id`,
          [instId]
        );
        await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
           VALUES ($1, 'cash_out_category', 'guest_hospitality', 'Academic Guest Lecture Hospitality', 2, true)`,
          [instId]
        );

        let bankLookupId: string | number | null = null;
        const existingBankLookup = await client.query(
          `SELECT id FROM lookup_value WHERE institution_id = $1 AND list_code = 'bank_name' LIMIT 1`,
          [instId]
        );
        if (existingBankLookup.rows[0]?.id) {
          bankLookupId = existingBankLookup.rows[0].id;
        } else {
          const insBank = await client.query(
            `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
             VALUES ($1, 'bank_name', 'sbi', 'State Bank of India', 1, true)
             RETURNING id`,
            [instId]
          );
          bankLookupId = insBank.rows[0].id;
        }

        // 2. Ledger Accounts & Accounting Bank Account
        const laCash = await client.query(
          `INSERT INTO ledger_account (institution_id, code, name, kind)
           VALUES ($1, '1001', 'Cash & Bank Operating Account', 'asset')
           RETURNING id`,
          [instId]
        );
        const laAp = await client.query(
          `INSERT INTO ledger_account (institution_id, code, name, kind)
           VALUES ($1, '2001', 'Sundry Creditors / Accounts Payable', 'liability')
           RETURNING id`,
          [instId]
        );
        const laOpExp = await client.query(
          `INSERT INTO ledger_account (institution_id, code, name, kind)
           VALUES ($1, '5001', 'Departmental & Campus Operating Expense', 'expense')
           RETURNING id`,
          [instId]
        );
        const laProcExp = await client.query(
          `INSERT INTO ledger_account (institution_id, code, name, kind)
           VALUES ($1, '5002', 'Capital & Laboratory Procurement Expense', 'expense')
           RETURNING id`,
          [instId]
        );

        await client.query(
          `INSERT INTO bank_account (institution_id, bank_name_id, account_name, account_no, ifsc, branch, purpose, ledger_account_id, is_active)
           VALUES ($1, $2, $3, $4, 'SBIN0004321', 'Knowledge Park Branch', ARRAY['accounting','vendor_payout'], $5, true)
           ON CONFLICT (institution_id, account_no) DO UPDATE SET ledger_account_id = EXCLUDED.ledger_account_id, is_active = true`,
          [instId, bankLookupId, `${instTag} Expenditure & Disbursement Account`, `30980099${instId}02`, laCash.rows[0].id]
        );

        // 3. Number Series (PO Series & Accounting Cashbook Receipt Series)
        const poSeries = await client.query(
          `INSERT INTO number_series (institution_id, purpose, name, prefix, suffix, next_number, pad_to, academic_year_id, is_active)
           VALUES ($1, 'purchase_order', 'Official Purchase Order Series 2026', $2, '', 3, 4, $3, true)
           ON CONFLICT (institution_id, purpose, name) DO UPDATE SET is_active = true
           RETURNING id`,
          [instId, `${instTag}-PO-26-`, ayId]
        );
        const cbSeries = await client.query(
          `INSERT INTO number_series (institution_id, purpose, name, prefix, suffix, next_number, pad_to, academic_year_id, is_active)
           VALUES ($1, 'accounting_receipt', 'Cashbook Voucher Series 2026', $2, '', 3, 4, $3, true)
           ON CONFLICT (institution_id, purpose, name) DO UPDATE SET is_active = true
           RETURNING id`,
          [instId, `${instTag}-CB-26-`, ayId]
        );

        // 4. Editable Document Templates (PO Template with Installment Payment Terms + Cashbook Receipt Design)
        const poTmpl = await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, is_active, parameters, created_by
           )
           VALUES (
             $1, 'accounting', 'purchase_order', 'Standard Institutional Purchase Order',
             'A4', 'portrait',
             '<div style="font-family:Public Sans,sans-serif;font-size:12px;color:#22272B;"><div style="display:flex;justify-content:space-between;margin-bottom:16px;"><div><strong>PO No:</strong> {{po_no}}<br/><strong>Order Date:</strong> {{ordered_on}}<br/><strong>PR Ref:</strong> {{request_id}}</div><div style="text-align:right;"><strong>Vendor:</strong> {{vendor_name}}<br/><strong>GSTIN:</strong> {{vendor_gstin}} | <strong>PAN:</strong> {{vendor_pan}}<br/><strong>Contact:</strong> {{vendor_email}} / {{vendor_phone}}</div></div><div>{{po_lines_html}}</div><div style="margin-top:14px;"><strong>Total Order Value:</strong> INR {{po_total}}</div><div style="margin-top:14px;"><h4>Installment Payment Terms</h4>{{installment_payment_terms_html}}</div><div style="margin-top:12px;"><strong>Delivery Terms:</strong> {{delivery_terms}} | <strong>Warranty:</strong> {{warranty_terms}}</div><div style="margin-top:16px;">{{approval_chain_html}}</div></div>',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} — PURCHASE ORDER</h2><p>{{institute_address}}</p></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Authorized Procurement Document | Campus ERP</footer>'
             ),
             true, true,
             ARRAY['institute_name','institute_address','po_no','ordered_on','request_id','vendor_name','vendor_gstin','vendor_pan','vendor_email','vendor_phone','po_lines_html','po_total','installment_payment_terms_html','delivery_terms','warranty_terms','approval_chain_html'],
             $2
           )
           RETURNING id`,
          [instId, userId]
        );

        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, is_active, parameters, created_by
           )
           VALUES (
             $1, 'accounting', 'general_receipt', 'Official Cashbook Voucher & Receipt',
             'A5', 'landscape',
             '<div style="font-family:Public Sans,sans-serif;font-size:12px;color:#22272B;"><p><strong>Voucher No:</strong> {{receipt_no}} | <strong>Date:</strong> {{entry_date}} | <strong>Type:</strong> {{direction_label}}</p><p><strong>Party:</strong> {{party}} | <strong>Department:</strong> {{department_name}} | <strong>Category:</strong> {{category_label}}</p><p><strong>Amount:</strong> INR {{amount}}</p><p><strong>Remarks:</strong> {{remarks}}</p></div>',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:6px;"><h3>{{institute_name}} — Cashbook Voucher</h3></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:4px;font-size:10px;">Accounts Office | Campus ERP</footer>'
             ),
             true, true,
             ARRAY['institute_name','receipt_no','entry_date','direction_label','party','department_name','category_label','amount','remarks'],
             $2
           )`,
          [instId, userId]
        );

        // 5. Multi-Level Purchase Order Approvers (Level 1: HOD/Faculty, Level 2: Principal/Admin)
        await client.query(
          `INSERT INTO approver_assignment (institution_id, module_code, subject_type, level, scope, approver_user_id, is_active)
           VALUES
             ($1, 'accounting', 'purchase_order', 1, '{"stage_label":"Department HOD Technical Review"}'::jsonb, $2, true),
             ($1, 'accounting', 'purchase_order', 2, '{"stage_label":"Principal Financial Sanction"}'::jsonb, $3, true)`,
          [instId, level1ApproverId, userId]
        );

        // 6. Vendors (Unique emails per college)
        const v1 = await client.query(
          `INSERT INTO vendor (
             institution_id, name, gstin, pan, email, phone, vendor_type_id, is_supplier, is_manufacturer, is_active, contact, bank_details
           )
           VALUES (
             $1, $2, '29AAACB4821L1Z4', 'AAACB4821L', $3, '+91 8041223344', $4, true, true, true,
             '{"contact_person":"Raghavendra Rao","city":"Bengaluru","address":"Peenya Industrial Area Phase II"}'::jsonb,
             '{"bank_name":"State Bank of India","account_no":"40112288990","ifsc":"SBIN0004321"}'::jsonb
           )
           RETURNING id`,
          [
            instId,
            c.code === 'demo_auto' ? 'Bharat Scientific Instruments Pvt Ltd' : 'Deccan Scientific & Lab Systems',
            acctSeedEmail,
            vtSci.rows[0].id,
          ]
        );
        const v2 = await client.query(
          `INSERT INTO vendor (
             institution_id, name, gstin, pan, email, phone, vendor_type_id, is_supplier, is_manufacturer, is_active, contact, bank_details
           )
           VALUES (
             $1, $2, '29AABCN7732M1Z8', 'AABCN7732M', $3, '+91 8041556677', $4, true, false, true,
             '{"contact_person":"Sneha Kulkarni","city":"Bengaluru","address":"Electronic City Phase I"}'::jsonb,
             '{"bank_name":"HDFC Bank","account_no":"50200077889911","ifsc":"HDFC0001209"}'::jsonb
           )
           RETURNING id`,
          [
            instId,
            c.code === 'demo_auto' ? 'NetCore Campus Enterprise Solutions' : 'Sahyadri IT Infrastructure Traders',
            c.code === 'demo_auto' ? 'quotes@netcorecampus-auto.in' : 'quotes@sahyadriit-aff.in',
            vtIt.rows[0].id,
          ]
        );

        // 7. Catalogue Items, Purchase Request, Competing Quotations & Purchase Orders
        const item1 = await client.query(
          `INSERT INTO item (institution_id, name, category, unit, is_asset, reorder_level)
           VALUES ($1, 'Digital Storage Oscilloscope 100MHz 4-Channel', 'Laboratory Equipment', 'nos', true, 2.00)
           RETURNING id`,
          [instId]
        );
        const item2 = await client.query(
          `INSERT INTO item (institution_id, name, category, unit, is_asset, reorder_level)
           VALUES ($1, 'Managed L3 Campus Rack Switch 48-Port PoE+', 'Networking Hardware', 'nos', true, 1.00)
           RETURNING id`,
          [instId]
        );

        const pr1 = await client.query(
          `INSERT INTO purchase_request (institution_id, requested_by, department_id, status, template_id, notes)
           VALUES ($1, $2, $3, 'converted', $4, 'Semester laboratory upgrade & rack networking requirement')
           RETURNING id`,
          [instId, reqEmpId, deptId, poTmpl.rows[0].id]
        );
        await client.query(
          `INSERT INTO purchase_request_line (institution_id, request_id, item_id, qty)
           VALUES
             ($1, $2, $3, 3.00),
             ($1, $2, $4, 1.00)`,
          [instId, pr1.rows[0].id, item1.rows[0].id, item2.rows[0].id]
        );

        const q1Lines = JSON.stringify([
          { item_id: Number(item1.rows[0].id), qty: '3.00', unit_price: '28000.00', tax_pct: '18.00' },
          { item_id: Number(item2.rows[0].id), qty: '1.00', unit_price: '42000.00', tax_pct: '18.00' },
        ]);
        const q2Lines = JSON.stringify([
          { item_id: Number(item1.rows[0].id), qty: '3.00', unit_price: '30500.00', tax_pct: '18.00' },
          { item_id: Number(item2.rows[0].id), qty: '1.00', unit_price: '44500.00', tax_pct: '18.00' },
        ]);
        const quot1 = await client.query(
          `INSERT INTO quotation (institution_id, request_id, vendor_id, total, lines, received_on)
           VALUES ($1, $2, $3, 148680.00, $4::jsonb, CURRENT_DATE - interval '5 days')
           RETURNING id`,
          [instId, pr1.rows[0].id, v1.rows[0].id, q1Lines]
        );
        await client.query(
          `INSERT INTO quotation (institution_id, request_id, vendor_id, total, lines, received_on)
           VALUES ($1, $2, $3, 160480.00, $4::jsonb, CURRENT_DATE - interval '4 days')`,
          [instId, pr1.rows[0].id, v2.rows[0].id, q2Lines]
        );

        const wfDef = await client.query(
          `INSERT INTO workflow_definition (institution_id, entity, name, steps)
           VALUES ($1, 'purchase_order', 'Purchase Order Multi-Level Approval', '[{"seq":1,"level":1},{"seq":2,"level":2}]'::jsonb)
           RETURNING id`,
          [instId]
        );
        const wfInstApproved = await client.query(
          `INSERT INTO workflow_instance (institution_id, definition_id, entity_id, current_step, status)
           VALUES ($1, $2, 0, 2, 'approved')
           RETURNING id`,
          [instId, wfDef.rows[0].id]
        );
        await client.query(
          `INSERT INTO workflow_action (institution_id, instance_id, step, actor_id, decision, remark)
           VALUES
             ($1, $2, 1, $3, 'approved', 'Technical specs verified against syllabus requirements'),
             ($1, $2, 2, $4, 'approved', 'L1 quotation approved within departmental capital budget')`,
          [instId, wfInstApproved.rows[0].id, level1ApproverId, userId]
        );

        const po1 = await client.query(
          `INSERT INTO purchase_order (
             institution_id, po_no, vendor_id, request_id, quotation_id, total, status, ordered_on,
             series_id, template_id, payment_terms, workflow_instance_id, sent_at
           )
           VALUES (
             $1, $2, $3, $4, $5, 148680.00, 'approved', CURRENT_DATE - interval '3 days',
             $6, $7,
             '{"delivery_terms":"FOB Campus Central Store within 14 days","warranty_terms":"3 Years On-Site OEM Warranty","installments":[{"installment_no":1,"label":"Advance against PO Acceptance","percent":40,"amount":"59472.00","due_days":0},{"installment_no":2,"label":"Balance after Lab Commissioning","percent":60,"amount":"89208.00","due_days":30}]}'::jsonb,
             $8, now() - interval '2 days'
           )
           RETURNING id`,
          [
            instId,
            `${instTag}-PO-26-0001`,
            v1.rows[0].id,
            pr1.rows[0].id,
            quot1.rows[0].id,
            poSeries.rows[0].id,
            poTmpl.rows[0].id,
            wfInstApproved.rows[0].id,
          ]
        );
        await client.query(`UPDATE workflow_instance SET entity_id = $1 WHERE id = $2`, [
          po1.rows[0].id,
          wfInstApproved.rows[0].id,
        ]);
        await client.query(
          `INSERT INTO purchase_order_line (institution_id, po_id, item_id, qty, unit_price, tax_pct)
           VALUES
             ($1, $2, $3, 3.00, 28000.00, 18.00),
             ($1, $2, $4, 1.00, 42000.00, 18.00)`,
          [instId, po1.rows[0].id, item1.rows[0].id, item2.rows[0].id]
        );

        // Second PO in pending_approval state for live multi-level approval workflow testing
        const pr2 = await client.query(
          `INSERT INTO purchase_request (institution_id, requested_by, department_id, status, template_id, notes)
           VALUES ($1, $2, $3, 'quoted', $4, 'Additional networking switch for seminar hall Wi-Fi uplink')
           RETURNING id`,
          [instId, reqEmpId, deptId, poTmpl.rows[0].id]
        );
        await client.query(
          `INSERT INTO purchase_request_line (institution_id, request_id, item_id, qty)
           VALUES ($1, $2, $3, 2.00)`,
          [instId, pr2.rows[0].id, item2.rows[0].id]
        );
        const wfInstPending = await client.query(
          `INSERT INTO workflow_instance (institution_id, definition_id, entity_id, current_step, status)
           VALUES ($1, $2, 0, 1, 'pending')
           RETURNING id`,
          [instId, wfDef.rows[0].id]
        );
        const po2 = await client.query(
          `INSERT INTO purchase_order (
             institution_id, po_no, vendor_id, request_id, total, status, ordered_on,
             series_id, template_id, payment_terms, workflow_instance_id
           )
           VALUES (
             $1, $2, $3, $4, 99120.00, 'pending_approval', CURRENT_DATE,
             $5, $6,
             '{"delivery_terms":"Within 10 days","warranty_terms":"1 Year Standard Warranty","installments":[{"installment_no":1,"label":"100% Post Delivery & Inspection","percent":100,"amount":"99120.00","due_days":15}]}'::jsonb,
             $7
           )
           RETURNING id`,
          [
            instId,
            `${instTag}-PO-26-0002`,
            v2.rows[0].id,
            pr2.rows[0].id,
            poSeries.rows[0].id,
            poTmpl.rows[0].id,
            wfInstPending.rows[0].id,
          ]
        );
        await client.query(`UPDATE workflow_instance SET entity_id = $1 WHERE id = $2`, [
          po2.rows[0].id,
          wfInstPending.rows[0].id,
        ]);
        await client.query(
          `INSERT INTO purchase_order_line (institution_id, po_id, item_id, qty, unit_price, tax_pct)
           VALUES ($1, $2, $3, 2.00, 42000.00, 18.00)`,
          [instId, po2.rows[0].id, item2.rows[0].id]
        );

        // 8. Expenses, Expense Bills, Attachments & Balanced Ledger Journal Entries
        const billFile = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'lab_calibration_tax_invoice.pdf', 'application/pdf', 94200, $3)
           RETURNING id`,
          [instId, `tenants/${instId}/accounting/lab_calibration_tax_invoice.pdf`, userId]
        );

        const exp1 = await client.query(
          `INSERT INTO expense (institution_id, department_id, title, estimated_amount, status, created_by)
           VALUES ($1, $2, 'Annual Laboratory Instrument Calibration & Safety Audit', 65000.00, 'approved', $3)
           RETURNING id`,
          [instId, deptId, userId]
        );

        const jeExpBill = await client.query(
          `INSERT INTO journal_entry (institution_id, entry_date, narration, source_type, source_id)
           VALUES ($1, CURRENT_DATE - interval '2 days', 'Expense bill BILL-CAL-2026-09 posted for lab calibration', 'expense_bill', $2)
           RETURNING id`,
          [instId, exp1.rows[0].id]
        );
        await client.query(
          `INSERT INTO journal_line (institution_id, entry_id, account_id, debit, credit)
           VALUES
             ($1, $2, $3, 42500.00, 0.00),
             ($1, $2, $4, 0.00, 42500.00)`,
          [instId, jeExpBill.rows[0].id, laOpExp.rows[0].id, laCash.rows[0].id]
        );

        const eb1 = await client.query(
          `INSERT INTO expense_bill (
             institution_id, expense_id, bill_category_id, payee_name, payee_vendor_id,
             bill_no, bill_date, amount, file_id, journal_entry_id
           )
           VALUES ($1, $2, $3, $4, $5, 'BILL-CAL-2026-09', CURRENT_DATE - interval '2 days', 42500.00, $6, $7)
           RETURNING id`,
          [
            instId,
            exp1.rows[0].id,
            bcMaint.rows[0].id,
            c.code === 'demo_auto' ? 'Bharat Scientific Instruments Pvt Ltd' : 'Deccan Scientific & Lab Systems',
            v1.rows[0].id,
            billFile.rows[0].id,
            jeExpBill.rows[0].id,
          ]
        );
        await client.query(`UPDATE journal_entry SET source_id = $1 WHERE id = $2`, [
          eb1.rows[0].id,
          jeExpBill.rows[0].id,
        ]);

        // 9. Vendor Bill & Advance Vendor Payment with Balanced Double-Entry Journal Postings
        const vb1 = await client.query(
          `INSERT INTO vendor_bill (institution_id, vendor_id, po_id, bill_no, bill_date, amount, expense_account_id, status)
           VALUES ($1, $2, $3, $4, CURRENT_DATE - interval '2 days', 148680.00, $5, 'partially_paid')
           RETURNING id`,
          [instId, v1.rows[0].id, po1.rows[0].id, `VINV-${instTag}-8801`, laProcExp.rows[0].id]
        );
        const jeVb = await client.query(
          `INSERT INTO journal_entry (institution_id, entry_date, narration, source_type, source_id)
           VALUES ($1, CURRENT_DATE - interval '2 days', $2, 'vendor_bill', $3)
           RETURNING id`,
          [instId, `Vendor bill VINV-${instTag}-8801 against ${instTag}-PO-26-0001`, vb1.rows[0].id]
        );
        await client.query(
          `INSERT INTO journal_line (institution_id, entry_id, account_id, debit, credit)
           VALUES
             ($1, $2, $3, 148680.00, 0.00),
             ($1, $2, $4, 0.00, 148680.00)`,
          [instId, jeVb.rows[0].id, laProcExp.rows[0].id, laAp.rows[0].id]
        );

        const vp1 = await client.query(
          `INSERT INTO vendor_payment (institution_id, bill_id, amount, mode, paid_on, reference)
           VALUES ($1, $2, 59472.00, 'neft', CURRENT_DATE - interval '1 day', $3)
           RETURNING id`,
          [instId, vb1.rows[0].id, `NEFT-${instTag}-40PCT-ADV`]
        );
        const jeVp = await client.query(
          `INSERT INTO journal_entry (institution_id, entry_date, narration, source_type, source_id)
           VALUES ($1, CURRENT_DATE - interval '1 day', $2, 'vendor_payment', $3)
           RETURNING id`,
          [instId, `40% PO advance payment NEFT-${instTag}-40PCT-ADV`, vp1.rows[0].id]
        );
        await client.query(
          `INSERT INTO journal_line (institution_id, entry_id, account_id, debit, credit)
           VALUES
             ($1, $2, $3, 59472.00, 0.00),
             ($1, $2, $4, 0.00, 59472.00)`,
          [instId, jeVp.rows[0].id, laAp.rows[0].id, laCash.rows[0].id]
        );

        // 10. Cashbook Entries (Cash In & Cash Out with Voucher Attachment)
        const cbFile = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'dispatch_courier_voucher.pdf', 'application/pdf', 41200, $3)
           RETURNING id`,
          [instId, `tenants/${instId}/accounting/dispatch_courier_voucher.pdf`, userId]
        );
        await client.query(
          `INSERT INTO cashbook_entry (
             institution_id, direction, entry_date, department_id, category_id, series_id,
             receipt_no, party, amount, remarks, file_id, is_active, created_by
           )
           VALUES
             ($1, 'in', CURRENT_DATE - interval '3 days', $2, NULL, $3, $4, 'Administrative Imprest Cash Replenishment', 35000.00, 'Monthly petty cash float drawn from main operating bank account', NULL, true, $5),
             ($1, 'out', CURRENT_DATE - interval '1 day', $2, $6, $3, $7, 'India Post SpeedPost & University Parcel Counter', 4850.00, 'Registered academic transcripts & affiliation dossier dispatch', $8, true, $5)`,
          [
            instId,
            deptId,
            cbSeries.rows[0].id,
            `${instTag}-CB-26-0001`,
            userId,
            cocCourier.rows[0].id,
            `${instTag}-CB-26-0002`,
            cbFile.rows[0].id,
          ]
        );
      }

      // =======================================================================
      // Seed Website Integration (Prompt 17 — module code: website_integration)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'website_integration', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'website_integration.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      const publicSiteDomain = c.code === 'demo_auto' ? 'www.dait.edu.in' : 'www.daasc.edu.in';
      const wildcardSiteDomain = c.code === 'demo_auto' ? '*.dait.edu.in' : '*.daasc.edu.in';
      for (const allowedDom of ['localhost', c.host, publicSiteDomain, wildcardSiteDomain]) {
        await client.query(
          `INSERT INTO api_allowed_origin (institution_id, integration, kind, value)
           VALUES ($1, 'website_widget', 'domain', $2)
           ON CONFLICT (institution_id, integration, kind, value) DO NOTHING`,
          [instId, allowedDom]
        );
      }

      const existingWebWidgets = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM website_widget WHERE institution_id = $1 AND public_token = $2`,
        [instId, `ww_${c.code}_news_events`]
      );
      if (existingWebWidgets.rows[0].cnt === 0) {
        const instTag = c.code === 'demo_auto' ? 'DAIT' : 'DAASC';
        const seedPortals = [
          { kind: 'grievance_portal', title: `${instTag} Online Grievance Redressal Portal`, color: '#1E3A5F' },
          { kind: 'lms_login', title: `${instTag} Learning Management System (LMS) Login`, color: '#23362F' },
          { kind: 'alumni_portal', title: `${instTag} Official Alumni Network & Mentorship Portal`, color: '#1E3A5F' },
          { kind: 'news_events', title: `${instTag} Latest Campus News & Events`, color: '#23362F' },
          { kind: 'feedback_analysis', title: `${instTag} Teaching-Learning Feedback & Analysis`, color: '#1F7A4D' },
          { kind: 'online_courses', title: `${instTag} Institute Public Online Courses`, color: '#1E3A5F' },
          { kind: 'faculty_profile', title: `${instTag} Latest Faculty Profiles & Research`, color: '#23362F' },
          { kind: 'committee_meetings', title: `${instTag} Statutory Committees & Meetings`, color: '#1E3A5F' },
          { kind: 'caste_discrimination_portal', title: `${instTag} SC/ST/OBC Anti-Discrimination Portal`, color: '#B42318' },
          { kind: 'library_opac', title: `${instTag} Central Library OPAC Catalog`, color: '#23362F' },
        ];

        for (const sp of seedPortals) {
          await client.query(
            `INSERT INTO website_widget (institution_id, kind, title, public_token, config, is_active)
             VALUES ($1, $2, $3, $4, $5::jsonb, true)
             ON CONFLICT (public_token) DO NOTHING`,
            [
              instId,
              sp.kind,
              sp.title,
              `ww_${c.code}_${sp.kind}`,
              JSON.stringify({ theme_color: sp.color, max_items: 12, allow_anonymous: true }),
            ]
          );
        }

        // Editable document_template for Website Integration Webmaster Handover Guide
        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES (
             $1, 'website_integration', 'other', 'Official Website Integration & Embed Snippets Guide',
             'A4', 'portrait',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — Website Integration Kit</h2></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Webmaster Handover | Printed {{printed_timestamp}}</footer>'
             ),
             '<div><h3>Whitelisted Website Domains & IPs</h3>{{allowed_domains_html}}<h3>Active Website Widgets & Embed Tokens</h3>{{widgets_table_html}}</div>',
             ARRAY['institute_name','institute_code','allowed_domains_html','widgets_table_html','printed_timestamp'],
             true, true, $2
           )`,
          [instId, userId]
        );

        // Seed published public backing records across committees, online courses, feedback analysis, faculty achievements, alumni & OPAC
        const commGriev = await client.query(
          `INSERT INTO committee (institution_id, academic_year_id, name, purpose, max_members, handles_grievances, is_public)
           VALUES ($1, $2, 'Statutory Grievance Redressal & SC/ST/OBC Equal Opportunity Cell', 'Handles stakeholder grievances and caste-based discrimination complaints per UGC norms', 7, true, true)
           RETURNING id`,
          [instId, ayId]
        );
        await client.query(
          `INSERT INTO committee_member (institution_id, committee_id, person_id, role)
           VALUES ($1, $2, $3, 'chair')
           ON CONFLICT DO NOTHING`,
          [instId, commGriev.rows[0].id, personId]
        );
        await client.query(
          `INSERT INTO meeting (institution_id, committee_id, title, scheduled_at, mode, status, minutes)
           VALUES ($1, $2, 'Quarterly Statutory Redressal & IQAC Review Meeting', now() - interval '10 days', 'in_person', 'completed', 'Reviewed zero-pendency SLA compliance across all online portal submissions.')`,
          [instId, commGriev.rows[0].id]
        );

        if (allEmpRes.rows.length > 0) {
          const ownerEmpId = allEmpRes.rows[0].id;
          await client.query(
            `INSERT INTO faculty_achievement (institution_id, employee_id, kind, title, organisation, from_date, status)
             VALUES ($1, $2, 'publication', 'AI-Driven Outcome-Based Curriculum Analytics in Higher Education', 'IEEE Transactions on Education', '2026-03-15', 'approved')`,
            [instId, ownerEmpId]
          );

          const pubCourse = await client.query(
            `INSERT INTO lms_course (institution_id, title, description, owner_id, is_published, visibility, public_slug, self_enrol)
             VALUES ($1, 'Foundations of Sustainable Engineering & Green Computing', 'Open certificate course offered by the institute for external and campus learners.', $2, true, 'public', $3, true)
             ON CONFLICT (public_slug) DO NOTHING
             RETURNING id`,
            [instId, ownerEmpId, `${c.code}-green-computing-2026`]
          );
          if (pubCourse.rows[0]?.id) {
            const modIns = await client.query(
              `INSERT INTO lms_module (institution_id, lms_course_id, seq, title)
               VALUES ($1, $2, 1, 'Module 1: Energy-Aware Systems Architecture')
               RETURNING id`,
              [instId, pubCourse.rows[0].id]
            );
            await client.query(
              `INSERT INTO lms_content (institution_id, module_id, seq, kind, title, url, approval_status)
               VALUES ($1, $2, 1, 'video', 'Lecture 1: Carbon-Aware Cloud Workloads', 'https://lms.campuserp.example/lectures/1', 'approved')`,
              [instId, modIns.rows[0].id]
            );
            await client.query(
              `INSERT INTO lms_rating (institution_id, lms_course_id, person_id, rating, comment)
               VALUES ($1, $2, $3, 5, 'Clear practical labs and industry benchmarks.')`,
              [instId, pubCourse.rows[0].id, studPersonId]
            );
          }
        }

        // Public Teaching-Learning Feedback Survey & Action Taken
        const fbType = await client.query(
          `INSERT INTO feedback_type (institution_id, name, stakeholder)
           VALUES ($1, 'Semester Teaching-Learning Satisfaction Survey', 'student')
           RETURNING id`,
          [instId]
        );
        const fbSurvey = await client.query(
          `INSERT INTO feedback_survey (institution_id, type_id, title, is_anonymous, analysis_public, is_blocked, public_slug)
           VALUES ($1, $2, 'AY 2026-27 Teaching-Learning & Curriculum Feedback Analysis', true, true, false, $3)
           ON CONFLICT (public_slug) DO NOTHING
           RETURNING id`,
          [instId, fbType.rows[0].id, `${c.code}-tl-feedback-2026`]
        );
        if (fbSurvey.rows[0]?.id) {
          await client.query(
            `INSERT INTO feedback_response (institution_id, survey_id, answers)
             VALUES
               ($1, $2, '{"q1": 4.8, "q2": 4.6}'::jsonb),
               ($1, $2, '{"q1": 4.9, "q2": 4.7}'::jsonb)`,
            [instId, fbSurvey.rows[0].id]
          );
          await client.query(
            `INSERT INTO feedback_action (institution_id, survey_id, action_taken, done_on)
             VALUES ($1, $2, 'Introduced hands-on cloud lab tutorials and weekly coding clinics across all UG divisions.', CURRENT_DATE - interval '7 days')`,
            [instId, fbSurvey.rows[0].id]
          );
        }

        // Library OPAC Titles & Copies
        const libTitle = await client.query(
          `INSERT INTO library_title (institution_id, title, authors, isbn, publisher, edition, medium, resource_type, category, department_id)
           VALUES ($1, 'Designing Data-Intensive Campus Systems', 'R. Subramanian & K. Venkatesh', '978-81-904500-1-8', 'Academic Press India', '3rd Edition', 'book', 'book', 'Computer Science', $2)
           RETURNING id`,
          [instId, deptId]
        );
        await client.query(
          `INSERT INTO library_copy (institution_id, title_id, accession_no, shelf, acquired_via, cost, acquired_on, status)
           VALUES
             ($1, $2, $3, 'Stack-A2-R4', 'purchase', 850.00, CURRENT_DATE - interval '60 days', 'available'),
             ($1, $2, $4, 'Stack-A2-R4', 'purchase', 850.00, CURRENT_DATE - interval '60 days', 'issued')
           ON CONFLICT (accession_no) DO NOTHING`,
          [instId, libTitle.rows[0].id, `${instTag}-ACC-26-001`, `${instTag}-ACC-26-002`]
        );

        // Alumni Mentor Directory & Approved Alumni Event
        if (allStudRows.rows.length > 0) {
          await client.query(
            `INSERT INTO alumnus (institution_id, student_id, current_org, designation, city, is_mentor_willing)
             VALUES ($1, $2, 'Infosys Finacle R&D', 'Principal Systems Architect', 'Bengaluru', true)
             ON CONFLICT (student_id) DO NOTHING`,
            [instId, allStudRows.rows[0].id]
          );
        }
        await client.query(
          `INSERT INTO event (institution_id, department_id, category, level, title, description, starts_at, ends_at, venue, status, approval_status)
           VALUES ($1, $2, 'Alumni & Technical Symposium', 'national', 'Annual Alumni Homecoming & Industry Conclave', 'Public institute symposium featuring distinguished alumni mentors.', now() + interval '14 days', now() + interval '15 days', 'Main Auditorium', 'planned', 'approved')`,
          [instId, deptId]
        );
      }

      // =======================================================================
      // Seed Courses / Course Management (Prompt 18 — module code: course_management)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'course_management.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      const existingCmCheck = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM course WHERE institution_id = $1 AND code = $2`,
        [instId, `${c.deptCode}-303EL`]
      );

      if (existingCmCheck.rows[0].cnt === 0) {
        // 1. Custom course types in lookup_value (list_code = 'course_type')
        const ctPcc = await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
           VALUES ($1, 'course_type', 'PCC', 'Professional Core Course', 1, true)
           ON CONFLICT (institution_id, list_code, label, parent_id) DO UPDATE SET code = 'PCC'
           RETURNING id`,
          [instId]
        );
        const ctPec = await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
           VALUES ($1, 'course_type', 'PEC', 'Professional Elective Course', 2, true)
           ON CONFLICT (institution_id, list_code, label, parent_id) DO UPDATE SET code = 'PEC'
           RETURNING id`,
          [instId]
        );
        const ctLc = await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
           VALUES ($1, 'course_type', 'LC', 'Laboratory & Practical Course', 3, true)
           ON CONFLICT (institution_id, list_code, label, parent_id) DO UPDATE SET code = 'LC'
           RETURNING id`,
          [instId]
        );

        // 2. Skills catalog
        const skCloud = await client.query(
          `INSERT INTO skill (institution_id, name, category)
           VALUES ($1, 'Cloud Native Architecture', 'technical')
           ON CONFLICT (institution_id, name) DO UPDATE SET category = 'technical'
           RETURNING id`,
          [instId]
        );
        const skSql = await client.query(
          `INSERT INTO skill (institution_id, name, category)
           VALUES ($1, 'Relational Database & SQL Engineering', 'technical')
           ON CONFLICT (institution_id, name) DO UPDATE SET category = 'technical'
           RETURNING id`,
          [instId]
        );
        const skMl = await client.query(
          `INSERT INTO skill (institution_id, name, category)
           VALUES ($1, 'Applied Machine Learning & Field Analytics', 'employability')
           ON CONFLICT (institution_id, name) DO UPDATE SET category = 'employability'
           RETURNING id`,
          [instId]
        );

        // 3. Ensure base course 101 is mapped to curriculum_course & faculty
        await client.query(
          `UPDATE course
           SET course_kind = 'theory', custom_type_id = $1, is_experiential = false, is_elective = false, is_active = true
           WHERE id = $2`,
          [ctPcc.rows[0].id, courseId]
        );
        await client.query(
          `INSERT INTO curriculum_course (institution_id, program_id, course_id, term_no, is_elective)
           VALUES ($1, $2, $3, 1, false)
           ON CONFLICT (program_id, course_id) DO NOTHING`,
          [instId, progId, courseId]
        );

        // 4. Create Theory Regular, Practical Regular, Theory Electives & Elective Practical courses (including 1.5 decimal credits)
        const cDbms = await client.query(
          `INSERT INTO course (
             institution_id, department_id, code, title, course_type, credits, course_kind,
             custom_type_id, is_experiential, is_elective, is_active
           )
           VALUES ($1, $2, $3, 'Database Management Systems', 'theory', 3.5, 'theory', $4, false, false, true)
           RETURNING id`,
          [instId, deptId, `${c.deptCode}-201`, ctPcc.rows[0].id]
        );
        const cDbmsLab = await client.query(
          `INSERT INTO course (
             institution_id, department_id, code, title, course_type, credits, course_kind,
             custom_type_id, is_experiential, is_elective, is_active
           )
           VALUES ($1, $2, $3, 'Database Systems & Project Laboratory', 'practical', 1.5, 'practical', $4, true, false, true)
           RETURNING id`,
          [instId, deptId, `${c.deptCode}-202L`, ctLc.rows[0].id]
        );
        const cCloudElec = await client.query(
          `INSERT INTO course (
             institution_id, department_id, code, title, course_type, credits, course_kind,
             custom_type_id, is_experiential, is_elective, is_active
           )
           VALUES ($1, $2, $3, 'Cloud Native Systems & Industry Field Project', 'elective', 3.0, 'theory', $4, true, true, true)
           RETURNING id`,
          [instId, deptId, `${c.deptCode}-301E`, ctPec.rows[0].id]
        );
        const cMlElec = await client.query(
          `INSERT INTO course (
             institution_id, department_id, code, title, course_type, credits, course_kind,
             custom_type_id, is_experiential, is_elective, is_active
           )
           VALUES ($1, $2, $3, 'Applied Machine Learning & Internship Studio', 'elective', 3.0, 'theory', $4, true, true, true)
           RETURNING id`,
          [instId, deptId, `${c.deptCode}-302E`, ctPec.rows[0].id]
        );
        const cElecPrac = await client.query(
          `INSERT INTO course (
             institution_id, department_id, code, title, course_type, credits, course_kind,
             custom_type_id, is_experiential, is_elective, is_active
           )
           VALUES ($1, $2, $3, 'Cloud & AI Elective Practical Lab', 'practical', 1.5, 'practical', $4, true, true, true)
           RETURNING id`,
          [instId, deptId, `${c.deptCode}-303EL`, ctLc.rows[0].id]
        );

        // Mechanical elective course for multi-programme CBCS report coverage
        const mechProgLookup = await client.query(
          `SELECT id FROM program WHERE institution_id = $1 AND code = 'BTECH-MECH' LIMIT 1`,
          [instId]
        );
        if (mechProgLookup.rows[0]?.id) {
          const cMechElec = await client.query(
            `INSERT INTO course (
               institution_id, department_id, code, title, course_type, credits, course_kind,
               custom_type_id, is_experiential, is_elective, is_active
             )
             VALUES ($1, $2, 'MECH-305E', 'Industrial Robotics & Field Internship', 'elective', 3.0, 'theory', $3, true, true, true)
             ON CONFLICT (department_id, code) DO UPDATE SET is_elective = true
             RETURNING id`,
            [instId, mechDeptId, ctPec.rows[0].id]
          );
          await client.query(
            `INSERT INTO curriculum_course (institution_id, program_id, course_id, term_no, is_elective)
             VALUES ($1, $2, $3, 3, true)
             ON CONFLICT (program_id, course_id) DO NOTHING`,
            [instId, mechProgLookup.rows[0].id, cMechElec.rows[0].id]
          );
        }

        // 5. Map courses to curriculum_course & course_skill
        for (const [cid, isElec] of [
          [cDbms.rows[0].id, false],
          [cDbmsLab.rows[0].id, false],
          [cCloudElec.rows[0].id, true],
          [cMlElec.rows[0].id, true],
          [cElecPrac.rows[0].id, true],
        ] as Array<[any, boolean]>) {
          await client.query(
            `INSERT INTO curriculum_course (institution_id, program_id, course_id, term_no, is_elective)
             VALUES ($1, $2, $3, 1, $4)
             ON CONFLICT (program_id, course_id) DO NOTHING`,
            [instId, progId, cid, isElec]
          );
        }

        await client.query(
          `INSERT INTO course_skill (institution_id, course_id, skill_id)
           VALUES
             ($1, $2, $5),
             ($1, $3, $5),
             ($1, $4, $6),
             ($1, $7, $8)
           ON CONFLICT DO NOTHING`,
          [
            instId,
            cDbms.rows[0].id,
            cDbmsLab.rows[0].id,
            cCloudElec.rows[0].id,
            skSql.rows[0].id,
            skCloud.rows[0].id,
            cMlElec.rows[0].id,
            skMl.rows[0].id,
          ]
        );

        // 6. Seed syllabus units & topics so previous-year copy & course overview have full syllabus data
        const u1 = await client.query(
          `INSERT INTO syllabus_unit (institution_id, course_id, seq, title, planned_hours)
           VALUES ($1, $2, 1, 'Unit 1: Relational Algebra & Transaction Isolation', 12.0)
           RETURNING id`,
          [instId, cDbms.rows[0].id]
        );
        await client.query(
          `INSERT INTO syllabus_topic (institution_id, unit_id, seq, title, planned_hours, is_covered)
           VALUES
             ($1, $2, 1, 'MVCC, Locking & Serializable Snapshot Isolation', 4.0, false),
             ($1, $2, 2, 'B-Tree Indexing & Query Execution Plans', 4.0, false)`,
          [instId, u1.rows[0].id]
        );

        // 7. Course Offerings for current Term & Section (Group)
        const offDbms = await client.query(
          `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
           VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
          [instId, cDbms.rows[0].id, termId, sectionId]
        );
        const offDbmsLab = await client.query(
          `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
           VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
          [instId, cDbmsLab.rows[0].id, termId, sectionId]
        );
        const offCloudElec = await client.query(
          `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
           VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
          [instId, cCloudElec.rows[0].id, termId, sectionId]
        );
        const offMlElec = await client.query(
          `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
           VALUES ($1, $2, $3, $4, 'planned') RETURNING id`,
          [instId, cMlElec.rows[0].id, termId, sectionId]
        );
        const offElecPrac = await client.query(
          `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
           VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
          [instId, cElecPrac.rows[0].id, termId, sectionId]
        );

        // 8. Elective Course Group (CBCS Basket) & Items
        const cgBasket = await client.query(
          `INSERT INTO course_group (institution_id, name, term_id, section_id, min_select, max_select)
           VALUES ($1, 'Semester 1 Professional Elective Basket A', $2, $3, 1, 1)
           RETURNING id`,
          [instId, termId, sectionId]
        );
        await client.query(
          `INSERT INTO course_group_item (institution_id, course_group_id, course_id)
           VALUES ($1, $2, $3), ($1, $2, $4)
           ON CONFLICT DO NOTHING`,
          [instId, cgBasket.rows[0].id, cCloudElec.rows[0].id, cMlElec.rows[0].id]
        );

        // 9. Assign Faculty to Theory (Regular & Elective) and Practical (Regular & Elective) Offerings
        const fac1 = allEmpRes.rows[0]?.id;
        const fac2 = allEmpRes.rows[1]?.id || fac1;
        if (fac1) {
          const termStartDate = `${currentYear}-06-01`;
          await client.query(
            `INSERT INTO offering_faculty (institution_id, offering_id, employee_id, role, from_date)
             VALUES
               ($1, $2, $7, 'primary', $9),
               ($1, $3, $7, 'primary', $9),
               ($1, $4, $8, 'lab', $9),
               ($1, $5, $7, 'primary', $9),
               ($1, $6, $8, 'lab', $9)
             ON CONFLICT DO NOTHING`,
            [
              instId,
              offeringId,
              offDbms.rows[0].id,
              offDbmsLab.rows[0].id,
              offCloudElec.rows[0].id,
              offElecPrac.rows[0].id,
              fac1,
              fac2,
              termStartDate,
            ]
          );
        }

        // 10. Practical Batches for Elective Practical Course & Students in Practical Batches + Theory Elective Registrations
        const batchP1 = await client.query(
          `INSERT INTO offering_batch (institution_id, offering_id, name, employee_id)
           VALUES ($1, $2, 'Elective Lab Batch P1', $3)
           RETURNING id`,
          [instId, offElecPrac.rows[0].id, fac1 || null]
        );
        const batchP2 = await client.query(
          `INSERT INTO offering_batch (institution_id, offering_id, name, employee_id)
           VALUES ($1, $2, 'Elective Lab Batch P2', $3)
           RETURNING id`,
          [instId, offElecPrac.rows[0].id, fac2 || null]
        );

        for (let sIdx = 0; sIdx < Math.min(4, allStudRows.rows.length); sIdx++) {
          const stId = allStudRows.rows[sIdx].id;
          const targetTheoryElec = sIdx < 3 ? offCloudElec.rows[0].id : offMlElec.rows[0].id;
          await client.query(
            `INSERT INTO course_registration (institution_id, student_id, offering_id, attempt_type)
             VALUES ($1, $2, $3, 'regular'), ($1, $2, $4, 'regular')
             ON CONFLICT (student_id, offering_id) DO NOTHING`,
            [instId, stId, targetTheoryElec, offElecPrac.rows[0].id]
          );
          const targetBatch = sIdx < 2 ? batchP1.rows[0].id : batchP2.rows[0].id;
          await client.query(
            `INSERT INTO offering_batch_member (institution_id, batch_id, student_id)
             VALUES ($1, $2, $3)
             ON CONFLICT DO NOTHING`,
            [instId, targetBatch, stId]
          );
        }

        // 11. Previous Academic Year seed so "Get Subjects / Courses from Previous Academic Year" works out-of-the-box
        const prevYear = currentYear - 1;
        const prevAy = await client.query(
          `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
           VALUES ($1, $2, $3, $4, false)
           ON CONFLICT (institution_id, label) DO UPDATE SET is_current = false
           RETURNING id`,
          [
            instId,
            `${prevYear}-${currentYear.toString().slice(-2)}`,
            `${prevYear}-06-01`,
            `${currentYear}-05-31`,
          ]
        );
        const prevTerm = await client.query(
          `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
           VALUES ($1, $2, 'Semester 1', 1, $3, $4)
           RETURNING id`,
          [instId, prevAy.rows[0].id, `${prevYear}-06-01`, `${prevYear}-11-30`]
        );
        const prevBatch = await client.query(
          `INSERT INTO batch (institution_id, program_id, start_year, end_year)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (program_id, start_year) DO UPDATE SET end_year = EXCLUDED.end_year
           RETURNING id`,
          [instId, progId, prevYear, prevYear + 4]
        );
        const prevSection = await client.query(
          `INSERT INTO section (institution_id, batch_id, term_id, name)
           VALUES ($1, $2, $3, 'Division A')
           RETURNING id`,
          [instId, prevBatch.rows[0].id, prevTerm.rows[0].id]
        );
        const prevOff = await client.query(
          `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
           VALUES ($1, $2, $3, $4, 'completed')
           RETURNING id`,
          [instId, cDbms.rows[0].id, prevTerm.rows[0].id, prevSection.rows[0].id]
        );
        if (fac1) {
          await client.query(
            `INSERT INTO offering_faculty (institution_id, offering_id, employee_id, role, from_date, to_date)
             VALUES ($1, $2, $3, 'primary', $4, $5)
             ON CONFLICT DO NOTHING`,
            [instId, prevOff.rows[0].id, fac1, `${prevYear}-06-01`, `${prevYear}-11-30`]
          );
        }
        if (allStudRows.rows[0]?.id) {
          await client.query(
            `INSERT INTO course_registration (institution_id, student_id, offering_id, attempt_type)
             VALUES ($1, $2, $3, 'regular')
             ON CONFLICT DO NOTHING`,
            [instId, allStudRows.rows[0].id, prevOff.rows[0].id]
          );
        }

        // 12. Editable document_template for Course Management Reports (CBCS & Experiential Learning)
        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES (
             $1, 'course_management', 'other', 'Official Academic Course Planning, CBCS & Experiential Learning Report',
             'A4', 'portrait',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — {{report_title}}</h2><p style="font-size:11px;color:#5D676E;margin:2px 0;">Academic Scope: {{academic_year_label}}</p></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Academic Planning & Accreditation Dossier | Printed {{printed_timestamp}}</footer>'
             ),
             '<div><h3>Summary Indicators</h3>{{summary_kpis_html}}<h3>Detailed Academic Breakdown</h3>{{report_table_html}}</div>',
             ARRAY['institute_name','institute_code','academic_year_label','report_title','summary_kpis_html','report_table_html','printed_timestamp'],
             true, true, $2
           )`,
          [instId, userId]
        );
      }

      // =======================================================================
      // Seed Syllabus Management (Prompt 19 — module code: syllabus)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'syllabus', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'syllabus.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      if (facRoleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission
           WHERE code IN (
             'syllabus.syllabus_unit.view',
             'syllabus.syllabus_unit.create',
             'syllabus.syllabus_unit.update',
             'syllabus.syllabus_unit.export',
             'syllabus.syllabus_topic.view',
             'syllabus.syllabus_topic.create',
             'syllabus.syllabus_topic.update',
             'syllabus.syllabus_topic.export',
             'syllabus.syllabus_edit_access.view',
             'syllabus.course_outcome.view',
             'syllabus.course_outcome.create',
             'syllabus.course_outcome.update',
             'syllabus.course_outcome.export',
             'syllabus.learning_outcome.view',
             'syllabus.learning_outcome.create',
             'syllabus.learning_outcome.update',
             'syllabus.learning_outcome.export'
           )
           ON CONFLICT DO NOTHING`,
          [facRoleId]
        );
      }

      const learnerRolesRes = await client.query(
        `SELECT id FROM role WHERE institution_id = $1 AND lower(code) IN ('student', 'parent')`,
        [instId]
      );
      for (const lr of learnerRolesRes.rows) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'syllabus.%.view'
           ON CONFLICT DO NOTHING`,
          [lr.id]
        );
      }

      const existingSylCheck = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM course_outcome WHERE institution_id = $1`,
        [instId]
      );

      if (existingSylCheck.rows[0].cnt === 0) {
        // 1. Custom syllabus types in lookup_value (list_code = 'syllabus_type')
        const stLecture = await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
           VALUES ($1, 'syllabus_type', 'THEORY_UNIT', 'Theory Lecture Unit', 1, true)
           ON CONFLICT (institution_id, list_code, label, parent_id) DO UPDATE SET code = 'THEORY_UNIT'
           RETURNING id`,
          [instId]
        );
        const stLab = await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
           VALUES ($1, 'syllabus_type', 'LAB_EXP', 'Practical & Laboratory Experiments', 2, true)
           ON CONFLICT (institution_id, list_code, label, parent_id) DO UPDATE SET code = 'LAB_EXP'
           RETURNING id`,
          [instId]
        );

        const fac1 = allEmpRes.rows[0]?.id || null;
        const fac2 = allEmpRes.rows[1]?.id || fac1;

        // 2. Seed Units, Topics, Sub-topics (parent_topic_id), Topic Instructors, COs (ordered by seq) & LOs on base course 101
        const su1 = await client.query(
          `INSERT INTO syllabus_unit (institution_id, course_id, seq, title, planned_hours, syllabus_type_id)
           VALUES ($1, $2, 1, 'Unit 1: Linear Data Structures & Complexity Analysis', 12.0, $3)
           RETURNING id`,
          [instId, courseId, stLecture.rows[0].id]
        );
        const su2 = await client.query(
          `INSERT INTO syllabus_unit (institution_id, course_id, seq, title, planned_hours, syllabus_type_id)
           VALUES ($1, $2, 2, 'Unit 2: Balanced Search Trees, Heaps & Graph Algorithms', 14.0, $3)
           RETURNING id`,
          [instId, courseId, stLecture.rows[0].id]
        );

        const tp1 = await client.query(
          `INSERT INTO syllabus_topic (institution_id, unit_id, seq, title, instructor_employee_id, planned_hours, is_covered)
           VALUES ($1, $2, 1, 'Asymptotic Notations (Big-O, Omega, Theta) & Recurrence Relations', $3, 4.0, true)
           RETURNING id`,
          [instId, su1.rows[0].id, fac1]
        );
        // Sub-topics under tp1
        await client.query(
          `INSERT INTO syllabus_topic (institution_id, unit_id, seq, title, parent_topic_id, instructor_employee_id, planned_hours, is_covered)
           VALUES
             ($1, $2, 1, 'Master Theorem & Substitution Method Examples', $3, $4, 2.0, true),
             ($1, $2, 2, 'Space-Time Trade-offs in Iterative vs Recursive Algorithms', $3, $4, 2.0, false)`,
          [instId, su1.rows[0].id, tp1.rows[0].id, fac1]
        );

        const tp2 = await client.query(
          `INSERT INTO syllabus_topic (institution_id, unit_id, seq, title, instructor_employee_id, planned_hours, is_covered)
           VALUES ($1, $2, 2, 'Stacks, Queues, Deques & Lock-Free Ring Buffers', $3, 4.0, false)
           RETURNING id`,
          [instId, su1.rows[0].id, fac2]
        );
        await client.query(
          `INSERT INTO syllabus_topic (institution_id, unit_id, seq, title, parent_topic_id, instructor_employee_id, planned_hours, is_covered)
           VALUES ($1, $2, 1, 'Monotonic Stack Applications & Expression Parsing', $3, $4, 2.0, false)`,
          [instId, su1.rows[0].id, tp2.rows[0].id, fac2]
        );

        await client.query(
          `INSERT INTO syllabus_topic (institution_id, unit_id, seq, title, instructor_employee_id, planned_hours, is_covered)
           VALUES
             ($1, $2, 1, 'AVL Trees, Red-Black Trees & B+ Tree Indexing', $3, 6.0, false),
             ($1, $2, 2, 'Shortest Path (Dijkstra, Bellman-Ford) & Minimum Spanning Trees', $4, 8.0, false)`,
          [instId, su2.rows[0].id, fac1, fac2]
        );

        // Course Outcomes (CO1..CO3) with seq ordering
        const co1 = await client.query(
          `INSERT INTO course_outcome (institution_id, course_id, code, statement, bloom_level, target_pct, seq)
           VALUES ($1, $2, 'CO1', 'Analyze asymptotic time and space complexity of linear and recursive algorithms.', 4, 65.00, 1)
           ON CONFLICT (course_id, code) DO UPDATE SET seq = 1
           RETURNING id`,
          [instId, courseId]
        );
        const co2 = await client.query(
          `INSERT INTO course_outcome (institution_id, course_id, code, statement, bloom_level, target_pct, seq)
           VALUES ($1, $2, 'CO2', 'Design and implement balanced search trees, priority queues, and hash tables for real-world datasets.', 6, 60.00, 2)
           ON CONFLICT (course_id, code) DO UPDATE SET seq = 2
           RETURNING id`,
          [instId, courseId]
        );
        const co3 = await client.query(
          `INSERT INTO course_outcome (institution_id, course_id, code, statement, bloom_level, target_pct, seq)
           VALUES ($1, $2, 'CO3', 'Apply graph traversal, shortest-path, and spanning-tree algorithms to network optimization problems.', 3, 70.00, 3)
           ON CONFLICT (course_id, code) DO UPDATE SET seq = 3
           RETURNING id`,
          [instId, courseId]
        );

        // Learning Outcomes (LOs) mapped to Units & COs
        await client.query(
          `INSERT INTO learning_outcome (institution_id, course_id, unit_id, code, statement, bloom_level, co_id, seq)
           VALUES
             ($1, $2, $3, 'LO1.1', 'Derive closed-form bounds for divide-and-conquer recurrences using Master Theorem.', 'Analyze (L4)', $5, 1),
             ($1, $2, $3, 'LO1.2', 'Implement bounded circular queues and monotonic stacks without memory leaks.', 'Apply (L3)', $5, 2),
             ($1, $2, $4, 'LO2.1', 'Perform single and double rotations on AVL trees to maintain O(log n) height.', 'Create (L6)', $6, 1),
             ($1, $2, $4, 'LO2.2', 'Compute optimal routing paths on weighted directed graphs using Dijkstra priority queues.', 'Apply (L3)', $7, 2)`,
          [instId, courseId, su1.rows[0].id, su2.rows[0].id, co1.rows[0].id, co2.rows[0].id, co3.rows[0].id]
        );

        // Also seed COs, LOs & practical unit on Elective Cloud Course (301E) if present
        const cloudCourseLookup = await client.query(
          `SELECT id FROM course WHERE institution_id = $1 AND code = $2 LIMIT 1`,
          [instId, `${c.deptCode}-301E`]
        );
        if (cloudCourseLookup.rows[0]?.id) {
          const cloudCid = cloudCourseLookup.rows[0].id;
          const cUnit = await client.query(
            `INSERT INTO syllabus_unit (institution_id, course_id, seq, title, planned_hours, syllabus_type_id)
             VALUES ($1, $2, 1, 'Unit 1: Container Orchestration, Service Mesh & Field Telemetry', 15.0, $3)
             RETURNING id`,
            [instId, cloudCid, stLab.rows[0].id]
          );
          const cTop = await client.query(
            `INSERT INTO syllabus_topic (institution_id, unit_id, seq, title, instructor_employee_id, planned_hours, is_covered)
             VALUES ($1, $2, 1, 'Kubernetes Control Plane, Pod Scheduling & Horizontal Autoscaling', $3, 6.0, false)
             RETURNING id`,
            [instId, cUnit.rows[0].id, fac1]
          );
          await client.query(
            `INSERT INTO syllabus_topic (institution_id, unit_id, seq, title, parent_topic_id, instructor_employee_id, planned_hours, is_covered)
             VALUES ($1, $2, 1, 'Declarative Helm Charts & Rolling Zero-Downtime Deployments', $3, $4, 3.0, false)`,
            [instId, cUnit.rows[0].id, cTop.rows[0].id, fac1]
          );
          const cCo1 = await client.query(
            `INSERT INTO course_outcome (institution_id, course_id, code, statement, bloom_level, target_pct, seq)
             VALUES ($1, $2, 'CO1', 'Architect resilient multi-tenant cloud workloads with automated health probes.', 6, 70.00, 1)
             ON CONFLICT (course_id, code) DO UPDATE SET seq = 1
             RETURNING id`,
            [instId, cloudCid]
          );
          await client.query(
            `INSERT INTO learning_outcome (institution_id, course_id, unit_id, code, statement, bloom_level, co_id, seq)
             VALUES ($1, $2, $3, 'LO1.1', 'Deploy autoscaled microservices with OpenTelemetry distributed tracing.', 'Create (L6)', $4, 1)`,
            [instId, cloudCid, cUnit.rows[0].id, cCo1.rows[0].id]
          );
        }

        // 3. Seed syllabus_edit_access rows for current offerings
        const curOffs = await client.query(
          `SELECT co.id, co.status FROM course_offering co WHERE co.institution_id = $1 ORDER BY co.id ASC LIMIT 8`,
          [instId]
        );
        for (const offRow of curOffs.rows) {
          await client.query(
            `INSERT INTO syllabus_edit_access (institution_id, offering_id, is_open, changed_by, changed_at)
             VALUES ($1, $2, $3, $4, now())
             ON CONFLICT (offering_id) DO NOTHING`,
            [instId, offRow.id, offRow.status !== 'completed', userId]
          );
        }

        // 4. Student Web App CO & LO Outcome Visibility default setting in module_setting
        await client.query(
          `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by)
           VALUES (
             $1, 'syllabus', 'student_outcome_visibility',
             '{"show_co_to_students": true, "show_lo_to_students": true, "hidden_course_ids": []}'::jsonb,
             $2
           )
           ON CONFLICT (institution_id, module_code, key) DO NOTHING`,
          [instId, userId]
        );

        // 5. Editable document_template for Syllabus Management Print Dossier
        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES (
             $1, 'syllabus', 'other', 'Official Course Syllabus, Topic Schedule & CO-LO Mapping Dossier',
             'A4', 'portrait',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — Course Syllabus</h2><p style="font-size:11px;color:#5D676E;margin:2px 0;">{{course_code}} — {{course_title}} | Credits: {{course_credits}}</p></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Academic Syllabus Dossier | Printed {{printed_timestamp}}</footer>'
             ),
             '<div><h3>Course Outcomes (CO) &amp; Learning Outcomes (LO)</h3>{{outcomes_html}}<h3>Syllabus Units, Topics, Sub-topics &amp; Assigned Instructors</h3>{{units_topics_html}}</div>',
             ARRAY['institute_name','institute_code','course_code','course_title','course_credits','outcomes_html','units_topics_html','printed_timestamp'],
             true, true, $2
           )`,
          [instId, userId]
        );
      }

      // =======================================================================
      // Seed Timetable and sessions (Prompt 20 — module code: timetable)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'timetable', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'timetable.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      if (facRoleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission
           WHERE code IN (
             'timetable.timetable_slot.view',
             'timetable.timetable_slot.export',
             'timetable.class_session.view',
             'timetable.class_session.create',
             'timetable.class_session.update',
             'timetable.class_session.export',
             'timetable.session_topic.view',
             'timetable.session_topic.create',
             'timetable.session_topic.update',
             'timetable.session_topic.delete',
             'timetable.session_topic.export',
             'timetable.session_material.view',
             'timetable.session_material.create',
             'timetable.session_material.update',
             'timetable.session_material.delete',
             'timetable.session_material.export',
             'timetable.academic_rule.view',
             'timetable.session_request.view',
             'timetable.session_request.create',
             'timetable.session_request.update',
             'timetable.session_transfer_request.view',
             'timetable.session_transfer_request.create',
             'timetable.session_transfer_request.update'
           )
           ON CONFLICT DO NOTHING`,
          [facRoleId]
        );
      }

      for (const lr of learnerRolesRes.rows) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'timetable.%.view'
           ON CONFLICT DO NOTHING`,
          [lr.id]
        );
      }

      const existingTtCheck = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM timetable_slot WHERE institution_id = $1`,
        [instId]
      );

      if (existingTtCheck.rows[0].cnt === 0) {
        const fac1 = allEmpRes.rows[0]?.id || null;
        const fac2 = allEmpRes.rows[1]?.id || fac1;

        // 1. Teaching Methodologies in lookup_value (list_code = 'teaching_methodology')
        const ttMethods = [
          { code: 'CHALK_TALK', label: 'Interactive Lecture & Chalk-and-Talk', order: 1 },
          { code: 'FLIPPED_CLASS', label: 'Flipped Classroom & Peer Instruction', order: 2 },
          { code: 'PBL', label: 'Problem-Based & Case Study Learning', order: 3 },
          { code: 'LAB_DEMO', label: 'Live Coding & Laboratory Demonstration', order: 4 },
        ];
        for (const m of ttMethods) {
          await client.query(
            `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
             VALUES ($1, 'teaching_methodology', $2, $3, $4, true)
             ON CONFLICT (institution_id, list_code, label, parent_id) DO UPDATE SET code = EXCLUDED.code`,
            [instId, m.code, m.label, m.order]
          );
        }

        // 2. Session Rules (academic_rule)
        const seedRules: Array<[string, boolean]> = [
          ['restrict_add_session', false],
          ['restrict_add_tutorial', false],
          ['restrict_add_revision', false],
          ['block_all_session_edits', false],
          ['block_session_update', false],
          ['block_learner_attendance', false],
          ['lock_after_complete', true],
          ['restrict_overlap', true],
          ['restrict_multiple_faculty_edit', true],
        ];
        for (const [rCode, rEnabled] of seedRules) {
          const exRule = await client.query(
            `SELECT id FROM academic_rule WHERE institution_id = $1 AND program_id IS NULL AND rule_code = $2 LIMIT 1`,
            [instId, rCode]
          );
          if (exRule.rows.length === 0) {
            await client.query(
              `INSERT INTO academic_rule (institution_id, program_id, rule_code, is_enabled, value)
               VALUES ($1, NULL, $2, $3, '{"seeded": true}'::jsonb)`,
              [instId, rCode, rEnabled]
            );
          }
        }

        // 3. Weekly Timetable Slots (timetable_slot)
        const dbmsOffRes = await client.query(
          `SELECT co.id
           FROM course_offering co
           JOIN course c ON c.id = co.course_id
           WHERE co.institution_id = $1 AND c.code = $2
           ORDER BY co.id ASC LIMIT 1`,
          [instId, `${c.deptCode}-201`]
        );
        const secondOffId = dbmsOffRes.rows[0]?.id || offeringId;

        await client.query(
          `INSERT INTO timetable_slot (institution_id, offering_id, weekday, starts_at, ends_at, room, employee_id)
           VALUES
             ($1, $2, 1, '09:00', '10:00', 'LH-101', $4),
             ($1, $2, 3, '10:00', '11:00', 'LH-101', $4),
             ($1, $3, 2, '11:00', '12:00', 'LH-202', $5),
             ($1, $2, 5, '14:00', '15:00', 'TR-104', $4)`,
          [instId, offeringId, secondOffId, fac1, fac2]
        );

        // 4. Semester Class Sessions: Lecture (completed), Lecture (scheduled), Tutorial, Revision
        if (fac1) {
          const sessLec1 = await client.query(
            `INSERT INTO class_session (
               institution_id, offering_id, employee_id, owner_employee_id, session_type, kind,
               held_on, starts_at, ends_at, room, teaching_method, remarks, status, completed_at
             )
             VALUES (
               $1, $2, $3, $3, 'lecture', 'lecture',
               CURRENT_DATE - 3, '09:00', '10:00', 'LH-101',
               'Interactive Lecture & Chalk-and-Talk',
               'Covered asymptotic recurrences and complexity bounds',
               'completed', now() - interval '3 days'
             )
             RETURNING id`,
            [instId, offeringId, fac1]
          );

          const sessLec2 = await client.query(
            `INSERT INTO class_session (
               institution_id, offering_id, employee_id, owner_employee_id, session_type, kind,
               held_on, starts_at, ends_at, room, teaching_method, remarks, status
             )
             VALUES (
               $1, $2, $3, $3, 'lecture', 'lecture',
               CURRENT_DATE + 1, '10:00', '11:00', 'LH-101',
               'Flipped Classroom & Peer Instruction',
               'Admin-created semester schedule slot awaiting V3 topic mapping',
               'scheduled'
             )
             RETURNING id`,
            [instId, offeringId, fac1]
          );

          await client.query(
            `INSERT INTO class_session (
               institution_id, offering_id, employee_id, owner_employee_id, session_type, kind,
               held_on, starts_at, ends_at, room, teaching_method, remarks, status
             )
             VALUES
               ($1, $2, $3, $3, 'tutorial', 'tutorial', CURRENT_DATE + 2, '14:00', '15:00', 'TR-104', 'Problem-Based & Case Study Learning', 'Problem-solving tutorial batch walkthrough', 'scheduled'),
               ($1, $4, $5, $5, 'revision', 'revision', CURRENT_DATE + 4, '15:00', '16:00', 'LH-202', 'Interactive Lecture & Chalk-and-Talk', 'Pre-assessment revision clinic', 'scheduled')`,
            [instId, offeringId, fac1, secondOffId, fac2]
          );

          // 5. Map syllabus_topic -> session_topic (V3 Faculty Topic Selection)
          const courseTopicsRes = await client.query(
            `SELECT stp.id
             FROM syllabus_topic stp
             JOIN syllabus_unit su ON su.id = stp.unit_id
             WHERE su.institution_id = $1 AND su.course_id = $2
             ORDER BY su.seq ASC, stp.seq ASC
             LIMIT 2`,
            [instId, courseId]
          );
          for (const tp of courseTopicsRes.rows) {
            await client.query(
              `INSERT INTO session_topic (institution_id, session_id, topic_id)
               VALUES ($1, $2, $3)
               ON CONFLICT DO NOTHING`,
              [instId, sessLec1.rows[0].id, tp.id]
            );
          }

          // 6. Attach Study Material in Assigned Courses – V3 (session_material + stored_file)
          const matFile = await client.query(
            `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
             VALUES ($1, $2, 'unit1_asymptotic_analysis_handout.pdf', 'application/pdf', 262144, $3)
             RETURNING id`,
            [instId, `timetable/${c.code}/materials/unit1_asymptotic_analysis_handout.pdf`, userId]
          );
          await client.query(
            `INSERT INTO session_material (institution_id, session_id, title, file_id, url, uploaded_by)
             VALUES ($1, $2, 'Unit 1 Lecture Handout — Asymptotic Bounds & Master Theorem (PDF)', $3, $4, $5)`,
            [
              instId,
              sessLec1.rows[0].id,
              matFile.rows[0].id,
              `https://${c.host}/resources/dsa-unit1-handout.pdf`,
              userId,
            ]
          );

          // 7. Seed attendance_record on sessLec1 so Enhanced Attendance Report – Academic Planning has realistic data
          for (let sIdx = 0; sIdx < Math.min(5, allStudRows.rows.length); sIdx++) {
            const attStatus = sIdx === 3 ? 'A' : sIdx === 4 ? 'L' : 'P';
            await client.query(
              `INSERT INTO attendance_record (institution_id, session_id, student_id, status)
               VALUES ($1, $2, $3, $4)
               ON CONFLICT (session_id, student_id) DO NOTHING`,
              [instId, sessLec1.rows[0].id, allStudRows.rows[sIdx].id, attStatus]
            );
          }

          // 8. Approver Assignments, Workflow Definitions, Session Request & Session Transfer Request
          if (roleId) {
            await client.query(
              `INSERT INTO approver_assignment (institution_id, module_code, subject_type, level, approver_role_id, is_active)
               VALUES
                 ($1, 'timetable', 'session_request', 1, $2, true),
                 ($1, 'timetable', 'session_transfer_request', 1, $2, true)`,
              [instId, roleId]
            );
          }

          const wfReqDef = await client.query(
            `INSERT INTO workflow_definition (institution_id, entity, name, steps)
             VALUES ($1, 'session_request', 'Academic Session Request Approval Workflow', '[{"seq":1,"role_code":"college_admin"}]'::jsonb)
             RETURNING id`,
            [instId]
          );
          const srPending = await client.query(
            `INSERT INTO session_request (institution_id, offering_id, requested_by, kind, details, status)
             VALUES ($1, $2, $3, 'revision_session', $4::jsonb, 'pending')
             RETURNING id`,
            [
              instId,
              offeringId,
              fac1,
              JSON.stringify({
                held_on: new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 10),
                starts_at: '15:00',
                ends_at: '16:00',
                session_type: 'revision',
                room: 'LH-105',
                teaching_method: 'Problem-Based & Case Study Learning',
                reason: 'Additional doubt-clearing revision requested before Internal Assessment 1',
              }),
            ]
          );
          await client.query(
            `INSERT INTO workflow_instance (institution_id, definition_id, entity_id, current_step, status)
             VALUES ($1, $2, $3, 1, 'pending')`,
            [instId, wfReqDef.rows[0].id, srPending.rows[0].id]
          );

          if (fac2 && Number(fac2) !== Number(fac1)) {
            const wfTrDef = await client.query(
              `INSERT INTO workflow_definition (institution_id, entity, name, steps)
               VALUES ($1, 'session_transfer_request', 'Faculty Session Transfer Approval Workflow', '[{"seq":1,"role_code":"college_admin"}]'::jsonb)
               RETURNING id`,
              [instId]
            );
            const trPending = await client.query(
              `INSERT INTO session_transfer_request (
                 institution_id, session_id, from_employee_id, to_employee_id, reason, status
               )
               VALUES ($1, $2, $3, $4, 'Attending Board of Studies curriculum review meeting', 'pending')
               RETURNING id`,
              [instId, sessLec2.rows[0].id, fac1, fac2]
            );
            await client.query(
              `INSERT INTO workflow_instance (institution_id, definition_id, entity_id, current_step, status)
               VALUES ($1, $2, $3, 1, 'pending')`,
              [instId, wfTrDef.rows[0].id, trPending.rows[0].id]
            );
          }
        }

        // 9. V3 Update Verification Setting & Editable document_template for Timetable Reports
        await client.query(
          `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by)
           VALUES (
             $1, 'timetable', 'v3_update_verification',
             '{"confirmed_resolved": true, "notes": "Verified timetable slots, overlap constraint checks, V3 topic selection, and study material links."}'::jsonb,
             $2
           )
           ON CONFLICT (institution_id, module_code, key) DO NOTHING`,
          [instId, userId]
        );

        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES (
             $1, 'timetable', 'other', 'Official Semester Timetable, Teaching Hours & Academic Planning Register',
             'A4', 'landscape',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — {{report_title}}</h2><p style="font-size:11px;color:#5D676E;margin:2px 0;">Academic Planning &amp; Timetable Register</p></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Timetable &amp; Sessions Dossier | Printed {{printed_timestamp}}</footer>'
             ),
             '<div><h3>Summary Indicators</h3>{{summary_html}}<h3>Academic Schedule &amp; Breakdown</h3>{{table_html}}</div>',
             ARRAY['institute_name','institute_code','report_title','summary_html','table_html','printed_timestamp'],
             true, true, $2
           )`,
          [instId, userId]
        );
      }

      // =======================================================================
      // Seed Academic planning and attendance (Prompt 21 — module code: academic_planning)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'academic_planning', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'academic_planning.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      if (facRoleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission
           WHERE code LIKE 'academic_planning.%'
             AND code <> 'academic_planning.settings.configure'
           ON CONFLICT DO NOTHING`,
          [facRoleId]
        );
      }

      for (const lr of learnerRolesRes.rows) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission
           WHERE code LIKE 'academic_planning.%.view'
              OR code IN (
                'academic_planning.student_leave.create',
                'academic_planning.student_poll_response.create'
              )
           ON CONFLICT DO NOTHING`,
          [lr.id]
        );
      }

      const existingApCheck = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM course_statement WHERE institution_id = $1`,
        [instId]
      );

      if (existingApCheck.rows[0].cnt === 0) {
        const fac1 = allEmpRes.rows[0]?.id || null;
        const ayCurrRes = await client.query(
          `SELECT id FROM academic_year WHERE institution_id = $1 ORDER BY is_current DESC, id DESC LIMIT 1`,
          [instId]
        );
        const apAyId = ayCurrRes.rows[0]?.id;

        // 1. Student Leave Types in lookup_value (list_code = 'student_leave_type')
        const leaveMedical = await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
           VALUES ($1, 'student_leave_type', 'MEDICAL', 'Medical & Hospitalization Leave', 1, true)
           ON CONFLICT (institution_id, list_code, label, parent_id) DO UPDATE SET code = 'MEDICAL'
           RETURNING id`,
          [instId]
        );
        const leaveOd = await client.query(
          `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
           VALUES ($1, 'student_leave_type', 'OFFICIAL_DUTY', 'Official Duty / Sports & Technical Representation', 2, true)
           ON CONFLICT (institution_id, list_code, label, parent_id) DO UPDATE SET code = 'OFFICIAL_DUTY'
           RETURNING id`,
          [instId]
        );

        // 2. Program Outcomes (PO1, PO2, PSO1) & CO-PO Mapping Matrix (strength 1..3, justification, published)
        const po1 = await client.query(
          `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement)
           VALUES ($1, $2, 'PO1', 'PO', 'Engineering knowledge: Apply mathematics, science, and computing fundamentals to complex engineering problems.')
           ON CONFLICT (program_id, code) DO UPDATE SET statement = EXCLUDED.statement
           RETURNING id`,
          [instId, progId]
        );
        const po2 = await client.query(
          `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement)
           VALUES ($1, $2, 'PO2', 'PO', 'Problem analysis: Identify, formulate, and analyze algorithmic problems reaching substantiated conclusions.')
           ON CONFLICT (program_id, code) DO UPDATE SET statement = EXCLUDED.statement
           RETURNING id`,
          [instId, progId]
        );
        await client.query(
          `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement)
           VALUES ($1, $2, 'PSO1', 'PSO', 'Design scalable software systems with verifiable algorithmic and data-structure performance guarantees.')
           ON CONFLICT (program_id, code) DO UPDATE SET statement = EXCLUDED.statement`,
          [instId, progId]
        );

        const seededCos = await client.query(
          `SELECT id, code FROM course_outcome WHERE institution_id = $1 AND course_id = $2 ORDER BY id ASC`,
          [instId, courseId]
        );
        for (const coRow of seededCos.rows) {
          await client.query(
            `INSERT INTO co_po_map (institution_id, co_id, po_id, strength, desired_strength, justification, is_published)
             VALUES
               ($1, $2, $3, 3, 3, 'Direct high correlation via asymptotic complexity proofs and algorithm design exercises.', true),
               ($1, $2, $4, 2, 3, 'Moderate-to-high correlation through structured problem decomposition.', true)
             ON CONFLICT (co_id, po_id) DO NOTHING`,
            [instId, coRow.id, po1.rows[0].id, po2.rows[0].id]
          );
        }

        // 3. Course Objectives, Learning Objectives, Intellectual Skills & Motor Skills (course_statement)
        const firstUnitRes = await client.query(
          `SELECT id FROM syllabus_unit WHERE institution_id = $1 AND course_id = $2 ORDER BY seq ASC, id ASC LIMIT 1`,
          [instId, courseId]
        );
        const apUnitId = firstUnitRes.rows[0]?.id || null;

        await client.query(
          `INSERT INTO course_statement (institution_id, course_id, unit_id, kind, code, statement, seq, is_active)
           VALUES
             ($1, $2, NULL, 'course_objective', 'COBJ-1', 'Build strong foundations in abstract data types, memory layout, and algorithmic complexity analysis.', 1, true),
             ($1, $2, NULL, 'course_objective', 'COBJ-2', 'Equip learners to select optimal tree, heap, and graph structures for latency-critical systems.', 2, true),
             ($1, $2, $3, 'learning_objective', 'LOBJ-1.1', 'Trace recurrence trees and verify tight asymptotic bounds on divide-and-conquer routines.', 1, true),
             ($1, $2, $3, 'learning_objective', 'LOBJ-1.2', 'Compare cache locality of contiguous array buffers versus pointer-linked structures.', 2, true),
             ($1, $2, $3, 'intellectual_skill', 'ISK-1', 'Algorithmic trade-off evaluation across worst-case, amortized, and average-case execution profiles.', 1, true),
             ($1, $2, $3, 'motor_skill', 'MSK-1', 'Rapid live debugging, memory-profiler instrumentation, and benchmark plotting in laboratory sessions.', 1, true)`,
          [instId, courseId, apUnitId]
        );

        // 4. Content Beyond Syllabus Topic with V3 Pedagogy & Book Reference
        if (apUnitId) {
          await client.query(
            `INSERT INTO syllabus_topic (
               institution_id, unit_id, seq, title, instructor_employee_id, planned_hours,
               teaching_method, book_reference, is_beyond_syllabus, is_covered, is_active
             )
             VALUES (
               $1, $2, 99,
               'Cache-Oblivious Data Structures & SIMD Vectorized Search (Content Beyond Syllabus)',
               $3, 2.0,
               'Problem-Based & Case Study Learning',
               'Cormen, Leiserson, Rivest & Stein — Introduction to Algorithms (4th Ed.)',
               true, true, true
             )`,
            [instId, apUnitId, fac1]
          );
        }

        // 5. Academic Calendar Events (Event, Exam, Holiday with Department/Program/Semester association)
        if (apAyId) {
          await client.query(
            `INSERT INTO academic_calendar_event (
               institution_id, academic_year_id, department_id, program_id, semester_no,
               title, kind, starts_on, ends_on, is_active, created_by
             )
             VALUES
               ($1, $2, $3, $4, 1, 'Department Technical Symposium & Coding Hackathon', 'event', CURRENT_DATE + 10, CURRENT_DATE + 11, true, $5),
               ($1, $2, $3, $4, 1, 'Mid-Semester Continuous Internal Assessment (CIA-1)', 'exam', CURRENT_DATE + 18, CURRENT_DATE + 22, true, $5),
               ($1, $2, NULL, NULL, NULL, 'Institute Foundation Day Holiday', 'holiday', CURRENT_DATE + 15, CURRENT_DATE + 15, true, $5)`,
            [instId, apAyId, deptId, progId, userId]
          );
        }

        // 6. Student Leaves (one Approved leave covering CURRENT_DATE - 3 session to showcase Business Rule 2, plus one Pending)
        if (allStudRows.rows[0]?.id) {
          const leaveStuApproved = allStudRows.rows[Math.min(4, allStudRows.rows.length - 1)].id;
          await client.query(
            `INSERT INTO student_leave (
               institution_id, student_id, leave_type_id, from_date, to_date,
               reason, status, approved_by, source
             )
             VALUES (
               $1, $2, $3, CURRENT_DATE - 4, CURRENT_DATE - 2,
               'Inter-University Chess Championship official representation',
               'approved', $4, 'admin'
             )`,
            [instId, leaveStuApproved, leaveOd.rows[0].id, userId]
          );

          await client.query(
            `INSERT INTO student_leave (
               institution_id, student_id, leave_type_id, from_date, to_date,
               reason, status, source
             )
             VALUES (
               $1, $2, $3, CURRENT_DATE + 3, CURRENT_DATE + 4,
               'Scheduled outpatient medical consultation',
               'pending', 'student_app'
             )`,
            [instId, allStudRows.rows[0].id, leaveMedical.rows[0].id]
          );
        }

        // 7. Biometric Device, Alphanumeric Varchar Biometric Mappings & Processed Biometric Punch
        const bioDev = await client.query(
          `INSERT INTO biometric_device (institution_id, serial_no, location_label, purpose)
           VALUES ($1, $2, 'Academic Block Lecture Hall LH-101 Terminal', 'student')
           ON CONFLICT (serial_no) DO UPDATE SET location_label = EXCLUDED.location_label
           RETURNING id`,
          [instId, `BIO-${c.code.toUpperCase()}-LH101`]
        );

        if (fac1) {
          const facPersonRes = await client.query(`SELECT person_id FROM employee WHERE id = $1`, [fac1]);
          if (facPersonRes.rows[0]?.person_id) {
            await client.query(
              `INSERT INTO biometric_user_map (institution_id, person_id, device_id, device_user_id, context)
               VALUES ($1, $2, $3, $4, 'academic')
               ON CONFLICT (institution_id, context, device_user_id) DO NOTHING`,
              [instId, facPersonRes.rows[0].person_id, bioDev.rows[0].id, `EMP-${c.deptCode}-01A`]
            );
          }
        }

        if (allStudRows.rows[0]?.id) {
          const stuPersonRes = await client.query(`SELECT person_id FROM student WHERE id = $1`, [allStudRows.rows[0].id]);
          if (stuPersonRes.rows[0]?.person_id) {
            const stuPid = stuPersonRes.rows[0].person_id;
            await client.query(
              `INSERT INTO biometric_user_map (institution_id, person_id, device_id, device_user_id, context)
               VALUES ($1, $2, $3, $4, 'academic')
               ON CONFLICT (institution_id, context, device_user_id) DO NOTHING`,
              [instId, stuPid, bioDev.rows[0].id, `STU-${c.deptCode}-2026A1`]
            );
            await client.query(
              `INSERT INTO biometric_punch (institution_id, device_id, person_id, punched_at, processed)
               VALUES ($1, $2, $3, now() - interval '3 days', true)`,
              [instId, bioDev.rows[0].id, stuPid]
            );
          }
        }

        // 8. Integrated Student Poll & Direct Feedback Response on Completed Session
        const latestSessRes = await client.query(
          `SELECT id FROM class_session WHERE institution_id = $1 AND offering_id = $2 ORDER BY id ASC LIMIT 1`,
          [instId, offeringId]
        );
        if (latestSessRes.rows[0]?.id && fac1) {
          const pollIns = await client.query(
            `INSERT INTO student_poll (institution_id, offering_id, session_id, question, options, closes_at, created_by)
             VALUES (
               $1, $2, $3,
               'Which recurrence-solving technique would you like more worked examples on in Friday''s tutorial?',
               '["Master Theorem edge cases", "Recursion-tree summation", "Amortized potential method"]'::jsonb,
               now() + interval '7 days',
               $4
             )
             RETURNING id`,
            [instId, offeringId, latestSessRes.rows[0].id, fac1]
          );
          if (allStudRows.rows[0]?.id) {
            await client.query(
              `INSERT INTO student_poll_response (institution_id, poll_id, student_id, choice, responded_at)
               VALUES ($1, $2, $3, '"Master Theorem edge cases"'::jsonb, now())
               ON CONFLICT (poll_id, student_id) DO NOTHING`,
              [instId, pollIns.rows[0].id, allStudRows.rows[0].id]
            );
          }
        }

        // 9. Attendance Notification Rules (absent_today & below_threshold 75%), Edit Window Rule, V3 Settings & PDF Template
        await client.query(
          `INSERT INTO attendance_notification_rule (institution_id, trigger, threshold_pct, recipients, send_at, is_active)
           VALUES
             ($1, 'absent_today', NULL, ARRAY['student','parent'], '17:30', true),
             ($1, 'below_threshold', 75.00, ARRAY['student','parent'], '18:00', true)`,
          [instId]
        );

        const exWinRule = await client.query(
          `SELECT id FROM academic_rule WHERE institution_id = $1 AND program_id IS NULL AND rule_code = 'attendance_edit_window_hours' LIMIT 1`,
          [instId]
        );
        if (exWinRule.rows.length === 0) {
          await client.query(
            `INSERT INTO academic_rule (institution_id, program_id, rule_code, is_enabled, value)
             VALUES ($1, NULL, 'attendance_edit_window_hours', false, '{"hours": 168}'::jsonb)`,
            [instId]
          );
        }

        await client.query(
          `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by)
           VALUES (
             $1, 'academic_planning', 'general_settings',
             '{
               "faculty_webapp_version": "v3",
               "v2_mandatory_enabled": true,
               "v3_optional_enabled": true,
               "syllabus_selection_mode": "automatic",
               "student_name_format": "lastname_firstname",
               "attendance_remarks": "Minimum 75% cumulative attendance required for semester-end examination eligibility.",
               "count_approved_leave_as_attended": true,
               "unlocked_student_default_absent_for_locked_days": true,
               "allow_faculty_calendar_overlap": true,
               "biometric_session_config": {
                 "enabled": true,
                 "early_grace_minutes": 15,
                 "late_grace_minutes": 20,
                 "min_punches_required": 1
               },
               "sms_schedule_config": {
                 "enabled": true,
                 "send_at": "18:00",
                 "cumulative_to_parent": true,
                 "cumulative_to_student": true,
                 "frequency": "weekly"
               }
             }'::jsonb,
             $2
           )
           ON CONFLICT (institution_id, module_code, key) DO NOTHING`,
          [instId, userId]
        );

        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES (
             $1, 'academic_planning', 'other', 'Official Academic Planning, OBE Matrix & Attendance Register',
             'A4', 'landscape',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — {{report_title}}</h2><p style="font-size:11px;color:#5D676E;margin:2px 0;">Campus ERP Academic Planning &amp; Attendance Dossier</p></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Academic Planning &amp; OBE Register | Printed {{printed_timestamp}}</footer>'
             ),
             '<div><h3>Executive Summary</h3>{{summary_html}}<h3>Detailed Register</h3>{{table_html}}</div>',
             ARRAY['institute_name','institute_code','report_title','summary_html','table_html','printed_timestamp'],
             true, true, $2
           )`,
          [instId, userId]
        );
      }

      // =======================================================================
      // Seed Outcome-based education (Prompt 22 — module code: outcomes)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'outcomes', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'outcomes.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      if (facRoleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission
           WHERE code LIKE 'outcomes.%'
             AND code <> 'outcomes.settings.configure'
           ON CONFLICT DO NOTHING`,
          [facRoleId]
        );
      }

      for (const lr of learnerRolesRes.rows) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'outcomes.%.view'
           ON CONFLICT DO NOTHING`,
          [lr.id]
        );
      }

      const existingObeCheck = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM program_educational_objective WHERE institution_id = $1`,
        [instId]
      );

      if (existingObeCheck.rows[0].cnt === 0) {
        const ayObeRes = await client.query(
          `SELECT id FROM academic_year WHERE institution_id = $1 ORDER BY is_current DESC, id DESC LIMIT 1`,
          [instId]
        );
        const obeAyId = ayObeRes.rows[0]?.id || null;

        const batchObeRes = await client.query(
          `SELECT id FROM batch WHERE institution_id = $1 AND program_id = $2 ORDER BY start_year DESC LIMIT 1`,
          [instId, progId]
        );
        const obeBatchId = batchObeRes.rows[0]?.id || null;

        // 1. Ensure PO1..PO3 & PSO1..PSO2 exist on progId
        const obePo1 = await client.query(
          `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement, is_active)
           VALUES ($1, $2, 'PO1', 'PO', 'Engineering knowledge: Apply mathematics, science, and computing fundamentals to complex engineering problems.', true)
           ON CONFLICT (program_id, code) DO UPDATE SET is_active = true
           RETURNING id`,
          [instId, progId]
        );
        const obePo2 = await client.query(
          `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement, is_active)
           VALUES ($1, $2, 'PO2', 'PO', 'Problem analysis: Formulate and analyze algorithmic and systems problems using first principles.', true)
           ON CONFLICT (program_id, code) DO UPDATE SET is_active = true
           RETURNING id`,
          [instId, progId]
        );
        await client.query(
          `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement, is_active)
           VALUES ($1, $2, 'PO3', 'PO', 'Design/development of solutions: Design resilient software architectures meeting societal and environmental constraints.', true)
           ON CONFLICT (program_id, code) DO UPDATE SET is_active = true`,
          [instId, progId]
        );
        const obePso1 = await client.query(
          `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement, is_active)
           VALUES ($1, $2, 'PSO1', 'PSO', 'Design scalable distributed systems with verifiable algorithmic and data-structure performance guarantees.', true)
           ON CONFLICT (program_id, code) DO UPDATE SET is_active = true
           RETURNING id`,
          [instId, progId]
        );
        await client.query(
          `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement, is_active)
           VALUES ($1, $2, 'PSO2', 'PSO', 'Build secure data-intensive applications using modern cloud-native and AI engineering toolchains.', true)
           ON CONFLICT (program_id, code) DO UPDATE SET is_active = true`,
          [instId, progId]
        );

        // 2. Competency Levels (competency) & Performance Indicators (performance_indicator)
        const cl1 = await client.query(
          `INSERT INTO competency (institution_id, po_id, code, statement)
           VALUES ($1, $2, 'CL1.1', 'Demonstrate competence in discrete mathematics, recurrence equations, and algorithmic modelling.')
           RETURNING id`,
          [instId, obePo1.rows[0].id]
        );
        const cl2 = await client.query(
          `INSERT INTO competency (institution_id, po_id, code, statement)
           VALUES ($1, $2, 'CL2.1', 'Decompose complex computational problems into provably efficient data-structure abstractions.')
           RETURNING id`,
          [instId, obePo2.rows[0].id]
        );

        await client.query(
          `INSERT INTO performance_indicator (institution_id, po_id, competency_id, code, statement)
           VALUES
             ($1, $2, $4, '1.1.1', 'Apply asymptotic notation and recurrence relations to derive closed-form complexity bounds.'),
             ($1, $2, $4, '1.1.2', 'Model memory hierarchy and cache-locality trade-offs mathematically.'),
             ($1, $3, $5, '2.1.1', 'Evaluate competing tree, heap, and graph algorithms against real-world workload constraints.')`,
          [instId, obePo1.rows[0].id, obePo2.rows[0].id, cl1.rows[0].id, cl2.rows[0].id]
        );

        // 3. Program Educational Objectives (PEO), Department Vision & Mission, and PEO-Mission Matrix
        const peo1 = await client.query(
          `INSERT INTO program_educational_objective (institution_id, program_id, code, statement, is_active)
           VALUES ($1, $2, 'PEO1', 'Excel in software engineering, systems architecture, or academic research through strong analytical foundations.', true)
           ON CONFLICT (program_id, code) DO UPDATE SET statement = EXCLUDED.statement
           RETURNING id`,
          [instId, progId]
        );
        const peo2 = await client.query(
          `INSERT INTO program_educational_objective (institution_id, program_id, code, statement, is_active)
           VALUES ($1, $2, 'PEO2', 'Lead multidisciplinary technology teams with ethical responsibility and continuous lifelong learning.', true)
           ON CONFLICT (program_id, code) DO UPDATE SET statement = EXCLUDED.statement
           RETURNING id`,
          [instId, progId]
        );

        await client.query(
          `INSERT INTO department_mission (institution_id, department_id, kind, code, statement, is_active)
           VALUES ($1, $2, 'vision', 'V1', 'Be a nationally recognized centre of excellence in computing education, research, and socially impactful innovation.', true)`,
          [instId, deptId]
        );
        const mis1 = await client.query(
          `INSERT INTO department_mission (institution_id, department_id, kind, code, statement, is_active)
           VALUES ($1, $2, 'mission', 'M1', 'Impart rigorous theoretical and experiential computing education aligned with evolving global engineering standards.', true)
           RETURNING id`,
          [instId, deptId]
        );
        const mis2 = await client.query(
          `INSERT INTO department_mission (institution_id, department_id, kind, code, statement, is_active)
           VALUES ($1, $2, 'mission', 'M2', 'Foster ethical leadership, industry collaboration, and interdisciplinary problem-solving skills.', true)
           RETURNING id`,
          [instId, deptId]
        );

        await client.query(
          `INSERT INTO peo_mission_map (institution_id, peo_id, mission_id, strength, justification)
           VALUES
             ($1, $2, $4, 3, 'Rigorous theoretical and experiential foundation directly enables technical leadership and postgraduate research.'),
             ($1, $2, $5, 2, 'Industry collaboration reinforces practical systems engineering capability.'),
             ($1, $3, $5, 3, 'Ethical leadership and multidisciplinary teamwork directly fulfill Mission M2.')
           ON CONFLICT (peo_id, mission_id) DO NOTHING`,
          [instId, peo1.rows[0].id, peo2.rows[0].id, mis1.rows[0].id, mis2.rows[0].id]
        );

        // 4. Unit-CO Mappings (unit_co_map)
        const unitsForMap = await client.query(
          `SELECT id FROM syllabus_unit WHERE institution_id = $1 AND course_id = $2 ORDER BY seq ASC LIMIT 2`,
          [instId, courseId]
        );
        const cosForMap = await client.query(
          `SELECT id, code FROM course_outcome WHERE institution_id = $1 AND course_id = $2 ORDER BY id ASC LIMIT 3`,
          [instId, courseId]
        );
        if (unitsForMap.rows[0] && cosForMap.rows[0]) {
          await client.query(
            `INSERT INTO unit_co_map (institution_id, unit_id, co_id)
             VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [instId, unitsForMap.rows[0].id, cosForMap.rows[0].id]
          );
        }

        // 5. OBE Settings (attainment_range, desired_attainment_range, exam_weightage, direct_indirect_weightage) & attainment_rule
        if (obeAyId) {
          const obeSettingsSeed: Array<[string, any]> = [
            [
              'attainment_range',
              {
                levels: [
                  { level: 3, min: 70, max: 100 },
                  { level: 2, min: 60, max: 69.99 },
                  { level: 1, min: 50, max: 59.99 },
                ],
              },
            ],
            ['desired_attainment_range', { target_level: 2.5, desired_level: 2.5 }],
            ['exam_weightage', { internal: 40, external: 60 }],
            ['direct_indirect_weightage', { direct: 80, indirect: 20 }],
          ];
          for (const [k, cfg] of obeSettingsSeed) {
            await client.query(
              `INSERT INTO obe_setting (institution_id, program_id, academic_year_id, kind, config)
               VALUES ($1, $2, $3, $4, $5::jsonb)
               ON CONFLICT (institution_id, program_id, academic_year_id, kind)
               DO UPDATE SET config = EXCLUDED.config`,
              [instId, progId, obeAyId, k, JSON.stringify(cfg)]
            );
          }
        }

        await client.query(
          `INSERT INTO attainment_rule (institution_id, program_id, level, min_pct_students, direct_weight, indirect_weight)
           VALUES
             ($1, $2, 3, 70.00, 0.80, 0.20),
             ($1, $2, 2, 60.00, 0.80, 0.20),
             ($1, $2, 1, 50.00, 0.80, 0.20)`,
          [instId, progId]
        );

        // 6. Seed realistic computed attainment_result rows (Direct = 3.00 / 2.00, Indirect = 3.00, Final = 3.00 / 2.20, PO weighted)
        if (cosForMap.rows[0]) {
          const co1Id = cosForMap.rows[0].id;
          await client.query(
            `INSERT INTO attainment_result (institution_id, offering_id, batch_id, outcome_type, outcome_id, method, value, attainment_level, pct_students)
             VALUES
               ($1, $2, $3, 'CO', $4, 'direct', 3.00, 3, 78.50),
               ($1, $2, $3, 'CO', $4, 'indirect', 3.00, 3, 84.00),
               ($1, $2, $3, 'CO', $4, 'final', 3.00, 3, 79.60)`,
            [instId, offeringId, obeBatchId, co1Id]
          );
          if (cosForMap.rows[1]) {
            const co2Id = cosForMap.rows[1].id;
            await client.query(
              `INSERT INTO attainment_result (institution_id, offering_id, batch_id, outcome_type, outcome_id, method, value, attainment_level, pct_students)
               VALUES
                 ($1, $2, $3, 'CO', $4, 'direct', 2.00, 2, 64.00),
                 ($1, $2, $3, 'CO', $4, 'indirect', 3.00, 3, 80.00),
                 ($1, $2, $3, 'CO', $4, 'final', 2.20, 2, 67.20)`,
              [instId, offeringId, obeBatchId, co2Id]
            );
          }

          await client.query(
            `INSERT INTO attainment_result (institution_id, offering_id, batch_id, outcome_type, outcome_id, method, value, attainment_level)
             VALUES
               ($1, $2, $3, 'PO', $4, 'direct', 2.50, 3),
               ($1, $2, $3, 'PO', $4, 'indirect', 3.00, 3),
               ($1, $2, $3, 'PO', $4, 'final', 2.60, 3),
               ($1, $2, $3, 'PSO', $5, 'direct', 2.50, 3),
               ($1, $2, $3, 'PSO', $5, 'indirect', 3.00, 3),
               ($1, $2, $3, 'PSO', $5, 'final', 2.60, 3)`,
            [instId, offeringId, obeBatchId, obePo1.rows[0].id, obePso1.rows[0].id]
          );
        }

        // 7. Editable document_template for Outcome-Based Education Dossiers
        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES (
             $1, 'outcomes', 'result_report', 'Official NBA / NAAC Outcome-Based Education Attainment Register',
             'A4', 'landscape',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — {{report_title}}</h2><p style="font-size:11px;color:#5D676E;margin:2px 0;">Campus ERP Outcome-Based Education (OBE) Accreditation Dossier</p></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP OBE Attainment Register | Printed {{printed_timestamp}}</footer>'
             ),
             '<div><h3>Executive Summary</h3>{{summary_html}}<h3>OBE Matrix &amp; Attainment Breakdown</h3>{{table_html}}</div>',
             ARRAY['institute_name','institute_code','report_title','summary_html','table_html','printed_timestamp'],
             true, true, $2
           )`,
          [instId, userId]
        );
      }

      // =======================================================================
      // Seed Question bank (Prompt 23 — module code: question_bank)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'question_bank', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'question_bank.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      if (facRoleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission
           WHERE code LIKE 'question_bank.%'
             AND code <> 'question_bank.settings.configure'
           ON CONFLICT DO NOTHING`,
          [facRoleId]
        );
      }

      if (seededFacUsers.rows.length > 0) {
        await client.query(
          `INSERT INTO user_module_access (institution_id, user_id, module_code, granted_by)
           VALUES ($1, $2, 'question_bank', $3)
           ON CONFLICT DO NOTHING`,
          [instId, seededFacUsers.rows[0].id, userId]
        );
      }

      const existingQbCheck = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM question WHERE institution_id = $1`,
        [instId]
      );

      if (existingQbCheck.rows[0].cnt === 0) {
        const qbUnits = await client.query(
          `SELECT id FROM syllabus_unit WHERE institution_id = $1 AND course_id = $2 ORDER BY seq ASC LIMIT 2`,
          [instId, courseId]
        );
        const qbUnit1 = qbUnits.rows[0]?.id || null;
        const qbUnit2 = qbUnits.rows[1]?.id || qbUnit1;

        const qbCos = await client.query(
          `SELECT id, code FROM course_outcome WHERE institution_id = $1 AND course_id = $2 ORDER BY seq ASC, id ASC LIMIT 3`,
          [instId, courseId]
        );
        const qbCo1 = qbCos.rows[0]?.id || null;
        const qbCo2 = qbCos.rows[1]?.id || qbCo1;

        const qbPis = await client.query(
          `SELECT id, code FROM performance_indicator WHERE institution_id = $1 ORDER BY id ASC LIMIT 2`,
          [instId]
        );
        const qbPi1 = qbPis.rows[0]?.id || null;
        const qbPi2 = qbPis.rows[1]?.id || qbPi1;

        const qbDiagFile = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'avl_tree_double_rotation_diagram.png', 'image/png', 54200, $3)
           RETURNING id`,
          [instId, `tenants/${instId}/question_bank/avl_tree_double_rotation_diagram.png`, userId]
        );
        const qbDiagFileId = qbDiagFile.rows[0].id;

        const q1 = await client.query(
          `INSERT INTO question (
             institution_id, course_id, unit_id, co_id, pi_id, bloom_level, qtype, body,
             options, answer_key, default_marks, difficulty, created_by, explanation, is_active
           )
           VALUES (
             $1, $2, $3, $4, $5, 2, 'mcq_single',
             'What is the tight worst-case time complexity of building a binary min-heap bottom-up from an unsorted array of n elements?',
             '[{"key":"A","text":"O(n)"},{"key":"B","text":"O(n log n)"},{"key":"C","text":"O(log n)"},{"key":"D","text":"O(n^2)"}]'::jsonb,
             '{"correct":"A"}'::jsonb,
             2.00, 1, $6,
             'Floyd''s bottom-up heap construction performs at most 2n comparisons, yielding O(n) tight complexity.',
             true
           ) RETURNING id`,
          [instId, courseId, qbUnit1, qbCo1, qbPi1, primaryEmpId]
        );

        const q2 = await client.query(
          `INSERT INTO question (
             institution_id, course_id, unit_id, co_id, pi_id, bloom_level, qtype, body,
             options, answer_key, default_marks, difficulty, created_by, explanation, is_active
           )
           VALUES (
             $1, $2, $3, $4, $5, 4, 'mcq_multi',
             'Which of the following recurrence relations evaluate to Theta(n log n) by the Master Theorem?',
             '[{"key":"A","text":"T(n) = 2T(n/2) + n"},{"key":"B","text":"T(n) = 4T(n/4) + 3n"},{"key":"C","text":"T(n) = 2T(n/2) + n^2"},{"key":"D","text":"T(n) = T(n/2) + 1"}]'::jsonb,
             '{"correct":["A","B"]}'::jsonb,
             3.00, 2, $6,
             'Both T(n)=2T(n/2)+n and T(n)=4T(n/4)+3n fall into Case 2 of the Master Theorem with n^(log_b a) = n^1.',
             true
           ) RETURNING id`,
          [instId, courseId, qbUnit1, qbCo1, qbPi1, primaryEmpId]
        );

        const q3 = await client.query(
          `INSERT INTO question (
             institution_id, course_id, unit_id, co_id, pi_id, bloom_level, qtype, body,
             options, answer_key, default_marks, difficulty, created_by, explanation, is_active
           )
           VALUES (
             $1, $2, $3, $4, $5, 1, 'true_false',
             'Every Red-Black tree of n internal nodes has height at most 2 log2(n + 1).',
             '[{"key":"true","text":"True"},{"key":"false","text":"False"}]'::jsonb,
             '{"correct":true}'::jsonb,
             1.00, 1, $6,
             'By the black-height lemma, a subtree rooted at x contains at least 2^(bh(x)) - 1 internal nodes.',
             true
           ) RETURNING id`,
          [instId, courseId, qbUnit2, qbCo2, qbPi2, secondaryEmpId]
        );

        const q4 = await client.query(
          `INSERT INTO question (
             institution_id, course_id, unit_id, co_id, pi_id, bloom_level, qtype, body,
             answer_key, default_marks, difficulty, created_by, explanation, is_active
           )
           VALUES (
             $1, $2, $3, $4, $5, 3, 'numeric',
             'In a complete 3-ary tree with 13 internal nodes, compute the exact number of leaf nodes.',
             '{"numeric":27,"tolerance":0}'::jsonb,
             4.00, 2, $6,
             'For a full k-ary tree with I internal nodes, L = (k - 1)*I + 1 = 2 * 13 + 1 = 27.',
             true
           ) RETURNING id`,
          [instId, courseId, qbUnit2, qbCo2, qbPi2, primaryEmpId]
        );

        const q5 = await client.query(
          `INSERT INTO question (
             institution_id, course_id, unit_id, co_id, pi_id, bloom_level, qtype, body,
             answer_key, default_marks, difficulty, created_by, explanation, image_file_id, image_px, is_active
           )
           VALUES (
             $1, $2, $3, $4, $5, 5, 'descriptive',
             'Inspect the imbalanced AVL subtree shown in the diagram after inserting key 28. Perform the required Left-Right (LR) double rotation, redraw each intermediate pointer update, and prove height restoration.',
             '{"rubric":"Identify LR imbalance at node 35 (2M), left-rotate child 20 (4M), right-rotate root 35 and verify balance factors (4M)."}'::jsonb,
             10.00, 3, $6,
             'An insertion into the right subtree of the left child triggers an LR double rotation restoring balance factor to 0.',
             $7, '{"width":360,"height":220}'::jsonb,
             true
           ) RETURNING id`,
          [instId, courseId, qbUnit2, qbCo2, qbPi2, secondaryEmpId, qbDiagFileId]
        );

        const q6 = await client.query(
          `INSERT INTO question (
             institution_id, course_id, unit_id, co_id, pi_id, bloom_level, qtype, body,
             answer_key, default_marks, difficulty, created_by, explanation, is_active
           )
           VALUES (
             $1, $2, $3, $4, $5, 3, 'one_word',
             'Name the shortest-path graph algorithm that handles negative edge weights and detects negative-weight cycles.',
             '{"text":"Bellman-Ford"}'::jsonb,
             2.00, 2, $6,
             'Bellman-Ford relaxes all |E| edges |V|-1 times and checks a |V|-th pass for negative cycles.',
             true
           ) RETURNING id`,
          [instId, courseId, qbUnit2, qbCo2, qbPi2, primaryEmpId]
        );

        const pubExam = await client.query(
          `INSERT INTO exam (institution_id, term_id, offering_id, name, category, scheme, mode, status, created_by)
           VALUES ($1, $2, $3, 'Mid-Semester Internal Assessment 1 (CIA-1)', 'internal', 'regular', 'offline', 'published', $4)
           RETURNING id`,
          [instId, termId, offeringId, userId]
        );
        const pubPaper = await client.query(
          `INSERT INTO exam_paper (institution_id, exam_id, offering_id, duration_min, max_marks, pass_marks)
           VALUES ($1, $2, $3, 90, 20.00, 8.00)
           RETURNING id`,
          [instId, pubExam.rows[0].id, offeringId]
        );
        const setA = await client.query(
          `INSERT INTO paper_set (institution_id, paper_id, label) VALUES ($1, $2, 'A') RETURNING id`,
          [instId, pubPaper.rows[0].id]
        );
        const setB = await client.query(
          `INSERT INTO paper_set (institution_id, paper_id, label) VALUES ($1, $2, 'B') RETURNING id`,
          [instId, pubPaper.rows[0].id]
        );

        await client.query(
          `INSERT INTO paper_question (institution_id, set_id, question_id, seq, marks)
           VALUES
             ($1, $2, $4, 1, 2.00),
             ($1, $2, $5, 2, 3.00),
             ($1, $2, $6, 3, 1.00),
             ($1, $2, $7, 4, 4.00),
             ($1, $2, $8, 5, 10.00),
             ($1, $3, $6, 1, 1.00),
             ($1, $3, $4, 2, 2.00),
             ($1, $3, $5, 3, 3.00),
             ($1, $3, $7, 4, 4.00),
             ($1, $3, $8, 5, 10.00)`,
          [
            instId,
            setA.rows[0].id,
            setB.rows[0].id,
            q1.rows[0].id,
            q2.rows[0].id,
            q3.rows[0].id,
            q4.rows[0].id,
            q5.rows[0].id,
          ]
        );

        const draftExam = await client.query(
          `INSERT INTO exam (institution_id, term_id, offering_id, name, category, scheme, mode, status, created_by)
           VALUES ($1, $2, $3, 'Unit 2 Practice Quiz & OBE Blueprint (Draft)', 'quiz', 'regular', 'online', 'draft', $4)
           RETURNING id`,
          [instId, termId, offeringId, userId]
        );
        const draftPaper = await client.query(
          `INSERT INTO exam_paper (institution_id, exam_id, offering_id, duration_min, max_marks, pass_marks)
           VALUES ($1, $2, $3, 45, 15.00, 6.00)
           RETURNING id`,
          [instId, draftExam.rows[0].id, offeringId]
        );
        const draftSetA = await client.query(
          `INSERT INTO paper_set (institution_id, paper_id, label) VALUES ($1, $2, 'A') RETURNING id`,
          [instId, draftPaper.rows[0].id]
        );
        await client.query(
          `INSERT INTO paper_question (institution_id, set_id, question_id, seq, marks)
           VALUES
             ($1, $2, $3, 1, 2.00),
             ($1, $2, $4, 2, 3.00),
             ($1, $2, $5, 3, 2.00)`,
          [instId, draftSetA.rows[0].id, q1.rows[0].id, q2.rows[0].id, q6.rows[0].id]
        );

        await client.query(
          `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by)
           VALUES
             ($1, 'question_bank', 'general_settings', '{"default_marks":"2.00","require_co_tag":false,"require_bloom_level":false,"default_image_width_px":360,"default_image_height_px":220,"difficulty_labels":{"1":"Easy","2":"Medium","3":"Hard"}}'::jsonb, $2),
             ($1, 'question_bank', 'portal_access', '{"login_banner_title":"Campus ERP Question Bank & Paper Setter Portal","login_instructions":"Sign in via your college domain URL using your institutional email or employee username.","paper_setter_notice":"Tag every question with Course, Unit, CO, PI, and Bloom Level before finalising paper sets.","support_email":"examcell@campus-erp.edu.in","support_phone":"+91-80-26540100","show_mobile_institution_code":true}'::jsonb, $2),
             ($1, 'question_bank', 'forgot_password_policy', '{"otp_expiry_minutes":15,"max_attempts":5,"channels":["email","sms"],"revoke_active_sessions_on_reset":true,"notify_admin_on_paper_setter_reset":true}'::jsonb, $2)
           ON CONFLICT (institution_id, module_code, key) DO NOTHING`,
          [instId, userId]
        );

        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES (
             $1, 'question_bank', 'question_paper', 'Official Examination Question Paper & OBE Blueprint',
             'A4', 'portrait',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{paper_title}}</h3><p style="font-size:12px;color:#5D676E;">{{paper_meta}}</p></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Question Bank | Printed {{printed_timestamp}}</footer>'
             ),
             '<div>{{blueprint_html}}<hr style="margin:12px 0;"/>{{questions_html}}</div>',
             ARRAY['institute_name','institute_code','paper_title','paper_meta','blueprint_html','questions_html','printed_timestamp'],
             true, true, $2
           )`,
          [instId, userId]
        );
      }

      // =======================================================================
      // Seed Online exams (Prompt 24 — module code: online_exam)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'online_exam', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'online_exam.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      if (facRoleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission
           WHERE code LIKE 'online_exam.%'
             AND code <> 'online_exam.settings.configure'
           ON CONFLICT DO NOTHING`,
          [facRoleId]
        );
      }

      for (const lr of learnerRolesRes.rows) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission
           WHERE code LIKE 'online_exam.%.view'
              OR code IN (
                'online_exam.exam_attempt.create',
                'online_exam.exam_attempt.update',
                'online_exam.question_score.create',
                'online_exam.proctor_event.create'
              )
           ON CONFLICT DO NOTHING`,
          [lr.id]
        );
      }

      if (seededFacUsers.rows.length > 0) {
        await client.query(
          `INSERT INTO user_module_access (institution_id, user_id, module_code, granted_by)
           VALUES ($1, $2, 'online_exam', $3)
           ON CONFLICT DO NOTHING`,
          [instId, seededFacUsers.rows[0].id, userId]
        );
      }

      for (const stuU of seededStudentUsers.rows) {
        await client.query(
          `INSERT INTO user_module_access (institution_id, user_id, module_code, granted_by)
           VALUES ($1, $2, 'online_exam', $3)
           ON CONFLICT DO NOTHING`,
          [instId, stuU.id, userId]
        );
      }

      const existingOeCheck = await client.query(
        `SELECT COUNT(*)::int AS cnt
         FROM exam
         WHERE institution_id = $1 AND name = 'Online Proctored Objective Quiz 1 — Heaps, Trees & Shortest Paths'`,
        [instId]
      );

      if (existingOeCheck.rows[0].cnt === 0) {
        // 1. Bloom's Level Master Selection in lookup_value (list_code = 'bloom_level')
        const bloomSeed = [
          { code: '1', label: 'L1: Remember', order: 1, verbs: 'Define, Recall, Identify, List' },
          { code: '2', label: 'L2: Understand', order: 2, verbs: 'Explain, Classify, Summarize, Compare' },
          { code: '3', label: 'L3: Apply', order: 3, verbs: 'Compute, Implement, Solve, Execute' },
          { code: '4', label: 'L4: Analyze', order: 4, verbs: 'Differentiate, Trace, Decompose, Contrast' },
          { code: '5', label: 'L5: Evaluate', order: 5, verbs: 'Critique, Justify, Verify, Assess' },
          { code: '6', label: 'L6: Create', order: 6, verbs: 'Design, Formulate, Synthesize, Construct' },
        ];
        for (const bl of bloomSeed) {
          await client.query(
            `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active, meta)
             VALUES ($1, 'bloom_level', $2, $3, $4, true, $5::jsonb)
             ON CONFLICT DO NOTHING`,
            [instId, bl.code, bl.label, bl.order, JSON.stringify({ level: bl.order, action_verbs: bl.verbs })]
          );
        }

        // 2. Fetch objective questions seeded for this course
        const objQs = await client.query(
          `SELECT id, qtype, default_marks
           FROM question
           WHERE institution_id = $1 AND course_id = $2
             AND qtype IN ('mcq_single', 'mcq_multi', 'true_false', 'one_word', 'numeric')
           ORDER BY id ASC`,
          [instId, courseId]
        );

        const qMcqSingle = objQs.rows.find((r: any) => r.qtype === 'mcq_single')?.id;
        const qMcqMulti = objQs.rows.find((r: any) => r.qtype === 'mcq_multi')?.id;
        const qTrueFalse = objQs.rows.find((r: any) => r.qtype === 'true_false')?.id;
        const qOneWord = objQs.rows.find((r: any) => r.qtype === 'one_word')?.id;
        const qNumeric = objQs.rows.find((r: any) => r.qtype === 'numeric')?.id;

        if (qMcqSingle && qMcqMulti && qTrueFalse && qOneWord && qNumeric) {
          const oeExam = await client.query(
            `INSERT INTO exam (
               institution_id, term_id, offering_id, name, category, scheme, mode, status,
               show_result_to_students, proctoring, requires_model_answer, created_by
             )
             VALUES (
               $1, $2, $3,
               'Online Proctored Objective Quiz 1 — Heaps, Trees & Shortest Paths',
               'quiz', 'regular', 'online', 'published',
               true, true, true, $4
             )
             RETURNING id`,
            [instId, termId, offeringId, userId]
          );
          const oeExamId = oeExam.rows[0].id;

          const oePaper = await client.query(
            `INSERT INTO exam_paper (
               institution_id, exam_id, offering_id, starts_at, duration_min, max_marks, pass_marks, settings
             )
             VALUES (
               $1, $2, $3, now() - interval '2 days', 30, 10.00, 4.00,
               '{"shuffle_questions":true,"shuffle_answers":true,"block_mobile":false,"instructions":"Attempt all 5 objective questions. Objective answers are auto-scored on submit; proctoring events are logged for review without auto-failing.","proctoring_config":{"warn_on_tab_switch":true,"warn_on_fullscreen_exit":true,"warn_on_copy_paste":true,"snapshot_interval_sec":120}}'::jsonb
             )
             RETURNING id`,
            [instId, oeExamId, offeringId]
          );
          const oePaperId = oePaper.rows[0].id;

          const oeSetA = await client.query(
            `INSERT INTO paper_set (institution_id, paper_id, label) VALUES ($1, $2, 'A') RETURNING id`,
            [instId, oePaperId]
          );
          const oeSetB = await client.query(
            `INSERT INTO paper_set (institution_id, paper_id, label) VALUES ($1, $2, 'B') RETURNING id`,
            [instId, oePaperId]
          );

          await client.query(
            `INSERT INTO paper_question (institution_id, set_id, question_id, seq, marks)
             VALUES
               ($1, $2, $4, 1, 2.00),
               ($1, $2, $5, 2, 3.00),
               ($1, $2, $6, 3, 1.00),
               ($1, $2, $7, 4, 2.00),
               ($1, $2, $8, 5, 2.00),
               ($1, $3, $6, 1, 1.00),
               ($1, $3, $7, 2, 2.00),
               ($1, $3, $4, 3, 2.00),
               ($1, $3, $8, 4, 2.00),
               ($1, $3, $5, 5, 3.00)`,
            [instId, oeSetA.rows[0].id, oeSetB.rows[0].id, qMcqSingle, qMcqMulti, qTrueFalse, qOneWord, qNumeric]
          );

          // Assign online exam to active section
          const oeSecRes = await client.query(
            `SELECT id FROM section WHERE institution_id = $1 AND term_id = $2 ORDER BY id ASC LIMIT 1`,
            [instId, termId]
          );
          const oeSecId = oeSecRes.rows[0]?.id || null;
          if (oeSecId) {
            await client.query(
              `INSERT INTO exam_assignment (institution_id, exam_id, section_id, opens_at, closes_at)
               VALUES ($1, $2, $3, now() - interval '2 days', now() + interval '14 days')`,
              [instId, oeExamId, oeSecId]
            );
          }

          // Ensure ERP ID and PRN are populated on active demo students for Assigned Exam Dashboard visibility
          const oeStudentsRes = await client.query(
            `SELECT id, admission_no FROM student WHERE institution_id = $1 AND status = 'active' ORDER BY id ASC LIMIT 6`,
            [instId]
          );
          for (let idx = 0; idx < oeStudentsRes.rows.length; idx++) {
            const stRow = oeStudentsRes.rows[idx];
            await client.query(
              `UPDATE student
               SET erp_id = COALESCE(erp_id, $1),
                   prn = COALESCE(prn, $2)
               WHERE id = $3`,
              [
                `ERP-${c.deptCode}-${String(idx + 1).padStart(3, '0')}`,
                `PRN2026${c.deptCode}${String(idx + 1).padStart(4, '0')}`,
                stRow.id,
              ]
            );
          }

          // Learner Level Rule for Advanced / Slow Learner Performance Analysis & Remedial Learning
          await client.query(
            `INSERT INTO learner_level_rule (institution_id, module_code, offering_id, levels, remedial_assignment)
             VALUES (
               $1, 'online_exam', $2,
               '[{"name":"slow","label":"Slow Learner","min_pct":0,"max_pct":40},{"name":"average","label":"Average Learner","min_pct":40.01,"max_pct":74.99},{"name":"advanced","label":"Advanced Learner","min_pct":75,"max_pct":100}]'::jsonb,
               true
             )`,
            [instId, offeringId]
          );

          // Seed 3 graded attempts (Advanced 10.00/10, Average 6.00/10, Slow 3.00/10) + proctoring events on Advanced student
          // Note: keep index 0 unsubmitted if there are >= 4 students so student1 login can also test Solve Exam directly, or seed attempts on indices 1, 2, 3!
          const stuList = oeStudentsRes.rows;
          const advStu = stuList[1] || stuList[0];
          const avgStu = stuList[2];
          const slowStu = stuList[3];

          if (advStu) {
            const attAdv = await client.query(
              `INSERT INTO exam_attempt (
                 institution_id, paper_id, set_id, student_id, status, started_at, submitted_at, client_info, total_marks
               )
               VALUES (
                 $1, $2, $3, $4, 'graded',
                 now() - interval '1 day', now() - interval '23 hours 40 minutes',
                 '{"surface":"student_web","browser":"Chrome 131"}'::jsonb, 10.00
               )
               RETURNING id`,
              [instId, oePaperId, oeSetA.rows[0].id, advStu.id]
            );
            await client.query(
              `INSERT INTO question_score (institution_id, attempt_id, question_id, response, marks)
               VALUES
                 ($1, $2, $3, '{"answer":"A"}'::jsonb, 2.00),
                 ($1, $2, $4, '{"answer":["A","B"]}'::jsonb, 3.00),
                 ($1, $2, $5, '{"answer":true}'::jsonb, 1.00),
                 ($1, $2, $6, '{"answer":"Bellman-Ford"}'::jsonb, 2.00),
                 ($1, $2, $7, '{"answer":27}'::jsonb, 2.00)`,
              [instId, attAdv.rows[0].id, qMcqSingle, qMcqMulti, qTrueFalse, qOneWord, qNumeric]
            );

            const snapFile = await client.query(
              `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
               VALUES ($1, $2, 'proctor_snapshot_verified.jpg', 'image/jpeg', 31200, $3)
               RETURNING id`,
              [instId, `tenants/${instId}/online_exam/proctor_snapshot_verified.jpg`, userId]
            );
            await client.query(
              `INSERT INTO proctor_event (institution_id, attempt_id, kind, snapshot_file_id, at)
               VALUES
                 ($1, $2, 'snapshot', $3, now() - interval '23 hours 50 minutes'),
                 ($1, $2, 'tab_switch', NULL, now() - interval '23 hours 45 minutes')`,
              [instId, attAdv.rows[0].id, snapFile.rows[0].id]
            );
          }

          if (avgStu) {
            const attAvg = await client.query(
              `INSERT INTO exam_attempt (
                 institution_id, paper_id, set_id, student_id, status, started_at, submitted_at, client_info, total_marks
               )
               VALUES (
                 $1, $2, $3, $4, 'graded',
                 now() - interval '20 hours', now() - interval '19 hours 35 minutes',
                 '{"surface":"student_web"}'::jsonb, 6.00
               )
               RETURNING id`,
              [instId, oePaperId, oeSetA.rows[0].id, avgStu.id]
            );
            await client.query(
              `INSERT INTO question_score (institution_id, attempt_id, question_id, response, marks)
               VALUES
                 ($1, $2, $3, '{"answer":"A"}'::jsonb, 2.00),
                 ($1, $2, $4, '{"answer":["A"]}'::jsonb, 0.00),
                 ($1, $2, $5, '{"answer":true}'::jsonb, 1.00),
                 ($1, $2, $6, '{"answer":"Dijkstra"}'::jsonb, 0.00),
                 ($1, $2, $7, '{"answer":27}'::jsonb, 2.00)`,
              [instId, attAvg.rows[0].id, qMcqSingle, qMcqMulti, qTrueFalse, qOneWord, qNumeric]
            );
            await client.query(`UPDATE exam_attempt SET total_marks = 5.00 WHERE id = $1`, [attAvg.rows[0].id]);
          }

          if (slowStu) {
            const attSlow = await client.query(
              `INSERT INTO exam_attempt (
                 institution_id, paper_id, set_id, student_id, status, started_at, submitted_at, client_info, total_marks
               )
               VALUES (
                 $1, $2, $3, $4, 'graded',
                 now() - interval '18 hours', now() - interval '17 hours 40 minutes',
                 '{"surface":"student_app"}'::jsonb, 3.00
               )
               RETURNING id`,
              [instId, oePaperId, oeSetA.rows[0].id, slowStu.id]
            );
            await client.query(
              `INSERT INTO question_score (institution_id, attempt_id, question_id, response, marks)
               VALUES
                 ($1, $2, $3, '{"answer":"A"}'::jsonb, 2.00),
                 ($1, $2, $4, '{"answer":["C"]}'::jsonb, 0.00),
                 ($1, $2, $5, '{"answer":true}'::jsonb, 1.00),
                 ($1, $2, $6, '{"answer":"Prim"}'::jsonb, 0.00),
                 ($1, $2, $7, '{"answer":18}'::jsonb, 0.00)`,
              [instId, attSlow.rows[0].id, qMcqSingle, qMcqMulti, qTrueFalse, qOneWord, qNumeric]
            );

            // Seed Remedial Online Assignment Exam assigned specifically to the Slow Learner!
            const remExam = await client.query(
              `INSERT INTO exam (
                 institution_id, term_id, offering_id, name, category, scheme, mode, status,
                 show_result_to_students, proctoring, requires_model_answer, created_by
               )
               VALUES (
                 $1, $2, $3,
                 'Remedial Online Assignment — Foundation Recovery on Trees & Shortest Paths',
                 'assignment', 'regular', 'online', 'published',
                 true, false, true, $4
               )
               RETURNING id`,
              [instId, termId, offeringId, userId]
            );
            const remPaper = await client.query(
              `INSERT INTO exam_paper (institution_id, exam_id, offering_id, starts_at, duration_min, max_marks, pass_marks, settings)
               VALUES ($1, $2, $3, now() - interval '12 hours', 25, 6.00, 3.00, '{"shuffle_questions":false,"shuffle_answers":true}'::jsonb)
               RETURNING id`,
              [instId, remExam.rows[0].id, offeringId]
            );
            const remSet = await client.query(
              `INSERT INTO paper_set (institution_id, paper_id, label) VALUES ($1, $2, 'A') RETURNING id`,
              [instId, remPaper.rows[0].id]
            );
            await client.query(
              `INSERT INTO paper_question (institution_id, set_id, question_id, seq, marks)
               VALUES
                 ($1, $2, $3, 1, 2.00),
                 ($1, $2, $4, 2, 2.00),
                 ($1, $2, $5, 3, 2.00)`,
              [instId, remSet.rows[0].id, qMcqSingle, qOneWord, qNumeric]
            );
            await client.query(
              `INSERT INTO exam_assignment (institution_id, exam_id, student_id, opens_at, closes_at)
               VALUES ($1, $2, $3, now() - interval '12 hours', now() + interval '14 days')`,
              [instId, remExam.rows[0].id, slowStu.id]
            );
          }
        }

        await client.query(
          `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by)
           VALUES (
             $1, 'online_exam', 'general_settings',
             '{"default_duration_min":45,"default_pass_percentage":"40.00","default_proctoring":true,"default_show_result_to_students":true,"default_shuffle_questions":true,"default_shuffle_answers":true,"snapshot_interval_sec":120}'::jsonb,
             $2
           )
           ON CONFLICT (institution_id, module_code, key) DO NOTHING`,
          [instId, userId]
        );

        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES (
             $1, 'online_exam', 'question_paper', 'Official Online Exam Question Paper & Result Analysis Dossier',
             'A4', 'portrait',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3><p style="font-size:12px;color:#5D676E;">{{report_meta}}</p></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Online Exams | Printed {{printed_timestamp}}</footer>'
             ),
             '<div>{{summary_html}}<hr style="margin:12px 0;"/>{{content_html}}</div>',
             ARRAY['institute_name','institute_code','report_title','report_meta','summary_html','content_html','printed_timestamp'],
             true, true, $2
           )`,
          [instId, userId]
        );
      }

      // =======================================================================
      // Seed Assignments & Internal Tests (Prompt 25 — module code: assignments)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'assignments', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'assignments.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      if (facRoleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission
           WHERE code LIKE 'assignments.%'
             AND code <> 'assignments.settings.configure'
           ON CONFLICT DO NOTHING`,
          [facRoleId]
        );
      }

      for (const lr of learnerRolesRes.rows) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission
           WHERE code LIKE 'assignments.%.view'
              OR code = 'assignments.assignment_submission.create'
           ON CONFLICT DO NOTHING`,
          [lr.id]
        );
      }

      if (seededFacUsers.rows.length > 0) {
        await client.query(
          `INSERT INTO user_module_access (institution_id, user_id, module_code, granted_by)
           VALUES ($1, $2, 'assignments', $3)
           ON CONFLICT DO NOTHING`,
          [instId, seededFacUsers.rows[0].id, userId]
        );
      }

      for (const stuU of seededStudentUsers.rows) {
        await client.query(
          `INSERT INTO user_module_access (institution_id, user_id, module_code, granted_by)
           VALUES ($1, $2, 'assignments', $3)
           ON CONFLICT DO NOTHING`,
          [instId, stuU.id, userId]
        );
      }

      const existingAsgnSeed = await client.query(
        `SELECT COUNT(*)::int AS cnt
         FROM assignment
         WHERE institution_id = $1
           AND title = 'Assignment 1 (Type A) — Balanced Search Trees & AVL Rotations Report'`,
        [instId]
      );

      if (existingAsgnSeed.rows[0].cnt === 0) {
        const facEmpId = allEmpRes.rows[0]?.id || null;
        const asgnStuRes = await client.query(
          `SELECT id FROM student WHERE institution_id = $1 AND status = 'active' ORDER BY id ASC LIMIT 5`,
          [instId]
        );
        const asgnStudents = asgnStuRes.rows;

        // 1. Enhanced 5-Level Learner Status Configuration (learner_level_rule)
        await client.query(
          `INSERT INTO learner_level_rule (institution_id, module_code, offering_id, levels, remedial_assignment)
           VALUES (
             $1, 'assignments', $2,
             '[
               {"name":"slow","label":"Slow Learner","min_pct":0,"max_pct":39.99,"grade":"D","needs_remedial":true},
               {"name":"developing","label":"Developing Learner","min_pct":40,"max_pct":59.99,"grade":"C","needs_remedial":false},
               {"name":"proficient","label":"Proficient Learner","min_pct":60,"max_pct":74.99,"grade":"B","needs_remedial":false},
               {"name":"advanced","label":"Advanced Learner","min_pct":75,"max_pct":89.99,"grade":"A","needs_remedial":false},
               {"name":"exemplary","label":"Exemplary / Honours Learner","min_pct":90,"max_pct":100,"grade":"O","needs_remedial":false}
             ]'::jsonb,
             true
           )`,
          [instId, offeringId]
        );

        // 2. Type A Assignment (File Upload) + Sub-Assignment Set
        const briefFile = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'unit1_avl_rotations_problem_brief.pdf', 'application/pdf', 68400, $3)
           RETURNING id`,
          [instId, `tenants/${instId}/assignments/unit1_avl_rotations_problem_brief.pdf`, userId]
        );

        const typeA = await client.query(
          `INSERT INTO assignment (
             institution_id, offering_id, assignment_type, title, instructions,
             file_id, max_marks, due_at, is_remedial, grading_closed, status, created_by
           )
           VALUES (
             $1, $2, 'A',
             'Assignment 1 (Type A) — Balanced Search Trees & AVL Rotations Report',
             'Download the problem brief PDF, trace LL/RR/LR/RL rotations with height balance factors, and upload your signed report.',
             $3, 20.00, now() + interval '12 days', false, false, 'assigned', $4
           )
           RETURNING id`,
          [instId, offeringId, briefFile.rows[0].id, facEmpId]
        );
        const typeAId = typeA.rows[0].id;

        const subSetB = await client.query(
          `INSERT INTO assignment (
             institution_id, offering_id, parent_id, assignment_type, title, instructions,
             file_id, max_marks, due_at, is_remedial, grading_closed, status, created_by
           )
           VALUES (
             $1, $2, $3, 'A',
             'Set B (Sub-Assignment) — Guided AVL Rotation Remedial Worksheet',
             'Step-by-step guided trace for learners building confidence on tree rotations.',
             $4, 10.00, now() + interval '15 days', true, false, 'assigned', $5
           )
           RETURNING id`,
          [instId, offeringId, typeAId, briefFile.rows[0].id, facEmpId]
        );

        if (asgnStudents[0]) {
          const stu0File = await client.query(
            `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
             VALUES ($1, $2, 'student1_avl_draft_v1.pdf', 'application/pdf', 49200, $3)
             RETURNING id`,
            [instId, `tenants/${instId}/assignments/student1_avl_draft_v1.pdf`, userId]
          );
          await client.query(
            `INSERT INTO assignment_submission (
               institution_id, assignment_id, student_id, file_ids, submitted_at, status, feedback
             )
             VALUES (
               $1, $2, $3, ARRAY[$4]::bigint[], now() - interval '2 days', 'change_requested',
               'Please re-upload page 2 with explicit balance factor annotations (+1, 0, -1) on every LR double-rotation node.'
             )`,
            [instId, typeAId, asgnStudents[0].id, stu0File.rows[0].id]
          );
        }

        if (asgnStudents[1]) {
          const stu1File = await client.query(
            `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
             VALUES ($1, $2, 'student2_avl_complete_report.pdf', 'application/pdf', 74100, $3)
             RETURNING id`,
            [instId, `tenants/${instId}/assignments/student2_avl_complete_report.pdf`, userId]
          );
          await client.query(
            `INSERT INTO assignment_submission (
               institution_id, assignment_id, student_id, file_ids, submitted_at, status,
               marks, grade, learner_level, feedback, graded_by, graded_at
             )
             VALUES (
               $1, $2, $3, ARRAY[$4]::bigint[], now() - interval '3 days', 'graded',
               18.50, 'O', 'Exemplary / Honours Learner',
               'Outstanding amortized complexity proof and crisp rotation trace diagrams.',
               $5, now() - interval '1 day'
             )`,
            [instId, typeAId, asgnStudents[1].id, stu1File.rows[0].id, facEmpId]
          );

          await client.query(
            `INSERT INTO assignment_submission (
               institution_id, assignment_id, student_id, status, marks, grade, learner_level, graded_by, graded_at
             )
             VALUES ($1, $2, $3, 'graded', 8.50, 'A', 'Advanced Learner', $4, now() - interval '1 day')`,
            [instId, subSetB.rows[0].id, asgnStudents[1].id, facEmpId]
          );
        }

        if (asgnStudents[2]) {
          const stu2File = await client.query(
            `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
             VALUES ($1, $2, 'student3_avl_report.pdf', 'application/pdf', 53800, $3)
             RETURNING id`,
            [instId, `tenants/${instId}/assignments/student3_avl_report.pdf`, userId]
          );
          await client.query(
            `INSERT INTO assignment_submission (
               institution_id, assignment_id, student_id, file_ids, submitted_at, status
             )
             VALUES ($1, $2, $3, ARRAY[$4]::bigint[], now() - interval '6 hours', 'submitted')`,
            [instId, typeAId, asgnStudents[2].id, stu2File.rows[0].id]
          );
        }

        // 3. Type B Assignment (Descriptive Questions)
        const typeB = await client.query(
          `INSERT INTO assignment (
             institution_id, offering_id, assignment_type, title, instructions,
             max_marks, due_at, is_remedial, grading_closed, status, created_by
           )
           VALUES (
             $1, $2, 'B',
             'Internal Test 1 (Type B) — Asymptotic & Recurrence Derivations',
             'Write complete step-by-step mathematical derivations for both descriptive questions.',
             15.00, now() + interval '10 days', false, false, 'assigned', $3
           )
           RETURNING id`,
          [instId, offeringId, facEmpId]
        );
        const typeBId = typeB.rows[0].id;

        const descQ1 = await client.query(
          `INSERT INTO question (institution_id, course_id, bloom_level, qtype, body, answer_key, default_marks, created_by, is_active)
           VALUES (
             $1, $2, 4, 'descriptive',
             'Derive the tight asymptotic bound of T(n) = 2T(n/2) + n log n using the recursion-tree method.',
             '{"rubric":"Depth log n, level cost n(log n - i), sum Theta(n log^2 n)"}'::jsonb,
             7.50, $3, true
           ) RETURNING id`,
          [instId, courseId, facEmpId]
        );
        const descQ2 = await client.query(
          `INSERT INTO question (institution_id, course_id, bloom_level, qtype, body, answer_key, default_marks, created_by, is_active)
           VALUES (
             $1, $2, 5, 'descriptive',
             'Prove why bottom-up Floyd heap construction runs in O(n) worst-case time rather than O(n log n).',
             '{"rubric":"Nodes at height h <= ceil(n/2^{h+1}), sum h/2^h converges to 2"}'::jsonb,
             7.50, $3, true
           ) RETURNING id`,
          [instId, courseId, facEmpId]
        );

        await client.query(
          `INSERT INTO assignment_question (institution_id, assignment_id, question_id, seq, marks)
           VALUES
             ($1, $2, $3, 1, 7.50),
             ($1, $2, $4, 2, 7.50)`,
          [instId, typeBId, descQ1.rows[0].id, descQ2.rows[0].id]
        );

        if (asgnStudents[0]) {
          await client.query(
            `INSERT INTO assignment_submission (
               institution_id, assignment_id, student_id, answers, submitted_at, status,
               marks, grade, learner_level, feedback, graded_by, graded_at
             )
             VALUES (
               $1, $2, $3, $4::jsonb, now() - interval '2 days', 'graded',
               13.00, 'A', 'Advanced Learner',
               'Strong recursion-tree summation; state base case T(1)=O(1) explicitly in Q1.',
               $5, now() - interval '1 day'
             )`,
            [
              instId,
              typeBId,
              asgnStudents[0].id,
              JSON.stringify({
                [descQ1.rows[0].id]: 'Summing level costs across log2(n) levels yields Theta(n log^2 n).',
                [descQ2.rows[0].id]: 'Bounding nodes at height h and summing h/2^h yields O(n).',
              }),
              facEmpId,
            ]
          );
        }

        // 4. Type C Assignment (Objective Internal Test)
        const typeC = await client.query(
          `INSERT INTO assignment (
             institution_id, offering_id, assignment_type, title, instructions,
             max_marks, due_at, is_remedial, grading_closed, status, created_by
           )
           VALUES (
             $1, $2, 'C',
             'Internal Objective Quiz (Type C) — Heap & Graph Complexity',
             'Answer all objective items. Faculty grading supports auto-scoring and Save & Previous / Save & Next navigation.',
             10.00, now() + interval '14 days', false, false, 'assigned', $3
           )
           RETURNING id`,
          [instId, offeringId, facEmpId]
        );
        const typeCId = typeC.rows[0].id;

        const objForC = await client.query(
          `SELECT id, qtype
           FROM question
           WHERE institution_id = $1 AND course_id = $2
             AND qtype IN ('mcq_single', 'true_false', 'one_word', 'numeric')
           ORDER BY id ASC
           LIMIT 4`,
          [instId, courseId]
        );

        for (let qi = 0; qi < objForC.rows.length; qi++) {
          await client.query(
            `INSERT INTO assignment_question (institution_id, assignment_id, question_id, seq, marks)
             VALUES ($1, $2, $3, $4, 2.50)`,
            [instId, typeCId, objForC.rows[0 + qi].id, qi + 1]
          );
        }

        if (asgnStudents[0]) {
          await client.query(
            `INSERT INTO assignment_submission (institution_id, assignment_id, student_id, status)
             VALUES ($1, $2, $3, 'assigned')`,
            [instId, typeCId, asgnStudents[0].id]
          );
        }

        const cAnsMap: Record<string, any> = {};
        for (const qRow of objForC.rows) {
          cAnsMap[String(qRow.id)] =
            qRow.qtype === 'mcq_single'
              ? 'A'
              : qRow.qtype === 'true_false'
              ? 'true'
              : qRow.qtype === 'one_word'
              ? 'Bellman-Ford'
              : '27';
        }

        if (asgnStudents[1]) {
          await client.query(
            `INSERT INTO assignment_submission (
               institution_id, assignment_id, student_id, answers, submitted_at, status
             )
             VALUES ($1, $2, $3, $4::jsonb, now() - interval '5 hours', 'submitted')`,
            [instId, typeCId, asgnStudents[1].id, JSON.stringify(cAnsMap)]
          );
        }
        if (asgnStudents[2]) {
          await client.query(
            `INSERT INTO assignment_submission (
               institution_id, assignment_id, student_id, answers, submitted_at, status
             )
             VALUES ($1, $2, $3, $4::jsonb, now() - interval '4 hours', 'submitted')`,
            [instId, typeCId, asgnStudents[2].id, JSON.stringify(cAnsMap)]
          );
        }

        await client.query(
          `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by)
           VALUES (
             $1, 'assignments', 'general_settings',
             '{"default_max_marks":"20.00","show_remarks_on_mobile_app":true,"auto_score_type_c_on_submit":true,"enable_course_file_admin_view":true}'::jsonb,
             $2
           )
           ON CONFLICT (institution_id, module_code, key) DO NOTHING`,
          [instId, userId]
        );

        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES (
             $1, 'assignments', 'question_paper', 'Official Assignment & Internal Test Assessment Dossier',
             'A4', 'portrait',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3><p style="font-size:12px;color:#5D676E;">{{report_meta}}</p></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Assignments &amp; Internal Tests | Printed {{printed_timestamp}}</footer>'
             ),
             '<div>{{summary_html}}<hr style="margin:12px 0;"/>{{content_html}}</div>',
             ARRAY['institute_name','institute_code','report_title','report_meta','summary_html','content_html','printed_timestamp'],
             true, true, $2
           )`,
          [instId, userId]
        );
      }

      // =======================================================================
      // Seed Result Analysis (Prompt 26 — module code: result_analysis)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'result_analysis', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'result_analysis.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      if (facRoleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission
           WHERE code LIKE 'result_analysis.%'
             AND code NOT IN ('result_analysis.settings.configure', 'result_analysis.result_update_request.approve')
           ON CONFLICT DO NOTHING`,
          [facRoleId]
        );
      }

      for (const lr of learnerRolesRes.rows) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission
           WHERE code LIKE 'result_analysis.%.view'
           ON CONFLICT DO NOTHING`,
          [lr.id]
        );
      }

      if (seededFacUsers.rows.length > 0) {
        await client.query(
          `INSERT INTO user_module_access (institution_id, user_id, module_code, granted_by)
           VALUES ($1, $2, 'result_analysis', $3)
           ON CONFLICT DO NOTHING`,
          [instId, seededFacUsers.rows[0].id, userId]
        );
      }

      for (const stuU of seededStudentUsers.rows) {
        await client.query(
          `INSERT INTO user_module_access (institution_id, user_id, module_code, granted_by)
           VALUES ($1, $2, 'result_analysis', $3)
           ON CONFLICT DO NOTHING`,
          [instId, stuU.id, userId]
        );
      }

      const existingRaSeed = await client.query(
        `SELECT COUNT(*)::int AS cnt
         FROM exam_module_template
         WHERE institution_id = $1
           AND name = 'Standard Semester CIE Result Analysis Template'`,
        [instId]
      );

      if (existingRaSeed.rows[0].cnt === 0) {
        const facEmpId = allEmpRes.rows[0]?.id || null;
        const facUserId = seededFacUsers.rows[0]?.id || userId;
        const raStuRes = await client.query(
          `SELECT id FROM student WHERE institution_id = $1 AND status = 'active' ORDER BY id ASC LIMIT 5`,
          [instId]
        );
        const raStudents = raStuRes.rows;

        // 1. Column types in lookup_value (list_code = 'result_analysis_column_type')
        const colTypeSeeds = [
          { code: 'summation', label: 'Summation (Total)', order: 1 },
          { code: 'average', label: 'Average Score', order: 2 },
          { code: 'highest', label: 'Highest Score', order: 3 },
          { code: 'second_highest', label: 'Second Highest Score', order: 4 },
          { code: 'attendance', label: 'Attendance (%)', order: 5 },
          { code: 'score_out_of', label: 'Scaled Score Out Of', order: 6 },
        ];
        for (const ct of colTypeSeeds) {
          await client.query(
            `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active, meta)
             VALUES ($1, 'result_analysis_column_type', $2, $3, $4, true, $5::jsonb)
             ON CONFLICT DO NOTHING`,
            [instId, ct.code, ct.label, ct.order, JSON.stringify({ operation: ct.code })]
          );
        }

        // 2. Learner Level Rule for result_analysis
        await client.query(
          `INSERT INTO learner_level_rule (institution_id, module_code, offering_id, levels, remedial_assignment)
           VALUES (
             $1, 'result_analysis', $2,
             '[
               {"name":"slow","label":"Slow Learner","min_pct":0,"max_pct":39.99,"grade":"D"},
               {"name":"developing","label":"Developing Learner","min_pct":40,"max_pct":59.99,"grade":"C"},
               {"name":"proficient","label":"Proficient Learner","min_pct":60,"max_pct":74.99,"grade":"B"},
               {"name":"advanced","label":"Advanced Learner","min_pct":75,"max_pct":100,"grade":"A"}
             ]'::jsonb,
             true
           )`,
          [instId, offeringId]
        );

        // 3. Exam Module Template & User Assignment (Exam Monitoring)
        const tmplIns = await client.query(
          `INSERT INTO exam_module_template (institution_id, name, modules, is_active)
           VALUES (
             $1,
             'Standard Semester CIE Result Analysis Template',
             '[
               {"id":"ut1","name":"Internal Unit Test 1 (Theory)","max":20,"kind":"theory","is_active":true},
               {"id":"prac1","name":"Internal Practical Evaluation 1","max":10,"kind":"practical","is_active":true},
               {"id":"ut2","name":"Internal Unit Test 2 (Theory)","max":20,"kind":"theory","is_active":true}
             ]'::jsonb,
             true
           )
           RETURNING id`,
          [instId]
        );
        const raModTmplId = tmplIns.rows[0].id;

        await client.query(
          `INSERT INTO exam_module_template_user (institution_id, template_id, user_id)
           VALUES ($1, $2, $3)
           ON CONFLICT DO NOTHING`,
          [instId, raModTmplId, facUserId]
        );
        if (String(facUserId) !== String(userId)) {
          await client.query(
            `INSERT INTO exam_module_template_user (institution_id, template_id, user_id)
             VALUES ($1, $2, $3)
             ON CONFLICT DO NOTHING`,
            [instId, raModTmplId, userId]
          );
        }

        // 4. Fetch COs for courseId so questions have rich CO mappings for Question-wise Attainment
        const coRows = await client.query(
          `SELECT id, code FROM course_outcome WHERE institution_id = $1 AND course_id = $2 ORDER BY id ASC LIMIT 3`,
          [instId, courseId]
        );
        const co1Id = coRows.rows[0]?.id || null;
        const co2Id = coRows.rows[1]?.id || co1Id;

        const diagImg = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'dijkstra_weighted_digraph_fig1.png', 'image/png', 38200, $3)
           RETURNING id`,
          [instId, `tenants/${instId}/result_analysis/dijkstra_weighted_digraph_fig1.png`, userId]
        );
        const suppDoc = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'ut1_marking_scheme_and_rubric.pdf', 'application/pdf', 54100, $3)
           RETURNING id`,
          [instId, `tenants/${instId}/result_analysis/ut1_marking_scheme_and_rubric.pdf`, userId]
        );

        // Seed 5 distinct question types for Theory Internal Test 1
        const raQ1 = await client.query(
          `INSERT INTO question (institution_id, course_id, co_id, bloom_level, qtype, body, options, answer_key, default_marks, difficulty, created_by, is_active)
           VALUES ($1, $2, $3, 2, 'mcq_single',
             'Which data structure gives O(1) find-min and O(log n) extract-min in Dijkstra shortest path?',
             '[{"key":"A","text":"Binary Min-Heap"},{"key":"B","text":"Unsorted Linked List"},{"key":"C","text":"Stack"},{"key":"D","text":"Hash Table"}]'::jsonb,
             '{"answer":"A"}'::jsonb, 2.00, 2, $4, true)
           RETURNING id`,
          [instId, courseId, co1Id, facEmpId]
        );
        const raQ2 = await client.query(
          `INSERT INTO question (institution_id, course_id, co_id, bloom_level, qtype, body, options, answer_key, default_marks, difficulty, created_by, is_active)
           VALUES ($1, $2, $3, 3, 'mcq_multi',
             'Select all properties guaranteed by a valid Red-Black Tree:',
             '[{"key":"A","text":"Root is black"},{"key":"B","text":"No two consecutive red nodes"},{"key":"C","text":"Equal black-height on root-to-leaf paths"},{"key":"D","text":"Strict height difference <= 1"}]'::jsonb,
             '{"answer":["A","B","C"]}'::jsonb, 3.00, 3, $4, true)
           RETURNING id`,
          [instId, courseId, co1Id, facEmpId]
        );
        const raQ3 = await client.query(
          `INSERT INTO question (institution_id, course_id, co_id, bloom_level, qtype, body, answer_key, default_marks, difficulty, created_by, is_active)
           VALUES ($1, $2, $3, 1, 'true_false',
             'Bellman-Ford can detect negative-weight cycles reachable from the source vertex.',
             '{"answer":true}'::jsonb, 2.00, 1, $4, true)
           RETURNING id`,
          [instId, courseId, co2Id, facEmpId]
        );
        const raQ4 = await client.query(
          `INSERT INTO question (institution_id, course_id, co_id, bloom_level, qtype, body, answer_key, default_marks, difficulty, created_by, is_active)
           VALUES ($1, $2, $3, 2, 'one_word',
             'Name the greedy minimum spanning tree algorithm that sorts all edges by weight using Disjoint-Set Union.',
             '{"answer":"Kruskal"}'::jsonb, 3.00, 2, $4, true)
           RETURNING id`,
          [instId, courseId, co2Id, facEmpId]
        );
        const raQ5 = await client.query(
          `INSERT INTO question (institution_id, course_id, co_id, bloom_level, qtype, body, answer_key, default_marks, difficulty, created_by, image_file_id, image_px, is_active)
           VALUES ($1, $2, $3, 4, 'descriptive',
             'Trace single-source shortest path relaxations on the attached weighted digraph and prove optimal substructure.',
             '{"rubric":"Relaxation table (6M) + correctness proof (4M)"}'::jsonb, 10.00, 4, $4, $5, '{"width":360,"height":180}'::jsonb, true)
           RETURNING id`,
          [instId, courseId, co2Id, facEmpId, diagImg.rows[0].id]
        );

        // 5. Internal Exam 1 (Theory) + Paper + Set A + Paper Questions
        const raExam1 = await client.query(
          `INSERT INTO exam (
             institution_id, term_id, offering_id, name, category, scheme, mode, status,
             show_result_to_students, proctoring, requires_model_answer, created_by
           )
           VALUES (
             $1, $2, $3,
             'Internal Unit Test 1 (Theory) — Trees & Shortest Paths',
             'internal', 'regular', 'offline', 'published',
             true, false, true, $4
           )
           RETURNING id`,
          [instId, termId, offeringId, userId]
        );
        const raExam1Id = raExam1.rows[0].id;

        const raPaper1Settings = {
          subject_kind: 'theory',
          is_active: true,
          score_out_of: 20,
          show_marks_without_decimal: true,
          instructions: 'Attempt all questions. Section A carries 10 marks and Section B carries 10 marks.',
          header_config: {
            exam_subtitle: 'Continuous Internal Evaluation (CIE-1)',
            department_line: 'Department of Computer Science & Engineering',
            show_co_column: true,
            show_bloom_column: true,
          },
          sections: [
            { id: 'sec_a', seq: 1, title: 'Section A — Objective & Short Answer', instructions: 'Attempt all 4 items.' },
            { id: 'sec_b', seq: 2, title: 'Section B — Analytical Derivation', instructions: 'Show full relaxation table.' },
          ],
          question_meta: {
            [raQ1.rows[0].id]: { section_id: 'sec_a' },
            [raQ2.rows[0].id]: { section_id: 'sec_a' },
            [raQ3.rows[0].id]: { section_id: 'sec_a' },
            [raQ4.rows[0].id]: { section_id: 'sec_a' },
            [raQ5.rows[0].id]: { section_id: 'sec_b' },
          },
          attachments: [
            { file_id: String(suppDoc.rows[0].id), file_name: 'ut1_marking_scheme_and_rubric.pdf' },
          ],
        };

        const raPaper1 = await client.query(
          `INSERT INTO exam_paper (institution_id, exam_id, offering_id, starts_at, duration_min, max_marks, pass_marks, settings)
           VALUES ($1, $2, $3, now() - interval '7 days', 60, 20.00, 8.00, $4::jsonb)
           RETURNING id`,
          [instId, raExam1Id, offeringId, JSON.stringify(raPaper1Settings)]
        );
        const raPaper1Id = raPaper1.rows[0].id;

        const raSet1 = await client.query(
          `INSERT INTO paper_set (institution_id, paper_id, label) VALUES ($1, $2, 'A') RETURNING id`,
          [instId, raPaper1Id]
        );
        const raSet1Id = raSet1.rows[0].id;

        await client.query(
          `INSERT INTO paper_question (institution_id, set_id, question_id, seq, marks)
           VALUES
             ($1, $2, $3, 1, 2.00),
             ($1, $2, $4, 2, 3.00),
             ($1, $2, $5, 3, 2.00),
             ($1, $2, $6, 4, 3.00),
             ($1, $2, $7, 5, 10.00)`,
          [instId, raSet1Id, raQ1.rows[0].id, raQ2.rows[0].id, raQ3.rows[0].id, raQ4.rows[0].id, raQ5.rows[0].id]
        );

        // 6. Internal Exam 2 (Practical) + Paper + Set A + Paper Questions
        const pracQ1 = await client.query(
          `INSERT INTO question (institution_id, course_id, co_id, bloom_level, qtype, body, default_marks, difficulty, created_by, is_active)
           VALUES ($1, $2, $3, 3, 'descriptive', 'Implement AVL tree rotations in C++/Java and verify height invariants on 1000 keys.', 6.00, 3, $4, true)
           RETURNING id`,
          [instId, courseId, co1Id, facEmpId]
        );
        const pracQ2 = await client.query(
          `INSERT INTO question (institution_id, course_id, co_id, bloom_level, qtype, body, default_marks, difficulty, created_by, is_active)
           VALUES ($1, $2, $3, 4, 'descriptive', 'Oral Viva Voce on amortized heap and shortest-path complexity.', 4.00, 2, $4, true)
           RETURNING id`,
          [instId, courseId, co2Id, facEmpId]
        );

        const raExam2 = await client.query(
          `INSERT INTO exam (
             institution_id, term_id, offering_id, name, category, scheme, mode, status,
             show_result_to_students, proctoring, requires_model_answer, created_by
           )
           VALUES (
             $1, $2, $3,
             'Internal Practical Evaluation 1 — Algorithm Lab & Viva',
             'practical', 'regular', 'offline', 'published',
             true, false, false, $4
           )
           RETURNING id`,
          [instId, termId, offeringId, userId]
        );
        const raExam2Id = raExam2.rows[0].id;

        const raPaper2 = await client.query(
          `INSERT INTO exam_paper (institution_id, exam_id, offering_id, starts_at, duration_min, max_marks, pass_marks, settings)
           VALUES ($1, $2, $3, now() - interval '5 days', 90, 10.00, 4.00, '{"subject_kind":"practical","is_active":true,"score_out_of":10,"instructions":"Demonstrate working implementation and attend viva."}'::jsonb)
           RETURNING id`,
          [instId, raExam2Id, offeringId]
        );
        const raPaper2Id = raPaper2.rows[0].id;

        const raSet2 = await client.query(
          `INSERT INTO paper_set (institution_id, paper_id, label) VALUES ($1, $2, 'A') RETURNING id`,
          [instId, raPaper2Id]
        );
        await client.query(
          `INSERT INTO paper_question (institution_id, set_id, question_id, seq, marks)
           VALUES
             ($1, $2, $3, 1, 6.00),
             ($1, $2, $4, 2, 4.00)`,
          [instId, raSet2.rows[0].id, pracQ1.rows[0].id, pracQ2.rows[0].id]
        );

        // 7. Seed Student Attempts & Question-wise Scores (Top 3 Rank Holders + Slow Learner + Absent Student)
        const ut1Profiles = [
          { status: 'graded', qScores: [2.0, 3.0, 2.0, 3.0, 9.0], total: 19.0, prac: [6.0, 3.5], pracTotal: 9.5 },
          { status: 'graded', qScores: [2.0, 3.0, 2.0, 2.5, 8.0], total: 17.5, prac: [5.5, 3.5], pracTotal: 9.0 },
          { status: 'graded', qScores: [2.0, 2.0, 2.0, 2.0, 7.0], total: 15.0, prac: [5.0, 3.0], pracTotal: 8.0 },
          { status: 'graded', qScores: [1.0, 1.0, 1.0, 0.5, 3.0], total: 6.5, prac: [2.0, 1.5], pracTotal: 3.5 },
          { status: 'absent', qScores: [0, 0, 0, 0, 0], total: 0.0, prac: [4.5, 3.0], pracTotal: 7.5 },
        ];
        const ut1QIds = [raQ1.rows[0].id, raQ2.rows[0].id, raQ3.rows[0].id, raQ4.rows[0].id, raQ5.rows[0].id];

        for (let si = 0; si < raStudents.length; si++) {
          const prof = ut1Profiles[si] || ut1Profiles[2];
          const stuId = raStudents[si].id;

          const att1 = await client.query(
            `INSERT INTO exam_attempt (institution_id, paper_id, set_id, student_id, status, submitted_at, total_marks)
             VALUES ($1, $2, $3, $4, $5, now() - interval '6 days', $6)
             RETURNING id`,
            [instId, raPaper1Id, raSet1Id, stuId, prof.status, prof.status === 'absent' ? null : prof.total]
          );
          if (prof.status !== 'absent') {
            for (let qi = 0; qi < ut1QIds.length; qi++) {
              await client.query(
                `INSERT INTO question_score (institution_id, attempt_id, question_id, marks, graded_by)
                 VALUES ($1, $2, $3, $4, $5)`,
                [instId, att1.rows[0].id, ut1QIds[qi], prof.qScores[qi], facEmpId]
              );
            }
          }

          const att2 = await client.query(
            `INSERT INTO exam_attempt (institution_id, paper_id, set_id, student_id, status, submitted_at, total_marks)
             VALUES ($1, $2, $3, $4, 'graded', now() - interval '4 days', $5)
             RETURNING id`,
            [instId, raPaper2Id, raSet2.rows[0].id, stuId, prof.pracTotal]
          );
          await client.query(
            `INSERT INTO question_score (institution_id, attempt_id, question_id, marks, graded_by)
             VALUES
               ($1, $2, $3, $4, $6),
               ($1, $2, $5, $7, $6)`,
            [instId, att2.rows[0].id, pracQ1.rows[0].id, prof.prac[0], pracQ2.rows[0].id, facEmpId, prof.prac[1]]
          );
        }

        // 8. Seed Result Sheet + Pending Result Update Request + Attainment Results
        const rsColumns = {
          title: 'Semester CIE Consolidated Overview — Trees & Shortest Paths',
          exams: [
            { exam_id: String(raExam1Id), name: 'Internal Unit Test 1 (Theory)', max_marks: 20, considered: true },
            { exam_id: String(raExam2Id), name: 'Internal Practical Evaluation 1', max_marks: 10, considered: true },
          ],
          derived_columns: {
            summation: true,
            average: true,
            highest: true,
            second_highest: true,
            attendance: true,
            score_out_of: true,
          },
        };
        const rsWeightage = {
          enabled: true,
          weights: {
            [String(raExam1Id)]: 70,
            [String(raExam2Id)]: 30,
          },
        };

        const rsIns = await client.query(
          `INSERT INTO result_sheet (
             institution_id, offering_id, template_id, columns, round_off, score_out_of,
             custom_weightage, published_at, last_marks_update_at
           )
           VALUES ($1, $2, $3, $4::jsonb, 0, 25.00, $5::jsonb, now() - interval '2 days', now() - interval '2 days')
           RETURNING id`,
          [instId, offeringId, raModTmplId, JSON.stringify(rsColumns), JSON.stringify(rsWeightage)]
        );

        await client.query(
          `INSERT INTO result_update_request (institution_id, result_sheet_id, requested_by, reason, status)
           VALUES ($1, $2, $3, 'Requesting unpublish to incorporate approved medical re-test marks for absent student.', 'pending')`,
          [instId, rsIns.rows[0].id, facUserId]
        );

        if (co1Id) {
          await client.query(
            `INSERT INTO attainment_result (institution_id, offering_id, outcome_type, outcome_id, method, value, attainment_level, pct_students)
             VALUES
               ($1, $2, 'CO', $3, 'direct', 2.50, 3, 75.00),
               ($1, $2, 'CO', $3, 'final', 2.45, 3, 75.00)`,
            [instId, offeringId, co1Id]
          );
        }
        if (co2Id && String(co2Id) !== String(co1Id)) {
          await client.query(
            `INSERT INTO attainment_result (institution_id, offering_id, outcome_type, outcome_id, method, value, attainment_level, pct_students)
             VALUES
               ($1, $2, 'CO', $3, 'direct', 2.25, 2, 68.00),
               ($1, $2, 'CO', $3, 'final', 2.20, 2, 68.00)`,
            [instId, offeringId, co2Id]
          );
        }

        // 9. Document Templates & Module Settings for result_analysis
        await client.query(
          `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by)
           VALUES (
             $1, 'result_analysis', 'general_settings',
             '{"default_score_out_of":"25.00","default_round_off":0,"show_marks_without_decimal_in_qp":true,"co_target_threshold_pct":60,"direct_weight":0.8,"indirect_weight":0.2}'::jsonb,
             $2
           )
           ON CONFLICT (institution_id, module_code, key) DO NOTHING`,
          [instId, userId]
        );

        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES
             (
               $1, 'result_analysis', 'question_paper', 'Generalized Internal Exam Question Paper Template',
               'A4', 'portrait',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3><p style="font-size:12px;color:#5D676E;">{{report_meta}}</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Result Analysis — Question Paper | Printed {{printed_timestamp}}</footer>'
               ),
               '<div>{{summary_html}}<hr style="margin:12px 0;"/>{{content_html}}</div>',
               ARRAY['institute_name','institute_code','report_title','report_meta','summary_html','content_html','printed_timestamp'],
               true, true, $2
             ),
             (
               $1, 'result_analysis', 'result_report', 'Official Result Sheet, Mark Sheet & Attainment Report Template',
               'A4', 'landscape',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3><p style="font-size:12px;color:#5D676E;">{{report_meta}}</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Result Analysis | Printed {{printed_timestamp}}</footer>'
               ),
               '<div>{{summary_html}}<hr style="margin:12px 0;"/>{{content_html}}</div>',
               ARRAY['institute_name','institute_code','report_title','report_meta','summary_html','content_html','printed_timestamp'],
               false, true, $2
             )`,
          [instId, userId]
        );
      }

      // =======================================================================
      // Seed Rubrics and Projects (Prompt 27 — module code: rubrics)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'rubrics', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'rubrics.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      if (facRoleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission
           WHERE code LIKE 'rubrics.%'
             AND code NOT IN ('rubrics.settings.configure')
           ON CONFLICT DO NOTHING`,
          [facRoleId]
        );
      }

      for (const lr of learnerRolesRes.rows) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission
           WHERE code LIKE 'rubrics.%.view'
           ON CONFLICT DO NOTHING`,
          [lr.id]
        );
      }

      if (seededFacUsers.rows.length > 0) {
        await client.query(
          `INSERT INTO user_module_access (institution_id, user_id, module_code, granted_by)
           VALUES ($1, $2, 'rubrics', $3)
           ON CONFLICT DO NOTHING`,
          [instId, seededFacUsers.rows[0].id, userId]
        );
      }

      for (const stuU of seededStudentUsers.rows) {
        await client.query(
          `INSERT INTO user_module_access (institution_id, user_id, module_code, granted_by)
           VALUES ($1, $2, 'rubrics', $3)
           ON CONFLICT DO NOTHING`,
          [instId, stuU.id, userId]
        );
      }

      const existingRubricsSeed = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM rubric WHERE institution_id = $1 AND code = 'RUB-CAP-01'`,
        [instId]
      );

      if (existingRubricsSeed.rows[0].cnt === 0) {
        const facGuideId = allEmpRes.rows[0]?.id || null;
        const facAssessor2Id = allEmpRes.rows[1]?.id || facGuideId;
        const rubStuRes = await client.query(
          `SELECT id FROM student WHERE institution_id = $1 AND status = 'active' ORDER BY id ASC LIMIT 5`,
          [instId]
        );
        const rubStudents = rubStuRes.rows;

        // 1. New Project Type Options in shared lookup_value (list_code = 'project_type')
        const projectTypeOptions = [
          { code: 'capstone_major', label: 'Major / Capstone Project', order: 1, kind: 'project' },
          { code: 'mini_project', label: 'Mini Project', order: 2, kind: 'project' },
          { code: 'industry_sponsored', label: 'Industry-Sponsored Project', order: 3, kind: 'project' },
          { code: 'in_house_research', label: 'In-House Research & Publication Project', order: 4, kind: 'project' },
          { code: 'interdisciplinary', label: 'Interdisciplinary Innovation Project', order: 5, kind: 'project' },
          { code: 'product_prototype', label: 'Product Prototype & System Build', order: 6, kind: 'project' },
          { code: 'community_social', label: 'Community Engagement & Societal Project', order: 7, kind: 'project' },
          { code: 'technical_seminar', label: 'Technical Seminar & Literature Review', order: 8, kind: 'seminar' },
          { code: 'industrial_internship', label: 'Summer / Industrial Internship', order: 9, kind: 'internship' },
          { code: 'dissertation_thesis', label: 'Dissertation / Thesis', order: 10, kind: 'project' },
        ];

        const projectTypeIdByCode: Record<string, string> = {};
        for (const pt of projectTypeOptions) {
          const ptRes = await client.query(
            `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active, meta)
             VALUES ($1, 'project_type', $2, $3, $4, true, $5::jsonb)
             ON CONFLICT (institution_id, list_code, label, parent_id)
             DO UPDATE SET code = EXCLUDED.code, is_active = true
             RETURNING id`,
            [instId, pt.code, pt.label, pt.order, JSON.stringify({ default_kind: pt.kind })]
          );
          projectTypeIdByCode[pt.code] = String(ptRes.rows[0].id);
        }

        // 2. Fetch Performance Indicators from outcomes module for PI-linked Rubric Criteria
        const piRes = await client.query(
          `SELECT id, code, statement FROM performance_indicator WHERE institution_id = $1 ORDER BY id ASC LIMIT 3`,
          [instId]
        );
        const pi1 = piRes.rows[0] || null;
        const pi2 = piRes.rows[1] || pi1;

        // 3. Seed Rubric 1: Capstone Engineering Design & Implementation Rubric
        const rub1Res = await client.query(
          `INSERT INTO rubric (institution_id, code, title, applies_to)
           VALUES (
             $1,
             'RUB-CAP-01',
             'Capstone Project Architecture, Algorithmic Implementation & Experimental Verification Rubric (Continuous Review & Final Evaluation)',
             'project'
           )
           RETURNING id`,
          [instId]
        );
        const rub1Id = rub1Res.rows[0].id;

        await client.query(
          `INSERT INTO rubric_level (institution_id, rubric_id, name, score, seq)
           VALUES
             ($1, $2, 'Exemplary', 4.00, 1),
             ($1, $2, 'Proficient', 3.00, 2),
             ($1, $2, 'Developing', 2.00, 3),
             ($1, $2, 'Beginning', 1.00, 4)`,
          [instId, rub1Id]
        );

        const rub1Crit1 = await client.query(
          `INSERT INTO rubric_criterion (institution_id, rubric_id, pi_id, title, scale)
           VALUES (
             $1, $2, $3,
             'Problem Formulation, Domain Literature Synthesis & Performance Indicator Alignment',
             '[
               {"seq":1,"score":4,"label":"Exemplary","desc":"Formulates rigorous problem bounds grounded in peer-reviewed benchmarks, quantifiable constraints, and complete edge-case analysis."},
               {"seq":2,"score":3,"label":"Proficient","desc":"Clearly defines project scope, functional requirements, and literature comparison with minor assumptions."},
               {"seq":3,"score":2,"label":"Developing","desc":"Identifies basic problem statement with partial literature review and limited constraint analysis."},
               {"seq":4,"score":1,"label":"Beginning","desc":"Problem statement is vague or lacks technical feasibility and measurable engineering objectives."}
             ]'::jsonb
           )
           RETURNING id`,
          [instId, rub1Id, pi1 ? pi1.id : null]
        );

        const rub1Crit2 = await client.query(
          `INSERT INTO rubric_criterion (institution_id, rubric_id, pi_id, title, scale)
           VALUES (
             $1, $2, $3,
             'System Architecture, Modular Implementation & Automated Verification',
             '[
               {"seq":1,"score":4,"label":"Exemplary","desc":"Delivers clean modular architecture, reproducible test suite, stress benchmarks, and fault-tolerant error handling."},
               {"seq":2,"score":3,"label":"Proficient","desc":"Implements core modules cleanly with functional integration tests and documented deployment steps."},
               {"seq":3,"score":2,"label":"Developing","desc":"Partial prototype runs happy-path scenarios but exhibits coupling or missing validation."},
               {"seq":4,"score":1,"label":"Beginning","desc":"Incomplete or non-functional build without systematic verification."}
             ]'::jsonb
           )
           RETURNING id`,
          [instId, rub1Id, pi2 ? pi2.id : null]
        );

        const rub1Crit3 = await client.query(
          `INSERT INTO rubric_criterion (institution_id, rubric_id, pi_id, title, scale)
           VALUES (
             $1, $2, NULL,
             'Code Quality, Engineering Ethics, Version Control Hygiene & Technical Report (Custom Category)',
             '[
               {"seq":1,"score":4,"label":"Exemplary","desc":"Maintains atomic commit history, peer reviews, ethical dataset governance, and publication-grade documentation."},
               {"seq":2,"score":3,"label":"Proficient","desc":"Consistent code standards, clear README/report documentation, and proper citation of external libraries."},
               {"seq":3,"score":2,"label":"Developing","desc":"Irregular version control usage and basic report missing architectural diagrams."},
               {"seq":4,"score":1,"label":"Beginning","desc":"Minimal documentation and unorganized source repository."}
             ]'::jsonb
           )
           RETURNING id`,
          [instId, rub1Id]
        );

        // 4. Seed Rubric 2: Seminar Presentation & Viva Voce Rubric
        const rub2Res = await client.query(
          `INSERT INTO rubric (institution_id, code, title, applies_to)
           VALUES (
             $1,
             'RUB-SEM-02',
             'Technical Seminar, Demonstration & Oral Viva Defence Rubric',
             'seminar'
           )
           RETURNING id`,
          [instId]
        );
        const rub2Id = rub2Res.rows[0].id;

        await client.query(
          `INSERT INTO rubric_level (institution_id, rubric_id, name, score, seq)
           VALUES
             ($1, $2, 'Exemplary', 4.00, 1),
             ($1, $2, 'Proficient', 3.00, 2),
             ($1, $2, 'Developing', 2.00, 3),
             ($1, $2, 'Beginning', 1.00, 4)`,
          [instId, rub2Id]
        );

        const rub2Crit1 = await client.query(
          `INSERT INTO rubric_criterion (institution_id, rubric_id, pi_id, title, scale)
           VALUES (
             $1, $2, $3,
             'Technical Clarity, Visual Aids & Live Demonstration',
             '[
               {"seq":1,"score":4,"label":"Exemplary","desc":"Articulates complex trade-offs crisply within time limit with seamless live demonstration."},
               {"seq":2,"score":3,"label":"Proficient","desc":"Well-structured slides and working live walkthrough covering key design choices."},
               {"seq":3,"score":2,"label":"Developing","desc":"Reads slides verbatim or encounters avoidable issues during demonstration."},
               {"seq":4,"score":1,"label":"Beginning","desc":"Disorganized presentation lacking coherent technical narrative."}
             ]'::jsonb
           )
           RETURNING id`,
          [instId, rub2Id, pi1 ? pi1.id : null]
        );

        const rub2Crit2 = await client.query(
          `INSERT INTO rubric_criterion (institution_id, rubric_id, pi_id, title, scale)
           VALUES (
             $1, $2, NULL,
             'Oral Viva Voce Defence & Individual Contribution Accountability (Custom Category)',
             '[
               {"seq":1,"score":4,"label":"Exemplary","desc":"Answers deep analytical and what-if panel questions accurately with clear ownership of individual modules."},
               {"seq":2,"score":3,"label":"Proficient","desc":"Responds accurately to most technical questions regarding assigned components."},
               {"seq":3,"score":2,"label":"Developing","desc":"Answers surface-level questions but struggles to justify design trade-offs."},
               {"seq":4,"score":1,"label":"Beginning","desc":"Unable to explain core logic or individual contribution."}
             ]'::jsonb
           )
           RETURNING id`,
          [instId, rub2Id]
        );

        // 5. Seed Rubric 3: Industrial Internship Evaluation Rubric
        const rub3Res = await client.query(
          `INSERT INTO rubric (institution_id, code, title, applies_to)
           VALUES ($1, 'RUB-INT-03', 'Industrial Internship Workplace Performance & Mentor Feedback Rubric', 'internship')
           RETURNING id`,
          [instId]
        );
        const rub3Id = rub3Res.rows[0].id;

        await client.query(
          `INSERT INTO rubric_level (institution_id, rubric_id, name, score, seq)
           VALUES
             ($1, $2, 'Outstanding', 5.00, 1),
             ($1, $2, 'Satisfactory', 3.00, 2),
             ($1, $2, 'Needs Improvement', 1.00, 3)`,
          [instId, rub3Id]
        );

        const rub3Crit1 = await client.query(
          `INSERT INTO rubric_criterion (institution_id, rubric_id, pi_id, title, scale)
           VALUES (
             $1, $2, NULL,
             'Industry Deliverable Execution, Attendance & Professional Conduct',
             '[
               {"seq":1,"score":5,"label":"Outstanding","desc":"Exceeds industry mentor milestones, ships production-ready artifacts, and maintains 100% professional discipline."},
               {"seq":2,"score":3,"label":"Satisfactory","desc":"Completes assigned internship tasks on schedule with positive mentor feedback."},
               {"seq":3,"score":1,"label":"Needs Improvement","desc":"Incomplete internship deliverables or irregular attendance logs."}
             ]'::jsonb
           )
           RETURNING id`,
          [instId, rub3Id]
        );

        // 6. Seed Projects / Student Works (student_work) + Attendees (student_work_member) + Rubric Scores (rubric_score)
        const proj1Weightage = {
          rubrics: [
            { rubric_id: String(rub1Id), weight_pct: 70 },
            { rubric_id: String(rub2Id), weight_pct: 30 },
          ],
          notes: 'Weighted continuous evaluation (70% Capstone Build + 30% Viva Defence)',
        };

        const work1Res = await client.query(
          `INSERT INTO student_work (
             institution_id, kind, title, offering_id, guide_id, organisation,
             from_date, to_date, project_type_id, rubric_weightage
           )
           VALUES (
             $1, 'project',
             'Real-Time Multilingual Campus Grievance Triage & Knowledge Graph Analytics Engine',
             $2, $3, 'In-House Systems Lab',
             '2026-07-15', '2026-11-28', $4, $5::jsonb
           )
           RETURNING id`,
          [
            instId,
            offeringId,
            facGuideId,
            Number(projectTypeIdByCode.capstone_major),
            JSON.stringify(proj1Weightage),
          ]
        );
        const work1Id = work1Res.rows[0].id;

        const proj2Weightage = {
          rubrics: [{ rubric_id: String(rub3Id), weight_pct: 100 }],
          notes: '100% Industry Mentor & Faculty Panel Internship Rubric',
        };

        const work2Res = await client.query(
          `INSERT INTO student_work (
             institution_id, kind, title, offering_id, guide_id, organisation,
             from_date, to_date, project_type_id, rubric_weightage
           )
           VALUES (
             $1, 'internship',
             'Distributed Telemetry Pipeline Optimization & Cloud Cost Attribution',
             $2, $3, 'BharatCloud Infrastructure Pvt. Ltd., Bengaluru',
             '2026-06-01', '2026-08-15', $4, $5::jsonb
           )
           RETURNING id`,
          [
            instId,
            offeringId,
            facAssessor2Id,
            Number(projectTypeIdByCode.industrial_internship),
            JSON.stringify(proj2Weightage),
          ]
        );
        const work2Id = work2Res.rows[0].id;

        // Enroll first 3 students in Project 1 and evaluate 2 of them (1 pending to demonstrate partial evaluation!)
        const team1Students = rubStudents.slice(0, 3);
        for (const st of team1Students) {
          await client.query(
            `INSERT INTO student_work_member (institution_id, work_id, student_id)
             VALUES ($1, $2, $3)
             ON CONFLICT DO NOTHING`,
            [instId, work1Id, st.id]
          );
        }

        if (team1Students[0]) {
          await client.query(
            `INSERT INTO rubric_score (institution_id, work_id, student_id, criterion_id, score, assessor_id)
             VALUES
               ($1, $2, $3, $4, 4, $9),
               ($1, $2, $3, $5, 4, $9),
               ($1, $2, $3, $6, 3, $9),
               ($1, $2, $3, $7, 4, $9),
               ($1, $2, $3, $8, 4, $9)`,
            [
              instId,
              work1Id,
              team1Students[0].id,
              rub1Crit1.rows[0].id,
              rub1Crit2.rows[0].id,
              rub1Crit3.rows[0].id,
              rub2Crit1.rows[0].id,
              rub2Crit2.rows[0].id,
              facGuideId,
            ]
          );
        }

        if (team1Students[1]) {
          await client.query(
            `INSERT INTO rubric_score (institution_id, work_id, student_id, criterion_id, score, assessor_id)
             VALUES
               ($1, $2, $3, $4, 3, $9),
               ($1, $2, $3, $5, 3, $9),
               ($1, $2, $3, $6, 3, $9),
               ($1, $2, $3, $7, 3, $9),
               ($1, $2, $3, $8, 4, $9)`,
            [
              instId,
              work1Id,
              team1Students[1].id,
              rub1Crit1.rows[0].id,
              rub1Crit2.rows[0].id,
              rub1Crit3.rows[0].id,
              rub2Crit1.rows[0].id,
              rub2Crit2.rows[0].id,
              facGuideId,
            ]
          );
        }

        // Enroll students 3 & 4 in Internship Work 2 and evaluate student 3
        const team2Students = rubStudents.slice(3, 5);
        for (const st of team2Students) {
          await client.query(
            `INSERT INTO student_work_member (institution_id, work_id, student_id)
             VALUES ($1, $2, $3)
             ON CONFLICT DO NOTHING`,
            [instId, work2Id, st.id]
          );
        }
        if (team2Students[0]) {
          await client.query(
            `INSERT INTO rubric_score (institution_id, work_id, student_id, criterion_id, score, assessor_id)
             VALUES ($1, $2, $3, $4, 5, $5)`,
            [instId, work2Id, team2Students[0].id, rub3Crit1.rows[0].id, facAssessor2Id]
          );
        }

        // 7. Module Settings & Editable Document Templates for Rubrics
        await client.query(
          `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by)
           VALUES (
             $1, 'rubrics', 'general_settings',
             '{"max_rubric_title_chars":500,"enforce_weightage_100_pct":true,"default_scale_levels":4,"full_content_print_no_truncate":true}'::jsonb,
             $2
           )
           ON CONFLICT (institution_id, module_code, key) DO NOTHING`,
          [instId, userId]
        );

        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES
             (
               $1, 'rubrics', 'course_file', 'Official Full-Content Rubric Assessment Matrix Template',
               'A4', 'landscape',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3 style="white-space:pre-wrap;word-break:break-word;">{{report_title}}</h3><p style="font-size:12px;color:#5D676E;">{{report_meta}}</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Rubrics &amp; Projects — Full Content Output | Printed {{printed_timestamp}}</footer>'
               ),
               '<div style="white-space:normal;word-break:break-word;overflow:visible;">{{summary_html}}<hr style="margin:12px 0;"/>{{content_html}}</div>',
               ARRAY['institute_name','institute_code','report_title','report_meta','summary_html','content_html','printed_timestamp'],
               true, true, $2
             ),
             (
               $1, 'rubrics', 'result_report', 'Official Project List & Student Rubric Evaluation Report Template',
               'A4', 'landscape',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3><p style="font-size:12px;color:#5D676E;">{{report_meta}}</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Project List &amp; Evaluation Report | Printed {{printed_timestamp}}</footer>'
               ),
               '<div style="white-space:normal;word-break:break-word;overflow:visible;">{{summary_html}}<hr style="margin:12px 0;"/>{{content_html}}</div>',
               ARRAY['institute_name','institute_code','report_title','report_meta','summary_html','content_html','printed_timestamp'],
               false, true, $2
             )`,
          [instId, userId]
        );
      }

      // =======================================================================
      // Seed Course File (Prompt 28 — module code: course_file)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_file', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'course_file.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      if (facRoleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission
           WHERE code LIKE 'course_file.%'
             AND code NOT IN ('course_file.settings.configure', 'course_file.course_file.approve')
           ON CONFLICT DO NOTHING`,
          [facRoleId]
        );
      }

      for (const lr of learnerRolesRes.rows) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission
           WHERE code LIKE 'course_file.%.view'
           ON CONFLICT DO NOTHING`,
          [lr.id]
        );
      }

      if (seededFacUsers.rows.length > 0) {
        await client.query(
          `INSERT INTO user_module_access (institution_id, user_id, module_code, granted_by)
           VALUES ($1, $2, 'course_file', $3)
           ON CONFLICT DO NOTHING`,
          [instId, seededFacUsers.rows[0].id, userId]
        );
      }

      const existingCfSeed = await client.query(
        `SELECT COUNT(*)::int AS cnt
         FROM course_file_template
         WHERE institution_id = $1
           AND name = 'Standard OBE Semester Course File Template (NEP 2020)'`,
        [instId]
      );

      if (existingCfSeed.rows[0].cnt === 0) {
        const inChargeEmpId = allEmpRes.rows[0]?.id || null;
        const otherMentorEmpId = allEmpRes.rows[1]?.id || null;
        const cfStuRes = await client.query(
          `SELECT id FROM student WHERE institution_id = $1 AND status = 'active' ORDER BY id ASC LIMIT 4`,
          [instId]
        );
        const cfStudents = cfStuRes.rows;

        // 1. Seed Mentoring Assignments & Meetings (Faculty-assigned vs Other-faculty meetings)
        if (inChargeEmpId && cfStudents.length >= 2) {
          await client.query(
            `INSERT INTO mentor_assignment (institution_id, mentor_id, student_id, from_date)
             VALUES
               ($1, $2, $3, '2026-07-01'),
               ($1, $2, $4, '2026-07-01')`,
            [instId, inChargeEmpId, cfStudents[0].id, cfStudents[1].id]
          );

          const mm1 = await client.query(
            `INSERT INTO mentoring_meeting (institution_id, mentor_id, agenda, held_at, remarks)
             VALUES (
               $1, $2,
               'Mid-Semester CIE Progress Review, Attendance Counselling & Slow Learner Action Plan',
               now() - interval '12 days',
               'Reviewed Unit 1-2 test scores and scheduled weekly tutorial clinic.'
             )
             RETURNING id`,
            [instId, inChargeEmpId]
          );

          await client.query(
            `INSERT INTO mentoring_participant (institution_id, meeting_id, student_id, attended, mentee_feedback)
             VALUES
               ($1, $2, $3, true, 'Clear guidance on recurrence relations and lab preparation.'),
               ($1, $2, $4, true, 'Discussed capstone project milestone timeline.')`,
            [instId, mm1.rows[0].id, cfStudents[0].id, cfStudents[1].id]
          );
        }

        if (otherMentorEmpId && String(otherMentorEmpId) !== String(inChargeEmpId) && cfStudents[2]) {
          await client.query(
            `INSERT INTO mentor_assignment (institution_id, mentor_id, student_id, from_date)
             VALUES ($1, $2, $3, '2026-07-01')`,
            [instId, otherMentorEmpId, cfStudents[2].id]
          );
          await client.query(
            `INSERT INTO mentoring_meeting (institution_id, mentor_id, agenda, held_at, remarks)
             VALUES (
               $1, $2,
               'Other Faculty Mentor Session — Should Not Appear in Primary Course In-Charge Course File',
               now() - interval '10 days',
               'Separate mentor cohort session.'
             )`,
            [instId, otherMentorEmpId]
          );
        }

        // 2. Seed Primary OBE Course File Template + 10 Items (Generated Reports + Required Uploads)
        const cfTmpl1 = await client.query(
          `INSERT INTO course_file_template (institution_id, name, is_active)
           VALUES ($1, 'Standard OBE Semester Course File Template (NEP 2020)', true)
           RETURNING id`,
          [instId]
        );
        const cfTmpl1Id = cfTmpl1.rows[0].id;

        const templateItemsSeed = [
          {
            seq: 1,
            title: 'Enrolled Student List Register',
            report_code: 'student_list',
            needs_upload: false,
            columns: {
              enabled_columns: [
                'roll_no',
                'admission_no',
                'erp_id',
                'prn',
                'student_name',
                'gender',
                'email',
                'section_name',
                'mentor_name',
              ],
              toggles: {
                roll_no: true,
                admission_no: true,
                erp_id: true,
                prn: true,
                student_name: true,
                gender: true,
                email: true,
                phone: false,
                section_name: true,
                mentor_name: true,
                enrollment_status: false,
              },
            },
          },
          {
            seq: 2,
            title: 'Proposed & Completed Syllabus Coverage with Total Sessions',
            report_code: 'syllabus_coverage',
            needs_upload: false,
            columns: {
              enabled_columns: [
                'unit_seq',
                'unit_title',
                'topics_count',
                'proposed_sessions',
                'completed_sessions',
                'beyond_syllabus_sessions',
                'completion_pct',
              ],
              parameters: { show_beyond_syllabus: true, show_total_sessions_summary: true },
            },
          },
          {
            seq: 3,
            title: 'Course Attendance Register (A/P Parameter Mode)',
            report_code: 'attendance_register',
            needs_upload: false,
            columns: {
              enabled_columns: [
                'roll_no',
                'admission_no',
                'student_name',
                'session_matrix',
                'present_count',
                'absent_count',
                'total_sessions',
                'attendance_pct',
              ],
              parameters: { ap_parameter: 'A_P' },
            },
          },
          {
            seq: 4,
            title: 'CO–PO / PSO Mapping Matrix & Pedagogical Justification',
            report_code: 'co_po_mapping',
            needs_upload: false,
            columns: {
              enabled_columns: ['co_code', 'co_statement', 'po_matrix', 'justification'],
              parameters: { show_justification: true, enforce_natural_po_order: true },
            },
          },
          {
            seq: 5,
            title: 'Internal Assessment Section & Sub-Section Wise Question Paper Structure',
            report_code: 'question_paper_structure',
            needs_upload: false,
            columns: {
              enabled_columns: [
                'exam_name',
                'section_title',
                'sub_section_title',
                'seq',
                'question_body',
                'qtype',
                'marks',
                'co_code',
                'bloom_level',
              ],
              parameters: { group_by_section_and_subsection: true },
            },
          },
          {
            seq: 6,
            title: 'Enhanced Result Analysis with Question-Wise Performance & Attainment',
            report_code: 'result_analysis',
            needs_upload: false,
            columns: {
              enabled_columns: [
                'exam_name',
                'appeared',
                'passed',
                'pass_pct',
                'average_marks',
                'highest_marks',
                'question_wise_attainment',
              ],
              parameters: { include_question_wise_attainment: true, question_target_pct: 60 },
            },
          },
          {
            seq: 7,
            title: 'Slow vs Advanced Learner Identification & Remedial Action Report',
            report_code: 'slow_advance_learners',
            needs_upload: false,
            columns: {
              enabled_columns: [
                'roll_no',
                'admission_no',
                'student_name',
                'score_pct',
                'learner_category',
                'remedial_status',
              ],
              parameters: { slow_threshold_pct: 40, advanced_threshold_pct: 75 },
            },
          },
          {
            seq: 8,
            title: 'Course-wise CO Attainment Report (Alternative to Outcome Attainment)',
            report_code: 'co_attainment',
            needs_upload: false,
            columns: {
              enabled_columns: [
                'co_code',
                'co_statement',
                'bloom_level',
                'target_pct',
                'direct_attainment',
                'indirect_attainment',
                'final_attainment',
                'attainment_level',
                'status',
              ],
              parameters: {
                use_as_alternative_to_outcome_attainment: true,
                attainment_method: 'all',
                target_level_threshold: 2.0,
                show_gap_analysis: true,
              },
            },
          },
          {
            seq: 9,
            title: 'Faculty-Assigned Mentoring Meetings Register',
            report_code: 'mentoring_meetings',
            needs_upload: false,
            columns: {
              enabled_columns: [
                'held_at',
                'agenda',
                'participants_count',
                'attended_count',
                'remarks',
              ],
              parameters: { only_assigned_faculty_meetings: true },
            },
          },
          {
            seq: 10,
            title: 'Signed Approved Syllabus Copy & Sample Graded Answer Scripts (Required Upload)',
            report_code: null,
            needs_upload: true,
            columns: {
              enabled_columns: [],
              parameters: { accepted_formats: ['application/pdf'] },
            },
          },
        ];

        let uploadItem10Id: string | null = null;
        for (const item of templateItemsSeed) {
          const tiRes = await client.query(
            `INSERT INTO course_file_template_item (
               institution_id, template_id, seq, title, report_code, columns, needs_upload
             )
             VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
             RETURNING id`,
            [
              instId,
              cfTmpl1Id,
              item.seq,
              item.title,
              item.report_code,
              JSON.stringify(item.columns),
              item.needs_upload,
            ]
          );
          if (item.needs_upload) {
            uploadItem10Id = String(tiRes.rows[0].id);
          }
        }

        // Second lighter Lab Course File Template (for demonstrating in-progress course file)
        const cfTmpl2 = await client.query(
          `INSERT INTO course_file_template (institution_id, name, is_active)
           VALUES ($1, 'Practical Laboratory & Continuous Evaluation Course File Template', true)
           RETURNING id`,
          [instId]
        );
        const cfTmpl2Id = cfTmpl2.rows[0].id;
        await client.query(
          `INSERT INTO course_file_template_item (
             institution_id, template_id, seq, title, report_code, columns, needs_upload
           )
           VALUES
             ($1, $2, 1, 'Lab Batch Student List', 'student_list', '{"enabled_columns":["roll_no","admission_no","student_name","section_name"]}'::jsonb, false),
             ($1, $2, 2, 'Lab Attendance Register (A/P)', 'attendance_register', '{"enabled_columns":["roll_no","student_name","present_count","absent_count","attendance_pct"],"parameters":{"ap_parameter":"A_P"}}'::jsonb, false),
             ($1, $2, 3, 'Signed Lab Manual & Continuous Evaluation Rubrics (Upload)', NULL, '{}'::jsonb, true)`,
          [instId, cfTmpl2Id]
        );

        // 3. Seed Primary Course File (insert in_progress -> attach required upload entry -> issue certificate & verify)
        const cf1Ins = await client.query(
          `INSERT INTO course_file (institution_id, offering_id, template_id, in_charge_id, status)
           VALUES ($1, $2, $3, $4, 'in_progress')
           RETURNING id`,
          [instId, offeringId, cfTmpl1Id, inChargeEmpId]
        );
        const cf1Id = cf1Ins.rows[0].id;

        const uploadedEvidenceFile = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'signed_syllabus_and_sample_answer_scripts.pdf', 'application/pdf', 148200, $3)
           RETURNING id`,
          [instId, `tenants/${instId}/course_file/signed_syllabus_and_sample_answer_scripts.pdf`, userId]
        );

        if (uploadItem10Id) {
          await client.query(
            `INSERT INTO course_file_entry (institution_id, course_file_id, item_id, file_id, notes)
             VALUES ($1, $2, $3, $4, 'Uploaded HOD-signed syllabus copy and 3 sample graded internal scripts (Top, Median, Slow Learner).')`,
            [instId, cf1Id, Number(uploadItem10Id), uploadedEvidenceFile.rows[0].id]
          );
        }

        // Seed certificate number series & completion certificate file
        await client.query(
          `INSERT INTO number_series (institution_id, purpose, name, prefix, next_number, pad_to, is_active)
           VALUES ($1, 'certificate', 'Course File Completion Certificate Series', 'CFCC-', 2, 5, true)
           ON CONFLICT (institution_id, purpose, name) DO NOTHING`,
          [instId]
        );

        const certFileRes = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'course_work_file_completion_certificate_CFCC-00001.pdf', 'application/pdf', 42800, $3)
           RETURNING id`,
          [instId, `tenants/${instId}/course_file/certificates/CFCC-00001.pdf`, userId]
        );

        await client.query(
          `UPDATE course_file
           SET status = 'verified',
               completed_at = now() - interval '1 day',
               certificate_file_id = $1
           WHERE id = $2`,
          [certFileRes.rows[0].id, cf1Id]
        );

        // Seed Second Course File (in_progress, pending upload)
        await client.query(
          `INSERT INTO course_file (institution_id, offering_id, template_id, in_charge_id, status)
           VALUES ($1, $2, $3, $4, 'in_progress')`,
          [instId, offeringId, cfTmpl2Id, inChargeEmpId]
        );

        // 4. Module Settings & Editable Document Templates
        await client.query(
          `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by)
           VALUES
             (
               $1, 'course_file', 'general_settings',
               '{
                 "in_charge_display_mode": "in_charge_with_designation",
                 "show_in_charge_employee_code": true,
                 "show_in_charge_department": true,
                 "default_ap_parameter": "A_P",
                 "default_co_attainment_as_alternative": true,
                 "only_assigned_faculty_mentoring": true,
                 "automatic_page_numbering_enabled": false,
                 "page_numbering_limitation_notice": "Continuous automatic cross-document page numbering is not applied because Course File dossiers bundle dynamic HTML reports with externally uploaded multi-page PDF attachments; section-wise checklist indexing is generated instead."
               }'::jsonb,
               $2
             ),
             (
               $1, 'course_file', 'terminology_settings',
               '{
                 "course_label": "Course",
                 "in_charge_label": "Course In-Charge",
                 "proposed_sessions_label": "Proposed Sessions",
                 "completed_sessions_label": "Completed Sessions",
                 "slow_learner_label": "Slow Learners",
                 "advance_learner_label": "Advanced Learners",
                 "result_analysis_label": "Result Analysis & Question-Wise Attainment",
                 "completion_certificate_label": "Course Work File Completion Certificate"
               }'::jsonb,
               $2
             )
           ON CONFLICT (institution_id, module_code, key) DO NOTHING`,
          [instId, userId]
        );

        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES
             (
               $1, 'course_file', 'course_file', 'Official Consolidated Course File Dossier Template',
               'A4', 'portrait',
               jsonb_build_object(
                 'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3><p style="font-size:12px;color:#1E3A5F;font-weight:600;">{{in_charge_line}}</p><p style="font-size:11px;color:#5D676E;">{{report_meta}}</p></header>',
                 'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Course File Dossier (Section-Indexed; external attachment pagination preserved) | Printed {{printed_timestamp}}</footer>'
               ),
               '<div>{{summary_html}}<hr style="margin:12px 0;"/>{{content_html}}</div>',
               ARRAY['institute_name','institute_code','report_title','in_charge_line','report_meta','summary_html','content_html','printed_timestamp'],
               true, true, $2
             ),
             (
               $1, 'course_file', 'certificate', 'Course Work File Completion Certificate Template',
               'A4', 'landscape',
               jsonb_build_object(
                 'header_html', '<header style="text-align:center;border-bottom:3px double #23362F;padding-bottom:10px;"><h1>{{institute_name}} ({{institute_code}})</h1><h2>{{certificate_heading}}</h2><p style="font-size:12px;color:#5D676E;">Certificate No: {{certificate_no}} | Date: {{completion_date}}</p></header>',
                 'footer_html', '<footer style="margin-top:24px;border-top:1px solid #D5DBD7;padding-top:10px;display:flex;justify-content:space-between;font-size:11px;"><span>Course In-Charge Signature</span><span>Head of Department / IQAC Coordinator</span><span>Principal / Dean Academics</span></footer>'
               ),
               '<div style="padding:18px 12px;font-size:14px;line-height:1.7;">{{certificate_body_html}}</div>',
               ARRAY['institute_name','institute_code','certificate_heading','certificate_no','completion_date','in_charge_line','certificate_body_html','printed_timestamp'],
               false, true, $2
             )`,
          [instId, userId]
        );
      }

      // =======================================================================
      // Seed Learning Management Module (Prompt 29 — module_code = 'lms')
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'lms', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      const exLmsSeed = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM lms_course WHERE institution_id = $1`,
        [instId]
      );

      if (exLmsSeed.rows[0].cnt === 0) {
        const ownerEmpId = allEmpRes.rows[0]?.id;
        const collabEmpId = allEmpRes.rows[1]?.id || ownerEmpId;
        const ownerPersonRes = await client.query(`SELECT person_id FROM employee WHERE id = $1`, [ownerEmpId]);
        const ownerPersonId = ownerPersonRes.rows[0]?.person_id;
        const collabPersonRes = await client.query(`SELECT person_id FROM employee WHERE id = $1`, [collabEmpId]);
        const collabPersonId = collabPersonRes.rows[0]?.person_id || ownerPersonId;

        await client.query(
          `INSERT INTO number_series (institution_id, purpose, name, prefix, next_number, pad_to, is_active)
           VALUES ($1, 'certificate', 'LMS Course Completion Certificate Series', 'LMSC-', 2, 5, true)
           ON CONFLICT (institution_id, purpose, name) DO NOTHING`,
          [instId]
        );

        const lmsCertTmpl = await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES (
             $1, 'lms', 'certificate', 'Official LMS Course Completion Certificate',
             'A4', 'landscape',
             jsonb_build_object(
               'header_html', '<header style="text-align:center;border-bottom:3px double #23362F;padding-bottom:10px;"><h1>{{institute_name}} ({{institute_code}})</h1><h2>Certificate of Course Completion</h2><p style="font-size:12px;color:#5D676E;">Certificate No: {{certificate_no}} | Date: {{completion_date}}</p></header>',
               'footer_html', '<footer style="margin-top:24px;border-top:1px solid #D5DBD7;padding-top:10px;display:flex;justify-content:space-between;font-size:11px;"><span>Course Instructor: {{instructor_name}}</span><span>Head of Department / Dean Academics</span><span>Principal</span></footer>'
             ),
             '<div style="padding:18px 12px;text-align:center;font-size:15px;line-height:1.8;"><p>This is to certify that <strong>{{learner_name}}</strong> has successfully completed <strong>{{course_title}}</strong> with <strong>{{progress_pct}}%</strong> completion ({{points}} points) on {{completion_date}}.</p></div>',
             ARRAY['institute_name','institute_code','certificate_no','learner_name','course_title','instructor_name','progress_pct','points','completion_date'],
             true, true, $2
           )
           RETURNING id`,
          [instId, userId]
        );
        const lmsCertTmplId = lmsCertTmpl.rows[0].id;

        await client.query(
          `INSERT INTO approver_assignment (
             institution_id, module_code, subject_type, level, scope, approver_user_id, is_active
           )
           VALUES ($1, 'lms', 'lms_content', 1, '{"scope":"institution"}'::jsonb, $2, true)`,
          [instId, userId]
        );

        const lmsC1 = await client.query(
          `INSERT INTO lms_course (
             institution_id, offering_id, title, description, owner_id, is_published, visibility, self_enrol, certificate_template_id, config
           )
           VALUES (
             $1, $2, 'Cloud Native Microservices & Distributed Systems',
             'Sequenced OBE digital course covering container orchestration, distributed consensus, audio podcasts, notes PDF, and auto-graded tests.',
             $3, true, 'institute', true, $4,
             '{"sequential_unlock":false,"disable_download":true,"watermark_enabled":true,"max_attempts":3,"pass_pct":40,"completion_badge_code":"CLOUD_NATIVE_PRO"}'::jsonb
           )
           RETURNING id`,
          [instId, offeringId, ownerEmpId, lmsCertTmplId]
        );
        const lmsC1Id = lmsC1.rows[0].id;

        const pubSlug = `${c.code.replace(/_/g, '-')}-ai-ethics-certificate`;
        await client.query(
          `INSERT INTO lms_course (
             institution_id, offering_id, title, description, owner_id, is_published, visibility, public_slug, self_enrol, certificate_template_id, config
           )
           VALUES (
             $1, NULL, 'Responsible AI, Data Privacy & Digital Ethics (Certificate Program)',
             'Open public add-on certificate program with shareable QR code poster and industry case studies.',
             $2, true, 'public', $3, true, $4,
             '{"is_addon_certificate_program":true,"max_attempts":3,"pass_pct":50,"completion_badge_code":"RESPONSIBLE_AI_SCHOLAR"}'::jsonb
           )`,
          [instId, ownerEmpId, pubSlug, lmsCertTmplId]
        );

        const globalSlug = `${c.code.replace(/_/g, '-')}-campus-erp-obe-training`;
        const lmsC3 = await client.query(
          `INSERT INTO lms_course (
             institution_id, offering_id, title, description, owner_id, is_published, visibility, public_slug, self_enrol, certificate_template_id, config
           )
           VALUES (
             $1, NULL, 'Campus ERP Digital Pedagogy & OBE Faculty Mastery Training',
             'Official Campus ERP platform product training for faculty and staff covering CO-PO attainment, digital assessments, and LMS authoring.',
             $2, true, 'global', $3, true, $4,
             '{"is_platform_product_training":true,"is_addon_certificate_program":true,"max_attempts":3,"pass_pct":40,"completion_badge_code":"CAMPUS_ERP_CERTIFIED_EDUCATOR"}'::jsonb
           )
           RETURNING id`,
          [instId, ownerEmpId, globalSlug, lmsCertTmplId]
        );
        const lmsC3Id = lmsC3.rows[0].id;

        if (collabEmpId && String(collabEmpId) !== String(ownerEmpId)) {
          await client.query(
            `INSERT INTO lms_collaborator (institution_id, lms_course_id, employee_id)
             VALUES ($1, $2, $3)
             ON CONFLICT DO NOTHING`,
            [instId, lmsC1Id, collabEmpId]
          );
        }

        const mod1 = await client.query(
          `INSERT INTO lms_module (institution_id, lms_course_id, seq, title)
           VALUES ($1, $2, 1, 'Unit 1: Distributed Systems Architecture & Consensus')
           RETURNING id`,
          [instId, lmsC1Id]
        );
        const mod2 = await client.query(
          `INSERT INTO lms_module (institution_id, lms_course_id, seq, title)
           VALUES ($1, $2, 2, 'Unit 2: Service Mesh, Observability & Resilience Testing')
           RETURNING id`,
          [instId, lmsC1Id]
        );
        const mod3 = await client.query(
          `INSERT INTO lms_module (institution_id, lms_course_id, seq, title)
           VALUES ($1, $2, 1, 'Unit 1: Campus ERP OBE Workflow & Digital Assessment Setup')
           RETURNING id`,
          [instId, lmsC3Id]
        );

        const sylUnits = await client.query(
          `SELECT id FROM syllabus_unit WHERE institution_id = $1 ORDER BY seq ASC, id ASC LIMIT 2`,
          [instId]
        );
        if (sylUnits.rows[0]) {
          await client.query(
            `INSERT INTO lms_unit_syllabus_link (institution_id, lms_module_id, syllabus_unit_id)
             VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [instId, mod1.rows[0].id, sylUnits.rows[0].id]
          );
        }
        if (sylUnits.rows[1]) {
          await client.query(
            `INSERT INTO lms_unit_syllabus_link (institution_id, lms_module_id, syllabus_unit_id)
             VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [instId, mod2.rows[0].id, sylUnits.rows[1].id]
          );
        }

        const audioFile = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'raft_consensus_podcast.mp3', 'audio/mpeg', 6291456, $3) RETURNING id`,
          [instId, `tenants/${instId}/lms/raft_consensus_podcast.mp3`, userId]
        );
        const videoFile = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'kubernetes_control_plane_lecture.mp4', 'video/mp4', 41943040, $3) RETURNING id`,
          [instId, `tenants/${instId}/lms/kubernetes_control_plane_lecture.mp4`, userId]
        );
        const pdfFile = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'distributed_systems_study_notes.pdf', 'application/pdf', 2097152, $3) RETURNING id`,
          [instId, `tenants/${instId}/lms/distributed_systems_study_notes.pdf`, userId]
        );

        const offInfo = await client.query(
          `SELECT id, course_id, term_id FROM course_offering WHERE institution_id = $1 ORDER BY id ASC LIMIT 1`,
          [instId]
        );
        let lmsPaperId: number | null = null;
        if (offInfo.rows[0]) {
          const lmsExam = await client.query(
            `INSERT INTO exam (institution_id, term_id, offering_id, name, category, scheme, mode, status, show_result_to_students, created_by)
             VALUES ($1, $2, $3, 'LMS Unit 1 Concept Mastery Test', 'quiz', 'regular', 'online', 'published', true, $4)
             RETURNING id`,
            [instId, offInfo.rows[0].term_id, offInfo.rows[0].id, userId]
          );
          const lmsPaper = await client.query(
            `INSERT INTO exam_paper (institution_id, exam_id, offering_id, duration_min, max_marks, pass_marks, settings)
             VALUES ($1, $2, $3, 15, 10, 4, '{"source":"lms_test","allow_multiple_attempts":true}'::jsonb)
             RETURNING id`,
            [instId, lmsExam.rows[0].id, offInfo.rows[0].id]
          );
          lmsPaperId = Number(lmsPaper.rows[0].id);
          const lmsSet = await client.query(
            `INSERT INTO paper_set (institution_id, paper_id, label) VALUES ($1, $2, 'A') RETURNING id`,
            [instId, lmsPaperId]
          );
          const q1 = await client.query(
            `INSERT INTO question (institution_id, course_id, bloom_level, qtype, body, options, answer_key, default_marks, created_by)
             VALUES ($1, $2, 2, 'mcq_single', 'Which consensus algorithm elects a single leader per term using randomized election timeouts?',
               '[{"key":"A","text":"Raft"},{"key":"B","text":"Two-Phase Commit"},{"key":"C","text":"RIP"},{"key":"D","text":"ARP"}]'::jsonb,
               '"A"'::jsonb, 5, $3) RETURNING id`,
            [instId, offInfo.rows[0].course_id, ownerEmpId]
          );
          const q2 = await client.query(
            `INSERT INTO question (institution_id, course_id, bloom_level, qtype, body, options, answer_key, default_marks, created_by)
             VALUES ($1, $2, 3, 'mcq_single', 'In the CAP theorem, during a network partition a distributed data store chooses primarily between:',
               '[{"key":"A","text":"Latency and Bandwidth"},{"key":"B","text":"Consistency and Availability"},{"key":"C","text":"CPU and Memory"},{"key":"D","text":"TLS and HTTP"}]'::jsonb,
               '"B"'::jsonb, 5, $3) RETURNING id`,
            [instId, offInfo.rows[0].course_id, ownerEmpId]
          );
          await client.query(
            `INSERT INTO paper_question (institution_id, set_id, question_id, seq, marks)
             VALUES ($1, $2, $3, 1, 5), ($1, $2, $4, 2, 5)`,
            [instId, lmsSet.rows[0].id, q1.rows[0].id, q2.rows[0].id]
          );
        }

        const ctAudio = await client.query(
          `INSERT INTO lms_content (institution_id, module_id, seq, kind, title, file_id, approval_status)
           VALUES ($1, $2, 1, 'audio', 'Audio Podcast: Raft Consensus & Leader Election', $3, 'pending') RETURNING id`,
          [instId, mod1.rows[0].id, audioFile.rows[0].id]
        );
        const ctVideo = await client.query(
          `INSERT INTO lms_content (institution_id, module_id, seq, kind, title, file_id, approval_status)
           VALUES ($1, $2, 2, 'video', 'Video Lecture: Container Orchestration & Control Plane', $3, 'pending') RETURNING id`,
          [instId, mod1.rows[0].id, videoFile.rows[0].id]
        );
        const ctPdf = await client.query(
          `INSERT INTO lms_content (institution_id, module_id, seq, kind, title, file_id, approval_status)
           VALUES ($1, $2, 3, 'document', 'Unit 1 Lecture Notes & Architecture Reference PDF', $3, 'pending') RETURNING id`,
          [instId, mod1.rows[0].id, pdfFile.rows[0].id]
        );
        const ctUrl = await client.query(
          `INSERT INTO lms_content (institution_id, module_id, seq, kind, title, url, approval_status)
           VALUES ($1, $2, 1, 'link', 'CNCF Cloud Native Landscape Interactive Reference', 'https://landscape.cncf.io', 'pending') RETURNING id`,
          [instId, mod2.rows[0].id]
        );
        const ctTest = await client.query(
          `INSERT INTO lms_content (institution_id, module_id, seq, kind, title, exam_paper_id, approval_status)
           VALUES ($1, $2, 2, 'quiz', 'Unit 1 & 2 Distributed Systems Mastery Test', $3, 'pending') RETURNING id`,
          [instId, mod2.rows[0].id, lmsPaperId]
        );
        await client.query(
          `INSERT INTO lms_content (institution_id, module_id, seq, kind, title, url, approval_status)
           VALUES ($1, $2, 3, 'link', 'Supplementary Chaos Engineering Lab Guide (Awaiting Approval)', 'https://principlesofchaos.org', 'pending')`,
          [instId, mod2.rows[0].id]
        );
        const ctTrain = await client.query(
          `INSERT INTO lms_content (institution_id, module_id, seq, kind, title, exam_paper_id, approval_status)
           VALUES ($1, $2, 1, 'quiz', 'Campus ERP OBE & Digital Classroom Certification Assessment', $3, 'pending') RETURNING id`,
          [instId, mod3.rows[0].id, lmsPaperId]
        );

        for (const cid of [
          ctAudio.rows[0].id,
          ctVideo.rows[0].id,
          ctPdf.rows[0].id,
          ctUrl.rows[0].id,
          ctTest.rows[0].id,
          ctTrain.rows[0].id,
        ]) {
          await client.query(
            `INSERT INTO lms_content_review (institution_id, content_id, reviewer_id, decision, remarks)
             VALUES ($1, $2, $3, 'approved', 'Verified syllabus alignment, audio/video clarity, and assessment key.')`,
            [instId, cid, ownerEmpId]
          );
          await client.query(`UPDATE lms_content SET approval_status = 'approved' WHERE id = $1`, [cid]);
        }

        const stuPerson1 = allStudRows.rows[0]?.person_id;
        if (stuPerson1) {
          const lmsCertFile = await client.query(
            `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
             VALUES ($1, $2, 'lms_completion_certificate_LMSC-00001.pdf', 'application/pdf', 38400, $3) RETURNING id`,
            [instId, `tenants/${instId}/lms/certificates/LMSC-00001.pdf`, userId]
          );
          const stuEnr = await client.query(
            `INSERT INTO lms_enrollment (institution_id, lms_course_id, person_id, progress_pct, completed_at, points, certificate_file_id)
             VALUES ($1, $2, $3, 100.00, now() - interval '2 days', 60, $4) RETURNING id`,
            [instId, lmsC1Id, stuPerson1, lmsCertFile.rows[0].id]
          );
          for (const cid of [ctAudio.rows[0].id, ctVideo.rows[0].id, ctPdf.rows[0].id, ctUrl.rows[0].id]) {
            await client.query(
              `INSERT INTO lms_progress (institution_id, enrollment_id, content_id, attempt_no, completed_at)
               VALUES ($1, $2, $3, 1, now() - interval '3 days')`,
              [instId, stuEnr.rows[0].id, cid]
            );
          }
          await client.query(
            `INSERT INTO lms_progress (institution_id, enrollment_id, content_id, attempt_no, score, completed_at)
             VALUES ($1, $2, $3, 1, 10.00, now() - interval '2 days')`,
            [instId, stuEnr.rows[0].id, ctTest.rows[0].id]
          );
          await client.query(
            `INSERT INTO badge_award (institution_id, person_id, badge_code)
             VALUES ($1, $2, 'CLOUD_NATIVE_PRO')`,
            [instId, stuPerson1]
          );
        }

        if (collabPersonId) {
          await client.query(
            `INSERT INTO lms_course_assignment (institution_id, lms_course_id, person_id, instructor_id, due_on, last_reminded_at, assigned_by)
             VALUES ($1, $2, $3, $4, CURRENT_DATE + interval '14 days', now() - interval '1 day', $5)
             ON CONFLICT (lms_course_id, person_id) DO NOTHING`,
            [instId, lmsC3Id, collabPersonId, ownerEmpId, userId]
          );
          const empEnr = await client.query(
            `INSERT INTO lms_enrollment (institution_id, lms_course_id, person_id, progress_pct, completed_at, points)
             VALUES ($1, $2, $3, 100.00, now() - interval '1 day', 20) RETURNING id`,
            [instId, lmsC3Id, collabPersonId]
          );
          await client.query(
            `INSERT INTO lms_progress (institution_id, enrollment_id, content_id, attempt_no, score, completed_at)
             VALUES
               ($1, $2, $3, 1, 5.00, now() - interval '3 days'),
               ($1, $2, $3, 2, 7.50, now() - interval '2 days'),
               ($1, $2, $3, 3, 10.00, now() - interval '1 day')`,
            [instId, empEnr.rows[0].id, ctTrain.rows[0].id]
          );
          await client.query(
            `INSERT INTO badge_award (institution_id, person_id, badge_code)
             VALUES ($1, $2, 'CAMPUS_ERP_CERTIFIED_EDUCATOR')`,
            [instId, collabPersonId]
          );
        }

        const extLrn = await client.query(
          `INSERT INTO external_learner (institution_id, name, email, phone)
           VALUES ($1, 'Ananya Ramanathan', $2, '+919820012345')
           RETURNING id`,
          [instId, `ananya.global@${c.code}.example.in`]
        );
        await client.query(
          `INSERT INTO lms_enrollment (institution_id, lms_course_id, external_learner_id, progress_pct, points)
           VALUES ($1, $2, $3, 50.00, 10)`,
          [instId, lmsC3Id, extLrn.rows[0].id]
        );

        if (stuPerson1 && ownerPersonId) {
          const qPost = await client.query(
            `INSERT INTO lms_discussion (institution_id, lms_course_id, author_id, body)
             VALUES ($1, $2, $3, 'How does Raft prevent split-brain leader election when two followers timeout simultaneously?')
             RETURNING id`,
            [instId, lmsC1Id, stuPerson1]
          );
          await client.query(
            `INSERT INTO lms_discussion (institution_id, lms_course_id, parent_id, author_id, body)
             VALUES ($1, $2, $3, $4, 'Randomized election timeouts (150-300 ms) ensure one candidate requests majority votes first in almost every term.')`,
            [instId, lmsC1Id, qPost.rows[0].id, ownerPersonId]
          );
          await client.query(
            `INSERT INTO lms_rating (institution_id, lms_course_id, person_id, rating, comment)
             VALUES ($1, $2, $3, 5, 'Crystal-clear audio lectures, mobile-friendly PDF notes, and instant test marks!')`,
            [instId, lmsC1Id, stuPerson1]
          );
        }
      }

      // =======================================================================
      // Seed Online Courses (Public) (Prompt 30 — module code: online_courses)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'online_courses', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'online_courses.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      const ocSlug1 = `${c.code.replace(/_/g, '-')}-python-data-engineering`;
      const exOcCourse = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM lms_course WHERE institution_id = $1 AND public_slug = $2`,
        [instId, ocSlug1]
      );

      if (exOcCourse.rows[0].cnt === 0 && allEmpRes.rows.length > 0) {
        const ocOwnerEmpId = allEmpRes.rows[0].id;
        const learnerPwHash = await bcrypt.hash('Learner@123', 10);

        await client.query(
          `INSERT INTO number_series (institution_id, purpose, name, prefix, next_number, pad_to, is_active)
           VALUES ($1, 'certificate', 'Online Course Completion Certificate Series', 'OCC-', 2, 5, true)
           ON CONFLICT (institution_id, purpose, name) DO NOTHING`,
          [instId]
        );

        const ocCertTmpl = await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES (
             $1, 'online_courses', 'certificate', 'Public Online Course Completion Certificate',
             'A4', 'landscape',
             jsonb_build_object(
               'header_html', '<header style="text-align:center;border-bottom:3px double #23362F;padding-bottom:10px;"><h1>{{institute_name}} ({{institute_code}})</h1><h2>Certificate of Online Course Completion</h2><p style="font-size:12px;color:#5D676E;">Certificate No: {{certificate_no}} | Date: {{completion_date}}</p></header>',
               'footer_html', '<footer style="margin-top:24px;border-top:1px solid #D5DBD7;padding-top:10px;display:flex;justify-content:space-between;font-size:11px;"><span>Course Instructor: {{instructor_name}}</span><span>Online Learning Coordinator</span><span>Principal / Director</span></footer>'
             ),
             '<div style="padding:20px 14px;text-align:center;font-size:15px;line-height:1.8;"><p>This certifies that external learner <strong>{{learner_name}}</strong> ({{learner_email}}) has successfully completed the public online course <strong>{{course_title}}</strong> with <strong>{{progress_pct}}%</strong> progress and <strong>{{points}} points</strong> on {{completion_date}}.</p></div>',
             ARRAY['institute_name','institute_code','certificate_no','learner_name','learner_email','course_title','public_slug','instructor_name','progress_pct','points','completion_date'],
             true, true, $2
           )
           RETURNING id`,
          [instId, userId]
        );
        const ocCertTmplId = ocCertTmpl.rows[0].id;

        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES (
             $1, 'online_courses', 'other', 'Public Online Courses Catalogue & Analytics Report',
             'A4', 'portrait',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Generated by Campus ERP Online Courses (Public) | {{printed_date}}</footer>',
               'portal_settings', jsonb_build_object(
                 'allow_public_signup', true,
                 'require_phone_on_signup', false,
                 'auto_issue_certificate_on_completion', true,
                 'min_password_length', 8,
                 'catalogue_headline', 'Open Online Courses & Public Certificate Programmes',
                 'catalogue_subtitle', 'Explore self-paced academic and professional courses published by our faculty for external learners.'
               )
             ),
             '<div>{{content_html}}</div>',
             ARRAY['institute_name','institute_code','report_title','content_html','printed_date'],
             false, true, $2
           )`,
          [instId, userId]
        );

        const ocCourse1 = await client.query(
          `INSERT INTO lms_course (
             institution_id, offering_id, title, description, owner_id, is_published, visibility, public_slug, self_enrol, certificate_template_id, config
           )
           VALUES (
             $1, NULL, 'Applied Python & Data Engineering for Public Learners',
             'Hands-on public online certificate course covering Python data pipelines, SQL analytics, and reproducible dashboards.',
             $2, true, 'public', $3, true, $4,
             '{"category":"Data Science","level":"Beginner","duration_hours":24,"sequential_unlock":false}'::jsonb
           )
           RETURNING id`,
          [instId, ocOwnerEmpId, ocSlug1, ocCertTmplId]
        );
        const ocC1Id = ocCourse1.rows[0].id;

        const ocSlug2 = `${c.code.replace(/_/g, '-')}-green-campus-microgrids`;
        const ocCourse2 = await client.query(
          `INSERT INTO lms_course (
             institution_id, offering_id, title, description, owner_id, is_published, visibility, public_slug, self_enrol, certificate_template_id, config
           )
           VALUES (
             $1, NULL, 'Sustainable Green Campus & Solar Microgrids',
             'Global open online course on campus solar microgrids, energy auditing, and net-zero engineering practices.',
             $2, true, 'global', $3, true, $4,
             '{"category":"Sustainability","level":"Intermediate","duration_hours":18,"sequential_unlock":true}'::jsonb
           )
           RETURNING id`,
          [instId, ocOwnerEmpId, ocSlug2, ocCertTmplId]
        );
        const ocC2Id = ocCourse2.rows[0].id;

        const ocMod1 = await client.query(
          `INSERT INTO lms_module (institution_id, lms_course_id, seq, title)
           VALUES ($1, $2, 1, 'Module 1: Python Data Structures & Tabular Pipelines')
           RETURNING id`,
          [instId, ocC1Id]
        );
        const ocMod2 = await client.query(
          `INSERT INTO lms_module (institution_id, lms_course_id, seq, title)
           VALUES ($1, $2, 2, 'Module 2: SQL Aggregations & Automated Reporting')
           RETURNING id`,
          [instId, ocC1Id]
        );
        const ocMod3 = await client.query(
          `INSERT INTO lms_module (institution_id, lms_course_id, seq, title)
           VALUES ($1, $2, 1, 'Module 1: Solar PV Sizing & Campus Load Auditing')
           RETURNING id`,
          [instId, ocC2Id]
        );

        const ocCt1 = await client.query(
          `INSERT INTO lms_content (institution_id, module_id, seq, kind, title, url, approval_status)
           VALUES ($1, $2, 1, 'link', 'Interactive Notebook: Clean Data Pipelines in Python', 'https://docs.python.org/3/tutorial/', 'pending')
           RETURNING id`,
          [instId, ocMod1.rows[0].id]
        );
        const ocCt2 = await client.query(
          `INSERT INTO lms_content (institution_id, module_id, seq, kind, title, url, approval_status)
           VALUES ($1, $2, 1, 'link', 'PostgreSQL Window Functions & Analytical Queries Guide', 'https://www.postgresql.org/docs/16/tutorial-window.html', 'pending')
           RETURNING id`,
          [instId, ocMod2.rows[0].id]
        );
        const ocCt3 = await client.query(
          `INSERT INTO lms_content (institution_id, module_id, seq, kind, title, url, approval_status)
           VALUES ($1, $2, 1, 'link', 'Solar Microgrid Architecture & Storage Reference', 'https://mnre.gov.in/', 'pending')
           RETURNING id`,
          [instId, ocMod3.rows[0].id]
        );

        for (const cid of [ocCt1.rows[0].id, ocCt2.rows[0].id, ocCt3.rows[0].id]) {
          await client.query(
            `INSERT INTO lms_content_review (institution_id, content_id, reviewer_id, decision, remarks)
             VALUES ($1, $2, $3, 'approved', 'Approved for public online course catalogue.')`,
            [instId, cid, ocOwnerEmpId]
          );
          await client.query(`UPDATE lms_content SET approval_status = 'approved' WHERE id = $1`, [cid]);
        }

        await client.query(
          `UPDATE external_learner
           SET password_hash = COALESCE(password_hash, $1)
           WHERE institution_id = $2`,
          [learnerPwHash, instId]
        );

        const emailDomainTag = c.code.replace(/_/g, '-');
        const extRohan = await client.query(
          `INSERT INTO external_learner (institution_id, name, email, phone, password_hash)
           VALUES ($1, 'Rohan Deshmukh', $2, '+919845098111', $3)
           ON CONFLICT (institution_id, email) DO UPDATE SET password_hash = EXCLUDED.password_hash
           RETURNING id`,
          [instId, `rohan.learner@${emailDomainTag}.example.in`, learnerPwHash]
        );
        const extKavya = await client.query(
          `INSERT INTO external_learner (institution_id, name, email, phone, password_hash)
           VALUES ($1, 'Kavya Subramanian', $2, '+919820077222', $3)
           ON CONFLICT (institution_id, email) DO UPDATE SET password_hash = EXCLUDED.password_hash
           RETURNING id`,
          [instId, `kavya.public@${emailDomainTag}.example.in`, learnerPwHash]
        );

        const ocCertFile = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'online_course_certificate_OCC-00001.pdf', 'application/pdf', 36200, $3)
           RETURNING id`,
          [instId, `tenants/${instId}/online_courses/certificates/OCC-00001.pdf`, userId]
        );

        const rohanEnr = await client.query(
          `INSERT INTO lms_enrollment (institution_id, lms_course_id, external_learner_id, progress_pct, completed_at, points, certificate_file_id)
           VALUES ($1, $2, $3, 100.00, now() - interval '1 day', 40, $4)
           RETURNING id`,
          [instId, ocC1Id, extRohan.rows[0].id, ocCertFile.rows[0].id]
        );
        await client.query(
          `INSERT INTO lms_progress (institution_id, enrollment_id, content_id, attempt_no, completed_at)
           VALUES ($1, $2, $3, 1, now() - interval '2 days'), ($1, $2, $4, 1, now() - interval '1 day')`,
          [instId, rohanEnr.rows[0].id, ocCt1.rows[0].id, ocCt2.rows[0].id]
        );
        await client.query(
          `INSERT INTO lms_rating (institution_id, lms_course_id, external_learner_id, rating, comment)
           VALUES ($1, $2, $3, 5, 'Well-structured self-paced public course with instant completion certificate.')`,
          [instId, ocC1Id, extRohan.rows[0].id]
        );

        const kavyaEnr = await client.query(
          `INSERT INTO lms_enrollment (institution_id, lms_course_id, external_learner_id, progress_pct, points)
           VALUES ($1, $2, $3, 50.00, 10)
           RETURNING id`,
          [instId, ocC1Id, extKavya.rows[0].id]
        );
        await client.query(
          `INSERT INTO lms_progress (institution_id, enrollment_id, content_id, attempt_no, completed_at)
           VALUES ($1, $2, $3, 1, now() - interval '6 hours')`,
          [instId, kavyaEnr.rows[0].id, ocCt1.rows[0].id]
        );
        await client.query(
          `INSERT INTO lms_enrollment (institution_id, lms_course_id, external_learner_id, progress_pct, points)
           VALUES ($1, $2, $3, 0.00, 0)`,
          [instId, ocC2Id, extKavya.rows[0].id]
        );
      }

      // =======================================================================
      // Seed Peer Learning (Prompt 31 — module code: peer_learning)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'peer_learning', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'peer_learning.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      const exPeerPosts = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM peer_post WHERE institution_id = $1`,
        [instId]
      );

      if (exPeerPosts.rows[0].cnt === 0 && allEmpRes.rows.length > 0 && allStudRows.rows.length > 0) {
        const facUserRes = await client.query(
          `SELECT u.id AS user_id, u.person_id, e.id AS employee_id
           FROM app_user u
           JOIN employee e ON e.person_id = u.person_id
           WHERE u.institution_id = $1
           ORDER BY u.id ASC LIMIT 1`,
          [instId]
        );
        const stuUsersRes = await client.query(
          `SELECT u.id AS user_id, u.person_id, s.id AS student_id
           FROM app_user u
           JOIN student s ON s.person_id = u.person_id
           WHERE u.institution_id = $1
           ORDER BY u.id ASC LIMIT 2`,
          [instId]
        );

        const facAuthorId = facUserRes.rows[0]?.user_id || userId;
        const facEmpId = facUserRes.rows[0]?.employee_id || allEmpRes.rows[0].id;
        const stu1AuthorId = stuUsersRes.rows[0]?.user_id || userId;
        const stu1Id = stuUsersRes.rows[0]?.student_id || allStudRows.rows[0].id;
        const stu1PersonId = stuUsersRes.rows[0]?.person_id || allStudRows.rows[0].person_id;
        const stu2Id = stuUsersRes.rows[1]?.student_id || allStudRows.rows[1]?.id || stu1Id;

        const seedCourseRes = await client.query(
          `SELECT id FROM course WHERE institution_id = $1 ORDER BY id ASC LIMIT 1`,
          [instId]
        );
        const seedCourseId = seedCourseRes.rows[0]?.id || null;

        const seedOffRes = await client.query(
          `SELECT id FROM course_offering WHERE institution_id = $1 ORDER BY id ASC LIMIT 1`,
          [instId]
        );
        const seedOffId = seedOffRes.rows[0]?.id || null;

        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES (
             $1, 'peer_learning', 'other', 'Peer Learning Q&A Digest & Tutoring Report Template',
             'A4', 'portrait',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Generated by Campus ERP Peer Learning | {{printed_date}}</footer>',
               'peer_learning_settings', jsonb_build_object(
                 'allow_global_posts', true,
                 'allow_student_file_attachments', true,
                 'max_attachments_per_post', 5,
                 'accepted_answer_points', 10,
                 'approved_session_points', 20,
                 'faculty_help_note', 'Faculty members can post local course questions or open global discussions, verify and accept authoritative student answers, and approve student-led peer tutoring sessions.',
                 'student_help_note', 'Students can ask local course-specific or global academic questions, attach study sketches, answer and upvote peers, and host or rate peer tutoring circles.'
               )
             ),
             '<div>{{content_html}}</div>',
             ARRAY['institute_name','institute_code','report_title','content_html','printed_date'],
             true, true, $2
           )`,
          [instId, userId]
        );

        const peerNoteFile = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'amortized_analysis_proof_notes.pdf', 'application/pdf', 98304, $3)
           RETURNING id`,
          [instId, `tenants/${instId}/peer_learning/amortized_analysis_proof_notes.pdf`, stu1AuthorId]
        );

        const localPost = await client.query(
          `INSERT INTO peer_post (institution_id, author_user_id, scope, course_id, title, body, file_ids, is_active)
           VALUES (
             $1, $2, 'local', $3,
             'How do we apply the potential method to prove O(1) amortized dynamic array resizing?',
             'I attached my derivation sketch where Phi(D) = 2n - capacity. Could someone verify the boundary case right after capacity doubles?',
             ARRAY[$4::bigint],
             true
           )
           RETURNING id`,
          [instId, stu1AuthorId, seedCourseId, peerNoteFile.rows[0].id]
        );

        const globalPost = await client.query(
          `INSERT INTO peer_post (institution_id, author_user_id, scope, course_id, title, body, is_active)
           VALUES (
             $1, $2, 'global', $3,
             'How should undergraduate project teams structure reproducible datasets and experiment logs?',
             'Share practical conventions for dataset checksums, deterministic random seeds, and evaluation metrics across interdisciplinary capstones.',
             true
           )
           RETURNING id`,
          [instId, facAuthorId, seedCourseId]
        );

        await client.query(
          `INSERT INTO peer_post (institution_id, author_user_id, scope, course_id, title, body, is_active)
           VALUES (
             $1, $2, 'local', $3,
             'When should B+ tree leaf splits redistribute keys with a sibling before allocating a new node?',
             'Looking for a worked fill-factor comparison on disk page utilization.',
             true
           )`,
          [instId, facAuthorId, seedCourseId]
        );

        await client.query(
          `INSERT INTO peer_answer (institution_id, post_id, author_user_id, body, is_accepted, upvotes)
           VALUES
             ($1, $2, $3, 'Right before resize n = m so Phi = m. Immediately after doubling to 2m and inserting element m+1, Phi becomes 2(m+1) - 2m = 2, so the m+1 actual copy cost minus (m - 2) potential drop equals 3 = O(1).', true, 6),
             ($1, $4, $5, 'Pin dataset SHA-256 digests in a manifest JSON, fix NumPy/PyTorch RNG seeds in a single bootstrap helper, and export every run summary to CSV.', true, 4)`,
          [instId, localPost.rows[0].id, facAuthorId, globalPost.rows[0].id, stu1AuthorId]
        );

        const wfDef = await client.query(
          `INSERT INTO workflow_definition (institution_id, entity, name, steps)
           VALUES ($1, 'peer_session', 'Student-Led Peer Tutoring Session Approval', '[{"seq":1,"role_code":"faculty_mentor"}]'::jsonb)
           RETURNING id`,
          [instId]
        );

        const sess1 = await client.query(
          `INSERT INTO peer_session (institution_id, offering_id, tutor_student_id, topic, held_at, approved_by)
           VALUES ($1, $2, $3, 'Peer Study Circle: Amortized Complexity & Graph Algorithms', now() - interval '2 days', $4)
           RETURNING id`,
          [instId, seedOffId, stu1Id, facEmpId]
        );
        const wfInst1 = await client.query(
          `INSERT INTO workflow_instance (institution_id, definition_id, entity_id, current_step, status)
           VALUES ($1, $2, $3, 1, 'approved')
           RETURNING id`,
          [instId, wfDef.rows[0].id, sess1.rows[0].id]
        );
        await client.query(
          `INSERT INTO workflow_action (institution_id, instance_id, step, actor_id, decision, remark)
           VALUES ($1, $2, 1, $3, 'approved', 'Approved structured peer study session.')`,
          [instId, wfInst1.rows[0].id, facAuthorId]
        );

        if (String(stu2Id) !== String(stu1Id)) {
          await client.query(
            `INSERT INTO peer_session_attendee (institution_id, session_id, student_id, rating)
             VALUES ($1, $2, $3, 5)
             ON CONFLICT DO NOTHING`,
            [instId, sess1.rows[0].id, stu2Id]
          );
        }

        if (stu1PersonId) {
          await client.query(
            `INSERT INTO activity_point (institution_id, person_id, source, source_id, points)
             VALUES ($1, $2, 'peer_session', $3, 20)`,
            [instId, stu1PersonId, sess1.rows[0].id]
          );
        }
      }

      // =======================================================================
      // Seed Mentoring (Prompt 32 — module code: mentoring)
      // =======================================================================
      await client.query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'mentoring', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [instId]
      );

      if (roleId) {
        await client.query(
          `INSERT INTO role_permission (role_id, permission_id)
           SELECT $1, id FROM permission WHERE code LIKE 'mentoring.%'
           ON CONFLICT DO NOTHING`,
          [roleId]
        );
      }

      // Ensure seeded students have sequential Admission Serial Numbers for deterministic display order
      await client.query(
        `WITH numbered AS (
           SELECT id, ROW_NUMBER() OVER (ORDER BY admission_no ASC, id ASC)::int AS sn
           FROM student
           WHERE institution_id = $1
         )
         UPDATE student s
         SET serial_no = COALESCE(s.serial_no, numbered.sn)
         FROM numbered
         WHERE s.id = numbered.id`,
        [instId]
      );

      const exMentoringMeetings = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM mentoring_meeting WHERE institution_id = $1`,
        [instId]
      );

      if (exMentoringMeetings.rows[0].cnt === 0 && allEmpRes.rows.length > 0 && allStudRows.rows.length > 0) {
        const mentor1Id = allEmpRes.rows[0].id;
        const mentor2Id = allEmpRes.rows[1]?.id || mentor1Id;
        const mentee1Id = allStudRows.rows[0].id;
        const mentee2Id = allStudRows.rows[1]?.id || mentee1Id;
        const mentee3Id = allStudRows.rows[2]?.id || mentee2Id;

        const seedTermRes = await client.query(
          `SELECT id FROM term WHERE institution_id = $1 ORDER BY seq DESC, id DESC LIMIT 1`,
          [instId]
        );
        const seedTermId = seedTermRes.rows[0]?.id || null;

        await client.query(
          `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by)
           VALUES (
             $1, 'mentoring', 'report_settings',
             jsonb_build_object(
               'custom_header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;margin-bottom:12px;"><h2>{{institute_name}} ({{institute_code}})</h2><p style="margin:2px 0;font-size:12px;color:#5D676E;">Office of Student Mentoring &amp; Academic Guidance | {{report_title}}</p></header>',
               'custom_footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;margin-top:16px;font-size:10px;color:#5D676E;text-align:center;">Confidential Student Mentoring Record | Generated by Campus ERP on {{printed_date}}</footer>',
               'show_mentor_signature', true,
               'mentor_signature_label', 'Signature of Faculty Mentor',
               'hod_signature_label', 'Head of Department / Mentoring Coordinator',
               'principal_signature_label', 'Dean Academics / Principal',
               'order_mentees_by_serial_no', true,
               'show_inactive_mentees_on_dashboard', true,
               'require_transfer_approval', true
             ),
             $2
           )
           ON CONFLICT (institution_id, module_code, key) DO NOTHING`,
          [instId, userId]
        );

        await client.query(
          `INSERT INTO document_template (
             institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES (
             $1, 'mentoring', 'report_header_footer', 'Mentoring Custom Header, Footer & Signature Template',
             'A4', 'portrait',
             jsonb_build_object(
               'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;margin-bottom:12px;"><h2>{{institute_name}} ({{institute_code}})</h2><p style="margin:2px 0;font-size:12px;color:#5D676E;">Office of Student Mentoring &amp; Academic Guidance | {{report_title}}</p></header>',
               'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;margin-top:16px;font-size:10px;color:#5D676E;text-align:center;">Confidential Student Mentoring Record | Generated by Campus ERP on {{printed_date}}</footer>'
             ),
             '<div>{{content_html}}</div>',
             ARRAY['institute_name','institute_code','report_title','content_html','printed_date','mentor_name','signature_html'],
             true, true, $2
           )`,
          [instId, userId]
        );

        const handbookFile = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'campus_mentoring_handbook_2026.pdf', 'application/pdf', 143360, $3)
           RETURNING id`,
          [instId, `tenants/${instId}/mentoring/campus_mentoring_handbook_2026.pdf`, userId]
        );

        const meetingNoteFile = await client.query(
          `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'mid_semester_mentoring_action_plan.pdf', 'application/pdf', 86016, $3)
           RETURNING id`,
          [instId, `tenants/${instId}/mentoring/mid_semester_mentoring_action_plan.pdf`, userId]
        );

        await client.query(
          `INSERT INTO mentoring_guideline (institution_id, kind, title, body, file_id)
           VALUES
             ($1, 'rule', 'Minimum Two Structured Mentoring Meetings Per Semester', 'Each assigned faculty mentor shall conduct at least two formal mentoring discussions per semester and record attendance and questionnaire counsel.', NULL),
             ($1, 'rule', 'Proactive Attendance & Internal Assessment Intervention Rule', 'Mentees whose cumulative attendance falls below 75% or who miss an internal test must be counselled within 7 working days.', NULL),
             ($1, 'guideline', 'Holistic 360-Degree Mentee Review & Wellbeing Handbook', 'Review attendance, assignments, internal results, library usage, LMS progress, campus events, and fee scholarship status prior to every 1-on-1 meeting.', $2)`,
          [instId, handbookFile.rows[0].id]
        );

        const q1 = await client.query(
          `INSERT INTO mentoring_question (institution_id, body, kind, options, is_active)
           VALUES ($1, 'Which courses or laboratory modules need additional doubt-clearing support this month?', 'text', NULL, true)
           RETURNING id`,
          [instId]
        );
        const q2 = await client.query(
          `INSERT INTO mentoring_question (institution_id, body, kind, options, is_active)
           VALUES ($1, 'How prepared do you feel for the upcoming mid-semester examinations?', 'choice', '["Well Prepared","On Track","Need Extra Practice"]'::jsonb, true)
           RETURNING id`,
          [instId]
        );
        const q3 = await client.query(
          `INSERT INTO mentoring_question (institution_id, body, kind, options, is_active)
           VALUES ($1, 'Rate your current study-life balance and academic confidence (1 to 5)', 'rating', '{"min":1,"max":5}'::jsonb, true)
           RETURNING id`,
          [instId]
        );

        // Previous inactive mentor assignment (for History of Previous Mentors & Inactive Mentees)
        if (String(mentor2Id) !== String(mentor1Id)) {
          await client.query(
            `INSERT INTO mentor_assignment (institution_id, mentor_id, student_id, from_date, to_date)
             VALUES ($1, $2, $3, '2025-07-01', '2026-05-31')`,
            [instId, mentor2Id, mentee1Id]
          );
        }

        // Active mentor assignments
        await client.query(
          `INSERT INTO mentor_assignment (institution_id, mentor_id, student_id, from_date, to_date)
           VALUES ($1, $2, $3, '2026-06-15', NULL)`,
          [instId, mentor1Id, mentee1Id]
        );
        if (String(mentee2Id) !== String(mentee1Id)) {
          await client.query(
            `INSERT INTO mentor_assignment (institution_id, mentor_id, student_id, from_date, to_date)
             VALUES ($1, $2, $3, '2026-06-15', NULL)`,
            [instId, mentor1Id, mentee2Id]
          );
        }

        const qIds = [q1.rows[0].id, q2.rows[0].id, q3.rows[0].id];

        const mtg1 = await client.query(
          `INSERT INTO mentoring_meeting (
             institution_id, mentor_id, agenda, held_at, remarks, meeting_link, file_ids, question_ids, term_id
           )
           VALUES (
             $1, $2,
             'Mid-Semester Academic Progress, Attendance & Study Plan Review',
             now() - interval '5 days',
             'Reviewed attendance above 85% and internal assessment preparation milestones.',
             'https://meet.campus-erp.edu.in/mentoring-review-1',
             ARRAY[$3::bigint],
             $4::bigint[],
             $5
           )
           RETURNING id`,
          [instId, mentor1Id, meetingNoteFile.rows[0].id, qIds, seedTermId]
        );

        const mtg2 = await client.query(
          `INSERT INTO mentoring_meeting (
             institution_id, mentor_id, agenda, held_at, remarks, meeting_link, file_ids, question_ids, term_id
           )
           VALUES (
             $1, $2,
             'End-Semester Project Readiness & Career Goal Check-in',
             now() + interval '4 days',
             'Upcoming online check-in on project milestones and elective planning.',
             'https://meet.campus-erp.edu.in/mentoring-checkin-2',
             '{}'::bigint[],
             $3::bigint[],
             $4
           )
           RETURNING id`,
          [instId, mentor1Id, [q1.rows[0].id, q3.rows[0].id], seedTermId]
        );

        await client.query(
          `INSERT INTO mentoring_participant (institution_id, meeting_id, student_id, attended, mentee_feedback)
           VALUES
             ($1, $2, $3, true, 'Very helpful guidance on structuring weekly algorithm problem sets.'),
             ($1, $4, $3, false, NULL)
           ON CONFLICT DO NOTHING`,
          [instId, mtg1.rows[0].id, mentee1Id, mtg2.rows[0].id]
        );
        if (String(mentee2Id) !== String(mentee1Id)) {
          await client.query(
            `INSERT INTO mentoring_participant (institution_id, meeting_id, student_id, attended, mentee_feedback)
             VALUES
               ($1, $2, $3, false, 'Requested follow-up slot due to inter-collegiate lab competition.'),
               ($1, $4, $3, false, NULL)
             ON CONFLICT DO NOTHING`,
            [instId, mtg1.rows[0].id, mentee2Id, mtg2.rows[0].id]
          );
        }

        // Multi-line mentor reply for print & report verification
        await client.query(
          `INSERT INTO mentoring_response (institution_id, meeting_id, question_id, student_id, response, mentor_reply)
           VALUES
             ($1, $2, $3, $4, 'Dynamic programming state transitions and graph shortest-path proofs.', E'1. Attend Thursday tutorial hour (4:00 PM) for worked DP state tables.\n2. Complete LMS Module 3 practice quiz before Friday.\n3. Review graded rubric feedback with study partner.'),
             ($1, $2, $5, $4, 'On Track', E'Good consistency so far.\nKeep revising previous internal paper solutions.'),
             ($1, $2, $6, $4, '4', 'Healthy study routine maintained.')`,
          [instId, mtg1.rows[0].id, q1.rows[0].id, mentee1Id, q2.rows[0].id, q3.rows[0].id]
        );

        const wfDefM = await client.query(
          `INSERT INTO workflow_definition (institution_id, entity, name, steps)
           VALUES ($1, 'mentee_transfer', 'Mentee Transfer Approval Workflow', '[{"seq":1,"role_code":"mentoring_coordinator"}]'::jsonb)
           RETURNING id`,
          [instId]
        );

        if (String(mentor2Id) !== String(mentor1Id)) {
          const trApproved = await client.query(
            `INSERT INTO mentee_transfer (institution_id, student_id, from_mentor_id, to_mentor_id, status, reason, requested_at, decided_at)
             VALUES ($1, $2, $3, $4, 'approved', 'Transitioned from First-Year Induction Mentor to Core Department Faculty Mentor', now() - interval '180 days', now() - interval '179 days')
             RETURNING id`,
            [instId, mentee1Id, mentor2Id, mentor1Id]
          );
          await client.query(
            `INSERT INTO workflow_instance (institution_id, definition_id, entity_id, current_step, status)
             VALUES ($1, $2, $3, 1, 'approved')`,
            [instId, wfDefM.rows[0].id, trApproved.rows[0].id]
          );

          if (String(mentee3Id) !== String(mentee1Id)) {
            const trReq = await client.query(
              `INSERT INTO mentee_transfer (institution_id, student_id, from_mentor_id, to_mentor_id, status, reason, requested_at)
               VALUES ($1, $2, $3, $4, 'requested', 'Aligning Honours research specialisation mentor for Semester 5', now() - interval '1 day')
               RETURNING id`,
              [instId, mentee3Id, mentor2Id, mentor1Id]
            );
            const wfReq = await client.query(
              `INSERT INTO workflow_instance (institution_id, definition_id, entity_id, current_step, status)
               VALUES ($1, $2, $3, 1, 'pending')
               RETURNING id`,
              [instId, wfDefM.rows[0].id, trReq.rows[0].id]
            );
            await client.query(`UPDATE mentee_transfer SET workflow_instance_id = $1 WHERE id = $2`, [
              wfReq.rows[0].id,
              trReq.rows[0].id,
            ]);
          }
        }
      }

      // =======================================================================
      // Seed Exam Office (Autonomous) Module (Prompt 33 — module_code = 'autonomous_exam')
      // Business Rule 1: Only autonomous_college or university can switch autonomous_exam on.
      // =======================================================================
      if (c.type === 'autonomous_college' || c.type === 'university') {
        await client.query(
          `INSERT INTO tenant_module (institution_id, module_code, enabled)
           VALUES ($1, 'autonomous_exam', true)
           ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
          [instId]
        );

        if (roleId) {
          await client.query(
            `INSERT INTO role_permission (role_id, permission_id)
             SELECT $1, id FROM permission WHERE code LIKE 'autonomous_exam.%'
             ON CONFLICT DO NOTHING`,
            [roleId]
          );
        }

        const exAutoExam = await client.query(
          `SELECT COUNT(*)::int AS cnt FROM exam_session WHERE institution_id = $1`,
          [instId]
        );

        if (exAutoExam.rows[0].cnt === 0 && allEmpRes.rows.length > 0 && allStudRows.rows.length > 0) {
          // 1. Master Lists (result_type, grade_card_remark, assessment_exam_type)
          const autoExamLookups = [
            { list: 'result_type', code: 'regular_sem', label: 'Regular Semester Result' },
            { list: 'result_type', code: 'backlog_supp', label: 'Backlog & Supplementary Result' },
            { list: 'result_type', code: 'reval_revised', label: 'Re-evaluation Revised Result' },
            { list: 'grade_card_remark', code: 'distinction', label: 'First Class with Distinction' },
            { list: 'grade_card_remark', code: 'first_attempt', label: 'Passed All Courses in First Attempt' },
            { list: 'grade_card_remark', code: 'atkt_promoted', label: 'Promoted to Next Year with ATKT' },
            { list: 'assessment_exam_type', code: 'ese_theory', label: 'End-Semester Theory Examination' },
            { list: 'assessment_exam_type', code: 'ese_practical', label: 'End-Semester Practical & Viva' },
            { list: 'assessment_exam_type', code: 'cie_midterm', label: 'Continuous Internal Assessment' },
          ];
          for (const lv of autoExamLookups) {
            await client.query(
              `INSERT INTO lookup_value (institution_id, list_code, code, label, is_active)
               VALUES ($1, $2, $3, $4, true)
               ON CONFLICT DO NOTHING`,
              [instId, lv.list, lv.code, lv.label]
            );
          }

          const resTypeRow = await client.query(
            `SELECT id FROM lookup_value WHERE institution_id = $1 AND list_code = 'result_type' ORDER BY id ASC LIMIT 1`,
            [instId]
          );
          const remarkRow = await client.query(
            `SELECT id FROM lookup_value WHERE institution_id = $1 AND list_code = 'grade_card_remark' ORDER BY id ASC LIMIT 1`,
            [instId]
          );

          // 2. Module settings & number series
          await client.query(
            `INSERT INTO module_setting (institution_id, module_code, key, value, updated_by)
             VALUES ($1, 'autonomous_exam', 'general_settings', $2::jsonb, $3)
             ON CONFLICT (institution_id, module_code, key) DO NOTHING`,
            [
              instId,
              JSON.stringify({
                grace_marks_enabled: true,
                allow_evaluated_sheet_download: true,
                allow_evaluated_sheet_print: false,
                delegate_barcode_generation: true,
                prn_dob_public_result_auth: true,
                multi_level_moderation_levels: 3,
              }),
              userId,
            ]
          );

          await client.query(
            `INSERT INTO number_series (institution_id, purpose, name, prefix, suffix, next_number, pad_to, academic_year_id, is_active)
             VALUES
               ($1, 'exam_fee_receipt', 'Autonomous Exam Fee Receipt Series', $2, '', 1002, 5, $3, true),
               ($1, 'certificate', 'Autonomous Grade Card Serial Series', $4, '', 5002, 5, $3, true)
             ON CONFLICT (institution_id, purpose, name) DO NOTHING`,
            [instId, `EXF-${shortName}-`, ayId, `GC-${shortName}-26-`]
          );

          // 3. Editable Document Templates (hall_ticket, barcode, exam_fee_receipt, grade_card, transcript, question_paper, email, result_report)
          const htTmpl = await client.query(
            `INSERT INTO document_template (
               institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
             )
             VALUES (
               $1, 'autonomous_exam', 'hall_ticket', 'COE Official Semester Hall Ticket Template',
               'A4', 'portrait',
               '{"header_html":"<header><h2>{{institute_name}} - Office of the Controller of Examinations</h2></header>","footer_html":"<footer>Controller of Examinations Signature</footer>"}'::jsonb,
               '<div class="hall-ticket"><h3>Hall Ticket — {{exam_session}} (Semester {{semester_no}})</h3><p>Student: {{student_name}} | PRN: {{prn}} | Admission No: {{admission_no}}</p><p>Detention / Eligibility Remark: {{detention_remark}}</p>{{courses_table}}</div>',
               ARRAY['institute_name','exam_session','semester_no','student_name','prn','admission_no','detention_remark','courses_table'],
               true, true, $2
             ) RETURNING id`,
            [instId, userId]
          );

          await client.query(
            `INSERT INTO document_template (
               institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
             )
             VALUES
               (
                 $1, 'autonomous_exam', 'barcode', 'Answer Booklet Blind Barcode Sticker (50x25mm)',
                 '50x25mm', 'landscape',
                 '{"width_mm":50,"height_mm":25,"symbology":"CODE128"}'::jsonb,
                 '<div class="barcode-label"><strong>{{barcode}}</strong><div>Dummy: {{dummy_no}} | {{course_code}}</div></div>',
                 ARRAY['barcode','dummy_no','course_code','exam_session'],
                 true, true, $2
               ),
               (
                 $1, 'autonomous_exam', 'exam_fee_receipt', 'COE Examination Form Fee Receipt',
                 'A4', 'portrait',
                 '{"header_html":"<header><h2>{{institute_name}} — Exam Fee Receipt</h2></header>"}'::jsonb,
                 '<div><p>Receipt No: {{receipt_no}} | Date: {{paid_date}}</p><p>Student: {{student_name}} ({{prn}}) | Amount: INR {{amount}}</p></div>',
                 ARRAY['institute_name','receipt_no','paid_date','student_name','prn','amount','fee_heads'],
                 true, true, $2
               ),
               (
                 $1, 'autonomous_exam', 'question_paper', 'Autonomous End-Semester Question Paper Header',
                 'A4', 'portrait',
                 '{"show_page_numbers":true,"header_html":"<header><h2>{{institute_name}} (An Autonomous Institution)</h2></header>"}'::jsonb,
                 '<div><h3>{{course_code}} — {{course_title}}</h3><p>Max Marks: {{max_marks}} | Duration: {{duration_min}} Mins</p>{{questions_html}}</div>',
                 ARRAY['institute_name','course_code','course_title','max_marks','duration_min','questions_html'],
                 true, true, $2
               ),
               (
                 $1, 'autonomous_exam', 'email', 'Question Paper Setter & Moderator Appointment Email',
                 'A4', 'portrait',
                 '{}'::jsonb,
                 '<p>Dear {{recipient_name}}, you have been appointed as {{role}} for {{course_code}} ({{exam_name}}) with deadline {{deadline}}.</p>',
                 ARRAY['recipient_name','role','course_code','exam_name','deadline','portal_url'],
                 true, true, $2
               ),
               (
                 $1, 'autonomous_exam', 'result_report', 'COE Vertical Result Ledger & Summary Template',
                 'A4', 'landscape',
                 '{"header_html":"<header><h2>{{institute_name}} — Result Tabulation Register</h2></header>"}'::jsonb,
                 '<div><h3>{{report_title}}</h3>{{content_html}}</div>',
                 ARRAY['institute_name','report_title','generated_at','content_html'],
                 true, true, $2
               )`,
            [instId, userId]
          );

          const gcTmpl = await client.query(
            `INSERT INTO document_template (
               institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
             )
             VALUES (
               $1, 'autonomous_exam', 'grade_card', 'Official Semester Grade Card (CBCS)',
               'A4', 'portrait',
               '{"custom_css":".grade-card{font-family:Public Sans,sans-serif;}","show_sgpa_graph":true}'::jsonb,
               '<div class="grade-card"><h2>Semester Grade Card — Serial {{serial_no}}</h2><p>{{student_name}} ({{prn}})</p>{{course_table}}<p>SGPA: {{sgpa}} | CGPA: {{cgpa}} | Remarks: {{remarks}}</p></div>',
               ARRAY['serial_no','student_name','prn','course_table','sgpa','cgpa','remarks'],
               true, true, $2
             ) RETURNING id`,
            [instId, userId]
          );

          await client.query(
            `INSERT INTO document_template (
               institution_id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
             )
             VALUES (
               $1, 'autonomous_exam', 'transcript', 'Official Consolidated Academic Transcript',
               'A4', 'portrait',
               '{"custom_css":".transcript-table{width:100%;border-collapse:collapse;}","arithmetic_functions":["weighted_cgpa","percentage_equivalent"]}'::jsonb,
               '<div class="transcript"><h2>Official Academic Transcript</h2><p>{{student_name}} | PRN: {{prn}}</p>{{course_table}}<p>Final CGPA: {{cgpa}}</p></div>',
               ARRAY['student_name','prn','program_name','course_table','cgpa'],
               true, true, $2
             )`,
            [instId, userId]
          );

          // 4. Exam Session, Assessment Types, Buildings/Halls, Fee Heads, Rules, Grade Patterns
          const sessRes = await client.query(
            `INSERT INTO exam_session (institution_id, academic_year_id, title, month_year, is_active)
             VALUES ($1, $2, 'Nov-Dec 2026 Regular End-Semester Examination', '2026-12-01', true)
             RETURNING id`,
            [instId, ayId]
          );
          const sessionId = sessRes.rows[0].id;

          const atRegRes = await client.query(
            `INSERT INTO assessment_type (institution_id, name, is_external, is_active)
             VALUES ($1, 'End-Semester Regular Theory', true, true)
             RETURNING id`,
            [instId]
          );
          await client.query(
            `INSERT INTO assessment_type (institution_id, name, is_external, is_active)
             VALUES
               ($1, 'Supplementary / Backlog Theory', true, true),
               ($1, 'Internal Continuous Assessment', false, true)
             ON CONFLICT DO NOTHING`,
            [instId]
          );

          const bldgRes = await client.query(
            `SELECT id FROM campus_building WHERE institution_id = $1 ORDER BY id ASC LIMIT 1`,
            [instId]
          );
          const buildingId = bldgRes.rows[0]?.id || null;

          const hall1Res = await client.query(
            `INSERT INTO exam_hall (institution_id, name, rows_count, cols_count, building_id, floor_no, capacity, is_active)
             VALUES ($1, 'COE Exam Hall 101', 6, 5, $2, 1, 30, true)
             ON CONFLICT (institution_id, name) DO UPDATE SET capacity = 30
             RETURNING id`,
            [instId, buildingId]
          );

          await client.query(
            `INSERT INTO exam_fee_head (institution_id, kind, name, amount, per, is_active)
             VALUES
               ($1, 'exam', 'Regular Semester Examination Fee', 1500.00, 'form', true),
               ($1, 'revaluation', 'Answer Script Re-evaluation Fee', 600.00, 'course', true),
               ($1, 'photocopy', 'Evaluated Answer Booklet Photocopy Fee', 300.00, 'course', true),
               ($1, 'transcript', 'Official Transcript Fee (Per Copy)', 500.00, 'form', true)`,
            [instId]
          );

          await client.query(
            `INSERT INTO grace_mark_rule (institution_id, grace_type, rule, is_active)
             VALUES
               ($1, 'passing', '{"max_per_course":5,"max_per_term":10,"max_courses":2,"symbol":"*"}'::jsonb, true),
               ($1, 'sports_nss_ncc', '{"max_per_course":3,"max_per_term":6,"max_courses":2,"symbol":"#"}'::jsonb, true)`,
            [instId]
          );

          const passRuleRes = await client.query(
            `INSERT INTO passing_rule (institution_id, title, program_id, year_no, rule)
             VALUES ($1, 'First Year B.Tech CBCS Passing Ordinance', $2, 1, '{"min_internal_pct":40,"min_external_pct":40,"min_total_pct":40,"max_atkt_courses":3}'::jsonb)
             RETURNING id`,
            [instId, progId]
          );

          const gpAbsRes = await client.query(
            `INSERT INTO grade_pattern (institution_id, name, kind, applies_to, is_active)
             VALUES ($1, 'CBCS 10-Point Absolute Grading Pattern', 'absolute', 'all', true)
             RETURNING id`,
            [instId]
          );
          await client.query(
            `INSERT INTO grade_pattern_band (institution_id, grade_pattern_id, grade, min_value, max_value, grade_point, is_pass, remark)
             VALUES
               ($1, $2, 'O', 90, 100, 10.00, true, 'Outstanding'),
               ($1, $2, 'A+', 80, 89.99, 9.00, true, 'Excellent'),
               ($1, $2, 'A', 70, 79.99, 8.00, true, 'Very Good'),
               ($1, $2, 'B+', 60, 69.99, 7.00, true, 'Good'),
               ($1, $2, 'B', 50, 59.99, 6.00, true, 'Above Average'),
               ($1, $2, 'P', 40, 49.99, 4.00, true, 'Pass'),
               ($1, $2, 'F', 0, 39.99, 0.00, false, 'Fail')`,
            [instId, gpAbsRes.rows[0].id]
          );

          await client.query(
            `INSERT INTO grade_pattern (institution_id, name, kind, applies_to, relative_method, is_active)
             VALUES ($1, 'NEP Statistical Relative Grading (Mean ± SD)', 'relative', 'theory', '{"formula":"mean_sd","min_pass_marks":40}'::jsonb, true)`,
            [instId]
          );

          const penaltyRes = await client.query(
            `INSERT INTO grade_penalty (institution_id, name, config)
             VALUES ($1, 'Backlog Attempt Maximum Grade B+ Cap', '{"max_grade":"B+","max_grade_point":7.0,"deduct_points_per_attempt":0}'::jsonb)
             RETURNING id`,
            [instId]
          );

          const seedCourseRes = await client.query(
            `SELECT id, code, title FROM course WHERE institution_id = $1 ORDER BY id ASC LIMIT 2`,
            [instId]
          );
          if (seedCourseRes.rows[0]) {
            await client.query(
              `INSERT INTO course_exam_setting (
                 institution_id, course_id, assessment_type_id, passing_rule_id, grade_pattern_id,
                 grade_penalty_id, consider_for_sgpa, regular_fee, backlog_fee, exam_category, applicable_credits
               )
               VALUES ($1, $2, $3, $4, $5, $6, true, 350.00, 500.00, 'end_term', 4.0)
               ON CONFLICT (course_id, assessment_type_id) DO NOTHING`,
              [
                instId,
                seedCourseRes.rows[0].id,
                atRegRes.rows[0].id,
                passRuleRes.rows[0].id,
                gpAbsRes.rows[0].id,
                penaltyRes.rows[0].id,
              ]
            );
          }

          const rtRes = await client.query(
            `INSERT INTO result_template (institution_id, name, is_active)
             VALUES ($1, 'Standard Autonomous CIE (40) + ESE (60) Result Template', true)
             RETURNING id`,
            [instId]
          );
          await client.query(
            `INSERT INTO result_template_column (institution_id, template_id, seq, name, operation, operands)
             VALUES
               ($1, $2, 1, 'CIE Marks (40)', 'obtained_score', '["internal_marks"]'::jsonb),
               ($1, $2, 2, 'ESE Marks (60)', 'obtained_score', '["external_marks"]'::jsonb),
               ($1, $2, 3, 'Total (100)', 'sum', '["internal_marks","external_marks"]'::jsonb),
               ($1, $2, 4, 'Applied Grace', 'applied_grace_marks', '[]'::jsonb),
               ($1, $2, 5, 'Letter Grade', 'grade', '[]'::jsonb),
               ($1, $2, 6, 'Grade Points', 'grade_point', '[]'::jsonb),
               ($1, $2, 7, 'Pass / Fail Status', 'pass_with_grace', '[]'::jsonb)`,
            [instId, rtRes.rows[0].id]
          );

          await client.query(
            `INSERT INTO moderation_criteria (institution_id, name, config)
             VALUES ($1, 'VTU 3-Level Valuation (15% Difference Trigger)', '{"diff_pct_threshold":15,"sample_pct":20,"levels":[1,2,3],"final_rule":"nearest_two_average"}'::jsonb)`,
            [instId]
          );

          const qppRes = await client.query(
            `INSERT INTO question_paper_pattern (institution_id, name, total_marks, sections, is_active)
             VALUES (
               $1, 'Autonomous 60-Mark End-Semester Pattern (3 Sections)', 60.00,
               '[{"name":"Section A (Short Answer)","questions":5,"compulsory":5,"marks_each":2,"bloom_levels":[1,2]},{"name":"Section B (Analytical)","questions":5,"compulsory":4,"marks_each":5,"bloom_levels":[3,4]},{"name":"Section C (Case / Design)","questions":4,"compulsory":3,"marks_each":10,"bloom_levels":[5,6]}]'::jsonb,
               true
             ) RETURNING id`,
            [instId]
          );

          // 5. Assessment, Exam, Paper, Paper Set, Attempts, Hall Tickets, Seating, Booklets, Moderators
          const assessRes = await client.query(
            `INSERT INTO assessment (
               institution_id, exam_session_id, assessment_type_id, title, program_id, semester_no,
               faculty_can_add_exams, hall_ticket_fee_restriction, hall_ticket_template_id,
               marks_entry_until, answer_sheet_view_until, status, created_by
             )
             VALUES (
               $1, $2, $3, 'B.Tech Semester 1 End-Semester Assessment (Nov-Dec 2026)', $4, 1,
               true, true, $5,
               now() + interval '30 days', now() + interval '45 days', 'in_progress', $6
             ) RETURNING id`,
            [instId, sessionId, atRegRes.rows[0].id, progId, htTmpl.rows[0].id, userId]
          );
          const assessmentId = assessRes.rows[0].id;

          const emp1 = allEmpRes.rows[0];
          const modInternalRes = await client.query(
            `INSERT INTO exam_moderator (institution_id, person_id, is_external, organisation, course_ids, is_active, credentials_sent_at)
             VALUES ($1, $2, false, $3, $4::bigint[], true, now() - interval '3 days')
             RETURNING id`,
            [instId, emp1.person_id, c.name, seedCourseRes.rows[0] ? [seedCourseRes.rows[0].id] : []]
          );
          const modInternalId = modInternalRes.rows[0].id;

          // External University Moderator
          const extPersonRes = await client.query(
            `INSERT INTO person (institution_id, first_name, last_name, email, phone)
             VALUES ($1, 'Dr. Raghavendra', 'Kulkarni', 'raghavendra.external@vtu-moderator.edu.in', '+919845098765')
             RETURNING id`,
            [instId]
          );
          const modExternalRes = await client.query(
            `INSERT INTO exam_moderator (institution_id, person_id, is_external, organisation, course_ids, is_active, credentials_sent_at)
             VALUES ($1, $2, true, 'State Technological University Valuation Board', $3::bigint[], true, now() - interval '2 days')
             RETURNING id`,
            [instId, extPersonRes.rows[0].id, seedCourseRes.rows[0] ? [seedCourseRes.rows[0].id] : []]
          );
          const modExternalId = modExternalRes.rows[0].id;

          if (offeringId) {
            const examRes = await client.query(
              `INSERT INTO exam (
                 institution_id, term_id, name, category, scheme, mode, status, offering_id,
                 show_result_to_students, proctoring, requires_model_answer, created_by,
                 assessment_id, paper_setter_id, question_paper_pattern_id, is_active
               )
               VALUES (
                 $1, $2, 'CS101 End-Semester Autonomous Theory Exam', 'end_term', 'regular', 'offline', 'marking', $3,
                 true, false, true, $4, $5, $6, $7, true
               ) RETURNING id`,
              [instId, termId, offeringId, userId, assessmentId, emp1.person_id, qppRes.rows[0].id]
            );
            const autoExamId = examRes.rows[0].id;

            const paperRes = await client.query(
              `INSERT INTO exam_paper (institution_id, exam_id, offering_id, starts_at, duration_min, max_marks, pass_marks, settings)
               VALUES ($1, $2, $3, now() - interval '7 days', 180, 60.00, 24.00, '{"instructions":"Answer all compulsory questions as per pattern."}'::jsonb)
               RETURNING id`,
              [instId, autoExamId, offeringId]
            );
            const paperId = paperRes.rows[0].id;

            const setARes = await client.query(
              `INSERT INTO paper_set (institution_id, paper_id, label)
               VALUES ($1, $2, 'Set A')
               RETURNING id`,
              [instId, paperId]
            );

            await client.query(
              `INSERT INTO question_paper_review (institution_id, paper_set_id, reviewer_id, status, remarks, reviewed_at)
               VALUES ($1, $2, $3, 'approved', 'Verified Bloom taxonomy distribution and CO coverage across all 3 sections.', now() - interval '10 days')`,
              [instId, setARes.rows[0].id, emp1.person_id]
            );

            await client.query(
              `INSERT INTO exam_moderator_assignment (institution_id, exam_id, moderator_id, level, deadline, role)
               VALUES
                 ($1, $2, $3, 1, now() + interval '10 days', 'evaluator'),
                 ($1, $2, $4, 2, now() + interval '14 days', 'moderator')`,
              [instId, autoExamId, modInternalId, modExternalId]
            );

            await client.query(
              `INSERT INTO hall_invigilation (institution_id, exam_paper_id, hall_id, employee_id)
               VALUES ($1, $2, $3, $4)
               ON CONFLICT DO NOTHING`,
              [instId, paperId, hall1Res.rows[0].id, emp1.id]
            );

            const pktRes = await client.query(
              `INSERT INTO answer_sheet_packet (institution_id, exam_id, packet_no, moderator_id, sheet_count, is_locked, is_active)
               VALUES ($1, $2, 'PKT-CS101-01', $3, 2, false, true)
               RETURNING id`,
              [instId, autoExamId, modInternalId]
            );

            const scanFileRes = await client.query(
              `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
               VALUES ($1, $2, 'booklet_BC2026CS001_scanned.pdf', 'application/pdf', 524288, $3)
               RETURNING id`,
              [instId, `tenants/${instId}/autonomous_exam/booklet_BC2026CS001_scanned.pdf`, userId]
            );

            const st1 = allStudRows.rows[0];
            const st2 = allStudRows.rows[1] || st1;

            const att1Res = await client.query(
              `INSERT INTO exam_attempt (institution_id, paper_id, set_id, student_id, status, started_at, submitted_at, total_marks)
               VALUES ($1, $2, $3, $4, 'graded', now() - interval '7 days', now() - interval '7 days' + interval '3 hours', 52.00)
               RETURNING id`,
              [instId, paperId, setARes.rows[0].id, st1.id]
            );
            await client.query(
              `INSERT INTO seat_assignment (institution_id, attempt_id, hall_id, seat_row, seat_col)
               VALUES ($1, $2, $3, 1, 1)
               ON CONFLICT DO NOTHING`,
              [instId, att1Res.rows[0].id, hall1Res.rows[0].id]
            );
            await client.query(
              `INSERT INTO hall_ticket (institution_id, exam_id, student_id, eligible, block_reason, issued_at)
               VALUES ($1, $2, $3, true, NULL, now() - interval '9 days')
               ON CONFLICT (exam_id, student_id) DO NOTHING`,
              [instId, autoExamId, st1.id]
            );
            await client.query(
              `INSERT INTO answer_booklet (institution_id, attempt_id, barcode, dummy_no, evaluator_id, status, scan_file_id, packet_id, uploaded_at, annotations)
               VALUES (
                 $1, $2, $3, $4, $5, 'moderated', $6, $7, now() - interval '5 days',
                 '{"pages":16,"l1_marks":51,"l2_marks":52,"confirmed_marks":52,"notes":[{"page":2,"comment":"Well-structured proof"}]}'::jsonb
               )`,
              [
                instId,
                att1Res.rows[0].id,
                `BC-${shortName}-26-0001`,
                `DMY-${shortName}-9001`,
                modInternalId,
                scanFileRes.rows[0].id,
                pktRes.rows[0].id,
              ]
            );

            if (String(st2.id) !== String(st1.id)) {
              const att2Res = await client.query(
                `INSERT INTO exam_attempt (institution_id, paper_id, set_id, student_id, status, started_at, submitted_at, total_marks)
                 VALUES ($1, $2, $3, $4, 'graded', now() - interval '7 days', now() - interval '7 days' + interval '3 hours', 44.00)
                 RETURNING id`,
                [instId, paperId, setARes.rows[0].id, st2.id]
              );
              await client.query(
                `INSERT INTO seat_assignment (institution_id, attempt_id, hall_id, seat_row, seat_col)
                 VALUES ($1, $2, $3, 1, 2)
                 ON CONFLICT DO NOTHING`,
                [instId, att2Res.rows[0].id, hall1Res.rows[0].id]
              );
              await client.query(
                `INSERT INTO hall_ticket (institution_id, exam_id, student_id, eligible, block_reason, issued_at)
                 VALUES ($1, $2, $3, false, 'Unpaid semester tuition/exam fee balance', NULL)
                 ON CONFLICT (exam_id, student_id) DO NOTHING`,
                [instId, autoExamId, st2.id]
              );
              await client.query(
                `INSERT INTO answer_booklet (institution_id, attempt_id, barcode, dummy_no, evaluator_id, status, scan_file_id, packet_id, uploaded_at, annotations)
                 VALUES (
                   $1, $2, $3, $4, $5, 'marked', $6, $7, now() - interval '5 days',
                   '{"pages":16,"l1_marks":44,"confirmed_marks":44,"notes":[]}'::jsonb
                 )`,
                [
                  instId,
                  att2Res.rows[0].id,
                  `BC-${shortName}-26-0002`,
                  `DMY-${shortName}-9002`,
                  modInternalId,
                  scanFileRes.rows[0].id,
                  pktRes.rows[0].id,
                ]
              );

              await client.query(
                `INSERT INTO revaluation_request (institution_id, attempt_id, reason, status, old_marks, new_marks, re_evaluator_id, revised_marks, kind)
                 VALUES ($1, $2, 'Requesting recount and Section C Q11 re-evaluation', 'reviewed', 44.00, 48.00, $3, 48.00, 'revaluation')`,
                [instId, att2Res.rows[0].id, modExternalId]
              );
            }

            await client.query(
              `INSERT INTO marks_moderation (institution_id, exam_paper_id, moderator_id, method, params, applied_at)
               VALUES ($1, $2, $3, 'sample_review', '{"sample_pct":20,"remarks":"L1 and L2 marks within 15% tolerance"}'::jsonb, now() - interval '3 days')`,
              [instId, paperId, modExternalId]
            );

            await client.query(
              `INSERT INTO evaluation_remuneration (institution_id, moderator_id, exam_id, sheets_evaluated, rate, amount, paid_on)
               VALUES ($1, $2, $3, 2, 35.00, 70.00, CURRENT_DATE)`,
              [instId, modInternalId, autoExamId]
            );

            if (seedCourseRes.rows[0]) {
              await client.query(
                `INSERT INTO moderator_suggestion (institution_id, course_id, suggested_by, moderator_name, moderator_contact, status)
                 VALUES ($1, $2, $3, 'Dr. Meenakshi Sundaram', '{"email":"meenakshi@nitk.edu.in","phone":"+919845100200","organisation":"NIT Surathkal"}'::jsonb, 'accepted')`,
                [instId, seedCourseRes.rows[0].id, emp1.id]
              );
            }
          }

          // 6. Exam Form & Application
          const efRes = await client.query(
            `INSERT INTO exam_form (
               institution_id, exam_session_id, title, semester_type, includes,
               fee_applicable, fee_restriction, attendance_restriction,
               auto_select_subjects, lock_subject_selection, accepts_responses, is_active
             )
             VALUES (
               $1, $2, 'Nov-Dec 2026 Odd Semester Regular & Backlog Exam Form', 'odd',
               ARRAY['regular','backlog'], true, false, false, true, false, true, true
             ) RETURNING id`,
            [instId, sessionId]
          );
          const app1Res = await client.query(
            `INSERT INTO exam_form_application (
               institution_id, exam_form_id, student_id, status, fee_amount, acknowledged_offline, submitted_at
             )
             VALUES ($1, $2, $3, 'approved', 1500.00, true, now() - interval '12 days')
             RETURNING id`,
            [instId, efRes.rows[0].id, allStudRows.rows[0].id]
          );
          if (seedCourseRes.rows[0]) {
            await client.query(
              `INSERT INTO exam_form_course (institution_id, application_id, course_id, kind)
               VALUES ($1, $2, $3, 'regular')
               ON CONFLICT DO NOTHING`,
              [instId, app1Res.rows[0].id, seedCourseRes.rows[0].id]
            );
          }

          // 7. Published Exam Result, Ledger, Grade Card, Transcript & Workflows
          const wfResDef = await client.query(
            `INSERT INTO workflow_definition (institution_id, entity, name, steps)
             VALUES
               ($1, 'exam_result', 'COE Result Publication Approval Workflow', '[{"seq":1,"role_code":"coe"},{"seq":2,"role_code":"principal"}]'::jsonb),
               ($1, 'transcript_request', 'Official Transcript Verification Workflow', '[{"seq":1,"role_code":"coe"}]'::jsonb)
             RETURNING id`,
            [instId]
          );
          await client.query(
            `INSERT INTO approver_assignment (institution_id, module_code, subject_type, level, approver_user_id, is_active)
             VALUES
               ($1, 'autonomous_exam', 'exam_result', 1, $2, true),
               ($1, 'autonomous_exam', 'question_paper', 1, $2, true),
               ($1, 'autonomous_exam', 'transcript_request', 1, $2, true)`,
            [instId, userId]
          );

          const pubSlug = `${c.code.replace(/_/g, '-')}-nov-dec-2026-sem1`;
          const erRes = await client.query(
            `INSERT INTO exam_result (
               institution_id, exam_session_id, assessment_id, title, result_type_id,
               template_id, is_external, consider_for_sgpa, status, published_at, website_slug, is_active
             )
             VALUES (
               $1, $2, $3, 'B.Tech Semester 1 Regular Result — Nov-Dec 2026', $4,
               $5, true, true, 'published', now() - interval '2 days', $6, true
             ) RETURNING id`,
            [instId, sessionId, assessmentId, resTypeRow.rows[0]?.id || null, rtRes.rows[0].id, pubSlug]
          );
          const examResultId = erRes.rows[0].id;

          await client.query(
            `UPDATE course_result SET exam_result_id = $1, locked_at = NULL WHERE institution_id = $2 AND exam_result_id IS NULL`,
            [examResultId, instId]
          );
          await client.query(
            `UPDATE term_result SET exam_result_id = $1 WHERE institution_id = $2 AND exam_result_id IS NULL`,
            [examResultId, instId]
          );

          const ledgerRes = await client.query(
            `INSERT INTO result_ledger (institution_id, title, columns, is_active)
             VALUES (
               $1, 'B.Tech CSE 2026-27 Semester 1 Master Tabulation Ledger',
               '[{"key":"prn","label":"PRN"},{"key":"student_name","label":"Student Name"},{"key":"courses","label":"Course Grades"},{"key":"sgpa","label":"SGPA"},{"key":"cgpa","label":"CGPA"},{"key":"result","label":"Result"}]'::jsonb,
               true
             ) RETURNING id`,
            [instId]
          );
          await client.query(
            `INSERT INTO result_ledger_source (institution_id, ledger_id, exam_result_id, consider_backlog, only_these_students)
             VALUES ($1, $2, $3, true, false)
             ON CONFLICT DO NOTHING`,
            [instId, ledgerRes.rows[0].id, examResultId]
          );

          const gcsRes = await client.query(
            `INSERT INTO grade_card_structure (institution_id, academic_year_id, program_id, template_id, config)
             VALUES (
               $1, $2, $3, $4,
               '{"title":"B.Tech CBCS Semester Grade Card 2026-27","degree_grading_basis":"cgpa","show_graph":true,"parameters":["prn","student_name","sgpa","cgpa"],"arithmetic_functions":["sgpa","cgpa","percentage"]}'::jsonb
             ) RETURNING id`,
            [instId, ayId, progId, gcTmpl.rows[0].id]
          );
          await client.query(
            `INSERT INTO grade_card_issue (institution_id, structure_id, student_id, exam_result_id, serial_no, remark_ids, issued_on)
             VALUES ($1, $2, $3, $4, $5, $6::bigint[], CURRENT_DATE)
             ON CONFLICT (institution_id, serial_no) DO NOTHING`,
            [
              instId,
              gcsRes.rows[0].id,
              allStudRows.rows[0].id,
              examResultId,
              `GC-${shortName}-26-05001`,
              remarkRow.rows[0] ? [remarkRow.rows[0].id] : [],
            ]
          );

          await client.query(
            `INSERT INTO transcript_request (institution_id, student_id, kind, copies, workflow_instance_id, status)
             VALUES ($1, $2, 'transcript', 2, NULL, 'approved')`,
            [instId, allStudRows.rows[0].id]
          );

          // Ensure PRN and DOB exist on seeded demo students for Public Result PRN + DOB lookup
          await client.query(
            `UPDATE student
             SET prn = COALESCE(prn, 'PRN' || LPAD(id::text, 6, '0'))
             WHERE institution_id = $1`,
            [instId]
          );
          await client.query(
            `UPDATE person p
             SET date_of_birth = COALESCE(p.date_of_birth, '2006-05-15'::date)
             FROM student s
             WHERE s.person_id = p.id AND s.institution_id = $1`,
            [instId]
          );
        }
      }
    }

    // Cross-college LMS Collaboration Requests between demo_auto and demo_aff
    const demoCollegesRes = await client.query(
      `SELECT id, code FROM institution WHERE code IN ('demo_auto', 'demo_aff') ORDER BY code ASC`
    );
    if (demoCollegesRes.rows.length === 2) {
      const autoInst = demoCollegesRes.rows.find((r: any) => r.code === 'demo_auto');
      const affInst = demoCollegesRes.rows.find((r: any) => r.code === 'demo_aff');
      if (autoInst && affInst) {
        const exCollab = await client.query(
          `SELECT COUNT(*)::int AS cnt
           FROM lms_collaboration_request
           WHERE sender_institution_id IN ($1, $2) AND receiver_institution_id IN ($1, $2)`,
          [autoInst.id, affInst.id]
        );
        if (exCollab.rows[0].cnt === 0) {
          const autoCourse = await client.query(
            `SELECT id FROM lms_course WHERE institution_id = $1 ORDER BY id ASC LIMIT 1`,
            [autoInst.id]
          );
          const affCourse = await client.query(
            `SELECT id FROM lms_course WHERE institution_id = $1 ORDER BY id ASC LIMIT 1`,
            [affInst.id]
          );
          if (autoCourse.rows[0]) {
            await client.query(
              `INSERT INTO lms_collaboration_request (sender_institution_id, receiver_institution_id, lms_course_id, status, decided_at)
               VALUES ($1, $2, $3, 'approved', now() - interval '1 day')`,
              [autoInst.id, affInst.id, autoCourse.rows[0].id]
            );
          }
          if (affCourse.rows[0]) {
            await client.query(
              `INSERT INTO lms_collaboration_request (sender_institution_id, receiver_institution_id, lms_course_id, status)
               VALUES ($1, $2, $3, 'pending')`,
              [affInst.id, autoInst.id, affCourse.rows[0].id]
            );
          }
        }
      }
    }

    console.log('Demo colleges seeded successfully: demo-auto.localhost and demo-aff.localhost');
  } finally {
    client.release();
  }
}

if (process.argv[1]?.includes('seed')) {
  seedDemoColleges()
    .then(() => closePools())
    .catch((err) => {
      console.error('Seeding failed:', err);
      process.exit(1);
    });
}
