import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { withPlatformTransaction, withTenantTransaction, closePools } from '@campus-erp/db';
import { AppModule } from '../src/app.module.js';
import { renderDocumentTemplateToPdf } from '../../worker/dist/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';
const BASE = '/api/v1/website-integration';
const HOST_A = 'webint-a.test';
const HOST_B = 'webint-b.test';

async function cleanupWebsiteIntegrationColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_webint_a', 'test_webint_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM notification WHERE institution_id = ANY($1)');
  await del('DELETE FROM grievance_update WHERE institution_id = ANY($1)');
  await del('DELETE FROM grievance WHERE institution_id = ANY($1)');
  await del('DELETE FROM meeting WHERE institution_id = ANY($1)');
  await del('DELETE FROM committee_member WHERE institution_id = ANY($1)');
  await del('DELETE FROM committee WHERE institution_id = ANY($1)');
  await del('DELETE FROM feedback_action WHERE institution_id = ANY($1)');
  await del('DELETE FROM feedback_response WHERE institution_id = ANY($1)');
  await del('DELETE FROM feedback_survey WHERE institution_id = ANY($1)');
  await del('DELETE FROM feedback_type WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_rating WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_content WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_module WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_course WHERE institution_id = ANY($1)');
  await del('DELETE FROM faculty_achievement WHERE institution_id = ANY($1)');
  await del('DELETE FROM alumnus WHERE institution_id = ANY($1)');
  await del('DELETE FROM library_copy WHERE institution_id = ANY($1)');
  await del('DELETE FROM library_title WHERE institution_id = ANY($1)');
  await del('DELETE FROM notice WHERE institution_id = ANY($1)');
  await del('DELETE FROM event WHERE institution_id = ANY($1)');
  await del('DELETE FROM website_widget WHERE institution_id = ANY($1)');
  await del('DELETE FROM api_allowed_origin WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
  await del('DELETE FROM lookup_value WHERE institution_id = ANY($1)');
  await del('DELETE FROM student WHERE institution_id = ANY($1)');
  await del('DELETE FROM employee WHERE institution_id = ANY($1)');
  await del('DELETE FROM program WHERE institution_id = ANY($1)');
  await del('DELETE FROM department WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_year WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution_profile WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_module_access WHERE institution_id = ANY($1)');
  await del('DELETE FROM role_permission WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_role WHERE institution_id = ANY($1)');
  await del('DELETE FROM role WHERE institution_id = ANY($1)');
  await del('DELETE FROM app_user WHERE institution_id = ANY($1)');
  await del('DELETE FROM person WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_module WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_domain WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution WHERE id = ANY($1)');
}

describe('Prompt 17: Website Integration (website_integration) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;
  let deptAId: string;
  let ayAId: string;
  let activeFacultyEmpAId: string;
  let departedFacultyEmpAId: string;
  let nonTeachingEmpAId: string;
  let student1AId: string;
  let student2AId: string;

  let adminAToken: string;
  let webmasterToken: string;
  let viewerToken: string;
  let restrictedToken: string;
  let adminBToken: string;

  const createdA: Record<string, any> = {};
  const createdB: Record<string, any> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test, token = adminBToken) =>
    req.set('Host', HOST_B).set('Authorization', `Bearer ${token}`);
  const pubA = (req: request.Test) => req.set('Host', HOST_A);
  const pubB = (req: request.Test) => req.set('Host', HOST_B);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);
    let adminAUserId = '';
    let webmasterUserId = '';
    let viewerUserId = '';
    let restrictedUserId = '';
    let adminBUserId = '';

    await withPlatformTransaction(async ({ query }) => {
      await cleanupWebsiteIntegrationColleges(query);

      // ----------------- COLLEGE A (starts with website_integration OFF by default) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_webint_a', 'Website Integration Autonomous College A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);

      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code, website, email)
         VALUES ($1, 'WIACA', 'AISHE-C-99001', 'https://www.college-a.ac.in', 'info@college-a.ac.in')`,
        [collegeAId]
      );

      const ayA = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeAId]
      );
      ayAId = String(ayA.rows[0].id);

      const dA = await query(
        `INSERT INTO department (institution_id, code, name, kind)
         VALUES ($1, 'CSE', 'Computer Science & Engineering', 'academic') RETURNING id`,
        [collegeAId]
      );
      deptAId = String(dA.rows[0].id);

      await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BTECH-CSE', 'B.Tech Computer Science', 'ug', 8, 120, true)`,
        [collegeAId, deptAId]
      );

      // Admin A (also active teaching faculty)
      const pAdminA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, phone)
         VALUES ($1, 'Raghav', 'Subramanian', 'admin@webint-a.test', '+91 9900112233') RETURNING id`,
        [collegeAId]
      );
      const uAdminA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@webint-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAdminA.rows[0].id, pwHash]
      );
      adminAUserId = String(uAdminA.rows[0].id);

      const eActiveFac = await query(
        `INSERT INTO employee (
           institution_id, person_id, employee_code, department_id, designation, staff_type,
           joined_on, bank_details, pf_number, alt_otp_email
         )
         VALUES (
           $1, $2, 'FAC-PUB-01', $3, 'Professor & Head', 'teaching',
           '2019-06-01', '{"account_no":"SECRET999888"}'::jsonb, 'PF-SECRET-777', 'private-otp@secret.example'
         )
         RETURNING id`,
        [collegeAId, pAdminA.rows[0].id, deptAId]
      );
      activeFacultyEmpAId = String(eActiveFac.rows[0].id);

      // Departed teaching faculty (left_on set -> MUST NOT appear in public faculty_profile widget!)
      const pLeftFac = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Former', 'DepartedProfessor', 'former@webint-a.test') RETURNING id`,
        [collegeAId]
      );
      const eLeftFac = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on, left_on)
         VALUES ($1, $2, 'FAC-LEFT-02', $3, 'Former Professor', 'teaching', '2018-01-01', '2025-05-31') RETURNING id`,
        [collegeAId, pLeftFac.rows[0].id, deptAId]
      );
      departedFacultyEmpAId = String(eLeftFac.rows[0].id);

      // Non-teaching staff (MUST NOT appear in public faculty_profile widget!)
      const pNonTeach = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Internal', 'OfficeClerk', 'clerk@webint-a.test') RETURNING id`,
        [collegeAId]
      );
      const eNonTeach = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'STF-NT-03', $3, 'Accounts Clerk', 'non_teaching', '2021-01-01') RETURNING id`,
        [collegeAId, pNonTeach.rows[0].id, deptAId]
      );
      nonTeachingEmpAId = String(eNonTeach.rows[0].id);

      // Two students for Alumni Portal test (one mentor-willing, one private/not mentor-willing)
      const pStu1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, phone)
         VALUES ($1, 'Ananya', 'PublicMentor', 'ananya@alumni.test', '+91 9811111111') RETURNING id`,
        [collegeAId]
      );
      const s1 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, status)
         VALUES ($1, $2, 'ADM-WI-001', 'passed_out') RETURNING id`,
        [collegeAId, pStu1.rows[0].id]
      );
      student1AId = String(s1.rows[0].id);

      const pStu2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, phone)
         VALUES ($1, 'Hidden', 'PrivateAlumnus', 'hidden@alumni.test', '+91 9822222222') RETURNING id`,
        [collegeAId]
      );
      const s2 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, status)
         VALUES ($1, $2, 'ADM-WI-002', 'passed_out') RETURNING id`,
        [collegeAId, pStu2.rows[0].id]
      );
      student2AId = String(s2.rows[0].id);

      // Roles & Users for College A
      const rAdminA = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'college_admin', 'College admin') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeAId, adminAUserId, rAdminA.rows[0].id]
      );
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'website_integration.%'`,
        [collegeAId, rAdminA.rows[0].id]
      );

      // Webmaster (CRUD + export/import on widgets & origins, NO settings.configure)
      const pWeb = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Kiran', 'Webmaster', 'webmaster@webint-a.test') RETURNING id`,
        [collegeAId]
      );
      const uWeb = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'webmaster@webint-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pWeb.rows[0].id, pwHash]
      );
      webmasterUserId = String(uWeb.rows[0].id);
      const rWeb = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'webmaster', 'Campus Webmaster') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeAId, webmasterUserId, rWeb.rows[0].id]
      );
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission
         WHERE code LIKE 'website_integration.%' AND code <> 'website_integration.settings.configure'`,
        [collegeAId, rWeb.rows[0].id]
      );

      // Read-Only Viewer
      const pView = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Divya', 'Viewer', 'viewer@webint-a.test') RETURNING id`,
        [collegeAId]
      );
      const uView = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'viewer@webint-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pView.rows[0].id, pwHash]
      );
      viewerUserId = String(uView.rows[0].id);
      const rView = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'web_viewer', 'Website Viewer') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeAId, viewerUserId, rView.rows[0].id]
      );
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'website_integration.%.view'`,
        [collegeAId, rView.rows[0].id]
      );

      // Restricted User
      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Manoj', 'HostelClerk', 'restricted@webint-a.test') RETURNING id`,
        [collegeAId]
      );
      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'restricted@webint-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pRest.rows[0].id, pwHash]
      );
      restrictedUserId = String(uRest.rows[0].id);
      const rRest = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'no_webint_role', 'No WebInt Role') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeAId, restrictedUserId, rRest.rows[0].id]
      );

      // Seed BOTH published/public AND unpublished/draft/private/sensitive rows in College A for Business Rule 2!
      // 1. Notices: 1 published public, 1 pending_approval, 1 private role-scoped, 1 expired
      await query(
        `INSERT INTO notice (institution_id, category, title, body, audience, status, published_at, expires_at)
         VALUES
           ($1, 'Academic', 'Published Public Convocation Notice 2026', 'Open convocation ceremony schedule.', '{"all":true}'::jsonb, 'published', now() - interval '1 day', now() + interval '30 days'),
           ($1, 'Draft', 'Unpublished Pending Approval Notice', 'Internal draft.', '{"all":true}'::jsonb, 'pending_approval', NULL, NULL),
           ($1, 'Internal', 'Confidential Faculty Senate Memo', 'Restricted to faculty only.', '{"roles":["faculty"]}'::jsonb, 'published', now() - interval '1 day', NULL),
           ($1, 'Expired', 'Expired Old Circular 2024', 'Expired notice.', '{"all":true}'::jsonb, 'published', now() - interval '60 days', now() - interval '5 days')`,
        [collegeAId]
      );

      // 2. Events: 1 approved planned alumni symposium, 1 pending approval, 1 cancelled
      await query(
        `INSERT INTO event (institution_id, department_id, category, title, description, starts_at, ends_at, venue, status, approval_status)
         VALUES
           ($1, $2, 'Alumni Conclave', 'Approved Public Alumni & Tech Summit 2026', 'Open institute conclave.', now() + interval '7 days', now() + interval '8 days', 'Main Auditorium', 'planned', 'approved'),
           ($1, $2, 'Workshop', 'Unapproved Draft Workshop', 'Awaiting approval.', now() + interval '10 days', now() + interval '11 days', 'Lab 2', 'planned', 'pending'),
           ($1, $2, 'Seminar', 'Cancelled Guest Seminar', 'Cancelled event.', now() + interval '12 days', now() + interval '13 days', 'Hall B', 'cancelled', 'approved')`,
        [collegeAId, deptAId]
      );

      // 3. LMS / Online Courses: 1 published public, 1 unpublished draft, 1 internal-only ('institute')
      const pubCourse = await query(
        `INSERT INTO lms_course (institution_id, title, description, owner_id, is_published, visibility, public_slug, self_enrol)
         VALUES ($1, 'Published Public Cloud Computing MOOC', 'Open public course', $2, true, 'public', 'test-webint-a-cloud-mooc', true)
         RETURNING id`,
        [collegeAId, activeFacultyEmpAId]
      );
      await query(
        `INSERT INTO lms_course (institution_id, title, description, owner_id, is_published, visibility)
         VALUES
           ($1, 'Unpublished Draft Quantum Course', 'Draft course', $2, false, 'public'),
           ($1, 'Internal Only Semester Course', 'Institute-only visibility', $2, true, 'institute')`,
        [collegeAId, activeFacultyEmpAId]
      );
      const lmsMod = await query(
        `INSERT INTO lms_module (institution_id, lms_course_id, seq, title)
         VALUES ($1, $2, 1, 'Module 1: Distributed Systems') RETURNING id`,
        [collegeAId, pubCourse.rows[0].id]
      );
      await query(
        `INSERT INTO lms_content (institution_id, module_id, seq, kind, title, approval_status)
         VALUES
           ($1, $2, 1, 'video', 'Approved Public Video Lecture', 'approved'),
           ($1, $2, 2, 'document', 'Unapproved Draft Lesson Notes', 'draft')`,
        [collegeAId, lmsMod.rows[0].id]
      );
      await query(
        `INSERT INTO lms_rating (institution_id, lms_course_id, person_id, rating, comment)
         VALUES ($1, $2, $3, 5, 'Excellent public MOOC')`,
        [collegeAId, pubCourse.rows[0].id, pStu1.rows[0].id]
      );

      // 4. Feedback Analysis: 1 public unblocked survey, 1 private (analysis_public = false), 1 blocked (is_blocked = true)
      const fbType = await query(
        `INSERT INTO feedback_type (institution_id, name, stakeholder)
         VALUES ($1, 'Teaching-Learning Curriculum Feedback', 'student') RETURNING id`,
        [collegeAId]
      );
      const pubSurvey = await query(
        `INSERT INTO feedback_survey (institution_id, type_id, title, analysis_public, is_blocked)
         VALUES ($1, $2, 'Public NAAC Teaching-Learning Feedback 2026', true, false) RETURNING id`,
        [collegeAId, fbType.rows[0].id]
      );
      await query(
        `INSERT INTO feedback_survey (institution_id, type_id, title, analysis_public, is_blocked)
         VALUES
           ($1, $2, 'Private Internal Faculty Appraisal Survey', false, false),
           ($1, $2, 'Blocked Suspended Feedback Survey', true, true)`,
        [collegeAId, fbType.rows[0].id]
      );
      await query(
        `INSERT INTO feedback_response (institution_id, survey_id, respondent_person_id, answers)
         VALUES
           ($1, $2, $3, '{"q1": 4.5, "q2": 4.9}'::jsonb),
           ($1, $2, $4, '{"q1": 4.7, "q2": 4.7}'::jsonb)`,
        [collegeAId, pubSurvey.rows[0].id, pStu1.rows[0].id, pStu2.rows[0].id]
      );
      await query(
        `INSERT INTO feedback_action (institution_id, survey_id, action_taken, done_on)
         VALUES ($1, $2, 'Upgraded smart classrooms and open lab hours.', '2026-08-01')`,
        [collegeAId, pubSurvey.rows[0].id]
      );

      // 5. Faculty Achievements: 1 approved, 1 pending review (pending MUST NOT leak!)
      await query(
        `INSERT INTO faculty_achievement (institution_id, employee_id, kind, title, organisation, from_date, status)
         VALUES
           ($1, $2, 'patent', 'Approved Smart Grid IoT Patent', 'Indian Patent Office', '2026-02-10', 'approved'),
           ($1, $2, 'publication', 'Unverified Pending Draft Paper', 'Preprint', '2026-05-01', 'pending')`,
        [collegeAId, activeFacultyEmpAId]
      );

      // 6. Committees & Meetings: 1 public committee (with 1 completed meeting & 1 cancelled meeting), 1 private committee
      const pubComm = await query(
        `INSERT INTO committee (institution_id, academic_year_id, name, purpose, handles_grievances, is_public)
         VALUES ($1, $2, 'Public Statutory Grievance & IQAC Committee', 'Public statutory body', true, true) RETURNING id`,
        [collegeAId, ayAId]
      );
      createdA.publicCommitteeId = String(pubComm.rows[0].id);
      await query(
        `INSERT INTO committee (institution_id, academic_year_id, name, purpose, handles_grievances, is_public)
         VALUES ($1, $2, 'Confidential Disciplinary Vigilance Panel', 'Internal closed panel', false, false)`,
        [collegeAId, ayAId]
      );
      await query(
        `INSERT INTO committee_member (institution_id, committee_id, person_id, role)
         VALUES ($1, $2, $3, 'chair')`,
        [collegeAId, pubComm.rows[0].id, pAdminA.rows[0].id]
      );
      await query(
        `INSERT INTO meeting (institution_id, committee_id, title, scheduled_at, mode, status, minutes)
         VALUES
           ($1, $2, 'Published IQAC Review Session', now() - interval '5 days', 'in_person', 'completed', 'Approved annual quality benchmarks.'),
           ($1, $2, 'Cancelled Internal Reschedule Slot', now() + interval '3 days', 'online', 'cancelled', 'Should never appear publicly')`,
        [collegeAId, pubComm.rows[0].id]
      );

      // 7. Existing private grievance (MUST NEVER be listed in public grievance_portal feed!)
      await query(
        `INSERT INTO grievance (institution_id, ticket_no, raised_by, stakeholder, category, subject, description, status)
         VALUES ($1, 'GRV-PRIVATE-SECRET-01', $2, 'student', 'Hostel', 'Confidential Hostel Complaint', 'Private student issue', 'in_progress')`,
        [collegeAId, pStu1.rows[0].id]
      );

      // 8. Alumni: 1 mentor-willing, 1 private (is_mentor_willing = false)
      await query(
        `INSERT INTO alumnus (institution_id, student_id, current_org, designation, city, is_mentor_willing)
         VALUES
           ($1, $2, 'Tata Elxsi', 'Lead Embedded Architect', 'Bengaluru', true),
           ($1, $3, 'Stealth Startup', 'Private Engineer', 'Mumbai', false)`,
        [collegeAId, student1AId, student2AId]
      );

      // 9. Library OPAC: 1 title with 1 available copy, 1 issued copy, and 1 discarded copy
      const lt = await query(
        `INSERT INTO library_title (institution_id, title, authors, isbn, publisher, medium, resource_type, category, department_id)
         VALUES ($1, 'Compilers and Modern Language Runtimes', 'S. Narayanan', '978-93-5555-101-2', 'Orient Academic', 'book', 'book', 'Systems', $2)
         RETURNING id`,
        [collegeAId, deptAId]
      );
      await query(
        `INSERT INTO library_copy (institution_id, title_id, accession_no, shelf, status)
         VALUES
           ($1, $2, 'TSTA-OPAC-001', 'CSE-R1-S2', 'available'),
           ($1, $2, 'TSTA-OPAC-002', 'CSE-R1-S2', 'issued'),
           ($1, $2, 'TSTA-OPAC-003', 'ARCHIVE', 'discarded')`,
        [collegeAId, lt.rows[0].id]
      );

      // ----------------- COLLEGE B (Affiliated college with website_integration ON) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_webint_b', 'Website Integration Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled) VALUES ($1, 'website_integration', true)`,
        [collegeBId]
      );

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'padma', 'AdminB', 'admin@webint-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@webint-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );
      adminBUserId = String(uAdminB.rows[0].id);

      const rAdminB = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'college_admin', 'College admin') RETURNING id`,
        [collegeBId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeBId, adminBUserId, rAdminB.rows[0].id]
      );
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'website_integration.%'`,
        [collegeBId, rAdminB.rows[0].id]
      );
    });

    const allWebIntPerms = await withPlatformTransaction(async ({ query }) => {
      const r = await query(`SELECT code FROM permission WHERE code LIKE 'website_integration.%'`);
      return r.rows.map((x: any) => x.code as string);
    });

    const sign = (userId: string, institutionId: string, roles: string[], permissions: string[]) =>
      jwt.sign({ userId, sub: userId, institutionId, roles, permissions }, JWT_SECRET, { expiresIn: '2h' });

    adminAToken = sign(adminAUserId, collegeAId, ['College admin'], allWebIntPerms);
    webmasterToken = sign(
      webmasterUserId,
      collegeAId,
      ['Campus Webmaster'],
      allWebIntPerms.filter((c) => c !== 'website_integration.settings.configure')
    );
    viewerToken = sign(
      viewerUserId,
      collegeAId,
      ['Website Viewer'],
      allWebIntPerms.filter((c) => c.endsWith('.view'))
    );
    restrictedToken = sign(restrictedUserId, collegeAId, ['No WebInt Role'], ['workspace.notice.view']);
    adminBToken = sign(adminBUserId, collegeBId, ['College admin'], allWebIntPerms);

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupWebsiteIntegrationColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCH & NAVIGATION HIDING
  // =========================================================================

  it('hides website_integration from navigation and returns 403 MODULE_DISABLED on admin and public endpoints when switched off', async () => {
    const ovOff = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(ovOff.status).toBe(403);
    expect(ovOff.body.code).toBe('MODULE_DISABLED');

    const pubOff = await pubA(
      request(app.getHttpServer())
        .get(`${BASE}/public/widgets/ww_nonexistent`)
        .set('Origin', 'https://www.college-a.ac.in')
    );
    expect(pubOff.status).toBe(403);
    expect(pubOff.body.code).toBe('MODULE_DISABLED');

    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const codesOff = (navOff.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOff).not.toContain('website_integration');

    // Switch website_integration ON for College A
    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'website_integration', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const wiNav = (navOn.body.suites || [])
      .flatMap((s: any) => s.modules)
      .find((m: any) => m.code === 'website_integration');
    expect(wiNav).toBeDefined();
    expect(wiNav.path).toBe('/website-integration');

    const ovOn = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(ovOn.status).toBe(200);
    expect(ovOn.body.integrationCatalog.length).toBe(10);
  });

  // =========================================================================
  // 2. ROLE-BASED PERMISSION MATRIX
  // =========================================================================

  it('enforces role-based permissions across College Admin, Webmaster, Read-Only Viewer and Restricted roles', async () => {
    const restRes = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), restrictedToken);
    expect(restRes.status).toBe(403);

    const restOrigins = await asA(request(app.getHttpServer()).get(`${BASE}/allowed-origins`), restrictedToken);
    expect(restOrigins.status).toBe(403);

    const viewRead = await asA(request(app.getHttpServer()).get(`${BASE}/widgets`), viewerToken);
    expect(viewRead.status).toBe(200);

    const viewWrite = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/widgets`)
        .send({ kind: 'news_events', title: 'Unauthorized Widget' }),
      viewerToken
    );
    expect(viewWrite.status).toBe(403);

    const viewOriginWrite = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/allowed-origins`)
        .send({ kind: 'domain', value: 'unauthorized.college-a.ac.in' }),
      viewerToken
    );
    expect(viewOriginWrite.status).toBe(403);

    // Webmaster lacks website_integration.settings.configure -> denied on POST /templates
    const webmasterTmpl = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/templates`)
        .send({ name: 'Unauthorized Template Edit' }),
      webmasterToken
    );
    expect(webmasterTmpl.status).toBe(403);
  });

  // =========================================================================
  // 3. PROVISION ALL 10 STANDARD INTEGRATIONS + BUSINESS RULE 1 (TOKEN & ALLOWED DOMAINS)
  // =========================================================================

  it('provisions all 10 standard website widgets and enforces Business Rule 1 (unique public token + renders only on allowed domains)', async () => {
    const prov = await asA(request(app.getHttpServer()).post(`${BASE}/provision-defaults`), webmasterToken);
    expect(prov.status).toBe(201);
    expect(prov.body.provisioned_count).toBe(10);

    const byKind: Record<string, any> = {};
    for (const w of prov.body.created_widgets) {
      expect(w.public_token).toMatch(/^ww_/);
      expect(w.iframe_snippet).toContain(w.public_token);
      expect(w.script_snippet).toContain(w.public_token);
      byKind[w.kind] = w;
    }
    createdA.widgetsByKind = byKind;

    const newsToken = byKind.news_events.public_token;

    // 1. Before any domain is added to api_allowed_origin -> MUST fail with 403 WIDGET_DOMAIN_NOT_ALLOWED
    const beforeWhitelist = await pubA(
      request(app.getHttpServer())
        .get(`${BASE}/public/widgets/${newsToken}`)
        .set('Origin', 'https://www.college-a.ac.in')
    );
    expect(beforeWhitelist.status).toBe(403);
    expect(beforeWhitelist.body.code).toBe('WIDGET_DOMAIN_NOT_ALLOWED');

    // 2. Register allowed domains (exact + wildcard subdomain) for College A, and College B's own domain in College B
    const domExact = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/allowed-origins`)
        .send({ kind: 'domain', value: 'https://WWW.College-A.ac.in/home' }),
      webmasterToken
    );
    expect(domExact.status).toBe(201);
    expect(domExact.body.value).toBe('www.college-a.ac.in');
    createdA.originExactId = domExact.body.id;

    // Duplicate domain registration in College A -> 409 ALLOWED_ORIGIN_EXISTS
    const dupDom = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/allowed-origins`)
        .send({ kind: 'domain', value: 'www.college-a.ac.in' }),
      webmasterToken
    );
    expect(dupDom.status).toBe(409);
    expect(dupDom.body.code).toBe('ALLOWED_ORIGIN_EXISTS');

    const domWild = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/allowed-origins`)
        .send({ kind: 'domain', value: '*.college-a.ac.in' }),
      webmasterToken
    );
    expect(domWild.status).toBe(201);
    createdA.originWildId = domWild.body.id;

    const domB = await asB(
      request(app.getHttpServer())
        .post(`${BASE}/allowed-origins`)
        .send({ kind: 'domain', value: 'www.college-b.ac.in' })
    );
    expect(domB.status).toBe(201);
    createdB.originId = domB.body.id;

    // 3. Missing Origin/Referer header -> 403 WIDGET_DOMAIN_NOT_ALLOWED
    const noOrigin = await pubA(request(app.getHttpServer()).get(`${BASE}/public/widgets/${newsToken}`));
    expect(noOrigin.status).toBe(403);
    expect(noOrigin.body.code).toBe('WIDGET_DOMAIN_NOT_ALLOWED');

    // 4. Untrusted third-party domain -> 403 WIDGET_DOMAIN_NOT_ALLOWED
    const evilOrigin = await pubA(
      request(app.getHttpServer())
        .get(`${BASE}/public/widgets/${newsToken}`)
        .set('Origin', 'https://phishing-clone.example.org')
    );
    expect(evilOrigin.status).toBe(403);
    expect(evilOrigin.body.code).toBe('WIDGET_DOMAIN_NOT_ALLOWED');

    // 5. College B's whitelisted domain trying to embed College A's widget -> 403 WIDGET_DOMAIN_NOT_ALLOWED
    const crossCollegeDomain = await pubA(
      request(app.getHttpServer())
        .get(`${BASE}/public/widgets/${newsToken}`)
        .set('Origin', 'https://www.college-b.ac.in')
    );
    expect(crossCollegeDomain.status).toBe(403);
    expect(crossCollegeDomain.body.code).toBe('WIDGET_DOMAIN_NOT_ALLOWED');

    // 6. Whitelisted exact domain -> 200 OK + CSP frame-ancestors header!
    const okExact = await pubA(
      request(app.getHttpServer())
        .get(`${BASE}/public/widgets/${newsToken}`)
        .set('Origin', 'https://www.college-a.ac.in')
    );
    expect(okExact.status).toBe(200);
    expect(okExact.headers['access-control-allow-origin']).toBe('https://www.college-a.ac.in');
    expect(okExact.headers['content-security-policy']).toContain('frame-ancestors');
    expect(okExact.headers['content-security-policy']).toContain('www.college-a.ac.in');

    // 7. Whitelisted wildcard subdomain via Referer + embed.js script loader -> 200 OK
    const okSubdomainScript = await pubA(
      request(app.getHttpServer())
        .get(`${BASE}/public/widgets/${newsToken}/embed.js`)
        .set('Referer', 'https://iqac.college-a.ac.in/campus-updates')
    );
    expect(okSubdomainScript.status).toBe(200);
    expect(okSubdomainScript.headers['content-type']).toContain('application/javascript');
    expect(okSubdomainScript.text).toContain(newsToken);

    // 8. Token rotation immediately invalidates old token; pausing widget also blocks rendering
    const customW = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/widgets`)
        .send({ kind: 'online_admission', title: 'UG Admission Embed Widget', is_active: true }),
      webmasterToken
    );
    expect(customW.status).toBe(201);
    const oldTok = customW.body.public_token;

    const rotated = await asA(
      request(app.getHttpServer()).post(`${BASE}/widgets/${customW.body.id}/regenerate-token`),
      webmasterToken
    );
    expect(rotated.status).toBe(201);
    expect(rotated.body.public_token).not.toBe(oldTok);

    const oldTokAttempt = await pubA(
      request(app.getHttpServer())
        .get(`${BASE}/public/widgets/${oldTok}`)
        .set('Origin', 'https://www.college-a.ac.in')
    );
    expect(oldTokAttempt.status).toBe(404);
    expect(oldTokAttempt.body.code).toBe('WIDGET_NOT_FOUND');

    await asA(
      request(app.getHttpServer()).put(`${BASE}/widgets/${customW.body.id}`).send({ is_active: false }),
      webmasterToken
    );
    const pausedAttempt = await pubA(
      request(app.getHttpServer())
        .get(`${BASE}/public/widgets/${rotated.body.public_token}`)
        .set('Origin', 'https://www.college-a.ac.in')
    );
    expect(pausedAttempt.status).toBe(404);
    expect(pausedAttempt.body.code).toBe('WIDGET_NOT_FOUND');

    // Clean up disposable custom widget via bulk-delete
    const bulkDel = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/widgets/bulk-delete`)
        .send({ ids: [customW.body.id] }),
      webmasterToken
    );
    expect(bulkDel.status).toBe(201);
    expect(bulkDel.body.deleted).toBe(1);
  });

  // =========================================================================
  // 4. BUSINESS RULE 2: WIDGETS READ ONLY PUBLISHED, PUBLIC DATA ACROSS ALL 10 PORTALS
  // =========================================================================

  it('enforces Business Rule 2 (widgets read strictly published, public data and never leak draft, private, internal or PII rows)', async () => {
    const w = createdA.widgetsByKind;
    const render = (token: string, qs = '') =>
      pubA(
        request(app.getHttpServer())
          .get(`${BASE}/public/widgets/${token}${qs}`)
          .set('Origin', 'https://www.college-a.ac.in')
      );

    // 1. Latest News & Events (news_events)
    const newsRes = await render(w.news_events.public_token);
    expect(newsRes.status).toBe(200);
    const noticeTitles = newsRes.body.data.notices.map((n: any) => n.title);
    expect(noticeTitles).toContain('Published Public Convocation Notice 2026');
    expect(noticeTitles).not.toContain('Unpublished Pending Approval Notice');
    expect(noticeTitles).not.toContain('Confidential Faculty Senate Memo');
    expect(noticeTitles).not.toContain('Expired Old Circular 2024');

    const eventTitles = newsRes.body.data.events.map((e: any) => e.title);
    expect(eventTitles).toContain('Approved Public Alumni & Tech Summit 2026');
    expect(eventTitles).not.toContain('Unapproved Draft Workshop');
    expect(eventTitles).not.toContain('Cancelled Guest Seminar');

    // 2. Institute Online Courses (online_courses) & LMS Login (lms_login)
    const coursesRes = await render(w.online_courses.public_token);
    expect(coursesRes.status).toBe(200);
    const courseTitles = coursesRes.body.data.courses.map((c: any) => c.title);
    expect(courseTitles).toEqual(['Published Public Cloud Computing MOOC']);
    expect(coursesRes.body.data.courses[0].approved_lessons_count).toBe(1); // draft lesson excluded!
    expect(coursesRes.body.data.courses[0].avg_rating).toBe('5.00');

    const lmsLoginRes = await render(w.lms_login.public_token);
    expect(lmsLoginRes.status).toBe(200);
    expect(lmsLoginRes.body.data.featured_published_courses.length).toBe(1);

    // 3. Teaching Learning Feedback and Analysis (feedback_analysis)
    const fbRes = await render(w.feedback_analysis.public_token);
    expect(fbRes.status).toBe(200);
    const surveyTitles = fbRes.body.data.surveys.map((s: any) => s.title);
    expect(surveyTitles).toEqual(['Public NAAC Teaching-Learning Feedback 2026']);
    expect(fbRes.body.data.surveys[0].responses_count).toBe(2);
    expect(fbRes.body.data.surveys[0].average_rating).toBe('4.70');
    expect(fbRes.body.data.surveys[0].answers).toBeUndefined();
    expect(JSON.stringify(fbRes.body)).not.toContain('Private Internal Faculty Appraisal Survey');
    expect(JSON.stringify(fbRes.body)).not.toContain('Blocked Suspended Feedback Survey');

    // 4. Latest Faculty Profile (faculty_profile)
    const facRes = await render(w.faculty_profile.public_token);
    expect(facRes.status).toBe(200);
    const facNames = facRes.body.data.faculty.map((f: any) => f.display_name);
    expect(facNames).toContain('Raghav Subramanian');
    expect(facNames).not.toContain('Former DepartedProfessor');
    expect(facNames).not.toContain('Internal OfficeClerk');
    const achTitles = facRes.body.data.faculty[0].approved_achievements.map((a: any) => a.title);
    expect(achTitles).toEqual(['Approved Smart Grid IoT Patent']);
    const rawFacJson = JSON.stringify(facRes.body);
    expect(rawFacJson).not.toContain('SECRET999888');
    expect(rawFacJson).not.toContain('PF-SECRET-777');
    expect(rawFacJson).not.toContain('private-otp@secret.example');
    expect(rawFacJson).not.toContain('9900112233');

    // 5. Committee & Meetings Management (committee_meetings)
    const commRes = await render(w.committee_meetings.public_token);
    expect(commRes.status).toBe(200);
    const commNames = commRes.body.data.committees.map((c: any) => c.name);
    expect(commNames).toEqual(['Public Statutory Grievance & IQAC Committee']);
    const mtgTitles = commRes.body.data.committees[0].meetings.map((m: any) => m.title);
    expect(mtgTitles).toEqual(['Published IQAC Review Session']);
    expect(JSON.stringify(commRes.body)).not.toContain('Confidential Disciplinary Vigilance Panel');
    expect(JSON.stringify(commRes.body)).not.toContain('Cancelled Internal Reschedule Slot');

    // 6. Alumni Portal (alumni_portal)
    const alumRes = await render(w.alumni_portal.public_token);
    expect(alumRes.status).toBe(200);
    const mentorNames = alumRes.body.data.mentors.map((m: any) => m.alumni_name);
    expect(mentorNames).toEqual(['Ananya PublicMentor']);
    expect(JSON.stringify(alumRes.body)).not.toContain('PrivateAlumnus');
    expect(JSON.stringify(alumRes.body)).not.toContain('9811111111');

    // 7. Library OPAC (library_opac)
    const opacRes = await render(w.library_opac.public_token, '?q=Compilers&medium=book');
    expect(opacRes.status).toBe(200);
    expect(opacRes.body.data.catalog.length).toBe(1);
    expect(opacRes.body.data.catalog[0].available_copies).toBe(1);
    expect(opacRes.body.data.catalog[0].total_copies).toBe(2); // discarded copy excluded!

    // 8. Grievance Redressal & Caste-Based Discrimination Portals (public submission & tracking, zero private leak)
    const grvFeed = await render(w.grievance_portal.public_token);
    expect(grvFeed.status).toBe(200);
    expect(JSON.stringify(grvFeed.body)).not.toContain('GRV-PRIVATE-SECRET-01');
    expect(JSON.stringify(grvFeed.body)).not.toContain('Confidential Hostel Complaint');

    // Untrusted domain cannot submit grievance!
    const blockedGrvSubmit = await pubA(
      request(app.getHttpServer())
        .post(`${BASE}/public/widgets/${w.caste_discrimination_portal.public_token}/grievances`)
        .set('Origin', 'https://evil-domain.org')
        .send({ subject: 'Blocked submission', description: 'Should fail domain check' })
    );
    expect(blockedGrvSubmit.status).toBe(403);
    expect(blockedGrvSubmit.body.code).toBe('WIDGET_DOMAIN_NOT_ALLOWED');

    const cbdSubmit = await pubA(
      request(app.getHttpServer())
        .post(`${BASE}/public/widgets/${w.caste_discrimination_portal.public_token}/grievances`)
        .set('Origin', 'https://www.college-a.ac.in')
        .send({
          stakeholder: 'student',
          is_anonymous: true,
          committee_id: createdA.publicCommitteeId,
          subject: 'Equal Opportunity Scholarship Desk Enquiry',
          description: 'Submitted through official website anti-discrimination portal.',
        })
    );
    expect(cbdSubmit.status).toBe(201);
    expect(cbdSubmit.body.ticket_no).toMatch(/^CBD-/);

    const trackRes = await pubA(
      request(app.getHttpServer())
        .get(
          `${BASE}/public/widgets/${w.caste_discrimination_portal.public_token}/grievances/${cbdSubmit.body.ticket_no}`
        )
        .set('Origin', 'https://www.college-a.ac.in')
    );
    expect(trackRes.status).toBe(200);
    expect(trackRes.body.status).toBe('submitted');
    expect(trackRes.body.description).toBeUndefined(); // private description never echoed on public status check!
  });

  // =========================================================================
  // 5. CSV IMPORTS, FILTERED EXPORTS & EDITABLE DOCUMENT_TEMPLATE WORKER PDF
  // =========================================================================

  it('supports CSV template downloads, validation error files, import round-trips, filtered exports, and editable document_template PDF rendering in worker', async () => {
    // 1. Widgets CSV Import Template, Validation Error CSV & Round-Trip
    const wTmpl = await asA(request(app.getHttpServer()).get(`${BASE}/widgets/import/template`), webmasterToken);
    expect(wTmpl.status).toBe(200);
    expect(wTmpl.text).toContain('kind,title,theme_color,max_items,is_active');

    const badWImport = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/widgets/import`)
        .send({
          csv: [
            'kind,title,theme_color,max_items,is_active',
            'invalid_widget_kind,Bad Kind Row,#1E3A5F,10,true',
            'news_events,,#1E3A5F,0,true',
          ].join('\n'),
        }),
      webmasterToken
    );
    expect(badWImport.status).toBe(201);
    expect(badWImport.body.error_rows).toBe(2);
    expect(badWImport.body.ok_rows).toBe(0);
    expect(badWImport.body.error_csv).toContain('Unsupported widget kind');

    const goodWImport = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/widgets/import`)
        .send({
          csv: [
            'kind,title,theme_color,max_items,is_active',
            'placement_openings,Campus Career & Placement Portal,#1E3A5F,15,true',
          ].join('\n'),
        }),
      webmasterToken
    );
    expect(goodWImport.status).toBe(201);
    expect(goodWImport.body.ok_rows).toBe(1);
    expect(goodWImport.body.error_rows).toBe(0);

    // Filtered Widgets CSV Export
    const wExport = await asA(
      request(app.getHttpServer()).get(`${BASE}/widgets/export?kind=placement_openings`),
      webmasterToken
    );
    expect(wExport.status).toBe(200);
    expect(wExport.body.csv).toContain('Campus Career & Placement Portal');
    expect(wExport.body.csv).not.toContain('Central Library OPAC');

    // 2. Allowed Origins CSV Import Template, Validation Error CSV, Round-Trip & Filtered Export
    const oTmpl = await asA(
      request(app.getHttpServer()).get(`${BASE}/allowed-origins/import/template`),
      webmasterToken
    );
    expect(oTmpl.status).toBe(200);
    expect(oTmpl.text).toContain('kind,value,integration');

    const badOImport = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/allowed-origins/import`)
        .send({
          csv: ['kind,value,integration', 'bad_kind,www.example.com,website_widget', 'ip,not_an_ip!,website_widget'].join(
            '\n'
          ),
        }),
      webmasterToken
    );
    expect(badOImport.status).toBe(201);
    expect(badOImport.body.error_rows).toBe(2);
    expect(badOImport.body.error_csv).toContain('Invalid');

    const goodOImport = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/allowed-origins/import`)
        .send({
          csv: ['kind,value,integration', 'ip,203.0.113.55,website_widget'].join('\n'),
        }),
      webmasterToken
    );
    expect(goodOImport.status).toBe(201);
    expect(goodOImport.body.ok_rows).toBe(1);

    const oExport = await asA(
      request(app.getHttpServer()).get(`${BASE}/allowed-origins/export?kind=ip`),
      webmasterToken
    );
    expect(oExport.status).toBe(200);
    expect(oExport.body.csv).toContain('203.0.113.55');
    expect(oExport.body.csv).not.toContain('www.college-a.ac.in');

    // 3. Editable document_template & Worker PDF Rendering
    const customTmpl = await asA(
      request(app.getHttpServer()).post(`${BASE}/templates`).send({
        name: 'College A Custom Webmaster Handover Kit',
        orientation: 'portrait',
        body_html:
          '<div><h2>Webmaster Handover — {{institute_name}}</h2>{{allowed_domains_html}}{{widgets_table_html}}</div>',
        is_default: true,
      })
    );
    expect(customTmpl.status).toBe(201);

    const printed = await asA(
      request(app.getHttpServer()).post(`${BASE}/print`).send({ template_id: customTmpl.body.id })
    );
    expect(printed.status).toBe(201);
    expect(printed.body.rendered_html).toContain('www.college-a.ac.in');
    expect(printed.body.rendered_html).toContain('Central Library OPAC');

    const workerPdf = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: printed.body.export_job_id,
      templateId: printed.body.template_id,
      orientation: printed.body.orientation,
      renderedHtml: printed.body.rendered_html,
    });
    expect(workerPdf.status).toBe('done');
    expect(Buffer.from(workerPdf.pdfBase64, 'base64').toString('utf8').startsWith('%PDF-1.4')).toBe(true);
  });

  // =========================================================================
  // 6. TWO-COLLEGE RLS ISOLATION ACROSS EVERY TABLE & ENDPOINT + AUDIT LOG
  // =========================================================================

  it('proves strict two-college RLS isolation across website_widget and api_allowed_origin and every endpoint, and records audit_log', async () => {
    const widgetB = await asB(
      request(app.getHttpServer())
        .post(`${BASE}/widgets`)
        .send({ kind: 'news_events', title: 'College B Campus News Feed', is_active: true })
    );
    expect(widgetB.status).toBe(201);
    createdB.widgetId = widgetB.body.id;

    // 1. Database-level RLS isolation across both module-owned tables
    for (const tbl of ['website_widget', 'api_allowed_origin']) {
      const rowsA = await withTenantTransaction(collegeAId, async ({ query }) => {
        const r = await query(`SELECT institution_id::text AS inst_id FROM ${tbl}`);
        return r.rows;
      });
      expect(rowsA.length).toBeGreaterThan(0);
      expect(rowsA.every((r: any) => r.inst_id === collegeAId)).toBe(true);

      const rowsB = await withTenantTransaction(collegeBId, async ({ query }) => {
        const r = await query(`SELECT institution_id::text AS inst_id FROM ${tbl}`);
        return r.rows;
      });
      expect(rowsB.length).toBeGreaterThan(0);
      expect(rowsB.every((r: any) => r.inst_id === collegeBId)).toBe(true);
    }

    // 2. Endpoint-level isolation: College B cannot read, preview, update, rotate, delete or render College A's widgets/origins
    const targetWidgetA = createdA.widgetsByKind.news_events;

    const crossGetWidget = await asB(request(app.getHttpServer()).get(`${BASE}/widgets/${targetWidgetA.id}`));
    expect(crossGetWidget.status).toBe(404);

    const crossPreviewWidget = await asB(
      request(app.getHttpServer()).get(`${BASE}/widgets/${targetWidgetA.id}/preview`)
    );
    expect(crossPreviewWidget.status).toBe(404);

    const crossUpdateWidget = await asB(
      request(app.getHttpServer()).put(`${BASE}/widgets/${targetWidgetA.id}`).send({ title: 'Tampered' })
    );
    expect(crossUpdateWidget.status).toBe(404);

    const crossRotateWidget = await asB(
      request(app.getHttpServer()).post(`${BASE}/widgets/${targetWidgetA.id}/regenerate-token`)
    );
    expect(crossRotateWidget.status).toBe(404);

    const crossDeleteWidget = await asB(
      request(app.getHttpServer()).delete(`${BASE}/widgets/${targetWidgetA.id}`)
    );
    expect(crossDeleteWidget.status).toBe(404);

    const crossGetOrigin = await asB(
      request(app.getHttpServer()).get(`${BASE}/allowed-origins/${createdA.originExactId}`)
    );
    expect(crossGetOrigin.status).toBe(404);

    const crossDeleteOrigin = await asB(
      request(app.getHttpServer()).delete(`${BASE}/allowed-origins/${createdA.originExactId}`)
    );
    expect(crossDeleteOrigin.status).toBe(404);

    // Public token from College A accessed under College B's tenant hostname -> 404 WIDGET_NOT_FOUND (hidden by RLS!)
    const crossTenantPublicToken = await pubB(
      request(app.getHttpServer())
        .get(`${BASE}/public/widgets/${targetWidgetA.public_token}`)
        .set('Origin', 'https://www.college-b.ac.in')
    );
    expect(crossTenantPublicToken.status).toBe(404);
    expect(crossTenantPublicToken.body.code).toBe('WIDGET_NOT_FOUND');

    // 3. Verify audit_log captured College A website_integration writes
    const auditCount = await withPlatformTransaction(async ({ query }) => {
      const r = await query(`SELECT COUNT(*)::int AS cnt FROM audit_log WHERE institution_id = $1`, [collegeAId]);
      return r.rows[0].cnt;
    });
    expect(auditCount).toBeGreaterThan(10);
  });
});
