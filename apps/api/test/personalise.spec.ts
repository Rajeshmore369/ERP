import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import {
  withPlatformTransaction,
  withTenantTransaction,
  closePools,
} from '@campus-erp/db';
import { AppModule } from '../src/app.module.js';

const JWT_SECRET = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';

async function cleanupPersonaliseTestColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_pers_a', 'test_pers_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length > 0) {
    await query('DELETE FROM audit_log WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM login_activity WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM import_job WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM export_job WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM document_template WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM user_preference WHERE institution_id = ANY($1)', [ids]);
    await query('UPDATE person SET photo_file_id = NULL WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM stored_file WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM user_module_access WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM access_lock WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM student WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM employee WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM department WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM institution_profile WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM role_permission WHERE institution_id = ANY($1)', [ids]);
    await query(
      'DELETE FROM user_role WHERE user_id IN (SELECT id FROM app_user WHERE institution_id = ANY($1))',
      [ids]
    );
    await query('DELETE FROM role WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM app_user WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM person WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM tenant_module WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM tenant_domain WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM institution WHERE id = ANY($1)', [ids]);
  }
}

describe('Prompt 06: Personalise Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;

  let adminAUserId: string;
  let facAUserId: string;
  let studAUserId: string;
  let restrictedAUserId: string;
  let adminBUserId: string;

  let adminAToken: string;
  let facSession1Token: string;
  let facSession2Token: string;
  let facFreshToken: string;
  let studAToken: string;
  let restrictedAToken: string;
  let adminBToken: string;

  beforeAll(async () => {
    const initialPwHash = await bcrypt.hash('Password@123', 10);

    await withPlatformTransaction(async ({ query }) => {
      await cleanupPersonaliseTestColleges(query);

      // College A (Autonomous)
      const aRes = await query(`
        INSERT INTO institution (code, name, type, affiliation, status)
        VALUES ('test_pers_a', 'Personalise Test College A', 'autonomous_college', 'State Univ', 'active')
        RETURNING id
      `);
      collegeAId = aRes.rows[0].id.toString();

      await query(
        `INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, 'pers-a.test', true)`,
        [collegeAId]
      );
      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code)
         VALUES ($1, 'PTCA', 'AISHE-PERS-A')`,
        [collegeAId]
      );
      const deptRes = await query(
        `INSERT INTO department (institution_id, code, name, kind, is_active)
         VALUES ($1, 'ECE', 'Electronics & Communication', 'academic', true) RETURNING id`,
        [collegeAId]
      );

      // Admin A
      const pAdminA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Admin', 'Pers-A', 'admin@pers-a.test') RETURNING id`,
        [collegeAId]
      );
      const uAdminA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@pers-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAdminA.rows[0].id, initialPwHash]
      );
      adminAUserId = uAdminA.rows[0].id.toString();

      // Faculty A
      const pFacA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Deepak', 'Verma', 'faculty1@pers-a.test') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'EMP-PA-101', $3, 'Head of Department', 'teaching', CURRENT_DATE - interval '4 years')`,
        [collegeAId, pFacA.rows[0].id, deptRes.rows[0].id]
      );
      const uFacA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'faculty1@pers-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pFacA.rows[0].id, initialPwHash]
      );
      facAUserId = uFacA.rows[0].id.toString();

      // Student A
      const pStudA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Aditi', 'Joshi', 'student1@pers-a.test') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO student (institution_id, person_id, admission_no, category, status)
         VALUES ($1, $2, 'ADM-PA-001', 'general', 'active')`,
        [collegeAId, pStudA.rows[0].id]
      );
      const uStudA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'student1@pers-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pStudA.rows[0].id, initialPwHash]
      );
      studAUserId = uStudA.rows[0].id.toString();

      // Seed roles & permissions in DB for compliance verification
      const rAdmin = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'college_admin', 'College admin') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeAId, adminAUserId, rAdmin.rows[0].id]
      );

      const rFac = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'faculty', 'Faculty Member') RETURNING id`,
        [collegeAId]
      );
      const rStud = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'student', 'Student') RETURNING id`,
        [collegeAId]
      );
      const selfPerms = await query(
        `SELECT id FROM permission WHERE code IN (
           'personalise.user_preference.view',
           'personalise.user_preference.create',
           'personalise.user_preference.update'
         )`
      );
      for (const sp of selfPerms.rows) {
        await query(
          `INSERT INTO role_permission (institution_id, role_id, permission_id) VALUES ($1, $2, $3)`,
          [collegeAId, rFac.rows[0].id, sp.id]
        );
        await query(
          `INSERT INTO role_permission (institution_id, role_id, permission_id) VALUES ($1, $2, $3)`,
          [collegeAId, rStud.rows[0].id, sp.id]
        );
      }
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeAId, facAUserId, rFac.rows[0].id]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeAId, studAUserId, rStud.rows[0].id]
      );

      // Restricted User A
      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Auditor', 'Only', 'auditor@pers-a.test') RETURNING id`,
        [collegeAId]
      );
      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'auditor@pers-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pRest.rows[0].id, initialPwHash]
      );
      restrictedAUserId = uRest.rows[0].id.toString();

      // College B (Affiliated)
      const bRes = await query(`
        INSERT INTO institution (code, name, type, affiliation, status)
        VALUES ('test_pers_b', 'Personalise Test College B', 'affiliated_college', 'Central Univ', 'active')
        RETURNING id
      `);
      collegeBId = bRes.rows[0].id.toString();

      await query(
        `INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, 'pers-b.test', true)`,
        [collegeBId]
      );
      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Admin', 'Pers-B', 'admin@pers-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@pers-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, initialPwHash]
      );
      adminBUserId = uAdminB.rows[0].id.toString();
    });

    const nowMs = Date.now();

    adminAToken = jwt.sign(
      {
        userId: adminAUserId,
        institutionId: collegeAId,
        email: 'admin@pers-a.test',
        displayName: 'Admin Pers-A',
        roles: ['College admin'],
        permissions: ['*'],
        issuedAtMs: nowMs,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    const facClaims = {
      userId: facAUserId,
      institutionId: collegeAId,
      email: 'faculty1@pers-a.test',
      displayName: 'Deepak Verma',
      roles: ['Faculty Member'],
      permissions: [
        'personalise.user_preference.view',
        'personalise.user_preference.create',
        'personalise.user_preference.update',
      ],
    };
    facSession1Token = jwt.sign({ ...facClaims, issuedAtMs: nowMs - 100 }, JWT_SECRET, {
      expiresIn: '2h',
    });
    facSession2Token = jwt.sign({ ...facClaims, issuedAtMs: nowMs - 50 }, JWT_SECRET, {
      expiresIn: '2h',
    });

    studAToken = jwt.sign(
      {
        userId: studAUserId,
        institutionId: collegeAId,
        email: 'student1@pers-a.test',
        displayName: 'Aditi Joshi',
        roles: ['Student'],
        permissions: [
          'personalise.user_preference.view',
          'personalise.user_preference.create',
          'personalise.user_preference.update',
        ],
        issuedAtMs: nowMs,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    restrictedAToken = jwt.sign(
      {
        userId: restrictedAUserId,
        institutionId: collegeAId,
        email: 'auditor@pers-a.test',
        displayName: 'Auditor Only',
        roles: ['Auditor'],
        permissions: ['institute_settings.institution_profile.view'],
        issuedAtMs: nowMs,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    adminBToken = jwt.sign(
      {
        userId: adminBUserId,
        institutionId: collegeBId,
        email: 'admin@pers-b.test',
        displayName: 'Admin Pers-B',
        roles: ['College admin'],
        permissions: ['*'],
        issuedAtMs: nowMs,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: false,
      })
    );
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    await withPlatformTransaction(async ({ query }) => {
      await cleanupPersonaliseTestColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. BUSINESS RULE 1: PASSWORD CHANGE REQUIRES CURRENT PASSWORD & SIGNS OUT OTHER SESSIONS
  // =========================================================================

  describe('1. Business Rule 1: Password Change & Multi-Session Revocation', () => {
    it('rejects wrong currentPassword or weak password, and revokes other sessions upon password change', async () => {
      // Both Session 1 and Session 2 are initially valid
      const s2Before = await request(app.getHttpServer())
        .get('/api/v1/personalise/me')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facSession2Token}`);
      expect(s2Before.status).toBe(200);

      // Wrong current password -> 400 INVALID_CURRENT_PASSWORD
      const wrongCur = await request(app.getHttpServer())
        .post('/api/v1/personalise/change-password')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facSession1Token}`)
        .send({ currentPassword: 'WrongPassword@1', newPassword: 'FacultySafe@2027' });
      expect(wrongCur.status).toBe(400);
      expect(wrongCur.body.code).toBe('INVALID_CURRENT_PASSWORD');

      // Weak new password -> 400 WEAK_PASSWORD
      const weakPw = await request(app.getHttpServer())
        .post('/api/v1/personalise/change-password')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facSession1Token}`)
        .send({ currentPassword: 'Password@123', newPassword: 'weak' });
      expect(weakPw.status).toBe(400);
      expect(weakPw.body.code).toBe('WEAK_PASSWORD');

      // Valid password change on Session 1
      const okChange = await request(app.getHttpServer())
        .post('/api/v1/personalise/change-password')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facSession1Token}`)
        .send({ currentPassword: 'Password@123', newPassword: 'FacultySafe@2027' });
      expect(okChange.status).toBe(201);
      expect(okChange.body.success).toBe(true);
      expect(okChange.body.token).toBeTruthy();
      facFreshToken = okChange.body.token;

      // Session 2 (other session) is IMMEDIATELY signed out (401 SESSION_REVOKED)!
      const s2After = await request(app.getHttpServer())
        .get('/api/v1/personalise/me')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facSession2Token}`);
      expect(s2After.status).toBe(401);
      expect(s2After.body.code).toBe('SESSION_REVOKED');

      // Old Session 1 token is also revoked, while freshToken returned to current session works!
      const freshCheck = await request(app.getHttpServer())
        .get('/api/v1/personalise/me')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facFreshToken}`);
      expect(freshCheck.status).toBe(200);

      // Login with old password fails; login with new password succeeds!
      const oldLogin = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('Host', 'pers-a.test')
        .send({ email: 'faculty1@pers-a.test', password: 'Password@123' });
      expect(oldLogin.status).toBe(401);

      const newLogin = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('Host', 'pers-a.test')
        .send({ email: 'faculty1@pers-a.test', password: 'FacultySafe@2027' });
      expect(newLogin.status).toBe(200);
    });
  });

  // =========================================================================
  // 2. BUSINESS RULE 2: DIGITAL SIGNATURE FILES USED ON CERTIFICATES & LETTERS
  // =========================================================================

  describe('2. Business Rule 2: Digital Signature on Certificates and Official Letters', () => {
    it('requires a digital signature before signing, embeds the signature file on certificates and letters, and reflects updates', async () => {
      // Before uploading signature -> 400 DIGITAL_SIGNATURE_REQUIRED
      const noSigAttempt = await request(app.getHttpServer())
        .post('/api/v1/personalise/sign-document')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facFreshToken}`)
        .send({
          kind: 'certificate',
          recipientName: 'Aditi Joshi (ADM-PA-001)',
          documentBody: 'Certified ECE student.',
        });
      expect(noSigAttempt.status).toBe(400);
      expect(noSigAttempt.body.code).toBe('DIGITAL_SIGNATURE_REQUIRED');

      // Block unsafe SVG/script upload -> 400 UNSUPPORTED_FILE_TYPE
      const badUpload = await request(app.getHttpServer())
        .post('/api/v1/personalise/me/signature')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facFreshToken}`)
        .send({ fileName: 'exploit.svg', mimeType: 'image/svg+xml', sizeBytes: 1024 });
      expect(badUpload.status).toBe(400);
      expect(badUpload.body.code).toBe('UNSUPPORTED_FILE_TYPE');

      // Upload valid PNG digital signature v1
      const upSig1 = await request(app.getHttpServer())
        .post('/api/v1/personalise/me/signature')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facFreshToken}`)
        .send({ fileName: 'hod_ece_sig_v1.png', mimeType: 'image/png', sizeBytes: 28000 });
      expect(upSig1.status).toBe(201);
      const sig1Id = upSig1.body.preferences.signature_file_id;
      expect(sig1Id).toBeTruthy();

      // Sign a Certificate -> embeds hod_ece_sig_v1.png and HoD designation
      const signCert = await request(app.getHttpServer())
        .post('/api/v1/personalise/sign-document')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facFreshToken}`)
        .send({
          kind: 'certificate',
          recipientName: 'Aditi Joshi (ADM-PA-001)',
          documentBody: 'Completed Microcontroller Internship.',
        });
      expect(signCert.status).toBe(201);
      expect(signCert.body.status).toBe('queued');
      expect(signCert.body.signatureFile.id).toBe(sig1Id);
      expect(signCert.body.renderedHtml).toContain('hod_ece_sig_v1.png');
      expect(signCert.body.renderedHtml).toContain('Deepak Verma');
      expect(signCert.body.renderedHtml).toContain('Head of Department');

      // Sign an Official Letter -> embeds exact same digital signature on letter template
      const signLetter = await request(app.getHttpServer())
        .post('/api/v1/personalise/sign-document')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facFreshToken}`)
        .send({
          kind: 'letter',
          recipientName: 'AICTE Regional Officer',
          documentBody: 'Forwarding departmental laboratory accreditation report.',
        });
      expect(signLetter.status).toBe(201);
      expect(signLetter.body.kind).toBe('letter');
      expect(signLetter.body.renderedHtml).toContain('hod_ece_sig_v1.png');

      // Update digital signature to v2 -> immediately used on subsequent signed documents
      const upSig2 = await request(app.getHttpServer())
        .post('/api/v1/personalise/me/signature')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facFreshToken}`)
        .send({ fileName: 'hod_ece_sig_v2.png', mimeType: 'image/png', sizeBytes: 31000 });
      expect(upSig2.status).toBe(201);

      const previewUpdated = await request(app.getHttpServer())
        .get('/api/v1/personalise/templates/signed-document?kind=certificate')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facFreshToken}`);
      expect(previewUpdated.status).toBe(200);
      expect(previewUpdated.body.renderedHtml).toContain('hod_ece_sig_v2.png');
    });
  });

  // =========================================================================
  // 3. PROFILE PICTURE, CONTACT DETAILS & DATE OF BIRTH
  // =========================================================================

  describe('3. Profile Picture, Contact Details & Date of Birth', () => {
    it('updates profile picture, contact details, and date of birth with DD/MM/YYYY formatting and 100% readiness', async () => {
      // Reject future DOB
      const futureDob = await request(app.getHttpServer())
        .put('/api/v1/personalise/me/dob')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facFreshToken}`)
        .send({ date_of_birth: '2099-01-01' });
      expect(futureDob.status).toBe(400);
      expect(futureDob.body.code).toBe('INVALID_DATE_OF_BIRTH');

      // Valid DOB update
      const okDob = await request(app.getHttpServer())
        .put('/api/v1/personalise/me/dob')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facFreshToken}`)
        .send({ date_of_birth: '1986-07-24', gender: 'male' });
      expect(okDob.status).toBe(200);
      expect(okDob.body.person.dob_formatted).toBe('24/07/1986');

      // Contact details update
      const okContact = await request(app.getHttpServer())
        .put('/api/v1/personalise/me/contact')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facFreshToken}`)
        .send({
          phone: '+91 9845099988',
          alternate_phone: '+91 9845011122',
          emergency_contact: 'Anita Verma – +91 9845033344',
          address: { line1: '45 Faculty Quarters', city: 'Bengaluru', state: 'Karnataka', pincode: '560012' },
          notify_email: true,
          notify_push: false,
        });
      expect(okContact.status).toBe(200);
      expect(okContact.body.person.phone).toBe('+91 9845099988');
      expect(okContact.body.preferences.notify_push).toBe(false);

      // Profile picture upload -> syncs user_preference.photo_file_id & person.photo_file_id -> 100% completion
      const okPhoto = await request(app.getHttpServer())
        .post('/api/v1/personalise/me/photo')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facFreshToken}`)
        .send({ fileName: 'deepak_portrait.jpg', mimeType: 'image/jpeg', sizeBytes: 185000 });
      expect(okPhoto.status).toBe(201);
      expect(okPhoto.body.preferences.photo_file_id).toBeTruthy();
      expect(okPhoto.body.person.photo_file_id).toBe(okPhoto.body.preferences.photo_file_id);
      expect(okPhoto.body.completion.percentage).toBe(100);
    });
  });

  // =========================================================================
  // 4. STUDENT SIDE & FACULTY SIDE SECURITY AND COMPLIANCE ENHANCEMENTS
  // =========================================================================

  describe('4. Student Side & Faculty Side Security and Compliance Enhancements', () => {
    it('enforces Student Side restrictions: blocks digital signature upload/signing, blocks cross-user reads, and honors allowProfileEdit lockdown', async () => {
      // Student cannot upload institutional digital signature
      const studSig = await request(app.getHttpServer())
        .post('/api/v1/personalise/me/signature')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${studAToken}`)
        .send({ fileName: 'stud_sig.png', mimeType: 'image/png', sizeBytes: 12000 });
      expect(studSig.status).toBe(403);
      expect(studSig.body.code).toBe('STUDENT_SIGNATURE_FORBIDDEN');

      // Student cannot sign official certificates/letters
      const studSignDoc = await request(app.getHttpServer())
        .post('/api/v1/personalise/sign-document')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${studAToken}`)
        .send({ kind: 'certificate', recipientName: 'Self' });
      expect(studSignDoc.status).toBe(403);
      expect(studSignDoc.body.code).toBe('STUDENT_SIGNATURE_FORBIDDEN');

      // Student cannot read Faculty's preferences
      const studSpy = await request(app.getHttpServer())
        .get(`/api/v1/personalise/preferences/${facAUserId}`)
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${studAToken}`);
      expect(studSpy.status).toBe(403);
      expect(studSpy.body.code).toBe('FORBIDDEN_CROSS_USER_ACCESS');

      // When Admin locks allowProfileEdit in access_management, Student cannot edit contact details
      await withPlatformTransaction(async ({ query }) => {
        await query(
          `INSERT INTO tenant_module (institution_id, module_code, enabled, settings)
           VALUES ($1, 'access_management', true, '{"studentDetailsAccessControl":{"allowProfileEdit":false}}'::jsonb)
           ON CONFLICT (institution_id, module_code) DO UPDATE SET settings = EXCLUDED.settings`,
          [collegeAId]
        );
      });

      const lockedEdit = await request(app.getHttpServer())
        .put('/api/v1/personalise/me/contact')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${studAToken}`)
        .send({ phone: '+91 9000000000' });
      expect(lockedEdit.status).toBe(403);
      expect(lockedEdit.body.code).toBe('STUDENT_PROFILE_EDIT_LOCKED');

      // Re-enable allowProfileEdit -> Student can update their own contact details
      await withPlatformTransaction(async ({ query }) => {
        await query(
          `UPDATE tenant_module
           SET settings = '{"studentDetailsAccessControl":{"allowProfileEdit":true}}'::jsonb
           WHERE institution_id = $1 AND module_code = 'access_management'`,
          [collegeAId]
        );
      });

      const unlockedEdit = await request(app.getHttpServer())
        .put('/api/v1/personalise/me/contact')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${studAToken}`)
        .send({ phone: '+91 9777712345' });
      expect(unlockedEdit.status).toBe(200);
      expect(unlockedEdit.body.person.phone).toBe('+91 9777712345');
    });

    it('enforces Faculty Side boundaries, blocks restricted users, passes compliance probes, and redacts passwords in audit_log', async () => {
      // Restricted user blocked from module
      const restRes = await request(app.getHttpServer())
        .get('/api/v1/personalise/me')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${restrictedAToken}`);
      expect(restRes.status).toBe(403);
      expect(restRes.body.code).toBe('MODULE_ACCESS_DENIED');

      // Faculty listPreferences only sees their own 1 row, never Student or Admin rows
      const facList = await request(app.getHttpServer())
        .get('/api/v1/personalise/preferences')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facFreshToken}`);
      expect(facList.status).toBe(200);
      expect(facList.body.data).toHaveLength(1);
      expect(String(facList.body.data[0].user_id)).toBe(facAUserId);

      // Faculty cannot export directory, edit global certificate template, or run admin compliance probes
      const facExport = await request(app.getHttpServer())
        .get('/api/v1/personalise/preferences/export')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facFreshToken}`);
      expect(facExport.status).toBe(403);
      expect(facExport.body.code).toBe('PERMISSION_DENIED');

      const facTmplEdit = await request(app.getHttpServer())
        .put('/api/v1/personalise/templates/signed-document')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${facFreshToken}`)
        .send({ kind: 'certificate', name: 'Tampered' });
      expect(facTmplEdit.status).toBe(403);

      // Admin runs Student & Faculty Security & Compliance probe -> COMPLIANT
      const compRes = await request(app.getHttpServer())
        .get('/api/v1/personalise/security-testing/compliance')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(compRes.status).toBe(200);
      expect(compRes.body.overallStatus).toBe('COMPLIANT');
      expect(compRes.body.checks.every((c: any) => c.status === 'PASS')).toBe(true);

      // Verify audit_log captured personalise mutations AND redacted password plaintext
      await withTenantTransaction(collegeAId, async ({ query }) => {
        const pwAudits = await query(
          `SELECT diff FROM audit_log WHERE entity = 'personalise.change-password'`
        );
        expect(pwAudits.rows.length).toBeGreaterThan(0);
        for (const row of pwAudits.rows) {
          expect(row.diff.currentPassword).toBe('[REDACTED]');
          expect(row.diff.newPassword).toBe('[REDACTED]');
        }
      });
    });
  });

  // =========================================================================
  // 5. TWO-COLLEGE ISOLATION, IMPORT ROUND-TRIP, EXPORT & TEMPLATE EDIT
  // =========================================================================

  describe('5. Two-College Isolation, Import Round-Trip, Filtered Export & Editable Template', () => {
    it('completely isolates user_preference and stored_file between College A and College B', async () => {
      const listB = await request(app.getHttpServer())
        .get('/api/v1/personalise/preferences')
        .set('Host', 'pers-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);
      expect(listB.status).toBe(200);
      expect(listB.body.data).toHaveLength(0);

      const getCross = await request(app.getHttpServer())
        .get(`/api/v1/personalise/preferences/${facAUserId}`)
        .set('Host', 'pers-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);
      expect(getCross.status).toBe(404);

      await withTenantTransaction(collegeBId, async ({ query }) => {
        const upRows = await query('SELECT COUNT(*) FROM user_preference');
        const sfRows = await query('SELECT COUNT(*) FROM stored_file');
        expect(Number(upRows.rows[0].count)).toBe(0);
        expect(Number(sfRows.rows[0].count)).toBe(0);
      });
    });

    it('supports CSV template download, import validation errors, round-trip import, filtered export, and template editing', async () => {
      const tmpl = await request(app.getHttpServer())
        .get('/api/v1/personalise/preferences/import/template')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(tmpl.status).toBe(200);
      expect(tmpl.text).toContain('username,language,theme');

      const impRes = await request(app.getHttpServer())
        .post('/api/v1/personalise/preferences/import')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          data: [
            {
              username: 'student1@pers-a.test',
              language: 'hi',
              theme: 'dark',
              phone: '+91 9777799999',
              date_of_birth: '2005-03-10',
            },
            {
              username: 'student1@pers-a.test',
              language: 'en',
              theme: 'neon_invalid',
            },
          ],
        });
      expect(impRes.status).toBe(201);
      expect(impRes.body.imported).toBe(1);
      expect(impRes.body.errorRows).toBe(1);

      const errCsv = await request(app.getHttpServer())
        .get(`/api/v1/personalise/preferences/import/${impRes.body.jobId}/errors`)
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(errCsv.status).toBe(200);
      expect(errCsv.text).toContain('theme must be system, light, or dark');

      // Filtered export for theme=dark returns only student1
      const expDark = await request(app.getHttpServer())
        .get('/api/v1/personalise/preferences/export?theme=dark')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(expDark.status).toBe(200);
      expect(expDark.text).toContain('student1@pers-a.test');
      expect(expDark.text).not.toContain('faculty1@pers-a.test');

      // Edit signed certificate document_template
      const editDocTmpl = await request(app.getHttpServer())
        .put('/api/v1/personalise/templates/signed-document')
        .set('Host', 'pers-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          kind: 'certificate',
          name: 'Autonomous Signed Merit Certificate',
          body_html:
            '<div class="merit-cert"><h2>MERIT CERTIFICATE</h2><p>{{recipient_name}}</p>{{signer_signature}}</div>',
        });
      expect(editDocTmpl.status).toBe(200);
      expect(editDocTmpl.body.template.name).toBe('Autonomous Signed Merit Certificate');
      expect(editDocTmpl.body.renderedHtml).toContain('merit-cert');
    });
  });
});
